import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyTripService} from '../server/journey-trip.mjs';
import {RequestError} from '../shared/planner.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// TEST ONLY snapshots: no provider, booking or device account is called.
const CLOCK=Date.parse('2026-10-01T12:00:00Z'),TOKEN='T'.repeat(32);
const origin={label:'TEST ONLY Tour Eiffel',coordinates:[2.29424,48.858264]},destination={label:'TEST ONLY Place Concorde',coordinates:[2.321554,48.867063]};
const party={adults:2,children:0,rooms:1};
function fixture(kind='break') {
  let clock=CLOCK,lookups=0;
  const point={label:'TEST ONLY Arc de Triomphe',coordinates:[2.295057,48.87379]},request={origin,destination,waypoints:[point]};
  const route={id:'road-test-only',distanceMeters:200000,durationSeconds:7200,legs:[{distanceMeters:100000,durationSeconds:3600},{distanceMeters:100000,durationSeconds:3600}],geometry:{type:'LineString',coordinates:[origin.coordinates,point.coordinates,destination.coordinates]}};
  const entry={request:structuredClone(request),routes:[structuredClone(route)],result:{status:'ready',...structuredClone(request),routes:[structuredClone(route)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(CLOCK).toISOString()},expiresAt:CLOCK+900000};
  const stop={id:'stop-0',point:structuredClone(point),kind,reservation:'planned',checkin:kind==='stay'?'2026-10-01':null,checkout:kind==='stay'?'2026-10-02':null,phone:null,sourceUrl:null,party:null};
  const energy={quoteToken:TOKEN,routeIds:[route.id],vehicle:{kind:'petrol',capacityMilliUnits:10000,initialMilliUnits:5000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},stops:[{id:stop.id,point:structuredClone(point),elapsedSeconds:300,costs:[{id:'activity',cents:500}],energyRequired:true,energyOffers:[{id:'refill',purchaseMilliUnits:1000,fromMilliUnits:null,durationSeconds:300,costCents:1000,unknownComponents:[]}]}],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}};
  const input={energy,context:{departureDate:'2026-10-01',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId:stop.id,breakMinutes:kind==='break'?15:null,nextDepartureLocal:kind==='stay'?'2026-10-02T08:00':null}]},party:structuredClone(party),stops:[stop],rules:{maxContinuousDrivingSeconds:16200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:stop.id,seconds:kind==='stay'?28800:900}]}};
  const api=createJourneyTripService({now:()=>clock,getRouteEntry:value=>{lookups++;assert.equal(value.quoteToken,TOKEN);return entry;}});
  return {api,input,entry,lookups:()=>lookups,setClock:value=>{clock=value;}};
}
const invalid=operation=>assert.throws(operation,error=>error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST');

test('joint road, energy, explicit break and nonoverlapping activity times share one source-bound recommendation',()=>{
  const current=fixture(),before=structuredClone({input:current.input,entry:current.entry}),result=current.api.journeyTrip(current.input);
  assert.equal(result.status,'ready');assert.equal(result.plans.length,1);const plan=result.plans[0];
  assert.equal(plan.elapsedSeconds,8700);assert.equal(plan.energyAndDeclaredStopCostCents,1500);assert.equal(plan.constraintsComplete,true);assert.equal(plan.actions[0].stopLabel,current.input.context.stops[0].point.label);assert.equal(plan.timingRows[0].restSeconds,900);assert.equal(plan.timingRows[0].purchaseSeconds,300);assert.equal(plan.finalContinuousDrivingSeconds,3600);assert.equal(plan.finalDailyDrivingSeconds,7200);
  assert.equal(plan.departureInstant,'2026-10-01T06:00:00.000Z');assert.equal(plan.destinationInstant,'2026-10-01T08:25:00.000Z');assert.equal(plan.timingRows.at(-1).stopLabel,destination.label);assert.equal(result.recommendedPlanId,plan.planId);assert.equal(result.totalTripCostCents,null);assert.equal(result.fullProductReady,false);assert.equal(result.arrivalWindows,'unchecked');assert.equal(result.destinationWindow,'unchecked');assert.deepEqual(result.contextIssues,[]);
  const serialized=JSON.stringify(result);for(const forbidden of [TOKEN,'coordinates','geometry','quoteToken'])assert.ok(!serialized.includes(forbidden));assert.equal(current.lookups(),1);assert.deepEqual({input:current.input,entry:current.entry},before);
});

test('a fixed next-day stay departure advances clocks only with explicit adequate rest',()=>{
  const current=fixture('stay'),result=current.api.journeyTrip(current.input),plan=result.plans[0];assert.equal(result.status,'ready');assert.equal(plan.elapsedSeconds,90000);assert.equal(plan.destinationInstant,'2026-10-02T07:00:00.000Z');assert.equal(plan.finalDailyDrivingSeconds,3600);assert.equal(plan.finalContinuousDrivingSeconds,3600);assert.equal(result.reservationContext[0].checkin,'2026-10-01');
  current.input.context.rules.maxDailyDrivingSeconds=5400;current.input.context.restSeconds[0].seconds=0;
  const blocked=current.api.journeyTrip(current.input);assert.equal(blocked.status,'no-feasible');assert.equal(blocked.recommendedPlanId,null);
});

test('missing initial clocks/counters/rest stay incomplete rather than receiving synthetic defaults',()=>{
  for(const edit of [value=>{value.context.departureDate=null;},value=>{value.context.schedule.departureTime=null;},value=>{value.context.initialContinuousDrivingSeconds=null;},value=>{value.context.initialDailyDrivingSeconds=null;},value=>{value.context.schedule.stops[0].breakMinutes=null;value.context.restSeconds[0].seconds=null;}]){
    const current=fixture();edit(current.input);const result=current.api.journeyTrip(current.input);assert.equal(result.status,'incomplete');assert.deepEqual(result.plans,[]);assert.equal(result.completeComparable,false);assert.equal(result.recommendedPlanId,null);
  }
  const stay=fixture('stay');stay.input.context.schedule.stops[0].nextDepartureLocal=null;const result=stay.api.journeyTrip(stay.input);assert.equal(result.status,'incomplete');assert.ok(result.contextIssues.some(issue=>issue.code==='next-departure-missing'));
  stay.input.context.schedule.stops[0].nextDepartureLocal='2026-10-02T08:00';stay.input.context.restSeconds[0].seconds=null;assert.equal(stay.api.journeyTrip(stay.input).status,'incomplete');
});

test('DST gaps and overlaps are explicitly incomplete in the selected pilot zone',()=>{
  for(const [date,code]of [['2026-03-29','local-time-invalid'],['2026-10-25','local-time-ambiguous']]){
    const current=fixture();current.input.context.departureDate=date;current.input.context.schedule.departureTime='02:30';const result=current.api.journeyTrip(current.input);assert.equal(result.status,'incomplete');assert.ok(result.contextIssues.some(issue=>issue.code===code));assert.equal(result.recommendedPlanId,null);
  }
  const stay=fixture('stay');stay.input.context.stops[0].checkin='2026-10-24';stay.input.context.stops[0].checkout='2026-10-25';stay.input.context.departureDate='2026-10-24';stay.input.context.schedule.stops[0].nextDepartureLocal='2026-10-25T02:30';const result=stay.api.journeyTrip(stay.input);assert.equal(result.status,'incomplete');assert.ok(result.contextIssues.some(issue=>issue.code==='local-time-ambiguous'&&issue.stopId==='stop-0'));
});

test('locked party/date conflicts reject feasibility while missing reported booking evidence stays unknown',()=>{
  const current=fixture('stay');current.input.context.stops[0].reservation='confirmed';current.input.context.stops[0].party={adults:1,children:0,rooms:1};
  const mismatch=current.api.journeyTrip(current.input);assert.equal(mismatch.status,'no-feasible');assert.equal(mismatch.reservationContext[0].bookingPartyMatches,false);assert.equal(mismatch.recommendedPlanId,null);
  current.input.context.stops[0].party=null;const missing=current.api.journeyTrip(current.input);assert.equal(missing.reservationContext[0].bookingPartyMatches,null);assert.equal(missing.completeComparable,false);assert.equal(missing.recommendedPlanId,null);
  current.input.context.stops[0].party=structuredClone(party);assert.equal(current.api.journeyTrip(current.input).status,'ready');
  current.input.context.stops[0].checkin='2026-09-30';assert.equal(current.api.journeyTrip(current.input).status,'no-feasible');
  current.input.context.stops[0].checkin='2026-10-01';current.input.context.schedule.stops[0].nextDepartureLocal='2026-10-03T08:00';assert.equal(current.api.journeyTrip(current.input).status,'no-feasible');
});

test('strict context, rule, party, rest and schedule fields reject unsupported or malformed requests',()=>{
  for(const edit of [value=>{value.context.arrivalWindow={};},value=>{value.context.rules.maxDailyDrivingSeconds=86401;},value=>{value.context.rules.minimumBreakSeconds=0;},value=>{value.context.rules.hiddenConstraint=1;},value=>{value.context.initialDailyDrivingSeconds=-1;},value=>{value.context.party.adults=7;},value=>{value.context.party.price=1;},value=>{value.context.departureDate='2026-02-30';},value=>{value.context.schedule.timeZone='America/New_York';},value=>{value.context.schedule.stops[0].breakMinutes=1.5;},value=>{value.context.restSeconds[0].seconds=60;},value=>{value.context.restSeconds[0].seconds=null;},value=>{value.context.restSeconds[0].stopId='other';},value=>{value.context.restSeconds[0].price=1;},value=>{value.context.stops[0].offerToken='secret';},value=>{value.context.restSeconds=[];},value=>{delete value.context.restSeconds[0];}]){
    const current=fixture();edit(current.input);invalid(()=>current.api.journeyTrip(current.input));
  }
  const current=fixture();const unsupported={...current.input,destinationWindow:{}};invalid(()=>current.api.journeyTrip(unsupported));delete current.input.context.initialDailyDrivingSeconds;invalid(()=>current.api.journeyTrip(current.input));
});

test('context stop IDs and source address coordinates cannot be replaced after energy source binding',()=>{
  for(const edit of [value=>{value.context.stops[0].id='another';value.context.schedule.stops[0].stopId='another';value.context.restSeconds[0].stopId='another';},value=>{value.context.stops[0].point.label='TEST ONLY wrong address';},value=>{value.context.stops[0].point.coordinates[0]+=0.000001;},value=>{value.context.stops=[];value.context.schedule.stops=[];value.context.restSeconds=[];}]){
    const current=fixture();edit(current.input);invalid(()=>current.api.journeyTrip(current.input));
  }
  const reordered=fixture(),other={...structuredClone(reordered.input.context.stops[0]),id:'stop-1',point:{label:'TEST ONLY second stop',coordinates:[2.308,48.867]}};
  reordered.input.context.stops.push(other);reordered.input.context.schedule.stops.push({stopId:other.id,breakMinutes:15,nextDepartureLocal:null});reordered.input.context.restSeconds.push({stopId:other.id,seconds:900});reordered.input.energy.stops.push({...structuredClone(reordered.input.energy.stops[0]),id:other.id,point:other.point});
  reordered.entry.request.waypoints.push(other.point);reordered.entry.result.waypoints.push(other.point);
  for(const route of [reordered.entry.routes[0],reordered.entry.result.routes[0]]){route.distanceMeters=300000;route.durationSeconds=10800;route.legs.push({distanceMeters:100000,durationSeconds:3600});route.geometry.coordinates.splice(2,0,other.point.coordinates);}
  reordered.input.context.stops.reverse();reordered.input.context.restSeconds.reverse();invalid(()=>reordered.api.journeyTrip(reordered.input));
});

test('joint assessment uses the exact existing source freshness/provenance/leg gates',()=>{
  for(const edit of [value=>{value.entry.result.dataMode='sample';},value=>{value.entry.result.source={url:'http://routing.openstreetmap.de/about.html'};},value=>{value.entry.result.source={url:'https://foreign.example'};},value=>{value.entry.result.fetchedAt=new Date(CLOCK-900001).toISOString();},value=>{value.entry.expiresAt=CLOCK;},value=>{delete value.entry.request;},value=>{value.entry.routes[0].legs=[];value.entry.result.routes[0].legs=[];},value=>{value.entry.result.waypoints=[];}]){
    const current=fixture();edit(current);invalid(()=>current.api.journeyTrip(current.input));
  }
  const expired=fixture();expired.setClock(CLOCK+900000);invalid(()=>expired.api.journeyTrip(expired.input));
  const current=fixture();let reads=0;const api=createJourneyTripService({getRouteEntry:()=>current.entry,now:()=>reads++===0?CLOCK:CLOCK+900000});invalid(()=>api.journeyTrip(current.input));
});

test('unknown energy fees stay incomplete for cash comparison even with known timing constraints',()=>{
  const current=fixture();current.input.energy.stops[0].energyOffers[0].costCents=null;const result=current.api.journeyTrip(current.input);assert.equal(result.status,'ready');assert.equal(result.plans[0].constraintsComplete,true);assert.equal(result.plans[0].energyAndDeclaredStopCostCents,null);assert.equal(result.plans[0].knownSubtotalCents,500);assert.equal(result.completeComparable,false);assert.equal(result.recommendedPlanId,null);
  current.input.energy.stops[0].energyOffers[0].unknownComponents=Array.from({length:32},(_,index)=>`fee-${index}`);current.input.energy.stops[0].costs=Array.from({length:32},(_,index)=>({id:`cost-${index}`,cents:null}));invalid(()=>current.api.journeyTrip(current.input));
});

test('joint body and byte response limits include local reservation/timing metadata',()=>{
  const current=fixture();current.input.context.stops[0].sourceUrl=`https://example.org/${'a'.repeat(17000)}`;invalid(()=>current.api.journeyTrip(current.input));
  const wide=fixture();const count=6,stops=Array.from({length:count},(_,index)=>({...structuredClone(wide.input.context.stops[0]),id:`stop-${'s'.repeat(90)}-${index}`,point:{label:`TEST ONLY stop ${index} ${'漢'.repeat(200)}`,coordinates:[2.294+index*.001,48.866]}}));
  const request={origin,destination,waypoints:stops.map(stop=>stop.point)},route={id:'road-test-only',distanceMeters:7,durationSeconds:7,legs:Array.from({length:7},()=>({distanceMeters:1,durationSeconds:1})),geometry:{type:'LineString',coordinates:[origin,...request.waypoints,destination].map(point=>point.coordinates)}};
  wide.entry.request=structuredClone(request);wide.entry.routes=[structuredClone(route)];wide.entry.result={...wide.entry.result,...structuredClone(request),routes:[structuredClone(route)]};
  wide.input.context.stops=stops;wide.input.context.schedule.stops=stops.map(stop=>({stopId:stop.id,breakMinutes:0,nextDepartureLocal:null}));wide.input.context.restSeconds=stops.map(stop=>({stopId:stop.id,seconds:0}));
  wide.input.energy.vehicle={kind:'petrol',capacityMilliUnits:1000000,initialMilliUnits:500000,reserveMilliUnits:0,consumptionMilliUnitsPer100Km:1};wide.input.energy.terminal={minimumMilliUnits:0,comparisonMode:'explicit-inventory-value',inventoryPriceMilliEurosPerUnit:0};
  wide.input.energy.stops=stops.map((stop,index)=>({id:stop.id,point:stop.point,elapsedSeconds:0,costs:[],energyRequired:true,energyOffers:Array.from({length:2},(_,j)=>({id:`offer-${'o'.repeat(90)}-${j}`,purchaseMilliUnits:1000+(j?2**index:0),fromMilliUnits:null,durationSeconds:0,costCents:0,unknownComponents:[]}))}));
  assert.ok(Buffer.byteLength(JSON.stringify(wide.input))<=16384);const result=wide.api.journeyTrip(wide.input);assert.ok(Buffer.byteLength(JSON.stringify(result))<=256*1024);assert.equal(result.status,'search-limit');assert.equal(result.search.truncationReason,'output-byte-limit');assert.equal(result.search.plans,result.plans.length);assert.equal(result.recommendedPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.constraintsComplete,false);assert.equal(result.destinationInstant,null);assert.equal(result.search.exhaustive,false);assert.deepEqual(result.search.limits,{maxLabels:10000,maxTransitions:100000,maxPlans:128});
  const ids=new Set(result.plans.map(plan=>plan.planId));assert.ok(result.frontiers.flatMap(group=>group.planIds).every(id=>ids.has(id)));assert.ok(result.plans.every(plan=>plan.timingRows.every(row=>typeof row.stopLabel==='string')));
  wide.input.context.stops.forEach((stop,index)=>{stop.kind='stay';stop.reservation='confirmed';stop.checkin=`2026-10-0${index+1}`;stop.checkout=`2026-10-0${index+2}`;});
  wide.input.context.schedule.stops=wide.input.context.stops.map(stop=>({stopId:stop.id,breakMinutes:null,nextDepartureLocal:`${stop.checkout}T08:00`}));wide.input.context.restSeconds=wide.input.context.stops.map(stop=>({stopId:stop.id,seconds:28800}));
  const uncertain=wide.api.journeyTrip(wide.input);assert.equal(uncertain.search.truncationReason,'output-byte-limit');assert.ok(uncertain.plans.length>0);assert.ok(uncertain.plans.every(plan=>plan.unknownComponents.length===0&&plan.constraintsComplete===false));assert.deepEqual(uncertain.unknownCandidateIds,['road-test-only']);assert.equal(uncertain.recommendedPlanId,null);assert.ok(Buffer.byteLength(JSON.stringify(uncertain))<=256*1024);
});

const uncheckedArrival=()=>({required:false,earliestLocal:null,latestLocal:null,allowWait:false});
function withArrivalWindows(current) {
  current.input.context.arrivalWindows={version:1,stops:current.input.context.stops.map(stop=>({stopId:stop.id,...uncheckedArrival()})),destination:uncheckedArrival()};
  return current.input.context.arrivalWindows;
}
const enteredArrival=(earliestLocal,latestLocal,allowWait=false)=>({required:true,earliestLocal,latestLocal,allowWait});

test('legacy and explicitly unchecked arrival windows retain identical behavior without private locals',()=>{
  const current=fixture(),legacy=current.api.journeyTrip(current.input);withArrivalWindows(current);const before=structuredClone(current.input),result=current.api.journeyTrip(current.input);
  assert.deepEqual(result,legacy);assert.equal(result.arrivalWindows,'unchecked');assert.equal(result.destinationWindow,'unchecked');assert.equal(result.arrivalWindowVerification,'not-provider-verified');assert.deepEqual(result.windowStatuses,{stops:[{stopId:'stop-0',status:'not-required'}],destination:{status:'not-required'}});assert.deepEqual(current.input,before);
  for(const forbidden of ['earliestLocal','latestLocal',TOKEN,'coordinates'])assert.ok(!JSON.stringify(result).includes(forbidden));
});

test('strict arrival window fields, booleans, ordered IDs and unchecked residue cannot change source semantics',()=>{
  for(const edit of [value=>{value.version=2;},value=>{value.price=1;},value=>{value.stops=[];},value=>{delete value.stops[0];},value=>{value.stops[0].stopId='wrong';},value=>{value.stops[0].required='true';},value=>{value.stops[0].allowWait=1;},value=>{value.stops[0].earliestLocal='2026-10-01T09:00';},value=>{value.stops[0].allowWait=true;},value=>{value.destination.latestLocal='2026-10-01T10:30';},value=>{value.destination.stopId='stop-0';},value=>{value.destination=undefined;},value=>{value.stops[0]={...value.stops[0],required:true,earliestLocal:1};},value=>{value.stops[0]={...value.stops[0],required:true,earliestLocal:'2026-10-01T09:00:00Z'};}]){
    const current=fixture(),windows=withArrivalWindows(current);edit(windows);invalid(()=>current.api.journeyTrip(current.input));assert.equal(current.lookups(),0);
  }
  const current=fixture(),stop={...structuredClone(current.input.context.stops[0]),id:'stop-1',point:{label:'TEST ONLY second arrival stop',coordinates:[2.308,48.867]}};
  current.input.context.stops.push(stop);current.input.context.schedule.stops.push({stopId:stop.id,breakMinutes:15,nextDepartureLocal:null});current.input.context.restSeconds.push({stopId:stop.id,seconds:900});
  current.input.energy.stops.push({...structuredClone(current.input.energy.stops[0]),id:stop.id,point:stop.point});current.entry.request.waypoints.push(stop.point);current.entry.result.waypoints.push(stop.point);
  for(const route of [current.entry.routes[0],current.entry.result.routes[0]]){route.distanceMeters=300000;route.durationSeconds=10800;route.legs.push({distanceMeters:100000,durationSeconds:3600});route.geometry.coordinates.splice(2,0,stop.point.coordinates);}
  const windows=withArrivalWindows(current);assert.equal(current.api.journeyTrip(current.input).status,'ready');const lookups=current.lookups();windows.stops.reverse();invalid(()=>current.api.journeyTrip(current.input));assert.equal(current.lookups(),lookups);
});

test('required missing, invalid, DST-ambiguous and reversed local windows stay unknown without a winner',()=>{
  for(const [earliest,latest,code]of [[null,'2026-10-01T09:30','arrival-window-missing'],['2026-10-01T09:00',null,'arrival-window-missing'],['2026-02-30T09:00','2026-03-01T09:00','arrival-window-invalid'],['2026-03-29T02:30','2026-03-29T03:30','arrival-window-invalid'],['2026-10-25T02:30','2026-10-25T03:30','arrival-window-ambiguous'],['2026-10-01T10:00','2026-10-01T09:00','arrival-window-invalid'],['2019-10-01T09:00','2019-10-01T10:00','arrival-window-invalid']]){
    const current=fixture(),windows=withArrivalWindows(current);windows.stops[0]={stopId:'stop-0',...enteredArrival(earliest,latest,true)};
    const result=current.api.journeyTrip(current.input);assert.equal(result.status,'incomplete');assert.equal(result.recommendedPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.windowStatuses.stops[0].status,'unknown');assert.equal(result.arrivalWindows,'user-entered-only');assert.ok(result.contextIssues.some(issue=>issue.code===code&&issue.stopId==='stop-0'));assert.ok(result.plans.every(plan=>plan.constraintsComplete===false));
  }
});

test('destination boundaries use the chosen clock zone and account for purchase duration',()=>{
  const current=fixture(),windows=withArrivalWindows(current);windows.destination=enteredArrival('2026-10-01T10:00','2026-10-01T10:20');
  assert.equal(current.api.journeyTrip(current.input).status,'no-feasible');windows.destination.latestLocal='2026-10-01T10:30';
  const ready=current.api.journeyTrip(current.input);assert.equal(ready.status,'ready');assert.equal(ready.plans[0].destinationInstant,'2026-10-01T08:25:00.000Z');assert.equal(ready.destinationWindow,'user-entered-only');assert.equal(ready.windowStatuses.destination.status,'known');assert.equal(ready.arrivalWindowVerification,'not-provider-verified');
  current.input.context.schedule.timeZone='UTC';const utc=current.api.journeyTrip(current.input);assert.equal(utc.status,'ready');assert.equal(utc.plans[0].destinationInstant,'2026-10-01T10:25:00.000Z');assert.equal(utc.timeZone,'UTC');
  windows.destination.latestLocal=null;const missing=current.api.journeyTrip(current.input);assert.equal(missing.status,'incomplete');assert.equal(missing.windowStatuses.destination.status,'unknown');assert.ok(missing.contextIssues.some(issue=>issue.code==='arrival-window-missing'&&issue.stopId===null));assert.equal(missing.recommendedPlanId,null);
});

test('a delayed finite purchase can reach a no-wait destination when the cheaper early transaction cannot',()=>{
  const current=fixture(),windows=withArrivalWindows(current);windows.destination=enteredArrival('2026-10-01T10:30','2026-10-01T10:40');
  current.input.energy.stops[0].energyOffers=[{...current.input.energy.stops[0].energyOffers[0],id:'early',durationSeconds:0,costCents:1000},{...current.input.energy.stops[0].energyOffers[0],id:'delayed',durationSeconds:600,costCents:2000}];
  const result=current.api.journeyTrip(current.input);assert.equal(result.status,'ready');assert.equal(result.plans.length,1);assert.equal(result.plans[0].actions[0].offerId,'delayed');assert.equal(result.plans[0].destinationInstant,'2026-10-01T08:30:00.000Z');assert.equal(result.plans[0].energyAndDeclaredStopCostCents,2500);assert.equal(result.recommendedPlanId,result.plans[0].planId);assert.ok(result.constraintRejections.some(rejection=>rejection.code==='arrival-before-window'));
});

test('waiting is explicit, and waiting before a stop never supplies a qualifying break',()=>{
  const current=fixture(),windows=withArrivalWindows(current);windows.destination=enteredArrival('2026-10-01T10:30','2026-10-01T10:40');assert.equal(current.api.journeyTrip(current.input).status,'no-feasible');
  windows.destination.allowWait=true;const waited=current.api.journeyTrip(current.input);assert.equal(waited.status,'ready');assert.equal(waited.plans[0].timingRows.at(-1).waitingSeconds,300);assert.equal(waited.plans[0].finalContinuousDrivingSeconds,3600);assert.equal(waited.plans[0].elapsedSeconds,9000);
  windows.destination=uncheckedArrival();windows.stops[0]={stopId:'stop-0',...enteredArrival('2026-10-01T09:15','2026-10-01T09:30',true)};current.input.context.rules.maxContinuousDrivingSeconds=5400;current.input.context.schedule.stops[0].breakMinutes=0;current.input.context.restSeconds[0].seconds=0;
  const blocked=current.api.journeyTrip(current.input);assert.equal(blocked.status,'no-feasible');assert.ok(blocked.constraintIssues.includes('continuous-driving-limit'));assert.equal(blocked.recommendedPlanId,null);
  current.input.context.schedule.stops[0].breakMinutes=15;current.input.context.restSeconds[0].seconds=900;const explicit=current.api.journeyTrip(current.input);assert.equal(explicit.status,'ready');assert.equal(explicit.plans[0].timingRows[0].waitingSeconds,900);assert.equal(explicit.plans[0].timingRows[0].restSeconds,900);assert.equal(explicit.plans[0].finalContinuousDrivingSeconds,3600);
});

test('window evidence remains visible when essential clocks are missing and source expiry cannot be bypassed',()=>{
  const current=fixture(),windows=withArrivalWindows(current);windows.stops[0]={stopId:'stop-0',...enteredArrival(null,null)};windows.destination=enteredArrival('2026-10-25T02:30','2026-10-25T03:30');current.input.context.schedule.departureTime=null;
  const result=current.api.journeyTrip(current.input);assert.equal(result.status,'incomplete');assert.deepEqual(result.plans,[]);assert.deepEqual(result.windowStatuses,{stops:[{stopId:'stop-0',status:'unknown'}],destination:{status:'unknown'}});assert.ok(result.contextIssues.some(issue=>issue.code==='arrival-window-missing'&&issue.stopId==='stop-0'));assert.ok(result.contextIssues.some(issue=>issue.code==='arrival-window-ambiguous'&&issue.stopId===null));assert.ok(result.contextIssues.some(issue=>issue.code==='departure-time-missing'));
  current.setClock(CLOCK+900000);invalid(()=>current.api.journeyTrip(current.input));
});


test('joint whole-trip cap retains feasibility evidence without a budget-qualified winner',()=>{
  for(const [cap,status] of [[0,'exceeded'],[1499,'exceeded'],[1500,'unverified']]){
    const current=fixture();current.input.energy.ranking.maxCashCostCents=cap;const result=current.api.journeyTrip(current.input);
    assert.deepEqual(result.budget,{maxCashCostCents:cap,status,scope:'whole-trip-cash'});assert.equal(result.plans[0].budgetStatus,status);
    assert.equal(result.plans[0].eligible,false);assert.equal(result.plans[0].constraintsComplete,true);
    assert.equal(result.plans[0].knownSubtotalCents,1500);assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.destinationInstant,null);
    assert.equal(result.recommendationBasis,'cash-budget-'+status);assert.equal(current.lookups(),1);
  }
  const current=fixture(),legacy=current.api.journeyTrip(current.input);current.input.energy.ranking.maxCashCostCents=null;assert.deepEqual(current.api.journeyTrip(current.input),legacy);
});

function withMeals(current,overrides={}) {
 const stop=current.input.context.stops[0];
 current.input.context.meals={version:1,meals:[{stopId:stop.id,point:structuredClone(stop.point),intent:{meal:'lunch',localDate:'2026-10-01',timeZone:'Europe/Paris',start:'09:10',end:'09:30',minimumMinutes:15,...overrides}}]};
 return current.input.context.meals;
}
test('bound meal intent coexists with arrival windows and uses actual selected purchase clocks',()=>{
 const current=fixture();withMeals(current);withArrivalWindows(current);
 current.input.context.schedule.stops[0].activitySeconds=9000; // Presentation activity must not enter kernel clocks.
 const result=current.api.journeyTrip(current.input);
 assert.equal(result.status,'ready');assert.deepEqual(result.meals,current.input.context.meals);
 assert.deepEqual(result.mealWindowStatuses,[{stopId:'stop-0',status:'known'}]);
 assert.deepEqual(result.plans[0].timingRows[0].mealTiming,{status:'fits',startInstant:'2026-10-01T07:10:00.000Z',endInstant:'2026-10-01T07:25:00.000Z',timingOnly:true});
 current.input.context.meals.meals[0].intent.end='09:20';assert.equal(current.api.journeyTrip(current.input).status,'no-feasible');
});
test('meal intent binds exact break ID and point before private source or supplier access',()=>{
 for(const edit of [value=>{value.meals[0].stopId='wrong';},value=>{value.meals[0].point.coordinates[0]+=.01;},value=>{value.meals[0].point.label+=' wrong';},value=>{value.meals[0].intent.price=0;},value=>{delete value.meals[0];}]){
  const current=fixture();edit(withMeals(current));invalid(()=>current.api.journeyTrip(current.input));assert.equal(current.lookups(),0);
 }
 const stay=fixture('stay');withMeals(stay);invalid(()=>stay.api.journeyTrip(stay.input));assert.equal(stay.lookups(),0);
});
test('meal boundaries resolve in their own zone and DST uncertainty stays incomplete',()=>{
 const current=fixture();withMeals(current,{timeZone:'UTC',start:'07:10',end:'07:30'});
 assert.equal(current.api.journeyTrip(current.input).status,'ready');
 for(const [localDate,start,end] of [['2026-03-29','02:30','03:30'],['2026-10-25','02:30','03:30']]){
  withMeals(current,{localDate,start,end});const result=current.api.journeyTrip(current.input);
  assert.equal(result.status,'incomplete');assert.equal(result.recommendedPlanId,null);assert.deepEqual(result.mealWindowStatuses,[{stopId:'stop-0',status:'unknown'}]);assert.ok(result.contextIssues.some(row=>row.code==='meal-window-unknown'&&row.stopId==='stop-0'));
 }
});
