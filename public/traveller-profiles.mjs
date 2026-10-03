import {parseEnergyDecimal} from './energy-plan-ui.mjs';
import {normalizeMealPreferences} from './meal-agenda.mjs';
import {CHARGING_CONNECTORS,CHARGING_POWER_FILTERS} from './charging-search.mjs';

const storageKey='miloroute.traveller-profile.v1';
const maximumStoredLength=8192;
const energyFields=['capacity','reserve','consumption','minimum','timeValue','maxExtra'];
const foodChoices=['vegetarian','vegan','halal','glutenFree'];
const amenityChoices=['parking','petFriendly','stepFreeAccess'];
const invalid=()=>{throw new TypeError('traveller-profile');};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max?value:invalid();
function choices(value,allowed,maximum){
 if(!Array.isArray(value)||value.length>maximum||new Set(value).size!==value.length||[...value].some(item=>!allowed.includes(item)))invalid();
 return [...value];
}
function canonicalDecimal(value,places,max){
 if(value===undefined)return '';
 if(typeof value!=='string')invalid();
 if(value.trim()==='')return '';
 const scaled=parseEnergyDecimal(value,places,max);if(scaled===null)invalid();
 if(places===0)return String(scaled);
 const scale=10**places,whole=Math.floor(scaled/scale),fraction=String(scaled%scale).padStart(places,'0').replace(/0+$/,'');
 return `${whole}${fraction?`.${fraction}`:''}`;
}
function normalizeEnergy(input){
 if(!record(input))invalid();
 /** @type {Record<string,string>} */
 const result={};
 for(const field of energyFields){
  const places=field==='maxExtra'?0:field==='timeValue'?2:3;
  result[field]=canonicalDecimal(input[field],places,field==='maxExtra'?525600:field==='timeValue'?10000000:field==='consumption'?2000000:1000000000);
 }
 if(result.capacity==='0'||result.consumption==='0')invalid();
 if(result.capacity!=='')for(const field of ['reserve','minimum'])if(result[field]!==''&&parseEnergyDecimal(result[field])>parseEnergyDecimal(result.capacity))invalid();
 return result;
}

/** Project only reusable declarations. Positions, energy at departure and source offers are never retained. */
export function normalizeTravellerProfile(input){
 if(!record(input)||input.version!==undefined&&input.version!==1||!record(input.party)||!record(input.vehicle)||!record(input.preferences))invalid();
 if(typeof input.name!=='string')invalid();
 const name=input.name.trim();if(!name||name.length>50||/[\u0000-\u001f\u007f]/.test(name))invalid();
 const party={adults:integer(input.party.adults,1,6),children:integer(input.party.children,0,4),rooms:integer(input.party.rooms,1,3)};
 if(!['petrol','diesel','ev'].includes(input.vehicle.kind))invalid();
 /** @type {{kind:string,energy?:Record<string,string>,fuelGrade?:string,charging?:{connector:string,minPowerKw:number}}} */
 const vehicle={kind:input.vehicle.kind,...(input.vehicle.energy===undefined?{}:{energy:normalizeEnergy(input.vehicle.energy)})};
 if(Object.hasOwn(input.vehicle,'fuelGrade')){
  const supported=vehicle.kind==='petrol'?['E10','E85','SP95','SP98']:vehicle.kind==='diesel'?['Gazole']:[];
  if(!supported.includes(input.vehicle.fuelGrade))invalid();vehicle.fuelGrade=input.vehicle.fuelGrade;
 }
 if(Object.hasOwn(input.vehicle,'charging')){
  const value=input.vehicle.charging;
  if(vehicle.kind!=='ev'||!record(value)||!CHARGING_CONNECTORS.includes(value.connector)||!CHARGING_POWER_FILTERS.includes(value.minPowerKw))invalid();
  vehicle.charging={connector:value.connector,minPowerKw:value.minPowerKw};
 }
 const optional={};
 if(Object.hasOwn(input,'mealPreferences'))optional.mealPreferences=normalizeMealPreferences(input.mealPreferences);
 if(Object.hasOwn(input,'driverRest')){
  if(!record(input.driverRest))invalid();
  optional.driverRest=Object.fromEntries(['minimumBreakMinutes','minimumOvernightRestMinutes'].map(key=>[key,input.driverRest[key]===null?null:integer(input.driverRest[key],1,1440)]));
 }
 const source=input.preferences;
 const totalBudgetCents=source.totalBudgetCents===null?null:integer(source.totalBudgetCents,0,10000000);
 const daily=source.maxDailyDrivingHours;if(typeof daily!=='number'||!Number.isFinite(daily)||daily<4||daily>9||!Number.isInteger(daily*2))invalid();
 if(![90,120,150].includes(source.maxContinuousDrivingMinutes))invalid();
 const nightly=integer(source.overnightBudgetCents,4000,100000);if(nightly%500!==0||typeof source.requireEvCharging!=='boolean')invalid();
 return {version:1,name,party,vehicle,preferences:{totalBudgetCents,maxDailyDrivingHours:daily,maxContinuousDrivingMinutes:source.maxContinuousDrivingMinutes,overnightBudgetCents:nightly,foodPreferences:choices(source.foodPreferences,foodChoices,1),requiredAmenities:choices(source.requiredAmenities,amenityChoices,3),requireEvCharging:source.requireEvCharging},...optional};
}

/** Resolve default storage inside the guard: browsers can deny even access to its getter. */
export function readTravellerProfile(storage=undefined){
 try{
  const target=storage===undefined?globalThis.localStorage:storage;
  const raw=target.getItem(storageKey);if(typeof raw!=='string'||raw.length>maximumStoredLength)return null;
  const input=JSON.parse(raw);if(input?.version!==1)return null;
  return normalizeTravellerProfile(input);
 }catch{return null;}
}
export function saveTravellerProfile(input,storage=undefined){
 try{
  const value=JSON.stringify(normalizeTravellerProfile(input));
  const target=storage===undefined?globalThis.localStorage:storage;target.setItem(storageKey,value);return true;
 }catch{return false;}
}
export function clearTravellerProfile(storage=undefined){
 try{
  const target=storage===undefined?globalThis.localStorage:storage;target.removeItem(storageKey);return true;
 }catch{return false;}
}
