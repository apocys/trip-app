import {showWholeItinerary} from './browser-navigation.mjs';
/** TEST ONLY full actual app flow. UI interactions only; no app-state injection, account or clock replacement. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {startOvernightTripFixture,dates,party,origin,destination,venues,fuel,original,fixed} from './fixtures/overnight-trip-e2e.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/roads-stays-trip-e2e');
const files=['scripts/browser-navigation.mjs','public/app.js','public/index.html','public/sw.js','public/overnight-alternatives.mjs','public/overnight-alternatives-ui.mjs','public/overnight-alternatives.css','public/overnight-alternatives-i18n.mjs','public/itinerary-comparison-ui.mjs','public/itinerary-comparison.css','public/itinerary-comparison-i18n.mjs','public/locations.mjs','public/trip-stops-ui.mjs','public/trip-schedule-ui.mjs','public/energy-plan-ui.mjs','public/live-planner.mjs','public/map.mjs','public/navigation.mjs','public/route-drafts.mjs','server/app.mjs','server/live-trip.mjs','server/itinerary-comparison.mjs','server/stay-quotes.mjs','scripts/roads-stays-trip-e2e.mjs','scripts/fixtures/overnight-trip-e2e.mjs','scripts/fixtures/overnight-alternatives-browser.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const initialHashes=await hashes(),fixture=await startOvernightTripFixture();
await mkdir(output,{recursive:true});
const reportFile=path.join(output,'roads-stays-trip-e2e-verification.json');
await unlink(reportFile).catch(error=>{if(error.code!=='ENOENT')throw error;});
const checks=[],errors=[],resourceErrors=[],external=[],screenshots=[],apiRequests=[],touchChecks=[];
const pass=(name,evidence)=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
const page=await context.newPage();page.setDefaultTimeout(15000);
page.on('pageerror',error=>errors.push(error.message));
page.on('response',response=>{const url=new URL(response.url());if(url.origin===fixture.base&&response.status()>=400)resourceErrors.push({path:url.pathname,status:response.status()});});
page.on('request',request=>{const url=new URL(request.url());if(url.origin===fixture.base&&url.pathname.startsWith('/api/'))apiRequests.push(url.pathname);});
page.on('dialog',dialog=>void dialog.accept());
await context.route('**/*',route=>{if(new URL(route.request().url()).origin===fixture.base)return route.continue();external.push(new URL(route.request().url()).hostname);return route.abort();});
await context.addInitScript(()=>{window['overnightGpsCalls']=0;Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){window['overnightGpsCalls']++;},watchPosition(){window['overnightGpsCalls']++;return 1;},clearWatch(){}}});});

async function open(selector){await page.locator(selector).evaluate(node=>{(/** @type {HTMLDetailsElement} */(node)).open=true;});}
async function chooseAddress(which,point){await page.fill(`#location-${which}`,point.label);await page.click(`[data-lookup-point="${which}"]`);await page.locator(`#${which}-matches .location-match`).first().click();}
async function addStop(point,kind,checkin=null,checkout=null){
 await open('[data-trip-stops-panel]');await page.fill('#trip-stop-query',point.label);
 await page.click('[data-trip-stop-search]');await page.locator('[data-trip-stop-match]').first().click();
 await page.selectOption('#trip-stop-kind',kind);
 if(kind==='stay'){await page.fill('#trip-stop-checkin',checkin);await page.fill('#trip-stop-checkout',checkout);}
 await page.click('[data-trip-stop-form] button[type="submit"]');
 return page.locator('[data-trip-stop-id]').last().getAttribute('data-trip-stop-id');
}
async function routeTrip(){
 const pending=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/route');
 await page.click('.plan-submit');const response=await pending;assert.equal(response.status(),200);
 const data=await response.json();await page.waitForFunction(()=>!document.querySelector('.plan-submit')?.hasAttribute('disabled'),null,{timeout:15000});
 await page.locator('[data-road-id]').first().waitFor();return data;
}
async function compare(){
 const pending=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/itinerary-comparison');
 await page.click('[data-itinerary-compare]');const response=await pending;assert.equal(response.status(),200);
 const data=await response.json();await page.waitForFunction(()=>!document.querySelector('[data-itinerary-cancel]'),null,{timeout:15000});return data;
}
async function shownStopLabels(){return page.locator('[data-trip-stop-id] .trip-stop-card-copy>strong').allTextContents();}
async function snapshotInputs(){
 const energy=await page.locator('[data-energy-path]').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>{const field=/** @type {HTMLInputElement|HTMLSelectElement} */(node);return [field.getAttribute('data-energy-path'),field instanceof HTMLInputElement&&field.type==='checkbox'?field.checked:field.value];})));
 return {energy,time:await page.locator('[data-schedule-time]').inputValue(),break:await page.locator('[data-schedule-break="0"]').inputValue(),next:await page.locator('[data-schedule-next="1"]').inputValue(),laterNext:await page.locator('[data-schedule-next="2"]').inputValue(),date:await page.locator('[name="departureDate"]').inputValue(),adults:await page.locator('[name="adults"]').inputValue(),children:await page.locator('[name="children"]').inputValue(),rooms:await page.locator('[name="rooms"]').inputValue()};
}
async function captureLayouts(){
 for(const language of ['en','fr']){
  if(await page.locator('html').getAttribute('lang')!==language)await page.click('#language-switch');
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:1000});
   if(width<=800&&await page.locator('#sheet-toggle').getAttribute('aria-expanded')==='false')await page.click('#sheet-toggle');
   await page.locator('#toast').waitFor({state:'hidden'});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   for(const selector of ['[data-overnight-stay]','.overnight-choice','[data-overnight-prepare]','[data-itinerary-compare]','[data-itinerary-apply]']){
    const control=page.locator(selector).first();await control.scrollIntoViewIfNeeded();const box=await control.boundingBox();
    assert.ok(box.width>=44&&box.height>=44,`${language}/${width}/${selector} hit size`);
    assert.equal(await control.evaluate(node=>{const box=node.getBoundingClientRect();return node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));}),true,`${language}/${width}/${selector} obstructed`);
    touchChecks.push({language,width,control:selector,widthPx:Math.round(box.width),heightPx:Math.round(box.height)});
   }
   await page.locator('#overnight-alternatives').scrollIntoViewIfNeeded();
   assert.equal(await page.locator('.overnight-choice-content').evaluateAll(nodes=>nodes.every(node=>{const card=node.closest('.overnight-choice').getBoundingClientRect();return [node,...node.children].every(child=>{const box=child.getBoundingClientRect();return box.top>=card.top-1&&box.bottom<=card.bottom+1&&box.left>=card.left-1&&box.right<=card.right+1;});})),true);
   assert.doesNotMatch(await page.locator('#overnight-alternatives').innerText(),/quoteToken|fixture-offer|3\.100000|47\.900000/);
   const choices=`roads-stays-trip-e2e-choices-${language}-${width}.png`;
   await page.screenshot({path:path.join(output,choices)});screenshots.push(choices);
   await page.locator('[data-itinerary-plan]').first().scrollIntoViewIfNeeded();
   const compared=`roads-stays-trip-e2e-comparison-${language}-${width}.png`;
   await page.screenshot({path:path.join(output,compared)});screenshots.push(compared);
  }
 }
 if(await page.locator('html').getAttribute('lang')!=='en')await page.click('#language-switch');
 await page.setViewportSize({width:1440,height:1100});
}
async function captureAppliedMap(){
 for(const language of ['en','fr']){
  if(await page.locator('html').getAttribute('lang')!==language)await page.click('#language-switch');
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:1000});
   if(width<=800&&await page.locator('#sheet-toggle').getAttribute('aria-expanded')==='true')await page.click('#sheet-toggle');
   await page.locator('#toast').waitFor({state:'hidden'});await page.waitForTimeout(120);
   assert.deepEqual(await page.locator('[data-marker]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-marker'))),['A','1','2','3','B']);
   const shot=`roads-stays-trip-e2e-applied-map-${language}-${width}.png`;
   await page.screenshot({path:path.join(output,shot)});screenshots.push(shot);
  }
 }
 if(await page.locator('html').getAttribute('lang')!=='en')await page.click('#language-switch');
 await page.setViewportSize({width:1440,height:1100});
 if(await page.locator('#sheet-toggle').getAttribute('aria-expanded')==='false')await page.click('#sheet-toggle');
}
async function checkNavigation(stage){
 await page.click('#navigate-route');await showWholeItinerary(page);await page.locator('#navigation-dialog[open]').waitFor();
 const points=[origin,fuel,{...venues[1],label:venues[1].name},fixed,destination];
 const location=point=>`${point.coordinates[1]},${point.coordinates[0]}`;
 const google=new URL(await page.locator('#navigation-links .navigation-provider').first().getAttribute('href'));
 assert.equal(google.searchParams.get('origin'),location(origin));assert.equal(google.searchParams.get('destination'),location(destination));
 assert.equal(google.searchParams.get('waypoints'),points.slice(1,-1).map(location).join('|'));
 assert.equal(await page.locator('#navigation-links .navigation-leg').count(),4);
 for(let index=0;index<4;index++){
  const leg=page.locator('#navigation-links .navigation-leg').nth(index);
  const waze=new URL(await leg.locator('a[href^="https://waze.com/ul"]').getAttribute('href'));
  const organic=new URL(await leg.locator('a[href^="om://route"]').getAttribute('href'));
  assert.equal(waze.searchParams.get('ll'),location(points[index+1]));assert.equal(waze.searchParams.get('navigate'),'yes');
  assert.equal(organic.searchParams.get('sll'),location(points[index]));assert.equal(organic.searchParams.get('dll'),location(points[index+1]));assert.equal(organic.searchParams.get('type'),'vehicle');
 }
 const shot=`roads-stays-trip-e2e-navigation-${stage}-en-desktop.png`;await page.screenshot({path:path.join(output,shot)});screenshots.push(shot);
 await page.click('#navigation-close');
}

try{
 await page.goto(fixture.base);await page.waitForFunction(()=>document.querySelector('#location-origin')&&!document.querySelector('#location-origin').hasAttribute('disabled'),null,{timeout:15000});
 await page.evaluate(()=>{const banner=document.createElement('div');banner.textContent='TEST ONLY · synthetic roads and hotel quotes · external imagery blocked · no booking or GPS';banner.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff3d9;color:#593c18;font:11px system-ui;padding:4px;text-align:center;pointer-events:none';document.body.append(banner);});
 assert.equal(fixture.calls.hotels.length,0);assert.equal(fixture.calls.comparisons.length,0);
 await open('#trip-preferences');await page.fill('[name="departureDate"]',dates.departure);
 for(const [key,value]of Object.entries(party))await page.selectOption(`[name="${key}"]`,String(value));
 await page.locator('#trip-preferences').evaluate(node=>{(/** @type {HTMLDetailsElement} */(node)).open=false;});
 await chooseAddress('origin',origin);await chooseAddress('destination',destination);
 const fuelId=await addStop(fuel,'break'),stayId=await addStop(original,'stay',dates.checkin,dates.checkout),fixedId=await addStop(fixed,'stay',dates.checkout,dates.fixedCheckout);
 await page.locator(`[data-trip-stop-reservation="${fixedId}"]`).check();
 const sourceRoad=await routeTrip();
 assert.deepEqual(sourceRoad.waypoints.map(point=>point.coordinates),[fuel.coordinates,original.coordinates,fixed.coordinates]);
 assert.deepEqual(await page.locator('[data-marker]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-marker'))),['A','1','2','3','B']);
 await open('[data-schedule-panel]');await page.fill('[data-schedule-time]','08:00');await page.fill('[data-schedule-break="0"]','20');
 await page.fill('[data-schedule-next="1"]',dates.checkout+'T08:00');await page.fill('[data-schedule-next="2"]',dates.fixedCheckout+'T08:00');
 const baseInputs=await snapshotInputs(),baseLabels=await shownStopLabels();
 pass('Actual address, stop and schedule editors create a normal trip','Five explicit geocoder selections create source-bound endpoints, a pause, a planned overnight stay and a user-reported confirmed later stay. The registered road and actual map retain A/1/2/3/B order. Dates, guests and timing come through normal form controls; no fuel or battery assumption is entered.');

 await open('[data-live-panel="hotels"]');await page.waitForFunction(()=>document.querySelectorAll('#live-anchor option').length>0,null,{timeout:15000});
 await page.fill('#live-checkin',dates.checkin);await page.fill('#live-checkout',dates.checkout);await page.fill('#live-age-0','7');await page.fill('#live-nationality','FR');
 const ratePending=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/hotels/search');await page.click('[data-live-run="hotels"]');
 const rateResponse=await ratePending;assert.equal(rateResponse.status(),200);const rates=await rateResponse.json();assert.ok(rates.quoteToken);
 if(process.env.BASELINE_ONLY!=='1')await page.locator('[data-overnight-choice]').first().waitFor();assert.equal(await page.locator('[data-overnight-choice]:checked').count(),0);
 assert.deepEqual(fixture.calls.hotels[0].children,[7]);assert.equal(fixture.calls.hotels[0].checkin,dates.checkin);assert.equal(fixture.calls.hotels[0].checkout,dates.checkout);assert.equal(fixture.calls.hotels[0].adults,party.adults);assert.equal(fixture.calls.hotels[0].rooms,party.rooms);
 if(process.env.BASELINE_ONLY==='1'){
  for(let index=0;index<Math.min(2,await page.locator('.overnight-choice').count());index++)await page.locator('.overnight-choice').nth(index).click();
  const blocked=await page.locator('[data-overnight-prepare]').isDisabled(),selected=await page.locator('[data-overnight-choice]:checked').count();
  assert.equal(blocked,true);assert.equal(fixture.calls.roads.length,1);assert.equal(fixture.calls.hotels.length,1);
  assert.equal(baseInputs.energy.joint,false);assert.equal(baseInputs.energy.capacity,'');assert.equal(baseInputs.energy.consumption,'');
  await page.locator('#overnight-alternatives').scrollIntoViewIfNeeded();await page.locator('#toast').waitFor({state:'hidden'});
  const shot='roads-stays-baseline-red.png';await page.screenshot({path:path.join(output,shot)});
  const red={status:'red',testOnly:true,verifiedAt:new Date().toISOString(),scope:'Actual ordinary app flow with normal precise address/stop/date/party/schedule controls and no energy input',problem:'Fresh source hotel offers cannot prepare alternatives unless joint energy assumptions are entered',evidence:{freshHotelCards:await page.locator('.live-hotel').count(),hotelOptions:await page.locator('[data-overnight-choice]').count(),selectedAfterTwoLabelClicks:selected,prepareDisabled:blocked,energyJoint:baseInputs.energy.joint,capacity:baseInputs.energy.capacity,consumption:baseInputs.energy.consumption,roadQueries:fixture.calls.roads.length,explicitHotelQueries:fixture.calls.hotels.length},sourceHashes:initialHashes,errors,resourceErrors,upstreamCalls:0,physicalDeviceTest:false,screenshots:[shot]};
  await writeFile(path.join(output,'roads-stays-baseline-red.json'),JSON.stringify(red,null,2)+'\n');
  console.log('Genuine ordinary-flow RED captured: no energy assumptions, fresh hotels, Prepare blocked.');
  process.exitCode=0;
 }else{
 await page.locator('.overnight-choice').nth(0).click();await page.locator('.overnight-choice').nth(1).click();assert.equal(await page.locator('[data-overnight-prepare]').isDisabled(),false);
 const switchCalls={roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length};
 await open('[data-energy-panel]');await page.locator('[data-energy-path="joint"]').check();
 assert.equal(await page.locator('[data-energy-path="joint"]').isChecked(),true);
 assert.equal(await page.locator('[data-itinerary-keep]').isDisabled(),true);assert.equal(await page.locator('[data-overnight-prepare]').count()===0||await page.locator('[data-overnight-prepare]').isDisabled(),true);
 assert.equal(await page.locator('.itinerary-estimate,.itinerary-pick').count(),0);
 assert.deepEqual({roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length},switchCalls);
 await page.locator('[data-energy-path="joint"]').uncheck();
 assert.equal(await page.locator('[data-energy-path="joint"]').isChecked(),false);assert.equal(await page.locator('[data-itinerary-keep]').isDisabled(),false);
 assert.equal(await page.locator('.itinerary-estimate,.itinerary-pick').count(),0);
 assert.deepEqual({roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length},switchCalls);
 assert.equal(await page.locator('[data-overnight-choice]:checked').count(),0);
 pass('Explicit advanced-mode switch enforces its missing inputs','With two hotels selected and basic Prepare enabled, turning joint energy planning on with blank energy fields leaves it on and blocks Prepare/Keep. It clears selections and issues no query. A second switch after a displayed basic comparison clears that cached result, and switching back does not republish it. Turning it back off restores basic Keep eligibility and the fresh source choices; no automatic selection, comparison or silent fallback occurs.');
 const beforePrepare=fixture.calls.roads.length;
 await page.locator('.overnight-choice').nth(0).click();await page.locator('.overnight-choice').nth(1).click();await page.click('[data-overnight-prepare]');
 await page.waitForFunction(()=>document.querySelectorAll('[data-itinerary-plan]').length===2,null,{timeout:15000});
 assert.equal(fixture.calls.roads.length,beforePrepare+2);assert.ok(fixture.calls.roadTimes[beforePrepare+1]-fixture.calls.roadTimes[beforePrepare]>=990);
 assert.deepEqual(await snapshotInputs(),baseInputs);assert.deepEqual(await shownStopLabels(),baseLabels);
 assert.equal(fixture.calls.hotels.length,1);assert.equal(fixture.calls.comparisons.length,0);
 pass('One explicit source search prepares two complete alternatives without changing the base','The normal hotel form supplies exact dates, guests, child age and nationality. Two explicit hotel checkboxes generate two paced, registered roads and retain both alternatives atomically through the actual app callback. Original labels and every inspected schedule/blank-energy/preference input remain unchanged.');
 const compared=await compare();assert.equal(fixture.calls.comparisons[0].mode,'roads-stays');assert.ok(fixture.calls.comparisons[0].candidates.every(row=>Object.keys(row.journey).sort().join(',')==='context,road'&&Object.keys(row.journey.context).sort().join(',')==='departureDate,party,schedule,stops'&&row.tolls==='unknown'));assert.equal(compared.recommendedPlanId,null);assert.equal(compared.totalTripCostCents,null);assert.deepEqual(compared.candidateContexts.map(row=>row.stayQuotes[0].priceCents),[10400,15400]);assert.equal(compared.energyStatus,'unknown');assert.equal(compared.mode,'roads-stays');assert.equal(compared.completeComparable,false);assert.equal(compared.recommendationScope,'selected-roads-and-stay-quotes-only');assert.deepEqual(compared.plans.map(plan=>plan.knownSubtotalCents),[10400,15400]);assert.deepEqual(compared.plans.map(plan=>plan.drivingSeconds),[7200,7500]);assert.deepEqual(compared.plans.map(plan=>plan.distanceMeters),[200000,210000]);assert.ok(compared.plans.every(plan=>plan.totalTripCostCents===null));assert.ok(compared.plans.every(plan=>plan.cashCostCents===null&&plan.elapsedSeconds===null&&plan.constraintsComplete===false&&plan.unknownComponents.some(value=>value.includes('energy'))));
 assert.ok(compared.candidateContexts.every(row=>row.stayQuotes[1].priceCents===null&&row.tolls.status!=='ready'));
 pass('Actual trip comparison resolves exact rates and reports uncertainty','The real roads-and-stays endpoint resolves €104/€154 known stay sums and exact 2h/2h05 driving metrics. Cash, total trip cost, elapsed arrival and feasibility remain unknown; the later confirmed stay has no quote and tolls remain unknown. No energy request or winner is invented.');
 await captureLayouts();
 pass('Full application EN/FR phone and desktop captures','Twelve TEST ONLY screenshots show the actual app at 320/390/1440px. Hotel card text stays inside its card, private supplier IDs/coordinate strings are absent from the panel, and the document has no horizontal overflow. External map imagery is deliberately blocked; no native-device claim is made.');

 assert.ok(await page.locator('.itinerary-estimate').count()>0);
 const cachedSwitchCalls={roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length};
 await open('[data-energy-panel]');await page.locator('[data-energy-path="joint"]').check();
 assert.equal(await page.locator('[data-itinerary-keep]').isDisabled(),true);assert.equal(await page.locator('[data-itinerary-compare]').isDisabled(),true);
 assert.equal(await page.locator('[data-overnight-prepare]').count()===0||await page.locator('[data-overnight-prepare]').isDisabled(),true);
 assert.equal(await page.locator('.itinerary-estimate,.itinerary-pick').count(),0);
 await page.locator('[data-energy-path="joint"]').uncheck();assert.equal(await page.locator('[data-itinerary-keep]').isDisabled(),false);
 assert.equal(await page.locator('.itinerary-estimate,.itinerary-pick').count(),0);assert.equal(await page.locator('[data-overnight-choice]:checked').count(),0);
 assert.deepEqual({roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length},cachedSwitchCalls);
 const second=page.locator('[data-itinerary-plan]').nth(1),optionB=await second.getAttribute('data-itinerary-plan');
 const priorCalls={roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length};
 await second.locator('[data-itinerary-apply]').click();
 assert.deepEqual(await snapshotInputs(),baseInputs);assert.deepEqual(await shownStopLabels(),[fuel.label,venues[1].name,fixed.label]);
 assert.equal(await page.locator(`[data-trip-stop-reservation="${fixedId}"]`).isChecked(),true);
 assert.equal(await page.locator(`[data-trip-stop-reservation="${stayId}"]`).isChecked(),false);
 assert.deepEqual(await page.locator('[data-trip-stop-id]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-trip-stop-id'))),[fuelId,stayId,fixedId]);
 const selected=await page.locator(`[data-itinerary-quote="${stayId}"]`).inputValue();assert.equal(JSON.parse(selected)[2],venues[1].id);
 assert.equal(await page.locator(`[data-trip-stop-id="${stayId}"] a[href="tel:${venues[1].phone}"]`).count(),1);
 assert.deepEqual({roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length},priorCalls);
 assert.deepEqual(await page.locator('[data-marker]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-marker'))),['A','1','2','3','B']);
 await captureAppliedMap();
 pass('Apply B restores actual app state and map without provider calls','The second option replaces only the planned stay at the same ordered stop ID. The map, public source phone, exact B quote selector, original dates/party, confirmed later stay, departure and blank optional energy draft are restored by the real application orchestration. Applying performs no road, hotel or comparison query.');
 await open('[data-energy-panel]');await page.fill('[data-energy-path="capacity"]','55');assert.equal(await page.locator('[data-energy-path="joint"]').isChecked(),false);
 await page.click(`[data-itinerary-remove="${optionB}"]`);await page.click('[data-itinerary-keep]');assert.equal(await page.locator('[data-itinerary-plan]').count(),2);
 const rekept=await compare();assert.deepEqual(rekept.candidateContexts.map(row=>row.stayQuotes[0].priceCents),[10400,15400]);assert.equal(fixture.calls.comparisons.at(-1).candidates[1].stays[0].quote.hotelId,venues[1].id);
 assert.equal(fixture.calls.hotels.length,1);assert.equal(fixture.calls.roads.length,beforePrepare+2);
 pass('A subsequent Keep preserves the applied source quote','Removing the previously retained B card and pressing normal Keep captures the actual applied trip again. A new real comparison still resolves B’s exact €154 supplier quote, with no stale selector, new hotel search or routing request.');
 const optionalB=page.locator('[data-itinerary-plan]').nth(1);
 await page.fill('[data-energy-path="capacity"]','56');const optionalCalls={roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length};
 await optionalB.locator('[data-itinerary-apply]').click();
 assert.equal(await page.locator('[data-energy-path="capacity"]').inputValue(),'55');assert.equal(await page.locator('[data-energy-path="consumption"]').inputValue(),'');assert.equal(await page.locator('[data-energy-path="joint"]').isChecked(),false);
 assert.deepEqual({roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length},optionalCalls);
 pass('Optional partial energy draft survives basic Keep and Apply','After proving the blank ordinary flow, the user enters only an optional capacity value while joint planning stays off. Basic Keep and comparison require no other energy data. Applying that captured option restores its partial capacity and blank consumption without any provider query or inferred energy calculation.');
 await checkNavigation('fresh');
 pass('Explicit navigation dialog preserves every exact point','Google receives the original endpoints and all three waypoints in order. Four Waze destination links and four Organic Maps vehicle links retain each successive exact origin/destination pair. Only link payloads are inspected; no external app, navigation session or GPS is launched.');

 await page.click('#save-road');await page.fill('#trip-name','TEST ONLY roads and stays B');await page.click('#save-form button[type="submit"]');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.road-drafts.v1')??'[]').find(row=>row.name==='TEST ONLY roads and stays B'));
 assert.ok(saved);assert.deepEqual(saved.snapshot.stops.map(stop=>stop.point.coordinates),[fuel.coordinates,venues[1].coordinates,fixed.coordinates]);
 assert.equal(saved.snapshot.stops[1].checkin,dates.checkin);assert.equal(saved.snapshot.stops[1].checkout,dates.checkout);assert.deepEqual(saved.snapshot.stops[1].party,party);assert.equal(saved.snapshot.stops[2].reservation,'confirmed');
 assert.equal(saved.snapshot.schedule.stops[1].nextDepartureLocal,dates.checkout+'T08:00');assert.equal(saved.snapshot.selectedRouteId,'test-only-full-trip-1');
 const persisted=JSON.stringify(await page.evaluate(()=>Object.values(localStorage)));
 assert.doesNotMatch(persisted,/quoteToken|quoteExpiresAt|fixture-offer|knownSubtotalCents|taxesAndFees|itinerary-plans/);assert.ok(!persisted.includes(rates.quoteToken)&&!persisted.includes(sourceRoad.quoteToken));
 const reopenCalls={roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length};
 await page.click('[data-view="saved"]');await context.setOffline(true);await page.click(`[data-open-road="${saved.id}"]`);
 await page.waitForFunction(()=>document.querySelector('[data-trip-stop-id]'),null,{timeout:15000});
 assert.deepEqual(await shownStopLabels(),[fuel.label,venues[1].name,fixed.label]);assert.equal(await page.locator('[data-schedule-next="1"]').inputValue(),dates.checkout+'T08:00');
 assert.equal(await page.locator('[data-itinerary-compare]').isDisabled(),true);assert.equal(await page.locator('#overnight-alternatives').isVisible(),false);
 assert.deepEqual({roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length},reopenCalls);
 await checkNavigation('historical');await context.setOffline(false);
 pass('Save and offline reopen retain historical metadata without supplier quotes','Actual device-local Save stores B’s ordered road, dates, party, confirmed later stay and departure schedule while stripping opaque route/rate tickets, prices, offers and comparison cache. Offline reopening uses the saved historical preview and disables fresh comparison/preparation. Navigation payloads remain exact and ordered without any refresh query.');

 assert.equal(fixture.calls.hotels.length,1);assert.equal(fixture.calls.details.length,0);assert.equal(fixture.calls.tolls,0);assert.equal(apiRequests.filter(value=>/ev\/|session-estimates/.test(value)).length,0);assert.equal(await page.evaluate(()=>window['overnightGpsCalls']),0);assert.equal(fixture.calls.unexpected,0);assert.deepEqual(errors,[]);assert.deepEqual(resourceErrors,[]);
 const sourceHashes=await hashes();assert.deepEqual(sourceHashes,initialHashes,'Sources changed during full-trip proof; rerun settled code.');
 await writeFile(reportFile,JSON.stringify({status:'pass',testOnly:true,verifiedAt:new Date().toISOString(),scope:'Unmodified actual createApp/index/app.js through ordinary no-energy UI; actual registry-backed roads-and-stays finite comparison with local synthetic suppliers; energy/cash/feasibility unknown and no winner',clock:'Real elapsed wall clock; no replacement',appStateInjection:false,customControlPage:false,upstreamCalls:0,externalNavigationLaunched:false,physicalDeviceTest:false,privateTickets:'Excluded from report and device history',checks,counts:{groups:checks.length,tollQueries:fixture.calls.tolls,evQueries:apiRequests.filter(value=>/ev\/|session-estimates/.test(value)).length,hotelSupplierQueries:fixture.calls.hotels.length,geographyRoadQueries:fixture.calls.roads.length,geocoderQueries:fixture.calls.geocodes.length,itineraryComparisons:fixture.calls.comparisons.length,hotelDetailQueries:fixture.calls.details.length,blockedExternalImageryRequests:external.length,gpsRequests:0},sourceHashes,errors,resourceErrors,touchChecks,screenshots:[...new Set(screenshots)]},null,2)+'\n');
 console.log(`TEST ONLY roads and stays: ${checks.length} groups passed; report ${reportFile}`);
 }
}catch(error){
 const visible=await page.evaluate(()=>({feedback:document.querySelector('#feedback')?.textContent,toast:document.querySelector('#toast')?.textContent,overnight:document.querySelector('[data-overnight-status]')?.textContent,itinerary:document.querySelector('[data-itinerary-status]')?.textContent})).catch(()=>null);
 const red={status:'red',testOnly:true,verifiedAt:new Date().toISOString(),checks,errors,resourceErrors,visible,error:error.message,counts:{roads:fixture.calls.roads.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length},upstreamCalls:0};
 await writeFile(path.join(output,'roads-stays-trip-e2e-red.json'),JSON.stringify(red,null,2)+'\n');await page.screenshot({path:path.join(output,'roads-stays-trip-e2e-failure.png')});console.error(JSON.stringify(red,null,2));throw error;
}finally{await browser.close();await fixture.close();}
