import {createEvArrivalService} from '../../server/ev-arrival.mjs';
import {createEvSessionRegistry} from '../../server/ev-sessions.mjs';
import {EV_PRICE_SOURCE} from '../../server/ev-prices.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';
// TEST ONLY private road and registry. No source, tariff or provider request.
const CLOCK=Date.parse('2026-10-03T12:00:00Z'),iso=value=>new Date(value).toISOString(),VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71';
export function fixture({count=2,observed=CLOCK,minute=545,wrongPoint=false}={}){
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
