import {validateOvernightRoad} from './overnight-alternatives.mjs';
import {captureItineraryPlan,itineraryCompatibilityKey,itineraryIdentity,projectItineraryJourney} from './itinerary-comparison-ui.mjs';
import {journeyRequestFromDraft} from './energy-plan-ui.mjs';
import {fuelEnergySourceExpiry,fuelEnergyDraftExpiry,selectFuelEnergySource} from './fuel-energy.mjs';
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

/** Detached, atomic complete advanced fuel proposals from an already retained
 * source ticket. At most three whole roads are requested, one second apart;
 * no fuel/rate search or base itinerary edit occurs. extraCostCents declares all
 * additional charges at the inserted stop; it is represented once on the offer
 * (null remains unknown), with zero duplicate other-stop charge. All costs remain source
 * selectors or explicit declarations, with unknown additional fees preserved.
 * @param {any} current Capturable advanced joint plan.
 * @param {{fuelRecord:any,stationIds:string[],insertionAfterStop:string|null,serviceMinutes:number,breakMinutes:number,compatible:boolean,extraCostCents:number|null,purchaseMode:string,purchaseMilliUnits:number|null,hotelOptions:any[],existingPlans:any[]}} batch Bounded retained evidence and traveller declarations.
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:(()=>number)|number,wait?:(ms:number,signal?:AbortSignal)=>Promise<any>,isCurrent?:()=>boolean}} dependencies
 */
export async function prepareFuelJourneys(current,batch,{route,signal,now=()=>Date.now(),wait=sleep,isCurrent=()=>true}={}){
 const clock=typeof now==='function'?now:()=>now,initial=clock();
 if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');
 if(typeof route!=='function'||!Number.isFinite(initial)||!current||current.mode!==undefined||current.energyDraft?.joint!==true||!validRoadSnapshot(current.snapshot)||!liveHotelRoadContext(current.snapshot,{now:initial}))fail('need');
 if(!exact(batch,['fuelRecord','stationIds','insertionAfterStop','serviceMinutes','breakMinutes','compatible','extraCostCents','purchaseMode','purchaseMilliUnits','hotelOptions','existingPlans'])||!dense(batch.stationIds,1,3)||!dense(batch.hotelOptions,0,864)||!dense(batch.existingPlans,0,3)||!exact(batch.fuelRecord,['fuelToken','expiry','sources'])||!dense(batch.fuelRecord.sources,1,20))fail('invalid');
 if(batch.stationIds.length+batch.existingPlans.length>3)fail('limit');
 if(new Set(batch.stationIds).size!==batch.stationIds.length)fail('duplicate');
 if(!integer(batch.serviceMinutes,0,60)||!integer(batch.breakMinutes,0,1440)||batch.compatible!==true||batch.extraCostCents!==null&&!integer(batch.extraCostCents,0,1000000000)||!['minimum-terminal','finite-declared'].includes(batch.purchaseMode)||batch.purchaseMode==='minimum-terminal'&&batch.purchaseMilliUnits!==null)fail('invalid');
 const captured=clone(current),input=clone(batch),identity=key(current),inputIdentity=key(batch),selections={...(captured.staySelections??{})};
 for(const stay of captured.stays??[]){if(!stay.quote||selections[stay.stopId])continue;const matches=input.hotelOptions.filter(option=>option.stopId===stay.stopId&&key(option.quote)===key(stay.quote));if(matches.length!==1)fail('expired');selections[stay.stopId]=matches[0].key;}
 for(const [stopId,selection] of Object.entries(selections)){const matches=input.hotelOptions.filter(option=>option?.stopId===stopId&&option.key===selection);if(matches.length!==1||!Number.isFinite(matches[0].expiry)||matches[0].expiry<=initial)fail('expired');}
 const base=captureItineraryPlan(captured,selections,input.hotelOptions,{id:'fuel-journeys-base',now:initial}),kind=base.journey.energy.vehicle.kind,stops=base.snapshot.stops;
 if(!['petrol','diesel'].includes(kind)||stops.length>=8||input.insertionAfterStop!==null&&!stops.some(stop=>stop.id===input.insertionAfterStop))fail('invalid');
 if(!dense(base.energyDraft.stops,stops.length,stops.length)||base.energyDraft.stops.some((row,index)=>row.id!==stops[index].id||row.pointIdentity!==key(stops[index].point)||row.stopKind!==stops[index].kind||!integer(row.pointVersion,0,Number.MAX_SAFE_INTEGER-1)))fail('invalid');
 const projected=journeyRequestFromDraft(base.snapshot,kind,stops,base.energyDraft,{...base.settings,schedule:base.schedule,stops});projected.energy.routeIds=[base.snapshot.selectedRouteId];
 if(key(projectItineraryJourney(projected))!==key(base.journey))fail('changed');
 if(input.purchaseMode==='minimum-terminal'&&(base.journey.energy.terminal.comparisonMode!=='equal-inventory'||base.energyDraft.stops.some(row=>row.offers.length)))fail('invalid');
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
 for(const selection of selected){
  if(lastStart!==-Infinity){guard();await wait(Math.max(0,1000-(clock()-lastStart)),signal);guard();}
  const stop={id:stopId,point:clone(selection.source.point),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:selection.source.sourceUrl},index=input.insertionAfterStop===null?0:stops.findIndex(row=>row.id===input.insertionAfterStop)+1;
  const ordered=clone(stops);ordered.splice(index,0,stop);const nextStops=normalizeTripStops(ordered),schedule=scheduleForStops(base.schedule,nextStops);schedule.stops[index].breakMinutes=input.breakMinutes;schedule.stops[index].activitySeconds=input.serviceMinutes*60;
  const request={origin:routePoint(base.snapshot.origin),destination:routePoint(base.snapshot.destination),waypoints:tripWaypointPoints(nextStops)};
  guard();lastStart=clock();let result;try{result=await route(clone(request),{signal});}catch(error){guard();throw error;}guard();
  const fresh=validateOvernightRoad(result,request,base.snapshot.result,nextStops,clock());if(!fresh)fail('unavailable');
  const snapshot={...clone(base.snapshot),...fresh,origin:clone(base.snapshot.origin),destination:clone(base.snapshot.destination)},road=snapshot.result.routes.find(row=>row.id===snapshot.selectedRouteId);
  const quantity=input.purchaseMode==='minimum-terminal'?minimumFuelPurchase({vehicle:base.journey.energy.vehicle,terminal:base.journey.energy.terminal,legs:road.legs,stationStopIndex:index}):input.purchaseMilliUnits;
  const energyDraft=clone(base.energyDraft),row={id:stopId,pause:'0',rest:'',cost:'0',required:true,offers:[{id:offerId,quantity:decimal(quantity,3),from:'',duration:String(input.serviceMinutes),price:'',sourceMode:'reported',compatible:true,extraCost:input.extraCostCents===null?'':decimal(input.extraCostCents,2),fuelSource:selectFuelEnergySource(selection.source,stop,kind,{now:clock()})}],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:key(stop.point),pointVersion:version,stopKind:'break'};
  energyDraft.stops.splice(index,0,row);
  const journey=journeyRequestFromDraft(snapshot,kind,nextStops,energyDraft,{...base.settings,schedule,stops:nextStops});journey.energy.routeIds=[snapshot.selectedRouteId];
  const next={...captured,journey,snapshot,schedule,energyDraft,sourceExpiry:Math.min(earliest,instant(snapshot.result.quoteExpiresAt)),fuelExpiry:Math.min(earliest,fuelEnergyDraftExpiry(energyDraft,{now:clock()}))};
  const plan=captureItineraryPlan(next,selections,input.hotelOptions,{id:`fuel-${globalThis.crypto.randomUUID()}`,now:clock()});
  if(itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)||input.existingPlans.some(existing=>itineraryCompatibilityKey(existing)!==itineraryCompatibilityKey(plan)))fail('invalid');
  if([...input.existingPlans,...plans].some(existing=>itineraryIdentity(existing)===itineraryIdentity(plan)))fail('duplicate');
  plans.push(plan);guard();
 }
 guard();if(plans.some(plan=>plan.expiry<=clock()))fail('expired');return freeze(plans);
}
