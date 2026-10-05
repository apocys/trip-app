import {retainedEnergySourceGuard,assertEnergyPublishedBaseline,retainedEnergyHotelChoices,assertEnergyHotelChange,energyReviewActionGuard} from './easy-energy-review.mjs';
import {prepareEnergySources} from './energy-source-preparation.mjs';
import {chargingPointsMatching,chargingStationPoint,chargingStationSource} from './charging-search.mjs';
import {retainEvEnergyResults,evEnergySourceExpiry,evEnergySessionInventory,selectEvEnergySource} from './ev-energy.mjs';
import {captureEvArrival,validateEvArrival} from './ev-arrival-preview.mjs';
import {journeyRequestFromDraft,declaredJourneyActivity,parseEnergyDecimal} from './energy-plan-ui.mjs';
import {captureItineraryPlan,projectItineraryJourney} from './itinerary-comparison-ui.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {validateOvernightRoad} from './overnight-alternatives.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {scheduleForStops} from './trip-schedule.mjs';
import {roadPositionAtLegTime} from '../shared/road-stops.mjs';
import {geometry,nearest,angle,vector,R} from '../shared/road-sphere.mjs';
import {normalizeTripMeals,emptyTripMeals} from './trip-meals.mjs';

const clone=structuredClone,key=value=>JSON.stringify(value),fail=code=>{throw new TypeError(code);};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(name=>[name,canonical(value[name])])):value;
const same=(a,b)=>key(canonical(a))===key(canonical(b));
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(field=>typeof field==='string'&&fields.includes(field));
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const pools=new WeakMap(),branches=new WeakMap(),guardOrigins=new WeakMap(),finalizedResults=new WeakMap(),reviews=new WeakMap(),qualifiedReviews=new WeakMap();
const decimal=value=>{const whole=Math.floor(value/1000),fraction=String(value%1000).padStart(3,'0').replace(/0+$/,'');return String(whole)+(fraction?'.'+fraction:'');};
function meals(current){
 const fromSnapshot=Object.hasOwn(current.snapshot,'meals')?normalizeTripMeals(current.snapshot.meals,current.snapshot.stops):null,fromContext=Object.hasOwn(current.journey.context,'meals')?normalizeTripMeals(current.journey.context.meals,current.snapshot.stops):null;
 if(fromSnapshot&&fromContext&&key(fromSnapshot)!==key(fromContext))fail('changed');return fromSnapshot??fromContext??emptyTripMeals();
}
function project(current,now){
 const journey=journeyRequestFromDraft(current.snapshot,current.settings.vehicle.kind,current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now});journey.energy.routeIds=[current.snapshot.selectedRouteId];
 const notes=meals(current);if(Object.hasOwn(current.journey.context,'meals')||notes.meals.length)journey.context.meals=clone(notes);return journey;
}
function joint(current,now){
 if(current?.mode!==undefined||current?.energyDraft?.joint!==true||current.settings?.vehicle?.kind!=='ev'||current.energyDraft.mode!=='equal-inventory'||!Array.isArray(current.energyDraft.stops)||current.energyDraft.stops.some(row=>row.required!==false||!Array.isArray(row.offers)||row.offers.length))fail('ev-unsupported');
 const stops=current.snapshot?.stops;if(!Array.isArray(stops)||stops.length>7)fail('ev-limit');
 const activities=declaredJourneyActivity(current.energyDraft,stops);if(activities.length!==stops.length||activities.some(row=>row.seconds===null||current.schedule?.stops?.find(stop=>stop.stopId===row.stopId)?.activitySeconds!==row.seconds))fail('timing-needed');
 const projected=project(current,now);
 if(key(projectItineraryJourney(projected))!==key(projectItineraryJourney(current.journey)))fail('changed');return projected;
}
function poolProof(pool,time){const proof=pools.get(pool);if(!proof)fail('ev-source');proof.guard(time);return proof;}
function globals(current){const draft=clone(current.energyDraft);delete draft.stops;const point=value=>({label:value.label,coordinates:value.coordinates});return {draft,settings:current.settings,origin:point(current.snapshot.origin),destination:point(current.snapshot.destination),timeZone:current.schedule.timeZone,departureTime:current.schedule.departureTime};}
function retainedStops(current,original){
 for(const stop of original.snapshot.stops)if(!same(current.snapshot.stops.find(row=>row.id===stop.id),stop)||!same(current.energyDraft.stops.find(row=>row.id===stop.id),original.energyDraft.stops.find(row=>row.id===stop.id))||!same(current.schedule.stops.find(row=>row.stopId===stop.id),original.schedule.stops.find(row=>row.stopId===stop.id)))fail('changed');
 const retained=meals(current);if(meals(original).meals.some(row=>key(retained.meals.find(note=>note.stopId===row.stopId))!==key(row)))fail('changed');
}
function createGuard(input,prepared,deadlines,start,now,signal,isCurrent){
 const identity=key(input),preparedIdentity=key(prepared);
 const guard=(time=now())=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(input)!==identity||key(prepared)!==preparedIdentity)fail('changed');if(!Number.isSafeInteger(time)||time<start||deadlines.some(value=>!Number.isSafeInteger(value)||value<=time))fail('expired');return time;};
 guardOrigins.set(guard,{input,prepared,identity,preparedIdentity,deadlines,start,now});return guard;
}

const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const dense=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1;
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const filterConnector=value=>value==='schuko'?'domestic':value;
function declarationFor(value){
 if(!exact(value,[...(Object.hasOwn(value??{},'maxSessions')?['maxSessions']:[]),'vehicleId','vehicleLabel','targetSoc','connector','minPowerKw','serviceMinutes','breakMinutes','compatible','eligible','extraCost','tariffIds','maxMonthlyFees','language'])||Object.hasOwn(value,'maxSessions')&&value.maxSessions!==2||!uuid(value.vehicleId)||typeof value.vehicleLabel!=='string'||!value.vehicleLabel.trim()||value.vehicleLabel.length>240||/[\u0000-\u001f\u007f]/.test(value.vehicleLabel)||!integer(value.targetSoc,1,100)||!['ccs','type2','chademo','schuko'].includes(value.connector)||![0,22,50,150,350].includes(value.minPowerKw)||!integer(value.serviceMinutes,0,60)||!integer(value.breakMinutes,0,1440)||value.compatible!==true||value.eligible!==true||typeof value.extraCost!=='string'||value.extraCost.trim()!==''&&parseEnergyDecimal(value.extraCost,2,1000000000)===null||!dense(value.tariffIds)||value.tariffIds.length!==0||value.maxMonthlyFees!==0||!['en','fr'].includes(value.language))fail('ev-declaration');
 return clone(value);
}
/** Revalidate original reported corridor stations. No tariff lookup or inferred membership.
 * @param {any} input @param {any} prepared @param {any} dependencies
 */
export async function prepareEasyEvSources(input,prepared,{now=Date.now,signal,isCurrent=()=>true}={}){
 if(typeof now!=='function'||typeof isCurrent!=='function')fail('invalid');
 const captured=clone(input),batch=clone(prepared),start=now(),current=captured?.current,declaration=declarationFor(batch?.evDeclaration);joint(current,start);
 const road=liveHotelRoadContext(current.snapshot,{now:start});if(!road||batch.energy?.status!=='ready'||!batch.energy.results)fail('ev-source');
 const deadlines=[road.expiry,instant(current.sourceExpiry??current.expiry),instant(batch.expiry),instant(batch.energy.expiry)];
 for(const component of [batch.stays,batch.meals])if(component?.expiry!==undefined&&component.expiry!==null)deadlines.push(instant(component.expiry));
 const guard=createGuard(input,prepared,deadlines,start,now,signal,isCurrent);guard();
 const chargingFilters={connector:filterConnector(declaration.connector),minPowerKw:declaration.minPowerKw},sourceInput=captured.sourceInput??{snapshot:current.snapshot,kind:'ev',chargingFilters};
 if(key(sourceInput.snapshot)!==key(current.snapshot)||sourceInput.kind!=='ev'||!same(sourceInput.chargingFilters,chargingFilters))fail('changed');
 const checked=await prepareEnergySources(sourceInput,{request:async()=>clone(batch.energy.results),signal,now,isCurrent:()=>{guard();return true;}});guard();
 if(checked.status!=='ready'||checked.candidateCount<1)fail('ev-source');deadlines.push(checked.expiry);guard();
 const fixed=new Set([current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination].map(point=>key(point.coordinates))),sources=[];
 for(const station of [...checked.results.stations].sort((a,b)=>a.id.localeCompare(b.id))){const point=chargingStationPoint(station);if(!point||!chargingPointsMatching(station,chargingFilters).length||fixed.has(key(point.coordinates))||sources.some(row=>same(row.point.coordinates,point.coordinates)))continue;sources.push({stationId:station.id,point,station:clone(station)});}
 if(!sources.length)fail('ev-source');
 const pool=freeze({sources:sources.slice(0,2),expiry:Math.min(...deadlines),declaration,sourceCount:sources.length,scope:'reported-source-shortlist',coverage:'limited'});pools.set(pool,{guard,current:clone(current),stationToken:checked.results.stationToken});guard();return pool;
}
function insertionLeg(current,source,{details=false}={}){
 const route=current.snapshot.result.routes.find(row=>row.id===current.snapshot.selectedRouteId),points=[current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination];
 if(!route||!Array.isArray(route.legs)||route.legs.length!==points.length-1)fail('ev-guidance');let chosen=null;
 for(const [index,leg]of route.legs.entries()){
  const start=roadPositionAtLegTime(route,{legIndex:index,elapsedSeconds:0}),end=roadPositionAtLegTime(route,{legIndex:index,elapsedSeconds:leg.durationSeconds});
  if(!start||!end||angle(vector(start.coordinates),vector(points[index].coordinates))*R>5||angle(vector(end.coordinates),vector(points[index+1].coordinates))*R>5)fail('ev-guidance');
  const values=route.guidance.steps.filter(step=>step.legIndex===index).flatMap(step=>step.geometry.coordinates);let road;try{road=geometry(values);}catch{if(leg.distanceMeters===0&&leg.durationSeconds===0)continue;fail('ev-guidance');}
  const position=nearest(source.point.coordinates,road);if(!chosen||position.distanceFromRouteMeters<chosen.distance-1e-6)chosen={index,distance:position.distanceFromRouteMeters,along:position.distanceAlongRouteMeters};
 }
 if(!chosen)fail('ev-guidance');return details?chosen:chosen.index;
}

function selectedHotels(current,hotelOptions,time){
 if(!dense(hotelOptions)||hotelOptions.length>864)fail('invalid');const options=hotelOptions.filter((option,index)=>hotelOptions.findIndex(other=>same(other,option))===index),selections={...(current.staySelections??{})};
 for(const stay of current.stays??[]){if(!stay.quote)continue;const matches=options.filter(option=>option.stopId===stay.stopId&&same(option.quote,stay.quote)&&(!selections[stay.stopId]||option.key===selections[stay.stopId]));if(matches.length!==1)fail('expired');selections[stay.stopId]=matches[0].key;}
 for(const [stopId,selection]of Object.entries(selections)){const matches=options.filter(option=>option.stopId===stopId&&option.key===selection);if(matches.length!==1||!Number.isSafeInteger(matches[0].expiry)||matches[0].expiry<=time)fail('expired');}return {options,selections};
}
/** Insert one exact discovered station as a purchase-free geometry seed.
 * @param {any} current @param {any} pool @param {any} dependencies
 */
export async function prepareEasyEvBranch(current,pool,{sourceIndex=0,sourceIndices,hotelOptions=[],route,signal,now=Date.now,isCurrent=()=>true}={}){
 if(typeof now!=='function'||typeof isCurrent!=='function'||typeof route!=='function'||!integer(sourceIndex,0,(pool?.sources?.length??0)-1))fail('invalid');
 const indices=sourceIndices===undefined?[sourceIndex]:sourceIndices;
 if(!dense(indices)||indices.length!==(sourceIndices===undefined?1:2)||new Set(indices).size!==indices.length||indices.some(index=>!integer(index,0,(pool?.sources?.length??0)-1))||indices.length>1&&pool.declaration.maxSessions!==2)fail('invalid');
 const captured=clone(current),identity=key(current),start=now(),proof=poolProof(pool,start);joint(captured,start);
 if(!same(globals(captured),globals(proof.current)))fail('changed');retainedStops(captured,proof.current);
 const {options,selections}=selectedHotels(captured,hotelOptions,start),base=captureItineraryPlan(captured,selections,options,{id:'easy-ev-base',now:start}),declaration=pool.declaration;
 if(base.snapshot.stops.length+indices.length>8)fail('ev-limit');
 const selected=indices.map(index=>({source:pool.sources[index],position:insertionLeg(captured,pool.sources[index],{details:true})})).sort((a,b)=>a.position.index-b.position.index||a.position.along-b.position.along||a.source.stationId.localeCompare(b.source.stationId));
 const guard=()=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity)fail('changed');const time=now();poolProof(pool,time);if(!Number.isSafeInteger(time)||time<start)fail('expired');return time;};guard();
 const items=selected.map(({source,position})=>({source,position,stop:{id:`easy-ev-${globalThis.crypto.randomUUID()}`,point:clone(source.point),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:chargingStationSource(source.station)}})),ordered=[];
 for(let index=0;index<=base.snapshot.stops.length;index++){for(const item of items)if(item.position.index===index)ordered.push(item.stop);if(index<base.snapshot.stops.length)ordered.push(clone(base.snapshot.stops[index]));}
 const stops=normalizeTripStops(ordered),schedule=scheduleForStops(base.schedule,stops),energyDraft=clone(base.energyDraft),version=Math.max(0,...energyDraft.stops.map(row=>row.pointVersion))+1;if(!integer(version,1,Number.MAX_SAFE_INTEGER-1))fail('invalid');
 for(const item of items){const stop=item.stop,row={id:stop.id,pause:'0',service:String(declaration.serviceMinutes),rest:'',cost:'0',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:key(stop.point),pointVersion:version,stopKind:'break'},timing=schedule.stops.find(row=>row.stopId===stop.id);timing.breakMinutes=declaration.breakMinutes;timing.activitySeconds=declaration.serviceMinutes*60;Object.assign(item,{seed:clone(row),timing:clone(timing),owned:[{row:clone(row),activitySeconds:timing.activitySeconds}]});energyDraft.stops.push(row);}
 const rows=new Map(energyDraft.stops.map(row=>[row.id,row]));energyDraft.stops=stops.map(stop=>rows.get(stop.id));
 const request={origin:{label:base.snapshot.origin.label,coordinates:clone(base.snapshot.origin.coordinates)},destination:{label:base.snapshot.destination.label,coordinates:clone(base.snapshot.destination.coordinates)},waypoints:tripWaypointPoints(stops)};
 let result;try{result=await route(clone(request),{signal});}catch(error){guard();throw error;}guard();const fresh=validateOvernightRoad(result,request,base.snapshot.result,stops,guard());if(!fresh)fail('unavailable');
 const snapshot={...clone(base.snapshot),...fresh,origin:clone(base.snapshot.origin),destination:clone(base.snapshot.destination)},next={...captured,snapshot,schedule,energyDraft,sourceExpiry:Math.min(base.expiry,pool.expiry,instant(snapshot.result.quoteExpiresAt))};next.journey=project(next,guard());
 const plan=clone(captureItineraryPlan(next,selections,options,{id:`easy-ev-plan-${globalThis.crypto.randomUUID()}`,now:guard()}));plan.sourceExpiry=plan.expiry;
 const descriptor=freeze({plan,stopId:items[0].stop.id,stationId:items[0].source.stationId,...(items.length>1?{stopIds:items.map(item=>item.stop.id)}:{})});branches.set(descriptor,{pool,items:clone(items),base:captured,expiry:plan.expiry,guard});return descriptor;
}
/** Original cumulative private branch deadline, including discarded forecast responses. */
export function easyEvBranchExpiry(descriptor,{now=Date.now()}={}){const proof=branches.get(descriptor);if(!proof)fail('ev-source');poolProof(proof.pool,now);proof.guard();if(proof.expiry<=now)fail('expired');return proof.expiry;}
function arrivalMetadata(data,capture,current,time){
 const expires=instant(data?.quoteExpiresAt),assessed=instant(data?.assessedAt);
 return data?.stopId===capture.request.stopId&&data.stopLabel===capture.stopLabel&&data.payableQuote===false&&data.fullProductReady===false&&data.arrivalTariffVerified===false&&data.roadDataMode==='provider-reference'&&data.energyDataMode===(capture.priorSessionCount===undefined?'user-assumptions':'provider-ev-sessions-and-user-assumptions')&&data.forecastScope===(capture.priorSessionCount===undefined?'selected-private-road-prefix':'selected-private-road-prefix-with-selected-sessions')&&(capture.priorSessionCount===undefined||data.priorSessionCount===capture.priorSessionCount)&&same(data.routeSource,current.snapshot.result.source)&&data.roadFetchedAt===current.snapshot.result.fetchedAt&&Number.isSafeInteger(assessed)&&assessed<=time&&assessed<=expires&&Number.isSafeInteger(expires)&&expires>time&&expires<=capture.roadExpiresAt;
}
/** Quote only the owned generated stop against its exact final private road prefix.
 * @param {any} current @param {any} pool @param {any} descriptor @param {any} dependencies
 */
export async function finalizeEasyEvBranch(current,pool,descriptor,{evArrival,sessionEstimates,now=Date.now,signal,isCurrent=()=>true,onSourceDeadline=()=>{}}={}){
 if(typeof evArrival!=='function'||typeof sessionEstimates!=='function'||typeof now!=='function'||typeof isCurrent!=='function'||typeof onSourceDeadline!=='function')fail('invalid');
 const proof=branches.get(descriptor);if(!proof||proof.pool!==pool)fail('ev-source');const captured=clone(current),identity=key(current),start=now();poolProof(pool,start);proof.guard();
 if(captured.mode!==undefined||captured.energyDraft?.joint!==true||!same(globals(captured),globals(proof.base)))fail('changed');retainedStops(captured,proof.base);
 if(!same(captured.stays,descriptor.plan.stays)||!same(captured.expenses,descriptor.plan.expenses))fail('changed');
 const stopIds=proof.items.map(item=>item.stop.id),actualIds=captured.snapshot.stops.filter(stop=>stopIds.includes(stop.id)).map(stop=>stop.id);
 if(!same(stopIds,actualIds)||captured.energyDraft.stops.some(row=>!stopIds.includes(row.id)&&(row.required!==false||row.offers.length)))fail('changed');
 for(const item of proof.items){const row=captured.energyDraft.stops.find(row=>row.id===item.stop.id),timing=captured.schedule.stops.find(row=>row.stopId===item.stop.id),owned=item.owned.find(value=>same(value.row,row)&&value.activitySeconds===timing?.activitySeconds);if(!owned||!same(captured.snapshot.stops.find(row=>row.id===item.stop.id),item.stop)||!same({...timing,activitySeconds:item.timing.activitySeconds},item.timing))fail('changed');}
 const deadlines=[pool.expiry,proof.expiry,instant(captured.expiry??captured.sourceExpiry),instant(captured.snapshot.result.quoteExpiresAt),instant(captured.snapshot.result.fetchedAt)+900000];if(Object.hasOwn(captured,'sourceExpiry'))deadlines.push(instant(captured.sourceExpiry));
 const guard=()=>{if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity)fail('changed');const time=now();poolProof(pool,time);proof.guard();if(!Number.isSafeInteger(time)||time<start||deadlines.some(value=>!Number.isSafeInteger(value)||value<=time))fail('expired');return time;};guard();
 const narrow=value=>{deadlines.push(value);proof.expiry=Math.min(...deadlines);guard();onSourceDeadline(proof.expiry);guard();};narrow(proof.expiry);
 const projected=project(captured,guard());if(!same(projectItineraryJourney(projected),projectItineraryJourney(captured.journey)))fail('changed');
 // Strip all owned generated transactions once; then rebuild the exact selected
 // prefix in road order. No earlier original transaction is ever erased.
 for(const item of proof.items){const row=captured.energyDraft.stops.find(row=>row.id===item.stop.id),timing=captured.schedule.stops.find(row=>row.stopId===item.stop.id);row.offers=[];row.required=false;timing.activitySeconds=pool.declaration.serviceMinutes*60;}
 captured.journey=project(captured,guard());captured.sourceExpiry=new Date(Math.min(instant(captured.snapshot.result.quoteExpiresAt),instant(captured.snapshot.result.fetchedAt)+900000)).toISOString();
 const completed=[];
 for(const item of proof.items){
 const row=captured.energyDraft.stops.find(row=>row.id===item.stop.id),timing=captured.schedule.stops.find(row=>row.stopId===item.stop.id),index=captured.snapshot.stops.findIndex(stop=>stop.id===item.stop.id);
 const priorPath=completed.length?captured.snapshot.stops.slice(0,index).map(stop=>{const prior=completed.find(value=>value.item.stop.id===stop.id);return {stopId:stop.id,offerId:prior?'easy-modeled-session':null,startInstant:prior?prior.generation.chargingStartInstant:null};}):undefined;
 const capture=captureEvArrival(captured,item.source.station,{now:guard(),...(priorPath?{priorPath}:{})});if(!capture||capture.request.stopId!==item.stop.id)fail('ev-arrival');capture.expiresAt=Math.min(capture.expiresAt,proof.expiry);
 let arrival;try{arrival=await evArrival(clone(capture.request),{signal});}catch(error){guard();throw error;}guard();if(!arrivalMetadata(arrival,capture,captured,guard()))fail('ev-arrival');narrow(Math.min(capture.expiresAt,instant(arrival.quoteExpiresAt)));
 if(arrival.status==='no-feasible'&&arrival.reason==='arrival-prefix-no-feasible'&&dense(arrival.constraintIssues)&&arrival.constraintIssues.every(value=>typeof value==='string')&&!['socStart','fromMilliUnits','chargingStartInstant'].some(field=>Object.hasOwn(arrival,field)))return null;
 const validated=validateEvArrival(arrival,capture,{now:guard()});if(!validated)fail('ev-arrival');narrow(validated.expiresAt);if(Number(validated.socStart)>=pool.declaration.targetSoc)return null;
 const declaration=pool.declaration,request={stationToken:pools.get(pool).stationToken,stationId:item.source.stationId,vehicleId:declaration.vehicleId,socStart:Number(validated.socStart),socEnd:declaration.targetSoc,startTimeMinutes:arrival.startTimeMinutes,tariffIds:[],maxMonthlyFees:0,language:declaration.language};
 let raw;try{raw=await sessionEstimates(clone(request),{signal});}catch(error){guard();throw error;}guard();
 if(raw?.status!=='ready'||raw.stationId!==request.stationId||raw.vehicleId!==request.vehicleId||raw.socStart!==request.socStart||raw.socEnd!==request.socEnd||raw.startTimeMinutes!==request.startTimeMinutes||raw.sessionVehicleLabel!==declaration.vehicleLabel||!same(raw.sessionPoint,item.source.point)||!dense(raw.offers)||raw.offers.length>40)fail('ev-session');
 const validOffers=raw.offers.filter(offer=>offer?.directPayment===true&&offer.providerCustomerOnly===false&&offer.eligibility==='reported-direct-payment'&&offer.monthlyFeeCents===0&&offer.monthlyMinSpendCents===0&&dense(offer.pointEstimates)&&offer.pointEstimates.length<=40&&raw.offers.filter(row=>row?.tariffId===offer.tariffId).length===1);
 const records=retainEvEnergyResults([],{...clone(raw),offers:clone(validOffers)},{now:guard()}),capacity=captured.journey.energy.vehicle.capacityMilliUnits;
 const sources=records.flatMap(record=>record.sources).filter(source=>source.stationId===request.stationId&&source.vehicleId===request.vehicleId&&source.vehicleLabel===declaration.vehicleLabel&&source.plug===declaration.connector&&source.powerKw>=declaration.minPowerKw&&item.source.station.points.some(point=>point.powerKw===source.powerKw&&point.connectors.includes(filterConnector(source.plug)))&&source.socStart===request.socStart&&source.socEnd===request.socEnd&&source.startTimeMinutes===request.startTimeMinutes&&same(source.point,item.source.point)&&evEnergySessionInventory(source,capacity)?.fromMilliUnits===arrival.fromMilliUnits).sort((a,b)=>a.sessionCents-b.sessionCents||a.tariffId.localeCompare(b.tariffId)||a.plug.localeCompare(b.plug)||a.powerKw-b.powerKw);
 const source=sources[0],inventory=source&&evEnergySessionInventory(source,capacity);if(!source||!inventory||inventory.fromMilliUnits!==arrival.fromMilliUnits)fail('ev-session');narrow(evEnergySourceExpiry(source,{now:guard()}));
 row.required=true;row.offers=[{id:'easy-modeled-session',quantity:decimal(inventory.purchaseMilliUnits),from:decimal(inventory.fromMilliUnits),duration:String(source.durationSeconds/60),price:'',sourceMode:'ev-session',evSource:selectEvEnergySource(source,item.stop,'ev',{now:guard()}),compatible:true,eligible:true,extraCost:declaration.extraCost}];timing.activitySeconds=declaration.serviceMinutes*60+source.durationSeconds;captured.journey=project(captured,guard());
 const generation={fromMilliUnits:inventory.fromMilliUnits,startTimeMinutes:arrival.startTimeMinutes,localDate:arrival.localDate,localTime:arrival.localTime,timeZone:arrival.timeZone,chargingStartInstant:arrival.chargingStartInstant,purchaseMilliUnits:inventory.purchaseMilliUnits,durationSeconds:source.durationSeconds,stationId:item.source.stationId};completed.push({item,generation,row:clone(row),activitySeconds:timing.activitySeconds});
 }
 captured.expiry=proof.expiry;captured.sourceExpiry=proof.expiry;captured.evExpiry=proof.expiry;
 captured.evGeneration={...completed[0].generation,...(completed.length>1?{sessions:completed.map(value=>value.generation)}:{})};
 guard();for(const value of completed)value.item.owned.push({row:value.row,activitySeconds:value.activitySeconds});const result=freeze(captured);finalizedResults.set(result,{pool,descriptor,guard});return result;
}

/** Retain actual original finalizer provenance before transport retirement.
 * @param {any} finalized @param {any} pool @param {any} descriptor @param {any} options
 */
export function retainEasyEvReview(finalized,pool,descriptor,{published=finalized,choices=[]}={}){
 const result=finalizedResults.get(finalized),proof=branches.get(descriptor),source=pools.get(pool);if(!result||result.pool!==pool||result.descriptor!==descriptor||!proof||proof.pool!==pool||!source)fail('ev-source');result.guard();proof.guard();poolProof(pool,result.guard());assertEnergyPublishedBaseline(finalized,published);
 const guard=retainedEnergySourceGuard(guardOrigins.get(source.guard),Math.min(finalized.expiry,published.expiry,proof.expiry,pool.expiry));guard();
 const handle=Object.freeze({});reviews.set(handle,{pool,items:clone(proof.items),stationToken:source.stationToken,baseline:clone(published),catalog:retainedEnergyHotelChoices(published,choices,source.current),guard,version:0,action:0});return handle;
}
/** Rebuild every owned charging session in the unchanged fixed stop sequence.
 * Old sessions are stripped before deriving arrival SOC/time; the original
 * station/declaration/source horizon remain authoritative. No meal discovery.
 * @param {any} handle @param {any} current @param {any} selection @param {any} dependencies
 */
export async function qualifyEasyEvReview(handle,current,{stopId,choice},{evArrival,sessionEstimates,now=Date.now,signal,isCurrent=()=>true,onSourceDeadline=()=>{}}={}){
 const review=reviews.get(handle);if(!review)fail('ev-source');const action=++review.action,guard=energyReviewActionGuard(current,{signal,isCurrent:()=>action===review.action&&isCurrent()},review.guard,now);guard();assertEnergyHotelChange(review.baseline,current,stopId,choice,review.catalog);if(choice.expiry<=guard())fail('expired');
 if(!same(projectItineraryJourney(project(current,guard())),projectItineraryJourney(current.journey)))fail('changed');
 const stopIds=review.items.map(item=>item.stop.id),base=clone(current);base.expiry=Math.min(base.expiry,review.baseline.expiry,choice.expiry);base.sourceExpiry=base.expiry;
 // Fixed originals are preserved by the validator above. The legacy finalizer
 // also checks every non-owned row; its separate owned-item proof validates the
 // evolving session/activity while iterations converge on the same fixed road.
 const retained=clone(base);retained.snapshot.stops=retained.snapshot.stops.filter(row=>!stopIds.includes(row.id));retained.energyDraft.stops=retained.energyDraft.stops.filter(row=>!stopIds.includes(row.id));retained.schedule.stops=retained.schedule.stops.filter(row=>!stopIds.includes(row.stopId));
 const pool=freeze(clone(review.pool));pools.set(pool,{guard,current:retained,stationToken:review.stationToken});
 const descriptor=freeze({plan:clone(base),stopId:stopIds[0],...(stopIds.length>1?{stopIds}:{})});branches.set(descriptor,{pool,items:clone(review.items),base:retained,expiry:base.expiry,guard});
 let candidate=base;
 for(let iteration=1;iteration<=3;iteration++){
  guard();const activity=stopIds.map(id=>candidate.schedule.stops.find(row=>row.stopId===id).activitySeconds),result=await finalizeEasyEvBranch(candidate,pool,descriptor,{evArrival,sessionEstimates,now,signal,isCurrent:()=>{guard();return true;},onSourceDeadline});guard();if(!result)fail('unavailable');
  const next=stopIds.map(id=>result.schedule.stops.find(row=>row.stopId===id).activitySeconds);
  if(same(activity,next)){qualifiedReviews.set(result,{handle,version:review.version,action});return result;}
  // Each retry uses exact freshly accepted owned rows on the same road. All
  // earlier sessions are removed again before the new ordered prefix forecast.
  candidate=clone(result);candidate.journey=project(candidate,guard());
 }
 fail('nonconvergent');
}
/** Advance only an exact privately qualified result after acknowledged Use.
 * @param {any} handle @param {any} result
 */
export function acceptEasyEvReview(handle,result){const review=reviews.get(handle),proof=qualifiedReviews.get(result);if(!review||proof?.handle!==handle)fail('ev-source');review.guard();if(proof.version!==review.version||proof.action!==review.action)fail('changed');review.baseline=clone(result);review.version++;}
/** Discard private preview authority, preserving the source-fresh baseline. */
export function cancelEasyEvReview(handle){const review=reviews.get(handle);if(!review)fail('ev-source');review.action++;}
