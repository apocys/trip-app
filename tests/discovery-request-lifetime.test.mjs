import test from 'node:test';
import assert from 'node:assert/strict';
import {createFuelProvider} from '../server/fuel.mjs';
import {createChargingProvider, createDynamicChargingProvider} from '../server/charging.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';

const coordinates = [2.35, 48.85];
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};
const cancelled = promise => assert.rejects(promise, {name: 'AbortError'});
const adapters = [
  ['fuel', fetchImpl => {const provider = createFuelProvider({fetchImpl}); return options => provider.query({coordinates, radiusKm: 5}, 'E10', options);}, () => Response.json({results: []})],
  ['charging', fetchImpl => {const provider = createChargingProvider({fetchImpl, minimumIntervalMs: 0, dynamicEnabled: false}); return options => provider.query({coordinates}, options);}, () => Response.json({results: []})],
  ['restaurant', fetchImpl => {const provider = createRestaurantProvider({env: {}, fetchImpl, lanes: {}}); return options => provider.query({coordinates}, options);}, () => Response.json({elements: []})],
];
for (const [name, create, response] of adapters) {
  test(`${name}: pre-aborted or invalid evidence cannot dispatch discovery`, async () => {
    let calls = 0; const query = create(async () => {calls++; return response();});
    const controller = new AbortController(); controller.abort();
    await cancelled(query({signal: controller.signal}));
    const invalid = new Error('Expired TEST ONLY authority');
    await assert.rejects(query({check: () => {throw invalid;}}), error => error === invalid);
    assert.equal(calls, 0);
  });
  test(`${name}: cancelling one coalesced consumer preserves the active consumer`, async () => {
    const held = deferred(); let signal, calls = 0;
    const query = create(async (_url, init) => {calls++; signal = init.signal; return held.promise;});
    const controller = new AbortController(); const first = query({signal: controller.signal}), rejection = cancelled(first);
    const other = query(); await tick(); controller.abort(); await rejection;
    assert.equal(signal.aborted, false); held.resolve(response());
    assert.ok(['no-data', 'ready'].includes((await other).status)); assert.equal(calls, 1);
    assert.equal((await query()).fromCache, true);
  });
  test(`${name}: all-cancelled late supplier responses are drained without cache publication`, async () => {
    const held = deferred(); let signal, calls = 0;
    const query = create(async (_url, init) => {calls++; signal = init.signal; return calls === 1 ? held.promise : response();});
    const controller = new AbortController(); const result = query({signal: controller.signal}), rejection = cancelled(result);
    await tick(); controller.abort(); await rejection; assert.equal(signal.aborted, true);
    assert.ok(['busy', 'unavailable'].includes((await query()).status)); assert.equal(calls, 1);
    held.resolve(response()); await tick(); await tick();
    // Pacing remains conservative after cancellation; the cancelled reply itself cannot enter cache.
    const next = await query(); assert.notEqual(next.fromCache, true);
  });
}

test('restaurant: cancellation during persistent reservation spends it but cannot start fetch', async () => {
  const held = deferred(); let reservations = 0, calls = 0, admissions = 0, commits = 0, releases = 0, permitPending = 0, physicalDrain, drained = false;
  const principal = 'TEST ONLY cancelled restaurant caller';
  const allowance = {check() {}, trackDrain(promise) {physicalDrain = promise;}, admit(provider) {
    assert.equal(provider, 'restaurants'); admissions++; permitPending++;
    return {commit() {assert.equal(permitPending, 1); permitPending--; commits++;}, release() {permitPending--; releases++;}};
  }};
  const lanes = {};
  const provider = createRestaurantProvider({env: {NODE_ENV: 'production', TRIP_RESTAURANT_ENDPOINT: 'https://test-only.example/interpreter', TRIP_RESTAURANTS_ENABLED: 'true', TRIP_RESTAURANT_SOURCE_APPROVED: 'true'},
    lanes, budget: {reserve: async (provider, options) => {assert.equal(provider, 'restaurants'); assert.equal(options.principal, principal); reservations++; return held.promise;}}, fetchImpl: async () => {calls++; return Response.json({elements: []});}});
  const controller = new AbortController(); const result = provider.query({coordinates}, {signal: controller.signal, allowance, principal}), rejection = cancelled(result);
  physicalDrain.then(() => {drained = true;});
  await tick(); assert.equal(reservations, 1); assert.equal(admissions, 1); assert.equal(permitPending, 1);
  controller.abort(); await rejection;
  assert.equal(lanes.active, true); assert.equal(lanes.pending.size, 1); assert.equal(drained, false); assert.equal(commits, 0); assert.equal(releases, 0);
  held.resolve(true); await physicalDrain;
  // The durable admission consumes its captured plan permit even though no discovery dispatch follows.
  assert.equal(commits, 1); assert.equal(permitPending, 0); assert.equal(releases, 0); assert.equal(reservations, 1); assert.equal(admissions, 1);
  assert.equal(lanes.active, false); assert.equal(lanes.pending.size, 0); assert.equal(drained, true); assert.equal(calls, 0); assert.equal(lanes.cache.size, 0);
  // Process-local request/response limits count admitted discovery dispatches, separately from paid reservations.
  assert.equal(lanes.requests, 0); assert.equal(lanes.bytes, 0);
});

test('dynamic charging: independent searches share a national feed while one cancels', async () => {
  const held = deferred(); let signal, calls = 0;
  const provider = createDynamicChargingProvider({fetchImpl: async (_url, init) => {calls++; signal = init.signal; return held.promise;}});
  const controller = new AbortController(); const first = provider.query({signal: controller.signal}), rejection = cancelled(first);
  const other = provider.query(); await tick(); controller.abort(); await rejection; assert.equal(signal.aborted, false);
  held.resolve(new Response('id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage\nFRTEST01,en_service,libre,2026-10-04T12:00:00Z\n'));
  assert.equal((await other).status, 'ready'); assert.equal(calls, 1); assert.equal((await provider.query()).status, 'cached');
});

for (const [name, create, response] of adapters) {
  test(`${name}: a supplier reply rechecks each consumer's evidence without poisoning other consumers`, async () => {
    const held = deferred(); let valid = true, signal;
    const query = create(async (_url, init) => {signal = init.signal; return held.promise;});
    const invalid = new Error('Expired TEST ONLY evidence');
    const first = query({check: () => {if (!valid) throw invalid;}});
    const rejection = assert.rejects(first, error => error === invalid);
    const other = query(); await tick(); valid = false; held.resolve(response());
    await rejection; assert.equal(signal.aborted, false); assert.equal((await other).status, 'no-data');
    assert.equal((await query()).fromCache, true);
  });
  test(`${name}: cancellation interrupts a stalled response body and cannot cache its fragments`, async () => {
    let bodyCancelled = false, dispatched = false;
    const query = create(async () => {dispatched = true; return new Response(new ReadableStream({start() {}, cancel() {bodyCancelled = true;}}));});
    const controller = new AbortController(); const first = query({signal: controller.signal}), rejection = cancelled(first);
    await tick(); assert.equal(dispatched, true); controller.abort(); await rejection;
    await tick(); assert.equal(bodyCancelled, true); await cancelled(query({signal: AbortSignal.abort()}));
  });
}

test('dynamic charging: abandoning the last consumer cancels a late CSV and cannot refill national cache', async () => {
  const held = deferred(); let signal, bodyCancelled = false, calls = 0, clock = 0;
  const provider = createDynamicChargingProvider({now: () => clock, fetchImpl: async (_url, init) => {calls++; signal = init.signal; return calls === 1 ? held.promise : new Response('id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage\nFRTEST01,en_service,libre,2026-10-04T12:00:00Z\n');}});
  const controller = new AbortController(); const result = provider.query({signal: controller.signal}), rejection = cancelled(result);
  await tick(); controller.abort(); await rejection; assert.equal(signal.aborted, true);
  assert.equal((await provider.query()).status, 'unavailable'); assert.equal(calls, 1);
  held.resolve(new Response(new ReadableStream({start() {}, cancel() {bodyCancelled = true;}})));
  await tick(); await tick(); assert.equal(bodyCancelled, true);
  assert.equal((await provider.query()).status, 'unavailable'); clock = 300000;
  // After cooldown a new lookup is allowed; the abandoned reply never became cached evidence.
  assert.equal((await provider.query()).status, 'ready'); assert.equal(calls, 2);
});

test('charging: same-turn distinct searches cannot bypass supplier pacing', async () => {
  const held = deferred(); let calls = 0;
  const provider = createChargingProvider({now: () => 10000, dynamicEnabled: false, fetchImpl: async () => {calls++; return held.promise;}});
  const first = provider.query({coordinates});
  const second = provider.query({coordinates: [2.36, 48.85]});
  await tick(); assert.equal(calls, 1); assert.equal((await second).status, 'busy');
  held.resolve(Response.json({results: []})); assert.equal((await first).status, 'no-data');
});
