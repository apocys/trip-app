import test from 'node:test';
import assert from 'node:assert/strict';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {createStayQuoteRegistry} from '../server/stay-quotes.mjs';
import {RequestError} from '../shared/planner.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {HOTEL_SOURCE,HOTEL_DETAILS_SOURCE,validateHotelQuery} from '../server/hotels.mjs';
import {TOLL_SOURCE} from '../server/tolls.mjs';

// TEST ONLY immutable source snapshots and deterministic adapters. No accounts,
// routing, booking, toll provider or device capability is used by these tests.
const CLOCK=Date.parse('2026-10-01T12:00:00Z');
const origin={label:'TEST ONLY Tour Eiffel',coordinates:[2.29424,48.858264]},destination={label:'TEST ONLY Place Concorde',coordinates:[2.321554,48.867063]};
const party={adults:3,children:2,rooms:2};
const clone=value=>structuredClone(value);
const invalid=operation=>assert.rejects(operation,error=>error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST');
function fixture({kind='stay',count=1}={}) {
  let clock=CLOCK;const entries=new Map(),rateCalls=[],tollCalls=[];
  const registry=createStayQuoteRegistry({now:()=>clock});
  const candidates=Array.from({length:count},(_,index)=>{
    const token=String.fromCharCode(65+index).repeat(32),stopId=`stop-${index}`,point={label:`TEST ONLY public hotel ${index}`,coordinates:[2.295057+index*.001,48.87379]},roadId=`road-${index}`;
    const request={origin:clone(origin),destination:clone(destination),waypoints:[clone(point)]};
    const route={id:roadId,distanceMeters:200000,durationSeconds:7200,legs:[{distanceMeters:100000,durationSeconds:3600},{distanceMeters:100000,durationSeconds:3600}],geometry:{type:'LineString',coordinates:[origin.coordinates,point.coordinates,destination.coordinates].map(clone)}};
    entries.set(token,{request:clone(request),routes:[clone(route)],result:{status:'ready',...clone(request),routes:[clone(route)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(CLOCK).toISOString()},expiresAt:CLOCK+900000});
    const stop={id:stopId,point:clone(point),kind,reservation:'planned',checkin:kind==='stay'?'2026-10-03':null,checkout:kind==='stay'?'2026-10-04':null,phone:null,sourceUrl:null,party:kind==='stay'?clone(party):null};
    const energy={quoteToken:token,routeIds:[roadId],vehicle:{kind:'petrol',capacityMilliUnits:10000,initialMilliUnits:5000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},stops:[{id:stopId,point:clone(point),elapsedSeconds:300,costs:[{id:'additional-activity',cents:500}],energyRequired:true,energyOffers:[{id:'refill',purchaseMilliUnits:1000,fromMilliUnits:null,durationSeconds:300,costCents:1000+index*100,unknownComponents:[]}]}],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}};
    const journey={energy,context:{departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId,breakMinutes:kind==='break'?15:null,nextDepartureLocal:kind==='stay'?'2026-10-04T08:00':null}]},party:clone(party),stops:[stop],rules:{maxContinuousDrivingSeconds:16200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId,seconds:kind==='stay'?28800:900}]}};
    const search={coordinates:clone(point.coordinates),radiusKm:10,checkin:'2026-10-03',checkout:'2026-10-04',adults:3,children:[5,10],rooms:2,guestNationality:'FR',currency:'EUR'},query=validateHotelQuery(search,CLOCK),hotelId=`hotel-${index}`,offerId=`offer-${index}`;
    const price={currency:'EUR',totalCents:12050+index*1000,retailTotalCents:11000,publicPriceCents:12000,providerPublicSubtotalCents:12000+index*1000,excludedTaxesAndFeesCents:50,taxesAndFees:[{included:false,amountCents:50,currency:'EUR',description:'TEST ONLY fee'}],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true};
    const result={...query,status:'ready',environment:'production',sandbox:false,provider:'TEST ONLY normalized supplier',sourceUrl:HOTEL_SOURCE,fetchedAt:new Date(CLOCK).toISOString(),fromCache:false,hotels:[{id:hotelId,name:`TEST ONLY hotel ${index}`,address:point.label,coordinates:clone(point.coordinates),sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:offerId,checkin:query.checkin,checkout:query.checkout,nights:query.nights,occupancies:clone(query.occupancies),occupancyConfirmed:true,sandbox:false,price}]}]};
    const ticket=registry.register({result,request:search});assert.ok(ticket,'TEST ONLY registry fixture must be accepted');
    return {id:`itinerary-${index}`,journey,stays:kind==='stay'?[{stopId,quote:{quoteToken:ticket.quoteToken,hotelId,offerId,childAges:[5,10],guestNationality:'FR'}}]:[],tolls:'unknown'};
  });
  const options={now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken),resolveStayQuote:input=>{rateCalls.push(clone(input));return registry.resolve(input);},quoteTolls:async input=>{tollCalls.push(clone(input));return tollEvidence(input,clock);}};
  return {input:{candidates},entries,registry,options,rateCalls,tollCalls,setClock:value=>{clock=value;},getClock:()=>clock,api:()=>createItineraryComparisonService(options)};
}
function tollEvidence(input,clock) {return {status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',departureAt:input.departureAt,currency:'EUR',tollCents:250,hasTolls:true,observedAt:new Date(clock).toISOString()};}

test('selected whole-stay quote and declared purchases are counted once with private derived binding',async()=>{
  const current=fixture(),before=clone({input:current.input,entries:[...current.entries]}),result=await current.api().compare(current.input),plan=result.plans[0];
  assert.equal(result.status,'ready');assert.equal(plan.knownSubtotalCents,13550);assert.equal(plan.cashCostCents,null);assert.equal(plan.quotedStaysEnergyAndDeclaredCostCents,null);assert.equal(plan.actions.length,1);assert.equal(plan.actions[0].purchaseMilliUnits,1000);assert.equal(result.recommendedPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.totalTripCostCents,null);assert.equal(result.fullProductReady,false);assert.equal(current.tollCalls.length,0);
  assert.equal(current.rateCalls.length,2);for(const selection of current.rateCalls){const stop=current.input.candidates[0].journey.context.stops[0];assert.deepEqual(selection.point,stop.point);assert.deepEqual(selection.party,party);assert.equal(selection.checkin,stop.checkin);assert.equal(selection.checkout,stop.checkout);assert.deepEqual(selection.childAges,[5,10]);assert.equal(selection.guestNationality,'FR');}
  assert.equal(result.quoteExpiresAt,new Date(CLOCK+600000).toISOString());assert.equal(result.candidateContexts[0].stayQuotes[0].priceCents,12050);assert.equal(result.candidateContexts[0].stayQuotes[0].source.url,HOTEL_SOURCE);
  const serialized=JSON.stringify(result);for(const forbidden of ['quoteToken','coordinates','geometry',current.input.candidates[0].journey.energy.quoteToken,current.input.candidates[0].stays[0].quote.quoteToken])assert.ok(!serialized.includes(forbidden));assert.deepEqual({input:current.input,entries:[...current.entries]},before);
});

test('global known same-day alternatives share ranking and can yield a scoped winner',async()=>{
  const current=fixture({kind:'break',count:3});current.input.candidates.forEach(candidate=>{candidate.tolls='request';});
  // Semantic equality does not depend on JSON field insertion order.
  current.input.candidates[1].journey.context.party={rooms:2,children:2,adults:3};current.input.candidates[1].journey.context.rules=Object.fromEntries(Object.entries(current.input.candidates[1].journey.context.rules).reverse());current.input.ranking={maxExtraSeconds:null,valueOfTimeCentsPerHour:1000};
  const result=await current.api().compare(current.input);assert.equal(result.status,'ready');assert.equal(result.completeComparable,true);assert.ok(result.recommendedPlanId);assert.equal(result.plans.find(plan=>plan.planId===result.recommendedPlanId).candidateId,'itinerary-0');assert.equal(result.plans[0].quotedStaysEnergyAndDeclaredCostCents,1750);assert.equal(result.totalTripCostCents,null);assert.equal(current.tollCalls.length,3);assert.equal(current.rateCalls.length,0);assert.equal(result.candidateContexts.length,3);
  for(const [index,call]of current.tollCalls.entries()){assert.deepEqual(call.route,current.entries.get(current.input.candidates[index].journey.energy.quoteToken).routes[0].geometry);assert.equal(call.departureAt,'2026-10-03T06:00:00.000Z');assert.equal(call.paymentMethod,'cash');}
});

test('missing, mismatched and unavailable quotes remain explicit candidate obligations',async()=>{
  for(const edit of [candidate=>{candidate.stays[0].quote=null;},candidate=>{candidate.stays[0].quote.offerId='unmatched';},candidate=>{candidate.stays[0].quote.childAges=[10,5];},candidate=>{candidate.stays[0].quote.guestNationality='BE';},candidate=>{candidate.journey.context.stops[0].party=null;},candidate=>{candidate.journey.context.stops[0].checkin='2026-10-02';},candidate=>{candidate.journey.context.stops[0].party.adults=2;}]){
    const current=fixture({count:2});edit(current.input.candidates[1]);const result=await current.api().compare(current.input);assert.equal(result.candidateContexts.length,2);assert.equal(result.candidateContexts[1].stayQuotes[0].status,'unknown');assert.equal(result.recommendedPlanId,null);assert.equal(result.completeComparable,false);assert.ok(result.unknownCandidateIds.includes('itinerary-1')||result.constraintRejections.some(rejection=>rejection.candidateId==='itinerary-1'));
  }
  const unavailable=fixture();unavailable.options.resolveStayQuote=null;assert.equal((await unavailable.api().compare(unavailable.input)).candidateContexts[0].stayQuotes[0].status,'unknown');
});

test('strict selectors and reserved quote obligations reject client monetary authority before adapter work',async()=>{
  for(const edit of [input=>{input.priceCents=1;},input=>{input.candidates[0].priceCents=1;},input=>{input.candidates[0].stays[0].quote.priceCents=1;},input=>{input.candidates[0].stays[0].quote.guestNationality='fr';},input=>{input.candidates[0].stays[0].quote.childAges=[5];},input=>{input.candidates[0].stays[0].quote.quoteToken='short';},input=>{input.candidates[0].stays=[];},input=>{input.candidates[0].stays[0].stopId='wrong';},input=>{input.candidates[0].journey.energy.routeIds.push('another');},input=>{input.candidates[0].tolls='auto';},input=>{input.candidates[0].journey.energy.stops[0].costs.push({id:'hotel-quote',cents:1});},input=>{delete input.candidates[0];}]){
    const current=fixture();edit(current.input);await invalid(()=>current.api().compare(current.input));assert.equal(current.tollCalls.length,0);assert.equal(current.rateCalls.length,0);
  }
  const duplicate=fixture({count:2});duplicate.input.candidates[1].id=duplicate.input.candidates[0].id;await invalid(()=>duplicate.api().compare(duplicate.input));const tooMany=fixture({count:3});tooMany.input.candidates.push(clone(tooMany.input.candidates[0]));await invalid(()=>tooMany.api().compare(tooMany.input));
});

test('malformed, expired, stale or inconsistent source snapshots block every supplier probe',async()=>{
  for(const edit of [entry=>{entry.result.dataMode='sample';},entry=>{entry.result.source={url:'https://foreign.example'};},entry=>{entry.expiresAt=CLOCK;},entry=>{entry.result.fetchedAt=new Date(CLOCK-900001).toISOString();},entry=>{entry.result.fetchedAt=new Date(CLOCK-900000).toISOString();},entry=>{entry.result.fetchedAt=new Date(CLOCK+1).toISOString();},entry=>{delete entry.request;},entry=>{entry.result.waypoints=[];},entry=>{entry.routes[0].legs=[];entry.result.routes[0].legs=[];},entry=>{entry.routes[0].durationSeconds++;},entry=>{entry.request.waypoints[0].coordinates[0]+=.01;}]){
    const current=fixture();current.input.candidates[0].tolls='request';edit([...current.entries.values()][0]);await invalid(()=>current.api().compare(current.input));assert.equal(current.rateCalls.length,0);assert.equal(current.tollCalls.length,0);
  }
  const missing=fixture();missing.options.getRouteEntry=()=>null;await invalid(()=>missing.api().compare(missing.input));
});

test('a comparison cannot change endpoints, party, policy, inventory, ranking or departure between candidates',async()=>{
  for(const edit of [candidate=>{candidate.journey.context.party.adults=2;},candidate=>{candidate.journey.energy.vehicle.capacityMilliUnits++;},candidate=>{candidate.journey.energy.terminal.minimumMilliUnits++;},candidate=>{candidate.journey.energy.ranking.valueOfTimeCentsPerHour++;},candidate=>{candidate.journey.context.departureDate='2026-10-04';},candidate=>{candidate.journey.context.schedule.timeZone='UTC';},candidate=>{candidate.journey.context.rules.maxDailyDrivingSeconds++;},candidate=>{candidate.journey.context.initialContinuousDrivingSeconds++;}]){
    const current=fixture({count:2});edit(current.input.candidates[1]);await invalid(()=>current.api().compare(current.input));assert.equal(current.rateCalls.length,0);assert.equal(current.tollCalls.length,0);
  }
  const current=fixture({count:2}),entry=[...current.entries.values()][1];entry.request.origin.label='TEST ONLY another origin';entry.result.origin.label=entry.request.origin.label;await invalid(()=>current.api().compare(current.input));assert.equal(current.rateCalls.length,0);
});

test('overnight whole-polyline toll estimates retain explicit later-day tariff uncertainty',async()=>{
  const current=fixture();current.input.candidates[0].tolls='request';const result=await current.api().compare(current.input),plan=result.plans[0];assert.equal(current.tollCalls.length,1);assert.equal(plan.knownSubtotalCents,13800);assert.equal(plan.cashCostCents,null);assert.ok(plan.unknownComponents.some(component=>component.includes('toll-timing')));assert.equal(result.candidateContexts[0].tolls.status,'ready');assert.equal(result.candidateContexts[0].tollTimingStatus,'multi-day-unverified');assert.equal(result.recommendedPlanId,null);
});

test('quotes expire at their original observation even after an awaited explicit toll request',async()=>{
  const current=fixture();current.input.candidates[0].tolls='request';current.options.quoteTolls=async input=>{current.tollCalls.push(clone(input));current.setClock(CLOCK+600000);return tollEvidence(input,current.getClock());};
  const result=await current.api().compare(current.input);assert.equal(result.candidateContexts[0].stayQuotes[0].status,'unknown');assert.equal(result.plans[0].knownSubtotalCents,1750);assert.equal(result.recommendedPlanId,null);assert.equal(result.quoteExpiresAt,new Date(CLOCK+900000).toISOString());
  const old=fixture();old.setClock(CLOCK+599999);const before=await old.api().compare(old.input);assert.equal(before.candidateContexts[0].stayQuotes[0].status,'ready');assert.equal(before.quoteExpiresAt,new Date(CLOCK+600000).toISOString());
});

test('source expiration and cancellation after a toll await stop subsequent calls',async()=>{
  const expired=fixture({kind:'break',count:3});expired.input.candidates.forEach(candidate=>{candidate.tolls='request';});expired.options.quoteTolls=async input=>{expired.tollCalls.push(clone(input));expired.setClock(CLOCK+900000);return tollEvidence(input,expired.getClock());};await invalid(()=>expired.api().compare(expired.input));assert.equal(expired.tollCalls.length,1);
  const cancelled=fixture({kind:'break',count:3}),controller=new AbortController();cancelled.input.candidates.forEach(candidate=>{candidate.tolls='request';});cancelled.options.quoteTolls=async input=>{cancelled.tollCalls.push(clone(input));controller.abort();return tollEvidence(input,CLOCK);};await assert.rejects(()=>cancelled.api().compare(cancelled.input,{signal:controller.signal}),error=>error instanceof RequestError&&error.code==='REQUEST_INTERRUPTED');assert.equal(cancelled.tollCalls.length,1);
  const initial=fixture();const pre=new AbortController();pre.abort();await assert.rejects(()=>initial.api().compare(initial.input,{signal:pre.signal}),error=>error.code==='REQUEST_INTERRUPTED');assert.equal(initial.rateCalls.length,0);
});

test('toll evidence binds EUR cash source, vehicle, original departure and original freshness',async()=>{
  for(const edit of [value=>{value.currency='USD';},value=>{value.sourceUrl='https://foreign.example';},value=>{value.departureAt='2026-10-04T06:00:00.000Z';},value=>{value.paymentMethod='tag';},value=>{value.vehicleType='3Axles';},value=>{value.quoteKind='fixture';},value=>{value.tollCents=-1;},value=>{value.hasTolls=false;},value=>{value.observedAt=new Date(CLOCK-900000).toISOString();},value=>{value.observedAt=new Date(CLOCK+1).toISOString();}]){
    const current=fixture({kind:'break'});current.input.candidates[0].tolls='request';current.options.quoteTolls=async input=>{const value=tollEvidence(input,CLOCK);edit(value);return value;};const result=await current.api().compare(current.input);assert.equal(result.candidateContexts[0].tolls.status,'unknown');assert.equal(result.plans[0].cashCostCents,null);assert.equal(result.recommendedPlanId,null);
  }
  const cached=fixture({kind:'break'});cached.input.candidates[0].tolls='request';cached.options.quoteTolls=async input=>tollEvidence(input,CLOCK-899000);assert.equal((await cached.api().compare(cached.input)).quoteExpiresAt,new Date(CLOCK+1000).toISOString());
});

test('unknown toll choices and unresolved departure never trigger a supplier request',async()=>{
  const unknown=fixture({kind:'break',count:3});const result=await unknown.api().compare(unknown.input);assert.equal(unknown.tollCalls.length,0);assert.equal(result.recommendedPlanId,null);
  const missing=fixture({kind:'break'});missing.input.candidates[0].tolls='request';missing.input.candidates[0].journey.context.schedule.departureTime=null;const incomplete=await missing.api().compare(missing.input);assert.equal(missing.tollCalls.length,0);assert.equal(incomplete.status,'incomplete');assert.deepEqual(incomplete.plans,[]);assert.equal(incomplete.candidateContexts[0].tolls.reason,'departure-unknown');
});

test('unknown costs and new source obligations share a total 64-slot cap',async()=>{
  const current=fixture({kind:'break'}),stop=current.input.candidates[0].journey.energy.stops[0];stop.costs=Array.from({length:31},(_,index)=>({id:`declared-${index}`,cents:null}));stop.energyOffers[0].costCents=null;stop.energyOffers[0].unknownComponents=Array.from({length:32},(_,index)=>`fee-${index}`);
  await invalid(()=>current.api().compare(current.input));assert.equal(current.tollCalls.length,0);
  const aggregate=fixture({kind:'break',count:3});for(const candidate of aggregate.input.candidates){candidate.tolls='request';candidate.journey.energy.stops[0].costs=Array.from({length:22},(_,index)=>({id:`unknown-${index}`,cents:null}));}await invalid(()=>aggregate.api().compare(aggregate.input));assert.equal(aggregate.tollCalls.length,0);
});

test('unknown finite energy fees block a winner over otherwise known feasible alternatives',async()=>{
  const current=fixture({kind:'break',count:2});current.input.candidates.forEach(candidate=>{candidate.tolls='request';});current.input.candidates[1].journey.energy.stops[0].energyOffers[0].unknownComponents=['session-fee'];
  const result=await current.api().compare(current.input);assert.equal(result.status,'ready');assert.ok(result.plans.some(plan=>plan.candidateId==='itinerary-0'&&plan.cashCostCents===1750));assert.ok(result.plans.some(plan=>plan.candidateId==='itinerary-1'&&plan.cashCostCents===null));assert.deepEqual(result.unknownCandidateIds,['itinerary-1']);assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);
});

test('unresolved clocks and windows remain visible across all alternatives without provisional timestamps',async()=>{
  const current=fixture({kind:'break',count:2}),candidate=current.input.candidates[1];candidate.journey.context.arrivalWindows={version:1,stops:[{stopId:candidate.journey.context.stops[0].id,required:true,earliestLocal:null,latestLocal:'2026-10-03T10:00',allowWait:true}],destination:{required:true,earliestLocal:'2026-10-25T02:30',latestLocal:'2026-10-25T03:30',allowWait:true}};
  const result=await current.api().compare(current.input);assert.equal(result.status,'incomplete');assert.deepEqual(result.plans,[]);assert.equal(result.recommendedPlanId,null);assert.equal(result.destinationInstant,null);assert.deepEqual(result.candidateContexts[1].windowStatuses,{stops:[{stopId:'stop-1',status:'unknown'}],destination:{status:'unknown'}});assert.ok(result.candidateContexts[1].contextIssues.some(issue=>issue.code==='arrival-window-missing'));assert.ok(result.candidateContexts[1].contextIssues.some(issue=>issue.code==='arrival-window-ambiguous'));assert.ok(!JSON.stringify(result).includes('earliestLocal'));
});

test('missing current party cannot turn a selected supplier room rate into a known journey price',async()=>{
  const current=fixture();current.input.candidates[0].journey.context.party=null;const result=await current.api().compare(current.input);assert.equal(result.candidateContexts[0].stayQuotes[0].status,'unknown');assert.deepEqual(result.candidateContexts[0].stayQuotes[0].reasons,['current-party-missing']);assert.equal(result.recommendedPlanId,null);
  const full=fixture();full.input.candidates[0].tolls='request';full.input.candidates[0].journey.energy.stops[0].costs=Array.from({length:32},(_,index)=>({id:`extra-${index}`,cents:1}));await invalid(()=>full.api().compare(full.input));assert.equal(full.tollCalls.length,0);assert.equal(full.rateCalls.length,0);
});

test('global witness and UTF-8 response limits include candidate-specific source labels',async()=>{
  const current=fixture({kind:'break'}),candidate=current.input.candidates[0],journey=candidate.journey,entry=[...current.entries.values()][0],count=6;
  const stops=Array.from({length:count},(_,index)=>({...clone(journey.context.stops[0]),id:`stop-${'s'.repeat(90)}-${index}`,point:{label:`TEST ONLY stop ${index} ${'漢'.repeat(200)}`,coordinates:[2.294+index*.001,48.866]}}));
  const request={origin:clone(origin),destination:clone(destination),waypoints:stops.map(stop=>clone(stop.point))},route={id:'road-0',distanceMeters:7,durationSeconds:7,legs:Array.from({length:7},()=>({distanceMeters:1,durationSeconds:1})),geometry:{type:'LineString',coordinates:[origin,...request.waypoints,destination].map(point=>clone(point.coordinates))}};
  entry.request=clone(request);entry.routes=[clone(route)];entry.result={...entry.result,...clone(request),routes:[clone(route)]};journey.context.stops=stops;journey.context.schedule.stops=stops.map(stop=>({stopId:stop.id,breakMinutes:0,nextDepartureLocal:null}));journey.context.restSeconds=stops.map(stop=>({stopId:stop.id,seconds:0}));
  journey.energy.vehicle={kind:'petrol',capacityMilliUnits:1000000,initialMilliUnits:500000,reserveMilliUnits:0,consumptionMilliUnitsPer100Km:1};journey.energy.terminal={minimumMilliUnits:0,comparisonMode:'explicit-inventory-value',inventoryPriceMilliEurosPerUnit:0};
  journey.energy.stops=stops.map((stop,index)=>({id:stop.id,point:clone(stop.point),elapsedSeconds:0,costs:[],energyRequired:true,energyOffers:Array.from({length:2},(_,j)=>({id:`offer-${'o'.repeat(90)}-${j}`,purchaseMilliUnits:1000+(j?2**index:0),fromMilliUnits:null,durationSeconds:0,costCents:0,unknownComponents:[]}))}));
  assert.ok(Buffer.byteLength(JSON.stringify(journey))<=16384);const result=await current.api().compare(current.input);assert.ok(Buffer.byteLength(JSON.stringify(result))<=256*1024);assert.equal(result.status,'search-limit');assert.equal(result.search.truncationReason,'output-byte-limit');assert.equal(result.search.plans,result.plans.length);assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.constraintsComplete,false);assert.equal(result.destinationInstant,null);assert.equal(result.search.exhaustive,false);assert.deepEqual(result.search.limits,{maxLabels:10000,maxTransitions:100000,maxPlans:128});
  const ids=new Set(result.plans.map(plan=>plan.planId));assert.ok(result.frontiers.flatMap(group=>group.planIds).every(id=>ids.has(id)));assert.ok(result.plans.length>0);assert.deepEqual(result.unknownCandidateIds,['itinerary-0']);assert.ok(result.plans.every(plan=>plan.timingRows.every(row=>typeof row.stopLabel==='string')));assert.equal(current.tollCalls.length,0);
  // Independent alternative IDs can refer to the same provider road; one global
  // search budget covers all retained offers, not a fresh budget per candidate.
  current.input.candidates.push({...clone(candidate),id:'alternative-1'},{...clone(candidate),id:'alternative-2'});const global=await current.api().compare(current.input);assert.equal(global.status,'search-limit');assert.equal(global.search.exhaustive,false);assert.equal(global.recommendedPlanId,null);assert.ok(global.plans.length<=128);assert.ok(Buffer.byteLength(JSON.stringify(global))<=256*1024);assert.equal(global.candidateContexts.length,3);
});


test('advanced caps count selected whole stays and tolls once before rejecting known excess',async()=>{
  for(const [cap,status] of [[13799,'exceeded'],[13800,'unverified']]){
    const current=fixture(),candidate=current.input.candidates[0];candidate.tolls='request';candidate.journey.energy.ranking.maxCashCostCents=cap;
    const result=await current.api().compare(current.input);assert.equal(result.plans[0].knownSubtotalCents,13800);assert.equal(result.plans[0].cashCostCents,null);assert.equal(result.plans[0].budgetStatus,status);
    assert.deepEqual(result.budget,{maxCashCostCents:cap,status,scope:'whole-trip-cash'});assert.equal(result.plans[0].eligible,false);assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.destinationInstant,null);assert.equal(result.recommendationBasis,'cash-budget-'+status);
    assert.equal(current.rateCalls.length,2);assert.equal(current.tollCalls.length,1);
  }
  const current=fixture({kind:'break'});current.input.candidates[0].tolls='request';current.input.candidates[0].journey.energy.ranking.maxCashCostCents=1750;
  const result=await current.api().compare(current.input);assert.equal(result.plans[0].cashCostCents,1750);assert.equal(result.plans[0].budgetStatus,'unverified');assert.equal(result.recommendedPlanId,null);
});

test('advanced normalized caps form a common policy before paid tolls or rate lookups',async()=>{
  const unlimited=fixture({kind:'break',count:2});unlimited.input.candidates[1].journey.energy.ranking.maxCashCostCents=null;unlimited.input.ranking={valueOfTimeCentsPerHour:1000,maxExtraSeconds:null};
  assert.equal((await unlimited.api().compare(unlimited.input)).budget,undefined);
  for(const cap of [null,1751]){const current=fixture({count:2});current.input.candidates.forEach(row=>{row.tolls='request';row.journey.energy.ranking.maxCashCostCents=1750;});current.input.candidates[1].journey.energy.ranking.maxCashCostCents=cap;await invalid(()=>current.api().compare(current.input));assert.equal(current.rateCalls.length,0);assert.equal(current.tollCalls.length,0);}
  const mismatch=fixture();mismatch.input.candidates[0].journey.energy.ranking.maxCashCostCents=1750;mismatch.input.ranking={valueOfTimeCentsPerHour:1000,maxExtraSeconds:null,maxCashCostCents:1751};await invalid(()=>mismatch.api().compare(mismatch.input));assert.equal(mismatch.rateCalls.length,0);assert.equal(mismatch.tollCalls.length,0);
});

test('advanced cap uses re-resolved rates after paid work and does not retain expired hotel excess',async()=>{
  const current=fixture();current.input.candidates[0].tolls='request';current.input.candidates[0].journey.energy.ranking.maxCashCostCents=2000;
  current.options.quoteTolls=async input=>{current.tollCalls.push(clone(input));current.setClock(CLOCK+600000);return tollEvidence(input,current.getClock());};
  const result=await current.api().compare(current.input);assert.equal(result.plans[0].knownSubtotalCents,1750);assert.equal(result.plans[0].budgetStatus,'unverified');assert.equal(result.budget.status,'unverified');assert.equal(result.candidateContexts[0].stayQuotes[0].status,'unknown');assert.equal(current.tollCalls.length,1);assert.equal(current.rateCalls.length,2);
});


test('optional common ranking rejects an explicitly undefined or hidden budget before adapter work',async()=>{
  for(const decorate of [ranking=>{ranking.maxCashCostCents=undefined;},ranking=>{Object.defineProperty(ranking,'maxCashCostCents',{value:null});},ranking=>{Object.defineProperty(ranking,Symbol('cash-cap'),{value:100});}]){
    const current=fixture();current.input.candidates[0].tolls='request';current.input.ranking=clone(current.input.candidates[0].journey.energy.ranking);decorate(current.input.ranking);
    await invalid(()=>current.api().compare(current.input));assert.equal(current.tollCalls.length,0);assert.equal(current.rateCalls.length,0);
  }
});

function candidateMeal(candidate,overrides={}) {
 const stop=candidate.journey.context.stops[0];
 candidate.journey.context.meals={version:1,meals:[{stopId:stop.id,point:clone(stop.point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:00',end:'09:30',minimumMinutes:15,...overrides}}]};
 return candidate.journey.context.meals;
}
function basicMealsFixture(count=1) {
 const current=fixture({kind:'break',count});current.input.mode='roads-stays';
 for(const candidate of current.input.candidates){candidateMeal(candidate);const {energy,context}=candidate.journey;candidate.journey={road:{quoteToken:energy.quoteToken,routeId:energy.routeIds[0]},context:Object.fromEntries(['departureDate','schedule','party','stops','meals'].map(key=>[key,context[key]]))};}
 return current;
}
test('same meal policy at distinct reviewed venues can compare while dropped or changed intent cannot win',async()=>{
 const current=fixture({kind:'break',count:2});current.input.candidates.forEach(candidate=>candidateMeal(candidate));
 const result=await current.api().compare(current.input);assert.equal(result.status,'ready');
 assert.deepEqual(result.candidateContexts[1].meals,current.input.candidates[1].journey.context.meals);assert.deepEqual(result.candidateContexts[1].mealWindowStatuses,[{stopId:'stop-1',status:'known'}]);
 assert.ok(result.plans.every(plan=>plan.timingRows[0].mealTiming.status==='fits'));
 for(const edit of [candidate=>{delete candidate.journey.context.meals;},candidate=>{candidate.journey.context.meals.meals=[];},candidate=>{candidate.journey.context.meals.meals[0].intent.minimumMinutes=20;},candidate=>{candidate.journey.context.meals.meals[0].intent.end='10:00';}]){
  const other=fixture({kind:'break',count:2});other.input.candidates.forEach(candidate=>{candidateMeal(candidate);candidate.tolls='request';});edit(other.input.candidates[1]);await invalid(()=>other.api().compare(other.input));assert.equal(other.rateCalls.length,0);assert.equal(other.tollCalls.length,0);
 }
});
test('basic complete-plan meal timing evaluates authoritative route and declared sequential activity',async()=>{
 const current=basicMealsFixture();current.input.candidates[0].journey.context.totalBudgetCents=0;
 let result=await current.api().compare(current.input),plan=result.plans[0];
 assert.equal(result.status,'incomplete');assert.equal(result.energyStatus,'unknown');assert.equal(plan.mealsEligible,true);assert.equal(plan.constraintsComplete,false);assert.equal(plan.totalTripCostCents,null);assert.equal(result.recommendedPlanId,null);
 assert.deepEqual(plan.mealTiming.rows[0],{stopId:'stop-0',intent:current.input.candidates[0].journey.context.meals.meals[0].intent,status:'fits',startInstant:'2026-10-03T07:00:00.000Z',endInstant:'2026-10-03T07:15:00.000Z',timingOnly:true});
 assert.deepEqual(result.candidateContexts[0].meals,current.input.candidates[0].journey.context.meals);
 current.input.candidates[0].journey.context.schedule.stops[0].activitySeconds=1800;
 result=await current.api().compare(current.input);assert.equal(result.plans[0].mealsEligible,false);assert.equal(result.plans[0].mealTiming.rows[0].status,'outside-window');
 current.input.candidates[0].journey.context.schedule.stops[0].activitySeconds=null;
 result=await current.api().compare(current.input);assert.equal(result.plans[0].mealTiming.rows[0].status,'unknown');assert.equal(result.plans[0].mealsEligible,false);
 current.input.candidates[0].journey.context.schedule.stops[0].activitySeconds=0;current.input.candidates[0].journey.context.schedule.stops[0].breakMinutes=10;
 result=await current.api().compare(current.input);assert.equal(result.plans[0].mealTiming.rows[0].status,'too-short');assert.equal(result.plans[0].mealsEligible,false);
});
test('basic meal bindings and changed meal policies fail before optional paid stay resolvers',async()=>{
 for(const edit of [candidate=>{candidate.journey.context.meals.meals[0].point.coordinates[0]+=.01;},candidate=>{candidate.journey.context.meals.meals[0].stopId='missing';},candidate=>{candidate.journey.context.meals.meals[0].intent.rating=5;}]){
  const current=basicMealsFixture();edit(current.input.candidates[0]);await invalid(()=>current.api().compare(current.input));assert.equal(current.rateCalls.length,0);assert.equal(current.tollCalls.length,0);
 }
 const current=basicMealsFixture(2);delete current.input.candidates[1].journey.context.meals;await invalid(()=>current.api().compare(current.input));assert.equal(current.rateCalls.length,0);assert.equal(current.tollCalls.length,0);
 const good=basicMealsFixture(2);const result=await good.api().compare(good.input);assert.ok(result.plans.every(plan=>plan.mealsEligible));
});

test('basic meal zones and missing clocks preserve unknown evidence without a feasibility claim',async()=>{
 const current=basicMealsFixture(),candidate=current.input.candidates[0];
 candidate.journey.context.meals.meals[0].intent={meal:'lunch',localDate:'2026-10-03',timeZone:'UTC',start:'07:00',end:'07:30',minimumMinutes:15};
 assert.equal((await current.api().compare(current.input)).plans[0].mealsEligible,true);
 for(const [localDate,start,end] of [['2026-03-29','02:30','03:30'],['2026-10-25','02:30','03:30']]){
  candidate.journey.context.meals.meals[0].intent={meal:'lunch',localDate,timeZone:'Europe/Paris',start,end,minimumMinutes:15};
  const result=await current.api().compare(current.input);assert.equal(result.plans[0].mealTiming.rows[0].status,'unknown');assert.equal(result.plans[0].mealsEligible,false);assert.equal(result.status,'incomplete');assert.equal(result.recommendedPlanId,null);
 }
 candidate.journey.context.departureDate=null;
 const missing=await current.api().compare(current.input);assert.equal(missing.plans[0].mealTiming.rows[0].startInstant,null);assert.equal(missing.plans[0].mealTiming.rows[0].endInstant,null);assert.equal(missing.plans[0].mealsEligible,false);
});
test('meal notes attached to a stay never trigger its paid quote resolver in either protocol',async()=>{
 for(const mode of ['advanced','roads-stays']){
  const current=fixture();const candidate=current.input.candidates[0];candidateMeal(candidate);candidate.tolls='request';
  if(mode==='roads-stays'){
   current.input.mode=mode;candidate.tolls='unknown';const {energy,context}=candidate.journey;
   candidate.journey={road:{quoteToken:energy.quoteToken,routeId:energy.routeIds[0]},context:Object.fromEntries(['departureDate','schedule','party','stops','meals'].map(key=>[key,context[key]]))};
  }
  let sourceReads=0;current.options.getRouteEntry=()=>{sourceReads++;return [...current.entries.values()][0];};
  await invalid(()=>current.api().compare(current.input));assert.equal(current.rateCalls.length,0);assert.equal(current.tollCalls.length,0);assert.equal(sourceReads,0);
 }
});
