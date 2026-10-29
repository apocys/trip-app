import {liveHotelRoadContext} from './live-planner.mjs';
import {normalizeTripStops} from './trip-stops.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {restaurantSourceValid,restaurantDatasetSource} from './restaurant-source.mjs';

const record=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const text=(value,max=300)=>typeof value==='string'&&value.trim()&&value.length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value);
const coords=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sourceValid=source=>record(source)&&restaurantSourceValid(source);
const optionalText=value=>value===null||text(value);
const https=value=>{try{const u=new URL(value);return text(value,500)&&u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
const distance=(a,b)=>{const r=Math.PI/180,h=Math.sin((b[1]-a[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((b[0]-a[0])*r/2)**2;return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));};

/** UI searches reference an exact ordered road point. They never send a free-form query. */
export function restaurantSearchContext(snapshot,{at='destination',index=0,radiusMeters=1000,foodPreferences=[],now=Date.now(),online=true}={}){
 const road=liveHotelRoadContext(snapshot,{now,online});if(!road||!['origin','destination','waypoint'].includes(at)||!Number.isSafeInteger(index)||index<0||index>7||at!=='waypoint'&&index!==0||![500,1000,2000].includes(radiusMeters))return null;
 let stops;try{stops=normalizeTripStops(snapshot.stops??[]);}catch{return null;}
 if(!freshMemoryRoad(snapshot,stops,{now}))return null;
 const point=at==='origin'?snapshot.origin:at==='destination'?snapshot.destination:stops[index]?.point;if(!point)return null;
 const request={quoteToken:road.quoteToken,routeId:road.routeId,at,index,radiusMeters};
 return {request,point:{label:point.label,coordinates:point.coordinates.slice()},expiry:road.expiry,identity:JSON.stringify([road.identity,request,foodPreferences]),stops};
}
export function restaurantSearchReplyValid(reply,context,{now=Date.now()}={}){
 if(!context||!record(reply)||!['ready','no-data'].includes(reply.status)||reply.dataMode!=='reported-places'||reply.coverage!=='limited'||typeof reply.truncated!=='boolean'||typeof reply.fromCache!=='boolean'||!sourceValid(reply.source)||!same(reply.road,{quoteToken:context.request.quoteToken,routeId:context.request.routeId})||!same(reply.search,{at:context.request.at,index:context.request.index,radiusMeters:context.request.radiusMeters,point:context.point}))return false;
 return restaurantListingsValid(reply,{point:context.point,radiusMeters:context.request.radiusMeters,expiry:context.expiry},{now});
}
/** Shared reported-place checks, with the original source deadline and unknown facts. */
export function restaurantListingsValid(reply,context,{now=Date.now()}={}){
 if(!context||!record(reply)||!['ready','no-data'].includes(reply.status)||reply.dataMode!=='reported-places'||reply.coverage!=='limited'||typeof reply.truncated!=='boolean'||typeof reply.fromCache!=='boolean'||!sourceValid(reply.source))return false;
 const dataset=restaurantDatasetSource(reply.source);
 if(dataset&&reply.osmBaseAt!==null)return false;
 const fetched=Date.parse(reply.fetchedAt??''),expiry=Date.parse(reply.expiresAt??''),osm=reply.osmBaseAt===null?null:Date.parse(reply.osmBaseAt);
 if(!Number.isFinite(now)||!Number.isFinite(fetched)||fetched>now||now-fetched>=900000||!Number.isFinite(expiry)||expiry<=now||expiry>Math.min(context.expiry,fetched+900000)||reply.osmBaseAt!==null&&(!Number.isFinite(osm)||osm>fetched)||!Array.isArray(reply.candidates)||reply.candidates.length>12||reply.status==='ready'&&!reply.candidates.length||reply.status==='no-data'&&reply.candidates.length)return false;
 const ids=new Set();
 for(const item of reply.candidates){
  if(!record(item)||!record(item.osm)||!['node','way','relation'].includes(item.osm.type)||!Number.isSafeInteger(item.osm.id)||item.osm.id<=0||item.id!==`osm-${item.osm.type}-${item.osm.id}`||ids.has(item.id)||!text(item.name,180)||!['restaurant','fast_food','cafe'].includes(item.kind)||!coords(item.coordinates)||item.pointBasis!==(dataset?'dataset-point':item.osm.type==='node'?'mapped-node':'geometry-center')||!Number.isSafeInteger(item.distanceMeters)||item.distanceMeters<0||item.distanceMeters>context.radiusMeters+1||Math.abs(item.distanceMeters-Math.round(distance(context.point.coordinates,item.coordinates)))>1||!['address','cuisine','openingHours'].every(key=>optionalText(item[key]))||item.phone!==null&&!/^\+[1-9]\d{6,14}$/.test(item.phone)||item.website!==null&&!https(item.website)||item.sourceUrl!==`https://www.openstreetmap.org/${item.osm.type}/${item.osm.id}`||item.rating!==null||item.costCents!==null||item.openingStatus!=='unknown'||item.dietarySuitability!=='unknown'||item.entranceVerified!==false)return false;
  ids.add(item.id);
 }
 return true;
}
/** A mapped POI is a point for explicit review, never a verified legal entrance. */
export function restaurantBreakCandidate(item){
 if(!item||!text(item.name,180)||!coords(item.coordinates)||!/^osm-(?:node|way|relation)-\d+$/.test(item.id??'')||!/^https:\/\/www\.openstreetmap\.org\/(?:node|way|relation)\/\d+$/.test(item.sourceUrl??''))return null;
 const label=`${item.name}${item.address?` · ${item.address}`:''}`.slice(0,240).replace(/[\ud800-\udbff]$/,'');
 return {name:item.name,point:{label,coordinates:item.coordinates.slice()},address:label,phone:item.phone??null,sourceUrl:item.sourceUrl,listedDirection:null};
}
