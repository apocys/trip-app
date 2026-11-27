import {IGN_ROUTE_SOURCE} from '../public/ign-route-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnergyTripService} from '../server/energy-trip.mjs';
import {RequestError} from '../shared/planner.mjs';
import {ROUTE_SOURCE,TOMTOM_ROUTE_SOURCE} from '../server/geography.mjs';

// Synthetic source snapshots exercise binding only; they are TEST ONLY, never
// registered as live road evidence and never call a provider or account.
const CLOCK=Date.parse('2026-10-01T12:00:00Z'),TOKEN='T'.repeat(32);
const original={origin:{label:'TEST ONLY Tour Eiffel',coordinates:[2.29424,48.858264]},destination:{label:'TEST ONLY Place Concorde',coordinates:[2.321554,48.867063]},waypoints:[{label:'TEST ONLY Arc de Triomphe',coordinates:[2.295057,48.87379]}]};
const road=(request=original,id='route-test-only')=>({id,distanceMeters:40000,durationSeconds:2400,legs:[{distanceMeters:20000,durationSeconds:1200},{distanceMeters:20000,durationSeconds:1200}],geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(point=>point.coordinates)},tolls:{status:'ready',costCents:0}});
function fixture(request=original,routes=[road(request)]) {
  let time=CLOCK,lookups=0;
  const entry={request:structuredClone(request),routes:structuredClone(routes),result:{status:'ready',...structuredClone(request),routes:structuredClone(routes),source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(CLOCK).toISOString()},expiresAt:CLOCK+900000};
  const input={quoteToken:TOKEN,routeIds:routes.map(route=>route.id),vehicle:{kind:'petrol',capacityMilliUnits:10000,initialMilliUnits:3000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:10000},stops:request.waypoints.map((point,index)=>({id:`stop-${index}`,point:structuredClone(point),elapsedSeconds:300,costs:[{id:'stay',cents:5000}],energyRequired:true,energyOffers:[{id:'refill',purchaseMilliUnits:5000,fromMilliUnits:null,durationSeconds:120,costCents:1000,unknownComponents:[]}]})),terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}};
  const service=createEnergyTripService({now:()=>time,getRouteEntry:value=>{lookups++;assert.equal(value.quoteToken,TOKEN);return entry;}});
  return {service,input,entry,setClock:value=>{time=value;},lookups:()=>lookups};
}
const invalid=operation=>assert.throws(operation,error=>error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST');
function replaceRoad(current,change) {
  const value=change(structuredClone(current.entry.routes[0]));
  current.entry.routes[0]=value;current.entry.result.routes[0]=structuredClone(value);
}

test('source-bound finite refills preserve exact energy, addresses and unknown whole-trip costs',()=>{
  const {service,input,entry,lookups}=fixture(),before=structuredClone({input,entry});
  const result=service.energyTrip(input);
  assert.equal(result.status,'ready');assert.equal(result.plans.length,1);
  const plan=result.plans[0];
  assert.equal(plan.candidateId,input.routeIds[0]);assert.equal(plan.actions[0].stopId,'stop-0');assert.equal(plan.actions[0].stopLabel,original.waypoints[0].label);
  assert.equal(plan.actions[0].purchaseMilliUnits,5000);assert.equal(plan.actions[0].fromMilliUnits,1000);assert.equal(plan.actions[0].toMilliUnits,6000);
  assert.equal(plan.terminalMilliUnits,4000);assert.equal(plan.knownSubtotalCents,6000);
  assert.equal(plan.cashCostCents,6000);assert.equal(plan.energyAndDeclaredStopCostCents,6000);assert.equal(plan.totalTripCostCents,null);assert.deepEqual(plan.unknownComponents,[]);
  assert.equal(result.totalTripCostCents,null);assert.equal(result.fullProductReady,false);assert.equal(result.completeComparable,true);assert.equal(result.recommendedPlanId,plan.planId);assert.equal(result.cheapestPlanId,plan.planId);
  assert.equal(result.energyDataMode,'user-assumptions');assert.equal(result.roadDataMode,'provider-reference');assert.equal(result.pricingScope,'energy-and-declared-stop-assumptions');assert.equal(result.recommendationScope,'energy-and-declared-stop-assumptions-only');assert.deepEqual(result.excludedCostComponents,['tolls','parking','meals']);
  assert.equal(result.roads[0].originLabel,original.origin.label);assert.equal(result.routeSource.url,ROUTE_SOURCE.url);
  const serialized=JSON.stringify(result);assert.ok(!serialized.includes(TOKEN));assert.ok(!serialized.includes('coordinates'));assert.ok(!serialized.includes('geometry'));assert.ok(!serialized.includes('quoteToken'));
  assert.equal(lookups(),1);assert.deepEqual({input,entry},before);
});

test('EV offers are exact inventory points; unknown costs retain feasibility without becoming free',()=>{
  const current=fixture();current.input.vehicle.kind='ev';current.input.stops[0].energyOffers[0].fromMilliUnits=1000;current.input.stops[0].energyOffers[0].costCents=null;current.input.stops[0].energyOffers[0].unknownComponents=['availability'];
  const result=current.service.energyTrip(current.input);assert.equal(result.status,'ready');assert.equal(result.plans.length,1);assert.equal(result.plans[0].actions[0].costCents,null);assert.equal(result.plans[0].knownSubtotalCents,5000);assert.equal(result.recommendedPlanId,null);assert.ok(result.plans[0].unknownComponents.some(value=>value.includes('availability')));
  current.input.stops[0].energyOffers[0].fromMilliUnits=1001;
  const blocked=current.service.energyTrip(current.input);assert.equal(blocked.status,'no-feasible');assert.equal(blocked.plans.length,0);assert.equal(blocked.cheapestPlanId,null);
});

test('zero-waypoint roads alone can use empty-legs provider totals',()=>{
  const request={...original,waypoints:[]},direct={...road(request),legs:[]},current=fixture(request,[direct]);current.input.vehicle.initialMilliUnits=8000;
  const result=current.service.energyTrip(current.input);assert.equal(result.status,'ready');assert.equal(result.plans[0].legs.length,1);assert.equal(result.plans[0].legs[0].distanceMeters,40000);assert.equal(result.plans[0].actions.length,0);
  const broken=fixture();replaceRoad(broken,value=>({...value,legs:[]}));invalid(()=>broken.service.energyTrip(broken.input));
  replaceRoad(current,value=>{const copy={...value};delete copy.legs;return copy;});invalid(()=>current.service.energyTrip(current.input));
});

test('strict top-level and sidecar requests reject credentials, tariffs, coordinates and excess bounds before source lookup',()=>{
  const current=fixture();
  for(const patch of [{quoteToken:'secret'},{routeIds:[]},{routeIds:['route-test-only','route-test-only']},{routeIds:['a','b','c','d']},{routeIds:['route unsafe']},{geometry:{}},{gps:{}},{tariff:{}},{stops:Array.from({length:9},(_,index)=>({...current.input.stops[0],id:`stop-${index}`}))},{stops:[{...current.input.stops[0],offerToken:'secret'}]},{stops:[{...current.input.stops[0],point:{...original.waypoints[0],session:'secret'}}]},{stops:[{...current.input.stops[0],point:{label:'2.295057,48.87379',coordinates:[2.295057,48.87379]}}]},{stops:[{...current.input.stops[0],point:{label:'TEST ONLY\nAddress',coordinates:[2,48]}}]},{stops:[{...current.input.stops[0],point:{label:'TEST ONLY address',coordinates:[181,48]}}]}])invalid(()=>current.service.energyTrip({...current.input,...patch}));
  const missing={...current.input};delete missing.ranking;invalid(()=>current.service.energyTrip(missing));
  const huge=structuredClone(current.input);huge.vehicle.padding='TEST ONLY'.repeat(3000);invalid(()=>current.service.energyTrip(huge));assert.equal(current.lookups(),0);
});

test('kernel rejects unsupported and invalid cost/vehicle/offer assumptions with the public request error',()=>{
  for(const edit of [value=>{value.vehicle.capacityMilliUnits=0;},value=>{value.vehicle.accountId='secret';},value=>{value.stops[0].costs[0].cents=-1;},value=>{value.stops[0].costs[0].cents=1000000001;},value=>{value.stops[0].energyOffers[0].costCents=1.5;},value=>{value.stops[0].energyOffers[0].tariff='secret';},value=>{value.stops[0].energyOffers[0].purchaseMilliUnits=10001;},value=>{value.stops[0].energyOffers[0].durationSeconds=31536001;},value=>{value.terminal.minimumMilliUnits=10001;},value=>{value.ranking.maxExtraSeconds=-1;},value=>{value.stops[0].costs=[{id:'duplicate',cents:0},{id:'duplicate',cents:0}];},value=>{value.stops[0].energyOffers=Array.from({length:33},(_,index)=>({...value.stops[0].energyOffers[0],id:`offer-${index}`}));}]){
    const current=fixture();edit(current.input);invalid(()=>current.service.energyTrip(current.input));
  }
});

test('hidden fields, sparse arrays and an expiry during assessment fail closed',()=>{
  const sparseStop=fixture();delete sparseStop.input.stops[0];invalid(()=>sparseStop.service.energyTrip(sparseStop.input));
  const sparseId=fixture();delete sparseId.input.routeIds[0];invalid(()=>sparseId.service.energyTrip(sparseId.input));
  const hidden=fixture();Object.defineProperty(hidden.input,'accountSecret',{value:'secret'});invalid(()=>hidden.service.energyTrip(hidden.input));
  const hiddenPoint=fixture();Object.defineProperty(hiddenPoint.input.stops[0].point,Symbol('secret'),{value:'secret'});invalid(()=>hiddenPoint.service.energyTrip(hiddenPoint.input));
  const sparseSource=fixture();delete sparseSource.entry.result.waypoints[0];invalid(()=>sparseSource.service.energyTrip(sparseSource.input));
  const malformedRoutes=fixture();malformedRoutes.entry.routes=[null];invalid(()=>malformedRoutes.service.energyTrip(malformedRoutes.input));
  const sparseGeometry=fixture();replaceRoad(sparseGeometry,value=>{delete value.geometry.coordinates[1];return value;});invalid(()=>sparseGeometry.service.energyTrip(sparseGeometry.input));
  const source=fixture();let readings=0;const service=createEnergyTripService({getRouteEntry:()=>source.entry,now:()=>readings++===0?CLOCK:CLOCK+900000});invalid(()=>service.energyTrip(source.input));
});

test('unknown entered stop costs block a scoped cost winner without turning into zero',()=>{
  const current=fixture();current.input.stops[0].costs[0].cents=null;
  const result=current.service.energyTrip(current.input);assert.equal(result.plans[0].knownSubtotalCents,1000);assert.equal(result.plans[0].energyAndDeclaredStopCostCents,null);assert.equal(result.plans[0].cashCostCents,null);assert.equal(result.totalTripCostCents,null);assert.equal(result.completeComparable,false);assert.equal(result.recommendedPlanId,null);
});

test('fresh, HTTPS approved road provenance is required and stale/demo/unbound tickets fail closed',()=>{
  for(const edit of [value=>{delete value.entry.request;},value=>{value.entry.expiresAt=CLOCK;},value=>{value.entry.expiresAt=Infinity;},value=>{value.entry.result.fetchedAt=new Date(CLOCK-900001).toISOString();},value=>{value.entry.result.fetchedAt=new Date(CLOCK+1).toISOString();},value=>{value.entry.result.dataMode='sample';},value=>{value.entry.result.status='stale-cache';},value=>{value.entry.result.providerMode='demo';},value=>{value.entry.result.source={url:'http://routing.openstreetmap.de/about.html'};},value=>{value.entry.result.source={url:'https://user:secret@routing.openstreetmap.de/about.html'};},value=>{value.entry.result.source={url:'https://foreign.example'};}]){
    const current=fixture();edit(current);invalid(()=>current.service.energyTrip(current.input));
  }
  const expired=fixture();expired.setClock(CLOCK+900000);invalid(()=>expired.service.energyTrip(expired.input));
  const accepted=fixture();accepted.entry.result.source={...TOMTOM_ROUTE_SOURCE,privateSecret:'never exposed'};accepted.entry.result.providerMode='configured';assert.equal(accepted.service.energyTrip(accepted.input).routeSource.privateSecret,undefined);
  invalid(()=>createEnergyTripService().energyTrip(fixture().input));
});

test('stored route identity, ordered source labels and stop coordinates cannot be replaced or omitted',()=>{
  for(const edit of [value=>{value.input.routeIds=['unseen'];},value=>{value.input.stops=[];},value=>{value.input.stops[0].point.label='TEST ONLY another address';},value=>{value.input.stops[0].point.coordinates[0]+=0.000001;},value=>{value.entry.result.origin={...original.destination};},value=>{value.entry.result.waypoints=[];},value=>{value.entry.result.waypoints[0].label='TEST ONLY mismatched source';},value=>{value.entry.result.routes[0].durationSeconds++;},value=>{value.entry.result.routes=[value.entry.result.routes[0],value.entry.result.routes[0]];},value=>{value.entry.routes=[value.entry.routes[0],value.entry.routes[0]];},value=>{value.entry.request.waypoints[0].label='2.295057,48.87379';}]){
    const current=fixture();edit(current);invalid(()=>current.service.energyTrip(current.input));
  }
  const request={...original,waypoints:[original.waypoints[0],{label:'TEST ONLY second rest',coordinates:[2.308,48.866]}]},secondRoad={...road(request),distanceMeters:60000,durationSeconds:3600,legs:Array.from({length:3},()=>({distanceMeters:20000,durationSeconds:1200}))};
  const current=fixture(request,[secondRoad]);current.input.stops.reverse();invalid(()=>current.service.energyTrip(current.input));
  current.input.stops.reverse();current.input.stops[1].id=current.input.stops[0].id;invalid(()=>current.service.energyTrip(current.input));
});

test('malformed whole-road/leg metrics and geometry never manufacture physical feasibility',()=>{
  for(const transform of [value=>({...value,distanceMeters:0}),value=>({...value,distanceMeters:40000.1}),value=>({...value,durationSeconds:-1}),value=>({...value,legs:[value.legs[0]]}),value=>({...value,legs:[{distanceMeters:1,durationSeconds:1200},value.legs[1]]}),value=>({...value,legs:[{distanceMeters:20000,durationSeconds:1201.1},value.legs[1]]}),value=>({...value,geometry:{type:'LineString',coordinates:[[0,0],[1,1]]}}),value=>({...value,geometry:{type:'LineString',coordinates:[[2.29424,48.858264],[2.295057,91],[2.321554,48.867063]]}}),value=>({...value,geometry:{type:'Point',coordinates:value.geometry.coordinates}})]){
    const current=fixture();replaceRoad(current,transform);invalid(()=>current.service.energyTrip(current.input));
  }
  const rounded=fixture();replaceRoad(rounded,value=>({...value,distanceMeters:40003,durationSeconds:2403}));assert.equal(rounded.service.energyTrip(rounded.input).status,'ready');
  replaceRoad(rounded,value=>({...value,distanceMeters:40004}));invalid(()=>rounded.service.energyTrip(rounded.input));
});

test('up to three stored roads share identical ordered assumptions without accepting extra candidates',()=>{
  const current=fixture(original,[road(original,'route-a'),road(original,'route-b'),road(original,'route-c')]);
  current.input.routeIds.reverse();const result=current.service.energyTrip(current.input);assert.equal(result.roads.length,3);assert.deepEqual(result.roads.map(value=>value.id),['route-c','route-b','route-a']);assert.ok(result.plans.length>0);assert.ok(result.plans.every(plan=>current.input.routeIds.includes(plan.candidateId)));assert.equal(result.plans[0].candidateId,'route-a'); // Equal-state dominance keeps a deterministic witness.
});

test('bounded branching returns search-limit and no partial best plan',()=>{
  const request={...original,waypoints:[...original.waypoints,{label:'TEST ONLY second refill',coordinates:[2.307,48.868]}]},branchRoad={...road(request),distanceMeters:3000,durationSeconds:300,legs:Array.from({length:3},()=>({distanceMeters:1000,durationSeconds:100}))};
  const current=fixture(request,[branchRoad]);current.input.vehicle={kind:'petrol',capacityMilliUnits:200000,initialMilliUnits:50000,reserveMilliUnits:1,consumptionMilliUnitsPer100Km:1};
  current.input.stops.forEach((stop,stopIndex)=>{stop.costs=[];stop.energyRequired=true;stop.energyOffers=Array.from({length:12},(_,index)=>({id:`offer-${index}`,purchaseMilliUnits:1000+index*(stopIndex===0?10000:1),fromMilliUnits:null,durationSeconds:index,costCents:index,unknownComponents:[]}));});
  const result=current.service.energyTrip(current.input);assert.equal(result.status,'search-limit');assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);assert.ok(result.plans.length<=128);assert.deepEqual(result.search.limits,{maxLabels:10000,maxTransitions:100000,maxPlans:128});
});

test('64 total unknown slots are accepted; extra or malformed obligations are rejected explicitly',()=>{
  const current=fixture();current.input.stops[0].costs=Array.from({length:32},(_,index)=>({id:`fee-${index}`,cents:null}));current.input.stops[0].energyOffers=Array.from({length:32},(_,index)=>({id:`offer-${index}`,purchaseMilliUnits:5000+index,fromMilliUnits:null,durationSeconds:0,costCents:null,unknownComponents:[]}));
  assert.equal(current.service.energyTrip(current.input).status,'ready');
  current.input.stops[0].energyOffers[0].unknownComponents=['idle-fee'];
  assert.throws(()=>current.service.energyTrip(current.input),error=>error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST'&&/64 unknown/.test(error.message));
  for(const malformed of [null,{length:1},['bad key'],new Array(1)]){
    current.input.stops[0].energyOffers[0].unknownComponents=malformed;invalid(()=>current.service.energyTrip(current.input));
  }
});

function wideResponseFixture() {
  const waypoints=Array.from({length:6},(_,index)=>({label:`TEST ONLY stop ${index} ${'漢'.repeat(220)}`,coordinates:[2.294+index*0.001,48.866]})),request={...original,waypoints};
  const route={...road(request,`route-${'r'.repeat(90)}`),distanceMeters:7,durationSeconds:7,legs:Array.from({length:7},()=>({distanceMeters:1,durationSeconds:1}))};
  const current=fixture(request,[route]);current.input.vehicle={kind:'petrol',capacityMilliUnits:1000000,initialMilliUnits:500000,reserveMilliUnits:0,consumptionMilliUnitsPer100Km:1};
  current.input.terminal={minimumMilliUnits:0,comparisonMode:'explicit-inventory-value',inventoryPriceMilliEurosPerUnit:0};
  current.input.stops.forEach((stop,stopIndex)=>{stop.id=`stop-${'s'.repeat(90)}-${stopIndex}`;stop.costs=[];stop.elapsedSeconds=0;stop.energyOffers=Array.from({length:2},(_,index)=>({id:`offer-${'o'.repeat(90)}-${index}`,purchaseMilliUnits:1000+(index?2**stopIndex:0),fromMilliUnits:null,durationSeconds:0,costCents:0,unknownComponents:[]}));});
  return current;
}

test('actual UTF-8 full-response bytes cap witnesses and revoke a previously complete scoped winner',()=>{
  const current=wideResponseFixture();assert.ok(Buffer.byteLength(JSON.stringify(current.input))<=16384);
  const result=current.service.energyTrip(current.input),serialized=JSON.stringify(result);assert.ok(Buffer.byteLength(serialized)<=256*1024);
  assert.equal(result.status,'search-limit');assert.equal(result.search.exhaustive,false);assert.equal(result.search.truncationReason,'output-byte-limit');assert.equal(result.recommendationBasis,'search-limit');assert.equal(result.completeComparable,false);assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.ok(result.plans.length>0&&result.plans.length<64);assert.equal(result.search.plans,result.plans.length);
  const retained=new Set(result.plans.map(plan=>plan.planId));assert.ok(result.frontiers.every(group=>group.planIds.length>0&&group.planIds.every(id=>retained.has(id))));assert.deepEqual(result.unknownCandidateIds,[]);assert.equal(result.roads[0].stopLabels.length,6);assert.equal(result.totalTripCostCents,null);
  assert.deepEqual(result,current.service.energyTrip(current.input));
});

test('a bounded uncertain response keeps unknown candidates and frontier IDs consistent with retained witnesses',()=>{
  const current=wideResponseFixture();current.input.stops.forEach(stop=>{stop.energyOffers.forEach(offer=>{offer.costCents=null;offer.unknownComponents=['unverified-fee'];});});
  const result=current.service.energyTrip(current.input);assert.ok(Buffer.byteLength(JSON.stringify(result))<=256*1024);assert.equal(result.search.truncationReason,'output-byte-limit');assert.equal(result.search.plans,result.plans.length);assert.equal(result.status,'search-limit');assert.equal(result.recommendedPlanId,null);
  assert.deepEqual(result.unknownCandidateIds,[...new Set(result.plans.filter(plan=>plan.unknownComponents.length).map(plan=>plan.candidateId))].sort());
  const ids=new Set(result.plans.map(plan=>plan.planId));assert.ok(result.frontiers.flatMap(group=>group.planIds).every(id=>ids.has(id)));
});


test('whole-trip cash caps reject known lower bounds and never promote incomplete totals',()=>{
  for(const [cap,status] of [[0,'exceeded'],[5999,'exceeded'],[6000,'unverified'],[1000000000,'unverified']]){
    const current=fixture();current.input.ranking.maxCashCostCents=cap;
    const result=current.service.energyTrip(current.input);
    assert.deepEqual(result.budget,{maxCashCostCents:cap,status,scope:'whole-trip-cash'});
    assert.equal(result.plans[0].budgetStatus,status);assert.equal(result.plans[0].eligible,false);
    assert.equal(result.plans[0].knownSubtotalCents,6000);assert.equal(result.totalTripCostCents,null);
    assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);
    assert.equal(result.recommendationBasis,'cash-budget-'+status);assert.equal(current.lookups(),1);
  }
  const unknown=fixture();unknown.input.ranking.maxCashCostCents=999;unknown.input.stops[0].costs[0].cents=null;
  const result=unknown.service.energyTrip(unknown.input);assert.equal(result.plans[0].knownSubtotalCents,1000);assert.equal(result.plans[0].cashCostCents,null);assert.equal(result.plans[0].budgetStatus,'exceeded');
  unknown.input.ranking.maxCashCostCents=1000;assert.equal(unknown.service.energyTrip(unknown.input).budget.status,'unverified');
});

test('unlimited energy budgets preserve the legacy response and reject malformed finite caps',()=>{
  const current=fixture(),legacy=current.service.energyTrip(current.input);current.input.ranking.maxCashCostCents=null;
  assert.deepEqual(current.service.energyTrip(current.input),legacy);assert.equal(Object.hasOwn(legacy,'budget'),false);
  for(const cap of [-1,1.5,1000000001,Infinity,'6000',undefined]){const malformed=fixture();malformed.input.ranking.maxCashCostCents=cap;invalid(()=>malformed.service.energyTrip(malformed.input));}
});


test('active cash caps retain entered fees when selected fuel or EV purchase prices are unavailable',()=>{
  for(const kind of ['petrol','ev']){
    const current=fixture();current.input.vehicle.kind=kind;current.input.stops[0].costs=[];current.input.stops[0].energyOffers[0].costCents=null;
    if(kind==='petrol')current.input.fuelPrices=[{stopId:'stop-0',offerId:'refill',fuelToken:'F'.repeat(32),stationId:'test-station',fuel:'E10',compatible:true,extraCostCents:500}];
    else{current.input.stops[0].energyOffers[0].fromMilliUnits=1000;current.input.evSessions=[{stopId:'stop-0',offerId:'refill',sessionToken:'E'.repeat(32),tariffId:'c6adf982-4e41-431b-833a-dfa89b484c75',plug:'ccs',powerKw:150,vehicleId:'46adf982-4e41-431b-833a-dfa89b484c71',compatible:true,eligible:true,extraCostCents:500}];}
    const legacy=current.service.energyTrip(current.input);assert.equal(legacy.plans[0].knownSubtotalCents,0);assert.equal(legacy.plans[0].cashCostCents,null);
    current.input.ranking.maxCashCostCents=499;const result=current.service.energyTrip(current.input);
    assert.equal(result.plans[0].knownSubtotalCents,500);assert.equal(result.plans[0].cashCostCents,null);assert.equal(result.plans[0].budgetStatus,'exceeded');assert.equal(result.budget.status,'exceeded');
    assert.ok(result.plans[0].unknownComponents.some(key=>key.endsWith(kind==='petrol'?'/fuel-price':'/session-price')));
    current.input.ranking.maxCashCostCents=500;assert.equal(current.service.energyTrip(current.input).budget.status,'unverified');
  }
});

test('whole-trip cap applies to cash without deducting terminal inventory or time benefits',()=>{
  const current=fixture();current.input.terminal={minimumMilliUnits:1000,comparisonMode:'explicit-inventory-value',inventoryPriceMilliEurosPerUnit:100000};current.input.ranking.maxCashCostCents=5999;
  const result=current.service.energyTrip(current.input),plan=result.plans[0];assert.ok(plan.adjustedCostCents<0);assert.equal(plan.cashCostCents,6000);assert.equal(plan.knownSubtotalCents,6000);assert.equal(plan.budgetStatus,'exceeded');assert.equal(result.budget.status,'exceeded');assert.equal(result.recommendedPlanId,null);
});

test('response byte truncation cannot claim an exhaustive budget excess from retained witnesses',()=>{
  const current=wideResponseFixture();current.input.stops[0].costs=[{id:'known-fee',cents:1}];current.input.ranking.maxCashCostCents=0;
  const result=current.service.energyTrip(current.input);assert.equal(result.status,'search-limit');assert.equal(result.search.exhaustive,false);assert.equal(result.search.truncationReason,'output-byte-limit');assert.equal(result.budget.status,'unverified');assert.equal(result.recommendationBasis,'cash-budget-unverified');assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);
  assert.ok(result.plans.length>0);assert.ok(result.plans.every(plan=>plan.knownSubtotalCents===1&&plan.budgetStatus==='exceeded'&&plan.eligible===false));assert.ok(Buffer.byteLength(JSON.stringify(result))<=256*1024);
});


test('an active cap with no feasible witness remains unverified instead of vacuously exceeding',()=>{
  const current=fixture();current.input.vehicle.kind='ev';current.input.stops[0].energyOffers[0].fromMilliUnits=1001;current.input.ranking.maxCashCostCents=0;
  const result=current.service.energyTrip(current.input);assert.equal(result.status,'no-feasible');assert.deepEqual(result.plans,[]);assert.equal(result.budget.status,'unverified');assert.equal(result.recommendationBasis,'cash-budget-unverified');assert.equal(result.recommendedPlanId,null);
});

test('energy estimates retain dated IGN credit from the configured routing service',()=>{
  const {service,input,entry}=fixture();
  const source={...IGN_ROUTE_SOURCE,attribution:IGN_ROUTE_SOURCE.attribution+' · 2026-11-26'};
  Object.assign(entry.result,{source:{...source,privateField:'discard'},providerMode:'configured',routingProvider:'ign'});
  assert.deepEqual(service.energyTrip(input).routeSource,source);
  entry.result.source.attribution='Unrecognized';
  invalid(()=>service.energyTrip(input));
});
