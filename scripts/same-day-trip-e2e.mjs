import {showWholeItinerary} from './browser-navigation.mjs';
/** TEST ONLY suppliers; actual served application, private registries and selected-plan Apply. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startFuelJourneysFixture,dates,party,origin,destination,jointStations,chargingStations,evVehicleId} from './fixtures/fuel-journeys-trip-e2e.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/qa-same-day');await mkdir(output,{recursive:true});
const files=['scripts/browser-navigation.mjs','public/app.js','public/automatic-trip-journeys.mjs','public/automatic-trip-assessment.mjs','public/overnight-journeys-ui.mjs','public/overnight-journeys-i18n.mjs','public/overnight-journeys.css','public/fuel-journeys-ui.mjs','public/fuel-journeys.mjs','public/charging-journeys-ui.mjs','public/charging-journeys.mjs','public/energy-plan-ui.mjs','public/ev-energy.mjs','public/ev-quotes.mjs','public/fuel-ui.mjs','public/fuel-energy.mjs','public/itinerary-comparison-ui.mjs','public/trip-schedule-ui.mjs','public/trip-schedule.mjs','public/trip-meals.mjs','public/meal-agenda.mjs','public/meal-agenda-ui.mjs','public/navigation.mjs','public/map.mjs','public/sw.js','server/app.mjs','server/live-trip.mjs','server/energy-trip.mjs','server/itinerary-comparison.mjs','shared/fuel-purchases.mjs','shared/energy-itinerary.mjs','shared/journey-itinerary.mjs','scripts/fixtures/fuel-journeys-trip-e2e.mjs','scripts/same-day-trip-e2e.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const sourceHashes=await hashes();
// withHotels supplies the existing fixture's private live-service registries and
// EV price adapter; this script never requests hotels or inserts a stay.
const fixture=await startFuelJourneysFixture({withHotels:true,withEV:true});
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(30000);
const checks=[],screenshots=[],touchChecks=[],errors=[],requests=[],external=[],searches=[];let gps=0;
const pass=(name,evidence)=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
const counts=()=>({roads:fixture.calls.roads.length,fuel:fixture.calls.fuel.length,charging:fixture.calls.charging.length,quotes:fixture.calls.evQuotes.length,hotels:fixture.calls.hotels.length,comparisons:fixture.calls.comparisons.length,searches:requests.filter(row=>row.path==='/api/itinerary-search').length});
await context.exposeBinding('testOnlySameDayGps',()=>gps++);
await context.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){void window['testOnlySameDayGps']();},watchPosition(){void window['testOnlySameDayGps']();return 1;},clearWatch(){}}}));
await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===fixture.base)return route.continue();external.push(url.hostname);return route.abort();});
page.on('pageerror',error=>errors.push(error.stack??error.message));
page.on('request',request=>{const url=new URL(request.url());if(url.origin===fixture.base&&url.pathname.startsWith('/api/'))requests.push({path:url.pathname,body:request.postData()?JSON.parse(request.postData()):null});});
const open=selector=>page.locator(selector).evaluate(node=>node.open=true),close=selector=>page.locator(selector).evaluate(node=>node.open=false);
const labels=()=>page.locator('[data-trip-stop-id] .trip-stop-card-copy>strong').allTextContents();
const shot=async name=>{await page.screenshot({path:path.join(output,name)});screenshots.push(name);};
const flush=()=>page.waitForTimeout(200);
async function choose(which,point){await page.fill(`#location-${which}`,point.label);await page.click(`[data-lookup-point="${which}"]`);await page.locator(`#${which}-matches .location-match`).first().click();}

async function fresh({kind='petrol',sources=0,fuelRemainingMs=null}={}){
 fixture.state.hours=2;fixture.state.roadAgeMs=0;fixture.state.fuelAgeMs=0;fixture.state.evAgeMs=0;fixture.state.refillDistances=null;fixture.state.evArrivalMismatch=false;
 await page.goto(fixture.base);await page.waitForFunction(()=>document.querySelector('#location-origin')&&!document.querySelector('#location-origin').hasAttribute('disabled'));await page.click('[data-trip-interface-mode="customize"]');
 await page.evaluate(()=>{const banner=document.createElement('div');banner.textContent='TEST ONLY · synthetic roads, prices and charging · no hotels, GPS or booking';banner.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff3d9;color:#593c18;font:11px system-ui;padding:4px;text-align:center;pointer-events:none';document.body.append(banner);});
 await open('#trip-preferences');await page.selectOption('#vehicle',kind);await page.fill('[name="departureDate"]',dates.departure);
 for(const [name,value]of Object.entries(party))await page.selectOption(`[name="${name}"]`,String(value));
 await page.fill('[name="tripBudget"]','500');await page.locator('[name="dailyHours"]').evaluate(node=>{node.value='6';node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));});await page.selectOption('[name="continuousMinutes"]','150');await close('#trip-preferences');
 await choose('origin',origin);await choose('destination',destination);const areasReply=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/trip-stops');await page.click('.plan-submit');const areas=await(await areasReply).json();assert.equal(areas.anchors.filter(row=>row.kind==='overnight-anchor').length,0);await page.locator('[data-road-id]').first().waitFor();
 await page.locator('[data-day-trip-profile]').waitFor();await open('[data-overnight-journeys-panel]');const basicCounts=counts();await page.locator('[data-day-trip-profile]').click();assert.equal(await page.locator('#trip-input-review-dialog').evaluate(node=>node.open),true);assert.deepEqual(counts(),basicCounts);assert.equal(await page.locator('[data-overnight-journeys-auto-results]').count(),0);await page.locator('[data-trip-review-close]').first().click();
 await open('[data-schedule-panel]');await page.fill('[data-schedule-time]','08:00');await close('[data-schedule-panel]');
 await open('[data-energy-panel]');await page.locator('[data-energy-path="joint"]').check();
 const values=kind==='ev'?{capacity:'50',initial:sources?'20':'21',reserve:'3',consumption:'10',minimum:'5'}:{capacity:'25',initial:sources?'12':'20',reserve:'1',consumption:'6',minimum:'5'};
 for(const [field,value]of Object.entries({...values,timeValue:'10',priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480'}))await page.fill(`[data-energy-path="${field}"]`,value);await close('[data-energy-panel]');
 if(sources&&kind!=='ev'){
  await page.click('button[data-view="breaks"]');await page.click('[data-category="fuel"]');await page.selectOption('#fuel-location','corridor');fixture.state.fuelAgeMs=fuelRemainingMs===null?0:600000-fuelRemainingMs;
  const reply=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/fuel-corridor');await page.click('#refresh-fuel');assert.equal((await(await reply).json()).status,'ready');await page.waitForFunction(()=>!document.querySelector('[data-fuel-cancel]'));
  await open('[data-fuel-journeys-panel]');await page.selectOption('[data-fuel-journeys-mode]','two-stop');
  for(const station of jointStations.slice(0,sources))await page.locator(`[data-fuel-journeys-station="${station.id}"]`).check();await page.locator('[data-fuel-journeys-compatible]').check();
  for(const [field,value]of Object.entries({serviceMinutes:'10',breakMinutes:'15',extraFees:'0'}))await page.fill(`[data-fuel-journeys-input="${field}"]`,value);
 }
 if(sources&&kind==='ev'){
  await page.click('button[data-view="breaks"]');await page.selectOption('#charging-location','origin');await page.click('#find-charging');await page.locator('[data-charging-add]').first().waitFor();await open('#ev-quotes .ev-quote-widget');await page.locator('[data-ev-input="vehicleId"]:not([disabled])').waitFor();
  for(const station of chargingStations.slice(0,sources)){
   await page.selectOption('[data-ev-input="stationId"]',station.id);await page.selectOption('[data-ev-input="vehicleId"]',evVehicleId);await page.fill('[data-ev-input="startTime"]','09:00');
   const reply=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/ev/session-estimates');await page.click('[data-ev-submit]');assert.equal((await(await reply).json()).status,'ready');await page.locator('[data-ev-submit]:not([disabled])').waitFor();
  }
  await open('[data-charging-journeys-panel]');assert.equal(await page.locator('[data-charging-journeys-source]').count(),sources);
  for(let index=0;index<sources;index++){await page.locator('[data-charging-journeys-source]').nth(index).check();await page.locator('[data-charging-journeys-compatible]').nth(index).check();await page.locator('[data-charging-journeys-eligible]').nth(index).check();await page.locator('[data-charging-journeys-rest]').nth(index).fill('15');await page.locator('[data-charging-journeys-fees]').nth(index).fill('0');}
 }
 await page.click('button[data-view="planner"]');await open('[data-overnight-journeys-panel]');
 assert.equal(await page.locator('[data-overnight-journeys-assumption]').count(),0);assert.equal(await page.locator('[data-overnight-journeys-choice]').count(),0);assert.equal(await page.locator('[data-overnight-journeys-build]').count(),0);
 assert.equal(await page.locator('[data-overnight-journeys-automatic]').isDisabled(),false,'Blocked same-day prerequisites: '+await page.locator('#overnight-journeys').innerText());assert.deepEqual(await labels(),[]);assert.equal(fixture.calls.hotels.length,0);
 return {kind,sources};
}

function sourceIndex(point,kind){const pool=kind==='ev'?chargingStations:jointStations;const index=pool.findIndex(source=>JSON.stringify(source.coordinates)===JSON.stringify(point.coordinates));assert.ok(index>=0,'Unexpected source waypoint');return index;}
async function build({kind,sources}){
 const before=counts(),reply=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/itinerary-search');await page.click('[data-overnight-journeys-automatic]');const response=await reply;assert.equal(response.status(),200);const assessment=await response.json();await page.locator('[data-overnight-journeys-cancel]').waitFor({state:'hidden'});
 const after=counts(),posted=requests.filter(row=>row.path==='/api/itinerary-search').at(-1).body,expected=sources===0?[[]]:sources===1?[[],[0]]:[[],[0],[1],[0,1],[1,0]];
 assert.equal(after.searches-before.searches,1);assert.equal(after.roads-before.roads,expected.length-1);assert.equal(after.fuel,before.fuel);assert.equal(after.charging,before.charging);assert.equal(after.quotes,before.quotes);assert.equal(after.hotels,0);assert.equal(after.comparisons,before.comparisons);
 const routed=fixture.calls.roads.slice(before.roads).map(request=>request.waypoints.map(point=>sourceIndex(point,kind)));assert.deepEqual(routed.map(row=>JSON.stringify(row)).sort(),expected.slice(1).map(row=>JSON.stringify(row)).sort());
 assert.equal(posted.candidates.length,expected.length);assert.equal(assessment.candidateContexts.length,expected.length);assert.equal(assessment.search.exhaustive,true);assert.equal(assessment.recommendedPlanId,null);assert.equal(assessment.cheapestPlanId,null);assert.equal(assessment.completeComparable,false);assert.equal(assessment.fullProductReady,false);assert.ok(assessment.plans.length>0);assert.ok(assessment.plans.every(row=>row.totalTripCostCents===null));
 assert.ok(posted.candidates.every(candidate=>candidate.journey.context.stops.every(stop=>stop.kind!=='stay')));assert.deepEqual(await labels(),[]);assert.equal(await page.locator('[data-itinerary-plan]').count(),0);assert.ok(await page.locator('[data-overnight-journeys-auto-apply]').count()>0);assert.match(await page.locator('[data-overnight-journeys-auto-results]').innerText(),/unconfirmed|unknown/i);assert.doesNotMatch(await page.locator('[data-overnight-journeys-auto-results]').innerText(),/Recommended in this pool/i);
 searches.push({kind,sources,candidates:posted.candidates.length,routed:after.roads-before.roads,exhaustive:assessment.search.exhaustive,completeComparable:assessment.completeComparable});return {posted,assessment};
}
async function layouts(stage,kind){
 for(const language of ['en','fr']){if(await page.locator('html').getAttribute('lang')!==language)await page.click('#language-switch');for(const width of [320,390]){
  await page.setViewportSize({width,height:1000});if(await page.locator('#sheet-toggle').getAttribute('aria-expanded')==='false')await page.click('#sheet-toggle');await page.locator('#toast').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  for(const selector of stage==='choices'?['[data-overnight-journeys-automatic]']:['[data-overnight-journeys-auto-apply]','[data-overnight-journeys-auto-keep]']){
   const control=page.locator(selector).first();await control.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,JSON.stringify({kind,stage,language,width,selector,box}));assert.equal(await control.evaluate(node=>{const b=node.getBoundingClientRect();return node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),true);touchChecks.push({kind,stage,language,width,selector,widthPx:Math.round(box.width),heightPx:Math.round(box.height)});
  }
  await page.locator(stage==='choices'?'[data-overnight-journeys-automatic]':'[data-overnight-journeys-auto-results]').evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));assert.doesNotMatch(await page.locator('#overnight-journeys').innerText(),/quoteToken|fuelToken|sessionToken|4\.813|45\.46/);await shot(`same-day-${kind}-${stage}-${language}-${width}.png`);
 }}if(await page.locator('html').getAttribute('lang')!=='en')await page.click('#language-switch');await page.setViewportSize({width:1440,height:1100});
}
async function checkConfirmation(kind){
 const before=counts();await page.click('button[data-view="breaks"]');const checkbox=page.locator(kind==='ev'?'[data-charging-journeys-compatible]':'[data-fuel-journeys-compatible]').first();await checkbox.uncheck();await page.click('button[data-view="planner"]');assert.equal(await page.locator('[data-overnight-journeys-automatic]').isDisabled(),true);assert.deepEqual(counts(),before);await page.click('button[data-view="breaks"]');await checkbox.check();await page.click('button[data-view="planner"]');assert.equal(await page.locator('[data-overnight-journeys-automatic]').isDisabled(),false);assert.deepEqual(counts(),before);
 pass(`${kind} source confirmation remains a prerequisite`,'Revoking compatibility disables generation and restoring the explicit confirmation enables it; neither action requests suppliers or manufactures a choice.');
}
async function applyAndNavigate({posted,assessment},kind,stopCount=null){
 let control=page.locator('[data-overnight-journeys-auto-apply]').first();
 if(stopCount!==null){const ids=new Set(posted.candidates.filter(value=>value.journey.context.stops.length===stopCount).map(value=>value.id));let selected=null;for(const option of await page.locator('[data-overnight-journeys-auto-apply]').all()){if(ids.has(await option.getAttribute('data-overnight-journeys-auto-apply'))){selected=option;break;}}assert.ok(selected,`No feasible ${stopCount}-stop ${kind} option`);control=selected;}
 const candidateId=await control.getAttribute('data-overnight-journeys-auto-apply'),candidate=posted.candidates.find(value=>value.id===candidateId);assert.ok(candidate);
 const rows=assessment.plans.filter(row=>row.candidateId===candidateId);assert.equal(rows.length,1,'Fixture should have one fixed purchase path per source candidate');const chosen=rows[0],before=counts(),requestIndex=requests.length;
 await control.click();assert.deepEqual(await labels(),candidate.journey.context.stops.map(stop=>stop.point.label));assert.deepEqual(counts(),before);assert.ok(requests.slice(requestIndex).every(row=>row.path==='/api/trip-stops'));assert.ok(requests.length-requestIndex<=1);assert.equal(await page.locator('[data-itinerary-plan]').count(),0,'Direct Apply does not silently retain a comparison');
 await open('[data-energy-panel]');assert.equal(await page.locator('[data-energy-path="initial"]').inputValue(),String(candidate.journey.energy.vehicle.initialMilliUnits/1000));
 for(const [index,stop]of candidate.journey.energy.stops.entries()){
  const action=chosen.actions.find(value=>value.stopId===stop.id);assert.ok(action);assert.equal(await page.locator(`[data-energy-path="stop.${index}.required"]`).isChecked(),true);assert.equal(await page.locator(`[data-energy-path="stop.${index}.offer.0.quantity"]`).inputValue(),String(action.purchaseMilliUnits/1000));assert.equal(await page.locator(`[data-energy-path="stop.${index}.offer.0.duration"]`).inputValue(),String(action.durationSeconds/60));assert.notEqual(await page.locator(`[data-energy-path="stop.${index}.offer.0.sourceChoice"]`).inputValue(),'manual');
 }
 await close('[data-energy-panel]');await open('[data-schedule-panel]');const destinationClock=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Paris'}).format(new Date(chosen.destinationInstant));assert.equal(await page.locator('[data-schedule-arrival]').innerText(),destinationClock);await close('[data-schedule-panel]');
 await page.click('[data-map="fit"]');const points=[origin,...candidate.journey.context.stops.map(stop=>stop.point),destination];await page.waitForFunction(count=>document.querySelectorAll('.route-map__pin-label').length===count,points.length);assert.deepEqual(await page.locator('.route-map__pin-label').allTextContents(),['A',...candidate.journey.context.stops.map((_,index)=>String(index+1)),'B']);assert.ok(await page.locator('.route-map__lines .route-map__route--selected').count()>0);await shot(`same-day-${kind}-applied-map.png`);
 await page.click('#navigate-route');await showWholeItinerary(page);await page.locator('#navigation-dialog[open]').waitFor();const google=await page.locator('#navigation-links .navigation-provider[href^="https://www.google.com/maps/dir/"]').first().getAttribute('href'),url=new URL(google);assert.deepEqual([url.searchParams.get('origin'),...(url.searchParams.get('waypoints')?.split('|')??[]),url.searchParams.get('destination')],points.map(point=>`${point.coordinates[1]},${point.coordinates[0]}`));assert.equal(await page.locator('#navigation-links a[href^="https://waze.com/ul"]').count(),points.length-1);assert.equal(await page.locator('#navigation-links a[href^="om://route"]').count(),points.length-1);await shot(`same-day-${kind}-navigation.png`);await page.click('#navigation-close');
 pass(`Reviewed ${kind} option applies exact actions, timetable, map and navigation`,`${points.length-2} source stops in provider order; explicit Apply makes no supplier/assessment call. Exact source quantities and durations retained. Navigation handoff dialog and ordered Google/Waze/Organic links verified; receiving apps and GPS are not launched.`);
}
async function discard(name,action,{assessment=false,expiry=false}={}){
 await fresh({sources:assessment?0:1,fuelRemainingMs:expiry?8000:null});const before=counts();let seen=false,releaseResponse=()=>{};const delayed=new Promise(resolve=>releaseResponse=()=>resolve(undefined)),held=assessment?null:fixture.hold();
 const intercept=async route=>{const response=await route.fetch();assert.equal(response.status(),200);seen=true;await delayed;try{await route.fulfill({response});}catch{/* Client correctly aborted its held response. */}};
 if(assessment)await page.route('**/api/itinerary-search',intercept);
 try{
  await page.click('[data-overnight-journeys-automatic]');await page.locator('[data-overnight-journeys-cancel]').waitFor();
  if(assessment){const until=Date.now()+5000;while(!seen){if(Date.now()>until)throw Error('Held assessment never began');await page.waitForTimeout(10);}}
  else {const until=Date.now()+5000;while(fixture.calls.roads.length===before.roads){if(Date.now()>until)throw Error('Held source road never began');await page.waitForTimeout(10);}}
  await action();if(expiry)await page.locator('[data-overnight-journeys-cancel]').waitFor({state:'hidden',timeout:15000});held?.release();releaseResponse();await flush();
  assert.equal(await page.locator('[data-overnight-journeys-auto-results]').count(),0);assert.equal(await page.locator('[data-itinerary-plan]').count(),0);assert.deepEqual(await labels(),[]);assert.equal(counts().searches-before.searches,assessment?1:0);assert.ok(counts().roads-before.roads<=(assessment?0:1));assert.equal(counts().fuel,before.fuel);assert.equal(counts().quotes,before.quotes);assert.equal(counts().hotels,0);pass(name,'Held genuine road or private assessment releases after invalidation; no stale/partial option, trip mutation or extra source discovery appears.');
 }finally{held?.release();releaseResponse();if(assessment)await page.unroute('**/api/itinerary-search',intercept);if(!await page.evaluate(()=>navigator.onLine))await context.setOffline(false);}
}

try{
 for(const kind of ['petrol','ev']){const config=await fresh({kind}),result=await build(config);await applyAndNavigate(result,kind);pass(`${kind} no-new-station option assessed without discovery`,'One base candidate, zero candidate routing/source queries and one complete private assessment; no hotel declarations required.');}
 const one=await fresh({sources:1});await applyAndNavigate(await build(one),'petrol',1);pass('One selected petrol station enumerates both available choices','One base and one sourced candidate assessed together; quantities come from the private fuel allocator.');
 const oneEv=await fresh({kind:'ev',sources:1});await applyAndNavigate(await build(oneEv),'ev',1);pass('One selected EV session enumerates both available choices','One base and one fixed whole-session candidate assessed together; quoted starting SOC and quantity remain source-bound.');
 const fuel=await fresh({sources:2});await checkConfirmation('petrol');await layouts('choices','petrol');const fuelResult=await build(fuel);await layouts('results','petrol');await applyAndNavigate(fuelResult,'petrol',2);pass('Complete retained two-station petrol universe','Base, each singleton and both station orders: five candidates, four fresh routes, one global assessment, no renewed source lookup.');
 const ev=await fresh({kind:'ev',sources:2});await checkConfirmation('ev');const evResult=await build(ev);assert.ok(evResult.assessment.plans.some(row=>row.unknownComponents.some(value=>value.endsWith('/charging-fees'))));await layouts('results','ev');await applyAndNavigate(evResult,'ev',2);pass('Complete retained two-session EV universe','Five candidates keep exact quoted 30kWh sessions and source starting SOC; unknown charging fees/full trip cost suppress a total-cost recommendation.');
 await discard('Cancel discards a held first source road',()=>page.click('[data-overnight-journeys-cancel]'));
 await discard('Current energy edit discards a held source road',async()=>{await open('[data-energy-panel]');await page.fill('[data-energy-path="initial"]','13');});
 await discard('Budget edit discards a held source road',async()=>{await open('#trip-preferences');await page.fill('[name="tripBudget"]','450');});
 await discard('Offline discards a held source road',async()=>{await context.setOffline(true);await page.evaluate(()=>dispatchEvent(new Event('offline')));});
 await discard('Real retained-source expiry discards a held road',async()=>{}, {expiry:true});
 await discard('Late private assessment cannot publish after Cancel',()=>page.click('[data-overnight-journeys-cancel]'),{assessment:true});
 assert.equal(gps,0);assert.deepEqual(errors,[]);assert.equal(fixture.calls.unexpected,0);assert.equal(fixture.calls.hotels.length,0);const verifiedSourceHashes=await hashes();assert.deepEqual(verifiedSourceHashes,sourceHashes);
 pass('Phone layouts and external boundaries remain honest','EN/FR 320/390px, 44px unobstructed action targets, no page overflow, raw source IDs or GPS. Supplier fixture is TEST ONLY; no production accounts, booking or receiving-map acceptance claimed.');
 await writeFile(path.join(output,'same-day-trip-report.json'),JSON.stringify({status:'pass',checkedAt:new Date().toISOString(),scope:'TEST ONLY served application with synthetic supplier roads/fuel/EV and genuine private source registries/kernel. Retained-source options only; no fresh automatic discovery, hotels, physical GPS, booking, deployment or receiving-app acceptance.',checks,screenshots,touchChecks,searches,counts:counts(),gps,errors,unexpectedSuppliers:fixture.calls.unexpected,sourceHashes,verifiedSourceHashes,apiPaths:[...new Set(requests.map(row=>row.path))],externalImageryBlocked:[...new Set(external)]},null,2)+'\n');console.log(`${checks.length} same-day acceptance groups passed. ${output}`);
}catch(error){await shot('same-day-failure.png');await writeFile(path.join(output,'same-day-failure.json'),JSON.stringify({error:String(error),checks,errors,counts:counts(),body:(await page.locator('body').innerText()).slice(-18000)},null,2)+'\n');throw error;}finally{fixture.state.hold?.release();await browser.close();await fixture.close();}
