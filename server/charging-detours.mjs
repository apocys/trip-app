import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {createHash} from 'node:crypto';
import {RequestError} from '../shared/planner.mjs';
import {createStayDetourService} from './stay-detours.mjs';
import {CHARGING_CONNECTORS,CHARGING_POWER_FILTERS,chargingPointsMatching,chargingStationPoint,chargingStationSource} from '../public/charging-search.mjs';

const DIRECTORY_TTL=600000;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const stationId=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=160&&!/[\u0000-\u0020\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value);
const fresh=(value,clock)=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=clock&&clock<Date.parse(value)+DIRECTORY_TTL;
const internalId=value=>`charging-${createHash('sha256').update(value).digest('hex').slice(0,32)}`;
const unknown=(id,reason)=>({stationId:id,status:/** @type {'unknown'} */('unknown'),reason,totalTripCostCents:null});
const caveats={availability:'unverified',stationAccess:'unverified',vehicleCompatibility:'unverified',reachability:'unverified',chargingDuration:'unverified',tariffs:'unverified'};

export function validateChargingDetourInput(input) {
  const keys=['quoteToken','routeId','stationToken','stationIds','insertionAfterStop','maxExtraMinutes','connector','minPowerKw'];
  if(!exact(input,keys)||!token(input.quoteToken)||!token(input.stationToken)||typeof input.routeId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(input.routeId)||!integer(input.insertionAfterStop,0,7)||!integer(input.maxExtraMinutes,0,180)||!CHARGING_CONNECTORS.includes(input.connector)||!CHARGING_POWER_FILTERS.includes(input.minPowerKw)||!Array.isArray(input.stationIds)||input.stationIds.length<1||input.stationIds.length>3||Reflect.ownKeys(input.stationIds).length!==input.stationIds.length+1)fail('Choose up to three current charging stations, a road and supported connector, power and time limits.');
  const ids=Array.from(input.stationIds);
  if(!ids.every(stationId)||new Set(ids).size!==ids.length)fail('Choose distinct stations from the current charging search.');
  return {...input,stationIds:ids};
}

function selectedEvidence(entry,input,clock) {
  if(!Number.isFinite(clock)||entry?.status!=='ready'||!integer(entry.expiresAt,0,Number.MAX_SAFE_INTEGER)||entry.expiresAt<=clock||!fresh(entry.fetchedAt,clock)||!Array.isArray(entry.stations)||entry.stations.length>100)return null;
  if(entry.corridorRoad&&(entry.corridorRoad.quoteToken!==input.quoteToken||entry.corridorRoad.routeId!==input.routeId))return null;
  const selected=[];
  for(const id of input.stationIds){
    const matches=entry.stations.filter(station=>station?.id===id),station=matches[0];
    if(matches.length!==1||!stationId(station?.id)||!fresh(station.fetchedAt,clock)||typeof station.address!=='string'||/^[-+\d.,()\s]+$/.test(station.address)||!chargingStationPoint({...station,name:null,city:null})||!chargingStationSource(station)||!chargingPointsMatching(station,input).length)return null;
    const point=chargingStationPoint(station);
    if(!point)return null;
    selected.push({id,point,sourceUrl:chargingStationSource(station),fetchedAt:station.fetchedAt,matchingPoints:chargingPointsMatching(station,input).map(value=>({id:value.id,connectors:value.connectors,powerKw:value.powerKw??null}))});
  }
  return {selected,fetchedAt:entry.fetchedAt,expiresAt:Math.min(entry.expiresAt,Date.parse(entry.fetchedAt)+DIRECTORY_TTL,...selected.map(row=>Date.parse(row.fetchedAt)+DIRECTORY_TTL))};
}

/** Explicit source-selected roads only; reuse the existing ordered, paced routing comparison. */
export function createChargingDetourService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),getChargingEntry=/** @type {((input:any)=>any)|null} */(null)}={}) {
  const kernel=createStayDetourService({now,getRouteEntry});
  async function chargingDetours(raw,{route=/** @type {((input:any,options?:any)=>Promise<any>)|null} */(null),signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}) {
    const input=validateChargingDetourInput(raw);
    if(typeof getChargingEntry!=='function')fail('Recheck the charging directory before comparing roads.');
    const evidence=selectedEvidence(structuredClone(getChargingEntry(input)),input,now());
    if(!evidence)fail('Choose current source-backed charging addresses matching the selected filters.');
    const signature=JSON.stringify({selected:evidence.selected,fetchedAt:evidence.fetchedAt});
    const current=()=>{
      const latest=selectedEvidence(getChargingEntry(input),input,now());
      return latest&&latest.expiresAt>=evidence.expiresAt&&now()<evidence.expiresAt&&JSON.stringify({selected:latest.selected,fetchedAt:latest.fetchedAt})===signature;
    };
    const candidates=evidence.selected.map(station=>({id:internalId(station.id),point:station.point}));
    const ids=new Map(candidates.map((candidate,index)=>[candidate.id,evidence.selected[index].id]));
    const comparison=await kernel.stayDetours({quoteToken:input.quoteToken,routeId:input.routeId,candidates,insertionAfterStop:input.insertionAfterStop,maxExtraMinutes:input.maxExtraMinutes},{...options,signal,check,route:typeof route!=='function'?null:async (request,options)=>{
      if(!current())return {status:'unavailable'};
      const checkpoint=()=>{checkRequest(options);if(!current())fail('The charging evidence expired during the detour search.');};
      const response=await route(request,{...options,signal:options.signal,check:checkpoint});
      return current()?response:{status:'unavailable'};
    }});
    if(!signal?.aborted)checkRequest({...options,signal,check});
    const sourceCurrent=current(),results=comparison.results.map(row=>{
      const id=ids.get(row.candidateId);
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return unknown(id,'cancelled');}
      if(!sourceCurrent)return unknown(id,'expired');
      if(row.status!=='ready')return unknown(id,row.reason);
      const {candidateId,drivingBeforeStaySeconds,drivingAfterStaySeconds,...rest}=row;
      return {...rest,stationId:id,drivingBeforeStopSeconds:drivingBeforeStaySeconds,drivingAfterStopSeconds:drivingAfterStaySeconds,...caveats};
    });
    const ready=results.filter(row=>row.status==='ready'),complete=ready.length===input.stationIds.length;
    const ranked=complete?ready.filter(row=>row.withinTimeLimit).sort((a,b)=>a.extraDrivingSeconds-b.extraDrivingSeconds||a.extraDistanceMeters-b.extraDistanceMeters||a.stationId.localeCompare(b.stationId)):[];
    return {status:complete?'ready':ready.length?'partial':'unknown',results,comparison:{scope:'selected-charging-driving-only',leastAddedDrivingStationId:ranked[0]?.stationId??null},assessedAt:comparison.assessedAt,quoteExpiresAt:new Date(Math.min(Date.parse(comparison.quoteExpiresAt),evidence.expiresAt)).toISOString(),totalTripCostCents:null,...caveats,disclosure:'Road driving estimates to selected reported charging points only. Before and after driving totals include existing road legs and exclude charging and rest. Station entrances, availability, vehicle compatibility, arrival range, charging duration, tariffs, toll changes and whole-trip costs are unverified.'};
  }
  return {chargingDetours};
}
