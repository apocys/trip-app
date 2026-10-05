import {getMealPreparationContext,MAX_MEAL_SOURCE_WINDOWS} from './meal-source-preparation.mjs';
import {mealRoadContext,mealCorridorReplyValid} from './meal-road-search.mjs';
import {restaurantBreakCandidate} from './restaurant-search.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {validateOvernightRoad} from './overnight-alternatives.mjs';
import {captureItineraryPlan,itineraryCollectedHotelOptions,projectRoadsStaysJourney,itineraryCompatibilityKey,itineraryComparisonResponseCurrent,retainItineraryHotelQuotes} from './itinerary-comparison-ui.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {scheduleForStops,assessTripSchedule} from './trip-schedule.mjs';
import {normalizeTripMeals,emptyTripMeals,mealIntentFromArea,addStayDining,reviewStayDiningDeclarations} from './trip-meals.mjs';

const clone=structuredClone,key=value=>JSON.stringify(value),same=(a,b)=>key(a)===key(b),fail=code=>{throw new TypeError(code);};
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const routePoint=point=>({label:point.label,coordinates:clone(point.coordinates)});
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const dateAt=(value,timeZone)=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.parse(value));
const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
 if(signal?.aborted){reject(new TypeError('cancelled'));return;}
 const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new TypeError('cancelled'));};
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});
});
function blankDraft(stop,version){return {id:stop.id,pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:key(stop.point),pointVersion:version,stopKind:'break'};}
function timetableFor(snapshot,schedule,departureDate){
 const timetable=assessTripSchedule(snapshot.result.routes.find(row=>row.id===snapshot.selectedRouteId),snapshot.stops,schedule,{departureDate});
 if(timetable.status!=='estimated'||!timetable.destinationInstant)fail('timing-needed');
 return timetable;
}

function retainedStays(current,areas,road,now){
 if(areas.roadIdentity!==road.identity||!Number.isSafeInteger(areas.expiry)||areas.expiry<=now||areas.expiry>road.expiry||areas.anchors.length>2)fail('missing-stays');
 const stays=normalizeTripStops(current.snapshot.stops).filter(stop=>stop.kind==='stay');if(stays.length>2)fail('limit');
 let previous=current.settings.departureDate;
 for(const stop of stays){
  if(!stop.checkin||!stop.checkout||stop.checkin<previous||!same(stop.party,current.settings.party))fail('timing-needed');
  previous=stop.checkout;
 }
 const tokens=new Set();
 for(const [index,anchor] of areas.anchors.entries()){
  if(anchor?.kind!=='overnight-anchor'||anchor.day!==index+1||!/^[A-Za-z0-9_-]{32}$/.test(anchor.anchorToken??'')||tokens.has(anchor.anchorToken)||typeof anchor.checkin!=='string'||typeof anchor.checkout!=='string'||Date.parse(anchor.checkout)-Date.parse(anchor.checkin)!==86400000||index===0&&anchor.checkin!==current.settings.departureDate||index>0&&areas.anchors[index-1].checkout!==anchor.checkin)fail('missing-stays');
  tokens.add(anchor.anchorToken);const expiry=instant(anchor.anchorExpiresAt);
  if(!Number.isSafeInteger(expiry)||expiry<=now||expiry>areas.expiry)fail('expired');
  if(stays.filter(stop=>stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout).length!==1)fail('missing-stays');
 }
 return stays;
}
function hotelRecordsFor(records,current,now){
 const needed=new Set((Array.isArray(current.stays)?current.stays:[]).filter(row=>row?.quote&&current.staySelections?.[row.stopId]!=='').map(row=>row.quote.quoteToken));
 for(const selection of Object.values(current.staySelections??{})){try{const parsed=JSON.parse(selection);if(Array.isArray(parsed)&&typeof parsed[0]==='string')needed.add(parsed[0]);}catch{/* The exact selector validator rejects malformed selections below. */}}
 if(!Array.isArray(records)||records.length>48)fail('invalid');const merged=new Map();
 const stable=record=>({query:record.query,result:{...record.result,quoteExpiresAt:null,roadExpiresAt:null,detailExpiresAt:null,hotels:record.result.hotels.map(hotel=>({...hotel,pointExpiresAt:null}))}});
 for(const raw of records){
  if(!needed.has(raw?.result?.quoteToken))continue;
  if(!Number.isSafeInteger(raw?.expiry)||raw.expiry<=now)fail('expired');
  const normalized=retainItineraryHotelQuotes([],raw.result,raw.query,{now})[0];if(!normalized)fail('expired');
  const declared=['roadExpiresAt','detailExpiresAt'].filter(field=>raw.result[field]!==undefined).map(field=>instant(raw.result[field]));
  if(declared.some(expiry=>!Number.isSafeInteger(expiry)||expiry<=now))fail('expired');
  normalized.expiry=Math.min(normalized.expiry,raw.expiry,...declared);normalized.result.quoteExpiresAt=new Date(normalized.expiry).toISOString();
  const existing=merged.get(normalized.result.quoteToken);
  if(existing){
   if(!same(stable(existing),stable(normalized)))fail('invalid');
   existing.expiry=Math.min(existing.expiry,normalized.expiry);existing.result.quoteExpiresAt=new Date(existing.expiry).toISOString();
   for(const field of ['roadExpiresAt','detailExpiresAt'])if(existing.result[field]!==undefined||normalized.result[field]!==undefined)existing.result[field]=new Date(Math.min(instant(existing.result[field]??Infinity),instant(normalized.result[field]??Infinity))).toISOString();
   existing.result.hotels.forEach((hotel,index)=>{hotel.pointExpiresAt=new Date(Math.min(instant(hotel.pointExpiresAt),instant(normalized.result.hotels[index].pointExpiresAt))).toISOString();});
  }else merged.set(normalized.result.quoteToken,normalized);
 }
 if(merged.size>24)fail('limit');return [...merged.values()];
}
function selectedStays(current,options){
 const stays=current.snapshot.stops.filter(stop=>stop.kind==='stay'),selections={...(current.staySelections??{})},known=current.stays??[];
 if(!Array.isArray(known)||new Set(known.map(row=>row.stopId)).size!==known.length||known.some(row=>!stays.some(stop=>stop.id===row.stopId)))fail('invalid');
 for(const stay of known){
  if(stay.quote===null||selections[stay.stopId]==='')continue;
  const matches=options.filter(option=>option.stopId===stay.stopId&&same(option.quote,stay.quote));if(matches.length!==1)fail('expired');
  if(selections[stay.stopId]&&selections[stay.stopId]!==matches[0].key)fail('invalid');selections[stay.stopId]=matches[0].key;
 }
 for(const [stopId,selection] of Object.entries(selections)){
  if(!stays.some(stop=>stop.id===stopId))fail('expired');
  if(selection===''){delete selections[stopId];continue;}
  if(options.filter(option=>option.stopId===stopId&&option.key===selection).length!==1)fail('expired');
 }
 return selections;
}
function coveredMeals(preview){
 return ['fulfilled','no-meals'].includes(preview.status)&&preview.queryCount===0&&preview.timingIssues.length===0&&preview.windows.every(row=>row.status!=='unknown'&&row.status!=='not-searched'&&row.issues.every(issue=>issue==='existing-needs-review'));
}
/**
 * Detached basic proposals with unchanged scheduled stays from an explicit source shortlist. This does
 * not assess feasibility or choose a trip. Reported place points require review;
 * source distance is neither road detour nor a food/energy price. Only road and
 * declared-break meal windows are covered; hotel dwell is deliberately excluded.
 * @param {{current:any,mealInput:any,areas:any,hotelRecords?:any[]}} input
 * @param {{stays:any,energy:any,meals:any,guests:any,expiry:number}} prepared
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,isCurrent?:()=>boolean,now?:()=>number,wait?:(milliseconds:number,signal?:AbortSignal)=>Promise<any>,onProgress?:(progress:{completed:number,total:number})=>void,proposalLimit?:number}} dependencies
 */
export async function prepareEasyTripDrafts(input,prepared,{route,signal,isCurrent=()=>true,now=Date.now,wait=sleep,onProgress=()=>{},proposalLimit=3}={}){
 if(!Number.isInteger(proposalLimit)||proposalLimit<1||proposalLimit>3)fail('invalid');
 if(typeof now!=='function'||typeof wait!=='function'||typeof isCurrent!=='function'||typeof onProgress!=='function')fail('invalid');
 if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');
 let captured,batch,inputIdentity,batchIdentity;
 try{captured=clone(input);batch=clone(prepared);inputIdentity=key(input);batchIdentity=key(prepared);}catch{fail('invalid');}
 const {current,mealInput,areas}=captured??{},start=now();
 if(current?.mode!=='roads-stays'||current?.energyDraft?.joint!==false)fail('advanced-unsupported');
 const road=liveHotelRoadContext(current.snapshot,{now:start});if(!road)fail('source');
 if(!Number.isSafeInteger(start)||!Number.isFinite(batch?.expiry)||batch.expiry<=start||batch.expiry>road.expiry)fail('expired');
 if(!areas||!Array.isArray(areas.anchors))fail('source');
 if(batch.stays&&(!same(batch.stays.areas,areas)||batch.stays.status!=='ready'||!Array.isArray(batch.stays.records)))fail('missing-stays');
 const stays=retainedStays(current,areas,road,start),scope=stays.length?'scheduled-trip-source-shortlist':'same-day-source-shortlist';
 if(!same(mealInput?.snapshot,current.snapshot)||!same(mealInput?.schedule,current.schedule)||mealInput?.departureDate!==current.settings?.departureDate||!same(mealInput?.foodPreferences,current.settings?.preferences?.foodPreferences)||!same(mealInput?.meals,current.snapshot.meals??emptyTripMeals()))fail('changed');
 const preview=getMealPreparationContext(mealInput,{now:start});
 if(!['supported','fulfilled','no-meals'].includes(preview.status)||preview.existingNeedsReview||preview.timingIssues.length||preview.windows.some(row=>row.issues.length||row.status==='unknown'||row.status==='not-searched'))fail('meal-coverage');
 const diningDeclarations=reviewStayDiningDeclarations(mealInput.stayDiningDeclarations,preview,current.snapshot.stops);
 const originalTimetable=timetableFor(current.snapshot,current.schedule,current.settings.departureDate),destinationDate=dateAt(originalTimetable.destinationInstant,current.schedule.timeZone);
 if(!stays.length&&destinationDate!==current.settings.departureDate)fail('multi-day');
 const context=mealRoadContext(current.snapshot,{...mealInput,now:start}),required=preview.windows.filter(row=>row.willQuery);
 const records=hotelRecordsFor([...(captured.hotelRecords??[]),...(batch.stays?.records??[])],current,start),options=itineraryCollectedHotelOptions(records,current.snapshot.stops,{now:start}),staySelections=selectedStays(current,options);
 const base=captureItineraryPlan(current,staySelections,options,{id:'easy-base',now:start});
 if(!Array.isArray(base.energyDraft.stops)||base.energyDraft.stops.length!==base.snapshot.stops.length||base.energyDraft.stops.some((row,index)=>row.id!==base.snapshot.stops[index].id||row.pointIdentity!==key(base.snapshot.stops[index].point)||row.stopKind!==base.snapshot.stops[index].kind))fail('invalid');
 let expiry=Math.min(base.expiry,batch.expiry,areas.expiry,preview.expiry);const deadlines=[expiry,...areas.anchors.map(anchor=>instant(anchor.anchorExpiresAt))];
 for(const stay of base.stays.filter(row=>row.quote)){const record=records.find(row=>row.result.quoteToken===stay.quote.quoteToken);if(!record)fail('expired');deadlines.push(record.expiry,instant(record.result.quoteExpiresAt),instant(record.result.fetchedAt)+600000);}
 for(const [name,component] of Object.entries({stays:batch.stays,energy:batch.energy,meals:batch.meals})){
  if(component===null||component===undefined)continue;
  // Unavailable energy discovery explicitly has no authoritative source life.
  if(name==='energy'&&component.expiry===null&&component.status!=='ready')continue;
  if(!Number.isSafeInteger(component.expiry)||component.expiry<=start||component.expiry>road.expiry)fail('expired');
  deadlines.push(component.expiry);
 }
 const pools=[];const windows=[];
 if(required.length){
  if(!batch.meals||batch.meals.status!=='ready'||batch.meals.contextIdentity!==context.identity||batch.meals.radiusMeters!==mealInput.radiusMeters||!Number.isFinite(batch.meals.expiry)||batch.meals.expiry<=start||batch.meals.expiry>context.expiry||!Array.isArray(batch.meals.observations)||batch.meals.observations.length!==required.length)fail('meal-coverage');
  deadlines.push(batch.meals.expiry);
 }else if(batch.meals&&(!['ready'].includes(batch.meals.status)||batch.meals.contextIdentity!==context.identity||batch.meals.radiusMeters!==mealInput.radiusMeters||!Array.isArray(batch.meals.observations)||batch.meals.observations.length))fail('meal-coverage');
 const fixed=new Set([base.snapshot.origin,...base.snapshot.stops.map(stop=>stop.point),base.snapshot.destination].map(point=>key(point.coordinates)));
 for(const requiredWindow of required){
  const matches=batch.meals.observations.filter(row=>row.windowId===requiredWindow.window.id);if(matches.length!==1)fail('meal-coverage');
  const observation=matches[0],request={...clone(context.requestBase),windowId:requiredWindow.window.id,radiusMeters:mealInput.radiusMeters};
  if(!same(observation.request,request)||!mealCorridorReplyValid(observation.result,context,requiredWindow.window.id,mealInput.radiusMeters,{now:start})||observation.result.status!=='ready'||observation.result.results.some(row=>!['ready','no-data'].includes(row.status)||row.truncated))fail('meal-source');
  deadlines.push(instant(observation.result.expiresAt),...observation.result.results.map(row=>instant(row.expiresAt)));
  const candidates=observation.result.results.flatMap(source=>source.candidates.map(candidate=>({candidate:clone(candidate),area:clone(source.area),identity:key([candidate.osm.type,candidate.osm.id]),distanceMeters:candidate.distanceMeters}))),distinct=new Map();
  // Dedupe only provider identity, retaining the nearest actual reported source
  // area and stable chronological tie-break. Never infer a vehicle entrance.
  candidates.sort((a,b)=>a.distanceMeters-b.distanceMeters||a.identity.localeCompare(b.identity)||a.area.searchInstant.localeCompare(b.area.searchInstant));
  for(const row of candidates)if(!distinct.has(row.identity))distinct.set(row.identity,row);
  const unique=[...distinct.values()],eligible=unique.filter(row=>row.area.planningBasis==='hotel-stay-proximity'||!fixed.has(key(row.candidate.coordinates))),shortlist=eligible.slice(0,3);
  if(!shortlist.length)fail('meal-source');
  pools.push(shortlist);windows.push({windowId:requiredWindow.window.id,candidateCount:candidates.length,distinctCandidateCount:unique.length,shortlistedCount:shortlist.length,excludedDistinctCount:unique.length-shortlist.length,shortlist:shortlist.map(row=>({providerIdentity:row.identity,venueId:row.candidate.id,area:clone(row.area),reportedDistanceMeters:row.distanceMeters}))});
 }
 if(base.snapshot.stops.length+pools.length>8)fail('limit');
 if(pools.length&&typeof route!=='function')fail('unavailable');
 const combinations=[];
 function combine(index,rows){if(index===pools.length){combinations.push(rows);return;}for(const row of pools[index])combine(index+1,[...rows,row]);}
 combine(0,[]);combinations.sort((a,b)=>a.reduce((sum,row)=>sum+row.distanceMeters,0)-b.reduce((sum,row)=>sum+row.distanceMeters,0)||key(a.map(row=>row.identity)).localeCompare(key(b.map(row=>row.identity))));
 const shortlist=combinations.slice(0,proposalLimit);if(!shortlist.length)fail('meal-source');
 const stopIds=pools.map(()=>`easy-meal-${globalThis.crypto.randomUUID()}`),version=Math.max(0,...base.energyDraft.stops.map(row=>Number.isSafeInteger(row.pointVersion)?row.pointVersion:0))+1;
 if(!Number.isSafeInteger(version+pools.length))fail('limit');
 function guard(){if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(input)!==inputIdentity||key(prepared)!==batchIdentity)fail('changed');const time=now();if(!Number.isSafeInteger(time)||time<start||deadlines.some(value=>!Number.isFinite(value)||value<=time))fail('expired');return time;}
 guard();const plans=[],proposals=[];let lastStart=-Infinity;
 for(const selections of shortlist){
  const additions=selections.filter(row=>row.area.planningBasis!=='hotel-stay-proximity').map((row,index)=>{const place=restaurantBreakCandidate(row.candidate);if(!place)fail('meal-source');return {row,stop:{id:stopIds[index],point:clone(place.point),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:place.phone,sourceUrl:place.sourceUrl},beforeStopId:base.snapshot.stops[row.area.legIndex]?.id??null};});
  additions.sort((a,b)=>a.row.area.legIndex-b.row.area.legIndex||a.row.area.elapsedSeconds-b.row.area.elapsedSeconds||a.row.area.searchInstant.localeCompare(b.row.area.searchInstant));
  const ordered=[];for(const stop of base.snapshot.stops){ordered.push(...additions.filter(row=>row.beforeStopId===stop.id).map(row=>row.stop),clone(stop));}ordered.push(...additions.filter(row=>row.beforeStopId===null).map(row=>row.stop));
  const stops=normalizeTripStops(ordered),schedule=scheduleForStops(base.schedule,stops);let meals=normalizeTripMeals(base.snapshot.meals??emptyTripMeals(),base.snapshot.stops);const energyDraft=clone(base.energyDraft);
  for(const addition of additions){
   const intent=mealIntentFromArea(addition.row.area);schedule.stops.find(row=>row.stopId===addition.stop.id).breakMinutes=intent.minimumMinutes;meals.meals.push({stopId:addition.stop.id,point:clone(addition.stop.point),intent});
   if(addition.row.area.legIndex<0||addition.row.area.legIndex>base.snapshot.stops.length)fail('meal-source');
   if(!required.some(row=>row.window.id===addition.row.area.id))fail('meal-source');
  }
  for(const [hostId,declaration]of diningDeclarations){
   const chosen=selections.filter(row=>row.area.planningBasis==='hotel-stay-proximity'&&row.area.hostStopId===hostId);
   const events=chosen.map((row,index)=>{const reviewed=declaration.events.find(event=>event.windowId===row.area.id),place=restaurantBreakCandidate(row.candidate);if(!reviewed||!place)fail('meal-source');return {id:`dining-${hostId}-${index}`,point:place.point,intent:mealIntentFromArea(row.area),mealStartLocal:reviewed.mealStartLocal,outboundMinutes:reviewed.outboundMinutes,returnMinutes:reviewed.returnMinutes,accessBasis:'traveller-reviewed-walk',source:{areaToken:row.area.token,venueId:row.candidate.id,providerIdentity:row.identity,phone:place.phone,sourceUrl:place.sourceUrl}};});
   meals=addStayDining(meals,stops,hostId,{restStartLocal:declaration.restStartLocal,restMinutes:declaration.restMinutes,events});
  }
  energyDraft.stops=stops.map(stop=>clone(base.energyDraft.stops.find(row=>row.id===stop.id)??blankDraft(stop,version+stopIds.indexOf(stop.id))));
  let snapshot=clone(base.snapshot);
  if(additions.length){
   const request={origin:routePoint(base.snapshot.origin),destination:routePoint(base.snapshot.destination),waypoints:tripWaypointPoints(stops)};
   if(lastStart!==-Infinity){guard();await wait(Math.max(0,1000-(guard()-lastStart)),signal);guard();}
   guard();lastStart=now();let result;try{result=await route(clone(request),{signal});}catch(error){guard();throw error;}guard();
   const fresh=validateOvernightRoad(result,request,base.snapshot.result,stops,guard());if(!fresh)fail('unavailable');deadlines.push(instant(result.quoteExpiresAt),instant(result.fetchedAt)+900000);guard();snapshot={...snapshot,...fresh,meals:normalizeTripMeals(meals,stops)};
   const finalTimetable=timetableFor(snapshot,schedule,base.settings.departureDate);if(finalTimetable.departureInstant!==originalTimetable.departureInstant||dateAt(finalTimetable.destinationInstant,schedule.timeZone)!==destinationDate)fail('trip-date-changed');
   const finalPreview=getMealPreparationContext({...clone(mealInput),snapshot,schedule,meals:snapshot.meals},{now:guard()});if(!coveredMeals(finalPreview))fail('meal-coverage');
  }
  snapshot.meals=normalizeTripMeals(meals,stops);
  const finalPreview=getMealPreparationContext({...clone(mealInput),snapshot,schedule,meals:snapshot.meals},{now:guard()});if(!coveredMeals(finalPreview))fail('meal-coverage');
  const journey=projectRoadsStaysJourney(base.journey);journey.road={quoteToken:snapshot.result.quoteToken,routeId:snapshot.selectedRouteId};journey.context.stops=clone(stops);journey.context.schedule=clone(schedule);if(Object.hasOwn(journey.context,'meals'))journey.context.meals=clone(snapshot.meals??meals);
  expiry=Math.min(...deadlines);
  const plan=captureItineraryPlan({...clone(current),snapshot,journey,schedule,energyDraft,sourceExpiry:expiry},staySelections,options,{id:`easy-${globalThis.crypto.randomUUID()}`,now:guard()});
  const walkingChoices=(plan.snapshot.meals.stayDining??[]).flatMap(host=>host.events.map(event=>{const selected=selections.find(row=>row.area.planningBasis==='hotel-stay-proximity'&&row.area.hostStopId===host.hostStopId&&row.area.id===`${event.intent.localDate}:${event.intent.meal}`);return {stopId:event.id,hostStopId:host.hostStopId,windowId:`${event.intent.localDate}:${event.intent.meal}`,venueId:event.source.venueId,providerIdentity:event.source.providerIdentity,point:clone(event.point),venueSource:{namespace:'restaurant-osm',id:selected.candidate.id,name:selected.candidate.name,address:selected.candidate.address,coordinates:clone(selected.candidate.coordinates)},area:clone(selected.area),locationAcknowledgementRequired:true,entranceVerified:false};}));
  plans.push(plan);proposals.push({planId:plan.id,mealChoices:[...walkingChoices,...additions.map(addition=>({stopId:addition.stop.id,windowId:addition.row.area.id,venueId:addition.row.candidate.id,venueSource:{namespace:'restaurant-osm',id:addition.row.candidate.id,name:addition.row.candidate.name,address:addition.row.candidate.address,coordinates:clone(addition.row.candidate.coordinates)},providerIdentity:addition.row.identity,point:clone(addition.stop.point),area:clone(addition.row.area),reportedDistanceMeters:addition.row.distanceMeters,locationAcknowledgementRequired:true,entranceVerified:false}))],assessmentRequired:true});onProgress({completed:plans.length,total:shortlist.length});guard();
 }
 guard();if(new Set(plans.map(itineraryCompatibilityKey)).size!==1)fail('invalid');
 expiry=Math.min(...deadlines,...plans.map(plan=>plan.expiry));
 return freeze({plans:plans.map(plan=>({...clone(plan),expiry:Math.min(plan.expiry,expiry)})),proposals,windows,scope,selectionPolicy:'meal-reported-distance-shortlist',coverage:'limited',expiry,proposalCount:plans.length,mealWindowLimit:MAX_MEAL_SOURCE_WINDOWS,shortlistCombinationCount:combinations.length,excludedCombinationCount:combinations.length-plans.length,exceptions:['energy-unknown','tolls-unknown','food-cost-unknown','ratings-unknown','availability-unverified','dietary-suitability-unverified','reported-location-review-required','driving-rules-not-assessed',...(batch.energy?['prepared-energy-not-integrated']:[])],assessmentRequired:true,globalOptimum:false});
}

/** The basic server assessment knows routed roads and meal intent, while source
 * discovery deadlines remain private. Narrow its authority conservatively,
 * then apply the ordinary full response validator; no row gains new authority.
 * @param {any} raw
 * @param {any} drafts
 */
export function bindEasyTripAssessment(raw,drafts,{now=Date.now()}={}){
 if(!Number.isSafeInteger(now)||!['same-day-source-shortlist','scheduled-trip-source-shortlist','fresh-hotel-source-shortlist'].includes(drafts?.scope)||!Array.isArray(drafts.plans)||drafts.plans.length<1||drafts.plans.length>3||!Number.isSafeInteger(drafts.expiry)||drafts.expiry<=now||drafts.plans.some(plan=>plan?.mode!=='roads-stays'||!Number.isSafeInteger(plan.expiry)||plan.expiry<=now))fail('unavailable');
 const privateExpiry=typeof raw?.quoteExpiresAt==='string'?Date.parse(raw.quoteExpiresAt):NaN;
 if(!Number.isSafeInteger(privateExpiry)||privateExpiry<=now||new Date(privateExpiry).toISOString()!==raw.quoteExpiresAt)fail('expired');
 // Do not launder an overlong private response by shortening it. Its issuer
 // must first establish a genuine bounded lifetime independently of discovery.
 const issuerDeadlines=[];
 const issuer=(fetchedAt,quoteExpiresAt,ttl)=>{
  const fetched=typeof fetchedAt==='string'?Date.parse(fetchedAt):NaN,quoted=typeof quoteExpiresAt==='string'?Date.parse(quoteExpiresAt):NaN;
  if(!Number.isSafeInteger(fetched)||fetched>now||!Number.isSafeInteger(quoted)||quoted<=now||fetched+ttl<=now)fail('unavailable');
  issuerDeadlines.push(quoted,fetched+ttl);
 };
 for(const plan of drafts.plans)issuer(plan.snapshot?.result?.fetchedAt,plan.snapshot?.result?.quoteExpiresAt,900000);
 if(!Array.isArray(raw.candidateContexts))fail('unavailable');
 for(const context of raw.candidateContexts){
  if(!Array.isArray(context?.stayQuotes))fail('unavailable');
  for(const quote of context.stayQuotes)if(quote?.status==='ready')issuer(quote.fetchedAt,quote.quoteExpiresAt,600000);
 }
 if(privateExpiry>Math.min(...issuerDeadlines))fail('unavailable');
 const expiry=Math.min(privateExpiry,drafts.expiry,...drafts.plans.map(plan=>plan.expiry));
 let narrowed;try{narrowed=clone(raw);}catch{fail('unavailable');}
 narrowed.quoteExpiresAt=new Date(expiry).toISOString();
 if(!itineraryComparisonResponseCurrent(narrowed,drafts.plans,{now}))fail('unavailable');
 return freeze({assessment:narrowed,expiry});
}
