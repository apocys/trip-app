import {isIgnRouteSource} from '../public/ign-route-source.mjs';
import {TICKET_LIMITS,checkTicketCapacity,publishTickets} from './ticket-capacity.mjs';
import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {randomBytes} from 'node:crypto';
import {RequestError} from '../shared/planner.mjs';
import {assessFuelDetour,rankFuelDetours} from '../shared/fuel-detour.mjs';
import {FUEL_SOURCE} from './fuel.mjs';
import {validateRouteRequest,validCoordinates,ROUTE_SOURCE,TOMTOM_ROUTE_SOURCE} from './geography.mjs';

const ROAD_TTL=900000,FUEL_TTL=600000,PRICE_TTL=86400000;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const text=value=>typeof value==='string'&&value.trim().length>=3&&value.length<=240&&!/[\u0000-\u001f\u007f]/.test(value);
const fresh=(timestamp,clock,ttl)=>typeof timestamp==='string'&&Number.isFinite(Date.parse(timestamp))&&clock-Date.parse(timestamp)>=0&&clock-Date.parse(timestamp)<=ttl;
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const decimal=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max&&Math.abs(value*1000-Math.round(value*1000))<1e-8;
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const samePoint=(a,b)=>a?.label===b?.label&&validCoordinates(a?.coordinates)&&validCoordinates(b?.coordinates)&&a.coordinates.every((value,index)=>value===b.coordinates[index]);
const points=request=>[request.origin,...(request.waypoints??[]),request.destination];
const sameCoordinates=(a,b)=>a.every((value,index)=>value===b[index]);
const roadSource=result=>result?.status==='ready'&&result.dataMode==='provider-reference'&&['reference','configured'].includes(result.providerMode)&&([ROUTE_SOURCE.url,TOMTOM_ROUTE_SOURCE.url,'https://project-osrm.org/'].includes(result.source?.url)||result.providerMode==='configured'&&result.routingProvider==='ign'&&isIgnRouteSource(result.source));
export const pause=(milliseconds,signal)=>new Promise(resolve=>{
  if(milliseconds<=0||signal?.aborted){resolve(undefined);return;}
  const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',done);resolve(undefined);};
  const timer=setTimeout(done,milliseconds);signal?.addEventListener('abort',done,{once:true});
});
export function orderedGeometry(coordinates,request) {
  const requested=points(request);
  const distance=(point,a,b=a)=>{
    const scale=111195,cos=Math.cos(point[1]*Math.PI/180);
    const x1=(a[0]-point[0])*cos*scale,y1=(a[1]-point[1])*scale,x2=(b[0]-point[0])*cos*scale,y2=(b[1]-point[1])*scale;
    const dx=x2-x1,dy=y2-y1,denominator=dx*dx+dy*dy;
    const fraction=denominator?Math.max(0,Math.min(1,-(x1*dx+y1*dy)/denominator)):0;
    return {metres:Math.hypot(x1+fraction*dx,y1+fraction*dy),fraction};
  };
  if(distance(requested[0].coordinates,coordinates[0]).metres>1001||distance(requested.at(-1).coordinates,coordinates.at(-1)).metres>1001)return false;
  let progress=0;
  for(const point of requested.slice(1,-1)){
    let best=null;
    for(let index=Math.floor(progress);index<coordinates.length-1;index++){
      const match=distance(point.coordinates,coordinates[index],coordinates[index+1]),position=index+match.fraction;
      if(position+1e-9>=progress&&(!best||match.metres<best.metres))best={metres:match.metres,position};
    }
    if(!best||best.metres>1001)return false;
    progress=best.position;
  }
  return true;
}
export function validRoad(route,count) {
  if(!route||!text(route.id)||!integer(route.distanceMeters,1,50000000)||!integer(route.durationSeconds,1,10000000)||route.geometry?.type!=='LineString'||!Array.isArray(route.geometry.coordinates)||route.geometry.coordinates.length<2||route.geometry.coordinates.length>20000||!route.geometry.coordinates.every(validCoordinates))return false;
  if(!Array.isArray(route.legs)||route.legs.length!==count-1||!route.legs.every(leg=>integer(leg.distanceMeters,0,50000000)&&integer(leg.durationSeconds,0,10000000)))return false;
  return Math.abs(route.legs.reduce((sum,leg)=>sum+leg.distanceMeters,0)-route.distanceMeters)<=count&&Math.abs(route.legs.reduce((sum,leg)=>sum+leg.durationSeconds,0)-route.durationSeconds)<=count;
}
export function validRoadResult(result,request,clock) {
  return roadSource(result)&&fresh(result.fetchedAt,clock,ROAD_TTL)&&samePoint(result.origin,request.origin)&&samePoint(result.destination,request.destination)&&Array.isArray(result.waypoints)&&result.waypoints.length===(request.waypoints??[]).length&&result.waypoints.every((point,index)=>samePoint(point,request.waypoints[index]));
}
export function validateFuelDetourInput(input) {
  const keys=['quoteToken','routeId','fuelToken','stationIds','insertionAfterStop','kind','litres','baselinePriceMilliEurosPerLitre','consumptionPer100','valueOfTimeCentsPerHour','maxExtraMinutes','serviceMinutes'];
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||Object.keys(input).some(key=>!keys.includes(key)))fail('Send the supported fuel comparison fields.');
  if(!token(input.quoteToken)||!token(input.fuelToken)||!text(input.routeId)||!Array.isArray(input.stationIds)||input.stationIds.length<1||input.stationIds.length>3||new Set(input.stationIds).size!==input.stationIds.length||!input.stationIds.every(id=>text(id)&&id.length<=100))fail('Choose up to three stations from a current precise search.');
  if(!['petrol','diesel'].includes(input.kind)||!integer(input.insertionAfterStop,0,7)||!decimal(input.litres,0.1,150)||!integer(input.baselinePriceMilliEurosPerLitre,1,9999)||!decimal(input.consumptionPer100,0.001,50)||!integer(input.valueOfTimeCentsPerHour,0,100000)||!integer(input.maxExtraMinutes,0,180)||!integer(input.serviceMinutes,0,60))fail('Choose valid fuel amounts, consumption and time preferences.');
  return input;
}
function validStation(station,fuel,clock) {
  return station&&text(station.id)&&station.id.length<=100&&text(station.address)&&text(station.city)&&!/^[-+\d.,()\s]+$/.test(station.address)&&station.fuel===fuel&&station.sourceUrl===FUEL_SOURCE&&station.freshness==='reported-within-24h'&&fresh(station.observedAt,clock,PRICE_TTL)&&fresh(station.fetchedAt,clock,FUEL_TTL)&&station.stockStatus!=='reported-shortage'&&integer(station.priceMilliEurosPerLitre,1,9999)&&validCoordinates([station.coordinates?.lon,station.coordinates?.lat]);
}
/** Private short-lived tickets bind station prices and coordinates to the bounded source search. */
export function createFuelDetourService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null)}={}) {
  const searches=new Map();
  function resolveFuelPrice(input) {
    const keys=['fuelToken','stationId','fuel','point','kind','compatible'];
    const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&fields.includes(key));
    if(!exact(input,keys)||!token(input.fuelToken)||!text(input.stationId)||input.stationId.length>100||!['E10','SP95','SP98','E85','Gazole'].includes(input.fuel)||!['petrol','diesel'].includes(input.kind)||input.compatible!==true||!exact(input.point,['label','coordinates'])||!text(input.point.label)||!Array.isArray(input.point.coordinates)||Reflect.ownKeys(input.point.coordinates).length!==3||!validCoordinates(input.point.coordinates))fail('Use an exact selected fuel price with explicitly confirmed compatibility.');
    if(/^[-+\d.,()\s]+$/.test(input.point.label))fail('Use a precise named fuel stop.');
    try{validateRouteRequest({origin:input.point,destination:input.point});}catch{fail('Use a precise named fuel stop.');}
    const clock=now(),search=searches.get(input.fuelToken),unknown=reason=>({status:'unknown',reason});
    if(!search||!Number.isFinite(clock))return unknown('fuel-evidence-unavailable');
    if(search.fuel!==input.fuel||(input.kind==='diesel')!==(input.fuel==='Gazole'))return unknown('fuel-grade-unmatched');
    const station=search.stations.find(station=>station.id===input.stationId);
    if(!station)return unknown('fuel-station-unmatched');
    if(!sameCoordinates(input.point.coordinates,[station.coordinates.lon,station.coordinates.lat]))return unknown('fuel-point-unmatched');
    const expiresAt=Math.min(search.expiresAt,search.routeExpiresAt??Infinity,Date.parse(search.fetchedAt)+FUEL_TTL,Date.parse(station.fetchedAt)+FUEL_TTL,Date.parse(station.observedAt)+PRICE_TTL);
    if(!Number.isFinite(expiresAt)||clock>=expiresAt||!fresh(search.fetchedAt,clock,FUEL_TTL)||!validStation(station,input.fuel,clock))return unknown('fuel-evidence-expired');
    return {status:'ready',stationId:station.id,fuel:station.fuel,priceMilliEurosPerLitre:station.priceMilliEurosPerLitre,observedAt:station.observedAt,fetchedAt:station.fetchedAt,quoteExpiresAt:new Date(expiresAt).toISOString(),source:{name:'French reported fuel prices',url:FUEL_SOURCE}};
  }
  function registerFuel(result,search) {
    const clock=now();
    if(result?.status!=='ready'||result.searchMode!=='coordinates'||result.reportedPricesOnly!==true||result.sourceUrl!==FUEL_SOURCE||!search||typeof search!=='object'||!validCoordinates(search.coordinates)||!validCoordinates(result.coordinates)||!sameCoordinates(result.coordinates,search.coordinates)||!fresh(result.fetchedAt,clock,FUEL_TTL)||!['E10','SP95','SP98','E85','Gazole'].includes(result.fuel)||!Array.isArray(result.stations)||result.stations.length>20)return result;
    const rows=result.stations.filter(station=>validStation(station,result.fuel,clock));
    const ids=new Set(rows.map(station=>station.id));
    if(!rows.length||ids.size!==rows.length)return result;
    const fuelToken=randomBytes(24).toString('base64url'),expiresAt=clock+FUEL_TTL;
    publishTickets(searches,[[fuelToken,{stations:structuredClone(rows),fuel:result.fuel,expiresAt,fetchedAt:result.fetchedAt}]],TICKET_LIMITS.fuel,clock);
    return {...result,fuelToken,fuelExpiresAt:new Date(expiresAt).toISOString(),eligibleStationIds:[...ids]};
  }
  // Internal only: source-backed corridor geometry is derived and checked by the corridor service.
  // The public coordinate registrar above deliberately keeps its exact coordinate contract.
  function registerCorridor(result,binding) {
    const clock=now();
    if(result?.status!=='ready'||result.searchMode!=='corridor'||result.scope!=='sampled-road-areas'||result.sortScope!=='route-progress'||result.coverageComplete!==false||result.reportedPricesOnly!==true||result.sourceUrl!==FUEL_SOURCE||!['E10','SP95','SP98','E85','Gazole'].includes(result.fuel)||!token(binding?.quoteToken)||binding?.routeId!==result.routeId||!Number.isFinite(binding.expiresAt)||binding.expiresAt<=clock||!fresh(result.fetchedAt,clock,FUEL_TTL)||!Array.isArray(result.stations)||result.stations.length>20)return result;
    const rows=result.stations.filter(station=>validStation(station,result.fuel,clock)&&Number.isSafeInteger(station.distanceFromRouteMeters)&&station.distanceFromRouteMeters>=0&&station.distanceFromRouteMeters<=3000&&Number.isSafeInteger(station.distanceAlongRouteMeters)&&station.distanceAlongRouteMeters>=0);
    const ids=new Set(rows.map(station=>station.id));if(!rows.length||ids.size!==rows.length)return result;
    const fuelToken=randomBytes(24).toString('base64url'),expiresAt=Math.min(clock+FUEL_TTL,binding.expiresAt,Date.parse(result.fetchedAt)+FUEL_TTL);
    publishTickets(searches,[[fuelToken,{stations:structuredClone(rows),fuel:result.fuel,expiresAt,fetchedAt:result.fetchedAt,quoteToken:binding.quoteToken,routeId:binding.routeId,routeExpiresAt:binding.expiresAt}]],TICKET_LIMITS.fuel,clock);
    return {...result,fuelToken,fuelExpiresAt:new Date(expiresAt).toISOString(),eligibleStationIds:[...ids]};
  }
  async function fuelDetours(raw,{route=/** @type {((input:any,options?:any)=>Promise<any>)|null} */(null),signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}) {
    const input=validateFuelDetourInput(raw),clock=now();
    if(typeof getRouteEntry!=='function')fail('Recheck a precise road before comparing fuel detours.');
    const entry=structuredClone(getRouteEntry(input)),search=structuredClone(searches.get(input.fuelToken));
    if(!entry?.request||entry.expiresAt<=clock||!validRoadResult(entry.result,entry.request,clock))fail('Recheck a precise road before comparing fuel detours.');
    if(!search||search.expiresAt<=clock||!fresh(search.fetchedAt,clock,FUEL_TTL))fail('Recheck reported fuel prices before comparing detours.');
    if(search.quoteToken&&(search.quoteToken!==input.quoteToken||search.routeId!==input.routeId))fail('Recheck corridor fuel prices for this exact road.');
    if((input.kind==='diesel')!==(search.fuel==='Gazole'))fail('The fuel grade must match the chosen vehicle kind.');
    const original=validateRouteRequest(entry.request),originalPoints=points(original),stops=original.waypoints??[];
    if(stops.length>7||input.insertionAfterStop>stops.length)fail('Choose an insertion position within a road with at most seven existing stops.');
    const baseline=entry.routes.find(candidate=>candidate.id===input.routeId);
    if(!validRoad(baseline,originalPoints.length)||!orderedGeometry(baseline.geometry.coordinates,original))fail('Choose a complete road from the current preview.');
    const selected=input.stationIds.map(id=>search.stations.find(station=>station.id===id));
    if(selected.some(station=>!validStation(station,search.fuel,clock)||originalPoints.some(point=>sameCoordinates(point.coordinates,[station.coordinates.lon,station.coordinates.lat]))))fail('Choose distinct stations with current reported prices and precise addresses.');
    if(new Set(selected.map(station=>`${station.coordinates.lon},${station.coordinates.lat}`)).size!==selected.length)fail('Choose stations at distinct reported map points.');
    if(typeof route!=='function')fail('Routing must be connected to compare fuel detours.');
    const results=[];let lastStart=0;
    for(const station of selected) {
      const unknown=reason=>({stationId:station.id,status:'unknown',reason,totalTripCostCents:null});
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown('cancelled'));continue;}
      // The existing routing lane requires one second between request starts, including cache hits.
      // This spaces only the explicitly selected comparisons; failures are never retried.
      if(lastStart)await pause(Math.max(0,1000-(Date.now()-lastStart)),signal);
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown('cancelled'));continue;}
      if(entry.expiresAt<=now()||search.expiresAt<=now()||!fresh(entry.result.fetchedAt,now(),ROAD_TTL)||!validStation(station,search.fuel,now())){results.push(unknown('expired'));continue;}
      const stationPoint={label:`${station.address.trim()}, ${station.city.trim()}`,coordinates:[station.coordinates.lon,station.coordinates.lat]};
      const request={...original,waypoints:[...stops.slice(0,input.insertionAfterStop),stationPoint,...stops.slice(input.insertionAfterStop)]};
      let response;
      lastStart=Date.now();
      const checkpoint=()=>{checkRequest({...options,signal,check});if(entry.expiresAt<=now()||search.expiresAt<=now()||!fresh(entry.result.fetchedAt,now(),ROAD_TTL)||!validStation(station,search.fuel,now()))fail('The road or fuel evidence expired during the detour search.');};
      try { checkpoint();response=await route(request,{...options,signal,check:checkpoint}); } catch (error) {if(error instanceof PlanningLimitError)throw error;if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown('cancelled'));continue;}if(entry.expiresAt<=now()||search.expiresAt<=now()||!fresh(entry.result.fetchedAt,now(),ROAD_TTL)||!validStation(station,search.fuel,now())){results.push(unknown('expired'));continue;}checkRequest({...options,signal,check});results.push(unknown('routing-unavailable'));continue;}
      if(!signal?.aborted)checkRequest({...options,signal,check});
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown('cancelled'));continue;}
      if(entry.expiresAt<=now()||search.expiresAt<=now()||!fresh(entry.result.fetchedAt,now(),ROAD_TTL)||!validStation(station,search.fuel,now())){results.push(unknown('expired'));continue;}
      if(!validRoadResult(response,request,now())||response.source.url!==entry.result.source.url){results.push(unknown('routing-unavailable'));continue;}
      const candidates=(response.routes??[]).slice(0,3).filter(candidate=>validRoad(candidate,points(request).length)&&orderedGeometry(candidate.geometry.coordinates,request)).sort((a,b)=>a.durationSeconds-b.durationSeconds||a.distanceMeters-b.distanceMeters||a.id.localeCompare(b.id));
      if(!candidates.length){results.push(unknown('routing-unavailable'));continue;}
      const candidate=candidates[0];
      const assessment=assessFuelDetour(baseline,candidate,{...input,stationId:station.id,stationPriceMilliEurosPerLitre:station.priceMilliEurosPerLitre});
      results.push({...assessment,stationId:station.id,stationLabel:stationPoint.label,fuel:search.fuel,observedAt:station.observedAt,sourceUrl:station.sourceUrl,routeSource:response.source,fetchedAt:response.fetchedAt,routeRequest:request,route:candidate,stationAccess:'unverified',reachability:'unverified',totalTripCostCents:null});
    }
    // A later station request can outlive an earlier row's price or route ticket.
    // Rank only evidence that is still current at the time the complete response is issued.
    const responseTime=now(),audited=results.map(result=>{
      if(result.status!=='ready')return result;
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return {stationId:result.stationId,status:'unknown',reason:'cancelled',totalTripCostCents:null};}
      const station=search.stations.find(value=>value.id===result.stationId);
      if(entry.expiresAt<=responseTime||search.expiresAt<=responseTime||!validRoadResult(entry.result,entry.request,responseTime)||!fresh(search.fetchedAt,responseTime,FUEL_TTL)||!validStation(station,search.fuel,responseTime)||!('fetchedAt' in result)||!fresh(result.fetchedAt,responseTime,ROAD_TTL))return {stationId:result.stationId,status:'unknown',reason:'expired',totalTripCostCents:null};
      return result;
    });
    return {status:signal?.aborted?'cancelled':'ready',results:audited,comparison:rankFuelDetours(audited),fetchedAt:new Date(responseTime).toISOString(),scope:'selected-stations-fuel-and-time-only',stationAccess:'unverified',reachability:'unverified',totalTripCostCents:null,disclosure:'Reported prices and routed detours to the reported station vicinity only. Legal entrances and last-mile station access are unverified. Unknown toll changes, tank range, fuel compatibility beyond vehicle kind, opening, stock and whole-trip costs are not verified.'};
  }
  return {checkCapacity(){checkTicketCapacity(searches,TICKET_LIMITS.fuel,now());},registerFuel,registerCorridor,fuelDetours,resolveFuelPrice};
}
