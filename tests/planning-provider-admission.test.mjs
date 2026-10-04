import test from 'node:test';
import assert from 'node:assert/strict';
import * as lifetimeApi from '../server/request-lifetime.mjs';
import {createFuelProvider} from '../server/fuel.mjs';
import {createChargingProvider,createDynamicChargingProvider} from '../server/charging.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createGeographyProvider} from '../server/geography.mjs';
import {createTollProvider,encodeTollPolyline} from '../server/tolls.mjs';
import {createHotelProvider} from '../server/hotels.mjs';
import {createRestaurantSearchService} from '../server/restaurant-search.mjs';
import {createFuelCorridorService} from '../server/fuel-corridor.mjs';
import {createChargingCorridorService} from '../server/charging-corridor.mjs';
import {createStayDetourService} from '../server/stay-detours.mjs';
import {createBreakDetourService} from '../server/break-detours.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

const CLOCK=Date.parse('2026-10-01T12:00:00Z'),now=()=>CLOCK;
function allowance(limit){let used=0,pending=0;const providers=[];return {providers,get used(){return used;},check(){},admit(provider){if(used+pending>=limit)throw new lifetimeApi.PlanningLimitError('PLANNING_ALLOWANCE');providers.push(provider);pending++;let settled=false;return {commit(){if(!settled){settled=true;pending--;used++;}},release(){if(!settled){settled=true;pending--;}}};}};}
const road={type:'LineString',coordinates:[[4,45],[4.1,45.1]]};
const adapters=[
 {name:'fuel',provider:'fuel',make:options=>{const p=createFuelProvider({now,...options});return input=>p.query({coordinates:[4,45],radiusKm:10},'Gazole',input);},payload:{results:[],total_count:0}},
 {name:'charging',provider:'charging',make:options=>{const p=createChargingProvider({now,dynamicEnabled:false,...options});return input=>p.query({coordinates:[4,45],radiusKm:10},input);},payload:{results:[],total_count:0}},
 {name:'restaurants',provider:'restaurants',make:options=>{const p=createRestaurantProvider({env:{},lanes:{},now,...options});return input=>p.query({coordinates:[4,45],radiusMeters:1000},input);},payload:{elements:[]}},
 {name:'geocoding',provider:'geocoding',make:options=>{const p=createGeographyProvider({env:{},now,lanes:{geocode:{active:false,lastStart:-Infinity},route:{active:false,lastStart:-Infinity}},...options});return input=>p.geocode('TEST ONLY Lyon centre',input);},payload:{type:'FeatureCollection',features:[]}},
 {name:'OSRM routing',provider:'routing',make:options=>{const p=createGeographyProvider({env:{},now,lanes:{geocode:{active:false,lastStart:-Infinity},route:{active:false,lastStart:-Infinity}},...options});return input=>p.route({origin:{label:'TEST ONLY Origin',coordinates:[4,45]},destination:{label:'TEST ONLY Destination',coordinates:[4.1,45.1]}},input);},payload:{code:'NoRoute'}},
 {name:'tolls',provider:'tolls',paid:true,make:options=>{const p=createTollProvider({env:{TRIP_TOLLS_ENABLED:'true',TRIP_TOLLGURU_KEY:'test-private-key'},now,...options});return input=>p.query({route:road,departureAt:'2026-10-02T09:30:00Z',paymentMethod:'cash'},input);},payload:{status:'ok',summary:{currency:'EUR',vehicleType:'2AxlesAuto'},route:{hasTolls:false,costs:{cash:0},polyline:encodeTollPolyline(road.coordinates)}}},
 {name:'hotels',provider:'hotels',paid:true,make:options=>{const p=createHotelProvider({env:{TRIP_HOTELS_ENABLED:'true',TRIP_LITEAPI_ENV:'sandbox',TRIP_LITEAPI_KEY:'sand_test-only-key'},now,...options});return input=>p.query({coordinates:[4,45],radiusKm:10,checkin:'2026-10-03',checkout:'2026-10-04',adults:2,children:[],rooms:1,guestNationality:'FR'},input);},payload:{sandbox:true,data:[],hotels:[]}}
];

test('cold provider attempts enforce planning admission; permitted cache hits need no fresh attempt',async t=>{
 for(const adapter of adapters)await t.test(adapter.name,async()=>{
  let fetches=0,reservations=0;const principals=[];
  const setup={fetchImpl:async()=>{fetches++;return Response.json(adapter.payload);},budget:{reserve:async(provider,options)=>{reservations++;principals.push(options?.principal);assert.equal(provider,adapter.provider);return true;}}};
  const blocked=adapter.make(setup);
  await assert.rejects(blocked({allowance:allowance(0),principal:'blocked'}),{code:'PLANNING_ALLOWANCE'});assert.equal(fetches,0);assert.equal(reservations,0);
  const query=adapter.make(setup),plan=allowance(1);const result=await query({allowance:plan,principal:'accepted'});assert.notEqual(result.status,'unavailable');assert.deepEqual(plan.providers,[adapter.provider]);assert.equal(plan.used,1);assert.equal(fetches,1);assert.equal(reservations,adapter.paid?1:0);if(adapter.paid)assert.deepEqual(principals,['accepted']);
  const cached=await query({allowance:allowance(0),principal:'cached'});assert.equal(cached.fromCache,true);assert.equal(fetches,1);assert.equal(reservations,adapter.paid?1:0);
 });
});

test('an exhausted subscriber cannot poison an eligible shared cold toll request',async()=>{
 let fetches=0,reservations=0,release;const held=new Promise(resolve=>release=resolve),principals=[];
 const adapter=adapters.find(row=>row.name==='tolls'),query=adapter.make({fetchImpl:async()=>{fetches++;await held;return Response.json(adapter.payload);},budget:{reserve:async(_provider,options)=>{reservations++;principals.push(options.principal);return true;}}});
 const exhausted=query({allowance:allowance(0),principal:'exhausted'}),eligible=allowance(1),live=query({allowance:eligible,principal:'eligible'});
 await assert.rejects(exhausted,{code:'PLANNING_ALLOWANCE'});release();assert.equal((await live).status,'ready');assert.equal(fetches,1);assert.equal(reservations,1);assert.equal(eligible.used,1);assert.deepEqual(principals,['eligible']);
});

test('failed cold reference fetch remains spent and does not publish a cache hit',async()=>{
 let fetches=0;const plan=allowance(1),query=adapters[0].make({fetchImpl:async()=>{fetches++;throw Error('test-only unavailable upstream');}});
 assert.equal((await query({allowance:plan,principal:'test'})).status,'unavailable');assert.equal(plan.used,1);assert.equal(fetches,1);
 await assert.rejects(query({allowance:plan,principal:'test'}),{code:'PLANNING_ALLOWANCE'});assert.equal(fetches,1);
});

test('denied restaurant admission preserves the source attempt allowance for eligible work',async()=>{
 let clock=CLOCK,fetches=0;const query=createRestaurantProvider({env:{},lanes:{},dailyRequestLimit:1,now:()=>clock,fetchImpl:async()=>{fetches++;return Response.json({elements:[]});}}).query,request={coordinates:[4,45],radiusMeters:1000};
 await assert.rejects(query(request,{allowance:allowance(0),principal:'blocked'}),{code:'PLANNING_ALLOWANCE'});assert.equal(fetches,0);
 clock+=2000;assert.equal((await query(request,{allowance:allowance(1),principal:'eligible'})).status,'no-data');assert.equal(fetches,1);
});

test('national charging feed enforces its own cold admission and preserves a typed refusal',async()=>{
 let fetches=0;const query=createDynamicChargingProvider({now,fetchImpl:async()=>{fetches++;return new Response('id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage\nFRTEST01,en_service,libre,2026-10-01T11:59:30Z\n');}}).query;
 await assert.rejects(query({allowance:allowance(0),principal:'blocked'}),{code:'PLANNING_ALLOWANCE'});assert.equal(fetches,0);
 // A denied admission preserves the existing retry cooldown; use another producer.
 const fresh=createDynamicChargingProvider({now,fetchImpl:async()=>{fetches++;return new Response('id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage\nFRTEST01,en_service,libre,2026-10-01T11:59:30Z\n');}}),plan=allowance(1);
 assert.equal((await fresh.query({allowance:plan,principal:'accepted'})).status,'ready');assert.equal(plan.used,1);assert.deepEqual(plan.providers,['charging']);
 assert.equal((await fresh.query({allowance:allowance(0),principal:'cached'})).status,'cached');assert.equal(fetches,1);
});

test('charging discovery cannot hide national-feed allowance exhaustion as an availability outage',async()=>{
 let staticCalls=0,dynamicCalls=0;const plan=allowance(1),query=createChargingProvider({now,dynamicProvider:createDynamicChargingProvider({now,fetchImpl:async()=>{dynamicCalls++;assert.fail('exhausted national feed must not fetch');}}),fetchImpl:async()=>{staticCalls++;return Response.json({results:[{id_station_itinerance:'FRTEST01',id_pdc_itinerance:'FRTEST0101',adresse_station:'TEST ONLY Charging street',consolidated_longitude:4,consolidated_latitude:45,consolidated_is_lon_lat_correct:'True',puissance_nominale:150,prise_type_combo_ccs:'true'}],total_count:1});}}).query;
 await assert.rejects(query({coordinates:[4,45],radiusKm:10},{allowance:plan,principal:'same-owner'}),{code:'PLANNING_ALLOWANCE'});assert.equal(staticCalls,1);assert.equal(dynamicCalls,0);assert.equal(plan.used,1);
});

function sourceFixture(){
 const origin={label:'TEST ONLY Origin street',coordinates:[2.3,48.85]},destination={label:'TEST ONLY Destination street',coordinates:[3,48.85]},point={label:'TEST ONLY Pause street',coordinates:[2.6,48.85]},request={origin,destination,waypoints:[]};
 const road={id:'test-road',distanceMeters:20000,durationSeconds:600,legs:[{distanceMeters:20000,durationSeconds:600}],geometry:{type:'LineString',coordinates:[origin.coordinates,destination.coordinates]}},result={status:'ready',dataMode:'provider-reference',providerMode:'reference',...request,routes:[road],source:ROUTE_SOURCE,fetchedAt:new Date(CLOCK).toISOString()},entry={request,result,routes:[road],expiresAt:CLOCK+900000};
 return {now,getRouteEntry:()=>entry,point,selectors:{quoteToken:'a'.repeat(32),routeId:road.id}};
}
for(const kind of ['restaurant','fuel','charging','stay','break','meal'])test(`${kind} orchestration retains allowance and principal and cannot downgrade typed supplier limits`,async()=>{
 const f=sourceFixture(),controller=new AbortController(),plan=allowance(1),error=new lifetimeApi.PlanningLimitError('PLANNING_ALLOWANCE');let calls=0;
 const options={signal:controller.signal,allowance:plan,principal:'same-owner'},dispatch=async(_input,...args)=>{calls++;const forwarded=args.at(-1);assert.equal(forwarded.allowance,plan);assert.equal(forwarded.principal,options.principal);assert.equal(typeof forwarded.check,'function');forwarded.check();throw error;};
 let operation;
 if(kind==='restaurant')operation=createRestaurantSearchService({...f,provider:{query:dispatch}}).search({...f.selectors,at:'origin',index:0,radiusMeters:1000},options);
 else if(kind==='fuel')operation=createFuelCorridorService({...f,registerCorridor:()=>assert.fail('limited result cannot register')}).fuelCorridor({...f.selectors,fuel:'E10'},{...options,queryFuel:dispatch});
 else if(kind==='charging')operation=createChargingCorridorService({...f,registerCorridor:()=>assert.fail('limited result cannot register')}).chargingCorridor(f.selectors,{...options,queryCharging:dispatch});
 else if(kind==='stay'||kind==='break'){
  const service=kind==='stay'?createStayDetourService(f):createBreakDetourService(f),input={...f.selectors,candidates:[{id:'first',point:f.point}],insertionAfterStop:0,maxExtraMinutes:30};
  operation=kind==='stay'?service.stayDetours(input,{...options,route:dispatch}):service.breakDetours(input,{...options,route:dispatch});
 }else operation=createMealCorridorService({now,wallNow:()=>0,lane:{active:false},provider:{capabilities:()=>({minimumIntervalMs:2000})},mealService:{corridorAreas:()=>({status:'ready',areas:[{token:'b'.repeat(32)}],road:f.selectors,context:{},expiresAt:new Date(CLOCK+900000).toISOString()}),search:dispatch}}).search({...f.selectors,windowId:'2026-10-01:lunch',context:{},radiusMeters:1000},options);
 await assert.rejects(operation,value=>value===error);assert.equal(calls,1);assert.equal(plan.used,0);
});

test('meal corridor retains the incoming typed deadline through its local cancellation signal',async()=>{
 const f=sourceFixture(),controller=new AbortController(),error=new lifetimeApi.PlanningLimitError('PLANNING_DEADLINE'),lane={active:false};let calls=0,forwardedSignal;
 const service=createMealCorridorService({now,wallNow:()=>0,lane,provider:{capabilities:()=>({minimumIntervalMs:2000})},mealService:{corridorAreas:()=>({status:'ready',areas:[{token:'b'.repeat(32)}],road:f.selectors,context:{},expiresAt:new Date(CLOCK+900000).toISOString()}),search:async(_input,options)=>{calls++;forwardedSignal=options.signal;return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true}));}}});
 const pending=service.search({...f.selectors,windowId:'2026-10-01:lunch',context:{},radiusMeters:1000},{signal:controller.signal,allowance:allowance(1),principal:'same-owner'});controller.abort(error);
 await assert.rejects(pending,value=>value===error);assert.equal(calls,1);assert.equal(forwardedSignal.reason,error);assert.equal(lane.active,false);
});
