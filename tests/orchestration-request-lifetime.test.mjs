import test from 'node:test';
import assert from 'node:assert/strict';
import {createRestaurantSearchService} from '../server/restaurant-search.mjs';
import {createFuelCorridorService} from '../server/fuel-corridor.mjs';
import {createChargingCorridorService} from '../server/charging-corridor.mjs';
import {createStayDetourService} from '../server/stay-detours.mjs';
import {createBreakDetourService} from '../server/break-detours.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createFuelDetourService} from '../server/fuel-detours.mjs';
import {createChargingDetourService} from '../server/charging-detours.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {CHARGING_DIRECTORY_SOURCE} from '../public/charging-search.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

// TEST ONLY source roads and controlled waits. No external account or paid request.
const START=Date.parse('2026-10-03T08:00:00Z'),TOKEN='a'.repeat(32);
const origin={label:'TEST ONLY Origin street',coordinates:[2.3,48.85]},destination={label:'TEST ONLY Destination street',coordinates:[3,48.85]},point={label:'TEST ONLY Pause street',coordinates:[2.6,48.85]};
function fixture(waypoints=[]){let clock=START;const request={origin,destination,waypoints},points=[origin,...waypoints,destination],legs=points.slice(1).map(()=>({distanceMeters:20000,durationSeconds:600})),road={id:'test-road',distanceMeters:legs.length*20000,durationSeconds:legs.length*600,legs,geometry:{type:'LineString',coordinates:points.map(p=>p.coordinates)}},result={status:'ready',dataMode:'provider-reference',providerMode:'reference',...request,routes:[road],source:ROUTE_SOURCE,fetchedAt:new Date(START).toISOString()},entry={request,result,routes:[road],expiresAt:START+900000};return {now:()=>clock,expire:()=>{clock=START+900000;},getRouteEntry:()=>entry,entry};}
const selectors={quoteToken:TOKEN,routeId:'test-road'};
for(const kind of ['restaurant','fuel','charging']){
 test(`${kind} source receives cancellation and captured road checkpoint`,async()=>{
  const item=fixture(),controller=new AbortController();let calls=0,checks=0;
  const dispatch=async(_input,...args)=>{calls++;const options=args.at(-1);assert.equal(options.signal,controller.signal);assert.equal(typeof options.check,'function');item.expire();assert.throws(()=>options.check(),/expired/);return {status:'unavailable'};};
  let operation;
  if(kind==='restaurant')operation=createRestaurantSearchService({...item,provider:{query:dispatch}}).search({...selectors,at:'origin',index:0,radiusMeters:1000},{signal:controller.signal,check:()=>{checks++;}});
  else if(kind==='fuel')operation=createFuelCorridorService({...item,registerCorridor:()=>assert.fail('expired evidence cannot register')}).fuelCorridor({...selectors,fuel:'E10'},{signal:controller.signal,check:()=>{checks++;},queryFuel:dispatch});
  else operation=createChargingCorridorService({...item,registerCorridor:()=>assert.fail('expired evidence cannot register')}).chargingCorridor(selectors,{signal:controller.signal,check:()=>{checks++;},queryCharging:dispatch});
  if(kind==='restaurant')assert.equal((await operation).status,'expired');else await assert.rejects(()=>operation,/expired/);
  assert.equal(calls,1);assert.ok(checks>0);
 });
 test(`${kind} pre-abort consumes no source request`,async()=>{
  const item=fixture(),controller=new AbortController();controller.abort();let calls=0;const dispatch=async()=>{calls++;return {status:'unavailable'};};
  if(kind==='restaurant')await assert.rejects(()=>createRestaurantSearchService({...item,provider:{query:dispatch}}).search({...selectors,at:'origin',index:0,radiusMeters:1000},{signal:controller.signal}),error=>error.name==='AbortError');
  else {const service=kind==='fuel'?createFuelCorridorService({...item,registerCorridor:()=>{}}):createChargingCorridorService({...item,registerCorridor:()=>{}});const result=kind==='fuel'?await service.fuelCorridor({...selectors,fuel:'E10'},{signal:controller.signal,queryFuel:dispatch}):await service.chargingCorridor(selectors,{signal:controller.signal,queryCharging:dispatch});assert.equal(result.status,'cancelled');}
  assert.equal(calls,0);
 });
}
for(const kind of ['stay','break'])test(`${kind} rerouting passes lifetime and classifies expired dispatch without another source call`,async()=>{
 const item=fixture(),controller=new AbortController();let calls=0;const service=kind==='stay'?createStayDetourService(item):createBreakDetourService(item),input={...selectors,candidates:[{id:'first',point},{id:'second',point:{label:'TEST ONLY Other street',coordinates:[2.7,48.85]}}],insertionAfterStop:0,maxExtraMinutes:30};
 const options={signal:controller.signal,route:async(_input,options)=>{calls++;assert.equal(options.signal,controller.signal);item.expire();options.check();assert.fail('expired guard must prevent upstream work');}};
 const result=kind==='stay'?await service.stayDetours(input,options):await service.breakDetours(input,options);assert.equal(calls,1);assert.deepEqual(result.results.map(row=>row.reason),['expired','expired']);
});
test('meal corridor abort reaches the held underlying search and releases the lane without another dispatch',async()=>{
 const controller=new AbortController(),lane={active:false};let calls=0,supplierAborted=false;
 const service=createMealCorridorService({lane,now:()=>START,wallNow:()=>0,provider:{capabilities:()=>({minimumIntervalMs:2000})},mealService:{corridorAreas:()=>({status:'ready',areas:[{token:TOKEN},{token:'b'.repeat(32)}],road:selectors,context:{},expiresAt:new Date(START+900000).toISOString()}),search:(_input,options)=>{calls++;assert.ok(options?.signal);assert.equal(typeof options.check,'function');return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{supplierAborted=true;reject(Object.assign(new Error('Cancelled'),{name:'AbortError'}));},{once:true}));}}});
 const pending=service.search({...selectors,windowId:'2026-10-03:lunch',context:{},radiusMeters:1000},{signal:controller.signal});controller.abort();const result=await pending;assert.equal(result.status,'cancelled');assert.equal(supplierAborted,true);assert.equal(calls,1);assert.equal(lane.active,false);
});
function itineraryFixture(){const item=fixture([point]),stop={id:'pause',kind:'break',point,reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null},energy={quoteToken:TOKEN,routeIds:['test-road'],vehicle:{kind:'petrol',capacityMilliUnits:10000,initialMilliUnits:5000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},stops:[{id:'pause',point,elapsedSeconds:900,costs:[],energyRequired:false,energyOffers:[]}],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}},context={departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId:'pause',breakMinutes:15,nextDepartureLocal:null}]},party:null,stops:[stop],rules:{maxContinuousDrivingSeconds:16200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:'pause',seconds:900}]};return {...item,input:{candidates:[{id:'first',journey:{energy,context},stays:[],tolls:'request'}]}};}
test('itinerary paid toll adapter receives the lifetime checkpoint and expiry is not degraded to unknown',async()=>{
 const item=itineraryFixture(),controller=new AbortController();let calls=0;const service=createItineraryComparisonService({...item,quoteTolls:async(_input,options)=>{calls++;assert.equal(options.signal,controller.signal);item.expire();options.check();assert.fail('expired checkpoint must reject');}});
 await assert.rejects(()=>service.compare(item.input,{signal:controller.signal}),/expired/);assert.equal(calls,1);
});
for(const kind of ['restaurant','fuel','charging'])test(`${kind} abort while awaiting provider reaches upstream and prevents later samples`,async()=>{
 const item=fixture(),controller=new AbortController();let calls=0,observedAbort=false;
 const dispatch=(_input,...args)=>{calls++;const options=args.at(-1);return new Promise((resolve,reject)=>{options.signal.addEventListener('abort',()=>{observedAbort=true;reject(Object.assign(new Error('Cancelled'),{name:'AbortError'}));},{once:true});});};
 let operation;
 if(kind==='restaurant')operation=createRestaurantSearchService({...item,provider:{query:dispatch}}).search({...selectors,at:'origin',index:0,radiusMeters:1000},{signal:controller.signal});
 else if(kind==='fuel')operation=createFuelCorridorService({...item,registerCorridor:()=>assert.fail('cancelled registration')}).fuelCorridor({...selectors,fuel:'E10'},{signal:controller.signal,queryFuel:dispatch});
 else operation=createChargingCorridorService({...item,registerCorridor:()=>assert.fail('cancelled registration')}).chargingCorridor(selectors,{signal:controller.signal,queryCharging:dispatch});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,1);controller.abort();
 if(kind==='restaurant')await assert.rejects(()=>operation,error=>error.name==='AbortError');else assert.equal((await operation).status,'cancelled');assert.equal(observedAbort,true);assert.equal(calls,1);
});

test('private meal-area source propagates signal and expiry checkpoint without publishing expired candidates',async()=>{
 const item=fixture(),road=item.entry.routes[0],coords=road.geometry.coordinates,distance=Math.round(angle(vector(coords[0]),vector(coords[1]))*R),controller=new AbortController();let calls=0;
 road.distanceMeters=distance;road.durationSeconds=14400;road.legs=[{distanceMeters:distance,durationSeconds:14400}];road.guidance={status:'ready',steps:[{legIndex:0,stepIndex:0,distanceMeters:distance,durationSeconds:14400,geometry:{type:'LineString',coordinates:coords},maneuver:{type:'depart'}},{legIndex:0,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[coords[1],coords[1]]},maneuver:{type:'arrive'}}]};
 const service=createMealRoadSearchService({...item,provider:{query:async(_input,options)=>{calls++;assert.equal(options.signal,controller.signal);item.expire();options.check();assert.fail('expired meal source guard must reject');}}}),area=service.area({...selectors,windowId:'2026-10-03:lunch',context:{departureDate:'2026-10-03',stops:[],schedule:{...emptyTripSchedule([]),departureTime:'11:00'},mealPreferences:defaultMealPreferences()}});assert.equal(area.status,'ready');
 const reply=await service.search({mealAreaToken:area.area.token,radiusMeters:1000},{signal:controller.signal});assert.equal(reply.status,'expired');assert.deepEqual(reply.candidates,[]);assert.equal(calls,1);
 controller.abort();await assert.rejects(()=>service.search({mealAreaToken:area.area.token,radiusMeters:1000},{signal:controller.signal}),error=>error.name==='AbortError');assert.equal(calls,1);
});
test('fuel detour forwards lifetime into rerouting and classifies aborted provider work as cancelled',async()=>{
 const item=fixture(),controller=new AbortController(),service=createFuelDetourService(item),stamp=new Date(START).toISOString(),station={id:'test-fuel',address:point.label,city:'Test city',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:stamp,fetchedAt:stamp,freshness:'reported-within-24h',stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:point.coordinates[0],lat:point.coordinates[1]}};
 const listing=service.registerCorridor({status:'ready',searchMode:'corridor',scope:'sampled-road-areas',sortScope:'route-progress',coverageComplete:false,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',routeId:selectors.routeId,fetchedAt:stamp,stations:[{...station,distanceFromRouteMeters:0,distanceAlongRouteMeters:20000}]},{...selectors,expiresAt:START+900000});assert.ok(listing.fuelToken);
 let calls=0;const result=await service.fuelDetours({...selectors,fuelToken:listing.fuelToken,stationIds:[station.id],insertionAfterStop:0,kind:'petrol',litres:40,baselinePriceMilliEurosPerLitre:1900,consumptionPer100:6,valueOfTimeCentsPerHour:1000,maxExtraMinutes:30,serviceMinutes:5},{signal:controller.signal,route:async(_input,options)=>{calls++;assert.equal(options.signal,controller.signal);assert.equal(typeof options.check,'function');controller.abort();options.check();}});assert.equal(result.status,'cancelled');assert.equal(result.results[0].reason,'cancelled');assert.equal(calls,1);
});
test('charging detour wrapper preserves both the road and station evidence checkpoints',async()=>{
 const item=fixture(),controller=new AbortController(),stamp=new Date(START).toISOString(),directory={status:'ready',fetchedAt:stamp,expiresAt:START+600000,stations:[{id:'test-station',name:'TEST ONLY Charging',address:point.label,city:'Test city',coordinates:point.coordinates,sourceUrl:CHARGING_DIRECTORY_SOURCE,fetchedAt:stamp,points:[{id:'test-ccs',connectors:['ccs'],powerKw:150}]}]},service=createChargingDetourService({...item,getChargingEntry:()=>directory});let calls=0;
 const result=await service.chargingDetours({...selectors,stationToken:TOKEN,stationIds:['test-station'],insertionAfterStop:0,maxExtraMinutes:30,connector:'ccs',minPowerKw:150},{signal:controller.signal,route:async(_input,options)=>{calls++;assert.equal(options.signal,controller.signal);directory.expiresAt=START;assert.throws(()=>options.check(),/expired/);throw new Error('TEST ONLY source expired');}});assert.equal(calls,1);assert.equal(result.results[0].reason,'expired');assert.equal(result.comparison.leastAddedDrivingStationId,null);
});
