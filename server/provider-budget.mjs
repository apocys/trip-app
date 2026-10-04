import { constants } from 'node:fs';
import { access, lstat, mkdir, open, rename, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

const PROVIDERS = Object.freeze(['hotels', 'tolls', 'ev', 'routing', 'restaurants']);
// Restaurant discovery reserves a full 128 KiB response against its 5 MB daily allowance.
const RESTAURANT_DAILY_MAXIMUM = Math.floor(5000000 / 131072);
const MAX_LEDGER_BYTES = 16384;
const LOCK_WAIT_MS = 1500;
const MAX_LIMIT = 1000000;
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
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
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== 1 || Object.keys(value).some(key => !['version', 'providers'].includes(key)) || !value.providers || typeof value.providers !== 'object' || Array.isArray(value.providers) || Object.keys(value.providers).some(key => !PROVIDERS.includes(key))) throw new Error('state-invalid');
  for (const row of Object.values(value.providers)) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== 4 || Object.keys(row).some(key => !['day', 'month', 'dailyUsed', 'monthlyUsed'].includes(key)) || !validDay(row.day) || row.month !== row.day.slice(0, 7) || !counter(row.dailyUsed) || !counter(row.monthlyUsed) || row.dailyUsed > row.monthlyUsed) throw new Error('state-invalid');
  }
  return value;
}

function usageFor(row, period) {
  if (!row) return { ...period, dailyUsed: 0, monthlyUsed: 0 };
  // A clock rollback must not restore spent budget or erase a later UTC day.
  if (row.day > period.day || row.month > period.month) throw new Error('clock-rollback');
  return { ...period, dailyUsed: row.day === period.day ? row.dailyUsed : 0, monthlyUsed: row.month === period.month ? row.monthlyUsed : 0 };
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
async function withLock(filename, operation) {
  const directory = path.dirname(filename);
  await validateDirectory(directory);
  const lock = `${filename}.lock`; const owner = path.join(lock, 'owner');
  const token = randomBytes(24).toString('hex'); const started = performance.now();
  let identity;
  while (true) {
    try { await mkdir(lock, { mode: 0o700 }); identity = await lstat(lock); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw new Error('state-unavailable');
      if (performance.now() - started >= LOCK_WAIT_MS) throw new Error('lock-busy');
      await pause(10 + Math.floor(Math.random() * 10));
    }
  }
  try {
    const ownerHandle = await open(owner, 'wx', 0o600);
    try { await ownerHandle.writeFile(token); } finally { await ownerHandle.close(); }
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
    } catch { /* A failed release leaves a fail-closed lock for operator recovery. */ }
  }
}

async function persistLedger(filename, ledger) {
  const temporary = `${filename}.tmp-${randomBytes(24).toString('hex')}`;
  let handle;
  try {
    handle = await open(temporary, 'wx', 0o600);
    await handle.writeFile(JSON.stringify(ledger));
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
export async function initializeProviderBudget(filename) {
  if (typeof filename !== 'string' || !path.isAbsolute(filename) || filename.includes('\0')) return false;
  let handle;
  try {
    await validateDirectory(path.dirname(filename));
    handle = await open(filename, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
    await handle.writeFile(JSON.stringify({ version: 1, providers: {} }));
    await handle.sync(); await handle.close(); handle = undefined;
    const directory = await open(path.dirname(filename), constants.O_RDONLY);
    try { await directory.sync(); } finally { await directory.close(); }
    return true;
  } catch { return false; }
  finally { if (handle) await handle.close().catch(() => {}); }
}

/**
 * Paid calls are disabled unless both positive caps and an existing private ledger are configured.
 * Initialize once, while every app instance is stopped: {"version":1,"providers":{}} in an owner-only 0600 file.
 * reserve() persists before outbound attempted calls: provider failures still consume one reservation.
 * A single host/private filesystem is supported; do not use this as a distributed/NFS budget ledger.
 */
export function createProviderBudget({ env = process.env, now = () => Date.now() } = {}) {
  const configuredPath = env.TRIP_PROVIDER_BUDGET_FILE;
  const filename = typeof configuredPath === 'string' && path.isAbsolute(configuredPath) && !configuredPath.includes('\0') ? path.normalize(configuredPath) : null;
  const limits = Object.fromEntries(PROVIDERS.map(provider => {
    const prefix = `TRIP_${provider.toUpperCase()}`;
    const dailyLimit = parseLimit(env[`${prefix}_DAILY_LIMIT`]);
    return [provider, { dailyLimit: provider === 'restaurants' && dailyLimit !== null ? Math.min(dailyLimit, RESTAURANT_DAILY_MAXIMUM) : dailyLimit, monthlyLimit: parseLimit(env[`${prefix}_MONTHLY_LIMIT`]) }];
  }));
  const configured = provider => limits[provider].dailyLimit > 0 && limits[provider].monthlyLimit > 0;
  async function reserve(provider) {
    if (!PROVIDERS.includes(provider) || !filename || !configured(provider)) return false;
    try {
      return await withLock(filename, async () => {
        const ledger = await readLedger(filename); const period = utcPeriod(now);
        const usage = usageFor(ledger.providers[provider], period); const cap = limits[provider];
        if (usage.dailyUsed >= cap.dailyLimit || usage.monthlyUsed >= cap.monthlyLimit) return false;
        ledger.providers[provider] = { ...usage, dailyUsed: usage.dailyUsed + 1, monthlyUsed: usage.monthlyUsed + 1 };
        await persistLedger(filename, ledger);
        return true;
      });
    } catch { return false; }
  }
  async function status() {
    const providers = Object.fromEntries(PROVIDERS.map(provider => [provider, { ...limits[provider], enabled: false, dailyUsed: null, monthlyUsed: null }]));
    if (!filename) return { enabled: false, reason: 'state-unconfigured', providers };
    try {
      return await withLock(filename, async () => {
        const ledger = await readLedger(filename); const period = utcPeriod(now);
        for (const provider of PROVIDERS) {
          const usage = usageFor(ledger.providers[provider], period); const cap = limits[provider];
          providers[provider] = { ...cap, enabled: configured(provider) && usage.dailyUsed < cap.dailyLimit && usage.monthlyUsed < cap.monthlyLimit, dailyUsed: usage.dailyUsed, monthlyUsed: usage.monthlyUsed };
        }
        return { enabled: Object.values(providers).some(provider => provider.enabled), providers, day: period.day, month: period.month };
      });
    } catch (error) {
      const reason = ['state-invalid', 'lock-busy', 'clock-rollback', 'invalid-clock'].includes(error.message) ? error.message : 'state-unavailable';
      return { enabled: false, reason, providers };
    }
  }
  return { reserve, status };
}
