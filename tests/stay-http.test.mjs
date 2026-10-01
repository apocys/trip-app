import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// TEST ONLY road responses, no public routing, hotel or paid provider requests.
const START=Date.parse('2026-10-01T12:00:00Z');
const origin={label:'TEST ONLY origin street',coordinates:[2.29424,48.858264]};
const destination={label:'TEST ONLY destination street',coordinates:[2.3078,48.867]};
const candidate={id:'stay-test',point:{label:'TEST ONLY hotel address',coordinates:[2.3,48.87]}};
const original={origin,destination};
function preview(request,withStay=false){
 const coordinates=[request.origin.coordinates,...(request.waypoints??[]).map(point=>point.coordinates),request.destination.coordinates];
 const legs=coordinates.slice(1).map((_,index)=>({distanceMeters:withStay?(index===0?75000:35000):100000,durationSeconds:withStay?(index===0?3900:4200):7200}));
 return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date(START).toISOString(),...request,waypoints:request.waypoints??[],routes:[{id:withStay?'stay-road-test':'baseline-road-test',distanceMeters:legs.reduce((a,b)=>a+b.distanceMeters,0),durationSeconds:legs.reduce((a,b)=>a+b.durationSeconds,0),geometry:{type:'LineString',coordinates},legs}]};
}
const input=token=>({quoteToken:token,routeId:'baseline-road-test',candidates:[structuredClone(candidate)],insertionAfterStop:0,maxExtraMinutes:30});
async function listen(server){await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));return `http://127.0.0.1:${server.address().port}`;}
async function close(server){server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
const post=(base,path,data,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});

test('stay comparison HTTP uses one explicit insertion, preserves the base source and private tickets, and rejects unsupported requests before routing',async()=>{
 let roadCalls=0;
 const liveServices=createLiveTripServices({env:{},now:()=>START});
 const server=createApp({env:{},now:()=>START,liveServices,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async request=>{roadCalls++;return preview(request,roadCalls>1);}}});
 const base=await listen(server);
 try{
  const baseline=await(await post(base,'/api/route',original)).json(),request=input(baseline.quoteToken);assert.equal(roadCalls,1);
  assert.equal((await fetch(base+'/api/stay-detours')).status,405);
  assert.equal((await post(base,'/api/stay-detours',request,{'content-type':'text/plain'})).status,415);
  assert.equal((await post(base,'/api/stay-detours?unsupported=1',request)).status,400);
  assert.equal((await post(base,'/api/stay-detours',request,{origin:'https://foreign.example'})).status,403);
  assert.equal((await post(base,'/api/stay-detours',{...request,routeId:'unseen'})).status,400);assert.equal(roadCalls,1);
  const response=await post(base,'/api/stay-detours',request);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const result=await response.json();assert.equal(result.status,'ready');assert.equal(result.comparison.scope,'selected-stays-driving-only');assert.equal(result.comparison.leastAddedDrivingCandidateId,candidate.id);
  assert.equal(result.results[0].extraDrivingSeconds,900);assert.equal(result.results[0].extraDistanceMeters,10000);assert.equal(result.results[0].drivingBeforeStaySeconds,3900);assert.equal(result.results[0].drivingAfterStaySeconds,4200);assert.equal(result.totalTripCostCents,null);assert.equal(roadCalls,2);
  const encoded=JSON.stringify(result);for(const forbidden of ['quoteToken','geometry','coordinates',baseline.quoteToken])assert.ok(!encoded.includes(forbidden),forbidden);
  // A comparison cannot replace the original registered road used by other services.
  const anchors=liveServices.stops({quoteToken:baseline.quoteToken,routeId:'baseline-road-test',maxDailyDrivingHours:6,departureDate:'2026-10-08'});assert.equal(anchors.status,'ready');assert.equal(anchors.anchors.length,1);assert.equal(anchors.anchors[0].estimatedDrivingSeconds,7200);
 }finally{await close(server);}
});

test('HTTP disconnect stops subsequent stay comparisons after the current explicit route attempt',async()=>{
 let calls=0,finish,startedResolve;
 const started=new Promise(resolve=>{startedResolve=resolve;});
 const liveServices=createLiveTripServices({env:{},now:()=>START});
 const baseline=liveServices.register(preview(original),original);
 const server=createApp({env:{},now:()=>START,liveServices,geographyProvider:{geocode:async()=>({status:'disabled'}),route:request=>{calls++;startedResolve();return new Promise(resolve=>{finish=()=>resolve(preview(request,true));});}}});
 await listen(server);
 const request=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/stay-detours',method:'POST',headers:{'content-type':'application/json'}});request.on('error',()=>{});
 const payload={...input(baseline.quoteToken),candidates:[candidate,{id:'other-stay',point:{label:'TEST ONLY other hotel address',coordinates:[2.301,48.871]}}]};request.end(JSON.stringify(payload));
 try{await started;request.destroy();await new Promise(resolve=>setTimeout(resolve,20));finish();await new Promise(resolve=>setTimeout(resolve,20));assert.equal(calls,1);}finally{request.destroy();await close(server);}
});

test('stay endpoint retains body and API rate limits without provider calls',async()=>{
 let calls=0;const server=createApp({env:{},apiLimit:1,now:()=>START,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>{calls++;return {};}}}),base=await listen(server);
 try{
  assert.equal((await post(base,'/api/stay-detours',{padding:'x'.repeat(16384)})).status,413);
  assert.equal((await post(base,'/api/stay-detours',{})).status,429);assert.equal(calls,0);
 }finally{await close(server);}
});
