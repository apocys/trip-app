/** TEST ONLY: supplies simulator sensor input, never a bridge reply or permission grant. */
import https from 'node:https';
import {readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const udid=process.env.MILOROUTE_QA_UDID;
assert.match(udid??'',/^[A-Fa-f0-9-]{36}$/,'An explicit owned simulator UUID is required');
const inventory=JSON.parse(execFileSync('xcrun',['simctl','list','devices','--json'],{encoding:'utf8'}));
const device=Object.values(inventory.devices).flat().find(value=>value.udid===udid);
assert.equal(device?.name,'Miloroute GPS disposable QA','Feed only the separately created GPS QA simulator');
assert.equal(device?.state,'Booted');
const cert=readFileSync(process.env.MILOROUTE_TEST_TLS_CERT);
const output=process.env.MILOROUTE_SENSOR_REPORT;
assert.ok(output,'An ignored-work sensor report path is required');
const report={testOnly:true,scope:'OS simulator sensor input, not physical GPS or bridge/permission stubs',sets:0,clears:0,requests:[],errors:[]};
let stopped=false,feeding=false;
function clear(){execFileSync('xcrun',['simctl','location',udid,'clear'],{stdio:'pipe'});feeding=false;report.clears++;}
function read(endpoint){return new Promise((resolve,reject)=>{
  const request=https.get('https://127.0.0.1:4445'+endpoint,{ca:cert,timeout:2000},response=>{
    let body='';response.on('data',chunk=>{body+=chunk;});response.on('end',()=>{
      try{assert.equal(response.statusCode,200);resolve(JSON.parse(body));}catch(error){reject(error);}
    });
  });request.on('timeout',()=>request.destroy(new Error('Fixture request timed out')));request.on('error',reject);
});}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{stopped=true;});
try{
  clear();
  const health=await read('/health');assert.equal(health.testOnly,true);
  while(!stopped){
    const state=await read('/state');assert.equal(state.testOnly,true);assert.equal(state.runId,health.runId);
    const latest=state.events.filter(event=>event.stage==='start').at(-1);
    const settled=latest&&state.events.some(event=>event.stage==='settled'&&event.requestNumber===latest.requestNumber&&event.startedAt===latest.startedAt);
    if(latest&&!settled&&['qa-get','qa-retry'].includes(latest.action)){
      execFileSync('xcrun',['simctl','location',udid,'set','48.8566,2.3522'],{stdio:'pipe'});
      report.sets++;feeding=true;
      const key=latest.startedAt+':'+latest.requestNumber;
      if(!report.requests.some(value=>value.key===key))report.requests.push({key,action:latest.action,requestNumber:latest.requestNumber});
    }else if(feeding){clear();}
    await new Promise(resolve=>setTimeout(resolve,200));
  }
}catch(error){report.errors.push(String(error.message));process.exitCode=1;}
finally{
  try{clear();}catch(error){report.errors.push(String(error.message));process.exitCode=1;}
  writeFileSync(output,JSON.stringify(report,null,2));
  console.log(JSON.stringify({testOnly:true,sets:report.sets,clears:report.clears,errors:report.errors}));
}
