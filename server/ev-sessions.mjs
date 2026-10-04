import {TICKET_LIMITS,checkTicketCapacity,publishTickets} from './ticket-capacity.mjs';
import {randomBytes} from 'node:crypto';
import {EV_PRICE_SOURCE} from './ev-prices.mjs';

export const EV_SESSION_TTL=600000;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const EV_SESSION_PLUGS=Object.freeze(['ccs','type2','chademo','schuko','type1','type3','tesla_ccs','tesla_suc','ccs1','nacs']);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const text=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=240&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value)&&!/^[-+\d.,()\s]+$/.test(value);
const coords=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90&&!(value[0]===0&&value[1]===0);
const validPoint=value=>text(value?.label)&&coords(value?.coordinates);
export function evDiscoveryPoint(station){
 const label=[station?.name,station?.address,station?.city].filter(value=>typeof value==='string'&&value.trim()).map(value=>value.trim()).join(' · ');
 return validPoint({label,coordinates:station?.coordinates})?{label,coordinates:station.coordinates.slice()}:null;
}
// Interpret the decimal JSON number's canonical text, never its binary product.
function decimalFraction(value){
 if(typeof value!=='number'||!Number.isFinite(value)||value<0)return null;
 const match=String(value).match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
 if(!match)return null;
 const places=(match[2]?.length??0)-Number(match[3]??0);
 if(Math.abs(places)>24)return null;
 const digits=BigInt(match[1]+(match[2]??''));
 return places>=0?{numerator:digits,denominator:10n**BigInt(places)}:{numerator:digits*10n**BigInt(-places),denominator:1n};
}
/** @param {bigint} numerator @param {bigint} denominator @param {number} min @param {number} max */
function exactInteger(numerator,denominator,min,max){
 if(numerator%denominator!==0n)return null;
 const value=Number(numerator/denominator);
 return integer(value,min,max)?value:null;
}
/** Reject unsupported precision rather than changing a whole modeled session. */
export function exactEvSessionUnits(point){
 const energy=decimalFraction(point?.energyKwh),duration=decimalFraction(point?.durationMinutes);
 if(!energy||!duration)return null;
 const purchaseMilliUnits=exactInteger(energy.numerator*1000n,energy.denominator,1,1000000000),durationSeconds=exactInteger(duration.numerator*60n,duration.denominator,1,86400);
 return purchaseMilliUnits===null||durationSeconds===null?null:{purchaseMilliUnits,durationSeconds};
}
/** Declared nominal capacity and exact decimal SOC; no charging losses inferred. */
export function exactEvSocEnergy(capacity,socStart,socEnd){
 if(!integer(capacity,1,1000000000)||typeof socStart!=='number'||typeof socEnd!=='number'||socStart<0||socEnd>100||socStart>=socEnd)return null;
 const start=decimalFraction(socStart),end=decimalFraction(socEnd);
 if(!start||!end)return null;
 const fromMilliUnits=exactInteger(BigInt(capacity)*start.numerator,start.denominator*100n,0,capacity);
 const purchaseMilliUnits=exactInteger(BigInt(capacity)*(end.numerator*start.denominator-start.numerator*end.denominator),start.denominator*end.denominator*100n,1,capacity);
 return fromMilliUnits===null||purchaseMilliUnits===null?null:{fromMilliUnits,purchaseMilliUnits};
}
/** In-memory licensed evidence only; original observations never gain a fresh lifetime.
 * @param {{now?:()=>number,retentionApproved?:()=>boolean}} options
 */
export function createEvSessionRegistry({now=()=>Date.now(),retentionApproved=()=>false}={}){
 const sessions=new Map();
 const unknown=reason=>({status:'unknown',reason});
 function register({result,request,point,vehicleLabel,discoveryExpiresAt}){
  const clock=now(),observed=Date.parse(result?.observedAt),expiry=Math.min(clock+EV_SESSION_TTL,observed+EV_SESSION_TTL,discoveryExpiresAt);
  if(!retentionApproved()||result?.status!=='ready'||!validPoint(point)||!text(vehicleLabel)||!Number.isFinite(observed)||observed>clock||!Number.isFinite(expiry)||expiry<=clock||result.stationId!==request.stationId||result.vehicleId!==request.vehicleId||result.socStart!==request.socStart||result.socEnd!==request.socEnd||result.startTimeMinutes!==request.startTimeMinutes||!Array.isArray(result.offers))return result;
  if(!result.offers.some(offer=>offer.currency==='EUR'&&offer.pointEstimates?.some(value=>integer(value.sessionCents,0,1000000000)&&value.isAveragePrice===false&&exactEvSessionUnits(value))))return result;

  const token=randomBytes(24).toString('base64url');
  publishTickets(sessions,[[token,{result:structuredClone(result),request:structuredClone(request),point:structuredClone(point),vehicleLabel,expiresAt:expiry}]],TICKET_LIMITS.evSessions,clock);
  return {...result,sessionToken:token,sessionExpiresAt:new Date(expiry).toISOString(),sessionPoint:structuredClone(point),sessionVehicleLabel:vehicleLabel};
 }
 function resolveEvSession(input){
  if(!retentionApproved())return unknown('retention-not-approved');
  const row=sessions.get(input?.sessionToken),clock=now();
  if(!row||row.expiresAt<=clock)return unknown('session-expired-or-unavailable');
  if(!validPoint(input.point)||!input.point.coordinates.every((value,index)=>value===row.point.coordinates[index])||input.vehicleId!==row.request.vehicleId||input.compatible!==true||input.eligible!==true)return unknown('session-identity-mismatch');
  const offers=row.result.offers.filter(offer=>offer.tariffId===input.tariffId),offer=offers.length===1?offers[0]:null;
  const matches=offer?.pointEstimates?.filter(point=>point.plug===input.plug&&point.powerKw===input.powerKw)??[],point=matches.length===1?matches[0]:null,units=exactEvSessionUnits(point);
  if(!offer||offer.currency!=='EUR'||offer.startTimeMinutes!==row.request.startTimeMinutes||!point||!units||point.isAveragePrice!==false||point.noPriceReason||!integer(point.sessionCents,0,1000000000)||!UUID.test(input.vehicleId)||!UUID.test(input.tariffId)||!EV_SESSION_PLUGS.includes(input.plug))return unknown('session-price-unavailable-or-unmatched');
  return {status:'ready',stationId:row.request.stationId,vehicleId:row.request.vehicleId,vehicleLabel:row.vehicleLabel,tariffId:offer.tariffId,plug:point.plug,powerKw:point.powerKw,...units,sessionCents:point.sessionCents,socStart:row.request.socStart,socEnd:row.request.socEnd,startTimeMinutes:row.request.startTimeMinutes,observedAt:row.result.observedAt,quoteExpiresAt:new Date(row.expiresAt).toISOString(),source:{name:'Chargeprice modeled session',url:EV_PRICE_SOURCE},monthlyFeeCents:offer.monthlyFeeCents,monthlyMinSpendCents:offer.monthlyMinSpendCents,blockingFeeStartMinutes:point.blockingFeeStartMinutes,eligibility:offer.eligibility,feesComplete:false,arrivalTariffVerified:false};
 }
 return {register,resolveEvSession,checkCapacity(){if(retentionApproved())checkTicketCapacity(sessions,TICKET_LIMITS.evSessions,now());}};
}
