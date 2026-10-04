import {RequestError} from '../shared/planner.mjs';

const MIB=1024*1024;
// Serialized evidence envelopes, including Map contents and 256 bytes of
// per-record/key overhead. These are admission budgets, not measured V8 heap.
export const TICKET_LIMITS=Object.freeze({
 routes:Object.freeze({maxEntries:100,maxBytes:32*MIB}),
 anchors:Object.freeze({maxEntries:200,maxBytes:256*1024}),
 hotelDetails:Object.freeze({maxEntries:200,maxBytes:2*MIB}),
 charging:Object.freeze({maxEntries:200,maxBytes:8*MIB}),
 stayQuotes:Object.freeze({maxEntries:200,maxBytes:4*MIB}),
 fuel:Object.freeze({maxEntries:100,maxBytes:2*MIB}),
 meals:Object.freeze({maxEntries:100,maxBytes:512*1024}),
 evSessions:Object.freeze({maxEntries:100,maxBytes:4*MIB}),
});
const busy=()=>{throw new RequestError('The planner is busy. Try again shortly; your current trip is kept.',[],'PLANNER_CAPACITY');};
export function pruneTickets(store,clock){
 if(!Number.isFinite(clock))busy();
 for(const [key,value]of store)if(value.expiresAt<=clock)store.delete(key);
}
function bytes(value){
 try{const encoded=JSON.stringify(value,(_key,item)=>item instanceof Map?[...item]:item);if(typeof encoded!=='string')busy();return 256+Buffer.byteLength(encoded,'utf8');}catch{busy();}
}
function usedBytes(store){let used=0;for(const value of store.values())used+=bytes(value);return used;}
/** Cheap preflight before supplier work. Exact payload admission is still required afterwards. */
export function checkTicketCapacity(store,limits,clock,count=1){
 pruneTickets(store,clock);
 if(!Number.isSafeInteger(count)||count<0||store.size+count>limits.maxEntries||usedBytes(store)+256*count>limits.maxBytes)busy();
}
/** All rows are checked before any new authority is inserted; live records never make room. */
export function checkTicketPublication(store,rows,limits,clock){
 pruneTickets(store,clock);
 if(!Array.isArray(rows)||new Set(rows.map(row=>row[0])).size!==rows.length||rows.some(([key])=>store.has(key))||store.size+rows.length>limits.maxEntries)busy();
 if(usedBytes(store)+rows.reduce((sum,[_key,value])=>sum+bytes(value),0)>limits.maxBytes)busy();
}
export function publishTickets(store,rows,limits,clock){
 checkTicketPublication(store,rows,limits,clock);
 for(const [key,value]of rows)store.set(key,value);
}
/** Replacing mutable evidence must fit without removing any other live record. */
export function checkTicketReplacement(store,key,value,limits,clock){
 pruneTickets(store,clock);
 if(!store.has(key))busy();
 let total=bytes(value);for(const [other,entry]of store)if(other!==key)total+=bytes(entry);
 if(total>limits.maxBytes)busy();
}
