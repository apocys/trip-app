import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// TEST ONLY roads/prices, isolated HTTP server, no real or paid provider requests.
const points={origin:{label:'TEST ONLY origin',coordinates:[2,48]},waypoints:[{label:'TEST ONLY break',coordinates:[2.5,47.5]}],destination:{label:'TEST ONLY destination',coordinates:[3,47]}};
const road={id:'test-road',distanceMeters:100000,durationSeconds:3600,geometry:{type:'LineString',coordinates:[points.origin,...points.waypoints,points.destination].map(point=>point.coordinates)},legs:[{distanceMeters:50000,durationSeconds:1800},{distanceMeters:50000,durationSeconds:1800}]};
function inputFor(token) {
 const stop={id:'test-stop',point:structuredClone(points.waypoints[0]),kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
 return {energy:{quoteToken:token,routeIds:['test-road'],vehicle:{kind:'petrol',capacityMilliUnits:40000,initialMilliUnits:10000,reserveMilliUnits:2000,consumptionMilliUnitsPer100Km:8000},stops:[{id:stop.id,point:stop.point,elapsedSeconds:0,costs:[{id:'other',cents:0}],energyRequired:false,energyOffers:[{id:'purchase',purchaseMilliUnits:10000,fromMilliUnits:null,durationSeconds:600,costCents:2000,unknownComponents:[]}]}],terminal:{minimumMilliUnits:10000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}},context:{departureDate:'2026-10-01',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId:stop.id,breakMinutes:15,nextDepartureLocal:null}]},party:{adults:2,children:0,rooms:1},stops:[stop],rules:{maxContinuousDrivingSeconds:1800,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:stop.id,seconds:900}]}};
}
test('joint HTTP enforces timing and driving on server-owned roads without a paid request',async()=>{
 let clock=Date.parse('2026-10-01T12:00:00Z'),paidCalls=0;
 const liveServices=createLiveTripServices({env:{},now:()=>clock,tolls:{capabilities:()=>({configured:false}),query:async()=>{paidCalls++;throw new Error('Unexpected paid call');}}});
 const server=createApp({env:{},now:()=>clock,liveServices,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date(clock).toISOString(),...structuredClone(points),routes:[structuredClone(road)]})}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${server.address().port}`,post=(path,data,headers={})=>fetch(`${base}${path}`,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
 try {
  const preview=await(await post('/api/route',points)).json(),input=inputFor(preview.quoteToken);
  const response=await post('/api/journey-trip',input);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const result=await response.json();assert.equal(result.status,'ready');assert.equal(result.totalTripCostCents,null);assert.equal(result.fullProductReady,false);
  const best=result.plans.find(plan=>plan.planId===result.recommendedPlanId);assert.ok(best);assert.equal(best.elapsedSeconds,5100);assert.equal(best.destinationInstant,'2026-10-01T07:25:00.000Z');assert.equal(best.cashCostCents,2000);
  const encoded=JSON.stringify(result);assert.ok(!encoded.includes(preview.quoteToken));assert.ok(!encoded.includes('coordinates'));assert.ok(!encoded.includes('geometry'));assert.equal(paidCalls,0);
  for(const [cap,status] of [[0,'exceeded'],[1999,'exceeded'],[2000,'unverified']]){
   const bounded=structuredClone(input);bounded.energy.ranking.maxCashCostCents=cap;const response=await post('/api/journey-trip',bounded);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
   const budget=await response.json();assert.deepEqual(budget.budget,{maxCashCostCents:cap,status,scope:'whole-trip-cash'});assert.equal(budget.plans[0].knownSubtotalCents,2000);assert.equal(budget.plans[0].budgetStatus,status);assert.equal(budget.plans[0].eligible,false);assert.equal(budget.recommendedPlanId,null);assert.equal(budget.cheapestPlanId,null);assert.equal(budget.completeComparable,false);assert.equal(budget.destinationInstant,null);assert.equal(paidCalls,0);
  }
  const unlimited=structuredClone(input);unlimited.energy.ranking.maxCashCostCents=null;assert.deepEqual(await(await post('/api/journey-trip',unlimited)).json(),result);
  for(const cap of [-1,1.5,1000000001,'2000',false]){const invalid=structuredClone(input);invalid.energy.ranking.maxCashCostCents=cap;assert.equal((await post('/api/journey-trip',invalid)).status,400);}assert.equal(paidCalls,0);
  const short=structuredClone(input);short.context.schedule.stops[0].breakMinutes=0;short.context.restSeconds[0].seconds=0;
  const rejected=await(await post('/api/journey-trip',short)).json();assert.equal(rejected.status,'no-feasible');assert.equal(rejected.recommendedPlanId,null);
  const missing=structuredClone(input);missing.context.schedule.departureTime=null;
  const incomplete=await(await post('/api/journey-trip',missing)).json();assert.equal(incomplete.status,'incomplete');assert.equal(incomplete.recommendedPlanId,null);
  const mismatch=structuredClone(input);mismatch.context.stops[0].point.label='TEST ONLY another address';assert.equal((await post('/api/journey-trip',mismatch)).status,400);
  assert.equal((await post('/api/journey-trip',input,{origin:'https://foreign.example'})).status,403);
  assert.equal((await fetch(`${base}/api/journey-trip`)).status,405);
  assert.equal((await post('/api/journey-trip?override=true',input)).status,400);
  assert.equal((await post('/api/journey-trip',input,{'content-type':'text/plain'})).status,415);
  clock+=900001;assert.equal((await post('/api/journey-trip',input)).status,400);assert.equal(paidCalls,0);
 } finally {server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
test('joint endpoint keeps the existing body and rate limits',async()=>{
 const server=createApp({env:{},apiLimit:1});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${server.address().port}`;
 try {
  assert.equal((await fetch(`${base}/api/journey-trip`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({value:'x'.repeat(16384)})})).status,413);
  assert.equal((await fetch(`${base}/api/journey-trip`,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,429);
 } finally {server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});

test('arrival windows constrain the actual HTTP joint search, including purchase time and uncredited waiting',async()=>{
 let clock=Date.parse('2026-10-01T12:00:00Z'),paidCalls=0;
 const liveServices=createLiveTripServices({env:{},now:()=>clock,tolls:{capabilities:()=>({configured:false}),query:async()=>{paidCalls++;throw new Error('Unexpected paid call');}}});
 const server=createApp({env:{},now:()=>clock,liveServices,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date(clock).toISOString(),...structuredClone(points),routes:[structuredClone(road)]})}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${server.address().port}`,post=(path,data)=>fetch(`${base}${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 try {
  const preview=await(await post('/api/route',points)).json(),input=inputFor(preview.quoteToken);
  const window=(earliestLocal,latestLocal,allowWait=false)=>({required:true,earliestLocal,latestLocal,allowWait});
  input.context.arrivalWindows={version:1,stops:[{stopId:'test-stop',...window('2026-10-01T08:30','2026-10-01T09:00')}],destination:window('2026-10-01T09:00','2026-10-01T09:20')};
  const tooLate=await post('/api/journey-trip',input);assert.equal(tooLate.status,200);assert.equal(tooLate.headers.get('cache-control'),'no-store');
  const rejected=await tooLate.json();assert.equal(rejected.status,'no-feasible');assert.equal(rejected.recommendedPlanId,null);assert.ok(rejected.constraintRejections.some(row=>row.code==='arrival-after-window'&&row.stopId===null));
  input.context.arrivalWindows.destination.latestLocal='2026-10-01T09:30';
  const ready=await(await post('/api/journey-trip',input)).json();assert.equal(ready.status,'ready');assert.equal(ready.arrivalWindows,'user-entered-only');assert.equal(ready.arrivalWindowVerification,'not-provider-verified');assert.equal(ready.destinationInstant,'2026-10-01T07:25:00.000Z');assert.ok(ready.recommendedPlanId);
  input.context.arrivalWindows.stops[0].earliestLocal='2026-10-01T08:45';
  const early=await(await post('/api/journey-trip',input)).json();assert.equal(early.status,'no-feasible');assert.ok(early.constraintRejections.some(row=>row.code==='arrival-before-window'));
  input.context.arrivalWindows.stops[0].allowWait=true;input.context.arrivalWindows.destination.latestLocal='2026-10-01T10:00';
  const waiting=await(await post('/api/journey-trip',input)).json();assert.equal(waiting.status,'ready');assert.equal(waiting.plans[0].timingRows[0].waitingSeconds,900);assert.equal(waiting.plans[0].timingRows[0].restSeconds,900);assert.equal(waiting.destinationInstant,'2026-10-01T07:40:00.000Z');
  input.context.schedule.stops[0].breakMinutes=0;input.context.restSeconds[0].seconds=0;
  const notRest=await(await post('/api/journey-trip',input)).json();assert.equal(notRest.status,'no-feasible');assert.ok(notRest.constraintRejections.some(row=>row.code==='continuous-driving-limit'));
  input.context.schedule.stops[0].breakMinutes=15;input.context.restSeconds[0].seconds=900;input.context.arrivalWindows.destination.latestLocal=null;
  const unknown=await(await post('/api/journey-trip',input)).json();assert.equal(unknown.status,'incomplete');assert.equal(unknown.recommendedPlanId,null);assert.equal(unknown.constraintsComplete,false);assert.deepEqual(unknown.plans,[]);assert.equal(unknown.destinationInstant,null);assert.equal(unknown.search.labels,0);
  const encoded=JSON.stringify(unknown);assert.ok(!encoded.includes(preview.quoteToken));assert.ok(!encoded.includes('coordinates'));assert.ok(!encoded.includes('geometry'));assert.equal(unknown.totalTripCostCents,null);assert.equal(paidCalls,0);
  const mismatch=structuredClone(input);mismatch.context.arrivalWindows.stops[0].stopId='wrong-stop';assert.equal((await post('/api/journey-trip',mismatch)).status,400);
  clock+=900001;assert.equal((await post('/api/journey-trip',input)).status,400);assert.equal(paidCalls,0);
 } finally {server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
