import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, writeFile, mkdir, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.mjs';
import { createFuelProvider, FUEL_ENDPOINT } from '../server/fuel.mjs';

async function fixture(t, options = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'trip-api-'));
  const publicDir = path.join(root, 'public');
  await mkdir(publicDir);
  await writeFile(path.join(publicDir, 'index.html'), '<!doctype html><title>Trip</title>');
  await writeFile(path.join(root, 'private.txt'), 'private');
  await symlink(path.join(root, 'private.txt'), path.join(publicDir, 'escape.html'));
  const app = createApp({ publicDir, fuelProvider: { query: async () => ({ status: 'unavailable', stations: [] }) }, placesProvider: async () => [], ...options });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${app.address().port}`;
  t.after(async () => {
    app.closeAllConnections();
    await new Promise(resolve => app.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  return { app, url };
}

test('HTTP planner serves bounded JSON and a clearly identified demo mode', async t => {
  const { url } = await fixture(t);
  const health = await fetch(`${url}/api/health`);
  assert.equal((await health.json()).planningMode, 'demo');
  const response = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ departureDate: '2026-10-01' }) });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.plans.length, 3);
  assert.equal(result.dataMode, 'demo');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('body type, malformed JSON, oversized bodies and invalid fields have structured safe errors', async t => {
  const { url } = await fixture(t);
  const type = await fetch(`${url}/api/plan`, { method: 'POST', body: '{}' });
  assert.equal(type.status, 415);
  const badJson = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, 'INVALID_JSON');
  const oversized = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notes: 'x'.repeat(20000) }) });
  assert.equal(oversized.status, 413);
  const badField = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: 42 }) });
  assert.equal(badField.status, 400);
  assert.deepEqual((await badField.json()).error.fields, ['origin']);
  const alien = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://elsewhere.example' }, body: '{}' });
  assert.equal(alien.status, 403);
});

function rawGet(url, rawPath) {
  return new Promise((resolve, reject) => {
    const request = http.request(`${url}/`, { path: rawPath }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString() }));
    });
    request.on('error', reject); request.end();
  });
}

test('static serving prevents traversal, dotfiles, escaping symlinks and unknown APIs', async t => {
  const { url } = await fixture(t);
  assert.equal((await fetch(url)).status, 200);
  assert.equal((await rawGet(url, '/%2e%2e/private.txt')).status, 403);
  assert.equal((await rawGet(url, '/.git/config')).status, 403);
  assert.equal((await fetch(`${url}/escape.html`)).status, 403);
  assert.equal((await fetch(`${url}/api/unknown`)).status, 404);
  assert.equal((await fetch(`${url}/api/plan`)).status, 405);
});

test('fuel proxy rejects arbitrary URLs and invalid city searches before provider execution', async t => {
  let calls = 0;
  const { url } = await fixture(t, { fuelProvider: { query: async (city, fuel) => { calls += 1; return { status: 'ready', city, fuel, stations: [] }; } } });
  assert.equal((await fetch(`${url}/api/fuel?city=lyon&fuel=E10`)).status, 200);
  assert.equal(calls, 1);
  assert.equal((await fetch(`${url}/api/fuel?city=lyon&url=http://169.254.169.254`)).status, 400);
  assert.equal((await fetch(`${url}/api/fuel?city=unknown`)).status, 400);
  assert.equal((await fetch(`${url}/api/fuel?fuel=kerosene`)).status, 400);
  assert.equal(calls, 1);
});

test('fuel HTTP forwards selected coordinates, grade and radius while preserving legacy defaults', async t => {
  const calls = [];
  const { url } = await fixture(t, { fuelProvider: { query: async (search, fuel) => { calls.push({ search, fuel }); return { status: 'no-data', stations: [] }; } } });
  for (const query of ['', '?fuel=Gazole', '?city=paris&fuel=SP98', '?lon=4.835712&lat=45.764123&fuel=E85', '?lon=-180&lat=90&radiusKm=25&fuel=E10', '?lon=2&lat=48&radiusKm=1.5']) {
    const response = await fetch(`${url}/api/fuel${query}`);
    assert.equal(response.status, 200, query); assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.deepEqual(calls, [
    { search: 'lyon', fuel: 'E10' }, { search: 'lyon', fuel: 'Gazole' }, { search: 'paris', fuel: 'SP98' },
    { search: { coordinates: [4.835712, 45.764123], radiusKm: 20 }, fuel: 'E85' },
    { search: { coordinates: [-180, 90], radiusKm: 25 }, fuel: 'E10' },
    { search: { coordinates: [2, 48], radiusKm: 1.5 }, fuel: 'E10' },
  ]);
});

test('fuel HTTP rejects mixed, duplicate, extra and malformed numeric searches before provider execution', async t => {
  let calls = 0;
  const { url } = await fixture(t, { fuelProvider: { query: async () => { calls++; return { status: 'no-data', stations: [] }; } } });
  const invalid = ['?city=lyon&lon=4&lat=45', '?city=lyon&radiusKm=20', '?city=lyon&city=paris', '?fuel=E10&fuel=E10', '?lon=4&lat=45&lon=5', '?lon=4&lat=45&lat=46', '?lon=4&lat=45&radiusKm=1&radiusKm=2',
    '?lon=4', '?lat=45', '?radiusKm=20', '?lon=&lat=45', '?lon=Infinity&lat=45', '?lon=NaN&lat=45', '?lon=0x04&lat=45', '?lon=4e0&lat=45', '?lon=%204%20&lat=45', '?lon=181&lat=45', '?lon=4&lat=-91',
    '?lon=4&lat=45&radiusKm=', '?lon=4&lat=45&radiusKm=0', '?lon=4&lat=45&radiusKm=26', '?lon=4&lat=45&radiusKm=NaN', '?lon=4&lat=45&url=https://example.com', '?lon=4&lat=45&fuel=kerosene', '?city=', '?city=lyon&extra=1'];
  for (const query of invalid) {
    const response = await fetch(`${url}/api/fuel${query}`); assert.equal(response.status, 400, query);
    assert.equal((await response.json()).error.code, 'INVALID_QUERY');
  }
  assert.equal((await fetch(`${url}/api/fuel?lon=4&lat=45`, { method: 'POST' })).status, 405);
  assert.equal(calls, 0);
});

test('real directory contacts remain separate from mock prices and unknown availability', async t => {
  const { url } = await fixture(t, { placesProvider: async () => [
    { id: 'verified', name: 'Directory venue', nightlyCents: 9999, phone: '+33412345678', phoneSource: { url: 'https://example.com/venue', verifiedAt: '2026-10-01' } },
    { id: 'unverified', name: 'Other venue', phone: '+33412345679' },
  ] });
  const result = await (await fetch(`${url}/api/places`)).json();
  assert.equal(result.places[0].contact.href, 'tel:+33412345678');
  assert.equal(result.places[0].nightlyCents, null);
  assert.equal(result.places[0].availability, 'unknown');
  assert.equal(result.places[1].contact, null);
});

test('provider preserves three-decimal fuel prices and station timestamps, with bounded fixed-origin requests', async () => {
  let calls = 0; let requestedUrl;
  const now = Date.parse('2026-10-01T08:00:00Z');
  const provider = createFuelProvider({ now: () => now, fetchImpl: async url => {
    calls += 1; requestedUrl = new URL(url);
    return new Response(JSON.stringify({ total_count: 22, results: [
      { id: 1, adresse: '12 rue Exemple', ville: 'Lyon', cp: '69002', geom: { lat: 45.75, lon: 4.83 }, e10_prix: 2.228, e10_maj: '2026-09-28T08:00:00Z' },
      { id: 2, adresse: 'Unpriced', e10_prix: null, e10_maj: null },
      { id: 3, adresse: 'Shortage', e10_prix: 2.3, e10_maj: '2026-10-01T07:00:00Z', e10_rupture_type: 'temporaire' },
    ] }));
  } });
  const result = await provider.query('lyon', 'E10');
  assert.equal(result.status, 'ready');
  assert.equal(requestedUrl.origin, new URL(FUEL_ENDPOINT).origin);
  assert.match(requestedUrl.searchParams.get('where'), /within_distance/);
  assert.equal(requestedUrl.searchParams.get('limit'), '20');
  assert.equal(result.stations[0].priceMilliEurosPerLitre, 2228);
  assert.equal(result.stations[0].freshness, 'older-than-24h');
  assert.equal(result.stations[0].observedAt, '2026-09-28T08:00:00Z');
  assert.equal(result.stations[0].name, '12 rue Exemple');
  assert.equal(result.stations.find(station => station.id === 'fr-fuel-2').pricePerLitre, null);
  assert.equal(result.stations.find(station => station.id === 'fr-fuel-3').stockStatus, 'reported-shortage');
  assert.equal(result.truncated, true);
  assert.equal((await provider.query('lyon', 'E10')).fromCache, true);
  assert.equal(calls, 1);
});

test('provider failures and stale cache disclose uncertainty without leaking raw errors', async () => {
  const throwing = createFuelProvider({ fetchImpl: () => { throw new Error('secret token provider raw error'); } });
  const failure = await throwing.query('lyon', 'E10');
  assert.equal(failure.status, 'unavailable');
  assert.equal(failure.fetchedAt, null);
  assert.ok(!JSON.stringify(failure).includes('secret'));
  let clock = Date.parse('2026-10-01T08:00:00Z'); let fail = false;
  const provider = createFuelProvider({ now: () => clock, cacheMs: 10, fetchImpl: async () => {
    if (fail) throw new Error('unavailable');
    return new Response(JSON.stringify({ total_count: 1, results: [{ id: 1, e10_prix: 2.228, e10_maj: '2026-10-01T07:00:00Z' }] }));
  } });
  await provider.query('lyon', 'E10');
  clock += 20; fail = true;
  const stale = await provider.query('lyon', 'E10');
  assert.equal(stale.status, 'stale-cache');
  assert.equal(stale.fetchedAt, '2026-10-01T08:00:00.000Z');
  assert.match(stale.message, /outdated/);
});

test('charging HTTP endpoint forwards precise numeric coordinates and preserves report uncertainty', async t => {
  const requests = [];
  const payload = { status: 'ready', availabilityConnected: true, dynamicStatus: 'ready', stations: [{ id: 'FRABC001', availability: 'unknown', pricePerKwh: null,
    points: [{ id: 'FRABC00101', availability: 'unknown', availabilityFreshness: 'stale', availabilityObservedAt: '2026-07-01T12:00:00Z' }] }] };
  const { url } = await fixture(t, { chargingProvider: { query: async input => { requests.push(input); return payload; } } });
  const response = await fetch(`${url}/api/charging?lon=4.835712&lat=45.764123`);
  assert.equal(response.status, 200); assert.deepEqual(requests[0], { coordinates: [4.835712, 45.764123], radiusKm: 10 });
  const {stationToken,...reported}=await response.json();assert.match(stationToken,/^[A-Za-z0-9_-]{32}$/);assert.deepEqual(reported,payload); assert.equal(response.headers.get('cache-control'), 'no-store'); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await fetch(`${url}/api/charging?lon=-1.5&lat=43.7&radiusKm=1`)).status, 200);
  assert.deepEqual(requests[1], { coordinates: [-1.5, 43.7], radiusKm: 1 });
  assert.equal((await fetch(`${url}/api/charging?lon=180&lat=-90&radiusKm=25`)).status, 200);
  assert.deepEqual(requests[2], { coordinates: [180, -90], radiusKm: 25 });
});

test('charging HTTP rejects missing, repeated, unknown and malformed parameters before provider execution', async t => {
  let calls = 0;
  const { url } = await fixture(t, { chargingProvider: { query: async () => { calls++; return { status: 'no-data', stations: [] }; } } });
  const invalid = ['', '?lon=4', '?lat=45', '?lon=4&lat=45&url=http://169.254.169.254', '?lon=4&lat=45&lon=5', '?lon=4&lat=45&lat=46', '?lon=4&lat=45&radiusKm=1&radiusKm=2',
    '?lon=&lat=45', '?lon=Infinity&lat=45', '?lon=NaN&lat=45', '?lon=0x04&lat=45', '?lon=4e0&lat=45', '?lon=%204%20&lat=45', '?lon=181&lat=45', '?lon=4&lat=-91',
    '?lon=4&lat=45&radiusKm=', '?lon=4&lat=45&radiusKm=0', '?lon=4&lat=45&radiusKm=26', '?lon=4&lat=45&radiusKm=NaN'];
  for (const query of invalid) {
    const response = await fetch(`${url}/api/charging${query}`); assert.equal(response.status, 400, query || 'missing coordinates');
    assert.ok((await response.json()).error?.code, 'structured validation error');
  }
  assert.equal(calls, 0);
});

test('charging HTTP limits methods, exposes busy retry and masks provider exceptions', async t => {
  let calls = 0;
  const { url } = await fixture(t, { chargingProvider: { query: async () => { calls++; if (calls === 1) return { status: 'busy', stations: [] }; throw new Error('private credentials and upstream trace'); } } });
  for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) assert.equal((await fetch(`${url}/api/charging?lon=4&lat=45`, { method })).status, 405);
  assert.equal(calls, 0);
  const busy = await fetch(`${url}/api/charging?lon=4&lat=45`); assert.equal(busy.status, 200); assert.equal(busy.headers.get('retry-after'), '1'); assert.equal((await busy.json()).status, 'busy');
  const failure = await fetch(`${url}/api/charging?lon=4&lat=45`); assert.equal(failure.status, 500);
  const body = await failure.json(); assert.equal(body.error.code, 'REQUEST_FAILED'); assert.ok(!JSON.stringify(body).includes('private')); assert.equal(calls, 2);
});

test('API abuse limit is bounded by direct peer, cross-site reads are rejected, and GPS permission is same-origin', async t => {
  let time = 1000;
  const { url } = await fixture(t, { apiLimit: 2, now: () => time });
  const first = await fetch(`${url}/api/fuel`); assert.equal(first.status, 200); assert.match(first.headers.get('permissions-policy'), /geolocation=\(self\)/);
  assert.equal((await fetch(`${url}/api/fuel`, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await fetch(`${url}/api/fuel`)).status, 200);
  const limited = await fetch(`${url}/api/fuel`, { headers: { 'x-forwarded-for': '1.2.3.4' } });
  assert.equal(limited.status, 429); assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal((await fetch(`${url}/api/health`)).status, 200);
  time += 60000; assert.equal((await fetch(`${url}/api/fuel`)).status, 200);
});

test('readiness reports missing production gates and health does not claim upstream reachability or full product readiness', async t => {
  const geographyProvider = { capabilities: () => ({ geocoding: 'enabled', routing: 'configured' }) };
  const { url } = await fixture(t, { geographyProvider, env: { NODE_ENV: 'production' } });
  const response = await fetch(`${url}/api/readiness`); assert.equal(response.status, 503);
  const report = await response.json(); assert.equal(report.gates.configuredRouting, true); assert.equal(report.gates.addressUsage, false); assert.equal(report.fullProductReady, false); assert.equal(report.upstreamHealth, 'not-probed');
  assert.match(response.headers.get('strict-transport-security'), /max-age=31536000/);
  const health = await (await fetch(`${url}/api/health`)).json(); assert.equal(health.productionReady, false);assert.equal(health.fullProductReady,false);assert.equal(health.deploymentConfigured,null);assert.equal(health.readinessEndpoint,'/api/readiness');assert.equal(health.scope,'process-liveness');assert.equal(health.capabilities,undefined);
  const ready = await fixture(t, { geographyProvider, env: { NODE_ENV: 'production', TRIP_IGN_USAGE_APPROVED: 'true', TRIP_VISUAL_RIGHTS_APPROVED: 'true', TRIP_PRIVACY_APPROVED: 'true' } });
  const approved = await fetch(`${ready.url}/api/readiness`); assert.equal(approved.status, 200); assert.equal((await approved.json()).fullProductReady, false);
});

test('explicit private proxy IP buckets remain isolated while invalid forwarding headers cannot bypass limits', async t => {
  const { url } = await fixture(t, { apiLimit: 1, env: { TRIP_TRUST_PROXY: 'true' } });
  const request = value => fetch(`${url}/api/fuel`, { headers: { 'x-miloroute-client-ip': value } });
  assert.equal((await request('203.0.113.1')).status, 200);
  assert.equal((await request('203.0.113.1')).status, 429);
  assert.equal((await request('203.0.113.2')).status, 200);
  assert.equal((await request('bad-address')).status, 200);
  assert.equal((await request('another-bad-address')).status, 429);
});
