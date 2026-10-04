import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

test('System-font runtime requires the exact disposable emulator before contacting a device',()=>{
 for(const phase of ['green','planned'])for(const serial of ['', 'a-phone', 'emulator-5554','emulator-5560;anything']){
  const result=spawnSync(process.execPath,['native/android/scripts/text-runtime.mjs',phase],{encoding:'utf8',env:{...process.env,ANDROID_SERIAL:serial}});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Exact owned emulator serial required/);
 }
});
test('System-font runtime rejects unsupported scenarios before any device input',()=>{
 for(const args of [[],['other'],['green','extra']]){
  const result=spawnSync(process.execPath,['native/android/scripts/text-runtime.mjs',...args],{encoding:'utf8',env:{...process.env,ANDROID_SERIAL:'emulator-5560'}});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Use text-runtime.mjs red\|green/);
 }
});
