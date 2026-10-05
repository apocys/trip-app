import {retainedEnergySourceGuard,retainedEnergyHotelChoices,assertEnergyHotelChange,energyReviewActionGuard} from './easy-energy-review.mjs';
import {overnightHotelChoices} from './overnight-alternatives.mjs';
import {prepareEasyTripDrafts} from './easy-trip-drafts.mjs';
import {prepareEasyFuelSources,prepareEasyFuelBranch,finalizeEasyFuelBranch,retainEasyFuelReview,qualifyEasyFuelReview,acceptEasyFuelReview,cancelEasyFuelReview} from './easy-fuel-drafts.mjs';
import {prepareEasyEvSources,prepareEasyEvBranch,retainEasyEvReview,qualifyEasyEvReview,acceptEasyEvReview,cancelEasyEvReview} from './easy-ev-drafts.mjs';
import {stabilizeEasyEvBranch} from './easy-ev-trip-drafts.mjs';
import {prepareMealSources,admitMealSourceBranches,getMealPreparationContext,MAX_MEAL_SOURCE_WINDOWS,EASY_MEAL_CORRIDOR_LIMIT,EASY_EV_MEAL_CORRIDOR_LIMIT} from './meal-source-preparation.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {emptyTripMeals,normalizeTripMeals} from './trip-meals.mjs';
import {prepareEasyHotelDrafts} from './easy-hotel-drafts.mjs';
import {overnightJourneyContext} from './overnight-journeys-ui.mjs';
import {prepareStaySources} from './stay-source-preparation.mjs';
import {journeyRequestFromDraft,declaredJourneyActivity} from './energy-plan-ui.mjs';
import {fuelEnergyDraftExpiry} from './fuel-energy.mjs';
import {evEnergyDraftExpiry} from './ev-energy.mjs';
import {captureItineraryPlan,projectItineraryJourney,itineraryCollectedHotelOptions,itineraryPlanSelections,itineraryCompatibilityKey,itineraryComparisonRequest,itineraryComparisonResponseCurrent} from './itinerary-comparison-ui.mjs';

const clone=structuredClone,key=value=>JSON.stringify(value),fail=code=>{throw new TypeError(code);};
const instant=value=>typeof value==='number'?value:typeof value==='string'?Date.parse(value):NaN;
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(name=>[name,canonical(value[name])])):value;
const same=(a,b)=>key(canonical(a))===key(canonical(b));
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const emptyEnergyReviews=new WeakMap(),emptyQualifiedReviews=new WeakMap();
const scopes=['same-day-source-shortlist','scheduled-trip-source-shortlist','fresh-hotel-source-shortlist'];
function projection(current,now){
 const stops=current.snapshot.stops;
 const journey=journeyRequestFromDraft(current.snapshot,current.settings.vehicle.kind,stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops},{now});
 journey.energy.routeIds=[current.snapshot.selectedRouteId];
 const snapshotMeals=Object.hasOwn(current.snapshot,'meals')?normalizeTripMeals(current.snapshot.meals,stops):null,contextMeals=Object.hasOwn(current.journey.context,'meals')?normalizeTripMeals(current.journey.context.meals,stops):null;
 if(snapshotMeals&&contextMeals&&!same(snapshotMeals,contextMeals))fail('changed');
 const notes=snapshotMeals??contextMeals??emptyTripMeals();if(contextMeals||notes.meals.length)journey.context.meals=clone(notes);
 return projectItineraryJourney(journey);
}
function sourceDeadlines(current,now){
 const deadlines=[];
 const sources={fuelExpiry:fuelEnergyDraftExpiry(current.energyDraft,{now}),evExpiry:evEnergyDraftExpiry(current.energyDraft,{now})};
 for(const [name,computed]of Object.entries(sources)){
  if(computed===null)continue;
  deadlines.push(computed);
  if(current[name]!==undefined){const declared=instant(current[name]);if(!Number.isSafeInteger(declared)||declared<=now)fail('expired');deadlines.push(declared);}
 }
 return deadlines;
}
/** Compose sourced stops on detached geometry clones, then restore qualified
 * joint declarations. Explicit fresh refills are privately sized on the final
 * meal road before any candidate is published or assessed.
 * @param {any} input @param {any} prepared @param {any} dependencies
 */
export async function prepareEasyJointDrafts(input,prepared,dependencies={}){
 const {now=Date.now,signal,isCurrent=()=>true,onReviewBranch=null,...rest}=dependencies;
 if(typeof now!=='function'||typeof isCurrent!=='function'||onReviewBranch!==null&&typeof onReviewBranch!=='function')fail('invalid');
 let captured,batch,identity,batchIdentity;try{captured=clone(input);batch=clone(prepared);identity=key(input);batchIdentity=key(prepared);}catch{fail('invalid');}
 const start=now(),current=captured?.current;
 if(!Number.isSafeInteger(start))fail('invalid');
 if(current?.mode!==undefined||current?.energyDraft?.joint!==true)fail('advanced-unsupported');
 const deadlines=[instant(current.sourceExpiry??current.expiry),instant(batch?.expiry),...sourceDeadlines(current,start)];
 function guard(){
  if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(input)!==identity||key(prepared)!==batchIdentity)fail('changed');
  const time=now();if(!Number.isSafeInteger(time)||time<start||deadlines.some(value=>!Number.isSafeInteger(value)||value<=time))fail('expired');return time;
 }
 guard();
 if(!same(projection(current,start),projectItineraryJourney(current.journey)))fail('changed');
 const activities=declaredJourneyActivity(current.energyDraft,current.snapshot.stops);
 if(activities.length!==current.snapshot.stops.length||activities.some(activity=>activity.seconds===null||current.schedule.stops.find(row=>row.stopId===activity.stopId)?.activitySeconds!==activity.seconds))fail('timing-needed');
 if(!Array.isArray(captured.areas?.anchors))fail('missing-stays');
 const fresh=captured.areas.anchors.some(anchor=>current.snapshot.stops.filter(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout).length!==1);
 if(fresh){const context=overnightJourneyContext(current,captured.areas,{now:guard()});if(context.reason||!context.nights.some(row=>!row.stay))fail('missing-stays');if(!Object.hasOwn(batch,'nightDeclarations'))fail('timing-needed');}
 else if(Object.hasOwn(batch,'nightDeclarations')&&(!Array.isArray(batch.nightDeclarations)||batch.nightDeclarations.length))fail('timing-needed');
 const records=[...(captured.hotelRecords??[]),...(batch.stays?.records??[])],options=itineraryCollectedHotelOptions(records,current.snapshot.stops,{now:start});
 const selected=current.staySelections??(Array.isArray(current.stays)?itineraryPlanSelections(current,records,{now:start}):{});
 const base=captureItineraryPlan({...current,sourceExpiry:Math.min(...deadlines),fuelExpiry:Math.min(...deadlines),evExpiry:Math.min(...deadlines)},selected,options,{id:'easy-joint-base',now:guard()});
 deadlines.push(base.expiry);
 // Only the geometry composer sees basic mode. Every original draft scalar,
 // offer, required window and fee is retained for the final strict projection.
 const basic=clone(current);basic.mode='roads-stays';basic.energyDraft.joint=false;basic.sourceExpiry=Math.min(...deadlines);
 basic.journey={road:{quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId},context:{departureDate:current.settings.departureDate,schedule:clone(current.schedule),party:clone(current.settings.party),stops:clone(current.snapshot.stops),...(current.settings.preferences.totalBudgetCents===null||current.settings.preferences.totalBudgetCents===undefined?{}:{totalBudgetCents:current.settings.preferences.totalBudgetCents}),...(Object.hasOwn(current.journey.context,'meals')?{meals:clone(current.journey.context.meals)}:{})}};
 const basicInput={...captured,current:basic};
 const freshFuel=Object.hasOwn(batch,'fuelDeclaration'),freshEv=Object.hasOwn(batch,'evDeclaration'),fuelDescriptors=[],evDescriptors=[],finalizedBranches=new Map();
 if(freshFuel&&freshEv)fail('invalid');
 const evMaxSessions=freshEv&&batch.evDeclaration?.maxSessions===2?2:1,evQueryLimit=evMaxSessions===2?9:6;
 let evPool=null,evArrivalCount=0,evSessionCount=0,rejectedChargingCandidateCount=0,unresolvedChargingCandidateCount=0,evStabilizationIterations=0;
 const retainDeadline=value=>{deadlines.push(instant(value));guard();};
 if(freshEv){
  if(typeof rest.evArrival!=='function'||typeof rest.sessionEstimates!=='function'||typeof rest.route!=='function')fail('unavailable');
  const missing=captured.areas.anchors.filter(anchor=>!current.snapshot.stops.some(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout)).length;
  if(current.snapshot.stops.length+missing+evMaxSessions>8)fail('limit');
  evPool=await prepareEasyEvSources(input,prepared,{signal,now,isCurrent:()=>{guard();return true;}});guard();retainDeadline(evPool.expiry);
 }
 let fuelPool=null;
 if(freshFuel){
  if(typeof rest.planFuelPurchases!=='function'||typeof rest.route!=='function')fail('unavailable');
  const missing=captured.areas.anchors.filter(anchor=>!current.snapshot.stops.some(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout)).length;
  if(current.snapshot.stops.length+missing+1>8)fail('limit');
  fuelPool=await prepareEasyFuelSources(input,prepared,{signal,now,isCurrent:()=>{guard();return true;}});guard();deadlines.push(fuelPool.expiry);
 }
 function asBasic(value){const result=clone(value);result.mode='roads-stays';result.energyDraft.joint=false;result.sourceExpiry=Math.min(instant(result.expiry??result.sourceExpiry),...deadlines);result.fuelExpiry=result.sourceExpiry;result.journey={road:{quoteToken:result.snapshot.result.quoteToken,routeId:result.snapshot.selectedRouteId},context:{departureDate:result.settings.departureDate,schedule:clone(result.schedule),party:clone(result.settings.party),stops:clone(result.snapshot.stops),...(result.settings.preferences.totalBudgetCents==null?{}:{totalBudgetCents:result.settings.preferences.totalBudgetCents}),...(Object.hasOwn(result.journey.context,'meals')?{meals:clone(result.journey.context.meals)}:{})}};return result;}
 async function transformBranch(value,options){
  const advanced=clone(value);delete advanced.mode;advanced.energyDraft.joint=true;advanced.journey=projection(advanced,guard());
  if(options.index===0){fuelDescriptors.push(null);evDescriptors.push(null);return asBasic(advanced);}
  if(freshEv){const selection=evMaxSessions===2&&evPool.sources.length===2&&options.index===2?{sourceIndices:[0,1]}:{sourceIndex:(options.index-1)%evPool.sources.length};const descriptor=await prepareEasyEvBranch(advanced,evPool,{...options,...selection,hotelOptions:itineraryCollectedHotelOptions(records,advanced.snapshot.stops,{now:guard()}),isCurrent:()=>{guard();return true;}});guard();evDescriptors.push(descriptor);retainDeadline(descriptor.plan.expiry);return asBasic(descriptor.plan);}
  const descriptor=await prepareEasyFuelBranch(advanced,fuelPool,{...options,sourceIndex:(options.index-1)%fuelPool.sources.length,hotelOptions:itineraryCollectedHotelOptions(records,advanced.snapshot.stops,{now:guard()}),isCurrent:()=>{guard();return true;}});guard();fuelDescriptors.push(descriptor);deadlines.push(descriptor.plan.expiry);return asBasic(descriptor.plan);
 }
 async function composeEvMeals(value,{index,composeMeals,retainDeadline:retainLocal=(_value)=>{}}){
  if(index===0)return composeMeals(value);
  const deadline=value=>{retainDeadline(value);retainLocal(value);};
  const result=await stabilizeEasyEvBranch(value,evPool,evDescriptors[index],{composeMeals,projectJoint:value=>{const result=clone(value);delete result.mode;result.energyDraft.joint=true;result.journey=projection(result,guard());return result;},asBasic,evArrival:async(request,options)=>{guard();if(evArrivalCount>=evQueryLimit)fail('limit');evArrivalCount++;const result=await rest.evArrival(clone(request),options);guard();return result;},sessionEstimates:async(request,options)=>{guard();if(evSessionCount>=evQueryLimit)fail('limit');evSessionCount++;const result=await rest.sessionEstimates(clone(request),options);guard();return result;},signal,now,isCurrent:()=>{guard();return true;},onSourceDeadline:deadline,onFinalized:(finalized,part)=>{guard();finalizedBranches.set(part.plans[0].id,{kind:'ev',finalized,descriptor:evDescriptors[index]});}});guard();
  evStabilizationIterations+=result.iterations;if(result.reason==='infeasible')rejectedChargingCandidateCount++;if(result.reason==='nonconvergent')unresolvedChargingCandidateCount++;
  return result.part;
 }
 if(fresh){
  // The original collector binds quotes to the complete joint input. Validate
  // that authority before adapting its binding to the detached geometry clone.
  const originalBinding=key({current,roadIdentity:captured.areas.roadIdentity});
  if(!Array.isArray(batch.stays?.records)||batch.stays.records.some(record=>record?.binding!==originalBinding))fail('changed');
  const verified=await prepareStaySources({current,areas:captured.areas,guestNationality:batch.guests?.guestNationality,childAges:batch.guests?.childAges,retainedRecords:batch.stays?.records},{signal,now,isCurrent:()=>{guard();return true;}});guard();
  if(verified.observations.length||verified.nights.some(row=>!row.existingStay&&!row.choices.length))fail('source');
  const binding=key({current:basic,roadIdentity:captured.areas.roadIdentity});
  batch.stays.records=batch.stays.records.map(record=>({...record,binding}));
 }
 let composed;
 if((freshFuel||freshEv)&&!fresh){
  let lastRouteEnd=-Infinity,lastCorridorEnd=-Infinity,routedCount=0,mealQueryCount=0;
  const wait=rest.wait??((milliseconds,abort)=>new Promise((resolve,reject)=>{if(abort?.aborted){reject(new TypeError('cancelled'));return;}const cancelled=()=>{clearTimeout(timer);reject(new TypeError('cancelled'));};const timer=setTimeout(()=>{abort?.removeEventListener('abort',cancelled);resolve();},milliseconds);abort?.addEventListener('abort',cancelled,{once:true});}));
  async function pacedRoute(request,options){guard();if(routedCount>=(freshEv?15:9))fail('limit');const delay=Math.max(0,1000-(guard()-lastRouteEnd));if(delay){await wait(delay,signal);guard();}routedCount++;let result;try{result=await rest.route(clone(request),options);}catch(error){guard();throw error;}lastRouteEnd=guard();deadlines.push(instant(result?.quoteExpiresAt),instant(result?.fetchedAt)+900000);guard();return result;}
  async function pacedCorridor(request,options){guard();if(typeof rest.searchCorridor!=='function')fail('unavailable');if(mealQueryCount>=(freshEv?EASY_EV_MEAL_CORRIDOR_LIMIT:EASY_MEAL_CORRIDOR_LIMIT))fail('limit');const delay=Math.max(0,2000-(guard()-lastCorridorEnd));if(delay){await wait(delay,signal);guard();}mealQueryCount++;let result;try{result=await rest.searchCorridor(clone(request),options);}catch(error){guard();throw error;}lastCorridorEnd=guard();if(result?.expiresAt!==undefined)retainDeadline(result.expiresAt);return result;}
  async function completeBatch(request,options,count){guard();if(typeof rest.searchBatch!=='function')fail('unavailable');if(!Number.isSafeInteger(count)||count<1||count>MAX_MEAL_SOURCE_WINDOWS||mealQueryCount+count>(freshEv?EASY_EV_MEAL_CORRIDOR_LIMIT:EASY_MEAL_CORRIDOR_LIMIT))fail('limit');mealQueryCount+=count;let result;try{result=await rest.searchBatch(clone(request),options);}catch(error){guard();throw error;}if(result?.expiresAt!==undefined)retainDeadline(result.expiresAt);guard();return result;}
  const seeds=[],mealCallLimit=freshEv?EASY_EV_MEAL_CORRIDOR_LIMIT:EASY_MEAL_CORRIDOR_LIMIT;
  for(let index=0;index<Math.min(3,(freshEv?evPool:fuelPool).sources.length+1);index++){
   seeds.push(await transformBranch(basic,{index,route:pacedRoute,signal,now,wait}));guard();
  }
  function mealBranch(value){
   const branchInput={...clone(captured.mealInput),snapshot:value.snapshot,schedule:value.schedule,departureDate:value.settings.departureDate,meals:value.snapshot.meals??emptyTripMeals()};
   const preview=getMealPreparationContext(branchInput,{now:guard()});if(!['supported','fulfilled','no-meals'].includes(preview.status)||preview.existingNeedsReview||preview.timingIssues.length||preview.windows.some(row=>row.issues.length||row.status==='unknown'||row.status==='not-searched'))fail('meal-policy');if(value.snapshot.stops.length+preview.queryCount>8||mealQueryCount+preview.queryCount>mealCallLimit)fail('limit');
   return {branchInput,preview};
  }
  const initial=seeds.map(mealBranch);if(initial.reduce((sum,row)=>sum+row.preview.queryCount,0)>mealCallLimit)fail('limit');
  await admitMealSourceBranches(initial.map(row=>row.branchInput),{admitBranches:rest.admitBranches,signal,now,isCurrent:()=>{guard();return true;}});guard();
  const plans=[],proposals=[],windows=[],exceptions=new Set();let first;
  for(const [index,branch] of seeds.entries()){
   async function composeMeals(value){
    const {branchInput,preview}=mealBranch(value);
    await admitMealSourceBranches([branchInput],{admitBranches:rest.admitBranches,signal,now,isCurrent:()=>{guard();return true;}});guard();
    const meals=await prepareMealSources(branchInput,{searchCorridor:pacedCorridor,...(typeof rest.searchBatch==='function'?{searchBatch:(request,options)=>completeBatch(request,options,preview.queryCount)}:{}),signal,now,wait,isCurrent:()=>{guard();return true;}});guard();if(meals.status!=='ready')fail('meal-policy');deadlines.push(meals.expiry);guard();
    const fixedAreas={roadIdentity:liveHotelRoadContext(value.snapshot,{now:guard()})?.identity,expiry:Math.min(...deadlines),anchors:[]};
    const part=await prepareEasyTripDrafts({...basicInput,current:value,mealInput:branchInput,areas:fixedAreas},{...batch,stays:null,meals,expiry:Math.min(...deadlines)},{...rest,route:pacedRoute,signal,now,wait,isCurrent:()=>{guard();return true;},proposalLimit:1});guard();if(part.plans.length!==1)fail('invalid');retainDeadline(part.expiry);return part;
   }
   const part=freshEv?await composeEvMeals(branch,{index,composeMeals}):await composeMeals(branch);guard();if(part===null)continue;
   first??=part;plans.push(part.plans[0]);proposals.push(...part.proposals);windows.push(...part.windows.map(row=>({...clone(row),planId:part.plans[0].id})));part.exceptions.forEach(code=>exceptions.add(code));
  }
  composed={...clone(first),plans,proposals,windows,proposalCount:plans.length,expiry:Math.min(...deadlines),routedCount,mealQueryCount,exceptions:[...exceptions]};
 }else{
  const compose=fresh?prepareEasyHotelDrafts:prepareEasyTripDrafts;
  composed=await compose(basicInput,batch,{...rest,signal,now,isCurrent:()=>{guard();return true;},...(freshFuel||freshEv?{transformBranch,allowMealTimingGroups:true,selectHotelBranches:count=>Array.from({length:Math.min(3,Math.max(count,(freshEv?evPool:fuelPool).sources.length+1))},(_,index)=>Math.min(index,count-1)),...(freshEv?{composeMealBranch:composeEvMeals,roadCallLimit:15,mealCallLimit:EASY_EV_MEAL_CORRIDOR_LIMIT}:{})}:{})});guard();
 }
 deadlines.push(composed.expiry);const plans=[];let rejectedRefillCandidateCount=0;
 for(const [index,plan]of composed.plans.entries()){
  guard();let candidate=clone(plan);delete candidate.mode;candidate.energyDraft.joint=true;candidate.journey=projection(candidate,guard());
  if(freshFuel&&fuelDescriptors[index]){
   const finalized=await finalizeEasyFuelBranch(candidate,fuelPool,fuelDescriptors[index],{planFuelPurchases:rest.planFuelPurchases,signal,now,allowNoFeasible:true,isCurrent:()=>{guard();return true;}});guard();
   if(finalized===null){rejectedRefillCandidateCount++;continue;}finalizedBranches.set(plan.id,{kind:'fuel',finalized,descriptor:fuelDescriptors[index]});candidate=clone(finalized);
  }
  const available=itineraryCollectedHotelOptions(records,candidate.snapshot.stops,{now:guard()}),selectors=itineraryPlanSelections(candidate,records,{now:guard()});
  const energyDeadlines=sourceDeadlines(candidate,guard());deadlines.push(...energyDeadlines);
  const expiry=Math.min(candidate.expiry??plan.expiry,...deadlines);
  plans.push(captureItineraryPlan({...candidate,sourceExpiry:expiry,fuelExpiry:expiry,evExpiry:expiry},selectors,available,{id:plan.id,now:guard()}));
 }
 guard();const groups=easyJointComparisonGroups({plans},{now:guard()});if(!freshFuel&&!freshEv&&groups.length!==1)fail('changed');
 const expiry=Math.min(...deadlines,...plans.map(plan=>plan.expiry));
 const retained=new Set(plans.map(plan=>plan.id));
 // Hand opaque original branch evidence directly to the caller while guards
 // are live. Display clones, bundles, history and export contain no capability.
 if(onReviewBranch){const choices=records.flatMap(record=>overnightHotelChoices(record.result,record.query,{now:guard()}));for(const plan of plans){const proof=finalizedBranches.get(plan.id),published={...clone(plan),expiry};let kind=proof?.kind,handle;if(proof){handle=kind==='fuel'?retainEasyFuelReview(proof.finalized,fuelPool,proof.descriptor,{published,choices}):retainEasyEvReview(proof.finalized,evPool,proof.descriptor,{published,choices});}else if(plan.energyDraft.stops.every(row=>!row.offers.length&&!row.required)){kind='none';handle=Object.freeze({});const sourceGuard=retainedEnergySourceGuard({input,prepared,identity,preparedIdentity:batchIdentity,deadlines,start,now},expiry);sourceGuard();emptyEnergyReviews.set(handle,{baseline:clone(published),guard:sourceGuard,catalog:retainedEnergyHotelChoices(published,choices,current),version:0,action:0});}else continue;guard();onReviewBranch(plan.id,Object.freeze({kind,handle}));guard();}}
 return freeze({...clone(composed),plans:plans.map(plan=>({...clone(plan),expiry})),proposals:freshFuel||freshEv?composed.proposals.filter(row=>retained.has(row.planId)):composed.proposals,windows:freshFuel||freshEv?composed.windows.filter(row=>retained.has(row.planId)):composed.windows,proposalCount:plans.length,...(groups.length>1?{comparisonGroups:groups.map(group=>group.map(plan=>plan.id))}:{}),expiry,assessmentMode:'joint',mealWindowLimit:MAX_MEAL_SOURCE_WINDOWS,qualifiedEnergyScope:freshFuel?'fresh-reported-fuel-shortlist':freshEv?'fresh-modeled-ev-shortlist':'retained-selected-offers',...(freshFuel?{fuelSourceCount:fuelPool.sourceCount,fuelShortlistedCount:fuelPool.sources.length,fuelComparedSourceCount:new Set(fuelDescriptors.filter((row,index)=>row&&retained.has(composed.plans[index].id)).map(row=>row.sourceKey)).size,noRefillCandidateCount:1,rejectedRefillCandidateCount,selectionPolicy:fresh?'balanced-hotel-and-stable-fuel-id-with-meal-distance-shortlist':'stable-fuel-id-with-meal-distance-shortlist',roadCallLimit:9,mealCallLimit:EASY_MEAL_CORRIDOR_LIMIT}:{}),...(freshEv?{evSourceCount:evPool.sourceCount,evShortlistedCount:evPool.sources.length,evComparedSourceCount:new Set(plans.flatMap(plan=>plan.energyDraft.stops.flatMap(row=>row.offers.filter(offer=>offer.sourceMode==='ev-session').map(offer=>offer.evSource.stationId)))).size,noChargeCandidateCount:1,rejectedChargingCandidateCount,unresolvedChargingCandidateCount,evStabilizationIterations,evArrivalCount,evSessionCount,selectionPolicy:evMaxSessions===2?(fresh?'balanced-hotel-and-stable-ev-id-and-ordered-pair-with-meal-distance-shortlist':'stable-ev-id-and-ordered-pair-with-meal-distance-shortlist'):(fresh?'balanced-hotel-and-stable-ev-id-with-meal-distance-shortlist':'stable-ev-id-with-meal-distance-shortlist'),evMaxSessions,roadCallLimit:15,mealCallLimit:EASY_EV_MEAL_CORRIDOR_LIMIT,evForecastCallLimit:evQueryLimit,evSessionCallLimit:evQueryLimit,evIterationLimit:3}:{}),exceptions:composed.exceptions.filter(code=>!['energy-unknown','driving-rules-not-assessed','prepared-energy-not-integrated'].includes(code)).concat(freshFuel?['fuel-shortlist-limited','one-generated-refill-only','no-refill-included',...(rejectedRefillCandidateCount?['refill-candidates-infeasible']:[]),'fuel-access-unverified']:freshEv?['ev-shortlist-limited',...(evMaxSessions===2?['up-to-two-generated-sessions','charging-order-shortlist-limited']:['one-generated-session-only']),'no-charge-included',...(rejectedChargingCandidateCount?['charging-candidates-infeasible']:[]),...(unresolvedChargingCandidateCount?['charging-candidates-unresolved']:[]),'charging-access-unverified','arrival-tariff-unverified']:['energy-directory-not-integrated','selected-offers-only']),globalOptimum:false});
}

/** Validate the private issuer's genuine source lifetime before narrowing to
 * earlier local discovery deadlines. Existing full response validation remains
 * authoritative; no result row or price is rewritten.
 * @param {any} raw @param {any} drafts
 */
export function bindEasyJointAssessment(raw,drafts,{now=Date.now()}={}){
 if(!Number.isSafeInteger(now)||drafts?.assessmentMode!=='joint'||!['retained-selected-offers','fresh-reported-fuel-shortlist','fresh-modeled-ev-shortlist'].includes(drafts?.qualifiedEnergyScope)||!scopes.includes(drafts.scope)||!Array.isArray(drafts.plans)||drafts.plans.length<1||drafts.plans.length>3||!Number.isSafeInteger(drafts.expiry)||drafts.expiry<=now||drafts.plans.some(plan=>plan?.mode!==undefined||plan.energyDraft?.joint!==true||!Number.isSafeInteger(plan.expiry)||plan.expiry<=now))fail('unavailable');
 itineraryComparisonRequest(drafts.plans,{now});
 const privateExpiry=instant(raw?.quoteExpiresAt);
 if(typeof raw?.quoteExpiresAt!=='string'||!Number.isSafeInteger(privateExpiry)||privateExpiry<=now||new Date(privateExpiry).toISOString()!==raw.quoteExpiresAt)fail('expired');
 const issuerDeadlines=[];
 const issuer=(fetchedAt,quoteExpiresAt,ttl)=>{
  const fetched=instant(fetchedAt),quoted=instant(quoteExpiresAt);
  if(typeof fetchedAt!=='string'||typeof quoteExpiresAt!=='string'||!Number.isSafeInteger(fetched)||fetched>now||new Date(fetched).toISOString()!==fetchedAt||!Number.isSafeInteger(quoted)||quoted<=now||new Date(quoted).toISOString()!==quoteExpiresAt||quoted>fetched+ttl||fetched+ttl<=now)fail('unavailable');
  issuerDeadlines.push(quoted,fetched+ttl);
 };
 for(const plan of drafts.plans)issuer(plan.snapshot?.result?.fetchedAt,plan.snapshot?.result?.quoteExpiresAt,900000);
 if(!Array.isArray(raw?.candidateContexts)||raw.candidateContexts.length!==drafts.plans.length)fail('unavailable');
 for(const context of raw.candidateContexts){
  if(!Array.isArray(context?.stayQuotes))fail('unavailable');
  for(const quote of context.stayQuotes)if(quote?.status==='ready')issuer(quote.fetchedAt,quote.quoteExpiresAt,600000);
  for(const price of context.fuelPrices??[])if(price?.status==='estimated')issuer(price.fetchedAt,price.quoteExpiresAt,600000);
  for(const session of context.evSessions??[])if(session?.status==='estimated')issuer(session.observedAt,session.quoteExpiresAt,600000);
  if(context.tolls?.status==='ready')issuer(context.tolls.fetchedAt,context.tolls.quoteExpiresAt,900000);
 }
 if(privateExpiry>Math.min(...issuerDeadlines))fail('unavailable');
 const expiry=Math.min(privateExpiry,drafts.expiry,...drafts.plans.map(plan=>plan.expiry));let assessment;try{assessment=clone(raw);}catch{fail('unavailable');}assessment.quoteExpiresAt=new Date(expiry).toISOString();
 if(!itineraryComparisonResponseCurrent(assessment,drafts.plans,{now}))fail('unavailable');
 return freeze({assessment,expiry});
}

/** Separate genuine requests when route-dependent meal obligations differ. All
 * non-meal declarations must still match; no comparison authority is weakened.
 * @param {any} drafts @param {{now?:number}} options
 * @returns {any[][]}
 */
export function easyJointComparisonGroups(drafts,{now=Date.now()}={}){
 const plans=drafts?.plans;
 if(!Array.isArray(plans)||plans.length<1||plans.length>3||new Set(plans.map(plan=>plan.id)).size!==plans.length)fail('invalid');
 const common=plans.map(plan=>{const value=JSON.parse(itineraryCompatibilityKey(plan));delete value.mealPolicy;return key(value);});
 if(new Set(common).size!==1)fail('changed');
 const groups=new Map();
 for(const plan of plans){const policy=itineraryCompatibilityKey(plan);if(!groups.has(policy))groups.set(policy,[]);groups.get(policy).push(plan);}
 const result=[...groups.values()];for(const group of result)itineraryComparisonRequest(group,{now});
 if(drafts.comparisonGroups!==undefined&&!same(drafts.comparisonGroups,result.map(group=>group.map(plan=>plan.id))))fail('changed');
 return result;
}
/** Keep independent private results intact. Applying a route uses its own group;
 * no whole-batch winner or concatenated comparison result is manufactured.
 * @param {any[]} rawGroups @param {any} drafts @param {{now?:number}} options
 */
export function bindEasyJointAssessments(rawGroups,drafts,{now=Date.now()}={}){
 const groups=easyJointComparisonGroups(drafts,{now});
 if(!Array.isArray(rawGroups)||rawGroups.length!==groups.length||Reflect.ownKeys(rawGroups).length!==rawGroups.length+1||Array.from({length:rawGroups.length},(_,index)=>index).some(index=>!Object.hasOwn(rawGroups,index)))fail('unavailable');
 const bound=groups.map((plans,index)=>({plans,...bindEasyJointAssessment(rawGroups[index],{...drafts,plans},{now})}));
 const expiry=Math.min(drafts.expiry,...bound.map(group=>group.expiry));
 // Rebind against the earliest genuine group deadline without renewing any
 // issuer lifetime. An expiry or malformed group invalidates the whole batch.
 const narrowed=groups.map((plans,index)=>({plans:clone(plans),...bindEasyJointAssessment(rawGroups[index],{...drafts,plans,expiry},{now})}));
 return freeze(groups.length===1?{assessment:narrowed[0].assessment,expiry}:{assessment:null,assessmentGroups:narrowed,expiry});
}

/** Private composition capability dispatch; handles never live in data bundles.
 * @param {any} proof @param {any} current @param {any} selection @param {any} dependencies
 */
export async function qualifyEasyJointReview(proof,current,selection,dependencies={}){
 if(proof?.kind==='fuel')return qualifyEasyFuelReview(proof.handle,current,selection,dependencies);if(proof?.kind==='ev')return qualifyEasyEvReview(proof.handle,current,selection,dependencies);
 const review=emptyEnergyReviews.get(proof?.handle);if(proof?.kind!=='none'||!review)fail('energy-source');const {now=Date.now,signal,isCurrent=()=>true}=dependencies,action=++review.action,guard=energyReviewActionGuard(current,{signal,isCurrent:()=>review.action===action&&isCurrent()},review.guard,now);guard();assertEnergyHotelChange(review.baseline,current,selection.stopId,selection.choice,review.catalog);if(selection.choice.expiry<=guard()||!same(projection(current,guard()),projectItineraryJourney(current.journey)))fail('changed');const result=freeze({...clone(current),expiry:Math.min(current.expiry,review.baseline.expiry,selection.choice.expiry)});guard();emptyQualifiedReviews.set(result,{handle:proof.handle,version:review.version,action});return result;
}
/** @param {any} proof @param {any} result */
export function acceptEasyJointReview(proof,result){if(proof?.kind==='fuel')return acceptEasyFuelReview(proof.handle,result);if(proof?.kind==='ev')return acceptEasyEvReview(proof.handle,result);const review=emptyEnergyReviews.get(proof?.handle),qualified=emptyQualifiedReviews.get(result);if(proof?.kind!=='none'||!review||qualified?.handle!==proof.handle)fail('energy-source');review.guard();if(qualified.version!==review.version||qualified.action!==review.action)fail('changed');review.baseline=clone(result);review.version++;}
/** @param {any} proof */
export function cancelEasyJointReview(proof){if(proof?.kind==='fuel')return cancelEasyFuelReview(proof.handle);if(proof?.kind==='ev')return cancelEasyEvReview(proof.handle);const review=emptyEnergyReviews.get(proof?.handle);if(proof?.kind!=='none'||!review)fail('energy-source');review.action++;}
