import test from 'node:test';
import assert from 'node:assert/strict';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {createStayQuoteRegistry} from '../server/stay-quotes.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {HOTEL_SOURCE,HOTEL_DETAILS_SOURCE,validateHotelQuery} from '../server/hotels.mjs';
import {RequestError} from '../shared/planner.mjs';

// TEST ONLY private road/rate snapshots; no provider, booking or device calls.
const CLOCK=Date.parse('2026-10-01T12:00:00Z'),clone=value=>structuredClone(value);
const party={adults:2,children:0,rooms:1};
const invalid=operation=>assert.rejects(operation,error=>error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST');
function fixture(count=2) {
  let clock=CLOCK;const entries=new Map(),rates=[],tolls=[];
  const registry=createStayQuoteRegistry({now:()=>clock});
  const origin={label:'TEST ONLY Paris',coordinates:[2.29,48.85]},destination={label:'TEST ONLY Lyon',coordinates:[4.83,45.76]};
  const candidates=Array.from({length:count},(_,index)=>{
    const point={label:`TEST ONLY hotel ${index}`,coordinates:[3.1+index*.01,47.2]},token=String.fromCharCode(65+index).repeat(32),routeId=`road-${index}`;
    const request={origin:clone(origin),destination:clone(destination),waypoints:[clone(point)]};
    const route={id:routeId,distanceMeters:400000+index*2000,durationSeconds:14400+index*120,legs:[{distanceMeters:200000,durationSeconds:7200},{distanceMeters:200000+index*2000,durationSeconds:7200+index*120}],geometry:{type:'LineString',coordinates:[origin.coordinates,point.coordinates,destination.coordinates].map(clone)}};
    entries.set(token,{request:clone(request),routes:[clone(route)],result:{status:'ready',...clone(request),routes:[clone(route)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(CLOCK).toISOString()},expiresAt:CLOCK+900000});
    const stop={id:'night-1',point,kind:'stay',reservation:'planned',checkin:'2026-10-03',checkout:'2026-10-04',phone:null,sourceUrl:null,party:clone(party)};
    const search={coordinates:clone(point.coordinates),radiusKm:10,checkin:stop.checkin,checkout:stop.checkout,adults:2,children:[],rooms:1,guestNationality:'FR',currency:'EUR'},query=validateHotelQuery(search,CLOCK),hotelId=`hotel-${index}`,offerId=`offer-${index}`;
    const price={currency:'EUR',totalCents:10400+index*5000,retailTotalCents:10400+index*5000,publicPriceCents:10400+index*5000,providerPublicSubtotalCents:10400+index*5000,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true};
    const ticket=registry.register({request:search,result:{...query,status:'ready',environment:'production',sandbox:false,provider:'TEST ONLY supplier',sourceUrl:HOTEL_SOURCE,fetchedAt:new Date(CLOCK).toISOString(),fromCache:false,hotels:[{id:hotelId,name:point.label,address:point.label,coordinates:clone(point.coordinates),sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:offerId,checkin:stop.checkin,checkout:stop.checkout,nights:query.nights,occupancies:clone(query.occupancies),occupancyConfirmed:true,sandbox:false,price}]}]}});
    assert.ok(ticket);
    return {id:`candidate-${index}`,journey:{road:{quoteToken:token,routeId},context:{departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:null,stops:[{stopId:stop.id,breakMinutes:null,nextDepartureLocal:null}]},party:clone(party),stops:[clone(stop)]}},stays:[{stopId:stop.id,quote:{quoteToken:ticket.quoteToken,hotelId,offerId,childAges:[],guestNationality:'FR'}}],tolls:'unknown'};
  });
  const options={now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken),resolveStayQuote:input=>{rates.push(clone(input));return registry.resolve(input);},quoteTolls:async input=>{tolls.push(input);throw new Error('Basic mode must not call tolls');}};
  return {input:{mode:'roads-stays',candidates},entries,rates,tolls,options,api:()=>createItineraryComparisonService(options),setClock:value=>{clock=value;}};
}

test('basic comparison needs no energy or clock assumptions and binds source prices once',async()=>{
  const current=fixture(),before=clone({input:current.input,entries:[...current.entries]}),result=await current.api().compare(current.input);
  assert.equal(result.mode,'roads-stays');assert.equal(result.status,'incomplete');assert.equal(result.energyStatus,'unknown');assert.equal(result.completeComparable,false);assert.equal(result.constraintsComplete,false);assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.recommendationScope,'selected-roads-and-stay-quotes-only');assert.equal(result.totalTripCostCents,null);assert.equal(result.fullProductReady,false);
  assert.equal(result.plans.length,2);assert.deepEqual(result.plans.map(plan=>plan.knownSubtotalCents),[10400,15400]);
  for(const [index,plan] of result.plans.entries()){assert.equal(plan.candidateId,`candidate-${index}`);assert.equal(plan.routeId,`road-${index}`);assert.equal(plan.distanceMeters,400000+index*2000);assert.equal(plan.drivingSeconds,14400+index*120);assert.equal(plan.elapsedSeconds,null);assert.equal(plan.cashCostCents,null);assert.equal(plan.totalTripCostCents,null);assert.equal(plan.constraintsComplete,false);assert.ok(plan.unknownComponents.includes('energy'));assert.ok(plan.unknownComponents.includes('tolls'));}
  assert.equal(result.quoteExpiresAt,new Date(CLOCK+600000).toISOString());assert.equal(current.tolls.length,0);assert.equal(current.rates.length,4);assert.equal(result.candidateContexts[0].stayQuotes[0].hotelId,'hotel-0');assert.equal(result.candidateContexts[0].stayQuotes[0].offerId,'offer-0');
  for(const call of current.rates){const stop=current.input.candidates.find(row=>row.stays[0].quote.hotelId===call.hotelId).journey.context.stops[0];assert.deepEqual(call.point,stop.point);assert.deepEqual(call.party,party);assert.equal(call.checkin,stop.checkin);assert.equal(call.checkout,stop.checkout);}
  const serialized=JSON.stringify(result);for(const forbidden of ['quoteToken','coordinates','geometry','capacityMilliUnits'])assert.ok(!serialized.includes(forbidden));assert.deepEqual({input:current.input,entries:[...current.entries]},before);
});

test('basic DTO rejects energy, money, mixed modes and paid tolls before supplier work',async()=>{
  for(const edit of [input=>{input.ranking={};},input=>{input.mode='other';},input=>{input.candidates[0].journey.energy={};},input=>{input.candidates[0].journey.context.costs=[];},input=>{input.candidates[0].journey.road.routeIds=['road-0'];},input=>{input.candidates[0].journey.road.quoteToken='bad';},input=>{input.candidates[0].stays[0].quote.priceCents=0;},input=>{input.candidates[0].tolls='request';},input=>{input.candidates[0].stays=[];},input=>{input.candidates[0].stays[0].stopId='wrong';},input=>{input.candidates[0].journey.context.stops[0].costCents=0;},input=>{input.candidates[0].journey.context.schedule.stops=[];},input=>{input.candidates[1].id=input.candidates[0].id;},input=>{delete input.candidates[0];}]){
    const current=fixture();edit(current.input);await invalid(()=>current.api().compare(current.input));assert.equal(current.rates.length,0);assert.equal(current.tolls.length,0);
  }
});

test('hidden fields and oversized basic requests fail before source work',async()=>{
  for(const decorate of [input=>Object.defineProperty(input,'secret',{value:'hidden'}),input=>Object.defineProperty(input.candidates[0].journey.context,Symbol('secret'),{value:'hidden'}),input=>{input.candidates=Array.from({length:4},(_,index)=>({...clone(input.candidates[0]),id:'too-many-'+index}));},input=>{input.candidates[0].journey.context.stops[0].point.label='TEST ONLY '+ 'x'.repeat(70000);}]){const current=fixture();decorate(current.input);await invalid(()=>current.api().compare(current.input));assert.equal(current.rates.length,0);}
});

test('private roads enforce exact ordered points, identities, legs, geometry and expiry',async()=>{
  for(const edit of [entry=>{entry.expiresAt=CLOCK;},entry=>{entry.result.fetchedAt=new Date(CLOCK+1).toISOString();},entry=>{entry.result.fetchedAt=new Date(CLOCK-900000).toISOString();},entry=>{entry.result.dataMode='sample';},entry=>{entry.result.sandbox=true;},entry=>{entry.result.source={url:'https://foreign.example'};},entry=>{entry.result.waypoints=[];},entry=>{entry.routes[0].durationSeconds++;},entry=>{entry.routes[0].legs=[];entry.result.routes[0].legs=[];},entry=>{entry.routes[0].geometry.coordinates=[[2,40],[3,41]];entry.result.routes[0]=clone(entry.routes[0]);}]){
    const current=fixture();edit([...current.entries.values()][1]);await invalid(()=>current.api().compare(current.input));assert.equal(current.rates.length,0);
  }
  const wrong=fixture();wrong.input.candidates[1].journey.context.stops[0].point.coordinates[0]+=.001;await invalid(()=>wrong.api().compare(wrong.input));assert.equal(wrong.rates.length,0);
});

test('common endpoints, party, date and departure clocks are binding before supplier work',async()=>{
  for(const edit of [candidate=>{candidate.journey.context.party.adults=1;},candidate=>{candidate.journey.context.departureDate='2026-10-04';},candidate=>{candidate.journey.context.schedule.timeZone='UTC';},candidate=>{candidate.journey.context.schedule.departureTime='09:00';}]){
    const current=fixture();edit(current.input.candidates[1]);await invalid(()=>current.api().compare(current.input));assert.equal(current.rates.length,0);
  }
  const ownTimetable=fixture();ownTimetable.input.candidates[1].journey.context.schedule.stops[0].nextDepartureLocal='2026-10-04T09:00';assert.equal((await ownTimetable.api().compare(ownTimetable.input)).plans.length,2);
  const different=fixture(),entry=[...different.entries.values()][1];entry.request.origin.label='TEST ONLY another origin';entry.result.origin.label=entry.request.origin.label;await invalid(()=>different.api().compare(different.input));assert.equal(different.rates.length,0);
});

test('missing or mismatched stay evidence remains unknown without a cost winner',async()=>{
  for(const edit of [candidate=>{candidate.stays[0].quote=null;},candidate=>{candidate.stays[0].quote.offerId='wrong';},candidate=>{candidate.journey.context.stops[0].party.adults=1;},candidate=>{candidate.journey.context.stops[0].party=null;},candidate=>{candidate.journey.context.stops[0].checkin='2026-10-02';}]){
    const current=fixture();edit(current.input.candidates[1]);const result=await current.api().compare(current.input);assert.equal(result.plans[1].knownSubtotalCents,0);assert.ok(result.plans[1].unknownComponents.includes('stay:night-1'));assert.equal(result.candidateContexts[1].stayQuotes[0].status,'unknown');assert.equal(result.plans[1].cashCostCents,null);assert.equal(result.recommendedPlanId,null);
  }
});

test('post-await expiration removes old hotel amounts and road expiry rejects publication',async()=>{
  const hotel=fixture();hotel.options.resolveStayQuote=async input=>{hotel.rates.push(clone(input));const result=fixture().options.resolveStayQuote(input);hotel.setClock(CLOCK+600000);return result;};
  const result=await hotel.api().compare(hotel.input);assert.ok(result.plans.every(plan=>plan.knownSubtotalCents===0));assert.ok(result.candidateContexts.every(row=>row.stayQuotes[0].status==='unknown'));assert.equal(result.quoteExpiresAt,new Date(CLOCK+900000).toISOString());
  const road=fixture();road.options.resolveStayQuote=async()=>{road.setClock(CLOCK+900000);return null;};await invalid(()=>road.api().compare(road.input));
});

test('aborting during a source resolver stops later candidate probes',async()=>{
  const current=fixture(),controller=new AbortController();current.options.resolveStayQuote=async input=>{current.rates.push(clone(input));controller.abort();return null;};
  await assert.rejects(()=>current.api().compare(current.input,{signal:controller.signal}),error=>error.code==='REQUEST_INTERRUPTED');assert.equal(current.rates.length,1);assert.equal(current.tolls.length,0);
});


test('basic whole-trip caps bound quoted stays but keep missing energy and tolls unknown',async()=>{
  for(const [cap,status,plans] of [[0,'exceeded',['exceeded','exceeded']],[10399,'exceeded',['exceeded','exceeded']],[10400,'unverified',['unverified','exceeded']],[1000000000,'unverified',['unverified','unverified']]]){
    const current=fixture();current.input.candidates.forEach(row=>{row.journey.context.totalBudgetCents=cap;});const before=clone(current.input),result=await current.api().compare(current.input);
    assert.deepEqual(result.budget,{maxCashCostCents:cap,status,scope:'whole-trip-cash'});assert.deepEqual(result.plans.map(row=>row.budgetStatus),plans);assert.deepEqual(result.candidateContexts.map(row=>row.budgetStatus),plans);assert.deepEqual(result.candidateContexts.map(row=>row.quotedStaysCents),[10400,15400]);assert.ok(result.plans.every(row=>row.eligible===false));
    assert.equal(result.recommendationBasis,'cash-budget-'+status);assert.equal(result.recommendedPlanId,null);assert.equal(result.cheapestPlanId,null);assert.equal(result.completeComparable,false);assert.equal(result.totalTripCostCents,null);
    assert.equal(current.rates.length,4);assert.equal(current.tolls.length,0);assert.deepEqual(current.input,before);
  }
});

test('basic cap validation and common policy reject before source prices, while omitted and null remain unlimited',async()=>{
  const legacy=fixture(),unlimited=fixture();unlimited.input.candidates[1].journey.context.totalBudgetCents=null;
  const old=await legacy.api().compare(legacy.input),result=await unlimited.api().compare(unlimited.input);assert.deepEqual(result,old);assert.equal(Object.hasOwn(result,'budget'),false);
  for(const value of [-1,1.5,1000000001,'10400',undefined]){const current=fixture();current.input.candidates[0].journey.context.totalBudgetCents=value;await invalid(()=>current.api().compare(current.input));assert.equal(current.rates.length,0);assert.equal(current.tolls.length,0);}
  for(const value of [null,10401]){const current=fixture();current.input.candidates[0].journey.context.totalBudgetCents=10400;current.input.candidates[1].journey.context.totalBudgetCents=value;await invalid(()=>current.api().compare(current.input));assert.equal(current.rates.length,0);assert.equal(current.tolls.length,0);}
});

test('expired basic stay quotes cannot prove a budget excess from discarded amounts',async()=>{
  const current=fixture(1);current.input.candidates[0].journey.context.totalBudgetCents=10000;let calls=0;
  const resolve=current.options.resolveStayQuote;current.options.resolveStayQuote=value=>{const result=resolve(value);if(++calls===1)current.setClock(CLOCK+600000);return result;};
  const result=await current.api().compare(current.input);assert.equal(result.plans[0].knownSubtotalCents,0);assert.equal(result.plans[0].budgetStatus,'unverified');assert.equal(result.budget.status,'unverified');assert.equal(result.recommendedPlanId,null);assert.equal(current.tolls.length,0);
});


test('basic known partial stay subtotal disproves a cap despite another missing stay quote',async()=>{
  const current=fixture(1),candidate=current.input.candidates[0],context=candidate.journey.context,first=context.stops[0],missing={...clone(first),id:'night-two',checkin:'2026-10-04',checkout:'2026-10-05'},entry=[...current.entries.values()][0];
  context.stops.push(missing);context.schedule.stops.push({stopId:missing.id,breakMinutes:null,nextDepartureLocal:null});context.totalBudgetCents=10399;candidate.stays.push({stopId:missing.id,quote:null});
  entry.request.waypoints.push(clone(missing.point));entry.result.waypoints.push(clone(missing.point));
  for(const route of [entry.routes[0],entry.result.routes[0]]){route.legs=[{distanceMeters:100000,durationSeconds:3600},{distanceMeters:100000,durationSeconds:3600},{distanceMeters:200000,durationSeconds:7200}];route.geometry.coordinates.splice(2,0,clone(missing.point.coordinates));}
  const result=await current.api().compare(current.input);assert.equal(result.plans[0].knownSubtotalCents,10400);assert.equal(result.plans[0].cashCostCents,null);assert.ok(result.plans[0].unknownComponents.includes('stay:night-two'));assert.equal(result.plans[0].budgetStatus,'exceeded');assert.equal(result.budget.status,'exceeded');assert.equal(result.candidateContexts[0].quotedStaysCents,10400);assert.equal(result.candidateContexts[0].budgetStatus,'exceeded');assert.equal(result.recommendedPlanId,null);assert.equal(current.tolls.length,0);assert.equal(current.rates.length,2);
});

// The private source owns these exact ordered legs; hotel dates are declared,
// not a fabricated overnight duration or a promise of supplier availability.
function datedFixture({eightStops=false}={}) {
 const f=fixture(1),candidate=f.input.candidates[0],context=candidate.journey.context;
 context.schedule.departureTime=eightStops?'10:30':'09:00';
 context.schedule.stops[0].nextDepartureLocal='2026-10-04T09:00';
 if(eightStops){
  context.stops=Array.from({length:8},(_,i)=>{const isStay=i===2||i===5,day=i<3?3:i<6?4:5;return {id:'dated-'+i,point:{label:'TEST ONLY dated stop '+i,coordinates:[2.6+i*.2,48-i*.2]},kind:isStay?'stay':'break',reservation:'planned',checkin:isStay?'2026-10-0'+day:null,checkout:isStay?'2026-10-0'+(day+1):null,phone:null,sourceUrl:null,party:isStay?clone(party):null};});
  context.schedule.stops=context.stops.map(stop=>({stopId:stop.id,breakMinutes:stop.kind==='break'?45:null,nextDepartureLocal:stop.kind==='stay'?stop.checkout+'T10:30':null}));candidate.stays=context.stops.filter(stop=>stop.kind==='stay').map(stop=>({stopId:stop.id,quote:null}));
 }
 const entry=[...f.entries.values()][0],points=[entry.request.origin,...context.stops.map(stop=>stop.point),entry.request.destination],legCount=points.length-1;
 entry.request.waypoints=context.stops.map(stop=>clone(stop.point));entry.result.waypoints=clone(entry.request.waypoints);
 for(const route of [entry.routes[0],entry.result.routes[0]]){route.legs=Array.from({length:legCount},()=>({distanceMeters:10000,durationSeconds:eightStops?10800:7200}));route.distanceMeters=10000*legCount;route.durationSeconds=route.legs.reduce((sum,leg)=>sum+leg.durationSeconds,0);route.geometry.coordinates=points.map(point=>clone(point.coordinates));}
 return f;
}
test('basic qualified duration includes declared overnight departure and keeps cost and feasibility incomplete',async()=>{
 const f=datedFixture(),before=clone({input:f.input,entries:[...f.entries]}),result=await f.api().compare(f.input);
 assert.equal(result.plans[0].elapsedSeconds,26*3600);assert.equal(result.plans[0].drivingSeconds,4*3600);assert.equal(result.quoteExpiresAt,new Date(CLOCK+600000).toISOString());assert.equal(result.plans[0].cashCostCents,null);assert.equal(result.plans[0].constraintsComplete,false);assert.equal(result.energyStatus,'unknown');assert.equal(result.recommendedPlanId,null);assert.deepEqual({input:f.input,entries:[...f.entries]},before);
 f.input.candidates[0].journey.context.schedule.stops[0].nextDepartureLocal='2026-10-04T11:00';assert.equal((await f.api().compare(f.input)).plans[0].elapsedSeconds,28*3600);
});
test('eight exact stops include two fixed overnight departures and six meals rather than driving plus pauses',async()=>{
 const f=datedFixture({eightStops:true}),result=await f.api().compare(f.input);assert.equal(result.plans[0].elapsedSeconds,210600);assert.equal(result.plans[0].drivingSeconds,97200);assert.notEqual(result.plans[0].elapsedSeconds,97200+6*2700);assert.equal(result.plans[0].constraintsComplete,false);assert.equal(result.plans[0].cashCostCents,null);
});
test('basic same-day duration includes break and declared activity without assuming rest or waiting',async()=>{
 const f=datedFixture(),candidate=f.input.candidates[0],context=candidate.journey.context,stop=context.stops[0];Object.assign(stop,{kind:'break',party:null,checkin:null,checkout:null});candidate.stays=[];context.schedule.stops=[{stopId:stop.id,breakMinutes:30,nextDepartureLocal:null,activitySeconds:600}];
 context.meals={version:1,meals:[{stopId:stop.id,point:clone(stop.point),intent:{meal:'lunch',localDate:context.departureDate,timeZone:context.schedule.timeZone,start:'12:00',end:'14:00',minimumMinutes:30}}]};const result=await f.api().compare(f.input);assert.equal(result.plans[0].elapsedSeconds,16800);assert.equal(result.plans[0].mealsEligible,false,'a declared outside-window meal stays ineligible; no waiting is invented');assert.equal(f.rates.length,0);
});
test('missing, conflicting, DST and privately admitted rounding-boundary clocks remain unknown',async()=>{
 for(const edit of [c=>c.schedule.departureTime=null,c=>c.schedule.stops[0].nextDepartureLocal=null,c=>c.schedule.stops[0].activitySeconds=null,c=>c.stops[0].checkin='2026-10-02',c=>c.schedule.stops[0].nextDepartureLocal='2026-10-03T08:00',c=>{c.departureDate='2026-10-25';c.schedule.departureTime='02:30';},c=>{c.departureDate='2026-03-29';c.schedule.departureTime='02:30';},c=>{c.stops[0].kind='break';c.stops[0].checkin=null;c.stops[0].checkout=null;c.stops[0].party=null;c.schedule.stops[0].nextDepartureLocal=null;}]){
  const f=datedFixture(),candidate=f.input.candidates[0];edit(candidate.journey.context);if(candidate.journey.context.stops[0].kind==='break')candidate.stays=[];
  const result=await f.api().compare(f.input);assert.equal(result.plans[0].elapsedSeconds,null);
 }
 const f=datedFixture();for(const route of [[...f.entries.values()][0].routes[0],[...f.entries.values()][0].result.routes[0]])route.durationSeconds+=3;const result=await f.api().compare(f.input);assert.equal(result.plans[0].elapsedSeconds,null,'two legs accept discrepancy three privately, but dated schedule remains unqualified');
});
