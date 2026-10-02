import {prepareOvernightJourneys} from './overnight-journeys.mjs';
import {prepareFuelJourneys} from './fuel-journeys.mjs';
import {captureItineraryPlan,itineraryCollectedHotelOptions,itineraryCompatibilityKey,itineraryPlanSelections,retainPreparedItineraries} from './itinerary-comparison-ui.mjs';
import {fuelEnergySourceExpiry} from './fuel-energy.mjs';
import {overnightHotelChoices} from './overnight-alternatives.mjs';

const clone=value=>structuredClone(value),key=value=>JSON.stringify(value);
const fail=code=>{throw new TypeError(code);};
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(field=>typeof field==='string'&&fields.includes(field));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
 if(signal?.aborted){reject(new TypeError('cancelled'));return;}
 const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new TypeError('cancelled'));};
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});
});
const requestPurchases=async(request,{signal})=>{
 const response=await fetch('/api/fuel-purchase-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});
 if(!response.ok)fail('unavailable');return response.json();
};

/** Compose deliberately selected hotel and pump sources in detached memory.
 * No intermediate plan is published or applied. At most three final versions
 * need six globally paced road requests and three private fuel assessments.
 * The exact allocation scope remains the chosen stations on each fixed road.
 * @param {any} current
 * @param {{overnight:any,fuel:any,placements:Array<{stationId:string,position:string}>,existingPlans:any[]}} batch
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,planFuelPurchases?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:(()=>number)|number,wait?:(ms:number,signal?:AbortSignal)=>Promise<any>,isCurrent?:()=>boolean}} dependencies
 */
export async function prepareJointTripJourneys(current,batch,{route,planFuelPurchases=requestPurchases,signal,now=()=>Date.now(),wait=sleep,isCurrent=()=>true}={}){
 const clock=typeof now==='function'?now:()=>now,initial=clock();
 if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');
 if(typeof route!=='function'||typeof planFuelPurchases!=='function'||!Number.isFinite(initial)||current?.mode!==undefined||current?.energyDraft?.joint!==true)fail('need');
 if(!exact(batch,['overnight','fuel','placements','existingPlans'])||!dense(batch.existingPlans,0,3))fail('invalid');
 const {overnight,fuel}=batch;
 if(!exact(overnight,['areas','hotelRecords','proposals','existingPlans','nightAssumptions'])||!dense(overnight.proposals,1,3)||!dense(overnight.hotelRecords,0,24)||!dense(overnight.areas?.anchors,1,2)||!dense(overnight.existingPlans,0,3))fail('invalid');
 if(!exact(fuel,['fuelRecord','stationIds','insertionAfterStop','serviceMinutes','breakMinutes','compatible','extraCostCents','purchaseMode','purchaseMilliUnits','hotelOptions','existingPlans'])||!['two-stop-split','multi-stop-split'].includes(fuel.purchaseMode)||!dense(fuel.stationIds,2,fuel.purchaseMode==='two-stop-split'?2:8)||!dense(fuel.hotelOptions,0,864)||!dense(fuel.existingPlans,0,3)||!exact(fuel.fuelRecord,['fuelToken','expiry','sources'])||!dense(fuel.fuelRecord.sources,1,20))fail('invalid');
 if(new Set(fuel.stationIds).size!==fuel.stationIds.length)fail('duplicate');
 if(!integer(fuel.serviceMinutes,0,60)||!integer(fuel.breakMinutes,0,1440)||fuel.compatible!==true||fuel.purchaseMilliUnits!==null||fuel.extraCostCents!==null&&!integer(fuel.extraCostCents,0,1000000000)||current.energyDraft.mode!=='equal-inventory'||!Array.isArray(current.energyDraft.stops)||current.energyDraft.stops.some(row=>!Array.isArray(row.offers)||row.offers.length))fail('invalid');
 if(key(overnight.existingPlans)!==key(batch.existingPlans)||key(fuel.existingPlans)!==key(batch.existingPlans))fail('changed');
 if(batch.existingPlans.length+overnight.proposals.length>3)fail('limit');
 if(!dense(batch.placements,fuel.stationIds.length,fuel.stationIds.length))fail('invalid');
 const positions=['origin',...overnight.areas.anchors.map(anchor=>'night:'+anchor.anchorToken),'end'];let lastPosition=-1;
 for(const [index,row] of batch.placements.entries()){
  const position=positions.indexOf(row?.position);
  if(!exact(row,['stationId','position'])||row.stationId!==fuel.stationIds[index]||position<0||position<lastPosition)fail('invalid');lastPosition=position;
 }
 const captured=clone(current),input=clone(batch),identity=key(current),inputIdentity=key(batch);
 const baseOptions=itineraryCollectedHotelOptions(input.overnight.hotelRecords,captured.snapshot?.stops??[],{now:initial}),selectors={...(captured.staySelections??{})};
 for(const stay of captured.stays??[]){if(!stay.quote||selectors[stay.stopId])continue;const matches=baseOptions.filter(option=>option.stopId===stay.stopId&&key(option.quote)===key(stay.quote));if(matches.length!==1)fail('expired');selectors[stay.stopId]=matches[0].key;}
 const base=captureItineraryPlan(captured,selectors,baseOptions,{id:'joint-journeys-base',now:initial});
 if(!['petrol','diesel'].includes(base.journey.energy.vehicle.kind))fail('invalid');
 const newNights=input.overnight.areas.anchors.filter(anchor=>!base.snapshot.stops.some(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout)).length;
 if(base.snapshot.stops.length+newNights+input.fuel.stationIds.length>8)fail('limit');
 if(input.fuel.insertionAfterStop!==null&&!base.snapshot.stops.some(stop=>stop.id===input.fuel.insertionAfterStop))fail('invalid');
 const coordinates=new Set([base.snapshot.origin,...base.snapshot.stops.map(stop=>stop.point),base.snapshot.destination].map(point=>key(point.coordinates)));
 const selected=input.fuel.stationIds.map(stationId=>{
  const matches=input.fuel.fuelRecord.sources.filter(source=>source.stationId===stationId);if(matches.length!==1)fail('invalid');const source=matches[0],kind=base.journey.energy.vehicle.kind;
  if(!exact(source,['fuelToken','stationId','fuel','point','priceMilliEurosPerLitre','observedAt','fetchedAt','expiresAt','sourceUrl'])||source.fuelToken!==input.fuel.fuelRecord.fuelToken||!exact(source.point,['label','coordinates'])||!dense(source.point.coordinates,2,2)||kind==='diesel'&&source.fuel!=='Gazole'||kind==='petrol'&&source.fuel==='Gazole')fail('invalid');
  const expiry=fuelEnergySourceExpiry(source,{now:initial}),coordinate=key(source.point.coordinates);if(coordinates.has(coordinate))fail('duplicate');coordinates.add(coordinate);return expiry;
 });
 // A known pump/hotel collision cannot become a valid two-stop road. Refuse
 // it before asking for even an intermediate overnight route.
 const pumpPoints=new Set(input.fuel.stationIds.map(id=>key(input.fuel.fuelRecord.sources.find(source=>source.stationId===id).point.coordinates)));
 for(const proposal of input.overnight.proposals)for(const night of proposal.nights??[]){
  if(typeof night.choiceKey!=='string')continue;
  for(const record of input.overnight.hotelRecords.filter(row=>row.query?.anchorToken===night.anchorToken)){
   const choice=overnightHotelChoices(record.result,record.query,{now:initial}).find(row=>row.key===night.choiceKey);
   if(choice&&pumpPoints.has(key(choice.point.coordinates)))fail('duplicate');
  }
 }
 if(input.existingPlans.some(plan=>itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)))fail('invalid');
 let earliest=Math.min(base.expiry,input.overnight.areas.expiry,input.fuel.fuelRecord.expiry,...selected,...input.existingPlans.map(plan=>plan.expiry)),lastStart=-Infinity;
 function guard(){
  if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity||key(batch)!==inputIdentity)fail('changed');
  if(!Number.isFinite(earliest)||!Number.isFinite(clock())||clock()>=earliest)fail('expired');
 }
 const pacedRoad=async(request,options)=>{
  guard();if(lastStart!==-Infinity){await wait(Math.max(0,1000-(clock()-lastStart)),signal);guard();}
  lastStart=clock();let result;try{result=await route(clone(request),options);}catch(error){guard();throw error;}guard();return result;
 };
 const assessFuel=async(request,options)=>{guard();let result;try{result=await planFuelPurchases(clone(request),options);}catch(error){guard();throw error;}guard();return result;};
 guard();
 const nights=await prepareOvernightJourneys(captured,{...input.overnight,existingPlans:[]},{route:pacedRoad,signal,now:clock,wait,isCurrent:()=>{guard();return true;}});
 earliest=Math.min(earliest,...nights.map(plan=>plan.expiry));guard();const finals=[];
 for(const plan of nights){
  const staySelections=itineraryPlanSelections(plan,input.overnight.hotelRecords,{now:clock()}),hotelOptions=itineraryCollectedHotelOptions(input.overnight.hotelRecords,plan.snapshot.stops,{now:clock()});
  const stationInsertions=input.placements.map(row=>{
   if(row.position==='origin')return {stationId:row.stationId,beforeStopId:plan.snapshot.stops[0]?.id??null};
   if(row.position==='end')return {stationId:row.stationId,beforeStopId:null};
   const anchor=input.overnight.areas.anchors.find(value=>'night:'+value.anchorToken===row.position),matches=plan.snapshot.stops.filter(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout);
   if(matches.length!==1)fail('invalid');return {stationId:row.stationId,beforeStopId:matches[0].id};
  });
  const hydrated={...plan,sourceExpiry:plan.expiry,fuelExpiry:plan.expiry,evExpiry:plan.expiry,staySelections};
  const prepared=await prepareFuelJourneys(hydrated,{...input.fuel,hotelOptions,existingPlans:[],insertionAfterStop:null,stationInsertions},{route:pacedRoad,planFuelPurchases:assessFuel,signal,now:clock,wait,isCurrent:()=>{guard();return true;}});
  if(prepared.length!==1)fail('unavailable');finals.push(prepared[0]);earliest=Math.min(earliest,prepared[0].expiry);guard();
 }
 // Reuse the comparison panel's complete source and compatibility validation;
 // this pure check neither retains nor applies anything in the live workspace.
 const validated=retainPreparedItineraries(input.existingPlans,finals,{hotelRecords:input.overnight.hotelRecords,now:clock()});
 guard();return freeze(validated.slice(input.existingPlans.length));
}
