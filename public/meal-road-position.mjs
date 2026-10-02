import {normalizeTripStops} from './trip-stops.mjs';
import {normalizeTripSchedule,assessTripSchedule} from './trip-schedule.mjs';
import {normalizeMealPreferences,assessMealAgenda} from './meal-agenda.mjs';
import {roadPositionAtLegTime} from '../shared/road-stops.mjs';

const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
export function normalizeMealRoadContext(input){
 if(!exact(input,['departureDate','schedule','stops','mealPreferences'])||typeof input.departureDate!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(input.departureDate)||!Number.isFinite(Date.parse(input.departureDate))||new Date(input.departureDate).toISOString().slice(0,10)!==input.departureDate)throw new TypeError('meal-context');
 const stops=normalizeTripStops(input.stops),schedule=normalizeTripSchedule(input.schedule,stops),mealPreferences=normalizeMealPreferences(input.mealPreferences);
 return {departureDate:input.departureDate,schedule,stops,mealPreferences};
}

/** A search position follows source step timing, never a venue entrance or traffic ETA. */
export function deriveMealRoadArea(route,raw,windowId){
 const context=normalizeMealRoadContext(raw),agenda=assessMealAgenda(route,context.stops,context.schedule,{departureDate:context.departureDate,preferences:context.mealPreferences});
 const window=agenda.windows.find(row=>row.id===windowId&&row.mode==='suggest');
 if(!window)return {status:'window-unavailable',area:null};
 const timetable=assessTripSchedule(route,context.stops,context.schedule,{departureDate:context.departureDate});
 if(!['estimated','partial'].includes(timetable.status))return {status:'window-unavailable',area:null};
 const minimumMinutes=context.mealPreferences.minimumMinutes,start=Date.parse(window.startInstant),end=Date.parse(window.endInstant),positions=[];
 let fittingInterval=false;
 for(const legIndex of window.roadLegIndices){
  const row=timetable.rows[legIndex],from=Date.parse(legIndex===0?timetable.departureInstant:timetable.rows[legIndex-1]?.departureInstant),to=Date.parse(row?.arrivalInstant);
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)continue;
  // Leave the requested meal duration inside its dated window. A source arrival
  // endpoint is not an invented on-road stop; use an earlier whole second.
  const earliest=Math.max(from,start),latest=Math.min(to-1000,end-minimumMinutes*60000);
  if(latest<earliest)continue;fittingInterval=true;
  const searchAt=Math.floor((earliest+latest)/2000)*1000,elapsedSeconds=(searchAt-from)/1000;
  const position=roadPositionAtLegTime(route,{legIndex,elapsedSeconds});if(!position)continue;
  positions.push({width:latest-earliest,searchAt,legIndex,elapsedSeconds,position});
 }
 if(!positions.length)return {status:fittingInterval?'position-unknown':'window-unavailable',area:null};
 positions.sort((a,b)=>b.width-a.width||a.searchAt-b.searchAt||a.legIndex-b.legIndex);const selected=positions[0];
 return {status:'ready',area:{id:window.id,meal:window.meal,localDate:window.localDate,timeZone:window.timeZone??timetable.timeZone,windowStartInstant:window.startInstant,windowEndInstant:window.endInstant,searchInstant:new Date(selected.searchAt).toISOString(),minimumMinutes,legIndex:selected.legIndex,elapsedSeconds:selected.elapsedSeconds,planningBasis:'provider-step-time',approximate:true,entranceVerified:false,point:{label:`${window.meal==='lunch'?'Lunch':'Dinner'} search area · ${window.localDate}`,coordinates:selected.position.coordinates.slice()}}};
}
