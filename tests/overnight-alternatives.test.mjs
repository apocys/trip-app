import test from 'node:test';
import assert from 'node:assert/strict';
import {overnightHotelChoices,overnightStaySlots,prepareOvernightAlternatives} from '../public/overnight-alternatives.mjs';
import {captureItineraryPlan,retainItineraryHotelQuotes,itineraryCollectedHotelOptions} from '../public/itinerary-comparison-ui.mjs';
const time=Date.parse('2026-10-02T08:00:00Z'),iso=offset=>new Date(time+offset).toISOString(),query={checkin:'2026-10-02',checkout:'2026-10-03',adults:2,rooms:1,children:[],guestNationality:'FR'},party={adults:2,children:0,rooms:1};
const point=(label,coordinates)=>({label,coordinates});
const source={name:'OSRM · configured road service',url:'https://project-osrm.org/'};
function current(){
 const stops=[{id:'break',point:point('TEST ONLY Fuel stop',[2.2,48.2]),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null},{id:'stay',point:point('TEST ONLY Original hotel',[2.4,48.8]),kind:'stay',reservation:'planned',checkin:query.checkin,checkout:query.checkout,party,phone:'+33123456789',sourceUrl:'https://example.com/old'},{id:'confirmed',point:point('TEST ONLY Confirmed hotel',[2.8,48.9]),kind:'stay',reservation:'confirmed',checkin:'2026-10-03',checkout:'2026-10-04',party,phone:'+33123456780',sourceUrl:'https://example.com/confirmed'}];
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[{stopId:'break',breakMinutes:15,nextDepartureLocal:null},{stopId:'stay',breakMinutes:null,nextDepartureLocal:'2026-10-03T09:00'},{stopId:'confirmed',breakMinutes:null,nextDepartureLocal:'2026-10-04T09:00'}]};
 const energy={quoteToken:'r'.repeat(32),routeIds:['original'],vehicle:{kind:'petrol',capacityMilliUnits:50000,initialMilliUnits:40000,reserveMilliUnits:5000,consumptionMilliUnitsPer100Km:6000},stops:stops.map(stop=>({id:stop.id,point:stop.point,elapsedSeconds:stop.kind==='break'?0:1800,costs:[{id:'other-stop',cents:null}],energyRequired:false,energyOffers:[]})),terminal:{minimumMilliUnits:5000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:1800}};
 const context={departureDate:query.checkin,schedule,party,stops,rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:stops.map(stop=>({stopId:stop.id,seconds:stop.kind==='stay'?28800:900})),arrivalWindows:{version:1,stops:stops.map(stop=>({stopId:stop.id,required:false,earliestLocal:null,latestLocal:null,allowWait:false})),destination:{required:false,earliestLocal:null,latestLocal:null,allowWait:false}}};
 const origin=point('TEST ONLY Origin',[2,48]),destination=point('TEST ONLY Destination',[3,49]);
 const result=roadResult({origin,destination,waypoints:stops.map(stop=>stop.point)});result.routes[0].id='original';result.quoteToken=energy.quoteToken;
 return {journey:{energy,context},snapshot:{origin,destination,historical:false,selectedRouteId:'original',stops,result},settings:{party,departureDate:query.checkin,preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120}},schedule,sourceExpiry:iso(900000),energyDraft:{joint:true,capacity:'50',stops:stops.map(stop=>({id:stop.id,pause:stop.kind==='stay'?'30':'0',rest:'480',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind}))},staySelections:{}};
}
function hotelResult(){return {status:'ready',environment:'production',sandbox:false,quoteToken:'h'.repeat(32),quoteExpiresAt:iso(600000),fetchedAt:iso(0),hotels:[1,2,3].map(i=>({id:`hotel-${i}`,name:`TEST ONLY Hotel ${i}`,address:`${i} Test street`,coordinates:[2.3+i*.1,48.9],phone:'+33123456789',sourceUrl:`https://example.com/hotel-${i}`,sandbox:false,offers:[{id:`offer-${i}`,roomName:'Double room',checkin:query.checkin,checkout:query.checkout,occupancyConfirmed:true,sandbox:false,price:{complete:true,totalCents:10000*i,currency:'EUR'}}]}))};}
function roadResult(request,index=1){return {status:'ready',historical:false,dataMode:'provider-reference',providerMode:'configured',source,quoteToken:String(index).padStart(32,'n'),fetchedAt:iso(0),quoteExpiresAt:iso(900000),...structuredClone(request),routes:[{id:`new-${index}`,distanceMeters:4000,durationSeconds:7200,legs:Array.from({length:4},()=>({distanceMeters:1000,durationSeconds:1800})),geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(p=>p.coordinates)}}]};}
function setup(){const result=hotelResult();return {result,choices:overnightHotelChoices(result,query,{now:time}),hotelRecords:retainItineraryHotelQuotes([],result,query,{now:time})};}
const deps=route=>({route,now:()=>time,wait:async()=>{},isCurrent:()=>true});

test('incompatible existing plans are rejected before any road provider call',async()=>{
 const value=current(),other=current();other.settings.party={...party,adults:3};other.journey.energy.vehicle.initialMilliUnits=30000;
 const existing=captureItineraryPlan(other,{},[],{id:'other',now:time}),{choices,hotelRecords}=setup();let calls=0;
 await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords,existingPlans:[existing]},deps(async request=>{calls++;return roadResult(request);})),/invalid/);
 assert.equal(calls,0);
});

test('source choices require exact provider points, dates, occupancy and nonsandbox tickets',()=>{
 assert.equal(setup().choices.length,3);
 for(const mutate of [r=>r.sandbox=true,r=>r.environment='sandbox',r=>r.fetchedAt=iso(1),r=>r.quoteExpiresAt=iso(0),r=>r.quoteToken='bad',r=>r.hotels.forEach(h=>h.coordinates=null),r=>r.hotels.forEach(h=>h.coordinates=[181,0]),r=>r.hotels.forEach(h=>h.offers[0].occupancyConfirmed=false),r=>r.hotels.forEach(h=>h.offers[0].checkout='2026-10-04')]){const result=hotelResult();mutate(result);assert.deepEqual(overnightHotelChoices(result,query,{now:time}),[]);}
 assert.deepEqual(overnightHotelChoices(hotelResult(),{...query,checkin:'2026-02-30'},{now:time}),[]);
 const choices=setup().choices;assert.equal(choices[0].price.totalCents,10000);assert.equal(choices[0].quote.totalCents,undefined);assert.throws(()=>choices[0].point.coordinates.push(1));
});
test('eligible slots require planned matching nights and party; locked stays never qualify',()=>{
 const value=current(),{result}=setup();const slots=overnightStaySlots(value,result,query,{now:time});assert.deepEqual(slots.map(row=>row.id),['stay']);
 for(const mutate of [v=>v.snapshot.stops[1].reservation='confirmed',v=>v.settings.party={...party,adults:3},v=>v.journey.energy.stops[1].energyRequired=true,v=>v.journey.energy.stops[1].costs[0].cents=0,v=>v.journey.energy.stops[1].energyOffers=[{}],v=>v.journey.context.arrivalWindows.stops[1].required=true,v=>v.energyDraft.stops[1].cost='0',v=>v.energyDraft.stops[1].required=true,v=>v.energyDraft.stops[1].offers=[{}],v=>v.energyDraft.stops[1].window.required=true,v=>v.energyDraft.stops.splice(1,1),v=>v.energyDraft.stops[1].pointIdentity='stale-point']){const next=current();mutate(next);assert.deepEqual(overnightStaySlots(next,result,query,{now:time}),[]);}
});
test('prepare changes exactly one hotel point, retains confirmed stops and all scheduling/energy assumptions',async()=>{
 const value=current(),before=structuredClone(value),{choices,hotelRecords}=setup();const requests=[];
 const plans=await prepareOvernightAlternatives(value,{stopId:'stay',choices:choices.slice(0,2),hotelRecords},deps(async request=>{requests.push(request);return roadResult(request,requests.length);}));
 assert.equal(plans.length,2);assert.deepEqual(value,before);
 for(const [index,plan] of plans.entries()){
  assert.deepEqual(plan.settings,before.settings);assert.deepEqual(plan.schedule,before.schedule);
  assert.deepEqual(plan.snapshot.stops[0],before.snapshot.stops[0]);assert.deepEqual(plan.snapshot.stops[2],before.snapshot.stops[2]);
  assert.deepEqual(plan.journey.context.rules,before.journey.context.rules);assert.deepEqual(plan.journey.context.restSeconds,before.journey.context.restSeconds);assert.deepEqual(plan.journey.context.arrivalWindows,before.journey.context.arrivalWindows);
  assert.deepEqual(plan.journey.energy.vehicle,before.journey.energy.vehicle);assert.deepEqual(plan.journey.energy.stops[0],before.journey.energy.stops[0]);
  assert.equal(plan.snapshot.stops[1].id,'stay');assert.equal(plan.snapshot.stops[1].reservation,'planned');assert.deepEqual(plan.snapshot.stops[1].party,party);
  assert.deepEqual(plan.journey.energy.stops[1].point,choices[index].point);assert.equal(plan.journey.energy.stops[1].costs[0].cents,null);
  assert.equal(plan.stays[0].quote.hotelId,choices[index].hotelId);assert.equal(plan.stays[0].quote.totalCents,undefined);assert.equal(plan.stays[1].quote,null);
  assert.equal(plan.energyDraft.stops[1].pointIdentity,JSON.stringify(choices[index].point));assert.equal(plan.energyDraft.stops[1].rest,'480');assert.equal(plan.energyDraft.stops[1].pause,'30');assert.deepEqual(plan.energyDraft.stops[2],before.energyDraft.stops[2]);
  assert.deepEqual(Object.keys(requests[index]).sort(),['destination','origin','waypoints']);assert.deepEqual(requests[index].waypoints,plan.snapshot.stops.map(row=>row.point));
  assert.throws(()=>plan.journey.energy.vehicle.initialMilliUnits++);
 }
});
test('all invalid or duplicate selections fail before any external request',async()=>{
 const {choices,hotelRecords}=setup();
 const batches=[[],Array(4).fill(choices[0]),[choices[0],choices[0]],[{...choices[0],point:{...choices[0].point,coordinates:[2,48]}}],[{...choices[0],quote:{...choices[0].quote,offerId:'forged'}}]];
 for(const selected of batches){let calls=0;await assert.rejects(prepareOvernightAlternatives(current(),{stopId:'stay',choices:selected,hotelRecords},deps(async()=>{calls++;})));assert.equal(calls,0);}
 for(const modify of [v=>v.snapshot.stops[1].reservation='confirmed',v=>v.journey.energy.stops[1].costs[0].cents=1,v=>v.journey.energy.stops[1].energyOffers=[{}],v=>v.journey.context.arrivalWindows.stops[1].required=true]){const value=current();modify(value);let calls=0;await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords},deps(async()=>{calls++;})));assert.equal(calls,0);}
 const duplicate=hotelResult();duplicate.hotels[0].coordinates=current().snapshot.stops[0].point.coordinates;const duplicateChoices=overnightHotelChoices(duplicate,query,{now:time}),records=retainItineraryHotelQuotes([],duplicate,query,{now:time});let calls=0;
 await assert.rejects(prepareOvernightAlternatives(current(),{stopId:'stay',choices:[duplicateChoices[0]],hotelRecords:records},deps(async()=>{calls++;})),/duplicate/);assert.equal(calls,0);
});
test('fastest coherent same-provider road is selected, with invalid alternatives rejected independently',async()=>{
 const {choices,hotelRecords}=setup();const plans=await prepareOvernightAlternatives(current(),{stopId:'stay',choices:[choices[0]],hotelRecords},deps(async request=>{
  const result=roadResult(request),fast=structuredClone(result.routes[0]);fast.id='fast';fast.durationSeconds=3600;fast.legs.forEach(leg=>leg.durationSeconds=900);
  const malformed=structuredClone(fast);malformed.id='malformed';malformed.durationSeconds=0;malformed.geometry.coordinates=[];
  result.routes=[malformed,result.routes[0],fast];return result;
 }));assert.equal(plans[0].snapshot.selectedRouteId,'fast');assert.equal(plans[0].journey.energy.routeIds[0],'fast');
 for(const mutate of [r=>r.source={...source,url:'https://other.example/'},r=>r.sandbox=true,r=>r.routes[0].durationSeconds=10000001,r=>r.providerMode='reference',r=>r.origin.coordinates[0]=0,r=>r.waypoints.reverse(),r=>r.routes[0].legs.pop(),r=>r.routes[0].legs[0].durationSeconds+=1000,r=>r.quoteExpiresAt=iso(0),r=>r.fetchedAt=iso(1)]){
  await assert.rejects(prepareOvernightAlternatives(current(),{stopId:'stay',choices:[choices[0]],hotelRecords},deps(async request=>{const result=roadResult(request);mutate(result);return result;})),/unavailable/);
 }
});
test('source expiry or changed current context during a held response discards the entire batch',async()=>{
 const {choices,hotelRecords}=setup();
 for(const change of ['expiry','context','abort']){let clock=time,valid=true,calls=0;const controller=new AbortController(),value=current();
  await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:choices.slice(0,2),hotelRecords},{route:async request=>{calls++;if(calls===2){if(change==='expiry')clock+=600000;if(change==='context')valid=false;if(change==='abort')controller.abort();}return roadResult(request,calls);},now:()=>clock,wait:async()=>{},isCurrent:()=>valid,signal:controller.signal}),new RegExp(change==='expiry'?'expired':change==='context'?'changed':'cancelled'));
  assert.equal(calls,2);
 }
});
test('context mutation and expiry before paced requests prevent a subsequent supplier call',async()=>{
 const {choices,hotelRecords}=setup();
 for(const change of ['expiry','mutation','abort']){const value=current(),controller=new AbortController();let clock=time,calls=0;
  await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:choices.slice(0,2),hotelRecords},{route:async request=>{calls++;return roadResult(request,calls);},now:()=>clock,wait:async()=>{if(change==='expiry')clock+=600000;if(change==='mutation')value.schedule.departureTime='10:00';if(change==='abort')controller.abort();},signal:controller.signal}),new RegExp(change==='expiry'?'expired':change==='mutation'?'changed':'cancelled'));assert.equal(calls,1);
 }
});
test('explicit road starts are paced at one second and new roads cannot extend original source lifetime',async()=>{
 const value=current(),{choices,hotelRecords}=setup();value.sourceExpiry=iso(45000);let clock=time;const starts=[],waits=[];
 const plans=await prepareOvernightAlternatives(value,{stopId:'stay',choices,hotelRecords},{route:async request=>{starts.push(clock);return roadResult(request,starts.length);},now:()=>clock,wait:async ms=>{waits.push(ms);clock+=ms;}});
 assert.deepEqual(starts,[time,time+1000,time+2000]);assert.deepEqual(waits,[1000,1000]);assert.ok(plans.every(plan=>plan.expiry===time+45000));
});
test('other-night private quote selectors and source-bound fuel/EV prices retain their exact selectors and earliest lifetime',async()=>{
 for(const kind of ['fuel','ev']){
  const value=current(),{choices,hotelRecords}=setup(),other=hotelResult();other.quoteToken='o'.repeat(32);other.quoteExpiresAt=iso(300000);other.hotels=[{...other.hotels[0],id:'confirmed-hotel',coordinates:value.snapshot.stops[2].point.coordinates,offers:[{...other.hotels[0].offers[0],id:'confirmed-offer',checkin:'2026-10-03',checkout:'2026-10-04'}]}];
  const records=retainItineraryHotelQuotes(hotelRecords,other,{...query,checkin:'2026-10-03',checkout:'2026-10-04'},{now:time}),options=itineraryCollectedHotelOptions(records,value.snapshot.stops,{now:time});value.staySelections={confirmed:options[0].key};
  value.journey.energy.stops[0].energyOffers=[{id:'transaction',purchaseMilliUnits:10000,fromMilliUnits:kind==='ev'?10000:null,durationSeconds:600,costCents:null,unknownComponents:[]}];
  if(kind==='fuel'){value.journey.energy.fuelPrices=[{stopId:'break',offerId:'transaction',fuelToken:'f'.repeat(32),stationId:'station',fuel:'E10',compatible:true,extraCostCents:0}];value.fuelExpiry=iso(90000);}
  else{value.journey.energy.evSessions=[{stopId:'break',offerId:'transaction',sessionToken:'e'.repeat(32),tariffId:'tariff',plug:'ccs',powerKw:150,vehicleId:'vehicle',compatible:true,eligible:true,extraCostCents:0}];value.evExpiry=iso(80000);value.journey.energy.vehicle.kind='ev';}
  const plans=await prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords:records},deps(async request=>roadResult(request)));
  assert.equal(plans[0].stays[1].quote.hotelId,'confirmed-hotel');assert.deepEqual(plans[0].journey.energy[kind==='fuel'?'fuelPrices':'evSessions'],value.journey.energy[kind==='fuel'?'fuelPrices':'evSessions']);assert.equal(plans[0].expiry,time+(kind==='fuel'?90000:80000));
 }
});
test('failure of a later new road returns no captured subset and leaves current unchanged',async()=>{
 const value=current(),before=structuredClone(value),{choices,hotelRecords}=setup();let calls=0;
 await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:choices.slice(0,2),hotelRecords},deps(async request=>{calls++;if(calls===2)throw new Error('provider failed');return roadResult(request);})),/provider failed/);
 assert.equal(calls,2);assert.deepEqual(value,before);
});

test('mixed source searches and expired source search/details deadlines are rejected before any new road',async()=>{
 const {choices,hotelRecords}=setup(),other=hotelResult();other.quoteToken='x'.repeat(32);other.hotels[0].id='different-hotel';other.hotels[0].offers[0].id='different-offer';other.hotels[0].coordinates=[2.7,48.8];
 const otherChoices=overnightHotelChoices(other,query,{now:time}),records=retainItineraryHotelQuotes(hotelRecords,other,query,{now:time});let calls=0;
 await assert.rejects(prepareOvernightAlternatives(current(),{stopId:'stay',choices:[choices[0],otherChoices[0]],hotelRecords:records},deps(async()=>{calls++;})),/invalid/);assert.equal(calls,0);
 for(const field of ['roadExpiresAt','detailExpiresAt']){
  const result=hotelResult();result[field]=iso(0);
  assert.deepEqual(overnightHotelChoices(result,query,{now:time}),[]);
  const expiredRecords=structuredClone(hotelRecords);expiredRecords[0].result[field]=iso(0);
  await assert.rejects(prepareOvernightAlternatives(current(),{stopId:'stay',choices:[choices[0]],hotelRecords:expiredRecords},deps(async()=>{calls++;})),/expired/);assert.equal(calls,0);
 }
});
test('new road geometry must visit the exact requested waypoints in order within provider snap tolerance',async()=>{
 const {choices,hotelRecords}=setup();
 for(const transform of [points=>[points[0],points.at(-1)],points=>[points[0],...points.slice(1,-1).reverse(),points.at(-1)],points=>points.map(p=>[p[0]+1,p[1]+1])]){
  await assert.rejects(prepareOvernightAlternatives(current(),{stopId:'stay',choices:[choices[0]],hotelRecords},deps(async request=>{const result=roadResult(request);result.routes[0].geometry.coordinates=transform(result.routes[0].geometry.coordinates);return result;})),/unavailable/);
 }
});


test('original confirmed-address metadata is preserved privately and excluded from routing requests',async()=>{
 const value=current(),{choices,hotelRecords}=setup();value.snapshot.origin.source={name:'TEST ONLY Address provider',url:'https://example.com/address'};value.snapshot.origin.id='origin-address';value.snapshot.destination.id='destination-address';
 let request;
 const plans=await prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords},deps(async next=>{request=next;return roadResult(next);}));
 assert.deepEqual(plans[0].snapshot.origin,value.snapshot.origin);assert.deepEqual(plans[0].snapshot.destination,value.snapshot.destination);
 assert.deepEqual(Object.keys(request.origin).sort(),['coordinates','label']);assert.deepEqual(Object.keys(request.destination).sort(),['coordinates','label']);
});

test('served-safe ordered geometry projection handles antimeridian routes and bounded provider snapping',async()=>{
 const value=current(),positions=[[179.4,0],[179.7,0],[-179.6,0]];
 value.snapshot.origin.coordinates=[179,0];value.snapshot.destination.coordinates=[-179,0];
 value.snapshot.stops.forEach((stop,index)=>{stop.point.coordinates=positions[index];value.energyDraft.stops[index].pointIdentity=JSON.stringify(stop.point);});
 const original=roadResult({origin:{label:value.snapshot.origin.label,coordinates:value.snapshot.origin.coordinates},destination:{label:value.snapshot.destination.label,coordinates:value.snapshot.destination.coordinates},waypoints:value.snapshot.stops.map(stop=>stop.point)});
 original.quoteToken='r'.repeat(32);original.routes[0].id='original';value.snapshot.result=original;
 const result=hotelResult();result.hotels[0].coordinates=[179.9,0];const choices=overnightHotelChoices(result,query,{now:time}),records=retainItineraryHotelQuotes([],result,query,{now:time});
 const plans=await prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords:records},deps(async request=>{const response=roadResult(request);response.routes[0].geometry.coordinates=response.routes[0].geometry.coordinates.map(p=>[p[0],p[1]+.004]);return response;}));
 assert.equal(plans.length,1);assert.deepEqual(plans[0].snapshot.stops[1].point.coordinates,[179.9,0]);
});


test('trip departure mismatches and target nights before departure are rejected before any route call',async()=>{
 const {result,choices,hotelRecords}=setup();
 for(const mutate of [value=>value.settings.departureDate='2026-10-03',value=>{value.settings.departureDate='2026-10-03';value.journey.context.departureDate='2026-10-03';},value=>{value.settings.departureDate='2026-02-30';value.journey.context.departureDate='2026-02-30';}]){
  const value=current();mutate(value);let calls=0;
  assert.deepEqual(overnightStaySlots(value,result,query,{now:time}),[]);
  await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords},deps(async()=>{calls++;})),/invalid/);assert.equal(calls,0);
 }
});

// Ordinary trips keep their untouched draft without inventing vehicle assumptions.
function basicCurrent(){
 const value=current();value.mode='roads-stays';
 value.journey={road:{quoteToken:value.snapshot.result.quoteToken,routeId:value.snapshot.selectedRouteId},context:{departureDate:value.settings.departureDate,schedule:structuredClone(value.schedule),party:structuredClone(party),stops:structuredClone(value.snapshot.stops)}};
 value.energyDraft.joint=false;value.energyDraft.capacity='';
 value.energyDraft.stops.forEach(row=>{row.pause='';row.rest='';});
 return value;
}
test('basic overnight slots do not require capacity, consumption or energy assumptions',()=>{
 const value=basicCurrent(),{result}=setup();
 assert.deepEqual(overnightStaySlots(value,result,query,{now:time}).map(row=>row.id),['stay']);
 assert.equal(value.journey.energy,undefined);assert.equal(value.energyDraft.capacity,'');
});
test('basic overnight preparation replaces only the planned stay and keeps blank energy untouched',async()=>{
 const value=basicCurrent(),before=structuredClone(value),{choices,hotelRecords}=setup();let calls=0;
 const plans=await prepareOvernightAlternatives(value,{stopId:'stay',choices:choices.slice(0,2),hotelRecords},deps(async request=>roadResult(request,++calls)));
 assert.equal(calls,2);assert.deepEqual(value,before);
 for(const [index,plan]of plans.entries()){
  assert.equal(plan.mode,'roads-stays');assert.equal(plan.journey.energy,undefined);
  assert.equal(plan.journey.road.quoteToken,plan.snapshot.result.quoteToken);assert.equal(plan.journey.road.routeId,plan.snapshot.selectedRouteId);
  assert.deepEqual(plan.journey.context.stops,plan.snapshot.stops);assert.deepEqual(plan.schedule,before.schedule);assert.deepEqual(plan.settings,before.settings);
  assert.deepEqual(plan.snapshot.stops[0],before.snapshot.stops[0]);assert.deepEqual(plan.snapshot.stops[2],before.snapshot.stops[2]);
  assert.equal(plan.snapshot.stops[1].id,'stay');assert.deepEqual(plan.snapshot.stops[1].point,choices[index].point);
  assert.equal(plan.stays[0].quote.hotelId,choices[index].hotelId);assert.equal(plan.energyDraft.capacity,'');
  assert.deepEqual(plan.energyDraft.stops[0],before.energyDraft.stops[0]);assert.deepEqual(plan.energyDraft.stops[2],before.energyDraft.stops[2]);
  assert.equal(plan.energyDraft.stops[1].pointIdentity,JSON.stringify(choices[index].point));assert.equal(plan.energyDraft.stops[1].rest,'');
 }
});
test('basic overnight preparation still refuses confirmed stays and location-bound draft obligations before routing',async()=>{
 const {result,choices,hotelRecords}=setup();
 for(const mutate of [v=>v.snapshot.stops[1].reservation='confirmed',v=>v.energyDraft.stops[1].cost='0',v=>v.energyDraft.stops[1].required=true,v=>v.energyDraft.stops[1].offers=[{}],v=>v.energyDraft.stops[1].window.required=true,v=>v.energyDraft.stops[1].pointIdentity='other',v=>v.energyDraft.stops.splice(1,1)]){
  const value=basicCurrent();mutate(value);let calls=0;
  assert.deepEqual(overnightStaySlots(value,result,query,{now:time}),[]);
  await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords},deps(async request=>{calls++;return roadResult(request);})),/invalid/);assert.equal(calls,0);
 }
});
test('basic overnight preparation rejects advanced retained plans before any route call',async()=>{
 const existing=captureItineraryPlan(current(),{},[],{id:'advanced',now:time}),{choices,hotelRecords}=setup();let calls=0;
 await assert.rejects(prepareOvernightAlternatives(basicCurrent(),{stopId:'stay',choices:[choices[0]],hotelRecords,existingPlans:[existing]},deps(async request=>{calls++;return roadResult(request);})),/invalid/);assert.equal(calls,0);
});
test('basic overnight batches discard all plans on expiry, cancellation or changed context',async()=>{
 const {choices,hotelRecords}=setup();
 for(const change of ['expiry','context','abort']){
  let clock=time,valid=true,calls=0;const controller=new AbortController(),value=basicCurrent(),before=structuredClone(value);
  await assert.rejects(prepareOvernightAlternatives(value,{stopId:'stay',choices:choices.slice(0,2),hotelRecords},{route:async request=>{calls++;if(calls===2){if(change==='expiry')clock+=600000;if(change==='context')valid=false;if(change==='abort')controller.abort();}return roadResult(request,calls);},now:()=>clock,wait:async()=>{},isCurrent:()=>valid,signal:controller.signal}),new RegExp(change==='expiry'?'expired':change==='context'?'changed':'cancelled'));
  assert.equal(calls,2);assert.deepEqual(value,before);
 }
});
test('retained joint routing may preserve explicitly declared zero hotel fees; legacy and paid or energy-owning targets stay locked',async()=>{
 const value=current(),{result,choices,hotelRecords}=setup();value.energyDraft.stops[1].cost='0';value.journey.energy.stops[1].costs[0].cents=0;
 assert.deepEqual(overnightStaySlots(value,result,query,{now:time}),[]);assert.deepEqual(overnightStaySlots(value,result,query,{now:time,allowDeclaredZeroFees:true}).map(row=>row.id),['stay']);
 const [plan]=await prepareOvernightAlternatives(value,{stopId:'stay',choices:[choices[0]],hotelRecords},{...deps(async request=>roadResult(request)),allowDeclaredZeroFees:true});assert.equal(plan.energyDraft.stops[1].cost,'0');assert.equal(plan.journey.energy.stops[1].costs[0].cents,0);
 for(const change of [v=>v.energyDraft.stops[1].cost='1',v=>v.journey.energy.stops[1].costs[0].cents=1,v=>v.journey.energy.stops[1].energyRequired=true,v=>v.snapshot.stops[1].reservation='confirmed']){const forged=structuredClone(value);change(forged);assert.deepEqual(overnightStaySlots(forged,result,query,{now:time,allowDeclaredZeroFees:true}),[]);}
});
