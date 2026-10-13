(function (window) {
  'use strict';

  const SIDEBAR_COLLAPSED_KEY = 'ke_sidebar_collapsed';
  let activeTooltipEl = null;
  let hoverExpandTimer = null;
  let hoverCollapseTimer = null;

  function readSidebarCollapsed() {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function writeSidebarCollapsed(collapsed) {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch (e) {}
  }

  function applySidebarCollapsed(collapsed) {
    document.body.classList.toggle('sidebar-collapsed', Boolean(collapsed));
    const sidebar = document.querySelector('.app-sidebar');
    if (sidebar) {
      sidebar.classList.remove('sidebar-hover-expanded');
    }
    hideNavTooltip();

    const btn = document.getElementById('sidebarCollapseBtn');
    if (btn) {
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      btn.setAttribute('aria-label', collapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)');
      btn.setAttribute('title', collapsed ? 'Expand sidebar (Shortcut: [)' : 'Collapse sidebar (Shortcut: [)');
      btn.innerHTML = `<i class="bi ${collapsed ? 'bi-chevron-right' : 'bi-chevron-left'}" aria-hidden="true"></i>`;
    }
  }

  function showNavTooltip(targetEl, text) {
    if (!text || window.innerWidth <= 900) return;
    if (!document.body.classList.contains('sidebar-collapsed')) return;
    const sidebar = document.querySelector('.app-sidebar');
    if (sidebar && sidebar.classList.contains('sidebar-hover-expanded')) return;

    if (!activeTooltipEl) {
      activeTooltipEl = document.createElement('div');
      activeTooltipEl.className = 'sidebar-nav-tooltip';
      activeTooltipEl.setAttribute('role', 'tooltip');
      document.body.appendChild(activeTooltipEl);
    }

    activeTooltipEl.textContent = text;
    const rect = targetEl.getBoundingClientRect();
    const top = rect.top + (rect.height / 2) - 14;
    const left = rect.right + 10;

    activeTooltipEl.style.top = `${Math.max(8, top)}px`;
    activeTooltipEl.style.left = `${left}px`;
    activeTooltipEl.classList.add('is-visible');
  }

  function hideNavTooltip() {
    if (activeTooltipEl) {
      activeTooltipEl.classList.remove('is-visible');
    }
  }

  function getRoleLabel(role) {
    if (role === 'super_admin') return 'Super Admin';
    if (role === 'admin') return 'Admin';
    if (role === 'cashier') return 'Cashier';
    return role || 'Staff';
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'KE';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getStoreBranding() {
    const settings = (window.KaringApi && typeof window.KaringApi.getStoredSettings === 'function')
      ? (window.KaringApi.getStoredSettings() || {})
      : {};
    return {
      businessName: String(settings.biz_name || 'Karing Enterprise').trim() || 'Karing Enterprise',
      branchName: String(settings.biz_branch || 'Main Branch').trim() || 'Main Branch'
    };
  }

  function initLayout(options = {}) {
    const requireAuth = options.requireAuth !== false;
    const allowedRoles = options.allowedRoles || null;

    const user = window.KaringApi.getStoredUser();

    if (requireAuth) {
      if (!user || !window.KaringApi.getToken()) {
        window.location.href = '/login.html';
        return;
      }

      if (allowedRoles && Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
        if (user.role === 'cashier' && !window.location.pathname.includes('pos_checkout')) {
          window.location.href = '/modules/pos/pos_checkout.html';
          return;
        }
      }
    }

    renderDemoBanner(user);
    renderTopbar(user);
    renderSidebar(user);
    applySidebarCollapsed(readSidebarCollapsed());
    setupOnlineStatusListeners();
    startClock();
  }

  function renderDemoBanner(user) {
    if (!user || (!user.is_demo && user.email !== 'demo@bizzflowpos.com' && user.id !== 999999)) {
      return;
    }

    if (document.getElementById('bizzflowDemoBanner')) return;

    const banner = document.createElement('div');
    banner.id = 'bizzflowDemoBanner';
    banner.className = 'demo-mode-top-banner';
    banner.setAttribute('role', 'alert');
    banner.innerHTML = `
      <div class="demo-banner-content">
        <div class="demo-banner-text">
          <span class="demo-badge">LIVE DEMO MODE</span>
          <span>You are exploring <strong>BizzFlow POS Interactive Demo</strong> with sample Kenyan business data. Real records are protected.</span>
        </div>
        <div class="demo-banner-actions">
          <a href="/modules/pos/pos_checkout.html" class="demo-banner-btn demo-banner-btn-secondary"><i class="bi bi-cart3"></i> Try POS Checkout</a>
          <button type="button" id="exitDemoBtn" class="demo-banner-btn demo-banner-btn-exit"><i class="bi bi-box-arrow-right"></i> Exit Demo</button>
        </div>
      </div>
    `;

    document.body.insertBefore(banner, document.body.firstChild);
    document.body.classList.add('has-demo-banner');

    const exitBtn = document.getElementById('exitDemoBtn');
    if (exitBtn) {
      exitBtn.addEventListener('click', () => {
        window.KaringApi.clearSession();
        window.location.href = '/landing.html';
      });
    }
  }

  function renderTopbar(user) {
    const topbarContainer = document.getElementById('appTopbar');
    if (!topbarContainer) return;

    const isOnline = typeof navigator !== 'undefined' && navigator.onLine !== false;
    const statusClass = isOnline ? 'is-online' : 'is-offline';
    const statusText = isOnline ? 'Online' : 'Offline';
    const brand = getStoreBranding();

    const topbarHtml = `
      <nav class="pos-topbar">
          <div class="topbar-brand-wrap">
              <button id="mobileMenuBtn" class="mobile-menu-btn" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="appSidebar">
                  <i class="bi bi-list" aria-hidden="true"></i>
              </button>
              <a class="topbar-brand-link" href="/index.html" title="BizzFlow POS">
                  <span class="brand-mark" style="background: transparent; padding: 0;"><img src="/assets/img/brand/bizzflow-mark.svg" alt="BizzFlow" width="28" height="28" style="display: block;"></span>
                  <span class="brand-name">${escapeHtml(brand.businessName || 'BizzFlow POS')}</span>
              </a>
              <span class="topbar-branch-sep" aria-hidden="true">/</span>
              <span class="topbar-branch-name">${escapeHtml(brand.branchName)}</span>
          </div>
          <div class="topbar-meta">
              <span id="networkStatusPill" class="topbar-status-pill ${statusClass}" role="status" aria-live="polite">
                  <span class="status-dot" aria-hidden="true"></span>
                  <span id="networkStatusText">${statusText}</span>
              </span>
              <span id="posClock" class="topbar-clock"></span>
          </div>
      </nav>
    `;

    topbarContainer.innerHTML = topbarHtml;
    setupMobileMenuToggle();
  }

  function setupOnlineStatusListeners() {
    function updateOnlineStatus() {
      const pill = document.getElementById('networkStatusPill');
      const text = document.getElementById('networkStatusText');
      if (!pill || !text) return;
      const online = typeof navigator !== 'undefined' && navigator.onLine !== false;
      pill.classList.toggle('is-online', online);
      pill.classList.toggle('is-offline', !online);
      text.textContent = online ? 'Online' : 'Offline';
    }

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
  }

  function setupMobileMenuToggle() {
    const btn = document.getElementById('mobileMenuBtn');
    const sidebar = document.getElementById('appSidebar');
    if (!btn || !sidebar) return;

    function openMenu() {
      btn.setAttribute('aria-expanded', 'true');
      btn.setAttribute('aria-label', 'Close navigation menu');
      btn.innerHTML = '<i class="bi bi-x-lg" aria-hidden="true"></i>';
      document.body.classList.add('mobile-nav-open');
    }

    function closeMenu() {
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Open navigation menu');
      btn.innerHTML = '<i class="bi bi-list" aria-hidden="true"></i>';
      document.body.classList.remove('mobile-nav-open');
    }

    function toggleMenu() {
      const isExpanded = btn.getAttribute('aria-expanded') === 'true';
      if (isExpanded) {
        closeMenu();
      } else {
        openMenu();
      }
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMenu();
    });

    document.addEventListener('click', (e) => {
      if (document.body.classList.contains('mobile-nav-open')) {
        if (!sidebar.contains(e.target) && !btn.contains(e.target)) {
          closeMenu();
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('mobile-nav-open')) {
        closeMenu();
        btn.focus();
      }
    });

    sidebar.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (link && link.id !== 'logoutBtn') {
        closeMenu();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && document.body.classList.contains('mobile-nav-open')) {
        closeMenu();
      }
    });
  }

  function renderSidebar(user) {
    const sidebarContainer = document.getElementById('appSidebar');
    if (!sidebarContainer) return;

    const role = user ? user.role : '';
    const roleLabel = escapeHtml(getRoleLabel(role));
    const userName = user ? escapeHtml(user.name) : 'Guest User';
    const initials = escapeHtml(getInitials(user ? user.name : 'KE'));
    const brand = getStoreBranding();
    const currentPath = window.location.pathname;

    const links = [
      { label: 'Dashboard', icon: 'bi-grid', href: '/index.html', roles: ['super_admin', 'admin'] },
      { label: 'POS', icon: 'bi-cart3', href: '/modules/pos/pos_checkout.html', roles: ['super_admin', 'admin', 'cashier'] },
      { label: 'Inventory', icon: 'bi-box-seam', href: '/modules/inventory/index.html', roles: ['super_admin', 'admin'] },
      { label: 'Customers', icon: 'bi-people', href: '/modules/customers/index.html', roles: ['super_admin', 'admin'] },
      { label: 'Suppliers', icon: 'bi-truck', href: '/modules/suppliers/index.html', roles: ['super_admin', 'admin'] },
      { label: 'Employees', icon: 'bi-person-badge', href: '/modules/employees/index.html', roles: ['super_admin', 'admin'] },
      { label: 'Expenses', icon: 'bi-credit-card', href: '/modules/expenses/index.html', roles: ['super_admin', 'admin'] },
      { label: 'Reports', icon: 'bi-bar-chart', href: '/modules/reports/index.html', roles: ['super_admin', 'admin'] },
      { label: 'Users', icon: 'bi-shield-lock', href: '/modules/users/index.html', roles: ['super_admin'] }
    ];

    const visibleLinks = links.filter((link) => link.roles.includes(role));

    const linksHtml = visibleLinks.map((link) => {
      const isActive = currentPath === link.href || currentPath.endsWith(link.href.replace(/^\//, '')) || (link.href === '/index.html' && (currentPath === '/' || currentPath.endsWith('/index.html')));
      const labelEsc = escapeHtml(link.label);
      return `
        <a class="${isActive ? 'active' : ''}" href="${link.href}" title="${labelEsc}"${isActive ? ' aria-current="page"' : ''}>
            <i class="bi ${link.icon}" aria-hidden="true"></i>
            <span class="side-nav-label">${labelEsc}</span>
        </a>
      `;
    }).join('');

    const settingsHref = '/modules/settings/index.html';
    const isSettingsActive = currentPath === settingsHref || currentPath.includes('/modules/settings');
    const settingsHtml = role ? `
      <div class="side-nav-bottom">
          <a class="${isSettingsActive ? 'active' : ''}" href="${settingsHref}" title="Settings"${isSettingsActive ? ' aria-current="page"' : ''}>
              <i class="bi bi-gear" aria-hidden="true"></i>
              <span class="side-nav-label">Settings</span>
          </a>
      </div>
    ` : '';

    sidebarContainer.innerHTML = `
      <aside class="app-sidebar">
          <div class="sidebar-brand-header">
              <a class="sidebar-brand-link" href="/index.html" title="BizzFlow POS">
                  <span class="brand-mark" style="background: transparent; padding: 0;"><img src="/assets/img/brand/bizzflow-mark.svg" alt="BizzFlow" width="28" height="28" style="display: block;"></span>
                  <span class="sidebar-brand-text">BizzFlow POS</span>
              </a>
              <span class="sidebar-role-pill">${roleLabel}</span>
              <button id="sidebarCollapseBtn" class="sidebar-collapse-btn" type="button" aria-label="Collapse sidebar" aria-expanded="true" title="Collapse sidebar">
                  <i class="bi bi-chevron-left" aria-hidden="true"></i>
              </button>
          </div>

          <nav class="side-nav" aria-label="Module navigation">
              ${linksHtml}
              ${settingsHtml}
          </nav>

          <div class="sidebar-footer">
              <div class="sidebar-secondary-nav">
                  <a href="#" id="pwaInstallSidebarBtn" data-pwa-install-btn class="sidebar-secondary-link d-none" hidden="hidden" title="Install BizzFlow POS" aria-label="Install BizzFlow POS">
                      <i class="bi bi-download" aria-hidden="true"></i>
                      <span class="side-nav-label">Install BizzFlow POS</span>
                  </a>
                  <a href="#" id="logoutBtn" class="sidebar-secondary-link" title="Logout">
                      <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
                      <span class="side-nav-label">Logout</span>
                  </a>
              </div>

              <div class="sidebar-user-card" title="${userName} (${roleLabel})">
                  <span class="sidebar-user-avatar" aria-hidden="true">${initials}</span>
                  <div class="sidebar-user-info">
                      <div class="sidebar-user-name">${userName}</div>
                      <div class="sidebar-user-sub">${escapeHtml(brand.businessName)}</div>
                  </div>
              </div>
          </div>
      </aside>
    `;

    const pwaInstallBtn = document.getElementById('pwaInstallSidebarBtn');
    if (pwaInstallBtn) {
      pwaInstallBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        if (window.KaringPwa && typeof window.KaringPwa.triggerInstall === 'function') {
          await window.KaringPwa.triggerInstall();
        }
      });
    }

    if (window.KaringPwa && typeof window.KaringPwa.syncInstallButtons === 'function') {
      window.KaringPwa.syncInstallButtons();
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        window.KaringApi.logout();
      });
    }

    const collapseBtn = document.getElementById('sidebarCollapseBtn');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextCollapsed = !document.body.classList.contains('sidebar-collapsed');
        writeSidebarCollapsed(nextCollapsed);
        applySidebarCollapsed(nextCollapsed);
      });
    }

    const aside = sidebarContainer.querySelector('.app-sidebar');
    if (aside) {
      // Hover-to-expand behavior for collapsed desktop state
      aside.addEventListener('mouseenter', () => {
        if (window.innerWidth <= 900) return;
        if (!document.body.classList.contains('sidebar-collapsed')) return;

        clearTimeout(hoverCollapseTimer);
        hoverExpandTimer = setTimeout(() => {
          aside.classList.add('sidebar-hover-expanded');
          hideNavTooltip();
        }, 110);
      });

      aside.addEventListener('mouseleave', () => {
        if (window.innerWidth <= 900) return;
        clearTimeout(hoverExpandTimer);
        hoverCollapseTimer = setTimeout(() => {
          aside.classList.remove('sidebar-hover-expanded');
          hideNavTooltip();
        }, 140);
      });

      // Tooltips for collapsed state
      const navLinks = aside.querySelectorAll('nav.side-nav a, .side-nav-bottom a, .sidebar-secondary-link');
      navLinks.forEach((link) => {
        const text = link.getAttribute('title') || (link.querySelector('.side-nav-label') ? link.querySelector('.side-nav-label').textContent.trim() : '');
        if (text) {
          link.setAttribute('data-tooltip', text);
          link.removeAttribute('title'); // Prevent native browser tooltip collision
        }

        link.addEventListener('mouseenter', () => {
          const tipText = link.getAttribute('data-tooltip');
          if (tipText) {
            showNavTooltip(link, tipText);
          }
        });

        link.addEventListener('mouseleave', () => {
          hideNavTooltip();
        });

        link.addEventListener('focus', () => {
          const tipText = link.getAttribute('data-tooltip');
          if (tipText) {
            showNavTooltip(link, tipText);
          }
        });

        link.addEventListener('blur', () => {
          hideNavTooltip();
        });
      });
    }

    // Keyboard shortcut '[' to toggle sidebar (similar to Supabase / GitHub)
    if (!window._sidebarKeyboardBound) {
      window._sidebarKeyboardBound = true;
      document.addEventListener('keydown', (e) => {
        const target = e.target;
        const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable || target.tagName === 'SELECT');
        if (isInput) return;

        if (e.key === '[' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const nextCollapsed = !document.body.classList.contains('sidebar-collapsed');
          writeSidebarCollapsed(nextCollapsed);
          applySidebarCollapsed(nextCollapsed);
        }
      });
    }
  }

  function startClock() {
    function update() {
      const clockEl = document.getElementById('posClock');
      if (clockEl) {
        clockEl.textContent = new Date().toLocaleString('en-KE', {
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit'
        });
      }
    }
    update();
    setInterval(update, 30000);
  }

  function escapeHtml(value) {
    return String(value || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function money(amount) {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES'
    }).format(Number(amount || 0));
  }

  window.KaringLayout = {
    init: initLayout,
    escapeHtml,
    money
  };
})(window);
