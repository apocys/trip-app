import {overnightHotelChoices,validateOvernightRoad} from './overnight-alternatives.mjs';
import {captureItineraryPlan,itineraryCollectedHotelOptions,itineraryCompatibilityKey,itineraryIdentity,projectItineraryJourney,projectRoadsStaysJourney} from './itinerary-comparison-ui.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {validRoadSnapshot} from './route-drafts.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {scheduleForStops,resolveScheduleLocal} from './trip-schedule.mjs';
import {journeyRequestFromDraft} from './energy-plan-ui.mjs';
import {fuelEnergyDraftExpiry} from './fuel-energy.mjs';
import {evEnergyDraftExpiry} from './ev-energy.mjs';

const clone=value=>structuredClone(value),key=value=>JSON.stringify(value);
const fail=code=>{throw new TypeError(code);};
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===fields.length&&Reflect.ownKeys(value).every(field=>typeof field==='string'&&fields.includes(field));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const sameParty=(a,b)=>a&&b&&['adults','children','rooms'].every(field=>a[field]===b[field]);
const precise=value=>dense(value,2,2)&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const routePoint=point=>({label:point.label,coordinates:[...point.coordinates]});
function nextDate(value,days=1){const at=Date.parse(`${value}T12:00:00Z`);if(!/^\d{4}-\d{2}-\d{2}$/.test(value??'')||!Number.isFinite(at)||new Date(at).toISOString().slice(0,10)!==value)fail('invalid');return new Date(at+days*86400000).toISOString().slice(0,10);}
function blankDraftStop(stop,version){return {id:stop.id,pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:key(stop.point),pointVersion:version,stopKind:'stay'};}
const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
 if(signal?.aborted){reject(new TypeError('cancelled'));return;}
 const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new TypeError('cancelled'));};
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});
});

/** Explicit complete basic or declared advanced journeys. Inventory is supplied by prior deliberate
 * searches; this action routes at most three proposals and never searches rates.
 * Basic energy and timing remain unknown. Advanced new-night fees, activity,
 * rest and departure are explicit declarations; source hotel prices stay opaque.
 * @param {any} current
 * @param {{areas:any,hotelRecords:any[],proposals:any[],existingPlans?:any[],nightAssumptions?:any[],nightDepartures?:any[],baseHotelRecords?:any[]}} batch
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:(()=>number)|number,wait?:(ms:number,signal?:AbortSignal)=>Promise<any>,isCurrent?:()=>boolean}} dependencies
 */
export async function prepareOvernightJourneys(current,batch,{route,signal,now=()=>Date.now(),wait=sleep,isCurrent=()=>true}={}){
 const clock=typeof now==='function'?now:()=>now,initial=clock();
 if(signal?.aborted)fail('cancelled');if(!isCurrent())fail('changed');
 const advanced=current?.mode===undefined&&current?.energyDraft?.joint===true;
 if(typeof route!=='function'||!Number.isFinite(initial)||!current||!advanced&&(current.mode!=='roads-stays'||current.energyDraft?.joint!==false)||!validRoadSnapshot(current.snapshot))fail('need');
 if(!advanced&&Object.hasOwn(batch??{},'nightAssumptions')||advanced&&(Object.hasOwn(batch??{},'nightDepartures')||Object.hasOwn(batch??{},'baseHotelRecords')))fail('invalid');
 if(Object.hasOwn(batch??{},'baseHotelRecords')&&!dense(batch.baseHotelRecords,0,24))fail('invalid');
 const road=liveHotelRoadContext(current.snapshot,{now:initial});if(!road)fail('need');
 if(!batch||!exact(batch.areas,['roadIdentity','expiry','anchors'])||!dense(batch.areas.anchors,0,2)||!dense(batch.proposals,1,3)||!dense(batch.hotelRecords,0,24)||!dense(batch.existingPlans??[],0,3))fail('limit');
 if(batch.areas.roadIdentity!==road.identity)fail('changed');
 if(!Number.isFinite(batch.areas.expiry)||batch.areas.expiry>road.expiry||batch.areas.expiry<=initial)fail('expired');
 if(!batch.areas.anchors.length)fail('noNewNight');
 const captured=clone(current),input=clone(batch),existingPlans=input.existingPlans??[],identity=key(current),inputIdentity=key(batch);
 if(existingPlans.length+input.proposals.length>3)fail('limit');
 const allRecords=[...input.hotelRecords,...(input.baseHotelRecords??[]).filter(record=>!input.hotelRecords.some(row=>row.result?.quoteToken===record.result?.quoteToken))];
 const baseOptions=itineraryCollectedHotelOptions(allRecords,captured.snapshot.stops,{now:initial});
 const baseSelections={...(captured.staySelections??{})};
 for(const stay of captured.stays??[]){if(!stay.quote||baseSelections[stay.stopId]===""||baseSelections[stay.stopId])continue;const matches=baseOptions.filter(option=>option.stopId===stay.stopId&&key(option.quote)===key(stay.quote));if(matches.length!==1)fail('expired');baseSelections[stay.stopId]=matches[0].key;}
 for(const [stopId,selection] of Object.entries(baseSelections)){if(selection===''&&captured.snapshot.stops.some(stop=>stop.id===stopId&&stop.kind==='stay')){delete baseSelections[stopId];continue;}const matches=baseOptions.filter(option=>option.stopId===stopId&&option.key===selection);if(matches.length!==1||!Number.isFinite(matches[0].expiry)||matches[0].expiry<=initial)fail('expired');}
 const base=captureItineraryPlan(captured,baseSelections,baseOptions,{id:'journeys-base',now:initial});
 if(!base.journey.context.party||!sameParty(base.journey.context.party,base.settings.party)||base.settings.departureDate!==base.journey.context.departureDate)fail('invalid');
 const departure=base.journey.context.departureDate;nextDate(departure,0);
 if(existingPlans.some(plan=>!Number.isFinite(plan.expiry)||plan.expiry<=initial))fail('expired');
 if(existingPlans.some(plan=>itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)))fail('invalid');
 const party=base.journey.context.party,stops=base.snapshot.stops;
 if(!dense(base.energyDraft.stops,stops.length,stops.length)||base.energyDraft.stops.some((row,index)=>row.id!==stops[index].id||row.pointIdentity!==key(stops[index].point)||row.stopKind!==stops[index].kind||advanced&&(!Number.isSafeInteger(row.pointVersion)||row.pointVersion<0||row.pointVersion>Number.MAX_SAFE_INTEGER-3)))fail('invalid');
 if(advanced){const projected=journeyRequestFromDraft(base.snapshot,base.journey.energy.vehicle.kind,stops,base.energyDraft,{...base.settings,schedule:base.schedule,stops});projected.energy.routeIds=[base.snapshot.selectedRouteId];if(key(projectItineraryJourney(projected))!==key(base.journey))fail('changed');}
 const required=input.areas.anchors.map((anchor,index)=>{
  if(!anchor||anchor.kind!=='overnight-anchor'||anchor.day!==index+1||!token(anchor.anchorToken)||!precise(anchor.coordinates)||anchor.checkin!==nextDate(departure,index)||anchor.checkout!==nextDate(anchor.checkin))fail('invalid');
  const expiry=instant(anchor.anchorExpiresAt);if(!Number.isFinite(expiry)||expiry<=initial||expiry>input.areas.expiry)fail('expired');
  const matching=stops.filter(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin&&stop.checkout===anchor.checkout);
  if(matching.length>1||matching.some(stop=>!sameParty(stop.party,party)))fail('invalid');
  return {anchor,expiry,existing:matching[0]??null,id:matching[0]?.id??`journey-stay-${globalThis.crypto.randomUUID()}`};
 });
 if(new Set(required.map(row=>row.anchor.anchorToken)).size!==required.length)fail('duplicate');
 // A current stay outside these exact nights cannot be silently reassigned or
 // hidden in a supposedly complete zero-to-two-night proposal.
 if(stops.some(stop=>stop.kind==='stay'&&!required.some(row=>row.existing?.id===stop.id)))fail('invalid');
 const newNights=required.filter(row=>!row.existing),newCount=newNights.length;if(!newCount)fail('noNewNight');
 if(!advanced&&Object.hasOwn(input,'nightDepartures')){
  if(!dense(input.nightDepartures,newCount,newCount))fail('invalid');
  for(const [index,row] of input.nightDepartures.entries()){
   const night=newNights[index];
   if(!exact(row,['anchorToken','nextDepartureTime'])||row.anchorToken!==night.anchor.anchorToken||typeof row.nextDepartureTime!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.nextDepartureTime)||resolveScheduleLocal(night.anchor.checkout+'T'+row.nextDepartureTime,base.schedule.timeZone).status!=='ready')fail('invalid');
   night.basicDeparture=row.nextDepartureTime;
  }
 }
 if(advanced){
  if(!dense(input.nightAssumptions,newCount,newCount))fail('invalid');
  for(const [index,row] of input.nightAssumptions.entries()){
   if(!exact(row,['anchorToken','activityMinutes','restMinutes','nextDepartureTime','extraCostCents'])||row.anchorToken!==newNights[index].anchor.anchorToken||![row.activityMinutes,row.restMinutes].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=1440)||typeof row.nextDepartureTime!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.nextDepartureTime)||row.extraCostCents!==null&&(!Number.isSafeInteger(row.extraCostCents)||row.extraCostCents<0||row.extraCostCents>1000000000))fail('invalid');
   newNights[index].assumptions=row;
  }
 }
 if(stops.length+newCount>8)fail('limit');
 if(required.some(row=>!row.existing&&stops.some(stop=>stop.id===row.id)))fail('duplicate');
 const records=input.hotelRecords;
 for(const record of records){
  if(!record||!Number.isFinite(record.expiry)||!exact(record.query,['anchorToken','checkin','checkout','adults','rooms','children','guestNationality']))fail('invalid');
 }
 const existingQuoteDeadlines=base.stays.filter(stay=>stay.quote!==null).map(stay=>{
  const matching=[...input.hotelRecords,...(input.baseHotelRecords??[])].filter(record=>record.result?.quoteToken===stay.quote.quoteToken);
  if(!matching.length||!Object.hasOwn(input,'baseHotelRecords')&&matching.length!==1)fail('invalid');
  const deadlines=[];
  for(const record of matching){
   const options=itineraryCollectedHotelOptions([record],stops,{now:initial}).filter(option=>option.stopId===stay.stopId&&key(option.quote)===key(stay.quote));
   if(options.length!==1)fail('expired');
   deadlines.push(record.expiry,options[0].expiry,instant(record.result.quoteExpiresAt),instant(record.result.fetchedAt)+600000);
   for(const field of ['roadExpiresAt','detailExpiresAt'])if(record.result[field]!==undefined)deadlines.push(instant(record.result[field]));
  }
  const deadline=Math.min(...deadlines);if(!Number.isFinite(deadline)||deadline<=initial)fail('expired');return deadline;
 });
 let guestContext=null;
 const oldVersions=base.energyDraft.stops.map(row=>Number.isSafeInteger(row.pointVersion)&&row.pointVersion>=0?row.pointVersion:0),firstVersion=Math.max(0,...oldVersions)+1;
 const preparations=input.proposals.map(proposal=>{
  if(!exact(proposal,['nights'])||!dense(proposal.nights,required.length,required.length))fail('invalid');
  const additions=[],selected=[],fixed=new Set([base.snapshot.origin,...stops.map(stop=>stop.point),base.snapshot.destination].map(point=>key(point.coordinates))),hotels=new Set();
  for(const [index,requiredNight] of required.entries()){
   const row=proposal.nights[index],{anchor,existing}=requiredNight;
   if(!exact(row,['anchorToken','choiceKey','beforeStopId'])||row.anchorToken!==anchor.anchorToken)fail('invalid');
   if(existing){if(row.choiceKey!==null||row.beforeStopId!==null)fail('invalid');continue;}
   if(typeof row.choiceKey!=='string'||!row.choiceKey||row.choiceKey.length>1000||row.beforeStopId!==null&&!stops.some(stop=>stop.id===row.beforeStopId))fail('invalid');
   const matched=[];
   for(const record of records){
    if(record.expiry<=initial||record.query.anchorToken!==anchor.anchorToken||record.query.checkin!==anchor.checkin||record.query.checkout!==anchor.checkout||record.query.adults!==party.adults||record.query.rooms!==party.rooms||!dense(record.query.children,party.children,party.children))continue;
    const choice=overnightHotelChoices(record.result,record.query,{now:initial}).find(choice=>choice.key===row.choiceKey);
    if(choice)matched.push({record,choice});
   }
   if(matched.length!==1)fail(matched.length?'invalid':'expired');
   const {record,choice}=matched[0],guests={childAges:choice.quote.childAges,guestNationality:choice.quote.guestNationality};
   if(guestContext&&key(guestContext)!==key(guests))fail('invalid');guestContext=guests;
   if(!sameParty(choice.party,party)||choice.checkin!==anchor.checkin||choice.checkout!==anchor.checkout)fail('invalid');
   const coordinates=key(choice.point.coordinates);if(fixed.has(coordinates)||hotels.has(choice.hotelId))fail('duplicate');fixed.add(coordinates);hotels.add(choice.hotelId);
   const stop={id:requiredNight.id,point:clone(choice.point),kind:'stay',reservation:'planned',checkin:anchor.checkin,checkout:anchor.checkout,party:clone(party),phone:choice.phone,sourceUrl:choice.sourceUrl};
   additions.push({stop,beforeStopId:row.beforeStopId});selected.push({stopId:stop.id,choice,expiry:Math.min(record.expiry,choice.expiry)});
  }
  const ordered=[];
  for(const stop of stops){for(const addition of additions.filter(value=>value.beforeStopId===stop.id))ordered.push(addition.stop);ordered.push(clone(stop));}
  ordered.push(...additions.filter(value=>value.beforeStopId===null).map(value=>value.stop));
  const nextStops=normalizeTripStops(ordered),stayIds=nextStops.filter(stop=>stop.kind==='stay').map(stop=>stop.id);
  if(key(stayIds)!==key(required.map(row=>row.id)))fail('invalid');
  const schedule=scheduleForStops(base.schedule,nextStops),energyDraft=clone(base.energyDraft);
  energyDraft.stops=nextStops.map(stop=>{
   const existing=base.energyDraft.stops.find(row=>row.id===stop.id);if(existing)return clone(existing);
   const night=required.find(row=>row.id===stop.id),row=blankDraftStop(stop,firstVersion+required.indexOf(night));
   if(advanced){const assumption=night.assumptions;row.pause=String(assumption.activityMinutes);row.rest=String(assumption.restMinutes);row.cost=assumption.extraCostCents===null?'':(assumption.extraCostCents/100).toFixed(2);schedule.stops.find(timing=>timing.stopId===stop.id).nextDepartureLocal=stop.checkout+'T'+assumption.nextDepartureTime;}
   else if(night.basicDeparture!==undefined)schedule.stops.find(timing=>timing.stopId===stop.id).nextDepartureLocal=stop.checkout+'T'+night.basicDeparture;
   return row;
  });
  const options=itineraryCollectedHotelOptions(allRecords,nextStops,{now:initial}),selections={...baseSelections};
  for(const selection of selected){const matches=options.filter(option=>option.stopId===selection.stopId&&key(option.quote)===key(selection.choice.quote));if(matches.length!==1)fail('expired');selections[selection.stopId]=matches[0].key;}
  const signature=key(nextStops.map(stop=>({id:stop.id,point:stop.point.coordinates})));
  return {stops:nextStops,schedule,energyDraft,selected,selections,signature};
 });
 if(new Set(preparations.map(row=>row.signature)).size!==preparations.length)fail('duplicate');
 if(guestContext&&base.stays.some(stay=>stay.quote&&key({childAges:stay.quote.childAges,guestNationality:stay.quote.guestNationality})!==key(guestContext)))fail('invalid');
 const energyDeadlines=advanced?[fuelEnergyDraftExpiry(base.energyDraft,{now:initial}),evEnergyDraftExpiry(base.energyDraft,{now:initial})].filter(value=>value!==null):[];
 const earliest=Math.min(base.expiry,...energyDeadlines,input.areas.expiry,...required.map(row=>row.expiry),...existingQuoteDeadlines,...preparations.flatMap(row=>row.selected.map(selection=>selection.expiry)),...existingPlans.map(plan=>plan.expiry));
 function guard(){
  if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity||key(batch)!==inputIdentity)fail('changed');
  if(!Number.isFinite(earliest)||!Number.isFinite(clock())||clock()>=earliest)fail('expired');
 }
 guard();const plans=[];let lastStart=-Infinity;
 for(const preparation of preparations){
  if(lastStart!==-Infinity){guard();await wait(Math.max(0,1000-(clock()-lastStart)),signal);guard();}
  const request={origin:routePoint(base.snapshot.origin),destination:routePoint(base.snapshot.destination),waypoints:tripWaypointPoints(preparation.stops)};
  guard();lastStart=clock();let result;try{result=await route(clone(request),{signal});}catch(error){guard();throw error;}guard();
  const fresh=validateOvernightRoad(result,request,base.snapshot.result,preparation.stops,clock());if(!fresh)fail('unavailable');
  const snapshot={...clone(base.snapshot),...fresh,origin:clone(base.snapshot.origin),destination:clone(base.snapshot.destination)};
  let journey;
  if(advanced){journey=journeyRequestFromDraft(snapshot,base.journey.energy.vehicle.kind,preparation.stops,preparation.energyDraft,{...base.settings,schedule:preparation.schedule,stops:preparation.stops});journey.energy.routeIds=[snapshot.selectedRouteId];}
  else{journey=projectRoadsStaysJourney(base.journey);journey.road={quoteToken:snapshot.result.quoteToken,routeId:snapshot.selectedRouteId};journey.context.stops=clone(preparation.stops);journey.context.schedule=clone(preparation.schedule);}
  const next={...captured,journey,snapshot,schedule:preparation.schedule,energyDraft:preparation.energyDraft,sourceExpiry:Math.min(earliest,instant(snapshot.result.quoteExpiresAt))};
  const options=itineraryCollectedHotelOptions(allRecords,preparation.stops,{now:clock()});
  const plan=captureItineraryPlan(next,preparation.selections,options,{id:`journey-${globalThis.crypto.randomUUID()}`,now:clock()});
  if(existingPlans.some(value=>itineraryCompatibilityKey(value)!==itineraryCompatibilityKey(plan)))fail('invalid');
  if([...existingPlans,...plans].some(value=>itineraryIdentity(value)===itineraryIdentity(plan)))fail('duplicate');
  plans.push(plan);guard();
 }
 guard();if(plans.some(plan=>plan.expiry<=clock()))fail('expired');return freeze(plans);
}
