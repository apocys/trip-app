import {RequestError} from '../shared/planner.mjs';
const integer=value=>Number.isSafeInteger(value)&&value>=0&&value<=1439;
const key=(stopId,offerId)=>JSON.stringify([stopId,offerId]);
const fail=limit=>{throw new RequestError(`Use at most ${limit} unknown obligations including potentially unmatched EV session clocks.`,[],'INVALID_PROVIDER_REQUEST');};
/** Reserve one clock-dependent price obligation per source offer without
 * truncating alternatives. Existing unknown source prices already occupy it. */
export function evSessionClockUnknownSlots(candidate,sessions=[]) {
 const sources=new Map(sessions.map(row=>[key(row.stopId,row.offerId),row]));
 return (candidate.routeCosts??[]).filter(row=>row.cents===null).length+candidate.stops.reduce((total,stop)=>total+stop.costs.filter(row=>row.cents===null).length+stop.energyOffers.reduce((sum,offer)=>{
  const source=sources.get(key(stop.id,offer.id)),existing=(offer.costCents===null?1:0)+offer.unknownComponents.length;
  // Missing evidence may retain explicit extra cents under a cash cap. It
  // already has session-price; null /cost is also a price obligation.
  const reserve=source&&offer.costCents!==null&&!offer.unknownComponents.includes('session-price')?1:0;
  return sum+existing+reserve;
 },0),0);
}
/** Pure synchronous hook over privately resolved immutable observations.
 * No provider calls, ticket renewal or future tariff/fee certification.
 * @param {{candidateId:string,candidate:any,sessions:any[]}[]} rows
 * @param {{unknownLimit?:number}} options
 */
export function createEvSessionClockQualifier(rows,{unknownLimit=64}={}) {
 if(!Number.isSafeInteger(unknownLimit)||unknownLimit<1||unknownLimit>512)throw new TypeError('Use a bounded server uncertainty limit.');
 const observed=new Map();
 for(const row of rows)observed.set(row.candidateId,new Map(row.sessions.map(source=>[key(source.stopId,source.offerId),structuredClone(source)])));
 if(rows.reduce((sum,row)=>sum+evSessionClockUnknownSlots(row.candidate,row.sessions),0)>unknownLimit)fail(unknownLimit);
 return ({candidateId,stopId,offer,timeZone,purchaseStartInstant})=>{
  const source=observed.get(candidateId)?.get(key(stopId,offer.id));
  if(!source)return {costCents:offer.costCents,unknownComponents:[...offer.unknownComponents]};
  const fields=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(purchaseStartInstant)).map(part=>[part.type,part.value]));
  const plannedStartTimeMinutes=Number(fields.hour)*60+Number(fields.minute),modeledStartTimeMinutes=source.status==='estimated'&&integer(source.startTimeMinutes)?source.startTimeMinutes:null;
  const status=modeledStartTimeMinutes===null?'unchecked':modeledStartTimeMinutes===plannedStartTimeMinutes?'matched':'mismatched';
  const costCents=status==='matched'?offer.costCents:source.extraCostCents??null;
  const unknownComponents=[...new Set([...offer.unknownComponents,...(status!=='matched'&&costCents!==null?['session-price']:[])])];
  return {costCents,unknownComponents,evSessionClock:{status,modeledStartTimeMinutes,plannedStartTimeMinutes,localDate:`${fields.year}-${fields.month}-${fields.day}`,timeZone,precision:'minute'}};
 };
}
