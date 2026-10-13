import {answerTripQuestions,showStopTools} from './browser-navigation.mjs';
/** TEST ONLY: synthetic providers and sampled animation frames, never live trip evidence. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {captureMiloContactSheets} from './milo-motion-contact-sheet.mjs';
import {navigationPhoneProvider} from './fixtures/navigation-phone.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/milo-motion');await mkdir(output,{recursive:true});
const files=['scripts/browser-navigation.mjs',"public/app.js","public/charging-comparison-ui.mjs","public/fuel-detour-ui.mjs","public/fuel-journeys-ui.mjs","public/fuel-ui.mjs","public/index.html","public/locations.mjs","public/meal-road-search-ui.mjs","public/milo-motion.css","public/milo-notifications.mjs","public/milo-scenes.mjs","public/motion.mjs","public/motorway-areas-ui.mjs","public/overnight-alternatives-ui.mjs","public/restaurant-search-ui.mjs","public/shell-manifest.json","public/stay-comparison-ui.mjs","public/sw.js","public/trip-source-preparation-ui.mjs","scripts/fixtures/navigation-phone.mjs","scripts/milo-motion-browser-check.mjs","scripts/milo-motion-contact-sheet.mjs","scripts/release-gate.json","server/app.mjs"];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')]))),sourceHashes=await hashes();
const fixture=navigationPhoneProvider(),original=fixture.geographyProvider.route;
fixture.geographyProvider.route=async input=>{const result=await original(input);for(const road of result.routes){road.legs=road.legs.map(()=>({distanceMeters:100000,durationSeconds:14400}));road.distanceMeters=100000;road.durationSeconds=14400;road.guidance={status:'ready',steps:road.legs.flatMap((leg,index)=>[{...leg,legIndex:index,stepIndex:0,geometry:{type:'LineString',coordinates:road.geometry.coordinates.slice(index,index+2)},maneuver:{type:'depart',location:road.geometry.coordinates[index]}},{distanceMeters:0,durationSeconds:0,legIndex:index,stepIndex:1,geometry:{type:'LineString',coordinates:[road.geometry.coordinates[index+1],road.geometry.coordinates[index+1]]},maneuver:{type:'arrive'}}])};}return result;};
const app=createApp({env:{},apiLimit:1000,geographyProvider:fixture.geographyProvider,placesProvider:async()=>[]});await new Promise(resolve=>app.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(app.address())).port}`;
const executablePath=process.env.CHROME_PATH??process.env.QA_CHROMIUM_EXECUTABLE_PATH;
const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),checks=[],errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(String(error)));
await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
let holdRoad=false;
/** @type {(()=>void)|null} */ let roadRelease=null;
/** @type {(()=>void)|null} */ let motorwayRelease=null;
await context.route('**/api/route',async route=>{if(holdRoad)await new Promise(resolve=>{roadRelease=()=>resolve(undefined);});await route.continue().catch(()=>{});});
await context.route('**/api/motorway-areas',async route=>{await new Promise(resolve=>{motorwayRelease=()=>resolve(undefined);});await route.fulfill({status:503,json:{error:{code:'TEST_ONLY_UNAVAILABLE'}}}).catch(()=>{});});
const shot=async name=>page.screenshot({path:path.join(output,name)}),pass=name=>{checks.push({name,result:'pass'});console.log('PASS '+name);};
try{
 await page.goto(base);await page.locator('#location-origin').waitFor();
 for(const [key,term] of [['origin','Eiffel'],['destination','Arc']]){
  await page.fill(`#location-${key}`,term);assert.equal(await page.locator('#input-milo').getAttribute('data-milo-state'),'idle');
  await page.click(`[data-lookup-point="${key}"]`);await page.locator(`#${key}-matches .location-match`).click();
  assert.equal(await page.locator('#input-milo').getAttribute('data-milo-state'),'confirm');
 }
 await shot('confirmed-address-390.png');
 for(const width of [320,690]){await page.setViewportSize({width,height:844});await page.locator('#location-origin').scrollIntoViewIfNeeded();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot(`confirmed-address-${width}.png`);}
 await page.click('#language-switch');await shot('confirmed-address-fr-690.png');await page.click('#language-switch');await page.setViewportSize({width:390,height:844});await page.click('#swap-locations');assert.match(await page.inputValue('#location-origin'),/Arc/);await page.click('#swap-locations');assert.match(await page.inputValue('#location-origin'),/Eiffel/);pass('Confirmed address acknowledgement, quiet typing and real swap control');
 holdRoad=true;await page.click('.plan-submit');await page.locator('#search-dialog[open]').waitFor();await page.waitForFunction(()=>document.querySelector('#search-dialog img').getAttribute('data-milo-playing')==='true');
 for(const width of [320,390,690]){await page.setViewportSize({width,height:844});await shot(`route-loading-${width}.png`);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('#cancel-search').isVisible(),true);}
 await page.click('#cancel-search');assert.equal(await page.locator('#search-dialog').isVisible(),false);assert.equal(await page.locator('#search-dialog img').getAttribute('data-milo-state'),'idle');roadRelease();holdRoad=false;
 await page.waitForTimeout(120);assert.equal(await page.locator('#search-dialog').isVisible(),false);pass('Real held request, immediate cancel, late response cannot restart scene; 320/390/690 no overflow');
 await page.setViewportSize({width:390,height:844});await page.click('.plan-submit');await answerTripQuestions(page,{time:'08:30'});await showStopTools(page);await page.locator('button[data-trip-stage="choose"][aria-current]').waitFor();await page.locator('#trip-source-dialog').waitFor({state:'hidden'}).catch(()=>{});if(await page.locator('dialog[open]').count())await page.keyboard.press('Escape');
 await page.locator('#motorway-discovery summary').first().click();await page.click('[data-motorway-find]');await page.waitForFunction(()=>document.querySelector('#motorway-discovery [data-milo]')?.getAttribute('data-milo-playing')==='true');await page.waitForTimeout(220);await shot('rest-source-loading-390.png');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('#motorway-discovery [data-milo]')?.getAttribute('data-milo-playing')==='false');assert.equal(await page.locator('#motorway-discovery [data-milo]').getAttribute('data-milo-playing'),'false');await shot('rest-reduced-motion-390.png');
 await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>document.querySelector('#motorway-discovery [data-milo]')?.getAttribute('data-milo-playing')==='true');
 await page.click('[data-motorway-cancel]');assert.equal(await page.locator('#motorway-discovery [data-milo]').count(),0);motorwayRelease();await page.waitForTimeout(100);assert.equal(await page.locator('#motorway-discovery [data-milo]').count(),0);
 await page.click('[data-motorway-find]');await page.locator('#motorway-discovery [data-milo]').waitFor();motorwayRelease();await page.locator('#motorway-discovery [data-milo]').waitFor({state:'detached'});assert.match(await page.locator('[data-motorway-status]').innerText(),/could not respond/);await shot('rest-source-error-390.png');pass('Actual source loading, reduced still, cancellation and unavailable response release motion');
 await page.click('[data-trip-review]');await page.click('#save-road');await page.fill('#trip-name','TEST ONLY Milo motion');await page.locator('#save-form button[type=submit]').click();assert.equal(await page.locator('#toast').getAttribute('data-kind'),'success');await shot('saved-toast-390.png');
 await page.click('button[data-trip-stage="trip"]');holdRoad=true;await page.click('.plan-submit');await page.locator('#search-dialog[open]').waitFor();await page.click('#cancel-search');assert.equal(await page.locator('#toast').getAttribute('data-kind'),'info');assert.equal(await page.locator('#toast-milo').getAttribute('data-milo-state'),'notice');await shot('neutral-after-success-390.png');roadRelease();holdRoad=false;pass('Actual save success followed by cancel notice resets celebration');
 await page.click('[data-view="saved"]');
 await page.evaluate(()=>{globalThis.miloTestSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('TEST ONLY storage unavailable','QuotaExceededError');};});
 page.once('dialog',dialog=>dialog.accept());await page.locator('[data-delete-road]').first().click();assert.equal(await page.locator('#toast').getAttribute('data-kind'),'error');assert.equal(await page.locator('#toast-milo').getAttribute('data-milo-state'),'error');await shot('storage-error-toast-390.png');
 await page.evaluate(()=>{Storage.prototype.setItem=globalThis.miloTestSetItem;delete globalThis.miloTestSetItem;});pass('Actual delete control reports storage failure with error semantics');
 // A separate, explicitly synthetic artboard samples the same deployed components.
 await page.goto(base);await page.evaluate(async()=>{
  const {miloScene}=await import(new URL('/milo-scenes.mjs',location.href).href);const {hydrateMilo,setMiloState}=await import(new URL('/motion.mjs',location.href).href);
  document.body.innerHTML='<main id="motion-artboard"><h1>Milo · motion studies</h1><p>TEST ONLY · original artwork + contextual vector props</p><section id="scenes"></section><section id="gestures"></section></main>';
  document.querySelector('#scenes').innerHTML=['route','food','stay','fuel','charging','rest'].map(key=>`<article><h2>${key}</h2>${miloScene(key,154)}<div>${miloScene(key,48)}${miloScene(key,40)}</div></article>`).join('');
  document.querySelector('#gestures').innerHTML=['confirm','notice','warning','error'].map(key=>`<article><h2>${key}</h2>${miloScene('route',64)}</article>`).join('');
  hydrateMilo(document);for(const img of document.querySelectorAll('#scenes img'))setMiloState(img,'think');for(const article of document.querySelectorAll('#gestures article'))setMiloState(article.querySelector('img'),article.querySelector('h2').textContent);
 });
 await page.addStyleTag({content:'body{background:#f7f5ef}#motion-artboard{max-width:1000px;margin:0 auto;padding:32px;font-family:system-ui;color:#344132}#motion-artboard h1{font-size:26px;margin:0}#motion-artboard p{font-size:13px;color:#7e8171}#scenes,#gestures{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}#gestures{grid-template-columns:repeat(4,1fr);margin-top:20px}#motion-artboard article{display:flex;flex-direction:column;align-items:center;background:#fffdf8;border:1px solid #e0e1d5;border-radius:18px;padding:12px}#motion-artboard h2{font-size:13px;font-weight:500;letter-spacing:.08em;text-transform:uppercase}#motion-artboard article>div{display:flex;align-items:end;gap:8px;margin-top:12px}'});
 await page.setViewportSize({width:1000,height:1000});await page.waitForFunction(()=>document.querySelector('#scenes img').getAttribute('data-milo-playing')==='true');
 assert.deepEqual(await page.locator('#scenes article').first().locator('.milo-scene').evaluateAll(nodes=>nodes.map(node=>Math.round(node.getBoundingClientRect().width))),[154,48,40]);
 for(const [name,delay]of [['frame-000',0],['frame-350',350],['frame-850',500],['frame-1550',700]]){await page.waitForTimeout(delay);await shot(`${name}.png`);}
 await page.evaluate(async()=>{const {setMiloPaused}=await import(new URL('/motion.mjs',location.href).href);setMiloPaused(true);});assert.equal(await page.locator('[data-milo-playing=true]').count(),0);assert.equal(await page.evaluate(()=>document.getAnimations().filter(animation=>animation.playState==='running').length),0);await shot('paused-artboard.png');
 await page.evaluate(async()=>{const {setMiloPaused}=await import(new URL('/motion.mjs',location.href).href);setMiloPaused(false);});await page.waitForFunction(()=>document.querySelector('#scenes img').getAttribute('data-milo-playing')==='true');assert.equal(await page.locator('#gestures [data-milo-playing=true]').count(),0);pass('Sampled source components, manual pause stops all prop/clip motion; one-shots do not replay');
 const contactSheets=await captureMiloContactSheets(page,output);
 assert.deepEqual(errors,[]);assert.deepEqual(await hashes(),sourceHashes,'Motion sources changed during verification');await writeFile(path.join(output,'report.json'),JSON.stringify({status:'pass',testOnly:true,scope:'Synthetic browser interaction; physical phones and live providers unverified.',checks,errors,sourceHashes,contactSheets},null,2));
}finally{roadRelease?.();motorwayRelease?.();await browser.close();app.closeAllConnections();await new Promise(resolve=>app.close(()=>resolve(undefined)));}
