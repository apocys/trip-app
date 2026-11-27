import test from 'node:test';
import assert from 'node:assert/strict';
import { createTollProvider, encodeTollPolyline, TOLL_ENDPOINT } from '../server/tolls.mjs';

const at = Date.parse('2026-10-01T12:00:00Z');
const env = { TRIP_TOLLGURU_KEY: 'test-private-key', TRIP_TOLLS_ENABLED: 'true' };
const route = { type: 'LineString', coordinates: [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]] };
const query = { route, departureAt: '2026-10-02T09:30:00Z', paymentMethod: 'cash' };
const fixture = overrides => ({ status: 'ok', summary: { currency: 'EUR', vehicleType: '2AxlesAuto' }, route: { hasTolls: true, costs: { cash: 42.85, tag: 40.1, fuel: 999 }, polyline: encodeTollPolyline(route.coordinates) }, ...overrides });
const response = payload => new Response(JSON.stringify(payload), { headers: { 'content-type': 'application/json' } });
const options = overrides => ({ env, now: () => at, budget: { reserve: async service => { assert.equal(service, 'tolls'); return true; } }, fetchImpl: async () => response(fixture()), ...overrides });

test('toll encoder preserves full Google precision-5 route and longitude/latitude ordering', () => {
  assert.equal(encodeTollPolyline(route.coordinates), '_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(encodeTollPolyline([[0, 0], [0, 0]]), '????');
});

test('toll integration requires enablement, server credentials AND a cost budget before network access', async () => {
  let calls = 0; const fetchImpl = async () => { calls++; throw new Error('must not fetch'); };
  for (const setup of [{ env: {} }, { env: { TRIP_TOLLGURU_KEY: 'test-private-key' } }, { env: { TRIP_TOLLS_ENABLED: 'true' } }, { env, budget: undefined }, { env: { ...env, TRIP_TOLLGURU_KEY: 'bad\nheader' } }]) {
    const provider = createTollProvider(options({ fetchImpl, ...setup })); assert.equal(provider.capabilities().configured, false);
    const result = await provider.query(query); assert.ok(['disabled', 'not-configured'].includes(result.status)); assert.equal(result.tollCents, null); assert.ok(!JSON.stringify(result).includes('test-private-key'));
  }
  assert.equal(calls, 0);
});

test('toll requests use official fixed endpoint, header authentication, correct vehicle/date and selected EUR cents only', async () => {
  let calls = 0;
  const provider = createTollProvider(options({ fetchImpl: async (url, request) => {
    calls++; assert.equal(url, TOLL_ENDPOINT); assert.equal(request.method, 'POST'); assert.equal(request.redirect, 'error'); assert.equal(request.headers['x-api-key'], env.TRIP_TOLLGURU_KEY); assert.ok(request.signal);
    const body = JSON.parse(request.body); assert.equal(body.polyline, '_p~iF~ps|U_ulLnnqC_mqNvxq`@'); assert.deepEqual(body.vehicle, { type: '2AxlesAuto' }); assert.equal(body.departureTime, '2026-10-02T09:30:00.000Z'); assert.equal(body.mapProvider, 'osm'); assert.equal(body.includeParkingFee, false); assert.equal(body.fuelOptions, undefined);
    return response(fixture());
  } }));
  const result = await provider.query(query); assert.equal(result.status, 'ready'); assert.equal(result.tollCents, 4285); assert.equal(result.currency, 'EUR'); assert.equal(result.fuelCents, null); assert.equal(result.observedAt, '2026-10-01T12:00:00.000Z'); assert.equal(result.fromCache, false);
  assert.ok(!JSON.stringify(result).includes('test-private-key')); assert.equal(provider.capabilities().billing, 'custom-polyline-pricing'); assert.equal(provider.capabilities().quoteKind, 'provider-estimate');
  assert.equal((await provider.query({ ...query, paymentMethod: 'tag' })).tollCents, 4010); assert.equal(calls, 2);
});

test('toll missing, unsupported or invalid selected payment prices remain unknown; explicit zero is retained', async () => {
  for (const price of [undefined, null, false, true, '42.85', -1, 100001, 12]) {
    const provider = createTollProvider(options({ fetchImpl: async () => response(fixture({ route: { hasTolls: false, costs: { cash: price, tag: 10, minimumTollCost: 8 }, tolls: [] } })) }));
    const result = await provider.query(query); assert.equal(result.status, 'unknown'); assert.equal(result.tollCents, null); assert.equal(result.hasTolls, false);
  }
  const zero = createTollProvider(options({ fetchImpl: async () => response(fixture({ route: { costs: { cash: 0 }, hasTolls: false } })) })); assert.equal((await zero.query(query)).tollCents, 0);
});

test('toll mismatched route, alternatives and undeclared/non-EUR currency never produce an estimate', async () => {
  for (const [payload, expected] of [[fixture({ summary: { currency: 'USD' } }), 'unsupported-currency'], [fixture({ summary: {} }), 'unsupported-currency'],
    [fixture({ summary: { currency: 'EUR', vehicleType: '3AxlesAuto' } }), 'unmatched-vehicle'], [fixture({ route: { costs: { cash: 10 }, polyline: 'other-route' } }), 'unmatched-route'], [fixture({ routes: [{ costs: { cash: 10 } }] }), 'unavailable'],
    [{ status: 'ok', summary: { currency: 'EUR' }, routes: [{ costs: { cash: 10 } }, { costs: { cash: 20 } }] }, 'unavailable']]) {
    const p = createTollProvider(options({ fetchImpl: async () => response(payload) })); const r = await p.query(query); assert.equal(r.status, expected); assert.equal(r.tollCents, null);
  }
});

test('toll geometry, departure and payment validation rejects invalid requests without reserving budget', async () => {
  let reserved = 0; const p = createTollProvider(options({ budget: { reserve: async () => { reserved++; return true; } } }));
  for (const invalid of [{ route: { type: 'Point', coordinates: [4, 45] } }, { route: { type: 'LineString', coordinates: [[4, 45]] } }, { route: { type: 'LineString', coordinates: [[181, 45], [4, 45]] } },
    { route: { type: 'LineString', coordinates: [[4, '45'], [4, 45]] } }, { route, url: 'http://169.254.169.254' }, { route, paymentMethod: 'cheapest' }, { route, departureAt: '2026-02-30T12:00:00Z' }, { route, departureAt: '2026-10-01' }, { route, departureAt: '2026-10-01T24:00:00Z' }]) await assert.rejects(p.query(invalid), /invalid-toll/);
  assert.equal(reserved, 0);
});

test('toll cache and coalescing avoid billable duplicates but do not merge differing precise geometry, date or payment', async () => {
  let time = at; let calls = 0; let reserved = 0;
  const p = createTollProvider(options({ now: () => time, budget: { reserve: async () => { reserved++; return true; } }, fetchImpl: async () => { calls++; return response(fixture({ route: { costs: { cash: 42, tag: 40 } } })); } }));
  const [a, b] = await Promise.all([p.query(query), p.query(query)]); assert.equal(calls, 1); assert.equal(reserved, 1); assert.equal(a.tollCents, b.tollCents);
  assert.equal((await p.query(query)).fromCache, true); assert.equal(calls, 1);
  const changedRoute = { type: 'LineString', coordinates: [[-120.20000001, 38.5], ...route.coordinates.slice(1)] }; assert.equal(encodeTollPolyline(changedRoute.coordinates), encodeTollPolyline(route.coordinates));
  await p.query({ ...query, route: changedRoute }); await p.query({ ...query, departureAt: '2026-10-03T09:30:00Z' }); await p.query({ ...query, paymentMethod: 'tag' }); assert.equal(calls, 4);
  time += 600001; assert.equal((await p.query(query)).fromCache, false); assert.equal(calls, 5);
});

test('toll budget denial, HTTP/schema/oversize failures and timeout are safe and retain unknown costs', async () => {
  let calls = 0; const denied = createTollProvider(options({ budget: { reserve: async () => false }, fetchImpl: async () => { calls++; return response(fixture()); } }));
  assert.equal((await denied.query(query)).status, 'budget-exhausted'); assert.equal(calls, 0);
  for (const failure of [new Response('private api-key error', { status: 401 }), new Response('{bad'), response({ status: 'error', error: 'private token' }), new Response('small', { headers: { 'content-length': '2000000' } }), new Response('x'.repeat(1048577))]) {
    const p = createTollProvider(options({ fetchImpl: async () => failure })); const r = await p.query(query); assert.equal(r.status, 'unavailable'); assert.equal(r.tollCents, null); assert.ok(!JSON.stringify(r).includes('private'));
  }
  const p = createTollProvider(options({ timeoutMs: 5, fetchImpl: async (_, { signal }) => new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error('test-deadline')), 100); signal.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('private timeout')); }, { once: true });
  }) }));
  assert.equal((await p.query(query)).status, 'unavailable');
});

test('production toll access ends at the supplier cutoff, including during admission and cache reuse', async () => {
  let clock = at, fetches = 0, admissions = 0;
  const deadline = '2026-10-01T12:00:01Z';
  const provider = (until, reserve) => createTollProvider(options({
    env: { ...env, NODE_ENV: 'production', TRIP_TOLLGURU_ACCESS_UNTIL: until },
    now: () => clock,
    budget: { reserve: async () => { admissions++; return reserve(); } },
    fetchImpl: async () => { fetches++; return response(fixture()); }
  }));
  for (const invalid of [undefined, '', '2026-09-31T12:00:01Z', '2026-10-01', '2026-10-01T12:00:00Z']) {
    const tolls = provider(invalid, () => true);
    assert.equal(tolls.capabilities().configured, false);
    assert.equal((await tolls.query(query)).status, 'disabled');
  }
  assert.equal(admissions, 0);
  const tolls = provider(deadline, () => true);
  assert.equal((await tolls.query(query)).status, 'ready');
  clock = Date.parse(deadline);
  assert.equal((await tolls.query(query)).status, 'disabled');
  assert.equal(tolls.capabilities().configured, false);
  clock = at;
  const delayed = provider(deadline, () => { clock = Date.parse(deadline); return true; });
  assert.equal((await delayed.query(query)).status, 'disabled');
  assert.equal(fetches, 1);
});
