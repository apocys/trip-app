/** Actual Caddy -> current production createApp boundary verification.
 * Run: node scripts/proxy-boundary-check.mjs
 * Uses ONLY cached images (--pull=never), a private disposable Docker network,
 * read-only source mounts and TEST ONLY adapters. No live accounts or TLS bypass.
 * PROXY_BOUNDARY_PHASE=red writes the pre-fix proof; default green runs all checks.
 * PROXY_BOUNDARY_BASELINE=HEAD mounts a recorded git baseline only for RED.
 * Reports: docs/assets/proxy-boundary-{red,green,verification}.json. No inputs recorded.
 * HTTP inside an internal Docker network is intentional: this tests proxy/body/security
 * boundaries, not public DNS/ACME/TLS issuance or production capacity. */
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {isIP} from 'node:net';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),phase=process.env.PROXY_BOUNDARY_PHASE??'green';
if(!['red','green'].includes(phase))throw new Error('Use only red or green verification phase.');
const reportOutput=process.env.PROXY_BOUNDARY_OUTPUT_DIR?path.resolve(process.env.PROXY_BOUNDARY_OUTPUT_DIR):null;
const reportFiles=[`docs/assets/proxy-boundary-${phase}.json`,'docs/assets/proxy-boundary-verification.json'];
const saveReport=async report=>{await mkdir(reportOutput??path.join(root,'docs/assets'),{recursive:true});for(const file of reportFiles)await writeFile(reportOutput?path.join(reportOutput,path.basename(file)):path.join(root,file),JSON.stringify(report,null,2)+'\n');};
// Clear previous PASS before preflight, so an unavailable image/source cannot
// leave stale verification behind. Docker failures never trigger image pulls.
await saveReport({status:'fail',phase,testOnly:true,reason:'verification-in-progress',checkedAt:new Date().toISOString()});
const appImage=process.env.PROXY_BOUNDARY_APP_IMAGE??'miloroute:charging-comparison-verification',caddyImage=process.env.PROXY_BOUNDARY_CADDY_IMAGE??'caddy:2-alpine';
const owner=randomUUID(),prefix=`miloroute-proxy-${owner.slice(0,8)}`,network=`${prefix}-net`,app=`${prefix}-app`,proxy=`${prefix}-caddy`,reviewClient=`${prefix}-review-client`,owned=[];
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:60000,maxBuffer:1024*1024,stdio:['pipe','pipe','pipe']}).trim();
const imageId=image=>docker('image','inspect',image,'--format','{{.Id}}');
const label=['--label',`miloroute.proxy-boundary-owner=${owner}`],checks=[];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sourcePaths=['server/planning-operations.mjs','server/request-lifetime.mjs','public/trip-stops.mjs','public/trip-schedule.mjs','server/app.mjs','server/live-trip.mjs','server/itinerary-comparison.mjs','server/journey-trip.mjs','server/energy-trip.mjs','shared/journey-itinerary.mjs','shared/energy-itinerary.mjs','scripts/fixtures/proxy-boundary-app.mjs','scripts/proxy-boundary-check.mjs'];
const report=/** @type {any} */({status:'fail',phase,testOnly:true,checkedAt:new Date().toISOString(),checks,scope:'actual-Caddy-current-createApp-HTTP-boundaries-with-test-only-adapters',limits:{ordinaryBytes:16384,itineraryBytes:65536,reviewBytes:65536,searchBytes:262144},liveProvidersVerified:false,productionDeployment:false,tlsIssuanceVerified:false});
// Separate client process in the same internal network; app's fixture fetch
// prohibition stays active. No host port, Internet route or DNS/TLS change.
const clientCode=`import http from 'node:http';import {readFileSync} from 'node:fs';
const {target,body,method,headers,chunked,direct}=JSON.parse(readFileSync(0,'utf8')),payload=Buffer.from(body??''),options={hostname:direct?'app':'proxy',port:direct?4173:8080,path:target,method,headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...headers}};
if(body!==undefined&&!chunked)options.headers['content-length']=String(payload.length);
const req=http.request(options,res=>{const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>console.log(JSON.stringify({status:res.statusCode,headers:res.headers,text:Buffer.concat(chunks).toString('utf8')})));});
req.setTimeout(15000,()=>req.destroy(new Error('TEST ONLY proxy request timed out.')));req.on('error',()=>{process.exitCode=1;});
if(chunked){for(let offset=0;offset<payload.length;offset+=1024)req.write(payload.subarray(offset,offset+1024));req.end();}else req.end(body===undefined?undefined:payload);`;
async function request(target,body,{method='POST',headers={},chunked=false,direct=false,review=false}={}) {
 const output=execFileSync('docker',['exec','-i',review?reviewClient:app,'node','--input-type=module','-e',clientCode],{input:JSON.stringify({target,body,method,headers,chunked,direct}),encoding:'utf8',timeout:20000,maxBuffer:1024*1024,stdio:['pipe','pipe','pipe']});return JSON.parse(output);
}
const counters=async()=>{const response=await request('/__proxy-boundary-report',undefined,{method:'GET'});assert.equal(response.status,200);return JSON.parse(response.text);};
function errorLogSummary() {
 const result=spawnSync('docker',['logs',proxy],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024}),rows=`${result.stdout??''}${result.stderr??''}`.split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}}).filter(row=>row.level==='error');
 return {errorRows:rows.length,requestUriEmitted:rows.some(row=>typeof row.request?.uri==='string'),requestHeadersEmitted:rows.some(row=>row.request?.headers&&Object.keys(row.request.headers).length>0),fixturePaths:[...new Set(rows.map(row=>row.request?.uri).filter(uri=>typeof uri==='string'&&uri.startsWith('/api/')))],headerKeys:[...new Set(rows.flatMap(row=>Object.keys(row.request?.headers??{})))].sort()};
}
const fixedJson=(bytes,json='{}')=>{const body=json+' '.repeat(bytes-Buffer.byteLength(json));assert.equal(Buffer.byteLength(body),bytes);return body;};
const parse=response=>JSON.parse(response.text);
function secured(response,{noStore=true}={}) {
 assert.equal(response.headers['x-content-type-options'],'nosniff');assert.equal(response.headers['x-frame-options'],'DENY');assert.ok(String(response.headers['strict-transport-security']).split(',').every(value=>value.trim()==='max-age=31536000'));assert.match(String(response.headers['permissions-policy']),/geolocation=\(self\)/);assert.match(String(response.headers['content-security-policy']),/frame-ancestors 'none'/);if(noStore)assert.equal(response.headers['cache-control'],'no-store');
}
function overflowEvidence(response) {
 assert.equal(response.status,413);
 // Caddy's generic rejection is empty and contains no trip data. App JSON
 // errors retain their own strict security/no-store contract.
 if(response.text==='')return {responseOrigin:'proxy-generated',bodyBytes:0,cacheControl:response.headers['cache-control']??null};
 const value=parse(response);assert.equal(value.error.code,'BODY_TOO_LARGE');secured(response);
 return {responseOrigin:'app-generated',bodyBytes:Buffer.byteLength(response.text),cacheControl:response.headers['cache-control']};
}
async function check(name,operation) {const evidence=await operation();checks.push({name,status:'pass',...(evidence?{evidence}:{})});}
try {
 let configPath=path.join(root,'deployment/Caddyfile');
 if(process.env.PROXY_BOUNDARY_BASELINE!==undefined){assert.equal(phase,'red');assert.equal(process.env.PROXY_BOUNDARY_BASELINE,'HEAD');configPath=path.join(root,'docs/assets/proxy-boundary-baseline.Caddyfile');const baseline=execFileSync('git',['show','HEAD:deployment/Caddyfile'],{cwd:root});await writeFile(configPath,baseline);report.configOrigin='git:HEAD:deployment/Caddyfile';report.configRevision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();}else report.configOrigin='current-deployment/Caddyfile';
 report.caddyImageId=imageId(caddyImage);report.appImageId=imageId(appImage);report.caddyVersion=docker('run','--rm','--pull=never','--network=none',caddyImage,'caddy','version');report.caddyConfigSha256=hash(await readFile(configPath));report.sourceHashes=Object.fromEntries(await Promise.all(sourcePaths.map(async file=>[file,hash(await readFile(path.join(root,file)))])));
 owned.push({kind:'network',name:network});docker('network','create','--internal',...label,network);
 const mounts=['public','shared','server','package.json','scripts/fixtures/proxy-boundary-app.mjs'].flatMap(file=>['--mount',`type=bind,src=${path.join(root,file)},dst=/app/${file},readonly`]);
 owned.push({kind:'container',name:app});docker('run','-d','--pull=never','--name',app,...label,'--network',network,'--network-alias','app','--read-only','--cap-drop=ALL','--security-opt','no-new-privileges','--user','1000:1000','--workdir','/app',...mounts,'--entrypoint','node',appImage,'scripts/fixtures/proxy-boundary-app.mjs');
 // The official executable has bind-service file capabilities. A byte-identical
 // tmpfs copy avoids execve EPERM under cap-drop ALL without granting privileges.
 owned.push({kind:'container',name:proxy});docker('run','-d','--pull=never','--name',proxy,...label,'--network',network,'--network-alias','proxy','--read-only','--cap-drop=ALL','--security-opt','no-new-privileges','--user','1000:1000','--tmpfs','/tmp:rw,nosuid,exec,size=64m,uid=1000,gid=1000','--tmpfs','/data:rw,nosuid,noexec,size=16m,uid=1000,gid=1000','--tmpfs','/config:rw,nosuid,noexec,size=4m,uid=1000,gid=1000','--mount',`type=bind,src=${configPath},dst=/etc/caddy/Caddyfile,readonly`,'-e','APP_DOMAIN=http://:8080','-e','ACME_EMAIL=fixture@example.invalid','--entrypoint','/bin/sh',caddyImage,'-c','cp /usr/bin/caddy /tmp/caddy && exec /tmp/caddy run --config /etc/caddy/Caddyfile --adapter caddyfile');
 let ready=false;for(let attempt=0;attempt<15;attempt++){try{const response=await request('/api/health',undefined,{method:'GET'});if(response.status===200){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,100));}assert.equal(ready,true,'actual Caddy must reach the current app');
 const originalBinaryHash=docker('exec',proxy,'sha256sum','/usr/bin/caddy').split(' ')[0],runtimeBinaryHash=docker('exec',proxy,'sha256sum','/tmp/caddy').split(' ')[0];assert.equal(runtimeBinaryHash,originalBinaryHash);report.caddyBinarySha256=runtimeBinaryHash;
 owned.push({kind:'container',name:reviewClient});docker('run','-d','--pull=never','--name',reviewClient,...label,'--network',network,'--read-only','--cap-drop=ALL','--security-opt','no-new-privileges','--user','1000:1000','--entrypoint','node',appImage,'-e','setInterval(()=>{},1000)');
 const baseline=await counters();assert.equal(baseline.uid,1000);assert.match(baseline.nodeVersion,/^v22\./);report.nodeVersion=baseline.nodeVersion;
 const inputResponse=await request('/__proxy-boundary-input',undefined,{method:'GET'});assert.equal(inputResponse.status,200);const input=JSON.parse(inputResponse.text),body=JSON.stringify(input);assert.ok(Buffer.byteLength(body)>20000&&Buffer.byteLength(body)<65536);assert.ok(input.candidates.every(candidate=>Buffer.byteLength(JSON.stringify(candidate.journey))<=16384));
 report.validSelectedItineraryBytes=Buffer.byteLength(body);
 await check('direct current app accepts the valid three-itinerary baseline',async()=>{const response=await request('/api/itinerary-comparison',body,{direct:true}),value=parse(response);report.directBaseline={bytes:Buffer.byteLength(body),httpStatus:response.status,...(value.error?{errorCode:value.error.code,errorMessage:value.error.message}:{})};assert.equal(response.status,200,JSON.stringify(report.directBaseline));assert.equal(value.candidateContexts.length,3);secured(response);return report.directBaseline;});
 await check('valid three-itinerary body above 20k reaches real finite comparison with same-origin Host preserved',async()=>{const before=await counters(),response=await request('/api/itinerary-comparison',body,{headers:{origin:'http://proxy:8080'}});report.initialComparisonHttpStatus=response.status;report.initialComparisonAdapterInvocations=(await counters()).itinerary-before.itinerary;assert.equal(response.status,200,`actual Caddy returned ${response.status} for ${Buffer.byteLength(body)} bytes`);const value=parse(response);assert.equal(value.candidateContexts.length,3);assert.equal(value.totalTripCostCents,null);assert.equal(value.fullProductReady,false);assert.equal(value.recommendedPlanId,null);secured(response);assert.equal(report.initialComparisonAdapterInvocations,1);return {bytes:Buffer.byteLength(body),httpStatus:response.status,actualFiniteCandidates:3,sameOriginAccepted:true,preservedHstsValues:String(response.headers['strict-transport-security']).split(',').map(value=>value.trim())};});

 let reviewNumber=0;
 async function reviewScenario({direct=false}={}){
  const reviewInput=JSON.parse((await request('/__proxy-boundary-review-input',undefined,{method:'GET',review:true})).text);
  const time=`08:${String(reviewNumber++).padStart(2,'0')}`,startup=structuredClone(reviewInput.startup),context=structuredClone(reviewInput.context);startup.binding.schedule.departureTime=time;context.schedule.departureTime=time;startup.attemptId=randomUUID().replaceAll('-','');
  const started=await request('/api/planning-operations',JSON.stringify(startup),{direct,review:true});assert.equal(started.status,200,started.text);const headers={'X-Miloroute-Planning-Operation':parse(started).token};
  const comparison={mode:'roads-stays',candidates:[0,1,2].map(index=>({id:`test-review-candidate-${index}`,journey:{road:startup.root,context:structuredClone(context)},stays:[],tolls:'unknown'}))};
  const compared=await request('/api/itinerary-comparison',JSON.stringify(comparison),{headers,direct,review:true});assert.equal(compared.status,200,compared.text);assert.equal(parse(compared).candidateContexts.length,3);
  const packet={version:2,comparison,choices:[]},body=JSON.stringify(packet);assert.ok(Buffer.byteLength(body)>16384&&Buffer.byteLength(body)<65536);return {body,headers};
 }
 const directReview=await reviewScenario({direct:true});
 await check('direct current app accepts a genuine source-issued review packet above ordinary envelope',async()=>{const response=await request('/api/planning-reviews/register',directReview.body,{headers:directReview.headers,direct:true,review:true});assert.equal(response.status,200,response.text);assert.equal(parse(response).version,2);secured(response);report.reviewPacketBytes=Buffer.byteLength(directReview.body);return {bytes:report.reviewPacketBytes,httpStatus:200,sourceIssuedRoads:true,actualFiniteCandidates:3,transportPadding:false,hotelReplacement:false};});
 assert.equal((await request('/api/planning-operations/retire','{}',{headers:directReview.headers,direct:true,review:true})).status,204);
 const proxiedReview=await reviewScenario();
 await check('genuine private review registration above 16384 bytes reaches current app through Caddy',async()=>{const response=await request('/api/planning-reviews/register',proxiedReview.body,{headers:proxiedReview.headers,review:true});report.initialReviewHttpStatus=response.status;assert.equal(response.status,200,`Caddy review status ${response.status} for ${Buffer.byteLength(proxiedReview.body)} bytes`);assert.equal(parse(response).version,2);secured(response);return {bytes:Buffer.byteLength(proxiedReview.body),httpStatus:200,privateReviewIssued:true,transportPadding:false};});
 if(phase==='red')throw new Error('Expected pre-fix review reproduction is no longer RED; inspect the recorded configuration.');
 for(const chunked of [false,true]){
  const scenario=await reviewScenario();
  await check(`review register exact65536 ${chunked?'chunked':'content-length'} reaches private source validation`,async()=>{const response=await request('/api/planning-reviews/register',fixedJson(65536,scenario.body),{headers:scenario.headers,chunked,review:true});assert.equal(response.status,200,response.text);assert.equal(parse(response).version,2);secured(response);return {bytes:65536,httpStatus:200,chunked,transportWhitespacePadding:true,privateReviewIssued:true};});
  assert.equal((await request('/api/planning-operations/retire','{}',{headers:scenario.headers,review:true})).status,204);
 }
 for(const endpoint of ['register','prepare'])for(const chunked of [false,true]){
  await check(`review ${endpoint} exact65536 ${chunked?'chunked':'content-length'} parsed without altering operation authority`,async()=>{const response=await request(`/api/planning-reviews/${endpoint}`,fixedJson(65536),{headers:proxiedReview.headers,chunked,review:true});assert.equal(response.status,410,response.text);assert.equal(parse(response).error.code,'PLANNING_OPERATION');secured(response);return {bytes:65536,httpStatus:410,chunked,typedPrivateValidation:true,privateAuthorityForged:false};});
  await check(`review ${endpoint} overflow65537 ${chunked?'chunked':'content-length'} rejected`,async()=>{const response=await request(`/api/planning-reviews/${endpoint}`,fixedJson(65537),{headers:proxiedReview.headers,chunked,review:true});return {bytes:65537,httpStatus:413,chunked,...overflowEvidence(response)};});
 }
 for(const endpoint of ['register','prepare'])await check(`review ${endpoint} literal query retains envelope while Node rejects unsupported query`,async()=>{const response=await request(`/api/planning-reviews/${endpoint}?unsupported=1`,fixedJson(65536),{headers:proxiedReview.headers,review:true});assert.equal(response.status,400,response.text);assert.equal(parse(response).error.code,'PLANNING_OPERATION');secured(response);return {bytes:65536,httpStatus:400};});
 for(const endpoint of ['choice','use','discard','reconcile'])for(const chunked of [false,true])await check(`other review ${endpoint} retains ordinary16384 envelope ${chunked?'chunked':'content-length'}`,async()=>{return {bytes:16385,httpStatus:413,chunked,...overflowEvidence(await request(`/api/planning-reviews/${endpoint}`,fixedJson(16385),{chunked,review:true}))};});

 await check('ordinary JSON accepts exact 16384 bytes and reaches real service validation',async()=>{const before=await counters(),response=await request('/api/energy-trip',fixedJson(16384));assert.equal(response.status,400);assert.equal(parse(response).error.code,'INVALID_PROVIDER_REQUEST');secured(response);assert.equal((await counters()).energy,before.energy+1);return {bytes:16384,httpStatus:400,parsedAdapterInvocations:1};});
 await check('combined JSON accepts exact 65536 bytes through real comparison',async()=>{const before=await counters(),response=await request('/api/itinerary-comparison',fixedJson(65536,body));assert.equal(response.status,200);secured(response);assert.equal((await counters()).itinerary,before.itinerary+1);return {bytes:65536,httpStatus:200,whitespaceTransportPadding:true};});
 const searchInput=JSON.parse((await request('/__proxy-boundary-search-input',undefined,{method:'GET'})).text),searchBody=JSON.stringify(searchInput);
 await check('automatic search accepts exactly 262144 bytes and assesses all twenty-four source roads together',async()=>{const before=await counters(),response=await request('/api/itinerary-search',fixedJson(262144,searchBody)),value=parse(response);assert.equal(response.status,200);assert.equal(value.candidateContexts.length,24);assert.equal(value.search.exhaustive,true);assert.equal(value.recommendedPlanId,null);assert.equal((await counters()).search,before.search+1);secured(response);return {bytes:262144,httpStatus:200,actualFiniteCandidates:24,whitespaceTransportPadding:true};});
 for(const chunked of [false,true])await check(`automatic search overflow ${chunked?'chunked':'content-length'} is rejected before private assessment`,async()=>{const before=await counters(),response=await request('/api/itinerary-search',fixedJson(262145),{chunked}),rejection=overflowEvidence(response);assert.equal((await counters()).search,before.search);return {bytes:262145,httpStatus:413,chunked,adapterInvocations:0,...rejection};});
 for(const [target,bytes,key]of [['/api/energy-trip',16385,'energy'],['/api/itinerary-comparison',65537,'itinerary']])for(const chunked of [false,true])await check(`${key} ${bytes}-byte ${chunked?'chunked':'content-length'} overflow is 413 before adapter`,async()=>{const before=await counters(),response=await request(target,fixedJson(bytes),{chunked}),rejection=overflowEvidence(response);assert.equal((await counters())[key],before[key]);return {bytes,httpStatus:413,chunked,adapterInvocations:0,...rejection};});
 await check('unsupported method, query and content type remain rejected',async()=>{for(const row of [{target:'/api/itinerary-comparison',options:{method:'GET'},status:405},{target:'/api/itinerary-comparison?unsupported=1',options:{},status:400},{target:'/api/itinerary-comparison',options:{headers:{'content-type':'text/plain'}},status:415}]){const response=await request(row.target,'{}',row.options);assert.equal(response.status,row.status);secured(response);}return {statuses:[405,400,415]};});
 for(const target of [...['register','prepare'].flatMap(endpoint=>[`/api/planning%2dreviews/${endpoint}`,`/api%2Fplanning-reviews/${endpoint}`,`/API/planning-reviews/${endpoint}`,`/api//planning-reviews/${endpoint}`,`/api/planning-reviews/${endpoint}/`,`/api/planning-reviews/${endpoint}-suffix`,`/api/./planning-reviews/${endpoint}`]),'/api/itinerary%2dcomparison','/api%2Fitinerary-comparison','/API/itinerary-comparison','/api//itinerary-comparison','/api/itinerary-comparison/','/api/itinerary-comparison-suffix','/api/./itinerary-comparison','/api/itinerary%2dsearch','/api%2Fitinerary-search','/API/itinerary-search','/api//itinerary-search','/api/itinerary-search/','/api/itinerary-search-suffix','/api/./itinerary-search'])await check(`raw alias ${target} receives only the ordinary proxy envelope`,async()=>{const before=await counters(),atLimit=await request(target,fixedJson(16384));assert.equal(atLimit.status,200);assert.deepEqual(parse(atLimit),{testOnly:true,scope:'forced-raw-alias-body-reader',bytes:16384});const rejections=[];for(const chunked of [false,true])rejections.push(overflowEvidence(await request(target,fixedJson(16385),{chunked})));assert.equal((await counters()).itinerary,before.itinerary);return {fixtureOnlyReader:true,ordinaryBoundaryBytes:16384,overflowBytes:16385,overflowHttpStatus:413,chunkedAlsoChecked:true,noProductionAdapter:true,rejections};});
 await check('foreign origin and cross-site remain rejected before adapter',async()=>{const before=await counters();for(const headers of [{origin:'https://foreign.example'},{'sec-fetch-site':'cross-site'}]){const response=await request('/api/itinerary-comparison',body,{headers});assert.equal(response.status,403);secured(response);}assert.equal((await counters()).itinerary,before.itinerary);return {httpStatus:403,adapterInvocations:0};});
 await check('Caddy overwrites spoofed private rate-limit forwarding header',async()=>{const response=await request('/__proxy-boundary-report',undefined,{method:'GET',headers:{'X-Miloroute-Client-IP':'203.0.113.9'}}),value=JSON.parse(response.text);assert.equal(isIP(value.forwardedClientIp)>0,true);assert.notEqual(value.forwardedClientIp,'203.0.113.9');return {spoofedValueOverwritten:true};});
 await check('readiness remains unconfigured 503 and preserves production security',async()=>{const response=await request('/api/readiness',undefined,{method:'GET'});assert.equal(response.status,503);secured(response);const value=parse(response);assert.equal(value.fullProductReady,false);assert.equal(value.upstreamHealth,'not-probed');assert.equal(value.gates.configuredRouting,false);return {httpStatus:503,fullProductReady:false};});
 await check('actual app 60-per-minute rate guard survives the private proxy',async()=>{let response;for(let index=0;index<65;index++){response=await request('/api/itinerary-comparison',undefined,{method:'GET'});if(response.status===429)break;assert.equal(response.status,405);}assert.equal(response?.status,429);assert.equal(response.headers['retry-after'],'60');secured(response);return {httpStatus:429,retryAfterSeconds:60};});
 await check('fixture made zero external provider calls',async()=>{const value=await counters();assert.equal(value.externalProviderAttempts,0);return {externalProviderAttempts:0};});
 for(const name of [app,proxy,reviewClient]){const config=JSON.parse(docker('inspect',name))[0];assert.equal(config.HostConfig.ReadonlyRootfs,true);assert.deepEqual(config.HostConfig.CapDrop,['ALL']);assert.equal(config.Config.User,'1000:1000');}
 assert.equal(hash(await readFile(configPath)),report.caddyConfigSha256,'Caddy source changed during verification');
 for(const [file,expected]of Object.entries(report.sourceHashes))assert.equal(hash(await readFile(path.join(root,file))),expected,`Source changed during verification: ${file}`);
 report.caddyErrorLogs=errorLogSummary();
 report.status='pass';
}catch(error){report.failure={name:error.name,message:error.message};report.caddyErrorLogs=errorLogSummary();report.containerDiagnostics=owned.filter(resource=>resource.kind==='container').map(resource=>{try{return {role:resource.name===app?'app':resource.name===proxy?'caddy':'review-client',state:JSON.parse(docker('inspect',resource.name,'--format','{{json .State}}'))};}catch{return {role:resource.name===app?'app':resource.name===proxy?'caddy':'review-client',state:'unavailable'};}});process.exitCode=1;}
finally {
 const cleanup=[];
 for(const resource of owned.reverse()){
  try{const actual=docker(resource.kind==='network'?'network':'container','inspect',resource.name,'--format',resource.kind==='network'?'{{index .Labels "miloroute.proxy-boundary-owner"}}':'{{index .Config.Labels "miloroute.proxy-boundary-owner"}}');if(actual!==owner)throw new Error('Refusing to remove a resource without this exact owner label.');docker(resource.kind==='network'?'network':'container','rm',...(resource.kind==='container'?['-f']:[]),resource.name);cleanup.push({kind:resource.kind,removed:true});}catch(error){cleanup.push({kind:resource.kind,removed:false,message:error.message});report.status='fail';process.exitCode=1;}
 }
 report.cleanup=cleanup;report.checkCount=checks.length;await saveReport(report);console.log(JSON.stringify(report));
}
