# Karing Enterprise POS — Vercel Environment & Production Configuration Guide

**Repository:** `https://github.com/gackstonew-lgtm/POS-SYSTEM.git`  
**Production Domain:** `https://karingpos.shop` / `https://www.karingpos.shop`  
**Architecture:** Static HTML5/Bootstrap 5/Vanilla JS Frontend + Vercel Serverless Functions (`/api/*.js` → `/lib/*.js`) + Supabase PostgreSQL (`@supabase/supabase-js`)

---

## 1. Root Cause of Production Login Error (`"Server auth is not configured."`)

When submitting the login form on `https://karingpos.shop/login.html`:
1. `login.html` calls `KaringApi.login(email, password)` in [`assets/js/api.js`](assets/js/api.js).
2. `KaringApi.login` sends `POST /api/auth/login`.
3. [`vercel.json`](vercel.json) rewrites `/api/auth/:path*` to `/api/auth` ([`api/auth.js`](api/auth.js)), which invokes `exports.handler` in [`lib/auth.js`](lib/auth.js).
4. Lines 91–94 of [`lib/auth.js`](lib/auth.js) execute:
   ```javascript
   const secret = process.env.JWT_SECRET;
   if (!secret) {
     return jsonResponse(500, { success: false, message: 'Server auth is not configured.' });
   }
   ```
5. Because `JWT_SECRET` is missing in Vercel's **Production** Environment Variables, `/api/auth/login` immediately returns `HTTP 500 Internal Server Error` with `{"success": false, "message": "Server auth is not configured."}`.

---

## 2. Complete Environment Variable Inventory

Only **3 environment variables** are strictly required for core POS operation (Authentication, Dashboard, POS Checkout, Inventory, Customers, Suppliers, Employees, Expenses, Receipts, Reports, Users, Settings), and **6 additional variables** are required if live Safaricom M-Pesa Daraja STK Push is used.

| Variable Name | Required or Optional | Scope | Where Used (`File:Line`) | Purpose | Expected Format | Production Value Source | Security Classification | Safe to Expose to Browser? |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `JWT_SECRET` | **REQUIRED** | Server-Side | `lib/auth.js:6`, `lib/auth.js:76`, `lib/auth.js:91` (`tests/checkout_test.js:9`, `tests/reports_comprehensive_test.js:7`) | Signs and verifies Karing POS 24-hour HS256 JWT session tokens (`Authorization: Bearer <token>`) | 128-character hexadecimal string (64 random bytes) | Generate using Node.js `crypto.randomBytes(64).toString('hex')` | **SERVER-ONLY SECRET** | **NO** |
| `SUPABASE_URL` | **REQUIRED** | Server-Side | `lib/db.js:9` | Base URL for the Supabase project hosting `public.users`, `public.products`, `public.sales`, `public.sale_items`, etc. | `https://<project-ref>.supabase.co` | Supabase Dashboard → Project Settings → API → Project URL | **SERVER-ONLY CONFIGURATION** | **NO** (Used only in `/api` serverless functions) |
| `SUPABASE_SERVICE_ROLE_KEY` | **REQUIRED** | Server-Side | `lib/db.js:10` | Authenticates the backend `@supabase/supabase-js` client with full service-role privileges | Supabase `service_role` JWT string (`eyJhbGciOiJIUzI1NiIs...`) | Supabase Dashboard → Project Settings → API → Project API keys → `service_role` (`secret`) | **SERVER-ONLY SECRET** | **NO (CRITICAL — Bypasses RLS)** |
| `MPESA_ENVIRONMENT` | **OPTIONAL** *(Required if M-Pesa STK Push is used)* | Server-Side | `lib/mpesa.js:5`, `lib/mpesa.js:13` | Selects Safaricom Daraja base URL (`production` → `https://api.safaricom.co.ke`; `sandbox` → `https://sandbox.safaricom.co.ke`) | Exact lowercase string: `production` (or `sandbox` for testing) | Manual configuration (`production` for live store) | **SERVER-ONLY CONFIGURATION** | **NO** |
| `MPESA_CONSUMER_KEY` | **OPTIONAL** *(Required if M-Pesa STK Push is used)* | Server-Side | `lib/mpesa.js:6`, `lib/mpesa.js:77` | OAuth2 Consumer Key used to request Daraja access tokens | Alphanumeric string from Safaricom Daraja | Safaricom Daraja Portal (`developer.safaricom.co.ke`) → My Apps → Production App | **SERVER-ONLY SECRET** | **NO** |
| `MPESA_CONSUMER_SECRET` | **OPTIONAL** *(Required if M-Pesa STK Push is used)* | Server-Side | `lib/mpesa.js:7`, `lib/mpesa.js:77` | OAuth2 Consumer Secret used to request Daraja access tokens | Alphanumeric string from Safaricom Daraja | Safaricom Daraja Portal (`developer.safaricom.co.ke`) → My Apps → Production App | **SERVER-ONLY SECRET** | **NO** |
| `MPESA_SHORTCODE` | **OPTIONAL** *(Required if M-Pesa STK Push is used)* | Server-Side | `lib/mpesa.js:8`, `lib/mpesa.js:107`, `lib/mpesa.js:254`, `lib/mpesa.js:260` | Lipa Na M-Pesa Business ShortCode (`BusinessShortCode` / `PartyB`) | 5-to-7 digit numeric PayBill or BuyGoods shortcode | Safaricom M-Pesa Business Portal / Daraja Go-Live credentials | **SERVER-ONLY CONFIGURATION** | **NO** |
| `MPESA_PASSKEY` | **OPTIONAL** *(Required if M-Pesa STK Push is used)* | Server-Side | `lib/mpesa.js:9`, `lib/mpesa.js:107` | Lipa Na M-Pesa Online Passkey combined with shortcode and timestamp to generate STK password | 64-character hexadecimal string provided by Safaricom | Safaricom Daraja Go-Live email / portal for your ShortCode | **SERVER-ONLY SECRET** | **NO** |
| `MPESA_CALLBACK_URL` | **OPTIONAL** *(Required if M-Pesa STK Push is used)* | Server-Side | `lib/mpesa.js:10`, `lib/mpesa.js:262` | Public HTTPS webhook endpoint where Safaricom posts STK Push completion results | `https://www.karingpos.shop/api/mpesa-callback` | Your live production Vercel domain + `/api/mpesa-callback` | **SERVER-ONLY CONFIGURATION** | **NO** |

### Fallback Alias Variables Present in `lib/db.js` (Do Not Need to Be Set if Primary Variables Above Are Configured)
In [`lib/db.js`](lib/db.js) (lines 9–10), the code checks fallback aliases only if the primary variable is unset:
- `NEXT_PUBLIC_SUPABASE_URL` (fallback for `SUPABASE_URL` — **do not set**; use `SUPABASE_URL` instead).
- `SUPABASE_SERVICE_KEY` and `SUPABASE_KEY` (fallbacks for `SUPABASE_SERVICE_ROLE_KEY` — **do not set**; use `SUPABASE_SERVICE_ROLE_KEY` instead).

### Variables Confirmed NOT Used by Karing POS
- `DATABASE_URL` — **Not used.** Although `pg` is listed in `package.json`, no file in `api/` or `lib/` imports `pg` or connects via raw TCP PostgreSQL URI; all database operations go through `@supabase/supabase-js`.
- `SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` — **Not used.** The frontend never queries Supabase directly; all requests pass through `/api/*`.
- Email (`SMTP_*`, `RESEND_*`, `SENDGRID_*`) or Kora/Stripe keys — **Not used.**

---

## 3. Where to Obtain Each Required Value

### A. Generating `JWT_SECRET`
Run the following command in any local terminal with Node.js installed:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```
- Copy the resulting 128-character hex string and use it as `JWT_SECRET`.
- **Important:** Do **not** use your Supabase internal JWT secret, admin password, or predictable text. Karing POS signs its own application JWTs in `lib/auth.js` and verifies them in `verifyTokenFromHeader()`.

### B. Locating `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Supabase Dashboard
1. Log in to [https://supabase.com/dashboard](https://supabase.com/dashboard) and open your **Karing POS** project.
2. In the left sidebar, click **Project Settings** (the gear icon at the bottom).
3. Click **API** (under the *Configuration* section).
4. Under **Project URL**, copy the URL (`https://<project-ref>.supabase.co`) → set this as `SUPABASE_URL`.
5. Under **Project API keys**, find the row labeled **`service_role`** (`secret`, bypasses Row-Level Security):
   - Click **Reveal** and copy the JWT key (starts with `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`) → set this as `SUPABASE_SERVICE_ROLE_KEY`.
   - *(Note: Karing POS uses `@supabase/supabase-js` v2 with the standard `service_role` secret key. Do not use the `anon` `public` key.)*

---

## 4. How to Configure Variables in Vercel

1. Log in to [https://vercel.com/dashboard](https://vercel.com/dashboard).
2. Select your **POS-SYSTEM** (`karingpos.shop`) project.
3. Click **Settings** in the top navigation bar.
4. Click **Environment Variables** in the left sidebar.
5. Add or import the following variables and check **Production**, **Preview**, and **Development** for each:
   - `JWT_SECRET` *(Mark as **Sensitive** if prompted)*
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` *(Mark as **Sensitive** if prompted)*
   - *(If M-Pesa STK Push is enabled)*:
     - `MPESA_ENVIRONMENT` = `production` (for Production environment)
     - `MPESA_CONSUMER_KEY`
     - `MPESA_CONSUMER_SECRET`
     - `MPESA_SHORTCODE`
     - `MPESA_PASSKEY`
     - `MPESA_CALLBACK_URL` = `https://www.karingpos.shop/api/mpesa-callback`
6. Click **Save**.
7. **CRITICAL — Redeploy Production:**
   - Environment variable changes in Vercel only take effect on **new deployments**.
   - Go to the **Deployments** tab in Vercel → click the `•••` menu on the latest Production deployment → click **Redeploy** (leave *"Use existing Build Cache"* unchecked or default) → click **Redeploy**.

---

## 5. Admin Account & Database Authentication Architecture

- **How Users Are Stored:** Karing POS uses custom application authentication backed by the `public.users` table in Supabase PostgreSQL (it does **not** use `auth.users` / Supabase Auth).
- **Login placeholder (`admin@karing.local`):** In `login.html` line 25, `placeholder="admin@karing.local"` is only an HTML input placeholder.
- **How `POST /api/auth/login` Authenticates a User (`lib/auth.js` lines 27–84):**
  1. Queries `public.users` for `id, name, email, password_hash, role, is_active` where `email ILIKE <submitted_email>`.
  2. Checks `user && user.is_active` is truthy.
  3. Verifies `user.password_hash` starts with `$2a$`, `$2b$`, or `$2y$` (normalizing PHP `$2y$` hashes to `$2a$` for Node `bcryptjs`) and runs `bcrypt.compare(password, normalizedHash)`.
  4. Updates `last_login_at` on `public.users`.
  5. Signs `{ id, name, email, role }` with `process.env.JWT_SECRET` (`expiresIn: '24h'`) and returns `{ success: true, token, user }`.
  6. The browser stores `karing_pos_token` and `karing_pos_user` in `localStorage` and sends `Authorization: Bearer <token>` on all subsequent `/api/*` requests.

---

## 6. Production Deployment Checklist

- [ ] **Step 1:** Generate a fresh 64-byte hex `JWT_SECRET` using `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`.
- [ ] **Step 2:** Copy `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from **Supabase Dashboard → Project Settings → API**.
- [ ] **Step 3:** Add `JWT_SECRET`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` (plus `MPESA_*` variables if M-Pesa is active) in **Vercel → Settings → Environment Variables** for **Production** and **Preview**.
- [ ] **Step 4:** Trigger a **Redeploy** of the latest Production deployment in **Vercel → Deployments**.
- [ ] **Step 5:** Open `https://karingpos.shop/api/health` and confirm it returns `{"status":"ok"}`.
- [ ] **Step 6:** Open `https://karingpos.shop/login.html`, sign in with your existing active admin account, and verify `POST /api/auth/login` returns `200 OK`.
- [ ] **Step 7:** Verify Dashboard metrics (`/api/dashboard`), Inventory (`/api/entities?entity=products`), POS Checkout (`/api/products` and `/api/checkout`), Reports (`/api/reports`), and Logout (`/api/auth/logout`).

---

## 7. Security Checklist

- [ ] No `.env`, `.env.local`, or `.env.production` file containing real secrets is tracked in Git (`.gitignore` blocks `.env`, `.env.*`, and `.env*` while only allowing `.env.example`, `.env.production.example`, and `.vercel.env.example`).
- [ ] `SUPABASE_SERVICE_ROLE_KEY` and `JWT_SECRET` are never referenced in `assets/js/*` or any `.html` file.
- [ ] No `NEXT_PUBLIC_` prefix is used on any secret key.
- [ ] `lib/auth.js` has no hardcoded fallback secret in production (fails closed with HTTP 500 if `JWT_SECRET` is missing).

---

## 8. Login Troubleshooting Checklist

| Symptom / HTTP Status on `/api/auth/login` | Exact Cause | Resolution |
| :--- | :--- | :--- |
| `500 Internal Server Error` — `"Server auth is not configured."` | `process.env.JWT_SECRET` is missing or empty in the running Vercel serverless function environment. | Add `JWT_SECRET` in Vercel → Settings → Environment Variables (ensure **Production** is checked) and **Redeploy** the production deployment. |
| `500 Internal Server Error` — `"Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables"` | `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing in Vercel Environment Variables. | Add both variables in Vercel → Settings → Environment Variables for **Production** and **Redeploy**. |
| `500 Internal Server Error` — `"Invalid API key"` or `"jwt malformed"` | `SUPABASE_SERVICE_ROLE_KEY` was pasted with extra spaces/newlines or belongs to a different Supabase project than `SUPABASE_URL`. | Re-copy `Project URL` and the `service_role` secret key from the same Supabase project, update in Vercel, and **Redeploy**. |
| `401 Unauthorized` — `"Invalid email, password, or disabled account."` | Either (a) the email does not exist in `public.users`, (b) `is_active` is `false`, (c) the password does not match `password_hash`, or (d) `password_hash` in `public.users` is not a valid bcrypt hash (`$2a$`, `$2b$`, or `$2y$`). | In Supabase Table Editor (`public.users`), verify the user row exists, `is_active = true`, and `password_hash` begins with `$2a$`, `$2b$`, or `$2y$`. |
