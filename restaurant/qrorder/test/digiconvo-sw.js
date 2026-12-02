/* DigiConvo Restaurant OS — Offline Service Worker v1.2 */
const CACHE_NAME = 'digiconvo-pos-shell-v3';
const PRECACHE_URLS = [
  './manifest.json',
  './vendor/supabase.min.js',
  './dashboard.html',
  './dashboard-boot.js',
  './dashboard.css',
  './digiconvo-mobile-ux.css',
  './config.js',
  './common.js',
  './digiconvo-offline-sync.js',
  './ui.js',
  './login.js',
  './charts.js',
  './qr.js',
  './xlsx.js',
  './dashboard.js',
  './v8_dashboard.js',
  './digiconvo-printer.js',
  './digiconvo-mobile-ux.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co') || url.origin !== self.location.origin) {
    return;
  }

  const isHtml = req.mode === 'navigate' || url.pathname.endsWith('.html');
  const isJs = url.pathname.endsWith('.js');
  const isCss = url.pathname.endsWith('.css');

  event.respondWith(
    fetch(req)
      .then(async (res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          const mimeOk = (!isJs && !isCss) || (isJs && ct.includes('javascript')) || (isCss && ct.includes('css'));
          if (mimeOk) {
            const copy = res.clone();
            const cacheKey = isHtml ? url.origin + url.pathname : req;
            event.waitUntil(
              caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {})
            );
          }
          return res;
        }
        if (res && res.status >= 500) {
          const hit = (await caches.match(req)) || (isHtml ? await caches.match(url.origin + url.pathname, { ignoreSearch: true }) : null);
          if (hit) return hit;
        }
        return res;
      })
      .catch(async () => {
        const hit = (await caches.match(req)) || (isHtml ? await caches.match(url.origin + url.pathname, { ignoreSearch: true }) : null);
        return hit || new Response('Offline — please reconnect and reload.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      })
  );
});
