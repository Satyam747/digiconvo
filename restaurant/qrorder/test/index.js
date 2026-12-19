"use strict";
/* Check-in page with QR-Only Menu visual polish + full v7 security & logic */
(async function () {
  initClient("guest");
  if (typeof DgcLoader !== "undefined") DgcLoader.boot("Connecting to Restaurant...");
  let okBoot = false;
  try {
    okBoot = !!(await bootRestaurant());
  } finally {
    if (typeof DgcLoader !== "undefined") DgcLoader.clear();
  }
  if (!okBoot) return;
  applyThemePreset(R.theme_color || "gold");

  const form = $("#checkinForm"), btn = $("#startBtn"), errBox = $("#formError");
  const phoneInput = $("#customerPhone"), nameInput = $("#customerName"), tableInput = $("#tableNumber"), notice = $("#notice");
  const retBox = $("#returningBanner"), nameConflictBox = $("#nameConflictBox"), occBox = $("#occupiedBox");
  let busy = false, blocked = "", pendingJoin = null, pickedStar = 0;
  let matchedCustomer = null, useSavedName = true;
  function refreshButton() { btn.disabled = busy || !!blocked; }

  $("#restaurantName").textContent = R.name;
  $("#restaurantTagline").textContent = R.tagline || "Fresh Food & Great Vibes";
  applyRestLogo($("#restaurantLogo"), $("#logoIcon"), R.logo);
  if (R.announcement) {
    $("#announcementText").textContent = R.announcement;
    $("#announcementBanner").hidden = false;
  }

  /* Quick Action Chips (exact QR-Only Menu style) */
  const waNum = normalizeWhatsApp(R.whatsapp || R.phone);
  const igUrl = safeUrl(R.instagram_url);
  const revUrl = safeUrl(R.review_link);
  const chips = [];
  if (R.wifi_name) chips.push(`<button type="button" class="actionChip" data-open="info"><i class="fa-solid fa-wifi"></i> Free Wi-Fi</button>`);
  if (R.party_booking_enabled !== false && waNum) {
    const msg = encodeURIComponent(`Hi *${R.name}*, I checked your QR Menu and wanted to inquire about a table / party reservation.`);
    chips.push(`<a class="actionChip" href="https://wa.me/${esc(waNum)}?text=${msg}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Book Table / Party</a>`);
  }
  if (R.phone) chips.push(`<a class="actionChip" href="tel:${esc(R.phone.replace(/[^\d+]/g, ""))}"><i class="fa-solid fa-phone"></i> Call</a>`);
  if (igUrl) chips.push(`<a class="actionChip" href="${esc(igUrl)}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-instagram"></i> Instagram</a>`);
  if (R.address) chips.push(`<button type="button" class="actionChip" data-open="info"><i class="fa-solid fa-location-dot"></i> Address</button>`);
  if (chips.length) {
    $("#quickActions").innerHTML = chips.join("");
    $("#quickActions").hidden = false;
  }

  if ((R.has_pro && revUrl) || waNum) $("#reviewShield").hidden = false;

  /* Info / Wi-Fi bottom-sheet drawer */
  function openInfoDrawer() {
    if (R.wifi_name) {
      $("#wifiSsid").textContent = R.wifi_name;
      $("#wifiPass").textContent = R.wifi_password || "Ask Server";
      $("#copyWifiBtn").hidden = !R.wifi_password;
      $("#wifiCard").hidden = false;
    } else {
      $("#wifiCard").hidden = true;
    }
    const meta = [];
    if (R.address) meta.push(`<p><i class="fa-solid fa-location-dot"></i> <b>Address:</b> ${esc(R.address)}</p>`);
    if (R.phone) meta.push(`<p><i class="fa-solid fa-phone"></i> <b>Phone:</b> ${esc(R.phone)}</p>`);
    $("#infoMeta").innerHTML = meta.join("");
    $("#wifiModal").hidden = false;
  }

  $("#copyWifiBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(R.wifi_password || ""); $("#copyWifiBtn").textContent = "Copied!"; setTimeout(() => { $("#copyWifiBtn").textContent = "Copy"; }, 1800); } catch (_) {}
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ["#wifiModal", "#reviewModal"].forEach((s) => { const el = $(s); if (el && !el.hidden) el.hidden = true; });
    }
  });

  /* Smart Review Shield: 4-5 stars -> Google Maps, 1-3 stars -> Owner WhatsApp private feedback */
  $("#starPicker").addEventListener("click", (ev) => {
    const b = ev.target.closest(".starBtn");
    if (!b) return;
    pickedStar = Number(b.dataset.star);
    $$("#starPicker .starBtn").forEach((el) => el.classList.toggle("selected", Number(el.dataset.star) <= pickedStar));
    if (pickedStar >= 4) {
      if (R.has_pro && revUrl) {
        $("#lowRatingBox").hidden = true;
        $("#googleReviewBtn").href = revUrl;
        $("#googleReviewBtn").hidden = false;
        $("#highRatingBox").hidden = false;
        $("#reviewModal").hidden = false;
      } else if (waNum) {
        $("#highRatingBox").hidden = true;
        $("#privateFeedback").value = "";
        $("#lowRatingBox").hidden = false;
        const p = $("#lowRatingBox p");
        if (p) p.textContent = "Thank you for the great rating! Want to share a quick note with our manager?";
        $("#reviewModal").hidden = false;
      }
    } else if (waNum) {
      $("#highRatingBox").hidden = true;
      $("#privateFeedback").value = "";
      const p = $("#lowRatingBox p");
      if (p) p.textContent = "We're sorry it wasn't 5-star! Send private feedback directly to our manager so we can fix it right away:";
      $("#lowRatingBox").hidden = false;
      $("#reviewModal").hidden = false;
    } else {
      showToast("Please speak with our staff directly so we can make it right.", "info");
    }
  });

  $("#sendFeedbackBtn").addEventListener("click", () => {
    const txt = $("#privateFeedback").value.trim();
    const msg = encodeURIComponent(`Private feedback (${pickedStar}/5 stars) for ${R.name}: ${txt || "(No comment)"}`);
    window.open(`https://wa.me/${waNum}?text=${msg}`, "_blank", "noopener");
    $("#reviewModal").hidden = true;
  });

  document.addEventListener("click", (ev) => {
    if (ev.target.closest('[data-open="info"]')) openInfoDrawer();
    const c = ev.target.closest("[data-close]");
    if (c) $("#" + c.dataset.close).hidden = true;
    if (ev.target.classList && ev.target.classList.contains("modalOverlay")) ev.target.hidden = true;
  });

  /* Table QR (?table=4&k=...) OR Master QR (?m=...) OR Direct Mode (?mode=pickup|delivery) */
  const params = new URLSearchParams(location.search);
  const tParam = String(params.get("table") || "").trim();
  const kParam = String(params.get("k") || "").trim();
  const mParam = String(params.get("m") || "").trim();
  const modeParam = String(params.get("mode") || params.get("type") || "").trim().toLowerCase();
  const qrTable = TABLE_RE.test(tParam) ? tParam : "";
  const qrToken = /^[0-9a-f]{32}$/i.test(kParam) ? kParam : "";
  const masterToken = (R.allow_master_qr !== false && /^[0-9a-f]{32}$/i.test(mParam)) ? mParam : "";
  const saved = Guest.get();
  const canDirect = R.direct_order_enabled !== false && !qrTable && !qrToken && !masterToken;
  let orderMode = (canDirect && (modeParam === "pickup" || modeParam === "delivery")) ? modeParam
    : (canDirect && (saved.orderType === "pickup" || saved.orderType === "delivery")) ? saved.orderType
    : (canDirect && R.require_table_token) ? "pickup"
    : "dine_in";

  if (saved.phone) phoneInput.value = saved.phone;
  nameInput.value = saved.name;
  if (saved.deliveryAddress && $("#deliveryAddress")) $("#deliveryAddress").value = saved.deliveryAddress;
  if (qrTable) {
    tableInput.value = qrTable;
    tableInput.readOnly = true;
  } else {
    tableInput.value = (saved.table && !["PICKUP", "DELIVERY"].includes(saved.table)) ? saved.table : "";
    if (masterToken) $("#tableLabel").textContent = "Enter Your Table Number";
  }
  const tokenFor = (table) => qrToken || (R.allow_master_qr !== false ? masterToken : "") || (saved.table === table ? saved.token : "");

  function syncModeUI() {
    const modeBox = $("#directModeBox");
    if (modeBox) {
      modeBox.hidden = !canDirect;
      $$("[data-mode]", modeBox).forEach((b) => b.classList.toggle("active", b.dataset.mode === orderMode));
    }
    const isDirect = orderMode === "pickup" || orderMode === "delivery";
    if ($("#tableGroup")) $("#tableGroup").hidden = isDirect;
    if ($("#deliveryAddrGroup")) $("#deliveryAddrGroup").hidden = orderMode !== "delivery";
    if ($("#phoneOptTag")) $("#phoneOptTag").textContent = isDirect ? "(Required)" : "(Optional)";
    if ($("#checkinHeading")) $("#checkinHeading").textContent = orderMode === "delivery" ? "Direct Home Delivery" : orderMode === "pickup" ? "Direct Counter Self-Pickup" : "Start Ordering at Your Table";
    blocked = "";
    if (!R.active) blocked = "This restaurant is not available right now.";
    else if (!R.ordering_enabled) blocked = "Online ordering is paused right now. Please ask our staff to take your order.";
    else if (!isDirect && R.require_table_token && !(masterToken && R.allow_master_qr !== false) && !tokenFor(tableInput.value.trim())) {
      blocked = canDirect
        ? "Switch to Self-Pickup or Delivery above to order without scanning a table QR, or scan your table QR."
        : "Please scan the QR code placed on your table (or the restaurant Master QR) to start ordering.";
    }
    notice.textContent = blocked;
    notice.hidden = !blocked;
  }
  syncModeUI();
  tableInput.addEventListener("input", () => { syncModeUI(); refreshButton(); });
  if ($("#directModeBox")) {
    $("#directModeBox").addEventListener("click", (ev) => {
      const mb = ev.target.closest("[data-mode]");
      if (!mb) return;
      orderMode = mb.dataset.mode;
      syncModeUI();
      refreshButton();
    });
  }

  function cleanDigits(v) { return String(v || "").replace(/\D/g, "").slice(0, 10); }
  function renderNameConflict() {
    if (!matchedCustomer || !matchedCustomer.found || !matchedCustomer.name) {
      nameConflictBox.hidden = true; nameConflictBox.innerHTML = ""; return;
    }
    const typed = nameInput.value.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
    const rec = matchedCustomer.name.trim();
    if (!typed || typed.toLowerCase() === rec.toLowerCase()) {
      nameConflictBox.hidden = true; nameConflictBox.innerHTML = ""; return;
    }
    nameConflictBox.hidden = false;
    nameConflictBox.innerHTML = `
      <div class="ncText">We found saved name <b>${esc(rec)}</b> on this number.</div>
      <div class="ncBtns">
        <button type="button" class="ncBtn ${useSavedName ? "active" : ""}" data-nc="keep">Use "${esc(rec)}"</button>
        <button type="button" class="ncBtn ${!useSavedName ? "active" : ""}" data-nc="new">Update to "${esc(typed)}"</button>
      </div>`;
  }
  async function lookupPhone(forceFill) {
    const ph = cleanDigits(phoneInput.value);
    phoneInput.value = ph;
    if (ph.length < 10) {
      matchedCustomer = null;
      retBox.hidden = true; retBox.innerHTML = "";
      renderNameConflict();
      return;
    }
    try {
      const res = await rpc("v8_lookup_customer_by_phone", { p_restaurant: R.id, p_phone: ph }, { silent: true });
      if (cleanDigits(phoneInput.value) !== ph) return;
      if (res && res.ok && res.found) {
        matchedCustomer = res;
        const pts = num(res.loyalty_points, 0);
        const visits = num(res.visit_count, 0);
        const visTxt = visits > 0 ? ` (${visits} visits)` : "";
        const ptBadge = res.loyalty_enabled ? ` &middot; <span class="ptsPill"><i class="fa-solid fa-star"></i> ${pts} pts</span>` : "";
        retBox.innerHTML = `<i class="fa-solid fa-user-check"></i> Welcome back, <b>${esc(res.name)}</b>${visTxt}${ptBadge}`;
        retBox.hidden = false;
        const curName = nameInput.value.trim();
        if (!curName || forceFill) {
          nameInput.value = res.name;
          useSavedName = true;
        } else if (curName.toLowerCase() !== String(res.name || "").trim().toLowerCase()) {
          useSavedName = false;
        }
        renderNameConflict();
      } else {
        matchedCustomer = { found: false, loyalty_points: 0 };
        retBox.innerHTML = (R.loyalty_enabled || R.has_pro)
          ? `<i class="fa-solid fa-sparkles"></i> Rewards enabled! ${R.loyalty_enabled ? "You will earn loyalty points &amp; unlock coupons on this number." : "Your number unlocks promo coupons."}`
          : `<i class="fa-solid fa-sparkles"></i> Mobile saved for order &amp; bill updates.`;
        retBox.hidden = false;
        renderNameConflict();
      }
    } catch (_) {}
  }
  phoneInput.addEventListener("input", () => {
    const prev = cleanDigits(phoneInput.value);
    if (phoneInput.value !== prev) phoneInput.value = prev;
    if (prev.length === 10) lookupPhone(!nameInput.value.trim());
    else { matchedCustomer = null; retBox.hidden = true; renderNameConflict(); }
  });
  nameInput.addEventListener("input", () => {
    useSavedName = false;
    renderNameConflict();
  });
  nameConflictBox.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-nc]");
    if (!b || !matchedCustomer) return;
    if (b.dataset.nc === "keep") {
      useSavedName = true;
      nameInput.value = matchedCustomer.name;
    } else {
      useSavedName = false;
    }
    renderNameConflict();
  });
  if (saved.phone && saved.phone.length === 10) lookupPhone(!saved.name);

  function showErr(msg) { errBox.textContent = msg || ""; }
  refreshButton();

  function finishCheckin(name, phone, updateName, loyPts, table, token, mode, addr, isMaster) {
    Guest.update((o) => {
      const sameTable = o.table === table && !["PICKUP", "DELIVERY"].includes(table) && ["dine_in", "takeaway"].includes(o.orderType) && ["dine_in", "takeaway"].includes(mode);
      if (o.table !== table || (!sameTable && o.orderType !== mode)) { o.cart = []; o.coupon = ""; o.couponDiscount = 0; }
      o.name = name; o.phone = phone; o.updateName = updateName;
      o.loyaltyPoints = loyPts;
      o.orderType = mode || "dine_in";
      o.deliveryAddress = addr || "";
      if (!phone) { o.coupon = ""; o.couponDiscount = 0; }
      o.table = table; o.token = token; o.isMaster = !!isMaster;
    });
    goTo("menu.html");
  }

  $("#occContinueBtn").addEventListener("click", () => {
    if (!pendingJoin) return;
    finishCheckin(pendingJoin.name, pendingJoin.phone, pendingJoin.updateName, pendingJoin.loyPts, pendingJoin.table, pendingJoin.token, "dine_in", "", pendingJoin.isMaster);
  });
  $("#occExitBtn").addEventListener("click", () => {
    pendingJoin = null;
    occBox.hidden = true;
    form.hidden = false;
    if (!qrTable) { tableInput.value = ""; tableInput.focus(); }
    showErr("Exited. Please check your table number or ask our staff.");
  });

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (busy || blocked) return;
    const isDirect = orderMode === "pickup" || orderMode === "delivery";
    const rawPhone = cleanDigits(phoneInput.value);
    if (isDirect && rawPhone.length < 10) return showErr("Enter your 10-digit mobile number for Pickup / Delivery updates.");
    if (rawPhone.length > 0 && rawPhone.length < 10) return showErr("Enter all 10 digits of your mobile number, or leave it blank.");
    const typedName = nameInput.value.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
    const recName = matchedCustomer && matchedCustomer.found ? String(matchedCustomer.name || "").trim() : "";
    const keepOld = !!(recName && useSavedName);
    const name = keepOld ? recName : typedName;
    const updateName = !keepOld;
    const loyPts = matchedCustomer && matchedCustomer.found ? num(matchedCustomer.loyalty_points, 0) : 0;
    const addr = orderMode === "delivery" && $("#deliveryAddress") ? $("#deliveryAddress").value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 250) : "";
    if (orderMode === "delivery" && addr.length < 8) return showErr("Please enter your delivery address (flat/house no., street & landmark).");
    const table = isDirect ? orderMode.toUpperCase() : tableInput.value.trim();
    if (!name) return showErr("Please enter your name.");
    if (!isDirect && !TABLE_RE.test(table)) return showErr("Please enter a valid table number.");
    const origBtnHtml = btn.innerHTML;
    busy = true; showErr(""); refreshButton();
    try {
      if (isDirect) {
        finishCheckin(name, rawPhone, updateName, loyPts, table, "", orderMode, addr, false);
        return;
      }
      const token = tokenFor(table);
      const isMasterFlag = !qrTable && !qrToken && (!!masterToken || (saved.isMaster && token && token === saved.token));
      const st = await rpc("get_table_status", { p_restaurant: R.id, p_table: table, p_token: token || null });
      if (!st || !st.valid) {
        showErr(R.require_table_token ? "This table or QR link is not valid. Please check the table number or scan again." : "We could not find that table. Please check the number.");
        return;
      }
      if (st.occupied) {
        pendingJoin = { name, phone: rawPhone, updateName, loyPts, table, token, isMaster: isMasterFlag };
        $("#occTitle").textContent = `Table ${table} already has an active order`;
        $("#occSummary").textContent = `${st.item_count} item(s) across ${st.rounds} round(s) · Running bill: ${money(st.total)}`;
        $("#occItems").innerHTML = (st.items || []).slice(0, 8).map((i) => `<li>${esc(i.qty)} &times; ${esc(i.name)}</li>`).join("");
        form.hidden = true;
        occBox.hidden = false;
        return;
      }
      finishCheckin(name, rawPhone, updateName, loyPts, table, token, "dine_in", "", isMasterFlag);
    } catch (e) {
      showErr(e.message || "Something went wrong. Please try again.");
    } finally {
      busy = false;
      btn.innerHTML = origBtnHtml;
      refreshButton();
    }
  });
})();
