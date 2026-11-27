import {localMealSource} from './restaurant-geopackage.mjs';
import {tollAccessCurrent} from './tolls.mjs';
import {constants} from 'node:fs';
import {lstat, mkdir, open, realpath, rename, rmdir, unlink} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash, randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
import {OVERPASS_CH_ENDPOINT} from './overpass-ch.mjs';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const BUILD_PUBLIC = fileURLToPath(new URL('../dist/public', import.meta.url));
/** @returns {Promise<Buffer>} */
const derive = (password, salt) => new Promise((resolve,reject) => scrypt(password,salt,64,{N:16384,r:8,p:1,maxmem:32*1024*1024},(error,key)=>error?reject(error):resolve(key)));
const COOKIE = 'miloroute_admin';
const SESSION_MS = 8 * 3600000;
const LOGIN_WINDOW_MS = 15 * 60000;
const MAX_FILE_BYTES = 65536;
const MAX_AUDIT = 50;
const inside = (file, root) => file === root || file.startsWith(root + path.sep);
const ownObject = value => value && typeof value === 'object' && !Array.isArray(value);
const exact = (value, keys) => ownObject(value) && Object.keys(value).length === keys.length && Object.keys(value).every(key => keys.includes(key));
const allowedKeys = (value, keys) => ownObject(value) && Object.keys(value).every(key => keys.includes(key));
const count = value => Number.isSafeInteger(value) && value >= 0;
const optionalNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const configured = value => typeof value === 'string' && value.length > 0;
const safeText = value => typeof value === 'string' && /^[\x21-\x7e]{8,2048}$/.test(value);
const KEY_VALIDATORS = Object.freeze({
  TRIP_TOMTOM_KEY: value => typeof value === 'string' && /^[A-Za-z0-9_-]{8,256}$/.test(value),
  TRIP_LITEAPI_KEY: value => typeof value === 'string' && /^(?:sand_|sandbox_|prod_)[A-Za-z0-9_-]{8,200}$/.test(value),
  TRIP_TOLLGURU_KEY: safeText,
  TRIP_CHARGEPRICE_KEY: safeText,
  TRIP_OVERPASS_CH_KEY: safeText,
  TRIP_GOOGLE_BROWSER_KEY: value => typeof value === 'string' && /^AIza[A-Za-z0-9_-]{35}$/.test(value),
});
const CATALOG = Object.freeze([
  {id:'routing', name:'TomTom', description:'Traffic-aware road previews. Other routing services are managed by the operator.', portalUrl:'https://my.tomtom.com/', flag:'TRIP_TOMTOM_ROUTING_ENABLED', credential:'TRIP_TOMTOM_KEY', label:'TomTom Routing API key', budget:'routing'},
  {id:'hotels', name:'Nuitée / LiteAPI', description:'Hotel rates and details. Sandbox is test inventory; booking stays disabled.', portalUrl:'https://connect.nuitee.com/apikeys/', flag:'TRIP_HOTELS_ENABLED', credential:'TRIP_LITEAPI_KEY', label:'LiteAPI private API key', budget:'hotels'},
  {id:'tolls', name:'TollGuru', description:'Route toll estimates. Trial terms and expiry remain operator responsibilities.', portalUrl:'https://dashboard.mapup.ai/', flag:'TRIP_TOLLS_ENABLED', credential:'TRIP_TOLLGURU_KEY', label:'TollGuru API key', budget:'tolls'},
  {id:'ev', name:'Chargeprice', description:'Charging tariff estimates; station, vehicle and commercial rights are separate prerequisites.', portalUrl:'https://www.chargeprice.app/', flag:'TRIP_EV_PRICES_ENABLED', credential:'TRIP_CHARGEPRICE_KEY', label:'Chargeprice API key', budget:'ev'},
  {id:'restaurants', name:'Overpass.ch', description:'Restaurant and motorway-area discovery share the same admission allowance.', portalUrl:'https://overpass.ch/', flag:'TRIP_RESTAURANTS_ENABLED', credential:'TRIP_OVERPASS_CH_KEY', label:'Overpass.ch server API key', budget:'restaurants'},
  {id:'google', name:'Google Places UI Kit', description:'Exact reviewed venue details. The website-restricted key is delivered only to the approved Google widget.', portalUrl:'https://console.cloud.google.com/google/maps-apis/credentials', flag:'TRIP_GOOGLE_VENUES_ENABLED', credential:'TRIP_GOOGLE_BROWSER_KEY', label:'Restricted Google browser API key', budget:'google'},
  {id:'geography', name:'IGN addresses', description:'French address and map-point search. No API key required.', portalUrl:'https://cartes.gouv.fr/', flag:'TRIP_GEOGRAPHY_ENABLED'},
  {id:'charging', name:'IRVE live occupancy', description:'This switch controls dynamic occupancy only. Static IRVE charging-station discovery continues; no API key required.', portalUrl:'https://transport.data.gouv.fr/', flag:'TRIP_DYNAMIC_CHARGING_ENABLED'},
  {id:'fuel', name:'Reported fuel prices', description:'Key-free public price discovery. This source is read-only in the panel.', portalUrl:'https://www.prix-carburants.gouv.fr/', readOnly:true},
]);
const IDS = new Set(CATALOG.map(row => row.id));
const FLAGS = new Set(CATALOG.flatMap(row => row.flag ? [row.flag] : []).concat('TRIP_MOTORWAY_AREAS_ENABLED'));
const LIMITS = new Set(['routing','hotels','tolls','ev','restaurants'].flatMap(name => [`TRIP_${name.toUpperCase()}_DAILY_LIMIT`,`TRIP_${name.toUpperCase()}_MONTHLY_LIMIT`]).concat('TRIP_GOOGLE_VENUE_DAILY_LIMIT','TRIP_GOOGLE_VENUE_MONTHLY_LIMIT'));
const VALUE_KEYS = new Set([...Object.keys(KEY_VALIDATORS), ...FLAGS, ...LIMITS, 'TRIP_LITEAPI_ENV']);

export class AdminSetupError extends Error {
  constructor() { super('Admin setup is unavailable. Check the private bootstrap configuration.'); this.name = 'AdminSetupError'; }
}
class AdminRequestError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const invalidConfig = () => { throw new AdminRequestError(400, 'ADMIN_CONFIG_INVALID', 'Check the provider fields and its activation prerequisites.'); };

function safeClock(now) {
  const value = now();
  if (!Number.isSafeInteger(value) || value < 0 || value > 8640000000000000) throw new AdminSetupError();
  return value;
}
function privateFile(stat) {
  return typeof process.getuid === 'function' && stat.isFile() && stat.uid === process.getuid() && stat.nlink === 1 && (stat.mode & 0o777) === 0o600 && stat.size <= MAX_FILE_BYTES;
}
async function privateDirectory(stateDir, publicDir, create = false) {
  if (typeof stateDir !== 'string' || !path.isAbsolute(stateDir) || stateDir.includes('\0') || stateDir.length > 4096) throw new AdminSetupError();
  const directory = path.resolve(stateDir), roots = [path.resolve(PUBLIC), path.resolve(BUILD_PUBLIC), path.resolve(publicDir ?? PUBLIC)];
  if (roots.some(root => inside(directory, root))) throw new AdminSetupError();
  if (create) { try { await mkdir(directory, {mode:0o700}); } catch (error) { if (error.code !== 'EEXIST') throw error; } }
  const stat = await lstat(directory);
  if (typeof process.getuid !== 'function' || !stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o700) throw new AdminSetupError();
  const resolved = await realpath(directory);
  for (const root of roots) {
    let actual = root;
    try { actual = await realpath(root); } catch {}
    if (inside(resolved, actual)) throw new AdminSetupError();
  }
  return directory;
}
async function readPrivate(filename) {
  const handle = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    if (!privateFile(await handle.stat())) throw new AdminSetupError();
    const buffer = Buffer.alloc(MAX_FILE_BYTES + 1);
    let size = 0;
    while (size < buffer.length) {
      const result = await handle.read(buffer, size, buffer.length - size, size);
      if (!result.bytesRead) break;
      size += result.bytesRead;
    }
    if (size > MAX_FILE_BYTES) throw new AdminSetupError();
    return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(buffer.subarray(0, size)));
  } finally { await handle.close(); }
}
async function createPrivate(filename, value) {
  const handle = await open(filename, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
  try { await handle.writeFile(JSON.stringify(value) + '\n'); await handle.sync(); } finally { await handle.close(); }
}
async function syncDirectory(directory) {
  const handle = await open(directory, constants.O_RDONLY);
  try { await handle.sync(); } finally { await handle.close(); }
}
async function persist(filename, value) {
  const bytes = JSON.stringify(value) + '\n';
  if (Buffer.byteLength(bytes) > MAX_FILE_BYTES) throw new AdminSetupError();
  const temporary = filename + '.tmp-' + randomBytes(24).toString('hex');
  let handle;
  try {
    handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
    await handle.writeFile(bytes); await handle.sync(); await handle.close(); handle = null;
    await rename(temporary, filename); await syncDirectory(path.dirname(filename));
  } finally { await handle?.close().catch(() => {}); await unlink(temporary).catch(() => {}); }
}
async function withLock(directory, operation) {
  const filename = path.join(directory, '.admin-settings.lock');
  let owned;
  try { await mkdir(filename, {mode:0o700}); owned = await lstat(filename); }
  catch { throw new AdminRequestError(409, 'ADMIN_CONFIG_BUSY', 'Another settings operation is in progress. Retry shortly.'); }
  try { return await operation(); }
  finally {
    const current = await lstat(filename);
    if (!current.isDirectory() || current.dev !== owned.dev || current.ino !== owned.ino || current.uid !== owned.uid) throw new AdminSetupError();
    await rmdir(filename);
  }
}
function validPassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value) && Buffer.byteLength(value) <= 1024;
}
function validateAuth(value) {
  if (!exact(value, ['version','algorithm','salt','hash']) || value.version !== 1 || value.algorithm !== 'scrypt-v1' || !/^[a-f0-9]{32}$/.test(value.salt) || !/^[a-f0-9]{128}$/.test(value.hash)) throw new AdminSetupError();
  return value;
}
function validateStoredSettings(value) {
  if (!exact(value, ['version','revision','values','audit']) || value.version !== 1 || !count(value.revision) || !ownObject(value.values) || Object.keys(value.values).some(key => !VALUE_KEYS.has(key)) || !Array.isArray(value.audit) || value.audit.length > MAX_AUDIT) throw new AdminSetupError();
  for (const [key, entry] of Object.entries(value.values)) {
    if (KEY_VALIDATORS[key]) { if (!KEY_VALIDATORS[key](entry)) throw new AdminSetupError(); }
    else if (FLAGS.has(key)) { if (!['true','false'].includes(entry)) throw new AdminSetupError(); }
    else if (key === 'TRIP_LITEAPI_ENV') { if (!['sandbox','production'].includes(entry)) throw new AdminSetupError(); }
    else if (!validLimit(key, entry)) throw new AdminSetupError();
  }
  for (const row of value.audit) if (!exact(row,['at','action','providerId','revision','fields']) || !validIso(row.at) || row.action !== 'configuration-saved' || !IDS.has(row.providerId) || !count(row.revision) || row.revision > value.revision || !Array.isArray(row.fields) || row.fields.length > 4 || row.fields.some(field => !['credential','enabled','limits','environment'].includes(field))) throw new AdminSetupError();
  return value;
}
function validIso(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value; }
function validLimit(key, value) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,6}$/.test(value)) return false;
  const maximum = key.startsWith('TRIP_GOOGLE_') ? 999999 : 1000000;
  return Number(value) <= maximum;
}
function mergedEnvironment(base, values, holdUnsupportedKey = false) {
  const env = {...base, ...values};
  if (env.TRIP_TOMTOM_ROUTING_ENABLED === 'true' && values.TRIP_TOMTOM_ROUTING_ENABLED === 'true') env.TRIP_ROUTING_PROVIDER = 'tomtom';
  if (holdUnsupportedKey && configured(values.TRIP_OVERPASS_CH_KEY) && (env.TRIP_RESTAURANT_ENDPOINT!==OVERPASS_CH_ENDPOINT || ![undefined,'','overpass'].includes(env.TRIP_RESTAURANT_FORMAT))) {
    if(base.TRIP_OVERPASS_CH_KEY===undefined)delete env.TRIP_OVERPASS_CH_KEY;
    else env.TRIP_OVERPASS_CH_KEY=base.TRIP_OVERPASS_CH_KEY;
  }
  if (!localMealSource(env) && numericLimit(env.TRIP_RESTAURANTS_DAILY_LIMIT) > 38) env.TRIP_RESTAURANTS_DAILY_LIMIT = '38';
  return env;
}
function activationList(env) {
  if (!env.TRIP_ADMIN_ENABLE_ALLOWLIST) return new Set();
  if (typeof env.TRIP_ADMIN_ENABLE_ALLOWLIST !== 'string') throw new AdminSetupError();
  const rows = env.TRIP_ADMIN_ENABLE_ALLOWLIST.split(',').map(value => value.trim());
  if (rows.some(value => !IDS.has(value))) throw new AdminSetupError();
  return new Set(rows);
}
function flagEnabled(row, env) {
  if (row.readOnly) return true;
  if (row.id === 'geography' || row.id === 'charging') return env[row.flag] !== 'false';
  if (row.id === 'restaurants') return env.TRIP_RESTAURANTS_ENABLED === 'true' || env.TRIP_MOTORWAY_AREAS_ENABLED === 'true';
  return env[row.flag] === 'true';
}
function allowedActivation(row, base, list) {
  return !row.readOnly && (['geography','charging'].includes(row.id) || list.has(row.id) || flagEnabled(row, base));
}
function limitPrefix(row) { return row.id === 'google' ? 'TRIP_GOOGLE_VENUE' : row.budget ? `TRIP_${row.budget.toUpperCase()}` : null; }
function numericLimit(value) { return typeof value === 'string' && /^\d{1,7}$/.test(value) && Number(value) <= 1000000 ? Number(value) : null; }
function keyPresent(row, env) { return row.credential ? Boolean(KEY_VALIDATORS[row.credential](env[row.credential])) : true; }
function managedMeals(env) { return env.TRIP_RESTAURANT_ENDPOINT===OVERPASS_CH_ENDPOINT && [undefined,'','overpass'].includes(env.TRIP_RESTAURANT_FORMAT); }
function prerequisites(row, env, base, list, at) {
  const checks = [];
  const add = (label, met) => checks.push({label, met:Boolean(met)});
  if (row.readOnly) return checks;
  add('Operator enabled this provider for panel activation', allowedActivation(row, base, list));
  if (row.credential && (row.id!=='restaurants'||managedMeals(env))) add('A valid provider key is configured', keyPresent(row, env));
  if (row.budget) {
    const prefix = limitPrefix(row);
    add('Positive daily and monthly admission limits are configured', numericLimit(env[`${prefix}_DAILY_LIMIT`]) > 0 && numericLimit(env[`${prefix}_MONTHLY_LIMIT`]) > 0);
    add('A private persistent admission ledger is configured', configured(env[row.id === 'google' ? 'TRIP_GOOGLE_VENUE_ADMISSION_FILE' : 'TRIP_PROVIDER_BUDGET_FILE']));
  }
  if (row.id === 'tolls') add('TollGuru access is within the approved time window', tollAccessCurrent(env,at));
  if (row.id === 'hotels') {
    const mode = env.TRIP_LITEAPI_ENV;
    add('The key matches the selected sandbox or production environment', ['sandbox','production'].includes(mode) && keyPresent(row,env) && (mode === 'production' ? env.TRIP_LITEAPI_KEY.startsWith('prod_') : /^(?:sand_|sandbox_)/.test(env.TRIP_LITEAPI_KEY)));
    if (mode === 'production') add('Read-only hotel usage is approved by the operator', env.TRIP_LITEAPI_READ_ONLY_APPROVED === 'true');
  }
  if (row.id === 'restaurants') {
    add('The operator configured a permitted discovery source', configured(env.TRIP_RESTAURANT_ENDPOINT) || localMealSource(env));
    if(configured(env.TRIP_OVERPASS_CH_KEY)&&!managedMeals(env))add('The saved Overpass.ch key is held until the operator selects its fixed endpoint',false);
    add('The production restaurant source is approved', env.NODE_ENV !== 'production' || env.TRIP_RESTAURANT_SOURCE_APPROVED === 'true');
  }
  if (row.id === 'google') {
    add('Google venue usage is approved', env.TRIP_GOOGLE_VENUES_APPROVED === 'true');
    add('Reviewed exact venue mappings are configured', configured(env.TRIP_GOOGLE_VENUE_MAPPINGS_FILE));
    add('A positive per-caller admission limit is configured', typeof env.TRIP_GOOGLE_VENUE_PRINCIPAL_DAILY_LIMIT === 'string' && /^[1-9]\d{0,5}$/.test(env.TRIP_GOOGLE_VENUE_PRINCIPAL_DAILY_LIMIT));
  }
  if (row.id === 'ev') {
    for (const [label, key] of [['Commercial usage is approved','TRIP_CHARGEPRICE_COMMERCIAL_APPROVED'],['Exact station mappings are approved','TRIP_CHARGEPRICE_MAPPING_APPROVED'],['Vehicle access is approved','TRIP_CHARGEPRICE_VEHICLES_APPROVED'],['Quote retention is approved','TRIP_CHARGEPRICE_CACHE_APPROVED']]) add(label, env[key] === 'true');
    add('Station and vehicle mappings are configured', configured(env.TRIP_CHARGEPRICE_STATION_MAP_FILE) && configured(env.TRIP_CHARGEPRICE_VEHICLE_CATALOG_FILE));
  }
  if (['geography','routing'].includes(row.id)) add('IGN address usage is approved for production', env.NODE_ENV !== 'production' || env.TRIP_IGN_USAGE_APPROVED === 'true');
  return checks;
}
function recordValues(row, input, settings, base, list, at) {
  if (!allowedKeys(input, ['revision','providerId','enabled','values','limits']) || !count(input.revision) || input.providerId !== row.id || row.readOnly) invalidConfig();
  const values = {...settings.values}, fields = [];
  if (input.values !== undefined) {
    const keys = row.credential ? [row.credential] : [];
    if (row.id === 'hotels') keys.push('TRIP_LITEAPI_ENV');
    if (!allowedKeys(input.values, keys)) invalidConfig();
    for (const [key, value] of Object.entries(input.values)) {
      if (key === 'TRIP_LITEAPI_ENV') {
        if (!['sandbox','production'].includes(value)) invalidConfig();
        values[key] = value; fields.push('environment');
      } else {
        // Blank replacement fields retain the existing credential; deletion is not implicit.
        if (value === '') continue;
        if (!KEY_VALIDATORS[key](value)) invalidConfig();
        values[key] = value; fields.push('credential');
      }
    }
  }
  if (input.limits !== undefined) {
    if (!row.budget || !exact(input.limits, ['daily','monthly'])) invalidConfig();
    const prefix = limitPrefix(row);
    for (const [name, value] of Object.entries(input.limits)) {
      const key = `${prefix}_${name.toUpperCase()}_LIMIT`;
      if (!Number.isSafeInteger(value) || !validLimit(key, String(value)) || key === 'TRIP_RESTAURANTS_DAILY_LIMIT' && !localMealSource(base) && value > 38) invalidConfig();
      values[key] = String(value);
    }
    fields.push('limits');
  }
  if (input.enabled !== undefined) {
    if (typeof input.enabled !== 'boolean' || input.enabled && !allowedActivation(row, base, list)) invalidConfig();
    values[row.flag] = String(input.enabled);
    if (row.id === 'restaurants') values.TRIP_MOTORWAY_AREAS_ENABLED = String(input.enabled && !localMealSource(base));
    fields.push('enabled');
  }
  if (!fields.length) invalidConfig();
  const env = mergedEnvironment(base, values);
  if (row.id === 'hotels' && (fields.includes('credential') || fields.includes('environment') || input.enabled===true) && configured(env.TRIP_LITEAPI_KEY) && (!keyPresent(row,env) || !['sandbox','production'].includes(env.TRIP_LITEAPI_ENV) || (env.TRIP_LITEAPI_ENV === 'production') !== env.TRIP_LITEAPI_KEY.startsWith('prod_'))) invalidConfig();
  if (input.enabled === true && prerequisites(row,mergedEnvironment(base,values,true),base,list,at).some(check => !check.met)) invalidConfig();
  return {values, fields:[...new Set(fields)]};
}

/** Deliberate out-of-band bootstrap. Existing credentials/settings are never replaced.
 * @param {{stateDir?:string,password?:string,publicDir?:string}} options
 */
export async function initializeAdmin({stateDir, password, publicDir = PUBLIC} = {}) {
  if (!validPassword(password)) throw new AdminSetupError();
  try {
    const directory = await privateDirectory(stateDir, publicDir, true);
    return await withLock(directory, async () => {
      const authFile = path.join(directory,'auth.json'), settingsFile = path.join(directory,'settings.json');
      for (const filename of [authFile,settingsFile]) {
        try { await lstat(filename); throw new AdminSetupError(); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      const salt = randomBytes(16).toString('hex');
      const hash = Buffer.from(await derive(password, salt)).toString('hex');
      await createPrivate(authFile, {version:1,algorithm:'scrypt-v1',salt,hash});
      await createPrivate(settingsFile, {version:1,revision:0,values:{},audit:[]});
      await syncDirectory(directory);
      return {created:true};
    });
  } catch { throw new AdminSetupError(); }
}

/** Owner-only control plane. All credential values stay internal and are write-only over HTTP. */
export async function createAdminControl({env = process.env, now = Date.now, publicDir = PUBLIC} = {}) {
  if (env.TRIP_ADMIN_STATE_DIR === undefined || env.TRIP_ADMIN_STATE_DIR === '') return null;
  const base = {...env}, production = base.NODE_ENV === 'production';
  let directory, settings, expectedOrigin = null;
  try {
    directory = await privateDirectory(base.TRIP_ADMIN_STATE_DIR, publicDir);
    const protectedFiles = [path.join(directory,'auth.json'),path.join(directory,'settings.json')];
    if (['TRIP_PROVIDER_BUDGET_FILE','TRIP_GOOGLE_VENUE_ADMISSION_FILE','TRIP_GOOGLE_VENUE_MAPPINGS_FILE','TRIP_CHARGEPRICE_STATION_MAP_FILE','TRIP_CHARGEPRICE_VEHICLE_CATALOG_FILE'].some(key => configured(base[key]) && protectedFiles.includes(path.resolve(base[key])))) throw new AdminSetupError();
    validateAuth(await readPrivate(protectedFiles[0]));
    settings = validateStoredSettings(await readPrivate(protectedFiles[1]));
    if (configured(base.TRIP_ADMIN_ORIGIN)) {
      const origin = new URL(base.TRIP_ADMIN_ORIGIN);
      if (!['http:','https:'].includes(origin.protocol) || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash || production && origin.protocol !== 'https:') throw new AdminSetupError();
      expectedOrigin = origin.origin;
    } else if (production) throw new AdminSetupError();
  } catch { throw new AdminSetupError(); }
  const allowlist = activationList(base), filename = path.join(directory,'settings.json');
  let appliedRevision = 0, appliedValues = {}, appliedEnvironment = {...base}, lastAppliedAt = null, applying = false, statusPending = false, loginPending = false;
  const environmentSnapshots = new Map();
  const sessions = new Map(), attempts = new Map();
  let globalAttempts = {at:safeClock(now), count:0}, queue = Promise.resolve();

  function getEnvironment() {
    const env = mergedEnvironment(base,settings.values,true);
    for (const row of CATALOG) if (!row.readOnly && flagEnabled(row,env) && !allowedActivation(row,base,allowlist)) {
      env[row.flag]='false';
      if(row.id==='restaurants')env.TRIP_MOTORWAY_AREAS_ENABLED='false';
    }
    environmentSnapshots.set(settings.revision,{values:{...settings.values},env:{...env}});
    return {env, revision:settings.revision};
  }
  function markApplied(revision) {
    if (!count(revision) || !environmentSnapshots.has(revision)) throw new AdminSetupError();
    const captured=environmentSnapshots.get(revision);
    appliedRevision = revision; appliedValues = {...captured.values}; appliedEnvironment={...captured.env}; lastAppliedAt = new Date(safeClock(now)).toISOString(); applying = false;
    for (const key of environmentSnapshots.keys()) if (key !== revision && key !== settings.revision) environmentSnapshots.delete(key);
  }
  function serialize(operation) {
    const result = queue.then(operation);
    queue = result.catch(() => {}); return result;
  }
  function originAllowed(req, mutating) {
    if (req.headers['sec-fetch-site'] !== undefined && !['same-origin','none'].includes(req.headers['sec-fetch-site']) || typeof req.headers.host !== 'string') return false;
    let expected = expectedOrigin;
    if (!expected) {
      const remote = req.socket.remoteAddress;
      if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote)) return false;
      try {
        const candidate = new URL(`http://${req.headers.host}`);
        if (!['127.0.0.1','localhost','[::1]'].includes(candidate.hostname) || candidate.username || candidate.password || candidate.pathname !== '/') return false;
        expected = candidate.origin;
      } catch { return false; }
    }
    const parsed = new URL(expected);
    if (req.headers.host !== parsed.host) return false;
    const origin = req.headers.origin;
    return typeof origin === 'string' ? origin === expected : !mutating;
  }
  function sessionFor(req) {
    const at = safeClock(now);
    for (const [key, value] of sessions) if (at < value.createdAt || at >= value.expiresAt) sessions.delete(key);
    const entries = typeof req.headers.cookie === 'string' ? req.headers.cookie.split(';').map(part => part.trim()).filter(part => part.startsWith(COOKIE+'=')) : [];
    if (entries.length !== 1) return null;
    const token = entries[0].slice(COOKIE.length + 1);
    return /^[a-f0-9]{64}$/.test(token) ? sessions.get(createHash('sha256').update(token).digest('hex')) ?? null : null;
  }
  function cookie(value, age) { return `${COOKIE}=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${production ? '; Secure' : ''}`; }
  function csrfValid(req, session) {
    const supplied = req.headers['x-miloroute-admin-csrf'];
    return typeof supplied === 'string' && /^[a-f0-9]{64}$/.test(supplied) && timingSafeEqual(Buffer.from(supplied),Buffer.from(session.csrfToken));
  }
  function loginAllowed(req) {
    const at = safeClock(now);
    if (at < globalAttempts.at || at - globalAttempts.at >= LOGIN_WINDOW_MS) globalAttempts = {at,count:0};
    for (const [key,value] of attempts) if (at < value.at || at - value.at >= LOGIN_WINDOW_MS) attempts.delete(key);
    let client = req.socket.remoteAddress ?? 'unknown';
    const forwarded = req.headers['x-miloroute-client-ip'];
    if (base.TRIP_TRUST_PROXY === 'true' && ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(client) && typeof forwarded === 'string' && isIP(forwarded)) client = forwarded;
    const row = attempts.get(client);
    if (globalAttempts.count >= 30 || row?.count >= 5 || !row && attempts.size >= 256) return false;
    globalAttempts.count++; attempts.set(client,{at:row?.at??at,count:(row?.count??0)+1}); return true;
  }
  function currentStatus(snapshot, applySupported) {
    const saved = mergedEnvironment(base,settings.values), active = appliedEnvironment, budget = snapshot?.budget;
    const at = safeClock(now);
    const providers = CATALOG.map(row => {
      const prefix = limitPrefix(row), usage = row.id === 'google' ? snapshot?.googleAdmissions : budget?.providers?.[row.budget];
      const checks = prerequisites(row,saved,base,allowlist,at);
      if (row.budget) checks.push({label:'The admission ledger is readable',met:count(usage?.dailyUsed)&&count(usage?.monthlyUsed)});
      const activeChecks = prerequisites(row,active,base,allowlist,at);
      if (row.budget) {
        activeChecks.push({label:'The admission ledger is readable',met:count(usage?.dailyUsed)&&count(usage?.monthlyUsed)});
        activeChecks.push({label:'Daily and monthly admission allowance remains',met:count(usage?.dailyUsed)&&count(usage?.monthlyUsed)&&numericLimit(active[`${prefix}_DAILY_LIMIT`])>usage.dailyUsed&&numericLimit(active[`${prefix}_MONTHLY_LIMIT`])>usage.monthlyUsed});
      }
      const capabilities=snapshot?.capabilities;
      const runtimeReady=row.id==='routing'?capabilities?.routing?.routing==='configured'&&capabilities?.routing?.routingProvider==='tomtom':row.id==='hotels'?capabilities?.hotels?.configured===true:row.id==='tolls'?capabilities?.tolls?.configured===true:row.id==='ev'?capabilities?.evTariffs?.configured===true:row.id==='restaurants'?capabilities?.restaurants?.enabled===true||capabilities?.motorwayAreas?.enabled===true:row.id==='google'?capabilities?.googleVenues?.configured===true:row.id==='geography'?capabilities?.routing?.geocoding==='enabled':true;
      activeChecks.push({label:'The active runtime provider is configured',met:runtimeReady});
      const operational=flagEnabled(row,active)&&activeChecks.every(check=>check.met);
      const relevant = [row.flag,row.credential,...(prefix?[`${prefix}_DAILY_LIMIT`,`${prefix}_MONTHLY_LIMIT`]:[]),...(row.id==='hotels'?['TRIP_LITEAPI_ENV']:[]),...(row.id==='restaurants'?['TRIP_MOTORWAY_AREAS_ENABLED']:[])].filter(Boolean);
      return {id:row.id,name:row.id==='restaurants'&&!managedMeals(active)?'Meals and motorway areas':row.name,description:row.description,portalUrl:row.portalUrl,readOnly:row.readOnly===true,toggleAllowed:!row.readOnly&&(allowedActivation(row,base,allowlist)||flagEnabled(row,active)||flagEnabled(row,saved)),enabled:flagEnabled(row,active),operational,activePrerequisites:activeChecks,activeBlockers:activeChecks.filter(check=>!check.met).map(check=>check.label),requestedEnabled:flagEnabled(row,saved),pending:relevant.some(key=>appliedValues[key]!==settings.values[key]),credentials:row.credential?[{name:row.credential,label:row.id==='restaurants'&&!managedMeals(saved)?'Overpass.ch API key (optional; held until operator selects this service)':row.label,required:row.id!=='restaurants'||managedMeals(saved),present:keyPresent(row,active),savedPresent:keyPresent(row,saved)}]:[],prerequisites:checks,blockers:checks.filter(check=>!check.met).map(check=>check.label),dailyUsed:count(usage?.dailyUsed)?usage.dailyUsed:null,monthlyUsed:count(usage?.monthlyUsed)?usage.monthlyUsed:null,dailyLimit:prefix?numericLimit(saved[`${prefix}_DAILY_LIMIT`]):null,monthlyLimit:prefix?numericLimit(saved[`${prefix}_MONTHLY_LIMIT`]):null,activeDailyLimit:prefix?numericLimit(active[`${prefix}_DAILY_LIMIT`]):null,activeMonthlyLimit:prefix?numericLimit(active[`${prefix}_MONTHLY_LIMIT`]):null,...(row.id==='hotels'?{environment:['sandbox','production'].includes(active.TRIP_LITEAPI_ENV)?active.TRIP_LITEAPI_ENV:null,requestedEnvironment:['sandbox','production'].includes(saved.TRIP_LITEAPI_ENV)?saved.TRIP_LITEAPI_ENV:null}:{}),...(row.id==='restaurants'?{localSnapshot:localMealSource(active),sourceMode:managedMeals(active)?'managed-overpass-ch':(configured(active.TRIP_RESTAURANT_ENDPOINT)||localMealSource(active))?'operator-managed':'not-configured'}:{})};
    });
    const usageRows = ['hotels','tolls','ev','routing','restaurants'].map(id=>budget?.providers?.[id]).concat(snapshot?.googleAdmissions);
    const total = field => {const value=usageRows.every(row=>count(row?.[field]))?usageRows.reduce((sum,row)=>sum+row[field],0):null;return count(value)?value:null;};
    const rawReadiness = snapshot?.readiness;
    const readiness = {status:['ready','not-ready','busy'].includes(rawReadiness?.status)?rawReadiness.status:'unknown',productionReady:false,fullProductReady:false,upstreamHealth:'not-probed',gates:Object.fromEntries(['configuredRouting','routingBudget','addressUsage','visualRights','privacyReview'].map(key=>[key,typeof rawReadiness?.gates?.[key]==='boolean'?rawReadiness.gates[key]:null]))};
    const road=snapshot?.capabilities?.routing;
    const routeConfiguration={
      provider:['osrm','tomtom','ign'].includes(road?.routingProvider)?road.routingProvider:null,
      mode:['configured','disabled','reference'].includes(road?.routing)?road.routing:'unknown',
      budgetAvailable:readiness.gates.routingBudget
    };
    return {routeConfiguration,savedRevision:settings.revision,appliedRevision,restartRequired:settings.revision!==appliedRevision,applySupported,applying,lastAppliedAt,providers,kpis:{uptimeSeconds:optionalNumber(snapshot?.metrics?.uptimeSeconds),apiRequests:optionalNumber(snapshot?.metrics?.apiRequests),serverErrors:optionalNumber(snapshot?.metrics?.serverErrors),meanResponseMs:optionalNumber(snapshot?.metrics?.meanResponseMs),enabledProviders:providers.filter(row=>row.enabled).length,providerCount:providers.length,dailyAdmissions:total('dailyUsed'),monthlyAdmissions:total('monthlyUsed')},readiness,audit:structuredClone(settings.audit)};
  }

  async function handle(req, res, context) {
    const raw = typeof req.url === 'string' ? req.url : '';
    if (raw.split('?')[0]!=='/api/admin'&&!raw.split('?')[0].startsWith('/api/admin/')) return false;
    res.setHeader('Cache-Control','no-store'); res.setHeader('Pragma','no-cache'); res.setHeader('Vary','Cookie');
    const send = (status,value) => context.json(status,value);
    const fail = (status,code,message) => context.fail(status,code,message);
    try {
      if (raw.length > 2048) return fail(414,'ADMIN_REQUEST_INVALID','This admin request is invalid.'), true;
      const url = new URL(raw,'http://127.0.0.1');
      if (url.search || !originAllowed(req,req.method!=='GET')) return fail(403,'ADMIN_ORIGIN','Use the configured admin origin.'), true;
      const route = url.pathname;
      if (!['/api/admin/session','/api/admin/login','/api/admin/logout','/api/admin/status','/api/admin/config','/api/admin/apply'].includes(route)) return fail(404,'ADMIN_NOT_FOUND','This admin endpoint is not available.'), true;
      const method = ['/api/admin/session','/api/admin/status'].includes(route)?'GET':'POST';
      if (req.method !== method) return fail(405,'ADMIN_METHOD','Use the supported method for this admin request.'), true;
      if (method==='POST' && !/^application\/json(?:;|$)/i.test(req.headers['content-type']??'')) return fail(415,'ADMIN_JSON_REQUIRED','Send this request as JSON.'), true;
      const session = sessionFor(req);
      if (route === '/api/admin/session') return send(200,session?{authenticated:true,csrfToken:session.csrfToken}:{authenticated:false}), true;
      if (route === '/api/admin/login') {
        if (!loginAllowed(req) || loginPending) { res.setHeader('Retry-After',loginPending?'1':'900'); return fail(429,'ADMIN_LOGIN_LIMIT','Too many sign-in attempts. Retry later.'), true; }
        loginPending = true;
        try {
          const input = await context.readBody(4096);
          if (!exact(input,['password']) || !validPassword(input.password)) return fail(401,'ADMIN_AUTH_FAILED','The admin password was not accepted.'), true;
          await privateDirectory(directory,publicDir);
          const fresh = validateAuth(await readPrivate(path.join(directory,'auth.json')));
          const actual = Buffer.from(await derive(input.password,fresh.salt));
          if (!timingSafeEqual(actual,Buffer.from(fresh.hash,'hex'))) return fail(401,'ADMIN_AUTH_FAILED','The admin password was not accepted.'), true;
          const at = safeClock(now);
          if (sessions.size >= 32) return fail(429,'ADMIN_SESSION_LIMIT','Too many admin sessions. Sign out elsewhere or retry later.'), true;
          const token=randomBytes(32).toString('hex'),key=createHash('sha256').update(token).digest('hex'),csrfToken=randomBytes(32).toString('hex');
          sessions.set(key,{key,createdAt:at,expiresAt:at+SESSION_MS,csrfToken}); res.setHeader('Set-Cookie',cookie(token,SESSION_MS/1000));
          return send(200,{authenticated:true,csrfToken}), true;
        } finally { loginPending = false; }
      }
      if (!session) return fail(401,'ADMIN_AUTH_REQUIRED','Sign in to use the admin panel.'), true;
      if (method==='POST' && !csrfValid(req,session)) return fail(403,'ADMIN_CSRF','Refresh the admin session before saving.'), true;
      if (route === '/api/admin/logout') {
        const input=await context.readBody(128);if(!exact(input,[]))invalidConfig();
        sessions.delete(session.key);res.setHeader('Set-Cookie',cookie('',0));return send(200,{authenticated:false}),true;
      }
      if (route === '/api/admin/status') {
        if(statusPending){res.setHeader('Retry-After','1');return fail(503,'ADMIN_STATUS_BUSY','Status is already being checked. Retry shortly.'),true;}
        statusPending=true;
        try { await privateDirectory(directory,publicDir);settings=validateStoredSettings(await readPrivate(filename));const snapshot = await context.snapshot();return send(200,currentStatus(snapshot,typeof context.onApply==='function')),true; }
        finally { statusPending=false; }
      }
      if (route === '/api/admin/config') {
        const input = await context.readBody(16384);
        await serialize(async()=>{
          if(applying)throw new AdminRequestError(409,'ADMIN_APPLY_BUSY','Settings are being applied. Retry shortly.');
          await privateDirectory(directory,publicDir);
          await withLock(directory,async()=>{
            const current=validateStoredSettings(await readPrivate(filename));
            if(!count(input?.revision)||input.revision!==current.revision)throw new AdminRequestError(409,'ADMIN_CONFIG_CONFLICT','Settings changed. Reload before saving.');
            const row=CATALOG.find(row=>row.id===input?.providerId);if(!row)invalidConfig();
            const next=recordValues(row,input,current,base,allowlist,safeClock(now));
            if(current.revision===Number.MAX_SAFE_INTEGER)throw new AdminSetupError();
            const revision=current.revision+1,entry={at:new Date(safeClock(now)).toISOString(),action:'configuration-saved',providerId:row.id,revision,fields:next.fields};
            const updated={version:1,revision,values:next.values,audit:[...current.audit,entry].slice(-MAX_AUDIT)};
            await persist(filename,updated);settings=updated;
          });
        });
        return send(200,{savedRevision:settings.revision,restartRequired:settings.revision!==appliedRevision}),true;
      }
      if (route === '/api/admin/apply') {
        const input=await context.readBody(128);
        if(!exact(input,['revision'])||!count(input.revision))invalidConfig();
        if(typeof context.onApply!=='function')return fail(409,'ADMIN_RESTART_REQUIRED','Restart the app through its operator service to apply saved settings.'),true;
        let candidate;
        await serialize(async()=>{
          if(applying)throw new AdminRequestError(409,'ADMIN_APPLY_BUSY','Settings are already being applied.');
          const current=validateStoredSettings(await readPrivate(filename));
          if(input.revision!==current.revision)throw new AdminRequestError(409,'ADMIN_CONFIG_CONFLICT','Settings changed. Reload before applying.');
          settings=current;applying=true;candidate=getEnvironment();
        });
        send(202,{savedRevision:settings.revision,applying:true});
        setImmediate(()=>{void Promise.resolve().then(()=>context.onApply(candidate)).then(()=>{applying=false;},()=>{applying=false;});});
        return true;
      }
    } catch (error) {
      if(error instanceof AdminRequestError)fail(error.status,error.code,error.message);
      else if(error?.code==='BODY_TOO_LARGE')fail(413,'ADMIN_BODY_TOO_LARGE','This admin request is too large.');
      else if(error?.code==='INVALID_JSON')fail(400,'ADMIN_JSON_INVALID','Send a valid JSON request.');
      else fail(503,'ADMIN_UNAVAILABLE','The admin operation is unavailable. Retry shortly or ask the operator.');
      return true;
    }
  }
  return {handle,getEnvironment,markApplied};
}
