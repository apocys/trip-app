// Shared validation only. Fuel/EV modules mint capabilities exclusively from
// their own WeakMap-owned completed finalizations; this module grants nothing.
const clone=structuredClone,key=JSON.stringify,fail=code=>{throw new TypeError(code);};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(name=>[name,canonical(value[name])])):value;
export const sameEnergyReview=(a,b)=>key(canonical(a))===key(canonical(b));
const omit=(value,names)=>Object.fromEntries(Object.entries(value??{}).filter(([name])=>!names.includes(name)));
/** @param {any} origin @param {number} expiry */
export function retainedEnergySourceGuard(origin,expiry){
 if(!origin||!Number.isSafeInteger(expiry))fail('expired');
 // Copy deadlines, retain identity-bearing inputs. Do not reuse the completed
 // generation signal/isCurrent closure; a new deliberate action owns transport.
 const {input,prepared,identity,preparedIdentity,start,now}=origin,deadlines=[...origin.deadlines,expiry];let last=start;
 return(time=now())=>{if(key(input)!==identity||key(prepared)!==preparedIdentity)fail('changed');if(!Number.isSafeInteger(time)||time<last||deadlines.some(value=>!Number.isSafeInteger(value)||value<=time))fail('expired');last=time;return time;};
}
/** @param {any} finalized @param {any} published */
export function assertEnergyPublishedBaseline(finalized,published){
 for(const name of ['snapshot','settings','schedule','energyDraft','stays','expenses','journey'])if(!sameEnergyReview(finalized[name],published[name]))fail('changed');
 if(published.mode!==undefined||published.energyDraft?.joint!==true||!Number.isSafeInteger(published.expiry)||published.expiry>finalized.expiry)fail('changed');
}
/** @param {any} baseline @param {any[]} choices @param {any} original */
export function retainedEnergyHotelChoices(baseline,choices,original){
 if(!Array.isArray(choices)||choices.length>864)fail('invalid');const eligible=baseline.snapshot.stops.filter(stop=>stop.kind==='stay'&&stop.reservation==='planned'&&!original.snapshot.stops.some(row=>row.id===stop.id)),result=[];
 for(const stop of eligible){const fixed=new Set([baseline.snapshot.origin,...baseline.snapshot.stops.filter(row=>row.id!==stop.id).map(row=>row.point),baseline.snapshot.destination].map(point=>key(point.coordinates))),rows=[];
  for(const choice of choices){if(choice.checkin!==stop.checkin||choice.checkout!==stop.checkout||!sameEnergyReview(choice.party,stop.party)||fixed.has(key(choice.point?.coordinates))||!Number.isSafeInteger(choice.expiry)||choice.expiry<=0||!choice.quote||rows.some(row=>row.key===choice.key))continue;rows.push(clone(choice));}
  const bounded=rows.slice(0,12),selected=rows.find(row=>sameEnergyReview(row.quote,baseline.stays.find(stay=>stay.stopId===stop.id)?.quote));if(selected&&!bounded.some(row=>row.key===selected.key)){bounded.pop();bounded.push(selected);}result.push({stopId:stop.id,choices:bounded});
 }return result;
}
/** Strict fixed sequence: only the registered planned hotel/contact/quote and
 * its local point binding may change before energy qualification.
 * @param {any} before @param {any} after @param {string} stopId @param {any} choice @param {any[]} catalog
 */
export function assertEnergyHotelChange(before,after,stopId,choice,catalog){
 const offered=catalog.find(row=>row.stopId===stopId)?.choices.find(row=>sameEnergyReview(row,choice)),a=before.snapshot.stops.find(row=>row.id===stopId),b=after.snapshot.stops.find(row=>row.id===stopId);
 if(!offered||!a||!b||sameEnergyReview(before.stays.find(row=>row.stopId===stopId)?.quote,choice.quote))fail('changed');
 for(const field of ['id','mode','settings','schedule','expenses'])if(!sameEnergyReview(before[field],after[field]))fail('changed');
 if(!sameEnergyReview(omit(before.snapshot,['result','selectedRouteId','stops']),omit(after.snapshot,['result','selectedRouteId','stops']))||!sameEnergyReview(omit(before.energyDraft,['stops']),omit(after.energyDraft,['stops']))||before.snapshot.stops.length!==after.snapshot.stops.length||before.energyDraft.stops.length!==after.energyDraft.stops.length)fail('changed');
 for(const [index,stop]of before.snapshot.stops.entries()){
  const next=after.snapshot.stops[index],draft=before.energyDraft.stops[index],updated=after.energyDraft.stops[index];
  if(stop.id!==stopId){if(!sameEnergyReview(stop,next)||!sameEnergyReview(draft,updated))fail('changed');}
  else if(!sameEnergyReview(omit(stop,['point','phone','sourceUrl']),omit(next,['point','phone','sourceUrl']))||!sameEnergyReview(next.point,choice.point)||next.phone!==choice.phone||next.sourceUrl!==choice.sourceUrl||!sameEnergyReview(omit(draft,['pointIdentity','pointVersion']),omit(updated,['pointIdentity','pointVersion']))||updated.pointIdentity!==key(choice.point)||updated.pointVersion!==draft.pointVersion+1)fail('changed');
 }
 if(before.stays.length!==after.stays.length||after.stays.some(stay=>!sameEnergyReview(stay,stay.stopId===stopId?{stopId,quote:choice.quote}:before.stays.find(row=>row.stopId===stay.stopId))))fail('changed');
 if(after.snapshot.result.quoteToken===before.snapshot.result.quoteToken)fail('changed');
 if(!sameEnergyReview(omit(before.journey.context,['stops']),omit(after.journey.context,['stops']))||!sameEnergyReview(after.journey.context.stops,after.snapshot.stops))fail('changed');
}
/** @param {any} current @param {any} options @param {Function} sourceGuard @param {Function} now */
export function energyReviewActionGuard(current,{signal,isCurrent=()=>true},sourceGuard,now){
 const identity=key(current),start=sourceGuard(now());return()=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity)fail('changed');const time=sourceGuard(now());if(time<start)fail('expired');return time;};
}
