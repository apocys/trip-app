import test from 'node:test';
import assert from 'node:assert/strict';
import { createRestaurantProvider, restaurantConfiguration, validateRestaurantQuery, RESTAURANT_ENDPOINT } from '../server/restaurants.mjs';

const request = { coordinates: [2.35, 48.85], radiusMeters: 1000 };
const node = (id = 1, tags = {}, coordinates = request.coordinates) => ({ type: 'node', id, lon: coordinates[0], lat: coordinates[1], tags: { amenity: 'restaurant', name: 'Le déjeuner', ...tags } });
const payload = elements => ({ elements, osm3s: { timestamp_osm_base: '2026-10-03T12:00:00Z' } });
const provider = options => createRestaurantProvider({ env: {}, lanes: {}, fetchImpl: async () => Response.json(payload([node()])), ...options });

test('restaurant requests strictly whitelist finite points and fixed radii', () => {
  assert.deepEqual(validateRestaurantQuery({ coordinates: request.coordinates }), request);
  for (const value of [null, [], { ...request, url: 'https://secret.example' }, { ...request, radiusMeters: '1000' }, { ...request, radiusMeters: 999 },
    { coordinates: [181, 0] }, { coordinates: ['2', 48] }, { coordinates: [NaN, 48] }, { coordinates: [2, 48, 0] }]) assert.throws(() => validateRestaurantQuery(value));
});

test('development default and explicitly approved production source have separate guards', () => {
  assert.equal(restaurantConfiguration({}).endpoint, RESTAURANT_ENDPOINT);
  assert.equal(restaurantConfiguration({}).enabled, true);
  assert.equal(restaurantConfiguration({ TRIP_RESTAURANTS_ENABLED: 'false' }).enabled, false);
  assert.equal(restaurantConfiguration({ NODE_ENV: 'production' }).enabled, false);
  const env = { NODE_ENV: 'production', TRIP_RESTAURANT_ENDPOINT: 'https://restaurant.example/interpreter', TRIP_RESTAURANTS_ENABLED: 'true', TRIP_RESTAURANT_SOURCE_APPROVED: 'true' };
  assert.equal(restaurantConfiguration(env).enabled, true);
  assert.equal(restaurantConfiguration({ ...env, TRIP_RESTAURANT_SOURCE_APPROVED: 'false' }).enabled, false);
  assert.equal(restaurantConfiguration({ ...env, TRIP_RESTAURANTS_ENABLED: 'false' }).enabled, false);
  for (const host of ['overpass-api.de', 'lz4.overpass-api.de', 'overpass.kumi.systems', 'overpass.private.coffee']) {
    assert.throws(() => restaurantConfiguration({ ...env, TRIP_RESTAURANT_ENDPOINT: `https://${host}/api/interpreter` }));
  }
  const capabilities = provider({ env }).capabilities();
  assert.equal(capabilities.mode, 'configured'); assert.equal(capabilities.processLocalLimits, true);
  assert.equal(capabilities.maxDailyRequests, 40); assert.equal(capabilities.maxDailyResponseBytes, 5000000);
  assert.equal(capabilities.minimumIntervalMs, 2000); assert.equal(capabilities.prices, false);
});

test('operator endpoint rejects credentials, parameters, private/IP-looking hosts and HTTP', () => {
  for (const endpoint of ['http://restaurant.example/api', 'https://name:secret@restaurant.example/api', 'https://restaurant.example/api?q=1', 'https://restaurant.example/api#secret',
    'https://localhost/api', 'https://sub.localhost/api', 'https://foo.local/api', 'https://foo.internal/api', 'https://127.0.0.1/api', 'https://192.168.1.1/api',
    'https://[::1]/api', 'https://2130706433/api', 'https://0x7f000001/api', 'https://service/api', 'not a URL']) {
    assert.throws(() => restaurantConfiguration({ TRIP_RESTAURANT_ENDPOINT: endpoint }), endpoint);
  }
});

test('bounded fixed Overpass POST preserves mapped points and explicit unknowns', async () => {
  let upstream, init;
  const source = provider({ now: () => Date.parse('2026-10-03T13:00:00Z'), fetchImpl: async (url, options) => { upstream = url; init = options; return Response.json(payload([
    node(1, { 'addr:housenumber': '12', 'addr:street': 'Rue de Paris', 'addr:postcode': '75001', 'addr:city': 'Paris', cuisine: 'pizza;italian', opening_hours: 'Mo-Su 12:00-22:00', phone: '+33 (1) 23 45 67 89', website: 'https://restaurant.example/menu' }),
    { type: 'way', id: 2, center: { lon: 2.3501, lat: 48.85 }, tags: { amenity: 'cafe', name: 'Café' } }
  ])); } });
  const result = await source.query(request);
  assert.equal(upstream, RESTAURANT_ENDPOINT); assert.equal(init.method, 'POST'); assert.equal(init.redirect, 'error'); assert.match(init.headers['user-agent'], /Miloroute.*github/);
  assert.match(new URLSearchParams(init.body).get('data'), /nwr\["amenity".*around:1000,48\.85,2\.35.*out body center 80/);
  assert.equal(result.status, 'ready'); assert.equal(result.dataMode, 'reported-places'); assert.equal(result.coverage, 'limited');
  assert.equal(result.osmBaseAt, '2026-10-03T12:00:00Z'); assert.match(result.source.attribution, /ODbL/);
  const first = result.candidates[0];
  assert.equal(first.pointBasis, 'mapped-node'); assert.equal(first.address, '12 Rue de Paris, 75001 Paris'); assert.equal(first.phone, '+33123456789');
  assert.equal(first.website, 'https://restaurant.example/menu'); assert.equal(first.sourceUrl, 'https://www.openstreetmap.org/node/1');
  assert.equal(first.openingHours, 'Mo-Su 12:00-22:00'); assert.equal(first.openingStatus, 'unknown'); assert.equal(first.dietarySuitability, 'unknown');
  assert.equal(first.entranceVerified, false); assert.equal(first.rating, null); assert.equal(first.costCents, null);
  assert.equal(result.candidates[1].pointBasis, 'geometry-center');
});

test('source data sanitization never converts hours/cuisine/diet tags to verified claims', async () => {
  const result = await provider({ fetchImpl: async () => Response.json(payload([node(1, { name: ' \u202eName\u0000 ', cuisine: 'vegan', 'diet:vegan': 'yes', opening_hours: '24/7',
    'contact:phone': '+33 1 23 45 67 89; +33 2 22 22 22 22', phone: '0123456789', website: 'javascript:alert(1)', 'contact:website': 'https://user:password@restaurant.example' })])) }).query(request);
  const candidate = result.candidates[0];
  assert.equal(candidate.name, 'Name'); assert.equal(candidate.phone, null); assert.equal(candidate.website, null);
  assert.equal(candidate.dietarySuitability, 'unknown'); assert.equal(candidate.openingStatus, 'unknown');
  for (const website of ['https://127.0.0.1/', 'https://secret.local/', 'http://restaurant.example/']) {
    const value = await provider({ fetchImpl: async () => Response.json(payload([node(1, { website })])) }).query(request);
    assert.equal(value.candidates[0].website, null);
  }
});

test('invalid identities/geometry/outside-radius/unnamed data are omitted, duplicate source IDs once', async () => {
  const elements = [node(), node(), node(-1), node(Number.MAX_SAFE_INTEGER + 1), node(3, { name: '' }), node(4, {}, [3, 49]), node(5, {}, ['2', 48]),
    { ...node(6), type: 'area' }, { ...node(7), tags: { amenity: 'hotel', name: 'Hotel' } }, { type: 'way', id: 8, tags: { amenity: 'restaurant', name: 'No center' } }];
  const result = await provider({ fetchImpl: async () => Response.json(payload(elements)) }).query(request);
  assert.equal(result.candidates.length, 1);
  const none = await provider({ fetchImpl: async () => Response.json(payload([node(4, {}, [3, 49])])) }).query(request);
  assert.equal(none.status, 'no-data');
});

test('source caps parse eighty elements, return twelve and mark finite coverage', async () => {
  const elements = Array.from({ length: 81 }, (_, index) => node(index + 1, {}, [2.35 + index * 0.00001, 48.85]));
  const result = await provider({ fetchImpl: async () => Response.json(payload(elements)) }).query(request);
  assert.equal(result.candidates.length, 12); assert.equal(result.truncated, true);
  assert.equal(result.candidates[0].osm.id, 1);
  const timestamp = await provider({ fetchImpl: async () => Response.json({ ...payload([]), osm3s: { timestamp_osm_base: '2026-02-31T12:00:00Z' } }) }).query(request);
  assert.equal(timestamp.osmBaseAt, null);
  const future = await provider({ now: () => Date.parse('2026-10-03T11:00:00Z') }).query(request);
  assert.equal(future.osmBaseAt, null);
});

test('same-key queries deduplicate across instances and distinct queries cannot run concurrently', {timeout:3000}, async () => {
  const lanes = {}; let resolve, calls = 0, time = 10000, notifyStart;
  let started = new Promise(done => { notifyStart = done; });
  const options = { lanes, now: () => time, fetchImpl: async () => { calls++; notifyStart(); return new Promise(done => { resolve = done; }); } };
  const firstProvider = provider(options), secondProvider = provider(options);
  const first = firstProvider.query(request), same = secondProvider.query(request);
  await started;
  assert.equal((await secondProvider.query({ ...request, radiusMeters: 500 })).status, 'busy'); assert.equal(calls, 1);
  resolve(Response.json(payload([node()])));
  const original = await first, duplicate = await same;
  assert.deepEqual(original, duplicate);
  assert.equal((await secondProvider.query({ ...request, radiusMeters: 500 })).status, 'busy');
  time += 2000;
  started = new Promise(done => { notifyStart = done; });
  const later = firstProvider.query({ ...request, radiusMeters: 500 }); await started; resolve(Response.json(payload([node()])));
  assert.equal((await later).status, 'ready'); assert.equal(calls, 2);
});

test('cached source timestamps stay original and callers cannot mutate retained candidates', async () => {
  let time = 10000, calls = 0;
  const source = provider({ now: () => time, fetchImpl: async () => { calls++; return Response.json(payload([node()])); } });
  const first = await source.query(request); first.candidates[0].name = 'changed'; time += 10000;
  const cached = await source.query(request);
  assert.equal(cached.fromCache, true); assert.equal(cached.fetchedAt, first.fetchedAt); assert.equal(cached.candidates[0].name, 'Le déjeuner'); assert.equal(calls, 1);
  time += 900000;
  assert.equal((await source.query(request)).fromCache, false); assert.equal(calls, 2);
  source.clear(); time += 2000;
  await source.query(request); assert.equal(calls, 3);
});

test('daily request and conservative response reservations aggregate process lane and reset next UTC day', async () => {
  const lanes = {}; let time = Date.parse('2026-10-03T12:00:00Z'), calls = 0;
  const options = { lanes, dailyRequestLimit: 2, now: () => time, fetchImpl: async () => { calls++; throw new Error('private upstream detail'); } };
  const source = provider(options), other = provider(options);
  assert.equal((await source.query(request)).status, 'unavailable'); time += 2000;
  assert.equal((await other.query(request)).status, 'unavailable'); time += 2000;
  assert.equal((await source.query(request)).status, 'budget-exhausted'); assert.equal(calls, 2);
  source.clear(); assert.equal((await source.query(request)).status, 'budget-exhausted');
  time += 86400000;
  assert.equal((await source.query(request)).status, 'unavailable'); assert.equal(calls, 3);
  const tiny = provider({ dailyByteLimit: 131071, fetchImpl: async () => { assert.fail('no request when full response cannot be reserved'); } });
  assert.equal((await tiny.query(request)).status, 'budget-exhausted');
  assert.equal(provider({ intervalMs: 1, dailyRequestLimit: 1000 }).capabilities().minimumIntervalMs, 2000);
  assert.equal(provider({ dailyRequestLimit: 1000 }).capabilities().maxDailyRequests, 40);
  assert.equal(provider({ intervalMs: NaN, dailyRequestLimit: NaN }).capabilities().minimumIntervalMs, 2000);
});

test('disabled, HTTP/format/remark failures, oversized headers/streams and timeouts expose no source details', async () => {
  assert.equal((await provider({ env: { NODE_ENV: 'production' }, fetchImpl: async () => { assert.fail('disabled'); } }).query(request)).status, 'disabled');
  for (const fetchImpl of [async () => { throw new Error('secret credential coordinates'); }, async () => new Response('error', { status: 429 }),
    async () => Response.json({ elements: 'not array' }), async () => Response.json({ elements: [], remark: 'runtime limit' }),
    async () => new Response('invalid JSON'), async () => new Response('{}', { headers: { 'content-length': '131073' } }),
    async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(131073)); controller.close(); } }))]) {
    const result = await provider({ fetchImpl }).query(request);
    assert.equal(result.status, 'unavailable'); assert.deepEqual(result.candidates, []); assert.equal(result.fetchedAt, null); assert.doesNotMatch(JSON.stringify(result), /secret|credential|runtime limit/);
  }
  let signal;
  const result = await provider({ timeoutMs: 5, fetchImpl: async (_url, options) => { signal = options.signal; return new Promise(() => {}); } }).query(request);
  assert.equal(result.status, 'unavailable'); assert.equal(signal.aborted, true);
  let cancelled = false;
  const stalledBody = await provider({ timeoutMs: 5, fetchImpl: async () => new Response(new ReadableStream({ cancel() { cancelled = true; } })) }).query(request);
  assert.equal(stalledBody.status, 'unavailable'); assert.equal(cancelled, true);
});

test('expired cache never supplies stale data after provider failure', async () => {
  let time = 10000, failed = false;
  const source = provider({ now: () => time, fetchImpl: async () => { if (failed) throw new Error('unavailable'); return Response.json(payload([node()])); } });
  await source.query(request); time += 900000; failed = true;
  const result = await source.query(request);
  assert.equal(result.status, 'unavailable'); assert.equal(result.fromCache, false); assert.equal(result.fetchedAt, null); assert.deepEqual(result.candidates, []);
});

test('shared cache remains bounded across many distinct requested points', async () => {
  const lanes = {}; let time = Date.parse('2026-10-03T12:00:00Z');
  const source = provider({ lanes, now: () => time });
  for (let index = 0; index < 60; index++) {
    time += index === 30 ? 86400000 : 2000;
    await source.query({ coordinates: [2.35 + index * 0.00001, 48.85] });
  }
  assert.equal(lanes.cache.size, 50);
});
