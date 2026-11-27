import {localMealSource} from './restaurant-geopackage.mjs';
import { constants } from 'node:fs';
import { access, lstat, mkdir, open, rename, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { createHmac, randomBytes } from 'node:crypto';

const PROVIDERS = Object.freeze(['hotels', 'tolls', 'ev', 'routing', 'restaurants']);
// Restaurant discovery reserves a full 128 KiB response against its 5 MB daily allowance.
const RESTAURANT_DAILY_MAXIMUM = Math.floor(5000000 / 131072);
const MAX_LEDGER_BYTES = 16384;
const LOCK_WAIT_MS = 1500;
const MAX_LIMIT = 1000000;
const MAX_STORED_PRINCIPALS = 256; // Read previously valid version2 ledgers without erasing spent counters.
const PRINCIPAL_LIMITS = Object.freeze({restaurants:24,hotels:8,tolls:32,ev:16,routing:24});
const MAX_ROW={day:'9999-12-31',month:'9999-12',dailyUsed:Number.MAX_SAFE_INTEGER,monthlyUsed:Number.MAX_SAFE_INTEGER};
const MAX_FIXED_BYTES=Buffer.byteLength(JSON.stringify({version:2,providers:Object.fromEntries(PROVIDERS.map(provider=>[provider,MAX_ROW])),fairness:{salt:'f'.repeat(64),day:'9999-12-31',principals:{}}}),'utf8');
const MAX_PRINCIPAL_BYTES=Buffer.byteLength(JSON.stringify({['f'.repeat(64)]:PRINCIPAL_LIMITS}),'utf8')-1;
// Reserve room for every caller's complete five-provider row and the largest accepted global counters.
const MAX_PRINCIPALS=Math.floor((MAX_LEDGER_BYTES-MAX_FIXED_BYTES+1)/MAX_PRINCIPAL_BYTES);
const pause = (milliseconds,signal) => new Promise((resolve,reject) => {
  if(signal?.aborted){reject(new Error('admission-cancelled'));return;}
  const abort=()=>{clearTimeout(timer);reject(new Error('admission-cancelled'));},timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve(undefined);},milliseconds);signal?.addEventListener('abort',abort,{once:true});
});
function checkAdmission(options){if(options.signal?.aborted||options.check&&options.check()===false)throw new Error('admission-cancelled');}
function validPrincipal(value){return typeof value==='string'&&value.length>0&&value.trim()===value&&Buffer.byteLength(value,'utf8')<=512;}
function fairnessState(day){return {salt:randomBytes(32).toString('hex'),day,principals:{}};}
const counter = value => Number.isSafeInteger(value) && value >= 0;

function parseLimit(value) {
  if (value === undefined || value === '') return 0;
  if (typeof value !== 'string' || !/^\d{1,7}$/.test(value)) return null;
  const limit = Number(value);
  return limit <= MAX_LIMIT ? limit : null;
}

function utcPeriod(now) {
  const value = now();
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('invalid-clock');
  const day = new Date(value).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('invalid-clock');
  return { day, month: day.slice(0, 7) };
}

function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function validateLedger(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![1,2].includes(value.version) || Object.keys(value).some(key => !(value.version===2?['version','providers','fairness']:['version','providers']).includes(key)) || !value.providers || typeof value.providers !== 'object' || Array.isArray(value.providers) || Object.keys(value.providers).some(key => !PROVIDERS.includes(key))) throw new Error('state-invalid');
  for (const row of Object.values(value.providers)) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== 4 || Object.keys(row).some(key => !['day', 'month', 'dailyUsed', 'monthlyUsed'].includes(key)) || !validDay(row.day) || row.month !== row.day.slice(0, 7) || !counter(row.dailyUsed) || !counter(row.monthlyUsed) || row.dailyUsed > row.monthlyUsed) throw new Error('state-invalid');
  }
  if(value.version===2){
    const fairness=value.fairness;
    if(!fairness||typeof fairness!=='object'||Array.isArray(fairness)||Object.keys(fairness).length!==3||Object.keys(fairness).some(key=>!['salt','day','principals'].includes(key))||typeof fairness.salt!=='string'||!/^[a-f0-9]{64}$/.test(fairness.salt)||!validDay(fairness.day)||!fairness.principals||typeof fairness.principals!=='object'||Array.isArray(fairness.principals)||Object.keys(fairness.principals).length>MAX_STORED_PRINCIPALS)throw new Error('state-invalid');
    for(const [principal,row] of Object.entries(fairness.principals)){
      if(!/^[a-f0-9]{64}$/.test(principal)||!row||typeof row!=='object'||Array.isArray(row)||!Object.keys(row).length||Object.keys(row).some(provider=>!PROVIDERS.includes(provider)||!counter(row[provider])||row[provider]>PRINCIPAL_LIMITS[provider]))throw new Error('state-invalid');
    }
    if(Object.values(value.providers).some(row=>row.day>fairness.day))throw new Error('state-invalid');
    for(const provider of PROVIDERS){const spent=Object.values(fairness.principals).reduce((sum,row)=>sum+(row[provider]??0),0),global=value.providers[provider];if(spent>(global?.day===fairness.day?global.dailyUsed:0))throw new Error('state-invalid');}
  }
  return value;
}

function usageFor(row, period) {
  if (!row) return { ...period, dailyUsed: 0, monthlyUsed: 0 };
  // A clock rollback must not restore spent budget or erase a later UTC day.
  if (row.day > period.day || row.month > period.month) throw new Error('clock-rollback');
  return { ...period, dailyUsed: row.day === period.day ? row.dailyUsed : 0, monthlyUsed: row.month === period.month ? row.monthlyUsed : 0 };
}

function fairnessCapacity(ledger,period){
  const principals=ledger.fairness.day===period.day?ledger.fairness.principals:{},count=Object.keys(principals).length;
  let index=0,key=index.toString(16).padStart(64,'0');while(Object.hasOwn(principals,key)){index++;key=index.toString(16).padStart(64,'0');}
  const byteCapacityAvailable=PROVIDERS.every(provider=>{const usage=usageFor(ledger.providers[provider],period),candidate={...ledger,providers:{...ledger.providers,[provider]:{...usage,dailyUsed:usage.dailyUsed+1,monthlyUsed:usage.monthlyUsed+1}},fairness:{...ledger.fairness,day:period.day,principals:{...principals,[key]:{[provider]:1}}}};return Buffer.byteLength(JSON.stringify(candidate),'utf8')<=MAX_LEDGER_BYTES;});
  return {principalLimit:MAX_PRINCIPALS,principalCount:count,callerCapacityAvailable:count<MAX_PRINCIPALS,byteCapacityAvailable,serializedLedgerBytes:Buffer.byteLength(JSON.stringify(ledger),'utf8'),ledgerByteLimit:MAX_LEDGER_BYTES};
}

function privateFile(stat) {
  return typeof process.getuid === 'function' && stat.uid === process.getuid() && stat.isFile() && stat.nlink === 1 && (stat.mode & 0o077) === 0 && (stat.mode & 0o600) === 0o600;
}

async function readLedger(filename) {
  const handle = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = await handle.stat();
    if (!privateFile(stat) || stat.size > MAX_LEDGER_BYTES) throw new Error('state-unavailable');
    const buffer = Buffer.alloc(MAX_LEDGER_BYTES + 1); let bytes = 0;
    while (bytes < buffer.length) {
      const result = await handle.read(buffer, bytes, buffer.length - bytes, bytes);
      if (!result.bytesRead) break;
      bytes += result.bytesRead;
    }
    if (bytes > MAX_LEDGER_BYTES) throw new Error('state-invalid');
    let value;
    try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytes))); } catch { throw new Error('state-invalid'); }
    return validateLedger(value);
  } finally { await handle.close(); }
}

async function validateDirectory(directory) {
  const stat = await lstat(directory);
  if (typeof process.getuid !== 'function' || !stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o022) !== 0 || (stat.mode & 0o700) !== 0o700) throw new Error('state-unavailable');
  await access(directory, constants.W_OK | constants.X_OK);
}

/** Lock directories are never reclaimed. A crashed holder requires operator recovery after stopping every app instance. */
async function withLock(filename, operation, options={}) {
  checkAdmission(options);
  const directory = path.dirname(filename);
  await validateDirectory(directory);
  const lock = `${filename}.lock`; const owner = path.join(lock, 'owner');
  const token = randomBytes(24).toString('hex'); const started = performance.now();
  let identity;
  while (true) {
    checkAdmission(options);
    try { await mkdir(lock, { mode: 0o700 }); identity = await lstat(lock); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw new Error('state-unavailable');
      if (performance.now() - started >= LOCK_WAIT_MS) throw new Error('lock-busy');
      await pause(10 + Math.floor(Math.random() * 10),options.signal);
    }
  }
  try {
    const ownerHandle = await open(owner, 'wx', 0o600);
    try { await ownerHandle.writeFile(token); } finally { await ownerHandle.close(); }
    checkAdmission(options);
    return await operation();
  } finally {
    // Remove only the directory this call created, never a replacement or somebody else's lock.
    try {
      const current = await lstat(lock);
      if (current.dev === identity.dev && current.ino === identity.ino) {
        let owned = false;
        try {
          const handle = await open(owner, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
          try { owned = (await handle.readFile('utf8')) === token; } finally { await handle.close(); }
        } catch (error) { owned = error.code === 'ENOENT'; }
        if (owned) { try { await unlink(owner); } catch (error) { if (error.code !== 'ENOENT') throw error; } await rmdir(lock); }
      }
    } catch { options.onReleaseFailure?.(); /* A failed release leaves a fail-closed lock for operator recovery. */ }
  }
}

async function persistLedger(filename, ledger) {
  const temporary = `${filename}.tmp-${randomBytes(24).toString('hex')}`;
  let handle;
  try {
    handle = await open(temporary, 'wx', 0o600);
    const serialized=JSON.stringify(ledger);if(Buffer.byteLength(serialized,'utf8')>MAX_LEDGER_BYTES)throw new Error('state-capacity');
    await handle.writeFile(serialized);
    await handle.sync(); await handle.close(); handle = undefined;
    await rename(temporary, filename);
    const directory = await open(path.dirname(filename), constants.O_RDONLY);
    try { await directory.sync(); } finally { await directory.close(); }
  } finally {
    if (handle) await handle.close().catch(() => {});
    await unlink(temporary).catch(() => {});
  }
}

/** Explicit setup only. Never overwrites an existing ledger or initializes from an API request. */
export async function initializeProviderBudget(filename,{fairness=false,now=()=>Date.now()}={}) {
  if (typeof filename !== 'string' || !path.isAbsolute(filename) || filename.includes('\0')) return false;
  let handle;
  try {
    await validateDirectory(path.dirname(filename));
    const ledger=fairness?{version:2,providers:{},fairness:fairnessState(utcPeriod(now).day)}:{version:1,providers:{}};
    handle = await open(filename, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
    await handle.writeFile(JSON.stringify(ledger));
    await handle.sync(); await handle.close(); handle = undefined;
    const directory = await open(path.dirname(filename), constants.O_RDONLY);
    try { await directory.sync(); } finally { await directory.close(); }
    return true;
  } catch { return false; }
  finally { if (handle) await handle.close().catch(() => {}); }
}

/** Explicit migration only, after stopping every instance; never resets global or version2 counters. */
export async function migrateProviderBudget(filename,{now=()=>Date.now()}={}){
  if(typeof filename!=='string'||!path.isAbsolute(filename)||filename.includes('\0'))return false;
  try{return await withLock(filename,async()=>{const ledger=await readLedger(filename);if(ledger.version!==1)return false;const period=utcPeriod(now);if(Object.values(ledger.providers).some(row=>row.day>period.day))return false;await persistLedger(filename,{...ledger,version:2,fairness:fairnessState(period.day)});return true;});}catch{return false;}
}

/**
 * Paid calls are disabled unless both positive caps and an existing private ledger are configured.
 * Production requires explicit version2 fairness setup/migration while every app instance is stopped.
 * The legacy direct initializer defaults to version1 for nonproduction compatibility only.
 * reserve() persists before outbound attempted calls: provider failures still consume one reservation.
 * A single host/private filesystem is supported; do not use this as a distributed/NFS budget ledger.
 */
export function createProviderBudget({ env = process.env, now = () => Date.now() } = {}) {
  const configuredPath = env.TRIP_PROVIDER_BUDGET_FILE;
  const filename = typeof configuredPath === 'string' && path.isAbsolute(configuredPath) && !configuredPath.includes('\0') ? path.normalize(configuredPath) : null;
  const limits = Object.fromEntries(PROVIDERS.map(provider => {
    const prefix = `TRIP_${provider.toUpperCase()}`;
    const dailyLimit = parseLimit(env[`${prefix}_DAILY_LIMIT`]);
    return [provider, { dailyLimit: provider === 'restaurants' && !localMealSource(env) && dailyLimit !== null ? Math.min(dailyLimit, RESTAURANT_DAILY_MAXIMUM) : dailyLimit, monthlyLimit: parseLimit(env[`${prefix}_MONTHLY_LIMIT`]) }];
  }));
  const configured = provider => limits[provider].dailyLimit > 0 && limits[provider].monthlyLimit > 0;
  const production=env.NODE_ENV==='production';
  let closing=false,closePromise,persistenceFailed=false;
  const outstanding=new Set();
  const own=promise=>{const actual=Promise.resolve(promise);outstanding.add(actual);void actual.then(()=>outstanding.delete(actual),()=>outstanding.delete(actual));return actual;};
  /** @param {string} provider @param {{signal?:AbortSignal,check?:()=>unknown,principal?:string}} options */
  function reserve(provider,options={}) {
    if(closing)return Promise.resolve(false);
    return own(reserveOwned(provider,options));
  }
  async function reserveOwned(provider,options) {
    if (!PROVIDERS.includes(provider) || !filename || !configured(provider)||!options||typeof options!=='object'||options.check!==undefined&&typeof options.check!=='function') return false;
    const principal=options.principal,requiresFairness=production||principal!==undefined;if(requiresFairness&&!validPrincipal(principal))return false;
    try {
      return await withLock(filename, async () => {
        checkAdmission(options);const ledger = await readLedger(filename);const period = utcPeriod(now);checkAdmission(options);
        if(requiresFairness&&ledger.version!==2)return false;
        if(ledger.version===2&&ledger.fairness.day>period.day)throw new Error('clock-rollback');
        const usage = usageFor(ledger.providers[provider], period); const cap = limits[provider];
        if (usage.dailyUsed >= cap.dailyLimit || usage.monthlyUsed >= cap.monthlyLimit) return false;
        if(requiresFairness){
          const fairness=ledger.fairness,principals=fairness.day===period.day?fairness.principals:{},key=createHmac('sha256',Buffer.from(fairness.salt,'hex')).update('miloroute-fairness-v1\0'+period.day+'\0'+principal).digest('hex'),row=principals[key]??{},used=row[provider]??0;
          if(used>=PRINCIPAL_LIMITS[provider]||!Object.hasOwn(principals,key)&&Object.keys(principals).length>=MAX_PRINCIPALS)return false;
          ledger.fairness={...fairness,day:period.day,principals:{...principals,[key]:{...row,[provider]:used+1}}};
        }else if(ledger.version===2&&ledger.fairness.day<period.day){ledger.fairness={...ledger.fairness,day:period.day,principals:{}};}
        ledger.providers[provider] = { ...usage, dailyUsed: usage.dailyUsed + 1, monthlyUsed: usage.monthlyUsed + 1 };
        if(Buffer.byteLength(JSON.stringify(ledger),'utf8')>MAX_LEDGER_BYTES)return false;
        checkAdmission(options);
        // Once persistence starts, drain sync/rename/release even if the caller aborts. Spent reservations stay spent.
        try{await persistLedger(filename, ledger);}catch(error){persistenceFailed=true;throw error;}
        return true;
      },{...options,onReleaseFailure:()=>{persistenceFailed=true;}});
    } catch { return false; }
  }
  function status(){return own(statusOwned());}
  async function statusOwned() {
    const providers = Object.fromEntries(PROVIDERS.map(provider => [provider, { ...limits[provider], enabled: false, dailyUsed: null, monthlyUsed: null }]));
    const fairness={required:production,configured:false,ready:false,dailyLimits:{...PRINCIPAL_LIMITS},principalLimit:MAX_PRINCIPALS,principalCount:null,callerCapacityAvailable:false,byteCapacityAvailable:false,serializedLedgerBytes:null,ledgerByteLimit:MAX_LEDGER_BYTES};
    if (closing||!filename) return { enabled: false, reason: closing?'state-closing':'state-unconfigured', providers,fairness };
    try {
      return await withLock(filename, async () => {
        const ledger = await readLedger(filename); const period = utcPeriod(now);
        if(ledger.version===2&&ledger.fairness.day>period.day)throw new Error('clock-rollback');
        fairness.configured=ledger.version===2;if(fairness.configured)Object.assign(fairness,fairnessCapacity(ledger,period));fairness.ready=fairness.configured&&fairness.callerCapacityAvailable&&fairness.byteCapacityAvailable;
        for (const provider of PROVIDERS) {
          const usage = usageFor(ledger.providers[provider], period); const cap = limits[provider];
          providers[provider] = { ...cap, enabled: (!production||fairness.configured)&&(!fairness.configured||fairness.ready)&&configured(provider) && usage.dailyUsed < cap.dailyLimit && usage.monthlyUsed < cap.monthlyLimit, dailyUsed: usage.dailyUsed, monthlyUsed: usage.monthlyUsed };
        }
        const reason=fairness.configured&&!fairness.callerCapacityAvailable?'caller-capacity':fairness.configured&&!fairness.byteCapacityAvailable?'ledger-capacity':production&&!fairness.configured?'fairness-unavailable':null;
        return { enabled: Object.values(providers).some(provider => provider.enabled), providers,fairness,...(reason?{reason}:{}),day: period.day, month: period.month };
      },{onReleaseFailure:()=>{persistenceFailed=true;}});
    } catch (error) {
      const reason = ['state-invalid', 'lock-busy', 'clock-rollback', 'invalid-clock'].includes(error.message) ? error.message : 'state-unavailable';
      fairness.ready=false;for(const provider of Object.values(providers))provider.enabled=false;
      return { enabled: false, reason, providers,fairness };
    }
  }
  function close(){
    if(closePromise)return closePromise;
    closing=true;
    closePromise=(async()=>{while(outstanding.size)await Promise.allSettled([...outstanding]);if(persistenceFailed)throw new Error('Provider ledger shutdown requires operator recovery.');})();
    return closePromise;
  }
  return { reserve, status, close };
}
