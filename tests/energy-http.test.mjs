import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// Entire road/price evidence below is TEST ONLY; no provider request is made.
const request={origin:{label:'Test origin',coordinates:[2,48]},waypoints:[{label:'Test fuel stop',coordinates:[2.5,47.5]}],destination:{label:'Test destination',coordinates:[3,47]}};
const road={id:'fixture-road',distanceMeters:100000,durationSeconds:3600,geometry:{type:'LineString',coordinates:[[2,48],[2.5,47.5],[3,47]]},legs:[{distanceMeters:50000,durationSeconds:1800},{distanceMeters:50000,durationSeconds:1800}]};
const energyInput=quoteToken=>({quoteToken,routeIds:['fixture-road'],vehicle:{kind:'petrol',capacityMilliUnits:40000,initialMilliUnits:10000,reserveMilliUnits:2000,consumptionMilliUnitsPer100Km:8000},stops:[{id:'test-stop',point:request.waypoints[0],elapsedSeconds:300,costs:[{id:'other-stop',cents:0}],energyRequired:false,energyOffers:[{id:'test-purchase',purchaseMilliUnits:10000,fromMilliUnits:null,durationSeconds:600,costCents:2000,unknownComponents:[]}]}],terminal:{minimumMilliUnits:10000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}});

test('energy HTTP binds fresh server-owned ordered roads, keeps scope explicit and calls no paid provider',async()=>{
 let clock=Date.parse('2026-10-01T12:00:00Z'),paidCalls=0;
 const tolls={capabilities:()=>({configured:false}),query:async()=>{paidCalls++;throw new Error('Unexpected paid request');}};
 const liveServices=createLiveTripServices({env:{},now:()=>clock,tolls});
 const server=createApp({env:{},now:()=>clock,liveServices,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date(clock).toISOString(),...structuredClone(request),routes:[structuredClone(road)]})}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${server.address().port}`;
 const post=(path,input,headers={})=>fetch(`${base}${path}`,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(input)});
 try {
  const preview=await(await post('/api/route',request)).json(),input=energyInput(preview.quoteToken);
  const response=await post('/api/energy-trip',input);assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const result=await response.json();assert.equal(result.status,'ready');assert.equal(result.fullProductReady,false);assert.equal(result.totalTripCostCents,null);assert.equal(result.energyDataMode,'user-assumptions');
  assert.deepEqual(result.excludedCostComponents,['tolls','parking','meals']);
  const best=result.plans.find(plan=>plan.planId===result.recommendedPlanId);assert.ok(best);assert.equal(best.energyAndDeclaredStopCostCents,2000);assert.equal(best.totalTripCostCents,null);assert.equal(best.terminalMilliUnits,12000);assert.equal(best.elapsedSeconds,4500);assert.equal(best.actions[0].stopLabel,'Test fuel stop');
  const serialized=JSON.stringify(result);assert.ok(!serialized.includes(preview.quoteToken));assert.ok(!serialized.includes('coordinates'));assert.ok(!serialized.includes('geometry'));assert.equal(paidCalls,0);
  for(const [cap,status] of [[0,'exceeded'],[1999,'exceeded'],[2000,'unverified'],[1000000000,'unverified']]){
   const bounded=structuredClone(input);bounded.ranking.maxCashCostCents=cap;const response=await post('/api/energy-trip',bounded);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
   const budget=await response.json();assert.deepEqual(budget.budget,{maxCashCostCents:cap,status,scope:'whole-trip-cash'});assert.equal(budget.plans[0].knownSubtotalCents,2000);assert.equal(budget.plans[0].budgetStatus,status);assert.equal(budget.plans[0].eligible,false);assert.equal(budget.recommendedPlanId,null);assert.equal(budget.cheapestPlanId,null);assert.equal(budget.completeComparable,false);assert.equal(budget.totalTripCostCents,null);assert.equal(paidCalls,0);
  }
  const unlimited=structuredClone(input);unlimited.ranking.maxCashCostCents=null;assert.deepEqual(await(await post('/api/energy-trip',unlimited)).json(),result);
  for(const cap of [-1,1.5,1000000001,'2000',false]){const invalid=structuredClone(input);invalid.ranking.maxCashCostCents=cap;assert.equal((await post('/api/energy-trip',invalid)).status,400);}assert.equal(paidCalls,0);
  assert.equal((await post('/api/energy-trip',input,{origin:'https://foreign.example'})).status,403);
  assert.equal((await fetch(`${base}/api/energy-trip`)).status,405);
  assert.equal((await post('/api/energy-trip?road=other',input)).status,400);
  assert.equal((await post('/api/energy-trip',input,{'content-type':'text/plain'})).status,415);
  assert.equal((await post('/api/energy-trip',{...input,geometry:road.geometry})).status,400);
  const changed=structuredClone(input);changed.stops[0].point.coordinates[0]+=0.01;assert.equal((await post('/api/energy-trip',changed)).status,400);
  const unknown=structuredClone(input);unknown.stops[0].energyOffers[0].costCents=null;
  const unknownResult=await(await post('/api/energy-trip',unknown)).json();assert.equal(unknownResult.recommendedPlanId,null);assert.equal(unknownResult.plans[0].energyAndDeclaredStopCostCents,null);assert.ok(unknownResult.plans[0].unknownComponents.length);
  clock+=900001;assert.equal((await post('/api/energy-trip',input)).status,400);assert.equal(paidCalls,0);
 } finally {server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});

test('energy endpoint rejects oversize bodies and uses the existing API request limit',async()=>{
 const server=createApp({env:{},apiLimit:1});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${server.address().port}`;
 try {
  assert.equal((await fetch(`${base}/api/energy-trip`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({value:'x'.repeat(16384)})})).status,413);
  assert.equal((await fetch(`${base}/api/energy-trip`,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,429);
 } finally {server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
