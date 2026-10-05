import {freshMemoryRoad,validPoint} from './locations.mjs';
import {assessDrivingStretches} from './driving-stretches.mjs';
import {normalizeTripStops} from './trip-stops.mjs';
import {normalizeTripSchedule,assessTripSchedule,normalizeAssessedTripSchedule,tripRoadTimingBasis} from './trip-schedule.mjs';
import {normalizeTripMeals,emptyTripMeals,stayDiningTiming} from './trip-meals.mjs';

export function timelineLocalDate(instant,timeZone){
 if(!instant||!Number.isFinite(Date.parse(instant)))return null;
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(instant));
 return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');
}
/** Presentation of the chosen trip only. No booking, prices, supplier requests or mutation.
 * A retained timetable is revalidated against the chosen road and declared timing.
 * Its additional admission proof is owned by the schedule controller in memory. */
export function projectTripTimeline({snapshot,stops,schedule,assessment=null,meals=emptyTripMeals(),energyDraft=null,vehicleKind,origin=snapshot?.origin,destination=snapshot?.destination,departureDate,now=Date.now(),online=true}){
 const list=normalizeTripStops(stops),settings=normalizeTripSchedule(schedule,list);
 const fresh=online===true&&freshMemoryRoad(snapshot,list,{now});
 const route=fresh?snapshot.result.routes.find(row=>row.id===snapshot.selectedRouteId):null;
 let stretches=fresh?assessDrivingStretches(route,list).stretches:[];
 let timetable=fresh?assessTripSchedule(route,list,settings,{departureDate}):null;
 if(fresh&&assessment?.provenance==='assessed'&&Number.isSafeInteger(assessment.expiresAt)&&assessment.expiresAt>now){
  try{timetable=normalizeAssessedTripSchedule(assessment.timetable,route,list,settings,{departureDate});if(route.legs?.length===list.length+1)stretches=route.legs;}catch{/* Use declared clocks, never detached admission. */}
 }
 let notes;try{notes=normalizeTripMeals(meals,list);}catch{notes=emptyTripMeals();}
 const rows=[],timeZone=settings.timeZone;
 const append=row=>rows.push({...row,date:timelineLocalDate(row.instant,timeZone)});
 const address=point=>validPoint(point)?point.label:null;
 if(address(origin))append({type:'origin',key:'origin',label:address(origin),instant:timetable?.departureInstant??null});
 let previous=timetable?.departureInstant??null;
 for(let index=0;index<=list.length;index++){
  const stop=list[index],clock=timetable?.rows[index],leg=stretches[index];
  if(leg&&Number.isFinite(leg.durationSeconds)&&leg.durationSeconds>=0&&Number.isFinite(leg.distanceMeters)&&leg.distanceMeters>=0)append({type:'drive',key:`leg:${index}`,instant:previous,durationSeconds:leg.durationSeconds,distanceMeters:leg.distanceMeters});
  if(!stop){if(address(destination))append({type:'destination',key:'destination',label:address(destination),instant:clock?.arrivalInstant??null});break;}
  const timing=settings.stops[index],meal=notes.meals.find(row=>row.stopId===stop.id)?.intent?.meal??null;
  const energyRows=energyDraft?.joint===true&&Array.isArray(energyDraft.stops)?energyDraft.stops.filter(row=>row.id===stop.id):[];
  const energy=energyRows.length===1?energyRows[0]:null;
  const energyKind=energy?.pointIdentity===JSON.stringify(stop.point)&&energy.stopKind===stop.kind&&energy.required===true&&energy.offers?.length===1&&['ev','petrol','diesel','hybrid'].includes(vehicleKind)?vehicleKind==='ev'?'charging':'fuel':null;
  append({type:'stop',key:`stop:${stop.id}`,stopId:stop.id,label:stop.point.label,kind:stop.kind,meal,energyKind,reservation:stop.reservation,checkin:stop.checkin,checkout:stop.checkout,instant:clock?.arrivalInstant??null,departureInstant:clock?.departureInstant??null,activityStartInstant:clock?.activityStartInstant??null,waitingSeconds:clock?.waitingSeconds??0,breakMinutes:timing.breakMinutes,activitySeconds:timing.activitySeconds??null});
  const dining=notes.stayDining?.find(host=>host.hostStopId===stop.id);if(dining){const projected=stayDiningTiming(dining);for(const event of dining.events){const time=projected.events.find(row=>row.id===event.id);append({type:'dining',key:'dining:'+event.id,hostStopId:stop.id,label:event.point.label,meal:event.intent.meal,instant:time.startInstant,endInstant:time.endInstant,hostPoint:dining.hostPoint,point:event.point,outboundMinutes:event.outboundMinutes,returnMinutes:event.returnMinutes,phone:event.source.phone??null,sourceUrl:event.source.sourceUrl??null});}}
  previous=clock?.departureInstant??null;
  if(stop.kind==='stay'&&previous&&timelineLocalDate(previous,timeZone)!==timelineLocalDate(clock.arrivalInstant,timeZone))append({type:'resume',key:`resume:${stop.id}`,stopId:stop.id,label:stop.point.label,instant:previous});
 }
 const days=[];for(const row of rows){let day=days.at(-1);if(!day||day.date!==row.date){day={date:row.date,rows:[]};days.push(day);}day.rows.push(row);}
 return {timingBasis:fresh?tripRoadTimingBasis(snapshot):'unknown',roadObservedAt:fresh?snapshot.result.fetchedAt:null,source:fresh?'estimated':snapshot?.historical?'historical':'needs-road',timeZone,expiresAt:fresh?Math.min(Date.parse(snapshot.result.quoteExpiresAt),Date.parse(snapshot.result.fetchedAt)+900000,assessment?.provenance==='assessed'&&Number.isSafeInteger(assessment.expiresAt)&&assessment.expiresAt>now?assessment.expiresAt:Infinity):null,status:timetable?.status??'unknown',days};
}
