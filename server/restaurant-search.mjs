import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {RequestError} from '../shared/planner.mjs';
import {validateRouteRequest} from './geography.mjs';
import {validRoad,validRoadResult,orderedGeometry} from './fuel-detours.mjs';

const fail=()=>{throw new RequestError('Choose a current road and one of its selected points.',[],'INVALID_PROVIDER_REQUEST');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
export function validateRestaurantSearch(input){
 if(!exact(input,['quoteToken','routeId','at','index','radiusMeters'])||typeof input.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(input.quoteToken)||typeof input.routeId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(input.routeId)||!['origin','destination','waypoint'].includes(input.at)||!Number.isSafeInteger(input.index)||input.index<0||input.index>7||input.at!=='waypoint'&&input.index!==0||![500,1000,2000].includes(input.radiusMeters))fail();
 return {...input};
}
/** The caller selects a stored road point, never an arbitrary public-query location. */
export function createRestaurantSearchService({getRouteEntry,provider,now=()=>Date.now()}){
 async function search(raw,options={}){
  checkRequest(options);
  const input=validateRestaurantSearch(raw),entry=structuredClone(getRouteEntry(input));let request;
  try{request=validateRouteRequest(entry?.request);}catch{fail();}
  const points=[request.origin,...(request.waypoints??[]),request.destination],route=entry.routes?.find(row=>row.id===input.routeId);
  const expiry=Math.min(entry.expiresAt,Date.parse(entry.result?.fetchedAt??'')+900000);
  const current=()=>expiry>now()&&validRoadResult(entry.result,request,now())&&route&&validRoad(route,points.length)&&orderedGeometry(route.geometry.coordinates,request);
  if(!current())fail();
  const point=input.at==='origin'?request.origin:input.at==='destination'?request.destination:request.waypoints?.[input.index];if(!point)fail();
  const checkpoint=()=>{checkRequest(options);if(!current())throw new RequestError('The road preview expired during the restaurant search.',[],'INVALID_PROVIDER_REQUEST');};
  let result;try{result=await provider.query({coordinates:point.coordinates.slice(),radiusMeters:input.radiusMeters},{...options,signal:options.signal,check:checkpoint});}catch(error){if(error instanceof PlanningLimitError)throw error;checkRequest(options);if(current())throw error;result={};}
  checkRequest(options);
  if(!current())return {status:'expired',candidates:[],source:result.source,fetchedAt:null,expiresAt:null};
  const fetched=Date.parse(result.fetchedAt??''),sourceExpiry=Math.min(expiry,fetched+900000);
  if(['ready','no-data'].includes(result.status)&&(!Number.isFinite(fetched)||fetched>now()||sourceExpiry<=now()))return {status:'expired',candidates:[],source:result.source,fetchedAt:null,expiresAt:null};
  return {...result,search:{at:input.at,index:input.index,radiusMeters:input.radiusMeters,point:structuredClone(point)},road:{quoteToken:input.quoteToken,routeId:input.routeId},expiresAt:['ready','no-data'].includes(result.status)?new Date(sourceExpiry).toISOString():null};
 }
 return {search};
}
