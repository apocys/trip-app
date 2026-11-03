/** Device-local recovery only. This module neither reads a legacy origin nor makes requests. */
import {readRoadHistory} from './route-drafts.mjs';
import {normalizeTravellerProfile} from './traveller-profiles.mjs';
import {normalizePersonalStops} from './personal-stops.mjs';
export const MIGRATION_KEYS=Object.freeze(['miloroute.road-drafts.v1','miloroute.traveller-profile.v1','miloroute.personal-stops.v1','miloroute.saved-trips.v1']);
const limits=[4500000,8192,96000,4500000];
function checkBag(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!MIGRATION_KEYS.includes(key)))throw new TypeError('Unsupported recovery keys');
 for(const [index,key]of MIGRATION_KEYS.entries())if(input[key]!==null&&typeof input[key]!=='string'||typeof input[key]==='string'&&input[key].length>limits[index])throw new TypeError('Recovery storage is missing or too large');
}
function normalized(key,raw){
 if(key===MIGRATION_KEYS[0]){
  const history=readRoadHistory({getItem:()=>raw});if(history.status!=='ready'||new Set(history.drafts.map(row=>row.id)).size!==history.drafts.length)throw new TypeError('Invalid saved roads');
  return JSON.stringify(history.drafts.map(row=>({...row,snapshot:{...row.snapshot,historical:true}})));
 }
 if(key===MIGRATION_KEYS[1]){const value=JSON.parse(raw);if(value?.version!==1)throw new TypeError('Unsupported profile');return JSON.stringify(normalizeTravellerProfile(value));}
 if(key===MIGRATION_KEYS[2])return JSON.stringify(normalizePersonalStops(JSON.parse(raw)));
 throw new TypeError('Unsupported recovery schema');
}
/** Plan against the exact backed-up destination. Different existing values are never replaced. */
export function prepareOriginMigration(source,destination){
 let bagError=false;try{checkBag(source);checkBag(destination);}catch(error){
  if(Object.keys(source??{}).some(key=>!MIGRATION_KEYS.includes(key))||Object.keys(destination??{}).some(key=>!MIGRATION_KEYS.includes(key)))throw error;
  bagError=true;
 }
 const entries=MIGRATION_KEYS.map((key,index)=>{
  const raw=source?.[key],expected=destination?.[key]??null;
  if(raw===null)return {key,action:'empty'};
  if(index===3)return {key,action:'retained'};
  try{
   if(bagError)throw new TypeError('Invalid recovery storage');
   const value=normalized(key,raw);if(value.length>limits[index])throw new TypeError('Normalized recovery exceeds its bound');
   return {key,value,expected,action:expected===value?'present':expected===null?'write':'conflict',...(index===0?{historical:true}:{})};
  }catch{return {key,action:'invalid'};}
 });
 return {version:1,valid:!bagError&&!entries.some(entry=>entry.action==='invalid'),sampleHistoryRetained:entries[3].action==='retained',entries};
}
/** Native code must commit its private atomic backup before invoking this function. */
export function applyOriginMigration(plan,storage){
 if(plan?.version!==1||plan.valid!==true||!Array.isArray(plan.entries)||plan.entries.length!==MIGRATION_KEYS.length)throw new TypeError('Invalid recovery plan');
 for(const [index,entry]of plan.entries.entries()){
  if(entry.key!==MIGRATION_KEYS[index]||!['empty','retained','write','present','conflict'].includes(entry.action))throw new TypeError('Unsupported recovery plan');
  if(['write','present','conflict'].includes(entry.action)&&(index===3||typeof entry.value!=='string'||entry.value.length>limits[index]||normalized(entry.key,entry.value)!==entry.value))throw new TypeError('Unvalidated recovery value');
 }
 const result={imported:0,alreadyPresent:0,conflicts:0,retained:0,historicalRoads:true};
 for(const entry of plan.entries){
  if(entry.action==='empty')continue;
  if(entry.action==='retained'){result.retained++;continue;}
  if(entry.action==='conflict'){result.conflicts++;continue;}
  const current=storage.getItem(entry.key);if(current===entry.value){result.alreadyPresent++;continue;}
  if(current!==entry.expected||current!==null)throw new Error('Recovery destination changed');
  try{storage.setItem(entry.key,entry.value);if(storage.getItem(entry.key)!==entry.value)throw new Error('Readback differs');}catch{throw new Error('Recovery write failed; the private backup and original source are retained');}
  result.imported++;
 }
 return result;
}
