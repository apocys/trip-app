import {RequestError} from '../shared/planner.mjs';
import {prepareSourceBoundJourney} from './journey-trip.mjs';
import {optimizeJourneyItinerary} from '../shared/journey-itinerary.mjs';
import {ENERGY_TRIP_SEARCH_LIMITS} from './energy-trip.mjs';
import {exactEvSocEnergy} from './ev-sessions.mjs';

const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const exact=(value,keys)=>record(value)&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);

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

/** First-session forecast only: private final-road prefix, no price/provider call. */
export function createEvArrivalService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null)}={}){
 function evArrival(input){
  if(!exact(input,['journey','stopId'])||!safeId(input.stopId))fail('Choose one existing charging break in a supported source-bound journey.');
  // Validate the complete request and private original road before slicing.
  // Supplier sidecars and offers are excluded before any supplier resolver exists.
  const raw=input.journey;
  if(!record(raw)||!record(raw.energy)||raw.energy.vehicle?.kind!=='ev'||!Array.isArray(raw.energy.routeIds)||raw.energy.routeIds.length!==1||Object.hasOwn(raw.energy,'fuelPrices')||Object.hasOwn(raw.energy,'evSessions')||!Array.isArray(raw.energy.stops))fail('Choose one EV road with no existing energy purchases.');
  for(let index=0;index<raw.energy.stops.length;index++){
   const stop=raw.energy.stops[index];
   if(!record(stop)||stop.energyRequired!==false||!Array.isArray(stop.energyOffers)||stop.energyOffers.length!==0||Reflect.ownKeys(stop.energyOffers).length!==1)fail('An arrival preflight cannot infer existing or required energy purchases.');
  }
  /** @type {any} */ let entry=null;
  const sourceLookup=typeof getRouteEntry==='function'?value=>{entry=structuredClone(getRouteEntry(value));return entry;}:null;
  const prepared=prepareSourceBoundJourney(raw,{now,getRouteEntry:sourceLookup}),index=prepared.context.stops.findIndex(stop=>stop.id===input.stopId),target=prepared.context.stops[index];
  if(!target||target.kind!=='break'||prepared.context.meals?.meals.some(meal=>meal.stopId===target.id))fail('Choose an existing break without a bound meal for this first-session arrival.');
  const energy=structuredClone(prepared.energy),timing=structuredClone(prepared.timing),candidate=energy.candidates[0];
  const overhead=candidate.stops[index].elapsedSeconds;
  candidate.legs=candidate.legs.slice(0,index+1);candidate.stops=candidate.stops.slice(0,index);
  energy.terminal={minimumMilliUnits:energy.vehicle.reserveMilliUnits,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null};
  energy.ranking={valueOfTimeCentsPerHour:0,maxExtraSeconds:null};
  timing.destinationWindow=timing.stops[index].arrivalWindow;timing.stops=timing.stops.slice(0,index);
  const assessment=optimizeJourneyItinerary({version:1,energy,timing},ENERGY_TRIP_SEARCH_LIMITS),assessedAt=prepared.checkFresh();
  const base={stopId:target.id,stopLabel:target.point.label,quoteExpiresAt:new Date(Math.min(entry.expiresAt,Date.parse(prepared.metadata.roadFetchedAt)+900000)).toISOString(),assessedAt:new Date(assessedAt).toISOString(),routeSource:structuredClone(prepared.metadata.routeSource),roadFetchedAt:prepared.metadata.roadFetchedAt,roadDataMode:'provider-reference',energyDataMode:'user-assumptions',forecastScope:'selected-private-road-prefix',arrivalTariffVerified:false,payableQuote:false,fullProductReady:false};
  const incomplete=reason=>({...base,status:'incomplete',reason});
  if(assessment.status==='no-feasible')return {...base,status:'no-feasible',reason:'arrival-prefix-no-feasible',constraintIssues:assessment.constraintIssues};
  if(assessment.status!=='ready'||assessment.search.exhaustive!==true||assessment.plans.length!==1||assessment.plans[0].constraintsComplete!==true)return incomplete(assessment.status==='search-limit'?'arrival-search-limit':'arrival-context-incomplete');
  const plan=assessment.plans[0],destination=plan.timingRows.at(-1),fromMilliUnits=plan.terminalMilliUnits,capacityMilliUnits=energy.vehicle.capacityMilliUnits,socStart=exactSoc(fromMilliUnits,capacityMilliUnits);
  if(socStart===null)return incomplete('arrival-soc-unsupported');
  const arrivalInstant=destination.arrivalInstant,start=Date.parse(destination.activityStartInstant)+overhead*1000,departure=Date.parse(timing.departureInstant);
  if(!Number.isSafeInteger(start)||start-departure>366*86400000||start<departure)return incomplete('charging-start-horizon-unsupported');
  const chargingStartInstant=new Date(start).toISOString();
  return {...base,status:'ready',fromMilliUnits,capacityMilliUnits,socStart,arrivalInstant,chargingStartInstant,...localClock(chargingStartInstant,timing.timeZone)};
 }
 return {evArrival};
}
