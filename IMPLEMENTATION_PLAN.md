# ANTIGRAVITY MASTER IMPLEMENTATION PLAN — KARING POS SYSTEM

## 1. Existing Architecture & System Anatomy
- **Architecture**: Single Page / Multi-Module HTML5 Progressive Web App with Node.js serverless functions (`api/*.js` powered by `lib/*.js` using `createVercelAdapter`).
- **Database & Storage**: Supabase (PostgreSQL with Row Level Security, RPC/REST client).
- **Authentication**: JWT token-based authentication via `lib/auth.js` with bcrypt password verification, stored in `localStorage` and sent via `Authorization: Bearer <token>`.
- **Existing User Roles**: `super_admin`, `admin`, `cashier`.
- **Key Modules**:
  - POS Checkout (`modules/pos/pos_checkout.html`, `assets/js/pos_checkout.js`)
  - Inventory (`modules/inventory/index.html`, `lib/products.js`, `lib/entities.js`)
  - Receipts (`modules/receipts/receipt.html`, `lib/receipts.js`)
  - Customers, Suppliers, Employees, Expenses (`modules/*/index.html`, `lib/entities.js`)
  - Reports (`modules/reports/index.html`, `lib/reports.js`)
  - Users Management (`modules/users/index.html`, `lib/users.js`)
  - Settings (`modules/settings/index.html`, `lib/entities.js`)

## 2. Workflows To Preserve Unchanged
- Point-of-Sale barcode scanning (hardware, camera, manual), cart calculation, and decimal/fractional unit purchases.
- M-PESA STK Push checkout and callback status polling.
- Stock deduction logic upon completed sale (`payment_status === 'paid'`).
- Role-based navigation rules and responsive layouts.
- Settings storage and synchronization.
- Existing reporting filters, date validation, and metrics calculation.

## 3. Database Schema Changes & Migrations (`migrations/003_product_images_and_tickets.sql`)
1. **Product Images**:
   - Add `image_url` (TEXT) and `images` (JSONB default '[]'::jsonb) columns to `public.products` (safe additive `IF NOT EXISTS`).
   - Create Supabase storage bucket `product-images` policy recommendations.
2. **Sales Tickets & Audit**:
   - Ensure `sales.ticket_number` or unique reference is indexed and searchable.
   - Create `public.audit_logs` table (id, user_id, action, entity, entity_id, details, ip_address, created_at) with RLS policies.
   - Create `public.auth_rate_limits` or server-side memory rate limiter for brute-force protection.

## 4. Feature Implementation Details

### Feature 1: Product Inventory Image Management
- **Backend**:
  - Create `api/upload.js` and `lib/upload.js` supporting base64/multipart uploads to Supabase Storage (bucket `product-images`) or fallback safe storage path.
  - Server-side validation: format allowlist (JPEG, PNG, WebP, GIF), magic bytes verification, max file size (5MB), sanitization of filenames.
  - Update `lib/entities.js` to allow `image_url` and `images` in `ENTITY_CONFIGS.products.fields`.
  - Update `lib/products.js` to return `image_url` and `images` in product lists and barcode lookup.
- **Frontend**:
  - Update `modules/inventory/index.html`: add image upload input with preview, remove button, thumbnail column in product table, and fallback placeholder.
  - Update `modules/pos/pos_checkout.html` & `assets/js/pos_checkout.js`: display product image thumbnails in product grid cards with clean fallback.

### Feature 2: Sales Ticketing & Printable Professional Receipts
- **Backend**:
  - `lib/checkout.js`: Ensure robust ticket number generation (`TICKET-YYYYMMDD-HHMMSS-RAND`), store both `reference` and ticket metadata. Ensure atomic stock deduction and idempotent checkout.
  - `lib/receipts.js`: Return full business profile from `pos_settings`, staff name, SKU, item discounts, tax breakdown, and ticket reference.
- **Frontend**:
  - `modules/receipts/receipt.html`:
    - Professional, responsive layout supporting 80mm thermal, 58mm compact, and A4 print modes.
    - Print-specific CSS (`@media print`) hiding navigation, buttons, and system chrome.
    - Print Receipt button and format switchers.
  - `modules/pos/pos_checkout.html`: Immediate post-checkout modal with "Print Receipt", "View Ticket", and clean reset without double deduction.
  - Ticket History View: Enable receipt search and reprinting from reports / sales tickets.

### Feature 3: Comprehensive Application Security Layer
- **Authentication Hardening**:
  - Rate limiting on `/api/auth/login` to prevent brute-force attacks.
  - Constant-time comparison and sanitization.
  - Invalidate tokens / session state properly on logout.
- **Role-Based Access Control**:
  - Strict role checks on all API endpoints (`lib/entities.js`, `lib/products.js`, `lib/users.js`, `lib/reports.js`).
  - Cashiers strictly limited to POS checkout and receipt retrieval.
- **API & Database Protection**:
  - Strict input sanitization, XSS protection headers, CSP, CORS headers, frame options.
  - Audit logging system in `lib/audit.js` recording login attempts, stock changes, sales, and administrative mutations.

### Feature 4: Public Landing Page & Logout Redirection
- **Landing Page (`landing.html` & routing in `index.html` / `vercel.json`)**:
  - Create native public landing page matching Karing POS branding (`--ui-brand`, `#176b5b`, `#18181b`), showcasing features (POS, Inventory, Receipts, Daraja M-PESA, Security).
  - Prominent "Sign In" / "Launch Terminal" action.
  - Routing logic:
    - Root URL (`/` or `index.html`): If unauthenticated, display landing page; if authenticated, load POS dashboard.
    - Protected routes: redirect unauthenticated visitors to `/login.html`.
    - Logout action: clears local/session storage, notifies backend, and redirects to root landing page.
- **PWA / SW Integration**:
  - Ensure service worker caches landing assets for offline readiness while preserving auth redirects.

## 5. Potential Compatibility Risks & Mitigations
- *Risk*: Modifying `index.html` might break existing dashboard bookmarks.
  *Mitigation*: Keep dashboard content intact; dynamically toggle or route smoothly based on auth state, or provide `/dashboard.html` rewrite while root `/` cleanly serves landing to guests and dashboard to logged-in users.
- *Risk*: Products created before image support might fail queries.
  *Mitigation*: `image_url` defaults to `NULL`, code uses graceful SVG/icon fallbacks everywhere.
