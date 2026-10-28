/** TEST ONLY: real served controllers, dense synthetic roads and held assessment
 * responses. Event-to-rAF is a rendering opportunity, not measured screen paint. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startTripMealFixture,dates,origin,destination,fixed} from './fixtures/trip-meal-preparation-e2e.mjs';
import {showTripStage} from './browser-navigation.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/qa-input-latency');
await mkdir(output,{recursive:true});
const files=['public/app.js','public/locations.mjs','public/map.mjs','public/motion.mjs','public/fuel-ui.mjs','public/navigation-stop-context.mjs','public/restaurant-search-ui.mjs','public/itinerary-comparison-ui.mjs','public/deferred-save.mjs','public/deferred-presentation.mjs','public/energy-plan-ui.mjs','public/trip-questions.mjs','public/trip-schedule-ui.mjs','public/trip-source-preparation-ui.mjs','public/trip-input-review-ui.mjs','public/traveller-profile-ui.mjs','public/departure-energy-ui.mjs','public/index.html','public/sw.js','public/shell-manifest.json','scripts/fixtures/trip-meal-preparation-e2e.mjs','scripts/input-latency-browser-check.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const sourceHashes=await hashes(),checks=[],metrics=[],errors=[],screenshots=[],releases=new Set();
const budgetMs=100;
const browser=await chromium.launch({headless:true,...(process.env.QA_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.QA_CHROMIUM_EXECUTABLE_PATH}:{})});
/** @type {any} */ let activePage;
/** @type {any} */ let activeFixture;
/** @type {any} */ let activeContext;
const pass=(name,evidence={})=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate,label){const deadline=Date.now()+10000;while(!predicate()){assert.ok(Date.now()<deadline,label);await wait(20);}}
const p95=values=>values.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(values.length*.95)-1)]??0;

async function installProbe(context){
 await context.addInitScript(()=>{
  const state={active:null,samples:[],requests:[],longTasks:[],deviceCalls:0,sessionSaveCount:0,sessionSaves:[]},eventRows=new WeakMap();
  window['__inputMatrix']=state;
  const sessionFacts=raw=>{
   if(raw===null)return null;
   const value=JSON.parse(raw),energy=value.energy??{};
   return {form:{vehicle:value.form?.vehicle,tripBudget:value.form?.tripBudget},energy:{capacity:energy.capacity,consumption:energy.consumption,reserve:energy.reserve,hasInitial:Object.hasOwn(energy,'initial')},routePoints:(value.snapshot?.result?.routes??[]).reduce((count,route)=>count+(route.geometry?.coordinates?.length??0),0)};
  };
  window['__readInputSession']=()=>sessionFacts(sessionStorage.getItem('miloroute.trip-session.v1'));
  const originalSetItem=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,raw){
   const result=originalSetItem.call(this,key,raw);
   if(this===sessionStorage&&key==='miloroute.trip-session.v1'){
    state.sessionSaveCount++;state.sessionSaves.push({at:performance.now(),...sessionFacts(raw)});
    if(state.sessionSaves.length>64)state.sessionSaves.shift();
   }
   return result;
  };
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){state.deviceCalls++;},watchPosition(){state.deviceCalls++;return 1;},clearWatch(){}}});
  const originalFetch=window.fetch;
  window.fetch=function(input,options){
   const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href);
   if(url.pathname.startsWith('/api/')){
    const row={path:url.pathname,startedAt:performance.now(),aborted:false};state.requests.push(row);
    options?.signal?.addEventListener('abort',()=>{row.aborted=true;},{once:true});
   }
   return originalFetch.call(this,input,options);
  };
  if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>{for(const entry of list.getEntries())state.longTasks.push({start:entry.startTime,duration:entry.duration});}).observe({entryTypes:['longtask']});
  document.addEventListener('input',event=>{
   const active=state.active,node=event.target;
   if(!active||!(node instanceof HTMLInputElement||node instanceof HTMLSelectElement)||!node.matches(active.selector))return;
   const startedAt=performance.now(),row={field:active.field,phase:active.phase,selector:active.selector,startedAt,value:node.value,viewport:{width:innerWidth,height:innerHeight},trusted:event.isTrusted,nextFrameMs:null,sameNode:null,focused:null,valueAtFrame:null,abortedAtDispatch:[]};
   state.samples.push(row);eventRows.set(event,row);
   requestAnimationFrame(()=>{row.nextFrameMs=performance.now()-startedAt;row.sameNode=document.querySelector(active.selector)===node;row.focused=document.activeElement===node;row.valueAtFrame=node.value;});
  },true);
  // Form-level authority handlers run before this document bubble listener.
  // A capture-listener microtask can run before bubbling across script worlds.
  document.addEventListener('input',event=>{const row=eventRows.get(event);if(row)row.abortedAtDispatch=state.requests.filter(request=>request.aborted).map(request=>request.path);});
 });
}
async function settle(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(undefined)))));}
async function arm(page,selector,field,phase){await page.evaluate(value=>{window['__inputMatrix'].active=value;},{selector,field,phase});}
async function samples(page,field){await settle(page);return page.evaluate(key=>window['__inputMatrix'].samples.filter(row=>row.field===key),field);}
async function textTrace(page,selector,field,{first='1',burst='25',resumed='0'}={}){
 const locator=page.locator(selector);await locator.focus();await locator.selectText();
 for(const [phase,text]of [['first',first],['burst',burst],['resumed',resumed]]){
  if(phase==='resumed')await page.waitForTimeout(800);
  await arm(page,selector,field,phase);await locator.pressSequentially(text);await settle(page);
 }
 assert.equal(await locator.inputValue(),first+burst+resumed,field+' raw text');
 const rows=await samples(page,field);assert.equal(rows.length,[...first,...burst,...resumed].length,field+' input count');
 assert.ok(rows.every(row=>row.sameNode&&row.focused&&row.trusted),field+' preserves the actual focused control through every rendering opportunity');
 const phases=Object.fromEntries(['first','burst','resumed'].map(phase=>{const values=rows.filter(row=>row.phase===phase).map(row=>row.nextFrameMs);return [phase,{count:values.length,p95Ms:p95(values),maxMs:Math.max(...values)}];}));
 metrics.push({field,interaction:'sequential trusted keystrokes',phases,samples:rows});
 return rows;
}
async function nativeTrace(page,selector,field,values,{select=false}={}){
 const locator=page.locator(selector);await locator.focus();
 for(const [index,value]of values.entries()){
  const phase=index===0?'first':index===values.length-1?'resumed':'burst';if(phase==='resumed')await page.waitForTimeout(800);
  await arm(page,selector,field,phase);if(select)await locator.selectOption(value);else await locator.fill(value);await settle(page);assert.equal(await locator.inputValue(),value);
 }
 const rows=await samples(page,field);assert.ok(rows.length>=values.length,field+' input events');assert.ok(rows.every(row=>row.sameNode),field+' retains its picker/select node');
 metrics.push({field,interaction:select?'native select change':'native date/time fill (not per-character OS picker timing)',phases:Object.fromEntries(['first','burst','resumed'].map(phase=>{const values=rows.filter(row=>row.phase===phase).map(row=>row.nextFrameMs);return [phase,{count:values.length,p95Ms:p95(values),maxMs:Math.max(...values)}];})),samples:rows});
}
async function choose(page,which,point){await page.fill('#location-'+which,point.label);await page.click(`[data-lookup-point="${which}"]`);await page.locator(`#${which}-matches .location-match`).first().click();}
async function expand(page,selector){const panel=page.locator(selector);if(!await panel.evaluate(node=>node.open))await panel.locator('summary').first().click();}
async function plan(page,pointCount){const reply=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/route');await page.click('.plan-submit');const data=await(await reply).json();await page.waitForFunction(()=>document.body.dataset.routeReady==='true');assert.equal(data.routes[0].geometry.coordinates.length,pointCount);}
async function customize(page){if(await page.locator('body').getAttribute('data-trip-interface')==='easy')await page.click('[data-trip-interface-mode="customize"]');}
const sessionSaveCount=page=>page.evaluate(()=>window['__inputMatrix'].sessionSaveCount);
async function sessionSavedAfter(page,before){await page.waitForFunction(count=>window['__inputMatrix'].sessionSaveCount>count,before);return page.evaluate(()=>window['__inputMatrix'].sessionSaves.at(-1));}



async function scenario({label,geometryPoints}){
 const fixture=await startTripMealFixture({geometryPoints});activeFixture=fixture;fixture.state.hours=5;fixture.state.mealGuidance=true;
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});activeContext=context;await installProbe(context);
 await context.route('**/*',route=>new URL(route.request().url()).origin===fixture.base?route.continue():route.abort());
 const page=await context.newPage();activePage=page;page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.stack??error.message));
 await page.goto(fixture.base);await page.locator('#location-origin:not([disabled])').waitFor();
 await textTrace(page,'#location-origin',label+' initial address',{first:'T',burst:'EST ONLY input ',resumed:'x'});assert.equal(fixture.calls.roads.length,0);
 await choose(page,'origin',origin);await choose(page,'destination',destination);await plan(page,geometryPoints||2);
 await page.click('#question-find-stops');await page.locator('[data-question="time"]').waitFor();
 await nativeTrace(page,'[data-question="date"]',label+' departure date',[dates.departure,dates.second,dates.departure]);
 await nativeTrace(page,'[data-question="time"]',label+' departure time',['08:30','10:00','10:30']);await expand(page,'.question-zone');await page.selectOption('[data-question="zone"]','Europe/Paris');
 await page.click('[data-question-action="next"]');await page.click('[data-question-action="skip"]');
 await nativeTrace(page,'[data-question="vehicle"]',label+' vehicle',['petrol','ev','diesel'],{select:true});
 const pendingVehicleSave=await sessionSaveCount(page);
 await page.selectOption('[data-departure-field="mode"]','units');
 await page.locator('[data-departure-field="level"]').click();
 const earlierSave=await sessionSavedAfter(page,pendingVehicleSave);
 await page.waitForTimeout(2500);
 assert.equal(await sessionSaveCount(page),pendingVehicleSave+1,label+' prompt interaction must retain exactly one earlier legitimate pending trip save');
 assert.equal(earlierSave.routePoints,geometryPoints||2);
 const fuelWritesBefore=await sessionSaveCount(page);
 await page.evaluate(()=>{window['__fuelEnergyControl']=document.querySelector('[data-energy-path="capacity"]');if(!window['__fuelEnergyControl'])throw Error('Mounted energy control required before fuel editing');});
 await page.selectOption('[data-departure-field="mode"]','fraction');await page.selectOption('[data-departure-field="mode"]','units');
 await page.locator('[data-departure-assumptions] > summary').click();await page.locator('[data-departure-assumptions] > summary').click();
 await page.locator('[data-departure-field="level"]').click();
 await textTrace(page,'[data-departure-field="level"]',label+' starting fuel',{first:'4',burst:'0',resumed:'.5'});
 await page.keyboard.press('Tab');
 await expand(page,'[data-departure-assumptions]');for(const [key,value]of Object.entries({capacity:'60',consumption:'6',reserve:'5'}))await page.fill(`[data-departure-field="${key}"]`,value);
 await page.keyboard.press('Tab');await page.waitForTimeout(2500);
 assert.equal(await sessionSaveCount(page),fuelWritesBefore,label+' unapplied prompt focus, mode, details, input and change must not schedule session persistence');
 assert.equal(await page.evaluate(()=>document.querySelector('[data-energy-path="capacity"]')===window['__fuelEnergyControl']),true,label+' unchanged empty fuel presentation must not rebuild the downstream energy form');
 pass(label+' empty fuel presentation preserves the mounted energy form through the idle tail',{idleWaitMs:2500});
 await page.click('[data-departure-apply]');const appliedSave=await sessionSavedAfter(page,fuelWritesBefore);
 assert.deepEqual(appliedSave.energy,{capacity:'60',consumption:'6',reserve:'5',hasInitial:false},label+' Apply persists reusable assumptions without the starting tank');
 pass(label+' local fuel edits preserve pending trip work and persist reusable assumptions only on Apply',{pendingBefore:pendingVehicleSave,pendingAfter:fuelWritesBefore,applied:appliedSave});
 await page.click('[data-question-action="next"]');
 pass(label+' visible questions and starting inventory retain their controls without implicit provider search',{geometryPoints:geometryPoints||2});
 await customize(page);await expand(page,'#trip-preferences');
 const ordinarySaveBefore=await sessionSaveCount(page);
 await textTrace(page,'#trip-budget',label+' budget',{first:'1',burst:'250',resumed:'.00'});
 await page.waitForFunction(count=>window['__inputMatrix'].sessionSaveCount>count&&window['__inputMatrix'].sessionSaves.at(-1)?.form.tripBudget==='1250.00',ordinarySaveBefore);
 const ordinarySaved=await page.evaluate(()=>window['__inputMatrix'].sessionSaves.at(-1));
 // Advanced authority setup uses a desktop layout. The actual 390px Customize
 // sidebar overlap is reported separately, never bypassed with force clicks.
 await page.locator('#trip-budget').blur();if(await page.locator('#trip-preferences').evaluate(node=>node.open))await page.locator('#trip-preferences > summary').click();if(await page.locator('[data-departure-assumptions]').evaluate(node=>node.open))await page.locator('[data-departure-assumptions] > summary').click();await page.setViewportSize({width:1440,height:1000});await expand(page,'#trip-preferences');
 await expand(page,'[data-energy-panel]');
 for(const [key,value]of Object.entries({capacity:'60',initial:'40.5',reserve:'5',consumption:'6',minimum:'5',timeValue:'10',maxExtra:'60'}))await page.fill(`[data-energy-path="${key}"]`,value);
 await page.fill('#trip-budget','');
 let releaseEnergy=()=>{},energySeen=false,energyOutcome='pending';const heldEnergy=new Promise(resolve=>{releaseEnergy=()=>resolve(undefined);});releases.add(releaseEnergy);
 await page.route('**/api/energy-trip',async route=>{const response=await route.fetch();assert.ok(response.ok(),'real local energy assessment');energySeen=true;await heldEnergy;try{await route.fulfill({response});energyOutcome='fulfilled';}catch(error){if(error.name==='TypeError'||!/aborted|closed|disposed|already handled/i.test(error.message))throw error;energyOutcome='request-aborted';}});
 await page.click('[data-energy-compare]');await until(()=>energySeen,'energy assessment reaches the held real endpoint');
 await arm(page,'#trip-budget',label+' budget authority','first');await page.fill('#trip-budget','.');
 let evidence=await page.evaluate(()=>({aborted:window['__inputMatrix'].requests.filter(row=>row.path==='/api/energy-trip').at(-1)?.aborted,results:document.querySelector('[data-energy-results]').textContent,stops:document.querySelectorAll('[data-trip-stop-id]').length,abortedAtDispatch:window['__inputMatrix'].samples.at(-1)?.abortedAtDispatch}));
 assert.equal(evidence.aborted,true,'raw malformed budget synchronously aborts held authority');assert.ok(evidence.abortedAtDispatch.includes('/api/energy-trip'),'abort is observed within the same input dispatch, before deferred presentation');assert.equal(evidence.results,'');assert.equal(evidence.stops,0);
 await page.fill('#trip-budget','');releaseEnergy();await until(()=>energyOutcome!=='pending','held energy response settles');await settle(page);assert.equal(await page.locator('[data-energy-results]').innerText(),'');await page.unroute('**/api/energy-trip');releases.delete(releaseEnergy);
 pass(label+' blank → malformed → blank revokes a held energy response without restoring its results',{...evidence,energyOutcome});
 await page.fill('#trip-budget','1250.00');await page.click('[data-trip-interface-mode="easy"]');await page.setViewportSize({width:390,height:844});
 await showTripStage(page,'trip');await page.click('#profile-onboarding');await page.click('[data-question-action="skip"]');await page.selectOption('[data-question="vehicle"]','diesel');await page.click('[data-question-action="next"]');await page.locator('#traveller-profile-dialog[open]').waitFor();
 await textTrace(page,'[data-profile-name]',label+' profile name',{first:'T',burst:'EST ONLY profile ',resumed:'x'});await page.click('[data-profile-save]');assert.equal(await page.locator('#traveller-profile-dialog').evaluate(node=>node.open),false);
 await page.setViewportSize({width:1440,height:1000});await customize(page);await expand(page,'[data-trip-stops-panel]');await page.fill('[data-trip-stop-query]',fixed.label);await page.click('[data-trip-stop-search]');await page.locator('[data-trip-stop-match]').first().click();await page.selectOption('[data-trip-stop-kind]','break');await page.click('[data-trip-stop-form] button[type="submit"]');await plan(page,geometryPoints||3);await expand(page,'[data-schedule-panel]');
 await textTrace(page,'[data-schedule-break="0"]',label+' break duration',{first:'1',burst:'2',resumed:'0'});
 fixture.state.addressChoices=[{label:'TEST ONLY Replacement overnight stay',coordinates:[4.88,44.8]}];await expand(page,'[data-trip-stops-panel]');await page.fill('[data-trip-stop-query]','TEST ONLY Replacement overnight stay');await page.click('[data-trip-stop-search]');await page.locator('[data-trip-stop-match]').first().click();await page.selectOption('[data-trip-stop-kind]','stay');await page.fill('[data-trip-stop-date="checkin"]',dates.departure);await page.fill('[data-trip-stop-date="checkout"]',dates.second);await page.click('[data-trip-stop-form] button[type="submit"]');await plan(page,geometryPoints||4);await expand(page,'[data-schedule-panel]');
 await nativeTrace(page,'[data-schedule-next="1"]',label+' overnight departure',[dates.second+'T08:00',dates.second+'T08:15',dates.second+'T08:30']);
 pass(label+' profile and break/overnight timing remain editable through the real controllers');
 await textTrace(page,'#location-destination',label+' road address edit',{first:'T',burst:'EST ONLY changed ',resumed:'x'});assert.equal(await page.locator('body').getAttribute('data-route-ready'),'false');assert.equal(await page.locator('[data-easy-apply]:enabled').count(),0);assert.equal(await page.locator('[data-trip-stop-id]').count(),2);
 pass(label+' editing the road withdraws readiness and preserves selected stops');
 const name=label+'-edited.png';await page.screenshot({path:path.join(output,name)});screenshots.push(name);
 const probe=await page.evaluate(()=>({requests:window['__inputMatrix'].requests,longTasks:window['__inputMatrix'].longTasks,deviceCalls:window['__inputMatrix'].deviceCalls,sessionSaveCount:window['__inputMatrix'].sessionSaveCount,sessionSaves:window['__inputMatrix'].sessionSaves}));assert.equal(probe.deviceCalls,0);assert.equal(fixture.calls.unexpected,0);
 await expand(page,'#trip-preferences');await page.fill('#trip-budget','1375.42');
 assert.notEqual((await page.evaluate(()=>window['__readInputSession']()))?.form.tripBudget,'1375.42','The final form edit is still pending before a real pagehide');
 await page.goto(fixture.base+'/api/health');const pagehideSaved=await page.evaluate(()=>window['__readInputSession']());
 assert.equal(pagehideSaved?.form.tripBudget,'1375.42',label+' real pagehide flushes the pending ordinary form edit');
 assert.equal(pagehideSaved.energy.hasInitial,false);assert.equal(pagehideSaved.routePoints,0,'Pagehide preserves the edited draft without reviving invalidated road authority');
 pass(label+' ordinary form autosave and real pagehide retain recoverable trip work',{ordinarySaved,pagehideSaved});
 await context.close();activePage=null;activeContext=null;await fixture.close();activeFixture=null;
 return {label,geometryPoints:geometryPoints||2,...probe,pagehideSaved};
}

const scenarios=[];
try{
 for(const input of [{label:'dense',geometryPoints:20000},{label:'ordinary',geometryPoints:0}])scenarios.push(await scenario(input));
 assert.deepEqual(errors,[]);pass('No uncaught runtime errors or device calls');
 const violations=metrics.flatMap(metric=>Object.entries(metric.phases).filter(([,value])=>value.p95Ms>budgetMs).map(([phase,value])=>({field:metric.field,phase,...value})));
 const verifiedSourceHashes=await hashes();assert.deepEqual(verifiedSourceHashes,sourceHashes,'source changed during matrix; rerun after freeze');
 const report={status:violations.length?'fail':'pass',checkedAt:new Date().toISOString(),scope:'TEST ONLY real served input controllers and held energy assessment with synthetic suppliers. Existing release suites cover reviewed Apply and late-source authority. event-to-next-rAF is not measured paint, emulator IME, physical device or authentic provider acceptance.',checks,metrics,scenarios,screenshots,errors,latencyBudgetMs:budgetMs,violations,sourceHashes,verifiedSourceHashes,limitations:['Advanced energy authority setup and stop timing use the explicitly recorded desktop viewport; mobile Customize overlap was reported separately.','Native date/time fills measure controller event processing, not OS picker keystroke latency.','Source-declaration latency is not measured here; the existing mandatory source suites retain functional and stale-Apply coverage.','No emulator/IME/physical-paint or authentic-provider acceptance.']};
 await writeFile(path.join(output,'input-latency-report.json'),JSON.stringify(report,null,2)+'\n');assert.deepEqual(violations,[],'first/burst/resumed input latency exceeds 100 ms p95; see all retained samples');
 console.log(checks.length+' input matrix groups passed');
}catch(error){
 await writeFile(path.join(output,'input-latency-failure.json'),JSON.stringify({error:String(error),checks,metrics,scenarios,errors,sourceHashes,visibleState:activePage&&!activePage.isClosed()?await activePage.evaluate(()=>({budget:(/** @type {HTMLInputElement|null} */(document.querySelector('#trip-budget')))?.value,time:(/** @type {HTMLInputElement|null} */(document.querySelector('#schedule-time')))?.value,zone:(/** @type {HTMLSelectElement|null} */(document.querySelector('#schedule-zone')))?.value,source:document.querySelector('#trip-source-dialog')?.textContent})):null,probe:activePage&&!activePage.isClosed()?await activePage.evaluate(()=>window['__inputMatrix']):null},null,2)+'\n');if(activePage&&!activePage.isClosed())await activePage.screenshot({path:path.join(output,'failure.png')});throw error;
}finally{for(const release of releases)release();activeFixture?.state.sourceHold?.release();activeFixture?.state.hold?.release();await activeContext?.close();await activeFixture?.close();await browser.close();}
