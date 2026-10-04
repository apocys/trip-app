import {freshMemoryRoad} from './locations.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {validRoadSnapshot} from './route-drafts.mjs';
import {normalizeTripSchedule,assessTripSchedule} from './trip-schedule.mjs';
import {normalizeTripMeals,assessTripMeals} from './trip-meals.mjs';
import {declaredJourneyActivity} from './energy-plan-ui.mjs';
import {validateFreshRoad} from './overnight-alternatives.mjs';
import {stopChangeIdentity} from './trip-stop-change.mjs';
const clone=value=>structuredClone(value),fail=code=>{throw new TypeError(code);};
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
/** An explicit road recheck does not renew venue, price or energy authority.
 * @param {any} state
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:()=>number,isCurrent?:()=>boolean,online?:()=>boolean}} dependencies */
export async function prepareTripRecheck(state,{route,signal,now=()=>Date.now(),isCurrent=()=>true,online=()=>true}={}){
 const before=clone(state),binding=stopChangeIdentity(before);
 if(!validRoadSnapshot(before.snapshot)||typeof route!=='function')fail('unavailable');
 const stops=normalizeTripStops(before.snapshot.stops),schedule=normalizeTripSchedule(before.schedule,stops),meals=normalizeTripMeals(before.meals,stops),draft=clone(before.energyDraft);
 if(!draft||!Array.isArray(draft.stops))fail('inputs');
 const sourced=row=>row.offers?.some(offer=>offer.evSource||offer.fuelSource||['reported','ev-session'].includes(offer.sourceMode));
 const energyNeedsReview=draft.stops.some(row=>row.required||row.offers?.length),startNeedsReview=draft.joint===true||['initial','priorContinuous','priorDaily'].some(key=>draft[key]?.trim());
 // Vehicle defaults remain useful; starting inventory and today's driving need new declarations.
 for(const key of ['initial','priorContinuous','priorDaily'])draft[key]='';
 for(const row of draft.stops)if(sourced(row)){
  // A mixed source/manual session has no valid remaining total once a component is withdrawn.
  row.required=true;row.offers=[];
  const timing=schedule.stops.find(value=>value.stopId===row.id);if(timing)timing.activitySeconds=null;
 }
 for(const activity of declaredJourneyActivity(draft,stops))schedule.stops.find(row=>row.stopId===activity.stopId).activitySeconds=activity.seconds;
 const point=value=>({label:value.label,coordinates:[...value.coordinates]}),request={origin:point(before.snapshot.origin),destination:point(before.snapshot.destination),waypoints:tripWaypointPoints(stops)};
 function guard(){if(signal?.aborted)fail('cancelled');if(!online())fail('offline');if(!isCurrent()||stopChangeIdentity(state)!==binding)fail('changed');}
 guard();const response=await route(clone(request),{signal});guard();
 const snapshot=validateFreshRoad(response,request,stops,now());if(!snapshot||!freshMemoryRoad(snapshot,stops,{now:now()}))fail('unavailable');
 if(snapshot.result.routes.some(row=>row.id===before.snapshot.selectedRouteId))snapshot.selectedRouteId=before.snapshot.selectedRouteId;
 const chosen=snapshot.result.routes.find(row=>row.id===snapshot.selectedRouteId),previous=before.snapshot.result.routes.find(row=>row.id===before.snapshot.selectedRouteId),arrivalNeedsReview=draft.destinationWindow?.required===true||draft.stops.some(row=>row.window?.required===true);
 const timing=assessTripSchedule(chosen,stops,schedule,{departureDate:before.settings.departureDate}),mealFit=assessTripMeals(chosen,stops,schedule,meals,{departureDate:before.settings.departureDate});
 return freeze({binding,before,after:{snapshot,settings:before.settings,schedule,meals,energyDraft:draft,expenses:before.expenses},expiry:Math.min(Date.parse(response.quoteExpiresAt),Date.parse(response.fetchedAt)+900000),effects:{drivingSeconds:chosen.durationSeconds-previous.durationSeconds,distanceMeters:chosen.distanceMeters-previous.distanceMeters,destinationInstant:arrivalNeedsReview?null:timing.destinationInstant,routeChanged:JSON.stringify(chosen.geometry)!==JSON.stringify(previous.geometry),previousHistorical:!freshMemoryRoad(before.snapshot,stops,{now:now()}),prices:'needs-review',energyNeedsReview,startNeedsReview,arrivalNeedsReview,reservations:stops.filter(row=>row.reservation==='confirmed').length,mealIssues:mealFit.rows.filter(row=>row.status!=='fits').map(row=>({stopId:row.stopId,status:row.status}))}});
}
export function tripRecheckReady(prepared,current,{now=Date.now(),online=true}={}){try{return Boolean(prepared&&online&&prepared.expiry>now&&prepared.binding===stopChangeIdentity(current)&&freshMemoryRoad(prepared.after.snapshot,prepared.after.snapshot.stops,{now}));}catch{return false;}}
