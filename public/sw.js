const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];
let CACHE = 'tcs-vigie-fallback';

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch('/version.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((v) => {
        if (v && v.buildId) CACHE = `tcs-vigie-${v.buildId}`;
      })
      .catch(() => {})
      .then(() => caches.open(CACHE))
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache edge function / AI calls.
  if (url.pathname.includes('/functions/') || url.hostname !== self.location.hostname) return;

  // Version marker must always be fresh so clients detect new deploys.
  if (url.pathname === '/version.json') {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // Navigations and HTML: network-first so new deploys reach users immediately.
  const isHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('/index.html')),
        ),
    );
    return;
  }

  // Cache-first for local assets: hashed bundles are immutable, and the
  // deterministic checks must work offline.
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || Response.error()));
    }),
  );
});
