const { APPLICATION_TABLES } = require('./config');

const EXTENSIONS_SQL = `-- ============================================================================
-- KARING POS — POSTGRESQL EXTENSIONS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA public;
`;

const ROLES_SQL = `-- ============================================================================
-- KARING POS — DATABASE ROLES & SEARCH PATH CONFIGURATION
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END
$$;

ALTER ROLE postgres SET search_path TO public, extensions;
`;

const SCHEMA_SQL = `-- ============================================================================
-- KARING POS — COMPLETE PRODUCTION DATABASE SCHEMA (POSTGRESQL / SUPABASE)
-- ============================================================================

-- 1. Staff & Authentication Users Table
CREATE TABLE IF NOT EXISTS public.users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'cashier' CHECK (role IN ('super_admin', 'admin', 'cashier')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Products & Inventory Table (Supports fractional quantities NUMERIC(12,4), images, units, soft-delete)
CREATE TABLE IF NOT EXISTS public.products (
  id BIGSERIAL PRIMARY KEY,
  sku VARCHAR(80) NOT NULL UNIQUE,
  barcode VARCHAR(120) NULL,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(120) NOT NULL DEFAULT 'General',
  cost_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  stock_quantity NUMERIC(12,4) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(12,4) NOT NULL DEFAULT 5,
  unit VARCHAR(40) NOT NULL DEFAULT 'pcs',
  image_url TEXT NULL,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Customers Table
CREATE TABLE IF NOT EXISTS public.customers (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  email VARCHAR(190) NULL,
  balance NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  address VARCHAR(255) NULL,
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS balance NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS address VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS loyalty_points INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_spent NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

-- 4. Suppliers Table
CREATE TABLE IF NOT EXISTS public.suppliers (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  contact_person VARCHAR(140) NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  email VARCHAR(190) NULL,
  category VARCHAR(120) NULL DEFAULT 'General',
  balance NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  address VARCHAR(255) NULL,
  status VARCHAR(40) NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.suppliers
  ALTER COLUMN status DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS category VARCHAR(120) NULL DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS balance NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS address VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

-- 5. Employees Table
CREATE TABLE IF NOT EXISTS public.employees (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(190) NULL,
  role VARCHAR(100) NULL DEFAULT 'Staff',
  shift VARCHAR(80) NULL DEFAULT 'Day',
  position VARCHAR(100) NULL DEFAULT 'Staff',
  department VARCHAR(100) NULL,
  salary NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(40) NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  hired_date DATE NULL,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.employees
  ALTER COLUMN email DROP NOT NULL,
  ALTER COLUMN position DROP NOT NULL,
  ALTER COLUMN status DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS role VARCHAR(100) NULL DEFAULT 'Staff',
  ADD COLUMN IF NOT EXISTS shift VARCHAR(80) NULL DEFAULT 'Day',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

-- 6. Expenses Table
CREATE TABLE IF NOT EXISTS public.expenses (
  id BIGSERIAL PRIMARY KEY,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category VARCHAR(100) NOT NULL DEFAULT 'General',
  description TEXT NULL,
  title VARCHAR(180) NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  payment_method VARCHAR(40) NULL DEFAULT 'cash',
  notes TEXT NULL,
  created_by BIGINT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.expenses
  ALTER COLUMN title DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS description TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40) NULL DEFAULT 'cash',
  ADD COLUMN IF NOT EXISTS notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

-- 7. Sales & Receipts Header Table
CREATE TABLE IF NOT EXISTS public.sales (
  id BIGSERIAL PRIMARY KEY,
  reference VARCHAR(80) NOT NULL UNIQUE,
  ticket_number VARCHAR(100) NULL,
  customer_id BIGINT NULL REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name VARCHAR(160) NOT NULL DEFAULT 'Walk-in Customer',
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  discount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  tax NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  total NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  payment_method VARCHAR(40) NOT NULL DEFAULT 'cash',
  payment_status VARCHAR(40) NOT NULL DEFAULT 'paid',
  cashier_id BIGINT NULL CONSTRAINT sales_cashier_id_fkey REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Sale Line Items Table
CREATE TABLE IF NOT EXISTS public.sale_items (
  id BIGSERIAL PRIMARY KEY,
  sale_id BIGINT NOT NULL CONSTRAINT sale_items_sale_id_fkey REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id BIGINT NULL CONSTRAINT sale_items_product_id_fkey REFERENCES public.products(id) ON DELETE SET NULL,
  product_name VARCHAR(180) NULL DEFAULT '',
  sku VARCHAR(80) NULL DEFAULT '',
  quantity NUMERIC(12,4) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  line_total NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sale_items
  ALTER COLUMN product_name DROP NOT NULL,
  ALTER COLUMN sku DROP NOT NULL;

-- 9. M-Pesa & PayHero Transactions Table
CREATE TABLE IF NOT EXISTS public.mpesa_transactions (
  id BIGSERIAL PRIMARY KEY,
  sale_id BIGINT NULL CONSTRAINT mpesa_transactions_sale_id_fkey REFERENCES public.sales(id) ON DELETE SET NULL,
  phone_number VARCHAR(40) NULL,
  phone VARCHAR(40) NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  merchant_request_id VARCHAR(120) NULL,
  checkout_request_id VARCHAR(120) NULL,
  receipt_number VARCHAR(80) NULL,
  mpesa_receipt VARCHAR(80) NULL,
  result_code VARCHAR(40) NULL,
  result_description TEXT NULL,
  result_desc TEXT NULL,
  transaction_date TEXT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'pending',
  raw_callback JSONB NULL,
  raw_callback_payload TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.mpesa_transactions
  ADD COLUMN IF NOT EXISTS phone_number VARCHAR(40) NULL,
  ADD COLUMN IF NOT EXISTS receipt_number VARCHAR(80) NULL,
  ADD COLUMN IF NOT EXISTS result_description TEXT NULL,
  ADD COLUMN IF NOT EXISTS transaction_date TEXT NULL,
  ADD COLUMN IF NOT EXISTS raw_callback JSONB NULL;

-- 10. POS Settings & Configuration Table
CREATE TABLE IF NOT EXISTS public.pos_settings (
  id BIGSERIAL PRIMARY KEY,
  setting_key VARCHAR(120) NULL UNIQUE,
  setting_value JSONB NULL,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by BIGINT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pos_settings
  ALTER COLUMN setting_key DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS settings_json JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 11. Security & Activity Audit Logs Table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  action VARCHAR(120) NOT NULL,
  entity VARCHAR(80) NULL,
  entity_id VARCHAR(64) NULL,
  details JSONB NULL DEFAULT '{}'::jsonb,
  metadata JSONB NULL,
  ip_address VARCHAR(64) NULL,
  user_agent TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'success',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.audit_logs
  ALTER COLUMN entity DROP NOT NULL,
  ALTER COLUMN entity_id TYPE VARCHAR(64) USING entity_id::text,
  ADD COLUMN IF NOT EXISTS details JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS metadata JSONB NULL,
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'success';

-- ============================================================================
-- PERFORMANCE & LOOKUP INDEXES (Migrations 001 - 004 + Barcode Scanner)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_products_barcode_lookup
  ON public.products (barcode)
  WHERE barcode IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_pos_active_name
  ON public.products (is_active, deleted_at, name);

CREATE INDEX IF NOT EXISTS idx_products_category_active
  ON public.products (category)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_products_name_trgm
  ON public.products USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_products_sku_trgm
  ON public.products USING gin (sku gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_products_category_trgm
  ON public.products USING gin (category gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_sales_ticket_number
  ON public.sales (ticket_number);

CREATE INDEX IF NOT EXISTS idx_sales_created_at
  ON public.sales (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sales_cashier_id
  ON public.sales (cashier_id);

CREATE INDEX IF NOT EXISTS idx_sales_payment_status
  ON public.sales (payment_status, payment_method);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id
  ON public.sale_items (sale_id);

CREATE INDEX IF NOT EXISTS idx_sale_items_product_id
  ON public.sale_items (product_id);

CREATE INDEX IF NOT EXISTS idx_mpesa_transactions_sale_id
  ON public.mpesa_transactions (sale_id);

CREATE INDEX IF NOT EXISTS idx_mpesa_transactions_checkout_req
  ON public.mpesa_transactions (checkout_request_id);

CREATE INDEX IF NOT EXISTS idx_expenses_expense_date
  ON public.expenses (expense_date DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
  ON public.audit_logs (user_id);
`;

const FUNCTIONS_SQL = `-- ============================================================================
-- KARING POS — DATABASE FUNCTIONS & TRIGGERS
-- ============================================================================

-- 1. Automatic updated_at timestamp trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Attach updated_at triggers idempotently
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'products', 'customers', 'suppliers', 'employees', 'expenses', 'sales', 'mpesa_transactions', 'pos_settings']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', t, t);
  END LOOP;
END;
$$;

-- 2. Barcode normalization helper function
CREATE OR REPLACE FUNCTION public.normalize_barcode(raw_code TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT NULLIF(
    REGEXP_REPLACE(TRIM(COALESCE(raw_code, '')), '[\\x00-\\x1F\\x7F\\s]+', '', 'g'),
    ''
  );
$$;

-- 3. Fast single-roundtrip barcode lookup RPC function
CREATE OR REPLACE FUNCTION public.lookup_product_by_barcode(scan_code TEXT)
RETURNS SETOF public.products
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cleaned AS (
    SELECT
      public.normalize_barcode(scan_code) AS exact_code,
      LTRIM(public.normalize_barcode(scan_code), '0') AS stripped_code
  )
  SELECT p.*
  FROM public.products p
  CROSS JOIN cleaned c
  WHERE c.exact_code IS NOT NULL
    AND p.is_active = TRUE
    AND p.deleted_at IS NULL
    AND (
      p.barcode = c.exact_code
      OR UPPER(p.sku) = UPPER(c.exact_code)
      OR (
        Length(c.stripped_code) >= 8
        AND LTRIM(COALESCE(p.barcode, ''), '0') = c.stripped_code
      )
    )
  ORDER BY
    CASE
      WHEN p.barcode = c.exact_code THEN 1
      WHEN UPPER(p.sku) = UPPER(c.exact_code) THEN 2
      ELSE 3
    END,
    p.id ASC
  LIMIT 1;
$$;

-- 4. Administrative parameterized SQL execution helper (service_role only)
CREATE OR REPLACE FUNCTION public.execute_query(query_text TEXT, query_params JSONB DEFAULT '[]'::jsonb)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
BEGIN
  EXECUTE 'SELECT COALESCE(jsonb_agg(row_to_json(t)), ''[]''::jsonb) FROM (' || query_text || ') t'
  INTO result;
  RETURN COALESCE(result, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.execute_query(TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_query(TEXT, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.normalize_barcode(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.lookup_product_by_barcode(TEXT) TO anon, authenticated, service_role;
`;

const POLICIES_SQL = `-- ============================================================================
-- KARING POS — ROW LEVEL SECURITY (RLS) & STORAGE POLICIES
-- ============================================================================
-- Enable RLS across all application tables so direct PostgREST access is protected
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mpesa_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Service Role Full Access Policies (Used by Backend Serverless APIs in lib/*.js)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'products', 'customers', 'suppliers', 'employees',
    'expenses', 'sales', 'sale_items', 'mpesa_transactions', 'pos_settings', 'audit_logs'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "service_role_full_access_%I" ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY "service_role_full_access_%I" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      t, t
    );
  END LOOP;
END;
$$;

-- Authenticated Read Access for Products (Active catalog)
DROP POLICY IF EXISTS "authenticated_read_active_products" ON public.products;
CREATE POLICY "authenticated_read_active_products"
  ON public.products
  FOR SELECT
  TO authenticated
  USING (deleted_at IS NULL);

-- Storage Bucket Policies for product-images
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "Public read access for product-images" ON storage.objects;
    CREATE POLICY "Public read access for product-images"
      ON storage.objects
      FOR SELECT
      TO public
      USING (bucket_id = 'product-images');

    DROP POLICY IF EXISTS "Service role full access for product-images" ON storage.objects;
    CREATE POLICY "Service role full access for product-images"
      ON storage.objects
      FOR ALL
      TO service_role
      USING (bucket_id = 'product-images')
      WITH CHECK (bucket_id = 'product-images');
  END IF;
END;
$$;
`;

const GRANTS_SQL = `-- ============================================================================
-- KARING POS — SCHEMA, TABLE & SEQUENCE GRANTS
-- ============================================================================
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT SELECT ON public.products TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO postgres, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON SEQUENCES TO postgres, service_role;
`;

function generateSequencesSql() {
  const lines = [
    '-- ============================================================================',
    '-- KARING POS — SEQUENCE SYNCHRONIZATION (SETVAL TO MAX ID)',
    '-- ============================================================================'
  ];
  for (const table of APPLICATION_TABLES) {
    lines.push(
      `SELECT setval(pg_get_serial_sequence('public.${table}', 'id'), COALESCE((SELECT MAX(id) FROM public.${table}), 1), (SELECT COUNT(*) > 0 FROM public.${table}));`
    );
  }
  return lines.join('\n') + '\n';
}

const MIGRATION_HISTORY_SQL = `-- ============================================================================
-- KARING POS — SCHEMA MIGRATION HISTORY
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.schema_migrations (
  id BIGSERIAL PRIMARY KEY,
  version VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "service_role_full_access_schema_migrations" ON public.schema_migrations;
CREATE POLICY "service_role_full_access_schema_migrations"
  ON public.schema_migrations
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT ALL PRIVILEGES ON TABLE public.schema_migrations TO postgres, service_role;
GRANT ALL PRIVILEGES ON SEQUENCE public.schema_migrations_id_seq TO postgres, service_role;

INSERT INTO public.schema_migrations (version, name)
VALUES
  ('001', '001_convert_stock_quantity_to_numeric.sql'),
  ('002', '002_products_barcode_unique_index.sql'),
  ('003', '003_product_images_and_tickets.sql'),
  ('004', '004_pos_product_performance_indexes.sql'),
  ('005', '005_supabase_production_migration_dthbgqfmndxnsdwfxpgj.sql')
ON CONFLICT (version) DO NOTHING;
`;

function sqlLiteral(val, isJsonb = false) {
  if (val === null || val === undefined) return isJsonb ? "'[]'::jsonb" : 'NULL';
  if (isJsonb) {
    let jsonStr;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) {
        jsonStr = '[]';
      } else {
        try {
          JSON.parse(trimmed);
          jsonStr = trimmed;
        } catch (_) {
          jsonStr = JSON.stringify([trimmed]);
        }
      }
    } else {
      jsonStr = JSON.stringify(val);
    }
    return `'${jsonStr.replace(/'/g, "''")}'::jsonb`;
  }
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '0';
  if (typeof val === 'object') {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function generateDataSql(dataset) {
  const out = [
    '-- ============================================================================',
    '-- KARING POS — PRODUCTION BUSINESS DATA RESTORATION SCRIPT (data.sql)',
    `-- Generated At: ${new Date().toISOString()}`,
    '-- Preserves all original Primary Keys, Foreign Keys, Timestamps, and Hashes',
    '-- ============================================================================',
    'BEGIN;',
    ''
  ];

  const tableSpecs = [
    {
      name: 'users',
      columns: ['id', 'name', 'email', 'password_hash', 'role', 'is_active', 'last_login_at', 'created_at', 'updated_at'],
      jsonbCols: []
    },
    {
      name: 'products',
      columns: [
        'id', 'sku', 'barcode', 'name', 'category', 'cost_price', 'selling_price',
        'stock_quantity', 'reorder_level', 'unit', 'image_url', 'images',
        'is_active', 'deleted_at', 'created_at', 'updated_at'
      ],
      jsonbCols: ['images']
    },
    {
      name: 'customers',
      columns: ['id', 'name', 'phone', 'email', 'balance', 'notes', 'is_active', 'deleted_at', 'created_at', 'updated_at'],
      jsonbCols: []
    },
    {
      name: 'suppliers',
      columns: ['id', 'name', 'contact_person', 'phone', 'email', 'category', 'balance', 'is_active', 'deleted_at', 'created_at', 'updated_at'],
      jsonbCols: []
    },
    {
      name: 'employees',
      columns: ['id', 'name', 'phone', 'email', 'role', 'shift', 'salary', 'is_active', 'deleted_at', 'created_at', 'updated_at'],
      jsonbCols: []
    },
    {
      name: 'expenses',
      columns: ['id', 'expense_date', 'category', 'description', 'amount', 'payment_method', 'deleted_at', 'created_at', 'updated_at'],
      jsonbCols: []
    },
    {
      name: 'sales',
      columns: [
        'id', 'reference', 'ticket_number', 'customer_id', 'customer_name',
        'subtotal', 'discount', 'tax', 'total', 'payment_method',
        'payment_status', 'cashier_id', 'created_at', 'updated_at'
      ],
      jsonbCols: []
    },
    {
      name: 'sale_items',
      columns: ['id', 'sale_id', 'product_id', 'product_name', 'sku', 'quantity', 'unit_price', 'line_total', 'created_at'],
      jsonbCols: []
    },
    {
      name: 'mpesa_transactions',
      columns: [
        'id', 'sale_id', 'phone_number', 'amount', 'merchant_request_id',
        'checkout_request_id', 'receipt_number', 'result_code', 'result_description',
        'transaction_date', 'status', 'raw_callback', 'created_at', 'updated_at'
      ],
      jsonbCols: ['raw_callback']
    },
    {
      name: 'pos_settings',
      columns: ['id', 'setting_key', 'setting_value', 'settings_json', 'updated_by', 'created_at', 'updated_at'],
      jsonbCols: ['setting_value', 'settings_json']
    },
    {
      name: 'audit_logs',
      columns: ['id', 'user_id', 'action', 'entity', 'entity_id', 'details', 'metadata', 'ip_address', 'user_agent', 'status', 'created_at'],
      jsonbCols: ['details', 'metadata']
    }
  ];

  for (const spec of tableSpecs) {
    const rows = Array.isArray(dataset[spec.name]) ? dataset[spec.name] : [];
    out.push(`-- Table: public.${spec.name} (${rows.length} records)`);
    for (const row of rows) {
      const vals = spec.columns.map((col) => {
        let v = row[col];
        if (spec.name === 'sales' && col === 'updated_at' && !v) {
          v = row.created_at || new Date().toISOString();
        }
        if (spec.name === 'products' && col === 'images' && (v === null || v === undefined)) {
          v = [];
        }
        if (spec.name === 'products' && col === 'unit' && !v) {
          v = 'pcs';
        }
        return sqlLiteral(v, spec.jsonbCols.includes(col));
      });
      const updateSet = spec.columns
        .filter((c) => c !== 'id')
        .map((c) => `${c} = EXCLUDED.${c}`)
        .join(', ');
      out.push(
        `INSERT INTO public.${spec.name} (${spec.columns.join(', ')}) OVERRIDING SYSTEM VALUE VALUES (${vals.join(', ')}) ON CONFLICT (id) DO UPDATE SET ${updateSet};`
      );
    }
    out.push('');
  }

  out.push('COMMIT;');
  return out.join('\n') + '\n';
}

module.exports = {
  EXTENSIONS_SQL,
  ROLES_SQL,
  SCHEMA_SQL,
  FUNCTIONS_SQL,
  POLICIES_SQL,
  GRANTS_SQL,
  MIGRATION_HISTORY_SQL,
  generateSequencesSql,
  generateDataSql
};
