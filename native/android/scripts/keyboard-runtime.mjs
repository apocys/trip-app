/** TEST ONLY: explicitly selected physical Fold keyboard/rotation; no permission or global setting writes. */
import https from 'node:https';
import {createHash} from 'node:crypto';
import {existsSync,chmodSync,cpSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createApp} from '../../../server/app.mjs';
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const args=process.argv.slice(2);
if(args.length!==4||args[0]!=='--scenario'||args[1]!=='keyboard-rotation'||args[2]!=='--phase'||!['red','green'].includes(args[3]))throw new Error('Use only --scenario keyboard-rotation --phase red|green');
const phase=args[3],serial=process.env.ANDROID_SERIAL,adb=process.env.ANDROID_ADB??'/opt/homebrew/share/android-commandlinetools/platform-tools/adb';
if(process.env.MILOROUTE_PHYSICAL_KEYBOARD_TEST!=='1'||!serial||!/[A-Za-z0-9]/.test(serial)||!/^[-A-Za-z0-9_.:]{1,64}$/.test(serial)||serial.startsWith('emulator-'))throw new Error('Physical UI input requires explicit ANDROID_SERIAL and MILOROUTE_PHYSICAL_KEYBOARD_TEST=1');
const directory=join(repo,'work/android-keyboard/runs',phase+'-'+new Date().toISOString().replace(/[:.]/g,'-'));mkdirSync(directory,{recursive:true});
function run(binary,params,timeout=60000){const r=spawnSync(binary,params,{cwd:repo,encoding:'utf8',timeout,maxBuffer:16*1024*1024});if(r.error||r.status!==0)throw new Error('Bounded command failed: '+(r.error?.message??r.stderr));return r.stdout+r.stderr;}
const command=params=>run(adb,['-s',serial,...params]);
if(command(['get-serialno']).trim()!==serial||command(['shell','getprop','ro.product.model']).trim()!=='SM-F946B'||command(['shell','getprop','ro.kernel.qemu']).trim()==='1'||command(['shell','am','get-current-user']).trim()!=='0')throw new Error('Declared physical phone/current user precondition failed');
if(command(['shell','pm','list','packages','--user','0','app.miloroute']).includes('package:app.miloroute')||command(['shell','pm','list','packages','-u','app.miloroute']).includes('package:app.miloroute'))throw new Error('Preserve existing app; physical test requires absent app.miloroute without replacement');
const power=command(['shell','dumpsys','power']),policy=command(['shell','dumpsys','window','policy']);
if(!/mWakefulness=Awake/.test(power)||!/(?:showing|mShowingLockscreen|isKeyguardShowing)=false/.test(policy))throw new Error('Physical keyboard test requires already awake unlocked phone');
const locationBefore=command(['shell','cmd','location','is-location-enabled','--user','0']).trim();
if(command(['reverse','--list']).split('\n').some(line=>/\btcp:4444\b/.test(line)))throw new Error('Fixture port reverse already exists; preserve it');
const hashes={};const source=join(repo,'public');function hash(dir,target=hashes){for(const entry of readdirSync(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory())hash(path,target);else target[relative(source,path)]=createHash('sha256').update(readFileSync(path)).digest('hex');}}hash(source);
const mirror=join(directory,'public');cpSync(source,mirror,{recursive:true});cpSync(join(repo,'shared'),join(directory,'shared'),{recursive:true});
writeFileSync(join(directory,'source-manifest.json'),JSON.stringify({testOnly:true,phase,sourceHashes:hashes,nativeSourceHashes:Object.fromEntries(['native/android/app/src/main/AndroidManifest.xml','native/android/app/src/main/java/app/miloroute/MainActivity.java'].map(path=>[path,createHash('sha256').update(readFileSync(join(repo,path))).digest('hex')])),scope:'Frozen unchanged public DOM; passive read-only native/DOM telemetry; physical IME and Activity-only orientation.'},null,2)+'\n');
const key=join(directory,'fixture-key.pem'),cert=join(directory,'fixture-ca.pem');

const noData=async()=>({status:'unavailable',stations:[],sourceUrl:'',disclosure:'TEST ONLY keyboard fixture; providers disabled.'});
const app=createApp({publicDir:mirror,env:{},fuelProvider:{query:noData},chargingProvider:{query:noData},placesProvider:async()=>[],geographyProvider:{geocode:async()=>({status:'no-results',candidates:[]}),reverse:async()=>({status:'no-results',candidates:[]}),route:async()=>({status:'unavailable',routes:[]}),capabilities:()=>({geocoding:'test-only',routing:'test-only'})}});
const requests=[];let server;
let installed=false,reversed=false,result,error;
try{
 run('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-sha256','-days','2','-keyout',key,'-out',cert,'-subj','/CN=Miloroute TEST ONLY loopback','-addext','subjectAltName=IP:127.0.0.1','-addext','basicConstraints=critical,CA:TRUE']);chmodSync(key,0o600);
 server=https.createServer({key:readFileSync(key),cert:readFileSync(cert)},(req,res)=>{requests.push({method:req.method,path:req.url,time:Date.now()});app.emit('request',req,res);});
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(4444,'127.0.0.1',ok);});
 writeFileSync(join(directory,'build.log'),run(process.execPath,[join(repo,'native/android/scripts/build.mjs'),'--keyboard-instrumentation','--origin','https://127.0.0.1:4444','--host','127.0.0.1','--fixture-ca',cert],120000));
 const summary=JSON.parse(readFileSync(join(repo,'work/android-build/debug/build-summary.json')));
 if(!summary.keyboardInstrumentation||summary.instrumentation||summary.mode!=='local-debug'||!summary.fixtureCA||summary.serviceOrigin!=='https://127.0.0.1:4444'||summary.sha256!==createHash('sha256').update(readFileSync(summary.apk)).digest('hex'))throw new Error('Exact current keyboard-only debug fixture APK required');
 command(['reverse','tcp:4444','tcp:4444']);reversed=true;
 const install=command(['install',summary.apk]);if(!install.includes('Success'))throw new Error('Fresh nonreplacement debug install failed');installed=true;
 const log=await new Promise((ok,fail)=>{let text='';const child=spawn(adb,['-s',serial,'shell','am','instrument','-w','-e','scenario','keyboard-rotation','-e','physical_serial',serial,'app.miloroute/app.miloroute.KeyboardRuntimeChecks'],{cwd:repo,stdio:['ignore','pipe','pipe']});const timer=setTimeout(()=>{child.kill('SIGTERM');fail(new Error('Bounded physical instrumentation timed out'));},150000);const consume=chunk=>{text+=chunk.toString();writeFileSync(join(directory,'instrumentation.log'),text);if(text.length>16*1024*1024){child.kill('SIGTERM');fail(new Error('Instrumentation output exceeded bound'));}};child.stdout.on('data',consume);child.stderr.on('data',consume);child.on('error',fail);child.on('close',code=>{clearTimeout(timer);if(code!==0)fail(new Error('Physical instrumentation exited unexpectedly'));else ok(text);});});
 writeFileSync(join(directory,'instrumentation.log'),log);
 const status=/^INSTRUMENTATION_RESULT: result=(PASS|FAIL)$/m.exec(log)?.[1],failure=/^INSTRUMENTATION_RESULT: failure=(.*)$/m.exec(log)?.[1],checks=Number(/^INSTRUMENTATION_RESULT: checks=(\d+)$/m.exec(log)?.[1]);
 const screenshots=JSON.parse(/^INSTRUMENTATION_RESULT: screenshots=(.*)$/m.exec(log)?.[1]??'[]');
 for(const name of screenshots){if(!['keyboard-portrait-address.png','keyboard-landscape-address.png','keyboard-landscape-decimal.png'].includes(name))throw new Error('Unexpected screenshot path');const captured=spawnSync(adb,['-s',serial,'exec-out','run-as','app.miloroute','cat','/data/user/0/app.miloroute/cache/'+name],{cwd:repo,timeout:15000,maxBuffer:16*1024*1024});if(captured.status!==0||!captured.stdout.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error('Own test-app screenshot pull failed');writeFileSync(join(directory,name),captured.stdout);}
 const samples=JSON.parse(/^INSTRUMENTATION_RESULT: samples=(.*)$/m.exec(log)?.[1]??'null');
 if(!status||!Array.isArray(samples)||!Number.isSafeInteger(checks)||!/^INSTRUMENTATION_CODE: -1$/m.test(log))throw new Error('Physical instrumentation returned incomplete result');
 const currentHashes={};hash(source,currentHashes);if(JSON.stringify(hashes)!==JSON.stringify(currentHashes))throw new Error('Public source changed during physical acceptance; evidence rejected');
 result={testOnly:true,result:status,phase,checks,failure,samples,screenshots,apkSha256:summary.sha256,model:'SM-F946B',sourcesDisabled:true,publicUnchanged:true,limits:'Physical Samsung software IME and own Activity rotation only. No permission, GPS, sensor, notifications, global keyboard/rotation/trust, external-provider, share or navigation action. No process-death claim.'};
}catch(value){error=value;}
finally{
 const cleanupErrors=[];const attempt=(label,action)=>{try{return action();}catch(value){cleanupErrors.push({label,error:String(value)});return undefined;}};
 let temporaryAppRemoved=!installed,ownedReverseRemoved=!reversed;
 if(installed){
  attempt('stop temporary app',()=>command(['shell','am','force-stop','app.miloroute']));
  attempt('remove temporary app',()=>{if(!command(['uninstall','app.miloroute']).includes('Success'))throw new Error('Uninstall did not report success');});
  attempt('verify temporary app absent',()=>{temporaryAppRemoved=!command(['shell','pm','list','packages','-u','app.miloroute']).includes('package:app.miloroute');if(!temporaryAppRemoved)throw new Error('Temporary app remains installed/known');});
 }
 if(reversed){
  attempt('remove owned reverse',()=>command(['reverse','--remove','tcp:4444']));
  attempt('verify owned reverse absent',()=>{ownedReverseRemoved=!command(['reverse','--list']).split('\n').some(line=>/\btcp:4444\b/.test(line));if(!ownedReverseRemoved)throw new Error('Owned reverse remains registered');});
 }
 if(server)await new Promise(ok=>server.close(()=>ok()));attempt('close fixture app',()=>app.close());
 attempt('remove fixture private key',()=>rmSync(key,{force:true}));attempt('remove fixture certificate',()=>rmSync(cert,{force:true}));
 const locationAfter=attempt('read unchanged Location state',()=>command(['shell','cmd','location','is-location-enabled','--user','0']).trim());
 const cleanup={testOnly:true,temporaryAppRemoved,ownedReverseRemoved,locationUnchanged:locationBefore===locationAfter,fixtureKeyAndCertificateRemoved:!existsSync(key)&&!existsSync(cert),noExistingPackageReplaced:true,errors:cleanupErrors};
 if(!cleanup.locationUnchanged)cleanupErrors.push({label:'verify Location unchanged',error:'Location state differs or could not be read'});
 if(cleanupErrors.length&&result){result.result='FAIL';result.failure='Required cleanup could not be fully verified';}
 writeFileSync(join(directory,'cleanup.json'),JSON.stringify(cleanup,null,2)+'\n');writeFileSync(join(directory,'requests.json'),JSON.stringify(requests,null,2)+'\n');
 if(result){result.cleanup=cleanup;writeFileSync(join(directory,'verification.json'),JSON.stringify(result,null,2)+'\n');}
 if(cleanupErrors.length)error=new Error('Physical test cleanup failed; see private cleanup.json'+(error?' after an earlier run failure':''));
}
if(error)throw error;
console.log(JSON.stringify({testOnly:true,result:result.result,phase,checks:result.checks,failure:result.failure,artifacts:directory,cleanup:result.cleanup},null,2));
if(result.result!=='PASS')process.exitCode=1;
