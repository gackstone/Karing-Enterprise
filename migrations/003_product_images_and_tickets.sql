-- =============================================================================
-- Migration 003: Product Images, Sales Ticket Enhancements & Security Audit Logs
-- File: migrations/003_product_images_and_tickets.sql
-- Target Database: Supabase / PostgreSQL (public schema)
-- Safety: 100% Additive, Non-Destructive, Idempotent (Safe to run multiple times)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- SECTION 1: PRODUCT IMAGE COLUMNS (Additive)
-- -----------------------------------------------------------------------------
ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS image_url TEXT,
    ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.products.image_url IS 'Primary product image URL or storage reference.';
COMMENT ON COLUMN public.products.images IS 'JSON array of secondary or gallery product images.';

-- -----------------------------------------------------------------------------
-- SECTION 2: SALES TICKET & STATUS INDEXES
-- -----------------------------------------------------------------------------
ALTER TABLE public.sales
    ADD COLUMN IF NOT EXISTS ticket_number VARCHAR(100);

-- Backfill ticket_number from reference where NULL
UPDATE public.sales
SET ticket_number = reference
WHERE ticket_number IS NULL AND reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sales_ticket_number
    ON public.sales (ticket_number)
    WHERE ticket_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sales_created_at_desc
    ON public.sales (created_at DESC);

-- -----------------------------------------------------------------------------
-- SECTION 3: AUDIT LOGS FOR APPLICATION SECURITY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES public.users(id) ON DELETE SET NULL,
    action VARCHAR(64) NOT NULL,
    entity VARCHAR(64),
    entity_id VARCHAR(64),
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(45),
    user_agent TEXT,
    status VARCHAR(20) DEFAULT 'success',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);

-- -----------------------------------------------------------------------------
-- SECTION 4: SUPABASE STORAGE BUCKET CONFIGURATION (Informational / RLS setup)
-- -----------------------------------------------------------------------------
-- Insert product-images bucket if not existing (in storage.buckets)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
        INSERT INTO storage.buckets (id, name, public)
        VALUES ('product-images', 'product-images', true)
        ON CONFLICT (id) DO UPDATE SET public = true;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Notice: Storage bucket table not directly accessible via SQL client, storage managed via Supabase API.';
END $$;

COMMIT;
