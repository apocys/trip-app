import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import {migrationOrigins,migrationModuleFiles} from './migration-config.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const permissions = ['INTERNET', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'POST_NOTIFICATIONS'].map((name) => `android.permission.${name}`);

export function parseOptions(args, env = process.env) {
  const options = { bundletool: env.BUNDLETOOL_JAR ?? '', aapt2: env.BUNDLE_AAPT2 ?? '', origin: env.MILOROUTE_APP_ORIGIN ?? '', host: env.MILOROUTE_APP_HOST ?? '', versionCode: '1', versionName: '0.1.0', migrationOrigins: [] };
  const seen = new Set();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if(arg==='--migration-origin'){const value=args[++index];if(!value||value.startsWith('--'))throw new Error('Missing migration origin');options.migrationOrigins.push(value);continue;}
    if (!['--bundletool', '--aapt2', '--origin', '--host', '--version-code', '--version-name'].includes(arg) || seen.has(arg)) throw new Error(`Unknown or duplicate bundle argument: ${arg}`);
    seen.add(arg);
    const value = args[++index];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
    options[({ '--version-code': 'versionCode', '--version-name': 'versionName' })[arg] ?? arg.slice(2)] = value;
  }
  if (!/^[1-9][0-9]{0,9}$/.test(options.versionCode) || Number(options.versionCode) > 2100000000) throw new Error('Version code must be a decimal integer from 1 to 2100000000, without leading zeros');
  if (!/^[0-9][A-Za-z0-9._+-]{0,63}$/.test(options.versionName)) throw new Error('Version name must contain 1 to 64 release-label characters and start with a digit');
  if (!isAbsolute(options.bundletool) || !options.bundletool.endsWith('.jar')) throw new Error('Choose an installed bundletool with an absolute --bundletool .jar path or BUNDLETOOL_JAR');
  if (!isAbsolute(options.aapt2)) throw new Error('Choose an installed converter with an absolute --aapt2 path or BUNDLE_AAPT2');
  if (!options.origin && !options.host){migrationOrigins(options.migrationOrigins,'');return options;}
  let url;
  try { url = new URL(options.origin); } catch { throw new Error('Both an exact HTTPS origin and host are required'); }
  if (!options.host || options.origin.length > 2048 || /[\x00-\x20\x7f\\?#@]/.test(options.origin)
      || url.protocol !== 'https:' || url.username || url.password || !['', '/'].includes(url.pathname)
      || url.hostname.toLowerCase() !== options.host.toLowerCase() || options.host.toLowerCase() === 'localhost'
      || !/^https:\/\/[^/]+\/?$/.test(options.origin)) throw new Error('Both an exact HTTPS origin and host are required');
  return { ...options, origin: url.origin, host: url.hostname, migrationOrigins:migrationOrigins(options.migrationOrigins,url.origin) };
}

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}

// Read the ZIP directory before extracting anything. No shell unzip or trusted paths from an archive.
export function readArchive(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 22 || bytes.length > 32 * 1024 * 1024) throw new Error('Invalid or oversized archive');
  let end = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65557); index -= 1) {
    if (bytes.readUInt32LE(index) === 0x06054b50 && index + 22 + bytes.readUInt16LE(index + 20) === bytes.length) { end = index; break; }
  }
  if (end < 0 || bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6)
      || bytes.readUInt16LE(end + 8) !== bytes.readUInt16LE(end + 10)) throw new Error('Invalid ZIP directory');
  const count = bytes.readUInt16LE(end + 10), directorySize = bytes.readUInt32LE(end + 12), start = bytes.readUInt32LE(end + 16);
  if (!count || count > 512 || start + directorySize !== end) throw new Error('Unexpected ZIP directory bounds');
  const entries = new Map();
  let cursor = start, total = 0;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > end || bytes.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Invalid ZIP entry');
    const flags = bytes.readUInt16LE(cursor + 8), method = bytes.readUInt16LE(cursor + 10), crc = bytes.readUInt32LE(cursor + 16);
    const compressed = bytes.readUInt32LE(cursor + 20), size = bytes.readUInt32LE(cursor + 24), length = bytes.readUInt16LE(cursor + 28);
    const extra = bytes.readUInt16LE(cursor + 30), comment = bytes.readUInt16LE(cursor + 32), mode = bytes.readUInt32LE(cursor + 38) >>> 16;
    const offset = bytes.readUInt32LE(cursor + 42), next = cursor + 46 + length + extra + comment;
    if (next > end || (flags & ~0x808) || ![0, 8].includes(method) || bytes.readUInt16LE(cursor + 34)) throw new Error('Unsupported ZIP entry');
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + length), name = nameBytes.toString('utf8');
    if (!name || !Buffer.from(name).equals(nameBytes) || !/^[A-Za-z0-9_./-]+$/.test(name) || name.startsWith('/')
        || name.split('/').some((part, partIndex, parts) => part === '.' || part === '..' || (!part && partIndex !== parts.length - 1))
        || entries.has(name) || (mode & 0xf000) === 0xa000 || ((mode & 0xf000) && ![0x4000, 0x8000].includes(mode & 0xf000))) throw new Error(`Unsafe or duplicate ZIP path: ${name}`);
    total += size;
    if (size > 16 * 1024 * 1024 || total > 32 * 1024 * 1024 || offset + 30 > start || bytes.readUInt32LE(offset) !== 0x04034b50) throw new Error('Invalid ZIP payload bounds');
    const localLength = bytes.readUInt16LE(offset + 26), localExtra = bytes.readUInt16LE(offset + 28), payload = offset + 30 + localLength + localExtra;
    if (bytes.readUInt16LE(offset + 6) !== flags || bytes.readUInt16LE(offset + 8) !== method
        || !bytes.subarray(offset + 30, offset + 30 + localLength).equals(nameBytes) || payload + compressed > start) throw new Error('ZIP local entry disagrees with its directory');
    const encoded = bytes.subarray(payload, payload + compressed);
    const content = method === 8 ? inflateRawSync(encoded, { maxOutputLength: Math.max(1, size) }) : encoded;
    if (content.length !== size || crc32(content) !== crc || (name.endsWith('/') && content.length)) throw new Error('ZIP payload checksum or size mismatch');
    entries.set(name, content); cursor = next;
  }
  if (cursor !== end) throw new Error('Unexpected ZIP directory data');
  return entries;
}

export function validateEntries(entries, kind, recoveryFiles = []) {
  if(recoveryFiles.some(file=>!/^assets\/recovery\/(?:index\.html|modules\/(?:public|shared)\/[A-Za-z0-9_./-]+\.(?:mjs|js))$/.test(file)||file.split('/').includes('..')))throw new Error('Unexpected recovery asset declaration');
  const prefix = kind === 'bundle' ? 'base/' : '';
  const required = kind === 'apk' ? ['AndroidManifest.xml', 'resources.arsc', 'classes.dex', 'assets/bridge.js']
    : [`${prefix}manifest/AndroidManifest.xml`, `${prefix}resources.pb`, `${prefix}dex/classes.dex`, `${prefix}assets/bridge.js`];
  required.push(...recoveryFiles.map(file=>prefix+file));
  const recoveryDirectories=new Set(recoveryFiles.flatMap(file=>file.split('/').slice(0,-1).map((_,index)=>prefix+file.split('/').slice(0,index+1).join('/')+'/')));
  if (!['apk', 'module', 'bundle'].includes(kind)) throw new Error('Unknown archive kind');
  for (const name of required) if (!entries.get(name)?.length) throw new Error(`Missing packaged ${name}`);
  for (const name of entries.keys()) {
    if (/fixture|NativeRuntimeChecks|runtime-check|share-fixture|organic-fixture/i.test(name)) throw new Error('Test-only content must not be packaged');
    const file = name.startsWith(prefix) ? name.slice(prefix.length) : null;
    const allowed = required.includes(name) || (file && /^res\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(file))
      || (kind === 'bundle' && ['BundleConfig.pb', 'base/assets.pb'].includes(name)) || name === 'META-INF/MANIFEST.MF';
    if (!allowed && !name.endsWith('/')) throw new Error(`Unexpected packaged entry: ${name}`);
    if (name.endsWith('/') && !['META-INF/', `${prefix}res/`, `${prefix}assets/`, `${prefix}dex/`, `${prefix}manifest/`, 'base/'].includes(name)
        && !recoveryDirectories.has(name) && !(file && /^res\/[A-Za-z0-9_-]+\/$/.test(file))) throw new Error(`Unexpected packaged directory: ${name}`);
  }
  if (kind === 'bundle' && !entries.get('BundleConfig.pb')?.length) throw new Error('Missing bundle configuration');
  if (kind === 'bundle' && !entries.get('base/assets.pb')?.length) throw new Error('Missing bundle asset declaration');
}

export function dexStrings(bytes) {
  if (bytes.length < 112 || !/^dex\n0[0-9]{2}\0$/.test(bytes.subarray(0, 8).toString('ascii'))
      || bytes.readUInt32LE(32) !== bytes.length || bytes.readUInt32LE(36) !== 112 || bytes.readUInt32LE(40) !== 0x12345678) throw new Error('Invalid packaged DEX');
  const count = bytes.readUInt32LE(56), offset = bytes.readUInt32LE(60), values = [];
  if (!count || count > 100000 || offset < 112 || offset + count * 4 > bytes.length) throw new Error('Invalid DEX string table');
  for (let index = 0; index < count; index += 1) {
    let cursor = bytes.readUInt32LE(offset + index * 4), lengthBytes = 0;
    if (cursor < 112 || cursor >= bytes.length) throw new Error('Invalid DEX string offset');
    while (cursor < bytes.length && (bytes[cursor++] & 0x80)) if (++lengthBytes >= 5) throw new Error('Invalid DEX string length');
    const end = bytes.indexOf(0, cursor);
    if (end < 0) throw new Error('Unterminated DEX string');
    values.push(bytes.subarray(cursor, end).toString('utf8'));
  }
  return values;
}

export function validateDex(bytes, origin) {
  const strings = dexStrings(bytes);
  if (!strings.includes('Lapp/miloroute/MainActivity;') || !strings.includes('Lapp/miloroute/BuildConfig;')
      || strings.some((value) => /(?:Native|Keyboard)RuntimeChecks|TEST ONLY|fixture_ca|fixture_network_security|android-(?:share|organic)-v1/.test(value))) throw new Error('DEX is missing the app or includes test-only classes');
  if (origin && !strings.includes(origin)) throw new Error('Configured service origin is missing from packaged DEX');
}

function attribute(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), values = [...tag.matchAll(new RegExp(`(?:^|\\s)${escaped}="([^"]*)"`, 'g'))];
  if (values.length !== 1) throw new Error(`Missing or duplicate manifest attribute: ${name}`);
  return values[0][1];
}

export function validateManifest(xml, versionCode = '1', versionName = '0.1.0') {
  if (typeof xml !== 'string' || xml.length > 65536 || /<!|&|<instrumentation\b|networkSecurityConfig|fixture|debug-overrides|testOnly|<uses-permission-sdk/i.test(xml)) throw new Error('Invalid or test-only manifest');
  const tags = (name) => [...xml.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((match) => match[0]);
  const only = (name) => { const found = tags(name); if (found.length !== 1) throw new Error(`Manifest must contain exactly one ${name}`); return found[0]; };
  const manifest = only('manifest'), sdk = only('uses-sdk'), app = only('application');
  if (attribute(manifest, 'package') !== 'app.miloroute' || attribute(manifest, 'android:versionCode') !== versionCode
      || attribute(manifest, 'android:versionName') !== versionName || attribute(sdk, 'android:minSdkVersion') !== '26'
      || attribute(sdk, 'android:targetSdkVersion') !== '36' || attribute(app, 'android:debuggable') !== 'false'
      || attribute(app, 'android:usesCleartextTraffic') !== 'false' || attribute(app, 'android:allowBackup') !== 'false') throw new Error('Bundle manifest differs from the ordinary release policy');
  const actual = tags('uses-permission').map((tag) => attribute(tag, 'android:name')).sort();
  if (JSON.stringify(actual) !== JSON.stringify([...permissions].sort())) throw new Error('Bundle must contain exactly the four foreground app permissions');
  if (tags('activity').length !== 1 || tags('receiver').length !== 1 || tags('service').length || tags('provider').length
      || !['.MainActivity', 'app.miloroute.MainActivity'].includes(attribute(only('activity'), 'android:name'))
      || attribute(only('activity'), 'android:exported') !== 'true'
      || !['.ReminderReceiver', 'app.miloroute.ReminderReceiver'].includes(attribute(only('receiver'), 'android:name'))
      || attribute(only('receiver'), 'android:exported') !== 'false') throw new Error('Unexpected bundle app components');
}

export function validateRelease(summary, apk, apkPath, options) {
  if (summary.apk !== apkPath || summary.mode !== 'unsigned-release' || summary.productionSigned !== false
      || summary.fixtureCA !== false || summary.instrumentation !== false || summary.keyboardInstrumentation !== false || summary.minSdk !== 26 || summary.targetSdk !== 36
      || summary.configured !== Boolean(options.origin) || summary.serviceOrigin !== (options.origin || null)
      || JSON.stringify(summary.migrationOrigins??[]) !== JSON.stringify(options.migrationOrigins??[])
      || summary.versionCode !== Number(options.versionCode) || summary.versionName !== options.versionName
      || summary.sha256 !== sha256(apk)) throw new Error('A fresh hash-matched ordinary unsigned API36 release is required');
}

function run(command, args, env, cwd = repo, includeStderr = false) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 180000 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status})\n${result.stdout}${result.stderr}`);
  return result.stdout + (includeStderr ? result.stderr : '');
}

export function nativeSourceRecords(source) {
  const records = [];
  function visit(directory, prefix = '') {
    if (lstatSync(directory).isSymbolicLink()) throw new Error('Native source directories must not be symlinks');
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const name = `${prefix}${entry.name}`, path = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Native source inputs must not be symlinks');
      if (entry.isDirectory() && /^(java|res|assets)(\/|$)/.test(name)) visit(path, `${name}/`);
      else if (entry.isFile() && (name === 'AndroidManifest.xml' || name === 'assets/bridge.js' || name === 'assets/recovery/index.html' || /^java\/[A-Za-z0-9_/.-]+\.java$/.test(name) || /^res\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.(xml|png)$/.test(name))) {
        const bytes = readFileSync(path);
        if (records.length >= 256 || bytes.length > 16 * 1024 * 1024) throw new Error('Native source inputs exceed the bounded artifact scope');
        records.push({ path: name, sha256: sha256(bytes) });
      } else throw new Error(`Unexpected native app source input: ${name}`);
    }
  }
  visit(source); return records.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
}

export function main(args = process.argv.slice(2), environment = process.env) {
  const options = parseOptions(args, environment);
  const sdk = environment.ANDROID_SDK_ROOT ?? '/opt/homebrew/share/android-commandlinetools', javaHome = environment.JAVA_HOME ?? '/opt/homebrew/opt/openjdk@17';
  const tools = join(sdk, 'build-tools/36.0.0'), java = join(javaHome, 'bin/java'), jar = join(javaHome, 'bin/jar'), aapt = join(tools, 'aapt2');
  const converter = options.aapt2;
  const env = { ...environment, JAVA_HOME: javaHome, PATH: `${join(javaHome, 'bin')}:${environment.PATH ?? ''}` };
  for (const file of [options.bundletool, java, jar, aapt, converter, join(javaHome, 'bin/javac'), join(javaHome, 'bin/keytool'), join(tools, 'd8'), join(tools, 'zipalign'), join(tools, 'apksigner'), join(sdk, 'platforms/android-36/android.jar')]) {
    if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`Required installed tool is missing: ${file}`);
  }
  const version = run(java, ['-jar', options.bundletool, 'version'], env).trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Installed bundletool did not report a valid version');
  const converterVersion = run(converter, ['version'], env, repo, true).trim();
  if (!/^Android Asset Packaging Tool \(aapt\) [^\r\n]{1,128}$/.test(converterVersion)) throw new Error('Installed AAPT2 did not report a valid version');
  const source = join(repo, 'native/android/app/src/main'), sourceFiles = nativeSourceRecords(source);
  const output = join(repo, 'work/android-build/bundle');
  // Guard every ancestor before clearing this one fixed directory, never debug, release or signing.
  for (const path of [join(repo, 'work'), join(repo, 'work/android-build'), output, join(repo, 'work/android-build/release')]) {
    if (existsSync(path) && (lstatSync(path).isSymbolicLink() || !lstatSync(path).isDirectory() || realpathSync(path) !== path)) throw new Error('Bundle output must be an ordinary repository-owned directory');
  }
  rmSync(output, { recursive: true, force: true }); mkdirSync(output, { recursive: true });
  const bundle = join(output, 'miloroute-release-unsigned.aab'), summaryPath = join(output, 'bundle-summary.json');
  try {
    run(process.execPath, [join(repo, 'native/android/scripts/build.mjs'), '--release', '--version-code', options.versionCode, '--version-name', options.versionName, ...(options.origin ? ['--origin', options.origin, '--host', options.host] : []),...options.migrationOrigins.flatMap(value=>['--migration-origin',value])], env);
    const release = join(repo, 'work/android-build/release'), apkPath = join(release, 'miloroute-release-unsigned.apk');
    const apk = readFileSync(apkPath), summary = JSON.parse(readFileSync(join(release, 'build-summary.json'), 'utf8'));
    validateRelease(summary, apk, apkPath, options);
    const recoveryFiles=['assets/recovery/index.html',...migrationModuleFiles(repo).map(file=>'assets/recovery/modules/'+file)];
    const recoveryHashes=Object.fromEntries(recoveryFiles.map(file=>[file,sha256(readFileSync(join(release,file)))]));
    const apkEntries = readArchive(apk); validateEntries(apkEntries, 'apk',recoveryFiles);
    for(const file of recoveryFiles)if(sha256(apkEntries.get(file))!==recoveryHashes[file])throw new Error('Recovery schema assets differ from the release input');
    const dex = apkEntries.get('classes.dex'); validateDex(dex, options.origin);
    if (!dex.equals(readFileSync(join(release, 'dex/classes.dex')))
        || !apkEntries.get('assets/bridge.js').equals(readFileSync(join(repo, 'native/android/app/src/main/assets/bridge.js')))) throw new Error('Packaged DEX or bridge assets differ from the release input');
    const manifest = run(aapt, ['dump', 'xmltree', apkPath, '--file', 'AndroidManifest.xml'], env);
    if (/instrumentation|networkSecurityConfig|fixture|testOnly/.test(manifest) || !/debuggable[^\n]*=(?:false|(?:\(type 0x12\))?0x0)\s*$/m.test(manifest)) throw new Error('Packaged APK includes debug or test-only policy');
    writeFileSync(join(output, 'input-manifest.txt'), manifest);
    const proto = join(output, 'resources-proto.apk');
    run(converter, ['convert', '--output-format', 'proto', '-o', proto, join(release, 'resources.apk')], env);
    const converted = readArchive(readFileSync(proto)), module = new Map();
    for (const [name, bytes] of converted) {
      if (name.endsWith('/') || name === 'META-INF/MANIFEST.MF') continue;
      const target = name === 'AndroidManifest.xml' ? 'manifest/AndroidManifest.xml' : name === 'classes.dex' ? 'dex/classes.dex' : name;
      module.set(target, bytes);
    }
    validateEntries(module, 'module',recoveryFiles);
    if (!module.get('dex/classes.dex').equals(dex) || !module.get('assets/bridge.js').equals(apkEntries.get('assets/bridge.js'))) throw new Error('Resource conversion changed DEX or bridge assets');
    const staging = join(output, 'base'); mkdirSync(staging);
    for (const [name, bytes] of module) { const path = join(staging, name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); }
    const zip = join(output, 'base.zip');
    run(jar, ['cMf', zip, '-C', staging, '.'], env);
    validateEntries(readArchive(readFileSync(zip)), 'module',recoveryFiles);
    run(java, ['-jar', options.bundletool, 'build-bundle', `--modules=${zip}`, `--output=${bundle}`], env);
    const validation = run(java, ['-jar', options.bundletool, 'validate', `--bundle=${bundle}`], env);
    const xml = run(java, ['-jar', options.bundletool, 'dump', 'manifest', `--bundle=${bundle}`, '--module=base'], env);
    validateManifest(xml, options.versionCode, options.versionName);
    const bundleBytes = readFileSync(bundle), entries = readArchive(bundleBytes); validateEntries(entries, 'bundle',recoveryFiles);
    for(const file of recoveryFiles)if(sha256(entries.get('base/'+file))!==recoveryHashes[file])throw new Error('Bundle changed an offline recovery asset');
    if (!entries.get('base/dex/classes.dex').equals(dex) || !entries.get('base/assets/bridge.js').equals(apkEntries.get('assets/bridge.js'))) throw new Error('Bundle changed release DEX or bridge assets');
    if (JSON.stringify(nativeSourceRecords(source)) !== JSON.stringify(sourceFiles)) throw new Error('Native source inputs changed during the bundle build');
    writeFileSync(join(output, 'bundle-manifest.xml'), xml); writeFileSync(join(output, 'bundle-validation.txt'), validation);
    const report = { migrationOrigins:options.migrationOrigins,recoveryAssets:recoveryHashes,bundle, mode: 'unsigned-bundle', productionSigned: false, configured: Boolean(options.origin), serviceOrigin: options.origin || null,
      fixtureCA: false, instrumentation: false, debuggable: false, minSdk: 26, targetSdk: 36, versionCode: Number(options.versionCode), versionName: options.versionName, validation: 'PASS',
      sha256: sha256(bundleBytes), inputAPK: apkPath, inputAPKsha256: summary.sha256, dexSha256: sha256(dex),
      bundletool: { path: options.bundletool, version, sha256: sha256(readFileSync(options.bundletool)) },
      aapt2: { path: converter, version: converterVersion, sha256: sha256(readFileSync(converter)) },
      nativeSource: { sha256: sha256(Buffer.from(JSON.stringify(sourceFiles))), files: sourceFiles },
      limits: ['Unsigned: supply a production upload key before Play submission.', 'No hosting, store submission, generated APK or physical-device acceptance is established by this bundle build.'] };
    writeFileSync(summaryPath, `${JSON.stringify(report, null, 2)}\n`); process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report;
  } catch (error) {
    rmSync(bundle, { force: true }); rmSync(summaryPath, { force: true });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { process.stderr.write(`${error.message}\n`); process.exitCode = 1; }
}
