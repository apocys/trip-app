/** @type {ServiceWorkerGlobalScope} */
const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const CACHE = 'miloroute-shell-v3';
const SHELL = ['/', '/index.html', '/styles.css', '/app.js', '/i18n.mjs', '/places.mjs', '/location-i18n.mjs', '/locations.mjs', '/route-drafts.mjs', '/icons.mjs', '/charging-status.mjs', '/motion.mjs', '/provider-visuals.mjs', '/map.mjs', '/map.css', '/enhancements.css', '/assets/mascot/idle.png', '/manifest.webmanifest', '/assets/mark.svg', '/assets/milo.png', '/assets/icon-192.png', '/assets/icon-512.png'];
worker.addEventListener('install',event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(()=>worker.skipWaiting())); });
worker.addEventListener('activate',event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => worker.clients.claim())); });
worker.addEventListener('fetch',event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== worker.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/data/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => (await caches.match('/index.html')) ?? new Response('You are offline. Reconnect to load Miloroute.', {status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})));
    return;
  }
  if (SHELL.includes(url.pathname)) event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
});
