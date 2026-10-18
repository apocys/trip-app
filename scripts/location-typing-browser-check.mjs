/** TEST ONLY component regression: synthetic locations/roads, map stub, no device or live provider access. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createApp} from '../server/app.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=process.env.QA_OUTPUT_DIR??'work/qa-location-typing';
await mkdir(output,{recursive:true});
const server=createApp({env:{},apiLimit:1000});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
const browser=await chromium.launch({headless:true,...(process.env.QA_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.QA_CHROMIUM_EXECUTABLE_PATH}:{})});
const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
const errors=[],checks=[];
page.on('pageerror',error=>errors.push(error.message));
await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.fallback():route.abort());
// Stub only the map dependency. Input listeners, cancellation, snapshots, lookup,
// response validation and confirmation are the served production locations module.
await page.route('**/map.mjs',route=>route.fulfill({contentType:'text/javascript',body:`
export const humanPlaceLabel=(value,fallback='')=>String(value??'').trim()||fallback;
export function createRouteMap(){
 const state={routeResets:0,pointUpdates:0,routes:[]};window['testMap']=state;
 return {setRoutes(routes){state.routes=routes;if(!routes.length)state.routeResets++;},setPoints(){state.pointUpdates++;},setPickTarget(){},selectRoute(){},fit(){},setStops(){},setActive(){},setUserLocation(){}};
}`}));
await page.route('**/location-typing-harness',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="en"><meta charset="utf-8"><title>TEST ONLY location typing</title><p>TEST ONLY synthetic road, no provider or device</p>
<input id="location-origin"><button data-lookup-point="origin">Find origin</button><button data-pick-point="origin">Pick origin</button><div id="origin-matches" hidden></div><div id="origin-confirmed"></div>
<input id="location-destination"><button data-lookup-point="destination">Find destination</button><button data-pick-point="destination">Pick destination</button><div id="destination-matches" hidden></div><div id="destination-confirmed"></div>
<div id="road-options"></div><div id="road-details"></div><div id="road-map"></div>
<script type="module">
import {createPrecisePlanner} from '/locations.mjs';
const origin={label:'TEST ONLY Paris',coordinates:[2.3,48.8]},destination={label:'TEST ONLY Lyon',coordinates:[4.8,45.7]},changes=[],requests=[];
let mode='normal',pending=[];
const response=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
const road=body=>({status:'ready',dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date().toISOString(),quoteExpiresAt:new Date(Date.now()+900000).toISOString(),quoteToken:'T'.repeat(32),origin:body.origin,destination:body.destination,routes:[{id:'test-road',distanceMeters:400000,durationSeconds:18000,geometry:{type:'LineString',coordinates:[body.origin.coordinates,body.destination.coordinates]}}]});
window.fetch=(url,options={})=>{
 const request={url:String(url),signal:options.signal,body:options.body?JSON.parse(options.body):null};requests.push(request);
 if(mode==='held')return new Promise(resolve=>pending.push({request,resolve}));
 return Promise.resolve(response(request.url==='/api/route'?road(request.body):{status:'ready',candidates:[origin]}));
};
const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange:value=>changes.push(value),onFeedback(){},onReady(){}});
window['fixture']={planner,changes,requests,origin,destination,
 confirm(){planner.setPoint('origin',origin);planner.setPoint('destination',destination);},
 clearCounters(){changes.length=0;window['testMap'].routeResets=0;window['testMap'].pointUpdates=0;},
 hold(){mode='held';},normal(){mode='normal';},
 pendingCount:()=>pending.length,
 release(){for(const item of pending.splice(0))item.resolve(response(item.request.url==='/api/route'?road(item.request.body):{status:'ready',candidates:[origin]}));}
};window['testReady']=true;
</script>`}));

async function fresh(){await page.goto(`${base}/location-typing-harness`);await page.waitForFunction(()=>window['testReady']);}
async function check(name,run){try{const evidence=await run();checks.push({name,status:'pass',evidence});console.log(`PASS ${name}`);}catch(error){checks.push({name,status:'fail',error:error.message});console.error(`FAIL ${name}: ${error.message}`);}}
const originInput=page.locator('#location-origin');
try{
 await check('Twenty initial characters cause at most one full invalidation',async()=>{
  await fresh();await originInput.pressSequentially('Twenty letters typed');
  const counts=await page.evaluate(()=>({invalidations:window['fixture'].changes.filter(value=>value===null).length,mapResets:window['testMap'].routeResets}));
  assert.ok(counts.invalidations<=1,`20 characters triggered ${counts.invalidations} onChange(null) calls`);
  assert.ok(counts.mapResets<=1,`20 characters triggered ${counts.mapResets} map route resets`);return counts;
 });
 await check('First edit immediately clears a confirmed road; later characters do no teardown',async()=>{
  await fresh();await page.evaluate(async()=>{window['fixture'].confirm();await window['fixture'].planner.plan();window['fixture'].clearCounters();});
  await originInput.press('End');await originInput.press('x');
  const first=await page.evaluate(()=>({point:window['fixture'].planner.getPoint('origin'),snapshot:window['fixture'].planner.snapshot(),invalidations:window['fixture'].changes.filter(value=>value===null).length,mapResets:window['testMap'].routeResets,roadRows:document.querySelector('#road-options').children.length}));
  assert.deepEqual(first,{point:null,snapshot:null,invalidations:1,mapResets:1,roadRows:0});
  await originInput.pressSequentially('Twenty letters typed');
  const later=await page.evaluate(()=>({invalidations:window['fixture'].changes.filter(value=>value===null).length,mapResets:window['testMap'].routeResets}));
  assert.deepEqual(later,{invalidations:1,mapResets:1});return {first,later};
 });
 await check('Typing while already dirty aborts explicit lookup and rejects its late reply',async()=>{
  await fresh();await originInput.fill('TEST ONLY query');await page.evaluate(()=>window['fixture'].hold());
  await page.locator('[data-lookup-point="origin"]').click();await page.waitForFunction(()=>window['fixture'].pendingCount()===1);
  await originInput.press('End');await originInput.press('x');await originInput.press('y');
  assert.equal(await page.evaluate(()=>window['fixture'].requests.at(-1).signal.aborted),true);
  await page.evaluate(()=>window['fixture'].release());await page.waitForFunction(()=>window['fixture'].pendingCount()===0);
  assert.equal(await page.locator('#origin-matches').isHidden(),true);
  assert.equal(await page.locator('.location-match').count(),0);
  assert.equal(await page.evaluate(()=>window['fixture'].planner.getPoint('origin')),null);return 'Late geocoder response ignored despite TEST ONLY fetch ignoring abort';
 });
 await check('Editing during road lookup aborts and rejects a late road result',async()=>{
  await fresh();await page.evaluate(()=>{window['fixture'].confirm();window['fixture'].hold();window['pendingRoad']=window['fixture'].planner.plan();});
  await page.waitForFunction(()=>window['fixture'].pendingCount()===1);await originInput.press('End');await originInput.pressSequentially('xy');
  assert.equal(await page.evaluate(()=>window['fixture'].requests.at(-1).signal.aborted),true);
  await page.evaluate(()=>window['fixture'].release());assert.equal(await page.evaluate(()=>window['pendingRoad']),'cancelled');
  assert.equal(await page.evaluate(()=>window['fixture'].planner.snapshot()),null);assert.equal(await page.locator('[data-road-id]').count(),0);return 'Late road result cannot restore invalidated route';
 });
 await check('Explicit place search, confirmation and repeated edits still work',async()=>{
  await fresh();await originInput.fill('TEST ONLY Paris');await page.locator('[data-lookup-point="origin"]').click();await page.locator('.location-match').click();
  assert.deepEqual(await page.evaluate(()=>window['fixture'].planner.getPoint('origin').coordinates),[2.3,48.8]);
  await page.evaluate(async()=>{window['fixture'].planner.setPoint('destination',window['fixture'].destination);await window['fixture'].planner.plan();window['fixture'].clearCounters();});
  assert.equal(await page.locator('[data-road-id]').count(),1);
  await originInput.press('End');await originInput.press('x');assert.equal(await page.evaluate(()=>window['fixture'].planner.snapshot()),null);
  await page.evaluate(()=>{window['fixture'].planner.setPoint('origin',window['fixture'].origin);window['fixture'].clearCounters();});
  await originInput.press('End');await originInput.press('y');
  assert.equal(await page.evaluate(()=>window['fixture'].planner.getPoint('origin')),null);
  assert.equal(await page.evaluate(()=>window['fixture'].changes.filter(value=>value===null).length),1);return 'Reconfirming re-arms immediate invalidation';
 });
 await check('Browser runtime has no uncaught exceptions',async()=>{assert.deepEqual(errors,[]);return errors;});
 const report={status:checks.every(item=>item.status==='pass')?'pass':'fail',checkedAt:new Date().toISOString(),scope:'TEST ONLY production locations.mjs with map stub, synthetic fetch and Chromium; no device or real provider',checks};
 await writeFile(path.join(output,'location-typing-browser-report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(`Report: ${path.resolve(output,'location-typing-browser-report.json')}`);
 if(report.status!=='pass')process.exitCode=1;
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
