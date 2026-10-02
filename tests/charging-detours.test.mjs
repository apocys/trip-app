import test from 'node:test';
import assert from 'node:assert/strict';
import {createChargingDetourService} from '../server/charging-detours.mjs';
import {ROUTE_SOURCE,TOMTOM_ROUTE_SOURCE} from '../server/geography.mjs';
import {CHARGING_DIRECTORY_SOURCE,chargingStationPoint} from '../public/charging-search.mjs';

// TEST ONLY immutable source fixtures. No network, paid tariffs, GPS or reservations.
const START=Date.parse('2026-10-01T12:00:00Z'),stamp=value=>new Date(value).toISOString();
const origin={label:'TEST ONLY origin address',coordinates:[2.29424,48.858264]},destination={label:'TEST ONLY destination address',coordinates:[2.321554,48.867063]};
const original={origin,destination,waypoints:[{label:'TEST ONLY existing stop',coordinates:[2.295057,48.87379]}]};
const station=(id='station-a:2.3000:48.8700',coordinates=[2.30,48.87])=>({id,name:'TEST ONLY station',address:'10 TEST ONLY avenue',city:'TEST ONLY Paris',coordinates,sourceUrl:CHARGING_DIRECTORY_SOURCE,fetchedAt:stamp(START),points:[{id:'TESTCCS',connectors:['ccs','type2'],powerKw:150}]});
const stations=[station(),station('station-b:2.3100:48.8650',[2.31,48.865])];
const road=(request=original,{id='route-baseline',distance=5000,duration=700}={})=>{
  const count=(request.waypoints??[]).length+1;
  return {id,distanceMeters:distance,durationSeconds:duration,geometry:{type:'LineString',coordinates:[request.origin,...(request.waypoints??[]),request.destination].map(point=>point.coordinates)},legs:Array.from({length:count},(_,index)=>({distanceMeters:Math.floor(distance/count)+(index<distance%count?1:0),durationSeconds:Math.floor(duration/count)+(index<duration%count?1:0)}))};
};
const preview=(request=original,clock=START,routes=[road(request)])=>({status:'ready',...structuredClone(request),routes,source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:stamp(clock)});
function setup(request=original){
  let clock=START;
  const entry={request:structuredClone(request),result:preview(request),routes:[road(request)],expiresAt:START+900000};
  const directory={status:'ready',stations:structuredClone(stations),fetchedAt:stamp(START),expiresAt:START+600000};
  const input={quoteToken:'q'.repeat(32),routeId:'route-baseline',stationToken:'s'.repeat(32),stationIds:[stations[0].id],insertionAfterStop:0,maxExtraMinutes:30,connector:'ccs',minPowerKw:150};
  const api=createChargingDetourService({now:()=>clock,getRouteEntry:raw=>raw.quoteToken===input.quoteToken?entry:null,getChargingEntry:raw=>raw.stationToken===input.stationToken?directory:null});
  return {api,input,entry,directory,setClock:value=>{clock=value;}};
}

test('source-selected charging road preserves original order and returns signed scoped metrics without private identity',async()=>{
  const {api,input}=setup();let called;
  const result=await api.chargingDetours({...input,insertionAfterStop:1},{route:async request=>{called=request;return preview(request,START,[road(request,{id:'route-long',distance:6500,duration:1000}),road(request,{id:'route-fast',distance:6000,duration:801})]);}});
  assert.deepEqual(called,{...original,waypoints:[...original.waypoints,chargingStationPoint(stations[0])]});
  const row=result.results[0];assert.equal(row.stationId,stations[0].id);assert.equal(row.extraDistanceMeters,1000);assert.equal(row.extraDrivingSeconds,101);assert.equal(row.drivingBeforeStopSeconds,534);assert.equal(row.drivingAfterStopSeconds,267);assert.equal(row.withinTimeLimit,true);assert.deepEqual(row.source,{name:ROUTE_SOURCE.name,url:ROUTE_SOURCE.url});assert.equal(row.fetchedAt,stamp(START));assert.equal(row.totalTripCostCents,null);
  assert.equal(result.status,'ready');assert.equal(result.comparison.scope,'selected-charging-driving-only');assert.equal(result.comparison.leastAddedDrivingStationId,stations[0].id);assert.equal(result.quoteExpiresAt,stamp(START+600000));
  for(const flag of ['availability','stationAccess','vehicleCompatibility','reachability','chargingDuration','tariffs'])assert.equal(result[flag],'unverified');
  for(const privateKey of ['coordinates','geometry','quoteToken','stationToken','candidateId','routeRequest','tariffId','pricePerKwh'])assert.ok(!JSON.stringify(result).includes(`"${privateKey}"`));
});

test('exact selectors, dense IDs and supported filters reject malformed requests before routing',async()=>{
  const {api,input}=setup();let calls=0;const options={route:async()=>{calls++;return {};}};
  const sparse=Array(1),annotated=[stations[0].id];annotated.extra='untrusted';
  for(const patch of [{quoteToken:'bad'},{stationToken:'bad'},{stationToken:'x'.repeat(32)},{routeId:'bad id'},{stationIds:[]},{stationIds:sparse},{stationIds:annotated},{stationIds:[stations[0].id,stations[0].id]},{stationIds:['x'.repeat(161)]},{stationIds:['bad\u202eID']},{stationIds:[...stations.map(row=>row.id),'c','d']},{stationIds:['unseen']},{insertionAfterStop:2},{insertionAfterStop:-1},{maxExtraMinutes:181},{maxExtraMinutes:0.1},{connector:'tesla'},{minPowerKw:151},{coordinates:[2,48]},{totalTripCostCents:0}])await assert.rejects(()=>api.chargingDetours({...input,...patch},options),error=>error.code==='INVALID_PROVIDER_REQUEST');
  const missing={...input};delete missing.connector;await assert.rejects(()=>api.chargingDetours(missing,options));assert.equal(calls,0);
  const long=setup(),longId='S'.repeat(160);long.directory.stations[0].id=longId;assert.equal((await long.api.chargingDetours({...long.input,stationIds:[longId]},{route:async request=>preview(request)})).results[0].stationId,longId);
});

test('source provenance, addresses, reported points and point-level matching gate route probes',async()=>{
  let calls=0;
  const patches=[{sourceUrl:'https://foreign.example/'},{sourceUrl:`${CHARGING_DIRECTORY_SOURCE}?key=secret`},{sourceUrl:'https://u:p@www.data.gouv.fr/datasets/aaaaaaaaaaaaaaaaaaaaaaaa/'},{address:''},{address:'2.30,48.87'},{address:'TEST ONLY\u202eaddress'},{coordinates:[181,48]},{points:[]},{points:[{id:'TESTCCS',connectors:['type2'],powerKw:350}]},{points:[{id:'TESTCCS',connectors:['ccs'],powerKw:50}]},{points:[{id:'TESTCCS',connectors:['ccs'],powerKw:null}]},{fetchedAt:stamp(START+1)},{fetchedAt:stamp(START-600000)}];
  for(const patch of patches){const {api,input,directory}=setup();Object.assign(directory.stations[0],patch);await assert.rejects(()=>api.chargingDetours(input,{route:async()=>{calls++;return {};}}));}
  const known=setup();known.directory.stations[0].sourceUrl='https://www.data.gouv.fr/datasets/aaaaaaaaaaaaaaaaaaaaaaaa/';assert.equal((await known.api.chargingDetours(known.input,{route:async request=>preview(request)})).status,'ready');assert.equal(calls,0);
});

test('unready, future, expired and duplicated directory evidence never probes roads',async()=>{
  let calls=0;
  for(const patch of [{status:'stale-cache'},{status:'unavailable'},{fetchedAt:stamp(START+1)},{fetchedAt:stamp(START-600000)},{expiresAt:START},{expiresAt:null},{stations:[stations[0],stations[0]]},{stations:[stations[0],{...stations[1],coordinates:stations[0].coordinates}]}]){const {api,input,directory}=setup();Object.assign(directory,patch);await assert.rejects(()=>api.chargingDetours({...input,stationIds:patch.stations?.length===2&&patch.stations[1].id!==stations[0].id?stations.map(row=>row.id):input.stationIds},{route:async()=>{calls++;return {};}}));}
  assert.equal(calls,0);
});

test('existing original point duplicates and original eight-stop cap prevent probes',async()=>{
  const duplicate=setup();duplicate.directory.stations[0].coordinates=origin.coordinates;let calls=0;await assert.rejects(()=>duplicate.api.chargingDetours(duplicate.input,{route:async()=>{calls++;return {};}}));
  const stops=Array.from({length:7},(_,index)=>({label:`TEST ONLY original stop ${index}`,coordinates:[2.296+index*.002,48.86]}));
  const seven=setup({...original,waypoints:stops});let called;const result=await seven.api.chargingDetours({...seven.input,insertionAfterStop:4},{route:async request=>{called=request;return preview(request);}});assert.equal(result.status,'ready');assert.deepEqual(called.waypoints,[...stops.slice(0,4),chargingStationPoint(stations[0]),...stops.slice(4)]);
  const full=setup({...original,waypoints:[...stops,{label:'TEST ONLY eighth stop',coordinates:[2.32,48.86]}]});await assert.rejects(()=>full.api.chargingDetours(full.input,{route:async()=>{calls++;return {};}}));assert.equal(calls,0);
});

test('road source and complete leg checks reuse the existing routing kernel without retries',async()=>{
  const transforms=[()=>{throw new Error('TEST ONLY unavailable');},request=>({...preview(request),source:TOMTOM_ROUTE_SOURCE}),request=>({...preview(request),providerMode:'configured'}),request=>({...preview(request),waypoints:[...request.waypoints].reverse()}),request=>({...preview(request),routes:[{...road(request),legs:[]}]}),request=>({...preview(request),routes:[{...road(request),geometry:{type:'LineString',coordinates:[[0,0],[1,1]]}}]})];
  for(const transform of transforms){const {api,input}=setup();let calls=0;const result=await api.chargingDetours(input,{route:async request=>{calls++;return transform(request);}});assert.equal(calls,1);assert.equal(result.status,'unknown');assert.equal(result.results[0].reason,'routing-unavailable');assert.equal(result.comparison.leastAddedDrivingStationId,null);}
  const current=setup();current.entry.result.dataMode='sample';let calls=0;await assert.rejects(()=>current.api.chargingDetours(current.input,{route:async()=>{calls++;return {};}}));assert.equal(calls,0);
});

test('signed negative driving differences are preserved and over-limit rows have no recommendation',async()=>{
  const {api,input}=setup();const faster=await api.chargingDetours({...input,maxExtraMinutes:0},{route:async request=>preview(request,START,[road(request,{distance:4000,duration:600})])});assert.equal(faster.results[0].extraDistanceMeters,-1000);assert.equal(faster.results[0].extraDrivingSeconds,-100);assert.equal(faster.comparison.leastAddedDrivingStationId,stations[0].id);
  const slower=await api.chargingDetours({...input,maxExtraMinutes:0},{route:async request=>preview(request,START,[road(request,{distance:6000,duration:701})])});assert.equal(slower.status,'ready');assert.equal(slower.results[0].withinTimeLimit,false);assert.equal(slower.comparison.leastAddedDrivingStationId,null);
});

test('sequential selected roads preserve input order, pacing and deterministic source-ID ties',async()=>{
  const {api,input}=setup();let active=0,maxActive=0;const starts=[];
  const result=await api.chargingDetours({...input,stationIds:[stations[1].id,stations[0].id]},{route:async request=>{starts.push(Date.now());active++;maxActive=Math.max(active,maxActive);await Promise.resolve();active--;return preview(request,START,[road(request,{distance:6000,duration:800})]);}});
  assert.equal(maxActive,1);assert.ok(starts[1]-starts[0]>=990);assert.deepEqual(result.results.map(row=>row.stationId),[stations[1].id,stations[0].id]);assert.equal(result.comparison.leastAddedDrivingStationId,stations[0].id);
});

test('partial routing evidence and cancellation withhold recommendation and remaining probes',async()=>{
  const current=setup();let calls=0;const partial=await current.api.chargingDetours({...current.input,stationIds:stations.map(row=>row.id)},{route:async request=>++calls===1?preview(request):{status:'unavailable'}});assert.equal(partial.status,'partial');assert.deepEqual(partial.results.map(row=>row.status),['ready','unknown']);assert.equal(partial.comparison.leastAddedDrivingStationId,null);
  const cancelled=setup(),controller=new AbortController();calls=0;const result=await cancelled.api.chargingDetours({...cancelled.input,stationIds:stations.map(row=>row.id)},{signal:controller.signal,route:async request=>{calls++;controller.abort();return preview(request);}});assert.equal(calls,1);assert.ok(result.results.every(row=>row.reason==='cancelled'));assert.equal(result.comparison.leastAddedDrivingStationId,null);
});

test('directory expiry during routing and final audit revoke all earlier evidence',async()=>{
  const current=setup();let calls=0;const expired=await current.api.chargingDetours({...current.input,stationIds:stations.map(row=>row.id)},{route:async request=>{calls++;if(calls===2)current.setClock(START+600000);return preview(request);}});assert.equal(calls,2);assert.ok(expired.results.every(row=>row.reason==='expired'));assert.equal(expired.status,'unknown');assert.equal(expired.comparison.leastAddedDrivingStationId,null);assert.equal(expired.quoteExpiresAt,stamp(START+600000));
});

test('changed source point, filters or provenance cannot reuse an in-flight selected station',async()=>{
  for(const change of [directory=>{directory.stations[0].coordinates=[2.32,48.86];},directory=>{directory.stations[0].points[0].powerKw=50;},directory=>{directory.stations[0].sourceUrl='https://www.data.gouv.fr/datasets/aaaaaaaaaaaaaaaaaaaaaaaa/';},directory=>{directory.fetchedAt=stamp(START+1);},directory=>{directory.expiresAt=START+1;}]){
    const {api,input,directory}=setup();const result=await api.chargingDetours(input,{route:async request=>{change(directory);return preview(request);}});assert.equal(result.status,'unknown');assert.equal(result.results[0].reason,'expired');assert.equal(result.comparison.leastAddedDrivingStationId,null);
  }
});

test('effective expiry caps original directory, station, road and cached comparison evidence',async()=>{
  const current=setup();current.directory.expiresAt=START+500000;current.directory.stations[0].fetchedAt=stamp(START-400000);const result=await current.api.chargingDetours(current.input,{route:async request=>preview(request,START-899000)});assert.equal(result.quoteExpiresAt,stamp(START+1000));
  current.setClock(START+1000);const expired=await current.api.chargingDetours(current.input,{route:async request=>preview(request,START-899000)});assert.equal(expired.status,'unknown');assert.equal(expired.comparison.leastAddedDrivingStationId,null);
  const directoryOnly=setup();directoryOnly.directory.expiresAt=START+10000;assert.equal((await directoryOnly.api.chargingDetours(directoryOnly.input,{route:async request=>preview(request)})).quoteExpiresAt,stamp(START+10000));
});
