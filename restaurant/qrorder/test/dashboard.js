"use strict";
/* =============================================================================
   dashboard.js - restaurant staff / admin console.
   Every number, permission and status rule comes from the database (RLS + functions). This file only
   draws screens and sends requests. Every value placed into HTML goes through esc().
   ============================================================================= */

const S = {
  rid: "", role: "", email: "", page: "", started: false, expiring: false, suspended: false,
  orders: [], tables: [], menu: [], links: null, seenOrderIds: new Set(), firstOrderLoad: true,
  orderQuery: "", orderTable: "", orderTypeFilter: "", histDate: "", histOrders: [], histQuery: "", histType: "", menuQuery: "", menuCat: "", menuFilter: "",
  report: null, reportRange: null, team: [], sound: localStorage.getItem("dgc:sound") !== "off",
  busy: new Set(), refreshing: false, rtConnected: false, rtState: "reconnecting", rtWasLost: false, syncFailed: false, rtReconnectT: null, clockT: null
};
const isAdmin = () => S.role === "admin" || S.role === "owner" || S.role === "chain_owner";
const isKitchenOnly = () => S.role === "kitchen";
const canBill = () => !isKitchenOnly();
const RETENTION = () => (R && R.retention_days !== undefined && R.retention_days !== null) ? num(R.retention_days, 0) : num(CONFIG.RETENTION_DAYS_FALLBACK, 0);
const isAccountPro = () => {
  if (window.V8 && typeof window.V8.hasPro === "function") return !!window.V8.hasPro();
  if (typeof R !== "undefined" && R) {
    if (typeof R.has_pro === "boolean") return R.has_pro;
    const tier = String(R.plan_tier || "").toLowerCase();
    if (tier === "growth" || tier === "chain") return true;
    if (R.pro_trial_until) {
      const todayIst = typeof businessDateNow === "function" ? businessDateNow() : new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      if (String(R.pro_trial_until) >= todayIst) return true;
    }
  }
  return false;
};

/* ---------------------------------------------------------------- loader, errors ---- */

function expire() {
  if (S.expiring) return;
  S.expiring = true;
  showToast("Your session has ended. Please sign in again.", "error", 3000);
  setTimeout(() => LoginUI.signOut(), 1500);
}
function suspend(message) {
  S.suspended = true;
  const b = $("#banner"); b.textContent = message; b.hidden = false;
}
function handle(e) {
  if (!e) return;
  if (e.code === "42501" || e.code === "PGRST301") { expire(); return; }
  if (/suspended/i.test(e.message || "")) { suspend(e.message); return; }
  showToast(e.message || "Something went wrong.", "error", 4500);
}
/* run an async action; returns true when it finished without an error */
async function run(fn, opts) {
  opts = opts || {};
  if (opts.loader) showLoader(opts.loader);
  try { await fn(); return true; }
  catch (e) { handle(e); return false; }
  finally { if (opts.loader) hideLoader(); }
}

/* ----------------------------------------------------------------------- printing ---- */
function billHtml(o) {
  const w = (R && R.printer_width) || 58, items = Array.isArray(o.cart) ? o.cart : [];
  const sub = num(o.subtotal), disc = num(o.discount), cpDisc = num(o.coupon_discount), loyDisc = num(o.loyalty_discount), manDisc = num(o.manual_discount);
  const pkg = num(o.packaging_charge), svc = num(o.service_charge), gst = num(o.gst), ro = num(o.round_off), total = num(o.total);
  const regime = o.tax_regime_snapshot || R.tax_regime || "regular_5";
  const net = o.taxable_value !== undefined && o.taxable_value !== null && num(o.taxable_value) >= 0 && (o.fy_invoice_no || cpDisc > 0 || loyDisc > 0 || manDisc > 0 || o.is_nc)
    ? num(o.taxable_value) : Math.max(0, sub - disc - cpDisc - loyDisc - manDisc + pkg + svc);
  const slabs = typeof gstSlabRows === "function" ? gstSlabRows(o, regime, R.gst) : [];
  let taxRows = "";
  if (gst > 0) {
    if (slabs.length > 1) {
      taxRows = slabs.map((s) => R.gstin
        ? `<tr><td>CGST @${s.rate / 2}% (on ${esc(money(s.taxable))})</td><td class="r">${esc(money(s.cgst))}</td></tr><tr><td>SGST @${s.rate / 2}%</td><td class="r">${esc(money(s.sgst))}</td></tr>`
        : `<tr><td>GST @${s.rate}% (on ${esc(money(s.taxable))})</td><td class="r">${esc(money(s.tax))}</td></tr>`).join("");
    } else {
      const rate = slabs.length === 1 ? slabs[0].rate : (net > 0 ? Math.round(gst / net * 10000) / 100 : num(R.gst));
      if (R.gstin) {
        const cgst = num(o.cgst) > 0 ? num(o.cgst) : Math.round(gst * 100 / 2) / 100;
        const sgst = num(o.sgst) > 0 ? num(o.sgst) : Math.round((gst - cgst) * 100) / 100;
        taxRows = `<tr><td>CGST @${rate / 2}%</td><td class="r">${esc(money(cgst))}</td></tr><tr><td>SGST @${rate / 2}%</td><td class="r">${esc(money(sgst))}</td></tr>`;
      } else {
        taxRows = `<tr><td>GST @${rate}%</td><td class="r">${esc(money(gst))}</td></tr>`;
      }
    }
  }
  const rows = items.map((i) => {
    const qty = num(i.qty ?? i.quantity, 1);
    const unitRate = num(i.original_price ?? i.price);
    const amt = unitRate * qty;
    return `<tr><td class="itemCol">${esc(i.name)}</td><td class="r">${esc(qty)}</td><td class="r">${esc(unitRate.toFixed(2))}</td><td class="r">${esc(amt.toFixed(2))}</td></tr>`;
  }).join("");
  const inv = o._offlinePending ? ("SYNC-PENDING · " + (o.order_no || "OFF")) : (o.fy_invoice_no || o.invoice_no || o.order_no);
  const hasAdj = disc > 0 || cpDisc > 0 || loyDisc > 0 || manDisc > 0 || pkg > 0 || svc > 0;
  const reprints = num(o.bill_reprints, 0);
  const title = o._offlinePending ? "PROVISIONAL OFFLINE BILL (SYNC PENDING)" : o._offlineSettledPending ? "OFFLINE SETTLEMENT SLIP (SYNC PENDING)" : !(o.fy_invoice_no || o.payment_status === "Paid" || o.payment_status === "Credit" || o.payment_status === "NC") ? "PROVISIONAL BILL" : regime === "composition" ? "BILL OF SUPPLY" : regime === "unregistered" ? "CASH MEMO" : "TAX INVOICE";
  const body = `${reprints > 1 ? `<div class="c b">*** DUPLICATE COPY (#${reprints}) ***</div>` : ""}<div class="c b big">${esc(R.name)}</div>${R.address ? `<div class="c">${esc(R.address)}</div>` : ""}${R.phone ? `<div class="c">Ph: ${esc(R.phone)}</div>` : ""}${R.gstin ? `<div class="c">GSTIN: ${esc(R.gstin)}</div>` : ""}${R.fssai_no ? `<div class="c">FSSAI: ${esc(R.fssai_no)}</div>` : ""}<div class="c b">${title}</div>
<div class="hr"></div>
<div>Invoice: ${esc(inv)}</div><div>Order: ${esc(o.order_no)}</div><div>Date: ${esc(fmtStamp(o.created_at))}</div><div>${o.order_type === "delivery" ? "Type: Delivery" : o.order_type === "pickup" ? "Type: Self-Pickup" : o.order_type === "takeaway" ? "Type: Takeaway" : "Table: " + esc(o.table_number)}</div><div>Guest: ${esc(o.customer_name)}${o.customer_phone ? " (" + esc(o.customer_phone) + ")" : ""}</div>${o.delivery_address ? `<div>Address: ${esc(o.delivery_address)}</div>` : ""}${o.customer_gstin ? `<div>Buyer GSTIN: ${esc(o.customer_gstin)}${o.customer_legal_name ? " (" + esc(o.customer_legal_name) + ")" : ""}</div>` : ""}${R.state ? `<div>POS (Sec 12(4)): ${esc(R.state)}</div>` : ""}
<div class="hr"></div>
<table><tr><th class="itemCol">Item (SAC)</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amt</th></tr>${rows}</table>
<div class="hr"></div>
<table><tr><td>Subtotal</td><td class="r">${esc(money(sub))}</td></tr>${disc > 0 ? `<tr><td>Menu Offers</td><td class="r">-${esc(money(disc))}</td></tr>` : ""}${cpDisc > 0 ? `<tr><td>Coupon (${esc(o.coupon_code || "PROMO")})</td><td class="r">-${esc(money(cpDisc))}</td></tr>` : ""}${loyDisc > 0 ? `<tr><td>Loyalty (${num(o.loyalty_points_used, 0)} pts)</td><td class="r">-${esc(money(loyDisc))}</td></tr>` : ""}${manDisc > 0 ? `<tr><td>Counter Disc${o.manual_discount_reason ? " (" + esc(o.manual_discount_reason) + ")" : ""}</td><td class="r">-${esc(money(manDisc))}</td></tr>` : ""}${pkg > 0 ? `<tr><td>Packaging</td><td class="r">${esc(money(pkg))}</td></tr>` : ""}${svc > 0 ? `<tr><td>Service Charge</td><td class="r">${esc(money(svc))}</td></tr>` : ""}${hasAdj && !o.is_nc ? `<tr><td>Taxable Value</td><td class="r">${esc(money(net))}</td></tr>` : ""}${taxRows}${Math.abs(ro) >= 0.005 ? `<tr><td>Round off</td><td class="r">${esc((ro > 0 ? "+" : "") + ro.toFixed(2))}</td></tr>` : ""}
<tr class="b big"><td>TOTAL</td><td class="r">${o.is_nc ? "₹0.00 (NC)" : esc(money(total))}</td></tr></table>
<div class="hr"></div>
<div>Payment: ${o.payment_status === "Paid" ? "Paid (" + esc(o.payment_mode || "") + ")" : o.payment_status === "Credit" ? "Credit (Khata)" : o.payment_status === "NC" ? "Complimentary (NC)" : "Unpaid"}</div>
<div class="hr"></div><div class="c">Thank you! Visit again.</div>`;
  return docHtml("Bill " + inv, PRINT_CSS(w), body);
}
function kotHtml(o) {
  const w = (R && R.printer_width) || 58, items = Array.isArray(o.cart) ? o.cart : [];
  const stations = new Map();
  let totalQty = 0;
  items.forEach((i) => {
    const st = String(i.kot_station || "Kitchen").trim() || "Kitchen";
    totalQty += num(i.qty ?? i.quantity, 1);
    if (!stations.has(st)) stations.set(st, []);
    stations.get(st).push(i);
  });
  const multiSt = stations.size > 1;
  const rowsHtml = Array.from(stations.entries()).map(([st, list], idx) =>
    (multiSt ? `<tr><td colspan="2" class="kotStationHdr" style="${idx === 0 ? "border-top:none;padding-top:2px;" : ""}">[ ${esc(st.toUpperCase())} ]</td></tr>` : "") +
    list.map((i) => {
      const q = num(i.qty ?? i.quantity, 1);
      return `<tr><td class="b big kotQtyCol">${esc(q)}x</td><td class="b big kotItemCol">${esc(i.name)}</td></tr>`;
    }).join("")
  ).join("");
  const modeHdr = o.order_type === "delivery" ? "DELIVERY" : o.order_type === "pickup" ? "PICKUP" : o.order_type === "takeaway" ? "TAKEAWAY" : "TABLE " + esc(o.table_number);
  const body = `<div class="c b big">KITCHEN ORDER</div><div class="c b big">${esc(o.kot_no)}${multiSt ? "" : " (" + esc(Array.from(stations.keys())[0] || "Kitchen") + ")"}</div><div class="hr"></div>
<div class="kotMode">${modeHdr}</div>
<table class="kotMeta">
  <tr><td>Order:</td><td>${esc(o.order_no)}</td></tr>
  <tr><td>Date:</td><td>${esc(fmtStamp(o.created_at))}</td></tr>
  <tr><td>Guest:</td><td>${esc(o.customer_name)}</td></tr>
  ${o.placed_by_name ? `<tr><td>By:</td><td>${esc(o.placed_by_name)}</td></tr>` : ""}
</table>
<div class="hr"></div>
<table class="kotTbl"><thead><tr><th class="kotQtyCol">Qty</th><th class="kotItemCol">Item</th></tr></thead><tbody>${rowsHtml}</tbody></table>
<div class="hr"></div>
<div class="b">Total Items: ${esc(totalQty)}</div>
${o.notes ? `<div class="note"><b>NOTES:</b> ${esc(o.notes)}</div>` : ""}`;
  return docHtml("KOT " + o.kot_no, PRINT_CSS(w), body);
}

/* QR links ---------------------------------------------------------------------------- */
function tableLink(table, token) {
  const u = new URL("index.html", location.href);
  u.search = "";
  u.searchParams.set("restaurant", R.slug);
  u.searchParams.set("table", table);
  if (token) u.searchParams.set("k", token);
  return u.href;
}
async function loadLinks(force) {
  if (!S.links || force) S.links = await rpc("admin_table_links", { p_restaurant: S.rid });
  return S.links;
}
function safeQrSvg(text, opts) {
  try { return QR.svg(text, opts); }
  catch (_) { return '<div class="muted small" style="padding:12px;border:1px dashed #cbd5e1;border-radius:8px;">QR link is too long to encode safely.</div>'; }
}
function qrSheetHtml(links) {
  const cards = links.map((l) => `<div class="card"><div class="n">${esc(R.name)}</div><div class="t">Table ${esc(l.table)}</div>${safeQrSvg(tableLink(l.table, l.token), { border: 2 })}<div class="s">Scan to view the menu &amp; order</div></div>`).join("");
  const css = `@page{margin:10mm}body{font-family:system-ui,sans-serif;margin:0}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm}
.card{border:1px solid #000;border-radius:6px;padding:6mm;text-align:center;break-inside:avoid}.n{font-weight:700;font-size:14px}.t{font-size:22px;font-weight:700;margin:4px 0}
.card svg{width:100%;height:auto;display:block;margin:4px auto}.s{font-size:12px}`;
  return docHtml("QR codes", css, `<div class="grid">${cards}</div>`);
}

/* ---------------------------------------------------------------- data loaders ---- */
async function q(promise, opts) {
  const endAuto = (typeof DgcLoader !== "undefined" && !(opts && opts.silent))
    ? DgcLoader.beginAuto((opts && opts.label) || "Loading Data...")
    : () => {};
  try {
    const { data, error } = await promise;
    if (error) {
      const code = (typeof isNetworkErr === "function" && isNetworkErr(error)) ? "NETWORK" : (error.code || "");
      throw new AppError(friendlyError(error), code, error);
    }
    return data;
  } finally {
    endAuto();
  }
}
const naturalCompare = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
const ACTIVE_STATUSES = ["Pending", "Preparing", "Ready", "Served"];
const findOrder = (id) => S.orders.find((o) => o.id === id) || S.histOrders.find((o) => o.id === id) || null;
/* Consolidate all active unpaid orders on a table into a single unified bill preview */
function consolidatedTableBill(o) {
  if (!o || (o.order_type || "dine_in") !== "dine_in" || !ACTIVE_STATUSES.includes(o.status) || o.payment_status !== "Unpaid" || o.split_locked) return o;
  const group = S.orders.filter((x) => x.table_number === o.table_number && (x.order_type || "dine_in") === "dine_in" && ACTIVE_STATUSES.includes(x.status) && x.payment_status === "Unpaid" && !x.split_locked)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  if (group.length <= 1) return o;
  const map = new Map();
  let sub = 0, disc = 0, cpDisc = 0, loyPts = 0, loyDisc = 0, manDisc = 0, pkg = 0, svc = 0, taxVal = 0, gst = 0, cgst = 0, sgst = 0, igst = 0, ro = 0, tot = 0;
  const coupons = [];
  group.forEach((ord) => {
    sub += num(ord.subtotal); disc += num(ord.discount); cpDisc += num(ord.coupon_discount);
    loyPts += num(ord.loyalty_points_used, 0); loyDisc += num(ord.loyalty_discount); manDisc += num(ord.manual_discount);
    pkg += num(ord.packaging_charge); svc += num(ord.service_charge); taxVal += num(ord.taxable_value);
    gst += num(ord.gst); cgst += num(ord.cgst); sgst += num(ord.sgst); igst += num(ord.igst); ro += num(ord.round_off); tot += num(ord.total);
    if (ord.coupon_code) coupons.push(ord.coupon_code);
    (ord.cart || []).forEach((it) => {
      const qty = num(it.qty ?? it.quantity, 1);
      const price = num(it.price);
      const orig = num(it.original_price ?? it.price);
      const veg = it.veg !== false;
      const gstRateLine = it.gst_rate ?? "";
      const sac = it.sac_code || "996331";
      const stn = it.kot_station || "Kitchen";
      const addonKey = Array.isArray(it.addons) ? it.addons.map((a) => (typeof a === "string" ? a : a.name || "")).sort().join(",") : "";
      const k = `${it.id || it.name}__${it.variant || "full"}__${it.modifier || ""}__${addonKey}__${price.toFixed(2)}__${orig.toFixed(2)}__${veg}__${gstRateLine}__${sac}__${stn}`;
      if (map.has(k)) {
        const ex = map.get(k);
        ex.qty += qty;
        delete ex.total;
      } else {
        const line = Object.assign({}, it, { qty, price, original_price: orig });
        delete line.total;
        map.set(k, line);
      }
    });
  });
  const master = group.find((x) => x.status === "Served") || group[0];
  const mergedCart = Array.from(map.values()).sort((a, b) => {
    const na = String(a.name || ""), nb = String(b.name || "");
    return na.toLowerCase().localeCompare(nb.toLowerCase()) || na.localeCompare(nb) || (num(a.price) - num(b.price)) || (num(a.original_price ?? a.price) - num(b.original_price ?? b.price));
  });
  const pickLatest = (fn, preferLoy) => {
    const ordered = [...group].sort((a, b) => {
      if (preferLoy) {
        const la = num(a.loyalty_points_used, 0) > 0 ? 1 : 0;
        const lb = num(b.loyalty_points_used, 0) > 0 ? 1 : 0;
        if (lb !== la) return lb - la;
      }
      return new Date(b.created_at) - new Date(a.created_at);
    });
    for (const x of ordered) {
      const val = fn(x);
      if (val) return val;
    }
    return "";
  };
  const subR = Math.round(sub * 100) / 100, discR = Math.round(disc * 100) / 100;
  const cpR = Math.round(cpDisc * 100) / 100, loyR = Math.round(loyDisc * 100) / 100, manR = Math.round(manDisc * 100) / 100;
  const pkgR = Math.round(pkg * 100) / 100;
  let svcR = Math.round(svc * 100) / 100, taxValR = Math.round(taxVal * 100) / 100, gstR = Math.round(gst * 100) / 100;
  let cgstR = Math.round(cgst * 100) / 100, sgstR = Math.round(sgst * 100) / 100, igstR = Math.round(igst * 100) / 100, roR = Math.round(ro * 100) / 100, totR = Math.round(tot * 100) / 100;
  if (typeof calcTotals === "function" && mergedCart.length > 0) {
    const tLines = mergedCart.map((it) => ({
      qty: num(it.qty ?? it.quantity, 1),
      base: num(it.original_price ?? it.price, 0),
      price: num(it.price, 0),
      gstRate: it.gst_rate
    }));
    const netPreSvc = Math.max(0, subR - discR - cpR - loyR - manR);
    const inferredSvcPct = netPreSvc > 0 && svcR > 0 ? (svcR * 100) / netPreSvc : 0;
    const svcPctOpt = (typeof R !== "undefined" && R && num(R.service_charge_percent, 0) > 0 && svcR > 0) ? num(R.service_charge_percent, 0) : inferredSvcPct;
    const sim = calcTotals(tLines, num(typeof R !== "undefined" && R ? R.gst : 5, 5), {
      couponDiscount: cpR,
      loyaltyDiscount: loyR,
      manualDiscount: manR,
      orderType: master.order_type || "dine_in",
      pkgType: pkgR > 0 ? "flat" : "none",
      pkgAmt: pkgR,
      svcPct: svcPctOpt,
      taxRegime: master.tax_regime_snapshot || (typeof R !== "undefined" && R ? R.tax_regime : "regular_5") || "regular_5"
    });
    svcR = sim.serviceCharge;
    taxValR = sim.taxable;
    gstR = sim.gst;
    if (igstR > 0) {
      cgstR = 0;
      sgstR = 0;
      igstR = gstR;
    } else {
      cgstR = Math.round((gstR * 100) / 2) / 100;
      sgstR = Math.round((gstR - cgstR) * 100) / 100;
      igstR = 0;
    }
    roR = sim.roundOff;
    totR = sim.total;
  }
  return Object.assign({}, master, {
    order_no: group.map((x) => x.order_no).join(", "),
    coupon_code: coupons.join(", "),
    bill_reprints: Math.max(...group.map((x) => num(x.bill_reprints, 0)), num(o.bill_reprints, 0)),
    customer_id: pickLatest((x) => x.customer_id, true) || master.customer_id || null,
    customer_phone: pickLatest((x) => String(x.customer_phone || "").trim(), true) || master.customer_phone || "",
    customer_gstin: pickLatest((x) => String(x.customer_gstin || "").trim(), false) || master.customer_gstin || "",
    customer_legal_name: pickLatest((x) => String(x.customer_legal_name || "").trim(), false) || master.customer_legal_name || "",
    delivery_address: pickLatest((x) => String(x.delivery_address || "").trim(), false) || master.delivery_address || "",
    cart: mergedCart,
    subtotal: subR,
    discount: discR,
    coupon_discount: cpR,
    loyalty_points_used: loyPts,
    loyalty_discount: loyR,
    manual_discount: manR,
    packaging_charge: pkgR,
    service_charge: svcR,
    taxable_value: taxValR,
    gst: gstR,
    cgst: cgstR,
    sgst: sgstR,
    igst: igstR,
    round_off: roR,
    total: totR
  });
}

async function mergeOfflineOrders() {
  if (!S.rid || !window.DigiConvoSync) return;
  const existingIds = new Set(S.orders.map((o) => o.id));
  let offlineStatuses = {};
  if (typeof window.DigiConvoSync.cacheGet === "function") {
    offlineStatuses = (await window.DigiConvoSync.cacheGet("offline_statuses:" + S.rid).catch(() => null)) || {};
  }
  S.orders.forEach((o) => {
    if (offlineStatuses[o.id]) o.status = offlineStatuses[o.id];
  });
  let offlineSettled = {};
  if (typeof window.DigiConvoSync.cacheGet === "function") {
    offlineSettled = (await window.DigiConvoSync.cacheGet("offline_settled:" + S.rid).catch(() => null)) || {};
  }
  S.orders.forEach((o) => {
    if (offlineSettled[o.id] && o.payment_status === "Unpaid") {
      Object.assign(o, offlineSettled[o.id], { _offlineSettledPending: true });
    }
  });
  if (typeof window.DigiConvoSync.listQueue === "function") {
    const qItems = await window.DigiConvoSync.listQueue().catch(() => []);
    qItems.forEach((item) => {
      if (item && item.offlineOrder && item.offlineOrder.restaurant_id === S.rid && !existingIds.has(item.offlineOrder.id)) {
        const clone = Object.assign({}, item.offlineOrder);
        if (offlineStatuses[clone.id]) clone.status = offlineStatuses[clone.id];
        S.orders.unshift(clone);
        existingIds.add(clone.id);
      }
    });
  }
}
async function loadOrders() {
  let data;
  const canCache = window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function";
  try {
    data = await rpc("staff_orders", { p_restaurant: S.rid });
    if (window.DigiConvoSync && typeof window.DigiConvoSync.cacheSet === "function") {
      window.DigiConvoSync.cacheSet("orders:" + S.rid, Array.isArray(data) ? data : []).catch(() => {});
      window.DigiConvoSync.cacheSet("offline_statuses:" + S.rid, {}).catch(() => {});
      window.DigiConvoSync.cacheSet("offline_settled:" + S.rid, {}).catch(() => {});
    }
  } catch (e) {
    const isNet = typeof isNetworkErr === "function" ? isNetworkErr(e) : e.code === "NETWORK";
    if (!isNet || !canCache) throw e;
    const cached = await window.DigiConvoSync.cacheGet("orders:" + S.rid).catch(() => null);
    if (!Array.isArray(cached)) throw e;
    data = cached;
    setNet(false);
  }
  S.orders = Array.isArray(data) ? data : [];
  await mergeOfflineOrders();
  detectNewOrders();
  const pending = S.orders.filter((o) => o.status === "Pending").length, b = $("#navOrdersBadge");
  b.textContent = pending; b.hidden = pending === 0;
}
async function loadTables() {
  let data;
  const canCache = window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function";
  try {
    data = await q(sb.from("tables").select("table_number,status,current_order_id,section").eq("restaurant_id", S.rid));
    if (window.DigiConvoSync && typeof window.DigiConvoSync.cacheSet === "function") {
      window.DigiConvoSync.cacheSet("tables:" + S.rid, Array.isArray(data) ? data : []).catch(() => {});
    }
  } catch (e) {
    const isNet = typeof isNetworkErr === "function" ? isNetworkErr(e) : e.code === "NETWORK";
    if (!isNet || !canCache) throw e;
    const cached = await window.DigiConvoSync.cacheGet("tables:" + S.rid).catch(() => null);
    if (!Array.isArray(cached)) throw e;
    data = cached;
    setNet(false);
  }
  S.tables = (data || []).sort((a, b) => naturalCompare(a.table_number, b.table_number));
}

/* new-order alarm: compares order ids (the old code compared a counter that never rang for the first order of the day) */
let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx.state === "running";
  } catch (_) { return false; }
}
["pointerdown", "keydown", "touchstart"].forEach((evName) => {
  document.addEventListener(evName, () => { unlockAudio(); }, { once: true, passive: true });
});
function playChime() {
  if (!S.sound) return;
  unlockAudio();
  if (!audioCtx || audioCtx.state !== "running") return;
  [[880, 0], [1175, 0.18]].forEach(([freq, delay]) => {
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(), t0 = audioCtx.currentTime + delay;
    osc.type = "sine"; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0); gain.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
    osc.connect(gain); gain.connect(audioCtx.destination); osc.start(t0); osc.stop(t0 + 0.3);
  });
}
function playDelayChime() {
  if (!S.sound) return;
  unlockAudio();
  if (!audioCtx || audioCtx.state !== "running") return;
  [[660, 0], [523, 0.2], [660, 0.42]].forEach(([freq, delay]) => {
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(), t0 = audioCtx.currentTime + delay;
    osc.type = "triangle"; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0); gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    osc.connect(gain); gain.connect(audioCtx.destination); osc.start(t0); osc.stop(t0 + 0.25);
  });
}
function detectNewOrders() {
  const fresh = S.orders.filter((o) => o.status === "Pending" && !S.seenOrderIds.has(o.id));
  if (S.seenOrderIds.size > 5000) S.seenOrderIds = new Set(S.orders.map((o) => o.id));
  else S.orders.forEach((o) => S.seenOrderIds.add(o.id));
  if (S.firstOrderLoad) { S.firstOrderLoad = false; return; }
  if (fresh.length) {
    playChime();
    const fo = fresh[0];
    const where = fo.order_type === "delivery" ? "Delivery" : fo.order_type === "pickup" ? "Self-Pickup" : fo.order_type === "takeaway" ? "Takeaway" : `Table ${fo.table_number}`;
    showToast(`New order ${fo.order_no} (${where})` + (fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ""), "success", 6000);
  }
}

/* ------------------------------------------------------------------ live refresh ---- */
function currentSyncState() {
  if ((typeof navigator !== "undefined" && navigator.onLine === false) || S.syncFailed) return "offline";
  return S.rtConnected ? "connected" : "reconnecting";
}
function updateSyncUi() {
  S.rtState = currentSyncState();
  const n = $("#netState");
  if (n) n.hidden = S.rtState !== "offline";
  if (window.V8 && typeof window.V8.syncKdsConnection === "function") window.V8.syncKdsConnection();
}
function setNet(ok) {
  S.syncFailed = !ok;
  updateSyncUi();
}
async function refreshLive() {
  if (S.suspended || S.expiring) return;
  if (S.refreshing) { S.refreshQueued = true; return; }
  if (typeof navigator !== "undefined" && navigator.onLine === false) { setNet(false); return; }
  S.refreshing = true;
  const doSync = async () => {
    await Promise.all([loadOrders(), loadTables()]);
    setNet(true);
    renderLive();
    if (S.page === "dashboard" && isAdmin()) await loadDashboard();
  };
  try {
    if (typeof DgcLoader !== "undefined" && typeof DgcLoader.runSilent === "function") await DgcLoader.runSilent(doSync);
    else await doSync();
  } catch (e) {
    if (e.code === "NETWORK" || (typeof navigator !== "undefined" && navigator.onLine === false)) setNet(false);
    else if (e.code === "42501" || e.code === "PGRST301" || /suspended/i.test(e.message)) handle(e);
    else updateSyncUi();
  } finally {
    S.refreshing = false;
    if (S.refreshQueued && !S.suspended && !S.expiring) {
      S.refreshQueued = false;
      setTimeout(() => refreshLive(), 50);
    }
  }
}
const refreshSoon = debounce(refreshLive, 400);
function renderLive() {
  if (S.page === "orders") renderBoard();
  else if (S.page === "tables") renderTableCards();
  else if (S.page === "v8pos" && window.V8 && typeof window.V8.syncPosTables === "function") window.V8.syncPosTables();
  else if (S.page === "v8kds" && window.V8 && typeof window.V8.renderKdsPage === "function") window.V8.renderKdsPage({ useCache: true });
  else if (S.page === "v8gst" && window.V8 && typeof window.V8.renderGstPage === "function") {
    const dlgOpen = typeof Dialog !== "undefined" && Dialog.isOpen && Dialog.isOpen();
    const ae = document.activeElement;
    const editingGst = ae && ae.closest && ae.closest("#v8gst input, #v8gst select, #v8gst textarea");
    if (!dlgOpen && !editingGst) window.V8.renderGstPage({ useCache: true, liveTick: true });
  }
}

/* --------------------------------------------------------------------- orders page ---- */
const COLUMNS = [
  { key: "Pending",   title: "New Orders",     sub: "Waiting to accept",   cls: "pendingColor" },
  { key: "Preparing", title: "Cooking",        sub: "In the kitchen",      cls: "preparingColor" },
  { key: "Ready",     title: "Ready",          sub: "Pick up & serve",     cls: "readyColor" },
  { key: "Served",    title: "Served · Open",  sub: "Dining / unpaid",     cls: "servedColor" },
  { key: "Done",      title: "Finished",       sub: "Paid or cancelled",   cls: "completedColor" }
];
function channelInfo(t) {
  switch (t) {
    case "delivery": return { key: "delivery", cls: "chBadge chDelivery", label: "Delivery" };
    case "pickup": return { key: "pickup", cls: "chBadge chPickup", label: "Online Pickup" };
    case "takeaway": return { key: "takeaway", cls: "chBadge chTakeaway", label: "Takeaway" };
    default: return { key: "dine_in", cls: "chBadge chDine", label: "Dine-In" };
  }
}
function channelBadge(o) {
  const c = channelInfo(o && o.order_type);
  return `<span class="${c.cls}">${c.label}</span>`;
}
function orderMatches(o) {
  if (S.orderTable && o.table_number !== S.orderTable) return false;
  if (S.orderTypeFilter) {
    const ot = o.order_type || "dine_in";
    if (S.orderTypeFilter === "takeaway" ? (ot !== "takeaway" && ot !== "pickup") : ot !== S.orderTypeFilter) return false;
  }
  const term = S.orderQuery.trim().toLowerCase();
  if (!term) return true;
  return [o.order_no, o.invoice_no, o.fy_invoice_no, o.customer_name, o.table_number, o.order_type].concat((o.cart || []).map((i) => i.name)).join(" ").toLowerCase().includes(term);
}
function priority(o) {
  if (o.status === "Completed" || o.status === "Cancelled") return { cls: "priorityFresh", text: "Done" };
  if (o.status === "Served") return { cls: "priorityFresh", text: "Eating" };
  const m = Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000));
  if (m < 10) return { cls: "priorityFresh", text: m === 0 ? "Just now" : m + " min" };
  return m < 20 ? { cls: "priorityAttention", text: m + " min · Hurry" } : { cls: "priorityUrgent", text: m + " min · Late" };
}
function statusButtons(o) {
  const id = esc(o.id);
  const unpaid = o.payment_status === "Unpaid";
  const cancel = canBill() && unpaid ? `<button class="cancelBtn" type="button" data-action="cancel" data-id="${id}">Cancel</button>` : "";
  const go = (status, cls, label) => `<button class="${cls}" type="button" data-action="status" data-status="${status}" data-id="${id}">${label}</button>`;
  switch (o.status) {
    case "Pending":   return `<div class="btnRow">${cancel}${go("Preparing", "prepareBtn", "Start Cooking")}</div>`;
    case "Preparing": return `<div class="btnRow">${cancel}${go("Ready", "readyBtn", "Ready")}</div>`;
    case "Ready":     return `<div class="btnRow">${cancel}${go("Served", "serveBtn", unpaid ? "Serve" : "Handover & Complete")}</div>`;
    case "Served":    return !unpaid ? `<span class="statusBadge statusCompleted">${o.is_nc ? "Complimentary (NC)" : o.payment_status === "Credit" ? "Khata (Credit)" : "Paid - " + esc(o.payment_mode || "")}</span>` : canBill() ? `<button class="payBtn" type="button" data-action="pay" data-id="${id}">Collect / Settle Bill</button>` : `<span class="statusBadge statusServed">Served</span>`;
    case "Completed": return `<span class="statusBadge statusCompleted">${o.is_nc ? "Complimentary (NC)" : o.payment_status === "Credit" ? "Khata (Credit)" : "Paid - " + esc(o.payment_mode || "")}</span>`;
    default:          return `<span class="statusBadge statusCancelled">Cancelled</span>${o.cancel_reason ? `<div class="muted">${esc(o.cancel_reason)}</div>` : ""}`;
  }
}
function orderCard(o) {
  const p = priority(o), id = esc(o.id);
  const ago = o.status === "Completed" || o.status === "Cancelled" ? fmtTime(o.created_at) : o.status === "Served" ? "At table" : timeAgo(o.created_at);
  const metaTags = [];
  if (o.staff_placed && o.placed_by_name) metaTags.push("By " + esc(o.placed_by_name));
  if (o.coupon_code) metaTags.push("Coupon: " + esc(o.coupon_code));
  if (num(o.loyalty_discount) > 0) metaTags.push("Loyalty -" + esc(money(o.loyalty_discount)));
  if (num(o.manual_discount) > 0) metaTags.push("Discount -" + esc(money(o.manual_discount)));
  const isActive = ACTIVE_STATUSES.includes(o.status) && o.payment_status === "Unpaid";
  const proPill = !isAccountPro() ? '<span class="proBadge">PRO</span>' : "";
  const opsHtml = `<div class="kdsOpsRow">
    <button class="kotBtn" type="button" data-action="kot" data-id="${id}">KOT</button>
    ${canBill() ? `<button class="billBtn" type="button" data-action="bill" data-id="${id}">Bill</button>` : ""}
    ${isActive && canBill() ? `<button type="button" data-action="edit-order" data-id="${id}">Edit${proPill}</button>` : ""}
    ${isActive && canBill() && (o.order_type || "dine_in") === "dine_in" ? `<button type="button" data-action="transfer-table" data-id="${id}">Transfer${proPill}</button>` : ""}
    ${isActive && canBill() && !o.split_locked ? `<button type="button" data-action="split-bill" data-id="${id}">Split${proPill}</button>` : ""}
  </div>`;
  const placeTxt = o.order_type === "delivery" ? "Delivery" : o.order_type === "pickup" ? "Online Pickup" : o.order_type === "takeaway" ? "Takeaway Counter" : `Table ${esc(o.table_number)}`;
  const stCls = o.status === "Pending" ? "stage-pending"
    : o.status === "Preparing" ? "stage-preparing"
    : o.status === "Ready" ? "stage-ready"
    : o.status === "Served" ? "stage-served"
    : o.status === "Cancelled" ? "stage-cancelled"
    : "stage-done";
  const payCls = o.payment_status === "Paid" ? "is-paid" : o.payment_status === "Credit" ? "is-credit" : "is-unpaid";
  const payLabel = o.is_nc ? "Complimentary" : o.payment_status === "Credit" ? "Credit (Khata)" : o.payment_status === "Paid" ? "Paid" : "Unpaid";
  const mins = Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000));
  const slaColor = mins >= 20 ? "#ef4444" : mins >= 10 ? "#f59e0b" : "#10b981";
  const isDelayed = (o.status === "Pending" || o.status === "Preparing") && mins >= 20;
  const itemQty = (o.cart || []).reduce((s, i) => s + num(i.qty ?? i.quantity, 1), 0);
  const slaHtml = (o.status === "Pending" || o.status === "Preparing")
    ? `<div class="ordSlaBar" title="Waiting time: ${mins} min"><div class="ordSlaFill" style="width:${Math.min(100, Math.max(12, mins * 4))}%;background:${slaColor};"></div></div>` : "";
  return `<div class="kdsItem ${stCls}${isDelayed ? " is-delayed" : ""}">
    <div class="kdsHead"><b>${o.status === "Pending" ? '<span class="stagePulseDot"></span>' : ""}${esc(o.order_no)}</b><div class="kdsHeadBadges">${(o._offlinePending || o._offlineSettledPending) ? '<span class="v8Pill" style="background:#fef3c7;color:#92400e;">Offline · Sync Pending</span>' : ""}${channelBadge(o)}<span class="${p.cls}">${esc(p.text)}</span></div></div>
    ${slaHtml}
    <div class="kdsMeta">Guest: ${esc(o.customer_name)}${o.customer_phone ? " &middot; " + esc(o.customer_phone) : ""}</div><div><b>${placeTxt}</b> &middot; ${esc(fmtDateTime(o.created_at))}${o.status !== "Completed" && o.status !== "Cancelled" ? ` <span class="muted small">(${esc(ago)})</span>` : ""}</div>
    ${o.delivery_address ? `<div class="muted small">Addr: ${esc(o.delivery_address)}</div>` : ""}
    <div class="kdsHead"><div class="price">${esc(money(o.total))} <span class="itemCntPill">${itemQty} ${itemQty === 1 ? "item" : "items"}</span></div><div class="payTag ${payCls}">${payLabel}</div></div>
    ${metaTags.length ? `<div class="muted small">${metaTags.join(" &middot; ")}</div>` : ""}
    <hr>${(o.cart || []).map((i) => `<div class="ordItemRow"><span class="ordItemQty">${esc(i.qty ?? i.quantity ?? 1)} &times;</span><span class="ordItemName">${esc(i.name)}</span></div>`).join("")}
    ${o.notes ? `<div class="notesBox"><b>Notes:</b> ${esc(o.notes)}</div>` : ""}
    <hr>${opsHtml}
    <div class="mt10">${statusButtons(o)}</div></div>`;
}
function renderBoard() {
  const board = $("#kdsBoard");
  if (!board) return;
  const cols = { Pending: [], Preparing: [], Ready: [], Served: [], Done: [] };
  S.orders.filter(orderMatches).forEach((o) => (cols[o.status] || cols.Done).push(o));
  const byTime = (a, b) => new Date(a.created_at) - new Date(b.created_at);
  ["Pending", "Preparing", "Ready", "Served"].forEach((k) => cols[k].sort(byTime));
  cols.Done.sort((a, b) => byTime(b, a));
  const stageBar = $("#stageFilterBar");
  const focus = S.orderStage || "";
  if (stageBar) {
    const totalShown = cols.Pending.length + cols.Preparing.length + cols.Ready.length + cols.Served.length + cols.Done.length;
    const pills = [
      ["", "All Stages", totalShown],
      ["Pending", "New", cols.Pending.length],
      ["Preparing", "Cooking", cols.Preparing.length],
      ["Ready", "Ready", cols.Ready.length],
      ["Served", "Open Bills", cols.Served.length],
      ["Done", "Finished", cols.Done.length]
    ];
    stageBar.innerHTML = `<div class="stagePills">${pills.map(([k, lbl, cnt]) =>
      `<button type="button" class="stagePillBtn ${focus === k ? "active" : ""}" data-action="stage-filter" data-stage-filter="${k}">${esc(lbl)} <span class="stagePillCount">${cnt}</span></button>`
    ).join("")}</div>`;
  }
  const shownCols = focus ? COLUMNS.filter((c) => c.key === focus) : COLUMNS;
  board.classList.toggle("singleFocus", Boolean(focus));
  board.innerHTML = shownCols.map((c) => `<div class="kdsColumn stageCol-${c.key}"><div class="kdsTitle ${c.cls}"><div>${esc(c.title)}<span class="kdsSubHint">${esc(c.sub)}</span></div><span>${cols[c.key].length}</span></div><div class="kdsItemGrid">${cols[c.key].map(orderCard).join("") || '<div class="muted center">No orders</div>'}</div></div>`).join("");
  const chip = $("#tableChip");
  if (chip) {
    chip.hidden = !S.orderTable;
    const chipTxt = $("#tableChipText");
    if (chipTxt) chipTxt.textContent = "Table " + S.orderTable;
  }
}
function renderOrdersShell() {
  $("#orders").innerHTML = `<div class="sectionHeader"><h2>Kitchen Orders</h2><div class="headerTools">
    <span class="chipFilter" id="tableChip" hidden><span id="tableChipText"></span> <button type="button" data-action="clear-table" aria-label="Clear table filter">&times;</button></span>
    <select id="orderTypeFilter" data-change="orderTypeFilter" aria-label="Filter orders by channel">
      <option value="">All Order Types</option>
      <option value="dine_in">Dine-In</option>
      <option value="takeaway">Takeaway / Pickup</option>
      <option value="delivery">Delivery</option>
    </select>
    <input id="orderSearch" data-input="orderSearch" placeholder="Search order, guest, table, item" value="${esc(S.orderQuery)}" maxlength="60">
    <button class="primaryButton" type="button" data-action="refresh">Refresh</button></div></div>
    <div class="stageFilterBar" id="stageFilterBar"></div>
    <div class="kdsBoard" id="kdsBoard"></div>`;
  const tf = $("#orderTypeFilter"); if (tf) tf.value = S.orderTypeFilter || "";
  renderBoard();
}

async function setStatus(id, status) {
  if (S.busy.has(id)) return;
  const o = findOrder(id);
  if (!o) return;
  let reason = null;
  if (status === "Cancelled") {
    reason = await Dialog.prompt({ title: "Cancel order " + o.order_no, label: "Reason for cancelling (kept in the activity log)", placeholder: "e.g. Guest left, item out of stock", minLength: 3, maxlength: 200, okText: "Cancel order", danger: true });
    if (!reason) return;
  }
  const saveOfflineStatus = async () => {
    o.status = status;
    if (reason) o.cancel_reason = reason;
    if (window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function" && typeof window.DigiConvoSync.cacheSet === "function") {
      const map = (await window.DigiConvoSync.cacheGet("offline_statuses:" + S.rid).catch(() => null)) || {};
      map[id] = status;
      await window.DigiConvoSync.cacheSet("offline_statuses:" + S.rid, map).catch(() => {});
    }
    renderLive();
  };
  if (String(id).startsWith("offline-") || o._offlinePending) {
    await saveOfflineStatus();
    showToast("Updated locally (pending cloud sync).", "info");
    return;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false && window.DigiConvoSync && typeof window.DigiConvoSync.queueRpc === "function") {
    await window.DigiConvoSync.queueRpc("set_order_status", { p_order: id, p_status: status, p_reason: reason }, "Order " + o.order_no + " -> " + status);
    await saveOfflineStatus();
    showToast("Offline — status change queued & will sync online.", "info");
    return;
  }
  S.busy.add(id);
  let netErr = false;
  const ok = await run(async () => {
    try {
      await rpc("set_order_status", { p_order: id, p_status: status, p_reason: reason });
    } catch (e) {
      if (typeof isNetworkErr === "function" && isNetworkErr(e) && window.DigiConvoSync && typeof window.DigiConvoSync.queueRpc === "function") {
        netErr = true;
        await window.DigiConvoSync.queueRpc("set_order_status", { p_order: id, p_status: status, p_reason: reason }, "Order " + o.order_no + " -> " + status);
        await saveOfflineStatus();
        showToast("Offline — status change queued & will sync online.", "info");
        return;
      }
      throw e;
    }
  });
  S.busy.delete(id);
  if (ok && !netErr) await refreshLive();
}
async function collectPayment(id) {
  if (S.busy.has(id) || !canBill()) return;
  const o = findOrder(id);
  if (!o) return;
  if (window.V8 && typeof window.V8.openSettleDialog === "function") {
    await window.V8.openSettleDialog(o);
    return;
  }
  const tableOpen = (o.order_type || "dine_in") === "dine_in" && !o.split_locked
    ? S.orders.filter((x) => x.table_number === o.table_number && (x.order_type || "dine_in") === "dine_in" && ACTIVE_STATUSES.includes(x.status) && x.payment_status === "Unpaid" && !x.split_locked)
    : [o];
  const unserved = tableOpen.filter((x) => x.status !== "Served");
  let settleAll = false;
  if (unserved.length > 0) {
    const okUnserved = await Dialog.confirm(
      `Table ${o.table_number} still has ${unserved.length} order(s) not marked Served yet (${unserved.map((u) => u.order_no + ": " + u.status).join(", ")}). Merge and collect payment for ALL open orders on Table ${o.table_number} together?`,
      { title: "Unserved orders on Table " + o.table_number, confirmText: "Merge & Collect All" }
    );
    if (!okUnserved) return;
    settleAll = true;
  }
  const billTargets = settleAll ? tableOpen : tableOpen.filter((x) => x.status === "Served" || x.id === o.id);
  const rpcSettleAll = settleAll || billTargets.length > 1;
  const totalAmt = billTargets.reduce((s, x) => s + num(x.total), 0) || num(o.total);
  const canLoy = !!(window.V8 && window.V8.isLoyaltyEnabled && window.V8.isLoyaltyEnabled());
  const btns = [
    { id: "Cash", label: "Cash", kind: "primaryButton" },
    { id: "UPI", label: "UPI", kind: "primaryButton" },
    { id: "Card", label: "Card", kind: "primaryButton" }
  ];
  if (canLoy) btns.push({ id: "loyalty_otp", label: "Redeem Loyalty (OTP)", kind: "secondaryButton" });
  btns.push({ id: "x", label: "Cancel" });
  const mode = await Dialog.open({
    title: `Collect payment - Table ${o.table_number}`,
    body: `<p class="dlgText">Amount to collect${billTargets.length > 1 ? ` (${billTargets.length} merged rounds)` : ""}: <b>${esc(money(totalAmt))}</b></p>${o.customer_phone ? `<p class="dlgText small">Guest Mobile: <b>${esc(o.customer_phone)}</b></p>` : ""}<p class="dlgText">How did the guest pay?</p>`,
    buttons: btns
  });
  if (!mode || mode === "x") return;
  if (mode === "loyalty_otp" && window.V8 && window.V8.openLoyaltyOtpDialog) {
    await window.V8.openLoyaltyOtpDialog({
      orderId: o.id,
      phone: o.customer_phone || "",
      customerName: o.customer_name || "",
      onDone: async () => { await refreshLive(); await collectPayment(id); }
    });
    return;
  }
  S.busy.add(id);
  let payRes = null;
  const ok = await run(async () => { payRes = await rpc("collect_payment", { p_order: id, p_mode: mode, p_settle_all: rpcSettleAll }); });
  S.busy.delete(id);
  if (ok) {
    const ptsMsg = payRes && num(payRes.loyalty_earned) > 0 ? ` · +${num(payRes.loyalty_earned)} loyalty pts` : "";
    showToast(`Payment recorded (${mode})${ptsMsg}`, "success");
    await refreshLive();
  }
}

/* --------------------------------------------------------------- dashboard page ---- */
async function loadDashboard() {
  const d = await rpc("dashboard_summary", { p_restaurant: S.rid });
  renderDashboard(d);
}
function renderDashboard(d) {
  const card = (icon, value, label, tone, sub) => `<div class="statCard ${tone ? "tone-" + tone : ""}"><i class="fa-solid ${icon}"></i><div><h3>${esc(value)}</h3><p>${esc(label)}</p>${sub ? `<small>${esc(sub)}</small>` : ""}</div></div>`;
  const stageCounts = { Pending: 0, Preparing: 0, Ready: 0, Served: 0 };
  (S.orders || []).forEach((o) => { if (o.status in stageCounts) stageCounts[o.status]++; });
  const stageStrip = `<div class="dashStageBar">
    <div class="dashStagePill" data-action="go-stage" data-stage-filter="Pending"><span><span class="stagePulseDot"></span>New Waiting</span><strong style="color:#b45309;">${stageCounts.Pending}</strong></div>
    <div class="dashStagePill" data-action="go-stage" data-stage-filter="Preparing"><span style="color:#0369a1;"><i class="fa-solid fa-fire-burner"></i> Cooking</span><strong style="color:#0284c7;">${stageCounts.Preparing}</strong></div>
    <div class="dashStagePill" data-action="go-stage" data-stage-filter="Ready"><span style="color:#15803d;"><i class="fa-solid fa-bell-concierge"></i> Ready</span><strong style="color:#16a34a;">${stageCounts.Ready}</strong></div>
    <div class="dashStagePill" data-action="go-stage" data-stage-filter="Served"><span style="color:#9a6b2f;"><i class="fa-solid fa-wallet"></i> Open Bills</span><strong style="color:#9a6b2f;">${stageCounts.Served}</strong></div>
  </div>`;
  const recent = (d.recent || []).map((r) => {
    const loc = r.order_type === "delivery" ? "Delivery" : r.order_type === "pickup" ? "Pickup" : r.order_type === "takeaway" ? "Takeaway" : "Table " + esc(r.table_number);
    return `<tr><td><b>${esc(r.order_no)}</b></td><td>${esc(r.customer_name)}</td><td>${loc}</td><td>${esc(money(r.total))}</td><td><span class="statusBadge status${esc(r.status)}">${esc(r.status)}</span></td></tr>`;
  }).join("");
  const topList = Array.isArray(d.top_items) ? d.top_items : [];
  const salesTot = num(d.sales);
  const collPct = salesTot > 0 ? Math.min(100, Math.round((num(d.collected) / salesTot) * 100)) : 0;
  const avgBillToday = num(d.orders) > 0 ? salesTot / num(d.orders) : 0;
  const topMode = [["UPI", num(d.upi)], ["Cash", num(d.cash)], ["Card", num(d.card)]].sort((a, b) => b[1] - a[1])[0];
  const insights = [];
  if (salesTot > 0) insights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-check-double"></i> ${collPct}% of today's bills collected</span>`);
  if (topMode && topMode[1] > 0) insights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-wallet"></i> Top method: ${esc(topMode[0])} (${esc(money(topMode[1]))})</span>`);
  if (avgBillToday > 0) insights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-receipt"></i> Avg bill: ${esc(money(avgBillToday))}</span>`);
  if (topList[0]) insights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-fire"></i> #1 Dish: ${esc(topList[0].name)} (${num(topList[0].qty)} sold)</span>`);
  $("#dashboard").innerHTML = `<div class="sectionHeader"><h2>Today's Snapshot</h2><span class="muted">Business day ${esc(d.date)}</span></div>
    ${stageStrip}
    ${insights.length ? `<div class="dgcInsightBar">${insights.join("")}</div>` : ""}
    <div class="statsGrid">
      ${card("fa-indian-rupee-sign", money(d.sales), "Today's Sales", "green", "All non-cancelled bills")}
      ${card("fa-receipt", d.orders, "Orders Today", "sky")}
      ${card("fa-hand-holding-dollar", money(d.collected), "Money Collected", "green")}
      ${card("fa-hourglass-half", money(d.uncollected), "Unpaid Bills", "amber")}
      ${card("fa-chair", d.occupied_tables + " / " + d.total_tables, "Tables In Use", "amber")}
      ${card("fa-utensils", d.menu_items, "Active Dishes", "violet")}
      ${card("fa-percent", money(d.gst), "GST Included", "sky")}
      ${card("fa-ban", d.cancelled, "Cancelled Orders", "rose")}
    </div>
    <div class="v8AnGrid2">
      <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-chart-pie" style="color:#16a34a"></i> How Guests Paid Today</h3><p>Hover any slice to see exact rupee totals</p></div></div><div id="dashPayChart"></div></div>
      <div class="dgcChartCard"><div class="dgcChartHead"><div><h3><i class="fa-solid fa-fire" style="color:#d97706"></i> Most Ordered Dishes Today</h3><p>Hover bars to see exact plates sold per dish</p></div></div><div id="dashTopChart"></div></div>
    </div>
    <div class="panel mt20"><h3>Latest Orders</h3>${recent ? `<table class="dataTable wide"><tbody>${recent}</tbody></table>` : '<p class="muted">No orders yet today.</p>'}</div>
    <p class="retentionNote"><i class="fa-solid fa-shield-halved"></i> ${RETENTION() > 0 ? `For privacy, orders are deleted automatically after ${RETENTION()} days. Download your reports from the Reports page.` : "Orders and GST invoices are preserved permanently (zero auto-deletion)."}</p>`;
  if (window.Charts) {
    Charts.donut($("#dashPayChart"), [
      { label: "UPI", value: num(d.upi), color: "#16a34a" },
      { label: "Cash", value: num(d.cash), color: "#9a6b2f" },
      { label: "Card", value: num(d.card), color: "#0284c7" },
      { label: "Still Unpaid", value: num(d.uncollected), color: "#d97706" }
    ], { centerLabel: "Total", emptyText: "No settled payments today yet." });
    Charts.bars($("#dashTopChart"), topList.slice(0, 7).map((t) => ({
      label: String(t.name || "").length > 10 ? String(t.name).slice(0, 9) + "…" : String(t.name || ""),
      tipTitle: String(t.name || ""),
      value: num(t.qty),
      extra: t.revenue !== undefined ? money(t.revenue) : "",
      extraLabel: "Sales"
    })), {
      title: "Most Ordered Dishes Today",
      isCount: true,
      valueLabel: "Plates Sold",
      color: "#9a6b2f",
      peakColor: "#d97706",
      peakHint: "#1 Top Seller",
      emptyText: "No dishes sold yet today."
    });
  }
}

/* ----------------------------------------------------------------- tables page ---- */
function renderTablesShell() {
  const secs = [...new Set(S.tables.map((t) => t.section || "Main"))].sort();
  $("#tables").innerHTML = `<div class="sectionHeader"><h2>Tables</h2><div class="headerTools">
    <input id="tableSearch" data-input="tableSearch" placeholder="Search table" maxlength="20">
    <select id="tableSectionFilter" data-change="tableFilter"><option value="">All sections</option>${secs.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}</select>
    <select id="tableFilter" data-change="tableFilter"><option value="">All status</option><option value="Free">Free</option><option value="Occupied">Occupied</option></select>
    <button class="primaryButton" type="button" data-action="refresh">Refresh</button>
    ${canBill() ? `<button class="secondaryButton" type="button" data-action="reservations"><i class="fa-solid fa-calendar-check"></i> Waitlist / Reservations${!isAccountPro() ? '<span class="proBadge">PRO</span>' : ""}</button>` : ""}
    ${isAdmin() ? '<button class="secondaryButton" type="button" data-action="table-add"><i class="fa-solid fa-plus"></i> Add table</button><button class="secondaryButton" type="button" data-action="qr-master"><i class="fa-solid fa-qrcode"></i> Master QR</button><button class="secondaryButton" type="button" data-action="qr-sheet"><i class="fa-solid fa-print"></i> Table QRs</button>' : ""}
    </div></div><div id="tableSummary" class="mb20"></div><div class="tablesGrid" id="tablesGrid"></div>`;
  renderTableCards();
}
function renderTableCards() {
  const grid = $("#tablesGrid");
  if (!grid) return;
  const term = ($("#tableSearch").value || "").trim().toLowerCase(), f = $("#tableFilter").value;
  const secEl = $("#tableSectionFilter"), secF = secEl ? secEl.value : "";
  const list = S.tables.filter((t) => (!term || t.table_number.toLowerCase().includes(term)) && (!f || t.status === f) && (!secF || (t.section || "Main") === secF));
  const free = S.tables.filter((t) => t.status === "Free").length;
  $("#tableSummary").innerHTML = `<span class="tableStatus free">${free} free</span> <span class="tableStatus occupied">${S.tables.length - free} occupied</span> <span class="muted">${S.tables.length} tables</span>`;
  grid.innerHTML = list.map((t) => {
    const open = S.orders.filter((o) => o.table_number === t.table_number && (o.order_type || "dine_in") === "dine_in" && ACTIVE_STATUSES.includes(o.status) && o.payment_status === "Unpaid");
    const cur = S.orders.find((o) => o.id === t.current_order_id) || open[0] || null;
    const tn = esc(t.table_number), sec = esc(t.section || "Main");
    const buttons = [];
    if (t.status === "Occupied" && cur) buttons.push(`<button class="viewBtn" type="button" data-action="view-table" data-table="${tn}">View orders (${open.length})</button>`, `<button class="billBtn" type="button" data-action="bill" data-id="${esc(cur.id)}">Bill</button>`);
    if (t.status === "Occupied" && open.length === 0) buttons.push(`<button class="releaseBtn" type="button" data-action="release" data-table="${tn}">Release table</button>`);
    if (isAdmin()) buttons.push(`<button class="secondaryButton" type="button" data-action="table-section" data-table="${tn}" data-sec="${sec}">Area: ${sec}</button>`, `<button class="secondaryButton" type="button" data-action="table-qr" data-table="${tn}"><i class="fa-solid fa-qrcode"></i> QR code</button>`);
    if (isAdmin() && t.status === "Free") buttons.push(`<button class="releaseBtn" type="button" data-action="table-delete" data-table="${tn}">Delete table</button>`);
    const occCls = t.status === "Occupied" ? "is-occupied" : "is-free";
    const runTot = open.reduce((s, o) => s + num(o.total), 0);
    return `<div class="tableCard ${occCls}"><h2>${tn}</h2><div class="muted small" style="margin-bottom:6px;">${sec}</div><div class="tableStatus ${esc(t.status.toLowerCase())}">${esc(t.status)}</div>
      <div class="tableCustomer">${cur ? esc(cur.customer_name) + (open.length > 1 ? ` · ${open.length} rounds` : "") : "Ready for guests"}</div>
      ${cur ? `<div class="tableAmtBig">${esc(money(runTot))}</div><div class="muted small">Seated ${esc(timeAgo(cur.created_at))}</div>` : '<div class="muted small" style="margin-top:6px;">No active bill</div>'}
      <div class="tableButtons">${buttons.join("")}</div></div>`;
  }).join("") || '<p class="muted">No tables found.</p>';
}
async function addTable() {
  let added = false;
  await Dialog.open({
    title: "Add table", wide: false,
    body: `<div class="formGrid">
      <div><label for="atNum">Table name / number *</label><input id="atNum" maxlength="20" placeholder="e.g. 11 or VIP-1" autocomplete="off"></div>
      <div><label for="atSec">Area / Section</label><input id="atSec" maxlength="30" value="Main" placeholder="e.g. Main, AC, Rooftop" autocomplete="off"></div>
    </div>`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "add", label: "Add table", kind: "primaryButton" }],
    onOpen() { $("#atNum").focus(); },
    async onClick(btn) {
      if (btn !== "add") return;
      const v = $("#atNum").value.trim(), sec = $("#atSec").value.trim() || "Main";
      if (!v) return { error: "Table name is required." };
      try { await rpc("add_table", { p_restaurant: S.rid, p_table: v, p_section: sec }); S.links = null; added = true; }
      catch (e) { return { error: e.message }; }
    }
  });
  if (added) { showToast("Table added", "success"); await refreshLive(); renderTablesShell(); }
}
async function setTableSection(table, currentSec) {
  const sec = await Dialog.prompt({ title: "Table " + table + " Section", label: "Area / Section (e.g. Main, AC, Garden, Rooftop)", value: currentSec || "Main", maxlength: 30 });
  if (!sec) return;
  if (await run(async () => { await rpc("v8_set_table_section", { p_restaurant: S.rid, p_table: table, p_section: sec }); })) {
    showToast("Section updated", "success"); await refreshLive(); renderTablesShell();
  }
}
async function deleteTable(table) {
  if (!(await Dialog.confirm(`Delete table ${table}? Its QR code will stop working.`, { danger: true, confirmText: "Delete table" }))) return;
  if (await run(async () => { await rpc("remove_table", { p_restaurant: S.rid, p_table: table }); S.links = null; })) { showToast("Table deleted", "success"); await refreshLive(); }
}
async function releaseTable(table) {
  if (!(await Dialog.confirm(`Mark table ${table} as free?`))) return;
  if (await run(async () => { await rpc("release_table", { p_restaurant: S.rid, p_table: table }); })) await refreshLive();
}
async function showTableQr(table) {
  let links;
  if (!(await run(async () => { links = await loadLinks(); }, { loader: "Loading..." }))) return;
  const l = links.find((x) => x.table === table);
  if (!l) return;
  const url = tableLink(table, l.token);
  let wantRotate = false;
  await Dialog.open({
    title: "QR code - Table " + table, wide: false,
    body: `<div class="qrBox">${safeQrSvg(url, { border: 2 })}</div><p class="dlgText small">Print it and place it on the table. Guests scan it to order. The code contains a private key for this table.</p><input class="dlgInput" id="qrUrl" readonly value="${esc(url)}">`,
    buttons: [{ id: "copy", label: "Copy link" }, { id: "print", label: "Print", kind: "primaryButton" }, { id: "rotate", label: "Replace key", kind: "dangerButton" }, { id: "close", label: "Close" }],
    async onClick(id) {
      if (id === "copy") { showToast((await copyText(url)) ? "Link copied" : "Could not copy", "info"); return { error: "" }; }
      if (id === "print") { printHtml(qrSheetHtml([{ table, token: l.token }])); return { error: "" }; }
      if (id === "rotate") { wantRotate = true; }
    }
  });
  if (wantRotate) {
    if (!(await Dialog.confirm("Replace this table's key? The old printed QR code will stop working.", { danger: true, confirmText: "Replace key" }))) {
      await showTableQr(table);
      return;
    }
    if (await run(async () => { await rpc("rotate_table_token", { p_restaurant: S.rid, p_table: table }); S.links = null; })) {
      showToast("New key created. Print the new QR code.", "success");
      await showTableQr(table);
    }
  }
}
async function printAllQr() {
  let links;
  if (!(await run(async () => { links = await loadLinks(true); }, { loader: "Preparing QR codes..." }))) return;
  printHtml(qrSheetHtml(links));
}

/* ---------------------------------------------------------------- history page ---- */
function histBounds() { const r = RETENTION(), max = businessDateNow(); return { max, min: r > 0 ? addDays(max, -(r - 1)) : "2020-01-01" }; }
function renderHistoryShell() {
  const b = histBounds();
  if (!S.histDate) S.histDate = b.max;
  $("#history").innerHTML = `<div class="sectionHeader"><h2>Order history</h2><div class="headerTools">
    <button class="secondaryButton" type="button" data-action="hist-prev">&larr;</button>
    <input type="date" id="histDate" data-change="histDate" min="${esc(b.min)}" max="${esc(b.max)}" value="${esc(S.histDate)}">
    <button class="secondaryButton" type="button" data-action="hist-next">&rarr;</button>
    <select id="histType" data-change="histType" aria-label="Filter history by order type">
      <option value="">All Orders</option>
      <option value="dine_in">Dine-In</option>
      <option value="takeaway">Takeaway</option>
      <option value="delivery">Delivery</option>
      <option value="pickup">Online Pickup</option>
    </select>
    <input id="histSearch" data-input="histSearch" placeholder="Search order, guest, phone, table" value="${esc(S.histQuery)}" maxlength="60"></div></div>
    <p class="retentionNote"><i class="fa-solid fa-shield-halved"></i> ${RETENTION() > 0 ? `Orders are kept for ${RETENTION()} days, then deleted automatically.` : "Orders are preserved permanently for GST compliance."}${isAdmin() ? " Export what you need from Reports." : ""}</p>
    <div id="histBody"></div>`;
  const ht = $("#histType"); if (ht) ht.value = S.histType || "";
  renderHistoryBody();
}
function renderHistoryBody() {
  const el = $("#histBody");
  if (!el) return;
  const term = S.histQuery.trim().toLowerCase();
  const ch = S.histType || "";
  const list = S.histOrders.filter((o) => {
    const ot = o.order_type || "dine_in";
    if (ch && ot !== ch) return false;
    if (!term) return true;
    return [o.order_no, o.invoice_no, o.fy_invoice_no, o.customer_name, o.customer_phone, o.table_number, ot].join(" ").toLowerCase().includes(term);
  });
  const countChip = `<div class="muted small mb8">Showing <b>${list.length}</b> of ${S.histOrders.length} orders${ch ? ` (${esc(channelInfo(ch).label)})` : ""}</div>`;
  el.innerHTML = list.length ? countChip + `<table class="dataTable wide"><thead><tr><th>Date &amp; Time</th><th>Order</th><th>Channel</th><th>Guest</th><th>Table / Dest</th><th>Items</th><th class="r">Total</th><th>Status</th><th>Payment</th><th></th></tr></thead><tbody>` +
    list.map((o) => {
      const ot = o.order_type || "dine_in";
      const dest = ot === "dine_in" ? ("T" + esc(o.table_number)) : ot === "delivery" ? esc((o.delivery_address || "Delivery").slice(0, 26)) : "-";
      const payCls = o.payment_status === "Paid" ? "is-paid" : o.payment_status === "Credit" ? "is-credit" : "is-unpaid";
      const payTxt = o.payment_status === "Paid" ? (o.payment_mode || "Paid") : o.payment_status === "Credit" ? "Khata" : o.payment_status === "NC" ? "Free (NC)" : "Unpaid";
      return `<tr><td>${esc(fmtDateTime(o.created_at))}</td><td><b>${esc(o.order_no)}</b>${o.fy_invoice_no ? `<div class="muted small">${esc(o.fy_invoice_no)}</div>` : ""}</td><td>${channelBadge(o)}</td><td>${esc(o.customer_name)}</td><td>${dest}</td><td>${esc((o.cart || []).reduce((s, i) => s + num(i.qty), 0))}</td><td class="r">${esc(money(o.total))}</td><td><span class="statusBadge status${esc(o.status)}">${esc(o.status)}</span></td><td><span class="payTag ${payCls}">${esc(payTxt)}</span></td><td><button class="billBtn" type="button" data-action="bill" data-id="${esc(o.id)}">Bill</button></td></tr>`;
    }).join("") + "</tbody></table>"
    : '<p class="muted">No orders match this date and filter.</p>';
}
async function loadHistory() {
  const data = await rpc("orders_by_date", { p_restaurant: S.rid, p_date: S.histDate });
  S.histOrders = Array.isArray(data) ? data : [];
  renderHistoryBody();
}
function shiftHistory(delta) {
  const b = histBounds(), next = addDays(S.histDate || b.max, delta);
  if (next < b.min || next > b.max) return;
  S.histDate = next; $("#histDate").value = next;
  run(loadHistory);
}

/* ------------------------------------------------------------------- menu page ---- */
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
async function loadMenu() {
  const canCache = window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function";
  try {
    const [raw, priced] = await Promise.all([
      q(sb.from("menu").select("*").eq("restaurant_id", S.rid).order("category").order("name")),
      rpc("get_menu", { p_restaurant: S.rid })
    ]);
    const pm = new Map((priced || []).map((p) => [p.id, p]));
    S.menu = (raw || []).map((m) => {
      const p = pm.get(m.id);
      return Object.assign({}, m, { live_price: p ? num(p.price) : num(m.price), offer_live: p ? !!p.offer_active : false });
    });
    if (window.DigiConvoSync && typeof window.DigiConvoSync.cacheSet === "function") {
      window.DigiConvoSync.cacheSet("dash_menu:" + S.rid, S.menu).catch(() => {});
    }
  } catch (e) {
    const isNet = typeof isNetworkErr === "function" ? isNetworkErr(e) : e.code === "NETWORK";
    if (!isNet || !canCache) throw e;
    const cached = await window.DigiConvoSync.cacheGet("dash_menu:" + S.rid).catch(() => null);
    if (!Array.isArray(cached)) throw e;
    S.menu = cached;
    setNet(false);
  }
}
const ITEM_BADGES = ["Chef Special", "Bestseller", "Must Try", "Spicy", "New"];
function renderMenuShell() {
  $("#menu").innerHTML = `<div class="sectionHeader"><h2>Menu</h2><div class="headerTools">
    <input id="menuSearch" data-input="menuSearch" placeholder="Search dish, badge, category" maxlength="60">
    <select id="menuCat" data-change="menuCat"><option value="">All categories</option></select>
    <select id="menuFilter" data-change="menuFilter">
      <option value="">All items</option>
      <option value="oos">Out of stock</option>
      <option value="special">Special / Badged</option>
      <option value="offer">With offer</option>
      <option value="upsell">Checkout upsells</option>
      <option value="veg">Veg only</option>
      <option value="nonveg">Non-veg only</option>
    </select>
    <button class="secondaryButton" type="button" data-action="menu-template">CSV template</button>
    <button class="secondaryButton" type="button" data-action="menu-import"><i class="fa-solid fa-file-import"></i> Import CSV</button>
    <button class="primaryButton" type="button" data-action="menu-add"><i class="fa-solid fa-plus"></i> Add item</button></div></div>
    <div id="menuSummary" class="menuSummary"></div>
    <div class="menuGrid" id="menuGrid"></div>`;
  const ms = $("#menuSearch");
  if (ms) ms.value = S.menuQuery || "";
  renderMenuCards();
}
function renderMenuCards() {
  const grid = $("#menuGrid");
  if (!grid) return;
  const sel = $("#menuCat"), cats = [...new Set(S.menu.map((m) => m.category))].sort();
  if (!cats.includes(S.menuCat)) S.menuCat = "";
  sel.innerHTML = '<option value="">All categories (' + cats.length + ')</option>' + cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  sel.value = S.menuCat;
  const fsel = $("#menuFilter"); if (fsel) fsel.value = S.menuFilter;
  const oosCount = S.menu.filter((m) => !m.available).length;
  const offerCount = S.menu.filter((m) => m.offer_type && m.offer_type !== "None").length;
  const upsellCount = S.menu.filter((m) => m.is_upsell).length;
  const sumEl = $("#menuSummary");
  if (sumEl) sumEl.innerHTML = `<span><b>${S.menu.length}</b> total</span> &middot; <span><b>${oosCount}</b> out of stock</span> &middot; <span><b>${offerCount}</b> with offers</span> &middot; <span><b>${upsellCount}</b> checkout upsells</span>`;
  const term = S.menuQuery.trim().toLowerCase();
  const list = S.menu.filter((m) => {
    if (S.menuCat && m.category !== S.menuCat) return false;
    if (S.menuFilter === "oos" && m.available) return false;
    if (S.menuFilter === "special" && (!Array.isArray(m.badges) || m.badges.length === 0)) return false;
    if (S.menuFilter === "offer" && (!m.offer_type || m.offer_type === "None")) return false;
    if (S.menuFilter === "upsell" && !m.is_upsell) return false;
    if (S.menuFilter === "veg" && !m.veg) return false;
    if (S.menuFilter === "nonveg" && m.veg) return false;
    if (term && !([m.name, m.category, m.description].concat(m.badges || []).join(" ").toLowerCase().includes(term))) return false;
    return true;
  });
  grid.innerHTML = list.map((m) => {
    const id = esc(m.id), img = (typeof safeImageUrl === "function" ? safeImageUrl(m.image_url) : safeUrl(m.image_url)) || DEFAULT_IMAGE;
    const hasOffer = m.offer_type && m.offer_type !== "None";
    const tags = (Array.isArray(m.badges) ? m.badges : []).map((t) => `<span class="badge tagBadge">${esc(t)}</span>`).join("");
    const addonsCount = Array.isArray(m.addons) ? m.addons.length : 0;
    const modCount = Array.isArray(m.modifiers) ? m.modifiers.length : 0;
    const priceHtml = (num(m.half_price) > 0 ? `<span class="muted small">Half ${esc(money(m.half_price))} &middot; Full </span>` : "") +
      (m.offer_live ? `<s class="muted">${esc(money(m.price))}</s> ${esc(money(m.live_price))}` : esc(money(m.price)));
    return `<div class="menuCard${m.available ? "" : " isOos"}"><div class="menuImage"><img src="${esc(img)}" alt="" decoding="async" referrerpolicy="no-referrer"></div><div class="menuBody">
      <h3>${esc(m.name)}</h3>
      <div><span class="badge ${m.veg ? "available" : "unavailable"}">${m.veg ? "VEG" : "NON-VEG"}</span><span class="badge ${m.available ? "available" : "unavailable"}">${m.available ? "In Stock" : "OUT OF STOCK"}</span>${tags}${m.is_upsell ? '<span class="badge upsellBadge">Upsell</span>' : ""}${m.kot_station && m.kot_station !== "Kitchen" ? `<span class="badge tagBadge">${esc(m.kot_station)}</span>` : ""}${m.gst_rate !== null && m.gst_rate !== undefined ? `<span class="badge upsellBadge">GST ${num(m.gst_rate)}%</span>` : ""}${addonsCount || modCount ? `<span class="badge upsellBadge">${addonsCount} add-ons / ${modCount} opts</span>` : ""}${hasOffer ? `<span class="badge offerBadge">${esc(m.offer_type)}${m.offer_live ? " (live)" : ""}</span>` : ""}</div>
      <p><b>${esc(m.category)}</b>${m.description ? " - " + esc(m.description) : ""}</p>
      <div class="price">${priceHtml}</div>
      <div class="cardActions"><button class="editBtn" type="button" data-action="menu-edit" data-id="${id}">Edit</button><button class="offerBtn" type="button" data-action="menu-offer" data-id="${id}">Offer</button>
      <button class="stockBtn" type="button" data-action="menu-toggle" data-id="${id}" data-to="${m.available ? "false" : "true"}">${m.available ? "Mark Out" : "Mark In Stock"}</button><button class="deleteBtn" type="button" data-action="menu-delete" data-id="${id}">Delete</button></div></div></div>`;
  }).join("") || '<p class="muted">No menu items match this filter.</p>';
  if (typeof attachImageFallback === "function") attachImageFallback(grid);
}
async function afterMenuChange() { await loadMenu(); renderMenuCards(); if (window.V8 && typeof window.V8.invalidatePosMenu === "function") window.V8.invalidatePosMenu(); }

async function editMenuItem(id) {
  const m = id ? S.menu.find((x) => x.id === id) : null;
  if (id && !m) return;
  const cats = [...new Set(S.menu.map((x) => x.category))].sort();
  await Dialog.open({
    title: m ? "Edit item" : "Add menu item", wide: true,
    body: `<div class="formGrid">
      <div><label for="mName">Item name *</label><input id="mName" maxlength="80" autocomplete="off"></div>
      <div><label for="mCatSel">Category *</label>
        <select id="mCatSel">${cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}<option value="__new__">+ Add new category...</option></select>
        <input id="mCatNew" maxlength="40" autocomplete="off" placeholder="Enter new category name" class="mt6" hidden>
      </div>
      <div><label for="mPrice">Full / Regular Price (${esc(R.currency)}) *</label><input id="mPrice" type="number" min="0.01" max="100000" step="0.01"></div>
      <div><label for="mHalfPrice">Half Price (optional, ${esc(R.currency)})</label><input id="mHalfPrice" type="number" min="0.01" max="100000" step="0.01" placeholder="Leave blank if single size"></div>
      <div><label for="mVeg">Food type *</label><select id="mVeg"><option value="">Choose...</option><option value="true">Vegetarian</option><option value="false">Non-vegetarian</option></select></div>
      <div><label for="mAvail">Stock status</label><select id="mAvail"><option value="true">In Stock</option><option value="false">Out of Stock</option></select></div>
      <div><label for="mStation">KOT Station</label><select id="mStation"><option value="Kitchen">Kitchen</option><option value="Bar">Bar</option><option value="Tandoor">Tandoor</option><option value="Cafe">Cafe / Beverage</option><option value="Dessert">Dessert</option></select></div>
      <div><label for="mGst">GST 2.0 Slab (optional override)</label><select id="mGst"><option value="">Default Regime (${num(R.gst)}%)</option><option value="0">0% (Nil / Exempt — Paneer, Roti, Milk)</option><option value="5">5% (Food, Bakery, Ice Cream, Juices)</option><option value="18">18% (Specified Premises / Misc)</option><option value="40">40% (Aerated / Caffeinated Beverages)</option></select></div>
      <div><label for="mSac">HSN / SAC Code (GSTR-1 Table 12)</label><input id="mSac" maxlength="10" list="sacList" placeholder="996331"><datalist id="sacList"><option value="996331">996331 - Restaurant Food Service</option><option value="2202">2202 - Aerated / Beverages</option><option value="2105">2105 - Ice Cream</option><option value="1905">1905 - Cakes &amp; Bakery</option><option value="2201">2201 - Bottled Water</option></datalist></div>
      <div><label for="mSlot">Meal Time Slot</label><select id="mSlot"><option value="all">All Day</option><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option></select></div>
      <div><label for="mModifiers">Prep Modifiers (comma-separated)</label><input id="mModifiers" maxlength="200" placeholder="e.g. Regular, Less Spicy, Jain"></div>
      <div class="fullWidth"><label for="mAddons">Paid Add-ons (Name:Price, comma-separated)</label><input id="mAddons" maxlength="300" placeholder="e.g. Extra Cheese:40, Mayo Dip:20, Paneer:50"></div>
      <div class="fullWidth"><label>Highlight badges (optional)</label><div class="dayRow">${ITEM_BADGES.map((b) => `<label class="dayBox"><input type="checkbox" class="mBadge" value="${esc(b)}"> ${esc(b)}</label>`).join("")}</div></div>
      <div class="fullWidth"><label class="dayBox"><input type="checkbox" id="mUpsell"> Suggest at checkout as high-margin add-on (e.g. Papad, Cold Drink, Dessert)</label></div>
      <div class="fullWidth"><label for="mImage">Image URL (https://)</label><input id="mImage" maxlength="500" autocomplete="off"></div>
      <div class="fullWidth"><label for="mDesc">Description</label><textarea id="mDesc" maxlength="300"></textarea></div></div>`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save item", kind: "primaryButton" }],
    onOpen() {
      const sel = $("#mCatSel"), inp = $("#mCatNew");
      const syncCat = () => { inp.hidden = sel.value !== "__new__"; if (!inp.hidden) inp.focus(); };
      sel.addEventListener("change", syncCat);
      if (m) {
        $("#mName").value = m.name;
        if (cats.includes(m.category)) sel.value = m.category;
        else { sel.value = "__new__"; inp.value = m.category; }
        $("#mPrice").value = m.price;
        $("#mHalfPrice").value = num(m.half_price) > 0 ? m.half_price : "";
        $("#mVeg").value = String(m.veg);
        $("#mAvail").value = String(m.available);
        const stEl = $("#mStation");
        const stVal = m.kot_station || "Kitchen";
        if (stEl && ![...stEl.options].some((opt) => opt.value === stVal)) {
          const opt = document.createElement("option");
          opt.value = stVal; opt.textContent = stVal;
          stEl.appendChild(opt);
        }
        if (stEl) stEl.value = stVal;
        $("#mGst").value = (m.gst_rate !== null && m.gst_rate !== undefined) ? String(m.gst_rate) : "";
        $("#mSac").value = m.sac_code || "996331";
        $("#mSlot").value = m.meal_slot || "all";
        $("#mModifiers").value = Array.isArray(m.modifiers) ? m.modifiers.join(", ") : "";
        $("#mAddons").value = Array.isArray(m.addons) ? m.addons.map((a) => `${a.name}:${num(a.price)}`).join(", ") : "";
        $("#mUpsell").checked = !!m.is_upsell;
        const bs = Array.isArray(m.badges) ? m.badges : [];
        $$(".mBadge").forEach((c) => { c.checked = bs.includes(c.value); });
        $("#mImage").value = m.image_url || "";
        $("#mDesc").value = m.description || "";
      } else {
        $("#mSac").value = "996331";
        if (cats.length === 0) sel.value = "__new__";
      }
      syncCat();
    },
    async onClick(btn) {
      if (btn !== "save") return;
      const name = $("#mName").value.trim();
      const category = ($("#mCatSel").value === "__new__" ? $("#mCatNew").value : $("#mCatSel").value).trim();
      const price = Number($("#mPrice").value);
      const halfRaw = $("#mHalfPrice").value.trim();
      const halfPrice = halfRaw === "" ? null : Number(halfRaw);
      const veg = $("#mVeg").value, image = $("#mImage").value.trim(), desc = $("#mDesc").value.trim();
      if (!name || name.length > 80) return { error: "Item name is required (up to 80 characters)." };
      if (!category || category.length > 40) return { error: "Category is required (up to 40 characters)." };
      if (!(price > 0) || price > 100000) return { error: "Enter a price between 0.01 and 100000." };
      if (halfPrice !== null && (!(halfPrice > 0) || halfPrice > 100000)) return { error: "Half price must be greater than 0." };
      if (veg === "") return { error: "Please choose Vegetarian or Non-vegetarian." };
      const cleanImg = image ? safeUrl(image) : "";
      if (image && !cleanImg) return { error: "Image URL must start with https://" };
      const sacCode = ($("#mSac").value.trim().replace(/\s+/g, "") || "996331").slice(0, 10);
      if (!/^\d{4,10}$/.test(sacCode)) return { error: "HSN / SAC code must be 4 to 10 digits (e.g. 996331 or 2202)." };
      const gstRaw = $("#mGst").value;
      const modifiers = $("#mModifiers").value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
      const addonRaw = $("#mAddons").value.trim();
      const addons = [];
      if (addonRaw) {
        for (const rawChunk of addonRaw.split(",")) {
          const chunk = rawChunk.trim();
          if (!chunk) continue;
          const parts = chunk.split(":");
          const an = (parts[0] || "").trim();
          const apStr = parts.length > 1 ? parts.slice(1).join(":").trim() : "";
          const ap = apStr === "" ? NaN : Number(apStr);
          if (!an || apStr === "" || !Number.isFinite(ap) || ap < 0 || ap > 100000) {
            return { error: "Each add-on must be Name:Price with a valid price >= 0 (e.g. Extra Cheese:40)." };
          }
          addons.push({ name: an.slice(0, 50), price: Math.round(ap * 100) / 100 });
          if (addons.length >= 15) break;
        }
      }
      const badges = $$(".mBadge").filter((c) => c.checked).map((c) => c.value);
      const row = {
        category, name, description: desc,
        price: Math.round(price * 100) / 100,
        half_price: halfPrice === null ? null : Math.round(halfPrice * 100) / 100,
        kot_station: $("#mStation").value || "Kitchen",
        gst_rate: gstRaw === "" ? null : Number(gstRaw),
        sac_code: sacCode,
        meal_slot: $("#mSlot").value || "all",
        modifiers, addons,
        badges, is_upsell: $("#mUpsell").checked,
        image_url: cleanImg, veg: veg === "true", available: $("#mAvail").value === "true"
      };
      try {
        if (m) await q(sb.from("menu").update(row).eq("id", m.id).eq("restaurant_id", S.rid));
        else await q(sb.from("menu").insert(Object.assign({ restaurant_id: S.rid }, row)));
      } catch (e) { return { error: e.code === "23505" ? "An item with this name already exists in this category." : e.message }; }
      await afterMenuChange(); showToast("Menu item saved", "success");
    }
  });
}
async function editOffer(id) {
  const m = S.menu.find((x) => x.id === id);
  if (!m) return;
  const types = ["None", "Happy Hour", "Special", "Flat", "Percentage"];
  await Dialog.open({
    title: "Offer - " + m.name, wide: true,
    body: `<div class="formGrid">
      <div><label for="oType">Offer type</label><select id="oType">${types.map((t) => `<option value="${t}">${t === "None" ? "No offer" : t}</option>`).join("")}</select></div>
      <div><label for="oValue">Value (Flat = ${esc(R.currency)} off, others = % off)</label><input id="oValue" type="number" min="0" step="0.01"></div>
      <div><label for="oStart">Start time (optional)</label><input id="oStart" type="time"></div>
      <div><label for="oEnd">End time (optional)</label><input id="oEnd" type="time"></div>
      <div class="fullWidth"><label>Days (none selected = every day)</label><div class="dayRow">${DAYS.map((d) => `<label class="dayBox"><input type="checkbox" class="oDay" value="${d}"> ${d}</label>`).join("")}</div></div></div>
      <p class="dlgText small">Offers use the restaurant's own clock (${esc(tz())}). A window like 22:00 - 02:00 works across midnight.${R.happy_hour_enabled ? "" : " Happy Hour offers are currently switched off in Settings."}</p>`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "save", label: "Save offer", kind: "primaryButton" }],
    onOpen() {
      $("#oType").value = m.offer_type || "None"; $("#oValue").value = num(m.offer_value) || "";
      $("#oStart").value = m.start_time || ""; $("#oEnd").value = m.end_time || "";
      const days = Array.isArray(m.offer_days) ? m.offer_days : [];
      $$(".oDay").forEach((c) => { c.checked = days.includes(c.value); });
    },
    async onClick(btn) {
      if (btn !== "save") return;
      const type = $("#oType").value;
      let row = { offer_type: "None", offer_value: 0, start_time: "", end_time: "", offer_days: [] };
      if (type !== "None") {
        const value = Number($("#oValue").value), start = $("#oStart").value, end = $("#oEnd").value;
        if (!(value > 0)) return { error: "Enter an offer value greater than 0." };
        if (type !== "Flat" && value > 100) return { error: "A percentage cannot be more than 100." };
        if (type === "Flat" && value >= num(m.price)) return { error: "A flat discount must be less than the price." };
        if ((start && !end) || (!start && end)) return { error: "Set both a start and an end time, or leave both empty." };
        row = { offer_type: type, offer_value: Math.round(value * 100) / 100, start_time: start, end_time: end, offer_days: $$(".oDay").filter((c) => c.checked).map((c) => c.value) };
      }
      try { await q(sb.from("menu").update(row).eq("id", m.id).eq("restaurant_id", S.rid)); }
      catch (e) { return { error: e.message }; }
      await afterMenuChange(); showToast("Offer saved", "success");
    }
  });
}

/* CSV import: every row is validated here AND again in the database */
function parseVeg(v) {
  const s = String(v || "").trim().toLowerCase();
  if (["veg", "vegetarian", "v", "yes", "y", "true", "1"].includes(s)) return true;
  if (["non-veg", "nonveg", "non veg", "non_veg", "nv", "n", "no", "false", "0"].includes(s)) return false;
  return null;
}
function parseMenuCsv(text) {
  const out = { items: [], errors: [] };
  const rows = Sheets.parseCsv(text);
  if (rows.length < 2) { out.errors.push("The file has no data rows."); return out; }
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const col = (...names) => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
  const iCat = col("category"), iName = col("name", "item", "item_name"), iDesc = col("description"), iPrice = col("price"), iVeg = col("veg", "type"), iImg = col("image_url", "image");
  if (iCat < 0 || iName < 0 || iPrice < 0 || iVeg < 0) { out.errors.push("Required columns: category, name, price, veg (optional: description, image_url)."); return out; }
  if (rows.length > 501) { out.errors.push("Please import at most 500 items at a time."); return out; }
  rows.slice(1).forEach((r, n) => {
    const line = n + 2, cell = (i) => (i >= 0 && r[i] !== undefined ? String(r[i]).trim() : "");
    const price = parseFloat(cell(iPrice).replace(/[^0-9.]/g, "")), veg = parseVeg(cell(iVeg));
    if (!cell(iCat) || !cell(iName)) return out.errors.push(`Row ${line}: category and name are required.`);
    if (!(price > 0) || price > 100000) return out.errors.push(`Row ${line}: price must be between 0 and 100000.`);
    if (veg === null) return out.errors.push(`Row ${line}: "veg" must be veg or non-veg (so food is never labelled wrongly).`);
    out.items.push({ category: cell(iCat).slice(0, 40), name: cell(iName).slice(0, 80), description: cell(iDesc).slice(0, 300), price, veg, image_url: cell(iImg) });
  });
  return out;
}
async function importMenuCsv() {
  let parsed = { items: [], errors: [] }, result = null, anySaved = false;
  await Dialog.open({
    title: "Import menu from CSV", wide: true,
    body: `<p class="dlgText">Choose a CSV file with the columns <b>category, name, description, price, veg, image_url</b>. Items that already exist (same category and name) are updated. <a href="#" data-action="menu-template">Download a template</a>.</p>
      <input type="file" id="csvFile" accept=".csv,text/csv"><div id="csvPreview" class="csvPreview"></div>`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "import", label: "Import", kind: "primaryButton" }],
    onOpen() {
      $("#csvFile").addEventListener("change", async (ev) => {
        const f = ev.target.files[0], box = $("#csvPreview");
        if (!f) return;
        if (f.size > 1500000) { box.textContent = "That file is too large."; parsed = { items: [], errors: [] }; return; }
        parsed = parseMenuCsv(await f.text());
        box.innerHTML = `<p><b>${parsed.items.length}</b> item(s) ready to import.</p>` +
          (parsed.errors.length ? `<p class="errText">${parsed.errors.length} problem(s):</p><ul>${parsed.errors.slice(0, 8).map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : "");
      });
    },
    async onClick(btn) {
      if (btn !== "import") return;
      if (!parsed.items.length) return { error: "Choose a file with at least one valid row." };
      const total = { inserted: 0, updated: 0, skipped: 0, errors: [] };
      for (let i = 0; i < parsed.items.length; i += 200) {
        let r;
        try { r = await rpc("import_menu", { p_restaurant: S.rid, p_items: parsed.items.slice(i, i + 200) }); } catch (e) { return { error: e.message }; }
        anySaved = true;
        total.inserted += r.inserted; total.updated += r.updated; total.skipped += r.skipped; total.errors.push(...(r.errors || []));
      }
      result = total;
    }
  });
  if (anySaved) await afterMenuChange();
  if (result) {
    await Dialog.alert("Import finished", `<p class="dlgText">${result.inserted} added, ${result.updated} updated, ${result.skipped + parsed.errors.length} skipped.</p>${result.errors.length ? `<ul>${result.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}`);
  }
}
function downloadMenuTemplate() {
  Sheets.downloadCsv([["category", "name", "description", "price", "veg", "image_url"],
    ["Starters", "Paneer Tikka", "Smoky grilled paneer", 280, "veg", ""],
    ["Mains", "Butter Chicken", "Creamy tomato gravy", 360, "non-veg", ""]], "menu-template.csv");
}

/* ---------------------------------------------------------------- reports page ---- */
function renderReportsShell() {
  const b = histBounds();
  if (!S.reportRange) S.reportRange = { from: b.max, to: b.max };
  $("#reports").innerHTML = `<div class="sectionHeader"><h2>Reports &amp; export</h2></div>
    <div class="panel mb20"><div class="reportBar">
      <label>From <input type="date" id="repFrom" min="${esc(b.min)}" max="${esc(b.max)}" value="${esc(S.reportRange.from)}"></label>
      <label>To <input type="date" id="repTo" min="${esc(b.min)}" max="${esc(b.max)}" value="${esc(S.reportRange.to)}"></label>
      <button class="secondaryButton" type="button" data-action="rep-preset" data-preset="today">Today</button>
      <button class="secondaryButton" type="button" data-action="rep-preset" data-preset="yesterday">Yesterday</button>
      <button class="secondaryButton" type="button" data-action="rep-preset" data-preset="week">Last ${RETENTION() > 0 ? RETENTION() : 7} days</button>
      <button class="primaryButton" type="button" data-action="rep-run">Show report</button></div>
      <div class="reportBar mt10">
      <button class="primaryButton" type="button" data-action="export-xlsx"><i class="fa-solid fa-file-excel"></i> Download Excel</button>
      <button class="secondaryButton" type="button" data-action="export-csv-orders"><i class="fa-solid fa-file-csv"></i> CSV - orders</button>
      <button class="secondaryButton" type="button" data-action="export-csv-items"><i class="fa-solid fa-file-csv"></i> CSV - items</button></div>
      <p class="retentionNote"><i class="fa-solid fa-shield-halved"></i> ${RETENTION() > 0 ? `Orders are deleted automatically after ${RETENTION()} days. Download what you need to keep (for example for GST records) before then.` : "Orders and GST records are preserved permanently (zero auto-deletion). Export up to 31 days at a time."}</p></div>
    <div id="reportBody"></div>`;
  renderReportBody();
}
function readRange() {
  const from = $("#repFrom").value, to = $("#repTo").value, re = /^\d{4}-\d{2}-\d{2}$/, b = histBounds();
  if (!re.test(from) || !re.test(to) || from > to) { showToast("Choose a valid date range.", "error"); return null; }
  const spanDays = Math.round((new Date(to + "T00:00:00Z") - new Date(from + "T00:00:00Z")) / 86400000);
  if (spanDays > 31) { showToast("Export up to 31 days at a time.", "error"); return null; }
  if (RETENTION() > 0 && (from < b.min || to > b.max)) { showToast(`Data is only kept for the last ${RETENTION()} days.`, "error"); return null; }
  S.reportRange = { from, to };
  return S.reportRange;
}
async function loadReport() {
  const r = readRange();
  if (!r) return;
  S.report = await rpc("report_summary", { p_restaurant: S.rid, p_from: r.from, p_to: r.to });
  renderReportBody();
}
function renderReportBody() {
  const el = $("#reportBody"), d = S.report;
  if (!el) return;
  if (!d) { el.innerHTML = '<p class="muted">Choose a date range and press <b>Show report</b>.</p>'; return; }
  const card = (label, value) => `<div class="reportCard"><h4>${esc(label)}</h4><h2>${esc(value)}</h2></div>`;
  const dailyAsc = [...(d.daily || [])].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  const repSales = num(d.sales);
  const repCollPct = repSales > 0 ? Math.min(100, Math.round((num(d.collected) / repSales) * 100)) : 0;
  const repTopMode = [["UPI", num(d.upi)], ["Cash", num(d.cash)], ["Card", num(d.card)]].sort((a, b) => b[1] - a[1])[0];
  const repBestDay = [...dailyAsc].sort((a, b) => num(b.sales) - num(a.sales))[0];
  const repInsights = [];
  if (repSales > 0) repInsights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-check-double"></i> ${repCollPct}% collected (${esc(money(d.collected))})</span>`);
  if (repTopMode && repTopMode[1] > 0) repInsights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-wallet"></i> Top method: ${esc(repTopMode[0])} (${esc(money(repTopMode[1]))})</span>`);
  if (repBestDay && num(repBestDay.sales) > 0) repInsights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-calendar-check"></i> Best day: ${esc(repBestDay.date)} (${esc(money(repBestDay.sales))})</span>`);
  if ((d.top_items || [])[0]) repInsights.push(`<span class="dgcInsightPill"><i class="fa-solid fa-fire"></i> #1 Dish: ${esc(d.top_items[0].name)} (${num(d.top_items[0].qty)} sold)</span>`);
  el.innerHTML = `<div class="reportCards">${card("Orders", d.orders)}${card("Gross Sales", money(d.sales))}${card("GST Tax", money(d.gst))}${card("Discounts Given", money(d.discount))}${card("Average Bill", money(d.avg_bill))}${card("Cancelled", d.cancelled)}</div>
    ${repInsights.length ? `<div class="dgcInsightBar">${repInsights.join("")}</div>` : ""}
    <div class="v8AnGrid2">
      <div class="dgcChartCard">
        <div class="dgcChartHead"><div><h3><i class="fa-solid fa-chart-area" style="color:#38bdf8"></i> Daily Sales &amp; Tax</h3><p>Hover any date on the curve to see exact orders, sales, and GST collected.</p></div></div>
        <div id="repTrendChart"></div>
      </div>
      <div class="dgcChartCard">
        <div class="dgcChartHead"><div><h3><i class="fa-solid fa-chart-pie" style="color:#10b981"></i> Payment Collection Split</h3><p>Breakdown of collected Cash, UPI, Card, and bills still waiting for payment.</p></div></div>
        <div id="repPayChart"></div>
      </div>
    </div>
    <div class="dashboardGrid"><div class="panel"><h3>Payment Summary</h3><table class="dataTable"><tbody>
      <tr><td>Cash</td><td class="r">${esc(money(d.cash))}</td></tr><tr><td>UPI</td><td class="r">${esc(money(d.upi))}</td></tr><tr><td>Card</td><td class="r">${esc(money(d.card))}</td></tr>
      <tr class="b"><td>Money Collected</td><td class="r">${esc(money(d.collected))}</td></tr><tr><td>Unpaid Bills</td><td class="r">${esc(money(d.uncollected))}</td></tr></tbody></table></div>
      <div class="panel"><h3>Best-Selling Dishes</h3>${(d.top_items || []).length ? `<table class="dataTable"><tbody>${d.top_items.map((t, i) => `<tr><td>${i + 1}. ${esc(t.name)}</td><td class="r">${esc(t.qty)}</td><td class="r">${esc(money(t.revenue))}</td></tr>`).join("")}</tbody></table>` : '<p class="muted">No sales yet.</p>'}</div></div>
    <div class="panel mt20"><h3>Day-by-Day Table</h3>${(d.daily || []).length ? `<table class="dataTable wide"><thead><tr><th>Date</th><th class="r">Orders</th><th class="r">Sales</th><th class="r">GST</th></tr></thead><tbody>${d.daily.map((x) => `<tr><td>${esc(x.date)}</td><td class="r">${esc(x.orders)}</td><td class="r">${esc(money(x.sales))}</td><td class="r">${esc(money(x.gst))}</td></tr>`).join("")}</tbody></table>` : '<p class="muted">No data for this range.</p>'}</div>`;

  if (typeof Charts !== "undefined") {
    Charts.area(document.getElementById("repTrendChart"), dailyAsc.map((x) => ({
      label: String(x.date || "").slice(5),
      tipTitle: String(x.date || ""),
      value: num(x.sales),
      value2: num(x.gst),
      orders: num(x.orders)
    })), {
      title: "Daily Sales & Tax",
      valueLabel: "Sales",
      hasSecond: true,
      value2Label: "GST Tax",
      color: "#0284c7",
      color2: "#9a6b2f",
      emptyText: "No daily sales found for this date range."
    });
    Charts.donut(document.getElementById("repPayChart"), [
      { label: "Cash", value: num(d.cash), color: "#d97706" },
      { label: "UPI", value: num(d.upi), color: "#16a34a" },
      { label: "Card", value: num(d.card), color: "#0284c7" },
      { label: "Unpaid", value: num(d.uncollected), color: "#dc2626" }
    ], { title: "Payment Split", centerLabel: "Total Billed", emptyText: "No payments recorded in this date range." });
  }
}
function presetRange(name) {
  const b = histBounds();
  const weekFrom = RETENTION() > 0 ? b.min : addDays(b.max, -6);
  const r = name === "yesterday" ? { from: addDays(b.max, -1), to: addDays(b.max, -1) } : name === "week" ? { from: weekFrom, to: b.max } : { from: b.max, to: b.max };
  $("#repFrom").value = r.from; $("#repTo").value = r.to;
}
async function exportData(kind) {
  const r = readRange();
  if (!r) return;
  let rows = null;
  if (!(await run(async () => { rows = await rpc("export_orders", { p_restaurant: S.rid, p_from: r.from, p_to: r.to }); }, { loader: "Preparing your file..." }))) return;
  if (!rows || !rows.length) { showToast("No orders in that date range.", "error"); return; }
  const base = `${R.slug}_${kind === "csv-items" ? "items" : "orders"}_${r.from}_to_${r.to}`;
  const orderRows = [["Business Date", "Order No", "Invoice No", "Date & Time", "Customer", "Mobile", "Table", "Items", "Subtotal", "Menu Offer Disc", "Coupon Code", "Coupon Disc", "Loyalty Disc", "Counter Disc", "GST", "Total", "Status", "Payment Status", "Payment Mode", "Paid At", "Notes", "Cancel Reason"]]
    .concat(rows.map((o) => [o.business_date, o.order_no, o.fy_invoice_no || o.invoice_no, fmtStamp(o.created_at), o.customer_name, o.customer_phone || "", o.table_number,
      (o.cart || []).map((i) => `${i.name} x${num(i.qty ?? i.quantity, 1)}`).join("; "), num(o.subtotal), num(o.discount), o.coupon_code || "", num(o.coupon_discount), num(o.loyalty_discount), num(o.manual_discount), num(o.gst), num(o.total), o.status, o.payment_status,
      o.payment_mode || "", o.paid_at ? fmtStamp(o.paid_at) : "", o.notes || "", o.cancel_reason || ""]));
  const itemRows = [["Business Date", "Order No", "Table", "Item", "Qty", "Unit Price", "Line Total", "Order Status"]];
  rows.forEach((o) => (o.cart || []).forEach((i) => { const qv = num(i.qty ?? i.quantity, 1); itemRows.push([o.business_date, o.order_no, o.table_number, i.name, qv, num(i.price), Math.round(num(i.price) * qv * 100) / 100, o.status]); }));
  if (kind === "csv-orders") return Sheets.downloadCsv(orderRows, base + ".csv");
  if (kind === "csv-items") return Sheets.downloadCsv(itemRows, base + ".csv");
  const daily = new Map();
  rows.filter((o) => o.status !== "Cancelled").forEach((o) => {
    const d = daily.get(o.business_date) || { n: 0, sales: 0, gst: 0, disc: 0 };
    d.n++; d.sales += num(o.total); d.gst += num(o.gst); d.disc += num(o.discount) + num(o.coupon_discount) + num(o.loyalty_discount) + num(o.manual_discount); daily.set(o.business_date, d);
  });
  const round2 = (x) => Math.round(x * 100) / 100;
  const summary = [["Business Date", "Orders", "Sales", "GST", "Discount"]].concat([...daily.entries()].sort().map(([k, d]) => [k, d.n, round2(d.sales), round2(d.gst), round2(d.disc)]));
  Sheets.downloadXlsx([
    { name: "Orders", rows: orderRows, widths: [13, 17, 18, 20, 18, 13, 8, 38, 11, 13, 13, 12, 12, 12, 10, 11, 11, 13, 13, 20, 28, 22], money: [8, 9, 11, 12, 13, 14, 15] },
    { name: "Items", rows: itemRows, widths: [13, 17, 8, 30, 6, 11, 12, 13], money: [5, 6] },
    { name: "Daily summary", rows: summary, widths: [14, 9, 12, 11, 11], money: [2, 3, 4] }
  ], base + ".xlsx");
  showToast("Excel file downloaded", "success");
}

/* ---------------------------------------------------------------- settings page ---- */
const TIMEZONES = ["Asia/Kolkata", "Asia/Kathmandu", "Asia/Dhaka", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "Australia/Sydney", "UTC"];
function renderSettings() {
  const inp = (id, label, value, attrs) => `<label for="${id}">${label}</label><input id="${id}" value="${esc(value)}" ${attrs || ""}>`;
  const yn = (id, label, value, yes, no) => `<label for="${id}">${label}</label><select id="${id}"><option value="true"${value ? " selected" : ""}>${yes}</option><option value="false"${value ? "" : " selected"}>${no}</option></select>`;
  $("#settings").innerHTML = `<div class="sectionHeader"><h2>Settings</h2><button class="primaryButton" type="button" data-action="save-settings">Save settings</button></div>
    <div class="settingsGrid">
      <div class="settingCard"><h3>Restaurant</h3>${inp("sName", "Name", R.name, 'maxlength="80"')}${inp("sTagline", "Tagline", R.tagline, 'maxlength="120"')}${inp("sAddress", "Address", R.address, 'maxlength="300"')}${inp("sPhone", "Phone", R.phone, 'maxlength="20"')}${inp("sLogo", "Logo URL (https://)", R.logo, 'maxlength="500"')}</div>
      <div class="settingCard"><h3>Billing</h3>${inp("sGst", "GST % (managed via GST Regime in Billing & Shift)", num(R.gst), 'type="number" min="0" max="100" step="0.01" disabled title="Change tax regime in Billing & Shift -> GST Config"')}${inp("sGstin", "GSTIN (shows CGST/SGST split on bills)", R.gstin, 'maxlength="15"')}${inp("sCurrency", "Currency symbol", R.currency, 'maxlength="4"')}${inp("sUpi", "UPI ID", R.upi, 'maxlength="60"')}
        <label for="sPrinter">Bill printer paper</label><select id="sPrinter"><option value="58"${R.printer_width === 58 ? " selected" : ""}>58 mm</option><option value="80"${R.printer_width === 80 ? " selected" : ""}>80 mm</option></select></div>
      <div class="settingCard"><h3>Ordering</h3>${yn("sOrdering", "Accept orders from guests", R.ordering_enabled, "Yes - open", "No - paused")}${yn("sHappy", "Happy Hour offers", R.happy_hour_enabled, "Enabled", "Disabled")}${yn("sToken", "Guests must scan the table's QR code", R.require_table_token, "Yes (recommended)", "No - table number only")}${inp("sWhatsapp", "WhatsApp number (optional)", R.whatsapp, 'maxlength="15"')}${inp("sReview", "Google review link (optional)", R.review_link, 'maxlength="500"')}</div>
      <div class="settingCard"><h3>Guest Experience &amp; Banner</h3>
        <label for="sTheme">Menu Color Theme Preset</label>
        <select id="sTheme">
          <option value="gold"${(R.theme_color || "gold") === "gold" ? " selected" : ""}>Royal Gold &amp; Obsidian</option>
          <option value="emerald"${R.theme_color === "emerald" ? " selected" : ""}>Pure Veg Emerald Green</option>
          <option value="crimson"${R.theme_color === "crimson" ? " selected" : ""}>Cafe Terracotta Orange</option>
          <option value="royal"${R.theme_color === "royal" ? " selected" : ""}>Midnight Ocean Blue</option>
          <option value="plum"${R.theme_color === "plum" ? " selected" : ""}>Velvet Lounge Plum</option>
        </select>
        ${inp("sAnnounce", "Live announcement banner (shown at top of menu)", R.announcement || "", 'maxlength="200" placeholder="e.g. Sufi Night tonight 9 PM - 11 PM"')}
        ${inp("sInsta", "Instagram profile URL (https://)", R.instagram_url || "", 'maxlength="300" placeholder="https://instagram.com/yourcafe"')}
        ${inp("sWifiName", "Restaurant Wi-Fi name (SSID)", R.wifi_name || "", 'maxlength="64"')}
        ${inp("sWifiPass", "Restaurant Wi-Fi password", R.wifi_password || "", 'maxlength="64"')}
        ${yn("sParty", "Show Book a Party (WhatsApp) button", R.party_booking_enabled !== false, "Enabled", "Hidden")}
        ${yn("sMasterQr", "Allow Master QR (manual table entry)", R.allow_master_qr !== false, "Enabled", "Disabled")}
      </div>
      <div class="settingCard"><h3>System</h3>${inp("sTz", "Timezone", R.timezone, 'list="tzList" maxlength="60"')}<datalist id="tzList">${TIMEZONES.map((t) => `<option value="${t}">`).join("")}</datalist>${inp("sDayStart", "Business day starts at (hour, 0-12)", R.day_start_hour, 'type="number" min="0" max="12" step="1"')}${inp("sRefresh", "Screen refresh safety-net (seconds, 5-300)", R.auto_refresh, 'type="number" min="5" max="300" step="1"')}</div>
      <div class="settingCard"><h3>Subscription &amp; Plan</h3><div id="planBox"><div class="dgcInlineLoad"><span class="dgcMiniOrb"></span><span>Checking plan details...</span></div></div></div>
      <div class="settingCard"><h3>Team</h3><div id="teamBox"><div class="dgcInlineLoad"><span class="dgcMiniOrb"></span><span>Loading team directory...</span></div></div></div>
      <div class="settingCard"><h3>Security</h3><div id="mfaBox"><div class="dgcInlineLoad"><span class="dgcMiniOrb"></span><span>Checking 2-step status...</span></div></div></div>
      <div class="settingCard"><h3>Data &amp; privacy</h3><p class="dlgText">${RETENTION() > 0 ? `Orders, guest names and notes are deleted automatically after <b>${RETENTION()} days</b>, together with the temporary guest accounts.` : "Orders and GST invoices are preserved permanently (zero auto-deletion) for statutory GST compliance."} Your menu, tables and settings are kept. Use <b>Reports</b> or <b>GST &amp; GSTR-1</b> to download Excel or CSV files for any period.</p></div>
    </div>`;
  renderPlanBox();
}
function renderPlanBox() {
  const box = $("#planBox");
  if (!box || typeof R === "undefined" || !R) return;
  const tier = String(R.plan_tier || "starter").toLowerCase();
  const planNames = { starter: "Starter", growth: "Growth Pro", chain: "Multi-Outlet Chain" };
  const planTitle = planNames[tier] || (tier ? tier.toUpperCase() : "Starter");
  const isPro = isAccountPro();
  const today = typeof businessDateNow === "function" ? businessDateNow() : new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const price = num(R.monthly_price, 0);
  const trialDate = R.pro_trial_until ? String(R.pro_trial_until).slice(0, 10) : "";
  const validDate = R.valid_until ? String(R.valid_until).slice(0, 10) : "";
  const grace = num(R.grace_days, 0);
  const statusStr = String(R.status || (R.active ? "active" : "expired")).toLowerCase();

  const daysBetween = (isoA, isoB) => Math.round((new Date(isoB + "T00:00:00Z") - new Date(isoA + "T00:00:00Z")) / 86400000);
  let validityHtml = R._planSyncFailed ? '<span class="muted">Could not verify online &mdash; tap button below</span>' : '<span class="muted">Checking...</span>';
  if ("valid_until" in R) {
    R._planSyncFailed = false;
    if (!validDate) {
      validityHtml = '<span class="badge available">Active &middot; Unlimited Validity</span>';
    } else {
      const left = daysBetween(today, validDate);
      if (left < 0) validityHtml = `<span class="badge unavailable">Expired on ${esc(validDate)} (${Math.abs(left)}d ago)</span>`;
      else if (left === 0) validityHtml = `<span class="badge offerBadge">Expires today (${esc(validDate)})</span>`;
      else if (left <= 7) validityHtml = `<span class="badge offerBadge">Valid until ${esc(validDate)} (${left} day${left === 1 ? "" : "s"} left)</span>`;
      else validityHtml = `<span class="badge available">Valid until ${esc(validDate)} (${left} days left)</span>`;
    }
  }

  let trialHtml = "";
  if (trialDate) {
    const tLeft = daysBetween(today, trialDate);
    trialHtml = tLeft >= 0
      ? `<p class="dlgText small">Pro Trial: <span class="badge offerBadge">Active until ${esc(trialDate)} (${tLeft === 0 ? "last day" : tLeft + "d left"})</span></p>`
      : `<p class="dlgText small muted">Previous Pro Trial ended on ${esc(trialDate)}</p>`;
  }

  const accBadge = statusStr === "suspended"
    ? '<span class="badge unavailable">Suspended</span>'
    : (R.active === false ? '<span class="badge unavailable">Expired</span>' : '<span class="badge available">Active</span>');

  box.innerHTML = `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      <span class="badge ${isPro ? "upsellBadge" : "tagBadge"}" style="font-size:12px;">${esc(planTitle)}${price > 0 ? ` (${esc(R.currency || "₹")}${price}/mo)` : ""}</span>
      ${accBadge}
    </div>
    <p class="dlgText small" style="margin-bottom:8px;"><b>Account Validity:</b> ${validityHtml}</p>
    ${trialHtml}
    ${grace > 0 ? `<p class="dlgText small muted" style="margin-bottom:8px;">Grace window after expiry: <b>${grace} day${grace === 1 ? "" : "s"}</b></p>` : ""}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
      <button class="secondaryButton" type="button" data-action="plan-refresh"><i class="fa-solid fa-rotate"></i> Check Plan &amp; Validity</button>
      ${!isPro ? `<button class="primaryButton" type="button" data-action="plan-upgrade"><i class="fa-solid fa-crown"></i> View Pro Features</button>` : ""}
    </div>`;
}
async function saveSettings() {
  const n = (id) => Number($(id).value);
  const gst = n("#sGst"), refresh = n("#sRefresh"), dayStart = n("#sDayStart");
  if (!Number.isFinite(gst) || gst < 0 || gst > 100) return showToast("GST must be between 0 and 100.", "error");
  if (!Number.isInteger(refresh) || refresh < 5 || refresh > 300) return showToast("Refresh must be 5 to 300 seconds.", "error");
  if (!Number.isInteger(dayStart) || dayStart < 0 || dayStart > 12) return showToast("Business day start must be an hour from 0 to 12.", "error");
  const v = (id) => $(id).value.trim();
  const tzVal = v("#sTz") || "Asia/Kolkata";
  try { new Intl.DateTimeFormat("en-US", { timeZone: tzVal }); }
  catch (_) { return showToast("Enter a valid IANA timezone (e.g. Asia/Kolkata).", "error"); }
  const logoRaw = v("#sLogo"), reviewRaw = v("#sReview"), instaRaw = v("#sInsta");
  if (logoRaw && !safeUrl(logoRaw)) return showToast("Logo URL must start with https://", "error");
  if (reviewRaw && !safeUrl(reviewRaw)) return showToast("Google review link must start with https://", "error");
  if (instaRaw && !safeUrl(instaRaw)) return showToast("Instagram URL must start with https://", "error");
  const gstin = v("#sGstin").toUpperCase();
  if (gstin && typeof isValidGstin === "function" && !isValidGstin(gstin)) {
    return showToast("Enter a valid 15-character GSTIN (e.g. 23AAAAA0000A1Z5) or leave blank.", "error");
  }
  const payload = {
    name: v("#sName"), tagline: v("#sTagline"), address: v("#sAddress"), phone: v("#sPhone"), logo: logoRaw ? safeUrl(logoRaw) : "",
    gst, gstin, currency: v("#sCurrency"), upi: v("#sUpi"), printer_width: Number($("#sPrinter").value),
    ordering_enabled: $("#sOrdering").value === "true", happy_hour_enabled: $("#sHappy").value === "true",
    require_table_token: $("#sToken").value === "true", whatsapp: v("#sWhatsapp"), review_link: reviewRaw ? safeUrl(reviewRaw) : "",
    announcement: v("#sAnnounce"), instagram_url: instaRaw ? safeUrl(instaRaw) : "", wifi_name: v("#sWifiName"), wifi_password: v("#sWifiPass"),
    party_booking_enabled: $("#sParty").value === "true", allow_master_qr: $("#sMasterQr").value === "true", theme_color: $("#sTheme").value,
    timezone: tzVal, day_start_hour: dayStart, auto_refresh: refresh
  };
  const ok = await run(async () => {
    await rpc("save_settings", { p_restaurant: S.rid, p_settings: payload });
    R = await rpc("get_restaurant", { p_slug: R.slug });
    if (window.V8 && typeof window.V8.loadV8Meta === "function") await window.V8.loadV8Meta(true);
  }, { loader: "Saving..." });
  if (ok) { $("#restaurantName").textContent = R.name; showToast("Settings saved", "success"); }
}

/* team ------------------------------------------------------------------------------- */
async function loadTeam() { S.team = await rpc("list_team", { p_restaurant: S.rid }); renderTeam(); }
function renderTeam() {
  const box = $("#teamBox");
  if (!box) return;
  const isPro = isAccountPro();
  const atLimit = !isPro && S.team.length >= 3;
  box.innerHTML = `<table class="dataTable">${S.team.map((m) => `<tr><td>${esc(displayLogin(m.email))}<div class="muted small">${m.last_sign_in_at ? "Last sign-in " + esc(fmtDateTime(m.last_sign_in_at)) : "Never signed in"}</div></td>
    <td><select data-change="teamRole" data-email="${esc(m.email)}"${(m.email === S.email || m.role === "chain_owner" || m.role === "owner") ? " disabled" : ""}><option value="staff">Staff (Cashier)</option><option value="captain">Captain (Waiter)</option><option value="kitchen">Kitchen (Chef)</option><option value="admin">Admin</option>${m.role === "chain_owner" ? '<option value="chain_owner">Chain Owner</option>' : ""}${m.role === "owner" ? '<option value="owner">Owner Assist</option>' : ""}</select></td>
    <td class="r">${["staff", "captain", "kitchen"].includes(m.role) ? `<button class="secondaryButton small" type="button" data-action="team-reset" data-email="${esc(m.email)}">Reset password</button> ` : ""}${(m.email !== S.email && m.role !== "owner" && (m.role !== "chain_owner" || S.role === "owner")) ? `<button class="deleteBtn small" type="button" data-action="team-remove" data-id="${esc(m.user_id)}" data-email="${esc(m.email)}">Remove</button>` : ""}</td></tr>`).join("")}</table>
    ${!isPro ? `<div class="muted small mt10">Starter plan: <b>${S.team.length} / 3</b> logins used.${atLimit ? " Upgrade to Growth Pro (&#8377;899/mo) for unlimited logins." : ""}</div>` : ""}
    <button class="primaryButton mt10" type="button" data-action="team-add"><i class="fa-solid fa-user-plus"></i> Add staff login${atLimit ? '<span class="proBadge">PRO</span>' : ""}</button>`;
  $$('select[data-change="teamRole"]', box).forEach((sel, i) => { sel.value = S.team[i].role; });
}
function dashboardUrl() { const u = new URL("dashboard.html", location.href); u.search = ""; u.searchParams.set("restaurant", R.slug); return u.href; }
async function showCredentials(email, password, roleLabel) {
  const text = `${R.name} - staff login${roleLabel ? " (" + roleLabel + ")" : ""}\nLink: ${dashboardUrl()}\nUsername / Email: ${displayLogin(email)}\nPassword: ${password}`;
  await Dialog.open({
    title: "Share these login details", wide: false,
    body: `<p class="dlgText">The password is shown only now. Share it privately and ask the person to keep it safe.</p><textarea class="dlgInput credBox" readonly>${esc(text)}</textarea>`,
    buttons: [{ id: "copy", label: "Copy", kind: "primaryButton" }, { id: "done", label: "Done" }],
    async onClick(id) { if (id === "copy") { showToast((await copyText(text)) ? "Copied" : "Could not copy", "info"); return { error: "" }; } }
  });
}
async function passwordDialog(title, emailValue, fixedEmail, action) {
  const pw = generatePassword(14); let done = null;
  await Dialog.open({
    title, wide: true,
    body: `<div class="formGrid"><div class="${fixedEmail ? "fullWidth" : ""}"><label for="tEmail">Username (or Email)</label><input id="tEmail" type="text" autocomplete="off" placeholder="e.g. waiter_rahul"${fixedEmail ? " readonly" : ""}></div>
      ${!fixedEmail ? `<div><label for="tRole">Staff Role</label><select id="tRole"><option value="staff">Staff (Cashier / POS)</option><option value="captain">Captain (Floor / POS)</option><option value="kitchen">Kitchen (KDS Only)</option></select></div>` : ""}
      <div class="fullWidth"><label for="tPw">Password (at least 12 characters)</label><input id="tPw" autocomplete="off"></div></div>`,
    buttons: [{ id: "cancel", label: "Cancel" }, { id: "go", label: "Save", kind: "primaryButton" }],
    onOpen() { $("#tEmail").value = displayLogin(emailValue); $("#tPw").value = pw; },
    async onClick(btn) {
      if (btn !== "go") return;
      const raw = $("#tEmail").value.trim().toLowerCase(), password = $("#tPw").value;
      const email = loginToEmail(raw);
      const role = (!fixedEmail && $("#tRole")) ? $("#tRole").value : "staff";
      if (!raw || (raw.includes("@") ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) : !/^[a-z0-9._-]{3,40}$/.test(raw))) {
        return { error: raw.includes("@") ? "Enter a valid email address." : "Username must be 3-40 lowercase letters, numbers, dot, underscore or hyphen." };
      }
      if (password.length < 12 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) return { error: "Password: at least 12 characters with letters and numbers." };
      try { await callManageUser({ action, restaurant_id: S.rid, email, password, role }); }
      catch (e) { return { error: e.message }; }
      done = { email, password, role };
    }
  });
  return done;
}
async function addStaffLogin() {
  const isPro = isAccountPro();
  if (!isPro && S.team.length >= 3 && window.V8 && typeof window.V8.promptUpgrade === "function") {
    await window.V8.promptUpgrade("Unlimited Staff Logins", "Starter (₹599/mo) includes up to 3 team logins. Upgrade to Growth Pro (₹899/mo) for unlimited Cashiers, Captains, and Kitchen accounts.");
    return;
  }
  const r = await passwordDialog("Add staff login", "", false, "create_user");
  if (!r) return;
  await run(loadTeam);
  await showCredentials(r.email, r.password, r.role);
}
async function resetStaffPassword(email) {
  const r = await passwordDialog("Reset password", email, true, "reset_password");
  if (r) await showCredentials(r.email, r.password);
}
async function removeMember(userId, email) {
  if (!(await Dialog.confirm(`Remove ${email} from this restaurant? They will no longer be able to sign in here.`, { danger: true, confirmText: "Remove" }))) return;
  if (await run(async () => { await rpc("remove_team_member", { p_restaurant: S.rid, p_user_id: userId }); })) { showToast("Removed", "success"); await run(loadTeam); }
}
async function changeRole(email, role) {
  const ok = await run(async () => { await rpc("set_team_role", { p_restaurant: S.rid, p_email: email, p_role: role }); });
  if (ok) showToast("Role updated", "success");
  await run(loadTeam);
}

/* two-step verification ------------------------------------------------------------------ */
async function renderMfa() {
  const box = $("#mfaBox");
  if (!box) return;
  try {
    const f = await MfaTools.verifiedFactor();
    box.innerHTML = f
      ? `<p class="dlgText">Two-step verification is <b>ON</b> for your account.</p><button class="deleteBtn" type="button" data-action="mfa-disable" data-id="${esc(f.id)}">Turn off</button>`
      : `<p class="dlgText">Add a second lock: a 6-digit code from an authenticator app (Google Authenticator, Authy, Microsoft Authenticator).</p><button class="primaryButton" type="button" data-action="mfa-enable">Turn on two-step verification</button>`;
  } catch (_) { box.innerHTML = '<p class="muted">Not available.</p>'; }
}
async function enableMfa() {
  let info = null;
  if (!(await run(async () => { info = await MfaTools.beginEnroll(); }, { loader: "Preparing..." }))) return;
  await Dialog.open({
    title: "Turn on two-step verification",
    body: `<p class="dlgText">1. Scan this code with your authenticator app.</p><div class="qrBox">${safeQrSvg(info.uri, { border: 2 })}</div><p class="dlgText small">Or type this key into the app: <b>${esc(info.secret)}</b></p>
      <label class="dlgLabel" for="mfaCode">2. Enter the 6-digit code it shows</label><input id="mfaCode" class="dlgInput" inputmode="numeric" maxlength="6" autocomplete="one-time-code">`,
    buttons: [{ id: "no", label: "Cancel" }, { id: "ok", label: "Verify & turn on", kind: "primaryButton" }],
    async onClick(btn) {
      if (btn !== "ok") return;
      const code = $("#mfaCode").value.replace(/\s/g, "");
      if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code." };
      try { await MfaTools.confirmEnroll(info.id, code); } catch (_) { return { error: "That code is not valid. Check the time on your phone and try again." }; }
    }
  });
  await renderMfa();
}
async function disableMfa(factorId) {
  if (!(await Dialog.confirm("Turn off two-step verification? Your account will be less protected.", { danger: true, confirmText: "Turn off" }))) return;
  if (await run(async () => { await MfaTools.remove(factorId); })) showToast("Two-step verification turned off", "success");
  await renderMfa();
}

/* --------------------------------------------------------------- activity page ---- */
async function loadActivity() {
  const rows = await q(sb.from("activity_log").select("created_at,user_role,actor,action,details").eq("restaurant_id", S.rid).order("created_at", { ascending: false }).limit(150));
  const icon = (a) => /loyalty|coupon/i.test(a) ? "fa-star" : /cancel|nc/i.test(a) ? "fa-triangle-exclamation" : /menu|price|offer|availab/i.test(a) ? "fa-utensils" : /table|qr/i.test(a) ? "fa-chair" : /team|settings|gst/i.test(a) ? "fa-gear" : "fa-clock";
  $("#activity").innerHTML = `<div class="sectionHeader"><h2>Activity log</h2><span class="muted">Menu, settings, CRM &amp; major audit events</span></div>` +
    ((rows || []).map((r) => `<div class="activityCard"><div class="activityLeft"><div class="activityIcon"><i class="fa-solid ${icon(r.action || "")}"></i></div>
      <div><b>${esc(r.action)}</b><div class="muted">${esc(r.details)}</div><div class="muted small">By ${esc(displayLogin(r.actor) || "system")} (${esc(r.user_role || "system")})</div></div></div><div class="activityTime">${esc(fmtDateTime(r.created_at))}</div></div>`).join("") || '<p class="muted">No major updates recorded yet.</p>');
}

/* ------------------------------------------------------------- menu item actions ---- */
async function toggleItem(id, to) {
  if (await run(async () => { await q(sb.from("menu").update({ available: to }).eq("id", id).eq("restaurant_id", S.rid)); await afterMenuChange(); })) showToast(to ? "Item is available" : "Item hidden from guests", "success");
}
async function deleteItem(id) {
  const m = S.menu.find((x) => x.id === id);
  if (!m || !(await Dialog.confirm(`Delete "${m.name}" permanently?`, { danger: true, confirmText: "Delete" }))) return;
  if (await run(async () => { await q(sb.from("menu").delete().eq("id", id).eq("restaurant_id", S.rid)); await afterMenuChange(); })) showToast("Item deleted", "success");
}

/* -------------------------------------------------------------------- navigation ---- */
const ADMIN_PAGES = ["dashboard", "menu", "reports", "settings", "activity", "v8inv", "v8pro", "v8chain", "v8support"];
const COUNTER_PAGES = ["v8pos", "orders", "history", "tables", "v8gst", "v8crm"];
const TITLES = { dashboard: "Dashboard", orders: "Orders", history: "History", menu: "Menu", tables: "Tables", reports: "Reports", settings: "Settings", activity: "Activity", v8pos: "Quick POS", v8kds: "Kitchen Display", v8gst: "Billing & Shift", v8crm: "CRM & Coupons", v8inv: "Inventory & Expenses", v8pro: "Pro Analytics", v8chain: "Chain View", v8support: "Support & Help" };
async function switchPage(page) {
  if (!isAdmin() && ADMIN_PAGES.includes(page)) page = isKitchenOnly() ? "v8kds" : "orders";
  if (isKitchenOnly() && COUNTER_PAGES.includes(page)) page = "v8kds";
  if (page !== "v8kds" && document.body.classList.contains("kdsFullscreen") && window.V8?.exitKdsFullscreen) {
    window.V8.exitKdsFullscreen();
  }
  S.page = page;
  $$(".navItem").forEach((n) => n.classList.toggle("active", n.dataset.page === page));
  $$(".page").forEach((p) => p.classList.toggle("active", p.id === page));
  $("#pageTitle").textContent = TITLES[page] || page;
  switch (page) {
    case "dashboard": await run(loadDashboard); break;
    case "orders": renderOrdersShell(); break;
    case "history": renderHistoryShell(); await run(loadHistory); break;
    case "tables": renderTablesShell(); break;
    case "menu": renderMenuShell(); await run(async () => { await loadMenu(); renderMenuCards(); }); break;
    case "reports": renderReportsShell(); break;
    case "settings":
      renderSettings();
      run(loadTeam);
      renderMfa();
      if (window.V8 && typeof window.V8.loadV8Meta === "function") {
        window.V8.loadV8Meta(true).then((ok) => {
          if (!ok && !("valid_until" in R)) R._planSyncFailed = true;
          renderPlanBox();
        });
      }
      break;
    case "activity": await run(loadActivity); break;
    case "v8pos": if (window.V8?.renderPosPage) await run(window.V8.renderPosPage); break;
    case "v8kds": if (window.V8?.renderKdsPage) await run(window.V8.renderKdsPage); break;
    case "v8gst": if (window.V8?.renderGstPage) await run(window.V8.renderGstPage); break;
    case "v8crm": if (window.V8?.renderCrmPage) await run(window.V8.renderCrmPage); break;
    case "v8inv": if (window.V8?.renderInvPage) await run(window.V8.renderInvPage); break;
    case "v8pro": if (window.V8?.renderProReportsPage) await run(window.V8.renderProReportsPage); break;
    case "v8chain": if (window.V8?.renderChainPage) await run(window.V8.renderChainPage); break;
    case "v8support": if (window.V8?.renderSupportPage) await run(window.V8.renderSupportPage); break;
    default: break;
  }
}

document.addEventListener("click", (ev) => {
  const nav = ev.target.closest(".navItem[data-page]");
  if (nav) { switchPage(nav.dataset.page); return; }
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  if (b.tagName === "A") ev.preventDefault();
  unlockAudio();
  const a = b.dataset.action, id = b.dataset.id, table = b.dataset.table;
  switch (a) {
    case "logout": try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {} LoginUI.signOut(); break;
    case "sound": S.sound = !S.sound; localStorage.setItem("dgc:sound", S.sound ? "on" : "off"); updateSoundBtn(); if (S.sound) playChime(); if (window.V8?.syncKdsAudioUi) window.V8.syncKdsAudioUi(); break;
    case "refresh": run(refreshLive, { loader: "Refreshing live orders..." }); break;
    case "status": setStatus(id, b.dataset.status); break;
    case "cancel": setStatus(id, "Cancelled"); break;
    case "pay": collectPayment(id); break;
    case "bill": {
      if (!canBill()) return;
      if (S.busy.has("bill:" + id)) return;
      const o = findOrder(id);
      if (o) {
        S.busy.add("bill:" + id);
        run(async () => {
          try {
            const rep = await rpc("v8_record_bill_reprint", { p_restaurant: R.id, p_order_id: o.id });
            if (rep && rep.bill_reprints != null) o.bill_reprints = rep.bill_reprints;
          } catch (_) { /* do not block bill print if audit fails */ }
          const merged = consolidatedTableBill(o);
          if (window.V8 && typeof window.V8.printV8GstBill === "function") window.V8.printV8GstBill(merged);
          else printHtml(billHtml(merged));
        }).finally(() => { S.busy.delete("bill:" + id); });
      }
      break;
    }
    case "kot": { const o = findOrder(id); if (o) printHtml(kotHtml(o)); break; }
    case "edit-order": if (window.V8?.editOrderDialog) Promise.resolve(window.V8.editOrderDialog(id)).catch((e) => showToast((e && e.message) || "Failed.", "error")); break;
    case "transfer-table": if (window.V8?.transferTableDialog) Promise.resolve(window.V8.transferTableDialog(id)).catch((e) => showToast((e && e.message) || "Failed.", "error")); break;
    case "split-bill": if (window.V8?.splitBillDialog) Promise.resolve(window.V8.splitBillDialog(id)).catch((e) => showToast((e && e.message) || "Failed.", "error")); break;
    case "stage-filter": S.orderStage = b.dataset.stageFilter || ""; renderBoard(); break;
    case "go-stage": S.orderStage = b.dataset.stageFilter || ""; S.orderTable = ""; S.orderTypeFilter = ""; S.orderQuery = ""; switchPage("orders"); break;
    case "clear-table": S.orderTable = ""; renderBoard(); break;
    case "view-table": S.orderTable = table; S.orderStage = ""; S.orderTypeFilter = ""; S.orderQuery = ""; switchPage("orders"); break;
    case "release": releaseTable(table); break;
    case "reservations": if (window.V8?.openReservationsDialog) Promise.resolve(window.V8.openReservationsDialog()).catch((e) => showToast((e && e.message) || "Failed.", "error")); break;
    case "table-add": addTable(); break;
    case "table-section": setTableSection(table, b.dataset.sec || ""); break;
    case "table-delete": deleteTable(table); break;
    case "table-qr": showTableQr(table); break;
    case "qr-master":
      run(async () => {
        const tok = await rpc("get_master_qr_token", { p_restaurant: S.rid });
        const u = new URL("index.html", location.href); u.search = "";
        u.searchParams.set("restaurant", R.slug); u.searchParams.set("m", tok);
        const card = `<div class="card"><div class="n">${esc(R.name)}</div><div class="t">Scan to Order</div>${safeQrSvg(u.href, { border: 2 })}<div class="s">Scan &amp; enter your table number</div></div>`;
        printHtml(docHtml("Master QR", `@page{margin:14mm}body{font-family:system-ui,sans-serif;margin:0;display:flex;justify-content:center}.card{width:95mm;border:2px solid #000;border-radius:10px;padding:10mm;text-align:center}.n{font-weight:700;font-size:18px}.t{font-size:24px;font-weight:700;margin:6px 0}.card svg{width:100%;height:auto;display:block;margin:8px auto}.s{font-size:14px}`, card));
      }, { loader: "Preparing Master QR..." });
      break;
    case "qr-sheet": printAllQr(); break;
    case "menu-add": editMenuItem(null); break;
    case "menu-edit": editMenuItem(id); break;
    case "menu-offer": editOffer(id); break;
    case "menu-toggle": toggleItem(id, b.dataset.to === "true"); break;
    case "menu-delete": deleteItem(id); break;
    case "menu-import": importMenuCsv(); break;
    case "menu-template": downloadMenuTemplate(); break;
    case "hist-prev": shiftHistory(-1); break;
    case "hist-next": shiftHistory(1); break;
    case "rep-preset": presetRange(b.dataset.preset); run(loadReport); break;
    case "rep-run": run(loadReport); break;
    case "export-xlsx": exportData("xlsx"); break;
    case "export-csv-orders": exportData("csv-orders"); break;
    case "export-csv-items": exportData("csv-items"); break;
    case "save-settings": saveSettings(); break;
    case "plan-refresh":
      run(async () => {
        const freshR = await rpc("get_restaurant", { p_slug: R.slug });
        if (freshR) R = Object.assign({}, R, freshR);
        const ok = window.V8 && typeof window.V8.loadV8Meta === "function" ? await window.V8.loadV8Meta(true) : false;
        if (!ok) R._planSyncFailed = true;
        renderPlanBox();
        showToast(ok ? "Plan and validity refreshed." : "Could not verify plan online — please retry.", ok ? "success" : "error");
      }, { loader: "Checking plan..." });
      break;
    case "plan-upgrade":
      if (window.V8 && typeof window.V8.promptUpgrade === "function") {
        window.V8.promptUpgrade("Growth Pro Plan (₹899/mo)", "Unlock Specified 18% GST, Equal & Item Bill Splits, Inventory BOM, WhatsApp OTP Loyalty, and Pro P&L Analytics.");
      }
      break;
    case "team-add": addStaffLogin(); break;
    case "team-reset": resetStaffPassword(b.dataset.email); break;
    case "team-remove": removeMember(id, b.dataset.email); break;
    case "mfa-enable": enableMfa(); break;
    case "mfa-disable": disableMfa(id); break;
    default: break;
  }
});
document.addEventListener("input", (ev) => {
  const t = ev.target;
  switch (t.dataset && t.dataset.input) {
    case "orderSearch": S.orderQuery = t.value; renderBoard(); break;
    case "tableSearch": renderTableCards(); break;
    case "menuSearch": S.menuQuery = t.value; renderMenuCards(); break;
    case "histSearch": S.histQuery = t.value; renderHistoryBody(); break;
    default: break;
  }
});
document.addEventListener("change", (ev) => {
  const t = ev.target;
  switch (t.dataset && t.dataset.change) {
    case "orderTypeFilter": S.orderTypeFilter = t.value; renderBoard(); break;
    case "tableFilter": renderTableCards(); break;
    case "menuCat": S.menuCat = t.value; renderMenuCards(); break;
    case "menuFilter": S.menuFilter = t.value; renderMenuCards(); break;
    case "histType": S.histType = t.value; renderHistoryBody(); break;
    case "histDate": {
      const b = histBounds();
      if (t.value >= b.min && t.value <= b.max) { S.histDate = t.value; run(loadHistory); } else { t.value = S.histDate; }
      break;
    }
    case "teamRole": changeRole(t.dataset.email, t.value); break;
    default: break;
  }
});
function updateSoundBtn() { $("#soundBtn").innerHTML = S.sound ? '<i class="fa-solid fa-bell"></i>' : '<i class="fa-solid fa-bell-slash"></i>'; }
function updateClock() {
  try { $("#liveTime").textContent = new Date().toLocaleString("en-IN", { timeZone: tz(), weekday: "short", hour: "2-digit", minute: "2-digit", hour12: true }); }
  catch (_) { /* ignore */ }
}

/* ---------------------------------------------------------- realtime, polling, lock ---- */
function stopRealtime() {
  clearTimeout(S.rtReconnectT);
  S.rtReconnectT = null;
  const old = S.rt;
  S.rt = null;
  if (old) {
    try { sb.removeChannel(old); } catch (_) {}
  }
  S.rtConnected = false;
  updateSyncUi();
}
function scheduleRtReconnect() {
  if (S.rtReconnectT || S.expiring || S.suspended) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  S.rtReconnectT = setTimeout(() => {
    S.rtReconnectT = null;
    if (!S.rtConnected && !S.expiring && !S.suspended) startRealtime();
  }, 4000);
}
function startRealtime() {
  if (!sb || !S.rid || S.expiring || S.suspended) return;
  stopRealtime();
  try {
    const ch = sb.channel("rest-" + S.rid);
    S.rt = ch;
    ch.on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: "restaurant_id=eq." + S.rid }, () => refreshSoon())
      .on("postgres_changes", { event: "*", schema: "public", table: "tables", filter: "restaurant_id=eq." + S.rid }, () => refreshSoon())
      .subscribe((st) => {
        if (ch !== S.rt) return;
        if (st === "SUBSCRIBED") {
          S.rtConnected = true;
          const reconnected = S.rtWasLost;
          S.rtWasLost = false;
          updateSyncUi();
          schedulePoll();
          if (reconnected) refreshSoon();
        } else if (st === "TIMED_OUT" || st === "CHANNEL_ERROR" || st === "CLOSED") {
          S.rtConnected = false;
          S.rtWasLost = true;
          updateSyncUi();
          schedulePoll();
          scheduleRtReconnect();
        }
      });
  } catch (_) {
    S.rtConnected = false;
    S.rtWasLost = true;
    updateSyncUi();
    scheduleRtReconnect();
  }
}
function maybeNightlyKioskReload() {
  if (!S.bootedAt || (Date.now() - S.bootedAt) < 10 * 3600000) return;
  if ((typeof Dialog !== "undefined" && typeof Dialog.isOpen === "function" && Dialog.isOpen()) || document.querySelector("#dialog.show, dialog[open]")) return;
  const act = document.activeElement;
  if (act && /^(INPUT|TEXTAREA|SELECT)$/i.test(act.tagName)) return;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz(), hour: "2-digit", hour12: false, day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(new Date());
    const hr = Number((parts.find((p) => p.type === "hour") || {}).value || -1);
    const dayKey = (parts.find((p) => p.type === "year") || {}).value + "-" + (parts.find((p) => p.type === "month") || {}).value + "-" + (parts.find((p) => p.type === "day") || {}).value;
    if (hr !== 4 || sessionStorage.getItem("dgc:kioskReloadDay") === dayKey) return;
    if (S.orders.some((o) => o.status === "Pending" || o.status === "Preparing")) return;
    sessionStorage.setItem("dgc:kioskReloadDay", dayKey);
    location.reload();
  } catch (_) {}
}
function schedulePoll() {
  clearTimeout(S.pollT);
  if (S.expiring || S.suspended) return;
  const baseSec = Math.max(5, num(R.auto_refresh, 10));
  const waitMs = (S.rtConnected && !S.syncFailed) ? Math.max(45, baseSec * 4) * 1000 : baseSec * 1000;
  S.pollT = setTimeout(async () => {
    if (S.expiring || S.suspended) return;
    maybeNightlyKioskReload();
    if (!document.hidden) await refreshLive();
    schedulePoll();
  }, waitMs);
}
function setupIdleLock() {
  const mins = num((CONFIG.DASHBOARD.IDLE_LOCK_MINUTES || {})[S.role], 0);
  if (mins <= 0) return;
  let t = null;
  const lock = () => { try { sessionStorage.setItem("dgc-locked", "1"); sessionStorage.removeItem("dgc-pk-ok"); } catch (_) { /* ignore */ } LoginUI.signOut(); };
  const reset = () => { clearTimeout(t); t = setTimeout(lock, mins * 60000); };
  ["pointerdown", "keydown", "touchstart", "scroll"].forEach((e) => document.addEventListener(e, reset, { passive: true, capture: true }));
  reset();
}

/* ------------------------------------------------------------------------- boot ---- */
async function authorize(session) {
  const isAssist = new URLSearchParams(location.search).get("assist") === "1";
  const cacheKey = "role:" + R.id + ":" + ((session && session.user && session.user.id) || "");
  try {
    const role = await rpc("my_role", { p_restaurant: R.id });
    if (!role) return { ok: false, message: "This account does not have access to " + R.name + "." };
    if (!R.active && role !== "owner") return { ok: false, message: "This restaurant account is suspended. Please contact DigiConvo support." };
    if (isAssist && role === "owner") {
      try {
        if ((await rpc("admin_passkey_unlocked")) === false) {
          return { ok: false, message: "Master passkey unlock required. Open HQ Admin and verify your passkey first." };
        }
      } catch (_) {}
    }
    S.rid = R.id; S.role = role; S.email = (session.user && session.user.email) || "";
    if (!isAssist && window.DigiConvoSync && typeof window.DigiConvoSync.cacheSet === "function") {
      window.DigiConvoSync.cacheSet(cacheKey, { role, email: S.email, savedAt: Date.now() }).catch(() => {});
    }
    return { ok: true };
  } catch (e) {
    const isNet = typeof isNetworkErr === "function" ? isNetworkErr(e) : e.code === "NETWORK";
    if (isNet && !isAssist && window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function") {
      const cached = await window.DigiConvoSync.cacheGet(cacheKey).catch(() => null);
      if (cached && cached.role) {
        if (!R.active && cached.role !== "owner") return { ok: false, keepSession: true, message: "This restaurant account is suspended." };
        S.rid = R.id; S.role = cached.role; S.email = (session.user && session.user.email) || cached.email || "";
        return { ok: true, offline: true };
      }
      return { ok: false, keepSession: true, message: "No internet connection and no offline session profile saved on this device yet. Sign in online once first." };
    }
    throw e;
  }
}
async function startApp() {
  S.started = true;
  S.bootedAt = Date.now();
  $("#app").hidden = false;
  $("#restaurantName").textContent = R.name;
  const roleNames = { owner: "Owner Assist", chain_owner: "Chain Owner", admin: "Admin", captain: "Captain", kitchen: "Kitchen", staff: "Staff" };
  $("#roleBadge").textContent = roleNames[S.role] || "Staff";
  $$(".adminOnly").forEach((el) => { el.hidden = !isAdmin(); });
  $$(".counterOnly").forEach((el) => { el.hidden = !canBill(); });
  updateSoundBtn(); updateClock(); S.clockT = setInterval(updateClock, 1000);
  setupIdleLock();
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT" && !S.expiring) { try { sessionStorage.removeItem("dgc-pk-ok"); } catch (_) {} stopRealtime(); clearTimeout(S.pollT); clearInterval(S.clockT); location.reload(); } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (!S.rtConnected) startRealtime(); refreshLive(); } });
  window.addEventListener("offline", () => { S.rtConnected = false; S.rtWasLost = true; updateSyncUi(); });
  window.addEventListener("online", () => { S.syncFailed = false; updateSyncUi(); if (!S.rtConnected) startRealtime(); refreshLive(); });
  if (!window._dgcOfflineSyncHooks) {
    window._dgcOfflineSyncHooks = true;
    window.addEventListener("digiconvo:sync-complete", async (ev) => {
      const synced = ev && ev.detail ? num(ev.detail.synced, 0) : 0;
      const remaining = ev && ev.detail ? num(ev.detail.remaining, 0) : 0;
      if (synced > 0) {
        showToast(`Synced ${synced} offline action(s) to cloud!${remaining ? " (" + remaining + " left)" : ""}`, "success", 4500);
        await refreshLive();
        if (window.V8 && typeof window.V8.loadV8Extras === "function") window.V8.loadV8Extras();
      }
    });
    window.addEventListener("digiconvo:sync-auth-required", () => {
      showToast("Session expired — please sign in again so saved offline bills can sync to cloud.", "error", 6500);
    });
  }
  window.addEventListener("pagehide", () => { stopRealtime(); clearTimeout(S.pollT); clearInterval(S.clockT); S.clockT = null; });
  window.addEventListener("pageshow", (ev) => {
    if (ev.persisted && S.started && !S.expiring && !S.suspended) {
      if (!S.clockT) { updateClock(); S.clockT = setInterval(updateClock, 1000); }
      if (!S.rtConnected) startRealtime();
      schedulePoll();
      refreshLive();
    }
  });
  if ((typeof navigator !== "undefined" && navigator.onLine === false) || (R && R._offlineCached)) setNet(false);
  if (typeof DgcLoader !== "undefined") DgcLoader.boot("Loading Orders & Workspace...");
  try {
    await run(async () => { await Promise.all([loadOrders(), loadTables()]); });
    const wantKds = new URLSearchParams(location.search).get("kds") === "1";
    await switchPage((wantKds || isKitchenOnly()) ? "v8kds" : (isAdmin() ? "dashboard" : "v8pos"));
  } finally {
    if (typeof DgcLoader !== "undefined") DgcLoader.clear();
  }
  if (typeof navigator === "undefined" || navigator.onLine !== false) startRealtime();
  schedulePoll();
}
(async function main() {
  const isAssist = new URLSearchParams(location.search).get("assist") === "1";
  initClient(isAssist ? "owner" : "staff");
  if (!window.supabase) { renderFatal("Could not load cloud service libraries (check internet connection or CDN access) and reload."); return; }
  if (!sb) { renderFatal("This app has not been set up yet. Set the Supabase URL and key in config.js."); return; }
  if (!currentSlug()) { renderFatal("Open the dashboard from the link DigiConvo gave you: dashboard.html?restaurant=your-restaurant"); return; }
  if (typeof DgcLoader !== "undefined") DgcLoader.boot("Connecting to Restaurant...");
  if (!(await bootRestaurant())) return;
  document.title = R.name + " - Dashboard";
  $("#loginTitle").textContent = isAssist ? (R.name + " (Owner Assist)") : R.name;
  if (typeof DgcLoader !== "undefined") DgcLoader.setLabel("Verifying session...");
  await LoginUI.init({ requireMfa: false, skipMfa: isAssist, authorize, onReady: startApp });
  try {
    if (sessionStorage.getItem("dgc-locked")) { sessionStorage.removeItem("dgc-locked"); $("#loginError").textContent = "You were signed out after a period of inactivity."; }
  } catch (_) { /* ignore */ }
})();
