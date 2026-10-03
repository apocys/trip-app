import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// TEST ONLY provider road. Real private registration and HTTP preflight; no supplier account.
const origin={label:'TEST ONLY Lyon departure',coordinates:[4.83,45.76]},charger={label:'TEST ONLY charging garden',coordinates:[4.9,45.1]},destination={label:'TEST ONLY Avignon arrival',coordinates:[4.81,43.95]};
const points={origin,destination,waypoints:[charger]};
const road={id:'arrival-road',distanceMeters:200000,durationSeconds:7200,legs:[{distanceMeters:100000,durationSeconds:3600},{distanceMeters:100000,durationSeconds:3600}],geometry:{type:'LineString',coordinates:[origin.coordinates,charger.coordinates,destination.coordinates]}};
function input(token){
 const stop={id:'charging-stop',point:structuredClone(charger),kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
 return {stopId:stop.id,journey:{energy:{quoteToken:token,routeIds:[road.id],vehicle:{kind:'ev',capacityMilliUnits:50000,initialMilliUnits:40000,reserveMilliUnits:5000,consumptionMilliUnitsPer100Km:15000},stops:[{id:stop.id,point:structuredClone(charger),elapsedSeconds:120,costs:[{id:'activity',cents:null}],energyRequired:false,energyOffers:[]}],terminal:{minimumMilliUnits:30000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:0,maxCashCostCents:0}},context:{departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'10:00',stops:[{stopId:stop.id,breakMinutes:30,nextDepartureLocal:null}]},party:{adults:2,children:0,rooms:1},stops:[stop],rules:{maxContinuousDrivingSeconds:16200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:stop.id,seconds:1800}]}}};
}
async function fixture(options={}){
 let clock=Date.parse('2026-10-03T07:00:00Z'),paid=0,roads=0;
 const forbidden=async()=>{paid++;throw new Error('Unexpected provider request');};
 const liveServices=createLiveTripServices({env:{},now:()=>clock,tolls:{capabilities:()=>({configured:false}),query:forbidden},evPrices:{capabilities:()=>({configured:false}),query:forbidden}});
 const app=createApp({env:{},now:()=>clock,liveServices,...options,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>{roads++;return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date(clock).toISOString(),...structuredClone(points),routes:[structuredClone(road)]};}}});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${app.address().port}`,post=(path,data,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
 return {base,post,paid:()=>paid,roads:()=>roads,setClock:value=>{clock=value;},close:async()=>{app.closeAllConnections();await new Promise(resolve=>app.close(()=>resolve(undefined)));}};
}
test('EV arrival HTTP uses genuine private road legs and timetable without pricing or publishing a session',async()=>{
 const f=await fixture();try{
  const registered=await(await f.post('/api/route',points)).json(),request=input(registered.quoteToken),before=structuredClone(request);
  const response=await f.post('/api/ev/arrival-preview',request);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const result=await response.json();assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,25000);assert.equal(result.socStart,50);assert.equal(result.chargingStartInstant,'2026-10-03T09:02:00.000Z');assert.equal(result.startTimeMinutes,662);assert.equal(result.localDate,'2026-10-03');assert.equal(result.timeZone,'Europe/Paris');assert.equal(result.quoteExpiresAt,registered.quoteExpiresAt);assert.equal(result.fullProductReady,false);
  const serialized=JSON.stringify(result);for(const value of [registered.quoteToken,'coordinates','geometry','sessionToken','payableQuote":true'])assert.ok(!serialized.includes(value));assert.equal(f.paid(),0);assert.equal(f.roads(),1);assert.deepEqual(request,before);
  const changed=structuredClone(request);changed.journey.energy.vehicle.initialMilliUnits=20000;const revised=await(await f.post('/api/ev/arrival-preview',changed)).json();assert.equal(revised.fromMilliUnits,5000);assert.equal(revised.socStart,10);
  changed.journey.energy.vehicle.initialMilliUnits=19999;const unreachable=await(await f.post('/api/ev/arrival-preview',changed)).json();assert.equal(unreachable.status,'no-feasible');assert.ok(!Object.hasOwn(unreachable,'socStart'));
  for(const modified of [{...request,distanceMeters:1},{...request,stopId:'unknown'},{...request,journey:{...request.journey,legs:road.legs}}])assert.equal((await f.post('/api/ev/arrival-preview',modified)).status,400);
  assert.equal((await fetch(f.base+'/api/ev/arrival-preview')).status,405);assert.equal((await f.post('/api/ev/arrival-preview?override=1',request)).status,400);assert.equal((await f.post('/api/ev/arrival-preview',request,{'content-type':'text/plain'})).status,415);assert.equal((await f.post('/api/ev/arrival-preview',request,{origin:'https://foreign.example'})).status,403);assert.equal((await f.post('/api/ev/arrival-preview',request,{'sec-fetch-site':'cross-site'})).status,403);
  f.setClock(Date.parse(registered.quoteExpiresAt));assert.equal((await f.post('/api/ev/arrival-preview',request)).status,400);assert.equal(f.paid(),0);
 }finally{await f.close();}
});
test('EV arrival endpoint preserves bounded body, malformed JSON and API rate controls',async()=>{
 const f=await fixture({apiLimit:2});try{
  assert.equal((await f.post('/api/ev/arrival-preview',{padding:'x'.repeat(17000)})).status,413);
  assert.equal((await fetch(f.base+'/api/ev/arrival-preview',{method:'POST',headers:{'content-type':'application/json'},body:'{'})).status,400);
  const limited=await f.post('/api/ev/arrival-preview',{});assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'60');assert.equal(f.paid(),0);assert.equal(f.roads(),0);
 }finally{await f.close();}
});
