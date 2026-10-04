import {PLANNING_FAILURE_CODES} from './planner-response.mjs';
import {liveHotelRoadContext,liveHotelQuoteExpiry} from './live-planner.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {overnightJourneyContext,collectOvernightJourneyQuotes} from './overnight-journeys-ui.mjs';
import {overnightHotelChoices} from './overnight-alternatives.mjs';
import {retainItineraryHotelQuotes} from './itinerary-comparison-ui.mjs';

const clone=structuredClone,serialized=value=>JSON.stringify(value);
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const fail=code=>{throw new TypeError(code);};
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const dense=(value,max)=>Array.isArray(value)&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const same=(a,b)=>serialized(a)===serialized(b);
const coordinate=value=>dense(value,2)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
function occupancies(query){
 const rows=Array.from({length:query.rooms},(_,index)=>({adults:Math.floor(query.adults/query.rooms)+(index<query.adults%query.rooms?1:0),children:[]}));
 query.children.forEach((age,index)=>rows[index%rows.length].children.push(age));return rows;
}
function responseBound(result,query,anchor){
 return result?.status==='ready'&&result.environment==='production'&&result.sandbox===false&&token(result.quoteToken)&&result.sourceUrl==='https://docs.liteapi.travel/reference/post_hotels-rates'
  &&result.checkin===query.checkin&&result.checkout===query.checkout&&result.nights===1&&result.currency==='EUR'&&result.guestNationality===query.guestNationality
  &&same(result.coordinates,anchor.coordinates)&&Number.isFinite(result.radiusKm)&&result.radiusKm>=1&&result.radiusKm<=25
  &&same(result.occupancies,occupancies(query))&&dense(result.hotels,12)&&result.hotels.every(hotel=>dense(hotel?.offers,3)&&hotel.offers.every(offer=>offer?.occupancyConfirmed!==true||offer.checkin===query.checkin&&offer.checkout===query.checkout&&offer.nights===1&&same(offer.occupancies,result.occupancies)));
}
function choicesFor(record,now){
 const result=clone(record.result);
 for(const hotel of result.hotels??[])for(const offer of hotel.offers??[]){const price=record.displayPrices?.[serialized([hotel.id,offer.id])];if(price!==undefined)offer.price=clone(price);}
 return overnightHotelChoices(result,record.query,{now}).map(choice=>({...choice,anchorToken:record.query.anchorToken}));
}
/** Source discovery only: no hotel ranking, insertion, night assumptions, details,
 * booking or provider refresh. A stale/cancelled batch never returns observations.
 * @param {any} input
 * @param {{searchHotels?:(query:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,isCurrent?:()=>boolean,now?:()=>number,onProgress?:(progress:{completed:number,total:number})=>void}} dependencies
 */
export async function prepareStaySources(input,{searchHotels,signal,isCurrent=()=>true,now=Date.now,onProgress=()=>{}}={}){
 if(typeof now!=='function'||typeof isCurrent!=='function'||typeof onProgress!=='function')fail('invalid');
 let captured,identity;
 try{identity=serialized(input);captured=clone(input);}catch{fail('invalid');}
 const {current,areas,guestNationality,childAges,retainedRecords=[]}=captured??{};
 if(!areas||!dense(areas.anchors,14)||areas.anchors.some(anchor=>anchor?.kind!=='overnight-anchor')||!dense(retainedRecords,24))fail('invalid');
 if(areas.anchors.length>2)fail('unsupported');
 const start=now(),road=liveHotelRoadContext(current?.snapshot,{now:start});
 if(!road||!freshMemoryRoad(current?.snapshot,current?.snapshot?.stops,{now:start}))fail('source');
 const context=overnightJourneyContext(current,areas,{now:start});
 if(!['','noOvernight','noNewNight'].includes(context.reason))fail(context.reason);
 if(!context.nights.length&&((current.snapshot.stops??[]).some(stop=>stop.kind==='stay')||(current.stays??[]).length||Object.keys(current.staySelections??{}).length))fail('mismatch');
 const party=current.settings?.party;
 if(!party||!Number.isInteger(party.adults)||party.adults<1||party.adults>6||!Number.isInteger(party.children)||party.children<0||party.children>4||!Number.isInteger(party.rooms)||party.rooms<1||party.rooms>3||party.adults<party.rooms)fail('guests');
 const deadlines=[road.expiry,areas.expiry,instant(current.sourceExpiry),...areas.anchors.map(anchor=>instant(anchor.anchorExpiresAt))];
 let records=clone(retainedRecords);
 if(new Set(records.map(record=>record?.result?.quoteToken)).size!==records.length)fail('invalid');
 const binding=serialized({current,roadIdentity:areas.roadIdentity});
 for(const record of records){
  if(record?.binding!==undefined&&record.binding!==binding)fail('changed');
  const query=record?.query,anchor=areas.anchors.find(anchor=>anchor.anchorToken===query?.anchorToken);
  if(!anchor||query.checkin!==anchor.checkin||query.checkout!==anchor.checkout||query.adults!==party.adults||query.rooms!==party.rooms||!dense(query.children,4)||query.children.length!==party.children||query.children.some(age=>!Number.isInteger(age)||age<0||age>17)||!/^[A-Z]{2}$/.test(query.guestNationality??''))fail('invalid');
  if(!dense(record.result?.hotels,12)||record.result.hotels.some(hotel=>!dense(hotel?.offers,3)))fail('source');
  deadlines.push(instant(record.expiry),instant(record.result?.quoteExpiresAt),instant(record.result?.fetchedAt)+600000,...['roadExpiresAt','detailExpiresAt'].filter(field=>record.result?.[field]!==undefined).map(field=>instant(record.result[field])));
  for(const hotel of record.result.hotels)if(coordinate(hotel.coordinates)&&hotel.pointExpiresAt!==undefined)deadlines.push(instant(hotel.pointExpiresAt));
 }
 function guard(){
  if(signal?.aborted)fail('cancelled');
  if(!isCurrent()||serialized(input)!==identity)fail('changed');
  const time=now();
  if(!Number.isSafeInteger(time)||time<start||deadlines.some(deadline=>!Number.isFinite(deadline)||deadline<=time))fail('expired');
  const currentRoad=liveHotelRoadContext(current.snapshot,{now:time});if(!currentRoad||currentRoad.identity!==road.identity)fail('source');
  return time;
 }
 guard();
 for(const record of records){
  if(!retainItineraryHotelQuotes([],record.result,record.query,{now:guard()}).some(row=>row.result.quoteToken===record.result.quoteToken))fail('source');
 }
 /** @type {Array<{anchor:any,existingStay:any,choices:any[],issues:string[]}>} */
 const nights=context.nights.map(({anchor,stay})=>({anchor:clone(anchor),existingStay:stay?clone(stay):null,choices:[],issues:[]}));
 const observations=[];
 function populate(row){
  if(row.existingStay)return;
  const found=records.filter(record=>record.query.anchorToken===row.anchor.anchorToken);
  row.choices=found.flatMap(record=>choicesFor(record,guard())).filter((choice,index,all)=>all.findIndex(other=>other.key===choice.key)===index);
  deadlines.push(...row.choices.map(choice=>choice.expiry));
  if(found.some(record=>(record.result.hotels??[]).some(hotel=>!coordinate(hotel.coordinates))))row.issues.push('missing-point');
  if(found.length&&(!row.choices.length||found.reduce((count,record)=>count+(record.result.hotels??[]).reduce((sum,hotel)=>sum+(hotel.offers??[]).length,0),0)>row.choices.length))row.issues.push('unusable');
  if(found.some(record=>record.result.truncated===true))row.issues.push('truncated');
 }
 nights.forEach(populate);
 for(const row of nights)if(!row.existingStay&&retainedRecords.some(record=>record.query.anchorToken===row.anchor.anchorToken))row.issues.push('retained-coverage-unknown');
 const pending=nights.filter(row=>!row.existingStay&&!records.some(record=>record.query.anchorToken===row.anchor.anchorToken));
 const finish=reason=>{
  guard();for(const row of nights){row.issues=[...new Set(row.issues)];for(const choice of row.choices)deadlines.push(choice.expiry);}guard();
  const incomplete=Boolean(reason)||nights.some(row=>!row.existingStay&&(!row.choices.length||row.issues.length));
  return clone({status:incomplete?'incomplete':'ready',reason:reason||(incomplete?observations.length?'partial':nights.find(row=>row.issues.length)?.issues[0]??'unusable':'ready'),areas,records,nights,observations,expiry:Math.min(...deadlines)});
 };
 const missing=nights.filter(row=>!row.existingStay);
 if(missing.length){
  if(!/^[A-Z]{2}$/.test(guestNationality??'')||!dense(childAges,4)||childAges.length!==party.children||childAges.some(age=>!Number.isInteger(age)||age<0||age>17)){
   missing.forEach(row=>row.issues.push('guests'));return finish('guests');
  }
  if(records.some(record=>record.query.guestNationality!==guestNationality||!same(record.query.children,childAges)))fail('changed');
 }
 if(!pending.length)return finish('');
 if(records.length+pending.length>24){pending.forEach(row=>row.issues.push('record-limit'));return finish('record-limit');}
 if(typeof searchHotels!=='function'){pending.forEach(row=>row.issues.push('unavailable'));return finish('unavailable');}
 let completed=0;
 for(const row of pending){
  guard();
  const query={anchorToken:row.anchor.anchorToken,checkin:row.anchor.checkin,checkout:row.anchor.checkout,adults:party.adults,rooms:party.rooms,children:clone(childAges),guestNationality};
  let result;
  try{result=await searchHotels(clone(query),{signal});}catch(error){if(PLANNING_FAILURE_CODES.includes(error?.code))throw error;guard();if(['PLANNER_CAPACITY','RATE_LIMITED'].includes(error?.code))throw error;row.issues.push('unavailable');completed++;onProgress({completed,total:pending.length});guard();continue;}
  const time=guard();
  if(result?.status!=='ready'){
   row.issues.push(['no-data','disabled','not-approved','budget-exhausted','busy','unavailable'].includes(result?.status)?result.status:'unavailable');
  }else{
   for(const field of ['quoteExpiresAt','roadExpiresAt','detailExpiresAt'])if(result[field]!==undefined&&Number.isFinite(instant(result[field]))&&instant(result[field])<=time)fail('expired');
   if(Number.isFinite(instant(result.fetchedAt))&&instant(result.fetchedAt)+600000<=time)fail('expired');
   for(const hotel of Array.isArray(result.hotels)?result.hotels:[])if(coordinate(hotel?.coordinates)&&hotel.pointExpiresAt!==undefined&&Number.isFinite(instant(hotel.pointExpiresAt))&&instant(hotel.pointExpiresAt)<=time)fail('expired');
   if(!responseBound(result,query,row.anchor)||liveHotelQuoteExpiry(result,road,{now:time})===null){row.issues.push('source');}
   else{
    // Validate the observation independently. Original retained records may be
    // legacy engine DTOs without the collector's private binding; keep them
    // unchanged instead of letting a new search prune or rewrite them.
    const next=collectOvernightJourneyQuotes([],result,query,areas,current,{now:time});
    const added=next.find(record=>record.query.anchorToken===query.anchorToken&&record.result.quoteToken===result.quoteToken);
    if(!added||records.some(record=>record.result.quoteToken===result.quoteToken))row.issues.push('source');
    else{
     records.push(clone(added));deadlines.push(added.expiry);observations.push({result:clone(result),query:clone(query)});populate(row);
     if(result.truncated===true)row.issues.push('truncated');
    }
   }
  }
  completed++;onProgress({completed,total:pending.length});guard();
 }
 return finish('');
}
