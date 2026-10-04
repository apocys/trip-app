import test from 'node:test';
import assert from 'node:assert/strict';
import { createFuelProvider, FUEL_ENDPOINT } from '../server/fuel.mjs';

const point = (lon = 2.2945, lat = 48.8584, radiusKm = 5) => ({ coordinates: [lon, lat], radiusKm });
const response = (records = [], total = records.length) => new Response(JSON.stringify({ total_count: total, results: records }));
const station = (id, price, geom = { lon: 2.2945, lat: 48.8584 }) => ({ id, geom, e10_prix: price, e10_maj: '2026-10-01T07:00:00Z' });

test('point fuel queries preserve exact longitude-first radius context and bound returned price sorting', async () => {
  const requests = [];
  const records = Array.from({ length: 25 }, (_, i) => station(i, 2.228 + i / 1000));
  records[0].e10_prix = 2.333; records[1].geom = { lon: 181, lat: 48 };
  records[2].geom = { lon: '2', lat: 48 }; records[3].geom = { lon: 2, lat: Infinity };
  const provider = createFuelProvider({ now: () => Date.parse('2026-10-01T08:00:00Z'), fetchImpl: async (url, options) => { requests.push({ url: new URL(url), options }); return response(records, 37); } });
  const result = await provider.query(point(2.294512345678, 48.858412345678, 1.5), 'E10');
  assert.equal(result.status, 'ready'); assert.equal(result.city, null); assert.equal(result.searchMode, 'coordinates');
  assert.deepEqual(result.coordinates, [2.294512345678, 48.858412345678]); assert.equal(result.radiusKm, 1.5);
  assert.equal(result.stations.length, 20); assert.equal(result.totalReportedMatches, 37); assert.equal(result.truncated, true);
  assert.equal(result.scope, 'selected-radius'); assert.equal(result.sortScope, 'returned-stations-only'); assert.equal(result.routeReachability, 'unknown');
  assert.equal(result.stations[0].priceMilliEurosPerLitre, 2229); assert.equal(result.stations.at(-1).pricePerLitre, 2.333);
  for (const id of [1, 2, 3]) assert.equal(result.stations.find(item => item.id === `fr-fuel-${id}`).coordinates, null);
  assert.equal(requests[0].url.origin, new URL(FUEL_ENDPOINT).origin);
  assert.equal(requests[0].url.searchParams.get('where'), "within_distance(geom, geom'POINT(2.294512345678 48.858412345678)', 1.5km) and e10_prix is not null");
  assert.equal(requests[0].url.searchParams.get('limit'), '20'); assert.equal(requests[0].url.searchParams.get('order_by'), 'e10_prix ASC');
  assert.equal(requests[0].options.redirect, 'error'); assert.ok(requests[0].options.signal instanceof AbortSignal);
});

test('fuel cache isolates point, radius, grade and city contexts and re-evaluates cached report freshness', async () => {
  let clock = Date.parse('2026-10-01T08:00:00Z'); const requests = [];
  const provider = createFuelProvider({ now: () => clock, cacheMs: 48 * 3600000, fetchImpl: async url => { requests.push(url); return response([station(1, 2.228)]); } });
  const original = await provider.query(point(), 'E10');
  assert.equal(original.stations[0].freshness, 'reported-within-24h');
  clock += 24 * 3600000;
  const cached = await provider.query(point(), 'E10');
  assert.equal(cached.fromCache, true); assert.equal(cached.stations[0].freshness, 'older-than-24h');
  assert.equal(cached.fetchedAt, original.fetchedAt);
  await provider.query(point(2.2946), 'E10'); await provider.query(point(2.2945, 48.8584, 6), 'E10');
  await provider.query(point(), 'Gazole'); await provider.query('lyon', 'E10');
  assert.equal(requests.length, 5);
});

test('fuel stale fallback cannot transfer a station or search label to another point or radius', async () => {
  let clock = 0, unavailable = false;
  const provider = createFuelProvider({ now: () => clock, cacheMs: 1, fetchImpl: async () => { if (unavailable) throw new Error('secret-provider-token'); return response([station(1, 2.228)]); } });
  const requested = point(); await provider.query(requested, 'E10'); clock = 2; unavailable = true;
  const stale = await provider.query(point(), 'E10'); assert.equal(stale.status, 'stale-cache'); assert.deepEqual(stale.coordinates, requested.coordinates);
  for (const input of [point(2.3), point(2.2945, 48.8584, 6), 'lyon']) {
    const other = await provider.query(input, 'E10'); assert.equal(other.status, 'unavailable'); assert.deepEqual(other.stations, []);
    assert.ok(!JSON.stringify(other).includes('secret-provider'));
  }
});

test('fuel cache evicts least recently used entries rather than growing without bound', async () => {
  const requests = [];
  const provider = createFuelProvider({ cacheLimit: 2, fetchImpl: async url => { requests.push(url); return response([station(1, 2.228)]); } });
  await provider.query(point(1), 'E10'); await provider.query(point(2), 'E10');
  assert.equal((await provider.query(point(1), 'E10')).fromCache, true);
  await provider.query(point(3), 'E10'); assert.equal((await provider.query(point(1), 'E10')).fromCache, true);
  assert.equal((await provider.query(point(2), 'E10')).fromCache, false); assert.equal(requests.length, 4);
});

test('fuel provider coalesces identical pending points but allows at most three distinct upstream requests', {timeout:3000}, async () => {
  const releases = []; let notifyStart = () => {};
  const provider = createFuelProvider({ fetchImpl: async () => new Promise(resolve => { releases.push(() => resolve(response([station(1, 2.228)]))); notifyStart(); }) });
  const a = provider.query(point(1), 'E10'), duplicate = provider.query(point(1), 'E10');
  const b = provider.query(point(2), 'E10'), c = provider.query(point(3), 'E10');
  const busy = await provider.query(point(4), 'E10'); assert.equal(busy.status, 'unavailable'); assert.match(busy.message, /busy/);
  assert.equal(releases.length, 3); releases.forEach(release => release());
  const [first, same, second, third] = await Promise.all([a, duplicate, b, c]);
  assert.deepEqual(first, same); assert.deepEqual(second.coordinates, [2, 48.8584]); assert.deepEqual(third.coordinates, [3, 48.8584]);
  const started = new Promise(resolve => { notifyStart = resolve; });
  const next = provider.query(point(4), 'E10'); await started; assert.equal(releases.length, 4); releases[3](); assert.equal((await next).status, 'ready');
});

test('fuel streamed byte cap stops oversized UTF-8 bodies without waiting for response.text or the end of the stream', async () => {
  let cancelled = false, chunks = 0;
  const provider = createFuelProvider({ fetchImpl: async () => new Response(new ReadableStream({
    pull(controller) { chunks++; controller.enqueue(new TextEncoder().encode('é'.repeat(70000))); },
    cancel() { cancelled = true; },
  })) });
  const result = await provider.query(point(), 'E10');
  assert.equal(result.status, 'unavailable'); assert.equal(cancelled, true); assert.ok(chunks <= 3, `bounded chunks: ${chunks}`); assert.deepEqual(result.stations, []);
});

test('fuel total timeout cancels a stalled body and frees its slot only after the reader drains', async () => {
  let cancelled = 0, signal;
  const provider = createFuelProvider({ timeoutMs: 15, fetchImpl: async (_url, options) => {
    signal = options.signal;
    return new Response(new ReadableStream({ start() {}, cancel() { cancelled++; } }));
  } });
  const result = await provider.query(point(), 'E10'); assert.equal(result.status, 'unavailable'); assert.equal(signal.aborted, true); assert.equal(cancelled, 1);
  const draining = await provider.query(point(), 'E10'); assert.equal(draining.status, 'unavailable'); assert.match(draining.message, /busy/); assert.equal(cancelled, 1);
  // Reader cancellation settles its outstanding read asynchronously; capacity stays occupied until then.
  await new Promise(resolve => setImmediate(resolve));
  const retry = await provider.query(point(), 'E10'); assert.equal(retry.status, 'unavailable'); assert.equal(cancelled, 2);
});

test('fuel rejects advertised oversize, invalid JSON, malformed payloads and provider errors safely', async () => {
  for (const getResponse of [() => new Response('{}', { headers: { 'content-length': '262145' } }), () => new Response('{broken'), () => new Response('null'), () => new Response('{"results":{}}'), () => new Response('secret', { status: 500 })]) {
    const provider = createFuelProvider({ fetchImpl: async () => getResponse() }); const result = await provider.query(point(), 'E10');
    assert.equal(result.status, 'unavailable'); assert.equal(result.fetchedAt, null); assert.ok(!JSON.stringify(result).includes('secret'));
  }
});

test('fuel provider rejects unsupported internal search inputs without invoking the fixed upstream', async () => {
  let calls = 0;
  const provider = createFuelProvider({ fetchImpl: async () => { calls++; return response(); } });
  for (const search of ['other', null, { coordinates: [2, 48], radiusKm: 0 }, { coordinates: [2, 91], radiusKm: 5 }, { coordinates: ['2', 48], radiusKm: 5 }, { coordinates: [2, 48], radiusKm: 5, url: 'http://localhost' }]) await assert.rejects(provider.query(search, 'E10'), /invalid-fuel-search/);
  await assert.rejects(provider.query(point(), 'kerosene'), /invalid-fuel-search/); assert.equal(calls, 0);
});

test('fuel cancels a late response body after the total request timeout', async () => {
  let release, cancelled = false;
  const provider = createFuelProvider({ timeoutMs: 15, fetchImpl: async () => new Promise(resolve => { release = resolve; }) });
  assert.equal((await provider.query(point(), 'E10')).status, 'unavailable');
  release(new Response(new ReadableStream({ start() {}, cancel() { cancelled = true; } })));
  await new Promise(resolve => setImmediate(resolve)); assert.equal(cancelled, true);
});

test('fuel unknown or contradictory provider totals remain unknown rather than claiming a complete result', async () => {
  for (const total_count of [undefined, -1, 0, 1.5, '1']) {
    const provider = createFuelProvider({ fetchImpl: async () => new Response(JSON.stringify({ total_count, results: [station(1, 2.228)] })) });
    const data = await provider.query(point(), 'E10'); assert.equal(data.status, 'ready'); assert.equal(data.totalReportedMatches, null); assert.equal(data.truncated, null);
  }
  const complete = createFuelProvider({ fetchImpl: async () => response([station(1, 2.228)]) });
  assert.equal((await complete.query(point(), 'E10')).truncated, false);
});
