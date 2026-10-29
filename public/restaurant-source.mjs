/** Exact provenance contracts; catalogue points never acquire Overpass geometry claims. */
export const RESTAURANT_ODS_SOURCE = Object.freeze({
 name:'OpenStreetMap via Huwise · France · monthly extract',
 url:'https://public.opendatasoft.com/explore/dataset/osm-france-food-service/',
 attribution:'© OpenStreetMap contributors · ODbL · Huwise monthly extract'
});
export function restaurantSourceValid(source){
 return source&&typeof source==='object'&&!Array.isArray(source)&&
  (source.name==='OpenStreetMap'&&source.url==='https://www.openstreetmap.org/copyright'&&source.attribution==='© OpenStreetMap contributors · ODbL'||
   source.name===RESTAURANT_ODS_SOURCE.name&&source.url===RESTAURANT_ODS_SOURCE.url&&source.attribution===RESTAURANT_ODS_SOURCE.attribution);
}
export const restaurantDatasetSource=source=>restaurantSourceValid(source)&&source.name===RESTAURANT_ODS_SOURCE.name;
