import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveTripServices,approvedHotelImageOrigins} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
const routes=[{id:'fast',distanceMeters:100000,durationSeconds:3600,geometry:{type:'LineString',coordinates:[[2,48],[3,47]]}},{id:'cheap',distanceMeters:80000,durationSeconds:4000,geometry:{type:'LineString',coordinates:[[2,48],[2.8,47],[3,47]]}}];
const profile={kind:'petrol',consumptionPer100:6.5,priceMilliEurosPerUnit:1900};
const hotelCalls=[],detailCalls=[],tollCalls=[];
function services(now=()=>Date.now()) {
  return createLiveTripServices({env:{},now,budget:{reserve:async()=>false,status:async()=>({enabled:false})},hotels:{capabilities:()=>({configured:false}),query:async input=>{hotelCalls.push(input);return {status:'ready',hotels:[{id:'hotel-one',offers:[]}]};},detail:async input=>{detailCalls.push(input);return {status:'ready',hotel:{id:input.hotelId,phone:'+33123456789'}};}},tolls:{capabilities:()=>({configured:false}),query:async input=>{tollCalls.push(input);return {status:'disabled',currency:null,tollCents:null};}}});
}
test('cost tickets use server-owned full geometry and do not claim a cheapest total with unknown tolls',async()=>{
  tollCalls.length=0;const api=services();const original={status:'ready',routes:structuredClone(routes)};const result=api.register(original);original.routes[0].geometry.coordinates[0]=[0,0];
  const estimate=await api.estimate({quoteToken:result.quoteToken,profile,maxExtraMinutes:30,valueOfTimeCentsPerHour:1000});
  assert.deepEqual(tollCalls[0].route.coordinates[0],[2,48]);assert.equal(estimate.routes[0].cost.energyEstimateCents,1235);assert.equal(estimate.routes[0].cost.totalEstimateCents,null);assert.equal(estimate.comparison.recommendationBasis,'fastest-incomplete-costs');assert.equal(estimate.comparison.cheapestRouteId,null);
  await assert.rejects(()=>api.estimate({quoteToken:result.quoteToken,profile:{...profile,consumptionPer100:-1}}));
  await assert.rejects(()=>api.estimate({quoteToken:result.quoteToken,profile,geometry:routes[0].geometry}));
});
test('hotel search and contact details require expiring server-issued anchors and returned hotel identity',async()=>{
  hotelCalls.length=0;detailCalls.length=0;let time=Date.parse('2026-10-01T12:00:00Z');const api=services(()=>time);const preview=api.register({status:'ready',routes});
  const stops=api.stops({quoteToken:preview.quoteToken,routeId:'fast',maxDailyDrivingHours:6,departureDate:'2026-10-02'});assert.equal(stops.anchors.length,1);assert.equal(stops.anchors[0].kind,'destination');
  const search=await api.hotelSearch({anchorToken:stops.anchors[0].anchorToken,checkin:'2026-10-02',checkout:'2026-10-03',adults:2,children:[],rooms:1,guestNationality:'FR'});
  assert.deepEqual(hotelCalls[0].coordinates,[3,47]);assert.equal(hotelCalls[0].anchorToken,undefined);assert.equal(search.detourStatus,'unverified');
  await api.hotelDetail({detailToken:search.detailToken,hotelId:'hotel-one'});assert.equal(detailCalls.length,1);
  await assert.rejects(()=>api.hotelDetail({detailToken:search.detailToken,hotelId:'unseen'}));assert.equal(detailCalls.length,1);
  await assert.rejects(()=>api.hotelSearch({anchorToken:stops.anchors[0].anchorToken,coordinates:[0,0]}));
  time+=900001;assert.throws(()=>api.stops({quoteToken:preview.quoteToken,routeId:'fast',maxDailyDrivingHours:6,departureDate:'2026-10-02'}));await assert.rejects(()=>api.hotelDetail({detailToken:search.detailToken,hotelId:'hotel-one'}));
});
test('HTTP live endpoints enforce JSON, same origin, expired tickets, and no booking endpoint',async()=>{
  const api=services();const server=createApp({env:{},liveServices:api,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'ready',routes})}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${server.address().port}`;
  const post=(endpoint,input,headers={})=>fetch(`${base}${endpoint}`,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(input)});
  try {
    const input={origin:{label:'Start',coordinates:[2,48]},destination:{label:'End',coordinates:[3,47]}};
    const preview=await (await post('/api/route',input)).json();assert.equal(typeof preview.quoteToken,'string');
    const estimate=await post('/api/trip-estimates',{quoteToken:preview.quoteToken,profile});assert.equal(estimate.status,200);
    assert.equal((await post('/api/trip-estimates',{quoteToken:preview.quoteToken,profile},{origin:'https://foreign.example'})).status,403);
    assert.equal((await post('/api/trip-estimates',{quoteToken:'x'.repeat(32),profile})).status,400);
    assert.equal((await post('/api/hotels/detail',{hotelId:'hotel-one'})).status,400);
    assert.equal((await post('/api/book',{})).status,404);
    const capabilities=await (await fetch(`${base}/api/providers`)).json();assert.equal(capabilities.productionReady,false);assert.equal(capabilities.booking,'contact-handoff');assert.ok(!JSON.stringify(capabilities).includes('KEY'));
  } finally {server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
test('charging tickets bind discovered station identities and expire before a provider call',async()=>{
  let time=Date.parse('2026-10-01T12:00:00Z');const calls=[];
  let catalogReady=true;const api=createLiveTripServices({env:{},now:()=>time,vehicleCatalog:{query:async()=>({status:catalogReady?'ready':'unavailable',vehicles:[{id:'46adf982-4e41-431b-833a-dfa89b484c71',label:'Fixture car'}]})},evPrices:{capabilities:()=>({configured:false}),query:async input=>{calls.push(input);return {status:'ready'};}}});
  const discovery=api.registerCharging({status:'ready',fetchedAt:new Date(time).toISOString(),stations:[{id:'station-one',name:'TEST ONLY charging station',coordinates:[2.3,48.87]}]});
  const input={stationToken:discovery.stationToken,stationId:'station-one',vehicleId:'46adf982-4e41-431b-833a-dfa89b484c71',socStart:20,socEnd:80,startTimeMinutes:720};
  await api.evEstimate(input);assert.equal(calls.length,1);assert.equal(calls[0].stationToken,undefined);
  await assert.rejects(()=>api.evEstimate({...input,stationId:'unseen'}));
  await assert.rejects(()=>api.evEstimate({...input,coordinates:[0,0]}));
  await assert.rejects(()=>api.evEstimate({...input,vehicleId:'guessed-car'}));
  catalogReady=false;await assert.rejects(()=>api.evEstimate(input));
  time+=600001;await assert.rejects(()=>api.evEstimate(input));assert.equal(calls.length,1);
});
test('hotel photo display needs exact approved origins and cannot trust provider display flags',async()=>{
  assert.deepEqual(approvedHotelImageOrigins({TRIP_HOTEL_IMAGE_HOSTS:'images.example.com'}),[]);
  for(const host of ['*.example.com','127.0.0.1','images.local','images.example.com/path','images.example.com:443'])assert.deepEqual(approvedHotelImageOrigins({TRIP_VISUAL_RIGHTS_APPROVED:'true',TRIP_HOTEL_IMAGE_HOSTS:host}),[]);
  const api=createLiveTripServices({now:()=>Date.parse('2026-10-01T12:00:00Z'),env:{TRIP_VISUAL_RIGHTS_APPROVED:'true',TRIP_HOTEL_IMAGE_HOSTS:'images.example.com'},hotels:{query:async()=>({status:'ready',hotels:[{id:'one',photos:[{url:'https://images.example.com/a.jpg'},{url:'https://other.example.com/a.jpg',displayApproved:true},{url:'https://user:secret@images.example.com/a.jpg'},{url:'http://images.example.com/a.jpg'}]}]}),capabilities:()=>({configured:true})}});
  const road=api.register({status:'ready',routes});const stop=api.stops({quoteToken:road.quoteToken,routeId:'fast',departureDate:'2026-10-02',maxDailyDrivingHours:6}).anchors[0];
  const result=await api.hotelSearch({anchorToken:stop.anchorToken,checkin:'2026-10-02',checkout:'2026-10-03',adults:1,children:[],rooms:1,guestNationality:'FR'});assert.deepEqual(result.hotels[0].photos.map(photo=>photo.displayApproved),[true,false,false,false]);
});
test('managed routing readiness stays closed without a usable request budget and catalogs reject query overrides',async()=>{
  const api=services();const server=createApp({env:{NODE_ENV:'production',TRIP_VISUAL_RIGHTS_APPROVED:'true',TRIP_PRIVACY_APPROVED:'true',TRIP_IGN_USAGE_APPROVED:'true'},liveServices:api,geographyProvider:{capabilities:()=>({routing:'configured',routingProvider:'tomtom',geocoding:'enabled'}),geocode:async()=>({status:'disabled'}),route:async()=>({status:'disabled'})},vehicleCatalog:{query:async()=>({status:'disabled',vehicles:[]})}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${server.address().port}`;
  try{const ready=await fetch(`${base}/api/readiness`);assert.equal(ready.status,503);assert.equal((await ready.json()).gates.routingBudget,false);assert.equal((await fetch(`${base}/api/health`)).status,200);assert.equal((await fetch(`${base}/api/ev/vehicles?source=https://foreign.example`)).status,400);assert.deepEqual((await(await fetch(`${base}/api/ev/vehicles`)).json()).vehicles,[]);}finally{server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});

test('provider road quote issuance cannot extend original observation lifetime by even one millisecond',async()=>{
 const observed=Date.parse('2026-10-03T06:00:00.000Z');let time=observed+1;
 const api=services(()=>time),source={status:'ready',routes:structuredClone(routes),dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(observed).toISOString(),fromCache:false};
 const before=structuredClone(source),preview=api.register(source);
 assert.equal(Date.parse(preview.quoteExpiresAt),observed+900000);assert.equal(preview.fetchedAt,source.fetchedAt);assert.deepEqual(source,before);
 const anchor=api.stops({quoteToken:preview.quoteToken,routeId:'fast',maxDailyDrivingHours:6,departureDate:'2026-10-03'}).anchors[0];assert.equal(anchor.anchorExpiresAt,preview.quoteExpiresAt);
 time=observed+900000;tollCalls.length=0;
 await assert.rejects(()=>api.estimate({quoteToken:preview.quoteToken,profile}),error=>error.code==='INVALID_PROVIDER_REQUEST');assert.equal(tollCalls.length,0);
});

test('reissuing a cached road preserves its original deadline and expired observations cannot reach paid estimates',async()=>{
 const observed=Date.parse('2026-10-03T06:00:00.000Z');let time=observed+300000;
 const api=services(()=>time),source={status:'ready',routes:structuredClone(routes),dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(observed).toISOString(),fromCache:true};
 const first=api.register(source);assert.equal(first.quoteExpiresAt,new Date(observed+900000).toISOString());
 time=observed+899999;const cached=api.register(source);assert.equal(cached.quoteExpiresAt,first.quoteExpiresAt);assert.equal(cached.fetchedAt,source.fetchedAt);assert.equal(cached.fromCache,true);
 time=observed+900000;const expired=api.register(source);assert.equal(expired.quoteExpiresAt,first.quoteExpiresAt);tollCalls.length=0;
 for(const preview of [first,cached,expired])await assert.rejects(()=>api.estimate({quoteToken:preview.quoteToken,profile}),error=>error.code==='INVALID_PROVIDER_REQUEST');
 assert.equal(tollCalls.length,0);
});

test('route issuance is still bounded by the current issuance clock and legacy previews retain their old lifetime',()=>{
 const time=Date.parse('2026-10-03T06:00:00.000Z'),api=services(()=>time);
 const future=api.register({status:'ready',routes:structuredClone(routes),fetchedAt:new Date(time+1).toISOString()});assert.equal(future.quoteExpiresAt,new Date(time+900000).toISOString());
 const legacy=api.register({status:'ready',routes:structuredClone(routes)});assert.equal(legacy.quoteExpiresAt,new Date(time+900000).toISOString());
});
test('review without a meal sidecar fails with a deliberate obligation error when a suggested window is missing',()=>{
 const api=services(()=>Date.parse('2026-10-01T08:00:00Z')),road=api.register({status:'ready',routes:[{...structuredClone(routes[0]),durationSeconds:18000}]}),binding={options:{meals:true,tripMeals:{version:1,meals:[]}},mealsPolicy:{version:1,lunch:{mode:'suggest',start:'12:00',end:'14:00'},dinner:{mode:'packed',start:'19:00',end:'21:00'},minimumMinutes:45}},candidate={journey:{road:{quoteToken:road.quoteToken,routeId:road.routes[0].id},context:{departureDate:'2026-10-02',stops:[],schedule:{version:1,timeZone:'Europe/Paris',departureTime:'10:30',stops:[]}}}};
 assert.throws(()=>api.reviewCandidate({check(){},binding},candidate),error=>error.code==='MEAL_OBLIGATION_UNSUPPORTED'&&error.fields.length===1&&error.fields[0].meal==='lunch'&&error.fields[0].start==='12:00'&&error.fields[0].end==='14:00');
});

test('whole-trip retained review names a requested noon meal during hotel rest; deliberate packed food removes only that requirement',()=>{
 const api=services(()=>Date.parse('2026-10-01T08:00:00Z')),stop={id:'night',kind:'stay',point:{label:'Named hotel address',coordinates:[2.5,47.5]},reservation:'planned',checkin:'2026-10-02',checkout:'2026-10-03',phone:null,sourceUrl:null,party:null},source={...structuredClone(routes[0]),durationSeconds:7200,legs:[{distanceMeters:50000,durationSeconds:3600},{distanceMeters:50000,durationSeconds:3600}]},road=api.register({status:'ready',routes:[source]}),binding={options:{meals:true,tripMeals:{version:1,meals:[]}},mealsPolicy:{version:1,lunch:{mode:'suggest',start:'12:00',end:'14:00'},dinner:{mode:'packed',start:'19:00',end:'21:00'},minimumMinutes:45}},candidate={journey:{road:{quoteToken:road.quoteToken,routeId:road.routes[0].id},context:{departureDate:'2026-10-02',stops:[stop],schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId:'night',breakMinutes:null,nextDepartureLocal:'2026-10-03T08:00'}]}}}};
 assert.throws(()=>api.reviewCandidate({check(){},binding},candidate),error=>error.code==='MEAL_OBLIGATION_UNSUPPORTED'&&error.fields[0].localDate==='2026-10-02'&&error.fields[0].meal==='lunch'&&error.fields[0].timeZone==='Europe/Paris');
 binding.mealsPolicy.lunch.mode='packed';assert.doesNotThrow(()=>api.reviewCandidate({check(){},binding},candidate));
});

test('tolls-only lookup binds one registered road and exact departure without an energy profile or total',async()=>{
 tollCalls.length=0;const api=services(),preview=api.register({status:'ready',routes:structuredClone(routes)}),departureAt='2026-10-17T06:30:00.000Z';
 const result=await api.estimate({mode:'tolls-only',quoteToken:preview.quoteToken,routeId:'cheap',departureAt,paymentMethod:'cash'});
 assert.equal(result.mode,'tolls-only');assert.equal(result.routes.length,1);assert.equal(result.routes[0].id,'cheap');assert.equal(result.routes[0].cost,null);assert.equal(result.comparison,null);assert.equal(tollCalls.length,1);assert.deepEqual(tollCalls[0],{route:routes[1].geometry,departureAt,paymentMethod:'cash'});assert.equal(result.routes[0].tollSource.status,'disabled');
});
test('tolls-only rejects missing timing, forged geometry/route, added profile and expired ticket before provider calls',async()=>{
 tollCalls.length=0;let time=Date.parse('2026-10-06T10:00:00Z');const api=services(()=>time),preview=api.register({status:'ready',routes:structuredClone(routes)}),input={mode:'tolls-only',quoteToken:preview.quoteToken,departureAt:'2026-10-17T06:30:00.000Z'};
 for(const patch of [{departureAt:undefined},{departureAt:'invalid'},{departureAt:'2026-10-17T06:30:00Z'},{routeId:'forged'},{profile},{geometry:routes[0].geometry},{paymentMethod:'guessed'},{valueOfTimeCentsPerHour:100}])await assert.rejects(()=>api.estimate({...input,...patch}),error=>error.code==='INVALID_PROVIDER_REQUEST');assert.equal(tollCalls.length,0);
 time+=900000;await assert.rejects(()=>api.estimate(input),error=>error.code==='INVALID_PROVIDER_REQUEST');assert.equal(tollCalls.length,0);
});
test('tolls-only HTTP still uses the existing same-origin controlled estimate endpoint',async()=>{
 const api=services(),preview=api.register({status:'ready',routes:structuredClone(routes)}),server=createApp({env:{},liveServices:api});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${server.address().port}`,input={mode:'tolls-only',quoteToken:preview.quoteToken,routeId:'fast',departureAt:'2026-10-17T06:30:00.000Z'};
 try{const post=origin=>fetch(base+'/api/trip-estimates',{method:'POST',headers:{'content-type':'application/json',...(origin?{origin}:{})},body:JSON.stringify(input)}),response=await post();assert.equal(response.status,200);const result=await response.json();assert.equal(result.mode,'tolls-only');assert.equal(result.routes[0].cost,null);assert.equal((await post('https://foreign.example')).status,403);}finally{server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
