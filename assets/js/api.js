(function (window) {
  'use strict';

  const TOKEN_KEY = 'karing_pos_token';
  const USER_KEY = 'karing_pos_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
  }

  function setSession(token, user, remember = true) {
    if (remember) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('karing_pos_settings');
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }

  function getStoredUser() {
    const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  async function request(endpoint, options = {}) {
    const token = getToken();
    const headers = {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      ...options.headers
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const url = endpoint.startsWith('http') ? endpoint : `/api${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const method = String(options.method || 'GET').toUpperCase();

    if (
      typeof navigator !== 'undefined' &&
      navigator.onLine === false &&
      method !== 'GET' &&
      !endpoint.includes('/auth/logout')
    ) {
      throw new Error('You are currently offline. An active internet connection is required to submit sales, payments, or account changes.');
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers
      });

      if (response.status === 304) {
        return { notModified: true, status: 304, products: [] };
      }

      const data = await response.json();

      if (response.headers && response.headers.get('ETag')) {
        data.__etag = response.headers.get('ETag');
      }

      if (response.status === 401 && !endpoint.includes('/auth')) {
        clearSession();
        window.location.href = '/login.html';
        throw new Error(data.message || 'Session expired. Please log in again.');
      }

      if (!response.ok || (data && data.success === false)) {
        const errorMsg = (data && (data.error || data.message || data.error_message)) || `Request failed with status ${response.status}`;
        const err = new Error(errorMsg);
        err.status = response.status;
        err.data = data;
        throw err;
      }

      return data;
    } catch (err) {
      throw err;
    }
  }

  const KaringApi = {
    getToken,
    getStoredUser,
    setSession,
    clearSession,

    async login(email, password) {
      const res = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });

      if (res.token && res.user) {
        setSession(res.token, res.user, true);
      }

      return res;
    },

    async forgotPassword(email) {
      return request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
    },

    isDemo() {
      const u = getStoredUser();
      return Boolean(u && (u.is_demo === true || u.email === 'demo@bizzflowpos.com' || u.id === 999999));
    },

    async logout() {
      try {
        await request('/auth/logout', { method: 'POST' });
      } catch (e) {}
      clearSession();
      window.location.href = '/';
    },

    async getCurrentUser() {
      const res = await request('/auth/me', { method: 'GET' });
      if (res.user) {
        setSession(getToken(), res.user, true);
      }
      return res.user;
    },

    async getDashboardMetrics() {
      return request('/dashboard', { method: 'GET' });
    },

    async searchProducts(q = '', category = '', page = 1, perPage = 50, ifNoneMatch = null) {
      const qParams = {};
      if (q) qParams.q = q;
      if (category) qParams.category = category;
      if (page) qParams.page = page;
      if (perPage) qParams.per_page = perPage;

      const params = new URLSearchParams(qParams);
      const reqHeaders = {};
      if (ifNoneMatch) {
        reqHeaders['If-None-Match'] = ifNoneMatch;
      }
      return request(`/products?${params.toString()}`, { method: 'GET', headers: reqHeaders });
    },

    async prefetchProducts() {
      try {
        const etag = KaringProductStore.getEtag();
        const res = await this.searchProducts('', '', 1, 50, etag);
        if (res && res.products && Array.isArray(res.products) && res.products.length > 0) {
          await KaringProductStore.saveAll(res.products, res.__etag);
        }
      } catch (e) {}
    },

    async findProductByBarcode(code) {
      const params = new URLSearchParams({ barcode: String(code || '').trim() });
      return request(`/products?${params.toString()}`, { method: 'GET' });
    },

    async getEntityList(entity, q = '', page = 1, perPage = 10) {
      const params = new URLSearchParams({ entity, q, page, perPage });
      return request(`/entities?${params.toString()}`, { method: 'GET' });
    },

    async getEntityRecord(entity, id) {
      const params = new URLSearchParams({ entity, id });
      return request(`/entities?${params.toString()}`, { method: 'GET' });
    },

    async saveEntityRecord(entity, payload) {
      return request('/entities', {
        method: 'POST',
        body: JSON.stringify({ entity, ...payload })
      });
    },

    async uploadProductImage(fileOrBase64, fileName = '', mimeType = '', productId = 0) {
      return request('/upload', {
        method: 'POST',
        body: JSON.stringify({
          image: fileOrBase64,
          fileName,
          mimeType,
          productId
        })
      });
    },

    async uploadBusinessLogo(fileOrBase64, fileName = '', mimeType = '') {
      return request('/upload', {
        method: 'POST',
        body: JSON.stringify({
          image: fileOrBase64,
          fileName,
          mimeType,
          type: 'logo'
        })
      });
    },

    async deleteEntityRecord(entity, id) {
      return request('/entities', {
        method: 'POST',
        body: JSON.stringify({ entity, action: 'delete', id })
      });
    },

    async submitCheckout(payload) {
      return request('/checkout', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    async initiateMpesaStk(saleId, phoneNumber, amount = null) {
      const payload = { sale_id: saleId, phone_number: phoneNumber };
      if (amount !== null && amount !== undefined) {
        payload.amount = Math.max(1, Math.ceil(Number(amount) || 1));
      }
      try {
        return await request('/mpesa', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      } catch (err) {
        if (err && err.status === 404) {
          return await request('/mpesa/stkpush', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
        }
        throw err;
      }
    },

    async checkMpesaStatus(saleId, checkoutRequestId = '') {
      const params = new URLSearchParams({ sale_id: saleId, checkout_request_id: checkoutRequestId, action: 'status' });
      return request(`/mpesa?${params.toString()}`, { method: 'GET' });
    },

    async getReportData(filters = {}) {
      const params = new URLSearchParams(filters);
      return request(`/reports?${params.toString()}`, { method: 'GET' });
    },

    async getReceiptData(identifier) {
      let params;
      if (typeof identifier === 'object' && identifier !== null) {
        params = new URLSearchParams(identifier);
      } else {
        const idStr = String(identifier || '').trim();
        const queryObj = { sale_id: idStr };
        if (idStr && isNaN(Number(idStr))) {
          queryObj.ticket_number = idStr;
          queryObj.reference = idStr;
        } else if (idStr) {
          queryObj.id = idStr;
        }
        params = new URLSearchParams(queryObj);
      }
      return request(`/receipts?${params.toString()}`, { method: 'GET' });
    },

    async getUsersList(q = '', page = 1) {
      const params = new URLSearchParams({ q, page });
      return request(`/users?${params.toString()}`, { method: 'GET' });
    },

    async saveUser(payload) {
      return request('/users', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    getStoredSettings() {
      try {
        const raw = localStorage.getItem('karing_pos_settings');
        return raw ? JSON.parse(raw) : {};
      } catch (e) {
        return {};
      }
    },

    async getSettings() {
      const local = this.getStoredSettings();
      try {
        const res = await request('/entities?entity=settings', { method: 'GET' });
        if (res && res.settings && typeof res.settings === 'object' && Object.keys(res.settings).length > 0) {
          const merged = { ...local, ...res.settings };
          try {
            localStorage.setItem('karing_pos_settings', JSON.stringify(merged));
          } catch (e) {}
          return { ...res, settings: merged };
        }
        return { success: true, persisted_to_db: Boolean(res && res.persisted_to_db), settings: local };
      } catch (e) {
        return { success: true, persisted_to_db: false, settings: local };
      }
    },

    async saveSettings(settings) {
      try {
        localStorage.setItem('karing_pos_settings', JSON.stringify(settings || {}));
      } catch (e) {}
      return request('/entities', {
        method: 'POST',
        body: JSON.stringify({ entity: 'settings', action: 'save_settings', settings })
      });
    }
  };

  /* ==========================================================================
   * KaringProductStore — IndexedDB & LocalStorage Stale-While-Revalidate Engine
   * ========================================================================== */
  const KaringProductStore = {
    DB_NAME: 'bizzflow_pos_db',
    DB_VERSION: 1,
    STORE_NAME: 'products',
    _dbPromise: null,

    getDb() {
      if (this._dbPromise) return this._dbPromise;
      if (typeof indexedDB === 'undefined') return Promise.resolve(null);

      this._dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open(this.DB_NAME, this.DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(this.STORE_NAME)) {
              const store = db.createObjectStore(this.STORE_NAME, { keyPath: 'id' });
              store.createIndex('name', 'name', { unique: false });
              store.createIndex('sku', 'sku', { unique: false });
              store.createIndex('barcode', 'barcode', { unique: false });
              store.createIndex('category', 'category', { unique: false });
            }
          };
          req.onsuccess = (e) => resolve(e.target.result);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
      return this._dbPromise;
    },

    async getAll() {
      try {
        const db = await this.getDb();
        if (db) {
          return new Promise((resolve) => {
            try {
              const tx = db.transaction(this.STORE_NAME, 'readonly');
              const store = tx.objectStore(this.STORE_NAME);
              const req = store.getAll();
              req.onsuccess = () => resolve(req.result || []);
              req.onerror = () => resolve(this._getLocalStorageFallback());
            } catch (e) {
              resolve(this._getLocalStorageFallback());
            }
          });
        }
      } catch (e) {}
      return this._getLocalStorageFallback();
    },

    async saveAll(products, etag = '') {
      if (!Array.isArray(products) || !products.length) return;
      try {
        if (etag) {
          try { localStorage.setItem('bizzflow_pos_products_etag', etag); } catch (e) {}
        }
        const db = await this.getDb();
        if (db) {
          const tx = db.transaction(this.STORE_NAME, 'readwrite');
          const store = tx.objectStore(this.STORE_NAME);
          products.forEach((p) => {
            if (p && p.id) store.put(p);
          });
          return new Promise((resolve) => {
            tx.oncomplete = () => {
              this._setLocalStorageFallback(products);
              resolve();
            };
            tx.onerror = () => {
              this._setLocalStorageFallback(products);
              resolve();
            };
          });
        }
      } catch (e) {}
      this._setLocalStorageFallback(products);
    },

    async findByBarcodeOrSku(code) {
      if (!code) return null;
      const normalized = String(code).trim().toLowerCase();
      const all = await this.getAll();
      return all.find((p) => {
        const b = p.barcode ? String(p.barcode).trim().toLowerCase() : '';
        const s = p.sku ? String(p.sku).trim().toLowerCase() : '';
        return b === normalized || s === normalized;
      }) || null;
    },

    async updateStock(productId, qtyDeducted) {
      const numId = Number(productId);
      const deduct = Number(qtyDeducted) || 0;
      if (!numId || deduct <= 0) return;

      try {
        const db = await this.getDb();
        if (db) {
          const tx = db.transaction(this.STORE_NAME, 'readwrite');
          const store = tx.objectStore(this.STORE_NAME);
          const getReq = store.get(numId);
          getReq.onsuccess = () => {
            const p = getReq.result;
            if (p) {
              p.stock = Math.max(0, Number((p.stock - deduct).toFixed(4)));
              store.put(p);
            }
          };
        }
      } catch (e) {}

      // Update localStorage fallback
      try {
        const raw = localStorage.getItem('bizzflow_pos_products_cache');
        if (raw) {
          const items = JSON.parse(raw);
          const item = items.find((p) => Number(p.id) === numId);
          if (item) {
            item.stock = Math.max(0, Number((item.stock - deduct).toFixed(4)));
            localStorage.setItem('bizzflow_pos_products_cache', JSON.stringify(items));
          }
        }
      } catch (e) {}
    },

    getEtag() {
      try {
        return localStorage.getItem('bizzflow_pos_products_etag') || '';
      } catch (e) {
        return '';
      }
    },

    _getLocalStorageFallback() {
      try {
        const raw = localStorage.getItem('bizzflow_pos_products_cache');
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    },

    _setLocalStorageFallback(products) {
      try {
        const trimmed = (products || []).slice(0, 200);
        localStorage.setItem('bizzflow_pos_products_cache', JSON.stringify(trimmed));
      } catch (e) {}
    }
  };

  KaringApi.productStore = KaringProductStore;
  window.KaringProductStore = KaringProductStore;
  window.KaringApi = KaringApi;

  /* ==========================================================================
   * KaringPwa — Progressive Web App Registration, Install & Update Controller
   * ========================================================================== */
  const DISMISS_KEY = 'karing_pwa_dismissed_at';
  const INSTALLED_KEY = 'karing_pwa_installed';
  const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  let deferredInstallPrompt = null;
  let waitingServiceWorker = null;
  let userHasInteracted = false;
  let promptBannerEl = null;
  let refreshingForSw = false;

  function isDisplayModeStandalone() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    } catch (e) {
      return false;
    }
  }

  function isIosStandalone() {
    return Boolean(typeof window.navigator !== 'undefined' && window.navigator.standalone === true);
  }

  function isStandalone() {
    return isDisplayModeStandalone() || isIosStandalone() || (typeof document !== 'undefined' && document.referrer.includes('android-app://'));
  }

  function isIosSafari() {
    if (typeof window.navigator === 'undefined') return false;
    const ua = window.navigator.userAgent || '';
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    if (!isIOSDevice) return false;
    const isSafariEngine = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isSafariEngine;
  }

  function isDismissedRecently() {
    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (!ts) return false;
      return (Date.now() - ts) < DISMISS_COOLDOWN_MS;
    } catch (e) {
      return false;
    }
  }

  function recordDismissal() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch (e) {}
  }

  function isInstalledFlagSet() {
    if (isStandalone()) return true;
    try {
      return localStorage.getItem(INSTALLED_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function canManualInstall() {
    if (isStandalone()) return false;
    return Boolean(deferredInstallPrompt) || (isIosSafari() && !isInstalledFlagSet());
  }

  function syncInstallButtons() {
    if (typeof document === 'undefined') return;
    const showBtn = canManualInstall();
    const buttons = document.querySelectorAll('[data-pwa-install-btn], #pwaInstallSidebarBtn');
    buttons.forEach((btn) => {
      if (showBtn) {
        btn.classList.remove('d-none');
        btn.removeAttribute('hidden');
      } else {
        btn.classList.add('d-none');
        btn.setAttribute('hidden', 'hidden');
      }
    });
  }

  function closePromptBanner() {
    if (promptBannerEl && promptBannerEl.parentNode) {
      promptBannerEl.parentNode.removeChild(promptBannerEl);
    }
    promptBannerEl = null;
  }

  function isCheckoutScreen() {
    if (typeof window === 'undefined') return false;
    const path = (window.location.pathname || '').toLowerCase();
    return path.includes('pos_checkout') || path.includes('/pos') || Boolean(window.__karingCheckoutInProgress);
  }

  function showInstallBanner(forceShow = false) {
    if (typeof document === 'undefined' || !document.body) return;
    if (isStandalone()) return;
    if (!forceShow && (isDismissedRecently() || isCheckoutScreen())) return;
    if (window.__karingCheckoutInProgress) return;
    if (promptBannerEl) {
      closePromptBanner();
    }

    const isIos = !deferredInstallPrompt && isIosSafari();
    if (!deferredInstallPrompt && !isIos) return;

    const card = document.createElement('aside');
    card.className = 'pwa-prompt-card';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Install Karing POS');

    const descText = isIos
      ? "Tap Share, then choose 'Add to Home Screen'."
      : 'Install this app on your device for faster access and an app-like experience.';

    card.innerHTML = `
      <div class="pwa-prompt-header">
        <span class="brand-mark" aria-hidden="true">KE</span>
        <div class="pwa-prompt-body">
          <h2 class="pwa-prompt-title">Install Karing POS</h2>
          <p class="pwa-prompt-text">${descText}</p>
        </div>
      </div>
      <div class="pwa-prompt-actions">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-pwa-action="dismiss">Not now</button>
        ${isIos ? '' : '<button type="button" class="btn btn-primary btn-sm" data-pwa-action="install">Install</button>'}
      </div>
    `;

    const dismissBtn = card.querySelector('[data-pwa-action="dismiss"]');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        recordDismissal();
        closePromptBanner();
      });
    }

    const installBtn = card.querySelector('[data-pwa-action="install"]');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        await triggerInstall();
      });
    }

    document.body.appendChild(card);
    promptBannerEl = card;
  }

  function showUpdateBanner(worker) {
    if (typeof document === 'undefined' || !document.body || !worker) return;
    if (window.__karingCheckoutInProgress) return;
    if (promptBannerEl) {
      closePromptBanner();
    }

    const card = document.createElement('aside');
    card.className = 'pwa-prompt-card';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.setAttribute('aria-label', 'Application update available');

    card.innerHTML = `
      <div class="pwa-prompt-header">
        <span class="brand-mark" aria-hidden="true">KE</span>
        <div class="pwa-prompt-body">
          <h2 class="pwa-prompt-title">Update Available</h2>
          <p class="pwa-prompt-text">A newer version of Karing POS is ready to load.</p>
        </div>
      </div>
      <div class="pwa-prompt-actions">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-pwa-action="later">Later</button>
        <button type="button" class="btn btn-primary btn-sm" data-pwa-action="update">Update</button>
      </div>
    `;

    const laterBtn = card.querySelector('[data-pwa-action="later"]');
    if (laterBtn) {
      laterBtn.addEventListener('click', () => {
        closePromptBanner();
      });
    }

    const updateBtn = card.querySelector('[data-pwa-action="update"]');
    if (updateBtn) {
      updateBtn.addEventListener('click', () => {
        if (window.__karingCheckoutInProgress) return;
        closePromptBanner();
        try {
          worker.postMessage({ type: 'SKIP_WAITING' });
        } catch (e) {
          window.location.reload();
        }
      });
    }

    document.body.appendChild(card);
    promptBannerEl = card;
  }

  async function triggerInstall() {
    if (isStandalone()) {
      closePromptBanner();
      syncInstallButtons();
      return false;
    }

    if (deferredInstallPrompt) {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      closePromptBanner();
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          try {
            localStorage.setItem(INSTALLED_KEY, '1');
          } catch (e) {}
        } else {
          recordDismissal();
        }
      } catch (e) {}
      syncInstallButtons();
      return true;
    }

    if (isIosSafari()) {
      showInstallBanner(true);
      return true;
    }

    return false;
  }

  function scheduleInstallPromptAfterInteraction() {
    if (isCheckoutScreen()) return;
    if (!userHasInteracted) return;
    if (isStandalone() || isDismissedRecently()) return;
    if (!deferredInstallPrompt && !isIosSafari()) return;

    setTimeout(() => {
      if (!promptBannerEl && !isStandalone() && !isDismissedRecently() && !isCheckoutScreen()) {
        showInstallBanner(false);
      }
    }, 1800);
  }

  function markInteracted() {
    if (userHasInteracted) return;
    userHasInteracted = true;
    scheduleInstallPromptAfterInteraction();
  }

  function initPwa() {
    if (typeof window === 'undefined') return;

    // Attach delegated click listener for any explicit install button in the UI
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest && e.target.closest('[data-pwa-install-btn], #pwaInstallSidebarBtn');
      if (btn) {
        e.preventDefault();
        triggerInstall();
      }
    });

    window.addEventListener('pointerdown', markInteracted, { once: true, passive: true });
    window.addEventListener('keydown', markInteracted, { once: true, passive: true });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      try {
        localStorage.removeItem(INSTALLED_KEY);
      } catch (err) {}
      syncInstallButtons();
      scheduleInstallPromptAfterInteraction();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      try {
        localStorage.setItem(INSTALLED_KEY, '1');
      } catch (e) {}
      closePromptBanner();
      syncInstallButtons();
    });

    if (window.matchMedia) {
      try {
        const mq = window.matchMedia('(display-mode: standalone)');
        if (typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', () => {
            syncInstallButtons();
            if (isStandalone()) closePromptBanner();
          });
        }
      } catch (e) {}
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', async () => {
        try {
          const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

          if (registration.waiting && navigator.serviceWorker.controller) {
            waitingServiceWorker = registration.waiting;
            showUpdateBanner(waitingServiceWorker);
          }

          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                waitingServiceWorker = newWorker;
                showUpdateBanner(waitingServiceWorker);
              }
            });
          });
        } catch (err) {
          // Fail silently if service worker registration is blocked in private/restricted context
        }
      });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshingForSw || window.__karingCheckoutInProgress) return;
        refreshingForSw = true;
        window.location.reload();
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        syncInstallButtons();
      });
    } else {
      syncInstallButtons();
    }
  }

  window.KaringPwa = {
    isStandalone,
    isDisplayModeStandalone,
    isIosStandalone,
    isIosSafari,
    canManualInstall,
    triggerInstall,
    syncInstallButtons,
    getStates() {
      const standalone = isStandalone();
      const ios = isIosSafari();
      return {
        installable_not_installed: !standalone && (Boolean(deferredInstallPrompt) || ios),
        already_installed: standalone || isInstalledFlagSet(),
        installation_dismissed: isDismissedRecently(),
        beforeinstallprompt_unavailable: !deferredInstallPrompt,
        ios_safari: ios,
        unsupported_browser: !('serviceWorker' in navigator),
        standalone_mode: isIosStandalone(),
        display_mode_standalone: isDisplayModeStandalone(),
        offline: typeof navigator !== 'undefined' && navigator.onLine === false,
        online: typeof navigator === 'undefined' || navigator.onLine !== false
      };
    }
  };

  initPwa();
})(window);

