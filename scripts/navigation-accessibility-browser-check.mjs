/** TEST ONLY: served navigation geometry and browser text enlargement; no native font claim. */
import assert from 'node:assert/strict';
import {showTripCustomization,showTripStage} from './browser-navigation.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {navigationPhoneProvider} from './fixtures/navigation-phone.mjs';

const startedAt=Date.now();
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/navigation-accessibility-browser');
await mkdir(output,{recursive:true});
const files=['scripts/browser-navigation.mjs','public/map.mjs','public/navigation-journey.css','public/navigation-journey-ui.mjs','public/app-shell.css','public/trip-interface.css','public/app.js','public/index.html','public/sw.js','scripts/fixtures/navigation-phone.mjs','scripts/navigation-accessibility-browser-check.mjs'];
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
// Observe natural layout/scroll settling, including touch inertia. Do not move,
// refocus or edit anything while waiting; an unreachable control still fails.
async function settled(control){
 await control.evaluate(node=>new Promise((resolve,reject)=>{
  const started=performance.now();let previous='',stableSince=started;
  function sample(){
   const boxes=[];
   for(let parent=node;parent;parent=parent.parentElement){const r=parent.getBoundingClientRect();boxes.push([r.left,r.top,r.width,r.height,parent.scrollTop,parent.scrollLeft]);}
   const current=JSON.stringify(boxes),now=performance.now();
   if(current!==previous){previous=current;stableSince=now;}
   if(now-stableSince>=80)return resolve(undefined);
   if(now-started>5000)return reject(Error('Control layout/scroll did not settle'));
   requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 }));
}
async function wholeControl(selector,{editableTextScroll=false}={}){
 const control=page.locator(selector);
 if(await control.evaluate(node=>Boolean(node.closest('#trip-sheet'))))await page.locator('#toast').waitFor({state:'hidden'});
 await settled(control);
 await control.evaluate(node=>node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 await settled(control);
 const geometry=await control.evaluate((node,editableTextScroll)=>{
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
  if(node.closest('#trip-sheet')&&node.id!=='sheet-toggle'){
   top=Math.max(top,document.querySelector('#sheet-toggle').getBoundingClientRect().bottom);
   bottom=Math.min(bottom,document.querySelector('.bottom-nav').getBoundingClientRect().top);
  }
  // Inset hit probes stay inside the rounded border; the separate rectangle assertion checks every edge.
  const hits=[[rect.left+10,rect.top+10],[rect.right-10,rect.top+10],[rect.left+10,rect.bottom-10],[rect.right-10,rect.bottom-10],[rect.left+rect.width/2,rect.top+rect.height/2]].map(([x,y])=>node.contains(document.elementFromPoint(x,y)));
  return {rect:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height},visible:{left,top,right,bottom},hits,editableTextScroll:editableTextScroll&&node instanceof HTMLInputElement,unclippedText:(editableTextScroll&&node instanceof HTMLInputElement)||(node.scrollHeight<=node.clientHeight+1&&node.scrollWidth<=node.clientWidth+1)};
 },editableTextScroll);
 assert.ok(geometry.rect.width>=44&&geometry.rect.height>=44,`${selector}: 44px target ${JSON.stringify(geometry)}`);
 assert.ok(geometry.rect.left>=geometry.visible.left-1&&geometry.rect.right<=geometry.visible.right+1&&geometry.rect.top>=geometry.visible.top-1&&geometry.rect.bottom<=geometry.visible.bottom+1,`${selector}: full rectangle ${JSON.stringify(geometry)}`);
 assert.ok(geometry.hits.every(Boolean)&&geometry.unclippedText,`${selector}: full label and all hit points ${JSON.stringify(geometry)}`);
 return geometry;
}
try{
 await page.goto(base);
 await page.waitForFunction(()=>(/** @type {HTMLInputElement|null} */(document.querySelector('#location-origin')))?.disabled===false);
 await showTripCustomization(page,{origin:{label:'Eiffel'},destination:{label:'Louvre'}});
 for(const [which,label]of [['origin','Eiffel'],['destination','Louvre']]){
  await page.fill('#location-'+which,label);await page.click(`[data-lookup-point="${which}"]`);await page.locator('#'+which+'-matches .location-match').first().click();
 }
 await page.click('.plan-submit');await page.locator('#navigate-route').waitFor();await page.locator('#toast').waitFor({state:'hidden'});
 await page.evaluate(()=>{const banner=document.createElement('div');banner.textContent='TEST ONLY · synthetic road · browser text stress';banner.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff3d9;color:#593c18;font:11px system-ui;-webkit-text-size-adjust:100%;text-size-adjust:100%;padding:4px;text-align:center;pointer-events:none';document.body.append(banner);});
 for(const locale of ['fr','en'])for(const mode of ['customize','easy'])for(const width of [320,390]){
  await page.setViewportSize({width,height:730});
  if(await page.locator('html').getAttribute('lang')!==locale)await page.click('#language-switch');
  await page.locator(`[data-trip-interface-mode="${mode}"]`).click();if(mode==='easy')await showTripStage(page,'ready');await expand();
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
 for(const percentage of [175,200,311.764706])for(const locale of ['fr','en'])for(const width of [320,390])for(const mode of ['customize','easy']){
  await page.setViewportSize({width,height:730});
  if(await page.locator('html').getAttribute('lang')!==locale)await page.click('#language-switch');
  await page.locator(`[data-trip-interface-mode="${mode}"]`).click();if(mode==='easy')await showTripStage(page,'ready');await expand();
  await textStyle.evaluate(node=>node.textContent='html{-webkit-text-size-adjust:100%;text-size-adjust:100%}');
  const before=await glyphHeight();
  await textStyle.evaluate((node,value)=>node.textContent=`html{-webkit-text-size-adjust:${value}%;text-size-adjust:${value}%}`,percentage);
  const after=await glyphHeight();assert.ok(after>=before*percentage/100*.9,`Text must actually enlarge: ${before} to ${after}`);
  await page.waitForFunction(()=>document.documentElement.dataset.largeText==='true');
  await page.locator('#toast').waitFor({state:'hidden'});
  await page.locator('#workspace').evaluate(node=>node.scrollTo({top:0,behavior:'instant'}));
  await page.locator('[data-map=fit]').tap();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const chrome=await page.evaluate(()=>{
   const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
   return {header:box('.site-header'),nav:box('.bottom-nav'),map:box('.map-stage'),status:box('.route-map__status'),attribution:box('.route-map__attribution'),pins:[...document.querySelectorAll('[data-marker]')].map(node=>{const r=node.getBoundingClientRect();const c=node.querySelector('circle').getBoundingClientRect(),t=node.querySelector('text').getBoundingClientRect();return {name:node.getAttribute('data-marker'),left:r.left,top:r.top,right:r.right,bottom:r.bottom,circle:{left:c.left,top:c.top,right:c.right,bottom:c.bottom},glyph:{left:t.left,top:t.top,right:t.right,bottom:t.bottom}};}),controls:box('.route-map__controls'),locate:box('.map-locate'),headerMeasured:parseFloat(document.documentElement.style.getPropertyValue('--app-header-height')),navMeasured:parseFloat(document.documentElement.style.getPropertyValue('--app-nav-height'))};
  });
  assert.ok(Math.abs(chrome.header.height-chrome.headerMeasured)<=1&&Math.abs(chrome.nav.height-chrome.navMeasured)<=1,'Natural chrome dimensions must match reserved heights');
  assert.ok(chrome.status.bottom+196<=chrome.attribution.top,`Readable road band must remain between map text: ${JSON.stringify(chrome)}`);
  assert.deepEqual(chrome.pins.map(pin=>pin.name),['A','B']);
  for(const pin of chrome.pins){
   assert.ok(pin.glyph.left>=pin.circle.left&&pin.glyph.right<=pin.circle.right&&pin.glyph.top>=pin.circle.top&&pin.glyph.bottom<=pin.circle.bottom&&Math.abs((pin.glyph.top+pin.glyph.bottom-pin.circle.top-pin.circle.bottom)/2)<=2,`Pin graphic text stays centered inside its fixed circle: ${JSON.stringify(pin)}`);
   assert.ok(pin.left>=chrome.map.left&&pin.right<=chrome.map.right&&pin.top>=chrome.map.top&&pin.bottom<=chrome.map.bottom,`Full pin inside actual map: ${JSON.stringify(pin)}`);
   for(const obstacle of [chrome.status,chrome.attribution,chrome.controls,chrome.locate])assert.ok(pin.right<=obstacle.left||pin.left>=obstacle.right||pin.bottom<=obstacle.top||pin.top>=obstacle.bottom,`Pin clear of measured map furniture: ${JSON.stringify({pin,obstacle})}`);
  }
  assert.ok(chrome.attribution.left>=chrome.map.left&&chrome.attribution.right<=chrome.map.right+1&&chrome.attribution.bottom<=chrome.map.bottom+1,'Full attribution stays within the real map');
  await shot(`navigation-accessibility-${locale}-${mode}-${width}-${percentage}-chrome.png`);
  await page.locator('.route-map__attribution').evaluate(node=>node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
  const readableCredits=await page.locator('.route-map__attribution').evaluate(node=>{const rect=node.getBoundingClientRect(),top=document.querySelector('.site-header').getBoundingClientRect().bottom,bottom=document.querySelector('.bottom-nav').getBoundingClientRect().top;return {top:rect.top,bottom:rect.bottom,visibleTop:top,visibleBottom:bottom,textFits:node.scrollHeight<=node.clientHeight+1&&node.scrollWidth<=node.clientWidth+1};});
  assert.ok(readableCredits.top>=readableCredits.visibleTop&&readableCredits.bottom<=readableCredits.visibleBottom&&readableCredits.textFits,'All map credit text can be read above the enlarged footer');
  Object.assign(chrome,{readableCredits});
  await shot(`navigation-accessibility-${locale}-${mode}-${width}-${percentage}-credits.png`);
  for(const selector of ['.wordmark','#motion-toggle','#notifications-toggle'])await wholeControl(selector);
  await wholeControl('#language-switch');
  for(const selector of ['.bottom-nav [data-view=planner]','.bottom-nav [data-view=breaks]','.bottom-nav [data-view=saved]','#sheet-toggle'])await wholeControl(selector);
  await wholeControl('#navigation-actions [data-next-reached]');
  const geometry=await wholeControl('#navigate-route');await shot(`navigation-accessibility-${locale}-${mode}-${width}-${percentage}-action.png`);await page.locator('#navigate-route').tap();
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
  await shot(`navigation-accessibility-${locale}-${mode}-${width}-${percentage}-confirm.png`);
  await page.locator('[data-next-cancel]').tap();
  assert.match(await page.locator('#navigation-actions .navigation-next-progress').innerText(),/0 \/ 1/);
  await page.locator('#navigation-links [data-next-reached]').tap();await wholeControl('[data-next-confirm]');await page.locator('[data-next-confirm]').tap();
  assert.equal(await page.locator('[data-next-launch]').count(),0);
  await wholeControl('#navigation-links [data-next-undo]');await page.locator('#navigation-links [data-next-undo]').tap();
  assert.match(await page.locator('#navigation-actions .navigation-next-progress').innerText(),/0 \/ 1/);
  await page.keyboard.press('Escape');await page.locator('#navigation-dialog').waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.querySelector('#navigate-route')===document.activeElement);
  await wholeControl('#notifications-toggle');
  // Normal Plan generated a genuine unread route-ready notification. Confirm/Undo
  // preserve it; no test badge/state is injected to manufacture this geometry.
  const notification=await page.locator('#notifications-toggle').evaluate(node=>{
   const shape=element=>{const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
   const badge=/** @type {HTMLElement} */(node.querySelector('#notification-count')),range=document.createRange();range.selectNodeContents(badge);
   return {button:shape(node),bell:shape(node.querySelector('[data-icon] svg')),badge:shape(badge),glyph:shape(range),count:badge.textContent,visible:!badge.hidden};
  });
  assert.ok(notification.visible&&Number(notification.count)>0,'A real unread notification must be present');
  for(const part of [notification.bell,notification.badge,notification.glyph])assert.ok(part.left>=notification.button.left&&part.right<=notification.button.right&&part.top>=notification.button.top&&part.bottom<=notification.button.bottom,`Full bell/badge/glyph inside touch target: ${JSON.stringify(notification)}`);
  assert.ok(notification.bell.right<=notification.badge.left||notification.badge.right<=notification.bell.left||notification.bell.bottom<=notification.badge.top||notification.badge.bottom<=notification.bell.top,`Unread badge must not cover bell: ${JSON.stringify(notification)}`);
  await shot(`navigation-accessibility-${locale}-${mode}-${width}-${percentage}-notification.png`);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  pass(`${locale} ${mode} ${width}×730 ${percentage}% browser text, full actions, Cancel/Undo/Escape and readable unread bell`,{before,after,geometry,chrome,notification});
 }
 for(const locale of ['fr','en']){
  await page.setViewportSize({width:320,height:730});
  if(await page.locator('html').getAttribute('lang')!==locale)await page.click('#language-switch');
  await showTripCustomization(page,{origin:{label:'Eiffel'},destination:{label:'Louvre'}});
  await textStyle.evaluate(node=>node.textContent='html{-webkit-text-size-adjust:311.764706%;text-size-adjust:311.764706%}');
  await page.waitForFunction(()=>document.documentElement.dataset.largeText==='true');
  await page.setViewportSize({width:320,height:430});
  await page.locator('#workspace').evaluate(node=>node.scrollTo({top:0,behavior:'instant'}));
  await page.locator('#toast').waitFor({state:'hidden'});
  const touch=await context.newCDPSession(page);
  const beforeScroll=await page.locator('#workspace').evaluate(node=>node.scrollTop);
  let swipes=0;const gestures=[];
  for(;swipes<16;swipes++){
   const positions=await page.evaluate(()=>{const header=document.querySelector('.site-header').getBoundingClientRect(),nav=document.querySelector('.bottom-nav').getBoundingClientRect(),input=document.querySelector('#location-origin').getBoundingClientRect();return {top:header.bottom,bottom:nav.top,inputTop:input.top,inputBottom:input.bottom};});
   if(positions.inputTop>=positions.top&&positions.inputBottom<=positions.bottom)break;
   const direction=positions.inputTop<positions.top?1:-1;
   const distance=Math.min(positions.bottom-positions.top-36,Math.abs((positions.inputTop+positions.inputBottom-positions.top-positions.bottom)/2));
   const start=direction<0?positions.bottom-18:positions.top+18,end=start+direction*distance;
   assert.ok(distance>=12,'Enough visible surface for a natural swipe');
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:160,y:start}]});
   // Model a slow finger drag and rest before lifting, rather than an
   // instantaneous high-velocity fling that can skip the entire field.
   for(let step=1;step<=8;step++){
    await page.waitForTimeout(60);
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:160,y:start+(end-start)*step/8}]});
   }
   await page.waitForTimeout(120);
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await settled(page.locator('#location-origin'));
   gestures.push({before:positions,distance,start,end,after:await page.locator('#location-origin').evaluate(node=>{const r=node.getBoundingClientRect();return {top:r.top,bottom:r.bottom};})});
  }
  const afterScroll=await page.locator('#workspace').evaluate(node=>node.scrollTop);
  const reached=await page.evaluate(()=>{const r=document.querySelector('#location-origin').getBoundingClientRect(),header=document.querySelector('.site-header').getBoundingClientRect(),nav=document.querySelector('.bottom-nav').getBoundingClientRect();return {top:r.top,bottom:r.bottom,visibleTop:header.bottom,visibleBottom:nav.top};});
  assert.ok(afterScroll>beforeScroll+40&&swipes<=16&&reached.top>=reached.visibleTop&&reached.bottom<=reached.visibleBottom,`Real touch swipes reach the editor from the large map: ${JSON.stringify({beforeScroll,afterScroll,swipes,gestures,reached})}`);
  await touch.detach();
  await wholeControl('#location-origin',{editableTextScroll:true});await page.locator('#location-origin').tap();
  await page.setViewportSize({width:320,height:390});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.site-header')).display==='none'&&getComputedStyle(document.querySelector('.bottom-nav')).display==='none');
  const input=await wholeControl('#location-origin',{editableTextScroll:true});
  assert.equal(await page.locator('#location-origin').inputValue(),'TEST ONLY · Tour Eiffel, Paris');
  await shot(`navigation-accessibility-${locale}-312-short-focus.png`);
  await page.locator('#location-origin').press('Tab');await page.setViewportSize({width:320,height:730});
  await wholeControl('#sheet-toggle');await page.locator('#sheet-toggle').tap();
  assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('html').getAttribute('data-large-text'),'true');
  await textStyle.evaluate(node=>node.textContent='html{-webkit-text-size-adjust:100%;text-size-adjust:100%}');
  await page.waitForFunction(()=>document.documentElement.dataset.largeText==='false');
  await expand();
  const restored=await page.evaluate(()=>{const search=document.querySelector('.journey-panel').getBoundingClientRect(),sheet=document.querySelector('#trip-sheet').getBoundingClientRect(),header=document.querySelector('.site-header').getBoundingClientRect(),nav=document.querySelector('.bottom-nav').getBoundingClientRect(),controls=document.querySelector('.route-map__controls').getBoundingClientRect();return {clearance:sheet.top-search.bottom,header:header.height,nav:nav.height,controlsBottom:controls.bottom,sheetTop:sheet.top,workspace:getComputedStyle(document.querySelector('#workspace')).overflowY};});
  assert.equal(restored.workspace,'hidden');assert.ok(restored.header<=70&&restored.nav<=70,'Default text restores compact chrome');
  assert.ok(restored.clearance>=196&&restored.controlsBottom<=restored.sheetTop,'Default overlay map clearance and controls return');
  await wholeControl('#navigation-actions [data-next-reached]');await wholeControl('#navigate-route');
  await page.setViewportSize({width:320,height:430});
  await wholeControl('#location-origin',{editableTextScroll:true});await page.locator('#location-origin').tap();
  await textStyle.evaluate(node=>node.textContent='html{-webkit-text-size-adjust:311.764706%;text-size-adjust:311.764706%}');
  await page.waitForFunction(()=>document.documentElement.dataset.largeText==='true');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  // Passive geometry after native-style reflow: no helper scrolling, refocus or value write.
  const transition=await page.locator('#location-origin').evaluate(node=>{const r=node.getBoundingClientRect(),workspace=document.querySelector('#workspace').getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,visibleTop:Math.max(0,workspace.top),visibleBottom:Math.min(innerHeight,workspace.bottom),focused:document.activeElement===node,value:node.value};});
  assert.ok(transition.focused&&transition.top>=transition.visibleTop&&transition.bottom<=transition.visibleBottom&&transition.left>=0&&transition.right<=320,`Focused planned-route field must remain fully visible after actual glyph reflow: ${JSON.stringify(transition)}`);
  assert.equal(transition.value,'TEST ONLY · Tour Eiffel, Paris');
  await shot(`navigation-accessibility-${locale}-312-focused-transition.png`);
  await page.locator('#location-origin').press('Tab');await page.setViewportSize({width:320,height:730});
  pass(`${locale} largest-text real touch, short focused input, collapsed/restored map and focused planned-route reflow`,{input,restored,touch:{beforeScroll,afterScroll,swipes,gestures,reached},transition});
 }
 assert.deepEqual(errors,[]);assert.equal(calls.reverse,0);assert.deepEqual(await hashes(),sourceHashes);
 pass('Stable source and constrained fixture',{errors,calls});
 await writeFile(path.join(output,'navigation-accessibility-report.json'),JSON.stringify({status:'pass',durationMs:Date.now()-startedAt,checkedAt:new Date().toISOString(),testOnly:true,scope:'Served public-address planner with synthetic route, all external requests blocked; full header/footer/actions, non-overlapping map text, 196px road band and pins after normal Fit, real touch scrolling to the editor, collapsed/restored layout and short-height focused address, five hit points, measured 175%, 200% and 311.764706% CSS browser text growth. No physical system-font, real supplier, GPS or receiving-map acceptance.',checks,screenshots,sourceHashes,verifiedSourceHashes:await hashes(),errors},null,2)+'\n');
}catch(error){await shot('navigation-accessibility-failure.png');await writeFile(path.join(output,'navigation-accessibility-failure.json'),JSON.stringify({error:String(error),checks,errors},null,2)+'\n');throw error;}
finally{await browser.close();app.closeAllConnections();await new Promise(resolve=>app.close(()=>resolve(undefined)));}
