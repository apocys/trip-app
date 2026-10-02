/** TEST ONLY served widget acceptance. Real elapsed deadlines; no accounts, upstreams or device claims. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,unlink,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../server/hotels.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const output=path.resolve(process.env.QA_OUTPUT_DIR??'work/hotel-freshness-browser');
await mkdir(output,{recursive:true});
await unlink(path.join(output,'hotel-freshness-browser-verification.json')).catch(error=>{if(error.code!=='ENOENT')throw error;});
const observations=[],errors=[],externalRequests=[],apiRequests=[],providerCalls={search:[],detail:[]};
const pass=(name,evidence)=>observations.push({name,result:'pass',evidence});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const day=offset=>{const value=new Date();value.setUTCDate(value.getUTCDate()+offset);return value.toISOString().slice(0,10);};
const dates={checkin:day(2),checkout:day(3)};
const origin={label:'TEST ONLY — Departure street, Paris',coordinates:[2.35,48.85]};
const destination={label:'TEST ONLY — Arrival street, Lyon',coordinates:[4.83,45.76]};
const point=[3.52,47.31],hotelId='test-only-hotel',offerId='test-only-room';
let searchHold=null,detailHold=null,quoteAgeMs=0;
function hold(){let release;const promise=new Promise(resolve=>{release=resolve;});return {promise,release:()=>release(undefined)};}
function rates(input){
 const query=validateHotelQuery(input);
 return {...query,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,provider:'TEST ONLY normalized supplier',fetchedAt:new Date(Date.now()-quoteAgeMs).toISOString(),fromCache:quoteAgeMs>0,truncated:false,
  recommendation:{hotelId,offerId,totalCents:12000},hotels:[{id:hotelId,name:'TEST ONLY — Roadside stay',address:'TEST ONLY — 12 Example Street, France',coordinates:point,sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,photos:[],offers:[{id:offerId,roomName:'TEST ONLY room',checkin:query.checkin,checkout:query.checkout,nights:query.nights,occupancies:query.occupancies,occupancyConfirmed:true,sandbox:false,refundableTag:'RFN',cancellationPolicies:[],price:{complete:true,status:'complete-provider-quote',currency:'EUR',basis:'whole-stay-all-requested-rooms',totalCents:12000,retailTotalCents:12000,publicPriceCents:12000,providerPublicSubtotalCents:12000,excludedTaxesAndFeesCents:0,taxesAndFees:[]}}]}]};
}
const forbidden=async()=>{throw new Error('Unexpected non-hotel provider call in TEST ONLY acceptance');};
const liveServices=createLiveTripServices({env:{},hotels:{capabilities:()=>(/** @type {any} */({configured:true})),query:async input=>{
 providerCalls.search.push(structuredClone(input));const pending=searchHold;if(pending)await pending.promise;return rates(input);
},detail:async input=>{providerCalls.detail.push(structuredClone(input));const pending=detailHold;if(pending)await pending.promise;
 return {status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_DETAILS_SOURCE,fetchedAt:new Date().toISOString(),hotel:{id:input.hotelId,name:'TEST ONLY — Late contact',address:'TEST ONLY — 12 Example Street, France',coordinates:point,phone:'+33123456789',sourceUrl:HOTEL_DETAILS_SOURCE,photos:[]}};
}},budget:{reserve:forbidden,status:async()=>({enabled:false})},tolls:{capabilities:()=>(/** @type {any} */({configured:false})),query:forbidden},evPrices:{capabilities:()=>(/** @type {any} */({configured:false})),query:forbidden},vehicleCatalog:{query:forbidden}});
const server=createApp({env:{},liveServices,geographyProvider:{geocode:forbidden,route:forbidden},fuelProvider:{query:forbidden},chargingProvider:{query:forbidden},vehicleCatalog:{query:forbidden},placesProvider:async()=>[]});
await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
const fixture=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TEST ONLY — Hotel freshness</title><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/app-shell.css"><link rel="stylesheet" href="/enhancements.css"><link rel="stylesheet" href="/live-planner.css"><style>body{padding:20px;max-width:640px;margin:auto;background:#f4f5f1}h1{font-size:20px}.fixture-label{padding:12px;border:2px solid #805a2c;border-radius:12px;margin-bottom:12px}</style><body><div class="fixture-label"><h1>TEST ONLY — Hotel freshness</h1><p>Served widget · fixture roads and supplier data · no real prices or reservations</p></div><div id="widget"></div><p id="feedback" role="status"></p><script type="module">
import {createLivePlanner} from '/live-planner.mjs';import {liveMessages} from '/live-i18n.mjs';import {stayComparisonMessages} from '/stay-comparison-i18n.mjs';
let planner;/** @type {any} */(window).TEST_ONLY={quotes:[],actions:[],mount(snapshot){planner?.destroy();this.quotes=[];this.actions=[];document.querySelector('#feedback').textContent='';planner=createLivePlanner({container:document.querySelector('#widget'),t:key=>(key==='stayCompareProperty'?stayComparisonMessages.en[key]:undefined)??liveMessages.en[key]??key,getLanguage:()=> 'en',getPreferences:()=>({departureDate:${JSON.stringify(dates.checkin)},party:{adults:2,children:1,rooms:1},preferences:{maxDailyDrivingHours:6}}),getVehicleKind:()=> 'petrol',onFeedback:value=>document.querySelector('#feedback').textContent=value,onHotelQuotes:(data,query)=>this.quotes.push({data,query}),onAddStay:value=>this.actions.push({kind:'add',value}),onCompareStay:value=>this.actions.push({kind:'compare',value}),onNavigateStop:value=>this.actions.push({kind:'directions',value})});planner.setSnapshot(snapshot);},update(snapshot){planner.setSnapshot(snapshot);},destroy(){planner?.destroy();}};/** @type {any} */(window).TEST_ONLY_READY=true;
</script></body></html>`;
let browser,context,page;
function snapshot(lifetimeMs=4000){
 const created=Date.now(),fetchedAt=new Date(created-900000+lifetimeMs).toISOString();
 const route={id:'test-only-road',distanceMeters:460000,durationSeconds:18000,geometry:{type:'LineString',coordinates:[origin.coordinates,point,destination.coordinates]},legs:[{distanceMeters:460000,durationSeconds:18000}]};
 const request={origin,destination,waypoints:[]};
 const result=liveServices.register({status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt,...request,routes:[route]},request);
 return {historical:false,origin,destination,stops:[],selectedRouteId:route.id,result};
}
async function mount(road){
 const count=apiRequests.filter(row=>row.path==='/api/trip-stops').length;
 const response=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/trip-stops');
 await page.evaluate(value=>/** @type {any} */(window).TEST_ONLY.mount(value),road);const incoming=await response;assert.equal(incoming.status(),200);const areas=await incoming.json();
 await page.waitForFunction(()=>/** @type {HTMLSelectElement|null} */(document.querySelector('#live-anchor'))?.disabled===false);
 assert.equal(apiRequests.filter(row=>row.path==='/api/trip-stops').length,count+1);
 assert.equal(areas.anchors.length,1);assert.equal(Date.parse(areas.anchors[0].anchorExpiresAt),Date.parse(road.result.fetchedAt)+900000);
 assert.ok(Date.parse(areas.anchors[0].anchorExpiresAt)<Date.parse(road.result.quoteExpiresAt));
 await page.locator('[data-live-panel="hotels"]').evaluate(element=>{element.open=true;});await page.locator('[data-live-panel="costs"]').evaluate(element=>{element.open=false;});
 await page.fill('#live-age-0','7');await page.fill('#live-nationality','FR');
 return areas.anchors[0];
}
async function search(){
 const pending=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/hotels/search');await page.click('[data-live-run="hotels"]');
 const response=await pending;assert.equal(response.status(),200);const result=await response.json();
 assert.match(result.quoteToken,/^[A-Za-z0-9_-]{32}$/);assert.match(result.detailToken,/^[A-Za-z0-9_-]{32}$/);
 assert.ok(Date.parse(result.detailExpiresAt)<=Date.parse(result.roadExpiresAt));await page.locator('.live-hotel').waitFor();return result;
}
async function expired(road){
 const remaining=Date.parse(road.result.fetchedAt)+900000-Date.now();if(remaining>0)await delay(remaining+40);
 await page.waitForFunction(()=>document.querySelectorAll('.live-hotel').length===0&&/** @type {HTMLSelectElement|null} */(document.querySelector('#live-anchor'))?.disabled===true);
 assert.equal(await page.locator('[data-live-detail],[data-live-itinerary],[data-live-compare-stay],[data-live-add]').count(),0);
 assert.equal(await page.locator('[data-live-run="hotels"]').isDisabled(),true);
 assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.quotes.at(-1)?.data===null),true);
}
async function counts(){return {search:providerCalls.search.length,detail:providerCalls.detail.length,anchors:apiRequests.filter(row=>row.path==='/api/trip-stops').length,hotelApi:apiRequests.filter(row=>row.path==='/api/hotels/search').length,detailApi:apiRequests.filter(row=>row.path==='/api/hotels/detail').length};}
async function submitExpired(){await page.locator('[data-live-form="hotels"]').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await delay(80);}
async function started(kind,count){const deadline=Date.now()+3000;while(providerCalls[kind].length<count){if(Date.now()>deadline)throw new Error(`TEST ONLY ${kind} request did not start`);await delay(10);}}
async function successfulQuotes(){return page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.quotes.filter(row=>row.data!==null).length);}
try{
 browser=await chromium.launch({headless:true});context=await browser.newContext({viewport:{width:390,height:950},reducedMotion:'reduce'});page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{const url=new URL(request.url());if(url.pathname.startsWith('/api/'))apiRequests.push({path:url.pathname,method:request.method()});});
 await context.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin!==base){externalRequests.push({origin:url.origin,path:url.pathname});return route.abort();}if(url.pathname==='/test-only-hotel-freshness')return route.fulfill({status:200,contentType:'text/html',body:fixture});return route.continue();});
 await page.goto(`${base}/test-only-hotel-freshness`);await page.waitForFunction(()=>/** @type {any} */(window).TEST_ONLY_READY===true);

 let road=snapshot(),anchor=await mount(road);const result=await search();
 assert.equal(await successfulQuotes(),1);assert.deepEqual(providerCalls.search.at(-1),{checkin:dates.checkin,checkout:dates.checkout,adults:2,children:[7],rooms:1,guestNationality:'FR',coordinates:destination.coordinates});
 await page.click(`[data-live-compare-stay="${hotelId}"]`);assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.actions.length),1);assert.equal(providerCalls.detail.length,0);
 const detailResponse=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/hotels/detail');await page.click(`[data-live-detail="${hotelId}"]`);assert.equal((await detailResponse).status(),200);await page.locator('a[href="tel:+33123456789"]').waitFor();
 await page.screenshot({path:path.join(output,'test-only-hotel-fresh-en-390.png'),fullPage:true});await expired(road);
 const beforeExpired=await counts();await submitExpired();assert.deepEqual(await counts(),beforeExpired);
 assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.actions.length),1);
 const staleSearch=await context.request.post(`${base}/api/hotels/search`,{data:{anchorToken:anchor.anchorToken,...dates,adults:2,children:[7],rooms:1,guestNationality:'FR'}});assert.equal(staleSearch.status(),400);
 const staleDetail=await context.request.post(`${base}/api/hotels/detail`,{data:{detailToken:result.detailToken,hotelId}});assert.equal(staleDetail.status(),400);
 assert.equal(providerCalls.search.length,1);assert.equal(providerCalls.detail.length,1);await page.screenshot({path:path.join(output,'test-only-hotel-expired-en-390.png'),fullPage:true});
 pass('Cached road source age bounds areas, cards and actions','Actual register issues a new 15-minute ticket for a source with 4 seconds remaining. Actual areas, hotel/detail tickets and visible cards stop at the original source deadline. Expired form submission and exact old API tickets make zero new provider calls. One fresh explicit shortlist action and one contact request worked before expiry.');

 road=snapshot();await mount(road);searchHold=hold();const lateSearch=searchHold;const nextSearch=providerCalls.search.length+1;await page.click('[data-live-run="hotels"]');await started('search',nextSearch);await expired(road);lateSearch.release();searchHold=null;await delay(180);
 assert.equal(await successfulQuotes(),0);assert.equal(await page.locator('.live-hotel').count(),0);assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.actions.length),0);assert.equal(providerCalls.search.length,nextSearch);assert.equal(providerCalls.detail.length,1);
 pass('Held hotel search crosses actual road expiry','One deliberate provider search is held while the real 4-second source lifetime expires. The widget aborts and clears; releasing the supplier reply publishes no quote, card, contact or action.');

 road=snapshot();await mount(road);await search();detailHold=hold();const lateDetail=detailHold;const nextDetail=providerCalls.detail.length+1;await page.click(`[data-live-detail="${hotelId}"]`);await started('detail',nextDetail);await expired(road);lateDetail.release();detailHold=null;await delay(180);
 assert.equal(await page.locator('.live-hotel,a[href="tel:+33123456789"]').count(),0);assert.equal(await successfulQuotes(),1);assert.equal(providerCalls.detail.length,nextDetail);
 pass('Held contact details cross actual road expiry','Fresh supplier rates render first. Exactly one explicit contact request is held past the original road deadline; its late reply cannot add the phone or emit an updated quote.');

 road=snapshot(12000);await mount(road);await search();const beforeOffline=await counts();await context.setOffline(true);await page.waitForFunction(()=>navigator.onLine===false&&document.querySelectorAll('.live-hotel').length===0);assert.equal(await page.locator('[data-live-run="hotels"]').isDisabled(),true);await submitExpired();assert.deepEqual(await counts(),beforeOffline);assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.quotes.at(-1)?.data===null),true);assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.actions.length),0);
 pass('Offline clearing suppresses supplier actions','Browser offline state clears visible hotel results and quote callbacks immediately. A submitted stale hotel form generates no API or provider request.');
 const resumedAreas=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/trip-stops');await context.setOffline(false);assert.equal((await resumedAreas).status(),200);await page.waitForFunction(()=>/** @type {HTMLSelectElement|null} */(document.querySelector('#live-anchor'))?.disabled===false);

 road=snapshot(12000);await mount(road);quoteAgeMs=596500;const oldQuote=await search();quoteAgeMs=0;
 const quoteRemaining=Date.parse(oldQuote.quoteExpiresAt)-Date.now();assert.ok(quoteRemaining>0&&quoteRemaining<=3500);assert.ok(Date.parse(oldQuote.roadExpiresAt)>Date.parse(oldQuote.quoteExpiresAt));await delay(quoteRemaining+40);await page.waitForFunction(()=>document.querySelectorAll('.live-hotel').length===0);assert.equal(await page.locator('#live-anchor').isDisabled(),false);assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.quotes.at(-1)?.data===null),true);
 const beforeCached=providerCalls.detail.length;const oldDetail=await context.request.post(`${base}/api/hotels/detail`,{data:{detailToken:oldQuote.detailToken,hotelId}});assert.equal(oldDetail.status(),400);assert.equal(providerCalls.detail.length,beforeCached);
 pass('Cached supplier quote lifetime is preserved','A normalized supplier response already 596.5 seconds old receives only its remaining 3.5-second quote lifetime. Cards and detail access expire before the current road/area; rereading the cached quote does not renew it.');

 road=snapshot(12000);await mount(road);searchHold=hold();const changedSearch=searchHold;const changeCount=providerCalls.search.length+1;await page.click('[data-live-run="hotels"]');await started('search',changeCount);
 const altered=structuredClone(road);altered.result.source={...altered.result.source,name:'TEST ONLY — Changed source identity'};
 const replacement=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/trip-stops');await page.evaluate(value=>/** @type {any} */(window).TEST_ONLY.update(value),altered);assert.equal((await replacement).status(),200);changedSearch.release();searchHold=null;await delay(180);
 assert.equal(await successfulQuotes(),0);assert.equal(await page.locator('.live-hotel').count(),0);assert.equal(await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY.actions.length),0);assert.equal(providerCalls.search.length,changeCount);
 pass('Same-ticket source identity change suppresses late result','Changing source identity through the public snapshot API invalidates the held hotel request. The late reply cannot render a quote or action despite the unchanged road ticket.');

 assert.deepEqual(errors,[]);assert.deepEqual(externalRequests,[]);assert.equal(providerCalls.search.length,6);assert.equal(providerCalls.detail.length,2);
 const files=['public/live-planner.mjs','server/live-trip.mjs','server/stay-quotes.mjs','public/live-i18n.mjs','public/stay-comparison-i18n.mjs','public/app-shell.css','public/enhancements.css','scripts/hotel-freshness-browser-check.mjs'];
 const sources=Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
 await writeFile(path.join(output,'hotel-freshness-browser-verification.json'),JSON.stringify({status:'pass',testOnly:true,scope:'actual-served-livePlanner-and-createApp-with-normalized-fixture-providers',actualAccountsUsed:false,upstreamRequests:0,physicalDeviceTest:false,clockMode:'real-wall-clock-with-source-fetchedAt-near-15-minute-deadline',verifiedAt:new Date().toISOString(),observations,providerCounts:{search:providerCalls.search.length,detail:providerCalls.detail.length},browserApiRequests:apiRequests,externalRequests,pageErrors:errors,sourceHashes:sources,screenshots:['test-only-hotel-fresh-en-390.png','test-only-hotel-expired-en-390.png']},null,2)+'\n');
 console.log(`TEST ONLY hotel freshness acceptance: ${observations.length} groups passed; ${providerCalls.search.length} supplier searches, ${providerCalls.detail.length} details, zero upstream calls.`);
}finally{
 searchHold?.release();detailHold?.release();if(page&&!page.isClosed())await page.evaluate(()=>/** @type {any} */(window).TEST_ONLY?.destroy()).catch(()=>{});await context?.close();await browser?.close();server.closeAllConnections?.();await new Promise(resolve=>server.close(()=>resolve(undefined)));
}
