import {createRequire} from 'node:module';
import {isAbsolute} from 'node:path';
import {setImmediate as yieldLoop} from 'node:timers/promises';

// Load the optional built-in only for operators selecting the local dataset.
const require = createRequire(import.meta.url);
const DEG = Math.PI / 180;
const MERCATOR_RADIUS = 6378137;
export const RESTAURANT_OBSERVATION_MS = 15 * 60 * 1000;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

// Only this configuration can use a local lookup budget. Neither Overpass
// adapter may issue network requests under the higher allowance.
export function localMealSource(env) {
  return env.TRIP_RESTAURANT_FORMAT === 'geodatamine-france' &&
    typeof env.TRIP_RESTAURANT_GEOPACKAGE === 'string' && isAbsolute(env.TRIP_RESTAURANT_GEOPACKAGE) &&
    !env.TRIP_RESTAURANT_ENDPOINT?.trim() && !env.TRIP_OVERPASS_CH_KEY;
}

// GéoDataMine publishes EPSG:3857. Its R-tree contains both point and area
// bounds. Treat the centre as a dataset point, never a verified entrance.
const NEARBY = `
  SELECT p.osm_id, p.type, p.name, p.opening_hours, p.cuisine, p.phone, p.website, p.com_nom,
         (b.minx+b.maxx)/2 AS x, (b.miny+b.maxy)/2 AS y
    FROM rtree_sql_statement_geom AS b CROSS JOIN sql_statement AS p ON p.fid=b.id
   WHERE b.maxx>=? AND b.minx<=? AND b.maxy>=? AND b.miny<=?
     AND p.type IN ('restaurant','fast_food','cafe') AND trim(p.name)<>''
   ORDER BY ((x-?)*(x-?)+(y-?)*(y-?)), p.osm_id LIMIT 81`;
const mercatorY = lat => MERCATOR_RADIUS * Math.asinh(Math.tan(lat * DEG));

function openSnapshot(path, now) {
  const {DatabaseSync} = require('node:sqlite');
  const db = new DatabaseSync(path, {readOnly: true, allowExtension: false});
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const layer = db.prepare("SELECT last_change FROM gpkg_contents WHERE table_name='sql_statement' AND data_type='features' AND srs_id=3857").get();
    const timestamp = typeof layer?.last_change === 'string' ? Date.parse(layer.last_change) : NaN;
    if (!Number.isFinite(timestamp) || timestamp > now || now + RESTAURANT_OBSERVATION_MS > timestamp + MAX_AGE) throw Error('restaurant-snapshot-expired');
    return {db, nearby: db.prepare(NEARBY)};
  } catch (error) {
    db.close();
    throw error;
  }
}

export function mealSnapshotReady(path, now) {
  try {
    openSnapshot(path, now).db.close();
    return true;
  } catch {
    return false;
  }
}

export async function readMealSnapshot(path, queries, now, parsePlaces, check = () => {}) {
  const {db, nearby} = openSnapshot(path, now);
  try {
    const results = [];
    for (const request of queries) {
      await yieldLoop();
      check();
      const [lon, lat] = request.coordinates;
      // France and its overseas territories fit inside the Mercator projection.
      if (Math.abs(lat) > 85) {
        results.push(parsePlaces({elements: []}, request, false));
        continue;
      }
      const x = MERCATOR_RADIUS * lon * DEG, y = mercatorY(lat);
      const latDelta = request.radiusMeters / 6371000 / DEG;
      const scale = 1 / Math.cos((Math.abs(lat) + latDelta) * DEG);
      const dx = MERCATOR_RADIUS * latDelta * DEG * scale + 2;
      const rows = nearby.all(x-dx, x+dx, mercatorY(lat-latDelta)-2, mercatorY(lat+latDelta)+2, x, x, y, y);
      const elements = rows.slice(0,80).map(row => {
        if (typeof row.osm_id !== 'string' || typeof row.x !== 'number' || typeof row.y !== 'number') {
          throw Error('restaurant-snapshot-location');
        }
        const identity = /^(node|way|relation)\/([1-9]\d*)$/.exec(row.osm_id);
        if (!identity) throw Error('restaurant-snapshot-identity');
        const point = {lon: row.x / MERCATOR_RADIUS / DEG, lat: Math.atan(Math.sinh(row.y / MERCATOR_RADIUS)) / DEG};
        return {type: identity[1], id: Number(identity[2]), ...point, center: point,
          tags: {amenity: row.type, name: row.name, cuisine: row.cuisine, opening_hours: row.opening_hours,
            phone: row.phone, website: row.website, 'addr:city': row.com_nom}};
      });
      const result = parsePlaces({elements}, request, rows.length > 80);
      results.push({...result, status: !result.candidates.length && result.truncated ? 'unavailable' : result.status,
        candidates: result.candidates.map(place => ({...place, pointBasis: 'dataset-point'}))});
    }
    return results;
  } finally {
    db.close();
  }
}
