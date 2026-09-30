-- Migration: 002_products_barcode_unique_index.sql
-- Purpose: Ensure `unit` column exists on products and create a partial unique index on non-empty barcodes for active/non-deleted products.

-- 1. Diagnostic query: list any duplicate non-empty barcodes among non-deleted products before creating the unique index.
SELECT barcode, COUNT(*) AS duplicate_count, ARRAY_AGG(id ORDER BY id) AS product_ids
FROM public.products
WHERE barcode IS NOT NULL
  AND barcode <> ''
  AND deleted_at IS NULL
GROUP BY barcode
HAVING COUNT(*) > 1;

-- 2. Ensure the `unit` column exists on products (additive and idempotent).
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS unit VARCHAR(32) DEFAULT 'pcs';

-- 3. Create partial unique index on non-empty barcodes for non-deleted products.
CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_uniq
  ON public.products (barcode)
  WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL;

-- Rollback (manual):
-- DROP INDEX IF EXISTS public.products_barcode_uniq;
-- (Note: `unit` column is additive and safe to leave in place.)
