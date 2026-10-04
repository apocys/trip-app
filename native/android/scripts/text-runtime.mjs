/** TEST ONLY: owned disposable API36 emulator. Never changes a physical phone or another AVD. */
import https from 'node:https';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createApp} from '../../../server/app.mjs';
import {navigationPhoneProvider} from '../../../scripts/fixtures/navigation-phone.mjs';

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const phase=process.argv[2];assert.ok(['red','green','planned'].includes(phase)&&process.argv.length===3,'Use text-runtime.mjs red|green|planned');
const serial=process.env.ANDROID_SERIAL;assert.equal(serial,'emulator-5560','Exact owned emulator serial required');
const adb='/opt/homebrew/share/android-commandlinetools/platform-tools/adb';
function run(binary,args,timeout=60000){const result=spawnSync(binary,args,{cwd:repo,encoding:'utf8',timeout,maxBuffer:16*1024*1024});if(result.error||result.status!==0)throw new Error(`${binary}: ${result.error??result.stderr}`);return result.stdout;}
const command=args=>run(adb,['-s',serial,...args]);
assert.equal(command(['shell','getprop','ro.kernel.qemu']).trim(),'1');
assert.equal(command(['shell','getprop','ro.build.version.sdk']).trim(),'36');
assert.equal(command(['emu','avd','name']).trim().split('\n')[0].trim(),'miloroute_text_20261004','Preserve all other AVDs');
assert.equal(command(['shell','am','get-current-user']).trim(),'0');
assert.equal(command(['shell','pm','list','packages','-u','app.miloroute']).includes('package:app.miloroute'),false,'Preserve existing app');
assert.equal(command(['reverse','--list']).includes('tcp:4446'),false,'Preserve existing reverse');
const oldScale=command(['shell','settings','get','system','font_scale']).trim();assert.ok(['null','1','1.0'].includes(oldScale),'Owned emulator starts at default font size');
const directory=path.join(repo,'work/android-text-scale',phase+'-'+new Date().toISOString().replace(/[:.]/g,'-'));await mkdir(directory,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function sources(){const map={};async function tree(dir){for(const entry of await readdir(path.join(repo,dir),{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())await tree(file);else map[file]=sha(await readFile(path.join(repo,file)));}}for(const dir of ['public','shared','native/android/app/src/main'])await tree(dir);for(const file of ['native/android/scripts/build.mjs','native/android/tests/TextScaleRuntimeChecks.java','native/android/scripts/text-runtime.mjs','scripts/fixtures/navigation-phone.mjs'])map[file]=sha(await readFile(path.join(repo,file)));return map;}
const sourceHashes=await sources(),requests=[];
const noData=async()=>({status:'unavailable',stations:[]});
const navigation=phase==='planned'?navigationPhoneProvider():null;
const app=createApp({env:{},fuelProvider:{query:noData},chargingProvider:{query:noData},placesProvider:async()=>[],geographyProvider:navigation?.geographyProvider??{geocode:async()=>({status:'no-results',candidates:[]}),reverse:async()=>({status:'no-results',candidates:[]}),route:async()=>({status:'unavailable',routes:[]}),capabilities:()=>({geocoding:'test-only',routing:'test-only'})}});
const key=path.join(directory,'key.pem'),cert=path.join(directory,'cert.pem');let server,installed=false,reversed=false,failure,result;
try{
 run('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-keyout',key,'-out',cert,'-subj','/CN=Miloroute TEST ONLY','-addext','subjectAltName=IP:127.0.0.1','-addext','basicConstraints=critical,CA:TRUE']);
 server=https.createServer({key:await readFile(key),cert:await readFile(cert)},(req,res)=>{requests.push(req.url);app.emit('request',req,res);});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4446,'127.0.0.1',()=>resolve(undefined));});
 await writeFile(path.join(directory,'build.log'),run(process.execPath,['native/android/scripts/build.mjs','--instrumentation','--origin','https://127.0.0.1:4446','--host','127.0.0.1','--fixture-ca',cert],120000));
 const build=JSON.parse(await readFile(path.join(repo,'work/android-build/debug/build-summary.json'),'utf8'));assert.equal(build.instrumentation,true);assert.equal(build.productionSigned,false);assert.equal(sha(await readFile(build.apk)),build.sha256);
 command(['reverse','tcp:4446','tcp:4446']);reversed=true;assert.match(command(['install',build.apk]),/Success/);installed=true;
 const log=await new Promise((resolve,reject)=>{
  let log='',large=false,normal=false;
  const child=spawn(adb,['-s',serial,'shell','am','instrument','-w','-e','scenario',phase==='planned'?'planned-text-size':'text-size','-e','emulator_serial',serial,'app.miloroute/app.miloroute.TextScaleRuntimeChecks'],{cwd:repo});
  const timer=setTimeout(()=>{child.kill('SIGTERM');reject(new Error('Bounded text instrumentation timed out'));},120000);
  const consume=chunk=>{log+=chunk.toString();if(log.length>8*1024*1024){child.kill('SIGTERM');reject(new Error('Instrumentation output bound exceeded'));return;}
   try{if(!large&&/^INSTRUMENTATION_STATUS: phase=font-large$/m.test(log)){large=true;command(['shell','settings','put','system','font_scale','2.0']);}
    if(!normal&&/^INSTRUMENTATION_STATUS: phase=font-normal-background$/m.test(log)){normal=true;command(['shell','settings','put','system','font_scale','1.0']);}}
   catch(error){child.kill('SIGTERM');reject(error);}
  };
  child.stdout.on('data',consume);child.stderr.on('data',consume);child.on('error',reject);child.on('close',code=>{clearTimeout(timer);code===0?resolve(log):reject(new Error('Instrumentation process failed'));});
 });
 await writeFile(path.join(directory,'instrumentation.log'),log);
 const status=/^INSTRUMENTATION_RESULT: result=(PASS|FAIL)$/m.exec(log)?.[1];assert.ok(status);
 const samples=JSON.parse(/^INSTRUMENTATION_RESULT: samples=(.*)$/m.exec(log)?.[1]??'null');assert.ok(Array.isArray(samples));
 const screenshots=JSON.parse(/^INSTRUMENTATION_RESULT: screenshots=(.*)$/m.exec(log)?.[1]??'[]');
 for(const name of screenshots){
  assert.ok(['planned-default.png','planned-large-focused.png','planned-restored.png','planned-large-map.png'].includes(name));
  const captured=spawnSync(adb,['-s',serial,'exec-out','run-as','app.miloroute','cat','/data/user/0/app.miloroute/cache/'+name],{timeout:15000,maxBuffer:16*1024*1024});
  assert.equal(captured.status,0);assert.ok(captured.stdout.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));await writeFile(path.join(directory,name),captured.stdout);
 }
 const verifiedSourceHashes=await sources();assert.deepEqual(verifiedSourceHashes,sourceHashes);
 if(navigation&&status==='PASS')assert.deepEqual(navigation.calls,{geocode:2,roads:1,reverse:0},'Real UI must select both fixture addresses and one road without GPS');
 else if(!navigation)assert.ok(requests.every(url=>!url.startsWith('/api/geocod')&&!url.startsWith('/api/roads')&&!url.startsWith('/api/location')),'No supplier/position requests');
 result={status,phase,testOnly:true,checkedAt:new Date().toISOString(),checks:Number(/^INSTRUMENTATION_RESULT: checks=(\d+)$/m.exec(log)?.[1]),screenshots,fixtureCalls:navigation?.calls??null,failure:/^INSTRUMENTATION_RESULT: failure=(.*)$/m.exec(log)?.[1]??null,samples,apkSha256:build.sha256,sourceHashes,verifiedSourceHashes,requests,scope:phase==='planned'?'Actual API36 native taps and typed exact address choices generate synthetic selected road in real served planner; genuine OS font changes and background return preserve focused selected departure, page, route/pins and field rectangle above real IME. Controlled local providers, no live service, physical phone, process death or signed release.':'Actual API36 emulator system-font change in the initial served planner with providers disabled and no generated road; native WebView glyph growth, same unsaved Activity/WebView/page/input, foreground keyboard visibility, full focused-field geometry above actual native IME and background return. No selected-road native layout, physical device, sensor, supplier, production release or process-death acceptance.'};
}catch(error){failure=error;}
finally{
 const errors=[];const attempt=(name,fn)=>{try{fn();}catch(error){errors.push({name,error:String(error)});}};
 attempt('restore owned font setting',()=>command(oldScale==='null'?['shell','settings','delete','system','font_scale']:['shell','settings','put','system','font_scale',oldScale]));
 if(installed)attempt('remove own test app',()=>assert.match(command(['uninstall','app.miloroute']),/Success/));
 if(reversed)attempt('remove own reverse',()=>command(['reverse','--remove','tcp:4446']));
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}app.closeAllConnections();app.close();
 await rm(key,{force:true});await rm(cert,{force:true});
 const cleanup={fontRestored:command(['shell','settings','get','system','font_scale']).trim()===oldScale,appRemoved:!command(['shell','pm','list','packages','-u','app.miloroute']).includes('package:app.miloroute'),reverseRemoved:!command(['reverse','--list']).includes('tcp:4446'),privateFixtureMaterialRemoved:true,errors};
 await writeFile(path.join(directory,'cleanup.json'),JSON.stringify(cleanup,null,2)+'\n');
 if(result){result.cleanup=cleanup;if(errors.length||!cleanup.fontRestored||!cleanup.appRemoved||!cleanup.reverseRemoved)result.status='FAIL';await writeFile(path.join(directory,'verification.json'),JSON.stringify(result,null,2)+'\n');}
}
if(failure)throw failure;
console.log(JSON.stringify({status:result.status,phase,checks:result.checks,failure:result.failure,directory,cleanup:result.cleanup},null,2));
if(result.status!=='PASS')process.exitCode=1;
