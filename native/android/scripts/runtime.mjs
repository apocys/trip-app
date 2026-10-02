import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
let scenario = 'passive';
if (args.length) {
  if (args.length !== 2 || args[0] !== '--scenario' || !['passive', 'share-return'].includes(args[1])) {
    throw new Error('Use --scenario share-return for the isolated positive emulator check, or keep the passive default');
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
const positive = scenario === 'share-return';
if (positive && (!process.env.ANDROID_SERIAL || !/^emulator-[0-9]+$/.test(serial))) {
  throw new Error('Positive UI input requires an explicitly selected Android emulator serial');
}
if (positive && (!summary.configured || !summary.fixtureCA || summary.serviceOrigin !== 'https://127.0.0.1:4444')) {
  throw new Error('Positive UI input requires the exact HTTPS127.0.0.1:4444 instrumented debug fixture and its debug-only CA');
}
const mode = positive ? 'share-return-fixture' : summary.configured ? 'configured-fixture' : 'unconfigured';
const artifacts = join(output, 'runtime');
mkdirSync(artifacts, { recursive: true });
function command(args, binary = false) {
  const result = spawnSync(adb, ['-s', serial, ...args], { cwd: repo, encoding: binary ? null : 'utf8', timeout: positive ? 90000 : 60000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`ADB test command failed: ${result.error ?? ''}\n${binary ? '' : result.stdout + result.stderr}`);
  return binary ? result.stdout : result.stdout + result.stderr;
}
if (positive && (command(['get-serialno']).trim() !== serial
    || command(['shell', 'getprop', 'ro.kernel.qemu']).trim() !== '1')) {
  throw new Error('Positive UI input is restricted to a verified running Android emulator');
}
// A failed validated run must not leave an older PASS looking like its current result.
rmSync(join(artifacts, `${mode}.json`), { force: true });
const install = command(['install', '-r', apk]);
const instrumentArgs = ['shell', 'am', 'instrument', '-w'];
if (process.env.MILOROUTE_REPORT_READY_KEY) instrumentArgs.push('-e', 'report_ready_key', process.env.MILOROUTE_REPORT_READY_KEY);
if (positive) instrumentArgs.push('-e', 'scenario', scenario, '-e', 'emulator_serial', serial);
instrumentArgs.push('app.miloroute/app.miloroute.NativeRuntimeChecks');
const log = command(instrumentArgs);
const logPath = join(artifacts, `${mode}.log`);
writeFileSync(logPath, `${install}\n${log}`);
if (!/^INSTRUMENTATION_RESULT: result=PASS$/m.test(log) || !/^INSTRUMENTATION_CODE: -1$/m.test(log)) throw new Error(`Native runtime checks failed; inspect ${logPath}\n${log}`);
const checks = Number(/^INSTRUMENTATION_RESULT: checks=(\d+)$/m.exec(log)?.[1]);
if (!Number.isSafeInteger(checks) || checks < 1) throw new Error('Native runtime checks did not report a valid assertion count');
function capture(field, expected, filename) {
  const path = new RegExp(`^INSTRUMENTATION_RESULT: ${field}=(.+)$`, 'm').exec(log)?.[1];
  if (path !== `/data/user/0/app.miloroute/cache/${expected}`) throw new Error('Unexpected test-app screenshot path');
  const png = command(['exec-out', 'run-as', 'app.miloroute', 'cat', path], true);
  if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('Test screenshot is not a PNG');
  const destination = join(artifacts, filename); writeFileSync(destination, png); return destination;
}
const screenshot = capture('screenshot', positive ? 'android-share-return.png' : 'android-native.png', `${mode}.png`);
const chooserScreenshot = positive ? capture('chooserScreenshot', 'android-share-chooser.png', 'share-return-chooser.png') : undefined;
const failureScreenshot = positive ? capture('failureScreenshot', 'android-native-error.png', 'share-return-native-error.png') : undefined;
let positiveReport, failureReport, retryRecovered;
if (positive) {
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
const result = { result: 'PASS', checks, mode, serial, sdkTarget: summary.targetSdk, apkSha256: summary.sha256,
  log: logPath, screenshot, ...(positive ? { chooserScreenshot, positiveReport, failureScreenshot, failureReport, retryRecovered } : {}),
  limits: positive ? 'Controlled emulator UI input opened and dismissed sharing options without a recipient, then verified a native action after return. A separate same-origin HTTP404 retained the blocking native retry screen, then a genuine Retry touch recovered the page and bridge. No transmission, physical vibration, permission grant, GPS request, reminder delivery, installed-map launch or physical-device verification.'
    : 'No user gesture, permission grant, GPS request, reminder delivery, share transmission, installed-map launch or physical-device verification.' };
writeFileSync(join(artifacts, `${mode}.json`), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
