import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// HTTP boundary probes only: no account, geography, hotel, toll or paid requests.
async function listen(server){await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));return `http://127.0.0.1:${server.address().port}`;}
async function close(server){server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
const post=(base,path,value,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(value)});
function app(compare,options={}){return createApp({env:{},liveServices:{...createLiveTripServices({env:{}}),itineraryComparison:compare},...options});}

test('itinerary HTTP guards reject unsupported and foreign requests before invoking comparison',async()=>{
 let calls=0;const server=app(async()=>{calls++;return {status:'incomplete',recommendedPlanId:null};}),base=await listen(server);
 try{
  assert.equal((await fetch(base+'/api/itinerary-comparison')).status,405);
  assert.equal((await post(base,'/api/itinerary-comparison?override=1',{})).status,400);
  assert.equal((await post(base,'/api/itinerary-comparison',{}, {'content-type':'text/plain'})).status,415);
  assert.equal((await post(base,'/api/itinerary-comparison',{}, {origin:'https://foreign.example'})).status,403);
  assert.equal((await post(base,'/api/itinerary-comparison',{}, {'sec-fetch-site':'cross-site'})).status,403);
  assert.equal(calls,0);
  const response=await post(base,'/api/itinerary-comparison',{});
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.equal((await response.json()).recommendedPlanId,null);assert.equal(calls,1);
 }finally{await close(server);}
});

test('only itinerary comparison accepts a bounded combined body above the original 16 KiB limit',async()=>{
 let calls=0;const server=app(async value=>{calls++;return {length:value.padding.length};}),base=await listen(server);
 try{
  const payload={padding:'x'.repeat(20000)};
  assert.equal((await post(base,'/api/journey-trip',payload)).status,413);
  const response=await post(base,'/api/itinerary-comparison',payload);assert.equal(response.status,200);assert.equal((await response.json()).length,20000);
  assert.equal((await post(base,'/api/itinerary-comparison',{padding:'x'.repeat(65536)})).status,413);assert.equal(calls,1);
 }finally{await close(server);}
});

test('itinerary HTTP retains per-client API limits',async()=>{
 let calls=0;const server=app(async()=>{calls++;return {};},{apiLimit:1}),base=await listen(server);
 try{
  assert.equal((await post(base,'/api/itinerary-comparison',{})).status,200);
  assert.equal((await post(base,'/api/itinerary-comparison',{})).status,429);assert.equal(calls,1);
 }finally{await close(server);}
});

test('closing the itinerary request aborts the comparison signal',async()=>{
 let signal,finish,started;const ready=new Promise(resolve=>{started=resolve;});
 const server=app((_value,options)=>{signal=options.signal;started();return new Promise(resolve=>{finish=()=>resolve({status:'incomplete'});});});
 await listen(server);
 const request=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/itinerary-comparison',method:'POST',headers:{'content-type':'application/json'}});request.on('error',()=>{});request.end('{}');
 try{await ready;const aborted=new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));request.destroy();await aborted;assert.equal(signal.aborted,true);finish();}
 finally{request.destroy();await close(server);}
});


test('basic comparison cash budgets survive the HTTP and private-road boundaries without paid calls',async()=>{
 const clock=Date.parse('2026-10-01T12:00:00Z'),origin={label:'TEST ONLY Paris',coordinates:[2,48]},destination={label:'TEST ONLY Lyon',coordinates:[3,47]},point={label:'TEST ONLY overnight address',coordinates:[2.5,47.5]},request={origin,destination,waypoints:[point]};
 const road={id:'test-road',distanceMeters:100000,durationSeconds:3600,legs:[{distanceMeters:50000,durationSeconds:1800},{distanceMeters:50000,durationSeconds:1800}],geometry:{type:'LineString',coordinates:[origin.coordinates,point.coordinates,destination.coordinates]}};
 let paidCalls=0;const liveServices=createLiveTripServices({env:{},now:()=>clock,tolls:{capabilities:()=>({configured:false}),query:async()=>{paidCalls++;throw new Error('Unexpected paid call');}}});
 const server=createApp({env:{},now:()=>clock,liveServices,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date(clock).toISOString(),...structuredClone(request),routes:[structuredClone(road)]})}}),base=await listen(server);
 try{
  const preview=await(await post(base,'/api/route',request)).json(),stop={id:'night-one',point,kind:'stay',reservation:'planned',checkin:'2026-10-03',checkout:'2026-10-04',phone:null,sourceUrl:null,party:{adults:2,children:0,rooms:1}};
  const context={departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:null,stops:[{stopId:stop.id,breakMinutes:null,nextDepartureLocal:null}]},party:stop.party,stops:[stop]};
  const input={mode:'roads-stays',candidates:[{id:'test-itinerary',journey:{road:{quoteToken:preview.quoteToken,routeId:road.id},context},stays:[{stopId:stop.id,quote:null}],tolls:'unknown'}]};
  const baseline=await(await post(base,'/api/itinerary-comparison',input)).json();assert.equal(baseline.status,'incomplete');assert.equal(Object.hasOwn(baseline,'budget'),false);
  for(const cap of [0,1000000000]){const bounded=structuredClone(input);bounded.candidates[0].journey.context.totalBudgetCents=cap;const response=await post(base,'/api/itinerary-comparison',bounded);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
   const result=await response.json();assert.deepEqual(result.budget,{maxCashCostCents:cap,status:'unverified',scope:'whole-trip-cash'});assert.equal(result.plans[0].knownSubtotalCents,0);assert.equal(result.plans[0].budgetStatus,'unverified');assert.equal(result.plans[0].eligible,false);assert.equal(result.candidateContexts[0].quotedStaysCents,0);assert.equal(result.candidateContexts[0].budgetStatus,'unverified');assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.totalTripCostCents,null);
   const encoded=JSON.stringify(result);assert.ok(!encoded.includes(preview.quoteToken));assert.ok(!encoded.includes('coordinates'));assert.ok(!encoded.includes('geometry'));
  }
  const unlimited=structuredClone(input);unlimited.candidates[0].journey.context.totalBudgetCents=null;assert.deepEqual(await(await post(base,'/api/itinerary-comparison',unlimited)).json(),baseline);
  for(const cap of [-1,1.5,1000000001,'2000',false]){const invalid=structuredClone(input);invalid.candidates[0].journey.context.totalBudgetCents=cap;assert.equal((await post(base,'/api/itinerary-comparison',invalid)).status,400);}assert.equal(paidCalls,0);
 }finally{await close(server);}
});
