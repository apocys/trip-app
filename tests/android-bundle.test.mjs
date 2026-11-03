import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import { dexStrings, nativeSourceRecords, parseOptions, readArchive, validateDex, validateEntries, validateManifest, validateRelease } from '../native/android/scripts/bundle.mjs';

const installed = '/installed/bundletool.jar';
const converterEnv = { BUNDLE_AAPT2: '/installed/aapt2' };
const options = parseOptions(['--bundletool', installed], converterEnv);

test('Unsigned bundles require an explicitly selected installed JAR, with the ordinary release defaults', () => {
  assert.deepEqual(options, { bundletool: installed, aapt2: '/installed/aapt2', origin: '', host: '', versionCode: '1', versionName: '0.1.0', migrationOrigins: [] });
  assert.equal(parseOptions([], { BUNDLETOOL_JAR: installed, ...converterEnv }).bundletool, installed);
  assert.equal(parseOptions(['--bundletool', installed, '--aapt2', '/installed/aapt2'], {}).aapt2, '/installed/aapt2');
  assert.equal(parseOptions([], { BUNDLETOOL_JAR: installed, BUNDLE_AAPT2: '/installed/aapt2' }).aapt2, '/installed/aapt2');
  assert.throws(() => parseOptions(['--bundletool', installed, '--aapt2', 'relative'], {}), /absolute/);
  assert.throws(() => parseOptions(['--bundletool', installed], {}), /absolute --aapt2/);
  for (const value of ['', 'relative.jar', '/installed/bundletool.zip']) assert.throws(() => parseOptions([], { BUNDLETOOL_JAR: value }), /absolute/);
});

test('Signing, QA, debug, unknown, missing and duplicate bundle flags fail before tool execution', () => {
  for (const flag of ['--debug', '--release', '--instrumentation', '--keyboard-instrumentation', '--fixture-ca', '--ks', '--keystore', '--storepass', '--download', '--output']) {
    assert.throws(() => parseOptions(['--bundletool', installed, flag, 'value'], {}), /Unknown/);
  }
  assert.throws(() => parseOptions(['--bundletool'], {}), /Missing/);
  assert.throws(() => parseOptions(['--bundletool', '--origin'], {}), /Missing/);
  assert.throws(() => parseOptions(['--bundletool', installed, '--bundletool', installed], {}), /duplicate/);
});

test('Version codes follow Play bounds and version names are short plain release labels', () => {
  for (const code of ['0', '-1', '+2', '02', '1.2', '1e3', '2100000001', '999999999999', ' 2']) {
    assert.throws(() => parseOptions(['--bundletool', installed, '--version-code', code], {}), /Version code/);
  }
  for (const name of ['v1', '1 release', '1/2', '1\n', '1'.repeat(65), '1<test>', '1&test']) {
    assert.throws(() => parseOptions(['--bundletool', installed, '--version-name', name], {}), /Version name/);
  }
  assert.equal(parseOptions(['--bundletool', installed, '--version-code', '2100000000', '--version-name', '2.0.0-rc_1+build'], converterEnv).versionCode, '2100000000');
});

test('Configured bundles keep the exact HTTPS origin and host checks of the APK pipeline', () => {
  const actual = parseOptions(['--bundletool', installed], { ...converterEnv, MILOROUTE_APP_ORIGIN: 'https://example.test:8443/', MILOROUTE_APP_HOST: 'EXAMPLE.TEST' });
  assert.equal(actual.origin, 'https://example.test:8443'); assert.equal(actual.host, 'example.test');
  for (const [origin, host] of [['https://example.test', 'wrong.test'], ['http://example.test', 'example.test'], ['https://example.test/path', 'example.test'],
    ['https://user@example.test', 'example.test'], ['https://example.test?', 'example.test'], ['https://example.test#x', 'example.test'], ['https://localhost', 'localhost'], ['', 'example.test'], ['https://example.test', '']]) {
    assert.throws(() => parseOptions(['--bundletool', installed], { ...converterEnv, MILOROUTE_APP_ORIGIN: origin, MILOROUTE_APP_HOST: host }), /HTTPS/);
  }
});

// Synthetic ZIP bytes exercise hostile archive input without invoking or trusting a tool.
function archive(files, { compression = false } = {}) {
  const local = [], central = []; let offset = 0;
  for (const item of files) {
    const name = Buffer.from(item.name), bytes = Buffer.from(item.bytes ?? 'asset'), encoded = compression ? deflateRawSync(bytes) : bytes;
    let checksum = 0xffffffff;
    for (const byte of bytes) { checksum ^= byte; for (let bit = 0; bit < 8; bit += 1) checksum = (checksum >>> 1) ^ (checksum & 1 ? 0xedb88320 : 0); }
    checksum = (checksum ^ 0xffffffff) >>> 0;
    const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50); header.writeUInt16LE(compression ? 8 : 0, 8);
    header.writeUInt32LE(checksum, 14); header.writeUInt32LE(encoded.length, 18); header.writeUInt32LE(bytes.length, 22); header.writeUInt16LE(name.length, 26);
    const record = Buffer.alloc(46); record.writeUInt32LE(0x02014b50); record.writeUInt16LE(0x314, 4); record.writeUInt16LE(compression ? 8 : 0, 10);
    record.writeUInt32LE(checksum, 16); record.writeUInt32LE(encoded.length, 20); record.writeUInt32LE(bytes.length, 24); record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(((item.mode ?? 0x81a4) * 65536) >>> 0, 38); record.writeUInt32LE(offset, 42);
    local.push(header, name, encoded); central.push(record, name); offset += header.length + name.length + encoded.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

test('Archive inspection reads stored and deflated payloads, not archive-controlled extraction paths', () => {
  for (const compression of [false, true]) assert.equal(readArchive(archive([{ name: 'assets/bridge.js', bytes: 'trusted content' }], { compression })).get('assets/bridge.js').toString(), 'trusted content');
});

test('Archive inspection rejects traversal, absolute paths, duplicates, symlinks and special files', () => {
  for (const name of ['../escape', '/tmp/escape', 'base/../../escape', 'base//escape', 'base/./escape', 'base\\escape']) {
    assert.throws(() => readArchive(archive([{ name }])), /Unsafe/);
  }
  assert.throws(() => readArchive(archive([{ name: 'same' }, { name: 'same' }])), /duplicate/);
  assert.throws(() => readArchive(archive([{ name: 'base/assets/bridge.js', mode: 0xa1ff }])), /Unsafe/);
  assert.throws(() => readArchive(archive([{ name: 'pipe', mode: 0x11a4 }])), /Unsafe/);
});

test('Archive checks reject altered payloads, mismatching local names and truncated directories', () => {
  const changed = archive([{ name: 'assets/bridge.js' }]); changed[30 + 'assets/bridge.js'.length] ^= 1;
  assert.throws(() => readArchive(changed), /checksum/);
  const mismatching = archive([{ name: 'assets/bridge.js' }]); mismatching[30] = 66;
  assert.throws(() => readArchive(mismatching), /disagrees/);
  const truncated = archive([{ name: 'assets/bridge.js' }]).subarray(0, -1);
  assert.throws(() => readArchive(truncated), /directory/);
  const tooLarge = archive([{ name: 'assets/bridge.js' }]); const central = tooLarge.readUInt32LE(tooLarge.length - 6);
  tooLarge.writeUInt32LE(16 * 1024 * 1024 + 1, central + 24);
  assert.throws(() => readArchive(tooLarge), /bounds/);
});

function moduleEntries() {
  return new Map(['manifest/AndroidManifest.xml', 'resources.pb', 'dex/classes.dex', 'assets/bridge.js', 'res/drawable/milo.png'].map((name) => [name, Buffer.from('packaged')]));
}
test('Base modules require protobuf resources and correctly placed manifest and DEX', () => {
  validateEntries(moduleEntries(), 'module');
  for (const name of ['manifest/AndroidManifest.xml', 'resources.pb', 'dex/classes.dex', 'assets/bridge.js']) {
    const entries = moduleEntries(); entries.delete(name); assert.throws(() => validateEntries(entries, 'module'), /Missing/);
  }
  for (const name of ['resources.arsc', 'classes.dex', 'AndroidManifest.xml', 'assets/fixture_ca.pem', 'lib/arm64-v8a/unknown.so', 'assets/extra.js', 'META-INF/CERT.RSA']) {
    const entries = moduleEntries(); entries.set(name, Buffer.from('unexpected')); assert.throws(() => validateEntries(entries, 'module'), /Unexpected|Test-only/);
  }
});
test('Bundles accept exactly the base module and bundle configuration without signatures or test tools', () => {
  const entries = new Map([...moduleEntries()].map(([name, value]) => [`base/${name}`, value])); entries.set('BundleConfig.pb', Buffer.from('config'));
  entries.set('base/assets.pb', Buffer.from('asset declaration'));
  validateEntries(entries, 'bundle');
  entries.set('feature/dex/classes.dex', Buffer.from('unexpected')); assert.throws(() => validateEntries(entries, 'bundle'), /Unexpected/);
  entries.delete('feature/dex/classes.dex'); entries.delete('BundleConfig.pb'); assert.throws(() => validateEntries(entries, 'bundle'), /configuration/);
});

function dex(values) {
  const strings = values.map((value) => Buffer.concat([Buffer.from([value.length]), Buffer.from(value), Buffer.from([0])])), start = 112 + values.length * 4;
  const bytes = Buffer.alloc(start + strings.reduce((sum, value) => sum + value.length, 0)); bytes.write('dex\n035\0');
  bytes.writeUInt32LE(bytes.length, 32); bytes.writeUInt32LE(112, 36); bytes.writeUInt32LE(0x12345678, 40); bytes.writeUInt32LE(values.length, 56); bytes.writeUInt32LE(112, 60);
  let cursor = start; strings.forEach((value, index) => { bytes.writeUInt32LE(cursor, 112 + index * 4); value.copy(bytes, cursor); cursor += value.length; }); return bytes;
}
const ordinaryStrings = ['Lapp/miloroute/MainActivity;', 'Lapp/miloroute/BuildConfig;'];
test('Packaged DEX must contain the app and configured service, with no native runtime fixtures', () => {
  validateDex(dex(ordinaryStrings), '');
  const origin = 'https://service.example.test'; validateDex(dex([...ordinaryStrings, origin]), origin);
  assert.throws(() => validateDex(dex(ordinaryStrings), origin), /origin/);
  for (const value of ['Lapp/miloroute/NativeRuntimeChecks;', 'Lapp/miloroute/KeyboardRuntimeChecks;', 'TEST ONLY', 'fixture_ca', 'android-organic-v1', 'android-share-v1']) assert.throws(() => validateDex(dex([...ordinaryStrings, value]), ''), /test-only/);
  assert.throws(() => validateDex(dex(['Lapp/other/MainActivity;']), ''), /missing/);
  const corrupt = dex(ordinaryStrings); corrupt.writeUInt32LE(0xffffffff, 60); assert.throws(() => dexStrings(corrupt), /table/);
});

function manifest() {
  return readFileSync(new URL('../native/android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8').replace('package="app.miloroute"', 'package="app.miloroute" android:versionCode="1" android:versionName="0.1.0"');
}
test('Bundle manifest enforces release identity, versions, SDK bounds and four foreground permissions', () => {
  const xml = manifest(); validateManifest(xml);
  validateManifest(xml.replace('versionCode="1"', 'versionCode="2"').replace('versionName="0.1.0"', 'versionName="0.2.0"'), '2', '0.2.0');
  for (const [before, after] of [['package="app.miloroute"', 'package="other.app"'], ['versionCode="1"', 'versionCode="2"'], ['targetSdkVersion="36"', 'targetSdkVersion="35"'],
    ['minSdkVersion="26"', 'minSdkVersion="24"'], ['debuggable="false"', 'debuggable="true"'], ['usesCleartextTraffic="false"', 'usesCleartextTraffic="true"'], ['allowBackup="false"', 'allowBackup="true"']]) {
    assert.throws(() => validateManifest(xml.replace(before, after)), /release policy/);
  }
  const extra = '<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />';
  assert.throws(() => validateManifest(xml.replace('</manifest>', `${extra}</manifest>`)), /four foreground/);
  assert.throws(() => validateManifest(xml.replace('</manifest>', '<instrumentation android:name="app.miloroute.NativeRuntimeChecks" /></manifest>')), /test-only/);
  assert.throws(() => validateManifest(xml.replace('<application ', '<application android:networkSecurityConfig="@xml/fixture" ')), /test-only/);
  assert.throws(() => validateManifest(xml.replace('<application ', '<application android:testOnly="true" ')), /test-only/);
  assert.throws(() => validateManifest(xml.replace('</application>', '<activity-alias android:name=".Alias" android:targetActivity=".MainActivity" android:exported="true" /></application>')), /components/);
  assert.throws(() => validateManifest(xml.replace('</application>', '<service android:name=".Unexpected" /></application>')), /components/);
});

test('Release provenance requires exact fresh APK bytes, ordinary policy and selected service/version', () => {
  const bytes = Buffer.from('release bytes'), path = '/repo/work/android-build/release/miloroute-release-unsigned.apk';
  const summary = { apk: path, mode: 'unsigned-release', productionSigned: false, fixtureCA: false, instrumentation: false, keyboardInstrumentation: false, minSdk: 26, targetSdk: 36,
    configured: false, serviceOrigin: null, versionCode: 1, versionName: '0.1.0', sha256: createHash('sha256').update(bytes).digest('hex') };
  validateRelease(summary, bytes, path, options);
  for (const invalid of [{ mode: 'local-debug' }, { fixtureCA: true }, { instrumentation: true }, { keyboardInstrumentation: true }, { productionSigned: true }, { configured: true }, { targetSdk: 35 }, { versionCode: 2 }, { versionName: 'other' }, { sha256: '0'.repeat(64) }, { apk: '/other.apk' }]) {
    assert.throws(() => validateRelease({ ...summary, ...invalid }, bytes, path, options), /ordinary unsigned/);
  }
  assert.throws(() => validateRelease(summary, Buffer.from('changed bytes'), path, options), /hash-matched/);
});

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'miloroute-bundle-'))); t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = join(root, 'native/android/scripts/bundle.mjs'), build = join(root, 'native/android/scripts/build.mjs'), output = join(root, 'work/android-build/bundle');
  mkdirSync(dirname(script), { recursive: true }); mkdirSync(output, { recursive: true });
  copyFileSync(new URL('../native/android/scripts/bundle.mjs', import.meta.url), script);
  copyFileSync(new URL('../native/android/scripts/build.mjs', import.meta.url), build);
  copyFileSync(new URL('../native/android/scripts/migration-config.mjs', import.meta.url),join(dirname(script),'migration-config.mjs'));
  copyFileSync(new URL('../native/android/released-origins.json', import.meta.url),join(root,'native/android/released-origins.json'));
  writeFileSync(join(output, 'bundle-summary.json'), 'old PASS'); writeFileSync(join(output, 'miloroute-release-unsigned.aab'), 'old AAB');
  const env = { ...process.env, ANDROID_SDK_ROOT: join(root, 'sdk'), JAVA_HOME: join(root, 'jdk') };
  delete env.BUNDLETOOL_JAR; delete env.BUNDLE_AAPT2; delete env.MILOROUTE_APP_ORIGIN; delete env.MILOROUTE_APP_HOST;
  const run = (args, file = script) => spawnSync(process.execPath, [file, ...args], { env, encoding: 'utf8', timeout: 10000 });
  return { root, script, build, output, env, run };
}
test('Invalid CLI and missing tools neither execute a tool nor mutate existing build artifacts', (t) => {
  const f = fixture(t);
  const invalid = f.run(['--bundletool', installed, '--fixture-ca', '/tmp/test.pem']); assert.notEqual(invalid.status, 0); assert.match(invalid.stderr, /Unknown/);
  const missing = f.run(['--bundletool', join(f.root, 'missing.jar'), '--aapt2', '/missing/aapt2']); assert.notEqual(missing.status, 0); assert.match(missing.stderr, /missing/);
  assert.equal(readFileSync(join(f.output, 'bundle-summary.json'), 'utf8'), 'old PASS');
  assert.equal(readFileSync(join(f.output, 'miloroute-release-unsigned.aab'), 'utf8'), 'old AAB');
});
test('Invalid APK version flags fail before output deletion or any installed tool lookup', (t) => {
  const f = fixture(t), release = join(f.root, 'work/android-build/release'); mkdirSync(release); writeFileSync(join(release, 'keep'), 'unchanged');
  for (const args of [['--version-code', '0'], ['--version-code', '1e3'], ['--version-code', '2100000001'], ['--version-name', 'v1'], ['--version-name', '1/2']]) {
    const result = f.run(args, f.build); assert.notEqual(result.status, 0); assert.match(result.stderr, /Version/); assert.doesNotMatch(result.stderr, /installed tool/);
    assert.equal(readFileSync(join(release, 'keep'), 'utf8'), 'unchanged');
  }
});

function fakeInstalledTools(f) {
  const calls = join(f.root, 'tool-calls'), jar = join(f.root, 'bundletool.jar'); writeFileSync(jar, 'TEST ONLY fake installed JAR');
  for (const name of ['bin/java', 'bin/jar', 'bin/javac', 'bin/keytool']) {
    const path = join(f.env.JAVA_HOME, name); mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `#!${process.execPath}\nimport{appendFileSync}from'node:fs';appendFileSync(${JSON.stringify(calls)},process.argv.slice(2).join(' ')+'\\n');process.stdout.write('1.17.2\\n');\n`); chmodSync(path, 0o755);
  }
  for (const name of ['build-tools/36.0.0/aapt2', 'build-tools/36.0.0/d8', 'build-tools/36.0.0/zipalign', 'build-tools/36.0.0/apksigner', 'platforms/android-36/android.jar']) {
    const path = join(f.env.ANDROID_SDK_ROOT, name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, 'fake installed tool');
  }
  const aapt = join(f.env.ANDROID_SDK_ROOT, 'build-tools/36.0.0/aapt2');
  writeFileSync(aapt, `#!${process.execPath}\nprocess.stdout.write('Android Asset Packaging Tool (aapt) 2.20-test\\n');\n`); chmodSync(aapt, 0o755);
  f.env.BUNDLE_AAPT2 = aapt;
  const source = join(f.root, 'native/android/app/src/main'); mkdirSync(source, { recursive: true }); writeFileSync(join(source, 'AndroidManifest.xml'), 'TEST ONLY input');
  return { calls, jar, source };
}
test('After validated preflight, a failed fresh release build removes prior AAB and PASS only in the owned bundle directory', (t) => {
  const f = fixture(t), { calls, jar } = fakeInstalledTools(f);
  writeFileSync(f.build, 'throw new Error("TEST ONLY fresh release failure");');
  const signing = join(f.root, 'work/android-build/signing'); mkdirSync(signing); writeFileSync(join(signing, 'keep'), 'private material sentinel');
  const result = f.run(['--bundletool', jar]); assert.notEqual(result.status, 0); assert.match(result.stderr, /fresh release failure/);
  assert.equal(existsSync(join(f.output, 'bundle-summary.json')), false); assert.equal(existsSync(join(f.output, 'miloroute-release-unsigned.aab')), false);
  assert.equal(readFileSync(join(signing, 'keep'), 'utf8'), 'private material sentinel'); assert.match(readFileSync(calls, 'utf8'), /version/);
});

test('A symlinked output is rejected without clearing its external target', (t) => {
  const f = fixture(t), { jar } = fakeInstalledTools(f), outside = join(f.root, 'external'); mkdirSync(outside); writeFileSync(join(outside, 'keep'), 'external sentinel');
  rmSync(f.output, { recursive: true }); symlinkSync(outside, f.output, 'dir');
  const result = f.run(['--bundletool', jar]); assert.notEqual(result.status, 0); assert.match(result.stderr, /repository-owned directory/);
  assert.equal(readFileSync(join(outside, 'keep'), 'utf8'), 'external sentinel');
});

test('Native source provenance records deterministic known public build inputs and rejects symlinked or unexpected content', (t) => {
  const f = fixture(t), { source } = fakeInstalledTools(f);
  mkdirSync(join(source, 'assets')); writeFileSync(join(source, 'assets/bridge.js'), 'public native bridge');
  const first = nativeSourceRecords(source); assert.deepEqual(first.map((entry) => entry.path), ['AndroidManifest.xml', 'assets/bridge.js']);
  assert.deepEqual(nativeSourceRecords(source), first); writeFileSync(join(source, 'assets/bridge.js'), 'changed bridge');
  assert.notEqual(nativeSourceRecords(source)[1].sha256, first[1].sha256);
  writeFileSync(join(source, 'assets/account.key'), 'synthetic secret sentinel'); assert.throws(() => nativeSourceRecords(source), /Unexpected/);
  rmSync(join(source, 'assets/account.key')); symlinkSync(join(source, 'AndroidManifest.xml'), join(source, 'assets/extra.js'));
  assert.throws(() => nativeSourceRecords(source), /symlink/);
});
