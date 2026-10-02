import test from 'node:test';
import assert from 'node:assert/strict';
import * as energy from '../shared/energy-itinerary.mjs';
import * as journey from '../shared/journey-itinerary.mjs';
import * as services from '../server/itinerary-comparison.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {TOLL_SOURCE} from '../server/tolls.mjs';

// TEST ONLY closed universes, registered road fixtures and private quote adapters.
const CLOCK=Date.parse('2026-10-02T08:00:00.000Z'),iso=offset=>new Date(CLOCK+offset).toISOString(),clone=value=>structuredClone(value);
const window=()=>({status:'not-required',earliestInstant:null,latestInstant:null,allowWait:false});
function model(count=24){return {version:1,vehicle:{kind:'petrol',capacityMilliUnits:10000,initialMilliUnits:5000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:50},candidates:Array.from({length:count},(_,index)=>({id:'candidate-'+String(index).padStart(2,'0'),legs:[{distanceMeters:1000,durationSeconds:index===0?100:200}],stops:[],routeCosts:[{id:'cost',cents:index===0?100:index===count-1?1:200}]}))};}
function timing(){return {departureInstant:iso(0),timeZone:'UTC',initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},stops:[],destinationWindow:window()};}
function joint(value){return {version:2,energy:value,timings:value.candidates.map(candidate=>({candidateId:candidate.id,timing:timing()}))};}
const winner=result=>result.plans.find(plan=>plan.planId===result.recommendedPlanId);

test('ordinary models remain capped at three; internal universes accept exactly twenty-four and reject twenty-five',()=>{
 for(const count of [4,24]){assert.throws(()=>energy.normalizeEnergyItinerary(model(count)));assert.throws(()=>energy.optimizeEnergyItinerary(model(count)));assert.throws(()=>journey.normalizeJourneyItinerary(joint(model(count))));assert.throws(()=>journey.optimizeJourneyItinerary(joint(model(count))));}
 assert.equal(typeof energy.normalizeEnergySearchItinerary,'function');assert.equal(typeof journey.normalizeJourneySearchItinerary,'function');
 const value=model(),before=clone(value);assert.equal(energy.normalizeEnergySearchItinerary(value).candidates.length,24);assert.equal(journey.normalizeJourneySearchItinerary(joint(value)).timings.length,24);assert.deepEqual(value,before);
 assert.throws(()=>energy.normalizeEnergySearchItinerary(model(25)));assert.throws(()=>journey.normalizeJourneySearchItinerary(joint(model(25))));
 assert.throws(()=>energy.optimizeEnergyItinerary(model(4),{candidateLimit:24}));assert.throws(()=>journey.optimizeJourneyItinerary(joint(model(4)),{candidateLimit:24}));
});

test('internal energy and journey ranking use the fastest feasible trip across the whole universe',()=>{
 for(const [run,value] of [[energy.optimizeEnergySearchItinerary,model()],[journey.optimizeJourneySearchItinerary,joint(model())]]){
  const result=run(value),slow=result.plans.find(plan=>plan.candidateId==='candidate-23');assert.equal(result.search.exhaustive,true);assert.equal(winner(result).candidateId,'candidate-00');assert.equal(slow.extraSeconds,100);assert.equal(slow.eligible,false);
 }
 const value=model();value.ranking.maxExtraSeconds=null;assert.equal(winner(journey.optimizeJourneySearchItinerary(joint(value))).candidateId,'candidate-23');
});

test('unknown costs and unequal terminal inventory anywhere in the universe suppress global winners',()=>{
 for(const build of [value=>value,joint])for(const kind of ['unknown','inventory']){const value=model(),run=build===joint?journey.optimizeJourneySearchItinerary:energy.optimizeEnergySearchItinerary;value.ranking.maxExtraSeconds=null;if(kind==='unknown')value.candidates[23].routeCosts[0].cents=null;else value.candidates[23].legs[0].distanceMeters=2000;
  const result=run(build(value));assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.recommendationBasis,kind==='unknown'?'unknown-costs':'unequal-terminal-inventory');if(kind==='unknown')assert.ok(result.unknownCandidateIds.includes('candidate-23'));
 }
});

test('internal searches retain lower-only computation limits and never crown truncated results',()=>{
 for(const run of [energy.optimizeEnergySearchItinerary,journey.optimizeJourneySearchItinerary]){const value=run===energy.optimizeEnergySearchItinerary?model():joint(model());const result=run(value,{maxLabels:3});assert.equal(result.status,'search-limit');assert.equal(result.search.exhaustive,false);assert.equal(result.recommendedPlanId,null);assert.throws(()=>run(value,{candidateLimit:25}));}
});

function fixture(count=24){
 let clock=CLOCK;const values=model(count),entries=new Map(),prices=new Map(),calls=[];
 const origin={label:'TEST ONLY origin',coordinates:[2,48]},destination={label:'TEST ONLY destination',coordinates:[3,48]};
 const candidates=values.candidates.map((candidate,index)=>{
  const token=String(index).padStart(32,'0'),route={id:'road-'+index,distanceMeters:1000,durationSeconds:candidate.legs[0].durationSeconds,legs:clone(candidate.legs),geometry:{type:'LineString',coordinates:[origin.coordinates,[2.1+index*.01,48],destination.coordinates]}};
  const request={origin:clone(origin),destination:clone(destination),waypoints:[]};entries.set(token,{request,routes:[route],result:{status:'ready',...clone(request),routes:[clone(route)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(0)},expiresAt:CLOCK+900000});prices.set(JSON.stringify(route.geometry),candidate.routeCosts[0].cents);
  return {id:candidate.id,journey:{energy:{quoteToken:token,routeIds:[route.id],vehicle:clone(values.vehicle),stops:[],terminal:clone(values.terminal),ranking:clone(values.ranking)},context:{departureDate:'2026-10-02',schedule:{version:1,timeZone:'UTC',departureTime:'08:00',stops:[]},party:{adults:2,children:0,rooms:1},stops:[],rules:timing().rules,initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[]}},stays:[],tolls:'request'};
 });
 const options={now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken),quoteTolls:async input=>{calls.push(clone(input));return {status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',departureAt:input.departureAt,currency:'EUR',tollCents:prices.get(JSON.stringify(input.route)),hasTolls:true,observedAt:iso(0)};}};
 return {input:{candidates},entries,calls,options,setClock:value=>{clock=value;}};
}

test('internal service assesses all registered candidates together without widening ordinary comparison',async()=>{
 const value=fixture(),before=clone(value.input);assert.equal(typeof services.createItinerarySearchService,'function');
 await assert.rejects(services.createItineraryComparisonService(value.options).compare(value.input));assert.equal(value.calls.length,0);
 const result=await services.createItinerarySearchService(value.options).compare(value.input);assert.equal(result.candidateContexts.length,24);assert.equal(value.calls.length,24);assert.equal(winner(result).candidateId,'candidate-00');assert.equal(result.plans.find(plan=>plan.candidateId==='candidate-23').eligible,false);assert.equal(result.recommendationScope,'selected-finite-itineraries-and-entered-constraints-only');assert.equal(result.fullProductReady,false);assert.deepEqual(value.input,before);
 const serialized=JSON.stringify(result);assert.ok(!serialized.includes('quoteToken'));assert.ok(!serialized.includes('coordinates'));
 const excess=fixture(25);await assert.rejects(services.createItinerarySearchService(excess.options).compare(excess.input));assert.equal(excess.calls.length,0);
 await assert.rejects(services.createItinerarySearchService(value.options).compare({...value.input,candidateLimit:24}));
});

test('internal service scales unknown accounting while preserving source failures and full-universe uncertainty',async()=>{
 const value=fixture();value.input.candidates.forEach(candidate=>{candidate.tolls='unknown';candidate.expenses={version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:null,parkingCents:null,otherCents:null};});
 const result=await services.createItinerarySearchService(value.options).compare(value.input);assert.equal(result.candidateContexts.length,24);assert.equal(result.unknownCandidateIds.length,24);assert.equal(result.recommendedPlanId,null);assert.equal(value.calls.length,0);
 const stale=fixture();stale.entries.get(stale.input.candidates[23].journey.energy.quoteToken).expiresAt=CLOCK;await assert.rejects(services.createItinerarySearchService(stale.options).compare(stale.input));assert.equal(stale.calls.length,0);
 const expired=fixture();expired.options.quoteTolls=async()=>{expired.setClock(CLOCK+900000);return null;};await assert.rejects(services.createItinerarySearchService(expired.options).compare(expired.input));
 const unavailable=fixture();unavailable.options.quoteTolls=async input=>{const index=unavailable.calls.length;unavailable.calls.push(clone(input));return index===23?null:{status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',departureAt:input.departureAt,currency:'EUR',tollCents:100,hasTolls:true,observedAt:iso(0)};};
 const blocked=await services.createItinerarySearchService(unavailable.options).compare(unavailable.input);assert.equal(blocked.recommendedPlanId,null);assert.ok(blocked.unknownCandidateIds.includes('candidate-23'));
});

function unknownStops(value,slots){
 for(const [index,candidate] of value.input.candidates.entries()){
  const entry=value.entries.get(candidate.journey.energy.quoteToken),point={label:'TEST ONLY pause '+index,coordinates:clone(entry.routes[0].geometry.coordinates[1])},id='pause-'+index,duration=entry.routes[0].durationSeconds;
  entry.request.waypoints=[clone(point)];entry.routes[0].legs=[{distanceMeters:500,durationSeconds:Math.floor(duration/2)},{distanceMeters:500,durationSeconds:Math.ceil(duration/2)}];entry.result.waypoints=[clone(point)];entry.result.routes=clone(entry.routes);
  candidate.journey.energy.stops=[{id,point:clone(point),elapsedSeconds:0,costs:Array.from({length:slots},(_,i)=>({id:'fee-'+i,cents:null})),energyRequired:false,energyOffers:[]}];candidate.tolls='unknown';
  candidate.journey.context.stops=[{id,point:clone(point),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null}];candidate.journey.context.schedule.stops=[{stopId:id,breakMinutes:0,nextDepartureLocal:null}];candidate.journey.context.restSeconds=[{stopId:id,seconds:0}];
 }
}

test('internal unknown obligations have a hard scaled ceiling without weakening the ordinary sixty-four limit',async()=>{
 const allowed=fixture();unknownStops(allowed,20);const result=await services.createItinerarySearchService(allowed.options).compare(allowed.input);assert.equal(result.candidateContexts.length,24);assert.equal(result.unknownCandidateIds.length,24);assert.equal(result.recommendedPlanId,null);
 const excess=fixture();unknownStops(excess,21);await assert.rejects(services.createItinerarySearchService(excess.options).compare(excess.input),/512 unknown obligations/);assert.equal(excess.calls.length,0);
 const ordinary=fixture(3);unknownStops(ordinary,21);await assert.rejects(services.createItineraryComparisonService(ordinary.options).compare(ordinary.input),/64 unknown obligations/);assert.equal(ordinary.calls.length,0);
 const shared={version:1,energy:model(),timing:timing()};assert.equal(journey.normalizeJourneySearchItinerary(shared).energy.candidates.length,24);assert.equal(journey.optimizeJourneySearchItinerary(shared).search.exhaustive,true);
 await assert.rejects(services.createItinerarySearchService(allowed.options).compare({mode:'roads-stays',candidates:allowed.input.candidates.slice(0,1)}),/complete declared energy journeys/);
});
