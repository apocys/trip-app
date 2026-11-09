import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,symlink,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createApp} from '../server/app.mjs';
import {initializeAdmin} from '../server/admin-control.mjs';
import {initializeProviderBudget} from '../server/provider-budget.mjs';
import {initializeGoogleVenueAdmissions} from '../server/google-venue-admissions.mjs';

const password='Synthetic-admin-runtime-proof-2026!';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const server=net.createServer();server.listen(0,'127.0.0.1');await once(server,'listening');const port=server.address().port;await new Promise(resolve=>server.close(resolve));return port;}
async function eventually(operation){let last;for(let i=0;i<100;i++){try{const value=await operation();if(value)return value;}catch(error){last=error;}await wait(75);}throw last??new Error('Runtime did not reach expected state');}

test('disabled owner assets stay closed through encoded and symlink aliases',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'milo-admin-assets-'));
 await writeFile(path.join(dir,'admin.html'),'private-panel-shell');
 await writeFile(path.join(dir,'admin.mjs'),'/* owner module */');
 await writeFile(path.join(dir,'admin.css'),'/* owner style */');
 await symlink('admin.html',path.join(dir,'alias.html'));
 const app=createApp({publicDir:dir,env:{NODE_ENV:'test'}});app.listen(0,'127.0.0.1');await once(app,'listening');
 t.after(async()=>{await app.shutdown();await rm(dir,{recursive:true,force:true});});
 const origin=`http://127.0.0.1:${app.address().port}`;
 for(const url of ['/admin','/admin/','/admin.html','/admin%2ehtml','/admin.mjs','/admin.css','/alias.html','/api/admin/status']){
  const response=await fetch(origin+url);assert.equal(response.status,404,url);assert.ok(!(await response.text()).includes('private-panel-shell'));
 }
});

test('ordinary startup and apply rebuild provider settings without resetting either ledger', {timeout:30000},async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'milo-admin-runtime-'));
 const stateDir=path.join(dir,'owner');await mkdir(stateDir,{mode:0o700});
 await initializeAdmin({stateDir,password});
 const budgetFile=path.join(stateDir,'provider-budget.json'),googleFile=path.join(stateDir,'google-admissions.json');
 assert.equal(await initializeProviderBudget(budgetFile,{fairness:true}),true);
 assert.equal(await initializeGoogleVenueAdmissions(googleFile),true);
 const ledger=JSON.parse(await readFile(budgetFile,'utf8'));
 const day=new Date().toISOString().slice(0,10);
 ledger.providers.hotels={day,month:day.slice(0,7),dailyUsed:1,monthlyUsed:3};
 ledger.fairness.principals['a'.repeat(64)]={hotels:1};
 await writeFile(budgetFile,JSON.stringify(ledger),{mode:0o600});
 const beforeBudget=await readFile(budgetFile),beforeGoogle=await readFile(googleFile);
 const port=await freePort(),origin=`http://127.0.0.1:${port}`;
 const env={PATH:process.env.PATH,PORT:String(port),HOST:'127.0.0.1',NODE_ENV:'test',TRIP_ADMIN_STATE_DIR:stateDir,TRIP_ADMIN_ORIGIN:origin,
  TRIP_ADMIN_ENABLE_ALLOWLIST:'geography,google,charging',TRIP_GEOGRAPHY_ENABLED:'false',TRIP_IGN_USAGE_APPROVED:'true',TRIP_REFERENCE_ROUTING_ENABLED:'false',
  TRIP_PROVIDER_BUDGET_FILE:budgetFile,TRIP_HOTELS_DAILY_LIMIT:'10',TRIP_HOTELS_MONTHLY_LIMIT:'100',TRIP_GOOGLE_VENUE_ADMISSION_FILE:googleFile,
  TRIP_GOOGLE_VENUE_DAILY_LIMIT:'10',TRIP_GOOGLE_VENUE_MONTHLY_LIMIT:'100'};
 const preload=path.join(dir,'one-listener-failure.mjs');
 await writeFile(preload,`import http from 'node:http';
const original=http.Server.prototype.listen;let calls=0;
http.Server.prototype.listen=function(...args){if(++calls===2){queueMicrotask(()=>{const error=new Error('Synthetic listener failure');error.code='EADDRINUSE';this.emit('error',error);});return this;}return original.apply(this,args);};\n`);
 const child=spawn(process.execPath,['--import',preload,'server/index.mjs'],{cwd:path.resolve(import.meta.dirname,'..'),env,stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',chunk=>{output+=chunk;});child.stderr.on('data',chunk=>{output+=chunk;});
 t.after(async()=>{if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),wait(3000)]);if(child.exitCode===null)child.kill('SIGKILL');}await rm(dir,{recursive:true,force:true});});
 await eventually(async()=>{const response=await fetch(origin+'/api/health');return response.status===200;});
 const login=await fetch(origin+'/api/admin/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({password})});
 assert.equal(login.status,200);const auth=await login.json(),cookie=login.headers.get('set-cookie').split(';')[0];
 const headers={origin,cookie,'content-type':'application/json','x-miloroute-admin-csrf':auth.csrfToken};
 const status=async()=>{const response=await fetch(origin+'/api/admin/status',{headers:{cookie}});assert.equal(response.status,200);return response.json();};
 let current=await status();
 const key='sand_'+'b'.repeat(40);
 const saved=await fetch(origin+'/api/admin/config',{method:'POST',headers,body:JSON.stringify({revision:current.savedRevision,providerId:'hotels',values:{TRIP_LITEAPI_KEY:key,TRIP_LITEAPI_ENV:'sandbox'},limits:{daily:1,monthly:2}})});
 assert.equal(saved.status,200);assert.ok(!(await saved.text()).includes(key));
 current=await status();assert.equal(current.restartRequired,true);
 const pending=current.providers.find(item=>item.id==='hotels');assert.equal(pending.credentials.find(item=>item.name==='TRIP_LITEAPI_KEY').present,false);
 assert.equal(pending.credentials.find(item=>item.name==='TRIP_LITEAPI_KEY').savedPresent,true);
 const toggle=await fetch(origin+'/api/admin/config',{method:'POST',headers,body:JSON.stringify({revision:current.savedRevision,providerId:'geography',enabled:true})});assert.equal(toggle.status,200);
 current=await status();const revision=current.savedRevision;
 const apply=await fetch(origin+'/api/admin/apply',{method:'POST',headers,body:JSON.stringify({revision})});assert.equal(apply.status,202);
 current=await eventually(async()=>{const value=await status();return value.appliedRevision===0&&!value.applying?value:null;});
 assert.equal(current.restartRequired,true,'failed candidate must keep the saved changes pending');
 assert.equal(current.providers.find(item=>item.id==='geography').enabled,false,'rollback restores the actual previous provider epoch');
 assert.deepEqual(await readFile(budgetFile),beforeBudget);assert.deepEqual(await readFile(googleFile),beforeGoogle);
 const retry=await fetch(origin+'/api/admin/apply',{method:'POST',headers,body:JSON.stringify({revision})});assert.equal(retry.status,202);
 current=await eventually(async()=>{const value=await status();return value.appliedRevision===revision&&!value.restartRequired?value:null;});
 assert.equal(current.providers.find(item=>item.id==='geography').enabled,true);
 assert.equal(current.providers.find(item=>item.id==='hotels').credentials.find(item=>item.name==='TRIP_LITEAPI_KEY').present,true);
 assert.equal(current.providers.find(item=>item.id==='hotels').monthlyUsed,3);
 assert.equal(current.providers.find(item=>item.id==='hotels').monthlyLimit,2);
 assert.deepEqual(await readFile(budgetFile),beforeBudget);assert.deepEqual(await readFile(googleFile),beforeGoogle);
 assert.ok(!JSON.stringify(current).includes(key));assert.ok(!JSON.stringify(current).includes(stateDir));
 assert.ok(!output.includes(key));assert.ok(!output.includes(password));
 const publicStatus=await(await fetch(origin+'/api/providers')).text();assert.ok(!publicStatus.includes(key));assert.ok(!publicStatus.includes('monthlyUsed'));
});
