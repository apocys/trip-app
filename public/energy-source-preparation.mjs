import {roadSearchIdentity} from './road-search.mjs';
import {fuelCorridorRequest,FUEL_SOURCE_URL} from './fuel-search.mjs';
import {retainFuelEnergyResults,fuelEnergySourceExpiry} from './fuel-energy.mjs';
import {chargingCorridorRequest,chargingCorridorCurrent,chargingPointsMatching,chargingStationPoint,CHARGING_DIRECTORY_SOURCE,CHARGING_CONNECTORS,CHARGING_POWER_FILTERS} from './charging-search.mjs';

const petrolGrades=['E10','E85','SP95','SP98'];
const unavailableStatuses=['partial','stale-cache','no-data','unavailable','no-coverage','disabled','budget-exhausted'];
const fail=code=>{throw new TypeError(`energy-source-${code}`);};
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const dense=(value,max)=>Array.isArray(value)&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1;
const at=value=>typeof value==='string'?Date.parse(value):NaN;
const integer=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const identity=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const coordinates=value=>dense(value,2)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
const sourceClock=(value,time)=>Number.isFinite(at(value))&&at(value)<=time;
const freshClock=(value,time)=>sourceClock(value,time)&&at(value)+600000>time;

function capturedInput(value) {
 if(!record(value)||!['petrol','diesel','ev'].includes(value.kind))fail('input');
 if(value.kind==='ev'){
  const filters=value.chargingFilters;
  if(!record(filters)||Reflect.ownKeys(filters).length!==2||!Object.hasOwn(filters,'connector')||!Object.hasOwn(filters,'minPowerKw')||!CHARGING_CONNECTORS.includes(filters.connector)||!CHARGING_POWER_FILTERS.includes(filters.minPowerKw))fail('input');
 }else if(!(value.kind==='diesel'?value.fuelGrade==='Gazole':petrolGrades.includes(value.fuelGrade)))fail('input');
 try{return structuredClone(value);}catch{fail('input');}
}

/** Validate declared search filters before any source queries are started. */
export function energySourceInputSupported(input){try{capturedInput(input);return true;}catch{return false;}}

function corridorResponse(data,input,time) {
 const charging=input.kind==='ev',maximum=charging?12:20;
 if(!record(data)||data.routeId!==input.snapshot.selectedRouteId||data.searchMode!=='corridor'||data.scope!=='sampled-road-areas'||data.sortScope!=='route-progress'||data.coverageComplete!==false||data.sourceUrl!==(charging?CHARGING_DIRECTORY_SOURCE:FUEL_SOURCE_URL)||data.routeReachability!=='unknown'||data.stationAccess!=='unverified'||data.maxStations!==maximum||!dense(data.stations,maximum)||!dense(data.sampledAreas,3)||!integer(data.queryCount,3)||data.queryCount!==data.sampledAreas.length||![true,false,null].includes(data.truncated)||typeof data.disclosure!=='string'||!charging&&(data.fuel!==input.fuelGrade||data.reportedPricesOnly!==true))fail('response');
 const ids=new Set();let previousProgress=-1,previousDistance=-1;
 for(const area of data.sampledAreas){
  if(!record(area)||![.25,.5,.75].includes(area.progress)||area.progress<=previousProgress||area.radiusKm!==10||!['ready','no-data','stale-cache','unavailable','no-coverage'].includes(area.status)||![true,false,null].includes(area.truncated)||area.fetchedAt!==null&&!sourceClock(area.fetchedAt,time))fail('response');
  previousProgress=area.progress;
  for(const key of charging?['totalReportedRowsInBoundingBox','returnedReportedRows']:['totalReportedMatches'])if(area[key]!==null&&!integer(area[key],Number.MAX_SAFE_INTEGER))fail('response');
 }
 for(const station of data.stations){
  if(!record(station)||!identity(station.id)||ids.has(station.id)||!integer(station.distanceAlongRouteMeters,Number.MAX_SAFE_INTEGER)||station.distanceAlongRouteMeters<previousDistance||!integer(station.distanceFromRouteMeters,3000)||station.routeReachability!=='unknown'||station.stationAccess!=='unverified'||!sourceClock(station.fetchedAt,time))fail('response');
  ids.add(station.id);previousDistance=station.distanceAlongRouteMeters;
  if(charging){
   if(!chargingStationPoint(station)||!dense(station.points,100)||!station.points.length||chargingPointsMatching(station,{connector:'any',minPowerKw:0}).length!==station.points.length)fail('response');
  }else if(station.sourceUrl!==FUEL_SOURCE_URL||station.fuel!==input.fuelGrade||!coordinates([station.coordinates?.lon,station.coordinates?.lat])||typeof station.address!=='string'||!station.address.trim()||typeof station.city!=='string'||!station.city.trim()||!integer(station.priceMilliEurosPerLitre,9999)||station.priceMilliEurosPerLitre===0)fail('response');
 }
 if(data.fetchedAt!==null&&!sourceClock(data.fetchedAt,time))fail('response');
 return ids;
}

function preparedPool(data,input,time,roadExpiry) {
 if(!record(data)||typeof data.status!=='string'||data.reason!==undefined&&data.reason!==null&&typeof data.reason!=='string')fail('response');
 if(data.status==='cancelled')fail('cancelled');
 if(unavailableStatuses.includes(data.status)){
  // A disabled account or exhausted provider budget may have no corridor payload at all.
  if(!['disabled','budget-exhausted'].includes(data.status)||Object.hasOwn(data,'stations')||Object.hasOwn(data,'searchMode'))corridorResponse(data,input,time);
  return {status:data.status,reason:data.reason??null,expiry:null,results:data,candidateCount:0};
 }
 if(data.status!=='ready')fail('response');
 const ids=corridorResponse(data,input,time);
 if(!freshClock(data.fetchedAt,time)||!data.stations.length||data.stations.some(station=>!freshClock(station.fetchedAt,time))||data.sampledAreas.some(area=>!['ready','no-data'].includes(area.status)||!freshClock(area.fetchedAt,time)))fail('response');
 if(input.kind==='ev'){
  const pointIds=new Set();
  if(!chargingCorridorCurrent(data,{now:time})||data.stations.some(station=>!freshClock(station.fetchedAt,time)))fail('response');
  for(const station of data.stations)for(const point of station.points){if(pointIds.has(point.id))fail('response');pointIds.add(point.id);}
  const expiry=Math.min(roadExpiry,at(data.stationExpiresAt),at(data.fetchedAt)+600000,...data.stations.map(station=>at(station.fetchedAt)+600000));
  return {status:'ready',reason:null,expiry,results:data,candidateCount:data.stations.filter(station=>chargingPointsMatching(station,input.chargingFilters).length>0).length};
 }
 if(data.fuelToken===undefined&&data.fuelExpiresAt===undefined&&data.eligibleStationIds===undefined)return {status:'no-eligible-sources',reason:'no-current-price-ticket',expiry:null,results:data,candidateCount:0};
 if(!dense(data.eligibleStationIds,20)||!data.eligibleStationIds.length||new Set(data.eligibleStationIds).size!==data.eligibleStationIds.length||data.eligibleStationIds.some(id=>!identity(id)||!ids.has(id)))fail('response');
 const retained=retainFuelEnergyResults([],data,{now:time}),sources=retained[0]?.sources;
 if(retained.length!==1||!sources||sources.length!==data.eligibleStationIds.length||data.eligibleStationIds.some(id=>!sources.some(source=>source.stationId===id)))fail('response');
 const expiry=Math.min(roadExpiry,...data.stations.map(station=>at(station.fetchedAt)+600000),...sources.map(source=>fuelEnergySourceExpiry(source,{now:time})));
 return {status:'ready',reason:null,expiry,results:data,candidateCount:sources.length};
}

/** Fetch one finite reported corridor pool; selection, compatibility and quotes remain explicit later steps.
 * The injected same-origin request must use the server's private road/source registries. Public checks
 * bind its response to this captured road; opaque token syntax alone cannot authenticate an issuer.
 * @param {any} input
 * @param {{request:(path:string,body:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,isCurrent?:()=>boolean,now?:()=>number}} options
 */
export async function prepareEnergySources(input,{request,signal,isCurrent=()=>true,now=Date.now}) {
 const captured=capturedInput(input),fingerprint=JSON.stringify(captured);
 if(typeof request!=='function'||typeof now!=='function'||typeof isCurrent!=='function')fail('input');
 const current=()=>{
  if(signal?.aborted)fail('cancelled');
  if(isCurrent()!==true||JSON.stringify(input)!==fingerprint)fail('context');
  const time=now();if(!Number.isSafeInteger(time)||!roadSearchIdentity(captured.snapshot,{now:time}))fail('context');return time;
 };
 const started=current(),body=captured.kind==='ev'?chargingCorridorRequest(captured.snapshot,{now:started}):fuelCorridorRequest(captured.snapshot,captured.fuelGrade,{now:started});
 if(!body)fail('context');
 let raw;
 try{raw=await request(captured.kind==='ev'?'/api/charging-corridor':'/api/fuel-corridor',structuredClone(body),{signal});}catch(error){current();throw error;}
 const time=current(),roadExpiry=Math.min(at(captured.snapshot.result.quoteExpiresAt),at(captured.snapshot.result.fetchedAt)+900000);
 let data;try{data=structuredClone(raw);}catch{fail('response');}
 const prepared=preparedPool(data,captured,time,roadExpiry);
 const finalTime=current();
 if(prepared.expiry!==null&&prepared.expiry<=finalTime)fail('response');
 return prepared;
}
