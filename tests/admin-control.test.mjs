import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,mkdir,readFile,writeFile,chmod,symlink,link,lstat,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createAdminControl,initializeAdmin,AdminSetupError} from '../server/admin-control.mjs';
import {initializeProviderBudget,createProviderBudget} from '../server/provider-budget.mjs';
import {initializeGoogleVenueAdmissions,createGoogleVenueAdmissions} from '../server/google-venue-admissions.mjs';

const PASSWORD='TEST_ONLY_owner_password_2026';
const KEY='sand_TEST_ONLY_SYNTHETIC_PRIVATE_KEY';
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
function standardSnapshot(){return {readiness:{status:'not-ready',gates:{addressUsage:true},productionReady:true,secret:'DO_NOT_SERIALIZE'},capabilities:{routing:{geocoding:'enabled'},hotels:{configured:false}},budget:{providers:Object.fromEntries(['routing','hotels','tolls','ev','restaurants'].map(id=>[id,{dailyUsed:2,monthlyUsed:4}]))},googleAdmissions:{dailyUsed:1,monthlyUsed:3},metrics:{uptimeSeconds:42,apiRequests:9,serverErrors:1,meanResponseMs:7.5,private:'DO_NOT_SERIALIZE'}};}
async function fixture(t,options={}){
  const root=await mkdtemp(path.join(tmpdir(),'miloroute-admin-')),publicDir=path.join(root,'public'),stateDir=path.join(root,'admin');
  await mkdir(publicDir);
  await initializeAdmin({stateDir,password:PASSWORD,publicDir});
  const env={NODE_ENV:'test',TRIP_ADMIN_STATE_DIR:stateDir,...options.env};
  let clock=Date.parse('2026-11-09T12:00:00.000Z'),snapshotCalls=0,applies=0;
  const control=await createAdminControl({env,publicDir,now:()=>clock});
  const initial=control.getEnvironment();control.markApplied(initial.revision);
  let address;
  const server=http.createServer((req,res)=>{
    const json=(status,value)=>{if(res.destroyed||res.writableEnded)return;res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(value));};
    const readBody=async limit=>{
      options.onBody?.(req);
      let size=0;const chunks=[];
      for await(const chunk of req){size+=chunk.length;if(size>limit)throw Object.assign(Error('oversize'),{code:'BODY_TOO_LARGE'});chunks.push(chunk);}
      try{return JSON.parse(Buffer.concat(chunks).toString());}catch{throw Object.assign(Error('json'),{code:'INVALID_JSON'});}
    };
    void control.handle(req,res,{json,fail:(status,code,message)=>json(status,{error:{code,message}}),readBody,snapshot:()=>{snapshotCalls++;return options.snapshot?options.snapshot():standardSnapshot();},...(options.apply?{onApply:async candidate=>{applies++;await options.apply(candidate,control);}}:{})}).then(handled=>{if(!handled)json(404,{error:{code:'NOT_FOUND'}});});
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  address=`http://127.0.0.1:${server.address().port}`;
  t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(root,{recursive:true,force:true});});
  const request=(endpoint,{session,method='GET',body,headers={},rawBody}={})=>fetch(address+endpoint,{method,headers:{origin:address,...(method==='POST'?{'content-type':'application/json'}:{}),...(session?{cookie:session.cookie,'x-miloroute-admin-csrf':session.csrf}:{}),...headers},...(method==='POST'?{body:rawBody??JSON.stringify(body??{})}:{})});
  const login=async(headers={})=>{const response=await request('/api/admin/login',{method:'POST',body:{password:PASSWORD},headers});assert.equal(response.status,200);const data=await response.json();return {cookie:response.headers.get('set-cookie').split(';')[0],csrf:data.csrfToken,response};};
  return {root,publicDir,stateDir,env,control,server,address,request,login,advance:ms=>{clock+=ms;},counts:()=>({snapshotCalls,applies})};
}
const config=(f,session,body)=>f.request('/api/admin/config',{method:'POST',session,body});

test('admin is absent by default; bootstrap hashes passwords, requires private storage and never overwrites',async t=>{
  assert.equal(await createAdminControl({env:{}}),null);
  const f=await fixture(t),auth=await readFile(path.join(f.stateDir,'auth.json'),'utf8'),settings=await readFile(path.join(f.stateDir,'settings.json'),'utf8');
  assert.equal(auth.includes(PASSWORD),false);assert.equal(JSON.parse(auth).algorithm,'scrypt-v1');
  assert.equal((await lstat(path.join(f.stateDir,'auth.json'))).mode&0o777,0o600);
  await assert.rejects(initializeAdmin({stateDir:f.stateDir,password:'TEST_ONLY_other_password',publicDir:f.publicDir}),AdminSetupError);
  assert.equal(await readFile(path.join(f.stateDir,'auth.json'),'utf8'),auth);
  assert.equal(await readFile(path.join(f.stateDir,'settings.json'),'utf8'),settings);
  await assert.rejects(initializeAdmin({stateDir:path.join(f.publicDir,'admin'),password:PASSWORD,publicDir:f.publicDir}),AdminSetupError);
  await assert.rejects(initializeAdmin({stateDir:path.resolve('dist/public/TEST_ONLY_admin'),password:PASSWORD}),AdminSetupError);
  await chmod(path.join(f.stateDir,'auth.json'),0o644);
  await assert.rejects(createAdminControl({env:f.env,publicDir:f.publicDir}),AdminSetupError);
});

test('private bootstrap rejects symlink/hardlink files and unsafe persisted settings',async t=>{
  const f=await fixture(t),file=path.join(f.stateDir,'settings.json');
  await link(file,path.join(f.root,'hardlink'));
  await assert.rejects(createAdminControl({env:f.env,publicDir:f.publicDir}),AdminSetupError);
  await rm(path.join(f.root,'hardlink'));
  await symlink(f.stateDir,path.join(f.root,'alias'));
  await assert.rejects(createAdminControl({env:{...f.env,TRIP_ADMIN_STATE_DIR:path.join(f.root,'alias')},publicDir:f.publicDir}),AdminSetupError);
  await writeFile(file,JSON.stringify({version:1,revision:0,values:{TRIP_PRIVACY_APPROVED:'true'},audit:[]}),{mode:0o600});
  await assert.rejects(createAdminControl({env:f.env,publicDir:f.publicDir}),AdminSetupError);
});

test('owner sessions protect reads/writes, retain no-store headers, expire and logout',async t=>{
  const f=await fixture(t);
  assert.deepEqual(await(await f.request('/api/admin/session')).json(),{authenticated:false});
  assert.equal((await f.request('/api/admin/status')).status,401);
  const s=await f.login(),cookie=s.response.headers.get('set-cookie');
  assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);assert.match(cookie,/Path=\/api\/admin/);
  const response=await f.request('/api/admin/status',{session:s});assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal((await(await f.request('/api/admin/session',{session:s})).json()).authenticated,true);
  assert.equal((await f.request('/api/admin/logout',{method:'POST',session:s,body:{}})).status,200);
  assert.equal((await f.request('/api/admin/status',{session:s})).status,401);
  const next=await f.login();f.advance(8*3600000);
  assert.equal((await(await f.request('/api/admin/session',{session:next})).json()).authenticated,false);
});

test('owner status distinguishes the active routing engine from the TomTom switch',async t=>{
  const snapshot=standardSnapshot();
  snapshot.capabilities.routing={routingProvider:'ign',routing:'configured',geocoding:'enabled',endpoint:'private.example'};
  snapshot.readiness.gates.routingBudget=true;
  const f=await fixture(t,{snapshot:()=>snapshot}),session=await f.login();
  const status=await(await f.request('/api/admin/status',{session})).json();
  assert.deepEqual(status.routeConfiguration,{provider:'ign',mode:'configured',budgetAvailable:true});
  assert.equal(status.providers.find(row=>row.id==='routing').enabled,false);
});

test('exact origin, CSRF, schema and body limits reject before state mutation',async t=>{
  const f=await fixture(t),s=await f.login(),before=await readFile(path.join(f.stateDir,'settings.json'),'utf8');
  // Call the request helper directly so explicit adversarial headers are exercised.
  for(const headers of [{origin:'https://foreign.invalid'},{origin:'null'},{'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'}])assert.equal((await f.request('/api/admin/config',{method:'POST',session:s,body:{revision:0,providerId:'geography',enabled:false},headers})).status,403);
  for(const csrf of ['', 'é'.repeat(64), 'f'.repeat(64)])assert.equal((await f.request('/api/admin/config',{method:'POST',session:s,body:{},headers:{'x-miloroute-admin-csrf':csrf}})).status,403);
  assert.equal((await f.request('/api/admin/config?token=not-allowed',{method:'POST',session:s,body:{}})).status,403);
  assert.equal((await f.request('/api/admin/config',{method:'POST',session:s,rawBody:'{broken'})).status,400);
  assert.equal((await f.request('/api/admin/config',{method:'POST',session:s,rawBody:JSON.stringify({payload:'x'.repeat(17000)})})).status,413);
  assert.equal((await config(f,s,{revision:0,providerId:'google',values:{TRIP_PRIVACY_APPROVED:'true'}})).status,400);
  assert.equal((await config(f,s,{revision:0,providerId:'restaurants',values:{TRIP_RESTAURANT_ENDPOINT:'http://127.0.0.1'}})).status,400);
  assert.equal(await readFile(path.join(f.stateDir,'settings.json'),'utf8'),before);
});

test('production requires a fixed HTTPS origin and issues Secure host-only sessions',async t=>{
  const f=await fixture(t);
  await assert.rejects(createAdminControl({env:{...f.env,NODE_ENV:'production'},publicDir:f.publicDir}),AdminSetupError);
  await assert.rejects(createAdminControl({env:{...f.env,NODE_ENV:'production',TRIP_ADMIN_ORIGIN:'http://owner.invalid'},publicDir:f.publicDir}),AdminSetupError);
  const production=await createAdminControl({env:{...f.env,NODE_ENV:'production',TRIP_ADMIN_ORIGIN:'https://owner.example'},publicDir:f.publicDir});
  let cookie='';const result=[];
  const req={url:'/api/admin/login',method:'POST',headers:{host:'owner.example',origin:'https://owner.example','content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}};
  await production.handle(req,{setHeader:(name,value)=>{if(name==='Set-Cookie')cookie=value;}},{readBody:async()=>({password:PASSWORD}),json:(status,body)=>result.push({status,body}),fail:assert.fail,snapshot:standardSnapshot});
  assert.equal(result[0].status,200);assert.match(cookie,/; Secure/);assert.doesNotMatch(cookie,/Domain=/);
});

test('login throttles each principal and globally; held request bodies cannot queue password derivations',async t=>{
  const entered=deferred();const f=await fixture(t,{onBody:req=>{if(req.url==='/api/admin/login')entered.resolve();}});
  const first=http.request(f.address+'/api/admin/login',{method:'POST',headers:{origin:f.address,'content-type':'application/json'}});
  const finished=new Promise(resolve=>first.on('response',res=>{res.resume();res.on('end',()=>resolve(res.statusCode));}));
  first.write('{"password":');await entered.promise;
  const contender=await f.request('/api/admin/login',{method:'POST',body:{password:PASSWORD}});
  assert.equal(contender.status,429);first.end(JSON.stringify(PASSWORD)+'}');assert.equal(await finished,200);
  for(let i=0;i<3;i++)assert.equal((await f.request('/api/admin/login',{method:'POST',body:{password:'TEST_ONLY_wrong_password'}})).status,401);
  assert.equal((await f.request('/api/admin/login',{method:'POST',body:{password:PASSWORD}})).status,429);
  f.advance(15*60000);assert.equal((await f.login()).response.status,200);
});

test('global login cap cannot be bypassed by rotating forwarded principals',async t=>{
  const f=await fixture(t,{env:{TRIP_TRUST_PROXY:'true'}});
  for(let i=0;i<30;i++)assert.equal((await f.request('/api/admin/login',{method:'POST',headers:{'x-miloroute-client-ip':`198.51.100.${i+1}`},body:{password:'TEST_ONLY_wrong_password'}})).status,401);
  const response=await f.request('/api/admin/login',{method:'POST',headers:{'x-miloroute-client-ip':'198.51.100.99'},body:{password:PASSWORD}});
  assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'900');
});

test('write-only settings persist, conflicts are rejected and status never serializes secrets or private snapshot fields',async t=>{
  const f=await fixture(t,{env:{TRIP_LITEAPI_ENV:'sandbox'}}),s=await f.login();
  const saved=await config(f,s,{revision:0,providerId:'hotels',values:{TRIP_LITEAPI_KEY:KEY}});
  assert.equal(saved.status,200);assert.deepEqual(await saved.json(),{savedRevision:1,restartRequired:true});
  const status=await(await f.request('/api/admin/status',{session:s})).json(),row=status.providers.find(row=>row.id==='hotels');
  assert.equal(row.credentials[0].present,false);assert.equal(row.credentials[0].savedPresent,true);assert.equal(row.pending,true);
  assert.equal(row.environment,'sandbox');assert.equal(row.requestedEnvironment,'sandbox');
  assert.equal(status.kpis.dailyAdmissions,11);assert.equal(status.kpis.monthlyAdmissions,23);assert.equal(status.readiness.productionReady,false);
  assert.equal(JSON.stringify(status).includes(KEY),false);assert.equal(JSON.stringify(status).includes(PASSWORD),false);assert.equal(JSON.stringify(status).includes('DO_NOT_SERIALIZE'),false);assert.equal(JSON.stringify(status).includes(f.stateDir),false);
  assert.equal((await config(f,s,{revision:0,providerId:'hotels',enabled:false})).status,409);
  assert.equal((await config(f,s,{revision:1,providerId:'hotels',enabled:false,values:{TRIP_LITEAPI_KEY:''}})).status,200);
  assert.equal(f.control.getEnvironment().env.TRIP_LITEAPI_KEY,KEY);
  const second=await createAdminControl({env:f.env,publicDir:f.publicDir});assert.equal(second.getEnvironment().env.TRIP_LITEAPI_KEY,KEY);
  assert.equal(f.counts().applies,0);
});

test('provider key/environment validation, caps and operator-held providers fail without writing',async t=>{
  const f=await fixture(t,{env:{TRIP_IGN_USAGE_APPROVED:'true',TRIP_PROVIDER_BUDGET_FILE:'/private/test-ledger',TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'20',TRIP_TOLLS_DAILY_LIMIT:'10',TRIP_TOLLS_MONTHLY_LIMIT:'20',TRIP_TOMTOM_KEY:'TEST_ONLY_TOMTOM_KEY',TRIP_TOLLGURU_KEY:'TEST_ONLY_TOLLGURU_KEY'}}),s=await f.login();
  const before=await readFile(path.join(f.stateDir,'settings.json'),'utf8');
  for(const providerId of ['routing','tolls'])assert.equal((await config(f,s,{revision:0,providerId,enabled:true})).status,400);
  for(const body of [{providerId:'hotels',values:{TRIP_LITEAPI_ENV:'production',TRIP_LITEAPI_KEY:KEY}},{providerId:'google',values:{TRIP_GOOGLE_BROWSER_KEY:'not-a-google-key'}},{providerId:'restaurants',limits:{daily:39,monthly:50}},{providerId:'google',limits:{daily:1000000,monthly:1000000}},{providerId:'tolls',limits:{daily:0,monthly:10}},{providerId:'fuel',enabled:false}])assert.equal((await config(f,s,{revision:0,...body})).status,400);
  assert.equal(await readFile(path.join(f.stateDir,'settings.json'),'utf8'),before);
  assert.equal((await config(f,s,{revision:0,providerId:'routing',values:{TRIP_TOMTOM_KEY:'TEST_ONLY_REPLACEMENT_KEY'}})).status,200,'held provider permits key preparation');
});

test('approval flags remain independent even when activation is operator-allowlisted',async t=>{
  const f=await fixture(t,{env:{TRIP_ADMIN_ENABLE_ALLOWLIST:'hotels',TRIP_LITEAPI_ENV:'production',TRIP_PROVIDER_BUDGET_FILE:'/private/test-ledger',TRIP_HOTELS_DAILY_LIMIT:'10',TRIP_HOTELS_MONTHLY_LIMIT:'20'}}),s=await f.login();
  assert.equal((await config(f,s,{revision:0,providerId:'hotels',enabled:true,values:{TRIP_LITEAPI_KEY:'prod_TEST_ONLY_PRODUCTION_KEY'}})).status,400);
  assert.equal(f.control.getEnvironment().env.TRIP_LITEAPI_READ_ONLY_APPROVED,undefined);
});

test('revoking operator activation masks saved enabled flags before provider construction',async t=>{
  const f=await fixture(t,{env:{TRIP_ADMIN_ENABLE_ALLOWLIST:'routing,tolls',TRIP_IGN_USAGE_APPROVED:'true',TRIP_PROVIDER_BUDGET_FILE:'/private/test-ledger',TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'20',TRIP_TOLLS_DAILY_LIMIT:'10',TRIP_TOLLS_MONTHLY_LIMIT:'20',TRIP_TOMTOM_KEY:'TEST_ONLY_TOMTOM_KEY',TRIP_TOLLGURU_KEY:'TEST_ONLY_TOLLGURU_KEY'}}),s=await f.login();
  assert.equal((await config(f,s,{revision:0,providerId:'routing',enabled:true})).status,200);
  assert.equal((await config(f,s,{revision:1,providerId:'tolls',enabled:true})).status,200);
  const revoked=await createAdminControl({env:{...f.env,TRIP_ADMIN_ENABLE_ALLOWLIST:'',TRIP_TOMTOM_ROUTING_ENABLED:'false',TRIP_TOLLS_ENABLED:'false'},publicDir:f.publicDir});
  const actual=revoked.getEnvironment();assert.equal(actual.env.TRIP_TOMTOM_ROUTING_ENABLED,'false');assert.equal(actual.env.TRIP_TOLLS_ENABLED,'false');revoked.markApplied(actual.revision);
  let session;
  const direct=async(endpoint,body)=>{
    let result,cookie;
    const req={url:endpoint,method:endpoint==='/api/admin/status'?'GET':'POST',headers:{host:'127.0.0.1',origin:'http://127.0.0.1','content-type':'application/json',...(session?{cookie:session.cookie,'x-miloroute-admin-csrf':session.csrf}:{})},socket:{remoteAddress:'127.0.0.1'}};
    await revoked.handle(req,{setHeader:(name,value)=>{if(name==='Set-Cookie')cookie=value.split(';')[0];}},{readBody:async()=>body,json:(status,value)=>{result={status,value,cookie};},fail:(status,code)=>{result={status,code};},snapshot:standardSnapshot});
    return result;
  };
  const login=await direct('/api/admin/login',{password:PASSWORD});session={cookie:login.cookie,csrf:login.value.csrfToken};
  const status=await direct('/api/admin/status');const row=status.value.providers.find(row=>row.id==='tolls');
  assert.equal(row.enabled,false);assert.equal(row.requestedEnabled,true);assert.equal(row.pending,false);assert.equal(row.toggleAllowed,true,'the owner can turn a held requested flag off');
  assert.equal((await direct('/api/admin/config',{revision:2,providerId:'tolls',enabled:true})).status,400);
  assert.equal((await direct('/api/admin/config',{revision:2,providerId:'tolls',enabled:false})).status,200);
});

test('optional managed meal key stays held without changing an already approved custom source',async t=>{
  const f=await fixture(t,{env:{TRIP_RESTAURANT_ENDPOINT:'https://licensed-source.example/interpreter',TRIP_RESTAURANT_FORMAT:'overpass',TRIP_RESTAURANTS_ENABLED:'true',TRIP_RESTAURANT_SOURCE_APPROVED:'true',TRIP_PROVIDER_BUDGET_FILE:'/private/test-ledger',TRIP_RESTAURANTS_DAILY_LIMIT:'10',TRIP_RESTAURANTS_MONTHLY_LIMIT:'20'},snapshot:()=>({...standardSnapshot(),capabilities:{restaurants:{enabled:true}}})}),s=await f.login();
  assert.equal((await config(f,s,{revision:0,providerId:'restaurants',values:{TRIP_OVERPASS_CH_KEY:'TEST_ONLY_OVERPASS_KEY'}})).status,200);
  const next=f.control.getEnvironment();assert.equal(next.env.TRIP_RESTAURANT_ENDPOINT,f.env.TRIP_RESTAURANT_ENDPOINT);assert.equal(next.env.TRIP_RESTAURANT_FORMAT,'overpass');assert.equal(next.env.TRIP_OVERPASS_CH_KEY,undefined);f.control.markApplied(next.revision);
  const status=await(await f.request('/api/admin/status',{session:s})).json(),row=status.providers.find(row=>row.id==='restaurants');
  assert.equal(row.sourceMode,'operator-managed');assert.equal(row.operational,true);assert.equal(row.credentials[0].required,false);assert.equal(row.credentials[0].present,false);assert.equal(row.credentials[0].savedPresent,true);assert.equal(row.pending,false);assert.equal(status.restartRequired,false);
  assert.ok(row.blockers.some(value=>value.includes('held')));
});

test('apply responds first, serializes settings, preserves sessions and records exact applied snapshot',async t=>{
  const entered=deferred(),release=deferred();const f=await fixture(t,{apply:async(candidate,controller)=>{entered.resolve(candidate);await release.promise;controller.markApplied(candidate.revision);}}),s=await f.login();
  assert.equal((await config(f,s,{revision:0,providerId:'geography',enabled:false})).status,200);
  const response=await f.request('/api/admin/apply',{method:'POST',session:s,body:{revision:1}});assert.equal(response.status,202);
  const candidate=await entered.promise;assert.equal(candidate.env.TRIP_GEOGRAPHY_ENABLED,'false');
  assert.equal((await config(f,s,{revision:1,providerId:'geography',enabled:true})).status,409);
  assert.equal((await f.request('/api/admin/apply',{method:'POST',session:s,body:{revision:1}})).status,409);
  release.resolve();await new Promise(resolve=>setImmediate(resolve));
  const status=await(await f.request('/api/admin/status',{session:s})).json();assert.equal(status.appliedRevision,1);assert.equal(status.restartRequired,false);assert.equal(status.providers.find(row=>row.id==='geography').enabled,false);
  assert.equal((await(await f.request('/api/admin/session',{session:s})).json()).authenticated,true);
  assert.equal((await config(f,s,{revision:1,providerId:'geography',enabled:true})).status,200);
  f.control.markApplied(1);assert.equal((await(await f.request('/api/admin/status',{session:s})).json()).restartRequired,true,'rollback can mark an older captured revision');
});

test('apply without supported runtime callback reports operator restart; failed apply keeps settings pending',async t=>{
  const f=await fixture(t),s=await f.login();assert.equal((await f.request('/api/admin/apply',{method:'POST',session:s,body:{revision:0}})).status,409);
  const failed=await fixture(t,{apply:async()=>{throw Error('PRIVATE_SUPPLIER_FAILURE');}}),owner=await failed.login();
  await config(failed,owner,{revision:0,providerId:'geography',enabled:false});
  assert.equal((await failed.request('/api/admin/apply',{method:'POST',session:owner,body:{revision:1}})).status,202);
  await new Promise(resolve=>setImmediate(resolve));
  const status=await(await failed.request('/api/admin/status',{session:owner})).json();assert.equal(status.restartRequired,true);assert.equal(status.applying,false);assert.equal(JSON.stringify(status).includes('PRIVATE_SUPPLIER_FAILURE'),false);
});

test('status occupancy stays bounded while its physical snapshot is pending',async t=>{
  const held=deferred(),entered=deferred();const f=await fixture(t,{snapshot:()=>{entered.resolve();return held.promise;}}),s=await f.login();
  t.after(()=>held.resolve(standardSnapshot()));
  const first=f.request('/api/admin/status',{session:s});await entered.promise;
  assert.equal((await f.request('/api/admin/status',{session:s})).status,503);assert.equal(f.counts().snapshotCalls,1);
  held.resolve(standardSnapshot());assert.equal((await first).status,200);
});

test('configuration, status and apply retain spent provider and Google ledgers byte-for-byte',async t=>{
  const f=await fixture(t),privateDir=path.join(f.root,'ledger');await mkdir(privateDir,{mode:0o700});
  const budgetFile=path.join(privateDir,'budget.json'),googleFile=path.join(privateDir,'google.json');
  assert.equal(await initializeProviderBudget(budgetFile,{fairness:true}),true);assert.equal(await initializeGoogleVenueAdmissions(googleFile,{publicDir:f.publicDir}),true);
  const budget=createProviderBudget({env:{TRIP_PROVIDER_BUDGET_FILE:budgetFile,TRIP_ROUTING_DAILY_LIMIT:'10',TRIP_ROUTING_MONTHLY_LIMIT:'20'}}),google=createGoogleVenueAdmissions({env:{TRIP_GOOGLE_VENUE_ADMISSION_FILE:googleFile,TRIP_GOOGLE_VENUE_DAILY_LIMIT:'10',TRIP_GOOGLE_VENUE_MONTHLY_LIMIT:'20',TRIP_GOOGLE_VENUE_PRINCIPAL_DAILY_LIMIT:'4'},publicDir:f.publicDir});
  assert.equal(await budget.reserve('routing',{principal:'TEST_ONLY'}),true);assert.equal(await google.reserve({principal:'TEST_ONLY'}),true);
  const before=[await readFile(budgetFile,'utf8'),await readFile(googleFile,'utf8')],s=await f.login();
  await config(f,s,{revision:0,providerId:'hotels',values:{TRIP_LITEAPI_ENV:'sandbox',TRIP_LITEAPI_KEY:KEY}});
  await f.request('/api/admin/status',{session:s});const candidate=f.control.getEnvironment();f.control.markApplied(candidate.revision);
  assert.deepEqual([await readFile(budgetFile,'utf8'),await readFile(googleFile,'utf8')],before);await budget.close();await google.close();
});

test('CLI generated owner password stays private and existing bootstrap is never replaced',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'miloroute-admin-cli-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const stateDir=path.join(root,'admin'),passwordFile=path.join(root,'owner-password');
  const run=()=>spawnSync(process.execPath,['scripts/admin-setup.mjs','--state-dir',stateDir,'--generate','--password-file',passwordFile],{cwd:process.cwd(),encoding:'utf8'});
  const first=run();assert.equal(first.status,0,first.stderr);const password=(await readFile(passwordFile,'utf8')).trim();assert.equal(password.length,43);assert.equal((await lstat(passwordFile)).mode&0o777,0o600);assert.equal((first.stdout+first.stderr).includes(password),false);
  const auth=await readFile(path.join(stateDir,'auth.json'),'utf8'),second=run();assert.equal(second.status,1);assert.equal(await readFile(path.join(stateDir,'auth.json'),'utf8'),auth);assert.equal((second.stdout+second.stderr).includes(password),false);
});

test('owner can raise the local directory budget without enabling motorway calls; previous settings remain readable after switching sources',async t=>{
  const f=await fixture(t,{env:{TRIP_RESTAURANT_GEOPACKAGE:'/private/restaurant.gpkg',TRIP_RESTAURANT_FORMAT:'geodatamine-france',
    TRIP_RESTAURANT_SOURCE_APPROVED:'true',TRIP_ADMIN_ENABLE_ALLOWLIST:'restaurants',TRIP_PROVIDER_BUDGET_FILE:'/private/test-ledger'}});
  const session=await f.login();
  assert.equal((await config(f,session,{revision:0,providerId:'restaurants',enabled:true,limits:{daily:500,monthly:2000}})).status,200);
  const local=f.control.getEnvironment();assert.equal(local.env.TRIP_RESTAURANTS_DAILY_LIMIT,'500');
  assert.equal(local.env.TRIP_MOTORWAY_AREAS_ENABLED,'false');
  const active=await createAdminControl({env:{...f.env,TRIP_RESTAURANT_FORMAT:'overpass',TRIP_RESTAURANT_ENDPOINT:'https://approved.example/query'},publicDir:f.publicDir});
  assert.equal(active.getEnvironment().env.TRIP_RESTAURANTS_DAILY_LIMIT,'38');
  const network=await fixture(t),other=await network.login();
  assert.equal((await config(network,other,{revision:0,providerId:'restaurants',limits:{daily:39,monthly:100}})).status,400);
});
