import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {createProviderBudget,initializeProviderBudget} from '../server/provider-budget.mjs';
import {createMotorwayAreasProvider} from '../server/motorway-areas.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createApp} from '../server/app.mjs';
import {createRequestLifetime} from '../server/request-lifetime.mjs';
const START=Date.parse('2026-10-13T10:00:00.000Z');
const production={NODE_ENV:'production',TRIP_MOTORWAY_AREAS_ENABLED:'true',TRIP_RESTAURANTS_ENABLED:'true',TRIP_RESTAURANT_SOURCE_APPROVED:'true',TRIP_RESTAURANT_ENDPOINT:'https://test-only-source.example/interpreter'};
const request={coordinates:[2,48],radiusMeters:15000},caller={principal:'TEST ONLY caller'};
const empty=()=>({elements:Array.from({length:2},()=>({type:'count',id:0,tags:{nodes:'0',ways:'0',relations:'0',total:'0'}}))});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
async function fixture(t,daily='2',initialClock=START){
 const directory=await mkdtemp(path.join(tmpdir(),'miloroute-motorway-budget-')),filename=path.join(directory,'budget.json');
 t.after(()=>rm(directory,{recursive:true,force:true}));assert.equal(await initializeProviderBudget(filename,{fairness:true,now:()=>initialClock}),true);
 const env={...production,TRIP_PROVIDER_BUDGET_FILE:filename,TRIP_RESTAURANTS_DAILY_LIMIT:daily,TRIP_RESTAURANTS_MONTHLY_LIMIT:daily};let clock=initialClock;
 const now=()=>clock,budget=()=>{const guard=createProviderBudget({env,now});t.after(()=>guard.close());return guard;};
 return {env,filename,now,budget,advance:ms=>{clock+=ms;},source:fetchImpl=>createMotorwayAreasProvider({env,now,budget:budget(),lanes:{},fetchImpl})};
}
test('production motorway requires explicit opt-in, approved configured source and admission guard',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return Response.json(empty());},budget={reserve:async()=>true};
 for(const [env,guard,reason]of [[{...production,TRIP_MOTORWAY_AREAS_ENABLED:'false'},budget,'not-enabled'],[{...production,TRIP_RESTAURANT_SOURCE_APPROVED:'false'},budget,'source-disabled'],[{...production,TRIP_RESTAURANT_ENDPOINT:''},budget,'source-disabled'],[{...production,TRIP_RESTAURANTS_ENABLED:'false'},budget,'source-disabled'],[production,null,'persistent-budget-unavailable']]){
  const source=createMotorwayAreasProvider({env,budget:guard,lanes:{},fetchImpl});assert.equal(source.capabilities().enabled,false);assert.equal(source.capabilities().disabledReason,reason);assert.equal((await source.query(request,caller)).status,'disabled');
 }
 assert.equal(calls,0);
});
test('production motorway persists every attempted call before dispatch and failures remain spent after restart',async t=>{
 const f=await fixture(t),atDispatch=[];const fail=async()=>{atDispatch.push(JSON.parse(await readFile(f.filename,'utf8')).providers.restaurants.dailyUsed);throw Error('TEST ONLY failed supplier');};
 assert.equal((await f.source(fail).query(request,caller)).status,'unavailable');assert.equal((await f.source(fail).query(request,caller)).status,'unavailable');assert.equal((await f.source(fail).query(request,caller)).status,'budget-exhausted');
 assert.deepEqual(atDispatch,[1,2]);assert.equal((await f.budget().status()).providers.restaurants.monthlyUsed,2);assert.doesNotMatch(await readFile(f.filename,'utf8'),/coordinates|source\.example|TEST ONLY/);
});
test('restaurant and motorway discovery consume the same durable allowance',async t=>{
 const f=await fixture(t);let calls=0;
 const restaurant=createRestaurantProvider({env:f.env,now:f.now,budget:f.budget(),lanes:{},fetchImpl:async()=>{calls++;return Response.json({elements:[]});}});
 assert.equal((await restaurant.query({...request,radiusMeters:1000},caller)).status,'no-data');
 const source=f.source(async()=>{calls++;return Response.json(empty());});assert.equal((await source.query(request,caller)).status,'no-data');
 assert.equal((await f.source(async()=>{calls++;return Response.json(empty());}).query(request,caller)).status,'budget-exhausted');assert.equal(calls,2);
});
test('missing, zero, corrupt and locked production budgets never dispatch motorway work',async t=>{
 const f=await fixture(t),fetchImpl=async()=>assert.fail('unusable ledger must stop fetch');
 for(const env of [{...f.env,TRIP_PROVIDER_BUDGET_FILE:''},{...f.env,TRIP_RESTAURANTS_DAILY_LIMIT:'0'}]){
  const budget=createProviderBudget({env,now:f.now});try{assert.equal((await createMotorwayAreasProvider({env,now:f.now,budget,lanes:{},fetchImpl}).query(request,caller)).status,'budget-exhausted');}finally{await budget.close();}
 }
 await writeFile(f.filename,'{invalid');assert.equal((await f.source(fetchImpl).query(request,caller)).status,'budget-exhausted');assert.equal(await readFile(f.filename,'utf8'),'{invalid');
 await mkdir(`${f.filename}.lock`,{mode:0o700});assert.equal((await f.source(fetchImpl).query(request,caller)).status,'budget-exhausted');
});
test('coalesced motorway queries and cache hits spend one admission with original timestamps',async t=>{
 const f=await fixture(t,'1'),held=deferred(),entered=deferred();let calls=0;
 const source=f.source(async()=>{calls++;entered.resolve();await held.promise;return Response.json(empty());});
 const first=source.query(request,caller),second=source.query(request,caller);await entered.promise;held.resolve();const values=await Promise.all([first,second]);assert.deepEqual(values[0],values[1]);
 f.advance(2000);const cached=await source.query(request,caller);assert.equal(cached.fromCache,true);assert.equal(cached.fetchedAt,values[0].fetchedAt);assert.equal(calls,1);assert.equal((await f.budget().status()).providers.restaurants.dailyUsed,1);
 f.advance(900000);assert.equal((await source.query(request,caller)).status,'budget-exhausted');assert.equal(calls,1);
});
test('aborted admission retains the physical lane until drain and cannot launch a late fetch',async()=>{
 const held=deferred(),entered=deferred(),controller=new AbortController();let calls=0,reservations=0;
 const source=createMotorwayAreasProvider({env:production,lanes:{},budget:{reserve:async()=>{reservations++;entered.resolve();return held.promise;}},fetchImpl:async()=>{calls++;return Response.json(empty());}});
 const pending=source.query(request,{...caller,signal:controller.signal});await entered.promise;controller.abort();await assert.rejects(pending,/abort/i);
 assert.equal((await source.query(request,caller)).status,'busy');held.resolve(true);await settle();assert.equal(calls,0);assert.equal(reservations,1);
});
test('deadline during durable admission prevents dispatch and preserves the physical drain',async()=>{
 const held=deferred(),entered=deferred();let calls=0;const lifetime=createRequestLifetime({timeoutMs:20});
 const source=createMotorwayAreasProvider({env:production,lanes:{},budget:{reserve:async()=>{entered.resolve();return held.promise;}},fetchImpl:async()=>{calls++;return Response.json(empty());}});
 try{const pending=source.query(request,{...caller,signal:lifetime.signal,check:lifetime.check});await entered.promise;await assert.rejects(pending,error=>error.code==='PLANNING_DEADLINE');assert.equal((await source.query(request,caller)).status,'busy');held.resolve(true);await settle();assert.equal(calls,0);}finally{held.resolve(true);lifetime.dispose();}
});
test('delayed admission still spaces actual motorway starts by two seconds',async()=>{
 let clock=START,reservations=0;const held=deferred(),entered=deferred(),starts=[];
 const source=createMotorwayAreasProvider({env:production,now:()=>clock,lanes:{},budget:{reserve:async()=>{reservations++;if(reservations===1){entered.resolve();await held.promise;}return true;}},fetchImpl:async()=>{starts.push(clock);throw Error('TEST ONLY unavailable');}});
 const pending=source.query(request,caller);await entered.promise;clock+=1500;held.resolve();assert.equal((await pending).status,'unavailable');clock+=500;
 assert.equal((await source.query(request,caller)).status,'busy');clock+=1500;assert.equal((await source.query(request,caller)).status,'unavailable');assert.deepEqual(starts,[START+1500,START+3500]);
});
test('oversized motorway replies remain spent in the persistent allowance',async t=>{
 const f=await fixture(t,'1');let calls=0;const source=f.source(async()=>{calls++;return new Response('{}',{headers:{'content-length':'131073'}});});
 assert.equal((await source.query(request,caller)).status,'unavailable');assert.equal((await f.source(async()=>assert.fail('no remaining quota')).query(request,caller)).status,'budget-exhausted');assert.equal(calls,1);
});
test('provider timeout retains durable spend and holds its lane until the fetch physically drains',async t=>{
 const f=await fixture(t,'1'),held=deferred(),entered=deferred();let calls=0;
 t.mock.timers.enable({apis:['setTimeout']});
 const source=f.source(async()=>{calls++;entered.resolve();await held.promise;return Response.json(empty());});
 const pending=source.query(request,caller);await entered.promise;t.mock.timers.tick(7001);assert.equal((await pending).status,'unavailable');
 f.advance(9000);assert.equal((await source.query(request,caller)).status,'busy');held.resolve();await settle();
 assert.equal((await f.source(async()=>assert.fail('timed out attempt stays spent')).query(request,caller)).status,'budget-exhausted');assert.equal(calls,1);assert.equal((await f.budget().status()).providers.restaurants.dailyUsed,1);
});
test('a rejected durable admission cannot dispatch motorway work',async()=>{
 let calls=0;const source=createMotorwayAreasProvider({env:production,lanes:{},budget:{reserve:async()=>{throw Error('TEST ONLY ledger failure');}},fetchImpl:async()=>{calls++;return Response.json(empty());}});
 assert.equal((await source.query(request,caller)).status,'unavailable');assert.equal(calls,0);
});
function preflight(env){return new Promise((resolve,reject)=>execFile(process.execPath,['--input-type=module','--eval',"let calls=0;globalThis.fetch=async()=>{calls++;throw Error('TEST ONLY forbidden upstream');};await import('./scripts/provider-preflight.mjs');if(calls)process.exitCode=97;"],{cwd:process.cwd(),env:{PATH:process.env.PATH,NODE_ENV:'production',...env},timeout:10000},(error,stdout,stderr)=>{if(error&&!Number.isInteger(error.code)){reject(error);return;}resolve({code:error?.code??0,body:JSON.parse(stdout),stderr});}));}
test('configuration-only motorway preflight reports opt-in and fails closed on missing or exhausted admission',async t=>{
 // The child preflight uses the real clock, so its ledger must use the same UTC period.
 const f=await fixture(t,'1',Date.now()),disabled=await preflight({});assert.equal(disabled.code,0);assert.equal(disabled.body.motorwayAreas.enabled,false);assert.equal(disabled.body.motorwayAreas.disabledReason,'not-enabled');
 const missing=await preflight(production);assert.equal(missing.code,1);assert.equal(missing.body.upstreamHealth,'not-probed');
 const ready=await preflight(f.env);assert.equal(ready.code,0);assert.equal(ready.body.motorwayAreas.persistentBudgetControlled,true);assert.equal(ready.body.motorwayAreas.productionReady,false);assert.equal(ready.body.budget.providers.restaurants.dailyUsed,0);assert.doesNotMatch(JSON.stringify(ready.body.motorwayAreas),/budget\.json|source\.example/);
 assert.equal(await f.budget().reserve('restaurants',caller),true);assert.equal((await preflight(f.env)).code,1);
});
test('HTTP capabilities expose motorway admission without changing road readiness or probing upstream',async t=>{
 const f=await fixture(t),originalFetch=globalThis.fetch;let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('TEST ONLY forbidden upstream');});
 const env={...f.env,TRIP_IGN_USAGE_APPROVED:'true',TRIP_VISUAL_RIGHTS_APPROVED:'true',TRIP_PRIVACY_APPROVED:'true'};
 const geographyProvider={capabilities:()=>({routing:'configured',routingProvider:'osrm',geocoding:'enabled'}),route:async()=>assert.fail('diagnostics cannot route'),geocode:async()=>assert.fail('diagnostics cannot geocode')};
 const app=createApp({env,now:f.now,geographyProvider});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));t.after(async()=>{app.closeAllConnections();await new Promise(resolve=>app.close(resolve));});const base=`http://127.0.0.1:${app.address().port}`;
 const response=await originalFetch(base+'/api/providers'),body=await response.json();assert.equal(response.status,200);assert.equal(body.motorwayAreas.enabled,true);assert.equal(body.motorwayAreas.persistentBudgetControlled,true);assert.equal(body.motorwayAreas.budgetProvider,'restaurants');assert.equal(body.productionReady,false);assert.doesNotMatch(JSON.stringify(body),/dailyUsed|monthlyUsed|budget\.json|source\.example/);
 const readiness=await originalFetch(base+'/api/readiness');assert.equal(readiness.status,200);assert.equal((await readiness.json()).deploymentScope,'road-planner-with-external-navigation');assert.equal(calls,0);
 assert.equal(await f.budget().reserve('restaurants',caller),true);assert.equal(await f.budget().reserve('restaurants',caller),true);
 const denied=await originalFetch(base+'/api/motorway-areas',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)});assert.equal((await denied.json()).status,'budget-exhausted');assert.equal(calls,0);
});

test('unconfigured production remains unready and motorway diagnostics stay disabled without upstream probes',async t=>{
 const originalFetch=globalThis.fetch;let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('TEST ONLY forbidden upstream');});
 const app=createApp({env:{NODE_ENV:'production'}});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));t.after(async()=>{app.closeAllConnections();await new Promise(resolve=>app.close(resolve));});const base=`http://127.0.0.1:${app.address().port}`;
 const body=await (await originalFetch(base+'/api/providers')).json();assert.equal(body.motorwayAreas.enabled,false);assert.equal(body.motorwayAreas.disabledReason,'not-enabled');assert.equal(body.motorwayAreas.productionReady,false);
 assert.equal((await originalFetch(base+'/api/readiness')).status,503);
 const discovery=await originalFetch(base+'/api/motorway-areas',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)});assert.equal((await discovery.json()).status,'disabled');assert.equal(calls,0);
});
