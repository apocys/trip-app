import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createStayQuoteRegistry} from '../server/stay-quotes.mjs';
import {createFuelDetourService} from '../server/fuel-detours.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createEvSessionRegistry} from '../server/ev-sessions.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../server/hotels.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {EV_PRICE_SOURCE} from '../server/ev-prices.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
// TEST ONLY immutable reported evidence and an unchanged clock. No live requests.
const START=Date.parse('2026-10-04T08:00:00Z'),iso=value=>new Date(value).toISOString(),TOKEN='a'.repeat(32),VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71',TARIFF='c6adf982-4e41-431b-833a-dfa89b484c75';
const request={origin:{label:'TEST ONLY Lyon street',coordinates:[4.8,45.7]},destination:{label:'TEST ONLY Paris street',coordinates:[2.3,48.8]},waypoints:[]};
const road=(durationSeconds=3600)=>({id:'test-road',distanceMeters:100000,durationSeconds,legs:[{distanceMeters:100000,durationSeconds}],geometry:{type:'LineString',coordinates:[request.origin.coordinates,request.destination.coordinates]}});
const preview=(duration=3600,time=START)=>({status:'ready',...structuredClone(request),routes:[road(duration)],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(time)});
const capacity=error=>error?.code==='PLANNER_CAPACITY'&&!/expir/i.test(error.message);
const profile={kind:'petrol',consumptionPer100:6.5,priceMilliEurosPerUnit:1900};
function services(extra={}){let clock=START,calls=0;const api=createLiveTripServices({env:{},now:()=>clock,tolls:{query:async()=>({status:'disabled'}),capabilities:()=>({})},hotels:{query:async()=>{calls++;return {status:'ready',hotels:[{id:'test-hotel',offers:[]}]};},detail:async()=>({status:'ready',hotel:{id:'test-hotel'}}),capabilities:()=>({})},...extra});return {api,clock:()=>clock,advance:ms=>{clock+=ms;},calls:()=>calls};}
test('route count capacity rejects new authority and preserves the first traveller at unchanged time',async()=>{
 const f=services(),first=f.api.register(preview(),request);for(let i=1;i<100;i++)f.api.register(preview(),request);
 assert.throws(()=>f.api.register(preview(),request),capacity);assert.equal((await f.api.estimate({quoteToken:first.quoteToken,profile})).status,'ready');assert.equal(first.quoteExpiresAt,iso(START+900000));
});
test('candidate search cannot silently self-evict its earlier route tickets',async()=>{
 const f=services(),first=f.api.register(preview(),request);let refused=0;for(let i=0;i<130;i++){try{f.api.register(preview(),request);}catch(error){assert.ok(capacity(error));refused++;}}
 assert.ok(refused>0);assert.equal((await f.api.estimate({quoteToken:first.quoteToken,profile})).status,'ready');
});
test('expired route pruning admits a new observed road without renewing an old ticket',async()=>{
 const f=services(),first=f.api.register(preview(),request);for(let i=1;i<100;i++)f.api.register(preview(),request);f.advance(900000);const fresh=f.api.register(preview(3600,f.clock()),request);assert.equal(fresh.quoteExpiresAt,iso(START+1800000));await assert.rejects(()=>f.api.estimate({quoteToken:first.quoteToken,profile}),/expired/);assert.equal((await f.api.estimate({quoteToken:fresh.quoteToken,profile})).status,'ready');
});
const stopInput=token=>({quoteToken:token,routeId:'test-road',maxDailyDrivingHours:6,departureDate:'2026-10-05'});
test('anchor overflow preserves the first anchor and multi-anchor failure publishes none',async()=>{
 const f=services(),short=f.api.register(preview(),request),long=f.api.register(preview(25000),request),first=f.api.stops(stopInput(short.quoteToken)).anchors[0];for(let i=1;i<199;i++)f.api.stops(stopInput(short.quoteToken));
 assert.throws(()=>f.api.stops(stopInput(long.quoteToken)),capacity);assert.equal(f.api.stops(stopInput(short.quoteToken)).anchors.length,1);assert.throws(()=>f.api.stops(stopInput(short.quoteToken)),capacity);
 const reply=await f.api.hotelSearch({anchorToken:first.anchorToken,checkin:'2026-10-05',checkout:'2026-10-06',adults:1,children:[],rooms:1,guestNationality:'FR'});assert.equal(reply.status,'ready');assert.equal(f.calls(),1);
});
test('hotel detail ticket admission rejects before another supplier call and keeps the old detail usable',async()=>{
 const f=services(),source=f.api.register(preview(),request),anchor=f.api.stops(stopInput(source.quoteToken)).anchors[0],input={anchorToken:anchor.anchorToken,checkin:'2026-10-05',checkout:'2026-10-06',adults:1,children:[],rooms:1,guestNationality:'FR'},first=await f.api.hotelSearch(input);for(let i=1;i<200;i++)await f.api.hotelSearch(input);
 await assert.rejects(()=>f.api.hotelSearch(input),capacity);assert.equal(f.calls(),200);assert.equal((await f.api.hotelDetail({detailToken:first.detailToken,hotelId:'test-hotel'})).status,'ready');
});
function quoteFixture(){const q={coordinates:[4.84,47.02],radiusKm:10,checkin:'2026-10-05',checkout:'2026-10-06',adults:1,children:[],rooms:1,guestNationality:'FR',currency:'EUR'},normalized=validateHotelQuery(q,START),result={...normalized,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,fetchedAt:iso(START),hotels:[{id:'test-hotel',coordinates:[4.85,47.01],sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'test-offer',checkin:normalized.checkin,checkout:normalized.checkout,nights:1,occupancies:normalized.occupancies,occupancyConfirmed:true,sandbox:false,price:{currency:'EUR',totalCents:1000,retailTotalCents:1000,publicPriceCents:1000,providerPublicSubtotalCents:1000,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true}}]}]},selector=token=>({quoteToken:token,hotelId:'test-hotel',offerId:'test-offer',point:{label:'TEST ONLY hotel address',coordinates:[4.85,47.01]},checkin:q.checkin,checkout:q.checkout,party:{adults:1,children:0,rooms:1},childAges:[],guestNationality:'FR'});return {q,result,selector};}
test('whole-stay quotes reject new admission rather than erase still-live supplier prices',()=>{
 const f=quoteFixture(),registry=createStayQuoteRegistry({now:()=>START,maxEntries:2}),first=registry.register({result:f.result,request:f.q});registry.register({result:f.result,request:f.q});assert.throws(()=>registry.register({result:f.result,request:f.q}),capacity);assert.equal(registry.resolve(f.selector(first.quoteToken)).priceCents,1000);assert.equal(registry.resolve(f.selector(first.quoteToken)).quoteExpiresAt,iso(START+600000));
});
test('charging discovery overflow preserves previous station authority',async()=>{
 const f=services({vehicleCatalog:{query:async()=>({status:'ready',vehicles:[{id:VEHICLE,label:'TEST ONLY vehicle'}]})},evPrices:{capabilities:()=>({cacheApproved:false}),query:async()=>({status:'ready'})}}),value={status:'ready',fetchedAt:iso(START),stations:[{id:'test-station',name:'TEST ONLY station',coordinates:[2.3,48.87]}]},first=f.api.registerCharging(value);for(let i=1;i<200;i++)f.api.registerCharging(value);assert.throws(()=>f.api.registerCharging(value),capacity);assert.equal((await f.api.evEstimate({stationToken:first.stationToken,stationId:'test-station',vehicleId:VEHICLE,socStart:20,socEnd:80,startTimeMinutes:720})).status,'ready');
});
function fuelFixture(){const point={label:'TEST ONLY fuel address',coordinates:[2.3,48.87]},row={id:'test-fuel',address:point.label,city:'Test city',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:iso(START),fetchedAt:iso(START),freshness:'reported-within-24h',stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:2.3,lat:48.87}},result={status:'ready',searchMode:'coordinates',coordinates:point.coordinates,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',fetchedAt:iso(START),stations:[row]};return {point,result,search:{coordinates:point.coordinates,radiusKm:10}};}
test('fuel search admission preserves the original price selector',()=>{
 const f=fuelFixture(),registry=createFuelDetourService({now:()=>START}),first=registry.registerFuel(f.result,f.search);for(let i=1;i<100;i++)registry.registerFuel(f.result,f.search);assert.throws(()=>registry.registerFuel(f.result,f.search),capacity);assert.equal(registry.resolveFuelPrice({fuelToken:first.fuelToken,stationId:'test-fuel',fuel:'E10',point:f.point,kind:'petrol',compatible:true}).priceMilliEurosPerLitre,1700);
});
test('EV session admission preserves the original modeled evidence',()=>{
 const point={label:'TEST ONLY station address',coordinates:[2.3,48.87]},request={stationId:'test-station',vehicleId:VEHICLE,socStart:20,socEnd:80,startTimeMinutes:720},result={status:'ready',...request,observedAt:iso(START),sourceUrl:EV_PRICE_SOURCE,offers:[{tariffId:TARIFF,currency:'EUR',startTimeMinutes:720,monthlyFeeCents:0,monthlyMinSpendCents:0,eligibility:'unknown',pointEstimates:[{plug:'ccs',powerKw:150,sessionCents:1800,energyKwh:30,durationMinutes:30,isAveragePrice:false,noPriceReason:null}]}]},registry=createEvSessionRegistry({now:()=>START,retentionApproved:()=>true}),register=()=>registry.register({result,request,point,vehicleLabel:'TEST ONLY EV',discoveryExpiresAt:START+600000}),first=register();for(let i=1;i<100;i++)register();assert.throws(register,capacity);assert.equal(registry.resolveEvSession({sessionToken:first.sessionToken,point,vehicleId:VEHICLE,compatible:true,eligible:true,tariffId:TARIFF,plug:'ccs',powerKw:150}).sessionCents,1800);
});
function mealFixture(){const points=[request.origin.coordinates,request.destination.coordinates],distanceMeters=Math.round(angle(vector(points[0]),vector(points[1]))*R),timed={...road(14400),distanceMeters,legs:[{distanceMeters,durationSeconds:14400}],guidance:{status:'ready',steps:[{legIndex:0,stepIndex:0,distanceMeters,durationSeconds:14400,geometry:{type:'LineString',coordinates:points},maneuver:{type:'depart'}},{legIndex:0,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[points[1],points[1]]},maneuver:{type:'arrive'}}]}},entry={request,result:{...preview(),routes:[timed]},routes:[timed],expiresAt:START+900000},input={quoteToken:TOKEN,routeId:'test-road',windowId:'2026-10-05:lunch',context:{departureDate:'2026-10-05',stops:[],schedule:{...emptyTripSchedule([]),departureTime:'11:00'},mealPreferences:defaultMealPreferences()}};return {entry,input};}
test('meal corridor batches do not partially register or erase earlier meal-area authority',async()=>{
 const f=mealFixture(),service=createMealRoadSearchService({now:()=>START,getRouteEntry:()=>f.entry,provider:{query:async()=>({status:'no-data',candidates:[],fetchedAt:iso(START)})}}),first=service.area(f.input);assert.equal(first.status,'ready');for(let i=1;i<99;i++)service.area(f.input);
 assert.throws(()=>service.corridorAreas(f.input),capacity);assert.equal(service.area(f.input).status,'ready');assert.throws(()=>service.area(f.input),capacity);assert.equal((await service.search({mealAreaToken:first.area.token,radiusMeters:1000})).status,'no-data');
});

// Byte limits count serialized Map evidence, UTF-8 and fixed per-record overhead.
const {publishTickets,checkTicketCapacity,checkTicketReplacement,TICKET_LIMITS}=await import('../server/ticket-capacity.mjs');
test('byte admission counts nested Map and UTF-8 evidence and rejects a whole oversized batch',()=>{
 const store=new Map(),row={expiresAt:START+1000,data:new Map([['hotel',new Map([['offer','é'.repeat(100)]])]])},size=256+Buffer.byteLength(JSON.stringify(row,(_key,item)=>item instanceof Map?[...item]:item)),limits={maxEntries:10,maxBytes:size+300};
 publishTickets(store,[['first',row]],limits,START);
 assert.throws(()=>publishTickets(store,[['second',{expiresAt:START+1000}],['third',{expiresAt:START+1000}]],limits,START),capacity);
 assert.deepEqual([...store.keys()],['first']);assert.equal(store.get('first'),row);
 assert.throws(()=>publishTickets(new Map(),[['huge',row]],{maxEntries:10,maxBytes:size-1},START),capacity);
});
test('byte budget is reclaimed only by expiration and mutable replacement cannot erase authority',()=>{
 const store=new Map(),first={expiresAt:START+1000,data:'small'},limits={maxEntries:2,maxBytes:600};publishTickets(store,[['first',first]],limits,START);
 assert.throws(()=>checkTicketReplacement(store,'first',{...first,data:'x'.repeat(1000)},limits,START),capacity);assert.equal(store.get('first'),first);
 assert.throws(()=>publishTickets(store,[['second',{expiresAt:START+2000,data:'x'.repeat(200)}]],limits,START),capacity);assert.equal(store.size,1);
 publishTickets(store,[['second',{expiresAt:START+2000,data:'x'.repeat(200)}]],limits,START+1000);assert.deepEqual([...store.keys()],['second']);
 assert.throws(()=>checkTicketCapacity(store,limits,NaN),capacity);assert.equal(store.size,1);
});
test('duplicate or existing keys cannot replace still-valid ticket authority during batch publication',()=>{
 const store=new Map(),limits={maxEntries:10,maxBytes:10000},row={expiresAt:START+1000};publishTickets(store,[['first',row]],limits,START);
 for(const rows of [[['first',{...row,data:'overwrite'}]],[['second',row],['second',row]]])assert.throws(()=>publishTickets(store,rows,limits,START),capacity);
 assert.deepEqual([...store.entries()],[['first',row]]);
});
test('route byte admission refuses an oversized snapshot while the old trip remains usable',async()=>{
 const f=services(),first=f.api.register(preview(),request),large=preview();large.routes[0].providerPadding='x'.repeat(TICKET_LIMITS.routes.maxBytes/2);
 assert.throws(()=>f.api.register(large,request),capacity);assert.equal((await f.api.estimate({quoteToken:first.quoteToken,profile})).status,'ready');f.api.assertRouteAdmission();
});
test('concurrent hotel searches recheck admission after their awaits and preserve both older authority and the admitted result',async()=>{
 let held=false,calls=0;const pending=[],f=services({hotels:{query:async()=>{calls++;if(held)await new Promise(resolve=>pending.push(resolve));return {status:'ready',hotels:[{id:'test-hotel',offers:[]}]};},detail:async()=>({status:'ready',hotel:{id:'test-hotel'}}),capabilities:()=>({})}}),source=f.api.register(preview(),request),anchor=f.api.stops(stopInput(source.quoteToken)).anchors[0],input={anchorToken:anchor.anchorToken,checkin:'2026-10-05',checkout:'2026-10-06',adults:1,children:[],rooms:1,guestNationality:'FR'},first=await f.api.hotelSearch(input);
 for(let i=1;i<199;i++)await f.api.hotelSearch(input);held=true;
 const a=f.api.hotelSearch(input),b=f.api.hotelSearch(input);assert.equal(pending.length,2);pending[0]();const admitted=await a;const rejected=assert.rejects(b,capacity);pending[1]();await rejected;
 assert.equal(calls,201);assert.equal((await f.api.hotelDetail({detailToken:first.detailToken,hotelId:'test-hotel'})).status,'ready');assert.equal((await f.api.hotelDetail({detailToken:admitted.detailToken,hotelId:'test-hotel'})).status,'ready');await assert.rejects(()=>f.api.hotelSearch(input),capacity);assert.equal(calls,201);
});
test('public discovery preflight rejects full registries before callers dispatch another supplier request',()=>{
 const f=services(),value={status:'ready',fetchedAt:iso(START),stations:[{id:'test-station',name:'TEST ONLY station',coordinates:[2.3,48.87]}]},fuel=fuelFixture();for(let i=0;i<100;i++){f.api.register(preview(),request);f.api.registerFuel(fuel.result,fuel.search);}for(let i=0;i<200;i++)f.api.registerCharging(value);
 assert.throws(f.api.assertRouteAdmission,capacity);assert.throws(f.api.assertChargingAdmission,capacity);assert.throws(f.api.assertFuelAdmission,capacity);
});
