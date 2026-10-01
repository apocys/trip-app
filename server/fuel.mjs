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

export function createFuelProvider({ fetchImpl = globalThis.fetch, now = () => Date.now(), timeoutMs = 5000, cacheMs = 300000 } = {}) {
  const cache = new Map(); const pending = new Map();
  async function query(city, fuel) {
    const key = `${city}:${fuel}`;
    const cached = cache.get(key);
    if (cached && now() - cached.at < cacheMs) return { ...cached.data, fromCache: true };
    if (pending.has(key)) return pending.get(key);
    const base = { city: FUEL_CITIES[city].name, fuel, radiusKm: 20, sourceUrl: FUEL_SOURCE,
      reportedPricesOnly: true, routeReachability: 'unknown',
      disclosure: 'Reported pump prices, not a guarantee of price, stock, opening, or legal route access. Sorted only within this bounded feed result.',
      stations: [] };
    if (pending.size >= 3) return { ...base, status: 'unavailable', message: 'Price lookup is busy. Try again shortly.', fetchedAt: null };
    const task = Promise.resolve().then(async () => {
      try {
        const point = FUEL_CITIES[city]; const field = FUEL_TYPES[fuel];
        const url = new URL(FUEL_ENDPOINT);
        url.searchParams.set('where', `within_distance(geom, geom'POINT(${point.lon} ${point.lat})', 20km) and ${field}_prix is not null`);
        url.searchParams.set('limit', '20');
        url.searchParams.set('order_by', `${field}_prix ASC`);
        const response = await fetchImpl(url.href, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error', headers: { accept: 'application/json' } });
        if (!response.ok) throw new Error('provider-status');
        const raw = await response.text();
        if (raw.length > 262144) throw new Error('provider-size');
        const payload = JSON.parse(raw);
        if (!Array.isArray(payload.results)) throw new Error('provider-format');
        const fetchedAt = new Date(now()).toISOString();
        const stations = payload.results.slice(0, 20).map(record => {
          const price = record[`${field}_prix`]; const observed = record[`${field}_maj`];
          const pricePerLitre = typeof price === 'number' && Number.isFinite(price) && price > 0 && price < 10 ? price : null;
          const observedAt = typeof observed === 'string' && Number.isFinite(Date.parse(observed)) ? observed : null;
          const ageMs = observedAt ? now() - Date.parse(observedAt) : null;
          const stock = record[`${field}_rupture_type`] || record[`${field}_rupture_debut`] ? 'reported-shortage' : 'unknown';
          return { id: `fr-fuel-${String(record.id).replace(/[^\w-]/g, '').slice(0, 60)}`,
            name: safeText(record.adresse) || 'Reported fuel station', address: safeText(record.adresse),
            city: safeText(record.ville), postalCode: safeText(record.cp),
            fuel, pricePerLitre, priceMilliEurosPerLitre: pricePerLitre === null ? null : Math.round(pricePerLitre * 1000),
            observedAt, fetchedAt, freshness: ageMs === null ? 'unknown' : ageMs < 0 ? 'future-timestamp' : ageMs > 24 * 3600000 ? 'older-than-24h' : 'reported-within-24h',
            stockStatus: stock, openingStatus: 'unknown', routeReachability: 'unknown',
            coordinates: typeof record.geom?.lat === 'number' && typeof record.geom?.lon === 'number' ? { lat: record.geom.lat, lon: record.geom.lon } : null,
            services: Array.isArray(record.services_service) ? record.services_service.slice(0, 20).map(safeText) : [],
            sourceUrl: FUEL_SOURCE, datasetUrl: url.href,
          };
        }).sort((a, b) => (a.pricePerLitre ?? Infinity) - (b.pricePerLitre ?? Infinity));
        const data = { ...base, status: stations.length ? 'ready' : 'no-data', stations,
          fetchedAt, fromCache: false, totalReportedMatches: Number.isFinite(payload.total_count) ? payload.total_count : null,
          truncated: typeof payload.total_count === 'number' && payload.total_count > stations.length,
          message: stations.length ? null : 'No reported prices returned in this search area.' };
        cache.set(key, { at: now(), data });
        return data;
      } catch {
        if (cached) return { ...cached.data, status: 'stale-cache', fromCache: true, message: 'The provider is unavailable. These cached reported prices may be outdated.' };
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
