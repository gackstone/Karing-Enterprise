# Karing Enterprise POS — Progressive Web App (PWA) Implementation Guide

**Repository:** `https://github.com/gackstonew-lgtm/POS-SYSTEM.git`  
**Production URL:** `https://karingpos.shop`  
**Display Mode:** `standalone`  
**Theme Color:** `#18181b` (`--ui-primary`) | **Background Color:** `#fafafa` (`--ui-bg`) | **Brand Mark:** `#176b5b` (`--ui-brand`)

---

## 1. File Locations

### Web App Manifest
- **Path:** [`/manifest.webmanifest`](manifest.webmanifest)
- **Content-Type:** `application/manifest+json; charset=utf-8` (configured in [`vercel.json`](vercel.json))
- **Start URL & Scope:** `start_url: "/"`, `scope: "/"`

### Service Worker
- **Path:** [`/sw.js`](sw.js)
- **Scope:** `/` (`Service-Worker-Allowed: /` and `Cache-Control: public, max-age=0, must-revalidate` configured in [`vercel.json`](vercel.json))
- **Cache Version Identifier:** `karing-pos-static-v1`

### PWA Icons & Brand Assets
All icons are stored in [`/assets/img/icons/`](assets/img/icons/) and preserve the exact Karing Enterprise (`KE` on `#176b5b`) brand mark:
- [`/assets/img/icons/icon-192x192.png`](assets/img/icons/icon-192x192.png) — `192x192` PNG (`purpose: "any"`)
- [`/assets/img/icons/icon-512x512.png`](assets/img/icons/icon-512x512.png) — `512x512` PNG (`purpose: "any"`)
- [`/assets/img/icons/icon-maskable-192x192.png`](assets/img/icons/icon-maskable-192x192.png) — `192x192` full-bleed maskable PNG (`purpose: "maskable"`)
- [`/assets/img/icons/icon-maskable-512x512.png`](assets/img/icons/icon-maskable-512x512.png) — `512x512` full-bleed maskable PNG (`purpose: "maskable"`)
- [`/assets/img/icons/apple-touch-icon.png`](assets/img/icons/apple-touch-icon.png) — `180x180` iOS/iPadOS Home Screen icon
- [`/assets/img/icons/favicon-32x32.png`](assets/img/icons/favicon-32x32.png) — `32x32` browser tab icon
- [`/assets/img/icons/icon.svg`](assets/img/icons/icon.svg) — lossless vector SVG icon

---

## 2. Install Prompt & Reusable Install Action Behavior

Implemented in `window.KaringPwa` ([`assets/js/api.js`](assets/js/api.js)) and integrated into the application sidebar ([`assets/js/layout.js`](assets/js/layout.js)):

1. **No Fake Prompts & Interaction Gate:**
   - The install prompt banner (`.pwa-prompt-card`) only renders when the browser fires a genuine `beforeinstallprompt` event (Chromium/Edge/Android) or when running in Safari on iPhone/iPad while not yet installed in standalone mode.
   - The automatic banner waits until the user has interacted with the page (`pointerdown` or `keydown`) plus a 1.8-second delay, and never appears while an active POS sale (`window.__karingCheckoutInProgress`) is submitting.
2. **7-Day Dismissal Cooldown:**
   - Clicking **"Not now"** records the timestamp in `localStorage` (`karing_pwa_dismissed_at`) and suppresses automatic banner display for 7 days across refreshes and page navigations.
3. **Reusable Sidebar Install Button (`#pwaInstallSidebarBtn`):**
   - Rendered in the sidebar footer secondary navigation right above **Logout** (`Install Karing POS`).
   - Hidden by default (`d-none` / `hidden="hidden"`).
   - Automatically becomes visible only when `KaringPwa.canManualInstall()` is true (the app is not yet running in standalone mode and either `beforeinstallprompt` is available or the device is iOS/iPadOS Safari).
   - Clicking `Install Karing POS` in the sidebar triggers the native installation prompt even if the user previously dismissed the banner, and automatically hides itself once installation completes (`appinstalled` event).

---

## 3. Platform Installation Behavior

| Platform | Browser(s) | Installation Mechanism | Installed Experience |
| :--- | :--- | :--- | :--- |
| **Windows / macOS / Linux Desktop** | Google Chrome, Microsoft Edge, Chromium | Native `beforeinstallprompt` via the **Install** banner button, the sidebar **Install Karing POS** link, or the browser address-bar install icon. | Launches in a dedicated `display: standalone` desktop window at `https://karingpos.shop/` with OS taskbar/dock integration. |
| **Android Phones & Tablets** | Chrome for Android, Samsung Internet, Edge | Native `beforeinstallprompt` WebAPK installation via the **Install** button or sidebar **Install Karing POS** action. | Installs to the Android app drawer and home screen with adaptive maskable icon, standalone window, and portrait/landscape support. |
| **iPhone & iPad (iOS / iPadOS)** | Safari | Detects iOS/iPadOS Safari when `!window.navigator.standalone` and displays the compact instruction: *"Tap Share, then choose 'Add to Home Screen'."* | Launches from the iPhone/iPad Home Screen using `apple-touch-icon.png` (`180x180`) and `apple-mobile-web-app-capable="yes"` in standalone mode without Safari toolbars. |

---

## 4. Service Worker Caching Strategy & API Exclusions

### Caching Strategies by Resource Type

| Resource Type | Paths / Scope | Strategy | Rationale |
| :--- | :--- | :--- | :--- |
| **API, Auth, Checkout & Payment Endpoints** | `/api/*`, `/modules/payments/*`, `*.php`, any non-`GET` request, any request with `Authorization` header | **NETWORK-ONLY (Strictly Excluded)** | Prevents stale financial, inventory, customer, report, or authentication data from ever being cached. |
| **HTML Application Pages** | `/`, `/index.html`, `/login.html`, `/modules/*/*.html` (`request.mode === 'navigate'`) | **NETWORK-FIRST (Cache Fallback)** | Always serves the freshest HTML from Vercel when online; falls back to the cached application shell if offline. |
| **Same-Origin CSS, JS & Manifest** | `/assets/css/*`, `/assets/js/*`, `/manifest.webmanifest` | **NETWORK-FIRST (Cache Fallback)** | Ensures code and style deployments take effect immediately when online while preserving offline shell rendering. |
| **Icons, Vendor Scanner Bundle & CDN Styles** | `/assets/img/icons/*`, `/assets/vendor/*`, `cdn.jsdelivr.net` | **CACHE-FIRST (Network Fallback)** | Fast loading for immutable icons, ZXing barcode detector, and versioned Bootstrap 5.3.3 / Bootstrap Icons assets. |

### Complete API Route Classification & Exclusion Table

Every route in `/api/` is classified below and **100% excluded** from Service Worker caching (`isSensitiveOrApiRequest()` in [`/sw.js`](sw.js)):

| API Endpoint | Classification | Cached by Service Worker? |
| :--- | :--- | :--- |
| `/api/auth` (`/login`, `/logout`, `/me`) | `AUTHENTICATED` / `SENSITIVE` | **NEVER (`NETWORK-ONLY`)** |
| `/api/checkout` | `FINANCIAL` / `AUTHENTICATED` | **NEVER (`NETWORK-ONLY`)** |
| `/api/mpesa` (`/stkpush`, `/status`, `/token`) | `PAYMENT` / `FINANCIAL` / `AUTHENTICATED` | **NEVER (`NETWORK-ONLY`)** |
| `/api/mpesa-callback` | `PAYMENT` / `SENSITIVE` | **NEVER (`NETWORK-ONLY`)** |
| `/api/products` | `AUTHENTICATED` (Live POS stock & prices) | **NEVER (`NETWORK-ONLY`)** |
| `/api/entities` (`products`, `customers`, `suppliers`, `employees`, `expenses`, `settings`) | `AUTHENTICATED` / `SENSITIVE` / `ADMIN` | **NEVER (`NETWORK-ONLY`)** |
| `/api/dashboard` | `FINANCIAL` / `AUTHENTICATED` / `ADMIN` | **NEVER (`NETWORK-ONLY`)** |
| `/api/reports` | `FINANCIAL` / `AUTHENTICATED` / `ADMIN` | **NEVER (`NETWORK-ONLY`)** |
| `/api/receipts` | `FINANCIAL` / `AUTHENTICATED` | **NEVER (`NETWORK-ONLY`)** |
| `/api/users` | `ADMIN` / `SENSITIVE` | **NEVER (`NETWORK-ONLY`)** |
| `/api/health` | `PUBLIC` (Live server health check) | **NEVER (`NETWORK-ONLY`)** |

---

## 5. Safe Service Worker Versioning & Update Strategy

1. **Cache Cleanup on Activation:** When `CACHE_VERSION` (`karing-pos-static-v1`) is bumped in future releases, the `activate` handler in [`/sw.js`](sw.js) automatically deletes all older `karing-pos-*` caches.
2. **Non-Disruptive Update Prompt:** When a new service worker finishes installing while a page is already controlled, Karing POS does **not** forcibly reload the window. Instead, it displays a compact **Update Available** card with **Update** and **Later** buttons (suppressed while `window.__karingCheckoutInProgress` is true so an active sale is never interrupted). Clicking **Update** sends `{ type: 'SKIP_WAITING' }` to the waiting worker and reloads cleanly on `controllerchange`.

---

## 6. Offline Behavior & Transaction Safety

1. **Topbar Connection Status Pill:** The topbar (`#networkStatusPill` in [`assets/js/layout.js`](assets/js/layout.js)) displays live **ONLINE** (green) and **OFFLINE** (amber warning) status across all pages using browser `online` and `offline` events.
2. **Transaction Submission Guard:**
   - In [`assets/js/pos_checkout.js`](assets/js/pos_checkout.js), `submitCheckout()` checks `navigator.onLine === false` and immediately displays a warning alert: *"You are currently offline. Connect to the internet before completing a sale."*
   - In [`assets/js/api.js`](assets/js/api.js), `request()` blocks any non-`GET` mutation when `navigator.onLine === false` with: *"You are currently offline. An active internet connection is required to submit sales, payments, or account changes."*
   - The application never queues unverified offline financial transactions and never claims a sale or payment succeeded unless confirmed by the server.

---

## 7. Troubleshooting & Verification

1. **Verify Manifest in Chrome DevTools:**
   - Open **DevTools → Application → Manifest**.
   - Confirm `Karing Enterprise POS` loads from `/manifest.webmanifest` with zero warnings and all 5 icon entries (`192x192`, `512x512`, maskable `192x192`, maskable `512x512`, `icon.svg`).
2. **Verify Service Worker in Chrome DevTools:**
   - Open **DevTools → Application → Service Workers**.
   - Confirm `/sw.js` is **activated and is running** with Scope `/`.
3. **Verify Cache Storage Excludes APIs:**
   - Open **DevTools → Application → Cache Storage → `karing-pos-static-v1`**.
   - Confirm only static HTML shells, CSS, JS, and icon assets are stored — never `/api/*` responses.
4. **Reset Install Prompt Cooldown for Testing:**
   - Run `localStorage.removeItem('karing_pwa_dismissed_at'); localStorage.removeItem('karing_pwa_installed');` in the DevTools Console and reload the page.
