import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {sha256, isReleaseSource, releaseSuiteSettings, verifyCommand, verifyNodeSummary, verifySuite, verifyStableSources, verifyBuildParity, runCommand} from '../scripts/release-gate-lib.mjs';

const goodCommand={exitCode:0,signal:null,timedOut:false};
const goodReport=()=>({status:'pass',checks:[{name:'Apply',result:'pass'}],sourceHashes:{'public/app.js':sha256('current')},errors:[]});
const source={'public/app.js':sha256('current')};
test('deployment changes participate in release source integrity without absorbing receipts',()=>{
  for(const file of ['deployment/Dockerfile','deployment/Caddyfile','deployment/compose.yaml','deployment/compose.managed.yaml','deployment/.env.example','.dockerignore'])assert.equal(isReleaseSource(file),true,file);
  for(const file of ['docs/assets/proof.json','work/beta/signing-password','README.md'])assert.equal(isReleaseSource(file),false,file);
});
test('reading suites keep bounded explicit deadlines and accept only reviewed fixture inputs',()=>{
  assert.deepEqual(releaseSuiteSettings({}),{timeoutMs:300000,environment:{}});
  assert.equal(releaseSuiteSettings({timeoutMs:600000,environment:{QA_READING_MS:'300000',QA_ENERGY_KIND:'ev'}}).timeoutMs,600000);
  for(const suite of [{timeoutMs:0},{timeoutMs:Infinity},{timeoutMs:900001},{environment:{HOME:'other'}},{environment:{TRIP_HOTELS_API_KEY:'secret'}},{environment:{QA_READING_MS:'300000'}},{environment:{QA_READING_MS:'-1'}},{environment:{QA_READING_MS:300000}}])assert.throws(()=>releaseSuiteSettings(suite));
});
test('a failing child cannot be rescued by a successful receipt',()=>{
  assert.throws(()=>verifySuite({...goodCommand,exitCode:1},goodReport(),source,1),/command/);
  for(const extra of [{signal:'SIGTERM'},{timedOut:true},{error:'spawn failed'},{exitCode:null}])assert.throws(()=>verifyCommand({...goodCommand,...extra}),/command/);
});
test('missing, malformed, empty, incomplete and failed receipts fail closed',()=>{
  for(const report of [null,{}, {...goodReport(),checks:[]},{...goodReport(),status:'not-ready'}, {...goodReport(),checks:[{name:'Apply',result:'fail'}]}, {...goodReport(),errors:['runtime fault']}, {...goodReport(),sourceHashes:{}}, {...goodReport(),productionDeployed:true}])assert.throws(()=>verifySuite(goodCommand,report,source,1));
  assert.throws(()=>verifySuite(goodCommand,goodReport(),source,2),/checks/);
});
test('all supported receipt hash maps must match actual frozen source',()=>{
  for(const key of ['sourceHashes','verifiedSourceHashes','startHashes','endHashes'])assert.throws(()=>verifySuite(goodCommand,{...goodReport(),[key]:{'public/app.js':sha256('old')}},source,1),/source/);
  assert.throws(()=>verifySuite(goodCommand,{...goodReport(),sourceHashes:{'../private':sha256('current')}},source,1),/source/);
  assert.equal(verifySuite(goodCommand,{status:'passed',checks:[{name:'Apply',status:'pass'}],startHashes:source,endHashes:source},source,1),1);
});
test('source changes, deletion and insertion invalidate the complete run',()=>{
  verifyStableSources(source,{...source});
  for(const after of [{},{'public/app.js':sha256('old')},{...source,'public/new.js':sha256('new')}])assert.throws(()=>verifyStableSources(source,after),/source/);
});
test('interruption during the final asynchronous source scan prevents acceptance',async()=>{
  const controller=new AbortController();
  const after=await new Promise(resolve=>setTimeout(()=>{controller.abort();resolve({...source});},1));
  assert.throws(()=>verifyStableSources(source,after,controller.signal),/interrupted/);
});
test('Node exit zero needs complete TAP totals with no skipped or failed tests',()=>{
  const summary='# tests 12\n# pass 12\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
  assert.equal(verifyNodeSummary(summary).tests,12);
  for(const text of ['',summary.replace('# fail 0','# fail 1'),summary.replace('# skipped 0','# skipped 1'),summary.replace('# pass 12','# pass 11'),summary.replace('# tests 12','# tests 0')])assert.throws(()=>verifyNodeSummary(text),/Node/);
});
test('build verification rejects missing, changed and unexpected runtime assets',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'miloroute-gate-build-'));
  try{
    await mkdir(path.join(root,'public'));await writeFile(path.join(root,'public/app.js'),'current');
    const files={'public/app.js':sha256('current')};await verifyBuildParity(root,files);
    await writeFile(path.join(root,'public/fixture.js'),'fixture');await assert.rejects(verifyBuildParity(root,files),/build/);
    await rm(path.join(root,'public/fixture.js'));await writeFile(path.join(root,'public/app.js'),'old');await assert.rejects(verifyBuildParity(root,files),/build/);
    await rm(path.join(root,'public/app.js'));await assert.rejects(verifyBuildParity(root,files),/build/);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('actual subprocess exit, timeout and signal are recorded before report validation',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'miloroute-gate-child-'));
  try{
    const options={cwd:root,env:{},timeoutMs:2000,log:path.join(root,'child.log')};
    const failed=await runCommand(process.execPath,['-e','process.exit(7)'],options);assert.equal(failed.exitCode,7);assert.throws(()=>verifyCommand(failed));
    const timeout=await runCommand(process.execPath,['-e','setInterval(()=>{},1000)'],{...options,timeoutMs:80});assert.equal(timeout.timedOut,true);assert.throws(()=>verifyCommand(timeout));
    if(process.platform!=='win32'){const signal=await runCommand(process.execPath,['-e',"process.kill(process.pid,'SIGTERM')"],options);assert.equal(signal.signal,'SIGTERM');assert.throws(()=>verifyCommand(signal));}
    const missing=await runCommand(path.join(root,'missing-executable'),[],options);assert.ok(missing.error);assert.throws(()=>verifyCommand(missing));
  }finally{await rm(root,{recursive:true,force:true});}
});
test('timeout escalation still kills an ignoring descendant after its parent exits',async()=>{
  if(process.platform==='win32')return;
  const root=await mkdtemp(path.join(tmpdir(),'miloroute-gate-descendant-'));
  const pulse=path.join(root,'pulse'),pidFile=path.join(root,'pid');let descendant;
  try{
    const code=`const fs=require('node:fs');process.on('SIGTERM',()=>{});fs.writeFileSync(${JSON.stringify(pidFile)},String(process.pid));setInterval(()=>fs.writeFileSync(${JSON.stringify(pulse)},String(Date.now())),10);`;
    const parent=`require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(code)}],{stdio:'ignore'});setInterval(()=>{},1000);`;
    const result=await runCommand(process.execPath,['-e',parent],{cwd:root,env:{},timeoutMs:300,log:path.join(root,'parent.log')});
    descendant=Number(await readFile(pidFile,'utf8'));assert.equal(result.timedOut,true);
    await new Promise(resolve=>setTimeout(resolve,60));const ended=await readFile(pulse,'utf8');
    await new Promise(resolve=>setTimeout(resolve,80));assert.equal(await readFile(pulse,'utf8'),ended,'Descendant continued running after timeout cleanup');
  }finally{if(descendant)try{process.kill(descendant,'SIGKILL');}catch{}await rm(root,{recursive:true,force:true});}
});
test('an interrupted run terminates its command and cannot publish a pass',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'miloroute-gate-abort-'));
  try{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),80);
    const result=await runCommand(process.execPath,['-e','setInterval(()=>{},1000)'],{cwd:root,env:{},timeoutMs:10000,log:path.join(root,'abort.log'),abortSignal:controller.signal});
    clearTimeout(timer);assert.match(result.error,/interrupted/);assert.equal(result.timedOut,false);assert.throws(()=>verifyCommand(result));
  }finally{await rm(root,{recursive:true,force:true});}
});
