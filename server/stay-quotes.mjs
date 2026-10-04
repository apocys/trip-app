import {TICKET_LIMITS,checkTicketCapacity,checkTicketPublication,checkTicketReplacement,publishTickets} from './ticket-capacity.mjs';
import {randomBytes} from 'node:crypto';
import {RequestError} from '../shared/planner.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from './hotels.mjs';
import {validCoordinates} from './geography.mjs';

const TTL=600000;
const PROVIDER='Nuitee Connect / LiteAPI';
const SELECTOR=['quoteToken','hotelId','offerId','point','checkin','checkout','party','childAges','guestNationality'];
const QUERY=['coordinates','radiusKm','checkin','checkout','adults','children','rooms','guestNationality','currency'];
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const exact=(value,keys)=>plain(value)&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const pointCoordinates=value=>dense(value)&&validCoordinates(value);
const integer=(value,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const same=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
const fail=()=>{throw new RequestError('Select a current hotel quote for the exact address, dates and guests.',[],'INVALID_PROVIDER_REQUEST');};
function timestamp(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return null;
  const at=Date.parse(value);return Number.isFinite(at)&&new Date(at).toISOString()===value?at:null;
}
function fresh(value,clock){const at=timestamp(value);return at!==null&&integer(clock)&&clock>=at&&clock<at+TTL?at:null;}
function occupancyRows(input){
  if(!dense(input)||input.length<1||input.length>4)return null;
  const rows=[];
  for(const room of input){if(!exact(room,['adults','children'])||!integer(room.adults,1,16)||!dense(room.children)||room.children.length>12||room.children.some(age=>!integer(age,0,17)))return null;rows.push({adults:room.adults,children:[...room.children]});}
  return rows;
}
function normalizedQuery(request,clock){
  if(!plain(request)||Reflect.ownKeys(request).some(key=>typeof key!=='string'||!QUERY.includes(key))||!['coordinates','checkin','checkout','adults','children','rooms','guestNationality'].every(key=>Object.hasOwn(request,key))||!pointCoordinates(request.coordinates)||!dense(request.children))return null;
  try{return validateHotelQuery(request,clock);}catch{return null;}
}
function normalizedPrice(value){
  const unknown={priceCents:null,reasons:['price-unconfirmed']};
  if(!plain(value)||value.complete!==true||value.status!=='complete-provider-quote'||value.currency!=='EUR'||value.basis!=='whole-stay-all-requested-rooms'||!['totalCents','retailTotalCents','publicPriceCents','providerPublicSubtotalCents','excludedTaxesAndFeesCents'].every(key=>integer(value[key]))||!dense(value.taxesAndFees)||value.taxesAndFees.length>120)return unknown;
  let excluded=0;
  for(const fee of value.taxesAndFees){
    if(!plain(fee)||typeof fee.included!=='boolean')return unknown;
    if(fee.included===false){if(fee.currency!=='EUR'||!integer(fee.amountCents))return unknown;excluded+=fee.amountCents;if(!integer(excluded))return unknown;}
    else if(fee.amountCents!==null&&(fee.currency!=='EUR'||!integer(fee.amountCents)))return unknown;
  }
  const base=Math.max(value.retailTotalCents,value.publicPriceCents),total=base+excluded;
  if(!integer(total)||excluded!==value.excludedTaxesAndFeesCents||base!==value.providerPublicSubtotalCents||total!==value.totalCents)return unknown;
  return {priceCents:total,reasons:[]};
}
function normalizedOffer(offer,query){
  if(!plain(offer)||!id(offer.id)||offer.sandbox!==false)return null;
  const occupancies=occupancyRows(offer.occupancies),reasons=[];
  if(offer.occupancyConfirmed!==true)reasons.push('occupancy-unconfirmed');
  if(!occupancies||!same(occupancies,query.occupancies))reasons.push('occupancy-mismatch');
  if(offer.checkin!==query.checkin||offer.checkout!==query.checkout||offer.nights!==query.nights)reasons.push('dates-mismatch');
  const price=normalizedPrice(offer.price);reasons.push(...price.reasons);
  return {id:offer.id,priceCents:reasons.length?null:price.priceCents,reasons};
}
function validSelector(value){
  if(!exact(value,SELECTOR)||!token(value.quoteToken)||!id(value.hotelId)||!id(value.offerId)||!exact(value.point,['label','coordinates'])||typeof value.point.label!=='string'||!value.point.label.trim()||value.point.label.length>240||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value.point.label)||!pointCoordinates(value.point.coordinates)||!exact(value.party,['adults','children','rooms'])||!integer(value.party.adults,1,16)||!integer(value.party.children,0,12)||!integer(value.party.rooms,1,4)||!dense(value.childAges)||value.childAges.length!==value.party.children||value.childAges.some(age=>!integer(age,0,17))||typeof value.guestNationality!=='string'||! /^[A-Z]{2}$/.test(value.guestNationality))return false;
  const date=day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(`${day}T00:00:00Z`))&&new Date(`${day}T00:00:00Z`).toISOString().slice(0,10)===day;
  return date(value.checkin)&&date(value.checkout)&&value.checkout>value.checkin;
}

/** Private read-only evidence. Tokens select supplier prices; they hold no room or reservation. */
export function createStayQuoteRegistry({now=Date.now,maxEntries=200}={}){
  if(typeof now!=='function'||!integer(maxEntries,1,200))throw new RangeError('Use one to 200 in-memory stay quote entries.');
  const entries=new Map();
  function prune(clock){for(const [key,entry] of entries)if(clock<entry.fetchedAtMs||clock>=entry.expiresAt)entries.delete(key);}
  const limits={...TICKET_LIMITS.stayQuotes,maxEntries};
  function prepare({result,request}){
    const clock=now(),query=normalizedQuery(request,clock),at=fresh(result?.fetchedAt,clock);
    if(!query||at===null||result?.status!=='ready'||result.environment!=='production'||result.sandbox!==false||result.sourceUrl!==HOTEL_SOURCE||!['coordinates','radiusKm','checkin','checkout','nights','currency','guestNationality','occupancies'].every(key=>same(result[key],query[key]))||!dense(result.hotels)||result.hotels.length<1||result.hotels.length>12)return null;
    const hotels=new Map();
    for(const hotel of result.hotels){
      if(!plain(hotel)||!id(hotel.id)||hotel.sandbox!==false||hotel.sourceUrl!==HOTEL_DETAILS_SOURCE||hotels.has(hotel.id)||!dense(hotel.offers)||hotel.offers.length<1||hotel.offers.length>3||hotel.coordinates!==null&&hotel.coordinates!==undefined&&!pointCoordinates(hotel.coordinates))return null;
      const offers=new Map();
      for(const offer of hotel.offers){const safe=normalizedOffer(offer,query);if(!safe||offers.has(safe.id))return null;offers.set(safe.id,safe);}
      hotels.set(hotel.id,{coordinates:hotel.coordinates?[...hotel.coordinates]:null,pointFromDetails:false,pointExpiresAt:at+TTL,offers});
    }
    prune(clock);
    let quoteToken;do{quoteToken=randomBytes(24).toString('base64url');}while(entries.has(quoteToken));
    const value={query:structuredClone(query),childAges:[...request.children],party:{adults:request.adults,children:request.children.length,rooms:request.rooms},hotels,fetchedAt:result.fetchedAt,fetchedAtMs:at,expiresAt:at+TTL},rows=[[quoteToken,value]];
    checkTicketPublication(entries,rows,limits,clock);
    return {ticket:{quoteToken,quoteExpiresAt:new Date(at+TTL).toISOString()},commit(){publishTickets(entries,rows,limits,now());}};
  }
  function register(input){const prepared=prepare(input);if(!prepared)return null;prepared.commit();return prepared.ticket;}
  function registerDetails({quoteToken,hotelId,result}){
    const clock=now();prune(clock);const entry=entries.get(quoteToken),hotel=entry?.hotels.get(hotelId),at=fresh(result?.fetchedAt,clock);
    if(!token(quoteToken)||!id(hotelId)||!hotel||at===null||result?.status!=='ready'||result.environment!=='production'||result.sandbox!==false||result.sourceUrl!==HOTEL_DETAILS_SOURCE||result.hotel?.id!==hotelId||result.hotel.sourceUrl!==HOTEL_DETAILS_SOURCE||!pointCoordinates(result.hotel.coordinates))return false;
    if(hotel.coordinates){if(!same(hotel.coordinates,result.hotel.coordinates))return false;if(hotel.pointFromDetails)hotel.pointExpiresAt=Math.min(entry.expiresAt,at+TTL);return true;}
    const updated=structuredClone(entry),point=updated.hotels.get(hotelId);point.coordinates=[...result.hotel.coordinates];point.pointFromDetails=true;point.pointExpiresAt=Math.min(entry.expiresAt,at+TTL);
    checkTicketReplacement(entries,quoteToken,updated,limits,clock);entries.set(quoteToken,updated);return true;
  }
  function resolve(selection){
    if(!validSelector(selection))fail();
    const clock=now();prune(clock);const entry=integer(clock)?entries.get(selection.quoteToken):undefined;
    const evidence={status:'unknown',priceCents:null,currency:'EUR',reasons:[],fetchedAt:entry?.fetchedAt??null,quoteExpiresAt:entry?new Date(entry.expiresAt).toISOString():null,source:entry?{name:PROVIDER,url:HOTEL_SOURCE}:null,hotelId:selection.hotelId,offerId:selection.offerId};
    if(!entry)return {...evidence,reasons:['quote-unavailable']};
    const hotel=entry.hotels.get(selection.hotelId),offer=hotel?.offers.get(selection.offerId);
    if(!hotel||!offer)return {...evidence,reasons:['offer-mismatch']};
    evidence.quoteExpiresAt=new Date(Math.min(entry.expiresAt,hotel.pointExpiresAt)).toISOString();
    if(selection.checkin!==entry.query.checkin||selection.checkout!==entry.query.checkout)return {...evidence,reasons:['dates-mismatch']};
    if(!['adults','children','rooms'].every(key=>selection.party[key]===entry.party[key])||!same(selection.childAges,entry.childAges)||selection.guestNationality!==entry.query.guestNationality)return {...evidence,reasons:['guests-mismatch']};
    if(!hotel.coordinates||hotel.pointExpiresAt<=clock||!same(selection.point.coordinates,hotel.coordinates))return {...evidence,reasons:['point-unconfirmed']};
    if(offer.reasons.length)return {...evidence,reasons:[...offer.reasons]};
    return {...evidence,status:'ready',priceCents:offer.priceCents};
  }
  return {register,prepare,checkCapacity(){const clock=now();prune(clock);checkTicketCapacity(entries,limits,clock);},registerDetails,resolve,revoke(quoteToken){return token(quoteToken)&&entries.delete(quoteToken);}};
}
