import {assessStayDining} from '../shared/stay-dining.mjs';
import {normalizeTripStops} from './trip-stops.mjs';
import {SCHEDULE_TIME_ZONES,normalizeTripSchedule,assessTripSchedule,normalizeAssessedTripSchedule,resolveScheduleLocal} from './trip-schedule.mjs';

const CLOCK=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
function record(value,fields){
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new TypeError('Invalid trip meal.');
 const keys=Reflect.ownKeys(value);
 if(keys.length!==fields.length||keys.some(key=>typeof key!=='string'||!fields.includes(key)))throw new TypeError('Invalid trip meal fields.');
}
function localDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new TypeError('Invalid meal date.');
 const epoch=Date.parse(`${value}T00:00:00.000Z`),year=Number(value.slice(0,4));
 if(year<2020||year>2100||!Number.isFinite(epoch)||new Date(epoch).toISOString().slice(0,10)!==value)throw new TypeError('Invalid meal date.');
 return value;
}
function boundPoint(stopId,point){
 // Reuse the routing stop ID/address/coordinate contract without adding fields to it.
 return normalizeTripStops([{id:stopId,point,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}])[0].point;
}
function samePoint(a,b){return a.label===b.label&&a.coordinates[0]===b.coordinates[0]&&a.coordinates[1]===b.coordinates[1];}
function rawMeals(input){
 record(input,['version','meals',...(input?.version===2?['stayDining']:[])]);
 if(![1,2].includes(input.version)||!Array.isArray(input.meals)||input.meals.length>8||Reflect.ownKeys(input.meals).length!==input.meals.length+1||Reflect.ownKeys(input.meals).some(key=>key!=='length'&&(typeof key!=='string'||!/^(?:0|[1-9]\d*)$/.test(key)||Number(key)>=input.meals.length)))throw new TypeError('Use at most eight trip meals.');
 const ids=new Set(),meals=[];
 for(const row of input.meals){
  record(row,['stopId','point','intent']);
  const point=boundPoint(row.stopId,row.point),intent=normalizeMealIntent(row.intent);
  if(ids.has(row.stopId))throw new TypeError('Duplicate trip meal ID.');
  ids.add(row.stopId);meals.push({stopId:row.stopId,point,intent});
 }
 return input.version===2?{version:2,meals,stayDining:rawStayDining(input.stayDining)}:{version:1,meals};
}


function rawStayDining(input){
 if(!Array.isArray(input)||input.length>2||Reflect.ownKeys(input).length!==input.length+1)throw new TypeError('Use at most two dining hosts.');
 const ids=new Set(),hosts=new Set();let count=0;
 return input.map(host=>{
  record(host,['hostStopId','hostPoint','checkin','checkout','restStartLocal','restMinutes','events']);
  const hostPoint=boundPoint(host.hostStopId,host.hostPoint),checkin=localDate(host.checkin),checkout=localDate(host.checkout);
  if(hosts.has(host.hostStopId)||!Number.isSafeInteger(host.restMinutes)||host.restMinutes<0||host.restMinutes>1440||checkout<=checkin||typeof host.restStartLocal!=='string'||!/^20\d{2}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(host.restStartLocal)||!Array.isArray(host.events)||!host.events.length||Reflect.ownKeys(host.events).length!==host.events.length+1)throw new TypeError('Review exact dining host and rest.');
  hosts.add(host.hostStopId);
  const events=host.events.map(event=>{
   record(event,['id','point','intent','mealStartLocal','outboundMinutes','returnMinutes','accessBasis','source']);
   const point=boundPoint(event.id,event.point),intent=normalizeMealIntent(event.intent);
   if(ids.has(event.id)||++count>6||event.accessBasis!=='traveller-reviewed-walk'||![event.outboundMinutes,event.returnMinutes].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=180)||typeof event.mealStartLocal!=='string'||!/^20\d{2}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.mealStartLocal)||event.mealStartLocal.slice(0,10)!==intent.localDate||intent.localDate<checkin||intent.localDate>=checkout)throw new TypeError('Review dining time and walking minutes.');
   record(event.source,['areaToken','venueId','providerIdentity',...(Object.hasOwn(event.source??{},'phone')?['phone']:[]),...(Object.hasOwn(event.source??{},'sourceUrl')?['sourceUrl']:[])]);if(Object.hasOwn(event.source,'phone')&&event.source.phone!==null&&(typeof event.source.phone!=='string'||!/^\+[1-9]\d{6,14}$/.test(event.source.phone)))throw new TypeError('Invalid restaurant phone.');if(Object.hasOwn(event.source,'sourceUrl')&&(typeof event.source.sourceUrl!=='string'||!/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/[1-9]\d*$/.test(event.source.sourceUrl)))throw new TypeError('Invalid restaurant source.');
   if(event.source.areaToken!==null&&(typeof event.source.areaToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(event.source.areaToken))||typeof event.source.venueId!=='string'||!event.source.venueId.trim()||event.source.venueId.length>200||typeof event.source.providerIdentity!=='string'||!/^\["(?:node|way|relation)",[1-9]\d*\]$/.test(event.source.providerIdentity))throw new TypeError('Retain exact sourced restaurant identity.');
   for(const local of [event.mealStartLocal,host.restStartLocal])if(resolveScheduleLocal(local,intent.timeZone).status!=='ready')throw new TypeError('Use an unambiguous dining/rest clock.');
   ids.add(event.id);return {id:event.id,point,intent,mealStartLocal:event.mealStartLocal,outboundMinutes:event.outboundMinutes,returnMinutes:event.returnMinutes,accessBasis:event.accessBasis,source:structuredClone(event.source)};
  });
  if(new Set(events.map(row=>row.intent.timeZone)).size!==1)throw new TypeError('Use the same host time zone.');
  return {hostStopId:host.hostStopId,hostPoint,checkin,checkout,restStartLocal:host.restStartLocal,restMinutes:host.restMinutes,events};
 });
}
export function tripMealCount(input){return (input?.meals?.length??0)+(input?.stayDining??[]).reduce((sum,host)=>sum+host.events.length,0);}
/** No car waypoints are introduced by walking outings, but every outing is a physical visit. */
export function tripPhysicalVisitCount(input,stops){return normalizeTripStops(stops).length+(input?.stayDining??[]).reduce((sum,host)=>sum+host.events.length,0);}
/** Exact solver projection. Source ownership is independently checked on the server. */
export function stayDiningTiming(host){
 const zone=host.events[0].intent.timeZone,rest=resolveScheduleLocal(host.restStartLocal,zone);
 return {version:1,restStartInstant:rest.instant,events:host.events.map(event=>{
  const start=resolveScheduleLocal(event.mealStartLocal,zone),from=resolveScheduleLocal(event.intent.localDate+'T'+event.intent.start,zone),to=resolveScheduleLocal(event.intent.localDate+'T'+event.intent.end,zone);
  if([start,from,to].some(row=>row.status!=='ready'))throw new TypeError('Use complete dining clocks.');
  return {id:event.id,startInstant:start.instant,endInstant:new Date(Date.parse(start.instant)+event.intent.minimumMinutes*60000).toISOString(),windowStartInstant:from.instant,windowEndInstant:to.instant,minimumSeconds:event.intent.minimumMinutes*60,outboundSeconds:event.outboundMinutes*60,returnSeconds:event.returnMinutes*60};
 })};
}

export function emptyTripMeals(){return {version:1,meals:[]};}
/** User purpose only; a window never proves food availability or venue suitability. */
export function normalizeMealIntent(input){
 record(input,['meal','localDate','timeZone','start','end','minimumMinutes']);
 if(!['lunch','dinner'].includes(input.meal)||!SCHEDULE_TIME_ZONES.includes(input.timeZone)||typeof input.start!=='string'||typeof input.end!=='string'||!CLOCK.test(input.start)||!CLOCK.test(input.end)||input.start>=input.end||!Number.isInteger(input.minimumMinutes)||input.minimumMinutes<15||input.minimumMinutes>180)throw new TypeError('Use a dated same-day meal window.');
 return {meal:input.meal,localDate:localDate(input.localDate),timeZone:input.timeZone,start:input.start,end:input.end,minimumMinutes:input.minimumMinutes};
}
function localClock(instant,date,timeZone){
 if(typeof instant!=='string'||!Number.isFinite(Date.parse(instant))||new Date(instant).toISOString()!==instant||!instant.endsWith(':00.000Z'))throw new TypeError('Invalid meal window instant.');
 const formatter=new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),parts=Object.fromEntries(formatter.formatToParts(Date.parse(instant)).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
 if(`${parts.year}-${parts.month}-${parts.day}`!==date)throw new TypeError('Meal window date does not match.');
 const clock=`${parts.hour}:${parts.minute}`,resolved=resolveScheduleLocal(`${date}T${clock}`,timeZone);
 if(resolved.status!=='ready'||resolved.instant!==instant)throw new TypeError('Meal window is not an unambiguous local time.');
 return clock;
}
/** Extract intent from an already-authorized search area; source tokens are not retained. */
export function mealIntentFromArea(area){
 if(!area||typeof area!=='object'||Array.isArray(area)||![Object.prototype,null].includes(Object.getPrototypeOf(area))||!SCHEDULE_TIME_ZONES.includes(area.timeZone))throw new TypeError('Invalid meal search area.');
 const date=localDate(area.localDate);
 if(area.id!==`${date}:${area.meal}`)throw new TypeError('Meal window ID does not match.');
 const start=localClock(area.windowStartInstant,date,area.timeZone),end=localClock(area.windowEndInstant,date,area.timeZone),intent=normalizeMealIntent({meal:area.meal,localDate:date,timeZone:area.timeZone,start,end,minimumMinutes:area.minimumMinutes});
 if(Date.parse(area.windowEndInstant)-Date.parse(area.windowStartInstant)<intent.minimumMinutes*60000)throw new TypeError('Meal duration does not fit its window.');
 return intent;
}
/** Exact private sidecar; points bind stable IDs to the reviewed break location. */
export function normalizeTripMeals(input,stops=[]){
 const normalized=normalizeTripStops(stops),result=rawMeals(input),byId=new Map(normalized.map(stop=>[stop.id,stop]));
 for(const row of result.meals){const stop=byId.get(row.stopId);if(!stop||stop.kind!=='break'||!samePoint(stop.point,row.point))throw new TypeError('Trip meal does not match its break point.');}
 for(const host of result.stayDining??[]){const stop=byId.get(host.hostStopId);if(!stop||stop.kind!=='stay'||!samePoint(stop.point,host.hostPoint)||stop.checkin!==host.checkin||stop.checkout!==host.checkout)throw new TypeError('Dining host changed; review access again.');}
 const eventIds=(result.stayDining??[]).flatMap(host=>host.events.map(event=>event.id));if(eventIds.some(id=>byId.has(id)||result.meals.some(meal=>meal.stopId===id)))throw new TypeError('Dining outing IDs must differ from car stop IDs.');
 if(tripPhysicalVisitCount(result,normalized)>8)throw new TypeError('At most eight physical visits.');
 return result;
}
/** Review multiple independently sourced restaurants without changing the car route. */
export function addStayDining(input,stops,hostStopId,{restStartLocal,restMinutes,events}){
 const normalized=normalizeTripStops(stops),previous=normalizeTripMeals(input,normalized),host=normalized.find(stop=>stop.id===hostStopId&&stop.kind==='stay');
 if(!host)throw new TypeError('Choose a retained hotel.');
 if(events.some(event=>event.source?.areaToken===null))throw new TypeError('Review a current restaurant source.');
 const entry={hostStopId,hostPoint:structuredClone(host.point),checkin:host.checkin,checkout:host.checkout,restStartLocal,restMinutes,events:structuredClone(events)};
 return normalizeTripMeals({version:2,meals:previous.meals,stayDining:[...(previous.stayDining??[]).filter(row=>row.hostStopId!==hostStopId),entry]},normalized);
}
/** Comparison requirements ignore venue identity, while retaining duplicate meal obligations. */
export function tripMealPolicy(input,stops=[]){
 const value=normalizeTripMeals(input??emptyTripMeals(),stops);return [...value.meals,...(value.stayDining??[]).flatMap(host=>host.events)].map(row=>row.intent).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
/** Validate before pruning; ID reuse at another point never transfers a meal purpose. */
export function mealsForStops(input,stops=[]){
 const normalized=normalizeTripStops(stops),result=rawMeals(input),byId=new Map(normalized.map(stop=>[stop.id,stop]));
 if(result.stayDining)result.stayDining=result.stayDining.filter(host=>{const stop=byId.get(host.hostStopId);return stop?.kind==='stay'&&samePoint(stop.point,host.hostPoint)&&stop.checkin===host.checkin&&stop.checkout===host.checkout;});
 result.meals=result.meals.filter(row=>{const stop=byId.get(row.stopId);return stop?.kind==='break'&&samePoint(stop.point,row.point);});
 return result;
}
export function addTripMeal(input,stops,stopId,intent){
 const normalized=normalizeTripStops(stops),result=normalizeTripMeals(input,normalized),stop=normalized.find(row=>row.id===stopId);
 if(!stop||stop.kind!=='break')throw new TypeError('Choose an existing break for the meal.');
 const row={stopId,point:stop.point,intent:normalizeMealIntent(intent)},index=result.meals.findIndex(item=>item.stopId===stopId);
 if(index<0)result.meals.push(row);else result.meals[index]=row;
 return normalizeTripMeals(result,normalized);
}

/** Full explicit break after sequential energy activity; never venue, cash or availability proof.
 * @param {any} route
 * @param {any} stops
 * @param {any} schedule
 * @param {any} meals
 * @param {{departureDate?:string|null,assessment?:any}} options
 */
export function assessTripMeals(route,stops,schedule,meals,{departureDate,assessment=null}={}){
 const normalized=normalizeTripStops(stops),bound=normalizeTripMeals(meals,normalized);
 let timetable;
 try{timetable=assessment===null?assessTripSchedule(route,normalized,schedule,{departureDate}):normalizeAssessedTripSchedule(assessment,route,normalized,schedule,{departureDate});}catch{timetable=assessTripSchedule(null,normalized,schedule,{departureDate});}
 let timings;
 try{timings=normalizeTripSchedule(schedule,normalized);}catch{timings=null;}
 const timingById=new Map((timings?.stops??[]).map(row=>[row.stopId,row])),clockById=new Map(timetable.rows.filter(row=>row.stopId!==null).map(row=>[row.stopId,row]));
 const rows=bound.meals.map(({stopId,intent})=>{
  const row={stopId,intent,status:'unknown',startInstant:null,endInstant:null,timingOnly:true},timing=timingById.get(stopId),clock=clockById.get(stopId);
  if(!['estimated','partial'].includes(timetable.status)||!timing||!clock?.arrivalInstant||Object.hasOwn(timing,'activitySeconds')&&timing.activitySeconds===null)return row;
  const start=Date.parse(clock.activityStartInstant??clock.arrivalInstant)+(timing.activitySeconds??0)*1000;
  if(!Number.isFinite(start))return row;
  row.startInstant=new Date(start).toISOString();
  if(timing.breakMinutes===null||clock.departureInstant===null)return row;
  const end=start+timing.breakMinutes*60000;
  if(!Number.isFinite(end)||new Date(end).toISOString()!==clock.departureInstant)return row;
  row.endInstant=clock.departureInstant;
  const from=resolveScheduleLocal(`${intent.localDate}T${intent.start}`,intent.timeZone),to=resolveScheduleLocal(`${intent.localDate}T${intent.end}`,intent.timeZone);
  if(from.status!=='ready'||to.status!=='ready')return row;
  row.status=timing.breakMinutes<intent.minimumMinutes?'too-short':start<Date.parse(from.instant)||end>Date.parse(to.instant)?'outside-window':'fits';
  return row;
 });
 for(const host of bound.stayDining??[]){
  const timing=timingById.get(host.hostStopId),clock=clockById.get(host.hostStopId),projection=stayDiningTiming(host);
  // The sidecar retains explicit uninterrupted rest; availability remains unverified.
  const result=assessStayDining({...projection,readyInstant:clock?.arrivalInstant?new Date(Date.parse(clock.activityStartInstant??clock.arrivalInstant)+(timing?.activitySeconds??0)*1000).toISOString():null,nextDepartureInstant:clock?.departureInstant,restSeconds:host.restMinutes*60});
  for(const event of host.events){const assessed=result.events.find(row=>row.id===event.id);rows.push({stopId:event.id,hostStopId:host.hostStopId,intent:event.intent,status:result.status==='fits'?'fits':result.status==='conflict'?'outside-window':'unknown',startInstant:assessed?.startInstant??null,endInstant:assessed?.endInstant??null,timingOnly:true,accessBasis:event.accessBasis,availability:'unknown'});}
 }
 return {timingOnly:true,rows};
}

/** Complete host/date/window shape is checked before any restaurant discovery. */
export function reviewStayDiningDeclarations(input,preview,stops){
 const windows=preview.windows.filter(row=>row.willQuery&&row.window.stopOptions.some(option=>option.kind==='stay'&&option.meetsMinimum));
 if(!windows.length)return new Map();
 if(!Array.isArray(input)||Reflect.ownKeys(input).length!==input.length+1||input.length>2)throw new TypeError('dining-declarations');
 const hosts=new Map(),normalized=normalizeTripStops(stops);
 for(const declaration of input){
  record(declaration,['hostStopId','hostPoint','checkin','checkout','restStartLocal','restMinutes','events']);
  if(hosts.has(declaration.hostStopId))throw new TypeError('dining-declarations');
  const host=normalized.find(stop=>stop.id===declaration.hostStopId&&stop.kind==='stay');
  if(!host||!samePoint(host.point,declaration.hostPoint)||host.checkin!==declaration.checkin||host.checkout!==declaration.checkout||!Number.isSafeInteger(declaration.restMinutes)||declaration.restMinutes<0||declaration.restMinutes>1440||!Array.isArray(declaration.events)||Reflect.ownKeys(declaration.events).length!==declaration.events.length+1||declaration.events.length>6)throw new TypeError('dining-declarations');
  const ids=new Set(),proposedEvents=[];let ready=null,next=null;for(const event of declaration.events){
   record(event,['windowId','mealStartLocal','outboundMinutes','returnMinutes']);
   const window=windows.find(row=>row.window.id===event.windowId&&row.window.stopOptions.some(option=>option.kind==='stay'&&option.stopId===host.id&&option.meetsMinimum));
   if(!window||ids.has(event.windowId)||![event.outboundMinutes,event.returnMinutes].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=180)||typeof event.mealStartLocal!=='string'||event.mealStartLocal.slice(0,10)!==window.window.localDate||resolveScheduleLocal(event.mealStartLocal,preview.timeZone).status!=='ready')throw new TypeError('dining-declarations');
   ids.add(event.windowId);
   const intent=mealIntentFromArea({id:window.window.id,meal:window.window.meal,localDate:window.window.localDate,timeZone:preview.timeZone,windowStartInstant:window.window.startInstant,windowEndInstant:window.window.endInstant,minimumMinutes:preview.minimumMinutes});
   const proposed={hostStopId:host.id,hostPoint:host.point,checkin:host.checkin,checkout:host.checkout,restStartLocal:declaration.restStartLocal,restMinutes:declaration.restMinutes,events:[{id:'preflight-dining',point:host.point,intent,mealStartLocal:event.mealStartLocal,outboundMinutes:event.outboundMinutes,returnMinutes:event.returnMinutes,accessBasis:'traveller-reviewed-walk',source:{areaToken:'p'.repeat(32),venueId:'osm-node-1',providerIdentity:'["node",1]'}}]};
   const validated=rawStayDining([proposed])[0],option=window.window.stopOptions.find(option=>option.kind==='stay'&&option.stopId===host.id);proposedEvents.push({...validated.events[0],id:'preflight-'+event.windowId});ready=option.startInstant;next=option.endInstant;
   if(assessStayDining({...stayDiningTiming(validated),readyInstant:option.startInstant,nextDepartureInstant:option.endInstant,restSeconds:declaration.restMinutes*60}).status!=='fits')throw new TypeError('dining-declarations');

  }
  const grouped=rawStayDining([{...declaration,events:proposedEvents}])[0];if(assessStayDining({...stayDiningTiming(grouped),readyInstant:ready,nextDepartureInstant:next,restSeconds:declaration.restMinutes*60}).status!=='fits')throw new TypeError('dining-declarations');
  hosts.set(host.id,structuredClone(declaration));
 }
 for(const window of windows){const host=window.window.stopOptions.find(option=>option.kind==='stay'&&option.meetsMinimum),declaration=hosts.get(host.stopId);if(!declaration?.events.some(event=>event.windowId===window.window.id))throw new TypeError('dining-declarations');}
 return hosts;
}

/** Retain public dining declarations while never persisting a live private area capability. */
export function tripMealsForStorage(input,stops){
 const normalized=normalizeTripMeals(input,stops);
 for(const host of normalized.stayDining??[])for(const event of host.events)event.source.areaToken=null;
 return normalized;
}
