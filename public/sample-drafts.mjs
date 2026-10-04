/** Device-local sample history. Unreadable history never authorizes Save/Delete. */
/** @typedef {ReturnType<typeof import('../shared/planner.mjs').planTrip>} PlanResponse */
/** @typedef {{id:string,name:string,request:PlanResponse['request'],response:PlanResponse,selectedPlanId:string,savedAt:string}} SavedTrip */
/** @typedef {Pick<Storage,'getItem'|'setItem'>} SampleStorage */
export const SAMPLE_DRAFTS_KEY='miloroute.saved-trips.v1';
const MAX_HISTORY_CHARS=4500000,MAX_TRIPS=20;
/** Preserve the existing legacy sample-record predicate. */
function validRecord(item){return Boolean(item&&typeof item.id==='string'&&typeof item.name==='string'&&item.name.length<=70&&typeof item.savedAt==='string'&&item.request&&typeof item.request==='object'&&['paris-barcelona','paris-nice'].includes(item.request.routeId));}
/** Resolve the browser getter inside the public guards, never in default arguments. */
function targetStorage(storage){return storage===undefined?globalThis.localStorage:storage;}
function storedDrafts(storage){const source=storage.getItem(SAMPLE_DRAFTS_KEY)??'[]';if(typeof source!=='string'||source.length>MAX_HISTORY_CHARS)throw new TypeError('Sample history is too large.');const data=JSON.parse(source);if(!Array.isArray(data)||data.length>MAX_TRIPS||!data.every(validRecord))throw new TypeError('Invalid sample history.');return data;}
function writeDrafts(storage,drafts){const source=JSON.stringify(drafts);if(source.length>MAX_HISTORY_CHARS)return false;storage.setItem(SAMPLE_DRAFTS_KEY,source);return true;}
/** @param {SampleStorage} [storage] @returns {{status:'ready'|'unavailable',drafts:SavedTrip[]}} */
export function readSampleDrafts(storage=undefined){try{return {status:'ready',drafts:storedDrafts(targetStorage(storage))};}catch{return {status:'unavailable',drafts:[]};}}
/** A valid full history keeps the existing explicit newest-twenty policy on Save. Reads never truncate. */
/** @param {SavedTrip} record @param {SampleStorage} [storage] */
export function saveSampleDraft(record,storage=undefined){if(!validRecord(record)||!record.name.trim())return false;try{const target=targetStorage(storage),drafts=storedDrafts(target);return writeDrafts(target,[{...record,name:record.name.trim()},...drafts].slice(0,MAX_TRIPS));}catch{return false;}}
/** @param {string} id @param {SampleStorage} [storage] */
export function deleteSampleDraft(id,storage=undefined){if(typeof id!=='string'||!id)return false;try{const target=targetStorage(storage),drafts=storedDrafts(target);return writeDrafts(target,drafts.filter(draft=>draft.id!==id));}catch{return false;}}
/** Explicit Clear may discard unreadable history; it does not consult a failed read. */
/** @param {SampleStorage} [storage] */
export function clearSampleDrafts(storage=undefined){try{return writeDrafts(targetStorage(storage),[]);}catch{return false;}}
