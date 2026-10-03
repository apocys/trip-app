import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvArrivalService} from '../server/ev-arrival.mjs';
import {RequestError} from '../shared/planner.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// TEST ONLY private source snapshots; no provider, location or price API is called.
const CLOCK=Date.parse('2026-10-03T12:00:00Z'),TOKEN='T'.repeat(32);
function fixture(count=1){
 let clock=CLOCK,reads=0;
 const origin={label:'TEST ONLY origin',coordinates:[2.29,48.85]},destination={label:'TEST ONLY destination',coordinates:[2.33,48.85]};
 const stops=Array.from({length:count},(_,index)=>({id:`stop-${index}`,point:{label:`TEST ONLY charging stop ${index}`,coordinates:[2.3+index*.01,48.85]},kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}));
 const request={origin,destination,waypoints:stops.map(row=>row.point)},legs=Array.from({length:count+1},()=>({distanceMeters:100000,durationSeconds:3600}));
 const route={id:'road-test-only',distanceMeters:legs.reduce((s,r)=>s+r.distanceMeters,0),durationSeconds:legs.reduce((s,r)=>s+r.durationSeconds,0),legs,geometry:{type:'LineString',coordinates:[origin,...request.waypoints,destination].map(row=>row.coordinates)}};
 const entry={request:structuredClone(request),routes:[structuredClone(route)],result:{status:'ready',...structuredClone(request),routes:[structuredClone(route)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(CLOCK).toISOString()},expiresAt:CLOCK+900000};
 const journey={energy:{quoteToken:TOKEN,routeIds:[route.id],vehicle:{kind:'ev',capacityMilliUnits:80000,initialMilliUnits:60000,reserveMilliUnits:10000,consumptionMilliUnitsPer100Km:16000},stops:stops.map(row=>({id:row.id,point:structuredClone(row.point),elapsedSeconds:300,costs:[],energyRequired:false,energyOffers:[]})),terminal:{minimumMilliUnits:70000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:2000,maxExtraSeconds:0,maxCashCostCents:0}},context:{departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:stops.map(row=>({stopId:row.id,breakMinutes:15,nextDepartureLocal:null}))},party:{adults:2,children:0,rooms:1},stops,rules:{maxContinuousDrivingSeconds:16200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:stops.map(row=>({stopId:row.id,seconds:900}))}};
 const input={journey,stopId:stops.at(-1).id};
 const api=createEvArrivalService({now:()=>clock,getRouteEntry:()=>{reads++;return entry;}});
 return {api,input,entry,reads:()=>reads,setClock:value=>{clock=value;},sync:()=>{for(const row of [entry.routes[0],entry.result.routes[0]]){row.distanceMeters=row.legs.reduce((s,r)=>s+r.distanceMeters,0);row.durationSeconds=row.legs.reduce((s,r)=>s+r.durationSeconds,0);}}};
}
const invalid=operation=>assert.throws(operation,error=>error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST');
const unchecked=()=>({required:false,earliestLocal:null,latestLocal:null,allowWait:false});
function windows(current){const context=current.input.journey.context;context.arrivalWindows={version:1,stops:context.stops.map(row=>({stopId:row.id,...unchecked()})),destination:unchecked()};return context.arrivalWindows;}

test('private road arrival returns exact SOC and charging clock without target rest, destination or budget ranking',()=>{
 const current=fixture(),before=structuredClone({input:current.input,entry:current.entry}),result=current.api.evArrival(current.input);
 assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,44000);assert.equal(result.capacityMilliUnits,80000);assert.equal(result.socStart,55);assert.equal(result.arrivalInstant,'2026-10-03T07:00:00.000Z');assert.equal(result.chargingStartInstant,'2026-10-03T07:05:00.000Z');assert.equal(result.localDate,'2026-10-03');assert.equal(result.localTime,'09:05');assert.equal(result.startTimeMinutes,545);assert.equal(result.timeZone,'Europe/Paris');assert.equal(result.quoteExpiresAt,new Date(CLOCK+900000).toISOString());assert.equal(result.assessedAt,new Date(CLOCK).toISOString());assert.equal(result.stopLabel,current.input.journey.context.stops[0].point.label);
 assert.equal(result.payableQuote,false);assert.equal(result.fullProductReady,false);assert.equal(current.reads(),1);assert.deepEqual({input:current.input,entry:current.entry},before);
 for(const secret of [TOKEN,'quoteToken','coordinates','geometry','recommendedPlanId','cashCostCents'])assert.ok(!JSON.stringify(result).includes(secret));
});
test('target window waiting and overhead advance charging start but never count target rest',()=>{
 const current=fixture(),w=windows(current);w.stops[0]={stopId:'stop-0',required:true,earliestLocal:'2026-10-03T09:30',latestLocal:'2026-10-03T09:45',allowWait:true};
 current.input.journey.context.schedule.stops[0].breakMinutes=null;current.input.journey.context.restSeconds[0].seconds=null;
 const result=current.api.evArrival(current.input);assert.equal(result.status,'ready');assert.equal(result.arrivalInstant,'2026-10-03T07:00:00.000Z');assert.equal(result.chargingStartInstant,'2026-10-03T07:35:00.000Z');assert.equal(result.startTimeMinutes,575);
 w.stops[0].allowWait=false;assert.equal(current.api.evArrival(current.input).status,'no-feasible');
});
test('per-leg ceil Wh and actual prior pause clocks are preserved',()=>{
 const current=fixture(2);for(const row of [current.entry.routes[0],current.entry.result.routes[0]])row.legs.forEach(leg=>{leg.distanceMeters=1;});current.sync();
 const result=current.api.evArrival(current.input);assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,59998);assert.equal(result.socStart,74.9975);assert.equal(result.arrivalInstant,'2026-10-03T08:20:00.000Z');assert.equal(result.chargingStartInstant,'2026-10-03T08:25:00.000Z');
});
test('previous dated overnight and reviewed meal constraints remain in the prefix',()=>{
 const current=fixture(2),context=current.input.journey.context;
 Object.assign(context.stops[0],{kind:'stay',checkin:'2026-10-03',checkout:'2026-10-04'});Object.assign(context.schedule.stops[0],{breakMinutes:null,nextDepartureLocal:'2026-10-04T08:00'});context.restSeconds[0].seconds=28800;
 const overnight=current.api.evArrival(current.input);assert.equal(overnight.status,'ready');assert.equal(overnight.localDate,'2026-10-04');assert.equal(overnight.localTime,'09:05');assert.equal(overnight.fromMilliUnits,28000);
 const meal=fixture(2),ctx=meal.input.journey.context;ctx.meals={version:1,meals:[{stopId:'stop-0',point:structuredClone(ctx.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:05',end:'09:20',minimumMinutes:15}}]};
 assert.equal(meal.api.evArrival(meal.input).status,'ready');ctx.meals.meals[0].intent.end='09:19';assert.equal(meal.api.evArrival(meal.input).status,'no-feasible');
});
test('reserve and driving limits fail closed before target rest can reset them',()=>{
 for(const edit of [j=>{j.energy.vehicle.initialMilliUnits=25000;},j=>{j.context.rules.maxContinuousDrivingSeconds=3599;},j=>{j.context.rules.maxDailyDrivingSeconds=3599;}]){const current=fixture();edit(current.input.journey);assert.equal(current.api.evArrival(current.input).status,'no-feasible');}
});
test('unknown departure, counters, prefix rests and DST clocks never receive defaults',()=>{
 for(const edit of [j=>{j.context.departureDate=null;},j=>{j.context.schedule.departureTime=null;},j=>{j.context.initialDailyDrivingSeconds=null;},j=>{j.context.initialContinuousDrivingSeconds=null;}]){const current=fixture();edit(current.input.journey);assert.equal(current.api.evArrival(current.input).status,'incomplete');}
 const prior=fixture(2);prior.input.journey.context.schedule.stops[0].breakMinutes=null;prior.input.journey.context.restSeconds[0].seconds=null;assert.equal(prior.api.evArrival(prior.input).status,'incomplete');
 for(const date of ['2026-03-29','2026-10-25']){const current=fixture();current.input.journey.context.departureDate=date;current.input.journey.context.schedule.departureTime='02:30';assert.equal(current.api.evArrival(current.input).status,'incomplete');}
 const w=fixture();windows(w).stops[0]={stopId:'stop-0',required:true,earliestLocal:'2026-10-25T02:30',latestLocal:'2026-10-25T03:30',allowWait:true};assert.equal(w.api.evArrival(w.input).status,'incomplete');
});
test('nonterminating SOC stays incomplete while minute tariff input preserves the exact forecast clock',()=>{
 const soc=fixture();Object.assign(soc.input.journey.energy.vehicle,{capacityMilliUnits:60003,initialMilliUnits:50000});soc.input.journey.energy.terminal.minimumMilliUnits=50000;const a=soc.api.evArrival(soc.input);assert.equal(a.status,'incomplete');assert.equal(a.reason,'arrival-soc-unsupported');assert.ok(!Object.hasOwn(a,'socStart'));
 const time=fixture();time.input.journey.energy.stops[0].elapsedSeconds=337;const b=time.api.evArrival(time.input);assert.equal(b.status,'ready');assert.equal(b.chargingStartInstant,'2026-10-03T07:05:37.000Z');assert.equal(b.startTimeMinutes,545);assert.equal(b.startTimePrecision,'minute');assert.equal(b.arrivalTariffVerified,false);
});
test('complete final road and structural request are validated before detaching prefix',()=>{
 for(const edit of [v=>{v.forecast={socStart:90};},v=>{v.stopId='unknown';},v=>{v.journey.energy.routeIds.push('another');},v=>{v.journey.energy.vehicle.kind='petrol';},v=>{delete v.journey.energy.stops[0];},v=>{v.journey.energy.stops[0].arrivalMilliUnits=60000;},v=>{v.journey.context.stops[0].kind='stay';},v=>{v.journey.energy.stops[0].energyRequired=true;},v=>{v.journey.energy.stops[0].energyOffers=[{id:'charge',purchaseMilliUnits:1000,fromMilliUnits:44000,durationSeconds:60,costCents:null,unknownComponents:[]}];}]){const current=fixture();edit(current.input);invalid(()=>current.api.evArrival(current.input));}
 const meal=fixture();meal.input.journey.context.meals={version:1,meals:[{stopId:'stop-0',point:structuredClone(meal.input.journey.context.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:05',end:'09:20',minimumMinutes:15}}]};invalid(()=>meal.api.evArrival(meal.input));
 const road=fixture();road.entry.routes[0].legs[1].durationSeconds=999999;invalid(()=>road.api.evArrival(road.input));
 const all=fixture(2);all.input.stopId='stop-0';all.input.journey.energy.stops[1].energyOffers=[{id:'charge',purchaseMilliUnits:1000,fromMilliUnits:28000,durationSeconds:60,costCents:1,unknownComponents:[]}];invalid(()=>all.api.evArrival(all.input));
});
test('valid posttarget unknown clocks and impossible destination constraints cannot rewrite prefix',()=>{
 const current=fixture(2);current.input.stopId='stop-0';const w=windows(current);w.destination={required:true,earliestLocal:null,latestLocal:null,allowWait:false};w.stops[1]={stopId:'stop-1',required:true,earliestLocal:null,latestLocal:null,allowWait:false};current.input.journey.context.schedule.stops[1].breakMinutes=null;current.input.journey.context.restSeconds[1].seconds=null;
 assert.equal(current.api.evArrival(current.input).status,'ready');
});
test('expired or inconsistent private road and clock expiry cannot become a forecast',()=>{
 for(const edit of [v=>{v.entry.expiresAt=CLOCK;},v=>{v.entry.result.dataMode='sample';},v=>{v.entry.result.fetchedAt=new Date(CLOCK-900001).toISOString();},v=>{v.entry.result.routes[0].legs[1].distanceMeters+=1;}]){const current=fixture();edit(current);invalid(()=>current.api.evArrival(current.input));}
 const current=fixture();let reads=0;const api=createEvArrivalService({now:()=>reads++===0?CLOCK:CLOCK+900000,getRouteEntry:()=>current.entry});invalid(()=>api.evArrival(current.input));
});

test('SOC endpoints and exact finite decimal capacity ratios are conserved without rounding',()=>{
 for(const [initial,reserve,distance,expected] of [[0,0,0,0],[80000,0,0,100],[80000,0,1,99.99875]]){
  const current=fixture();Object.assign(current.input.journey.energy.vehicle,{initialMilliUnits:initial,reserveMilliUnits:reserve});
  for(const row of [current.entry.routes[0],current.entry.result.routes[0]])row.legs[0].distanceMeters=distance;current.sync();
  const result=current.api.evArrival(current.input);assert.equal(result.status,'ready');assert.equal(result.socStart,expected);assert.equal(result.fromMilliUnits,initial-(distance?1:0));
 }
});
test('prefix unknown costs do not claim prices or make exact clocks unavailable',()=>{
 const current=fixture(2);current.input.journey.energy.stops[0].costs=[{id:'unknown-parking',cents:null}];
 const result=current.api.evArrival(current.input);assert.equal(result.status,'ready');assert.equal(result.chargingStartInstant,'2026-10-03T08:25:00.000Z');assert.ok(!JSON.stringify(result).includes('unknown-parking'));assert.equal(result.arrivalTariffVerified,false);
});
test('midnight and daylight-saving transition clocks use the actual charging instant local date',()=>{
 const current=fixture();current.input.journey.context.schedule.departureTime='23:30';
 const night=current.api.evArrival(current.input);assert.equal(night.status,'ready');assert.equal(night.localDate,'2026-10-04');assert.equal(night.localTime,'00:35');assert.equal(night.startTimeMinutes,35);
 current.input.journey.context.departureDate='2026-03-29';current.input.journey.context.schedule.departureTime='01:30';
 const spring=current.api.evArrival(current.input);assert.equal(spring.status,'ready');assert.equal(spring.arrivalInstant,'2026-03-29T01:30:00.000Z');assert.equal(spring.localTime,'03:35');assert.equal(spring.startTimeMinutes,215);
});
test('unknown previous stay booking or dates stay incomplete and conflicting party stays infeasible',()=>{
 const current=fixture(2),ctx=current.input.journey.context;
 Object.assign(ctx.stops[0],{kind:'stay',reservation:'confirmed',checkin:'2026-10-03',checkout:'2026-10-04',party:null});Object.assign(ctx.schedule.stops[0],{breakMinutes:null,nextDepartureLocal:'2026-10-04T08:00'});ctx.restSeconds[0].seconds=28800;
 assert.equal(current.api.evArrival(current.input).status,'incomplete');ctx.stops[0].party={adults:1,children:0,rooms:1};assert.equal(current.api.evArrival(current.input).status,'no-feasible');
 ctx.stops[0].party={adults:2,children:0,rooms:1};ctx.stops[0].reservation='planned';ctx.stops[0].checkin=null;ctx.stops[0].checkout=null;assert.equal(current.api.evArrival(current.input).status,'incomplete');
});
test('full source expiry is retained even when shorter than route fetched lifetime',()=>{
 const current=fixture();current.entry.expiresAt=CLOCK+120000;const result=current.api.evArrival(current.input);assert.equal(result.quoteExpiresAt,new Date(CLOCK+120000).toISOString());
 current.setClock(CLOCK+120000);invalid(()=>current.api.evArrival(current.input));
});
