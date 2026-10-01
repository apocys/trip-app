/** Optional UI regression checks. All geography, charging and fuel API responses
 * come from deterministic fixtures in an isolated server, never upstream feeds.
 * Provider map/photo images may load normally; they are not saved or cached here.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createApp } from '../server/app.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const outputDir = process.env.QA_OUTPUT_DIR ?? 'work/qa-precise';
await mkdir(outputDir, { recursive: true });
const observations = [], lookups = [], routeRequests = [], chargingRequests = [], reverseRequests = [];
const pass = (name, evidence) => observations.push({name, result:'pass', evidence});
const fetchedAt = '2026-10-01T12:00:00Z';
const source = {name:'TEST FIXTURE — IGN-shaped response',url:'https://cartes.gouv.fr/'};
const origin = {id:'test-address-start',label:'TEST ONLY — 10 Avenue de Paris, Versailles',coordinates:[2.126,48.803],source,score:.97,type:'housenumber',address:{postcode:'78000'}};
const destination = {id:'test-address-end',label:'TEST ONLY — Place de la Comédie, Montpellier',coordinates:[3.879,43.609],source,score:.94,type:'poi',address:{postcode:'34000'}};
let variant = 'normal';
/** @type {{promise:Promise<void>,release:()=>void}|null} */
let heldRoute = null;
function routesFor(input) {
  const a=input.origin.coordinates,b=input.destination.coordinates;
  const routes=[0,1,2].map(index=>{
    const coordinates=[a,[(a[0]+b[0])/2+index*.15,(a[1]+b[1])/2],b];
    if(variant==='changed')coordinates[1][0]+=.03;
    return {id:`road-${createHash('sha256').update(JSON.stringify(coordinates)).digest('hex').slice(0,20)}`,geometry:{type:'LineString',coordinates},distanceMeters:720000+index*23000,durationSeconds:28000+index*1700};
  });
  return variant==='reorder'?[routes[2],routes[0],routes[1]]:routes;
}
const geographyProvider={
  geocode:async query=>{lookups.push(query);return {status:'ready',candidates:[query.includes('Paris')?origin:destination],source,coverage:'France',fetchedAt};},
  reverse:async coordinates=>{reverseRequests.push(coordinates);return {status:'ready',candidates:[{...origin,label:'TEST ONLY — Selected map street',coordinates:[coordinates[0]+.001,coordinates[1]+.001]}],source,coverage:'France',fetchedAt};},
  route:async input=>{routeRequests.push(structuredClone(input));if(heldRoute)await heldRoute.promise;return {status:'ready',dataMode:'provider-reference',routes:routesFor(input),fetchedAt,source:{name:'TEST FIXTURE — OSRM-shaped response',url:'https://routing.openstreetmap.de/about.html'},snappedPoints:[{coordinates:input.origin.coordinates,distanceMeters:0},{coordinates:input.destination.coordinates,distanceMeters:0}]};}
};
const chargingProvider={query:async input=>{
  chargingRequests.push(input);
  const point=(id,availability,freshness,observedAt)=>({id,connectors:['ccs'],connectorStates:{ccs:'unavailable'},powerKw:150,availability,availabilityFreshness:freshness,availabilityObservedAt:observedAt,reportedUpdatedAt:fetchedAt});
  return {status:'ready',fetchedAt,dynamicFetchedAt:fetchedAt,truncated:false,stations:[{id:'test-station',name:'TEST ONLY — Mixed reporting station',operator:'Fixture operator',address:'Fixture address',city:'Montpellier',distanceKm:1.2,reportedOpeningHours:'Not verified',reportedAccessConditions:'Not verified',sourceUrl:'https://odre.opendatasoft.com/explore/dataset/bornes-irve/',points:[point('TEST-FRESH','available','fresh',new Date(Date.now()-60000).toISOString()),point('TEST-STALE','occupied','stale',new Date(Date.now()-600000).toISOString()),point('TEST-UNMATCHED','unknown','unknown',null)]}]};
}};
const server=createApp({geographyProvider,chargingProvider,fuelProvider:{query:async()=>({status:'no-data',stations:[],fetchedAt})}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const url=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const pageErrors=[];
page.on('pageerror',error=>pageErrors.push(error.message));
page.on('dialog',dialog=>dialog.accept());
async function compare() {
  const result=page.waitForResponse(response=>response.url().endsWith('/api/route')&&response.request().method()==='POST');
  await page.click('.plan-submit');await result;
  await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */(document.querySelector('.plan-submit'))).disabled);
  await page.locator('[data-road-id]').first().waitFor();
}
async function openSaved() {
  await page.click('[data-view="saved"]');
  const result=page.waitForResponse(response=>response.url().endsWith('/api/route')&&response.request().method()==='POST');
  await page.locator('[data-open-road]').click();await result;
  await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */(document.querySelector('.plan-submit'))).disabled);
}
function holdRoute() {
  let release=()=>{};
  const promise=new Promise(resolve=>{release=()=>resolve(undefined);});
  const held={promise,release};heldRoute=held;
  return held;
}
async function holdAndSearch() {
  const held=holdRoute();
  await page.click('.plan-submit');await page.locator('#search-dialog[open]').waitFor();
  return held;
}
try {
  await page.clock.install({time:new Date()});
  await page.goto(url);
  await page.locator('.contact-card').first().waitFor({state:'attached'});
  assert.equal(await page.locator('button[data-planning-mode="precise"]').getAttribute('aria-pressed'),'true');
  await page.fill('#location-origin','10 Avenue de Paris, Versailles');
  await page.fill('#location-destination','Place de la Comédie, Montpellier');
  // Address typing is deliberately private until the explicit search action.
  await page.waitForTimeout(200);
  assert.equal(lookups.length,0);
  await page.click('[data-lookup-point="origin"]');
  await page.locator('#origin-matches .location-match').click();
  await page.click('[data-lookup-point="destination"]');
  await page.locator('#destination-matches .location-match').click();
  assert.equal(lookups.length,2);
  assert.match(await page.locator('#origin-confirmed').innerText(),/10 Avenue de Paris/);
  assert.match(await page.locator('#destination-confirmed').innerText(),/Place de la Comédie/);
  assert.doesNotMatch(await page.locator('#precise-fields').innerText(),/48\.803|43\.609/);
  await compare();
  assert.deepEqual(routeRequests[0],{origin:{label:origin.label,coordinates:origin.coordinates},destination:{label:destination.label,coordinates:destination.coordinates}});
  assert.equal(await page.locator('[data-road-id]').count(),3);
  assert.match(await page.locator('#road-options').innerText(),/Costs unconfirmed/);
  assert.doesNotMatch(await page.locator('#road-details').innerText(),/€|sample rating|Hotel des/);
  pass('Explicit address lookup and provider separation','Typing sends no request; explicit IGN candidate selection retains exact coordinates. Routing receives only labels and coordinates; three provider options show unknown trip costs.');

  const selectedPaint=()=>page.evaluate(()=>{const element=document.querySelector('.route-map__route--selected');if(!element)return null;const style=getComputedStyle(element);return {stroke:style.stroke,width:Number.parseFloat(style.strokeWidth),opacity:Number(style.opacity),filter:style.filter};});
  const expectedRgb=await page.locator('.address-dot').first().evaluate(element=>getComputedStyle(element).borderTopColor);
  for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    for(const index of [0,1,2,0]){
      await page.locator('[data-road-id]').nth(index).click();
      assert.equal(await page.locator('.route-map__route--selected').count(),1);
      const paint=await selectedPaint();assert.ok(paint);assert.equal(paint.stroke,expectedRgb);assert.equal(paint.opacity,1);assert.ok(paint.width>=7);assert.notEqual(paint.filter,'none');
      const otherPaint=await page.locator('.route-map__route:not(.route-map__route--selected)').evaluateAll(elements=>elements.map(element=>({stroke:getComputedStyle(element).stroke,opacity:Number(getComputedStyle(element).opacity),width:Number.parseFloat(getComputedStyle(element).strokeWidth)})));
      assert.equal(otherPaint.length,2);for(const other of otherPaint){assert.notEqual(other.stroke,paint.stroke);assert.ok(other.opacity<paint.opacity);assert.ok(other.width<paint.width);}
    }
    await page.screenshot({path:path.join(outputDir,`selected-road-${viewport.width}.png`)});
  }
  await page.setViewportSize({width:1440,height:1000});
  pass('Selected road remains visually distinct','The actual desktop and mobile CSS keeps exactly one opaque brand-green selected road with a wider stroke and white separation. Cycling all three alternatives preserves their lighter, thinner styling.');

  await page.fill('#location-origin','New unconfirmed starting address');
  assert.equal(await page.locator('#save-road').isDisabled(),true);
  assert.equal(await page.locator('[data-road-id]').count(),0);
  await page.click('.plan-submit');
  assert.equal(routeRequests.length,1);
  assert.equal(await page.locator('#search-dialog').getAttribute('open'),null);
  pass('Dirty address invalidation','Editing the address removes the old route and disables saving; unconfirmed text cannot silently become a route point.');

  await page.click('[data-pick-point="origin"]');
  await page.locator('.route-map__viewport').focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>(/** @type {HTMLInputElement} */(document.querySelector('#location-origin'))).value.includes('Selected map street'));
  assert.doesNotMatch(await page.locator('#location-origin').inputValue(),/\d+\.\d+,/);
  assert.equal(await page.locator('#save-road').isDisabled(),true);
  await compare();
  assert.ok(routeRequests.at(-1).origin.coordinates.every(Number.isFinite));
  const mapCoordinates=routeRequests.at(-1).origin.coordinates;
  assert.deepEqual(reverseRequests.at(-1),mapCoordinates.map(number=>Number(number.toFixed(8))));
  assert.notDeepEqual(mapCoordinates,reverseRequests.at(-1).map(number=>number+.001));
  assert.doesNotMatch(await page.locator('.route-map__viewport').getAttribute('aria-label'),/\d+\.\d+,/);
  await page.click('#swap-locations');
  assert.equal(await page.locator('[data-road-id]').count(),0);
  await compare();
  assert.deepEqual(routeRequests.at(-1).origin.coordinates,destination.coordinates);
  assert.deepEqual(routeRequests.at(-1).destination.coordinates,mapCoordinates);
  await page.click('#swap-locations');
  await compare();
  await page.click('[data-view="breaks"]');await page.selectOption('#charging-location','origin');
  await page.click('#find-charging');await page.locator('.charger-point').first().waitFor();
  assert.deepEqual(chargingRequests.at(-1).coordinates,mapCoordinates.map(number=>Number(number.toFixed(8))));
  await page.click('[data-view="planner"]');
  pass('Addressed map pin and point swap','Keyboard pin receives a nearby street label without exposing coordinates; swapping invalidates the old route and reverses confirmed points. Routing and nearby charging retain the exact chosen pin, rather than the reverse geocoder candidate.');

  // Return to the full-metadata address candidate before saving.
  await page.fill('#location-origin','10 Avenue de Paris, Versailles');
  await page.click('[data-lookup-point="origin"]');await page.locator('#origin-matches .location-match').click();
  await compare();
  const selectedId=await page.locator('[data-road-id]').last().getAttribute('data-road-id');
  await page.locator('[data-road-id]').last().click();
  await page.click('#save-road');
  const name='<img src=x onerror=alert(1)> Precise road';
  await page.fill('#trip-name',name);await page.click('#save-form button[type="submit"]');
  const draft=await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.road-drafts.v1'))[0]);
  assert.equal(draft.snapshot.origin.id,origin.id);
  assert.deepEqual(draft.snapshot.origin.source,source);
  assert.equal(draft.snapshot.selectedRouteId,selectedId);
  await page.evaluate(validDraft=>{const malformed=structuredClone(validDraft);malformed.id='invalid-local-fixture';malformed.name='INVALID LOCAL FIXTURE';malformed.preferences.party.adults=0;localStorage.setItem('miloroute.road-drafts.v1',JSON.stringify([validDraft,malformed]));},draft);
  await page.click('[data-view="saved"]');
  assert.equal(await page.locator('[data-open-road]').count(),1);
  await page.click('[data-view="planner"]');
  variant='reorder';await openSaved();
  assert.equal(await page.locator(`[data-road-id="${selectedId}"]`).getAttribute('aria-pressed'),'true');
  variant='changed';await openSaved();
  assert.match(await page.locator('#feedback').innerText(),/saved road is no longer returned/);
  assert.equal(await page.locator('[data-road-id]').first().getAttribute('aria-pressed'),'true');
  variant='normal';
  pass('Saved route identity, metadata and fallback','Stable geometry IDs preserve the selected route despite option reordering; absent saved geometry produces an explicit warning and selects the fastest returned route. Candidate metadata remains in the snapshot; malformed local preferences are excluded from listings.');

  const cancelledRestore=holdRoute();
  await page.click('[data-view="saved"]');await page.locator('[data-open-road]').click();
  await page.locator('#search-dialog[open]').waitFor();
  assert.equal(await page.locator('.saved-road-warning').count(),1);
  await page.click('#cancel-search');cancelledRestore.release();heldRoute=null;
  await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('could not be rechecked'));
  assert.equal(await page.locator('.saved-road-warning').count(),1);
  assert.equal(await page.locator(`[data-road-id="${selectedId}"]`).getAttribute('aria-pressed'),'true');
  await compare();
  assert.equal(await page.locator('.saved-road-warning').count(),0);
  assert.equal(await page.locator('#feedback').innerText(),'');
  pass('Cancelled saved-road recheck','Cancelling a pending recheck preserves the selected historical road and both visible uncertainty warnings; a subsequent successful provider response clears the historical warning.');

  await page.click('[data-view="breaks"]');
  await page.selectOption('#charging-location','destination');
  await page.click('#find-charging');await page.locator('.charger-point').first().waitFor();
  assert.deepEqual(chargingRequests.at(-1).coordinates,destination.coordinates);
  const chargers=page.locator('.charger-point');
  assert.match(await chargers.nth(0).innerText(),/Reported available/);
  assert.match(await chargers.nth(0).locator('.connector-condition').innerText(),/reported out of service/);
  assert.match(await chargers.nth(1).innerText(),/Availability unconfirmed/);
  assert.match(await chargers.nth(1).innerText(),/old report/);
  assert.match(await chargers.nth(1).locator('.connector-condition').innerText(),/condition unconfirmed/);
  assert.match(await chargers.nth(2).innerText(),/Availability unconfirmed/);
  assert.doesNotMatch(await chargers.nth(2).innerText(),/Reported available|Reported occupied/);
  assert.equal(await page.locator('.charger-point .availability.available').count(),1);
  assert.match(await page.locator('#charging-options').innerText(),/Station availability & tariff unconfirmed/);
  const chargingSource=page.locator('.charging-card .source-link').first();
  await chargingSource.focus();const focusedSource=await chargingSource.elementHandle();
  await page.clock.fastForward(180001);
  assert.match(await chargers.nth(0).locator('.availability').innerText(),/Availability unconfirmed/);
  assert.match(await chargers.nth(0).locator('.connector-condition').innerText(),/condition unconfirmed/);
  assert.equal(await focusedSource.evaluate(link=>document.activeElement===link&&link.isConnected),true);
  await page.clock.setSystemTime(new Date());
  pass('Charging reports age without losing focus','Advancing the browser clock ages the fresh point and connector reports to unknown. The original focused source link stays connected and focused, proving the update preserves the card DOM.');
  await page.selectOption('#charging-location','origin');
  assert.equal(await page.locator('.charger-point').count(),0);
  pass('Per-point charging uncertainty','A recent exact-ID report is displayed for one point; an old report and unmatched point remain unknown. Station tariffs and access remain unconfirmed.');

  await page.click('[data-view="planner"]');
  assert.equal(await page.locator('.contact-card a[href^="tel:"]').count(),4);
  await page.locator('.contact-card .property-photo figcaption').first().waitFor();
  assert.equal(await page.locator('.contact-card .property-photo figcaption a').count(),3);
  assert.ok(await page.locator('.brand-chip span').count()>0);
  assert.match(await page.locator('#contact-note').innerText(),/route access and prices unconfirmed/i);
  assert.match(await page.locator('.brand-chip').first().innerText(),/Eurociel|Total|Autogrill|Shell/);
  pass('Sourced contacts and visuals','Four real telephone links, three credited property-photo references, and readable operator names accompany logos; the directory is explicitly separate from route recommendations.');

  for(const language of ['en','fr']) {
    if(await page.locator('html').getAttribute('lang')!==language)await page.click('#language-switch');
    for(const width of [320,390,530,768,1440]) {
      await page.setViewportSize({width,height:1000});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${language} overflow at ${width}px`);
      assert.ok(await page.locator('.route-map__viewport').isVisible());
      assert.equal(await page.locator('#trip-preferences').evaluate(element=>element.open),false);
      const nav=await page.locator('.bottom-nav').boundingBox();assert.ok(nav.x>=0&&nav.x+nav.width<=width+1,`${language} navigation outside ${width}px viewport`);
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(outputDir,'precise-mobile-fr.png'),fullPage:true});
  await page.click('#language-switch');await page.setViewportSize({width:1440,height:1000});
  await page.screenshot({path:path.join(outputDir,'precise-desktop.png'),fullPage:true});
  pass('Responsive English and French','No horizontal overflow at 320, 390, 530, 768 and 1440 pixels in both languages; address options stay folded and map/navigation remain accessible.');

  const reducedRequest=await holdAndSearch();
  await page.waitForFunction(()=>(/** @type {HTMLImageElement} */(document.querySelector('#search-dialog img'))).dataset.miloState==='think');
  await page.waitForFunction(()=>(/** @type {HTMLImageElement} */(document.querySelector('#search-dialog img'))).dataset.miloPlaying==='true');
  assert.match(await page.locator('#search-dialog img').getAttribute('src'),/think-256\.webp$/);
  assert.match(await page.locator('#search-title').innerText(),/Montpellier/);
  assert.match(await page.locator('#search-scope').innerText(),/Provider road preview/);
  assert.doesNotMatch(await page.locator('#search-scope').innerText(),/sample itineraries/);
  assert.equal(await page.locator('#search-dialog progress').getAttribute('value'),null);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>document.querySelector('#search-dialog img').getAttribute('src').endsWith('think.png'));
  assert.equal(await page.locator('#search-dialog img').getAttribute('data-milo-playing'),'false');
  await page.screenshot({path:path.join(outputDir,'precise-searching.png')});
  await page.click('#cancel-search');reducedRequest.release();heldRoute=null;
  await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */(document.querySelector('.plan-submit'))).disabled);
  assert.equal(await page.locator('#search-dialog').getAttribute('open'),null);
  assert.equal(await page.locator('#search-dialog img').getAttribute('data-milo-state'),'idle');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.click('#motion-toggle');
  const pausedRequest=await holdAndSearch();
  await page.waitForFunction(()=>document.querySelector('#search-dialog img').getAttribute('src').endsWith('think.png'));
  assert.equal(await page.locator('#search-dialog img').getAttribute('data-milo-playing'),'false');
  await page.click('#cancel-search');pausedRequest.release();heldRoute=null;
  await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */(document.querySelector('.plan-submit'))).disabled);
  await page.click('#motion-toggle');
  pass('Pending request, motion preference and cancellation','Milo Think follows the real pending request. Reduced motion and manual pause use stills; cancellation closes the dialog, resets Milo and preserves the previous route. Fixture delay exists only in this test.');

  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.reload();
  assert.ok(await page.evaluate(()=>Boolean(navigator.serviceWorker.controller)));
  const cachePaths=await page.evaluate(async()=>{const key=(await caches.keys()).find(key=>key.startsWith('miloroute-shell-v'));if(!key)throw new Error('Missing shell cache');const cache=await caches.open(key);return (await cache.keys()).map(request=>new URL(request.url).pathname);});
  for(const file of ['/locations.mjs','/map.mjs','/map.css','/route-drafts.mjs','/motion.mjs','/app-shell.css','/mobile.mjs','/mobile-i18n.mjs','/navigation.mjs','/shell-i18n.mjs'])assert.ok(cachePaths.includes(file));
  assert.ok(!cachePaths.some(file=>file.startsWith('/api/')||file.startsWith('/data/')));
  await context.setOffline(true);await page.reload();
  await page.click('[data-view="saved"]');
  assert.equal(await page.locator('#road-saved-options h3').innerText(),name);
  assert.equal(await page.locator('#road-saved-options h3 img').count(),0);
  await page.locator('[data-open-road]').click();
  assert.equal(await page.locator(`[data-road-id="${selectedId}"]`).getAttribute('aria-pressed'),'true');
  await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('could not be rechecked'));
  assert.match(await page.locator('#feedback').innerText(),/could not be rechecked/);
  assert.match(await page.locator('#road-options').innerText(),/Costs unconfirmed/);
  await context.setOffline(false);
  pass('Offline precise snapshot','The versioned shell caches precise UI modules but excludes APIs and live data. An escaped saved name and selected route open offline with explicit recheck and unknown-cost warnings.');

  assert.deepEqual(pageErrors,[]);
  pass('Runtime JavaScript','No uncaught browser exceptions.');
  await writeFile(path.join(outputDir,'precise-browser-report.json'),JSON.stringify({checkedAt:new Date().toISOString(),browser:'Chromium',integration:'Isolated server with deterministic geography, charging and fuel fixtures; map and property images may load externally',observations},null,2));
  console.log(`${observations.length} precise browser checks passed. Report: ${outputDir}`);
} catch(error) {
  console.error(JSON.stringify({url:page.url(),feedback:await page.locator('#feedback').innerText(),pageErrors,lookups,routeRequests,observations},null,2));
  await page.screenshot({path:path.join(outputDir,'precise-failure.png'),fullPage:true});
  throw error;
} finally {
  heldRoute?.release();await browser.close();await new Promise(resolve=>server.close(resolve));
}
