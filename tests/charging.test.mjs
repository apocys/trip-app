import test from 'node:test';
import assert from 'node:assert/strict';
import { createChargingProvider, createDynamicChargingProvider, CHARGING_ENDPOINT, DYNAMIC_CHARGING_ENDPOINT } from '../server/charging.mjs';
const at = Date.parse('2026-10-01T12:00:00Z');
const request = { coordinates: [4.8357, 45.764], radiusKm: 10 };
const record = (overrides = {}) => ({ id_station_itinerance: 'FRABC001', id_pdc_itinerance: 'FRABC00101', nom_station: 'Lyon central', nom_operateur: 'Operator',
  adresse_station: '1 rue du Centre', consolidated_commune: 'Lyon', consolidated_longitude: 4.8357, consolidated_latitude: 45.764,
  consolidated_is_lon_lat_correct: 'True', puissance_nominale: 150, prise_type_combo_ccs: 'true', prise_type_2: false, date_maj: '2026-09-30', tarification: 'See operator for current tariff',
  datagouv_dataset_id: '685965d0ab901919e14a4a1b', ...overrides });
const json = (results, total_count = results.length) => new Response(JSON.stringify({ results, total_count }), { headers: { 'content-type': 'application/json' } });
test('charging uses bounded fixed provider, groups EVSEs, preserves unknown live price and status', async () => {
  let calls = 0;
  const provider = createChargingProvider({ dynamicEnabled: false, now: () => at, fetchImpl: async (value, options) => {
    calls++; const url = new URL(value); assert.equal(url.origin + url.pathname, CHARGING_ENDPOINT); assert.equal(url.searchParams.get('limit'), '100');
    assert.match(url.searchParams.get('where'), /consolidated_latitude >=/); assert.equal(options.redirect, 'error'); assert.ok(options.signal);
    return json([record(), record({ id_pdc_itinerance: 'FRABC00102', puissance_nominale: 22, prise_type_2: 'true', prise_type_combo_ccs: 'false' })]);
  } });
  const data = await provider.query(request); assert.equal(data.status, 'ready'); assert.equal(data.staticDataOnly, true); assert.equal(data.availabilityConnected, false);
  assert.equal(data.stations.length, 1); const station = data.stations[0]; assert.equal(station.points.length, 2); assert.equal(station.availability, 'unknown'); assert.equal(station.pricePerKwh, null);
  assert.equal(station.availabilityObservedAt, null); assert.deepEqual(station.points[0].connectors, ['ccs']); assert.equal(station.points[1].powerKw, 22);
  assert.equal(station.points[0].reportedUpdatedAt, '2026-09-30'); assert.equal(station.distanceKind, 'straight-line'); assert.equal(station.sourceUrl, 'https://www.data.gouv.fr/datasets/685965d0ab901919e14a4a1b/');
  assert.equal((await provider.query(request)).fromCache, true); assert.equal(calls, 1);
});
test('charging rejects unsafe query and does not fetch outside coverage', async () => {
  let calls = 0; const p = createChargingProvider({ dynamicEnabled: false, fetchImpl: async () => { calls++; return json([]); } });
  for (const invalid of [{ coordinates: ['4', 45] }, { coordinates: [200, 45] }, { coordinates: [4, Infinity] }, { coordinates: [4, 45], radiusKm: 26 }, { coordinates: [4, 45], radiusKm: 0 }]) await assert.rejects(p.query(invalid), /invalid-charging-query/);
  assert.equal((await p.query({ coordinates: [-74, 40.7] })).status, 'no-coverage'); assert.equal(calls, 0);
});
test('charging excludes wrong/outside coordinates, missing and duplicate IDs, invalid power/date', async () => {
  const p = createChargingProvider({ dynamicEnabled: false, now: () => at, fetchImpl: async () => json([record(), record(), record({ id_pdc_itinerance: 'other', consolidated_is_lon_lat_correct: 'False' }), record({ id_pdc_itinerance: 'far', consolidated_longitude: 8 }), record({ id_pdc_itinerance: null }), record({ id_pdc_itinerance: 'FRABC00102', puissance_nominale: -1, date_maj: '2026-02-30', prise_type_combo_ccs: null })]) });
  const data = await p.query(request); assert.equal(data.stations.length, 1); assert.equal(data.stations[0].points.length, 2);
  assert.equal(data.stations[0].points[1].powerKw, null); assert.equal(data.stations[0].points[1].reportedUpdatedAt, null); assert.deepEqual(data.stations[0].points[1].connectors, []);
});
test('charging labels bounded subset and caps visible stations at 12', async () => {
  const rows = Array.from({ length: 20 }, (_, i) => record({ id_station_itinerance: `station${i}`, id_pdc_itinerance: `point${i}`, consolidated_latitude: 45.764 + i * 0.001 }));
  const p = createChargingProvider({ dynamicEnabled: false, now: () => at, fetchImpl: async () => json(rows, 2000) }); const data = await p.query(request);
  assert.equal(data.stations.length, 12); assert.equal(data.truncated, true); assert.equal(data.totalReportedRowsInBoundingBox, 2000); assert.equal(data.returnedReportedRows, 20);
});
test('charging coalesces requests, rate limits different coordinates and recovers after cooldown', {timeout:3000}, async () => {
  let time = at; let resolve; let calls = 0; let notifyStart;
  let started = new Promise(done => { notifyStart = done; });
  const p = createChargingProvider({ dynamicEnabled: false, now: () => time, fetchImpl: () => { calls++; notifyStart(); return new Promise(done => { resolve = done; }); } });
  const a = p.query(request); const b = p.query(request); await started;
  assert.equal((await p.query({ coordinates: [4.84, 45.764] })).status, 'busy'); resolve(json([record()]));
  assert.deepEqual(await a, await b); assert.equal(calls, 1); time += 1001;
  started = new Promise(done => { notifyStart = done; });
  const c = p.query({ coordinates: [4.84, 45.764] }); await started; resolve(json([])); assert.equal((await c).status, 'no-data');
});
test('charging outage uses explicitly stale static cache only for 24 hours', async () => {
  let time = at; let fail = false; const p = createChargingProvider({ dynamicEnabled: false, now: () => time, cacheMs: 1000, fetchImpl: async () => { if (fail) throw new Error('outage'); return json([record()]); } });
  const initial = await p.query(request); fail = true; time += 2000;
  const stale = await p.query(request); assert.equal(stale.status, 'stale-cache'); assert.equal(stale.fetchedAt, initial.fetchedAt); assert.equal(stale.stations[0].availability, 'unknown');
  time += 86400000; assert.equal((await p.query(request)).status, 'unavailable');
});
test('charging rejects malformed, oversized and HTTP failure responses', async () => {
  for (const response of [new Response('not json'), new Response('{}'), new Response('failure', { status: 503 }), new Response('small', { headers: { 'content-length': '900000' } }), new Response('x'.repeat(524289))]) {
    const p = createChargingProvider({ dynamicEnabled: false, now: () => at, fetchImpl: async () => response }); assert.equal((await p.query(request)).status, 'unavailable');
  }
});
test('charging timeout returns unavailable and future observation stays unknown', async () => {
  const p = createChargingProvider({ dynamicEnabled: false, now: () => at, fetchImpl: async () => json([record({ date_maj: '2030-01-01' })]) });
  assert.equal((await p.query(request)).stations[0].points[0].reportedUpdatedAt, null);
  const timeout = createChargingProvider({ dynamicEnabled: false, timeoutMs: 5, fetchImpl: async (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    const keepAlive = setTimeout(() => reject(new Error('test deadline')), 100);
    signal.addEventListener('abort', () => clearTimeout(keepAlive), { once: true });
  }) });
  assert.equal((await timeout.query(request)).status, 'unavailable');
});

const csvHeader = 'id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage,etat_prise_type_2,etat_prise_type_combo_ccs,etat_prise_type_chademo,etat_prise_type_ef';
const dynamicRow = (point = 'FRABC00101', state = 'en_service', occupation = 'libre', stamp = '2026-10-01T11:59:30Z') => `${point},${state},${occupation},${stamp},,fonctionnel,,`;
const csvResponse = rows => new Response(`${csvHeader}\r\n${rows.join('\r\n')}\r\n`, { headers: { 'content-type': 'text/csv' } });
const joined = rows => createChargingProvider({ now: () => at, fetchImpl: async url => url === DYNAMIC_CHARGING_ENDPOINT ? csvResponse(rows) : json([record()]) });
test('dynamic exact-ID fresh reports normalize official operation and occupancy states', async () => {
  for (const [state, occupation, expected] of [['en_service', 'libre', 'available'], ['en_service', 'occupe', 'occupied'], ['en_service', 'reserve', 'unavailable'], ['hors_service', 'libre', 'unavailable'], ['inconnu', 'libre', 'unknown'], ['en_service', 'inconnu', 'unknown']]) {
    const data = await joined([dynamicRow('FRABC00101', state, occupation)]).query(request);
    assert.equal(data.availabilityConnected, true); assert.equal(data.staticDataOnly, false); assert.equal(data.stations[0].availability, 'unknown');
    const p = data.stations[0].points[0]; assert.equal(p.availability, expected); assert.equal(p.availabilityFreshness, 'fresh'); assert.equal(p.connectorStates.ccs, 'functional'); assert.equal(p.availabilityObservedAt, '2026-10-01T11:59:30Z');
  }
});
test('dynamic stale, future, ID mismatch and invalid states never claim availability', async () => {
  for (const [rows, freshness] of [[ [dynamicRow('FRABC00101', 'en_service', 'libre', '2026-07-01T12:00:00Z')], 'stale'],
    [[dynamicRow('FRABC00101', 'en_service', 'libre', '2026-10-01T12:00:01Z')], 'future'], [[dynamicRow('FROTHER001')], 'unmatched'], [[dynamicRow('FRABC00101', 'open', 'free')], 'unknown']]) {
    const p = (await joined(rows).query(request)).stations[0].points[0]; assert.equal(p.availability, 'unknown'); assert.equal(p.availabilityFreshness, freshness); assert.deepEqual(p.connectorStates, {});
  }
});
test('dynamic duplicates choose newest exact record; same timestamp conflicts remain unknown', async () => {
  const fresh = dynamicRow(); const older = dynamicRow('FRABC00101', 'en_service', 'occupe', '2026-10-01T11:58:30Z');
  assert.equal((await joined([older, fresh]).query(request)).stations[0].points[0].availability, 'available');
  const conflict = (await joined([fresh, dynamicRow('FRABC00101', 'en_service', 'occupe')]).query(request)).stations[0].points[0];
  assert.equal(conflict.availability, 'unknown'); assert.equal(conflict.availabilityFreshness, 'conflict');
});
test('dynamic cache coalesces national downloads and recomputes point freshness on cached static queries', async () => {
  let time = at; let dynamicCalls = 0;
  const provider = createChargingProvider({ now: () => time, fetchImpl: async url => {
    if (url === DYNAMIC_CHARGING_ENDPOINT) { dynamicCalls++; return csvResponse([dynamicRow()]); } return json([record()]);
  } });
  const [a, b] = await Promise.all([provider.query(request), provider.query(request)]); assert.equal(dynamicCalls, 1); assert.equal(a.stations[0].points[0].availability, 'available'); assert.equal(b.availabilityConnected, true);
  time += 180000;
  const cached = await provider.query(request); assert.equal(dynamicCalls, 1); assert.equal(cached.dynamicStatus, 'cached'); assert.equal(cached.stations[0].points[0].availability, 'unknown'); assert.equal(cached.stations[0].points[0].availabilityFreshness, 'stale');
});
test('dynamic outage preserves static discovery; failures cooldown, off switch and clearing prevent inappropriate reuse', async () => {
  let time = at; let calls = 0;
  const dynamic = createDynamicChargingProvider({ now: () => time, fetchImpl: async () => { calls++; throw new Error('offline'); } });
  const provider = createChargingProvider({ now: () => time, dynamicProvider: dynamic, fetchImpl: async () => json([record()]) });
  const result = await provider.query(request); assert.equal(result.status, 'ready'); assert.equal(result.availabilityConnected, false); assert.equal(result.dynamicStatus, 'unavailable'); assert.equal(result.stations.length, 1);
  await dynamic.query(); assert.equal(calls, 1); time += 300001; await dynamic.query(); assert.equal(calls, 2);
  dynamic.clear(); await dynamic.query(); assert.equal(calls, 3);
  const off = createDynamicChargingProvider({ enabled: false, fetchImpl: async () => { throw new Error('must not fetch'); } }); assert.equal((await off.query()).status, 'disabled');
  let successCalls = 0; const good = createDynamicChargingProvider({ now: () => time, fetchImpl: async () => { successCalls++; return csvResponse([dynamicRow()]); } });
  await good.query(); await good.query(); assert.equal(successCalls, 1); good.clear(); await good.query(); assert.equal(successCalls, 2);
});
test('dynamic CSV handles quotes/CRLF, strict headers, invalid dates and streaming size bounds', async () => {
  const validQuoted = new Response(`${csvHeader},extra\r\n"FRABC00101",en_service,libre,"2026-10-01 11:59:30.123456+00:00",,fonctionnel,,,"quoted, value\nnext line"\r\n`);
  const valid = createDynamicChargingProvider({ now: () => at, fetchImpl: async () => validQuoted }); assert.equal((await valid.query()).status, 'ready');
  for (const response of [new Response('wrong,header\na,b'), new Response(`${csvHeader}\n"unclosed`), csvResponse([dynamicRow('FRABC00101', 'en_service', 'libre', '2026-02-30T12:00:00Z')]), new Response('small', { headers: { 'content-length': `${17 * 1024 * 1024}` } }), new Response('x'.repeat(16 * 1024 * 1024 + 1))]) {
    const provider = createDynamicChargingProvider({ now: () => at, fetchImpl: async () => response }); assert.equal((await provider.query()).status, 'unavailable');
  }
});
