import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createProviderBudget,initializeProviderBudget} from '../server/provider-budget.mjs';
import {createPlanningOperations} from '../server/planning-operations.mjs';
import {PlanningLimitError} from '../server/request-lifetime.mjs';
const START=Date.parse('2026-10-06T08:00:00Z');
const inputs=Array.from({length:18},(_,i)=>({coordinates:[2.3+i*.02,48.85],radiusMeters:1000}));
const node=(request,id=1)=>({type:'node',id,lon:request.coordinates[0],lat:request.coordinates[1],tags:{amenity:'restaurant',name:'TEST ONLY '+id}});
const count=(total,nodes=total,ways=0,relations=0)=>({type:'count',id:0,tags:{nodes:String(nodes),ways:String(ways),relations:String(relations),total:String(total)}});
function payloadFor(init,{rows=1,total=rows}={}){const query=new URLSearchParams(init.body).get('data'),areas=[...query.matchAll(/around:(\d+),([^,]+),([^)]+)\)/g)].map(([,radius,lat,lon])=>({coordinates:[Number(lon),Number(lat)],radiusMeters:Number(radius)}));return {osm3s:{timestamp_osm_base:'2026-10-06T07:00:00Z'},elements:areas.flatMap((input,index)=>[...Array.from({length:rows},(_,i)=>node(input,index*100+i+1)),...(query.includes('out count')?[count(total)]:[])])};}
function deferred(){let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};}
function fixture(options={}){let clock=START,calls=0;const lanes={},captured=[];const provider=createRestaurantProvider({env:{},lanes,now:()=>clock,fetchImpl:async(url,init)=>{calls++;captured.push(init);return options.fetchImpl?options.fetchImpl(url,init):Response.json(payloadFor(init));},...Object.fromEntries(Object.entries(options).filter(([key])=>key!=='fetchImpl'))});return {provider,lanes,captured,get calls(){return calls;},setClock(value){clock=value;},advance(ms){clock+=ms;}};}

test('eighteen cold areas form one bounded named-set/count request with per-input original data',async()=>{
 const f=fixture(),reply=await f.provider.queryMany(inputs);assert.equal(f.calls,1);assert.equal(reply.supplierAttempts,1);assert.equal(reply.cacheHits,0);assert.equal(reply.joined,false);assert.equal(reply.results.length,18);assert.ok(reply.results.every(row=>row.status==='ready'&&!row.fromCache&&row.candidates.length===1));assert.deepEqual(reply.results.map(row=>row.candidates[0].coordinates),inputs.map(row=>row.coordinates));assert.equal(f.lanes.requests,1);assert.equal(f.lanes.bytes,131072);assert.equal(f.lanes.cache.size,18);
 const query=new URLSearchParams(f.captured[0].body).get('data');assert.match(query,/^\[out:json\]\[timeout:5\];/);for(let i=0;i<18;i++)assert.ok(query.includes(`.q${i} out body center 80;.q${i} out count;`));assert.equal(f.captured[0].redirect,'error');assert.equal(f.captured[0].method,'POST');assert.ok(reply.results.every(row=>row.osmBaseAt==='2026-10-06T07:00:00Z'&&row.fetchedAt===new Date(START).toISOString()));
});

test('exact duplicate keys deduplicate cold work, preserve caller order and detach duplicated cache records',async()=>{
 const f=fixture(),request=[inputs[1],inputs[0],inputs[1]],reply=await f.provider.queryMany(request);assert.equal(f.calls,1);assert.equal(f.lanes.cache.size,2);assert.equal([...new URLSearchParams(f.captured[0].body).get('data').matchAll(/out count/g)].length,2);assert.deepEqual(reply.results.map(row=>row.candidates[0].coordinates),request.map(row=>row.coordinates));reply.results[0].candidates[0].name='mutated';assert.notEqual(reply.results[2].candidates[0].name,'mutated');
 f.advance(500);const warm=await f.provider.queryMany(request);assert.equal(warm.supplierAttempts,0);assert.equal(warm.cacheHits,3);assert.equal(f.calls,1);assert.ok(warm.results.every(row=>row.fromCache&&row.candidates[0].name!=='mutated'&&row.fetchedAt===new Date(START).toISOString()));assert.equal((await f.provider.query(inputs[0])).fromCache,true);
});

test('mixed warm and cold areas query only cold keys without renewing warm observations',async()=>{
 const f=fixture();await f.provider.query(inputs[0]);f.advance(2000);const reply=await f.provider.queryMany([inputs[0],inputs[1],inputs[0]]);assert.equal(f.calls,2);assert.equal(reply.supplierAttempts,1);assert.equal(reply.cacheHits,2);assert.equal(reply.results[0].fetchedAt,new Date(START).toISOString());assert.equal(reply.results[1].fetchedAt,new Date(START+2000).toISOString());assert.equal([...new URLSearchParams(f.captured[1].body).get('data').matchAll(/out count/g)].length,1);
});

test('batch hints are pure, exact, bounded and preserve original source expiry',async()=>{
 const f=fixture();assert.deepEqual(f.provider.queryManyWorkHint([inputs[0],inputs[0]]),{kind:'cold',expiresAt:null,nextAdmissionDelayMs:0});assert.equal(f.calls,0);assert.equal(f.lanes.cache.size,0);assert.equal(f.lanes.pending.size,0);assert.equal(f.lanes.day,'');await f.provider.queryMany([inputs[0]]);const original=[...f.lanes.cache.values()][0];f.advance(500);assert.deepEqual(f.provider.queryManyWorkHint([inputs[0],inputs[0]]),{kind:'cache',expiresAt:new Date(START+900000).toISOString(),nextAdmissionDelayMs:0});assert.deepEqual(f.provider.queryManyWorkHint([inputs[0],inputs[1]]),{kind:'busy',expiresAt:new Date(START+900000).toISOString(),nextAdmissionDelayMs:1500});f.setClock(START+900000);assert.equal(f.provider.queryManyWorkHint([inputs[0]]).kind,'cold');assert.equal(f.lanes.cache.size,1);assert.equal([...f.lanes.cache.values()][0],original);assert.equal(f.calls,1);
});

test('batch validation rejects sparse, extra, overflow and malformed inputs before all effects',async()=>{
 const f=fixture(),extra=[inputs[0]];extra.extra=true;const symbolic=[inputs[0]];symbolic[Symbol('extra')]=true;const sparseCoordinates={coordinates:[,48.85],radiusMeters:1000};for(const input of [null,[],Array(1),extra,symbolic,[...inputs,inputs[0]],[sparseCoordinates],[{...inputs[0],extra:true}],[{...inputs[0],radiusMeters:3000}]]){await assert.rejects(f.provider.queryMany(input),{code:'INVALID_RESTAURANT_QUERY'});assert.throws(()=>f.provider.queryManyWorkHint(input),{code:'INVALID_RESTAURANT_QUERY'});}assert.equal(f.calls,0);assert.equal(f.lanes.requests,0);assert.equal(f.lanes.cache.size,0);
});

test('framed per-area dense counts expose truncation and prevent one dense area hiding another',async()=>{
 const f=fixture({fetchImpl:async(_url,init)=>Response.json(payloadFor(init,{rows:80,total:100}))}),reply=await f.provider.queryMany(inputs.slice(0,2));assert.equal(reply.results.length,2);assert.ok(reply.results.every(row=>row.truncated&&row.candidates.length===12));assert.deepEqual(reply.results.map(row=>row.candidates[0].coordinates),inputs.slice(0,2).map(row=>row.coordinates));
 const exact=fixture({fetchImpl:async(_url,init)=>Response.json(payloadFor(init,{rows:12,total:12}))});assert.equal((await exact.provider.queryMany([inputs[0]])).results[0].truncated,false);
 const filtered=fixture({fetchImpl:async(_url,init)=>{const payload=payloadFor(init,{rows:80,total:80});for(const row of payload.elements)if(row.type==='node')row.tags={};return Response.json(payload);}});const sparse=(await filtered.provider.queryMany([inputs[0]])).results[0];assert.equal(sparse.status,'no-data');assert.equal(sparse.truncated,false,'exact total80 alone is not truncation when no more than twelve parsed candidates remain');
});

test('Overpass optional zero-area counts and mixed node/way/relation groups retain real identities',async()=>{
 const f=fixture({fetchImpl:async(_url,init)=>{const payload=payloadFor(init),first=payload.elements[0],point={lon:first.lon,lat:first.lat};payload.elements=[first,{type:'way',id:2,center:point,tags:{amenity:'cafe',name:'TEST ONLY way'}},{type:'relation',id:3,center:point,tags:{amenity:'restaurant',name:'TEST ONLY relation'}},{...count(3,1,1,1),tags:{...count(3,1,1,1).tags,areas:'0'}}];return Response.json(payload);}});
 const result=(await f.provider.queryMany([inputs[0]])).results[0];assert.equal(result.status,'ready');assert.deepEqual(result.candidates.map(row=>row.osm.type),['node','relation','way']);assert.ok(result.candidates.every(row=>row.entranceVerified===false));
 const invalid=fixture({fetchImpl:async(_url,init)=>{const payload=payloadFor(init);payload.elements.at(-1).tags.areas='1';return Response.json(payload);}});assert.equal((await invalid.provider.queryMany([inputs[0]])).results[0].status,'unavailable');assert.equal(invalid.lanes.cache.size,0);
});

test('duplicate OSM identities within a frame reject publication while overlap across frames remains valid',async()=>{
 const duplicate=fixture({fetchImpl:async(_url,init)=>{const payload=payloadFor(init,{rows:2});payload.elements[1]=structuredClone(payload.elements[0]);return Response.json(payload);}}),invalid=await duplicate.provider.queryMany([inputs[0]]);assert.equal(invalid.results[0].status,'unavailable');assert.equal(invalid.results[0].fetchedAt,null);assert.equal(invalid.supplierAttempts,1);assert.equal(duplicate.lanes.cache.size,0);assert.equal(duplicate.lanes.requests,1);
 const overlap=fixture({fetchImpl:async(_url,init)=>{const payload=payloadFor(init);payload.elements[2]=structuredClone(payload.elements[0]);return Response.json(payload);}}),valid=await overlap.provider.queryMany([inputs[0],{coordinates:[2.305,48.85],radiusMeters:1000}]);assert.ok(valid.results.every(row=>row.status==='ready'&&!row.truncated&&row.candidates[0].id==='osm-node-1'));assert.equal(overlap.lanes.cache.size,2);assert.equal(overlap.calls,1);
});

test('malformed group counts, missing delimiters, partial/trailing frames and remarks publish no cold caches',async t=>{
 const corruptions=[p=>{p.elements.pop();},p=>{p.elements.at(-1).tags.total='2';},p=>{p.elements.at(-1).tags.nodes='-1';},p=>{p.elements.at(-1).tags.extra='1';},p=>{p.elements.at(-1).tags.ways='1';},p=>{p.elements.push(node(inputs[0],99));},p=>{p.elements.push(count(0));},p=>{p.remark='timeout';},p=>{p.elements[1]=count(0);},p=>{p.elements[1].tags.total=1;},p=>{p.elements[1].id=1;},p=>{p.elements[1].extra=true;},p=>{p.elements[0].type='unknown';}];
 for(let index=0;index<corruptions.length;index++)await t.test('invalid framing '+index,async()=>{const f=fixture({fetchImpl:async(_url,init)=>{const p=payloadFor(init);corruptions[index](p);return Response.json(p);}}),reply=await f.provider.queryMany(inputs.slice(0,2));assert.ok(reply.results.every(row=>row.status==='unavailable'&&row.fetchedAt===null));assert.equal(reply.supplierAttempts,1);assert.equal(f.lanes.cache.size,0);assert.equal(f.lanes.requests,1);});
});

test('byte ceiling and local attempt exhaustion retain spent attempts and avoid partial cache publication',async()=>{
 const f=fixture({dailyRequestLimit:1,fetchImpl:async()=>new Response(JSON.stringify({elements:[],padding:'x'.repeat(131072)}))}),reply=await f.provider.queryMany([inputs[0]]);assert.equal(reply.results[0].status,'unavailable');assert.equal(f.lanes.cache.size,0);assert.equal(f.calls,1);f.advance(2000);assert.equal((await f.provider.queryMany([inputs[1]])).results[0].status,'budget-exhausted');assert.equal(f.calls,1);assert.equal(f.lanes.requests,1);assert.equal(f.lanes.bytes,131072);
});

test('same canonical cold batch coalesces across input order and independently cancelled subscribers', {timeout:3000},async t=>{
 const started=deferred(),held=deferred(),controller=new AbortController();let response;const f=fixture({fetchImpl:async(_url,init)=>{response=payloadFor(init);started.resolve();return held.promise;}});t.after(()=>{controller.abort();held.resolve(Response.json(response??{elements:[]}));});const first=f.provider.queryMany(inputs.slice(0,2),{signal:controller.signal});void first.catch(()=>{});await started.promise;const second=f.provider.queryMany([inputs[1],inputs[0]]);assert.equal(f.provider.queryManyWorkHint([inputs[1],inputs[0]]).kind,'join');controller.abort();await assert.rejects(first,{name:'AbortError'});held.resolve(Response.json(response));const reply=await second;assert.equal(reply.joined,true);assert.equal(reply.supplierAttempts,1);assert.equal(f.calls,1);assert.deepEqual(reply.results.map(row=>row.candidates[0].coordinates),[inputs[1],inputs[0]].map(row=>row.coordinates));
});

test('cancelled stubborn batch remains busy until physical drain and never publishes its late response', {timeout:3000},async t=>{
 const started=deferred(),held=deferred(),controller=new AbortController();let response;const f=fixture({fetchImpl:async(_url,init)=>{response=payloadFor(init);started.resolve();return held.promise;}});t.after(()=>{controller.abort();held.resolve(Response.json(response??{elements:[]}));});const work=f.provider.queryMany(inputs.slice(0,2),{signal:controller.signal});void work.catch(()=>{});await started.promise;const pending=[...f.lanes.pending.values()][0];controller.abort(new PlanningLimitError('PLANNING_DEADLINE'));await assert.rejects(work,{code:'PLANNING_DEADLINE'});assert.equal(f.provider.queryManyWorkHint(inputs.slice(0,2)).kind,'busy');const other=await f.provider.queryMany([inputs[2]]);assert.equal(other.supplierAttempts,0);assert.equal(other.results[0].status,'busy');assert.equal(f.calls,1);held.resolve(Response.json(response));await pending.drain;assert.equal(f.lanes.cache.size,0);assert.equal(f.lanes.active,false);
});

test('warm snapshots expire while waiting for cold batch and cannot be returned as fresh', {timeout:3000},async t=>{
 const started=deferred(),held=deferred();let phase=0,response;const f=fixture({fetchImpl:async(_url,init)=>{response=payloadFor(init);if(phase++===0)return Response.json(response);started.resolve();return held.promise;}});await f.provider.query(inputs[0]);f.advance(2000);t.after(()=>held.resolve(Response.json(response??{elements:[]})));const work=f.provider.queryMany(inputs.slice(0,2));await started.promise;f.setClock(START+900000);held.resolve(Response.json(response));const reply=await work;assert.equal(reply.results[0].status,'expired');assert.equal(reply.cacheHits,0);assert.equal(reply.results[1].status,'ready');assert.equal(reply.results[1].fetchedAt,new Date(START+900000).toISOString());
});

test('one actual family permit and durable production reservation cover eighteen areas; warm reuse spends zero',async t=>{
 const directory=await mkdtemp(path.join(tmpdir(),'miloroute-restaurant-batch-'));t.after(()=>rm(directory,{recursive:true,force:true}));const filename=path.join(directory,'budget.json');assert.equal(await initializeProviderBudget(filename,{fairness:true,now:()=>START}),true);const env={NODE_ENV:'production',TRIP_RESTAURANT_ENDPOINT:'https://test-only-restaurant.example/interpreter',TRIP_RESTAURANTS_ENABLED:'true',TRIP_RESTAURANT_SOURCE_APPROVED:'true',TRIP_PROVIDER_BUDGET_FILE:filename,TRIP_RESTAURANTS_DAILY_LIMIT:'2',TRIP_RESTAURANTS_MONTHLY_LIMIT:'2'},budget=createProviderBudget({env,now:()=>START}),f=fixture({env,budget});
 const ops=createPlanningOperations({now:()=>START,limits:{restaurants:1}});t.after(()=>ops.dispose());const root={quoteToken:'a'.repeat(32),routeId:'test-only-batch-road'},point={label:'TEST ONLY A',coordinates:inputs[0].coordinates},issued=ops.begin({root,binding:{}},'TEST ONLY batch caller',{request:{origin:point,destination:{label:'TEST ONLY B',coordinates:inputs[17].coordinates}},expiresAt:START+900000}),handle=ops.acquire(issued.token,'TEST ONLY batch caller'),options={allowance:handle,principal:'TEST ONLY batch caller'};
 const cold=await f.provider.queryMany(inputs,options);assert.equal(cold.supplierAttempts,1);assert.equal(handle.snapshotAllowance().restaurants.spent,1);assert.equal(JSON.parse(await readFile(filename,'utf8')).providers.restaurants.dailyUsed,1);for(let i=0;i<5;i++)assert.equal(f.provider.queryManyWorkHint(inputs).kind,'cache');const warm=await f.provider.queryMany(inputs,options);assert.equal(warm.cacheHits,18);assert.equal(warm.supplierAttempts,0);assert.equal(f.calls,1);f.advance(2000);await assert.rejects(f.provider.queryMany([{coordinates:[4,48],radiusMeters:1000}],options),{code:'PLANNING_ALLOWANCE'});assert.equal(f.calls,1);assert.equal(handle.snapshotAllowance().restaurants.spent,1);assert.equal(JSON.parse(await readFile(filename,'utf8')).providers.restaurants.dailyUsed,1);
});

test('disabled batch emits per-input disabled rows without supplier or admission activity',async()=>{
 const f=fixture({env:{TRIP_RESTAURANTS_ENABLED:'false'}});assert.equal(f.provider.queryManyWorkHint(inputs).kind,'disabled');const result=await f.provider.queryMany(inputs);assert.equal(result.supplierAttempts,0);assert.equal(result.cacheHits,0);assert.equal(result.joined,false);assert.ok(result.results.every(row=>row.status==='disabled'));assert.equal(f.calls,0);assert.equal(f.lanes.cache.size,0);
});
