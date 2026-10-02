import {icon} from './icons.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {normalizeTripSchedule} from './trip-schedule.mjs';
import {itineraryComparisonMessages} from './itinerary-comparison-i18n.mjs';

const clone=value=>structuredClone(value);
const pick=(value,keys)=>Object.fromEntries(keys.map(key=>{if(!value||value[key]===undefined)throw new TypeError('invalid');return [key,clone(value[key])];}));
const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);
const ticket=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const pointEqual=(a,b)=>Array.isArray(a?.coordinates)&&Array.isArray(b?.coordinates)&&a.coordinates.length===2&&b.coordinates.length===2&&a.coordinates.every((v,i)=>v===b.coordinates[i]);
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const contactUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}};
const pointDeadline=(hotel,expiry)=>hotel.pointExpiresAt===undefined?expiry:Math.min(expiry,instant(hotel.pointExpiresAt));
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const human=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').replace(/[+-]?\d{1,3}[.,]\d{3,}\s*[,;]\s*[+-]?\d{1,3}[.,]\d{3,}/g,'').trim().slice(0,240):'';
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};

/** Project only the endpoint's declared assumptions, never hotel/provider prices. */
export function projectItineraryJourney(input){
 const energy=pick(input?.energy,['quoteToken','routeIds','vehicle','stops','terminal','ranking']);
 energy.vehicle=pick(energy.vehicle,['kind','capacityMilliUnits','initialMilliUnits','reserveMilliUnits','consumptionMilliUnitsPer100Km']);
 energy.terminal=pick(energy.terminal,['minimumMilliUnits','comparisonMode','inventoryPriceMilliEurosPerUnit']);
 energy.ranking=pick(energy.ranking,['valueOfTimeCentsPerHour','maxExtraSeconds']);
 if(!Array.isArray(energy.stops))throw new TypeError('invalid');
 energy.stops=energy.stops.map(stop=>({...pick(stop,['id','elapsedSeconds','energyRequired']),point:pick(stop.point,['label','coordinates']),costs:stop.costs.map(row=>pick(row,['id','cents'])),energyOffers:stop.energyOffers.map(row=>pick(row,['id','purchaseMilliUnits','fromMilliUnits','durationSeconds','costCents','unknownComponents']))}));
 if(input.energy.fuelPrices!==undefined){
  if(!Array.isArray(input.energy.fuelPrices)||input.energy.fuelPrices.length<1||input.energy.fuelPrices.length>32)throw new TypeError('invalid');
  energy.fuelPrices=input.energy.fuelPrices.map(row=>pick(row,['stopId','offerId','fuelToken','stationId','fuel','compatible','extraCostCents']));
 }
 if(input.energy.evSessions!==undefined){
  if(!Array.isArray(input.energy.evSessions)||input.energy.evSessions.length<1||input.energy.evSessions.length>32)throw new TypeError('invalid');
  energy.evSessions=input.energy.evSessions.map(row=>pick(row,['stopId','offerId','sessionToken','tariffId','plug','powerKw','vehicleId','compatible','eligible','extraCostCents']));
 }
 const context=pick(input?.context,['departureDate','schedule','party','stops','rules','initialContinuousDrivingSeconds','initialDailyDrivingSeconds','restSeconds']);
 context.stops=normalizeTripStops(context.stops);context.schedule=normalizeTripSchedule(context.schedule,context.stops);
 context.rules=pick(context.rules,['maxContinuousDrivingSeconds','maxDailyDrivingSeconds','minimumBreakSeconds','minimumOvernightRestSeconds']);
 context.party=context.party===null?null:pick(context.party,['adults','children','rooms']);
 context.restSeconds=context.restSeconds.map(row=>pick(row,['stopId','seconds']));
 if(input.context.arrivalWindows!==undefined){const window=row=>pick(row,['required','earliestLocal','latestLocal','allowWait']);const windows=input.context.arrivalWindows;context.arrivalWindows={version:windows.version,stops:windows.stops.map(row=>({stopId:row.stopId,...window(row)})),destination:window(windows.destination)};}
 return {energy,context};
}

/** Offers bind to the provider's exact point, full dates and requested party. */
export function itineraryHotelOptions(result,query,stops,{now=Date.now()}={}){
 const fetched=instant(result?.fetchedAt),expiry=Math.min(instant(result?.quoteExpiresAt),fetched+600000),ages=query?.children??query?.childAges;
 if(result?.status!=='ready'||result.sandbox!==false||result.environment!=='production'||!ticket(result.quoteToken)||!Number.isFinite(fetched)||fetched>now||!Number.isFinite(expiry)||expiry<=now||!Array.isArray(ages)||ages.some(age=>!Number.isInteger(age)||age<0||age>17)||!/^[A-Z]{2}$/.test(query?.guestNationality??'')||!Number.isInteger(query?.adults)||!Number.isInteger(query?.rooms))return [];
 const rows=[],seen=new Set();
 for(const stop of normalizeTripStops(stops)){
  if(stop.kind!=='stay'||!stop.party||stop.checkin!==query.checkin||stop.checkout!==query.checkout||stop.party.adults!==query.adults||stop.party.rooms!==query.rooms||stop.party.children!==ages.length)continue;
  for(const hotel of (result.hotels??[]).slice(0,12)){
   const pointExpiry=pointDeadline(hotel,expiry);
   if(!safeId(hotel.id)||hotel.sandbox!==false||!Number.isFinite(pointExpiry)||pointExpiry<=now||!pointEqual(stop.point,{coordinates:hotel.coordinates}))continue;
   for(const offer of (hotel.offers??[]).slice(0,3)){
    const key=JSON.stringify([result.quoteToken,stop.id,hotel.id,offer.id]);
    if(seen.has(key)||!safeId(offer.id)||offer.sandbox!==false||offer.occupancyConfirmed!==true||offer.checkin!==stop.checkin||offer.checkout!==stop.checkout)continue;
    seen.add(key);rows.push({key,stopId:stop.id,name:human(hotel.name)||stop.point.label,room:human(offer.roomName),expiry:pointExpiry,quote:{quoteToken:result.quoteToken,hotelId:hotel.id,offerId:offer.id,childAges:[...ages],guestNationality:query.guestNationality}});
   }
  }
 }
 return rows;
}

/** At most 24 fresh, detached rate tickets are retained in session memory. */
export function retainItineraryHotelQuotes(records,result,query,{now=Date.now()}={}){
 const retained=(Array.isArray(records)?records:[]).filter(row=>row.expiry>now).slice(-24).map(clone);
 if(result===null||result===undefined)return retained;
 const fetched=instant(result.fetchedAt),expiry=Math.min(instant(result.quoteExpiresAt),fetched+600000),ages=query?.children??query?.childAges;
 if(result.status!=='ready'||result.environment!=='production'||result.sandbox!==false||!ticket(result.quoteToken)||!Number.isFinite(fetched)||fetched>now||!Number.isFinite(expiry)||expiry<=now||!Array.isArray(ages)||ages.length>4||ages.some(age=>!Number.isInteger(age)||age<0||age>17)||!/^[A-Z]{2}$/.test(query?.guestNationality??'')||!Number.isInteger(query?.adults)||!Number.isInteger(query?.rooms))return retained;
 const normalizedQuery={checkin:query.checkin,checkout:query.checkout,adults:query.adults,rooms:query.rooms,children:[...ages],guestNationality:query.guestNationality};
 const hotels=(Array.isArray(result.hotels)?result.hotels:[]).slice(0,12).filter(hotel=>safeId(hotel?.id)&&hotel.sandbox===false).map(hotel=>({id:hotel.id,name:human(hotel.name),coordinates:Array.isArray(hotel.coordinates)&&hotel.coordinates.length===2&&hotel.coordinates.every(Number.isFinite)&&Math.abs(hotel.coordinates[0])<=180&&Math.abs(hotel.coordinates[1])<=90&&Number.isFinite(pointDeadline(hotel,expiry))&&pointDeadline(hotel,expiry)>now?[...hotel.coordinates]:null,pointExpiresAt:new Date(Number.isFinite(pointDeadline(hotel,expiry))?pointDeadline(hotel,expiry):now).toISOString(),address:human(hotel.address),phone:/^\+[1-9]\d{6,14}$/.test(hotel.phone??'')?hotel.phone:null,sourceUrl:contactUrl(hotel.sourceUrl),sandbox:false,offers:(Array.isArray(hotel.offers)?hotel.offers:[]).slice(0,3).filter(offer=>safeId(offer?.id)&&offer.sandbox===false).map(offer=>({id:offer.id,roomName:human(offer.roomName),checkin:offer.checkin,checkout:offer.checkout,occupancyConfirmed:offer.occupancyConfirmed===true,sandbox:false}))}));
 const found=retained.findIndex(row=>row.result.quoteToken===result.quoteToken);
 if(found>=0){
  const original=retained[found];if(JSON.stringify(original.query)!==JSON.stringify(normalizedQuery))return retained;
  original.expiry=Math.min(original.expiry,expiry);original.result.quoteExpiresAt=new Date(original.expiry).toISOString();
  // Details may fill a missing provider point; they cannot replace a known point or rates.
  for(const hotel of original.result.hotels){const incoming=hotels.find(row=>row.id===hotel.id);if(!incoming)continue;if(hotel.coordinates===null&&incoming.coordinates!==null){hotel.coordinates=[...incoming.coordinates];hotel.pointExpiresAt=incoming.pointExpiresAt;}else if(hotel.coordinates!==null&&incoming.coordinates!==null&&pointEqual(hotel,incoming))hotel.pointExpiresAt=new Date(Math.min(instant(hotel.pointExpiresAt),instant(incoming.pointExpiresAt))).toISOString();if(hotel.coordinates!==null&&incoming.coordinates!==null&&pointEqual(hotel,incoming)){if(incoming.name)hotel.name=incoming.name;if(incoming.address)hotel.address=incoming.address;hotel.phone=incoming.phone;hotel.sourceUrl=incoming.sourceUrl;}}
  return retained;
 }
 retained.push({expiry,query:normalizedQuery,result:{status:'ready',environment:'production',sandbox:false,quoteToken:result.quoteToken,quoteExpiresAt:new Date(expiry).toISOString(),fetchedAt:new Date(fetched).toISOString(),...(typeof result.roadExpiresAt==='string'?{roadExpiresAt:result.roadExpiresAt}:{}),...(typeof result.detailExpiresAt==='string'?{detailExpiresAt:result.detailExpiresAt}:{}),hotels}});
 return retained.slice(-24);
}

export function itineraryCollectedHotelOptions(records,stops,{now=Date.now()}={}){
 return (Array.isArray(records)?records:[]).filter(row=>row.expiry>now).flatMap(row=>itineraryHotelOptions(row.result,row.query,stops,{now}));
}

export function itineraryCompatibilityKey(plan){
 return JSON.stringify({origin:plan.snapshot.origin?.coordinates,destination:plan.snapshot.destination?.coordinates,vehicle:plan.journey.energy.vehicle,party:plan.journey.context.party,ranking:plan.journey.energy.ranking,terminal:plan.journey.energy.terminal,departureDate:plan.journey.context.departureDate,departureTime:plan.journey.context.schedule.departureTime,timeZone:plan.journey.context.schedule.timeZone,rules:plan.journey.context.rules,initialContinuousDrivingSeconds:plan.journey.context.initialContinuousDrivingSeconds,initialDailyDrivingSeconds:plan.journey.context.initialDailyDrivingSeconds});
}
export function itineraryIdentity(plan){const journey=clone(plan.journey);delete journey.energy.quoteToken;return JSON.stringify({journey,origin:plan.snapshot.origin.coordinates,destination:plan.snapshot.destination.coordinates,stays:plan.stays.map(row=>({...row,quote:row.quote===null?null:pick(row.quote,['hotelId','offerId','childAges','guestNationality'])}))});}

/** Captures source snapshots and opaque selections only in this session's memory. */
export function captureItineraryPlan(current,selections={},options=[],{id='plan-1',now=Date.now()}={}){
 if(!current?.snapshot||current.snapshot.historical||current.snapshot.result?.status!=='ready'||current.snapshot.result.dataMode!=='provider-reference'||current.snapshot.result.sandbox===true)throw new TypeError('need');
 if(!current.settings||!current.schedule||!current.energyDraft||!Array.isArray(current.snapshot.stops))throw new TypeError('invalid');
 const journey=projectItineraryJourney(current.journey),snapshot=current.snapshot,stops=normalizeTripStops(snapshot.stops),routeId=snapshot.selectedRouteId,route=snapshot.result.routes?.find(row=>row.id===routeId);
 if(!safeId(id)||!ticket(journey.energy.quoteToken)||journey.energy.quoteToken!==snapshot.result.quoteToken||!Array.isArray(journey.energy.routeIds)||journey.energy.routeIds.length!==1||journey.energy.routeIds[0]!==routeId||!route||!snapshot.origin||!snapshot.destination)throw new TypeError('need');
 if(JSON.stringify(normalizeTripSchedule(current.schedule,stops))!==JSON.stringify(journey.context.schedule)||JSON.stringify(stops)!==JSON.stringify(journey.context.stops)||JSON.stringify(tripWaypointPoints(stops))!==JSON.stringify(snapshot.result.waypoints??[])||journey.energy.stops.length!==stops.length||journey.energy.stops.some((row,i)=>row.id!==stops[i].id||JSON.stringify(row.point)!==JSON.stringify(stops[i].point)))throw new TypeError('invalid');
 const fetched=instant(snapshot.result.fetchedAt);if(!Number.isFinite(fetched)||fetched>now)throw new TypeError('need');
 let expiry=Math.min(instant(current.sourceExpiry),instant(snapshot.result.quoteExpiresAt),fetched+900000);
 if(!Number.isFinite(expiry)||expiry<=now)throw new TypeError('expired');
 if(journey.energy.fuelPrices!==undefined){
  const fuelExpiry=instant(current.fuelExpiry);if(!Number.isFinite(fuelExpiry)||fuelExpiry<=now)throw new TypeError('expired');
  expiry=Math.min(expiry,fuelExpiry);
 }
 if(journey.energy.evSessions!==undefined){
  const evExpiry=instant(current.evExpiry);if(!Number.isFinite(evExpiry)||evExpiry<=now)throw new TypeError('expired');
  expiry=Math.min(expiry,evExpiry);
 }
 const stays=stops.filter(stop=>stop.kind==='stay').map(stop=>{
  const selected=selections[stop.id];if(!selected)return {stopId:stop.id,quote:null};
  const option=options.find(row=>row.stopId===stop.id&&row.key===selected);
  if(!option||option.expiry<=now)throw new TypeError('expired');
  expiry=Math.min(expiry,option.expiry);
  return {stopId:stop.id,quote:pick(option.quote,['quoteToken','hotelId','offerId','childAges','guestNationality'])};
 });
 return freeze({id,journey,snapshot:clone({...snapshot,stops}),settings:clone(current.settings),schedule:clone(current.schedule),energyDraft:clone(current.energyDraft),stays,expiry});
}

export function itineraryComparisonRequest(plans,{requestTolls=false,now=Date.now(),online=true}={}){
 if(!online)throw new TypeError('offline');
 if(!Array.isArray(plans)||plans.length<1||plans.length>3||new Set(plans.map(row=>row.id)).size!==plans.length)throw new TypeError('invalid');
 if(plans.some(row=>!Number.isFinite(row.expiry)||row.expiry<=now))throw new TypeError('expired');
 if(new Set(plans.map(itineraryCompatibilityKey)).size!==1)throw new TypeError('mismatch');
 return {candidates:plans.map(row=>({id:row.id,journey:projectItineraryJourney(row.journey),stays:row.stays.map(stay=>({stopId:stay.stopId,quote:stay.quote===null?null:pick(stay.quote,['quoteToken','hotelId','offerId','childAges','guestNationality'])})),tolls:requestTolls?'request':'unknown'}))};
}

export function itineraryComparisonResponseCurrent(result,plans,{now=Date.now()}={}){
 if(!result||!['ready','incomplete','no-feasible','search-limit'].includes(result.status)||!Array.isArray(result.plans)||result.plans.length>128||result.totalTripCostCents!==null||result.recommendationScope!=='selected-finite-itineraries-and-entered-constraints-only'||plans.some(row=>row.expiry<=now))return false;
 const expiry=instant(result.quoteExpiresAt);if(!Number.isFinite(expiry)||expiry<=now||expiry>Math.min(...plans.map(row=>row.expiry))||!Array.isArray(result.candidateContexts)||result.candidateContexts.length!==plans.length||new Set(result.candidateContexts.map(row=>row.candidateId)).size!==plans.length||result.candidateContexts.some(row=>!plans.some(plan=>plan.id===row.candidateId)))return false;
 const ids=new Set(plans.map(row=>row.id)),planIds=new Set();
 for(const row of result.plans){if(typeof row.planId!=='string'||!row.planId||planIds.has(row.planId)||!ids.has(row.candidateId)||!Number.isSafeInteger(row.knownSubtotalCents)||row.knownSubtotalCents<0||row.cashCostCents!==null&&(!Number.isSafeInteger(row.cashCostCents)||row.cashCostCents<0)||!Number.isSafeInteger(row.elapsedSeconds)||row.elapsedSeconds<0||!Array.isArray(row.unknownComponents)||row.unknownComponents.some(value=>typeof value!=='string'))return false;planIds.add(row.planId);}
 return result.recommendedPlanId===null||result.status==='ready'&&result.completeComparable===true&&result.plans.some(row=>row.planId===result.recommendedPlanId&&row.cashCostCents!==null&&row.unknownComponents.length===0&&row.eligible!==false&&row.constraintsComplete!==false);
}

/** Shell visibility does not depend on valid joint assumptions. */
export function itineraryComparisonVisible(preciseVisible,plans){return Boolean(preciseVisible)||Array.isArray(plans)&&plans.length>0;}

/** Restore selectors for the applied points, including newly prepared hotel choices. */
export function itineraryPlanSelections(plan,hotelRecords,{now=Date.now()}={}) {
 const available=itineraryCollectedHotelOptions(hotelRecords,plan.snapshot?.stops??[],{now}),selectors={};
 const stayStops=(plan.snapshot?.stops??[]).filter(stop=>stop.kind==='stay');
 if(!Array.isArray(plan.stays)||plan.stays.length!==stayStops.length||plan.stays.some((stay,index)=>stay.stopId!==stayStops[index].id))throw new TypeError('invalid');
 for(const stay of plan.stays){if(stay.quote!==null){const option=available.find(row=>row.stopId===stay.stopId&&JSON.stringify(row.quote)===JSON.stringify(stay.quote));if(!option)throw new TypeError('expired');selectors[stay.stopId]=option.key;}}
 return selectors;
}

/** Revalidate a complete prepared batch before retaining any option. */
export function retainPreparedItineraries(existing,incoming,{hotelRecords=[],now=Date.now(),online=true}={}) {
 if(!Array.isArray(existing)||!Array.isArray(incoming)||incoming.length<1||incoming.length>3)throw new TypeError('invalid');
 if(existing.length+incoming.length>3)throw new TypeError('limit');
 const prepared=incoming.map(plan=>{
  const available=itineraryCollectedHotelOptions(hotelRecords,plan.snapshot?.stops??[],{now}),selectors=itineraryPlanSelections(plan,hotelRecords,{now});
  return captureItineraryPlan({...plan,sourceExpiry:plan.expiry,fuelExpiry:plan.expiry,evExpiry:plan.expiry},selectors,available,{id:plan.id,now});
 });
 const combined=[...existing,...prepared];
 if(new Set(combined.map(itineraryIdentity)).size!==combined.length)throw new TypeError('duplicate');
 itineraryComparisonRequest(combined,{now,online});
 return combined;
}

export function createItineraryComparison({container,getLanguage,getCurrentPlan,onApplyPlan,onFeedback=message=>{},isVisible=()=>true,canApplyPlan=null}){
 let plans=[],selections={},hotelQuotes=[],result=null,status='',open=false,tolls=false,controller=null,generation=0,contextKey='',expiryTimer=null,destroyed=false,sequence=0;
 const q=selector=>container.querySelector(selector),online=()=>typeof navigator==='undefined'||navigator.onLine!==false,language=()=>getLanguage()==='fr'?'fr':'en',t=key=>itineraryComparisonMessages[language()][key]??key;
 const current=()=>{try{return getCurrentPlan();}catch{return null;}};
 const canApply=()=>typeof canApplyPlan==='function'?Boolean(canApplyPlan()):Boolean(current()?.snapshot);
 const currentKey=()=>{try{return JSON.stringify(current());}catch{return '';}};
 const options=()=>{try{return itineraryCollectedHotelOptions(hotelQuotes,current()?.snapshot?.stops??[]);}catch{return [];}};
 const money=value=>new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(value/100);
 const duration=value=>{const minutes=Math.ceil(value/60);return `${Math.floor(minutes/60)} h ${minutes%60} min`;};
 const date=value=>{const at=instant(value);return Number.isFinite(at)?new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{dateStyle:'medium',timeStyle:'short'}).format(at):t('unknownLabel');};
 function invalidate(){controller?.abort();controller=null;generation++;result=null;}
 function checkCurrent(){const next=currentKey();if(next!==contextKey){if(contextKey&&result)status='changed';invalidate();contextKey=next;}if(!online()){invalidate();status='offline';}if((result||controller)&&(plans.some(row=>row.expiry<=Date.now())||result&&instant(result.quoteExpiresAt)<=Date.now())){invalidate();status='expired';}clearTimeout(expiryTimer);const expiries=[...plans.map(row=>row.expiry),...options().map(row=>row.expiry),instant(result?.quoteExpiresAt)].filter(value=>value>Date.now());if(expiries.length)expiryTimer=setTimeout(()=>{if(destroyed)return;invalidate();status='expired';render();},Math.min(2147483647,Math.max(1,Math.min(...expiries)-Date.now()+1)));}
 function notify(key){status=Object.hasOwn(itineraryComparisonMessages.en,key)?key:'invalid';onFeedback(t(status));}
 function ledgerMarkup(plan){const evidence=result?.candidateContexts?.find(row=>row.candidateId===plan.id);if(!evidence)return '';return `<p class="itinerary-note" data-itinerary-toll-status="${escape(evidence.tolls?.status??'unknown')}">${escape(t(evidence.tolls?.status==='ready'?'tollsEstimated':'tollsUnknown'))}${evidence.tolls?.status==='ready'&&Number.isSafeInteger(evidence.tolls.tollCents)?' · '+escape(money(evidence.tolls.tollCents)):''}</p>${(evidence.stayQuotes??[]).map(row=>`<p class="itinerary-note" data-itinerary-stay-status="${escape(row.status??'unknown')}">${escape(human(plan.journey.context.stops.find(stop=>stop.id===row.stopId)?.point.label??''))} · ${escape(t(row.status==='ready'?'hotelEstimated':'hotelsUnknown'))}${row.status==='ready'&&Number.isSafeInteger(row.priceCents)?' · '+escape(money(row.priceCents)):''}</p>`).join('')}${(evidence.fuelPrices??[]).map(row=>`<p class="itinerary-note" data-itinerary-fuel-status="${escape(row.status??'unknown')}">${escape(human(plan.journey.context.stops.find(stop=>stop.id===row.stopId)?.point.label??''))} · ${escape(t(row.status==='estimated'?'fuelEstimated':'fuelUnknown'))}${row.status==='estimated'&&Number.isSafeInteger(row.priceMilliEurosPerLitre)?' · '+escape(row.fuel)+' · '+escape(new Intl.NumberFormat(language(),{minimumFractionDigits:3,maximumFractionDigits:3}).format(row.priceMilliEurosPerLitre/1000))+' €/L':''}</p>`).join('')}${evidence.fuelPrices?.length?`<p class="itinerary-note" data-itinerary-fuel-scope>${escape(t('fuelScope'))}</p>`:''}${(evidence.evSessions??[]).map(row=>`<p class="itinerary-note" data-itinerary-ev-status="${escape(row.status??'unknown')}">${escape(human(plan.journey.context.stops.find(stop=>stop.id===row.stopId)?.point.label??''))} · ${escape(t(row.status==='estimated'?'evEstimated':'evUnknown'))}${row.status==='estimated'&&Number.isSafeInteger(row.sessionCents)?' · '+escape(money(row.sessionCents)):''}${row.plug?' · '+escape(row.plug):''}${Number.isFinite(row.startTimeMinutes)?' · '+escape(String(Math.floor(row.startTimeMinutes/60)).padStart(2,'0')+':'+String(row.startTimeMinutes%60).padStart(2,'0')):''}</p>`).join('')}${evidence.evSessions?.length?`<p class="itinerary-note" data-itinerary-ev-scope>${escape(t('evScope'))}</p>`:''}`;}
 function card(plan,index){
  const route=plan.snapshot.result.routes.find(row=>row.id===plan.snapshot.selectedRouteId),rows=(result?.plans??[]).filter(row=>row.candidateId===plan.id),expired=plan.expiry<=Date.now(),stayStops=plan.journey.context.stops.filter(row=>row.kind==='stay'),recommended=result?.status==='ready'&&result.completeComparable===true&&rows.some(row=>row.planId===result.recommendedPlanId);
  return `<article class="itinerary-card ${recommended?'is-recommended':''}" data-itinerary-plan="${escape(plan.id)}"><div class="itinerary-head"><strong>${escape(t('option'))} ${index+1}</strong><button type="button" class="itinerary-button itinerary-remove" data-itinerary-remove="${escape(plan.id)}" data-itinerary-focus="remove-${escape(plan.id)}" aria-label="${escape(t('remove'))} ${escape(t('option'))} ${index+1}">${icon('close')}</button></div><p class="itinerary-place">${escape(human(plan.snapshot.origin.label))} → ${escape(human(plan.snapshot.destination.label))}</p><p class="itinerary-note">${escape(plan.journey.context.departureDate??t('datesUnknown'))} · ${escape(plan.journey.context.schedule.departureTime??t('unknownLabel'))}</p><div class="itinerary-facts"><span>${icon('route')}${escape(t('distance'))} <b>${Number.isFinite(route.distanceMeters)?escape(new Intl.NumberFormat(language(),{maximumFractionDigits:1}).format(route.distanceMeters/1000))+' km':escape(t('unknownLabel'))}</b></span><span>${icon('clock')}${escape(t('driving'))} <b>${Number.isFinite(route.durationSeconds)?escape(duration(route.durationSeconds)):escape(t('unknownLabel'))}</b></span></div>${stayStops.length?`<ul class="itinerary-stays">${stayStops.map(stop=>`<li>${icon('bed')}<span>${escape(human(stop.point.label))}<small>${escape(stop.checkin??t('datesUnknown'))} → ${escape(stop.checkout??t('datesUnknown'))} · ${escape(t(plan.stays.find(row=>row.stopId===stop.id)?.quote?'quote':'noQuote'))}</small></span></li>`).join('')}</ul>`:''}${expired?`<p class="itinerary-warning">${escape(t('expiredCard'))}</p>`:`<p class="itinerary-note">${escape(t('freshUntil'))} ${escape(date(plan.expiry))}</p>`}${recommended?`<p class="itinerary-pick">${icon('check')}${escape(t('pick'))}</p>`:''}${rows.map(row=>`<div class="itinerary-estimate"><span>${escape(t(row.cashCostCents===null?'subtotal':'cash'))}<b>${escape(money(row.knownSubtotalCents))}${row.cashCostCents===null?' + ?':''}</b></span><span>${escape(t('elapsed'))}<b>${escape(duration(row.elapsedSeconds))}</b></span>${row.unknownComponents.length?`<p class="itinerary-warning">${escape(t('unknown'))}</p>`:''}</div>`).join('')}${ledgerMarkup(plan)}${result&&!rows.length?`<p class="itinerary-note">${escape(t('noResult'))}</p>`:''}<button type="button" class="itinerary-button" data-itinerary-apply="${escape(plan.id)}" data-itinerary-focus="apply-${escape(plan.id)}" ${expired||!online()||!canApply()?'disabled':''}>${icon('arrow')}${escape(t('apply'))}</button></article>`;
 }
 function render(){
  if(destroyed)return;container.hidden=!itineraryComparisonVisible(isVisible(),plans);checkCurrent();const focused=typeof document==='undefined'?null:document.activeElement,focusKey=focused instanceof HTMLElement&&container.contains(focused)?focused.getAttribute('data-itinerary-focus'):null,available=options();let draft,blocked='';try{draft=captureItineraryPlan(current(),selections,available);}catch(error){blocked=error.message==='expired'?'expired':error.message==='invalid'?'invalid':'need';}if(!online())blocked='offline';
  let compareBlocked=blocked;try{if(plans.length>=2)itineraryComparisonRequest(plans,{online:online()});}catch(error){compareBlocked=error.message;}const stays=draft?.journey.context.stops.filter(row=>row.kind==='stay')??current()?.snapshot?.stops?.filter(row=>row.kind==='stay')??[];
  container.classList.add('itinerary-comparison');container.innerHTML=`<details class="itinerary-panel" data-itinerary-panel ${open?'open':''}><summary>${icon('layers')}<span>${escape(t('title'))}<small>${plans.length}/3</small></span>${icon('chevron')}</summary><div class="itinerary-body"><p class="itinerary-note">${escape(t('intro'))}</p>${blocked?`<p class="itinerary-warning" data-itinerary-blocked>${escape(t(blocked))}</p>`:''}<div class="itinerary-quote-choices">${stays.map(stop=>{const rows=available.filter(row=>row.stopId===stop.id);return `<label><span>${icon('bed')}${escape(human(stop.point.label))}</span><select data-itinerary-quote="${escape(stop.id)}" data-itinerary-focus="quote-${escape(stop.id)}"><option value="">${escape(t('noQuote'))}</option>${selections[stop.id]&&!rows.some(row=>row.key===selections[stop.id])?`<option value="${escape(selections[stop.id])}" selected disabled>${escape(t('quoteChanged'))}</option>`:''}${rows.map(row=>`<option value="${escape(row.key)}" ${selections[stop.id]===row.key?'selected':''}>${escape(row.name)}${row.room?' · '+escape(row.room):''}</option>`).join('')}</select>${!rows.length?`<small>${escape(t('noOffers'))}</small>`:''}</label>`;}).join('')}</div><button type="button" class="itinerary-button itinerary-primary" data-itinerary-keep data-itinerary-focus="keep" ${blocked||plans.length>=3||controller?'disabled':''}>${icon('save')}${escape(t('keep'))}</button><div class="itinerary-cards">${plans.map(card).join('')}</div>${!plans.length?`<p class="itinerary-note">${escape(t('empty'))}</p>`:''}<label class="itinerary-toll-toggle"><input type="checkbox" data-itinerary-tolls data-itinerary-focus="tolls" ${tolls?'checked':''}><span>${escape(t('tolls'))}</span></label><p class="itinerary-note">${escape(t('tollHint'))}</p>${compareBlocked&&plans.length>=2&&compareBlocked!==blocked?`<p class="itinerary-warning">${escape(t(compareBlocked))}</p>`:''}<div class="itinerary-actions"><button type="button" class="itinerary-button itinerary-primary" data-itinerary-compare data-itinerary-focus="compare" ${compareBlocked||plans.length<2||controller?'disabled':''}>${icon('route')}${escape(t('compare'))}</button><button type="button" class="itinerary-button" data-itinerary-clear data-itinerary-focus="clear" ${!plans.length?'disabled':''}>${escape(t('clear'))}</button>${controller?`<button type="button" class="itinerary-button" data-itinerary-cancel>${escape(t('cancel'))}</button>`:''}</div><p class="itinerary-status" role="status" aria-live="polite" data-itinerary-status>${escape(t(controller?'loading':status)||'')}</p><p class="itinerary-note">${escape(t('scope'))}</p><p class="itinerary-note">${escape(t('noBooking'))}</p></div></details>`;
  if(focusKey){const node=[...container.querySelectorAll('[data-itinerary-focus]')].find(node=>node.getAttribute('data-itinerary-focus')===focusKey);if(node instanceof HTMLElement)node.focus({preventScroll:true});}
 }
 async function compare(){checkCurrent();let body;try{captureItineraryPlan(current(),selections,options());body=itineraryComparisonRequest(plans,{requestTolls:tolls,online:online()});}catch(error){notify(error.message);render();return;}invalidate();const active=new AbortController(),version=generation,key=contextKey,captured=plans;controller=active;status='';render();try{const raw=await fetch('/api/itinerary-comparison',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:active.signal}),data=await raw.json();if(destroyed||active.signal.aborted||generation!==version||key!==currentKey()||!online())return;if(!raw.ok||!itineraryComparisonResponseCurrent(data,captured)){notify(raw.status===429?'retry':raw.status===400?'expired':'unavailable');return;}result=data;status=data.status==='ready'&&data.completeComparable?'':data.status==='no-feasible'?'noFeasible':data.status==='search-limit'?'searchLimit':'incomplete';}catch{if(!active.signal.aborted&&generation===version)notify('unavailable');}finally{if(controller===active){controller=null;render();}}}
 function click(event){const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement)||button.disabled)return;checkCurrent();if(button.hasAttribute('data-itinerary-keep')){try{const plan=captureItineraryPlan(current(),selections,options(),{id:`plan-${++sequence}`});if(plans.length>=3)notify('limit');else if(plans.some(row=>itineraryIdentity(row)===itineraryIdentity(plan)))notify('duplicate');else{invalidate();plans=[...plans,plan];notify('kept');}}catch(error){notify(error.message);}render();}else if(button.dataset.itineraryRemove){invalidate();plans=plans.filter(row=>row.id!==button.dataset.itineraryRemove);status='';render();}else if(button.hasAttribute('data-itinerary-clear'))reset();else if(button.hasAttribute('data-itinerary-cancel')){invalidate();status='';render();}else if(button.hasAttribute('data-itinerary-compare'))void compare();else if(button.dataset.itineraryApply){const plan=plans.find(row=>row.id===button.dataset.itineraryApply);if(!plan||plan.expiry<=Date.now()||!online()||!canApply())return;let restored;try{restored=itineraryPlanSelections(plan,hotelQuotes);}catch(error){notify(error.message);render();return;}invalidate();if(onApplyPlan(clone(plan))!==false)selections=restored;render();}}
 function change(event){const input=event.target;if(!(input instanceof HTMLSelectElement||input instanceof HTMLInputElement))return;if(input.hasAttribute('data-itinerary-quote')){selections={...selections,[input.getAttribute('data-itinerary-quote')]:input.value};invalidate();render();}else if(input.hasAttribute('data-itinerary-tolls')){tolls=/** @type {HTMLInputElement} */(input).checked;invalidate();render();}}
 function toggle(event){if(event.target instanceof HTMLDetailsElement&&event.target.hasAttribute('data-itinerary-panel'))open=event.target.open;}
 function reset(){invalidate();plans=[];selections={};hotelQuotes=[];tolls=false;status='';render();}
 function connectivity(){invalidate();status=online()?'':'offline';render();}
 container.addEventListener('click',click);container.addEventListener('change',change);container.addEventListener('toggle',toggle,true);globalThis.addEventListener?.('offline',connectivity);globalThis.addEventListener?.('online',connectivity);render();
 return {render,sync:render,getPlans:()=>clone(plans),getStaySelections:()=>clone(selections),retainPreparedPlans(incoming){if(destroyed||!canApply())return false;checkCurrent();try{const next=retainPreparedItineraries(plans,incoming,{hotelRecords:hotelQuotes,online:online()});invalidate();plans=next;status='kept';open=true;render();q('[data-itinerary-compare]')?.focus({preventScroll:true});return true;}catch(error){notify(error.message);render();return false;}},setHotelQuotes(value,query){if(destroyed)return;invalidate();hotelQuotes=retainItineraryHotelQuotes(hotelQuotes,value,query);render();},reset,destroy(){destroyed=true;invalidate();clearTimeout(expiryTimer);container.removeEventListener('click',click);container.removeEventListener('change',change);container.removeEventListener('toggle',toggle,true);globalThis.removeEventListener?.('offline',connectivity);globalThis.removeEventListener?.('online',connectivity);container.replaceChildren();}};
}
