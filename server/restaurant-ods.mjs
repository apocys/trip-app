import {validCoordinates} from './geography.mjs';

export const RESTAURANT_ODS_ENDPOINT='https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/osm-france-food-service/records';
const COLUMNS='name,type,meta_osm_id,meta_osm_url,meta_geo_point,cuisine,opening_hours,phone,website,meta_name_com';
const kinds=new Set(['restaurant','fast_food','cafe']);

/** One fixed request for the union; never pagination or a per-area request loop. */
export function restaurantOdsUrl(queries){
 if(!Array.isArray(queries)||queries.length<1||queries.length>18||queries.some(query=>!validCoordinates(query?.coordinates)||![500,1000,2000].includes(query.radiusMeters)))throw Error('restaurant-ods-query');
 const circles=queries.map(({coordinates:[lon,lat],radiusMeters})=>`within_distance(meta_geo_point, geom'POINT(${lon} ${lat})', ${radiusMeters}m)`);
 const url=new URL(RESTAURANT_ODS_ENDPOINT);
 url.searchParams.set('select',COLUMNS);
 url.searchParams.set('where',`type IN ('restaurant','fast_food','cafe') AND (${circles.join(' OR ')})`);
 url.searchParams.set('limit','80');return url.href;
}

/** Validate the entire union before projecting any area or allowing cache publication.
 * parsePlaces supplies the existing contact/text/distance projection. The final
 * location basis is always dataset-point, regardless of the OSM element type.
 */
export function parseRestaurantOds(payload,queries,parsePlaces){
 if(!payload||!Array.isArray(payload.results)||!Number.isSafeInteger(payload.total_count)||payload.total_count<0||payload.results.length!==Math.min(80,payload.total_count))throw Error('restaurant-ods-response');
 const identities=new Set(),elements=[];
 for(const row of payload.results){
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('restaurant-ods-row');
  const identity=typeof row.meta_osm_url==='string'?/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/([1-9]\d*)$/.exec(row.meta_osm_url):null;
  if(!identity||typeof row.meta_osm_id!=='string'||row.meta_osm_id!==identity[2]||!Number.isSafeInteger(Number(identity[2])))throw Error('restaurant-ods-identity');
  const [,type,rawId]=identity,id=Number(rawId),point=row.meta_geo_point,coordinates=[point?.lon,point?.lat];
  if(!point||typeof point!=='object'||Array.isArray(point)||!validCoordinates(coordinates))throw Error('restaurant-ods-point');
  const key=type+':'+rawId;if(identities.has(key))throw Error('restaurant-ods-duplicate');identities.add(key);
  if(row.cuisine!==undefined&&row.cuisine!==null&&(!Array.isArray(row.cuisine)||row.cuisine.some(value=>typeof value!=='string')))throw Error('restaurant-ods-cuisine');
  if(row.name!==null&&row.name!==undefined&&typeof row.name!=='string')throw Error('restaurant-ods-name');
  if(!kinds.has(row.type)||!row.name?.trim())continue;
  const tags={name:row.name,amenity:row.type,cuisine:row.cuisine?.join(';'),opening_hours:row.opening_hours,phone:row.phone,website:row.website,'addr:city':row.meta_name_com};
  elements.push({type,id,tags,...(type==='node'?{lon:coordinates[0],lat:coordinates[1]}:{center:{lon:coordinates[0],lat:coordinates[1]}})});
 }
 const truncated=payload.total_count>payload.results.length;
 return queries.map(request=>{
  const result=parsePlaces({elements},request,truncated);
  const candidates=result.candidates.map(candidate=>({...candidate,pointBasis:'dataset-point'}));
  // A capped union cannot establish absence in an area it did not represent.
  if(truncated&&!candidates.length)return {...result,status:'unavailable',truncated:false,candidates,osmBaseAt:null};
  return {...result,candidates,osmBaseAt:null};
 });
}
