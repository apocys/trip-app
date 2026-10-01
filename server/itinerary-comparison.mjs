import {RequestError} from '../shared/planner.mjs';
import {normalizeJourneyItinerary,optimizeJourneyItinerary} from '../shared/journey-itinerary.mjs';
import {prepareSourceBoundJourney} from './journey-trip.mjs';
import {boundedResponse,ENERGY_TRIP_SEARCH_LIMITS} from './energy-trip.mjs';
import {HOTEL_SOURCE} from './hotels.mjs';
import {TOLL_SOURCE} from './tolls.mjs';

const ROAD_TTL=900000,HOTEL_TTL=600000,INPUT_LIMIT=256*1024;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const cancelled=signal=>{if(signal?.aborted)throw new RequestError('The comparison was cancelled.',[],'REQUEST_INTERRUPTED');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);
const quoteId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
// Object key order is not part of a declared policy; array order remains binding.
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const party=value=>value===null?null:{adults:value.adults,children:value.children,rooms:value.rooms};
const timestamp=value=>typeof value==='string'&&value.length<=40&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
const current=(value,clock,ttl)=>timestamp(value)!==null&&timestamp(value)<=clock&&clock<timestamp(value)+ttl;
const unknownStopSlots=stops=>stops.reduce((count,stop)=>count+stop.costs.filter(cost=>cost.cents===null).length+stop.energyOffers.reduce((n,offer)=>n+(offer.costCents===null?1:0)+offer.unknownComponents.length,0),0);
const unknownStay=reason=>({status:'unknown',priceCents:null,currency:'EUR',reasons:[reason],fetchedAt:null,quoteExpiresAt:null,source:null});
const unknownToll=reason=>({status:'unknown',tollCents:null,currency:'EUR',reason,fetchedAt:null,quoteExpiresAt:null,source:null,departureAt:null,paymentMethod:'cash',timingScope:'initial-departure-whole-polyline-estimate'});

function validateInput(raw) {
  if(!exact(raw,['candidates'])&&!exact(raw,['candidates','ranking']))fail('Send only selected itinerary candidates and optional common ranking.');
  let bytes;try{bytes=Buffer.byteLength(JSON.stringify(raw));}catch{fail('Send a bounded JSON itinerary comparison.');}
  if(bytes>INPUT_LIMIT||!dense(raw.candidates,1,3))fail('Choose one to three explicitly selected itineraries within the request limit.');
  for(const candidate of raw.candidates){
    if(!exact(candidate,['id','journey','stays','tolls'])||!id(candidate.id)||!['request','unknown'].includes(candidate.tolls)||!dense(candidate.stays,0,8))fail('Use the supported itinerary ID, journey, stays and explicit toll choice.');
    for(const stay of candidate.stays){
      if(!exact(stay,['stopId','quote'])||!id(stay.stopId))fail('Select quote evidence or explicit unknown pricing for every stay.');
      if(stay.quote!==null&&(!exact(stay.quote,['quoteToken','hotelId','offerId','childAges','guestNationality'])||typeof stay.quote.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(stay.quote.quoteToken)||!quoteId(stay.quote.hotelId)||!quoteId(stay.quote.offerId)||!dense(stay.quote.childAges,0,4)||!stay.quote.childAges.every(age=>integer(age,0,17))||typeof stay.quote.guestNationality!=='string'||!/^[A-Z]{2}$/.test(stay.quote.guestNationality)))fail('Use a current opaque stay quote, explicit child ages and nationality.');
    }
  }
  if(new Set(raw.candidates.map(candidate=>candidate.id)).size!==raw.candidates.length)fail('Choose distinct itinerary candidate IDs.');
  return structuredClone(raw);
}

function commonContext(prepared,entry) {
  const value=prepared.context.value,timing=prepared.timing;
  return {origin:entry.request.origin,destination:entry.request.destination,source:prepared.metadata.routeSource.url,vehicle:prepared.energy.vehicle,terminal:prepared.energy.terminal,ranking:prepared.energy.ranking,party:party(value.party),departureInstant:timing.departureInstant,timeZone:timing.timeZone,rules:timing.rules,initialContinuousDrivingSeconds:timing.initialContinuousDrivingSeconds,initialDailyDrivingSeconds:timing.initialDailyDrivingSeconds};
}

function safeStayEvidence(value,selection,clock) {
  if(value?.status!=='ready')return unknownStay('quote-unavailable-or-unmatched');
  const expiry=timestamp(value.quoteExpiresAt),fetched=timestamp(value.fetchedAt);
  if(value.hotelId!==selection.hotelId||value.offerId!==selection.offerId||value.currency!=='EUR'||!integer(value.priceCents,0,1000000000)||!current(value.fetchedAt,clock,HOTEL_TTL)||expiry===null||expiry<=clock||expiry>fetched+HOTEL_TTL||value.source?.url!==HOTEL_SOURCE)return unknownStay('quote-unavailable-or-unmatched');
  return {status:'ready',priceCents:value.priceCents,currency:'EUR',reasons:[],fetchedAt:value.fetchedAt,quoteExpiresAt:value.quoteExpiresAt,source:{name:'Nuitee Connect / LiteAPI',url:HOTEL_SOURCE}};
}

function safeTollEvidence(value,departureAt,clock) {
  const fetched=value?.observedAt??value?.fetchedAt;
  if(value?.status!=='ready'||value.sourceUrl!==TOLL_SOURCE||value.quoteKind!=='provider-estimate'||value.vehicleType!=='2AxlesAuto'||value.paymentMethod!=='cash'||value.departureAt!==departureAt||value.currency!=='EUR'||!integer(value.tollCents,0,1000000000)||value.hasTolls===false&&value.tollCents>0||!current(fetched,clock,ROAD_TTL))return unknownToll('toll-unavailable-or-unmatched');
  return {status:'ready',tollCents:value.tollCents,currency:'EUR',reason:null,fetchedAt:fetched,quoteExpiresAt:new Date(timestamp(fetched)+ROAD_TTL).toISOString(),source:{name:'TollGuru',url:TOLL_SOURCE},departureAt,paymentMethod:'cash',timingScope:'initial-departure-whole-polyline-estimate'};
}

/** One source-bound, finite global comparison; prices are selected evidence, never booking authority. */
export function createItineraryComparisonService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveStayQuote=/** @type {((input:any)=>any)|null} */(null),quoteTolls=/** @type {((input:any)=>Promise<any>)|null} */(null),resolveFuelPrice=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={}) {
  async function compare(raw,{signal=/** @type {AbortSignal|null} */(null)}={}) {
    const input=validateInput(raw);cancelled(signal);
    const rows=input.candidates.map(candidate=>{
      if(!dense(candidate.journey?.energy?.routeIds,1,1))fail('Each itinerary must select exactly one current source road.');
      let entry;
      const prepared=prepareSourceBoundJourney(candidate.journey,{now,resolveFuelPrice,resolveEvSession,getRouteEntry:typeof getRouteEntry==='function'?value=>{entry=structuredClone(getRouteEntry(value));return entry;}:null});
      const stayStops=prepared.context.stops.filter(stop=>stop.kind==='stay');
      if(candidate.stays.length!==stayStops.length||!candidate.stays.every((stay,index)=>stay.stopId===stayStops[index].id))fail('Every stay must have one exact ordered quote selector or explicit unknown price.');
      for(const stop of prepared.energy.candidates[0].stops)if(stop.costs.some(cost=>cost.id==='hotel-quote'||cost.id==='toll-estimate'||cost.id==='toll-timing'))fail('Reserved quote cost IDs cannot be entered as user costs.');
      for(const stop of prepared.energy.candidates[0].stops)if(stayStops.some(stay=>stay.id===stop.id)&&stop.costs.length>=32)fail('Leave one declared stay cost slot for its source quote obligation.');
      for(const [index,selector] of candidate.stays.entries())if(selector.quote&&stayStops[index].party&&selector.quote.childAges.length!==stayStops[index].party.children)fail('Child ages must match the declared stay party.');
      return {input:candidate,prepared,entry,stayStops,stayEvidence:[],toll:unknownToll('not-requested')};
    });
    const common=commonContext(rows[0].prepared,rows[0].entry);
    if(rows.some(row=>!same(commonContext(row.prepared,row.entry),common)))fail('Compare the same endpoints, source, vehicle, party, departure, driving policy, terminal inventory and ranking.');
    if(Object.hasOwn(input,'ranking')&&!same(input.ranking,common.ranking))fail('The common ranking must exactly match each journey ranking.');
    // Reject already inevitable budget excess before any optional paid adapter.
    const evVehicles=new Set(rows.flatMap(row=>row.input.journey.energy.evSessions??[]).map(session=>session.vehicleId));
    if(evVehicles.size>1)fail('Selected EV sessions must use the same provider vehicle across itineraries.');
    // An overnight road has unknown tolls or unknown later-day tariff timing.
    const minimumUnknownSlots=rows.reduce((sum,row)=>sum+unknownStopSlots(row.prepared.energy.candidates[0].stops)+row.input.stays.filter(stay=>stay.quote===null).length+(row.input.tolls==='unknown'||row.stayStops.length?1:0),0);
    if(minimumUnknownSlots>64)fail('Use at most 64 unknown obligations across all selected itineraries.');
    const checkRoads=()=>{
      for(const row of rows){row.prepared.checkFresh();if(timestamp(row.entry.result.fetchedAt)+ROAD_TTL<=now())fail('The source road expired while comparing itineraries.');}
    };
    const resolveStays=async row=>{
      const evidence=[];
      for(const [index,selector] of row.input.stays.entries()){
        cancelled(signal);const stop=row.stayStops[index];
        let value;
        if(selector.quote===null)value=unknownStay('quote-not-selected');
        else if(!stop.party||!stop.checkin||!stop.checkout)value=unknownStay('stay-context-missing');
        else if(typeof resolveStayQuote!=='function')value=unknownStay('quote-registry-unavailable');
        else {
          const selection={...selector.quote,point:structuredClone(stop.point),checkin:stop.checkin,checkout:stop.checkout,party:party(stop.party)};
          value=safeStayEvidence(await resolveStayQuote(selection),selection,now());
        }
        cancelled(signal);
        // A supplier price for a different party cannot establish this itinerary's price.
        if(common.party===null)value=unknownStay('current-party-missing');
        else if(stop.party&&!same(party(stop.party),common.party))value=unknownStay('current-party-mismatch');
        evidence.push({stopId:stop.id,stopLabel:stop.point.label,...value});
      }
      row.stayEvidence=evidence;
    };
    checkRoads();
    for(const row of rows)await resolveStays(row);
    for(const row of rows){
      cancelled(signal);checkRoads();
      if(row.input.tolls!=='request')continue;
      if(row.prepared.timing.departureInstant===null){row.toll=unknownToll('departure-unknown');continue;}
      if(typeof quoteTolls!=='function'){row.toll=unknownToll('provider-unconfigured');continue;}
      const route=row.entry.routes.find(route=>route.id===row.input.journey.energy.routeIds[0]);
      let result;try{result=await quoteTolls({route:structuredClone(route.geometry),departureAt:row.prepared.timing.departureInstant,paymentMethod:'cash'});}catch{row.toll=unknownToll('provider-unavailable');}
      cancelled(signal);checkRoads();
      if(result)row.toll=safeTollEvidence(result,row.prepared.timing.departureInstant,now());
    }
    // Re-read immutable rate tickets after awaited toll requests; expired quotes stay unknown.
    for(const row of rows)await resolveStays(row);
    cancelled(signal);checkRoads();
    for(const row of rows){row.prepared.refreshFuelPrices();row.prepared.refreshEvSessions();}
    const energy={...rows[0].prepared.energy,candidates:rows.map(row=>{
      const candidate=structuredClone(row.prepared.energy.candidates[0]);candidate.id=row.input.id;
      for(const stop of candidate.stops){const quote=row.stayEvidence.find(quote=>quote.stopId===stop.id);if(quote)stop.costs.push({id:'hotel-quote',cents:quote.priceCents});}
      const toll=safeTollEvidence(row.toll.status==='ready'?{status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:row.toll.paymentMethod,departureAt:row.toll.departureAt,currency:row.toll.currency,tollCents:row.toll.tollCents,observedAt:row.toll.fetchedAt}:null,row.prepared.timing.departureInstant,now());
      row.toll=toll.status==='ready'?toll:row.toll.status==='ready'?unknownToll('expired'):row.toll;
      candidate.routeCosts=[{id:'toll-estimate',cents:row.toll.tollCents}];
      if(row.stayStops.length&&row.toll.status==='ready')candidate.routeCosts.push({id:'toll-timing',cents:null});
      return candidate;
    })};
    const unknownSlots=energy.candidates.reduce((sum,candidate)=>sum+candidate.routeCosts.filter(cost=>cost.cents===null).length+unknownStopSlots(candidate.stops),0);
    if(unknownSlots>64)fail('Use at most 64 unknown obligations across all selected itineraries.');
    let assessment;
    try{assessment=optimizeJourneyItinerary(normalizeJourneyItinerary({version:2,energy,timings:rows.map(row=>({candidateId:row.input.id,timing:row.prepared.timing}))}),ENERGY_TRIP_SEARCH_LIMITS);}catch(error){if(error instanceof TypeError)fail('Check the combined supported journey and quote assumptions.');throw error;}
    cancelled(signal);checkRoads();
    const assessedAt=now();
    for(const row of rows){
      row.prepared.checkFuelPricesCurrent();
      row.prepared.checkEvSessionsCurrent();
      for(const quote of row.stayEvidence.filter(quote=>quote.status==='ready'))if(timestamp(quote.quoteExpiresAt)<=assessedAt)fail('A stay quote expired while comparing; refresh its evidence.');
      if(row.toll.status==='ready'&&timestamp(row.toll.quoteExpiresAt)<=assessedAt)fail('A toll estimate expired while comparing; refresh its evidence.');
    }
    const evExpiries=rows.flatMap(row=>row.prepared.metadata.evSessions??[]).filter(session=>session.status==='estimated').map(session=>timestamp(session.quoteExpiresAt));
    const fuelExpiries=rows.flatMap(row=>row.prepared.metadata.fuelPrices??[]).filter(price=>price.status==='estimated').map(price=>timestamp(price.quoteExpiresAt));
    const expiries=rows.flatMap(row=>[row.entry.expiresAt,timestamp(row.entry.result.fetchedAt)+ROAD_TTL,...row.stayEvidence.filter(quote=>quote.status==='ready').map(quote=>timestamp(quote.quoteExpiresAt)),...(row.toll.status==='ready'?[timestamp(row.toll.quoteExpiresAt)]:[])]).concat(fuelExpiries,evExpiries);
    const preparedById=new Map(rows.map(row=>[row.input.id,row.prepared]));
    return boundedResponse({...assessment,plans:assessment.plans.map(plan=>{const prepared=preparedById.get(plan.candidateId);return {...plan,actions:plan.actions.map(action=>({...action,stopLabel:prepared.labels.get(action.stopId)})),timingRows:plan.timingRows.map(row=>({...row,stopLabel:row.stopId===null?prepared.metadata.roads[0].destinationLabel:prepared.labels.get(row.stopId)})),quotedStaysEnergyAndDeclaredCostCents:plan.cashCostCents,totalTripCostCents:null};}),
      candidateContexts:rows.map(row=>({candidateId:row.input.id,...row.prepared.metadata,stayQuotes:row.stayEvidence,tolls:row.toll,contextIssues:row.prepared.contextIssues,windowStatuses:{stops:row.prepared.timing.stops.map(stop=>({stopId:stop.stopId,status:stop.arrivalWindow.status})),destination:{status:row.prepared.timing.destinationWindow.status}},tollTimingStatus:row.stayStops.length?'multi-day-unverified':'initial-departure-estimate-only'})),
      assessedAt:new Date(assessedAt).toISOString(),quoteExpiresAt:new Date(Math.min(...expiries)).toISOString(),pricingScope:'selected-stay-quotes-energy-assumptions-and-declared-costs-with-toll-estimates',recommendationScope:'selected-finite-itineraries-and-entered-constraints-only',excludedCostComponents:['parking','meals'],energyDataMode:rows.some(row=>row.prepared.metadata.evSessions)?'provider-ev-sessions-and-user-assumptions':rows.some(row=>row.prepared.metadata.fuelPrices)?'reported-fuel-prices-and-user-assumptions':'user-assumptions',...(rows.some(row=>row.prepared.metadata.fuelPrices)?{fuelPriceExpiresAt:fuelExpiries.length?new Date(Math.min(...fuelExpiries)).toISOString():null}:{}),...(rows.some(row=>row.prepared.metadata.evSessions)?{evSessionExpiresAt:evExpiries.length?new Date(Math.min(...evExpiries)).toISOString():null}:{}),bookingVerification:'not-booked',arrivalWindowVerification:'not-provider-verified',totalTripCostCents:null,fullProductReady:false,
      disclosure:'Comparison covers only the selected finite provider roads, current whole-stay EUR rate evidence, entered energy purchases and additional declared stop obligations. Missing or unmatched quotes and tolls remain unknown. Energy purchases are counted once; consumed energy is not charged again. A complete-route toll estimate at the initial departure does not establish later-day tariffs: overnight candidates retain an unknown toll-timing obligation. Parking and meals are excluded. Entered driving, rest and arrival windows are assumptions. No room is held or booked, and no whole-trip payable price or complete feasibility guarantee is established.'+(rows.some(row=>row.prepared.metadata.fuelPrices)?' Selected reported pump prices estimate only the entered purchase quantities; compatibility and additional fees are user declarations. This is not a payable or guaranteed future fuel price.':'')+(rows.some(row=>row.prepared.metadata.evSessions)?' Selected whole EV sessions retain unknown charging fees and arrival tariffs; declared capacity, compatibility and eligibility are not verified.':'')});
  }
  return {compare};
}
