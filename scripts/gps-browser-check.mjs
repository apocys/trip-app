/** Actual app GPS regressions with explicit TEST ONLY native positions and clock. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=process.env.QA_OUTPUT_DIR??'work/gps-browser';await mkdir(output,{recursive:true});
const files=['public/app.js','public/mobile.mjs','public/mobile-i18n.mjs','public/location-i18n.mjs','public/shell-i18n.mjs','public/locations.mjs','public/index.html','scripts/gps-browser-check.mjs','native/ios/Miloroute/TripWebView.swift','native/ios/Miloroute/LocationRequestGate.swift','native/ios/Miloroute.xcodeproj/project.pbxproj','tests/mobile-ios-gps.test.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const startHashes=await hashes(),checks=[],errors=[],reverseRequests=[],unexpected=[];let reverseMode='unavailable';
const pass=(name,evidence)=>checks.push({name,result:'pass',evidence});
const unavailable=async()=>{unexpected.push('provider');return {status:'unavailable'};};
const server=createApp({geographyProvider:{geocode:unavailable,route:unavailable,reverse:async point=>{reverseRequests.push(point);if(reverseMode==='hold')await new Promise(resolve=>setTimeout(resolve,5000));return {status:'unavailable',candidates:[]};}},fuelProvider:{query:unavailable},chargingProvider:{query:unavailable}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const url=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
const browser=await chromium.launch({headless:true});
async function setup(platform='android'){const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await context.route('https://**/*',route=>route.abort());await context.addInitScript(platform=>{
 const state={calls:0,cancels:0,startedAt:null,resolve:null,reject:null};(/** @type {any} */(window)).__gpsQA=state;
 Object.defineProperty(window,'MilorouteNative',{value:{platform,supports:['location'],getLocation:()=>{state.calls++;state.startedAt=Date.now();return new Promise((resolve,reject)=>{state.resolve=resolve;state.reject=reject;});},cancelLocation:async()=>{state.cancels++;return {cancelled:true};}}});
},platform);const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));await page.clock.install();await page.goto(url);await page.locator('[data-trip-expenses-enabled]').waitFor({state:'attached'});return {context,page};}
const fixture=page=>page.evaluate(()=>(/** @type {any} */(window)).__gpsQA);
const fix=page=>page.evaluate(()=>(/** @type {any} */(window)).__gpsQA.resolve({longitude:2.35,latitude:48.85,accuracy:12,timestamp:Date.now()}));
const idle=async page=>{await page.waitForFunction(()=>document.getElementById('use-location').getAttribute('aria-busy')==='false');await page.clock.fastForward(32);};
try{
 {
  const {context,page}=await setup();assert.equal((await fixture(page)).calls,0);assert.equal(reverseRequests.length,0);await page.click('#use-location');await page.clock.fastForward(25000);assert.equal(await page.locator('#use-location').isDisabled(),true);assert.equal((await fixture(page)).cancels,0);await fix(page);await idle(page);assert.equal(await page.locator('.route-map__gps').count(),1);assert.equal(await page.locator('#location-origin').inputValue(),'My location');assert.equal(reverseRequests.length,1);pass('Permission time followed by genuine app selection','Explicit TEST ONLY native fix after25seconds retains the actual app pin and nonnumeric My location label. No implicit GPS or provider work.');await context.close();
 }
 {
  reverseMode='hold';const {context,page}=await setup();await page.click('#use-location');await fix(page);await page.waitForFunction(()=>document.getElementById('use-location').getAttribute('aria-busy')==='true');
  // Wait for the actual HTTP lookup before advancing its separately bounded enrichment clock.
  for(let attempt=0;reverseRequests.length<2&&attempt<100;attempt++)await new Promise(resolve=>setTimeout(resolve,10));assert.equal(reverseRequests.length,2);await page.clock.fastForward(3000);await idle(page);assert.equal(await page.locator('.route-map__gps').count(),1);assert.equal(await page.locator('#location-origin').inputValue(),'My location');await page.clock.fastForward(20000);assert.equal(await page.locator('.route-map__gps').count(),1);assert.doesNotMatch(await page.locator('#toast-text').innerText(),/timed out/i);pass('Slow optional address cannot discard a valid fix','Real hanging reverse endpoint is aborted after3seconds; actual app retains coordinates internally and displays a selectable pin with no fabricated address or GPS timeout.');await context.close();reverseMode='unavailable';
 }
 {
  const {context,page}=await setup();for(const fr of [false,true]){if(fr)await page.click('#language-switch');await page.click('#use-location');await page.evaluate(()=>(/** @type {any} */(window)).__gpsQA.reject(Object.assign(new Error('Location is off'),{code:'disabled'})));await idle(page);assert.match(await page.locator('#toast-text').innerText(),fr?/Activez la position/:/Turn on Location/);assert.equal(await page.locator('.route-map__gps').count(),0);}
  pass('System Location off gives actionable EN and FR feedback','Native disabled code restores buttons and requests phone settings, without inventing a pin, opening settings or reverse lookup.');await context.close();
 }
 {
  const {context,page}=await setup();const previous=reverseRequests.length;await page.click('#use-location');await page.fill('#location-origin','Typed address wins');assert.equal((await fixture(page)).cancels,1);await fix(page);await idle(page);assert.equal(await page.locator('#location-origin').inputValue(),'Typed address wins');assert.equal(reverseRequests.length,previous);assert.equal(await page.locator('.route-map__gps').count(),0);pass('User edits supersede a late native fix','Actual input event cancels native work once; a late reply cannot replace the typed start or call reverse geocoding.');await context.close();
 }
 {
  for(const platform of ['android','ios']){const {context,page}=await setup(platform);
    // Pause before the real tap arms its timer; running clock time between Playwright calls cannot move the 1ms boundary.
    await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));const previous=reverseRequests.length;await page.click('#use-location');await page.clock.fastForward(69999);assert.equal(await page.evaluate(()=>Date.now()-(/** @type {any} */(window)).__gpsQA.startedAt),69999);assert.equal((await fixture(page)).cancels,0);await page.clock.fastForward(1);assert.equal(await page.evaluate(()=>Date.now()-(/** @type {any} */(window)).__gpsQA.startedAt),70000);await idle(page);assert.equal((await fixture(page)).cancels,1);await fix(page);assert.equal(await page.locator('.route-map__gps').count(),0);assert.equal(reverseRequests.length,previous);assert.match(await page.locator('#toast-text').innerText(),/timed out/);pass(`Outer ${platform} guard stops unresolved native work`,'Clock paused before the real tap: exactly69999ms remains pending and exactly70000ms cancels once; a late callback produces no pin or reverse lookup. This is a browser stub, not OS acquisition evidence.');await context.close();}
 }
 {
  const {context,page}=await setup('ios');const previous=reverseRequests.length;assert.equal((await fixture(page)).calls,0);await page.click('#use-location');await page.clock.fastForward(25000);assert.equal(await page.locator('#use-location').isDisabled(),true);assert.equal((await fixture(page)).cancels,0);await fix(page);await idle(page);assert.equal(await page.locator('.route-map__gps').count(),1);assert.equal(await page.locator('#location-origin').inputValue(),'My location');assert.equal(reverseRequests.length,previous+1);await page.screenshot({path:path.join(output,'ios-delayed-consent-test-only.png')});pass('iOS delayed app consent preserves a valid selectable fix','Actual served app using an explicitly TEST ONLY iOS native bridge and clock: a25-second consent wait stays pending, then a valid fixture fix selects My location. This does not exercise iOS permission UI or physical GPS.');await context.close();
 }
 {
  for(const language of ['en','fr']){
   const {context,page}=await setup();await page.setViewportSize({width:320,height:740});if(language==='fr')await page.click('#language-switch');
   const previous=reverseRequests.length;assert.equal((await fixture(page)).calls,0);
   const defaultCopy=await page.evaluate(()=>({
    inputs:['location-origin','location-destination'].map(id=>({placeholder:document.getElementById(id).getAttribute('placeholder'),value:(/** @type {HTMLInputElement} */(document.getElementById(id))).value})),
    guidance:Array.from(document.querySelectorAll('[data-i18n="locationHelp"], [data-i18n="heroCtaNote"]'),node=>node.textContent)
   }));
   assert.equal(defaultCopy.inputs.length,2);assert.ok(defaultCopy.inputs.every(input=>input.placeholder&&input.value===''));
   assert.ok(defaultCopy.guidance.length>0);for(const text of [...defaultCopy.inputs.map(input=>input.placeholder),...defaultCopy.guidance])assert.doesNotMatch(text,/\b(?:coordinates?|latitude|longitude|GPS)\b|coordonn[eé]es/i);
   assert.equal(reverseRequests.length,previous);await page.screenshot({path:path.join(output,`human-inputs-${language}-320.png`)});
   await page.click('#use-location');assert.equal((await fixture(page)).calls,1);await fix(page);await idle(page);
   assert.equal(await page.locator('.route-map__gps').count(),1);assert.equal(await page.locator('#location-origin').inputValue(),language==='fr'?'Ma position':'My location');
   assert.equal(reverseRequests.length,previous+1);assert.doesNotMatch(await page.locator('#origin-confirmed').innerText(),/48\.85|2\.35|latitude|longitude/i);
   await page.screenshot({path:path.join(output,`human-location-pin-${language}-320.png`)});await context.close();
  }
  pass('EN and FR narrow-phone inputs guide addresses and pins','Actual served default placeholders and source guidance avoid coordinate-entry prompts at320px. Fresh pages make zero implicit GPS or reverse calls; a deliberate TEST ONLY native fix produces one map pin and localized My location / Ma position, without displaying numbers. Optional hero copy is checked when present; current shell has no hero. Privacy transmission disclosure is intentionally excluded.');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);const endHashes=await hashes();assert.deepEqual(endHashes,startHashes);await writeFile(path.join(output,'gps-browser-report.json'),JSON.stringify({status:'pass',testOnly:true,verifiedAt:new Date().toISOString(),scope:'Actual app; explicit native/clock fixtures. No physical fix or OS permission proof.',checks,errors,providerQueries:unexpected.length,reverseRequests:reverseRequests.length,startHashes,endHashes},null,2)+'\n');console.log(`${checks.length} GPS browser groups passed; no runtime errors; ${files.length} unchanged hashes.`);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
