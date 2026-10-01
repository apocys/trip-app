import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const output = join(repo, 'work/android-build');
const summary = JSON.parse(readFileSync(join(output, 'debug/build-summary.json'), 'utf8'));
const apk = join(output, 'debug/miloroute-debug.apk');
if (!summary.instrumentation || summary.mode !== 'local-debug' || summary.productionSigned
    || summary.apk !== apk || createHash('sha256').update(readFileSync(apk)).digest('hex') !== summary.sha256) {
  throw new Error('Build a current local-debug APK with --instrumentation before running runtime checks');
}
const serial = process.env.ANDROID_SERIAL ?? 'emulator-5554';
const adb = process.env.ANDROID_ADB ?? 'adb';
const mode = summary.configured ? 'configured-fixture' : 'unconfigured';
const artifacts = join(output, 'runtime');
mkdirSync(artifacts, { recursive: true });
function command(args, binary = false) {
  const result = spawnSync(adb, ['-s', serial, ...args], { cwd: repo, encoding: binary ? null : 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`ADB test command failed: ${result.error ?? ''}\n${binary ? '' : result.stdout + result.stderr}`);
  return binary ? result.stdout : result.stdout + result.stderr;
}
const install = command(['install', '-r', apk]);
const args = ['shell', 'am', 'instrument', '-w'];
if (process.env.MILOROUTE_REPORT_READY_KEY) args.push('-e', 'report_ready_key', process.env.MILOROUTE_REPORT_READY_KEY);
args.push('app.miloroute/app.miloroute.NativeRuntimeChecks');
const log = command(args);
const logPath = join(artifacts, `${mode}.log`);
writeFileSync(logPath, `${install}\n${log}`);
if (!/^INSTRUMENTATION_RESULT: result=PASS$/m.test(log) || !/^INSTRUMENTATION_CODE: -1$/m.test(log)) throw new Error(`Native runtime checks failed; inspect ${logPath}\n${log}`);
const checks = Number(/^INSTRUMENTATION_RESULT: checks=(\d+)$/m.exec(log)?.[1]);
if (!Number.isSafeInteger(checks) || checks < 1) throw new Error('Native runtime checks did not report a valid assertion count');
const screenshotPath = /^INSTRUMENTATION_RESULT: screenshot=(.+)$/m.exec(log)?.[1];
if (screenshotPath !== '/data/user/0/app.miloroute/cache/android-native.png') throw new Error('Unexpected test-app screenshot path');
const png = command(['exec-out', 'run-as', 'app.miloroute', 'cat', screenshotPath], true);
if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('Test screenshot is not a PNG');
const screenshot = join(artifacts, `${mode}.png`);
writeFileSync(screenshot, png);
const result = { result: 'PASS', checks, mode, serial, sdkTarget: summary.targetSdk, apkSha256: summary.sha256, log: logPath, screenshot, limits: 'No user gesture, permission grant, GPS request, reminder delivery, share transmission, installed-map launch or physical-device verification.' };
writeFileSync(join(artifacts, `${mode}.json`), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
