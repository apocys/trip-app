/** TEST ONLY: served navigation geometry and browser text enlargement; no native font claim. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {navigationPhoneProvider} from './fixtures/navigation-phone.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/navigation-accessibility-browser');
await mkdir(output,{recursive:true});
const files=['public/navigation-journey.css','public/navigation-journey-ui.mjs','public/app-shell.css','public/trip-interface.css','public/app.js','public/index.html','public/sw.js','scripts/fixtures/navigation-phone.mjs','scripts/navigation-accessibility-browser-check.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const sourceHashes=await hashes();
const {geographyProvider,calls}=navigationPhoneProvider();
const app=createApp({env:{},apiLimit:1000,geographyProvider,fuelProvider:{query:async()=>({status:'unavailable',stations:[]})},chargingProvider:{query:async()=>({status:'unavailable',stations:[]})},placesProvider:async()=>[]});
await new Promise(resolve=>app.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(app.address())).port}`;
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:320,height:730},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
const page=await context.newPage(),checks=[],screenshots=[],errors=[];
page.setDefaultTimeout(10000);
page.on('pageerror',error=>errors.push(String(error)));
const shot=async name=>{await page.screenshot({path:path.join(output,name)});screenshots.push(name);};
const pass=(name,evidence)=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
const expand=async()=>{if(await page.locator('#sheet-toggle').getAttribute('aria-expanded')!=='true')await page.click('#sheet-toggle');};
async function wholeControl(selector){
 const control=page.locator(selector);
 if(await control.evaluate(node=>Boolean(node.closest('#trip-sheet'))))await page.locator('#toast').waitFor({state:'hidden'});
 await control.evaluate(node=>node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 const geometry=await control.evaluate(node=>{
  const rect=node.getBoundingClientRect();
  let left=0,top=0,right=innerWidth,bottom=innerHeight;
  for(let parent=node.parentElement;parent;parent=parent.parentElement){
   const css=getComputedStyle(parent);
   if(css.display!=='contents'&&/auto|scroll|hidden|clip/.test(css.overflowX+' '+css.overflowY)){
    const box=parent.getBoundingClientRect();
    left=Math.max(left,box.left+parent.clientLeft);right=Math.min(right,box.left+parent.clientLeft+parent.clientWidth);
    top=Math.max(top,box.top+parent.clientTop);bottom=Math.min(bottom,box.top+parent.clientTop+parent.clientHeight);
   }
  }
  if(node.closest('#trip-sheet')){
   top=Math.max(top,document.querySelector('#sheet-toggle').getBoundingClientRect().bottom);
   bottom=Math.min(bottom,document.querySelector('.bottom-nav').getBoundingClientRect().top);
  }
  // Inset hit probes stay inside the rounded border; the separate rectangle assertion checks every edge.
  const hits=[[rect.left+10,rect.top+10],[rect.right-10,rect.top+10],[rect.left+10,rect.bottom-10],[rect.right-10,rect.bottom-10],[rect.left+rect.width/2,rect.top+rect.height/2]].map(([x,y])=>node.contains(document.elementFromPoint(x,y)));
  return {rect:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height},visible:{left,top,right,bottom},hits,unclippedText:node.scrollHeight<=node.clientHeight+1&&node.scrollWidth<=node.clientWidth+1};
 });
 assert.ok(geometry.rect.width>=44&&geometry.rect.height>=44,`${selector}: 44px target ${JSON.stringify(geometry)}`);
 assert.ok(geometry.rect.left>=geometry.visible.left-1&&geometry.rect.right<=geometry.visible.right+1&&geometry.rect.top>=geometry.visible.top-1&&geometry.rect.bottom<=geometry.visible.bottom+1,`${selector}: full rectangle ${JSON.stringify(geometry)}`);
 assert.ok(geometry.hits.every(Boolean)&&geometry.unclippedText,`${selector}: full label and all hit points ${JSON.stringify(geometry)}`);
 return geometry;
}
try{
 await page.goto(base);
 await page.waitForFunction(()=>(/** @type {HTMLInputElement|null} */(document.querySelector('#location-origin')))?.disabled===false);
 await page.locator('[data-trip-interface-mode="customize"]').click();
 for(const [which,label]of [['origin','Eiffel'],['destination','Louvre']]){
  await page.fill('#location-'+which,label);await page.click(`[data-lookup-point="${which}"]`);await page.locator('#'+which+'-matches .location-match').first().click();
 }
 await page.click('.plan-submit');await page.locator('#navigate-route').waitFor();await page.locator('#toast').waitFor({state:'hidden'});
 await page.evaluate(()=>{const banner=document.createElement('div');banner.textContent='TEST ONLY · synthetic road · browser text stress';banner.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff3d9;color:#593c18;font:11px system-ui;padding:4px;text-align:center;pointer-events:none';document.body.append(banner);});
 for(const locale of ['fr','en'])for(const mode of ['customize','easy'])for(const width of [320,390]){
  await page.setViewportSize({width,height:730});
  if(await page.locator('html').getAttribute('lang')!==locale)await page.click('#language-switch');
  await page.locator(`[data-trip-interface-mode="${mode}"]`).click();await expand();
  await wholeControl('#navigation-actions [data-next-reached]');
  const geometry=await wholeControl('#navigate-route');await shot(`navigation-accessibility-${locale}-${mode}-${width}.png`);
  await page.locator('#navigate-route').tap();await page.locator('#navigation-dialog[open]').waitFor();
  await wholeControl('[data-next-launch]');await page.click('#navigation-close');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  pass(`${locale} ${mode} ${width}×730 full navigation target`,geometry);
 }
 // CSS text-size-adjust is a browser-only stress input. Prove glyph growth rather than claiming deviceScaleFactor changes text.
 const glyphHeight=()=>page.locator('#navigate-route').evaluate(node=>{const text=[...node.childNodes].find(child=>child.nodeType===Node.TEXT_NODE&&child.textContent.trim());const range=document.createRange();range.selectNodeContents(text);return Math.max(...[...range.getClientRects()].map(rect=>rect.height));});
 const textStyle=await page.addStyleTag({content:'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}'});
 for(const locale of ['fr','en'])for(const width of [320,390])for(const mode of ['customize','easy']){
  await page.setViewportSize({width,height:730});
  if(await page.locator('html').getAttribute('lang')!==locale)await page.click('#language-switch');
  await page.locator(`[data-trip-interface-mode="${mode}"]`).click();await expand();
  await textStyle.evaluate(node=>node.textContent='html{-webkit-text-size-adjust:100%;text-size-adjust:100%}');
  const before=await glyphHeight();
  await textStyle.evaluate(node=>node.textContent='html{-webkit-text-size-adjust:200%;text-size-adjust:200%}');
  const after=await glyphHeight();assert.ok(after>=before*1.8,`Text must actually enlarge: ${before} to ${after}`);
  await wholeControl('#navigation-actions [data-next-reached]');
  const geometry=await wholeControl('#navigate-route');await page.locator('#navigate-route').tap();
  for(const provider of ['waze','apple','organic','google']){
   const selector=`.navigation-app:has([data-next-app="${provider}"])`;
   await wholeControl(selector);await page.locator(selector).tap();
   assert.equal(await page.locator(`[data-next-app="${provider}"]`).isChecked(),true);
   await wholeControl('[data-next-launch]');
   if(provider==='organic')assert.match(await page.locator('#navigation-links').innerText(),locale==='fr'?/lieu précédent prévu/:/previous planned place/);
  }
  await wholeControl('#navigation-links [data-next-reached]');
  await page.locator('#navigation-links [data-next-reached]').tap();
  await wholeControl('[data-next-confirm]');await wholeControl('[data-next-cancel]');
  await shot(`navigation-accessibility-${locale}-${mode}-${width}-200-confirm.png`);
  await page.locator('[data-next-cancel]').tap();
  assert.match(await page.locator('#navigation-actions .navigation-next-progress').innerText(),/0 \/ 1/);
  await page.locator('#navigation-links [data-next-reached]').tap();await wholeControl('[data-next-confirm]');await page.locator('[data-next-confirm]').tap();
  assert.equal(await page.locator('[data-next-launch]').count(),0);
  await wholeControl('#navigation-links [data-next-undo]');await page.locator('#navigation-links [data-next-undo]').tap();
  assert.match(await page.locator('#navigation-actions .navigation-next-progress').innerText(),/0 \/ 1/);
  await page.keyboard.press('Escape');await page.locator('#navigation-dialog').waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.querySelector('#navigate-route')===document.activeElement);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  pass(`${locale} ${mode} ${width}×730 200% browser text, full actions, Cancel/Undo/Escape`,{before,after,geometry});
 }
 assert.deepEqual(errors,[]);assert.equal(calls.reverse,0);assert.deepEqual(await hashes(),sourceHashes);
 pass('Stable source and constrained fixture',{errors,calls});
 await writeFile(path.join(output,'navigation-accessibility-report.json'),JSON.stringify({status:'pass',checkedAt:new Date().toISOString(),testOnly:true,scope:'Served public-address planner with synthetic route, all external requests blocked; full visible rectangles, five hit points, measured 200% CSS browser text growth. No physical system-font, real supplier, GPS or receiving-map acceptance.',checks,screenshots,sourceHashes,verifiedSourceHashes:await hashes(),errors},null,2)+'\n');
}catch(error){await shot('navigation-accessibility-failure.png');await writeFile(path.join(output,'navigation-accessibility-failure.json'),JSON.stringify({error:String(error),checks,errors},null,2)+'\n');throw error;}
finally{await browser.close();app.closeAllConnections();await new Promise(resolve=>app.close(()=>resolve(undefined)));}
