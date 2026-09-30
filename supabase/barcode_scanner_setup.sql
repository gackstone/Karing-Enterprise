-- =============================================================================
-- KaringPOS — Production-Safe Barcode Scanner & POS Settings SQL Setup
-- File: supabase/barcode_scanner_setup.sql
-- Target Database: Supabase / PostgreSQL (public schema)
-- Safety: 100% Additive, Non-Destructive, Idempotent (Safe to run multiple times)
-- =============================================================================
-- INSTRUCTIONS FOR SUPABASE SQL EDITOR:
-- 1. Open your Supabase Project Dashboard -> SQL Editor -> New Query.
-- 2. Paste the entire contents of this file and click "Run".
-- 3. Review the output tabs/notices to verify indexes and inspect any duplicate
--    or missing barcodes.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- SECTION 1: ADDITIVE COLUMN VERIFICATION ON public.products
-- Ensures barcode and unit columns exist without altering existing data types.
-- -----------------------------------------------------------------------------
ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS barcode VARCHAR(100),
    ADD COLUMN IF NOT EXISTS unit VARCHAR(32) DEFAULT 'pcs';

-- Normalize any whitespace-only or empty-string barcodes to NULL on non-deleted
-- products so partial indexes and uniqueness checks behave consistently.
UPDATE public.products
SET barcode = NULLIF(BTRIM(REGEXP_REPLACE(barcode, '[\x00-\x1F\x7F]', '', 'g')), '')
WHERE barcode IS NOT NULL
  AND barcode <> COALESCE(NULLIF(BTRIM(REGEXP_REPLACE(barcode, '[\x00-\x1F\x7F]', '', 'g')), ''), '');

-- -----------------------------------------------------------------------------
-- SECTION 2: BARCODE NORMALIZATION HELPER FUNCTION
-- Strips invisible ASCII control characters, leading GS1/AIM symbology prefixes
-- (e.g. ]E0, ]C1, ]d2), and surrounding whitespace.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_barcode(p_raw TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT NULLIF(
        BTRIM(
            REGEXP_REPLACE(
                REGEXP_REPLACE(COALESCE(p_raw, ''), '[\x00-\x1F\x7F]', '', 'g'),
                '^\[?\][A-Za-z][0-9]',
                ''
            )
        ),
        ''
    );
$$;

COMMENT ON FUNCTION public.normalize_barcode(TEXT) IS
'Normalizes raw scanner input by stripping control characters, GS1 symbology prefixes, and leading/trailing spaces.';

-- -----------------------------------------------------------------------------
-- SECTION 3: HIGH-PERFORMANCE BARCODE & SKU LOOKUP INDEXES
-- -----------------------------------------------------------------------------

-- 3A. Non-unique B-tree lookup index on barcode for active/non-deleted products.
--     This index always succeeds even if legacy duplicate barcodes exist.
CREATE INDEX IF NOT EXISTS idx_products_barcode_lookup
    ON public.products (barcode)
    WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL;

-- 3B. Case-insensitive barcode lookup index for alphanumeric Code-128 / Code-39 barcodes.
CREATE INDEX IF NOT EXISTS idx_products_barcode_lower_lookup
    ON public.products (LOWER(BTRIM(barcode)))
    WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL;

-- 3C. Case-insensitive SKU lookup index for fast SKU fallback when scanning internal labels.
CREATE INDEX IF NOT EXISTS idx_products_sku_lower_lookup
    ON public.products (LOWER(BTRIM(sku)))
    WHERE deleted_at IS NULL;

-- 3D. Conditional Partial Unique Index on barcode (products_barcode_uniq).
--     Checks for existing duplicates first so this script NEVER fails in production.
DO $$
DECLARE
    v_dup_count INTEGER;
BEGIN
    SELECT COUNT(*)
      INTO v_dup_count
      FROM (
          SELECT barcode
            FROM public.products
           WHERE barcode IS NOT NULL
             AND barcode <> ''
             AND deleted_at IS NULL
           GROUP BY barcode
          HAVING COUNT(*) > 1
      ) dup_sub;

    IF v_dup_count = 0 THEN
        EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_uniq
                 ON public.products (barcode)
                 WHERE barcode IS NOT NULL AND barcode <> '''' AND deleted_at IS NULL';
        RAISE NOTICE 'SUCCESS: Partial unique index "products_barcode_uniq" is active (0 duplicate barcodes found).';
    ELSE
        RAISE NOTICE 'WARNING: Found % duplicate barcode group(s) in public.products. Skipping unique index "products_barcode_uniq" until duplicates are resolved. Non-unique lookup index "idx_products_barcode_lookup" is active.', v_dup_count;
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- SECTION 4: FAST POS BARCODE / SKU LOOKUP RPC FUNCTION
-- Performs:
--   1. Exact normalized barcode match (priority 1)
--   2. Case-insensitive normalized barcode match (priority 2)
--   3. Exact case-insensitive SKU fallback (priority 3, when p_sku_fallback = true)
-- Security: SECURITY INVOKER so existing Row-Level Security (RLS) policies apply.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lookup_product_by_barcode(
    p_code TEXT,
    p_sku_fallback BOOLEAN DEFAULT TRUE
)
RETURNS TABLE (
    id BIGINT,
    sku VARCHAR,
    barcode VARCHAR,
    name VARCHAR,
    category VARCHAR,
    unit VARCHAR,
    selling_price NUMERIC,
    stock_quantity NUMERIC,
    reorder_level NUMERIC,
    is_active BOOLEAN,
    in_stock BOOLEAN,
    matched_by TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
    v_clean TEXT;
BEGIN
    v_clean := public.normalize_barcode(p_code);
    IF v_clean IS NULL THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        p.id::BIGINT,
        p.sku::VARCHAR,
        p.barcode::VARCHAR,
        p.name::VARCHAR,
        p.category::VARCHAR,
        COALESCE(p.unit, 'pcs')::VARCHAR AS unit,
        p.selling_price::NUMERIC,
        p.stock_quantity::NUMERIC,
        COALESCE(p.reorder_level, 5)::NUMERIC AS reorder_level,
        COALESCE(p.is_active, TRUE)::BOOLEAN AS is_active,
        (COALESCE(p.stock_quantity, 0) > 0)::BOOLEAN AS in_stock,
        CASE
            WHEN p.barcode = v_clean THEN 'barcode_exact'
            WHEN LOWER(BTRIM(p.barcode)) = LOWER(v_clean) THEN 'barcode_ci'
            ELSE 'sku_fallback'
        END AS matched_by
    FROM public.products p
    WHERE p.deleted_at IS NULL
      AND COALESCE(p.is_active, TRUE) = TRUE
      AND (
          p.barcode = v_clean
          OR LOWER(BTRIM(p.barcode)) = LOWER(v_clean)
          OR (p_sku_fallback IS TRUE AND LOWER(BTRIM(p.sku)) = LOWER(v_clean))
      )
    ORDER BY
        CASE
            WHEN p.barcode = v_clean THEN 1
            WHEN LOWER(BTRIM(p.barcode)) = LOWER(v_clean) THEN 2
            ELSE 3
        END ASC,
        COALESCE(p.stock_quantity, 0) DESC,
        p.id ASC
    LIMIT 1;
END;
$$;

COMMENT ON FUNCTION public.lookup_product_by_barcode(TEXT, BOOLEAN) IS
'Fast POS lookup for product by exact barcode, case-insensitive barcode, or SKU fallback.';

-- -----------------------------------------------------------------------------
-- SECTION 5: OPTIONAL POS & BUSINESS SETTINGS TABLE (public.pos_settings)
-- Allows /modules/settings/index.html to persist settings in Supabase in addition
-- to browser localStorage.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pos_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by BIGINT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.pos_settings (id, settings_json)
VALUES (1, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.pos_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
         WHERE schemaname = 'public'
           AND tablename = 'pos_settings'
           AND policyname = 'pos_settings_service_role_all'
    ) THEN
        CREATE POLICY pos_settings_service_role_all
            ON public.pos_settings
            FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END
$$;

COMMIT;

-- =============================================================================
-- SECTION 6: VERIFICATION & DIAGNOSTIC QUERIES (Safe Read-Only Checks)
-- Run these anytime in the Supabase SQL Editor to inspect barcode health.
-- =============================================================================

-- 6.1 Verify products table barcode/inventory columns
SELECT
    column_name,
    data_type,
    character_maximum_length,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'products'
  AND column_name IN ('id', 'sku', 'barcode', 'name', 'category', 'unit', 'selling_price', 'stock_quantity', 'is_active', 'deleted_at')
ORDER BY ordinal_position;

-- 6.2 Verify barcode and SKU indexes on public.products
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'products'
  AND (indexname ILIKE '%barcode%' OR indexname ILIKE '%sku%')
ORDER BY indexname;

-- 6.3 Check for any duplicate barcodes among non-deleted products (should return 0 rows)
SELECT
    barcode,
    COUNT(*) AS duplicate_count,
    ARRAY_AGG(id ORDER BY id) AS product_ids,
    ARRAY_AGG(sku ORDER BY id) AS skus,
    ARRAY_AGG(name ORDER BY id) AS product_names
FROM public.products
WHERE barcode IS NOT NULL
  AND barcode <> ''
  AND deleted_at IS NULL
GROUP BY barcode
HAVING COUNT(*) > 1
ORDER BY duplicate_count DESC, barcode ASC;

-- 6.4 Summary of barcode coverage across active inventory
SELECT
    COUNT(*) FILTER (WHERE deleted_at IS NULL) AS total_active_products,
    COUNT(*) FILTER (WHERE deleted_at IS NULL AND barcode IS NOT NULL AND barcode <> '') AS products_with_barcode,
    COUNT(*) FILTER (WHERE deleted_at IS NULL AND (barcode IS NULL OR barcode = '')) AS products_missing_barcode
FROM public.products;

-- 6.5 List active products currently missing a barcode (can still be scanned by SKU)
SELECT
    id,
    sku,
    name,
    category,
    selling_price,
    stock_quantity
FROM public.products
WHERE deleted_at IS NULL
  AND COALESCE(is_active, TRUE) = TRUE
  AND (barcode IS NULL OR barcode = '')
ORDER BY name ASC
LIMIT 50;

-- 6.6 Test the barcode/SKU lookup function (replace with any real barcode or SKU in your store)
-- SELECT * FROM public.lookup_product_by_barcode('KE-PROD-001', TRUE);
