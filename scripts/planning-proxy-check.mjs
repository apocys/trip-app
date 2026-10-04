/** Actual cached Caddy -> read-only current createApp deadline acceptance.
 * Run only after source freeze: node scripts/planning-proxy-check.mjs
 * No image pulls, host ports, live providers, credentials or production claims.
 * Reports remain in ignored work/planning-proxy; historical proxy artifacts stay intact. */
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),output=path.join(root,'work/planning-proxy');
const configPath=path.join(root,'deployment/Caddyfile'),fixture='scripts/fixtures/planning-proxy-app.mjs';
const appImage=process.env.PLANNING_PROXY_APP_IMAGE??'miloroute:charging-comparison-verification',caddyImage=process.env.PLANNING_PROXY_CADDY_IMAGE??'caddy:2-alpine';
const owner=randomUUID(),prefix=`miloroute-planning-${owner.slice(0,8)}`,network=`${prefix}-net`,app=`${prefix}-app`,proxy=`${prefix}-caddy`,owned=[];
const labelName='miloroute.planning-proxy-owner',label=['--label',`${labelName}=${owner}`],checks=[];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:60000,maxBuffer:1024*1024,stdio:['pipe','pipe','pipe']}).trim();
const exec=promisify(execFile);
const report=/** @type {any} */({status:'fail',testOnly:true,checkedAt:new Date().toISOString(),scope:'actual-Caddy-current-default-HTTP-deadline-and-late-private-road-publication',httpDeadlineMs:28000,proxyHeaderTimeoutMs:35000,clientTimeoutMs:45000,syntheticSupplierHoldMs:37000,checks,externalProvidersVerified:false,tlsVerified:false,productionDeployment:false});
await mkdir(output,{recursive:true});
const save=()=>writeFile(path.join(output,'verification.json'),JSON.stringify(report,null,2)+'\n');
await save();
async function sourceHashes() {
 const files=['package.json','deployment/Caddyfile',fixture,'scripts/planning-proxy-check.mjs'];
 async function scan(directory) {for(const entry of await readdir(path.join(root,directory),{withFileTypes:true})){const name=path.posix.join(directory,entry.name);if(entry.isDirectory())await scan(name);else if(entry.isFile())files.push(name);}}
 for(const directory of ['server','shared','public'])await scan(directory);
 return Object.fromEntries(await Promise.all(files.sort().map(async file=>[file,hash(await readFile(path.join(root,file)))])));
}
const clientCode=`import http from 'node:http';import {readFileSync} from 'node:fs';
const {target,input,method}=JSON.parse(readFileSync(0,'utf8')),body=input===undefined?undefined:JSON.stringify(input),start=performance.now();
const req=http.request({hostname:'proxy',port:8080,path:target,method,headers:body===undefined?{}:{'content-type':'application/json','content-length':Buffer.byteLength(body)}},res=>{const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>console.log(JSON.stringify({status:res.statusCode,headers:res.headers,text:Buffer.concat(chunks).toString('utf8'),elapsedMs:Math.round(performance.now()-start),complete:res.complete})));});
const timer=setTimeout(()=>req.destroy(new Error('TEST ONLY 45s client deadline.')),45000);req.on('close',()=>clearTimeout(timer));req.on('error',error=>{console.error(error.message);process.exitCode=1;});req.end(body);`;
async function request(target,input,method=input===undefined?'GET':'POST') {
 const child=execFile('docker',['exec','-i',app,'node','--input-type=module','-e',clientCode],{encoding:'utf8',timeout:50000,maxBuffer:1024*1024});
 child.stdin.end(JSON.stringify({target,input,method}));
 const result=await /** @type {Promise<string>} */(new Promise((resolve,reject)=>{child.on('error',reject);let stdout='',stderr='';child.stdout.on('data',chunk=>stdout+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);child.on('close',code=>code===0?resolve(stdout):reject(new Error(`Local Docker client failed (${code}): ${stderr}`)));}));
 return JSON.parse(result);
}
async function counters(){const result=await request('/__planning-proxy/report');assert.equal(result.status,200);return JSON.parse(result.text);}
async function check(name,run){checks.push({name,status:'pass',evidence:await run()});}
try {
 const config=await readFile(configPath,'utf8');assert.match(config,/response_header_timeout 35s/);
 assert.match(await readFile(path.join(root,'server/app.mjs'),'utf8'),/httpDeadlineMs\s*=\s*28000/);
 report.sourceHashesBefore=await sourceHashes();await writeFile(path.join(output,'source-before.json'),JSON.stringify(report.sourceHashesBefore,null,2)+'\n');
 report.caddyConfigSha256=hash(config);report.appImageId=docker('image','inspect',appImage,'--format','{{.Id}}');report.caddyImageId=docker('image','inspect',caddyImage,'--format','{{.Id}}');
 report.caddyVersion=docker('run','--rm','--pull=never','--network=none',caddyImage,'caddy','version');
 docker('network','create','--internal',...label,network);owned.push({kind:'network',name:network});
 const mounts=['public','shared','server','package.json',fixture].flatMap(file=>['--mount',`type=bind,src=${path.join(root,file)},dst=/app/${file},readonly`]);
 owned.push({kind:'container',name:app});docker('run','-d','--pull=never','--name',app,...label,'--network',network,'--network-alias','app','--read-only','--cap-drop=ALL','--security-opt','no-new-privileges','--user','1000:1000','--workdir','/app',...mounts,'--entrypoint','node',appImage,fixture);
 owned.push({kind:'container',name:proxy});docker('run','-d','--pull=never','--name',proxy,...label,'--network',network,'--network-alias','proxy','--read-only','--cap-drop=ALL','--security-opt','no-new-privileges','--user','1000:1000','--tmpfs','/tmp:rw,nosuid,exec,size=64m,uid=1000,gid=1000','--tmpfs','/data:rw,nosuid,noexec,size=16m,uid=1000,gid=1000','--tmpfs','/config:rw,nosuid,noexec,size=4m,uid=1000,gid=1000','--mount',`type=bind,src=${configPath},dst=/etc/caddy/Caddyfile,readonly`,'-e','APP_DOMAIN=http://:8080','-e','ACME_EMAIL=fixture@example.invalid','--entrypoint','/bin/sh',caddyImage,'-c','cp /usr/bin/caddy /tmp/caddy && exec /tmp/caddy run --config /etc/caddy/Caddyfile --adapter caddyfile');
 let ready=false;for(let attempt=0;attempt<30;attempt++){try{if((await request('/api/health')).status===200){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,100));}assert.equal(ready,true,'Caddy must reach current createApp');
 const binary=()=>({image:docker('exec',proxy,'sha256sum','/usr/bin/caddy').split(' ')[0],runtime:docker('exec',proxy,'sha256sum','/tmp/caddy').split(' ')[0]});
 report.caddyBinaryHashesBefore=binary();assert.equal(report.caddyBinaryHashesBefore.image,report.caddyBinaryHashesBefore.runtime);
 const baseline=await counters();assert.equal(baseline.uid,1000);assert.equal(baseline.routeCalls,0);assert.equal(baseline.registrationCalls,0);assert.equal(baseline.seededRoads,99);report.nodeVersion=baseline.nodeVersion;
 const inputResponse=await request('/__planning-proxy/input');assert.equal(inputResponse.status,200);
 await check('connected application 504 arrives before the unchanged 35s proxy timeout',async()=>{
  const response=await request('/api/route',JSON.parse(inputResponse.text));await writeFile(path.join(output,'deadline-response.json'),JSON.stringify(response,null,2)+'\n');
  assert.equal(response.status,504);assert.equal(response.complete,true);assert.equal(JSON.parse(response.text).error.code,'PLANNING_DEADLINE');assert.equal(response.headers['cache-control'],'no-store');assert.equal(response.headers['x-content-type-options'],'nosniff');assert.ok(response.elapsedMs>=26000&&response.elapsedMs<35000,`deadline elapsed ${response.elapsedMs}ms`);
  const value=await counters();assert.equal(value.routeCalls,1);assert.equal(value.routeReturned,false);assert.equal(value.routeAborted,true);assert.equal(value.registrationCalls,0);assert.equal(value.externalProviderAttempts,0);return {httpStatus:504,errorCode:'PLANNING_DEADLINE',elapsedMs:response.elapsedMs,connectedComplete:true,fixture:value};
 });
 await check('late synthetic route finishes after proxy timeout and publishes no private authority',async()=>{
  const limit=performance.now()+17000;let value=await counters();while(!value.routeReturned&&performance.now()<limit){await new Promise(resolve=>setTimeout(resolve,250));value=await counters();}
  assert.equal(value.routeReturned,true);assert.ok(value.routeElapsedMs>=35000);assert.equal(value.registrationCalls,0);assert.equal(value.externalProviderAttempts,0);await writeFile(path.join(output,'late-fixture-report.json'),JSON.stringify(value,null,2)+'\n');return value;
 });
 await check('remaining private road slot and previous authority survive the late supplier reply',async()=>{
  const response=await request('/__planning-proxy/capacity',{},'POST');assert.equal(response.status,200);const value=JSON.parse(response.text);assert.equal(value.finalSlotAccepted,true);assert.equal(value.overflowRejected,true);assert.equal(value.originalRoadValid,true);assert.equal(value.registrationCalls,2);assert.equal(value.externalProviderAttempts,0);return value;
 });
 for(const name of [app,proxy]){const value=JSON.parse(docker('inspect',name))[0];assert.equal(value.HostConfig.ReadonlyRootfs,true);assert.deepEqual(value.HostConfig.CapDrop,['ALL']);assert.equal(value.Config.User,'1000:1000');assert.deepEqual(value.HostConfig.PortBindings??{},{});}
 assert.equal(JSON.parse(docker('network','inspect',network))[0].Internal,true);
 report.caddyBinaryHashesAfter=binary();assert.deepEqual(report.caddyBinaryHashesAfter,report.caddyBinaryHashesBefore);report.sourceHashesAfter=await sourceHashes();assert.deepEqual(report.sourceHashesAfter,report.sourceHashesBefore,'Read-only current source must remain frozen throughout acceptance');
 assert.equal(hash(await readFile(configPath)),report.caddyConfigSha256);report.status='pass';
}catch(error){report.failure={name:error.name,message:error.message};process.exitCode=1;}
finally {
 for(const resource of owned.filter(row=>row.kind==='container')){try{const {stdout,stderr}=await exec('docker',['logs',resource.name],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024});await writeFile(path.join(output,resource.name===app?'app.log':'caddy.log'),stdout+stderr);}catch(error){report.logCollectionFailure=error.message;}}
 const cleanup=[];
 for(const resource of owned.reverse()) {
  try{const actual=docker(resource.kind==='network'?'network':'container','inspect',resource.name,'--format',resource.kind==='network'?`{{index .Labels "${labelName}"}}`:`{{index .Config.Labels "${labelName}"}}`);if(actual!==owner)throw new Error('Refusing to remove resource without exact owner label.');docker(resource.kind==='network'?'network':'container','rm',...(resource.kind==='container'?['-f']:[]),resource.name);cleanup.push({kind:resource.kind,removed:true});}
  catch(error){cleanup.push({kind:resource.kind,removed:false,message:error.message});report.status='fail';process.exitCode=1;}
 }
 report.cleanup=cleanup;report.checkCount=checks.length;await save();console.log(JSON.stringify({status:report.status,checkCount:report.checkCount,report:path.join(output,'verification.json'),failure:report.failure??null,cleanup}));
}
