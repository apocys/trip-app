import {prepareChargingJourneys} from './charging-journeys.mjs';
import {captureItineraryPlan,itineraryComparisonRequest} from './itinerary-comparison-ui.mjs';
import {journeyRequestFromDraft} from './energy-plan-ui.mjs';
import {normalizeTripMeals} from './trip-meals.mjs';
import {evEnergySourceKey} from './ev-energy.mjs';
const fail=reason=>{throw new TypeError(reason);};
const clone=value=>structuredClone(value);
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;

/** A new independently routed backup; the failed purchase never reaches Apply. */
/** @param {any} current @param {any} batch @param {{route?:any,request?:any,signal?:AbortSignal,now?:()=>number,isCurrent?:()=>boolean}} dependencies */
export async function prepareEvBackupPlan(current,{failedStopId,selection,failedAttemptMinutes,failedRestMinutes,hotelOptions=[]},{route,request,signal,now=Date.now,isCurrent=()=>true}={}){
 const identity=JSON.stringify(current),guard=()=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||identity!==JSON.stringify(current))fail('changed');};guard();
 const base=clone(captureItineraryPlan(current,current.staySelections??{},hotelOptions,{id:'backup-original',now:now()})),index=base.snapshot.stops.findIndex(stop=>stop.id===failedStopId);
 if(index<0||base.snapshot.stops[index].kind!=='break'||base.journey.energy.stops[index].energyOffers.length!==1||!base.journey.energy.evSessions?.some(row=>row.stopId===failedStopId))fail('need-primary');
 const meals=normalizeTripMeals(current.snapshot.meals??current.journey.context.meals??{version:1,meals:[]},base.snapshot.stops);if(current.journey.context.meals&&JSON.stringify(canonical(meals))!==JSON.stringify(canonical(current.journey.context.meals)))fail('changed');if(meals.meals.length)base.journey.context.meals=clone(meals);
 if(base.journey.energy.stops.slice(0,index).some(stop=>stop.energyOffers.length>1||stop.energyOffers.length===1&&stop.energyRequired!==true))fail('choose-earlier-session');
 const original=await request('/api/journey-trip',clone(base.journey),{signal});guard();
 const selected=(original.plans??[]).filter(plan=>plan.constraintsComplete===true&&plan.actions.some(action=>action.stopId===failedStopId));if(original.status!=='ready'||!selected.length)fail('original-no-feasible');
 const actual=selected[0],priorPath=base.snapshot.stops.slice(0,index).map(stop=>{const action=actual.actions.find(row=>row.stopId===stop.id);return {stopId:stop.id,offerId:action?.offerId??null,startInstant:action?.startInstant??null};});
 const [changed]=await prepareChargingJourneys(current,{selections:[selection],stationInsertions:[{key:evEnergySourceKey(selection.source),beforeStopId:base.snapshot.stops[index+1]?.id??null}],hotelOptions,existingPlans:[]},{route,signal,now,isCurrent:()=>{guard();return true;}});guard();
 const expanded=clone(changed);if(meals.meals.length)expanded.journey.context.meals=clone(meals);
 const backup=expanded.snapshot.stops[index+1];
 const backupRequest={baseJourney:clone(base.journey),journey:clone(expanded.journey),failedStopId,backupStopId:backup.id,priorPath,failedAttemptMinutes,failedRestMinutes};
 const response=await request('/api/ev/backup-preview',backupRequest,{signal});guard();
 if(response.status!=='ready'||response.failedPurchaseIncluded!==false||response.stationAvailability!=='unverified'||response.stationAccess!=='unverified'||Date.parse(response.quoteExpiresAt)<=now())fail(response.reason??'backup-unknown');
 const next=clone(expanded),row=next.energyDraft.stops[index];row.required=false;row.offers=[];row.pause='0';row.service=String(failedAttemptMinutes);
 next.schedule.stops[index].breakMinutes=failedRestMinutes;next.schedule.stops[index].activitySeconds=failedAttemptMinutes*60;
 // Earlier choices are fixed to the privately qualified path, not re-ranked.
 for(let position=0;position<index;position++){const selectedPath=priorPath[position],draft=next.energyDraft.stops[position];draft.offers=draft.offers.filter(offer=>offer.id===selectedPath.offerId);draft.required=selectedPath.offerId!==null;}
 next.journey=journeyRequestFromDraft(next.snapshot,'ev',next.snapshot.stops,next.energyDraft,{...next.settings,schedule:next.schedule,stops:next.snapshot.stops});next.journey.energy.routeIds=[next.snapshot.selectedRouteId];if(expanded.journey.context.meals)next.journey.context.meals=clone(expanded.journey.context.meals);
 if(JSON.stringify(canonical(next.journey))!==JSON.stringify(canonical(response.journey)))fail('changed');
 next.sourceExpiry=Math.min(next.expiry,Date.parse(response.quoteExpiresAt));next.evExpiry=next.sourceExpiry;
 const plan=captureItineraryPlan(next,next.staySelections??{},hotelOptions,{id:'backup-'+globalThis.crypto.randomUUID(),now:now()});
 const comparison=await request('/api/ev/backup-comparison',{backup:clone(backupRequest),comparison:itineraryComparisonRequest([plan],{now:now()})},{signal});guard();
 const usable=comparison.plans?.filter(row=>row.candidateId===plan.id&&row.constraintsComplete===true&&row.budgetStatus!=='exceeded');if(!usable?.length)fail('backup-whole-trip-no-feasible');
 return {plan,comparison,qualification:response,planId:usable[0].planId};
}
