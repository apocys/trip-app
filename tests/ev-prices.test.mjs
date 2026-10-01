import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createEvPriceProvider, EV_PRICE_ENDPOINT } from '../server/ev-prices.mjs';
const at = Date.parse('2026-10-01T12:00:00Z');
const network = '6e62cd2d-f29d-4107-b087-6d4f75261cce';
const vehicleId = '46adf982-4e41-431b-833a-dfa89b484c71';
const tariffId = 'c6adf982-4e41-431b-833a-dfa89b484c75';
const query = { stationId: 'FRABC001:4.8357:45.7640', vehicleId, socStart: 20, socEnd: 80, startTimeMinutes: 720 };
const mapping = { network, coordinates: [4.8357, 45.764], country: 'FR', chargePoints: [{ plug: 'ccs', powerKw: 150 }], sourceUrl: 'https://api.chargeprice.app/v1/charging_stations/verified-id', verifiedAt: '2026-10-01' };
const env = { TRIP_CHARGEPRICE_KEY: 'private-test-key', TRIP_EV_PRICES_ENABLED: 'true', TRIP_CHARGEPRICE_COMMERCIAL_APPROVED: 'true', TRIP_CHARGEPRICE_MAPPING_APPROVED: 'true' };
function fixture(overrides = {}) {
  return { data: [{ id: 'quote', type: 'charge_price', attributes: { provider: 'Example EMP', tariff_name: 'Direct', currency: 'EUR', direct_payment: true, is_card_payment: true, provider_customer_tariff: false,
    total_monthly_fee: 0, monthly_min_sales: 0, flat_rate: false, start_time: 720, tags: [], charge_point_prices: [{ plug: 'ccs', power: 150, price: 18.75, is_average_price: false, price_distribution: { kwh: 0.8, minute: 0.1, session: 0.1 }, blocking_fee_start: 60, ...overrides.point }], ...overrides.attrs },
    relationships: { tariff: { data: { id: tariffId, type: 'tariff' } } } }], meta: { charge_points: [{ plug: 'ccs', power: 150, duration: 30, energy: 30 }] }, ...overrides.payload };
}
const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
async function setup(t, overrides = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'trip-ev-prices-')); const filename = path.join(root, 'map.json');
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(filename, JSON.stringify({ version: 1, stations: { [query.stationId]: mapping } }));
  const options = { env: { ...env, TRIP_CHARGEPRICE_STATION_MAP_FILE: filename }, now: () => at, budget: { reserve: async service => { assert.equal(service, 'ev'); return true; } }, fetchImpl: async () => json(fixture()), ...overrides };
  if (overrides.env) options.env = { ...env, TRIP_CHARGEPRICE_STATION_MAP_FILE: filename, ...overrides.env };
  return { provider: createEvPriceProvider(options), filename };
}

test('EV estimates require commercial and mapping permission, own key, enablement and a budget', async t => {
  let calls = 0;
  for (const overrides of [{ env: { TRIP_EV_PRICES_ENABLED: 'false' } }, { env: { TRIP_CHARGEPRICE_COMMERCIAL_APPROVED: 'false' } }, { env: { TRIP_CHARGEPRICE_MAPPING_APPROVED: 'false' } }, { env: { TRIP_CHARGEPRICE_KEY: '' } }, { budget: undefined }]) {
    const { provider } = await setup(t, { ...overrides, fetchImpl: async () => { calls++; return json(fixture()); } });
    assert.equal(provider.capabilities().configured, false); const result = await provider.query(query);
    assert.ok(['disabled', 'commercial-approval-required', 'mapping-approval-required', 'not-configured'].includes(result.status)); assert.deepEqual(result.offers, []);
    assert.ok(!JSON.stringify(result).includes('private-test-key'));
  }
  assert.equal(calls, 0);
});

test('EV missing inputs and unverified static-station mappings never invent a CPO join or call the provider', async t => {
  let calls = 0; const { provider, filename } = await setup(t, { fetchImpl: async () => { calls++; return json(fixture()); } });
  const missing = await provider.query({ stationId: query.stationId }); assert.equal(missing.status, 'needs-input'); assert.ok(missing.missingFields.includes('vehicleId'));
  assert.equal((await provider.query({ ...query, stationId: 'unknown-station' })).status, 'unmapped');
  for (const invalidMap of [{ ...mapping, network: 'IONITY' }, { ...mapping, coordinates: [0, 0] }, { ...mapping, verifiedAt: '2030-01-01' }, { ...mapping, sourceUrl: 'http://unverified.example' }]) {
    await writeFile(filename, JSON.stringify({ version: 1, stations: { [query.stationId]: invalidMap } })); assert.equal((await provider.query(query)).status, 'unmapped');
  }
  assert.equal(calls, 0);
});

test('EV API uses exact server-mapped station and official vehicle relationship, preserves fee dimensions and uncertain invoice completeness', async t => {
  const { provider } = await setup(t, { fetchImpl: async (url, options) => {
    assert.equal(url, EV_PRICE_ENDPOINT); assert.equal(options.method, 'POST'); assert.equal(options.redirect, 'error'); assert.equal(options.headers['API-Key'], env.TRIP_CHARGEPRICE_KEY); assert.ok(options.signal);
    const body = JSON.parse(options.body); const attrs = body.data.attributes;
    assert.equal(body.data.type, 'charge_price_request'); assert.equal(attrs.data_adapter, 'chargeprice'); assert.equal(attrs.station.network, network); assert.equal(attrs.station.longitude, 4.8357); assert.deepEqual(attrs.station.charge_points, [{ plug: 'ccs', power: 150 }]);
    assert.deepEqual(attrs.options.battery_range, [20, 80]); assert.equal(attrs.options.start_time, 720); assert.equal(attrs.options.max_monthly_fees, 0); assert.equal(attrs.options.provider_customer_tariffs, false); assert.equal(attrs.options.average_prices, false);
    assert.deepEqual(body.data.relationships.vehicle.data, { id: vehicleId, type: 'car' }); assert.equal(attrs.options.energy, undefined); assert.equal(attrs.options.duration, undefined);
    return json(fixture());
  } });
  const result = await provider.query(query); assert.equal(result.status, 'ready'); const offer = result.offers[0]; const point = offer.pointEstimates[0];
  assert.equal(point.sessionCents, 1875); assert.equal(point.energyKwh, 30); assert.equal(point.durationMinutes, 30); assert.deepEqual(point.priceDistribution, { kwh: 0.8, minute: 0.1, session: 0.1 }); assert.equal(point.blockingFeeStartMinutes, 60);
  assert.equal(point.estimateComplete, false); assert.equal(point.feesComplete, false); assert.equal(offer.monthlyFeeCents, 0); assert.equal(offer.eligibility, 'reported-direct-payment'); assert.ok(!JSON.stringify(result).includes('private-test-key'));
});

test('EV monthly/membership costs remain separate and selected tariffs never become an automatic cheapest recommendation', async t => {
  const { provider } = await setup(t, { fetchImpl: async (_, options) => {
    const body = JSON.parse(options.body); assert.equal(body.data.relationships.tariffs.meta.include, 'filter'); assert.deepEqual(body.data.relationships.tariffs.data, [{ id: tariffId, type: 'tariff' }]);
    return json(fixture({ attrs: { direct_payment: false, total_monthly_fee: 12.99, monthly_min_sales: 20, provider_customer_only: true } }));
  } });
  const result = await provider.query({ ...query, tariffIds: [tariffId], maxMonthlyFees: 40 });
  const offer = result.offers[0]; assert.equal(offer.monthlyFeeCents, 1299); assert.equal(offer.monthlyMinSpendCents, 2000); assert.equal(offer.providerCustomerOnly, true); assert.equal(offer.eligibility, 'selected-tariff-needs-confirmation');
  assert.equal(offer.pointEstimates[0].sessionCents, 1875); assert.equal(result.recommendedTariffId, undefined); assert.equal(result.cheapestCents, undefined);
});

test('EV average/non-EUR/unmatched-time/missing-session prices remain unknown, without coercing unavailable prices to zero', async t => {
  for (const payload of [fixture({ attrs: { currency: 'CHF' } }), fixture({ point: { price: null } }), fixture({ point: { price: false } }), fixture({ point: { is_average_price: true } }), fixture({ point: { no_price_reason: 'Not listed' } }), fixture({ attrs: { start_time: 600 } }), fixture({ payload: { meta: {} } })]) {
    const { provider } = await setup(t, { fetchImpl: async () => json(payload) }); const result = await provider.query(query); assert.equal(result.status, 'unknown'); assert.equal(result.offers[0].pointEstimates[0].sessionCents, null);
  }
  const { provider } = await setup(t, { fetchImpl: async () => json(fixture({ point: { price: 0 } })) }); assert.equal((await provider.query(query)).offers[0].pointEstimates[0].sessionCents, 0);
});

test('EV default never caches returned prices; inflight calls coalesce and an explicit licensed cache exception is scoped by all inputs', async t => {
  let calls = 0; let reserved = 0;
  const common = { budget: { reserve: async () => { reserved++; return true; } }, fetchImpl: async () => { calls++; return json(fixture()); } };
  const { provider } = await setup(t, common); await Promise.all([provider.query(query), provider.query(query)]); assert.equal(calls, 1); assert.equal(reserved, 1);
  assert.equal((await provider.query(query)).fromCache, false); assert.equal(calls, 2);
  const cached = (await setup(t, { ...common, env: { TRIP_CHARGEPRICE_CACHE_APPROVED: 'true' } })).provider;
  await cached.query(query); assert.equal((await cached.query(query)).fromCache, true); assert.equal(calls, 3);
  await cached.query({ ...query, socEnd: 90 }); await cached.query({ ...query, startTimeMinutes: 600 }); await cached.query({ ...query, tariffIds: [tariffId] }); assert.equal(calls, 6);
});

test('EV invalid client geometry/operator overrides, state of charge and IDs fail before budget or network', async t => {
  let reserved = 0; const { provider } = await setup(t, { budget: { reserve: async () => { reserved++; return true; } } });
  for (const invalid of [{ ...query, station: mapping }, { ...query, network: network }, { ...query, vehicleId: 'Tesla' }, { ...query, socStart: 80, socEnd: 20 }, { ...query, socEnd: 101 }, { ...query, startTimeMinutes: 1440 }, { ...query, tariffIds: ['club-member'] }, { ...query, tariffIds: [tariffId, tariffId] }, { ...query, url: 'http://169.254.169.254' }]) await assert.rejects(provider.query(invalid), /invalid-ev-price/);
  assert.equal(reserved, 0);
});

test('EV budget denial and malformed/oversized/provider errors remain safe', async t => {
  const { provider } = await setup(t, { budget: { reserve: async () => false }, fetchImpl: async () => { throw new Error('must not fetch'); } }); assert.equal((await provider.query(query)).status, 'budget-exhausted');
  for (const failure of [new Response('private key', { status: 403 }), new Response('{bad'), json({ errors: [{ detail: 'private provider data' }] }), new Response('small', { headers: { 'content-length': '2000000' } }), new Response('x'.repeat(1048577))]) {
    const { provider: failed } = await setup(t, { fetchImpl: async () => failure }); const result = await failed.query(query); assert.equal(result.status, 'unavailable'); assert.ok(!JSON.stringify(result).includes('private')); assert.deepEqual(result.offers, []);
  }
});

test('EV abort timeout preserves unknown quotes and releases its pending request', async t => {
  let calls = 0;
  const { provider } = await setup(t, { timeoutMs: 5, fetchImpl: async (_, { signal }) => {
    calls++;
    return new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('test deadline')), 100);
      signal.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('private timeout trace')); }, { once: true });
    });
  } });
  const result = await provider.query(query); assert.equal(result.status, 'unavailable'); assert.deepEqual(result.offers, []); assert.ok(!JSON.stringify(result).includes('private'));
  await provider.query(query); assert.equal(calls, 2);
});
