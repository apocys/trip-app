import {humanPlaceLabel} from './map.mjs';
import {MAX_TRIP_STOPS} from './trip-stops.mjs';
import {roadSearchIdentity} from './road-search.mjs';

export const CHARGING_DIRECTORY_SOURCE = 'https://odre.opendatasoft.com/explore/dataset/bornes-irve/';
export const CHARGING_CONNECTORS = Object.freeze(['any','ccs','type2','chademo','domestic','other']);
export const CHARGING_POWER_FILTERS = Object.freeze([0,22,50,150,350]);
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const COORDINATE_PAIR = /^[+-]?\d{1,3}(?:[.,]\d+)?\s*(?:,|;)\s*[+-]?\d{1,3}(?:[.,]\d+)?$/;

function coordinates(value) {
  return Array.isArray(value) && value.length === 2 && Reflect.ownKeys(value).length === 3
    && typeof value[0] === 'number' && Number.isFinite(value[0]) && Math.abs(value[0]) <= 180
    && typeof value[1] === 'number' && Number.isFinite(value[1]) && Math.abs(value[1]) <= 90;
}
function placeLabel(value) {
  if (typeof value !== 'string' || CONTROL.test(value)) return '';
  const normalized = value.normalize('NFC').trim().replace(/\s+/g,' ');
  if (!normalized || normalized.length > 240 || COORDINATE_PAIR.test(normalized)) return '';
  return humanPlaceLabel(normalized,'');
}
function point(value) {
  const label = placeLabel(value?.label);
  return label && coordinates(value?.coordinates) ? {label,coordinates:[value.coordinates[0],value.coordinates[1]]} : null;
}

/** Search only explicitly selected places; omit unrelated quote or reservation metadata. */
export function chargingSearchPoints({origin=null,destination=null,stops=[]}={}) {
  const candidates = [{id:'destination',point:destination},{id:'origin',point:origin}];
  if (Array.isArray(stops) && stops.length <= MAX_TRIP_STOPS) {
    const ids = new Set();
    for (const stop of stops) {
      if (typeof stop?.id !== 'string' || !stop.id.trim() || stop.id.length > 100 || CONTROL.test(stop.id) || ids.has(stop.id)) continue;
      ids.add(stop.id); candidates.push({id:`stop:${stop.id}`,point:stop.point});
    }
  }
  return candidates.flatMap(candidate => {
    const selected = point(candidate.point);
    return selected ? [{id:candidate.id,point:selected}] : [];
  });
}

/** Actual reported points only. Power/connector matches imply neither availability nor vehicle compatibility.
 * @param {any} station @param {any} filters
 */
export function chargingPointsMatching(station,filters={}) {
  if (!filters || typeof filters !== 'object' || Array.isArray(filters)) return [];
  const {connector='any',minPowerKw=0} = filters;
  if (!CHARGING_CONNECTORS.includes(connector) || !CHARGING_POWER_FILTERS.includes(minPowerKw)
    || !Array.isArray(station?.points) || station.points.length > 100) return [];
  const seen = new Set();
  return station.points.filter(point => {
    if (!point || typeof point.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(point.id) || seen.has(point.id)
      || !Array.isArray(point.connectors) || point.connectors.length > 5 || Reflect.ownKeys(point.connectors).length !== point.connectors.length + 1
      || point.connectors.some(value => !CHARGING_CONNECTORS.slice(1).includes(value))) return false;
    seen.add(point.id);
    const powerKnown = typeof point.powerKw === 'number' && Number.isFinite(point.powerKw) && point.powerKw > 0 && point.powerKw <= 1500;
    if (!powerKnown && point.powerKw !== null && point.powerKw !== undefined) return false;
    return (connector === 'any' || point.connectors.includes(connector)) && (minPowerKw === 0 || powerKnown && point.powerKw >= minPowerKw);
  });
}

/** Canonical public provenance only; never preserve authenticated or query-bearing links. */
export function chargingStationSource(station) {
  const value = station?.sourceUrl ?? station?.directorySourceUrl;
  if (typeof value !== 'string' || value.length > 2000 || CONTROL.test(value) || /\s|[?#]/.test(value)) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash || value !== url.href) return null;
  if (url.href === CHARGING_DIRECTORY_SOURCE) return CHARGING_DIRECTORY_SOURCE;
  if (!['www.data.gouv.fr','data.gouv.fr'].includes(url.hostname) || !/^\/datasets\/[a-f0-9]{24}\/$/.test(url.pathname)) return null;
  return `https://www.data.gouv.fr${url.pathname}`;
}

/** Coordinates are source-backed reported locations, not a verified road entrance. */
export function chargingStationPoint(station) {
  if (!chargingStationSource(station) || !coordinates(station?.coordinates)) return null;
  const parts = [station.name,station.address,station.city].map(placeLabel).filter(Boolean);
  const label = parts.join(' · ').slice(0,240).trim();
  return label ? {label,coordinates:[station.coordinates[0],station.coordinates[1]]} : null;
}

/** Adding a planned break never promises arrival range, charging time or a reservation. */
export function canAddChargingStop(station,stops,filters={}) {
  const selected = chargingStationPoint(station);
  return Boolean(selected && Array.isArray(stops) && stops.length < MAX_TRIP_STOPS && chargingPointsMatching(station,filters).length
    && !stops.some(stop => stop?.point?.label === selected.label && coordinates(stop.point.coordinates)
      && stop.point.coordinates[0] === selected.coordinates[0] && stop.point.coordinates[1] === selected.coordinates[1]));
}

/** An explicit sampled search accepts only the server-held current road identity. */
export function chargingCorridorRequest(snapshot,options={}) {return roadSearchIdentity(snapshot,options);}

/** Partial or cached corridor discovery never authorizes road or tariff requests. */
export function chargingCorridorCurrent(data,{now=Date.now()}={}) {
  const fetched=Date.parse(data?.fetchedAt??''),expiry=Date.parse(data?.stationExpiresAt??'');
  return data?.searchMode==='corridor'&&data.scope==='sampled-road-areas'&&data.coverageComplete===false
    &&data.status==='ready'&&data.sourceUrl===CHARGING_DIRECTORY_SOURCE
    &&/^[A-Za-z0-9_-]{32}$/.test(data.stationToken??'')&&Number.isFinite(fetched)&&fetched<=now
    &&now<Math.min(expiry,fetched+600000);
}
