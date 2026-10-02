import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
let scenario = 'passive';
if (args.length) {
  if (args.length !== 2 || args[0] !== '--scenario' || !['passive', 'share-return', 'location-reminder', 'reminder-cancel'].includes(args[1])) {
    throw new Error('Use --scenario share-return, location-reminder or reminder-cancel for isolated emulator checks, or keep the passive default');
  }
  scenario = args[1];
}
const output = join(repo, 'work/android-build');
const summary = JSON.parse(readFileSync(join(output, 'debug/build-summary.json'), 'utf8'));
const apk = join(output, 'debug/miloroute-debug.apk');
if (!summary.instrumentation || summary.mode !== 'local-debug' || summary.productionSigned
    || summary.apk !== apk || createHash('sha256').update(readFileSync(apk)).digest('hex') !== summary.sha256) {
  throw new Error('Build a current local-debug APK with --instrumentation before running runtime checks');
}
const serial = process.env.ANDROID_SERIAL ?? 'emulator-5554';
const adb = process.env.ANDROID_ADB ?? 'adb';
const cancellation = scenario === 'reminder-cancel';
const device = scenario === 'location-reminder' || cancellation;
const positive = scenario !== 'passive';
if (positive && (!process.env.ANDROID_SERIAL || !/^emulator-[0-9]+$/.test(serial))) {
  throw new Error('Positive UI input requires an explicitly selected Android emulator serial');
}
if (positive && (!summary.configured || !summary.fixtureCA || summary.serviceOrigin !== 'https://127.0.0.1:4444')) {
  throw new Error('Positive UI input requires the exact HTTPS127.0.0.1:4444 instrumented debug fixture and its debug-only CA');
}
if (device && serial !== 'emulator-5556') throw new Error('Location/reminder permissions are restricted to the exclusively owned disposable emulator-5556');
const mode = device ? `${scenario}-fixture` : positive ? 'share-return-fixture' : summary.configured ? 'configured-fixture' : 'unconfigured';
const artifacts = join(output, 'runtime');
mkdirSync(artifacts, { recursive: true });
function command(args, binary = false) {
  const result = spawnSync(adb, ['-s', serial, ...args], { cwd: repo, encoding: binary ? null : 'utf8', timeout: positive ? 90000 : 60000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`ADB test command failed: ${result.error ?? ''}\n${binary ? '' : result.stdout + result.stderr}`);
  return binary ? result.stdout : result.stdout + result.stderr;
}
function activeMiloAlarms(dump) {
  const lines = dump.split('\n'), matches = [];
  for (let index = 0; index < lines.length; index++) {
    if (!/\bAlarm\{[^}\n]*\bapp\.miloroute\}/.test(lines[index])) continue;
    matches.push(lines[index]);
    // History also contains the reminder tag. Require an actual active Alarm record.
    for (const line of lines.slice(index + 1, index + 8)) {
      if (/\bAlarm\{/.test(line)) break;
      if (line.includes('app.miloroute')) matches.push(line);
    }
  }
  return matches;
}
if (positive && (command(['get-serialno']).trim() !== serial
    || command(['shell', 'getprop', 'ro.kernel.qemu']).trim() !== '1')) {
  throw new Error('Positive UI input is restricted to a verified running Android emulator');
}
if (device) {
  if (cancellation && command(['shell','getprop','ro.build.version.sdk']).trim() !== '36') throw new Error('Reminder cancellation requires the owned API36 AVD');
  if (command(['emu', 'avd', 'name']).trim().split('\n')[0].trim() !== 'miloroute_device_qa_20261002') {
    throw new Error('Location/reminder requires the exact disposable TEST ONLY AVD');
  }
  const focus = /mCurrentFocus=.*?u[0-9]+ ([a-zA-Z0-9_.]+)\//.exec(command(['shell', 'dumpsys', 'window']))?.[1];
  if (!['app.miloroute', 'com.google.android.apps.nexuslauncher', 'com.android.launcher3'].includes(focus)) {
    throw new Error(`Disposable emulator has another active app; no UI input allowed: ${focus}`);
  }
}
// A failed validated run must not leave an older PASS looking like its current result.
rmSync(join(artifacts, `${mode}.json`), { force: true });
if (device) rmSync(join(artifacts, `${scenario}-alarm-registration.json`), { force: true });
const install = command(['install', '-r', apk]);
const instrumentArgs = ['shell', 'am', 'instrument', '-w'];
if (process.env.MILOROUTE_REPORT_READY_KEY) instrumentArgs.push('-e', 'report_ready_key', process.env.MILOROUTE_REPORT_READY_KEY);
if (positive) instrumentArgs.push('-e', 'scenario', scenario, '-e', 'emulator_serial', serial);
instrumentArgs.push('app.miloroute/app.miloroute.NativeRuntimeChecks');
let gpsInjected = false, alarmRegistration = null, cancellationAlarms = {};
async function deviceInstrumentation() {
  let log = '', phaseChain = Promise.resolve(), phaseError, listeningSeen = false, scheduledSeen = false;
  const process = spawn(adb, ['-s', serial, ...instrumentArgs], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] });
  const timeout = setTimeout(() => { phaseError = new Error('Isolated device instrumentation exceeded its bounded observation'); process.kill('SIGTERM'); }, cancellation ? 155000 : 125000);
  const consume = chunk => {
    log += chunk.toString();
    writeFileSync(join(artifacts, `${mode}.log`), `${install}\n${log}`);
    if (log.length > 16 * 1024 * 1024) { phaseError = new Error('Instrumentation output exceeded its bound'); process.kill('SIGTERM'); return; }
    if (!listeningSeen && /^INSTRUMENTATION_STATUS: phase=location-listening$/m.test(log)) {
      listeningSeen = true;
      phaseChain = phaseChain.then(() => {
        const locationState = command(['shell', 'dumpsys', 'location']);
        if (!locationState.includes('app.miloroute')) throw new Error('No actual test-app LocationManager registration before GPS injection');
        const response = command(['emu', 'geo', 'fix', '2.2945', '48.8584']);
        if (!response.trim().endsWith('OK')) throw new Error('Emulator refused the simulated public-landmark GPS fix');
        gpsInjected = true;
      }).catch(error => { phaseError = error; process.kill('SIGTERM'); });
    }
    if (!scheduledSeen && /^INSTRUMENTATION_STATUS: phase=reminder-scheduled$/m.test(log)) {
      scheduledSeen = true;
      phaseChain = phaseChain.then(() => {
        if (!gpsInjected) throw new Error('Reminder scheduling phase preceded the genuine GPS path');
        const dump = command(['shell', 'dumpsys', 'alarm']);
        const matching = activeMiloAlarms(dump);
        if (!matching.some(line => line.includes('TRIP_REMINDER'))) throw new Error('No actual TEST ONLY reminder AlarmManager registration');
        alarmRegistration = { testOnly: true, registered: true, observedAt: new Date().toISOString(), lines: matching };
        writeFileSync(join(artifacts, `${scenario}-alarm-registration.json`), JSON.stringify(alarmRegistration, null, 2) + '\n');
      }).catch(error => { phaseError = error; process.kill('SIGTERM'); });
    }
    for (const [phase, key] of [['reminder-cleared-before-due','clearedBefore'], ['reminder-delivery-scheduled','deliveryScheduled'], ['reminder-cleared-after-delivery','clearedAfter']]) {
      if (!cancellation || cancellationAlarms[key] || !new RegExp(`^INSTRUMENTATION_STATUS: phase=${phase}$`,'m').test(log)) continue;
      cancellationAlarms[key] = {pending:true};
      phaseChain = phaseChain.then(() => {
        const matching=activeMiloAlarms(command(['shell','dumpsys','alarm']));
        if(key==='deliveryScheduled' ? !matching.some(line=>line.includes('TRIP_REMINDER')) : matching.length !== 0) {
          throw new Error(`Actual fixed reminder AlarmManager state did not match ${phase}`);
        }
        cancellationAlarms[key]={testOnly:true,observedAt:new Date().toISOString(),registered:key==='deliveryScheduled',lines:matching};
        writeFileSync(join(artifacts, `${scenario}-alarm-registration.json`),JSON.stringify({first:alarmRegistration,...cancellationAlarms},null,2)+'\n');
      }).catch(error=>{phaseError=error;process.kill('SIGTERM');});
    }
  };
  process.stdout.on('data', consume); process.stderr.on('data', consume);
  const code = await new Promise((resolve, reject) => { process.on('error', reject); process.on('close', resolve); }).finally(() => clearTimeout(timeout));
  await phaseChain;
  writeFileSync(join(artifacts, `${mode}.log`), `${install}\n${log}`);
  if (phaseError) throw phaseError;
  if (code !== 0 || !gpsInjected || !alarmRegistration) throw new Error('Isolated device instrumentation did not prove both genuine native phases');
  return log;
}
if (device) {
  const permissions = command(['shell', 'dumpsys', 'package', 'app.miloroute']);
  for (const name of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) {
    const record = new RegExp(`android\\.permission\\.${name}: granted=false, flags=\\[([^\\]]*)\\]`).exec(permissions);
    if (!record || /USER_SET|USER_FIXED|ONE_TIME/.test(record[1])) throw new Error(`Disposable app permission must be fresh, denied and never pregranted: ${name}, record=${record?.[0] ?? 'absent'}`);
  }
  if (activeMiloAlarms(command(['shell', 'dumpsys', 'alarm'])).length) throw new Error('Disposable test app already has a pending reminder');
}
let deviceFinished = false, retainedPending = false;
function restoreDevicePermissions() {
  const current = command(['shell', 'dumpsys', 'package', 'app.miloroute']);
  for (const name of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) {
    if (current.includes(`android.permission.${name}: granted=true`)) command(['shell', 'pm', 'revoke', 'app.miloroute', `android.permission.${name}`]);
    command(['shell', 'pm', 'clear-permission-flags', 'app.miloroute', `android.permission.${name}`, 'user-set', 'user-fixed']);
  }
  const restored = command(['shell', 'dumpsys', 'package', 'app.miloroute']);
  for (const name of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) {
    if (!restored.includes(`android.permission.${name}: granted=false`)) throw new Error('Disposable permission cleanup did not verify denial');
  }
  writeFileSync(join(artifacts, `${scenario}-permission-cleanup.json`), JSON.stringify({testOnly:true,serial,permissionsDenied:true},null,2)+'\n');
}
try {
const log = device ? await deviceInstrumentation() : command(instrumentArgs);
const logPath = join(artifacts, `${mode}.log`);
writeFileSync(logPath, `${install}\n${log}`);
if (!(device ? /^INSTRUMENTATION_RESULT: result=(PASS|SCHEDULED_ONLY)$/m.test(log) : /^INSTRUMENTATION_RESULT: result=PASS$/m.test(log)) || !/^INSTRUMENTATION_CODE: -1$/m.test(log)) throw new Error(`Native runtime checks failed; inspect ${logPath}\n${log}`);
const checks = Number(/^INSTRUMENTATION_RESULT: checks=(\d+)$/m.exec(log)?.[1]);
if (!Number.isSafeInteger(checks) || checks < 1) throw new Error('Native runtime checks did not report a valid assertion count');
function capture(field, expected, filename) {
  const path = new RegExp(`^INSTRUMENTATION_RESULT: ${field}=(.+)$`, 'm').exec(log)?.[1];
  if (path !== `/data/user/0/app.miloroute/cache/${expected}`) throw new Error('Unexpected test-app screenshot path');
  const png = command(['exec-out', 'run-as', 'app.miloroute', 'cat', path], true);
  if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('Test screenshot is not a PNG');
  const destination = join(artifacts, filename); writeFileSync(destination, png); return destination;
}
const screenshot = capture('screenshot', device ? cancellation ? 'android-reminder-cancel.png' : 'android-location-reminder.png' : positive ? 'android-share-return.png' : 'android-native.png', `${mode}.png`);
const chooserScreenshot = positive && !device ? capture('chooserScreenshot', 'android-share-chooser.png', 'share-return-chooser.png') : undefined;
const failureScreenshot = positive && !device ? capture('failureScreenshot', 'android-native-error.png', 'share-return-native-error.png') : undefined;
let positiveReport, failureReport, retryRecovered;
if (positive && !device) {
  positiveReport = JSON.parse(/^INSTRUMENTATION_RESULT: positiveReport=(.+)$/m.exec(log)?.[1] ?? 'null');
  if (!positiveReport?.testOnly || positiveReport.scenario !== 'share-return' || positiveReport.readyCount < 2
      || positiveReport.share?.calls !== 1 || positiveReport.share?.result?.presented !== true
      || positiveReport.share?.result?.shared !== false || positiveReport.share?.error !== null
      || positiveReport.haptic?.calls !== 1 || typeof positiveReport.haptic?.result?.performed !== 'boolean'
      || positiveReport.haptic?.error !== null) throw new Error('Positive runtime result did not prove honest sharing and return');
  failureReport = JSON.parse(/^INSTRUMENTATION_RESULT: failureReport=(.+)$/m.exec(log)?.[1] ?? 'null');
  retryRecovered = /^INSTRUMENTATION_RESULT: retryRecovered=true$/m.test(log);
  if (!retryRecovered) throw new Error('Genuine native Retry did not recover the visible test page and ready bridge');
  if (!failureReport?.testOnly || failureReport.statusCode !== 404 || failureReport.path !== '/test-only-missing'
      || !failureReport.foreground || !failureReport.windowFocused || !failureReport.nativeOverlayVisible
      || !failureReport.nativeRetryVisible || failureReport.pageReady || failureReport.port || failureReport.pageProgress !== 100) {
    throw new Error('Separate failed-page runtime result did not prove blocking native retry behavior');
  }
}
let deliveryReport, deviceScreenshots, cancellationReport;
if (device) {
  positiveReport = JSON.parse(/^INSTRUMENTATION_RESULT: positiveReport=(.+)$/m.exec(log)?.[1] ?? 'null');
  deliveryReport = JSON.parse(/^INSTRUMENTATION_RESULT: deliveryReport=(.+)$/m.exec(log)?.[1] ?? 'null');
  const fix = positiveReport?.location?.result, reminder = positiveReport?.reminder?.result;
  if (!positiveReport?.testOnly || positiveReport.scenario !== scenario || !positiveReport.simulatedLocation?.simulated
      || !fix || Math.abs(fix.latitude - 48.8584) >= 0.0001 || Math.abs(fix.longitude - 2.2945) >= 0.0001
      || !Number.isFinite(fix.accuracy) || fix.accuracy < 0 || positiveReport.location.error !== null
      || !reminder?.scheduled || !reminder.inexact || positiveReport.reminder.error !== null
      || !deliveryReport?.testOnly || !deliveryReport.scheduled || !deliveryReport.inexact || typeof deliveryReport.deliveryObserved !== 'boolean') {
    throw new Error('Device result did not prove simulated GPS and honest reminder state');
  }
  if (deliveryReport.deliveryObserved !== /^INSTRUMENTATION_RESULT: result=PASS$/m.test(log)) throw new Error('Reminder delivery status was mislabeled');
  deviceScreenshots = {};
  for (const [field, file] of [['locationConsentScreenshot', 'android-location-consent.png'], ['locationPermissionScreenshot', 'android-location-permission.png'],
    ['reminderConsentScreenshot', 'android-reminder-consent.png'], ['reminderPermissionScreenshot', 'android-reminder-permission.png']]) {
    deviceScreenshots[field] = capture(field, file, file);
  }
  if(cancellation) {
    cancellationReport=JSON.parse(/^INSTRUMENTATION_RESULT: cancellationReport=(.+)$/m.exec(log)?.[1] ?? 'null');
    const before=cancellationReport?.cancelBefore,after=cancellationReport?.cancelAfter,delivered=cancellationReport?.reminderDelivered;
    if(!cancellationReport?.testOnly||cancellationReport.scenario!==scenario||before?.calls!==2||before.error!==null
        ||before.result?.cleared!==true||before.result.id!=='miloroute.trip-reminder'||delivered?.calls!==1
        ||delivered.error!==null||delivered.result?.scheduled!==true||!deliveryReport.clearedBeforeDue
        ||!cancellationAlarms.clearedBefore||!cancellationAlarms.deliveryScheduled
        ||deliveryReport.deliveryObserved && (after?.calls!==2||after.error!==null||after.result?.cleared!==true
          ||after.result.id!=='miloroute.trip-reminder'||!deliveryReport.clearedAfterDelivery||!cancellationAlarms.clearedAfter)) {
      throw new Error('Reminder cancellation did not prove real pending clearing, replacement scheduling and observed delivery removal');
    }
    deviceScreenshots.replacementConsentScreenshot=capture('replacementConsentScreenshot','android-reminder-replacement-consent.png','android-reminder-replacement-consent.png');
  }
  if (deliveryReport.deliveryObserved) restoreDevicePermissions();
  else retainedPending = true;
}
const result = { result: device && !deliveryReport.deliveryObserved ? 'SCHEDULED_ONLY' : 'PASS', checks, mode, serial, sdkTarget: summary.targetSdk, apkSha256: summary.sha256,
  log: logPath, screenshot, ...(device ? { positiveReport, deliveryReport, deviceScreenshots, gpsInjected, alarmRegistration, ...(cancellation ? {cancellationReport,cancellationAlarms} : {}), permissionsRestored: deliveryReport.deliveryObserved, retainedOwnership: !deliveryReport.deliveryObserved ? {serial,avd:'miloroute_device_qa_20261002',pendingReminder:true,permissionGrantsRetained:true,reason:'inexact delivery observation continues on this exclusively owned disposable AVD'} : undefined } : positive ? { chooserScreenshot, positiveReport, failureScreenshot, failureReport, retryRecovered } : {}),
  limits: device ? 'Real controlled TEST ONLY consent and OS permission input on disposable emulator-5556, followed by an explicitly simulated public-landmark GPS fix. Scheduled inexact reminder and actual alarm registration; reminder-cancel additionally verifies genuine clearing after page reload and removal of a matching delivered notification when observed; deliveryObserved proves only the matching real local notification when true. No physical GPS, production location, exact alarm substitution, forced receiver, account/provider calls or physical-device verification.' : positive ? 'Controlled emulator UI input opened and dismissed sharing options without a recipient, then verified a native action after return. A separate same-origin HTTP404 retained the blocking native retry screen, then a genuine Retry touch recovered the page and bridge. No transmission, physical vibration, permission grant, GPS request, reminder delivery, installed-map launch or physical-device verification.'
    : 'No user gesture, permission grant, GPS request, reminder delivery, share transmission, installed-map launch or physical-device verification.' };
writeFileSync(join(artifacts, `${mode}.json`), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));

deviceFinished = true;
} finally {
  if (device && !deviceFinished && !retainedPending) {
    // This exact app started fresh on the verified disposable AVD. No other app/device is touched.
    command(['shell', 'am', 'force-stop', 'app.miloroute']);
    restoreDevicePermissions();
    if (activeMiloAlarms(command(['shell', 'dumpsys', 'alarm'])).length) throw new Error('Failed scenario cleanup left a test reminder alarm');
  }
}
