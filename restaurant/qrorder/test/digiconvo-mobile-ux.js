/*=================================================================
  DIGICONVO POS — PREMIUM ANDROID / MOBILE UX CONTROLLER (v3.1)
  Only activates at viewport <= 768px — ZERO desktop impact.
=================================================================*/
(function () {
  if (window.__dcMobileUxInit) return;
  window.__dcMobileUxInit = true;

  const PRIMARY_TABS = [
    { page: 'v8pos',  label: 'POS',    icon: 'fa-solid fa-cash-register' },
    { page: 'orders', label: 'Orders', icon: 'fa-solid fa-receipt', badge: true },
    { page: 'v8kds',  label: 'KDS',    icon: 'fa-solid fa-fire-burner' },
    { page: 'tables', label: 'Tables', icon: 'fa-solid fa-chair' }
  ];

  const SHEET_GROUPS = [
    {
      title: 'Overview & Insights',
      items: [
        { page: 'dashboard', label: 'Dashboard', icon: 'fa-solid fa-chart-line' },
        { page: 'reports',   label: 'Reports',   icon: 'fa-solid fa-chart-pie' },
        { page: 'v8pro',     label: 'Pro Stats', icon: 'fa-solid fa-magnifying-glass-chart' }
      ]
    },
    {
      title: 'Billing & Guests',
      items: [
        { page: 'v8gst',   label: 'GST & Shift', icon: 'fa-solid fa-file-invoice-dollar' },
        { page: 'history', label: 'History',     icon: 'fa-solid fa-calendar-days' },
        { page: 'v8crm',   label: 'CRM',         icon: 'fa-solid fa-users' }
      ]
    },
    {
      title: 'Menu & Stock',
      items: [
        { page: 'menu',  label: 'Menu',      icon: 'fa-solid fa-utensils' },
        { page: 'v8inv', label: 'Inventory', icon: 'fa-solid fa-boxes-stacked' }
      ]
    },
    {
      title: 'Outlet & Admin',
      items: [
        { page: 'v8chain',   label: 'Outlets',  icon: 'fa-solid fa-store' },
        { page: 'activity',  label: 'Activity', icon: 'fa-solid fa-clock-rotate-left' },
        { page: 'settings',  label: 'Settings', icon: 'fa-solid fa-gear' },
        { page: 'v8support', label: 'Support',  icon: 'fa-solid fa-life-ring' }
      ]
    }
  ];

  function isMobile() {
    return window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
  }

  function haptic() {
    try { if (navigator.vibrate) navigator.vibrate(10); } catch (_) {}
  }

  function isNavVisible(page) {
    const el = document.querySelector(`.sidebar .navItem[data-page="${page}"]`);
    if (!el) return false;
    if (el.hidden || el.classList.contains('hidden')) return false;
    return window.getComputedStyle(el).display !== 'none';
  }

  function getActivePage() {
    const active = document.querySelector('.sidebar .navItem.active');
    return active ? active.getAttribute('data-page') : 'orders';
  }

  function navigateTo(page) {
    const el = document.querySelector(`.sidebar .navItem[data-page="${page}"]`);
    if (el) {
      haptic();
      el.click();
      const activePageEl = document.querySelector('.page.active');
      if (activePageEl) activePageEl.scrollTop = 0;
    }
    closeMoreSheet();
    setTimeout(runMobilePolish, 80);
  }

  let navEl = null;
  let sheetEl = null;
  let backdropEl = null;
  let jumpBarEl = null;
  let rafTimer = null;

  function openMoreSheet() {
    if (!sheetEl || !backdropEl) return;
    haptic();
    renderSheetItems();
    backdropEl.classList.add('open');
    sheetEl.classList.add('open');
  }

  function closeMoreSheet() {
    if (backdropEl) backdropEl.classList.remove('open');
    if (sheetEl) sheetEl.classList.remove('open');
  }

  let lastNavSig = '';
  function renderBottomNav() {
    if (!navEl) return;
    const activePage = getActivePage();
    const visiblePrimary = PRIMARY_TABS.filter((t) => isNavVisible(t.page));
    if (visiblePrimary.length < 3 && isNavVisible('dashboard')) {
      visiblePrimary.unshift({ page: 'dashboard', label: 'Home', icon: 'fa-solid fa-chart-line' });
    }
    const items = visiblePrimary.slice(0, 4);
    const sig = activePage + '|' + items.map((t) => t.page).join(',');
    if (sig === lastNavSig && navEl.childElementCount > 0) {
      syncOrderBadge();
      return;
    }
    lastNavSig = sig;
    navEl.innerHTML = '';

    items.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dc-bnav-btn' + (activePage === t.page ? ' active' : '');
      btn.setAttribute('data-dc-page', t.page);
      btn.innerHTML = `<i class="${t.icon}"></i><span>${t.label}</span>` +
        (t.badge ? '<span class="dc-bnav-badge" id="dcOrdersBadge">0</span>' : '');
      btn.onclick = () => navigateTo(t.page);
      navEl.appendChild(btn);
    });

    const isMoreActive = !items.some((t) => t.page === activePage);
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'dc-bnav-btn' + (isMoreActive ? ' active' : '');
    moreBtn.innerHTML = '<i class="fa-solid fa-bars"></i><span>More</span>';
    moreBtn.onclick = openMoreSheet;
    navEl.appendChild(moreBtn);

    syncOrderBadge();
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function renderSheetItems() {
    if (!sheetEl) return;
    const activePage = getActivePage();
    const restName = (document.getElementById('restaurantName')?.textContent || 'DigiConvo POS').trim();

    let html = `
      <div class="dc-sheet-handle"></div>
      <div class="dc-sheet-head">
        <strong>${escHtml(restName)}</strong>
        <button type="button" class="dc-sheet-close" id="dcSheetClose">✕</button>
      </div>
    `;

    SHEET_GROUPS.forEach((grp) => {
      const visible = grp.items.filter((it) => isNavVisible(it.page));
      if (!visible.length) return;
      html += `<div class="dc-sheet-group">${grp.title}</div><div class="dc-sheet-grid">`;
      visible.forEach((it) => {
        html += `
          <button type="button" class="dc-sheet-item ${activePage === it.page ? 'active' : ''}" data-dc-sheet-page="${it.page}">
            <i class="${it.icon}"></i>
            <span>${it.label}</span>
          </button>
        `;
      });
      html += '</div>';
    });

    html += `
      <div class="dc-sheet-group">Device Tools</div>
      <div class="dc-sheet-grid">
        <button type="button" class="dc-sheet-item" id="dcSheetPrinter">
          <i class="fa-solid fa-print"></i>
          <span>Printer Setup</span>
        </button>
        <button type="button" class="dc-sheet-item" id="dcSheetSwitch">
          <i class="fa-solid fa-right-left"></i>
          <span>Switch Outlet</span>
        </button>
      </div>
    `;

    sheetEl.innerHTML = html;
    document.getElementById('dcSheetClose').onclick = closeMoreSheet;
    sheetEl.querySelectorAll('[data-dc-sheet-page]').forEach((btn) => {
      btn.onclick = () => navigateTo(btn.getAttribute('data-dc-sheet-page'));
    });

    const pBtn = document.getElementById('dcSheetPrinter');
    if (pBtn) {
      pBtn.onclick = () => {
        closeMoreSheet();
        if (window.DigiConvoPrinter) window.DigiConvoPrinter.openSettings();
      };
    }
    const sBtn = document.getElementById('dcSheetSwitch');
    if (sBtn) {
      sBtn.onclick = () => {
        if (confirm('Disconnect this device from the current restaurant ID?')) {
          localStorage.removeItem('digiconvo_saved_restaurant');
          const assist = new URLSearchParams(location.search).get('assist') === '1' ? '&assist=1' : '';
          location.replace('dashboard.html?reset=1' + assist);
        }
      };
    }
  }

  function wrapMobileTables() {
    if (!isMobile()) return;
    document.querySelectorAll('.page.active table').forEach((tbl) => {
      if (tbl.parentElement && tbl.parentElement.classList.contains('dc-table-scroll')) return;
      const wrap = document.createElement('div');
      wrap.className = 'dc-table-scroll';
      tbl.parentNode.insertBefore(wrap, tbl);
      wrap.appendChild(tbl);
      if (tbl.scrollWidth > wrap.clientWidth + 8) {
        const hint = document.createElement('div');
        hint.className = 'dc-swipe-hint';
        hint.textContent = 'Swipe table sideways →';
        wrap.parentNode.insertBefore(hint, wrap);
      }
    });
  }

  function enhanceMobileKds() {
    if (!isMobile()) return;
    const kds = document.getElementById('v8kds');
    if (!kds || !kds.classList.contains('active')) return;
    if (!kds.dataset.dcKdsInit) {
      kds.dataset.dcKdsInit = '1';
      kds.classList.add('dc-kds-compact');
    }
    const topBar = kds.querySelector('.kdsTopBar');
    if (topBar && !kds.querySelector('.dc-kds-toggle-btn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dc-kds-toggle-btn';
      const syncLbl = () => {
        const collapsed = kds.classList.contains('dc-kds-compact');
        btn.innerHTML = collapsed
          ? '<span><i class="fa-solid fa-sliders"></i> KDS Filters, Sound &amp; Search</span><span>Show ▾</span>'
          : '<span><i class="fa-solid fa-sliders"></i> KDS Filters, Sound &amp; Search</span><span>Hide ▴</span>';
      };
      syncLbl();
      btn.onclick = () => {
        haptic();
        kds.classList.toggle('dc-kds-compact');
        syncLbl();
      };
      topBar.parentNode.insertBefore(btn, topBar.nextSibling);
    }
  }

  function syncOrderBadge() {
    const src = document.getElementById('navOrdersBadge');
    const dst = document.getElementById('dcOrdersBadge');
    if (!src || !dst) return;
    const txt = (src.textContent || '').trim();
    const show = !src.hidden && txt && txt !== '0';
    dst.textContent = txt;
    dst.classList.toggle('show', !!show);
  }

  function syncPosJumpBar() {
    if (!jumpBarEl) return;
    const onPos = isMobile() && getActivePage() === 'v8pos';
    const cartBox = document.querySelector('#v8pos .v8PosCartBox');
    if (!onPos || !cartBox) {
      jumpBarEl.classList.remove('show');
      return;
    }
    const lines = cartBox.querySelectorAll('.posCartLine').length;
    if (lines > 0) {
      const rect = cartBox.getBoundingClientRect();
      const cartVisible = rect.top < window.innerHeight - 100 && rect.bottom > 80;
      jumpBarEl.querySelector('.dc-jump-txt').textContent = `${lines} item${lines > 1 ? 's' : ''} in current bill`;
      jumpBarEl.classList.toggle('show', !cartVisible);
    } else {
      jumpBarEl.classList.remove('show');
    }
  }

  let obsPaused = false;
  function runMobilePolish() {
    if (!isMobile()) {
      document.body.classList.remove('dc-mobile-nav-ready');
      closeMoreSheet();
      if (navEl) navEl.style.display = 'none';
      if (jumpBarEl) jumpBarEl.classList.remove('show');
      document.querySelectorAll('.dc-swipe-hint, .dc-kds-toggle-btn').forEach((el) => el.remove());
      const kds = document.getElementById('v8kds');
      if (kds) { kds.classList.remove('dc-kds-compact'); delete kds.dataset.dcKdsInit; }
      return;
    }
    const appVisible = document.getElementById('app') && !document.getElementById('app').hidden;
    if (!appVisible) {
      document.body.classList.remove('dc-mobile-nav-ready');
      if (navEl) navEl.style.display = 'none';
      return;
    }
    obsPaused = true;
    try {
      document.body.classList.add('dc-mobile-nav-ready');
      if (navEl) navEl.style.display = '';
      renderBottomNav();
      wrapMobileTables();
      enhanceMobileKds();
      syncPosJumpBar();
    } finally {
      setTimeout(() => { obsPaused = false; }, 0);
    }
  }

  function schedulePolish() {
    if (obsPaused) return;
    if (rafTimer) clearTimeout(rafTimer);
    rafTimer = setTimeout(runMobilePolish, 120);
  }

  function init() {
    navEl = document.createElement('nav');
    navEl.id = 'dcBottomNav';
    navEl.setAttribute('aria-label', 'Mobile Navigation');

    backdropEl = document.createElement('div');
    backdropEl.id = 'dcMoreSheetBackdrop';
    backdropEl.onclick = closeMoreSheet;

    sheetEl = document.createElement('div');
    sheetEl.id = 'dcMoreSheet';

    jumpBarEl = document.createElement('div');
    jumpBarEl.id = 'dcPosJumpBar';
    jumpBarEl.innerHTML = '<span class="dc-jump-txt">Items in bill</span><span class="dc-jump-cta">View Bill ↓</span>';
    jumpBarEl.onclick = () => {
      haptic();
      const cartBox = document.querySelector('#v8pos .v8PosCartBox');
      if (cartBox) cartBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    document.body.appendChild(navEl);
    document.body.appendChild(backdropEl);
    document.body.appendChild(sheetEl);
    document.body.appendChild(jumpBarEl);

    const obs = new MutationObserver(schedulePolish);
    const appEl = document.getElementById('app');
    if (appEl) obs.observe(appEl, { attributes: true, subtree: true, childList: true, attributeFilter: ['hidden', 'class'] });

    document.querySelectorAll('.page').forEach((p) => p.addEventListener('scroll', syncPosJumpBar, { passive: true }));
    window.addEventListener('resize', schedulePolish);

    document.addEventListener('click', (e) => {
      if (isMobile() && e.target.closest('.v8PosItemBtn')) haptic();
    });

    runMobilePolish();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
