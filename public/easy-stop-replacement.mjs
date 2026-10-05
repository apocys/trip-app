import {easyJointComparisonGroups,bindEasyJointAssessments,qualifyEasyJointReview,acceptEasyJointReview,cancelEasyJointReview} from './easy-joint-drafts.mjs';
import {overnightHotelChoices,overnightStaySlots,prepareOvernightAlternatives} from './overnight-alternatives.mjs';
import {itineraryPlanSelections,itineraryCollectedHotelOptions,captureItineraryPlan,itineraryComparisonRequest,itineraryComparisonResponseCurrent,itineraryPlanForApply} from './itinerary-comparison-ui.mjs';
import {bindEasyTripAssessment} from './easy-trip-drafts.mjs';
import {overnightRecordChoices} from './overnight-journeys-ui.mjs';
import {assessTripSchedule} from './trip-schedule.mjs';
import {planningOperationError} from './planner-response.mjs';

const opaqueNonce=()=>{const bytes=new Uint8Array(24);globalThis.crypto.getRandomValues(bytes);return globalThis.btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_');};
const clone=structuredClone,key=JSON.stringify,fail=code=>{throw new TypeError(code);};
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const same=(a,b)=>key(a)===key(b);
/** Private, session-only proposed-stop controller. Supplier packets and eventual
 * fuel/EV capabilities remain here, never in the cloned display bundle. A check
 * deliberately resumes the original root; retirement cannot mint a new family.
 * @param {any} context @param {any} dependencies
 */
export function createEasyStopReplacement({input,prepared,bundle,startup,startedAt,energyReviews=new Map()},{beginOperation,beginChoice=null,publishChoice=null,now=Date.now}={}){
 if(typeof beginOperation!=='function'||typeof now!=='function'||!Number.isSafeInteger(startedAt)||!same(startup?.root,{quoteToken:input?.current?.snapshot?.result?.quoteToken,routeId:input?.current?.snapshot?.selectedRouteId}))fail('planning-operation');
 const assessmentGroups=bundle?.assessmentGroups??[{assessment:bundle?.assessment,plans:bundle?.plans}];
 if(!Array.isArray(bundle?.plans)||bundle.plans.length<1||bundle.plans.length>3||!Array.isArray(assessmentGroups)||assessmentGroups.some(group=>!itineraryComparisonResponseCurrent(group.assessment,group.plans,{now:now()})))fail('invalid');
 const joint=bundle.assessmentMode==='joint',privateEnergy=new Map(energyReviews);
 const originalInput=key(input),originalPrepared=key(prepared),originalStartup=key(startup),originalExpiry=bundle?.expiry;
 const originalIds=new Set((input.current.snapshot.stops??[]).map(stop=>stop.id));
 const records=[...(input.hotelRecords??[]),...(prepared.stays?.records??[])];
 const choiceIds=new Map(),choiceCatalog=new Map();
 let retained=bundle,preview=null,version=0,closed=false,review=null,planVersion=0,unresolved=null,reviewExpiry=Infinity;
 function opaqueChoiceId(planId,stopId,sourceKey){const identity=key([planId,stopId,sourceKey]);if(!choiceIds.has(identity))choiceIds.set(identity,globalThis.crypto.randomUUID());return choiceIds.get(identity);}
 function guard({signal=undefined,isCurrent=()=>true,execution=false}={}){
  if(signal?.aborted)fail('cancelled');if(closed||!isCurrent()||key(input)!==originalInput||key(prepared)!==originalPrepared||key(startup)!==originalStartup)fail('changed');
  const time=now();if(!Number.isSafeInteger(time)||time<startedAt||!Number.isSafeInteger(originalExpiry)||time>=originalExpiry||time>=retained.expiry||time>=reviewExpiry)fail('expired');
  if(execution&&!review&&time>=startedAt+90000)throw planningOperationError('PLANNING_DEADLINE');return time;
 }
 function current(plan){const expiry=Math.min(originalExpiry,plan.expiry);return {...plan,sourceExpiry:expiry,...(plan.journey.energy?.fuelPrices?{fuelExpiry:expiry}:{}),...(plan.journey.energy?.evSessions?{evExpiry:expiry}:{}),staySelections:itineraryPlanSelections(plan,records,{now:guard()})};}
 function eligible(plan,stopId){
  const stop=plan.snapshot.stops.find(row=>row.id===stopId);
  if(!stop||stop.kind!=='stay'||stop.reservation!=='planned'||originalIds.has(stopId))return false;
  if(joint?plan.mode!==undefined||plan.energyDraft?.joint!==true||!privateEnergy.has(plan.id):plan.mode!=='roads-stays'||plan.energyDraft?.joint!==false)return false;
  return records.some(record=>overnightStaySlots(current(plan),record.result,record.query,{now:guard(),allowDeclaredZeroFees:joint}).some(row=>row.id===stopId));
 }
 function groups(value){return joint?easyJointComparisonGroups(value,{now:guard()}):[value.plans];}
 function assessments(value){return value.assessmentGroups??[{assessment:value.assessment,plans:value.plans}];}
 function assessmentFor(value,planId){return assessments(value).find(group=>group.plans.some(row=>row.id===planId))?.assessment;}
 function comparisonPacket(value){const rows=groups(value).map(plans=>itineraryComparisonRequest(plans,{now:guard()}));return joint?{comparisons:rows}:{comparison:rows[0]};}
 function assessed(value){return assessments(value).every(group=>itineraryComparisonResponseCurrent(group.assessment,group.plans,{now:now()}));}
 function sourceChoices(plan,stopId){
  const time=guard(),stop=plan.snapshot.stops.find(row=>row.id===stopId),identity=key([plan.id,stopId]);
  const fixed=new Set([plan.snapshot.origin,...plan.snapshot.stops.filter(row=>row.id!==stopId).map(row=>row.point),plan.snapshot.destination].map(point=>key(point.coordinates)));
  if(choiceCatalog.has(identity))return choiceCatalog.get(identity).filter(row=>row.expiry>time&&!fixed.has(key(row.point.coordinates)));
  const options=[];for(const record of records)for(const choice of overnightRecordChoices(record,{now:time})){
   if(choice.checkin!==stop.checkin||choice.checkout!==stop.checkout||!same(choice.party,stop.party)||fixed.has(key(choice.point.coordinates)))continue;
   const previous=options.findIndex(row=>row.key===choice.key);if(previous<0)options.push(choice);else if(!options[previous].price?.complete&&choice.price?.complete)options[previous]=choice;
  }
  const bounded=options.slice(0,12),selected=plan.stays.find(row=>row.stopId===stopId)?.quote,current=options.find(row=>same(row.quote,selected));
  // Retain the selected offer within the same12-option bound, even when its
  // provider ordering is late; future change-back uses this original catalogue.
  if(current&&!bounded.some(row=>row.key===current.key)){bounded.pop();bounded.push(current);}return bounded;
 }
 function choices(planId,stopId){
  try{
   if(unresolved&&(unresolved.planId!==planId||unresolved.stopId!==stopId))return null;
   const plan=retained.plans.find(row=>row.id===planId);if(!plan||!eligible(plan,stopId))return null;
   const stop=plan.snapshot.stops.find(row=>row.id===stopId),selected=plan.stays.find(row=>row.stopId===stopId)?.quote,catalog=sourceChoices(plan,stopId),options=catalog.filter(choice=>!same(choice.quote,selected));if(!options.length)return null;
   const quoted=options.filter(choice=>choice.price?.complete&&choice.price.currency==='EUR'&&Number.isSafeInteger(choice.price.totalCents));
   const cheapest=quoted.length===options.length?[...quoted].sort((a,b)=>a.price.totalCents-b.price.totalCents)[0]?.key:null;
   return freeze({...(unresolved?{preview:clone(unresolved.display),choiceId:unresolved.choiceId,status:'replacementReconcile'}:{}),planId,stopId,currentName:stop.point.label,currentRoom:catalog.find(row=>same(row.quote,selected))?.room??null,checkin:stop.checkin,checkout:stop.checkout,expiry:Math.min(originalExpiry,reviewExpiry,...options.map(row=>row.expiry)),choices:options.map(row=>({id:opaqueChoiceId(planId,stopId,row.key),name:row.name,room:row.room,address:row.address,point:clone(row.point),phone:row.phone,sourceUrl:row.sourceUrl,price:clone(row.price),recommended:row.key===cheapest}))});
  }catch{return null;}
 }
 async function check({planId,stopId,choiceId},{signal=undefined,isCurrent=()=>true,onStage=(_stage)=>{}}={}){
  if(unresolved)fail('reconciliation-needed');preview=null;const generation=++version;guard({signal,isCurrent,execution:true});
  const plan=retained.plans.find(row=>row.id===planId),display=choices(planId,stopId),selected=display?.choices.find(row=>row.id===choiceId);
  if(!plan||!selected||!eligible(plan,stopId))fail('invalid');
  const source=records.flatMap(record=>overnightHotelChoices(record.result,record.query,{now:guard()})).find(row=>choiceIds.get(key([planId,stopId,row.key]))===choiceId&&same(row.point,selected.point));if(!source)fail('expired');
  const before=retained,identity=key(before),valid=()=>{guard({signal,isCurrent,execution:true});if(version!==generation||retained!==before||key(before)!==identity)fail('changed');return true;};
  let operation,ack={};
  try{
   onStage('starting');operation=review?await beginChoice({version:2,review,planId,stopId,choiceId,planVersion,attemptId:opaqueNonce()},{signal}):await beginOperation(clone(startup),{signal});valid();operation.throwIfStopped();
   const dispatch=async(path,body,stage)=>{valid();operation.throwIfStopped();onStage(stage);const response=await operation.request(path,body,{signal:operation.signal});valid();operation.throwIfStopped();return response;};
   const plans=await prepareOvernightAlternatives(current(plan),{stopId,choices:[source],hotelRecords:records},{route:body=>dispatch('/api/route',body,'route'),signal:operation.signal,now,isCurrent:valid,allowDeclaredZeroFees:joint});valid();
   let replacement=freeze({...clone(plans[0]),id:plan.id,expiry:Math.min(plans[0].expiry,plan.expiry,originalExpiry)});
   assertPreserved(plan,replacement,stopId);let qualifiedResult=null;
   if(joint){qualifiedResult=await qualifyEasyJointReview(privateEnergy.get(planId),replacement,{stopId,choice:source},{signal:operation.signal,now,isCurrent:valid,planFuelPurchases:body=>dispatch('/api/fuel-purchase-plan',body,'energy'),evArrival:body=>dispatch('/api/ev/arrival-preview',body,'energy'),sessionEstimates:body=>dispatch('/api/ev/session-estimates',body,'energy')});valid();replacement=captureItineraryPlan(qualifiedResult,itineraryPlanSelections(qualifiedResult,records,{now:guard()}),itineraryCollectedHotelOptions(records,qualifiedResult.snapshot.stops,{now:guard()}),{id:plan.id,now:guard()});}

   const timing=assessTripSchedule(replacement.snapshot.result.routes.find(row=>row.id===replacement.snapshot.selectedRouteId),replacement.snapshot.stops,replacement.schedule,{departureDate:replacement.settings.departureDate});
   if(timing.status!=='estimated'||!timing.destinationInstant||timing.issues.length)fail('timing-needed');
   const next={...before,proposals:(before.proposals??[]).map(row=>row.planId!==planId?row:{...clone(row),hotelChoices:(row.hotelChoices??[]).map(choice=>choice.stopId!==stopId?choice:{...choice,hotelId:source.hotelId,offerId:source.offerId,point:clone(source.point),name:source.name,room:source.room})}),plans:before.plans.map(row=>row.id===planId?replacement:row),expiry:Math.min(before.expiry,replacement.expiry)};
   const freshAssessments=[];for(const plans of groups(next)){freshAssessments.push(await dispatch('/api/itinerary-comparison',itineraryComparisonRequest(plans,{now:guard()}),'comparison'));valid();}
   const bound=joint?bindEasyJointAssessments(freshAssessments,next,{now:guard()}):bindEasyTripAssessment(freshAssessments[0],next,{now:guard()}),afterAssessment=assessmentFor({...next,...bound},planId),beforeAssessment=assessmentFor(before,planId);
   const row=afterAssessment.plans.find(row=>row.candidateId===planId),old=beforeAssessment.plans.find(row=>row.candidateId===planId);
   if(!row||row.budgetStatus==='exceeded'||!joint&&replacement.snapshot.meals?.meals?.length&&row.mealsEligible!==true)fail('meal-policy');
   if(joint){const checkedGroup=assessments({...next,...bound}).find(group=>group.plans.some(candidate=>candidate.id===planId));try{itineraryPlanForApply(replacement,checkedGroup.assessment,checkedGroup.plans,{planId:row.planId,now:guard()});}catch{fail('meal-policy');}}
   const beforeQuotes=beforeAssessment.candidateContexts.find(context=>context.candidateId===planId)?.stayQuotes,afterQuotes=afterAssessment.candidateContexts.find(context=>context.candidateId===planId)?.stayQuotes;
   const oldQuote=beforeQuotes?.find(quote=>quote.stopId===stopId),newQuote=afterQuotes?.find(quote=>quote.stopId===stopId),unchangedQuotes=beforeQuotes?.filter(quote=>quote.stopId!==stopId).every(quote=>same(quote,afterQuotes?.find(row=>row.stopId===quote.stopId)));
   let knownCashDeltaCents=unchangedQuotes&&oldQuote?.status==='ready'&&newQuote?.status==='ready'&&oldQuote.currency==='EUR'&&newQuote.currency==='EUR'?newQuote.priceCents-oldQuote.priceCents:null;
   if(joint){const beforeContext=beforeAssessment.candidateContexts.find(context=>context.candidateId===planId),afterContext=afterAssessment.candidateContexts.find(context=>context.candidateId===planId),energySum=context=>{const fuel=context?.fuelPrices??[],ev=context?.evSessions??[];if(fuel.some(row=>row.status!=='estimated'||!Number.isSafeInteger(row.pumpCostCents))||ev.some(row=>row.status!=='estimated'||!Number.isSafeInteger(row.sessionCents)))return null;return fuel.reduce((sum,row)=>sum+row.pumpCostCents,0)+ev.reduce((sum,row)=>sum+row.sessionCents,0);},a=energySum(beforeContext),b=energySum(afterContext);knownCashDeltaCents=knownCashDeltaCents!==null&&a!==null&&b!==null?knownCashDeltaCents+b-a:null;}
   const token=globalThis.crypto.randomUUID(),updated=freeze({...next,...bound});
   const publication=review?await operation.request('/api/planning-reviews/prepare',{version:2,...comparisonPacket(updated)},{signal:operation.signal}):null;valid();
   preview={token,planId,stopId,choiceId,before,updated,expiry:updated.expiry,publication,qualifiedResult,display:null};valid();
   const shown=freeze({token,planId,stopId,beforeName:plan.snapshot.stops.find(row=>row.id===stopId).point.label,afterName:selected.name,beforeRoom:display.currentRoom,afterRoom:selected.room,address:selected.address,checkin:selected.checkin??display.checkin,checkout:display.checkout,knownCashDeltaCents,elapsedDeltaSeconds:Number.isSafeInteger(old?.elapsedSeconds)&&Number.isSafeInteger(row.elapsedSeconds)?row.elapsedSeconds-old.elapsedSeconds:null,expiry:updated.expiry});preview.display=shown;if(publication)ack={version:2,preview:publication.preview};return shown;
  }catch(error){preview=null;throw error;}finally{await operation?.dispose?.(ack);}
 }
 function use(token,{signal=undefined,isCurrent=()=>true,validate=(_bundle)=>true}={}){
  guard({signal,isCurrent});const value=unresolved??preview;if(!value||value.token!==token||value.before!==retained||value.expiry<=now()||!assessed(value.updated))fail('changed');
  const display=clone(value.updated);if(validate(display)!==true)fail('changed');guard({signal,isCurrent});
  const finish=()=>{guard({signal,isCurrent});if((unresolved??preview)!==value)fail('changed');if(value.qualifiedResult)acceptEasyJointReview(privateEnergy.get(value.planId),value.qualifiedResult);retained=value.updated;preview=null;unresolved=null;version++;return display;};if(!review)return finish();
  const packet={version:2,review,preview:value.publication.preview,planVersion};const recovering=unresolved===value;unresolved=value;
  // An interrupted response leaves publication unknown. Only a deliberate Use
  // reconciles the exact retained nonce; no timer, new root or supplier retry.
  return (async()=>{try{let result;if(recovering){result=await publishChoice(packet,{path:'/api/planning-reviews/reconcile',signal});guard({signal,isCurrent});if(result.status==='pending')result=await publishChoice(packet,{signal});else if(result.status!=='published')fail('changed');}else result=await publishChoice(packet,{signal});
   if(result.planVersion!==planVersion+1)fail('changed');const completed=finish();planVersion=result.planVersion;return completed;
  }catch(error){if(!closed){unresolved=value;preview=value;}throw error;}})();
 }
 function discardPreview(){const value=preview;preview=null;version++;if(unresolved)return;if(value?.qualifiedResult)cancelEasyJointReview(privateEnergy.get(value.planId));if(review&&value?.publication)void publishChoice({version:2,review,preview:value.publication.preview,planVersion},{path:'/api/planning-reviews/discard'}).catch(()=>{});}
 return {choices,check,use,async register(request){
  if(!startup.binding.originalStops||typeof beginChoice!=='function'||typeof publishChoice!=='function')fail('planning-operation');const registered=[];
  for(const plan of retained.plans)for(const stop of plan.snapshot.stops){if(!eligible(plan,stop.id))continue;const rows=sourceChoices(plan,stop.id);choiceCatalog.set(key([plan.id,stop.id]),freeze(rows));for(const choice of rows){
   const source=records.flatMap(record=>overnightHotelChoices(record.result,record.query,{now:guard()})).find(row=>row.key===choice.key&&same(row.point,choice.point));if(!source)fail('expired');
   registered.push({id:opaqueChoiceId(plan.id,stop.id,source.key),planId:plan.id,stopId:stop.id,quote:{...source.quote,point:clone(source.point),checkin:source.checkin,checkout:source.checkout,party:clone(source.party)}});
  }}
  const result=await request('/api/planning-reviews/register',{version:2,...comparisonPacket(retained),choices:registered});guard();
  const expiry=Date.parse(result?.expiresAt);if(result?.version!==2||! /^[A-Za-z0-9_-]{32}$/.test(result.review??'')||result.planVersion!==0||!Number.isFinite(expiry)||expiry<=now()||expiry>Math.min(retained.expiry,originalExpiry))fail('planning-operation');review=result.review;reviewExpiry=expiry;
 },cancel:discardPreview,dispose(){discardPreview();closed=true;choiceIds.clear();choiceCatalog.clear();for(const proof of privateEnergy.values())cancelEasyJointReview(proof);privateEnergy.clear();retained=null;}};
}
function assertPreserved(before,after,stopId){
 if(!same(before.settings,after.settings)||!same(before.schedule,after.schedule)||!same(before.expenses,after.expenses)||!same(before.snapshot.meals,after.snapshot.meals)||before.snapshot.stops.length!==after.snapshot.stops.length)fail('changed');
 for(let index=0;index<before.snapshot.stops.length;index++){
  const a=before.snapshot.stops[index],b=after.snapshot.stops[index];if(a.id!==stopId){if(!same(a,b)||!same(before.energyDraft.stops[index],after.energyDraft.stops[index]))fail('changed');}
  else{
   const stable=row=>Object.fromEntries(Object.entries(row).filter(([field])=>!['point','phone','sourceUrl'].includes(field)));
   const declaration=row=>Object.fromEntries(Object.entries(row).filter(([field])=>!['pointIdentity','pointVersion'].includes(field)));
   if(!same(stable(a),stable(b))||!same(declaration(before.energyDraft.stops[index]),declaration(after.energyDraft.stops[index])))fail('changed');
  }
 }
 for(const stay of before.stays)if(stay.stopId!==stopId&&!same(stay,after.stays.find(row=>row.stopId===stay.stopId)))fail('changed');
}
