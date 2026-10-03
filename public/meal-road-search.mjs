import {liveHotelRoadContext} from './live-planner.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {normalizeMealRoadContext,deriveMealRoadArea,deriveMealRoadAreas} from './meal-road-position.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
import {restaurantListingsValid} from './restaurant-search.mjs';

const record=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const coords=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
// Node and browser V8 builds can differ by a few floating-point ulps. Preserve
// exact source/timing fields while allowing only a sub-centimetre point delta.
function sameArea(actual,expected){
 if(!record(actual?.point)||!coords(actual.point.coordinates)||!coords(expected?.point?.coordinates)||angle(vector(actual.point.coordinates),vector(expected.point.coordinates))*R>.005)return false;
 return same({...actual,point:{...actual.point,coordinates:expected.point.coordinates}},expected);
}

/** Bound source context: changing timing, roads or food preferences revokes the search.
 * @param {any} snapshot
 * @param {{departureDate?:string,schedule?:any,mealPreferences?:any,foodPreferences?:any[],now?:number,online?:boolean}} options
 */
export function mealRoadContext(snapshot,{departureDate,schedule,mealPreferences,foodPreferences=[],now=Date.now(),online=true}={}){
 const road=liveHotelRoadContext(snapshot,{now,online});if(!road)return null;
 let context;try{context=normalizeMealRoadContext({departureDate,schedule,stops:snapshot.stops??[],mealPreferences});}catch{return null;}
 if(!freshMemoryRoad(snapshot,context.stops,{now}))return null;
 const selected=structuredClone(snapshot.result.routes.find(row=>row.id===road.routeId));
 const requestBase={quoteToken:road.quoteToken,routeId:road.routeId,context};
 return {requestBase,selected,source:structuredClone(snapshot.result.source),fetchedAt:snapshot.result.fetchedAt,expiry:road.expiry,identity:JSON.stringify([road.identity,context,foodPreferences])};
}
export function mealAreaReplyValid(reply,context,windowId,{now=Date.now()}={}){
 if(!context||!record(reply)||reply.status!=='ready'||reply.fetchedAt!==context.fetchedAt||!record(reply.area)||!token(reply.area.token)||!same(reply.road,{quoteToken:context.requestBase.quoteToken,routeId:context.requestBase.routeId})||!same(reply.context,context.requestBase.context)||!same(reply.source,context.source))return false;
 const fetched=Date.parse(reply.fetchedAt??''),expiry=Date.parse(reply.expiresAt??'');
 if(!Number.isFinite(now)||!Number.isFinite(fetched)||fetched>now||now-fetched>=900000||!Number.isFinite(expiry)||expiry<=now||expiry>Math.min(context.expiry,fetched+900000))return false;
 let derived;try{derived=deriveMealRoadArea(context.selected,context.requestBase.context,windowId);}catch{return false;}
 const {token:_token,...area}=reply.area;
 return derived.status==='ready'&&sameArea(area,derived.area);
}
export function mealRestaurantsReplyValid(reply,context,area,radiusMeters,{now=Date.now()}={}){
 if(!context||!record(area)||!token(area.token)||![500,1000,2000].includes(radiusMeters)||!record(reply)||reply.scope!=='meal-road-area'||reply.radiusMeters!==radiusMeters||!same(reply.road,{quoteToken:context.requestBase.quoteToken,routeId:context.requestBase.routeId})||!same(reply.context,context.requestBase.context)||!same(reply.area,area))return false;
 let derived;try{derived=deriveMealRoadArea(context.selected,context.requestBase.context,area.id);}catch{return false;}
 const {token:_token,...position}=area;if(derived.status!=='ready'||!sameArea(position,derived.area))return false;
 return restaurantListingsValid(reply,{point:area.point,radiusMeters,expiry:context.expiry},{now});
}

/** Each area keeps independent evidence; a partial search never becomes a complete one. */
export function mealCorridorReplyValid(reply,context,windowId,radiusMeters,{now=Date.now()}={}){
 if(!context||!record(reply)||!['ready','no-data','partial'].includes(reply.status)||reply.scope!=='meal-window-corridor'||reply.coverage!=='limited'||reply.radiusMeters!==radiusMeters||![500,1000,2000].includes(radiusMeters)||reply.fetchedAt!==context.fetchedAt||!same(reply.source,context.source)||!same(reply.road,{quoteToken:context.requestBase.quoteToken,routeId:context.requestBase.routeId})||!same(reply.context,context.requestBase.context)||!Array.isArray(reply.areas)||!Array.isArray(reply.results)||reply.areas.length<1||reply.areas.length>3||reply.results.length!==reply.areas.length)return false;
 let derived;try{derived=deriveMealRoadAreas(context.selected,context.requestBase.context,windowId);}catch{return false;}
 if(derived.status!=='ready'||reply.timetableStatus!==derived.timetableStatus||reply.areas.length!==derived.areas.length)return false;
 const keys=new Set(),deadline=Date.parse(reply.expiresAt??'');let completed=0,queried=0,choices=0,earliest=context.expiry;
 for(const [index,area] of reply.areas.entries()){
  if(!record(area)||!token(area.token)||keys.has(area.token))return false;keys.add(area.token);
  const {token:_token,...position}=area;if(!sameArea(position,derived.areas[index]))return false;
  const row=reply.results[index];
  if(!record(row)||row.scope!=='meal-road-area'||row.radiusMeters!==radiusMeters||!same(row.area,area)||!same(row.road,reply.road)||!same(row.context,reply.context))return false;
  if(['ready','no-data'].includes(row.status)){
   if(!restaurantListingsValid(row,{point:area.point,radiusMeters,expiry:context.expiry},{now}))return false;
   completed++;queried++;choices+=row.candidates.length;earliest=Math.min(earliest,Date.parse(row.expiresAt));
  }else{
   if(!['busy','unavailable','disabled','budget-exhausted','not-searched'].includes(row.status)||!Array.isArray(row.candidates)||row.candidates.length||row.fetchedAt!==null||row.expiresAt!==null)return false;
   if(row.status!=='not-searched')queried++;
  }
 }
 if(!Number.isFinite(now)||!Number.isFinite(deadline)||deadline<=now||deadline!==earliest||!same(reply.counts,{planned:reply.areas.length,queried,completed})||reply.completed!==(completed===reply.areas.length))return false;
 return completed===reply.areas.length?reply.status===(choices?'ready':'no-data'):completed>0&&reply.status==='partial';
}
