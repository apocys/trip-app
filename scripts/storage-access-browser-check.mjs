/** TEST ONLY: actual planner startup and explicit persistence under denied browser storage. */
import assert from 'node:assert/strict';
import {showTripCustomization,showTripStage} from './browser-navigation.mjs';
import {mkdir,readFile,writeFile,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {navigationPhoneProvider} from './fixtures/navigation-phone.mjs';
import {messages} from '../public/i18n.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/storage-access-browser');await mkdir(output,{recursive:true});
const files=['scripts/browser-navigation.mjs','public/route-drafts.mjs','public/app.js','public/index.html','public/sw.js','public/i18n.mjs','public/app-shell.css','scripts/storage-access-browser-check.mjs','scripts/fixtures/navigation-phone.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')]))),sourceHashes=await hashes();
let publicDir=path.resolve('public');
if(process.env.QA_STORAGE_BASELINE==='1'){
 publicDir=path.join(output,'baseline/public');await cp('public',publicDir,{recursive:true});await cp('shared',path.join(output,'baseline/shared'),{recursive:true});
 await writeFile(path.join(publicDir,'route-drafts.mjs'),execFileSync('git',['show','bd63862:public/route-drafts.mjs']));
}
const {geographyProvider,calls}=navigationPhoneProvider();
const app=createApp({publicDir,env:{},apiLimit:1000,geographyProvider,placesProvider:async()=>[],fuelProvider:{query:async()=>({status:'unavailable',stations:[]})},chargingProvider:{query:async()=>({status:'unavailable',stations:[]})}});
await new Promise(resolve=>app.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(app.address())).port}`,browser=await chromium.launch({headless:true});
const checks=[],errors=[],screenshots=[];let page=null;
const pass=(name,evidence)=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
const shot=async name=>{await page.screenshot({path:path.join(output,name)});screenshots.push(name);};
try{
 for(const mode of ['getter','getItem','setItem','removeItem','normal'])for(const language of ['en','fr']){
  const context=await browser.newContext({viewport:{width:language==='fr'?320:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
   await context.addInitScript(mode=>{
    const qa={gpsCalls:0};(/** @type {any} */(window)).__storageQA=qa;
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(){qa.gpsCalls++;}}});
    if(mode==='getter')Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('TEST ONLY denied storage getter','SecurityError');}});
    else if(mode!=='normal')Storage.prototype[mode]=()=>{throw new DOMException('TEST ONLY denied '+mode,mode==='setItem'?'QuotaExceededError':'SecurityError');};
   },mode);
   page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
   await page.goto(base);await page.waitForFunction(()=>(/** @type {HTMLInputElement|null} */(document.querySelector('#location-origin')))?.disabled===false);
   if(language==='fr')await page.click('#language-switch');
   assert.equal(await page.locator('html').getAttribute('lang'),language);
   await page.click('button[data-view="saved"]');assert.equal(await page.locator('#saved-view').isVisible(),true);
   await page.click('button[data-view="planner"]');await showTripCustomization(page,{origin:{label:'Eiffel'},destination:{label:'Louvre'}});
   for(const [which,label]of [['origin','Eiffel'],['destination','Louvre']]){await page.fill('#location-'+which,label);await page.click(`[data-lookup-point="${which}"]`);await page.locator('#'+which+'-matches .location-match').first().click();}
   await page.click('.plan-submit');await page.locator('[data-road-id]').first().waitFor();
   if(await page.locator('#sheet-toggle').getAttribute('aria-expanded')!=='true')await page.click('#sheet-toggle');
   await page.waitForFunction(()=>document.querySelectorAll('.route-map__pin-label').length===2);
   await page.click('#save-road');await page.fill('#trip-name','TEST ONLY storage '+mode);await page.click('#save-form button[type="submit"]');
   if(['getter','getItem','setItem'].includes(mode)){
    const warning=page.locator('#save-status');await warning.waitFor({state:'visible'});
    assert.equal(await warning.innerText(),messages[language].saveFailed);
    assert.equal(await warning.getAttribute('role'),'alert');
    assert.equal(await page.locator('#trip-name').getAttribute('aria-describedby'),'save-status');
    const bounds=await warning.evaluate(node=>{const a=node.getBoundingClientRect(),b=node.closest('dialog').getBoundingClientRect();return a.width>0&&a.height>0&&a.top>=b.top&&a.bottom<=b.bottom&&a.left>=b.left&&a.right<=b.right;});assert.equal(bounds,true);
    assert.equal(await page.locator('#save-dialog').evaluate(node=>(/** @type {HTMLDialogElement} */(node)).open),true);
    assert.equal(await page.locator('#trip-name').inputValue(),'TEST ONLY storage '+mode);
    await shot(`storage-${mode}-${language}.png`);await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#save-status')?.hasAttribute('hidden')===true&&document.querySelector('#trip-name')?.getAttribute('aria-describedby')===null);assert.equal(await page.locator('#save-status').isVisible(),false);assert.equal(await page.locator('#trip-name').getAttribute('aria-describedby'),null);
   }else{
    await page.locator('#save-dialog').waitFor({state:'hidden'});await page.click('button[data-view="saved"]');
    assert.equal(await page.locator('[data-open-road]').count(),1);
    if(mode==='removeItem'){
     page.once('dialog',dialog=>dialog.accept());await page.click('#clear-trips');
     await page.waitForFunction(expected=>document.querySelector('#toast')?.textContent===expected,messages[language].clearTripsFailed);
     assert.equal(await page.locator('[data-open-road]').count(),1);await shot(`storage-${mode}-${language}.png`);
    }else{
     await page.reload();await page.waitForFunction(()=>(/** @type {HTMLInputElement|null} */(document.querySelector('#location-origin')))?.disabled===false);
     if(await page.locator('html').getAttribute('lang')!==language)await page.click('#language-switch');
     await page.click('button[data-view="saved"]');assert.equal(await page.locator('[data-open-road]').count(),1);
     await page.locator('[data-open-road]').click();if(await page.locator('body').getAttribute('data-trip-interface')==='easy')await showTripStage(page,'ready');await page.locator('#navigate-route').waitFor();
     await page.click('button[data-view="saved"]');
     await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('TEST ONLY sample deletion blocked','SecurityError');};});
     page.once('dialog',dialog=>dialog.accept());await page.click('#clear-trips');
     await page.waitForFunction(expected=>document.querySelector('#toast')?.textContent===expected,messages[language].clearTripsFailed);
     assert.equal(await page.locator('[data-open-road]').count(),0);
     pass(`Partial Clear · ${language}`, 'Sample writes fail while road removal succeeds: saved road disappears, current historical plan remains, and feedback reports partial failure rather than success.');

    }
    await page.click('button[data-view="planner"]');
   }
   assert.equal(await page.locator('#location-origin').inputValue(),'TEST ONLY · Tour Eiffel, Paris');
   assert.equal(await page.locator('#location-destination').inputValue(),'TEST ONLY · Musée du Louvre, Paris');
   assert.equal(await page.locator('[data-road-id]').count(),1);
   assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__storageQA.gpsCalls),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   pass(`${mode} · ${language} phone planner`,mode==='normal'?'Actual save, reload and reopen retain a historical road.':mode==='removeItem'?'Failed Clear keeps the retained road and gives a truthful partial-failure message.':'Denied storage still allows actual addresses, road/map pins and current-plan editing; failed Save stays open with its name and an inline accessible warning inside the dialog.');
  }finally{await context.close();}
 }
 assert.equal(calls.reverse,0);assert.deepEqual(await hashes(),sourceHashes);
 pass('Scope and source stability','Injected storage failures only; original production bytes unchanged, no GPS acquisition, external suppliers, booking or receiving-map launch.');
 await writeFile(path.join(output,'storage-access-browser-report.json'),JSON.stringify({status:'pass',checkedAt:new Date().toISOString(),testOnly:true,baseline:process.env.QA_STORAGE_BASELINE==='1',scope:'Actual served EN/FR 320/390 phone planner with synthetic roads and storage faults. Worker installation is blocked in this suite; the separate update suite owns installed-worker behavior.',checks,sourceHashes,verifiedSourceHashes:await hashes(),screenshots,errors,calls},null,2)+'\n');
}catch(error){if(page&&!page.isClosed())await shot('storage-access-failure.png');await writeFile(path.join(output,'storage-access-failure.json'),JSON.stringify({error:String(error),checks,errors,calls,sourceHashes},null,2)+'\n');throw error;}
finally{await browser.close();app.closeAllConnections();await new Promise(resolve=>app.close(()=>resolve(undefined)));}
