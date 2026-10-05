import {retainedEnergySourceGuard,assertEnergyPublishedBaseline,retainedEnergyHotelChoices,assertEnergyHotelChange,energyReviewActionGuard} from './easy-energy-review.mjs';
import {prepareEnergySources} from './energy-source-preparation.mjs';
import {retainFuelEnergyResults,fuelEnergySourceExpiry,fuelEnergySourceKey,fuelEnergyDraftExpiry} from './fuel-energy.mjs';
import {prepareFuelJourneys,validatedFuelSplit,minimumFuelPurchase} from './fuel-journeys.mjs';
import {journeyRequestFromDraft,declaredJourneyActivity,parseEnergyDecimal} from './energy-plan-ui.mjs';
import {projectItineraryJourney} from './itinerary-comparison-ui.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {roadPositionAtLegTime} from '../shared/road-stops.mjs';
import {geometry,nearest,angle,vector,R} from '../shared/road-sphere.mjs';
import {normalizeTripMeals,emptyTripMeals} from './trip-meals.mjs';

const clone=structuredClone,key=value=>JSON.stringify(value),fail=code=>{throw new TypeError(code);};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(name=>[name,canonical(value[name])])):value;
const same=(a,b)=>key(canonical(a))===key(canonical(b));
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(field=>typeof field==='string'&&fields.includes(field));
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const pools=new WeakMap(),branches=new WeakMap(),guardOrigins=new WeakMap(),finalizedResults=new WeakMap(),reviews=new WeakMap(),qualifiedReviews=new WeakMap();
const decimal=value=>{const whole=Math.floor(value/1000),fraction=String(value%1000).padStart(3,'0').replace(/0+$/,'');return String(whole)+(fraction?'.'+fraction:'');};
function meals(current){
 const fromSnapshot=Object.hasOwn(current.snapshot,'meals')?normalizeTripMeals(current.snapshot.meals,current.snapshot.stops):null,fromContext=Object.hasOwn(current.journey.context,'meals')?normalizeTripMeals(current.journey.context.meals,current.snapshot.stops):null;
 if(fromSnapshot&&fromContext&&key(fromSnapshot)!==key(fromContext))fail('changed');return fromSnapshot??fromContext??emptyTripMeals();
}
function project(current,now){
 const journey=journeyRequestFromDraft(current.snapshot,current.settings.vehicle.kind,current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now});journey.energy.routeIds=[current.snapshot.selectedRouteId];
 const notes=meals(current);if(Object.hasOwn(current.journey.context,'meals'))journey.context.meals=clone(notes);return journey;
}
function declarationFor(value,kind){
 if(!exact(value,['fuelGrade','compatible','serviceMinutes','breakMinutes','extraCost'])||value.compatible!==true||!(kind==='diesel'?value.fuelGrade==='Gazole':kind==='petrol'&&['E10','E85','SP95','SP98'].includes(value.fuelGrade))||!Number.isSafeInteger(value.serviceMinutes)||value.serviceMinutes<0||value.serviceMinutes>60||!Number.isSafeInteger(value.breakMinutes)||value.breakMinutes<0||value.breakMinutes>1440||typeof value.extraCost!=='string'||value.extraCost.trim()!==''&&parseEnergyDecimal(value.extraCost,2,1000000000)===null)fail('fuel-declaration');
 return clone(value);
}
function joint(current,now){
 if(current?.mode!==undefined||current?.energyDraft?.joint!==true||!['petrol','diesel'].includes(current.settings?.vehicle?.kind)||current.energyDraft.mode!=='equal-inventory'||!Array.isArray(current.energyDraft.stops)||current.energyDraft.stops.some(row=>!Array.isArray(row.offers)||row.offers.length))fail('fuel-unsupported');
 const stops=current.snapshot?.stops;if(!Array.isArray(stops)||stops.length>7)fail('fuel-limit');
 const activities=declaredJourneyActivity(current.energyDraft,stops);if(activities.length!==stops.length||activities.some(row=>row.seconds===null||current.schedule?.stops?.find(stop=>stop.stopId===row.stopId)?.activitySeconds!==row.seconds))fail('timing-needed');
 const projected=project(current,now);
 if(key(projectItineraryJourney(projected))!==key(projectItineraryJourney(current.journey)))fail('changed');return projected;
}
function poolProof(pool,time){const proof=pools.get(pool);if(!proof)fail('fuel-source');proof.guard(time);return proof;}
function globals(current){const draft=clone(current.energyDraft);delete draft.stops;const point=value=>({label:value.label,coordinates:value.coordinates});return {draft,settings:current.settings,origin:point(current.snapshot.origin),destination:point(current.snapshot.destination),timeZone:current.schedule.timeZone,departureTime:current.schedule.departureTime};}
function retainedStops(current,original){
 for(const stop of original.snapshot.stops)if(!same(current.snapshot.stops.find(row=>row.id===stop.id),stop)||!same(current.energyDraft.stops.find(row=>row.id===stop.id),original.energyDraft.stops.find(row=>row.id===stop.id))||!same(current.schedule.stops.find(row=>row.stopId===stop.id),original.schedule.stops.find(row=>row.stopId===stop.id)))fail('changed');
 const retained=meals(current);if(meals(original).meals.some(row=>key(retained.meals.find(note=>note.stopId===row.stopId))!==key(row)))fail('changed');
}
function createGuard(input,prepared,deadlines,start,now,signal,isCurrent){
 const identity=key(input),preparedIdentity=key(prepared);
 const guard=(time=now())=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(input)!==identity||key(prepared)!==preparedIdentity)fail('changed');if(!Number.isSafeInteger(time)||time<start||deadlines.some(value=>!Number.isSafeInteger(value)||value<=time))fail('expired');return time;};
 guardOrigins.set(guard,{input,prepared,identity,preparedIdentity,deadlines,start,now});return guard;
}
/** Revalidate an already captured private corridor packet. No source query, price
 * ranking, compatibility inference or directory-to-purchase conversion occurs.
 * @param {any} input @param {any} prepared @param {any} dependencies
 */
export async function prepareEasyFuelSources(input,prepared,{now=Date.now,signal,isCurrent=()=>true}={}){
 if(typeof now!=='function'||typeof isCurrent!=='function')fail('invalid');
 const captured=clone(input),batch=clone(prepared),start=now(),current=captured?.current,kind=current?.settings?.vehicle?.kind;
 const declaration=declarationFor(batch?.fuelDeclaration,kind);joint(current,start);
 const road=liveHotelRoadContext(current.snapshot,{now:start});if(!road||batch.energy?.status!=='ready'||!batch.energy.results)fail('fuel-source');
 const deadlines=[road.expiry,instant(current.sourceExpiry??current.expiry),instant(batch.expiry),instant(batch.energy.expiry)];
 for(const component of [batch.stays,batch.meals])if(component?.expiry!==undefined&&component.expiry!==null)deadlines.push(instant(component.expiry));
 const guard=createGuard(input,prepared,deadlines,start,now,signal,isCurrent);guard();
 const sourceInput=captured.sourceInput??{snapshot:current.snapshot,kind,fuelGrade:declaration.fuelGrade};
 if(key(sourceInput.snapshot)!==key(current.snapshot)||sourceInput.kind!==kind||sourceInput.fuelGrade!==declaration.fuelGrade)fail('changed');
 const checked=await prepareEnergySources(sourceInput,{request:async()=>clone(batch.energy.results),signal,now,isCurrent:()=>{guard();return true;}});guard();
 if(checked.status!=='ready'||checked.candidateCount<1)fail('fuel-source');deadlines.push(checked.expiry);
 const records=retainFuelEnergyResults([],checked.results,{now:guard()});if(records.length!==1)fail('fuel-source');const record=records[0];
 deadlines.push(record.expiry,...record.sources.map(source=>fuelEnergySourceExpiry(source,{now:guard()})));guard();
 const fixed=new Set([current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination].map(point=>key(point.coordinates))),sources=[];
 for(const source of [...record.sources].sort((a,b)=>a.stationId.localeCompare(b.stationId)||fuelEnergySourceKey(a).localeCompare(fuelEnergySourceKey(b))))if(!fixed.has(key(source.point.coordinates))&&!sources.some(row=>key(row.point.coordinates)===key(source.point.coordinates)))sources.push(clone(source));
 if(!sources.length)fail('fuel-source');
 const pool=freeze({record:clone(record),sources:sources.slice(0,3),expiry:Math.min(...deadlines),declaration,sourceCount:record.sources.length,scope:'reported-source-shortlist',coverage:'limited'});pools.set(pool,{guard,current:clone(current)});guard();return pool;
}
function insertionLeg(current,source){
 const route=current.snapshot.result.routes.find(row=>row.id===current.snapshot.selectedRouteId),points=[current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination];
 if(!route||!Array.isArray(route.legs)||route.legs.length!==points.length-1)fail('fuel-guidance');let chosen=null;
 for(const [index,leg]of route.legs.entries()){
  const start=roadPositionAtLegTime(route,{legIndex:index,elapsedSeconds:0}),end=roadPositionAtLegTime(route,{legIndex:index,elapsedSeconds:leg.durationSeconds});
  if(!start||!end||angle(vector(start.coordinates),vector(points[index].coordinates))*R>5||angle(vector(end.coordinates),vector(points[index+1].coordinates))*R>5)fail('fuel-guidance');
  const values=route.guidance.steps.filter(step=>step.legIndex===index).flatMap(step=>step.geometry.coordinates);let road;try{road=geometry(values);}catch{if(leg.distanceMeters===0&&leg.durationSeconds===0)continue;fail('fuel-guidance');}
  const position=nearest(source.point.coordinates,road);if(!chosen||position.distanceFromRouteMeters<chosen.distance-1e-6)chosen={index,distance:position.distanceFromRouteMeters};
 }
 if(!chosen)fail('fuel-guidance');return chosen.index;
}
/** Insert one source-bound station using a transient 1mL geometry seed. The seed
 * is never an assessed purchase or a publishable complete trip.
 * @param {any} current @param {any} pool @param {any} dependencies
 */
export async function prepareEasyFuelBranch(current,pool,{sourceIndex=0,hotelOptions=[],route,signal,now=Date.now,isCurrent=()=>true,wait}={}){
 if(typeof now!=='function'||typeof isCurrent!=='function'||typeof route!=='function'||!Number.isSafeInteger(sourceIndex)||sourceIndex<0||sourceIndex>=pool?.sources?.length)fail('invalid');
 const captured=clone(current),identity=key(current),start=now(),proof=poolProof(pool,start);joint(captured,start);
 if(key(globals(captured))!==key(globals(proof.current)))fail('changed');retainedStops(captured,proof.current);
 const source=pool.sources[sourceIndex],index=insertionLeg(captured,source),declaration=pool.declaration;
 const guard=()=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity)fail('changed');const time=now();poolProof(pool,time);if(time<start)fail('expired');return time;};guard();
 if(!Array.isArray(hotelOptions)||hotelOptions.length>864)fail('invalid');
 // Two collectors can retain the same ticket. Collapse only identical complete
 // option descriptors; conflicting quote, point, name or deadline data remains.
 const options=hotelOptions.filter((option,index)=>hotelOptions.findIndex(other=>same(other,option))===index);
 const batch={fuelRecord:clone(pool.record),stationIds:[source.stationId],insertionAfterStop:index===0?null:captured.snapshot.stops[index-1].id,serviceMinutes:declaration.serviceMinutes,breakMinutes:declaration.breakMinutes,compatible:true,extraCostCents:declaration.extraCost.trim()===''?null:parseEnergyDecimal(declaration.extraCost,2,1000000000),purchaseMode:'finite-declared',purchaseMilliUnits:1,hotelOptions:clone(options),existingPlans:[]};
 const geometryCurrent=clone(captured),explicitMeals=Object.hasOwn(captured.journey.context,'meals');
 // The legacy geometry projector has no meal argument. Keep validated meal
 // authority on its detached snapshot and restore the explicit sidecar below.
 if(explicitMeals){geometryCurrent.snapshot.meals=clone(meals(captured));delete geometryCurrent.journey.context.meals;}
 const plans=await prepareFuelJourneys(geometryCurrent,batch,{route,signal,now,wait,isCurrent:()=>{guard();return true;}});guard();if(plans.length!==1)fail('unavailable');
 const plan=clone(plans[0]),added=plan.snapshot.stops.filter(stop=>!captured.snapshot.stops.some(row=>row.id===stop.id));if(added.length!==1)fail('unavailable');const stopId=added[0].id,row=plan.energyDraft.stops.find(row=>row.id===stopId);row.cost='';
 if(explicitMeals)plan.journey.context.meals=clone(meals(captured));plan.journey=project(plan,guard());plan.expiry=Math.min(plan.expiry,pool.expiry);
 const descriptor=freeze({plan,stopId,sourceKey:fuelEnergySourceKey(source)});branches.set(descriptor,{pool,source:clone(source),base:captured,seed:clone(row),expiry:plan.expiry,guard});return descriptor;
}
/** Resize only the generated station against the final hotel+meal route using
 * genuine private prices and independent integer replay of the full split.
 * @param {any} current @param {any} pool @param {any} descriptor @param {any} dependencies
 */
export async function finalizeEasyFuelBranch(current,pool,descriptor,{planFuelPurchases,now=Date.now,signal,isCurrent=()=>true,allowNoFeasible=false}={}){
 if(typeof allowNoFeasible!=='boolean')fail('invalid');
 if(typeof planFuelPurchases!=='function'||typeof now!=='function'||typeof isCurrent!=='function')fail('invalid');
 const proof=branches.get(descriptor);if(!proof||proof.pool!==pool)fail('fuel-source');const captured=clone(current),identity=key(current),start=now();poolProof(pool,start);proof.guard();
 if(captured.mode!==undefined||captured.energyDraft?.joint!==true||key(globals(captured))!==key(globals(proof.base)))fail('changed');retainedStops(captured,proof.base);
 if(!same(captured.stays,descriptor.plan.stays)||!same(captured.expenses,descriptor.plan.expenses))fail('changed');
 const generated=captured.energyDraft.stops.find(row=>row.id===descriptor.stopId),seedStop=descriptor.plan.snapshot.stops.find(row=>row.id===descriptor.stopId);
 if(!generated||key(generated)!==key(proof.seed)||key(captured.snapshot.stops.find(row=>row.id===descriptor.stopId))!==key(seedStop)||key(captured.schedule.stops.find(row=>row.stopId===descriptor.stopId))!==key(descriptor.plan.schedule.stops.find(row=>row.stopId===descriptor.stopId))||captured.energyDraft.stops.some(row=>row.id!==descriptor.stopId&&row.offers.length))fail('changed');
 const deadlines=[pool.expiry,proof.expiry,instant(captured.expiry??captured.sourceExpiry),instant(captured.snapshot.result.quoteExpiresAt),instant(captured.snapshot.result.fetchedAt)+900000];
 if(Object.hasOwn(captured,'sourceExpiry'))deadlines.push(instant(captured.sourceExpiry));
 const guard=()=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity)fail('changed');const time=now();poolProof(pool,time);proof.guard();if(!Number.isSafeInteger(time)||time<start||deadlines.some(value=>!Number.isSafeInteger(value)||value<=time))fail('expired');return time;};guard();
 generated.offers[0].quantity='0.001';
 const journey=project(captured,guard()),request=clone(journey.energy),index=captured.snapshot.stops.findIndex(row=>row.id===descriptor.stopId),road=captured.snapshot.result.routes.find(row=>row.id===captured.snapshot.selectedRouteId);let response;
 if(key(projectItineraryJourney(journey))!==key(projectItineraryJourney(current.journey)))fail('changed');
 try{response=await planFuelPurchases(clone(request),{signal});}catch(error){guard();throw error;}guard();
 const issuerDeadline=Math.min(instant(captured.snapshot.result.quoteExpiresAt),instant(captured.snapshot.result.fetchedAt)+900000,fuelEnergySourceExpiry(proof.source,{now:guard()}));
 let split;
 try{split=validatedFuelSplit(response,request,road.legs,[index],[proof.source],issuerDeadline,guard());}
 catch(error){
  // Only an exactly validated private negative, independently confirmed on the
  // final road, may remove a station branch. Transport failures stay atomic.
  if(!allowNoFeasible||!(error instanceof TypeError)||error.message!=='noFeasible')throw error;
  guard();let reason;
  try{minimumFuelPurchase({vehicle:request.vehicle,terminal:request.terminal,legs:road.legs,stationStopIndex:index});}catch(value){reason=value?.message;}
  if(!['notNeeded','unreachable','headroom'].includes(reason))fail('unavailable');guard();return null;
 }
 generated.offers[0].quantity=decimal(split.quantities[0]);captured.journey=project(captured,guard());captured.expiry=Math.min(...deadlines,split.expiry);captured.sourceExpiry=captured.expiry;captured.fuelExpiry=Math.min(captured.expiry,fuelEnergyDraftExpiry(captured.energyDraft,{now:guard()}));guard();
 const result=freeze(captured);finalizedResults.set(result,{pool,descriptor,guard});return result;
}

/** Retain actual generation provenance before original transport retirement.
 * @param {any} finalized @param {any} pool @param {any} descriptor @param {any} options
 */
export function retainEasyFuelReview(finalized,pool,descriptor,{published=finalized,choices=[]}={}){
 const result=finalizedResults.get(finalized),proof=branches.get(descriptor),source=pools.get(pool);if(!result||result.pool!==pool||result.descriptor!==descriptor||!proof||proof.pool!==pool||!source)fail('fuel-source');result.guard();proof.guard();poolProof(pool,result.guard());assertEnergyPublishedBaseline(finalized,published);
 const guard=retainedEnergySourceGuard(guardOrigins.get(source.guard),Math.min(finalized.expiry,published.expiry,proof.expiry,pool.expiry));guard();
 const handle=Object.freeze({});reviews.set(handle,{pool,proof,baseline:clone(published),ownedId:descriptor.stopId,catalog:retainedEnergyHotelChoices(published,choices,source.current),guard,version:0,action:0});return handle;
}
/** Requalify an owned refill on the final changed hotel road, retaining all fixed
 * meals/stays and the original source deadline. Never revive old guard closures.
 * @param {any} handle @param {any} current @param {any} selection @param {any} dependencies
 */
export async function qualifyEasyFuelReview(handle,current,{stopId,choice},{planFuelPurchases,now=Date.now,signal,isCurrent=()=>true}={}){
 const review=reviews.get(handle);if(!review)fail('fuel-source');const action=++review.action,guard=energyReviewActionGuard(current,{signal,isCurrent:()=>action===review.action&&isCurrent()},review.guard,now);guard();assertEnergyHotelChange(review.baseline,current,stopId,choice,review.catalog);if(choice.expiry<=guard())fail('expired');
 if(!same(projectItineraryJourney(project(current,guard())),projectItineraryJourney(current.journey)))fail('changed');
 const base=clone(current),seed=clone(review.proof.seed),ownedId=review.ownedId;
 if(!ownedId)fail('fuel-source');base.energyDraft.stops=base.energyDraft.stops.map(row=>row.id===ownedId?seed:row);base.journey=project(base,guard());base.expiry=Math.min(current.expiry,review.baseline.expiry,choice.expiry);base.sourceExpiry=base.expiry;
 const pool=freeze(clone(review.pool));pools.set(pool,{guard,current:clone(base)});
 const descriptor=freeze({plan:clone(base),stopId:ownedId,sourceKey:fuelEnergySourceKey(review.proof.source)});branches.set(descriptor,{pool,source:clone(review.proof.source),base:clone(base),seed,expiry:base.expiry,guard});
 const result=await finalizeEasyFuelBranch(base,pool,descriptor,{planFuelPurchases,now,signal,isCurrent:()=>{guard();return true;}});guard();if(!result)fail('unavailable');qualifiedReviews.set(result,{handle,version:review.version,action});return result;
}
/** Called only after acknowledged/reconciled server Use. Clones carry no proof.
 * @param {any} handle @param {any} result
 */
export function acceptEasyFuelReview(handle,result){const review=reviews.get(handle),proof=qualifiedReviews.get(result);if(!review||proof?.handle!==handle)fail('fuel-source');review.guard();if(proof.version!==review.version||proof.action!==review.action)fail('changed');review.baseline=clone(result);review.version++;}

/** Discard private preview authority, preserving the source-fresh baseline. */
export function cancelEasyFuelReview(handle){const review=reviews.get(handle);if(!review)fail('fuel-source');review.action++;}
