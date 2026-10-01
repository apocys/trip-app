import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {ROUTE_SOURCE,createGeographyProvider} from '../server/geography.mjs';

const START=Date.parse('2026-10-01T12:00:00Z');
const origin={label:'Tour Eiffel',coordinates:[2.29424,48.858264]},destination={label:'Place Concorde',coordinates:[2.321554,48.867063]};
const original={origin,destination,waypoints:[{label:'Arc de Triomphe',coordinates:[2.295057,48.87379]}]};
const search={coordinates:origin.coordinates,radiusKm:10};
const road=(request=original,{id='route-baseline',distance=5000,duration=700}={})=>({id,distanceMeters:distance,durationSeconds:duration,geometry:{type:'LineString',coordinates:[request.origin,...(request.waypoints??[]),request.destination].map(point=>point.coordinates)},legs:Array.from({length:(request.waypoints??[]).length+1},(_,index)=>({distanceMeters:Math.floor(distance/((request.waypoints??[]).length+1))+(index<distance%((request.waypoints??[]).length+1)?1:0),durationSeconds:Math.floor(duration/((request.waypoints??[]).length+1))+(index<duration%((request.waypoints??[]).length+1)?1:0)})),tolls:{status:'unknown',costCents:null}});
const preview=(request=original,clock=START,routes=[road(request)])=>({status:'ready',...structuredClone(request),routes,source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()});
const station=(id='fr-fuel-one',clock=START)=>({id,address:'12 avenue de Paris',city:'Paris',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:new Date(clock).toISOString(),fetchedAt:new Date(clock).toISOString(),freshness:'reported-within-24h',stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:id==='fr-fuel-two'?2.31:2.30,lat:48.87}});
const feed=(clock=START)=>({status:'ready',searchMode:'coordinates',coordinates:search.coordinates,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',fetchedAt:new Date(clock).toISOString(),stations:[station('fr-fuel-one',clock),station('fr-fuel-two',clock)]});
function setup(request=original) {
  let clock=START;const api=createLiveTripServices({env:{},now:()=>clock});
  const source=preview(request),fuel=feed();const registered=api.register(source,request),prices=api.registerFuel(fuel,search);
  const input={quoteToken:registered.quoteToken,routeId:source.routes[0].id,fuelToken:prices.fuelToken,stationIds:['fr-fuel-one'],insertionAfterStop:0,kind:'petrol',litres:40,baselinePriceMilliEurosPerLitre:1900,consumptionPer100:6.5,valueOfTimeCentsPerHour:1000,maxExtraMinutes:30,serviceMinutes:5};
  return {api,input,source,fuel,setClock:value=>{clock=value;}};
}
test('fuel tickets are issued only for precise current government-source prices and eligible source stations',()=>{
  const {api}=setup();
  for(const patch of [{status:'stale-cache'},{status:'unavailable'},{searchMode:'city'},{reportedPricesOnly:false},{sourceUrl:'https://foreign.example'},{fetchedAt:new Date(START+1).toISOString()},{fetchedAt:new Date(START-600001).toISOString()},{fuel:'GPLc'},{coordinates:[0,0]}])assert.equal(api.registerFuel({...feed(),...patch},search).fuelToken,undefined);
  assert.equal(api.registerFuel(feed(),'paris').fuelToken,undefined);
  for(const patch of [{priceMilliEurosPerLitre:null},{priceMilliEurosPerLitre:1700.1},{coordinates:null},{address:''},{address:'2.3,48.87'},{city:''},{sourceUrl:'https://foreign.example'},{stockStatus:'reported-shortage'},{observedAt:new Date(START+1).toISOString()},{observedAt:new Date(START-86400001).toISOString()}])assert.equal(api.registerFuel({...feed(),stations:[{...station(),...patch}]},search).fuelToken,undefined);
  const result=api.registerFuel({...feed(),fromCache:true,stations:[station(),{...station('fr-fuel-two'),freshness:'older-than-24h'}]},search);
  assert.match(result.fuelToken,/^[\w-]{32}$/);assert.deepEqual(result.eligibleStationIds,['fr-fuel-one']);assert.equal(result.fuelExpiresAt,new Date(START+600000).toISOString());
});
test('detours bind immutable server-owned ordered points and pump prices and select the fastest valid candidate',async()=>{
  const {api,input,source,fuel}=setup();source.origin.coordinates[0]=0;source.routes[0].distanceMeters=1;fuel.stations[0].priceMilliEurosPerLitre=1;fuel.stations[0].coordinates.lon=0;
  const calls=[];const result=await api.fuelDetours({...input,insertionAfterStop:1},{route:async request=>{calls.push(request);return preview(request,START,[road(request,{id:'route-long',distance:6500,duration:1000}),road(request,{id:'route-fast',distance:6000,duration:800})]);}});
  assert.deepEqual(calls[0].origin,origin);assert.deepEqual(calls[0].destination,destination);assert.deepEqual(calls[0].waypoints[0],original.waypoints[0]);assert.deepEqual(calls[0].waypoints[1],{label:'12 avenue de Paris, Paris',coordinates:[2.3,48.87]});
  assert.equal(result.results[0].route.id,'route-fast');assert.equal(result.results[0].purchaseSavingsCents,800);assert.equal(result.results[0].extraDistanceMeters,1000);assert.equal(result.results[0].extraDrivingSeconds,100);assert.equal(result.results[0].extraSeconds,400);assert.equal(result.results[0].totalTripCostCents,null);assert.equal(result.results[0].stationAccess,'unverified');assert.equal(result.results[0].reachability,'unverified');assert.equal(result.totalTripCostCents,null);assert.equal(result.comparison.scope,'selected-stations-fuel-and-time-only');
});
test('tampering, grade mismatch, station duplicates and unsupported units cannot probe routing',async()=>{
  const {api,input}=setup();let calls=0;const options={route:async()=>{calls++;return {};}};
  for(const patch of [{stationIds:['unseen']},{stationIds:['fr-fuel-one','fr-fuel-one']},{stationIds:['a','b','c','d']},{fuelToken:'x'.repeat(32)},{quoteToken:'x'.repeat(32)},{routeId:'unseen'},{coordinates:[0,0]},{priceMilliEurosPerLitre:1},{kind:'ev'},{kind:'diesel'},{insertionAfterStop:2},{insertionAfterStop:-1},{litres:0},{litres:150.001},{litres:1.0001},{baselinePriceMilliEurosPerLitre:10000},{consumptionPer100:0},{consumptionPer100:50.001},{serviceMinutes:61},{valueOfTimeCentsPerHour:100001},{maxExtraMinutes:181}])await assert.rejects(()=>api.fuelDetours({...input,...patch},options));
  const missing={...input};delete missing.serviceMinutes;await assert.rejects(()=>api.fuelDetours(missing,options));assert.equal(calls,0);
});
test('expired tickets, stale baseline sources and legacy unbound previews fail before routing',async()=>{
  const {api,input,setClock}=setup();let calls=0;const options={route:async()=>{calls++;return {};}};setClock(START+600000);await assert.rejects(()=>api.fuelDetours(input,options));
  for(const patch of [{dataMode:'sample'},{status:'stale-cache'},{source:{url:'https://foreign.example'}},{fetchedAt:new Date(START-900001).toISOString()}]){
    const current=setup();const registered=current.api.register({...preview(),...patch},original);await assert.rejects(()=>current.api.fuelDetours({...current.input,quoteToken:registered.quoteToken??'x'.repeat(32)},options));
  }
  const current=setup(),unbound=current.api.register(preview());await assert.rejects(()=>current.api.fuelDetours({...current.input,quoteToken:unbound.quoteToken},options));assert.equal(calls,0);
});
test('all original stops survive insertion while eight existing stops and existing station points reject',async()=>{
  const stops=Array.from({length:7},(_,index)=>({label:`Original stop ${index}`,coordinates:[2.295+index*0.003,48.867]}));
  const {api,input}=setup({...original,waypoints:stops});let called;await api.fuelDetours({...input,insertionAfterStop:4},{route:async request=>{called=request;return preview(request,START,[road(request,{id:'route-station',distance:6000,duration:800})]);}});assert.deepEqual(called.waypoints.slice(0,4),stops.slice(0,4));assert.deepEqual(called.waypoints.slice(5),stops.slice(4));assert.equal(called.waypoints.length,8);
  let calls=0;const options={route:async()=>{calls++;return {};}};
  const full=setup({...original,waypoints:[...stops,{label:'Eighth stop',coordinates:[2.32,48.866]}]});await assert.rejects(()=>full.api.fuelDetours(full.input,options));
  const existing=setup({...original,waypoints:[{label:'Already selected',coordinates:[2.3,48.87]}]});await assert.rejects(()=>existing.api.fuelDetours(existing.input,options));assert.equal(calls,0);
});
test('provider failures, reordered labels, wrong legs and geometries return unknown without fabricated metrics or retries',async()=>{
  const transforms=[()=>{throw new Error('source unavailable');},request=>({...preview(request),status:'busy'}),request=>({...preview(request),waypoints:[...request.waypoints].reverse()}),request=>({...preview(request),source:{url:'https://foreign.example'}}),request=>({...preview(request),dataMode:'sample'}),request=>({...preview(request),routes:[{...road(request),legs:[]}]}),request=>({...preview(request),routes:[{...road(request),geometry:{type:'LineString',coordinates:[[0,0],[1,1]]}}]}),request=>({...preview(request),routes:[{...road(request),durationSeconds:701.1}]})];
  for(const transform of transforms){const {api,input}=setup();let calls=0;const result=await api.fuelDetours(input,{route:async request=>{calls++;return transform(request);}});assert.equal(calls,1);assert.equal(result.results[0].status,'unknown');assert.equal(result.results[0].extraDistanceMeters,undefined);assert.equal(result.comparison.recommendedStationId,null);assert.equal(result.totalTripCostCents,null);}
});
test('price freshness is revalidated after routing and cancellation stops subsequent station calls',async()=>{
  const current=setup();const expiring={...feed(),stations:[{...station(),observedAt:new Date(START-86400000+1).toISOString()}]};const prices=current.api.registerFuel(expiring,search);let calls=0;
  const result=await current.api.fuelDetours({...current.input,fuelToken:prices.fuelToken},{route:async request=>{calls++;current.setClock(START+2);return preview(request,START+2);}});assert.equal(result.results[0].status,'unknown');assert.equal(result.results[0].reason,'expired');assert.equal(calls,1);
  const cancelled=setup(),controller=new AbortController();calls=0;const stopped=await cancelled.api.fuelDetours({...cancelled.input,stationIds:['fr-fuel-one','fr-fuel-two']},{signal:controller.signal,route:async request=>{calls++;controller.abort();return preview(request);}});assert.equal(calls,1);assert.equal(stopped.status,'cancelled');assert.ok(stopped.results.every(row=>row.status==='unknown'&&row.reason==='cancelled'));
});
test('a later station request cannot leave an expired earlier price in the final recommendation',async()=>{
  const {api,input,setClock}=setup();const expiring=feed();expiring.stations=expiring.stations.map(row=>({...row,observedAt:new Date(START-86400000+1000).toISOString()}));const prices=api.registerFuel(expiring,search);let calls=0;
  const result=await api.fuelDetours({...input,fuelToken:prices.fuelToken,stationIds:['fr-fuel-one','fr-fuel-two']},{route:async request=>{calls++;if(calls===2)setClock(START+1001);return preview(request,calls===1?START:START+1001,[road(request,{id:`route-station-${calls}`,distance:6000,duration:800})]);}});
  assert.equal(calls,2);assert.ok(result.results.every(row=>row.status==='unknown'&&row.reason==='expired'));assert.equal(result.results[0].benefitCents,undefined);assert.equal(result.comparison.recommendedStationId,null);assert.deepEqual(result.comparison.rankedStationIds,[]);
});
test('up to three explicit comparisons stay sequential and successful rows coexist with unknown results',async()=>{
  const {api,input}=setup();let active=0,maxActive=0,calls=0;const result=await api.fuelDetours({...input,stationIds:['fr-fuel-one','fr-fuel-two']},{route:async request=>{active++;maxActive=Math.max(maxActive,active);calls++;await Promise.resolve();active--;return calls===1?preview(request,START,[road(request,{id:'route-station',distance:6000,duration:800})]):{status:'unavailable'};}});assert.equal(calls,2);assert.equal(maxActive,1);assert.deepEqual(result.results.map(row=>row.status),['ready','unknown']);assert.equal(result.comparison.rankedStationIds.length,1);
});
test('the actual geography adapter output can issue road tokens and route a source-bound station insertion',async()=>{
  let clock=START,calls=0;
  const geography=createGeographyProvider({env:{},now:()=>clock,lanes:{route:{active:false,lastStart:-Infinity},geocode:{active:false,lastStart:-Infinity}},fetchImpl:async value=>{
    calls++;const url=new URL(value),coordinateString=url.pathname.split('/').at(-1);const coordinates=coordinateString.split(';').map(pair=>pair.split(',').map(Number));const request={origin:{...origin,coordinates:coordinates[0]},destination:{...destination,coordinates:coordinates.at(-1)},waypoints:coordinates.slice(1,-1).map((point,index)=>({label:`Waypoint ${index}`,coordinates:point}))};const normalized=road(request,{distance:calls===1?5000:6000,duration:calls===1?700:800});
    return new Response(JSON.stringify({code:'Ok',routes:[{distance:normalized.distanceMeters,duration:normalized.durationSeconds,geometry:normalized.geometry,legs:normalized.legs.map(leg=>({distance:leg.distanceMeters,duration:leg.durationSeconds,steps:[]}))}],waypoints:coordinates.map(point=>({location:point,distance:0}))}),{headers:{'content-type':'application/json'}});
  }});
  const api=createLiveTripServices({env:{},now:()=>clock});const result=api.register(await geography.route(original),original),prices=api.registerFuel(feed(),search);clock+=1001;
  const compared=await api.fuelDetours({...setup().input,quoteToken:result.quoteToken,routeId:result.routes[0].id,fuelToken:prices.fuelToken},{route:value=>geography.route(value)});assert.equal(compared.results[0].status,'ready');assert.equal(compared.results[0].extraDistanceMeters,1000);assert.equal(calls,2);
});
test('HTTP comparisons enforce same-origin JSON, query restrictions and source-bound tickets without implicit provider probes',async()=>{
  let routeCalls=0,fuelCalls=0;const api=createLiveTripServices({env:{},now:()=>START});const server=createApp({env:{},now:()=>START,liveServices:api,fuelProvider:{query:async()=>{fuelCalls++;return feed();}},geographyProvider:{geocode:async()=>({status:'disabled'}),route:async request=>{routeCalls++;return preview(request,START,[road(request,{id:routeCalls===1?'route-baseline':'route-station',distance:routeCalls===1?5000:6000,duration:routeCalls===1?700:800})]);}}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${server.address().port}`;const post=(url,input,headers={})=>fetch(`${base}${url}`,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(input)});
  try{
    const registered=await(await post('/api/route',original)).json(),prices=await(await fetch(`${base}/api/fuel?lon=2.29424&lat=48.858264&radiusKm=10`)).json();const input={...setup().input,quoteToken:registered.quoteToken,fuelToken:prices.fuelToken};assert.equal(routeCalls,1);assert.equal(fuelCalls,1);
    assert.equal((await fetch(`${base}/api/fuel-detours`)).status,405);assert.equal((await post('/api/fuel-detours',input,{'content-type':'text/plain'})).status,415);assert.equal((await post('/api/fuel-detours?x=1',input)).status,400);assert.equal((await post('/api/fuel-detours',input,{origin:'https://foreign.example'})).status,403);assert.equal((await post('/api/fuel-detours',{...input,coordinates:[0,0]})).status,400);assert.equal(routeCalls,1);
    const response=await post('/api/fuel-detours',input);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal((await response.json()).results[0].status,'ready');assert.equal(routeCalls,2);assert.equal(fuelCalls,1);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
test('HTTP disconnect prevents remaining explicit station requests after an in-flight route finishes',async()=>{
  const current=setup();let resolveRoute,startedResolve;const started=new Promise(resolve=>{startedResolve=resolve;});let calls=0;
  const server=createApp({env:{},now:()=>START,liveServices:current.api,geographyProvider:{geocode:async()=>({status:'disabled'}),route:request=>{calls++;startedResolve();return new Promise(resolve=>{resolveRoute=()=>resolve(preview(request));});}}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const input={...current.input,stationIds:['fr-fuel-one','fr-fuel-two']};const request=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/fuel-detours',method:'POST',headers:{'content-type':'application/json'}});request.on('error',()=>{});request.end(JSON.stringify(input));
  try{await started;request.destroy();await new Promise(resolve=>setTimeout(resolve,20));resolveRoute();await new Promise(resolve=>setTimeout(resolve,20));assert.equal(calls,1);}finally{request.destroy();server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
