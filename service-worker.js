// App-shell cache only: do not cache camera images, user documents, OAuth or remote OCR.
const PREFIX = 'scanflow-shell-';
const CACHE = PREFIX + '3.4-pwa1';
const FILES = ['./index.html','./style.css','./app.js','./geometry.js','./geometry-worker.js','./export.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  const navigation = req.mode === 'navigate';
  const isShell = FILES.some(path => new URL(path, self.registration.scope).href === url.href);
  if (!navigation && !isShell) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(req);
      if (response.ok && isShell) await cache.put(req, response.clone()).catch(() => {});
      return response;
    } catch (error) {
      const cached = await cache.match(navigation ? new URL('./index.html', self.registration.scope).href : req);
      if (cached) return cached;
      throw error;
    }
  })());
});
