import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createEvVehicleCatalog } from '../server/ev-vehicles.mjs';

const day = '2026-10-01';
const now = () => Date.parse(`${day}T12:00:00.000Z`);
const id = '12345678-1234-4234-8234-123456789abc';
const catalog = () => ({ version: 1, verifiedAt: day, sourceUrl: 'https://chargeprice.github.io/chargeprice-api-docs/', vehicles: [{ id, label: 'Example Motors Touring 77 kWh' }] });
async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'miloroute-ev-catalog-'));
  const filename = path.join(directory, 'vehicles.json');
  const env = { TRIP_CHARGEPRICE_COMMERCIAL_APPROVED: 'true', TRIP_CHARGEPRICE_VEHICLES_APPROVED: 'true', TRIP_CHARGEPRICE_VEHICLE_CATALOG_FILE: filename };
  await writeFile(filename, JSON.stringify(catalog()), { mode: 0o600 });
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { directory, filename, env, provider: createEvVehicleCatalog({ env, now }) };
}

test('catalog remains disabled until both explicit contractual approval flags are present', async t => {
  const { env } = await fixture(t);
  for (const overrides of [{ TRIP_CHARGEPRICE_COMMERCIAL_APPROVED: undefined }, { TRIP_CHARGEPRICE_VEHICLES_APPROVED: 'false' }, { TRIP_CHARGEPRICE_COMMERCIAL_APPROVED: 'TRUE' }]) {
    const result = await createEvVehicleCatalog({ env: { ...env, ...overrides }, now }).query();
    assert.deepEqual(result, { status: 'disabled', vehicles: [], sourceUrl: null, observedAt: null });
  }
});

test('private licensed catalog exposes only official IDs, labels, safe source and observation date without caching', async t => {
  const { filename, provider } = await fixture(t);
  const result = await provider.query(); assert.equal(result.status, 'ready'); assert.equal(result.observedAt, day);
  assert.deepEqual(result.vehicles, [{ id, label: 'Example Motors Touring 77 kWh' }]); assert.ok(!JSON.stringify(result).includes(filename));
  const changed = catalog(); changed.vehicles[0].label = '\u202a Example Motors\u0000 Touring  77 kWh \u2069';
  await writeFile(filename, JSON.stringify(changed));
  assert.equal((await provider.query()).vehicles[0].label, 'Example Motors Touring 77 kWh');
  await rm(filename); assert.equal((await provider.query()).status, 'unavailable');
});

test('future or older-than-366-day catalogs expose no vehicle records or untrusted observation', async t => {
  const { filename, provider } = await fixture(t);
  const value = catalog(); value.verifiedAt = '2026-10-02'; await writeFile(filename, JSON.stringify(value));
  assert.deepEqual(await provider.query(), { status: 'stale', vehicles: [], sourceUrl: null, observedAt: null });
  value.verifiedAt = '2025-09-29'; await writeFile(filename, JSON.stringify(value)); assert.equal((await provider.query()).status, 'stale');
  value.verifiedAt = '2025-09-30'; await writeFile(filename, JSON.stringify(value)); assert.equal((await provider.query()).status, 'ready');
  value.verifiedAt = '2026-02-30'; await writeFile(filename, JSON.stringify(value)); assert.equal((await provider.query()).status, 'unavailable');
});

test('unsafe source URLs cannot introduce credential leaks, redirects or arbitrary upstream identities', async t => {
  const { filename, provider } = await fixture(t);
  for (const source of ['http://chargeprice.app', 'https://chargeprice.app.attacker.example', 'https://secret@chargeprice.app', 'https://chargeprice.app?token=secret', 'https://chargeprice.app/#secret', 'https://chargeprice.app:8443', 'https://169.254.169.254/', 'https://chargeprice.app/\nrecord']) {
    await writeFile(filename, JSON.stringify({ ...catalog(), sourceUrl: source }));
    const result = await provider.query(); assert.equal(result.status, 'unavailable', source); assert.ok(!JSON.stringify(result).includes('secret'));
  }
  await writeFile(filename, JSON.stringify({ ...catalog(), sourceUrl: 'https://api.chargeprice.app/v1/vehicles' })); assert.equal((await provider.query()).status, 'ready');
});

test('missing, relative, symlinked, nonprivate and oversized files fail closed', async t => {
  const { directory, filename, env, provider } = await fixture(t);
  for (const mode of [0o644, 0o400, 0o700]) { await chmod(filename, mode); assert.equal((await provider.query()).status, 'unavailable'); }
  await chmod(filename, 0o600); await writeFile(filename, ' '.repeat(512 * 1024 + 1)); assert.equal((await provider.query()).status, 'unavailable');
  await rm(filename); const actual = path.join(directory, 'actual.json'); await writeFile(actual, JSON.stringify(catalog()), { mode: 0o600 }); await symlink(actual, filename); assert.equal((await provider.query()).status, 'unavailable');
  assert.equal((await createEvVehicleCatalog({ env: { ...env, TRIP_CHARGEPRICE_VEHICLE_CATALOG_FILE: 'relative.json' }, now }).query()).status, 'unavailable');
  assert.equal((await readFile(actual, 'utf8')), JSON.stringify(catalog()));
});

test('duplicates, invalid UUIDs, malformed schemas and excessive vehicle counts never become partial recommendations', async t => {
  const { filename, provider } = await fixture(t);
  const values = [
    { ...catalog(), version: 2 }, { ...catalog(), secret: 'hidden' }, { ...catalog(), vehicles: [{ id: 'manual-text', label: 'Example' }] },
    { ...catalog(), vehicles: [{ id, label: 'Example' }, { id: id.toUpperCase(), label: 'Other variant' }] },
    { ...catalog(), vehicles: [{ id, label: ' '.repeat(10) }] }, { ...catalog(), vehicles: [{ id, label: 'x'.repeat(121) }] },
    { ...catalog(), vehicles: [{ id, label: 'Example', batteryKwh: 77 }] }, { ...catalog(), vehicles: Array.from({ length: 5001 }, () => ({ id, label: 'Example' })) },
  ];
  for (const value of values) { await writeFile(filename, JSON.stringify(value)); assert.equal((await provider.query()).status, 'unavailable'); }
  await writeFile(filename, '{broken'); assert.equal((await provider.query()).status, 'unavailable');
});

test('the 5000-record boundary remains bounded and local reads never invoke network or paid-provider reservations', async t => {
  const { filename, provider } = await fixture(t);
  const value = catalog(); value.vehicles = Array.from({ length: 5000 }, (_, index) => ({ id: `12345678-1234-4234-8234-${index.toString(16).padStart(12, '0')}`, label: `Fixture variant ${index}` }));
  await writeFile(filename, JSON.stringify(value));
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Network access is not permitted for imported catalog reads'); };
  t.after(() => { globalThis.fetch = original; });
  const result = await provider.query(); assert.equal(result.status, 'ready'); assert.equal(result.vehicles.length, 5000); assert.equal(calls, 0);
});
