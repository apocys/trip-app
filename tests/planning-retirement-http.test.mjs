import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
const START=Date.parse('2026-10-04T10:00:00Z');
const point=(label,coordinates)=>({label:'TEST ONLY '+label,coordinates});
const road={origin:point('start',[2.35,48.85]),destination:point('end',[4.83,45.76]),waypoints:[]};
async function fixture(t,{apiLimit=1000}={}){
 let calls=0;const live=createLiveTripServices({env:{},now:()=>START});
 const preview={status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date(START).toISOString(),...road,routes:[{id:'test-road',distanceMeters:100000,durationSeconds:3600,legs:[{distanceMeters:100000,durationSeconds:3600}],geometry:{type:'LineString',coordinates:[road.origin.coordinates,road.destination.coordinates]}}]};
 const root=live.register(preview,road),server=createApp({env:{TRIP_TRUST_PROXY:'true'},now:()=>START,apiLimit,httpDeadlineMs:500,planningDeadlineMs:1200,liveServices:live,geographyProvider:{geocode:async()=>{calls++;throw Error('unexpected');},route:async()=>{calls++;return preview;}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const base=`http://127.0.0.1:${server.address().port}`;
 const binding=time=>({settings:{departureDate:'2026-10-06',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'}},schedule:{departureTime:time,timeZone:'Europe/Paris'},energyDraft:{joint:false,stops:[]},mealsPolicy:null,guestNationality:'FR',childAges:[],nightDepartures:null,options:{generate:false,stays:false,energy:true,meals:false}});
 const post=(path,value,token,ip='203.0.113.10')=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json','x-miloroute-client-ip':ip,...(token?{'x-miloroute-planning-operation':token}:{})},body:JSON.stringify(value)});
 const begin=async time=>{const response=await post('/api/planning-operations',{root:{quoteToken:root.quoteToken,routeId:'test-road'},binding:binding(time)});assert.equal(response.status,200);return response.json();};
 return {post,begin,calls:()=>calls};
}
test('actual HTTP retirement frees capacity for four sequential searches without supplier dispatch',async t=>{
 const f=await fixture(t);
 for(const time of ['09:00','10:00','11:00','12:00']){const op=await f.begin(time),response=await f.post('/api/planning-operations/retire',{},op.token);assert.equal(response.status,204);assert.equal(await response.text(),'');assert.equal(response.headers.get('cache-control'),'no-store');}
 assert.equal(f.calls(),0);
});
test('retirement is idempotent, principal-bound and rejects malformed cleanup without reviving work',async t=>{
 const f=await fixture(t),op=await f.begin('10:00');
 for(const [token,ip]of [['unknown','203.0.113.10'],[op.token,'203.0.113.11']]){const r=await f.post('/api/planning-operations/retire',{},token,ip);assert.equal(r.status,410);assert.equal((await r.json()).error.code,'PLANNING_OPERATION');}
 const malformed=await f.post('/api/planning-operations/retire',{reset:true},op.token);assert.equal(malformed.status,400);
 for(let i=0;i<2;i++)assert.equal((await f.post('/api/planning-operations/retire',{},op.token)).status,204);
 const old=await f.post('/api/route',road,op.token);assert.equal(old.status,410);assert.equal((await old.json()).error.code,'PLANNING_OPERATION');assert.equal(f.calls(),0);
});
test('same-root HTTP resumption rotates cleanup authority without renewing expiry',async t=>{
 const f=await fixture(t),first=await f.begin('10:00');assert.equal((await f.post('/api/planning-operations/retire',{},first.token)).status,204);
 await new Promise(resolve=>setTimeout(resolve,35));const next=await f.begin('10:00');assert.notEqual(next.token,first.token);assert.equal(next.expiresAt,first.expiresAt);assert.ok(next.remainingMs<first.remainingMs);assert.equal((await f.post('/api/planning-operations/retire',{},next.token)).status,204);
});

test('authenticated retirement remains available after ordinary API rate exhaustion without resetting it',async t=>{
 const f=await fixture(t,{apiLimit:2}),op=await f.begin('10:00');
 const invalid=await f.post('/api/route',{});assert.equal(invalid.status,400);
 assert.equal((await f.post('/api/route',road)).status,429);
 const malformed=await f.post('/api/planning-operations/retire',{reset:true},op.token);assert.equal(malformed.status,400);
 for(let i=0;i<2;i++)assert.equal((await f.post('/api/planning-operations/retire',{},op.token)).status,204);
 for(let i=0;i<5;i++)assert.equal((await f.post('/api/planning-operations/retire',{reset:true},op.token)).status,429);
 assert.equal((await f.post('/api/planning-operations/retire',{},op.token)).status,429);
 const unknown=await f.post('/api/planning-operations/retire',{},'x'.repeat(32));assert.equal(unknown.status,429);assert.equal((await unknown.json()).error.code,'RATE_LIMITED');
 const foreign=await f.post('/api/planning-operations/retire',{},op.token,'203.0.113.12');assert.equal(foreign.status,410);
 assert.equal((await f.post('/api/route',road)).status,429);assert.equal(f.calls(),0);
});
