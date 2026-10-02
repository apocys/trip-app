import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareFuelJourneys,minimumFuelPurchase} from '../public/fuel-journeys.mjs';
import {journeyRequestFromDraft} from '../public/energy-plan-ui.mjs';
import {captureItineraryPlan,itineraryComparisonRequest} from '../public/itinerary-comparison-ui.mjs';
import {optimizeEnergyItinerary} from '../shared/energy-itinerary.mjs';
import {FUEL_ENERGY_SOURCE} from '../public/fuel-energy.mjs';

const time=Date.now(),iso=offset=>new Date(time+offset).toISOString(),party={adults:2,children:0,rooms:1};
const point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48]});
const source={name:'OSRM configured road service',url:'https://project-osrm.org/'};
function road(request,index=0,distances=null){const legs=(distances??Array(request.waypoints.length+1).fill(100000)).map(distanceMeters=>({distanceMeters,durationSeconds:1800}));return {status:'ready',sandbox:false,dataMode:'provider-reference',providerMode:'configured',routingProvider:'osrm',source:structuredClone(source),quoteToken:String(index).padStart(32,'r'),quoteExpiresAt:iso(900000),fetchedAt:iso(0),...structuredClone(request),routes:[{id:index?'road-'+index:'base-road',distanceMeters:legs.reduce((n,l)=>n+l.distanceMeters,0),durationSeconds:legs.reduce((n,l)=>n+l.durationSeconds,0),legs,geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(row=>row.coordinates)}}]};}
const pause=(id,x)=>({id,point:point(id,x),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null});
const blank=stop=>({id:stop.id,pause:'0',rest:stop.kind==='stay'?'480':'',cost:'0',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:3,stopKind:stop.kind});
function setup({stops=[]}={}){const origin=point('origin',2),destination=point('destination',3),snapshot={historical:false,origin,destination,stops:structuredClone(stops),selectedRouteId:'base-road',result:road({origin,destination,waypoints:stops.map(row=>row.point)})};const schedule={version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:stops.map(s=>({stopId:s.id,breakMinutes:s.kind==='break'?20:null,nextDepartureLocal:s.kind==='stay'?'2026-10-04T09:00':null}))};const preferences={maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,totalBudgetCents:9000};const energyDraft={joint:true,capacity:'55',initial:'12',reserve:'5',consumption:'8',minimum:'5',timeValue:'10',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480',destinationWindow:{required:true,earliest:'2026-10-03T09:00',latest:'2026-10-05T09:00',allowWait:true,open:true},stops:stops.map(blank)};const settings={vehicle:{kind:'petrol'},party,departureDate:'2026-10-03',preferences};const journey=journeyRequestFromDraft(snapshot,'petrol',stops,energyDraft,{...settings,schedule,stops});journey.energy.routeIds=['base-road'];const current={snapshot,schedule,settings,journey,energyDraft,sourceExpiry:iso(900000),staySelections:{}};const fuelToken='f'.repeat(32),sources=[1,2,3].map(n=>({fuelToken,stationId:'station-'+n,fuel:'E10',point:point('station '+n,2.1+n*.1),priceMilliEurosPerLitre:1999,observedAt:iso(-10000),fetchedAt:iso(0),expiresAt:time+600000,sourceUrl:FUEL_ENERGY_SOURCE}));return {current,batch:{fuelRecord:{fuelToken,expiry:time+600000,sources},stationIds:['station-1','station-2'],insertionAfterStop:null,serviceMinutes:5,breakMinutes:15,compatible:true,extraCostCents:null,purchaseMode:'minimum-terminal',purchaseMilliUnits:null,hotelOptions:[],existingPlans:[]}};}
const deps=route=>({route,now:()=>time,wait:async()=>{}});
const vehicle={kind:'petrol',capacityMilliUnits:55000,initialMilliUnits:12000,reserveMilliUnits:5000,consumptionMilliUnitsPer100Km:8000},terminal={minimumMilliUnits:5000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null};

test('minimum fuel quantity uses per-leg ceiling and terminal reserve exactly in real kernel',()=>{const legs=[{distanceMeters:1,durationSeconds:1},{distanceMeters:100001,durationSeconds:1}],quantity=minimumFuelPurchase({vehicle,terminal,legs,stationStopIndex:0});assert.equal(quantity,1002);const candidate={id:'road',legs,routeCosts:[],stops:[{id:'fuel',elapsedSeconds:0,costs:[],energyRequired:true,energyOffers:[{id:'fill',purchaseMilliUnits:quantity,fromMilliUnits:null,durationSeconds:300,costCents:200,unknownComponents:[]}]}]};const result=optimizeEnergyItinerary({version:1,vehicle,candidates:[candidate],terminal,ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:null}});assert.equal(result.plans.length,1);assert.equal(result.plans[0].terminalMilliUnits,5000);});
test('minimum mode rejects explicit value, no need, unreachable source and insufficient headroom',()=>{for(const args of [{vehicle,terminal:{...terminal,comparisonMode:'explicit-inventory-value'},legs:[{distanceMeters:100000},{distanceMeters:100000}],stationStopIndex:0},{vehicle:{...vehicle,initialMilliUnits:55000},terminal,legs:[{distanceMeters:1},{distanceMeters:1}],stationStopIndex:0},{vehicle,terminal,legs:[{distanceMeters:100000},{distanceMeters:100000}],stationStopIndex:0},{vehicle:{...vehicle,capacityMilliUnits:15000},terminal,legs:[{distanceMeters:10000},{distanceMeters:500000}],stationStopIndex:0}])assert.throws(()=>minimumFuelPurchase(args));});
test('complete fuel alternatives preserve settings and source snapshots and use exact selector not public price',async()=>{const value=setup(),before=structuredClone(value),requests=[];const plans=await prepareFuelJourneys(value.current,value.batch,deps(async request=>{requests.push(request);return road(request,requests.length,[50000,150000]);}));assert.equal(plans.length,2);assert.deepEqual(value,before);assert.equal(itineraryComparisonRequest(plans,{now:time}).candidates.length,2);for(const plan of plans){const row=plan.energyDraft.stops[0],offer=row.offers[0];assert.equal(row.pause,'0');assert.equal(row.required,true);assert.equal(offer.quantity,'9');assert.equal(offer.duration,'5');assert.equal(offer.extraCost,'');assert.equal(offer.sourceMode,'reported');assert.equal(plan.journey.energy.stops[0].energyOffers[0].costCents,null);assert.equal(plan.journey.energy.fuelPrices[0].extraCostCents,null);assert.equal(plan.journey.context.restSeconds[0].seconds,900);assert.equal(plan.journey.energy.stops[0].elapsedSeconds,0);assert.equal(plan.journey.energy.ranking.maxCashCostCents,9000);assert.equal(plan.expiry,time+600000);assert.deepEqual(plan.settings,value.current.settings);assert.equal(row.pointIdentity,JSON.stringify(plan.snapshot.stops[0].point));assert.ok(row.pointVersion>3||!value.current.energyDraft.stops.length);assert.ok(Object.isFrozen(plan));}assert.equal(plans[0].snapshot.stops[0].id,plans[1].snapshot.stops[0].id);});
test('existing stops reservations schedules windows and declared offers survive finite purchase insertion',async()=>{const value=setup({stops:[pause('locked',2.5)]});value.batch.insertionAfterStop='locked';value.batch.purchaseMode='finite-declared';value.batch.purchaseMilliUnits=12000;value.batch.extraCostCents=123;value.current.energyDraft.stops[0].offers=[{id:'old',quantity:'2',from:'',duration:'2',price:'4',unknownComponents:[]}];value.current.journey=journeyRequestFromDraft(value.current.snapshot,'petrol',value.current.snapshot.stops,value.current.energyDraft,{...value.current.settings,schedule:value.current.schedule,stops:value.current.snapshot.stops});value.current.journey.energy.routeIds=['base-road'];const plans=await prepareFuelJourneys(value.current,value.batch,deps(async request=>road(request,1,[10000,10000,100000])));for(const plan of plans){assert.deepEqual(plan.snapshot.stops[0],value.current.snapshot.stops[0]);assert.deepEqual(plan.energyDraft.stops[0],value.current.energyDraft.stops[0]);assert.deepEqual(plan.schedule.stops[0],value.current.schedule.stops[0]);assert.deepEqual(plan.energyDraft.destinationWindow,value.current.energyDraft.destinationWindow);assert.equal(plan.journey.energy.fuelPrices[0].extraCostCents,123);assert.equal(plan.energyDraft.stops[1].offers[0].quantity,'12');}});
test('all bounded declarations and compatibility are checked before any routes',async()=>{const mutations=[v=>v.batch.compatible=false,v=>v.batch.serviceMinutes=61,v=>v.batch.breakMinutes=1441,v=>v.batch.extraCostCents=-1,v=>v.batch.stationIds.push('absent'),v=>v.batch.stationIds=['station-1','station-1'],v=>v.batch.stationIds=Array(4).fill('station-1'),v=>v.batch.insertionAfterStop='absent',v=>v.batch.purchaseMilliUnits=1,v=>v.batch.purchaseMode='finite-declared',v=>v.batch.extra=true,v=>v.batch.fuelRecord.sources[0].fuel='Gazole',v=>v.batch.fuelRecord.expiry=time,v=>v.batch.fuelRecord.sources[0].expiresAt=time,v=>v.current.energyDraft.mode='explicit-inventory-value'];for(const mutate of mutations){const value=setup();mutate(value);let calls=0;await assert.rejects(prepareFuelJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0,mutate.toString());}});
test('minimum mode never discards another purchase or accepts detached draft assumptions',async()=>{for(const mutation of [v=>v.current.energyDraft.stops[0].offers=[{id:'old'}],v=>v.current.energyDraft.stops[0].pointIdentity='other',v=>v.current.energyDraft.capacity='54']){const value=setup({stops:[pause('locked',2.5)]});mutation(value);let calls=0;await assert.rejects(prepareFuelJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);}});
test('original deadlines clamp all proposals and starts are paced without rate searches',async()=>{const value=setup();value.current.sourceExpiry=iso(45000);let clock=time;const starts=[],waits=[];const plans=await prepareFuelJourneys(value.current,value.batch,{route:async request=>{starts.push(clock);return road(request,starts.length,[50000,150000]);},now:()=>clock,wait:async ms=>{waits.push(ms);clock+=ms;}});assert.deepEqual(starts,[time,time+1000]);assert.deepEqual(waits,[1000]);assert.ok(plans.every(plan=>plan.expiry===time+45000));});
test('late edit abort expiry provider failures or malformed roads publish no partial proposals',async()=>{for(const mode of ['edit','input','abort','expiry','failed','source','order']){const value=setup(),controller=new AbortController();let calls=0,clock=time;await assert.rejects(prepareFuelJourneys(value.current,value.batch,{route:async request=>{calls++;const result=road(request,calls,[50000,150000]);if(calls===2){if(mode==='edit')value.current.settings.preferences.totalBudgetCents++;if(mode==='input')value.batch.extraCostCents=0;if(mode==='abort')controller.abort();if(mode==='expiry')clock+=600000;if(mode==='failed')throw new Error('offline');if(mode==='source')result.source.url='https://different.example/';if(mode==='order')result.routes[0].geometry.coordinates.reverse();}return result;},now:()=>clock,wait:async()=>{},signal:controller.signal}));assert.equal(calls,2);}});
test('cancel or batch change while pacing prevents second query',async()=>{for(const mode of ['abort','changed']){const value=setup(),controller=new AbortController();let calls=0;await assert.rejects(prepareFuelJourneys(value.current,value.batch,{route:async request=>{calls++;return road(request,1,[50000,150000]);},now:()=>time,wait:async()=>{if(mode==='abort')controller.abort();else value.batch.stationIds.pop();},signal:controller.signal}));assert.equal(calls,1);}});
test('expired incompatible or excess retained alternatives fail before routes',async()=>{for(const mode of ['expiry','incompatible','count']){const value=setup(),base=captureItineraryPlan(value.current,{},[],{now:time});value.batch.existingPlans=mode==='count'?[base,base]:[{...structuredClone(base),expiry:mode==='expiry'?time:base.expiry}];if(mode==='incompatible')value.batch.existingPlans[0].journey.energy.vehicle.initialMilliUnits++;let calls=0;await assert.rejects(prepareFuelJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);}});

test('selected stay quote and existing fuel price retain their earliest original deadlines',async()=>{
 const locked={id:'hotel',point:point('reserved hotel',2.7),kind:'stay',reservation:'confirmed',checkin:'2026-10-03',checkout:'2026-10-04',party,phone:'+33123456789',sourceUrl:'https://example.com/hotel'};
 const value=setup({stops:[locked]});value.current.energyDraft.stops[0].rest='480';
 const quote={quoteToken:'h'.repeat(32),hotelId:'hotel',offerId:'room',childAges:[],guestNationality:'FR'},option={key:'selected-hotel',stopId:'hotel',name:'TEST ONLY reserved hotel',room:'Room',expiry:time+30000,quote};
 value.batch.hotelOptions=[option];value.current.staySelections={hotel:option.key};
 value.current.journey=journeyRequestFromDraft(value.current.snapshot,'petrol',value.current.snapshot.stops,value.current.energyDraft,{...value.current.settings,schedule:value.current.schedule,stops:value.current.snapshot.stops});value.current.journey.energy.routeIds=['base-road'];
 let plans=await prepareFuelJourneys(value.current,value.batch,deps(async request=>road(request,1,[50000,50000,100000])));
 for(const plan of plans){assert.equal(plan.expiry,time+30000);assert.deepEqual(plan.stays,[{stopId:'hotel',quote}]);assert.deepEqual(plan.snapshot.stops[1],locked);assert.equal(plan.journey.context.restSeconds[1].seconds,28800);}
 const fuel=setup({stops:[pause('old-fuel',2.6)]});fuel.batch.purchaseMode='finite-declared';fuel.batch.purchaseMilliUnits=12000;
 const oldSource={...structuredClone(fuel.batch.fuelRecord.sources[0]),stationId:'original-station',point:structuredClone(fuel.current.snapshot.stops[0].point),stopKind:'break',expiresAt:time+20000};
 fuel.current.energyDraft.stops[0].offers=[{id:'old-reported',quantity:'2',from:'',duration:'3',price:'',sourceMode:'reported',compatible:true,extraCost:'0',fuelSource:oldSource}];fuel.current.fuelExpiry=iso(20000);
 fuel.current.journey=journeyRequestFromDraft(fuel.current.snapshot,'petrol',fuel.current.snapshot.stops,fuel.current.energyDraft,{...fuel.current.settings,schedule:fuel.current.schedule,stops:fuel.current.snapshot.stops});fuel.current.journey.energy.routeIds=['base-road'];
 plans=await prepareFuelJourneys(fuel.current,fuel.batch,deps(async request=>road(request,1,[50000,50000,100000])));
 for(const plan of plans){assert.equal(plan.expiry,time+20000);assert.equal(plan.journey.energy.fuelPrices.length,2);assert.deepEqual(plan.energyDraft.stops[1],fuel.current.energyDraft.stops[0]);}
});

test('fresh source-bound service rounds reported pump cents and never claims incomplete trip budget fit',async()=>{
 const {createEnergyTripService}=await import('../server/energy-trip.mjs');
 const value=setup();value.batch.stationIds=['station-1'];value.batch.extraCostCents=123;
 const [plan]=await prepareFuelJourneys(value.current,value.batch,deps(async request=>road(request,1,[50001,150001])));
 const snapshot=plan.snapshot,request={origin:snapshot.origin,destination:snapshot.destination,waypoints:snapshot.result.waypoints};
 const service=createEnergyTripService({now:()=>time,getRouteEntry:()=>({request,routes:snapshot.result.routes,result:snapshot.result,expiresAt:plan.expiry}),resolveFuelPrice:selection=>({status:'ready',stationId:selection.stationId,fuel:selection.fuel,priceMilliEurosPerLitre:1999,observedAt:iso(-10000),fetchedAt:iso(0),quoteExpiresAt:iso(600000),source:{url:FUEL_ENERGY_SOURCE}})});
 const result=service.energyTrip(plan.journey.energy),quantity=9002,pump=Math.floor((quantity*1999+5000)/10000);
 assert.equal(plan.journey.energy.stops[0].energyOffers[0].purchaseMilliUnits,quantity);
 assert.equal(result.plans[0].terminalMilliUnits,5000);assert.equal(result.fuelPrices[0].pumpCostCents,pump);assert.equal(result.plans[0].knownSubtotalCents,pump+123);assert.equal(result.plans[0].totalTripCostCents,null);assert.equal(result.budget.status,'unverified');assert.equal(result.recommendedPlanId,null);
 value.batch.extraCostCents=null;const [unknown]=await prepareFuelJourneys(value.current,value.batch,deps(async req=>road(req,1,[50001,150001])));
 const unavailable=service.energyTrip(unknown.journey.energy);assert.equal(unavailable.plans[0].knownSubtotalCents,pump);assert.equal(unavailable.plans[0].cashCostCents,null);assert.ok(unavailable.plans[0].unknownComponents.some(component=>component.includes('extra')));
});

test('pure minimum input bounds cannot manufacture stock from negative, fractional or sparse legs',()=>{
 for(const patch of [{stationStopIndex:-1},{stationStopIndex:1},{legs:[{distanceMeters:-1},{distanceMeters:1}]},{legs:[{distanceMeters:1.5},{distanceMeters:1}]},{legs:[{distanceMeters:50000001},{distanceMeters:1}]},{vehicle:{...vehicle,initialMilliUnits:56000}},{vehicle:{...vehicle,kind:'ev'}},{terminal:{...terminal,minimumMilliUnits:56000}}])assert.throws(()=>minimumFuelPurchase({vehicle,terminal,legs:[{distanceMeters:50000},{distanceMeters:150000}],stationStopIndex:0,...patch}));
 const sparse=[{distanceMeters:50000},{distanceMeters:150000}];delete sparse[0];assert.throws(()=>minimumFuelPurchase({vehicle,terminal,legs:sparse,stationStopIndex:0}));
});

test('three selected stations consume only three paced routes and remain detached from route callbacks',async()=>{
 const value=setup();value.batch.stationIds.push('station-3');let clock=time;const starts=[];
 const plans=await prepareFuelJourneys(value.current,value.batch,{route:async request=>{starts.push(clock);const result=road(request,starts.length,[50000,150000]);request.origin.label='callback mutation';return result;},now:()=>clock,wait:async ms=>{clock+=ms;}});
 assert.equal(plans.length,3);assert.deepEqual(starts,[time,time+1000,time+2000]);assert.ok(plans.every(plan=>plan.snapshot.origin.label==='TEST ONLY origin'));assert.equal(value.current.snapshot.origin.label,'TEST ONLY origin');
 const oldPoint=structuredClone(plans[0].snapshot.stops[0].point);value.batch.fuelRecord.sources[0].point.label='later source edit';assert.deepEqual(plans[0].snapshot.stops[0].point,oldPoint);
});

test('optional source fees keep cent precision, including declared zero, without counting service as rest',async()=>{
 for(const extraCostCents of [0,1,123,1000000000]){
  const value=setup();value.batch.stationIds=['station-1'];value.batch.serviceMinutes=60;value.batch.breakMinutes=0;value.batch.extraCostCents=extraCostCents;
  const [plan]=await prepareFuelJourneys(value.current,value.batch,deps(async request=>road(request,1,[50000,150000])));
  assert.equal(plan.journey.energy.fuelPrices[0].extraCostCents,extraCostCents);assert.equal(plan.journey.energy.stops[0].energyOffers[0].durationSeconds,3600);assert.equal(plan.journey.context.restSeconds[0].seconds,0);assert.deepEqual(plan.journey.energy.stops[0].costs,[{id:'other-stop',cents:0}]);
 }
});


async function pairedAssessment(request,snapshot,{prices=[1999,1999],expiry=time+600000}={}){
 const {createEnergyTripService}=await import('../server/energy-trip.mjs');
 const service=createEnergyTripService({now:()=>time,getRouteEntry:()=>({request:{origin:snapshot.origin,destination:snapshot.destination,waypoints:snapshot.result.waypoints},routes:snapshot.result.routes,result:snapshot.result,expiresAt:time+900000}),resolveFuelPrice:selection=>({status:'ready',stationId:selection.stationId,fuel:selection.fuel,priceMilliEurosPerLitre:prices[request.fuelPrices.findIndex(row=>row.stationId===selection.stationId)],observedAt:iso(-10000),fetchedAt:iso(0),quoteExpiresAt:new Date(expiry).toISOString(),source:{url:FUEL_ENERGY_SOURCE}})});
 return service.fuelPurchasePlan(request);
}

test('paired source stops prepare one exact split in click order and preserve two retained plans',async()=>{
 const value=setup(),before=structuredClone(value);value.batch.purchaseMode='two-stop-split';value.batch.stationIds.reverse();
 const base=captureItineraryPlan(value.current,{},[],{now:time});value.batch.existingPlans=[{...base,id:'existing-a'},{...base,id:'existing-b'}];
 let roads=0,assessments=0,snapshot;
 const plans=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{roads++;snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,100000,150000])};return snapshot.result;}),planFuelPurchases:async(request,{signal})=>{assert.equal(signal,undefined);assessments++;assert.equal(request.fuelPrices.length,2);assert.ok(request.stops.every(stop=>stop.energyRequired&&stop.energyOffers[0].purchaseMilliUnits===1));return pairedAssessment(request,snapshot);}});
 assert.equal(roads,1);assert.equal(assessments,1);assert.equal(plans.length,1);
 const plan=plans[0];assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>row.stationId),['station-2','station-1']);
 assert.deepEqual(plan.journey.energy.stops.map(row=>row.energyOffers[0].purchaseMilliUnits),[5002,11998]);
 assert.ok(plan.journey.energy.stops.every(row=>row.energyOffers[0].costCents===null));assert.equal(plan.expiry,time+600000);
 assert.deepEqual(value.current,before.current);assert.equal(value.batch.stationIds[0],'station-2');assert.equal(itineraryComparisonRequest([...value.batch.existingPlans,plan],{now:time}).candidates.length,3);
});

test('paired pricing uses private prices and clamps assessment deadline before final capture',async()=>{
 const value=setup({stops:[pause('locked',2.5)]});value.batch.purchaseMode='two-stop-split';value.batch.extraCostCents=123;let snapshot;
 const [plan]=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,100000,50000,100000])};return snapshot.result;}),planFuelPurchases:async request=>pairedAssessment(request,snapshot,{prices:[1800,2100],expiry:time+30000})});
 assert.equal(plan.expiry,time+30000);assert.deepEqual(plan.snapshot.stops[2],value.current.snapshot.stops[0]);assert.deepEqual(plan.energyDraft.stops[2],value.current.energyDraft.stops[0]);
 assert.ok(plan.journey.energy.stops.slice(0,2).every(stop=>stop.energyOffers[0].durationSeconds===300));assert.deepEqual(plan.journey.context.restSeconds.slice(0,2).map(row=>row.seconds),[900,900]);
 assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>row.extraCostCents),[123,123]);assert.notEqual(plan.journey.energy.stops[0].energyOffers[0].purchaseMilliUnits,5002);
});

test('paired eligibility refuses wrong count, explicit quantity, extra offers or insufficient stop slots before work',async()=>{
 for(const mutate of [v=>v.batch.stationIds.pop(),v=>v.batch.stationIds.push('station-3'),v=>v.batch.purchaseMilliUnits=1000,v=>v.current.energyDraft.mode='explicit-inventory-value',v=>v.current.energyDraft.stops[0].offers=[{id:'old'}]]){
  const value=setup({stops:[pause('locked',2.5)]});value.batch.purchaseMode='two-stop-split';mutate(value);let work=0;
  await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async()=>{work++;}),planFuelPurchases:async()=>{work++;}}));assert.equal(work,0);
 }
 const value=setup({stops:Array.from({length:7},(_,i)=>pause('old-'+i,2.6+i*.01))});value.batch.purchaseMode='two-stop-split';let work=0;
 await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async()=>{work++;}),planFuelPurchases:async()=>{work++;}}));assert.equal(work,0);
});

test('paired response binding rejects unavailable, wrong profile, source order, costs, quantities and expiry',async()=>{
 const mutations=[r=>r.status='unavailable',r=>r.quoteToken='x'.repeat(32),r=>r.routeId='wrong',r=>r.vehicle.initialMilliUnits++,r=>r.terminal.minimumMilliUnits++,r=>r.purchases.reverse(),r=>r.purchases[0].purchaseMilliUnits++,r=>r.fuelPrices[0].stationId='wrong',r=>r.fuelPrices[0].pumpCostCents++,r=>r.totalPumpCostCents++,r=>r.terminalMilliUnits++,r=>r.search.complete=false,r=>r.quoteExpiresAt=iso(600001),r=>r.assessedAt=iso(1),r=>r.fuelPrices[0].quoteExpiresAt=iso(900000),r=>r.fuelPrices[0].observedAt=iso(-9999),r=>r.purchases.pop(),r=>r.payableQuote=true];
 for(const mutate of mutations){const value=setup();value.batch.purchaseMode='two-stop-split';let snapshot;
 await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,100000,150000])};return snapshot.result;}),planFuelPurchases:async request=>{const result=await pairedAssessment(request,snapshot);mutate(result);return result;}}),undefined,mutate.toString());
 }
});

test('both async paired stages reject cancellation, edits and expired sources without partial publication',async()=>{
 for(const stage of ['road','assessment'])for(const reason of ['abort','input','context','expiry']){const value=setup(),controller=new AbortController();value.batch.purchaseMode='two-stop-split';let clock=time,snapshot,assessments=0;const change=()=>{if(reason==='abort')controller.abort();if(reason==='input')value.batch.stationIds.reverse();if(reason==='context')value.current.settings.preferences.totalBudgetCents++;if(reason==='expiry')clock=time+600000;};
 await assert.rejects(prepareFuelJourneys(value.current,value.batch,{route:async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,100000,150000])};if(stage==='road')change();return snapshot.result;},planFuelPurchases:async request=>{assessments++;const response=await pairedAssessment(request,snapshot);change();return response;},now:()=>clock,wait:async()=>{},signal:controller.signal}));assert.equal(assessments,stage==='road'?0:1);
 }
});


test('paired source planning cannot extend a shorter original trip deadline',async()=>{
 const value=setup();value.batch.purchaseMode='two-stop-split';value.current.sourceExpiry=iso(15000);let snapshot;
 const [plan]=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,100000,150000])};return snapshot.result;}),planFuelPurchases:request=>pairedAssessment(request,snapshot)});
 assert.equal(plan.expiry,time+15000);
});


function multiSetup({stops=[],count=3}={}){
 const value=setup({stops});value.batch.purchaseMode='multi-stop-split';
 const template=value.batch.fuelRecord.sources[0];
 value.batch.fuelRecord.sources=Array.from({length:count},(_,i)=>({...structuredClone(template),stationId:'station-'+(i+1),point:point('station '+(i+1),2.11+i*.02)}));
 value.batch.stationIds=value.batch.fuelRecord.sources.map(row=>row.stationId);return value;
}

test('three mandatory fuel purchases cover a road beyond two tank ranges in chosen order',async()=>{
 const value=multiSetup();value.batch.stationIds.reverse();value.batch.extraCostCents=0;
 const before=structuredClone(value.current),base=captureItineraryPlan(value.current,{},[],{now:time});value.batch.existingPlans=[{...base,id:'retained-a'},{...base,id:'retained-b'}];
 let roads=0,assessments=0,snapshot;
 const [plan]=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{roads++;snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,600000,600000,600000])};return snapshot.result;}),planFuelPurchases:async request=>{assessments++;assert.equal(request.fuelPrices.length,3);return pairedAssessment(request,snapshot,{prices:[2000,2000,2000]});}});
 assert.equal(roads,1);assert.equal(assessments,1);assert.deepEqual(value.current,before);
 assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>row.stationId),['station-3','station-2','station-1']);
 // Three individually rounded transactions save one cent; the first feasible
 // lexicographic split reaching the 28199-cent lower bound is exact to the mL.
 assert.deepEqual(plan.journey.energy.stops.map(row=>row.energyOffers[0].purchaseMilliUnits),[45001,48002,47997]);
 assert.equal(itineraryComparisonRequest([...value.batch.existingPlans,plan],{now:time}).candidates.length,3);
 const assessment=optimizeEnergyItinerary({version:1,vehicle:plan.journey.energy.vehicle,terminal:plan.journey.energy.terminal,ranking:plan.journey.energy.ranking,candidates:[{id:plan.snapshot.selectedRouteId,legs:plan.snapshot.result.routes[0].legs,routeCosts:[],stops:plan.journey.energy.stops.map(({point:unused,...stop})=>({...stop,energyOffers:stop.energyOffers.map(offer=>({...offer,costCents:Math.floor((offer.purchaseMilliUnits*2000+5000)/10000),unknownComponents:[]}))}))}]});
 assert.equal(assessment.plans[0].terminalMilliUnits,5000);
});

test('multi-stop split preserves existing reservations, windows and per-source fees in one proposal',async()=>{
 const locked={id:'locked',point:point('reserved hotel',2.5),kind:'stay',reservation:'confirmed',checkin:'2026-10-03',checkout:'2026-10-04',party,phone:'+33123456789',sourceUrl:'https://example.com/hotel'};
 const value=multiSetup({stops:[locked]});value.batch.insertionAfterStop='locked';value.batch.extraCostCents=123;value.current.sourceExpiry=iso(15000);
 const quote={quoteToken:'h'.repeat(32),hotelId:'hotel',offerId:'room',childAges:[],guestNationality:'FR'},option={key:'selected-hotel',stopId:'locked',name:'TEST ONLY reserved hotel',room:'Room',expiry:time+30000,quote};
 value.batch.hotelOptions=[option];value.current.staySelections={locked:option.key};let snapshot;
 const [plan]=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[10000,10000,100000,100000,100000])};return snapshot.result;}),planFuelPurchases:request=>pairedAssessment(request,snapshot,{prices:[2000,2000,2000]})});
 assert.deepEqual(plan.snapshot.stops[0],value.current.snapshot.stops[0]);assert.deepEqual(plan.energyDraft.stops[0],value.current.energyDraft.stops[0]);assert.deepEqual(plan.schedule.stops[0],value.current.schedule.stops[0]);
 assert.deepEqual(plan.energyDraft.destinationWindow,value.current.energyDraft.destinationWindow);assert.equal(plan.expiry,time+15000);assert.deepEqual(plan.stays,[{stopId:'locked',quote}]);
 assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>row.extraCostCents),[123,123,123]);
 assert.deepEqual(plan.journey.context.restSeconds.slice(1).map(row=>row.seconds),[900,900,900]);
 assert.ok(plan.journey.energy.stops.slice(1).every(stop=>stop.energyOffers[0].durationSeconds===300));
});

test('multi-stop quantities support two through eight sources with the existing eight-stop bound',async()=>{
 for(const count of [2,8]){
  const value=multiSetup({count});value.current.energyDraft.initial='5.4';value.current.journey=journeyRequestFromDraft(value.current.snapshot,'petrol',[],value.current.energyDraft,{...value.current.settings,schedule:value.current.schedule,stops:[]});value.current.journey.energy.routeIds=['base-road'];let snapshot;
  const [plan]=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,Array(count+1).fill(5000))};return snapshot.result;}),planFuelPurchases:request=>pairedAssessment(request,snapshot,{prices:Array(count).fill(2000)})});
  assert.equal(plan.snapshot.stops.length,count);assert.equal(plan.journey.energy.fuelPrices.length,count);assert.ok(plan.journey.energy.stops.every(stop=>stop.energyOffers[0].purchaseMilliUnits>0));
  assert.equal(plan.journey.energy.stops.reduce((sum,stop)=>sum+stop.energyOffers[0].purchaseMilliUnits,0),400*count);
 }
 for(const value of [multiSetup({count:1}),multiSetup({count:9}),multiSetup({count:8,stops:[pause('locked',2.5)]})]){
  let work=0;await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async()=>{work++;}),planFuelPurchases:async()=>{work++;}}));assert.equal(work,0);
 }
});

test('multi-stop private-price binding rejects partial, reordered, forged or incomplete assessments',async()=>{
 const mutations=[r=>r.pricingScope='selected-two-stop-reported-pump-estimate',r=>r.purchases.pop(),r=>r.fuelPrices.pop(),r=>r.purchases.reverse(),r=>r.fuelPrices.reverse(),r=>r.purchases[2].purchaseMilliUnits++,r=>r.fuelPrices[2].observedAt=iso(-9999),r=>r.search.complete=false,r=>r.totalPumpCostCents++,r=>r.unknown='extra',r=>{const quantities=[5005,7995,8000];r.purchases.forEach((row,index)=>{row.purchaseMilliUnits=quantities[index];row.pumpCostCents=quantities[index]/5;r.fuelPrices[index].purchaseMilliUnits=quantities[index];r.fuelPrices[index].pumpCostCents=row.pumpCostCents;r.fuelPrices[index].costCents=row.pumpCostCents;});r.totalPumpCostCents=4200;}];
 for(const mutate of mutations){const value=multiSetup();let snapshot;await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,100000,100000,100000])};return snapshot.result;}),planFuelPurchases:async request=>{const response=await pairedAssessment(request,snapshot,{prices:[2000,2000,2000]});mutate(response);return response;}}));}
});

test('multi-stop source assessment remains atomic across both awaited stages',async()=>{
 for(const stage of ['road','assessment'])for(const reason of ['abort','order','context','expiry']){
  const value=multiSetup(),controller=new AbortController(),before=structuredClone(value.current);let clock=time,snapshot,assessments=0;
  const change=()=>{if(reason==='abort')controller.abort();if(reason==='order')value.batch.stationIds.reverse();if(reason==='context')value.current.settings.preferences.totalBudgetCents++;if(reason==='expiry')clock=time+600000;};
  await assert.rejects(prepareFuelJourneys(value.current,value.batch,{route:async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,100000,100000,100000])};if(stage==='road')change();return snapshot.result;},planFuelPurchases:async request=>{assessments++;const response=await pairedAssessment(request,snapshot,{prices:[2000,2000,2000]});change();return response;},now:()=>clock,wait:async()=>{},signal:controller.signal}),new RegExp(reason==='abort'?'cancelled':reason==='expiry'?'expired':'changed'));
  assert.equal(assessments,stage==='road'?0:1);if(reason!=='context')assert.deepEqual(value.current,before);
 }
});

test('multi-stop search limits are surfaced without retaining an incomplete proposal',async()=>{
 const value=multiSetup(),before=structuredClone(value.current);let assessments=0;
 await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async request=>road(request,1,[50000,100000,100000,100000])),planFuelPurchases:async()=>{assessments++;return {status:'unavailable',reason:'search-limit',payableQuote:false,fullProductReady:false};}}),/searchLimit/);
 assert.equal(assessments,1);assert.deepEqual(value.current,before);
});

function interleavedSetup(){
 const stays=[0,1].map(index=>({id:'night-'+(index+1),point:point('hotel '+(index+1),2.5+index*.1),kind:'stay',reservation:index===0?'confirmed':'planned',checkin:'2026-10-0'+(3+index),checkout:'2026-10-0'+(4+index),party,phone:'+33123456789',sourceUrl:'https://example.com/hotel/'+index}));
 const value=multiSetup({stops:stays});value.batch.extraCostCents=123;value.current.sourceExpiry=iso(15000);
 value.batch.stationInsertions=value.batch.stationIds.map((stationId,index)=>({stationId,beforeStopId:stays[index]?.id??null}));
 value.batch.hotelOptions=stays.map((stop,index)=>({key:'selected-'+stop.id,stopId:stop.id,name:stop.point.label,room:'Room',expiry:time+30000+index*1000,quote:{quoteToken:String(index).repeat(32),hotelId:stop.id,offerId:'room',childAges:[],guestNationality:'FR'}}));
 value.current.staySelections=Object.fromEntries(value.batch.hotelOptions.map(option=>[option.stopId,option.key]));
 value.current.schedule.stops[1].nextDepartureLocal='2026-10-05T09:00';
 value.current.energyDraft.stops.forEach((row,index)=>{row.window={required:true,earliest:'2026-10-0'+(3+index)+'T12:00',latest:'2026-10-0'+(3+index)+'T22:00',allowWait:true,open:true};});
 value.current.journey=journeyRequestFromDraft(value.current.snapshot,'petrol',stays,value.current.energyDraft,{...value.current.settings,schedule:value.current.schedule,stops:stays});value.current.journey.energy.routeIds=['base-road'];return value;
}

test('explicit three-station gaps preserve two nights and bind one whole-road assessment by stable stop IDs',async()=>{
 const value=interleavedSetup(),before=structuredClone(value);let roads=0,assessments=0,snapshot;
 const [plan]=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{roads++;assert.deepEqual(request.waypoints.map(row=>row.label),['TEST ONLY station 1','TEST ONLY hotel 1','TEST ONLY station 2','TEST ONLY hotel 2','TEST ONLY station 3']);snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,50000,50000,50000,50000,50000])};return snapshot.result;}),planFuelPurchases:async request=>{assessments++;assert.deepEqual(request.fuelPrices.map(row=>request.stops.findIndex(stop=>stop.id===row.stopId)),[0,2,4]);return pairedAssessment(request,snapshot,{prices:[2000,1900,2100]});}});
 assert.equal(roads,1);assert.equal(assessments,1);assert.deepEqual(value,before);assert.equal(plan.expiry,time+15000);
 for(const [oldIndex,newIndex] of [[0,1],[1,3]]){assert.deepEqual(plan.snapshot.stops[newIndex],before.current.snapshot.stops[oldIndex]);assert.deepEqual(plan.schedule.stops[newIndex],before.current.schedule.stops[oldIndex]);assert.deepEqual(plan.energyDraft.stops[newIndex],before.current.energyDraft.stops[oldIndex]);}
 assert.deepEqual(plan.stays,value.batch.hotelOptions.map(option=>({stopId:option.stopId,quote:option.quote})));
 assert.deepEqual(plan.energyDraft.destinationWindow,value.current.energyDraft.destinationWindow);assert.deepEqual(plan.settings,value.current.settings);
 assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>row.stationId),value.batch.stationIds);assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>row.extraCostCents),[123,123,123]);
 for(const index of [0,2,4]){assert.equal(plan.schedule.stops[index].activitySeconds,300);assert.equal(plan.schedule.stops[index].breakMinutes,15);assert.equal(plan.journey.context.restSeconds[index].seconds,900);assert.equal(plan.energyDraft.stops[index].pointVersion,4);assert.equal(plan.energyDraft.stops[index].pointIdentity,JSON.stringify(plan.snapshot.stops[index].point));assert.ok(plan.journey.energy.stops[index].energyOffers[0].purchaseMilliUnits>0);}
 assert.equal(plan.journey.energy.stops.reduce((sum,row)=>sum+(row.energyOffers[0]?.purchaseMilliUnits??0),0),17000);
});

test('gap placement accepts repeated gaps and ordered endpoint insertion for paired modes',async()=>{
 for(const mode of ['two-stop-split','multi-stop-split']){const value=interleavedSetup();value.batch.purchaseMode=mode;value.batch.stationIds=value.batch.stationIds.slice(0,2);value.batch.stationInsertions=value.batch.stationIds.map(stationId=>({stationId,beforeStopId:null}));let snapshot;
 const [plan]=await prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[10000,10000,10000,100000,100000])};return snapshot.result;}),planFuelPurchases:request=>pairedAssessment(request,snapshot)});
 assert.deepEqual(plan.snapshot.stops.slice(0,2),value.current.snapshot.stops);assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>plan.snapshot.stops.findIndex(stop=>stop.id===row.stopId)),[2,3]);}
});

test('malformed, reordered, nonmonotonic or single-mode station gaps reject before either query',async()=>{
 const mutations=[v=>v.batch.stationInsertions.pop(),v=>v.batch.stationInsertions.reverse(),v=>v.batch.stationInsertions[0].stationId='absent',v=>v.batch.stationInsertions[0].beforeStopId='absent',v=>v.batch.stationInsertions[0].extra=true,v=>delete v.batch.stationInsertions[0].beforeStopId,v=>delete v.batch.stationInsertions[1],v=>v.batch.stationInsertions.extra=true,v=>v.batch.stationInsertions=null,v=>v.batch.insertionAfterStop='night-1',v=>{v.batch.stationInsertions[0].beforeStopId='night-2';v.batch.stationInsertions[1].beforeStopId='night-1';},v=>v.batch.stationInsertions[0].beforeStopId=null,v=>v.batch.purchaseMode='minimum-terminal',v=>{v.batch.purchaseMode='finite-declared';v.batch.purchaseMilliUnits=12000;}];
 for(const mutate of mutations){const value=interleavedSetup();mutate(value);let queries=0;await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async()=>{queries++;}),planFuelPurchases:async()=>{queries++;}}));assert.equal(queries,0,mutate.toString());}
});

test('interleaved refill plans cancel or reject edited placements after either awaited stage',async()=>{
 for(const stage of ['road','assessment'])for(const reason of ['abort','placement']){const value=interleavedSetup(),before=structuredClone(value.current),controller=new AbortController();let snapshot,assessments=0;const change=()=>{if(reason==='abort')controller.abort();else value.batch.stationInsertions[1].beforeStopId=null;};
 await assert.rejects(prepareFuelJourneys(value.current,value.batch,{...deps(async request=>{snapshot={origin:request.origin,destination:request.destination,result:road(request,1,[50000,50000,50000,50000,50000,50000])};if(stage==='road')change();return snapshot.result;}),planFuelPurchases:async request=>{assessments++;const response=await pairedAssessment(request,snapshot,{prices:[2000,1900,2100]});change();return response;},signal:controller.signal}),new RegExp(reason==='abort'?'cancelled':'changed'));
 assert.equal(assessments,stage==='road'?0:1);assert.deepEqual(value.current,before);}
});
