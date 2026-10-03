import {validateOvernightRoad} from './overnight-alternatives.mjs';
import {captureItineraryPlan,itineraryCompatibilityKey,itineraryIdentity,projectItineraryJourney} from './itinerary-comparison-ui.mjs';
import {journeyRequestFromDraft} from './energy-plan-ui.mjs';
import {fuelEnergySourceExpiry,fuelEnergyDraftExpiry,selectFuelEnergySource,FUEL_ENERGY_SOURCE} from './fuel-energy.mjs';
import {optimizeFuelPurchases} from './fuel-purchases.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {validRoadSnapshot} from './route-drafts.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {scheduleForStops} from './trip-schedule.mjs';

const clone=value=>structuredClone(value),key=value=>JSON.stringify(value);
const fail=code=>{throw new TypeError(code);};
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(field=>typeof field==='string'&&fields.includes(field));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const decimal=(value,places)=>{const scale=10**places,whole=Math.floor(value/scale),fraction=String(value%scale).padStart(places,'0').replace(/0+$/,'');return String(whole)+(fraction?'.'+fraction:'');};
const routePoint=point=>({label:point.label,coordinates:[...point.coordinates]});
const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
 if(signal?.aborted){reject(new TypeError('cancelled'));return;}
 const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new TypeError('cancelled'));};
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});
});

/** Minimum single purchase for declared constant consumption and equal terminal
 * inventory. Uses the kernel's per-leg integer ceiling; checks arrival reserve,
 * tank headroom and every later leg. This does not optimize multiple purchases.
 * @param {{vehicle:any,terminal:any,legs:any[],stationStopIndex:number}} input
 * @returns {number} Exact positive mL; throws when no purchase is needed/feasible.
 */
export function minimumFuelPurchase({vehicle,terminal,legs,stationStopIndex}){
 if(!vehicle||!['petrol','diesel'].includes(vehicle.kind)||!integer(vehicle.capacityMilliUnits,1,1000000000)||!integer(vehicle.initialMilliUnits,0,vehicle.capacityMilliUnits)||!integer(vehicle.reserveMilliUnits,0,vehicle.capacityMilliUnits)||!integer(vehicle.consumptionMilliUnitsPer100Km,1,2000000)||!terminal||terminal.comparisonMode!=='equal-inventory'||!integer(terminal.minimumMilliUnits,0,vehicle.capacityMilliUnits)||!dense(legs,2,9)||!integer(stationStopIndex,0,legs.length-2)||legs.some(leg=>!integer(leg?.distanceMeters,0,50000000)))fail('invalid');
 const consumed=legs.map(leg=>Number((BigInt(leg.distanceMeters)*BigInt(vehicle.consumptionMilliUnitsPer100Km)+99999n)/100000n));
 const target=Math.max(vehicle.reserveMilliUnits,terminal.minimumMilliUnits),quantity=target+consumed.reduce((total,value)=>total+value,0)-vehicle.initialMilliUnits;
 if(quantity<=0)fail('notNeeded');
 let inventory=vehicle.initialMilliUnits;
 for(const [index,used] of consumed.entries()){
  inventory-=used;if(inventory<vehicle.reserveMilliUnits)fail('unreachable');
  if(index===stationStopIndex){if(quantity>vehicle.capacityMilliUnits-inventory)fail('headroom');inventory+=quantity;}
 }
 if(inventory!==target)fail('invalid');return quantity;
}

/** Validate the complete server assessment against the captured road/profile and
 * selectors. The shared integer solver independently checks its scoped optimum;
 * public card prices never become purchase authority.
 */
export function validatedFuelSplit(result,request,legs,indices,sources,deadline,now){
 const fields=['status','pricingScope','quoteToken','routeId','vehicle','terminal','quoteExpiresAt','assessedAt','purchases','fuelPrices','totalPumpCostCents','terminalMilliUnits','search','payableQuote','fullProductReady'];
 const priceFields=['stopId','offerId','stationId','fuel','status','priceMilliEurosPerLitre','purchaseMilliUnits','pumpCostCents','extraCostCents','costCents','unknownComponents','reason','observedAt','fetchedAt','quoteExpiresAt','source','compatibility','pricing','payableQuote'];
 if(exact(result,['status','reason','payableQuote','fullProductReady'])&&result.status==='unavailable'&&result.reason==='search-limit'&&result.payableQuote===false&&result.fullProductReady===false)fail('searchLimit');
 if(exact(result,['status','reason','payableQuote','fullProductReady'])&&result.status==='unavailable'&&result.reason==='no-feasible-split'&&result.payableQuote===false&&result.fullProductReady===false)fail('noFeasible');
 const pricingScope=indices.length===1?'selected-one-stop-reported-pump-estimate':indices.length===2?'selected-two-stop-reported-pump-estimate':'selected-stops-reported-pump-estimate';
 if(!exact(result,fields)||result.status!=='ready'||result.pricingScope!==pricingScope||result.quoteToken!==request.quoteToken||result.routeId!==request.routeIds[0]||key(result.vehicle)!==key(request.vehicle)||key(result.terminal)!==key(request.terminal)||result.payableQuote!==false||result.fullProductReady!==false||!dense(result.purchases,indices.length,indices.length)||!dense(result.fuelPrices,indices.length,indices.length)||!Number.isFinite(instant(result.assessedAt))||instant(result.assessedAt)>now||instant(result.assessedAt)<Math.max(...sources.map(source=>instant(source.fetchedAt))))fail('unavailable');
 const expiry=instant(result.quoteExpiresAt);
 if(!Number.isFinite(expiry)||expiry<=now||expiry>deadline)fail('expired');
 const prices=result.fuelPrices.map((row,index)=>{
  const selector=request.fuelPrices[index],purchase=result.purchases[index],source=sources[index],stop=request.stops[indices[index]];
  if(!exact(row,priceFields)||!exact(purchase,['stopId','offerId','stationId','fuel','purchaseMilliUnits','pumpCostCents'])||['stopId','offerId','stationId','fuel'].some(field=>row[field]!==selector[field]||purchase[field]!==selector[field])||row.stopId!==stop.id||row.status!=='estimated'||!integer(row.priceMilliEurosPerLitre,1,9999)||!integer(row.purchaseMilliUnits,1,request.vehicle.capacityMilliUnits)||row.purchaseMilliUnits!==purchase.purchaseMilliUnits||row.pumpCostCents!==purchase.pumpCostCents||!integer(row.pumpCostCents,0,1000000000)||row.extraCostCents!==selector.extraCostCents||row.costCents!==row.pumpCostCents+(selector.extraCostCents??0)||!integer(row.costCents,0,1000000000)||key(row.unknownComponents)!==key(selector.extraCostCents===null?['extra-cost']:[])||row.reason!==null||row.observedAt!==source.observedAt||row.fetchedAt!==source.fetchedAt||!Number.isFinite(instant(row.quoteExpiresAt))||instant(row.quoteExpiresAt)<=now||instant(row.quoteExpiresAt)>source.expiresAt||expiry>instant(row.quoteExpiresAt)||!exact(row.source,['name','url'])||row.source.name!=='French reported fuel prices'||row.source.url!==FUEL_ENERGY_SOURCE||row.compatibility!=='user-confirmed'||row.pricing!=='reported-pump-estimate'||row.payableQuote!==false)fail('unavailable');
  const pump=Number((BigInt(row.purchaseMilliUnits)*BigInt(row.priceMilliEurosPerLitre)+5000n)/10000n);if(pump!==row.pumpCostCents)fail('unavailable');return row.priceMilliEurosPerLitre;
 });
 let optimum;try{optimum=optimizeFuelPurchases({vehicle:request.vehicle,terminal:request.terminal,legs,stationStopIndices:indices,priceMilliEurosPerLitre:prices});}catch(error){fail(error?.message==='search-limit'?'searchLimit':'unavailable');}
 if(key(optimum.purchaseMilliUnits)!==key(result.purchases.map(row=>row.purchaseMilliUnits))||key(optimum.pumpCostCents)!==key(result.purchases.map(row=>row.pumpCostCents))||optimum.totalPumpCostCents!==result.totalPumpCostCents||optimum.terminalMilliUnits!==result.terminalMilliUnits||key(optimum.search)!==key(result.search))fail('unavailable');
 return {quantities:optimum.purchaseMilliUnits,expiry};
}

/** Detached, atomic complete advanced fuel proposals from an already retained
 * source ticket. At most three whole roads are requested, one second apart;
 * no fuel/rate search or base itinerary edit occurs. Two to eight selected stops
 * share one whole road and a local private-price assessment, retaining one proposal. extraCostCents declares all
 * additional charges at the inserted stop; it is represented once on the offer
 * (null remains unknown), with zero duplicate other-stop charge. All costs remain source
 * selectors or explicit declarations, with unknown additional fees preserved.
 * @param {any} current Capturable advanced joint plan.
 * @param {{fuelRecord:any,stationIds:string[],insertionAfterStop:string|null,stationInsertions?:Array<{stationId:string,beforeStopId:string|null}>,serviceMinutes:number,breakMinutes:number,compatible:boolean,extraCostCents:number|null,purchaseMode:string,purchaseMilliUnits:number|null,hotelOptions:any[],existingPlans:any[]}} batch Bounded retained evidence and traveller declarations. Optional paired insertion gaps refer to existing stops, in driving order; null places a station after the last existing stop.
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,planFuelPurchases?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:(()=>number)|number,wait?:(ms:number,signal?:AbortSignal)=>Promise<any>,isCurrent?:()=>boolean}} dependencies
 */
export async function prepareFuelJourneys(current,batch,{route,planFuelPurchases,signal,now=()=>Date.now(),wait=sleep,isCurrent=()=>true}={}){
 const clock=typeof now==='function'?now:()=>now,initial=clock();
 if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');
 if(typeof route!=='function'||!Number.isFinite(initial)||!current||current.mode!==undefined||current.energyDraft?.joint!==true||!validRoadSnapshot(current.snapshot)||!liveHotelRoadContext(current.snapshot,{now:initial}))fail('need');
 const interleaved=Object.hasOwn(batch??{},'stationInsertions');
 if(!exact(batch,['fuelRecord','stationIds','insertionAfterStop',...(interleaved?['stationInsertions']:[]),'serviceMinutes','breakMinutes','compatible','extraCostCents','purchaseMode','purchaseMilliUnits','hotelOptions','existingPlans'])||!dense(batch.stationIds,1,8)||!dense(batch.hotelOptions,0,864)||!dense(batch.existingPlans,0,3)||!exact(batch.fuelRecord,['fuelToken','expiry','sources'])||!dense(batch.fuelRecord.sources,1,20))fail('invalid');
 const paired=['single-stop-source','two-stop-split','multi-stop-split'].includes(batch.purchaseMode);
 if(interleaved&&(!paired||batch.insertionAfterStop!==null||!dense(batch.stationInsertions,batch.stationIds.length,batch.stationIds.length)||batch.stationInsertions.some((row,index)=>!exact(row,['stationId','beforeStopId'])||row.stationId!==batch.stationIds[index])))fail('invalid');
 if((paired?1:batch.stationIds.length)+batch.existingPlans.length>3)fail('limit');
 if(paired&&(!dense(batch.stationIds,batch.purchaseMode==='single-stop-source'?1:2,batch.purchaseMode==='single-stop-source'?1:batch.purchaseMode==='two-stop-split'?2:8)||typeof planFuelPurchases!=='function'))fail('invalid');
 if(new Set(batch.stationIds).size!==batch.stationIds.length)fail('duplicate');
 if(!integer(batch.serviceMinutes,0,60)||!integer(batch.breakMinutes,0,1440)||batch.compatible!==true||batch.extraCostCents!==null&&!integer(batch.extraCostCents,0,1000000000)||!['minimum-terminal','finite-declared','single-stop-source','two-stop-split','multi-stop-split'].includes(batch.purchaseMode)||batch.purchaseMode!=='finite-declared'&&batch.purchaseMilliUnits!==null)fail('invalid');
 const captured=clone(current),input=clone(batch),identity=key(current),inputIdentity=key(batch),selections={...(captured.staySelections??{})};
 for(const stay of captured.stays??[]){if(!stay.quote||selections[stay.stopId])continue;const matches=input.hotelOptions.filter(option=>option.stopId===stay.stopId&&key(option.quote)===key(stay.quote));if(matches.length!==1)fail('expired');selections[stay.stopId]=matches[0].key;}
 for(const [stopId,selection] of Object.entries(selections)){const matches=input.hotelOptions.filter(option=>option?.stopId===stopId&&option.key===selection);if(matches.length!==1||!Number.isFinite(matches[0].expiry)||matches[0].expiry<=initial)fail('expired');}
 const base=captureItineraryPlan(captured,selections,input.hotelOptions,{id:'fuel-journeys-base',now:initial}),kind=base.journey.energy.vehicle.kind,stops=base.snapshot.stops;
 if(!['petrol','diesel'].includes(kind)||stops.length>(paired?8-input.stationIds.length:7)||input.insertionAfterStop!==null&&!stops.some(stop=>stop.id===input.insertionAfterStop))fail('invalid');
 const gaps=interleaved?input.stationInsertions.map(row=>row.beforeStopId===null?stops.length:stops.findIndex(stop=>stop.id===row.beforeStopId)):null;
 if(gaps?.some((gap,index)=>gap<0||index>0&&gap<gaps[index-1]))fail('invalid');
 if(!dense(base.energyDraft.stops,stops.length,stops.length)||base.energyDraft.stops.some((row,index)=>row.id!==stops[index].id||row.pointIdentity!==key(stops[index].point)||row.stopKind!==stops[index].kind||!integer(row.pointVersion,0,Number.MAX_SAFE_INTEGER-1)))fail('invalid');
 const projected=journeyRequestFromDraft(base.snapshot,kind,stops,base.energyDraft,{...base.settings,schedule:base.schedule,stops});projected.energy.routeIds=[base.snapshot.selectedRouteId];
 if(key(projectItineraryJourney(projected))!==key(base.journey))fail('changed');
 if(input.purchaseMode!=='finite-declared'&&(base.journey.energy.terminal.comparisonMode!=='equal-inventory'||base.energyDraft.stops.some(row=>row.offers.length)))fail('invalid');
 if(input.purchaseMode==='finite-declared'&&!integer(input.purchaseMilliUnits,1,base.journey.energy.vehicle.capacityMilliUnits))fail('invalid');
 if(input.existingPlans.some(plan=>!Number.isFinite(plan?.expiry)||plan.expiry<=initial))fail('expired');
 if(input.existingPlans.some(plan=>itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)))fail('invalid');
 if(!Number.isFinite(input.fuelRecord.expiry)||input.fuelRecord.expiry<=initial)fail('expired');
 const fixed=new Set([base.snapshot.origin,...stops.map(stop=>stop.point),base.snapshot.destination].map(point=>key(point.coordinates))),seen=new Set();
 const selected=input.stationIds.map(stationId=>{
  const matches=input.fuelRecord.sources.filter(source=>source.stationId===stationId);if(matches.length!==1)fail('invalid');const source=matches[0];
  if(!exact(source,['fuelToken','stationId','fuel','point','priceMilliEurosPerLitre','observedAt','fetchedAt','expiresAt','sourceUrl'])||source.fuelToken!==input.fuelRecord.fuelToken||!exact(source.point,['label','coordinates'])||!dense(source.point.coordinates,2,2)||kind==='diesel'&&source.fuel!=='Gazole'||kind==='petrol'&&source.fuel==='Gazole')fail('invalid');
  const expiry=fuelEnergySourceExpiry(source,{now:initial}),coordinates=key(source.point.coordinates);if(fixed.has(coordinates)||seen.has(coordinates))fail('duplicate');seen.add(coordinates);return {source,expiry};
 });
 const oldFuelExpiry=fuelEnergyDraftExpiry(base.energyDraft,{now:initial}),earliest=Math.min(base.expiry,input.fuelRecord.expiry,...selected.map(row=>row.expiry),...input.existingPlans.map(plan=>plan.expiry),...(oldFuelExpiry===null?[]:[oldFuelExpiry]));
 const stopId=`fuel-journey-${globalThis.crypto.randomUUID()}`,offerId='reported-fill',version=Math.max(0,...base.energyDraft.stops.map(row=>row.pointVersion))+1;
 function guard(){if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity||key(batch)!==inputIdentity)fail('changed');if(!Number.isFinite(earliest)||!Number.isFinite(clock())||clock()>=earliest)fail('expired');}
 guard();const plans=[];let lastStart=-Infinity;
 for(const group of paired?[selected]:selected.map(selection=>[selection])){
  if(lastStart!==-Infinity){guard();await wait(Math.max(0,1000-(clock()-lastStart)),signal);guard();}
  const index=input.insertionAfterStop===null?0:stops.findIndex(row=>row.id===input.insertionAfterStop)+1;
  const inserted=group.map((selection,ordinal)=>({id:ordinal===0?stopId:`fuel-journey-${globalThis.crypto.randomUUID()}`,point:clone(selection.source.point),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:selection.source.sourceUrl}));
  const ordered=[];
  for(let gap=0;gap<=stops.length;gap++){inserted.forEach((stop,ordinal)=>{if((gaps?.[ordinal]??index)===gap)ordered.push(stop);});if(gap<stops.length)ordered.push(clone(stops[gap]));}
  const nextStops=normalizeTripStops(ordered),indices=inserted.map(stop=>nextStops.findIndex(row=>row.id===stop.id)),schedule=scheduleForStops(base.schedule,nextStops);
  for(const stationIndex of indices){schedule.stops[stationIndex].breakMinutes=input.breakMinutes;schedule.stops[stationIndex].activitySeconds=input.serviceMinutes*60;}
  const request={origin:routePoint(base.snapshot.origin),destination:routePoint(base.snapshot.destination),waypoints:tripWaypointPoints(nextStops)};
  guard();lastStart=clock();let result;try{result=await route(clone(request),{signal});}catch(error){guard();throw error;}guard();
  const fresh=validateOvernightRoad(result,request,base.snapshot.result,nextStops,clock());if(!fresh)fail('unavailable');
  const snapshot={...clone(base.snapshot),...fresh,origin:clone(base.snapshot.origin),destination:clone(base.snapshot.destination)},road=snapshot.result.routes.find(row=>row.id===snapshot.selectedRouteId);
  const energyDraft=clone(base.energyDraft),rows=inserted.map((stop,ordinal)=>({id:stop.id,pause:'0',rest:'',cost:'0',required:true,offers:[{id:offerId,quantity:decimal(paired?1:input.purchaseMode==='minimum-terminal'?minimumFuelPurchase({vehicle:base.journey.energy.vehicle,terminal:base.journey.energy.terminal,legs:road.legs,stationStopIndex:index}):input.purchaseMilliUnits,3),from:'',duration:String(input.serviceMinutes),price:'',sourceMode:'reported',compatible:true,extraCost:input.extraCostCents===null?'':decimal(input.extraCostCents,2),fuelSource:selectFuelEnergySource(group[ordinal].source,stop,kind,{now:clock()})}],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:key(stop.point),pointVersion:version,stopKind:'break'}));
  const energyRows=new Map([...energyDraft.stops,...rows].map(row=>[row.id,row]));energyDraft.stops=nextStops.map(stop=>energyRows.get(stop.id));
  const project=()=>{const journey=journeyRequestFromDraft(snapshot,kind,nextStops,energyDraft,{...base.settings,schedule,stops:nextStops});journey.energy.routeIds=[snapshot.selectedRouteId];return journey;};
  let journey=project(),splitExpiry=earliest;
  if(paired){
   const seed=clone(journey.energy);let response;guard();try{response=await planFuelPurchases(clone(seed),{signal});}catch(error){guard();throw error;}guard();
   const split=validatedFuelSplit(response,seed,road.legs,indices,group.map(selection=>selection.source),Math.min(instant(snapshot.result.quoteExpiresAt),...group.map(selection=>selection.expiry)),clock());splitExpiry=split.expiry;
   rows.forEach((row,ordinal)=>{row.offers[0].quantity=decimal(split.quantities[ordinal],3);});journey=project();
  }
  const next={...captured,journey,snapshot,schedule,energyDraft,sourceExpiry:Math.min(earliest,splitExpiry,instant(snapshot.result.quoteExpiresAt)),fuelExpiry:Math.min(earliest,fuelEnergyDraftExpiry(energyDraft,{now:clock()}))};
  const plan=captureItineraryPlan(next,selections,input.hotelOptions,{id:`fuel-${globalThis.crypto.randomUUID()}`,now:clock()});
  if(itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)||input.existingPlans.some(existing=>itineraryCompatibilityKey(existing)!==itineraryCompatibilityKey(plan)))fail('invalid');
  if([...input.existingPlans,...plans].some(existing=>itineraryIdentity(existing)===itineraryIdentity(plan)))fail('duplicate');
  plans.push(plan);guard();
 }
 guard();if(plans.some(plan=>plan.expiry<=clock()))fail('expired');return freeze(plans);
}
