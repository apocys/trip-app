import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvSessionRegistry,exactEvSessionUnits,exactEvSocEnergy} from '../server/ev-sessions.mjs';
import {EV_PRICE_SOURCE} from '../server/ev-prices.mjs';
import {createJourneyTripService} from '../server/journey-trip.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
const CLOCK=Date.parse('2026-10-02T12:00:00Z'),iso=value=>new Date(value).toISOString(),VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71',TARIFF='c6adf982-4e41-431b-833a-dfa89b484c75';
// TEST ONLY modeled session, exact finite road and no external provider calls.
function fixture({observed=CLOCK,approved=true,energyKwh=30,durationMinutes=30,socStart=20,socEnd=80,startTimeMinutes=856}={}){
 let clock=CLOCK;
 const point={label:'TEST ONLY Avenue Paris charging station',coordinates:[2.3,48.87]},request={stationId:'station-one',vehicleId:VEHICLE,socStart,socEnd,startTimeMinutes};
 const result={status:'ready',...request,observedAt:iso(observed),sourceUrl:EV_PRICE_SOURCE,offers:[{tariffId:TARIFF,currency:'EUR',startTimeMinutes,monthlyFeeCents:1299,monthlyMinSpendCents:2000,eligibility:'registration-or-membership-needs-confirmation',feesComplete:false,pointEstimates:[{plug:'ccs',powerKw:150,sessionCents:1875,energyKwh,durationMinutes,isAveragePrice:false,noPriceReason:null,blockingFeeStartMinutes:60,feesComplete:false}]}]};
 const registry=createEvSessionRegistry({now:()=>clock,retentionApproved:()=>approved}),registered=registry.register({result,request,point,vehicleLabel:'TEST ONLY 50 kWh model',discoveryExpiresAt:CLOCK+600000});
 const selector={stopId:'ev-stop',offerId:'purchase',sessionToken:registered.sessionToken??'X'.repeat(32),tariffId:TARIFF,plug:'ccs',powerKw:150,vehicleId:VEHICLE,compatible:true,eligible:true,extraCostCents:0};
 const routeRequest={origin:{label:'TEST ONLY origin',coordinates:[2.29,48.85]},waypoints:[point],destination:{label:'TEST ONLY destination',coordinates:[2.32,48.89]}};
 const road={id:'test-road',distanceMeters:20000,durationSeconds:2000,legs:[{distanceMeters:10000,durationSeconds:1000},{distanceMeters:10000,durationSeconds:1000}],geometry:{type:'LineString',coordinates:[routeRequest.origin.coordinates,point.coordinates,routeRequest.destination.coordinates]}};
 const roadResult={status:'ready',...routeRequest,routes:[road],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(CLOCK)},entry={request:routeRequest,result:roadResult,routes:[road],expiresAt:CLOCK+900000};
 const energy={quoteToken:'R'.repeat(32),routeIds:[road.id],vehicle:{kind:'ev',capacityMilliUnits:50000,initialMilliUnits:(exactEvSocEnergy(50000,socStart,socEnd)?.fromMilliUnits??10000)+1000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:10000},stops:[{id:'ev-stop',point,elapsedSeconds:0,costs:[],energyRequired:true,energyOffers:[{id:'purchase',purchaseMilliUnits:30000,fromMilliUnits:exactEvSocEnergy(50000,socStart,socEnd)?.fromMilliUnits??10000,durationSeconds:1800,costCents:null,unknownComponents:[]}]}],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:null},evSessions:[selector]};
 const fullStop={id:'ev-stop',point,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null},context={departureDate:'2026-10-02',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'14:00',stops:[{stopId:'ev-stop',breakMinutes:15,nextDepartureLocal:null}]},party:{adults:1,children:0,rooms:1},stops:[fullStop],rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:'ev-stop',seconds:900}]};
 const options={now:()=>clock,getRouteEntry:()=>entry,resolveEvSession:registry.resolveEvSession};
 return {point,request,result,registry,registered,selector,energy,context,roadResult,routeRequest,entry,options,clock:()=>clock,setClock:value=>clock=value};
}
const candidate=f=>({id:'a',journey:{energy:f.energy,context:f.context},stays:[],tolls:'unknown'});
test('private joint clock match retains modeled subtotal but never certifies future tariffs or fees',async()=>{
 const f=fixture(),before=structuredClone(f.energy),result=createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}),action=result.plans[0].actions[0];
 assert.equal(action.costCents,1875);assert.deepEqual(action.evSessionClock,{status:'matched',modeledStartTimeMinutes:856,plannedStartTimeMinutes:856,localDate:'2026-10-02',timeZone:'Europe/Paris',precision:'minute'});assert.equal(action.startInstant,'2026-10-02T12:16:40.000Z');assert.equal(result.evSessions[0].arrivalTariffVerified,false);assert.equal(result.evSessions[0].feesComplete,false);assert.equal(result.recommendedPlanId,null);assert.deepEqual(f.energy,before);
 const r=await createItineraryComparisonService(f.options).compare({candidates:[candidate(f)]});assert.equal(r.plans[0].actions[0].evSessionClock.status,'matched');assert.equal(r.plans[0].knownSubtotalCents,1875);
});
test('one-minute timetable change removes the modeled price while preserving entered extras and immutable observation',async()=>{
 const f=fixture();f.context.schedule.departureTime='14:01';f.selector.extraCostCents=25;f.energy.ranking.maxCashCostCents=100;
 for(const result of [createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}),await createItineraryComparisonService(f.options).compare({candidates:[candidate(f)]})]){
  const action=result.plans[0].actions[0];assert.equal(action.evSessionClock.status,'mismatched');assert.equal(action.evSessionClock.plannedStartTimeMinutes,857);assert.equal(action.costCents,25);assert.equal(result.plans[0].knownSubtotalCents,25);assert.equal(result.plans[0].budgetStatus,'unverified');assert.ok(action.unknownComponents.some(id=>id.endsWith('/session-price')));assert.equal(result.recommendedPlanId,null);assert.equal((result.evSessions??result.candidateContexts[0].evSessions)[0].sessionCents,1875);assert.equal(result.quoteExpiresAt,iso(CLOCK+600000));
 }
 f.selector.extraCostCents=null;const unknown=createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}).plans[0].actions[0];assert.equal(unknown.costCents,null);assert.ok(unknown.unknownComponents.some(id=>id.endsWith('/cost')));assert.equal(unknown.unknownComponents.some(id=>id.endsWith('/session-price')),false);
});
test('expired private evidence is unchecked without restoring prices, even when declared extras remain known',async()=>{
 const f=fixture();f.setClock(CLOCK+600000);f.selector.extraCostCents=25;
 const result=await createItineraryComparisonService(f.options).compare({candidates:[candidate(f)]}),action=result.plans[0].actions[0];assert.equal(action.evSessionClock.status,'unchecked');assert.equal(action.evSessionClock.modeledStartTimeMinutes,null);assert.equal(action.costCents,25);assert.ok(action.unknownComponents.some(id=>id.endsWith('/session-price')));assert.equal(result.candidateContexts[0].evSessions[0].status,'unknown');
});
test('explicit arrival waiting and setup precede clock qualification at minute precision',()=>{
 const f=fixture({startTimeMinutes:905});f.energy.stops[0].elapsedSeconds=37;f.context.arrivalWindows={version:1,stops:[{stopId:'ev-stop',required:true,earliestLocal:'2026-10-02T15:05',latestLocal:'2026-10-02T15:06',allowWait:true}],destination:{required:false,earliestLocal:null,latestLocal:null,allowWait:false}};
 const result=createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}),action=result.plans[0].actions[0];assert.equal(action.startInstant,'2026-10-02T13:05:37.000Z');assert.equal(action.evSessionClock.status,'matched');assert.equal(result.plans[0].timingRows[0].waitingSeconds,2900);
});
test('actual UTC progression across the DST fallback supplies the repeated local modeling minute',()=>{
 const f=fixture({startTimeMinutes:120});f.context.departureDate='2026-10-25';f.context.schedule.departureTime='01:50';f.entry.routes[0].legs[0].durationSeconds=4200;f.entry.routes[0].durationSeconds=5200;
 const result=createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}),action=result.plans[0].actions[0];assert.equal(action.startInstant,'2026-10-25T01:00:00.000Z');assert.equal(action.evSessionClock.status,'matched');assert.equal(action.evSessionClock.localDate,'2026-10-25');assert.equal(action.evSessionClock.plannedStartTimeMinutes,120);assert.equal(result.evSessions[0].arrivalTariffVerified,false);
});
test('potential model-clock uncertainty exceeds64 without truncation or optional supplier calls',async()=>{
 const f=fixture(),offer=f.energy.stops[0].energyOffers[0];f.energy.stops[0].energyOffers=Array.from({length:22},(_,i)=>({...offer,id:`offer-${i}`}));f.energy.evSessions=Array.from({length:22},(_,i)=>({...f.selector,offerId:`offer-${i}`}));let paid=0;const a=candidate(f);a.tolls='request';await assert.rejects(()=>createItineraryComparisonService({...f.options,quoteTolls:async()=>{paid++;}}).compare({candidates:[a]}),/64 unknown/);assert.equal(paid,0);assert.throws(()=>createJourneyTripService(f.options).journeyTrip(a.journey),/64 unknown/);
});
test('candidate road clocks qualify separately and cash ledgers retain only that action estimate',async()=>{
 const f=fixture(),secondRoad=structuredClone(f.entry.routes[0]);secondRoad.id='later-road';secondRoad.legs[0].durationSeconds+=60;secondRoad.durationSeconds+=60;f.entry.routes.push(secondRoad);f.entry.result.routes=[...f.entry.routes];
 const a=candidate(f),b=structuredClone(a);b.id='b';b.journey.energy.routeIds=[secondRoad.id];const expenses={version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:0,parkingCents:0,otherCents:0};a.expenses=structuredClone(expenses);b.expenses=structuredClone(expenses);
 const result=await createItineraryComparisonService(f.options).compare({candidates:[a,b]});assert.equal(result.plans.length,2);
 for(const plan of result.plans){const matched=plan.candidateId==='a',action=plan.actions[0],purchase=plan.cashBreakdown.find(row=>row.kind==='energy-purchase');assert.equal(action.evSessionClock.status,matched?'matched':'mismatched');assert.equal(action.costCents,matched?1875:0);assert.equal(purchase.cents,action.costCents);assert.deepEqual(purchase.unknownComponents,action.unknownComponents);assert.equal(plan.knownSubtotalCents,matched?1875:0);assert.equal(plan.cashCostCents,null);assert.equal(plan.estimatedTripCashCents,null);}
 assert.equal(result.recommendedPlanId,null);assert.ok(result.candidateContexts.every(row=>row.evSessions[0].sessionCents===1875));
});
test('a dated overnight departure changes the actual model clock without confirming next-day tariff validity',()=>{
 const f=fixture({startTimeMinutes:540}),hotel={label:'TEST ONLY Overnight',coordinates:[2.295,48.86]},hotelStop={id:'hotel',point:hotel,kind:'stay',reservation:'planned',checkin:'2026-10-02',checkout:'2026-10-03',phone:null,sourceUrl:null,party:{adults:1,children:0,rooms:1}};
 f.entry.request.waypoints.unshift(hotel);const road=f.entry.routes[0];road.legs.splice(1,0,{distanceMeters:0,durationSeconds:0});road.geometry.coordinates.splice(1,0,hotel.coordinates);
 f.energy.stops.unshift({id:'hotel',point:hotel,elapsedSeconds:0,costs:[],energyRequired:false,energyOffers:[]});f.context.stops.unshift(hotelStop);f.context.schedule.stops.unshift({stopId:'hotel',breakMinutes:null,nextDepartureLocal:'2026-10-03T09:00'});f.context.restSeconds.unshift({stopId:'hotel',seconds:28800});
 const result=createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}),action=result.plans[0].actions[0];assert.equal(action.startInstant,'2026-10-03T07:00:00.000Z');assert.equal(action.evSessionClock.status,'matched');assert.equal(action.evSessionClock.localDate,'2026-10-03');assert.equal(result.evSessions[0].arrivalTariffVerified,false);assert.equal(result.recommendedPlanId,null);
});
