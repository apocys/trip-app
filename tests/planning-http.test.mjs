import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {TICKET_LIMITS} from '../server/ticket-capacity.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';

// All locations and upstream results are synthetic; these tests own real local HTTP sockets.
const START=Date.parse('2026-10-05T08:00:00Z');
const iso=value=>new Date(value).toISOString();
const point=(name,coordinates)=>({label:'TEST ONLY '+name,coordinates});
const origin=point('Paris start',[2.35,48.85]),destination=point('Lyon finish',[4.83,45.76]);
const rootRequest={origin,destination,waypoints:[]};
const selected=point('Selected cafe',[4.1,46.5]);
const arbitrary=point('Unobserved cafe',[4.2,46.5]);
const principal='203.0.113.10';
function preview(request,id='test-road'){
 const points=[request.origin,...(request.waypoints??[]),request.destination],legs=points.slice(1).map(()=>({distanceMeters:100000,durationSeconds:3600}));
 return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(START),...structuredClone(request),routes:[{id,distanceMeters:legs.length*100000,durationSeconds:legs.length*3600,legs,geometry:{type:'LineString',coordinates:points.map(row=>row.coordinates)}}]};
}
function binding(){return {settings:{departureDate:'2026-10-06',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'},preferences:{foodPreferences:[],maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,totalBudgetCents:null}},schedule:{version:1,timeZone:'Europe/Paris',departureTime:'10:00',stops:[]},energyDraft:{joint:false,stops:[]},mealsPolicy:[],guestNationality:'FR',childAges:[],nightDepartures:[],options:{stays:false,meals:true,energy:false}};}
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}
async function fixture(t,{httpDeadlineMs=200,planningDeadlineMs=1000,route,geocode,mealRoad=false}={}){
 const calls={route:0,geocode:0,hotels:0},pending=[];
 const mealQueries=[];
 const live=createLiveTripServices({env:{},now:()=>START,...(mealRoad?{restaurants:{capabilities:()=>({minimumIntervalMs:2000}),query:async input=>{mealQueries.push(structuredClone(input));return {status:'budget-exhausted',candidates:[],fetchedAt:null};}}}:{}),hotels:{capabilities:()=>({configured:true}),query:async input=>{calls.hotels++;return {status:'ready',environment:'production',sandbox:false,fetchedAt:iso(START),hotels:[{id:'selected-hotel',name:selected.label,coordinates:structuredClone(selected.coordinates),offers:[]}]};}}});
 const server=createApp({env:{TRIP_TRUST_PROXY:'true'},now:()=>START,apiLimit:1000,httpDeadlineMs,planningDeadlineMs,liveServices:live,geographyProvider:{geocode:async(input,options)=>{calls.geocode++;return geocode?geocode(input,options):{status:'ready',candidates:[structuredClone(selected)]};},route:async(input,options)=>{calls.route++;return route?route(input,options):preview(input,'child-road');}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{for(const release of pending)release();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const base=`http://127.0.0.1:${server.address().port}`;
 function request(path,{input,token,ip=principal,headers={}}={}){return fetch(base+path,{method:input===undefined?'GET':'POST',headers:{'x-miloroute-client-ip':ip,...(input===undefined?{}:{'content-type':'application/json'}),...(token?{'X-Miloroute-Planning-Operation':token}:{}),...headers},...(input===undefined?{}:{body:JSON.stringify(input)})});}
 const rootPreview=preview(rootRequest);
 if(mealRoad){
  const road=rootPreview.routes[0],coordinates=road.geometry.coordinates,distance=Math.round(angle(vector(coordinates[0]),vector(coordinates[1]))*R);
  road.distanceMeters=distance;road.durationSeconds=14400;road.legs=[{distanceMeters:distance,durationSeconds:14400}];road.guidance={status:'ready',steps:[{legIndex:0,stepIndex:0,distanceMeters:distance,durationSeconds:14400,geometry:{type:'LineString',coordinates},maneuver:{type:'depart'}},{legIndex:0,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[coordinates[1],coordinates[1]]},maneuver:{type:'arrive'}}]};
 }
 const root=live.register(rootPreview,rootRequest);
 const beginInput={root:{quoteToken:root.quoteToken,routeId:root.routes[0].id},binding:binding()};
 async function begin(input=beginInput){const response=await request('/api/planning-operations',{input});assert.equal(response.status,200);const data=await response.json();assert.match(data.token,/^[A-Za-z0-9_-]{32}$/);assert.equal(response.headers.get('X-Miloroute-Planning-Operation'),data.token);return data;}
 return {live,server,calls,pending,base,request,root,beginInput,begin,mealQueries};
}
async function failure(response,status,code){assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'no-store');const data=await response.json();assert.equal(data.error.code,code);return data;}

test('HTTP planning begin binds a real private root and returns an opaque finite operation', {timeout:3000},async t=>{
 const f=await fixture(t),issued=await f.begin();assert.ok(issued.remainingMs>0&&issued.remainingMs<=1000);assert.ok(Date.parse(issued.expiresAt)>START);assert.ok(issued.limits.routing>0);assert.deepEqual(f.calls,{route:0,geocode:0,hotels:0});
});

test('HTTP body trickle expires before JSON completion and cannot dispatch later', {timeout:3000},async t=>{
 const f=await fixture(t,{httpDeadlineMs:45}),payload=JSON.stringify(rootRequest);let req;
 const response=new Promise((resolve,reject)=>{
  req=http.request(f.base+'/api/route',{method:'POST',headers:{'content-type':'application/json','content-length':Buffer.byteLength(payload)}},res=>{let text='';res.setEncoding('utf8');res.on('data',chunk=>text+=chunk);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(text)}));});req.on('error',reject);req.write(payload.slice(0,12));
 });
 t.after(()=>req.destroy());const result=await response;assert.equal(result.status,504);assert.equal(result.body.error.code,'PLANNING_DEADLINE');assert.equal(f.calls.route,0);req.end(payload.slice(12));await new Promise(resolve=>setTimeout(resolve,20));assert.equal(f.calls.route,0);
});

test('HTTP hung route returns deadline before fixture release and never publishes a late ticket', {timeout:3000},async t=>{
 const started=deferred(),held=deferred();let released=false;
 const f=await fixture(t,{httpDeadlineMs:60,route:async input=>{started.resolve();await held.promise;released=true;return preview(input);}});f.pending.push(()=>held.resolve());
 // A full registry is a public, observable proof that a late supplier reply did not publish.
 const first=f.root;for(let i=1;i<TICKET_LIMITS.routes.maxEntries-1;i++)f.live.register(preview(rootRequest,'saved-'+i),rootRequest);
 const response=f.request('/api/route',{input:rootRequest});await started.promise;await failure(await response,504,'PLANNING_DEADLINE');assert.equal(released,false);held.resolve();await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(f.calls.route,1);assert.doesNotThrow(()=>f.live.register(preview(rootRequest,'last-open-slot'),rootRequest));assert.throws(()=>f.live.register(preview(rootRequest,'overflow'),rootRequest),{code:'PLANNER_CAPACITY'});
 assert.equal(f.live.stops({quoteToken:first.quoteToken,routeId:first.routes[0].id,maxDailyDrivingHours:6,departureDate:'2026-10-06'}).status,'ready');
});

test('HTTP multiphase search keeps its original monotonic deadline rather than resetting per request', {timeout:3000},async t=>{
 const started=deferred(),held=deferred();let n=0;
 const f=await fixture(t,{httpDeadlineMs:450,planningDeadlineMs:240,route:async input=>{n++;if(n===1)await new Promise(resolve=>setTimeout(resolve,110));else{started.resolve();await held.promise;}return preview(input,'child-'+n);}});f.pending.push(()=>held.resolve());const issued=await f.begin();
 const first=await f.request('/api/route',{input:rootRequest,token:issued.token});assert.equal(first.status,200);await first.json();
 const repeated=await f.begin();assert.equal(repeated.token,issued.token);assert.equal(repeated.expiresAt,issued.expiresAt);assert.ok(repeated.remainingMs<issued.remainingMs-75);
 const second=f.request('/api/route',{input:rootRequest,token:issued.token});await started.promise;const at=performance.now();await failure(await second,504,'PLANNING_DEADLINE');assert.ok(performance.now()-at<190,'second phase receives only the original remaining budget');held.resolve();
});

test('HTTP unknown random and wrong-principal operation authority rejects before upstream dispatch', {timeout:3000},async t=>{
 const f=await fixture(t),issued=await f.begin();
 for(const options of [{token:'unknown'},{token:'z'.repeat(32)},{token:issued.token,ip:'203.0.113.11'}])await failure(await f.request('/api/route',{input:rootRequest,...options}),410,'PLANNING_OPERATION');
 assert.deepEqual(f.calls,{route:0,geocode:0,hotels:0});
});

function anchorQuery(f,root=f.root){const anchor=f.live.stops({quoteToken:root.quoteToken,routeId:root.routes[0].id,maxDailyDrivingHours:6,departureDate:'2026-10-06'}).anchors[0];assert.ok(anchor);return {anchorToken:anchor.anchorToken,checkin:'2026-10-06',checkout:'2026-10-07',adults:2,children:[],rooms:1,guestNationality:'FR',radiusKm:10};}

test('HTTP source-selected inserted point shares original family but arbitrary client point cannot route', {timeout:3000},async t=>{
 const f=await fixture(t),issued=await f.begin(),query=anchorQuery(f),found=await f.request('/api/hotels/search',{input:query,token:issued.token});assert.equal(found.status,200);const hotel=await found.json();assert.deepEqual(hotel.hotels[0].coordinates,selected.coordinates);assert.equal(f.calls.hotels,1);
 const branch={...structuredClone(rootRequest),waypoints:[structuredClone(selected)]},routed=await f.request('/api/route',{input:branch,token:issued.token});assert.equal(routed.status,200);const child=await routed.json();assert.match(child.quoteToken,/^[A-Za-z0-9_-]{32}$/);assert.equal(f.calls.route,1);
 await failure(await f.request('/api/route',{input:{...branch,waypoints:[arbitrary]},token:issued.token}),410,'PLANNING_OPERATION');assert.equal(f.calls.route,1);
 const childQuery=anchorQuery(f,child);assert.equal((await f.request('/api/hotels/search',{input:childQuery,token:issued.token})).status,200);assert.equal(f.calls.hotels,2);
});

test('HTTP foreign road family and changed declared party reject before hotel upstream work', {timeout:3000},async t=>{
 const f=await fixture(t),issued=await f.begin(),foreign=f.live.register(preview({...rootRequest,destination:point('Other city',[5,45])},'foreign-road'),{...rootRequest,destination:point('Other city',[5,45])});
 await failure(await f.request('/api/hotels/search',{input:anchorQuery(f,foreign),token:issued.token}),410,'PLANNING_OPERATION');
 const original=anchorQuery(f);for(const patch of [{adults:3},{rooms:2},{children:[7]},{guestNationality:'BE'}])await failure(await f.request('/api/hotels/search',{input:{...original,...patch},token:issued.token}),400,'PLANNING_OPERATION');
 assert.equal(f.calls.hotels,0);assert.equal(f.calls.route,0);
});

test('HTTP compared journey binds the original departure date party and schedule', {timeout:3000},async t=>{
 const f=await fixture(t),issued=await f.begin(),b=f.beginInput.binding;
 const context={departureDate:b.settings.departureDate,schedule:b.schedule,party:b.settings.party,stops:[]};
 const candidate={id:'candidate-1',journey:{road:{quoteToken:f.root.quoteToken,routeId:f.root.routes[0].id},context},stays:[],tolls:'unknown'},input={mode:'roads-stays',candidates:[candidate]};
 for(const patch of [{departureDate:'2026-10-07'},{party:{adults:3,children:0,rooms:1}},{schedule:{...b.schedule,departureTime:'11:00'}}]){
  const altered=structuredClone(input);Object.assign(altered.candidates[0].journey.context,patch);await failure(await f.request('/api/itinerary-comparison',{input:altered,token:issued.token}),400,'PLANNING_OPERATION');
 }
 const valid=await f.request('/api/itinerary-comparison',{input,token:issued.token});assert.equal(valid.status,200);assert.equal((await valid.json()).status,'incomplete');assert.deepEqual(f.calls,{route:0,geocode:0,hotels:0});
});

test('HTTP operation issuance refuses unknown roots route aliases and unbound registry roads', {timeout:3000},async t=>{
 const f=await fixture(t),unbound=f.live.register(preview(rootRequest,'unbound-road'));
 for(const root of [{quoteToken:'x'.repeat(32),routeId:'test-road'},{quoteToken:f.root.quoteToken,routeId:'forged-route'},{quoteToken:unbound.quoteToken,routeId:'unbound-road'}]){
  const response=await f.request('/api/planning-operations',{input:{...f.beginInput,root}});assert.ok([400,410].includes(response.status));const data=await response.json();assert.ok(['INVALID_PROVIDER_REQUEST','PLANNING_OPERATION'].includes(data.error.code));
 }
 assert.deepEqual(f.calls,{route:0,geocode:0,hotels:0});
});

test('HTTP binding accepts reordered equivalent objects and still rejects changed values', {timeout:3000},async t=>{
 const f=await fixture(t),issued=await f.begin(),b=f.beginInput.binding;
 const context={departureDate:b.settings.departureDate,schedule:b.schedule,party:{rooms:1,children:0,adults:2},stops:[]};
 const input={mode:'roads-stays',candidates:[{id:'candidate-1',journey:{road:{quoteToken:f.root.quoteToken,routeId:f.root.routes[0].id},context},stays:[],tolls:'unknown'}]};
 const reordered=await f.request('/api/itinerary-comparison',{input,token:issued.token});assert.equal(reordered.status,200);assert.equal((await reordered.json()).status,'incomplete');
 for(const party of [{rooms:1,children:0,adults:3},{rooms:'1',children:0,adults:2},{rooms:1,children:0,adults:2,extra:true}]){
  const changed=structuredClone(input);changed.candidates[0].journey.context.party=party;
  await failure(await f.request('/api/itinerary-comparison',{input:changed,token:issued.token}),400,'PLANNING_OPERATION');
 }
 assert.deepEqual(f.calls,{route:0,geocode:0,hotels:0});
});

test('HTTP binding preserves ordered child ages and rejects changed array order before supplier work', {timeout:3000},async t=>{
 const f=await fixture(t),beginInput=structuredClone(f.beginInput);beginInput.binding.settings.party.children=2;beginInput.binding.childAges=[7,9];
 const issued=await f.begin(beginInput),input={...anchorQuery(f),children:[9,7]};
 await failure(await f.request('/api/hotels/search',{input,token:issued.token}),400,'PLANNING_OPERATION');assert.equal(f.calls.hotels,0);
 input.children=[7,9];assert.equal((await f.request('/api/hotels/search',{input,token:issued.token})).status,200);assert.equal(f.calls.hotels,1);
});

test('HTTP actual default meal policy reaches source discovery despite canonical binding key order', {timeout:3000},async t=>{
 const f=await fixture(t,{mealRoad:true}),beginInput=structuredClone(f.beginInput),preferences=defaultMealPreferences();beginInput.binding.mealsPolicy=preferences;
 const issued=await f.begin(beginInput),context={departureDate:beginInput.binding.settings.departureDate,schedule:beginInput.binding.schedule,stops:[],mealPreferences:preferences};
 const input={quoteToken:f.root.quoteToken,routeId:f.root.routes[0].id,context,windowId:'2026-10-06:lunch',radiusMeters:1000};
 const changed=structuredClone(input);changed.context.mealPreferences.lunch.start='12:30';
 await failure(await f.request('/api/meal-corridor/search',{input:changed,token:issued.token}),400,'PLANNING_OPERATION');assert.equal(f.mealQueries.length,0);
 const accepted=await f.request('/api/meal-corridor/search',{input,token:issued.token});assert.equal(accepted.status,200);const result=await accepted.json();
 assert.equal(result.status,'budget-exhausted');assert.equal(result.counts.queried,1);assert.equal(f.mealQueries.length,1);assert.ok(f.mealQueries[0].coordinates.every(Number.isFinite));assert.equal(f.mealQueries[0].radiusMeters,1000);assert.deepEqual(result.context.mealPreferences,preferences);
});

async function fuelSizingFixture(t) {
 const f=await fixture(t),request={...structuredClone(rootRequest),waypoints:[structuredClone(selected)]};
 const root=f.live.register(preview(request,'fuel-sizing-road'),request);
 const station={id:'source-fuel-station',address:'TEST ONLY station avenue',city:'TEST ONLY town',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:iso(START),fetchedAt:iso(START),freshness:'reported-within-24h',stockStatus:'unknown',priceMilliEurosPerLitre:1701,coordinates:{lon:selected.coordinates[0],lat:selected.coordinates[1]}};
 const ticket=f.live.registerFuel({status:'ready',searchMode:'coordinates',coordinates:origin.coordinates,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',fetchedAt:iso(START),stations:[station]},{coordinates:origin.coordinates});
 const issued=await f.begin({...f.beginInput,root:{quoteToken:root.quoteToken,routeId:root.routes[0].id}});
 const input={fuelPrices:[{stopId:'fuel-stop',offerId:'reported-fill',fuelToken:ticket.fuelToken,stationId:station.id,fuel:'E10',compatible:true,extraCostCents:0}],quoteToken:root.quoteToken,routeIds:[root.routes[0].id],vehicle:{kind:'petrol',capacityMilliUnits:100000,initialMilliUnits:40000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:6000},stops:[{id:'fuel-stop',point:structuredClone(selected),elapsedSeconds:0,costs:[],energyRequired:true,energyOffers:[{id:'reported-fill',purchaseMilliUnits:1,fromMilliUnits:null,durationSeconds:300,costCents:null,unknownComponents:[]}]}],terminal:{minimumMilliUnits:40000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}};
 let sizingCalls=0;const size=f.live.fuelPurchasePlan;f.live.fuelPurchasePlan=raw=>{sizingCalls++;return size(raw);};
 return {...f,issued,input,sizingCalls:()=>sizingCalls};
}

test('HTTP direct fuel sizing binds its single road and reaches genuine private source assessment', {timeout:3000},async t=>{
 const f=await fuelSizingFixture(t),response=await f.request('/api/fuel-purchase-plan',{input:f.input,token:f.issued.token});
 assert.equal(response.status,200);const result=await response.json();assert.equal(result.status,'ready');assert.equal(result.quoteToken,f.input.quoteToken);assert.equal(result.routeId,f.input.routeIds[0]);assert.equal(result.purchases[0].purchaseMilliUnits,12000);assert.equal(result.totalPumpCostCents,2041);assert.equal(result.quoteExpiresAt,iso(START+600000));assert.equal(result.payableQuote,false);assert.equal(result.fullProductReady,false);assert.equal(f.sizingCalls(),1);assert.deepEqual(f.calls,{route:0,geocode:0,hotels:0});
});

test('HTTP direct fuel sizing rejects foreign multi-route missing and wrapped authority before assessment', {timeout:3000},async t=>{
 const f=await fuelSizingFixture(t),foreign=f.live.register(preview(rootRequest,'foreign-sizing-road'),rootRequest);
 for(const [edit,status,code]of [
  [input=>{input.quoteToken=foreign.quoteToken;input.routeIds=[foreign.routes[0].id];},410,'PLANNING_OPERATION'],
  [input=>input.routeIds.push('another-road'),400,'PLANNING_OPERATION'],
  [input=>delete input.routeIds,400,'PLANNING_OPERATION'],
  [input=>input.routeIds=[],400,'PLANNING_OPERATION'],
  [input=>delete input.quoteToken,410,'PLANNING_OPERATION'],
  [input=>input.routeIds=['unregistered-road'],410,'PLANNING_OPERATION']
 ]){const input=structuredClone(f.input);edit(input);await failure(await f.request('/api/fuel-purchase-plan',{input,token:f.issued.token}),status,code);}
 await failure(await f.request('/api/fuel-purchase-plan',{input:{energy:f.input},token:f.issued.token}),400,'PLANNING_OPERATION');assert.equal(f.sizingCalls(),0);
});

test('HTTP bound fuel sizing retains downstream schema station and immutable source checks', {timeout:3000},async t=>{
 const f=await fuelSizingFixture(t);
 const extra=structuredClone(f.input);extra.fuelPrices[0].priceMilliEurosPerLitre=1;
 await failure(await f.request('/api/fuel-purchase-plan',{input:extra,token:f.issued.token}),400,'INVALID_PROVIDER_REQUEST');
 const unavailable=structuredClone(f.input);unavailable.fuelPrices[0].fuelToken='x'.repeat(32);
 const response=await f.request('/api/fuel-purchase-plan',{input:unavailable,token:f.issued.token});assert.equal(response.status,200);const result=await response.json();assert.equal(result.status,'unavailable');assert.equal(result.reason,'fuel-evidence-unavailable');assert.equal(result.purchases,undefined);assert.equal(f.sizingCalls(),2);assert.deepEqual(f.calls,{route:0,geocode:0,hotels:0});
});
