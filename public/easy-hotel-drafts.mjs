import {prepareOvernightJourneys} from './overnight-journeys.mjs';
import {overnightJourneyContext} from './overnight-journeys-ui.mjs';
import {prepareStaySources} from './stay-source-preparation.mjs';
import {prepareMealSources,admitMealSourceBranches,getMealPreparationContext,MAX_MEAL_SOURCE_WINDOWS,EASY_MEAL_CORRIDOR_LIMIT,EASY_EV_MEAL_CORRIDOR_LIMIT} from './meal-source-preparation.mjs';
import {prepareEasyTripDrafts} from './easy-trip-drafts.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {itineraryCompatibilityKey} from './itinerary-comparison-ui.mjs';
import {emptyTripMeals,reviewStayDiningDeclarations} from './trip-meals.mjs';
import {parseEnergyDecimal} from './energy-plan-ui.mjs';
import {assessTripSchedule,resolveScheduleLocal} from './trip-schedule.mjs';

const clone=structuredClone,key=value=>JSON.stringify(value),same=(a,b)=>key(a)===key(b),fail=code=>{throw new TypeError(code);};
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(field=>typeof field==='string'&&fields.includes(field));
const dense=(value,max)=>Array.isArray(value)&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
// Retained collector rows deliberately lack a supplier coverage frame. This
// composer promises a limited shortlist, so a deliberate retry may reuse them
// only when unknown coverage is the sole issue and their private trip binding
// survives independent source validation. Discovery itself stays incomplete.
function retainedShortlist(stays,binding){
 return stays?.status==='incomplete'&&stays.reason==='retained-coverage-unknown'
  &&dense(stays.observations,0)&&dense(stays.records,24)&&stays.records.length>0&&stays.records.every(record=>record?.binding===binding)
  &&dense(stays.nights,2)&&stays.nights.length>0&&stays.nights.some(row=>!row?.existingStay)
  &&stays.nights.every(row=>row&&dense(row.issues,1)&&(row.existingStay?row.issues.length===0:dense(row.choices,24*12*3)&&row.choices.length>0&&same(row.issues,['retained-coverage-unknown'])));
}
function nightDeclarationsFor(missing,batch,timeZone){
 if(!Object.hasOwn(batch,'nightDeclarations'))return null;
 const declarations=batch.nightDeclarations,departures=batch.nightDepartures;
 if(!Array.isArray(declarations)||declarations.length!==missing.length||Reflect.ownKeys(declarations).length!==declarations.length+1||!Array.isArray(departures)||departures.length!==missing.length)fail('timing-needed');
 const result=new Map();
 for(const [index,{anchor}]of missing.entries()){
  const row=declarations[index],departure=departures[index];
  if(!exact(row,['anchorToken','activityMinutes','restMinutes','extraCost',...(Object.hasOwn(row??{},'dining')?['dining']:[])])||row.anchorToken!==anchor.anchorToken||![row.activityMinutes,row.restMinutes].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=525600)||typeof row.extraCost!=='string'||row.extraCost.trim()!==''&&parseEnergyDecimal(row.extraCost,2,1000000000)===null||!exact(departure,['anchorToken','nextDepartureTime'])||departure.anchorToken!==anchor.anchorToken||resolveScheduleLocal(anchor.checkout+'T'+departure.nextDepartureTime,timeZone).status!=='ready')fail('timing-needed');
  if(Object.hasOwn(row,'dining')){
   const dining=row.dining;
   if(!exact(dining,['outboundMinutes','returnMinutes','restStartTime','lunchTime','dinnerTime'])||![dining.outboundMinutes,dining.returnMinutes].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=180)||!['restStartTime','lunchTime','dinnerTime'].every(field=>typeof dining[field]==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dining[field])))fail('dining-declarations');
  }
  result.set(anchor.anchorToken,clone(row));
 }
 return result;
}
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
 if(signal?.aborted){reject(new TypeError('cancelled'));return;}
 const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new TypeError('cancelled'));};
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});
});

/** Limited, source-bound complete hotel/road-meal proposals. Explicit dated
 * departures supply timing; unknown energy and food costs stay unknown. Branch
 * restaurant observations remain detached and are never published to collectors.
 * @param {{current:any,mealInput:any,areas:any,hotelRecords?:any[]}} input
 * @param {any} prepared
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,searchCorridor?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,searchBatch?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,admitBranches?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,isCurrent?:()=>boolean,now?:()=>number,wait?:(milliseconds:number,signal?:AbortSignal)=>Promise<any>,onProgress?:(progress:{completed:number,total:number})=>void,transformBranch?:(plan:any,options:any)=>Promise<any>,selectHotelBranches?:(count:number)=>number[],allowMealTimingGroups?:boolean,composeMealBranch?:(plan:any,options:any)=>Promise<any>,roadCallLimit?:number,mealCallLimit?:number}} dependencies
 */
export async function prepareEasyHotelDrafts(input,prepared,{route,searchCorridor,searchBatch,admitBranches,signal,isCurrent=()=>true,now=Date.now,wait=sleep,onProgress=()=>{},transformBranch,selectHotelBranches,allowMealTimingGroups=false,composeMealBranch,roadCallLimit=transformBranch?9:6,mealCallLimit=EASY_MEAL_CORRIDOR_LIMIT}={}){
 if(transformBranch!==undefined&&typeof transformBranch!=='function'||admitBranches!==undefined&&typeof admitBranches!=='function')fail('invalid');
 if(composeMealBranch!==undefined&&(typeof composeMealBranch!=='function'||!transformBranch||!selectHotelBranches||!allowMealTimingGroups))fail('invalid');
 if(!Number.isSafeInteger(roadCallLimit)||roadCallLimit<1||roadCallLimit>(composeMealBranch?15:transformBranch?9:6)||!Number.isSafeInteger(mealCallLimit)||mealCallLimit<1||mealCallLimit>(composeMealBranch?EASY_EV_MEAL_CORRIDOR_LIMIT:EASY_MEAL_CORRIDOR_LIMIT))fail('invalid');
 if(selectHotelBranches!==undefined&&(typeof selectHotelBranches!=='function'||typeof transformBranch!=='function'))fail('invalid');
 if(typeof allowMealTimingGroups!=='boolean'||allowMealTimingGroups&&(!transformBranch||!selectHotelBranches))fail('invalid');
 if(typeof route!=='function'||typeof now!=='function'||typeof wait!=='function'||typeof isCurrent!=='function'||typeof onProgress!=='function')fail('invalid');
 let captured,batch,inputIdentity,batchIdentity;try{captured=clone(input);batch=clone(prepared);inputIdentity=key(input);batchIdentity=key(prepared);}catch{fail('invalid');}
 const {current,mealInput,areas}=captured??{},start=now();
 if(current?.mode!=='roads-stays'||current?.energyDraft?.joint!==false)fail('advanced-unsupported');
 const road=liveHotelRoadContext(current.snapshot,{now:start});if(!road)fail('source');
 if(!same(mealInput?.snapshot,current.snapshot)||!same(mealInput?.schedule,current.schedule)||mealInput?.departureDate!==current.settings?.departureDate||!same(mealInput?.foodPreferences,current.settings?.preferences?.foodPreferences)||!same(mealInput?.meals,current.snapshot.meals??emptyTripMeals()))fail('changed');
 const originalMeals=getMealPreparationContext(mealInput,{now:start});
 if(originalMeals.status==='invalid')fail('meal-policy');if(originalMeals.status==='blocked')fail('source');
 const retainedBinding=key({current,roadIdentity:areas?.roadIdentity}),retryShortlist=retainedShortlist(batch?.stays,retainedBinding);
 if(!batch?.stays||batch.stays.status!=='ready'&&!retryShortlist||!same(batch.stays.areas,areas)||!Array.isArray(batch.stays.records)||batch.stays.records.length>24)fail('missing-stays');
 const context=overnightJourneyContext(current,areas,{now:start});if(context.reason||!context.nights.length)fail(context.reason||'missing-stays');
 const missing=context.nights.filter(row=>!row.stay);if(!missing.length||missing.length>2)fail('limit');
 const declarations=nightDeclarationsFor(missing,batch,current.schedule.timeZone);
 const deadlines=[road.expiry,instant(current.sourceExpiry),areas.expiry,batch.expiry,...context.nights.map(row=>instant(row.anchor.anchorExpiresAt))];
 for(const [name,component] of Object.entries({stays:batch.stays,energy:batch.energy,meals:batch.meals})){
  if(component===null||component===undefined||name==='energy'&&component.expiry===null&&component.status!=='ready')continue;
  if(!Number.isSafeInteger(component.expiry)||component.expiry>road.expiry)fail('expired');deadlines.push(component.expiry);
 }
 for(const record of batch.stays.records){
  deadlines.push(record.expiry,instant(record.result?.quoteExpiresAt),instant(record.result?.fetchedAt)+600000);
  for(const field of ['roadExpiresAt','detailExpiresAt'])if(record.result?.[field]!==undefined)deadlines.push(instant(record.result[field]));
  for(const hotel of record.result?.hotels??[])if(hotel.coordinates&&hotel.pointExpiresAt!==undefined)deadlines.push(instant(hotel.pointExpiresAt));
 }
 function guard(){
  if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(input)!==inputIdentity||key(prepared)!==batchIdentity)fail('changed');
  const time=now();if(!Number.isSafeInteger(time)||time<start||deadlines.some(value=>!Number.isSafeInteger(value)||value<=time))fail('expired');return time;
 }
 guard();
 const validated=await prepareStaySources({current,areas,guestNationality:batch.guests?.guestNationality,childAges:batch.guests?.childAges,retainedRecords:batch.stays.records},{signal,isCurrent:()=>{guard();return true;},now});guard();
 if(retryShortlist&&!retainedShortlist(validated,retainedBinding))fail('hotel-source');
 if(validated.nights.some(row=>!row.existingStay&&(!row.choices.length||row.issues.some(issue=>issue!=='retained-coverage-unknown'))))fail('hotel-source');
 deadlines.push(validated.expiry);guard();
 const selectedRoute=current.snapshot.result.routes.find(row=>row.id===current.snapshot.selectedRouteId),legs=selectedRoute?.legs;
 if(!Array.isArray(legs)||legs.length!==current.snapshot.stops.length+1||legs.some(row=>!Number.isSafeInteger(row.durationSeconds)||row.durationSeconds<0))fail('placement');
 const total=legs.reduce((sum,row)=>sum+row.durationSeconds,0);let target=0;
 const placements=new Map();
 for(const {anchor} of context.nights){
  if(anchor.planningBasis!=='provider-step-time'||!Number.isSafeInteger(anchor.estimatedDrivingSeconds)||anchor.estimatedDrivingSeconds<=0)fail('placement');
  target+=anchor.estimatedDrivingSeconds;if(!Number.isSafeInteger(target)||target>total)fail('placement');
  let cumulative=0,index=0;for(;index<legs.length;index++){cumulative+=legs[index].durationSeconds;if(cumulative>=target)break;}
  placements.set(anchor.anchorToken,current.snapshot.stops[index]?.id??null);
 }
 const fixedPoints=new Set([current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination].map(point=>key(point.coordinates)));
 const pools=missing.map(row=>{
  const choices=validated.nights.find(night=>night.anchor.anchorToken===row.anchor.anchorToken)?.choices??[];
  const ordered=[...choices].sort((a,b)=>a.hotelId.localeCompare(b.hotelId)||a.offerId.localeCompare(b.offerId)||a.key.localeCompare(b.key)),distinct=[];
  for(const choice of ordered)if(!fixedPoints.has(key(choice.point.coordinates))&&!distinct.some(other=>other.hotelId===choice.hotelId||same(other.point.coordinates,choice.point.coordinates)))distinct.push(choice);
  return {anchor:row.anchor,choices:distinct,poolCount:choices.length};
 });
 const selections=[];
 function combine(index,rows){if(selections.length===3)return;if(index===pools.length){if(new Set(rows.map(row=>row.hotelId)).size===rows.length&&new Set(rows.map(row=>key(row.point.coordinates))).size===rows.length)selections.push(rows);return;}for(const choice of pools[index].choices){combine(index+1,[...rows,choice]);if(selections.length===3)break;}}
 combine(0,[]);if(!selections.length)fail('hotel-source');
 const proposals=selections.map(choices=>({nights:context.nights.map(row=>({anchorToken:row.anchor.anchorToken,choiceKey:row.stay?null:choices[missing.findIndex(night=>night.anchor.anchorToken===row.anchor.anchorToken)].key,beforeStopId:row.stay?null:placements.get(row.anchor.anchorToken)}))}));
 let lastRouteEnd=-Infinity,lastCorridorEnd=-Infinity,routedCount=0,mealQueryCount=0;
 async function pacedRoute(request,options){
  guard();if(routedCount>=roadCallLimit)fail('limit');const delay=Math.max(0,1000-(guard()-lastRouteEnd));if(delay){await wait(delay,signal);guard();}
  routedCount++;let result;try{result=await route(clone(request),options);}catch(error){guard();throw error;}lastRouteEnd=guard();
  deadlines.push(instant(result?.quoteExpiresAt),instant(result?.fetchedAt)+900000);guard();return result;
 }
 async function pacedCorridor(request,options){
  guard();if(typeof searchCorridor!=='function')fail('unavailable');if(mealQueryCount>=mealCallLimit)fail('limit');
  const delay=Math.max(0,2000-(guard()-lastCorridorEnd));if(delay){await wait(delay,signal);guard();}
  mealQueryCount++;let result;try{result=await searchCorridor(clone(request),options);}catch(error){guard();throw error;}lastCorridorEnd=guard();
  // The original per-area validators below decide whether this is usable. Any
  // declared authority that expired during the request revokes all branches.
  if(result?.expiresAt!==undefined)deadlines.push(instant(result.expiresAt));guard();return result;
 }
 async function completeBatch(request,options,count){
  guard();if(typeof searchBatch!=='function')fail('unavailable');if(!Number.isSafeInteger(count)||count<1||count>MAX_MEAL_SOURCE_WINDOWS||mealQueryCount+count>mealCallLimit)fail('limit');
  mealQueryCount+=count;let result;try{result=await searchBatch(clone(request),options);}catch(error){guard();throw error;}
  if(result?.expiresAt!==undefined)deadlines.push(instant(result.expiresAt));guard();return result;
 }
 const hotelPlans=await prepareOvernightJourneys(current,{areas,hotelRecords:batch.stays.records,baseHotelRecords:captured.hotelRecords??[],proposals,nightDepartures:batch.nightDepartures},{route:pacedRoute,signal,now,wait,isCurrent:()=>{guard();return true;}});guard();
 deadlines.push(...hotelPlans.map(plan=>plan.expiry));guard();
 const selectedIndices=selectHotelBranches?selectHotelBranches(hotelPlans.length):hotelPlans.map((_,index)=>index);guard();
 if(!Array.isArray(selectedIndices))fail('invalid');
 const hotelIndices=clone(selectedIndices);
 if(!Array.isArray(hotelIndices)||hotelIndices.length<1||hotelIndices.length>3||Reflect.ownKeys(hotelIndices).length!==hotelIndices.length+1||Array.from({length:hotelIndices.length},(_,index)=>index).some(index=>!Object.hasOwn(hotelIndices,index))||hotelIndices.some(index=>!Number.isSafeInteger(index)||index<0||index>=hotelPlans.length)||hotelPlans.some((_,index)=>!hotelIndices.includes(index)))fail('invalid');
 const seeds=[];
 for(const [index,hotelIndex] of hotelIndices.entries()){
  const hotelPlan=hotelPlans[hotelIndex];
  let branchCurrent={...clone(hotelPlan),sourceExpiry:Math.min(...deadlines)};
  if(declarations){
   for(const [night,choice]of selections[hotelIndex].entries()){
    const anchor=missing[night].anchor,declaration=declarations.get(anchor.anchorToken),stay=branchCurrent.snapshot.stops.find(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout&&same(stop.point,choice.point));
    if(!stay||current.snapshot.stops.some(stop=>stop.id===stay.id)||!branchCurrent.stays.some(row=>row.stopId===stay.id&&same(row.quote,choice.quote)))fail('hotel-source');
    const row=branchCurrent.energyDraft.stops.find(row=>row.id===stay.id),timing=branchCurrent.schedule.stops.find(row=>row.stopId===stay.id);
    if(!row||!timing)fail('invalid');row.pause=String(declaration.activityMinutes);row.rest=String(declaration.restMinutes);row.cost=declaration.extraCost;timing.activitySeconds=declaration.activityMinutes*60;
   }
   branchCurrent.journey.context.schedule=clone(branchCurrent.schedule);if(Object.hasOwn(branchCurrent.snapshot,'schedule'))branchCurrent.snapshot.schedule=clone(branchCurrent.schedule);
   const timetable=assessTripSchedule(branchCurrent.snapshot.result.routes.find(row=>row.id===branchCurrent.snapshot.selectedRouteId),branchCurrent.snapshot.stops,branchCurrent.schedule,{departureDate:branchCurrent.settings.departureDate});
   if(timetable.status!=='estimated'||!timetable.destinationInstant||timetable.issues.length)fail('timing-needed');
  }
  if(transformBranch){
   branchCurrent=await transformBranch(branchCurrent,{index,route:pacedRoute,signal,now,wait,isCurrent:()=>{guard();return true;}});guard();
   if(branchCurrent?.mode!=='roads-stays'||branchCurrent.energyDraft?.joint!==false||branchCurrent.snapshot.stops.length>8)fail('invalid');
   deadlines.push(branchCurrent.expiry);guard();
  }
  seeds.push(branchCurrent);
 }
 function mealBranch(value){
  const branchInput={...clone(mealInput),snapshot:value.snapshot,schedule:value.schedule,departureDate:value.settings.departureDate,meals:value.snapshot.meals??emptyTripMeals()};
  const preview=getMealPreparationContext(branchInput,{now:guard()});
  if(declarations){
   branchInput.stayDiningDeclarations=clone(mealInput.stayDiningDeclarations??[]);
   for(const stay of value.snapshot.stops.filter(stop=>stop.kind==='stay')){
    const night=missing.find(row=>row.anchor.checkin===stay.checkin&&row.anchor.checkout===stay.checkout),declaration=night?declarations.get(night.anchor.anchorToken):null;
    if(!declaration?.dining)continue;const dining=declaration.dining;
    const events=preview.windows.filter(row=>row.willQuery&&row.window.stopOptions.some(option=>option.kind==='stay'&&option.stopId===stay.id&&option.meetsMinimum)).map(row=>({windowId:row.window.id,mealStartLocal:row.window.localDate+'T'+(row.window.meal==='lunch'?dining.lunchTime:dining.dinnerTime),outboundMinutes:dining.outboundMinutes,returnMinutes:dining.returnMinutes}));
    if(events.length)branchInput.stayDiningDeclarations.push({hostStopId:stay.id,hostPoint:clone(stay.point),checkin:stay.checkin,checkout:stay.checkout,restStartLocal:stay.checkin+'T'+dining.restStartTime,restMinutes:declaration.restMinutes,events});
   }
  }
  reviewStayDiningDeclarations(branchInput.stayDiningDeclarations,preview,value.snapshot.stops);
if(!['supported','fulfilled','no-meals'].includes(preview.status)||preview.existingNeedsReview||preview.timingIssues.length||preview.windows.some(row=>row.issues.length||row.status==='unknown'||row.status==='not-searched'))fail('meal-policy');if(value.snapshot.stops.length+preview.queryCount>8||mealQueryCount+preview.queryCount>mealCallLimit)fail('limit');
  return {branchInput,preview};
 }
 // Gather the real transformed roads first. A later impossible seed must not
 // spend restaurant discovery on an earlier alternative.
 const initial=seeds.map(mealBranch);if(initial.reduce((sum,row)=>sum+row.preview.queryCount,0)>mealCallLimit)fail('limit');
 await admitMealSourceBranches(initial.map(row=>row.branchInput),{admitBranches,signal,now,isCurrent:()=>{guard();return true;}});guard();
 const plans=[],finalProposals=[],windows=[],exceptions=new Set();
 for(const [index,hotelIndex] of hotelIndices.entries()){
  const hotelPlan=hotelPlans[hotelIndex],branchCurrent=seeds[index];
  async function composeMeals(value){
   const {branchInput,preview}=mealBranch(value);
   // EV stabilization invokes this again with its actual revised clock seed.
   await admitMealSourceBranches([branchInput],{admitBranches,signal,now,isCurrent:()=>{guard();return true;}});guard();
   const meals=await prepareMealSources(branchInput,{searchCorridor:pacedCorridor,...(typeof searchBatch==='function'?{searchBatch:(request,options)=>completeBatch(request,options,preview.queryCount)}:{}),signal,now,wait,isCurrent:()=>{guard();return true;}});guard();
   if(meals.status!=='ready')fail('meal-policy');deadlines.push(meals.expiry);guard();
   const fixedAreas={roadIdentity:liveHotelRoadContext(value.snapshot,{now:guard()})?.identity,expiry:Math.min(areas.expiry,hotelPlan.expiry,...deadlines),anchors:[]};
   const part=await prepareEasyTripDrafts({current:value,mealInput:branchInput,areas:fixedAreas,hotelRecords:[...batch.stays.records,...(captured.hotelRecords??[])]},{stays:null,energy:batch.energy,meals,guests:batch.guests,expiry:Math.min(...deadlines)},{route:pacedRoute,signal,now,wait,isCurrent:()=>{guard();return true;},proposalLimit:1});guard();
   if(part.plans.length!==1)fail('invalid');deadlines.push(part.expiry);guard();return part;
  }
  const composed=composeMealBranch?await composeMealBranch(branchCurrent,{index,composeMeals,retainDeadline:value=>{deadlines.push(value);guard();},signal,now,isCurrent:()=>{guard();return true;}}):await composeMeals(branchCurrent);guard();
  // Only the explicit EV stabilization hook may withhold a valid infeasible or
  // unconverged alternative. Baseline and every retained source stay intact.
  if(composed===null){onProgress({completed:index+1,total:hotelIndices.length});guard();continue;}
  if(composed.plans.length!==1)fail('invalid');deadlines.push(composed.expiry);guard();const plan=composed.plans[0];
  const hotelChoices=selections[hotelIndex].map((choice,night)=>{
   const anchor=missing[night].anchor,stay=plan.snapshot.stops.find(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout);
   if(!stay||!same(stay.point,choice.point)||!plan.stays.some(row=>row.stopId===stay.id&&same(row.quote,choice.quote)))fail('hotel-source');
   return {stopId:stay.id,anchorToken:anchor.anchorToken,hotelId:choice.hotelId,offerId:choice.offerId,point:clone(stay.point),locationAcknowledgementRequired:true};
  });
  plans.push(plan);finalProposals.push({...clone(composed.proposals[0]),hotelChoices});windows.push(...composed.windows.map(row=>({...clone(row),planId:plan.id})));composed.exceptions.forEach(value=>exceptions.add(value));onProgress({completed:index+1,total:hotelIndices.length});guard();
 }
 // Mixed meal obligations are permitted only for the joint composer's explicit
 // grouped-assessment path. Every other comparison declaration stays identical.
 const compatibility=plan=>{const value=JSON.parse(itineraryCompatibilityKey(plan));if(allowMealTimingGroups)delete value.mealPolicy;return key(value);};
 if(new Set(plans.map(compatibility)).size!==1)fail('invalid');guard();const expiry=Math.min(...deadlines,...plans.map(plan=>plan.expiry));
 return freeze({plans:plans.map(plan=>({...clone(plan),expiry:Math.min(plan.expiry,expiry)})),proposals:finalProposals,windows,scope:'fresh-hotel-source-shortlist',selectionPolicy:'stable-provider-hotel-id-and-meal-reported-distance-shortlist',coverage:'limited',expiry,proposalCount:plans.length,hotelCombinationCount:selections.length,hotelPoolCounts:pools.map(row=>({anchorToken:row.anchor.anchorToken,offerCount:row.poolCount,distinctHotelCount:row.choices.length})),routedCount,mealQueryCount,roadCallLimit,mealCallLimit,mealWindowLimit:MAX_MEAL_SOURCE_WINDOWS,exceptions:[...exceptions,'hotel-shortlist-limited','hotel-location-review-required'],assessmentRequired:true,globalOptimum:false});
}
