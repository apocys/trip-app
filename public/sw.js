/** @type {ServiceWorkerGlobalScope} */
const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const CACHE = 'miloroute-shell-v134-a787de604a95611fe9579528f361d142d2c2b92fb7e42d5360776f5e363e718e';
const RELEASE = 'a787de604a95611fe9579528f361d142d2c2b92fb7e42d5360776f5e363e718e';
const SHELL = ["/trip-questions.mjs","/trip-session.mjs","/deferred-save.mjs","/deferred-presentation.mjs","/milo-motion.css","/milo-scenes.mjs","/milo-notifications.mjs","/motorway-areas-ui.mjs","/ev-backup.mjs","/ev-backup-ui.mjs","/easy-stop-replacement.mjs","/easy-energy-review.mjs","/trip-readiness-ui.mjs","/trip-readiness-i18n.mjs","/trip-readiness.css","/planning-operation-request.mjs","/planner-response.mjs","/navigation-stop-context.mjs","/sample-drafts.mjs","/navigation-progress.mjs","/navigation-journey-ui.mjs","/navigation-journey.css","/trip-stop-change.mjs","/trip-stop-change-ui.mjs","/trip-recheck.mjs","/trip-recheck-ui.mjs","/trip-stop-change.css","/trip-timeline.mjs","/trip-timeline-ui.mjs","/trip-timeline-i18n.mjs","/trip-timeline.css","/guided-trip-flow.mjs","/guided-trip-i18n.mjs","/ev-session-clock.mjs","/ev-arrival-preview.mjs","/mobile-field-focus.mjs","/app-updates.mjs","/easy-fuel-drafts.mjs","/easy-ev-drafts.mjs","/easy-ev-trip-drafts.mjs","/easy-joint-drafts.mjs","/easy-venue-sources.mjs","/google-venue-link.mjs","/google-venue-details-ui.mjs","/google-venue-details-i18n.mjs","/google-venue-details.css","/google-venue-frame.js","/trip-interface-ui.mjs","/trip-interface-i18n.mjs","/trip-interface.css","/easy-hotel-drafts.mjs","/easy-trip-drafts.mjs","/meal-source-preparation.mjs","/stay-source-preparation.mjs","/energy-source-preparation.mjs","/guest-countries.mjs","/trip-source-preparation-ui.mjs","/trip-source-preparation-i18n.mjs","/trip-source-preparation.css","/trip-input-review.mjs","/trip-input-review-ui.mjs","/trip-input-review-i18n.mjs","/trip-input-review.css","/trip-meals.mjs","/shared/road-sphere.mjs","/shared/stay-dining.mjs","/meal-road-position.mjs","/shared/road-stops.mjs","/restaurant-cards.mjs","/meal-road-search.mjs","/meal-road-search-ui.mjs","/meal-road-search-i18n.mjs","/restaurant-search.mjs","/restaurant-source.mjs","/restaurant-search-ui.mjs","/restaurant-search-i18n.mjs","/restaurant-search.css","/meal-agenda.mjs","/meal-agenda-ui.mjs","/meal-agenda-i18n.mjs","/meal-agenda.css","/traveller-profiles.mjs","/traveller-profile-ui.mjs","/traveller-profile-i18n.mjs","/traveller-profile.css","/google-reviews.mjs","/charging-journeys.mjs","/charging-journeys-ui.mjs","/charging-journeys-i18n.mjs","/automatic-trip-assessment.mjs","/automatic-trip-journeys.mjs","/joint-trip-journeys.mjs","/fuel-purchases.mjs","/shared/fuel-purchases.mjs","/fuel-split.mjs","/shared/fuel-split.mjs","/break-reminder-ui.mjs","/break-reminder-i18n.mjs","/break-reminder.css","/trip-expenses.mjs","/trip-expenses-ui.mjs","/trip-expenses-i18n.mjs","/trip-expenses.css","/fuel-journeys.mjs","/fuel-journeys-ui.mjs","/fuel-journeys-i18n.mjs","/fuel-journeys.css","/overnight-journeys.mjs","/overnight-journeys-ui.mjs","/overnight-journeys-i18n.mjs","/overnight-journeys.css","/overnight-alternatives.mjs","/overnight-alternatives-ui.mjs","/overnight-alternatives-i18n.mjs","/overnight-alternatives.css","/area-comparison-ui.mjs","/area-comparison-i18n.mjs","/road-search.mjs","/charging-comparison.css","/charging-comparison-ui.mjs","/charging-comparison-i18n.mjs","/ev-energy.mjs","/ev-energy-i18n.mjs","/fuel-energy.mjs","/fuel-energy-i18n.mjs","/itinerary-comparison-ui.mjs","/itinerary-comparison-i18n.mjs","/itinerary-comparison.css","/stay-comparison-ui.mjs","/stay-comparison-i18n.mjs","/stay-comparison.css","/energy-plan-ui.mjs","/energy-plan-i18n.mjs","/energy-plan.css","/trip-schedule.mjs","/ign-route-source.mjs","/trip-schedule-ui.mjs","/trip-schedule-i18n.mjs","/trip-schedule.css","/driving-stretches.mjs","/discovery-layout.mjs","/fuel-detour-ui.mjs","/fuel-detour-i18n.mjs","/fuel-detour.css","/discovery-results.mjs","/driving-engine.mjs","/driving-ui.mjs","/driving-i18n.mjs","/driving.css","/driving-map.css","/","/index.html","/styles.css","/fuel.css","/charging-planning.css","/charging-search.mjs","/charging-planning-i18n.mjs","/fuel-search.mjs","/fuel-ui.mjs","/fuel-i18n.mjs","/app-shell.css","/trip-stops.css","/trip-stops.mjs","/trip-stops-ui.mjs","/trip-stops-i18n.mjs","/live-planner.css","/live-planner.mjs","/live-i18n.mjs","/ev-quotes.mjs","/ev-i18n.mjs","/mobile.mjs","/mobile-i18n.mjs","/shell-i18n.mjs","/navigation.mjs","/app.js","/i18n.mjs","/places.mjs","/location-i18n.mjs","/locations.mjs","/location-history.mjs","/route-drafts.mjs","/icons.mjs","/charging-status.mjs","/motion.mjs","/provider-visuals.mjs","/map.mjs","/map.css","/enhancements.css","/assets/mascot/idle.png","/manifest.webmanifest","/assets/mark.svg","/assets/milo.png","/assets/icon-192.png","/assets/icon-512.png","/trip-flow.mjs","/trip-flow.css","/departure-energy-ui.mjs","/departure-energy.mjs","/departure-energy-i18n.mjs","/departure-energy.css","/personal-stops-ui.mjs","/personal-stops.mjs","/personal-stops.css","/trip-cost-summary.mjs","/fuel-reachability.mjs"];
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
    for(let index=0;index<SHELL.length;index+=8){
      const batch=await Promise.allSettled(SHELL.slice(index,index+8).map(async url=>{
        const asset=await fetch(new Request(url,{cache:'no-store'}));
        if(!asset.ok||asset.redirected||asset.headers.get('Content-Type')?.split(';')[0].trim()!==shellType(url))throw new Error('Shell asset is unavailable.');
        const data=await asset.clone().arrayBuffer();if(await hashBytes(data)!==manifest.assets[url])throw new Error('Shell asset changed.');
        await cache.put(url,asset);
      }));
      // Drain every writer before failed-candidate cleanup can remove its cache.
      const failure=batch.find(result=>result.status==='rejected');if(failure)throw failure.reason;
    }
  }catch(error){if(!existing)await caches.delete(CACHE);throw error;}
}
const REPAIR_PATH = '/__miloroute/repair';
const MANIFEST_LIMIT = 128 * 1024, ASSET_LIMIT = 2 * 1024 * 1024, TOTAL_LIMIT = 16 * 1024 * 1024, REPAIR_TIMEOUT = 45000;
/** @type {Promise<'repaired'|'failed'|'unavailable'>|null} */
let repairInFlight = null;
/** @param {string} language @param {'missing'|'failed'|'unavailable'|'repaired'} state */
function recoveryPage(language, state = 'missing') {
  const lang = language === 'fr' ? 'fr' : 'en', fr = lang === 'fr';
  const title = state === 'repaired' ? (fr ? 'Application réparée' : 'App repaired') : (fr ? 'Réparer Miloroute' : 'Repair Miloroute');
  const message = state === 'repaired' ? (fr ? 'Les fichiers de cette version sont prêts.' : 'This version’s app files are ready.') : state === 'unavailable' ? (fr ? 'Les fichiers de cette version sont indisponibles. Réessayez plus tard.' : 'This version’s files are unavailable. Try again later.') : state === 'failed' ? (fr ? 'Réparation indisponible. Reconnectez-vous et réessayez.' : 'Repair unavailable. Reconnect and retry.') : (fr ? 'Des fichiers manquent. Réparez en ligne pour retrouver vos voyages.' : 'Some app files are missing. Repair online to reopen your trips.');
  const action = state === 'repaired' ? `<a class="primary" data-shell-reopen href="/?lang=${lang}#workspace">${fr ? 'Rouvrir' : 'Reopen'}</a>` : `<form data-shell-repair method="post" action="${REPAIR_PATH}"><input type="hidden" name="lang" value="${lang}"><button class="primary" data-shell-repair-button type="submit">${state !== 'missing' ? (fr ? 'Réessayer' : 'Retry') : (fr ? 'Réparer' : 'Repair')}</button></form>`;
  return new Response(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>*{box-sizing:border-box}body{margin:0;background:#f6f7f0;color:#173b31;font:1.0625rem/1.5 system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:clamp(16px,6vw,24px)}main{width:min(100%,390px);padding:clamp(16px,6vw,28px);background:white;border:1px solid #e2e8df;border-radius:28px;box-shadow:0 12px 40px #173b3110}svg{width:56px;height:56px;color:#246a4e}h1{font-size:1.6rem;line-height:1.2;overflow-wrap:anywhere;margin:20px 0 12px}p{margin:0 0 24px}.primary{display:flex;width:100%;min-height:48px;align-items:center;justify-content:center;background:#246a4e;border:0;border-radius:16px;color:white;font:inherit;font-weight:700;text-decoration:none;padding:12px 16px;cursor:pointer}.languages{display:flex;gap:12px;margin-top:16px}.languages a{min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:12px;color:#246a4e}a:focus-visible,button:focus-visible{outline:3px solid #9f721e;outline-offset:4px}</style></head><body><main><svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="3" y="3" width="42" height="42" rx="14" fill="currentColor" opacity=".1"/><path d="M14 23a11 11 0 0 1 19-7m1-4v8h-8M34 25a11 11 0 0 1-19 7m-1 4v-8h8" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><h1 data-shell-recovery-title>${title}</h1><p data-shell-recovery-status>${message}</p>${action}<nav class="languages" aria-label="${fr ? 'Langue' : 'Language'}"><a data-recovery-language href="${REPAIR_PATH}?lang=en" lang="en" ${!fr ? 'aria-current="page"' : ''}>EN</a><a data-recovery-language href="${REPAIR_PATH}?lang=fr" lang="fr" ${fr ? 'aria-current="page"' : ''}>FR</a></nav></main></body></html>`, {status: state === 'repaired' ? 200 : 503, headers: {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
}
/** @param {Request} request */
function recoveryLanguage(request) { return new URL(request.url).searchParams.get('lang') === 'fr' || (!new URL(request.url).searchParams.has('lang') && request.headers.get('Accept-Language')?.startsWith('fr')) ? 'fr' : 'en'; }
async function shellComplete() {
  if (!(await caches.keys()).includes(CACHE)) return false;
  const cache = await caches.open(CACHE);
  for (let index = 0; index < SHELL.length; index += 8) {
    if ((await Promise.all(SHELL.slice(index,index+8).map(url => cache.match(url)))).some(response => !response)) return false;
  }
  return true;
}
/** @param {Response} response @param {number} limit @param {AbortSignal} signal */
async function boundedBody(response, limit, signal) {
  const declared = response.headers.get('Content-Length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit)) throw new Error('Response is too large.');
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  /** @type {Uint8Array[]} */ const chunks = []; let length = 0;
  try {
    while (true) {
      if (signal.aborted) throw new Error('Repair timed out.');
      const {done,value} = await repairWait(reader.read(),signal);
      if (done) break;
      length += value.byteLength; if (length > limit) throw new Error('Response is too large.'); chunks.push(value);
    }
  } finally { void reader.cancel().catch(()=>{}); }
  const bytes = new Uint8Array(length); let offset = 0; for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; } return bytes;
}
/** @template T @param {Promise<T>} operation @param {AbortSignal} signal @returns {Promise<T>} */
function repairWait(operation, signal) {
  if (signal.aborted) return Promise.reject(new Error('Repair timed out.'));
  return new Promise((resolve,reject) => {
    const abort = () => reject(new Error('Repair timed out.')); signal.addEventListener('abort',abort,{once:true});
    operation.then(value=>{signal.removeEventListener('abort',abort);resolve(value);},error=>{signal.removeEventListener('abort',abort);reject(error);});
  });
}
/** @param {string} name */
async function cleanupRepair(name) {
  const controller = new AbortController(), timeout = setTimeout(()=>controller.abort(),1000);
  try { await repairWait(caches.delete(name),controller.signal); } catch { /* Retry uses a fresh owned staging name; never delete active or unrelated caches. */ }
  finally { clearTimeout(timeout); controller.abort(); }
}
/** @returns {Promise<'repaired'|'failed'|'unavailable'>} */
async function repairShell() {
  const controller = new AbortController(), signal = controller.signal, timeout = setTimeout(()=>controller.abort(), REPAIR_TIMEOUT);
  const stagingName = `miloroute-repair-${RELEASE}-${crypto.randomUUID()}`;
  let stagingOpened = false;
  try {
    const response = await repairWait(fetch(new Request('/shell-manifest.json',{cache:'no-store',redirect:'error',signal})),signal);
    if (response.status !== 200 || response.redirected || response.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') throw new Error('Manifest unavailable.');
    const manifestBytes = await boundedBody(response,MANIFEST_LIMIT,signal);
    if (await hashBytes(manifestBytes.buffer) !== RELEASE) return 'unavailable';
    const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
    if (manifest.schemaVersion !== 1 || !manifest.assets || Object.keys(manifest.assets).length !== SHELL.length || SHELL.some(url=>!/^[a-f0-9]{64}$/.test(manifest.assets[url]))) throw new Error('Invalid manifest.');
    const opened = caches.open(stagingName).then(cache=>{stagingOpened=true;if(signal.aborted)void cleanupRepair(stagingName);return cache;});
    const staging = await repairWait(opened,signal); let total = manifestBytes.byteLength;
    for (let index = 0; index < SHELL.length; index += 8) {
      const batch = await Promise.allSettled(SHELL.slice(index,index+8).map(async url=>{
        const asset = await repairWait(fetch(new Request(url,{cache:'no-store',redirect:'error',signal})),signal);
        if (asset.status !== 200 || asset.redirected || asset.headers.get('Content-Type')?.split(';')[0].trim() !== shellType(url)) throw new Error('Asset unavailable.');
        const bytes = await boundedBody(asset,ASSET_LIMIT,signal); total += bytes.byteLength;
        if (total > TOTAL_LIMIT || await hashBytes(bytes.buffer) !== manifest.assets[url]) throw new Error('Asset changed or too large.');
        if (signal.aborted) throw new Error('Repair timed out.');
        const headers = new Headers(asset.headers); headers.delete('Content-Encoding'); headers.delete('Content-Length');
        await repairWait(staging.put(url,new Response(bytes,{status:200,headers})),signal);
      }));
      if (batch.some(result=>result.status==='rejected')) throw new Error('Repair stage failed.');
    }
    const active = await repairWait(caches.open(CACHE),signal);
    // Cache API has no multi-entry transaction: failed merges may add only verified same-release bytes.
    for (const url of SHELL) {
      const response = await repairWait(staging.match(url),signal); if (!response) throw new Error('Incomplete repair stage.');
      await repairWait(active.put(url,response),signal);
    }
    return await repairWait(shellComplete(),signal) ? 'repaired' : 'failed';
  } catch { return 'failed'; }
  finally { clearTimeout(timeout); controller.abort(); if (stagingOpened) await cleanupRepair(stagingName); }
}
/** @param {FetchEvent} event */
async function repairRequest(event) {
  let lang = 'en';
  const controller = new AbortController(), timeout = setTimeout(()=>controller.abort(),3000);
  try {
    const request = event.request, client = event.clientId ? await repairWait(worker.clients.get(event.clientId),controller.signal) : null;
    if (request.mode !== 'navigate' || request.headers.get('Origin') !== worker.location.origin || !client || new URL(client.url).origin !== worker.location.origin || request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/x-www-form-urlencoded' || new URL(request.url).search) throw new Error('Invalid form.');
    const bytes = await boundedBody(new Response(request.body),128,controller.signal), form = new URLSearchParams(new TextDecoder().decode(bytes));
    if ([...form.keys()].length !== 1 || !['en','fr'].includes(form.get('lang') ?? '')) throw new Error('Invalid language.');
    lang = form.get('lang') ?? 'en';
  } catch { return new Response('Repair request refused.',{status:403,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}}); }
  finally { clearTimeout(timeout); controller.abort(); }
  if (!repairInFlight) repairInFlight = repairShell().finally(()=>{repairInFlight=null;});
  return recoveryPage(lang,await repairInFlight);
}

worker.addEventListener('install',event=>{event.waitUntil(installShell());});
worker.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('miloroute-shell-')&&key!==CACHE).map(key=>caches.delete(key)))));});
/** @param {string} url */
async function shellResponse(url){
  const cached=await(await caches.open(CACHE)).match(url);
  return cached??new Response('This app release is incomplete. Reopen Miloroute to repair its files.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
}
worker.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==worker.location.origin)return;
  if(url.pathname===REPAIR_PATH){
    if(event.request.method==='POST'){const response=repairRequest(event);event.respondWith(response);event.waitUntil(response.then(()=>{}));}
    else if(event.request.method==='GET'&&event.request.mode==='navigate')event.respondWith(recoveryPage(recoveryLanguage(event.request)));
    return;
  }
  if(event.request.method!=='GET')return;
  if(event.request.mode==='navigate'){
    if(url.pathname==='/'||url.pathname==='/index.html')event.respondWith(shellComplete().then(complete=>complete?shellResponse('/index.html'):recoveryPage(recoveryLanguage(event.request))).catch(()=>recoveryPage(recoveryLanguage(event.request))));
    return;
  }
  if(SHELL.includes(url.pathname))event.respondWith(shellResponse(url.pathname));
});

worker.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(worker.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{const existing=clients.find(client=>new URL(client.url).origin===worker.location.origin);return existing?existing.focus():worker.clients.openWindow('/');}));});
