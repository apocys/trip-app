import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvArrivalService} from '../server/ev-arrival.mjs';
import {createEvSessionRegistry} from '../server/ev-sessions.mjs';
import {EV_PRICE_SOURCE} from '../server/ev-prices.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {RequestError} from '../shared/planner.mjs';

// TEST ONLY private road and registry. No source, tariff or provider request.
const CLOCK=Date.parse('2026-10-03T12:00:00Z'),iso=value=>new Date(value).toISOString(),VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71';
function fixture({count=2,observed=CLOCK,minute=545,wrongPoint=false}={}){
 let clock=CLOCK,approved=true,reads=0;
 const origin={label:'TEST ONLY origin',coordinates:[2.29,48.85]},destination={label:'TEST ONLY destination',coordinates:[2.35,48.85]},stops=Array.from({length:count},(_,i)=>({id:`stop-${i}`,point:{label:`TEST ONLY charging station ${i}`,coordinates:[2.30+i*.01,48.85]},kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}));
 const request={origin,destination,waypoints:stops.map(stop=>stop.point)},legs=Array.from({length:count+1},()=>({distanceMeters:100000,durationSeconds:3600}));
 const road={id:'sequential-road',distanceMeters:legs.length*100000,durationSeconds:legs.length*3600,legs,geometry:{type:'LineString',coordinates:[origin,...request.waypoints,destination].map(point=>point.coordinates)}};
 const entry={request:structuredClone(request),routes:[structuredClone(road)],result:{status:'ready',...structuredClone(request),routes:[structuredClone(road)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(CLOCK)},expiresAt:CLOCK+900000};
 const energy={quoteToken:'T'.repeat(32),routeIds:[road.id],vehicle:{kind:'ev',capacityMilliUnits:80000,initialMilliUnits:60000,reserveMilliUnits:10000,consumptionMilliUnitsPer100Km:16000},stops:stops.map(stop=>({id:stop.id,point:structuredClone(stop.point),elapsedSeconds:300,costs:[],energyRequired:false,energyOffers:[]})),terminal:{minimumMilliUnits:70000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:10000,maxExtraSeconds:0,maxCashCostCents:0}};
 const context={departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:15,nextDepartureLocal:null}))},party:{adults:2,children:0,rooms:1},stops,rules:{maxContinuousDrivingSeconds:16200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:stops.map(stop=>({stopId:stop.id,seconds:900}))};
 const registry=createEvSessionRegistry({now:()=>clock,retentionApproved:()=>approved});
 function add({index=0,id='expensive',amount=20000,duration=1800,cents=3000,socStart=55,startTimeMinutes=minute}={}){
  const tariffId=id==='cheap'?'c6adf982-4e41-431b-833a-dfa89b484c75':'b6adf982-4e41-431b-833a-dfa89b484c75',query={stationId:`station-${index}`,vehicleId:VEHICLE,socStart,socEnd:socStart+amount/800,startTimeMinutes};
  const result={status:'ready',...query,observedAt:iso(observed),sourceUrl:EV_PRICE_SOURCE,offers:[{tariffId,currency:'EUR',startTimeMinutes,monthlyFeeCents:0,monthlyMinSpendCents:0,pointEstimates:[{plug:'ccs',powerKw:150,sessionCents:cents,energyKwh:amount/1000,durationMinutes:duration/60,isAveragePrice:false,noPriceReason:null}]}]};
  const retained=registry.register({result,request:query,point:wrongPoint?{...stops[index].point,coordinates:[2.99,48.85]}:stops[index].point,vehicleLabel:'TEST ONLY car',discoveryExpiresAt:CLOCK+600000});
  energy.stops[index].energyOffers.push({id,purchaseMilliUnits:amount,fromMilliUnits:socStart*800,durationSeconds:duration,costCents:null,unknownComponents:[]});
  (energy.evSessions??=[]).push({stopId:stops[index].id,offerId:id,sessionToken:retained.sessionToken??'X'.repeat(32),tariffId,plug:'ccs',powerKw:150,vehicleId:VEHICLE,compatible:true,eligible:true,extraCostCents:0});
 }
 add();add({id:'cheap',amount:10000,duration:600,cents:1});
 const input={journey:{energy,context},stopId:stops.at(-1).id,priorPath:stops.slice(0,-1).map((stop,i)=>({stopId:stop.id,offerId:i===0?'expensive':null,startInstant:i===0?'2026-10-03T07:05:00.000Z':null}))};
 const resolver=value=>{reads++;return registry.resolveEvSession(value);},api=createEvArrivalService({now:()=>clock,getRouteEntry:()=>entry,resolveEvSession:resolver});
 return {api,input,entry,add,registry,resolver,reads:()=>reads,setClock:value=>clock=value,revoke:()=>{approved=false;},clock:()=>clock};
}
const invalid=fn=>assert.throws(fn,error=>error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST');
test('selected expensive private whole session fixes prefix inventory and clock without price ranking or mutation',()=>{
 const f=fixture(),before=structuredClone({input:f.input,entry:f.entry}),result=f.api.evArrival(f.input);
 assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,48000);assert.equal(result.socStart,60);assert.equal(result.chargingStartInstant,'2026-10-03T08:55:00.000Z');assert.equal(result.priorSessionCount,1);assert.equal(result.forecastScope,'selected-private-road-prefix-with-selected-sessions');assert.equal(result.quoteExpiresAt,iso(CLOCK+600000));assert.deepEqual({input:f.input,entry:f.entry},before);
 for(const secret of ['sessionToken','tariffId','coordinates','geometry','cashCostCents','recommendedPlanId',f.input.journey.energy.evSessions[0].sessionToken])assert.ok(!JSON.stringify(result).includes(secret));
 f.input.priorPath[0].offerId='cheap';const cheap=f.api.evArrival(f.input);assert.equal(cheap.fromMilliUnits,38000);assert.equal(cheap.chargingStartInstant,'2026-10-03T08:35:00.000Z');
});
test('explicit skip stays skipped while required skip and malformed ordered paths fail',()=>{
 const f=fixture();f.input.priorPath[0]={stopId:'stop-0',offerId:null,startInstant:null};assert.equal(f.api.evArrival(f.input).fromMilliUnits,28000);
 f.input.journey.energy.stops[0].energyRequired=true;invalid(()=>f.api.evArrival(f.input));
 for(const edit of [p=>p.pop(),p=>p.push(p[0]),p=>{delete p[0];},p=>{p[0].extra=true;},p=>{p[0].stopId='stop-1';},p=>{p[0].offerId='missing';},p=>{p[0].startInstant=null;},p=>{p[0].startInstant='2026-10-03T07:05:00Z';}]){const v=fixture();edit(v.input.priorPath);invalid(()=>v.api.evArrival(v.input));}
 const ordered=fixture({count:3});ordered.input.priorPath.reverse();invalid(()=>ordered.api.evArrival(ordered.input));
});
test('selected action exact start and privately quoted local minute must match replay',()=>{
 const f=fixture();f.input.journey.energy.stops[0].elapsedSeconds=337;f.input.priorPath[0].startInstant='2026-10-03T07:05:37.000Z';assert.equal(f.api.evArrival(f.input).chargingStartInstant,'2026-10-03T08:55:37.000Z');
 f.input.priorPath[0].startInstant='2026-10-03T07:05:38.000Z';assert.equal(f.api.evArrival(f.input).status,'incomplete');
 const wrongMinute=fixture({minute:546});assert.equal(wrongMinute.api.evArrival(wrongMinute.input).status,'incomplete');
});
test('unknown private evidence and original or mid-assessment expiry cannot yield ready',()=>{
 for(const edit of [f=>{f.input.journey.energy.evSessions[0].sessionToken='X'.repeat(32);},f=>f.revoke(),f=>f.setClock(CLOCK+600000)]){const f=fixture();edit(f);const result=f.api.evArrival(f.input);assert.equal(result.status,'incomplete');assert.ok(!Object.hasOwn(result,'socStart'));}
 const short=fixture({observed:CLOCK-599999});assert.equal(short.api.evArrival(short.input).quoteExpiresAt,iso(CLOCK+1));
 const revoke=fixture();let reads=0;const service=createEvArrivalService({now:revoke.clock,getRouteEntry:()=>revoke.entry,resolveEvSession:value=>{if(++reads>2)revoke.revoke();return revoke.resolver(value);}});assert.equal(service.evArrival(revoke.input).status,'incomplete');assert.ok(reads>2);
 const expiry=fixture();const late=createEvArrivalService({now:expiry.clock,getRouteEntry:()=>expiry.entry,resolveEvSession:value=>{const result=expiry.resolver(value);if(expiry.reads()===2)expiry.setClock(CLOCK+600000);return result;}});assert.equal(late.evArrival(expiry.input).status,'incomplete');
});
test('selected evidence must exactly reconcile source SOC, quantity, duration, point and declarations',()=>{
 for(const edit of [e=>{e.stops[0].energyOffers[0].purchaseMilliUnits++;},e=>{e.stops[0].energyOffers[0].durationSeconds++;},e=>{e.stops[0].energyOffers[0].fromMilliUnits++;},e=>{e.evSessions[0].compatible=false;},e=>{e.evSessions[0].eligible=false;}]){const f=fixture();edit(f.input.journey.energy);invalid(()=>f.api.evArrival(f.input));}
 for(const edit of [e=>{e.evSessions[0].powerKw=151;},e=>{e.evSessions.forEach(row=>{row.vehicleId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';});}]){const f=fixture();edit(f.input.journey.energy);const result=f.api.evArrival(f.input);assert.equal(result.status,'incomplete');}
 const missing=fixture();missing.input.journey.energy.evSessions=missing.input.journey.energy.evSessions.slice(1);invalid(()=>missing.api.evArrival(missing.input));
 const moved=fixture({wrongPoint:true});assert.equal(moved.api.evArrival(moved.input).status,'incomplete');
});
test('two selected earlier sessions accumulate exact inventory and timing while target and downstream are untouched',()=>{
 const f=fixture({count:4});f.input.stopId='stop-2';f.input.priorPath=f.input.priorPath.slice(0,2);f.add({index:1,id:'second',amount:16000,duration:600,socStart:60,startTimeMinutes:655});f.input.priorPath[1]={stopId:'stop-1',offerId:'second',startInstant:'2026-10-03T08:55:00.000Z'};
 f.input.journey.energy.stops[2].energyRequired=true;f.input.journey.energy.stops[2].energyOffers=[{id:'target-offer',purchaseMilliUnits:1000,fromMilliUnits:48000,durationSeconds:600,costCents:null,unknownComponents:[]}];f.input.journey.context.schedule.stops[2].breakMinutes=null;f.input.journey.context.restSeconds[2].seconds=null;
 f.input.journey.context.schedule.stops[3].breakMinutes=null;f.input.journey.context.restSeconds[3].seconds=null;const before=structuredClone(f.input),result=f.api.evArrival(f.input);assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,48000);assert.equal(result.chargingStartInstant,'2026-10-03T10:25:00.000Z');assert.equal(result.priorSessionCount,2);assert.deepEqual(f.input,before);
 f.entry.routes[0].legs[4].distanceMeters=999999;invalid(()=>f.api.evArrival(f.input));
});
test('earlier purchase duration remains subject to reviewed meal and dated stay constraints',()=>{
 const f=fixture(),ctx=f.input.journey.context;ctx.meals={version:1,meals:[{stopId:'stop-0',point:structuredClone(ctx.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:35',end:'09:50',minimumMinutes:15}}]};assert.equal(f.api.evArrival(f.input).status,'ready');ctx.meals.meals[0].intent.end='09:49';assert.equal(f.api.evArrival(f.input).status,'no-feasible');
 const stay=fixture(),c=stay.input.journey.context;Object.assign(c.stops[0],{kind:'stay',checkin:'2026-10-03',checkout:'2026-10-04'});Object.assign(c.schedule.stops[0],{breakMinutes:null,nextDepartureLocal:'2026-10-04T08:00'});c.restSeconds[0].seconds=28800;assert.equal(stay.api.evArrival(stay.input).localDate,'2026-10-04');
 c.schedule.stops[0].nextDepartureLocal='2026-10-04T01:00';c.restSeconds[0].seconds=60000;assert.equal(stay.api.evArrival(stay.input).status,'no-feasible');
});
test('per-leg ceil Wh remains exact after selected sessions and an absent private resolver stays incomplete',()=>{
 const f=fixture();for(const road of [f.entry.routes[0],f.entry.result.routes[0]]){road.legs[1].distanceMeters=1;road.distanceMeters=road.legs.reduce((sum,leg)=>sum+leg.distanceMeters,0);}
 const result=f.api.evArrival(f.input);assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,63999);assert.equal(result.socStart,79.99875);
 const noResolver=createEvArrivalService({now:f.clock,getRouteEntry:()=>f.entry});assert.equal(noResolver.evArrival(f.input).status,'incomplete');
});
test('all-null prior path without an EV sidecar preserves the private road deadline',()=>{
 const f=fixture();f.input.journey.energy.stops.forEach(stop=>{stop.energyOffers=[];stop.energyRequired=false;});delete f.input.journey.energy.evSessions;f.input.priorPath=[{stopId:'stop-0',offerId:null,startInstant:null}];
 const result=f.api.evArrival(f.input);assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,28000);assert.equal(result.priorSessionCount,0);assert.equal(result.quoteExpiresAt,iso(CLOCK+900000));
 f.entry.expiresAt=CLOCK+1000;assert.equal(f.api.evArrival(f.input).quoteExpiresAt,iso(CLOCK+1000));
 // An empty optional source array remains malformed under the shared contract.
 f.input.journey.energy.evSessions=[];invalid(()=>f.api.evArrival(f.input));
});
test('empty prior path at the first target needs no EV sidecar or session deadline',()=>{
 const f=fixture();f.input.journey.energy.stops.forEach(stop=>{stop.energyOffers=[];stop.energyRequired=false;});delete f.input.journey.energy.evSessions;f.input.stopId='stop-0';f.input.priorPath=[];
 const result=f.api.evArrival(f.input);assert.equal(result.status,'ready');assert.equal(result.fromMilliUnits,44000);assert.equal(result.quoteExpiresAt,iso(CLOCK+900000));assert.equal(result.priorSessionCount,0);
 f.input.journey.energy.evSessions=[];invalid(()=>f.api.evArrival(f.input));
});
