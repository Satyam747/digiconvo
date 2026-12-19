"use strict";
/* =============================================================================
   v8_dashboard.js - Additive v8.0 Enterprise Module for v7 Dashboard
   Preserves 100% of v7 theme, login.js (2FA+Turnstile), QR generator, Happy Hour,
   Excel import & Team management, while adding:
     * Kitchen Display System (KDS + ?kds=1) with cook timers & station filters
     * Full Indian GST / FSSAI / Composition / B2B / Split / NC Settlement & GSTR-1 Excel
     * Permanent Customer CRM, Loyalty Points & Promo Coupons
     * Waiter Call Bell Alerts & Smart Review Low-Rating Alerts
     * Multi-Outlet Chain Overview, Outlet Switcher & 1-Click Master Menu Push
   ============================================================================= */
(function () {
  let V8_META = {}, V8_META_TS = 0, V8_META_RID = "";
  let GST_KHATAS = [], GST_KHATAS_TS = 0, GST_KHATAS_RID = "";
  let V8_EXTRAS = { waiter_calls: [], outlets: [], feedback: [], announcements: [] };
  let V8_INITIALIZED = false;
  let V8_EXTRAS_BUSY = false;

  function cardStyle() {
    return "background:var(--card,#ffffff);border:1px solid var(--border,#e4dfd5);border-radius:14px;padding:16px;margin-bottom:14px;color:var(--text,#18181b);box-shadow:0 1px 4px rgba(15,23,42,.04);";
  }

  function hasPro() {
    if (V8_META && typeof V8_META.has_pro === "boolean") return V8_META.has_pro;
    const tier = String((V8_META && V8_META.plan_tier) || (typeof R !== "undefined" && R && R.plan_tier) || "").toLowerCase();
    if (tier === "growth" || tier === "chain") return true;
    const tr = (V8_META && V8_META.pro_trial_until) || (typeof R !== "undefined" && R && R.pro_trial_until);
    if (tr && typeof businessDateNow === "function" && String(tr) >= businessDateNow()) return true;
    if (typeof R !== "undefined" && R && R.has_pro === true) return true;
    return false;
  }

  function proPillHtml(label) {
    return hasPro() ? "" : `<span class="proBadge">${esc(label || "PRO")}</span>`;
  }

  function proGateCardHtml(featureName, summary, extrasHtml) {
    const canReq = typeof isAdmin !== "function" || isAdmin();
    return `
      <div class="v8ProGateBox">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
          <div style="max-width:640px;">
            <div style="display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:800;color:#b45309;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px;">
              <i class="fa-solid fa-crown"></i> Growth Pro &bull; &#8377;899/mo (Only &#8377;10/day above Starter)
            </div>
            <h3 style="margin:0 0 6px;color:#18181b;">${esc(featureName)}</h3>
            <p style="margin:0 0 8px;font-size:13px;color:#3f3f46;line-height:1.5;">${esc(summary)}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:11.5px;color:#57534e;">
              <span><i class="fa-solid fa-check" style="color:#15803d;"></i> Shift Cash Handover</span>
              <span><i class="fa-solid fa-check" style="color:#15803d;"></i> Inventory &amp; Recipe BOM</span>
              <span><i class="fa-solid fa-check" style="color:#15803d;"></i> Split Bills &amp; Khata</span>
              <span><i class="fa-solid fa-check" style="color:#15803d;"></i> OTP Loyalty &amp; Coupons</span>
              <span><i class="fa-solid fa-check" style="color:#15803d;"></i> Full GSTR-1 &amp; 18% ITC</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <button type="button" class="primaryButton" data-v8-upgrade-btn="${esc(featureName)}">
              <i class="fa-solid fa-bolt"></i> ${canReq ? "Upgrade to Growth Pro (₹899)" : "Ask Admin to Upgrade"}
            </button>
          </div>
        </div>
        ${extrasHtml || ""}
      </div>`;
  }

  async function openUpgradeModal(featureName, summary) {
    const canReq = typeof isAdmin !== "function" || isAdmin();
    const res = await Dialog.open({
      title: `Unlock ${featureName} — Growth Pro (₹899/mo)`,
      wide: true,
      body: `
        <div class="v8ProGateBox" style="margin-bottom:12px;">
          <div style="font-size:12px;font-weight:800;color:#b45309;margin-bottom:4px;"><i class="fa-solid fa-crown"></i> CURRENT PLAN: STARTER (&#8377;599/MO)</div>
          <p style="margin:0;font-size:13.5px;color:#18181b;line-height:1.5;">${esc(summary || `${featureName} is included in DigiConvo Growth Pro (₹899/mo) — just ₹300/mo more.`)}</p>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;font-size:12.5px;color:#3f3f46;line-height:1.5;">
          <div><i class="fa-solid fa-vault" style="color:#9a6b2f;"></i> <b>Shift Cash Register:</b> Denominations, safe drops &amp; handover variance audit</div>
          <div><i class="fa-solid fa-boxes-stacked" style="color:#9a6b2f;"></i> <b>Inventory &amp; BOM:</b> Auto-deduct stock &amp; dish gross margins</div>
          <div><i class="fa-solid fa-users" style="color:#9a6b2f;"></i> <b>CRM, Loyalty &amp; Coupons:</b> Repeat guests via WhatsApp OTP &amp; promos</div>
          <div><i class="fa-solid fa-file-invoice-dollar" style="color:#9a6b2f;"></i> <b>Pro Billing &amp; GSTR-1:</b> Split bills, Khata credit, NC audit, 18% ITC &amp; Table 12</div>
        </div>
        <p class="dlgText small" style="margin-top:10px;">Your Starter (₹599) plan continues to include full QR ordering, POS, KDS, Thermal Billing, Expenses, and Basic CA GST Filing Excel.</p>`,
      buttons: canReq
        ? [{ id: "later", label: "Stay on Starter (₹599)" }, { id: "upgrade", label: "Request Pro Upgrade / 7-Day Trial", kind: "primaryButton" }]
        : [{ id: "later", label: "Close", kind: "primaryButton" }]
    });
    if (res === "upgrade" && canReq) {
      try {
        await rpc("v8_tickets", {
          p_action: "create",
          p_restaurant: R.id,
          p_payload: {
            category: "billing",
            priority: "high",
            subject: `Upgrade Request: Growth Pro (₹899/mo) — ${featureName}`,
            message: `${R.name} (${R.slug}) clicked "${featureName}" on Starter and requested Growth Pro (₹899/mo) / 7-day Pro trial.`
          }
        });
        showToast("Upgrade request sent to DigiConvo HQ! Our team will activate Growth Pro shortly.", "success", 5000);
        loadV8Extras();
      } catch (err) {
        showToast((err && err.message) || "Could not send upgrade request.", "error");
      }
    }
    return false;
  }

  function markNavProBadges() {
    const pro = hasPro();
    ["v8crm", "v8pro"].forEach((pg) => {
      const nav = document.querySelector(`.navItem[data-page="${pg}"]`);
      if (!nav) return;
      let b = nav.querySelector(".proBadge");
      if (!pro && !b) {
        b = document.createElement("span");
        b.className = "proBadge";
        b.textContent = "PRO";
        nav.appendChild(b);
      } else if (pro && b) {
        b.remove();
      }
    });
  }

  document.addEventListener("click", (ev) => {
    const up = ev.target.closest("[data-v8-upgrade-btn]");
    if (up) {
      openUpgradeModal(up.dataset.v8UpgradeBtn || "Growth Pro", up.dataset.v8UpgradeMsg || "");
    }
  });

  async function loadV8Meta(force) {
    if (typeof R === "undefined" || !R || !R.id) return false;
    if (!force && V8_META_RID === R.id && V8_META_TS && (Date.now() - V8_META_TS) < 60000) { markNavProBadges(); return true; }
    const applyMeta = (m) => {
      V8_META = m; V8_META_TS = Date.now(); V8_META_RID = R.id;
      R.has_pro = m.has_pro;
      if (m.plan_tier) R.plan_tier = m.plan_tier;
      R.pro_trial_until = m.pro_trial_until || null;
      if ("valid_until" in m) R.valid_until = m.valid_until || null;
      if (m.status) R.status = m.status;
      if (m.grace_days !== undefined) R.grace_days = num(m.grace_days, 0);
      if (m.monthly_price !== undefined) R.monthly_price = m.monthly_price;
    };
    try {
      const wasPro = hasPro();
      const m = await rpc("v8_get_restaurant_meta", { p_restaurant: R.id }, { silent: true });
      if (m && m.ok) {
        applyMeta(m);
        if (window.DigiConvoSync && typeof window.DigiConvoSync.cacheSet === "function") {
          window.DigiConvoSync.cacheSet("v8meta:" + R.id, m).catch(() => {});
        }
        markNavProBadges();
        if (typeof renderPlanBox === "function" && document.getElementById("planBox")) renderPlanBox();
        if (wasPro !== hasPro()) {
          if (typeof renderBoard === "function") renderBoard();
          if (typeof renderTablesShell === "function" && document.querySelector(".navItem.active[data-page='tables']")) renderTablesShell();
          if (typeof renderTeam === "function" && document.querySelector(".navItem.active[data-page='settings']")) renderTeam();
          if (typeof S !== "undefined") {
            if (S.page === "v8pos") renderPosPage();
            else if (S.page === "v8gst") renderGstPage({ useCache: true, liveTick: true });
            else if (S.page === "v8crm") renderCrmPage();
            else if (S.page === "v8inv") renderInvPage();
            else if (S.page === "v8pro") renderProReportsPage();
          }
        }
        return true;
      }
      return false;
    } catch (_) {
      if (V8_META_RID !== R.id && window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function") {
        const cached = await window.DigiConvoSync.cacheGet("v8meta:" + R.id).catch(() => null);
        if (cached && cached.ok) {
          applyMeta(cached);
          markNavProBadges();
          if (typeof renderPlanBox === "function" && document.getElementById("planBox")) renderPlanBox();
          return true;
        }
      }
      return false;
    }
  }

  async function loadV8Extras() {
    if (V8_EXTRAS_BUSY || typeof R === "undefined" || !R || !R.id) return;
    V8_EXTRAS_BUSY = true;
    try {
      const ex = await rpc("v8_dashboard_extras", { p_restaurant: R.id }, { silent: true });
      if (!ex || !ex.ok) return;
      V8_EXTRAS = ex;
      renderV8Banners();
      renderChainSwitcher();
    } catch (_) {}
    finally { V8_EXTRAS_BUSY = false; }
  }

  function renderV8Banners() {
    let host = document.getElementById("v8TopAlerts");
    if (!host) {
      const banner = document.getElementById("banner");
      if (!banner || !banner.parentElement) return;
      host = document.createElement("div");
      host.id = "v8TopAlerts";
      host.style.cssText = "padding:0 18px;";
      banner.parentElement.insertBefore(host, banner.nextSibling);
    }
    const callsHtml = (V8_EXTRAS.waiter_calls || []).map((c) => `
      <div style="background:#fef3c7;border:1px solid #f59e0b;color:#92400e;border-radius:10px;padding:8px 12px;margin:8px 0;display:flex;justify-content:space-between;align-items:center;font-size:13px;">
        <strong><i class="fa-solid fa-bell"></i> Table ${esc(c.table_number)} requested: ${esc(String(c.call_type || "waiter").toUpperCase())}</strong>
        <button class="primaryButton" style="padding:5px 10px;font-size:12px;" data-v8-resolve="${esc(c.id)}">Done</button>
      </div>`).join("");
    const annHtml = (V8_EXTRAS.announcements || []).filter((a) => {
      if (String(a.severity || "info").toLowerCase() === "urgent") return true;
      try { return sessionStorage.getItem("dgc_dash_bcast_" + a.id) !== "1"; } catch (_) { return true; }
    }).map((a) => {
      const sev = String(a.severity || "info").toLowerCase();
      const st = sev === "urgent"
        ? { bg: "#fee2e2", bd: "#dc2626", tx: "#991b1b", ic: "fa-triangle-exclamation" }
        : sev === "warning"
          ? { bg: "#fef3c7", bd: "#d97706", tx: "#92400e", ic: "fa-circle-exclamation" }
          : { bg: "#e0f2fe", bd: "#0284c7", tx: "#075985", ic: "fa-bullhorn" };
      return `<div style="background:${st.bg};border:1px solid ${st.bd};color:${st.tx};border-radius:10px;padding:8px 12px;margin:8px 0;font-size:12.5px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <span><i class="fa-solid ${st.ic}" style="margin-right:6px;"></i><strong>${esc(a.title)}:</strong> ${esc(a.message)}</span>
        ${sev !== "urgent" ? `<button type="button" style="background:none;border:none;color:${st.tx};cursor:pointer;font-size:16px;line-height:1;padding:0 2px;" data-v8-dim-ann="${esc(a.id)}" title="Dismiss">&times;</button>` : ""}
      </div>`;
    }).join("");
    const lowStock = (V8_EXTRAS.low_stock || []);
    const lowHtml = (lowStock.length && (typeof canBill !== "function" || canBill())) ? `
      <div style="background:#fee2e2;border:1px solid #ef4444;color:#991b1b;border-radius:10px;padding:8px 12px;margin:8px 0;font-size:12.5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <span><i class="fa-solid fa-boxes-stacked"></i> <strong>Low Stock Alert (${lowStock.length}):</strong> ${lowStock.slice(0, 5).map((x) => `${esc(x.name)} (${num(x.current_stock)} ${esc(x.unit)})`).join(", ")}${lowStock.length > 5 ? "..." : ""}</span>
        ${typeof isAdmin === "function" && isAdmin() ? `<button type="button" class="secondaryButton" style="padding:4px 9px;font-size:11.5px;" data-v8-go="v8inv">Manage Stock</button>` : ""}
      </div>` : "";
    const openTkt = num(V8_EXTRAS.open_tickets, 0);
    const tktHtml = (openTkt > 0 && typeof isAdmin === "function" && isAdmin()) ? `
      <div style="background:#e0e7ff;border:1px solid #6366f1;color:#3730a3;border-radius:10px;padding:7px 12px;margin:8px 0;font-size:12.5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <span><i class="fa-solid fa-life-ring"></i> <strong>${openTkt} Active Support Ticket${openTkt > 1 ? "s" : ""}</strong></span>
        <button type="button" class="secondaryButton" style="padding:4px 9px;font-size:11.5px;" data-v8-go="v8support">View Support Desk</button>
      </div>` : "";
    host.innerHTML = annHtml + callsHtml + lowHtml + tktHtml;
    host.querySelectorAll("[data-v8-go]").forEach((btn) => {
      btn.addEventListener("click", () => { if (typeof switchPage === "function") switchPage(btn.dataset.v8Go); });
    });
    host.querySelectorAll("[data-v8-dim-ann]").forEach((btn) => {
      btn.addEventListener("click", () => {
        try { sessionStorage.setItem("dgc_dash_bcast_" + btn.dataset.v8DimAnn, "1"); } catch (_) {}
        renderV8Banners();
      });
    });
    host.querySelectorAll("[data-v8-resolve]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await rpc("v8_resolve_waiter_call", { p_restaurant: R.id, p_call_id: btn.dataset.v8Resolve });
          loadV8Extras();
        } catch (e) {
          showToast((e && e.message) || "Could not resolve alert.", "error");
        }
      });
    });
  }

  function renderChainSwitcher() {
    const outlets = V8_EXTRAS.outlets || [];
    const adminOk = typeof isAdmin === "function" ? isAdmin() : true;
    const chainNav = document.querySelector('.navItem[data-page="v8chain"]');
    if (chainNav) chainNav.hidden = !adminOk || outlets.length <= 1;
    let sw = document.getElementById("v8ChainSelect");
    if (outlets.length <= 1) { if (sw) sw.remove(); return; }
    if (!sw) {
      const area = document.querySelector(".ownerArea");
      if (!area) return;
      sw = document.createElement("select");
      sw.id = "v8ChainSelect";
      sw.className = "field";
      sw.style.cssText = "width:auto;padding:5px 10px;font-size:12px;margin:0;";
      sw.addEventListener("change", () => { if (sw.value) location.href = `dashboard.html?restaurant=${encodeURIComponent(sw.value)}`; });
      area.prepend(sw);
    }
    sw.innerHTML = outlets.map((o) => `<option value="${esc(o.slug)}" ${o.slug === R.slug ? "selected" : ""}>${esc(o.name)}${o.city ? " (" + esc(o.city) + ")" : ""}</option>`).join("");
  }

  // --- KDS PAGE ---
  const KDS = {
    view: "board",
    station: "All",
    channel: "",
    stage: "",
    query: "",
    histQuery: "",
    histStatus: "",
    histChannel: "",
    histDate: "",
    histOrders: null,
    histPage: 1,
    delaySound: localStorage.getItem("dgc:kds_delay_sound") === "on",
    delayInitDone: false,
    fullscreen: false,
    tickT: null,
    alertedDelayIds: new Set(),
    lastBoardSig: "",
    lastHistSig: ""
  };

  function kdsLocalTargetKey() {
    return typeof R !== "undefined" && R && R.id ? `dgc:kds_targets:${R.id}` : "";
  }
  function kdsThresholds() {
    let att = num(V8_META.kds_attention_mins, 0);
    let del = num(V8_META.kds_delay_mins, 0);
    if (!att || !del) {
      try {
        const saved = JSON.parse(localStorage.getItem(kdsLocalTargetKey()) || "null");
        if (saved) { att = att || num(saved.att, 0); del = del || num(saved.del, 0); }
      } catch (_) {}
    }
    att = Math.max(1, Math.min(120, att || 12));
    del = Math.max(att + 1, Math.min(180, del || 20));
    return { att, del };
  }
  function kdsUrgencyMeta(o) {
    const th = kdsThresholds();
    const mins = Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000));
    const pct = o.status === "Ready" ? 100 : Math.min(100, Math.round((mins / th.del) * 100));
    if (o.status === "Ready") return { mins, pct, tone: "ready", label: "Ready", color: "#10b981", th };
    if (mins >= th.del) return { mins, pct, tone: "delayed", label: "Delayed", color: "#ef4444", th };
    if (mins >= th.att) return { mins, pct, tone: "attention", label: "Attention", color: "#f59e0b", th };
    return { mins, pct, tone: "normal", label: "Normal", color: "#22c55e", th };
  }
  function kdsChannelPill(o) {
    const t = o.order_type || "dine_in";
    if (t === "delivery") return { cls: "chBadge chDelivery", txt: "Delivery" };
    if (t === "pickup") return { cls: "chBadge chPickup", txt: "Pickup" };
    if (t === "takeaway") return { cls: "chBadge chTakeaway", txt: "Takeaway" };
    return { cls: "chBadge chDine", txt: "Table " + esc(o.table_number) };
  }
  function kdsMatchChannel(o, f) {
    if (!f) return true;
    const ot = o.order_type || "dine_in";
    return f === "takeaway" ? (ot === "takeaway" || ot === "pickup") : ot === f;
  }
  function kdsParseCartItem(item) {
    const rawName = String(item.name || "Item");
    const variant = item.variant === "half" ? "Half" : (rawName.includes(" (Full)") ? "Full" : "");
    const modifier = String(item.modifier || "").trim();
    const addons = Array.isArray(item.addons)
      ? item.addons.map((a) => (typeof a === "string" ? a : (a && a.name) || "")).filter(Boolean)
      : [];
    let title = rawName;
    if (addons.length) {
      const addIdx = title.lastIndexOf(" (+ ");
      if (addIdx > 0 && title.endsWith(")")) title = title.slice(0, addIdx).trim();
    }
    if (modifier && title.endsWith(` [${modifier}]`)) {
      title = title.slice(0, title.length - modifier.length - 3).trim();
    }
    if (variant) {
      if (title.endsWith(" (Full)")) title = title.slice(0, -7).trim();
      else if (title.endsWith(" (Half)")) title = title.slice(0, -7).trim();
    }
    title = title || rawName;
    const station = String(item.kot_station || "Kitchen").trim() || "Kitchen";
    return { title, variant, modifier, addons, station, qty: num(item.qty ?? item.quantity, 1) };
  }
  function kdsComputeStats(orders) {
    const active = orders.filter((o) => ["Pending", "Preparing", "Ready"].includes(o.status));
    let pendingCnt = 0, prepCnt = 0, readyCnt = 0, delayedCnt = 0;
    const { del } = kdsThresholds();
    active.forEach((o) => {
      if (o.status === "Pending") pendingCnt++;
      else if (o.status === "Preparing") prepCnt++;
      else if (o.status === "Ready") readyCnt++;
      if (o.status !== "Ready") {
        const mins = Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000));
        if (mins >= del) delayedCnt++;
      }
    });
    const today = typeof businessDateNow === "function" ? businessDateNow() : "";
    let prepSum = 0, prepN = 0;
    orders.forEach((o) => {
      if (o.status === "Cancelled") return;
      if (today && o.business_date && o.business_date !== today) return;
      const startMs = new Date(o.created_at).getTime();
      const endTs = o.ready_at || (o.status === "Ready" ? o.updated_at : null);
      if (!endTs || !startMs) return;
      const endMs = new Date(endTs).getTime();
      if (endMs >= startMs) { prepSum += (endMs - startMs) / 60000; prepN++; }
    });
    const avgPrep = prepN > 0 ? Math.round(prepSum / prepN) : null;
    return { totalActive: active.length, pendingCnt, prepCnt, readyCnt, delayedCnt, avgPrep, prepN };
  }
  function kdsEvalDelayAlerts(orders) {
    const activeCheck = (orders || []).filter((o) => o.status === "Pending" || o.status === "Preparing");
    const { del } = kdsThresholds();
    let newlyDelayed = 0;
    activeCheck.forEach((o) => {
      const mins = Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000));
      if (mins >= del && !KDS.alertedDelayIds.has(o.id)) {
        KDS.alertedDelayIds.add(o.id);
        if (KDS.delayInitDone) newlyDelayed++;
      }
    });
    KDS.delayInitDone = true;
    if (newlyDelayed > 0 && KDS.delaySound && typeof S !== "undefined" && S.sound && typeof playDelayChime === "function") {
      playDelayChime();
    }
  }
  function syncKdsConnection() {
    const pill = document.getElementById("kdsConnPill");
    if (!pill) return;
    const st = (typeof currentSyncState === "function" ? currentSyncState() : (typeof S !== "undefined" && S.rtState)) || "reconnecting";
    pill.className = `kdsConnBadge is-${st}`;
    const lbl = st === "connected" ? "Connected · Live" : st === "offline" ? "Offline · Retrying" : "Reconnecting · Polling";
    pill.innerHTML = `<span class="kdsConnDot"></span><span>${lbl}</span>`;
  }
  function syncKdsAudioUi() {
    const sbBtn = document.getElementById("kdsSoundBtn");
    const dbBtn = document.getElementById("kdsDelaySoundBtn");
    const soundOn = typeof S !== "undefined" ? !!S.sound : false;
    if (sbBtn) {
      sbBtn.className = `kdsToolBtn ${soundOn ? "is-on" : ""}`;
      sbBtn.innerHTML = `<i class="fa-solid ${soundOn ? "fa-volume-high" : "fa-volume-xmark"}"></i><span>${soundOn ? "Sound On" : "Muted"}</span>`;
    }
    if (dbBtn) {
      dbBtn.className = `kdsToolBtn ${soundOn && KDS.delaySound ? "is-warn" : ""}`;
      dbBtn.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i><span>Delay Beep ${KDS.delaySound ? "On" : "Off"}</span>`;
    }
  }
  function setKdsFullscreen(on) {
    KDS.fullscreen = Boolean(on);
    document.body.classList.toggle("kdsFullscreen", KDS.fullscreen);
    const fsBtn = document.getElementById("kdsFsBtn");
    if (fsBtn) {
      fsBtn.className = `kdsToolBtn ${KDS.fullscreen ? "is-warn" : ""}`;
      fsBtn.innerHTML = KDS.fullscreen
        ? `<i class="fa-solid fa-compress"></i><span>Exit Full Screen</span>`
        : `<i class="fa-solid fa-expand"></i><span>Full Screen</span>`;
    }
    if (KDS.fullscreen && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!KDS.fullscreen && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }
  function syncKdsClocks() {
    const kds = document.getElementById("v8kds");
    if (!kds || !kds.classList.contains("active")) return;
    kds.querySelectorAll("[data-kds-card]").forEach((card) => {
      const ts = Number(card.dataset.kdsTs || 0);
      const st = card.dataset.kdsStatus || "Pending";
      if (!ts) return;
      const sla = kdsUrgencyMeta({ created_at: ts, status: st });
      card.classList.remove("kdsTone-normal", "kdsTone-attention", "kdsTone-delayed", "kdsTone-ready");
      card.classList.add("kdsTone-" + sla.tone);
      const elp = card.querySelector("[data-kds-elapsed]");
      if (elp) elp.textContent = `${sla.mins}m · ${sla.label}`;
      const pill = card.querySelector("[data-kds-epill]");
      if (pill) pill.className = `kdsElapsedPill tone-${sla.tone}`;
      const bar = card.querySelector("[data-kds-bar]");
      if (bar) { bar.style.width = Math.max(8, sla.pct) + "%"; bar.style.background = sla.color; }
    });
    const orders = typeof S !== "undefined" && Array.isArray(S.orders) ? S.orders : [];
    const stats = kdsComputeStats(orders);
    const delVal = document.getElementById("kdsKpiDelayVal");
    const delTile = document.getElementById("kdsKpiDelayTile");
    if (delVal) delVal.textContent = String(stats.delayedCnt);
    if (delTile) delTile.classList.toggle("is-alert", stats.delayedCnt > 0);
    kdsEvalDelayAlerts(orders);
  }

  function renderKdsOverviewHtml(orders) {
    const st = kdsComputeStats(orders);
    const th = kdsThresholds();
    return `
      <div class="kdsStatTile"><div class="kdsStatLbl">Active Orders</div><div class="kdsStatVal">${st.totalActive}</div><div class="kdsStatSub">Excl. Served &amp; Done</div></div>
      <div class="kdsStatTile"><div class="kdsStatLbl">New / Pending</div><div class="kdsStatVal" style="color:#b45309;">${st.pendingCnt}</div><div class="kdsStatSub">Awaiting kitchen</div></div>
      <div class="kdsStatTile"><div class="kdsStatLbl">Preparing</div><div class="kdsStatVal" style="color:#0284c7;">${st.prepCnt}</div><div class="kdsStatSub">Cooking now</div></div>
      <div class="kdsStatTile"><div class="kdsStatLbl">Ready</div><div class="kdsStatVal" style="color:#15803d;">${st.readyCnt}</div><div class="kdsStatSub">Awaiting pickup/serve</div></div>
      <div class="kdsStatTile ${st.delayedCnt > 0 ? "is-alert" : ""}" id="kdsKpiDelayTile"><div class="kdsStatLbl">Delayed (&ge;${th.del}m)</div><div class="kdsStatVal" id="kdsKpiDelayVal" style="color:${st.delayedCnt > 0 ? "#dc2626" : "#18181b"};">${st.delayedCnt}</div><div class="kdsStatSub">Warn at ${th.att}m</div></div>
      <div class="kdsStatTile" title="Mean time from order placed to Ready today"><div class="kdsStatLbl">Avg Prep Time</div><div class="kdsStatVal">${st.avgPrep !== null ? `${st.avgPrep}<span class="kdsStatSub">min</span>` : "--"}</div><div class="kdsStatSub">${st.prepN > 0 ? `${st.prepN} ready today` : "No ready orders yet"}</div></div>`;
  }

  function kdsCardHtml(o) {
    const sla = kdsUrgencyMeta(o);
    const ch = kdsChannelPill(o);
    const ot = o.order_type || "dine_in";
    const allowPhone = typeof canBill === "function" && canBill();
    const isBusy = typeof S !== "undefined" && S.busy && S.busy.has(o.id);
    const nextAction = o.status === "Pending"
      ? { status: "Preparing", label: "Accept & Start Preparing", cls: "act-start", kotLabel: "Print KOT" }
      : o.status === "Preparing"
        ? { status: "Ready", label: "Mark Ready", cls: "act-ready", kotLabel: "Reprint KOT" }
        : { status: "Served", label: ot === "dine_in" ? "Mark Served" : ot === "delivery" ? "Mark Dispatched" : "Mark Picked Up", cls: "act-serve", kotLabel: "Print KOT" };
    const payTxt = o.is_nc ? "Complimentary (NC)" : o.payment_status === "Credit" ? "Khata (Credit)" : o.payment_status === "Paid" ? `Paid (${o.payment_mode || "Done"})` : "Unpaid";
    const payCls = o.payment_status === "Paid" || o.is_nc ? "is-paid" : o.payment_status === "Credit" ? "is-credit" : "";
    const placedTime = typeof fmtDateTime === "function" ? fmtDateTime(o.created_at) : (typeof fmtTime === "function" ? fmtTime(o.created_at) : "");
    return `<div class="kdsTicketCard kdsTone-${sla.tone}" data-kds-card="1" data-kds-ts="${new Date(o.created_at).getTime()}" data-kds-status="${esc(o.status)}">
      <div class="kdsSlaTrack"><div class="kdsSlaFill" data-kds-bar="1" style="width:${Math.max(8, sla.pct)}%;background:${sla.color};"></div></div>
      <div class="kdsTicketBody">
        <div class="kdsCardTop">
          <div>
            <div class="kdsOrderNo">${esc(o.order_no)}</div>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">${esc(o.kot_no || "")}${placedTime ? ` &bull; ${esc(placedTime)}` : ""}</div>
          </div>
          <div class="kdsTimeRow">
            <span class="${ch.cls}">${ch.txt}</span>
            <span class="kdsElapsedPill tone-${sla.tone}" data-kds-epill="1"><span data-kds-elapsed="1">${sla.mins}m &bull; ${sla.label}</span></span>
          </div>
        </div>
        <div class="kdsCardMeta">
          <span><strong>${esc(o.customer_name || "Guest")}</strong>${allowPhone && o.customer_phone ? " &bull; " + esc(o.customer_phone) : ""}</span>
          <span class="kdsPayPill ${payCls}">${esc(payTxt)}</span>
        </div>
        ${ot === "delivery" && o.delivery_address ? `<div class="kdsAddrLine"><i class="fa-solid fa-location-dot"></i> ${esc(o.delivery_address)}</div>` : ""}
        <div class="kdsItemsBox">
          ${(o.cart || []).map((rawItem) => {
            const it = kdsParseCartItem(rawItem);
            const dim = KDS.station !== "All" && it.station !== KDS.station;
            return `<div class="kdsItemLine ${dim ? "is-dim" : ""}">
              <div class="kdsItemMain">
                <span class="kdsItemQty">${it.qty}&times;</span>
                <div class="kdsItemText">
                  <div><strong>${esc(it.title)}</strong>${it.variant ? ` <span class="v8Pill" style="padding:1px 6px;font-size:10.5px;">${esc(it.variant)}</span>` : ""}</div>
                  ${it.modifier ? `<div class="kdsItemMods">Mod: ${esc(it.modifier)}</div>` : ""}
                  ${it.addons.length ? `<div class="kdsItemAddons">+ ${esc(it.addons.join(", "))}</div>` : ""}
                </div>
              </div>
              <span class="kdsStationTag">${esc(it.station)}</span>
            </div>`;
          }).join("")}
        </div>
        ${o.notes ? `<div class="kdsSpecialNote"><i class="fa-solid fa-triangle-exclamation"></i> NOTE: ${esc(o.notes)}</div>` : ""}
        <div class="kdsCardActions">
          <button type="button" class="kdsPrimaryAct ${nextAction.cls}" data-kds-id="${esc(o.id)}" data-kds-next="${nextAction.status}" ${isBusy ? "disabled" : ""}>${isBusy ? "Updating..." : nextAction.label}</button>
          <div class="kdsSecActs">
            <button type="button" class="kdsSecBtn" data-kds-detail="${esc(o.id)}"><i class="fa-solid fa-circle-info"></i> View Details</button>
            <button type="button" class="kdsSecBtn" data-kds-kot="${esc(o.id)}"><i class="fa-solid fa-print"></i> ${nextAction.kotLabel}</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  function ensureKdsShell(el) {
    if (document.getElementById("kdsTopBar") && el._kdsBound) return;
    const today = typeof businessDateNow === "function" ? businessDateNow() : "";
    const hb = typeof histBounds === "function" ? histBounds() : { min: "2020-01-01", max: today };
    if (!KDS.histDate) KDS.histDate = today;
    el.innerHTML = `
      <div class="kdsTopBar" id="kdsTopBar">
        <div class="kdsTitleCluster">
          <h3><i class="fa-solid fa-fire-burner" style="color:var(--accent,#9a6b2f);"></i> Kitchen Display (KDS)</h3>
          <span class="kdsConnBadge is-reconnecting" id="kdsConnPill"><span class="kdsConnDot"></span><span>Connecting...</span></span>
          <div class="kdsSegTabs">
            <button type="button" class="kdsSegBtn ${KDS.view === "board" ? "active" : ""}" id="kdsTabBoard"><i class="fa-solid fa-table-columns"></i> Active Board</button>
            <button type="button" class="kdsSegBtn ${KDS.view === "history" ? "active" : ""}" id="kdsTabHist"><i class="fa-solid fa-clock-rotate-left"></i> History</button>
          </div>
        </div>
        <div class="kdsTopControls">
          <button type="button" class="kdsToolBtn" id="kdsSoundBtn" title="Toggle new order chime"></button>
          <button type="button" class="kdsToolBtn" id="kdsDelaySoundBtn" title="Toggle urgent delayed order alert sound"></button>
          <button type="button" class="kdsToolBtn" id="kdsTargetsBtn" title="Preparation SLA thresholds"></button>
          <button type="button" class="kdsToolBtn" id="kdsFsBtn" title="Toggle full-screen kitchen mode"></button>
          <button type="button" class="kdsToolBtn" id="kdsRefreshBtn"><i class="fa-solid fa-rotate"></i><span>Refresh</span></button>
        </div>
      </div>
      <div class="kdsOverviewGrid" id="kdsOverviewGrid"></div>
      <div id="kdsBoardSection" style="display:flex;flex-direction:column;gap:12px;flex:1;min-height:0;">
        <div class="kdsFilterBar">
          <div class="kdsFilterGroup">
            <input type="search" id="kdsSearch" class="kdsSearchIn" value="${esc(KDS.query)}" placeholder="Search order #, table, guest, item..." maxlength="60">
            <div class="kdsFilterGroup" id="kdsChannelChips">
              <button type="button" class="kdsChip ${KDS.channel === "" ? "active" : ""}" data-kds-ch="">All</button>
              <button type="button" class="kdsChip ${KDS.channel === "dine_in" ? "active" : ""}" data-kds-ch="dine_in">Dine-In</button>
              <button type="button" class="kdsChip ${KDS.channel === "takeaway" ? "active" : ""}" data-kds-ch="takeaway">Takeaway</button>
              <button type="button" class="kdsChip ${KDS.channel === "delivery" ? "active" : ""}" data-kds-ch="delivery">Delivery</button>
            </div>
            <div class="kdsFilterGroup" id="kdsStageChips">
              <button type="button" class="kdsChip ${KDS.stage === "" ? "active" : ""}" data-kds-st="">All Stages</button>
              <button type="button" class="kdsChip ${KDS.stage === "Pending" ? "active" : ""}" data-kds-st="Pending">New</button>
              <button type="button" class="kdsChip ${KDS.stage === "Preparing" ? "active" : ""}" data-kds-st="Preparing">Preparing</button>
              <button type="button" class="kdsChip ${KDS.stage === "Ready" ? "active" : ""}" data-kds-st="Ready">Ready</button>
              <button type="button" class="kdsChip tone-delay ${KDS.stage === "Delayed" ? "active" : ""}" data-kds-st="Delayed">Delayed</button>
            </div>
          </div>
          <div class="kdsFilterGroup">
            <div class="kdsFilterGroup" id="kdsStationBar"></div>
            <button type="button" class="kdsChip" id="kdsClearFilters" title="Reset search &amp; filters">Reset</button>
          </div>
        </div>
        <div class="kdsColumns3" id="kdsColumns3"></div>
      </div>
      <div class="kdsHistWrap" id="kdsHistSection" style="display:none;">
        <div class="kdsFilterBar">
          <div class="kdsFilterGroup">
            <input type="date" id="kdsHistDate" class="field" style="width:auto;margin:0;padding:6px 10px;" min="${esc(hb.min)}" max="${esc(hb.max)}" value="${esc(KDS.histDate)}">
            <input type="search" id="kdsHistSearch" class="kdsSearchIn" value="${esc(KDS.histQuery)}" placeholder="Search completed/cancelled orders..." maxlength="60">
            <select id="kdsHistStatus" class="field" style="width:auto;margin:0;padding:7px 10px;">
              <option value="">All Completed &amp; Cancelled</option>
              <option value="Completed">Completed Only</option>
              <option value="Cancelled">Cancelled Only</option>
              <option value="Served">Served (On Floor)</option>
            </select>
            <select id="kdsHistChannel" class="field" style="width:auto;margin:0;padding:7px 10px;">
              <option value="">All Channels</option>
              <option value="dine_in">Dine-In</option>
              <option value="takeaway">Takeaway / Pickup</option>
              <option value="delivery">Delivery</option>
            </select>
          </div>
          <button type="button" class="kdsChip" id="kdsHistReset">Reset</button>
        </div>
        <div class="kdsHistTableWrap" id="kdsHistTableWrap"></div>
        <div class="kdsPager" id="kdsHistPager"></div>
      </div>`;

    if (!el._kdsBound) {
      el._kdsBound = true;
      el.addEventListener("input", (ev) => {
        if (ev.target.id === "kdsSearch") {
          KDS.query = ev.target.value;
          KDS.lastBoardSig = "";
          renderKdsBoardOnly();
        } else if (ev.target.id === "kdsHistSearch") {
          KDS.histQuery = ev.target.value;
          KDS.histPage = 1;
          KDS.lastHistSig = "";
          renderKdsHistoryOnly();
        }
      });
      el.addEventListener("change", async (ev) => {
        if (ev.target.id === "kdsHistStatus") {
          KDS.histStatus = ev.target.value;
          KDS.histPage = 1;
          KDS.lastHistSig = "";
          renderKdsHistoryOnly();
        } else if (ev.target.id === "kdsHistChannel") {
          KDS.histChannel = ev.target.value;
          KDS.histPage = 1;
          KDS.lastHistSig = "";
          renderKdsHistoryOnly();
        } else if (ev.target.id === "kdsHistDate") {
          const picked = ev.target.value;
          const todayD = typeof businessDateNow === "function" ? businessDateNow() : "";
          KDS.histDate = picked || todayD;
          KDS.histPage = 1;
          KDS.lastHistSig = "";
          if (!KDS.histDate || KDS.histDate === todayD) {
            KDS.histOrders = null;
            renderKdsHistoryOnly();
          } else {
            try {
              const rows = await rpc("orders_by_date", { p_restaurant: R.id, p_date: KDS.histDate });
              KDS.histOrders = Array.isArray(rows) ? rows : [];
              renderKdsHistoryOnly();
            } catch (e) { showToast((e && e.message) || "Could not load date history.", "error"); }
          }
        }
      });
      el.addEventListener("click", async (ev) => {
        if (typeof unlockAudio === "function") unlockAudio();
        const t = ev.target;
        if (t.closest("#kdsTabBoard")) { KDS.view = "board"; KDS.lastBoardSig = ""; renderKdsPage({ useCache: true, force: true }); return; }
        if (t.closest("#kdsTabHist")) { KDS.view = "history"; KDS.lastHistSig = ""; renderKdsPage({ useCache: true, force: true }); return; }
        if (t.closest("#kdsSoundBtn")) {
          if (typeof S !== "undefined") {
            S.sound = !S.sound;
            localStorage.setItem("dgc:sound", S.sound ? "on" : "off");
            if (typeof updateSoundBtn === "function") updateSoundBtn();
            if (S.sound && typeof playChime === "function") playChime();
            syncKdsAudioUi();
          }
          return;
        }
        if (t.closest("#kdsDelaySoundBtn")) {
          KDS.delaySound = !KDS.delaySound;
          localStorage.setItem("dgc:kds_delay_sound", KDS.delaySound ? "on" : "off");
          if (KDS.delaySound && typeof S !== "undefined" && !S.sound) {
            S.sound = true;
            localStorage.setItem("dgc:sound", "on");
            if (typeof updateSoundBtn === "function") updateSoundBtn();
          }
          if (KDS.delaySound && typeof S !== "undefined" && S.sound && typeof playDelayChime === "function") playDelayChime();
          syncKdsAudioUi();
          return;
        }
        if (t.closest("#kdsFsBtn")) { setKdsFullscreen(!KDS.fullscreen); return; }
        if (t.closest("#kdsRefreshBtn")) {
          KDS.lastBoardSig = ""; KDS.lastHistSig = "";
          try {
            if (KDS.view === "history" && KDS.histDate && KDS.histDate !== (typeof businessDateNow === "function" ? businessDateNow() : "")) {
              KDS.histOrders = (await rpc("orders_by_date", { p_restaurant: R.id, p_date: KDS.histDate })) || [];
              renderKdsHistoryOnly();
            } else {
              await renderKdsPage({ force: true });
            }
          } catch (e) { showToast((e && e.message) || "Refresh failed.", "error"); }
          return;
        }
        if (t.closest("#kdsTargetsBtn")) { await openKdsTargetsDialog(); return; }
        if (t.closest("#kdsClearFilters")) {
          KDS.station = "All"; KDS.channel = ""; KDS.stage = ""; KDS.query = "";
          const si = document.getElementById("kdsSearch"); if (si) si.value = "";
          KDS.lastBoardSig = "";
          renderKdsPage({ useCache: true, force: true });
          return;
        }
        if (t.closest("#kdsHistReset")) {
          KDS.histQuery = ""; KDS.histStatus = ""; KDS.histChannel = ""; KDS.histPage = 1;
          KDS.histDate = typeof businessDateNow === "function" ? businessDateNow() : "";
          KDS.histOrders = null;
          const hs = document.getElementById("kdsHistSearch"), hst = document.getElementById("kdsHistStatus"), hch = document.getElementById("kdsHistChannel"), hd = document.getElementById("kdsHistDate");
          if (hs) hs.value = ""; if (hst) hst.value = ""; if (hch) hch.value = ""; if (hd) hd.value = KDS.histDate;
          KDS.lastHistSig = "";
          renderKdsHistoryOnly();
          return;
        }

        const chBtn = t.closest("[data-kds-ch]");
        if (chBtn) { KDS.channel = chBtn.dataset.kdsCh || ""; KDS.lastBoardSig = ""; renderKdsPage({ useCache: true, force: true }); return; }
        const stBtn = t.closest("[data-kds-st]");
        if (stBtn) { KDS.stage = stBtn.dataset.kdsSt || ""; KDS.lastBoardSig = ""; renderKdsPage({ useCache: true, force: true }); return; }
        const stnBtn = t.closest("[data-kds-station]");
        if (stnBtn) { KDS.station = stnBtn.dataset.kdsStation || "All"; KDS.lastBoardSig = ""; renderKdsPage({ useCache: true, force: true }); return; }

        const pageBtn = t.closest("[data-kds-hpage]");
        if (pageBtn) { KDS.histPage = Math.max(1, Number(pageBtn.dataset.kdsHpage || 1)); KDS.lastHistSig = ""; renderKdsHistoryOnly(); return; }

        const kotBtn = t.closest("[data-kds-kot]");
        if (kotBtn) {
          const list = KDS.view === "history" && Array.isArray(KDS.histOrders) ? KDS.histOrders : ((typeof S !== "undefined" && Array.isArray(S.orders)) ? S.orders : []);
          const o = list.find((x) => x.id === kotBtn.dataset.kdsKot) || (typeof findOrder === "function" ? findOrder(kotBtn.dataset.kdsKot) : null);
          if (o && typeof printHtml === "function" && typeof kotHtml === "function") printHtml(kotHtml(o));
          return;
        }
        const billBtn = t.closest("[data-kds-bill]");
        if (billBtn && typeof canBill === "function" && canBill()) {
          const list = Array.isArray(KDS.histOrders) ? KDS.histOrders : ((typeof S !== "undefined" && Array.isArray(S.orders)) ? S.orders : []);
          const o = list.find((x) => x.id === billBtn.dataset.kdsBill) || (typeof findOrder === "function" ? findOrder(billBtn.dataset.kdsBill) : null);
          if (o) {
            try {
              const rep = await rpc("v8_record_bill_reprint", { p_restaurant: R.id, p_order_id: o.id });
              if (rep && rep.bill_reprints != null) o.bill_reprints = rep.bill_reprints;
            } catch (_) {}
            printV8GstBill(typeof consolidatedTableBill === "function" ? consolidatedTableBill(o) : o);
          }
          return;
        }
        const detBtn = t.closest("[data-kds-detail]");
        if (detBtn) { await openKdsDetailDialog(detBtn.dataset.kdsDetail); return; }

        const actBtn = t.closest("[data-kds-id]");
        if (actBtn) {
          const id = actBtn.dataset.kdsId;
          const next = actBtn.dataset.kdsNext;
          if (!id || !next || (typeof S !== "undefined" && S.busy && S.busy.has(id))) return;
          if (typeof S !== "undefined" && S.busy) S.busy.add(id);
          actBtn.disabled = true;
          actBtn.textContent = "Updating...";
          try {
            await rpc("set_order_status", { p_order: id, p_status: next, p_reason: null });
            showToast(`Order moved to ${next}!`, "success");
            if (typeof refreshLive === "function") await refreshLive();
          } catch (e) {
            showToast((e && e.message) || "Could not update order status.", "error");
            if (typeof refreshLive === "function") await refreshLive();
          } finally {
            if (typeof S !== "undefined" && S.busy) S.busy.delete(id);
            renderKdsPage({ useCache: typeof S !== "undefined" && Array.isArray(S.orders), force: true });
          }
        }
      });
    }
  }

  async function openKdsTargetsDialog() {
    const th = kdsThresholds();
    const admin = typeof isAdmin === "function" && isAdmin();
    let att = th.att, del = th.del;
    const choice = await Dialog.open({
      title: "Kitchen Preparation Targets (SLA)",
      body: `<p class="dlgText">Configure kitchen urgency thresholds across the active KDS board.</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div><label class="dlgLabel">Attention Warning (minutes)</label><input id="kdsInAtt" class="dlgInput" type="number" min="1" max="120" value="${th.att}" ${admin ? "" : "disabled"}></div>
          <div><label class="dlgLabel">Delayed Target (minutes)</label><input id="kdsInDel" class="dlgInput" type="number" min="2" max="180" value="${th.del}" ${admin ? "" : "disabled"}></div>
        </div>
        ${!admin ? `<p class="dlgText small" style="margin-top:8px;">Only Restaurant Admin can modify store-wide SLA thresholds.</p>` : ""}`,
      buttons: admin ? [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save Targets", kind: "primaryButton" }] : [{ id: "close", label: "Close", kind: "primaryButton" }],
      onClick(bid) {
        if (bid !== "save") return;
        att = Math.floor(num(document.getElementById("kdsInAtt").value, 0));
        del = Math.floor(num(document.getElementById("kdsInDel").value, 0));
        if (att < 1 || att > 120) return { error: "Attention threshold must be 1 to 120 minutes." };
        if (del <= att || del > 180) return { error: "Delayed target must be greater than Attention threshold (up to 180 min)." };
      }
    });
    if (choice !== "save" || !admin) return;
    try {
      const res = await rpc("v8_save_settings", { p_restaurant: R.id, p_data: { kds_attention_mins: att, kds_delay_mins: del } });
      if (res && res.ok === false) { showToast(res.message || "Failed to save targets.", "error"); return; }
      try { localStorage.setItem(kdsLocalTargetKey(), JSON.stringify({ att, del })); } catch (_) {}
      V8_META.kds_attention_mins = att;
      V8_META.kds_delay_mins = del;
      await loadV8Meta(true);
      KDS.lastBoardSig = "";
      showToast(`SLA targets saved: Attention ${att}m / Delayed ${del}m`, "success");
      renderKdsPage({ useCache: true, force: true });
    } catch (e) { showToast((e && e.message) || "Could not save targets.", "error"); }
  }

  async function openKdsDetailDialog(orderId) {
    const histPool = Array.isArray(KDS.histOrders) ? KDS.histOrders : [];
    const livePool = typeof S !== "undefined" && Array.isArray(S.orders) ? S.orders : [];
    const o = livePool.find((x) => x.id === orderId) || histPool.find((x) => x.id === orderId);
    if (!o) return;
    const ch = kdsChannelPill(o);
    const allowPhone = typeof canBill === "function" && canBill();
    const canCancel = allowPhone && o.payment_status === "Unpaid" && ["Pending", "Preparing", "Ready"].includes(o.status);
    const btns = [{ id: "kot", label: "Print KOT", kind: "secondaryButton" }];
    if (allowPhone) btns.push({ id: "bill", label: "Print Bill", kind: "secondaryButton" });
    if (canCancel) btns.push({ id: "cancel_order", label: "Cancel Order", kind: "dangerButton" });
    btns.push({ id: "close", label: "Close", kind: "primaryButton" });

    const choice = await Dialog.open({
      title: `Order ${o.order_no} (${o.status})`, wide: true,
      body: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:10px;font-size:13px;">
        <div><b>KOT:</b> ${esc(o.kot_no || "-")}</div>
        <div><b>Channel:</b> <span class="${ch.cls}">${ch.txt}</span></div>
        <div><b>Guest:</b> ${esc(o.customer_name || "Guest")}</div>
        ${allowPhone && o.customer_phone ? `<div><b>Phone:</b> ${esc(o.customer_phone)}</div>` : ""}
        <div><b>Placed:</b> ${esc(fmtDateTime(o.created_at))}</div>
        ${o.preparing_at ? `<div><b>Preparing Since:</b> ${esc(fmtDateTime(o.preparing_at))}</div>` : ""}
        ${o.ready_at ? `<div><b>Ready At:</b> ${esc(fmtDateTime(o.ready_at))}</div>` : ""}
        ${o.served_at ? `<div><b>Served At:</b> ${esc(fmtDateTime(o.served_at))}</div>` : ""}
        ${o.completed_at ? `<div><b>Completed At:</b> ${esc(fmtDateTime(o.completed_at))}</div>` : ""}
        <div><b>Payment:</b> ${esc(o.is_nc ? "NC" : o.payment_status)}${o.payment_mode ? ` (${esc(o.payment_mode)})` : ""}</div>
      </div>
      ${o.delivery_address ? `<div class="kdsAddrLine" style="margin-bottom:8px;"><b>Delivery Address:</b> ${esc(o.delivery_address)}</div>` : ""}
      ${o.notes ? `<div class="kdsSpecialNote" style="margin-bottom:10px;">SPECIAL INSTRUCTIONS: ${esc(o.notes)}</div>` : ""}
      ${o.cancel_reason ? `<div class="notesBox" style="border-color:#ef4444;margin-bottom:10px;"><b>Cancel Reason:</b> ${esc(o.cancel_reason)}</div>` : ""}
      <div class="kdsItemsBox">
        ${(o.cart || []).map((rawItem) => {
          const it = kdsParseCartItem(rawItem);
          return `<div class="kdsItemLine"><div class="kdsItemMain"><span class="kdsItemQty">${it.qty}&times;</span><div class="kdsItemText"><div><strong>${esc(it.title)}</strong>${it.variant ? ` (${esc(it.variant)})` : ""}</div>${it.modifier ? `<div class="kdsItemMods">Mod: ${esc(it.modifier)}</div>` : ""}${it.addons.length ? `<div class="kdsItemAddons">+ ${esc(it.addons.join(", "))}</div>` : ""}</div></div><span class="kdsStationTag">${esc(it.station)}</span></div>`;
        }).join("")}
      </div>
      <div style="font-size:12px;color:#94a3b8;margin-top:8px;">Payment collection &amp; bill settlement remain separated on the Counter Orders &amp; Billing Desk.</div>`,
      buttons: btns
    });
    if (choice === "kot" && typeof printHtml === "function" && typeof kotHtml === "function") printHtml(kotHtml(o));
    else if (choice === "bill" && allowPhone) {
      try {
        const rep = await rpc("v8_record_bill_reprint", { p_restaurant: R.id, p_order_id: o.id });
        if (rep && rep.bill_reprints != null) o.bill_reprints = rep.bill_reprints;
      } catch (_) {}
      printV8GstBill(typeof consolidatedTableBill === "function" ? consolidatedTableBill(o) : o);
    } else if (choice === "cancel_order" && canCancel && typeof setStatus === "function") {
      await setStatus(o.id, "Cancelled");
      KDS.histOrders = null;
      renderKdsPage({ useCache: true, force: true });
    }
  }

  function renderKdsBoardOnly() {
    const orders = (typeof S !== "undefined" && Array.isArray(S.orders)) ? S.orders : [];
    const active = orders.filter((o) => ["Pending", "Preparing", "Ready"].includes(o.status));
    const th = kdsThresholds();
    const allowPhone = typeof canBill === "function" && canBill();
    const stCounts = { All: active.length };
    active.forEach((o) => {
      const seen = new Set();
      (o.cart || []).forEach((i) => {
        const st = String(i.kot_station || "Kitchen").trim() || "Kitchen";
        if (!seen.has(st)) { seen.add(st); stCounts[st] = (stCounts[st] || 0) + 1; }
      });
    });
    const stations = Object.keys(stCounts);
    if (!stations.includes(KDS.station)) KDS.station = "All";

    const stnBar = document.getElementById("kdsStationBar");
    if (stnBar) stnBar.innerHTML = stations.map((st) => `<button type="button" class="kdsChip ${KDS.station === st ? "active" : ""}" data-kds-station="${esc(st)}">${esc(st)} (${stCounts[st] || 0})</button>`).join("");
    document.querySelectorAll("[data-kds-ch]").forEach((b) => b.classList.toggle("active", (b.dataset.kdsCh || "") === KDS.channel));
    document.querySelectorAll("[data-kds-st]").forEach((b) => b.classList.toggle("active", (b.dataset.kdsSt || "") === KDS.stage));

    const q = KDS.query.trim().toLowerCase();
    const filtered = active.filter((o) => {
      if (!kdsMatchChannel(o, KDS.channel)) return false;
      if (KDS.station !== "All" && !(o.cart || []).some((i) => (String(i.kot_station || "Kitchen").trim() || "Kitchen") === KDS.station)) return false;
      if (KDS.stage) {
        if (KDS.stage === "Delayed") {
          const mins = Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000));
          if (o.status === "Ready" || mins < th.del) return false;
        } else if (o.status !== KDS.stage) return false;
      }
      if (!q) return true;
      const fields = [o.order_no, o.kot_no, o.customer_name, o.table_number, o.order_type, allowPhone ? o.customer_phone : ""];
      (o.cart || []).forEach((i) => fields.push(i.name, i.modifier));
      return fields.join(" ").toLowerCase().includes(q);
    });

    const cols = { Pending: [], Preparing: [], Ready: [] };
    filtered.forEach((o) => { if (cols[o.status]) cols[o.status].push(o); });
    const byCreated = (a, b) => new Date(a.created_at) - new Date(b.created_at);
    cols.Pending.sort(byCreated);
    cols.Preparing.sort(byCreated);
    cols.Ready.sort(byCreated);

    const wrap = document.getElementById("kdsColumns3");
    if (!wrap) return;
    const colDefs = [
      { key: "Pending", title: "NEW / PENDING", cls: "col-pending" },
      { key: "Preparing", title: "PREPARING", cls: "col-preparing" },
      { key: "Ready", title: "READY", cls: "col-ready" }
    ];
    wrap.innerHTML = colDefs.map((c) => `
      <div class="kdsColPanel">
        <div class="kdsColHead ${c.cls}"><span>${c.title}</span><span class="kdsColCount">${cols[c.key].length}</span></div>
        <div class="kdsColBody">${cols[c.key].map(kdsCardHtml).join("") || `<div class="kdsEmptyCol">No orders in ${c.title}</div>`}</div>
      </div>`).join("");
  }

  function renderKdsHistoryOnly() {
    const today = typeof businessDateNow === "function" ? businessDateNow() : "";
    const base = (!KDS.histDate || KDS.histDate === today || !Array.isArray(KDS.histOrders))
      ? ((typeof S !== "undefined" && Array.isArray(S.orders)) ? S.orders : [])
      : KDS.histOrders;
    const q = KDS.histQuery.trim().toLowerCase();
    const allowBill = typeof canBill === "function" && canBill();
    const histRows = base.filter((o) => {
      if (KDS.histStatus ? o.status !== KDS.histStatus : (o.status !== "Completed" && o.status !== "Cancelled")) return false;
      if (!kdsMatchChannel(o, KDS.histChannel)) return false;
      if (!q) return true;
      const hay = [o.order_no, o.kot_no, o.customer_name, o.table_number, allowBill ? o.customer_phone : ""]
        .concat((o.cart || []).map((i) => i.name)).join(" ").toLowerCase();
      return hay.includes(q);
    }).sort((a, b) => new Date(b.completed_at || b.updated_at || b.created_at) - new Date(a.completed_at || a.updated_at || a.created_at));

    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(histRows.length / perPage));
    if (KDS.histPage > totalPages) KDS.histPage = totalPages;
    const slice = histRows.slice((KDS.histPage - 1) * perPage, KDS.histPage * perPage);

    const box = document.getElementById("kdsHistTableWrap");
    if (box) {
      box.innerHTML = slice.length ? `<table class="dataTable wide">
        <thead><tr><th>Order</th><th>Channel</th><th>Items</th><th>Placed</th><th>Finished</th><th>Status</th><th>Payment</th><th class="r">Total</th><th class="r">Actions</th></tr></thead>
        <tbody>${slice.map((o) => {
          const ch = kdsChannelPill(o);
          const doneTs = o.completed_at || o.served_at || o.updated_at;
          const itemsSummary = (o.cart || []).slice(0, 3).map((i) => `${num(i.qty, 1)}x ${esc(i.name)}`).join(", ") + ((o.cart || []).length > 3 ? ` +${o.cart.length - 3}` : "");
          return `<tr>
            <td><strong>${esc(o.order_no)}</strong><div class="muted small">${esc(o.customer_name || "Guest")}</div></td>
            <td><span class="${ch.cls}">${ch.txt}</span></td>
            <td style="max-width:260px;font-size:12.5px;">${itemsSummary}</td>
            <td>${esc(fmtDateTime(o.created_at))}</td>
            <td>${doneTs ? esc(fmtDateTime(doneTs)) : "-"}</td>
            <td><span class="statusBadge status${esc(o.status)}">${esc(o.status)}</span>${o.cancel_reason ? `<div class="muted small">${esc(o.cancel_reason)}</div>` : ""}</td>
            <td>${o.is_nc ? "NC" : o.payment_status === "Paid" ? esc(o.payment_mode || "Paid") : esc(o.payment_status)}</td>
            <td class="r">${esc(money(o.total))}</td>
            <td class="r" style="white-space:nowrap;">
              <button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11.5px;" data-kds-detail="${esc(o.id)}">Details</button>
              <button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11.5px;" data-kds-kot="${esc(o.id)}">KOT</button>
              ${allowBill ? `<button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11.5px;" data-kds-bill="${esc(o.id)}">Bill</button>` : ""}
            </td>
          </tr>`;
        }).join("")}</tbody></table>` : `<p class="muted center" style="padding:24px;">No completed or cancelled orders match your filters for ${esc(KDS.histDate || today)}.</p>`;
    }
    const pager = document.getElementById("kdsHistPager");
    if (pager) {
      pager.innerHTML = `<span>Showing ${histRows.length ? ((KDS.histPage - 1) * perPage + 1) : 0}-${Math.min(histRows.length, KDS.histPage * perPage)} of ${histRows.length} orders</span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="secondaryButton" style="padding:4px 10px;font-size:12px;" data-kds-hpage="${KDS.histPage - 1}" ${KDS.histPage <= 1 ? "disabled" : ""}>Prev</button>
          <span>Page ${KDS.histPage} / ${totalPages}</span>
          <button type="button" class="secondaryButton" style="padding:4px 10px;font-size:12px;" data-kds-hpage="${KDS.histPage + 1}" ${KDS.histPage >= totalPages ? "disabled" : ""}>Next</button>
        </div>`;
    }
  }

  async function renderKdsPage(opts) {
    const el = document.getElementById("v8kds");
    if (!el) return;
    opts = opts || {};
    await loadV8Meta(false);
    const useCache = Boolean(opts.useCache && typeof S !== "undefined" && Array.isArray(S.orders));
    const orders = (useCache ? S.orders : (await rpc("staff_orders", { p_restaurant: R.id }))) || [];
    if (!useCache && typeof S !== "undefined") S.orders = orders;

    ensureKdsShell(el);
    syncKdsConnection();
    syncKdsAudioUi();
    const fsBtn = document.getElementById("kdsFsBtn");
    if (fsBtn) {
      fsBtn.className = `kdsToolBtn ${KDS.fullscreen ? "is-warn" : ""}`;
      fsBtn.innerHTML = KDS.fullscreen
        ? `<i class="fa-solid fa-compress"></i><span>Exit Full Screen</span>`
        : `<i class="fa-solid fa-expand"></i><span>Full Screen</span>`;
    }
    const th = kdsThresholds();
    const tBtn = document.getElementById("kdsTargetsBtn");
    if (tBtn) tBtn.innerHTML = `<i class="fa-solid fa-sliders"></i><span>SLA ${th.att}m/${th.del}m</span>`;

    const tabB = document.getElementById("kdsTabBoard"), tabH = document.getElementById("kdsTabHist");
    const secB = document.getElementById("kdsBoardSection"), secH = document.getElementById("kdsHistSection");
    if (tabB) tabB.classList.toggle("active", KDS.view === "board");
    if (tabH) tabH.classList.toggle("active", KDS.view === "history");
    if (secB) secB.style.display = KDS.view === "board" ? "flex" : "none";
    if (secH) secH.style.display = KDS.view === "history" ? "flex" : "none";

    const ov = document.getElementById("kdsOverviewGrid");
    if (ov) ov.innerHTML = renderKdsOverviewHtml(orders);

    const dataSig = orders.map((o) => `${o.id}:${o.status}:${o.payment_status}:${o.updated_at}:${(o.cart || []).length}:${o.notes || ""}`).join("|");
    if (KDS.view === "board") {
      const boardSig = `${dataSig}#${KDS.station}#${KDS.channel}#${KDS.stage}#${KDS.query}#${th.att}/${th.del}`;
      if (opts.force || boardSig !== KDS.lastBoardSig) {
        KDS.lastBoardSig = boardSig;
        renderKdsBoardOnly();
      }
    } else {
      const histSig = `${dataSig}#${KDS.histDate}#${KDS.histStatus}#${KDS.histChannel}#${KDS.histQuery}#${KDS.histPage}`;
      if (opts.force || histSig !== KDS.lastHistSig) {
        KDS.lastHistSig = histSig;
        renderKdsHistoryOnly();
      }
    }
    kdsEvalDelayAlerts(orders);
    if (!KDS.tickT) KDS.tickT = setInterval(syncKdsClocks, 15000);
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && KDS.fullscreen) setKdsFullscreen(false);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && KDS.fullscreen && (typeof Dialog === "undefined" || !Dialog.isOpen || !Dialog.isOpen())) {
      setKdsFullscreen(false);
    }
  });
  window.addEventListener("pagehide", () => {
    if (KDS.tickT) { clearInterval(KDS.tickT); KDS.tickT = null; }
  });

  // --- GST, SHIFT CASH REGISTER, SETTLEMENT & GSTR-1 CA PAGE ---
  let DESK_CHANNEL = "";
  const DENOMS = [500, 200, 100, 50, 20, 10, 5, 2, 1];

  function printShiftSlip(sh, kind) {
    if (!sh || typeof printHtml !== "function" || typeof docHtml !== "function") return;
    const isX = kind === "X";
    const isH = kind === "HANDOVER";
    const title = isX ? "SHIFT X-REPORT (MID-SHIFT)" : isH ? "SHIFT HANDOVER SLIP" : "SHIFT Z-REPORT";
    const html = `<div style="font-family:monospace;font-size:12px;max-width:74mm;margin:0 auto;color:#000;">
      <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
        <div style="font-size:15px;font-weight:900;">${esc(R.name)}</div>
        <div style="font-size:12px;font-weight:900;">${title}</div>
      </div>
      <div><strong>Opened:</strong> ${esc(fmtDateTime(sh.opened_at))} (${esc(sh.opened_by_name || "")})</div>
      ${sh.closed_at ? `<div><strong>Closed:</strong> ${esc(fmtDateTime(sh.closed_at))} (${esc(sh.closed_by_name || "")})</div>` : ""}
      ${sh.handover_to_name ? `<div><strong>Handover To:</strong> ${esc(sh.handover_to_name)}</div>` : ""}
      ${sh.verified_by_name ? `<div><strong>Verified By:</strong> ${esc(sh.verified_by_name)}</div>` : ""}
      <div style="border-top:1px dashed #000;margin:6px 0;"></div>
      <div style="display:flex;justify-content:space-between;"><span>Opening Float</span><span>${esc(money(sh.opening_cash))}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>Cash Sales</span><span>${esc(money(sh.cash_sales))}</span></div>
      ${num(sh.khata_cash_sales) > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Khata Cash Collected</span><span>${esc(money(sh.khata_cash_sales))}</span></div>` : ""}
      <div style="display:flex;justify-content:space-between;"><span>Cash Added</span><span>${esc(money(sh.cash_in))}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>Cash Payouts</span><span>-${esc(money(sh.cash_out))}</span></div>
      ${num(sh.cash_drop) > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Safe Drop</span><span>-${esc(money(sh.cash_drop))}</span></div>` : ""}
      <div style="display:flex;justify-content:space-between;font-weight:900;border-top:1px dashed #000;margin-top:4px;padding-top:4px;"><span>Expected Cash</span><span>${esc(money(sh.expected_cash))}</span></div>
      ${!isX ? `<div style="display:flex;justify-content:space-between;font-weight:900;"><span>Actual Counted</span><span>${esc(money(sh.actual_cash))}</span></div>
        <div style="display:flex;justify-content:space-between;font-weight:900;"><span>Variance</span><span>${esc(money(sh.variance))}</span></div>` : ""}
      ${isH ? `<div style="display:flex;justify-content:space-between;font-weight:900;"><span>Float Left in Drawer</span><span>${esc(money(sh.carry_forward_cash))}</span></div>` : ""}
      <div style="border-top:1px dashed #000;margin:6px 0;"></div>
      <div style="display:flex;justify-content:space-between;"><span>UPI Sales</span><span>${esc(money(sh.upi_sales))}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>Card Sales</span><span>${esc(money(sh.card_sales))}</span></div>
      ${sh.closing_notes || sh.notes ? `<div style="margin-top:6px;"><strong>Notes:</strong> ${esc(sh.closing_notes || sh.notes)}</div>` : ""}
    </div>`;
    printHtml(docHtml(title, "@page{margin:4mm}body{margin:0;color:#000}", html));
  }

  function denomGridHtml(prefix, initMap) {
    initMap = initMap || {};
    return `<div class="v8DenomGrid">${DENOMS.map((d) => `
      <label class="v8DenomCell">
        <span>&#8377;${d}</span>
        <input type="number" min="0" step="1" class="dlgInput" data-denom="${d}" id="${prefix}_${d}" value="${num(initMap[String(d)], 0) || ""}" placeholder="0">
      </label>`).join("")}
      <label class="v8DenomCell">
        <span>Coins &#8377;</span>
        <input type="number" min="0" step="1" class="dlgInput" data-denom="coins" id="${prefix}_coins" value="${num(initMap.coins, 0) || ""}" placeholder="0">
      </label>
    </div>`;
  }
  function bindDenomCalculator(container, targetInput, onCalc) {
    if (!container) return () => ({});
    if (container._dgcDenomHandler) container.removeEventListener("input", container._dgcDenomHandler);
    const recalc = (ev) => {
      if (ev && ev.target && !ev.target.closest("[data-denom]")) return;
      let sum = 0;
      const map = {};
      container.querySelectorAll("[data-denom]").forEach((inp) => {
        const k = inp.dataset.denom;
        const v = Math.max(0, Math.floor(num(inp.value, 0)));
        map[k] = v;
        sum += k === "coins" ? v : Number(k) * v;
      });
      if (targetInput) targetInput.value = sum.toFixed(2);
      if (typeof onCalc === "function") onCalc(sum, map);
    };
    container._dgcDenomHandler = recalc;
    container.addEventListener("input", recalc);
    return () => {
      const map = {};
      container.querySelectorAll("[data-denom]").forEach((inp) => { map[inp.dataset.denom] = Math.max(0, Math.floor(num(inp.value, 0))); });
      return map;
    };
  }

  let gstSeq = 0;
  async function renderGstPage(opts) {
    const el = document.getElementById("v8gst");
    if (!el || (typeof canBill === "function" && !canBill())) return;
    opts = opts || {};
    const seq = ++gstSeq;
    await loadV8Meta(false);
    if (seq !== gstSeq) return;
    const admin = typeof isAdmin !== "function" || isAdmin();
    const today = businessDateNow();
    const firstDay = today.slice(0, 8) + "01";
    const useOrderCache = Boolean(opts.useCache && typeof S !== "undefined" && Array.isArray(S.orders));
    const useKhataCache = Boolean(opts.liveTick && GST_KHATAS_RID === R.id && GST_KHATAS_TS && (Date.now() - GST_KHATAS_TS) < 60000);
    const [ordersRes, shiftRes, khataRes] = await Promise.all([
      useOrderCache ? Promise.resolve(S.orders) : rpc("staff_orders", { p_restaurant: R.id }).then((r) => { if (typeof S !== "undefined") S.orders = r || []; return r; }).catch(() => []),
      rpc("v8_shift_status", { p_restaurant: R.id }).catch(() => ({ ok: false })),
      useKhataCache ? Promise.resolve({ ok: true, accounts: GST_KHATAS }) : rpc("v8_khata", { p_restaurant: R.id, p_action: "list" }).then((k) => { GST_KHATAS = (k && k.accounts) || []; GST_KHATAS_TS = Date.now(); GST_KHATAS_RID = R.id; return k; }).catch(() => ({ ok: false, accounts: [] }))
    ]);
    if (seq !== gstSeq) return;
    const unpaidAll = (ordersRes || []).filter((o) => o.payment_status === "Unpaid" && o.status !== "Cancelled");
    const unpaid = DESK_CHANNEL ? unpaidAll.filter((o) => (o.order_type || "dine_in") === DESK_CHANNEL) : unpaidAll;
    const sh = shiftRes && shiftRes.open_shift ? shiftRes.open_shift : null;
    const pendingHo = shiftRes && shiftRes.pending_handover ? shiftRes.pending_handover : null;
    const movs = (shiftRes && shiftRes.movements) || [];
    const hist = (shiftRes && shiftRes.history) || [];
    const khatas = (khataRes && khataRes.accounts) || [];
    const isPro = hasPro();
    const proPill = proPillHtml();

    el.innerHTML = `
      <div style="${cardStyle()}">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <h3 style="margin:0;"><i class="fa-solid fa-vault"></i> Shift Cash Register, Safe Drops &amp; Handover${proPill}</h3>
          ${pendingHo
            ? `<span class="roleBadge" style="background:#fef3c7;color:#92400e;border-color:#fcd34d;">HANDOVER PENDING &bull; Outgoing: ${esc(pendingHo.closed_by_name || pendingHo.opened_by_name)}</span>`
            : sh
              ? `<span class="roleBadge" style="background:#dcfce7;color:#166534;border-color:#bbf7d0;">OPEN &bull; ${esc(sh.opened_by_name || "staff")} &bull; Since ${esc(fmtTime(sh.opened_at))}</span>`
              : `<span class="roleBadge" style="background:#f1f5f9;color:#475569;border-color:#cbd5e1;">SHIFT CLOSED</span>`}
        </div>
        ${(!isPro && !sh && !pendingHo) ? proGateCardHtml("Shift Cash Register, Safe Drops & Takeover Audit", "Prevent register cash leakage with note denominations, petty cash payouts, safe drops, and verified cashier shift handovers.") : ""}
        ${pendingHo ? `
          <div class="v8HandoverCard">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:12px;">
              <div><div class="v8StatLbl">Outgoing Cashier</div><strong>${esc(pendingHo.closed_by_name || pendingHo.opened_by_name)}</strong></div>
              <div><div class="v8StatLbl">Handover To</div><strong>${esc(pendingHo.handover_to_name || "Incoming Staff")}</strong></div>
              <div><div class="v8StatLbl">Counted Cash</div><strong>${money(pendingHo.actual_cash)}</strong></div>
              <div><div class="v8StatLbl">Safe Drop</div><strong>-${money(pendingHo.cash_drop)}</strong></div>
              <div><div class="v8StatLbl">Carry-Forward Float</div><strong style="color:var(--accent,#9a6b2f);font-size:16px;">${money(pendingHo.carry_forward_cash)}</strong></div>
              <div><div class="v8StatLbl">Variance</div><strong style="color:${num(pendingHo.variance) < 0 ? "#dc2626" : "#15803d"};">${money(pendingHo.variance)}</strong></div>
            </div>
            ${pendingHo.closing_notes ? `<div class="muted small" style="margin-bottom:10px;">Notes: ${esc(pendingHo.closing_notes)}</div>` : ""}
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="primaryButton" id="v8HoTakeoverBtn"><i class="fa-solid fa-handshake"></i> Verify Float &amp; Take Over Shift</button>
              <button type="button" class="secondaryButton" id="v8HoSlipBtn">Print Handover Slip</button>
              <button type="button" class="secondaryButton" id="v8HoCancelBtn">Cancel Handover</button>
            </div>
          </div>
        ` : sh ? `
          <div class="v8KpiGrid6" style="margin-bottom:12px;">
            <div class="v8KpiTile"><div class="v8StatLbl">Opening Float</div><strong>${money(sh.opening_cash)}</strong></div>
            <div class="v8KpiTile"><div class="v8StatLbl">Cash Sales${num(sh.khata_cash_sales) > 0 ? " + Khata" : ""}</div><strong>${money(num(sh.cash_sales) + num(sh.khata_cash_sales))}</strong></div>
            <div class="v8KpiTile"><div class="v8StatLbl">UPI / Card</div><strong>${money(sh.upi_sales)} / ${money(sh.card_sales)}</strong></div>
            <div class="v8KpiTile"><div class="v8StatLbl">In / Payout / Drop</div><strong>+${money(sh.cash_in)} / -${money(sh.cash_out)} / -${money(sh.cash_drop)}</strong></div>
            <div class="v8KpiTile v8KpiAccent"><div class="v8StatLbl">Expected in Drawer</div><strong style="color:var(--accent,#c5a880);">${money(sh.expected_cash)}</strong></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:${movs.length ? "10px" : "0"};">
            <button type="button" class="secondaryButton" id="v8CashInBtn">+ Cash In${proPill}</button>
            <button type="button" class="secondaryButton" id="v8CashOutBtn">- Petty Payout${proPill}</button>
            <button type="button" class="secondaryButton" id="v8CashDropBtn"><i class="fa-solid fa-sack-dollar"></i> Safe Drop${proPill}</button>
            <button type="button" class="secondaryButton" id="v8XReportBtn"><i class="fa-solid fa-print"></i> X-Report</button>
            <button type="button" class="primaryButton" id="v8HandoverBtn"><i class="fa-solid fa-people-arrows"></i> Handover Shift${proPill}</button>
            <button type="button" class="secondaryButton" id="v8CloseShiftBtn">Close Shift (Z-Report)</button>
          </div>
          ${movs.length ? `<div style="font-size:12px;border-top:1px solid var(--border);padding-top:8px;"><strong>Drawer Movements:</strong> ${movs.map((m) => `<span style="display:inline-block;margin-right:10px;">${m.movement_type === "in" ? "+" : m.movement_type === "drop" ? "Safe -" : "-"}${money(m.amount)} (${esc(m.reason)})</span>`).join("")}</div>` : ""}
        ` : isPro ? `
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;">
            <div><label class="fieldLabel">Opening Cash Float (&#8377;)</label><input class="field" id="v8OpenCash" type="number" min="0" step="1" value="${hist[0] ? num(hist[0].carry_forward_cash != null ? hist[0].carry_forward_cash : hist[0].actual_cash, 0) : 0}" style="width:190px;margin:0;"></div>
            <button type="button" class="secondaryButton" id="v8OpenDenomBtn"><i class="fa-solid fa-calculator"></i> Count Notes</button>
            <button type="button" class="primaryButton" id="v8OpenShiftBtn">Open Cash Shift</button>
          </div>
        ` : ""}
        ${hist.length ? `<details style="margin-top:12px;font-size:12px;"><summary style="cursor:pointer;color:var(--muted,#94a3b8);">Recent Closed Shifts &amp; Handovers (${hist.length})</summary>
          <div style="overflow-x:auto;margin-top:8px;"><table style="width:100%;border-collapse:collapse;">
            <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:4px;">Closed</th><th>By / Verified</th><th>Expected</th><th>Counted</th><th>Drop / Float</th><th>Variance</th><th></th></tr></thead>
            <tbody>${hist.map((h) => `<tr style="border-bottom:1px solid var(--border);"><td style="padding:4px;">${esc(fmtDateTime(h.closed_at))}</td><td>${esc(h.closed_by_name || "")}${h.verified_by_name ? " &rarr; " + esc(h.verified_by_name) : ""}</td><td>${money(h.expected_cash)}</td><td>${money(h.actual_cash)}</td><td>-${money(h.cash_drop)} / ${money(h.carry_forward_cash)}</td><td style="font-weight:700;color:${num(h.variance) < 0 ? "#dc2626" : "#15803d"};">${money(h.variance)}</td><td><button type="button" class="secondaryButton" style="padding:3px 8px;font-size:11px;" data-z-print="${esc(h.id)}">Z-Report</button></td></tr>`).join("")}</tbody>
          </table></div>
        </details>` : ""}
      </div>

      <div style="${cardStyle()}">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div>
            <h3 style="margin:0;"><i class="fa-solid fa-cash-register"></i> ${isPro ? "Pro Settlement Desk" : "Settlement Desk"} (${unpaid.length} unpaid &bull; ${money(unpaid.reduce((s, x) => s + num(x.total), 0))})</h3>
            <small class="muted">1-click UPI/Cash/Card settlement or Settle Dialog for multi-mode split, change calculator &amp; B2B GSTIN.${!isPro ? " Split Bills, Khata &amp; NC are Pro features." : ""}</small>
          </div>
          <div class="v8ChipRow">
            ${[["", "All"], ["dine_in", "Dine-In"], ["takeaway", "Takeaway"], ["delivery", "Delivery"], ["pickup", "Pickup"]].map(([k, lbl]) => `<button type="button" class="${DESK_CHANNEL === k ? "primaryButton" : "secondaryButton"}" style="padding:4px 10px;font-size:12px;" data-desk-ch="${k}">${lbl}</button>`).join("")}
          </div>
        </div>
        ${unpaid.length ? unpaid.map((o) => {
          const ch = typeof channelBadge === "function" ? channelBadge(o) : "";
          const where = o.order_type === "delivery" ? "Delivery" : o.order_type === "pickup" ? "Online Pickup" : o.order_type === "takeaway" ? "Takeaway" : "Table " + esc(o.table_number);
          return `<div class="v8DeskRow">
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong>#${esc(o.order_no)}</strong> ${ch}
                <span>${where} &middot; ${esc(o.customer_name)}${o.customer_phone ? " (" + esc(o.customer_phone) + ")" : ""}</span>
                ${o.created_at ? `<span class="muted small">&middot; ${esc(fmtDateTime(o.created_at))}</span>` : ""}
                <strong style="color:var(--accent,#c5a880);font-size:14.5px;">${money(o.total)}</strong>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;">
                ${o.coupon_code ? `<span class="v8Pill">Coupon ${esc(o.coupon_code)} (-${money(o.coupon_discount)})</span>` : ""}
                ${num(o.loyalty_discount) > 0 ? `<span class="v8Pill">Loyalty -${money(o.loyalty_discount)}</span>` : ""}
                ${num(o.manual_discount) > 0 ? `<span class="v8Pill">Disc -${money(o.manual_discount)}</span>` : ""}
                ${o.split_locked ? `<span class="v8Pill">Split Share</span>` : ""}
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="secondaryButton" style="padding:5px 9px;font-size:12px;" data-v8-qpay="${esc(o.id)}" data-qmode="UPI" title="Instant 1-click UPI settle">UPI</button>
              <button class="secondaryButton" style="padding:5px 9px;font-size:12px;" data-v8-qpay="${esc(o.id)}" data-qmode="Cash" title="Instant 1-click Cash settle">Cash</button>
              <button class="secondaryButton" style="padding:5px 9px;font-size:12px;" data-v8-qpay="${esc(o.id)}" data-qmode="Card" title="Instant 1-click Card settle">Card</button>
              ${!o.split_locked && (o.cart || []).length > 0 ? `<button class="secondaryButton" style="padding:5px 9px;font-size:12px;" data-v8-split="${esc(o.id)}">Split${proPill}</button>` : ""}
              ${V8_META.loyalty_enabled ? `<button class="secondaryButton" style="padding:5px 9px;font-size:12px;" data-v8-loy="${esc(o.id)}" data-v8-phone="${esc(o.customer_phone || "")}" data-v8-name="${esc(o.customer_name || "")}">OTP${proPill}</button>` : ""}
              <button class="primaryButton" style="padding:5px 11px;font-size:12px;" data-v8-settle="${esc(o.id)}">Settle</button>
              <button class="secondaryButton" style="padding:5px 9px;font-size:12px;" data-v8-provisional="${esc(o.id)}" title="Print Provisional GST Bill + UPI QR"><i class="fa-solid fa-print"></i> Bill</button>
            </div>
          </div>`;
        }).join("") : `<div style="color:var(--muted,#94a3b8);font-size:13px;">No unpaid bills${DESK_CHANNEL ? " in this channel" : ""}.</div>`}
      </div>

      <div style="${cardStyle()}">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <h3 style="margin:0;"><i class="fa-solid fa-book"></i> Khata / Credit Accounts (${khatas.length} &middot; Total Due: ${money(khatas.reduce((s, a) => s + num(a.balance_due), 0))})${proPill}</h3>
          <button type="button" class="secondaryButton" id="v8KhataNewBtn">+ New Khata Account${proPill}</button>
        </div>
        ${!isPro && !khatas.length ? proGateCardHtml("Corporate & Regular Khata Credit Ledger", "Let trusted regulars and corporate accounts dine on credit with monthly statements and partial cash/UPI recovery.") : ""}
        ${khatas.length ? `<div style="overflow-x:auto;"><table style="width:100%;font-size:12.5px;border-collapse:collapse;">
          <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:6px;">Account / Company</th><th>Mobile</th><th style="text-align:right;">Limit</th><th style="text-align:right;">Balance Due</th><th style="text-align:right;">Actions</th></tr></thead>
          <tbody>${khatas.map((k) => `<tr style="border-bottom:1px solid var(--border);">
            <td style="padding:6px;"><strong>${esc(k.name)}</strong>${k.company ? `<div style="font-size:11px;color:var(--muted,#94a3b8);">${esc(k.company)}${k.gstin ? " &bull; " + esc(k.gstin) : ""}</div>` : ""}</td>
            <td>${esc(k.phone || "-")}</td>
            <td style="text-align:right;">${num(k.credit_limit) > 0 ? money(k.credit_limit) : "Unlimited"}</td>
            <td style="text-align:right;font-weight:700;color:${num(k.balance_due) > 0 ? "#b45309" : "#15803d"};">${money(k.balance_due)}</td>
            <td style="text-align:right;white-space:nowrap;">
              <button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11.5px;" data-kh-ledger="${esc(k.id)}">Ledger</button>
              ${num(k.balance_due) > 0 ? `<button type="button" class="primaryButton" style="padding:4px 8px;font-size:11.5px;margin-left:4px;" data-kh-pay="${esc(k.id)}">Collect</button>` : ""}
            </td>
          </tr>`).join("")}</tbody>
        </table></div>` : isPro ? `<div style="color:var(--muted,#94a3b8);font-size:13px;">Add regular/corporate credit accounts to settle bills via Khata (Pay Later) while still issuing compliant GST invoices.</div>` : ""}
      </div>

      ${admin ? `
      <div style="${cardStyle()}">
        <h3 style="margin:0 0 8px;"><i class="fa-solid fa-file-invoice-dollar"></i> Indian GST (2025&ndash;26 Rules), FSSAI, Loyalty &amp; Billing Config</h3>
        <p style="font-size:11.5px;color:var(--muted,#94a3b8);margin:0 0 12px;">${isPro ? "Full GST 2.0 + Specified 18% + >₹5 Cr AATO + Loyalty unlocked." : "Starter includes Regular 5%, Composition &amp; Unregistered GST invoicing + Buyer GSTIN capture. Pro-only options show a PRO tag."}</p>
        <form id="v8GstForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">
          <div><label class="fieldLabel">GST Regime</label><select class="field" id="v8Regime">
            <option value="regular_5" ${V8_META.tax_regime==="regular_5"?"selected":""}>Regular 5% (2.5% CGST + 2.5% SGST, No ITC)</option>
            <option value="specified_18" ${V8_META.tax_regime==="specified_18"?"selected":""}>Specified Premises 18% (&gt;₹7,500 Hotel / Opt-In) ${isPro ? "" : "[PRO]"}</option>
            <option value="composition" ${V8_META.tax_regime==="composition"?"selected":""}>Composition Scheme (Bill of Supply, 0%)</option>
            <option value="unregistered" ${V8_META.tax_regime==="unregistered"?"selected":""}>Unregistered Below Threshold (Cash Memo, 0%)</option>
          </select></div>
          <div><label class="fieldLabel">GSTIN (15-char)</label><input class="field" id="v8Gstin" maxlength="15" style="text-transform:uppercase;" value="${esc(V8_META.gstin || R.gstin || "")}" placeholder="23AAAAA0000A1Z5"></div>
          <div><label class="fieldLabel">FSSAI License No. (14-digit)</label><input class="field" id="v8Fssai" maxlength="14" value="${esc(V8_META.fssai_no || "")}" placeholder="11424000000000"></div>
          <div><label class="fieldLabel">Place of Supply (Sec 12(4) IGST Act)</label><input class="field" id="v8State" value="${esc(V8_META.state_code || "23-Madhya Pradesh")}"></div>
          <div><label class="fieldLabel">FY Invoice Prefix (Resets Apr 1)</label><input class="field" id="v8Prefix" value="${esc(V8_META.invoice_prefix || "INV")}"></div>
          <div><label class="fieldLabel">Packaging Charge Type</label><select class="field" id="v8PkgType">
            <option value="none" ${V8_META.packaging_charge_type==="none"?"selected":""}>None</option>
            <option value="flat" ${V8_META.packaging_charge_type==="flat"?"selected":""}>Flat per Takeaway</option>
            <option value="per_item" ${V8_META.packaging_charge_type==="per_item"?"selected":""}>Per Item</option>
          </select></div>
          <div><label class="fieldLabel">Packaging Charge (₹)</label><input class="field" id="v8PkgAmt" type="number" step="0.5" value="${num(V8_META.packaging_charge, 0)}"></div>
          <div><label class="fieldLabel">Optional Service Charge (%)</label><input class="field" id="v8SvcPct" type="number" step="0.5" value="${num(V8_META.service_charge_percent, 0)}"></div>
          <div><label class="fieldLabel">Loyalty Earn (pts / ₹100)${proPill}</label><input class="field" id="v8LoyEarn" type="number" value="${num(V8_META.loyalty_earn_per_100, 5)}"></div>
          <div><label class="fieldLabel">1 Loyalty Point Value (₹)${proPill}</label><input class="field" id="v8LoyVal" type="number" step="0.5" value="${num(V8_META.loyalty_point_value, 1)}"></div>
          <div style="grid-column:1/-1;display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:13px;">
            <label><input type="checkbox" id="v8Takeaway" ${V8_META.takeaway_enabled!==false?"checked":""}> Takeaway Enabled</label>
            <label><input type="checkbox" id="v8DirectOn" ${V8_META.direct_order_enabled!==false?"checked":""}> Direct Pickup / Delivery Link</label>
            <label><input type="checkbox" id="v8LoyOn" ${(isPro && V8_META.loyalty_enabled)?"checked":""}> Loyalty Points Active${proPill}</label>
            <label><input type="checkbox" id="v8ShareCrm" ${(isPro && V8_META.share_crm_across_org)?"checked":""}> Share CRM &amp; Loyalty Across Chain${proPill}</label>
            <label title="Required by GSTR-1 Phase 3 (May 2025) &amp; B2B E-Invoicing"><input type="checkbox" id="v8Aato5" ${(isPro && V8_META.is_aato_over_5cr)?"checked":""}> Turnover &gt; ₹5 Cr (6-digit HSN/SAC)${proPill}</label>
            <label title="Voluntary Jan 1 - Mar 31 declaration for Specified Premises"><input type="checkbox" id="v8SpecOptIn" ${(isPro && V8_META.specified_premises_opt_in)?"checked":""}> Specified Premises Opt-In Declared${proPill}</label>
            <button type="submit" class="primaryButton">Save GST &amp; Billing Config</button>
          </div>
        </form>
      </div>

      <div style="${cardStyle()}">
        <h3 style="margin:0 0 8px;"><i class="fa-solid fa-file-excel"></i> ${isPro ? "GSTR-1 CA Accountant Export (Full Filing Workbook)" : "Basic CA GST Filing Export (5 Sheets Included in Starter)"}</h3>
        <p style="font-size:11.5px;color:var(--muted,#64748b);margin:0 0 10px;">${isPro ? "Permanent records (zero auto-delete). Includes Filing Summary, Table 4A B2B, Table 7 B2CS Rate-wise &amp; Invoice Registers, Table 12 HSN B2B/B2C, Table 13 Document Summary, SAC Slab Summary, Item Line Register, NC Register, Cancelled Invoices &amp; Daily Reconciliation." : "Export CA-ready Filing Summary, B2B Invoices, B2CS Sales, Document Sr. No. Summary (Table 13), &amp; Daily Reconciliation on Starter. Upgrade to Growth Pro for Table 7, Table 12 HSN Split, Item Line Register, NC &amp; Cancelled Registers."}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;">
          <div><label class="fieldLabel">From Date</label><input class="field" type="date" id="v8GFrom" value="${firstDay}"></div>
          <div><label class="fieldLabel">To Date</label><input class="field" type="date" id="v8GTo" value="${today}"></div>
          ${isPro && (V8_EXTRAS.outlets || []).length > 1 ? `<label style="font-size:13px;"><input type="checkbox" id="v8GOrg"> Consolidated All Chain Branches</label>` : ""}
          <button class="primaryButton" id="v8ExportGstr1Btn">${isPro ? "Export Full GSTR-1 CA Workbook" : "Export Basic CA GST Excel (5 Sheets)"}</button>
          ${!isPro ? `<button type="button" class="secondaryButton" data-v8-upgrade-btn="Full GSTR-1 Phase-3 CA Workbook (12 Sheets)" data-v8-upgrade-msg="Starter exports Filing Summary, B2B, B2CS, Table 13 Doc Summary & Daily Reconciliation. Upgrade to Growth Pro (₹899/mo) for Table 7 B2CS Rate-wise, Table 12 B2B/B2C HSN Split, Item Line Register, NC & Cancelled Registers & Multi-Branch GSTR-1.">Full GSTR-1 CA Workbook${proPill}</button>` : ""}
        </div>
      </div>` : ""}`;

    let openDenomMap = {};
    const openDenomBtn = document.getElementById("v8OpenDenomBtn");
    if (openDenomBtn) openDenomBtn.addEventListener("click", async () => {
      let sum = num(document.getElementById("v8OpenCash").value, 0);
      let getMap = () => ({});
      const res = await Dialog.open({
        title: "Count Opening Drawer Float", wide: true,
        body: `${denomGridHtml("od", openDenomMap)}<div style="margin-top:10px;font-size:15px;font-weight:700;">Total Float: <span id="odSum">${esc(money(sum))}</span></div>`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "use", label: "Use Amount", kind: "primaryButton" }],
        onOpen() {
          getMap = bindDenomCalculator(document.getElementById("dialog"), null, (s) => {
            sum = s;
            const out = document.getElementById("odSum");
            if (out) out.textContent = money(s);
          });
        },
        onClick(bid) { if (bid === "use") openDenomMap = getMap(); }
      });
      if (res === "use") document.getElementById("v8OpenCash").value = sum.toFixed(2);
    });

    const openBtn = document.getElementById("v8OpenShiftBtn");
    if (openBtn) openBtn.addEventListener("click", async () => {
      try {
        const amt = Math.max(0, num(document.getElementById("v8OpenCash").value, 0));
        await rpc("v8_open_shift", { p_restaurant: R.id, p_opening_cash: amt, p_denominations: openDenomMap });
        showToast("Shift cash register opened!", "success");
        renderGstPage();
      } catch (e) { showToast((e && e.message) || "Could not open shift.", "error"); }
    });

    async function doCashMove(type) {
      if (!hasPro()) { await openUpgradeModal("Shift Cash Register & Drawer Audit", "Track opening float, safe drops, petty cash payouts, X-reports, and handover variance in Growth Pro (₹899/mo)."); return; }
      let amt = 0, reason = type === "drop" ? "Safe Drop" : "";
      const title = type === "in" ? "Add Cash to Drawer" : type === "drop" ? "Safe Drop (Move Cash to Vault)" : "Cash Payout (Petty Expense)";
      const res = await Dialog.open({
        title,
        body: `<label class="dlgLabel">Amount (₹)</label><input id="v8MovAmt" class="dlgInput" type="number" min="1" step="0.5" placeholder="0">
          <label class="dlgLabel" style="margin-top:10px;display:block;">Reason / Note *</label><input id="v8MovWhy" class="dlgInput" maxlength="120" value="${esc(reason)}" placeholder="e.g. Milk, Ice, Safe bag #2">`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Record", kind: "primaryButton" }],
        onClick(bid) {
          if (bid !== "save") return;
          amt = num(document.getElementById("v8MovAmt").value, 0);
          reason = String(document.getElementById("v8MovWhy").value || "").trim();
          if (amt <= 0) return { error: "Enter a positive amount." };
          if (reason.length < 2) return { error: "Enter a short reason." };
        }
      });
      if (res !== "save") return;
      try {
        await rpc("v8_cash_movement", { p_restaurant: R.id, p_type: type, p_amount: amt, p_reason: reason });
        showToast("Drawer movement recorded!", "success");
        renderGstPage();
      } catch (e) { showToast((e && e.message) || "Could not record cash movement.", "error"); }
    }
    const cinBtn = document.getElementById("v8CashInBtn");
    if (cinBtn) cinBtn.addEventListener("click", () => doCashMove("in"));
    const coutBtn = document.getElementById("v8CashOutBtn");
    if (coutBtn) coutBtn.addEventListener("click", () => doCashMove("out"));
    const cdropBtn = document.getElementById("v8CashDropBtn");
    if (cdropBtn) cdropBtn.addEventListener("click", () => doCashMove("drop"));
    const xBtn = document.getElementById("v8XReportBtn");
    if (xBtn && sh) xBtn.addEventListener("click", () => printShiftSlip(sh, "X"));

    const hoBtn = document.getElementById("v8HandoverBtn");
    if (hoBtn && sh) hoBtn.addEventListener("click", async () => {
      if (!hasPro()) { await openUpgradeModal("Shift Handover & Z-Report", "Complete blind cash handover verification and print Z-reports in Growth Pro (₹899/mo)."); return; }
      let actual = num(sh.expected_cash, 0), drop = 0, toName = "", notes = "", denomMap = {};
      let getMap = () => ({});
      const choice = await Dialog.open({
        title: "Initiate Shift Handover", wide: true,
        body: `<p class="dlgText">Expected cash in drawer: <b>${esc(money(sh.expected_cash))}</b>. Count drawer cash, set Safe Drop (if any), and leave Carry-Forward Float for the next cashier.</p>
          ${denomGridHtml("ho", {})}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
            <div><label class="dlgLabel">Actual Counted Cash (₹) *</label><input id="v8HoAct" class="dlgInput" type="number" min="0" step="0.5" value="${actual.toFixed(2)}"></div>
            <div><label class="dlgLabel">Safe Drop Taken Out (₹)</label><input id="v8HoDrop" class="dlgInput" type="number" min="0" step="0.5" value="0"></div>
          </div>
          <div id="v8HoCarry" style="font-size:13px;font-weight:700;margin:8px 0;color:var(--accent,#c5a880);">Carry-Forward Float Remaining: ${esc(money(actual))}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><label class="dlgLabel">Incoming Cashier Name</label><input id="v8HoTo" class="dlgInput" maxlength="60" placeholder="e.g. Rahul"></div>
            <div><label class="dlgLabel">Handover Notes</label><input id="v8HoNotes" class="dlgInput" maxlength="200" placeholder="Optional notes"></div>
          </div>`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "init", label: "Lock & Handover", kind: "primaryButton" }],
        onOpen() {
          const actEl = document.getElementById("v8HoAct"), dropEl = document.getElementById("v8HoDrop"), carryEl = document.getElementById("v8HoCarry");
          const syncCarry = () => {
            const a = Math.max(0, num(actEl.value, 0)), d = Math.min(a, Math.max(0, num(dropEl.value, 0)));
            carryEl.textContent = "Carry-Forward Float Remaining: " + money(a - d) + " (Variance: " + money(a - num(sh.expected_cash, 0)) + ")";
          };
          getMap = bindDenomCalculator(document.getElementById("dialog"), actEl, syncCarry);
          actEl.addEventListener("input", syncCarry);
          dropEl.addEventListener("input", syncCarry);
        },
        onClick(bid) {
          if (bid !== "init") return;
          actual = num(document.getElementById("v8HoAct").value, -1);
          drop = Math.max(0, num(document.getElementById("v8HoDrop").value, 0));
          toName = String(document.getElementById("v8HoTo").value || "").trim();
          notes = String(document.getElementById("v8HoNotes").value || "").trim();
          denomMap = getMap();
          if (actual < 0) return { error: "Counted cash cannot be negative." };
          if (drop > actual) return { error: "Safe Drop cannot exceed Counted cash." };
        }
      });
      if (choice !== "init") return;
      try {
        const res = await rpc("v8_handover_shift", { p_restaurant: R.id, p_action: "initiate", p_payload: { actual_cash: actual, cash_drop: drop, handover_to_name: toName, notes, denominations: denomMap } });
        showToast("Shift handover pending incoming verification!", "success");
        if (res && res.shift) printShiftSlip(res.shift, "HANDOVER");
        renderGstPage();
      } catch (e) { showToast((e && e.message) || "Could not initiate handover.", "error"); }
    });

    const hoTakeBtn = document.getElementById("v8HoTakeoverBtn");
    if (hoTakeBtn && pendingHo) hoTakeBtn.addEventListener("click", async () => {
      let verified = num(pendingHo.carry_forward_cash, 0), notes = "", denomMap = {};
      let getMap = () => ({});
      const choice = await Dialog.open({
        title: "Verify Drawer Float & Take Over Shift", wide: true,
        body: `<p class="dlgText">Outgoing cashier <b>${esc(pendingHo.closed_by_name || pendingHo.opened_by_name)}</b> left Carry-Forward Float: <b>${esc(money(pendingHo.carry_forward_cash))}</b>. Count physical cash in drawer to verify before opening your shift.</p>
          ${denomGridHtml("ht", {})}
          <label class="dlgLabel" style="margin-top:10px;display:block;">Verified Cash in Drawer (₹) *</label>
          <input id="v8HoVer" class="dlgInput" type="number" min="0" step="0.5" value="${verified.toFixed(2)}">
          <div id="v8HoDiff" style="font-size:12.5px;margin:6px 0;">Exact Match</div>
          <label class="dlgLabel">Takeover Notes (optional)</label><input id="v8HoVerNotes" class="dlgInput" maxlength="160" placeholder="Any short/excess note">`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "take", label: "Confirm & Open My Shift", kind: "primaryButton" }],
        onOpen() {
          const vEl = document.getElementById("v8HoVer"), dEl = document.getElementById("v8HoDiff");
          const syncDiff = () => {
            const diff = Math.round((num(vEl.value, 0) - num(pendingHo.carry_forward_cash, 0)) * 100) / 100;
            dEl.textContent = diff === 0 ? "Exact Match" : `Difference vs Outgoing Float: ${diff > 0 ? "+" : ""}${money(diff)}`;
            dEl.style.color = diff === 0 ? "#15803d" : "#b45309";
          };
          getMap = bindDenomCalculator(document.getElementById("dialog"), vEl, syncDiff);
          vEl.addEventListener("input", syncDiff);
        },
        onClick(bid) {
          if (bid !== "take") return;
          verified = num(document.getElementById("v8HoVer").value, -1);
          notes = String(document.getElementById("v8HoVerNotes").value || "").trim();
          denomMap = getMap();
          if (verified < 0) return { error: "Verified cash cannot be negative." };
        }
      });
      if (choice !== "take") return;
      try {
        await rpc("v8_handover_shift", { p_restaurant: R.id, p_action: "takeover", p_payload: { verified_cash: verified, notes, denominations: denomMap } });
        showToast("Shift takeover complete — new shift is open!", "success");
        renderGstPage();
      } catch (e) { showToast((e && e.message) || "Takeover failed.", "error"); }
    });

    const hoSlipBtn = document.getElementById("v8HoSlipBtn");
    if (hoSlipBtn && pendingHo) hoSlipBtn.addEventListener("click", () => printShiftSlip(pendingHo, "HANDOVER"));

    const hoCanBtn = document.getElementById("v8HoCancelBtn");
    if (hoCanBtn && pendingHo) hoCanBtn.addEventListener("click", async () => {
      if (!(await Dialog.confirm("Cancel pending handover and reopen outgoing shift?", { confirmText: "Reopen Shift" }))) return;
      try {
        await rpc("v8_handover_shift", { p_restaurant: R.id, p_action: "cancel", p_payload: {} });
        showToast("Handover cancelled; shift reopened.", "info");
        renderGstPage();
      } catch (e) { showToast((e && e.message) || "Could not cancel handover.", "error"); }
    });

    const closeBtn = document.getElementById("v8CloseShiftBtn");
    if (closeBtn && sh) closeBtn.addEventListener("click", async () => {
      let actual = num(sh.expected_cash, 0), drop = 0, notes = "", denomMap = {};
      let getMap = () => ({});
      const choice = await Dialog.open({
        title: "Close Shift & Reconcile Cash (Z-Report)", wide: true,
        body: `<p class="dlgText">Expected cash in drawer: <b>${esc(money(sh.expected_cash))}</b></p>
          ${denomGridHtml("cz", {})}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
            <div><label class="dlgLabel">Actual Counted Cash (₹) *</label><input id="v8ActCash" class="dlgInput" type="number" min="0" step="0.5" value="${actual.toFixed(2)}"></div>
            <div><label class="dlgLabel">Final Safe Drop (₹)</label><input id="v8CloseDrop" class="dlgInput" type="number" min="0" step="0.5" value="0"></div>
          </div>
          <label class="dlgLabel" style="margin-top:10px;display:block;">Closing Notes (optional)</label><input id="v8CloseNotes" class="dlgInput" maxlength="200" placeholder="End-of-day notes">`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "close", label: "Close Shift & Z-Report", kind: "primaryButton", danger: true }],
        onOpen() {
          const actEl = document.getElementById("v8ActCash");
          getMap = bindDenomCalculator(document.getElementById("dialog"), actEl);
        },
        onClick(bid) {
          if (bid !== "close") return;
          actual = num(document.getElementById("v8ActCash").value, -1);
          drop = Math.max(0, num(document.getElementById("v8CloseDrop").value, 0));
          notes = String(document.getElementById("v8CloseNotes").value || "").trim();
          denomMap = getMap();
          if (actual < 0) return { error: "Actual cash cannot be negative." };
          if (drop > actual) return { error: "Safe Drop cannot exceed Counted cash." };
        }
      });
      if (choice !== "close") return;
      try {
        const res = await rpc("v8_close_shift", { p_restaurant: R.id, p_actual_cash: actual, p_notes: notes, p_denominations: denomMap, p_cash_drop: drop });
        showToast(`Shift closed! Variance: ${money(res && res.shift ? res.shift.variance : 0)}`, "success");
        if (res && res.shift) printShiftSlip(res.shift, "Z");
        renderGstPage();
      } catch (e) { showToast((e && e.message) || "Could not close shift.", "error"); }
    });

    el.querySelectorAll("[data-z-print]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = hist.find((x) => x.id === btn.dataset.zPrint);
        if (h) printShiftSlip(h, "Z");
      });
    });

    el.querySelectorAll("[data-desk-ch]").forEach((btn) => {
      btn.addEventListener("click", () => { DESK_CHANNEL = btn.dataset.deskCh || ""; renderGstPage({ useCache: true, liveTick: true }); });
    });

    el.querySelectorAll("[data-v8-qpay]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (btn.disabled) return;
        const o = unpaidAll.find((x) => x.id === btn.dataset.v8Qpay);
        const mode = btn.dataset.qmode;
        if (!o || !mode) return;
        btn.disabled = true;
        const isDineIn = (o.order_type || "dine_in") === "dine_in";
        try {
          const res = await rpc("v8_settle_order", {
            p_restaurant: R.id, p_order_id: o.id, p_mode: mode, p_splits: [],
            p_is_nc: false, p_nc_reason: "", p_customer_gstin: o.customer_gstin || "", p_customer_legal_name: o.customer_legal_name || "",
            p_remove_service_charge: false, p_settle_all: true, p_merge_table: isDineIn && !o.split_locked,
            p_manual_discount: 0, p_manual_discount_reason: "", p_keep_kitchen_active: !isDineIn
          });
          if (!res || !res.ok) { showToast((res && res.message) || "Settlement failed", "error"); return; }
          showToast(`Settled (${mode})! Invoice: ${res.invoice_no}`, "success");
          if (res.order) printV8GstBill(res.order);
          if (typeof refreshLive === "function") await refreshLive();
        } catch (err) { showToast((err && err.message) || "Quick settle failed", "error"); }
        finally { if (btn.isConnected) btn.disabled = false; }
      });
    });

    if (admin) {
      const gstForm = document.getElementById("v8GstForm");
      if (gstForm) gstForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const sb = gstForm.querySelector('button[type="submit"]');
        if (sb && sb.disabled) return;
        const regime = document.getElementById("v8Regime").value;
        const gstinVal = document.getElementById("v8Gstin").value.trim().toUpperCase();
        const fssaiVal = document.getElementById("v8Fssai").value.replace(/\D/g, "");
        const loyOn = document.getElementById("v8LoyOn").checked;
        const shareCrm = document.getElementById("v8ShareCrm").checked;
        const aato5 = !!document.getElementById("v8Aato5")?.checked;
        const specOptIn = !!document.getElementById("v8SpecOptIn")?.checked;
        if (!hasPro() && (regime === "specified_18" || loyOn || shareCrm || aato5 || specOptIn)) {
          await openUpgradeModal(
            "Specified 18% GST, >₹5 Cr AATO & Loyalty Engine",
            "Starter (₹599/mo) already supports Regular 5%, Composition & Unregistered GST. Upgrade to Growth Pro (₹899/mo) for Specified Premises 18% ITC, >₹5 Cr HSN/IRN, OTP Loyalty & Chain CRM."
          );
          return;
        }
        if (gstinVal && typeof isValidGstin === "function" && !isValidGstin(gstinVal)) {
          showToast("Enter a valid 15-character GSTIN (e.g. 23AAAAA0000A1Z5).", "error"); return;
        }
        if (fssaiVal && fssaiVal.length !== 14) {
          showToast("FSSAI License No. must be exactly 14 digits.", "error"); return;
        }
        if ((regime === "regular_5" || regime === "specified_18") && !gstinVal) {
          showToast("GSTIN is required for Regular (5%) and Specified Premises (18%) tax invoicing.", "error"); return;
        }
        if (sb) sb.disabled = true;
        try {
          const res = await rpc("v8_save_settings", { p_restaurant: R.id, p_data: {
            tax_regime: regime, gstin: gstinVal,
            fssai_no: fssaiVal, state_code: document.getElementById("v8State").value,
            invoice_prefix: document.getElementById("v8Prefix").value, packaging_charge_type: document.getElementById("v8PkgType").value,
            packaging_charge: num(document.getElementById("v8PkgAmt").value), service_charge_percent: num(document.getElementById("v8SvcPct").value),
            loyalty_earn_per_100: num(document.getElementById("v8LoyEarn").value, 5), loyalty_point_value: num(document.getElementById("v8LoyVal").value, 1),
            takeaway_enabled: document.getElementById("v8Takeaway").checked, direct_order_enabled: !!document.getElementById("v8DirectOn")?.checked,
            loyalty_enabled: loyOn,
            share_crm_across_org: shareCrm,
            is_aato_over_5cr: aato5,
            specified_premises_opt_in: specOptIn
          }});
          if (res && res.pro_required) {
            await openUpgradeModal("Pro GST & Loyalty Config", res.message);
            return;
          }
          showToast((res && res.message) || "Saved", res && res.ok ? "success" : "error");
          if (res && res.ok) {
            POS_STATE.loaded = false;
            try {
              const freshR = await rpc("get_restaurant", { p_slug: R.slug });
              if (freshR) R = Object.assign({}, R, freshR);
            } catch (_) {}
            await loadV8Meta(true);
          }
        } catch (err) {
          showToast((err && err.message) || "Failed to save GST settings.", "error");
        } finally {
          if (sb) sb.disabled = false;
        }
      });

      const expBtn = document.getElementById("v8ExportGstr1Btn");
      if (expBtn) expBtn.addEventListener("click", async () => {
        if (expBtn.disabled) return;
        const from = document.getElementById("v8GFrom").value, to = document.getElementById("v8GTo").value;
        if (!from || !to || from > to) { showToast("Choose a valid date range.", "error"); return; }
        const orgChk = document.getElementById("v8GOrg");
        expBtn.disabled = true;
        let rep;
        try {
          rep = await rpc("v8_gstr1_report", { p_restaurant: R.id, p_from: from, p_to: to, p_include_org: Boolean(orgChk && orgChk.checked) });
        } catch (err) {
          showToast((err && err.message) || "Export failed", "error");
          return;
        } finally {
          expBtn.disabled = false;
        }
        if (!rep || !rep.ok) { showToast((rep && rep.message) || "Export failed", "error"); return; }
        const r2 = (v) => Math.round(num(v, 0) * 100) / 100;
        const fmtTs = (ts) => ts ? (typeof fmtStamp === "function" ? fmtStamp(ts) : String(ts)) : "";
        const itemDesc = (cart) => (Array.isArray(cart) ? cart : []).map((it) => `${num(it.qty ?? it.quantity, 1)}x ${String(it.name || "")}`).join("; ");
        const splitDesc = (sp) => (Array.isArray(sp) && sp.length) ? sp.map((s) => `${s.mode || ""}: ${r2(s.amount).toFixed(2)}`).join(" | ") : "";
        const effRate = (i) => {
          if (i.tax_regime_snapshot === "composition" || i.tax_regime_snapshot === "unregistered") return 0;
          const tax = num(i.cgst) + num(i.sgst) + num(i.igst);
          const tv = num(i.taxable_value);
          if (tax <= 0) return 0;
          if (tv > 0) return Math.round((tax / tv) * 1000) / 10;
          return i.tax_regime_snapshot === "specified_18" ? 18 : num(i.default_gst, num(R.gst, 5));
        };
        const sacDesc = (code) => {
          const c = String(code || "996331");
          if (c === "996331") return "Restaurant & Food Service";
          if (c === "2202") return "Aerated / Beverages";
          if (c === "2105") return "Ice Cream";
          if (c === "1905") return "Cakes & Bakery";
          if (c === "2201") return "Bottled Water";
          return "Food & Beverage Supply";
        };
        const invs = rep.invoices || [];
        const cancelled = invs.filter((i) => i.status === "Cancelled");
        const nc = invs.filter((i) => i.status !== "Cancelled" && i.is_nc);
        const b2b = invs.filter((i) => i.status !== "Cancelled" && !i.is_nc && i.customer_gstin && i.customer_gstin.length >= 15);
        const b2cs = invs.filter((i) => i.status !== "Cancelled" && !i.is_nc && (!i.customer_gstin || i.customer_gstin.length < 15));
        const activeSales = b2b.concat(b2cs);
        const daily = rep.daily_summary || [];

        const sumGrp = (arr) => arr.reduce((a, i) => {
          a.taxable += num(i.taxable_value); a.cgst += num(i.cgst); a.sgst += num(i.sgst);
          a.igst += num(i.igst); a.ro += num(i.round_off); a.total += num(i.total);
          return a;
        }, { taxable: 0, cgst: 0, sgst: 0, igst: 0, ro: 0, total: 0 });
        const sB2B = sumGrp(b2b), sB2CS = sumGrp(b2cs), sAll = sumGrp(activeSales);
        const payTotals = activeSales.reduce((a, i) => {
          if (i.payment_status === "Credit") { a.credit += num(i.total); return a; }
          if (Array.isArray(i.payment_splits) && i.payment_splits.length) {
            i.payment_splits.forEach((sp) => {
              if (sp.mode === "Cash") a.cash += num(sp.amount);
              else if (sp.mode === "UPI") a.upi += num(sp.amount);
              else if (sp.mode === "Card") a.card += num(sp.amount);
            });
          } else {
            if (i.payment_mode === "Cash") a.cash += num(i.total);
            else if (i.payment_mode === "UPI") a.upi += num(i.total);
            else if (i.payment_mode === "Card") a.card += num(i.total);
          }
          return a;
        }, { cash: 0, upi: 0, card: 0, credit: 0 });
        const branchMeta = Array.from(new Set(invs.map((i) => `${i.branch_name || R.name}${i.branch_gstin ? " (" + i.branch_gstin + ")" : ""}`))).join(", ") || `${R.name}${R.gstin ? " (" + R.gstin + ")" : ""}`;

        const summarySheet = {
          name: "Filing_Summary",
          widths: [34, 10, 15, 13, 13, 12, 12, 16, 42],
          money: [2, 3, 4, 5, 6, 7],
          rows: [
            ["Section / Metric", "Count", "Taxable Value", "CGST", "SGST", "IGST", "Round Off", "Total Value", "Details / Notes"],
            ["Reporting Period", "", "", "", "", "", "", "", `${from} to ${to}`],
            ["Branch & GSTIN", "", "", "", "", "", "", "", branchMeta],
            ["Generated At", "", "", "", "", "", "", "", fmtTs(new Date().toISOString())],
            ["Plan Tier", "", "", "", "", "", "", "", rep.is_pro === false ? "Starter (Basic CA GST)" : "Growth Pro (Full GSTR-1)"],
            ["Table 4A - B2B Taxable Supplies", b2b.length, r2(sB2B.taxable), r2(sB2B.cgst), r2(sB2B.sgst), r2(sB2B.igst), r2(sB2B.ro), r2(sB2B.total), "Registered buyers (15-char GSTIN)"],
            ["Table 7 - B2CS Supplies", b2cs.length, r2(sB2CS.taxable), r2(sB2CS.cgst), r2(sB2CS.sgst), r2(sB2CS.igst), r2(sB2CS.ro), r2(sB2CS.total), "Unregistered / consumer invoices"],
            ["TOTAL OUTWARD TAXABLE SUPPLIES", activeSales.length, r2(sAll.taxable), r2(sAll.cgst), r2(sAll.sgst), r2(sAll.igst), r2(sAll.ro), r2(sAll.total), "B2B + B2CS reconciliation total"],
            ["NC / Complimentary Bills", nc.length, 0, 0, 0, 0, 0, 0, `Menu subtotal value: ${r2(nc.reduce((s, x) => s + num(x.subtotal), 0)).toFixed(2)}`],
            ["Cancelled Invoices", cancelled.length, 0, 0, 0, 0, 0, 0, "Counted as Cancelled in Table 13"],
            ["Collection - Cash", "", "", "", "", "", "", r2(payTotals.cash), "Settled cash payments (incl. split)"],
            ["Collection - UPI", "", "", "", "", "", "", r2(payTotals.upi), "Settled UPI payments (incl. split)"],
            ["Collection - Card", "", "", "", "", "", "", r2(payTotals.card), "Settled card payments (incl. split)"],
            ["Collection - Credit / Khata", "", "", "", "", "", "", r2(payTotals.credit), "Post-paid Khata credit invoices"]
          ]
        };

        const b2bSheet = {
          name: "B2B_Invoices",
          widths: [20,18,18,18,18,12,12,19,19,11,9,18,24,14,12,11,14,12,12,12,12,11,12,14,9,12,12,10,10,14,12,12,24,11,42],
          money: [14,15,17,18,19,20,21,22,23,25,26,27,28,29],
          rows: [
            ["Branch","Branch GSTIN","POS / State","Invoice No","Order No","KOT No","Date","Created Time","Paid Time","Channel","Table","Buyer GSTIN","Buyer Legal Name","Tax Regime","Subtotal","Offer Disc","Coupon Code","Coupon Disc","Loyalty Disc","Counter Disc","Total Disc","Packaging","Service Chg","Taxable Value","GST %","CGST","SGST","IGST","Round Off","Invoice Total","Pay Status","Pay Mode","Split Details","Status","Items"],
            ...b2b.map((i) => [
              i.branch_name || "", i.branch_gstin || "", i.state_code || "", i.invoice_no || "", i.order_no || "", i.kot_no || "",
              i.business_date || "", fmtTs(i.created_at), fmtTs(i.paid_at), i.order_type || "dine_in", i.table_number || "",
              i.customer_gstin || "", i.customer_legal_name || i.customer_name || "", i.tax_regime_snapshot || "regular_5",
              r2(i.subtotal), r2(i.offer_discount), i.coupon_code || "", r2(i.coupon_discount), r2(i.loyalty_discount),
              r2(i.manual_discount), r2(i.total_discount), r2(i.packaging_charge), r2(i.service_charge), r2(i.taxable_value),
              effRate(i), r2(i.cgst), r2(i.sgst), r2(i.igst), r2(i.round_off), r2(i.total),
              i.payment_status || "", i.payment_mode || "", splitDesc(i.payment_splits), i.status || "Completed", itemDesc(i.cart)
            ])
          ]
        };

        const b2csSheet = {
          name: "B2CS_Invoices",
          widths: [20,18,18,18,18,12,12,19,19,11,9,20,14,14,12,11,14,12,12,12,12,11,12,14,9,12,12,10,10,14,12,12,24,14,42],
          money: [14,15,17,18,19,20,21,22,23,25,26,27,28,29],
          rows: [
            ["Branch","Branch GSTIN","POS / State","Invoice No","Order No","KOT No","Date","Created Time","Paid Time","Channel","Table","Guest Name","Phone","Tax Regime","Subtotal","Offer Disc","Coupon Code","Coupon Disc","Loyalty Disc","Counter Disc","Total Disc","Packaging","Service Chg","Taxable Value","GST %","CGST","SGST","IGST","Round Off","Invoice Total","Pay Status","Pay Mode","Split Details","Placed By","Items"],
            ...b2cs.map((i) => [
              i.branch_name || "", i.branch_gstin || "", i.state_code || "", i.invoice_no || "", i.order_no || "", i.kot_no || "",
              i.business_date || "", fmtTs(i.created_at), fmtTs(i.paid_at), i.order_type || "dine_in", i.table_number || "",
              i.customer_name || "", i.customer_phone || "", i.tax_regime_snapshot || "regular_5",
              r2(i.subtotal), r2(i.offer_discount), i.coupon_code || "", r2(i.coupon_discount), r2(i.loyalty_discount),
              r2(i.manual_discount), r2(i.total_discount), r2(i.packaging_charge), r2(i.service_charge), r2(i.taxable_value),
              effRate(i), r2(i.cgst), r2(i.sgst), r2(i.igst), r2(i.round_off), r2(i.total),
              i.payment_status || "", i.payment_mode || "", splitDesc(i.payment_splits), i.placed_by_name || "Guest QR", itemDesc(i.cart)
            ])
          ]
        };

        const t13Sheet = {
          name: "Table13_Doc_Summary",
          widths: [22, 28, 20, 20, 14, 12, 12],
          rows: [
            ["Branch","Nature of Document","Sr. No. From","Sr. No. To","Total Issued","Cancelled","Net Issued"],
            ...(rep.table13_docs || []).map((d) => [d.branch_name, d.doc_nature, d.sr_from, d.sr_to, num(d.total_issued), num(d.cancelled), num(d.net_issued)])
          ]
        };

        const dailySheet = {
          name: "Daily_Summary",
          widths: [20,12,10,8,8,8,10,13,11,11,11,11,12,11,11,14,12,12,10,10,14,12,12,12,12,12,12,12,12],
          money: [7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28],
          rows: [
            ["Branch","Date","Orders","B2B","B2CS","NC","Cancelled","Subtotal","Offer Disc","Coupon Disc","Loyalty Disc","Counter Disc","Total Disc","Packaging","Service Chg","Taxable Value","CGST","SGST","IGST","Round Off","Net Revenue","Cash","UPI","Card","Khata/Credit","Dine-In","Takeaway","Delivery","Pickup"],
            ...daily.map((d) => [
              d.branch_name || R.name, d.business_date, num(d.orders_count), num(d.b2b_count), num(d.b2cs_count),
              num(d.nc_count), num(d.cancelled_count), r2(d.subtotal), r2(d.offer_discount), r2(d.coupon_discount),
              r2(d.loyalty_discount), r2(d.manual_discount), r2(d.discount), r2(d.packaging_charge), r2(d.service_charge),
              r2(d.taxable_value), r2(d.cgst), r2(d.sgst), r2(d.igst), r2(d.round_off), r2(d.net_revenue),
              r2(d.cash_total), r2(d.upi_total), r2(d.card_total), r2(d.credit_total),
              r2(d.dine_in_total), r2(d.takeaway_total), r2(d.delivery_total), r2(d.pickup_total)
            ])
          ]
        };

        let sheets;
        if (rep.is_pro === false) {
          sheets = [summarySheet, dailySheet, b2csSheet, b2bSheet, t13Sheet];
        } else {
          const t7Map = new Map();
          b2cs.forEach((i) => {
            const rate = effRate(i);
            const k = `${i.branch_name || ""}|${i.state_code || ""}|${i.tax_regime_snapshot || "regular_5"}|${rate}`;
            const cur = t7Map.get(k) || { branch: i.branch_name || "", pos: i.state_code || "", regime: i.tax_regime_snapshot || "regular_5", rate, count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
            cur.count += 1; cur.taxable += num(i.taxable_value); cur.cgst += num(i.cgst); cur.sgst += num(i.sgst); cur.igst += num(i.igst); cur.total += num(i.total);
            t7Map.set(k, cur);
          });
          const t7Sheet = {
            name: "Table7_B2CS_Ratewise",
            widths: [20, 18, 16, 10, 10, 15, 13, 13, 12, 13, 15],
            money: [5, 6, 7, 8, 9, 10],
            rows: [
              ["Branch","POS / State","Tax Regime","Rate %","Invoices","Taxable Value","CGST","SGST","IGST","Total Tax","Total Value"],
              ...Array.from(t7Map.values()).map((r) => [r.branch, r.pos, r.regime, r.rate + "%", r.count, r2(r.taxable), r2(r.cgst), r2(r.sgst), r2(r.igst), r2(r.cgst + r.sgst + r.igst), r2(r.total)])
            ]
          };
          const t12Map = (s) => {
            const tv = num(s.taxable_value), cg = num(s.cgst), sg = num(s.sgst), ig = num(s.igst);
            return [s.hsn_sac, sacDesc(s.hsn_sac), "NOS", num(s.total_qty), num(s.gst_rate) + "%", r2(tv), r2(cg), r2(sg), r2(ig), r2(cg + sg + ig), r2(tv + cg + sg + ig)];
          };
          const t12Cols = ["HSN/SAC","Description","UQC","Total Qty","Rate %","Taxable Value","CGST","SGST","IGST","Total Tax","Total Value"];
          const t12W = [12, 26, 8, 11, 9, 15, 13, 13, 10, 13, 15];
          const t12Money = [5, 6, 7, 8, 9, 10];
          const sacSheet = {
            name: "SAC_Slab_Summary",
            widths: [18, 12, 11, 15, 13, 13, 11, 11, 15],
            money: [3, 4, 5, 6, 7, 8],
            rows: [
              ["Tax Regime","SAC Code","Invoices","Taxable Value","CGST","SGST","IGST","Round Off","Total Value"],
              ...(rep.sac_summary || []).map((s) => [s.regime || "regular_5", s.sac_code || "996331", num(s.invoice_count), r2(s.taxable_value), r2(s.cgst), r2(s.sgst), r2(s.igst), r2(s.round_off), r2(s.total_value)])
            ]
          };
          const lineRows = [];
          activeSales.forEach((i) => {
            const cart = Array.isArray(i.cart) ? i.cart : [];
            const rawSum = cart.reduce((s, it) => s + num(it.price) * num(it.qty ?? it.quantity, 1), 0);
            const itemsTaxable = Math.max(0, num(i.taxable_value) - num(i.packaging_charge) - num(i.service_charge));
            const supplyType = (i.customer_gstin && i.customer_gstin.length >= 15) ? "B2B" : "B2C";
            const isIgst = num(i.igst) > 0 && (num(i.cgst) + num(i.sgst)) === 0;
            cart.forEach((it) => {
              const qty = num(it.split_qty ?? it.qty ?? it.quantity, 1);
              const origQty = num(it.qty ?? it.quantity, 1);
              const gross = num(it.price, 0) * origQty;
              const unit = qty > 0 ? (gross / qty) : num(it.price, 0);
              const estTaxable = rawSum > 0 ? gross * (itemsTaxable / rawSum) : 0;
              const rate = typeof effectiveGstRate === "function" ? effectiveGstRate(it.gst_rate, i.tax_regime_snapshot || "regular_5", i.default_gst || R.gst) : effRate(i);
              const lineTax = estTaxable * (rate / 100);
              const cg = isIgst ? 0 : Math.round((lineTax / 2) * 100) / 100;
              const sg = isIgst ? 0 : Math.round((lineTax - cg) * 100) / 100;
              const ig = isIgst ? Math.round(lineTax * 100) / 100 : 0;
              lineRows.push([
                i.business_date || "", i.branch_name || "", i.invoice_no || "", i.order_no || "", supplyType,
                i.customer_gstin || "", it.name || "", it.variant || "full", it.sac_code || "996331",
                qty, r2(unit), r2(gross), i.tax_regime_snapshot || "regular_5", rate, r2(estTaxable), cg, sg, ig
              ]);
            });
          });
          const itemSheet = {
            name: "Item_Line_Register",
            widths: [12, 18, 18, 18, 10, 18, 28, 10, 11, 8, 12, 12, 14, 10, 13, 12, 12, 12],
            money: [10, 11, 14, 15, 16, 17],
            rows: [
              ["Date","Branch","Invoice No","Order No","Supply","Buyer GSTIN","Item Name","Variant","HSN/SAC","Qty","Unit Price","Line Gross","Tax Regime","GST %","Est. Taxable","Est. CGST","Est. SGST","Est. IGST"],
              ...lineRows
            ]
          };
          const ncSheet = {
            name: "NC_Complimentary",
            widths: [20, 18, 18, 12, 19, 11, 9, 20, 13, 13, 28, 14, 40],
            money: [9],
            rows: [
              ["Branch","Invoice No","Order No","Date","Created Time","Channel","Table","Guest","Phone","Menu Subtotal","NC Reason","Placed By","Items"],
              ...nc.map((i) => [i.branch_name || "", i.invoice_no || "", i.order_no || "", i.business_date || "", fmtTs(i.created_at), i.order_type || "dine_in", i.table_number || "", i.customer_name || "", i.customer_phone || "", r2(i.subtotal), i.nc_reason || "", i.placed_by_name || "", itemDesc(i.cart)])
            ]
          };
          const cancelSheet = {
            name: "Cancelled_Invoices",
            widths: [20, 18, 18, 12, 19, 11, 9, 20, 13, 13, 13, 28, 40],
            money: [8, 9],
            rows: [
              ["Branch","Invoice No","Order No","Date","Created Time","Channel","Table","Guest","Subtotal","Total","Pay Status","Cancel Reason","Items"],
              ...cancelled.map((i) => [i.branch_name || "", i.invoice_no || "", i.order_no || "", i.business_date || "", fmtTs(i.created_at), i.order_type || "dine_in", i.table_number || "", i.customer_name || "", r2(i.subtotal), r2(i.total), i.payment_status || "", i.cancel_reason || "", itemDesc(i.cart)])
            ]
          };
          sheets = [
            summarySheet,
            { name: "Table12_HSN_B2B", widths: t12W, money: t12Money, rows: [t12Cols, ...(rep.table12_b2b || []).map(t12Map)] },
            { name: "Table12_HSN_B2C", widths: t12W, money: t12Money, rows: [t12Cols, ...(rep.table12_b2c || []).map(t12Map)] },
            t7Sheet,
            t13Sheet,
            b2bSheet,
            b2csSheet,
            sacSheet,
            itemSheet,
            ncSheet,
            cancelSheet,
            dailySheet
          ];
        }
        if (typeof Sheets !== "undefined" && typeof Sheets.downloadXlsx === "function") {
          Sheets.downloadXlsx(sheets, `${rep.is_pro === false ? "GST_Basic" : "GSTR1"}_${R.slug}_${from}_to_${to}.xlsx`);
          showToast(`Exported ${invs.length} records across ${sheets.length} CA sheets!`, "success");
        } else {
          showToast("Excel export helper is not loaded.", "error");
        }
      });
    }

    el.querySelectorAll("[data-v8-split]").forEach((btn) => {
      btn.addEventListener("click", () => splitBillDialog(btn.dataset.v8Split));
    });

    el.querySelectorAll("[data-v8-settle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const o = unpaidAll.find((x) => x.id === btn.dataset.v8Settle);
        if (o) openSettleDialog(o);
      });
    });

    el.querySelectorAll("[data-v8-loy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await openLoyaltyOtpDialog({
          orderId: btn.dataset.v8Loy,
          phone: btn.dataset.v8Phone || "",
          customerName: btn.dataset.v8Name || "",
          onDone: async () => {
            if (typeof refreshLive === "function") await refreshLive();
            else renderGstPage({ useCache: true, liveTick: true });
          }
        });
      });
    });

    el.querySelectorAll("[data-v8-provisional]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const o = unpaidAll.find((x) => x.id === btn.dataset.v8Provisional);
        if (!o) return;
        try {
          const rep = await rpc("v8_record_bill_reprint", { p_restaurant: R.id, p_order_id: o.id });
          if (rep && rep.bill_reprints != null) o.bill_reprints = rep.bill_reprints;
        } catch (_) {}
        printV8GstBill(typeof consolidatedTableBill === "function" ? consolidatedTableBill(o) : o);
      });
    });

    const khNew = document.getElementById("v8KhataNewBtn");
    if (khNew) khNew.addEventListener("click", async () => {
      if (!hasPro()) {
        await openUpgradeModal("Khata Credit Ledger", "Manage regular & corporate credit accounts with credit limits and cash/UPI recovery inside Growth Pro (₹899/mo).");
        return;
      }
      let name = "", phone = "", company = "", gstin = "", limit = 0;
      const res = await Dialog.open({
        title: "New Khata / Corporate Credit Account",
        body: `<label class="dlgLabel">Account Name *</label><input id="khName" class="dlgInput" maxlength="80" placeholder="e.g. Sharma Traders / Rahul Office">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
            <div><label class="dlgLabel">Mobile (10-digit)</label><input id="khPhone" class="dlgInput" maxlength="10"></div>
            <div><label class="dlgLabel">Credit Limit (₹, 0=none)</label><input id="khLimit" class="dlgInput" type="number" min="0" value="0"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
            <div><label class="dlgLabel">Company Legal Name</label><input id="khComp" class="dlgInput" maxlength="80"></div>
            <div><label class="dlgLabel">GSTIN (optional)</label><input id="khGstin" class="dlgInput" maxlength="15" style="text-transform:uppercase;"></div>
          </div>`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Create Account", kind: "primaryButton" }],
        onClick(bid) {
          if (bid !== "save") return;
          name = String(document.getElementById("khName").value || "").trim();
          if (name.length < 2) return { error: "Account name is required." };
          phone = String(document.getElementById("khPhone").value || "").replace(/\D/g, "").slice(0, 10);
          company = String(document.getElementById("khComp").value || "").trim();
          gstin = String(document.getElementById("khGstin").value || "").trim().toUpperCase();
          if (gstin && typeof isValidGstin === "function" && !isValidGstin(gstin)) return { error: "Enter valid 15-char GSTIN or leave blank." };
          limit = Math.max(0, num(document.getElementById("khLimit").value, 0));
        }
      });
      if (res !== "save") return;
      try {
        await rpc("v8_khata", { p_restaurant: R.id, p_action: "create_account", p_payload: { name, phone, company, gstin, credit_limit: limit } });
        GST_KHATAS_TS = 0;
        showToast("Khata account created!", "success");
        renderGstPage({ useCache: true });
      } catch (e) { showToast((e && e.message) || "Failed to create account.", "error"); }
    });

    el.querySelectorAll("[data-kh-pay]").forEach((btn) => btn.addEventListener("click", async () => {
      const k = khatas.find((x) => x.id === btn.dataset.khPay);
      if (!k) return;
      let amt = num(k.balance_due), mode = "UPI", notes = "";
      const res = await Dialog.open({
        title: `Collect Khata Payment — ${k.name}`,
        body: `<p class="dlgText">Pending Balance: <b>${esc(money(k.balance_due))}</b></p>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><label class="dlgLabel">Amount Received (₹) *</label><input id="khPayAmt" class="dlgInput" type="number" min="1" max="${num(k.balance_due)}" step="0.5" value="${num(k.balance_due)}"></div>
            <div><label class="dlgLabel">Mode</label><select id="khPayMode" class="dlgInput"><option value="UPI">UPI</option><option value="Cash">Cash</option><option value="Card">Card</option><option value="Bank">Bank Transfer</option></select></div>
          </div>
          <label class="dlgLabel" style="margin-top:8px;display:block;">Reference / Notes</label><input id="khPayNote" class="dlgInput" maxlength="120" placeholder="Txn ID / receipt note">`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Record Payment", kind: "primaryButton" }],
        onClick(bid) {
          if (bid !== "save") return;
          amt = num(document.getElementById("khPayAmt").value, 0);
          if (amt <= 0 || amt > num(k.balance_due)) return { error: "Amount must be between ₹1 and pending balance." };
          mode = document.getElementById("khPayMode").value;
          notes = String(document.getElementById("khPayNote").value || "").trim();
        }
      });
      if (res !== "save") return;
      try {
        await rpc("v8_khata", { p_restaurant: R.id, p_action: "collect_payment", p_payload: { khata_id: k.id, amount: amt, mode, notes } });
        GST_KHATAS_TS = 0;
        showToast(`Recorded ${money(amt)} from ${k.name}!`, "success");
        renderGstPage({ useCache: true });
      } catch (e) { showToast((e && e.message) || "Payment failed.", "error"); }
    }));

    el.querySelectorAll("[data-kh-ledger]").forEach((btn) => btn.addEventListener("click", async () => {
      const k = khatas.find((x) => x.id === btn.dataset.khLedger);
      if (!k) return;
      try {
        const res = await rpc("v8_khata", { p_restaurant: R.id, p_action: "ledger", p_payload: { khata_id: k.id } });
        const txns = (res && res.txns) || [];
        await Dialog.open({
          title: `Khata Ledger — ${k.name} (Due: ${money(k.balance_due)})`,
          body: txns.length ? `<div style="max-height:300px;overflow-y:auto;"><table style="width:100%;font-size:12px;border-collapse:collapse;">
            <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:5px;">Date</th><th>Type</th><th>Mode</th><th style="text-align:right;">Amount</th><th>Notes</th></tr></thead>
            <tbody>${txns.map((t) => `<tr style="border-bottom:1px solid var(--border);"><td style="padding:5px;">${esc(fmtDateTime(t.created_at))}</td><td>${t.txn_type === "debit" ? '<span style="color:#b45309;font-weight:700;">Bill Debit</span>' : '<span style="color:#15803d;font-weight:700;">Paid</span>'}</td><td>${esc(t.payment_mode)}</td><td style="text-align:right;">${money(t.amount)}</td><td>${esc(t.notes)}</td></tr>`).join("")}</tbody>
          </table></div>` : `<p class="dlgText">No transactions yet.</p>`,
          buttons: [{ id: "ok", label: "Close", kind: "primaryButton" }]
        });
      } catch (e) { showToast((e && e.message) || "Could not load ledger.", "error"); }
    }));
  }

  function printV8GstBill(o) {
    if (!o) return;
    const cur = (typeof R !== "undefined" && R && R.currency) ? R.currency : "₹";
    const regime = o.tax_regime_snapshot || V8_META.tax_regime || "regular_5";
    const isOfflinePend = !!o._offlinePending;
    const isOfflineSettledPend = !!o._offlineSettledPending;
    const isNcBill = !!(o.is_nc || o.payment_status === "NC");
    const isCredit = !isNcBill && (o.payment_status === "Credit" || o.payment_mode === "Khata");
    const invNo = (isOfflinePend || isOfflineSettledPend) ? "" : (o.fy_invoice_no || (o.payment_status === "Paid" || isCredit ? o.invoice_no : ""));
    const title = isOfflinePend ? "PROVISIONAL OFFLINE BILL (SYNC PENDING)" : isOfflineSettledPend ? "OFFLINE SETTLEMENT SLIP (SYNC PENDING)" : isNcBill ? "COMPLIMENTARY RECEIPT (NC)" : !invNo ? (isCredit ? "CREDIT CHALLAN" : "PROVISIONAL BILL") : regime === "composition" ? "BILL OF SUPPLY (COMPOSITION)" : regime === "unregistered" ? "CASH MEMO" : (isCredit ? "TAX INVOICE (CREDIT / KHATA)" : "TAX INVOICE");
    const sub = num(o.subtotal), disc = num(o.discount), cpDisc = num(o.coupon_discount), loyDisc = num(o.loyalty_discount), manDisc = num(o.manual_discount);
    const pkg = num(o.packaging_charge), svc = num(o.service_charge);
    const taxable = o.taxable_value !== undefined && o.taxable_value !== null && num(o.taxable_value) >= 0 && (o.fy_invoice_no || cpDisc > 0 || loyDisc > 0 || manDisc > 0 || isNcBill)
      ? num(o.taxable_value) : Math.max(0, sub - disc - cpDisc - loyDisc - manDisc + pkg + svc);
    const hasGstin = !!(V8_META.gstin || R.gstin);
    const isIgst = num(o.igst) > 0 && num(o.cgst) === 0;
    const cgst = isIgst ? 0 : (num(o.cgst) > 0 ? num(o.cgst) : Number((num(o.gst) / 2).toFixed(2)));
    const sgst = isIgst ? 0 : (num(o.sgst) > 0 ? num(o.sgst) : Number((num(o.gst) - cgst).toFixed(2)));
    const igst = isIgst ? num(o.igst) : 0;
    const slabs = typeof gstSlabRows === "function" ? gstSlabRows(o, regime, R.gst) : [];
    const fallbackRate = slabs[0]?.rate || (regime === "specified_18" ? 18 : num(R.gst, 5));
    const taxLinesHtml = num(o.gst) > 0
      ? (isIgst
          ? `<div style="display:flex;justify-content:space-between;"><span>IGST @${fallbackRate}%</span><span>${igst.toFixed(2)}</span></div>`
          : !hasGstin
          ? `<div style="display:flex;justify-content:space-between;"><span>GST @${fallbackRate}%</span><span>${num(o.gst).toFixed(2)}</span></div>`
          : (slabs.length > 1
              ? slabs.map((s) => `<div style="display:flex;justify-content:space-between;"><span>CGST @${s.rate / 2}% (on ${esc(cur)}${s.taxable.toFixed(0)})</span><span>${s.cgst.toFixed(2)}</span></div><div style="display:flex;justify-content:space-between;"><span>SGST @${s.rate / 2}%</span><span>${s.sgst.toFixed(2)}</span></div>`).join("")
              : `<div style="display:flex;justify-content:space-between;"><span>CGST @${fallbackRate / 2}%</span><span>${cgst.toFixed(2)}</span></div><div style="display:flex;justify-content:space-between;"><span>SGST @${fallbackRate / 2}%</span><span>${sgst.toFixed(2)}</span></div>`))
      : "";
    const upiId = R.upi || R.upi_id || "";
    const isUnpaid = (o.payment_status || "Unpaid") === "Unpaid";
    const upiUri = (isUnpaid && upiId && !isNcBill && num(o.total) > 0) ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(R.name)}&am=${num(o.total).toFixed(2)}&cu=INR&tn=${encodeURIComponent(invNo || o.order_no)}` : "";
    const renderQr = (typeof QR !== "undefined" && typeof QR.svg === "function") ? (u) => { try { return QR.svg(u, { border: 2 }); } catch (_) { return ""; } } : (typeof qrSvg === "function" ? (u) => { try { return qrSvg(u); } catch (_) { return ""; } } : null);
    const qrSvgStr = (upiUri && renderQr) ? renderQr(upiUri) : "";
    const qrBlock = qrSvgStr ? `<div class="upiQrBlock" data-upi="${esc(upiUri)}" style="text-align:center;margin-top:8px;"><div style="width:120px;margin:0 auto;">${qrSvgStr}</div><div style="font-size:10px;font-weight:700;">Scan &amp; Pay ${esc(money(o.total))} via UPI</div></div>` : "";
    const hasAdj = disc > 0 || cpDisc > 0 || loyDisc > 0 || manDisc > 0 || pkg > 0 || svc > 0;
    const reprints = num(o.bill_reprints, 0);
    const bodyHtml = `<div style="font-family:monospace;font-size:12px;max-width:74mm;margin:0 auto;color:#000;">
      <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
        ${reprints > 1 ? `<div style="font-size:11px;font-weight:900;">*** DUPLICATE COPY (#${reprints}) ***</div>` : ""}
        <div style="font-size:15px;font-weight:900;">${esc(R.name)}</div>
        ${R.address ? `<div style="font-size:10px;">${esc(R.address)}</div>` : ""}
        ${(V8_META.gstin || R.gstin) ? `<div style="font-size:10.5px;font-weight:700;">GSTIN: ${esc(V8_META.gstin || R.gstin)}</div>` : ""}
        ${V8_META.fssai_no ? `<div style="font-size:10.5px;">FSSAI Lic: ${esc(V8_META.fssai_no)}</div>` : ""}
        <div style="font-size:11px;font-weight:900;margin-top:4px;">${title}</div>
      </div>
      <div style="font-size:11px;margin-bottom:6px;">
        <div><strong>${invNo ? "Invoice:" : "Order:"}</strong> ${esc(invNo || o.order_no)} | <strong>${o.order_type === "delivery" ? "Delivery" : o.order_type === "pickup" ? "Self-Pickup" : o.order_type === "takeaway" ? "Takeaway" : "Table " + esc(o.table_number)}</strong></div>
        ${invNo && o.order_no && invNo !== o.order_no ? `<div><strong>Order:</strong> ${esc(o.order_no)}</div>` : ""}
        ${o.created_at ? `<div><strong>Date:</strong> ${esc(typeof fmtStamp === "function" ? fmtStamp(o.created_at) : fmtDateTime(o.created_at))}</div>` : ""}
        <div><strong>Guest:</strong> ${esc(o.customer_name)}${o.customer_phone ? " (" + esc(o.customer_phone) + ")" : ""}</div>
        ${o.delivery_address ? `<div><strong>Address:</strong> ${esc(o.delivery_address)}</div>` : ""}
        ${o.customer_gstin ? `<div><strong>Buyer GSTIN:</strong> ${esc(o.customer_gstin)} ${esc(o.customer_legal_name || "")}</div>` : ""}
        ${V8_META.state_code ? `<div><strong>POS (Sec 12(4) IGST):</strong> ${esc(V8_META.state_code)}</div>` : ""}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:11px;border-top:1px dashed #000;border-bottom:1px dashed #000;">
        <thead><tr><th style="text-align:left;">Item (HSN/SAC)</th><th>Qty</th><th style="text-align:right;">Amt</th></tr></thead>
        <tbody>${(o.cart || []).map((i) => { const qty = num(i.qty ?? i.quantity, 1); const unit = num(i.original_price ?? i.price); const amt = num(i.total ?? (unit * qty)); return `<tr><td>${esc(i.name)}${i.sac_code && i.sac_code !== "996331" ? " [" + esc(i.sac_code) + "]" : ""}</td><td style="text-align:center;">${esc(qty)}</td><td style="text-align:right;">${amt.toFixed(2)}</td></tr>`; }).join("")}</tbody>
      </table>
      <div style="margin-top:6px;font-size:11px;">
        <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${sub.toFixed(2)}</span></div>
        ${disc > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Menu Offers</span><span>-${disc.toFixed(2)}</span></div>` : ""}
        ${cpDisc > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Coupon (${esc(o.coupon_code || "PROMO")})</span><span>-${cpDisc.toFixed(2)}</span></div>` : ""}
        ${loyDisc > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Loyalty (${num(o.loyalty_points_used, 0)} pts)</span><span>-${loyDisc.toFixed(2)}</span></div>` : ""}
        ${manDisc > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Counter Disc${o.manual_discount_reason ? " (" + esc(o.manual_discount_reason) + ")" : ""}</span><span>-${manDisc.toFixed(2)}</span></div>` : ""}
        ${pkg > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Packaging</span><span>${pkg.toFixed(2)}</span></div>` : ""}
        ${svc > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Service Charge</span><span>${svc.toFixed(2)}</span></div>` : ""}
        ${hasAdj && !isNcBill ? `<div style="display:flex;justify-content:space-between;"><span>Taxable Value</span><span>${taxable.toFixed(2)}</span></div>` : ""}
        ${taxLinesHtml}
        ${Math.abs(num(o.round_off)) >= 0.005 ? `<div style="display:flex;justify-content:space-between;"><span>Round Off</span><span>${(num(o.round_off) > 0 ? "+" : "") + num(o.round_off).toFixed(2)}</span></div>` : ""}
        <div style="display:flex;justify-content:space-between;font-size:14px;font-weight:900;border-top:1px dashed #000;margin-top:4px;padding-top:4px;"><span>TOTAL</span><span>${isNcBill ? esc(cur + "0.00 (NC)") : esc(money(o.total))}</span></div>
      </div>
      ${isNcBill ? `<div style="text-align:center;font-size:11px;font-weight:700;margin-top:4px;border:1px solid #000;padding:2px;">COMPLIMENTARY (NC)</div>` : isCredit ? `<div style="text-align:center;font-size:11px;font-weight:700;margin-top:4px;border:1px solid #000;padding:2px;">PAYMENT: CREDIT / KHATA</div>` : o.payment_status === "Paid" ? `<div style="text-align:center;font-size:11px;font-weight:700;margin-top:4px;border:1px solid #000;padding:2px;">PAID (${esc(o.payment_mode || "Paid")})</div>` : ""}
      ${(isOfflinePend || isOfflineSettledPend) ? `<div style="text-align:center;font-size:10px;font-weight:700;margin-top:4px;border:1px dashed #000;padding:3px;">OFFLINE SLIP &bull; GST INVOICE # ISSUED ON CLOUD SYNC</div>` : ""}
      ${qrBlock}
    </div>`;
    if (typeof printHtml === "function") {
      const fullDoc = typeof docHtml === "function" ? docHtml("Bill " + (invNo || o.order_no), "@page{margin:4mm}body{margin:0;color:#000}", bodyHtml) : bodyHtml;
      printHtml(fullDoc);
    }
  }

  async function openLoyaltyOtpDialog(opts) {
    if (!hasPro()) {
      await openUpgradeModal("WhatsApp OTP Loyalty", "Reward repeat guests with verified OTP loyalty points inside Growth Pro (₹899/mo).");
      return;
    }
    opts = opts || {};
    let phone = String(opts.phone || "").replace(/\D/g, "").slice(-10);
    let ptsWanted = 0;
    const step1 = await Dialog.open({
      title: "Redeem Loyalty Points (WhatsApp OTP)",
      body: `<p class="dlgText">Counter / Owner verification. An OTP will be generated and sent via WhatsApp to the customer's phone.</p>
        ${opts.customerName ? `<p class="dlgText small">Guest: <b>${esc(opts.customerName)}</b></p>` : ""}
        <label for="v8OtpPhone">Customer 10-digit Mobile *</label>
        <input id="v8OtpPhone" class="dlgInput" type="tel" maxlength="10" value="${esc(phone)}" placeholder="98XXXXXXXX">
        <label for="v8OtpPts" style="margin-top:10px;display:block;">Points to Redeem (leave 0 for max allowed)</label>
        <input id="v8OtpPts" class="dlgInput" type="number" min="0" value="0">`,
      buttons: [{ id: "cancel", label: "Cancel" }, { id: "gen", label: "Generate WhatsApp OTP", kind: "primaryButton" }],
      onClick(btnId) {
        if (btnId !== "gen") return;
        phone = String(document.getElementById("v8OtpPhone").value || "").replace(/\D/g, "").slice(-10);
        if (phone.length !== 10) return { error: "Enter a valid 10-digit mobile number." };
        ptsWanted = Math.max(0, Math.floor(num(document.getElementById("v8OtpPts").value, 0)));
      }
    });
    if (step1 !== "gen") return;

    let ch;
    try {
      ch = await rpc("v8_request_loyalty_otp", {
        p_restaurant: R.id, p_order_id: opts.orderId || null, p_phone: phone, p_points: ptsWanted
      });
    } catch (e) {
      showToast((e && e.message) || "Failed to generate OTP.", "error");
      return;
    }
    if (!ch || !ch.ok) { showToast((ch && ch.message) || "Could not start loyalty OTP.", "error"); return; }

    const waPhone = normalizeWhatsApp(ch.phone) || ("91" + ch.phone);
    const waText = encodeURIComponent(`Your ${R.name} loyalty redemption OTP is ${ch.otp}. Redeem ${ch.redeem_points} points (save ₹${ch.discount_value}) on Table ${ch.table_number} (${ch.order_no}). Valid for 5 minutes.`);
    const waUrl = `https://wa.me/${waPhone}?text=${waText}`;

    const step2 = await Dialog.open({
      title: `Verify OTP — ${ch.customer_name}`,
      body: `<p class="dlgText">Order <b>#${esc(ch.order_no)}</b> (Table ${esc(ch.table_number)})<br>
        Available: <b>${ch.available_points} pts</b> &middot; Redeeming: <b>${ch.redeem_points} pts (-₹${ch.discount_value})</b></p>
        <div style="margin:10px 0 12px;">
          <a class="primaryButton" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none;background:#25d366;color:#05070f;" href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer">
            <i class="fa-brands fa-whatsapp"></i> Send OTP to Customer on WhatsApp
          </a>
        </div>
        <label for="v8VerifyOtpCode">Enter 6-digit OTP shared by customer *</label>
        <input id="v8VerifyOtpCode" class="dlgInput" type="text" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="off">`,
      buttons: [{ id: "cancel", label: "Cancel" }, { id: "verify", label: "Verify & Redeem", kind: "primaryButton" }],
      async onClick(btnId) {
        if (btnId !== "verify") return;
        const code = String(document.getElementById("v8VerifyOtpCode").value || "").trim();
        if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit OTP." };
        try {
          const vr = await rpc("v8_verify_redeem_loyalty_otp", { p_restaurant: R.id, p_challenge_id: ch.challenge_id, p_otp: code });
          if (!vr || !vr.ok) return { error: (vr && vr.message) || "Invalid OTP." };
          showToast(vr.message || "Loyalty points redeemed!", "success");
          if (typeof opts.onDone === "function") await opts.onDone(vr);
        } catch (err) {
          return { error: (err && err.message) || "Verification failed." };
        }
      }
    });
    return step2;
  }

  // --- PRO SETTLEMENT, ORDER EDIT, TABLE TRANSFER, SPLIT BILL ---
  async function openSettleDialog(o, opts) {
    if (!o || (typeof canBill === "function" && !canBill())) return;
    if (o._offlinePending || String(o.id || "").startsWith("offline-")) {
      showToast("Order " + (o.order_no || "Offline") + " is queued offline pending sync — connect to internet to issue final GST Invoice. Printing provisional slip.", "info", 5000);
      printV8GstBill(o);
      return;
    }
    opts = opts || {};
    await loadV8Meta();
    const activeSt = typeof ACTIVE_STATUSES !== "undefined" ? ACTIVE_STATUSES : ["Pending", "Preparing", "Ready", "Served"];
    const orders = typeof S !== "undefined" && Array.isArray(S.orders) ? S.orders : [];
    const isDineIn = (o.order_type || "dine_in") === "dine_in";
    const tableOpen = o.split_locked || !isDineIn
      ? [o]
      : orders.filter((x) => x.table_number === o.table_number && (x.order_type || "dine_in") === "dine_in" && activeSt.includes(x.status) && x.payment_status === "Unpaid" && !x.split_locked);
    const unserved = tableOpen.filter((x) => x.status !== "Served");
    const hasInKitchen = tableOpen.some((x) => ["Pending", "Preparing", "Ready"].includes(x.status));
    let settleAll = true;
    if (!opts.keepKitchenActive && !o.split_locked && isDineIn && tableOpen.length > 1 && unserved.length > 0) {
      const okMerge = await Dialog.confirm(
        `Table ${o.table_number} has ${unserved.length} order(s) not marked Served (${unserved.map((u) => u.order_no + ": " + u.status).join(", ")}). Merge & settle ALL ${tableOpen.length} open orders together?`,
        { title: "Settle Table " + o.table_number, confirmText: "Merge & Settle All" }
      );
      if (!okMerge) return;
      settleAll = true;
    }
    const khataCached = GST_KHATAS_RID === R.id && GST_KHATAS_TS && (Date.now() - GST_KHATAS_TS) < 60000;
    const khatas = khataCached
      ? GST_KHATAS
      : await rpc("v8_khata", { p_restaurant: R.id, p_action: "list" }).then((k) => { GST_KHATAS = (k && k.accounts) || []; GST_KHATAS_TS = Date.now(); GST_KHATAS_RID = R.id; return GST_KHATAS; }).catch(() => []);
    const merged = (!o.split_locked && isDineIn && tableOpen.length > 1 && typeof consolidatedTableBill === "function") ? consolidatedTableBill(o) : o;
    const totAmt = num(merged.total, num(o.total));
    const svcAmt = num(merged.service_charge, 0);
    const prevManDisc = num(merged.manual_discount, 0);
    const preTaxItemsNet = Math.max(0, num(merged.subtotal, num(o.subtotal)) - num(merged.discount, num(o.discount)) - num(merged.coupon_discount, num(o.coupon_discount)) - num(merged.loyalty_discount, num(o.loyalty_discount)) - prevManDisc);
    const ch = typeof channelBadge === "function" ? channelBadge(o) : "";

    const isPro = hasPro();
    const loyActive = !!(isPro && V8_META.loyalty_enabled);
    const proPill = proPillHtml();
    let mode = "UPI", discKind = "flat", discInput = 0, manDisc = 0, manReason = "", curEstNet = totAmt;
    let splitC = Math.round((totAmt * 100) / 2) / 100, splitU = Math.max(0, Math.round((totAmt - splitC) * 100) / 100), splitCard = 0;
    let isNc = false, ncReason = "", gstin = o.customer_gstin || "", legal = o.customer_legal_name || "", removeSvc = false, keepKitchen = !!(opts.keepKitchenActive || (!isDineIn && hasInKitchen)), khataId = khatas[0] ? khatas[0].id : "";

    const action = await Dialog.open({
      title: `${isPro ? "Pro Settle" : "Settle Bill"} — ${!isDineIn ? (o.order_type || "takeaway").toUpperCase() : "Table " + o.table_number} (${merged.order_no || o.order_no})`,
      wide: true,
      body: `
        <div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:6px;">${ch} <span>${tableOpen.length > 1 ? tableOpen.length + " merged orders" : "1 order"}</span></div>
            ${prevManDisc > 0 ? `<div style="font-size:11px;color:#b45309;font-weight:600;">Already has -${esc(money(prevManDisc))} counter discount</div>` : ""}
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;color:var(--muted,#57534e);">Net Payable</div>
            <strong id="v8SettleNet" style="font-size:20px;color:var(--accent,#9a6b2f);">${esc(money(totAmt))}</strong>
          </div>
        </div>
        <label class="dlgLabel">Payment Mode</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px;" id="v8SettleModes">
          ${["UPI", "Cash", "Card", "Split", "Khata", "NC"].map((m) => `<button type="button" class="${m === "UPI" ? "primaryButton" : "secondaryButton"}" style="padding:6px 12px;font-size:12.5px;" data-smode="${m}">${m === "NC" ? `Complimentary (NC)${proPill}` : m === "Khata" ? `Khata (Credit)${proPill}` : m}</button>`).join("")}
        </div>
        <div id="v8CashTendBox" style="display:none;margin-bottom:10px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="flex:1;min-width:150px;"><label class="dlgLabel">Cash Received / Tendered (&#8377;)</label><input id="v8CashTend" class="dlgInput" type="number" min="0" step="1" value="${Math.ceil(totAmt)}"></div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:16px;">
              <button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11px;" data-tend="exact">Exact</button>
              <button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11px;" data-tend="500">&#8377;500</button>
              <button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11px;" data-tend="1000">&#8377;1000</button>
              <button type="button" class="secondaryButton" style="padding:4px 8px;font-size:11px;" data-tend="2000">&#8377;2000</button>
            </div>
          </div>
          <div id="v8CashChange" style="margin-top:6px;font-size:13px;font-weight:700;color:#15803d;">Return Change: ${esc(money(Math.max(0, Math.ceil(totAmt) - totAmt)))}</div>
        </div>
        <div id="v8SplitBox" style="display:none;margin-bottom:10px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
            <div><label class="dlgLabel">Cash (&#8377;)</label><input id="v8SpCash" class="dlgInput" type="number" min="0" step="0.5" value="${splitC}"></div>
            <div><label class="dlgLabel">UPI (&#8377;)</label><input id="v8SpUpi" class="dlgInput" type="number" min="0" step="0.5" value="${splitU}"></div>
            <div><label class="dlgLabel">Card (&#8377;)</label><input id="v8SpCard" class="dlgInput" type="number" min="0" step="0.5" value="0"></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:12px;">
            <span id="v8SpStatus">Sum: ${esc(money(totAmt))}</span>
            <button type="button" class="secondaryButton" style="padding:3px 8px;font-size:11px;" id="v8Sp50Btn">50/50 Cash+UPI</button>
          </div>
        </div>
        <div id="v8KhataBox" style="display:none;margin-bottom:10px;">
          <label class="dlgLabel">Select Khata / Credit Account *</label>
          ${khatas.length ? `<select id="v8KhataSel" class="dlgInput">${khatas.map((k) => `<option value="${esc(k.id)}">${esc(k.name)}${k.company ? " (" + esc(k.company) + ")" : ""} &mdash; Due ${esc(money(k.balance_due))}</option>`).join("")}</select>` : `<div style="font-size:12px;color:#dc2626;">No Khata accounts yet. Create one in Billing &amp; Shift &rarr; Khata Accounts first.</div>`}
        </div>
        <div id="v8NcBox" style="display:none;margin-bottom:10px;">
          <label class="dlgLabel">NC Reason *</label>
          <input id="v8NcWhy" class="dlgInput" maxlength="200" placeholder="Owner / VIP / Kitchen mistake">
        </div>
        <div style="display:grid;grid-template-columns:0.8fr 1fr 1.6fr;gap:8px;margin-bottom:10px;">
          <div><label class="dlgLabel">Disc Type</label><select id="v8DiscKind" class="dlgInput" ${isPro ? "" : "disabled"}><option value="flat">Flat &#8377;</option><option value="pct">Percent %</option></select></div>
          <div><label class="dlgLabel">Extra Disc${proPill}</label><input id="v8ManDisc" class="dlgInput" type="number" min="0" step="1" value="0" ${isPro ? "" : 'readonly placeholder="Pro ₹899"'}></div>
          <div><label class="dlgLabel">Discount Reason</label><input id="v8ManWhy" class="dlgInput" maxlength="100" value="" placeholder="${isPro ? "Required if disc &gt; 0" : "Growth Pro feature"}" ${isPro ? "" : "readonly"}></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <div><label class="dlgLabel">Buyer GSTIN (B2B optional)</label><input id="v8BuyerGstin" class="dlgInput" maxlength="15" value="${esc(gstin)}" placeholder="15-char GSTIN" style="text-transform:uppercase;"></div>
          <div><label class="dlgLabel">Buyer Legal Name</label><input id="v8BuyerLegal" class="dlgInput" maxlength="100" value="${esc(legal)}" placeholder="Company name"></div>
        </div>
        ${svcAmt > 0 ? `<label style="display:flex;gap:8px;align-items:center;font-size:12.5px;margin-top:6px;"><input type="checkbox" id="v8RmSvc"> Waive Service Charge (${esc(money(svcAmt))})</label>` : ""}
        ${hasInKitchen ? `<label style="display:flex;gap:8px;align-items:center;font-size:12.5px;margin-top:6px;"><input type="checkbox" id="v8KeepKds" ${keepKitchen ? "checked" : ""}> Keep KOT active in Kitchen Display &amp; QSR TV until cooked</label>` : ""}`,
      buttons: [
        ...(loyActive ? [{ id: "loyalty", label: "Redeem Loyalty OTP", kind: "secondaryButton" }] : []),
        { id: "cancel", label: "Cancel" },
        { id: "settle", label: "Confirm & Print Bill", kind: "primaryButton" }
      ],
      onOpen() {
        const calcDisc = () => {
          const k = document.getElementById("v8DiscKind").value;
          const v = Math.max(0, num(document.getElementById("v8ManDisc").value, 0));
          const base = preTaxItemsNet;
          return k === "pct" ? Math.round((base * Math.min(100, v)) / 100) : Math.min(base, v);
        };
        const estNet = () => {
          if (isNc) return 0;
          const dAmt = calcDisc();
          const rmSvc = !!(document.getElementById("v8RmSvc")?.checked);
          if (tableOpen.length <= 1 && dAmt === 0 && !rmSvc) return totAmt;
          if (typeof calcTotals === "function" && Array.isArray(merged.cart) && merged.cart.length) {
            const lines = merged.cart.map((it) => ({
              qty: num(it.qty ?? it.quantity, 1),
              base: num(it.original_price ?? it.price, 0),
              price: num(it.price, 0),
              gstRate: it.gst_rate
            }));
            const basePkg = num(merged.packaging_charge, num(o.packaging_charge, 0));
            const useSplitPkg = !!o.split_locked;
            const oType = merged.order_type || o.order_type || "dine_in";
            const sim = calcTotals(lines, num(R.gst, 5), {
              couponDiscount: num(merged.coupon_discount, num(o.coupon_discount, 0)),
              loyaltyDiscount: num(merged.loyalty_discount, num(o.loyalty_discount, 0)),
              manualDiscount: prevManDisc + dAmt,
              orderType: oType,
              pkgType: useSplitPkg ? (basePkg > 0 ? "flat" : "none") : (V8_META.packaging_charge_type || "none"),
              pkgAmt: useSplitPkg ? basePkg : num(V8_META.packaging_charge, 0),
              svcPct: (oType === "dine_in" && !rmSvc) ? num(V8_META.service_charge_percent, 0) : 0,
              taxRegime: merged.tax_regime_snapshot || V8_META.tax_regime || "regular_5"
            });
            return Math.max(0, sim.total);
          }
          const rm = rmSvc ? svcAmt : 0;
          return Math.max(0, Math.round((totAmt - dAmt - rm) * 100) / 100);
        };
        const syncLive = () => {
          const net = estNet();
          curEstNet = net;
          const netEl = document.getElementById("v8SettleNet");
          if (netEl) netEl.textContent = isNc ? ((typeof R !== "undefined" && R && R.currency ? R.currency : "₹") + "0.00 (NC)") : money(net);
          const tendEl = document.getElementById("v8CashTend"), chEl = document.getElementById("v8CashChange");
          if (tendEl && chEl) {
            const diff = num(tendEl.value, 0) - net;
            chEl.textContent = diff >= 0 ? `Return Change: ${money(diff)}` : `Short by: ${money(Math.abs(diff))}`;
            chEl.style.color = diff >= 0 ? "#15803d" : "#dc2626";
          }
          const c = Math.max(0, num(document.getElementById("v8SpCash")?.value, 0));
          const u = Math.max(0, num(document.getElementById("v8SpUpi")?.value, 0));
          const cd = Math.max(0, num(document.getElementById("v8SpCard")?.value, 0));
          const spSt = document.getElementById("v8SpStatus");
          if (spSt) {
            const diff = Math.round((c + u + cd - net) * 100) / 100;
            spSt.textContent = diff === 0 ? `Matched: ${money(net)}` : `Sum: ${money(c + u + cd)} (Remaining: ${money(net - (c + u + cd))})`;
            spSt.style.color = Math.abs(diff) < 1 ? "#15803d" : "#b45309";
          }
        };
        const modeWrap = document.getElementById("v8SettleModes");
        if (modeWrap) modeWrap.addEventListener("click", (ev) => {
          const btn = ev.target.closest("[data-smode]");
          if (!btn) return;
          const reqMode = btn.dataset.smode;
          if (!isPro && (reqMode === "Khata" || reqMode === "NC")) {
            showToast(`${reqMode === "NC" ? "Complimentary (NC) bills" : "Khata Credit Ledger"} require Growth Pro (₹899/mo).`, "info", 4000);
            return;
          }
          mode = reqMode;
          isNc = mode === "NC";
          modeWrap.querySelectorAll("[data-smode]").forEach((b) => { b.className = b === btn ? "primaryButton" : "secondaryButton"; });
          document.getElementById("v8CashTendBox").style.display = mode === "Cash" ? "block" : "none";
          document.getElementById("v8SplitBox").style.display = mode === "Split" ? "block" : "none";
          document.getElementById("v8KhataBox").style.display = mode === "Khata" ? "block" : "none";
          document.getElementById("v8NcBox").style.display = isNc ? "block" : "none";
          syncLive();
        });
        if (!isPro) {
          const mdEl = document.getElementById("v8ManDisc");
          if (mdEl) mdEl.addEventListener("click", () => { showToast("Counter Discounts require Growth Pro (₹899/mo).", "info", 3500); });
        }
        document.querySelectorAll("[data-tend]").forEach((b) => b.addEventListener("click", () => {
          const tIn = document.getElementById("v8CashTend");
          if (tIn) tIn.value = b.dataset.tend === "exact" ? estNet().toFixed(2) : b.dataset.tend;
          syncLive();
        }));
        const sp50 = document.getElementById("v8Sp50Btn");
        if (sp50) sp50.addEventListener("click", () => {
          const net = estNet(), h = Math.round(net / 2);
          document.getElementById("v8SpCash").value = h;
          document.getElementById("v8SpUpi").value = Math.max(0, Math.round((net - h) * 100) / 100);
          document.getElementById("v8SpCard").value = 0;
          syncLive();
        });
        ["v8DiscKind", "v8ManDisc", "v8RmSvc", "v8CashTend", "v8SpCash", "v8SpUpi", "v8SpCard"].forEach((id) => {
          const x = document.getElementById(id);
          if (x) x.addEventListener("input", syncLive);
        });
      },
      onClick(bid) {
        if (bid !== "settle") return;
        if (mode === "Khata") {
          const ks = document.getElementById("v8KhataSel");
          khataId = ks ? ks.value : "";
          if (!khataId) return { error: "Create a Khata account in Billing & Shift first." };
        }
        discKind = document.getElementById("v8DiscKind").value;
        discInput = Math.max(0, num(document.getElementById("v8ManDisc").value, 0));
        if (discKind === "pct" && discInput > 100) return { error: "Discount % cannot exceed 100%." };
        const discBase = preTaxItemsNet > 0 ? preTaxItemsNet : totAmt;
        manDisc = discKind === "pct" ? Math.round((discBase * discInput) / 100) : Math.min(discBase, discInput);
        manReason = String(document.getElementById("v8ManWhy").value || "").trim();
        if (manDisc > 0 && manReason.length < 3) return { error: "Enter a 3+ character reason for counter discount." };
        if (discKind === "pct" && manDisc > 0 && !manReason.includes("%")) manReason = `${discInput}% - ${manReason}`.slice(0, 100);
        ncReason = String(document.getElementById("v8NcWhy").value || "").trim();
        if (isNc && ncReason.length < 3) return { error: "Enter a 3+ character reason for NC bill." };
        splitC = Math.max(0, num(document.getElementById("v8SpCash").value, 0));
        splitU = Math.max(0, num(document.getElementById("v8SpUpi").value, 0));
        splitCard = Math.max(0, num(document.getElementById("v8SpCard").value, 0));
        if (mode === "Split") {
          const spSum = splitC + splitU + splitCard;
          if (spSum <= 0) return { error: "Enter at least one split amount above 0." };
          if (Math.abs(spSum - curEstNet) > 0.01) return { error: `Split amounts (${money(spSum)}) must match payable total (${money(curEstNet)}).` };
        }
        gstin = String(document.getElementById("v8BuyerGstin").value || "").trim().toUpperCase();
        if (gstin && typeof isValidGstin === "function" && !isValidGstin(gstin)) return { error: "Enter a valid 15-character Buyer GSTIN." };
        legal = String(document.getElementById("v8BuyerLegal").value || "").trim();
        removeSvc = !!(document.getElementById("v8RmSvc")?.checked);
        keepKitchen = !!(document.getElementById("v8KeepKds")?.checked);
      }
    });

    if (action === "loyalty") {
      await openLoyaltyOtpDialog({
        orderId: o.id,
        phone: o.customer_phone || "",
        customerName: o.customer_name || "",
        onDone: async () => {
          if (typeof refreshLive === "function") await refreshLive();
          const latest = typeof findOrder === "function" ? findOrder(o.id) : o;
          await openSettleDialog(latest || o, opts);
        }
      });
      return;
    }
    if (action !== "settle") return;
    if (typeof S !== "undefined" && S.busy) {
      if (S.busy.has(o.id)) return;
      S.busy.add(o.id);
    }

    try {
      if (mode === "Khata") {
        const res = await rpc("v8_khata", { p_restaurant: R.id, p_action: "settle_order", p_payload: {
          khata_id: khataId, order_id: o.id, manual_discount: manDisc, manual_discount_reason: manReason,
          customer_gstin: gstin, customer_legal_name: legal, remove_service_charge: removeSvc,
          keep_kitchen_active: keepKitchen
        }});
        if (!res || res.ok === false) { showToast((res && res.message) || "Khata settlement failed", "error"); return; }
        GST_KHATAS_TS = 0;
        showToast(`Settled to Khata! Invoice: ${res.invoice_no || ""}`, "success");
        if (res.order) printV8GstBill(res.order);
        if (typeof refreshLive === "function") await refreshLive();
        else if (typeof S !== "undefined" && S.page === "v8gst") renderGstPage({ useCache: true });
        return;
      }

      let splits = [];
      if (mode === "Split") {
        if (splitC > 0) splits.push({ mode: "Cash", amount: splitC });
        if (splitU > 0) splits.push({ mode: "UPI", amount: splitU });
        if (splitCard > 0) splits.push({ mode: "Card", amount: splitCard });
      }
      const settleArgs = {
        p_restaurant: R.id, p_order_id: o.id, p_mode: mode, p_splits: splits,
        p_is_nc: isNc, p_nc_reason: ncReason, p_customer_gstin: gstin, p_customer_legal_name: legal,
        p_remove_service_charge: removeSvc, p_settle_all: settleAll, p_merge_table: isDineIn && !o.split_locked,
        p_manual_discount: manDisc, p_manual_discount_reason: manReason, p_keep_kitchen_active: keepKitchen
      };
      const applyOfflineSettle = async () => {
        await window.DigiConvoSync.queueRpc("v8_settle_order", settleArgs, `Settle ${o.order_no} (${isNc ? "NC" : mode})`);
        const patch = {
          payment_status: isNc ? "NC" : "Paid",
          payment_mode: isNc ? "NC" : mode,
          is_nc: isNc,
          status: keepKitchen ? o.status : "Completed",
          _offlineSettledPending: true
        };
        if (manDisc > 0) {
          patch.manual_discount = num(o.manual_discount) + manDisc;
          patch.manual_discount_reason = manReason;
        }
        Object.assign(o, patch);
        if (typeof window.DigiConvoSync.cacheGet === "function" && typeof window.DigiConvoSync.cacheSet === "function") {
          const map = (await window.DigiConvoSync.cacheGet("offline_settled:" + R.id).catch(() => null)) || {};
          map[o.id] = patch;
          await window.DigiConvoSync.cacheSet("offline_settled:" + R.id, map).catch(() => {});
        }
        showToast("Settled offline — slip printed & queued for GST invoice sync!", "success", 5000);
        printV8GstBill(o);
        if (typeof renderLive === "function") renderLive();
        else if (typeof S !== "undefined" && S.page === "v8gst") renderGstPage({ useCache: true, liveTick: true });
      };
      if (typeof navigator !== "undefined" && navigator.onLine === false && window.DigiConvoSync && typeof window.DigiConvoSync.queueRpc === "function") {
        await applyOfflineSettle();
        return;
      }
      let res;
      try {
        res = await rpc("v8_settle_order", settleArgs);
      } catch (rpcErr) {
        const isNet = typeof isNetworkErr === "function" ? isNetworkErr(rpcErr) : rpcErr.code === "NETWORK";
        if (isNet && window.DigiConvoSync && typeof window.DigiConvoSync.queueRpc === "function") {
          await applyOfflineSettle();
          return;
        }
        throw rpcErr;
      }
      if (!res || !res.ok) { showToast((res && res.message) || "Settlement failed", "error"); return; }
      const earnNote = num(res.loyalty_earned) > 0 ? ` · +${num(res.loyalty_earned)} pts earned` : "";
      showToast(`Settled! Invoice: ${res.invoice_no}${earnNote}`, "success");
      if (res.order) printV8GstBill(res.order);
      if (typeof refreshLive === "function") await refreshLive();
      else if (typeof S !== "undefined" && S.page === "v8gst") renderGstPage({ useCache: true, liveTick: true });
    } catch (err) {
      showToast((err && err.message) || (mode === "Khata" ? "Khata settlement failed" : "Settlement failed"), "error");
    } finally {
      if (typeof S !== "undefined" && S.busy) S.busy.delete(o.id);
    }
  }

  async function editOrderDialog(orderId) {
    if (typeof canBill === "function" && !canBill()) return;
    if (!hasPro()) { await openUpgradeModal("Edit Order Items & Stock Adjustment", "Modify live kitchen bills safely with automatic inventory & GST recalculation in Growth Pro (₹899/mo)."); return; }
    const o = typeof findOrder === "function" ? findOrder(orderId) : null;
    if (!o) return;
    if (o.split_locked) { showToast("Split bill shares cannot have items edited individually.", "error"); return; }
    let menuList = [];
    try { menuList = (await rpc("get_menu", { p_restaurant: R.id })) || []; } catch (_) {}
    const items = (o.cart || []).map((c) => ({
      id: c.id,
      name: c.name,
      variant: c.variant || "full",
      modifier: c.modifier || "",
      addons: Array.isArray(c.addons) ? c.addons : [],
      qty: num(c.qty ?? c.quantity, 1),
      price: num(c.price)
    }));
    let reason = "";

    function renderEditRows() {
      const box = document.getElementById("v8EditList");
      if (!box) return;
      box.innerHTML = items.map((it, idx) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);gap:8px;">
          <div style="font-size:13px;flex:1;"><strong>${esc(it.name)}</strong><div style="font-size:11px;color:var(--muted,#94a3b8);">${money(it.price)} each</div></div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="secondaryButton" style="padding:3px 9px;" data-ed-dec="${idx}">-</button>
            <strong style="min-width:20px;text-align:center;">${it.qty}</strong>
            <button type="button" class="secondaryButton" style="padding:3px 9px;" data-ed-inc="${idx}">+</button>
            <button type="button" class="secondaryButton" style="padding:3px 8px;color:#dc2626;" data-ed-del="${idx}">&times;</button>
          </div>
        </div>`).join("") || `<div class="muted" style="padding:10px 0;">Cart cannot be empty — add an item below or cancel order.</div>`;
    }

    const availMenu = menuList.filter((m) => m.available !== false);
    const choice = await Dialog.open({
      title: `Edit Items — ${o.order_no} (${o.order_type === "delivery" ? "Delivery" : o.order_type === "pickup" ? "Self-Pickup" : o.order_type === "takeaway" ? "Takeaway" : "Table " + o.table_number})`,
      body: `<div id="v8EditList" style="max-height:220px;overflow-y:auto;margin-bottom:10px;"></div>
        <div style="display:flex;gap:6px;margin-bottom:10px;">
          <select id="v8EditAddSel" class="dlgInput" style="flex:1;margin:0;">
            <option value="">+ Add item to order...</option>
            ${availMenu.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(money(m.price))})</option>`).join("")}
          </select>
          <button type="button" class="secondaryButton" id="v8EditAddBtn">Add</button>
        </div>
        <label class="dlgLabel">Reason for Edit / Void *</label>
        <input id="v8EditWhy" class="dlgInput" maxlength="200" placeholder="e.g. Guest removed 1 item / added extra roti">`,
      buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save Changes", kind: "primaryButton" }],
      onOpen() {
        renderEditRows();
        const box = document.getElementById("v8EditList");
        if (box) box.addEventListener("click", (ev) => {
          const dec = ev.target.closest("[data-ed-dec]");
          const inc = ev.target.closest("[data-ed-inc]");
          const del = ev.target.closest("[data-ed-del]");
          if (dec) { const i = Number(dec.dataset.edDec); if (items[i].qty > 1) items[i].qty--; else items.splice(i, 1); renderEditRows(); }
          else if (inc) { const i = Number(inc.dataset.edInc); if (items[i].qty < 50) items[i].qty++; renderEditRows(); }
          else if (del) { items.splice(Number(del.dataset.edDel), 1); renderEditRows(); }
        });
        const addBtn = document.getElementById("v8EditAddBtn");
        if (addBtn) addBtn.addEventListener("click", () => {
          const sel = document.getElementById("v8EditAddSel");
          const m = availMenu.find((x) => x.id === (sel && sel.value));
          if (!m) return;
          const ex = items.find((x) => x.id === m.id && x.variant === "full" && !x.modifier && (!x.addons || !x.addons.length));
          if (ex) ex.qty = Math.min(50, ex.qty + 1);
          else items.push({ id: m.id, name: m.name, variant: "full", modifier: "", addons: [], qty: 1, price: num(m.price) });
          sel.value = "";
          renderEditRows();
        });
      },
      onClick(bid) {
        if (bid !== "save") return;
        if (!items.length) return { error: "Order must keep at least 1 item (or cancel the order instead)." };
        reason = String(document.getElementById("v8EditWhy").value || "").trim();
        if (reason.length < 3) return { error: "Enter a 3+ character reason for modifying items." };
      }
    });
    if (choice !== "save") return;
    if (typeof S !== "undefined" && S.busy) {
      if (S.busy.has(o.id)) return;
      S.busy.add(o.id);
    }
    try {
      const payload = items.map((i) => ({ id: i.id, variant: i.variant || "full", modifier: i.modifier || "", addons: i.addons || [], qty: i.qty }));
      const res = await rpc("v8_edit_order_items", { p_restaurant: R.id, p_order_id: o.id, p_items: payload, p_reason: reason });
      showToast(res && res.ok ? "Order items updated & GST recalculated!" : "Update failed", res && res.ok ? "success" : "error");
      if (typeof refreshLive === "function") await refreshLive();
    } catch (e) {
      showToast((e && e.message) || "Could not edit order items.", "error");
    } finally {
      if (typeof S !== "undefined" && S.busy) S.busy.delete(o.id);
    }
  }

  async function transferTableDialog(orderId) {
    if (typeof canBill === "function" && !canBill()) return;
    if (!hasPro()) { await openUpgradeModal("Table Transfer", "Move guests and merge active table bills effortlessly with Growth Pro (₹899/mo)."); return; }
    const o = typeof findOrder === "function" ? findOrder(orderId) : null;
    if (!o) return;
    if (typeof loadTables === "function" && (!S.tables || !S.tables.length)) await loadTables();
    const tables = (typeof S !== "undefined" && S.tables) ? S.tables : [];
    const others = tables.filter((t) => t.table_number !== o.table_number || o.order_type === "takeaway");
    if (!others.length) { showToast("Add another table on the Tables page first.", "error"); return; }

    let toTable = "", moveAll = o.order_type !== "takeaway";
    const choice = await Dialog.open({
      title: `Transfer Table (${o.order_no})`,
      body: `<p class="dlgText">Currently: <b>${o.order_type === "takeaway" ? "Takeaway" : "Table " + esc(o.table_number)}</b></p>
        <label class="dlgLabel">Move to Table *</label>
        <select id="v8TrfTarget" class="dlgInput">
          ${others.map((t) => `<option value="${esc(t.table_number)}">Table ${esc(t.table_number)}${t.section ? " (" + esc(t.section) + ")" : ""} &mdash; ${esc(t.status)}</option>`).join("")}
        </select>
        ${o.order_type !== "takeaway" ? `<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:10px;"><input type="checkbox" id="v8TrfAll" checked> Move all active orders on Table ${esc(o.table_number)} together</label>` : ""}`,
      buttons: [{ id: "cancel", label: "Cancel" }, { id: "move", label: "Transfer Table", kind: "primaryButton" }],
      onClick(bid) {
        if (bid !== "move") return;
        toTable = document.getElementById("v8TrfTarget").value;
        const chk = document.getElementById("v8TrfAll");
        moveAll = !!(chk && chk.checked);
      }
    });
    if (choice !== "move" || !toTable) return;
    if (typeof S !== "undefined" && S.busy) {
      if (S.busy.has(o.id)) return;
      S.busy.add(o.id);
    }
    try {
      const res = await rpc("v8_transfer_table", { p_restaurant: R.id, p_order_id: o.id, p_to_table: toTable, p_move_all: moveAll });
      showToast((res && res.message) || "Transferred!", "success");
      if (typeof refreshLive === "function") await refreshLive();
    } catch (e) {
      showToast((e && e.message) || "Could not transfer table.", "error");
    } finally {
      if (typeof S !== "undefined" && S.busy) S.busy.delete(o.id);
    }
  }

  async function splitBillDialog(orderId) {
    if (typeof canBill === "function" && !canBill()) return;
    if (!hasPro()) { await openUpgradeModal("Equal & Item-Wise Split Bills", "Split any table bill equally (2–6 ways) or item-by-item with separate GST invoices & UPI QRs in Growth Pro (₹899/mo)."); return; }
    const o = typeof findOrder === "function" ? findOrder(orderId) : null;
    if (!o) return;
    if (o.split_locked) { showToast("This order is already a split share.", "error"); return; }
    const merged = (o.order_type === "dine_in" && typeof consolidatedTableBill === "function") ? consolidatedTableBill(o) : o;
    const items = Array.isArray(merged.cart) ? merged.cart : [];
    let splitMode = "equal", parts = 2, selections = [];

    const choice = await Dialog.open({
      title: `Split Bill — ${o.order_no} (${money(merged.total)})`,
      body: `<div style="display:flex;gap:8px;margin-bottom:12px;" id="v8SplitTabs">
          <button type="button" class="primaryButton" data-spt="equal">Split Equally (2&ndash;6)</button>
          <button type="button" class="secondaryButton" data-spt="items">Split by Items</button>
        </div>
        <div id="v8SpEqual">
          <label class="dlgLabel">Split into how many separate bills?</label>
          <select id="v8SplitParts" class="dlgInput">
            ${[2, 3, 4, 5, 6].map((n) => `<option value="${n}">${n} equal bills (~${esc(money(num(merged.total) / n))} each)</option>`).join("")}
          </select>
        </div>
        <div id="v8SpItems" style="display:none;max-height:240px;overflow-y:auto;">
          <p class="dlgText small">Select items &amp; quantities to separate onto <strong>Bill 2</strong>:</p>
          ${items.map((it, idx) => {
            const q = num(it.qty ?? it.quantity, 1);
            return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);gap:8px;">
              <label style="display:flex;gap:8px;align-items:center;font-size:13px;flex:1;">
                <input type="checkbox" data-sp-chk="${idx}"> <span>${esc(it.name)} (Max ${q})</span>
              </label>
              <input type="number" data-sp-qty="${idx}" min="1" max="${q}" value="${q}" class="dlgInput" style="width:72px;margin:0;padding:4px 6px;">
            </div>`;
          }).join("")}
        </div>
        <p class="dlgText small" style="margin-top:8px;">Each split bill receives its own independent invoice &amp; UPI QR.</p>`,
      buttons: [{ id: "cancel", label: "Cancel" }, { id: "split", label: "Split Bill", kind: "primaryButton" }],
      onOpen() {
        const tabs = document.getElementById("v8SplitTabs");
        if (!tabs) return;
        tabs.addEventListener("click", (ev) => {
          const b = ev.target.closest("[data-spt]"); if (!b) return;
          splitMode = b.dataset.spt;
          tabs.querySelectorAll("[data-spt]").forEach((x) => { x.className = x === b ? "primaryButton" : "secondaryButton"; });
          document.getElementById("v8SpEqual").style.display = splitMode === "equal" ? "block" : "none";
          document.getElementById("v8SpItems").style.display = splitMode === "items" ? "block" : "none";
        });
      },
      onClick(bid) {
        if (bid !== "split") return;
        if (splitMode === "equal") {
          parts = Math.max(2, Math.min(6, Number(document.getElementById("v8SplitParts").value || 2)));
        } else {
          selections = [];
          let totalAvail = 0, totalTake = 0;
          items.forEach((it, idx) => {
            const qAvail = num(it.qty ?? it.quantity, 1);
            totalAvail += qAvail;
            const chk = document.querySelector(`[data-sp-chk="${idx}"]`);
            const qIn = document.querySelector(`[data-sp-qty="${idx}"]`);
            if (chk && chk.checked) {
              const take = Math.max(1, Math.min(qAvail, Math.floor(num(qIn && qIn.value, 1))));
              totalTake += take;
              selections.push({
                index: idx,
                id: it.id || null,
                name: it.name || "",
                variant: it.variant || "full",
                modifier: it.modifier || "",
                price: num(it.price, 0),
                qty: take
              });
            }
          });
          if (!selections.length) return { error: "Select at least 1 item to move onto Bill 2." };
          if (totalTake >= totalAvail) return { error: "Leave at least 1 item quantity on Bill 1." };
        }
      }
    });
    if (choice !== "split") return;
    if (typeof S !== "undefined" && S.busy) {
      if (S.busy.has(o.id)) return;
      S.busy.add(o.id);
    }
    try {
      if (splitMode === "equal") {
        const res = await rpc("v8_split_bill", { p_restaurant: R.id, p_order_id: o.id, p_parts: parts });
        showToast(`Split into ${res.parts} independent bills!`, "success");
      } else {
        await rpc("v8_split_bill_by_items", { p_restaurant: R.id, p_order_id: o.id, p_selections: selections });
        showToast("Split into Bill 1 & Bill 2 by selected items!", "success");
      }
      if (typeof refreshLive === "function") await refreshLive();
      if (typeof S !== "undefined" && S.page === "v8gst") renderGstPage({ useCache: true, liveTick: true });
    } catch (e) {
      showToast((e && e.message) || "Could not split bill.", "error");
    } finally {
      if (typeof S !== "undefined" && S.busy) S.busy.delete(o.id);
    }
  }

  // --- QUICK COUNTER POS PAGE (FAST INCREMENTAL ENGINE) ---
  const POS_STATE = {
    menu: [], cat: "All", veg: "all", q: "", orderType: "dine_in", table: "",
    phone: "", name: "", address: "", coupon: "", couponInfo: null,
    manDiscType: "flat", manDiscVal: 0, manReason: "", notes: "", printKot: true,
    cart: [], held: [], activeHoldId: "", requestId: "", requestSig: "", loaded: false, busy: false
  };

  function posEstimate() {
    const regime = V8_META.tax_regime || "regular_5";
    const gstPct = num(R.gst, 5);
    const lines = POS_STATE.cart.map((l) => ({
      qty: l.qty, base: l.unitBase, price: l.unitPrice, gstRate: l.gstRate
    }));
    let afterOfferP = 0;
    lines.forEach((l) => { afterOfferP += toPaise(l.price) * num(l.qty); });
    const afterOffer = afterOfferP / 100;
    const ci = POS_STATE.couponInfo;
    const cpMinOk = !ci || !num(ci.min_order) || afterOffer >= num(ci.min_order);
    let rawCp = 0;
    if (POS_STATE.coupon && ci && cpMinOk) {
      if (ci.discount_type === "flat") rawCp = num(ci.discount_value, num(ci.discount));
      else if (ci.discount_type === "percent") rawCp = Math.round(afterOfferP * num(ci.discount_value) / 100) / 100;
      else rawCp = num(ci.discount);
      if (num(ci.max_discount) > 0) rawCp = Math.min(rawCp, num(ci.max_discount));
    }
    const cpD = Math.min(rawCp, afterOffer);
    const rawMan = Math.max(0, num(POS_STATE.manDiscVal, 0));
    const calcMan = POS_STATE.manDiscType === "pct" ? Math.round((afterOffer * Math.min(100, rawMan)) / 100) : rawMan;
    const t = calcTotals(lines, gstPct, {
      couponDiscount: cpD,
      manualDiscount: calcMan,
      orderType: POS_STATE.orderType,
      pkgType: V8_META.packaging_charge_type || "none",
      pkgAmt: num(V8_META.packaging_charge, 0),
      svcPct: num(V8_META.service_charge_percent, 0),
      taxRegime: regime
    });
    return {
      sub: t.subtotal, offerDisc: t.discount, cpD: t.couponDiscount, manD: t.manualDiscount,
      pkg: t.packaging, svc: t.serviceCharge, gst: t.gst, taxable: t.taxable, roundOff: t.roundOff, total: t.total
    };
  }
  const posEstHtml = (e) => `<div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${money(e.sub)}</span></div>
    ${e.offerDisc > 0 ? `<div style="display:flex;justify-content:space-between;color:#15803d;"><span>Menu Offers</span><span>-${money(e.offerDisc)}</span></div>` : ""}
    ${e.cpD > 0 ? `<div style="display:flex;justify-content:space-between;color:#15803d;"><span>Coupon (${esc(POS_STATE.coupon)})</span><span>-${money(e.cpD)}</span></div>` : ""}
    ${e.manD > 0 ? `<div style="display:flex;justify-content:space-between;color:#b45309;"><span>Counter Disc</span><span>-${money(e.manD)}</span></div>` : ""}
    ${e.pkg > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Packaging</span><span>${money(e.pkg)}</span></div>` : ""}
    ${e.svc > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Service Charge</span><span>${money(e.svc)}</span></div>` : ""}
    ${e.gst > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Est. GST</span><span>${money(e.gst)}</span></div>` : ""}
    ${Math.abs(e.roundOff) > 0.001 ? `<div style="display:flex;justify-content:space-between;"><span>Round-Off</span><span>${e.roundOff >= 0 ? "+" : ""}${money(e.roundOff)}</span></div>` : ""}
    <div style="display:flex;justify-content:space-between;font-size:15.5px;font-weight:900;margin-top:4px;border-top:1px dashed var(--border);padding-top:4px;"><span>Est. Total</span><span>${money(e.total)}</span></div>`;

  function posTableRunningTotal(tableNum) {
    const orders = typeof S !== "undefined" && Array.isArray(S.orders) ? S.orders : [];
    const activeSt = typeof ACTIVE_STATUSES !== "undefined" ? ACTIVE_STATUSES : ["Pending", "Preparing", "Ready", "Served"];
    const matching = orders.filter((o) => (o.order_type || "dine_in") === "dine_in" && o.table_number === tableNum && activeSt.includes(o.status) && o.payment_status === "Unpaid");
    return { count: matching.length, total: matching.reduce((s, x) => s + num(x.total, 0), 0) };
  }

  function renderPosHeldBar() {
    const bar = document.getElementById("posHeldBar");
    if (!bar) return;
    const heldList = POS_STATE.held || [];
    if (!heldList.length) { bar.innerHTML = ""; bar.style.display = "none"; return; }
    bar.style.display = "flex";
    bar.innerHTML = `<strong style="font-size:12.5px;"><i class="fa-solid fa-pause"></i> Held Bills (${heldList.length}):</strong>` +
      heldList.map((h) => `<span class="v8Pill" style="display:inline-flex;gap:6px;align-items:center;">
        <button type="button" class="secondaryButton" style="padding:2px 8px;font-size:11.5px;" data-pos-recall="${esc(h.id)}">${esc(h.label)} (${(h.cart || []).reduce((s, x) => s + num(x.qty, 1), 0)})</button>
        <button type="button" style="background:none;border:none;color:#dc2626;cursor:pointer;font-size:13px;" data-pos-delheld="${esc(h.id)}" title="Discard">&times;</button>
      </span>`).join("");
  }

  function renderPosChannelStrip() {
    const wrap = document.getElementById("posChannelZone");
    if (!wrap) return;
    document.querySelectorAll("[data-pos-otype]").forEach((b) => {
      const on = b.dataset.posOtype === POS_STATE.orderType;
      b.className = "posChanTab" + (on ? " active tone-" + b.dataset.posOtype : "");
    });
    const addrWrap = document.getElementById("posAddrWrap");
    if (addrWrap) addrWrap.style.display = POS_STATE.orderType === "delivery" ? "block" : "none";

    if (POS_STATE.orderType !== "dine_in") {
      wrap.innerHTML = POS_STATE.orderType === "delivery"
        ? `<div class="posChanNotice tone-delivery"><i class="fa-solid fa-motorcycle"></i> <strong>Home Delivery KOT:</strong> Guest mobile + street address required. Keeps KOT active in Kitchen Display until delivered.</div>`
        : `<div class="posChanNotice tone-takeaway"><i class="fa-solid fa-bag-shopping"></i> <strong>Takeaway Parcel KOT:</strong> Packaged counter pickup.${V8_META.packaging_charge > 0 ? " Auto-applies configured packaging charge." : ""}</div>`;
      return;
    }
    const tables = (typeof S !== "undefined" && Array.isArray(S.tables)) ? S.tables : [];
    const runInfo = POS_STATE.table ? posTableRunningTotal(POS_STATE.table) : { count: 0, total: 0 };
    wrap.innerHTML = `
      <div class="posTableStrip">
        ${tables.map((t) => {
          const sel = t.table_number === POS_STATE.table;
          const occ = t.status === "Occupied";
          return `<button type="button" class="posTableChip${sel ? " selected" : ""}${occ ? " occupied" : ""}" data-pos-ts="${esc(t.table_number)}" title="${occ ? "Occupied" : "Available"}">${occ ? '<span class="dotOcc"></span>' : '<span class="dotFree"></span>'}T${esc(t.table_number)}</button>`;
        }).join("") || `<span class="muted small">No tables configured</span>`}
      </div>
      ${runInfo.count > 0 ? `<div class="posRunningPeek"><i class="fa-solid fa-circle-info"></i> Table ${esc(POS_STATE.table)} currently has <b>${runInfo.count} open order(s)</b> totaling <b>${money(runInfo.total)}</b> &mdash; this KOT will add to it.</div>` : ""}`;
  }

  function renderPosCategories() {
    const row = document.getElementById("posCatRow");
    if (!row) return;
    const avail = POS_STATE.menu.filter((m) => m.available !== false);
    const cats = ["All", ...Array.from(new Set(avail.map((m) => m.category || "Menu")))];
    if (!cats.includes(POS_STATE.cat)) POS_STATE.cat = "All";
    row.innerHTML = cats.map((c) => `<button type="button" class="${POS_STATE.cat === c ? "primaryButton" : "secondaryButton"}" style="padding:5px 11px;font-size:12px;" data-pos-cat="${esc(c)}">${esc(c)}</button>`).join("");
  }

  function renderPosMenuGrid() {
    const grid = document.getElementById("posMenuGrid");
    if (!grid) return;
    const avail = POS_STATE.menu.filter((m) => m.available !== false);
    const ql = POS_STATE.q.trim().toLowerCase();
    const qtyByItem = Object.create(null);
    POS_STATE.cart.forEach((l) => { qtyByItem[l.id] = (qtyByItem[l.id] || 0) + l.qty; });
    const shown = avail.filter((m) => {
      if (POS_STATE.cat !== "All" && (m.category || "Menu") !== POS_STATE.cat) return false;
      if (POS_STATE.veg === "veg" && m.veg === false) return false;
      if (POS_STATE.veg === "nonveg" && m.veg !== false) return false;
      if (ql && !m.name.toLowerCase().includes(ql) && !(m.category || "").toLowerCase().includes(ql)) return false;
      return true;
    });
    grid.innerHTML = shown.map((m) => {
      const hasCustom = m.half_price != null || (Array.isArray(m.modifiers) && m.modifiers.length) || (Array.isArray(m.addons) && m.addons.length);
      const inCart = qtyByItem[m.id] || 0;
      return `<button type="button" class="v8PosItemBtn${inCart > 0 ? " inCart" : ""}" data-pos-add="${esc(m.id)}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:4px;">
          <strong style="font-size:13px;line-height:1.25;"><span class="${m.veg === false ? "vegMark nv" : "vegMark"}"></span>${esc(m.name)}</strong>
          ${inCart > 0 ? `<span class="posQtyBadge">${inCart}</span>` : ""}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--accent,#c5a880);">
          <span>${esc(money(m.price))}${m.half_price != null ? " / " + esc(money(m.half_price)) : ""}</span>
          ${hasCustom ? `<span class="v8Pill">Custom</span>` : ""}
        </div>
      </button>`;
    }).join("") || `<div class="muted">No matching dishes.</div>`;
  }

  function renderPosCartZone() {
    const list = document.getElementById("posCartItems");
    const estBox = document.getElementById("v8PosEstBox");
    const pBtn = document.getElementById("v8PosPlaceBtn");
    const sBtn = document.getElementById("v8PosSettleBtn");
    const subRow = document.getElementById("posCartSubRow");
    if (list) {
      list.innerHTML = POS_STATE.cart.map((l, idx) => `
        <div class="posCartLine">
          <div style="flex:1;min-width:0;"><strong>${esc(l.label)}</strong><div style="font-size:11px;color:var(--muted,#94a3b8);">${money(l.unitPrice)} &times; ${l.qty} = <b>${money(l.unitPrice * l.qty)}</b></div></div>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="secondaryButton" style="padding:2px 7px;" data-pos-dec="${idx}">-</button>
            <span style="min-width:16px;text-align:center;">${l.qty}</span>
            <button type="button" class="secondaryButton" style="padding:2px 7px;" data-pos-inc="${idx}">+</button>
            <button type="button" class="secondaryButton" style="padding:2px 6px;color:#dc2626;" data-pos-rem="${idx}" title="Remove">&times;</button>
          </div>
        </div>`).join("") || `<div style="padding:18px 0;text-align:center;color:var(--muted,#94a3b8);font-size:12.5px;">Tap dishes on the left to add them to this KOT.</div>`;
    }
    const est = posEstimate();
    if (estBox) estBox.innerHTML = posEstHtml(est);
    const cpHint = document.getElementById("v8PosCpHint");
    if (cpHint) {
      if (POS_STATE.coupon && POS_STATE.couponInfo) {
        const net = Math.max(0, est.sub - est.offerDisc);
        const minOrd = num(POS_STATE.couponInfo.min_order, 0);
        if (minOrd > 0 && net < minOrd) {
          cpHint.style.color = "#b45309";
          cpHint.textContent = `Min order ${money(minOrd)} for ${POS_STATE.coupon} (add ${money(minOrd - net)})`;
        } else {
          cpHint.style.color = "#15803d";
          cpHint.textContent = `Coupon applied: -${money(est.cpD)}`;
        }
      } else if (!POS_STATE.coupon) {
        cpHint.textContent = "";
      }
    }
    const hasItems = POS_STATE.cart.length > 0;
    if (pBtn) pBtn.disabled = !hasItems || POS_STATE.busy;
    if (sBtn) sBtn.disabled = !hasItems || POS_STATE.busy;
    if (subRow) subRow.style.display = hasItems ? "grid" : "none";
  }

  function renderPosAllFast() {
    renderPosHeldBar();
    renderPosChannelStrip();
    renderPosCategories();
    renderPosMenuGrid();
    renderPosCartZone();
  }

  function pushPosLine(m, variant, modifier, addons, qty) {
    const addonList = Array.isArray(addons) ? addons : [];
    const addonSum = addonList.reduce((s, a) => s + num(a.price, 0), 0);
    const baseFood = variant === "half" ? num(m.base_half_price ?? m.half_price, m.price) : num(m.base_price ?? m.price);
    const sellFood = variant === "half" ? num(m.half_price, m.price) : num(m.price);
    const unitBase = baseFood + addonSum;
    const unitPrice = sellFood + addonSum;
    const addonNames = addonList.map((a) => a.name).sort();
    const key = `${m.id}__${variant}__${modifier || ""}__${addonNames.join(",")}`;
    const label = m.name + (variant === "half" ? " (Half)" : m.half_price != null ? " (Full)" : "") + (modifier ? ` [${modifier}]` : "") + (addonNames.length ? ` (+ ${addonNames.join(", ")})` : "");
    const ex = POS_STATE.cart.find((l) => l.key === key);
    if (ex) ex.qty = Math.min(50, ex.qty + qty);
    else POS_STATE.cart.push({ key, id: m.id, variant, modifier: modifier || "", addons: addonList.map((a) => a.name), label, unitBase, unitPrice, gstRate: m.gst_rate, qty });
    renderPosMenuGrid();
    renderPosCartZone();
  }

  let posSeq = 0;
  async function renderPosPage() {
    const el = document.getElementById("v8pos");
    if (!el || (typeof canBill === "function" && !canBill())) return;
    const seq = ++posSeq;
    await loadV8Meta();
    if (seq !== posSeq) return;
    const loads = [];
    if (!POS_STATE.loaded || (Date.now() - (POS_STATE.loadedAt || 0)) > 120000) {
      loads.push(
        rpc("get_menu", { p_restaurant: R.id })
          .then((m) => {
            POS_STATE.menu = m || [];
            POS_STATE.loaded = true;
            POS_STATE.loadedAt = Date.now();
            if (window.DigiConvoSync && typeof window.DigiConvoSync.cacheSet === "function") {
              window.DigiConvoSync.cacheSet("v8menu:" + R.id, POS_STATE.menu).catch(() => {});
            }
          })
          .catch(async () => {
            if (!POS_STATE.menu.length && window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function") {
              const cached = await window.DigiConvoSync.cacheGet("v8menu:" + R.id).catch(() => null);
              if (Array.isArray(cached) && cached.length) {
                POS_STATE.menu = cached;
                POS_STATE.loaded = true;
                POS_STATE.loadedAt = Date.now();
              }
            }
          })
      );
    }
    if (typeof loadTables === "function" && (!S.tables || !S.tables.length)) loads.push(loadTables().catch(() => {}));
    loads.push(rpc("v8_hold_order", { p_restaurant: R.id, p_action: "list" }).then((hr) => { POS_STATE.held = (hr && hr.held) || []; }).catch(() => {}));
    await Promise.all(loads);
    if (seq !== posSeq) return;

    const tables = (typeof S !== "undefined" && Array.isArray(S.tables)) ? S.tables : [];
    if (tables.length && !tables.some((t) => t.table_number === POS_STATE.table)) POS_STATE.table = tables[0].table_number;
    const tokenUrl = `token.html?restaurant=${encodeURIComponent(R.slug)}`;

    el.innerHTML = `
      <div id="posHeldBar" style="${cardStyle()}display:none;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;"></div>
      <div class="v8PosLayout">
        <div>
          <div style="${cardStyle()}padding:12px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <div class="posChannelTabs">
                <button type="button" class="posChanTab" data-pos-otype="dine_in"><i class="fa-solid fa-chair"></i> Dine-In</button>
                <button type="button" class="posChanTab" data-pos-otype="takeaway"><i class="fa-solid fa-bag-shopping"></i> Takeaway</button>
                <button type="button" class="posChanTab" data-pos-otype="delivery"><i class="fa-solid fa-motorcycle"></i> Delivery</button>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <div class="v8ChipRow" id="posVegToggle">
                  <button type="button" class="${POS_STATE.veg === "all" ? "primaryButton" : "secondaryButton"}" style="padding:5px 9px;font-size:11.5px;" data-pos-veg="all">All</button>
                  <button type="button" class="${POS_STATE.veg === "veg" ? "primaryButton" : "secondaryButton"}" style="padding:5px 9px;font-size:11.5px;" data-pos-veg="veg">Veg</button>
                  <button type="button" class="${POS_STATE.veg === "nonveg" ? "primaryButton" : "secondaryButton"}" style="padding:5px 9px;font-size:11.5px;" data-pos-veg="nonveg">Non-Veg</button>
                </div>
                <input class="field" id="v8PosSearch" type="search" value="${esc(POS_STATE.q)}" placeholder="Search dish..." style="width:170px;margin:0;padding:7px 10px;">
                <a href="${esc(tokenUrl)}" target="_blank" rel="noopener noreferrer" class="secondaryButton" style="text-decoration:none;display:inline-flex;align-items:center;gap:5px;padding:7px 10px;font-size:12px;" title="Open QSR TV"><i class="fa-solid fa-tv"></i> TV</a>
              </div>
            </div>
            <div id="posChannelZone"></div>
          </div>
          <div class="v8ChipRow" id="posCatRow" style="margin-bottom:10px;"></div>
          <div class="v8PosMenuGrid" id="posMenuGrid"></div>
        </div>

        <div class="v8PosCartBox">
          <h3 style="margin:0 0 10px;"><i class="fa-solid fa-receipt"></i> Counter Order Pad</h3>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
            <input class="field" id="v8PosPhone" type="tel" maxlength="10" value="${esc(POS_STATE.phone)}" placeholder="Mobile (10-digit)" style="margin:0;">
            <input class="field" id="v8PosName" maxlength="60" value="${esc(POS_STATE.name)}" placeholder="Guest Name" style="margin:0;">
          </div>
          <div id="v8PosGuestHint" style="font-size:11px;color:var(--muted,#94a3b8);margin-bottom:6px;"></div>
          <div id="posAddrWrap" style="display:${POS_STATE.orderType === "delivery" ? "block" : "none"};margin-bottom:6px;">
            <input class="field" id="v8PosAddr" maxlength="250" value="${esc(POS_STATE.address)}" placeholder="Delivery Address (Flat/Street/Landmark) *" style="margin:0;">
          </div>
          <div id="posCartItems" style="max-height:230px;overflow-y:auto;border-top:1px solid var(--border);border-bottom:1px solid var(--border);padding:6px 0;margin-bottom:8px;"></div>
          <div style="display:grid;grid-template-columns:1fr auto;gap:6px;margin-bottom:6px;">
            <input class="field" id="v8PosCoupon" value="${esc(POS_STATE.coupon)}" placeholder="Promo / Coupon Code" style="text-transform:uppercase;margin:0;" ${hasPro() ? "" : "readonly"}>
            <button type="button" class="secondaryButton" id="v8PosApplyCpBtn" style="padding:6px 10px;font-size:12px;">Apply${proPillHtml()}</button>
          </div>
          <div id="v8PosCpHint" style="font-size:11px;color:#15803d;margin-bottom:6px;"></div>
          <div style="display:grid;grid-template-columns:72px 1fr;gap:6px;margin-bottom:6px;">
            <select class="field" id="v8PosDiscType" style="margin:0;"><option value="flat" ${POS_STATE.manDiscType === "flat" ? "selected" : ""}>&#8377;</option><option value="pct" ${POS_STATE.manDiscType === "pct" ? "selected" : ""}>%</option></select>
            <input class="field" id="v8PosManDisc" type="number" min="0" step="1" value="${POS_STATE.manDiscVal || ""}" placeholder="${hasPro() ? "Counter Disc" : "Counter Disc (PRO)"}" style="margin:0;" ${hasPro() ? "" : "readonly"}>
          </div>
          <input class="field" id="v8PosManWhy" value="${esc(POS_STATE.manReason)}" placeholder="Discount reason (required if > 0)" style="margin-bottom:6px;" ${hasPro() ? "" : "readonly"}>
          <input class="field" id="v8PosNotes" value="${esc(POS_STATE.notes)}" placeholder="Kitchen notes (less spicy, etc.)" style="margin-bottom:8px;">
          <div id="v8PosEstBox" style="font-size:12px;line-height:1.55;margin-bottom:8px;"></div>
          <label style="display:flex;gap:6px;align-items:center;font-size:12px;margin-bottom:8px;"><input type="checkbox" id="v8PosKotChk" ${POS_STATE.printKot ? "checked" : ""}> Auto-print KOT on submit</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" class="primaryButton" id="v8PosPlaceBtn">Place KOT</button>
            <button type="button" class="secondaryButton" id="v8PosSettleBtn">Place &amp; Settle</button>
          </div>
          <div id="posCartSubRow" style="display:none;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;">
            <button type="button" class="secondaryButton" id="v8PosHoldBtn" style="padding:6px;font-size:12px;"><i class="fa-solid fa-pause"></i> Hold Bill${proPillHtml()}</button>
            <button type="button" class="secondaryButton" id="v8PosClearBtn" style="padding:6px;font-size:12px;">Clear Cart</button>
          </div>
        </div>
      </div>`;

    renderPosAllFast();

    if (!el._v8PosBound) {
      el._v8PosBound = true;
      el.addEventListener("click", async (ev) => {
        const ot = ev.target.closest("[data-pos-otype]");
        if (ot) { POS_STATE.orderType = ot.dataset.posOtype; renderPosChannelStrip(); renderPosCartZone(); return; }

        const ts = ev.target.closest("[data-pos-ts]");
        if (ts) { POS_STATE.table = ts.dataset.posTs; renderPosChannelStrip(); return; }

        const vt = ev.target.closest("[data-pos-veg]");
        if (vt) {
          POS_STATE.veg = vt.dataset.posVeg;
          document.querySelectorAll("[data-pos-veg]").forEach((x) => { x.className = x.dataset.posVeg === POS_STATE.veg ? "primaryButton" : "secondaryButton"; });
          renderPosMenuGrid();
          return;
        }

        const ct = ev.target.closest("[data-pos-cat]");
        if (ct) { POS_STATE.cat = ct.dataset.posCat; renderPosCategories(); renderPosMenuGrid(); return; }

        const addBtn = ev.target.closest("[data-pos-add]");
        if (addBtn) {
          const m = POS_STATE.menu.find((x) => x.id === addBtn.dataset.posAdd && x.available !== false);
          if (!m) return;
          const mods = Array.isArray(m.modifiers) ? m.modifiers : [];
          const adds = Array.isArray(m.addons) ? m.addons : [];
          if (m.half_price == null && !mods.length && !adds.length) { pushPosLine(m, "full", "", [], 1); return; }
          let variant = "full", modifier = mods[0] || "";
          const selAdds = new Set();
          const res = await Dialog.open({
            title: m.name,
            body: `
              ${m.half_price != null ? `<label class="dlgLabel">Portion</label><div style="display:flex;gap:8px;margin:6px 0 10px;" id="v8PosVarRow">
                <button type="button" class="primaryButton" data-pv="full">Full (${esc(money(m.price))})</button>
                <button type="button" class="secondaryButton" data-pv="half">Half (${esc(money(m.half_price))})</button>
              </div>` : ""}
              ${mods.length ? `<label class="dlgLabel">Option</label><div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px;" id="v8PosModRow">
                ${mods.map((md, idx) => `<button type="button" class="${idx === 0 ? "primaryButton" : "secondaryButton"}" style="padding:5px 10px;font-size:12px;" data-pm="${esc(md)}">${esc(md)}</button>`).join("")}
              </div>` : ""}
              ${adds.length ? `<label class="dlgLabel">Paid Add-ons</label><div style="margin:6px 0 10px;" id="v8PosAddRow">
                ${adds.map((ad, idx) => `<label style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px;"><span><input type="checkbox" data-pa="${idx}"> ${esc(ad.name)}</span><strong>+${esc(money(ad.price))}</strong></label>`).join("")}
              </div>` : ""}`,
            buttons: [{ id: "cancel", label: "Cancel" }, { id: "add", label: "Add to Order", kind: "primaryButton" }],
            onOpen() {
              const vr = document.getElementById("v8PosVarRow");
              if (vr) vr.addEventListener("click", (e2) => {
                const b = e2.target.closest("[data-pv]"); if (!b) return;
                variant = b.dataset.pv;
                vr.querySelectorAll("[data-pv]").forEach((x) => { x.className = x === b ? "primaryButton" : "secondaryButton"; });
              });
              const mr = document.getElementById("v8PosModRow");
              if (mr) mr.addEventListener("click", (e2) => {
                const b = e2.target.closest("[data-pm]"); if (!b) return;
                modifier = modifier === b.dataset.pm ? "" : b.dataset.pm;
                mr.querySelectorAll("[data-pm]").forEach((x) => { x.className = x.dataset.pm === modifier ? "primaryButton" : "secondaryButton"; });
              });
              const ar = document.getElementById("v8PosAddRow");
              if (ar) ar.addEventListener("change", (e2) => {
                const c = e2.target.closest("[data-pa]"); if (!c) return;
                const idx = Number(c.dataset.pa);
                if (c.checked) selAdds.add(idx); else selAdds.delete(idx);
              });
            }
          });
          if (res === "add") pushPosLine(m, variant, modifier, Array.from(selAdds).map((i) => adds[i]), 1);
          return;
        }

        const dec = ev.target.closest("[data-pos-dec]");
        if (dec) {
          const i = Number(dec.dataset.posDec);
          if (POS_STATE.cart[i]?.qty > 1) POS_STATE.cart[i].qty--; else POS_STATE.cart.splice(i, 1);
          renderPosMenuGrid(); renderPosCartZone();
          return;
        }
        const inc = ev.target.closest("[data-pos-inc]");
        if (inc) {
          const i = Number(inc.dataset.posInc);
          if (POS_STATE.cart[i] && POS_STATE.cart[i].qty < 50) POS_STATE.cart[i].qty++;
          renderPosMenuGrid(); renderPosCartZone();
          return;
        }
        const rem = ev.target.closest("[data-pos-rem]");
        if (rem) {
          POS_STATE.cart.splice(Number(rem.dataset.posRem), 1);
          renderPosMenuGrid(); renderPosCartZone();
          return;
        }
        const rec = ev.target.closest("[data-pos-recall]");
        if (rec) {
          if (POS_STATE.cart.length > 0 && !(await Dialog.confirm("Replace your current POS cart with this held bill?", { confirmText: "Recall Bill" }))) return;
          try {
            const res = await rpc("v8_hold_order", { p_restaurant: R.id, p_action: "recall", p_payload: { id: rec.dataset.posRecall } });
            const h = res && res.held;
            if (!h) {
              POS_STATE.held = POS_STATE.held.filter((x) => x.id !== rec.dataset.posRecall);
              showToast("Held bill already recalled or removed.", "info"); renderPosAllFast(); return;
            }
            POS_STATE.activeHoldId = h.id || "";
            POS_STATE.orderType = h.order_type || "dine_in"; POS_STATE.table = h.table_number || POS_STATE.table;
            POS_STATE.name = h.customer_name || ""; POS_STATE.phone = h.customer_phone || "";
            POS_STATE.address = h.delivery_address || ""; POS_STATE.notes = h.notes || "";
            POS_STATE.couponInfo = null;
            let recalledNote = "Recalled held bill!";
            if (hasPro()) {
              POS_STATE.coupon = h.coupon_code || "";
              POS_STATE.manDiscType = "flat"; POS_STATE.manDiscVal = num(h.manual_discount, 0); POS_STATE.manReason = h.manual_discount_reason || "";
            } else {
              if (h.coupon_code || num(h.manual_discount, 0) > 0) recalledNote = "Recalled held bill (Pro coupons/discounts removed).";
              POS_STATE.coupon = "";
              POS_STATE.manDiscType = "flat"; POS_STATE.manDiscVal = 0; POS_STATE.manReason = "";
            }
            POS_STATE.cart = Array.isArray(h.cart) ? h.cart : [];
            showToast(recalledNote, "info");
            await renderPosPage();
            if (hasPro() && POS_STATE.coupon && POS_STATE.phone.length === 10) {
              try {
                const sub = POS_STATE.cart.reduce((s, l) => s + l.unitPrice * l.qty, 0);
                const cRes = await rpc("v8_validate_coupon", { p_restaurant: R.id, p_code: POS_STATE.coupon, p_phone: POS_STATE.phone, p_subtotal: sub });
                if (cRes && cRes.ok) POS_STATE.couponInfo = cRes;
                renderPosCartZone();
              } catch (_) {}
            }
          } catch (e) { showToast((e && e.message) || "Could not recall held bill.", "error"); }
          return;
        }
        const delh = ev.target.closest("[data-pos-delheld]");
        if (delh) {
          if (!(await Dialog.confirm("Discard this held bill?", { danger: true, confirmText: "Discard" }))) return;
          try {
            await rpc("v8_hold_order", { p_restaurant: R.id, p_action: "delete", p_payload: { id: delh.dataset.posDelheld } });
            POS_STATE.held = POS_STATE.held.filter((x) => x.id !== delh.dataset.posDelheld);
            renderPosHeldBar();
          } catch (e) { showToast((e && e.message) || "Failed to discard.", "error"); }
        }
      });
    }

    const sIn = document.getElementById("v8PosSearch");
    if (sIn) sIn.addEventListener("input", () => { POS_STATE.q = sIn.value; renderPosMenuGrid(); });
    let posCpSeq = 0;
    const phIn = document.getElementById("v8PosPhone");
    if (phIn) phIn.addEventListener("input", async () => {
      const prevPhone = POS_STATE.phone || "";
      const digits = phIn.value.replace(/\D/g, "").slice(0, 10);
      POS_STATE.phone = digits;
      phIn.value = digits;
      const hint = document.getElementById("v8PosGuestHint");
      const nIn = document.getElementById("v8PosName");
      if (digits !== prevPhone) {
        posCpSeq++;
        POS_STATE.couponInfo = null;
        const cpHint = document.getElementById("v8PosCpHint");
        if (cpHint) cpHint.textContent = "";
        if (POS_STATE.name && POS_STATE.name === POS_STATE._autoName) {
          POS_STATE.name = "";
          POS_STATE._autoName = "";
          if (nIn) nIn.value = "";
        }
      }
      if (digits.length === 10) {
        const typed = digits;
        try {
          const lk = await rpc("v8_lookup_customer_by_phone", { p_restaurant: R.id, p_phone: typed }, { silent: true });
          if (POS_STATE.phone !== typed) return;
          const cust = (lk && lk.found) ? (lk.customer || lk) : null;
          if (cust) {
            if (!POS_STATE.name || POS_STATE.name === POS_STATE._autoName) {
              POS_STATE.name = cust.name || "";
              POS_STATE._autoName = POS_STATE.name;
              if (nIn) nIn.value = POS_STATE.name;
            }
            if (hint) hint.textContent = `Returning guest: ${cust.name} · ⭐ ${num(cust.loyalty_points)} pts (${num(cust.visit_count)} visits)`;
          } else {
            if (POS_STATE.name === POS_STATE._autoName) {
              POS_STATE.name = "";
              POS_STATE._autoName = "";
              if (nIn) nIn.value = "";
            }
            if (hint) hint.textContent = "New guest — profile will be saved.";
          }
        } catch (_) {}
      } else {
        if (hint) hint.textContent = "";
        POS_STATE.couponInfo = null;
        renderPosCartZone();
      }
    });
    document.getElementById("v8PosName")?.addEventListener("input", (ev) => {
      POS_STATE.name = ev.target.value;
      if (POS_STATE.name !== POS_STATE._autoName) POS_STATE._autoName = "";
    });
    document.getElementById("v8PosAddr")?.addEventListener("input", (ev) => { POS_STATE.address = ev.target.value; });
    document.getElementById("v8PosCoupon")?.addEventListener("click", () => {
      if (!hasPro()) openUpgradeModal("Promo Coupons", "Run percent/flat promo campaigns with caps and auto-tracking inside Growth Pro (₹899/mo).");
    });
    document.getElementById("v8PosCoupon")?.addEventListener("input", (ev) => {
      if (!hasPro()) { ev.target.value = POS_STATE.coupon || ""; return; }
      posCpSeq++;
      POS_STATE.coupon = ev.target.value.toUpperCase().trim();
      POS_STATE.couponInfo = null;
      renderPosCartZone();
    });
    document.getElementById("v8PosApplyCpBtn")?.addEventListener("click", async () => {
      if (!hasPro()) { await openUpgradeModal("Promo Coupons", "Run percent/flat promo campaigns with caps and auto-tracking inside Growth Pro (₹899/mo)."); return; }
      const code = POS_STATE.coupon.trim().toUpperCase();
      const reqPhone = POS_STATE.phone;
      const cpHint = document.getElementById("v8PosCpHint");
      if (!code) { posCpSeq++; POS_STATE.couponInfo = null; if (cpHint) cpHint.textContent = ""; renderPosCartZone(); return; }
      if (reqPhone.length !== 10) { showToast("Enter guest 10-digit mobile before checking coupon.", "error"); return; }
      const sub = POS_STATE.cart.reduce((s, l) => s + l.unitPrice * l.qty, 0);
      const seq = ++posCpSeq;
      try {
        const res = await rpc("v8_validate_coupon", { p_restaurant: R.id, p_code: code, p_phone: reqPhone, p_subtotal: sub });
        if (seq !== posCpSeq || POS_STATE.coupon.trim().toUpperCase() !== code || POS_STATE.phone !== reqPhone) return;
        if (res && res.ok) {
          POS_STATE.couponInfo = res;
          if (cpHint) { cpHint.style.color = "#15803d"; cpHint.textContent = `Coupon applied: -${money(res.discount)}`; }
        } else {
          POS_STATE.couponInfo = null;
          if (cpHint) { cpHint.style.color = "#dc2626"; cpHint.textContent = (res && res.message) || "Invalid coupon"; }
        }
        renderPosCartZone();
      } catch (e) { if (seq === posCpSeq) showToast((e && e.message) || "Coupon check failed", "error"); }
    });
    const openDiscUpgrade = () => openUpgradeModal("Counter Manual Discounts", "Apply % or flat counter discounts with reason audit logs in Growth Pro (₹899/mo).");
    if (!hasPro()) {
      const dt = document.getElementById("v8PosDiscType");
      if (dt) {
        dt.addEventListener("mousedown", (ev) => { ev.preventDefault(); openDiscUpgrade(); });
        dt.addEventListener("keydown", (ev) => { if (ev.key === " " || ev.key === "Enter" || ev.key.startsWith("Arrow")) { ev.preventDefault(); openDiscUpgrade(); } });
        dt.addEventListener("click", openDiscUpgrade);
      }
      document.getElementById("v8PosManDisc")?.addEventListener("click", openDiscUpgrade);
      document.getElementById("v8PosManWhy")?.addEventListener("click", openDiscUpgrade);
    }
    document.getElementById("v8PosDiscType")?.addEventListener("change", (ev) => {
      if (!hasPro()) { ev.target.value = POS_STATE.manDiscType; openDiscUpgrade(); return; }
      POS_STATE.manDiscType = ev.target.value; renderPosCartZone();
    });
    document.getElementById("v8PosManDisc")?.addEventListener("input", (ev) => {
      if (!hasPro()) return;
      POS_STATE.manDiscVal = Math.max(0, num(ev.target.value, 0)); renderPosCartZone();
    });
    document.getElementById("v8PosManWhy")?.addEventListener("input", (ev) => {
      if (!hasPro()) return;
      POS_STATE.manReason = ev.target.value;
    });
    document.getElementById("v8PosNotes")?.addEventListener("input", (ev) => { POS_STATE.notes = ev.target.value; });
    document.getElementById("v8PosKotChk")?.addEventListener("change", (ev) => { POS_STATE.printKot = ev.target.checked; });
    document.getElementById("v8PosClearBtn")?.addEventListener("click", () => {
      POS_STATE.cart = []; POS_STATE.coupon = ""; POS_STATE.couponInfo = null; POS_STATE.manDiscVal = 0; POS_STATE.manReason = ""; POS_STATE.address = ""; POS_STATE.activeHoldId = ""; POS_STATE.requestId = ""; POS_STATE.requestSig = "";
      renderPosPage();
    });

    async function submitPosOrder(andSettle) {
      if (!POS_STATE.cart.length || POS_STATE.busy) return;
      const est = posEstimate();
      const manDiscRupees = est.manD;
      const reasonStr = POS_STATE.manDiscType === "pct" && POS_STATE.manDiscVal > 0 && !POS_STATE.manReason.includes("%")
        ? `${POS_STATE.manDiscVal}% - ${POS_STATE.manReason.trim()}`.slice(0, 100) : POS_STATE.manReason.trim();
      if (manDiscRupees > 0 && POS_STATE.manReason.trim().length < 3) { showToast("Enter a 3+ character reason for manual counter discount.", "error"); return; }
      if (POS_STATE.phone && POS_STATE.phone.length !== 10) { showToast("Enter a full 10-digit mobile number or leave blank.", "error"); return; }
      if (POS_STATE.orderType === "delivery") {
        if (POS_STATE.phone.length !== 10) { showToast("Enter 10-digit mobile number for delivery.", "error"); return; }
        if (POS_STATE.address.trim().length < 8) { showToast("Enter full delivery address (min 8 chars).", "error"); return; }
      }
      if (POS_STATE.coupon && POS_STATE.phone.length !== 10) { showToast("Enter guest 10-digit mobile number to apply a coupon.", "error"); return; }
      const pSig = JSON.stringify([POS_STATE.cart.map((l) => [l.id, l.variant, l.modifier, l.addons, l.qty]), POS_STATE.orderType, POS_STATE.table, POS_STATE.phone, POS_STATE.coupon, manDiscRupees, POS_STATE.notes, POS_STATE.address]);
      if (!POS_STATE.requestId || POS_STATE.requestSig !== pSig) {
        POS_STATE.requestId = typeof uuid === "function" ? uuid() : "";
        POS_STATE.requestSig = pSig;
      }
      POS_STATE.busy = true;
      renderPosCartZone();
      const placeArgs = {
        p_restaurant: R.id,
        p_table: POS_STATE.orderType === "delivery" ? "DELIVERY" : POS_STATE.orderType === "takeaway" ? "TAKEAWAY" : (POS_STATE.table || "1"),
        p_order_type: POS_STATE.orderType,
        p_items: POS_STATE.cart.map((l) => ({ id: l.id, variant: l.variant, modifier: l.modifier, addons: l.addons, qty: l.qty })),
        p_customer_name: POS_STATE.name.trim() || "Walk-in Guest",
        p_phone: POS_STATE.phone,
        p_notes: POS_STATE.notes.trim(),
        p_coupon_code: POS_STATE.coupon,
        p_manual_discount: manDiscRupees,
        p_manual_discount_reason: reasonStr,
        p_delivery_address: POS_STATE.orderType === "delivery" ? POS_STATE.address.trim() : "",
        p_request_id: POS_STATE.requestId || null,
        p_held_id: POS_STATE.activeHoldId || null
      };
      const finishOfflineOrder = async () => {
        if (POS_STATE.coupon && !POS_STATE.couponInfo) {
          showToast("Promo coupons require internet verification — clear coupon to place this order offline.", "error", 4500);
          return;
        }
        if (!window.DigiConvoSync || typeof window.DigiConvoSync.queueRpc !== "function") {
          showToast("Offline sync engine unavailable. Reload once online.", "error");
          return;
        }
        const reqId = placeArgs.p_request_id || (typeof uuid === "function" ? uuid() : window.DigiConvoSync.uuid());
        placeArgs.p_request_id = reqId;
        const menuMap = new Map(POS_STATE.menu.map((m) => [m.id, m]));
        const localOrder = {
          id: "offline-" + reqId,
          restaurant_id: R.id,
          order_no: "OFF-" + reqId.slice(0, 6).toUpperCase(),
          kot_no: "KOT-OFF-" + reqId.slice(0, 4).toUpperCase(),
          created_at: new Date().toISOString(),
          status: "Pending",
          payment_status: "Unpaid",
          order_type: placeArgs.p_order_type,
          table_number: placeArgs.p_table,
          customer_name: placeArgs.p_customer_name,
          customer_phone: placeArgs.p_phone,
          delivery_address: placeArgs.p_delivery_address,
          notes: placeArgs.p_notes,
          coupon_code: placeArgs.p_coupon_code || null,
          subtotal: est.sub,
          discount: est.offerDisc,
          coupon_discount: est.cpD,
          manual_discount: est.manD,
          manual_discount_reason: reasonStr,
          packaging_charge: est.pkg,
          service_charge: est.svc,
          taxable_value: est.taxable,
          gst: est.gst,
          round_off: est.roundOff,
          total: est.total,
          staff_placed: true,
          placed_by_name: (typeof S !== "undefined" && S.email) ? displayLogin(S.email) : "Counter",
          _offlinePending: true,
          cart: POS_STATE.cart.map((l) => {
            const mi = menuMap.get(l.id);
            return {
              id: l.id,
              name: l.label,
              qty: l.qty,
              quantity: l.qty,
              price: l.unitPrice,
              original_price: l.unitPrice,
              total: Number((l.unitPrice * l.qty).toFixed(2)),
              gst_rate: mi ? mi.gst_rate : undefined,
              kot_station: (mi && mi.kot_station) || "Kitchen"
            };
          })
        };
        await window.DigiConvoSync.queueRpc("v8_staff_place_order", placeArgs, `POS ${localOrder.order_no} (${money(localOrder.total)})`, { offlineOrder: localOrder });
        if (typeof S !== "undefined" && Array.isArray(S.orders)) S.orders.unshift(localOrder);
        if (POS_STATE.printKot && typeof printHtml === "function" && typeof kotHtml === "function") printHtml(kotHtml(localOrder));
        if (andSettle) {
          printV8GstBill(localOrder);
          showToast(`Saved offline (${localOrder.order_no})! Provisional slip printed — auto-syncs online for final GST invoice.`, "success", 5500);
        } else {
          showToast(`Saved offline (${localOrder.order_no}) — queued for auto-sync!`, "success", 4500);
        }
        POS_STATE.cart = []; POS_STATE.name = ""; POS_STATE.phone = ""; POS_STATE.coupon = ""; POS_STATE.couponInfo = null; POS_STATE.manDiscVal = 0; POS_STATE.manReason = ""; POS_STATE.notes = ""; POS_STATE.address = ""; POS_STATE.activeHoldId = ""; POS_STATE.requestId = ""; POS_STATE.requestSig = "";
        if (typeof renderLive === "function") renderLive();
        await renderPosPage();
      };
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          await finishOfflineOrder();
          return;
        }
        const res = await rpc("v8_staff_place_order", placeArgs);
        if (!res || !res.ok || !res.order) { showToast("Order failed.", "error"); return; }
        showToast(`Order ${res.order.order_no} (${res.order.kot_no}) placed!`, "success");
        if (POS_STATE.printKot && typeof printHtml === "function" && typeof kotHtml === "function") printHtml(kotHtml(res.order));
        POS_STATE.cart = []; POS_STATE.name = ""; POS_STATE.phone = ""; POS_STATE.coupon = ""; POS_STATE.couponInfo = null; POS_STATE.manDiscVal = 0; POS_STATE.manReason = ""; POS_STATE.notes = ""; POS_STATE.address = ""; POS_STATE.activeHoldId = ""; POS_STATE.requestId = ""; POS_STATE.requestSig = "";
        if (typeof refreshLive === "function") await refreshLive();
        loadV8Extras();
        await renderPosPage();
        if (andSettle) await openSettleDialog(res.order, { keepKitchenActive: true });
      } catch (e) {
        const isNet = typeof isNetworkErr === "function" ? isNetworkErr(e) : e.code === "NETWORK";
        if (isNet) {
          await finishOfflineOrder();
          return;
        }
        showToast((e && e.message) || "Could not place order.", "error");
      } finally {
        POS_STATE.busy = false;
        renderPosCartZone();
      }
    }
    document.getElementById("v8PosPlaceBtn")?.addEventListener("click", () => submitPosOrder(false));
    document.getElementById("v8PosSettleBtn")?.addEventListener("click", () => submitPosOrder(true));
    document.getElementById("v8PosHoldBtn")?.addEventListener("click", async () => {
      if (!hasPro()) { await openUpgradeModal("Hold & Recall POS Bills", "Park open counter carts mid-rush and recall them in one click with Growth Pro (₹899/mo)."); return; }
      if (!POS_STATE.cart.length) return;
      const est = posEstimate();
      const lbl = await Dialog.prompt({ title: "Hold Current Bill", label: "Label (e.g. Guest in blue shirt / Phone order)", value: POS_STATE.name || (POS_STATE.orderType === "delivery" ? "Delivery Hold" : POS_STATE.orderType === "takeaway" ? "Takeaway Hold" : "Table " + POS_STATE.table), maxlength: 60 });
      if (!lbl) return;
      try {
        const prevHoldId = POS_STATE.activeHoldId || "";
        await rpc("v8_hold_order", { p_restaurant: R.id, p_action: "save", p_payload: { label: lbl, order_type: POS_STATE.orderType, table_number: POS_STATE.table, customer_name: POS_STATE.name, customer_phone: POS_STATE.phone, delivery_address: POS_STATE.address, notes: POS_STATE.notes, coupon_code: POS_STATE.coupon, manual_discount: est.manD, manual_discount_reason: POS_STATE.manReason, cart: POS_STATE.cart } });
        if (prevHoldId) {
          await rpc("v8_hold_order", { p_restaurant: R.id, p_action: "delete", p_payload: { id: prevHoldId } }).catch(() => {});
        }
        POS_STATE.cart = []; POS_STATE.name = ""; POS_STATE._autoName = ""; POS_STATE.phone = ""; POS_STATE.coupon = ""; POS_STATE.couponInfo = null; POS_STATE.manDiscVal = 0; POS_STATE.manReason = ""; POS_STATE.notes = ""; POS_STATE.address = ""; POS_STATE.activeHoldId = ""; POS_STATE.requestId = ""; POS_STATE.requestSig = "";
        showToast("Bill placed on hold!", "success");
        renderPosPage();
      } catch (e) { showToast((e && e.message) || "Failed to hold bill.", "error"); }
    });
  }

  // --- WAITLIST & TABLE RESERVATIONS DIALOG ---
  async function openReservationsDialog() {
    if (typeof canBill === "function" && !canBill()) return;
    if (!hasPro()) { await openUpgradeModal("Waitlist & Table Reservations", "Manage incoming dining waitlists and pre-booked tables in Growth Pro (₹899/mo)."); return; }
    if (typeof loadTables === "function" && (!S.tables || !S.tables.length)) {
      try { await loadTables(); } catch (_) {}
    }
    let res = { reservations: [] };
    try {
      res = await rpc("v8_reservations", { p_restaurant: R.id, p_action: "list" });
    } catch (e) {
      showToast((e && e.message) || "Could not load reservations.", "error");
    }
    const list = (res && res.reservations) || [];
    const tables = (typeof S !== "undefined" && Array.isArray(S.tables)) ? S.tables : [];
    const action = await Dialog.open({
      title: "Waitlist & Table Reservations", wide: true,
      body: `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:10px;">
          <input id="resName" class="dlgInput" maxlength="60" placeholder="Guest Name *">
          <input id="resPhone" class="dlgInput" maxlength="10" placeholder="Mobile (10-digit)">
          <input id="resPax" class="dlgInput" type="number" min="1" max="50" value="2" placeholder="Pax">
          <select id="resTbl" class="dlgInput"><option value="">Waitlist (No table yet)</option>${tables.map((t) => `<option value="${esc(t.table_number)}">Table ${esc(t.table_number)} (${esc(t.section || "Main")})</option>`).join("")}</select>
          <input id="resTime" class="dlgInput" type="datetime-local">
          <button type="button" class="primaryButton" id="resAddBtn">+ Add</button>
        </div>
        <div id="resListBox" style="max-height:280px;overflow-y:auto;">
          ${list.length ? `<table style="width:100%;font-size:12.5px;border-collapse:collapse;">
            <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:5px;">Guest</th><th>Pax</th><th>Table</th><th>When</th><th>Status</th><th style="text-align:right;">Action</th></tr></thead>
            <tbody>${list.map((r) => `<tr style="border-bottom:1px solid var(--border);">
              <td style="padding:5px;"><strong>${esc(r.guest_name)}</strong>${r.guest_phone ? `<div style="font-size:11px;color:var(--muted);">${esc(r.guest_phone)}</div>` : ""}</td>
              <td>${num(r.party_size, 2)}</td>
              <td>${r.table_number ? "T" + esc(r.table_number) : "Waitlist"}</td>
              <td>${esc(fmtDateTime(r.reserved_for))}</td>
              <td><span class="v8Pill">${esc(r.status)}</span></td>
              <td style="text-align:right;white-space:nowrap;">
                ${["waiting", "confirmed"].includes(r.status) ? `<button type="button" class="primaryButton" style="padding:3px 7px;font-size:11px;" data-res-st="seated" data-res-id="${esc(r.id)}">Seat</button> <button type="button" class="secondaryButton" style="padding:3px 7px;font-size:11px;" data-res-st="cancelled" data-res-id="${esc(r.id)}">Cancel</button>` : ""}
              </td>
            </tr>`).join("")}</tbody>
          </table>` : `<p class="dlgText">No active reservations or waiting guests.</p>`}
        </div>`,
      buttons: [{ id: "close", label: "Close", kind: "primaryButton" }],
      onOpen() {
        const addBtn = document.getElementById("resAddBtn");
        const lbox = document.getElementById("resListBox");
        if (addBtn) addBtn.addEventListener("click", async () => {
          if (addBtn.disabled) return;
          const nm = String(document.getElementById("resName").value || "").trim();
          const ph = String(document.getElementById("resPhone").value || "").replace(/\D/g, "").slice(-10);
          if (!nm) { showToast("Enter guest name.", "error"); return; }
          if (document.getElementById("resPhone").value.trim() && ph.length !== 10) { showToast("Enter a 10-digit mobile number or leave blank.", "error"); return; }
          addBtn.disabled = true;
          try {
            await rpc("v8_reservations", { p_restaurant: R.id, p_action: "create", p_payload: {
              guest_name: nm, guest_phone: ph,
              party_size: Math.max(1, Math.min(50, Math.floor(num(document.getElementById("resPax").value, 2)))),
              table_number: document.getElementById("resTbl").value,
              reserved_for: document.getElementById("resTime").value || "",
              status: document.getElementById("resTbl").value ? "confirmed" : "waiting"
            }});
            showToast("Added!", "success");
            Dialog.close(null);
            openReservationsDialog();
          } catch (e) { showToast((e && e.message) || "Failed.", "error"); }
          finally { if (addBtn.isConnected) addBtn.disabled = false; }
        });
        if (lbox) lbox.addEventListener("click", async (ev) => {
          const b = ev.target.closest("[data-res-id]"); if (!b || b.disabled) return;
          b.disabled = true;
          try {
            await rpc("v8_reservations", { p_restaurant: R.id, p_action: "status", p_payload: { id: b.dataset.resId, status: b.dataset.resSt } });
            const r = list.find((x) => x.id === b.dataset.resId);
            if (b.dataset.resSt === "seated" && r) {
              POS_STATE.orderType = "dine_in";
              if (r.table_number) POS_STATE.table = r.table_number;
              if (r.guest_name) POS_STATE.name = r.guest_name;
              if (r.guest_phone) POS_STATE.phone = String(r.guest_phone).replace(/\D/g, "").slice(-10);
              Dialog.close(null);
              showToast(`Seated ${r.guest_name}${r.table_number ? " at Table " + r.table_number : ""}! Opening POS...`, "success");
              if (typeof switchPage === "function") switchPage("v8pos");
              return;
            }
            Dialog.close(null);
            openReservationsDialog();
          } catch (e) { showToast((e && e.message) || "Update failed.", "error"); }
          finally { if (b.isConnected) b.disabled = false; }
        });
      }
    });
    return action;
  }

  // --- INVENTORY, RECIPES & EXPENSES PAGE (ADMIN ONLY) ---
  let INV_Q = "", INV_LOW_ONLY = false, EXP_FROM = "", EXP_TO = "", EXP_CAT = "", invSeq = 0;
  async function renderInvPage() {
    const el = document.getElementById("v8inv");
    if (!el || (typeof isAdmin === "function" && !isAdmin())) return;
    const seq = ++invSeq;
    await loadV8Meta();
    if (seq !== invSeq) return;
    const isPro = hasPro();
    const proPill = proPillHtml();
    const today = businessDateNow();
    if (!EXP_TO) EXP_TO = today;
    if (!EXP_FROM) EXP_FROM = today.slice(0, 8) + "01";
    const [invRes, expRes, menuList] = await Promise.all([
      isPro ? rpc("v8_inventory", { p_restaurant: R.id, p_action: "list" }).catch(() => ({ items: [], recipes: [], movements: [], dish_costs: [] })) : Promise.resolve({ items: [], recipes: [], movements: [], dish_costs: [] }),
      rpc("v8_expenses", { p_restaurant: R.id, p_action: "list", p_payload: { from: EXP_FROM, to: EXP_TO } }).catch(() => ({ expenses: [] })),
      isPro ? rpc("get_menu", { p_restaurant: R.id }).catch(() => []) : Promise.resolve([])
    ]);
    if (seq !== invSeq) return;
    const items = (invRes && invRes.items) || [];
    const recipes = (invRes && invRes.recipes) || [];
    const movs = (invRes && invRes.movements) || [];
    const dishCosts = (invRes && invRes.dish_costs) || [];
    const expsAll = (expRes && expRes.expenses) || [];
    const exps = EXP_CAT ? expsAll.filter((e) => e.category === EXP_CAT) : expsAll;

    const totalStockVal = items.reduce((s, i) => s + (Math.max(0, num(i.current_stock)) * num(i.avg_cost)), 0);
    const lowCount = items.filter((i) => num(i.current_stock) <= num(i.min_stock)).length;
    const monthExpTotal = expsAll.reduce((s, e) => s + num(e.amount), 0);
    const inputGstTotal = (invRes && invRes.input_gst_total !== undefined) ? num(invRes.input_gst_total) : movs.filter((m) => m.movement_type === "purchase").reduce((s, m) => s + num(m.gst_amount), 0);
    const ql = INV_Q.trim().toLowerCase();
    const shownItems = items.filter((i) => {
      if (INV_LOW_ONLY && num(i.current_stock) > num(i.min_stock)) return false;
      if (ql && !i.name.toLowerCase().includes(ql) && !(i.category || "").toLowerCase().includes(ql)) return false;
      return true;
    });
    const expCats = ["Groceries", "Utilities/Gas", "Rent", "Staff Salary", "Packaging", "Maintenance", "Other"];
    const expByCat = Object.create(null);
    expsAll.forEach((e) => { expByCat[e.category] = (expByCat[e.category] || 0) + num(e.amount); });

    el.innerHTML = `
      <div class="v8KpiGrid4" style="margin-bottom:14px;">
        <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Stock Valuation${proPill}</div><strong style="font-size:18px;">${isPro ? money(totalStockVal) : "PRO"}</strong></div>
        <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Low Stock Alerts${proPill}</div><strong style="font-size:18px;color:${lowCount > 0 ? "#dc2626" : "#15803d"};">${isPro ? `${lowCount} / ${items.length}` : "PRO"}</strong></div>
        <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Input GST Paid (ITC)${proPill}</div><strong style="font-size:18px;color:#0284c7;">${isPro ? money(inputGstTotal) : "PRO"}</strong></div>
        <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Period Expenses</div><strong style="font-size:18px;color:#b45309;">${money(monthExpTotal)}</strong></div>
      </div>

      <div class="v8CrmGrid">
        <div style="${cardStyle()}">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <h3 style="margin:0;"><i class="fa-solid fa-boxes-stacked"></i> Raw Materials &amp; Stock${proPill} ${isPro ? `(<span id="v8InvShownCnt">${shownItems.length}</span>)` : ""}</h3>
            ${isPro ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="secondaryButton" id="v8InvRecBtn">Map Recipe (BOM)</button>
              <button type="button" class="primaryButton" id="v8InvAddBtn">+ Add Material</button>
            </div>` : ""}
          </div>
          ${!isPro ? proGateCardHtml("Raw Material Inventory, Auto Recipe BOM & Input ITC", "Automatically deduct paneer, oil, flour & packaging per dish sold, log vendor purchase GST (ITC), track wastage & physical audit variance.") : `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
            <input class="field" id="v8InvSearch" type="search" value="${esc(INV_Q)}" placeholder="Search material..." style="flex:1;min-width:160px;margin:0;">
            <label style="font-size:12.5px;display:flex;align-items:center;gap:5px;"><input type="checkbox" id="v8InvLowChk" ${INV_LOW_ONLY ? "checked" : ""}> Low Stock Only</label>
          </div>
          <div id="v8InvStockWrap"></div>`}
          ${dishCosts.length ? `<details style="margin-top:12px;font-size:12px;"><summary style="cursor:pointer;color:var(--accent,#c5a880);">Dish Food Cost &amp; Gross Margin (${dishCosts.length} mapped)</summary>
            <div style="overflow-x:auto;margin-top:8px;"><table style="width:100%;border-collapse:collapse;">
              <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:4px;">Dish</th><th>Sell Price</th><th>Food Cost</th><th>Margin</th><th></th></tr></thead>
              <tbody>${dishCosts.map((d) => {
                const margin = num(d.sell_price) > 0 ? Math.round(((num(d.sell_price) - num(d.food_cost)) / num(d.sell_price)) * 100) : 0;
                return `<tr style="border-bottom:1px dashed var(--border);"><td style="padding:4px;"><strong>${esc(d.menu_name)}</strong> (${esc(d.variant)})</td><td>${money(d.sell_price)}</td><td>${money(d.food_cost)}</td><td style="font-weight:700;color:${margin >= 60 ? "#15803d" : margin >= 40 ? "#b45309" : "#dc2626"};">${margin}%</td><td><button type="button" class="secondaryButton" style="padding:2px 6px;font-size:11px;color:#dc2626;" data-rec-del="${esc(d.menu_id)}" data-rec-var="${esc(d.variant)}">Unmap</button></td></tr>`;
              }).join("")}</tbody>
            </table></div>
          </details>` : ""}
          ${recipes.length ? `<details style="margin-top:8px;font-size:12px;"><summary style="cursor:pointer;color:var(--muted);">BOM Ingredient Links (${recipes.length})</summary>
            <div style="margin-top:6px;">${recipes.map((r) => `<div style="padding:3px 0;border-bottom:1px dashed var(--border);"><strong>${esc(r.menu_name)} (${esc(r.variant)})</strong> &rarr; ${num(r.qty_required)} ${esc(r.unit)} ${esc(r.inv_name)}</div>`).join("")}</div>
          </details>` : ""}
        </div>

        <div style="${cardStyle()}">
          <h3 style="margin:0 0 10px;"><i class="fa-solid fa-wallet"></i> Operating Expenses</h3>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:6px;margin-bottom:10px;align-items:end;">
            <div><label class="fieldLabel">From</label><input class="field" type="date" id="v8ExpFrom" value="${esc(EXP_FROM)}" style="margin:0;"></div>
            <div><label class="fieldLabel">To</label><input class="field" type="date" id="v8ExpTo" value="${esc(EXP_TO)}" style="margin:0;"></div>
            <div><label class="fieldLabel">Category</label><select class="field" id="v8ExpFilterCat" style="margin:0;"><option value="">All</option>${expCats.map((c) => `<option value="${esc(c)}" ${EXP_CAT === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
            <button type="button" class="secondaryButton" id="v8ExpFilterBtn">Filter</button>
          </div>
          <form id="v8ExpForm" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
            <select id="v8ExpCat" class="field" style="margin:0;">${expCats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
            <input id="v8ExpAmt" class="field" type="number" min="0.01" step="0.01" required placeholder="Amount (₹)" style="margin:0;">
            <select id="v8ExpMode" class="field" style="margin:0;"><option value="Cash">Cash</option><option value="UPI">UPI / Bank</option></select>
            <input id="v8ExpDate" class="field" type="date" value="${today}" style="margin:0;">
            <input id="v8ExpDesc" class="field" style="grid-column:1/-1;margin:0;" maxlength="180" placeholder="Description (e.g. LPG cylinder, Sabzi market)">
            <button type="submit" class="primaryButton" style="grid-column:1/-1;">+ Log Expense</button>
          </form>
          ${monthExpTotal > 0 ? `<div id="v8ExpChart" style="margin-bottom:12px;"></div>` : ""}
          <div style="max-height:220px;overflow-y:auto;">
            ${exps.map((e) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:12.5px;">
              <div><strong>${esc(e.category)}</strong> &bull; ${esc(e.business_date)}<div style="font-size:11px;color:var(--muted);">${esc(e.description || e.payment_mode)}</div></div>
              <div style="display:flex;align-items:center;gap:6px;"><strong>${money(e.amount)}</strong>
                <button type="button" class="secondaryButton" style="padding:2px 6px;font-size:11px;" data-exp-edit="${esc(e.id)}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                <button type="button" style="background:none;border:none;color:#dc2626;cursor:pointer;font-size:15px;" data-exp-del="${esc(e.id)}">&times;</button>
              </div>
            </div>`).join("") || `<div class="muted" style="font-size:12.5px;">No expenses in selected range.</div>`}
          </div>
        </div>
      </div>
      ${movs.length ? `<div style="${cardStyle()}"><h3 style="margin:0 0 8px;"><i class="fa-solid fa-clock-rotate-left"></i> Recent Stock, Audit &amp; Purchase Ledger</h3>
        <div style="max-height:220px;overflow-y:auto;"><table style="width:100%;font-size:12px;border-collapse:collapse;">
          <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:5px;">Time</th><th>Item</th><th>Type</th><th>Qty</th><th>Cost / ITC GST</th><th>Supplier / Notes</th></tr></thead>
          <tbody>${movs.map((m) => `<tr style="border-bottom:1px solid var(--border);"><td style="padding:5px;">${esc(fmtDateTime(m.created_at))}</td><td>${esc(m.item_name)}</td><td>${esc(m.movement_type)}</td><td style="font-weight:700;color:${num(m.qty_delta) < 0 ? "#b45309" : "#15803d"};">${num(m.qty_delta) > 0 ? "+" : ""}${num(m.qty_delta)} ${esc(m.unit)}</td><td>${num(m.unit_cost) > 0 ? money(m.unit_cost) + (num(m.gst_amount) > 0 ? " (GST " + money(m.gst_amount) + ")" : "") : "-"}</td><td>${esc(m.supplier_name || m.invoice_ref || m.notes || "")}</td></tr>`).join("")}</tbody>
        </table></div>
      </div>` : ""}`;

    function renderInvStockWrap() {
      const wrap = document.getElementById("v8InvStockWrap");
      const cntEl = document.getElementById("v8InvShownCnt");
      const qCur = INV_Q.trim().toLowerCase();
      const filtered = items.filter((i) => {
        if (INV_LOW_ONLY && num(i.current_stock) > num(i.min_stock)) return false;
        if (qCur && !i.name.toLowerCase().includes(qCur) && !(i.category || "").toLowerCase().includes(qCur)) return false;
        return true;
      });
      if (cntEl) cntEl.textContent = String(filtered.length);
      if (!wrap) return;
      wrap.innerHTML = filtered.length ? `<div style="overflow-x:auto;"><table style="width:100%;font-size:12.5px;border-collapse:collapse;">
        <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:6px;">Material</th><th>Stock</th><th>Min</th><th>Avg Cost</th><th style="text-align:right;">Actions</th></tr></thead>
        <tbody>${filtered.map((i) => {
          const low = num(i.current_stock) <= num(i.min_stock);
          return `<tr style="border-bottom:1px solid var(--border);">
            <td style="padding:6px;"><strong>${esc(i.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(i.category)}</div></td>
            <td style="font-weight:700;color:${low ? "#dc2626" : "#15803d"};">${num(i.current_stock)} ${esc(i.unit)}</td>
            <td>${num(i.min_stock)} ${esc(i.unit)}</td>
            <td>${money(i.avg_cost)}/${esc(i.unit)}</td>
            <td style="text-align:right;white-space:nowrap;">
              <button type="button" class="primaryButton" style="padding:3px 7px;font-size:11px;" data-inv-mv="${esc(i.id)}" data-inv-t="purchase">+ Stock</button>
              <button type="button" class="secondaryButton" style="padding:3px 7px;font-size:11px;" data-inv-audit="${esc(i.id)}" title="Physical Audit Count">Audit</button>
              <button type="button" class="secondaryButton" style="padding:3px 7px;font-size:11px;" data-inv-mv="${esc(i.id)}" data-inv-t="wastage">Waste</button>
              <button type="button" class="secondaryButton" style="padding:3px 7px;font-size:11px;" data-inv-edit="${esc(i.id)}" title="Edit Material"><i class="fa-solid fa-pen"></i></button>
              <button type="button" class="secondaryButton" style="padding:3px 7px;font-size:11px;color:#dc2626;" data-inv-del="${esc(i.id)}" title="Delete Material">&times;</button>
            </td>
          </tr>`;
        }).join("")}</tbody>
      </table></div>` : `<p class="muted">No raw materials match${qCur || INV_LOW_ONLY ? " this filter" : " — add Paneer, Oil, Milk, Cheese etc."}.</p>`;
    }
    renderInvStockWrap();
    if (monthExpTotal > 0 && typeof Charts !== "undefined") {
      const expColors = ["#d97706", "#0284c7", "#7c3aed", "#16a34a", "#e11d48", "#ea580c", "#9a6b2f"];
      Charts.donut(document.getElementById("v8ExpChart"), Object.entries(expByCat).sort((a, b) => b[1] - a[1]).map(([c, v], idx) => ({
        label: c,
        value: v,
        color: expColors[idx % expColors.length]
      })), { title: "Expenses by Category", centerLabel: "Expenses" });
    }

    document.getElementById("v8InvSearch")?.addEventListener("input", (ev) => { INV_Q = ev.target.value; renderInvStockWrap(); });
    document.getElementById("v8InvLowChk")?.addEventListener("change", (ev) => { INV_LOW_ONLY = ev.target.checked; renderInvStockWrap(); });
    document.getElementById("v8ExpFilterBtn")?.addEventListener("click", () => {
      const f = document.getElementById("v8ExpFrom").value, t = document.getElementById("v8ExpTo").value;
      if (f && t && f <= t) { EXP_FROM = f; EXP_TO = t; EXP_CAT = document.getElementById("v8ExpFilterCat").value; renderInvPage(); }
      else showToast("Choose valid date range.", "error");
    });

    async function openMaterialDialog(existing) {
      let p = {};
      const res = await Dialog.open({
        title: existing ? `Edit Material — ${existing.name}` : "Add Raw Material",
        body: `<label class="dlgLabel">Ingredient Name *</label><input id="imName" class="dlgInput" maxlength="80" value="${esc(existing?.name || "")}" placeholder="e.g. Paneer, Cooking Oil, Coke Can">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
            <div><label class="dlgLabel">Category</label><input id="imCat" class="dlgInput" value="${esc(existing?.category || "Groceries")}" maxlength="40"></div>
            <div><label class="dlgLabel">Unit</label><select id="imUnit" class="dlgInput">${["kg", "g", "L", "ml", "pcs"].map((u) => `<option value="${u}" ${existing?.unit === u ? "selected" : ""}>${u}</option>`).join("")}</select></div>
            ${existing ? `<div><label class="dlgLabel">Current Stock</label><input class="dlgInput" disabled value="${num(existing.current_stock)} ${esc(existing.unit)} (use Audit)"></div>` : `<div><label class="dlgLabel">Opening Stock</label><input id="imCur" class="dlgInput" type="number" min="0" step="0.01" value="0"></div>`}
            <div><label class="dlgLabel">Min Alert Level</label><input id="imMin" class="dlgInput" type="number" min="0" step="0.01" value="${existing ? num(existing.min_stock) : 2}"></div>
          </div>
          <label class="dlgLabel" style="margin-top:8px;display:block;">Avg Cost per Unit (₹)</label><input id="imCost" class="dlgInput" type="number" min="0" step="0.5" value="${existing ? num(existing.avg_cost) : 0}">`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save Ingredient", kind: "primaryButton" }],
        onClick(bid) {
          if (bid !== "save") return;
          const nm = String(document.getElementById("imName").value || "").trim();
          if (!nm) return { error: "Enter ingredient name." };
          const openQty = existing ? num(existing.current_stock) : num(document.getElementById("imCur")?.value, -1);
          const minQty = num(document.getElementById("imMin").value, -1);
          const avgCost = num(document.getElementById("imCost").value, -1);
          if (!existing && openQty < 0) return { error: "Opening stock cannot be negative." };
          if (minQty < 0) return { error: "Min alert level cannot be negative." };
          if (avgCost < 0) return { error: "Avg cost cannot be negative." };
          p = {
            id: existing?.id || null, name: nm, category: document.getElementById("imCat").value.trim(),
            unit: document.getElementById("imUnit").value,
            current_stock: openQty,
            min_stock: minQty, avg_cost: avgCost
          };
        }
      });
      if (res !== "save") return;
      try { await rpc("v8_inventory", { p_restaurant: R.id, p_action: "save_item", p_payload: p }); showToast("Ingredient saved!", "success"); loadV8Extras(); renderInvPage(); }
      catch (e) { showToast((e && e.message) || "Failed.", "error"); }
    }
    document.getElementById("v8InvAddBtn")?.addEventListener("click", () => openMaterialDialog(null));
    el.querySelectorAll("[data-rec-del]").forEach((btn) => btn.addEventListener("click", async () => {
      if (!(await Dialog.confirm(`Remove recipe mapping (${btn.dataset.recVar})?`, { danger: true, confirmText: "Remove" }))) return;
      try { await rpc("v8_inventory", { p_restaurant: R.id, p_action: "delete_recipe", p_payload: { menu_id: btn.dataset.recDel, variant: btn.dataset.recVar } }); showToast("Recipe unmapped.", "info"); renderInvPage(); }
      catch (e) { showToast((e && e.message) || "Failed.", "error"); }
    }));
    document.getElementById("v8InvStockWrap")?.addEventListener("click", async (ev) => {
      const ed = ev.target.closest("[data-inv-edit]");
      if (ed) { const it = items.find((x) => x.id === ed.dataset.invEdit); if (it) openMaterialDialog(it); return; }

      const dl = ev.target.closest("[data-inv-del]");
      if (dl) {
        const it = items.find((x) => x.id === dl.dataset.invDel);
        if (!it || !(await Dialog.confirm(`Remove "${it.name}" and unlink its recipes? (Past purchase/audit logs are preserved safely.)`, { danger: true, confirmText: "Remove" }))) return;
        try {
          const dRes = await rpc("v8_inventory", { p_restaurant: R.id, p_action: "delete_item", p_payload: { id: it.id } });
          showToast((dRes && dRes.message) || "Ingredient removed.", "info");
          loadV8Extras(); renderInvPage();
        } catch (e) { showToast((e && e.message) || "Failed.", "error"); }
        return;
      }

      const au = ev.target.closest("[data-inv-audit]");
      if (au) {
        const item = items.find((x) => x.id === au.dataset.invAudit);
        if (!item) return;
        let target = num(item.current_stock), notes = "";
        const res = await Dialog.open({
          title: `Physical Stock Audit — ${item.name}`,
          body: `<p class="dlgText">System stock: <b>${num(item.current_stock)} ${esc(item.unit)}</b>. Enter actual physical shelf count:</p>
            <label class="dlgLabel">Actual Counted Stock (${esc(item.unit)}) *</label><input id="auQty" class="dlgInput" type="number" min="0" step="0.01" value="${num(item.current_stock)}">
            <label class="dlgLabel" style="margin-top:8px;display:block;">Audit Note</label><input id="auNote" class="dlgInput" maxlength="120" placeholder="Weekly physical verification">`,
          buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Reconcile Stock", kind: "primaryButton" }],
          onClick(bid) {
            if (bid !== "save") return;
            target = num(document.getElementById("auQty").value, -1);
            if (target < 0) return { error: "Actual stock cannot be negative." };
            notes = String(document.getElementById("auNote").value || "").trim() || "Physical stock audit";
          }
        });
        if (res !== "save") return;
        try { await rpc("v8_inventory", { p_restaurant: R.id, p_action: "add_stock", p_payload: { inv_item_id: item.id, movement_type: "adjustment", target_stock: target, notes } }); showToast("Stock reconciled!", "success"); loadV8Extras(); renderInvPage(); }
        catch (e) { showToast((e && e.message) || "Failed.", "error"); }
        return;
      }

      const mv = ev.target.closest("[data-inv-mv]");
      if (mv) {
        const item = items.find((x) => x.id === mv.dataset.invMv);
        const t = mv.dataset.invT;
        if (!item) return;
        let pl = {};
        const res = await Dialog.open({
          title: `${t === "purchase" ? "Purchase Stock-In" : "Log Wastage / Spoilage"} — ${item.name} (${item.unit})`,
          body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div><label class="dlgLabel">Quantity (${esc(item.unit)}) *</label><input id="mvQty" class="dlgInput" type="number" min="0.001" step="0.01" placeholder="0"></div>
              ${t === "purchase" ? `<div><label class="dlgLabel">Cost per ${esc(item.unit)} (₹)</label><input id="mvCost" class="dlgInput" type="number" min="0" step="0.5" value="${num(item.avg_cost)}"></div>` : `<div></div>`}
            </div>
            ${t === "purchase" ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
              <div><label class="dlgLabel">Supplier Name</label><input id="mvSup" class="dlgInput" maxlength="80"></div>
              <div><label class="dlgLabel">Bill Ref / Invoice #</label><input id="mvRef" class="dlgInput" maxlength="40" placeholder="Bill #"></div>
            </div><label class="dlgLabel" style="margin-top:8px;display:block;">Input GST Paid (₹)</label><input id="mvGst" class="dlgInput" type="number" min="0" step="0.5" value="0">` : ""}
            <label class="dlgLabel" style="margin-top:8px;display:block;">Notes</label><input id="mvNote" class="dlgInput" maxlength="150" placeholder="${t === "wastage" ? "e.g. Expired / Burnt" : "Optional notes"}">`,
          buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save", kind: "primaryButton" }],
          onClick(bid) {
            if (bid !== "save") return;
            const q = num(document.getElementById("mvQty").value, 0);
            if (q <= 0) return { error: "Quantity must be positive." };
            pl = { inv_item_id: item.id, movement_type: t, qty: q, unit_cost: t === "purchase" ? num(document.getElementById("mvCost").value, 0) : 0, gst_amount: t === "purchase" ? num(document.getElementById("mvGst").value, 0) : 0, supplier_name: t === "purchase" ? document.getElementById("mvSup").value : "", invoice_ref: t === "purchase" ? document.getElementById("mvRef").value : "", notes: document.getElementById("mvNote").value };
          }
        });
        if (res !== "save") return;
        try { await rpc("v8_inventory", { p_restaurant: R.id, p_action: "add_stock", p_payload: pl }); showToast("Stock updated!", "success"); loadV8Extras(); renderInvPage(); }
        catch (e) { showToast((e && e.message) || "Failed.", "error"); }
      }
    });

    const recBtn = document.getElementById("v8InvRecBtn");
    if (recBtn) recBtn.addEventListener("click", async () => {
      if (!items.length || !menuList.length) { showToast("Add both menu dishes and raw materials first.", "error"); return; }
      let mid = menuList[0].id, variant = "full", ings = [];
      const res = await Dialog.open({
        title: "Map Dish Recipe (BOM Auto-Deduction)", wide: true,
        body: `<div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-bottom:10px;">
            <select id="rcMenu" class="dlgInput">${menuList.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.category)})</option>`).join("")}</select>
            <select id="rcVar" class="dlgInput"><option value="full">Full Portion</option><option value="half">Half Portion</option></select>
          </div>
          <p class="dlgText small">Enter quantity of each raw material consumed per 1 plate sold (0 = not used):</p>
          <div style="max-height:240px;overflow-y:auto;">${items.map((i) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border);">
            <span style="font-size:13px;">${esc(i.name)} (${esc(i.unit)})</span>
            <input type="number" step="0.001" min="0" value="0" data-rc-ing="${esc(i.id)}" class="dlgInput" style="width:110px;margin:0;padding:4px 6px;">
          </div>`).join("")}</div>`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save Recipe", kind: "primaryButton" }],
        onOpen() {
          const mSel = document.getElementById("rcMenu"), vSel = document.getElementById("rcVar");
          const syncRecipeInputs = () => {
            const curM = mSel.value, curV = vSel.value;
            const byIng = Object.create(null);
            recipes.forEach((r) => { if (r.menu_id === curM && r.variant === curV) byIng[r.inv_item_id] = num(r.qty_required, 0); });
            document.querySelectorAll("[data-rc-ing]").forEach((inp) => { inp.value = byIng[inp.dataset.rcIng] || 0; });
          };
          syncRecipeInputs();
          mSel.addEventListener("change", syncRecipeInputs);
          vSel.addEventListener("change", syncRecipeInputs);
        },
        onClick(bid) {
          if (bid !== "save") return;
          mid = document.getElementById("rcMenu").value;
          variant = document.getElementById("rcVar").value;
          ings = Array.from(document.querySelectorAll("[data-rc-ing]")).map((inp) => ({ inv_item_id: inp.dataset.rcIng, qty_required: num(inp.value, 0) })).filter((x) => x.qty_required > 0);
        }
      });
      if (res !== "save") return;
      try { await rpc("v8_inventory", { p_restaurant: R.id, p_action: "save_recipe", p_payload: { menu_id: mid, variant, ingredients: ings } }); showToast("Recipe saved! Future orders will auto-deduct ingredients.", "success"); renderInvPage(); }
      catch (e) { showToast((e && e.message) || "Failed.", "error"); }
    });

    const expForm = document.getElementById("v8ExpForm");
    if (expForm) expForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const sb = expForm.querySelector('button[type="submit"]');
      if (sb && sb.disabled) return;
      const amt = num(document.getElementById("v8ExpAmt").value, 0);
      if (amt <= 0) { showToast("Amount must be greater than 0.", "error"); return; }
      if (sb) sb.disabled = true;
      try {
        await rpc("v8_expenses", { p_restaurant: R.id, p_action: "add", p_payload: { category: document.getElementById("v8ExpCat").value, amount: amt, payment_mode: document.getElementById("v8ExpMode").value, business_date: document.getElementById("v8ExpDate").value, description: document.getElementById("v8ExpDesc").value } });
        showToast("Expense logged!", "success");
        renderInvPage();
      } catch (err) { showToast((err && err.message) || "Could not log expense.", "error"); }
      finally { if (sb && sb.isConnected) sb.disabled = false; }
    });
    el.querySelectorAll("[data-exp-edit]").forEach((b) => b.addEventListener("click", async () => {
      const e = expsAll.find((x) => x.id === b.dataset.expEdit);
      if (!e) return;
      const editCats = e.category && !expCats.includes(e.category) ? [...expCats, e.category] : expCats;
      let pl = {};
      const res = await Dialog.open({
        title: "Edit Expense",
        body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><label class="dlgLabel">Category</label><select id="eeCat" class="dlgInput">${editCats.map((c) => `<option value="${esc(c)}" ${e.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
            <div><label class="dlgLabel">Amount (₹)</label><input id="eeAmt" class="dlgInput" type="number" min="0.01" step="0.01" value="${num(e.amount)}"></div>
            <div><label class="dlgLabel">Mode</label><select id="eeMode" class="dlgInput"><option value="Cash" ${e.payment_mode === "Cash" ? "selected" : ""}>Cash</option><option value="UPI" ${e.payment_mode !== "Cash" ? "selected" : ""}>UPI / Bank</option></select></div>
            <div><label class="dlgLabel">Date</label><input id="eeDate" class="dlgInput" type="date" value="${esc(e.business_date)}"></div>
          </div><label class="dlgLabel" style="margin-top:8px;display:block;">Description</label><input id="eeDesc" class="dlgInput" maxlength="180" value="${esc(e.description || "")}">`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Update", kind: "primaryButton" }],
        onClick(bid) {
          if (bid !== "save") return;
          const amt = num(document.getElementById("eeAmt").value, 0);
          if (amt <= 0) return { error: "Amount must be positive." };
          pl = { id: e.id, category: document.getElementById("eeCat").value, amount: amt, payment_mode: document.getElementById("eeMode").value, business_date: document.getElementById("eeDate").value, description: document.getElementById("eeDesc").value };
        }
      });
      if (res !== "save") return;
      try { await rpc("v8_expenses", { p_restaurant: R.id, p_action: "update", p_payload: pl }); showToast("Expense updated!", "success"); renderInvPage(); }
      catch (err) { showToast((err && err.message) || "Update failed.", "error"); }
    }));
    el.querySelectorAll("[data-exp-del]").forEach((b) => b.addEventListener("click", async () => {
      if (!(await Dialog.confirm("Delete this expense entry?", { danger: true, confirmText: "Delete" }))) return;
      try {
        await rpc("v8_expenses", { p_restaurant: R.id, p_action: "delete", p_payload: { id: b.dataset.expDel } });
        showToast("Expense removed.", "info");
        renderInvPage();
      } catch (err) { showToast((err && err.message) || "Could not delete expense.", "error"); }
    }));
  }

  // --- SMART PRO ANALYTICS, MENU ENGINEERING & P&L PAGE (ADMIN ONLY) ---
  let PRO_FROM = "", PRO_TO = "", proSeq = 0;
  async function renderProReportsPage() {
    const el = document.getElementById("v8pro");
    if (!el || (typeof isAdmin === "function" && !isAdmin())) return;
    const seq = ++proSeq;
    await loadV8Meta();
    if (seq !== proSeq) return;
    if (!hasPro()) {
      el.innerHTML = proGateCardHtml(
        "Smart Pro Analytics, Menu Engineering & Theft Leakage Audit",
        "Know your true food cost (COGS), net profit after expenses, top-margin dishes vs losers, input GST ITC, coupon ROI, and duplicate bill / discount / cancellation leakage.",
        `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-top:14px;">
          <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Estimated Net Profit &amp; COGS</div><strong style="color:#15803d;">Live Ex-GST P&amp;L</strong></div>
          <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Menu Engineering Matrix</div><strong>Dish Margin %</strong></div>
          <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Leakage Prevention</div><strong style="color:#b45309;">Reprints &amp; Voids</strong></div>
          <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Channel &amp; Peak Heatmap</div><strong style="color:#0284c7;">Hourly &amp; Weekday</strong></div>
        </div>`
      );
      return;
    }
    const today = businessDateNow();
    if (!PRO_TO) PRO_TO = today;
    if (!PRO_FROM) PRO_FROM = today.slice(0, 8) + "01";
    let rep;
    try {
      rep = await rpc("v8_pro_reports", { p_restaurant: R.id, p_from: PRO_FROM, p_to: PRO_TO });
    } catch (err) {
      if (seq !== proSeq) return;
      showToast((err && err.message) || "Could not load Pro Analytics.", "error");
      el.innerHTML = `<div style="${cardStyle()}"><p class="muted">${esc((err && err.message) || "Could not load Pro Analytics.")}</p></div>`;
      return;
    }
    if (seq !== proSeq) return;
    const p = rep.pnl || {}, lk = rep.leakage || {};
    const chMix = rep.channel_mix || [], payMix = rep.payment_mix || [], wk = rep.weekday_sales || [];
    const me = rep.menu_engineering || [], cpRoi = rep.coupon_roi || [];
    const ingCost = num(p.consumption_cogs) > 0 ? num(p.consumption_cogs) : (num(p.cogs) > 0 ? num(p.cogs) : num(p.purchases));
    const chanMeta = { dine_in: ["Dine-In", "#9a6b2f"], takeaway: ["Takeaway Counter", "#16a34a"], delivery: ["Home Delivery", "#0284c7"], pickup: ["Online Pickup", "#7c3aed"] };
    const payColors = { UPI: "#16a34a", Cash: "#9a6b2f", Card: "#0284c7", "Khata (Credit)": "#7c3aed", Split: "#d97706", Unpaid: "#dc2626" };
    const hrList = (rep.hourly || []).map((h) => ({
      label: String(h.hr).padStart(2, "0") + ":00",
      tipTitle: `${String(h.hr).padStart(2, "0")}:00 – ${String(h.hr).padStart(2, "0")}:59`,
      value: num(h.revenue),
      orders: num(h.orders)
    }));
    const wkList = wk.map((w) => ({ label: w.day_name, tipTitle: w.day_name, value: num(w.revenue), orders: num(w.orders) }));
    const chSlices = chMix.map((c) => {
      const m = chanMeta[c.channel] || [c.channel || "Other", "#64748b"];
      return { label: m[0], value: num(c.revenue), color: m[1], sub: `${num(c.orders)} orders` };
    });
    const paySlices = payMix.map((m, i) => ({
      label: m.mode || "Other",
      value: num(m.revenue),
      color: payColors[m.mode] || ["#16a34a", "#9a6b2f", "#0284c7", "#7c3aed", "#d97706"][i % 5],
      sub: `${num(m.orders)} bills`
    }));

    el.innerHTML = `
      <div class="dgcChartCard" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px;">
        <div><h3 style="margin:0;font-size:18px;"><i class="fa-solid fa-chart-simple" style="color:var(--accent,#9a6b2f);"></i> Business Health &amp; Profit Insights</h3>
          <small class="muted">Clear visual breakdown of sales, peak hours, dish profitability, and bills to watch.</small></div>
        <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;">
          <div><label class="fieldLabel">From</label><input class="field" type="date" id="proFrom" value="${esc(PRO_FROM)}"></div>
          <div><label class="fieldLabel">To</label><input class="field" type="date" id="proTo" value="${esc(PRO_TO)}"></div>
          <button type="button" class="primaryButton" id="proRunBtn">Update Charts</button>
          <button type="button" class="secondaryButton" id="proExportBtn"><i class="fa-solid fa-file-excel"></i> Download Excel</button>
        </div>
      </div>

      <div class="v8KpiGrid6" style="margin-bottom:14px;">
        <div class="dgcChartCard" style="padding:14px;"><div class="v8StatLbl">Total Sales (${num(p.orders)} orders)</div><strong style="font-size:20px;color:#15803d;">${money(p.sales)}</strong><div class="muted small">Avg Bill: ${money(p.avg_bill)}</div></div>
        <div class="dgcChartCard" style="padding:14px;"><div class="v8StatLbl">GST Collected / Purchase GST</div><strong style="font-size:18px;color:#0284c7;">${money(p.gst)}</strong><div class="muted small">Purchase GST Credit: ${money(p.input_gst)}</div></div>
        <div class="dgcChartCard" style="padding:14px;"><div class="v8StatLbl">Ingredient Cost / Stock Bought</div><strong style="font-size:18px;color:#b45309;">${money(ingCost)}</strong><div class="muted small">Spoilage / Waste: ${money(p.wastage)}</div></div>
        <div class="dgcChartCard" style="padding:14px;"><div class="v8StatLbl">Staff, Rent &amp; Daily Expenses</div><strong style="font-size:18px;">${money(p.expenses)}</strong><div class="muted small">Recorded in Expenses</div></div>
        <div class="dgcChartCard" style="padding:14px;border-color:var(--accent);"><div class="v8StatLbl">Estimated Profit (After GST &amp; Costs)</div><strong style="font-size:20px;color:${num(p.net_profit) >= 0 ? "#15803d" : "#dc2626"};">${money(p.net_profit)}</strong><div class="muted small">${num(p.sales) > 0 ? Math.round((num(p.net_profit) / num(p.sales)) * 100) + "% margin" : "No sales yet"}</div></div>
      </div>

      <div class="v8AnGrid2">
        <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-clock" style="color:#0284c7;"></i> Busiest Hours of the Day</h3><p>Hover the curve to see exact sales and order count by hour</p></div></div><div id="proHourChart"></div></div>
        <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-calendar-week" style="color:#16a34a;"></i> Busiest Days of the Week</h3><p>Green bar shows your highest-earning day in this period</p></div></div><div id="proWeekdayChart"></div></div>
      </div>

      <div class="v8AnGrid2">
        <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-layer-group" style="color:#9a6b2f;"></i> Where Orders Came From</h3><p>Share of Dine-In, Takeaway, Delivery &amp; Online Pickup</p></div></div><div id="proChanChart"></div></div>
        <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-wallet" style="color:#16a34a;"></i> How Guests Paid</h3><p>UPI, Cash, Card, Credit (Khata) &amp; Unpaid share</p></div></div><div id="proPayChart"></div></div>
      </div>

      <div class="v8AnGrid2">
        <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-scale-balanced" style="color:#d97706;"></i> Where Your Money Went</h3><p>From total sales down to estimated take-home profit</p></div></div><div id="proWaterChart"></div></div>
        <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-bullseye" style="color:#16a34a;"></i> Dish Popularity vs Profit Map</h3><p>Hover any dot: Top Stars make high profit &amp; high sales</p></div></div><div id="proQuadChart"></div></div>
      </div>

      <div class="v8AnGrid2">
        <div class="dgcChartCard">
          <div class="dgcChartHead"><div><h3><i class="fa-solid fa-star" style="color:#9a6b2f;"></i> Dish Sales &amp; Profit Table</h3><p>Sorted by highest revenue earned</p></div></div>
          <div style="max-height:260px;overflow-y:auto;"><table style="width:100%;font-size:12px;border-collapse:collapse;">
            <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:5px;">Dish</th><th>Sold</th><th>Sales</th><th>Est. Cost</th><th style="text-align:right;">Profit %</th></tr></thead>
            <tbody>${me.map((m) => {
              const rev = num(m.revenue), cogs = num(m.est_cogs);
              const pct = (m.margin_pct !== null && m.margin_pct !== undefined)
                ? Math.round(num(m.margin_pct))
                : (rev > 0 && cogs > 0 ? Math.round(((rev - cogs) / rev) * 100) : null);
              return `<tr style="border-bottom:1px solid var(--border);"><td style="padding:5px;"><strong>${esc(m.name)}</strong></td><td>${num(m.qty)}</td><td>${money(rev)}</td><td>${cogs > 0 ? money(cogs) : "-"}</td><td style="text-align:right;font-weight:700;color:${pct === null ? "var(--muted)" : pct >= 60 ? "#15803d" : pct >= 40 ? "#b45309" : "#dc2626"};">${pct === null ? "-" : pct + "%"}</td></tr>`;
            }).join("") || `<tr><td colspan="5" class="muted">No dish sales yet.</td></tr>`}</tbody>
          </table></div>
        </div>

        <div class="dgcChartCard">
          <div class="dgcChartHead"><div><h3><i class="fa-solid fa-shield-halved" style="color:#d97706;"></i> Voided Bills, Free Bills &amp; Discounts</h3><p>Track cancelled orders, free bills, counter discounts &amp; duplicate prints</p></div></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12.5px;margin-bottom:10px;">
            <div>Cancelled Bills: <b>${num(lk.cancelled_count)}</b> (${money(lk.cancelled_value)})</div>
            <div>Free (NC) Bills: <b>${num(lk.nc_count)}</b> (${money(lk.nc_value)})</div>
            <div>Counter Discounts: <b>${money(lk.manual_discount_total)}</b></div>
            <div>Extra Bill Copies: <b>${num(lk.duplicate_reprints)}</b></div>
          </div>
          <div style="max-height:210px;overflow-y:auto;font-size:12px;">
            ${(lk.recent_events || []).map((ev) => `<div style="padding:5px 0;border-bottom:1px solid var(--border);"><strong>${esc(ev.type)}</strong> &bull; ${esc(ev.order_no)} (${money(ev.amount)}) &bull; <span style="color:var(--muted);">${esc(ev.reason || ev.by)}</span></div>`).join("") || `<div class="muted">No cancelled or discounted bills in this period.</div>`}
          </div>
        </div>
      </div>

      <div class="v8AnGrid2">
        <div class="dgcChartCard">
          <div class="dgcChartHead"><div><h3><i class="fa-solid fa-tags" style="color:#16a34a;"></i> Discount Coupon Performance</h3><p>Orders &amp; sales brought in by promo codes</p></div></div>
          ${cpRoi.length ? `<table style="width:100%;font-size:12px;border-collapse:collapse;">
            <thead><tr style="border-bottom:1px solid var(--border);text-align:left;"><th style="padding:4px;">Code</th><th>Used</th><th>Discount Given</th><th style="text-align:right;">Total Sales</th></tr></thead>
            <tbody>${cpRoi.map((c) => `<tr style="border-bottom:1px solid var(--border);"><td style="padding:4px;"><strong>${esc(c.code)}</strong></td><td>${num(c.uses)}</td><td>-${money(c.discount_given)}</td><td style="text-align:right;">${money(c.gross_revenue)}</td></tr>`).join("")}</tbody>
          </table>` : `<div class="muted small">No discount coupons used in this date range.</div>`}
        </div>
        <div class="dgcChartCard">
          <div class="dgcChartHead"><div><h3><i class="fa-solid fa-snowflake" style="color:#64748b;"></i> Dishes Not Ordered Yet (${(rep.dead_items || []).length})</h3><p>Active menu items with 0 orders in this period</p></div></div>
          <div style="max-height:200px;overflow-y:auto;font-size:12px;">
            ${(rep.dead_items || []).map((d) => `<div style="padding:4px 0;border-bottom:1px solid var(--border);">${esc(d.name)} <span style="color:var(--muted);">(${esc(d.category)} &bull; ${money(d.price)})</span></div>`).join("") || `<div class="muted">Every active dish sold at least once!</div>`}
          </div>
        </div>
      </div>`;

    if (window.Charts) {
      Charts.area(document.getElementById("proHourChart"), hrList, { color: "#0284c7", valueLabel: "Sales", emptyText: "No hourly sales in this date range." });
      Charts.bars(document.getElementById("proWeekdayChart"), wkList, { color: "#7c3aed", peakColor: "#16a34a", valueLabel: "Sales", emptyText: "No daily sales in this date range." });
      Charts.donut(document.getElementById("proChanChart"), chSlices, { centerLabel: "Sales", emptyText: "No channel data yet." });
      Charts.donut(document.getElementById("proPayChart"), paySlices, { centerLabel: "Paid", emptyText: "No settled bills yet." });
      Charts.waterfall(document.getElementById("proWaterChart"), [
        { label: "Total Sales", value: num(p.sales), kind: "add", hint: "Customer bills collected (incl. GST)" },
        { label: "Output GST", value: num(p.gst), kind: "tax", hint: "Tax collected for government" },
        { label: "Ingredient Cost", value: ingCost, kind: "sub", hint: num(p.consumption_cogs) > 0 || num(p.cogs) > 0 ? "From linked dish recipes" : "From stock purchases" },
        { label: "Daily Expenses", value: num(p.expenses), kind: "sub", hint: "Salary, rent, utilities, etc." },
        { label: "Estimated Profit", value: num(p.net_profit), kind: "net", hint: "Sales minus GST, ingredients & expenses" }
      ]);
      Charts.quadrant(document.getElementById("proQuadChart"), me);
    }

    document.getElementById("proRunBtn")?.addEventListener("click", () => {
      const nf = document.getElementById("proFrom").value;
      const nt = document.getElementById("proTo").value;
      if (nf && nt && nf <= nt) {
        PRO_FROM = nf;
        PRO_TO = nt;
        renderProReportsPage();
      } else showToast("Choose a valid date range.", "error");
    });
    document.getElementById("proExportBtn")?.addEventListener("click", () => {
      if (typeof Sheets === "undefined" || typeof Sheets.downloadXlsx !== "function") { showToast("Excel helper unavailable.", "error"); return; }
      Sheets.downloadXlsx([
        { name: "PnL_Summary", rows: [["Metric", "Amount"], ["Gross Sales", num(p.sales)], ["Orders", num(p.orders)], ["AOV", num(p.avg_bill)], ["Output GST", num(p.gst)], ["Input GST ITC", num(p.input_gst)], ["COGS", num(p.cogs)], ["Purchases", num(p.purchases)], ["Wastage", num(p.wastage)], ["Expenses", num(p.expenses)], ["Est Net Profit", num(p.net_profit)]] },
        { name: "Channel_Mix", rows: [["Channel", "Orders", "Revenue"], ...chMix.map((c) => [c.channel, num(c.orders), num(c.revenue)])] },
        { name: "Payment_Mix", rows: [["Mode", "Orders", "Revenue"], ...payMix.map((m) => [m.mode, num(m.orders), num(m.revenue)])] },
        { name: "Menu_Engineering", rows: [["Dish", "Qty", "Revenue", "Est COGS"], ...me.map((m) => [m.name, num(m.qty), num(m.revenue), num(m.est_cogs)])] },
        { name: "Zero_Sale_Items", rows: [["Name", "Category", "Price"], ...(rep.dead_items || []).map((d) => [d.name, d.category, num(d.price)])] }
      ], `ProAnalytics_${R.slug}_${PRO_FROM}_to_${PRO_TO}.xlsx`);
      showToast("Pro Analytics exported!", "success");
    });
  }

  window.V8 = {
    openLoyaltyOtpDialog,
    openSettleDialog,
    openReservationsDialog,
    editOrderDialog,
    transferTableDialog,
    splitBillDialog,
    printV8GstBill,
    renderPosPage,
    syncPosTables: renderPosChannelStrip,
    renderKdsPage,
    syncKdsConnection,
    syncKdsAudioUi,
    exitKdsFullscreen: () => setKdsFullscreen(false),
    renderGstPage,
    renderCrmPage,
    renderInvPage,
    renderProReportsPage,
    renderChainPage,
    renderSupportPage: (...a) => renderSupportPage(...a),
    loadV8Meta,
    loadV8Extras,
    invalidatePosMenu: () => { POS_STATE.loaded = false; },
    isLoyaltyEnabled: () => hasPro() && !!V8_META.loyalty_enabled,
    hasPro,
    promptUpgrade: openUpgradeModal
  };

  // --- CRM & COUPONS PAGE ---
  let CRM_SEARCH = "";
  let CRM_PERIOD = "all";
  let CRM_LIST = [];
  let crmSeq = 0;
  let crmListSeq = 0;

  async function refreshCrmList() {
    const bodyEl = document.getElementById("v8CrmBody");
    const countEl = document.getElementById("v8CrmCount");
    if (!bodyEl) return;
    const seq = crmSeq;
    const lSeq = ++crmListSeq;
    const cRes = await rpc("v8_list_customers", { p_restaurant: R.id, p_search: CRM_SEARCH, p_period: CRM_PERIOD });
    if (seq !== crmSeq || lSeq !== crmListSeq) return;
    CRM_LIST = (cRes && cRes.customers) || [];
    if (countEl) countEl.textContent = String(CRM_LIST.length);
    const pVal = num(V8_META.loyalty_point_value, 1);
    const isPeriod = CRM_PERIOD === "week" || CRM_PERIOD === "month";
    bodyEl.innerHTML = CRM_LIST.map((c) => `
      <tr style="border-bottom:1px solid var(--border);">
        <td style="padding:7px 6px;"><strong>${esc(c.name)}</strong><div style="font-size:11px;color:var(--muted,#94a3b8);">${esc(c.phone)}</div></td>
        <td style="text-align:center;">${isPeriod ? `<strong>${c.period_visits}</strong> <span style="color:var(--muted,#94a3b8);font-size:11px;">/ ${c.visit_count}</span>` : c.visit_count}</td>
        <td style="text-align:right;">${isPeriod ? `<strong>${money(c.period_spent)}</strong><div style="font-size:11px;color:var(--muted,#94a3b8);">All: ${money(c.total_spent)}</div>` : money(c.total_spent)}</td>
        <td style="text-align:center;">⭐ ${c.loyalty_points}<div style="font-size:11px;color:var(--muted,#94a3b8);">${money(c.loyalty_points * pVal)}</div></td>
        <td style="text-align:right;white-space:nowrap;">
          <button class="secondaryButton" style="padding:4px 8px;font-size:11.5px;" data-crm-view="${esc(c.id)}">Details</button>
          ${V8_META.loyalty_enabled && c.loyalty_points > 0 ? `<button class="primaryButton" style="padding:4px 8px;font-size:11.5px;margin-left:4px;" data-crm-redeem="${esc(c.phone)}" data-crm-name="${esc(c.name)}">OTP</button>` : ""}
        </td>
      </tr>`).join("") || `<tr><td colspan="5" style="padding:14px;text-align:center;color:var(--muted,#94a3b8);">${CRM_SEARCH ? "No customers match that name or phone." : isPeriod ? "No visits recorded in this period yet." : "Customers appear automatically once they enter their phone."}</td></tr>`;
  }

  async function renderCrmPage() {
    const el = document.getElementById("v8crm");
    if (!el) return;
    const seq = ++crmSeq;
    await loadV8Meta();
    if (seq !== crmSeq) return;
    if (!hasPro()) {
      el.innerHTML = proGateCardHtml(
        "Customer CRM Directory, OTP Loyalty & Promo Coupons",
        "Build repeat dining automatically: track top spenders weekly & monthly, reward verified WhatsApp OTP loyalty points, and run % / flat promo coupon campaigns.",
        `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-top:14px;">
          <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Customer Directory</div><strong>Visit &amp; Spend Ranking</strong></div>
          <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">OTP Loyalty Points</div><strong style="color:#b45309;">Zero-Fraud Redemption</strong></div>
          <div style="${cardStyle()}margin:0;"><div class="v8StatLbl">Promo Coupons</div><strong style="color:#15803d;">% / Flat + Caps</strong></div>
        </div>`
      );
      return;
    }
    let cpRes;
    try {
      cpRes = await rpc("v8_manage_coupons", { p_restaurant: R.id, p_action: "list" });
    } catch (err) {
      if (seq !== crmSeq) return;
      showToast((err && err.message) || "Could not load CRM data.", "error");
      el.innerHTML = `<div style="${cardStyle()}"><p class="muted">${esc((err && err.message) || "Could not load CRM data.")}</p></div>`;
      return;
    }
    if (seq !== crmSeq) return;
    const coupons = (cpRes && cpRes.coupons) || [];
    const admin = typeof isAdmin !== "function" || isAdmin();
    el.innerHTML = `
      <div class="v8CrmGrid">
        <div style="${cardStyle()}">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <h3 style="margin:0;"><i class="fa-solid fa-users"></i> Customer CRM &amp; Loyalty (<span id="v8CrmCount">0</span>)</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap;" id="v8CrmPeriods">
              <button type="button" class="${CRM_PERIOD === "all" ? "primaryButton" : "secondaryButton"}" style="padding:5px 10px;font-size:12px;" data-crm-period="all">All Time</button>
              <button type="button" class="${CRM_PERIOD === "week" ? "primaryButton" : "secondaryButton"}" style="padding:5px 10px;font-size:12px;" data-crm-period="week">Top Last Week</button>
              <button type="button" class="${CRM_PERIOD === "month" ? "primaryButton" : "secondaryButton"}" style="padding:5px 10px;font-size:12px;" data-crm-period="month">Top Last Month</button>
            </div>
          </div>
          <div style="margin-bottom:10px;">
            <input class="field" id="v8CrmSearch" type="search" value="${esc(CRM_SEARCH)}" placeholder="Search customer by name or 10-digit mobile..." maxlength="60" style="margin:0;">
          </div>
          <div style="overflow-x:auto;"><table style="width:100%;font-size:12.5px;border-collapse:collapse;">
            <thead><tr style="border-bottom:1px solid var(--border);"><th style="text-align:left;padding:6px;">Customer</th><th>Visits</th><th style="text-align:right;">Spent</th><th>Points</th><th style="text-align:right;">Action</th></tr></thead>
            <tbody id="v8CrmBody"><tr><td colspan="5" style="padding:18px;text-align:center;"><div class="dgcInlineLoad"><span class="dgcMiniOrb"></span><span>Fetching guest directory...</span></div></td></tr></tbody>
          </table></div>
        </div>
        <div style="${cardStyle()}">
          <h3 style="margin:0 0 10px;"><i class="fa-solid fa-tags"></i> Promo Coupons</h3>
          ${admin ? `<form id="v8CpForm" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
            <input class="field" id="v8CpCode" required placeholder="Code (WELCOME10)" style="text-transform:uppercase;">
            <select class="field" id="v8CpType"><option value="percent">% Off</option><option value="flat">Flat ₹ Off</option></select>
            <input class="field" id="v8CpVal" type="number" min="1" required value="10" placeholder="Discount Value">
            <input class="field" id="v8CpMin" type="number" min="0" value="200" placeholder="Min Order ₹">
            <input class="field" id="v8CpMaxDisc" type="number" min="0" value="0" placeholder="Max Disc ₹ (0=no cap)" title="Max discount cap in ₹ (0 = unlimited)">
            <input class="field" id="v8CpMaxUses" type="number" min="0" value="0" placeholder="Max Uses (0=unlimited)" title="Total max redemptions (0 = unlimited)">
            <input class="field" id="v8CpValidTill" type="date" style="grid-column:1/-1;" title="Valid till date (optional)">
            ${(typeof S !== "undefined" && S.role === "chain_owner") || (V8_EXTRAS.outlets || []).length > 1 ? `<label style="grid-column:1/-1;font-size:12px;display:flex;align-items:center;gap:6px;"><input type="checkbox" id="v8CpBrandWide"> Brand-wide across all chain outlets</label>` : ""}
            <button type="submit" class="primaryButton" style="grid-column:1/-1;">+ Create Coupon</button>
          </form>` : `<p style="font-size:12px;color:var(--muted,#94a3b8);margin-top:0;">View active promo codes below (only Admin can create or pause coupons).</p>`}
          ${coupons.map((cp) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:12.5px;gap:8px;">
            <div>
              <strong>${esc(cp.code)}</strong> (${cp.discount_type==="flat"?"₹"+cp.discount_value:cp.discount_value+"%"} &middot; Min ₹${cp.min_order}${num(cp.max_discount)>0?" &middot; Cap ₹"+cp.max_discount:""})
              <div style="font-size:11px;color:var(--muted,#94a3b8);">Used ${cp.used_count}${num(cp.max_uses)>0?" / "+cp.max_uses:""}${cp.valid_till?" &middot; Till "+cp.valid_till:""}</div>
            </div>
            ${admin ? `<button class="secondaryButton" style="padding:4px 8px;font-size:11.5px;" data-cp-tog="${esc(cp.id)}">${cp.is_active?"Active":"Paused"}</button>` : `<span class="v8Pill">${cp.is_active?"Active":"Paused"}</span>`}
          </div>`).join("") || `<div style="color:var(--muted);font-size:12.5px;">No coupons yet.</div>`}
        </div>
      </div>`;

    await refreshCrmList().catch((err) => showToast((err && err.message) || "Could not load customers.", "error"));
    if (seq !== crmSeq) return;

    document.getElementById("v8CrmSearch")?.addEventListener("input", debounce((ev) => {
      CRM_SEARCH = ev.target.value;
      refreshCrmList().catch(() => {});
    }, 220));

    el.querySelectorAll("[data-crm-period]").forEach((btn) => btn.addEventListener("click", () => {
      CRM_PERIOD = btn.dataset.crmPeriod;
      renderCrmPage().catch((err) => showToast((err && err.message) || "Could not load customers.", "error"));
    }));

    const crmGrid = el.querySelector(".v8CrmGrid");
    if (crmGrid) crmGrid.addEventListener("click", async (ev) => {
      const vb = ev.target.closest("[data-crm-view]");
      if (vb) {
        const c = CRM_LIST.find((x) => x.id === vb.dataset.crmView);
        if (!c) return;
        const pVal = num(V8_META.loyalty_point_value, 1);
        const choice = await Dialog.open({
          title: c.name || "Customer Profile",
          body: `<div style="font-size:13.5px;line-height:1.7;">
            <div><strong>Mobile:</strong> ${esc(c.phone)}</div>
            <div><strong>Total Visits:</strong> ${num(c.visit_count, 0)}</div>
            <div><strong>Total Spent:</strong> ${money(c.total_spent)}</div>
            <div><strong>Loyalty Balance:</strong> ⭐ ${num(c.loyalty_points, 0)} pts (${money(num(c.loyalty_points, 0) * pVal)} value)</div>
            <div><strong>Last Visit:</strong> ${c.last_visit_at ? esc(fmtDateTime(c.last_visit_at)) : "Never"}</div>
          </div>`,
          buttons: (V8_META.loyalty_enabled && c.loyalty_points > 0)
            ? [{ id: "close", label: "Close" }, { id: "redeem", label: "Redeem Points via WhatsApp OTP", kind: "primaryButton" }]
            : [{ id: "close", label: "Close", kind: "primaryButton" }]
        });
        if (choice === "redeem") {
          await openLoyaltyOtpDialog({ phone: c.phone, customerName: c.name, onDone: () => refreshCrmList() });
        }
        return;
      }
      const rb = ev.target.closest("[data-crm-redeem]");
      if (rb) {
        await openLoyaltyOtpDialog({ phone: rb.dataset.crmRedeem, customerName: rb.dataset.crmName || "", onDone: () => refreshCrmList() });
      }
    });

    const cpForm = document.getElementById("v8CpForm");
    if (cpForm) cpForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const sb = cpForm.querySelector('button[type="submit"]');
      if (sb && sb.disabled) return;
      const code = String(document.getElementById("v8CpCode").value || "").trim().toUpperCase();
      const dtype = document.getElementById("v8CpType").value;
      const dval = num(document.getElementById("v8CpVal").value, 0);
      if (code.length < 3 || !/^[A-Z0-9_-]{3,24}$/.test(code)) { showToast("Coupon code must be 3-24 letters/numbers (e.g. WELCOME10).", "error"); return; }
      if (dval <= 0 || (dtype === "percent" && dval > 100)) { showToast(dtype === "percent" ? "Percent discount must be 1 to 100." : "Discount value must be greater than 0.", "error"); return; }
      if (sb) sb.disabled = true;
      try {
        const res = await rpc("v8_manage_coupons", {
          p_restaurant: R.id, p_action: "create",
          p_payload: {
            code,
            discount_type: dtype,
            discount_value: dval,
            min_order: num(document.getElementById("v8CpMin").value, 0),
            max_discount: num(document.getElementById("v8CpMaxDisc").value, 0),
            max_uses: num(document.getElementById("v8CpMaxUses").value, 0),
            valid_till: document.getElementById("v8CpValidTill").value || "",
            brand_wide: !!(document.getElementById("v8CpBrandWide")?.checked)
          }
        });
        if (!res || res.ok === false) { showToast((res && res.message) || "Could not create coupon.", "error"); return; }
        showToast((res && res.message) || "Coupon created!", "success");
        renderCrmPage();
      } catch (err) {
        showToast((err && err.message) || "Could not create coupon.", "error");
      } finally {
        if (sb && sb.isConnected) sb.disabled = false;
      }
    });
    el.querySelectorAll("[data-cp-tog]").forEach((b) => b.addEventListener("click", async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const res = await rpc("v8_manage_coupons", { p_restaurant: R.id, p_action: "toggle", p_payload: { id: b.dataset.cpTog } });
        if (res && res.ok === false) { showToast(res.message || "Could not toggle coupon.", "error"); return; }
        renderCrmPage();
      } catch (err) {
        showToast((err && err.message) || "Could not toggle coupon.", "error");
      } finally {
        if (b.isConnected) b.disabled = false;
      }
    }));
  }

  // --- MULTI-OUTLET CHAIN PAGE ---
  async function renderChainPage() {
    const el = document.getElementById("v8chain");
    if (!el) return;
    await loadV8Meta();
    let res;
    try {
      res = await rpc("v8_chain_overview", { p_restaurant: R.id });
    } catch (err) {
      showToast((err && err.message) || "Could not load chain overview.", "error");
      return;
    }
    if (res && res.pro_required) {
      el.innerHTML = proGateCardHtml("Multi-Outlet Brand Chain Overview", res.message || "Monitor branch-wise tables, revenue, GST, and push menus across outlets in Growth Pro / Chain.");
      return;
    }
    const outlets = (res && res.outlets) || [];
    el.innerHTML = `
      <div style="${cardStyle()}display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div><h3 style="margin:0;"><i class="fa-solid fa-store"></i> Multi-Outlet Brand Chain (${esc(res && res.org_id || "")})</h3></div>
        <button class="primaryButton" id="v8PushMenuBtn">1-Click Push Menu to All Branches${proPillHtml()}</button>
      </div>
      <div style="${cardStyle()}overflow-x:auto;">
        <table style="width:100%;font-size:13px;border-collapse:collapse;">
          <thead><tr style="border-bottom:1px solid var(--border);"><th style="text-align:left;padding:8px;">Branch</th><th>City</th><th>Active Tables</th><th>Today Orders</th><th>GST</th><th>Revenue</th><th>Switch</th></tr></thead>
          <tbody>${outlets.map((o) => `<tr style="border-bottom:1px solid var(--border);"><td style="padding:8px;"><strong>${esc(o.name)}</strong></td><td>${esc(o.city||"-")}</td><td style="text-align:center;">${o.active_tables}</td><td style="text-align:center;">${o.today_orders}</td><td style="text-align:right;">${money(o.today_gst)}</td><td style="text-align:right;"><strong>${money(o.today_revenue)}</strong></td><td style="text-align:center;"><a href="dashboard.html?restaurant=${encodeURIComponent(o.slug)}" class="secondaryButton" style="padding:4px 8px;font-size:12px;text-decoration:none;">Open</a></td></tr>`).join("")}</tbody>
        </table>
      </div>`;
    const pb = document.getElementById("v8PushMenuBtn");
    if (pb) pb.addEventListener("click", async () => {
      if (!hasPro()) {
        await openUpgradeModal("Multi-Outlet Menu Push", "Sync dishes, categories, GST slabs & recipes across every branch in 1 click inside Growth Pro / Chain.");
        return;
      }
      const choice = await Dialog.open({
        title: "Push menu to all branches",
        body: `<p class="dlgText">Overwrite branch-specific dish prices too, or keep each branch's existing prices?</p>`,
        buttons: [
          { id: "cancel", label: "Cancel" },
          { id: "keep", label: "Keep branch prices", kind: "secondaryButton" },
          { id: "overwrite", label: "Overwrite prices", kind: "primaryButton" }
        ]
      });
      if (!choice || choice === "cancel") return;
      pb.disabled = true;
      try {
        const r = await rpc("v8_chain_push_menu", { p_source_restaurant: R.id, p_overwrite_prices: choice === "overwrite" });
        showToast((r && r.message) || "Done", r && r.ok ? "success" : "error");
      } catch (err) {
        showToast((err && err.message) || "Failed to push menu.", "error");
      } finally {
        pb.disabled = false;
      }
    });
  }

  // --- SUPPORT TICKETS DESK (RESTAURANT ADMIN) ---
  const SUPPORT_TEMPLATES = [
    { key: "pos_print", label: "POS / KOT Print", cat: "pos", pri: "high", subject: "POS / Thermal KOT printer formatting or cut issue", msg: "Printer width: 58mm / 80mm\nBrowser & OS:\nWhat happened:" },
    { key: "menu_photo", label: "Menu / Photo Sync", cat: "menu", pri: "normal", subject: "Menu item photo or pricing update help", msg: "Item name(s):\nImage URL / source:\nDetails:" },
    { key: "gst_tax", label: "GST / Invoice / GSTR-1", cat: "gst", pri: "high", subject: "GST slab, GSTIN or GSTR-1 CA export query", msg: "Invoice / Order #:\nCurrent GST regime:\nQuery:" },
    { key: "qr_guest", label: "QR / Guest Ordering", cat: "qr", pri: "high", subject: "Guest unable to scan QR or place table order", msg: "Table # / Channel:\nDevice type:\nError seen:" },
    { key: "billing", label: "Plan / Billing", cat: "billing", pri: "normal", subject: "Subscription renewal, multi-outlet chain or plan upgrade", msg: "Current plan:\nRequested change / Payment ref:" },
    { key: "custom", label: "Custom Issue", cat: "general", pri: "normal", subject: "", msg: "" }
  ];

  async function renderSupportPage() {
    const el = document.getElementById("v8support");
    if (!el || (typeof isAdmin === "function" && !isAdmin())) return;
    const res = await rpc("v8_tickets", { p_action: "list", p_restaurant: R.id }).catch(() => ({ tickets: [] }));
    const tickets = (res && res.tickets) || [];

    el.innerHTML = `
      <div class="v8CrmGrid">
        <div style="${cardStyle()}">
          <h3 style="margin:0 0 6px;"><i class="fa-solid fa-life-ring"></i> Raise Support Ticket to DigiConvo HQ</h3>
          <p class="muted small" style="margin:0 0 10px;">Tap a quick pre-filled template below or describe your custom issue. Sales &amp; Support teams see this immediately.</p>
          <div class="v8ChipRow" style="margin-bottom:12px;">
            ${SUPPORT_TEMPLATES.map((t) => `<button type="button" class="secondaryButton" style="padding:5px 10px;font-size:12px;" data-tkt-tpl="${t.key}">${esc(t.label)}</button>`).join("")}
          </div>
          <form id="v8SupportForm" style="display:grid;gap:8px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div><label class="fieldLabel">Category</label><select class="field" id="tktCat" style="margin:0;">
                <option value="general">General</option><option value="pos">POS / KOT / Printer</option><option value="gst">GST / Billing / GSTR-1</option><option value="menu">Menu &amp; Photos</option><option value="qr">QR Ordering</option><option value="billing">Subscription / Plan</option><option value="onboarding">Onboarding / Training</option><option value="bug">Bug Report</option>
              </select></div>
              <div><label class="fieldLabel">Priority</label><select class="field" id="tktPri" style="margin:0;">
                <option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent (Service Impact)</option><option value="low">Low</option>
              </select></div>
            </div>
            <div><label class="fieldLabel">Subject *</label><input class="field" id="tktSub" maxlength="140" required placeholder="Short summary of your issue" style="margin:0;"></div>
            <div><label class="fieldLabel">Details *</label><textarea class="field" id="tktMsg" rows="4" maxlength="2000" required placeholder="Include table number, order #, or steps to reproduce..." style="margin:0;resize:vertical;"></textarea></div>
            <button type="submit" class="primaryButton"><i class="fa-solid fa-paper-plane"></i> Submit Support Ticket</button>
          </form>
        </div>

        <div style="${cardStyle()}">
          <h3 style="margin:0 0 10px;"><i class="fa-solid fa-ticket"></i> My Support Tickets (${tickets.length})</h3>
          <div style="max-height:460px;overflow-y:auto;">
            ${tickets.map((t) => {
              const stCls = t.status === "resolved" || t.status === "closed" ? "#15803d" : t.status === "in_progress" ? "#0369a1" : "#b45309";
              const stBg = t.status === "resolved" || t.status === "closed" ? "#dcfce7" : t.status === "in_progress" ? "#e0f2fe" : "#fef3c7";
              return `<div style="border-bottom:1px solid var(--border);padding:10px 0;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong>#${esc(String(t.id || "").slice(0, 8).toUpperCase())} &bull; ${esc(t.subject)}</strong>
                  <span class="roleBadge" style="background:${stBg};color:${stCls};border-color:transparent;">${esc(String(t.status || "open").replace("_", " ").toUpperCase())}</span>
                </div>
                <div class="muted small" style="margin:3px 0;">${esc(t.category)} &bull; Priority: ${esc(t.priority)} &bull; ${esc(fmtDateTime(t.created_at))}</div>
                <div style="font-size:12.5px;white-space:pre-line;margin-top:4px;">${esc(t.message)}</div>
                ${t.resolution_note ? `<div style="margin-top:6px;padding:7px 10px;border-radius:8px;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);font-size:12px;">
                  <strong>HQ Reply (${esc(displayLogin(t.resolved_by || t.assigned_to_name || "Support"))}):</strong> ${esc(t.resolution_note)}
                </div>` : ""}
              </div>`;
            }).join("") || `<div class="muted" style="font-size:13px;">No support tickets raised yet.</div>`}
          </div>
        </div>
      </div>`;

    el.querySelectorAll("[data-tkt-tpl]").forEach((b) => b.addEventListener("click", () => {
      const tpl = SUPPORT_TEMPLATES.find((x) => x.key === b.dataset.tktTpl);
      if (!tpl) return;
      document.getElementById("tktCat").value = tpl.cat;
      document.getElementById("tktPri").value = tpl.pri;
      document.getElementById("tktSub").value = tpl.subject;
      document.getElementById("tktMsg").value = tpl.msg;
      document.getElementById("tktSub").focus();
    }));

    document.getElementById("v8SupportForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const sb = e.target.querySelector('button[type="submit"]');
      if (sb && sb.disabled) return;
      if (sb) sb.disabled = true;
      try {
        const r = await rpc("v8_tickets", {
          p_action: "create",
          p_restaurant: R.id,
          p_payload: {
            category: document.getElementById("tktCat").value,
            priority: document.getElementById("tktPri").value,
            subject: document.getElementById("tktSub").value,
            message: document.getElementById("tktMsg").value
          }
        });
        showToast((r && r.message) || "Ticket created!", "success");
        loadV8Extras();
        renderSupportPage();
      } catch (err) {
        showToast((err && err.message) || "Could not submit ticket.", "error");
      } finally {
        if (sb) sb.disabled = false;
      }
    });
  }

  function wireV8Nav() {
    if (V8_INITIALIZED) return;
    V8_INITIALIZED = true;
    if (new URLSearchParams(location.search).get("kds") === "1" || (typeof isKitchenOnly === "function" && isKitchenOnly())) {
      if (typeof switchPage === "function" && typeof S !== "undefined" && S.started && S.page && S.page !== "v8kds") switchPage("v8kds");
    }
  }

  function tryBootV8() {
    const app = document.getElementById("app");
    if (app && !app.hidden && typeof R !== "undefined" && R && R.id) {
      wireV8Nav();
      loadV8Meta();
      loadV8Extras();
      setInterval(() => {
        if (!document.hidden && !app.hidden && (typeof S === "undefined" || (S.started && !S.expiring))) loadV8Extras();
      }, 45000);
      return true;
    }
    return false;
  }

  const bootTimer = setInterval(() => { if (tryBootV8()) clearInterval(bootTimer); }, 250);
  window.addEventListener("DOMContentLoaded", () => { if (tryBootV8()) clearInterval(bootTimer); });
})();
