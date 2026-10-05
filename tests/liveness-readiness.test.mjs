import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const approved={NODE_ENV:'production',TRIP_IGN_USAGE_APPROVED:'true',TRIP_VISUAL_RIGHTS_APPROVED:'true',TRIP_PRIVACY_APPROVED:'true'};
const status=()=>({enabled:true,providers:{routing:{enabled:true}},fairness:{required:true,ready:true}});
async function fixture(t,{read=status,apiLimit=20,httpDeadlineMs=28000}={}){
 let statusCalls=0,capabilityCalls=0,reservations=0,supplierCalls=0;const releases=[];
 const budget={reserve:async()=>{reservations++;return false;},status:async()=>{statusCalls++;return read();}};
 const services=createLiveTripServices({env:approved,budget});
 const geographyProvider={capabilities:()=>{capabilityCalls++;return {geocoding:'enabled',routing:'configured',routingProvider:'tomtom'};},geocode:async()=>{supplierCalls++;throw Error('TEST ONLY forbidden supplier');},route:async()=>{supplierCalls++;throw Error('TEST ONLY forbidden supplier');}};
 const app=createApp({env:{...approved,TRIP_TRUST_PROXY:'true'},liveServices:services,geographyProvider,apiLimit,httpDeadlineMs});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${app.address().port}`;
 t.after(async()=>{for(const release of releases)release();app.closeAllConnections();await new Promise(resolve=>app.close(resolve));});
 return {app,base,releases,counts:()=>({statusCalls,capabilityCalls,reservations,supplierCalls}),get:(path,options={})=>{const response=fetch(base+path,{signal:AbortSignal.timeout(1000),...options});void response.catch(()=>{});return response;}};
}
test('health is static process liveness with no ledger, capability or supplier work',async t=>{
 const f=await fixture(t,{read:()=>assert.fail('health must not read ledger')});for(let i=0;i<3;i++){const response=await f.get('/api/health');assert.equal(response.status,200);const body=await response.json();assert.equal(body.status,'ok');assert.equal(body.productionReady,false);assert.equal(body.fullProductReady,false);assert.equal(body.deploymentConfigured,null);assert.equal(body.readinessEndpoint,'/api/readiness');assert.equal(body.upstreamHealth,'not-probed');}
 assert.deepEqual(f.counts(),{statusCalls:0,capabilityCalls:0,reservations:0,supplierCalls:0});
});
test('held physical readiness does not block health or admit a second ledger check',async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const first=f.get('/api/readiness');await entered.promise;
 const health=await f.get('/api/health',{signal:AbortSignal.timeout(500)});assert.equal(health.status,200);assert.equal((await health.json()).deploymentConfigured,null);
 for(let i=0;i<3;i++){const busy=await f.get('/api/readiness',{signal:AbortSignal.timeout(500)});assert.equal(busy.status,503);assert.equal(busy.headers.get('retry-after'),'1');const body=await busy.json();assert.equal(body.status,'busy');assert.equal(body.productionReady,false);assert.equal(body.fullProductReady,false);assert.equal(body.upstreamHealth,'not-probed');assert.equal(body.gates,undefined,'busy must not repeat earlier Ready gates');}
 assert.deepEqual(f.counts(),{statusCalls:1,capabilityCalls:1,reservations:0,supplierCalls:0});held.resolve(status());assert.equal((await first).status,200);
});
test('readiness admission uses principal API limits; health remains independent',async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{apiLimit:2,read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const forIp=ip=>({'x-miloroute-client-ip':ip});const first=f.get('/api/readiness',{headers:forIp('198.51.100.1')});await entered.promise;
 assert.equal((await f.get('/api/readiness',{headers:forIp('198.51.100.1')})).status,503);const limited=await f.get('/api/readiness',{headers:forIp('198.51.100.1')});assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'60');assert.equal((await limited.json()).error.code,'RATE_LIMITED');
 assert.equal((await f.get('/api/readiness',{headers:forIp('198.51.100.2')})).status,503);assert.equal((await f.get('/api/health',{headers:forIp('198.51.100.1')})).status,200);assert.equal(f.counts().statusCalls,1);held.resolve(status());await first;
});
test('readiness rejects cross-site probes without touching ledger; later checks never cache Ready',async t=>{
 let enabled=true;const f=await fixture(t,{read:()=>({...status(),providers:{routing:{enabled}}})});assert.equal((await f.get('/api/readiness',{headers:{'sec-fetch-site':'cross-site'}})).status,403);assert.equal(f.counts().statusCalls,0);
 const ready=await f.get('/api/readiness');assert.equal(ready.status,200);assert.equal((await ready.json()).status,'ready');enabled=false;const unavailable=await f.get('/api/readiness');assert.equal(unavailable.status,503);assert.equal((await unavailable.json()).gates.routingBudget,false);assert.equal(f.counts().statusCalls,2);assert.equal(f.counts().reservations,0);
});
test('request deadline leaves readiness occupied until actual ledger work finishes',async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{httpDeadlineMs:30,read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const first=f.get('/api/readiness');await entered.promise;const expired=await first;assert.equal(expired.status,504);assert.equal((await expired.json()).error.code,'PLANNING_DEADLINE');
 const busy=await f.get('/api/readiness');assert.equal(busy.status,503);assert.equal((await busy.json()).status,'busy');assert.equal((await f.get('/api/health')).status,200);assert.equal(f.counts().statusCalls,1);held.resolve(status());
 // Let the physically completed owner settle; no retry dispatch is hidden in cancellation.
 await new Promise(resolve=>setImmediate(resolve));const retry=await f.get('/api/readiness');assert.equal(retry.status,200);assert.equal(f.counts().statusCalls,2);
});
test('disconnected readiness subscriber does not refund physical occupancy',async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const controller=new AbortController(),first=f.get('/api/readiness',{signal:controller.signal});await entered.promise;controller.abort();await assert.rejects(first,{name:'AbortError'});
 const busy=await f.get('/api/readiness');assert.equal(busy.status,503);assert.equal((await busy.json()).status,'busy');assert.equal(f.counts().statusCalls,1);assert.equal((await f.get('/api/health')).status,200);held.resolve(status());await new Promise(resolve=>setImmediate(resolve));assert.equal((await f.get('/api/readiness')).status,200);assert.equal(f.counts().statusCalls,2);
});

for(const firstPath of ['/api/providers','/api/readiness'])test(`held ${firstPath} bounds capability and readiness ledger work across principals`,async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const headers=ip=>({'x-miloroute-client-ip':ip});const first=f.get(firstPath,{headers:headers('198.51.100.10')});await entered.promise;
 const contenders=await Promise.all(['/api/providers','/api/readiness','/api/providers'].map((path,i)=>f.get(path,{headers:headers(`198.51.100.${20+i}`),signal:AbortSignal.timeout(500)})));
 for(const busy of contenders){assert.equal(busy.status,503);assert.equal(busy.headers.get('retry-after'),'1');const body=await busy.json();assert.equal(body.status,'busy');assert.equal(body.productionReady,false);assert.equal(body.fullProductReady,false);assert.equal(body.upstreamHealth,'not-probed');assert.equal(body.budget,undefined);assert.equal(body.gates,undefined);assert.equal(body.routing,undefined,'busy does not publish capabilities beside an unknown ledger');}
 const beforeHealth=f.counts();assert.equal((await f.get('/api/health',{signal:AbortSignal.timeout(500)})).status,200);assert.deepEqual(f.counts(),beforeHealth);assert.equal(f.counts().statusCalls,1);assert.equal(f.counts().reservations,0);assert.equal(f.counts().supplierCalls,0);
 held.resolve(status());const completed=await first;assert.equal(completed.status,200);const result=await completed.json();if(firstPath==='/api/providers')assert.deepEqual(result.budget,{enabled:true,providers:{routing:{enabled:true}}});else assert.equal(result.status,'ready');
 assert.equal((await f.get('/api/providers')).status,200);assert.equal(f.counts().statusCalls,2);
});
test('provider capability deadline retains physical occupancy across endpoints until the ledger finishes',async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{httpDeadlineMs:30,read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const first=f.get('/api/providers');await entered.promise;const expired=await first;assert.equal(expired.status,504);assert.equal((await expired.json()).error.code,'PLANNING_DEADLINE');
 for(const path of ['/api/providers','/api/readiness']){const busy=await f.get(path);assert.equal(busy.status,503);assert.equal((await busy.json()).status,'busy');}assert.equal((await f.get('/api/health')).status,200);assert.equal(f.counts().statusCalls,1);
 held.resolve(status());await new Promise(resolve=>setImmediate(resolve));assert.equal((await f.get('/api/providers')).status,200);assert.equal(f.counts().statusCalls,2);assert.equal(f.counts().reservations,0);assert.equal(f.counts().supplierCalls,0);
});
test('disconnected capability caller does not refund the shared physical ledger slot',async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const controller=new AbortController(),first=f.get('/api/providers',{signal:controller.signal});await entered.promise;controller.abort();await assert.rejects(first,{name:'AbortError'});
 for(const path of ['/api/providers','/api/readiness']){const busy=await f.get(path,{signal:AbortSignal.timeout(500)});assert.equal(busy.status,503);assert.equal((await busy.json()).status,'busy');}assert.equal(f.counts().statusCalls,1);assert.equal((await f.get('/api/health')).status,200);
 held.resolve(status());await new Promise(resolve=>setImmediate(resolve));assert.equal((await f.get('/api/providers')).status,200);assert.equal(f.counts().statusCalls,2);assert.equal(f.counts().reservations,0);assert.equal(f.counts().supplierCalls,0);
});
test('capability admission preserves origin and principal API limits before physical ledger work',async t=>{
 const held=deferred(),entered=deferred(),f=await fixture(t,{apiLimit:2,read:()=>{entered.resolve();return held.promise;}});f.releases.push(()=>held.resolve(status()));const ip={'x-miloroute-client-ip':'198.51.100.40'};
 for(const headers of [{'sec-fetch-site':'cross-site'},{origin:'https://other.test.invalid'}])assert.equal((await f.get('/api/providers',{headers})).status,403);assert.equal(f.counts().statusCalls,0);
 assert.equal((await f.get('/api/providers',{method:'POST',headers:{'x-miloroute-client-ip':'198.51.100.41'}})).status,400);assert.equal((await f.get('/api/providers?extra=1',{headers:{'x-miloroute-client-ip':'198.51.100.42'}})).status,400);assert.equal(f.counts().statusCalls,0);
 const first=f.get('/api/providers',{headers:ip});await entered.promise;assert.equal((await f.get('/api/providers',{headers:ip,signal:AbortSignal.timeout(500)})).status,503);const limited=await f.get('/api/providers',{headers:ip});assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'60');assert.equal((await limited.json()).error.code,'RATE_LIMITED');
 assert.equal((await f.get('/api/providers',{headers:{'x-miloroute-client-ip':'198.51.100.43'},signal:AbortSignal.timeout(500)})).status,503);assert.equal((await f.get('/api/health',{headers:ip})).status,200);assert.equal(f.counts().statusCalls,1);held.resolve(status());await first;
});
test('successive capability requests read current sanitized budget without caching previous Ready',async t=>{
 let enabled=true;const f=await fixture(t,{read:()=>({...status(),providers:{routing:{enabled,dailyUsed:7,monthlyUsed:11}},privatePrincipal:'TEST ONLY secret'})});const first=await f.get('/api/providers');assert.equal(first.status,200);const ready=await first.json();assert.deepEqual(ready.budget,{enabled:true,providers:{routing:{enabled:true}}});assert.equal(ready.productionReady,false);
 enabled=false;const next=await f.get('/api/providers');assert.equal(next.status,200);assert.deepEqual((await next.json()).budget,{enabled:true,providers:{routing:{enabled:false}}});const readiness=await f.get('/api/readiness');assert.equal(readiness.status,503);assert.equal((await readiness.json()).gates.routingBudget,false);assert.equal(f.counts().statusCalls,3);assert.equal(f.counts().reservations,0);assert.equal(f.counts().supplierCalls,0);
});

for(const interruption of ['none','deadline','disconnect'])test(`actual private-ledger lock remains one physical status read after ${interruption}`,async t=>{
 const {mkdtemp,mkdir,readFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),path=await import('node:path'),{createProviderBudget,initializeProviderBudget}=await import('../server/provider-budget.mjs');
 const directory=await mkdtemp(path.join(tmpdir(),'miloroute-capability-lock-')),filename=path.join(directory,'budget.json'),lock=filename+'.lock';assert.equal(await initializeProviderBudget(filename,{fairness:true}),true);const original=await readFile(filename,'utf8');
 // TEST ONLY: own an external lock in a private temporary directory; no supplier or spend is permitted.
 await mkdir(lock,{mode:0o700});const env={...approved,TRIP_PROVIDER_BUDGET_FILE:filename,TRIP_ROUTING_PROVIDER:'tomtom',TRIP_TOMTOM_ROUTING_ENABLED:'true',TRIP_TOMTOM_KEY:'TEST_ONLY_SYNTHETIC',TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'10',TRIP_TRUST_PROXY:'true'},physical=createProviderBudget({env}),entered=deferred(),reads=[];let calls=0,reservations=0,suppliers=0;
 const budget={status:()=>{calls++;const actual=physical.status();reads.push(actual);entered.resolve();return actual;},reserve:async()=>{reservations++;assert.fail('capability/readiness cannot spend');}};
 const services=createLiveTripServices({env,budget}),geographyProvider={capabilities:()=>({geocoding:'enabled',routing:'configured',routingProvider:'tomtom'}),geocode:async()=>{suppliers++;assert.fail('no upstream probe');},route:async()=>{suppliers++;assert.fail('no upstream probe');}};
 const app=createApp({env,liveServices:services,geographyProvider,httpDeadlineMs:interruption==='deadline'?30:28000});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${app.address().port}`,controller=new AbortController();
 t.after(async()=>{await rm(lock,{recursive:true,force:true});await Promise.allSettled(reads);app.closeAllConnections();await new Promise(resolve=>app.close(resolve));await physical.close();await rm(directory,{recursive:true,force:true});});
 const get=(endpoint,options={})=>{const pending=fetch(base+endpoint,{signal:AbortSignal.timeout(500),...options});void pending.catch(()=>{});return pending;},first=get('/api/providers',{signal:controller.signal});await entered.promise;
 if(interruption==='deadline'){const expired=await first;assert.equal(expired.status,504);assert.equal((await expired.json()).error.code,'PLANNING_DEADLINE');}
 if(interruption==='disconnect'){controller.abort();await assert.rejects(first,{name:'AbortError'});}
 for(const [i,endpoint]of ['/api/providers','/api/readiness'].entries()){const busy=await get(endpoint,{headers:{'x-miloroute-client-ip':`198.51.100.${80+i}`},signal:AbortSignal.timeout(200)});assert.equal(busy.status,503);assert.equal(busy.headers.get('retry-after'),'1');assert.equal((await busy.json()).status,'busy');}
 assert.equal((await get('/api/health')).status,200);assert.equal(calls,1);assert.equal(reservations,0);assert.equal(suppliers,0);assert.equal(await readFile(filename,'utf8'),original,'introspection does not alter durable spend');
 await rm(lock,{recursive:true});await Promise.all(reads);if(interruption==='none')assert.equal((await first).status,200);await new Promise(resolve=>setImmediate(resolve));const fresh=await get('/api/providers');assert.equal(fresh.status,200);assert.equal((await fresh.json()).budget.providers.routing.enabled,true);assert.equal(calls,2);assert.equal(await readFile(filename,'utf8'),original);
});
