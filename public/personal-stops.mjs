/** Personal declarations only. Provider ratings, prices and suitability are never stored here. */
export const PERSONAL_STOPS_STORAGE_KEY='miloroute.personal-stops.v1';
export const PERSONAL_STOPS_LIMIT=100;
const maximumLength=96000;
const invalid=()=>{throw new TypeError('personal-stops');};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const label=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=160&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);

/** An area and its nearby restaurant have independent identities and preferences. */
export function personalStopPlace(input){
 if(!record(input)||!label(input.name)||!['services','rest_area','restaurant','fast_food','cafe'].includes(input.kind))invalid();
 if(!Array.isArray(input.coordinates)||input.coordinates.length!==2||!input.coordinates.every(Number.isFinite)||Math.abs(input.coordinates[0])>180||Math.abs(input.coordinates[1])>90)invalid();
 let url;try{url=new URL(input.sourceUrl);}catch{invalid();}
 const match=/^\/(node|way|relation)\/([1-9]\d*)$/.exec(url.pathname);
 if(url.protocol!=='https:'||url.hostname!=='www.openstreetmap.org'||url.port||url.username||url.password||url.search||url.hash||!match||input.id!==`osm-${match[1]}-${match[2]}`)invalid();
 return {id:input.id,name:input.name,kind:input.kind,sourceUrl:url.href,coordinates:input.coordinates.slice()};
}
export function personalStopKey(input){const place=personalStopPlace(input);return JSON.stringify([place.sourceUrl,place.kind,place.coordinates]);}
export function normalizePersonalStops(input){
 if(!record(input)||input.version!==1||!Array.isArray(input.entries)||input.entries.length>PERSONAL_STOPS_LIMIT)invalid();
 const entries=input.entries.map(entry=>{
  if(!record(entry)||!['neutral','favourite','avoid'].includes(entry.preference)||entry.rating!==null&&(!Number.isInteger(entry.rating)||entry.rating<1||entry.rating>5))invalid();
  if(entry.preference==='neutral'&&entry.rating===null)invalid();
  if(typeof entry.updatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(entry.updatedAt)||!Number.isFinite(Date.parse(entry.updatedAt))||new Date(entry.updatedAt).toISOString()!==entry.updatedAt)invalid();
  return {place:personalStopPlace(entry.place),preference:entry.preference,rating:entry.rating,updatedAt:entry.updatedAt};
 });
 if(new Set(entries.map(entry=>personalStopKey(entry.place))).size!==entries.length)invalid();
 return {version:1,entries};
}
export function readPersonalStops(storage=undefined){
 try{const target=storage===undefined?globalThis.localStorage:storage,raw=target.getItem(PERSONAL_STOPS_STORAGE_KEY);if(typeof raw!=='string'||raw.length>maximumLength)return [];return normalizePersonalStops(JSON.parse(raw)).entries;}catch{return [];}
}
export function savePersonalStops(entries,storage=undefined){
 try{const value=JSON.stringify(normalizePersonalStops({version:1,entries}));if(value.length>maximumLength)return false;const target=storage===undefined?globalThis.localStorage:storage;target.setItem(PERSONAL_STOPS_STORAGE_KEY,value);return true;}catch{return false;}
}
export function clearPersonalStops(storage=undefined){try{const target=storage===undefined?globalThis.localStorage:storage;target.removeItem(PERSONAL_STOPS_STORAGE_KEY);return true;}catch{return false;}}
export function personalStopEntry(entries,input){
 try{const place=personalStopPlace(input),key=personalStopKey(place);return entries.find(entry=>personalStopKey(entry.place)===key&&entry.place.name===place.name)??null;}catch{return null;}
}
/** Soft ordering only: caller must establish suitability first and recheck the chosen stop. */
export function comparePersonalStops(entries,a,b){
 const score=place=>{const value=personalStopEntry(entries,place);if(!value)return 0;return (value.preference==='favourite'?100:value.preference==='avoid'?-100:0)+(value.rating===null?0:value.rating-3);};
 return score(b)-score(a);
}
