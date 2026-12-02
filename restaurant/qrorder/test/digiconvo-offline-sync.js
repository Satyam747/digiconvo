/* DigiConvo Restaurant OS — Offline Billing & Auto-Sync Engine v1.0 */
(function () {
  if (window.DigiConvoSync) return;

  const DB_NAME = 'digiconvo_offline_db';
  const DB_VER = 1;
  const STORE_QUEUE = 'sync_queue';
  const STORE_CACHE = 'kv_cache';

  let dbPromise = null;
  let syncing = false;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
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
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function uuid() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'dc-' + Date.now() + '-' + Math.random().toString(16).slice(2, 10);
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
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const items = req.result || [];
        items.sort((a, b) => a.createdAt - b.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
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
    const db = await openDB();
    const record = {
      id: item.id || uuid(),
      createdAt: Date.now(),
      url: item.url,
      method: item.method || 'POST',
      headers: item.headers || { 'Content-Type': 'application/json' },
      body: typeof item.body === 'string' ? item.body : JSON.stringify(item.body || {}),
      label: item.label || 'Offline Bill'
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
    updateStatusBadge();
    return record;
  }

  async function syncNow() {
    if (syncing || !navigator.onLine) return { synced: 0, remaining: (await listQueue()).length };
    syncing = true;
    updateStatusBadge('Syncing...');
    let synced = 0;
    try {
      const items = await listQueue();
      for (const item of items) {
        try {
          const res = await fetch(item.url, {
            method: item.method,
            headers: item.headers,
            body: item.body
          });
          if (res.ok || res.status === 409) {
            await removeQueued(item.id);
            synced++;
          } else {
            break;
          }
        } catch (err) {
          break;
        }
      }
    } finally {
      syncing = false;
      updateStatusBadge();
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
      'position:fixed', 'bottom:14px', 'left:14px', 'z-index:99990',
      'display:none', 'align-items:center', 'gap:8px',
      'padding:8px 14px', 'border-radius:999px',
      'font:600 12px/1.2 system-ui,-apple-system,sans-serif',
      'box-shadow:0 6px 20px rgba(0,0,0,0.28)', 'cursor:pointer'
    ].join(';');
    pillEl.addEventListener('click', () => {
      if (navigator.onLine) syncNow();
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
        ? `Offline Mode · ${count} pending sync`
        : 'Offline Mode · Billing & Print Ready';
    } else if (count > 0) {
      el.style.display = 'flex';
      el.style.background = '#0284c7';
      el.style.color = '#ffffff';
      el.textContent = `${count} offline bill(s) ready · Tap to Sync`;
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
    updateStatusBadge();
    setTimeout(syncNow, 1200);
  });
  window.addEventListener('offline', () => updateStatusBadge());
  window.addEventListener('DOMContentLoaded', () => {
    registerServiceWorker();
    updateStatusBadge();
    if (navigator.onLine) setTimeout(syncNow, 2500);
  });

  window.DigiConvoSync = {
    cacheSet,
    cacheGet,
    queueRequest,
    listQueue,
    syncNow,
    uuid
  };
})();
