import test from 'node:test';
import assert from 'node:assert/strict';
import { createMotorwayAreasProvider, validateMotorwayAreasQuery } from '../server/motorway-areas.mjs';
import { RESTAURANT_ENDPOINT } from '../server/restaurants.mjs';

const request = { coordinates: [4.8377, 46.9617], radiusMeters: 15000 };
const element = (id, tags, coordinates = request.coordinates) => ({ type: 'node', id, lon: coordinates[0], lat: coordinates[1], tags });
const area = (id = 1, tags = {}, coordinates) => element(id, { name: 'Aire du déjeuner', highway: 'services', ...tags }, coordinates);
const food = (id = 2, tags = {}, coordinates) => element(id, { name: 'Cuisine verte', amenity: 'restaurant', ...tags }, coordinates);
const count = rows => ({ type: 'count', id: 0, tags: { nodes: String(rows.filter(row => row.type === 'node').length), ways: String(rows.filter(row => row.type === 'way').length), relations: String(rows.filter(row => row.type === 'relation').length), total: String(rows.length) } });
const payload = (areas = [area()], venues = [food()]) => ({ elements: [...areas, count(areas), ...venues, count(venues)] });
const provider = options => createMotorwayAreasProvider({ env: {}, lanes: {}, now: () => Date.parse('2026-10-06T12:00:00Z'), fetchImpl: async () => Response.json(payload()), ...options });

test('France restaurant catalogue selection cannot redirect motorway QL to a records API', async () => {
 let seen;
 const source=provider({env:{TRIP_RESTAURANT_FORMAT:'ods-france'},fetchImpl:async(url,init)=>{seen={url,init};return Response.json(payload());}});
 assert.equal((await source.query(request)).status,'ready');
 assert.equal(seen.url,RESTAURANT_ENDPOINT);
 assert.equal(seen.init.method,'POST');
 assert.match(new URLSearchParams(seen.init.body).get('data'),/out body center/);
});

test('motorway input rejects extra keys, getters, sparse arrays and variable radii before fetching', async () => {
  assert.deepEqual(validateMotorwayAreasQuery(request), request);
  let calls = 0;
  const source = provider({ fetchImpl: async () => { calls++; return Response.json(payload()); } });
  const getter = { radiusMeters: 15000 }; Object.defineProperty(getter, 'coordinates', { get() { throw Error('getter must not run'); }, enumerable: true });
  for (const value of [null, [], {}, getter, { ...request, radiusMeters: 5000 }, { ...request, radiusMeters: '15000' }, { ...request, endpoint: 'https://evil.example/' },
    { ...request, coordinates: [180.1, 0] }, { ...request, coordinates: ['4', 46] }, { ...request, coordinates: [NaN, 46] }, { ...request, coordinates: new Array(2) }]) {
    await assert.rejects(source.query(value));
  }
  assert.equal(calls, 0);
});

test('development uses code-owned query with bounded area-centered food, explicit reported evidence and unknown access', async () => {
  let seen;
  const source = provider({ fetchImpl: async (url, init) => {
    seen = { url, init }; return Response.json(payload([area(1, { name: ' \u202eAire\u0000 ', phone: '+33 (3) 80 26 32 32', website: 'https://aire.example/', opening_hours: '24/7' })],
      [food(2, { 'diet:vegetarian': 'yes', 'diet:vegan': 'only', website: 'https://food.example/menu', opening_hours: 'Mo-Su 11:00-22:00' }), food(3, { 'diet:vegetarian': 'maybe', 'diet:vegan': 'true' }), food(4, {}, [4.85, 46.9617])]));
  } });
  const result = await source.query(request);
  assert.equal(seen.url, RESTAURANT_ENDPOINT); assert.equal(seen.init.method, 'POST'); assert.equal(seen.init.redirect, 'error');
  const query = new URLSearchParams(seen.init.body).get('data');
  assert.match(query, /around:15000,46\.9617,4\.8377/); assert.match(query, /nwr\(around\.areas:500\)/);
  assert.match(query, /out body center 20/); assert.match(query, /out body center 120/);
  assert.equal(result.status, 'ready'); assert.equal(result.dataMode, 'reported-motorway-areas'); assert.equal(result.coverage, 'limited');
  assert.equal(result.expiresAt, '2026-10-06T12:15:00.000Z'); assert.match(result.source.attribution, /ODbL/);
  const candidate = result.candidates[0];
  assert.equal(candidate.name, 'Aire'); assert.equal(candidate.phone, '+33380263232'); assert.equal(candidate.sourceUrl, 'https://www.openstreetmap.org/node/1');
  assert.equal(candidate.nearbyFood.length, 2); assert.deepEqual(candidate.nearbyFood[0].reportedDiet, { vegetarian: 'yes', vegan: 'only' });
  assert.deepEqual(candidate.nearbyFood[1].reportedDiet, { vegetarian: null, vegan: null });
  for (const venue of [candidate, ...candidate.nearbyFood]) {
    assert.equal(venue.rating, null); assert.equal(venue.mealPriceCents, null); assert.equal(venue.openingStatus, 'unknown');
    assert.equal(venue.dietarySuitability, 'unknown'); assert.equal(venue.entranceVerified, false); assert.equal(venue.carriagewayVerified, false);
  }
  assert.equal(candidate.nearbyFood[0].proximityOnly, true);
});

test('production cannot activate this reference slice, redirects are rejected and private business links discarded', async () => {
  let calls = 0;
  const production = provider({ env: { NODE_ENV: 'production', TRIP_RESTAURANT_ENDPOINT: 'https://owned.example/interpreter', TRIP_RESTAURANTS_ENABLED: 'true', TRIP_RESTAURANT_SOURCE_APPROVED: 'true' }, fetchImpl: async () => { calls++; return Response.json(payload()); } });
  assert.equal((await production.query(request)).status, 'disabled'); assert.equal(production.capabilities().productionReady, false); assert.equal(calls, 0);
  assert.throws(() => provider({ env: { NODE_ENV: 'production', TRIP_RESTAURANT_ENDPOINT: RESTAURANT_ENDPOINT } }));
  for (const link of ['http://food.example/', 'https://127.0.0.1/', 'https://secret.internal/', 'https://name:password@food.example/', 'javascript:alert(1)']) {
    const result = await provider({ fetchImpl: async () => Response.json(payload([area(1, { website: link, phone: '0890000000' })])) }).query(request);
    assert.equal(result.candidates[0].website, null); assert.equal(result.candidates[0].phone, null);
  }
  assert.equal((await provider({ fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'https://secret.internal/' } }) }).query(request)).status, 'unavailable');
});

test('source count markers prevent silent truncation, malformed framing and excessive payloads are rejected', async () => {
  const truncated = payload(Array.from({ length: 20 }, (_, index) => area(index + 1)), []);
  truncated.elements[20].tags.nodes = '25'; truncated.elements[20].tags.total = '25';
  const result = await provider({ fetchImpl: async () => Response.json(truncated) }).query(request);
  assert.equal(result.status, 'ready'); assert.equal(result.candidates.length, 20); assert.equal(result.truncated, true);
  for (const value of [{ elements: [area()] }, { ...payload(), remark: 'runtime error' }, payload([area(), area()], []), { elements: Array.from({ length: 201 }, () => area()) }]) {
    assert.equal((await provider({ fetchImpl: async () => Response.json(value) }).query(request)).status, 'unavailable');
  }
  assert.equal((await provider({ fetchImpl: async () => new Response(' '.repeat(131073)) }).query(request)).status, 'unavailable');
});

test('cache retains original timestamps and source isolation, cold requests pace and failed attempts spend daily budget', async () => {
  let clock = Date.parse('2026-10-06T12:00:00Z'), calls = 0;
  const source = provider({ now: () => clock, fetchImpl: async () => { calls++; return Response.json(payload()); } });
  const first = await source.query(request); first.candidates[0].name = 'changed';
  clock += 1000; const cached = await source.query(request);
  assert.equal(cached.fromCache, true); assert.equal(cached.candidates[0].name, 'Aire du déjeuner'); assert.equal(cached.fetchedAt, first.fetchedAt); assert.equal(calls, 1);
  assert.equal((await source.query({ ...request, coordinates: [4.8378, 46.9617] })).status, 'busy'); assert.equal(calls, 1);
  clock += 899001; assert.equal((await source.query(request)).fromCache, false); assert.equal(calls, 2);
  const failing = provider({ now: () => clock, fetchImpl: async () => { calls++; throw Error('offline'); } });
  for (let index = 0; index < 20; index++) { assert.equal((await failing.query(request)).status, 'unavailable'); clock += 2000; }
  const before = calls; assert.equal((await failing.query(request)).status, 'budget-exhausted'); assert.equal(calls, before);
});

test('concurrent identical searches share one fetch and distinct searches do not queue', async () => {
  let release, calls = 0;
  const pending = new Promise(resolve => { release = resolve; });
  const source = provider({ fetchImpl: async () => { calls++; await pending; return Response.json(payload()); } });
  const first = source.query(request), second = source.query(request);
  assert.equal((await source.query({ ...request, coordinates: [4.8378, 46.9617] })).status, 'busy');
  release(); const results = await Promise.all([first, second]); assert.equal(calls, 1); assert.ok(results.every(row => row.status === 'ready'));
});

test('cancelled request cannot publish late source data or populate its cache', async () => {
  let release, dispatched, calls = 0, clock = Date.parse('2026-10-06T12:00:00Z');
  const held = new Promise(resolve => { release = resolve; }), started = new Promise(resolve => { dispatched = resolve; }), controller = new AbortController();
  const source = provider({ now: () => clock, fetchImpl: async () => { calls++; if (calls === 1) { dispatched(); await held; } return Response.json(payload()); } });
  const query = source.query(request, { signal: controller.signal });
  await started; controller.abort(); await assert.rejects(query, /abort/i); release();
  await new Promise(resolve => setImmediate(resolve)); clock += 2000;
  const fresh = await source.query(request); assert.equal(fresh.status, 'ready'); assert.equal(fresh.fromCache, false); assert.equal(calls, 2);
});


test('area and nearby food addresses contain only their own reported OSM address tags', async () => {
  const result = await provider({fetchImpl: async () => Response.json(payload(
    [area(1, {'addr:housenumber':'12', 'addr:street':'Rue Test', 'addr:postcode':'75000', 'addr:city':'Ville Test'})],
    [food(2, {'addr:full':'Reported food address'}), food(3)]
  ))}).query(request);
  assert.equal(result.candidates[0].address, '12 Rue Test, 75000 Ville Test');
  assert.equal(result.candidates[0].nearbyFood[0].address, 'Reported food address');
  assert.equal(result.candidates[0].nearbyFood[1].address, null);
  assert.equal((await provider().query(request)).candidates[0].address, null);
});
