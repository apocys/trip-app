import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';

export const sha256=value=>createHash('sha256').update(value).digest('hex');
export const isReleaseSource=file=>/^(public|server|shared|scripts|tests|native|deployment|\.github)\//.test(file)||['package.json','jsconfig.json','jsconfig.sw.json','.gitignore','.dockerignore'].includes(file);
/** Reviewed fixture knobs only; longer reading suites keep a separate bounded command deadline. */
export function releaseSuiteSettings(suite){
  const timeoutMs=suite.timeoutMs??300000;
  assert.ok(Number.isSafeInteger(timeoutMs)&&timeoutMs>=1000&&timeoutMs<=900000,'Invalid suite deadline');
  const environment=suite.environment??{};
  const allowed=['QA_ENERGY_KIND','QA_READING_MS','QA_MEALS','QA_EARLY_LUNCH','QA_NOON_RECOVERY','QA_CONFIRMED','QA_ROOM'];
  assert.ok(environment&&typeof environment==='object'&&!Array.isArray(environment)&&Object.entries(environment).every(([key,value])=>allowed.includes(key)&&typeof value==='string'&&value.length<=30),'Invalid suite fixture environment');
  if(environment.QA_READING_MS!==undefined){const reading=Number(environment.QA_READING_MS);assert.ok(/^\d+$/.test(environment.QA_READING_MS)&&Number.isSafeInteger(reading)&&reading>=0&&reading+30000<timeoutMs,'Reading must fit inside the suite deadline');}
  return {timeoutMs,environment};
}
export function verifyCommand(result){
  assert.ok(result && result.exitCode===0 && !result.signal && !result.timedOut && !result.error,'Release command failed, timed out or was interrupted');
}
export function verifyNodeSummary(text){
  const totals=Object.fromEntries(['tests','pass','fail','cancelled','skipped','todo'].map(key=>[key,Number(text.match(new RegExp(`^# ${key} (\\d+)$`,'m'))?.[1]??NaN)]));
  assert.ok(totals.tests>0 && totals.pass===totals.tests && ['fail','cancelled','skipped','todo'].every(key=>totals[key]===0),'Node tests must have complete successful TAP totals');
  return totals;
}
export function verifyStableSources(before,after,signal=undefined){
  assert.ok(!signal?.aborted,'Release run interrupted during final source verification');
  assert.deepEqual(after,before,'Release source changed during verification');
}
export function verifySuite(command,report,sources,minimumChecks){
  verifyCommand(command);
  assert.ok(report && ['pass','passed'].includes(report.status),'Missing or unsuccessful browser receipt');
  assert.ok(Array.isArray(report.checks) && report.checks.length>=minimumChecks,'Browser receipt has missing checks');
  assert.ok(report.checks.every(check=>check.name && (check.result??check.status)==='pass'),'Browser receipt contains unsuccessful checks');
  for(const key of ['errors','runtimeErrors'])if(report[key]!==undefined)assert.deepEqual(report[key],[],`Browser ${key}`);
  for(const key of ['productionReady','fullProductReady','productionDeployed','productionDeployment'])assert.notEqual(report[key],true,'Fixture receipt cannot establish production acceptance');
  let hashCount=0;
  for(const key of ['sourceHashes','verifiedSourceHashes','startHashes','endHashes']){
    if(report[key]===undefined)continue;
    assert.ok(report[key] && typeof report[key]==='object' && !Array.isArray(report[key]),'Malformed source hash map');
    const entries=Object.entries(report[key]);assert.ok(entries.length>0,'Browser receipt has empty source hashes');
    for(const [file,hash] of entries){assert.ok(Object.hasOwn(sources,file),'Browser receipt references unknown source');assert.equal(hash,sources[file],'Browser receipt has stale source hash');hashCount++;}
  }
  assert.ok(hashCount>0,'Browser receipt has no source hashes');
  return report.checks.length;
}
export async function fileHashes(root){
  const hashes={};
  async function walk(folder){
    for(const entry of await readdir(path.join(root,folder),{withFileTypes:true})){
      const file=path.posix.join(folder,entry.name);
      assert.ok(!entry.isSymbolicLink(),'Release tree contains a symbolic link');
      if(entry.isDirectory())await walk(file);
      else if(entry.isFile())hashes[file]=sha256(await readFile(path.join(root,file)));
    }
  }
  await walk('');return Object.fromEntries(Object.entries(hashes).sort(([a],[b])=>a.localeCompare(b)));
}
export async function verifyBuildParity(build,sources){
  assert.deepEqual(await fileHashes(build),sources,'Release build file set or bytes differ from source');
}
/** Await termination before accepting any receipts. Timeout kills the owned POSIX process group. */
export async function runCommand(executable,args,{cwd,env,timeoutMs,log,abortSignal=undefined}){
  const started=Date.now(),stream=createWriteStream(log);
  return new Promise(resolve=>{
    const child=spawn(executable,args,{cwd,env,stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32'});
    let error=null,timedOut=false,forceTimer,closed=false,escalated=false,needsEscalation=false,exitCode=null,signal=null,finishing=false;
    const kill=signal=>{try{if(process.platform!=='win32' && child.pid)process.kill(-child.pid,signal);else child.kill(signal);}catch{/* The owned process has already exited. */}};
    stream.on('error',failure=>{error=String(failure);kill('SIGKILL');});
    child.stdout.on('data',chunk=>{if(!stream.destroyed)stream.write(chunk);});child.stderr.on('data',chunk=>{if(!stream.destroyed)stream.write(chunk);});
    child.on('error',failure=>{error=String(failure);});
    const finish=()=>{
      if(finishing || !closed || (needsEscalation&&!escalated))return;
      finishing=true;clearTimeout(timer);abortSignal?.removeEventListener('abort',interrupt);
      const result=()=>resolve({executable,args,exitCode,signal,timedOut,error,durationMs:Date.now()-started});
      if(stream.destroyed)result();else{stream.once('finish',result);stream.once('error',result);stream.end();}
    };
    const terminate=()=>{if(needsEscalation)return;needsEscalation=true;kill('SIGTERM');forceTimer=setTimeout(()=>{kill('SIGKILL');escalated=true;finish();},2000);};
    const interrupt=()=>{error='Release command interrupted';terminate();};
    const timer=setTimeout(()=>{timedOut=true;terminate();},timeoutMs);
    abortSignal?.addEventListener('abort',interrupt,{once:true});if(abortSignal?.aborted)interrupt();
    child.on('close',(code,termination)=>{exitCode=code;signal=termination;closed=true;finish();});
  });
}
