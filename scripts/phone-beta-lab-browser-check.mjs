/** TEST ONLY phone lab acceptance; no physical device or authentic supplier claim. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/qa-phone-beta-lab');await mkdir(output,{recursive:true});
const files=['scripts/phone-beta-lab.mjs','scripts/fixtures/phone-beta-lab.html','scripts/fixtures/phone-beta-lab.js','scripts/fixtures/phone-beta-lab.css','scripts/phone-beta-lab-browser-check.mjs','public/app.js','public/index.html','public/sw.js','scripts/fixtures/trip-meal-preparation-e2e.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')]))),sourceHashes=await hashes();
const processLab=spawn(process.execPath,['scripts/phone-beta-lab.mjs'],{env:{...process.env,PHONE_LAB_PORT:'0'},stdio:['ignore','pipe','pipe']});
let log='';processLab.stderr.on('data',chunk=>log+=chunk);
const address=await new Promise((resolve,reject)=>{let buffer='';const timeout=setTimeout(()=>reject(new Error('Lab startup timed out: '+log)),10000);processLab.once('exit',code=>{clearTimeout(timeout);reject(new Error('Lab exited '+code+': '+log));});processLab.stdout.on('data',chunk=>{buffer+=chunk;const line=buffer.split('\n')[0];try{const info=JSON.parse(line);clearTimeout(timeout);resolve(info);}catch{/* Wait for full startup line. */}});});
const base=`http://127.0.0.1:${address.port}`,browser=await chromium.launch({headless:true}),checks=[],screenshots=[],errors=[];
const pass=name=>{checks.push({name,result:'pass'});console.log('PASS '+name);};
try{
 const home=await fetch(base);assert.equal(home.status,200);assert.equal(home.headers.get('x-miloroute-test-lab'),'synthetic-only');assert.match(await home.text(),/DONNÉES FICTIVES/);
 const initialHome=await (await fetch(base)).text();assert.match(initialHome,/data-start-trial="a" disabled/);assert.match(initialHome,/data-start-trial="b" disabled/);
 for(const url of ['/trial?variant=invalid','/sw.js','/index.html','//example.com/'])assert.ok((await fetch(base+url)).status>=400,url);
 assert.equal(await (await fetch(base+'/__lab/scorecard.csv')).headers.get('content-type'),'text/csv; charset=utf-8');
 for(const file of ['app.js','trip-interface-ui.mjs','shared/stay-dining.mjs']){const served=Buffer.from(await (await fetch(base+'/'+file)).arrayBuffer());assert.equal(createHash('sha256').update(served).digest('hex'),createHash('sha256').update(await readFile(file.startsWith('shared/')?file:'public/'+file)).digest('hex'));}
 pass('Isolated labelled lab rejects unlabelled/invalid trials, offline install and network-path proxy targets; product modules match accepted bytes');
 const cases=/** @type {Array<[string,string,number]>} */([['a','en',390],['b','en',390],['a','fr',320],['b','fr',320]]);
 let firstStopLabels;
 for(const [variant,language,width]of cases){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  await context.addInitScript(()=>{window['labGpsCalls']=0;Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(){window['labGpsCalls']++;},watchPosition(){window['labGpsCalls']++;return 1;},clearWatch(){}},configurable:true});});
  await page.goto(base);await page.evaluate(()=>{localStorage.setItem('miloroute.road-drafts.v1','stale lab draft');localStorage.setItem('unrelated.preference','keep');});await page.selectOption('#lab-language',language);await page.click(`[data-start-trial="${variant}"]`);await page.waitForFunction(()=>document.body.dataset.phoneLabReady==='true');
  assert.equal(await page.locator('body').getAttribute('data-trip-interface'),variant==='a'?'easy':'customize');assert.equal(await page.locator('html').getAttribute('lang'),language);assert.equal(await page.locator('#departure-date').inputValue(),address.date);assert.equal(await page.evaluate(()=>localStorage.getItem('miloroute.road-drafts.v1')),null);assert.equal(await page.evaluate(()=>localStorage.getItem('unrelated.preference')),'keep');assert.equal(await page.locator('#use-location').isVisible(),false);assert.deepEqual(await page.evaluate(()=>navigator.serviceWorker.getRegistrations().then(items=>items.map(item=>item.scope))),[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const screenshot=`lab-${variant}-${language}-${width}-entry.png`;await page.screenshot({path:path.join(output,screenshot)});screenshots.push(screenshot);
  for(const which of ['origin','destination']){await page.click(`[data-lookup-point="${which}"]`);await page.locator(`#${which}-matches .location-match`).first().click();}
  await page.click('.plan-submit');await page.locator('#search-dialog').waitFor({state:'hidden'});
  if(variant==='b')await page.locator('[data-source-open]').click();
  const dialog=page.locator('#trip-source-dialog');await dialog.locator('[data-source-generate]').waitFor();await dialog.locator('[data-source-field="energy"]').uncheck();await dialog.locator('[data-source-generate]').click();await dialog.locator('[data-easy-draft]').first().waitFor();const first=dialog.locator('[data-easy-draft]').first();assert.equal(await dialog.locator('[data-easy-draft]').count(),3);await first.locator('[data-easy-details-summary]').click();assert.ok((await first.innerText()).includes('TEST ONLY'));await first.locator('[data-easy-review]').check();await first.locator('[data-easy-apply]').click();await dialog.waitFor({state:'hidden'});assert.ok(await page.locator('[data-trip-stop-id]').count()>0);
  await page.click('#save-road');await page.fill('#trip-name',`TEST ${variant.toUpperCase()}`);await page.click('#save-form button[type="submit"]');await page.locator('#save-dialog').waitFor({state:'hidden'});await page.click('[data-view="saved"]');assert.ok((await page.locator('#road-saved-options').innerText()).includes(`TEST ${variant.toUpperCase()}`));
  const stops=await page.evaluate(()=>JSON.parse(localStorage.getItem('miloroute.road-drafts.v1'))[0].snapshot.stops.map(stop=>stop.point.label));if(firstStopLabels)assert.deepEqual(stops,firstStopLabels,'Both arms must offer identical synthetic stop identities');else firstStopLabels=stops;
  assert.equal(await page.evaluate(()=>window['labGpsCalls']),0);
  pass(`${variant.toUpperCase()} ${language}${width}: fresh storage, same inputs, no SW/GPS, actual address confirmation, three alternatives, reviewed Apply and Save`);
  await context.close();
 }
 const context=await browser.newContext(),page=await context.newPage();await page.goto(base+'/trial?variant=a');await page.waitForFunction(()=>document.body.dataset.phoneLabReady==='true');page.on('dialog',dialog=>dialog.dismiss());await page.evaluate(()=>{const link=document.createElement('a');link.href='tel:+33400000003';link.id='test-call';link.textContent='TEST ONLY call';document.body.append(link);});let external=0;page.on('request',request=>{if(new URL(request.url()).origin!==base)external++;});await page.locator('#test-call').click();assert.equal(external,0);assert.ok(page.url().startsWith(base));await context.close();pass('Synthetic phone and external-navigation links cannot launch from decorated trials');
 assert.deepEqual(errors,[]);assert.deepEqual(await hashes(),sourceHashes);await writeFile(path.join(output,'phone-beta-lab-verification.json'),JSON.stringify({status:'pass',checkedAt:new Date().toISOString(),testOnlySuppliers:true,productionDeployed:false,physicalDeviceTested:false,checks,screenshots,errors,sourceHashes},null,2)+'\n');
}catch(error){
 await writeFile(path.join(output,'phone-beta-lab-failure.json'),JSON.stringify({error:String(error),checks,errors,log,sourceHashes},null,2)+'\n');
 const last=browser.contexts().at(-1)?.pages().at(-1);if(last){await writeFile(path.join(output,'failure-body.txt'),await last.locator('body').innerText());await last.screenshot({path:path.join(output,'failure.png'),timeout:10000}).catch(()=>{});}throw error;
}finally{await browser.close();processLab.kill('SIGTERM');await new Promise(resolve=>processLab.once('exit',resolve));}
