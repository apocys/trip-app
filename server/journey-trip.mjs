import {createEvSessionClockQualifier,evSessionClockUnknownSlots} from './ev-session-clock.mjs';
import {RequestError} from '../shared/planner.mjs';
import {normalizeJourneyItinerary,optimizeJourneyItinerary} from '../shared/journey-itinerary.mjs';
import {normalizeTripStops} from '../public/trip-stops.mjs';
import {normalizeTripSchedule,resolveScheduleLocal} from '../public/trip-schedule.mjs';
import {normalizeTripMeals,stayDiningTiming} from '../public/trip-meals.mjs';
import {prepareSourceBoundEnergy,boundedResponse,projectWholeTripBudget,ENERGY_TRIP_SEARCH_LIMITS} from './energy-trip.mjs';

const CONTEXT_KEYS=['departureDate','schedule','party','stops','rules','initialContinuousDrivingSeconds','initialDailyDrivingSeconds','restSeconds'];
const RULE_KEYS=['maxContinuousDrivingSeconds','maxDailyDrivingSeconds','minimumBreakSeconds','minimumOvernightRestSeconds'];
const WINDOW_KEYS=['required','earliestLocal','latestLocal','allowWait'];
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const nullableSeconds=value=>value===null||integer(value,0,31536000);
const samePoint=(a,b)=>a.label===b.label&&a.coordinates.every((value,index)=>value===b.coordinates[index]);
const uncheckedWindow=()=>({status:'not-required',earliestInstant:null,latestInstant:null,allowWait:false});

function validDate(value) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.slice(0,4)<'2020'||value.slice(0,4)>'2100')return false;
  const time=Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}

function arrivalWindowInput(value,stopId=undefined) {
  if(!exact(value,stopId===undefined?WINDOW_KEYS:['stopId',...WINDOW_KEYS])||stopId!==undefined&&value.stopId!==stopId||typeof value.required!=='boolean'||typeof value.allowWait!=='boolean')fail('Use the supported arrival window fields and exact ordered stop IDs.');
  const local=value=>value===null||typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value);
  if(!local(value.earliestLocal)||!local(value.latestLocal))fail('Use bounded local arrival timestamps or leave them unknown.');
  if(!value.required&&(value.earliestLocal!==null||value.latestLocal!==null||value.allowWait))fail('An unchecked arrival window cannot retain boundaries or imply waiting.');
}

function validateArrivalWindows(value,stops) {
  if(!exact(value,['version','stops','destination'])||value.version!==1||!Array.isArray(value.stops)||value.stops.length!==stops.length||Reflect.ownKeys(value.stops).length!==value.stops.length+1)fail('Arrival windows must match every ordered trip stop.');
  stops.forEach((stop,index)=>arrivalWindowInput(value.stops[index],stop.id));
  arrivalWindowInput(value.destination);
}

function contextInput(input) {
  if(!exact(input,['energy','context'])||!exact(input.context,[...CONTEXT_KEYS,...['arrivalWindows','meals'].filter(key=>Object.hasOwn(input.context??{},key))]))fail('Send only the supported joint journey fields.');
  let bytes;
  try {bytes=Buffer.byteLength(JSON.stringify(input));}catch {fail('Send a bounded JSON joint journey.');}
  if(bytes>16384)fail('The joint journey exceeds the request size limit.');
  const value=input.context;
  if(value.departureDate!==null&&!validDate(value.departureDate))fail('Use a valid pilot departure date or leave it unknown.');
  if(value.party!==null&&(!exact(value.party,['adults','children','rooms'])||!integer(value.party.adults,1,6)||!integer(value.party.children,0,4)||!integer(value.party.rooms,1,3)))fail('Use a valid current party or leave it unknown.');
  if(!exact(value.rules,RULE_KEYS)||!Object.values(value.rules).every(number=>integer(number,1,86400))||!nullableSeconds(value.initialContinuousDrivingSeconds)||!nullableSeconds(value.initialDailyDrivingSeconds))fail('Use bounded driving and rest rules with explicit initial counters.');
  let stops,schedule;
  try {stops=normalizeTripStops(value.stops);schedule=normalizeTripSchedule(value.schedule,stops);}catch {fail('Use valid full stops and their exact schedule sidecar.');}
  if(!Array.isArray(value.restSeconds)||value.restSeconds.length!==stops.length||Reflect.ownKeys(value.restSeconds).length!==value.restSeconds.length+1)fail('Declare rest separately for every ordered stop.');
  for(let index=0;index<stops.length;index++){
    const row=value.restSeconds[index],stop=stops[index],timing=schedule.stops[index];
    if(!exact(row,['stopId','seconds'])||row.stopId!==stop.id||!nullableSeconds(row.seconds))fail('Rest assumptions must match every ordered stop ID.');
    if(stop.kind==='break'&&row.seconds!==(timing.breakMinutes===null?null:timing.breakMinutes*60))fail('A break rest assumption must equal its declared schedule minutes.');
  }
  if(Object.hasOwn(value,'arrivalWindows'))validateArrivalWindows(value.arrivalWindows,stops);
  let meals;
  if(Object.hasOwn(value,'meals')){try{meals=normalizeTripMeals(value.meals,stops);}catch{fail('Bind each reviewed meal intent to its exact break ID and point.');}}
  return {value,stops,schedule,...(meals?{meals}:{})};
}

/** Server-only normalization shared by v1 assessment and selected itinerary comparison. */
export function prepareSourceBoundJourney(input,{now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveFuelPrice=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={}) {
    const {value,stops,schedule,meals}=contextInput(input),prepared=prepareSourceBoundEnergy(input.energy,{now,getRouteEntry,resolveFuelPrice,resolveEvSession});
    if(stops.length!==prepared.boundStops.length||!stops.every((stop,index)=>stop.id===prepared.boundStops[index].id&&samePoint(stop.point,prepared.boundStops[index].point)))fail('Joint context must match the source-bound energy stop IDs and addresses in order.');
    const contextIssues=[];
    const issue=(code,stopId=null)=>contextIssues.push({code,stopId});
    const resolve=(local,stopId=null)=>{
      const result=resolveScheduleLocal(local,schedule.timeZone);
      if(result.status!=='ready')issue(result.status==='ambiguous'?'local-time-ambiguous':'local-time-invalid',stopId);
      return result.instant;
    };
    const resolveWindow=(window,stopId=null)=>{
      if(!window?.required)return uncheckedWindow();
      const unknown=code=>{issue(code,stopId);return {status:'unknown',earliestInstant:null,latestInstant:null,allowWait:false};};
      if(window.earliestLocal===null||window.latestLocal===null)return unknown('arrival-window-missing');
      const earliest=resolveScheduleLocal(window.earliestLocal,schedule.timeZone),latest=resolveScheduleLocal(window.latestLocal,schedule.timeZone);
      if(earliest.status==='ambiguous'||latest.status==='ambiguous')return unknown('arrival-window-ambiguous');
      if(earliest.status!=='ready'||latest.status!=='ready'||!validDate(earliest.instant.slice(0,10))||!validDate(latest.instant.slice(0,10))||earliest.instant>latest.instant)return unknown('arrival-window-invalid');
      return {status:'known',earliestInstant:earliest.instant,latestInstant:latest.instant,allowWait:window.allowWait};
    };
    const resolveMealWindow=meal=>{
      const {intent}=meal,earliest=resolveScheduleLocal(`${intent.localDate}T${intent.start}`,intent.timeZone),latest=resolveScheduleLocal(`${intent.localDate}T${intent.end}`,intent.timeZone);
      if(earliest.status!=='ready'||latest.status!=='ready'||!validDate(earliest.instant.slice(0,10))||!validDate(latest.instant.slice(0,10))||earliest.instant>latest.instant){
        issue('meal-window-unknown',meal.stopId);
        return {status:'unknown',earliestInstant:null,latestInstant:null,minimumSeconds:intent.minimumMinutes*60};
      }
      return {status:'known',earliestInstant:earliest.instant,latestInstant:latest.instant,minimumSeconds:intent.minimumMinutes*60};
    };
    const mealById=new Map((meals?.meals??[]).map(meal=>[meal.stopId,meal]));
    let departureInstant=null;
    if(value.departureDate===null)issue('departure-date-missing');
    if(schedule.departureTime===null)issue('departure-time-missing');
    if(value.departureDate!==null&&schedule.departureTime!==null)departureInstant=resolve(`${value.departureDate}T${schedule.departureTime}`);
    const timingStops=stops.map((stop,index)=>{
      const diningHost=meals?.stayDining?.find(host=>host.hostStopId===stop.id);
      if(diningHost&&diningHost.restMinutes*60!==value.restSeconds[index].seconds)fail('Keep the reviewed uninterrupted dining rest.');
      const row=schedule.stops[index];
      let nextDepartureInstant=null;
      if(stop.kind==='stay'){
        if(row.nextDepartureLocal===null)issue('next-departure-missing',stop.id);
        else nextDepartureInstant=resolve(row.nextDepartureLocal,stop.id);
      }
      const bookingPartyMatches=stop.reservation==='planned'?true:stop.party===null||value.party===null?null:['adults','children','rooms'].every(key=>stop.party[key]===value.party[key]);
      return {stopId:stop.id,kind:stop.kind,restSeconds:value.restSeconds[index].seconds,nextDepartureInstant,arrivalWindow:resolveWindow(value.arrivalWindows?.stops[index],stop.id),checkin:stop.checkin,checkout:stop.checkout,bookingPartyMatches,...(mealById.has(stop.id)?{mealWindow:resolveMealWindow(mealById.get(stop.id))}:{}),...((meals?.stayDining??[]).some(host=>host.hostStopId===stop.id)?{stayDining:stayDiningTiming(meals.stayDining.find(host=>host.hostStopId===stop.id))}:{})};
    });
    const destinationWindow=resolveWindow(value.arrivalWindows?.destination),hasArrivalWindows=timingStops.some(stop=>stop.arrivalWindow.status!=='not-required')||destinationWindow.status!=='not-required';
    let model;
    try {
      model=normalizeJourneyItinerary({version:1,energy:prepared.energy,timing:{departureInstant,timeZone:schedule.timeZone,initialContinuousDrivingSeconds:value.initialContinuousDrivingSeconds,initialDailyDrivingSeconds:value.initialDailyDrivingSeconds,rules:value.rules,stops:timingStops,destinationWindow}});
    }catch(error){
      if(error instanceof TypeError)fail('Check the supported joint driving, rest, date and energy assumptions.');
      throw error;
    }
    return {...prepared,timing:model.timing,context:{value,stops,schedule,...(meals?{meals}:{})},contextIssues,timingStops,destinationWindow,hasArrivalWindows};
}

/** Declared joint constraints on private source roads; no booking or provider calls. */
export function createJourneyTripService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveFuelPrice=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={}) {
  function journeyTrip(input) {
    const prepared=prepareSourceBoundJourney(input,{now,getRouteEntry,resolveFuelPrice,resolveEvSession});
    const {stops,schedule,meals}=prepared.context,{contextIssues,timingStops,destinationWindow,hasArrivalWindows}=prepared;
    const sessions=prepared.metadata.evSessions??[];
    const qualify=sessions.length?createEvSessionClockQualifier(prepared.energy.candidates.map(candidate=>({candidateId:candidate.id,candidate,sessions})),{unknownLimit:64*prepared.energy.candidates.length}):null;
    if(sessions.length&&prepared.energy.candidates.some(candidate=>evSessionClockUnknownSlots(candidate,sessions)>64))fail('Use at most 64 unknown obligations including potentially unmatched EV session clocks.');
    const assessment=optimizeJourneyItinerary({version:1,energy:prepared.energy,timing:prepared.timing},ENERGY_TRIP_SEARCH_LIMITS,qualify);
    const assessedAt=prepared.checkFresh(),destinationLabel=prepared.metadata.roads[0].destinationLabel;
    prepared.checkFuelPricesCurrent();
    prepared.checkEvSessionsCurrent();
    return boundedResponse(projectWholeTripBudget({...assessment,plans:assessment.plans.map(plan=>({...plan,
      actions:plan.actions.map(action=>({...action,stopLabel:prepared.labels.get(action.stopId)})),
      timingRows:plan.timingRows.map(row=>({...row,stopLabel:row.stopId===null?destinationLabel:prepared.labels.get(row.stopId)})),
      energyAndDeclaredStopCostCents:plan.cashCostCents,totalTripCostCents:null})),
      ...prepared.metadata,assessedAt:new Date(assessedAt).toISOString(),timeZone:schedule.timeZone,contextIssues,...(meals?{meals,mealWindowStatuses:timingStops.filter(stop=>stop.mealWindow).map(stop=>({stopId:stop.stopId,status:stop.mealWindow.status}))}:{}),
      reservationContext:stops.map((stop,index)=>({stopId:stop.id,reservation:stop.reservation,kind:stop.kind,checkin:stop.checkin,checkout:stop.checkout,bookingPartyMatches:timingStops[index].bookingPartyMatches})),
      windowStatuses:{stops:timingStops.map(stop=>({stopId:stop.stopId,status:stop.arrivalWindow.status})),destination:{status:destinationWindow.status}},
      pricingScope:'energy-and-declared-stop-assumptions',recommendationScope:'entered-journey-constraints-and-energy-assumptions-only',excludedCostComponents:['tolls','parking','meals'],arrivalWindows:hasArrivalWindows?'user-entered-only':'unchecked',destinationWindow:destinationWindow.status==='not-required'?'unchecked':'user-entered-only',arrivalWindowVerification:'not-provider-verified',bookingVerification:'user-reported-only',totalTripCostCents:null,fullProductReady:false,
      disclosure:'Any recommendation compares only the entered energy, stop, clock, driving, rest and optional arrival-window assumptions on selected provider roads. Rest, availability, prices and reported reservations are unverified. Entered arrival windows are user assumptions and are not provider verified; other arrival, check-in opening and destination windows remain unchecked. Waiting and purchase time never imply qualifying rest. Tolls, parking and meals are excluded and remain unknown. This is not a whole-trip price, payable quote or complete trip feasibility guarantee.'+(meals?.meals.length||meals?.stayDining?.some(host=>host.events.length)?' Reviewed meal timing uses the entered window and full break after the selected energy activity; it does not verify food availability, opening hours or meal prices.':'')+(prepared.metadata.fuelPrices?' Selected reported pump prices estimate only the entered purchase quantities; compatibility and additional fees are user declarations. This is not a payable or guaranteed future fuel price.':'')+(prepared.metadata.evSessions?' Selected whole EV sessions retain unknown charging fees and arrival tariffs; declared capacity, compatibility and eligibility are not verified.':'')},prepared.energy.ranking.maxCashCostCents));
  }
  return {journeyTrip};
}
