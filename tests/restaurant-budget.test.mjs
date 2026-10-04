import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createProviderBudget, initializeProviderBudget, migrateProviderBudget} from '../server/provider-budget.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

const START = Date.parse('2026-10-04T12:00:00Z');
const queryOptions={principal:'TEST ONLY restaurant caller'};
const request = {coordinates: [2.35, 48.85], radiusMeters: 1000};
const production = {NODE_ENV: 'production', TRIP_RESTAURANT_ENDPOINT: 'https://test-only-restaurant.example/interpreter', TRIP_RESTAURANTS_ENABLED: 'true', TRIP_RESTAURANT_SOURCE_APPROVED: 'true'};
async function fixture(t, daily = '2', monthly = '3') {
  const directory = await mkdtemp(path.join(tmpdir(), 'miloroute-restaurant-budget-'));
  const filename = path.join(directory, 'budget.json');
  t.after(() => rm(directory, {recursive: true, force: true}));
  assert.equal(await initializeProviderBudget(filename,{fairness:true,now:()=>START}), true);
  const env = {...production, TRIP_PROVIDER_BUDGET_FILE: filename, TRIP_RESTAURANTS_DAILY_LIMIT: daily, TRIP_RESTAURANTS_MONTHLY_LIMIT: monthly};
  let clock = START;
  const now = () => clock;
  const budget = () => createProviderBudget({env, now});
  const provider = fetchImpl => createRestaurantProvider({env, now, budget: budget(), lanes: {}, fetchImpl});
  return {directory, filename, env, now, budget, provider, advance: milliseconds => {clock += milliseconds;}};
}

test('production restaurant attempts are synced before fetch and remain spent after failures and restart', async t => {
  const item = await fixture(t); let calls = 0; const atDispatch = [];
  const failed = async () => {
    calls++;
    const ledger = JSON.parse(await readFile(item.filename, 'utf8'));
    atDispatch.push(ledger.providers.restaurants?.dailyUsed);
    throw new Error('TEST ONLY private upstream failure');
  };
  assert.equal((await item.provider(failed).query(request,queryOptions)).status, 'unavailable');
  assert.equal((await item.provider(failed).query(request,queryOptions)).status, 'unavailable');
  const denied = await item.provider(failed).query(request,queryOptions);
  assert.equal(denied.status, 'budget-exhausted'); assert.deepEqual(denied.candidates, []); assert.equal(calls, 2);
  assert.deepEqual(atDispatch, [1, 2]);
  assert.equal((await item.budget().status()).providers.restaurants.monthlyUsed, 2);
  assert.doesNotMatch(await readFile(item.filename, 'utf8'), /coordinates|restaurant\.example|private|48\.85/);
  item.advance(86400000);
  assert.equal((await item.provider(async () => {calls++; return Response.json({elements: []});}).query(request,queryOptions)).status, 'no-data');
  assert.equal((await item.provider(failed).query(request,queryOptions)).status, 'budget-exhausted'); assert.equal(calls, 3);
  item.advance(-86400000);
  assert.equal((await item.provider(failed).query(request,queryOptions)).status, 'budget-exhausted');
  item.advance(Date.parse('2026-11-01T12:00:00Z') - START);
  assert.equal((await item.provider(async () => Response.json({elements: []})).query(request,queryOptions)).status, 'no-data');
});

test('restaurant restart cannot bypass the conservative daily maximum or independent provider usage', async t => {
  const item = await fixture(t, '1000', '1000');
  const before = {day: '2026-10-04', month: '2026-10', dailyUsed: 1, monthlyUsed: 2};
  await writeFile(item.filename, JSON.stringify({version: 1, providers: {hotels: before}}));
  assert.equal(await item.budget().reserve('restaurants',queryOptions),false,'Production version1 must fail closed before explicit migration');
  assert.equal(await migrateProviderBudget(item.filename,{now:item.now}),true);
  const attempts = await Promise.all(Array.from({length:45},(_,index)=>item.budget().reserve('restaurants',{principal:`TEST ONLY restaurant caller ${index%3}`})));
  assert.equal(attempts.filter(Boolean).length, 38);
  const status = await item.budget().status();
  assert.equal(status.providers.restaurants.dailyLimit, Math.floor(5000000 / 131072));
  assert.equal(status.providers.restaurants.dailyUsed, 38); assert.equal(status.providers.restaurants.enabled, false);
  assert.deepEqual(JSON.parse(await readFile(item.filename, 'utf8')).providers.hotels, before);
  assert.equal((await item.provider(async () => assert.fail('exhausted ledger must stop fetch')).query(request,queryOptions)).status, 'budget-exhausted');
});

test('production restaurant discovery blocks missing budgets, zero caps, corrupt state and crashed locks', async t => {
  const item = await fixture(t);
  const fetchImpl = async () => assert.fail('unusable production budget must stop fetch');
  for (const budget of [undefined, {}, {reserve: 'invalid'}]) {
    const source = createRestaurantProvider({env: item.env, lanes: {}, budget, fetchImpl});
    assert.equal(source.capabilities().enabled, false); assert.equal((await source.query(request,queryOptions)).status, 'disabled');
  }
  const empty = createProviderBudget({env: {...item.env, TRIP_RESTAURANTS_DAILY_LIMIT: '0'}, now: item.now});
  assert.equal((await createRestaurantProvider({env: item.env, budget: empty, lanes: {}, fetchImpl}).query(request,queryOptions)).status, 'budget-exhausted');
  await writeFile(item.filename, '{TEST ONLY corrupt');
  assert.equal((await item.provider(fetchImpl).query(request,queryOptions)).status, 'budget-exhausted');
  assert.equal(await readFile(item.filename, 'utf8'), '{TEST ONLY corrupt');
  await writeFile(item.filename, JSON.stringify({version: 1, providers: {}}));
  await mkdir(`${item.filename}.lock`, {mode: 0o700});
  assert.equal((await item.provider(fetchImpl).query(request,queryOptions)).status, 'budget-exhausted');
  assert.deepEqual(JSON.parse(await readFile(item.filename, 'utf8')), {version: 1, providers: {}});
});

test('production restaurant cache and same-key coalescing consume only one durable reservation', async t => {
  const item = await fixture(t, '1', '1'); const lanes = {}; let calls = 0;
  const options = {env: item.env, now: item.now, budget: item.budget(), lanes, fetchImpl: async () => {calls++; return Response.json({elements: []});}};
  const first = createRestaurantProvider(options), other = createRestaurantProvider(options);
  const results = await Promise.all([first.query(request,queryOptions), other.query(request,queryOptions)]);
  assert.equal(calls, 1); assert.deepEqual(results[0], results[1]);
  assert.equal((await other.query(request,queryOptions)).fromCache, true);
  assert.equal((await item.budget().status()).providers.restaurants.dailyUsed, 1);
  item.advance(900000);
  assert.equal((await other.query(request,queryOptions)).status, 'budget-exhausted'); assert.equal(calls, 1);
  assert.equal(first.capabilities().persistentBudgetControlled, true);
  assert.match(first.capabilities().limitScope, /single-host/);
});

test('concurrent independent production restaurant lanes share one persistent allowance', async t => {
  const item = await fixture(t, '3', '3'); let calls = 0;
  const result = await Promise.all(Array.from({length: 12}, () => item.provider(async () => {calls++; return Response.json({elements: []});}).query(request,queryOptions)));
  assert.equal(result.filter(row => row.status === 'no-data').length, 3);
  assert.equal(result.filter(row => row.status === 'budget-exhausted').length, 9); assert.equal(calls, 3);
  assert.equal((await item.budget().status()).providers.restaurants.monthlyUsed, 3);
});

test('default live-trip restaurant provider receives the shared guard before any upstream call', async () => {
  const reserved = [];
  const budget = {reserve: async provider => {reserved.push(provider); return false;}, status: async () => ({enabled: false})};
  const api = createLiveTripServices({env: production, now: () => START, budget});
  const origin = {label: 'TEST ONLY Start', coordinates: request.coordinates};
  const destination = {label: 'TEST ONLY End', coordinates: [2.36, 48.86]};
  const road = {id: 'test-only-budget-road', distanceMeters: 2000, durationSeconds: 600, legs: [{distanceMeters: 2000, durationSeconds: 600}], geometry: {type: 'LineString', coordinates: [origin.coordinates, destination.coordinates]}};
  const registered = api.register({status: 'ready', dataMode: 'provider-reference', providerMode: 'reference', origin, destination, waypoints: [], source: ROUTE_SOURCE, fetchedAt: new Date(START).toISOString(), routes: [road]}, {origin, destination});
  assert.equal(api.capabilities().restaurants.persistentBudgetControlled, true);
  const reply = await api.restaurantSearch({quoteToken: registered.quoteToken, routeId: road.id, at: 'origin', index: 0, radiusMeters: 1000},queryOptions);
  assert.equal(reply.status, 'budget-exhausted'); assert.deepEqual(reserved, ['restaurants']);
});

function command(script, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], {cwd: path.resolve(import.meta.dirname, '..'), env: {PATH: process.env.PATH, ...env}, stdio: ['ignore', 'pipe', 'pipe']});
    let output = '', errors = '';
    child.stdout.on('data', value => {output += value;}); child.stderr.on('data', value => {errors += value;}); child.on('error', reject);
    child.on('close', code => resolve({code, output, errors}));
  });
}

test('configuration preflight rejects enabled production restaurants with missing or exhausted quota', async t => {
  const item = await fixture(t, '1', '1');
  for (const env of [production, {...item.env, TRIP_RESTAURANTS_DAILY_LIMIT: '0'}]) {
    const result = await command('scripts/provider-preflight.mjs', env);
    assert.equal(result.code, 1); assert.equal(JSON.parse(result.output).upstreamHealth, 'not-probed');
  }
  assert.equal((await command('scripts/provider-preflight.mjs', item.env)).code, 0);
  assert.equal(await createProviderBudget({env: item.env}).reserve('restaurants',queryOptions), true);
  assert.equal((await command('scripts/provider-preflight.mjs', item.env)).code, 1);
});

test('production restaurant timeout and oversized response still consume durable attempts', async t => {
  const item = await fixture(t); let calls = 0, signal;
  const timed = createRestaurantProvider({env: item.env, budget: item.budget(), now: item.now, lanes: {}, timeoutMs: 5, fetchImpl: async (_url, init) => {calls++; signal = init.signal; return new Promise(() => {});}});
  assert.equal((await timed.query(request,queryOptions)).status, 'unavailable'); assert.equal(signal.aborted, true);
  const oversized = item.provider(async () => {calls++; return new Response('{}', {headers: {'content-length': '131073'}});});
  assert.equal((await oversized.query(request,queryOptions)).status, 'unavailable');
  assert.equal((await item.provider(async () => assert.fail('attempts exhausted')).query(request,queryOptions)).status, 'budget-exhausted');
  assert.equal(calls, 2); assert.equal((await item.budget().status()).providers.restaurants.dailyUsed, 2);
});

test('public provider diagnostics expose restaurant budget usability without private state or counters', async t => {
  const item = await fixture(t, '1', '1');
  const server = createApp({env: item.env, now: item.now});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));});
  const url = `http://127.0.0.1:${server.address().port}/api/providers`;
  const first = await fetch(url).then(response => response.json());
  assert.equal(first.restaurants.persistentBudgetControlled, true);
  assert.deepEqual(first.budget.providers.restaurants, {enabled: true});
  assert.equal(first.productionReady, false);
  assert.doesNotMatch(JSON.stringify(first), /dailyUsed|monthlyUsed|budget\.json|test-only-restaurant\.example/);
  assert.equal(await item.budget().reserve('restaurants',queryOptions), true);
  const exhausted = await fetch(url).then(response => response.json());
  assert.deepEqual(exhausted.budget.providers.restaurants, {enabled: false});
});

test('delayed durable reservation preserves coalescing and two-second spacing between actual upstream starts', async () => {
  let clock = START, release, reservations = 0;
  const starts = [], lanes = {};
  const budget = {reserve: async () => {reservations++; if (reservations === 1) await new Promise(resolve => {release = () => {clock += 1500; resolve();};}); return true;}};
  const options = {env: production, budget, lanes, now: () => clock, fetchImpl: async () => {starts.push(clock); return Response.json({elements: []});}};
  const first = createRestaurantProvider(options), other = createRestaurantProvider(options);
  const pending = first.query(request,queryOptions), same = other.query(request,queryOptions);
  await Promise.resolve();
  assert.equal(reservations, 1); assert.deepEqual(starts, []);
  assert.equal((await other.query({...request, radiusMeters: 500},queryOptions)).status, 'busy');
  release();
  const replies = await Promise.all([pending, same]); assert.deepEqual(replies[0], replies[1]);
  assert.deepEqual(starts, [START + 1500]);
  clock += 500;
  const denied = await other.query({...request, radiusMeters: 500},queryOptions);
  assert.equal(denied.status, 'busy'); assert.equal(denied.retryAfterMs, 1500); assert.equal(reservations, 1);
  clock += 1500;
  assert.equal((await other.query({...request, radiusMeters: 500},queryOptions)).status, 'no-data');
  assert.equal(starts[1] - starts[0], 2000); assert.equal(reservations, 2);
});
