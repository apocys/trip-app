import test from 'node:test';
import assert from 'node:assert/strict';
import { createHotelProvider, validateHotelQuery, HOTEL_RATES_ENDPOINT, HOTEL_DETAILS_ENDPOINT, HOTEL_DETAILS_SOURCE } from '../server/hotels.mjs';
const at = Date.parse('2026-10-01T12:00:00Z');
const env = { TRIP_HOTELS_ENABLED: 'true', TRIP_LITEAPI_ENV: 'sandbox', TRIP_LITEAPI_KEY: 'sand_test-only-no-real-credential' };
const input = { coordinates: [4.8357, 45.764], radiusKm: 10, checkin: '2026-10-03', checkout: '2026-10-04', adults: 2, children: [], rooms: 1, guestNationality: 'FR' };
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const amount = value => ({ amount: value, currency: 'EUR' });
const rate = (overrides = {}) => ({ name: 'Double room', adultCount: 2, childCount: 0, occupancyNumber: 1, boardName: 'Room only', boardType: 'RO',
  retailRate: { total: [amount(70)], taxesAndFees: null }, cancellationPolicies: { refundableTag: 'RFN', cancelPolicyInfos: [{ cancelTime: '2026-10-02 12:00:00', timezone: 'GMT', amount: 70, currency: 'EUR', type: 'amount' }] }, ...overrides });
const offer = (overrides = {}) => ({ offerId: 'offer-one', offerRetailRate: amount(70), suggestedSellingPrice: amount(80), rates: [rate()], ...overrides });
const payload = (overrides = {}) => ({ sandbox: true, data: [{ hotelId: 'lp-one', roomTypes: [offer()] }], hotels: [{ id: 'lp-one', name: 'Actual provider hotel', address: '1 rue du Centre', main_photo: 'https://static.cupid.travel/hotels/image.jpg' }], ...overrides });
function provider(options = {}) { return createHotelProvider({ env, now: () => at, budget: { reserve: async () => true }, fetchImpl: async () => json(payload()), ...options }); }

test('hotels sends only bounded fixed HTTPS rate search with exact room occupancies and server credentials', async () => {
  let calls = 0; let reserves = 0;
  const p = provider({ budget: { reserve: async kind => { assert.equal(kind, 'hotels'); reserves++; return true; } }, fetchImpl: async (url, options) => {
    calls++; assert.equal(url, HOTEL_RATES_ENDPOINT); assert.equal(options.method, 'POST'); assert.equal(options.redirect, 'error'); assert.ok(options.signal);
    assert.equal(options.headers['X-API-Key'], env.TRIP_LITEAPI_KEY);
    assert.deepEqual(JSON.parse(options.body), { latitude: 45.764, longitude: 4.8357, radius: 10000, checkin: '2026-10-03', checkout: '2026-10-04', currency: 'EUR', guestNationality: 'FR', occupancies: [{ adults: 2, children: [] }], limit: 12, maxRatesPerHotel: 3, includeHotelData: true, timeout: 6 });
    return json(payload());
  } });
  const data = await p.query(input); assert.equal(data.status, 'ready'); assert.equal(data.sandbox, true); assert.equal(data.bookable, false); assert.match(data.disclosure, /Sandbox test inventory/);
  assert.equal(data.hotels[0].offers[0].price.totalCents, 8000); assert.equal(data.hotels[0].offers[0].price.retailTotalCents, 7000); assert.equal(data.hotels[0].offers[0].occupancyConfirmed, true);
  assert.equal(data.hotels[0].offers[0].bookingStatus, 'not-booked'); assert.equal(data.hotels[0].offers[0].bookingUrl, null); assert.equal(data.recommendation, null);
  assert.equal(JSON.stringify(data).includes(env.TRIP_LITEAPI_KEY), false);
  const cached = await p.query(input); assert.equal(cached.fromCache, true); cached.hotels[0].name = 'external mutation';
  assert.equal((await p.query(input)).hotels[0].name, 'Actual provider hotel'); assert.equal(calls, 1); assert.equal(reserves, 1);
});

test('hotel provider remains disabled without explicit enablement, matching environment key and budget', async () => {
  const configurations = [{}, { ...env, TRIP_HOTELS_ENABLED: 'false' }, { ...env, TRIP_LITEAPI_KEY: '' }, { ...env, TRIP_LITEAPI_ENV: '' }, { ...env, TRIP_LITEAPI_ENV: 'production' }, { ...env, TRIP_LITEAPI_ENV: 'staging' }, { ...env, TRIP_LITEAPI_KEY: 'sand_bad\nheader' }];
  for (const config of configurations) {
    let calls = 0; let reserves = 0; const p = provider({ env: config, budget: { reserve: async () => { reserves++; return true; } }, fetchImpl: async () => { calls++; return json(payload()); } });
    assert.equal((await p.query(input)).status, 'disabled'); assert.equal((await p.detail({ hotelId: 'lp-one' })).status, 'disabled'); assert.equal(p.capabilities().hotelSearch, 'disabled'); assert.equal(p.capabilities().hotelBooking, 'disabled'); assert.equal(calls, 0); assert.equal(reserves, 0);
  }
  assert.equal((await provider({ budget: null }).query(input)).status, 'disabled');
});

test('production read-only searches require explicit account commercial approval before any outbound request or budget use', async () => {
  for (const approval of [undefined, 'false', 'yes']) {
    let calls = 0; let reserves = 0;
    const productionEnv = { ...env, TRIP_LITEAPI_ENV: 'production', TRIP_LITEAPI_KEY: 'prod_test-only-no-real-credential', TRIP_LITEAPI_READ_ONLY_APPROVED: approval };
    const p = provider({ env: productionEnv, budget: { reserve: async () => { reserves++; return true; } }, fetchImpl: async () => { calls++; return json(payload({ sandbox: false })); } });
    assert.equal((await p.query(input)).status, 'not-approved'); assert.equal((await p.detail({ hotelId: 'lp-one' })).status, 'not-approved');
    assert.equal(p.capabilities().configured, false); assert.equal(p.capabilities().approvalConfigured, false); assert.equal(p.capabilities().hotelSearch, 'disabled'); assert.equal(calls, 0); assert.equal(reserves, 0);
  }
  const approved = provider({ env: { ...env, TRIP_LITEAPI_ENV: 'production', TRIP_LITEAPI_KEY: 'prod_test-only-no-real-credential', TRIP_LITEAPI_READ_ONLY_APPROVED: 'true' }, fetchImpl: async () => json(payload({ sandbox: false })) });
  assert.equal(approved.capabilities().configured, true); assert.equal(approved.capabilities().approvalConfigured, true); assert.equal((await approved.query(input)).status, 'ready');
  assert.equal(provider().capabilities().approvalConfigured, false); assert.equal((await provider().query(input)).status, 'ready');
});

test('strict hotel query validates location, real future dates, explicit child ages/nationality, EUR and bounded party', async () => {
  const invalid = [null, [], { ...input, url: 'https://attacker.invalid' }, { ...input, coordinates: [Infinity, 2] }, { ...input, coordinates: ['4', 45] }, { ...input, radiusKm: 26 },
    { ...input, checkin: '2026-02-30' }, { ...input, checkin: '2026-09-30' }, { ...input, checkout: input.checkin }, { ...input, checkout: '2026-12-31' }, { ...input, checkin: '2028-01-01', checkout: '2028-01-02' },
    { ...input, children: undefined }, { ...input, children: [18] }, { ...input, children: [2.5] }, { ...input, children: ['5'] }, { ...input, guestNationality: undefined }, { ...input, guestNationality: 'France' }, { ...input, guestNationality: 'fr' },
    { ...input, adults: 0 }, { ...input, adults: '2' }, { ...input, rooms: 5 }, { ...input, rooms: 3 }, { ...input, currency: 'USD' }, { ...input, adults: 8, children: [5] }];
  for (const bad of invalid) await assert.rejects(provider().query(bad), error => error.code === 'INVALID_HOTEL_QUERY');
  assert.deepEqual(validateHotelQuery({ ...input, adults: 5, rooms: 2, children: [1, 7, 12] }, at).occupancies, [{ adults: 3, children: [1, 12] }, { adults: 2, children: [7] }]);
  assert.equal(validateHotelQuery({ ...input, checkin: '2026-10-02', checkout: '2026-10-03' }, Date.parse('2026-10-01T23:30:00Z')).checkin, '2026-10-02');
});

test('whole-stay multi-room price includes public selling price and explicitly excluded taxes exactly once', async () => {
  const rates = [rate({ adultCount: 3, childCount: 2, retailRate: { total: [amount('70.00')], taxesAndFees: [{ included: true, amount: 5, currency: 'EUR', description: 'Included VAT' }, { included: false, amount: '3.50', currency: 'EUR', description: 'City tax' }] } }),
    rate({ adultCount: 2, childCount: 1, occupancyNumber: 2, retailRate: { total: [amount(60)], taxesAndFees: [{ included: false, amount: 2, currency: 'EUR', description: 'City tax' }] } })];
  const data = await provider({ fetchImpl: async () => json(payload({ data: [{ hotelId: 'lp-one', roomTypes: [offer({ rates, offerRetailRate: amount(130), suggestedSellingPrice: amount(150) })] }] })) }).query({ ...input, adults: 5, rooms: 2, children: [1, 7, 12] });
  const item = data.hotels[0].offers[0]; assert.equal(item.occupancyConfirmed, true); assert.equal(item.price.totalCents, 15550); assert.equal(item.price.excludedTaxesAndFeesCents, 550); assert.equal(item.price.basis, 'whole-stay-all-requested-rooms'); assert.deepEqual(item.occupancies, [{ adults: 3, children: [1, 12] }, { adults: 2, children: [7] }]);
});

test('missing rooms and mismatched adults or children cannot produce a complete whole-party stay total', async () => {
  const cases = [
    { query: { ...input, rooms: 2 }, returned: rate() },
    { query: { ...input, rooms: 2 }, returned: rate({ adultCount: 1 }) },
    { query: input, returned: rate({ adultCount: 1 }) },
    { query: { ...input, children: [5, 10] }, returned: rate({ childCount: 1 }) },
    { query: input, returned: rate({ childCount: undefined }) }
  ];
  for (const { query, returned } of cases) {
    const result = await provider({ fetchImpl: async () => json(payload({ data: [{ hotelId: 'lp-one', roomTypes: [offer({ rates: [returned] })] }] })) }).query(query);
    const item = result.hotels[0].offers[0];
    assert.equal(item.occupancyConfirmed, false); assert.equal(item.price.totalCents, null); assert.equal(item.price.complete, false); assert.equal(item.price.status, 'unknown');
    assert.equal(item.price.providerPublicSubtotalCents, 8000); assert.equal(item.price.providerPublicSubtotalBasis, 'returned-offer-before-excluded-fees'); assert.equal(result.recommendation, null);
  }
  const matching = await provider({ fetchImpl: async () => json(payload({ data: [{ hotelId: 'lp-one', roomTypes: [offer({ rates: [rate({ childCount: 2 })] })] }] })) }).query({ ...input, children: [5, 10] });
  assert.equal(matching.hotels[0].offers[0].occupancyConfirmed, true); assert.equal(matching.hotels[0].offers[0].price.totalCents, 8000); assert.deepEqual(matching.hotels[0].offers[0].occupancies[0].children, [5, 10]);
});

test('malformed/missing/foreign money and ambiguous fees never become a complete price', async () => {
  const variants = [offer({ suggestedSellingPrice: undefined }), offer({ suggestedSellingPrice: amount('80oops') }), offer({ suggestedSellingPrice: amount(-1) }), offer({ suggestedSellingPrice: amount('8e1') }), offer({ suggestedSellingPrice: amount('80.001') }), offer({ suggestedSellingPrice: { amount: 80, currency: 'USD' } }),
    offer({ offerRetailRate: amount(99) }), offer({ rates: [rate({ retailRate: { total: [amount(70)] } })] }), offer({ rates: [rate({ retailRate: { total: [amount(70)], taxesAndFees: [{ included: false, amount: null, currency: 'EUR' }] } })] }),
    offer({ rates: [rate({ retailRate: { total: [amount(70)], taxesAndFees: [{ included: 'true', amount: 5, currency: 'EUR' }] } })] }), offer({ rates: [rate({ retailRate: { total: [amount(70)], taxesAndFees: [{ included: true, amount: 'bad', currency: 'EUR' }] } })] }),
    offer({ rates: [rate({ retailRate: { total: [amount(70), amount(70)], taxesAndFees: null } })] })];
  for (const variant of variants) { const data = await provider({ fetchImpl: async () => json(payload({ data: [{ hotelId: 'lp-one', roomTypes: [variant] }] })) }).query(input);
    assert.equal(data.hotels[0].offers[0].price.totalCents, null); assert.equal(data.hotels[0].offers[0].price.complete, false); assert.equal(data.hotels[0].offers[0].price.status, 'unknown'); assert.equal(data.recommendation, null);
  }
  const validFlag = offer({ rates: [rate({ retailRate: { total: [amount(70)], taxesAndFees: [{ included: true }] } })] });
  assert.equal((await provider({ fetchImpl: async () => json(payload({ data: [{ hotelId: 'lp-one', roomTypes: [validFlag] }] })) }).query(input)).hotels[0].offers[0].price.totalCents, 8000);
});

test('recommendation is explainable cheapest complete comparable quote across multiple returned hotels', async () => {
  const data = await provider({ fetchImpl: async () => json(payload({ data: [
    { hotelId: 'lp-one', roomTypes: [offer()] },
    { hotelId: 'lp-two', roomTypes: [offer({ offerId: 'offer-two', suggestedSellingPrice: amount(75) })] },
    { hotelId: 'lp-three', roomTypes: [offer({ offerId: 'wrong-occupancy', suggestedSellingPrice: amount(72), rates: [rate({ adultCount: 1 })] })] },
    { hotelId: 'lp-four', roomTypes: [offer({ offerId: 'unknown-price', suggestedSellingPrice: undefined })] }
  ] })) }).query(input);
  assert.equal(data.recommendation.hotelId, 'lp-two'); assert.equal(data.recommendation.offerId, 'offer-two'); assert.equal(data.recommendation.totalCents, 7500); assert.match(data.recommendation.reason, /disclosed mandatory fees/); assert.match(data.recommendation.reason, /cancellation terms may differ/);
  assert.equal(data.hotels[2].offers[0].occupancyConfirmed, false); assert.equal(data.hotels[0].offers[0].refundableTag, 'RFN'); assert.equal(data.hotels[0].offers[0].cancellationPolicies[0].rules[0].amountCents, 7000);
});

test('search caps twelve hotels and three distinct offers and avoids duplicate provider IDs', async () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ hotelId: `lp-${i}`, roomTypes: Array.from({ length: 5 }, (_, j) => offer({ offerId: `offer-${i}-${j}` })) }));
  const data = await provider({ fetchImpl: async () => json(payload({ data: [rows[0], rows[0], ...rows.slice(1)] })) }).query(input);
  assert.equal(data.hotels.length, 12); assert.equal(data.hotels.every(hotel => hotel.offers.length === 3), true); assert.equal(data.truncated, true);
});

test('selected-hotel details use separate budgeted fixed GET, metadata and E164-only phone fallback', async () => {
  let calls = 0; let reserves = 0;
  const p = provider({ budget: { reserve: async () => { reserves++; return true; } }, fetchImpl: async (value, options) => {
    calls++; const url = new URL(value); assert.equal(url.origin + url.pathname, HOTEL_DETAILS_ENDPOINT); assert.equal(url.searchParams.get('hotelId'), 'lp-one'); assert.equal(url.searchParams.get('timeout'), '4'); assert.equal(options.method, 'GET');
    return json({ data: { id: 'lp-one', name: 'Actual hotel', phone: '+33 (4) 12 34 56 78', main_photo: 'https://static.cupid.travel/hotels/image.jpg', hotelImages: [{ url: 'https://static.cupid.travel/hotels/image.jpg' }, { url: 'javascript:alert(1)' }, { url: 'https://127.0.0.1/a' }, { url: 'https://user:pass@photo.example/a' }, { url: 'http://photo.example/a' }, { url: 'https://photo.local/a' }, { url: 'https://photo.example/valid.jpg', caption: 'Bedroom' }], location: { latitude: 45.764, longitude: 4.8357 } } });
  } });
  const result = await p.detail({ hotelId: 'lp-one' }); assert.equal(result.hotel.phone, '+33412345678'); assert.equal(result.hotel.phoneSource.url, HOTEL_DETAILS_SOURCE); assert.equal(result.hotel.phoneSource.verification, 'provider-reported'); assert.equal(result.hotel.photos.length, 2); assert.equal(result.hotel.photos[0].rights, 'account-terms-unverified'); assert.deepEqual(result.hotel.coordinates, input.coordinates);
  assert.equal((await p.detail({ hotelId: 'lp-one' })).fromCache, true); assert.equal(calls, 1); assert.equal(reserves, 1);
  for (const phone of [undefined, '0412345678', '+33abc', '+00000000']) {
    const result = await provider({ fetchImpl: async () => json({ data: { id: 'lp-one', phone } }) }).detail({ hotelId: 'lp-one' }); assert.equal(result.hotel.phone, null); assert.equal(result.hotel.phoneSource, null);
  }
  for (const bad of [{ hotelId: '../../rates/book' }, { hotelId: 'https://attacker.example/' }, { hotelId: 'lp-one', url: 'https://attacker.example' }]) await assert.rejects(p.detail(bad), /valid provider hotel ID/);
});

test('budget denied, malformed, redirected, oversized and sandbox-mismatch responses fail closed', async () => {
  let calls = 0;
  assert.equal((await provider({ budget: { reserve: async () => false }, fetchImpl: async () => { calls++; return json(payload()); } }).query(input)).status, 'budget-exhausted'); assert.equal(calls, 0);
  for (const response of [json({}), new Response('invalid', { headers: { 'content-type': 'application/json' } }), json({ sandbox: false, data: [] }), new Response('small', { headers: { 'content-length': '2000000', 'content-type': 'application/json' } }), new Response('x'.repeat(2049), { headers: { 'content-type': 'application/json' } }), new Response('redirect', { status: 302 }), new Response('outage', { status: 503 })]) {
    assert.equal((await provider({ maxBytes: 2048, fetchImpl: async () => response }).query(input)).status, 'unavailable');
  }
  const production = provider({ env: { ...env, TRIP_LITEAPI_ENV: 'production', TRIP_LITEAPI_KEY: 'prod_test-only-no-real-credential', TRIP_LITEAPI_READ_ONLY_APPROVED: 'true' } }); assert.equal((await production.query(input)).status, 'unavailable');
  assert.equal((await provider({ fetchImpl: async () => new Response(null, { status: 204 }) }).query(input)).status, 'no-data');
});

test('concurrent identical searches coalesce without extra budget use; stale prices are never reused on outage', async () => {
  let resolve; let calls = 0; let reserves = 0; let time = at;
  const p = provider({ now: () => time, cacheMs: 100, budget: { reserve: async () => { reserves++; return true; } }, fetchImpl: () => { calls++; return new Promise(done => { resolve = done; }); } });
  const a = p.query(input); const b = p.query(input); await new Promise(done => setImmediate(done)); resolve(json(payload()));
  assert.deepEqual(await a, await b); assert.equal(calls, 1); assert.equal(reserves, 1);
  time += 101; const failed = p.query(input); await new Promise(done => setImmediate(done)); resolve(new Response('failed', { status: 503 }));
  const result = await failed; assert.equal(result.status, 'unavailable'); assert.deepEqual(result.hotels, []); assert.equal(result.fromCache, false); assert.equal(reserves, 2);
});

test('hotel timeout stays bounded while ignored-abort supplier retains its pending slot until drain', async () => {
  let release; let calls=0;
  const p = provider({ timeoutMs: 5, fetchImpl: async () => {calls++;return new Promise(resolve=>{release=resolve;});} });
  assert.equal((await p.query(input)).status, 'unavailable');
  assert.equal((await p.query(input)).status, 'busy'); assert.equal(calls,1);
  release(json(payload())); await new Promise(resolve=>setImmediate(resolve));
  const retry=p.query(input); await new Promise(resolve=>setImmediate(resolve)); release(json(payload()));
  assert.equal((await retry).status,'ready'); assert.equal(calls,2);
});

test('explicit detail refresh recovers after the ten-minute source lifetime without renewing cache age',async()=>{
 let clock=at,calls=0,reserves=0;
 const p=provider({now:()=>clock,budget:{reserve:async()=>{reserves++;return true;}},fetchImpl:async()=>{calls++;return json({data:{id:'lp-one',phone:'+33123456789',location:{longitude:4.8357,latitude:45.764}}});}});
 const first=await p.detail({hotelId:'lp-one'});assert.equal(first.fetchedAt,new Date(at).toISOString());
 clock=at+599999;const cached=await p.detail({hotelId:'lp-one'});assert.equal(cached.fromCache,true);assert.equal(cached.fetchedAt,first.fetchedAt);assert.equal(calls,1);assert.equal(reserves,1);
 clock=at+600000;assert.equal(calls,1,'Expiry alone must never query');const refreshed=await p.detail({hotelId:'lp-one'});assert.equal(refreshed.fromCache,false);assert.equal(refreshed.fetchedAt,new Date(clock).toISOString());assert.equal(calls,2);assert.equal(reserves,2);
 const repeated=await p.detail({hotelId:'lp-one'});assert.equal(repeated.fromCache,true);assert.equal(repeated.fetchedAt,refreshed.fetchedAt);assert.equal(calls,2);
});
