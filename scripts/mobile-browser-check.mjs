import {showWholeItinerary,showItineraryExport} from './browser-navigation.mjs';
/** Isolated mobile-shell regression checks. GPS and APIs are TEST ONLY fixtures. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
const evidenceFiles=['public/app.js','public/app-shell.css','public/trip-interface.css','public/navigation-journey.css','public/navigation-journey-ui.mjs','public/navigation-progress.mjs','public/route-drafts.mjs','public/sw.js',import.meta.filename.slice(process.cwd().length+1)];
const currentSourceHashes=async()=>Object.fromEntries(await Promise.all(evidenceFiles.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const sourceHashes=await currentSourceHashes();
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const outputDir=process.env.QA_OUTPUT_DIR??'work/qa-mobile';await mkdir(outputDir,{recursive:true});
const observations=[],reverseRequests=[],routeRequests=[];
const pass=(name,evidence)=>observations.push({name,result:'pass',evidence});
const source={name:'TEST ONLY address fixture',url:'https://cartes.gouv.fr/'};
const destination={id:'test-end',label:'TEST ONLY — Place Bellecour, Lyon',coordinates:[4.832,45.757],source};
const server=createApp({geographyProvider:{
 geocode:async()=>({status:'ready',candidates:[destination],source,fetchedAt:new Date().toISOString()}),
 reverse:async coordinates=>{reverseRequests.push(coordinates);return {status:'ready',candidates:[{id:'test-gps-address',label:'TEST ONLY — My GPS street, Paris',coordinates:[2.354,48.858],source}],source,fetchedAt:new Date().toISOString()};},
 route:async input=>{routeRequests.push(input);return {status:'ready',routes:[{id:'test-mobile-road',distanceMeters:465000,durationSeconds:19000,geometry:{type:'LineString',coordinates:[input.origin.coordinates,input.destination.coordinates]}}],source,fetchedAt:new Date().toISOString()};}
},fuelProvider:{query:async()=>({status:'no-data',stations:[]})},chargingProvider:{query:async()=>({status:'no-data',stations:[]})}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const url=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await context.addInitScript(()=>{
 const state={gpsCalls:0,permissionCalls:0,copied:[],pending:[],systemAlerts:[]};
 /** @type {any} */(window).__mobileQA=state;
 Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success,error,options){state.gpsCalls++;state.pending.push(success);}}});
 Object.defineProperty(navigator,'share',{configurable:true,value:undefined});
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{state.copied.push(value);}}});
 class TestNotification {static permission='default';static async requestPermission(){state.permissionCalls++;TestNotification.permission='granted';return 'granted';}}
 Object.defineProperty(window,'Notification',{configurable:true,value:TestNotification});
 Object.defineProperty(navigator.serviceWorker,'getRegistration',{configurable:true,value:async()=>({showNotification:async(title,options)=>{state.systemAlerts.push({title,options});}})});
});
const page=await context.newPage(),pageErrors=[];page.on('pageerror',error=>pageErrors.push(error.message));
async function pinsClearOfPanels() {
 await page.waitForTimeout(350);
 const positions=await page.evaluate(()=>{
  const rect=selector=>document.querySelector(selector).getBoundingClientRect();
  const panel=rect('.journey-panel'),sheet=rect('#trip-sheet'),attribution=rect('.route-map__attribution');
  const category=document.querySelector('.map-category-bar');
  const categoryRect=getComputedStyle(category).display==='none'?null:category.getBoundingClientRect();
  return [...document.querySelectorAll('.route-map__pin')].map(pin=>{const point=pin.getBoundingClientRect();return {x:point.x,y:point.y,width:point.width,height:point.height,panelBottom:panel.bottom,sheetTop:sheet.top,attribution:{x:attribution.x,y:attribution.y,width:attribution.width,height:attribution.height},category:categoryRect?{x:categoryRect.x,y:categoryRect.y,width:categoryRect.width,height:categoryRect.height}:null};});
 });
 assert.equal(positions.length,2);
 const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 for(const pin of positions){assert.ok(pin.y>=pin.panelBottom,`pin under search panel: ${JSON.stringify(pin)}`);assert.ok(pin.y+pin.height<=pin.sheetTop,`pin under trip sheet: ${JSON.stringify(pin)}`);assert.ok(!overlap(pin,pin.attribution),`pin behind attribution: ${JSON.stringify(pin)}`);if(pin.category)assert.ok(!overlap(pin,pin.category),'pin behind categories');}
}
async function compare(){const response=page.waitForResponse(response=>response.url().endsWith('/api/route'));await page.click('.plan-submit');await response;await page.locator('[data-road-id]').waitFor();}
try {
 await page.goto(url);await page.locator('.contact-card').first().waitFor({state:'attached'});
 assert.deepEqual(await page.evaluate(()=>({gps:/** @type {any} */(window).__mobileQA.gpsCalls,permission:/** @type {any} */(window).__mobileQA.permissionCalls})),{gps:0,permission:0});
 assert.equal(reverseRequests.length,0);
 pass('No implicit device permissions','Opening the mobile shell makes no GPS request, reverse lookup or notification permission prompt.');
 await page.click('#use-location');
 assert.equal(await page.locator('#use-location').getAttribute('aria-busy'),'true');
 await page.evaluate(()=>{/** @type {any} */(window).__mobileQA.pending.shift()({coords:{longitude:2.3522,latitude:48.8566,accuracy:12},timestamp:Date.now()});});
 await page.waitForFunction(()=>(/** @type {HTMLInputElement} */(document.querySelector('#location-origin'))).value.includes('My GPS street'));
 assert.deepEqual(reverseRequests[0],[2.3522,48.8566]);
 assert.equal(await page.locator('#use-location').isDisabled(),false);
 assert.doesNotMatch(await page.locator('#location-origin').inputValue(),/48\.8566|2\.3522/);
 assert.equal(await page.locator('.route-map__gps').count(),1);
 await page.fill('#location-destination','Place Bellecour, Lyon');await page.click('[data-lookup-point="destination"]');await page.locator('#destination-matches .location-match').click();
 await compare();assert.deepEqual(routeRequests[0].origin.coordinates,[2.3522,48.8566]);
 pass('Explicit GPS and address label','Tapping My location uses a mocked device fix, labels it with a reverse address and shows a GPS dot. Routing retains the exact fix rather than the geocoder entrance.');
 await page.click('#navigate-route');await showWholeItinerary(page);await page.locator('#navigation-dialog[open]').waitFor();
 const google=new URL(await page.locator('#navigation-links a').first().getAttribute('href'));
 assert.equal(google.hostname,'www.google.com');assert.equal(google.searchParams.get('origin'),'48.8566,2.3522');assert.equal(google.searchParams.get('destination'),'45.757,4.832');
 assert.equal(await page.locator('#navigation-links a[href^="https://maps.apple.com/"]').count(),1);
 assert.equal(await page.locator('#navigation-links a[href^="https://waze.com/ul"]').count(),1);
 assert.match(await page.locator('#navigation-dialog').innerText(),/recalculate.*Waze starts/i);
 await page.click('#navigation-close');await showItineraryExport(page);await page.click('#share-route');
 await page.waitForFunction(()=>/** @type {any} */(window).__mobileQA.copied.length===1);
 assert.equal(await page.evaluate(()=>/** @type {any} */(window).__mobileQA.copied[0]),google.href);
 pass('Navigation providers and clipboard fallback','Confirmed points appear in Google, Apple and Waze handoffs; recalculation and Waze current-location behavior are disclosed. Share falls back to copying the generated Google link.');
 await pinsClearOfPanels();
 for(let iteration=0;iteration<2;iteration++){await page.click('#sheet-toggle');await page.waitForTimeout(350);await page.click('#sheet-toggle');await pinsClearOfPanels();}
 await page.screenshot({path:path.join(outputDir,'mobile-route-pins.png')});
 pass('Pins stay outside mobile overlays','Both A/B pin bounds remain outside the search panel, trip sheet and attribution after repeated collapse/expand transitions; route-ready categories stay hidden.');
 const plannedOrigin=await page.locator('#location-origin').inputValue(),plannedRequests=routeRequests.length;
 await page.click('#map-locate');await page.evaluate(()=>{/** @type {any} */(window).__mobileQA.pending.shift()({coords:{longitude:2.4,latitude:48.9,accuracy:12},timestamp:Date.now()});});
 await page.waitForFunction(()=>document.querySelector('#map-locate').getAttribute('aria-busy')==='false');
 assert.equal(await page.locator('#location-origin').inputValue(),plannedOrigin);assert.equal(routeRequests.length,plannedRequests);assert.equal(await page.locator('[data-road-id]').count(),1);
 await page.click('#navigate-route');await showWholeItinerary(page);assert.equal(new URL(await page.locator('#navigation-links a').first().getAttribute('href')).searchParams.get('origin'),'48.8566,2.3522');await page.click('#navigation-close');
 await page.click('[data-map="fit"]');await pinsClearOfPanels();
 pass('Map GPS preserves the plan','Centering a second mocked device fix leaves the planned start, provider route and exported origin unchanged; Fit returns both route pins to the visible map.');
 assert.equal(await page.evaluate(()=>/** @type {any} */(window).__mobileQA.systemAlerts.length),0);
 assert.equal(await page.locator('#notification-count').innerText(),'1');
 await page.click('#notifications-toggle');await page.locator('#notifications-panel:not([hidden])').waitFor();
 assert.equal(await page.locator('.notification-item').count(),1);assert.match(await page.locator('#notification-items').innerText(),/Route ready/);
 assert.equal(await page.locator('#notification-count').isHidden(),true);
 await page.click('#enable-notifications');await page.waitForFunction(()=>/** @type {any} */(window).__mobileQA.permissionCalls===1);
 await page.click('#clear-notifications');assert.equal(await page.locator('.notification-item').count(),0);
 await page.keyboard.press('Escape');assert.equal(await page.locator('#notifications-panel').isHidden(),true);
 assert.equal(await page.locator('#notifications-toggle').evaluate(button=>document.activeElement===button),true);
 await compare();await page.waitForFunction(()=>/** @type {any} */(window).__mobileQA.systemAlerts.length===1);
 assert.equal(await page.evaluate(()=>/** @type {any} */(window).__mobileQA.systemAlerts[0].title),'Route ready');
 pass('Granted device alerts','Route completion calls a stubbed service-worker notification only after explicit permission; no real operating-system notification is sent.');
 pass('Local alert tray and explicit permission','Route completion creates a local alert; opening marks it read. Device permission runs only after Device alerts, clearing removes entries, Escape restores focus.');
 assert.ok(await page.locator('.route-map__route').count()>0);
 await page.locator('#trip-preferences').evaluate(element=>element.open=true);await page.click('button[data-planning-mode="sample"]');await page.locator('.plan-card').first().waitFor();
 assert.equal(await page.locator('.route-map__pin').count(),0);assert.equal(await page.locator('.route-map__route').count(),0);assert.doesNotMatch(await page.locator('.route-map__viewport').getAttribute('aria-label'),/My GPS street|Place Bellecour/);
 await page.locator('#trip-preferences').evaluate(element=>element.open=false);await page.screenshot({path:path.join(outputDir,'mobile-sample.png')});
 pass('Sample map separation','Sample planning suppresses precise route geometry, pins and address accessibility labels; a sample itinerary cannot reuse the previous precise map.');
 await page.locator('#trip-preferences').evaluate(element=>element.open=true);await page.click('button[data-planning-mode="precise"]');await page.locator('#trip-preferences').evaluate(element=>element.open=false);
 await page.waitForFunction(()=>document.querySelectorAll('.route-map__pin').length===2);assert.ok(await page.locator('.route-map__route').count()>0);assert.equal(await page.locator('[data-road-id]').count(),1);
 await page.click('#use-location');await page.fill('#location-origin','Typed address supersedes pending GPS');
 await page.evaluate(()=>{/** @type {any} */(window).__mobileQA.pending.shift()({coords:{longitude:2.4,latitude:48.9,accuracy:10},timestamp:Date.now()});});
 await page.waitForTimeout(100);
 assert.equal(await page.locator('#location-origin').inputValue(),'Typed address supersedes pending GPS');assert.equal(reverseRequests.length,2);
 assert.equal(await page.locator('#use-location').isDisabled(),false);
 pass('Late GPS cancellation','Editing an address cancels the pending GPS selection; a late device callback cannot replace the typed address or call reverse geocoding.');
 await page.click('[data-lookup-point="origin"]');await page.locator('#origin-matches .location-match').waitFor();await page.click('#use-location');
 await page.locator('#origin-matches .location-match').click();
 const selectedAddress=await page.locator('#location-origin').inputValue();
 await page.evaluate(()=>{/** @type {any} */(window).__mobileQA.pending.shift()({coords:{longitude:2.5,latitude:49,accuracy:10},timestamp:Date.now()});});
 await page.waitForTimeout(100);assert.equal(await page.locator('#location-origin').inputValue(),selectedAddress);assert.equal(reverseRequests.length,2);
 pass('Candidate selection cancels GPS','Selecting a confirmed address while GPS is pending supersedes the location request, including its late callback.');
 await page.click('.bottom-nav [data-view="breaks"]');await page.click('[data-category="charging"]');assert.equal(await page.locator('body').getAttribute('data-view'),'breaks');assert.equal(await page.locator('.charging-section').isVisible(),true);
 await page.click('[data-category="stays"]');assert.equal(await page.locator('body').getAttribute('data-view'),'planner');
 await page.click('#sheet-toggle');assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'),'false');await page.click('#sheet-toggle');assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'),'true');
 for(const width of [320,390,530]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);const nav=await page.locator('.bottom-nav').boundingBox();assert.ok(nav.y+nav.height<=845);}
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(outputDir,'mobile-shell.png')});
 pass('Mobile taps and compact panels','Charging and stay category taps open their content, the sheet collapses/expands, and bottom navigation remains inside 320–530 pixel viewports.');
 assert.deepEqual(pageErrors,[]);pass('Runtime JavaScript','No uncaught browser exceptions.');
 assert.deepEqual(await currentSourceHashes(),sourceHashes,'Acceptance source changed during the browser run');await writeFile(path.join(outputDir,'mobile-browser-report.json'),JSON.stringify({sourceHashes,checkedAt:new Date().toISOString(),browser:'Chromium touch emulation',integration:'Deterministic API and device fixtures; no physical device or native bridge claim',observations},null,2));
 console.log(`${observations.length} mobile browser checks passed. Report: ${outputDir}`);
} catch(error){console.error(JSON.stringify({url:page.url(),pageErrors,observations,routeRequests,reverseRequests},null,2));await page.screenshot({path:path.join(outputDir,'mobile-failure.png')});throw error;}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
