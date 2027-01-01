// App-shell cache only: do not cache camera images, user documents, OAuth or remote OCR.
const PREFIX = 'scanflow-shell-';
const CACHE = PREFIX + '4.0.10-pwa2';
const FILES = ['./studio.js?v=4.0.10','./index.html','./style.css?v=4.0.10','./app.js?v=4.0.10','./geometry.js?v=4.0.10','./geometry-worker.js?v=4.0.10','./export.js?v=4.0.10','./manifest.webmanifest','./icons/icon-192.png?v=4.0.10','./icons/icon-512.png?v=4.0.10'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting()});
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
  const isOrientationAsset = ['ocr/tesseract.min.js','ocr/worker.min.js','ocr/tesseract-core.js','ocr/tesseract-core.wasm','ocr/lang/osd.traineddata.gz'].some(path=>new URL(path,self.registration.scope).href===url.href);
  if (isOrientationAsset) {
    event.respondWith((async()=>{const cache=await caches.open('scanflow-orientation-tess7-v1');const saved=await cache.match(req);if(saved)return saved;const response=await fetch(req);if(response.ok)await cache.put(req,response.clone()).catch(()=>{});return response})());
    return
  }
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

