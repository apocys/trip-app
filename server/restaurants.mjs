import { isIP } from 'node:net';
import { RequestError } from '../shared/planner.mjs';
import { validCoordinates } from './geography.mjs';

export const RESTAURANT_ENDPOINT = 'https://overpass-api.de/api/interpreter';
export const RESTAURANT_SOURCE = Object.freeze({ name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', attribution: '© OpenStreetMap contributors · ODbL' });
const LIMITS = Object.freeze({ intervalMs: 2000, timeoutMs: 7000, responseBytes: 131072, dailyRequests: 40, dailyBytes: 5000000, cacheEntries: 50, cacheMs: 900000 });
const sharedLane = { active: false, lastStart: -Infinity, day: '', requests: 0, bytes: 0, cache: new Map(), pending: new Map() };
const clean = (value, limit = 240) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, limit) : '';

function publicHost(host) {
  return host.length <= 253 && host.includes('.') && /^[a-z0-9.-]+$/i.test(host) && !isIP(host)
    && !/^(?:\d+\.)*\d+$/.test(host) && !/(?:^|\.)(?:localhost|local|internal|lan|home|invalid)$/.test(host)
    && host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part));
}

function serviceUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('TRIP_RESTAURANT_ENDPOINT must be an absolute HTTPS service URL.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !publicHost(url.hostname)) {
    throw new Error('Restaurant discovery requires a public HTTPS hostname without credentials, query parameters or fragments.');
  }
  return url;
}

export function restaurantConfiguration(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const configured = typeof env.TRIP_RESTAURANT_ENDPOINT === 'string' && Boolean(env.TRIP_RESTAURANT_ENDPOINT.trim());
  const endpoint = serviceUrl(configured ? env.TRIP_RESTAURANT_ENDPOINT.trim() : RESTAURANT_ENDPOINT);
  const publicHosts = ['overpass.kumi.systems', 'overpass.private.coffee', 'overpass.osm.ch', 'overpass.nchc.org.tw', 'overpass.openstreetmap.ru', 'overpass.openstreetmap.fr', 'overpass.osm.jp', 'overpass.osm.rambler.ru', 'overpass.osm.vi-di.fr'];
  if (production && configured && (endpoint.hostname === 'overpass-api.de' || endpoint.hostname.endsWith('.overpass-api.de') || publicHosts.includes(endpoint.hostname))) {
    throw new Error('Shared public Overpass servers cannot be configured as a production restaurant backend.');
  }
  return { endpoint: endpoint.href, configured, mode: configured ? 'configured' : 'development-reference',
    enabled: production ? configured && env.TRIP_RESTAURANTS_ENABLED === 'true' && env.TRIP_RESTAURANT_SOURCE_APPROVED === 'true' : env.TRIP_RESTAURANTS_ENABLED !== 'false' };
}

export function validateRestaurantQuery(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['coordinates', 'radiusMeters'].includes(key))
    || !validCoordinates(input.coordinates) || (input.radiusMeters !== undefined && ![500, 1000, 2000].includes(input.radiusMeters))) {
    throw new RequestError('Use numeric WGS84 coordinates and a restaurant radius of 500, 1000 or 2000 metres.', ['coordinates', 'radiusMeters'], 'INVALID_RESTAURANT_QUERY');
  }
  return { coordinates: input.coordinates.slice(), radiusMeters: input.radiusMeters ?? 1000 };
}

function reportedWebsite(value) {
  const text = clean(value, 500);
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password && publicHost(url.hostname) ? url.href : null;
  } catch { return null; }
}

function reportedPhone(value) {
  const phone = clean(value, 80).replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

function sourceTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().replace('.000Z', 'Z') === value.replace('.000Z', 'Z') ? value : null;
}

function distanceMeters(a, b) {
  const radians = value => value * Math.PI / 180;
  const latA = radians(a[1]), latB = radians(b[1]);
  const h = Math.sin((latB - latA) / 2) ** 2 + Math.cos(latA) * Math.cos(latB) * Math.sin(radians(b[0] - a[0]) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)));
}

function parsePlaces(payload, request) {
  if (!payload || !Array.isArray(payload.elements) || payload.remark) throw new Error('restaurant-response-format');
  const seen = new Set(); const candidates = [];
  for (const element of payload.elements.slice(0, 80)) {
    const type = element?.type, id = element?.id, tags = element?.tags;
    if (!['node', 'way', 'relation'].includes(type) || !Number.isSafeInteger(id) || id <= 0 || !tags || typeof tags !== 'object' || Array.isArray(tags)) continue;
    const name = clean(tags.name, 160), kind = tags.amenity;
    if (!name || !['restaurant', 'fast_food', 'cafe'].includes(kind)) continue;
    const coordinates = type === 'node' ? [element.lon, element.lat] : [element.center?.lon, element.center?.lat];
    if (!validCoordinates(coordinates)) continue;
    const distance = distanceMeters(request.coordinates, coordinates), key = `${type}:${id}`;
    if (distance > request.radiusMeters || seen.has(key)) continue;
    seen.add(key);
    const address = [clean(tags['addr:housenumber'], 30), clean(tags['addr:street'], 120)].filter(Boolean).join(' ');
    const locality = [clean(tags['addr:postcode'], 30), clean(tags['addr:city'], 80)].filter(Boolean).join(' ');
    candidates.push({ id: `osm-${type}-${id}`, osm: { type, id }, name, kind, coordinates,
      pointBasis: type === 'node' ? 'mapped-node' : 'geometry-center', distanceMeters: Math.round(distance),
      address: [address, locality].filter(Boolean).join(', ') || null,
      cuisine: clean(tags.cuisine, 120) || null, openingHours: clean(tags.opening_hours) || null,
      phone: reportedPhone(tags['contact:phone']) || reportedPhone(tags.phone),
      website: reportedWebsite(tags['contact:website']) || reportedWebsite(tags.website),
      sourceUrl: `https://www.openstreetmap.org/${type}/${id}`, rating: null, costCents: null,
      openingStatus: 'unknown', dietarySuitability: 'unknown', entranceVerified: false });
  }
  candidates.sort((a, b) => a.distanceMeters - b.distanceMeters || a.id.localeCompare(b.id));
  return { status: candidates.length ? 'ready' : 'no-data', candidates: candidates.slice(0, 12), osmBaseAt: sourceTimestamp(payload.osm3s?.timestamp_osm_base),
    truncated: payload.elements.length >= 80 || candidates.length > 12 };
}

/** Process-local pacing/cache plus a required persistent attempt budget in production. No queue/retries. */
export function createRestaurantProvider({ env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now(), timeoutMs = LIMITS.timeoutMs,
  intervalMs = LIMITS.intervalMs, lanes = sharedLane, dailyRequestLimit = LIMITS.dailyRequests, dailyByteLimit = LIMITS.dailyBytes, budget = null } = {}) {
  const config = restaurantConfiguration(env);
  const production = env.NODE_ENV === 'production';
  const budgetReady = typeof budget?.reserve === 'function';
  const enabled = config.enabled && (!production || budgetReady);
  const timeout = Number.isFinite(timeoutMs) ? Math.max(1, Math.min(LIMITS.timeoutMs, timeoutMs)) : LIMITS.timeoutMs;
  const spacing = Number.isFinite(intervalMs) ? Math.max(LIMITS.intervalMs, intervalMs) : LIMITS.intervalMs;
  const maxRequests = Number.isFinite(dailyRequestLimit) ? Math.max(0, Math.min(LIMITS.dailyRequests, Math.floor(dailyRequestLimit))) : LIMITS.dailyRequests;
  const maxBytes = Number.isFinite(dailyByteLimit) ? Math.max(0, Math.min(LIMITS.dailyBytes, Math.floor(dailyByteLimit))) : LIMITS.dailyBytes;
  lanes.cache ??= new Map(); lanes.pending ??= new Map();
  lanes.active ??= false; lanes.lastStart ??= -Infinity;
  lanes.day ??= ''; lanes.requests ??= 0; lanes.bytes ??= 0;
  function capabilities() {
    return { enabled, mode: config.mode, source: RESTAURANT_SOURCE, dataMode: 'reported-places', coverage: 'limited',
      processLocalLimits: true, persistentBudgetRequired: production, persistentBudgetControlled: production && budgetReady,
      limitScope: production ? 'single-host persistent attempts; process-local pacing and response limits' : 'process-local development reference limits', minimumIntervalMs: spacing,
      maxDailyRequests: maxRequests, maxDailyResponseBytes: maxBytes, maxResponseBytes: LIMITS.responseBytes,
      maxCandidates: 12, radiusOptions: [500, 1000, 2000], ratings: false, prices: false, availability: false, entrancesVerified: false };
  }
  async function query(input) {
    const request = validateRestaurantQuery(input);
    const base = { candidates: [], dataMode: 'reported-places', source: RESTAURANT_SOURCE, coverage: 'limited', truncated: false,
      fetchedAt: null, osmBaseAt: null, fromCache: false };
    if (!enabled) return { ...base, status: 'disabled' };
    const key = `${config.endpoint}:${request.radiusMeters}:${request.coordinates.join(',')}`;
    const cached = lanes.cache.get(key);
    if (cached && now() - cached.at >= 0 && now() - cached.at < LIMITS.cacheMs) return structuredClone({ ...base, ...cached.data, fromCache: true });
    if (cached) lanes.cache.delete(key);
    if (lanes.pending.has(key)) return structuredClone(await lanes.pending.get(key));
    if (lanes.active || now() - lanes.lastStart < spacing) return { ...base, status: 'busy', retryAfterMs: Math.max(100, spacing - (now() - lanes.lastStart)) };
    const day = new Date(now()).toISOString().slice(0, 10);
    if (lanes.day !== day) { lanes.day = day; lanes.requests = 0; lanes.bytes = 0; }
    // Reserve the maximum response before dispatch. Failed and oversized responses consume the reservation too.
    if (lanes.requests >= maxRequests || lanes.bytes + LIMITS.responseBytes > maxBytes) return { ...base, status: 'budget-exhausted' };
    lanes.requests++; lanes.bytes += LIMITS.responseBytes;
    lanes.active = true; lanes.lastStart = now();
    const controller = new AbortController(); let timer;
    const task = Promise.resolve().then(async () => {
      try {
        // Reserve inside the shared lane before dispatch; no timeout can launch a late unbudgeted fetch.
        if (production && await budget.reserve('restaurants') !== true) return { ...base, status: 'budget-exhausted' };
        const work = async () => {
          const [lon, lat] = request.coordinates;
          // `out tags` omits node coordinates. Body retains mapped nodes; center supplies only unverified way/relation bounding-box centers.
          const queryText = `[out:json][timeout:5];nwr["amenity"~"^(restaurant|fast_food|cafe)$"](around:${request.radiusMeters},${lat},${lon});out body center 80;`;
          lanes.lastStart = now();
          const response = await fetchImpl(config.endpoint, { method: 'POST', redirect: 'error', signal: controller.signal,
            headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Miloroute-Restaurant-Preview/0.1 (+https://github.com/apocys/trip-app)' },
            body: new URLSearchParams({ data: queryText }).toString() });
          if (!response.ok || !response.body || Number(response.headers.get('content-length')) > LIMITS.responseBytes) throw new Error('restaurant-response');
          const reader = response.body.getReader(); const chunks = []; let bytes = 0;
          const cancel = () => { void reader.cancel().catch(() => {}); };
          controller.signal.addEventListener('abort', cancel, { once: true });
          if (controller.signal.aborted) cancel();
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              bytes += value.byteLength;
              if (bytes > LIMITS.responseBytes) { void reader.cancel().catch(() => {}); throw new Error('restaurant-response-size'); }
              chunks.push(value);
            }
          } finally { controller.signal.removeEventListener('abort', cancel); reader.releaseLock(); }
          return parsePlaces(JSON.parse(Buffer.concat(chunks).toString('utf8')), request);
        };
        const result = await Promise.race([work(), new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('restaurant-timeout')); }, timeout); })]);
        const fetchedAt = new Date(now()).toISOString();
        const data = { ...base, ...result, fetchedAt, osmBaseAt: result.osmBaseAt && Date.parse(result.osmBaseAt) <= Date.parse(fetchedAt) ? result.osmBaseAt : null };
        if (lanes.cache.size >= LIMITS.cacheEntries) lanes.cache.delete(lanes.cache.keys().next().value);
        lanes.cache.set(key, { at: now(), data: structuredClone(data) });
        return data;
      } catch { return { ...base, status: 'unavailable' }; }
      finally { clearTimeout(timer); controller.abort(); lanes.active = false; lanes.pending.delete(key); }
    });
    lanes.pending.set(key, task);
    return structuredClone(await task);
  }
  return { query, capabilities, clear: () => { lanes.cache.clear(); } };
}
