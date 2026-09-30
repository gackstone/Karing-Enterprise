-- =============================================================================
-- Migration: 002_products_barcode_unique_index.sql
-- Project:   KaringPOS (Supabase / PostgreSQL)
-- Purpose:
--   1. Diagnose duplicate non-empty barcodes among active/non-deleted products
--      (specifically investigating `6161102051179` and any other duplicates)
--      along with their historical `public.sale_items` reference counts.
--   2. Safely ensure the `unit` column exists on `public.products` (`VARCHAR(32) DEFAULT 'pcs'`).
--   3. Normalize blank/whitespace-only barcodes to `NULL` so empty strings never
--      cause false duplicate-key collisions.
--   4. Create a fast non-unique partial B-tree index (`idx_products_barcode_lookup`)
--      so POS barcode scanning is immediately indexed even if legacy duplicate
--      barcodes exist.
--   5. Conditionally create the partial unique index (`products_barcode_uniq`)
--      ONLY when 0 duplicate active barcodes exist — preventing `ERROR: 23505`
--      from aborting execution in the Supabase SQL Editor.
--   6. Provide safe, opt-in manual remediation scripts at the bottom of this file
--      for resolving duplicate barcode `6161102051179` (and any others) without
--      breaking `public.sale_items` foreign keys or historical receipts/reports.
--
-- Safety Guarantees:
--   - 100% Idempotent (safe to run repeatedly in Supabase SQL Editor).
--   - NEVER hard-deletes products, sales, sale_items, inventory, or users.
--   - NEVER blindly overwrites or deletes real product barcodes automatically.
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECTION 1: SAFE SCHEMA & BARCODE NORMALIZATION PREREQUISITES
-- =============================================================================

-- 1.1 Ensure `unit` column exists on `public.products` (additive & idempotent).
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS unit VARCHAR(32) DEFAULT 'pcs';

-- 1.2 Normalize empty-string ('') or whitespace/control-char-only barcodes to NULL
--     on non-deleted products so blank strings are never treated as a barcode value.
UPDATE public.products
SET barcode = NULLIF(BTRIM(REGEXP_REPLACE(barcode, '[\x00-\x1F\x7F]', '', 'g')), '')
WHERE deleted_at IS NULL
  AND barcode IS NOT NULL
  AND barcode IS DISTINCT FROM NULLIF(BTRIM(REGEXP_REPLACE(barcode, '[\x00-\x1F\x7F]', '', 'g')), '');


-- =============================================================================
-- SECTION 2: BARCODE LOOKUP INDEX & CONDITIONAL UNIQUE INDEX
-- =============================================================================

-- 2.1 Always create the non-unique partial B-tree lookup index first.
--     This guarantees fast O(log n) POS barcode scans immediately, even before
--     legacy duplicate barcodes like `6161102051179` are manually cleaned up.
CREATE INDEX IF NOT EXISTS idx_products_barcode_lookup
  ON public.products (barcode)
  WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL;

-- 2.2 Conditionally create the partial unique index `products_barcode_uniq`.
--     - Scope: (barcode) WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL
--       (Matches KaringPOS single-tenant schema where soft-deleted rows have deleted_at IS NOT NULL
--        and products without a barcode have barcode IS NULL.)
--     - If duplicates exist, this block logs detailed WARNING messages instead of
--       throwing ERROR 23505 (`Key (barcode)=(6161102051179) is duplicated`).
DO $$
DECLARE
  v_dup_group_count INTEGER := 0;
  v_rec RECORD;
BEGIN
  SELECT COUNT(*)
    INTO v_dup_group_count
    FROM (
      SELECT barcode
        FROM public.products
       WHERE barcode IS NOT NULL
         AND barcode <> ''
         AND deleted_at IS NULL
       GROUP BY barcode
      HAVING COUNT(*) > 1
    ) dup_groups;

  IF v_dup_group_count = 0 THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_uniq
             ON public.products (barcode)
             WHERE barcode IS NOT NULL AND barcode <> '''' AND deleted_at IS NULL';
    RAISE NOTICE 'SUCCESS: 0 duplicate barcodes found. Partial unique index "products_barcode_uniq" is active.';
  ELSE
    RAISE WARNING 'SKIPPED UNIQUE INDEX "products_barcode_uniq": Found % duplicate barcode group(s) among non-deleted products in public.products.', v_dup_group_count;
    FOR v_rec IN
      SELECT
        p.barcode,
        COUNT(*) AS dup_count,
        STRING_AGG(
          FORMAT(
            '[id=%s, sku=%s, name=%L, price=%s, stock=%s, active=%s, sales_refs=%s]',
            p.id,
            COALESCE(p.sku, 'NULL'),
            COALESCE(p.name, 'NULL'),
            COALESCE(p.selling_price::TEXT, '0'),
            COALESCE(p.stock_quantity::TEXT, '0'),
            COALESCE(p.is_active::TEXT, 'true'),
            COALESCE(si.sales_count, 0)
          ),
          ' | ' ORDER BY COALESCE(p.is_active, TRUE) DESC, COALESCE(p.stock_quantity, 0) DESC, p.id ASC
        ) AS row_details
      FROM public.products p
      LEFT JOIN (
        SELECT product_id, COUNT(*) AS sales_count
          FROM public.sale_items
         GROUP BY product_id
      ) si ON si.product_id = p.id
      WHERE p.barcode IS NOT NULL
        AND p.barcode <> ''
        AND p.deleted_at IS NULL
      GROUP BY p.barcode
      HAVING COUNT(*) > 1
      ORDER BY COUNT(*) DESC, p.barcode ASC
    LOOP
      RAISE WARNING 'Duplicate barcode "%" (% rows): %', v_rec.barcode, v_rec.dup_count, v_rec.row_details;
    END LOOP;
    RAISE WARNING 'Review the Section 3 diagnostic results below, then run the appropriate Section 5 remediation snippet and re-run this script to enable "products_barcode_uniq".';
  END IF;
END
$$;

COMMIT;


-- =============================================================================
-- SECTION 3: DIAGNOSTIC QUERIES (READ-ONLY — SAFE TO RUN ANYTIME)
-- =============================================================================

-- 3.1 Summary of all duplicate non-empty barcodes among non-deleted products
SELECT
  barcode,
  COUNT(*) AS duplicate_count,
  ARRAY_AGG(id ORDER BY COALESCE(is_active, TRUE) DESC, COALESCE(stock_quantity, 0) DESC, id ASC) AS product_ids,
  ARRAY_AGG(sku ORDER BY COALESCE(is_active, TRUE) DESC, COALESCE(stock_quantity, 0) DESC, id ASC) AS skus,
  ARRAY_AGG(name ORDER BY COALESCE(is_active, TRUE) DESC, COALESCE(stock_quantity, 0) DESC, id ASC) AS product_names
FROM public.products
WHERE barcode IS NOT NULL
  AND barcode <> ''
  AND deleted_at IS NULL
GROUP BY barcode
HAVING COUNT(*) > 1
ORDER BY duplicate_count DESC, barcode ASC;

-- 3.2 Detailed row-by-row inspection of every product involved in a duplicate barcode
--     (including `6161102051179`), enriched with `sale_items` historical usage count
--     and a deterministic recommendation for which row to keep vs. remediate.
WITH duplicate_barcodes AS (
  SELECT barcode
  FROM public.products
  WHERE barcode IS NOT NULL
    AND barcode <> ''
    AND deleted_at IS NULL
  GROUP BY barcode
  HAVING COUNT(*) > 1
),
sales_usage AS (
  SELECT
    product_id,
    COUNT(*) AS sale_items_count,
    COALESCE(SUM(quantity), 0) AS total_units_sold
  FROM public.sale_items
  GROUP BY product_id
),
ranked_duplicates AS (
  SELECT
    p.id,
    p.barcode,
    p.sku,
    p.name,
    p.category,
    p.unit,
    p.cost_price,
    p.selling_price,
    p.stock_quantity,
    p.reorder_level,
    p.is_active,
    p.deleted_at,
    COALESCE(su.sale_items_count, 0) AS sale_items_count,
    COALESCE(su.total_units_sold, 0) AS total_units_sold,
    ROW_NUMBER() OVER (
      PARTITION BY p.barcode
      ORDER BY
        COALESCE(p.is_active, TRUE) DESC,
        COALESCE(p.stock_quantity, 0) DESC,
        COALESCE(su.sale_items_count, 0) DESC,
        p.id ASC
    ) AS canonical_rank
  FROM public.products p
  INNER JOIN duplicate_barcodes db
    ON db.barcode = p.barcode
  LEFT JOIN sales_usage su
    ON su.product_id = p.id
  WHERE p.deleted_at IS NULL
)
SELECT
  barcode,
  canonical_rank,
  id AS product_id,
  sku,
  name,
  category,
  selling_price,
  stock_quantity,
  is_active,
  sale_items_count,
  total_units_sold,
  CASE
    WHEN canonical_rank = 1 THEN
      'KEEP (Primary canonical active record selected by POS scanner)'
    WHEN COALESCE(stock_quantity, 0) = 0 AND sale_items_count = 0 THEN
      'SAFE TO SOFT-ARCHIVE (Unused duplicate: 0 stock, 0 historical sales)'
    WHEN COALESCE(stock_quantity, 0) = 0 AND sale_items_count > 0 THEN
      'SAFE TO SOFT-ARCHIVE (0 stock; soft-delete preserves historical sale_items FK)'
    ELSE
      'REVIEW BEFORE ARCHIVING (Has non-zero stock; verify if same item or distinct product)'
  END AS recommended_action
FROM ranked_duplicates
ORDER BY barcode ASC, canonical_rank ASC;


-- =============================================================================
-- SECTION 4: VERIFICATION QUERIES (READ-ONLY)
-- =============================================================================

-- 4.1 Verify `unit` and `barcode` column definitions on `public.products`
SELECT
  column_name,
  data_type,
  character_maximum_length,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'products'
  AND column_name IN ('id', 'sku', 'barcode', 'name', 'unit', 'stock_quantity', 'is_active', 'deleted_at')
ORDER BY ordinal_position;

-- 4.2 Verify barcode indexes on `public.products`
--     - `idx_products_barcode_lookup` is always present after running this script.
--     - `products_barcode_uniq` is present once 0 duplicate active barcodes remain.
SELECT
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'products'
  AND indexname IN ('idx_products_barcode_lookup', 'products_barcode_uniq')
ORDER BY indexname;

-- 4.3 Test exact POS barcode lookup ordering for `6161102051179`
SELECT
  id,
  sku,
  barcode,
  name,
  category,
  selling_price,
  stock_quantity,
  is_active,
  deleted_at
FROM public.products
WHERE deleted_at IS NULL
  AND barcode = '6161102051179'
ORDER BY
  is_active DESC,
  stock_quantity DESC,
  id ASC;


-- =============================================================================
-- SECTION 5: MANUAL DUPLICATE-RESOLUTION SCRIPTS (COMMENTED OUT FOR SAFETY)
-- =============================================================================
-- IMPORTANT:
-- Do NOT hard-delete (`DELETE FROM public.products`) duplicate product rows!
-- `public.sale_items.product_id` references `public.products(id)` via foreign key
-- `sale_items_product_id_fkey` (used by receipts and reports).
-- Instead, use ONE of the two non-destructive options below after reviewing the
-- Section 3.2 diagnostic output.
--
-- -----------------------------------------------------------------------------
-- OPTION A: Same Physical Product Entered Twice (Soft-Archive Redundant Rows)
-- -----------------------------------------------------------------------------
-- Use Option A when the duplicate rows for `6161102051179` (or all duplicate
-- barcodes) represent the SAME physical product created twice by mistake.
-- Soft-archiving (`deleted_at = NOW(), is_active = FALSE`) keeps `canonical_rank = 1`
-- active for POS scanning while preserving 100% of historical `sale_items` joins.
--
/*
BEGIN;

WITH duplicate_barcodes AS (
  SELECT barcode
  FROM public.products
  WHERE barcode IS NOT NULL
    AND barcode <> ''
    AND deleted_at IS NULL
  GROUP BY barcode
  HAVING COUNT(*) > 1
),
sales_usage AS (
  SELECT product_id, COUNT(*) AS sale_items_count
  FROM public.sale_items
  GROUP BY product_id
),
ranked_duplicates AS (
  SELECT
    p.id,
    p.barcode,
    ROW_NUMBER() OVER (
      PARTITION BY p.barcode
      ORDER BY
        COALESCE(p.is_active, TRUE) DESC,
        COALESCE(p.stock_quantity, 0) DESC,
        COALESCE(su.sale_items_count, 0) DESC,
        p.id ASC
    ) AS canonical_rank
  FROM public.products p
  INNER JOIN duplicate_barcodes db ON db.barcode = p.barcode
  LEFT JOIN sales_usage su ON su.product_id = p.id
  WHERE p.deleted_at IS NULL
)
UPDATE public.products p
SET
  deleted_at = NOW(),
  is_active  = FALSE
FROM ranked_duplicates rd
WHERE p.id = rd.id
  AND rd.canonical_rank > 1;

-- Now that 0 active duplicate barcodes remain, create the partial unique index:
CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_uniq
  ON public.products (barcode)
  WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL;

COMMIT;
*/

-- -----------------------------------------------------------------------------
-- OPTION B: Two Different Products Accidentally Assigned the Same Barcode
-- -----------------------------------------------------------------------------
-- Use Option B if the two rows sharing `6161102051179` are actually DIFFERENT
-- physical products that should both remain active in the POS catalog.
-- Replace `<SECONDARY_PRODUCT_ID>` below with the `product_id` (from Section 3.2)
-- whose barcode should be cleared (or replaced with its true barcode).
--
/*
BEGIN;

UPDATE public.products
SET barcode = NULL -- Or replace NULL with the product's correct barcode string
WHERE id = <SECONDARY_PRODUCT_ID>
  AND barcode = '6161102051179'
  AND deleted_at IS NULL;

-- Once all duplicate active barcodes are resolved, create the partial unique index:
CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_uniq
  ON public.products (barcode)
  WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL;

COMMIT;
*/

-- -----------------------------------------------------------------------------
-- ROLLBACK (MANUAL):
-- -----------------------------------------------------------------------------
-- DROP INDEX IF EXISTS public.products_barcode_uniq;
-- DROP INDEX IF EXISTS public.idx_products_barcode_lookup;
-- (Note: `unit` column is additive and safe to leave in place.)
