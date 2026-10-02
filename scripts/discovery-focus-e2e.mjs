/** Source-backed discovery markers. Isolated TEST ONLY fixtures; no paid/GPS requests. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {CHARGING_DIRECTORY_SOURCE} from '../public/charging-search.mjs';
import {project} from '../public/map.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const expectedShell=/const CACHE = '(miloroute-shell-v\d+)'/.exec(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'))?.[1];
assert.ok(expectedShell,'The served source must declare a versioned shell cache.');
const outputDir=process.env.QA_OUTPUT_DIR??'work/discovery-focus-e2e';await mkdir(outputDir,{recursive:true});
const observations=[],errors=[],httpCalls=[],fuelQueries=[],chargingQueries=[],routeQueries=[];
const pass=(name,evidence)=>{observations.push({name,result:'pass',evidence});console.log(`PASS ${name}`);};
const source={name:'TEST ONLY public-address fixture',url:'https://cartes.gouv.fr/'};
const origin={id:'origin',label:'TEST ONLY Departure street',coordinates:[4.80,45.74],source};
const destination={id:'destination',label:'TEST ONLY Arrival street',coordinates:[4.832,45.757],source};
let unavailable=false;
/** @type {{release:()=>void,promise:Promise<void>}|null} */let held=null;
const fuelStations=grade=>[
 {id:'fresh',address:'TEST ONLY Fresh fuel street',coordinates:{lon:4.83,lat:45.76},pricePerLitre:1.789,freshness:'reported-within-24h',stockStatus:'unconfirmed'},
 {id:'old',address:'TEST ONLY Old fuel street',coordinates:{lon:4.84,lat:45.77},pricePerLitre:1.699,freshness:'older-than-24h',stockStatus:'unconfirmed'},
 {id:'shortage',address:'TEST ONLY Shortage street',coordinates:{lon:4.85,lat:45.78},pricePerLitre:1.599,freshness:'reported-within-24h',stockStatus:'reported-shortage'},
 {id:'missing',address:'TEST ONLY Missing position',coordinates:null,pricePerLitre:null,freshness:'unknown',stockStatus:'unconfirmed'},
 {id:'unsafe',address:'TEST ONLY Untrusted station',coordinates:{lon:4.86,lat:45.79},pricePerLitre:1.499,freshness:'reported-within-24h',stockStatus:'unconfirmed',sourceUrl:'https://invalid.example/fuel'},
 {id:'numeric',address:'45.757, 4.832',city:'45.76, 4.83',coordinates:{lon:4.87,lat:45.8},pricePerLitre:null,freshness:'unknown',stockStatus:'unconfirmed'}
].map(item=>({city:'Fixture city',observedAt:new Date().toISOString(),fuel:grade,sourceUrl:FUEL_SOURCE,...item}));
const evse=(id,connectors,powerKw)=>({id,connectors,powerKw,availability:'unknown',availabilityFreshness:'unknown'});
const chargingStations=[
 {id:'fast',name:'TEST ONLY Fast charging',coordinates:[4.83,45.76],points:[evse('ccs-fast',['ccs'],150)]},
 {id:'cross',name:'TEST ONLY Separate plugs',coordinates:[4.84,45.77],points:[evse('ccs-slow',['ccs'],22),evse('type2-fast',['type2'],150)]},
 {id:'unknown',name:'TEST ONLY Unknown power',coordinates:[4.85,45.78],points:[evse('ccs-unknown',['ccs'],null)]},
 {id:'missing',name:'TEST ONLY Missing point',coordinates:null,points:[evse('missing-ccs',['ccs'],150)]},
 {id:'unsafe',name:'TEST ONLY Unsafe source',coordinates:[4.86,45.79],points:[evse('unsafe-ccs',['ccs'],150)],sourceUrl:'https://user:password@invalid.example/?token=SECRET'},
 {id:'numeric',name:'45.757, 4.832',address:'45.76, 4.83',city:'45.77, 4.84',coordinates:[4.87,45.8],points:[evse('numeric-ccs',['ccs'],150)]}
].map(item=>({address:'Test charging street',city:'Fixture city',sourceUrl:CHARGING_DIRECTORY_SOURCE,...item}));
const server=createApp({env:{},apiLimit:1000,geographyProvider:{geocode:async query=>({status:'ready',source,candidates:[query.includes('Departure')?origin:destination]}),route:async input=>{routeQueries.push(input);return {status:'ready',dataMode:'provider-reference',waypoints:[],routes:[{id:'test-discovery-road',distanceMeters:5000,durationSeconds:600,geometry:{type:'LineString',coordinates:[origin.coordinates,destination.coordinates]},legs:[{distanceMeters:5000,durationSeconds:600}]}],source,fetchedAt:new Date().toISOString()};}},fuelProvider:{query:async(input,grade)=>{fuelQueries.push({input,grade});if(held)await held.promise;return unavailable?{status:'unavailable',stations:[]}:{status:'ready',stations:fuelStations(grade),fetchedAt:new Date().toISOString(),sourceUrl:FUEL_SOURCE};}},chargingProvider:{query:async input=>{chargingQueries.push(input);if(held)await held.promise;return unavailable?{status:'unavailable',stations:[]}:{status:'ready',stations:chargingStations,fetchedAt:new Date().toISOString()};}}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:process.env.QA_FOCUS_MOTION==='ordinary'?'no-preference':'reduce'}),page=await context.newPage();
page.on('pageerror',error=>errors.push(error.message));
page.on('request',request=>{const url=new URL(request.url());if(url.origin===base&&url.pathname.startsWith('/api/'))httpCalls.push({path:url.pathname,method:request.method()});});
await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort('blockedbyclient'));
await context.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{const note=document.createElement('div');note.textContent='TEST ONLY · imagery blocked';note.style.cssText='position:fixed;right:4px;bottom:3px;z-index:999;pointer-events:none;background:#fff8dc;color:#583f13;font:9px system-ui;padding:2px 4px;border-radius:3px';document.body.append(note);},{once:true}));
await context.addInitScript(()=>{window['testGpsCalls']=0;Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(){window['testGpsCalls']++;},watchPosition(){window['testGpsCalls']++;return 1;},clearWatch(){}}});});
const markers=page.locator('[data-discovery-id]');
const marker=id=>page.locator(`[data-discovery-id="${id}"]`);
const card=id=>page.locator(`[data-discovery-card="${id}"]`);
const requests=()=>httpCalls.length;
async function frames(){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(undefined)))));}
async function prefs(action){await page.locator('#trip-preferences').evaluate(element=>element.open=true);await action();await page.locator('#trip-preferences').evaluate(element=>element.open=false);}
async function choose(which,label){await page.fill(`#location-${which}`,label);await page.click(`[data-lookup-point="${which}"]`);await page.locator(`#${which}-matches .location-match`).click();}
async function find(kind){if(await page.locator('body').getAttribute('data-view')!=='breaks')await page.click('[data-view="breaks"]');await page.click(`[data-category="${kind}"]`);const response=page.waitForResponse(item=>new URL(item.url()).pathname===`/api/${kind}`);await page.click(kind==='fuel'?'#refresh-fuel':'#find-charging');await response;await page.waitForFunction(kind=>!document.querySelector(`[data-${kind}-cancel]`),kind);await frames();}
async function ids(){return markers.evaluateAll(nodes=>nodes.map(node=>/** @type {HTMLElement} */(node).dataset.discoveryId));}
async function show(id){if(await page.locator('#sheet-toggle').getAttribute('aria-expanded')!=='true')await page.click('#sheet-toggle');await card(id).locator('[data-discovery-show]').click();await frames();assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'),'false');assert.equal(await marker(id).evaluate(element=>document.activeElement===element),true);assert.equal(await marker(id).isVisible(),true);}
async function activate(id,keyboard=false){if(keyboard){await marker(id).focus();await page.keyboard.press('Enter');}else await marker(id).click();await frames();assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'),'true');assert.equal(await card(id).locator('h4').evaluate(element=>document.activeElement===element),true);}
async function target(id){const hit=await marker(id).evaluate(element=>{const rect=element.getBoundingClientRect();return {width:rect.width,height:rect.height,hit:element.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))};});assert.ok(hit.width>=44&&hit.height>=44,JSON.stringify(hit));assert.equal(hit.hit,true,JSON.stringify(hit));}
async function anchor(id,coordinates){const position=await marker(id).evaluate(element=>{const viewport=element.closest('.route-map__viewport'),tile=viewport.querySelector('.route-map__tiles img'),rect=element.getBoundingClientRect(),frame=viewport.getBoundingClientRect();return {left:parseFloat(element.style.left),top:parseFloat(element.style.top),x:rect.x+rect.width/2-frame.x,y:rect.y+rect.height/2-frame.y,tile:{url:tile.getAttribute('src'),left:parseFloat(tile.style.left),top:parseFloat(tile.style.top),size:parseFloat(tile.style.width)-.5}};});const url=new URL(position.tile.url),zoom=Number(url.searchParams.get('TILEMATRIX')),column=Number(url.searchParams.get('TILECOL')),row=Number(url.searchParams.get('TILEROW')),world=project(coordinates),scale=position.tile.size*2**zoom;const expected=[position.tile.left+world[0]*scale-column*position.tile.size,position.tile.top+world[1]*scale-row*position.tile.size];assert.ok(Math.abs(position.left-expected[0])<.01&&Math.abs(position.top-expected[1])<.01,JSON.stringify({position,expected}));assert.ok(Math.abs(position.x-expected[0])<1&&Math.abs(position.y-expected[1])<1,JSON.stringify({position,expected}));}
async function pending(kind){await page.click(`[data-category="${kind}"]`);let release=()=>{};held={promise:new Promise(resolve=>{release=()=>resolve(undefined);}),release:()=>release()};const count=requests();await page.click(kind==='fuel'?'#refresh-fuel':'#find-charging');await page.locator(`[data-${kind}-cancel]`).waitFor();assert.equal(await markers.count(),0);await page.waitForFunction(()=>true);const deadline=Date.now()+5000;while(requests()===count){if(Date.now()>deadline)throw new Error('Held fixture never started');await page.waitForTimeout(10);}return held;}
async function release(value){value.release();held=null;await page.waitForTimeout(100);assert.equal(await markers.count(),0);}

const sourceFiles=['public/app.js','public/locations.mjs','public/map.mjs','public/map.css','public/app-shell.css','public/sw.js'];
const hashes=async()=>Object.fromEntries(await Promise.all(sourceFiles.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const sourceHashesAtStart=await hashes(),shots=[];
const screenshot=async name=>{const file=`discovery-focus-${name}.png`;await page.screenshot({path:path.join(outputDir,file)});shots.push(file);};
const measuredTargets=[];
async function targetControl(selector){const box=await page.locator(selector).evaluate(node=>{const r=node.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,top:r.top,right:r.right,bottom:r.bottom,viewportWidth:innerWidth,viewportHeight:innerHeight,hit:node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),name:node.getAttribute('aria-label')||node.textContent.trim()};});assert.ok(box.width>=44&&box.height>=44,JSON.stringify({selector,...box}));assert.ok(box.left>=0&&box.top>=0&&box.right<=box.viewportWidth&&box.bottom<=box.viewportHeight,JSON.stringify({selector,...box}));assert.equal(box.hit,true,JSON.stringify({selector,...box}));assert.ok(box.name);measuredTargets.push({selector,...box});}
const focus=()=>page.evaluate(()=>{const node=document.activeElement;return {tag:node?.tagName,id:node?.id,className:node?.className,discovery:node?.getAttribute('data-discovery-id')};});
try{
 await page.goto(base);await page.locator('.contact-card').first().waitFor({state:'attached'});
 await choose('origin','Departure street');await choose('destination','Arrival street');
 const response=page.waitForResponse(item=>new URL(item.url()).pathname==='/api/route');await page.click('.plan-submit');await response;await page.locator('[data-road-id]').waitFor();
 await page.setViewportSize({width:390,height:844});await find('fuel');await show('fuel:0');await target('fuel:0');
 const before=requests();await screenshot('selected-en-390');
 await context.setOffline(true);await page.waitForFunction(()=>document.querySelectorAll('[data-discovery-id]').length===0);
 await screenshot('offline-en-390');
 assert.equal(await page.locator('.route-map__viewport').evaluate(node=>document.activeElement===node),true,`Focused station removal must preserve keyboard access on map viewport: ${JSON.stringify(await focus())}`);
 assert.equal(requests(),before);assert.equal(await page.evaluate(()=>window['testGpsCalls']),0);
 pass('Offline removal retains keyboard map access','A genuine connectivity transition removes the source station while its marker has native focus; focus moves to the map viewport without a request or GPS action.');
 await context.setOffline(false);await frames();assert.equal(requests(),before);
 await page.keyboard.press('ArrowRight');await frames();
 assert.equal(await page.locator('.route-map__viewport').evaluate(node=>document.activeElement===node),true);
 pass('Reconnect does not resurrect a station or steal focus','Returning online makes no source request, retains viewport focus and allows native map panning.');

 await find('fuel');await show('fuel:0');const beforeResize=requests();
 await page.setViewportSize({width:740,height:320});await frames();
 assert.equal(await marker('fuel:0').isVisible(),true,'Compact landscape must retain the selected station.');
 await target('fuel:0');
 for(const action of ['[data-category=stays]','[data-category=charging]','[data-category=food]','[data-category=fuel]','[data-map=in]','[data-map=out]','[data-map=fit]','#map-locate'])await targetControl(action);
 assert.equal(await page.locator('.map-milo').isVisible(),false);
 await screenshot('compact-en-landscape');
 pass('Compact landscape keeps the selected station and controls usable','The ordinary collapsed map at 740×320 retains the exact station, unclipped brand and eight unobstructed 44px category/map/location actions. Category text remains in the accessible name.');
 await page.setViewportSize({width:740,height:220});await frames();
 assert.equal(await marker('fuel:0').isVisible(),false,'An exceptionally short viewport must obstruct the focused station in this reproduction.');
 assert.equal(await page.locator('.route-map__viewport').evaluate(node=>document.activeElement===node),true);
 await screenshot('obstructed-en-landscape');
 await page.setViewportSize({width:390,height:844});await frames();
 await page.waitForFunction(()=>document.activeElement?.getAttribute('data-discovery-id')==='fuel:0',null,{timeout:1000});
 assert.equal(await marker('fuel:0').isVisible(),true);await target('fuel:0');assert.equal(requests(),beforeResize);
 pass('Native focused station survives a temporarily obstructed short viewport','The selected marker becomes genuinely hidden by normal mobile furniture on a very short 740×220 viewport, hands focus to the keyboard map and restores the same marker after 390×844 returns, with no API request.');
 await page.setViewportSize({width:740,height:220});await frames();assert.equal(await marker('fuel:0').isVisible(),false);
 await page.keyboard.press('Tab');const travellerFocus=await focus();assert.notEqual(travellerFocus.className,'route-map__viewport');
 await page.setViewportSize({width:390,height:844});await frames();assert.deepEqual(await focus(),travellerFocus);assert.equal(requests(),beforeResize);
 pass('Traveller focus cancels automatic restoration','A real Tab away from the fallback viewport prevents later resize from stealing focus.');

 for(const language of ['en','fr']){
  if(await page.locator('html').getAttribute('lang')!==language)await page.click('#language-switch');
  for(const kind of ['fuel','charging']){
   await find(kind);const id=`${kind}:0`,beforeSelection=requests();await show(id);await target(id);for(const action of ['[data-map=in]','[data-map=fit]','#map-locate'])await targetControl(action);
   await page.keyboard.press('Space');await frames();
   assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'),'true');
   assert.equal(await card(id).locator('h4').evaluate(node=>document.activeElement===node),true);
   await show(id);await screenshot(`selected-${kind}-${language}-390`);
   for(const [width,height]of [[320,844],[740,320],[1440,900],[390,844]]){
    await page.setViewportSize({width,height});await frames();
    await page.waitForFunction(id=>document.activeElement?.getAttribute('data-discovery-id')===id,id,{timeout:1000});
    await target(id);for(const action of ['[data-map=in]','[data-map=fit]','#map-locate'])await targetControl(action);
    if(width===740){for(const action of ['[data-category=stays]','[data-category=charging]','[data-category=food]','[data-category=fuel]'])await targetControl(action);await screenshot(`compact-${kind}-${language}-landscape`);}
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   }
   assert.equal(requests(),beforeSelection);
   assert.doesNotMatch(await card(id).innerText(),/45\.76|4\.83/);
   await context.setOffline(true);await page.waitForFunction(()=>document.querySelectorAll('[data-discovery-id]').length===0);
   assert.equal(await page.locator('.route-map__viewport').evaluate(node=>document.activeElement===node),true);
   assert.equal(requests(),beforeSelection);await context.setOffline(false);await frames();assert.equal(requests(),beforeSelection);
   pass(`${language} ${kind} map/card keyboard and removal`, 'Explicit source search alone makes API calls. Native Space opens the exact address card, its map action focuses an unobstructed 44px target, and a genuine offline transition retains map keyboard access without restoring stale station evidence.');
  }
 }
 assert.deepEqual(errors,[]);
 const sourceHashes=await hashes();assert.deepEqual(sourceHashes,sourceHashesAtStart);
 await writeFile(path.join(outputDir,'discovery-focus-verification.json'),JSON.stringify({status:'pass',verifiedAt:new Date().toISOString(),scope:'Actual unmodified createApp/index/app with TEST ONLY providers and blocked external imagery',appStateInjection:false,upstreamCalls:0,physicalDeviceTest:false,externalNavigationLaunched:false,checks:observations,counts:{groups:observations.length,api:httpCalls.length,fuel:fuelQueries.length,charging:chargingQueries.length,roads:routeQueries.length,gps:await page.evaluate(()=>window['testGpsCalls'])},sourceHashesAtStart,sourceHashes,sourceUnchanged:true,httpCalls,errors,measuredTargets,screenshots:shots},null,2)+'\n');
 console.log(`${observations.length} discovery-focus browser checks passed.`);
}catch(error){
 await screenshot('failure');
 const layout=await page.locator('.route-map__viewport,.journey-panel,.journey-content,.route-map__controls,.map-category-bar,.map-locate,.map-milo,.route-map__attribution,[data-discovery-id]').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {name:node.className,hidden:node.hidden,id:node.getAttribute('data-discovery-id'),style:[node.style.left,node.style.top],box:{x:r.x,y:r.y,width:r.width,height:r.height}};}));
 const sourceHashes=await hashes();
 await writeFile(path.join(outputDir,'discovery-focus-failure.json'),JSON.stringify({status:'fail',verifiedAt:new Date().toISOString(),scope:'Actual unmodified createApp/index/app with TEST ONLY providers; no injected application state',error:String(error.message),focus:await focus().catch(()=>null),layout,sourceHashesAtStart,sourceHashes,sourceUnchanged:JSON.stringify(sourceHashesAtStart)===JSON.stringify(sourceHashes),errors,measuredTargets,screenshots:shots},null,2)+'\n');
 throw error;
}finally{await context.close();await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
