import test from 'node:test';
import assert from 'node:assert/strict';
import { createTollProvider } from '../server/tolls.mjs';
const input={route:{type:'LineString',coordinates:[[4,45],[5,46]]},departureAt:'2026-10-04T12:00:00Z'};
const env={TRIP_TOLLS_ENABLED:'true',TRIP_TOLLGURU_KEY:'test-private-key'};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const response=()=>new Response(JSON.stringify({status:'ok',summary:{currency:'EUR'},route:{costs:{cash:1},hasTolls:true}}));
test('pre-aborted toll subscriber spends no attempt',async()=>{let calls=0;const controller=new AbortController();controller.abort();const provider=createTollProvider({env,budget:{reserve:async()=>{calls++;return true;}}});await assert.rejects(provider.query(input,{signal:controller.signal}),{name:'AbortError'});assert.equal(calls,0);});
test('one toll subscriber cancels without aborting a surviving subscriber',async()=>{const hold=deferred();let calls=0;let upstream;const provider=createTollProvider({env,budget:{reserve:async()=>true},fetchImpl:async(_url,options)=>{calls++;upstream=options.signal;return hold.promise;}});const controller=new AbortController();const cancelled=provider.query(input,{signal:controller.signal});const valid=provider.query(input);await tick();controller.abort();await assert.rejects(cancelled,{name:'AbortError'});assert.equal(upstream.aborted,false);hold.resolve(response());assert.equal((await valid).status,'ready');assert.equal(calls,1);});
test('expiry during a spent reservation skips fetch and preserves caller error',async()=>{const hold=deferred();let reserved=0;let fetches=0;let valid=true;const expired=new Error('expired-authority');const provider=createTollProvider({env,budget:{reserve:async()=>{reserved++;await hold.promise;return true;}},fetchImpl:async()=>{fetches++;return response();}});const result=provider.query(input,{check:()=>{if(!valid)throw expired;}});await tick();valid=false;hold.resolve();await assert.rejects(result,error=>error===expired);assert.equal(reserved,1);assert.equal(fetches,0);});
test('all callers abandon held fetch; draining capacity prevents replacement and late data never caches',async()=>{const holds=[deferred(),deferred()];let fetches=0;const signals=[];const provider=createTollProvider({env,budget:{reserve:async()=>true},fetchImpl:async(_url,options)=>{signals.push(options.signal);const hold=holds[fetches++];return hold?hold.promise:response();}});const a=new AbortController(),b=new AbortController();const first=provider.query(input,{signal:a.signal});const second=provider.query({...input,paymentMethod:'tag'},{signal:b.signal});await tick();a.abort();b.abort();await Promise.all([assert.rejects(first,{name:'AbortError'}),assert.rejects(second,{name:'AbortError'})]);assert.ok(signals.every(signal=>signal.aborted));assert.equal((await provider.query(input)).status,'busy');assert.equal(fetches,2);holds.forEach(hold=>hold.resolve(response()));await tick();await tick();const fresh=await provider.query(input);assert.equal(fresh.status,'ready');assert.equal(fresh.fromCache,false);assert.equal(fetches,3);});

import { createHotelProvider } from '../server/hotels.mjs';
import { createGeographyProvider } from '../server/geography.mjs';
import { createEvPriceProvider } from '../server/ev-prices.mjs';
import { createEvVehicleCatalog } from '../server/ev-vehicles.mjs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const now=Date.parse('2026-10-04T12:00:00Z');
const geoRequest={origin:{label:'Lyon',coordinates:[4,45]},destination:{label:'Paris',coordinates:[5,46]}};
async function adapters(t){
 const folder=await mkdtemp(path.join(tmpdir(),'provider-lifetime-'));t.after(()=>rm(folder,{recursive:true,force:true}));
 const mapFile=path.join(folder,'mapping.json');
 const vehicleId='46adf982-4e41-431b-833a-dfa89b484c71';
 await writeFile(mapFile,JSON.stringify({version:1,stations:{station:{network:'6e62cd2d-f29d-4107-b087-6d4f75261cce',coordinates:[4,45],country:'FR',chargePoints:[{plug:'ccs',powerKw:150}],sourceUrl:'https://chargeprice.app/station',verifiedAt:'2026-10-04'}}}));
 const hotelEnv={TRIP_HOTELS_ENABLED:'true',TRIP_LITEAPI_ENV:'sandbox',TRIP_LITEAPI_KEY:'sand_test-only-no-real-credential'};
 const hotelInput={coordinates:[4,45],checkin:'2026-10-05',checkout:'2026-10-06',adults:2,children:[],rooms:1,guestNationality:'FR'};
 const lanes=()=>({geocode:{active:false,lastStart:-Infinity},route:{active:false,lastStart:-Infinity}});
 const geoPayload={type:'FeatureCollection',features:[],code:'Ok',routes:[{distance:1000,duration:100,geometry:input.route}],waypoints:[]};
 const tomtomPayload={routes:[{summary:{lengthInMeters:1000,travelTimeInSeconds:100},legs:[{points:[{longitude:4,latitude:45},{longitude:5,latitude:46}]}]}]};
 const evEnv={TRIP_EV_PRICES_ENABLED:'true',TRIP_CHARGEPRICE_COMMERCIAL_APPROVED:'true',TRIP_CHARGEPRICE_MAPPING_APPROVED:'true',TRIP_CHARGEPRICE_CACHE_APPROVED:'true',TRIP_CHARGEPRICE_KEY:'test-private-key',TRIP_CHARGEPRICE_STATION_MAP_FILE:mapFile};
 const evInput={stationId:'station',vehicleId,socStart:20,socEnd:80,startTimeMinutes:720};
 return [
  {name:'hotel rates',make:opts=>{const p=createHotelProvider({env:hotelEnv,now:()=>now,...opts});return options=>p.query(hotelInput,options);},payload:{sandbox:true,data:[],hotels:[]}},
  {name:'hotel details',make:opts=>{const p=createHotelProvider({env:hotelEnv,now:()=>now,...opts});return options=>p.detail({hotelId:'hotel'},options);},payload:{data:{id:'hotel',name:'Hotel'}}},
  {name:'IGN geocode',make:opts=>{const p=createGeographyProvider({env:{},now:()=>now,lanes:lanes(),...opts});return options=>p.geocode('Lyon centre',options);},payload:geoPayload,unpaid:true},
  {name:'IGN reverse',make:opts=>{const p=createGeographyProvider({env:{},now:()=>now,lanes:lanes(),...opts});return options=>p.reverse([4,45],options);},payload:geoPayload,unpaid:true},
  {name:'OSRM route',make:opts=>{const p=createGeographyProvider({env:{},now:()=>now,lanes:lanes(),...opts});return options=>p.route(geoRequest,options);},payload:geoPayload,unpaid:true},
  {name:'TomTom route',make:opts=>{const p=createGeographyProvider({env:{TRIP_ROUTING_PROVIDER:'tomtom',TRIP_TOMTOM_KEY:'test-private-key',TRIP_TOMTOM_ROUTING_ENABLED:'true'},now:()=>now,lanes:lanes(),...opts});return options=>p.route(geoRequest,options);},payload:tomtomPayload},
  {name:'EV prices',make:opts=>{const p=createEvPriceProvider({env:evEnv,now:()=>now,...opts});return options=>p.query(evInput,[4,45],options);},payload:{data:[]}}
 ];
}
test('every provider path checks cancelled and expired authority before any supplier work',async t=>{
 for(const adapter of await adapters(t))await t.test(adapter.name,async()=>{
  let reservations=0,fetches=0;const query=adapter.make({budget:{reserve:async()=>{reservations++;return true;}},fetchImpl:async()=>{fetches++;return Response.json(adapter.payload);}});
  const controller=new AbortController();controller.abort();await assert.rejects(query({signal:controller.signal}),{name:'AbortError'});
  const expired=new Error('expired');await assert.rejects(query({check:()=>{throw expired;}}),error=>error===expired);
  assert.equal(reservations,0);assert.equal(fetches,0);
 });
 const controller=new AbortController();controller.abort();await assert.rejects(createEvVehicleCatalog().query({signal:controller.signal}),{name:'AbortError'});
});
test('all paid paths prune caller authority after ledger reservation without refund or dispatch',async t=>{
 for(const adapter of (await adapters(t)).filter(item=>!item.unpaid))await t.test(adapter.name,async()=>{
  const hold=deferred();let reservations=0,fetches=0,valid=true;
  const query=adapter.make({budget:{reserve:async()=>{reservations++;await hold.promise;return true;}},fetchImpl:async()=>{fetches++;return Response.json(adapter.payload);}});
  const expired=new Error('expired');const pending=query({check:()=>{if(!valid)throw expired;}});
  // EV mapping reads a bounded file before entering its ledger.
  while(!reservations)await tick();valid=false;hold.resolve();
  await assert.rejects(pending,error=>error===expired);assert.equal(reservations,1);assert.equal(fetches,0);
 });
});
test('each supplier path coalesces, survives one cancelled caller, and returns isolated results',async t=>{
 for(const adapter of await adapters(t))await t.test(adapter.name,async()=>{
  const hold=deferred();let fetches=0;let signal;const query=adapter.make({budget:{reserve:async()=>true},fetchImpl:async(_url,options)=>{fetches++;signal=options.signal;return hold.promise;}});
  const controller=new AbortController();const first=query({signal:controller.signal});const second=query();
  while(!fetches)await tick();controller.abort();await assert.rejects(first,{name:'AbortError'});assert.equal(signal.aborted,false);
  hold.resolve(Response.json(adapter.payload));const valid=await second;assert.notEqual(valid.status,'unavailable');assert.equal(fetches,1);
 });
});
test('every supplier response body is cancelled when all subscribers disconnect; cancelled bytes never cache',async t=>{
 for(const adapter of await adapters(t))await t.test(adapter.name,async()=>{
  let cancelled=0,fetches=0;let bodyStarted=false;
  const query=adapter.make({budget:{reserve:async()=>true},fetchImpl:async()=>{fetches++;return fetches===1?new Response(new ReadableStream({start(){bodyStarted=true;},cancel(){cancelled++;}}),{headers:{'content-type':'application/json'}}):Response.json(adapter.payload);}});
  const controller=new AbortController();const pending=query({signal:controller.signal});while(!bodyStarted)await tick();await tick();controller.abort();await assert.rejects(pending,{name:'AbortError'});await tick();assert.equal(cancelled,1);
  // Geographic spacing is intentionally retained after an attempted dispatch.
  if(!adapter.name.includes('IGN')&&!adapter.name.includes('route')){const fresh=await query();assert.notEqual(fresh.status,'busy');assert.equal(fresh.fromCache,false);assert.equal(fetches,2);}
 });
});

test('authority expiry at supplier completion prunes only expired subscriber and preserves isolated live result',async()=>{
 const hold=deferred();let valid=true;let fetches=0;let cancellations=0;
 const expired=new Error('expired-authority');
 const provider=createTollProvider({env,budget:{reserve:async()=>true},fetchImpl:async()=>{fetches++;return hold.promise;}});
 const stale=provider.query(input,{check:()=>{if(!valid)throw expired;}});const live=provider.query(input);
 await tick();valid=false;hold.resolve(response());await assert.rejects(stale,error=>error===expired);const result=await live;assert.equal(result.status,'ready');assert.equal(fetches,1);
 result.tollCents=999;assert.equal((await provider.query(input)).tollCents,100);
 const second=createTollProvider({env,budget:{reserve:async()=>true},fetchImpl:async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('{}'));},cancel(){cancellations++;}}))});
 const controller=new AbortController();const pending=second.query(input,{signal:controller.signal});await tick();controller.abort();await assert.rejects(pending,{name:'AbortError'});await tick();assert.equal(cancellations,1);
});

import { createRequestCoalescer } from '../server/request-lifetime.mjs';
test('physical reader cancellation retains capacity until supplier cancellation settles',async()=>{
 const held=deferred();const pending=new Map();let started=false;let calls=0;
 const requests=createRequestCoalescer({pending,maxPending:1});
 const controller=new AbortController();
 const result=requests.run('first',{signal:controller.signal},async lifetime=>{
  calls++;return lifetime.readText(new Response(new ReadableStream({cancel(){started=true;return held.promise;}})),1024);
 },'busy');
 await tick();controller.abort();await assert.rejects(result,{name:'AbortError'});await tick();assert.equal(started,true);assert.equal(pending.size,1);
 assert.equal(await requests.run('second',{},async()=>{calls++;return 'ready';},'busy'),'busy');assert.equal(calls,1);
 held.resolve();await tick();assert.equal(pending.size,0);assert.equal(await requests.run('second',{},async()=>{calls++;return 'ready';},'busy'),'ready');assert.equal(calls,2);
});
