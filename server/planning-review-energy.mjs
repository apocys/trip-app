import {validateEvPriceQuery} from './ev-prices.mjs';
import {exactEvSocEnergy} from './ev-sessions.mjs';
import {isDeepStrictEqual as same} from 'node:util';
const clone=structuredClone,fail=()=>{throw new TypeError('planning-review-energy');};
/** Validate joint ownership using only packets actually published by this server
 * execution. Caller candidate JSON never supplies provenance or an issuer grant.
 * @param {any} candidate @param {any[]} packets @param {any} declarations @param {number} now
 */
export function qualifiedReviewEnergy(candidate,packets,declarations,now){
 const energy=candidate.journey.energy;if(!energy||!Array.isArray(energy.stops))fail();const offers=energy.stops.flatMap(stop=>stop.energyOffers.map(offer=>({stop,offer}))),fuel=energy.fuelPrices??[],ev=energy.evSessions??[];
 if(!offers.length){if(fuel.length||ev.length)fail();return {kind:'none',slots:[],expiry:Infinity};}
 if(fuel.length&&ev.length||offers.length!==fuel.length+ev.length)fail();
 if(fuel.length){
  if(fuel.length!==1||!declarations.fuelDeclaration)fail();
  const packet=[...packets].reverse().find(row=>row.path==='/api/fuel-purchase-plan'&&row.expiry>now&&row.result.quoteToken===energy.quoteToken&&row.result.routeId===energy.routeIds[0]);if(!packet)fail();
  const wanted=clone(energy);for(const selection of fuel){const slot=wanted.stops.find(stop=>stop.id===selection.stopId),offer=slot?.energyOffers.find(row=>row.id===selection.offerId),purchase=packet.result.purchases.find(row=>row.stopId===selection.stopId&&row.offerId===selection.offerId);if(!offer||!purchase||offer.purchaseMilliUnits!==purchase.purchaseMilliUnits||slot.energyRequired!==true||slot.energyOffers.length!==1)fail();offer.purchaseMilliUnits=1;}
  if(!same(wanted,packet.input))fail();return {kind:'fuel',slots:fuel.map(selection=>({...clone(selection)})),expiry:packet.expiry};
 }
 const declaration=declarations.evDeclaration;if(!ev.length||ev.length>2||!declaration)fail();const slots=[],proofExpiries=[],ownedIds=ev.map(row=>row.stopId);
 for(const selection of ev){
  const packet=[...packets].reverse().find(row=>row.path==='/api/ev/session-estimates'&&row.expiry>now&&row.result.sessionToken===selection.sessionToken),arrival=packet?.arrival;
  if(!packet||!arrival||arrival.expiry<=now||arrival.input.stopId!==selection.stopId||arrival.input.journey.energy.quoteToken!==energy.quoteToken||!same(arrival.input.journey.energy.routeIds,energy.routeIds)||packet.input.socStart!==arrival.result.socStart||packet.input.startTimeMinutes!==arrival.result.startTimeMinutes)fail();
  let requested,declared;try{const {stationToken,...query}=packet.input;requested=validateEvPriceQuery(query);declared=validateEvPriceQuery({stationId:'planning-declaration',vehicleId:declaration.vehicleId,socStart:0,socEnd:declaration.targetSoc,startTimeMinutes:0,tariffIds:declaration.tariffIds,maxMonthlyFees:declaration.maxMonthlyFees,language:declaration.language});}catch{fail();}
  if('missing' in requested||'missing' in declared)fail();for(const field of ['vehicleId','socEnd','tariffIds','maxMonthlyFees','language'])if(!same(requested[field],declared[field]))fail();
  const selected=energy.stops.find(row=>row.id===selection.stopId),offer=selected?.energyOffers.find(row=>row.id===selection.offerId),estimate=packet.result.offers.find(row=>row.tariffId===selection.tariffId)?.pointEstimates.find(row=>row.plug===selection.plug&&row.powerKw===selection.powerKw),capacity=energy.vehicle.capacityMilliUnits,inventory=exactEvSocEnergy(capacity,packet.input.socStart,declaration.targetSoc);
  if(!offer||!estimate||selected.energyRequired!==true||selected.energyOffers.length!==1||selection.vehicleId!==declaration.vehicleId||selection.compatible!==true||selection.eligible!==true||selection.plug!==declaration.connector||selection.powerKw<declaration.minPowerKw||offer.fromMilliUnits!==arrival.result.fromMilliUnits||!inventory||offer.purchaseMilliUnits!==inventory.purchaseMilliUnits||offer.durationSeconds!==estimate.durationMinutes*60||!same(selected.point.coordinates,packet.result.sessionPoint.coordinates))fail();
  const wanted=clone(candidate.journey),index=wanted.context.stops.findIndex(row=>row.id===selection.stopId);if(index<0)fail();
  const stripped=wanted.context.stops.slice(index).filter(row=>ownedIds.includes(row.id)).map(row=>row.id);
  for(const id of stripped){const row=wanted.energy.stops.find(row=>row.id===id);row.energyRequired=false;row.energyOffers=[];wanted.context.schedule.stops.find(row=>row.stopId===id).activitySeconds=declaration.serviceMinutes*60;}
  wanted.energy.evSessions=wanted.energy.evSessions.filter(row=>!stripped.includes(row.stopId));if(!wanted.energy.evSessions.length)delete wanted.energy.evSessions;
  if(!same(wanted,arrival.input.journey))fail();
  proofExpiries.push(packet.expiry,arrival.expiry);
  slots.push({...clone(selection),stationToken:packet.input.stationToken,stationId:packet.input.stationId,activitySeconds:declaration.serviceMinutes*60+offer.durationSeconds});
 }
 return {kind:'ev',slots,expiry:Math.min(...proofExpiries)};
}
/** Copy only genuinely newly qualified owned energy changes into expected fixed
 * context. All unrelated declarations/slots remain byte-identical.
 * @param {any} expected @param {any} actual @param {any} original @param {any} fresh
 */
export function applyQualifiedEnergyChange(expected,actual,original,fresh){
 if(original.kind!==fresh.kind||original.slots.length!==fresh.slots.length)fail();
 for(const slot of original.slots){const next=fresh.slots.find(row=>row.stopId===slot.stopId&&row.offerId===slot.offerId);if(!next)fail();
  if(original.kind==='fuel'){if(!same(slot,next))fail();}
  else if(slot.stationId!==next.stationId||slot.stationToken!==next.stationToken||slot.vehicleId!==next.vehicleId||slot.extraCostCents!==next.extraCostCents)fail();
  const row=expected.journey.energy.stops.find(row=>row.id===slot.stopId),updated=actual.journey.energy.stops.find(row=>row.id===slot.stopId);if(!row||!updated||row.energyOffers.length!==1||updated.energyOffers.length!==1||row.energyOffers[0].id!==updated.energyOffers[0].id)fail();
  row.energyOffers=clone(updated.energyOffers);
  if(original.kind==='ev'){const timing=expected.journey.context.schedule.stops.find(row=>row.stopId===slot.stopId),actualTiming=actual.journey.context.schedule.stops.find(row=>row.stopId===slot.stopId);if(actualTiming?.activitySeconds!==next.activitySeconds)fail();timing.activitySeconds=next.activitySeconds;}
 }
 if(original.kind==='ev')expected.journey.energy.evSessions=clone(actual.journey.energy.evSessions);
}

/** Retained selections are immutable declarations, rather than newly generated
 * purchases. Only this execution's completed comparison can prove issuer time.
 * @param {any} candidate @param {any} retained @param {any} assessment @param {number} now
 */
export function qualifiedRetainedReviewEnergy(candidate,retained,assessment,now){
 const energy=candidate.journey.energy,context=candidate.journey.context,selected=energy.stops.filter(row=>row.energyOffers.length),fuel=energy.fuelPrices??[],ev=energy.evSessions??[],ids=new Set(retained.stops.map(row=>row.id));
 if(!same(selected,retained.stops)||!same(fuel,retained.fuelPrices)||!same(ev,retained.evSessions)||!same(context.schedule.stops.filter(row=>ids.has(row.stopId)),retained.schedule)||!same(context.restSeconds.filter(row=>ids.has(row.stopId)),retained.restSeconds))fail();
 const contexts=assessment.candidateContexts?.filter(row=>row.candidateId===candidate.id);if(contexts?.length!==1)fail();const source=contexts[0],deadlines=[];
 for(const [kind,selections,evidence]of [['fuel',fuel,source.fuelPrices??[]],['ev',ev,source.evSessions??[]]])for(const selection of selections){
  const rows=evidence.filter(row=>row.stopId===selection.stopId&&row.offerId===selection.offerId),slot=selected.find(row=>row.id===selection.stopId),offer=slot?.energyOffers.find(row=>row.id===selection.offerId);if(rows.length!==1||!offer)fail();const row=rows[0],expiry=Date.parse(row.quoteExpiresAt??'');
  if(row.status!=='estimated'||!Number.isFinite(expiry)||expiry<=now||row.purchaseMilliUnits!==offer.purchaseMilliUnits||row.extraCostCents!==selection.extraCostCents)fail();
  for(const field of kind==='fuel'?['stationId','fuel']:['vehicleId','tariffId','plug','powerKw'])if(!same(row[field],selection[field]))fail();
  if(kind==='ev'&&(row.fromMilliUnits!==offer.fromMilliUnits||row.durationSeconds!==offer.durationSeconds))fail();deadlines.push(expiry);
 }
 return {kind:'retained',slots:[],expiry:Math.min(...deadlines)};
}
