import {freshMemoryRoad} from './locations.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {normalizeTripSchedule,assessTripSchedule} from './trip-schedule.mjs';
import {normalizeTripMeals,addTripMeal,mealsForStops,assessTripMeals} from './trip-meals.mjs';
import {validateOvernightRoad} from './overnight-alternatives.mjs';
import {roadSnapshotForStorage} from './route-drafts.mjs';
import {declaredJourneyActivity} from './energy-plan-ui.mjs';

const clone=value=>structuredClone(value),key=value=>JSON.stringify(value);
const fail=code=>{throw new TypeError(code);};
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
/** Exact declarations and road binding, excluding transient assessed-clock proofs. */
export function stopChangeIdentity(state){
 if(!state?.snapshot)fail('changed');
 return key([state.snapshot,state.settings,state.schedule,state.meals,state.energyDraft,state.expenses]);
}
function clearLocatedEnergy(draft,id,point,kind){
 const next=clone(draft),old=next.stops?.find(row=>row.id===id);
 const energyNeeded=Boolean(old&&(old.required||old.offers?.length));
 if(old){
  const index=next.stops.indexOf(old);
  next.stops[index]={id,pause:energyNeeded?'':old.pause??'',rest:old.rest??'',cost:'',required:energyNeeded,offers:[],window:{required:old.window?.required===true,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:key(point),pointVersion:(old.pointVersion??0)+1,stopKind:kind,...(!energyNeeded&&Object.hasOwn(old,'service')?{service:old.service}:{})};
 }
 // EV sessions at unchanged points still depend on the old arrival clock/SOC.
 for(const row of next.stops??[])if(row.offers?.some(offer=>offer.evSource)){
  row.required=true;row.offers=[];
 }
 return {draft:next,energyNeeded};
}
/** A chosen address changes declarations, never carries venue prices or suitability.
 * Preparation is detached. Only its exact, still-current review can be applied.
 * @param {any} state
 * @param {any} selection
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:()=>number,isCurrent?:()=>boolean,online?:()=>boolean}} dependencies */
export async function prepareStopChange(state,{stopId,point},{route,signal,now=()=>Date.now(),isCurrent=()=>true,online=()=>true}={}){
 const before=clone(state),binding=stopChangeIdentity(before),stops=normalizeTripStops(before.snapshot.stops),start=now();
 if(!online()||!freshMemoryRoad(before.snapshot,stops,{now:start}))fail('road');
 const target=stops.find(stop=>stop.id===stopId);if(!target)fail('changed');
 if(target.reservation==='confirmed')fail('reserved');
 const replacement=normalizeTripStops([{...target,point:{label:point?.label,coordinates:point?.coordinates},phone:null,sourceUrl:null}])[0];
 if([before.snapshot.origin,before.snapshot.destination,...stops.map(stop=>stop.point)].some(value=>key(value.coordinates)===key(replacement.point.coordinates)))fail('duplicate');
 const nextStops=normalizeTripStops(stops.map(stop=>stop.id===stopId?replacement:stop));
 const schedule=normalizeTripSchedule(before.schedule,stops),meals=normalizeTripMeals(before.meals,stops);
 const energy=clearLocatedEnergy(before.energyDraft,stopId,replacement.point,replacement.kind);
 for(const timing of schedule.stops){
  const old=before.energyDraft.stops?.find(row=>row.id===timing.stopId),next=energy.draft.stops?.find(row=>row.id===timing.stopId);
  if(timing.stopId===stopId){if(energy.energyNeeded)timing.activitySeconds=null;else if(Object.hasOwn(timing,'activitySeconds'))timing.activitySeconds=0;}
  else if(old?.offers?.some(offer=>offer.evSource)&&next?.required)timing.activitySeconds=null;
 }
 for(const activity of declaredJourneyActivity(energy.draft,nextStops)){
  const timing=schedule.stops.find(row=>row.stopId===activity.stopId);
  timing.activitySeconds=activity.seconds;
 }
 let rebound=mealsForStops(meals,nextStops);const intent=meals.meals.find(row=>row.stopId===stopId)?.intent;
 if(intent)rebound=addTripMeal(rebound,nextStops,stopId,intent);
 const expiry=Math.min(Date.parse(before.snapshot.result.quoteExpiresAt),Date.parse(before.snapshot.result.fetchedAt)+900000);
 function guard(){if(signal?.aborted)fail('cancelled');if(!online()||!isCurrent()||stopChangeIdentity(state)!==binding)fail('changed');if(now()>=expiry)fail('expired');}
 guard();if(typeof route!=='function')fail('unavailable');
 const routePoint=value=>({label:value.label,coordinates:[...value.coordinates]});
 const request={origin:routePoint(before.snapshot.origin),destination:routePoint(before.snapshot.destination),waypoints:tripWaypointPoints(nextStops)};
 const result=await route(clone(request),{signal});guard();
 const snapshot=validateOvernightRoad(result,request,before.snapshot.result,nextStops,now());
 if(!snapshot||!freshMemoryRoad(snapshot,nextStops,{now:now()}))fail('unavailable');
 const after={snapshot,settings:before.settings,schedule,meals:rebound,energyDraft:energy.draft,expenses:before.expenses};
 const previous=before.snapshot.result.routes.find(row=>row.id===before.snapshot.selectedRouteId),chosen=snapshot.result.routes.find(row=>row.id===snapshot.selectedRouteId);
 const timetable=assessTripSchedule(chosen,nextStops,schedule,{departureDate:before.settings.departureDate});
 const mealFit=assessTripMeals(chosen,nextStops,schedule,rebound,{departureDate:before.settings.departureDate});
 const arrivalNeedsReview=energy.draft.destinationWindow?.required===true||(energy.draft.stops??[]).some(row=>row.window?.required===true);
 return freeze({before,after,binding,stopId,expiry:Math.min(expiry,Date.parse(snapshot.result.quoteExpiresAt),Date.parse(snapshot.result.fetchedAt)+900000),effects:{drivingSeconds:chosen.durationSeconds-previous.durationSeconds,distanceMeters:chosen.distanceMeters-previous.distanceMeters,destinationInstant:arrivalNeedsReview?null:timetable.destinationInstant,timingStatus:arrivalNeedsReview?'partial':timetable.status,arrivalNeedsReview,mealIssues:mealFit.rows.filter(row=>row.status!=='fits').map(row=>({stopId:row.stopId,status:row.status})),prices:'needs-recheck',energyNeedsReview:energy.energyNeeded||(before.energyDraft.stops??[]).some(row=>row.offers?.some(offer=>offer.evSource))}});
}
export function stopChangeReady(prepared,current,{now=Date.now(),online=true}={}){
 try{return online&&prepared.expiry>now&&prepared.binding===stopChangeIdentity(current)&&freshMemoryRoad(prepared.before.snapshot,prepared.before.snapshot.stops,{now})&&freshMemoryRoad(prepared.after.snapshot,prepared.after.snapshot.stops,{now});}catch{return false;}
}
/** Undo is memory-only and restores places/declarations as history, never authority. */
export function createStopUndo(before,applied){return freeze({before:clone(before),binding:stopChangeIdentity(applied)});}
export function restoreStopUndo(record,current){
 if(!record||record.binding!==stopChangeIdentity(current))fail('changed');
 const restored=clone(record.before);restored.snapshot={...roadSnapshotForStorage(restored.snapshot),historical:true};
 for(const row of restored.energyDraft.stops??[])if(row.offers?.some(offer=>offer.fuelSource||offer.evSource)){
  row.required=true;row.offers=[];
  const timing=restored.schedule.stops.find(value=>value.stopId===row.id);if(timing)timing.activitySeconds=null;
 }
 return restored;
}
