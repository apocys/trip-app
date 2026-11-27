/** Exact provenance contracts; catalogue points never acquire Overpass geometry claims. */
export const RESTAURANT_ODS_SOURCE = Object.freeze({
 name:'OpenStreetMap via Huwise · France · monthly extract',
 url:'https://public.opendatasoft.com/explore/dataset/osm-france-food-service/',
 attribution:'© OpenStreetMap contributors · ODbL · Huwise monthly extract'
});
export const RESTAURANT_GEODATAMINE_SOURCE = Object.freeze({
 name:'OpenStreetMap via GéoDataMine · France',
 url:'https://geodatamine.fr/',
 attribution:'© OpenStreetMap contributors · ODbL · GéoDataMine'
});
export function restaurantSourceValid(source){
 return source&&typeof source==='object'&&!Array.isArray(source)&&
  (source.name==='OpenStreetMap'&&source.url==='https://www.openstreetmap.org/copyright'&&source.attribution==='© OpenStreetMap contributors · ODbL'||
   [RESTAURANT_ODS_SOURCE,RESTAURANT_GEODATAMINE_SOURCE].some(dataset=>source.name===dataset.name&&source.url===dataset.url&&source.attribution===dataset.attribution));
}
export const restaurantDatasetSource=source=>restaurantSourceValid(source)&&source.name!=='OpenStreetMap';
