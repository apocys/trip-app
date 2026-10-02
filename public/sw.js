/** @type {ServiceWorkerGlobalScope} */
const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const CACHE = 'miloroute-shell-v59';
const SHELL = ['/overnight-alternatives.mjs','/overnight-alternatives-ui.mjs','/overnight-alternatives-i18n.mjs','/overnight-alternatives.css','/area-comparison-ui.mjs','/area-comparison-i18n.mjs','/road-search.mjs','/charging-comparison.css','/charging-comparison-ui.mjs','/charging-comparison-i18n.mjs','/ev-energy.mjs','/ev-energy-i18n.mjs','/fuel-energy.mjs','/fuel-energy-i18n.mjs','/itinerary-comparison-ui.mjs','/itinerary-comparison-i18n.mjs','/itinerary-comparison.css','/stay-comparison-ui.mjs','/stay-comparison-i18n.mjs','/stay-comparison.css','/energy-plan-ui.mjs','/energy-plan-i18n.mjs','/energy-plan.css','/trip-schedule.mjs','/trip-schedule-ui.mjs','/trip-schedule-i18n.mjs','/trip-schedule.css','/driving-stretches.mjs','/discovery-layout.mjs','/fuel-detour-ui.mjs','/fuel-detour-i18n.mjs','/fuel-detour.css','/discovery-results.mjs','/driving-engine.mjs','/driving-ui.mjs','/driving-i18n.mjs','/driving.css','/driving-map.css','/', '/index.html', '/styles.css', '/fuel.css', '/charging-planning.css', '/charging-search.mjs', '/charging-planning-i18n.mjs', '/fuel-search.mjs', '/fuel-ui.mjs', '/fuel-i18n.mjs', '/app-shell.css', '/trip-stops.css', '/trip-stops.mjs', '/trip-stops-ui.mjs', '/trip-stops-i18n.mjs', '/live-planner.css', '/live-planner.mjs', '/live-i18n.mjs', '/ev-quotes.mjs', '/ev-i18n.mjs', '/mobile.mjs', '/mobile-i18n.mjs', '/shell-i18n.mjs', '/navigation.mjs', '/app.js', '/i18n.mjs', '/places.mjs', '/location-i18n.mjs', '/locations.mjs', '/route-drafts.mjs', '/icons.mjs', '/charging-status.mjs', '/motion.mjs', '/provider-visuals.mjs', '/map.mjs', '/map.css', '/enhancements.css', '/assets/mascot/idle.png', '/manifest.webmanifest', '/assets/mark.svg', '/assets/milo.png', '/assets/icon-192.png', '/assets/icon-512.png'];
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

worker.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(worker.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{const existing=clients.find(client=>new URL(client.url).origin===worker.location.origin);return existing?existing.focus():worker.clients.openWindow('/');}));});
