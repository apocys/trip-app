import {normalizeTripStops} from './trip-stops.mjs';
import {buildNavigationHandoffs} from './navigation.mjs';

export const NAVIGATION_APPS=Object.freeze(['google','waze','apple','organic']);
const appKey='miloroute.navigation-app.v1';
const navigationStops=stops=>stops.map(stop=>({label:stop.point.label,coordinates:/** @type {[number,number]} */([...stop.point.coordinates])}));
function tripDate(value){
 if(value==='')return value;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw new TypeError('Invalid departure date.');
 return value;
}
/** User-declared progress follows addresses/order/date, never a road quote or a GPS fix. */
export function navigationJourneyIdentity(snapshot,departureDate=''){
 const stops=normalizeTripStops(snapshot?.stops??[]);
 const handoffs=buildNavigationHandoffs({origin:snapshot?.origin,destination:snapshot?.destination,stops:navigationStops(stops)});
 return JSON.stringify({departureDate:tripDate(departureDate),origin:handoffs.legs[0].origin,stops:stops.map((stop,index)=>({id:stop.id,kind:stop.kind,point:handoffs.legs[index].destination})),destination:handoffs.legs.at(-1).destination});
}
export function normalizeNavigationProgress(value,snapshot,departureDate=''){
 try{
  const itineraryKey=navigationJourneyIdentity(snapshot,departureDate),total=(snapshot.stops??[]).length+1;
  if(value?.schemaVersion!==1||value.itineraryKey!==itineraryKey||!Number.isInteger(value.reachedCount)||value.reachedCount<0||value.reachedCount>total)return null;
  return {schemaVersion:1,itineraryKey,reachedCount:value.reachedCount};
 }catch{return null;}
}
export function projectNavigationJourney(snapshot,departureDate='',progress=null){
 const itineraryKey=navigationJourneyIdentity(snapshot,departureDate),stops=normalizeTripStops(snapshot.stops??[]),handoffs=buildNavigationHandoffs({origin:snapshot.origin,destination:snapshot.destination,stops:navigationStops(stops)});
 const reachedCount=normalizeNavigationProgress(progress,snapshot,departureDate)?.reachedCount??0,complete=reachedCount===handoffs.legs.length;
 const leg=complete?null:handoffs.legs[reachedCount];
 let links=null;
 if(leg){
  // Google/Apple select the device's start; Organic's reviewed API needs two explicit points.
  const google=new URL(leg.googleUrl);google.searchParams.delete('origin');
  const apple=new URL(leg.appleUrl);apple.searchParams.delete('saddr');
  links={google:google.href,waze:leg.wazeUrl,apple:apple.href,organic:leg.organicAppUrl};
 }
 return {itineraryKey,reachedCount,total:handoffs.legs.length,complete,leg,links,stopId:complete?null:stops[reachedCount]?.id??null,handoffs,progress:{schemaVersion:1,itineraryKey,reachedCount}};
}
export function moveNavigationProgress(snapshot,departureDate,progress,direction){
 const current=projectNavigationJourney(snapshot,departureDate,progress);
 if(direction!==1&&direction!==-1)throw new TypeError('Progress changes require a deliberate next or undo action.');
 return {...current.progress,reachedCount:Math.max(0,Math.min(current.total,current.reachedCount+direction))};
}
export function readNavigationApp(storage){try{const value=(storage??globalThis.localStorage).getItem(appKey);return NAVIGATION_APPS.includes(value)?value:'google';}catch{return 'google';}}
export function saveNavigationApp(value,storage){if(!NAVIGATION_APPS.includes(value))return false;try{(storage??globalThis.localStorage).setItem(appKey,value);return true;}catch{return false;}}
