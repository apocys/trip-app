import {normalizeTripStops} from './trip-stops.mjs';
import {assessTripSchedule,normalizeTripSchedule,normalizeAssessedTripSchedule,resolveScheduleLocal} from './trip-schedule.mjs';

const MEALS = ['lunch','dinner'];
const DAY_LIMIT = 30;
const DAY_MS = 86400000;
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function record(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype,null].includes(Object.getPrototypeOf(value))) throw new TypeError('Invalid meal preferences.');
  const keys = Reflect.ownKeys(value);
  if (keys.length !== fields.length || keys.some(key=>typeof key!=='string'||!fields.includes(key))) throw new TypeError('Invalid meal preference fields.');
}

/** Editable daily assumptions; these times do not establish a venue's opening hours. */
export function defaultMealPreferences() {
  return {version:1,minimumMinutes:30,lunch:{mode:'suggest',start:'12:00',end:'14:00'},dinner:{mode:'suggest',start:'19:00',end:'21:00'}};
}

/** @returns {ReturnType<typeof defaultMealPreferences>} */
export function normalizeMealPreferences(input) {
  record(input,['version','minimumMinutes','lunch','dinner']);
  if (input.version!==1 || !Number.isInteger(input.minimumMinutes) || input.minimumMinutes<15 || input.minimumMinutes>180) throw new TypeError('Invalid meal duration.');
  const result = {version:1,minimumMinutes:input.minimumMinutes};
  for (const meal of MEALS) {
    const row = input[meal];
    record(row,['mode','start','end']);
    if (!['suggest','packed','skip'].includes(row.mode) || typeof row.start!=='string' || typeof row.end!=='string' || !CLOCK.test(row.start) || !CLOCK.test(row.end) || row.end<=row.start) throw new TypeError('Use a same-day meal window.');
    result[meal]={mode:row.mode,start:row.start,end:row.end};
  }
  // Both validated meal rows are populated by the bounded loop above.
  return /** @type {ReturnType<typeof defaultMealPreferences>} */ (result);
}

function localDate(instant, formatter) {
  const parts=Object.fromEntries(formatter.formatToParts(instant).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function nextDate(date) {
  return new Date(Date.parse(`${date}T00:00:00.000Z`)+DAY_MS).toISOString().slice(0,10);
}
function overlap(start,end,interval) {
  const from=Math.max(start,interval.start),to=Math.min(end,interval.end);
  return to>from?{start:from,end:to}:null;
}
const instant=value=>new Date(value).toISOString();

/**
 * Timing opportunities only, from the exact ordered timetable and explicit breaks.
 * The caller establishes source provenance/freshness. No inferred road position,
 * venue availability, stop insertion, meal cost, charging overlap or safe rest.
 * Conflicts suppress the agenda; missing timing exposes only the known prefix.
 * @param {any} route
 * @param {any} stops
 * @param {any} schedule
 * @param {{departureDate?:string|null,preferences?:any,assessment?:any}} options
 */
export function assessMealAgenda(route, stops, schedule, {departureDate,preferences=defaultMealPreferences(),assessment=null}={}) {
  const base={status:'unknown',timeZone:null,timetableStatus:'unknown',timingOnly:true,issues:[],truncated:false,windows:[]};
  let prefs;
  try { prefs=normalizeMealPreferences(preferences); } catch { return {...base,status:'invalid-preferences',issues:['invalid-preferences']}; }
  let timetable;
  try{timetable=assessment===null?assessTripSchedule(route,stops,schedule,{departureDate}):normalizeAssessedTripSchedule(assessment,route,stops,schedule,{departureDate});}catch{return base;}
  const result={...base,timeZone:timetable.timeZone,timetableStatus:timetable.status,issues:[...timetable.issues]};
  if (!['estimated','partial'].includes(timetable.status) || timetable.departureInstant===null) return result;
  let normalized,timings;
  try { normalized=normalizeTripStops(stops);timings=normalizeTripSchedule(schedule,normalized); } catch { return result; }
  const intervals=[];
  for (const [index,row] of timetable.rows.entries()) {
    const from=index===0?timetable.departureInstant:timetable.rows[index-1].departureInstant;
    if (from!==null && row.arrivalInstant!==null) {
      const start=Date.parse(from),end=Date.parse(row.arrivalInstant);
      if (end>start) intervals.push({kind:'road',legIndex:index,start,end});
    }
    const stop=normalized[index],timing=timings.stops[index];
    if(stop?.kind==='stay'&&row.arrivalInstant!==null&&row.departureInstant!==null&&row.issues.length===0){
      const start=Date.parse(row.activityStartInstant??row.arrivalInstant)+(timing.activitySeconds??0)*1000,end=Date.parse(row.departureInstant);
      if(end>start)intervals.push({kind:'stay',stopId:stop.id,start,end});
    }
    if (stop?.kind==='break' && row.arrivalInstant!==null && row.departureInstant!==null && row.issues.length===0 && timing.breakMinutes>0) {
      // Energy activity is sequential and unavailable to the meal: the declared
      // break is the final interval before departure, not the full stop dwell.
      const end=Date.parse(row.departureInstant),start=end-timing.breakMinutes*60000;
      if (start>=Date.parse(row.arrivalInstant)) intervals.push({kind:'break',stopId:stop.id,start,end});
    }
  }
  result.status=timetable.status;
  if (!intervals.length || MEALS.every(meal=>prefs[meal].mode==='skip')) return result;
  const formatter=new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn',{timeZone:timetable.timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
  // Enumerate road, break and retained hotel dwell with the same dated obligations.
  // Bound dates before local-clock resolution, including for a year-long leg.
  const dates=new Set();
  for (const interval of intervals) {
    const last=localDate(interval.end-1,formatter);
    for (let date=localDate(interval.start,formatter);date<=last;date=nextDate(date)) {
      if (!dates.has(date) && dates.size===DAY_LIMIT) { result.truncated=true;break; }
      dates.add(date);
    }
    if (result.truncated) break;
  }
  for (const date of [...dates].sort()) {
    for (const meal of MEALS) {
      const config=prefs[meal];
      if (config.mode==='skip') continue;
      const from=resolveScheduleLocal(`${date}T${config.start}`,timetable.timeZone),to=resolveScheduleLocal(`${date}T${config.end}`,timetable.timeZone);
      if (from.status!=='ready'||to.status!=='ready') {
        if (!result.issues.includes('invalid-window-time')) result.issues.push('invalid-window-time');
        result.status='partial';continue;
      }
      const start=Date.parse(from.instant),end=Date.parse(to.instant),roadLegIndices=[],stopOptions=[];
      for (const interval of intervals) {
        const shared=overlap(start,end,interval);
        if (!shared) continue;
        if (interval.kind==='road') roadLegIndices.push(interval.legIndex);
        else stopOptions.push({stopId:interval.stopId,kind:interval.kind,startInstant:instant(interval.start),endInstant:instant(interval.end),overlapStartInstant:instant(shared.start),overlapEndInstant:instant(shared.end),overlapSeconds:(shared.end-shared.start)/1000,meetsMinimum:shared.end-shared.start>=prefs.minimumMinutes*60000,timingOnly:true,foodAvailability:'unknown'});
      }
      if (!roadLegIndices.length && !stopOptions.length) continue;
      stopOptions.sort((a,b)=>b.overlapSeconds-a.overlapSeconds||a.overlapStartInstant.localeCompare(b.overlapStartInstant)||a.stopId.localeCompare(b.stopId));
      result.windows.push({id:`${date}:${meal}`,meal,localDate:date,mode:config.mode,startInstant:from.instant,endInstant:to.instant,timingOnly:true,roadLegIndices,stopOptions,recommendationStopId:config.mode==='suggest'?(stopOptions.find(option=>option.meetsMinimum)?.stopId??null):null});
    }
  }
  return result;
}
