/** TEST ONLY HTTPS contracts. These tests do not measure native or physical GPS. */
import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createAppLocationFixture} from './app-location-fixture.mjs';

test('ordinary app location fixture preserves the real HTTPS app boundary',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'miloroute-app-location-tls-'));
 const keyPath=join(directory,'key.pem'),certPath=join(directory,'cert.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',keyPath,'-out',certPath,'-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'pipe'});
 const key=readFileSync(keyPath),cert=readFileSync(certPath),externalCalls=[];
 const originalFetch=globalThis.fetch;
 // Captured by actual provider constructors. Any unexpected upstream request fails.
 globalThis.fetch=async(...args)=>{externalCalls.push(args);throw new Error('External providers forbidden in this test');};
 const {server,calls}=createAppLocationFixture({key,cert});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const host=`127.0.0.1:${server.address().port}`,origin=`https://${host}`;
 const request=(path,{method='GET',body,headers={}}={})=>new Promise((resolve,reject)=>{
  const encoded=body===undefined?undefined:JSON.stringify(body);
  const req=https.request(origin+path,{method,ca:cert,headers:{...(encoded?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(encoded)}:{}),...headers}},res=>{
   assert.equal(res.socket.authorized,true,'TLS is verified against only this temporary certificate');
   const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('error',reject);res.on('end',()=>{
    const text=Buffer.concat(chunks).toString('utf8');resolve({status:res.statusCode,headers:res.headers,text,json:()=>JSON.parse(text)});
   });
  });req.on('error',reject);req.end(encoded);
 });
 const body={origin:{label:'TEST ONLY — Paris departure address',coordinates:[2.3522,48.8566]},destination:{label:'TEST ONLY — Lyon arrival',coordinates:[4.8357,45.764]},waypoints:[{label:'TEST ONLY — ordered waypoint',coordinates:[3.5,47]}]};
 let route;
 try{
  await t.test('serves byte-identical ordinary HTML and modules with real security headers',async()=>{
   for(const [path,file]of [['/','../../../public/index.html'],['/app.js','../../../public/app.js'],['/mobile.mjs','../../../public/mobile.mjs']]){
    const response=await request(path);assert.equal(response.status,200);assert.equal(response.text,readFileSync(new URL(file,import.meta.url),'utf8'));
    assert.equal(response.headers['x-content-type-options'],'nosniff');assert.equal(response.headers['x-frame-options'],'DENY');
    assert.equal(response.headers['permissions-policy'],'camera=(), microphone=(), geolocation=(self)');
    assert.equal(response.headers['strict-transport-security'],'max-age=31536000');
    assert.match(response.headers['content-security-policy'],/script-src 'self'/);assert.match(response.headers['content-security-policy'],/connect-src 'self'/);
   }
   assert.deepEqual(calls.reverse,[]);assert.deepEqual(calls.roads,[]);assert.deepEqual(externalCalls,[]);
  });
  await t.test('reverse address is distinct while the registered route retains sensor coordinates and ordered stops',async()=>{
   const reverse=(await request('/api/reverse?lon=2.3522&lat=48.8566',{headers:{Origin:origin}})).json();
   assert.equal(reverse.status,'ready');assert.equal(reverse.candidates[0].label,'TEST ONLY — Paris departure address');
   assert.deepEqual(reverse.candidates[0].coordinates,[2.3532,48.8576]);assert.notDeepEqual(reverse.candidates[0].coordinates,body.origin.coordinates);
   assert.match(reverse.source.name,/TEST ONLY/);
   const destination=(await request('/api/geocode?q=Lyon',{headers:{Origin:origin}})).json();assert.equal(destination.candidates[0].label,body.destination.label);assert.deepEqual(destination.candidates[0].coordinates,body.destination.coordinates);
   const before=Date.now(),response=await request('/api/route',{method:'POST',body,headers:{Origin:origin}});route=response.json();assert.equal(response.status,200);assert.equal(route.status,'ready');
   assert.deepEqual(route.origin,body.origin);assert.deepEqual(route.destination,body.destination);assert.deepEqual(route.waypoints,body.waypoints);
   assert.deepEqual(route.routes[0].geometry.coordinates,[body.origin.coordinates,body.waypoints[0].coordinates,body.destination.coordinates]);
   assert.equal(route.routes[0].legs.reduce((sum,row)=>sum+row.distanceMeters,0),route.routes[0].distanceMeters);
   assert.equal(route.routes[0].legs.reduce((sum,row)=>sum+row.durationSeconds,0),route.routes[0].durationSeconds);
   assert.equal(route.dataMode,'provider-reference');assert.match(route.source.name,/TEST ONLY/);assert.ok(Date.parse(route.fetchedAt)>=before&&Date.parse(route.fetchedAt)<=Date.now());
   assert.match(route.quoteToken,/^[A-Za-z0-9_-]{32}$/);assert.deepEqual(calls.roads[0].input,body);
   const repeated=(await request('/api/route',{method:'POST',body,headers:{Origin:origin}})).json();assert.equal(repeated.routes[0].id,route.routes[0].id);assert.notEqual(repeated.quoteToken,route.quoteToken);
   const snapped=(await request('/api/route',{method:'POST',body:{...body,origin:{...body.origin,coordinates:reverse.candidates[0].coordinates}},headers:{Origin:origin}})).json();assert.equal(snapped.status,'unavailable');assert.equal(snapped.quoteToken,undefined);
   const outside=(await request('/api/reverse?lon=0&lat=0')).json();assert.equal(outside.status,'no-results');assert.deepEqual(outside.candidates,[]);
  });
  await t.test('actual origin and input guards reject requests before fixture providers',async()=>{
   const count=calls.roads.length,geocodes=calls.geocode.length;
   for(const headers of [{Origin:'https://foreign.example'},{Origin:origin,'Sec-Fetch-Site':'cross-site'}]){
    const response=await request('/api/route',{method:'POST',body,headers});assert.equal(response.status,403);assert.equal(response.json().error.code,'ORIGIN_NOT_ALLOWED');
   }
   assert.equal((await request('/api/geocode?q=Lyon',{headers:{Origin:'https://foreign.example'}})).status,403);
   const invalid=await request('/api/route',{method:'POST',body:{...body,nativeLocation:true},headers:{Origin:origin}});assert.equal(invalid.status,400);
   assert.equal(calls.roads.length,count);assert.equal(calls.geocode.length,geocodes);
   assert.equal((await request('/__qa/state',{headers:{Origin:'https://foreign.example'}})).status,403);
   assert.equal((await request('/__qa/state',{method:'POST',body:{}})).status,403);
  });
  await t.test('paid services remain disabled and supplier queries return no data without upstream calls',async()=>{
   const providers=(await request('/api/providers')).json();assert.equal(providers.productionReady,false);assert.equal(providers.hotels.configured,false);assert.equal(providers.hotels.hotelBooking,'disabled');assert.equal(providers.tolls.enabled,false);assert.equal(providers.tolls.credentialConfigured,false);assert.equal(providers.evTariffs.enabled,false);assert.equal(providers.evTariffs.credentialConfigured,false);assert.equal(providers.budget.enabled,false);
   for(const state of Object.values(providers.budget.providers))assert.equal(state.enabled,false);
   assert.equal((await request('/api/ev/vehicles')).json().status,'disabled');assert.equal((await request('/api/readiness')).status,503);
   const estimate=await request('/api/trip-estimates',{method:'POST',body:{quoteToken:route.quoteToken,profile:{kind:'petrol',consumptionPer100:6,priceMilliEurosPerUnit:1800}},headers:{Origin:origin}});assert.equal(estimate.status,200);assert.equal(estimate.json().routes[0].tollSource.status,'disabled');assert.equal(estimate.json().routes[0].tollSource.tollCents,null);
   const fuel=(await request('/api/fuel?city=paris&fuel=E10')).json(),charging=(await request('/api/charging?lon=2.3522&lat=48.8566')).json();
   assert.equal(fuel.status,'unavailable');assert.deepEqual(fuel.stations,[]);assert.equal(charging.status,'unavailable');assert.deepEqual(charging.stations,[]);assert.equal(calls.fuel.length,1);assert.equal(calls.charging.length,1);assert.deepEqual(externalCalls,[]);
  });
  await t.test('server-only proof endpoints expose genuine inputs and untouched same-origin host',async()=>{
   const health=(await request('/__qa/health')).json(),state=(await request('/__qa/state')).json();assert.equal(health.testOnly,true);assert.equal(health.paidProvidersEnabled,false);assert.equal(state.runId,health.runId);
   assert.deepEqual(state.calls.roads[0].input,body);assert.deepEqual(state.calls.reverse[0].coordinates,body.origin.coordinates);
   assert.ok(state.calls.http.some(row=>row.path==='/api/route'&&row.host===host&&row.origin===origin));assert.deepEqual(externalCalls,[]);
  });
 }finally{
  globalThis.fetch=originalFetch;server.closeAllConnections();await new Promise(resolve=>server.close(resolve));rmSync(directory,{recursive:true,force:true});
 }
});
