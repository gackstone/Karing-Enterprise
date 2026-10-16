-- =============================================================================
-- Migration: 004_pos_product_performance_indexes.sql
-- Project:   BizzFlow POS (Supabase / PostgreSQL)
-- Purpose:
--   1. Accelerate POS Checkout product search, filtering, and barcode lookups.
--   2. Add composite B-tree index on active, non-deleted in-stock products.
--   3. Add partial indexes on SKU, category, and name for instantaneous queries.
--   4. Enable pg_trgm extension if available for lightning-fast ILIKE searches.
--
-- Safety Guarantees:
--   - 100% Additive, non-destructive, and idempotent.
--   - Safe to run multiple times in Supabase SQL Editor.
-- =============================================================================

BEGIN;

-- 1. Enable pg_trgm for fast text search on product names if allowed
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Composite partial index for the primary POS grid query:
--    WHERE deleted_at IS NULL AND is_active = true AND stock_quantity > 0
CREATE INDEX IF NOT EXISTS idx_products_pos_active_stock
  ON public.products (stock_quantity DESC, id ASC)
  WHERE deleted_at IS NULL AND is_active = true;

-- 3. Category filtering index for active products
CREATE INDEX IF NOT EXISTS idx_products_category_active
  ON public.products (category, name)
  WHERE deleted_at IS NULL AND is_active = true;

-- 4. Case-insensitive SKU index for scanning & SKU search fallback
CREATE INDEX IF NOT EXISTS idx_products_sku_lookup
  ON public.products (LOWER(sku))
  WHERE deleted_at IS NULL;

-- 5. Barcode lookup index (reinforcing migration 002)
CREATE INDEX IF NOT EXISTS idx_products_barcode_lookup
  ON public.products (barcode)
  WHERE barcode IS NOT NULL AND barcode <> '' AND deleted_at IS NULL;

-- 6. Trigram index on name for instant substring matching (e.g. name ILIKE '%flour%')
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_products_name_trgm
      ON public.products USING gin (name gin_trgm_ops)
      WHERE deleted_at IS NULL AND is_active = true;
  ELSE
    -- Standard B-tree lowercase index fallback if extension cannot be created
    CREATE INDEX IF NOT EXISTS idx_products_name_lower
      ON public.products (LOWER(name))
      WHERE deleted_at IS NULL AND is_active = true;
  END IF;
END $$;

COMMIT;
