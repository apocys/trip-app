import {RequestError} from '../shared/planner.mjs';
import {FUEL_SOURCE,FUEL_TYPES} from './fuel.mjs';
import {validCoordinates} from './geography.mjs';
import {validRoad,validRoadResult,orderedGeometry} from './fuel-detours.mjs';

const R=6371008.8,FUEL_TTL=600000,PRICE_TTL=86400000;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const fresh=(value,time,ttl)=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&time>=Date.parse(value)&&time-Date.parse(value)<=ttl;
const dot=(a,b)=>a.reduce((sum,value,index)=>sum+value*b[index],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a);
const unit=a=>a.map(value=>value/norm(a));
const angle=(a,b)=>Math.atan2(norm(cross(a,b)),Math.max(-1,Math.min(1,dot(a,b))));
const vector=point=>{const x=point[0]*Math.PI/180,y=point[1]*Math.PI/180;return [Math.cos(y)*Math.cos(x),Math.cos(y)*Math.sin(x),Math.sin(y)];};
const coordinates=a=>[Math.atan2(a[1],a[0])*180/Math.PI,Math.atan2(a[2],Math.hypot(a[0],a[1]))*180/Math.PI];
function geometry(points) {
  const segments=[];let length=0;
  for(let i=1;i<points.length;i++){
    const a=vector(points[i-1]),b=vector(points[i]),arc=angle(a,b);
    if(arc>=Math.PI-1e-8)fail('Recheck an unambiguous road geometry.');
    if(arc<1e-12)continue;
    segments.push({a,b,arc,length:arc*R,start:length,normal:unit(cross(a,b))});length+=arc*R;
  }
  if(!segments.length||!Number.isFinite(length)||length<1)fail('Recheck a road with a usable geometry.');
  return {segments,length};
}
function anchors(road) {
  const samples=[];
  for(const progress of [0.25,0.5,0.75]){
    const at=road.length*progress,segment=road.segments.find(value=>at<=value.start+value.length)??road.segments.at(-1),f=(at-segment.start)/segment.length;
    const point=unit(segment.a.map((value,index)=>(value*Math.sin((1-f)*segment.arc)+segment.b[index]*Math.sin(f*segment.arc))/Math.sin(segment.arc)));
    if(samples.some(sample=>angle(vector(sample.coordinates),point)*R<10))continue;
    samples.push({progress,coordinates:coordinates(point),radiusKm:10});
  }
  return samples;
}
function nearest(point,road) {
  const p=vector(point);let best={distanceFromRouteMeters:Infinity,distanceAlongRouteMeters:0};
  const consider=(distance,along)=>{if(distance<best.distanceFromRouteMeters-1e-6||(Math.abs(distance-best.distanceFromRouteMeters)<1e-6&&along<best.distanceAlongRouteMeters))best={distanceFromRouteMeters:distance,distanceAlongRouteMeters:along};};
  for(const segment of road.segments){
    consider(angle(p,segment.a)*R,segment.start);consider(angle(p,segment.b)*R,segment.start+segment.length);
    const projected=p.map((value,index)=>value-dot(p,segment.normal)*segment.normal[index]);
    if(norm(projected)<1e-12)continue;
    const q=unit(projected),along=angle(segment.a,q);
    if(Math.abs(along+angle(q,segment.b)-segment.arc)<1e-8)consider(angle(p,q)*R,segment.start+along*R);
  }
  return best;
}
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
export function createFuelCorridorService({now=()=>Date.now(),getRouteEntry,registerCorridor}) {
  let active=0;
  async function fuelCorridor(input,{queryFuel=/** @type {((search:any,fuel:string)=>Promise<any>)|null} */(null),signal=/** @type {AbortSignal|null} */(null)}={}) {
    if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input))||Reflect.ownKeys(input).length!==3||Reflect.ownKeys(input).some(key=>!['quoteToken','routeId','fuel'].includes(String(key)))||!token(input.quoteToken)||typeof input.routeId!=='string'||input.routeId.length<3||input.routeId.length>240||!Object.hasOwn(FUEL_TYPES,input.fuel))fail('Choose a current road and a supported fuel grade.');
    const entry=getRouteEntry(input),time=now(),route=entry?.routes?.find(value=>value?.id===input.routeId);
    const current=()=>Number.isFinite(now())&&entry?.expiresAt>now()&&validRoadResult(entry.result,entry.request,now());
    if(!entry?.request||!Number.isFinite(time)||!current()||!validRoad(route,2+(entry.request.waypoints??[]).length)||Array.from(route.geometry.coordinates).some(point=>!validCoordinates(point))||!orderedGeometry(route.geometry.coordinates,entry.request))fail('Recheck a precise source-backed road before searching along it.');
    if(typeof queryFuel!=='function')fail('Connect the reported-price source before searching along the road.');
    const road=geometry(route.geometry.coordinates),samples=anchors(road);
    const base={searchMode:'corridor',scope:'sampled-road-areas',sortScope:'route-progress',coverageComplete:false,sourceUrl:FUEL_SOURCE,reportedPricesOnly:true,routeId:input.routeId,fuel:input.fuel,routeReachability:'unknown',stationAccess:'unverified',maxStations:20,stations:[],queryCount:0,sampledAreas:[],fetchedAt:null,truncated:null,disclosure:'Three sampled road areas at most. Approximate distance to the road only; coverage, legal station access, arrival stock, opening and whole-trip savings are unverified.'};
    if(active>=2)return {...base,status:'unavailable',reason:'busy'};
    active++;
    try {
      const rows=new Map(),seen=new Map(),conflicts=new Set(),areas=[],fetches=[];let failed=false,stale=false,truncated=false,unknownTruncation=false,queryCount=0;
      for(const sample of samples){
        if(signal?.aborted)return {...base,status:'cancelled',queryCount,sampledAreas:areas};
        if(!current())fail('The road preview expired during the fuel search.');
        queryCount++;let response;
        try{response=await queryFuel({coordinates:sample.coordinates.slice(),radiusKm:10},input.fuel);}catch{response=null;}
        if(signal?.aborted)return {...base,status:'cancelled',queryCount,sampledAreas:areas};
        if(!current())fail('The road preview expired during the fuel search.');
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
      if(!current())fail('The road preview expired during the fuel search.');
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
