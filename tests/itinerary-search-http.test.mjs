import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {automaticTripAssessmentRequest} from '../public/automatic-trip-assessment.mjs';

// TEST ONLY roads registered by the real source boundary; no upstream calls.
async function fixture(){
 const clock=Date.parse('2026-10-02T08:00:00Z'),origin={label:'TEST ONLY Lyon start',coordinates:[4.8,45.7]},destination={label:'TEST ONLY Valence finish',coordinates:[4.9,44.9]},live=createLiveTripServices({env:{},now:()=>clock});
 const candidates=Array.from({length:24},(_,index)=>{
  const route={id:'road-'+index,distanceMeters:1000,durationSeconds:60+index,legs:[{distanceMeters:1000,durationSeconds:60+index}],geometry:{type:'LineString',coordinates:[origin.coordinates,destination.coordinates]}},request={origin,destination,waypoints:[]};
  const road=live.register({status:'ready',...request,routes:[route],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()},request);
  return {id:'candidate-'+index,journey:{energy:{quoteToken:road.quoteToken,routeIds:[route.id],vehicle:{kind:'petrol',capacityMilliUnits:10000,initialMilliUnits:5000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},stops:[],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:null}},context:{departureDate:'2026-10-02',schedule:{version:1,timeZone:'UTC',departureTime:'08:00',stops:[]},party:{adults:2,children:0,rooms:1},stops:[],rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[]}},stays:[],tolls:'unknown'};
 });
 let calls=0;const compare=live.itinerarySearch;live.itinerarySearch=(input,options)=>{calls++;return compare(input,options);};
 const server=createApp({env:{},now:()=>clock,apiLimit:1000,liveServices:live});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${server.address().port}`;
 return {candidates,clock,origin,destination,calls:()=>calls,post:(pathname,body,extra={})=>fetch(base+pathname,{method:'POST',headers:{'content-type':'application/json'},body,...extra}),close:()=>new Promise(resolve=>server.close(()=>resolve(undefined)))};
}
test('automatic request preserves every candidate and rejects mixed contexts, expiry, sparse or oversized universes',async()=>{
 const f=await fixture();try{
  const plans=f.candidates.map(candidate=>({...candidate,expiry:f.clock+600000,settings:{preferences:{totalBudgetCents:null}},snapshot:{origin:f.origin,destination:f.destination}}));
  const input=automaticTripAssessmentRequest(plans,{now:f.clock});assert.equal(input.candidates.length,24);assert.deepEqual(input.candidates.map(candidate=>candidate.id),f.candidates.map(candidate=>candidate.id));assert.deepEqual(input.candidates,f.candidates);
  assert.throws(()=>automaticTripAssessmentRequest(plans,{now:f.clock,online:false}),/offline/);
  assert.throws(()=>automaticTripAssessmentRequest(plans,{now:f.clock+600000}),/expired/);
  assert.throws(()=>automaticTripAssessmentRequest([...plans,plans[0]],{now:f.clock}),/invalid/);
  const sparse=plans.slice();delete sparse[2];assert.throws(()=>automaticTripAssessmentRequest(sparse,{now:f.clock}),/invalid/);
  const mismatch=structuredClone(plans);mismatch[23].journey.energy.vehicle.initialMilliUnits=4000;assert.throws(()=>automaticTripAssessmentRequest(mismatch,{now:f.clock}),/changed/);
 }finally{await f.close();}
});
test('automatic HTTP assesses twenty-four privately registered roads together; ordinary comparison stays at three',async()=>{
 const f=await fixture();try{
  const body=JSON.stringify({candidates:f.candidates}),response=await f.post('/api/itinerary-search',body),result=await response.json();
  assert.equal(response.status,200);assert.equal(result.candidateContexts.length,24);assert.equal(result.search.exhaustive,true);assert.equal(result.recommendedPlanId,null);assert.equal(result.fullProductReady,false);assert.equal(result.totalTripCostCents,null);assert.equal(f.calls(),1);assert.doesNotMatch(JSON.stringify(result),/quoteToken|coordinates/);
  assert.equal((await f.post('/api/itinerary-comparison',JSON.stringify({candidates:f.candidates.slice(0,4)}))).status,400);
  assert.equal((await f.post('/api/itinerary-search',JSON.stringify({candidates:[...f.candidates,{...f.candidates[0],id:'candidate-extra'}]}))).status,400);
 }finally{await f.close();}
});
test('automatic envelope accepts exactly 262144 bytes and rejects overflow before private assessment',async()=>{
 const f=await fixture();try{
  const body=JSON.stringify({candidates:f.candidates}),padded=body+' '.repeat(262144-Buffer.byteLength(body));
  assert.equal((await f.post('/api/itinerary-search',padded)).status,200);assert.equal(f.calls(),1);
  assert.equal((await f.post('/api/itinerary-search',padded+' ')).status,413);assert.equal(f.calls(),1);
  for(const [path,options,expected] of [['/api/itinerary-search?x=1',{},400],['/api/itinerary-search',{method:'GET',body:undefined},405],['/api/itinerary-search',{headers:{'content-type':'text/plain'}},415],['/api/itinerary-search',{headers:{'content-type':'application/json',origin:'https://foreign.example'}},403]])assert.equal((await f.post(path,'{}',options)).status,expected);
  assert.equal(f.calls(),1);
 }finally{await f.close();}
});
