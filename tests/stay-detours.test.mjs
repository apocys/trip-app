import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createStayDetourService} from '../server/stay-detours.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {ROUTE_SOURCE,TOMTOM_ROUTE_SOURCE} from '../server/geography.mjs';

// All routes and addresses below are TEST ONLY deterministic source fixtures; no live providers.
const START=Date.parse('2026-10-01T12:00:00Z');
const origin={label:'TEST ONLY Tour Eiffel',coordinates:[2.29424,48.858264]},destination={label:'TEST ONLY Place Concorde',coordinates:[2.321554,48.867063]};
const original={origin,destination,waypoints:[{label:'TEST ONLY Arc de Triomphe',coordinates:[2.295057,48.87379]}]};
const candidates=[{id:'stay-a',point:{label:'TEST ONLY first stay address',coordinates:[2.30,48.87]}},{id:'stay-b',point:{label:'TEST ONLY second stay address',coordinates:[2.31,48.865]}}];
const road=(request=original,{id='route-baseline',distance=5000,duration=700}={})=>{
  const count=(request.waypoints??[]).length+1;
  return {id,distanceMeters:distance,durationSeconds:duration,geometry:{type:'LineString',coordinates:[request.origin,...(request.waypoints??[]),request.destination].map(point=>point.coordinates)},legs:Array.from({length:count},(_,index)=>({distanceMeters:Math.floor(distance/count)+(index<distance%count?1:0),durationSeconds:Math.floor(duration/count)+(index<duration%count?1:0)}))};
};
const preview=(request=original,clock=START,routes=[road(request)])=>({status:'ready',...structuredClone(request),routes,source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()});
function setup(request=original) {
  let clock=START;const api=createLiveTripServices({env:{},now:()=>clock}),source=preview(request),registered=api.register(source,request);
  return {api,source,input:{quoteToken:registered.quoteToken,routeId:source.routes[0].id,candidates:[structuredClone(candidates[0])],insertionAfterStop:0,maxExtraMinutes:30},setClock:value=>{clock=value;}};
}

test('stay roads preserve immutable points, choose fastest valid alternative and expose compact scoped metrics',async()=>{
  const {api,input,source}=setup();source.origin.coordinates[0]=0;source.routes[0].durationSeconds=1;let called;
  const result=await api.stayDetours({...input,insertionAfterStop:1},{route:async request=>{called=request;return preview(request,START,[road(request,{id:'route-long',distance:6500,duration:1000}),road(request,{id:'route-fast',distance:6000,duration:801})]);}});
  assert.deepEqual(called,{...original,waypoints:[...original.waypoints,candidates[0].point]});
  assert.deepEqual(result.results[0],{candidateId:'stay-a',status:'ready',extraDistanceMeters:1000,extraDrivingSeconds:101,distanceMeters:6000,durationSeconds:801,drivingBeforeStaySeconds:534,drivingAfterStaySeconds:267,withinTimeLimit:true,source:{name:ROUTE_SOURCE.name,url:ROUTE_SOURCE.url},fetchedAt:new Date(START).toISOString(),totalTripCostCents:null});
  assert.equal(result.status,'ready');assert.equal(result.comparison.leastAddedDrivingCandidateId,'stay-a');assert.equal(result.comparison.scope,'selected-stays-driving-only');assert.equal(result.quoteExpiresAt,new Date(START+900000).toISOString());assert.equal(result.totalTripCostCents,null);
  const encoded=JSON.stringify(result);for(const privateKey of ['coordinates','geometry','quoteToken','routeRequest','party'])assert.ok(!encoded.includes(`"${privateKey}"`));assert.match(result.disclosure,/caller-confirmed/);
});

test('strict malformed requests and duplicate or existing points never probe routing',async()=>{
  const {api,input}=setup();let calls=0;const options={route:async()=>{calls++;return {};}};
  const missing={...input};delete missing.maxExtraMinutes;
  const patches=[{quoteToken:'missing'},{quoteToken:'x'.repeat(32)},{routeId:'unseen'},{candidates:[]},{candidates:Array(1)},{candidates:[candidates[0],candidates[0]]},{candidates:[candidates[0],{...candidates[1],point:candidates[0].point}]},{candidates:[{id:'stay',point:origin}]},{candidates:[{id:'stay',point:{label:'2.30,48.87',coordinates:[2.30,48.87]}}]},{candidates:[{...candidates[0],price:10}]},{candidates:[{...candidates[0],point:{...candidates[0].point,hotelId:'pretend'}}]},{candidates:[{...candidates[0],id:'bad id'}]},{candidates:[{...candidates[0],point:{label:'Hotel\u0000',coordinates:[2,48]}}]},{candidates:[{...candidates[0],point:{label:'Hotel',coordinates:[181,48]}}]},{insertionAfterStop:2},{insertionAfterStop:-1},{maxExtraMinutes:181},{maxExtraMinutes:0.1},{cost:1}];
  for(const patch of patches)await assert.rejects(()=>api.stayDetours({...input,...patch},options),error=>error.code==='INVALID_PROVIDER_REQUEST');
  await assert.rejects(()=>api.stayDetours(missing,options));assert.equal(calls,0);
});

test('unbound, stale, sample, wrong-source, malformed and duplicate selected baseline evidence blocks routing',async()=>{
  let calls=0;const options={route:async()=>{calls++;return {};}};
  for(const patch of [{dataMode:'sample'},{providerMode:'demo'},{source:{name:'TEST ONLY wrong source',url:'https://foreign.example'}},{source:{url:ROUTE_SOURCE.url}},{fetchedAt:new Date(START+1).toISOString()},{fetchedAt:new Date(START-900001).toISOString()},{waypoints:[]},{routes:[{...road(),legs:[]}]},{routes:[road(),road()]},{routes:[{...road(),geometry:{type:'LineString',coordinates:[[0,0],[1,1]]}}]}]){
    const current=setup(),registered=current.api.register({...preview(),...patch},original);await assert.rejects(()=>current.api.stayDetours({...current.input,quoteToken:registered.quoteToken},options));
  }
  const unbound=setup(),registered=unbound.api.register(preview());await assert.rejects(()=>unbound.api.stayDetours({...unbound.input,quoteToken:registered.quoteToken},options));
  const expired=setup();expired.setClock(START+900000);await assert.rejects(()=>expired.api.stayDetours(expired.input,options));
  const broken=createStayDetourService({now:()=>START,getRouteEntry:()=>({request:original,result:preview(),routes:[null],expiresAt:START+900000})});await assert.rejects(()=>broken.stayDetours(setup().input,options),error=>error.code==='INVALID_PROVIDER_REQUEST');assert.equal(calls,0);
});

test('candidate address labels reject invisible directional and extended control characters',async()=>{
  const {api,input}=setup();let calls=0;
  for(const control of ['\u0085','\u202e','\u2066'])await assert.rejects(()=>api.stayDetours({...input,candidates:[{...candidates[0],point:{...candidates[0].point,label:`TEST ONLY${control}address`}}]},{route:async()=>{calls++;return {};}}),error=>error.code==='INVALID_PROVIDER_REQUEST');
  assert.equal(calls,0);
});

test('seven existing ordered stops survive insertion, eight stops cannot add another',async()=>{
  const stops=Array.from({length:7},(_,index)=>({label:`TEST ONLY original stop ${index}`,coordinates:[2.296+index*.002,48.86]}));
  const current=setup({...original,waypoints:stops});let called;
  await current.api.stayDetours({...current.input,insertionAfterStop:4},{route:async request=>{called=request;return preview(request);}});
  assert.deepEqual(called.waypoints,[...stops.slice(0,4),candidates[0].point,...stops.slice(4)]);
  const full=setup({...original,waypoints:[...stops,{label:'TEST ONLY eighth stop',coordinates:[2.32,48.86]}]});let calls=0;await assert.rejects(()=>full.api.stayDetours(full.input,{route:async()=>{calls++;return {};}}));assert.equal(calls,0);
});

test('different providers, reordered points, missing legs and implausible geometry are unknown without retries',async()=>{
  const transforms=[()=>{throw new Error('TEST ONLY unavailable');},request=>({...preview(request),status:'busy'}),request=>({...preview(request),source:TOMTOM_ROUTE_SOURCE}),request=>({...preview(request),providerMode:'configured'}),request=>({...preview(request),dataMode:'sample'}),request=>({...preview(request),waypoints:[...request.waypoints].reverse()}),request=>({...preview(request),routes:[{...road(request),legs:[]}]}),request=>({...preview(request),routes:[{...road(request),geometry:{type:'LineString',coordinates:[[0,0],[1,1]]}}]}),request=>({...preview(request),routes:[{...road(request),durationSeconds:700.1}]}),request=>({...preview(request),fetchedAt:new Date(START+1).toISOString()})];
  for(const transform of transforms){const {api,input}=setup();let calls=0;const result=await api.stayDetours(input,{route:async request=>{calls++;return transform(request);}});assert.equal(calls,1);assert.equal(result.status,'unknown');assert.equal(result.results[0].reason,'routing-unavailable');assert.equal(result.results[0].extraDrivingSeconds,undefined);assert.equal(result.comparison.leastAddedDrivingCandidateId,null);}
});

test('negative detours remain signed and explicit time cap excludes slower alternatives',async()=>{
  const {api,input}=setup();const faster=await api.stayDetours({...input,maxExtraMinutes:0},{route:async request=>preview(request,START,[road(request,{distance:4000,duration:600})])});assert.equal(faster.results[0].extraDistanceMeters,-1000);assert.equal(faster.results[0].extraDrivingSeconds,-100);assert.equal(faster.comparison.leastAddedDrivingCandidateId,'stay-a');
  const slower=await api.stayDetours({...input,maxExtraMinutes:0},{route:async request=>preview(request,START,[road(request,{distance:6000,duration:701})])});assert.equal(slower.status,'ready');assert.equal(slower.results[0].withinTimeLimit,false);assert.equal(slower.comparison.leastAddedDrivingCandidateId,null);
});

test('effective comparison expiry includes cached reroute evidence and later assessment revokes its winner',async()=>{
  const {api,input,setClock}=setup();let calls=0;
  const options={route:async request=>{calls++;return preview(request,START-899000,[road(request,{distance:6000,duration:800})]);}};
  const result=await api.stayDetours(input,options);
  assert.equal(result.status,'ready');assert.equal(result.comparison.leastAddedDrivingCandidateId,'stay-a');
  assert.equal(result.quoteExpiresAt,new Date(START+1000).toISOString());
  for(const clock of [START+1000,START+1001]){
    setClock(clock);
    const expired=await api.stayDetours(input,options);
    assert.equal(expired.status,'unknown');assert.equal(expired.results[0].status,'unknown');
    assert.equal(expired.comparison.leastAddedDrivingCandidateId,null);
  }
  assert.equal(calls,3);
});

test('selected comparisons are sequential, paced and ties deterministic; partial evidence withholds winner',async()=>{
  const {api,input}=setup();let active=0,maxActive=0;const starts=[];
  const result=await api.stayDetours({...input,candidates:[candidates[1],candidates[0]]},{route:async request=>{starts.push(Date.now());active++;maxActive=Math.max(active,maxActive);await Promise.resolve();active--;return preview(request,START,[road(request,{distance:6000,duration:800})]);}});
  assert.equal(maxActive,1);assert.ok(starts[1]-starts[0]>=990);assert.equal(result.comparison.leastAddedDrivingCandidateId,'stay-a');
  let calls=0;const partial=await api.stayDetours({...input,candidates},{route:async request=>++calls===1?preview(request):{status:'unavailable'}});assert.equal(partial.status,'partial');assert.deepEqual(partial.results.map(row=>row.status),['ready','unknown']);assert.equal(partial.comparison.leastAddedDrivingCandidateId,null);
});

test('cancellation and late source expiry invalidate earlier rows and prevent further calls',async()=>{
  const cancelled=setup(),controller=new AbortController();let calls=0;
  const result=await cancelled.api.stayDetours({...cancelled.input,candidates},{signal:controller.signal,route:async request=>{calls++;controller.abort();return preview(request);}});assert.equal(calls,1);assert.equal(result.status,'unknown');assert.ok(result.results.every(row=>row.reason==='cancelled'));assert.equal(result.comparison.leastAddedDrivingCandidateId,null);
  const expiry=setup();calls=0;const expired=await expiry.api.stayDetours({...expiry.input,candidates},{route:async request=>{calls++;if(calls===2)expiry.setClock(START+900000);return preview(request);}});assert.equal(calls,2);assert.ok(expired.results.every(row=>row.reason==='expired'));assert.equal(expired.comparison.leastAddedDrivingCandidateId,null);
  const sourceExpiry=setup(),registered=sourceExpiry.api.register(preview(original,START-899000),original);calls=0;const stale=await sourceExpiry.api.stayDetours({...sourceExpiry.input,quoteToken:registered.quoteToken,candidates},{route:async request=>{calls++;if(calls===2)sourceExpiry.setClock(START+1001);return preview(request);}});assert.equal(calls,2);assert.ok(stale.results.every(row=>row.reason==='expired'));assert.equal(stale.quoteExpiresAt,new Date(START+1000).toISOString());
});

test('HTTP enforces JSON, methods, queries, origin, body size, no-store and never probes paid hotel services',async()=>{
  const current=setup();let routeCalls=0,hotelCalls=0;const server=createApp({env:{},now:()=>START,liveServices:current.api,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async request=>{routeCalls++;return preview(request);}}});
  // No configured hotel account is used; the stay API invokes the road connector only.
  current.api.hotels.query=async()=>{hotelCalls++;return {status:'disabled'};};
  await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${server.address().port}`,post=(url,input,headers={})=>fetch(`${base}${url}`,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(input)});
  try{assert.equal((await fetch(`${base}/api/stay-detours`)).status,405);assert.equal((await post('/api/stay-detours?x=1',current.input)).status,400);assert.equal((await post('/api/stay-detours',current.input,{'content-type':'text/plain'})).status,415);assert.equal((await post('/api/stay-detours',current.input,{origin:'https://foreign.example'})).status,403);assert.equal((await post('/api/stay-detours',{...current.input,geometry:{}})).status,400);assert.equal((await post('/api/stay-detours',{padding:'x'.repeat(17000)})).status,413);assert.equal(routeCalls,0);
    const response=await post('/api/stay-detours',current.input);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal((await response.json()).status,'ready');assert.equal(routeCalls,1);assert.equal(hotelCalls,0);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});

test('HTTP disconnect cancels remaining selected stay comparisons',async()=>{
  const current=setup();let resolveRoute,startedResolve,calls=0;const started=new Promise(resolve=>{startedResolve=resolve;});
  const server=createApp({env:{},now:()=>START,liveServices:current.api,geographyProvider:{geocode:async()=>({status:'disabled'}),route:request=>{calls++;startedResolve();return new Promise(resolve=>{resolveRoute=()=>resolve(preview(request));});}}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const request=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/stay-detours',method:'POST',headers:{'content-type':'application/json'}});request.on('error',()=>{});request.end(JSON.stringify({...current.input,candidates}));
  try{await started;request.destroy();await new Promise(resolve=>setTimeout(resolve,20));resolveRoute();await new Promise(resolve=>setTimeout(resolve,20));assert.equal(calls,1);}finally{request.destroy();server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
