/** TEST ONLY: repeat an OS simulator position while testing the unmodified planner. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';

const udid=process.env.MILOROUTE_QA_UDID;
assert.match(udid??'',/^[A-Fa-f0-9-]{36}$/,'Explicit owned simulator UUID required');
const devices=JSON.parse(execFileSync('xcrun',['simctl','list','devices','--json'],{encoding:'utf8'}));
const device=Object.values(devices.devices).flat().find(value=>value.udid===udid);
assert.equal(device?.name,'Miloroute app GPS disposable QA');
assert.equal(device?.state,'Booted');
const output=process.env.MILOROUTE_SENSOR_REPORT;
assert.ok(output,'Ignored-work sensor report required');
const report={testOnly:true,scope:'External simulator sensor input; no GPS bridge/permission or public-page injection',sets:0,clears:0,errors:[]};
let stopped=false;
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{stopped=true;});
function clear(){execFileSync('xcrun',['simctl','location',udid,'clear'],{stdio:'pipe'});report.clears++;}
try{
  clear();
  while(!stopped){
    execFileSync('xcrun',['simctl','location',udid,'set','48.8566,2.3522'],{stdio:'pipe'});report.sets++;
    await new Promise(resolve=>setTimeout(resolve,250));
  }
}catch(error){report.errors.push(String(error.message));process.exitCode=1;}
finally{
  try{clear();}catch(error){report.errors.push(String(error.message));process.exitCode=1;}
  writeFileSync(output,JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
}
