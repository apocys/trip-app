/** Served-app reminder UI acceptance. Native calls are explicitly TEST ONLY stubs. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=process.env.QA_OUTPUT_DIR??'work/qa-reminders';await mkdir(output,{recursive:true});
const observations=[],providerCalls=[],errors=[];
const unavailable=async()=>{providerCalls.push('unexpected');return {status:'unavailable'};};
const server=createApp({geographyProvider:{geocode:unavailable,reverse:unavailable,route:unavailable},fuelProvider:{query:unavailable},chargingProvider:{query:unavailable}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const url=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`,browser=await chromium.launch({headless:true});
const pass=(name,evidence)=>observations.push({name,result:'PASS',evidence});
async function context(options,kind='native'){
 const ctx=await browser.newContext(options);await ctx.route('https://**/*',route=>route.abort());
 await ctx.addInitScript(kind=>{
  const state={schedules:[],clears:0,permissions:0,resolve:null,result:{cleared:true,id:'miloroute.trip-reminder'}};(/** @type {any} */(window)).__reminderQA=state;
  if(kind!=='browser')Object.defineProperty(window,'MilorouteNative',{value:{platform:'android',supports:['notifications'],notify:payload=>{state.schedules.push(payload);return new Promise(resolve=>{state.resolve=resolve;});},...(kind==='native'?{cancelReminder:async()=>{state.clears++;return state.result;}}:{})}});
 },kind);
 return ctx;
}
try{
 for(const row of [{name:'en-390',width:390,height:844,lang:'en'},{name:'fr-320',width:320,height:740,lang:'fr'},{name:'en-1440',width:1440,height:900,lang:'en'},{name:'en-reduced',width:390,height:844,lang:'en',reduced:true}]){
  const ctx=await context({viewport:{width:row.width,height:row.height},isMobile:row.width<500,hasTouch:row.width<500,reducedMotion:row.reduced?'reduce':'no-preference'}),page=await ctx.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url);await page.locator('#notifications-toggle').waitFor();if(row.lang==='fr')await page.click('#language-switch');
  await page.click('#notifications-toggle');await page.locator('#native-clear-reminder').waitFor({state:'visible'});
  assert.equal(await page.locator('#enable-notifications').isHidden(),true);assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.clears),0);assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.schedules.length),0);
  for(const selector of ['#native-reminder','#native-clear-reminder']){
   const box=await page.locator(selector).boundingBox();assert.ok(box.width>=44&&box.height>=44);assert.ok(box.x>=0&&box.x+box.width<=row.width);assert.ok(box.y>=0&&box.y+box.height<=row.height);
  }
  assert.equal(await page.locator('#native-clear-reminder').innerText(),row.lang==='fr'?'Effacer le rappel':'Clear reminder');
  await page.evaluate(()=>{const tag=document.createElement('div');tag.textContent='TEST ONLY · native actions stubbed';tag.style='position:fixed;bottom:5px;left:8px;z-index:100;font:11px system-ui;background:#fff;color:#214537;padding:5px;border-radius:6px';document.body.append(tag);});
  await page.screenshot({path:path.join(output,`reminder-${row.name}.png`)});
  pass(`${row.name} alert controls`,'Native controls appear without a permission request or a passive action; labelled icon buttons fit the viewport with 44px targets.');
  await page.click('#native-reminder');await page.locator('#break-reminder-dialog[open]').waitFor();assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.schedules.length),0);await page.click('.break-reminder-submit');assert.equal(await page.locator('#native-clear-reminder').isDisabled(),true);assert.equal(await page.locator('#native-reminder').getAttribute('aria-busy'),'true');
  assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.schedules[0].delaySeconds),1800);
  await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.resolve({scheduled:true,id:'miloroute.trip-reminder'}));await page.waitForFunction(()=>!(/** @type {HTMLButtonElement} */(document.getElementById('native-clear-reminder'))).disabled);
  await page.click('#native-clear-reminder');await page.waitForFunction(()=>(/** @type {any} */(window)).__reminderQA.clears===1);await page.waitForFunction(()=>/Reminder cleared|Rappel effacé/.test(document.getElementById('toast-text').textContent));
  assert.equal(await page.locator('#native-clear-reminder').isDisabled(),false);assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.schedules.length),1);
  pass(`${row.name} schedule and clear`,'Schedule and clear each require a tap; pending actions disable both controls and clearing returns readable feedback without scheduling again.');
  await page.evaluate(()=>{(/** @type {any} */(window)).__reminderQA.result={cleared:false,id:'miloroute.trip-reminder'};});await page.click('#native-clear-reminder');await page.waitForFunction(()=>/Could not clear|Impossible d’effacer/.test(document.getElementById('toast-text').textContent));
  pass(`${row.name} rejected clear`,'Unknown or failed clearing stays a readable failure, never a success.');
  await page.reload();if(row.lang==='fr')await page.click('#language-switch');await page.click('#notifications-toggle');await page.locator('#native-clear-reminder').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.clears),0);
  await page.click('#native-clear-reminder');await page.waitForFunction(()=>(/** @type {any} */(window)).__reminderQA.clears===1);assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.schedules.length),0);
  pass(`${row.name} reload`,'Clearing remains available after reload without stored trip, reminder, price or permission state.');
  await page.keyboard.press('Escape');assert.equal(await page.locator('#notifications-panel').isHidden(),true);assert.equal(await page.locator('#notifications-toggle').evaluate(button=>document.activeElement===button),true);
  await ctx.close();
 }
 for(const kind of ['browser','old-native']){
  const ctx=await context({viewport:{width:390,height:844}},kind),page=await ctx.newPage();await page.goto(url);await page.click('#notifications-toggle');assert.equal(await page.locator('#native-clear-reminder').isHidden(),true);assert.equal(await page.evaluate(()=>(/** @type {any} */(window)).__reminderQA.clears),0);if(kind==='browser')assert.equal(await page.locator('#native-reminder').isHidden(),true);else{await page.evaluate(()=>{const tag=document.createElement('div');tag.textContent='TEST ONLY · earlier native capability';tag.style='position:fixed;bottom:5px;left:8px;z-index:100;font:11px system-ui;background:#fff;padding:5px';document.body.append(tag);});await page.screenshot({path:path.join(output,'reminder-reference.png')});}
  pass(`${kind} capability fallback`,'Unsupported shells hide native clearing and make no synthetic success or native action.');await ctx.close();
 }
 assert.deepEqual(providerCalls,[]);assert.deepEqual(errors,[]);pass('No unintended effects','No uncaught errors or geography/fuel/charging provider attempt. Browser stubs do not prove OS behavior.');
 await writeFile(path.join(output,'reminder-browser-report.json'),JSON.stringify({testOnly:true,date:new Date().toISOString(),integration:'Actual served app with explicit native stubs; separate native OS acceptance required',observations},null,2)+'\n');console.log(`${observations.length} reminder browser groups passed.`);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
