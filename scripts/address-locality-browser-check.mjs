import {showWholeItinerary} from './browser-navigation.mjs';
/** TEST ONLY upstream IGN shapes and synthetic roads; actual served planner. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {createGeographyProvider,GEOCODE_SOURCE,ROUTE_SOURCE} from '../server/geography.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/address-locality-browser');await mkdir(output,{recursive:true});
const files=['scripts/browser-navigation.mjs','server/geography.mjs','scripts/address-locality-browser-check.mjs'];
async function collect(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())await collect(file);else files.push(file);}}await collect('public');
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')]))),sourceHashes=await hashes();
const place=(name,coordinates,category,city,postcode)=>({geometry:{type:'Point',coordinates},properties:{_type:'poi',toponym:name,category:[category,'transport'],city:[city],postcode:[postcode]}});
const features=[place('Gare de Lyon',[2.372965,48.845654],'station de métro','Paris 12e Arrondissement','75012'),place('Gare de Lyon',[2.374677,48.844162],'gare voyageurs uniquement','Paris 12e Arrondissement','75012'),place('Gare de Lyon',[4.8,45.7],'gare voyageurs uniquement','Lyon','69003')];
const destination={geometry:{type:'Point',coordinates:[2.3364,48.8606]},properties:{label:'Musée du Louvre, Paris',type:'street'}};
const calls={upstream:0,roads:[],queries:[],gps:0,external:0};
/** @type {(()=>void)|null} */let releaseLookup=null;
const lanes={geocode:{active:false,lastStart:-Infinity},route:{active:false,lastStart:-Infinity}};
const geo=createGeographyProvider({env:{},lanes,fetchImpl:async url=>{
 calls.upstream++;const query=new URL(url).searchParams.get('q');
 if(query==='Delayed address')await new Promise(resolve=>{releaseLookup=()=>resolve(undefined);});
 return Response.json({type:'FeatureCollection',features:query==='No such fixture'?[]:query==='Louvre'?[destination]:query==='Unsafe fixture'?[place('<img src=x onerror=alert(1)>',[2.3,48.8],'<script>TEST</script>','Paris','75012')]:features});
}});
const geographyProvider={capabilities:()=>({geocoding:'test-only',routing:'test-only'}),geocode:async query=>{calls.queries.push(query);if(lanes.geocode.lastStart!==-Infinity)await new Promise(resolve=>setTimeout(resolve,110));return geo.geocode(query);},route:async input=>{
 calls.roads.push(structuredClone(input));const points=[input.origin,...input.waypoints??[],input.destination],coordinates=points.map(point=>point.coordinates),legs=coordinates.slice(1).map(()=>({distanceMeters:5000,durationSeconds:900}));
 return {status:'ready',...input,waypoints:input.waypoints??[],source:ROUTE_SOURCE,providerMode:'reference',dataMode:'provider-reference',fetchedAt:new Date().toISOString(),routes:[{id:'test-only-address-locality',distanceMeters:legs.length*5000,durationSeconds:legs.length*900,geometry:{type:'LineString',coordinates},legs,guidance:{status:'unavailable',steps:[]}}]};
}};
const noData=async()=>({status:'unavailable',stations:[]});
const app=createApp({env:{},apiLimit:1000,geographyProvider,fuelProvider:{query:noData},chargingProvider:{query:noData},placesProvider:async()=>[]});await new Promise(resolve=>app.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(app.address())).port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.QA_CHROMIUM_EXECUTABLE_PATH});
const checks=[],errors=[],screenshots=[],layouts=[];let page;
const pass=(name,evidence)=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
try{
 for(const [language,width,height]of [['en',320,780],['fr',390,844],['en',690,750],['fr',1440,1000]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(String(error)));
  await context.route('**/*',route=>{if(new URL(route.request().url()).origin===base)return route.continue();calls.external++;return route.abort();});
  await context.addInitScript(()=>{Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(){window['testGpsCalls']=(window['testGpsCalls']??0)+1;},watchPosition(){window['testGpsCalls']=(window['testGpsCalls']??0)+1;},clearWatch(){}}});});
  await page.goto(base);await page.waitForFunction(()=>document.querySelector('#location-origin')?.getAttribute('disabled')===null);
  await page.evaluate(()=>{const banner=document.createElement('div');banner.textContent='TEST ONLY · IGN-shaped fixture · synthetic road · no GPS';banner.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:99999;background:#fff3d9;color:#593c18;font:10px system-ui;text-align:center;pointer-events:none';document.body.append(banner);});
  if(language==='fr')await page.click('#language-switch');
  async function lookup(which,query){await page.fill('#location-'+which,query);await page.click(`[data-lookup-point="${which}"]`);await page.locator('#'+which+'-matches .location-match').first().waitFor();}
  await lookup('origin','Gare de Lyon');const matches=page.locator('#origin-matches .location-match');assert.equal(await matches.count(),3);
  const texts=await matches.allTextContents();assert.equal(new Set(texts).size,3);assert.match(texts[0],/station de métro.*75012 Paris/);assert.match(texts[2],/69003 Lyon/);
  assert.equal(await page.locator('#origin-matches .location-match-source').count(),1);assert.equal(await page.locator('#origin-matches .location-match-source').getAttribute('href'),GEOCODE_SOURCE.url);
  const measured=await matches.evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {width:r.width,height:r.height,nameFont:parseFloat(getComputedStyle(node.querySelector('.location-match-name')).fontSize),contextFont:parseFloat(getComputedStyle(node.querySelector('.location-match-context')).fontSize)};}));
  for(const item of measured){assert.ok(item.width>=44&&item.height>=44);assert.ok(item.nameFont>=14&&item.contextFont>=12);}assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));layouts.push({language,width,height,targets:measured});
  const shot=`address-choices-${language}-${width}.png`;await page.screenshot({path:path.join(output,shot)});screenshots.push(shot);
  await matches.filter({hasText:'gare voyageurs uniquement · 75012 Paris'}).click();assert.match(await page.inputValue('#location-origin'),/gare voyageurs uniquement.*75012 Paris/);
  await lookup('destination','Louvre');await page.locator('#destination-matches .location-match').click();await page.click('.plan-submit');await page.locator('[data-road-id]').first().waitFor();
  assert.deepEqual(calls.roads.at(-1).origin.coordinates,[2.374677,48.844162]);assert.deepEqual(Object.keys(calls.roads.at(-1).origin).sort(),['coordinates','label']);
  if(await page.locator('#sheet-toggle').getAttribute('aria-expanded')!=='true')await page.click('#sheet-toggle');
  await page.locator('[data-trip-stops-panel]>summary').click();await page.fill('#trip-stop-query','Gare de Lyon');await page.click('[data-trip-stop-search]');await page.locator('[data-trip-stop-match]').first().waitFor();assert.match(await page.locator('[data-trip-stop-match]').first().innerText(),/station de métro.*75012 Paris/);
  await page.locator('[data-trip-stop-match]').filter({hasText:'gare voyageurs uniquement · 69003 Lyon'}).click();await page.click('[data-trip-stop-form] button[type="submit"]');await page.click('.plan-submit');await page.locator('#navigate-route').waitFor();
  assert.deepEqual(calls.roads.at(-1).waypoints,[{label:'Gare de Lyon · gare voyageurs uniquement · 69003 Lyon',coordinates:[4.8,45.7]}]);await page.waitForFunction(()=>document.querySelectorAll('.route-map__pin-label').length===3);assert.deepEqual(await page.locator('.route-map__pin-label').allTextContents(),['A','1','B']);
  await page.click('#navigate-route');await showWholeItinerary(page);await page.locator('#navigation-dialog[open]').waitFor();const google=new URL(await page.locator('#navigation-links .navigation-provider').getAttribute('href'));assert.equal(google.searchParams.get('origin'),'48.844162,2.374677');assert.equal(google.searchParams.get('waypoints'),'45.7,4.8');assert.equal(google.searchParams.get('destination'),'48.8606,2.3364');assert.doesNotMatch(await page.locator('#navigation-dialog').innerText(),/48\.844162|2\.374677|45\.7,4\.8/);await page.click('#navigation-close');
  await page.click('#save-road');await page.fill('#trip-name','TEST ONLY address identity');await page.locator('#save-form button[type="submit"]').click();await page.locator('[data-view="saved"]').click();await page.locator('[data-open-road]').waitFor();const saved=await page.locator('#road-saved-options').innerText();assert.match(saved,/gare voyageurs uniquement.*75012 Paris/);await page.locator('[data-open-road]').click();assert.match(await page.inputValue('#location-origin'),/75012 Paris/);assert.match(await page.locator('#trip-stops').innerText(),/69003 Lyon/);
  calls.gps+=await page.evaluate(()=>window['testGpsCalls']??0);await context.close();pass(language+' '+width+' exact choice, stop, save and navigation','Distinct provider locality/category, single source attribution, >=44px targets, readable names/context, exact selected points, strict point DTO, three map pins, ordered Google export and historical saved labels. No receiving app launch.');
 }
 const context=await browser.newContext({viewport:{width:390,height:844}});page=await context.newPage();await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());await page.goto(base);
 const search=async query=>{await page.fill('#location-origin',query);await page.click('[data-lookup-point="origin"]');};
 await search('Unsafe fixture');await page.locator('#origin-matches .location-match').waitFor();assert.equal(await page.locator('#origin-matches img,#origin-matches script').count(),0);assert.match(await page.locator('#origin-matches').innerText(),/<img src=x onerror=alert\(1\)>/);pass('Provider text remains inert','Hostile name/category values render as text rather than HTML or script.');
 await search('Delayed address');await page.waitForFunction(()=>document.querySelector('#origin-matches .location-match')===null);const deadline=Date.now()+5000;while(!releaseLookup){assert.ok(Date.now()<deadline,'Delayed upstream fixture must start within five seconds');await new Promise(resolve=>setTimeout(resolve,10));}await page.fill('#location-origin','Changed before reply');releaseLookup();releaseLookup=null;await page.waitForTimeout(150);assert.equal(await page.locator('#origin-matches .location-match').count(),0);pass('Edited lookup cannot restore stale choices','Held upstream reply is ignored after a normal input edit.');
 const before=calls.queries.length;await search('48.844162, 2.374677');assert.equal(calls.queries.length,before);assert.equal(await page.locator('#origin-matches .location-match').count(),0);pass('Coordinates remain internal','Coordinate text cannot start an address lookup; no raw GPS numbers appear in selected navigation labels.');await context.close();
 assert.deepEqual(errors,[]);assert.equal(calls.gps,0);assert.deepEqual(await hashes(),sourceHashes);pass('Stable source and device boundary','Final source hashes match; no JavaScript errors, GPS, paid supplier, booking or receiving navigation app calls.');
 await writeFile(path.join(output,'address-locality-report.json'),JSON.stringify({status:'pass',checkedAt:new Date().toISOString(),testOnly:true,checks,layouts,screenshots,sourceHashes,verifiedSourceHashes:await hashes(),errors,calls,limits:'Synthetic upstream IGN shapes and roads, blocked external tiles. Physical IME, live upstream address/reference-road proof and receiving apps are separate.'},null,2)+'\n');
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});await writeFile(path.join(output,'failure.json'),JSON.stringify({error:String(error),checks,errors,calls},null,2));throw error;}
finally{releaseLookup?.();await browser.close();app.closeAllConnections();await new Promise(resolve=>app.close(()=>resolve(undefined)));}
