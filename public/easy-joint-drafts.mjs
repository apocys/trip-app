import {prepareEasyTripDrafts} from './easy-trip-drafts.mjs';
import {prepareEasyFuelSources,prepareEasyFuelBranch,finalizeEasyFuelBranch} from './easy-fuel-drafts.mjs';
import {prepareMealSources,getMealPreparationContext} from './meal-source-preparation.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {emptyTripMeals} from './trip-meals.mjs';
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
const scopes=['same-day-source-shortlist','scheduled-trip-source-shortlist','fresh-hotel-source-shortlist'];
function projection(current,now){
 const stops=current.snapshot.stops;
 const journey=journeyRequestFromDraft(current.snapshot,current.settings.vehicle.kind,stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops},{now});
 journey.energy.routeIds=[current.snapshot.selectedRouteId];
 if(Object.hasOwn(current.journey.context,'meals'))journey.context.meals=clone(current.journey.context.meals);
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
 const {now=Date.now,signal,isCurrent=()=>true,...rest}=dependencies;
 if(typeof now!=='function'||typeof isCurrent!=='function')fail('invalid');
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
 const freshFuel=Object.hasOwn(batch,'fuelDeclaration'),fuelDescriptors=[];
 let fuelPool=null;
 if(freshFuel){
  if(typeof rest.planFuelPurchases!=='function'||typeof rest.route!=='function')fail('unavailable');
  const missing=captured.areas.anchors.filter(anchor=>!current.snapshot.stops.some(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout)).length;
  const mealSlots=Object.values(captured.mealInput?.mealPreferences??{}).some(row=>row&&typeof row==='object'&&row.mode==='suggest')?2:0;
  if(current.snapshot.stops.length+missing+1+mealSlots>8)fail('limit');
  fuelPool=await prepareEasyFuelSources(input,prepared,{signal,now,isCurrent:()=>{guard();return true;}});guard();deadlines.push(fuelPool.expiry);
 }
 function asBasic(value){const result=clone(value);result.mode='roads-stays';result.energyDraft.joint=false;result.sourceExpiry=Math.min(instant(result.expiry??result.sourceExpiry),...deadlines);result.fuelExpiry=result.sourceExpiry;result.journey={road:{quoteToken:result.snapshot.result.quoteToken,routeId:result.snapshot.selectedRouteId},context:{departureDate:result.settings.departureDate,schedule:clone(result.schedule),party:clone(result.settings.party),stops:clone(result.snapshot.stops),...(result.settings.preferences.totalBudgetCents==null?{}:{totalBudgetCents:result.settings.preferences.totalBudgetCents}),...(Object.hasOwn(result.journey.context,'meals')?{meals:clone(result.journey.context.meals)}:{})}};return result;}
 async function transformBranch(value,options){
  const advanced=clone(value);delete advanced.mode;advanced.energyDraft.joint=true;advanced.journey=projection(advanced,guard());
  if(options.index===0){fuelDescriptors.push(null);return asBasic(advanced);}
  const descriptor=await prepareEasyFuelBranch(advanced,fuelPool,{...options,sourceIndex:(options.index-1)%fuelPool.sources.length,hotelOptions:itineraryCollectedHotelOptions(records,advanced.snapshot.stops,{now:guard()}),isCurrent:()=>{guard();return true;}});guard();fuelDescriptors.push(descriptor);deadlines.push(descriptor.plan.expiry);return asBasic(descriptor.plan);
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
 if(freshFuel&&!fresh){
  let lastRouteStart=-Infinity,lastCorridorEnd=-Infinity,routedCount=0,mealQueryCount=0;
  const wait=rest.wait??((milliseconds,abort)=>new Promise((resolve,reject)=>{if(abort?.aborted){reject(new TypeError('cancelled'));return;}const cancelled=()=>{clearTimeout(timer);reject(new TypeError('cancelled'));};const timer=setTimeout(()=>{abort?.removeEventListener('abort',cancelled);resolve();},milliseconds);abort?.addEventListener('abort',cancelled,{once:true});}));
  async function pacedRoute(request,options){guard();if(routedCount>=9)fail('limit');const delay=Math.max(0,1000-(guard()-lastRouteStart));if(delay){await wait(delay,signal);guard();}lastRouteStart=guard();routedCount++;let result;try{result=await rest.route(clone(request),options);}catch(error){guard();throw error;}guard();deadlines.push(instant(result?.quoteExpiresAt),instant(result?.fetchedAt)+900000);guard();return result;}
  async function pacedCorridor(request,options){guard();if(typeof rest.searchCorridor!=='function')fail('unavailable');if(mealQueryCount>=6)fail('limit');const delay=Math.max(0,2000-(guard()-lastCorridorEnd));if(delay){await wait(delay,signal);guard();}mealQueryCount++;let result;try{result=await rest.searchCorridor(clone(request),options);}catch(error){guard();throw error;}lastCorridorEnd=guard();return result;}
  const plans=[],proposals=[],windows=[],exceptions=new Set();let first;
  for(let index=0;index<Math.min(3,fuelPool.sources.length+1);index++){
   const branch=await transformBranch(basic,{index,route:pacedRoute,signal,now,wait}),branchInput={...clone(captured.mealInput),snapshot:branch.snapshot,schedule:branch.schedule,departureDate:branch.settings.departureDate,meals:branch.snapshot.meals??emptyTripMeals()};
   const preview=getMealPreparationContext(branchInput,{now:guard()});if(branch.snapshot.stops.length+preview.queryCount>8||mealQueryCount+preview.queryCount>6)fail('limit');
   const meals=await prepareMealSources(branchInput,{searchCorridor:pacedCorridor,signal,now,wait,isCurrent:()=>{guard();return true;}});guard();if(meals.status!=='ready')fail('meal-policy');deadlines.push(meals.expiry);
   const fixedAreas={roadIdentity:liveHotelRoadContext(branch.snapshot,{now:guard()})?.identity,expiry:Math.min(...deadlines),anchors:[]};
   const part=await prepareEasyTripDrafts({...basicInput,current:branch,mealInput:branchInput,areas:fixedAreas},{...batch,stays:null,meals,expiry:Math.min(...deadlines)},{...rest,route:pacedRoute,signal,now,wait,isCurrent:()=>{guard();return true;},proposalLimit:1});guard();if(part.plans.length!==1)fail('invalid');first??=part;deadlines.push(part.expiry);plans.push(part.plans[0]);proposals.push(...part.proposals);windows.push(...part.windows.map(row=>({...clone(row),planId:part.plans[0].id})));part.exceptions.forEach(code=>exceptions.add(code));
  }
  composed={...clone(first),plans,proposals,windows,proposalCount:plans.length,expiry:Math.min(...deadlines),routedCount,mealQueryCount,exceptions:[...exceptions]};
 }else{
  const compose=fresh?prepareEasyHotelDrafts:prepareEasyTripDrafts;
  composed=await compose(basicInput,batch,{...rest,signal,now,isCurrent:()=>{guard();return true;},...(freshFuel?{transformBranch,allowMealTimingGroups:true,selectHotelBranches:count=>Array.from({length:Math.min(3,Math.max(count,fuelPool.sources.length+1))},(_,index)=>Math.min(index,count-1))}:{})});guard();
 }
 deadlines.push(composed.expiry);const plans=[];let rejectedRefillCandidateCount=0;
 for(const [index,plan]of composed.plans.entries()){
  guard();let candidate=clone(plan);delete candidate.mode;candidate.energyDraft.joint=true;candidate.journey=projection(candidate,guard());
  if(freshFuel&&fuelDescriptors[index]){
   const finalized=await finalizeEasyFuelBranch(candidate,fuelPool,fuelDescriptors[index],{planFuelPurchases:rest.planFuelPurchases,signal,now,allowNoFeasible:true,isCurrent:()=>{guard();return true;}});guard();
   if(finalized===null){rejectedRefillCandidateCount++;continue;}candidate=clone(finalized);
  }
  const available=itineraryCollectedHotelOptions(records,candidate.snapshot.stops,{now:guard()}),selectors=itineraryPlanSelections(candidate,records,{now:guard()});
  const energyDeadlines=sourceDeadlines(candidate,guard());deadlines.push(...energyDeadlines);
  const expiry=Math.min(candidate.expiry??plan.expiry,...deadlines);
  plans.push(captureItineraryPlan({...candidate,sourceExpiry:expiry,fuelExpiry:expiry,evExpiry:expiry},selectors,available,{id:plan.id,now:guard()}));
 }
 guard();const groups=easyJointComparisonGroups({plans},{now:guard()});if(!freshFuel&&groups.length!==1)fail('changed');
 const expiry=Math.min(...deadlines,...plans.map(plan=>plan.expiry));
 const retained=new Set(plans.map(plan=>plan.id));
 return freeze({...clone(composed),plans:plans.map(plan=>({...clone(plan),expiry})),proposals:freshFuel?composed.proposals.filter(row=>retained.has(row.planId)):composed.proposals,windows:freshFuel?composed.windows.filter(row=>retained.has(row.planId)):composed.windows,proposalCount:plans.length,...(groups.length>1?{comparisonGroups:groups.map(group=>group.map(plan=>plan.id))}:{}),expiry,assessmentMode:'joint',qualifiedEnergyScope:freshFuel?'fresh-reported-fuel-shortlist':'retained-selected-offers',...(freshFuel?{fuelSourceCount:fuelPool.sourceCount,fuelShortlistedCount:fuelPool.sources.length,fuelComparedSourceCount:new Set(fuelDescriptors.filter((row,index)=>row&&retained.has(composed.plans[index].id)).map(row=>row.sourceKey)).size,noRefillCandidateCount:1,rejectedRefillCandidateCount,selectionPolicy:fresh?'balanced-hotel-and-stable-fuel-id-with-meal-distance-shortlist':'stable-fuel-id-with-meal-distance-shortlist',roadCallLimit:9,mealCallLimit:6}:{}),exceptions:composed.exceptions.filter(code=>!['energy-unknown','driving-rules-not-assessed','prepared-energy-not-integrated'].includes(code)).concat(freshFuel?['fuel-shortlist-limited','one-generated-refill-only','no-refill-included',...(rejectedRefillCandidateCount?['refill-candidates-infeasible']:[]),'fuel-access-unverified']:['energy-directory-not-integrated','selected-offers-only']),globalOptimum:false});
}

/** Validate the private issuer's genuine source lifetime before narrowing to
 * earlier local discovery deadlines. Existing full response validation remains
 * authoritative; no result row or price is rewritten.
 * @param {any} raw @param {any} drafts
 */
export function bindEasyJointAssessment(raw,drafts,{now=Date.now()}={}){
 if(!Number.isSafeInteger(now)||drafts?.assessmentMode!=='joint'||!['retained-selected-offers','fresh-reported-fuel-shortlist'].includes(drafts?.qualifiedEnergyScope)||!scopes.includes(drafts.scope)||!Array.isArray(drafts.plans)||drafts.plans.length<1||drafts.plans.length>3||!Number.isSafeInteger(drafts.expiry)||drafts.expiry<=now||drafts.plans.some(plan=>plan?.mode!==undefined||plan.energyDraft?.joint!==true||!Number.isSafeInteger(plan.expiry)||plan.expiry<=now))fail('unavailable');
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
