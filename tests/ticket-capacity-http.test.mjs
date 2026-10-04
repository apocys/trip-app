import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';

// TEST ONLY immutable source-shaped fixtures. Every HTTP request stays on loopback.
const START=Date.parse('2026-10-04T08:00:00Z'),iso=time=>new Date(time).toISOString();
const VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71';
const request={origin:{label:'TEST ONLY Paris origin',coordinates:[2.29424,48.858264]},destination:{label:'TEST ONLY Paris destination',coordinates:[2.321554,48.867063]},waypoints:[]};
const profile={kind:'petrol',consumptionPer100:6.5,priceMilliEurosPerUnit:1900};
const search={coordinates:request.origin.coordinates,radiusKm:10};
const paths={route:'/api/route',charging:'/api/charging?lon=2.29424&lat=48.858264&radiusKm=10',fuel:'/api/fuel?lon=2.29424&lat=48.858264&radiusKm=10&fuel=E10'};
const bounds={route:100,charging:200,fuel:100};
const ttl={route:900000,charging:600000,fuel:600000};
function preview(input,time){const legs=Array.from({length:input.waypoints.length+1},()=>({distanceMeters:5000,durationSeconds:700}));return {status:'ready',...structuredClone(input),fetchedAt:iso(time),source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',routes:[{id:'test-road',distanceMeters:legs.length*5000,durationSeconds:legs.length*700,legs,geometry:{type:'LineString',coordinates:[input.origin,...input.waypoints,input.destination].map(point=>point.coordinates)}}]};}
function fuel(time){return {status:'ready',searchMode:'coordinates',coordinates:search.coordinates,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',fetchedAt:iso(time),stations:[{id:'test-fuel',address:'12 avenue de Paris',city:'Paris',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:iso(time),fetchedAt:iso(time),freshness:'reported-within-24h',stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:2.30,lat:48.87}}]};}
const charging=time=>({status:'ready',fetchedAt:iso(time),stations:[{id:'test-station',name:'TEST ONLY station',coordinates:[2.30,48.87]}]});
async function fixture(t,{apiLimit=1000}={}){
 let clock=START,hold=null;const calls={route:0,charging:0,fuel:0,tariff:0},pending=[];
 const now=()=>clock,dispatch=async kind=>{calls[kind]++;if(hold===kind)await new Promise(resolve=>pending.push(resolve));};
 const live=createLiveTripServices({env:{},now,tolls:{query:async()=>({status:'disabled'}),capabilities:()=>({})},vehicleCatalog:{query:async()=>({status:'ready',vehicles:[{id:VEHICLE,label:'TEST ONLY EV'}]})},evPrices:{capabilities:()=>({cacheApproved:false}),query:async()=>{calls.tariff++;return {status:'ready'};}}});
 const server=createApp({env:{},now,apiLimit,liveServices:live,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async input=>{await dispatch('route');return preview(input,clock);}},chargingProvider:{query:async()=>{await dispatch('charging');return charging(clock);}},fuelProvider:{query:async()=>{await dispatch('fuel');return fuel(clock);}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const base=`http://127.0.0.1:${server.address().port}`,post=(path,input)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
 const query=kind=>kind==='route'?post(paths.route,request):fetch(base+paths[kind]);
 const issue=kind=>kind==='route'?live.register(preview(request,clock),request):kind==='charging'?live.registerCharging(charging(clock)):live.registerFuel(fuel(clock),search);
 const fill=(kind,count=bounds[kind])=>{const first=issue(kind);for(let i=1;i<count;i++)issue(kind);return first;};
 const road=()=>live.register(preview(request,clock),request);
 async function verifyOld(kind,first,roadToken){
  const response=kind==='route'?await post('/api/trip-estimates',{quoteToken:first.quoteToken,profile}):kind==='charging'?await post('/api/ev/session-estimates',{stationToken:first.stationToken,stationId:'test-station',vehicleId:VEHICLE,socStart:20,socEnd:80,startTimeMinutes:720}):await post('/api/fuel-detours',{quoteToken:roadToken,routeId:'test-road',fuelToken:first.fuelToken,stationIds:['test-fuel'],insertionAfterStop:0,kind:'petrol',litres:40,baselinePriceMilliEurosPerLitre:1900,consumptionPer100:6.5,valueOfTimeCentsPerHour:1000,maxExtraMinutes:30,serviceMinutes:5});
  return {response,body:await response.json()};
 }
 return {live,calls,pending,base,post,query,issue,fill,road,agedRoad:()=>live.register(preview(request,clock-840000),request),verifyOld,advance:ms=>{clock+=ms;},hold:kind=>{hold=kind;}};
}
async function capacity(response){assert.equal(response.status,429);assert.equal(response.headers.get('cache-control'),'no-store');const body=await response.json();assert.equal(body.error.code,'PLANNER_CAPACITY');assert.doesNotMatch(body.error.message,/expir|rate.limit|too many requests/i);return body;}
for(const kind of Object.keys(bounds)){
 test(`HTTP ${kind}: full valid registry rejects before supplier dispatch and preserves old authority`,async t=>{
  const f=await fixture(t),roadToken=kind==='fuel'?f.road().quoteToken:null,first=f.fill(kind),deadline=first.quoteExpiresAt??first.fuelExpiresAt;
  await capacity(await f.query(kind));assert.equal(f.calls[kind],0,'full registry cannot spend another provider request');
  const old=await f.verifyOld(kind,first,roadToken);assert.equal(old.response.status,200);assert.equal(old.body.status,'ready');if(kind==='fuel')assert.equal(old.body.results[0].status,'ready');assert.equal(first.quoteExpiresAt??first.fuelExpiresAt,deadline);
 });
 test(`HTTP ${kind}: declared expiration frees capacity and permits exactly one fresh supplier request`,async t=>{
  const f=await fixture(t),roadToken=kind==='fuel'?f.road().quoteToken:null,first=f.fill(kind);f.advance(ttl[kind]);const response=await f.query(kind);assert.equal(response.status,200);const result=await response.json();assert.equal(result.status,'ready');assert.match(result.quoteToken??result.stationToken??result.fuelToken,/^[A-Za-z0-9_-]{32}$/);assert.equal(f.calls[kind],1);
  const old=await f.verifyOld(kind,first,roadToken);assert.equal(old.response.status,400);assert.equal(old.body.error.code,'INVALID_PROVIDER_REQUEST');assert.notEqual(old.body.error.code,'PLANNER_CAPACITY');
 });
 test(`HTTP ${kind}: concurrent supplier replies publish only remaining capacity and preserve earlier tickets`,async t=>{
  const f=await fixture(t),roadToken=kind==='fuel'?f.road().quoteToken:null,first=f.fill(kind,bounds[kind]-1);f.hold(kind);const a=f.query(kind),b=f.query(kind);
  const deadline=Date.now()+1000;while(f.pending.length<2&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,5));assert.equal(f.pending.length,2);f.pending[0]();const admitted=await a;assert.equal(admitted.status,200);const value=await admitted.json();assert.match(value.quoteToken??value.stationToken??value.fuelToken,/^[A-Za-z0-9_-]{32}$/);f.pending[1]();await capacity(await b);assert.equal(f.calls[kind],2);
  f.hold(null);await capacity(await f.query(kind));assert.equal(f.calls[kind],2,'post-await overflow cannot allow later supplier work');
  const old=await f.verifyOld(kind,first,roadToken);assert.equal(old.response.status,200);assert.equal(old.body.status,'ready');
 });
}
test('HTTP malformed requests retain validation errors before capacity admission and never dispatch suppliers',async t=>{
 const f=await fixture(t);for(const kind of Object.keys(bounds))f.fill(kind);
 for(const [path,input]of [['/api/route',{...request,coordinates:[2,48]}]]){const response=await f.post(path,input);assert.equal(response.status,400);assert.notEqual((await response.json()).error.code,'PLANNER_CAPACITY');}
 for(const path of ['/api/charging?lon=999&lat=48','/api/charging?lon=2&lon=3&lat=48','/api/fuel?lon=999&lat=48','/api/fuel?lon=2&lat=48&fuel=unknown']){const response=await fetch(f.base+path);assert.equal(response.status,400);assert.equal((await response.json()).error.code,'INVALID_QUERY');}
 assert.deepEqual(f.calls,{route:0,charging:0,fuel:0,tariff:0});
});
test('HTTP capacity refusal is distinct from per-client rate limiting and does not label valid roads expired',async t=>{
 const f=await fixture(t,{apiLimit:1});f.fill('route');await capacity(await f.query('route'));assert.equal(f.calls.route,0);const response=await f.query('route');assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'60');assert.equal((await response.json()).error.code,'RATE_LIMITED');assert.equal(f.calls.route,0);
});

for(const kind of ['fuel','charging']){
 for(const scenario of ['invalid','forged','expired','valid'])test(`HTTP full ${kind} corridor: ${scenario} source keeps validation before admission`,async t=>{
  const f=await fixture(t),source=scenario==='expired'?f.agedRoad():f.road();f.fill(kind);if(scenario==='expired')f.advance(60000);
  const input=scenario==='invalid'?{}:{quoteToken:scenario==='forged'?'X'.repeat(32):source.quoteToken,routeId:'test-road',...(kind==='fuel'?{fuel:'E10'}:{})},response=await f.post(`/api/${kind}-corridor`,input);
  if(scenario==='valid')await capacity(response);else{assert.equal(response.status,400);assert.equal((await response.json()).error.code,'INVALID_PROVIDER_REQUEST');}
  assert.equal(f.calls[kind],0);
 });
 test(`Full ${kind} corridor preserves the existing preaborted cancellation response without suppliers`,async t=>{
  const f=await fixture(t),source=f.road();f.fill(kind);const controller=new AbortController();controller.abort();const query=async()=>{f.calls[kind]++;throw new Error('preaborted request cannot dispatch');},input={quoteToken:source.quoteToken,routeId:'test-road',...(kind==='fuel'?{fuel:'E10'}:{})},result=await f.live[kind+'Corridor'](input,{signal:controller.signal,...(kind==='fuel'?{queryFuel:query}:{queryCharging:query})});
  assert.equal(result.status,'cancelled');assert.equal(result.queryCount,0);assert.deepEqual(result.stations,[]);assert.equal(f.calls[kind],0);
 });
}
