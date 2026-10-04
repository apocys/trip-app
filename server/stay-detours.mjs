import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {RequestError} from '../shared/planner.mjs';
import {validateRouteRequest} from './geography.mjs';
import {orderedGeometry,validRoad,validRoadResult,pause} from './fuel-detours.mjs';

const ROAD_TTL=900000;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&Object.keys(value).every(key=>keys.includes(key));
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const points=request=>[request.origin,...(request.waypoints??[]),request.destination];
const coordinateKey=point=>point.coordinates.join(',');
const fresh=(timestamp,clock)=>typeof timestamp==='string'&&Number.isFinite(Date.parse(timestamp))&&clock-Date.parse(timestamp)>=0&&clock-Date.parse(timestamp)<ROAD_TTL;
const sourceSafe=source=>typeof source?.name==='string'&&source.name.trim().length>0&&source.name.length<=120&&!/[\u0000-\u001f\u007f]/.test(source.name);
const unknown=(candidateId,reason)=>({candidateId,status:/** @type {'unknown'} */('unknown'),reason,totalTripCostCents:null});

export function validateStayDetourInput(input) {
  if(!exact(input,['quoteToken','routeId','candidates','insertionAfterStop','maxExtraMinutes'])||typeof input.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(input.quoteToken)||!id(input.routeId)||!integer(input.insertionAfterStop,0,7)||!integer(input.maxExtraMinutes,0,180)||!Array.isArray(input.candidates)||input.candidates.length<1||input.candidates.length>3)fail('Choose up to three addresses, a current road and valid insertion and time limits.');
  const candidates=Array.from(input.candidates,candidate=>{
    if(!exact(candidate,['id','point'])||!id(candidate.id)||!exact(candidate.point,['label','coordinates'])||typeof candidate.point.label!=='string'||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(candidate.point.label)||/^[-+\d.,()\s]+$/.test(candidate.point.label))fail('Choose distinct named stay addresses with numeric map points.');
    let point;try{point=validateRouteRequest({origin:candidate.point,destination:candidate.point}).origin;}catch{fail('Choose valid named stay addresses.');}
    return {id:candidate.id,point};
  });
  if(new Set(candidates.map(candidate=>candidate.id)).size!==candidates.length||new Set(candidates.map(candidate=>coordinateKey(candidate.point))).size!==candidates.length)fail('Choose distinct candidate IDs and map points.');
  return {...input,candidates};
}

/** Compares caller-confirmed addresses against an immutable, short-lived road ticket. */
export function createStayDetourService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null)}={}) {
  async function stayDetours(raw,{route=/** @type {((input:any,options?:any)=>Promise<any>)|null} */(null),signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}) {
    const input=validateStayDetourInput(raw),clock=now();if(!signal?.aborted)checkRequest({...options,signal,check});
    if(typeof getRouteEntry!=='function'||typeof route!=='function')fail('Recheck a precise road before comparing stays.');
    const entry=structuredClone(getRouteEntry(input));
    if(!entry?.request||!integer(entry.expiresAt,0,Number.MAX_SAFE_INTEGER)||entry.expiresAt<=clock||!validRoadResult(entry.result,entry.request,clock)||!fresh(entry.result.fetchedAt,clock)||!sourceSafe(entry.result.source)||!Array.isArray(entry.routes))fail('Recheck a current source-bound road before comparing stays.');
    let original;try{original=validateRouteRequest(entry.request);}catch{fail('Recheck a valid road before comparing stays.');}
    const originalPoints=points(original),stops=original.waypoints??[];
    if(stops.length>7||input.insertionAfterStop>stops.length)fail('Choose an insertion position within a road with at most seven stops.');
    const baselines=entry.routes.filter(candidate=>candidate?.id===input.routeId);
    const baseline=baselines[0];
    if(baselines.length!==1||!validRoad(baseline,originalPoints.length)||!orderedGeometry(baseline.geometry.coordinates,original))fail('Choose a complete road from the current preview.');
    if(input.candidates.some(candidate=>originalPoints.some(point=>coordinateKey(point)===coordinateKey(candidate.point))))fail('Choose stay addresses distinct from existing road points.');
    const current=()=>entry.expiresAt>now()&&fresh(entry.result.fetchedAt,now())&&validRoadResult(entry.result,entry.request,now());
    const results=[];let lastStart=0;
    for(const candidate of input.candidates) {
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown(candidate.id,'cancelled'));continue;}
      if(lastStart)await pause(Math.max(0,1000-(Date.now()-lastStart)),signal);
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown(candidate.id,'cancelled'));continue;}
      if(!current()){results.push(unknown(candidate.id,'expired'));continue;}
      const request={...original,waypoints:[...stops.slice(0,input.insertionAfterStop),candidate.point,...stops.slice(input.insertionAfterStop)]};
      let response;lastStart=Date.now();
      const checkpoint=()=>{checkRequest({...options,signal,check});if(!current())fail('The road preview expired during the detour search.');};
      try{checkpoint();response=await route(structuredClone(request),{...options,signal,check:checkpoint});}catch(error){if(error instanceof PlanningLimitError)throw error;if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown(candidate.id,'cancelled'));continue;}if(!current()){results.push(unknown(candidate.id,'expired'));continue;}checkRequest({...options,signal,check});results.push(unknown(candidate.id,'routing-unavailable'));continue;}
      if(!signal?.aborted)checkRequest({...options,signal,check});
      if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;results.push(unknown(candidate.id,'cancelled'));continue;}
      if(!current()){results.push(unknown(candidate.id,'expired'));continue;}
      if(!validRoadResult(response,request,now())||response.source.url!==entry.result.source.url||response.providerMode!==entry.result.providerMode||!sourceSafe(response.source)||!Array.isArray(response.routes)){results.push(unknown(candidate.id,'routing-unavailable'));continue;}
      const roads=response.routes.slice(0,3).filter(road=>validRoad(road,points(request).length)&&orderedGeometry(road.geometry.coordinates,request)).sort((a,b)=>a.durationSeconds-b.durationSeconds||a.distanceMeters-b.distanceMeters||a.id.localeCompare(b.id));
      if(!roads.length){results.push(unknown(candidate.id,'routing-unavailable'));continue;}
      const chosen=roads[0],extraDrivingSeconds=chosen.durationSeconds-baseline.durationSeconds;
      const before=chosen.legs.slice(0,input.insertionAfterStop+1).reduce((sum,leg)=>sum+leg.durationSeconds,0);
      const after=chosen.legs.slice(input.insertionAfterStop+1).reduce((sum,leg)=>sum+leg.durationSeconds,0);
      results.push({candidateId:candidate.id,status:/** @type {'ready'} */('ready'),extraDistanceMeters:chosen.distanceMeters-baseline.distanceMeters,extraDrivingSeconds,distanceMeters:chosen.distanceMeters,durationSeconds:chosen.durationSeconds,drivingBeforeStaySeconds:before,drivingAfterStaySeconds:after,withinTimeLimit:extraDrivingSeconds<=input.maxExtraMinutes*60,source:{name:response.source.name,url:response.source.url},fetchedAt:response.fetchedAt,totalTripCostCents:null});
    }
    // Later explicit requests can outlive evidence used by an earlier result.
    const assessedAt=now(),audited=results.map(result=>result.status!=='ready'?result:signal?.aborted?unknown(result.candidateId,'cancelled'):!current()||!fresh(result.fetchedAt,assessedAt)?unknown(result.candidateId,'expired'):result);
    const ready=audited.filter(row=>row.status==='ready'),complete=ready.length===input.candidates.length;
    const ranked=complete?ready.filter(row=>row.withinTimeLimit).sort((a,b)=>a.extraDrivingSeconds-b.extraDrivingSeconds||a.extraDistanceMeters-b.extraDistanceMeters||a.candidateId.localeCompare(b.candidateId)):[];
    const evidenceExpiresAt=Math.min(entry.expiresAt,Date.parse(entry.result.fetchedAt)+ROAD_TTL,...ready.map(row=>Date.parse(row.fetchedAt)+ROAD_TTL));
    return {status:complete?'ready':ready.length?'partial':'unknown',results:audited,comparison:{scope:'selected-stays-driving-only',leastAddedDrivingCandidateId:ranked[0]?.candidateId??null},assessedAt:new Date(assessedAt).toISOString(),quoteExpiresAt:new Date(evidenceExpiresAt).toISOString(),totalTripCostCents:null,disclosure:'Road driving estimates to caller-confirmed addresses only. Before and after driving totals include all existing road legs, exclude stays and rest, and do not establish daily feasibility. Least added driving is scoped to complete selected evidence within the entered extra-time limit. Hotel identity, legal entrance access, prices, availability, quality, toll changes and arrival windows are unverified.'};
  }
  return {stayDetours};
}
