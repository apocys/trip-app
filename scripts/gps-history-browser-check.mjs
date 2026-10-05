/** Actual served Save/reopen/correction UI; TEST ONLY device fix and supplier adapters. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {ROUTE_SOURCE,GEOCODE_SOURCE} from '../server/geography.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const out=path.resolve(process.env.QA_OUTPUT_DIR??'work/gps-history-browser');await mkdir(out,{recursive:true});
const reference=process.env.QA_REFERENCE==='true';
const files=['public/locations.mjs','public/location-history.mjs','public/route-drafts.mjs','public/location-i18n.mjs','public/app-shell.css','public/sw.js','public/shell-manifest.json','scripts/gps-history-browser-check.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')]))),before=await hashes();
const calls={routes:[],reverse:[],search:[]},errors=[],checks=[],screenshots=[];
const coords=[2.3522,48.8566],named={label:'TEST ONLY — Rue de l’Énergie 🧭, Saint-Mandé',coordinates:[2.354,48.858],source:GEOCODE_SOURCE};
const destination={label:'TEST ONLY — Place Bellecour, Lyon',coordinates:[4.832,45.757],source:GEOCODE_SOURCE};
const server=createApp({env:{},apiLimit:1000,geographyProvider:{
 geocode:async query=>{calls.search.push(query);return {status:'ready',candidates:[query==='Corrected address'?named:destination],source:GEOCODE_SOURCE};},
 reverse:async coordinates=>{calls.reverse.push(coordinates);return {status:'ready',candidates:[named],source:GEOCODE_SOURCE};},
 route:async input=>{calls.routes.push(structuredClone(input));return {status:'ready',...input,waypoints:input.waypoints??[],routes:[{id:'test-gps-history',distanceMeters:465000,durationSeconds:19000,legs:[{distanceMeters:465000,durationSeconds:19000}],geometry:{type:'LineString',coordinates:[input.origin.coordinates,input.destination.coordinates]}}],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date().toISOString()};}
},fuelProvider:{query:async()=>({status:'no-data',stations:[]})},chargingProvider:{query:async()=>({status:'no-data',stations:[]})}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM_EXECUTABLE_PATH});let page;
const pass=(name,evidence)=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
try{
 for(const [language,width,accuracy]of [['en',320,350],['fr',390,350],['en',390,25],['fr',320,25]]){
  const context=await browser.newContext({viewport:{width:Number(width),height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(String(error)));
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  await context.addInitScript(({accuracy,coords})=>{const state={gps:0,permissions:0};/** @type {any} */(window).__gpsHistoryQA=state;Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success){state.gps++;success({coords:{longitude:coords[0],latitude:coords[1],accuracy}});},watchPosition(){state.gps++;},clearWatch(){}}});Object.defineProperty(navigator,'permissions',{configurable:true,value:{query(){state.permissions++;return Promise.resolve({state:'prompt'});}}});},{accuracy:Number(accuracy),coords});
  await page.goto(base);if(language==='fr')await page.click('#language-switch');await page.click('[data-trip-interface-mode="customize"]');
  await page.click('#use-location');await page.waitForFunction(()=>document.querySelector('#location-origin')?.['value']);
  assert.deepEqual(await page.evaluate(()=>/** @type {any} */(window).__gpsHistoryQA),{gps:1,permissions:0});
  await page.fill('#location-destination','Lyon');await page.click('[data-lookup-point="destination"]');await page.locator('#destination-matches .location-match').click();
  await page.click('.plan-submit');await page.locator('[data-road-id]').waitFor();assert.deepEqual(calls.routes.at(-1).origin.coordinates,coords);assert.deepEqual(Object.keys(calls.routes.at(-1).origin).sort(),['coordinates','label']);
  await page.click('#save-road');await page.fill('#trip-name','TEST ONLY saved GPS');await page.locator('#save-form button[type="submit"]').click();await page.locator('#save-dialog').waitFor({state:'hidden'});
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.road-drafts.v1')));assert.equal(stored.length,1);
  if(!reference)assert.deepEqual(stored[0].snapshot.origin.locationHistory,{version:1,kind:'device-location',accuracyMeters:Number(accuracy),approximate:Number(accuracy)>100});
  await page.reload();if(language==='fr')await page.click('#language-switch');await page.click('[data-view="saved"]');await page.locator('[data-open-road]').click();await page.locator('[data-road-id]').waitFor();
  assert.deepEqual(await page.evaluate(()=>/** @type {any} */(window).__gpsHistoryQA),{gps:0,permissions:0});assert.equal(await page.locator('.route-map__gps').count(),0);assert.equal(await page.locator('.route-map__accuracy').count(),0);
  const shot=`saved-gps-${language}-${width}-${accuracy}.png`;await page.screenshot({path:path.join(out,shot)});screenshots.push(shot);
  if(reference){await context.close();continue;}
  const cue=page.locator('#origin-confirmed [data-location-history]');await cue.waitFor({state:'visible'});assert.match(await cue.innerText(),language==='fr'?/enregistré/:/saved|Saved/);assert.match(await cue.innerText(),new RegExp(String(accuracy)));assert.doesNotMatch(await cue.innerText(),/48\.8566|2\.3522|current|actuel/);
  const correct=page.locator('#origin-confirmed [data-location-correct]');const bounds=await correct.boundingBox();assert.ok(bounds.width>=44&&bounds.height>=44);assert.equal(await correct.evaluate(node=>{const r=node.getBoundingClientRect();return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true);
  assert.equal(await page.locator('#destination-confirmed [data-location-history]').count(),0);
  const beforeCalls=structuredClone(calls);await correct.click();assert.equal(await page.locator('#location-origin').evaluate(node=>document.activeElement===node),true);assert.deepEqual(calls,beforeCalls);assert.equal(await cue.count(),1);assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.road-drafts.v1'))[0].snapshot.origin.coordinates),coords);
  await page.fill('#location-origin','Corrected address');assert.equal(await cue.count(),0);assert.equal(await page.locator('[data-road-id]').count(),0);await page.click('[data-lookup-point="origin"]');await page.locator('#origin-matches .location-match').click();await page.click('.plan-submit');await page.locator('[data-road-id]').waitFor();assert.deepEqual(calls.routes.at(-1).origin,namedPoint());
  await page.click('#save-road');await page.fill('#trip-name','TEST ONLY corrected address');await page.locator('#save-form button[type="submit"]').click();const corrected=await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.road-drafts.v1'))[0]);assert.equal(Object.hasOwn(corrected.snapshot.origin,'locationHistory'),false);
  // Invalid/future optional provenance is a retained unknown cue, never a GPS precision claim.
  await page.evaluate(()=>{const saved=JSON.parse(localStorage.getItem('miloroute.road-drafts.v1'));saved[0].snapshot.origin.locationHistory={version:99,kind:'device-location',accuracyMeters:1,approximate:false,secret:'must-not-survive'};localStorage.setItem('miloroute.road-drafts.v1',JSON.stringify([saved[0]]));});
  await page.reload();if(language==='fr')await page.click('#language-switch');await page.click('[data-view="saved"]');await page.locator('[data-open-road]').click();await page.locator('[data-road-id]').waitFor();await page.locator('[data-location-history="unconfirmed-location"]').waitFor({state:'visible'});
  assert.match(await page.locator('#origin-confirmed').innerText(),language==='fr'?/inconnue/:/unknown/);await page.click('#save-road');await page.fill('#trip-name','TEST ONLY retained unknown');await page.locator('#save-form button[type="submit"]').click();assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.road-drafts.v1'))[0].snapshot.origin.locationHistory),{version:1,kind:'unconfirmed-location',accuracyMeters:null,approximate:null});
  await page.evaluate(()=>{document.documentElement.dataset.largeText='true';});await page.screenshot({path:path.join(out,`unknown-glyph-${language}-${width}.png`)});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.click('[data-pick-point="origin"]');const viewport=page.locator('.route-map__viewport');await viewport.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('#location-origin')?.['value']?.includes(' · '));assert.equal(await page.locator('#origin-confirmed [data-location-history]').count(),0);assert.equal(await page.locator('[data-road-id]').count(),0);await page.click('.plan-submit');await page.locator('[data-road-id]').waitFor();const pin=calls.routes.at(-1).origin;assert.ok(pin.coordinates.every(Number.isFinite));assert.doesNotMatch(pin.label,/\d+\.\d+\s*,\s*\d+\.\d+/);assert.deepEqual(Object.keys(pin).sort(),['coordinates','label']);
  assert.deepEqual(await page.evaluate(()=>/** @type {any} */(window).__gpsHistoryQA),{gps:0,permissions:0});await context.close();pass(language+' '+width+' '+accuracy,'Actual tap acquisition → Save → fresh-page reopen, historical cue, exact coordinates, no restored live marker; Adjust preserves state and performs0calls; deliberate address/pin replacement clears cue and invalidates quotes. Future metadata persists unknown.');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(await hashes(),before);await writeFile(path.join(out,'report.json'),JSON.stringify({status:'pass',reference,testOnly:true,checks,screenshots,sourceHashes:before,verifiedSourceHashes:await hashes(),errors,calls,limits:'Synthetic device and providers, blocked external tiles; no native receiving app/device proof, no real supplier spend.'},null,2)+'\n');
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});await writeFile(path.join(out,'failure.json'),JSON.stringify({error:String(error),checks,errors,calls},null,2));throw error;}
finally{await browser.close();await server.shutdown();}
function namedPoint(){return {label:named.label,coordinates:named.coordinates};}
