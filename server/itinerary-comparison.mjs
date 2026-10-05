import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {createEvSessionClockQualifier,evSessionClockUnknownSlots} from './ev-session-clock.mjs';
import {RequestError} from '../shared/planner.mjs';
import {normalizeJourneyItinerary,optimizeJourneyItinerary,normalizeJourneySearchItinerary,optimizeJourneySearchItinerary} from '../shared/journey-itinerary.mjs';
import {prepareSourceBoundJourney} from './journey-trip.mjs';
import {boundedResponse,projectWholeTripBudget,projectEstimatedTripBudget,ENERGY_TRIP_SEARCH_LIMITS,prepareSourceBoundRoad} from './energy-trip.mjs';
import {normalizeTripStops} from '../public/trip-stops.mjs';
import {normalizeTripSchedule,assessTripSchedule} from '../public/trip-schedule.mjs';
import {normalizeTripMeals,tripMealPolicy,assessTripMeals} from '../public/trip-meals.mjs';
import {HOTEL_SOURCE} from './hotels.mjs';
import {TOLL_SOURCE} from './tolls.mjs';
import {normalizeTripExpenses,tripExpenseCosts,tripExpensesKnownSubtotal} from '../public/trip-expenses.mjs';

const ROAD_TTL=900000,HOTEL_TTL=600000,INPUT_LIMIT=256*1024;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const cancelled=signal=>{if(signal?.aborted&&signal.reason instanceof PlanningLimitError)throw signal.reason;if(signal?.aborted)throw new RequestError('The comparison was cancelled.',[],'REQUEST_INTERRUPTED');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);
const quoteId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
// Object key order is not part of a declared policy; array order remains binding.
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const commonRanking=value=>{
  const hasCashCap=Object.hasOwn(value??{},'maxCashCostCents');
  if(!exact(value,['valueOfTimeCentsPerHour','maxExtraSeconds',...(hasCashCap?['maxCashCostCents']:[])])||Object.keys(value).length!==Reflect.ownKeys(value).length||hasCashCap&&value.maxCashCostCents!==null&&!integer(value.maxCashCostCents,0,1000000000))fail('Use supported common ranking fields with a bounded whole-cent cash budget.');
  const {maxCashCostCents,...ranking}=value;
  return {...ranking,...(maxCashCostCents===null||maxCashCostCents===undefined?{}:{maxCashCostCents})};
};
const party=value=>value===null?null:{adults:value.adults,children:value.children,rooms:value.rooms};
const timestamp=value=>typeof value==='string'&&value.length<=40&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
const current=(value,clock,ttl)=>timestamp(value)!==null&&timestamp(value)<=clock&&clock<timestamp(value)+ttl;
const unknownStopSlots=stops=>stops.reduce((count,stop)=>count+stop.costs.filter(cost=>cost.cents===null).length+stop.energyOffers.reduce((n,offer)=>n+(offer.costCents===null?1:0)+offer.unknownComponents.length,0),0);
const unknownStay=reason=>({status:'unknown',priceCents:null,currency:'EUR',reasons:[reason],fetchedAt:null,quoteExpiresAt:null,source:null});
const unknownToll=reason=>({status:'unknown',tollCents:null,currency:'EUR',reason,fetchedAt:null,quoteExpiresAt:null,source:null,departureAt:null,paymentMethod:'cash',timingScope:'initial-departure-whole-polyline-estimate'});

// A breakdown is an audit of the actual optimized cash obligations, not a
// second price calculation. Unselected transactions and inventory credits never
// enter it. Scoped unknown IDs are identical to the kernel's obligations.
function costKind(id){return id.startsWith('trip-expense-')?id.slice(13):id==='toll-estimate'?'tolls':id==='toll-timing'?'toll-timing':id==='hotel-quote'?'lodging':'stop-extra';}
function cashBreakdown(candidate,plan){
 const rows=[],prefix=`candidate:${candidate.id}`;
 const cost=(value,scope,stopId=null)=>{const id=`${scope}/cost:${value.id}`;rows.push({id,kind:costKind(value.id),stopId,offerId:null,cents:value.cents,unknownComponents:value.cents===null?[id]:[]});};
 for(const value of candidate.routeCosts)cost(value,prefix);
 for(const stop of candidate.stops){
  const scope=`${prefix}/stop:${stop.id}`;for(const value of stop.costs)cost(value,scope,stop.id);
  for(const action of plan.actions.filter(action=>action.stopId===stop.id)){
   const offer=stop.energyOffers.find(offer=>offer.id===action.offerId);if(!offer)fail('The selected transaction has no cash obligation.');
   const id=`${scope}/offer:${offer.id}`;rows.push({id,kind:'energy-purchase',stopId:stop.id,offerId:offer.id,cents:action.costCents,unknownComponents:[...action.unknownComponents]});
  }
 }
 const unknown=[...new Set(rows.flatMap(row=>row.unknownComponents))].sort();
 if(rows.reduce((sum,row)=>sum+(row.cents??0),0)!==plan.knownSubtotalCents||!same(unknown,[...plan.unknownComponents].sort())||new Set(rows.map(row=>row.id)).size!==rows.length)fail('The cash breakdown does not reconcile with the selected finite plan.');
 return rows;
}
function basicCashBreakdown(row){
 const item=(id,kind,cents,stopId=null)=>({id,kind,stopId,offerId:null,cents,unknownComponents:cents===null?[id]:[]});
 return [item('energy','energy-unassessed',null),item('tolls','tolls',null),...row.stayEvidence.map(quote=>item('stay:'+quote.stopId,'lodging',quote.priceCents,quote.stopId)),...tripExpenseCosts(row.input.expenses).map(cost=>item(`candidate:${row.input.id}/cost:${cost.id}`,costKind(cost.id),cost.cents))];
}

function validateInput(raw,candidateLimit=3,unknownLimit=64) {
  if(!exact(raw,['candidates'])&&!exact(raw,['candidates','ranking']))fail('Send only selected itinerary candidates and optional common ranking.');
  if(Object.hasOwn(raw,'ranking'))commonRanking(raw.ranking);
  let bytes;try{bytes=Buffer.byteLength(JSON.stringify(raw));}catch{fail('Send a bounded JSON itinerary comparison.');}
  if(bytes>INPUT_LIMIT||!dense(raw.candidates,1,candidateLimit))fail(candidateLimit===3?'Choose one to three explicitly selected itineraries within the request limit.':'Use at most twenty-four complete internal itineraries within the request limit.');
  for(const candidate of raw.candidates){
    if(!exact(candidate,['id','journey','stays','tolls',...(Object.hasOwn(candidate??{},'expenses')?['expenses']:[])])||!id(candidate.id)||!['request','unknown'].includes(candidate.tolls)||!dense(candidate.stays,0,8))fail('Use the supported itinerary ID, journey, stays and explicit toll choice.');
    if(Object.hasOwn(candidate,'expenses')){try{normalizeTripExpenses(candidate.expenses);}catch{fail('Use exact additional trip expenses with explicit whole cents or unknown amounts.');}}
    if(Array.isArray(candidate.journey?.energy?.stops)&&candidate.journey.energy.stops.some(stop=>Array.isArray(stop?.costs)&&stop.costs.some(cost=>typeof cost?.id==='string'&&cost.id.startsWith('trip-expense-'))))fail('Trip expense IDs are reserved for the additional expense ledger.');
    for(const stay of candidate.stays){
      if(!exact(stay,['stopId','quote'])||!id(stay.stopId))fail('Select quote evidence or explicit unknown pricing for every stay.');
      if(stay.quote!==null&&(!exact(stay.quote,['quoteToken','hotelId','offerId','childAges','guestNationality'])||typeof stay.quote.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(stay.quote.quoteToken)||!quoteId(stay.quote.hotelId)||!quoteId(stay.quote.offerId)||!dense(stay.quote.childAges,0,4)||!stay.quote.childAges.every(age=>integer(age,0,17))||typeof stay.quote.guestNationality!=='string'||!/^[A-Z]{2}$/.test(stay.quote.guestNationality)))fail('Use a current opaque stay quote, explicit child ages and nationality.');
    }
  }
  if(new Set(raw.candidates.map(candidate=>candidate.id)).size!==raw.candidates.length)fail('Choose distinct itinerary candidate IDs.');
  if(new Set(raw.candidates.map(candidate=>Object.hasOwn(candidate,'expenses'))).size!==1)fail('Compare candidates with the same additional trip expense policy.');
  if(Object.hasOwn(raw.candidates[0],'expenses')){
    const unknown=raw.candidates.reduce((sum,candidate)=>sum+tripExpenseCosts(candidate.expenses).filter(cost=>cost.cents===null).length+candidate.stays.filter(stay=>stay.quote===null).length+(candidate.tolls==='unknown'||candidate.stays.length?1:0)+(Array.isArray(candidate.journey?.energy?.stops)?candidate.journey.energy.stops.reduce((count,stop)=>count+(Array.isArray(stop?.costs)?stop.costs.filter(cost=>cost?.cents===null).length:0)+(Array.isArray(stop?.energyOffers)?stop.energyOffers.reduce((n,offer)=>n+(offer?.costCents===null?1:0)+(Array.isArray(offer?.unknownComponents)?offer.unknownComponents.length:0),0):0),0):0),0);
    if(unknown>unknownLimit)fail(`Use at most ${unknownLimit} declared unknown obligations including trip expenses.`);
  }
  return structuredClone(raw);
}

function commonContext(prepared,entry) {
  const value=prepared.context.value,timing=prepared.timing;
  return {origin:entry.request.origin,destination:entry.request.destination,source:prepared.metadata.routeSource.url,vehicle:prepared.energy.vehicle,terminal:prepared.energy.terminal,ranking:commonRanking(prepared.energy.ranking),party:party(value.party),departureInstant:timing.departureInstant,timeZone:timing.timeZone,rules:timing.rules,initialContinuousDrivingSeconds:timing.initialContinuousDrivingSeconds,initialDailyDrivingSeconds:timing.initialDailyDrivingSeconds,meals:tripMealPolicy(prepared.context.meals,prepared.context.stops)};
}

function safeStayEvidence(value,selection,clock) {
  if(value?.status!=='ready')return unknownStay('quote-unavailable-or-unmatched');
  const expiry=timestamp(value.quoteExpiresAt),fetched=timestamp(value.fetchedAt);
  if(value.hotelId!==selection.hotelId||value.offerId!==selection.offerId||value.currency!=='EUR'||!integer(value.priceCents,0,1000000000)||!current(value.fetchedAt,clock,HOTEL_TTL)||expiry===null||expiry<=clock||expiry>fetched+HOTEL_TTL||value.source?.url!==HOTEL_SOURCE)return unknownStay('quote-unavailable-or-unmatched');
  return {status:'ready',priceCents:value.priceCents,currency:'EUR',reasons:[],fetchedAt:value.fetchedAt,quoteExpiresAt:value.quoteExpiresAt,source:{name:'Nuitee Connect / LiteAPI',url:HOTEL_SOURCE}};
}

function safeTollEvidence(value,departureAt,clock) {
  const fetched=value?.observedAt??value?.fetchedAt;
  if(value?.status!=='ready'||value.sourceUrl!==TOLL_SOURCE||value.quoteKind!=='provider-estimate'||value.vehicleType!=='2AxlesAuto'||value.paymentMethod!=='cash'||value.departureAt!==departureAt||value.currency!=='EUR'||!integer(value.tollCents,0,1000000000)||value.hasTolls===false&&value.tollCents>0||!current(fetched,clock,ROAD_TTL))return unknownToll('toll-unavailable-or-unmatched');
  return {status:'ready',tollCents:value.tollCents,currency:'EUR',reason:null,fetchedAt:fetched,quoteExpiresAt:new Date(timestamp(fetched)+ROAD_TTL).toISOString(),source:{name:'TollGuru',url:TOLL_SOURCE},departureAt,paymentMethod:'cash',timingScope:'initial-departure-whole-polyline-estimate'};
}

function roadsStaysInput(raw) {
  if(!exact(raw,['mode','candidates'])||raw.mode!=='roads-stays'||!dense(raw.candidates,1,3))fail('Choose one to three roads/stays candidates.');
  let bytes;try{bytes=Buffer.byteLength(JSON.stringify(raw));}catch{fail('Send a bounded roads/stays comparison.');}
  if(bytes>65536)fail('The roads/stays comparison exceeds its request limit.');
  // Reuse the existing strict candidate/selector envelope without changing the
  // advanced protocol. Basic mode never accepts costs or energy assumptions.
  validateInput({candidates:raw.candidates});
  const normalizedCandidates=[];
  for(const candidate of raw.candidates) {
    const journey=candidate.journey,context=journey?.context;
    if(candidate.tolls!=='unknown'||!exact(journey,['road','context'])||!exact(journey.road,['quoteToken','routeId'])||!id(journey.road.routeId)||typeof journey.road.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(journey.road.quoteToken)||!exact(context,['departureDate','schedule','party','stops',...['totalBudgetCents','meals'].filter(key=>Object.hasOwn(context??{},key))]))fail('Use source road selectors and basic trip context only; tolls remain unknown.');
    if(Object.hasOwn(context,'totalBudgetCents')&&context.totalBudgetCents!==null&&!integer(context.totalBudgetCents,0,1000000000))fail('Use a whole-trip cash budget in whole cents from zero to one billion, or leave it unlimited.');
    if(context.departureDate!==null&&(typeof context.departureDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(context.departureDate)||context.departureDate.slice(0,4)<'2020'||context.departureDate.slice(0,4)>'2100'||!Number.isFinite(Date.parse(context.departureDate+'T00:00:00.000Z'))||new Date(context.departureDate+'T00:00:00.000Z').toISOString().slice(0,10)!==context.departureDate))fail('Use a valid basic departure date or leave it unknown.');
    if(context.party!==null&&(!exact(context.party,['adults','children','rooms'])||!integer(context.party.adults,1,6)||!integer(context.party.children,0,4)||!integer(context.party.rooms,1,3)))fail('Use valid trip guests or leave them unknown.');
    let stops,schedule;try{stops=normalizeTripStops(context.stops);schedule=normalizeTripSchedule(context.schedule,stops);}catch{fail('Use valid ordered trip stops and their exact timetable.');}
    let meals;
    if(Object.hasOwn(context,'meals')){try{meals=normalizeTripMeals(context.meals,stops);}catch{fail('Bind each reviewed meal intent to its exact break ID and point.');}}
    const stays=stops.filter(stop=>stop.kind==='stay');
    if(candidate.stays.length!==stays.length||!candidate.stays.every((stay,index)=>stay.stopId===stays[index].id))fail('Every stay must have one exact ordered quote selector or explicit unknown price.');
    for(const [index,selector] of candidate.stays.entries())if(selector.quote&&stays[index].party&&selector.quote.childAges.length!==stays[index].party.children)fail('Child ages must match the declared stay party.');
    // Normalize detached context once, before invoking any source resolver.
    normalizedCandidates.push({...candidate,journey:{...journey,context:{...context,stops,schedule,...(meals?{meals}:{})}}});
  }
  return structuredClone({mode:raw.mode,candidates:normalizedCandidates});
}

async function compareRoadsStays(raw,{now,getRouteEntry,resolveStayQuote,signal,check,...options}) {
  // Never retain or mutate the caller's context or private stored road entry.
  const input=roadsStaysInput(raw);cancelled(signal);checkRequest({...options,signal,check});
  const rows=input.candidates.map(candidate=>{
    const {road,context}=candidate.journey;
    const prepared=prepareSourceBoundRoad({quoteToken:road.quoteToken,routeIds:[road.routeId],stops:context.stops.map(stop=>({id:stop.id,point:stop.point}))},{now,getRouteEntry});
    if(prepared.entry.result.sandbox===true)fail('Use a current non-sandbox source road.');
    return {input:candidate,prepared,context,stayStops:context.stops.filter(stop=>stop.kind==='stay'),stayEvidence:[]};
  });
  const common=row=>({origin:row.prepared.request.origin,destination:row.prepared.request.destination,source:row.prepared.metadata.routeSource.url,party:row.context.party,departureDate:row.context.departureDate,departureTime:row.context.schedule.departureTime,timeZone:row.context.schedule.timeZone,totalBudgetCents:row.context.totalBudgetCents??null,meals:tripMealPolicy(row.context.meals,row.context.stops)});
  if(rows.some(row=>!same(common(row),common(rows[0]))))fail('Compare the same endpoints, source, guests, departure date, timetable and cash budget.');
  const checkRoads=()=>{cancelled(signal);checkRequest({...options,signal,check});for(const row of rows){row.prepared.checkFresh();if(timestamp(row.prepared.entry.result.fetchedAt)+ROAD_TTL<=now())fail('The source road expired while comparing itineraries.');}};
  const resolveStays=async row=>{
    const evidence=[];
    for(const [index,selector] of row.input.stays.entries()) {
      checkRoads();const stop=row.stayStops[index];let value=unknownStay('quote-not-selected');
      if(selector.quote!==null) {
        if(!stop.party||!stop.checkin||!stop.checkout)value=unknownStay('stay-context-missing');
        else if(row.context.party===null||!same(party(stop.party),party(row.context.party)))value=unknownStay('current-party-mismatch');
        else if(typeof resolveStayQuote!=='function')value=unknownStay('quote-registry-unavailable');
        else {
          const selection={...selector.quote,point:structuredClone(stop.point),checkin:stop.checkin,checkout:stop.checkout,party:party(stop.party)};
          let source;try{source=await resolveStayQuote(selection,{...options,signal,check:checkRoads});}catch(error){if(error instanceof PlanningLimitError)throw error;source=null;}
          checkRoads();value=safeStayEvidence(source,selection,now());
        }
      }
      evidence.push({stopId:stop.id,stopLabel:stop.point.label,...value,...(value.status==='ready'?{hotelId:selector.quote.hotelId,offerId:selector.quote.offerId}:{})});
    }
    row.stayEvidence=evidence;
  };
  checkRoads();for(const row of rows)await resolveStays(row);
  // A later resolver can outlive a rate used by an earlier candidate. Re-read
  // source tickets, then audit every retained price against the final clock.
  for(const row of rows)await resolveStays(row);checkRoads();
  const assessedAt=now();
  for(const row of rows)row.stayEvidence=row.stayEvidence.map(quote=>quote.status==='ready'&&timestamp(quote.quoteExpiresAt)<=assessedAt?{stopId:quote.stopId,stopLabel:quote.stopLabel,...unknownStay('expired')}:quote);
  const expiries=rows.flatMap(row=>[row.prepared.entry.expiresAt,timestamp(row.prepared.entry.result.fetchedAt)+ROAD_TTL,...row.stayEvidence.filter(quote=>quote.status==='ready').map(quote=>timestamp(quote.quoteExpiresAt))]);
  const ledger=Object.hasOwn(rows[0].input,'expenses');
  const plans=rows.map((row,index)=>{
    const route=row.prepared.selected[0].route;
    // Derive the declared dated duration from the exact private road. Missing
    // or conflicting clocks remain unknown; this does not assess feasibility.
    const schedule=assessTripSchedule(route,row.context.stops,row.context.schedule,{departureDate:row.context.departureDate});
    const elapsedSeconds=schedule.status==='estimated'&&schedule.issues.length===0&&integer(schedule.elapsedSeconds,0,366*86400)?schedule.elapsedSeconds:null;
    const mealTiming=Object.hasOwn(row.context,'meals')?assessTripMeals(route,row.context.stops,row.context.schedule,row.context.meals,{departureDate:row.context.departureDate}):null;
    return {planId:`roads-stays-${index+1}`,candidateId:row.input.id,routeId:route.id,distanceMeters:route.distanceMeters,drivingSeconds:route.durationSeconds,knownSubtotalCents:row.stayEvidence.reduce((sum,quote)=>sum+(quote.priceCents??0),0)+(ledger?tripExpensesKnownSubtotal(row.input.expenses):0),cashCostCents:null,totalTripCostCents:null,elapsedSeconds,unknownComponents:ledger?basicCashBreakdown(row).flatMap(cost=>cost.unknownComponents):['energy','tolls','parking','meals',...row.stayEvidence.filter(quote=>quote.status!=='ready').map(quote=>'stay:'+quote.stopId)],constraintsComplete:false,...(mealTiming?{mealTiming,mealsEligible:mealTiming.rows.every(meal=>meal.status==='fits')}:{}),...(ledger?{cashBreakdown:basicCashBreakdown(row),estimatedTripCashCents:null}:{})};
  });
  const maxCashCostCents=rows[0].context.totalBudgetCents;
  return (ledger?projectEstimatedTripBudget:projectWholeTripBudget)({mode:'roads-stays',status:'incomplete',plans,completeComparable:false,constraintsComplete:false,recommendedPlanId:null,cheapestPlanId:null,totalTripCostCents:null,energyStatus:'unknown',energyDataMode:'unknown',fullProductReady:false,recommendationScope:'selected-roads-and-stay-quotes-only',pricingScope:'selected-whole-stay-quotes-only',assessedAt:new Date(assessedAt).toISOString(),quoteExpiresAt:new Date(Math.min(...expiries)).toISOString(),candidateContexts:rows.map((row,index)=>({candidateId:row.input.id,...row.prepared.metadata,departureDate:row.context.departureDate,schedule:structuredClone(row.context.schedule),party:party(row.context.party),...(Object.hasOwn(row.context,'meals')?{meals:structuredClone(row.context.meals)}:{}),energyDataMode:'unknown',stayQuotes:row.stayEvidence,...(ledger?{expenses:normalizeTripExpenses(row.input.expenses),knownSubtotalCents:plans[index].knownSubtotalCents,quotedStaysCents:row.stayEvidence.reduce((sum,quote)=>sum+(quote.priceCents??0),0)}:{}),...(maxCashCostCents===null||maxCashCostCents===undefined?{}:{quotedStaysCents:row.stayEvidence.reduce((sum,quote)=>sum+(quote.priceCents??0),0),budgetStatus:plans[index].knownSubtotalCents>maxCashCostCents?'exceeded':'unverified'}),tolls:unknownToll('not-requested'),contextIssues:[{code:'energy-unassessed',stopId:null}],tollTimingStatus:row.stayStops.length?'multi-day-unverified':'unchecked'})),bookingVerification:'not-booked',arrivalWindowVerification:'not-provider-verified',excludedCostComponents:ledger?['energy','tolls']:['energy','tolls','parking','meals'],...(ledger?{cashAccountingScope:'declared-trip-expenses-and-source-estimates',payableQuote:false}:{}),disclosure:ledger?'Driving and selected stay source estimates plus additional declared trip payments. Energy, tolls, range, driving/rest constraints and arrival feasibility remain unassessed. Null expense declarations and unmatched stay rates remain unknown. This is not a payable price or booking.':'Driving estimates and selected whole-stay supplier quotes only. Energy, tolls, parking, meals, range, driving/rest constraints and arrival feasibility remain unassessed. Missing or unmatched stay rates remain unknown. Applying a trip does not hold or book a room.'},maxCashCostCents);
}

/** One source-bound, finite global comparison; prices are selected evidence, never booking authority. */
export function createItineraryComparisonService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveStayQuote=/** @type {((input:any,options?:any)=>any)|null} */(null),quoteTolls=/** @type {((input:any,options?:any)=>Promise<any>)|null} */(null),resolveFuelPrice=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={}) {
  return createComparison({now,getRouteEntry,resolveStayQuote,quoteTolls,resolveFuelPrice,resolveEvSession},3);
}
/** Internal automatic-search assessment only. The public comparison factory
 * retains its three-candidate ceiling; no request field can widen either cap.
 */
export function createItinerarySearchService(options={}) {
  return createComparison(options,24);
}
function createComparison({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveStayQuote=/** @type {((input:any,options?:any)=>any)|null} */(null),quoteTolls=/** @type {((input:any,options?:any)=>Promise<any>)|null} */(null),resolveFuelPrice=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={},candidateLimit=3) {
  const unknownLimit=candidateLimit===24?512:64,normalize=candidateLimit===24?normalizeJourneySearchItinerary:normalizeJourneyItinerary,optimize=candidateLimit===24?optimizeJourneySearchItinerary:optimizeJourneyItinerary;
  async function compare(raw,{signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}) {
    if(raw&&Object.hasOwn(raw,'mode')){if(candidateLimit!==3)fail('Internal search requires complete declared energy journeys.');return compareRoadsStays(raw,{...options,now,getRouteEntry,resolveStayQuote,signal,check});}
    const input=validateInput(raw,candidateLimit,unknownLimit);cancelled(signal);checkRequest({...options,signal,check});
    const rows=input.candidates.map(candidate=>{
      if(!dense(candidate.journey?.energy?.routeIds,1,1))fail('Each itinerary must select exactly one current source road.');
      let entry;
      const prepared=prepareSourceBoundJourney(candidate.journey,{now,resolveFuelPrice,resolveEvSession,getRouteEntry:typeof getRouteEntry==='function'?value=>{entry=structuredClone(getRouteEntry(value));return entry;}:null});
      const stayStops=prepared.context.stops.filter(stop=>stop.kind==='stay');
      if(candidate.stays.length!==stayStops.length||!candidate.stays.every((stay,index)=>stay.stopId===stayStops[index].id))fail('Every stay must have one exact ordered quote selector or explicit unknown price.');
      for(const stop of prepared.energy.candidates[0].stops)if(stop.costs.some(cost=>cost.id==='hotel-quote'||cost.id==='toll-estimate'||cost.id==='toll-timing'))fail('Reserved quote cost IDs cannot be entered as user costs.');
      for(const stop of prepared.energy.candidates[0].stops)if(stayStops.some(stay=>stay.id===stop.id)&&stop.costs.length>=32)fail('Leave one declared stay cost slot for its source quote obligation.');
      for(const [index,selector] of candidate.stays.entries())if(selector.quote&&stayStops[index].party&&selector.quote.childAges.length!==stayStops[index].party.children)fail('Child ages must match the declared stay party.');
      return {input:candidate,prepared,entry,stayStops,stayEvidence:[],toll:unknownToll('not-requested')};
    });
    const common=commonContext(rows[0].prepared,rows[0].entry);
    if(rows.some(row=>!same(commonContext(row.prepared,row.entry),common)))fail('Compare the same endpoints, source, vehicle, party, departure, driving policy, terminal inventory and ranking.');
    if(Object.hasOwn(input,'ranking')&&!same(commonRanking(input.ranking),common.ranking))fail('The common ranking must exactly match each journey ranking.');
    // Reject already inevitable budget excess before any optional paid adapter.
    const evVehicles=new Set(rows.flatMap(row=>row.input.journey.energy.evSessions??[]).map(session=>session.vehicleId));
    if(evVehicles.size>1)fail('Selected EV sessions must use the same provider vehicle across itineraries.');
    // An overnight road has unknown tolls or unknown later-day tariff timing.
    const minimumUnknownSlots=rows.reduce((sum,row)=>sum+evSessionClockUnknownSlots(row.prepared.energy.candidates[0],row.prepared.metadata.evSessions??[])+row.input.stays.filter(stay=>stay.quote===null).length+(row.input.tolls==='unknown'||row.stayStops.length?1:0)+(Object.hasOwn(row.input,'expenses')?tripExpenseCosts(row.input.expenses).filter(cost=>cost.cents===null).length:0),0);
    if(minimumUnknownSlots>unknownLimit)fail(`Use at most ${unknownLimit} unknown obligations across all selected itineraries.`);
    const checkRoads=()=>{
      cancelled(signal);checkRequest({...options,signal,check});
      for(const row of rows){row.prepared.checkFresh();if(timestamp(row.entry.result.fetchedAt)+ROAD_TTL<=now())fail('The source road expired while comparing itineraries.');}
    };
    const resolveStays=async row=>{
      const evidence=[];
      for(const [index,selector] of row.input.stays.entries()){
        checkRoads();const stop=row.stayStops[index];
        let value;
        if(selector.quote===null)value=unknownStay('quote-not-selected');
        else if(!stop.party||!stop.checkin||!stop.checkout)value=unknownStay('stay-context-missing');
        else if(typeof resolveStayQuote!=='function')value=unknownStay('quote-registry-unavailable');
        else {
          const selection={...selector.quote,point:structuredClone(stop.point),checkin:stop.checkin,checkout:stop.checkout,party:party(stop.party)};
          value=safeStayEvidence(await resolveStayQuote(selection,{...options,signal,check:checkRoads}),selection,now());
        }
        checkRoads();
        // A supplier price for a different party cannot establish this itinerary's price.
        if(common.party===null)value=unknownStay('current-party-missing');
        else if(stop.party&&!same(party(stop.party),common.party))value=unknownStay('current-party-mismatch');
        evidence.push({stopId:stop.id,stopLabel:stop.point.label,...value,...(Object.hasOwn(row.input,'expenses')&&value.status==='ready'?{hotelId:selector.quote.hotelId,offerId:selector.quote.offerId}:{})});
      }
      row.stayEvidence=evidence;
    };
    checkRoads();
    for(const row of rows)await resolveStays(row);
    for(const row of rows){
      cancelled(signal);checkRoads();
      if(row.input.tolls!=='request')continue;
      if(row.prepared.timing.departureInstant===null){row.toll=unknownToll('departure-unknown');continue;}
      if(typeof quoteTolls!=='function'){row.toll=unknownToll('provider-unconfigured');continue;}
      const route=row.entry.routes.find(route=>route.id===row.input.journey.energy.routeIds[0]);
      let result;try{result=await quoteTolls({route:structuredClone(route.geometry),departureAt:row.prepared.timing.departureInstant,paymentMethod:'cash'},{...options,signal,check:checkRoads});}catch(error){if(error instanceof PlanningLimitError)throw error;row.toll=unknownToll('provider-unavailable');}
      cancelled(signal);checkRoads();
      if(result)row.toll=safeTollEvidence(result,row.prepared.timing.departureInstant,now());
    }
    // Re-read immutable rate tickets after awaited toll requests; expired quotes stay unknown.
    for(const row of rows)await resolveStays(row);
    cancelled(signal);checkRoads();
    for(const row of rows){row.prepared.refreshFuelPrices();row.prepared.refreshEvSessions();}
    const energy={...rows[0].prepared.energy,candidates:rows.map(row=>{
      const candidate=structuredClone(row.prepared.energy.candidates[0]);candidate.id=row.input.id;
      for(const stop of candidate.stops){const quote=row.stayEvidence.find(quote=>quote.stopId===stop.id);if(quote)stop.costs.push({id:'hotel-quote',cents:quote.priceCents});}
      const toll=safeTollEvidence(row.toll.status==='ready'?{status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:row.toll.paymentMethod,departureAt:row.toll.departureAt,currency:row.toll.currency,tollCents:row.toll.tollCents,observedAt:row.toll.fetchedAt}:null,row.prepared.timing.departureInstant,now());
      row.toll=toll.status==='ready'?toll:row.toll.status==='ready'?unknownToll('expired'):row.toll;
      candidate.routeCosts=[{id:'toll-estimate',cents:row.toll.tollCents}];
      if(row.stayStops.length&&row.toll.status==='ready')candidate.routeCosts.push({id:'toll-timing',cents:null});
      if(Object.hasOwn(row.input,'expenses'))candidate.routeCosts.push(...tripExpenseCosts(row.input.expenses));
      return candidate;
    })};
    const unknownSlots=energy.candidates.reduce((sum,candidate)=>sum+evSessionClockUnknownSlots(candidate,rows.find(row=>row.input.id===candidate.id).prepared.metadata.evSessions??[]),0);
    if(unknownSlots>unknownLimit)fail(`Use at most ${unknownLimit} unknown obligations across all selected itineraries.`);
    const qualify=rows.some(row=>row.prepared.metadata.evSessions?.length)?createEvSessionClockQualifier(energy.candidates.map(candidate=>({candidateId:candidate.id,candidate,sessions:rows.find(row=>row.input.id===candidate.id).prepared.metadata.evSessions??[]})),{unknownLimit}):null;
    let assessment;
    try{assessment=optimize(normalize({version:2,energy,timings:rows.map(row=>({candidateId:row.input.id,timing:row.prepared.timing}))}),ENERGY_TRIP_SEARCH_LIMITS,qualify);}catch(error){if(error instanceof TypeError)fail('Check the combined supported journey and quote assumptions.');throw error;}
    cancelled(signal);checkRoads();
    const assessedAt=now();
    for(const row of rows){
      row.prepared.checkFuelPricesCurrent();
      row.prepared.checkEvSessionsCurrent();
      for(const quote of row.stayEvidence.filter(quote=>quote.status==='ready'))if(timestamp(quote.quoteExpiresAt)<=assessedAt)fail('A stay quote expired while comparing; refresh its evidence.');
      if(row.toll.status==='ready'&&timestamp(row.toll.quoteExpiresAt)<=assessedAt)fail('A toll estimate expired while comparing; refresh its evidence.');
    }
    const evExpiries=rows.flatMap(row=>row.prepared.metadata.evSessions??[]).filter(session=>session.status==='estimated').map(session=>timestamp(session.quoteExpiresAt));
    const fuelExpiries=rows.flatMap(row=>row.prepared.metadata.fuelPrices??[]).filter(price=>price.status==='estimated').map(price=>timestamp(price.quoteExpiresAt));
    const expiries=rows.flatMap(row=>[row.entry.expiresAt,timestamp(row.entry.result.fetchedAt)+ROAD_TTL,...row.stayEvidence.filter(quote=>quote.status==='ready').map(quote=>timestamp(quote.quoteExpiresAt)),...(row.toll.status==='ready'?[timestamp(row.toll.quoteExpiresAt)]:[])]).concat(fuelExpiries,evExpiries);
    const preparedById=new Map(rows.map(row=>[row.input.id,row.prepared])),ledger=Object.hasOwn(rows[0].input,'expenses'),cashCandidates=new Map(energy.candidates.map(candidate=>[candidate.id,candidate]));
    const projectBudget=ledger?projectEstimatedTripBudget:projectWholeTripBudget;
    return boundedResponse(projectBudget({...assessment,plans:assessment.plans.map(plan=>{const prepared=preparedById.get(plan.candidateId);return {...plan,actions:plan.actions.map(action=>({...action,stopLabel:prepared.labels.get(action.stopId)})),timingRows:plan.timingRows.map(row=>({...row,stopLabel:row.stopId===null?prepared.metadata.roads[0].destinationLabel:prepared.labels.get(row.stopId)})),quotedStaysEnergyAndDeclaredCostCents:plan.cashCostCents,totalTripCostCents:null,...(ledger?{cashBreakdown:cashBreakdown(cashCandidates.get(plan.candidateId),plan),estimatedTripCashCents:plan.cashCostCents}:{})};}),
      candidateContexts:rows.map(row=>({candidateId:row.input.id,...row.prepared.metadata,...(row.prepared.context.meals?{meals:row.prepared.context.meals,mealWindowStatuses:row.prepared.timing.stops.filter(stop=>stop.mealWindow).map(stop=>({stopId:stop.stopId,status:stop.mealWindow.status}))}:{}),...(ledger?{expenses:normalizeTripExpenses(row.input.expenses)}:{}),stayQuotes:row.stayEvidence,tolls:row.toll,contextIssues:row.prepared.contextIssues,windowStatuses:{stops:row.prepared.timing.stops.map(stop=>({stopId:stop.stopId,status:stop.arrivalWindow.status})),destination:{status:row.prepared.timing.destinationWindow.status}},tollTimingStatus:row.stayStops.length?'multi-day-unverified':'initial-departure-estimate-only'})),
      assessedAt:new Date(assessedAt).toISOString(),quoteExpiresAt:new Date(Math.min(...expiries)).toISOString(),pricingScope:'selected-stay-quotes-energy-assumptions-and-declared-costs-with-toll-estimates',recommendationScope:'selected-finite-itineraries-and-entered-constraints-only',excludedCostComponents:ledger?[]:['parking','meals'],...(ledger?{cashAccountingScope:'declared-trip-expenses-and-source-estimates',payableQuote:false}:{}),energyDataMode:rows.some(row=>row.prepared.metadata.evSessions)?'provider-ev-sessions-and-user-assumptions':rows.some(row=>row.prepared.metadata.fuelPrices)?'reported-fuel-prices-and-user-assumptions':'user-assumptions',...(rows.some(row=>row.prepared.metadata.fuelPrices)?{fuelPriceExpiresAt:fuelExpiries.length?new Date(Math.min(...fuelExpiries)).toISOString():null}:{}),...(rows.some(row=>row.prepared.metadata.evSessions)?{evSessionExpiresAt:evExpiries.length?new Date(Math.min(...evExpiries)).toISOString():null}:{}),bookingVerification:'not-booked',arrivalWindowVerification:'not-provider-verified',totalTripCostCents:null,fullProductReady:false,
      disclosure:'Comparison covers only the selected finite provider roads, current whole-stay EUR rate evidence, entered energy purchases and additional declared stop obligations. Missing or unmatched quotes and tolls remain unknown. Energy purchases are counted once; consumed energy is not charged again. A complete-route toll estimate at the initial departure does not establish later-day tariffs: overnight candidates retain an unknown toll-timing obligation. '+(ledger?'Additional whole-trip meals, parking and other payments are counted once as declared; blank amounts remain unknown. ':'Parking and meals are excluded. ')+'Entered driving, rest and arrival windows are assumptions. No room is held or booked, and no whole-trip payable price or complete feasibility guarantee is established.'+(rows.some(row=>row.prepared.context.meals?.meals.length)?' Reviewed meal timing uses the entered window and full break after the selected energy activity; food availability and opening hours remain unverified.':'')+(rows.some(row=>row.prepared.metadata.fuelPrices)?' Selected reported pump prices estimate only the entered purchase quantities; compatibility and additional fees are user declarations. This is not a payable or guaranteed future fuel price.':'')+(rows.some(row=>row.prepared.metadata.evSessions)?' Selected whole EV sessions retain unknown charging fees and arrival tariffs; declared capacity, compatibility and eligibility are not verified.':'')},rows[0].prepared.energy.ranking.maxCashCostCents));
  }
  return {compare};
}
