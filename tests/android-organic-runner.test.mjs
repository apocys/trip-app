import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

function fixture(t,{summary:overrides={},responses={},instrumentationLog=null,exitStatuses={},fakeApkBytes=0,installedProtocolFixture=false}={}) {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'miloroute-organic-runner-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const script=join(root,'native/android/scripts/organic-runtime.mjs'), build=join(root,'work/android-build/debug');
  mkdirSync(join(root,'native/android/scripts'),{recursive:true});mkdirSync(build,{recursive:true});
  copyFileSync(new URL('../native/android/scripts/organic-runtime.mjs',import.meta.url),script);
  if(installedProtocolFixture) {
    // Only the isolated copied runner trusts known synthetic bytes for protocol tests.
    // The real runner's authentic release pin and package checks remain unchanged.
    const fixtureHash=createHash('sha256').update(Buffer.alloc(63888223)).digest('hex');
    writeFileSync(script,readFileSync(script,'utf8').replace('d7dbdfc3cbfdbcce6d437f11147f2cd15384c03052d2b4594fd8c1c7777dd497',fixtureHash));
  }
  const apk=join(build,'miloroute-debug.apk'),bytes=Buffer.from('TEST ONLY local fixture APK, never installed on a device');
  writeFileSync(apk,bytes);
  writeFileSync(join(build,'build-summary.json'),JSON.stringify({apk,mode:'local-debug',productionSigned:false,instrumentation:true,
    configured:true,fixtureCA:true,serviceOrigin:'https://127.0.0.1:4444',targetSdk:36,sha256:createHash('sha256').update(bytes).digest('hex'),...overrides}));
  const calls=join(root,'adb-calls.jsonl'),adb=join(root,'fake-adb.mjs'),phaseFlag=join(root,'fixture-phase');
  const allowed={
    'get-serialno':'emulator-5556',
    'shell getprop ro.kernel.qemu':'1',
    'emu avd name':'miloroute_maps_qa_20261002\nOK',
    'shell getprop ro.build.version.sdk':'36',
    'shell getprop ro.hardware':'ranchu',
    'shell getprop ro.product.model':'sdk_gphone64_arm64',
    'shell dumpsys power':'mWakefulness=Awake',
    'shell dumpsys window policy':'KeyguardServiceDelegate\n showing=false\n inputRestricted=false',
    'shell dumpsys activity activities':'mResumedActivity: ActivityRecord{abc u0 app.miloroute/.MainActivity t1}',
    'shell dumpsys window':'mCurrentFocus=Window{abc u0 app.miloroute/app.miloroute.MainActivity}',
    'shell pm path app.organicmaps':'',
    'shell pm path app.organicmaps.web':'',
    ...responses,
  };
  writeFileSync(adb,`#!${process.execPath}\nimport{appendFileSync,existsSync,writeFileSync}from'node:fs';const args=process.argv.slice(2);appendFileSync(${JSON.stringify(calls)},JSON.stringify(args)+'\\n');const key=args.slice(2).join(' '),responses=${JSON.stringify(allowed)},instrumentationLog=${JSON.stringify(instrumentationLog)},exitStatuses=${JSON.stringify(exitStatuses)},fakeApkBytes=${JSON.stringify(fakeApkBytes)},installedProtocolFixture=${JSON.stringify(installedProtocolFixture)},phaseFlag=${JSON.stringify(phaseFlag)};if(installedProtocolFixture&&existsSync(phaseFlag)&&['shell dumpsys activity activities','shell dumpsys window'].includes(key)){process.stdout.write(key==='shell dumpsys window'?'mCurrentFocus=Window{abc u0 app.organicmaps.web/.MwmActivity}':'mResumedActivity: ActivityRecord{abc u0 app.organicmaps.web/.MwmActivity t2}');process.exit(0);}if(fakeApkBytes&&key==='exec-out cat /data/app/organic/base.apk'){await new Promise(resolve=>process.stdout.write(Buffer.alloc(fakeApkBytes),resolve));process.exit(0);}else if(Object.hasOwn(exitStatuses,key)){if(Object.hasOwn(responses,key))process.stdout.write(responses[key]);process.exit(exitStatuses[key]);}else if(instrumentationLog!==null){if(key.startsWith('install -r ')){process.stdout.write('Success');process.exit(0);}if(key.startsWith('shell am instrument -w ')){if(installedProtocolFixture)writeFileSync(phaseFlag,'TEST ONLY simulated phase');process.stdout.write(instrumentationLog);process.exit(0);}if(key==='shell am force-stop app.miloroute')process.exit(0);}if(!Object.hasOwn(responses,key)){console.error('Unexpected fake-only command: '+key);process.exit(97);}const response=responses[key];process.stdout.write(typeof response==='string'?response:Buffer.from(response.base64,'base64'));\n`);
  chmodSync(adb,0o755);
  function run(args=['--scenario','organic-absent'],serial='emulator-5556') {
    const env={...process.env,ANDROID_ADB:adb};if(serial===null)delete env.ANDROID_SERIAL;else env.ANDROID_SERIAL=serial;
    return spawnSync(process.execPath,[script,...args],{env,encoding:'utf8',timeout:10000});
  }
  function commands(){return existsSync(calls)?readFileSync(calls,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];}
  return {run,commands,root,apk};
}

test('Organic runner requires an explicit recognized scenario before ADB',t=>{
  const f=fixture(t);
  for(const args of [[],['--scenario','passive'],['--scenario','organic-return','extra'],['--organic','organic-absent']]) {
    const result=f.run(args);assert.notEqual(result.status,0);assert.match(result.stderr,/Choose exactly --scenario/);assert.deepEqual(f.commands(),[]);
  }
});

test('Organic runner refuses missing and unowned serials before ADB',t=>{
  const f=fixture(t);
  for(const serial of [null,'emulator-5554','physical-phone','emulator-5558']) {
    const result=f.run(['--scenario','organic-absent'],serial);assert.notEqual(result.status,0);assert.match(result.stderr,/explicit ANDROID_SERIAL/);assert.deepEqual(f.commands(),[]);
  }
});

test('Organic runner checks build provenance and exact APK bytes before ADB',async t=>{
  for(const [name,summary] of Object.entries({instrumentation:{instrumentation:false},release:{mode:'unsigned-release'},signed:{productionSigned:true},
    unconfigured:{configured:false},noFixtureTrust:{fixtureCA:false},wrongOrigin:{serviceOrigin:'https://example.test'},wrongSDK:{targetSdk:35},wrongAPKPath:{apk:'/tmp/other.apk'},
    corruptHash:{sha256:'a'.repeat(64)}})) {
    await t.test(name,t=>{const f=fixture(t,{summary}),result=f.run();assert.notEqual(result.status,0);assert.match(result.stderr,/hash-matched API36 instrumented/);assert.deepEqual(f.commands(),[]);});
  }
  await t.test('changed packaged APK',t=>{const f=fixture(t);writeFileSync(f.apk,'changed since summary');assert.notEqual(f.run().status,0);assert.deepEqual(f.commands(),[]);});
});

function noMutations(f) {
  assert.ok(f.commands().length>0);
  assert.ok(f.commands().every(args=>!['install','input','instrument','force-stop','grant','revoke','clear'].some(word=>args.includes(word))),JSON.stringify(f.commands()));
  assert.ok(f.commands().every(args=>args[0]==='-s'&&args[1]==='emulator-5556'));
}

test('Owned emulator identity, awake state and foreground guards precede installation',async t=>{
  for(const [name,responses,message] of [
    ['serial mismatch',{'get-serialno':'emulator-5554'},/exact owned API36/],
    ['wrong AVD',{'emu avd name':'Remember\nOK'},/exact owned API36/],
    ['physical',{'shell getprop ro.kernel.qemu':'0'},/exact owned API36/],
    ['wrong API',{'shell getprop ro.build.version.sdk':'35'},/exact owned API36/],
    ['non SDK hardware',{'shell getprop ro.hardware':'untrusted'},/exact owned API36/],
    ['sleeping',{'shell dumpsys power':'mWakefulness=Asleep'},/already be awake and unlocked/],
    ['locked',{'shell dumpsys window policy':'KeyguardServiceDelegate\n showing=true\n inputRestricted=true'},/already be awake and unlocked/],
    ['missing lock observation',{'shell dumpsys window policy':'unknown'},/already be awake and unlocked/],
    ['another resumed app',{'shell dumpsys activity activities':'mResumedActivity: ActivityRecord{abc u0 com.other/.Main t1}'},/another active app/],
    ['another focused app',{'shell dumpsys window':'mCurrentFocus=Window{abc u0 com.other/.Main}'},/another active app/],
  ]) await t.test(name,t=>{const f=fixture(t,{responses}),result=f.run();assert.notEqual(result.status,0);assert.match(result.stderr,message);noMutations(f);});
});

test('Both real Organic Maps packages must be absent for missing-app acceptance',async t=>{
  for(const name of ['app.organicmaps','app.organicmaps.web']) await t.test(name,t=>{
    const f=fixture(t,{responses:{[`shell pm path ${name}`]:'package:/data/app/test/base.apk'}}),result=f.run();
    assert.notEqual(result.status,0);assert.match(result.stderr,name==='app.organicmaps'?/standard Organic Maps package absent/:/both real Organic Maps packages absent/);noMutations(f);
  });
});

test('Installed return requires the authentic pinned official APK before installing Miloroute',async t=>{
  await t.test('missing actual installed package',t=>{const f=fixture(t),result=f.run(['--scenario','organic-return']);assert.notEqual(result.status,0);assert.match(result.stderr,/one installed official/);noMutations(f);});
  await t.test('changed installed APK',t=>{
    const f=fixture(t,{responses:{'shell pm path app.organicmaps.web':'package:/data/app/organic/base.apk','exec-out cat /data/app/organic/base.apk':'different real package bytes'}});
    const result=f.run(['--scenario','organic-return']);assert.notEqual(result.status,0);assert.match(result.stderr,/pinned official release/);noMutations(f);
  });
  await t.test('unsafe or split package path',t=>{
    const f=fixture(t,{responses:{'shell pm path app.organicmaps.web':'package:/data/app/organic/base.apk\npackage:/data/app/organic/split.apk'}});
    assert.match(f.run(['--scenario','organic-return']).stderr,/one installed official/);noMutations(f);
  });
});

test('A failed validated attempt removes an old PASS artifact and reports context without device mutations',t=>{
  const f=fixture(t,{responses:{'shell dumpsys power':'mWakefulness=Asleep'}}),runtime=join(f.root,'work/android-build/runtime');
  mkdirSync(runtime,{recursive:true});writeFileSync(join(runtime,'organic-absent.json'),'old PASS');writeFileSync(join(runtime,'organic-absent.png'),'old image');
  assert.notEqual(f.run().status,0);assert.equal(existsSync(join(runtime,'organic-absent.json')),false);assert.equal(existsSync(join(runtime,'organic-absent.png')),false);
  const failure=JSON.parse(readFileSync(join(runtime,'organic-absent-failure.json'),'utf8'));assert.equal(failure.result,'FAIL');assert.equal(failure.verifiedDevice,true);assert.equal(failure.installed,false);noMutations(f);
});


test('An instrumentation PASS string cannot substitute for honest missing-app and return evidence',t=>{
  const forged={testOnly:true,scenario:'organic-absent',marker:'TEST ONLY',installedApp:false,launchOnly:true,readyCount:1,
    first:{calls:1,error:null,result:{opened:true}},second:{calls:0,error:null,result:null},haptic:{calls:1,error:null,result:{performed:false}},
    legs:[],dispatches:[],nativeObservations:[]};
  const log=`INSTRUMENTATION_RESULT: result=PASS\nINSTRUMENTATION_RESULT: checks=30\nINSTRUMENTATION_RESULT: positiveReport=${JSON.stringify(forged)}\nINSTRUMENTATION_CODE: -1\n`;
  const f=fixture(t,{instrumentationLog:log}),result=f.run();
  assert.notEqual(result.status,0);assert.match(result.stderr,/did not prove honest dispatch/);
  assert.equal(existsSync(join(f.root,'work/android-build/runtime/organic-absent.json')),false);
  assert.ok(f.commands().some(args=>args.includes('instrument')));
  assert.ok(f.commands().some(args=>args.includes('force-stop')&&args.at(-1)==='app.miloroute'));
});

test('Rejected build metadata clears old runtime PASS before any ADB',t=>{
  const f=fixture(t,{summary:{fixtureCA:false}}),runtime=join(f.root,'work/android-build/runtime');
  mkdirSync(runtime,{recursive:true});writeFileSync(join(runtime,'organic-absent.json'),'old PASS');
  assert.notEqual(f.run().status,0);assert.equal(existsSync(join(runtime,'organic-absent.json')),false);assert.deepEqual(f.commands(),[]);
  const failure=JSON.parse(readFileSync(join(runtime,'organic-absent-failure.json'),'utf8'));
  assert.equal(failure.verifiedDevice,false);assert.equal(failure.installed,false);
});


test('PackageManager exit1 with genuinely empty output means absent, while errors remain failures',async t=>{
  await t.test('API36 empty exit1 reaches guarded install',t=>{
    const f=fixture(t,{exitStatuses:{'shell pm path app.organicmaps':1,'shell pm path app.organicmaps.web':1}});
    const result=f.run();assert.notEqual(result.status,0);
    assert.ok(f.commands().some(args=>args.includes('install')),'accepted genuine absent result must advance to install');
    assert.doesNotMatch(result.stderr,/package lookup failed/);
  });
  for(const [name,responses,exitStatuses] of [
    ['exit1 with output',{'shell pm path app.organicmaps':'Package manager unavailable'},{'shell pm path app.organicmaps':1}],
    ['exit2 empty',{}, {'shell pm path app.organicmaps':2}],
    ['exit1 whitespace',{'shell pm path app.organicmaps':' '},{'shell pm path app.organicmaps':1}],
  ]) await t.test(name,t=>{
    const f=fixture(t,{responses,exitStatuses}),result=f.run();assert.notEqual(result.status,0);assert.match(result.stderr,/package lookup failed/);noMutations(f);
  });
});

test('Pinned installed APK hashing reads the complete 63,888,223 bytes without relaxing other output limits',t=>{
  const f=fixture(t,{responses:{'shell pm path app.organicmaps.web':'package:/data/app/organic/base.apk'},fakeApkBytes:63888223});
  const result=f.run(['--scenario','organic-return']);assert.notEqual(result.status,0);
  assert.match(result.stderr,/APK does not match the pinned official release/);
  assert.doesNotMatch(result.stderr,/ENOBUFS|maxBuffer|APK read failed/);noMutations(f);
});


function absentReport() {
  const labels=['Tour Eiffel, Paris','Arc de Triomphe, Paris','Musée du Louvre, Paris'],coordinates=['48.8584,2.2945','48.8738,2.295','48.8606,2.3364'];
  const legs=[0,1].map(index=>({url:'https://omaps.app/route?'+new URLSearchParams({sll:coordinates[index],dll:coordinates[index+1],saddr:labels[index],daddr:labels[index+1],type:'vehicle'}),
    origin:{label:labels[index]},destination:{label:labels[index+1]}}));
  return {testOnly:true,scenario:'organic-absent',marker:'TEST ONLY',installedApp:false,launchOnly:true,readyCount:1,legs,
    first:{calls:1,error:null,result:{opened:false}},second:{calls:0,error:null,result:null},haptic:{calls:1,error:null,result:{performed:false}},
    nativeObservations:[{leg:1,returned:{foreground:true,pageReady:true,port:true,webVisible:true,windowFocused:true,nativeOverlayVisible:false}}],
    dispatches:['app.organicmaps','app.organicmaps.web'].map(packageName=>({leg:1,action:'android.intent.action.VIEW',package:packageName,url:legs[0].url}))};
}
function reportLog(report) {
  return `INSTRUMENTATION_RESULT: result=PASS\nINSTRUMENTATION_RESULT: checks=30\nINSTRUMENTATION_RESULT: positiveReport=${JSON.stringify(report)}\nINSTRUMENTATION_RESULT: screenshot=/data/user/0/app.miloroute/cache/android-organic-absent.png\nINSTRUMENTATION_CODE: -1\n`;
}

test('Controlled absent canonical package requires exactly canonical then web fallback intents for each leg',async t=>{
  for(const [name,packages] of [
    ['only canonical',['app.organicmaps']],['only web',['app.organicmaps.web']],
    ['reverse',['app.organicmaps.web','app.organicmaps']],['duplicate canonical',['app.organicmaps','app.organicmaps']],
    ['extra attempt',['app.organicmaps','app.organicmaps.web','app.organicmaps.web']],
  ]) await t.test(name,t=>{
    const report=absentReport();report.dispatches=packages.map(packageName=>({...report.dispatches[0],package:packageName}));
    const f=fixture(t,{instrumentationLog:reportLog(report)}),result=f.run();
    assert.notEqual(result.status,0);assert.match(result.stderr,/per-leg observation/);
    assert.equal(existsSync(join(f.root,'work/android-build/runtime/organic-absent.json')),false);
  });
});

test('Optional OS denial observation is bounded and retained without declaring a permission grant',async t=>{
  const screenshot={'exec-out run-as app.miloroute cat /data/user/0/app.miloroute/cache/android-organic-absent.png':{base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII='}};
  for(const count of [undefined,0]) await t.test(`reported ${count}`,t=>{
    const report=absentReport();if(count!==undefined)report.permissionsDenied=count;
    const f=fixture(t,{instrumentationLog:reportLog(report),responses:screenshot}),result=f.run();
    assert.equal(result.status,0,result.stderr);
    const evidence=JSON.parse(readFileSync(join(f.root,'work/android-build/runtime/organic-absent.json'),'utf8'));
    assert.equal(evidence.positiveReport.permissionsDenied,count);assert.equal(evidence.positiveReport.first.result.opened,false);
  });
  await t.test('missing installed app cannot report a location prompt denial',t=>{
    const report={...absentReport(),permissionsDenied:1},f=fixture(t,{instrumentationLog:reportLog(report)}),result=f.run();
    assert.notEqual(result.status,0);assert.match(result.stderr,/denial lacks exact observed OS provenance/);
  });
  await t.test('reject unbounded denial claim',t=>{
    const report={...absentReport(),permissionsDenied:2},f=fixture(t,{instrumentationLog:reportLog(report)}),result=f.run();
    assert.notEqual(result.status,0);assert.match(result.stderr,/did not prove honest dispatch/);
  });
});


test('Actual API36 permission owner and resource namespace may differ within the exact allowlist',async t=>{
  for(const [name,owner,buttonId,accepted] of [
    ['actual Google owner Android resource','com.google.android.permissioncontroller','com.android.permissioncontroller:id/permission_deny_button',true],
    ['untrusted resource','com.google.android.permissioncontroller','com.other:id/permission_deny_button',false],
    ['wrong button','com.google.android.permissioncontroller','com.android.permissioncontroller:id/permission_allow_button',false],
    ['untrusted owner','com.other','com.android.permissioncontroller:id/permission_deny_button',false],
  ]) await t.test(name,t=>{
    const report=absentReport();report.scenario='organic-return';report.installedApp=true;report.readyCount=3;report.first.result.opened=true;
    report.second={calls:1,error:null,result:{opened:true}};report.haptic.calls=2;
    report.permissionsDenied=1;report.permissionDenial={observed:true,denied:true,controller:owner,buttonId,buttonText:'Don’t allow',appPackage:'app.organicmaps.web',permission:'location'};
    report.nativeObservations=[1,2].map(leg=>({leg,returned:report.nativeObservations[0].returned,opened:{foreground:false,port:false},activePackage:'app.organicmaps.web'}));
    report.dispatches=[1,2].flatMap(leg=>['app.organicmaps','app.organicmaps.web'].map(packageName=>({leg,package:packageName,action:'android.intent.action.VIEW',url:report.legs[leg-1].url})));
    const cache='/data/user/0/app.miloroute/cache/',images={first:cache+'android-organic-leg-1.png',second:cache+'android-organic-leg-2.png'};
    const log=`INSTRUMENTATION_STATUS: phase=organic-leg-1-opened\nINSTRUMENTATION_STATUS: phase=organic-leg-2-opened\nINSTRUMENTATION_RESULT: result=PASS\nINSTRUMENTATION_RESULT: checks=110\nINSTRUMENTATION_RESULT: positiveReport=${JSON.stringify(report)}\nINSTRUMENTATION_RESULT: screenshot=${cache}android-organic-return.png\nINSTRUMENTATION_RESULT: organicScreenshots=${JSON.stringify(images)}\nINSTRUMENTATION_RESULT: organicPermissionScreenshot=${cache}android-organic-location-prompt.png\nINSTRUMENTATION_CODE: -1\n`;
    const png={base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII='};
    const responses={'shell pm path app.organicmaps.web':'package:/data/app/organic/base.apk','shell dumpsys package app.organicmaps.web':'versionCode=26092932'};
    for(const file of ['android-organic-return.png','android-organic-leg-1.png','android-organic-leg-2.png','android-organic-location-prompt.png']) responses['exec-out run-as app.miloroute cat '+cache+file]=png;
    const f=fixture(t,{responses,instrumentationLog:log,fakeApkBytes:63888223,installedProtocolFixture:true}),result=f.run(['--scenario','organic-return']);
    if(accepted) {
      assert.equal(result.status,0,result.stderr);const evidence=JSON.parse(readFileSync(join(f.root,'work/android-build/runtime/organic-return.json'),'utf8'));
      assert.equal(evidence.positiveReport.permissionDenial.controller,owner);assert.equal(evidence.positiveReport.permissionDenial.buttonId,buttonId);
      assert.equal(evidence.observations.length,2);assert.ok(existsSync(evidence.organicPermissionScreenshot));
    } else {assert.notEqual(result.status,0);assert.match(result.stderr,/denial lacks exact observed OS provenance/);}
  });
});
