/** TEST ONLY actual coarse-pointer app fields; resized viewports are not OS keyboards. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createApp} from '../server/app.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/qa-mobile-fields');await mkdir(output,{recursive:true});
const files=['public/map.mjs','public/app-shell.css','public/index.html','public/app.js','public/mobile-field-focus.mjs','public/live-planner.css','scripts/mobile-field-layout-browser-check.mjs'];
const hashes=async()=>Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')]))),sourceHashes=await hashes();
const server=createApp({env:{},placesProvider:async()=>[]});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */(server.address()).port}`;
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),page=await context.newPage();
const checks=[],captures=[],errors=[];let deviceCalls=0;await context.exposeBinding('testOnlyDeviceCall',()=>deviceCalls++);await context.addInitScript(()=>{Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){void window['testOnlyDeviceCall']();},watchPosition(){void window['testOnlyDeviceCall']();return 1;},clearWatch(){}}});});
await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());page.on('pageerror',error=>errors.push(error.message));
try{
 await page.goto(base);await page.locator('[data-trip-interface-mode="customize"]').click();await page.locator('#trip-preferences').evaluate(node=>node.open=true);await page.locator('#location-origin').fill('TEST ONLY — unsaved address');await page.locator('#trip-budget').fill('1200.50');
 for(const language of ['en','fr']){
  if(await page.locator('html').getAttribute('lang')!==language)await page.locator('#language-switch').click();
  for(const [width,height]of [[320,700],[390,844],[844,390],[932,430],[700,320],[802,118]]){
   await page.setViewportSize({width,height});const fields=[];
   for(const id of ['location-origin','location-destination','trip-budget','night-budget']){
    const field=page.locator('#'+id);assert.equal(await field.count(),1,id);const actual=await field.evaluate(node=>({font:parseFloat(getComputedStyle(node).fontSize),mode:node.getAttribute('inputmode'),coarse:matchMedia('(pointer:coarse)').matches,value:node.value,height:node.getBoundingClientRect().height}));
    assert.ok(actual.coarse);assert.ok(actual.font>=16,JSON.stringify({language,width,height,id,...actual}));assert.ok(actual.height>=44,JSON.stringify({language,width,height,id,...actual}));fields.push({id,...actual});
   }
   await page.locator('#location-origin').focus();await page.waitForFunction(()=>document.activeElement?.id==='location-origin');for(const button of await page.locator('.address-line .lookup-button').all()){const height=await button.evaluate(node=>node.getBoundingClientRect().height);assert.ok(height>=44);}const headerShown=await page.locator('.site-header').isVisible();assert.equal(headerShown,!(width>800&&height<=430));assert.equal(await page.locator('#location-origin').inputValue(),'TEST ONLY — unsaved address');assert.equal(await page.locator('#trip-budget').inputValue(),'1200.50');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));captures.push({language,width,height,fields,headerShown});
   if(width===802){
    for(const id of ['location-origin','trip-budget']){
     await page.locator('#'+id).focus();await page.waitForTimeout(150);
     const visible=await page.locator('#'+id).evaluate(node=>{const r=node.getBoundingClientRect(),x=r.left+r.width/2;return r.top>=0&&r.bottom<=innerHeight&&[r.top+2,r.top+r.height/2,r.bottom-2].every(y=>node.contains(document.elementFromPoint(x,y)));});
     assert.ok(visible,language+' full '+id+' remains visible in actual Fold keyboard-sized viewport');
     assert.equal(await page.locator('.bottom-nav').isVisible(),false);
     await page.screenshot({path:path.join(output,`mobile-fields-${language}-${width}x${height}-${id}.png`)});
    }
   }
   if((width===844&&language==='en')||(width===390&&height===844&&language==='fr'))await page.screenshot({path:path.join(output,`mobile-fields-${language}-${width}x${height}.png`)});await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();});assert.ok(await page.locator('.site-header').isVisible());assert.ok(await page.locator('.bottom-nav').isVisible());
  }
  checks.push({name:language+' coarse-pointer fields retain readable fonts and typed values through portrait/landscape',result:'pass'});
 }
 await context.close();const desktop=await browser.newContext({viewport:{width:1440,height:1000},hasTouch:false});const desktopPage=await desktop.newPage();await desktop.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());await desktopPage.goto(base);await desktopPage.locator('[data-trip-interface-mode="customize"]').click();const font=await desktopPage.locator('#location-origin').evaluate(node=>parseFloat(getComputedStyle(node).fontSize));assert.equal(font,14);await desktop.close();checks.push({name:'Fine-pointer desktop retains compact address typography',result:'pass'});
 assert.deepEqual(errors,[]);assert.equal(deviceCalls,0);assert.deepEqual(await hashes(),sourceHashes);await writeFile(path.join(output,'mobile-field-report.json'),JSON.stringify({status:'pass',checks,captures,sourceHashes,errors,deviceCalls,scope:'Actual Chromium responsive CSS and raw values with coarse/fine pointers. No actual OS keyboard, Safari, physical phone or provider acceptance.'},null,2)+'\n');console.log(checks.length+' mobile field groups passed.');
}catch(error){await writeFile(path.join(output,'mobile-field-failure.json'),JSON.stringify({error:String(error),captures,sourceHashes,errors},null,2));if(!page.isClosed())await page.screenshot({path:path.join(output,'mobile-field-failure.png')}).catch(()=>{});throw error;
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
