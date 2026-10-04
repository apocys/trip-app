import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { checkRequest, PlanningLimitError } from './request-lifetime.mjs';

const MAX_BYTES = 512 * 1024;
const MAX_VEHICLES = 5000;
const MAX_AGE_MS = 366 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SOURCE_HOSTS = new Set(['chargeprice.github.io', 'chargeprice.app', 'www.chargeprice.app', 'api.chargeprice.app', 'chargeprice.net', 'www.chargeprice.net']);
const unavailable = status => ({ status, vehicles: [], sourceUrl: null, observedAt: null });

function sourceUrl(value) {
  if (typeof value !== 'string' || value.length > 1000 || /[\u0000-\u0020\u007f]/.test(value)) throw new Error('invalid-source');
  const url = new URL(value);
  if (url.protocol !== 'https:' || !SOURCE_HOSTS.has(url.hostname) || url.username || url.password || url.port || url.search || url.hash) throw new Error('invalid-source');
  return url.href;
}

function observation(value, now) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('invalid-observation');
  const at = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== value || typeof now !== 'number' || !Number.isFinite(now)) throw new Error('invalid-observation');
  const today = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00.000Z`);
  return { value, fresh: at <= today && today - at <= MAX_AGE_MS };
}

async function readCatalog(filename) {
  const handle = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = await handle.stat();
    if (typeof process.getuid !== 'function' || stat.uid !== process.getuid() || !stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o777) !== 0o600 || stat.size > MAX_BYTES) throw new Error('unsafe-file');
    const buffer = Buffer.alloc(MAX_BYTES + 1); let bytes = 0;
    while (bytes < buffer.length) {
      const result = await handle.read(buffer, bytes, buffer.length - bytes, bytes);
      if (!result.bytesRead) break;
      bytes += result.bytesRead;
    }
    if (bytes > MAX_BYTES) throw new Error('oversized-file');
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytes)));
  } finally { await handle.close(); }
}

/**
 * Reads an operator-imported, contract-authorized catalog only. No inferred endpoint,
 * credentials, network, GPS, provider budget use or memory cache. Approval flags attest
 * contractual permission to persist and display the imported official vehicle records.
 */
export function createEvVehicleCatalog({ env = process.env, now = () => Date.now() } = {}) {
  async function query(/** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    if (env.TRIP_CHARGEPRICE_COMMERCIAL_APPROVED !== 'true' || env.TRIP_CHARGEPRICE_VEHICLES_APPROVED !== 'true') return unavailable('disabled');
    const filename = env.TRIP_CHARGEPRICE_VEHICLE_CATALOG_FILE;
    if (typeof filename !== 'string' || !path.isAbsolute(filename) || filename.includes('\0')) return unavailable('unavailable');
    try {
      const catalog = await readCatalog(filename);
      checkRequest(options);
      if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog) || catalog.version !== 1 || Object.keys(catalog).some(key => !['version', 'verifiedAt', 'sourceUrl', 'vehicles'].includes(key)) || !Array.isArray(catalog.vehicles) || catalog.vehicles.length > MAX_VEHICLES) throw new Error('invalid-catalog');
      const source = sourceUrl(catalog.sourceUrl); const observed = observation(catalog.verifiedAt, now());
      if (!observed.fresh) return unavailable('stale');
      const ids = new Set();
      const vehicles = catalog.vehicles.map(vehicle => {
        if (!vehicle || typeof vehicle !== 'object' || Array.isArray(vehicle) || Object.keys(vehicle).length !== 2 || Object.keys(vehicle).some(key => !['id', 'label'].includes(key)) || typeof vehicle.id !== 'string' || !UUID.test(vehicle.id) || typeof vehicle.label !== 'string') throw new Error('invalid-vehicle');
        const id = vehicle.id.toLowerCase();
        if (ids.has(id)) throw new Error('duplicate-vehicle');
        ids.add(id);
        const label = vehicle.label.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(/\s+/g, ' ');
        if (!label || label.length > 120) throw new Error('invalid-vehicle-label');
        return { id, label };
      });
      return { status: 'ready', vehicles, sourceUrl: source, observedAt: observed.value };
    } catch (error) { if(error instanceof PlanningLimitError)throw error; checkRequest(options); return unavailable('unavailable'); }
  }
  return { query };
}
