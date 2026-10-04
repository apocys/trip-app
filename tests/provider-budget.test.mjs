import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { createProviderBudget, initializeProviderBudget } from '../server/provider-budget.mjs';

const providers = ['hotels', 'tolls', 'ev', 'routing', 'restaurants'];
async function fixture(t, { daily = '3', monthly = '5', initialize = true } = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'miloroute-budget-'));
  const filename = path.join(directory, 'budget.json');
  const env = { TRIP_PROVIDER_BUDGET_FILE: filename };
  for (const provider of providers) {
    env[`TRIP_${provider.toUpperCase()}_DAILY_LIMIT`] = daily;
    env[`TRIP_${provider.toUpperCase()}_MONTHLY_LIMIT`] = monthly;
  }
  if (initialize) assert.equal(await initializeProviderBudget(filename), true);
  t.after(async () => { await chmod(directory, 0o700); await rm(directory, { recursive: true, force: true }); });
  return { directory, filename, env };
}
const now = () => Date.parse('2026-10-01T08:00:00Z');

test('paid providers default to zero; positive caps require an explicitly initialized private ledger', async t => {
  const { directory, filename, env } = await fixture(t, { initialize: false });
  const missing = createProviderBudget({ env, now });
  assert.equal(await missing.reserve('hotels'), false); assert.equal((await missing.status()).enabled, false);
  assert.deepEqual(await readdir(directory), []);
  assert.equal(await initializeProviderBudget(filename), true);
  assert.equal((await lstat(filename)).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), { version: 1, providers: {} });
  const disabled = createProviderBudget({ env: { TRIP_PROVIDER_BUDGET_FILE: filename }, now });
  for (const provider of providers) assert.equal(await disabled.reserve(provider), false);
  assert.equal((await disabled.status()).providers.routing.dailyLimit, 0);
  assert.equal(await missing.reserve('hotels'), true);
  assert.equal(await initializeProviderBudget(filename), false);
  assert.equal(JSON.parse(await readFile(filename, 'utf8')).providers.hotels.monthlyUsed, 1);
});

test('attempt reservations survive restart, enforce independent caps and store no request or credential data', async t => {
  const { filename, env } = await fixture(t, { daily: '2', monthly: '3' });
  const first = createProviderBudget({ env: { ...env, TRIP_HOTELS_SECRET: 'secret-example' }, now });
  assert.equal(await first.reserve('hotels'), true);
  // An outbound failure never refunds the reservation; the ledger has already been synced.
  const restarted = createProviderBudget({ env, now });
  assert.equal(await restarted.reserve('hotels'), true); assert.equal(await restarted.reserve('hotels'), false);
  assert.equal(await restarted.reserve('tolls'), true); assert.equal(await restarted.reserve('ev'), true); assert.equal(await restarted.reserve('routing'), true);
  assert.equal(await restarted.reserve('https://example.com'), false);
  const status = await restarted.status(); assert.equal(status.providers.hotels.dailyUsed, 2); assert.equal(status.providers.hotels.monthlyUsed, 2); assert.equal(status.providers.hotels.enabled, false);
  assert.ok(!JSON.stringify(status).includes(filename)); assert.ok(!JSON.stringify(status).includes('secret-example'));
  const persisted = JSON.parse(await readFile(filename, 'utf8'));
  assert.deepEqual(Object.keys(persisted).sort(), ['providers', 'version']);
  assert.deepEqual(Object.keys(persisted.providers.hotels).sort(), ['dailyUsed', 'day', 'month', 'monthlyUsed']);
});

test('UTC rollover resets only the right period; clock rollback cannot restore spent budget', async t => {
  const { env } = await fixture(t, { daily: '1', monthly: '2' });
  let clock = Date.parse('2026-10-01T23:59:59.999Z');
  const budget = createProviderBudget({ env, now: () => clock });
  assert.equal(await budget.reserve('hotels'), true); assert.equal(await budget.reserve('hotels'), false);
  clock += 1; assert.equal(await budget.reserve('hotels'), true); assert.equal(await budget.reserve('hotels'), false);
  clock = Date.parse('2026-10-03T00:00:00Z');
  assert.equal(await budget.reserve('hotels'), false);
  const day = await budget.status(); assert.equal(day.providers.hotels.dailyUsed, 0); assert.equal(day.providers.hotels.monthlyUsed, 2);
  clock = Date.parse('2026-09-30T00:00:00Z'); assert.equal(await budget.reserve('hotels'), false); assert.equal((await budget.status()).reason, 'clock-rollback');
  clock = Date.parse('2026-11-01T00:00:00Z'); assert.equal(await budget.reserve('hotels'), true);
  const month = await budget.status(); assert.equal(month.providers.hotels.dailyUsed, 1); assert.equal(month.providers.hotels.monthlyUsed, 1); assert.equal(month.month, '2026-11');
});

test('invalid caps and clocks fail closed without modifying valid state', async t => {
  const { filename, env } = await fixture(t);
  const original = await readFile(filename, 'utf8');
  for (const value of ['-1', '1.5', '1e3', 'NaN', 'Infinity', ' 3', '1000001']) {
    const budget = createProviderBudget({ env: { ...env, TRIP_HOTELS_DAILY_LIMIT: value }, now });
    assert.equal(await budget.reserve('hotels'), false, value); assert.equal((await budget.status()).providers.hotels.enabled, false);
  }
  for (const value of [NaN, Infinity, '2026-10-01']) {
    const budget = createProviderBudget({ env, now: () => value }); assert.equal(await budget.reserve('hotels'), false);
  }
  assert.equal(await createProviderBudget({ env: { ...env, TRIP_HOTELS_MONTHLY_LIMIT: '0' }, now }).reserve('hotels'), false);
  assert.equal(await readFile(filename, 'utf8'), original);
});

test('corrupt, oversized, nonprivate, unwritable, linked and unsupported ledgers deny all reservations', async t => {
  const { directory, filename, env } = await fixture(t);
  const budget = createProviderBudget({ env, now });
  for (const value of ['{broken', JSON.stringify({ version: 2, providers: {} }), JSON.stringify({ version: 1, providers: {}, secret: 'never-return' }), JSON.stringify({ version: 1, providers: { hotels: { day: '2026-02-30', month: '2026-02', dailyUsed: 1, monthlyUsed: 1 } } }), ' '.repeat(16385)]) {
    await writeFile(filename, value, { mode: 0o600 }); assert.equal(await budget.reserve('hotels'), false);
    const status = await budget.status(); assert.equal(status.enabled, false); assert.equal(status.providers.hotels.dailyUsed, null); assert.ok(!JSON.stringify(status).includes('never-return'));
  }
  await writeFile(filename, JSON.stringify({ version: 1, providers: {} }));
  for (const mode of [0o644, 0o400]) { await chmod(filename, mode); assert.equal(await budget.reserve('hotels'), false); }
  await chmod(filename, 0o600); await chmod(directory, 0o500); assert.equal(await budget.reserve('hotels'), false); await chmod(directory, 0o700);
  await rm(filename); const actual = path.join(directory, 'actual.json'); await writeFile(actual, JSON.stringify({ version: 1, providers: {} }), { mode: 0o600 });
  await symlink(actual, filename); assert.equal(await budget.reserve('hotels'), false); assert.equal(await initializeProviderBudget(filename), false);
  assert.equal(await createProviderBudget({ env: { ...env, TRIP_PROVIDER_BUDGET_FILE: 'relative.json' }, now }).reserve('hotels'), false);
});

test('an existing active or stale lock is never reclaimed, and waiting is bounded', async t => {
  const { filename, env } = await fixture(t);
  const lock = `${filename}.lock`; await mkdir(lock, { mode: 0o700 }); await writeFile(path.join(lock, 'owner'), 'other-process', { mode: 0o600 });
  const start = performance.now(); assert.equal(await createProviderBudget({ env, now }).reserve('hotels'), false);
  assert.ok(performance.now() - start < 3000); assert.equal(await readFile(path.join(lock, 'owner'), 'utf8'), 'other-process');
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), { version: 1, providers: {} });
});

test('concurrent independent provider-budget instances never overspend or lose committed reservations', async t => {
  const { filename, env, directory } = await fixture(t, { daily: '7', monthly: '7' });
  const result = await Promise.all(Array.from({ length: 25 }, () => createProviderBudget({ env, now }).reserve('hotels')));
  assert.equal(result.filter(Boolean).length, 7);
  const ledger = JSON.parse(await readFile(filename, 'utf8')); assert.equal(ledger.providers.hotels.dailyUsed, 7); assert.equal(ledger.providers.hotels.monthlyUsed, 7);
  assert.deepEqual(await readdir(directory), ['budget.json']); assert.equal((await lstat(filename)).mode & 0o777, 0o600);
});

function childReservation(env, provider = 'routing') {
  const source = "import {createProviderBudget} from './server/provider-budget.mjs'; const result=await createProviderBudget({now:()=>Date.parse('2026-10-01T08:00:00Z')}).reserve(process.env.TEST_ONLY_PROVIDER); console.log(JSON.stringify(result));";
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', source], { cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, ...env, TEST_ONLY_PROVIDER: provider }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; let errors = '';
    child.stdout.on('data', value => { output += value; }); child.stderr.on('data', value => { errors += value; }); child.on('error', reject);
    child.on('close', code => { if (code) reject(new Error(errors)); else { try { resolve(JSON.parse(output)); } catch (error) { reject(error); } } });
  });
}

test('separate Node processes serialize durable ledger writes on one host', async t => {
  const { filename, env } = await fixture(t, { daily: '4', monthly: '4' });
  const result = await Promise.all(Array.from({ length: 12 }, () => childReservation(env)));
  assert.equal(result.filter(Boolean).length, 4);
  const ledger = JSON.parse(await readFile(filename, 'utf8')); assert.equal(ledger.providers.routing.dailyUsed, 4); assert.equal(ledger.providers.routing.monthlyUsed, 4);
  assert.equal((await createProviderBudget({ env, now }).status()).providers.routing.monthlyUsed, 4);
});

test('restaurant allowance is shared across separate Node processes on one host', async t => {
  const {filename, env} = await fixture(t, {daily: '3', monthly: '3'});
  const result = await Promise.all(Array.from({length: 12}, () => childReservation(env, 'restaurants')));
  assert.equal(result.filter(Boolean).length, 3);
  const ledger = JSON.parse(await readFile(filename, 'utf8'));
  assert.equal(ledger.providers.restaurants.dailyUsed, 3); assert.equal(ledger.providers.restaurants.monthlyUsed, 3);
});
