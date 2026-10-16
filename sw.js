/* ============================================================================
 * Karing Enterprise POS — Production Service Worker (/sw.js)
 * Scope: /
 * Strategy:
 *   - /api/* and any request with Authorization header -> NETWORK-ONLY (NEVER cached)
 *   - HTML navigation requests -> NETWORK-FIRST (fallback to cached page shell offline)
 *   - Application CSS & JS (/assets/css/*, /assets/js/*) -> NETWORK-FIRST (fallback to cache offline)
 *   - Icons, vendor bundles, and CDN fonts/icons -> CACHE-FIRST (with network fallback)
 * ============================================================================ */

'use strict';

const CACHE_VERSION = 'karing-pos-static-v3';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/dashboard.html',
  '/login.html',
  '/manifest.webmanifest',
  '/assets/css/basics.css',
  '/assets/css/modules.css',
  '/assets/css/pos.css',
  '/assets/css/scanner.css',
  '/assets/js/api.js',
  '/assets/js/layout.js',
  '/assets/js/pos_checkout.js',
  '/assets/js/scanner.js',
  '/assets/vendor/barcode-detector/zxing.min.js',
  '/assets/img/icons/icon-192x192.png',
  '/assets/img/icons/icon-512x512.png',
  '/assets/img/icons/icon-maskable-192x192.png',
  '/assets/img/icons/icon-maskable-512x512.png',
  '/assets/img/icons/apple-touch-icon.png',
  '/assets/img/icons/favicon-32x32.png',
  '/assets/img/icons/icon.svg',
  '/modules/pos/pos_checkout.html',
  '/modules/inventory/index.html',
  '/modules/customers/index.html',
  '/modules/suppliers/index.html',
  '/modules/employees/index.html',
  '/modules/expenses/index.html',
  '/modules/reports/index.html',
  '/modules/receipts/receipt.html',
  '/modules/users/index.html',
  '/modules/settings/index.html'
];

function isSensitiveOrApiRequest(request, url) {
  if (request.method !== 'GET') {
    return true;
  }
  if (request.headers && request.headers.get('Authorization')) {
    return true;
  }
  const pathname = url.pathname || '';
  if (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname.includes('/modules/payments/') ||
    pathname.endsWith('.php')
  ) {
    return true;
  }
  return false;
}

function isImmutableStaticAsset(url) {
  const pathname = url.pathname || '';
  if (url.origin === self.location.origin) {
    return (
      pathname.startsWith('/assets/img/') ||
      pathname.startsWith('/assets/vendor/')
    );
  }
  return url.hostname === 'cdn.jsdelivr.net';
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map(async (assetUrl) => {
          try {
            const req = new Request(assetUrl, { cache: 'reload' });
            const res = await fetch(req);
            if (res && res.ok && res.status === 200) {
              await cache.put(assetUrl, res);
            }
          } catch (e) {
            // Ignore individual precache network failure so install still succeeds
          }
        })
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('karing-pos-') && key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Strictly exclude all API routes, auth endpoints, payments, and non-GET requests
  if (isSensitiveOrApiRequest(request, url)) {
    return;
  }

  // Only handle same-origin assets or trusted Bootstrap CDN assets
  if (url.origin !== self.location.origin && url.hostname !== 'cdn.jsdelivr.net') {
    return;
  }

  const acceptHeader = (request.headers && request.headers.get('Accept')) || '';
  const isNavigation = request.mode === 'navigate' || acceptHeader.includes('text/html');

  if (isNavigation && url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok && networkResponse.status === 200) {
            const cache = await caches.open(CACHE_VERSION);
            cache.put(request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        } catch (err) {
          const cache = await caches.open(CACHE_VERSION);
          const cachedExact = await cache.match(request, { ignoreSearch: true });
          if (cachedExact) {
            return cachedExact;
          }
          const cachedPathname = await cache.match(url.pathname);
          if (cachedPathname) {
            return cachedPathname;
          }
          const fallbackIndex = await cache.match('/index.html');
          if (fallbackIndex) {
            return fallbackIndex;
          }
          throw err;
        }
      })()
    );
    return;
  }

  if (isImmutableStaticAsset(url)) {
    // Cache-First for icons, barcode vendor library, and versioned CDN stylesheets
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok && networkResponse.status === 200) {
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      })()
    );
    return;
  }

  // Network-First with cache fallback for same-origin CSS, JS, and manifest
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok && networkResponse.status === 200) {
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) {
          return cached;
        }
        throw err;
      }
    })()
  );
});
