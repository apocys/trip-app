import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareEnergySources} from '../public/energy-source-preparation.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {CHARGING_SOURCE} from '../server/charging.mjs';
import {retainFuelEnergyResults} from '../public/fuel-energy.mjs';
import {chargingCorridorCurrent} from '../public/charging-search.mjs';

const START=Date.parse('2026-10-01T12:00:00Z'),iso=value=>new Date(value).toISOString();
const coordinates=[[2,47],[2.15,47.1],[2.3,47]];
function setup(kind='petrol',fuelGrade='E10') {
 let clock=START,calls=0,sourceCalls=0,quoteCalls=0;
 const api=createLiveTripServices({env:{},now:()=>clock,evPrices:{query:async()=>{quoteCalls++;return {status:'disabled'};},capabilities:()=>({cacheApproved:false})}});
 const roadRequest={origin:{label:'TEST ONLY origin',coordinates:coordinates[0]},destination:{label:'TEST ONLY end',coordinates:coordinates[2]},waypoints:[]};
 const result=api.register({status:'ready',...structuredClone(roadRequest),routes:[{id:'test-road',distanceMeters:35000,durationSeconds:2400,geometry:{type:'LineString',coordinates},legs:[{distanceMeters:35000,durationSeconds:2400}]}],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(START)},roadRequest);
 const input={snapshot:{historical:false,...structuredClone(roadRequest),stops:[],selectedRouteId:'test-road',result},kind,fuelGrade,chargingFilters:{connector:'ccs',minPowerKw:150}};
 const fuelFeed=async search=>{sourceCalls++;return {status:'ready',searchMode:'coordinates',coordinates:search.coordinates,radiusKm:10,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:fuelGrade,fetchedAt:iso(START),totalReportedMatches:2,truncated:false,stations:[{id:`fuel-${sourceCalls}`,address:'10 TEST ONLY road',city:'Test city',fuel:fuelGrade,sourceUrl:FUEL_SOURCE,observedAt:iso(START),fetchedAt:iso(START),stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:search.coordinates[0],lat:search.coordinates[1]}},{id:`old-${sourceCalls}`,address:'11 TEST ONLY road',city:'Test city',fuel:fuelGrade,sourceUrl:FUEL_SOURCE,observedAt:iso(START-86400001),fetchedAt:iso(START),stockStatus:'reported-shortage',priceMilliEurosPerLitre:1600,coordinates:{lon:search.coordinates[0],lat:search.coordinates[1]}}]};};
 const chargingFeed=async search=>{sourceCalls++;return {status:'ready',coordinates:search.coordinates,radiusKm:10,sourceUrl:CHARGING_SOURCE,fetchedAt:iso(START),staticDataOnly:true,totalReportedRowsInBoundingBox:1,returnedReportedRows:1,truncated:false,stations:[{id:`charge-${sourceCalls}`,name:'TEST ONLY charge',address:'10 TEST ONLY road',city:'Test city',coordinates:search.coordinates,sourceUrl:CHARGING_SOURCE,directorySourceUrl:CHARGING_SOURCE,fetchedAt:iso(START),points:[{id:`FRTEST${sourceCalls}`,connectors:['ccs'],powerKw:150,availability:'unknown'}]}]};};
 const request=async(path,body,{signal}={})=>{calls++;return path==='/api/fuel-corridor'?api.fuelCorridor(body,{queryFuel:fuelFeed,signal}):api.chargingCorridor(body,{queryCharging:chargingFeed,signal});};
 return {input,request,api,fuelFeed,chargingFeed,now:()=>clock,setClock:value=>{clock=value;},calls:()=>calls,sourceCalls:()=>sourceCalls,quoteCalls:()=>quoteCalls};
}

test('one registered fuel corridor preserves the full sampled pool without assumed eligibility',async()=>{
 const x=setup(),before=structuredClone(x.input);let payload;
 const result=await prepareEnergySources(x.input,{request:async(...args)=>{payload=await x.request(...args);return payload;},now:x.now});
 assert.equal(x.calls(),1);assert.equal(x.sourceCalls(),3);assert.equal(result.status,'ready');assert.equal(result.reason,null);assert.equal(result.candidateCount,3);assert.equal(result.expiry,START+600000);
 assert.equal(result.results.stations.length,6);assert.deepEqual(result.results,payload);assert.equal(result.results.coverageComplete,false);assert.equal(result.results.routeReachability,'unknown');assert.equal(result.results.stationAccess,'unverified');
 assert.equal(retainFuelEnergyResults([],result.results,{now:START})[0].sources.length,3);
 assert.ok(result.results.stations.every(row=>!Object.hasOwn(row,'compatible')&&!Object.hasOwn(row,'eligible')&&!Object.hasOwn(row,'extraCostCents')));
 assert.deepEqual(x.input,before);result.results.stations[0].address='changed';assert.notEqual(payload.stations[0].address,'changed');
});
test('diesel grade is passed unchanged and incompatible or unsupported declarations never request',async()=>{
 const x=setup('diesel','Gazole');assert.equal((await prepareEnergySources(x.input,{request:x.request,now:x.now})).candidateCount,3);
 for(const patch of [{kind:'diesel',fuelGrade:'E10'},{kind:'petrol',fuelGrade:'Gazole'},{fuelGrade:'GPLc'},{fuelGrade:undefined},{kind:'hybrid'}]){const y=setup();Object.assign(y.input,patch);await assert.rejects(()=>prepareEnergySources(y.input,{request:y.request,now:y.now}),/energy-source-input/);assert.equal(y.calls(),0);}
});
test('invalid and expired road inputs reject before source work including exact boundary',async()=>{
 for(const mutate of [input=>{input.snapshot.historical=true;},input=>{input.snapshot.result.quoteToken='bad';},input=>{input.snapshot.selectedRouteId='other';},input=>{input.snapshot.result.dataMode='sample';},input=>{input.snapshot.result.fetchedAt=iso(START+1);}]){const x=setup();mutate(x.input);await assert.rejects(()=>prepareEnergySources(x.input,{request:x.request,now:x.now}),/energy-source-context/);assert.equal(x.calls(),0);}
 const x=setup();x.setClock(START+900000);await assert.rejects(()=>prepareEnergySources(x.input,{request:x.request,now:x.now}),/energy-source-context/);assert.equal(x.calls(),0);
});
test('shape-valid but unregistered road rejects in private service before supplier calls',async()=>{
 const x=setup();x.input.snapshot.result.quoteToken='X'.repeat(32);await assert.rejects(()=>prepareEnergySources(x.input,{request:x.request,now:x.now}));assert.equal(x.calls(),1);assert.equal(x.sourceCalls(),0);
});
test('fuel response must retain exact route, grade, coverage and canonical registry eligible rows',async()=>{
 const x=setup(),payload=await x.request('/api/fuel-corridor',{quoteToken:x.input.snapshot.result.quoteToken,routeId:'test-road',fuel:'E10'});
 for(const mutate of [data=>{data.routeId='other';},data=>{data.fuel='SP95';},data=>{data.coverageComplete=true;},data=>{data.sortScope='price';},data=>{data.fuelToken='bad';},data=>{data.eligibleStationIds.push('missing-source');},data=>{data.eligibleStationIds.push(data.eligibleStationIds[0]);},data=>{data.stations[0].priceMilliEurosPerLitre=0;},data=>{data.stations.push(data.stations[0]);},data=>{data.sampledAreas[0].radiusKm=100;}]){const forged=structuredClone(payload);mutate(forged);await assert.rejects(()=>prepareEnergySources(x.input,{request:async()=>forged,now:x.now}),/energy-source-response/);}
});
test('partial and unavailable evidence remains explicit and cannot authorize candidates',async()=>{
 const x=setup(),payload=await x.request('/api/fuel-corridor',{quoteToken:x.input.snapshot.result.quoteToken,routeId:'test-road',fuel:'E10'});
 for(const status of ['partial','stale-cache','no-data','unavailable']){const data={...structuredClone(payload),status,reason:'TEST ONLY missing coverage',truncated:null};delete data.fuelToken;delete data.fuelExpiresAt;delete data.eligibleStationIds;const value=await prepareEnergySources(x.input,{request:async()=>data,now:x.now});assert.equal(value.status,status);assert.equal(value.reason,data.reason);assert.equal(value.expiry,null);assert.equal(value.candidateCount,0);assert.deepEqual(value.results,data);}
 for(const status of ['disabled','budget-exhausted']){const data={status,reason:'TEST ONLY provider unavailable'};const value=await prepareEnergySources(x.input,{request:async()=>data,now:x.now});assert.equal(value.status,status);assert.equal(value.candidateCount,0);assert.equal(value.expiry,null);assert.deepEqual(value.results,data);}
});
test('cancellation or changed/offline context before and after await rejects all work',async()=>{
 for(const late of [false,true]){for(const change of ['abort','current','mutation']){const x=setup(),controller=new AbortController();let current=true;
 const invalidate=()=>{if(change==='abort')controller.abort();if(change==='current')current=false;if(change==='mutation')x.input.snapshot.destination.label='edited';};
 if(!late&&change!=='mutation')invalidate();
 const request=async(...args)=>{const value=await x.request(...args);invalidate();return value;};
 await assert.rejects(()=>prepareEnergySources(x.input,{request,signal:controller.signal,isCurrent:()=>current,now:x.now}),/energy-source-(cancelled|context)/);if(!late&&change!=='mutation')assert.equal(x.calls(),0);
 }}
});
test('original road and discovery deadlines are audited after await, not just request start',async()=>{
 for(const deadline of [600000,900000]){const x=setup();await assert.rejects(()=>prepareEnergySources(x.input,{request:async(...args)=>{const data=await x.request(...args);x.setClock(START+deadline);return data;},now:x.now}),/energy-source-(context|response)/);assert.equal(x.calls(),1);}
 const x=setup();x.input.snapshot.result.fetchedAt=iso(START-850000);const result=await prepareEnergySources(x.input,{request:x.request,now:x.now});assert.equal(result.expiry,START+50000);
});
test('request body is detached, contains only road identity and grade, and passes abort signal',async()=>{
 const x=setup(),controller=new AbortController(),payload=await x.request('/api/fuel-corridor',{quoteToken:x.input.snapshot.result.quoteToken,routeId:'test-road',fuel:'E10'}),before=structuredClone(x.input);
 await prepareEnergySources(x.input,{signal:controller.signal,now:x.now,request:async(path,body,options)=>{assert.equal(path,'/api/fuel-corridor');assert.deepEqual(body,{quoteToken:before.snapshot.result.quoteToken,routeId:'test-road',fuel:'E10'});assert.equal(options.signal,controller.signal);body.routeId='mutated transport';return payload;}});assert.deepEqual(x.input,before);
});
test('every retained fuel row survives the upstream 20-station cap without ranking or truncation here',async()=>{
 const x=setup();let area=0;
 const request=async(path,body)=>{assert.equal(path,'/api/fuel-corridor');return x.api.fuelCorridor(body,{queryFuel:async search=>{area++;const feed=await x.fuelFeed(search),seed=feed.stations[0];return {...feed,totalReportedMatches:20,stations:Array.from({length:20},(_,index)=>({...structuredClone(seed),id:`station-${area}-${index}`,priceMilliEurosPerLitre:1800-index}))};}});};
 const result=await prepareEnergySources(x.input,{request,now:x.now});assert.equal(area,3);assert.equal(result.candidateCount,20);assert.equal(result.results.stations.length,20);assert.equal(result.results.truncated,true);assert.deepEqual(result.results.stations.map(row=>row.id),result.results.eligibleStationIds);assert.notEqual(result.results.stations[0].priceMilliEurosPerLitre,Math.min(...result.results.stations.map(row=>row.priceMilliEurosPerLitre)));
});
test('honest reported rows without any usable private price ticket remain visible with zero authority',async()=>{
 const x=setup();const result=await prepareEnergySources(x.input,{now:x.now,request:async(path,body)=>x.api.fuelCorridor(body,{queryFuel:async search=>{const data=await x.fuelFeed(search);return {...data,totalReportedMatches:1,stations:[data.stations[1]]};}})});
 assert.equal(result.status,'no-eligible-sources');assert.equal(result.reason,'no-current-price-ticket');assert.equal(result.expiry,null);assert.equal(result.candidateCount,0);assert.equal(result.results.status,'ready');assert.equal(result.results.stations.length,3);assert.equal(result.results.fuelToken,undefined);
});
test('the full discovery pool and actual reported price constrain lifetime conservatively',async()=>{
 const x=setup(),payload=await x.request('/api/fuel-corridor',{quoteToken:x.input.snapshot.result.quoteToken,routeId:'test-road',fuel:'E10'});
 const oldRaw=structuredClone(payload);oldRaw.stations.find(row=>row.stockStatus==='reported-shortage').fetchedAt=iso(START-600000);await assert.rejects(()=>prepareEnergySources(x.input,{request:async()=>oldRaw,now:x.now}),/energy-source-response/);
 payload.stations[0].observedAt=iso(START-86400000+1000);const result=await prepareEnergySources(x.input,{request:async()=>payload,now:x.now});assert.equal(result.expiry,START+1000);
 let ticks=0;await assert.rejects(()=>prepareEnergySources(x.input,{request:async()=>payload,now:()=>++ticks===3?START+1000:START}),/energy-source-response/);
});
test('transport failures are not retried and cancellation after a rejected transport remains explicit',async()=>{
 const x=setup();let calls=0;const failure=new Error('TEST ONLY transport failure');await assert.rejects(()=>prepareEnergySources(x.input,{now:x.now,request:async()=>{calls++;throw failure;}}),error=>error===failure);assert.equal(calls,1);
 const controller=new AbortController();await assert.rejects(()=>prepareEnergySources(x.input,{now:x.now,signal:controller.signal,request:async()=>{controller.abort();throw failure;}}),/energy-source-cancelled/);
});
test('registered EV directory discovery preserves all points, filter count and unknown costs without tariff calls',async()=>{
 const x=setup('ev'),payload=await x.request('/api/charging-corridor',{quoteToken:x.input.snapshot.result.quoteToken,routeId:'test-road'});
 assert.ok(chargingCorridorCurrent(payload,{now:START}));assert.equal(x.quoteCalls(),0);
 let requests=0;const request=async(path,body)=>{requests++;assert.equal(path,'/api/charging-corridor');assert.deepEqual(body,{quoteToken:x.input.snapshot.result.quoteToken,routeId:'test-road'});return payload;};
 const result=await prepareEnergySources(x.input,{request,now:x.now});assert.equal(requests,1);assert.equal(result.status,'ready');assert.equal(result.candidateCount,3);assert.equal(result.expiry,START+600000);assert.deepEqual(result.results,payload);assert.equal(result.results.stations[0].points[0].availability,'unknown');
 x.input.chargingFilters={connector:'type2',minPowerKw:150};const none=await prepareEnergySources(x.input,{request,now:x.now});assert.equal(none.candidateCount,0);assert.equal(none.status,'ready');assert.deepEqual(none.results,payload);
 for(const mutate of [data=>{data.routeId='wrong';},data=>{data.stationToken='bad';},data=>{data.stations[0].fetchedAt=iso(START-600000);},data=>{data.stations[0].sourceUrl='https://foreign.example/';},data=>{data.stations[0].points[0].powerKw=-1;},data=>{data.stations[0].points.push(data.stations[0].points[0]);},data=>{data.stations[1].points[0].id=data.stations[0].points[0].id;},data=>{data.stations[0].distanceFromRouteMeters=5000;}]){const forged=structuredClone(payload);mutate(forged);await assert.rejects(()=>prepareEnergySources(x.input,{request:async()=>forged,now:x.now}),/energy-source-response/);}
 for(const filters of [null,{connector:'invented',minPowerKw:150},{connector:'ccs',minPowerKw:999},{connector:'ccs',minPowerKw:150,socStart:20}]){x.input.chargingFilters=filters;await assert.rejects(()=>prepareEnergySources(x.input,{request:async()=>{throw Error('should not call');},now:x.now}),/energy-source-input/);}
 assert.equal(x.quoteCalls(),0);
});
