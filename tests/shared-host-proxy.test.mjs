import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,chmod,symlink,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateManagedRoute,classifyRoutes,reconcileProxy,managedEnabled,loopbackJson,MANAGED_HOST} from '../scripts/shared-host-proxy.mjs';

const route=JSON.parse(await readFile(new URL('../deployment/shared-host/caddy-route.json',import.meta.url),'utf8'));
const healthy={status:200,json:{status:'ok',schemaVersion:1,scope:'process-liveness'}};
const etag='"/config/apps/http/servers/srv0/routes 1234abcd"';
const other={match:[{host:['other.example']}],handle:[{handler:'static_response',body:'other'}]};
function fake({routes=[other],etagValue=etag,mutationStatus=200,health=healthy,after,listen=[':443'],onRead,identityStatus=404}={}){
 const calls=[];let written=false;
 return{calls,request:async input=>{
  calls.push(input);
  if(input.port===34193)return health;
  if(input.pathname.endsWith('/listen'))return{status:200,json:listen};
  if(input.pathname.startsWith('/id/'))return{status:identityStatus,json:null};
  if(input.method==='PUT'){written=true;return{status:mutationStatus,json:null};}
  onRead?.();return{status:200,json:written?(after??[route,...routes]):routes,etag:etagValue};
 }};
}
test('reviewed route is exact-host, uses the owned id and rejects any body change',()=>{
 assert.equal(validateManagedRoute(route),route);const altered=structuredClone(route);altered.terminal=false;
 assert.throws(()=>validateManagedRoute(altered),/reviewed/);
 assert.equal(classifyRoutes([other],route),'absent');assert.equal(classifyRoutes([route,other],route),'present');
});
test('owned subroute consumes errors with static no-store responses and preserves unrelated original statuses',()=>{
 assert.equal(route.errors,undefined,'error handling must remain inside the owned route, not a shared server');
 const errors=route.handle[0].errors.routes;assert.equal(errors.length,2);
 assert.equal(errors[0].match[0].expression,"{http.error.status_code} == 413 || ({http.error.status_code} == 502 && {http.error.message}.endsWith(': HTTP 413: http: request body too large'))");
 assert.equal(JSON.parse(errors[0].handle[0].body).error.code,'BODY_TOO_LARGE');assert.equal(JSON.parse(errors[1].handle[0].body).error.code,'SERVICE_UNAVAILABLE');
 assert.equal(errors[0].handle[0].status_code,413);assert.equal(errors[1].handle[0].status_code,'{http.error.status_code}');assert.equal(errors[1].match,undefined);
 for(const branch of errors){const response=branch.handle[0];assert.equal(branch.terminal,true);assert.equal(response.handler,'static_response');assert.deepEqual(response.headers['Cache-Control'],['no-store']);assert.deepEqual(response.headers['Content-Type'],['application/json; charset=utf-8']);assert.equal(response.body.includes('{http.'),false);assert.deepEqual(Object.keys(JSON.parse(response.body).error),['code','message']);}
 const unsafe=structuredClone(route);unsafe.handle[0].errors.routes[1].handle[0].body='{http.error.message}';assert.throws(()=>validateManagedRoute(unsafe),/reviewed/);
});
test('one scoped CAS insertion preserves every pre-existing route and verifies its full identity',async()=>{
 const f=fake(),result=await reconcileProxy({route,enabled:async()=>true,request:f.request});
 assert.equal(result.status,'inserted');assert.equal(result.productionDurable,false);
 const writes=f.calls.filter(item=>item.method==='PUT');assert.equal(writes.length,1);
 assert.deepEqual(writes[0],{port:2019,pathname:'/config/apps/http/servers/srv0/routes/0',method:'PUT',body:route,etag});
 assert.equal(f.calls.some(item=>item.pathname==='/load'||item.pathname==='/config/'),false);
});
test('an existing identical owned route is accepted without a mutation',async()=>{
 const f=fake({routes:[route,other]});assert.equal((await reconcileProxy({route,enabled:async()=>true,request:f.request})).status,'present');
 assert.equal(f.calls.some(item=>item.method==='PUT'),false);
});
test('conflicting host, wildcard, duplicate owned id and altered owned route fail closed',async()=>{
 for(const conflict of [{match:[{host:[MANAGED_HOST]}]},{match:[{host:['*.spawnkit.ai']}]},{match:[{host:['*']}]},{'@id':route['@id']},[route,route]]){
  const routes=Array.isArray(conflict)?conflict:[conflict],f=fake({routes});
  assert.equal((await reconcileProxy({route,enabled:async()=>true,request:f.request})).status,'conflict');
  assert.equal(f.calls.some(item=>item.method==='PUT'),false);
 }
});
test('owned id outside the managed route array is a conflict before mutation',async()=>{
 const f=fake({identityStatus:200});assert.equal((await reconcileProxy({route,enabled:async()=>true,request:f.request})).status,'conflict');assert.equal(f.calls.some(item=>item.method==='PUT'),false);
});
test('missing ETAG, unexpected listener and unhealthy app never cause a proxy write',async()=>{
 for(const[options,status]of[[{etagValue:null},'missing-etag'],[{listen:[':80']},'unexpected-server'],[{health:{status:200,json:{status:'ok'}}},'app-unhealthy']]){
  const f=fake(options);assert.equal((await reconcileProxy({route,enabled:async()=>true,request:f.request})).status,status);assert.equal(f.calls.some(item=>item.method==='PUT'),false);
 }
});
test('disable flag before start or while reading the scope prevents reinsertion',async()=>{
 let enabled=false;const first=fake();assert.equal((await reconcileProxy({route,enabled:async()=>enabled,request:first.request})).status,'disabled');assert.equal(first.calls.length,0);
 enabled=true;const second=fake({onRead:()=>{enabled=false;}});assert.equal((await reconcileProxy({route,enabled:async()=>enabled,request:second.request})).status,'disabled');assert.equal(second.calls.some(item=>item.method==='PUT'),false);
});
test('HTTP412 causes one write only, no blind retry or whole-array overwrite',async()=>{
 const f=fake({mutationStatus:412});assert.equal((await reconcileProxy({route,enabled:async()=>true,request:f.request})).status,'concurrent-change');assert.equal(f.calls.filter(item=>item.method==='PUT').length,1);
});
test('post-insertion mismatch is reported and never rolled back across other deployments',async()=>{
 const f=fake({after:[other]});assert.equal((await reconcileProxy({route,enabled:async()=>true,request:f.request})).status,'verification-failed');
 assert.equal(f.calls.some(item=>item.method==='DELETE'||item.method==='PATCH'),false);
 const changed=fake({after:[route,other,{match:[{host:['new.example']}]}]});assert.equal((await reconcileProxy({route,enabled:async()=>true,request:changed.request})).status,'inserted-concurrent-change');
});
test('managed enable flag defaults off, requires owned0600 regular file and exact marker',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'miloroute-proxy-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(path.join(root,'shared'));
 assert.equal(await managedEnabled(root),false);const filename=path.join(root,'shared/managed.enabled');await writeFile(filename,'miloroute-staging-v1\n',{mode:0o600});assert.equal(await managedEnabled(root),true);
 await chmod(filename,0o644);await assert.rejects(()=>managedEnabled(root),/private/);await chmod(filename,0o600);await writeFile(filename,'true');assert.equal(await managedEnabled(root),false);
 await rm(filename);await symlink('/etc/hosts',filename);await assert.rejects(()=>managedEnabled(root),/private/);
});
test('proxy symlink CLI emits a structured disabled receipt without accessing the admin API',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'miloroute-proxy-cli-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(path.join(root,'shared'));
 const alias=path.join(root,'proxy-cli.mjs');await symlink(fileURLToPath(new URL('../scripts/shared-host-proxy.mjs',import.meta.url)),alias);
 const result=JSON.parse(execFileSync(process.execPath,[alias,root],{encoding:'utf8'}));assert.equal(result.status,'disabled');assert.equal(result.productionDurable,false);
});
test('fixed-loopback HTTP client reads Caddy2.6 ETag trailers and preserves If-Match',async t=>{
 let connections=0;
 const server=http.createServer((request,response)=>{assert.equal(request.url,'/test');assert.equal(request.headers['if-match'],etag);assert.equal(request.headers.connection,'close');response.writeHead(200,{'Content-Type':'application/json','Trailer':'ETag'});response.write('{"ok":true}');response.addTrailers({'ETag':etag});response.end();});server.on('connection',()=>connections++);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const requestImpl=(options,callback)=>{assert.equal(options.agent,false);return http.request({...options,port:server.address().port},callback);};
 const result=await loopbackJson({port:2019,pathname:'/test',etag},{requestImpl});assert.equal(result.status,200);assert.equal(result.etag,etag);assert.deepEqual(result.json,{ok:true});
 await loopbackJson({port:2019,pathname:'/test',etag},{requestImpl});assert.equal(connections,2,'admin requests must not reuse sockets that Caddy closes during reload');
});
test('HTTP client rejects alternate ports before contacting them',async()=>{await assert.rejects(()=>loopbackJson({port:2020,pathname:'/'}),/Invalid/);});
test('HTTP metadata is bounded by deadline and bytes, including a response that never ends',async t=>{
 const server=http.createServer((request,response)=>{if(request.url==='/large')response.end('x'.repeat(512*1024+1));else{response.writeHead(200);response.write('{');}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const requestImpl=(options,callback)=>http.request({...options,port:server.address().port},callback);
 await assert.rejects(()=>loopbackJson({port:2019,pathname:'/large'},{requestImpl}),/bound/);
 await assert.rejects(()=>loopbackJson({port:2019,pathname:'/never',timeoutMs:30},{requestImpl}),/timed out/);
});
