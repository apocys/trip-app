import {finalizeEasyEvBranch} from './easy-ev-drafts.mjs';

const clone=structuredClone,key=JSON.stringify,fail=code=>{throw new TypeError(code);};
// Provider identities, named locations, clocks and metrics are stable. Random
// local stop IDs and opaque refreshed tickets must not force another iteration.
function signature(plan,proposal){
 const road=plan.snapshot.result.routes.find(row=>row.id===plan.snapshot.selectedRouteId);
 const meals=plan.snapshot.meals?.meals??[];
 return key({generation:plan.evGeneration,road:{distanceMeters:road.distanceMeters,durationSeconds:road.durationSeconds,legs:road.legs,geometry:road.geometry},stops:plan.snapshot.stops.map(stop=>({point:stop.point,kind:stop.kind,checkin:stop.checkin,checkout:stop.checkout,meal:meals.find(row=>row.stopId===stop.id)?.intent??null,timing:Object.fromEntries(Object.entries(plan.schedule.stops.find(row=>row.stopId===stop.id)).filter(([name])=>name!=='stopId'))})),venues:(proposal.mealChoices??[]).map(row=>({windowId:row.windowId,providerIdentity:row.providerIdentity,point:row.point}))});
}
/** Finalize only the complete meal road. Each retry starts from the detached
 * hotel/charger seed, replacing only its owned charging row and schedule. Newly
 * generated restaurants are rediscovered at the revised clocks; original stops,
 * meals, declarations and hotel authority remain in that seed.
 * @param {any} current @param {any} pool @param {any} descriptor
 * @param {any} dependencies
 */
export async function stabilizeEasyEvBranch(current,pool,descriptor,{composeMeals,projectJoint,asBasic,evArrival,sessionEstimates,signal,now=Date.now,isCurrent=()=>true,onSourceDeadline=()=>{},onFinalized=(_result,_part)=>{}}={}){
 if(![composeMeals,projectJoint,asBasic,now,isCurrent,onSourceDeadline,onFinalized].every(value=>typeof value==='function'))fail('invalid');
 const stopIds=descriptor.stopIds??[descriptor.stopId];
 let seed=clone(current),previous=null;
 const check=()=>{if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');};
 for(let iteration=1;iteration<=3;iteration++){
  check();const part=await composeMeals(seed);check();if(part?.plans?.length!==1||part?.proposals?.length!==1)fail('invalid');onSourceDeadline(part.expiry);check();
  const candidate=projectJoint(part.plans[0]),usedActivity=stopIds.map(id=>candidate.schedule.stops.find(row=>row.stopId===id)?.activitySeconds);
  const finalized=await finalizeEasyEvBranch(candidate,pool,descriptor,{evArrival,sessionEstimates,signal,now,isCurrent,onSourceDeadline,allowNoFeasible:true});check();
  if(finalized===null)return {part:null,reason:'infeasible',iterations:iteration};
  onSourceDeadline(finalized.expiry);check();
  const activity=stopIds.map(id=>finalized.schedule.stops.find(row=>row.stopId===id)?.activitySeconds),stable=signature(finalized,part.proposals[0]);
  if(key(usedActivity)===key(activity)&&(previous===null||previous===stable)){onFinalized(finalized,part);check();return {part:{...clone(part),plans:[asBasic(finalized)],expiry:Math.min(part.expiry,finalized.expiry)},reason:null,iterations:iteration};}
  previous=stable;
  if(iteration===3)break;
  // Never carry a session from an earlier road into the published result. This
  // owned row supplies only the next iteration's declared activity; the helper
  // removes that transaction before forecasting and issues a new final ticket.
  const drafts=new Map(stopIds.map(id=>[id,finalized.energyDraft.stops.find(row=>row.id===id)])),timings=new Map(stopIds.map(id=>[id,finalized.schedule.stops.find(row=>row.stopId===id)]));
  if([...drafts.values(),...timings.values()].some(row=>!row))fail('invalid');
  seed=clone(current);seed.energyDraft.stops=seed.energyDraft.stops.map(row=>drafts.has(row.id)?clone(drafts.get(row.id)):row);seed.schedule.stops=seed.schedule.stops.map(row=>timings.has(row.stopId)?clone(timings.get(row.stopId)):row);
  seed.sourceExpiry=Math.min(seed.sourceExpiry,finalized.expiry,part.expiry);seed.expiry=seed.sourceExpiry;seed.evExpiry=seed.sourceExpiry;
  if(Object.hasOwn(seed.snapshot,'schedule'))seed.snapshot.schedule=clone(seed.schedule);
  seed=asBasic(projectJoint(seed));check();
 }
 return {part:null,reason:'nonconvergent',iterations:3};
}
