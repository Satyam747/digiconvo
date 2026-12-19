"use strict";
/* =============================================================================
   common.js - shared by every page.  NO secrets, NO business rules: prices, totals, invoice
   numbers and permissions are all decided by the database. This file only talks to it safely.
   ============================================================================= */

/* ---- clickjacking guard (the _headers file adds the real header; this is the fallback) ---- */
if (window.top !== window.self) {
  try { document.documentElement.style.display = "none"; window.top.location = window.self.location; } catch (_) { /* blocked */ }
}

/* ---------------------------------------------------------------- tiny helpers ---- */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
function esc(value) {
  return String(value === null || value === undefined ? "" : value).replace(/[&<>"'`]/g, (c) => ESC_MAP[c]);
}
function num(v, fallback) {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) {
    return fallback === undefined ? 0 : fallback;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
}
function toPaise(v) { return Math.round(num(v) * 100); }
function uuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function debounce(fn, ms) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const TABLE_RE = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,19}$/;

/* only https image / link URLs are ever used */
function safeUrl(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  try {
    const x = new URL(s, location.href);
    return x.protocol === "https:" ? x.href : "";
  } catch (_) { return ""; }
}
/* normalize common shared photo hosts (e.g. Google Drive view links) to direct https image URLs */
function safeImageUrl(u) {
  const s = safeUrl(u);
  if (!s) return "";
  try {
    const x = new URL(s);
    if (/^drive\.google\.com$/i.test(x.hostname)) {
      const m = x.pathname.match(/\/file\/d\/([^/]+)/) || x.search.match(/[?&]id=([^&]+)/);
      if (m && m[1]) return `https://lh3.googleusercontent.com/d/${encodeURIComponent(m[1])}=w600`;
    }
    if (/^www\.dropbox\.com$/i.test(x.hostname)) {
      x.searchParams.set("raw", "1");
      return x.href;
    }
  } catch (_) {}
  return s;
}
/* retry transient remote image failures once before falling back to DEFAULT_IMAGE */
function attachImageFallback(container) {
  if (!container || container._dgcImgFallback) return;
  container._dgcImgFallback = true;
  container.addEventListener("error", (ev) => {
    const img = ev.target;
    if (!img || img.tagName !== "IMG") return;
    const raw = img.getAttribute("src") || "";
    if (!raw || raw.startsWith("data:")) return;
    const tries = Number(img.dataset.imgRetry || 0);
    if (tries < 1) {
      img.dataset.imgRetry = "1";
      const sep = raw.includes("?") ? "&" : "?";
      setTimeout(() => {
        if (!img.isConnected) return;
        img.src = raw.replace(/[?&]_dgc_r=\d+/g, "") + sep + "_dgc_r=" + Date.now();
      }, 650);
    } else {
      img.src = DEFAULT_IMAGE;
    }
  }, true);
}
function normalizeWhatsApp(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  if (d.length === 10) return "91" + d;       // bare Indian mobile number
  if (d.length === 11 && d.startsWith("0")) return "91" + d.slice(1);
  return d.length >= 11 && d.length <= 15 ? d : "";
}
const STAFF_EMAIL_DOMAIN = "@staff.digiconvo.in";
function loginToEmail(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "";
  if (s.includes("@")) return s;
  const user = s.replace(/[^a-z0-9._-]/g, "");
  return user ? user + STAFF_EMAIL_DOMAIN : "";
}
function displayLogin(email) {
  const s = String(email || "").trim().toLowerCase();
  return s.endsWith(STAFF_EMAIL_DOMAIN) ? s.slice(0, -STAFF_EMAIL_DOMAIN.length) : s;
}

const DEFAULT_IMAGE = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#f3efe6"/>' +
  '<text x="100" y="118" font-size="64" text-anchor="middle" fill="#9a6b2f">&#127869;</text></svg>');

/* ------------------------------------------------------- restaurant & formatting ---- */
let R = null;                      // public info of the current restaurant (from get_restaurant)

function currentSlug() {
  const s = String(new URLSearchParams(location.search).get("restaurant") || "").trim().toLowerCase();
  return SLUG_RE.test(s) ? s : "";
}
function money(v) {
  const cur = R && R.currency ? R.currency : "₹";
  const n = num(v);
  const absStr = Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (n < 0 ? "-" : "") + cur + absStr;
}
function tz() { return (R && R.timezone) || "Asia/Kolkata"; }
function fmtDateTime(ts) {
  try {
    return new Date(ts).toLocaleString("en-IN", { timeZone: tz(), day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
  } catch (_) { return String(ts || ""); }
}
function fmtTime(ts) {
  try { return new Date(ts).toLocaleTimeString("en-IN", { timeZone: tz(), hour: "2-digit", minute: "2-digit", hour12: true }); }
  catch (_) { return ""; }
}
function timeAgo(ts) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return m + " min ago";
  const h = Math.floor(m / 60);
  return h < 24 ? h + " hr ago" : Math.floor(h / 24) + " d ago";
}
/* business date "now" in the restaurant's timezone (same rule as the database) */
function businessDateNow() {
  const shift = ((R && R.day_start_hour) || 0) * 3600 * 1000;
  const d = new Date(Date.now() - shift);
  let parts;
  try {
    parts = new Intl.DateTimeFormat("en-US", { timeZone: tz(), year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  } catch (_) {
    parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  }
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function addDays(dateStr, n) {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return businessDateNow();
  const t = new Date(Date.UTC(y, m - 1, d + num(n, 0)));
  return Number.isNaN(t.getTime()) ? businessDateNow() : t.toISOString().slice(0, 10);
}

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
function isValidGstin(raw) {
  const s = String(raw || "").trim().toUpperCase();
  return !s || GSTIN_RE.test(s);
}
function applyRestLogo(imgEl, iconEl, url) {
  if (!imgEl) return;
  const safe = safeImageUrl(url);
  if (!safe) {
    imgEl.hidden = true;
    imgEl.removeAttribute("src");
    if (iconEl) iconEl.hidden = false;
    return;
  }
  if (!imgEl._dgcLogoErrBound) {
    imgEl._dgcLogoErrBound = true;
    imgEl.addEventListener("error", () => {
      imgEl.hidden = true;
      if (iconEl) iconEl.hidden = false;
    });
  }
  imgEl.src = safe;
  imgEl.hidden = false;
  if (iconEl) iconEl.hidden = true;
}
function effectiveGstRate(itemRate, taxRegime, defaultGst) {
  if (taxRegime === "composition" || taxRegime === "unregistered") return 0;
  const hasItem = itemRate !== null && itemRate !== undefined && itemRate !== "";
  if (taxRegime === "specified_18") {
    return (!hasItem || num(itemRate) === 5) ? 18 : num(itemRate);
  }
  const def = taxRegime === "regular_5" ? 5 : num(defaultGst, 5);
  return hasItem ? num(itemRate) : def;
}
function gstSlabRows(o, taxRegime, defaultGst) {
  const gstTotal = num(o.gst), pkg = num(o.packaging_charge), svc = num(o.service_charge);
  if (gstTotal <= 0 || o.is_nc || taxRegime === "composition" || taxRegime === "unregistered") return [];
  const items = Array.isArray(o.cart) ? o.cart : [];
  const defRate = taxRegime === "specified_18" ? 18 : taxRegime === "regular_5" ? 5 : num(defaultGst, 5);
  const netItems = Math.max(0, num(o.subtotal) - num(o.discount));
  const afterDisc = Math.max(0, netItems - num(o.coupon_discount) - num(o.loyalty_discount) - num(o.manual_discount));
  const ratio = netItems > 0 ? afterDisc / netItems : 1;
  const buckets = new Map();
  let rawGst = 0;
  items.forEach((i) => {
    const rate = effectiveGstRate(i.gst_rate, taxRegime, defRate);
    const qty = num(i.qty ?? i.quantity, 1);
    const val = Math.max(0, num(i.price) * qty * ratio);
    const cur = buckets.get(rate) || { rate, taxable: 0, tax: 0 };
    const lineTax = val * (rate / 100);
    cur.taxable += val; cur.tax += lineTax; rawGst += lineTax;
    buckets.set(rate, cur);
  });
  if (pkg + svc > 0) {
    const cur = buckets.get(defRate) || { rate: defRate, taxable: 0, tax: 0 };
    const chTax = (pkg + svc) * (defRate / 100);
    cur.taxable += (pkg + svc); cur.tax += chTax; rawGst += chTax;
    buckets.set(defRate, cur);
  }
  const active = Array.from(buckets.values()).filter((b) => b.rate > 0 && b.taxable > 0).sort((a, b) => a.rate - b.rate);
  if (!active.length || rawGst <= 0) return [];
  const scale = gstTotal / rawGst;
  return active.map((b) => {
    const tax = Math.round(b.tax * scale * 100) / 100;
    const cgst = Math.round(tax * 100 / 2) / 100;
    const sgst = Math.round((tax - cgst) * 100) / 100;
    return { rate: b.rate, taxable: Math.round(b.taxable * 100) / 100, cgst, sgst, tax };
  });
}

/* order totals for DISPLAY only (the database recomputes everything when the order is placed) */
function calcTotals(lines, gstPct, opts) {
  opts = opts || {};
  let subP = 0, discP = 0, qtyTotal = 0;
  for (const l of lines) {
    const q = num(l.qty);
    qtyTotal += q;
    subP += toPaise(l.base) * q;
    discP += (toPaise(l.base) - toPaise(l.price)) * q;
  }
  const netP = Math.max(0, subP - discP);
  const cpP = Math.min(netP, Math.max(0, toPaise(opts.couponDiscount || 0)));
  const loyP = Math.min(Math.max(0, netP - cpP), Math.max(0, toPaise(opts.loyaltyDiscount || 0)));
  const manP = Math.min(Math.max(0, netP - cpP - loyP), Math.max(0, toPaise(opts.manualDiscount || 0)));
  const afterDiscP = Math.max(0, netP - cpP - loyP - manP);

  let pkgP = 0, svcP = 0;
  const otype = opts.orderType || "dine_in";
  if (otype !== "dine_in") {
    if (opts.pkgType === "flat") pkgP = Math.max(0, toPaise(opts.pkgAmt || 0));
    else if (opts.pkgType === "per_item" && qtyTotal > 0) pkgP = Math.max(0, toPaise(opts.pkgAmt || 0) * qtyTotal);
  } else if (num(opts.svcPct) > 0) {
    svcP = Math.round(afterDiscP * num(opts.svcPct) / 100);
  }

  const taxableP = Math.max(0, afterDiscP + pkgP + svcP);
  const isExempt = opts.taxRegime === "composition" || opts.taxRegime === "unregistered";
  let gstP = 0;
  if (!isExempt) {
    const ratio = netP > 0 ? afterDiscP / netP : 1;
    let itemsGstP = 0;
    for (const l of lines) {
      const rate = effectiveGstRate(l.gstRate, opts.taxRegime, gstPct);
      itemsGstP += toPaise(l.price) * num(l.qty) * ratio * rate / 100;
    }
    const chRate = opts.taxRegime === "specified_18" ? 18 : opts.taxRegime === "regular_5" ? 5 : num(gstPct, 5);
    const chargesGstP = (pkgP + svcP) * chRate / 100;
    gstP = Math.round(itemsGstP + chargesGstP);
  }
  const exactP = taxableP + gstP;
  const totalP = Math.round(exactP / 100) * 100;
  const roP = totalP - exactP;
  return {
    subtotal: subP / 100,
    discount: discP / 100,
    couponDiscount: cpP / 100,
    loyaltyDiscount: loyP / 100,
    manualDiscount: manP / 100,
    packaging: pkgP / 100,
    serviceCharge: svcP / 100,
    taxable: taxableP / 100,
    gst: gstP / 100,
    roundOff: roP / 100,
    total: totalP / 100
  };
}

/* ------------------------------------------------------------------- errors / toast ---- */
class AppError extends Error {
  constructor(message, code, raw) { super(message); this.name = "AppError"; this.code = code || ""; this.raw = raw || null; }
}
function friendlyError(err, fallback) {
  fallback = fallback || "Something went wrong. Please try again.";
  if (!err) return fallback;
  const code = String(err.code || ""), msg = String(err.message || "");
  if (code === "P0001") return msg;                                       // our own validation messages
  if (code === "42501" || code === "PGRST301" || err.status === 401 || /jwt|not authori[sz]ed|invalid claim|token.*expired/i.test(msg)) return "Your session expired or you are not signed in. Please sign in again.";
  if (err.status === 429 || /rate limit|too many requests/i.test(msg)) return "Too many requests. Please wait a minute and try again.";
  if (code === "23505") return "That already exists.";
  if (code === "23514") return "One of the values is not allowed. Please check the form.";
  if (code === "23503") return "This is still in use and cannot be removed.";
  if (code === "23502") return "A required field is missing (" + (msg.split('"')[1] || "check inputs") + ").";
  if (code === "22P02") return "Please enter a valid number, date, or ID.";
  if (/^(PGRST202|PGRST204|42703|42883|42P01|42803)$/.test(code)) {
    return "Database schema mismatch (" + code + "). Please re-run sql/01_master_v8_schema.sql in Supabase SQL Editor.";
  }
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg) || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    return "No internet connection. Please check your network and try again.";
  }
  return fallback;
}
/* ---------------------------------------------------------------- dynamic loader ---- */
const DgcLoader = (() => {
  let explicitDepth = 0, autoDepth = 0, silentDepth = 0;
  let bootActive = false;
  let graceT = null, tickerT = null, elapsedT = null, minHideT = null;
  let visible = false, shownAt = 0, stepIdx = 0;
  let currentLabel = "Connecting to Cloud...";

  const RPC_LABELS = {
    get_restaurant: "Loading Restaurant Details...",
    my_role: "Verifying Staff Access...",
    staff_orders: "Syncing Kitchen & Counter Orders...",
    get_menu: "Loading Live Menu...",
    dashboard_summary: "Computing Today's Analytics...",
    orders_by_date: "Loading Order History...",
    report_summary: "Compiling Revenue Reports...",
    export_orders: "Preparing Export Data...",
    v8_staff_place_order: "Sending Order to Kitchen...",
    place_order: "Placing Your Order...",
    v8_settle_order: "Generating GST Invoice...",
    collect_payment: "Recording Payment...",
    set_order_status: "Updating Kitchen Status...",
    v8_gstr1_report: "Compiling GSTR-1 Tax Register...",
    v8_pro_reports: "Calculating Pro Insights...",
    v8_inventory: "Syncing Inventory Stock...",
    v8_expenses: "Updating Expense Ledger...",
    v8_list_customers: "Loading Customer Directory...",
    v8_manage_coupons: "Syncing Promo Coupons...",
    v8_chain_overview: "Loading Multi-Outlet Summary...",
    owner_list_restaurants: "Loading DigiConvo HQ Fleet...",
    verify_admin_passkey: "Verifying Security Passkey...",
    v8_token_board: "Connecting Live Token Board...",
    my_orders: "Fetching Order Status..."
  };

  function labelForRpc(fn) {
    if (!fn) return "Syncing with Supabase...";
    if (RPC_LABELS[fn]) return RPC_LABELS[fn];
    const clean = String(fn).replace(/^v8_/, "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    return "Syncing " + clean + "...";
  }

  function ensureEl() {
    let gl = document.getElementById("globalLoader");
    if (!gl && document.body) {
      gl = document.createElement("div");
      gl.id = "globalLoader";
      document.body.appendChild(gl);
    }
    if (gl && !gl.dataset.dgcUpgraded) {
      gl.dataset.dgcUpgraded = "1";
      gl.innerHTML = `<div class="dgcLoaderCard" role="status" aria-live="polite">
        <div class="dgcSimpleSpin" aria-hidden="true"></div>
        <div id="loaderText" class="dgcLoaderTitle">Loading...</div>
        <div id="dgcLoaderSub" class="dgcLoaderSub">Just a moment</div>
        <button type="button" id="dgcLoaderDismiss" class="dgcLoaderDismiss" hidden>Hide</button>
      </div>`;
      const dis = document.getElementById("dgcLoaderDismiss");
      if (dis) dis.addEventListener("click", () => clear());
    }
    return gl;
  }

  function startTimers() {
    if (tickerT) clearInterval(tickerT);
    if (elapsedT) clearInterval(elapsedT);
    stepIdx = 0;
    const subEl = document.getElementById("dgcLoaderSub");
    const disEl = document.getElementById("dgcLoaderDismiss");
    const gentleSteps = ["Just a moment", "Syncing...", "Almost ready..."];
    if (subEl) subEl.textContent = gentleSteps[0];
    if (disEl) disEl.hidden = true;
    tickerT = setInterval(() => {
      stepIdx = (stepIdx + 1) % gentleSteps.length;
      const se = document.getElementById("dgcLoaderSub");
      if (se && (Date.now() - shownAt) < 6000) se.textContent = gentleSteps[stepIdx];
    }, 1800);
    elapsedT = setInterval(() => {
      const sec = Math.floor((Date.now() - shownAt) / 1000);
      const se = document.getElementById("dgcLoaderSub");
      const db = document.getElementById("dgcLoaderDismiss");
      if (se && sec >= 6) se.textContent = `Still waiting (${sec}s)...`;
      if (db && sec >= 12) db.hidden = false;
    }, 1000);
  }

  function stopTimers() {
    if (tickerT) { clearInterval(tickerT); tickerT = null; }
    if (elapsedT) { clearInterval(elapsedT); elapsedT = null; }
  }

  function paintNow(label) {
    if (graceT) { clearTimeout(graceT); graceT = null; }
    if (minHideT) { clearTimeout(minHideT); minHideT = null; }
    const gl = ensureEl();
    if (!gl) return;
    currentLabel = label || currentLabel || "Syncing with Supabase...";
    const lt = document.getElementById("loaderText");
    if (lt) lt.textContent = currentLabel;
    if (!visible) {
      visible = true;
      shownAt = Date.now();
      gl.classList.add("show");
      startTimers();
    }
  }

  function hideIfIdle(immediate) {
    if (explicitDepth > 0 || autoDepth > 0 || bootActive) return;
    if (graceT) { clearTimeout(graceT); graceT = null; }
    if (!visible) return;
    const wait = immediate ? 0 : Math.max(0, 220 - (Date.now() - shownAt));
    if (minHideT) clearTimeout(minHideT);
    const finish = () => {
      minHideT = null;
      if (explicitDepth > 0 || autoDepth > 0 || bootActive) return;
      visible = false;
      stopTimers();
      const gl = document.getElementById("globalLoader");
      if (gl) gl.classList.remove("show");
    };
    if (wait > 0) minHideT = setTimeout(finish, wait);
    else finish();
  }

  function show(text) {
    explicitDepth++;
    paintNow(text || "Please wait...");
  }
  function hide() {
    explicitDepth = Math.max(0, explicitDepth - 1);
    hideIfIdle(false);
  }
  function boot(text) {
    bootActive = true;
    paintNow(text || "Starting DigiConvo...");
  }
  function setLabel(text) {
    if (!text) return;
    currentLabel = text;
    const lt = document.getElementById("loaderText");
    if (lt) lt.textContent = text;
  }
  function clear() {
    explicitDepth = 0;
    autoDepth = 0;
    bootActive = false;
    hideIfIdle(true);
  }
  function reset() {
    explicitDepth = 0; autoDepth = 0; bootActive = false;
    visible = false;
    if (graceT) { clearTimeout(graceT); graceT = null; }
    if (minHideT) { clearTimeout(minHideT); minHideT = null; }
    stopTimers();
  }
  function beginAuto(label) {
    if (silentDepth > 0) return () => {};
    autoDepth++;
    if (!visible && explicitDepth === 0 && !bootActive && !graceT) {
      graceT = setTimeout(() => {
        graceT = null;
        if (autoDepth > 0 && !visible) paintNow(label);
      }, 180);
    } else if (visible && !bootActive && explicitDepth === 0) {
      setLabel(label);
    }
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      autoDepth = Math.max(0, autoDepth - 1);
      hideIfIdle(false);
    };
  }
  async function runSilent(fn) {
    silentDepth++;
    try { return await fn(); }
    finally { silentDepth = Math.max(0, silentDepth - 1); }
  }
  return { show, hide, boot, setLabel, clear, reset, beginAuto, runSilent, labelForRpc };
})();

function showToast(text, kind, ms) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = text;
  t.className = "show " + (kind || "info");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { t.className = ""; }, ms || 3500);
}

/* ---------------------------------------------------------------------- Supabase ---- */
let sb = null;
let sbStorageKey = "dgc-auth-staff";
function isNetworkErr(err) {
  if (!err) return typeof navigator !== "undefined" && navigator.onLine === false;
  if (err.code === "NETWORK" || err.name === "AuthRetryableFetchError") return true;
  const msg = String(err.message || "") + " " + String(err.details || "");
  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) return true;
  return typeof navigator !== "undefined" && navigator.onLine === false && !err.code;
}
function initClient(area) {
  const url = String(CONFIG.SUPABASE.URL || "").trim().replace(/\/+$/, ""), key = CONFIG.SUPABASE.ANON_KEY;
  if (!window.supabase || !/^https:\/\/[^\s/]+$/.test(url) || !key || /YOUR/i.test(url + key)) { sb = null; window.sb = null; return null; }
  sbStorageKey = "dgc-auth-" + area;
  sb = window.supabase.createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: sbStorageKey },
    realtime: { params: { eventsPerSecond: 5 } }
  });
  window.sb = sb;
  return sb;
}
async function rpc(fn, args, opts) {
  if (!sb) throw new AppError("The app is not configured yet (Supabase URL / key missing in config.js).", "CONFIG");
  const endAuto = (opts && opts.silent) ? () => {} : DgcLoader.beginAuto((opts && opts.label) || DgcLoader.labelForRpc(fn));
  let res;
  try {
    res = await sb.rpc(fn, args || {});
  } catch (e) {
    endAuto();
    throw new AppError(friendlyError(e), "NETWORK", e);
  }
  endAuto();
  if (res.error) {
    const net = isNetworkErr(res.error);
    const errCode = net ? "NETWORK" : (res.error.code || (res.error.status === 401 || /jwt|expired/i.test(String(res.error.message || "")) ? "PGRST301" : ""));
    throw new AppError(friendlyError(res.error), errCode, res.error);
  }
  return res.data;
}
async function getSession() {
  if (!sb) return null;
  try {
    const { data, error } = await sb.auth.getSession();
    if (!error && data && data.session) return data.session;
    if (error && isNetworkErr(error)) return readStoredSession();
    return null;
  } catch (e) {
    return isNetworkErr(e) ? readStoredSession() : null;
  }
}
function readStoredSession() {
  try {
    const raw = localStorage.getItem(sbStorageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.user && parsed.refresh_token && !parsed.user.is_anonymous) {
      return Object.assign({}, parsed, { _offlineCached: true });
    }
  } catch (_) {}
  return null;
}
const isAnonymous = (session) => !!(session && session.user && session.user.is_anonymous);

/* a friendly full-page message (restaurant missing, setup incomplete ...) */
function renderFatal(message) {
  if (typeof DgcLoader !== "undefined") DgcLoader.reset();
  document.body.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "fatal";
  const h = document.createElement("h2"); h.textContent = "Sorry!";
  const p = document.createElement("p"); p.textContent = message;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "primaryButton";
  btn.textContent = "Reload Page";
  btn.style.marginTop = "14px";
  btn.addEventListener("click", () => location.reload());
  wrap.append(h, p, btn);
  document.body.appendChild(wrap);
}
function renderPlatformBroadcasts(rest) {
  const existing = document.getElementById("dgcGuestBroadcasts");
  const list = (rest && Array.isArray(rest.platform_broadcasts) ? rest.platform_broadcasts : []).filter((b) => {
    if (!b || !b.id) return false;
    if (String(b.severity || "info").toLowerCase() === "urgent") return true;
    try { return sessionStorage.getItem("dgc_guest_bcast_" + b.id) !== "1"; } catch (_) { return true; }
  });
  if (!list.length) {
    if (existing) existing.remove();
    return;
  }
  const host = existing || document.createElement("div");
  host.id = "dgcGuestBroadcasts";
  host.className = "dgcGuestBroadcasts";
  host.innerHTML = list.map((b) => {
    const sev = String(b.severity || "info").toLowerCase();
    const cls = sev === "urgent" ? "is-urgent" : sev === "warning" ? "is-warning" : "is-info";
    const ic = sev === "urgent" ? "fa-triangle-exclamation" : sev === "warning" ? "fa-circle-exclamation" : "fa-bullhorn";
    return `<div class="dgcGuestBcast ${cls}">
      <div class="dgcGuestBcastTxt"><i class="fa-solid ${ic}"></i><span><b>${esc(b.title)}:</b> ${esc(b.message)}</span></div>
      ${sev !== "urgent" ? `<button type="button" class="dgcGuestBcastDim" data-dgc-bcast-dim="${esc(b.id)}" aria-label="Dismiss">&times;</button>` : ""}
    </div>`;
  }).join("");
  if (!existing && document.body) document.body.insertBefore(host, document.body.firstChild);
  host.querySelectorAll("[data-dgc-bcast-dim]").forEach((btn) => {
    btn.addEventListener("click", () => {
      try { sessionStorage.setItem("dgc_guest_bcast_" + btn.dataset.dgcBcastDim, "1"); } catch (_) {}
      renderPlatformBroadcasts(rest);
    });
  });
}
async function bootRestaurant() {
  if (!window.supabase) { renderFatal("Could not load cloud service libraries (check internet connection or Wi-Fi firewall) and reload."); return null; }
  if (!sb) { renderFatal("This app has not been set up yet. Please contact the restaurant."); return null; }
  const slug = currentSlug();
  if (!slug) { renderFatal("This link is incomplete. Please scan the QR code on your table again."); return null; }
  try {
    R = await rpc("get_restaurant", { p_slug: slug });
    if (R && window.DigiConvoSync && typeof window.DigiConvoSync.cacheSet === "function") {
      window.DigiConvoSync.cacheSet("rest:" + slug, R).catch(() => {});
    }
  } catch (e) {
    if (isNetworkErr(e) && window.DigiConvoSync && typeof window.DigiConvoSync.cacheGet === "function") {
      const cached = await window.DigiConvoSync.cacheGet("rest:" + slug).catch(() => null);
      if (cached && cached.id) {
        R = Object.assign({}, cached, { _offlineCached: true });
      } else {
        renderFatal(e.message);
        return null;
      }
    } else {
      renderFatal(e.message);
      return null;
    }
  }
  if (!R) { renderFatal("We could not find this restaurant. Please scan the QR code on your table again."); return null; }
  document.title = R.name + " - Order";
  renderPlatformBroadcasts(R);
  return R;
}
function goTo(page) {
  const slug = currentSlug();
  location.href = page + (slug ? "?restaurant=" + encodeURIComponent(slug) : "");
}

/* --------------------------------------------------------------------- captcha ---- */
/* Cloudflare Turnstile. The token is verified by SUPABASE (server side) when signing in, so a bot
   cannot skip it by editing this page. */
const Captcha = (() => {
  let scriptPromise = null, widgetId = null, token = null, host = null, onChangeCb = null, statusEl = null;
  let interactive = false, waiters = [];
  function showStatus(msg) {
    if (!host || !host.parentNode) return;
    if (!statusEl || !statusEl.isConnected) {
      statusEl = document.createElement("div");
      statusEl.className = "formNote";
      statusEl.style.color = "#b91c1c";
      statusEl.style.marginTop = "4px";
      host.insertAdjacentElement("afterend", statusEl);
    }
    statusEl.textContent = msg || "";
    statusEl.hidden = !msg;
  }
  function resolveWaiters(val) {
    if (!waiters.length) return;
    const list = waiters.splice(0, waiters.length);
    list.forEach((fn) => { try { fn(val); } catch (_) {} });
  }
  function load() {
    if (window.turnstile && typeof window.turnstile.render === "function") return Promise.resolve();
    if (!scriptPromise) {
      scriptPromise = new Promise((resolve, reject) => {
        let settled = false;
        let timer = null;
        let s = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
        if (s && s.dataset.dgcFailed === "1") { s.remove(); s = null; }
        const cleanup = () => { if (timer) { clearTimeout(timer); timer = null; } };
        const done = () => {
          if (settled) return;
          settled = true; cleanup();
          if (window.turnstile && typeof window.turnstile.ready === "function") {
            try { window.turnstile.ready(resolve); return; } catch (_) {}
          }
          resolve();
        };
        const fail = () => {
          if (settled) return;
          settled = true; cleanup();
          if (s) s.dataset.dgcFailed = "1";
          scriptPromise = null;
          reject(new Error("captcha-load"));
        };
        if (!s) {
          s = document.createElement("script");
          s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
          s.async = true;
          s.defer = true;
          document.head.appendChild(s);
        }
        s.addEventListener("load", done, { once: true });
        s.addEventListener("error", fail, { once: true });
        timer = setTimeout(() => {
          if (window.turnstile && typeof window.turnstile.render === "function") done();
          else fail();
        }, 8000);
        if (window.turnstile && typeof window.turnstile.render === "function") done();
      });
    }
    return scriptPromise;
  }
  function setToken(t) {
    token = t;
    if (t) { interactive = false; resolveWaiters(t); }
    if (onChangeCb) onChangeCb(t);
  }
  async function render(container, onChange) {
    host = container; onChangeCb = onChange || null; token = null; interactive = false;
    resolveWaiters(null);
    showStatus("");
    if (typeof location !== "undefined" && location.protocol === "file:") {
      container.textContent = "Open this page over http://localhost or https:// — Turnstile cannot run on file://.";
      return false;
    }
    const key = CONFIG.TURNSTILE_SITE_KEY;
    if (!key) { container.textContent = "Captcha is not configured (TURNSTILE_SITE_KEY in config.js)."; return false; }
    try { await load(); }
    catch (_) { container.textContent = "Could not load the captcha. Check your internet connection or ad-blocker and reload."; return false; }
    if (!container.isConnected) return false;
    container.textContent = "";
    if (widgetId !== null) { try { window.turnstile.remove(widgetId); } catch (_) { /* ignore */ } widgetId = null; }
    try {
      widgetId = window.turnstile.render(container, {
        sitekey: key, theme: "light", appearance: "interaction-only",
        callback: (t) => { showStatus(""); setToken(t); },
        "before-interactive-callback": () => {
          interactive = true;
          showStatus("Please complete the verification check above.");
          resolveWaiters(null);
        },
        "after-interactive-callback": () => { interactive = false; showStatus(""); },
        "expired-callback": () => {
          setToken(null);
          if (widgetId !== null && window.turnstile) {
            try { window.turnstile.reset(widgetId); return; } catch (_) { /* ignore */ }
          }
          showStatus("Verification expired. Please verify again.");
        },
        "timeout-callback": () => { setToken(null); resolveWaiters(null); showStatus("Verification timed out. Please retry."); },
        "unsupported-callback": () => { setToken(null); resolveWaiters(null); showStatus("Your browser blocked Turnstile verification."); },
        "error-callback": (code) => {
          setToken(null);
          resolveWaiters(null);
          const c = code ? String(code) : "";
          if (c.startsWith("110200")) {
            showStatus(`Domain "${location.hostname}" is not authorized in Cloudflare Turnstile (Error 110200).`);
          } else {
            showStatus(c ? `Turnstile verification failed (Error ${c}). Disable ad-blockers, check system clock, or retry.` : "Turnstile verification failed. Please retry.");
          }
        }
      });
    } catch (_) {
      container.textContent = "Could not initialize Turnstile widget. Reload and try again.";
      return false;
    }
    if (onChangeCb) onChangeCb(null);
    return true;
  }
  function waitForToken(timeoutMs) {
    if (token) return Promise.resolve(token);
    if (interactive || widgetId === null) return Promise.resolve(null);
    const ms = Math.max(1000, timeoutMs || 12000);
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        waiters = waiters.filter((w) => w !== onDone);
        if (!token) showStatus("Verification timed out. Please retry.");
        resolve(token || null);
      }, ms);
      const onDone = (t) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(t || null);
      };
      waiters.push(onDone);
    });
  }
  function reset() {
    token = null;
    interactive = false;
    resolveWaiters(null);
    showStatus("");
    if (onChangeCb) onChangeCb(null);
    if (widgetId !== null && window.turnstile) { try { window.turnstile.reset(widgetId); } catch (_) { /* ignore */ } }
  }
  return { render, reset, waitForToken, token: () => token };
})();

/* ------------------------------------------------------ guest (customer) state ---- */
/* Only ids + quantities are stored in the cart. Names and prices ALWAYS come from the server, so
   editing browser storage cannot change what a guest pays. Stored per restaurant, expires after
   CONFIG.CART.TTL_HOURS. */
const Guest = (() => {
  const key = () => "dgc:guest:" + currentSlug();
  const normAddons = (arr) => (Array.isArray(arr) ? arr : [])
    .map((a) => String(typeof a === "string" ? a : (a && a.name) || "").trim().slice(0, 50))
    .filter(Boolean).slice(0, 12).sort();
  const normMod = (m) => String(m || "").trim().slice(0, 40);
  const lineKey = (id, variant, modifier, addons) =>
    `${id}__${variant === "half" ? "half" : "full"}__${normMod(modifier)}__${normAddons(addons).join("|")}`;
  const blank = () => ({
    v: 3, name: "", phone: "", updateName: true, loyaltyPoints: 0,
    table: "", token: "", isMaster: false, orderType: "dine_in", deliveryAddress: "", coupon: "", couponDiscount: 0,
    cart: [], orders: [], last: "", rid: "", ridSig: "", ts: Date.now()
  });
  function clean(o) {
    const b = blank();
    if (!o || typeof o !== "object") return b;
    b.name = String(o.name || "").slice(0, 60);
    const digits = String(o.phone || "").replace(/\D/g, "").slice(-10);
    b.phone = digits.length === 10 ? digits : "";
    b.updateName = o.updateName !== false;
    b.loyaltyPoints = Math.max(0, Math.floor(num(o.loyaltyPoints, 0)));
    b.table = TABLE_RE.test(String(o.table || "")) ? String(o.table) : "";
    b.token = /^[0-9a-f]{32}$/i.test(String(o.token || "")) ? String(o.token) : "";
    b.isMaster = !!o.isMaster;
    b.orderType = ["dine_in", "takeaway", "pickup", "delivery"].includes(o.orderType) ? o.orderType : "dine_in";
    b.deliveryAddress = String(o.deliveryAddress || "").slice(0, 250);
    b.coupon = b.phone ? String(o.coupon || "").trim().toUpperCase().slice(0, 30) : "";
    b.couponDiscount = b.coupon ? Math.max(0, num(o.couponDiscount, 0)) : 0;
    b.cart = (Array.isArray(o.cart) ? o.cart : [])
      .filter((i) => i && UUID_RE.test(String(i.id)) && Number.isInteger(i.qty) && i.qty >= 1)
      .slice(0, 40).map((i) => ({
        id: String(i.id),
        variant: i.variant === "half" ? "half" : "full",
        modifier: normMod(i.modifier),
        addons: normAddons(i.addons),
        qty: Math.min(i.qty, CONFIG.CART.MAX_QTY)
      }));
    b.orders = (Array.isArray(o.orders) ? o.orders : [])
      .filter((x) => x && UUID_RE.test(String(x.id))).slice(0, 10)
      .map((x) => ({ id: String(x.id), no: String(x.no || "").slice(0, 30) }));
    b.last = UUID_RE.test(String(o.last || "")) ? String(o.last) : "";
    b.rid = UUID_RE.test(String(o.rid || "")) ? String(o.rid) : "";
    b.ridSig = String(o.ridSig || "").slice(0, 16000);
    b.ts = num(o.ts, Date.now());
    return b;
  }
  function get() {
    try {
      const o = clean(JSON.parse(localStorage.getItem(key())));
      if (Date.now() - o.ts > CONFIG.CART.TTL_HOURS * 3600 * 1000) return blank();
      return o;
    } catch (_) { return blank(); }
  }
  function save(o) {
    o.ts = Date.now();
    try { localStorage.setItem(key(), JSON.stringify(o)); } catch (_) { /* private mode / full */ }
    return o;
  }
  function update(fn) { const o = get(); fn(o); return save(o); }
  const matchLine = (x, id, variant, modifier, addons) =>
    lineKey(x.id, x.variant, x.modifier, x.addons) === lineKey(id, variant, modifier, addons);
  const api = {
    get, update, lineKey,
    clear() { try { localStorage.removeItem(key()); } catch (_) { /* ignore */ } },
    isCheckedIn(o) { o = o || get(); return !!(o.name && o.table); },
    count(o) { return (o || get()).cart.reduce((s, i) => s + i.qty, 0); },
    qty(id, variant, modifier, addons) {
      if (modifier === undefined && addons === undefined && variant === undefined) {
        return get().cart.filter((x) => x.id === id).reduce((s, x) => s + x.qty, 0);
      }
      if (modifier === undefined && addons === undefined) {
        const v = variant === "half" ? "half" : "full";
        return get().cart.filter((x) => x.id === id && (x.variant || "full") === v).reduce((s, x) => s + x.qty, 0);
      }
      const i = get().cart.find((x) => matchLine(x, id, variant, modifier, addons));
      return i ? i.qty : 0;
    },
    add(id, variant, modifier, addons) {
      const v = variant === "half" ? "half" : "full";
      const mod = normMod(modifier), adds = normAddons(addons);
      return update((o) => {
        const i = o.cart.find((x) => matchLine(x, id, v, mod, adds));
        if (i) i.qty = Math.min(i.qty + 1, CONFIG.CART.MAX_QTY);
        else if (o.cart.length < 40) o.cart.push({ id, variant: v, modifier: mod, addons: adds, qty: 1 });
      });
    },
    setQty(id, q, variant, modifier, addons) {
      const qn = Number(q);
      if (!Number.isFinite(qn)) return get();
      const iq = Math.floor(qn);
      const v = variant === "half" ? "half" : "full";
      const mod = normMod(modifier), adds = normAddons(addons);
      return update((o) => {
        const i = o.cart.find((x) => matchLine(x, id, v, mod, adds));
        if (iq <= 0) { o.cart = o.cart.filter((x) => !matchLine(x, id, v, mod, adds)); return; }
        if (i) i.qty = Math.min(iq, CONFIG.CART.MAX_QTY);
        else if (o.cart.length < 40) o.cart.push({ id, variant: v, modifier: mod, addons: adds, qty: Math.min(iq, CONFIG.CART.MAX_QTY) });
      });
    },
    decVariant(id, variant) {
      const v = variant === "half" ? "half" : "full";
      return update((o) => {
        let idx = o.cart.findIndex((x) => matchLine(x, id, v, "", []));
        if (idx === -1) {
          for (let k = o.cart.length - 1; k >= 0; k--) {
            if (o.cart[k].id === id && (o.cart[k].variant || "full") === v) { idx = k; break; }
          }
        }
        if (idx === -1) return;
        if (o.cart[idx].qty <= 1) o.cart.splice(idx, 1);
        else o.cart[idx].qty -= 1;
      });
    },
    removeMissing(validIds, menuList) {
      let removed = 0;
      const byId = Array.isArray(menuList) ? new Map(menuList.map((m) => [m.id, m])) : null;
      update((o) => {
        const before = o.cart.length;
        const filtered = o.cart.filter((i) => {
          if (!validIds.has(i.id)) return false;
          if (!byId) return true;
          const m = byId.get(i.id);
          if (!m || !m.available) return false;
          if (i.variant === "half" && !(num(m.half_price) > 0)) return false;
          if (Array.isArray(i.addons) && i.addons.length) {
            const avail = Array.isArray(m.addons) ? m.addons : [];
            i.addons = normAddons(i.addons.filter((rn) =>
              avail.some((a) => a && String(a.name || "").trim().toLowerCase() === String(rn).trim().toLowerCase())
            ));
          }
          return true;
        });
        const merged = [];
        const byKey = new Map();
        filtered.forEach((i) => {
          const k = lineKey(i.id, i.variant, i.modifier, i.addons);
          const existing = byKey.get(k);
          if (existing) existing.qty = Math.min(existing.qty + i.qty, CONFIG.CART.MAX_QTY);
          else {
            const copy = { id: i.id, variant: i.variant, modifier: i.modifier, addons: i.addons, qty: i.qty };
            byKey.set(k, copy);
            merged.push(copy);
          }
        });
        o.cart = merged;
        removed = Math.max(0, before - o.cart.length);
      });
      return removed;
    }
  };
  return api;
})();

/* guards a customer page: must have checked in (and hold a guest session when requireSession is true) */
async function requireGuest(opts) {
  const g = Guest.get();
  if (!Guest.isCheckedIn(g)) { goTo("index.html"); return null; }
  if (opts && opts.requireSession) {
    const session = await getSession();
    if (!session) { goTo("index.html"); return null; }
  }
  return g;
}
function guestAuthError(err) {
  const msg = String((err && err.message) || "");
  if (/captcha/i.test(msg)) return "Captcha check failed. Please try again.";
  if ((err && err.status === 429) || /rate limit|too many/i.test(msg)) return "Too many requests right now. Please wait a minute or ask our staff.";
  if (/anonymous/i.test(msg) && /disabled/i.test(msg)) return "Guest ordering is not enabled yet. Please ask our staff.";
  if (/failed to fetch|network/i.test(msg)) return "No internet connection. Please try again.";
  return "Could not verify your session. Please try again.";
}
async function ensureGuestSession(captchaPromise, onVerifying) {
  const session = await getSession();
  if (session) return session;
  let captchaToken = Captcha.token();
  if (!captchaToken) {
    if (onVerifying) onVerifying();
    if (captchaPromise) await captchaPromise;
    captchaToken = Captcha.token() || await Captcha.waitForToken(12000);
  }
  if (!captchaToken) throw new AppError("Please complete the verification check above and try again.", "CAPTCHA");
  const { data, error } = await sb.auth.signInAnonymously({ options: { captchaToken } });
  if (error) {
    Captcha.reset();
    throw new AppError(guestAuthError(error), "SIGNIN", error);
  }
  return data.session;
}

/* cart lines = cart ids joined with the live menu */
function buildLines(cart, menu) {
  const byId = new Map((menu || []).map((m) => [m.id, m]));
  return (cart || []).map((c) => {
    const m = byId.get(c.id);
    if (!m) return null;
    const wantHalf = c.variant === "half";
    const hasHalf = num(m.half_price) > 0;
    const isHalf = wantHalf && hasHalf;
    const foodBase = isHalf ? num(m.base_half_price || m.half_price) : num(m.base_price);
    const foodPrice = isHalf ? num(m.half_price) : num(m.price);
    const availAddons = Array.isArray(m.addons) ? m.addons : [];
    const reqAddons = Array.isArray(c.addons) ? c.addons : [];
    let addonSum = 0;
    const matchedAddons = [];
    reqAddons.forEach((rn) => {
      const found = availAddons.find((a) => a && String(a.name || "").trim().toLowerCase() === String(rn).trim().toLowerCase());
      if (found) { addonSum += num(found.price, 0); matchedAddons.push(String(found.name).trim()); }
    });
    const mod = String(c.modifier || "").trim();
    const baseLabel = isHalf ? `${m.name} (Half)` : (hasHalf ? `${m.name} (Full)` : m.name);
    const label = baseLabel + (mod ? ` [${mod}]` : "") + (matchedAddons.length ? ` (+ ${matchedAddons.join(", ")})` : "");
    const avail = !!m.available && (!wantHalf || hasHalf);
    return {
      key: Guest.lineKey(m.id, wantHalf ? "half" : "full", mod, matchedAddons),
      id: m.id, variant: wantHalf ? "half" : "full", modifier: mod, addons: matchedAddons,
      name: label, veg: !!m.veg, available: avail,
      base: foodBase + addonSum, price: foodPrice + addonSum,
      gstRate: m.gst_rate, kotStation: m.kot_station || "Kitchen",
      offer: !!m.offer_active, qty: c.qty
    };
  }).filter(Boolean);
}


/* 5 Brand Color Theme Presets (Warm Light Hospitality Editorial Palette) */
const THEME_PRESETS = {
  gold:    { primary: "#9a6b2f", ink: "#ffffff", soft: "#fdf6ec", bg: "#f7f5f0", card: "#ffffff", panel: "#fcfbf8", border: "#e5dfd3" },
  emerald: { primary: "#0f766e", ink: "#ffffff", soft: "#ecfdf5", bg: "#f4f7f5", card: "#ffffff", panel: "#f9fcfa", border: "#d6e4dc" },
  crimson: { primary: "#c2410c", ink: "#ffffff", soft: "#fff3ed", bg: "#faf6f3", card: "#ffffff", panel: "#fdfaf7", border: "#eadcd3" },
  royal:   { primary: "#1d4ed8", ink: "#ffffff", soft: "#eff6ff", bg: "#f4f6fa", card: "#ffffff", panel: "#f8fafd", border: "#dbe3ef" },
  plum:    { primary: "#7e22ce", ink: "#ffffff", soft: "#faf5ff", bg: "#f8f5fa", card: "#ffffff", panel: "#fcfaff", border: "#e5dced" }
};
function applyThemePreset(key) {
  const t = THEME_PRESETS[key] || THEME_PRESETS.gold;
  const r = document.documentElement;
  r.style.setProperty("--primary", t.primary);
  r.style.setProperty("--primary-ink", t.ink || "#ffffff");
  r.style.setProperty("--primary-soft", t.soft || "#fdf6ec");
  r.style.setProperty("--bg-main", t.bg);
  r.style.setProperty("--bg-card", t.card);
  r.style.setProperty("--bg-panel", t.panel);
  r.style.setProperty("--border-col", t.border);
}
