import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readlink,symlink,rm,stat,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {stageRelease,activateRelease,verifyRelease} from '../scripts/shared-host-release.mjs';
import {checkDeployment} from '../scripts/shared-host-check.mjs';

async function fixture(t){
 const temp=await mkdtemp(path.join(os.tmpdir(),'miloroute-host-'));t.after(()=>rm(temp,{recursive:true,force:true}));
 const source=path.join(temp,'source'),root=path.join(temp,'app');await mkdir(source);
 for(const folder of ['public','shared','server','scripts','deployment/shared-host'])await mkdir(path.join(source,folder),{recursive:true});
 for(const [name,content]of Object.entries({'package.json':'{}','public/index.html':'first','shared/example.mjs':'export const x=1;','server/index.mjs':'','scripts/init-provider-budget.mjs':'','scripts/init-google-venue-admissions.mjs':'','scripts/provider-preflight.mjs':'','scripts/shared-host-check.mjs':'','scripts/shared-host-release.mjs':'','scripts/shared-host-proxy.mjs':'','scripts/admin-setup.mjs':'','deployment/shared-host/caddy-route.json':'{}'}))await writeFile(path.join(source,name),content);
 await writeFile(path.join(source,'.env'),'DO_NOT_PACKAGE');return{source,root};
}
const commit='a'.repeat(40);
test('stage is allowlisted, fingerprinted and immutable; repeat stage is idempotent',async t=>{
 const{source,root}=await fixture(t),release=await stageRelease(source,root,commit);
 assert.equal((await verifyRelease(release.release)).runtimeSha256,release.runtimeSha256);
 assert.equal(Object.keys(release.files).some(name=>name.includes('.env')),false);
 assert.equal((await stat(path.join(root,'shared/state'))).mode&0o777,0o700);
 assert.equal((await stageRelease(source,root,commit)).id,release.id);
 await writeFile(path.join(release.release,'public/index.html'),'tampered');
 await assert.rejects(()=>verifyRelease(release.release),/fingerprint/);
});
test('activate and rollback preserve private ledgers and provider mappings byte for byte',async t=>{
 const{source,root}=await fixture(t),first=await stageRelease(source,root,commit);
 const budget=path.join(root,'shared/state/budget.json'),mapping=path.join(root,'shared/state/google-venue-mappings.json');
 await writeFile(budget,'{"usage":12}');await writeFile(mapping,'{"exact":"venue"}');
 await activateRelease(root,first.id);await writeFile(path.join(source,'public/index.html'),'second');
 const second=await stageRelease(source,root,'b'.repeat(40));await activateRelease(root,second.id);
 assert.equal(await readlink(path.join(root,'previous')),`releases/${first.id}`);
 await activateRelease(root,first.id);
 assert.equal(await readFile(budget,'utf8'),'{"usage":12}');assert.equal(await readFile(mapping,'utf8'),'{"exact":"venue"}');
 assert.equal(await readlink(path.join(root,'current')),`releases/${first.id}`);
});
test('new owner-panel release can activate over and roll back to a six-script legacy release',async t=>{
 const{source,root}=await fixture(t),staged=await stageRelease(source,root,commit);
 const legacy=JSON.parse(await readFile(path.join(staged.release,'release.json'),'utf8'));
 await rm(path.join(staged.release,'scripts/admin-setup.mjs'));delete legacy.files['scripts/admin-setup.mjs'];legacy.schema=1;
 legacy.runtimeSha256=createHash('sha256').update(JSON.stringify(legacy.files)).digest('hex');
 const legacyId=`${commit.slice(0,12)}-${legacy.runtimeSha256.slice(0,16)}`,legacyDir=path.join(root,'releases',legacyId);
 await writeFile(path.join(staged.release,'release.json'),JSON.stringify(legacy));await rename(staged.release,legacyDir);
 assert.equal((await verifyRelease(legacyDir)).runtimeSha256,legacy.runtimeSha256);
 await activateRelease(root,legacyId);const current=await stageRelease(source,root,'b'.repeat(40));
 assert.equal(current.schema,2);assert.ok(current.files['scripts/admin-setup.mjs']);
 await activateRelease(root,current.id);assert.equal(await readlink(path.join(root,'previous')),`releases/${legacyId}`);
 await assert.rejects(()=>activateRelease(root,legacyId),/Legacy runtime ignores owner settings/);
 assert.equal(await readlink(path.join(root,'current')),`releases/${current.id}`);
 await activateRelease(root,legacyId,{allowLegacyBaseConfigRollback:true});assert.equal(await readlink(path.join(root,'current')),`releases/${legacyId}`);
 const bad=JSON.parse(await readFile(path.join(current.release,'release.json'),'utf8'));bad.schema=3;
 await writeFile(path.join(current.release,'release.json'),JSON.stringify(bad));await assert.rejects(()=>verifyRelease(current.release));
});
test('symlinked and hidden runtime inputs, unsafe links and tampered release files are rejected',async t=>{
 const{source,root}=await fixture(t);await symlink(path.join(source,'.env'),path.join(source,'public/leak'));
 await assert.rejects(()=>stageRelease(source,root,commit),/symbolic/);await rm(path.join(source,'public/leak'));
 await writeFile(path.join(source,'public/.env'),'secret');await assert.rejects(()=>stageRelease(source,root,commit),/Hidden/);await rm(path.join(source,'public/.env'));
 const release=await stageRelease(source,root,commit);await symlink('../../elsewhere',path.join(root,'current'));
 await assert.rejects(()=>activateRelease(root,release.id),/owned release/);
});
test('deployment root cannot be inside the served public directory',async t=>{
 const{source}=await fixture(t);await assert.rejects(()=>stageRelease(source,path.join(source,'public/state'),commit),/outside/);
});
test('private JSON state in shared/server is rejected rather than packaged',async t=>{
 const{source,root}=await fixture(t);await writeFile(path.join(source,'shared/budget.json'),'{"usage":12}');
 await assert.rejects(()=>stageRelease(source,root,commit),/Provider state/);
});
test('proxy recipe preserves browser shared modules, disables logs and permits same-origin GPS',async()=>{
 const text=await readFile(new URL('../deployment/shared-host/Caddyfile',import.meta.url),'utf8');
 assert.match(text,/^  skip_log$/m);assert.match(text,/geolocation=\(self\)/);assert.match(text,/127\.0\.0\.1:34193/);
 assert.equal(text.split('\n').find(line=>line.includes('@private')).includes('/shared/*'),false);
 assert.match(text,/max_size 262144/);assert.match(text,/response_header_timeout 35s/);
});
test('health monitor distinguishes liveness from readiness without probing providers or reading bodies',async()=>{
 const calls=[],result=await checkDeployment('http://127.0.0.1:34193',{fetchImpl:async url=>{calls.push(url.pathname);return new Response(null,{status:url.pathname==='/api/health'?200:503});}});
 assert.deepEqual(calls,['/api/health','/api/readiness']);assert.equal(result.liveness,200);assert.equal(result.readiness,503);assert.equal(result.ready,false);
});
test('health monitor rejects non-loopback origins and records transport failure without private error details',async()=>{
 await assert.rejects(()=>checkDeployment('https://public.example'),/loopback/);
 const result=await checkDeployment('http://127.0.0.1:34193',{fetchImpl:async()=>{throw new Error('private upstream URL');}});
 assert.equal(result.liveness,0);assert.equal(result.readiness,0);assert.equal(JSON.stringify(result).includes('private'),false);
});
test('release verifier executes through a symlink instead of silently skipping its main entry',async t=>{
 const{source,root}=await fixture(t),release=await stageRelease(source,root,commit),alias=path.join(root,'release-cli.mjs');
 await symlink(fileURLToPath(new URL('../scripts/shared-host-release.mjs',import.meta.url)),alias);
 const result=JSON.parse(execFileSync(process.execPath,[alias,'verify',release.release],{encoding:'utf8'}));assert.equal(result.runtimeSha256,release.runtimeSha256);
});
test('health monitor symlink invocation validates arguments and returns failure for a non-loopback origin',async t=>{
 const{root}=await fixture(t);await mkdir(root);const alias=path.join(root,'check-cli.mjs');
 await symlink(fileURLToPath(new URL('../scripts/shared-host-check.mjs',import.meta.url)),alias);
 const result=spawnSync(process.execPath,[alias,'https://not-local.invalid'],{encoding:'utf8'});assert.equal(result.status,1);assert.match(result.stderr,/configuration is invalid/);
});

test('release activation rejects a valid candidate stored under the wrong identity',async t=>{
 const {source,root}=await fixture(t),first=await stageRelease(source,root,commit);
 await activateRelease(root,first.id);
 const second=await stageRelease(source,root,'b'.repeat(40));
 const wrongId='c'.repeat(12)+'-'+second.id.split('-')[1];
 await rename(second.release,path.join(root,'releases',wrongId));
 await assert.rejects(()=>activateRelease(root,wrongId),/identity/);
 assert.equal(await readlink(path.join(root,'current')),`releases/${first.id}`);
});

test('release verification rejects extra operator files and root symlinks',async t=>{
 const {source,root}=await fixture(t),release=await stageRelease(source,root,commit);
 const extra=path.join(release.release,'scripts','unreviewed.mjs');
 await writeFile(extra,'');
 await assert.rejects(()=>verifyRelease(release.release),/unexpected/);
 await rm(extra);
 await symlink(source,path.join(release.release,'extra'));
 await assert.rejects(()=>verifyRelease(release.release),/symbolic/);
});
