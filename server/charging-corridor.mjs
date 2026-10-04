import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {RequestError} from '../shared/planner.mjs';
import {geometry,anchors,nearest,vector,angle,R} from '../shared/road-areas.mjs';
import {CHARGING_SOURCE,DYNAMIC_CHARGING_SOURCE} from './charging.mjs';
import {validCoordinates} from './geography.mjs';
import {validRoad,validRoadResult,orderedGeometry,pause} from './fuel-detours.mjs';
import {chargingStationPoint,chargingStationSource,chargingPointsMatching} from '../public/charging-search.mjs';

const TTL=600000,DYNAMIC_TTL=180000;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const dated=(value,time)=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=time;
const fresh=(value,time,ttl=TTL)=>dated(value,time)&&time<Date.parse(value)+ttl;
const oldest=(a,b)=>Date.parse(a)<Date.parse(b)?a:b;
const named=value=>typeof value==='string'&&value.trim().length>=3&&value.length<=240&&!/[\u0000-\u001f\u007f]/.test(value)&&!/^[-+\d.,()\s]+$/.test(value);
const staticIdentity=row=>JSON.stringify([row.coordinates,row.stationId??null,row.name??null,row.address,row.city??null,chargingStationSource(row)]);
const pointIdentity=point=>JSON.stringify([[...point.connectors].sort(),point.powerKw??null]);
function observation(point,response,time) {
  const valid=point.dynamicSourceUrl===DYNAMIC_CHARGING_SOURCE&&response.dynamicSourceUrl===DYNAMIC_CHARGING_SOURCE&&dated(response.dynamicFetchedAt,time)&&fresh(point.availabilityObservedAt,time,DYNAMIC_TTL)&&point.availabilityFreshness==='fresh'&&['available','occupied','unavailable','unknown'].includes(point.availability);
  return {...point,availability:valid?point.availability:'unknown',availabilityFreshness:valid?'fresh':['unknown','unmatched','conflict','future','stale'].includes(point.availabilityFreshness)?point.availabilityFreshness:dated(point.availabilityObservedAt,time)&&!fresh(point.availabilityObservedAt,time,DYNAMIC_TTL)?'stale':'unknown',connectorStates:valid&&point.connectorStates&&typeof point.connectorStates==='object'&&!Array.isArray(point.connectorStates)?Object.fromEntries(Object.entries(point.connectorStates).filter(([key,value])=>point.connectors.includes(key)&&['functional','unavailable','unknown'].includes(value))):{},dynamicFetchedAt:dated(response.dynamicFetchedAt,time)?response.dynamicFetchedAt:null,dynamicSourceUrl:point.dynamicSourceUrl===DYNAMIC_CHARGING_SOURCE?DYNAMIC_CHARGING_SOURCE:null};
}
function stationRow(row,response,time,road,area) {
  if(!row||typeof row.id!=='string'||row.id.length<1||row.id.length>160||!named(row.address)||!chargingStationPoint(row)||!chargingStationSource(row)||row.directorySourceUrl!==CHARGING_SOURCE||!dated(row.fetchedAt,time)||!Array.isArray(row.points)||row.points.length<1||row.points.length>100)return null;
  const points=chargingPointsMatching(row,{connector:'any',minPowerKw:0});
  if(points.length!==row.points.length||new Set(points.map(point=>point.id)).size!==points.length)return null;
  if(angle(vector(row.coordinates),vector(area.coordinates))*R>10001)return null;
  const match=nearest(row.coordinates,road);if(match.distanceFromRouteMeters>3000)return null;
  return {...structuredClone(row),...match,distanceFromRouteMeters:Math.round(match.distanceFromRouteMeters),distanceAlongRouteMeters:Math.round(match.distanceAlongRouteMeters),staticFetchedAt:row.fetchedAt,points:points.map(point=>({...observation(structuredClone(point),response,time),staticFetchedAt:row.fetchedAt})),availability:'unknown',routeReachability:'unknown',stationAccess:'unverified'};
}
function mergePoint(previous,next) {
  const a=Date.parse(previous.availabilityObservedAt),b=Date.parse(next.availabilityObservedAt);
  const picked=!Number.isFinite(a)||Number.isFinite(b)&&(b>a||b===a&&Date.parse(next.dynamicFetchedAt)>Date.parse(previous.dynamicFetchedAt))?next:previous;
  const merged={...picked,staticFetchedAt:oldest(previous.staticFetchedAt,next.staticFetchedAt)};
  if(Number.isFinite(a)&&a===b&&JSON.stringify([previous.availability,previous.connectorStates])!==JSON.stringify([next.availability,next.connectorStates]))return {...merged,availability:'unknown',availabilityFreshness:'conflict',connectorStates:{}};
  return merged;
}
/** Bounded sampled road areas, never continuous coverage or an arrival occupancy promise. */
export function createChargingCorridorService({now=()=>Date.now(),getRouteEntry,registerCorridor,assertAdmission=()=>{},wait=pause,wallNow=()=>Date.now()}) {
  let active=0,lastStart=null,queue=Promise.resolve();
  async function pace(signal) {
    let release=()=>{};const previous=queue;queue=new Promise(resolve=>{release=resolve;});await previous;
    try {
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return false;}
      while(lastStart!==null&&!signal?.aborted&&wallNow()-lastStart<1000)await wait(1000-(wallNow()-lastStart),signal);
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return false;}
      lastStart=wallNow();return true;
    }finally{release();}
  }
  async function chargingCorridor(input,{queryCharging=/** @type {((search:any,options?:any)=>Promise<any>)|null} */(null),signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}) {
    if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input))||Reflect.ownKeys(input).length!==2||Reflect.ownKeys(input).some(key=>!['quoteToken','routeId'].includes(String(key)))||!token(input.quoteToken)||typeof input.routeId!=='string'||input.routeId.length<3||input.routeId.length>100)fail('Choose a current road before searching for charging along it.');
    const entry=structuredClone(getRouteEntry(input)),route=entry?.routes?.find(value=>value?.id===input.routeId);
    const current=()=>Number.isFinite(now())&&entry?.expiresAt>now()&&validRoadResult(entry.result,entry.request,now());
    if(!entry?.request||!current()||!validRoad(route,2+(entry.request.waypoints??[]).length)||Array.from(route.geometry.coordinates).some(point=>!validCoordinates(point))||!orderedGeometry(route.geometry.coordinates,entry.request))fail('Recheck a precise source-backed road before searching along it.');
    if(typeof queryCharging!=='function')fail('Connect the reported charging directory before searching along the road.');
    const checkpoint=()=>{checkRequest({...options,signal,check});if(!current())fail('The road preview expired during the charging search.');};
    const road=geometry(route.geometry.coordinates),samples=anchors(road);
    const base={searchMode:'corridor',scope:'sampled-road-areas',sortScope:'route-progress',coverageComplete:false,sourceUrl:CHARGING_SOURCE,routeId:input.routeId,routeReachability:'unknown',stationAccess:'unverified',maxStations:12,stations:[],queryCount:0,sampledAreas:[],fetchedAt:null,truncated:null,disclosure:'Three sampled road areas at most. Approximate road proximity only; coverage, legal station access, arrival occupancy, compatibility, charging duration and whole-trip savings are unverified.'};
    if(active>=2)return {...base,status:'unavailable',reason:'busy'};
    if(!signal?.aborted){checkpoint();assertAdmission();checkpoint();}
    active++;
    try {
      const rows=new Map(),seen=new Map(),pointSeen=new Map(),conflicts=new Set(),areas=[],fetches=[];let failed=false,stale=false,truncated=false,unknownTruncation=false,noCoverage=0,queryCount=0;
      for(const sample of samples){
        if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return {...base,status:'cancelled',queryCount,sampledAreas:areas};}
        if(!current())fail('The road preview expired during the charging search.');checkRequest({...options,signal,check});
        if(!await pace(signal))return {...base,status:'cancelled',queryCount,sampledAreas:areas};
        if(!current())fail('The road preview expired during the charging search.');checkRequest({...options,signal,check});
        queryCount++;let response;
        try{response=await queryCharging({coordinates:sample.coordinates.slice(),radiusKm:10},{...options,signal,check:checkpoint});}catch(error){if(error instanceof PlanningLimitError)throw error;response=null;}
        if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return {...base,status:'cancelled',queryCount,sampledAreas:areas};}
        if(!current())fail('The road preview expired during the charging search.');checkRequest({...options,signal,check});
        const scoped=response?.sourceUrl===CHARGING_SOURCE&&response.radiusKm===10&&validCoordinates(response.coordinates)&&response.coordinates.every((value,index)=>Math.abs(value-sample.coordinates[index])<1e-9)&&Array.isArray(response.stations)&&response.stations.length<=12;
        const outside=scoped&&response.status==='no-coverage'&&response.stations.length===0;
        const usable=scoped&&['ready','no-data','stale-cache'].includes(response.status)&&dated(response.fetchedAt,now());
        const status=outside?'no-coverage':usable?(response.status==='stale-cache'||!fresh(response.fetchedAt,now())?'stale-cache':response.status):'unavailable';
        const returned=usable&&Number.isSafeInteger(response.returnedReportedRows)&&response.returnedReportedRows>=response.stations.length&&response.returnedReportedRows<=100?response.returnedReportedRows:null;
        const total=usable&&Number.isSafeInteger(response.totalReportedRowsInBoundingBox)&&response.totalReportedRowsInBoundingBox>=(returned??response.stations.length)?response.totalReportedRowsInBoundingBox:null;
        areas.push({progress:sample.progress,radiusKm:10,status,fetchedAt:usable?response.fetchedAt:null,totalReportedRowsInBoundingBox:total,returnedReportedRows:returned,truncated:scoped&&typeof response.truncated==='boolean'?response.truncated:null});
        if(outside){noCoverage++;continue;}
        if(!usable){failed=true;continue;}
        stale ||= status==='stale-cache';fetches.push(response.fetchedAt);truncated ||= response.truncated===true;unknownTruncation ||= typeof response.truncated!=='boolean';
        for(const station of response.stations){
          // Conflicts are checked before proximity: moving an ID off-road must revoke an earlier candidate.
          if(typeof station?.id==='string'&&chargingStationSource(station)){
            const key=staticIdentity(station),previous=seen.get(station.id);let conflict=previous!==undefined&&previous!==key;
            seen.set(station.id,key);
            for(const point of Array.isArray(station.points)?station.points:[]){
              if(typeof point?.id!=='string'||!Array.isArray(point.connectors))continue;
              const pkey=pointIdentity(point),identity=pointSeen.get(point.id);
              if(identity&&(identity.key!==pkey||identity.stationId!==station.id)){conflict=true;rows.delete(identity.stationId);conflicts.add(identity.stationId);}
              pointSeen.set(point.id,{key:pkey,stationId:station.id});
            }
            if(conflict){rows.delete(station.id);conflicts.add(station.id);failed=true;continue;}
          }
          const row=stationRow(station,response,now(),road,sample);if(!row||conflicts.has(row.id))continue;
          const previous=rows.get(row.id);
          if(!previous){rows.set(row.id,row);continue;}
          const merged=new Map(previous.points.map(point=>[point.id,point]));for(const point of row.points)merged.set(point.id,merged.has(point.id)?mergePoint(merged.get(point.id),point):point);
          if(merged.size>100){rows.delete(row.id);conflicts.add(row.id);failed=true;continue;}
          rows.set(row.id,{...previous,fetchedAt:oldest(previous.fetchedAt,row.fetchedAt),staticFetchedAt:oldest(previous.staticFetchedAt,row.staticFetchedAt),points:[...merged.values()]});
        }
      }
      if(!current())fail('The road preview expired during the charging search.');checkRequest({...options,signal,check});
      const time=now(),candidates=[...rows.values()].map(row=>({...row,points:row.points.map(point=>fresh(point.availabilityObservedAt,time,DYNAMIC_TTL)&&point.availabilityFreshness==='fresh'?point:{...point,availability:'unknown',availabilityFreshness:point.availabilityFreshness==='fresh'?'stale':point.availabilityFreshness,connectorStates:{}})})).sort((a,b)=>a.distanceAlongRouteMeters-b.distanceAlongRouteMeters||a.distanceFromRouteMeters-b.distanceFromRouteMeters||a.id.localeCompare(b.id));
      stale ||= fetches.some(value=>!fresh(value,time))||candidates.some(row=>!fresh(row.fetchedAt,time));
      const incomplete=failed||noCoverage>0&&noCoverage<samples.length;
      const status=incomplete?(candidates.length?'partial':'unavailable'):noCoverage===samples.length?'no-coverage':stale?'stale-cache':candidates.length?'ready':'no-data';
      const result={...base,status,stations:candidates.slice(0,12),queryCount,sampledAreas:areas.map(area=>['ready','no-data'].includes(area.status)&&!fresh(area.fetchedAt,time)?{...area,status:'stale-cache'}:area),fetchedAt:fetches.length?fetches.reduce(oldest):null,truncated:truncated||candidates.length>12?true:unknownTruncation?null:false};
      return status==='ready'?registerCorridor(result,{quoteToken:input.quoteToken,routeId:input.routeId,expiresAt:Math.min(entry.expiresAt,Date.parse(entry.result.fetchedAt)+900000)}):result;
    }finally{active--;}
  }
  return {chargingCorridor};
}
