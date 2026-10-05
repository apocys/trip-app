import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {RequestError} from '../shared/planner.mjs';
import {pause} from './fuel-detours.mjs';
import {createMealTimetableSearch,createMealCompositionAdmission,mealLaneBusy,mealFallbackDelay,trackMealQuery} from './meal-timetable.mjs';

const sharedLane={active:false};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const good=row=>['ready','no-data'].includes(row.status);
/** One explicit bounded search; provider concurrency/cache/daily quotas stay shared. */
export function createMealCorridorService({mealService,provider,now=()=>Date.now(),wallNow=()=>Date.now(),wait=pause,lane=sharedLane,timeoutMs=25000}){
 async function search(raw,{signal=/** @type {AbortSignal|null} */(null),check=/** @type {(()=>void)|null} */(null),...options}={}){
  if(!exact(raw,['quoteToken','routeId','windowId','context','radiusMeters'])||![500,1000,2000].includes(raw.radiusMeters))throw new RequestError('Choose a current dated meal window and search radius.',[],'INVALID_PROVIDER_REQUEST');
  if(signal?.aborted&&signal.reason instanceof PlanningLimitError)throw signal.reason;if(signal?.aborted)return {status:'cancelled',results:[],areas:[]};checkRequest({...options,signal,check});
  if(mealLaneBusy(lane))return {status:'busy',results:[],areas:[]};
  const {radiusMeters,...input}=raw,derived=mealService.corridorAreas(input),{status:areaStatus,...bound}=derived;
  const reportedSpacing=provider.capabilities?.().minimumIntervalMs,spacing=Number.isFinite(reportedSpacing)?Math.max(2000,reportedSpacing):2000;
  const base={...bound,scope:'meal-window-corridor',radiusMeters,results:[],counts:{planned:derived.areas.length,queried:0,completed:0},completed:false};
  if(areaStatus!=='ready')return {...base,status:areaStatus};
  let expiry=Date.parse(base.expiresAt);const active=new AbortController();let reason='',queries=0,timer;
  const cancel=()=>{reason='cancelled';active.abort(signal?.reason);};signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  const cap=Number.isFinite(timeoutMs)?Math.max(1,Math.min(25000,timeoutMs)):25000;
  const hardDeadline=wallNow()+cap;
  function arm(){clearTimeout(timer);timer=setTimeout(()=>{reason=expiry<=now()?'expired':'deadline';active.abort();},Math.max(1,Math.min(hardDeadline-wallNow(),expiry-now())));}
  arm();lane.active=true;
  const workSignal=signal?AbortSignal.any([signal,active.signal]):active.signal;
  const current=()=>!workSignal.aborted&&expiry>now()&&wallNow()<hardDeadline;
  const terminal=()=>{if(signal?.aborted&&signal.reason instanceof PlanningLimitError)throw signal.reason;return {status:reason||(expiry<=now()?'expired':wallNow()>=hardDeadline?'deadline':'expired'),areas:[],results:[],counts:{planned:base.areas.length,queried:queries,completed:0},completed:false};};
  const stopped=area=>({scope:'meal-road-area',radiusMeters,road:structuredClone(base.road),context:structuredClone(base.context),area:structuredClone(area),status:'not-searched',candidates:[],fetchedAt:null,expiresAt:null});
  async function query(area){
   if(!current())return null;
   const selector={mealAreaToken:area.token,radiusMeters};
   const hint=()=>typeof mealService.areaWorkHint==='function'?mealService.areaWorkHint(selector):null;
   let known=false;
   while(current()){
    const work=hint();known=Boolean(work&&['cache','join','cold','disabled','busy'].includes(work.kind));
    // Cached rows and existing shared work need no supplier padding. A busy
    // physical drainer has no promised start time and remains provider-guarded.
    const delay=known?['cold','busy'].includes(work.kind)&&Number.isFinite(work.nextAdmissionDelayMs)?work.nextAdmissionDelayMs:0:mealFallbackDelay(lane,wallNow(),spacing);
    if(delay<=0)break;await wait(delay,workSignal);
   }
   if(!current())return null;
   queries++;
   const checkpoint=()=>{checkRequest({...options,signal:workSignal,check});if(!current())throw new RequestError('The meal search expired.',[],'INVALID_PROVIDER_REQUEST');};
   checkpoint();
   const promise=trackMealQuery(lane,mealService.search(selector,{...options,signal:workSignal,check:checkpoint}),wallNow,!known);
   let aborted;const stop=new Promise(resolve=>{aborted=()=>resolve(null);workSignal.addEventListener('abort',aborted,{once:true});if(workSignal.aborted)aborted();});
   try{return await Promise.race([promise,stop]);}finally{workSignal.removeEventListener('abort',aborted);}
  }
  try{
   const results=[];let stop=false;
   for(const area of base.areas){
    if(!current())return terminal();
    if(stop){results.push(stopped(area));continue;}
    let row;try{row=await query(area);}catch(error){if(error instanceof PlanningLimitError)throw error;if(!current())return terminal();checkRequest({...options,signal:workSignal,check});row={...stopped(area),status:'unavailable'};}
    if(!row||!current()||row.status==='expired')return terminal();
    results.push(row);if(good(row)){expiry=Math.min(expiry,Date.parse(row.expiresAt));if(!Number.isFinite(expiry)||!current())return terminal();arm();}
    if(['disabled','budget-exhausted'].includes(row.status))stop=true;
   }
   if(!current())return terminal();checkRequest({...options,signal:workSignal,check});
   const completed=results.filter(good).length,hasChoices=results.some(row=>good(row)&&row.candidates.length),all=completed===base.areas.length;
   const sourceExpiry=Math.min(expiry,...results.filter(good).map(row=>Date.parse(row.expiresAt)));
   if(!Number.isFinite(sourceExpiry)||sourceExpiry<=now())return terminal();
   const status=all?(hasChoices?'ready':'no-data'):completed?'partial':results[0]?.status??'unavailable';
   return {...base,status,results,expiresAt:new Date(sourceExpiry).toISOString(),counts:{planned:base.areas.length,queried:queries,completed},completed:all};
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);lane.active=false;}
 }
 return {search,admit:createMealCompositionAdmission({mealService,provider,now,wallNow,lane,timeoutMs}),batch:createMealTimetableSearch({mealService,provider,now,wallNow,wait,lane,timeoutMs})};
}
