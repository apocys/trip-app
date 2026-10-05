import {normalizeTripStops} from './trip-stops.mjs';
import {normalizeTripSchedule,assessTripSchedule} from './trip-schedule.mjs';
import {normalizeMealPreferences,assessMealAgenda} from './meal-agenda.mjs';
import {roadPositionAtLegTime} from '../shared/road-stops.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
export function normalizeMealRoadContext(input){
 if(!exact(input,['departureDate','schedule','stops','mealPreferences'])||typeof input.departureDate!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(input.departureDate)||!Number.isFinite(Date.parse(input.departureDate))||new Date(input.departureDate).toISOString().slice(0,10)!==input.departureDate)throw new TypeError('meal-context');
 const stops=normalizeTripStops(input.stops),schedule=normalizeTripSchedule(input.schedule,stops),mealPreferences=normalizeMealPreferences(input.mealPreferences);
 return {departureDate:input.departureDate,schedule,stops,mealPreferences};
}

function hotelArea(context,timetable,window){
 const option=window.stopOptions.find(row=>row.kind==='stay'&&row.meetsMinimum);
 if(!option)return null;
 const stop=context.stops.find(row=>row.id===option.stopId);
 return {id:window.id,meal:window.meal,localDate:window.localDate,timeZone:timetable.timeZone,windowStartInstant:window.startInstant,windowEndInstant:window.endInstant,searchInstant:option.overlapStartInstant,minimumMinutes:context.mealPreferences.minimumMinutes,planningBasis:'hotel-stay-proximity',approximate:true,entranceVerified:false,hostStopId:stop.id,hostPoint:structuredClone(stop.point),checkin:stop.checkin,checkout:stop.checkout,point:{label:stop.point.label,coordinates:stop.point.coordinates.slice()}};
}
/** A search position follows source step timing, never a venue entrance or traffic ETA. */
export function deriveMealRoadArea(route,raw,windowId){
 const context=normalizeMealRoadContext(raw),agenda=assessMealAgenda(route,context.stops,context.schedule,{departureDate:context.departureDate,preferences:context.mealPreferences});
 const window=agenda.windows.find(row=>row.id===windowId&&row.mode==='suggest');
 if(!window)return {status:'window-unavailable',area:null};
 const timetable=assessTripSchedule(route,context.stops,context.schedule,{departureDate:context.departureDate});
 if(!['estimated','partial'].includes(timetable.status))return {status:'window-unavailable',area:null};
 const stay=hotelArea(context,timetable,window);if(stay)return {status:'ready',area:stay};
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

/** At most three approximate samples over known usable driving intervals.
 * Sampling stays limited even when the timetable is fully estimated. Unknown
 * stop timing limits the known prefix; invalid guidance fails the whole search.
 */
export function deriveMealRoadAreas(route,raw,windowId){
 const context=normalizeMealRoadContext(raw),timetable=assessTripSchedule(route,context.stops,context.schedule,{departureDate:context.departureDate});
 const base={coverage:'limited',timetableStatus:timetable.status,areas:[]},agenda=assessMealAgenda(route,context.stops,context.schedule,{departureDate:context.departureDate,preferences:context.mealPreferences}),window=agenda.windows.find(row=>row.id===windowId&&row.mode==='suggest');
 if(!window||!['estimated','partial'].includes(timetable.status))return {...base,status:'window-unavailable'};
 const stay=hotelArea(context,timetable,window);if(stay)return {...base,status:'ready',areas:[{...stay,sample:'hotel',samples:['hotel']}]};
 const minimumMinutes=context.mealPreferences.minimumMinutes,start=Date.parse(window.startInstant),end=Date.parse(window.endInstant),intervals=[];
 for(const legIndex of window.roadLegIndices){
  const from=Date.parse(legIndex===0?timetable.departureInstant:timetable.rows[legIndex-1]?.departureInstant),to=Date.parse(timetable.rows[legIndex]?.arrivalInstant);
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)continue;
  // Only interior whole seconds may become a search sample. The requested meal
  // still fits its dated window; stop dwell and hotel gaps are never sampled.
  const earliest=Math.max(from+1000,start),latest=Math.min(to-1000,end-minimumMinutes*60000);
  if(latest<earliest)continue;
  const middle=Math.floor((earliest+latest)/2000)*1000;
  if(!roadPositionAtLegTime(route,{legIndex,elapsedSeconds:(middle-from)/1000}))return {...base,status:'position-unknown'};
  intervals.push({legIndex,from,earliest,latest,width:latest-earliest});
 }
 if(!intervals.length)return {...base,status:'window-unavailable'};
 intervals.sort((a,b)=>a.earliest-b.earliest||a.legIndex-b.legIndex);
 let remaining=intervals.reduce((sum,row)=>sum+row.width,0)/2,middleInterval=intervals[0],middleAt=middleInterval.earliest;
 for(const interval of intervals){
  if(remaining<=interval.width){middleInterval=interval;middleAt=Math.floor((interval.earliest+remaining)/1000)*1000;break;}
  remaining-=interval.width;
 }
 const first=intervals[0],last=intervals.at(-1),samples=[{sample:'middle',interval:middleInterval,searchAt:middleAt},{sample:'early',interval:first,searchAt:first.earliest},{sample:'late',interval:last,searchAt:last.latest}],areas=[];
 for(const {sample,interval,searchAt} of samples){
  const elapsedSeconds=(searchAt-interval.from)/1000,position=roadPositionAtLegTime(route,{legIndex:interval.legIndex,elapsedSeconds});
  if(!position)return {...base,status:'position-unknown'};
  const coordinates=position.coordinates.slice(),coincident=areas.find(area=>angle(vector(area.point.coordinates),vector(coordinates))*R<=5);
  if(coincident){coincident.samples.push(sample);continue;}
  areas.push({id:window.id,meal:window.meal,localDate:window.localDate,timeZone:window.timeZone??timetable.timeZone,windowStartInstant:window.startInstant,windowEndInstant:window.endInstant,searchInstant:new Date(searchAt).toISOString(),minimumMinutes,legIndex:interval.legIndex,elapsedSeconds,planningBasis:'provider-step-time',approximate:true,entranceVerified:false,point:{label:`${window.meal==='lunch'?'Lunch':'Dinner'} search area · ${window.localDate}`,coordinates},sample,samples:[sample]});
 }
 return {...base,status:'ready',areas};
}
