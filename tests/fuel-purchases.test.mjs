import test from 'node:test';
import assert from 'node:assert/strict';
import {createFuelDetourService} from '../server/fuel-detours.mjs';
import {createEnergyTripService} from '../server/energy-trip.mjs';
import {createJourneyTripService} from '../server/journey-trip.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {TOLL_SOURCE} from '../server/tolls.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// TEST ONLY immutable road and reported-price fixtures; no provider requests.
const CLOCK=Date.parse('2026-10-02T12:00:00Z'),iso=clock=>new Date(clock).toISOString(),TOKEN='T'.repeat(32);
function fixture({price=1701,grade='E10',observedAt=CLOCK,fetchedAt=CLOCK,stockStatus='unknown'}={}){
 let clock=CLOCK;
 const point={label:'TEST ONLY station avenue Paris 75001 Paris',coordinates:[2.3,48.87]},request={origin:{label:'TEST ONLY origin',coordinates:[2.29,48.85]},destination:{label:'TEST ONLY destination',coordinates:[2.32,48.89]},waypoints:[point]};
 const road={id:'test-road',distanceMeters:20000,durationSeconds:2000,legs:[{distanceMeters:10000,durationSeconds:1000},{distanceMeters:10000,durationSeconds:1000}],geometry:{type:'LineString',coordinates:[request.origin.coordinates,point.coordinates,request.destination.coordinates]}};
 const result={status:'ready',...request,routes:[road],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(CLOCK)},entry={request,result,routes:[road],expiresAt:CLOCK+900000};
 const registry=createFuelDetourService({now:()=>clock}),station={id:'station-one',address:'Avenue Paris',city:'Paris',fuel:grade,sourceUrl:FUEL_SOURCE,observedAt:iso(observedAt),fetchedAt:iso(fetchedAt),freshness:'reported-within-24h',stockStatus,priceMilliEurosPerLitre:price,coordinates:{lon:point.coordinates[0],lat:point.coordinates[1]}};
 const feed={status:'ready',searchMode:'coordinates',coordinates:request.origin.coordinates,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:grade,fetchedAt:iso(fetchedAt),stations:[station]},ticket=registry.registerFuel(feed,{coordinates:request.origin.coordinates});
 const selector={fuelToken:ticket.fuelToken??'F'.repeat(32),stationId:station.id,fuel:grade,point,kind:grade==='Gazole'?'diesel':'petrol',compatible:true};
 const energy={quoteToken:TOKEN,routeIds:[road.id],vehicle:{kind:selector.kind,capacityMilliUnits:10000,initialMilliUnits:3000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},stops:[{id:'fuel-stop',point,elapsedSeconds:0,costs:[],energyRequired:true,energyOffers:[{id:'purchase',purchaseMilliUnits:5000,fromMilliUnits:null,durationSeconds:120,costCents:null,unknownComponents:[]}]}],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:null},fuelPrices:[{stopId:'fuel-stop',offerId:'purchase',fuelToken:selector.fuelToken,stationId:station.id,fuel:grade,compatible:true,extraCostCents:0}]};
 const fullStop={id:'fuel-stop',point,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null},context={departureDate:'2026-10-02',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'14:00',stops:[{stopId:'fuel-stop',breakMinutes:15,nextDepartureLocal:null}]},party:{adults:1,children:0,rooms:1},stops:[fullStop],rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:'fuel-stop',seconds:900}]};
 const options={now:()=>clock,getRouteEntry:()=>entry,resolveFuelPrice:registry.resolveFuelPrice};
 return {point,request,result,registry,station,feed,selector,energy,context,entry,options,setClock:value=>{clock=value;},clock:()=>clock};
}
test('private quantity assessment supports one required source pump without public-price authority',()=>{
 const f=fixture();f.energy.vehicle.initialMilliUnits=2000;f.energy.vehicle.consumptionMilliUnitsPer100Km=10000;f.energy.stops[0].energyOffers[0].purchaseMilliUnits=1;
 const result=createEnergyTripService(f.options).fuelPurchasePlan(f.energy);
 assert.equal(result.status,'ready');assert.equal(result.pricingScope,'selected-one-stop-reported-pump-estimate');assert.equal(result.purchases[0].purchaseMilliUnits,1000);assert.equal(result.totalPumpCostCents,170);assert.equal(result.search.algorithm,'single-terminal-deficit');assert.equal(result.quoteExpiresAt,iso(CLOCK+600000));
 f.energy.vehicle.initialMilliUnits=3000;assert.equal(createEnergyTripService(f.options).fuelPurchasePlan(f.energy).reason,'no-feasible-split');
 f.setClock(CLOCK+600000);assert.equal(createEnergyTripService(f.options).fuelPurchasePlan(f.energy).reason,'fuel-evidence-unavailable');
});
test('private fuel resolver binds exact station coordinates and grade without requiring a literal address label',()=>{
 const f=fixture(),before=structuredClone(f.feed),price=f.registry.resolveFuelPrice(f.selector);assert.equal(price.status,'ready');assert.equal(price.priceMilliEurosPerLitre,1701);assert.equal(price.quoteExpiresAt,iso(CLOCK+600000));assert.deepEqual(f.feed,before);
 for(const patch of [{fuelToken:'X'.repeat(32)},{stationId:'unseen'},{point:{...f.point,coordinates:[2.31,48.87]}},{fuel:'SP95'},{kind:'diesel'}])assert.equal(f.registry.resolveFuelPrice({...f.selector,...patch}).status,'unknown');
 for(const patch of [{compatible:false},{fuel:'GPLc'},{kind:'ev'},{priceMilliEurosPerLitre:1},{point:{...f.point,label:'2.3,48.87'}}])assert.throws(()=>f.registry.resolveFuelPrice({...f.selector,...patch}));
 f.setClock(CLOCK+600000);assert.equal(f.registry.resolveFuelPrice(f.selector).status,'unknown');
});
test('original report and fetch ages and shortages never acquire new price lifetime',()=>{
 for(const options of [{observedAt:CLOCK-86400000+1},{fetchedAt:CLOCK-600000+1}]){const f=fixture(options);assert.equal(f.registry.resolveFuelPrice(f.selector).quoteExpiresAt,iso(CLOCK+1));f.setClock(CLOCK+1);assert.equal(f.registry.resolveFuelPrice(f.selector).status,'unknown');}
 for(const options of [{stockStatus:'reported-shortage'},{observedAt:CLOCK-86400001},{observedAt:CLOCK+1},{fetchedAt:CLOCK+1}]){const f=fixture(options);assert.equal(f.registry.resolveFuelPrice(f.selector).status,'unknown');}
});
test('energy purchases derive exact rounded reported pump cents and keep unknown extra fees separate',()=>{
 const f=fixture(),before=structuredClone(f.energy),service=createEnergyTripService(f.options);let r=service.energyTrip(f.energy);assert.equal(r.plans[0].actions[0].costCents,851);assert.equal(r.plans[0].cashCostCents,851);assert.equal(r.energyDataMode,'reported-fuel-prices-and-user-assumptions');assert.equal(r.fuelPrices[0].status,'estimated');assert.equal(r.fuelPriceExpiresAt,iso(CLOCK+600000));assert.equal(r.quoteExpiresAt,iso(CLOCK+600000));assert.equal(r.fuelPrices[0].payableQuote,false);assert.deepEqual(f.energy,before);
 f.energy.fuelPrices[0].extraCostCents=null;r=service.energyTrip(f.energy);assert.equal(r.plans[0].knownSubtotalCents,851);assert.equal(r.plans[0].cashCostCents,null);assert.ok(r.plans[0].unknownComponents.some(value=>value.endsWith('/extra-cost')));assert.equal(r.recommendedPlanId,null);
 f.energy.fuelPrices[0].extraCostCents=25;r=service.energyTrip(f.energy);assert.equal(r.plans[0].cashCostCents,876);const encoded=JSON.stringify(r);for(const forbidden of ['fuelToken','coordinates',f.selector.fuelToken])assert.ok(!encoded.includes(forbidden));assert.equal(r.totalTripCostCents,null);
});
test('source bridge rejects monetary spoofing, duplicate offers and unsupported sidecar selectors',()=>{
 for(const edit of [e=>e.stops[0].energyOffers[0].costCents=1,e=>e.stops[0].energyOffers[0].unknownComponents=['fees'],e=>e.fuelPrices.push({...e.fuelPrices[0]}),e=>e.fuelPrices[0].stopId='other',e=>e.fuelPrices[0].offerId='other',e=>e.fuelPrices[0].compatible=false,e=>e.fuelPrices[0].extraCostCents=-1,e=>e.fuelPrices[0].priceMilliEurosPerLitre=1,e=>e.vehicle.kind='ev']){const f=fixture();edit(f.energy);assert.throws(()=>createEnergyTripService(f.options).energyTrip(f.energy));}
});
test('missing or expired source prices never fall back to a manual purchase price in energy or journey',()=>{
 const f=fixture();f.setClock(CLOCK+600000);for(const r of [createEnergyTripService(f.options).energyTrip(f.energy),createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context})]){assert.equal(r.fuelPrices[0].status,'unknown');assert.equal(r.plans[0].actions[0].costCents,null);assert.equal(r.recommendedPlanId,null);assert.equal(r.plans[0].knownSubtotalCents,0);}
 const missing=fixture();missing.options.resolveFuelPrice=null;assert.equal(createEnergyTripService(missing.options).energyTrip(missing.energy).fuelPrices[0].status,'unknown');
});
test('comparison re-resolves fuel evidence after awaited toll work and suppresses expired winners',async()=>{
 const f=fixture(),comparison=createItineraryComparisonService({...f.options,quoteTolls:async input=>{f.setClock(CLOCK+600000);return {status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',departureAt:input.departureAt,currency:'EUR',tollCents:0,hasTolls:false,observedAt:iso(f.clock())};}});
 const r=await comparison.compare({candidates:[{id:'alternative',journey:{energy:f.energy,context:f.context},stays:[],tolls:'request'}]});assert.equal(r.candidateContexts[0].fuelPrices[0].status,'unknown');assert.equal(r.plans[0].actions[0].costCents,null);assert.equal(r.recommendedPlanId,null);assert.equal(r.plans[0].knownSubtotalCents,0);
});
test('live services expose the same private fuel-price resolver to energy and joint services',()=>{
 const f=fixture(),live=createLiveTripServices({env:{},now:f.clock}),road=live.register(f.result,f.request),ticket=live.registerFuel(f.feed,{coordinates:f.request.origin.coordinates});f.energy.quoteToken=road.quoteToken;f.energy.fuelPrices[0].fuelToken=ticket.fuelToken;
 assert.equal(live.energyTrip(f.energy).plans[0].actions[0].costCents,851);assert.equal(live.journeyTrip({energy:f.energy,context:f.context}).plans[0].actions[0].costCents,851);
});
test('source prices and explicit zero tolls permit a finite comparison while an unmatched alternative blocks its winner',async()=>{
 const f=fixture(),api=createItineraryComparisonService({...f.options,quoteTolls:async input=>({status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',departureAt:input.departureAt,currency:'EUR',tollCents:0,hasTolls:false,observedAt:iso(f.clock())})}),candidate={id:'a',journey:{energy:f.energy,context:f.context},stays:[],tolls:'request'};
 let r=await api.compare({candidates:[candidate]});assert.equal(r.plans[0].cashCostCents,851);assert.equal(r.recommendedPlanId,r.plans[0].planId);assert.equal(r.fuelPriceExpiresAt,iso(CLOCK+600000));assert.equal(r.quoteExpiresAt,iso(CLOCK+600000));assert.equal(r.totalTripCostCents,null);
 const other=structuredClone(candidate);other.id='b';other.journey.energy.fuelPrices[0].stationId='unmatched';r=await api.compare({candidates:[candidate,other]});assert.equal(r.recommendedPlanId,null);assert.deepEqual(r.unknownCandidateIds,['b']);assert.equal(r.candidateContexts.find(row=>row.candidateId==='b').fuelPrices[0].status,'unknown');
});
test('source-backed half-cent rounding uses milli-litres and never charges consumed energy again',()=>{
 const f=fixture({price:1500}),api=createEnergyTripService(f.options);for(const [quantity,cents]of [[1,0],[10,2],[1000,150],[5001,750]]){f.energy.stops[0].energyOffers[0].purchaseMilliUnits=quantity;const r=api.energyTrip(f.energy);assert.equal(r.plans[0].cashCostCents,cents);assert.equal(r.fuelPrices[0].pumpCostCents,cents);assert.equal(r.plans[0].actions[0].purchaseMilliUnits,quantity);}
});
test('expiry crossing during synchronous optimization cannot issue a stale price winner',()=>{
 const f=fixture();let reads=0;const api=createEnergyTripService({...f.options,now:()=>{if(++reads>=3)f.setClock(CLOCK+600000);return f.clock();}});assert.throws(()=>api.energyTrip(f.energy),error=>error.code==='INVALID_PROVIDER_REQUEST'&&/fuel price expired/.test(error.message));
});
test('unknown fee expansion keeps the aggregate 64-obligation cap and sidecar fields remain strict',()=>{
 const f=fixture();f.energy.stops[0].costs=Array.from({length:32},(_,i)=>({id:`cost-${i}`,cents:null}));f.energy.stops[0].energyOffers=Array.from({length:32},(_,i)=>({...f.energy.stops[0].energyOffers[0],id:`offer-${i}`}));f.energy.fuelPrices[0].offerId='offer-0';f.energy.fuelPrices[0].extraCostCents=null;f.energy.fuelPrices[0].stationId='unmatched';assert.throws(()=>createEnergyTripService(f.options).energyTrip(f.energy),error=>/64 unknown/.test(error.message));
 for(const edit of [e=>e.fuelPrices=[],e=>delete e.fuelPrices[0],e=>Object.defineProperty(e.fuelPrices[0],'secret',{value:'hidden'}),e=>e.fuelPrices[0].fuel='GPLc',e=>e.fuelPrices[0].extraCostCents=0.1]){const source=fixture();edit(source.energy);assert.throws(()=>createEnergyTripService(source.options).energyTrip(source.energy));}
});
test('32 expired source offers and unknown extra fees meet 64 slots exactly; one declared unknown exceeds the cap',()=>{
 const f=fixture(),offer=f.energy.stops[0].energyOffers[0],selection=f.energy.fuelPrices[0];f.energy.stops[0].energyOffers=Array.from({length:32},(_,i)=>({...offer,id:`offer-${i}`}));f.energy.fuelPrices=Array.from({length:32},(_,i)=>({...selection,offerId:`offer-${i}`,extraCostCents:null}));f.setClock(CLOCK+600000);
 const api=createEnergyTripService(f.options),r=api.energyTrip(f.energy);assert.equal(r.fuelPrices.length,32);assert.ok(r.fuelPrices.every(row=>row.status==='unknown'));assert.equal(r.recommendedPlanId,null);assert.ok(r.plans.every(plan=>plan.unknownComponents.length===2));
 f.energy.stops[0].costs=[{id:'unknown-stop-cost',cents:null}];assert.throws(()=>api.energyTrip(f.energy),error=>/64 unknown/.test(error.message));assert.throws(()=>createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}),error=>/64 unknown/.test(error.message));
});
test('same-origin HTTP energy, journey and comparison endpoints use the private fuel registry without providers',async()=>{
 const f=fixture(),live=createLiveTripServices({env:{},now:f.clock}),road=live.register(f.result,f.request),prices=live.registerFuel(f.feed,{coordinates:f.request.origin.coordinates});f.energy.quoteToken=road.quoteToken;f.energy.fuelPrices[0].fuelToken=prices.fuelToken;const server=createApp({env:{},now:f.clock,liveServices:live});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${server.address().port}`;
 try{for(const [path,body]of [['energy-trip',f.energy],['journey-trip',{energy:f.energy,context:f.context}],['itinerary-comparison',{candidates:[{id:'a',journey:{energy:f.energy,context:f.context},stays:[],tolls:'unknown'}]}]]){const response=await fetch(`${base}/api/${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,200,path);assert.equal(response.headers.get('cache-control'),'no-store');const r=await response.json();assert.equal(r.plans[0].actions[0].costCents,851);assert.equal(r.quoteExpiresAt,iso(CLOCK+600000));assert.equal(r.totalTripCostCents,null);assert.ok(!JSON.stringify(r).includes(prices.fuelToken));}}
 finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
