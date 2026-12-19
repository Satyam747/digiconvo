"use strict";
/* =============================================================================
   charts.js - Lightweight interactive SVG charts with exact hover tooltips.
   Zero external dependencies; honors strict CSP and uses common.js money/esc/num.
   ============================================================================= */
window.Charts = (() => {
  let tipEl = null;

  function ensureTip() {
    if (tipEl) return tipEl;
    tipEl = document.createElement("div");
    tipEl.className = "dgcChartTip";
    tipEl.hidden = true;
    document.body.appendChild(tipEl);
    return tipEl;
  }

  function showTip(ev, title, rows) {
    const t = ensureTip();
    const body = (rows || []).map(([k, v, col]) =>
      `<div class="dgcTipRow"><span>${esc(k)}</span><strong style="${col ? "color:" + esc(col) : ""}">${esc(v)}</strong></div>`
    ).join("");
    t.innerHTML = `<div class="dgcTipTitle">${esc(title)}</div>${body}`;
    t.hidden = false;
    const pad = 14;
    const rect = t.getBoundingClientRect();
    let x = ev.clientX + 14;
    let y = ev.clientY - rect.height - 12;
    if (x + rect.width + pad > window.innerWidth) x = Math.max(pad, ev.clientX - rect.width - 14);
    if (y < pad) y = Math.min(window.innerHeight - rect.height - pad, ev.clientY + 18);
    t.style.left = x + "px";
    t.style.top = y + "px";
  }

  function hideTip() {
    if (tipEl) tipEl.hidden = true;
  }

  if (typeof window !== "undefined") {
    window.addEventListener("scroll", hideTip, true);
    document.addEventListener("pointerdown", (ev) => {
      if (!ev.target || !ev.target.closest || !ev.target.closest("[data-tip-idx]")) hideTip();
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) hideTip(); });
  }

  function bindHoverTargets(root, getPayload) {
    if (!root) return;
    root.querySelectorAll("[data-tip-idx]").forEach((node) => {
      const idx = Number(node.getAttribute("data-tip-idx"));
      const onMove = (ev) => {
        const p = getPayload(idx);
        if (p) showTip(ev, p.title, p.rows);
      };
      node.addEventListener("mouseenter", onMove);
      node.addEventListener("mousemove", onMove);
      node.addEventListener("mouseleave", hideTip);
      node.addEventListener("click", (ev) => {
        const p = getPayload(idx);
        if (p) showTip(ev, p.title, p.rows);
      });
    });
  }

  function shortMoney(v) {
    const n = num(v, 0);
    const cur = (typeof R !== "undefined" && R && R.currency) ? R.currency : "₹";
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 100000) return sign + cur + (abs / 100000).toFixed(1).replace(/\.0$/, "") + "L";
    if (abs >= 1000) return sign + cur + (abs / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return sign + cur + Math.round(abs);
  }

  function niceTicks(maxVal, count) {
    const mx = Math.max(num(maxVal, 0), 1);
    const stepRaw = mx / Math.max(1, count - 1);
    const mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
    const norm = stepRaw / mag;
    const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
    const step = nice * mag;
    const top = Math.ceil(mx / step) * step;
    const out = [];
    for (let i = 0; i < count; i++) out.push(Math.round((top / Math.max(1, count - 1)) * i));
    return { top: Math.max(top, 1), ticks: [...new Set(out)] };
  }

  /* 1. Smooth Area + Line Chart (exact values & crosshair hover) */
  function area(el, items, opts) {
    if (!el) return;
    hideTip();
    opts = opts || {};
    const rows = Array.isArray(items) ? items : [];
    if (!rows.length) {
      el.innerHTML = `<div class="dgcChartEmpty">${esc(opts.emptyText || "No data in this period yet.")}</div>`;
      return;
    }
    const W = 640, H = 235, padL = 54, padR = 16, padT = 18, padB = 34;
    const cW = W - padL - padR, cH = H - padT - padB;
    const color = opts.color || "#0284c7";
    const color2 = opts.color2 || "#9a6b2f";
    const vals = rows.map((r) => Math.max(0, num(r.value, 0)));
    const vals2 = opts.hasSecond ? rows.map((r) => Math.max(0, num(r.value2, 0))) : [];
    const maxV = Math.max(...vals, ...(vals2.length ? vals2 : [0]), 1);
    const { top, ticks } = niceTicks(maxV, 5);
    const uid = "g" + Math.random().toString(36).slice(2, 8);

    const xOf = (i) => rows.length === 1 ? padL + cW / 2 : padL + (i / (rows.length - 1)) * cW;
    const yOf = (v) => padT + cH - (Math.max(0, num(v, 0)) / top) * cH;

    const pts = vals.map((v, i) => [xOf(i), yOf(v)]);
    let lineD = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const cx = ((x0 + x1) / 2).toFixed(1);
      lineD += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    const areaD = `${lineD} L ${pts[pts.length - 1][0].toFixed(1)} ${(padT + cH).toFixed(1)} L ${pts[0][0].toFixed(1)} ${(padT + cH).toFixed(1)} Z`;

    let line2D = "";
    if (vals2.length) {
      const p2 = vals2.map((v, i) => [xOf(i), yOf(v)]);
      line2D = `M ${p2[0][0].toFixed(1)} ${p2[0][1].toFixed(1)}`;
      for (let i = 1; i < p2.length; i++) {
        const [x0, y0] = p2[i - 1], [x1, y1] = p2[i];
        const cx = ((x0 + x1) / 2).toFixed(1);
        line2D += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      }
    }

    const stepX = Math.max(1, Math.ceil(rows.length / 8));
    const slotW = cW / Math.max(1, rows.length);
    const minEndGap = stepX > 1 ? Math.max(1, Math.ceil(stepX * 0.6)) : 1;

    el.innerHTML = `
      <svg class="dgcChartSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(opts.title || "Trend chart")}">
        <defs>
          <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.38"/>
            <stop offset="100%" stop-color="${color}" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${ticks.map((tk) => {
          const y = yOf(tk).toFixed(1);
          return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(15,23,42,0.09)" stroke-dasharray="3 4"/>
                  <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" class="dgcAxisTxt">${esc(opts.isCount ? String(tk) : shortMoney(tk))}</text>`;
        }).join("")}
        <path d="${areaD}" fill="url(#${uid})"/>
        ${rows.length === 1
          ? `<line x1="${pts[0][0].toFixed(1)}" y1="${padT}" x2="${pts[0][0].toFixed(1)}" y2="${(padT + cH).toFixed(1)}" stroke="${esc(color)}" stroke-width="1.5" stroke-dasharray="4 4" stroke-opacity="0.55"/>
             <text x="${pts[0][0].toFixed(1)}" y="${Math.max(padT + 12, pts[0][1] - 12).toFixed(1)}" text-anchor="middle" class="dgcAxisTxt" style="fill:#18181b;font-weight:800;">${esc(opts.isCount ? String(vals[0]) : shortMoney(vals[0]))}</text>`
          : `<path d="${lineD}" fill="none" stroke="${esc(color)}" stroke-width="2.6" stroke-linecap="round"/>`}
        ${line2D && rows.length > 1 ? `<path d="${line2D}" fill="none" stroke="${esc(color2)}" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round"/>` : ""}
        ${vals2.length === 1 && rows.length === 1 ? `<circle cx="${xOf(0).toFixed(1)}" cy="${yOf(vals2[0]).toFixed(1)}" r="4.2" fill="${esc(color2)}" stroke="#ffffff" stroke-width="2" class="dgcDot"/>` : ""}
        ${pts.map(([x, y], i) => {
          const showLbl = i === rows.length - 1 || (i % stepX === 0 && (rows.length - 1 - i) >= minEndGap);
          return `
          <g class="dgcPtGroup" data-tip-idx="${i}">
            <rect x="${(x - slotW / 2).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${cH}" fill="transparent" class="dgcHit"/>
            <line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + cH}" stroke="rgba(15,23,42,0.16)" class="dgcCross"/>
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rows.length === 1 ? "6.2" : "4.2"}" fill="${esc(color)}" stroke="#ffffff" stroke-width="2" class="dgcDot"/>
          </g>
          ${showLbl ? `<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" class="dgcAxisTxt">${esc(rows[i].label)}</text>` : ""}`;
        }).join("")}
      </svg>`;

    bindHoverTargets(el, (i) => {
      const r = rows[i];
      if (!r) return null;
      const tipRows = [[opts.valueLabel || "Sales", opts.isCount ? String(num(r.value, 0)) : money(r.value), color]];
      if (r.orders !== undefined) tipRows.push(["Orders", String(num(r.orders)), "#334155"]);
      if (opts.hasSecond) tipRows.push([opts.value2Label || "GST", money(r.value2), color2]);
      if (r.extra) tipRows.push([r.extraLabel || "Note", String(r.extra), "#64748b"]);
      return { title: r.tipTitle || r.label, rows: tipRows };
    });
  }

  /* 2. Vertical Rounded Bar Chart */
  function bars(el, items, opts) {
    if (!el) return;
    hideTip();
    opts = opts || {};
    const rows = Array.isArray(items) ? items : [];
    if (!rows.length) {
      el.innerHTML = `<div class="dgcChartEmpty">${esc(opts.emptyText || "No data yet.")}</div>`;
      return;
    }
    const W = 540, H = 220, padL = 52, padR = 14, padT = 18, padB = 34;
    const cW = W - padL - padR, cH = H - padT - padB;
    const maxV = Math.max(...rows.map((r) => num(r.value, 0)), 1);
    const { top, ticks } = niceTicks(maxV, 5);
    const slot = cW / rows.length;
    const bW = Math.min(36, Math.max(12, slot * 0.56));
    const color = opts.color || "#6366f1";
    const peakIdx = rows.reduce((best, r, i) => (num(r.value) > num(rows[best].value) ? i : best), 0);

    el.innerHTML = `
      <svg class="dgcChartSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(opts.title || "Bar chart")}">
        ${ticks.map((tk) => {
          const y = (padT + cH - (tk / top) * cH).toFixed(1);
          return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(15,23,42,0.09)" stroke-dasharray="3 4"/>
                  <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" class="dgcAxisTxt">${esc(opts.isCount ? String(tk) : shortMoney(tk))}</text>`;
        }).join("")}
        ${rows.map((r, i) => {
          const v = Math.max(0, num(r.value, 0));
          const h = Math.max(v > 0 ? 4 : 0, (v / top) * cH);
          const x = padL + i * slot + (slot - bW) / 2;
          const y = padT + cH - h;
          const fill = i === peakIdx ? (opts.peakColor || "#16a34a") : color;
          return `<g class="dgcBarGroup" data-tip-idx="${i}">
            <rect x="${(padL + i * slot).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${cH}" fill="transparent"/>
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bW.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${fill}" fill-opacity="0.88" class="dgcBarRect"/>
            <text x="${(x + bW / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" class="dgcAxisTxt">${esc(r.label)}</text>
          </g>`;
        }).join("")}
      </svg>`;

    bindHoverTargets(el, (i) => {
      const r = rows[i];
      if (!r) return null;
      const tip = [[opts.valueLabel || "Sales", opts.isCount ? String(num(r.value, 0)) : money(r.value), i === peakIdx ? (opts.peakColor || "#16a34a") : color]];
      if (r.orders !== undefined) tip.push(["Orders", String(num(r.orders)), "#334155"]);
      if (r.extra) tip.push([r.extraLabel || "Note", String(r.extra), "#64748b"]);
      if (i === peakIdx && num(r.value) > 0) tip.push(["Highlight", opts.peakHint || "Highest", "#15803d"]);
      return { title: r.tipTitle || r.label, rows: tip };
    });
  }

  /* 3. Interactive Donut Ring Chart + Legend */
  function donut(el, slices, opts) {
    if (!el) return;
    hideTip();
    opts = opts || {};
    const valid = (Array.isArray(slices) ? slices : []).filter((s) => num(s.value, 0) > 0);
    const total = valid.reduce((sum, s) => sum + num(s.value, 0), 0);
    if (!valid.length || total <= 0) {
      el.innerHTML = `<div class="dgcChartEmpty">${esc(opts.emptyText || "No transactions yet.")}</div>`;
      return;
    }
    const fmtVal = (v) => opts.isCount ? String(Math.round(num(v, 0))) : money(v);
    const fmtCenter = (v) => opts.isCount ? String(Math.round(num(v, 0))) : shortMoney(v);
    const size = 186, cx = 93, cy = 93, r = 68, circ = 2 * Math.PI * r;
    let acc = 0;
    const segs = valid.map((s, i) => {
      const v = num(s.value, 0);
      const frac = v / total;
      const rawLen = frac * circ;
      const gap = (valid.length > 1 && rawLen > 5) ? 3 : 0;
      const len = Math.max(valid.length > 1 ? 1.5 : 0, rawLen - gap);
      const off = -acc * circ;
      acc += frac;
      return { ...s, v, pct: Math.round(frac * 1000) / 10, len, off, i };
    });

    el.innerHTML = `
      <div class="dgcDonutWrap">
        <div class="dgcDonutSvgBox">
          <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(opts.title || "Breakdown")}">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="20"/>
            ${segs.map((s) => `
              <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${esc(s.color)}" stroke-width="20"
                stroke-dasharray="${s.len.toFixed(2)} ${(circ - s.len).toFixed(2)}"
                stroke-dashoffset="${s.off.toFixed(2)}"
                stroke-linecap="butt"
                transform="rotate(-90 ${cx} ${cy})"
                class="dgcSlice" data-tip-idx="${s.i}"/>`).join("")}
          </svg>
          <div class="dgcDonutCenter">
            <small>${esc(opts.centerLabel || "Total")}</small>
            <strong>${esc(fmtCenter(total))}</strong>
          </div>
        </div>
        <div class="dgcDonutLegend">
          ${segs.map((s) => `
            <div class="dgcLegItem" data-tip-idx="${s.i}">
              <span class="dgcLegDot" style="background:${esc(s.color)};"></span>
              <div class="dgcLegMeta">
                <div class="dgcLegName">${esc(s.label)} <span class="muted">${s.sub ? "(" + esc(s.sub) + ")" : ""}</span></div>
                <div class="dgcLegVal"><b>${esc(fmtVal(s.v))}</b> <span>${s.pct}%</span></div>
              </div>
            </div>`).join("")}
        </div>
      </div>`;

    bindHoverTargets(el, (i) => {
      const s = segs[i];
      if (!s) return null;
      const rows = [
        [opts.isCount ? "Orders" : "Amount", fmtVal(s.v), s.color],
        ["Share", s.pct + "%", "#18181b"]
      ];
      if (s.sub) rows.push(["Count", s.sub, "#64748b"]);
      return { title: s.label, rows };
    });
  }

  /* 4. Where Your Money Went (Profit & Expense Waterfall) */
  function waterfall(el, steps) {
    if (!el) return;
    hideTip();
    const rows = Array.isArray(steps) ? steps : [];
    if (!rows.length) { el.innerHTML = ""; return; }
    const maxBase = Math.max(...rows.map((r) => Math.abs(num(r.value, 0))), 1);
    el.innerHTML = `<div class="dgcWfList">${rows.map((r, i) => {
      const val = num(r.value, 0);
      const pct = Math.min(100, Math.round((Math.abs(val) / maxBase) * 100));
      const tone = r.kind === "net" ? (val >= 0 ? "#16a34a" : "#dc2626") : r.kind === "sub" ? "#d97706" : r.kind === "tax" ? "#0284c7" : "#9a6b2f";
      return `<div class="dgcWfRow" data-tip-idx="${i}">
        <div class="dgcWfHead">
          <span><strong>${esc(r.label)}</strong> ${r.hint ? `<small class="muted">${esc(r.hint)}</small>` : ""}</span>
          <strong style="color:${tone};">${r.kind === "sub" && val > 0 ? "-" : ""}${esc(money(val))}</strong>
        </div>
        <div class="dgcWfTrack"><div class="dgcWfFill" style="width:${Math.max(val !== 0 ? 3 : 0, pct)}%;background:${tone};"></div></div>
      </div>`;
    }).join("")}</div>`;

    bindHoverTargets(el, (i) => {
      const r = rows[i];
      if (!r) return null;
      const pctOfTop = Math.round((Math.abs(num(r.value)) / maxBase) * 100);
      return {
        title: r.label,
        rows: [
          ["Amount", money(r.value), r.kind === "net" ? "#15803d" : "#18181b"],
          ["Share of Sales", pctOfTop + "%", "#64748b"],
          ...(r.hint ? [["Meaning", r.hint, "#475569"]] : [])
        ]
      };
    });
  }

  /* 5. Dish Popularity vs Profit Quadrant (Plain-English Menu Matrix) */
  function quadrant(el, dishes, opts) {
    if (!el) return;
    hideTip();
    opts = opts || {};
    const valid = (Array.isArray(dishes) ? dishes : []).filter((d) => num(d.qty, 0) > 0 && d.margin_pct !== null && d.margin_pct !== undefined);
    if (valid.length < 2) {
      el.innerHTML = `<div class="dgcChartEmpty">Add recipe ingredient costs on 2+ dishes in <b>Inventory &amp; Expenses</b> to unlock the visual Dish Profit Map.</div>`;
      return;
    }
    const plotted = valid.slice(0, 40);
    const W = 540, H = 260, padL = 46, padR = 16, padT = 20, padB = 42;
    const cW = W - padL - padR, cH = H - padT - padB;
    const maxQ = Math.max(...plotted.map((d) => num(d.qty, 0)), 1);
    const avgQ = plotted.reduce((s, d) => s + num(d.qty, 0), 0) / plotted.length;
    const avgM = plotted.reduce((s, d) => s + num(d.margin_pct, 0), 0) / plotted.length;
    const maxRev = Math.max(...plotted.map((d) => num(d.revenue, 0)), 1);
    const minM = Math.min(0, ...plotted.map((d) => num(d.margin_pct, 0)));
    const maxM = Math.max(100, ...plotted.map((d) => num(d.margin_pct, 0)));

    const xOf = (q) => padL + Math.min(1, Math.max(0, q / Math.max(1, maxQ * 1.1))) * cW;
    const yOf = (m) => padT + cH - ((m - minM) / Math.max(1, maxM - minM)) * cH;
    const midX = xOf(avgQ), midY = yOf(avgM);

    const pts = plotted.map((d, i) => {
      const q = num(d.qty, 0), m = num(d.margin_pct, 0);
      const star = q >= avgQ && m >= avgM;
      const pull = q >= avgQ && m < avgM;
      const gem = q < avgQ && m >= avgM;
      const cat = star ? "Top Star (Keep & Highlight)" : pull ? "Crowd Favorite (Watch Cost)" : gem ? "Hidden Gem (Promote More)" : "Low Sales & Low Profit";
      const col = star ? "#16a34a" : pull ? "#0284c7" : gem ? "#b45309" : "#dc2626";
      const rad = 6 + Math.round((num(d.revenue, 0) / maxRev) * 10);
      return { ...d, i, x: xOf(q), y: yOf(m), rad, cat, col };
    });

    el.innerHTML = `
      <svg class="dgcChartSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Dish Popularity vs Profit">
        <rect x="${padL}" y="${padT}" width="${(midX - padL).toFixed(1)}" height="${(midY - padT).toFixed(1)}" fill="rgba(180,83,9,0.06)"/>
        <rect x="${midX.toFixed(1)}" y="${padT}" width="${(W - padR - midX).toFixed(1)}" height="${(midY - padT).toFixed(1)}" fill="rgba(22,163,74,0.07)"/>
        <rect x="${padL}" y="${midY.toFixed(1)}" width="${(midX - padL).toFixed(1)}" height="${(padT + cH - midY).toFixed(1)}" fill="rgba(220,38,38,0.05)"/>
        <rect x="${midX.toFixed(1)}" y="${midY.toFixed(1)}" width="${(W - padR - midX).toFixed(1)}" height="${(padT + cH - midY).toFixed(1)}" fill="rgba(2,132,199,0.06)"/>
        <line x1="${midX.toFixed(1)}" y1="${padT}" x2="${midX.toFixed(1)}" y2="${padT + cH}" stroke="rgba(15,23,42,0.2)" stroke-dasharray="4 4"/>
        <line x1="${padL}" y1="${midY.toFixed(1)}" x2="${W - padR}" y2="${midY.toFixed(1)}" stroke="rgba(15,23,42,0.2)" stroke-dasharray="4 4"/>
        <text x="${padL + 6}" y="${padT + 14}" class="dgcQuadLbl" fill="#b45309">Promote More</text>
        <text x="${W - padR - 6}" y="${padT + 14}" text-anchor="end" class="dgcQuadLbl" fill="#15803d">Top Stars</text>
        <text x="${padL + 6}" y="${padT + cH - 6}" class="dgcQuadLbl" fill="#dc2626">Needs Review</text>
        <text x="${W - padR - 6}" y="${padT + cH - 6}" text-anchor="end" class="dgcQuadLbl" fill="#0369a1">Crowd Favorites</text>
        ${pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.rad}" fill="${p.col}" fill-opacity="0.78" stroke="#ffffff" stroke-width="1.5" class="dgcDotBubble" data-tip-idx="${p.i}"/>`).join("")}
        <text x="${padL + cW / 2}" y="${H - 8}" text-anchor="middle" class="dgcAxisTxt">Quantity Sold (Higher &rarr;)</text>
        <text x="14" y="${padT + cH / 2}" text-anchor="middle" transform="rotate(-90 14 ${padT + cH / 2})" class="dgcAxisTxt">Profit %</text>
      </svg>`;

    bindHoverTargets(el, (i) => {
      const p = pts[i];
      if (!p) return null;
      return {
        title: p.name,
        rows: [
          ["Group", p.cat, p.col],
          ["Sold", num(p.qty) + " plates", "#334155"],
          ["Sales", money(p.revenue), "#9a6b2f"],
          ["Profit Margin", num(p.margin_pct) + "%", p.col]
        ]
      };
    });
  }

  return { area, bars, donut, waterfall, quadrant, hideTip };
})();
