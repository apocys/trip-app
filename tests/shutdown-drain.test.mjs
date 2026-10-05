import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {createPlanningOperations} from '../server/planning-operations.mjs';
import {createGeographyProvider} from '../server/geography.mjs';
import {createProviderBudget,initializeProviderBudget} from '../server/provider-budget.mjs';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fixture(t,mode){
 const dir=await mkdtemp(path.join(tmpdir(),'miloroute-shutdown-')),filename=path.join(dir,'budget.json'),listener=net.createServer();
 await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));
 const child=spawn(process.execPath,['--import','./tests/fixtures/shutdown-preload.mjs','server/index.mjs'],{cwd:path.resolve(import.meta.dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',NODE_ENV:'production',TEST_SHUTDOWN_HOLD:mode,TRIP_GEOGRAPHY_ENABLED:'true',TRIP_IGN_USAGE_APPROVED:'true',TRIP_ROUTING_PROVIDER:'tomtom',TRIP_TOMTOM_KEY:'TEST_ONLY_SYNTHETIC',TRIP_TOMTOM_ROUTING_ENABLED:'true',TRIP_PROVIDER_BUDGET_FILE:filename,TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'10'},stdio:['ignore','pipe','pipe','ipc']});
 let stdout='',stderr='',exit=null;const events=[];child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('message',e=>events.push(e));const ended=new Promise(resolve=>child.once('exit',(code,signal)=>{exit={code,signal};resolve(exit);}));
 t.after(async()=>{if(!exit){child.kill('SIGKILL');await ended;}await rm(dir,{recursive:true,force:true});});
 async function until(predicate){const deadline=Date.now()+5000;while(!predicate()){if(exit)throw Error(`child exited: ${JSON.stringify(exit)} ${stdout} ${stderr}`);if(Date.now()>deadline)throw Error(`child wait timed out ${JSON.stringify(events)} ${stdout} ${stderr}`);await pause(10);}}
 await until(()=>stdout.includes('Miloroute listening'));
 let readinessReply;
 const response=new Promise(resolve=>{readinessReply=resolve;});
 const req=http.request({host:'127.0.0.1',port,path:mode==='status-lock-fail'?'/api/readiness':'/api/route',method:mode==='status-lock-fail'?'GET':'POST',headers:{'content-type':'application/json'}},res=>{let body='';res.on('data',chunk=>body+=chunk);res.on('end',()=>readinessReply({status:res.statusCode,body}));});req.on('error',()=>{});req.end(mode==='status-lock-fail'?undefined:JSON.stringify({origin:{label:'TEST ONLY Paris',coordinates:[2.35,48.85]},destination:{label:'TEST ONLY Lyon',coordinates:[4.83,45.76]}}));
 await until(()=>events.some(e=>e.stage===(mode==='supplier'||mode==='hang'?'supplier-held':mode)));
 let readiness;
 if(mode==='status-lock-fail'){child.send('release');readiness=await response;}else req.destroy();
 await pause(40);child.kill('SIGTERM');
 return {child,filename,dir,events,ended,until,readiness,exit:()=>exit,stderr:()=>stderr};
}
for(const mode of ['supplier','sync','rename','directory-sync','lock-release'])test(`SIGTERM drains disconnected actual ${mode} work before exit`,async t=>{
 const f=await fixture(t,mode);await pause(100);assert.equal(f.exit(),null,'physical work is still held; HTTP completion is not drain');
 f.child.send('release');const result=await f.ended;assert.equal(result.code,0,f.stderr());assert.ok(f.events.some(e=>e.stage==='released'));
 const ledger=JSON.parse(await readFile(f.filename,'utf8'));assert.equal(ledger.providers.routing.dailyUsed,1);assert.equal(ledger.providers.routing.monthlyUsed,1);assert.equal(Object.values(ledger.fairness.principals)[0].routing,1);
 assert.deepEqual(await readdir(f.dir),['budget.json'],'rename, directory sync, temporary cleanup and owned lock release finished');
 if(mode!=='supplier')assert.equal(f.events.filter(e=>e.stage==='supplier').length,0,'aborted reservation must not dispatch upstream after physical persistence');
});
test('SIGTERM deadline reports failure rather than physical completion for hung supplier',async t=>{
 const f=await fixture(t,'hang'),result=await f.ended;assert.equal(result.code,1);assert.match(f.stderr(),/Shutdown deadline reached; physical work may remain/);assert.ok(!f.events.some(e=>e.stage==='released'));
 assert.equal(JSON.parse(await readFile(f.filename,'utf8')).providers.routing.dailyUsed,1,'already durable spend is not refunded');
 const restarted=createProviderBudget({env:{NODE_ENV:'production',TRIP_PROVIDER_BUDGET_FILE:f.filename,TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'10'}});assert.equal((await restarted.status()).providers.routing.dailyUsed,1);assert.equal(await restarted.reserve('routing',{principal:'TEST ONLY restart'}),true);await restarted.close();assert.equal(JSON.parse(await readFile(f.filename,'utf8')).providers.routing.dailyUsed,2);
});
test('operation close rejects new authority and awaits registered physical drain',async()=>{
 const operations=createPlanningOperations();let release;const held=new Promise(resolve=>{release=resolve;});const point={label:'TEST ONLY point',coordinates:[2,48]},raw={root:{quoteToken:'a'.repeat(32),routeId:'test'},binding:{settings:{}}};const started=operations.begin(raw,'TEST ONLY principal',{request:{origin:point,destination:{...point,coordinates:[3,49]}},expiresAt:Date.now()+900000}),handle=operations.acquire(started.token,'TEST ONLY principal');handle.trackDrain(held);
 assert.equal(typeof operations.close,'function');let done=false;const closing=operations.close().then(()=>done=true);assert.equal(handle.signal.aborted,true);assert.throws(()=>operations.begin(raw,'TEST ONLY principal',{request:{origin:point,destination:point},expiresAt:Date.now()+900000}));assert.throws(()=>operations.acquire(started.token,'TEST ONLY principal'));await pause(20);assert.equal(done,false);release();await closing;await operations.close();
});
test('budget close is idempotent and rejects new reservations without refund',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'miloroute-budget-close-')),filename=path.join(dir,'budget.json');t.after(()=>rm(dir,{recursive:true,force:true}));await initializeProviderBudget(filename,{fairness:true});const budget=createProviderBudget({env:{NODE_ENV:'production',TRIP_PROVIDER_BUDGET_FILE:filename,TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'10'}});
 const first=budget.reserve('routing',{principal:'TEST ONLY principal'});assert.equal(typeof budget.close,'function');const close=budget.close();assert.equal(budget.close(),close);assert.equal(await budget.reserve('routing',{principal:'TEST ONLY principal'}),false);assert.equal(await first,true);await close;assert.equal(JSON.parse(await readFile(filename,'utf8')).providers.routing.dailyUsed,1);
});
test('ordinary HTTP close still allows an admitted request to complete',async()=>{
 let release,entered;const start=new Promise(resolve=>{entered=resolve;}),held=new Promise(resolve=>{release=resolve;}),app=createApp({placesProvider:async()=>{entered();await held;return [];}});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));const response=fetch(`http://127.0.0.1:${app.address().port}/api/places`);await start;let closed=false;const closing=new Promise(resolve=>app.close(()=>{closed=true;resolve();}));await pause(20);assert.equal(closed,false);release();assert.equal((await response).status,200);await closing;
});

test('hung ledger persistence exits failure with original ledger and explicit unfinished evidence',async t=>{
 const f=await fixture(t,'sync-hang'),result=await f.ended;assert.equal(result.code,1);assert.match(f.stderr(),/Shutdown deadline reached; physical work may remain/);assert.ok(!f.events.some(e=>e.stage==='released'));
 const ledger=JSON.parse(await readFile(f.filename,'utf8'));assert.deepEqual(ledger.providers,{},'pre-rename durable ledger is intact, not silently presented as spent');
 const names=await readdir(f.dir);assert.ok(names.includes('budget.json.lock'),'unfinished owned lock requires operator recovery');const staged=names.find(name=>name.startsWith('budget.json.tmp-'));assert.ok(staged);assert.equal(JSON.parse(await readFile(path.join(f.dir,staged),'utf8')).providers.routing.dailyUsed,1,'staged unfinished reservation is preserved as failure evidence');
 const restarted=createProviderBudget({env:{NODE_ENV:'production',TRIP_PROVIDER_BUDGET_FILE:f.filename,TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'10'}});assert.equal(await restarted.reserve('routing',{principal:'TEST ONLY restart'}),false,'leftover lock fails closed; startup must not reclaim it');assert.equal((await restarted.status()).reason,'lock-busy');assert.ok((await readdir(f.dir)).includes('budget.json.lock'));await restarted.close();
 // Explicit TEST ONLY operator cleanup, after the child is terminal; no automatic lock reclamation.
 await rm(`${f.filename}.lock`,{recursive:true});await rm(path.join(f.dir,staged));const recovered=createProviderBudget({env:{NODE_ENV:'production',TRIP_PROVIDER_BUDGET_FILE:f.filename,TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'10'}});assert.equal(await recovered.reserve('routing',{principal:'TEST ONLY after deliberate recovery'}),true);await recovered.close();assert.equal(JSON.parse(await readFile(f.filename,'utf8')).providers.routing.dailyUsed,1);
});
test('explicit shutdown cancels active HTTP and rejects later admission while actual adapter drains',async()=>{
 let release,entered,signal;const held=new Promise(resolve=>{release=resolve;}),start=new Promise(resolve=>{entered=resolve;});let calls=0;
 const geographyProvider=createGeographyProvider({env:{TRIP_OSRM_BASE_URL:'https://routing.test.invalid'},fetchImpl:async(_url,options)=>{calls++;signal=options.signal;entered();await held;return Response.json({code:'Ok',routes:[]});}});
 const app=createApp({geographyProvider});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));const url=`http://127.0.0.1:${app.address().port}`;
 try{
  const response=fetch(`${url}/api/route`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({origin:{label:'TEST ONLY a',coordinates:[2,48]},destination:{label:'TEST ONLY b',coordinates:[3,49]}})});await start;
  const shutdown=app.shutdown();assert.equal(app.shutdown(),shutdown);assert.equal(signal.aborted,true);const reply=await response;assert.equal(reply.status,503);assert.equal((await reply.json()).error.code,'PLANNING_OPERATION');
  let done=false;void shutdown.then(()=>done=true);await pause(30);assert.equal(done,false,'HTTP is answered but supplier still physically held');
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));const rejected=await fetch(`http://127.0.0.1:${app.address().port}/api/route`,{method:'POST'});assert.equal(rejected.status,503);assert.equal((await rejected.json()).error.code,'SERVER_SHUTDOWN');assert.equal(calls,1);
  release();await shutdown;
 }finally{release();app.closeAllConnections();await new Promise(resolve=>app.close(resolve));}
});

for(const mode of ['rename-fail','lock-fail'])test(`failed physical ${mode} reports shutdown failure with durable evidence`,async t=>{
 const f=await fixture(t,mode);await pause(30);assert.equal(f.exit(),null);f.child.send('release');const result=await f.ended;assert.equal(result.code,1);assert.match(f.stderr(),/Shutdown failed; physical work may remain/);
 const ledger=JSON.parse(await readFile(f.filename,'utf8'));
 if(mode==='rename-fail'){assert.deepEqual(ledger.providers,{});assert.deepEqual(await readdir(f.dir),['budget.json']);}
 else{assert.equal(ledger.providers.routing.dailyUsed,1);assert.ok((await readdir(f.dir)).includes('budget.json.lock'));}
 assert.equal(f.events.filter(e=>e.stage==='supplier').length,0);
});

test('completed readiness status read retains scoped gates but failed owned-lock release makes SIGTERM exit failure',async t=>{
 const f=await fixture(t,'status-lock-fail');assert.equal(f.readiness.status,503);const report=JSON.parse(f.readiness.body);assert.equal(report.status,'not-ready');assert.equal(report.fullProductReady,false);assert.equal(report.upstreamHealth,'not-probed');const result=await f.ended;assert.equal(result.code,1);assert.match(f.stderr(),/Shutdown failed; physical work may remain/);
 assert.ok(f.events.some(e=>e.stage==='released'));assert.equal(f.events.filter(e=>e.stage==='supplier').length,0);assert.deepEqual(JSON.parse(await readFile(f.filename,'utf8')).providers,{});assert.ok((await readdir(f.dir)).includes('budget.json.lock'),'failed read lock remains fail-closed operator evidence');
});
