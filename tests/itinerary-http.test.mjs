import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';

// HTTP boundary probes only: no account, geography, hotel, toll or paid requests.
async function listen(server){await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));return `http://127.0.0.1:${server.address().port}`;}
async function close(server){server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
const post=(base,path,value,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(value)});
function app(compare,options={}){return createApp({env:{},liveServices:{...createLiveTripServices({env:{}}),itineraryComparison:compare},...options});}

test('itinerary HTTP guards reject unsupported and foreign requests before invoking comparison',async()=>{
 let calls=0;const server=app(async()=>{calls++;return {status:'incomplete',recommendedPlanId:null};}),base=await listen(server);
 try{
  assert.equal((await fetch(base+'/api/itinerary-comparison')).status,405);
  assert.equal((await post(base,'/api/itinerary-comparison?override=1',{})).status,400);
  assert.equal((await post(base,'/api/itinerary-comparison',{}, {'content-type':'text/plain'})).status,415);
  assert.equal((await post(base,'/api/itinerary-comparison',{}, {origin:'https://foreign.example'})).status,403);
  assert.equal((await post(base,'/api/itinerary-comparison',{}, {'sec-fetch-site':'cross-site'})).status,403);
  assert.equal(calls,0);
  const response=await post(base,'/api/itinerary-comparison',{});
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.equal((await response.json()).recommendedPlanId,null);assert.equal(calls,1);
 }finally{await close(server);}
});

test('only itinerary comparison accepts a bounded combined body above the original 16 KiB limit',async()=>{
 let calls=0;const server=app(async value=>{calls++;return {length:value.padding.length};}),base=await listen(server);
 try{
  const payload={padding:'x'.repeat(20000)};
  assert.equal((await post(base,'/api/journey-trip',payload)).status,413);
  const response=await post(base,'/api/itinerary-comparison',payload);assert.equal(response.status,200);assert.equal((await response.json()).length,20000);
  assert.equal((await post(base,'/api/itinerary-comparison',{padding:'x'.repeat(65536)})).status,413);assert.equal(calls,1);
 }finally{await close(server);}
});

test('itinerary HTTP retains per-client API limits',async()=>{
 let calls=0;const server=app(async()=>{calls++;return {};},{apiLimit:1}),base=await listen(server);
 try{
  assert.equal((await post(base,'/api/itinerary-comparison',{})).status,200);
  assert.equal((await post(base,'/api/itinerary-comparison',{})).status,429);assert.equal(calls,1);
 }finally{await close(server);}
});

test('closing the itinerary request aborts the comparison signal',async()=>{
 let signal,finish,started;const ready=new Promise(resolve=>{started=resolve;});
 const server=app((_value,options)=>{signal=options.signal;started();return new Promise(resolve=>{finish=()=>resolve({status:'incomplete'});});});
 await listen(server);
 const request=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/itinerary-comparison',method:'POST',headers:{'content-type':'application/json'}});request.on('error',()=>{});request.end('{}');
 try{await ready;const aborted=new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));request.destroy();await aborted;assert.equal(signal.aborted,true);finish();}
 finally{request.destroy();await close(server);}
});
