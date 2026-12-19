"use strict";
/* =============================================================================
   admin.js - DigiConvo HQ Console (Owner, Sales & Support RBAC)
   * Every role gate is enforced in the database via RLS & SECURITY DEFINER RPCs.
   * Owner: full control, 16+ char DB master passkey, billing/renewals, HQ team, deletes.
   * Sales: restaurant trial onboarding (max 14d), contact/city/chain edits, QR links, tickets.
   * Support: read-only orders/staff/QR diagnostics, ticket triage & resolution, own activity audit.
   ============================================================================= */
const OWN = {
  list: [], query: "", status: "", city: "", current: "", expiring: false,
  role: "", actorEmail: "", actorId: "", tab: "list"
};

const isOwnerRole = () => OWN.role === "owner";
const isSalesRole = () => OWN.role === "sales";
const isSupportRole = () => OWN.role === "support";

const statusKey = (r) => (r.status === "suspended" ? "suspended" : (!r.active ? "expired" : "active"));
function statusBadge(r) {
  const k = statusKey(r);
  return `<span class="badge ${k === "active" ? "available" : "unavailable"}">${k === "active" ? "Active" : k === "suspended" ? "Suspended" : "Expired"}</span>`;
}
const slugify = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
const pageUrl = (page, params) => { const u = new URL(page, location.href); u.search = ""; Object.entries(params || {}).forEach(([k, v]) => u.searchParams.set(k, v)); return u.href; };
const dashboardLink = (slug) => pageUrl("dashboard.html", { restaurant: slug });
const assistDashboardLink = (slug) => pageUrl("dashboard.html", { restaurant: slug, assist: "1" });
const customerLink = (slug, table, token) => pageUrl("index.html", token ? { restaurant: slug, table, k: token } : { restaurant: slug, table });

async function run(fn, opts) {
  opts = opts || {};
  if (opts.loader) showLoader(opts.loader);
  try { await fn(); return true; }
  catch (e) {
    if (e.code === "42501" || e.code === "PGRST301") {
      try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {}
      if (!OWN.expiring) { OWN.expiring = true; showToast("Session ended. Please sign in again.", "error", 3000); setTimeout(() => LoginUI.signOut(), 1500); }
    } else showToast(e.message || "Something went wrong.", "error", 4500);
    return false;
  } finally { if (opts.loader) hideLoader(); }
}

/* ------------------------------------------------------------------ data & tabs ---- */
async function loadAll() {
  const data = await rpc("owner_list_restaurants");
  OWN.list = Array.isArray(data) ? data : [];
  const openTickets = OWN.list.reduce((s, r) => s + num(r.open_tickets), 0);
  const b = $("#hqTktBadge");
  if (b) { b.textContent = String(openTickets); b.hidden = openTickets <= 0; }
}

function switchHqTab(tab) {
  if (tab === "hqTeam" && !isOwnerRole()) tab = "list";
  OWN.tab = tab;
  $$("#hqTabs .hqTab").forEach((t) => t.classList.toggle("active", t.dataset.hqTab === tab));
  ["list", "detail", "hqTickets", "hqAudit", "hqTeam", "hqBroadcast"].forEach((id) => {
    const p = document.getElementById(id);
    if (p) p.classList.toggle("active", id === tab);
  });
  if (tab === "list") renderList();
  else if (window.V8_HQ && typeof window.V8_HQ.renderTab === "function") {
    Promise.resolve(window.V8_HQ.renderTab(tab)).catch((err) => showToast((err && err.message) || "Failed to load tab.", "error"));
  }
}

/* ---------------------------------------------------------------- list view ---- */
function renderListCardsOnly() {
  const wrap = $("#hqRestGridWrap");
  if (!wrap) return;
  const L = OWN.list;
  const term = OWN.query.trim().toLowerCase();
  const shown = L.filter((r) => (!term || [r.name, r.slug, r.city, r.state, r.org_id, r.plan_tier, r.contact_name, r.contact_email, r.contact_phone].join(" ").toLowerCase().includes(term)) && (!OWN.status || statusKey(r) === OWN.status) && (!OWN.city || (r.city || "Indore").trim() === OWN.city));
  wrap.innerHTML = `<div class="restGrid">${shown.map((r) => `<div class="restCard">
      <div class="restHead"><div><h3>${esc(r.name)}</h3><code>${esc(r.city || "Indore")} &middot; ${esc(r.slug)}${r.org_id ? " &middot; Chain: " + esc(r.org_id) : ""}</code></div><div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">${num(r.open_tickets) > 0 ? `<span class="badge tagBadge">${num(r.open_tickets)} ticket${num(r.open_tickets) > 1 ? "s" : ""}</span>` : ""}${statusBadge(r)}</div></div>
      <div class="restStats"><div><b>${esc(r.orders_today)}</b><span>today</span></div><div><b>${esc(r.orders_7d)}</b><span>total</span></div><div><b>${esc(r.tables)}</b><span>tables</span></div><div><b>${esc(r.menu_items)}</b><span>menu</span></div></div>
      <p class="muted small">Plan: <b>${esc(String(r.plan_tier || "starter").toUpperCase())}</b>${isOwnerRole() && num(r.monthly_price) > 0 ? ` (₹${num(r.monthly_price)}/mo)` : ""}${r.pro_trial_until ? (r.pro_trial_until >= todayIsoIst(0) ? ` &middot; <span style="color:#b45309;font-weight:700;">Pro Trial till ${esc(r.pro_trial_until)}</span>` : ` &middot; <span class="muted">Trial ended ${esc(r.pro_trial_until)}</span>`) : ""} &middot; Last order: ${r.last_order_at ? esc(timeAgo(r.last_order_at)) : "never"} &middot; Valid until: ${r.valid_until ? esc(valid_until_str(r)) : "no limit"}</p>
      ${!isSalesRole() ? `<p class="muted small">Logins: ${(r.team || []).length ? r.team.map((t) => esc(displayLogin(t.email))).join(", ") : "none yet"}</p>` : ""}
      <div class="restActions"><button class="primaryButton" type="button" data-action="manage" data-id="${esc(r.id)}">${isSupportRole() ? "Inspect" : "Manage"}</button>${isOwnerRole() ? `<button class="secondaryButton" type="button" data-action="open-dash" data-slug="${esc(r.slug)}"><i class="fa-solid fa-headset"></i> Assist</button>` : `<button class="secondaryButton" type="button" data-action="print-qr" data-id="${esc(r.id)}"><i class="fa-solid fa-qrcode"></i> QR</button>`}</div></div>`).join("") || '<p class="muted">No restaurants match your filters.</p>'}</div>`;
}
function valid_until_str(r) { return r && r.valid_until ? r.valid_until : ""; }
function renderList() {
  const L = OWN.list;
  const stat = (icon, v, label, tone) => `<div class="statCard ${tone ? "tone-" + tone : ""}"><i class="fa-solid ${icon}"></i><div><h3>${esc(v)}</h3><p>${esc(label)}</p></div></div>`;
  const active = L.filter((r) => statusKey(r) === "active").length;
  const openTkts = L.reduce((s, r) => s + num(r.open_tickets), 0);
  const cities = Array.from(new Set(L.map((r) => (r.city || "Indore").trim()).filter(Boolean))).sort();
  if (OWN.city && !cities.includes(OWN.city)) OWN.city = "";

  const starterCnt = L.filter((r) => (r.plan_tier || "starter") === "starter").length;
  const growthCnt = L.filter((r) => r.plan_tier === "growth").length;
  const chainCnt = L.filter((r) => r.plan_tier === "chain").length;
  const cityCounts = {};
  L.forEach((r) => {
    const c = (r.city || "Indore").trim() || "Indore";
    if (!cityCounts[c]) cityCounts[c] = { count: 0, orders: 0 };
    cityCounts[c].count++;
    cityCounts[c].orders += num(r.orders_today);
  });
  const topCities = Object.entries(cityCounts).sort((a, b) => b[1].count - a[1].count || b[1].orders - a[1].orders).slice(0, 7);

  $("#list").innerHTML = `<div class="sectionHeader"><h2>Restaurants</h2><div class="headerTools">
      <input data-input="search" placeholder="Search name, city, slug, chain, contact" value="${esc(OWN.query)}" maxlength="60">
      <select data-change="city"><option value="">All cities (${cities.length})</option>${cities.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
      <select data-change="status"><option value="">All status</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="expired">Expired</option></select>
      ${(isOwnerRole() || isSalesRole()) ? `<button class="primaryButton" type="button" data-action="add"><i class="fa-solid fa-plus"></i> ${isSalesRole() ? "Onboard Trial" : "Add restaurant"}</button>` : ""}</div></div>
    <div class="statsGrid">${stat("fa-store", `${active} / ${L.length}`, "Active restaurants", "green")}${stat("fa-location-dot", cities.length, "Active cities", "sky")}${stat("fa-receipt", L.reduce((s, r) => s + num(r.orders_today), 0), "Orders today (all)", "amber")}${stat("fa-life-ring", openTkts, "Open support tickets", openTkts > 0 ? "rose" : "violet")}</div>
    <div class="v8AnGrid2">
      <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-layer-group" style="color:#6d28d9"></i> Outlets by Plan</h3><p>Breakdown of Starter, Growth Pro &amp; Chain subscriptions</p></div></div><div id="hqPlanChart"></div></div>
      <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-city" style="color:#0284c7"></i> Top Cities by Outlets</h3><p>Hover each city bar to see live restaurant &amp; today order counts</p></div></div><div id="hqCityChart"></div></div>
    </div>
    <div id="hqRestGridWrap"></div>`;
  renderListCardsOnly();
  if (window.Charts) {
    Charts.donut(document.getElementById("hqPlanChart"), [
      { label: "Starter", value: starterCnt, color: "#0284c7", sub: starterCnt + " outlets" },
      { label: "Growth Pro", value: growthCnt, color: "#9a6b2f", sub: growthCnt + " outlets" },
      { label: "Chain", value: chainCnt, color: "#7c3aed", sub: chainCnt + " outlets" }
    ], { title: "Outlets by Plan", centerLabel: "Outlets", emptyText: "No restaurants onboarded yet." });
    Charts.bars(document.getElementById("hqCityChart"), topCities.map(([c, info]) => ({
      label: c.length > 9 ? c.slice(0, 8) + "…" : c,
      tipTitle: c,
      value: info.count,
      orders: info.orders
    })), {
      title: "Top Cities",
      isCount: true,
      valueLabel: "Restaurants",
      color: "#0284c7",
      peakColor: "#16a34a",
      peakHint: "Largest City",
      emptyText: "No city data yet."
    });
  }
  $("#pageTitle").textContent = "Restaurants";
  $("#list").classList.add("active"); $("#detail").classList.remove("active");
  OWN.current = "";
  const sel = $('select[data-change="status"]'); if (sel) sel.value = OWN.status;
  const csel = $('select[data-change="city"]'); if (csel) csel.value = OWN.city;
}

/* ------------------------------------------------------------- onboarding ---- */
const TZ_LIST = ["Asia/Kolkata", "Asia/Kathmandu", "Asia/Dhaka", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "Australia/Sydney", "UTC"];
function todayIsoIst(addDaysCount) {
  const d = new Date(Date.now() + (5.5 * 3600 * 1000) + (addDaysCount || 0) * 86400000);
  return d.toISOString().slice(0, 10);
}
async function addRestaurant() {
  if (!isOwnerRole() && !isSalesRole()) return;
  const maxSalesDate = todayIsoIst(14);
  let created = null;
  await Dialog.open({
    title: isSalesRole() ? "Onboard Trial Restaurant (up to 14 days)" : "Add restaurant", wide: true,
    body: `<div class="formGrid">
      <div><label for="aName">Restaurant name *</label><input id="aName" maxlength="80" autocomplete="off"></div>
      <div><label for="aSlug">Web address (e.g. ind-velvetlounge) *</label><input id="aSlug" maxlength="40" autocomplete="off"></div>
      <div><label for="aCity">City *</label><input id="aCity" maxlength="60" value="Indore" autocomplete="off"></div>
      <div><label for="aState">State</label><input id="aState" maxlength="60" value="Madhya Pradesh" autocomplete="off"></div>
      <div><label for="aTables">Number of tables</label><input id="aTables" type="number" min="1" max="200" value="10"></div>
      <div><label for="aGst">GST %</label><input id="aGst" type="number" min="0" max="100" step="0.01" value="5"></div>
      <div><label for="aTz">Timezone</label><input id="aTz" list="tzl" value="Asia/Kolkata"><datalist id="tzl">${TZ_LIST.map((t) => `<option value="${t}">`).join("")}</datalist></div>
      <div><label for="aValid">${isSalesRole() ? "Trial valid until (max +14d)" : "Valid until (optional)"}</label><input id="aValid" type="date" ${isSalesRole() ? `value="${maxSalesDate}" max="${maxSalesDate}" min="${todayIsoIst(0)}"` : ""}></div>
      <div><label for="aCName">Owner / contact name</label><input id="aCName" maxlength="80"></div>
      <div><label for="aCPhone">Contact phone</label><input id="aCPhone" maxlength="20"></div>
      <div class="fullWidth"><label for="aAddress">Address</label><input id="aAddress" maxlength="300"></div>
      ${isOwnerRole() ? `<div class="fullWidth"><label for="aNotes">Notes (Owner private)</label><input id="aNotes" maxlength="500"></div>` : ""}
      ${isOwnerRole() ? `<div><label for="aEmail">Manager username or email (optional)</label><input id="aEmail" type="text" autocomplete="off" placeholder="e.g. velvet_owner"></div>
      <div><label for="aPw">Manager password (min 12)</label><input id="aPw" autocomplete="off"></div>` : `<div class="fullWidth muted small">Note: Sales creates the restaurant trial &amp; contact record. Super Admin / Owner issues manager logins and paid renewals.</div>`}
      </div><p class="dlgText small">Preview address: <b id="aPreview"></b></p>`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "create", label: "Create restaurant", kind: "primaryButton" }],
    onOpen() {
      let touched = false;
      const upd = () => { $("#aPreview").textContent = dashboardLink($("#aSlug").value || "your-restaurant"); };
      if ($("#aPw")) $("#aPw").value = generatePassword(14);
      const autoSlug = () => { if (!touched) { const cp = slugify($("#aCity").value).slice(0, 3); const np = slugify($("#aName").value); $("#aSlug").value = cp && np ? slugify(cp + "-" + np) : np; } upd(); };
      $("#aName").addEventListener("input", autoSlug); $("#aCity").addEventListener("input", autoSlug);
      $("#aSlug").addEventListener("input", () => { touched = true; upd(); });
      upd();
    },
    async onClick(btn) {
      if (btn !== "create") return;
      const v = (id) => { const el = $(id); return el ? el.value.trim() : ""; };
      const rawLogin = v("#aEmail").toLowerCase(), email = rawLogin ? loginToEmail(rawLogin) : "", pw = $("#aPw") ? $("#aPw").value : "";
      const tablesN = Number(v("#aTables")), gstN = Number(v("#aGst"));
      const tzVal = v("#aTz") || "Asia/Kolkata", validVal = v("#aValid");
      if (!v("#aName")) return { error: "Restaurant name is required." };
      if (!v("#aCity")) return { error: "City is required." };
      if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(v("#aSlug"))) return { error: "Web address: 3-40 characters, lowercase letters, numbers and hyphens." };
      if (!Number.isInteger(tablesN) || tablesN < 1 || tablesN > 200) return { error: "Number of tables must be an integer between 1 and 200." };
      if (!Number.isFinite(gstN) || gstN < 0 || gstN > 100) return { error: "GST % must be between 0 and 100." };
      try { new Intl.DateTimeFormat("en-US", { timeZone: tzVal }); } catch (_) { return { error: "Enter a valid IANA timezone (e.g. Asia/Kolkata)." }; }
      if (isSalesRole() && validVal && (validVal < todayIsoIst(0) || validVal > maxSalesDate)) {
        return { error: `Sales trial date must be between today and ${maxSalesDate}.` };
      }
      if (isOwnerRole() && rawLogin && (rawLogin.includes("@") ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) : !/^[a-z0-9._-]{3,40}$/.test(rawLogin))) {
        return { error: rawLogin.includes("@") ? "Enter a valid manager email address." : "Username must be 3-40 lowercase letters, numbers, dot, underscore or hyphen." };
      }
      if (isOwnerRole() && email && (pw.length < 12 || pw.length > 72 || !/[a-zA-Z]/.test(pw) || !/\d/.test(pw))) return { error: "Password: 12-72 characters with letters and numbers." };
      let rest;
      try {
        rest = await rpc("owner_create_restaurant", { p_data: {
          name: v("#aName"), slug: v("#aSlug"), city: v("#aCity"), state: v("#aState") || "Madhya Pradesh",
          tables: tablesN, gst: gstN, timezone: tzVal, valid_until: validVal,
          contact_name: v("#aCName"), contact_phone: v("#aCPhone"), address: v("#aAddress"),
          notes: v("#aNotes"), contact_email: rawLogin.includes("@") ? email : ""
        }});
      } catch (e) { return { error: e.message }; }
      let loginError = "";
      if (isOwnerRole() && email) {
        try { await callManageUser({ action: "create_user", restaurant_id: rest.id, email, password: pw, role: "admin" }); }
        catch (e) { loginError = e.message; }
      }
      created = { rest, email, password: pw, loginError };
    }
  });
  if (!created) return;
  await run(loadAll);
  renderList();
  await showOnboarded(created);
}
async function showOnboarded(c) {
  const slug = c.rest.slug;
  const msg = c.email && !c.loginError
    ? `Welcome to DigiConvo QR Ordering!\nRestaurant: ${c.rest.name}\nDashboard: ${dashboardLink(slug)}\nUsername / Email: ${displayLogin(c.email)}\nPassword: ${c.password}\n\nPlease sign in, add your menu, then print the QR codes for your tables.`
    : `Restaurant: ${c.rest.name}\nDashboard: ${dashboardLink(slug)}`;
  await Dialog.open({
    title: c.rest.name + " is ready", wide: true,
    body: `${c.loginError ? `<p class="formMsg">The restaurant was created, but the manager login was not: ${esc(c.loginError)} You can add the login from the restaurant's page.</p>` : ""}
      <p class="dlgText">Share this with the restaurant:</p><textarea class="dlgInput credBox" readonly>${esc(msg)}</textarea>`,
    buttons: [{ id: "copy", label: "Copy message", kind: "primaryButton" }, { id: "qr", label: "Print QR codes" }, { id: "close", label: "Done" }],
    async onClick(id) {
      if (id === "copy") { showToast((await copyText(msg)) ? "Copied" : "Could not copy", "info"); return { error: "" }; }
      if (id === "qr") { await printQr(c.rest.id); return { error: "" }; }
    }
  });
}

/* -------------------------------------------------------------- detail view ---- */
function renderDetail(id) {
  const r = OWN.list.find((x) => x.id === id);
  if (!r) { switchHqTab("list"); return; }
  OWN.current = id;
  OWN.tab = "detail";
  $("#pageTitle").textContent = r.name;
  $$("#hqTabs .hqTab").forEach((t) => t.classList.toggle("active", t.dataset.hqTab === "list"));
  ["list", "hqTickets", "hqAudit", "hqTeam", "hqBroadcast"].forEach((pid) => {
    const el = document.getElementById(pid); if (el) el.classList.remove("active");
  });
  $("#detail").classList.add("active");
  const roAttr = isSupportRole() ? "readonly disabled" : "";
  const f = (idn, label, val, attrs) => `<label for="${idn}">${label}</label><input id="${idn}" value="${esc(val)}" ${attrs || ""} ${roAttr}>`;

  $("#detail").innerHTML = `<div class="sectionHeader"><button class="secondaryButton" type="button" data-action="back">&larr; All restaurants</button><h2>${esc(r.name)} ${statusBadge(r)}</h2></div>
    <div class="settingsGrid">
      <div class="settingCard"><h3>Account &amp; Profile</h3>
        ${f("dName", "Restaurant name", r.name, 'maxlength="80"')}
        ${f("dCity", "City", r.city || "Indore", 'maxlength="60"')}
        ${f("dState", "State", r.state || "Madhya Pradesh", 'maxlength="60"')}
        ${isOwnerRole() ? `<label for="dStatus">Status</label><select id="dStatus"><option value="active">Active</option><option value="suspended">Suspended (guests and staff locked out)</option></select>
          ${f("dValid", "Valid until (empty = no limit)", r.valid_until || "", 'type="date"')}` : `<p class="muted small">Status: <b>${esc(r.status)}</b> &bull; Valid until: <b>${esc(r.valid_until || "Unlimited")}</b> (Owner manages activation &amp; validity)</p>`}
        ${f("dCName", "Contact name", r.contact_name, 'maxlength="80"')}
        ${f("dCPhone", "Contact phone", r.contact_phone, 'maxlength="20"')}
        ${f("dCEmail", "Contact email", r.contact_email, 'maxlength="120"')}
        ${isOwnerRole() ? `<label for="dNotes">Notes (Owner private)</label><textarea id="dNotes" maxlength="500"></textarea>` : ""}
        ${(isOwnerRole() || isSalesRole()) ? `<div class="btnStack"><button class="primaryButton" type="button" data-action="save-rest">Save Account Changes</button></div>` : ""}
      </div>

      ${isOwnerRole() ? `<div class="settingCard"><h3>Chain, Plan &amp; SaaS Renewal</h3>
        <label for="dOrg">Chain / Brand ID (<code>org_id</code>)</label><input id="dOrg" maxlength="60" value="${esc(r.org_id || "")}" placeholder="e.g. velvet-group">
        <label for="dPlan">Subscription Plan Tier</label>
        <select id="dPlan">
          <option value="starter" ${r.plan_tier === "starter" ? "selected" : ""}>Starter (&#8377;599/mo &mdash; POS, QR, KDS &amp; Basic GST)</option>
          <option value="growth" ${r.plan_tier === "growth" ? "selected" : ""}>Growth Pro (&#8377;899/mo &mdash; Full OS, Shift, BOM, Loyalty &amp; GSTR-1)</option>
          <option value="chain" ${r.plan_tier === "chain" ? "selected" : ""}>Multi-Outlet Chain (Full Pro + Multi-Branch)</option>
        </select>
        <label for="dPrice">Monthly Price (&#8377;)</label><input id="dPrice" type="number" min="0" step="1" value="${num(r.monthly_price, r.plan_tier === "growth" ? 899 : r.plan_tier === "chain" ? 1499 : 599)}">
        <label for="dTrial">Pro Trial Until (optional &mdash; unlocks &#8377;899 Pro features on Starter)</label>
        <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">
          <input id="dTrial" type="date" value="${esc(r.pro_trial_until || "")}" style="margin:0;flex:1;">
          <button class="secondaryButton small" type="button" id="dTrial7Btn">+7d Trial</button>
          <button class="secondaryButton small" type="button" id="dTrialClrBtn">Clear</button>
        </div>
        <div class="btnStack">
          <button class="primaryButton" type="button" data-action="save-meta">Save Chain / Plan</button>
          <button class="secondaryButton" type="button" data-action="renew-rest" data-id="${esc(r.id)}"><i class="fa-solid fa-crown"></i> Record Renewal (+Days &amp; Invoice)</button>
        </div>
      </div>` : isSalesRole() ? `<div class="settingCard"><h3>Subscription Plan</h3>
        <p class="muted small">Chain ID: <b>${esc(r.org_id || "None")}</b> &bull; Plan Tier: <b>${esc(String(r.plan_tier || "starter").toUpperCase())}</b>${r.pro_trial_until ? ` &bull; Pro Trial till <b>${esc(r.pro_trial_until)}</b>` : ""}</p>
        <p class="muted small">Plan pricing, renewals, and chain assignment are managed by Super Admin / Owner.</p>
      </div>` : ""}

      ${!isSalesRole() ? `<div class="settingCard"><h3>Restaurant Logins</h3>
        <table class="dataTable">${(r.team || []).map((t) => `<tr><td>${esc(displayLogin(t.email))}<div class="muted small">${esc(t.role)} &middot; ${t.last_sign_in_at ? "last sign-in " + esc(fmtDateTime(t.last_sign_in_at)) : "never signed in"}</div></td>
          <td class="r">${isOwnerRole() ? `<button class="secondaryButton small" type="button" data-action="reset-pw" data-email="${esc(t.email)}">Reset pw</button> <button class="deleteBtn small" type="button" data-action="remove-login" data-id="${esc(t.user_id)}" data-email="${esc(t.email)}">Remove</button>` : `<span class="muted small">Read-only</span>`}</td></tr>`).join("") || '<tr><td class="muted">No logins yet.</td></tr>'}</table>
        ${isOwnerRole() ? `<div class="btnStack"><button class="primaryButton" type="button" data-action="add-login"><i class="fa-solid fa-user-plus"></i> Add login</button></div>` : ""}</div>` : ""}

      <div class="settingCard"><h3>Links &amp; QR codes</h3><label>Staff dashboard link</label>
        <div class="linkRow"><input readonly value="${esc(dashboardLink(r.slug))}"><button class="secondaryButton" type="button" data-action="copy-link" data-link="${esc(dashboardLink(r.slug))}">Copy</button></div>
        <p class="dlgText small">${esc(r.tables)} tables &middot; ${esc(r.menu_items)} menu items &middot; ${esc(r.orders_today)} orders today.</p>
        <div class="btnStack"><button class="primaryButton" type="button" data-action="print-qr" data-id="${esc(r.id)}"><i class="fa-solid fa-qrcode"></i> Print QR codes</button><button class="secondaryButton" type="button" data-action="links-csv" data-id="${esc(r.id)}">Download links (CSV)</button></div></div>

      ${!isSalesRole() ? `<div class="settingCard"><h3>Live &amp; Recent Orders (Support)</h3>
        <div class="btnStack mb20">
          ${isOwnerRole() ? `<button class="primaryButton" type="button" data-action="open-dash" data-slug="${esc(r.slug)}"><i class="fa-solid fa-headset"></i> Open Live Dashboard (Assist)</button>` : ""}
          <button class="secondaryButton" type="button" data-action="load-orders" data-id="${esc(r.id)}">Refresh Orders</button>
        </div>
        <div id="ownerOrdersBox"><p class="muted">Loading recent orders...</p></div></div>` : ""}

      ${isOwnerRole() ? `<div class="settingCard dangerZone"><h3>Danger zone</h3><p class="dlgText">Deleting a restaurant permanently removes its menu, tables, orders and settings.</p>
        <div class="btnStack"><button class="dangerButton" type="button" data-action="delete-rest" data-id="${esc(r.id)}">Delete restaurant</button></div></div>` : ""}
    </div>`;
  if ($("#dStatus")) $("#dStatus").value = r.status;
  if ($("#dNotes")) $("#dNotes").value = r.notes || "";
  if ($("#dPlan") && $("#dPrice")) {
    $("#dPlan").addEventListener("change", () => {
      const defaults = { starter: 599, growth: 899, chain: 1499 };
      const raw = $("#dPrice").value.trim();
      const cur = num(raw, -1);
      if (raw === "" || [499, 599, 899, 1499].includes(cur)) {
        $("#dPrice").value = String(defaults[$("#dPlan").value] || 599);
      }
    });
  }
  if ($("#dTrial7Btn") && $("#dTrial")) {
    $("#dTrial7Btn").addEventListener("click", () => {
      $("#dTrial").value = todayIsoIst(7);
    });
  }
  if ($("#dTrialClrBtn") && $("#dTrial")) {
    $("#dTrialClrBtn").addEventListener("click", () => { $("#dTrial").value = ""; });
  }
  if (!isSalesRole()) loadRestaurantOrders(r.id);
}

async function loadRestaurantOrders(restaurantId) {
  const box = $("#ownerOrdersBox");
  if (!box) return;
  try {
    const rows = await rpc("owner_restaurant_orders", { p_restaurant: restaurantId, p_limit: 25 });
    if (!rows || !rows.length) { box.innerHTML = '<p class="muted">No orders yet.</p>'; return; }
    box.innerHTML = `<table class="dataTable"><thead><tr><th>Order</th><th>Channel</th><th>Guest</th><th class="r">Total</th><th>Status</th></tr></thead><tbody>` +
      rows.map((o) => `<tr><td>${esc(o.order_no)}<div class="muted small">${esc(fmtDateTime(o.created_at))}</div></td><td>${esc(o.order_type === "dine_in" ? "T" + o.table_number : String(o.order_type || "takeaway").toUpperCase())}</td><td>${esc(o.customer_name)}</td><td class="r">${esc(money(o.total))}</td><td><span class="statusBadge status${esc(o.status)}">${esc(o.status)}</span></td></tr>`).join("") +
      `</tbody></table>`;
  } catch (e) {
    box.innerHTML = `<p class="errText">${esc(e.message || "Could not load orders.")}</p>`;
  }
}

async function saveRestaurant() {
  const id = OWN.current, v = (s) => { const el = $(s); return el ? el.value.trim() : ""; };
  if (!v("#dName")) return showToast("Restaurant name is required.", "error");
  const keepMeta = {
    org: $("#dOrg") ? $("#dOrg").value : null,
    plan: $("#dPlan") ? $("#dPlan").value : null,
    price: $("#dPrice") ? $("#dPrice").value : null,
    trial: $("#dTrial") ? $("#dTrial").value : null
  };
  const patch = {
    name: v("#dName"), city: v("#dCity") || "Indore", state: v("#dState") || "Madhya Pradesh",
    contact_name: v("#dCName"), contact_phone: v("#dCPhone"), contact_email: v("#dCEmail")
  };
  if (isOwnerRole()) {
    patch.status = $("#dStatus").value;
    patch.valid_until = v("#dValid");
    patch.notes = v("#dNotes");
  }
  const ok = await run(async () => {
    await rpc("owner_update_restaurant", { p_id: id, p_patch: patch });
    await loadAll();
  }, { loader: "Saving..." });
  if (ok) {
    showToast("Saved", "success");
    renderDetail(id);
    if (keepMeta.org !== null && $("#dOrg")) $("#dOrg").value = keepMeta.org;
    if (keepMeta.plan !== null && $("#dPlan")) $("#dPlan").value = keepMeta.plan;
    if (keepMeta.price !== null && $("#dPrice")) $("#dPrice").value = keepMeta.price;
    if (keepMeta.trial !== null && $("#dTrial")) $("#dTrial").value = keepMeta.trial;
  }
}

async function saveMetaChanges() {
  if (!isOwnerRole()) return;
  const r = OWN.list.find((x) => x.id === OWN.current);
  if (!r) return;
  const keepProf = {};
  ["#dName", "#dCity", "#dState", "#dStatus", "#dValid", "#dCName", "#dCPhone", "#dCEmail", "#dNotes"].forEach((sel) => {
    const el = $(sel);
    if (el) keepProf[sel] = el.value;
  });
  const city = ($("#dCity") ? $("#dCity").value.trim() : r.city) || r.city;
  const org = $("#dOrg") ? $("#dOrg").value.trim() : (r.org_id || "");
  const plan = $("#dPlan") ? $("#dPlan").value : (r.plan_tier || "starter");
  const defPrice = plan === "growth" ? 899 : plan === "chain" ? 1499 : 599;
  const priceRaw = $("#dPrice") ? $("#dPrice").value.trim() : "";
  const price = $("#dPrice") ? (priceRaw === "" ? defPrice : Math.max(0, num(priceRaw, defPrice))) : num(r.monthly_price, defPrice);
  const trial = $("#dTrial") ? ($("#dTrial").value || null) : (r.pro_trial_until || null);
  const ok = await run(async () => {
    const res = await rpc("v8_owner_set_meta", { p_restaurant: r.id, p_city: city, p_org_id: org, p_plan_tier: plan, p_monthly_price: price, p_pro_trial_until: trial });
    if (!res || res.ok === false) throw new AppError((res && res.message) || "Could not update plan metadata.", "");
    showToast(res.message || "Updated!", "success");
    await loadAll();
  }, { loader: "Updating chain/plan..." });
  if (ok) {
    renderDetail(r.id);
    Object.entries(keepProf).forEach(([sel, val]) => {
      const el = $(sel);
      if (el) el.value = val;
    });
  }
}

async function renewRestaurantDialog(id) {
  if (!isOwnerRole()) return;
  const r = OWN.list.find((x) => x.id === id);
  if (!r) return;
  let days = 30, amt = num(r.monthly_price, r.plan_tier === "growth" ? 899 : r.plan_tier === "chain" ? 1499 : 599), gw = "upi", ref = "", notes = "";
  const choice = await Dialog.open({
    title: `Record Renewal — ${r.name}`,
    body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div><label class="dlgLabel">Days to Add *</label><input id="rnDays" class="dlgInput" type="number" min="1" max="1095" value="30"></div>
      <div><label class="dlgLabel">Amount Collected (₹) *</label><input id="rnAmt" class="dlgInput" type="number" min="0" step="1" value="${amt}"></div>
      <div><label class="dlgLabel">Payment Mode</label><select id="rnGw" class="dlgInput"><option value="upi">UPI</option><option value="bank">Bank Transfer</option><option value="cash">Cash</option><option value="razorpay">Razorpay</option></select></div>
      <div><label class="dlgLabel">Txn / Reference ID</label><input id="rnRef" class="dlgInput" maxlength="100" placeholder="UTR / Ref #"></div>
    </div><label class="dlgLabel" style="margin-top:8px;display:block;">Notes</label><input id="rnNotes" class="dlgInput" maxlength="150" value="Renewal via HQ Console">`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Renew & Issue Invoice", kind: "primaryButton" }],
    onClick(bid) {
      if (bid !== "save") return;
      const d = Number($("#rnDays").value);
      const a = Number($("#rnAmt").value);
      if (!Number.isInteger(d) || d < 1 || d > 1095) return { error: "Days to add must be between 1 and 1095." };
      if (!Number.isFinite(a) || a < 0) return { error: "Amount must be 0 or more." };
      days = d;
      amt = Math.round(a * 100) / 100;
      gw = $("#rnGw").value;
      ref = $("#rnRef").value.trim();
      notes = $("#rnNotes").value.trim();
    }
  });
  if (choice !== "save") return;
  const ok = await run(async () => {
    const res = await rpc("v8_owner_record_renewal", { p_restaurant: r.id, p_days: days, p_amount: amt, p_gateway: gw, p_ref: ref, p_notes: notes });
    if (!res || res.ok === false) throw new AppError((res && res.message) || "Renewal failed.", "");
    showToast(res.message || "Renewed!", "success");
    await loadAll();
  }, { loader: "Renewing subscription..." });
  if (ok) renderDetail(r.id);
}

async function loginDialog(title, restaurantId, fixedEmail, action, withRole) {
  if (!isOwnerRole()) return null;
  const pw = generatePassword(14); let done = null;
  await Dialog.open({
    title, wide: true,
    body: `<div class="formGrid"><div><label for="lEmail">Username or Email</label><input id="lEmail" type="text" autocomplete="off" placeholder="e.g. velvet_owner"${fixedEmail ? " readonly" : ""}></div>
      ${withRole ? '<div><label for="lRole">Role</label><select id="lRole"><option value="admin">Admin (manager)</option><option value="chain_owner">Chain Owner (Multi-Outlet)</option><option value="captain">Captain (Billing &amp; POS)</option><option value="kitchen">Kitchen (KDS)</option><option value="staff">Staff</option></select></div>' : ""}
      <div class="fullWidth"><label for="lPw">Password (12-72 characters)</label><input id="lPw" autocomplete="off"></div></div>`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "go", label: "Save", kind: "primaryButton" }],
    onOpen() { $("#lEmail").value = displayLogin(fixedEmail || ""); $("#lPw").value = pw; },
    async onClick(btn) {
      if (btn !== "go") return;
      const raw = $("#lEmail").value.trim().toLowerCase(), email = loginToEmail(raw), password = $("#lPw").value, role = withRole ? $("#lRole").value : "staff";
      if (!raw || (raw.includes("@") ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) : !/^[a-z0-9._-]{3,40}$/.test(raw))) {
        return { error: raw.includes("@") ? "Enter a valid email address." : "Username must be 3-40 lowercase letters, numbers, dot, underscore or hyphen." };
      }
      if (password.length < 12 || password.length > 72 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) return { error: "Password: 12-72 characters with letters and numbers." };
      try { await callManageUser({ action, restaurant_id: restaurantId, email, password, role }); }
      catch (e) { return { error: e.message }; }
      done = { email, password };
    }
  });
  return done;
}
async function showCreds(r, c) {
  const text = `${r.name} - login\nDashboard: ${dashboardLink(r.slug)}\nLogin: ${displayLogin(c.email)}\nPassword: ${c.password}`;
  await Dialog.open({
    title: "Share these login details", wide: false,
    body: `<p class="dlgText">The password is shown only now.</p><textarea class="dlgInput credBox" readonly>${esc(text)}</textarea>`,
    buttons: [{ id: "copy", label: "Copy", kind: "primaryButton" }, { id: "done", label: "Done" }],
    async onClick(id) { if (id === "copy") { showToast((await copyText(text)) ? "Copied" : "Could not copy", "info"); return { error: "" }; } }
  });
}
async function addLogin() {
  const r = OWN.list.find((x) => x.id === OWN.current); if (!r || !isOwnerRole()) return;
  const c = await loginDialog("Add login", r.id, "", "create_user", true);
  if (!c) return;
  await run(loadAll); renderDetail(r.id); await showCreds(r, c);
}
async function resetPw(email) {
  const r = OWN.list.find((x) => x.id === OWN.current); if (!r || !isOwnerRole()) return;
  const c = await loginDialog("Reset password", r.id, email, "reset_password", false);
  if (c) await showCreds(r, c);
}
async function removeLogin(userId, email) {
  const r = OWN.list.find((x) => x.id === OWN.current); if (!r || !isOwnerRole()) return;
  if (!(await Dialog.confirm(`Remove ${email} from ${r.name}?`, { danger: true, confirmText: "Remove" }))) return;
  if (await run(async () => { await rpc("owner_remove_staff", { p_restaurant: r.id, p_user_id: userId }); await loadAll(); })) { showToast("Removed", "success"); renderDetail(r.id); }
}
async function deleteRestaurant(id) {
  if (!isOwnerRole()) return;
  const r = OWN.list.find((x) => x.id === id); if (!r) return;
  const typed = await Dialog.prompt({ title: "Delete " + r.name, label: `This cannot be undone. Type "${r.slug}" to confirm.`, okText: "Delete forever", danger: true, maxlength: 40 });
  if (!typed) return;
  if (typed.trim() !== r.slug) { showToast(`Slug did not match "${r.slug}".`, "error"); return; }
  if (await run(async () => { await rpc("owner_delete_restaurant", { p_id: id, p_confirm: typed.trim() }); await loadAll(); })) { showToast("Restaurant deleted", "success"); switchHqTab("list"); }
}

/* -------------------------------------------------------------- QR & links ---- */
async function fetchLinks(id) {
  let links = null;
  const ok = await run(async () => { links = await rpc("owner_table_links", { p_restaurant: id }); }, { loader: "Preparing..." });
  return ok ? links : null;
}
async function printQr(id) {
  const r = OWN.list.find((x) => x.id === id); if (!r) return;
  const links = await fetchLinks(id);
  if (!links) return;
  const cards = links.map((l) => {
    let svg = '<div class="s">QR link too long</div>';
    try { svg = QR.svg(customerLink(r.slug, l.table, l.token), { border: 2 }); } catch (_) {}
    return `<div class="card"><div class="n">${esc(r.name)}</div><div class="t">Table ${esc(l.table)}</div>${svg}<div class="s">Scan to view the menu &amp; order</div></div>`;
  }).join("");
  printHtml(docHtml("QR codes", `@page{margin:10mm}body{font-family:system-ui,sans-serif;margin:0}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm}.card{border:1px solid #000;border-radius:6px;padding:6mm;text-align:center;break-inside:avoid}.n{font-weight:700;font-size:14px}.t{font-size:22px;font-weight:700;margin:4px 0}.card svg{width:100%;height:auto;display:block;margin:4px auto}.s{font-size:12px}`, `<div class="grid">${cards}</div>`));
}
async function linksCsv(id) {
  const r = OWN.list.find((x) => x.id === id); if (!r) return;
  const links = await fetchLinks(id);
  if (links) Sheets.downloadCsv([["Table", "Link"]].concat(links.map((l) => [l.table, customerLink(r.slug, l.table, l.token)])), r.slug + "_table_links.csv");
}

/* ---------------------------------------------------------------- platform ---- */
async function runPurge() {
  if (!isOwnerRole()) return;
  if (!(await Dialog.confirm("Run database housekeeping now? (In v8, orders are preserved permanently; only old logs and temporary sessions are trimmed.)", { confirmText: "Run now" }))) return;
  let res = null;
  if (await run(async () => { res = await rpc("owner_run_purge"); }, { loader: "Cleaning up..." })) {
    if (!res) return;
    const ordersDeleted = num(res.orders_deleted ?? res.orders, 0);
    const logsTrimmed = num(res.logs_trimmed ?? res.activity, 0);
    const guestsTrimmed = num(res.anon_trimmed ?? res.guests, 0);
    const tail = res.retention_days > 0 ? ` older than ${esc(res.retention_days)} days.` : " (orders preserved permanently).";
    await Dialog.alert("Auto-clean finished", `<p class="dlgText">Deleted ${esc(ordersDeleted)} orders, ${esc(logsTrimmed)} log rows and ${esc(guestsTrimmed)} guest accounts${tail}</p>`);
  }
}

/* ------------------------------------------------------------------ events ---- */
document.addEventListener("click", (ev) => {
  const tab = ev.target.closest("[data-hq-tab]");
  if (tab) { switchHqTab(tab.dataset.hqTab); return; }
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action, id = b.dataset.id;
  switch (a) {
    case "logout": try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {} LoginUI.signOut(); break;
    case "add": addRestaurant(); break;
    case "manage": renderDetail(id); break;
    case "back": switchHqTab("list"); break;
    case "open-dash": if (isOwnerRole()) window.open(assistDashboardLink(b.dataset.slug), "_blank", "noopener"); break;
    case "load-orders": loadRestaurantOrders(id); break;
    case "save-rest": saveRestaurant(); break;
    case "save-meta": saveMetaChanges(); break;
    case "renew-rest": renewRestaurantDialog(id); break;
    case "add-login": addLogin(); break;
    case "reset-pw": resetPw(b.dataset.email); break;
    case "remove-login": removeLogin(id, b.dataset.email); break;
    case "delete-rest": deleteRestaurant(id); break;
    case "print-qr": printQr(id); break;
    case "links-csv": linksCsv(id); break;
    case "copy-link": copyText(b.dataset.link).then((ok) => showToast(ok ? "Copied" : "Could not copy", "info")); break;
    case "purge": runPurge(); break;
    case "broadcast": if (window.V8_HQ && typeof window.V8_HQ.openBroadcastDialog === "function") window.V8_HQ.openBroadcastDialog(); else switchHqTab("hqBroadcast"); break;
    default: break;
  }
});
document.addEventListener("input", (ev) => {
  if (ev.target.dataset && ev.target.dataset.input === "search") {
    OWN.query = ev.target.value;
    renderListCardsOnly();
  }
});
document.addEventListener("change", (ev) => {
  if (!ev.target.dataset) return;
  if (ev.target.dataset.change === "status") { OWN.status = ev.target.value; renderList(); }
  if (ev.target.dataset.change === "city") { OWN.city = ev.target.value; renderList(); }
});

/* -------------------------------------------------------------------- boot ---- */
function updateClock() { try { $("#liveTime").textContent = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: true }); } catch (_) { /* ignore */ } }
async function precheck() {
  if (!(await rpc("am_i_platform_admin"))) return { ok: false, message: "This account is not an authorized DigiConvo HQ team account." };
  return { ok: true };
}
async function authorize(session) {
  const role = String((await rpc("my_platform_role")) || "").trim().toLowerCase();
  if (!role || !["owner", "sales", "support"].includes(role)) {
    return { ok: false, message: "This account does not have active HQ console access." };
  }
  OWN.role = role;
  OWN.actorId = (session && session.user && session.user.id) || "";
  OWN.actorEmail = (session && session.user && session.user.email) || "";
  return { ok: true };
}
async function unlockAdminConsole() {
  $("#loginScreen").hidden = true;
  $("#app").hidden = false;
  const roleLabels = { owner: "Super Admin", sales: "Sales Team", support: "Support Team" };
  if ($("#hqRoleBadge")) $("#hqRoleBadge").textContent = roleLabels[OWN.role] || "HQ";
  if ($("#hqActorBadge")) $("#hqActorBadge").textContent = `${displayLogin(OWN.actorEmail)} · ID: ${OWN.actorId.slice(0, 8).toUpperCase()}`;
  $$(".ownerOnly").forEach((el) => { el.hidden = !isOwnerRole(); });
  updateClock(); setInterval(updateClock, 1000);
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT" && !OWN.expiring) { try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {} location.reload(); } });
  let t = null;
  const lock = () => { try { sessionStorage.setItem("dgc-locked", "1"); sessionStorage.removeItem("dgc-pk-ok"); } catch (_) { /* ignore */ } LoginUI.signOut(); };
  const reset = () => { clearTimeout(t); t = setTimeout(lock, 10 * 60000); };
  ["pointerdown", "keydown", "touchstart", "scroll"].forEach((e) => document.addEventListener(e, reset, { passive: true, capture: true }));
  reset();
  try {
    await run(loadAll, { loader: "Loading HQ console..." });
    switchHqTab("list");
    if (window.V8_HQ && typeof window.V8_HQ.loadAdminBroadcasts === "function") window.V8_HQ.loadAdminBroadcasts();
  } finally {
    if (typeof DgcLoader !== "undefined") DgcLoader.clear();
  }
}

async function startOwner() {
  if (!isOwnerRole()) {
    await unlockAdminConsole();
    return;
  }
  let reqPasskey = true;
  try {
    reqPasskey = (await rpc("admin_passkey_required")) === true;
  } catch (e) {
    showToast((e && e.message) || "Could not verify security status. Please sign in again.", "error", 3500);
    setTimeout(() => LoginUI.signOut(), 1200);
    return;
  }
  if (!reqPasskey) {
    const b = $("#passkeyBanner");
    if (b) {
      b.textContent = "Security reminder: Set your 16+ character DB-private master passkey in Supabase SQL Editor using: select private.set_admin_passkey('your-16-plus-char-secret');";
      b.hidden = false;
    }
    await unlockAdminConsole();
    return;
  }
  let pkOk = false;
  try { pkOk = sessionStorage.getItem("dgc-pk-ok") === "1"; } catch (_) {}
  if (pkOk) {
    try {
      if ((await rpc("admin_passkey_unlocked")) === true) {
        await unlockAdminConsole();
        return;
      }
      try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {}
    } catch (_) {
      try { sessionStorage.removeItem("dgc-pk-ok"); } catch (__) {}
    }
  }
  if (typeof DgcLoader !== "undefined") DgcLoader.clear();
  ["loginForm"].forEach((id) => { const f = document.getElementById(id); if (f) f.hidden = true; });
  $("#passkeyForm").hidden = false;
  $("#loginScreen").hidden = false;
  $("#passkeyInput").value = "";
  $("#passkeyError").textContent = "";
  $("#passkeyInput").focus();

  $("#passkeyCancel").onclick = () => { try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {} LoginUI.signOut(); };
  $("#passkeyForm").onsubmit = async (ev) => {
    ev.preventDefault();
    const pk = $("#passkeyInput").value;
    if (pk.length < 16) { $("#passkeyError").textContent = "Master passkey must be at least 16 characters."; return; }
    const btn = $("#passkeyBtn"); btn.disabled = true; $("#passkeyError").textContent = "";
    try {
      const ok = await rpc("verify_admin_passkey", { p_passkey: pk });
      if (ok !== true) {
        $("#passkeyError").textContent = "Invalid master passkey.";
        return;
      }
      try { sessionStorage.setItem("dgc-pk-ok", "1"); } catch (_) {}
      $("#passkeyInput").value = "";
      await unlockAdminConsole();
    } catch (e) {
      $("#passkeyError").textContent = e.message || "Invalid master passkey.";
    } finally {
      btn.disabled = false;
    }
  };
}
(async function main() {
  initClient("owner");
  if (!window.supabase) { renderFatal("Could not load cloud service libraries (check internet connection or CDN access) and reload."); return; }
  if (!sb) { renderFatal("This app has not been set up yet. Set the Supabase URL and key in config.js."); return; }
  if (typeof DgcLoader !== "undefined") DgcLoader.boot("Connecting to DigiConvo HQ...");
  await LoginUI.init({ requireMfa: false, skipMfa: true, precheck, authorize, onReady: startOwner });
  if (typeof DgcLoader !== "undefined") DgcLoader.hide();
  try { if (sessionStorage.getItem("dgc-locked")) { sessionStorage.removeItem("dgc-locked"); $("#loginError").textContent = "You were signed out after a period of inactivity."; } } catch (_) { /* ignore */ }
})();
