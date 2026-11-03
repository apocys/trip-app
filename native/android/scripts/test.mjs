import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const javaHome = process.env.JAVA_HOME ?? '/opt/homebrew/opt/openjdk@17';
const output = join(repo, 'work/android-build/policy-tests');
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
function run(command, args) {
  const result = spawnSync(command, args, { cwd: repo, encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Error(`${command} failed\n${result.error ?? ''}${result.stdout}${result.stderr}`);
  if (result.stdout.trim()) process.stdout.write(`${result.stdout.trim()}\n`);
}
run(join(javaHome, 'bin/javac'), ['-encoding', 'UTF-8', '-d', output, join(repo, 'native/android/app/src/main/java/app/miloroute/NativeURLPolicy.java'), join(repo, 'native/android/tests/NativeURLPolicyTest.java'),join(repo,'native/android/app/src/main/java/app/miloroute/OriginMigrationPolicy.java'),join(repo,'native/android/tests/OriginMigrationPolicyTest.java')]);
run(join(javaHome, 'bin/java'), ['-cp', output, 'app.miloroute.NativeURLPolicyTest']);
run(join(javaHome,'bin/java'),['-cp',output,'app.miloroute.OriginMigrationPolicyTest']);

const invalidCertificate = join(output, 'invalid-fixture.pem');
const privateKeyCertificate = join(output, 'private-key-fixture.pem');
writeFileSync(invalidCertificate, '-----BEGIN CERTIFICATE-----\ninvalid\n-----END CERTIFICATE-----\n');
writeFileSync(privateKeyCertificate, '-----BEGIN CERTIFICATE-----\ninvalid\n-----END CERTIFICATE-----\n-----BEGIN PRIVATE KEY-----\nTEST ONLY\n-----END PRIVATE KEY-----\n');

const invalidConfigurations = [
  ['--origin', 'http://trip.example', '--host', 'trip.example'],
  ['--origin', 'https://user:secret@trip.example', '--host', 'trip.example'],
  ['--origin', 'https://trip.example/path', '--host', 'trip.example'],
  ['--origin', 'https://trip.example?', '--host', 'trip.example'],
  ['--origin', 'https://trip.example#', '--host', 'trip.example'],
  ['--origin', 'https://trip.example', '--host', 'other.example'],
  ['--origin', 'https://localhost', '--host', 'localhost'],
  ['--origin', 'https://trip.example'],
  ['--release', '--fixture-ca', '/does/not/exist'],
  ['--release', '--instrumentation'],
  ['--release', '--keyboard-instrumentation'],
  ['--instrumentation', '--keyboard-instrumentation'],
  ['--fixture-ca', '/does/not/exist'],
  ['--origin', 'https://trip.example', '--host', 'trip.example', '--fixture-ca', 'relative.pem'],
  ['--origin', 'https://trip.example', '--host', 'trip.example', '--fixture-ca', invalidCertificate],
  ['--origin', 'https://trip.example', '--host', 'trip.example', '--fixture-ca', privateKeyCertificate],
  ['--origin','https://trip.example','--host','trip.example','--migration-origin','https://unreleased.example'],
  ['--migration-origin','https://vcr-doug-wiki-rentals.trycloudflare.com'],
  ['--unknown'],
];
for (const args of invalidConfigurations) {
  const result = spawnSync(process.execPath, [join(repo, 'native/android/scripts/build.mjs'), ...args], { cwd: repo, env: { ...process.env, MILOROUTE_APP_ORIGIN: '', MILOROUTE_APP_HOST: '' }, encoding: 'utf8' });
  if (result.status === 0 || !result.stderr.includes('Error:')) throw new Error(`Unsafe build configuration was not rejected: ${args.join(' ')}`);
}
console.log(`Android build configuration: ${invalidConfigurations.length} rejection checks passed`);

const manifest = readFileSync(join(repo, 'native/android/app/src/main/AndroidManifest.xml'), 'utf8');
const permissions = [...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map((match) => match[1]).sort();
const expectedPermissions = ['android.permission.INTERNET', 'android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION', 'android.permission.POST_NOTIFICATIONS'].sort();
const mainActivity = manifest.match(/<activity\b[^>]*android:name="\.MainActivity"[^>]*>/)?.[0] ?? '';
const handledChanges = new Set((mainActivity.match(/android:configChanges="([^"]+)"/)?.[1] ?? '').split('|'));
const expectedChanges = ['orientation', 'screenSize', 'smallestScreenSize', 'screenLayout', 'keyboardHidden', 'fontScale'];
const manifestChecks = [
  [expectedChanges.every(change => handledChanges.has(change)), 'launcher retains its WebView across fold/resize, rotation, keyboard and font changes'],
  [JSON.stringify(permissions) === JSON.stringify(expectedPermissions), 'only foreground location, Internet and local notification permissions'],
  [manifest.includes('android:minSdkVersion="26"') && manifest.includes('android:targetSdkVersion="36"'), 'explicit SDK support bounds'],
  [manifest.includes('android:usesCleartextTraffic="false"'), 'cleartext traffic disabled'],
  [manifest.includes('android:allowBackup="false"'), 'trip data excluded from Android cloud backup'],
  [manifest.includes('android:debuggable="false"'), 'source defaults to nondebuggable'],
  [!manifest.includes('android:networkSecurityConfig='), 'source never contains fixture trust anchors'],
  [/<receiver[^>]*android:name="\.ReminderReceiver"[^>]*android:exported="false"/.test(manifest), 'reminder receiver is private'],
  [/<activity[^>]*android:name="\.MainActivity"[^>]*android:exported="true"/.test(manifest), 'only launcher activity exported'],
];
for (const [valid, label] of manifestChecks) if (!valid) throw new Error(`Android manifest safety regression: ${label}`);
console.log(`Android manifest: ${manifestChecks.length} checks passed`);
