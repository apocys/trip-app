import { validPoint } from './locations.mjs';
const key='miloroute.road-drafts.v1';
export function validRoadSnapshot(snapshot) {
  return Boolean(snapshot && validPoint(snapshot.origin) && validPoint(snapshot.destination) && typeof snapshot.selectedRouteId==='string' && snapshot.result?.dataMode==='provider-reference' && Array.isArray(snapshot.result.routes) && snapshot.result.routes.length>0 && snapshot.result.routes.length<=3 && snapshot.result.routes.every(route=>typeof route.id==='string' && route.id.length<=100 && Number.isFinite(route.distanceMeters) && route.distanceMeters>=0 && Number.isFinite(route.durationSeconds) && route.durationSeconds>=0 && route.geometry?.type==='LineString' && Array.isArray(route.geometry.coordinates) && route.geometry.coordinates.length>=2 && route.geometry.coordinates.length<=20000 && route.geometry.coordinates.every(coordinates=>validPoint({label:'route',coordinates}))) && snapshot.result.routes.some(route=>route.id===snapshot.selectedRouteId));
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
    && typeof prefs.requireEvCharging==='boolean'
    && strings(prefs.foodPreferences,['vegetarian','vegan','halal','glutenFree'])
    && strings(prefs.requiredAmenities,['parking','petFriendly','stepFreeAccess']));
}
export function readRoadDrafts(storage=globalThis.localStorage) {
  try {
    const source=storage.getItem(key)??'[]';if(source.length>4500000)return [];
    const data=JSON.parse(source);return Array.isArray(data)?data.filter(draft=>draft && typeof draft.id==='string' && typeof draft.name==='string' && draft.name.length>0 && draft.name.length<=70 && typeof draft.savedAt==='string' && validRoadSnapshot(draft.snapshot) && validRoadPreferences(draft.preferences)).slice(0,10):[];
  } catch {return [];}
}
export function saveRoadDraft({name,snapshot,preferences},storage=globalThis.localStorage) {
  if(typeof name!=='string'||!name.trim()||name.length>70||!validRoadSnapshot(snapshot)||!validRoadPreferences(preferences))return false;
  try {const record={id:globalThis.crypto.randomUUID(),name:name.trim(),snapshot,preferences,savedAt:new Date().toISOString()};storage.setItem(key,JSON.stringify([record,...readRoadDrafts(storage)].slice(0,10)));return true;}catch{return false;}
}
export function deleteRoadDraft(id,storage=globalThis.localStorage) {try{storage.setItem(key,JSON.stringify(readRoadDrafts(storage).filter(draft=>draft.id!==id)));return true;}catch{return false;}}
export function clearRoadDrafts(storage=globalThis.localStorage) {try{storage.removeItem(key);return true;}catch{return false;}}
