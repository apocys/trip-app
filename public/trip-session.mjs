import {roadSnapshotForStorage,validRoadSnapshot} from './route-drafts.mjs';
const key='miloroute.trip-session.v1',maximum=1500000;
const fields=['locationOrigin','locationDestination','departureDate','adults','children','rooms','dailyHours','nightBudget','tripBudget','vehicle','continuousMinutes','food'];
/** Tab-local unfinished work. No quotes, reservations authority or starting energy survive reload. */
export function normalizeTripSession(value){
 if(value?.version!==1||!Number.isFinite(value.updatedAt)||Date.now()-value.updatedAt>12*3600000||value.updatedAt>Date.now()+60000)return null;
 const form=Object.fromEntries(fields.filter(key=>typeof value.form?.[key]==='string'&&value.form[key].length<=240).map(key=>[key,value.form[key]]));
 let snapshot=null;try{if(validRoadSnapshot(value.snapshot))snapshot=roadSnapshotForStorage(value.snapshot,{departureDate:form.departureDate});}catch{}
 const energy=Object.fromEntries(['capacity','reserve','consumption','minimum','timeValue','maxExtra','minimumBreak','minimumOvernight'].filter(key=>typeof value.energy?.[key]==='string'&&value.energy[key].length<=14).map(key=>[key,value.energy[key]]));
 return {version:1,updatedAt:value.updatedAt,form,amenities:Array.isArray(value.amenities)?value.amenities.filter(item=>['parking','petFriendly','stepFreeAccess'].includes(item)).slice(0,3):[],requireEv:value.requireEv===true,energy,snapshot,questions:{step:['timing','party','vehicle'].includes(value.questions?.step)?value.questions.step:null,purpose:value.questions?.purpose==='profile'?'profile':'trip'},vehicleConfirmed:value.vehicleConfirmed===true,dismissedProfileInvitation:typeof value.dismissedProfileInvitation==='string'&&value.dismissedProfileInvitation.length<=50000?value.dismissedProfileInvitation:null,stage:['trip','choose','ready'].includes(value.stage)?value.stage:'trip',schedule:{departureTime:/^\d{2}:\d{2}$/.test(value.schedule?.departureTime)?value.schedule.departureTime:null,timeZone:['Europe/Paris','Europe/Madrid','Europe/London','UTC'].includes(value.schedule?.timeZone)?value.schedule.timeZone:'Europe/Paris'}};
}
export function readTripSession(storage=undefined){try{const raw=(storage??globalThis.sessionStorage).getItem(key);return raw&&raw.length<=maximum?normalizeTripSession(JSON.parse(raw)):null;}catch{return null;}}
export function saveTripSession(value,storage=undefined){try{const normalized=normalizeTripSession({...value,version:1,updatedAt:Date.now()}),raw=JSON.stringify(normalized);if(raw.length>maximum)return false;(storage??globalThis.sessionStorage).setItem(key,raw);return true;}catch{return false;}}
export function clearTripSession(storage=undefined){try{(storage??globalThis.sessionStorage).removeItem(key);return true;}catch{return false;}}
