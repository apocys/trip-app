import {validateOvernightRoad} from './overnight-alternatives.mjs';
import {captureItineraryPlan,itineraryCompatibilityKey,itineraryIdentity,projectItineraryJourney} from './itinerary-comparison-ui.mjs';
import {journeyRequestFromDraft} from './energy-plan-ui.mjs';
import {evEnergySourceKey,evEnergySourceExpiry,evEnergyDraftExpiry,evEnergySessionInventory,selectEvEnergySource} from './ev-energy.mjs';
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

/** Prepare one detached complete EV road from retained fixed whole sessions.
 * Source cents remain display data: only opaque selectors reach assessment.
 * The final private kernel must find arrival energy exactly equal to source SOC;
 * preparation neither resizes a session nor treats an unreachable session as a
 * reason to discard its complete road. Charging activity and declared rest are
 * represented separately, so the kernel counts the transaction once.
 * @param {any} current Capturable advanced joint EV plan.
 * @param {{selections:Array<{source:any,compatible:boolean,eligible:boolean,breakMinutes:number,extraCostCents:number|null}>,stationInsertions:Array<{key:string,beforeStopId:string|null}>,hotelOptions:any[],existingPlans:any[]}} batch Retained sources and explicit traveller declarations.
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:(()=>number)|number,isCurrent?:()=>boolean}} dependencies
 */
export async function prepareChargingJourneys(current,batch,{route,signal,now=()=>Date.now(),isCurrent=()=>true}={}){
 const clock=typeof now==='function'?now:()=>now,initial=clock();
 if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');
 if(typeof route!=='function'||!Number.isFinite(initial)||!current||current.mode!==undefined||current.energyDraft?.joint!==true||current.settings?.vehicle?.kind!=='ev'||!validRoadSnapshot(current.snapshot)||!liveHotelRoadContext(current.snapshot,{now:initial}))fail('need');
 if(!exact(batch,['selections','stationInsertions','hotelOptions','existingPlans'])||!dense(batch.selections,1,2)||!dense(batch.stationInsertions,batch.selections.length,batch.selections.length)||!dense(batch.hotelOptions,0,864)||!dense(batch.existingPlans,0,3))fail('invalid');
 if(batch.existingPlans.length+1>3)fail('limit');
 if(batch.selections.some(row=>!exact(row,['source','compatible','eligible','breakMinutes','extraCostCents'])||row.compatible!==true||row.eligible!==true||!integer(row.breakMinutes,0,1440)||row.extraCostCents!==null&&!integer(row.extraCostCents,0,1000000000)))fail('invalid');
 if(batch.stationInsertions.some((row,index)=>!exact(row,['key','beforeStopId'])||row.key!==evEnergySourceKey(batch.selections[index].source??{})))fail('invalid');
 const captured=clone(current),input=clone(batch),identity=key(current),inputIdentity=key(batch),selections={...(captured.staySelections??{})};
 for(const stay of captured.stays??[]){if(!stay.quote)continue;const matches=input.hotelOptions.filter(option=>option.stopId===stay.stopId&&key(option.quote)===key(stay.quote)&&(!selections[stay.stopId]||option.key===selections[stay.stopId]));if(matches.length!==1)fail('expired');selections[stay.stopId]=matches[0].key;}
 for(const [stopId,selection] of Object.entries(selections)){const matches=input.hotelOptions.filter(option=>option?.stopId===stopId&&option.key===selection);if(matches.length!==1||!Number.isFinite(matches[0].expiry)||matches[0].expiry<=initial)fail('expired');}
 const base=captureItineraryPlan(captured,selections,input.hotelOptions,{id:'charging-journeys-base',now:initial}),stops=base.snapshot.stops;
 if(base.journey.energy.vehicle.kind!=='ev'||stops.length+input.selections.length>8)fail('invalid');
 const gaps=input.stationInsertions.map(row=>row.beforeStopId===null?stops.length:stops.findIndex(stop=>stop.id===row.beforeStopId));
 if(gaps.some((gap,index)=>gap<0||index>0&&gap<gaps[index-1]))fail('invalid');
 if(!dense(base.energyDraft.stops,stops.length,stops.length)||base.energyDraft.stops.some((row,index)=>row.id!==stops[index].id||row.pointIdentity!==key(stops[index].point)||row.stopKind!==stops[index].kind||!integer(row.pointVersion,0,Number.MAX_SAFE_INTEGER-1)))fail('invalid');
 const projected=journeyRequestFromDraft(base.snapshot,'ev',stops,base.energyDraft,{...base.settings,schedule:base.schedule,stops});projected.energy.routeIds=[base.snapshot.selectedRouteId];
 if(key(projectItineraryJourney(projected))!==key(base.journey))fail('changed');
 if(input.existingPlans.some(plan=>!Number.isFinite(plan?.expiry)||plan.expiry<=initial))fail('expired');
 if(input.existingPlans.some(plan=>itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)))fail('invalid');
 const fixed=new Set([base.snapshot.origin,...stops.map(stop=>stop.point),base.snapshot.destination].map(point=>key(point.coordinates))),seen=new Set(),sourceKeys=new Set();
 const vehicles=new Set(base.energyDraft.stops.flatMap(row=>row.offers).filter(offer=>offer.sourceMode==='ev-session').map(offer=>offer.evSource.vehicleId));
 const selected=input.selections.map(selection=>{
  const source=selection.source,expiry=evEnergySourceExpiry(source,{now:initial});
  if(!exact(source.point,['label','coordinates'])||!dense(source.point.coordinates,2,2))fail('invalid');
  const coordinates=key(source.point.coordinates),sourceKey=evEnergySourceKey(source);if(fixed.has(coordinates)||seen.has(coordinates)||sourceKeys.has(sourceKey))fail('duplicate');seen.add(coordinates);sourceKeys.add(sourceKey);vehicles.add(source.vehicleId);
  const inventory=evEnergySessionInventory(source,base.journey.energy.vehicle.capacityMilliUnits);if(!inventory)fail('assumptions');
  return {...selection,expiry,inventory};
 });
 if(vehicles.size!==1)fail('ev-source');
 const oldExpiry=evEnergyDraftExpiry(base.energyDraft,{now:initial}),earliest=Math.min(base.expiry,...selected.map(row=>row.expiry),...input.existingPlans.map(plan=>plan.expiry),...(oldExpiry===null?[]:[oldExpiry]));
 function guard(){if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity||key(batch)!==inputIdentity)fail('changed');if(!Number.isFinite(earliest)||!Number.isFinite(clock())||clock()>=earliest)fail('expired');}
 const version=Math.max(0,...base.energyDraft.stops.map(row=>row.pointVersion))+1;
 const inserted=selected.map(selection=>({id:`charging-journey-${globalThis.crypto.randomUUID()}`,point:clone(selection.source.point),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:selection.source.sourceUrl}));
 const ordered=[];for(let gap=0;gap<=stops.length;gap++){inserted.forEach((stop,index)=>{if(gaps[index]===gap)ordered.push(stop);});if(gap<stops.length)ordered.push(clone(stops[gap]));}
 const nextStops=normalizeTripStops(ordered),schedule=scheduleForStops(base.schedule,nextStops),energyDraft=clone(base.energyDraft);
 const rows=inserted.map((stop,index)=>{
  const selection=selected[index],timing=schedule.stops.find(row=>row.stopId===stop.id);timing.breakMinutes=selection.breakMinutes;timing.activitySeconds=selection.source.durationSeconds;
  return {id:stop.id,pause:'0',rest:'',cost:'0',required:true,offers:[{id:'modeled-session',quantity:decimal(selection.inventory.purchaseMilliUnits,3),from:decimal(selection.inventory.fromMilliUnits,3),duration:String(selection.source.durationSeconds/60),price:'',sourceMode:'ev-session',evSource:selectEvEnergySource(selection.source,stop,'ev',{now:initial}),compatible:true,eligible:true,extraCost:selection.extraCostCents===null?'':decimal(selection.extraCostCents,2)}],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:key(stop.point),pointVersion:version,stopKind:'break'};
 });
 const energyRows=new Map([...energyDraft.stops,...rows].map(row=>[row.id,row]));energyDraft.stops=nextStops.map(stop=>energyRows.get(stop.id));
 const request={origin:routePoint(base.snapshot.origin),destination:routePoint(base.snapshot.destination),waypoints:tripWaypointPoints(nextStops)};
 guard();let result;try{result=await route(clone(request),{signal});}catch(error){guard();throw error;}guard();
 const fresh=validateOvernightRoad(result,request,base.snapshot.result,nextStops,clock());if(!fresh)fail('unavailable');
 const snapshot={...clone(base.snapshot),...fresh,origin:clone(base.snapshot.origin),destination:clone(base.snapshot.destination)};
 const journey=journeyRequestFromDraft(snapshot,'ev',nextStops,energyDraft,{...base.settings,schedule,stops:nextStops});journey.energy.routeIds=[snapshot.selectedRouteId];
 const next={...captured,journey,snapshot,schedule,energyDraft,sourceExpiry:Math.min(earliest,instant(snapshot.result.quoteExpiresAt)),evExpiry:Math.min(earliest,evEnergyDraftExpiry(energyDraft,{now:clock()}))};
 const plan=captureItineraryPlan(next,selections,input.hotelOptions,{id:`charging-${globalThis.crypto.randomUUID()}`,now:clock()});
 if(itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base))fail('invalid');
 if(input.existingPlans.some(existing=>itineraryIdentity(existing)===itineraryIdentity(plan)))fail('duplicate');
 guard();if(plan.expiry<=clock())fail('expired');return freeze([plan]);
}
