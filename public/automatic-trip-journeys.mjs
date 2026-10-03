import {prepareOvernightJourneys} from './overnight-journeys.mjs';
import {prepareFuelJourneys} from './fuel-journeys.mjs';
import {prepareChargingJourneys} from './charging-journeys.mjs';
import {overnightHotelChoices} from './overnight-alternatives.mjs';
import {captureItineraryPlan,itineraryCollectedHotelOptions,itineraryCompatibilityKey,itineraryPlanSelections,projectItineraryJourney} from './itinerary-comparison-ui.mjs';
import {fuelEnergySourceExpiry} from './fuel-energy.mjs';
import {evEnergySourceExpiry,evEnergySourceKey,evEnergySessionInventory} from './ev-energy.mjs';
import {journeyRequestFromDraft} from './energy-plan-ui.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';

const clone=value=>structuredClone(value),key=value=>JSON.stringify(value);
const fail=code=>{throw new TypeError(code);};
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(field=>typeof field==='string'&&fields.includes(field));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const sameParty=(a,b)=>a&&b&&['adults','children','rooms'].every(field=>a[field]===b[field]);
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
 if(signal?.aborted){reject(new TypeError('cancelled'));return;}
 const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new TypeError('cancelled'));};
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});
});
function nextDate(value,days=1){const at=Date.parse(`${value}T12:00:00Z`);if(!/^\d{4}-\d{2}-\d{2}$/.test(value??'')||!Number.isFinite(at)||new Date(at).toISOString().slice(0,10)!==value)fail('invalid');return new Date(at+days*86400000).toISOString().slice(0,10);}

/** Exhaustively enumerate this deliberately retained finite source inventory.
 * Every hotel combination, optional energy-stop subset/order and insertion gap is
 * evaluated or the entire action fails. No corridor-wide optimum is claimed.
 * The hard 24-candidate limit rejects before provider requests, never truncates.
 * Liquid positive fills optimize the fixed equal-terminal inventory target. Zero-fill
 * candidates retain their actual remaining stock; arbitrary surplus purchases
 * are outside this finite quantity policy. Plans remain detached; callers
 * assess the complete universe before retaining, bounded by search.expiry.
 * EV offers keep their exact whole source sessions; the private kernel later
 * checks arrival SOC, without local interpolation or quantity requests.
 * Explicit overnight:null means no new or retained stays. The unchanged base
 * road remains one candidate; every optional station subset/order/gap still runs.
 * @param {any} current
 * @param {{overnight:any,existingPlans:any[],fuel?:any|null,charging?:any|null}} batch
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,planFuelPurchases?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:(()=>number)|number,wait?:(ms:number,signal?:AbortSignal)=>Promise<any>,isCurrent?:()=>boolean,onProgress?:(progress:{completed:number,total:number})=>void}} dependencies
 */
export async function prepareAutomaticTripJourneys(current,batch,{route,planFuelPurchases,signal,now=()=>Date.now(),wait=sleep,isCurrent=()=>true,onProgress=()=>{}}={}){
 const clock=typeof now==='function'?now:()=>now,initial=clock(),ev=current?.journey?.energy?.vehicle?.kind==='ev';
 if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');
 if(typeof route!=='function'||!ev&&!(batch?.overnight===null&&batch?.fuel===null)&&typeof planFuelPurchases!=='function'||typeof onProgress!=='function'||!Number.isFinite(initial)||current?.mode!==undefined||current?.energyDraft?.joint!==true)fail('need');
 if(!exact(batch,['overnight',ev?'charging':'fuel','existingPlans'])||!dense(batch.existingPlans,0,3))fail('invalid');
 const overnight=batch.overnight,fuel=ev?null:batch.fuel,charging=ev?batch.charging:null;
 if(overnight!==null){
  if(!exact(overnight,['areas','hotelRecords','proposals','existingPlans','nightAssumptions'])||!exact(overnight.areas,['roadIdentity','expiry','anchors'])||!dense(overnight.areas.anchors,1,2)||!dense(overnight.proposals,1,3)||!dense(overnight.hotelRecords,0,24)||!dense(overnight.existingPlans,0,3)||!dense(overnight.nightAssumptions,0,2))fail('invalid');
  if(key(overnight.existingPlans)!==key(batch.existingPlans))fail('changed');
 }
 if((ev?!['equal-inventory','explicit-inventory-value'].includes(current.energyDraft.mode):current.energyDraft.mode!=='equal-inventory')||!Array.isArray(current.energyDraft.stops)||current.energyDraft.stops.some(row=>!Array.isArray(row.offers)||(ev?row.offers.some(offer=>offer.sourceMode!=='ev-session'):row.offers.length)))fail('invalid');
 if(charging!==null&&(!exact(charging,['selections'])||!dense(charging.selections,1,2)||charging.selections.some(row=>!exact(row,['source','compatible','eligible','breakMinutes','extraCostCents'])||row.compatible!==true||row.eligible!==true||!integer(row.breakMinutes,0,1440)||row.extraCostCents!==null&&!integer(row.extraCostCents,0,1000000000))))fail('invalid');
 if(fuel!==null){
  if(!exact(fuel,['fuelRecord','stationIds','insertionAfterStop','serviceMinutes','breakMinutes','compatible','extraCostCents','purchaseMode','purchaseMilliUnits','hotelOptions','existingPlans'])||!dense(fuel.stationIds,1,2)||!dense(fuel.hotelOptions,0,864)||!dense(fuel.existingPlans,0,3)||!exact(fuel.fuelRecord,['fuelToken','expiry','sources'])||!dense(fuel.fuelRecord.sources,1,20))fail('invalid');
  if(key(fuel.existingPlans)!==key(batch.existingPlans))fail('changed');
  if(new Set(fuel.stationIds).size!==fuel.stationIds.length)fail('duplicate');
  if(!integer(fuel.serviceMinutes,0,60)||!integer(fuel.breakMinutes,0,1440)||fuel.compatible!==true||fuel.purchaseMilliUnits!==null||fuel.extraCostCents!==null&&!integer(fuel.extraCostCents,0,1000000000)||!['single-stop-source','two-stop-split','multi-stop-split'].includes(fuel.purchaseMode))fail('invalid');
 }
 const captured=clone(current),input=clone(batch),identity=key(current),inputIdentity=key(batch),road=liveHotelRoadContext(captured.snapshot,{now:initial});
 if(!road||input.overnight!==null&&input.overnight.areas.roadIdentity!==road.identity)fail('changed');
 const sourceExpiry=input.overnight===null?road.expiry:input.overnight.areas.expiry;
 if(!Number.isFinite(sourceExpiry)||sourceExpiry<=initial||sourceExpiry>road.expiry)fail('expired');
 if(input.overnight===null){
  if(captured.snapshot.stops.some(stop=>stop.kind==='stay')||(captured.stays??[]).length||Object.keys(captured.staySelections??{}).length)fail('invalid');
  captured.sourceExpiry=captured.sourceExpiry===undefined?road.expiry:Math.min(instant(captured.sourceExpiry),road.expiry);
 }
 const records=input.overnight?.hotelRecords??[],options=itineraryCollectedHotelOptions(records,captured.snapshot.stops,{now:initial}),selectors={...(captured.staySelections??{})};
 for(const stay of captured.stays??[]){if(!stay.quote||selectors[stay.stopId])continue;const matches=options.filter(option=>option.stopId===stay.stopId&&key(option.quote)===key(stay.quote));if(matches.length!==1)fail('expired');selectors[stay.stopId]=matches[0].key;}
 const base=captureItineraryPlan(captured,selectors,options,{id:'automatic-base',now:initial}),kind=base.journey.energy.vehicle.kind;
 if(!['petrol','diesel','ev'].includes(kind)||base.settings.vehicle?.kind!==kind||!sameParty(base.settings.party,base.journey.context.party)||base.settings.departureDate!==base.journey.context.departureDate)fail('invalid');
 const projected=journeyRequestFromDraft(base.snapshot,kind,base.snapshot.stops,base.energyDraft,{...base.settings,schedule:base.schedule,stops:base.snapshot.stops});projected.energy.routeIds=[base.snapshot.selectedRouteId];if(key(projectItineraryJourney(projected))!==key(base.journey))fail('changed');
 if(!dense(base.energyDraft.stops,base.snapshot.stops.length,base.snapshot.stops.length)||base.energyDraft.stops.some((row,i)=>row.id!==base.snapshot.stops[i].id||row.pointIdentity!==key(base.snapshot.stops[i].point)||row.stopKind!==base.snapshot.stops[i].kind||!integer(row.pointVersion,0,Number.MAX_SAFE_INTEGER-3)))fail('invalid');
 if(input.existingPlans.some(plan=>!Number.isFinite(plan?.expiry)||plan.expiry<=initial))fail('expired');
 if(input.existingPlans.some(plan=>itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)))fail('invalid');
 const nights=(input.overnight?.areas.anchors??[]).map((anchor,i)=>{
  if(anchor?.kind!=='overnight-anchor'||anchor.day!==i+1||!/^[A-Za-z0-9_-]{32}$/.test(anchor.anchorToken??'')||!dense(anchor.coordinates,2,2)||!anchor.coordinates.every(Number.isFinite)||Math.abs(anchor.coordinates[0])>180||Math.abs(anchor.coordinates[1])>90||anchor.checkin!==nextDate(base.settings.departureDate,i)||anchor.checkout!==nextDate(anchor.checkin))fail('invalid');
  const expiry=instant(anchor.anchorExpiresAt);if(!Number.isFinite(expiry)||expiry<=initial||expiry>input.overnight.areas.expiry)fail('expired');
  const matching=base.snapshot.stops.filter(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout);if(matching.length>1||matching.some(stop=>!sameParty(stop.party,base.settings.party)))fail('invalid');
  return {anchor,existing:matching[0]??null,expiry,keys:[],beforeStopId:undefined};
 });
 if(new Set(nights.map(row=>row.anchor.anchorToken)).size!==nights.length)fail('duplicate');
 if(base.snapshot.stops.some(stop=>stop.kind==='stay'&&!nights.some(night=>night.existing?.id===stop.id)))fail('invalid');
 for(const proposal of input.overnight?.proposals??[]){
  if(!exact(proposal,['nights'])||!dense(proposal.nights,nights.length,nights.length))fail('invalid');
  for(const [i,row] of proposal.nights.entries()){
   const night=nights[i];if(!exact(row,['anchorToken','choiceKey','beforeStopId'])||row.anchorToken!==night.anchor.anchorToken)fail('invalid');
   if(night.existing){if(row.choiceKey!==null||row.beforeStopId!==null)fail('invalid');}
   else if(typeof row.choiceKey!=='string'||!row.choiceKey||row.choiceKey.length>1000||row.beforeStopId!==null&&!base.snapshot.stops.some(stop=>stop.id===row.beforeStopId))fail('invalid');
   if(night.beforeStopId!==undefined&&night.beforeStopId!==row.beforeStopId)fail('invalid');night.beforeStopId=row.beforeStopId;
   if(!night.keys.includes(row.choiceKey))night.keys.push(row.choiceKey);
  }
 }
 const newCount=nights.filter(night=>!night.existing).length,mandatoryCount=base.snapshot.stops.length+newCount,pool=ev?(input.charging?.selections??[]).map(row=>evEnergySourceKey(row.source)):input.fuel?.stationIds??[],gaps=mandatoryCount+1;
 if(new Set(pool).size!==pool.length)fail('duplicate');
 if(ev&&(base.journey.energy.evSessions?.length??0)+pool.length>32)fail('limit');
 if(mandatoryCount+pool.length>8)fail('limit');
 if(!newCount&&input.overnight?.nightAssumptions.length)fail('invalid');
 if(!ev&&input.fuel?.insertionAfterStop!==null&&input.fuel!==null&&!base.snapshot.stops.some(stop=>stop.id===input.fuel.insertionAfterStop))fail('invalid');
 const hotelCombinationCount=nights.reduce((count,night)=>count*night.keys.length,1),perHotel=1+pool.length*gaps+(pool.length===2?gaps*(gaps+1):0),candidateCount=hotelCombinationCount*perHotel;
 if(candidateCount>24)fail('searchLimit');
 const combinations=[];function combine(index,rows){if(index===nights.length){combinations.push({nights:rows});return;}const night=nights[index];for(const choiceKey of night.keys)combine(index+1,[...rows,{anchorToken:night.anchor.anchorToken,choiceKey,beforeStopId:night.beforeStopId}]);}combine(0,[]);
 const coordinates=new Set([base.snapshot.origin,...base.snapshot.stops.map(stop=>stop.point),base.snapshot.destination].map(point=>key(point.coordinates))),deadlines=[base.expiry,sourceExpiry,...nights.map(night=>night.expiry),...input.existingPlans.map(plan=>plan.expiry)];
 const pumpPoints=new Set(),evVehicles=new Set((base.energyDraft.stops??[]).flatMap(row=>row.offers??[]).map(offer=>offer.evSource?.vehicleId));
 if(ev)for(const source of base.energyDraft.stops.flatMap(row=>row.offers).map(offer=>offer.evSource))deadlines.push(evEnergySourceExpiry(source,{now:initial}));
 for(const stationId of pool){
  if(ev){
   const source=input.charging.selections.find(row=>evEnergySourceKey(row.source)===stationId).source;
   const fields=['sessionToken','stationId','tariffId','plug','powerKw','vehicleId','vehicleLabel','point','socStart','socEnd','startTimeMinutes','purchaseMilliUnits','durationSeconds','sessionCents','observedAt','expiresAt','sourceUrl',...(Object.hasOwn(source,'tariffLabel')?['tariffLabel']:[]),...(Object.hasOwn(source,'stopKind')?['stopKind']:[])];
   if(!exact(source,fields)||typeof source.stationId!=='string'||!source.stationId||!exact(source.point,['label','coordinates'])||!dense(source.point.coordinates,2,2)||!evEnergySessionInventory(source,base.journey.energy.vehicle.capacityMilliUnits))fail('ev-source');
   deadlines.push(evEnergySourceExpiry(source,{now:initial}));evVehicles.add(source.vehicleId);const coordinate=key(source.point.coordinates);if(coordinates.has(coordinate)||pumpPoints.has(coordinate))fail('duplicate');pumpPoints.add(coordinate);continue;
  }
  const matches=input.fuel.fuelRecord.sources.filter(source=>source.stationId===stationId);if(matches.length!==1)fail('invalid');const source=matches[0];
  if(!exact(source,['fuelToken','stationId','fuel','point','priceMilliEurosPerLitre','observedAt','fetchedAt','expiresAt','sourceUrl'])||source.fuelToken!==input.fuel.fuelRecord.fuelToken||!exact(source.point,['label','coordinates'])||!dense(source.point.coordinates,2,2)||kind==='diesel'&&source.fuel!=='Gazole'||kind==='petrol'&&source.fuel==='Gazole')fail('invalid');
  deadlines.push(fuelEnergySourceExpiry(source,{now:initial}));const coordinate=key(source.point.coordinates);if(coordinates.has(coordinate)||pumpPoints.has(coordinate))fail('duplicate');pumpPoints.add(coordinate);
 }
 if(evVehicles.size>1)fail('ev-source');
 if(!ev&&input.fuel!==null)deadlines.push(input.fuel.fuelRecord.expiry);
 let guestContext=null;
 for(const night of nights)for(const choiceKey of night.keys){
  if(choiceKey===null)continue;const matches=[];
  for(const record of records.filter(row=>row.query?.anchorToken===night.anchor.anchorToken))for(const choice of overnightHotelChoices(record.result,record.query,{now:initial}).filter(row=>row.key===choiceKey))matches.push({record,choice});
  if(matches.length!==1)fail(matches.length?'invalid':'expired');const {record,choice}=matches[0],guests=key({childAges:choice.quote.childAges,guestNationality:choice.quote.guestNationality});if(guestContext!==null&&guestContext!==guests)fail('invalid');guestContext=guests;if(pumpPoints.has(key(choice.point.coordinates)))fail('duplicate');deadlines.push(record.expiry,choice.expiry);
 }
 if(guestContext!==null&&base.stays.some(stay=>stay.quote&&key({childAges:stay.quote.childAges,guestNationality:stay.quote.guestNationality})!==guestContext))fail('invalid');
 for(const stay of base.stays.filter(row=>row.quote)){
  const matches=records.filter(record=>record.result?.quoteToken===stay.quote.quoteToken);if(matches.length!==1)fail('expired');const record=matches[0];deadlines.push(record.expiry,instant(record.result.quoteExpiresAt),instant(record.result.fetchedAt)+600000,...['roadExpiresAt','detailExpiresAt'].filter(field=>record.result[field]!==undefined).map(field=>instant(record.result[field])));
 }
 let earliest=Math.min(...deadlines),lastStart=-Infinity,routedCount=0,feasibleQuantityCount=0,infeasibleQuantityCount=0;
 function guard(){if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity||key(batch)!==inputIdentity)fail('changed');if(!Number.isFinite(earliest)||!Number.isFinite(clock())||clock()>=earliest)fail('expired');}
 const progress=()=>{onProgress({completed:routedCount,total:candidateCount});guard();};
 const pacedRoad=async(request,options)=>{
  guard();if(lastStart!==-Infinity){await wait(Math.max(0,1000-(clock()-lastStart)),signal);guard();}lastStart=clock();
  let result;try{result=await route(clone(request),options);}catch(error){guard();throw error;}guard();routedCount++;earliest=Math.min(earliest,instant(result?.quoteExpiresAt));guard();progress();return result;
 };
 guard();
 // Exercise the existing validator for every Cartesian hotel variant before
 // any external request. The unique sentinel supplies no road authority.
 if(newCount){const sentinel=new Error('automatic-preflight');for(const proposal of combinations){
  try{await prepareOvernightJourneys(captured,{...input.overnight,proposals:[proposal],existingPlans:[]},{route:async()=>{throw sentinel;},signal,now:clock,wait,isCurrent:()=>{guard();return true;}});fail('unavailable');}catch(error){guard();if(error!==sentinel)throw error;}
 }}
 const finals=[];
 for(const proposal of combinations){
  guard();let plan;
  if(newCount){const prepared=await prepareOvernightJourneys(captured,{...input.overnight,proposals:[proposal],existingPlans:[]},{route:pacedRoad,signal,now:clock,wait,isCurrent:()=>{guard();return true;}});if(prepared.length!==1)fail('unavailable');plan=prepared[0];}
  else plan=freeze({...clone(base),id:'automatic-'+globalThis.crypto.randomUUID(),expiry:Math.min(base.expiry,earliest)});
  earliest=Math.min(earliest,plan.expiry);guard();finals.push(plan);
  const staySelections=itineraryPlanSelections(plan,records,{now:clock()}),hotelOptions=itineraryCollectedHotelOptions(records,plan.snapshot.stops,{now:clock()}),hydrated={...plan,sourceExpiry:plan.expiry,fuelExpiry:plan.expiry,evExpiry:plan.expiry,staySelections};
  const stationCandidates=[];
  for(const stationId of pool)for(let gap=0;gap<gaps;gap++)stationCandidates.push({stationIds:[stationId],indices:[gap]});
  if(pool.length===2)for(const order of [pool,[...pool].reverse()])for(let first=0;first<gaps;first++)for(let second=first;second<gaps;second++)stationCandidates.push({stationIds:[...order],indices:[first,second]});
  for(const candidate of stationCandidates){
   if(ev){
    const selections=candidate.stationIds.map(id=>input.charging.selections.find(row=>evEnergySourceKey(row.source)===id)),stationInsertions=candidate.stationIds.map((sourceKey,i)=>({key:sourceKey,beforeStopId:plan.snapshot.stops[candidate.indices[i]]?.id??null}));
    const prepared=await prepareChargingJourneys(hydrated,{selections,stationInsertions,hotelOptions,existingPlans:[]},{route:pacedRoad,signal,now:clock,isCurrent:()=>{guard();return true;}});
    guard();if(prepared.length!==1)fail('unavailable');finals.push(prepared[0]);earliest=Math.min(earliest,prepared[0].expiry);guard();continue;
   }
   guard();let trustedInfeasible=false;
   const assess=async(request,options)=>{guard();let response;try{response=await planFuelPurchases(clone(request),options);}catch(error){guard();throw error;}guard();trustedInfeasible=exact(response,['status','reason','payableQuote','fullProductReady'])&&response.status==='unavailable'&&response.reason==='no-feasible-split'&&response.payableQuote===false&&response.fullProductReady===false;return response;};
   try{
    const prepared=await prepareFuelJourneys(hydrated,{...input.fuel,stationIds:candidate.stationIds,stationInsertions:candidate.stationIds.map((stationId,i)=>({stationId,beforeStopId:plan.snapshot.stops[candidate.indices[i]]?.id??null})),insertionAfterStop:null,purchaseMode:candidate.stationIds.length===1?'single-stop-source':'two-stop-split',hotelOptions,existingPlans:[]},{route:pacedRoad,planFuelPurchases:assess,signal,now:clock,wait,isCurrent:()=>{guard();return true;}});
    if(prepared.length!==1)fail('unavailable');finals.push(prepared[0]);feasibleQuantityCount++;earliest=Math.min(earliest,prepared[0].expiry);guard();
   }catch(error){guard();if(!(error instanceof TypeError)||error.message!=='noFeasible'||!trustedInfeasible)throw error;infeasibleQuantityCount++;progress();}
  }
 }
 guard();if(finals.length+infeasibleQuantityCount!==candidateCount||new Set(finals.map(plan=>plan.id)).size!==finals.length||finals.some(plan=>plan.expiry<=clock()||itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)))fail('unavailable');
 return freeze({plans:finals,search:{complete:true,candidateCount,routedCount,feasibleQuantityCount,infeasibleQuantityCount,hotelCombinationCount,stationPoolCount:pool.length,scope:'retained-offer-station-order-gap-universe',expiry:earliest}});
}
