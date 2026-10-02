import { normalizeTripStops } from './trip-stops.mjs';
import { assessDrivingStretches } from './driving-stretches.mjs';

export const SCHEDULE_TIME_ZONES = Object.freeze(['Europe/Paris', 'Europe/Madrid', 'Europe/London', 'UTC']);
const HORIZON_SECONDS = 366 * 86400;
const cache = new Map();
const formatters = new Map();

function record(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError('Invalid trip schedule.');
  const keys = Reflect.ownKeys(value);
  if (keys.length !== fields.length || keys.some(key => typeof key !== 'string' || !fields.includes(key))) throw new TypeError('Invalid trip schedule fields.');
}
function localParts(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const [year,month,day,hour,minute] = value.split(/[-T:]/).map(Number);
  if (year < 2020 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const epoch = Date.UTC(year,month-1,day,hour,minute);
  if (new Date(epoch).toISOString().slice(0,16) !== value) return null;
  return { year,month,day,hour,minute,epoch };
}
function rawSchedule(input) {
  record(input, ['version','timeZone','departureTime','stops']);
  if (input.version !== 1 || !SCHEDULE_TIME_ZONES.includes(input.timeZone) || input.departureTime !== null && (typeof input.departureTime !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.departureTime))) throw new TypeError('Invalid trip departure.');
  if (!Array.isArray(input.stops) || input.stops.length > 8 || Reflect.ownKeys(input.stops).length !== input.stops.length + 1) throw new TypeError('Invalid stop timings.');
  const ids = new Set();
  const stops = [];
  for (const row of input.stops) {
    const activity=Object.hasOwn(row??{},'activitySeconds');
    record(row, ['stopId','breakMinutes','nextDepartureLocal',...(activity?['activitySeconds']:[])]);
    if(activity&&row.activitySeconds!==null&&(!Number.isSafeInteger(row.activitySeconds)||row.activitySeconds<0||row.activitySeconds>31536000))throw new TypeError('Invalid stop activity.');
    if (typeof row.stopId !== 'string' || !row.stopId.trim() || row.stopId.length > 100 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(row.stopId) || ids.has(row.stopId)) throw new TypeError('Invalid stop timing ID.');
    if (row.breakMinutes !== null && (!Number.isInteger(row.breakMinutes) || row.breakMinutes < 0 || row.breakMinutes > 1440) || row.nextDepartureLocal !== null && !localParts(row.nextDepartureLocal) || row.breakMinutes !== null && row.nextDepartureLocal !== null) throw new TypeError('Invalid stop timing.');
    ids.add(row.stopId);
    stops.push({ stopId:row.stopId,breakMinutes:row.breakMinutes,nextDepartureLocal:row.nextDepartureLocal,...(activity?{activitySeconds:row.activitySeconds}:{}) });
  }
  return { version:1,timeZone:input.timeZone,departureTime:input.departureTime,stops };
}
/** User assumptions only; no inferred break duration or hotel departure.
 * @returns {{version:number,timeZone:string,departureTime:string|null,stops:Array<{stopId:string,breakMinutes:number|null,nextDepartureLocal:string|null,activitySeconds?:number|null}>}}
 */
export function emptyTripSchedule(stops = []) {
  return { version:1,timeZone:'Europe/Paris',departureTime:null,stops:normalizeTripStops(stops).map(stop=>({stopId:stop.id,breakMinutes:null,nextDepartureLocal:null})) };
}
/** Exact sidecar whitelist. Stop timing records never reach a route provider. */
export function normalizeTripSchedule(input, stops = []) {
  const normalized = normalizeTripStops(stops), schedule = rawSchedule(input);
  if (schedule.stops.length !== normalized.length) throw new TypeError('Trip timings must match stops.');
  const rows = new Map(schedule.stops.map(row=>[row.stopId,row]));
  schedule.stops = normalized.map(stop=>{
    const row = rows.get(stop.id);
    if (!row || stop.kind === 'break' && row.nextDepartureLocal !== null || stop.kind === 'stay' && row.breakMinutes !== null) throw new TypeError('Trip timing does not match stop kind.');
    return row;
  });
  return schedule;
}
/** Preserve same-ID assumptions while pruning removed stops and resetting changed kinds. */
export function scheduleForStops(input, stops = []) {
  const normalized = normalizeTripStops(stops), schedule = rawSchedule(input), rows = new Map(schedule.stops.map(row=>[row.stopId,row]));
  schedule.stops = normalized.map(stop=>({stopId:stop.id,breakMinutes:stop.kind==='break'?(rows.get(stop.id)?.breakMinutes??null):null,nextDepartureLocal:stop.kind==='stay'?(rows.get(stop.id)?.nextDepartureLocal??null):null,...(Object.hasOwn(rows.get(stop.id)??{},'activitySeconds')?{activitySeconds:rows.get(stop.id).activitySeconds}:{})}));
  return schedule;
}
/**
 * Supported modern pilot zones use whole-minute offsets. Exhaustive bounded
 * candidate round-trips reject both DST gaps and overlaps, without a system-zone
 * default or an implicit earlier/later choice. Gregorian dates span 2020–2100.
 */
export function resolveScheduleLocal(localDateTime, timeZone) {
  const invalid = { status:'invalid',instant:null }, parts = localParts(localDateTime);
  if (!parts || !SCHEDULE_TIME_ZONES.includes(timeZone)) return invalid;
  const key = `${timeZone}:${localDateTime}`;
  if (cache.has(key)) return { ...cache.get(key) };
  let formatter = formatters.get(timeZone);
  try {
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn', {timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
      formatters.set(timeZone, formatter);
    }
    const matches = [];
    for (let offset = -1440; offset <= 1440; offset++) {
      const instant = parts.epoch-offset*60000;
      const rendered = Object.fromEntries(formatter.formatToParts(instant).filter(part=>part.type!=='literal').map(part=>[part.type,Number(part.value)]));
      if (['year','month','day','hour','minute'].every(name=>rendered[name]===parts[name]) && rendered.second===0) matches.push(instant);
      if (matches.length > 1) break;
    }
    const result = matches.length===1?{status:'ready',instant:new Date(matches[0]).toISOString()}:matches.length?{status:'ambiguous',instant:null}:invalid;
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
    cache.set(key, result);
    return { ...result };
  } catch { return invalid; }
}
/**
 * Estimated road time plus explicit user stop assumptions, never verified rest,
 * traffic, venue time zones or check-in windows. Caller proves ordered provenance.
 * A missing/conflicting stop blocks every later clock, including known departures.
 * @param {any} route
 * @param {any} stops
 * @param {any} settings
 * @param {{departureDate?:string|null}} options
 */
export function assessTripSchedule(route, stops, settings, {departureDate} = {}) {
  const base = {status:'unknown',timeZone:SCHEDULE_TIME_ZONES.includes(settings?.timeZone)?settings.timeZone:null,departureInstant:null,destinationInstant:null,drivingSeconds:null,elapsedSeconds:null,rows:[],issues:['source-unknown']};
  let normalized, schedule;
  try { normalized=normalizeTripStops(stops);schedule=normalizeTripSchedule(settings,normalized); } catch { return {...base,issues:['local-time-invalid']}; }
  const assessed = assessDrivingStretches(route, normalized);
  if (assessed.status !== 'estimated') return base;
  const drivingSeconds = assessed.stretches.reduce((sum,row)=>sum+row.durationSeconds,0);
  if (!Number.isFinite(drivingSeconds) || drivingSeconds > HORIZON_SECONDS) return base;
  const result = {...base,timeZone:schedule.timeZone,drivingSeconds,rows:[],issues:[]};
  const issues = new Set(); let blocked=false, conflicting=false, start=null, current=null;
  const add = (code, row=null) => {
    issues.add(code);if(row&&!row.issues.includes(code))row.issues.push(code);
    if (!['departure-missing','break-missing','next-departure-missing','activity-missing'].includes(code)) conflicting=true;
    blocked=true;
  };
  const resolve = (local,row=null) => {
    const resolved=resolveScheduleLocal(local,schedule.timeZone);
    if (resolved.status!=='ready') {add(resolved.status==='ambiguous'?'local-time-ambiguous':'local-time-invalid',row);return null;}
    return Date.parse(resolved.instant);
  };
  if (schedule.departureTime===null) add('departure-missing');
  else { start=resolve(`${departureDate}T${schedule.departureTime}`);current=start;result.departureInstant=start===null?null:new Date(start).toISOString(); }
  for (let index=0;index<assessed.stretches.length;index++) {
    const stop=normalized[index], timing=schedule.stops[index], row={stopId:stop?.id??null,arrivalInstant:null,departureInstant:null,issues:[]};
    if (!blocked && current!==null) {
      current+=assessed.stretches[index].durationSeconds*1000;
      if (!Number.isFinite(current) || start===null || current-start>HORIZON_SECONDS*1000) return {...base,timeZone:schedule.timeZone};
      row.arrivalInstant=new Date(current).toISOString();
    }
    if(stop&&Object.hasOwn(timing,'activitySeconds')){
      if(timing.activitySeconds===null)add('activity-missing',row);
      else if(!blocked&&current!==null){current+=timing.activitySeconds*1000;if(start===null||current-start>HORIZON_SECONDS*1000)return {...base,timeZone:schedule.timeZone};}
    }
    if (stop?.kind==='break') {
      if (timing.breakMinutes===null) add('break-missing',row);
      else if (!blocked && current!==null) {
        current+=timing.breakMinutes*60000;
        if (start===null || current-start>HORIZON_SECONDS*1000) return {...base,timeZone:schedule.timeZone};
        row.departureInstant=new Date(current).toISOString();
      }
    } else if (stop?.kind==='stay') {
      if (row.arrivalInstant!==null && stop.checkin!==null) {
        const dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn',{timeZone:schedule.timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(Date.parse(row.arrivalInstant)).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
        if (`${dateParts.year}-${dateParts.month}-${dateParts.day}`!==stop.checkin) add('date-conflict',row);
      }
      if (timing.nextDepartureLocal===null) add('next-departure-missing',row);
      else {
        const next=resolve(timing.nextDepartureLocal,row);
        if (next!==null && current!==null && row.arrivalInstant!==null && (next<current||next<=Date.parse(row.arrivalInstant))) add('departure-before-arrival',row);
        if (stop.checkout!==null && timing.nextDepartureLocal.slice(0,10)!==stop.checkout) add('date-conflict',row);
        if (!blocked && next!==null) {
          if (start===null || next-start>HORIZON_SECONDS*1000) return {...base,timeZone:schedule.timeZone};
          current=next;row.departureInstant=new Date(next).toISOString();
        }
      }
    } else if (!stop && row.arrivalInstant!==null) result.destinationInstant=row.arrivalInstant;
    result.rows.push(row);
  }
  result.issues=[...issues];result.status=conflicting?'conflict':blocked?'partial':'estimated';
  if (result.destinationInstant!==null && start!==null) result.elapsedSeconds=(Date.parse(result.destinationInstant)-start)/1000;
  return result;
}
