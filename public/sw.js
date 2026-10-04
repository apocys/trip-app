/** @type {ServiceWorkerGlobalScope} */
const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const CACHE = 'miloroute-shell-v133-2a224b85dbb28f57c0d67131bf07a2bd4248168f306735ae62ac22b5bfe93f34';
const RELEASE = '2a224b85dbb28f57c0d67131bf07a2bd4248168f306735ae62ac22b5bfe93f34';
const SHELL = ['/planner-response.mjs', '/navigation-stop-context.mjs','/sample-drafts.mjs','/navigation-progress.mjs','/navigation-journey-ui.mjs','/navigation-journey.css','/trip-stop-change.mjs','/trip-stop-change-ui.mjs', '/trip-recheck.mjs', '/trip-recheck-ui.mjs','/trip-stop-change.css','/trip-timeline.mjs','/trip-timeline-ui.mjs','/trip-timeline-i18n.mjs','/trip-timeline.css','/guided-trip-flow.mjs','/guided-trip-i18n.mjs','/ev-session-clock.mjs','/ev-arrival-preview.mjs','/mobile-field-focus.mjs','/app-updates.mjs','/easy-fuel-drafts.mjs', '/easy-ev-drafts.mjs', '/easy-ev-trip-drafts.mjs','/easy-joint-drafts.mjs', '/easy-venue-sources.mjs','/google-venue-link.mjs','/google-venue-details-ui.mjs','/google-venue-details-i18n.mjs','/google-venue-details.css','/google-venue-frame.js','/trip-interface-ui.mjs','/trip-interface-i18n.mjs','/trip-interface.css','/easy-hotel-drafts.mjs','/easy-trip-drafts.mjs','/meal-source-preparation.mjs','/stay-source-preparation.mjs','/energy-source-preparation.mjs','/trip-source-preparation-ui.mjs','/trip-source-preparation-i18n.mjs','/trip-source-preparation.css','/trip-input-review.mjs','/trip-input-review-ui.mjs','/trip-input-review-i18n.mjs','/trip-input-review.css','/trip-meals.mjs','/shared/road-sphere.mjs','/meal-road-position.mjs','/shared/road-stops.mjs','/restaurant-cards.mjs','/meal-road-search.mjs','/meal-road-search-ui.mjs','/meal-road-search-i18n.mjs','/restaurant-search.mjs','/restaurant-search-ui.mjs','/restaurant-search-i18n.mjs','/restaurant-search.css','/meal-agenda.mjs','/meal-agenda-ui.mjs','/meal-agenda-i18n.mjs','/meal-agenda.css','/traveller-profiles.mjs','/traveller-profile-ui.mjs','/traveller-profile-i18n.mjs','/traveller-profile.css','/google-reviews.mjs','/charging-journeys.mjs','/charging-journeys-ui.mjs','/charging-journeys-i18n.mjs','/automatic-trip-assessment.mjs','/automatic-trip-journeys.mjs','/joint-trip-journeys.mjs','/fuel-purchases.mjs','/shared/fuel-purchases.mjs','/fuel-split.mjs','/shared/fuel-split.mjs','/break-reminder-ui.mjs','/break-reminder-i18n.mjs','/break-reminder.css','/trip-expenses.mjs','/trip-expenses-ui.mjs','/trip-expenses-i18n.mjs','/trip-expenses.css','/fuel-journeys.mjs','/fuel-journeys-ui.mjs','/fuel-journeys-i18n.mjs','/fuel-journeys.css','/overnight-journeys.mjs','/overnight-journeys-ui.mjs','/overnight-journeys-i18n.mjs','/overnight-journeys.css','/overnight-alternatives.mjs','/overnight-alternatives-ui.mjs','/overnight-alternatives-i18n.mjs','/overnight-alternatives.css','/area-comparison-ui.mjs','/area-comparison-i18n.mjs','/road-search.mjs','/charging-comparison.css','/charging-comparison-ui.mjs','/charging-comparison-i18n.mjs','/ev-energy.mjs','/ev-energy-i18n.mjs','/fuel-energy.mjs','/fuel-energy-i18n.mjs','/itinerary-comparison-ui.mjs','/itinerary-comparison-i18n.mjs','/itinerary-comparison.css','/stay-comparison-ui.mjs','/stay-comparison-i18n.mjs','/stay-comparison.css','/energy-plan-ui.mjs','/energy-plan-i18n.mjs','/energy-plan.css','/trip-schedule.mjs','/trip-schedule-ui.mjs','/trip-schedule-i18n.mjs','/trip-schedule.css','/driving-stretches.mjs','/discovery-layout.mjs','/fuel-detour-ui.mjs','/fuel-detour-i18n.mjs','/fuel-detour.css','/discovery-results.mjs','/driving-engine.mjs','/driving-ui.mjs','/driving-i18n.mjs','/driving.css','/driving-map.css','/', '/index.html', '/styles.css', '/fuel.css', '/charging-planning.css', '/charging-search.mjs', '/charging-planning-i18n.mjs', '/fuel-search.mjs', '/fuel-ui.mjs', '/fuel-i18n.mjs', '/app-shell.css', '/trip-stops.css', '/trip-stops.mjs', '/trip-stops-ui.mjs', '/trip-stops-i18n.mjs', '/live-planner.css', '/live-planner.mjs', '/live-i18n.mjs', '/ev-quotes.mjs', '/ev-i18n.mjs', '/mobile.mjs', '/mobile-i18n.mjs', '/shell-i18n.mjs', '/navigation.mjs', '/app.js', '/i18n.mjs', '/places.mjs', '/location-i18n.mjs', '/locations.mjs', '/route-drafts.mjs', '/icons.mjs', '/charging-status.mjs', '/motion.mjs', '/provider-visuals.mjs', '/map.mjs', '/map.css', '/enhancements.css', '/assets/mascot/idle.png', '/manifest.webmanifest', '/assets/mark.svg', '/assets/milo.png', '/assets/icon-192.png', '/assets/icon-512.png'];
// Natural activation only: product code never skips waiting, claims clients or reloads tabs.
/** @param {ArrayBuffer} bytes */
async function hashBytes(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(value=>value.toString(16).padStart(2,'0')).join('');}
const TYPES = /** @type {Record<string,string>} */ ({html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json'});
/** @param {string} url */
function shellType(url){return TYPES[url==='/'?'html':url.split('.').pop()??''];}
async function installShell(){
  const response=await fetch(new Request('/shell-manifest.json',{cache:'no-store'}));
  if(!response.ok||response.redirected)throw new Error('Shell manifest is unavailable.');
  const bytes=await response.arrayBuffer();if(await hashBytes(bytes)!==RELEASE)throw new Error('Shell manifest changed.');
  const manifest=JSON.parse(new TextDecoder().decode(bytes));
  if(manifest.schemaVersion!==1||!manifest.assets||Object.keys(manifest.assets).length!==SHELL.length||SHELL.some(url=>!/^[a-f0-9]{64}$/.test(manifest.assets[url])))throw new Error('Invalid shell manifest.');
  const existing=(await caches.keys()).includes(CACHE),cache=await caches.open(CACHE);
  try{
    for(let index=0;index<SHELL.length;index+=8)await Promise.all(SHELL.slice(index,index+8).map(async url=>{
      const asset=await fetch(new Request(url,{cache:'no-store'}));
      if(!asset.ok||asset.redirected||asset.headers.get('Content-Type')?.split(';')[0].trim()!==shellType(url))throw new Error('Shell asset is unavailable.');
      const data=await asset.clone().arrayBuffer();if(await hashBytes(data)!==manifest.assets[url])throw new Error('Shell asset changed.');
      await cache.put(url,asset);
    }));
  }catch(error){if(!existing)await caches.delete(CACHE);throw error;}
}
worker.addEventListener('install',event=>{event.waitUntil(installShell());});
worker.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('miloroute-shell-')&&key!==CACHE).map(key=>caches.delete(key)))));});
/** @param {string} url */
async function shellResponse(url){
  const cached=await(await caches.open(CACHE)).match(url);
  return cached??new Response('This app release is incomplete. Close all Miloroute tabs and reconnect to try again.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
}
worker.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==worker.location.origin)return;
  if(event.request.mode==='navigate'){
    if(url.pathname==='/'||url.pathname==='/index.html')event.respondWith(shellResponse('/index.html'));
    return;
  }
  if(SHELL.includes(url.pathname))event.respondWith(shellResponse(url.pathname));
});

worker.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(worker.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{const existing=clients.find(client=>new URL(client.url).origin===worker.location.origin);return existing?existing.focus():worker.clients.openWindow('/');}));});
