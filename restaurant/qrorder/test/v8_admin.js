"use strict";
/* =============================================================================
   v8_admin.js - DigiConvo HQ Enterprise Module
   Provides Support Tickets triage, Platform Activity Audit Log (with Actor IDs),
   HQ Sales/Support Team management (Owner only), Announcements & Billing Ledger.
   ============================================================================= */
(function () {
  let TKT_STATUS = "";
  let TKT_QUERY = "";
  let TKT_RAW = [];
  let AUD_ACTOR = "";
  let AUD_ACTION = "";
  let AUD_LIMIT = 150;

  function cardHtml(inner) {
    return `<div style="background:var(--surface,#ffffff);border:1px solid var(--border,#e4dfd5);border-radius:14px;padding:16px;margin-bottom:14px;color:var(--text,#18181b);box-shadow:0 1px 4px rgba(15,23,42,.04);">${inner}</div>`;
  }

  function handleTabErr(err, el, msg) {
    if (err && (err.code === "42501" || err.code === "PGRST301")) {
      try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {}
      if (typeof OWN !== "undefined" && !OWN.expiring) {
        OWN.expiring = true;
        showToast("Session ended. Please sign in again.", "error", 3000);
        setTimeout(() => LoginUI.signOut(), 1500);
      }
      return;
    }
    const text = (err && err.message) || msg || "Could not load data.";
    showToast(text, "error");
    if (el) el.innerHTML = cardHtml(`<p class="errText">${esc(text)}</p>`);
  }

  function renderTicketsBody(el) {
    const listWrap = document.getElementById("hqTktList");
    const cntEl = document.getElementById("hqTktCount");
    const ql = TKT_QUERY.trim().toLowerCase();
    const list = ql ? TKT_RAW.filter((t) => [t.id, t.ticket_no, t.restaurant_name, t.restaurant_slug, t.subject, t.category, t.raised_by, t.message].join(" ").toLowerCase().includes(ql)) : TKT_RAW;
    if (cntEl) cntEl.textContent = String(list.length);
    if (!listWrap) return;
    listWrap.innerHTML = list.map((t) => {
      const stCol = t.status === "resolved" || t.status === "closed" ? "#15803d" : t.status === "in_progress" ? "#0369a1" : "#b45309";
      const stBg = t.status === "resolved" || t.status === "closed" ? "#dcfce7" : t.status === "in_progress" ? "#e0f2fe" : "#fef3c7";
      const priCol = t.priority === "urgent" ? "#b91c1c" : t.priority === "high" ? "#b45309" : "#57534e";
      const priBg = t.priority === "urgent" ? "#fee2e2" : t.priority === "high" ? "#fef3c7" : "#f4f1ea";
      const tktLabel = String(t.ticket_no || String(t.id || "").slice(0, 8)).toUpperCase();
      return `<div class="hqTicketCard">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>#${esc(tktLabel)}</strong>
              <span class="badge" style="background:${stBg};color:${stCol};">${esc(String(t.status || "open").replace("_", " ").toUpperCase())}</span>
              <span class="badge" style="background:${priBg};color:${priCol};">${esc(String(t.priority || "normal").toUpperCase())}</span>
              <span class="v8Pill">${esc(t.category || "general")}</span>
            </div>
            <h4 style="margin:6px 0 4px;">${esc(t.subject)}</h4>
            <div class="muted small"><b>${esc(t.restaurant_name || "Unknown")}</b> (${esc(t.restaurant_slug || "-")}) &bull; Raised by ${esc(displayLogin(t.raised_by || ""))} &bull; ${esc(fmtDateTime(t.created_at))}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${t.restaurant_id ? `<button type="button" class="secondaryButton" style="padding:6px 10px;font-size:12px;" data-tkt-inspect="${esc(t.restaurant_id)}">Inspect Restaurant</button>` : ""}
            <button type="button" class="primaryButton" style="padding:6px 12px;font-size:12px;" data-tkt-manage="${esc(t.id)}">Respond / Update</button>
          </div>
        </div>
        <div style="margin-top:8px;font-size:13px;white-space:pre-line;background:#ffffff;border:1px solid var(--border,#e4dfd5);padding:10px;border-radius:8px;color:var(--text,#18181b);">${esc(t.message)}</div>
        ${(t.resolution_note || t.assigned_to_name) ? `<div class="muted small" style="margin-top:6px;">Assigned: <b>${esc(displayLogin(t.assigned_to_name || ""))}</b>${t.assigned_to_id ? ` (ID: ${esc(String(t.assigned_to_id).slice(0, 8).toUpperCase())})` : ""}${t.resolution_note ? ` &bull; Note: <span style="color:var(--text,#18181b);">${esc(t.resolution_note)}</span>` : ""}</div>` : ""}
      </div>`;
    }).join("") || `<p class="muted">No support tickets found.</p>`;
  }

  async function renderTicketsTab() {
    const el = document.getElementById("hqTickets");
    if (!el) return;
    document.getElementById("pageTitle").textContent = "Support Tickets";
    let res;
    try {
      res = await rpc("v8_tickets", { p_action: "list", p_restaurant: null, p_payload: { status: TKT_STATUS } });
    } catch (err) { handleTabErr(err, el, "Could not load support tickets."); return; }
    TKT_RAW = (res && res.tickets) || [];
    const badge = document.getElementById("hqTktBadge");
    if (badge && !TKT_STATUS) {
      const openCnt = TKT_RAW.filter((t) => t.status === "open" || t.status === "in_progress").length;
      badge.textContent = String(openCnt);
      badge.hidden = openCnt <= 0;
    }

    el.innerHTML = cardHtml(`
      <div class="sectionHeader" style="margin-bottom:12px;">
        <div>
          <h3 style="margin:0;"><i class="fa-solid fa-life-ring"></i> Restaurant Support Tickets (<span id="hqTktCount">0</span>)</h3>
          <small class="muted">Every status change and resolution reply is audited with your ID.</small>
        </div>
        <div class="headerTools">
          <select id="hqTktFilter" style="margin:0;">
            <option value="" ${TKT_STATUS === "" ? "selected" : ""}>All Tickets</option>
            <option value="open" ${TKT_STATUS === "open" ? "selected" : ""}>Open</option>
            <option value="in_progress" ${TKT_STATUS === "in_progress" ? "selected" : ""}>In Progress</option>
            <option value="resolved" ${TKT_STATUS === "resolved" ? "selected" : ""}>Resolved</option>
            <option value="closed" ${TKT_STATUS === "closed" ? "selected" : ""}>Closed</option>
          </select>
          <input id="hqTktSearch" type="search" value="${esc(TKT_QUERY)}" placeholder="Search restaurant, ticket #, subject" style="margin:0;">
          <button type="button" class="secondaryButton" id="hqTktRefreshBtn">Refresh</button>
        </div>
      </div>
      <div id="hqTktList"></div>
    `);
    renderTicketsBody(el);

    document.getElementById("hqTktFilter")?.addEventListener("change", (ev) => { TKT_STATUS = ev.target.value; renderTicketsTab(); });
    document.getElementById("hqTktSearch")?.addEventListener("input", (ev) => { TKT_QUERY = ev.target.value; renderTicketsBody(el); });
    document.getElementById("hqTktRefreshBtn")?.addEventListener("click", renderTicketsTab);
    if (!el._hqTktBound) {
      el._hqTktBound = true;
      el.addEventListener("click", async (ev) => {
        const ins = ev.target.closest("[data-tkt-inspect]");
        if (ins) { if (typeof renderDetail === "function") renderDetail(ins.dataset.tktInspect); return; }
        const b = ev.target.closest("[data-tkt-manage]");
        if (!b || el._hqTktBusy) return;
        const t = TKT_RAW.find((x) => x.id === b.dataset.tktManage);
        if (!t) return;
        el._hqTktBusy = true;
        try {
          let st = t.status, note = t.resolution_note || "";
          const choice = await Dialog.open({
            title: `Update Ticket #${String(t.ticket_no || String(t.id || "").slice(0, 8)).toUpperCase()}`,
            body: `<p class="dlgText"><b>${esc(t.restaurant_name)}</b>: ${esc(t.subject)}</p>
              <label class="dlgLabel">Ticket Status</label>
              <select id="tkUpdSt" class="dlgInput">
                <option value="open" ${t.status === "open" ? "selected" : ""}>Open</option>
                <option value="in_progress" ${t.status === "in_progress" ? "selected" : ""}>In Progress</option>
                <option value="resolved" ${t.status === "resolved" ? "selected" : ""}>Resolved</option>
                <option value="closed" ${t.status === "closed" ? "selected" : ""}>Closed</option>
              </select>
              <label class="dlgLabel" style="margin-top:10px;display:block;">Resolution Note / Reply to Restaurant Admin</label>
              <textarea id="tkUpdNote" class="dlgInput" rows="4" maxlength="1500" placeholder="Visible to restaurant admin...">${esc(note)}</textarea>`,
            buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save Update", kind: "primaryButton" }],
            onClick(bid) {
              if (bid !== "save") return;
              st = document.getElementById("tkUpdSt").value;
              note = document.getElementById("tkUpdNote").value.trim();
            }
          });
          if (choice !== "save") return;
          await rpc("v8_tickets", { p_action: "update", p_restaurant: t.restaurant_id || null, p_payload: { id: t.id, status: st, resolution_note: note } });
          showToast("Ticket updated & audited!", "success");
          if (typeof loadAll === "function") await loadAll();
          renderTicketsTab();
        } catch (e) {
          if (e && (e.code === "42501" || e.code === "PGRST301")) { handleTabErr(e, null); return; }
          showToast((e && e.message) || "Update failed.", "error");
        }
        finally { el._hqTktBusy = false; }
      });
    }
  }

  async function renderAuditTab() {
    const el = document.getElementById("hqAudit");
    if (!el) return;
    document.getElementById("pageTitle").textContent = "Platform Activity Audit";
    let rows;
    try {
      rows = (await rpc("owner_platform_log", { p_limit: AUD_LIMIT, p_actor: AUD_ACTOR, p_action: AUD_ACTION })) || [];
    } catch (err) { handleTabErr(err, el, "Could not load activity audit log."); return; }

    el.innerHTML = cardHtml(`
      <div class="sectionHeader" style="margin-bottom:12px;">
        <div>
          <h3 style="margin:0;"><i class="fa-solid fa-clock-rotate-left"></i> HQ Activity Audit Log (${rows.length})</h3>
          <small class="muted">${OWN.role === "owner" ? "Complete audit trail of Owner, Sales & Support changes with Actor UUIDs." : "Audit trail of your own actions (with exact User ID)."}</small>
        </div>
        <div class="headerTools">
          <input id="hqAudActor" value="${esc(AUD_ACTOR)}" placeholder="Filter Actor ID / Email" style="margin:0;">
          <input id="hqAudAction" value="${esc(AUD_ACTION)}" placeholder="Filter Action / Details" style="margin:0;">
          <select id="hqAudLimit" style="margin:0;"><option value="100" ${AUD_LIMIT === 100 ? "selected" : ""}>100 rows</option><option value="150" ${AUD_LIMIT === 150 ? "selected" : ""}>150 rows</option><option value="400" ${AUD_LIMIT === 400 ? "selected" : ""}>400 rows</option></select>
          <button type="button" class="primaryButton" id="hqAudRunBtn">Apply</button>
          <button type="button" class="secondaryButton" id="hqAudCsvBtn">Export CSV</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="dataTable wide">
          <thead><tr><th>Time</th><th>Actor (Login ID)</th><th>Actor UUID</th><th>Role</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>${rows.map((a) => `<tr>
            <td style="white-space:nowrap;">${esc(fmtDateTime(a.created_at))}</td>
            <td><b>${esc(displayLogin(a.actor || "system"))}</b></td>
            <td><code>${a.actor_id ? esc(a.actor_id) : "-"}</code></td>
            <td><span class="v8Pill">${esc(a.role || "owner")}</span></td>
            <td><b>${esc(a.action)}</b></td>
            <td>${esc(a.details || "")}</td>
          </tr>`).join("") || `<tr><td colspan="6" class="muted">No audit events match this filter.</td></tr>`}</tbody>
        </table>
      </div>
    `);

    document.getElementById("hqAudRunBtn")?.addEventListener("click", () => {
      AUD_ACTOR = document.getElementById("hqAudActor").value.trim();
      AUD_ACTION = document.getElementById("hqAudAction").value.trim();
      AUD_LIMIT = num(document.getElementById("hqAudLimit").value, 150);
      renderAuditTab();
    });
    document.getElementById("hqAudCsvBtn")?.addEventListener("click", () => {
      if (typeof Sheets !== "undefined" && typeof Sheets.downloadCsv === "function") {
        Sheets.downloadCsv([["Time", "Actor", "Actor UUID", "Role", "Action", "Details"]].concat(rows.map((a) => [a.created_at, a.actor || "", a.actor_id || "", a.role || "", a.action || "", a.details || ""])), "hq_platform_audit_log.csv");
      }
    });
  }

  async function renderTeamTab() {
    const el = document.getElementById("hqTeam");
    if (!el || OWN.role !== "owner") return;
    document.getElementById("pageTitle").textContent = "HQ Team & Access Control";
    let res;
    try {
      res = await rpc("v8_manage_platform_team", { p_action: "list", p_payload: {} });
    } catch (err) { handleTabErr(err, el, "Could not load HQ team."); return; }
    const members = (res && res.members) || [];

    el.innerHTML = cardHtml(`
      <div class="sectionHeader" style="margin-bottom:12px;">
        <div>
          <h3 style="margin:0;"><i class="fa-solid fa-users-gear"></i> Sales &amp; Support Team IDs (${members.length})</h3>
          <small class="muted">Create individual Sales &amp; Support IDs with scoped DB permissions. They sign in here without your Owner passkey and cannot delete restaurants, alter billing, or access HQ Team.</small>
        </div>
        <button type="button" class="primaryButton" id="hqTeamAddBtn"><i class="fa-solid fa-user-plus"></i> + New Sales / Support ID</button>
      </div>
      <div style="overflow-x:auto;">
        <table class="dataTable wide">
          <thead><tr><th>Name / Label</th><th>Login ID / Email</th><th>User UUID</th><th>Role</th><th>Status</th><th class="r">Actions</th></tr></thead>
          <tbody>${members.map((m) => `<tr>
            <td><strong>${esc(m.label || displayLogin(m.email) || "HQ Member")}</strong></td>
            <td><code>${esc(displayLogin(m.email))}</code></td>
            <td><code>${esc(String(m.user_id || "").slice(0, 13))}...</code></td>
            <td><span class="roleBadge" style="background:${m.role === "owner" ? "#fdf6ec" : m.role === "sales" ? "#e0f2fe" : "#dcfce7"};color:${m.role === "owner" ? "#9a6b2f" : m.role === "sales" ? "#0369a1" : "#15803d"};border-color:${m.role === "owner" ? "#e8d6bc" : m.role === "sales" ? "#bae6fd" : "#bbf7d0"};">${esc(String(m.role).toUpperCase())}</span></td>
            <td>${m.is_active !== false ? `<span class="badge available">Active</span>` : `<span class="badge unavailable">Disabled</span>`}</td>
            <td class="r" style="white-space:nowrap;">
              ${m.role !== "owner" ? `
                <button type="button" class="secondaryButton small" data-hq-toggle="${esc(m.user_id)}" data-hq-role="${esc(m.role)}" data-hq-active="${m.is_active !== false ? "false" : "true"}">${m.is_active !== false ? "Disable" : "Enable"}</button>
                <button type="button" class="secondaryButton small" data-hq-reset="${esc(m.email)}">Reset PW</button>
                <button type="button" class="deleteBtn small" data-hq-del="${esc(m.user_id)}" data-hq-em="${esc(m.email)}">Remove</button>
              ` : `<span class="muted small">Owner</span>`}
            </td>
          </tr>`).join("")}</tbody>
        </table>
      </div>
    `);

    document.getElementById("hqTeamAddBtn")?.addEventListener("click", async () => {
      const pwGen = generatePassword(14);
      let created = null;
      await Dialog.open({
        title: "Create Sales or Support Account", wide: true,
        body: `<div class="formGrid">
          <div><label for="hqIdIn">Login Username ID or Email *</label><input id="hqIdIn" maxlength="80" placeholder="e.g. support_priya or sales_aman"></div>
          <div><label for="hqRoleIn">HQ Role *</label><select id="hqRoleIn"><option value="support">Support Team (Tickets, Orders View, QR)</option><option value="sales">Sales Team (14d Trials, Contact/Chain, Tickets)</option></select></div>
          <div><label for="hqLblIn">Staff Display Name / Label</label><input id="hqLblIn" maxlength="60" placeholder="e.g. Priya - Support Desk"></div>
          <div><label for="hqPwIn">Initial Password (min 12 chars)</label><input id="hqPwIn" value="${esc(pwGen)}"></div>
        </div>`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "create", label: "Create HQ ID", kind: "primaryButton" }],
        async onClick(bid) {
          if (bid !== "create") return;
          const raw = document.getElementById("hqIdIn").value.trim().toLowerCase();
          const email = loginToEmail(raw);
          const role = document.getElementById("hqRoleIn").value;
          const label = document.getElementById("hqLblIn").value.trim();
          const password = document.getElementById("hqPwIn").value;
          if (!raw || (raw.includes("@") ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) : !/^[a-z0-9._-]{3,40}$/.test(raw))) {
            return { error: "Enter a valid username (3-40 chars) or email." };
          }
          if (password.length < 12 || password.length > 72 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
            return { error: "Password must be 12-72 characters with letters and numbers." };
          }
          try {
            await callManageUser({ action: "create_platform_user", email, password, role, label });
            created = { login: raw, email, password, role };
          } catch (e) { return { error: e.message }; }
        }
      });
      if (!created) return;
      renderTeamTab();
      const txt = `DigiConvo HQ Console (${created.role.toUpperCase()})\nURL: ${location.origin + location.pathname}\nLogin ID: ${created.login}\nPassword: ${created.password}`;
      await Dialog.open({
        title: "HQ Team Account Created",
        body: `<p class="dlgText">Share these credentials once (password is not shown again):</p><textarea class="dlgInput credBox" readonly>${esc(txt)}</textarea>`,
        buttons: [{ id: "copy", label: "Copy", kind: "primaryButton" }, { id: "ok", label: "Done" }],
        async onClick(id) { if (id === "copy") { showToast((await copyText(txt)) ? "Copied" : "Copy failed", "info"); return { error: "" }; } }
      });
    });

    el.querySelectorAll("[data-hq-toggle]").forEach((b) => b.addEventListener("click", async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const res = await rpc("v8_manage_platform_team", { p_action: "add_or_update", p_payload: { user_id: b.dataset.hqToggle, role: b.dataset.hqRole, is_active: b.dataset.hqActive === "true" } });
        if (res && res.ok === false) { showToast(res.message || "Failed.", "error"); return; }
        showToast("Updated HQ member status!", "success");
        renderTeamTab();
      } catch (e) {
        if (e && (e.code === "42501" || e.code === "PGRST301")) { handleTabErr(e, null); return; }
        showToast((e && e.message) || "Failed.", "error");
      }
      finally { if (b.isConnected) b.disabled = false; }
    }));
    el.querySelectorAll("[data-hq-reset]").forEach((b) => b.addEventListener("click", async () => {
      const em = b.dataset.hqReset;
      const pwGen = generatePassword(14);
      let donePw = "";
      await Dialog.open({
        title: `Reset HQ Password — ${displayLogin(em)}`,
        body: `<label class="dlgLabel">New Password (min 12 characters)</label><input id="hqResPw" class="dlgInput" value="${esc(pwGen)}">`,
        buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Reset Password", kind: "primaryButton" }],
        async onClick(bid) {
          if (bid !== "save") return;
          const pw = document.getElementById("hqResPw").value;
          if (pw.length < 12 || pw.length > 72 || !/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return { error: "Password must be 12-72 chars with letters and numbers." };
          try { await callManageUser({ action: "reset_platform_password", email: em, password: pw }); donePw = pw; }
          catch (e) { return { error: e.message }; }
        }
      });
      if (donePw) {
        const txt = `Login ID: ${displayLogin(em)}\nNew Password: ${donePw}`;
        await Dialog.open({
          title: "Password Reset Complete",
          body: `<textarea class="dlgInput credBox" readonly>${esc(txt)}</textarea>`,
          buttons: [{ id: "copy", label: "Copy", kind: "primaryButton" }, { id: "ok", label: "Done" }],
          async onClick(id) { if (id === "copy") { showToast((await copyText(txt)) ? "Copied" : "Copy failed", "info"); return { error: "" }; } }
        });
      }
    }));
    el.querySelectorAll("[data-hq-del]").forEach((b) => b.addEventListener("click", async () => {
      if (b.disabled) return;
      if (!(await Dialog.confirm(`Remove HQ access for ${displayLogin(b.dataset.hqEm)}?`, { danger: true, confirmText: "Remove" }))) return;
      b.disabled = true;
      try {
        const res = await rpc("v8_manage_platform_team", { p_action: "remove", p_payload: { user_id: b.dataset.hqDel } });
        if (res && res.ok === false) { showToast(res.message || "Failed.", "error"); return; }
        showToast("HQ access removed.", "info");
        renderTeamTab();
      } catch (e) {
        if (e && (e.code === "42501" || e.code === "PGRST301")) { handleTabErr(e, null); return; }
        showToast((e && e.message) || "Failed.", "error");
      }
      finally { if (b.isConnected) b.disabled = false; }
    }));
  }

  function audLabel(a) {
    const k = String(a || "restaurants").toLowerCase();
    if (k === "everyone") return "Everyone (All Users)";
    if (k === "guests") return "Guests Only";
    if (k === "hq") return "HQ Team Only";
    return "Restaurants Only";
  }

  function sevMeta(s) {
    const k = String(s || "info").toLowerCase();
    if (k === "urgent") return { label: "Urgent", border: "#dc2626", bg: "#fee2e2", text: "#991b1b", badge: "#fecaca", icon: "fa-triangle-exclamation" };
    if (k === "warning") return { label: "Warning", border: "#d97706", bg: "#fef3c7", text: "#92400e", badge: "#fde68a", icon: "fa-circle-exclamation" };
    return { label: "Info", border: "#0284c7", bg: "#e0f2fe", text: "#075985", badge: "#bae6fd", icon: "fa-bullhorn" };
  }

  async function loadAdminBroadcasts() {
    const host = document.getElementById("hqBroadcastBanner");
    if (!host) return;
    try {
      const res = await rpc("v8_manage_announcements", { p_action: "list", p_payload: {} });
      const nowMs = Date.now();
      const rows = ((res && res.announcements) || []).filter((a) => {
        if (!a || a.is_active === false) return false;
        if (a.expires_at && new Date(a.expires_at).getTime() <= nowMs) return false;
        const aud = String(a.target_audience || "restaurants").toLowerCase();
        if (aud !== "everyone" && aud !== "hq") return false;
        if (String(a.severity || "info").toLowerCase() !== "urgent") {
          try { if (sessionStorage.getItem("dgc_hq_bcast_" + a.id) === "1") return false; } catch (_) {}
        }
        return true;
      });
      if (!rows.length) { host.innerHTML = ""; host.hidden = true; return; }
      host.hidden = false;
      host.innerHTML = rows.map((a) => {
        const sm = sevMeta(a.severity);
        return `<div class="hqBcastCard" style="background:${sm.bg};border:1px solid ${sm.border};color:${sm.text};">
          <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;">
            <i class="fa-solid ${sm.icon}" style="margin-top:2px;flex-shrink:0;"></i>
            <div>
              <strong>${esc(a.title)}</strong>
              <span class="v8Pill" style="margin-left:6px;background:${sm.badge};color:${sm.text};">${esc(audLabel(a.target_audience))}</span>
              <div class="small" style="margin-top:3px;opacity:.94;">${esc(a.message)}</div>
            </div>
          </div>
          ${String(a.severity || "info").toLowerCase() !== "urgent" ? `<button type="button" class="hqBcastDim" data-hq-dim="${esc(a.id)}" title="Dismiss">&times;</button>` : ""}
        </div>`;
      }).join("");
      host.querySelectorAll("[data-hq-dim]").forEach((btn) => btn.addEventListener("click", () => {
        try { sessionStorage.setItem("dgc_hq_bcast_" + btn.dataset.hqDim, "1"); } catch (_) {}
        loadAdminBroadcasts();
      }));
    } catch (_) {
      host.innerHTML = "";
      host.hidden = true;
    }
  }

  async function openBroadcastDialog() {
    let payload = null;
    const picked = await Dialog.open({
      title: "Broadcast Notification",
      wide: true,
      body: `<p class="dlgText">Send a live banner notification across DigiConvo apps. Choose <b>Everyone</b> to notify restaurant dashboards, guest QR menus, and the HQ team at once.</p>
        <label class="dlgLabel">Headline *</label>
        <input id="dlgAnnTitle" class="dlgInput" maxlength="120" placeholder="e.g. Scheduled Maintenance Tonight / New Festival Offer">
        <label class="dlgLabel">Message *</label>
        <textarea id="dlgAnnMsg" class="dlgInput" rows="3" maxlength="600" placeholder="Write clear details everyone should see..."></textarea>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px;">
          <div><label class="dlgLabel">Who Should See This?</label>
            <select id="dlgAnnAud" class="dlgInput">
              <option value="everyone" selected>Everyone (Restaurants + Guests + HQ)</option>
              <option value="restaurants">Restaurants Only (Staff &amp; Admin)</option>
              <option value="guests">Guests Only (QR Menu &amp; Ordering)</option>
              <option value="hq">HQ Team Only (Owner, Sales &amp; Support)</option>
            </select>
          </div>
          <div><label class="dlgLabel">Priority / Style</label>
            <select id="dlgAnnSev" class="dlgInput">
              <option value="info">Info (Blue Banner)</option>
              <option value="warning">Warning (Amber Notice)</option>
              <option value="urgent">Urgent Alert (Red, Pinned)</option>
            </select>
          </div>
          <div><label class="dlgLabel">Target City (Optional)</label>
            <input id="dlgAnnCity" class="dlgInput" maxlength="60" placeholder="Blank = All Cities">
          </div>
          <div><label class="dlgLabel">Target Plan (Optional)</label>
            <select id="dlgAnnPlan" class="dlgInput"><option value="">All Plans</option><option value="starter">Starter</option><option value="growth">Growth</option><option value="chain">Chain</option></select>
          </div>
        </div>
        <label class="dlgLabel" style="margin-top:8px;">Keep Active For (Days)</label>
        <input id="dlgAnnDays" class="dlgInput" type="number" min="1" max="365" value="7">`,
      buttons: [{ id: "cancel", label: "Cancel" }, { id: "send", label: "Send Broadcast", kind: "primaryButton" }],
      onClick(bid) {
        if (bid !== "send") return;
        const title = String(document.getElementById("dlgAnnTitle")?.value || "").trim();
        const message = String(document.getElementById("dlgAnnMsg")?.value || "").trim();
        if (title.length < 2 || message.length < 3) return { error: "Enter both a headline and message." };
        const rawDays = Number(document.getElementById("dlgAnnDays")?.value || 7);
        const expireDays = Math.max(1, Math.min(365, Math.floor(Number.isFinite(rawDays) ? rawDays : 7)));
        payload = {
          title,
          message,
          target_audience: document.getElementById("dlgAnnAud")?.value || "everyone",
          severity: document.getElementById("dlgAnnSev")?.value || "info",
          target_city: String(document.getElementById("dlgAnnCity")?.value || "").trim(),
          target_plan: document.getElementById("dlgAnnPlan")?.value || "",
          expire_days: expireDays,
          is_active: true
        };
      }
    });
    if (picked !== "send" || !payload) return;
    try {
      await rpc("v8_manage_announcements", { p_action: "save", p_payload: payload });
      showToast(`Broadcast sent to ${audLabel(payload.target_audience)}!`, "success");
      loadAdminBroadcasts();
      if (typeof OWN !== "undefined" && OWN.tab === "hqBroadcast") renderBroadcastTab();
    } catch (e) {
      if (e && (e.code === "42501" || e.code === "PGRST301")) { handleTabErr(e, null); return; }
      showToast((e && e.message) || "Could not send broadcast.", "error");
    }
  }

  async function renderBroadcastTab() {
    const el = document.getElementById("hqBroadcast");
    if (!el) return;
    document.getElementById("pageTitle").textContent = "Broadcasts & SaaS Billing";
    let res;
    try {
      res = await rpc("v8_manage_announcements", { p_action: "list", p_payload: {} });
    } catch (err) { handleTabErr(err, el, "Could not load broadcasts and billing."); return; }
    const anns = (res && res.announcements) || [];
    const pays = (res && res.payments) || [];
    const isOwn = OWN.role === "owner";
    const nowMs = Date.now();

    el.innerHTML = `
      <div class="v8CrmGrid">
        ${isOwn ? cardHtml(`
          <h3 style="margin:0 0 6px;"><i class="fa-solid fa-bullhorn"></i> Send Platform Broadcast</h3>
          <p class="muted small" style="margin:0 0 10px;">Notify everyone across Restaurant Dashboards, Customer QR Menus, and HQ Team — or narrow by audience, city, or plan.</p>
          <form id="hqAnnForm" style="display:grid;gap:8px;">
            <input type="hidden" id="annEditId" value="">
            <input type="hidden" id="annEditActive" value="true">
            <input id="annTitle" class="field" maxlength="120" required placeholder="Headline (e.g. System Notice / Weekend Maintenance)" style="margin:0;">
            <textarea id="annMsg" class="field" rows="3" maxlength="600" required placeholder="Clear notification message..." style="margin:0;"></textarea>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div><label class="fieldLabel">Audience</label><select id="annAudience" class="field" style="margin:0;">
                <option value="everyone" selected>Everyone (All Apps)</option>
                <option value="restaurants">Restaurants Only</option>
                <option value="guests">Guests Only (QR Menu)</option>
                <option value="hq">HQ Team Only</option>
              </select></div>
              <div><label class="fieldLabel">Priority</label><select id="annSeverity" class="field" style="margin:0;">
                <option value="info">Info (Blue)</option>
                <option value="warning">Warning (Amber)</option>
                <option value="urgent">Urgent (Red, Pinned)</option>
              </select></div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
              <div><label class="fieldLabel">City (blank = all)</label><input id="annCity" class="field" maxlength="60" placeholder="All cities" style="margin:0;"></div>
              <div><label class="fieldLabel">Plan</label><select id="annPlan" class="field" style="margin:0;"><option value="">All Plans</option><option value="starter">Starter</option><option value="growth">Growth</option><option value="chain">Chain</option></select></div>
              <div><label class="fieldLabel">Days Active</label><input id="annDays" class="field" type="number" min="1" max="365" value="14" style="margin:0;"></div>
            </div>
            <div id="annPreviewBox" class="hqBcastCard" style="background:rgba(2,132,199,.16);border:1px solid #0284c7;color:#bae6fd;margin:2px 0 0;"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="submit" id="annSubmitBtn" class="primaryButton" style="flex:1;"><i class="fa-solid fa-paper-plane"></i> Publish Broadcast</button>
              <button type="button" id="annCancelEdit" class="secondaryButton" hidden>Cancel Edit</button>
            </div>
          </form>
        `) : cardHtml(`<h3><i class="fa-solid fa-bullhorn"></i> Active Platform Broadcasts</h3><p class="muted small">View-only for ${esc(OWN.role)}. Only Owner can publish or pause broadcasts.</p>`)}
        ${cardHtml(`
          <h3 style="margin:0 0 10px;"><i class="fa-solid fa-list"></i> Broadcast History (${anns.length})</h3>
          <div style="max-height:360px;overflow-y:auto;">
            ${anns.map((a) => {
              const expired = a.expires_at && new Date(a.expires_at).getTime() <= nowMs;
              const live = a.is_active !== false && !expired;
              const sm = sevMeta(a.severity);
              return `<div style="padding:10px 0;border-bottom:1px solid var(--border,#e4dfd5);">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                  <div>
                    <strong>${esc(a.title)}</strong>
                    <span class="v8Pill" style="margin-left:6px;background:${sm.badge};color:${sm.text};">${esc(sm.label)}</span>
                    <span class="v8Pill">${esc(audLabel(a.target_audience))}</span>
                    <span class="v8Pill" style="background:${live ? "#dcfce7" : "#f1f5f9"};color:${live ? "#166534" : "#57534e"};">${expired ? "Expired" : a.is_active === false ? "Paused" : "Live"}</span>
                  </div>
                  ${isOwn ? `<div style="display:flex;gap:6px;align-items:center;">
                    <button type="button" class="secondaryButton" style="padding:3px 8px;font-size:11.5px;" data-ann-tog="${esc(a.id)}" title="${a.is_active === false ? "Resume" : "Pause"}">${a.is_active === false ? "Resume" : "Pause"}</button>
                    <button type="button" class="secondaryButton" style="padding:3px 8px;font-size:11.5px;" data-ann-edit="${esc(a.id)}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" class="deleteBtn small" data-ann-del="${esc(a.id)}" title="Delete">&times;</button>
                  </div>` : ""}
                </div>
                <div class="small" style="margin:5px 0;">${esc(a.message)}</div>
                <div class="muted small">Target: ${esc(a.target_city || "All cities")} &bull; ${esc(a.target_plan || "All plans")} &bull; Expires ${a.expires_at ? esc(fmtDateTime(a.expires_at)) : "Never"}</div>
              </div>`;
            }).join("") || `<div class="muted small">No broadcasts sent yet.</div>`}
          </div>
        `)}
      </div>
      ${isOwn ? cardHtml(`
        <h3 style="margin:0 0 10px;"><i class="fa-solid fa-indian-rupee-sign"></i> SaaS Subscription Payments Ledger (${pays.length})</h3>
        <div style="overflow-x:auto;"><table class="dataTable wide">
          <thead><tr><th>Invoice</th><th>Date</th><th>Restaurant</th><th>Plan</th><th>Days Added</th><th>Gateway / Ref</th><th class="r">Amount</th></tr></thead>
          <tbody>${pays.map((p) => `<tr><td><code>${esc(p.invoice_no)}</code></td><td>${esc(fmtDateTime(p.paid_at || p.created_at))}</td><td><b>${esc(p.restaurant_name)}</b></td><td>${esc(p.plan_tier)}</td><td>+${num(p.days_added)}d</td><td>${esc(p.gateway)}${p.gateway_payment_id ? " · " + esc(p.gateway_payment_id) : ""}</td><td class="r"><b>${esc(money(p.amount))}</b></td></tr>`).join("") || `<tr><td colspan="7" class="muted">No SaaS renewals logged yet.</td></tr>`}</tbody>
        </table></div>
      `) : ""}`;

    function updatePreview() {
      const box = document.getElementById("annPreviewBox");
      if (!box) return;
      const t = String(document.getElementById("annTitle")?.value || "").trim() || "Preview Headline";
      const m = String(document.getElementById("annMsg")?.value || "").trim() || "Your broadcast message will appear like this to recipients.";
      const aud = document.getElementById("annAudience")?.value || "everyone";
      const sev = document.getElementById("annSeverity")?.value || "info";
      const sm = sevMeta(sev);
      box.style.background = sm.bg;
      box.style.borderColor = sm.border;
      box.style.color = sm.text;
      box.innerHTML = `<div style="display:flex;align-items:flex-start;gap:8px;"><i class="fa-solid ${sm.icon}" style="margin-top:2px;"></i><div><strong>${esc(t)}</strong> <span class="v8Pill" style="background:${sm.badge};color:${sm.text};">${esc(audLabel(aud))}</span><div class="small" style="margin-top:2px;opacity:.92;">${esc(m)}</div></div></div>`;
    }
    updatePreview();
    ["annTitle", "annMsg", "annAudience", "annSeverity"].forEach((fid) => {
      document.getElementById(fid)?.addEventListener("input", updatePreview);
      document.getElementById(fid)?.addEventListener("change", updatePreview);
    });

    document.getElementById("annCancelEdit")?.addEventListener("click", () => {
      document.getElementById("hqAnnForm")?.reset();
      document.getElementById("annEditId").value = "";
      document.getElementById("annEditActive").value = "true";
      document.getElementById("annAudience").value = "everyone";
      document.getElementById("annSubmitBtn").innerHTML = `<i class="fa-solid fa-paper-plane"></i> Publish Broadcast`;
      document.getElementById("annCancelEdit").hidden = true;
      updatePreview();
    });

    document.getElementById("hqAnnForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const sb = document.getElementById("annSubmitBtn");
      if (sb && sb.disabled) return;
      const editId = document.getElementById("annEditId")?.value || "";
      const title = String(document.getElementById("annTitle")?.value || "").trim();
      const message = String(document.getElementById("annMsg")?.value || "").trim();
      const daysRaw = Number(document.getElementById("annDays")?.value || 14);
      const days = Math.max(1, Math.min(365, Math.floor(Number.isFinite(daysRaw) ? daysRaw : 14)));
      if (title.length < 2 || message.length < 3) { showToast("Enter both a headline (2+ chars) and message (3+ chars).", "error"); return; }
      const isAct = editId ? (document.getElementById("annEditActive")?.value !== "false") : true;
      if (sb) sb.disabled = true;
      try {
        const res = await rpc("v8_manage_announcements", {
          p_action: "save",
          p_payload: {
            id: editId || null,
            title,
            message,
            target_audience: document.getElementById("annAudience").value,
            severity: document.getElementById("annSeverity").value,
            target_city: String(document.getElementById("annCity").value || "").trim(),
            target_plan: document.getElementById("annPlan").value,
            expire_days: days,
            is_active: isAct
          }
        });
        if (res && res.ok === false) { showToast(res.message || "Failed to save broadcast.", "error"); return; }
        showToast(editId ? "Broadcast updated!" : "Broadcast published!", "success");
        loadAdminBroadcasts();
        renderBroadcastTab();
      } catch (err) {
        if (err && (err.code === "42501" || err.code === "PGRST301")) { handleTabErr(err, null); return; }
        showToast((err && err.message) || "Failed.", "error");
      }
      finally { if (sb && sb.isConnected) sb.disabled = false; }
    });
    el.querySelectorAll("[data-ann-tog]").forEach((b) => b.addEventListener("click", async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const r = await rpc("v8_manage_announcements", { p_action: "toggle", p_payload: { id: b.dataset.annTog } });
        if (r && r.ok === false) { showToast(r.message || "Failed.", "error"); return; }
        showToast((r && r.message) || "Updated.", "info");
        loadAdminBroadcasts();
        renderBroadcastTab();
      } catch (err) {
        if (err && (err.code === "42501" || err.code === "PGRST301")) { handleTabErr(err, null); return; }
        showToast((err && err.message) || "Failed.", "error");
      }
      finally { if (b.isConnected) b.disabled = false; }
    }));
    el.querySelectorAll("[data-ann-edit]").forEach((b) => b.addEventListener("click", () => {
      const a = anns.find((x) => x.id === b.dataset.annEdit);
      if (!a) return;
      document.getElementById("annEditId").value = a.id;
      document.getElementById("annEditActive").value = a.is_active === false ? "false" : "true";
      document.getElementById("annTitle").value = a.title || "";
      document.getElementById("annMsg").value = a.message || "";
      document.getElementById("annAudience").value = a.target_audience || "restaurants";
      document.getElementById("annSeverity").value = a.severity || "info";
      document.getElementById("annCity").value = a.target_city || "";
      document.getElementById("annPlan").value = a.target_plan || "";
      const remDays = a.expires_at ? Math.max(1, Math.ceil((new Date(a.expires_at).getTime() - Date.now()) / 86400000)) : 14;
      document.getElementById("annDays").value = remDays;
      document.getElementById("annSubmitBtn").innerHTML = `<i class="fa-solid fa-check"></i> Update Broadcast`;
      document.getElementById("annCancelEdit").hidden = false;
      updatePreview();
      document.getElementById("annTitle")?.focus();
    }));
    el.querySelectorAll("[data-ann-del]").forEach((b) => b.addEventListener("click", async () => {
      if (b.disabled) return;
      if (!(await Dialog.confirm("Delete this broadcast notification?", { danger: true, confirmText: "Delete" }))) return;
      b.disabled = true;
      try {
        const r = await rpc("v8_manage_announcements", { p_action: "delete", p_payload: { id: b.dataset.annDel } });
        if (r && r.ok === false) { showToast(r.message || "Failed.", "error"); return; }
        showToast("Deleted.", "info"); loadAdminBroadcasts(); renderBroadcastTab();
      } catch (err) {
        if (err && (err.code === "42501" || err.code === "PGRST301")) { handleTabErr(err, null); return; }
        showToast((err && err.message) || "Failed.", "error");
      }
      finally { if (b.isConnected) b.disabled = false; }
    }));
  }

  window.V8_HQ = {
    loadAdminBroadcasts,
    openBroadcastDialog,
    async renderTab(tab) {
      if (tab === "hqTickets") await renderTicketsTab();
      else if (tab === "hqAudit") await renderAuditTab();
      else if (tab === "hqTeam") await renderTeamTab();
      else if (tab === "hqBroadcast") await renderBroadcastTab();
    }
  };
})();
