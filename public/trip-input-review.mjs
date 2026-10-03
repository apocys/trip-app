import {liveHotelRoadContext} from './live-planner.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {normalizeTripStops} from './trip-stops.mjs';
import {normalizeTripSchedule,assessTripSchedule,resolveScheduleLocal} from './trip-schedule.mjs';
import {energyDraftForJourney,energyRequestFromDraft,journeyRequestFromDraft,arrivalWindowsFromDraft} from './energy-plan-ui.mjs';

export const TRIP_REVIEW_ENERGY_FIELDS=Object.freeze(['capacity','initial','reserve','consumption','minimum','timeValue','maxExtra','priorContinuous','priorDaily','minimumBreak','minimumOvernight']);

/** @typedef {{code:string,fields:string[]}} ReviewIssue */
/** @typedef {{status:'blocked'|'needs-input'|'reviewable',reason:string,fields:string[],issues:ReviewIssue[],timingIssues:ReviewIssue[],expiry:number|null}} TripReview */
/** Local readiness only. Unknown purchases and chronology remain for the kernel
 * to assess; this result never asserts feasibility or renews a source.
 * @param {any} input
 * @returns {TripReview}
 */
export function tripInputReview(input,{now=Date.now(),online=true}={}){
 const blocked=reason=>({status:/** @type {'blocked'} */('blocked'),reason,fields:[],issues:[{code:reason,fields:[]}],timingIssues:[],expiry:null});
 if(!online)return blocked('offline');
 if(!Number.isSafeInteger(now))return blocked('source');
 let value;
 try{value=structuredClone(input);}catch{return blocked('input');}
 const {snapshot,kind,stops,draft,context}=value??{};
 const road=liveHotelRoadContext(snapshot,{now,online});
 if(!road||!freshMemoryRoad(snapshot,stops,{now}))return blocked('source');
 /** @type {ReviewIssue[]} */ const issues=[],timingIssues=[];
 const add=(code,fields=[])=>{
  const unique=[...new Set(fields.filter(path=>typeof path==='string'))];
  if(!issues.some(row=>row.code===code&&JSON.stringify(row.fields)===JSON.stringify(unique)))issues.push({code,fields:unique});
 };
 const failure=error=>add(['source','assumptions','fuel-source','ev-source','timing'].includes(error?.message)?error.message:'input',Array.isArray(error?.fields)?error.fields:[]);
 if(draft?.joint!==true)add('joint',['joint']);
 // These projectors can fail independently: history/rest errors must not hide
 // energy quantities, costs or source confirmations. The joint break mapping
 // uses canonical schedule rest, leaving the editable raw draft untouched.
 try{energyRequestFromDraft(snapshot,kind,stops,energyDraftForJourney(stops,draft),{now,maxCashCostCents:context?.preferences?.totalBudgetCents});}catch(error){failure(error);}
 try{journeyRequestFromDraft(snapshot,kind,stops,draft,context,{now});}catch(error){failure(error);}
 let list;
 try{list=normalizeTripStops(stops);}catch{add('timing',[]);list=[];}
 const schedule=context?.schedule;
 const clock=(local,path,missingCode)=>{
  if(local===null||local===undefined||local===''){add(missingCode,[path]);return null;}
  const resolved=resolveScheduleLocal(local,schedule?.timeZone);
  if(resolved.status!=='ready')add(resolved.status==='ambiguous'?'local-time-ambiguous':'local-time-invalid',[path]);
  return resolved.status==='ready'?resolved.instant:null;
 };
 let departureInstant=null;
 if(schedule?.departureTime===null||schedule?.departureTime===undefined||schedule?.departureTime==='')add('departure-missing',['departureTime']);
 else departureInstant=clock(`${context?.departureDate}T${schedule.departureTime}`,'departureTime','departure-missing');
 let normalizedSchedule;
 try{normalizedSchedule=normalizeTripSchedule(schedule,list);}catch{add('timing',[]);}
 for(const [index,stop]of list.entries()){
  const row=schedule?.stops?.find(item=>item?.stopId===stop.id),prefix=`stop.${index}`;
  if(stop.kind==='break'){
   if(row?.breakMinutes===null||row?.breakMinutes===undefined)add('break-missing',[`${prefix}.breakMinutes`]);
   else if(!normalizedSchedule&&departureInstant!==null){
    // Reuse the exact schedule validator to identify a malformed row. Do not
    // invent a parallel duration parser or repair any declaration.
    try{normalizeTripSchedule({...schedule,stops:[row]},[stop]);}catch{add('timing',[`${prefix}.breakMinutes`]);}
   }
  }else clock(row?.nextDepartureLocal,`${prefix}.nextDepartureLocal`,'next-departure-missing');
 }
 try{
  const windows=arrivalWindowsFromDraft(stops,draft);
  for(const [index,row]of [...windows.stops,windows.destination].entries()){
   if(!row.required)continue;
   const prefix=index===windows.stops.length?'destinationWindow':`stop.${index}.window`;
   const earliest=clock(row.earliestLocal,`${prefix}.earliest`,'arrival-window-unknown'),latest=clock(row.latestLocal,`${prefix}.latest`,'arrival-window-unknown');
   if(earliest!==null&&latest!==null&&Date.parse(earliest)>Date.parse(latest))add('arrival-window-order',[`${prefix}.earliest`,`${prefix}.latest`]);
  }
 }catch(error){failure(error);}
 const route=snapshot.result.routes.find(row=>row.id===snapshot.selectedRouteId);
 const timetable=assessTripSchedule(route,stops,schedule,{departureDate:context?.departureDate});
 for(const code of timetable.issues){
  const rows=timetable.rows.filter(row=>row.issues.includes(code));
  const fields=rows.flatMap(row=>{const index=list.findIndex(stop=>stop.id===row.stopId);return index<0?[]:[`stop.${index}.${code==='activity-missing'?'activitySeconds':code==='break-missing'?'breakMinutes':'nextDepartureLocal'}`];});
  timingIssues.push({code,fields});
 }
 const fields=[...new Set(issues.flatMap(row=>row.fields))];
 const reason=issues.some(row=>row.code!=='joint')?'assumptions':issues.length?'joint':'ready';
 return {status:issues.length?'needs-input':'reviewable',reason,fields,issues,timingIssues,expiry:road.expiry};
}

function patchRecord(value,allowed){
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new TypeError('Invalid trip input patch.');
 for(const key of Reflect.ownKeys(value)){
  const descriptor=Object.getOwnPropertyDescriptor(value,key);
  if(typeof key!=='string'||!allowed.includes(key)||!descriptor||!Object.hasOwn(descriptor,'value'))throw new TypeError('Invalid trip input patch fields.');
 }
}
/** Save valid editable globals without touching detailed stop/source assumptions.
 * Existing missing stop clocks can remain for the detailed timing controls.
 * @param {any} input
 * @param {any} patch
 */
export function prepareTripInputReview(input,patch,options={}){
 patchRecord(patch,['energy','departureTime']);
 if(!Object.hasOwn(patch,'energy')||!Object.hasOwn(patch,'departureTime'))throw new TypeError('Invalid trip input patch fields.');
 patchRecord(patch.energy,TRIP_REVIEW_ENERGY_FIELDS);
 if(Object.values(patch.energy).some(value=>typeof value!=='string')||patch.departureTime!==null&&typeof patch.departureTime!=='string')throw new TypeError('Invalid trip input patch values.');
 let candidate;
 try{candidate=structuredClone(input);candidate.draft={...candidate.draft,...patch.energy,joint:true};candidate.context.schedule={...candidate.context.schedule,departureTime:patch.departureTime};}catch{throw new TypeError('Invalid trip inputs.');}
 const review=tripInputReview(candidate,options);
 const invalid=review.fields.filter(path=>path==='departureTime'||TRIP_REVIEW_ENERGY_FIELDS.includes(path));
 // A structurally invalid context can short-circuit the history projector.
 // Never treat those unvalidated globals as checked. Null stop clocks/rest
 // remain valid schema and still allow the detailed-control handoff above.
 const unchecked=review.issues.some(row=>row.code==='input'||row.code==='timing'&&!row.fields.length);
 if(review.status==='blocked'||invalid.length||unchecked)throw Object.assign(new TypeError(review.status==='blocked'?review.reason:'assumptions'),{fields:invalid,review});
 return {draft:structuredClone(candidate.draft),schedule:structuredClone(candidate.context.schedule),review};
}
