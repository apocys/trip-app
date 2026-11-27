import { createHash } from 'node:crypto';
import { checkRequest, createRequestCoalescer, PlanningLimitError } from './request-lifetime.mjs';

export const TOLL_ENDPOINT = 'https://apis.tollguru.com/toll/v2/complete-polyline-from-mapping-service';
export const TOLL_SOURCE = 'https://tollguru.com/toll-api-docs';
const VEHICLE = '2AxlesAuto';
const MAX_RESPONSE_BYTES = 1048576;
const DISCLOSURE = 'Provider toll estimate for the supplied complete route and a two-axle passenger car, not a guaranteed charge. Height, weight, discounts, toll-tag eligibility and current tariffs require confirmation. Fuel and parking costs are excluded.';

function validPoint(point) { return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90; }
function normalizeRequest(input, now) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['route', 'departureAt', 'paymentMethod'].includes(key))) throw new Error('invalid-toll-query');
  const route = input.route;
  if (!route || typeof route !== 'object' || Array.isArray(route) || route.type !== 'LineString' || Object.keys(route).some(key => !['type', 'coordinates'].includes(key)) || !Array.isArray(route.coordinates) || route.coordinates.length < 2 || route.coordinates.length > 20000 || !route.coordinates.every(validPoint)) throw new Error('invalid-toll-route');
  const paymentMethod = input.paymentMethod ?? 'cash';
  if (!['cash', 'tag'].includes(paymentMethod)) throw new Error('invalid-toll-payment');
  let departureAt;
  if (input.departureAt !== undefined) {
    if (typeof input.departureAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(input.departureAt) || !Number.isFinite(Date.parse(input.departureAt)) || Number(input.departureAt.slice(11, 13)) > 23 || Number(input.departureAt.slice(14, 16)) > 59 || Number(input.departureAt.slice(17, 19)) > 59 || new Date(Date.parse(input.departureAt.slice(0, 10))).toISOString().slice(0, 10) !== input.departureAt.slice(0, 10)) throw new Error('invalid-toll-departure');
    departureAt = new Date(Date.parse(input.departureAt)).toISOString();
  } else departureAt = new Date(Math.floor(now / 300000) * 300000).toISOString();
  return { route: structuredClone(route), departureAt, paymentMethod };
}

// A finite operator-set cutoff also covers trials that expire between two calls.
export function tollAccessCurrent(env, now) {
  const deadline = env.TRIP_TOLLGURU_ACCESS_UNTIL;
  if (!deadline) return env.NODE_ENV !== 'production';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(deadline)) return false;
  const end = Date.parse(deadline);
  return Number.isFinite(end) && new Date(end).toISOString() === deadline.replace('Z','.000Z') && now < end;
}

/** Google precision-5 encoding: GeoJSON is longitude/latitude; deltas encode latitude first. */
export function encodeTollPolyline(coordinates) {
  let previousLat = 0; let previousLon = 0; let result = '';
  function encode(delta) { let value = delta < 0 ? ~(delta << 1) : delta << 1; let output = ''; while (value >= 32) { output += String.fromCharCode((32 | value & 31) + 63); value >>>= 5; } return output + String.fromCharCode(value + 63); }
  for (const [lon, lat] of coordinates) { const latitude = Math.round(lat * 100000); const longitude = Math.round(lon * 100000); result += encode(latitude - previousLat) + encode(longitude - previousLon); previousLat = latitude; previousLon = longitude; }
  return result;
}

/**
 * Billable calls are off unless credentials, explicit enablement and a budget guard exist.
 * Official docs checked 2026-10-01: x-api-key; single-route polyline endpoint.
 * Polyline transaction pricing is custom: https://tollguru.com/faq/toll-api-transaction-count
 * Public Starter $80/5,000 is NOT a confirmed price for this endpoint.
 * @param {{env?: Record<string,string|undefined>, fetchImpl?: typeof fetch, now?: ()=>number, budget?: {reserve:(service:string)=>Promise<boolean>}, timeoutMs?:number, cacheMs?:number}} options
 */
export function createTollProvider({ env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now(), budget, timeoutMs = 8000, cacheMs = 600000 } = {}) {
  const rawKey = env.TRIP_TOLLGURU_KEY;
  const key = typeof rawKey === 'string' && /^[\x21-\x7e]{8,2048}$/.test(rawKey) ? rawKey : null;
  const enabled = env.TRIP_TOLLS_ENABLED === 'true'; const budgetReady = Boolean(budget && typeof budget.reserve === 'function');
  const cache = new Map(); const pending = new Map(); const requests = createRequestCoalescer({ pending });
  function capabilities() { return { provider: 'tollguru', configured: Boolean(enabled && key && budgetReady && tollAccessCurrent(env,now())), enabled, credentialConfigured: Boolean(key), budgetControlled: budgetReady,
    vehicleType: VEHICLE, paymentMethods: ['cash', 'tag'], quoteKind: 'provider-estimate', billing: 'custom-polyline-pricing', sourceUrl: TOLL_SOURCE }; }
  async function query(input, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    const request = normalizeRequest(input, now());
    const base = { provider: 'tollguru', quoteKind: 'provider-estimate', vehicleType: VEHICLE, paymentMethod: request.paymentMethod, departureAt: request.departureAt,
      currency: null, tollCents: null, hasTolls: null, fuelCents: null, observedAt: null, fromCache: false, sourceUrl: TOLL_SOURCE, disclosure: DISCLOSURE };
    if (!enabled || !budgetReady || !tollAccessCurrent(env,now())) return { ...base, status: 'disabled', configured: false };
    if (!key) return { ...base, status: 'not-configured', configured: false };
    const cacheKey = createHash('sha256').update(JSON.stringify({ coordinates: request.route.coordinates, vehicle: VEHICLE, departureAt: request.departureAt, paymentMethod: request.paymentMethod })).digest('hex');
    const cached = cache.get(cacheKey);
    if (cached && now() - cached.at < Math.min(Math.max(cacheMs, 300000), 900000)) return structuredClone({ ...cached.data, fromCache: true });
    return requests.run(cacheKey, options, async lifetime => {
      try {
        lifetime.check();
        const disabled = { ...base, status: 'disabled', configured: false };
        if (!tollAccessCurrent(env,now())) return disabled;
        const allowed = await lifetime.admit('tolls', budget); lifetime.check();
        if (!tollAccessCurrent(env,now())) return disabled;
        if (allowed !== true) return { ...base, status: 'budget-exhausted', configured: true };
        const polyline = encodeTollPolyline(request.route.coordinates);
        const body = JSON.stringify({ mapProvider: 'osm', polyline, vehicle: { type: VEHICLE }, departureTime: request.departureAt, includeParkingFee: false });
        if (Buffer.byteLength(body) > 524288) return { ...base, status: 'invalid-route-size', configured: true };
        const payload = await lifetime.timeout(timeoutMs, async active => {
          active.check();
          if (!tollAccessCurrent(env,now())) return null;
          const response = await active.wait(fetchImpl(TOLL_ENDPOINT, { method: 'POST', redirect: 'error', signal: active.signal, headers: { 'content-type': 'application/json', accept: 'application/json', 'x-api-key': key }, body }));
          return active.readJson(response, MAX_RESPONSE_BYTES);
        });
        lifetime.check();
        if (!tollAccessCurrent(env,now())) return disabled;
        if (!payload || payload.status !== 'ok' || !payload.route || typeof payload.route !== 'object' || Array.isArray(payload.route) || payload.routes !== undefined) throw new Error('toll-provider-schema');
        const observedAt = new Date(now()).toISOString();
        if (payload.route.polyline !== undefined && payload.route.polyline !== polyline) return { ...base, status: 'unmatched-route', configured: true, observedAt };
        if (payload.summary?.vehicleType !== undefined && payload.summary.vehicleType !== VEHICLE) return { ...base, status: 'unmatched-vehicle', configured: true, observedAt };
        const currency = payload.summary?.currency;
        if (currency !== 'EUR') return { ...base, status: 'unsupported-currency', configured: true, observedAt };
        const price = payload.route.costs?.[request.paymentMethod];
        const tollCents = typeof price === 'number' && Number.isFinite(price) && price >= 0 && price <= 100000 && !(payload.route.hasTolls === false && price > 0) ? Math.round((price + Number.EPSILON * Math.max(1, Math.abs(price))) * 100) : null;
        const data = { ...base, status: tollCents === null ? 'unknown' : 'ready', configured: true, currency: 'EUR', tollCents,
          hasTolls: typeof payload.route.hasTolls === 'boolean' ? payload.route.hasTolls : null, observedAt };
        lifetime.check();
        if (cache.size >= 32) cache.delete(cache.keys().next().value);
        cache.set(cacheKey, { at: now(), data }); return data;
      } catch (error) { if(error instanceof PlanningLimitError)throw error; return { ...base, status: 'unavailable', configured: true }; }
    }, { ...base, status: 'busy', configured: true });
  }
  return { query, capabilities };
}
