/* DigiConvo Restaurant OS — Universal Thermal Printer Module v1.1
 * Automatically hooks printHtml() inside the DigiConvo Android APK (zero PC impact).
 */
(function () {
  const STORAGE_KEY = 'digiconvo_printer_cfg_v1';
  const DEFAULT_CFG = {
    mode: 'auto',
    paperWidth: 58,
    autoCut: true,
    keepAwake: true,
    btAddress: '',
    btName: '',
    billLanIp: '',
    kotLanIp: '',
    lanPort: 9100
  };

  function getNativePlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.DigiConvoPrinter
      ? window.Capacitor.Plugins.DigiConvoPrinter
      : null;
  }

  function getConfig() {
    try {
      return Object.assign({}, DEFAULT_CFG, JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
    } catch (_) {
      return Object.assign({}, DEFAULT_CFG);
    }
  }

  function saveConfig(patch) {
    const next = Object.assign({}, getConfig(), patch);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    const native = getNativePlugin();
    if (native && typeof native.keepScreenAwake === 'function') {
      native.keepScreenAwake({ enabled: !!next.keepAwake }).catch(() => {});
    }
    return next;
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function normAscii(str) {
    return String(str || '').replace(/[\u20B9]/g, 'Rs.').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ');
  }
  function bytesFromStr(str) {
    const clean = normAscii(str);
    const out = [];
    for (let i = 0; i < clean.length; i++) out.push(clean.charCodeAt(i) & 0xFF);
    return out;
  }
  function wrapLines(text, width) {
    const raw = normAscii(text).replace(/\s+/g, ' ').trim();
    if (!raw) return [];
    const out = [];
    let rest = raw;
    while (rest.length > width) {
      let cut = rest.lastIndexOf(' ', width);
      if (cut < Math.floor(width * 0.4)) cut = width;
      out.push(rest.slice(0, cut).trimEnd());
      rest = rest.slice(cut).trimStart();
    }
    if (rest) out.push(rest);
    return out;
  }
  function padPairLines(left, right, width) {
    const l = normAscii(left).replace(/\s+/g, ' ').trim();
    const r = normAscii(right).replace(/\s+/g, ' ').trim();
    if (!r) return wrapLines(l, width);
    const wrapped = wrapLines(l, width);
    if (!wrapped.length) return [r.padStart(width)];
    const last = wrapped[wrapped.length - 1];
    if (last.length + 1 + r.length <= width) {
      wrapped[wrapped.length - 1] = last + ' '.repeat(width - last.length - r.length) + r;
    } else {
      wrapped.push(r.padStart(width));
    }
    return wrapped;
  }

  function escPosQr(data) {
    if (!data) return [];
    const bytes = bytesFromStr(data);
    const len = bytes.length + 3;
    const pL = len & 0xFF;
    const pH = (len >> 8) & 0xFF;
    return [
      0x1B, 0x61, 0x01,
      0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00,
      0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, 0x06,
      0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x30,
      0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30,
      ...bytes,
      0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30,
      0x0A
    ];
  }

  /* Convert existing printHtml() Bill/KOT HTML into crisp ESC/POS thermal bytes */
  function htmlToEscPos(html, cfg) {
    const width = Number(cfg.paperWidth) === 80 ? 48 : 32;
    const dash = '-'.repeat(width);
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const b = [0x1B, 0x40]; // ESC @ init
    const emitRawLine = (txt, center, bold) => {
      b.push(0x1B, 0x61, center ? 0x01 : 0x00);
      b.push(0x1B, 0x45, bold ? 0x01 : 0x00);
      b.push(...bytesFromStr(txt + '\n'));
      b.push(0x1B, 0x45, 0x00);
    };
    const line = (txt, center, bold) => {
      const parts = wrapLines(txt, width);
      parts.forEach((p) => emitRawLine(p, center, bold));
    };

    const upiNode = doc.querySelector('[data-upi]');
    const upiAttr = upiNode ? (upiNode.getAttribute('data-upi') || '') : '';
    const upiMatch = upiAttr ? [upiAttr] : String(html || '').match(/upi:\/\/pay\?[^"'\s<]+/i);
    const upiUri = upiMatch ? upiMatch[0].replace(/&amp;/gi, '&') : '';
    const body = doc.body;
    let hasScanPrompt = false;

    function walk(node, ancestorCenter) {
      if (!node) return;
      if (node.nodeType === 3) {
        const t = node.textContent.replace(/\s+/g, ' ').trim();
        if (t) {
          if (upiUri && /scan\s*upi\s*qr/i.test(t)) hasScanPrompt = true;
          line(t, !!ancestorCenter, false);
        }
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toUpperCase();
      if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'SVG') return;
      if (tag === 'HR') { emitRawLine(dash, false, false); return; }
      const clsStyle = (node.className || '') + ' ' + (node.getAttribute('style') || '');
      const hasBorderTop = /border-top\s*:/i.test(clsStyle) && !/border-top\s*:\s*(none|0)/i.test(clsStyle);
      const hasBorderBottom = /border-bottom\s*:/i.test(clsStyle) && !/border-bottom\s*:\s*(none|0)/i.test(clsStyle);
      const selfCenter = !!ancestorCenter || /center|text-align\s*:\s*center|hdr|head|foot|^c$|\bc\b|\bkotMode\b/i.test(clsStyle);
      if (tag === 'DIV' && (/\bhr\b/i.test(node.className || '') || hasBorderTop || hasBorderBottom) && !node.textContent.trim()) {
        emitRawLine(dash, false, false);
        return;
      }
      if (tag === 'TR') {
        const cells = Array.from(node.querySelectorAll('th,td')).map((c) => c.textContent.replace(/\s+/g, ' ').trim());
        const isBold = !!node.querySelector('th,b,strong') || /total|grand|\bb\b/i.test(cells.map((_, idx) => node.querySelectorAll('th,td')[idx]?.className || '').join(' ') + ' ' + cells.join(' '));
        const isKotRow = !!node.querySelector('.kotQtyCol, .kotItemCol') || !!node.closest('.kotItems, .kotMeta');
        if (cells.length >= 2) {
          if (isKotRow) {
            line(cells.filter(Boolean).join(' '), false, isBold);
          } else {
            const left = cells.slice(0, -1).join(' ');
            const right = cells[cells.length - 1];
            padPairLines(left, right, width).forEach((ln) => emitRawLine(ln, false, isBold));
          }
        } else if (cells.length === 1 && cells[0]) {
          line(cells[0], selfCenter, isBold);
        }
        return;
      }
      if (tag === 'DIV' && /justify-content\s*:\s*space-between/i.test(clsStyle) && node.children.length >= 2) {
        const kids = Array.from(node.children).map((c) => c.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
        const isBold = /font-weight\s*:\s*(700|800|900|bold)/i.test(clsStyle) || /total|grand/i.test(kids.join(' '));
        if (hasBorderTop) emitRawLine(dash, false, false);
        if (kids.length >= 2) {
          padPairLines(kids.slice(0, -1).join(' '), kids[kids.length - 1], width).forEach((ln) => emitRawLine(ln, false, isBold));
        } else if (kids[0]) {
          line(kids[0], selfCenter, isBold);
        }
        if (hasBorderBottom) emitRawLine(dash, false, false);
        return;
      }
      if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
        const t = node.textContent.replace(/\s+/g, ' ').trim();
        if (t) line(t, true, true);
        return;
      }
      if (tag === 'P' || tag === 'DIV' || tag === 'LI') {
        const hasBlocks = Array.from(node.children).some((c) =>
          ['DIV', 'P', 'TABLE', 'TR', 'HR', 'H1', 'H2', 'H3', 'UL', 'OL'].includes(c.tagName.toUpperCase())
        );
        if (!hasBlocks) {
          if (hasBorderTop) emitRawLine(dash, false, false);
          const t = node.textContent.replace(/\s+/g, ' ').trim();
          if (t) {
            if (upiUri && /scan\s*upi\s*qr/i.test(t)) hasScanPrompt = true;
            const isBold = /bold|font-weight\s*:\s*(700|800|900)|tot|grand|title|\bb\b|\bkotMode\b/i.test(clsStyle) || !!node.querySelector('b,strong');
            line(t, selfCenter, isBold);
          }
          if (hasBorderBottom) emitRawLine(dash, false, false);
          return;
        }
        if (hasBorderTop) emitRawLine(dash, false, false);
        Array.from(node.childNodes).forEach((ch) => walk(ch, selfCenter));
        if (hasBorderBottom) emitRawLine(dash, false, false);
        return;
      }
      Array.from(node.childNodes).forEach((ch) => walk(ch, selfCenter));
    }

    if (body) walk(body, false);
    if (upiUri) {
      b.push(...escPosQr(upiUri));
      if (!hasScanPrompt) emitRawLine('Scan UPI QR to Pay', true, false);
    }
    b.push(0x0A, 0x0A, 0x0A, 0x0A);
    if (cfg.autoCut) b.push(0x1D, 0x56, 0x42, 0x00);
    return new Uint8Array(b);
  }

  function toBase64(uint8) {
    let bin = '';
    for (let i = 0; i < uint8.length; i++) bin += String.fromCharCode(uint8[i]);
    return btoa(bin);
  }

  async function sendNative(bytes, isKot) {
    const cfg = getConfig();
    const native = getNativePlugin();
    const b64 = toBase64(bytes);

    let mode = cfg.mode;
    if (mode === 'auto') {
      if (isKot && cfg.kotLanIp) mode = 'native-lan';
      else if (cfg.btAddress) mode = 'native-bt';
      else if (cfg.billLanIp) mode = 'native-lan';
      else mode = 'native-usb';
    }

    if (mode === 'native-bt') {
      if (!cfg.btAddress) throw new Error('NO_PRINTER');
      return native.printBluetooth({ address: cfg.btAddress, dataBase64: b64 });
    }
    if (mode === 'native-lan') {
      const host = (isKot && cfg.kotLanIp) ? cfg.kotLanIp : cfg.billLanIp;
      if (!host) throw new Error('NO_PRINTER');
      return native.printLan({ host, port: Number(cfg.lanPort || 9100), dataBase64: b64 });
    }
    if (mode === 'native-usb') {
      return native.printUsb({ dataBase64: b64 });
    }
    throw new Error('NO_PRINTER');
  }

  async function printReceiptHtml(html) {
    const cfg = getConfig();
    const native = getNativePlugin();
    if (!native) {
      if (typeof window.showToast === 'function') window.showToast('Native thermal printer requires the DigiConvo Android App.', 'info');
      return;
    }
    const isKot = /<title>\s*KOT\b/i.test(String(html || ''));
    try {
      const bytes = htmlToEscPos(html, cfg);
      await sendNative(bytes, isKot);
      if (typeof window.showToast === 'function') {
        window.showToast((isKot ? 'KOT' : 'Bill') + ' sent to thermal printer', 'success');
      }
    } catch (err) {
      if (err && err.message === 'NO_PRINTER') {
        if (typeof window.showToast === 'function') {
          window.showToast('Connect your Bluetooth, USB, or LAN printer first', 'info');
        }
        openSettings();
      } else {
        if (typeof window.showToast === 'function') window.showToast('Printer error: ' + (err && err.message ? err.message : err), 'error');
        else alert('Printer error: ' + (err && err.message ? err.message : err));
        openSettings();
      }
    }
  }

  function openSettings() {
    const existing = document.getElementById('dc-printer-modal');
    if (existing) existing.remove();
    const cfg = getConfig();
    const native = getNativePlugin();

    const wrap = document.createElement('div');
    wrap.id = 'dc-printer-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.65);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto;font-family:system-ui,-apple-system,sans-serif;';
    wrap.innerHTML = `
      <div style="background:#fff;color:#0f172a;width:100%;max-width:420px;margin:auto;max-height:90vh;overflow-y:auto;border-radius:16px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.35);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <strong style="font-size:17px;">DigiConvo Printer Setup</strong>
          <button id="dc-p-close" style="border:0;background:#f1f5f9;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">✕</button>
        </div>
        <div style="font-size:12px;color:#475569;margin-bottom:12px;">
          Mode: <strong>${native ? 'DigiConvo Android App (Native BT / USB / LAN)' : 'Desktop Browser Print'}</strong>
        </div>
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Connection Type</label>
        <select id="dc-p-mode" style="width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:10px;">
          <option value="auto" ${cfg.mode==='auto'?'selected':''}>Auto (Recommended)</option>
          <option value="native-bt" ${cfg.mode==='native-bt'?'selected':''}>Bluetooth Thermal Printer</option>
          <option value="native-usb" ${cfg.mode==='native-usb'?'selected':''}>USB OTG Thermal Printer</option>
          <option value="native-lan" ${cfg.mode==='native-lan'?'selected':''}>LAN / Wi-Fi IP Printer (Port 9100)</option>
        </select>
        <div style="display:flex;gap:10px;margin-bottom:10px;">
          <div style="flex:1;">
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Paper Width</label>
            <select id="dc-p-width" style="width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:8px;">
              <option value="58" ${Number(cfg.paperWidth)===58?'selected':''}>58mm (2 inch)</option>
              <option value="80" ${Number(cfg.paperWidth)===80?'selected':''}>80mm (3 inch)</option>
            </select>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;padding-top:18px;">
            <input type="checkbox" id="dc-p-cut" ${cfg.autoCut?'checked':''}/> Auto-Cut
          </label>
        </div>
        ${native ? `
          <div style="margin-bottom:10px;">
            <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Paired Bluetooth Printer</label>
            <div style="display:flex;gap:8px;">
              <select id="dc-p-bt" style="flex:1;padding:9px;border:1px solid #cbd5e1;border-radius:8px;">
                <option value="${escHtml(cfg.btAddress)}">${cfg.btName ? escHtml(cfg.btName) : '-- Tap Scan Paired --'}</option>
              </select>
              <button id="dc-p-scan" type="button" style="background:#0f172a;color:#fff;border:0;border-radius:8px;padding:0 12px;font-size:12px;cursor:pointer;">Scan</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <div style="flex:1;">
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Bill LAN IP</label>
              <input id="dc-p-billip" value="${escHtml(cfg.billLanIp)}" placeholder="192.168.1.100" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;"/>
            </div>
            <div style="flex:1;">
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Kitchen KOT IP</label>
              <input id="dc-p-kotip" value="${escHtml(cfg.kotLanIp)}" placeholder="192.168.1.101" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;"/>
            </div>
          </div>
        ` : ''}
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button id="dc-p-save" type="button" style="flex:1;background:#9a6b2f;color:#fff;border:0;border-radius:10px;padding:11px;font-weight:700;cursor:pointer;">Save</button>
          ${native ? `<button id="dc-p-test" type="button" style="flex:1;background:#0f172a;color:#fff;border:0;border-radius:10px;padding:11px;font-weight:700;cursor:pointer;">Test Print</button>` : ''}
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const readForm = () => {
      const patch = {
        mode: document.getElementById('dc-p-mode').value,
        paperWidth: Number(document.getElementById('dc-p-width').value),
        autoCut: document.getElementById('dc-p-cut').checked
      };
      const btSel = document.getElementById('dc-p-bt');
      if (btSel) {
        patch.btAddress = btSel.value;
        patch.btName = btSel.value ? (btSel.options[btSel.selectedIndex]?.text || '') : '';
      }
      const bIp = document.getElementById('dc-p-billip');
      const kIp = document.getElementById('dc-p-kotip');
      if (bIp) patch.billLanIp = bIp.value.trim();
      if (kIp) patch.kotLanIp = kIp.value.trim();
      return saveConfig(patch);
    };

    document.getElementById('dc-p-close').onclick = () => wrap.remove();
    document.getElementById('dc-p-save').onclick = () => { readForm(); wrap.remove(); };
    const testBtn = document.getElementById('dc-p-test');
    if (testBtn) testBtn.onclick = async () => {
      readForm();
      await printReceiptHtml(
        '<title>Bill TEST-001</title><h2>DIGICONVO POS</h2><p class="center">Indore, Madhya Pradesh</p><hr>' +
        '<table><tr><td>Masala Chai x2</td><td>60.00</td></tr><tr><td>Poha Plate x1</td><td>40.00</td></tr>' +
        '<tr><th>GRAND TOTAL</th><th>Rs.100.00</th></tr></table><hr><p class="center">Printer Connected!</p>'
      );
    };

    const scanBtn = document.getElementById('dc-p-scan');
    if (scanBtn && native) {
      scanBtn.onclick = async () => {
        try {
          const res = await native.listBluetoothPrinters();
          const devices = (res && Array.isArray(res.devices)) ? res.devices : [];
          if (!devices.length) {
            alert('No paired Bluetooth printers found. Pair your printer in Android Bluetooth Settings first.');
            return;
          }
          const sel = document.getElementById('dc-p-bt');
          sel.innerHTML = '';
          devices.forEach((d) => {
            const opt = document.createElement('option');
            opt.value = d.address;
            opt.textContent = d.name + ' (' + d.address + ')';
            if (d.address === cfg.btAddress) opt.selected = true;
            sel.appendChild(opt);
          });
        } catch (e) {
          alert(e.message || String(e));
        }
      };
    }
  }

  /* Hook printHtml() & inject top-bar Printer icon ONLY inside the Android APK */
  function attachAndroidHooks() {
    const native = getNativePlugin();
    if (!native) return; // Desktop PC browsers stay 100% untouched

    if (typeof native.keepScreenAwake === 'function' && getConfig().keepAwake) {
      native.keepScreenAwake({ enabled: true }).catch(() => {});
    }

    if (typeof window.printHtml === 'function' && !window.printHtml.__dcWrapped) {
      const origPrintHtml = window.printHtml;
      window.printHtml = function (html) {
        if (/<title>\s*(QR codes|Master QR)\s*<\/title>|<div class="grid">/i.test(String(html || ''))) {
          return origPrintHtml(html);
        }
        return printReceiptHtml(html);
      };
      window.printHtml.__dcWrapped = true;
    }

    const ownerArea = document.querySelector('.ownerArea');
    if (ownerArea && !document.getElementById('dcTopPrinterBtn')) {
      const btn = document.createElement('button');
      btn.id = 'dcTopPrinterBtn';
      btn.type = 'button';
      btn.className = 'iconBtn';
      btn.title = 'Printer Setup';
      btn.innerHTML = '<i class="fa-solid fa-print"></i>';
      btn.onclick = openSettings;
      ownerArea.insertBefore(btn, ownerArea.firstChild);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    attachAndroidHooks();
    setTimeout(attachAndroidHooks, 1200);
  });

  window.DigiConvoPrinter = {
    getConfig,
    saveConfig,
    openSettings,
    printReceiptHtml
  };
})();
    
