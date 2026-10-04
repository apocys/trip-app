import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.mjs';
import { createGeographyProvider } from '../server/geography.mjs';
import { createProviderBudget, initializeProviderBudget } from '../server/provider-budget.mjs';

// The online saved-road recheck sends the saved points to the ordinary route
// endpoint. The browser suite covers that Open action; these tests exercise the
// real HTTP/provider/ledger boundary rather than a reserve() stub.
const savedPoints = {
  origin: { label: 'Paris departure', coordinates: [2.3522, 48.8566] },
  waypoints: [{ label: 'Lyon overnight stop', coordinates: [4.8357, 45.764] }],
  destination: { label: 'Nice destination', coordinates: [7.2619, 43.7102] },
};
const testKey = 'synthetic_saved_route_test_key';
const tomtomPayload = {
  routes: [{
    summary: { lengthInMeters: 930000, travelTimeInSeconds: 32000 },
    legs: [
      { summary: { lengthInMeters: 470000, travelTimeInSeconds: 16000 }, points: [
        { longitude: 2.3522, latitude: 48.8566 }, { longitude: 4.8357, latitude: 45.764 },
      ] },
      { summary: { lengthInMeters: 460000, travelTimeInSeconds: 16000 }, points: [
        { longitude: 4.8357, latitude: 45.764 }, { longitude: 7.2619, latitude: 43.7102 },
      ] },
    ],
  }],
};

async function fixture(t, { daily = '1', monthly = '1', initialize = true } = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'miloroute-saved-route-budget-'));
  const filename = path.join(directory, 'budget.json');
  if (initialize) assert.equal(await initializeProviderBudget(filename,{fairness:true,now:()=>Date.parse('2026-10-04T08:00:00Z')}), true);
  const env = {
    NODE_ENV: 'production', TRIP_IGN_USAGE_APPROVED: 'true',
    TRIP_ROUTING_PROVIDER: 'tomtom', TRIP_TOMTOM_ROUTING_ENABLED: 'true', TRIP_TOMTOM_KEY: testKey,
    TRIP_PROVIDER_BUDGET_FILE: filename, TRIP_ROUTING_DAILY_LIMIT: daily, TRIP_ROUTING_MONTHLY_LIMIT: monthly,
  };
  let time = Date.parse('2026-10-04T08:00:00Z');
  const now = () => time;
  const servers = [];
  t.after(async () => {
    for (const server of servers) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await rm(directory, { recursive: true, force: true });
  });
  async function open(fetchImpl, overrides = {}) {
    const configuredEnv = { ...env, ...overrides };
    const budget = createProviderBudget({ env: configuredEnv, now });
    const geographyProvider = createGeographyProvider({
      env: configuredEnv, budget, now, fetchImpl,
      lanes: { geocode: { active: false, lastStart: -Infinity }, route: { active: false, lastStart: -Infinity } },
    });
    const server = createApp({ env: configuredEnv, now, geographyProvider });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    servers.push(server);
    const url = `http://127.0.0.1:${server.address().port}/api/route`;
    const post = async (points = savedPoints) => {
      const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(points) });
      return { httpStatus: response.status, body: await response.json() };
    };
    return { post, budget };
  }
  return { filename, open, advance: milliseconds => { time += milliseconds; }, ledger: async () => JSON.parse(await readFile(filename, 'utf8')) };
}

test('saved-point route recheck with zero paid caps never dispatches or changes the private ledger', async t => {
  const state = await fixture(t, { daily: '0', monthly: '0' });
  const original = await readFile(state.filename, 'utf8');
  let calls = 0;
  const app = await state.open(async () => { calls++; return Response.json(tomtomPayload); });
  const result = await app.post();
  assert.equal(result.httpStatus, 200);
  assert.equal(result.body.status, 'disabled');
  assert.deepEqual(result.body.routes, []);
  assert.equal(calls, 0);
  assert.equal(await readFile(state.filename, 'utf8'), original);
});

test('saved-point route recheck cannot create a missing production budget ledger or dispatch', async t => {
  const state = await fixture(t, { initialize: false });
  let calls = 0;
  const app = await state.open(async () => { calls++; return Response.json(tomtomPayload); });
  assert.equal((await app.post()).body.status, 'disabled');
  assert.equal(calls, 0);
  await assert.rejects(readFile(state.filename), { code: 'ENOENT' });
});

test('one fresh saved-point recheck durably spends before dispatch; cached same points do not spend again', async t => {
  const state = await fixture(t);
  let calls = 0;
  const app = await state.open(async url => {
    calls++;
    // Inspect persisted state inside the actual outbound attempt, before a
    // supplier response exists: a later failure cannot refund the attempt.
    const ledger = await state.ledger();
    assert.equal(ledger.providers.routing.dailyUsed, 1);
    assert.equal(ledger.providers.routing.monthlyUsed, 1);
    const outbound = new URL(url);
    assert.equal(outbound.origin, 'https://api.tomtom.com');
    assert.equal(outbound.pathname, '/routing/1/calculateRoute/48.8566,2.3522:45.764,4.8357:43.7102,7.2619/json');
    assert.equal(outbound.searchParams.get('key'), testKey);
    return Response.json(tomtomPayload);
  });
  const fresh = await app.post();
  assert.equal(fresh.httpStatus, 200);
  assert.equal(fresh.body.status, 'ready');
  assert.equal(fresh.body.fromCache, false);
  assert.deepEqual(fresh.body.waypoints, savedPoints.waypoints);
  assert.match(fresh.body.quoteToken, /^[A-Za-z0-9_-]{32}$/);
  const spent = await readFile(state.filename, 'utf8');
  const cached = await app.post({ ...savedPoints, origin: { ...savedPoints.origin, label: 'Renamed saved departure' } });
  assert.equal(cached.body.status, 'ready');
  assert.equal(cached.body.fromCache, true);
  assert.equal(cached.body.origin.label, 'Renamed saved departure');
  assert.match(cached.body.quoteToken, /^[A-Za-z0-9_-]{32}$/);
  assert.notEqual(cached.body.quoteToken, fresh.body.quoteToken);
  assert.equal(cached.body.quoteExpiresAt, fresh.body.quoteExpiresAt);
  assert.equal(calls, 1);
  assert.equal(await readFile(state.filename, 'utf8'), spent);
  assert.equal((await app.budget.status()).providers.routing.enabled, false);
});

test('expired saved-route cache cannot bypass spent caps; a new provider instance keeps the durable cap', async t => {
  const state = await fixture(t);
  let calls = 0;
  const upstream = async () => { calls++; return Response.json(tomtomPayload); };
  const first = await state.open(upstream);
  assert.equal((await first.post()).body.status, 'ready');
  const spent = await readFile(state.filename, 'utf8');
  state.advance(300001);
  const expired = await first.post();
  assert.equal(expired.body.status, 'disabled');
  assert.equal(expired.body.fromCache, false);
  assert.deepEqual(expired.body.routes, []);
  // New HTTP server, geography cache and budget object, same initialized file.
  const restarted = await state.open(upstream);
  assert.equal((await restarted.post()).body.status, 'disabled');
  assert.equal(calls, 1);
  assert.equal(await readFile(state.filename, 'utf8'), spent);
  assert.equal((await restarted.budget.status()).providers.routing.dailyUsed, 1);
});

test('failed saved-route supplier attempt remains charged and later recheck cannot dispatch at the cap', async t => {
  const state = await fixture(t);
  let calls = 0;
  const app = await state.open(async () => {
    calls++;
    assert.equal((await state.ledger()).providers.routing.monthlyUsed, 1);
    throw new Error(`Synthetic upstream failure ${testKey}`);
  });
  const failed = await app.post();
  assert.equal(failed.httpStatus, 200);
  assert.equal(failed.body.status, 'unavailable');
  assert.deepEqual(failed.body.routes, []);
  assert.ok(!JSON.stringify(failed.body).includes(testKey));
  assert.equal((await state.ledger()).providers.routing.dailyUsed, 1);
  assert.equal((await state.ledger()).providers.routing.monthlyUsed, 1);
  const spent = await readFile(state.filename, 'utf8');
  state.advance(1001);
  assert.equal((await app.post()).body.status, 'disabled');
  assert.equal(calls, 1);
  assert.equal(await readFile(state.filename, 'utf8'), spent);
});

test('real saved-route dispatch records UTC counters and private HMAC fairness without raw client, places, coordinates or supplier key', async t => {
  const state = await fixture(t);
  const app = await state.open(async () => Response.json(tomtomPayload));
  assert.equal((await app.post()).body.status, 'ready');
  const persisted = await state.ledger();
  assert.equal(persisted.version,2);
  assert.deepEqual(persisted.providers,{routing:{day:'2026-10-04',month:'2026-10',dailyUsed:1,monthlyUsed:1}});
  assert.match(persisted.fairness.salt,/^[a-f0-9]{64}$/);
  assert.equal(persisted.fairness.day,'2026-10-04');
  const rows=Object.entries(persisted.fairness.principals);assert.equal(rows.length,1);assert.match(rows[0][0],/^[a-f0-9]{64}$/);assert.deepEqual(rows[0][1],{routing:1});
  const bytes = await readFile(state.filename, 'utf8');
  for (const privateValue of [testKey,'127.0.0.1', ...[savedPoints.origin, ...savedPoints.waypoints, savedPoints.destination].flatMap(point => [point.label, ...point.coordinates.map(String)])]) {
    assert.ok(!bytes.includes(privateValue), `Ledger must omit ${privateValue}`);
  }
});

test('configured OSRM saved-route recheck still dispatches with zero paid caps; it is outside the paid catalog ledger', async t => {
  const state = await fixture(t, { daily: '0', monthly: '0' });
  const original = await readFile(state.filename, 'utf8');
  let calls = 0;
  const points = [savedPoints.origin, ...savedPoints.waypoints, savedPoints.destination].map(point => point.coordinates);
  const app = await state.open(async url => {
    calls++;
    assert.equal(new URL(url).origin, 'https://roads.example');
    return Response.json({
      code: 'Ok', waypoints: points.map(location => ({ location, distance: 0 })),
      routes: [{ distance: 930000, duration: 32000, geometry: { type: 'LineString', coordinates: points }, legs: [
        { distance: 470000, duration: 16000 }, { distance: 460000, duration: 16000 },
      ] }],
    });
  }, { TRIP_ROUTING_PROVIDER: 'osrm', TRIP_OSRM_BASE_URL: 'https://roads.example/engine' });
  const result = await app.post();
  assert.equal(result.httpStatus, 200);
  assert.equal(result.body.status, 'ready');
  assert.equal(result.body.providerMode, 'configured');
  assert.equal(result.body.traffic, 'unknown');
  assert.equal(calls, 1);
  assert.equal(await readFile(state.filename, 'utf8'), original);
  assert.equal((await app.budget.status()).providers.routing.dailyUsed, 0);
});

test('saved-point production recheck refuses an old version1 ledger without migrating or dispatching',async t=>{
 const state=await fixture(t,{initialize:false});assert.equal(await initializeProviderBudget(state.filename),true);const original=await readFile(state.filename,'utf8');let calls=0;const app=await state.open(async()=>{calls++;return Response.json(tomtomPayload);});assert.equal((await app.post()).body.status,'disabled');assert.equal(calls,0);assert.equal(await readFile(state.filename,'utf8'),original);assert.deepEqual(await state.ledger(),{version:1,providers:{}});
});
