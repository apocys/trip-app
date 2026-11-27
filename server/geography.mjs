import { createHash } from 'node:crypto';
import { checkRequest, createRequestCoalescer, PlanningLimitError } from './request-lifetime.mjs';
import { IGN_ROUTE_SOURCE } from '../public/ign-route-source.mjs';
import { isIP } from 'node:net';
import { RequestError } from '../shared/planner.mjs';
import { normalizeIgnGuidance, normalizeOsrmGuidance, normalizeTomtomGuidance } from './guidance.mjs';

// Origins and paths are code-owned. Client input never selects a URL or profile.
export const GEOCODE_ENDPOINT = 'https://data.geopf.fr/geocodage/search';
export const REVERSE_ENDPOINT = 'https://data.geopf.fr/geocodage/reverse';
export const IGN_ROUTE_ENDPOINT = 'https://data.geopf.fr/navigation/itineraire';
export const TOMTOM_ROUTE_ENDPOINT = 'https://api.tomtom.com/routing/1/calculateRoute/';
export const TOMTOM_ROUTE_SOURCE = Object.freeze({ name: 'TomTom Routing', url: 'https://www.tomtom.com/legal/copyrights/', attribution: '© TomTom', termsUrl: 'https://docs.tomtom.com/legal/terms-and-conditions' });
export const ROUTE_ENDPOINT = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
export const GEOCODE_SOURCE = Object.freeze({ name: 'IGN Géoplateforme · BAN / BD TOPO', url: 'https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/', attribution: 'IGN · Base Adresse Nationale · BD TOPO' });
export const ROUTE_SOURCE = Object.freeze({ name: 'OSRM · FOSSGIS reference server', url: 'https://routing.openstreetmap.de/about.html', attribution: '© OpenStreetMap contributors · OSRM · FOSSGIS', fixMapUrl: 'https://www.openstreetmap.org/fixthemap' });
const sharedLanes = { geocode: { active: false, lastStart: -Infinity }, route: { active: false, lastStart: -Infinity } };
const MAX_CACHE = 100;
const clipped=(value,max)=>value.slice(0,max).replace(/[\uD800-\uDBFF]$/,'');
const cleanText = value => typeof value === 'string' ? clipped(value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim(),240) : '';
const idFor = value => createHash('sha256').update(value).digest('hex').slice(0, 20);
function placeText(value) {
  const text=cleanText(value);
  if(/^[+-]?\d{1,3}(?:\.\d+)?\s*[,;]\s*[+-]?\d{1,3}(?:\.\d+)?$/.test(text))return '';
  return text.replace(/\(?[+-]?\d{1,3}\.\d+\s*[,;]\s*[+-]?\d{1,3}\.\d+\)?/g,'').replace(/\s*[·,;]\s*$/,'').trim();
}

// IGN named places use arrays for locality and category; BAN addresses use
// strings. Keep the most specific reported value, never the traveller's query.
function namedPlace(properties) {
  const first=value=>Array.isArray(value)?value.slice(0,5).map(placeText).find(Boolean)??'':placeText(value);
  const name=placeText(properties?.toponym);
  if(!name||properties?._type!=='poi'&&placeText(properties?.label))return null;
  const displayName=clipped(name,100);
  const category=clipped(first(properties?.category),60),city=first(properties?.city);
  const postcode=first(properties?.postcode);
  const locality=clipped([/^\d{5}$/.test(postcode)?postcode:'',city].filter(Boolean).join(' '),70);
  const context=[category,locality].filter(Boolean).join(' · ');
  return {label:[displayName,context].filter(Boolean).join(' · '),displayName,context};
}

export function validCoordinates(value) {
  return Array.isArray(value) && value.length === 2 && value.every(n => typeof n === 'number' && Number.isFinite(n)) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

export function validateReverseQuery(lon, lat) {
  const numeric = value => typeof value === 'string' && /^[+-]?\d{1,3}(?:\.\d{1,12})?$/.test(value);
  if (!numeric(lon) || !numeric(lat) || !validCoordinates([Number(lon), Number(lat)])) {
    throw new RequestError('Use valid longitude and latitude.', ['lon', 'lat'], 'INVALID_REVERSE_QUERY');
  }
  return [Number(lon), Number(lat)];
}

/** Only operator configuration can select this destination; it is never client input. */
export function routingConfiguration(env = process.env) {
  const provider=env.TRIP_ROUTING_PROVIDER??'osrm';
  if (!['osrm', 'tomtom', 'ign'].includes(provider)) throw new Error('TRIP_ROUTING_PROVIDER must be ign, osrm or tomtom.');
  if (provider === 'ign') return { endpoint: IGN_ROUTE_ENDPOINT, provider, configured: true, mode: 'configured', enabled: true };
  if(provider==='tomtom'){
    const key=typeof env.TRIP_TOMTOM_KEY==='string'?env.TRIP_TOMTOM_KEY.trim():'';
    const validKey=/^[A-Za-z0-9_-]{8,256}$/.test(key);
    return {endpoint:TOMTOM_ROUTE_ENDPOINT,provider:'tomtom',apiKey:validKey?key:null,configured:true,mode:'configured',enabled:env.TRIP_TOMTOM_ROUTING_ENABLED==='true'&&validKey};
  }
  const production = env.NODE_ENV === 'production';
  const raw = env.TRIP_OSRM_BASE_URL;
  if (!raw) return { endpoint: ROUTE_ENDPOINT, configured: false, mode: 'reference', enabled: !production && env.TRIP_REFERENCE_ROUTING_ENABLED !== 'false' };
  let url;
  try { url = new URL(raw); } catch { throw new Error('TRIP_OSRM_BASE_URL must be an absolute service URL.'); }
  const localHost = ['localhost', '127.0.0.1', '[::1]', 'osrm'].includes(url.hostname) || (isIP(url.hostname) === 4 && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname));
  if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHost && env.TRIP_OSRM_ALLOW_PRIVATE_HTTP === 'true'))) {
    throw new Error('Routing requires HTTPS, or explicitly approved private HTTP without credentials or query parameters.');
  }
  if (['routing.openstreetmap.de', 'router.project-osrm.org'].includes(url.hostname)) throw new Error('Public reference routing servers cannot be configured as a production backend.');
  const prefix = url.pathname.replace(/\/+$/, '');
  url.pathname = `${prefix}/route/v1/driving/`;
  return { endpoint: url.href, configured: true, mode: 'configured', enabled: true };
}

export function validateGeocodeQuery(value) {
  if (typeof value !== 'string' || value.trim().length < 3 || value.length > 200 || /[\u0000-\u001f\u007f]|(?:https?:|file:|ftp:|\/\/)/i.test(value)) {
    throw new RequestError('Enter an address or place name between 3 and 200 characters.', ['q'], 'INVALID_LOCATION_QUERY');
  }
  return value.trim().replace(/\s+/g, ' ');
}

export function validateRouteRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !['origin', 'destination', 'waypoints'].includes(k))) {
    throw new RequestError('Send an origin, a destination and optional ordered stops.', ['origin', 'destination', 'waypoints'], 'INVALID_ROUTE_REQUEST');
  }
  const point = (value,key) => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !['label', 'coordinates'].includes(k)) || !validCoordinates(value.coordinates) || typeof value.label !== 'string' || !value.label.trim() || value.label.length > 240 || /[\u0000-\u001f\u007f]/.test(value.label)) {
      throw new RequestError('Use a label and numeric WGS84 coordinates [longitude, latitude].', [key], 'INVALID_ROUTE_POINT');
    }
    return { label: value.label.trim(), coordinates: value.coordinates.slice() };
  };
  const origin=point(input.origin,'origin'),destination=point(input.destination,'destination');
  if(input.waypoints!==undefined){
    if(!Array.isArray(input.waypoints)||input.waypoints.length>8)throw new RequestError('Use at most eight ordered stops.', ['waypoints'], 'INVALID_ROUTE_WAYPOINTS');
    return {origin,destination,waypoints:Array.from(input.waypoints,(value,index)=>point(value,`waypoints.${index}`))};
  }
  return {origin,destination};
}

function separationMeters(a, b) {
  const longitude = (a[0] - b[0]) * Math.cos((a[1] + b[1]) * Math.PI / 360);
  return 111195 * Math.hypot(longitude, a[1] - b[1]);
}

function ignSnap(value) {
  if (typeof value !== 'string' || !/^-?\d{1,3}(?:\.\d+)?, *-?\d{1,2}(?:\.\d+)?$/.test(value)) throw new Error('provider-snap');
  const point = value.split(',').map(Number);
  if (!validCoordinates(point)) throw new Error('provider-snap');
  return point;
}

// Simplify bounded blocks in a local metre projection. Keep the ordered
// stop and instruction vertices, and bound lateral error through every bend.
function simplifyIgnShape(points, pinned, toleranceMeters) {
  const shape = [points[0]];
  const append = (from, to) => {
    const start = points[from], end = points[to];
    const eastScale = Math.cos((start[1] + end[1]) * Math.PI / 360) * 111195;
    const east = (end[0] - start[0]) * eastScale, north = (end[1] - start[1]) * 111195;
    const squared = east * east + north * north;
    let furthest = -1, maximum = toleranceMeters * toleranceMeters;
    for (let i = from + 1; i < to; i++) {
      const x = (points[i][0] - start[0]) * eastScale, y = (points[i][1] - start[1]) * 111195;
      const fraction = squared ? Math.max(0, Math.min(1, (x * east + y * north) / squared)) : 0;
      const error = (x - fraction * east) ** 2 + (y - fraction * north) ** 2;
      if (error > maximum) { maximum = error; furthest = i; }
    }
    if (furthest === -1) shape.push(end);
    else { append(from, furthest); append(furthest, to); }
  };
  let from = 0;
  for (let i = 1; i < points.length; i++) {
    if (i - from === 64 || pinned.has(points[i].join(',')) || i === points.length - 1) {
      append(from, i);
      from = i;
    }
  }
  return shape;
}

function normalizeIgnRoute(payload, requested) {
  const coordinates = payload?.geometry?.coordinates;
  const metric = (value, max) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
  if (payload?.resource !== 'bdtopo-osrm' || payload.crs !== 'EPSG:4326' || payload.profile !== 'car' ||
      payload.optimization !== 'fastest' || payload.distanceUnit !== 'meter' || payload.timeUnit !== 'second' ||
      payload.geometry?.type !== 'LineString' || !Array.isArray(coordinates) || coordinates.length < 2 ||
      coordinates.length > 200000 || !coordinates.every(validCoordinates) || !metric(payload.distance, 50000000) ||
      !metric(payload.duration, 10000000) || !Array.isArray(payload.portions) || payload.portions.length !== requested.length - 1 ||
      typeof payload.resourceVersion !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(payload.resourceVersion)) throw new Error('provider-format');

  const start = ignSnap(payload.start);
  const end = ignSnap(payload.end);
  const snaps = [start];
  const legs = payload.portions.map(portion => {
    if (separationMeters(ignSnap(portion.start), snaps.at(-1)) > 2 ||
        !metric(portion.distance, 50000000) || !metric(portion.duration, 10000000)) throw new Error('provider-leg-format');
    snaps.push(ignSnap(portion.end));
    return { distanceMeters: Math.round(portion.distance), durationSeconds: Math.round(portion.duration) };
  });
  const distanceMeters = Math.round(payload.distance), durationSeconds = Math.round(payload.duration);
  if (separationMeters(start, coordinates[0]) > 2 || separationMeters(end, coordinates.at(-1)) > 2 ||
      separationMeters(snaps.at(-1), end) > 2 ||
      Math.abs(legs.reduce((sum, leg) => sum + leg.distanceMeters, 0) - distanceMeters) > legs.length ||
      Math.abs(legs.reduce((sum, leg) => sum + leg.durationSeconds, 0) - durationSeconds) > legs.length) throw new Error('provider-leg-format');
  const snappedPoints = snaps.map((point, i) => ({ coordinates: point, distanceMeters: Math.round(separationMeters(point, requested[i])) }));
  if (snappedPoints.some(point => point.distanceMeters > 1000)) return { status: 'no-route', routes: [] };

  // IGN sends full-resolution shapes. Keep every stop in order. Only thin long
  // shapes to fit the existing 20,000-point client/storage contract.
  const pinned = new Set();
  let nextStop = 1;
  for (const point of coordinates) {
    while (nextStop < snaps.length && separationMeters(point, snaps[nextStop]) <= 2) {
      pinned.add(point.join(','));
      nextStop++;
    }
  }
  if (nextStop !== snaps.length) throw new Error('provider-shape');
  let shape = coordinates;
  if (shape.length > 20000) {
    for (const leg of payload.portions) {
      if (!Array.isArray(leg.steps) || leg.steps.length > 2000) continue;
      for (const step of leg.steps) {
        const point = step?.geometry?.coordinates?.[0];
        if (validCoordinates(point)) pinned.add(point.join(','));
      }
    }
    shape = simplifyIgnShape(coordinates, pinned, 3);
    if (shape.length > 20000) shape = simplifyIgnShape(coordinates, pinned, 10);
    if (shape.length > 20000) throw new Error('provider-shape');
  }
  return {
    status: 'ready', snappedPoints, source: { ...IGN_ROUTE_SOURCE, attribution: `${IGN_ROUTE_SOURCE.attribution} · ${payload.resourceVersion}` },
    routes: [{ id: `route-${idFor(JSON.stringify(shape))}`, distanceMeters, durationSeconds, legs,
      geometry: { type: 'LineString', coordinates: shape }, guidance: normalizeIgnGuidance(payload, shape),
      tolls: { status: 'unknown', costCents: null }, fuelCostCents: null, chargingCostCents: null }]
  };
}

async function boundedJson(fetchImpl, url, timeoutMs, byteLimit, lifetime) {
  return lifetime.timeout(timeoutMs, async active => {
    active.check();
    const response = await active.wait(fetchImpl(url, { signal: active.signal, redirect: 'error', headers: { accept: 'application/json', 'user-agent': 'Miloroute-local-preview/0.1 (+https://github.com/apocys/trip-app)' } }));
    return active.readJson(response, byteLimit);
  });
}

/** Ephemeral caches only. Production uses an operator-configured road service; public reference routes remain development-only. */
export function createGeographyProvider({ env=process.env, budget=/** @type {{reserve:(provider:string)=>Promise<boolean>}|null} */(null), fetchImpl = globalThis.fetch, now = () => Date.now(), timeoutMs = 7000, cacheMs = 300000,
  enabled = env.TRIP_GEOGRAPHY_ENABLED !== 'false' && (env.NODE_ENV !== 'production' || env.TRIP_IGN_USAGE_APPROVED === 'true'),
  routing = routingConfiguration(env), routingEnabled = routing.enabled, lanes = sharedLanes } = {}) {
  const cache = new Map(); const pending = new Map(); const requests = createRequestCoalescer({ pending });
  async function lookup(kind, key, base, url, transform, allowed, reserveProvider=null, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options={}) {
    checkRequest(options);
    if (!allowed) return { ...base, status: 'disabled', message: 'This provider is not enabled for this deployment.', fetchedAt: null, fromCache: false };
    const cached = cache.get(key);
    if (cached && now() - cached.at < cacheMs) return structuredClone({ ...base, ...cached.data, fromCache: true });
    const lane = lanes[kind]; const spacing = kind === 'route' ? 1000 : 100;
    if (!pending.has(key) && (lane.active || now() - lane.lastStart < spacing)) return { ...base, status: 'busy', message: 'Location lookup is busy. Retry shortly.', retryAfterMs: Math.max(100, spacing - (now() - lane.lastStart)), fetchedAt: null, fromCache: false };
    const joining = pending.has(key);
    const task = requests.run(key, options, async lifetime => {
      try {
        lifetime.check();
        const allowed = await lifetime.admit(kind === 'route' ? 'routing' : 'geocoding', reserveProvider ? budget : undefined); lifetime.check();
        if(!allowed)return {status:'disabled',message:'The routing request budget is exhausted or unavailable.',fetchedAt:null,fromCache:false};
        const payload = await boundedJson(fetchImpl, url, timeoutMs, kind === 'route' ? 8388608 : 262144, lifetime);
        lifetime.check();
        const data = { ...transform(payload), fetchedAt: new Date(now()).toISOString(), fromCache: false };
        lifetime.check();
        if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
        cache.set(key, { at: now(), data });
        return data;
      } catch (error) {
        if(error instanceof PlanningLimitError)throw error;
        return { status: 'unavailable', message: 'The provider could not return a valid result. Try again later.', fetchedAt: null, fromCache: false };
      }
    }, {status:'busy',message:'Location lookup is busy. Retry shortly.',retryAfterMs:100,fetchedAt:null,fromCache:false}, {onDrain:()=>{lane.active=false;}});
    // Only a successfully admitted producer owns the shared lane. The guard can
    // throw before admission; acquire synchronously before its queued work runs.
    if (!joining && pending.has(key)) { lane.active = true; lane.lastStart = now(); }
    return { ...base, ...await task };
  }
  async function geocode(value, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    const query = validateGeocodeQuery(value);
    const url = new URL(GEOCODE_ENDPOINT);
    url.searchParams.set('q', query); url.searchParams.set('index', 'address,poi'); url.searchParams.set('limit', '5'); url.searchParams.set('autocomplete', '0');
    return lookup('geocode', `geocode:${query.toLocaleLowerCase('fr')}`, { candidates: [], source: GEOCODE_SOURCE, coverage: 'France', disclosure: 'Select and check the matching location; named places may be approximate. The search text is sent to IGN.' }, url.href, payload => {
      if (!payload || payload.type !== 'FeatureCollection' || !Array.isArray(payload.features)) throw new Error('provider-format');
      const candidates = payload.features.slice(0, 5).flatMap(feature => {
        const properties = feature?.properties;
        const place = namedPlace(properties);
        const label = place?.label ?? placeText(properties?.label);
        const coordinates = feature?.geometry?.coordinates;
        if (!label || feature?.geometry?.type !== 'Point' || !validCoordinates(coordinates)) return [];
        return [{ id: `ign-${idFor(`${label}:${coordinates.join(',')}`)}`, label, ...(place??{}), coordinates, source: GEOCODE_SOURCE,
          precision: properties?.type === 'housenumber' ? 'address' : 'place', score: typeof properties?.score === 'number' && Number.isFinite(properties.score) ? Math.max(0, Math.min(1, properties.score)) : null }];
      });
      return { status: candidates.length ? 'ready' : 'no-results', candidates };
    }, enabled, null, options);
  }
  async function reverse(coordinates, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    if (!validCoordinates(coordinates)) throw new RequestError('Use valid longitude and latitude.', ['lon', 'lat'], 'INVALID_REVERSE_QUERY');
    const url = new URL(REVERSE_ENDPOINT);
    url.searchParams.set('lon', String(coordinates[0])); url.searchParams.set('lat', String(coordinates[1]));
    url.searchParams.set('index', 'address'); url.searchParams.set('limit', '1');
    url.searchParams.set('searchgeom', JSON.stringify({ type: 'Circle', coordinates, radius: 200 }));
    return lookup('geocode', `reverse:${coordinates.join(',')}`, { candidates: [], source: GEOCODE_SOURCE, coverage: 'France', disclosure: 'Nearest reported address within 200 metres, not a confirmed entrance. Selected coordinates are sent to IGN.' }, url.href, payload => {
      if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) throw new Error('provider-format');
      const candidates = payload.features.slice(0, 1).flatMap(feature => {
        const label = placeText(feature?.properties?.label); const point = feature?.geometry?.coordinates;
        if (!label || feature?.geometry?.type !== 'Point' || !validCoordinates(point)) return [];
        const distance = feature?.properties?.distance;
        return [{ id: `ign-${idFor(`${label}:${point.join(',')}`)}`, label, coordinates: point, source: GEOCODE_SOURCE, precision: feature.properties.type === 'housenumber' ? 'address' : 'place', distanceMeters: typeof distance === 'number' && Number.isFinite(distance) && distance >= 0 ? Math.round(distance) : null }];
      });
      return { status: candidates.length ? 'ready' : 'no-results', candidates };
    }, enabled, null, options);
  }
  async function route(value, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    const { origin, destination, waypoints=[] } = validateRouteRequest(value);
    if (routing.provider === 'ign') {
      const points = [origin, ...waypoints, destination].map(point => point.coordinates);
      const url = new URL(IGN_ROUTE_ENDPOINT);
      url.search = new URLSearchParams({
        resource: 'bdtopo-osrm', profile: 'car', optimization: 'fastest', start: points[0].join(','),
        end: points.at(-1).join(','), getSteps: 'true', getBbox: 'false', geometryFormat: 'geojson',
        distanceUnit: 'meter', timeUnit: 'second', crs: 'EPSG:4326'
      }).toString();
      if (waypoints.length) url.searchParams.set('intermediates', points.slice(1, -1).map(point => point.join(',')).join('|'));
      return lookup('route', url.href, {
        origin, destination, waypoints, routes: [], source: IGN_ROUTE_SOURCE, traffic: 'unknown',
        dataMode: 'provider-reference', providerMode: 'configured', routingProvider: 'ign',
        disclosure: 'Coordinates are sent to IGN Géoplateforme for a driving estimate. Traffic, tolls and arrival time are unconfirmed.'
      }, url.href, payload => normalizeIgnRoute(payload, points), enabled && routingEnabled, null, options);
    }
    if(routing.provider==='tomtom')return tomtomRoute(origin,destination,waypoints,options);
    const points=[origin,...waypoints,destination];
    const pair=points.map(point=>point.coordinates.join(',')).join(';');
    const url = new URL(`${routing.endpoint}${pair}`);
    url.searchParams.set('alternatives', 'true'); url.searchParams.set('overview', 'full'); url.searchParams.set('geometries', 'geojson'); url.searchParams.set('steps', 'true'); url.searchParams.set('radiuses',points.map(()=> '1000').join(';'));
    return lookup('route', `route:${pair}`, { routes: [], origin, destination, waypoints, source: routing.configured ? { ...ROUTE_SOURCE, name: 'OSRM · configured road service', url: 'https://project-osrm.org/', attribution: '© OpenStreetMap contributors · OSRM' } : ROUTE_SOURCE, traffic: 'unknown', dataMode: 'provider-reference', providerMode: routing.mode,
      disclosure: routing.configured ? 'Road and available maneuver estimates; no guaranteed live ETA. No traffic, toll prices or hotel inventory. Coordinates are sent to the configured routing service.' : 'Development road and available maneuver data; no guaranteed live ETA. No traffic, toll prices, hotel inventory or EV availability. Coordinates are sent to FOSSGIS, whose server logs requests.' }, url.href, payload => {
      if (payload?.code === 'NoRoute' || payload?.code === 'NoSegment') return { status: 'no-route', routes: [] };
      if (payload?.code !== 'Ok' || !Array.isArray(payload.routes)) throw new Error('provider-format');
      const routes = payload.routes.slice(0, 3).map((candidate, index) => {
        const points = candidate?.geometry?.coordinates;
        if (typeof candidate?.distance !== 'number' || !Number.isFinite(candidate.distance) || candidate.distance < 0 || candidate.distance > 50000000 || typeof candidate?.duration !== 'number' || !Number.isFinite(candidate.duration) || candidate.duration < 0 || candidate.duration > 10000000 || candidate?.geometry?.type !== 'LineString' || !Array.isArray(points) || points.length < 2 || points.length > 20000 || !points.every(validCoordinates)) throw new Error('provider-format');
        const legs=Array.isArray(candidate.legs)?candidate.legs.map(leg=>{
          if(!leg||typeof leg.distance!=='number'||!Number.isFinite(leg.distance)||leg.distance<0||leg.distance>50000000||typeof leg.duration!=='number'||!Number.isFinite(leg.duration)||leg.duration<0||leg.duration>10000000)throw new Error('provider-leg-format');
          return {distanceMeters:Math.round(leg.distance),durationSeconds:Math.round(leg.duration)};
        }):[];
        if(waypoints.length&&legs.length!==waypoints.length+1)throw new Error('provider-leg-count');
        return { id: `route-${idFor(JSON.stringify(points))}`, distanceMeters: Math.round(candidate.distance), durationSeconds: Math.round(candidate.duration), legs, geometry: { type: 'LineString', coordinates: points },
          guidance:normalizeOsrmGuidance(candidate,waypoints.length+1),
          tolls: { status: 'unknown', costCents: null }, fuelCostCents: null, chargingCostCents: null };
      });
      if(waypoints.length&&(!Array.isArray(payload.waypoints)||payload.waypoints.length!==points.length||!payload.waypoints.every(point=>validCoordinates(point?.location))))throw new Error('provider-waypoint-format');
      const snappedPoints = Array.isArray(payload.waypoints) && payload.waypoints.length === points.length ? payload.waypoints.map(point => validCoordinates(point?.location) ? { coordinates: point.location, distanceMeters: typeof point.distance === 'number' && Number.isFinite(point.distance) && point.distance >= 0 ? Math.round(point.distance) : null } : null) : [];
      return { status: routes.length ? 'ready' : 'no-route', routes, snappedPoints };
    }, enabled && routingEnabled, null, options);
  }
  async function tomtomRoute(origin,destination,waypoints=[],/** @type {import('./request-lifetime.mjs').RequestOptions} */ options={}) {
    const points=[origin,...waypoints,destination].map(point=>point.coordinates);
    const pair=points.map(point=>`${point[1]},${point[0]}`).join(':');
    const url=new URL(`${TOMTOM_ROUTE_ENDPOINT}${pair}/json`);
    url.searchParams.set('key',routing.apiKey??'');
    for(const [key,value]of Object.entries({maxAlternatives:'2',traffic:'true',routeType:'fastest',departAt:'now',travelMode:'car',routeRepresentation:'polyline',computeTravelTimeFor:'all',instructionsType:'coded'}))url.searchParams.set(key,value);
    const allowed=enabled&&routing.enabled&&routingEnabled&&Boolean(budget);
    return lookup('route',`tomtom:${pair}`,{routes:[],origin,destination,waypoints,source:TOMTOM_ROUTE_SOURCE,traffic:'provider-estimate',dataMode:'provider-reference',providerMode:'configured',routingProvider:'tomtom',
      disclosure:'TomTom traffic-aware driving estimate for departure now, not turn-by-turn navigation or a guaranteed arrival time. Coordinates are sent to TomTom. Toll prices, hotel inventory and charging prices are unconfirmed; © TomTom.'},url.href,payload=>{
      if(!payload||!Array.isArray(payload.routes))throw new Error('provider-format');
      const number=(value,maximum)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=maximum;
      const optionalTime=value=>typeof value==='string'&&value.length<=64&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value))?value:null;
      const routes=payload.routes.slice(0,3).map(candidate=>{
        const summary=candidate?.summary;
        if(!summary||!number(summary.lengthInMeters,50000000)||!number(summary.travelTimeInSeconds,10000000)||!Array.isArray(candidate.legs)||!candidate.legs.length||candidate.legs.length>64)throw new Error('provider-format');
        if(waypoints.length&&candidate.legs.length!==waypoints.length+1)throw new Error('provider-leg-count');
        const legs=[];
        const coordinates=[];
        for(const leg of candidate.legs){
          const legSummary=leg?.summary;
          if(legSummary&&number(legSummary.lengthInMeters,50000000)&&number(legSummary.travelTimeInSeconds,10000000))legs.push({distanceMeters:Math.round(legSummary.lengthInMeters),durationSeconds:Math.round(legSummary.travelTimeInSeconds)});
          else if(waypoints.length||legSummary)throw new Error('provider-leg-format');
          if(!Array.isArray(leg.points)||leg.points.length<2||leg.points.length>20000)throw new Error('provider-format');
          for(const point of leg.points){
            const coordinate=[point?.longitude,point?.latitude];
            if(!validCoordinates(coordinate))throw new Error('provider-format');
            const previous=coordinates.at(-1);
            if(!previous||previous[0]!==coordinate[0]||previous[1]!==coordinate[1])coordinates.push(coordinate);
            if(coordinates.length>20000)throw new Error('provider-format');
          }
        }
        if(coordinates.length<2)throw new Error('provider-format');
        return {id:`route-${idFor(JSON.stringify(coordinates))}`,distanceMeters:Math.round(summary.lengthInMeters),durationSeconds:Math.round(summary.travelTimeInSeconds),legs:legs.length===candidate.legs.length?legs:[],geometry:{type:'LineString',coordinates},
          guidance:normalizeTomtomGuidance(candidate,waypoints.length+1),
          traffic:{status:'provider-estimate',delaySeconds:number(summary.trafficDelayInSeconds,10000000)?Math.round(summary.trafficDelayInSeconds):null,noTrafficDurationSeconds:number(summary.noTrafficTravelTimeInSeconds,10000000)?Math.round(summary.noTrafficTravelTimeInSeconds):null},
          departureTime:optionalTime(summary.departureTime),arrivalTime:optionalTime(summary.arrivalTime),tolls:{status:'unknown',costCents:null},fuelCostCents:null,chargingCostCents:null};
      });
      return {status:routes.length?'ready':'no-route',routes,snappedPoints:[]};
    },allowed,'routing',options);
  }
  return { geocode, reverse, route, capabilities: () => ({ geocoding: enabled ? 'enabled' : 'disabled', reverseGeocoding: enabled ? 'enabled' : 'disabled', routing: enabled && routingEnabled && (routing.provider!=='tomtom'||routing.enabled&&Boolean(budget)) ? routing.mode : 'disabled', routingProvider:routing.provider??'osrm', traffic:routing.provider==='tomtom'&&enabled&&routing.enabled&&routingEnabled&&Boolean(budget)?'provider-estimate':'unavailable', tollPrices: 'unconfigured', hotelInventory: 'unconfigured', navigation: 'external-app-handoff-and-labelled-road-replay' }) };
}
