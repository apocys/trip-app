import {roadSnapshotForStorage,validRoadSnapshot} from './route-drafts.mjs';
import {validPoint} from './locations.mjs';
import {locationHistoryForStorage} from './location-history.mjs';
import {normalizeTripStops,tripStopsFingerprint} from './trip-stops.mjs';
import {emptyTripSchedule,normalizeTripSchedule} from './trip-schedule.mjs';
import {tripMealsForStorage} from './trip-meals.mjs';
import {normalizeMealPreferences} from './meal-agenda.mjs';
import {normalizeTripExpenses} from './trip-expenses.mjs';
const key='miloroute.trip-session.v1',maximum=1500000;
const fields=['locationOrigin','locationDestination','departureDate','adults','children','rooms','dailyHours','nightBudget','tripBudget','vehicle','continuousMinutes','food'];
function draftPoint(value){
 if(!validPoint(value))return null;
 const locationHistory=locationHistoryForStorage(value);
 return {label:value.label,coordinates:[...value.coordinates],...(locationHistory?{locationHistory}:{})};
}
/** Declarations remain recoverable while editing has invalidated the computed road. */
function tripDraftForStorage(value){
 let stops=[];try{stops=normalizeTripStops(value.stops??[]);}catch{}
 /** @type {{origin:any,destination:any,stops:any[],schedule?:any,meals?:any,mealPreferences?:any,expenses?:any}} */
 const draft={origin:draftPoint(value.origin),destination:draftPoint(value.destination),stops};
 for(const [field,normalize]of Object.entries({schedule:input=>normalizeTripSchedule({...emptyTripSchedule(stops),...input},stops),meals:input=>tripMealsForStorage(input,stops),mealPreferences:normalizeMealPreferences,expenses:normalizeTripExpenses})){
  try{if(value[field]!==undefined)draft[field]=normalize(value[field]);}catch{}
 }
 return draft;
}
/** Tab-local unfinished work. No quotes, reservations authority or starting energy survive reload. */
export function normalizeTripSession(value){
 if(value?.version!==1||!Number.isFinite(value.updatedAt)||Date.now()-value.updatedAt>12*3600000||value.updatedAt>Date.now()+60000)return null;
 const form=Object.fromEntries(fields.filter(key=>typeof value.form?.[key]==='string'&&value.form[key].length<=240).map(key=>[key,value.form[key]]));
 let snapshot=null;try{if(validRoadSnapshot(value.snapshot))snapshot=roadSnapshotForStorage(value.snapshot,{departureDate:form.departureDate});}catch{}
 const draft=tripDraftForStorage(value.draft??snapshot??{schedule:value.schedule});
 if(snapshot&&value.draft&&(['origin','destination'].some(key=>JSON.stringify(draft[key]?.coordinates)!==JSON.stringify(snapshot[key].coordinates))||tripStopsFingerprint(draft.stops)!==tripStopsFingerprint(snapshot.stops)))snapshot=null;
 const energy=Object.fromEntries(['capacity','reserve','consumption','minimum','timeValue','maxExtra','minimumBreak','minimumOvernight'].filter(key=>typeof value.energy?.[key]==='string'&&value.energy[key].length<=14).map(key=>[key,value.energy[key]]));
 return {version:1,updatedAt:value.updatedAt,form,amenities:Array.isArray(value.amenities)?value.amenities.filter(item=>['parking','petFriendly','stepFreeAccess'].includes(item)).slice(0,3):[],requireEv:value.requireEv===true,energy,snapshot,draft,questions:{step:['timing','party','vehicle'].includes(value.questions?.step)?value.questions.step:null,purpose:value.questions?.purpose==='profile'?'profile':'trip'},vehicleConfirmed:value.vehicleConfirmed===true,dismissedProfileInvitation:typeof value.dismissedProfileInvitation==='string'&&value.dismissedProfileInvitation.length<=50000?value.dismissedProfileInvitation:null,stage:['trip','choose','ready'].includes(value.stage)?value.stage:'trip',schedule:{departureTime:/^\d{2}:\d{2}$/.test(value.schedule?.departureTime)?value.schedule.departureTime:null,timeZone:['Europe/Paris','Europe/Madrid','Europe/London','UTC'].includes(value.schedule?.timeZone)?value.schedule.timeZone:'Europe/Paris'}};
}
export function readTripSession(storage=undefined){try{const raw=(storage??globalThis.sessionStorage).getItem(key);return raw&&raw.length<=maximum?normalizeTripSession(JSON.parse(raw)):null;}catch{return null;}}
export function saveTripSession(value,storage=undefined){try{const normalized=normalizeTripSession({...value,version:1,updatedAt:Date.now()}),raw=JSON.stringify(normalized);if(raw.length>maximum)return false;(storage??globalThis.sessionStorage).setItem(key,raw);return true;}catch{return false;}}
export function clearTripSession(storage=undefined){try{(storage??globalThis.sessionStorage).removeItem(key);return true;}catch{return false;}}
