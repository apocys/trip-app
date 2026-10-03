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
 record(input,['version','meals']);
 if(input.version!==1||!Array.isArray(input.meals)||input.meals.length>8||Reflect.ownKeys(input.meals).length!==input.meals.length+1||Reflect.ownKeys(input.meals).some(key=>key!=='length'&&(typeof key!=='string'||!/^(?:0|[1-9]\d*)$/.test(key)||Number(key)>=input.meals.length)))throw new TypeError('Use at most eight trip meals.');
 const ids=new Set(),meals=[];
 for(const row of input.meals){
  record(row,['stopId','point','intent']);
  const point=boundPoint(row.stopId,row.point),intent=normalizeMealIntent(row.intent);
  if(ids.has(row.stopId))throw new TypeError('Duplicate trip meal ID.');
  ids.add(row.stopId);meals.push({stopId:row.stopId,point,intent});
 }
 return {version:1,meals};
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
 return result;
}
/** Comparison requirements ignore venue identity, while retaining duplicate meal obligations. */
export function tripMealPolicy(input,stops=[]){
 return normalizeTripMeals(input??emptyTripMeals(),stops).meals.map(row=>row.intent).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
/** Validate before pruning; ID reuse at another point never transfers a meal purpose. */
export function mealsForStops(input,stops=[]){
 const normalized=normalizeTripStops(stops),result=rawMeals(input),byId=new Map(normalized.map(stop=>[stop.id,stop]));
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
 return {timingOnly:true,rows};
}
