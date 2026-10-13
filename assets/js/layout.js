(function (window) {
  'use strict';

  const SIDEBAR_COLLAPSED_KEY = 'ke_sidebar_collapsed';
  const THEME_STORAGE_KEY = 'bizzflow_theme_mode';
  let activeTooltipEl = null;
  let hoverExpandTimer = null;
  let hoverCollapseTimer = null;

  function getTheme() {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) {}
    return 'light'; // Standard default
  }

  function setTheme(theme) {
    const nextTheme = theme === 'dark' ? 'dark' : 'light';
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch (e) {}

    if (document.documentElement) {
      document.documentElement.setAttribute('data-theme', nextTheme);
    }
    if (document.body) {
      document.body.setAttribute('data-theme', nextTheme);
    }

    // Sync segmented theme buttons in topbar dropdown if present
    const lightBtn = document.getElementById('themeLightBtn');
    const darkBtn = document.getElementById('themeDarkBtn');
    if (lightBtn && darkBtn) {
      lightBtn.classList.toggle('active', nextTheme === 'light');
      lightBtn.setAttribute('aria-pressed', nextTheme === 'light' ? 'true' : 'false');
      darkBtn.classList.toggle('active', nextTheme === 'dark');
      darkBtn.setAttribute('aria-pressed', nextTheme === 'dark' ? 'true' : 'false');
    }
  }

  // Immediate early application
  (function applyThemeImmediately() {
    const currentTheme = getTheme();
    if (document.documentElement) {
      document.documentElement.setAttribute('data-theme', currentTheme);
    }
  })();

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
    if (parts.length === 0) return 'BP';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getStoreBranding() {
    const settings = (window.KaringApi && typeof window.KaringApi.getStoredSettings === 'function')
      ? (window.KaringApi.getStoredSettings() || {})
      : {};
    const businessName = String(settings.business_name || settings.biz_name || 'Karing Enterprise').trim() || 'Karing Enterprise';
    const branchName = String(settings.branch_name || settings.biz_branch || 'Main Branch').trim() || 'Main Branch';
    const logoUrl = String(settings.logo_url || settings.biz_logo_url || '').trim();
    return { businessName, branchName, logoUrl };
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

    renderTopbar(user);
    renderSidebar(user);
    renderBottomNav();
    applySidebarCollapsed(readSidebarCollapsed());
    startClock();
  }

  function renderBottomNav() {
    let navContainer = document.getElementById('mobileBottomNav');
    if (!navContainer) {
      navContainer = document.createElement('nav');
      navContainer.id = 'mobileBottomNav';
      navContainer.className = 'mobile-bottom-nav';
      navContainer.setAttribute('aria-label', 'Mobile navigation bar');
      document.body.appendChild(navContainer);
    }

    const currentPath = window.location.pathname;
    const isDashboard = currentPath === '/' || currentPath === '/index.html' || currentPath.endsWith('/index.html');
    const isSales = currentPath.includes('/modules/pos/') || currentPath.includes('pos_checkout');
    const isProducts = currentPath.includes('/modules/inventory/');
    const isReports = currentPath.includes('/modules/reports/');

    navContainer.innerHTML = `
      <div class="bottom-nav-inner">
          <a href="/index.html" class="bottom-nav-item ${isDashboard ? 'active' : ''}" ${isDashboard ? 'aria-current="page"' : ''}>
              <div class="bottom-nav-icon"><i class="bi ${isDashboard ? 'bi-house-door-fill' : 'bi-house-door'}"></i></div>
              <span class="bottom-nav-label">Dashboard</span>
              ${isDashboard ? '<span class="bottom-nav-pill"></span>' : ''}
          </a>
          <a href="/modules/pos/pos_checkout.html" class="bottom-nav-item ${isSales ? 'active' : ''}" ${isSales ? 'aria-current="page"' : ''}>
              <div class="bottom-nav-icon"><i class="bi ${isSales ? 'bi-bar-chart-line-fill' : 'bi-bar-chart-line'}"></i></div>
              <span class="bottom-nav-label">Sales</span>
              ${isSales ? '<span class="bottom-nav-pill"></span>' : ''}
          </a>
          <a href="/modules/inventory/index.html" class="bottom-nav-item ${isProducts ? 'active' : ''}" ${isProducts ? 'aria-current="page"' : ''}>
              <div class="bottom-nav-icon"><i class="bi ${isProducts ? 'bi-box-seam-fill' : 'bi-box-seam'}"></i></div>
              <span class="bottom-nav-label">Products</span>
              ${isProducts ? '<span class="bottom-nav-pill"></span>' : ''}
          </a>
          <a href="/modules/reports/index.html" class="bottom-nav-item ${isReports ? 'active' : ''}" ${isReports ? 'aria-current="page"' : ''}>
              <div class="bottom-nav-icon"><i class="bi ${isReports ? 'bi-file-earmark-bar-graph-fill' : 'bi-file-earmark-bar-graph'}"></i></div>
              <span class="bottom-nav-label">Reports</span>
              ${isReports ? '<span class="bottom-nav-pill"></span>' : ''}
          </a>
      </div>
    `;
  }

  function renderTopbar(user) {
    const topbarContainer = document.getElementById('appTopbar');
    if (!topbarContainer) return;

    const brand = getStoreBranding();
    const userName = user ? escapeHtml(user.name) : 'Staff Member';
    const role = user ? user.role : '';
    const roleLabel = escapeHtml(getRoleLabel(role));
    const initials = escapeHtml(getInitials(user ? user.name : 'BP'));
    const isDemo = Boolean(user && (user.is_demo || user.email === 'demo@bizzflowpos.com' || user.id === 999999));

    // Logo / Brand Mark for authenticated topbar
    let brandMarkHtml = '';
    if (brand.logoUrl && brand.logoUrl !== 'KE' && brand.logoUrl !== 'BP' && brand.logoUrl !== 'default') {
      brandMarkHtml = `<span class="brand-mark" style="background: transparent; padding: 0; overflow: hidden;"><img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.businessName)}" width="28" height="28" style="display: block; width: 28px; height: 28px; object-fit: contain; border-radius: 4px;"></span>`;
    } else {
      brandMarkHtml = `<span class="brand-mark" style="background: transparent; padding: 0; display: inline-flex; align-items: center; justify-content: center;"><img src="/assets/img/icons/icon.svg" alt="Brand Logo" width="28" height="28" style="display: block; width: 28px; height: 28px; object-fit: contain; border-radius: 6px;"></span>`;
    }

    const demoActionHtml = isDemo ? `
      <div class="topbar-dropdown-divider"></div>
      <button type="button" id="topbarExitDemoBtn" class="topbar-dropdown-item text-warning fw-semibold">
          <i class="bi bi-box-arrow-right text-warning"></i> Exit Demo Mode
      </button>
    ` : '';

    const topbarHtml = `
      <nav class="pos-topbar">
          <div class="topbar-brand-wrap">
              <button id="mobileMenuBtn" class="mobile-menu-btn" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="appSidebar">
                  <i class="bi bi-list" aria-hidden="true"></i>
              </button>
              <a class="topbar-brand-link" href="/index.html" title="${escapeHtml(brand.businessName)}">
                  ${brandMarkHtml}
                  <span class="brand-name">${escapeHtml(brand.businessName)}</span>
              </a>
              <span class="topbar-branch-sep" aria-hidden="true">/</span>
              <span class="topbar-branch-name">${escapeHtml(brand.branchName)}</span>
          </div>
          <div class="topbar-meta">
              <span id="posClock" class="topbar-clock d-none d-sm-inline-block"></span>

              <div class="topbar-account-wrap" id="topbarAccountWrap">
                  <button type="button" class="topbar-account-btn" id="topbarAccountBtn" aria-expanded="false" aria-haspopup="true" title="Account settings & profile">
                      <span class="topbar-account-avatar">${initials}</span>
                      <span class="topbar-account-label d-none d-md-flex">
                          <span class="topbar-account-name">${userName}</span>
                          <span class="topbar-account-biz">${escapeHtml(brand.businessName)}</span>
                      </span>
                      <i class="bi bi-chevron-down ms-1" style="font-size: 0.75rem; color: var(--ui-muted-fg);"></i>
                  </button>

                  <div class="topbar-account-dropdown" id="topbarAccountDropdown" role="menu">
                      <div class="topbar-dropdown-header">
                          <div class="topbar-dropdown-bizname">${escapeHtml(brand.businessName)}</div>
                          <div class="topbar-dropdown-username">${userName}</div>
                          <span class="topbar-dropdown-role">${roleLabel}</span>
                      </div>

                      <div class="topbar-dropdown-theme-section">
                          <div class="topbar-theme-label"><i class="bi bi-circle-half"></i> Appearance</div>
                          <div class="topbar-theme-control" role="group" aria-label="Theme mode switcher">
                              <button type="button" class="theme-toggle-btn ${getTheme() === 'light' ? 'active' : ''}" id="themeLightBtn" aria-pressed="${getTheme() === 'light' ? 'true' : 'false'}" title="Switch to Light Theme">
                                  <i class="bi bi-sun-fill text-warning"></i> Light
                              </button>
                              <button type="button" class="theme-toggle-btn ${getTheme() === 'dark' ? 'active' : ''}" id="themeDarkBtn" aria-pressed="${getTheme() === 'dark' ? 'true' : 'false'}" title="Switch to Dark Theme">
                                  <i class="bi bi-moon-stars-fill text-info"></i> Dark
                              </button>
                          </div>
                      </div>

                      <div class="topbar-dropdown-divider"></div>

                      ${role ? `
                      <a href="/modules/settings/index.html" class="topbar-dropdown-item" role="menuitem">
                          <i class="bi bi-gear"></i> Store Settings
                      </a>
                      ` : ''}
                      <a href="/modules/pos/pos_checkout.html" class="topbar-dropdown-item" role="menuitem">
                          <i class="bi bi-cart3"></i> POS Terminal
                      </a>
                      ${demoActionHtml}
                      <div class="topbar-dropdown-divider"></div>
                      <button type="button" id="topbarLogoutBtn" class="topbar-dropdown-item text-danger" role="menuitem">
                          <i class="bi bi-box-arrow-right"></i> Sign Out
                      </button>
                  </div>
              </div>
          </div>
      </nav>
    `;

    topbarContainer.innerHTML = topbarHtml;
    setupMobileMenuToggle();
    setupAccountDropdown();
  }

  function setupAccountDropdown() {
    const btn = document.getElementById('topbarAccountBtn');
    const dropdown = document.getElementById('topbarAccountDropdown');
    const wrap = document.getElementById('topbarAccountWrap');
    if (!btn || !dropdown) return;

    function toggle(e) {
      if (e) e.stopPropagation();
      const isOpen = dropdown.classList.contains('show');
      if (isOpen) {
        dropdown.classList.remove('show');
        btn.setAttribute('aria-expanded', 'false');
      } else {
        dropdown.classList.add('show');
        btn.setAttribute('aria-expanded', 'true');
      }
    }

    btn.addEventListener('click', toggle);

    document.addEventListener('click', (e) => {
      if (wrap && !wrap.contains(e.target)) {
        dropdown.classList.remove('show');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    const lightBtn = document.getElementById('themeLightBtn');
    if (lightBtn) {
      lightBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setTheme('light');
      });
    }

    const darkBtn = document.getElementById('themeDarkBtn');
    if (darkBtn) {
      darkBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setTheme('dark');
      });
    }

    const logoutBtn = document.getElementById('topbarLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        window.KaringApi.logout();
      });
    }

    const exitDemoBtn = document.getElementById('topbarExitDemoBtn');
    if (exitDemoBtn) {
      exitDemoBtn.addEventListener('click', (e) => {
        e.preventDefault();
        window.KaringApi.clearSession();
        window.location.href = '/landing.html';
      });
    }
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

    // Logo / Brand Mark for authenticated sidebar
    let sidebarBrandMarkHtml = '';
    if (brand.logoUrl && brand.logoUrl !== 'KE' && brand.logoUrl !== 'BP' && brand.logoUrl !== 'default') {
      sidebarBrandMarkHtml = `<span class="brand-mark" style="background: transparent; padding: 0; overflow: hidden;"><img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.businessName)}" width="28" height="28" style="display: block; width: 28px; height: 28px; object-fit: contain; border-radius: 4px;"></span>`;
    } else {
      sidebarBrandMarkHtml = `<span class="brand-mark" style="background: transparent; padding: 0; display: inline-flex; align-items: center; justify-content: center;"><img src="/assets/img/icons/icon.svg" alt="Brand Logo" width="28" height="28" style="display: block; width: 28px; height: 28px; object-fit: contain; border-radius: 6px;"></span>`;
    }

    sidebarContainer.innerHTML = `
      <aside class="app-sidebar">
          <div class="sidebar-brand-header">
              <a class="sidebar-brand-link" href="/index.html" title="${escapeHtml(brand.businessName)}">
                  ${sidebarBrandMarkHtml}
                  <span class="sidebar-brand-text">${escapeHtml(brand.businessName)}</span>
              </a>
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
                      <span class="side-nav-label">Install App</span>
                  </a>
                  <a href="#" id="logoutBtn" class="sidebar-secondary-link" title="Logout">
                      <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
                      <span class="side-nav-label">Logout</span>
                  </a>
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
    const num = Number(amount || 0);
    return `Ksh ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  window.KaringLayout = {
    init: initLayout,
    getTheme,
    setTheme,
    escapeHtml,
    money
  };
})(window);
