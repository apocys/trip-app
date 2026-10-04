import {TICKET_LIMITS,publishTickets} from './ticket-capacity.mjs';
import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {randomBytes} from 'node:crypto';
import {RequestError} from '../shared/planner.mjs';
import {validateRouteRequest} from './geography.mjs';
import {validRoad,validRoadResult,orderedGeometry} from './fuel-detours.mjs';
import {normalizeMealRoadContext,deriveMealRoadArea,deriveMealRoadAreas} from '../public/meal-road-position.mjs';

const fail=()=>{throw new RequestError('Choose a current road and meal window.',[],'INVALID_PROVIDER_REQUEST');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const samePoint=(a,b)=>a?.label===b?.label&&JSON.stringify(a?.coordinates)===JSON.stringify(b?.coordinates);
export function createMealRoadSearchService({getRouteEntry,provider,now=()=>Date.now()}){
 const areas=new Map();
 function road(input){
  if(!token(input.quoteToken)||typeof input.routeId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(input.routeId))fail();
  const entry=structuredClone(getRouteEntry(input));let request;try{request=validateRouteRequest(entry?.request);}catch{fail();}
  const selected=entry.routes?.find(row=>row.id===input.routeId),count=(request.waypoints?.length??0)+2,expiry=Math.min(entry.expiresAt,Date.parse(entry.result?.fetchedAt??'')+900000);
  const current=()=>Number.isFinite(expiry)&&expiry>now()&&validRoadResult(entry.result,request,now())&&selected&&validRoad(selected,count)&&orderedGeometry(selected.geometry.coordinates,request);
  if(!current())fail();return {entry,request,selected,expiry,current};
 }
 function prepare(raw){
  if(!exact(raw,['quoteToken','routeId','windowId','context'])||typeof raw.windowId!=='string'||!/^20\d{2}-\d{2}-\d{2}:(?:lunch|dinner)$/.test(raw.windowId))fail();
  const bound=road(raw);let context;try{context=normalizeMealRoadContext(raw.context);}catch{fail();}
  if(context.stops.length!==(bound.request.waypoints?.length??0)||context.stops.some((stop,index)=>!samePoint(stop.point,bound.request.waypoints[index])))fail();
  const base={road:{quoteToken:raw.quoteToken,routeId:raw.routeId},context,source:structuredClone(bound.entry.result.source),fetchedAt:bound.entry.result.fetchedAt,expiresAt:new Date(bound.expiry).toISOString()};
  return {bound,context,base};
 }
 function issue(base,positions,expiry){
  const values=positions.map(position=>({...position,token:randomBytes(24).toString('base64url')}));
  publishTickets(areas,values.map(value=>[value.token,{...structuredClone(base),area:structuredClone(value),expiresAt:expiry}]),TICKET_LIMITS.meals,now());return values;
 }
 function area(raw){
  const {bound,context,base}=prepare(raw),derived=deriveMealRoadArea(bound.selected,context,raw.windowId);
  if(derived.status!=='ready')return {...base,...derived};
  return {...base,status:'ready',area:issue(base,[derived.area],bound.expiry)[0]};
 }
 /** Internal sampled-area issuance; coordinates remain private server choices. */
 function corridorAreas(raw){
  const {bound,context,base}=prepare(raw),derived=deriveMealRoadAreas(bound.selected,context,raw.windowId);
  return {...base,...derived,areas:derived.status==='ready'?issue(base,derived.areas,bound.expiry):[]};
 }
 function storedArea(raw){
  if(!exact(raw,['mealAreaToken','radiusMeters'])||!token(raw.mealAreaToken)||![500,1000,2000].includes(raw.radiusMeters))fail();
  const stored=areas.get(raw.mealAreaToken);if(!stored||stored.expiresAt<=now())fail();const bound=road(stored.road);
  return {stored,bound};
 }
 function areaWorkHint(raw){
  const {stored,bound}=storedArea(raw);
  if(typeof provider.queryWorkHint!=='function')return null;
  const hint=provider.queryWorkHint({coordinates:stored.area.point.coordinates.slice(),radiusMeters:raw.radiusMeters});
  const expiry=Math.min(stored.expiresAt,bound.expiry);
  return {...hint,expiresAt:hint.expiresAt===null?null:new Date(Math.min(expiry,Date.parse(hint.expiresAt))).toISOString(),roadExpiresAt:new Date(expiry).toISOString()};
 }
 async function search(raw,options={}){
  checkRequest(options);
  const {stored,bound}=storedArea(raw);
  const checkpoint=()=>{checkRequest(options);if(!bound.current()||stored.expiresAt<=now())throw new RequestError('The road preview expired during the meal search.',[],'INVALID_PROVIDER_REQUEST');};
  let result;try{result=await provider.query({coordinates:stored.area.point.coordinates.slice(),radiusMeters:raw.radiusMeters},{...options,signal:options.signal,check:checkpoint});}catch(error){if(error instanceof PlanningLimitError)throw error;checkRequest(options);if(bound.current()&&stored.expiresAt>now())throw error;result={};}
  checkRequest(options);
  if(!bound.current()||stored.expiresAt<=now())return {status:'expired',candidates:[],fetchedAt:null,expiresAt:null};
  const fetched=Date.parse(result.fetchedAt??''),expiry=Math.min(stored.expiresAt,bound.expiry,fetched+900000);
  if(['ready','no-data'].includes(result.status)&&(!Number.isFinite(fetched)||fetched>now()||expiry<=now()))return {status:'expired',candidates:[],fetchedAt:null,expiresAt:null};
  return {...result,scope:'meal-road-area',radiusMeters:raw.radiusMeters,area:structuredClone(stored.area),road:structuredClone(stored.road),context:structuredClone(stored.context),expiresAt:['ready','no-data'].includes(result.status)?new Date(expiry).toISOString():null};
 }
 return {area,search,corridorAreas,areaWorkHint};
}
