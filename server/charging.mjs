import {checkRequest, createRequestCoalescer, PlanningLimitError} from './request-lifetime.mjs';
/** Static IRVE discovery with exact-ID, freshness-gated PAN occupancy reports. */
export const CHARGING_ENDPOINT = 'https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/bornes-irve/records';
export const CHARGING_SOURCE = 'https://odre.opendatasoft.com/explore/dataset/bornes-irve/';
export const DYNAMIC_CHARGING_ENDPOINT = 'https://proxy.transport.data.gouv.fr/resource/consolidation-nationale-irve-dynamique';
export const DYNAMIC_CHARGING_SOURCE = 'https://transport.data.gouv.fr/datasets/beta-bases-nationales-des-points-de-recharge-pour-vehicules-electriques-en-france-irve';
const MAX_BYTES = 524288;
const text = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300) : '';
const yes = value => value === true || typeof value === 'string' && value.toLowerCase() === 'true';
const no = value => value === false || typeof value === 'string' && value.toLowerCase() === 'false';
const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : '';
const connectors = [['prise_type_ef', 'domestic'], ['prise_type_2', 'type2'], ['prise_type_combo_ccs', 'ccs'], ['prise_type_chademo', 'chademo'], ['prise_type_autre', 'other']];
function observed(value, now) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || parsed > now || new Date(parsed).toISOString().slice(0, 10) !== value.slice(0, 10)) return null;
  return value;
}
function distance(a, b) {
  const rad = Math.PI / 180;
  const dlat = (b[1] - a[1]) * rad; const dlon = (b[0] - a[0]) * rad;
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dlon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function* csvRows(csv) {
  let field = ''; let row = []; let quoted = false; let closed = false; let count = 0;
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (quoted) {
      if (char === '"') { if (csv[i + 1] === '"') { field += '"'; i++; } else { quoted = false; closed = true; } }
      else field += char;
    } else if (char === '"') { if (field || closed) throw new Error('csv-quote'); quoted = true; }
    else if (char === ',' || char === '\n' || char === '\r') {
      row.push(field); field = ''; closed = false;
      if (row.length > 64) throw new Error('csv-columns');
      if (char !== ',') { if (char === '\r' && csv[i + 1] === '\n') i++; if (row.some(value => value.length)) { if (++count > 200001) throw new Error('csv-rows'); yield row; } row = []; }
    } else { if (closed) throw new Error('csv-after-quote'); field += char; }
    if (field.length > 2048) throw new Error('csv-field');
  }
  if (quoted) throw new Error('csv-unclosed');
  if (field || row.length) { row.push(field); if (row.length > 64 || ++count > 200001) throw new Error('csv-limit'); yield row; }
}
const dynamicConnectorFields = { type2: 'etat_prise_type_2', ccs: 'etat_prise_type_combo_ccs', chademo: 'etat_prise_type_chademo', domestic: 'etat_prise_type_ef' };
function parseDynamic(csv) {
  const rows = csvRows(csv.replace(/^\uFEFF/, '')); const header = rows.next().value;
  if (!header || new Set(header).size !== header.length || !['id_pdc_itinerance', 'etat_pdc', 'occupation_pdc', 'horodatage'].every(field => header.includes(field))) throw new Error('dynamic-schema');
  const index = new Map();
  for (const cells of rows) {
    if (cells.length !== header.length) continue;
    const row = Object.fromEntries(header.map((field, i) => [field, cells[i]]));
    const pointId = row.id_pdc_itinerance;
    if (!/^[A-Z]{2}[A-Z0-9]{4,33}$/.test(pointId) || !['en_service', 'hors_service', 'inconnu'].includes(row.etat_pdc) || !['libre', 'occupe', 'reserve', 'inconnu'].includes(row.occupation_pdc)) continue;
    const stamp = row.horodatage;
    if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(stamp)) continue;
    const normalized = stamp.replace(' ', 'T'); const time = Date.parse(normalized);
    if (!Number.isFinite(time) || Number(stamp.slice(11, 13)) > 23 || Number(stamp.slice(14, 16)) > 59 || Number(stamp.slice(17, 19)) > 59 || new Date(Date.parse(stamp.slice(0, 10))).toISOString().slice(0, 10) !== stamp.slice(0, 10)) continue;
    const connectorStates = Object.fromEntries(Object.entries(dynamicConnectorFields).map(([name, field]) => [name, row[field] === 'fonctionnel' ? 'functional' : row[field] === 'hors_service' ? 'unavailable' : 'unknown']));
    const item = { time, observedAt: stamp, operation: row.etat_pdc, occupation: row.occupation_pdc, connectorStates, conflict: false };
    const previous = index.get(pointId);
    if (!previous || time > previous.time) index.set(pointId, item);
    else if (time === previous.time && (item.operation !== previous.operation || item.occupation !== previous.occupation || JSON.stringify(item.connectorStates) !== JSON.stringify(previous.connectorStates))) previous.conflict = true;
  }
  if (!index.size) throw new Error('dynamic-empty');
  return index;
}

/** One process-local national feed cache, shared by every query of its parent adapter. */
export function createDynamicChargingProvider({ fetchImpl = globalThis.fetch, now = () => Date.now(), timeoutMs = 7000, cacheMs = 300000, retentionMs = 900000, enabled = process.env.TRIP_DYNAMIC_CHARGING_ENABLED !== 'false' } = {}) {
  let cached = null; const pending = new Map(); let lastAttempt = -Infinity;
  // This internal national index was already shared; avoid duplicating a 16 MiB feed for each corridor consumer.
  const requests = createRequestCoalescer({pending, maxPending: 1, clone: value => value});
  /** @param {import('./request-lifetime.mjs').RequestOptions} options */
  async function query(options = {}) {
    checkRequest(options);
    if (!enabled) return { status: 'disabled', index: null, fetchedAt: null };
    if (cached && now() - cached.at > retentionMs) cached = null;
    if (cached && now() - cached.at < cacheMs) return { status: 'cached', index: cached.index, fetchedAt: cached.fetchedAt };
    const unavailable = { status: 'unavailable', index: null, fetchedAt: cached?.fetchedAt ?? null };
    if (!pending.has('national') && now() - lastAttempt < cacheMs) return unavailable;
    return requests.run('national', options, async lifetime => {
      lifetime.check(); lastAttempt = now();
      try {
        await lifetime.admit('charging');
        const index = await lifetime.timeout(timeoutMs, async attempt => {
          attempt.check();
          const response = await attempt.wait(fetchImpl(DYNAMIC_CHARGING_ENDPOINT, {signal: attempt.signal, redirect: 'error', headers: {accept: 'text/csv'}}));
          return parseDynamic(await attempt.readText(response, 16 * 1024 * 1024));
        });
        lifetime.check();
        cached = { index, at: now(), fetchedAt: new Date(now()).toISOString() };
        return { status: 'ready', index, fetchedAt: cached.fetchedAt };
      } catch (error) { if(error instanceof PlanningLimitError)throw error; lifetime.check(); return { status: 'unavailable', index: null, fetchedAt: cached?.fetchedAt ?? null }; }
    }, unavailable);
  }
  function clear() { cached = null; lastAttempt = -Infinity; }
  return { query, clear };
}

function pointObservation(pointId, feed, now) {
  const item = feed.index?.get(pointId);
  const freshness = !feed.index ? 'unknown' : !item ? 'unmatched' : item.conflict ? 'conflict' : item.time > now ? 'future' : now - item.time > 180000 ? 'stale' : 'fresh';
  const availability = freshness !== 'fresh' ? 'unknown' : item.operation === 'hors_service' ? 'unavailable' : item.operation !== 'en_service' ? 'unknown' : item.occupation === 'libre' ? 'available' : item.occupation === 'occupe' ? 'occupied' : item.occupation === 'reserve' ? 'unavailable' : 'unknown';
  return { availability, availabilityObservedAt: item?.observedAt ?? null, availabilityFreshness: freshness,
    connectorStates: freshness === 'fresh' ? item.connectorStates : {}, dynamicSourceUrl: DYNAMIC_CHARGING_SOURCE };
}

export function createChargingProvider({ fetchImpl = globalThis.fetch, now = () => Date.now(), timeoutMs = 5000, cacheMs = 900000, staleMs = 86400000, minimumIntervalMs = 1000, dynamicEnabled = process.env.TRIP_DYNAMIC_CHARGING_ENABLED !== 'false', dynamicProvider = createDynamicChargingProvider({ fetchImpl, now, enabled: dynamicEnabled }) } = {}) {
  const cache = new Map(); const pending = new Map(); let lastRequest = -Infinity;
  const requests = createRequestCoalescer({pending, maxPending: 3});
  /** @param {{coordinates: number[], radiusKm?: number}} request */
  async function staticQuery({ coordinates, radiusKm = 10 }, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    if (!Array.isArray(coordinates) || coordinates.length !== 2 || !coordinates.every(Number.isFinite) || Math.abs(coordinates[0]) > 180 || Math.abs(coordinates[1]) > 90 || !Number.isFinite(radiusKm) || radiusKm < 1 || radiusKm > 25) throw new Error('invalid-charging-query');
    const [lon, lat] = coordinates;
    const key = `${lon}:${lat}:${radiusKm}`;
    const base = { sourceUrl: CHARGING_SOURCE, provider: 'ODRÉ / Etalab consolidated IRVE', staticDataOnly: true, availabilityConnected: false,
      radiusKm, coordinates: [lon, lat], stations: [], routeReachability: 'unknown',
      disclosure: 'Reported static charging locations. Availability, current tariff, opening and legal route access are unconfirmed. Distances are straight-line, sorted within a bounded subset; results are not exhaustive.' };
    if (lon < -5.5 || lon > 10 || lat < 41 || lat > 51.6) return { ...base, status: 'no-coverage', fetchedAt: null, fromCache: false, truncated: false };
    const cached = cache.get(key);
    if (cached && now() - cached.at < cacheMs) return { ...cached.data, fromCache: true };
    const busy = { ...base, status: 'busy', fetchedAt: null, fromCache: false, truncated: false };
    if (!pending.has(key)) {
      if (pending.size >= 3 || now() - lastRequest < minimumIntervalMs) return busy;
      // Reserve pacing synchronously so concurrent callers cannot all observe the same idle interval.
      lastRequest = now();
    }
    return requests.run(key, options, async lifetime => {
      lifetime.check();
      try {
        const url = new URL(CHARGING_ENDPOINT); const latDelta = radiusKm / 111; const lonDelta = radiusKm / (111 * Math.cos(lat * Math.PI / 180));
        url.searchParams.set('where', `consolidated_latitude >= ${lat - latDelta} and consolidated_latitude <= ${lat + latDelta} and consolidated_longitude >= ${lon - lonDelta} and consolidated_longitude <= ${lon + lonDelta}`);
        url.searchParams.set('limit', '100');
        await lifetime.admit('charging');
        const payload = await lifetime.timeout(timeoutMs, async attempt => {
          attempt.check();
          const response = await attempt.wait(fetchImpl(url.href, {signal: attempt.signal, redirect: 'error', headers: {accept: 'application/json'}}));
          return attempt.readJson(response, MAX_BYTES);
        });
        lifetime.check();
        if (!Array.isArray(payload.results) || payload.results.length > 100) throw new Error('provider-format');
        const fetchedAt = new Date(now()).toISOString(); const stations = new Map(); const seenPoints = new Set();
        for (const row of payload.results) {
          if (!row || typeof row !== 'object') continue;
          const pointId = id(row.id_pdc_itinerance); const stationId = id(row.id_station_itinerance);
          const coords = [row.consolidated_longitude, row.consolidated_latitude];
          if (!pointId || !stationId || seenPoints.has(pointId) || !coords.every(Number.isFinite) || Math.abs(coords[0]) > 180 || Math.abs(coords[1]) > 90 || no(row.consolidated_is_lon_lat_correct)) continue;
          const km = distance(coordinates, coords); if (km > radiusKm) continue;
          seenPoints.add(pointId);
          // Identical IDs with inconsistent locations must not combine into a false station.
          const stationKey = `${stationId}:${coords[0].toFixed(4)}:${coords[1].toFixed(4)}`;
          const datasetId = typeof row.datagouv_dataset_id === 'string' && /^[a-f0-9]{24}$/.test(row.datagouv_dataset_id) ? row.datagouv_dataset_id : null;
          if (!stations.has(stationKey)) stations.set(stationKey, { id: stationKey, stationId, name: text(row.nom_station) || 'Reported charging station', operator: text(row.nom_operateur) || null,
            address: text(row.adresse_station), city: text(row.consolidated_commune), coordinates: coords, distanceKm: Math.round(km * 100) / 100, distanceKind: 'straight-line',
            coordinateQuality: yes(row.consolidated_is_lon_lat_correct) ? 'reported-valid' : 'unverified', reportedOpeningHours: text(row.horaires) || null,
            reportedAccessConditions: text(row.condition_acces) || null, accessibilityDescription: text(row.accessibilite_pmr) || null,
            availability: 'unknown', availabilityObservedAt: null, tariffStatus: 'unknown', pricePerKwh: null, openingStatus: 'unknown', routeReachability: 'unknown',
            sourceUrl: datasetId ? `https://www.data.gouv.fr/datasets/${datasetId}/` : CHARGING_SOURCE, directorySourceUrl: CHARGING_SOURCE, fetchedAt, points: [] });
          const power = row.puissance_nominale;
          stations.get(stationKey).points.push({ id: pointId, connectors: connectors.filter(([field]) => yes(row[field])).map(([, label]) => label),
            powerKw: typeof power === 'number' && Number.isFinite(power) && power > 0 && power <= 1500 ? power : null,
            reportedUpdatedAt: observed(row.date_maj, now()), availability: 'unknown', availabilityObservedAt: null,
            reportedTariffDescription: text(row.tarification) || null, tariffStatus: 'unknown', pricePerKwh: null });
        }
        const all = [...stations.values()].sort((a, b) => a.distanceKm - b.distanceKm);
        const total = typeof payload.total_count === 'number' && Number.isSafeInteger(payload.total_count) && payload.total_count >= 0 ? payload.total_count : null;
        const data = { ...base, status: all.length ? 'ready' : 'no-data', stations: all.slice(0, 12), fetchedAt, fromCache: false,
          totalReportedRowsInBoundingBox: total, returnedReportedRows: payload.results.length, truncated: total === null || total > payload.results.length || all.length > 12 };
        lifetime.check();
        if (cache.size >= 32) cache.delete(cache.keys().next().value);
        cache.set(key, { at: now(), data }); return data;
      } catch (error) {
        if(error instanceof PlanningLimitError)throw error;
        lifetime.check();
        if (cached && now() - cached.at <= staleMs) return { ...cached.data, status: 'stale-cache', fromCache: true };
        return { ...base, status: 'unavailable', fetchedAt: null, fromCache: false, truncated: false };
      }
    }, busy);
  }
  async function query(request, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    const data = await staticQuery(request, options);
    checkRequest(options);
    if (!data.stations.length) return structuredClone(data);
    const feed = await dynamicProvider.query(options);
    checkRequest(options);
    const connected = Boolean(feed.index);
    // External records are detached from both the static cache and shared national index.
    return structuredClone({ ...data, staticDataOnly: !connected, availabilityConnected: connected, dynamicStatus: feed.status, dynamicFetchedAt: feed.fetchedAt, dynamicSourceUrl: DYNAMIC_CHARGING_SOURCE,
      disclosure: `${data.disclosure} Point occupancy is shown only for exact-ID PAN reports no older than three minutes; a retrieved feed does not guarantee fresh station reports.`,
      stations: data.stations.map(station => ({ ...station, points: station.points.map(point => ({ ...point, ...pointObservation(point.id, feed, now()) })) })) });
  }
  return { query };
}
