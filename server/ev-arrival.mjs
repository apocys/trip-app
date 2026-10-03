import {RequestError} from '../shared/planner.mjs';
import {prepareSourceBoundJourney} from './journey-trip.mjs';
import {optimizeJourneyItinerary} from '../shared/journey-itinerary.mjs';
import {ENERGY_TRIP_SEARCH_LIMITS} from './energy-trip.mjs';
import {exactEvSocEnergy} from './ev-sessions.mjs';

const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const exact=(value,keys)=>record(value)&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);
const dense=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const canonicalInstant=value=>typeof value==='string'&&/^(?:20[2-9]\d|2100)-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;

// A finite JSON decimal must reproduce exact Wh under the existing session
// contract. Reject recurring rational SOC and binary canonical-text loss.
function exactSoc(from,capacity){
 let numerator=BigInt(from)*100n,denominator=BigInt(capacity);
 const gcd=(a,b)=>{while(b){const next=a%b;a=b;b=next;}return a;};
 const divisor=gcd(numerator,denominator);numerator/=divisor;denominator/=divisor;
 let twos=0,fives=0;
 while(denominator%2n===0n){denominator/=2n;twos++;}
 while(denominator%5n===0n){denominator/=5n;fives++;}
 if(denominator!==1n)return null;
 const places=Math.max(twos,fives),digits=numerator*2n**BigInt(places-twos)*5n**BigInt(places-fives),text=digits.toString().padStart(places+1,'0');
 const soc=Number(places?text.slice(0,-places)+'.'+text.slice(-places):text);
 const verified=soc===100?exactEvSocEnergy(capacity,0,100):exactEvSocEnergy(capacity,soc,100);
 return verified&&(soc===100?verified.purchaseMilliUnits===from:verified.fromMilliUnits===from&&verified.purchaseMilliUnits===capacity-from)?soc:null;
}
function localClock(instant,timeZone){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(instant));
 const fields=Object.fromEntries(parts.map(row=>[row.type,row.value]));
 return {localDate:`${fields.year}-${fields.month}-${fields.day}`,localTime:`${fields.hour}:${fields.minute}`,timeZone,startTimeMinutes:Number(fields.hour)*60+Number(fields.minute),startTimePrecision:'minute'};
}

/** Private final-road prefix with optional explicitly selected earlier sessions. */
export function createEvArrivalService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={}){
 function evArrival(input){
  const sequential=record(input)&&Object.hasOwn(input,'priorPath');
  if(!exact(input,['journey','stopId',...(sequential?['priorPath']:[])])||!safeId(input.stopId))fail('Choose one existing charging break in a supported source-bound journey.');
  // Validate the complete request and private original road before slicing.
  // Legacy first-session requests exclude purchases; an explicit prior path
  // uses private whole-session evidence without changing the original request.
  const raw=input.journey;
  if(!record(raw)||!record(raw.energy)||raw.energy.vehicle?.kind!=='ev'||!Array.isArray(raw.energy.routeIds)||raw.energy.routeIds.length!==1||Object.hasOwn(raw.energy,'fuelPrices')||!sequential&&Object.hasOwn(raw.energy,'evSessions')||!Array.isArray(raw.energy.stops))fail('Choose one supported EV road for an arrival forecast.');
  for(let index=0;!sequential&&index<raw.energy.stops.length;index++){
   const stop=raw.energy.stops[index];
   if(!record(stop)||stop.energyRequired!==false||!Array.isArray(stop.energyOffers)||stop.energyOffers.length!==0||Reflect.ownKeys(stop.energyOffers).length!==1)fail('An arrival preflight cannot infer existing or required energy purchases.');
  }
  /** @type {any} */ let entry=null;
  const sourceLookup=typeof getRouteEntry==='function'?value=>{entry=structuredClone(getRouteEntry(value));return entry;}:null;
  const prepared=prepareSourceBoundJourney(raw,{now,getRouteEntry:sourceLookup,...(sequential?{resolveEvSession}:{})}),index=prepared.context.stops.findIndex(stop=>stop.id===input.stopId),target=prepared.context.stops[index];
  if(!target||target.kind!=='break'||prepared.context.meals?.meals.some(meal=>meal.stopId===target.id))fail('Choose an existing charging break without a bound meal.');
  const energy=structuredClone(prepared.energy),timing=structuredClone(prepared.timing),candidate=energy.candidates[0];
  const selected=[];
  if(sequential){
   if(!dense(input.priorPath)||input.priorPath.length!==index)fail('Declare purchases or skips for every ordered stop before the target.');
   for(const [position,row]of input.priorPath.entries()){
    const stop=candidate.stops[position];
    if(!exact(row,['stopId','offerId','startInstant'])||row.stopId!==stop.id||row.offerId===null&&row.startInstant!==null||row.offerId!==null&&(!safeId(row.offerId)||!canonicalInstant(row.startInstant)))fail('Use exact ordered prior offer selections and canonical purchase start instants.');
    if(row.offerId===null){if(stop.energyRequired)fail('A required earlier purchase cannot be skipped.');stop.energyOffers=[];continue;}
    const offer=stop.energyOffers.find(offer=>offer.id===row.offerId),selectors=(raw.energy.evSessions??[]).filter(value=>value.stopId===row.stopId&&value.offerId===row.offerId);
    if(!offer||selectors.length!==1)fail('Each earlier purchase needs one exact private whole-session selector.');
    selected.push({...row});stop.energyOffers=[offer];stop.energyRequired=true;
   }
  }
  const evidenceFor=row=>(prepared.metadata.evSessions??[]).find(value=>value.stopId===row.stopId&&value.offerId===row.offerId);
  // No EV sidecar means the shared preparer has no session quote deadline.
  // A declared skip-only path still retains the original private road lifetime.
  const initialEvidence=selected.map(evidenceFor),originalExpiry=Math.min(entry.expiresAt,Date.parse(prepared.metadata.roadFetchedAt)+900000,...(sequential&&prepared.metadata.quoteExpiresAt!==undefined?[Date.parse(prepared.metadata.quoteExpiresAt)]:[]));
  const overhead=candidate.stops[index].elapsedSeconds;
  candidate.legs=candidate.legs.slice(0,index+1);candidate.stops=candidate.stops.slice(0,index);
  energy.terminal={minimumMilliUnits:energy.vehicle.reserveMilliUnits,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null};
  energy.ranking={valueOfTimeCentsPerHour:0,maxExtraSeconds:null};
  timing.destinationWindow=timing.stops[index].arrivalWindow;timing.stops=timing.stops.slice(0,index);
  const assessedAt=prepared.checkFresh();
  const base={stopId:target.id,stopLabel:target.point.label,quoteExpiresAt:new Date(originalExpiry).toISOString(),assessedAt:new Date(assessedAt).toISOString(),routeSource:structuredClone(prepared.metadata.routeSource),roadFetchedAt:prepared.metadata.roadFetchedAt,roadDataMode:'provider-reference',energyDataMode:sequential&&selected.length?'provider-ev-sessions-and-user-assumptions':'user-assumptions',forecastScope:sequential?'selected-private-road-prefix-with-selected-sessions':'selected-private-road-prefix',...(sequential?{priorSessionCount:selected.length}:{}),arrivalTariffVerified:false,payableQuote:false,fullProductReady:false};
  const incomplete=reason=>({...base,status:'incomplete',reason});
  if(initialEvidence.some(row=>row?.status!=='estimated')||originalExpiry<=assessedAt)return incomplete('arrival-prior-session-unavailable');
  const evidenceIdentity=JSON.stringify(initialEvidence),assessment=optimizeJourneyItinerary({version:1,energy,timing},ENERGY_TRIP_SEARCH_LIMITS);
  const finalClock=prepared.checkFresh();base.assessedAt=new Date(finalClock).toISOString();
  if(sequential){
   prepared.refreshEvSessions();
   if(originalExpiry<=now()||selected.map(evidenceFor).some(row=>row?.status!=='estimated')||JSON.stringify(selected.map(evidenceFor))!==evidenceIdentity)return incomplete('arrival-prior-session-unavailable');
   prepared.checkEvSessionsCurrent();
  }
  if(assessment.status==='no-feasible')return {...base,status:'no-feasible',reason:'arrival-prefix-no-feasible',constraintIssues:assessment.constraintIssues};
  if(assessment.status!=='ready'||assessment.search.exhaustive!==true||assessment.plans.length!==1||assessment.plans[0].constraintsComplete!==true)return incomplete(assessment.status==='search-limit'?'arrival-search-limit':'arrival-context-incomplete');
  const plan=assessment.plans[0],destination=plan.timingRows.at(-1),fromMilliUnits=plan.terminalMilliUnits,capacityMilliUnits=energy.vehicle.capacityMilliUnits,socStart=exactSoc(fromMilliUnits,capacityMilliUnits);
  if(sequential&&(plan.actions.length!==selected.length||selected.some((row,position)=>{const action=plan.actions[position],evidence=initialEvidence[position];return action?.stopId!==row.stopId||action.offerId!==row.offerId||action.startInstant!==row.startInstant||localClock(action.startInstant,timing.timeZone).startTimeMinutes!==evidence.startTimeMinutes;})))return incomplete('arrival-prior-session-clock-mismatch');
  if(socStart===null)return incomplete('arrival-soc-unsupported');
  const arrivalInstant=destination.arrivalInstant,start=Date.parse(destination.activityStartInstant)+overhead*1000,departure=Date.parse(timing.departureInstant);
  if(!Number.isSafeInteger(start)||start-departure>366*86400000||start<departure)return incomplete('charging-start-horizon-unsupported');
  const chargingStartInstant=new Date(start).toISOString();
  return {...base,status:'ready',fromMilliUnits,capacityMilliUnits,socStart,arrivalInstant,chargingStartInstant,...localClock(chargingStartInstant,timing.timeZone)};
 }
 return {evArrival};
}
