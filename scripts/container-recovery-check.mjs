/** Local Docker acceptance only; no provider credentials, hosting or paid calls. */
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {writeFile,readFile,mkdir,mkdtemp} from 'node:fs/promises';
import {isReleaseSource,verifyStableSources} from './release-gate-lib.mjs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
const execute=promisify(execFile),root=process.cwd(),prefix='miloroute-recovery-'+Date.now(),volume=prefix+'-state',container=prefix+'-app',image=prefix+':candidate',checks=[];let base;
const nodeImage=process.env.QA_NODE_IMAGE;assert.ok(typeof nodeImage==='string'&&/^node@sha256:[a-f0-9]{64}$/.test(nodeImage),'Set QA_NODE_IMAGE to an audited official Node22 image digest; Docker must already be available.');
const outputParent=path.join(root,'work/container-recovery');await mkdir(outputParent,{recursive:true});const output=await mkdtemp(path.join(outputParent,'run-'));
async function sources(){const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(isReleaseSource);return Object.fromEntries(await Promise.all([...new Set(files)].sort().map(async file=>[file,hash(await readFile(path.join(root,file)))])));}
const sourceHashes=await sources();
const docker=async args=>(await execute('docker',args,{timeout:90000,maxBuffer:1024*1024})).stdout.trim();
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const pass=(name,evidence)=>{checks.push({name,result:'pass',evidence});console.log('PASS '+name);};
const module=code=>['node','--input-type=module','-e',code];
const scoped=['--read-only','--tmpfs','/tmp','--cap-drop','ALL','--security-opt','no-new-privileges','--mount',`type=volume,src=${volume},dst=/state`];
const ledger='/state/ledger/budget.json';
const env=['--env','TRIP_PROVIDER_BUDGET_FILE='+ledger,'--env','TRIP_HOTELS_DAILY_LIMIT=8','--env','TRIP_HOTELS_MONTHLY_LIMIT=8','--env','TRIP_GEOGRAPHY_ENABLED=false'];
async function oneshot(code){return docker(['run','--rm',...scoped,...env,'--entrypoint','node',image,'--input-type=module','-e',code]);}
async function start(){await docker(['run','--detach','--name',container,...scoped,...env,'--publish','127.0.0.1::4173',image]);const mapped=await docker(['port',container,'4173/tcp']);base='http://'+mapped;for(let i=0;i<80;i++){try{const r=await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)});if(r.status===200)return;}catch{}await wait(100);}throw Error('Container did not become live');}
async function remove(){await docker(['rm',container]);}
async function counters(){return JSON.parse(await oneshot("import{readFile}from'node:fs/promises';let b=JSON.parse(await readFile('/state/ledger/budget.json'));console.log(JSON.stringify(b.providers.hotels));"));}
function hash(bytes){return createHash('sha256').update(bytes).digest('hex');}
let running=false;
try{
 await docker(['build','--build-arg','NODE_IMAGE='+nodeImage,'--tag',image,'--file','deployment/Dockerfile','.']);
 await docker(['volume','create',volume]);
 await docker(['run','--rm','--user','0:0','--mount',`type=volume,src=${volume},dst=/state`,'--entrypoint','node',image,'--input-type=module','-e',"import{mkdir,chown,chmod}from'node:fs/promises';await mkdir('/state/ledger',{mode:0o700});await chown('/state/ledger',1000,1000);await chmod('/state/ledger',0o700);"]);
 assert.equal(await oneshot('console.log(process.versions.node)'), '22.23.1','Actual container Node must match the accepted toolchain');
 const init=await oneshot("import{initializeProviderBudget,createProviderBudget}from'/app/server/provider-budget.mjs';if(!await initializeProviderBudget('/state/ledger/budget.json',{fairness:true}))throw Error('init');let b=createProviderBudget();for(let i=0;i<3;i++)if(!await b.reserve('hotels',{principal:'test-only-container'}))throw Error('reserve');await b.close();");
 const original=await counters();assert.equal(original.dailyUsed,3);assert.equal(original.monthlyUsed,3);
 await start();running=true;
 const health=await (await fetch(base+'/api/health')).json();assert.equal(health.productionReady,false);
 const readiness=await fetch(base+'/api/readiness');assert.equal(readiness.status,503);
 const providers=await (await fetch(base+'/api/providers')).json();assert.equal(providers.productionReady,false);assert.deepEqual(await counters(),original);
 const security=JSON.parse(await docker(['inspect',container]))[0];assert.equal(security.Config.User,'node');assert.equal(security.HostConfig.ReadonlyRootfs,true);assert.ok(security.HostConfig.CapDrop.includes('ALL'));assert.deepEqual(security.HostConfig.PortBindings['4173/tcp'].map(x=>x.HostIp),['127.0.0.1']);
 pass('Actual nonroot read-only container serves cheap liveness and unaccepted readiness','Real Docker image and persistent private volume; no supplier credentials or outbound provider calls.');
 await oneshot("import{copyFile,chmod}from'node:fs/promises';await copyFile('/state/ledger/budget.json','/state/ledger/backup.json');await chmod('/state/ledger/backup.json',0o600);");
 await docker(['kill','--signal','KILL',container]);const crashExit=await docker(['wait',container]);assert.equal(crashExit,'137');running=false;await remove();await start();running=true;assert.deepEqual(await counters(),original);
 pass('SIGKILL and restart preserve already-spent provider counters','Three durable reservations remain spent after an actual process crash; no new authority is fabricated.');
 await docker(['exec',container,...module("import{mkdir,writeFile}from'node:fs/promises';await mkdir('/state/ledger/budget.json.lock',{mode:0o700});await writeFile('/state/ledger/budget.json.lock/test-only','owned QA lock',{mode:0o600});")]);
 await wait(3000);const began=performance.now();let settled=false;
 const pending=fetch(base+'/api/providers',{signal:AbortSignal.timeout(6000)}).then(r=>r.status,e=>e.name).finally(()=>settled=true);await wait(200);assert.equal(settled,false,'Actual contended provider read must still be pending');
 const live=await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)});assert.equal(live.status,200);const drainStart=performance.now();await docker(['kill','--signal','TERM',container]);const terminal=await docker(['wait',container]);await pending;const drainMs=performance.now()-drainStart;assert.equal(terminal,'0');assert.ok(drainMs>=700,'Shutdown must wait for the actual tracked ledger read');running=false;assert.ok(settled);await remove();
 // Only this test's own synthetic lock is removed, with all application instances stopped.
 await oneshot("import{readFile,unlink,rmdir,copyFile,chmod}from'node:fs/promises';if(await readFile('/state/ledger/budget.json.lock/test-only','utf8')!=='owned QA lock')throw Error('not owned');await unlink('/state/ledger/budget.json.lock/test-only');await rmdir('/state/ledger/budget.json.lock');await copyFile('/state/ledger/backup.json','/state/ledger/budget.json');await chmod('/state/ledger/budget.json',0o600);");
 assert.deepEqual(await counters(),original);await start();running=true;assert.equal((await fetch(base+'/api/health')).status,200);
 pass('Contended public provider read, SIGTERM and stopped-instance restore are terminal','Liveness remains200 during real filesystem contention; SIGTERM exit0 after tracked work drains; exact own snapshot restore retains counters. Drain '+Math.round(drainMs)+'ms; observation '+Math.round(performance.now()-began)+'ms.');
 const imageInfo=JSON.parse(await docker(['image','inspect',image]))[0];
 verifyStableSources(sourceHashes,await sources());
 await writeFile(path.join(output,'container-receipt.json'),JSON.stringify({status:'pass',sourceHashes,verifiedSourceHashes:await sources(),nodeImage,checks,image:imageInfo.Id,imageTag:image,checkedAt:new Date().toISOString(),node:'22.23.1',supplierCalls:0,containerVerified:true,hostedVerified:false,productionReady:false,productionDeployed:false,scope:'Actual local Docker candidate image, private persistent ledger, crash/restart and stopped-instance restore. All captured source bytes remained unchanged; not hosted rollback/TLS/load proof.',deploymentHashes:Object.fromEntries(await Promise.all(['deployment/Dockerfile','deployment/Caddyfile','deployment/compose.yaml','deployment/compose.managed.yaml','deployment/.env.example','.dockerignore'].map(async f=>[f,hash(await readFile(f))]))),counters:original},null,2)+'\n');
 console.log('Container evidence: '+path.relative(root,output)+'/container-receipt.json');
}catch(error){await writeFile(path.join(output,'failure.json'),JSON.stringify({status:'fail',error:String(error),sourceHashes,checks},null,2)+'\n');throw error;}finally{
 if(running)await docker(['stop','--time','12',container]).catch(()=>{});
 await docker(['rm',container]).catch(()=>{});await docker(['volume','rm',volume]).catch(()=>{});
 await docker(['image','rm',image]).catch(()=>{});
}
