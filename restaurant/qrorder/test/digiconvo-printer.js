/* DigiConvo Restaurant OS — Universal Thermal Printer Module v1.0 */
(function () {
  if (window.DigiConvoPrinter) return;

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

  let webUsbDevice = null;
  let webBleChar = null;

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

  function bytesFromStr(str) {
    const clean = String(str || '').replace(/[\u20B9]/g, 'Rs.').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ');
    const out = [];
    for (let i = 0; i < clean.length; i++) out.push(clean.charCodeAt(i) & 0xFF);
    return out;
  }

  function padLine(left, right, width) {
    const l = String(left || '');
    const r = String(right || '');
    const space = Math.max(1, width - l.length - r.length);
    return l.slice(0, Math.max(1, width - r.length - 1)) + ' '.repeat(space) + r;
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

  function buildBillEscPos(order, cfg) {
    const width = Number(cfg.paperWidth) === 80 ? 48 : 32;
    const dash = '-'.repeat(width) + '\n';
    const b = [];
    const push = (...arr) => b.push(...arr);
    const line = (t) => push(...bytesFromStr(t + '\n'));

    push(0x1B, 0x40);
    push(0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01, 0x1D, 0x21, 0x11);
    line(order.restaurantName || 'DIGICONVO POS');
    push(0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00);
    if (order.address) line(order.address);
    if (order.phone) line('Ph: ' + order.phone);
    if (order.gstin) line('GSTIN: ' + order.gstin);
    if (order.fssai) line('FSSAI: ' + order.fssai);

    push(0x1B, 0x61, 0x00);
    line(dash.trim());
    line(padLine('Bill: ' + (order.invoiceNo || order.id || '-'), order.date || new Date().toLocaleTimeString(), width));
    if (order.table || order.orderType) {
      line(padLine(order.orderType || 'Dine-In', order.table ? 'Table: ' + order.table : '', width));
    }
    line(dash.trim());
    line(padLine('ITEM', 'QTY   AMT', width));
    line(dash.trim());

    (order.items || []).forEach((it) => {
      const name = String(it.name || 'Item');
      const qty = String(it.qty || 1);
      const amt = Number(it.total ?? (it.price || 0) * (it.qty || 1)).toFixed(2);
      const right = qty.padStart(3) + ' ' + amt.padStart(7);
      if (name.length + right.length + 1 <= width) {
        line(padLine(name, right, width));
      } else {
        line(name.slice(0, width));
        line(padLine('', right, width));
      }
    });

    line(dash.trim());
    if (order.subtotal != null) line(padLine('Subtotal', 'Rs.' + Number(order.subtotal).toFixed(2), width));
    if (order.discount) line(padLine('Discount', '-Rs.' + Number(order.discount).toFixed(2), width));
    if (order.tax) line(padLine(order.taxLabel || 'GST', 'Rs.' + Number(order.tax).toFixed(2), width));

    push(0x1B, 0x45, 0x01, 0x1D, 0x21, 0x01);
    line(padLine('GRAND TOTAL', 'Rs.' + Number(order.total || 0).toFixed(2), width));
    push(0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00);

    if (order.paymentMode) line(padLine('Paid via', order.paymentMode, width));
    line(dash.trim());

    if (order.upiUri) {
      push(...escPosQr(order.upiUri));
      push(0x1B, 0x61, 0x01);
      line('Scan UPI QR to Pay');
    }

    push(0x1B, 0x61, 0x01);
    line(order.footer || 'Thank you! Visit again.');
    push(0x0A, 0x0A, 0x0A, 0x0A);
    if (cfg.autoCut) push(0x1D, 0x56, 0x42, 0x00);
    return new Uint8Array(b);
  }

  function buildKotEscPos(order, cfg) {
    const width = Number(cfg.paperWidth) === 80 ? 48 : 32;
    const dash = '-'.repeat(width) + '\n';
    const b = [];
    const push = (...arr) => b.push(...arr);
    const line = (t) => push(...bytesFromStr(t + '\n'));

    push(0x1B, 0x40, 0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01, 0x1D, 0x21, 0x11);
    line('KOT ' + (order.token || order.table || ''));
    push(0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00);
    line((order.orderType || 'DINE-IN') + ' · ' + (order.date || new Date().toLocaleTimeString()));
    if (order.station) line('Station: ' + order.station);
    push(0x1B, 0x61, 0x00);
    line(dash.trim());

    push(0x1B, 0x45, 0x01);
    (order.items || []).forEach((it) => {
      line(padLine(String(it.name || 'Item'), 'x ' + (it.qty || 1), width));
      if (it.note) line('   * ' + it.note);
    });
    push(0x1B, 0x45, 0x00);
    line(dash.trim());
    push(0x0A, 0x0A, 0x0A, 0x0A);
    if (cfg.autoCut) push(0x1D, 0x56, 0x42, 0x00);
    return new Uint8Array(b);
  }

  function toBase64(uint8) {
    let bin = '';
    for (let i = 0; i < uint8.length; i++) bin += String.fromCharCode(uint8[i]);
    return btoa(bin);
  }

  async function sendWebUsb(bytes) {
    if (!navigator.usb) throw new Error('WebUSB is not supported in this browser.');
    if (!webUsbDevice) {
      const existing = await navigator.usb.getDevices();
      webUsbDevice = existing[0] || await navigator.usb.requestDevice({ filters: [{ classCode: 7 }] });
    }
    if (!webUsbDevice.opened) await webUsbDevice.open();
    if (webUsbDevice.configuration === null) await webUsbDevice.selectConfiguration(1);
    const intf = webUsbDevice.configuration.interfaces.find((i) =>
      i.alternate.endpoints.some((e) => e.direction === 'out')
    );
    await webUsbDevice.claimInterface(intf.interfaceNumber);
    const ep = intf.alternate.endpoints.find((e) => e.direction === 'out');
    await webUsbDevice.transferOut(ep.endpointNumber, bytes);
  }

  async function sendWebBle(bytes) {
    if (!navigator.bluetooth) throw new Error('Web Bluetooth is not supported in this browser.');
    if (!webBleChar) {
      const uuids = [
        '000018f0-0000-1000-8000-00805f9b34fb',
        '0000ff00-0000-1000-8000-00805f9b34fb',
        '0000fee7-0000-1000-8000-00805f9b34fb',
        '49535343-fe7d-4ae5-8fa9-9fafd205e455',
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2'
      ];
      const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: uuids });
      const server = await dev.gatt.connect();
      for (const u of uuids) {
        try {
          const svc = await server.getPrimaryService(u);
          const chars = await svc.getCharacteristics();
          const w = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
          if (w) { webBleChar = w; break; }
        } catch (_) {}
      }
      if (!webBleChar) throw new Error('No writable BLE printer characteristic found.');
    }
    const chunk = 80;
    for (let i = 0; i < bytes.length; i += chunk) {
      const slice = bytes.slice(i, i + chunk);
      if (webBleChar.properties.writeWithoutResponse) {
        await webBleChar.writeValueWithoutResponse(slice);
      } else {
        await webBleChar.writeValue(slice);
      }
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  async function sendEscPos(bytes, isKot) {
    const cfg = getConfig();
    const native = getNativePlugin();
    const b64 = toBase64(bytes);

    let mode = cfg.mode;
    if (mode === 'auto') {
      if (native) {
        if (isKot && cfg.kotLanIp) mode = 'native-lan';
        else if (cfg.btAddress) mode = 'native-bt';
        else if (cfg.billLanIp) mode = 'native-lan';
        else mode = 'native-usb';
      } else {
        mode = 'browser';
      }
    }

    if (mode === 'native-bt' && native) {
      if (!cfg.btAddress) throw new Error('Select a paired Bluetooth printer in Printer Settings first.');
      return native.printBluetooth({ address: cfg.btAddress, dataBase64: b64 });
    }
    if (mode === 'native-usb' && native) {
      return native.printUsb({ dataBase64: b64 });
    }
    if (mode === 'native-lan' && native) {
      const host = (isKot && cfg.kotLanIp) ? cfg.kotLanIp : cfg.billLanIp;
      if (!host) throw new Error('Enter the LAN Printer IP in Printer Settings.');
      return native.printLan({ host, port: Number(cfg.lanPort || 9100), dataBase64: b64 });
    }
    if (mode === 'webusb') return sendWebUsb(bytes);
    if (mode === 'webble') return sendWebBle(bytes);

    window.print();
    return { ok: true, fallback: 'browser' };
  }

  async function printBill(order) {
    const cfg = getConfig();
    try {
      return await sendEscPos(buildBillEscPos(order, cfg), false);
    } catch (err) {
      console.warn('[DigiConvoPrinter] Hardware print failed, falling back to browser print:', err);
      alert('Printer notice: ' + (err.message || err) + '\nOpening standard browser print.');
      window.print();
    }
  }

  async function printKot(order) {
    const cfg = getConfig();
    try {
      return await sendEscPos(buildKotEscPos(order, cfg), true);
    } catch (err) {
      console.warn('[DigiConvoPrinter] KOT print failed, falling back to browser print:', err);
      alert('KOT Printer notice: ' + (err.message || err) + '\nOpening standard browser print.');
      window.print();
    }
  }

  function openSettings() {
    const existing = document.getElementById('dc-printer-modal');
    if (existing) existing.remove();
    const cfg = getConfig();
    const native = getNativePlugin();

    const wrap = document.createElement('div');
    wrap.id = 'dc-printer-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.65);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;';
    wrap.innerHTML = `
      <div style="background:#fff;color:#0f172a;width:100%;max-width:420px;border-radius:16px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.35);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <strong style="font-size:17px;">DigiConvo Printer Setup</strong>
          <button id="dc-p-close" style="border:0;background:#f1f5f9;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">✕</button>
        </div>
        <div style="font-size:12px;color:#475569;margin-bottom:12px;">
          Environment: <strong>${native ? 'DigiConvo Android App (Native BT/USB/LAN Ready)' : 'Web Browser (PC / Chrome)'}</strong>
        </div>
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Print Mode</label>
        <select id="dc-p-mode" style="width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:10px;">
          <option value="auto" ${cfg.mode==='auto'?'selected':''}>Auto (Recommended)</option>
          ${native ? `
            <option value="native-bt" ${cfg.mode==='native-bt'?'selected':''}>Android Classic Bluetooth (Zero Watermark)</option>
            <option value="native-usb" ${cfg.mode==='native-usb'?'selected':''}>Android USB OTG Printer</option>
            <option value="native-lan" ${cfg.mode==='native-lan'?'selected':''}>Android LAN / Wi-Fi IP (Port 9100)</option>
          ` : ''}
          <option value="browser" ${cfg.mode==='browser'?'selected':''}>Browser Print (Windows --kiosk-printing)</option>
          <option value="webusb" ${cfg.mode==='webusb'?'selected':''}>Chrome Direct USB (WebUSB OTG)</option>
          <option value="webble" ${cfg.mode==='webble'?'selected':''}>Chrome Direct Bluetooth (BLE)</option>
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
                <option value="${cfg.btAddress}">${cfg.btName ? cfg.btName + ' (' + cfg.btAddress + ')' : '-- Tap Scan Paired --'}</option>
              </select>
              <button id="dc-p-scan" style="background:#0f172a;color:#fff;border:0;border-radius:8px;padding:0 12px;font-size:12px;cursor:pointer;">Scan</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <div style="flex:1;">
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Bill LAN IP (optional)</label>
              <input id="dc-p-billip" value="${cfg.billLanIp}" placeholder="192.168.1.100" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;"/>
            </div>
            <div style="flex:1;">
              <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;">Kitchen KOT IP</label>
              <input id="dc-p-kotip" value="${cfg.kotLanIp}" placeholder="192.168.1.101" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;"/>
            </div>
          </div>
        ` : ''}
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button id="dc-p-save" style="flex:1;background:#0284c7;color:#fff;border:0;border-radius:10px;padding:11px;font-weight:600;cursor:pointer;">Save</button>
          <button id="dc-p-test" style="flex:1;background:#0f172a;color:#fff;border:0;border-radius:10px;padding:11px;font-weight:600;cursor:pointer;">Test Print</button>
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
        patch.btName = btSel.options[btSel.selectedIndex]?.text || '';
      }
      const bIp = document.getElementById('dc-p-billip');
      const kIp = document.getElementById('dc-p-kotip');
      if (bIp) patch.billLanIp = bIp.value.trim();
      if (kIp) patch.kotLanIp = kIp.value.trim();
      return saveConfig(patch);
    };

    document.getElementById('dc-p-close').onclick = () => wrap.remove();
    document.getElementById('dc-p-save').onclick = () => { readForm(); wrap.remove(); };
    document.getElementById('dc-p-test').onclick = async () => {
      readForm();
      await printBill({
        restaurantName: 'DIGICONVO POS',
        address: 'Indore, Madhya Pradesh',
        invoiceNo: 'TEST-001',
        orderType: 'Counter Test',
        items: [{ name: 'Masala Chai', qty: 2, total: 60 }, { name: 'Poha Plate', qty: 1, total: 40 }],
        subtotal: 100,
        total: 100,
        paymentMode: 'UPI',
        upiUri: 'upi://pay?pa=digiconvo@upi&pn=DigiConvo&am=100&cu=INR',
        footer: 'Printer Connected Successfully!'
      });
    };

    const scanBtn = document.getElementById('dc-p-scan');
    if (scanBtn && native) {
      scanBtn.onclick = async () => {
        try {
          const res = await native.listBluetoothPrinters();
          const sel = document.getElementById('dc-p-bt');
          sel.innerHTML = '';
          (res.devices || []).forEach((d) => {
            const opt = document.createElement('option');
            opt.value = d.address;
            opt.textContent = d.name + ' (' + d.address + ')';
            if (d.address === cfg.btAddress) opt.selected = true;
            sel.appendChild(opt);
          });
          if (!res.devices || !res.devices.length) {
            alert('No paired Bluetooth printers found. Pair your printer in Android Bluetooth Settings first.');
          }
        } catch (e) {
          alert(e.message || String(e));
        }
      };
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const cfg = getConfig();
    const native = getNativePlugin();
    if (native && cfg.keepAwake && typeof native.keepScreenAwake === 'function') {
      native.keepScreenAwake({ enabled: true }).catch(() => {});
    }
  });

  window.DigiConvoPrinter = {
    getConfig,
    saveConfig,
    printBill,
    printKot,
    openSettings,
    buildBillEscPos,
    buildKotEscPos
  };
})();
