"use strict";
/* Checkout: shows the cart priced by the server, lets the guest adjust it, and sends ONLY item ids and
   quantities. The database re-prices everything, so the amounts shown here are an estimate. */
(async function () {
  initClient("guest");
  if (typeof DgcLoader !== "undefined") DgcLoader.boot("Preparing Order Review...");
  if (!(await bootRestaurant())) { if (typeof DgcLoader !== "undefined") DgcLoader.clear(); return; }
  applyThemePreset(R.theme_color || "gold");
  let guest = await requireGuest();
  if (!guest) { if (typeof DgcLoader !== "undefined") DgcLoader.clear(); return; }
  let isDirectMode = guest.orderType === "pickup" || guest.orderType === "delivery";
  if (isDirectMode && R.direct_order_enabled === false) {
    if (guest.table && !["PICKUP", "DELIVERY"].includes(guest.table)) {
      guest = Guest.update((o) => { o.orderType = "dine_in"; });
      isDirectMode = false;
    } else {
      goTo("index.html");
      return;
    }
  }
  if (!isDirectMode && R.takeaway_enabled === false && guest.orderType === "takeaway") {
    guest = Guest.update((o) => { o.orderType = "dine_in"; });
  }

  let MENU = [], busy = false, validatingCoupon = false;
  const itemsEl = $("#cartItems"), notice = $("#notice"), errBox = $("#formError"), btn = $("#placeOrderButton");
  const phoneInp = $("#coPhoneInput"), cpInput = $("#couponInput"), cpMsg = $("#couponMsg");
  const captchaBox = $("#captchaBox");
  const sessionPromise = getSession();
  let captchaPromise = null;
  sessionPromise.then((sess) => {
    if (sess) { if (captchaBox) captchaBox.hidden = true; }
    else if (captchaBox) { captchaPromise = Captcha.render(captchaBox, () => {}); }
  });

  $("#coRestName").textContent = R.name;
  $("#coRestTag").textContent = R.tagline || "Review & Confirm Order";
  applyRestLogo($("#coRestLogo"), $("#coLogoIcon"), R.logo);

  $("#customerName").textContent = guest.name;
  if ($("#tableTypeLbl")) $("#tableTypeLbl").textContent = isDirectMode ? "Order Mode" : "Table";
  $("#tableNumber").textContent = guest.orderType === "delivery" ? "Delivery" : guest.orderType === "pickup" ? "Self-Pickup" : guest.table;
  if ($("#coPhoneOptTag")) $("#coPhoneOptTag").textContent = isDirectMode ? "(Required)" : "(Optional)";
  if (guest.phone) phoneInp.value = guest.phone;

  const noTaxRegime = R.tax_regime === "composition" || R.tax_regime === "unregistered";
  $("#gstLabel").textContent = noTaxRegime ? "GST (Exempt / Composition)" : "GST (" + (R.tax_regime === "regular_5" ? 5 : num(R.gst, 5)) + "%)";
  const otypeBox = $("#orderTypeBox");
  if (otypeBox) otypeBox.hidden = isDirectMode || R.takeaway_enabled === false;
  const addrBox = $("#directAddrBox"), addrInput = $("#coDeliveryAddress");
  if (addrBox && addrInput) {
    addrBox.hidden = guest.orderType !== "delivery";
    if (guest.deliveryAddress) addrInput.value = guest.deliveryAddress;
    addrInput.addEventListener("input", () => {
      Guest.update((o) => { o.deliveryAddress = addrInput.value.slice(0, 250); });
    });
  }
  if ($("#payCardTitle") && $("#payCardBody")) {
    if (isDirectMode) {
      $("#payCardTitle").textContent = guest.orderType === "delivery" ? "Pay on Delivery (Cash / UPI QR)" : "Pay on Pickup at Counter";
      $("#payCardBody").textContent = "Zero middleman fees — pay via Cash or Counter UPI QR when collecting or receiving your order.";
    } else if (!R.loyalty_enabled) {
      $("#payCardBody").textContent = "Enjoy your meal first & pay at the counter (Cash / UPI / Card).";
    }
  }

  function say(msg) { notice.textContent = msg; notice.hidden = !msg; }
  function showErr(msg) { errBox.textContent = msg || ""; }
  function cleanPhone(v) { return String(v || "").replace(/\D/g, "").slice(0, 10); }

  function renderLoyaltyAndCouponUI(netFood) {
    const g = Guest.get();
    const hasPhone = g.phone && g.phone.length === 10;
    const ban = $("#coLoyaltyBanner");
    if (ban) {
      if (hasPhone && R.loyalty_enabled) {
        const pts = num(g.loyaltyPoints, 0);
        const val = pts * num(R.loyalty_point_value, 1);
        ban.innerHTML = pts > 0
          ? `<i class="fa-solid fa-star"></i> You have <b>${pts} loyalty points</b> (${esc(money(val))} value) &middot; Show this at counter to redeem via WhatsApp OTP.`
          : `<i class="fa-solid fa-star"></i> Earn <b>${num(R.loyalty_earn_per_100, 5)} pts / ₹100</b> paid when settling at counter.`;
        ban.hidden = false;
      } else if (!hasPhone && (R.loyalty_enabled || R.has_pro)) {
        ban.innerHTML = `<i class="fa-solid fa-circle-info"></i> Enter your 10-digit mobile above to ${R.loyalty_enabled ? "participate in loyalty rewards &amp; apply promo coupons" : "apply promo coupons"}.`;
        ban.hidden = false;
      } else {
        ban.hidden = true;
      }
    }

    const cpCard = $("#couponCard");
    if (!R.has_pro) {
      if (cpCard) cpCard.hidden = true;
      if (g.coupon || g.couponDiscount) Guest.update((o) => { o.coupon = ""; o.couponDiscount = 0; });
      return;
    }
    if (cpCard) cpCard.hidden = false;
    const applyBtn = $("#applyCouponBtn"), entryRow = $("#couponEntryRow"), appRow = $("#appliedCouponRow");
    if (!hasPhone) {
      entryRow.hidden = false;
      appRow.hidden = true;
      cpInput.disabled = true;
      applyBtn.disabled = true;
      cpMsg.textContent = "Add your 10-digit mobile number above to unlock & apply promo coupons.";
      cpMsg.className = "couponMsg muted";
      if (g.coupon) Guest.update((o) => { o.coupon = ""; o.couponDiscount = 0; });
    } else if (g.coupon && g.couponDiscount > 0) {
      entryRow.hidden = true;
      appRow.hidden = false;
      $("#appliedCouponCode").textContent = g.coupon;
      $("#appliedCouponAmt").textContent = money(g.couponDiscount);
      cpMsg.textContent = "";
    } else {
      entryRow.hidden = false;
      appRow.hidden = true;
      cpInput.disabled = false;
      applyBtn.disabled = validatingCoupon || netFood <= 0;
    }
  }

  function render() {
    const g = Guest.get();
    const lines = buildLines(g.cart, MENU).filter((l) => l.available);
    if (lines.length === 0) {
      itemsEl.innerHTML = '<div class="empty">Your cart is empty.</div>';
      $("#checkoutBody").hidden = true;
      $("#upsellBox").hidden = true;
      return;
    }
    $("#checkoutBody").hidden = false;
    itemsEl.innerHTML = lines.map((l) => {
      const old = l.base > l.price ? `<s>${esc(money(l.base))}</s> ` : "";
      return `<div class="cartItem" data-key="${esc(l.key)}">
        <div class="itemInfo"><div class="itemName"><span class="vegDot ${l.veg ? "v" : "nv"}"><span></span></span> ${esc(l.name)}</div><div class="itemPrice">${old}${esc(money(l.price))} each</div></div>
        <div class="itemRight">
          <div class="stepper"><button type="button" data-action="dec" data-key="${esc(l.key)}" aria-label="Remove one">&minus;</button><span>${l.qty}</span><button type="button" data-action="inc" data-key="${esc(l.key)}" aria-label="Add one">+</button></div>
          <div class="lineTotal">${esc(money(l.price * l.qty))}</div>
          <button type="button" class="linkBtn" data-action="remove" data-key="${esc(l.key)}">Remove</button>
        </div></div>`;
    }).join("");

    const inCart = new Set(lines.map((l) => l.id));
    const upsells = MENU.filter((m) => m.available && m.is_upsell && !inCart.has(m.id)).slice(0, 4);
    const ubox = $("#upsellBox");
    if (ubox) {
      if (upsells.length) {
        ubox.innerHTML = `<div class="upsellTitle"><i class="fa-solid fa-sparkles"></i> Complete your meal <span>Pairings picked for you</span></div><div class="upsellRow">` +
          upsells.map((u) => {
            const img = safeImageUrl(u.image_url) || DEFAULT_IMAGE;
            return `<div class="upsellCard">
              <img class="uImg" src="${esc(img)}" alt="" decoding="async" referrerpolicy="no-referrer">
              <div class="uMeta">
                <div class="uName"><span class="vegDot ${u.veg ? "v" : "nv"}"><span></span></span> ${esc(u.name)}</div>
                <div class="uPrice">${num(u.base_price) > num(u.price) ? `<del>${esc(money(u.base_price))}</del> ` : ""}${esc(money(u.price))}</div>
              </div>
              <button type="button" class="addBtn small" data-upsell="${esc(u.id)}">+ Add</button>
            </div>`;
          }).join("") + `</div>`;
        ubox.hidden = false;
      } else { ubox.hidden = true; }
    }

    $$(".otBtn").forEach((b) => b.classList.toggle("active", b.dataset.otype === (g.orderType || "dine_in")));

    const baseNet = lines.reduce((s, l) => s + l.price * l.qty, 0);
    renderLoyaltyAndCouponUI(baseNet);

    const t = calcTotals(lines, R.gst, {
      couponDiscount: g.couponDiscount,
      orderType: g.orderType,
      pkgType: R.packaging_charge_type,
      pkgAmt: R.packaging_charge,
      svcPct: R.service_charge_percent,
      taxRegime: R.tax_regime
    });
    $("#subtotal").textContent = money(t.subtotal);
    $("#discRow").hidden = t.discount <= 0;
    $("#discount").textContent = "- " + money(t.discount);
    $("#cpRow").hidden = t.couponDiscount <= 0;
    $("#cpLabel").textContent = g.coupon ? `Coupon (${g.coupon})` : "Coupon Discount";
    $("#couponDisc").textContent = "- " + money(t.couponDiscount);
    $("#pkgRow").hidden = t.packaging <= 0;
    $("#pkgCharge").textContent = money(t.packaging);
    $("#svcRow").hidden = t.serviceCharge <= 0;
    $("#svcCharge").textContent = money(t.serviceCharge);
    const rates = new Set(lines.map((l) => effectiveGstRate(l.gstRate, R.tax_regime, R.gst)));
    if (!noTaxRegime && (t.packaging > 0 || t.serviceCharge > 0)) {
      rates.add(R.tax_regime === "specified_18" ? 18 : R.tax_regime === "regular_5" ? 5 : num(R.gst, 5));
    }
    $("#gstLabel").textContent = noTaxRegime ? "GST (Exempt / Composition)"
      : rates.size > 1 ? "GST (CGST + SGST)"
      : `GST (${[...rates][0]}%)`;
    $("#taxableRow").hidden = (t.discount <= 0 && t.couponDiscount <= 0 && t.packaging <= 0 && t.serviceCharge <= 0);
    $("#taxableVal").textContent = money(t.taxable);
    $("#gst").textContent = money(t.gst);
    $("#roRow").hidden = Math.abs(t.roundOff) < 0.005;
    $("#roundOff").textContent = (t.roundOff > 0 ? "+" : "") + money(t.roundOff);
    $("#grandTotal").textContent = money(t.total);
  }

  let cpSeq = 0;
  async function revalidateCouponIfPresent() {
    const seq = ++cpSeq;
    const g = Guest.get();
    if (!g.coupon) return;
    if (!R.has_pro || !g.phone || g.phone.length < 10) {
      Guest.update((o) => { o.coupon = ""; o.couponDiscount = 0; });
      return;
    }
    const lines = buildLines(g.cart, MENU).filter((l) => l.available);
    const net = lines.reduce((s, l) => s + l.price * l.qty, 0);
    if (net <= 0) {
      Guest.update((o) => { o.coupon = ""; o.couponDiscount = 0; });
      return;
    }
    validatingCoupon = true;
    try {
      const res = await rpc("v8_validate_coupon", { p_restaurant: R.id, p_code: g.coupon, p_subtotal: net, p_phone: g.phone });
      if (seq !== cpSeq) return;
      if (res && res.ok) {
        Guest.update((o) => { o.coupon = res.code; o.couponDiscount = num(res.discount, 0); });
      } else {
        Guest.update((o) => { o.coupon = ""; o.couponDiscount = 0; });
        if (res && res.pro_required) {
          if ($("#couponCard")) $("#couponCard").hidden = true;
          cpMsg.textContent = "";
        } else {
          cpMsg.textContent = (res && res.message) || "Coupon no longer applies to this cart.";
          cpMsg.className = "couponMsg err";
        }
      }
    } catch (_) {}
    finally {
      if (seq === cpSeq) validatingCoupon = false;
    }
  }

  async function loadMenu() {
    try {
      const data = await rpc("get_menu", { p_restaurant: R.id });
      MENU = Array.isArray(data) ? data : [];
      const removed = Guest.removeMissing(new Set(MENU.filter((m) => m.available).map((m) => m.id)), MENU);
      if (removed > 0) say("Some items are no longer available and were removed from your cart.");
      await revalidateCouponIfPresent();
    } catch (e) {
      if (e.code === "42501" || e.code === "PGRST301") { goTo("index.html"); return false; }
      itemsEl.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
      $("#checkoutBody").hidden = true;
      $("#upsellBox").hidden = true;
      return false;
    }
    render();
    return true;
  }

  phoneInp.addEventListener("input", async () => {
    const digits = cleanPhone(phoneInp.value);
    if (phoneInp.value !== digits) phoneInp.value = digits;
    const prevPhone = Guest.get().phone;
    if (digits.length === 10) {
      Guest.update((o) => { o.phone = digits; });
      cpMsg.textContent = "";
      render();
      if (digits !== prevPhone && Guest.get().coupon) {
        await revalidateCouponIfPresent();
        render();
      }
      let pts = 0;
      try {
        const res = await rpc("v8_lookup_customer_by_phone", { p_restaurant: R.id, p_phone: digits });
        if (res && res.ok && res.found) pts = num(res.loyalty_points, 0);
      } catch (_) {}
      if (cleanPhone(phoneInp.value) === digits) {
        Guest.update((o) => { o.phone = digits; o.loyaltyPoints = pts; });
        render();
      }
    } else if (prevPhone) {
      Guest.update((o) => { o.phone = ""; o.loyaltyPoints = 0; o.coupon = ""; o.couponDiscount = 0; });
      render();
    }
  });

  $("#applyCouponBtn").addEventListener("click", async () => {
    if (validatingCoupon) return;
    const g = Guest.get();
    if (!g.phone || g.phone.length < 10) {
      cpMsg.textContent = "Please enter a valid 10-digit mobile number above first.";
      cpMsg.className = "couponMsg err";
      phoneInp.focus();
      return;
    }
    const code = cpInput.value.trim().toUpperCase();
    if (!code) { cpMsg.textContent = "Enter a coupon code."; cpMsg.className = "couponMsg err"; return; }
    const lines = buildLines(g.cart, MENU).filter((l) => l.available);
    const net = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const seq = ++cpSeq;
    validatingCoupon = true; $("#applyCouponBtn").disabled = true; cpMsg.textContent = "Checking..."; cpMsg.className = "couponMsg muted";
    try {
      const res = await rpc("v8_validate_coupon", { p_restaurant: R.id, p_code: code, p_subtotal: net, p_phone: g.phone });
      if (seq !== cpSeq) return;
      if (!res || !res.ok) {
        if (res && res.pro_required) {
          R.has_pro = false;
          if ($("#couponCard")) $("#couponCard").hidden = true;
          cpMsg.textContent = "";
          showToast("Promo coupons are not active at this restaurant right now.", "info");
        } else {
          cpMsg.textContent = (res && res.message) || "Invalid coupon.";
          cpMsg.className = "couponMsg err";
        }
        return;
      }
      Guest.update((o) => { o.coupon = res.code; o.couponDiscount = num(res.discount, 0); });
      cpInput.value = "";
      render();
      showToast(res.message || "Coupon applied!", "success");
    } catch (e) {
      if (seq !== cpSeq) return;
      cpMsg.textContent = e.message || "Could not validate coupon.";
      cpMsg.className = "couponMsg err";
    } finally {
      if (seq === cpSeq) {
        validatingCoupon = false;
        render();
      }
    }
  });
  $("#removeCouponBtn").addEventListener("click", () => {
    Guest.update((o) => { o.coupon = ""; o.couponDiscount = 0; });
    cpMsg.textContent = "";
    render();
  });

  itemsEl.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-action]");
    if (!b) return;
    const k = b.dataset.key, a = b.dataset.action;
    const curLines = buildLines(Guest.get().cart, MENU);
    const ln = curLines.find((x) => x.key === k);
    if (!ln) return;
    if (a === "inc") Guest.setQty(ln.id, ln.qty + 1, ln.variant, ln.modifier, ln.addons);
    else if (a === "dec") Guest.setQty(ln.id, ln.qty - 1, ln.variant, ln.modifier, ln.addons);
    else if (a === "remove") Guest.setQty(ln.id, 0, ln.variant, ln.modifier, ln.addons);
    render();
    await revalidateCouponIfPresent();
    render();
  });
  document.addEventListener("click", async (ev) => {
    const ot = ev.target.closest("[data-otype]");
    if (ot) {
      Guest.update((o) => { o.orderType = ot.dataset.otype === "takeaway" ? "takeaway" : "dine_in"; });
      render(); return;
    }
    const u = ev.target.closest("[data-upsell]");
    if (u) {
      const before = Guest.count();
      Guest.add(u.dataset.upsell, "full");
      render();
      await revalidateCouponIfPresent();
      render();
      if (Guest.count() > before) showToast("Added to order", "success", 1800);
      else showToast("Cart limit reached (max 20 per dish or 40 items).", "info", 2200);
    }
  });
  document.addEventListener("click", (ev) => {
    if (ev.target.closest('[data-action="back"]')) goTo("menu.html");
  });

  btn.addEventListener("click", async () => {
    if (busy || validatingCoupon) return;
    const phoneDigits = cleanPhone(phoneInp.value);
    if (phoneDigits.length > 0 && phoneDigits.length < 10) {
      showErr("Enter all 10 digits of your mobile number, or leave it blank.");
      phoneInp.focus();
      return;
    }
    const g = Guest.get();
    const isDirect = g.orderType === "pickup" || g.orderType === "delivery";
    if (isDirect && phoneDigits.length < 10) {
      showErr("10-digit mobile number is required for Pickup / Delivery orders.");
      phoneInp.focus();
      return;
    }
    const delAddr = g.orderType === "delivery" && $("#coDeliveryAddress")
      ? $("#coDeliveryAddress").value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 250) : "";
    if (g.orderType === "delivery" && delAddr.length < 8) {
      showErr("Enter your full delivery address (at least 8 characters).");
      if ($("#coDeliveryAddress")) $("#coDeliveryAddress").focus();
      return;
    }
    const lines = buildLines(g.cart, MENU).filter((l) => l.available);
    if (lines.length === 0) { goTo("menu.html"); return; }
    if (g.coupon && !g.phone) {
      showErr("Mobile number is required when a coupon is applied.");
      return;
    }
    const notes = $("#orderNotes").value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 150);
    Guest.update((o) => { o.phone = phoneDigits; if (g.orderType === "delivery") o.deliveryAddress = delAddr; });

    /* the same request id is reused for retries (no duplicate orders); a changed cart gets a new one */
    const sig = JSON.stringify([g.cart.map((i) => [i.id, i.variant || "full", i.modifier || "", i.addons || [], i.qty]), notes, g.table, phoneDigits, g.orderType, g.coupon, delAddr]);
    let rid = g.rid;
    if (!rid || g.ridSig !== sig) { rid = uuid(); Guest.update((o) => { o.rid = rid; o.ridSig = sig; }); }

    busy = true; btn.disabled = true; btn.textContent = "Placing order..."; showErr("");
    let navigated = false;
    try {
      if (captchaBox && !captchaBox.hidden) {
        const rendered = captchaPromise ? await captchaPromise : false;
        if (!rendered) {
          captchaPromise = Captcha.render(captchaBox, () => {});
          await captchaPromise;
        }
      }
      await ensureGuestSession(captchaPromise, () => { btn.textContent = "Verifying..."; });
      btn.textContent = "Placing order...";
      const order = await rpc("place_order", {
        p_restaurant: R.id, p_request_id: rid, p_customer_name: g.name, p_table: g.table,
        p_table_token: g.token || null,
        p_items: lines.map((i) => ({ id: i.id, variant: i.variant || "full", modifier: i.modifier || "", addons: i.addons || [], qty: i.qty })),
        p_notes: notes,
        p_phone: phoneDigits || "", p_update_customer_name: g.updateName !== false,
        p_order_type: g.orderType || "dine_in", p_coupon_code: R.has_pro ? (g.coupon || "") : "",
        p_delivery_address: delAddr
      });
      Guest.update((o) => {
        o.cart = []; o.rid = ""; o.ridSig = ""; o.coupon = ""; o.couponDiscount = 0;
        o.orders = [{ id: order.id, no: order.order_no }].concat(o.orders.filter((x) => x.id !== order.id)).slice(0, 10);
        o.last = order.id;
      });
      navigated = true;
      goTo("success.html");
    } catch (e) {
      showErr(e.message);
      if (e.code === "42501" || e.code === "PGRST301") { setTimeout(() => goTo("index.html"), 1500); }
      else if (/not available|cart|menu|coupon/i.test(e.message)) { await loadMenu(); }
    } finally {
      if (!navigated) {
        busy = false; btn.disabled = false; btn.textContent = "Place Order";
      }
    }
  });

  window.addEventListener("pageshow", (ev) => { if (ev.persisted) loadMenu(); });
  if (typeof attachImageFallback === "function") attachImageFallback($("#upsellBox"));
  try {
    await loadMenu();
  } finally {
    if (typeof DgcLoader !== "undefined") DgcLoader.clear();
  }
})();
