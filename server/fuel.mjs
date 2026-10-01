/** A bounded proxy for France's official reported-price feed, never a route quote. */
export const FUEL_ENDPOINT = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records';
export const FUEL_SOURCE = 'https://www.prix-carburants.gouv.fr/rubrique/opendata/';
export const FUEL_CITIES = Object.freeze({
  paris: { name: 'Paris', lat: 48.8566, lon: 2.3522 },
  beaune: { name: 'Beaune', lat: 47.026, lon: 4.8407 },
  lyon: { name: 'Lyon', lat: 45.764, lon: 4.8357 },
  valence: { name: 'Valence', lat: 44.9334, lon: 4.8924 },
  montpellier: { name: 'Montpellier', lat: 43.6108, lon: 3.8767 },
  narbonne: { name: 'Narbonne', lat: 43.1834, lon: 3.0031 },
});
export const FUEL_TYPES = Object.freeze({ E10: 'e10', E85: 'e85', SP95: 'sp95', SP98: 'sp98', Gazole: 'gazole', GPLc: 'gplc' });
const safeText = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) : '';
const validCoordinates = value => Array.isArray(value) && value.length === 2 && value.every(item => typeof item === 'number' && Number.isFinite(item)) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;

/** Exactly one search context; no loose numeric coercion or supplier URL input. */
export function parseFuelSearch(params) {
  const allowed = ['city', 'fuel', 'lon', 'lat', 'radiusKm'];
  if ([...params.keys()].some(key => !allowed.includes(key)) || allowed.some(key => params.getAll(key).length > 1)) throw new Error('invalid-query');
  const fuel = params.get('fuel') ?? 'E10';
  if (!Object.hasOwn(FUEL_TYPES, fuel)) throw new Error('invalid-query');
  const precise = ['lon', 'lat', 'radiusKm'].some(key => params.has(key));
  if (!precise) {
    const city = params.get('city') ?? 'lyon';
    if (!Object.hasOwn(FUEL_CITIES, city)) throw new Error('invalid-query');
    return { search: city, fuel };
  }
  if (params.has('city') || !params.has('lon') || !params.has('lat')) throw new Error('invalid-query');
  const numeric = value => typeof value === 'string' && /^[+-]?\d{1,3}(?:\.\d{1,12})?$/.test(value);
  const lon = params.get('lon'), lat = params.get('lat'), radius = params.get('radiusKm') ?? '20';
  if (![lon, lat, radius].every(numeric) || !validCoordinates([Number(lon), Number(lat)]) || Number(radius) < 1 || Number(radius) > 25) throw new Error('invalid-query');
  return { search: { coordinates: [Number(lon), Number(lat)], radiusKm: Number(radius) }, fuel };
}

async function boundedJson(fetchImpl, url, timeoutMs) {
  const controller = new AbortController();
  let timer, reader;
  const cancel = () => { controller.abort(); if (reader) void reader.cancel().catch(() => {}); };
  const work = async () => {
    const response = await fetchImpl(url, { signal: controller.signal, redirect: 'error', headers: { accept: 'application/json' } });
    if (controller.signal.aborted) {
      if (response.body) void response.body.cancel().catch(() => {});
      throw new Error('provider-timeout');
    }
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > 262144) {
      if (response.body) void response.body.cancel().catch(() => {});
      throw new Error('provider-response');
    }
    reader = response.body.getReader(); const chunks = []; let bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) throw new Error('provider-timeout');
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 262144) { cancel(); throw new Error('provider-size'); }
        chunks.push(value);
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } finally { reader.releaseLock(); reader = null; }
  };
  try {
    return await Promise.race([work(), new Promise((_, reject) => { timer = setTimeout(() => { cancel(); reject(new Error('provider-timeout')); }, timeoutMs); })]);
  } finally { clearTimeout(timer); cancel(); }
}

const freshness = (observedAt, clock) => {
  const age = observedAt ? clock - Date.parse(observedAt) : null;
  return age === null ? 'unknown' : age < 0 ? 'future-timestamp' : age > 24 * 3600000 ? 'older-than-24h' : 'reported-within-24h';
};
const cachedResult = (data, clock) => ({ ...data, fromCache: true, stations: data.stations.map(station => ({ ...station, freshness: freshness(station.observedAt, clock) })) });

export function createFuelProvider({ fetchImpl = globalThis.fetch, now = () => Date.now(), timeoutMs = 5000, cacheMs = 300000, cacheLimit = 100 } = {}) {
  const cache = new Map(); const pending = new Map();
  const limit = Number.isInteger(cacheLimit) && cacheLimit >= 1 && cacheLimit <= 100 ? cacheLimit : 100;
  async function query(search, fuel) {
    const city = typeof search === 'string' && Object.hasOwn(FUEL_CITIES, search) ? search : null;
    if (!Object.hasOwn(FUEL_TYPES, fuel) || (!city && (!search || typeof search !== 'object' || Array.isArray(search) || Object.keys(search).some(key => !['coordinates', 'radiusKm'].includes(key)) || !validCoordinates(search.coordinates) || typeof search.radiusKm !== 'number' || !Number.isFinite(search.radiusKm) || search.radiusKm < 1 || search.radiusKm > 25))) throw new Error('invalid-fuel-search');
    const coordinates = city ? [FUEL_CITIES[city].lon, FUEL_CITIES[city].lat] : search.coordinates.slice();
    const radiusKm = city ? 20 : search.radiusKm;
    const key = JSON.stringify([city, coordinates, radiusKm, fuel]);
    const cached = cache.get(key);
    if (cached && now() - cached.at < cacheMs) { cache.delete(key); cache.set(key, cached); return cachedResult(cached.data, now()); }
    if (pending.has(key)) return pending.get(key);
    const base = { city: city ? FUEL_CITIES[city].name : null, searchMode: city ? 'city' : 'coordinates', coordinates, fuel, radiusKm, sourceUrl: FUEL_SOURCE,
      reportedPricesOnly: true, routeReachability: 'unknown',
      scope: 'selected-radius', sortScope: 'returned-stations-only', maxStations: 20,
      disclosure: 'Reported pump prices, not a guarantee of price, stock, opening, or legal route access. Sorted only within this bounded feed result.',
      stations: [] };
    if (pending.size >= 3) return { ...base, status: 'unavailable', message: 'Price lookup is busy. Try again shortly.', fetchedAt: null };
    const task = Promise.resolve().then(async () => {
      try {
        const field = FUEL_TYPES[fuel];
        const url = new URL(FUEL_ENDPOINT);
        url.searchParams.set('where', `within_distance(geom, geom'POINT(${coordinates[0]} ${coordinates[1]})', ${radiusKm}km) and ${field}_prix is not null`);
        url.searchParams.set('limit', '20');
        url.searchParams.set('order_by', `${field}_prix ASC`);
        const payload = await boundedJson(fetchImpl, url.href, timeoutMs);
        if (!payload || !Array.isArray(payload.results)) throw new Error('provider-format');
        const fetchedAt = new Date(now()).toISOString();
        const stations = payload.results.slice(0, 20).filter(record => record && typeof record === 'object' && !Array.isArray(record)).map(record => {
          const price = record[`${field}_prix`]; const observed = record[`${field}_maj`];
          const pricePerLitre = typeof price === 'number' && Number.isFinite(price) && price > 0 && price < 10 ? price : null;
          const observedAt = typeof observed === 'string' && Number.isFinite(Date.parse(observed)) ? observed : null;
          const stock = record[`${field}_rupture_type`] || record[`${field}_rupture_debut`] ? 'reported-shortage' : 'unknown';
          return { id: `fr-fuel-${String(record.id).replace(/[^\w-]/g, '').slice(0, 60)}`,
            name: safeText(record.adresse) || 'Reported fuel station', address: safeText(record.adresse),
            city: safeText(record.ville), postalCode: safeText(record.cp),
            fuel, pricePerLitre, priceMilliEurosPerLitre: pricePerLitre === null ? null : Math.round(pricePerLitre * 1000),
            observedAt, fetchedAt, freshness: freshness(observedAt, now()),
            stockStatus: stock, openingStatus: 'unknown', routeReachability: 'unknown',
            coordinates: validCoordinates([record.geom?.lon, record.geom?.lat]) ? { lat: record.geom.lat, lon: record.geom.lon } : null,
            services: Array.isArray(record.services_service) ? record.services_service.slice(0, 20).map(safeText) : [],
            sourceUrl: FUEL_SOURCE, datasetUrl: url.href,
          };
        }).sort((a, b) => (a.pricePerLitre ?? Infinity) - (b.pricePerLitre ?? Infinity));
        const totalReportedMatches = Number.isSafeInteger(payload.total_count) && payload.total_count >= payload.results.length ? payload.total_count : null;
        const data = { ...base, status: stations.length ? 'ready' : 'no-data', stations,
          fetchedAt, fromCache: false, totalReportedMatches,
          truncated: payload.results.length > 20 ? true : totalReportedMatches === null ? null : totalReportedMatches > stations.length,
          message: stations.length ? null : 'No reported prices returned in this search area.' };
        cache.delete(key); cache.set(key, { at: now(), data });
        while (cache.size > limit) cache.delete(cache.keys().next().value);
        return data;
      } catch {
        if (cached) return { ...cachedResult(cached.data, now()), status: 'stale-cache', message: 'The provider is unavailable. These cached reported prices may be outdated.' };
        return { ...base, status: 'unavailable', fetchedAt: null, message: 'Reported fuel prices could not be retrieved. Try again later.' };
      } finally {
        pending.delete(key);
      }
    });
    pending.set(key, task);
    return task;
  }
  return { query };
}
