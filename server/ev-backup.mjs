import {isDeepStrictEqual} from 'node:util';
import {RequestError} from '../shared/planner.mjs';
import {prepareSourceBoundJourney,createJourneyTripService} from './journey-trip.mjs';
import {createEvArrivalService} from './ev-arrival.mjs';

const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const minutes=value=>Number.isSafeInteger(value)&&value>=0&&value<=1440;
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);

/** No discovery, tariff calls or inferred successful purchase after failure. */
export function createEvBackupService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null),compareItinerary=/** @type {((input:any)=>Promise<any>)|null} */(null)}={}){
 const dependencies={now,getRouteEntry,resolveEvSession},arrivalService=createEvArrivalService(dependencies),journeyService=createJourneyTripService(dependencies);
 function evBackup(input){
  if(!exact(input,['baseJourney','journey','failedStopId','backupStopId','priorPath','failedAttemptMinutes','failedRestMinutes'])||!id(input.failedStopId)||!id(input.backupStopId)||input.failedStopId===input.backupStopId||!minutes(input.failedAttemptMinutes)||!minutes(input.failedRestMinutes))fail('Choose a failed charger, source-backed backup and explicit attempt and rest minutes.');
  const base=prepareSourceBoundJourney(input.baseJourney,dependencies),prepared=prepareSourceBoundJourney(input.journey,dependencies);
  const source=input.journey,baseSource=input.baseJourney;
  const originalRoad=getRouteEntry?.(baseSource.energy),backupRoad=getRouteEntry?.(source.energy);
  if(!isDeepStrictEqual(originalRoad?.request?.origin,backupRoad?.request?.origin)||!isDeepStrictEqual(originalRoad?.request?.destination,backupRoad?.request?.destination)||originalRoad?.result?.source?.url!==backupRoad?.result?.source?.url||originalRoad?.result?.providerMode!==backupRoad?.result?.providerMode)fail('Keep the original endpoints and independently sourced routing family.');
  if(source.energy.vehicle.kind!=='ev'||source.energy.routeIds.length!==1||baseSource.energy.routeIds.length!==1||!isDeepStrictEqual(source.energy.vehicle,baseSource.energy.vehicle)||!isDeepStrictEqual(source.energy.terminal,baseSource.energy.terminal)||!isDeepStrictEqual(source.energy.ranking,baseSource.energy.ranking))fail('Preserve the original EV capacity, consumption, reserve, destination inventory and budget.');
  const stops=prepared.context.stops,index=stops.findIndex(stop=>stop.id===input.failedStopId),targetIndex=stops.findIndex(stop=>stop.id===input.backupStopId);
  if(index<0||targetIndex!==index+1||stops[index].kind!=='break'||stops[targetIndex].kind!=='break')fail('Place the backup immediately after the failed charging break.');
  const inserted=!base.context.stops.some(stop=>stop.id===input.backupStopId),strip=rows=>rows.filter(row=>!inserted||row.stopId!==input.backupStopId&&row.id!==input.backupStopId);
  const baseContext=structuredClone(baseSource.context),changedContext=structuredClone(source.context);
  changedContext.stops=strip(changedContext.stops);changedContext.schedule.stops=strip(changedContext.schedule.stops);changedContext.restSeconds=strip(changedContext.restSeconds);if(changedContext.arrivalWindows)changedContext.arrivalWindows.stops=strip(changedContext.arrivalWindows.stops);
  if(!isDeepStrictEqual(changedContext,baseContext)||!isDeepStrictEqual(strip(source.energy.stops),baseSource.energy.stops)||!isDeepStrictEqual(strip(source.energy.evSessions??[]),baseSource.energy.evSessions??[]))fail('Keep every original stop, meal, stay, purchase and timing declaration while adding the backup.');
  if(!Array.isArray(input.priorPath)||input.priorPath.length!==index)fail('Declare every preceding actual purchase or skip.');
  const failedSelectors=(source.energy.evSessions??[]).filter(row=>row.stopId===input.failedStopId),backupSelectors=(source.energy.evSessions??[]).filter(row=>row.stopId===input.backupStopId);
  if(source.energy.stops[index].energyOffers.length!==1||source.energy.stops[targetIndex].energyOffers.length!==1||failedSelectors.length!==1||backupSelectors.length!==1||failedSelectors[0].vehicleId!==backupSelectors[0].vehicleId||failedSelectors[0].plug!==backupSelectors[0].plug)fail('Choose exact private sessions for the same vehicle and connector.');
  const evidence=(prepared.metadata.evSessions??[]),selectedEvidence=[failedSelectors[0],backupSelectors[0]].map(s=>evidence.find(row=>row.stopId===s.stopId&&row.offerId===s.offerId));
  if(selectedEvidence.some(row=>row?.status!=='estimated'))fail('Recheck current private charging source evidence before qualifying the backup.');
  const deadline=Math.min(Date.parse(base.metadata.quoteExpiresAt),Date.parse(prepared.metadata.quoteExpiresAt));
  const journey=structuredClone(source),failed=journey.energy.stops[index];failed.energyRequired=false;failed.energyOffers=[];failed.elapsedSeconds=input.failedAttemptMinutes*60;
  journey.energy.evSessions=journey.energy.evSessions.filter(row=>row.stopId!==input.failedStopId);
  journey.context.schedule.stops[index].breakMinutes=input.failedRestMinutes;journey.context.schedule.stops[index].activitySeconds=input.failedAttemptMinutes*60;journey.context.restSeconds[index].seconds=input.failedRestMinutes*60;
  // The earlier actual selection is fixed, never re-ranked to rescue a failure.
  for(let position=0;position<index;position++){
   const path=input.priorPath[position],stop=journey.energy.stops[position];
   if(!exact(path,['stopId','offerId','startInstant'])||path.stopId!==stop.id)fail('Keep the exact preceding ordered session path.');
   if(path.offerId===null){if(stop.energyRequired)fail('A required preceding successful purchase cannot be skipped.');stop.energyOffers=[];}
   else {const offers=stop.energyOffers.filter(offer=>offer.id===path.offerId);if(offers.length!==1)fail('Keep a current private earlier session.');stop.energyOffers=offers;stop.energyRequired=true;}
  }
  journey.energy.evSessions=journey.energy.evSessions.filter(row=>journey.energy.stops.find(stop=>stop.id===row.stopId)?.energyOffers.some(offer=>offer.id===row.offerId));
  /** @type {any} */ const arrival=arrivalService.evArrival({journey,stopId:input.backupStopId,priorPath:[...structuredClone(input.priorPath),{stopId:input.failedStopId,offerId:null,startInstant:null}]});
  base.checkFresh();prepared.checkFresh();if(!Number.isFinite(deadline)||deadline<=now())fail('The original charging evidence expired during qualification.');
  const common={scope:'failed-primary-pretrip-under-declared-assumptions',failedStopId:input.failedStopId,backupStopId:input.backupStopId,failedPurchaseIncluded:false,stationAvailability:'unverified',stationAccess:'unverified',vehicleCompatibility:'user-declared',quoteExpiresAt:new Date(deadline).toISOString(),fullProductReady:false};
  if(arrival.status!=='ready')return {...common,status:arrival.status,reason:arrival.status==='no-feasible'?'backup-not-reachable':arrival.reason,arrival};
  if(selectedEvidence[1].fromMilliUnits!==arrival.fromMilliUnits||selectedEvidence[1].startTimeMinutes!==arrival.startTimeMinutes)return {...common,status:'incomplete',reason:'backup-session-needs-refresh',arrival};
  const assessment=journeyService.journeyTrip(journey),qualified=(assessment.plans??[]).filter(plan=>plan.constraintsComplete===true&&plan.budgetStatus!=='exceeded'&&plan.actions.some(action=>action.stopId===input.backupStopId&&action.offerId===backupSelectors[0].offerId)&&!plan.actions.some(action=>action.stopId===input.failedStopId)&&input.priorPath.every(path=>path.offerId===null?!plan.actions.some(action=>action.stopId===path.stopId):plan.actions.some(action=>action.stopId===path.stopId&&action.offerId===path.offerId&&action.startInstant===path.startInstant)));
  base.checkFresh();prepared.checkFresh();base.checkEvSessionsCurrent();prepared.checkEvSessionsCurrent();
  if(!Number.isFinite(deadline)||deadline<=now())fail('The original charging evidence expired during qualification.');
  if(assessment.status!=='ready'||assessment.search.exhaustive!==true||!qualified.length)return {...common,status:'no-feasible',reason:'backup-whole-trip-no-feasible',arrival,assessment};
  return {...common,status:'ready',arrival,assessment:{...assessment,plans:qualified},journey,disclosure:'Backup reachability uses declared consumption and reserve after removing the failed purchase. Attempt time and rest are your declarations. Existing meals, stays and previous selected sessions remain bound. Availability, legal entrance access, compatibility and arrival tariffs are unverified; this is a pre-trip contingency, not live progress recovery.'};
 }
 async function evBackupComparison(input){
  if(!exact(input,['backup','comparison'])||typeof compareItinerary!=='function')fail('Recheck the exact failed-primary scenario before comparing its backup.');
  const qualification=evBackup(input.backup),candidates=input.comparison?.candidates;
  if(qualification.status!=='ready'||!('journey' in qualification)||!Array.isArray(candidates)||candidates.length!==1||!isDeepStrictEqual(candidates[0].journey,qualification.journey)||candidates[0].tolls!=='unknown')fail('Compare exactly one qualified backup journey without additional toll discovery.');
  const result=await compareItinerary(input.comparison);
  const current=evBackup(input.backup),expiry=Math.min(Date.parse(result.quoteExpiresAt),Date.parse(current.quoteExpiresAt));
  if(current.status!=='ready'||!Number.isFinite(expiry)||expiry<=now())fail('The original failure scenario expired during comparison.');
  return {...result,quoteExpiresAt:new Date(expiry).toISOString()};
 }
 return {evBackup,evBackupComparison};
}
