import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn, spawnSync} from 'node:child_process';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=='--scenario'||!['organic-absent','organic-return'].includes(args[1])) {
  throw new Error('Choose exactly --scenario organic-absent or --scenario organic-return');
}
const scenario=args[1], serial=process.env.ANDROID_SERIAL, adb=process.env.ANDROID_ADB??'adb';
const avd='miloroute_maps_qa_20261002', organicPackage='app.organicmaps.web';
const organicApkBytes=63888223;
const organicSha256='d7dbdfc3cbfdbcce6d437f11147f2cd15384c03052d2b4594fd8c1c7777dd497';
const organicCertificateSha256='b9c7ae79a5a90270df08a132e536b9c666f5bef1f59b304fcecf8687865e4b5b';
const output=join(repo,'work/android-build'), apk=join(output,'debug/miloroute-debug.apk');
const artifacts=join(output,'runtime'), resultPath=join(artifacts,`${scenario}.json`);
mkdirSync(artifacts,{recursive:true});
// A validated attempt never retains a previous PASS or screenshot as its own evidence.
for(const file of [`${scenario}.json`,`${scenario}.log`,`${scenario}-failure.json`,`${scenario}.png`,`${scenario}-leg-1.png`,`${scenario}-leg-2.png`,`${scenario}-location-prompt.png`]) rmSync(join(artifacts,file),{force:true});
function command(args,binary=false) {
  const result=spawnSync(adb,['-s',serial,...args],{cwd:repo,encoding:binary?null:'utf8',timeout:90000,maxBuffer:16*1024*1024});
  if(result.error||result.status!==0) throw new Error(`ADB check failed: ${result.error??''}\n${binary?'':result.stdout+result.stderr}`);
  return binary?result.stdout:result.stdout+result.stderr;
}
function packagePaths(name) {
  const response=spawnSync(adb,['-s',serial,'shell','pm','path',name],{cwd:repo,encoding:'utf8',timeout:90000,maxBuffer:16*1024*1024});
  // API36 PackageManager returns exit 1 and no output for an absent package.
  if(!response.error&&response.status===1&&response.stdout===''&&response.stderr==='') return [];
  if(response.error||response.status!==0||response.stderr!=='') throw new Error(`ADB package lookup failed: ${response.error??''}\n${response.stdout}${response.stderr}`);
  const result=response.stdout.trim();
  if(!result) return [];
  return result.split(/\r?\n/).map(line=>{
    if(!/^package:\/data\/app\/[A-Za-z0-9_+/.=~\-]+\.apk$/.test(line)) throw new Error('Unexpected installed package APK path');
    return line.slice('package:'.length);
  });
}
function installedOrganicHash(path) {
  // Only this already validated installed-package APK read gets a larger bound.
  // Screenshots, logs and all other ADB commands retain their 16 MiB limit.
  const result=spawnSync(adb,['-s',serial,'exec-out','cat',path],{cwd:repo,encoding:null,timeout:90000,maxBuffer:organicApkBytes+1024});
  if(result.error||result.status!==0||result.stderr?.length) throw new Error(`Installed Organic Maps APK read failed: ${result.error??result.status}`);
  if(result.stdout.length!==organicApkBytes) throw new Error('Installed Organic Maps APK size does not match the pinned official release');
  return createHash('sha256').update(result.stdout).digest('hex');
}
function resumedPackage(activity,window) {
  const resumed=/\b(?:mResumedActivity|topResumedActivity|ResumedActivity):?\s*ActivityRecord\{[^\n]*?\bu\d+\s+([\w.]+)\//.exec(activity)?.[1];
  const focused=/\bmCurrentFocus=Window\{[^\n]*?\bu\d+\s+([\w.]+)\//.exec(window)?.[1];
  return {resumed:resumed??null,focused:focused??null};
}
let verifiedDevice=false, installed=false, install='', observations=[];
try {
  if(serial!=='emulator-5556') throw new Error('Organic Maps checks require explicit ANDROID_SERIAL=emulator-5556');
const summary=JSON.parse(readFileSync(join(output,'debug/build-summary.json'),'utf8'));
if(summary.instrumentation!==true||summary.mode!=='local-debug'||summary.productionSigned!==false
    ||summary.configured!==true||summary.fixtureCA!==true||summary.serviceOrigin!=='https://127.0.0.1:4444'
    ||summary.targetSdk!==36||summary.apk!==apk
    ||createHash('sha256').update(readFileSync(apk)).digest('hex')!==summary.sha256) {
  throw new Error('Organic Maps checks require the hash-matched API36 instrumented local-debug HTTPS fixture APK');
}
  if(command(['get-serialno']).trim()!==serial||command(['shell','getprop','ro.kernel.qemu']).trim()!=='1'
      ||command(['emu','avd','name']).trim().split('\n')[0].trim()!==avd
      ||command(['shell','getprop','ro.build.version.sdk']).trim()!=='36'
      ||!['ranchu','goldfish'].includes(command(['shell','getprop','ro.hardware']).trim())
      ||!/^sdk_gphone/.test(command(['shell','getprop','ro.product.model']).trim())) {
    throw new Error('Organic Maps checks require the exact owned API36 Android SDK emulator AVD');
  }
  verifiedDevice=true;
  const power=command(['shell','dumpsys','power']), policy=command(['shell','dumpsys','window','policy']);
  const keyguard=policy.split('KeyguardServiceDelegate')[1]??'';
  if(!/\bmWakefulness=Awake\b/.test(power)||!/\bshowing=false\b/.test(keyguard)||!/\binputRestricted=false\b/.test(keyguard)) {
    throw new Error('Owned Organic Maps emulator must already be awake and unlocked; runner never changes lock state');
  }
  const active=resumedPackage(command(['shell','dumpsys','activity','activities']),command(['shell','dumpsys','window']));
  const permitted=['app.miloroute','com.google.android.apps.nexuslauncher','com.android.launcher3'];
  if(!permitted.includes(active.resumed)||!permitted.includes(active.focused)) {
    throw new Error(`Owned Organic Maps emulator has another active app: ${JSON.stringify(active)}`);
  }
  if(packagePaths('app.organicmaps').length) throw new Error('Controlled web-package fallback requires standard Organic Maps package absent');
  const organicPaths=packagePaths(organicPackage);
  let officialRelease;
  if(scenario==='organic-absent') {
    if(organicPaths.length) throw new Error('Absent scenario requires both real Organic Maps packages absent');
  } else {
    if(organicPaths.length!==1) throw new Error('Return scenario requires one installed official Organic Maps web release APK');
    if(installedOrganicHash(organicPaths[0])!==organicSha256) throw new Error('Installed Organic Maps APK does not match the pinned official release');
    const metadata=command(['shell','dumpsys','package',organicPackage]);
    if(!/\bversionCode=26092932\b/.test(metadata)) throw new Error('Installed Organic Maps version does not match the pinned official release');
    officialRelease={package:organicPackage,versionCode:26092932,sha256:organicSha256,certificateSha256:organicCertificateSha256,
      release:'2026.09.29-32-android/OrganicMaps-26092932-web-release.apk',authentication:'Exact installed APK SHA256 matches the official release; certificate is the release pin, not a separate runtime signer inspection.'};
  }
  // All device, build and scenario checks precede the first mutation.
  install=command(['install','-r',apk]); installed=true;
  const instrumentArgs=['shell','am','instrument','-w','-e','scenario',scenario,'-e','emulator_serial',serial,'-e','avd_name',avd,'-e','organic_package',organicPackage,
    'app.miloroute/app.miloroute.NativeRuntimeChecks'];
  let log='', phaseError;
  const seen=new Set();
  const child=spawn(adb,['-s',serial,...instrumentArgs],{cwd:repo,stdio:['ignore','pipe','pipe']});
  const timer=setTimeout(()=>{phaseError=new Error('Organic Maps instrumentation exceeded 90 seconds');child.kill('SIGTERM');},90000);
  function consume(chunk) {
    log+=chunk.toString();
    writeFileSync(join(artifacts,`${scenario}.log`),`${install}\n${log}`);
    if(Buffer.byteLength(log)>16*1024*1024) {phaseError=new Error('Organic Maps instrumentation output exceeded 16 MiB');child.kill('SIGTERM');return;}
    for(const phase of ['organic-leg-1-opened','organic-leg-2-opened']) {
      if(seen.has(phase)||!new RegExp(`^INSTRUMENTATION_STATUS: phase=${phase}$`,'m').test(log)) continue;
      seen.add(phase);
      try {
        const activity=command(['shell','dumpsys','activity','activities']), window=command(['shell','dumpsys','window']);
        const actual=resumedPackage(activity,window);
        observations.push({phase,observedAt:new Date().toISOString(),...actual});
        if(scenario!=='organic-return'||actual.resumed!==organicPackage||actual.focused!==organicPackage) throw new Error(`Actual resumed Organic Maps package was not proved at ${phase}: ${JSON.stringify(actual)}`);
      } catch(error) {phaseError=error;child.kill('SIGTERM');}
    }
  }
  child.stdout.on('data',consume); child.stderr.on('data',consume);
  const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve);}).finally(()=>clearTimeout(timer));
  if(phaseError) throw phaseError;
  if(code!==0||!/^INSTRUMENTATION_RESULT: result=PASS$/m.test(log)||!/^INSTRUMENTATION_CODE: -1$/m.test(log)) throw new Error('Organic Maps instrumentation did not pass');
  const checks=Number(/^INSTRUMENTATION_RESULT: checks=(\d+)$/m.exec(log)?.[1]);
  if(!Number.isSafeInteger(checks)||checks<1) throw new Error('Organic Maps instrumentation did not report assertions');
  const positiveReport=JSON.parse(/^INSTRUMENTATION_RESULT: positiveReport=(.+)$/m.exec(log)?.[1]??'null');
  if(!positiveReport?.testOnly||positiveReport.scenario!==scenario) throw new Error('Organic Maps report scenario or TEST ONLY provenance is invalid');
  const installedMap=scenario==='organic-return', count=installedMap?2:1;
  const native=positiveReport.nativeObservations, dispatches=positiveReport.dispatches, legs=positiveReport.legs;
  if(positiveReport.marker!=='TEST ONLY'||positiveReport.installedApp!==installedMap||positiveReport.launchOnly!==true
      ||!Number.isSafeInteger(positiveReport.readyCount)||positiveReport.readyCount<(installedMap?3:1)
      ||positiveReport.first?.calls!==1||positiveReport.first.error!==null||positiveReport.first.result?.opened!==installedMap
      ||positiveReport.second?.calls!==(installedMap?1:0)||positiveReport.second.error!==null
      ||installedMap&&positiveReport.second.result?.opened!==true
      ||positiveReport.haptic?.calls!==count||positiveReport.haptic.error!==null||typeof positiveReport.haptic.result?.performed!=='boolean'
      ||Object.hasOwn(positiveReport,'permissionsDenied')&&(!Number.isInteger(positiveReport.permissionsDenied)||positiveReport.permissionsDenied<0||positiveReport.permissionsDenied>1)
      ||!Array.isArray(native)||native.length!==count||!Array.isArray(dispatches)||!Array.isArray(legs)||legs.length!==2) {
    throw new Error('Organic Maps result did not prove honest dispatch, foreground return and a separate native action');
  }
  const permissionDenial=positiveReport.permissionDenial;
  if(positiveReport.permissionsDenied===1) {
    if(!installedMap||permissionDenial?.observed!==true||permissionDenial.denied!==true
        ||permissionDenial.appPackage!==organicPackage||permissionDenial.permission!=='location'
        ||!['com.google.android.permissioncontroller','com.android.permissioncontroller'].includes(permissionDenial.controller)
        ||!['com.google.android.permissioncontroller:id/permission_deny_button','com.android.permissioncontroller:id/permission_deny_button'].includes(permissionDenial.buttonId)
        ||!["Don’t allow","Don't allow"].includes(permissionDenial.buttonText)) {
      throw new Error('Organic Maps permission denial lacks exact observed OS provenance');
    }
  } else if(permissionDenial&&(permissionDenial.observed!==false||permissionDenial.denied!==false)) {
    throw new Error('Organic Maps permission observation contradicts its denial count');
  }
  const labels=['Tour Eiffel, Paris','Arc de Triomphe, Paris','Musée du Louvre, Paris'];
  const coordinates=['48.8584,2.2945','48.8738,2.295','48.8606,2.3364'];
  for(let index=0;index<2;index++) {
    const leg=legs[index],url=new URL(leg.url);
    if(url.origin!=='https://omaps.app'||url.pathname!=='/route'||url.hash||url.username||url.password
        ||[...url.searchParams].length!==5||url.searchParams.get('sll')!==coordinates[index]
        ||url.searchParams.get('dll')!==coordinates[index+1]||url.searchParams.get('saddr')!==labels[index]
        ||url.searchParams.get('daddr')!==labels[index+1]||url.searchParams.get('type')!=='vehicle'
        ||leg.origin?.label!==labels[index]||leg.destination?.label!==labels[index+1]) throw new Error('Organic Maps ordered public-landmark leg identity changed');
  }
  if(dispatches.some(item=>!Number.isInteger(item.leg)||item.leg<1||item.leg>count
      ||item.action!=='android.intent.action.VIEW'||!['app.organicmaps',organicPackage].includes(item.package)
      ||item.url!==legs[item.leg-1].url)) throw new Error('Organic Maps dispatch report contains an unexpected intent');
  for(let leg=1;leg<=count;leg++) {
    const attempts=dispatches.filter(item=>item.leg===leg), observation=native[leg-1], returned=observation?.returned;
    if(attempts.length!==2||attempts[0].package!=='app.organicmaps'||attempts[1].package!==organicPackage||observation?.leg!==leg
        ||returned?.foreground!==true||returned.pageReady!==true||returned.port!==true
        ||returned.webVisible!==true||returned.windowFocused!==true||returned.nativeOverlayVisible!==false
        ||installedMap&&(attempts.at(-1).package!==organicPackage||observation.activePackage!==organicPackage
          ||observation.opened?.foreground!==false||observation.opened?.port!==false)) {
      throw new Error('Organic Maps per-leg observation did not prove an honest installed-app launch and ready return');
    }
  }
  function capture(path,expected,filename) {
    if(path!==`/data/user/0/app.miloroute/cache/${expected}`) throw new Error('Unexpected app-owned Organic Maps screenshot path');
    const png=command(['exec-out','run-as','app.miloroute','cat',path],true);
    if(!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw new Error('Organic Maps screenshot is not a PNG');
    const destination=join(artifacts,filename);writeFileSync(destination,png);return destination;
  }
  const screenshot=capture(/^INSTRUMENTATION_RESULT: screenshot=(.+)$/m.exec(log)?.[1],`android-${scenario}.png`,`${scenario}.png`);
  const organicScreenshots={};
  if(scenario==='organic-return') {
    if(observations.length!==2||!seen.has('organic-leg-1-opened')||!seen.has('organic-leg-2-opened')) throw new Error('Both actual Organic Maps foreground dispatches must be observed');
    const images=JSON.parse(/^INSTRUMENTATION_RESULT: organicScreenshots=(.+)$/m.exec(log)?.[1]??'null');
    organicScreenshots.first=capture(images?.first,'android-organic-leg-1.png',`${scenario}-leg-1.png`);
    organicScreenshots.second=capture(images?.second,'android-organic-leg-2.png',`${scenario}-leg-2.png`);
  }
  const organicPermissionScreenshot=positiveReport.permissionsDenied===1
    ?capture(/^INSTRUMENTATION_RESULT: organicPermissionScreenshot=(.+)$/m.exec(log)?.[1],'android-organic-location-prompt.png',`${scenario}-location-prompt.png`):undefined;
  const result={result:'PASS',testOnly:true,scenario,checks,serial,avd,apkSha256:summary.sha256,positiveReport,observations,officialRelease,
    screenshot,organicScreenshots,organicPermissionScreenshot,log:join(artifacts,`${scenario}.log`),
    limits:'Controlled TEST ONLY ordered leg launch and return on a disposable SDK emulator. No route calculation, downloaded map coverage, traffic, arrival, physical-device navigation, production GPS or provider account acceptance is proved.'};
  writeFileSync(resultPath,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
} catch(error) {
  rmSync(resultPath,{force:true});
  const failure={result:'FAIL',testOnly:true,scenario,serial:serial??null,avd,verifiedDevice,installed,error:String(error?.message??error),observations};
  writeFileSync(join(artifacts,`${scenario}-failure.json`),JSON.stringify(failure,null,2)+'\n');
  if(verifiedDevice&&installed) {
    try {command(['shell','am','force-stop','app.miloroute']);} catch(cleanupError) {console.error(`Miloroute stop failed: ${cleanupError.message}`);}
  }
  throw error;
}
