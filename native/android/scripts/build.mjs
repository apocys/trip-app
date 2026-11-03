import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import {migrationOrigins,migrationModuleFiles} from './migration-config.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const source = join(repo, 'native/android/app/src/main');
const args = process.argv.slice(2);
const options = { release: false, instrumentation: false, keyboardInstrumentation: false, origin: process.env.MILOROUTE_APP_ORIGIN ?? '', host: process.env.MILOROUTE_APP_HOST ?? '', testCA: '', versionCode: '1', versionName: '0.1.0', migrationOrigins: [] };
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--release') options.release = true;
  else if (arg === '--instrumentation') options.instrumentation = true;
  else if (arg === '--keyboard-instrumentation') options.keyboardInstrumentation = true;
  else if (arg === '--migration-origin') { const value=args[++index]; if(!value||value.startsWith('--'))throw new Error('Missing migration origin'); options.migrationOrigins.push(value); }
  else if (['--origin', '--host', '--fixture-ca', '--version-code', '--version-name'].includes(arg)) {
    const value = args[++index];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
    options[({ '--origin': 'origin', '--host': 'host', '--fixture-ca': 'testCA', '--version-code': 'versionCode', '--version-name': 'versionName' })[arg]] = value;
  } else throw new Error(`Unknown argument: ${arg}`);
}
if (!/^[1-9][0-9]{0,9}$/.test(options.versionCode) || Number(options.versionCode) > 2100000000) throw new Error('Version code must be a decimal integer from 1 to 2100000000, without leading zeros');
if (!/^[0-9][A-Za-z0-9._+-]{0,63}$/.test(options.versionName)) throw new Error('Version name must contain 1 to 64 release-label characters and start with a digit');

function configuredService(origin, host) {
  if (!origin && !host) return { origin: '', host: '' };
  if (!origin || !host || origin.length > 2048 || /[\x00-\x20\x7f\\]/.test(origin)) throw new Error('Both a clean HTTPS origin and its exact host are required');
  let url;
  try { url = new URL(origin); } catch { throw new Error('Invalid HTTPS service origin'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || /[?#@]/.test(origin) || !['', '/'].includes(url.pathname)
      || url.hostname.toLowerCase() !== host.toLowerCase() || host.toLowerCase() === 'localhost'
      || !/^https:\/\/[^/]+\/?$/.test(origin)) throw new Error('Service must be an exact HTTPS origin matching its configured host, without credentials, path, query or fragment');
  return { origin: url.origin, host: url.hostname };
}
const service = configuredService(options.origin, options.host);
const recoveryOrigins=migrationOrigins(options.migrationOrigins,service.origin);
if (options.instrumentation && options.keyboardInstrumentation) throw new Error('Select only one debug runtime instrumentation');
if ((options.instrumentation || options.keyboardInstrumentation) && options.release) throw new Error('Runtime instrumentation is restricted to local debug builds');
if (options.testCA && (options.release || !service.origin)) throw new Error('A fixture CA requires an explicitly configured debug build');
if (options.testCA && !options.testCA.startsWith('/')) throw new Error('Fixture CA path must be absolute');
if (options.testCA) {
  const pem = readFileSync(resolve(options.testCA), 'utf8');
  if (pem.length > 131072 || !/-----BEGIN CERTIFICATE-----/.test(pem) || /PRIVATE KEY/.test(pem)) throw new Error('Fixture CA must contain public PEM certificates only');
  try { new X509Certificate(pem); } catch { throw new Error('Fixture CA is not a valid X.509 certificate'); }
}

const sdk = process.env.ANDROID_SDK_ROOT ?? '/opt/homebrew/share/android-commandlinetools';
const javaHome = process.env.JAVA_HOME ?? '/opt/homebrew/opt/openjdk@17';
const buildTools = join(sdk, 'build-tools/36.0.0');
const androidJar = join(sdk, 'platforms/android-36/android.jar');
const output = join(repo, 'work/android-build', options.release ? 'release' : 'debug');
const signingDir = join(repo, 'work/android-build/signing');
const env = { ...process.env, JAVA_HOME: javaHome, PATH: `${join(javaHome, 'bin')}:${process.env.PATH ?? ''}` };
const tool = (name) => join(buildTools, name);
const javaTool = (name) => join(javaHome, 'bin', name);
for (const required of [androidJar, tool('aapt2'), tool('d8'), tool('zipalign'), tool('apksigner'), javaTool('javac'), javaTool('jar'), javaTool('keytool')]) {
  if (!existsSync(required)) throw new Error(`Required installed tool is missing: ${required}`);
}
function run(command, commandArgs, cwd = repo, quiet = false) {
  const result = spawnSync(command, commandArgs, { cwd, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status})\n${result.stdout}${result.stderr}`);
  if (!quiet && result.stdout.trim()) process.stdout.write(`${result.stdout.trim()}\n`);
  if (result.stderr.trim()) process.stderr.write(`${result.stderr.trim()}\n`);
  return result.stdout;
}
function files(directory, suffix) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
    ? files(join(directory, entry.name), suffix)
    : entry.name.endsWith(suffix) ? [join(directory, entry.name)] : []).sort();
}
// Only this fixed, ignored mode directory is ever cleared; signing material is retained locally.
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
for (const directory of ['generated/app/miloroute', 'classes', 'dex']) mkdirSync(join(output, directory), { recursive: true });
let manifest = readFileSync(join(source, 'AndroidManifest.xml'), 'utf8');
if (!manifest.includes('android:targetSdkVersion="36"')) throw new Error('App manifest must target API 36');
if (!manifest.includes('android:debuggable="false"') || manifest.includes('android:networkSecurityConfig=') || manifest.includes('android:testOnly=')) throw new Error('Source manifest must be nondebuggable and must not include test-only or fixture TLS configuration');
if (!manifest.includes('android:usesCleartextTraffic="false"')) throw new Error('Source manifest must prohibit cleartext traffic');
manifest = manifest.replace('android:debuggable="false"', `android:debuggable="${!options.release}"`);
if (options.instrumentation) manifest = manifest.replace('</manifest>', '<instrumentation android:name="app.miloroute.NativeRuntimeChecks" android:targetPackage="app.miloroute" android:label="Miloroute local runtime checks" /><instrumentation android:name="app.miloroute.TextScaleRuntimeChecks" android:targetPackage="app.miloroute" android:label="Miloroute local text checks" /></manifest>');
if (options.keyboardInstrumentation) manifest = manifest.replace('</manifest>', '<instrumentation android:name="app.miloroute.KeyboardRuntimeChecks" android:targetPackage="app.miloroute" android:label="Miloroute local keyboard checks" /></manifest>');
if (options.testCA) {
  const res = join(output, 'fixture-res');
  mkdirSync(join(res, 'raw'), { recursive: true });
  mkdirSync(join(res, 'xml'), { recursive: true });
  writeFileSync(join(res, 'raw/fixture_ca.pem'), readFileSync(resolve(options.testCA)));
  writeFileSync(join(res, 'xml/fixture_network_security.xml'), `<?xml version="1.0" encoding="utf-8"?><network-security-config><base-config cleartextTrafficPermitted="false"><trust-anchors><certificates src="system" /></trust-anchors></base-config><domain-config cleartextTrafficPermitted="false"><domain includeSubdomains="false">${service.host}</domain><trust-anchors><certificates src="@raw/fixture_ca" /></trust-anchors></domain-config></network-security-config>`);
  manifest = manifest.replace('<application ', '<application android:networkSecurityConfig="@xml/fixture_network_security" ');
  run(tool('aapt2'), ['compile', '--dir', res, '-o', join(output, 'fixture-res.zip')]);
}
writeFileSync(join(output, 'AndroidManifest.xml'), manifest);
const literal = (value) => JSON.stringify(value);
writeFileSync(join(output, 'generated/app/miloroute/BuildConfig.java'), `package app.miloroute;\npublic final class BuildConfig {\n public static final String APP_ORIGIN = ${literal(service.origin)};\n public static final String APP_HOST = ${literal(service.host)};\n public static final boolean DEBUG = ${!options.release};\n public static final String[] MIGRATION_ORIGINS = new String[]{${recoveryOrigins.map(literal).join(',')}};\n private BuildConfig() {}\n}\n`);
const assets=join(output,'assets');cpSync(join(source,'assets'),assets,{recursive:true});
const recoveryModules=migrationModuleFiles(repo);
for(const file of recoveryModules){const destination=join(assets,'recovery/modules',file);mkdirSync(dirname(destination),{recursive:true});cpSync(join(repo,file),destination);}
writeFileSync(join(output,'migration-module-hashes.json'),JSON.stringify(Object.fromEntries(recoveryModules.map(file=>[file,createHash('sha256').update(readFileSync(join(repo,file))).digest('hex')])),null,2)+'\n');
run(tool('aapt2'), ['compile', '--dir', join(source, 'res'), '-o', join(output, 'resources.zip')]);
const resourceAPK = join(output, 'resources.apk');
const link = ['link', '-o', resourceAPK, '--manifest', join(output, 'AndroidManifest.xml'), '-I', androidJar, '--java', join(output, 'generated'), '--min-sdk-version', '26', '--target-sdk-version', '36', '--version-code', options.versionCode, '--version-name', options.versionName, '-A', assets, join(output, 'resources.zip')];
if (options.testCA) link.push(join(output, 'fixture-res.zip'));
run(tool('aapt2'), link);
const sources = [...files(join(source, 'java'), '.java'), ...files(join(output, 'generated'), '.java')];
if (options.instrumentation) sources.push(join(repo, 'native/android/tests/NativeRuntimeChecks.java'));
if (options.instrumentation) sources.push(join(repo, 'native/android/tests/TextScaleRuntimeChecks.java'));
if (options.keyboardInstrumentation) sources.push(join(repo, 'native/android/tests/KeyboardRuntimeChecks.java'));
if (!sources.some((name) => name.endsWith('/MainActivity.java'))) throw new Error('MainActivity.java has not been created yet');
run(javaTool('javac'), ['-encoding', 'UTF-8', '--release', '8', '-classpath', androidJar, '-d', join(output, 'classes'), ...sources]);
const classesJar = join(output, 'classes.jar');
run(javaTool('jar'), ['cf', classesJar, '-C', join(output, 'classes'), '.']);
run(tool('d8'), ['--min-api', '26', '--lib', androidJar, '--output', join(output, 'dex'), classesJar]);
run(javaTool('jar'), ['uf', resourceAPK, '-C', join(output, 'dex'), 'classes.dex']);
const apk = join(output, options.release ? 'miloroute-release-unsigned.apk' : 'miloroute-debug.apk');
run(tool('zipalign'), ['-f', '-P', '16', '4', resourceAPK, apk]);
if (!options.release) {
  mkdirSync(signingDir, { recursive: true });
  const keystore = join(signingDir, 'debug.keystore');
  if (!existsSync(keystore)) run(javaTool('keytool'), ['-genkeypair', '-keystore', keystore, '-storepass', 'android', '-keypass', 'android', '-alias', 'androiddebugkey', '-dname', 'CN=Miloroute Local Debug,O=Miloroute,C=FR', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '3650']);
  run(tool('apksigner'), ['sign', '--ks', keystore, '--ks-key-alias', 'androiddebugkey', '--ks-pass', 'pass:android', '--key-pass', 'pass:android', apk]);
  run(tool('apksigner'), ['verify', '--verbose', apk]);
}
run(tool('zipalign'), ['-c', '-P', '16', '4', apk]);
const badging = run(tool('aapt2'), ['dump', 'badging', apk]);
if (!badging.includes("minSdkVersion:'26'") || !badging.includes("targetSdkVersion:'36'")) throw new Error('Packaged SDK bounds do not match min 26 / target 36');
if (!badging.includes(`versionCode='${options.versionCode}'`) || !badging.includes(`versionName='${options.versionName}'`)) throw new Error('Packaged app version does not match the requested release version');
if (badging.includes('application-debuggable') === options.release) throw new Error('Packaged debuggability does not match the requested mode');
const packagedManifest = run(tool('aapt2'), ['dump', 'xmltree', apk, '--file', 'AndroidManifest.xml'], repo, true);
if (packagedManifest.includes('networkSecurityConfig') !== Boolean(options.testCA)
    || packagedManifest.includes('E: instrumentation ') !== (options.instrumentation || options.keyboardInstrumentation)) throw new Error('Packaged fixture trust or instrumentation does not match the requested mode');
const summary = { migrationOrigins: recoveryOrigins, migrationSchemaFiles: recoveryModules.length, apk, mode: options.release ? 'unsigned-release' : 'local-debug', productionSigned: false, serviceOrigin: service.origin || null, configured: Boolean(service.origin), fixtureCA: Boolean(options.testCA), instrumentation: options.instrumentation, keyboardInstrumentation: options.keyboardInstrumentation, minSdk: 26, targetSdk: 36, versionCode: Number(options.versionCode), versionName: options.versionName, sha256: createHash('sha256').update(readFileSync(apk)).digest('hex') };
writeFileSync(join(output, 'build-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
