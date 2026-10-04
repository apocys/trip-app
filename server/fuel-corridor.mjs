import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {RequestError} from '../shared/planner.mjs';
import {geometry,anchors,nearest,vector,angle,R} from '../shared/road-areas.mjs';
import {FUEL_SOURCE,FUEL_TYPES} from './fuel.mjs';
import {validCoordinates} from './geography.mjs';
import {validRoad,validRoadResult,orderedGeometry} from './fuel-detours.mjs';

const FUEL_TTL=600000,PRICE_TTL=86400000;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const fresh=(value,time,ttl)=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&time>=Date.parse(value)&&time-Date.parse(value)<=ttl;
const named=value=>typeof value==='string'&&value.trim().length>=3&&value.length<=240&&!/[\u0000-\u001f\u007f]/.test(value)&&!/^[-+\d.,()\s]+$/.test(value);
function stationRow(row,fuel,time,road,area) {
  const point=[row?.coordinates?.lon,row?.coordinates?.lat];
  if(!row||typeof row.id!=='string'||row.id.length<3||row.id.length>100||!named(row.address)||!named(row.city)||row.fuel!==fuel||row.sourceUrl!==FUEL_SOURCE||!validCoordinates(point)||!Number.isSafeInteger(row.priceMilliEurosPerLitre)||row.priceMilliEurosPerLitre<1||row.priceMilliEurosPerLitre>9999||typeof row.fetchedAt!=='string'||!Number.isFinite(Date.parse(row.fetchedAt))||Date.parse(row.fetchedAt)>time)return null;
  // An upstream radius response must also match the sampled area; geometry alone cannot extend its scope.
  if(angle(vector(point),vector(area.coordinates))*R>10001)return null;
  const match=nearest(point,road);if(match.distanceFromRouteMeters>3000)return null;
  const freshness=fresh(row.observedAt,time,PRICE_TTL)?'reported-within-24h':!Number.isFinite(Date.parse(row.observedAt))?'unknown':Date.parse(row.observedAt)>time?'future-timestamp':'older-than-24h';
  return {...structuredClone(row),...match,distanceFromRouteMeters:Math.round(match.distanceFromRouteMeters),distanceAlongRouteMeters:Math.round(match.distanceAlongRouteMeters),freshness,routeReachability:'unknown',stationAccess:'unverified'};
}
const fingerprint=row=>JSON.stringify([row.coordinates?.lon,row.coordinates?.lat,row.address,row.city,row.fuel,row.priceMilliEurosPerLitre,row.observedAt,row.stockStatus]);
/** Explicitly samples three bounded source areas. It never claims complete road coverage or legal access. */
export function createFuelCorridorService({now=()=>Date.now(),getRouteEntry,registerCorridor,assertAdmission=()=>{}}) {
  let active=0;
  async function fuelCorridor(input,{queryFuel=/** @type {((search:any,fuel:string,options?:any)=>Promise<any>)|null} */(null),signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}) {
    if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input))||Reflect.ownKeys(input).length!==3||Reflect.ownKeys(input).some(key=>!['quoteToken','routeId','fuel'].includes(String(key)))||!token(input.quoteToken)||typeof input.routeId!=='string'||input.routeId.length<3||input.routeId.length>240||!Object.hasOwn(FUEL_TYPES,input.fuel))fail('Choose a current road and a supported fuel grade.');
    const entry=structuredClone(getRouteEntry(input)),time=now(),route=entry?.routes?.find(value=>value?.id===input.routeId);
    const current=()=>Number.isFinite(now())&&entry?.expiresAt>now()&&validRoadResult(entry.result,entry.request,now());
    if(!entry?.request||!Number.isFinite(time)||!current()||!validRoad(route,2+(entry.request.waypoints??[]).length)||Array.from(route.geometry.coordinates).some(point=>!validCoordinates(point))||!orderedGeometry(route.geometry.coordinates,entry.request))fail('Recheck a precise source-backed road before searching along it.');
    if(typeof queryFuel!=='function')fail('Connect the reported-price source before searching along the road.');
    const checkpoint=()=>{checkRequest({...options,signal,check});if(!current())fail('The road preview expired during the fuel search.');};
    const road=geometry(route.geometry.coordinates),samples=anchors(road);
    const base={searchMode:'corridor',scope:'sampled-road-areas',sortScope:'route-progress',coverageComplete:false,sourceUrl:FUEL_SOURCE,reportedPricesOnly:true,routeId:input.routeId,fuel:input.fuel,routeReachability:'unknown',stationAccess:'unverified',maxStations:20,stations:[],queryCount:0,sampledAreas:[],fetchedAt:null,truncated:null,disclosure:'Three sampled road areas at most. Approximate distance to the road only; coverage, legal station access, arrival stock, opening and whole-trip savings are unverified.'};
    if(active>=2)return {...base,status:'unavailable',reason:'busy'};
    if(!signal?.aborted){checkpoint();assertAdmission();checkpoint();}
    active++;
    try {
      const rows=new Map(),seen=new Map(),conflicts=new Set(),areas=[],fetches=[];let failed=false,stale=false,truncated=false,unknownTruncation=false,queryCount=0;
      for(const sample of samples){
        if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return {...base,status:'cancelled',queryCount,sampledAreas:areas};}
        if(!current())fail('The road preview expired during the fuel search.');checkRequest({...options,signal,check});
        queryCount++;let response;
        try{response=await queryFuel({coordinates:sample.coordinates.slice(),radiusKm:10},input.fuel,{...options,signal,check:checkpoint});}catch(error){if(error instanceof PlanningLimitError)throw error;response=null;}
        if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return {...base,status:'cancelled',queryCount,sampledAreas:areas};}
        if(!current())fail('The road preview expired during the fuel search.');checkRequest({...options,signal,check});
        const scoped=response?.searchMode==='coordinates'&&response.reportedPricesOnly===true&&response.sourceUrl===FUEL_SOURCE&&response.fuel===input.fuel&&response.radiusKm===10&&validCoordinates(response.coordinates)&&response.coordinates.every((value,index)=>Math.abs(value-sample.coordinates[index])<1e-9)&&Array.isArray(response.stations)&&response.stations.length<=20;
        const usable=scoped&&['ready','no-data','stale-cache'].includes(response.status)&&typeof response.fetchedAt==='string'&&Number.isFinite(Date.parse(response.fetchedAt))&&Date.parse(response.fetchedAt)<=now();
        const status=usable?(response.status==='stale-cache'||!fresh(response.fetchedAt,now(),FUEL_TTL)?'stale-cache':response.status):'unavailable';
        areas.push({progress:sample.progress,radiusKm:10,status,fetchedAt:usable?response.fetchedAt:null,totalReportedMatches:usable&&Number.isSafeInteger(response.totalReportedMatches)&&response.totalReportedMatches>=response.stations.length?response.totalReportedMatches:null,truncated:usable&&typeof response.truncated==='boolean'?response.truncated:null});
        if(!usable){failed=true;continue;}
        if(status==='stale-cache')stale=true;
        fetches.push(response.fetchedAt);truncated ||= response.truncated===true;unknownTruncation ||= typeof response.truncated!=='boolean';
        for(const station of response.stations){
          // Check identity conflicts before proximity filtering: moving a repeated ID off-road cannot
          // preserve an earlier price ticket for a different reported point.
          if(station?.sourceUrl===FUEL_SOURCE&&station.fuel===input.fuel&&typeof station.id==='string'&&station.id.length>=3&&station.id.length<=100){
            const key=fingerprint(station);
            if(seen.has(station.id)&&seen.get(station.id)!==key){rows.delete(station.id);conflicts.add(station.id);failed=true;continue;}
            seen.set(station.id,key);
          }
          const row=stationRow(station,input.fuel,now(),road,sample);if(!row||conflicts.has(row.id))continue;
          const previous=rows.get(row.id);
          if(previous){if(Date.parse(row.fetchedAt)<Date.parse(previous.fetchedAt))rows.set(row.id,row);}
          else rows.set(row.id,row);
        }
      }
      if(!current())fail('The road preview expired during the fuel search.');checkRequest({...options,signal,check});
      const responseTime=now(),candidates=[...rows.values()].map(row=>({...row,freshness:fresh(row.observedAt,responseTime,PRICE_TTL)?'reported-within-24h':row.freshness==='reported-within-24h'?'older-than-24h':row.freshness})).sort((a,b)=>a.distanceAlongRouteMeters-b.distanceAlongRouteMeters||a.distanceFromRouteMeters-b.distanceFromRouteMeters||a.id.localeCompare(b.id));
      // A later sample may outlive earlier source evidence; never issue a fresh ticket then.
      stale ||= fetches.some(value=>!fresh(value,responseTime,FUEL_TTL))||candidates.some(row=>!fresh(row.fetchedAt,responseTime,FUEL_TTL));
      const status=failed?(candidates.length?'partial':'unavailable'):stale?'stale-cache':candidates.length?'ready':'no-data';
      const result={...base,status,stations:candidates.slice(0,20),queryCount,sampledAreas:areas.map(area=>['ready','no-data'].includes(area.status)&&!fresh(area.fetchedAt,responseTime,FUEL_TTL)?{...area,status:'stale-cache'}:area),fetchedAt:fetches.length?fetches.reduce((a,b)=>Date.parse(a)<Date.parse(b)?a:b):null,truncated:truncated||candidates.length>20?true:unknownTruncation?null:false};
      return status==='ready'?registerCorridor(result,{quoteToken:input.quoteToken,routeId:input.routeId,expiresAt:entry.expiresAt}):result;
    }finally{active--;}
  }
  return {fuelCorridor};
}
