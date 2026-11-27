import { isIP } from 'node:net';
import { RequestError } from '../shared/planner.mjs';
import { validCoordinates } from './geography.mjs';
import { restaurantConfiguration, RESTAURANT_SOURCE } from './restaurants.mjs';
import { checkRequest, createRequestCoalescer, PlanningLimitError } from './request-lifetime.mjs';
import {overpassChAuthentication} from './overpass-ch.mjs';

const LIMITS = Object.freeze({ radiusMeters: 15000, timeoutMs: 7000, intervalMs: 2000, responseBytes: 131072, dailyRequests: 20, cacheMs: 900000 });
const sharedLane = { active: false, lastStart: -Infinity, day: '', requests: 0, cache: new Map(), pending: new Map() };
const clean = (value, max = 240) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max) : '';
const ownValues = value => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value)) && Reflect.ownKeys(value).every(key => typeof key === 'string' && Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'));

export function validateMotorwayAreasQuery(input) {
  if (!ownValues(input) || Reflect.ownKeys(input).length !== 2 || !Object.hasOwn(input, 'coordinates') || !Object.hasOwn(input, 'radiusMeters')
    || !Array.isArray(input.coordinates) || Object.getPrototypeOf(input.coordinates) !== Array.prototype || input.coordinates.length !== 2 || Reflect.ownKeys(input.coordinates).length !== 3
    || ![0, 1].every(index => Object.hasOwn(Object.getOwnPropertyDescriptor(input.coordinates, String(index)) ?? {}, 'value'))
    || !validCoordinates(input.coordinates) || input.radiusMeters !== LIMITS.radiusMeters) {
    throw new RequestError('Choose a numeric WGS84 point and the fixed 15000 metre motorway search radius.', ['coordinates', 'radiusMeters'], 'INVALID_MOTORWAY_QUERY');
  }
  return { coordinates: input.coordinates.slice(), radiusMeters: LIMITS.radiusMeters };
}

function distance(a, b) {
  const r = Math.PI / 180, h = Math.sin((b[1] - a[1]) * r / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin((b[0] - a[0]) * r / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)));
}
function website(value) {
  try {
    const url = new URL(clean(value, 500)), host = url.hostname;
    return url.protocol === 'https:' && !url.username && !url.password && host.includes('.') && !isIP(host)
      && !/(?:^|\.)(?:localhost|local|internal|lan|home|invalid)$/.test(host)
      && /^[a-z0-9.-]+$/i.test(host) && host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part)) ? url.href : null;
  } catch { return null; }
}
function phone(value) {
  const text = clean(value, 80).replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(text) ? text : null;
}
function reportedAddress(tags) {
  const full = clean(tags['addr:full'], 500);
  if (full) return full;
  const street = [clean(tags['addr:housenumber'], 30), clean(tags['addr:street'], 120)].filter(Boolean).join(' ');
  const locality = [clean(tags['addr:postcode'], 30), clean(tags['addr:city'], 80)].filter(Boolean).join(' ');
  return [street, locality].filter(Boolean).join(', ') || null;
}
const diet = value => ['yes', 'only', 'no'].includes(value) ? value : null;
function place(element, request, area) {
  const tags = element?.tags, type = element?.type, id = element?.id;
  if (!['node', 'way', 'relation'].includes(type) || !Number.isSafeInteger(id) || id <= 0 || !ownValues(tags)) return null;
  const name = clean(tags.name, 160), kind = area ? tags.highway : tags.amenity;
  const coordinates = type === 'node' ? [element.lon, element.lat] : [element.center?.lon, element.center?.lat];
  if (!name || !(area ? ['services', 'rest_area'] : ['restaurant', 'fast_food', 'cafe']).includes(kind) || !validCoordinates(coordinates)) return null;
  const meters = distance(request.coordinates, coordinates);
  if (area && meters > request.radiusMeters) return null;
  return { id: `osm-${type}-${id}`, name, address: reportedAddress(tags), kind, coordinates, pointBasis: type === 'node' ? 'mapped-node' : 'geometry-center',
    sourceUrl: `https://www.openstreetmap.org/${type}/${id}`, distanceMeters: Math.round(meters),
    phone: phone(tags['contact:phone']) ?? phone(tags.phone), website: website(tags['contact:website']) ?? website(tags.website), openingHours: clean(tags.opening_hours) || null,
    reportedDiet: { vegetarian: diet(tags['diet:vegetarian']), vegan: diet(tags['diet:vegan']) }, dietaryEvidence: 'reported-osm-tags', dietarySuitability: 'unknown',
    rating: null, mealPriceCents: null, openingStatus: 'unknown', entranceVerified: false, carriagewayVerified: false };
}
function groups(payload) {
  if (!payload || !Array.isArray(payload.elements) || payload.elements.length > 142 || Object.hasOwn(payload, 'remark')) throw new Error('motorway-response-format');
  const result = [], current = []; let truncated = false;
  for (const element of payload.elements) {
    if (element?.type !== 'count') { current.push(element); continue; }
    const limit = result.length === 0 ? 20 : 120, tags = element.tags;
    if (result.length >= 2 || !tags || !['nodes', 'ways', 'relations', 'total'].every(key => typeof tags[key] === 'string' && /^(?:0|[1-9]\d*)$/.test(tags[key]) && Number.isSafeInteger(Number(tags[key])))) throw new Error('motorway-response-count');
    const total = Number(tags.total), counts = { nodes: 0, ways: 0, relations: 0 }, identities = new Set();
    if (total !== Number(tags.nodes) + Number(tags.ways) + Number(tags.relations) || current.length !== Math.min(limit, total)) throw new Error('motorway-response-framing');
    for (const row of current) {
      if (!['node', 'way', 'relation'].includes(row?.type) || identities.has(`${row.type}:${row.id}`)) throw new Error('motorway-response-framing');
      identities.add(`${row.type}:${row.id}`); counts[{ node: 'nodes', way: 'ways', relation: 'relations' }[row.type]]++;
    }
    if (Object.keys(counts).some(key => counts[key] > Number(tags[key]) || total <= limit && counts[key] !== Number(tags[key]))) throw new Error('motorway-response-framing');
    truncated ||= total > limit; result.push(current.splice(0));
  }
  if (result.length !== 2 || current.length) throw new Error('motorway-response-framing');
  return { areas: result[0], food: result[1], truncated };
}

/** Bounded discovery with shared restaurant attempt admission in production.
 * Nearby food means proximity, never same-carriageway access. */
export function createMotorwayAreasProvider({ env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now(), lanes = sharedLane, budget = null } = {}) {
  // This adapter speaks Overpass QL. The optional France meal catalogue has no motorway-area protocol.
  const config = restaurantConfiguration({...env,TRIP_RESTAURANT_FORMAT:'overpass'});
  const authentication=overpassChAuthentication(env,config.endpoint,'overpass');
  const production = env.NODE_ENV === 'production', optedIn = env.TRIP_MOTORWAY_AREAS_ENABLED === 'true';
  const budgetReady = typeof budget?.reserve === 'function';
  const enabled = env.TRIP_RESTAURANT_FORMAT !== 'geodatamine-france' && config.enabled && (!production || optedIn && budgetReady);
  const disabledReason = env.TRIP_RESTAURANT_FORMAT === 'geodatamine-france' ? 'source-disabled' : production && !optedIn ? 'not-enabled' : !config.enabled ? 'source-disabled' : production && !budgetReady ? 'persistent-budget-unavailable' : null;
  lanes.cache ??= new Map(); lanes.pending ??= new Map(); lanes.active ??= false; lanes.lastStart ??= -Infinity; lanes.day ??= ''; lanes.requests ??= 0;
  const coalescer = createRequestCoalescer({ pending: lanes.pending, maxPending: 1 });
  const base = () => ({ candidates: [], dataMode: 'reported-motorway-areas', source: RESTAURANT_SOURCE, coverage: 'limited', proximityOnly: true, fetchedAt: null, expiresAt: null, fromCache: false, truncated: false });
  async function query(input, options = {}) {
    checkRequest(options); const request = validateMotorwayAreasQuery(input), empty = base();
    if (!enabled) return { ...empty, status: 'disabled' };
    const key = `${authentication.scope}:${config.endpoint}:${request.coordinates.join(',')}`, clock = now(), cached = lanes.cache.get(key);
    if (cached && clock >= Date.parse(cached.fetchedAt) && clock < Date.parse(cached.expiresAt)) return structuredClone({ ...cached, fromCache: true });
    if (cached) lanes.cache.delete(key);
    const busy = { ...empty, status: 'busy', retryAfterMs: Math.max(100, LIMITS.intervalMs - (clock - lanes.lastStart)) };
    if (!lanes.pending.has(key) && (lanes.active || clock - lanes.lastStart < LIMITS.intervalMs)) return busy;
    return coalescer.run(key, options, async lifetime => {
      lifetime.check(); const day = new Date(now()).toISOString().slice(0, 10);
      if (lanes.day !== day) { lanes.day = day; lanes.requests = 0; }
      if (lanes.requests >= LIMITS.dailyRequests) return { ...empty, status: 'budget-exhausted' };
      lanes.active = true; lanes.lastStart = now();
      try {
        // The restaurants ledger caps combined 128 KiB attempts before any outbound work.
        if (await lifetime.admit('restaurants', production ? budget : undefined) !== true) return { ...empty, status: 'budget-exhausted' };
        lifetime.check(); lanes.requests++;
        const parsed = await lifetime.timeout(LIMITS.timeoutMs, async attempt => {
          const [lon, lat] = request.coordinates;
          const text = `[out:json][timeout:5];nwr["highway"~"^(services|rest_area)$"]["name"](around:15000,${lat},${lon})->.areas;.areas out body center 20;.areas out count;nwr(around.areas:500)["amenity"~"^(restaurant|fast_food|cafe)$"]["name"]->.food;.food out body center 120;.food out count;`;
          lanes.lastStart = now(); attempt.check();
          const response = await attempt.wait(fetchImpl(config.endpoint, { method: 'POST', redirect: 'error', signal: attempt.signal,
            headers: { ...authentication.headers, accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Miloroute-Motorway-Preview/0.1 (+https://github.com/apocys/trip-app)' }, body: new URLSearchParams({ data: text }).toString() }));
          return groups(await attempt.readJson(response, LIMITS.responseBytes));
        });
        lifetime.check(); const food = parsed.food.map(row => place(row, request, false)).filter(Boolean);
        const candidates = parsed.areas.map(row => place(row, request, true)).filter(Boolean).map(area => ({ ...area,
          nearbyFood: food.filter(venue => distance(area.coordinates, venue.coordinates) <= 500).map(venue => ({ ...venue, proximityOnly: true, distanceToAreaMeters: Math.round(distance(area.coordinates, venue.coordinates)) })) }));
        candidates.sort((a, b) => a.distanceMeters - b.distanceMeters || a.id.localeCompare(b.id));
        const fetched = now(), fetchedAt = new Date(fetched).toISOString(), result = { ...empty, status: candidates.length ? 'ready' : 'no-data', candidates, truncated: parsed.truncated, fetchedAt, expiresAt: new Date(fetched + LIMITS.cacheMs).toISOString() };
        lifetime.check(); if (lanes.cache.size >= 20) lanes.cache.delete(lanes.cache.keys().next().value); lanes.cache.set(key, structuredClone(result)); return result;
      } catch (error) { if (error instanceof PlanningLimitError) throw error; lifetime.check(); return { ...empty, status: 'unavailable' }; }
    }, busy, { onDrain: () => { lanes.active = false; } });
  }
  return { query, capabilities: () => ({ enabled, disabledReason, mode: config.mode, persistentBudgetRequired: production, persistentBudgetControlled: production && budgetReady, budgetProvider: 'restaurants',
    limitScope: production ? 'shared restaurant single-host persistent attempts; separate motorway process pacing' : 'process-local development reference limits', radiusMeters: LIMITS.radiusMeters, maximumResponseBytes: LIMITS.responseBytes, maximumDailyRequests: LIMITS.dailyRequests, minimumIntervalMs: LIMITS.intervalMs, productionReady: false }) };
}
