import test from 'node:test';
import assert from 'node:assert/strict';
import {createGeographyProvider} from '../server/geography.mjs';
import {createFuelProvider} from '../server/fuel.mjs';
import {createChargingProvider} from '../server/charging.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const lanes=()=>({geocode:{active:false,lastStart:-Infinity},route:{active:false,lastStart:-Infinity}});
const now=Date.parse('2026-10-04T12:00:00Z');
const route={origin:{label:'Lyon',coordinates:[4.8357,45.764]},destination:{label:'Paris',coordinates:[2.35,48.85]}};
const geoPayload={type:'FeatureCollection',features:[],code:'Ok',routes:[{distance:1000,duration:100,geometry:{type:'LineString',coordinates:[[4.8357,45.764],[2.35,48.85]]}}]};
const tomtomPayload={routes:[{summary:{lengthInMeters:1000,travelTimeInSeconds:100},legs:[{points:[{longitude:4.8357,latitude:45.764},{longitude:2.35,latitude:48.85}]}]}]};
const geoPaths=[
 {name:'geocode',kind:'geocode',call:(provider,options)=>provider.geocode('Lyon centre',options),fresh:(provider)=>provider.geocode('Paris centre')},
 {name:'reverse',kind:'geocode',call:(provider,options)=>provider.reverse([4.8357,45.764],options),fresh:(provider)=>provider.reverse([2.35,48.85])},
 {name:'OSRM',kind:'route',call:(provider,options)=>provider.route(route,options),fresh:(provider)=>provider.route({...route,destination:{label:'Dijon',coordinates:[5.04,47.32]}})},
 {name:'TomTom',kind:'route',env:{TRIP_ROUTING_PROVIDER:'tomtom',TRIP_TOMTOM_ROUTING_ENABLED:'true',TRIP_TOMTOM_KEY:'test-private-key'},call:(provider,options)=>provider.route(route,options),fresh:(provider)=>provider.route({...route,destination:{label:'Dijon',coordinates:[5.04,47.32]}})}
];
test('A43 expiry at final pre-dispatch checkpoint cannot latch a shared geography lane',async t=>{
 for(const item of geoPaths)await t.test(item.name,async()=>{
  let time=now,checks=0,fetches=0,reservations=0;const shared=lanes();
  const setup={env:item.env??{},lanes:shared,now:()=>time,budget:{reserve:async()=>{reservations++;return true;}},fetchImpl:async()=>{fetches++;return Response.json(item.name==='TomTom'?tomtomPayload:geoPayload);}};
  const provider=createGeographyProvider(setup),other=createGeographyProvider(setup);const expired=new Error('expired at final admission');
  await assert.rejects(item.call(provider,{check:()=>{checks++;time++;if(time>=now+3)throw expired;}}),error=>error===expired);
  assert.equal(fetches,0);assert.equal(reservations,0);assert.equal(shared[item.kind].active,false);
  time+=2000;const retry=await item.fresh(other);assert.ok(['ready','no-results'].includes(retry.status));assert.equal(fetches,1);assert.equal(shared[item.kind].active,false);
 });
});
test('A43 synchronous shared-instance pacing and physical cancelled drain remain intact',async()=>{
 let time=now,fetches=0;const shared=lanes(),hold=deferred();const setup={env:{},lanes:shared,now:()=>time,fetchImpl:async()=>{fetches++;return fetches===1?hold.promise:Response.json(geoPayload);}};
 const first=createGeographyProvider(setup),other=createGeographyProvider(setup);const controller=new AbortController();const work=first.geocode('Lyon centre',{signal:controller.signal});
 assert.equal((await other.geocode('Paris centre')).status,'busy');await tick();assert.equal(fetches,1);controller.abort();await assert.rejects(work,{name:'AbortError'});time+=2000;
 assert.equal((await other.geocode('Paris centre')).status,'busy');assert.equal(shared.geocode.active,true);
 hold.resolve(Response.json(geoPayload));await tick();assert.equal(shared.geocode.active,false);assert.notEqual((await other.geocode('Paris centre')).status,'busy');assert.equal(fetches,2);
});
const fuelRow={id:1,adresse:'1 rue du Centre',ville:'Lyon',geom:{lon:4.8357,lat:45.764},e10_prix:2,e10_maj:'2026-10-04T11:00:00Z',services_service:['Toilets']};
const chargingRow={id_station_itinerance:'FRABC001',id_pdc_itinerance:'FRABC00101',nom_station:'Lyon central',adresse_station:'1 rue du Centre',consolidated_commune:'Lyon',consolidated_longitude:4.8357,consolidated_latitude:45.764,consolidated_is_lon_lat_correct:'True',puissance_nominale:150,prise_type_combo_ccs:'true'};
const request={coordinates:[4.8357,45.764],radiusKm:10};
function fuelMutation(value){value.coordinates[0]=9;value.stations[0].coordinates.lon=9;value.stations[0].services.push('invented');}
function assertFuel(value){assert.deepEqual(value.coordinates,request.coordinates);assert.deepEqual(value.stations[0].coordinates,{lon:4.8357,lat:45.764});assert.deepEqual(value.stations[0].services,['Toilets']);}
function chargingMutation(value){value.coordinates[0]=9;value.stations[0].coordinates[0]=9;value.stations[0].points[0].connectors.push('type2');value.stations[0].points[0].powerKw=7;}
function assertCharging(value){assert.deepEqual(value.coordinates,request.coordinates);assert.deepEqual(value.stations[0].coordinates,request.coordinates);assert.deepEqual(value.stations[0].points[0].connectors,['ccs']);assert.equal(value.stations[0].points[0].powerKw,150);}
test('A45 fuel fresh, coalesced, cached and stale records are detached without extra supplier calls',async()=>{
 let time=now,calls=0,fail=false;const hold=deferred();const provider=createFuelProvider({now:()=>time,cacheMs:100,fetchImpl:async()=>{calls++;if(fail)throw new Error('outage');await hold.promise;return Response.json({results:[fuelRow],total_count:1});}});
 const first=provider.query(request,'E10'),coalesced=provider.query(request,'E10');await tick();hold.resolve();const [a,b]=await Promise.all([first,coalesced]);assert.equal(calls,1);fuelMutation(a);assertFuel(b);
 const cached=await provider.query(request,'E10');assertFuel(cached);fuelMutation(cached);const cachedAgain=await provider.query(request,'E10');assertFuel(cachedAgain);assert.equal(calls,1);
 time+=101;fail=true;const stale=await provider.query(request,'E10');assert.equal(stale.status,'stale-cache');assertFuel(stale);fuelMutation(stale);const staleAgain=await provider.query(request,'E10');assertFuel(staleAgain);assert.equal(staleAgain.status,'stale-cache');assert.equal(calls,3);assert.equal(staleAgain.fetchedAt,new Date(now).toISOString());
});
test('A45 charging fresh, coalesced, cached and stale records are detached without renewing source identity',async()=>{
 let time=now,calls=0,fail=false;const hold=deferred();const provider=createChargingProvider({dynamicEnabled:false,now:()=>time,cacheMs:100,minimumIntervalMs:0,fetchImpl:async()=>{calls++;if(fail)throw new Error('outage');await hold.promise;return Response.json({results:[chargingRow],total_count:1});}});
 const first=provider.query(request),coalesced=provider.query(request);await tick();hold.resolve();const [a,b]=await Promise.all([first,coalesced]);assert.equal(calls,1);chargingMutation(a);assertCharging(b);
 const cached=await provider.query(request);assertCharging(cached);chargingMutation(cached);assertCharging(await provider.query(request));assert.equal(calls,1);
 time+=101;fail=true;const stale=await provider.query(request);assert.equal(stale.status,'stale-cache');assertCharging(stale);chargingMutation(stale);const staleAgain=await provider.query(request);assertCharging(staleAgain);assert.equal(staleAgain.status,'stale-cache');assert.equal(calls,3);assert.equal(staleAgain.fetchedAt,new Date(now).toISOString());
});
test('A45 public charging records cannot mutate the shared national connector-state index',async()=>{
 const states={ccs:'available'};const index=new Map([['FRABC00101',{time:now,observedAt:new Date(now).toISOString(),operation:'en_service',occupation:'libre',connectorStates:states}]]);let calls=0;
 const provider=createChargingProvider({now:()=>now,dynamicProvider:{query:async()=>({status:'ready',index,fetchedAt:new Date(now).toISOString()})},fetchImpl:async()=>{calls++;return Response.json({results:[chargingRow],total_count:1});}});
 const a=await provider.query(request);a.stations[0].points[0].connectorStates.ccs='occupied';const b=await provider.query(request);assert.equal(states.ccs,'available');assert.equal(b.stations[0].points[0].connectorStates.ccs,'available');assert.equal(calls,1);
});
test('A45 cached no-data charging responses detach their empty arrays and search coordinates',async()=>{
 let calls=0,dynamicCalls=0;const provider=createChargingProvider({now:()=>now,dynamicProvider:{query:async()=>{dynamicCalls++;throw new Error('empty result needs no national feed');}},fetchImpl:async()=>{calls++;return Response.json({results:[],total_count:0});}});
 const first=await provider.query(request);assert.equal(first.status,'no-data');first.coordinates[0]=9;first.stations.push({id:'invented-first'});
 const cached=await provider.query(request);assert.equal(cached.fromCache,true);assert.deepEqual(cached.coordinates,request.coordinates);assert.deepEqual(cached.stations,[]);cached.coordinates[0]=8;assert.deepEqual((await provider.query(request)).coordinates,request.coordinates);cached.stations.push({id:'invented-cached'});
 const again=await provider.query(request);assert.equal(again.status,'no-data');assert.deepEqual(again.coordinates,request.coordinates);assert.deepEqual(again.stations,[]);assert.equal(calls,1);assert.equal(dynamicCalls,0);assert.equal(again.fetchedAt,new Date(now).toISOString());
});
