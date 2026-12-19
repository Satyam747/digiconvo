/* DigiConvo Restaurant OS — Offline Billing & Auto-Sync Engine v1.1 */
(function () {
  if (window.DigiConvoSync) return;

  const DB_NAME = 'digiconvo_offline_db';
  const DB_VER = 1;
  const STORE_QUEUE = 'sync_queue';
  const STORE_CACHE = 'kv_cache';

  let dbPromise = null;
  let syncing = false;
  let syncAgain = false;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_QUEUE)) {
            db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_CACHE)) {
            db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
          }
        };
        req.onblocked = () => { dbPromise = null; reject(new Error('IndexedDB blocked')); };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => { db.close(); dbPromise = null; };
          db.onclose = () => { dbPromise = null; };
          resolve(db);
        };
        req.onerror = () => { dbPromise = null; reject(req.error || new Error('IndexedDB error')); };
      } catch (err) {
        dbPromise = null;
        reject(err);
      }
    });
    return dbPromise;
  }

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    const b = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(b);
    } else {
      for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    }
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  async function cacheSet(key, value) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).put({ key, value, updatedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function cacheGet(key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => reject(req.error);
    });
  }

  async function listQueue() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, 'readonly');
        const req = tx.objectStore(STORE_QUEUE).getAll();
        req.onsuccess = () => {
          const items = (req.result || []).filter((i) => !i.failed);
          items.sort((a, b) => a.createdAt - b.createdAt);
          resolve(items);
        };
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return [];
    }
  }

  async function putQueued(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function removeQueued(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function queueRequest(item) {
    await openDB();
    const record = {
      id: item.id || uuid(),
      createdAt: Date.now(),
      url: item.url,
      method: item.method || 'POST',
      headers: item.headers || { 'Content-Type': 'application/json' },
      body: typeof item.body === 'string' ? item.body : JSON.stringify(item.body || {}),
      label: item.label || 'Offline Bill',
      attempts: 0
    };
    await putQueued(record);
    updateStatusBadge().catch(() => {});
    return record;
  }

  function isOfflineError(err) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    if (!err) return false;
    if (err.code === 'NETWORK') return true;
    const msg = String(err.message || '') + ' ' + String(err.details || '');
    return /failed to fetch|networkerror|load failed|network request failed/i.test(msg);
  }

  async function freshHeaders(baseHeaders) {
    const headers = Object.assign({}, baseHeaders || { 'Content-Type': 'application/json' });
    try {
      if (typeof CONFIG !== 'undefined' && CONFIG.SUPABASE && CONFIG.SUPABASE.ANON_KEY && !headers.apikey) {
        headers.apikey = CONFIG.SUPABASE.ANON_KEY;
      }
      if (window.sb && window.sb.auth && typeof window.sb.auth.getSession === 'function') {
        const { data } = await window.sb.auth.getSession();
        if (data && data.session && data.session.access_token) {
          headers.Authorization = 'Bearer ' + data.session.access_token;
        }
      }
    } catch (_) {}
    return headers;
  }

  async function queueRpc(fn, args, label, extra) {
    const base = typeof CONFIG !== 'undefined' && CONFIG.SUPABASE && CONFIG.SUPABASE.URL
      ? String(CONFIG.SUPABASE.URL).trim().replace(/\/+$/, '') : '';
    const anonKey = typeof CONFIG !== 'undefined' && CONFIG.SUPABASE && CONFIG.SUPABASE.ANON_KEY
      ? CONFIG.SUPABASE.ANON_KEY : '';
    if (!base || !anonKey) throw new Error('Supabase configuration missing');
    const headers = await freshHeaders({ 'Content-Type': 'application/json', apikey: anonKey });
    const record = Object.assign({
      id: (extra && extra.id) || uuid(),
      url: base + '/rest/v1/rpc/' + encodeURIComponent(fn),
      method: 'POST',
      headers,
      body: JSON.stringify(args || {}),
      label: label || fn,
      createdAt: Date.now()
    }, extra || {});
    return queueRequest(record);
  }

  async function syncNow() {
    if (!navigator.onLine) return { synced: 0, remaining: (await listQueue()).length };
    if (syncing) {
      syncAgain = true;
      return { synced: 0, remaining: (await listQueue()).length };
    }
    syncing = true;
    updateStatusBadge('Syncing...').catch(() => {});
    let synced = 0;
    try {
      do {
        syncAgain = false;
        const items = await listQueue();
        for (const item of items) {
          try {
            const headers = await freshHeaders(item.headers);
            let res = await fetch(item.url, { method: item.method, headers, body: item.body });
            if (res.status === 401 && window.sb && window.sb.auth && typeof window.sb.auth.refreshSession === 'function') {
              try {
                await window.sb.auth.refreshSession();
                const fresh = await freshHeaders(item.headers);
                res = await fetch(item.url, { method: item.method, headers: fresh, body: item.body });
              } catch (_) {}
              if (res.status === 401) {
                window.dispatchEvent(new CustomEvent('digiconvo:sync-auth-required'));
                break;
              }
            }
            if (res.ok || res.status === 409) {
              await removeQueued(item.id);
              synced++;
            } else if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
              item.attempts = (item.attempts || 0) + 1;
              if (item.attempts >= 3) {
                item.failed = true;
                item.lastStatus = res.status;
              }
              await putQueued(item);
            } else {
              break;
            }
          } catch (_) {
            break;
          }
        }
      } while (syncAgain && navigator.onLine);
    } finally {
      syncing = false;
      updateStatusBadge().catch(() => {});
    }
    const remaining = (await listQueue()).length;
    window.dispatchEvent(new CustomEvent('digiconvo:sync-complete', { detail: { synced, remaining } }));
    return { synced, remaining };
  }

  let pillEl = null;
  function ensurePill() {
    if (pillEl || !document.body) return pillEl;
    pillEl = document.createElement('div');
    pillEl.id = 'digiconvo-sync-pill';
    pillEl.style.cssText = [
      'position:fixed', 'bottom:14px', 'left:14px', 'z-index:9100',
      'display:none', 'align-items:center', 'gap:8px',
      'padding:8px 14px', 'border-radius:999px',
      'font:600 12px/1.2 system-ui,-apple-system,sans-serif',
      'box-shadow:0 6px 20px rgba(0,0,0,0.28)', 'cursor:pointer'
    ].join(';');
    pillEl.addEventListener('click', () => {
      if (navigator.onLine) syncNow().catch(() => {});
    });
    document.body.appendChild(pillEl);
    return pillEl;
  }

  async function updateStatusBadge(overrideText) {
    const el = ensurePill();
    if (!el) return;
    const count = (await listQueue()).length;
    if (overrideText) {
      el.style.display = 'flex';
      el.style.background = '#0284c7';
      el.style.color = '#ffffff';
      el.textContent = overrideText;
      return;
    }
    if (!navigator.onLine) {
      el.style.display = 'flex';
      el.style.background = '#b45309';
      el.style.color = '#ffffff';
      el.textContent = count > 0
        ? `Offline · ${count} pending sync`
        : 'Offline · Reconnecting...';
    } else if (count > 0) {
      el.style.display = 'flex';
      el.style.background = '#0284c7';
      el.style.color = '#ffffff';
      el.textContent = `${count} offline action(s) ready · Tap to Sync`;
    } else {
      el.style.display = 'none';
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./digiconvo-sw.js').catch(() => {});
    }
  }

  window.addEventListener('online', () => {
    updateStatusBadge().catch(() => {});
    setTimeout(() => { syncNow().catch(() => {}); }, 1200);
  });
  window.addEventListener('offline', () => { updateStatusBadge().catch(() => {}); });
  window.addEventListener('DOMContentLoaded', () => {
    registerServiceWorker();
    updateStatusBadge().catch(() => {});
    if (navigator.onLine) setTimeout(() => { syncNow().catch(() => {}); }, 2500);
  });

  window.DigiConvoSync = {
    cacheSet,
    cacheGet,
    queueRequest,
    queueRpc,
    isOfflineError,
    listQueue,
    syncNow,
    uuid
  };
})();
