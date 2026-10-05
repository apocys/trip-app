import { validPoint } from './locations.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {normalizeTripSchedule} from './trip-schedule.mjs';
import {normalizeTripExpenses} from './trip-expenses.mjs';
import {normalizeTripMeals,tripMealsForStorage} from './trip-meals.mjs';
import {normalizeNavigationProgress} from './navigation-progress.mjs';
import {normalizeMealPreferences} from './meal-agenda.mjs';
import {locationHistoryForStorage} from './location-history.mjs';
const key='miloroute.road-drafts.v1',MAX_ROAD_DRAFTS=10,MAX_HISTORY_CHARS=4500000;
export function validRoadSnapshot(snapshot) {
  try {
    const stops=normalizeTripStops(snapshot?.stops??[]),waypoints=tripWaypointPoints(stops);
    if(!stops.length&&snapshot?.result?.waypoints!==undefined&&JSON.stringify(snapshot.result.waypoints)!=='[]')return false;
    if(stops.length&&(JSON.stringify(snapshot?.result?.waypoints)!==JSON.stringify(waypoints)||snapshot?.result?.routes?.some(route=>!Array.isArray(route.legs)||route.legs.length!==stops.length+1||route.legs.some(leg=>!Number.isFinite(leg.distanceMeters)||leg.distanceMeters<0||!Number.isFinite(leg.durationSeconds)||leg.durationSeconds<0))))return false;
  }catch{return false;}
  return Boolean(snapshot && validPoint(snapshot.origin) && validPoint(snapshot.destination) && typeof snapshot.selectedRouteId==='string' && snapshot.result?.dataMode==='provider-reference' && Array.isArray(snapshot.result.routes) && snapshot.result.routes.length>0 && snapshot.result.routes.length<=3 && snapshot.result.routes.every(route=>typeof route.id==='string' && route.id.length<=100 && Number.isFinite(route.distanceMeters) && route.distanceMeters>=0 && Number.isFinite(route.durationSeconds) && route.durationSeconds>=0 && route.geometry?.type==='LineString' && Array.isArray(route.geometry.coordinates) && route.geometry.coordinates.length>=2 && route.geometry.coordinates.length<=20000 && route.geometry.coordinates.every(coordinates=>validPoint({label:'route',coordinates}))) && snapshot.result.routes.some(route=>route.id===snapshot.selectedRouteId));
}
function publicSourceUrl(value) {
  try {
    if(typeof value!=='string'||value.length>2000)return null;
    const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)return null;
    url.search='';url.hash='';return url.href;
  }catch{return null;}
}
function preferencesForStorage(request) {
  const {destination,departureDate,party,vehicle,preferences}=request;
  return {destination,departureDate,party:{adults:party.adults,children:party.children,rooms:party.rooms},vehicle:{kind:vehicle.kind},preferences:{...(preferences.totalBudgetCents!==undefined?{totalBudgetCents:preferences.totalBudgetCents}:{}),maxDailyDrivingHours:preferences.maxDailyDrivingHours,maxContinuousDrivingMinutes:preferences.maxContinuousDrivingMinutes,overnightBudgetCents:preferences.overnightBudgetCents,foodPreferences:[...preferences.foodPreferences],requiredAmenities:[...preferences.requiredAmenities],requireEvCharging:preferences.requireEvCharging}};
}
/** Invalid optional timing assumptions are omitted without discarding a valid road. */
function scheduleForStorage(snapshot,stops) {
  try {return Object.hasOwn(snapshot,'schedule')?{schedule:normalizeTripSchedule(snapshot.schedule,stops)}:{};}catch{return {};}
}
function expensesForStorage(snapshot) {
  try{return Object.hasOwn(snapshot,'expenses')?{expenses:normalizeTripExpenses(snapshot.expenses)}:{};}catch{return {};}
}
function mealsForStorage(snapshot,stops) {
  try{return Object.hasOwn(snapshot,'meals')?{meals:tripMealsForStorage(snapshot.meals,stops)}:{};}catch{return {};}
}
function mealPreferencesForStorage(snapshot) {
  try{return Object.hasOwn(snapshot,'mealPreferences')?{mealPreferences:normalizeMealPreferences(snapshot.mealPreferences)}:{};}catch{return {};}
}
/** Explicit device-local history stores roads and user notes, never provider quotes, tickets or calculated arrival times. */
/** @param {any} snapshot @param {{departureDate?:string}} options */
export function roadSnapshotForStorage(snapshot,{departureDate}={}) {
  if(!validRoadSnapshot(snapshot))throw new TypeError('Invalid road snapshot.');
  const point=value=>{const locationHistory=locationHistoryForStorage(value);return {label:value.label,coordinates:[...value.coordinates],...(locationHistory?{locationHistory}:{}),...(typeof value.id==='string'&&value.id.length<=100?{id:value.id}:{}),...(value.source&&typeof value.source.name==='string'&&publicSourceUrl(value.source.url)?{source:{name:value.source.name.slice(0,240),url:publicSourceUrl(value.source.url)}}:{})};};
  const stops=normalizeTripStops(snapshot.stops??[]),result=snapshot.result;
  const navigationProgress=departureDate===undefined?null:normalizeNavigationProgress(snapshot.navigationProgress,snapshot,departureDate);
  const source={};
  for(const key of ['name','attribution'])if(typeof result.source?.[key]==='string'&&result.source[key].length<=1000)source[key]=result.source[key];
  for(const key of ['url','fixMapUrl','termsUrl']){const url=publicSourceUrl(result.source?.[key]);if(url)source[key]=url;}
  return {origin:point(snapshot.origin),destination:point(snapshot.destination),stops,...(navigationProgress?{navigationProgress}:{}),...scheduleForStorage(snapshot,stops),...mealsForStorage(snapshot,stops),...mealPreferencesForStorage(snapshot),...expensesForStorage(snapshot),selectedRouteId:snapshot.selectedRouteId,result:{status:'ready',dataMode:'provider-reference',waypoints:tripWaypointPoints(stops),routes:result.routes.map(route=>({id:route.id,distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds,geometry:{type:'LineString',coordinates:route.geometry.coordinates.map(coordinates=>[...coordinates])},...(Array.isArray(route.legs)?{legs:route.legs.map(leg=>({distanceMeters:leg.distanceMeters,durationSeconds:leg.durationSeconds}))}:{}),tolls:{status:'unknown',costCents:null},fuelCostCents:null,chargingCostCents:null})),source,fetchedAt:typeof result.fetchedAt==='string'?result.fetchedAt:null,disclosure:typeof result.disclosure==='string'?result.disclosure.slice(0,2000):'',snappedPoints:Array.isArray(result.snappedPoints)?result.snappedPoints.slice(0,10).map(value=>value&&validPoint({label:'point',coordinates:value.coordinates})?{coordinates:[...value.coordinates],distanceMeters:Number.isFinite(value.distanceMeters)&&value.distanceMeters>=0?value.distanceMeters:null}:null):[]}};
}
export function validRoadPreferences(request) {
  const party=request?.party,vehicle=request?.vehicle,prefs=request?.preferences;
  const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
  const strings=(items,allowed)=>Array.isArray(items)&&items.length<=allowed.length&&items.every(item=>allowed.includes(item));
  const date=request?.departureDate;
  return Boolean(party&&vehicle&&prefs&&['Barcelona','Nice'].includes(request.destination)
    && typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date
    && integer(party.adults,1,6)&&integer(party.children,0,4)&&integer(party.rooms,1,3)
    && ['petrol','diesel','ev'].includes(vehicle.kind)
    && Number.isFinite(prefs.maxDailyDrivingHours)&&prefs.maxDailyDrivingHours>=4&&prefs.maxDailyDrivingHours<=9
    && integer(prefs.overnightBudgetCents,4000,100000)&&[90,120,150].includes(prefs.maxContinuousDrivingMinutes)
    && (prefs.totalBudgetCents===undefined||prefs.totalBudgetCents===null||integer(prefs.totalBudgetCents,0,10000000))
    && typeof prefs.requireEvCharging==='boolean'
    && strings(prefs.foodPreferences,['vegetarian','vegan','halal','glutenFree'])
    && strings(prefs.requiredAmenities,['parking','petFriendly','stepFreeAccess']));
}
/** Read failures must propagate inside mutations so an unreadable history cannot be overwritten. */
function storedRoadDrafts(storage) {
  const source=storage.getItem(key)??'[]';if(typeof source!=='string'||source.length>MAX_HISTORY_CHARS)throw new TypeError('Road history is too large.');
  const data=JSON.parse(source);if(!Array.isArray(data)||data.length>MAX_ROAD_DRAFTS||!data.every(draft=>draft && typeof draft.id==='string' && typeof draft.name==='string' && draft.name.length>0 && draft.name.length<=70 && typeof draft.savedAt==='string' && validRoadSnapshot(draft.snapshot) && validRoadPreferences(draft.preferences)))throw new TypeError('Invalid road history.');return data.map(draft=>({id:draft.id,name:draft.name,savedAt:draft.savedAt,snapshot:roadSnapshotForStorage(draft.snapshot,{departureDate:draft.preferences.departureDate}),preferences:preferencesForStorage(draft.preferences)}));
}
/** Browsers may deny the storage getter itself; resolve it only inside the guard. */
/** @returns {{status:'ready'|'unavailable',drafts:ReturnType<typeof storedRoadDrafts>}} */
export function readRoadHistory(storage=undefined) {
  try {return {status:'ready',drafts:storedRoadDrafts(storage===undefined?globalThis.localStorage:storage)};}catch{return {status:'unavailable',drafts:[]};}
}
/** Preserve the existing array API for planning and navigation callers. */
export function readRoadDrafts(storage=undefined) {return readRoadHistory(storage).drafts;}
/** Valid full history retains the established newest-ten Save policy; reads never truncate. */
export function saveRoadDraft({name,snapshot,preferences},storage=undefined) {
  if(typeof name!=='string'||!name.trim()||name.length>70||!validRoadSnapshot(snapshot)||!validRoadPreferences(preferences))return false;
  try {if(Object.hasOwn(snapshot,'mealPreferences'))normalizeMealPreferences(snapshot.mealPreferences);const target=storage===undefined?globalThis.localStorage:storage;const record={id:globalThis.crypto.randomUUID(),name:name.trim(),snapshot:roadSnapshotForStorage(snapshot,{departureDate:preferences.departureDate}),preferences:preferencesForStorage(preferences),savedAt:new Date().toISOString()};const serialized=JSON.stringify([record,...storedRoadDrafts(target)].slice(0,MAX_ROAD_DRAFTS));if(serialized.length>MAX_HISTORY_CHARS)return false;target.setItem(key,serialized);return true;}catch{return false;}
}
export function deleteRoadDraft(id,storage=undefined) {try{const target=storage===undefined?globalThis.localStorage:storage;target.setItem(key,JSON.stringify(storedRoadDrafts(target).filter(draft=>draft.id!==id)));return true;}catch{return false;}}
export function clearRoadDrafts(storage=undefined) {try{const target=storage===undefined?globalThis.localStorage:storage;target.removeItem(key);return true;}catch{return false;}}
/** Only explicit Reached/Undo may update an opened saved trip's bounded declaration. */
export function updateRoadDraftProgress(id,progress,snapshot,departureDate,storage=undefined){
 try{
  const target=storage===undefined?globalThis.localStorage:storage,drafts=storedRoadDrafts(target),record=drafts.find(draft=>draft.id===id);
  if(!record||record.preferences.departureDate!==departureDate)return false;
  const current=normalizeNavigationProgress(progress,snapshot,departureDate),saved=normalizeNavigationProgress(progress,record.snapshot,departureDate);
  if(!current||!saved)return false;
  record.snapshot.navigationProgress=saved;target.setItem(key,JSON.stringify(drafts));return true;
 }catch{return false;}
}
