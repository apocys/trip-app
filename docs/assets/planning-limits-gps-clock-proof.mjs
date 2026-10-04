import {createApp} from '../../server/app.mjs';
import {writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const server=createApp();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true}),rows=[];
try{for(const paused of [false,true]){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await context.route('https://**/*',route=>route.abort());
 await context.addInitScript(()=>{const state={calls:0,cancels:0,startedAt:null,resolve:null};window.__gpsQA=state;Object.defineProperty(window,'MilorouteNative',{value:{platform:'android',supports:['location'],getLocation(){state.calls++;state.startedAt=Date.now();return new Promise(resolve=>state.resolve=resolve);},async cancelLocation(){state.cancels++;return {cancelled:true};}}});});
 const page=await context.newPage();await page.clock.install();await page.goto(url);await page.locator('[data-trip-expenses-enabled]').waitFor({state:'attached'});if(paused)await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
 await page.click('#use-location');await new Promise(resolve=>setTimeout(resolve,60));await page.clock.fastForward(69999);
 const before=await page.evaluate(()=>({startedAt:window.__gpsQA.startedAt,now:Date.now(),cancels:window.__gpsQA.cancels,busy:document.getElementById('use-location').getAttribute('aria-busy')}));
 await page.clock.fastForward(1);const at=await page.evaluate(()=>({now:Date.now(),cancels:window.__gpsQA.cancels}));
 await page.evaluate(()=>window.__gpsQA.resolve({longitude:2.35,latitude:48.85,accuracy:12,timestamp:Date.now()}));
 const latePins=await page.locator('.route-map__gps').count();rows.push({paused,before,elapsedBeforeMs:before.now-before.startedAt,at,elapsedAtMs:at.now-before.startedAt,latePins});await context.close();
 }
 const hashes={};for(const filename of ['public/mobile.mjs','scripts/gps-browser-check.mjs'])hashes[filename]=createHash('sha256').update(await readFile(filename)).digest('hex');const evidence={scope:'TEST ONLY native Android position with actual served app; deliberate 60ms harness delay between click and clock advance.',rows,hashes};await writeFile('work/planning-gps/clock-race-proof.json',JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence));
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
