import {PLANNING_FAILURE_CODES} from './planner-response.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {mealRoadContext,mealCorridorReplyValid} from './meal-road-search.mjs';
import {normalizeMealRoadContext,deriveMealRoadAreas} from './meal-road-position.mjs';
import {assessMealAgenda} from './meal-agenda.mjs';
import {emptyTripMeals,normalizeTripMeals,assessTripMeals,tripPhysicalVisitCount} from './trip-meals.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

// Per complete dated agenda and per bounded Easy candidate composition.
export const MAX_MEAL_SOURCE_WINDOWS=6;
export const EASY_MEAL_CORRIDOR_LIMIT=MAX_MEAL_SOURCE_WINDOWS*3;
export const EASY_EV_MEAL_CORRIDOR_LIMIT=MAX_MEAL_SOURCE_WINDOWS*7;

const clone=structuredClone,key=value=>JSON.stringify(value),fail=code=>{throw new TypeError(code);};
const same=(a,b)=>key(a)===key(b);
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=value=>Array.isArray(value)&&value.length<=MAX_MEAL_SOURCE_WINDOWS&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_row,index)=>Object.hasOwn(value,index)).every(Boolean);
const batchKeys=['scope','road','context','radiusMeters','windowIds','results','expiresAt','counts','completed','status'];
function mealBatchManifestValid(reply,context,windowIds,radiusMeters){
 return exact(reply,batchKeys)&&reply.scope==='meal-timetable-corridors'&&exact(reply.road,['quoteToken','routeId'])&&same(reply.road,{quoteToken:context.requestBase.quoteToken,routeId:context.requestBase.routeId})&&same(reply.context,context.requestBase.context)&&reply.radiusMeters===radiusMeters&&dense(reply.windowIds)&&same(reply.windowIds,windowIds)&&dense(reply.results)&&exact(reply.counts,['windows','areas','supplierAttempts','cacheHits'])&&reply.counts.windows===windowIds.length&&Number.isSafeInteger(reply.counts.supplierAttempts)&&reply.counts.supplierAttempts>=0&&reply.counts.supplierAttempts<=MAX_MEAL_SOURCE_WINDOWS*3&&Number.isSafeInteger(reply.counts.cacheHits)&&reply.counts.cacheHits>=0;
}
// Failure envelopes carry no usable source observations. Accept only the
// complete original plan, or fully framed failed areas with no success facts.
function mealBatchFailureCause(reply,context,windowIds,radiusMeters,time){
 try{
  if(!mealBatchManifestValid(reply,context,windowIds,radiusMeters)||reply.completed!==false||typeof reply.expiresAt!=='string'||Date.parse(reply.expiresAt)!==context.expiry||context.expiry<=time)return null;
  const derived=windowIds.map(windowId=>deriveMealRoadAreas(context.selected,context.requestBase.context,windowId));
  if(derived.some(row=>row.status!=='ready')||reply.counts.areas!==derived.reduce((sum,row)=>sum+row.areas.length,0)||reply.counts.cacheHits!==0)return null;
  if(!reply.results.length)return ['busy','expired','cancelled','deadline'].includes(reply.status)&&reply.counts.supplierAttempts===0?reply.status:null;
  if(reply.results.length!==windowIds.length||!['busy','disabled','budget-exhausted','unavailable'].includes(reply.status))return null;
  const tokens=new Set(),failed=['busy','disabled','budget-exhausted','unavailable','not-searched'];
  for(const [index,row]of reply.results.entries()){
   if(!exact(row,['road','context','source','fetchedAt','expiresAt','windowId','coverage','timetableStatus','areas','status','scope','radiusMeters','results','counts','completed'])||row.windowId!==windowIds[index]||row.scope!=='meal-window-corridor'||row.coverage!=='limited'||row.radiusMeters!==radiusMeters||row.fetchedAt!==context.fetchedAt||!same(row.source,context.source)||!same(row.road,reply.road)||!same(row.context,reply.context)||row.timetableStatus!==derived[index].timetableStatus||!dense(row.areas)||row.areas.length!==derived[index].areas.length||!dense(row.results)||row.results.length!==row.areas.length||row.completed!==false||Date.parse(row.expiresAt)!==context.expiry)return null;
   let queried=0;
   for(const [areaIndex,area]of row.areas.entries()){
    if(!area||typeof area.token!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(area.token)||tokens.has(area.token))return null;tokens.add(area.token);
    const {token:_token,...position}=area,expected=derived[index].areas[areaIndex],coordinates=position.point?.coordinates;
    if(!Array.isArray(coordinates)||coordinates.length!==2||!coordinates.every(Number.isFinite)||Math.abs(coordinates[0])>180||Math.abs(coordinates[1])>90||angle(vector(coordinates),vector(expected.point.coordinates))*R>.005||!same({...position,point:{...position.point,coordinates:expected.point.coordinates}},expected))return null;
    const source=row.results[areaIndex],keys=['scope','radiusMeters','area','road','context','status','candidates','fetchedAt','expiresAt'],reported=['dataMode','source','coverage','truncated','osmBaseAt','fromCache'];
    if(!source||!failed.includes(source.status)||!same(source.area,area)||!same(source.road,reply.road)||!same(source.context,reply.context)||source.scope!=='meal-road-area'||source.radiusMeters!==radiusMeters||!dense(source.candidates)||source.candidates.length||source.fetchedAt!==null||source.expiresAt!==null)return null;
    const retry=Object.hasOwn(source,'retryAfterMs')?['retryAfterMs']:[];
    if(retry.length&&(source.status!=='busy'||!Number.isFinite(source.retryAfterMs)||source.retryAfterMs<100))return null;
    if(!exact(source,[...keys,...retry])){
     if(!exact(source,[...keys,...reported,...retry])||source.dataMode!=='reported-places'||source.coverage!=='limited'||source.truncated!==false||source.osmBaseAt!==null||source.fromCache!==false||!exact(source.source,['name','url','attribution'])||source.source.name!=='OpenStreetMap'||source.source.url!=='https://www.openstreetmap.org/copyright'||source.source.attribution!=='© OpenStreetMap contributors · ODbL')return null;
    }
    if(source.status!=='not-searched')queried++;
   }
   if(!queried||row.status!==row.results[0].status||!same(row.counts,{planned:row.areas.length,queried,completed:0}))return null;
  }
  return reply.status===reply.results[0].status?reply.status:null;
 }catch{return null;}
}
/** Validate the complete captured manifest before publishing any per-window
 * observation. The transport envelope never replaces existing corridor proof. */
function mealBatchReplyValid(reply,context,windowIds,radiusMeters,time){
 try{
  if(!mealBatchManifestValid(reply,context,windowIds,radiusMeters)||reply.results.length!==windowIds.length)return false;
  if(!reply.results.every((row,index)=>mealCorridorReplyValid(row,context,windowIds[index],radiusMeters,{now:time})))return false;
  const areas=reply.results.reduce((sum,row)=>sum+row.counts.planned,0),completed=reply.results.every(row=>row.completed===true),truncated=reply.results.some(row=>row.results.some(source=>source.truncated===true)),choices=reply.results.some(row=>row.results.some(source=>source.candidates.length>0));
  const status=!completed||truncated?'partial':choices?'ready':'no-data';
  const expiry=Math.min(context.expiry,...reply.results.flatMap(row=>[Date.parse(row.expiresAt),...row.results.filter(source=>['ready','no-data'].includes(source.status)).map(source=>Date.parse(source.expiresAt))]));
  return reply.counts.areas===areas&&reply.counts.cacheHits<=areas&&reply.completed===completed&&reply.status===status&&typeof reply.expiresAt==='string'&&Number.isFinite(expiry)&&Date.parse(reply.expiresAt)===expiry&&expiry>time;
 }catch{return false;}
}
/** @param {number} milliseconds @param {AbortSignal} [signal] */
function pause(milliseconds,signal){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new TypeError('cancelled'));return;}
  const finish=()=>{signal?.removeEventListener('abort',cancel);resolve();};
  const timer=setTimeout(finish,milliseconds);
  const cancel=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);reject(new TypeError('cancelled'));};
  signal?.addEventListener('abort',cancel,{once:true});
 });
}
function selectedFor(window,meals,preferences,timeZone){
 const expected={meal:window.meal,localDate:window.localDate,timeZone,start:preferences[window.meal].start,end:preferences[window.meal].end,minimumMinutes:preferences.minimumMinutes};
 return meals.filter(row=>same(row.intent,expected));
}
/** Side-effect-free preview of only the captured canonical timetable. Unknown
 * clocks never become proposed stops, dates, energy activity or night defaults.
 * @param {any} input
 */
export function getMealPreparationContext(input,{now=Date.now(),online=true}={}){
 const base={status:'blocked',reason:'source',agendaStatus:'unknown',timingIssues:[],windows:[],queryCount:0,existingMeals:[],existingNeedsReview:false,meals:null,expiry:null,contextIdentity:null,radiusMeters:input?.radiusMeters,coverage:'limited'};
 let captured;
 try{captured=clone(input);}catch{return {...base,reason:'input'};}
 if(!online)return {...base,reason:'offline'};
 const road=liveHotelRoadContext(captured?.snapshot,{now,online});
 if(!Number.isSafeInteger(now)||!road||!freshMemoryRoad(captured.snapshot,captured.snapshot.stops,{now}))return base;
 const result={...base,expiry:road.expiry};
 if(![500,1000,2000].includes(captured.radiusMeters))return {...result,status:'invalid',reason:'radius',timingIssues:['invalid-radius']};
 if(!Array.isArray(captured.foodPreferences)||captured.foodPreferences.some(value=>typeof value!=='string'))return {...result,status:'invalid',reason:'food-preferences',timingIssues:['invalid-food-preferences']};
 let context,meals;
 try{context=normalizeMealRoadContext({departureDate:captured.departureDate,schedule:captured.schedule,stops:captured.snapshot.stops,mealPreferences:captured.mealPreferences});}catch{return {...result,status:'invalid',reason:'timing',timingIssues:['invalid-context']};}
 try{meals=normalizeTripMeals(captured.meals??emptyTripMeals(),context.stops);}catch{return {...result,status:'invalid',reason:'meals',timingIssues:['invalid-meals']};}
 const bound=mealRoadContext(captured.snapshot,{...context,foodPreferences:captured.foodPreferences,now,online});
 if(!bound)return result;
 const agenda=assessMealAgenda(bound.selected,context.stops,context.schedule,{departureDate:context.departureDate,preferences:context.mealPreferences});
 const existing=assessTripMeals(bound.selected,context.stops,context.schedule,meals,{departureDate:context.departureDate}).rows;
 const existingNeedsReview=existing.some(row=>row.status!=='fits');
 const timingIssues=[...agenda.issues];
 if(agenda.status==='partial'&&!timingIssues.includes('later-timing-unknown'))timingIssues.push('later-timing-unknown');
 if(agenda.truncated)timingIssues.push('agenda-truncated');
 const windows=[];let queries=0;
 for(const window of agenda.windows){
  const existingMeals=selectedFor(window,existing,context.mealPreferences,agenda.timeZone),row={window:clone(window),status:'packed',issues:[],existingMeals:clone(existingMeals),existingNeedsReview:existingMeals.some(meal=>meal.status!=='fits'),derivedStatus:null,willQuery:false};
  if(window.mode==='suggest'){
   if(existingMeals.length){row.status='fulfilled';if(row.existingNeedsReview)row.issues.push('existing-needs-review');}
   else{
    const derived=deriveMealRoadAreas(bound.selected,context,window.id);row.derivedStatus=derived.status;
    if(derived.status!=='ready'){row.status='unknown';row.issues.push(derived.status);}
    else if(queries>=MAX_MEAL_SOURCE_WINDOWS){row.status='not-searched';row.issues.push('window-limit');}
    else{row.status='supported';row.willQuery=true;queries++;}
   }
  }
  windows.push(row);
 }
 const suggest=windows.filter(row=>row.window.mode==='suggest'),active=Object.values(context.mealPreferences).some(value=>value&&typeof value==='object'&&value.mode==='suggest');
 let status,reason;
 if(queries){status='supported';reason=timingIssues.length?'timing-needed':'supported';}
 else if(suggest.length&&suggest.every(row=>row.status==='fulfilled')){status='fulfilled';reason=existingNeedsReview?'existing-needs-review':'fulfilled';}
 else if(suggest.some(row=>row.status==='unknown')||active&&(!['estimated','partial'].includes(agenda.status)||agenda.status==='partial')){status='timing-needed';reason='timing-needed';}
 else{status='no-meals';reason='no-meals';}
 return clone({...result,status,reason,agendaStatus:agenda.status,timeZone:agenda.timeZone,minimumMinutes:context.mealPreferences.minimumMinutes,timingIssues,windows,queryCount:queries,existingMeals:existing,existingNeedsReview,meals,contextIdentity:bound.identity});
}

/** Check every actual initial/revised branch before meal discovery. This is
 * a read-only snapshot, never a reservation, source proof or new family clock.
 * @param {any[]} inputs
 * @param {{admitBranches?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,isCurrent?:()=>boolean,now?:()=>number}} dependencies
 */
export async function admitMealSourceBranches(inputs,{admitBranches,signal,isCurrent=()=>true,now=Date.now}={}){
 if(typeof now!=='function'||typeof isCurrent!=='function'||admitBranches!==undefined&&typeof admitBranches!=='function'||!Array.isArray(inputs)||inputs.length<1||inputs.length>3||Reflect.ownKeys(inputs).length!==inputs.length+1||Array.from({length:inputs.length},(_,index)=>Object.hasOwn(inputs,index)).some(value=>!value))fail('invalid');
 let captured,identity;try{captured=clone(inputs);identity=key(inputs);}catch{fail('invalid');}
 const start=now(),deadlines=[];
 function guard(){
  if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(inputs)!==identity)fail('changed');
  const time=now();if(!Number.isSafeInteger(time)||time<start||deadlines.some(expiry=>!Number.isSafeInteger(expiry)||expiry<=time))fail('expired');return time;
 }
 guard();const previews=[],requests=[],expected=[];
 for(const input of captured){
  const time=guard(),preview=getMealPreparationContext(input,{now:time});
  if(!['supported','fulfilled','no-meals'].includes(preview.status)||preview.existingNeedsReview||preview.timingIssues.length||preview.windows.some(row=>row.issues.length||row.status==='unknown'||row.status==='not-searched'))fail('meal-policy');
  if(tripPhysicalVisitCount(preview.meals,input.snapshot.stops)+preview.queryCount>8)fail('limit');
  deadlines.push(preview.expiry);guard();
  const context=mealRoadContext(input.snapshot,{departureDate:input.departureDate,schedule:input.schedule,mealPreferences:input.mealPreferences,foodPreferences:input.foodPreferences,now:time});if(!context)fail('source');
  const windowIds=preview.windows.filter(row=>row.willQuery).map(row=>row.window.id),derived=windowIds.map(windowId=>deriveMealRoadAreas(context.selected,context.requestBase.context,windowId));if(derived.some(row=>row.status!=='ready'))fail('meal-policy');
  requests.push({...clone(context.requestBase),meals:clone(preview.meals),radiusMeters:input.radiusMeters});previews.push(preview);
  expected.push({road:{quoteToken:context.requestBase.quoteToken,routeId:context.requestBase.routeId},context:clone(context.requestBase.context),radiusMeters:input.radiusMeters,windowIds,areaCount:derived.reduce((sum,row)=>sum+row.areas.length,0),expiresAt:new Date(preview.expiry).toISOString()});
 }
 guard();const expiry=Math.min(...deadlines),areas=expected.reduce((sum,row)=>sum+row.areaCount,0);
 // Legacy injected callers retain pure obligation checks. Actual app transport
 // supplies admission; packed/fulfilled meals need no registry or supplier work.
 if(admitBranches&&areas){
  let reply;try{reply=await admitBranches({branches:clone(requests)},{signal});}catch(error){guard();throw error;}guard();
  if(!exact(reply,['status','scope','branches','expiresAt','counts'])||reply.status!=='admitted'||reply.scope!=='meal-composition-admission'||!Array.isArray(reply.branches)||Reflect.ownKeys(reply.branches).length!==reply.branches.length+1||reply.branches.length!==expected.length||!same(reply.branches,expected)||reply.expiresAt!==new Date(expiry).toISOString()||!exact(reply.counts,['areas','newAreas','reusedAreas','physicalAttempts'])||reply.counts.areas!==areas||!['newAreas','reusedAreas','physicalAttempts'].every(name=>Number.isSafeInteger(reply.counts[name])&&reply.counts[name]>=0&&reply.counts[name]<=areas)||reply.counts.newAreas+reply.counts.reusedAreas!==areas)fail('source');
 }
 guard();return clone({previews,expiry});
}

/** At most six actual dated, unfulfilled suggest windows use one captured
 * timetable batch, or sequential corridors for legacy injected callers (each
 * already bounded to three source areas). Packed/existing meals consume no query slots. Excess supported
 * windows remain explicitly not-searched and make the batch incomplete.
 * No ranking, venue selection, booking or route assessment.
 * @param {any} input
 * @param {{searchBatch?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,searchCorridor?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,isCurrent?:()=>boolean,now?:()=>number,onProgress?:(progress:{completed:number,total:number})=>void,wait?:(milliseconds:number,signal?:AbortSignal)=>Promise<void>}} dependencies
 */
export async function prepareMealSources(input,{searchBatch,searchCorridor,signal,isCurrent=()=>true,now=Date.now,onProgress=()=>{},wait=pause}={}){
 if(typeof now!=='function'||typeof isCurrent!=='function'||typeof onProgress!=='function'||typeof wait!=='function')fail('invalid');
 let captured,identity;
 try{captured=clone(input);identity=key(input);}catch{fail('invalid');}
 const start=now(),preview=getMealPreparationContext(captured,{now:start});
 if(preview.status==='blocked')fail(preview.reason);
 const deadlines=[preview.expiry];
 const windows=preview.windows.map(row=>({...clone(row),areas:[],sources:[],candidates:[]})),observations=[];
 const context=mealRoadContext(captured.snapshot,{departureDate:captured.departureDate,schedule:captured.schedule,mealPreferences:captured.mealPreferences,foodPreferences:captured.foodPreferences,now:start});
 function guard(){
  if(signal?.aborted)fail('cancelled');
  if(!isCurrent()||key(input)!==identity)fail('changed');
  const time=now();if(!Number.isSafeInteger(time)||time<start||deadlines.some(deadline=>!Number.isFinite(deadline)||deadline<=time))fail('expired');
  const road=liveHotelRoadContext(captured.snapshot,{now:time});if(!road)fail('source');
  return time;
 }
 guard();let completed=0,requested=false,batchResults=null;
 const queriedWindows=windows.filter(row=>row.willQuery);
 if(typeof searchBatch==='function'&&queriedWindows.length){
  let reply;
  try{reply=await searchBatch({...clone(context.requestBase),meals:clone(preview.meals),radiusMeters:captured.radiusMeters},{signal});}
  catch(error){if(PLANNING_FAILURE_CODES.includes(error?.code))throw error;guard();throw error;}
  const time=guard();
  const windowIds=queriedWindows.map(row=>row.window.id),cause=mealBatchFailureCause(reply,context,windowIds,captured.radiusMeters,time);
  if(cause)fail(['expired','cancelled'].includes(cause)?cause:'meal-source-'+cause);
  const sourceRows=Array.isArray(reply?.results)?reply.results.flatMap(row=>[row,...(Array.isArray(row?.results)?row.results:[])]):[];
  if(['ready','no-data','partial'].includes(reply?.status)&&[reply,...sourceRows].some(row=>typeof row?.expiresAt==='string'&&Number.isFinite(Date.parse(row.expiresAt))&&Date.parse(row.expiresAt)<=time))fail('expired');
  if(!mealBatchReplyValid(reply,context,windowIds,captured.radiusMeters,time))fail('source');
  deadlines.push(Date.parse(reply.expiresAt));batchResults=clone(reply.results);
 }
 for(const [index,row]of queriedWindows.entries()){
  guard();const request={...clone(context.requestBase),windowId:row.window.id,radiusMeters:captured.radiusMeters};
  let reply=batchResults?.[index];
  if(!batchResults){
   if(typeof searchCorridor!=='function'){row.issues.push('unavailable');row.status='not-searched';continue;}
   if(requested){guard();await wait(2000,signal);guard();}requested=true;
   try{reply=await searchCorridor(clone(request),{signal});}catch(error){if(PLANNING_FAILURE_CODES.includes(error?.code))throw error;guard();if(['PLANNER_CAPACITY','RATE_LIMITED'].includes(error?.code))throw error;row.status='unavailable';row.issues.push('unavailable');completed++;onProgress({completed,total:preview.queryCount});guard();continue;}
  }
  const time=guard();
  if(reply?.status==='cancelled')fail('cancelled');if(reply?.status==='expired')fail('expired');
  const sourceRows=Array.isArray(reply?.results)?reply.results:[];
  for(const source of [reply,...sourceRows]){
   if(typeof source?.expiresAt==='string'&&Number.isFinite(Date.parse(source.expiresAt))&&Date.parse(source.expiresAt)<=time)fail('expired');
   if(['ready','no-data'].includes(source?.status)&&typeof source.fetchedAt==='string'&&Number.isFinite(Date.parse(source.fetchedAt))&&Date.parse(source.fetchedAt)+900000<=time)fail('expired');
  }
  if(['ready','no-data','partial'].includes(reply?.status)){
   if(!mealCorridorReplyValid(reply,context,row.window.id,captured.radiusMeters,{now:time})){row.status='unknown';row.issues.push('source');}
   else{
    row.status=reply.status;row.areas=clone(reply.areas);row.sources=clone(reply.results);row.candidates=clone(reply.results.flatMap(source=>source.candidates));
    deadlines.push(Date.parse(reply.expiresAt),...reply.results.filter(source=>['ready','no-data'].includes(source.status)).map(source=>Date.parse(source.expiresAt)));
    observations.push({windowId:row.window.id,request:clone(request),result:clone(reply)});
    if(reply.status!=='ready')row.issues.push(reply.status);
    if(reply.results.some(source=>source.truncated===true))row.issues.push('truncated');
   }
  }else{
   const code=['busy','disabled','budget-exhausted','unavailable','deadline','position-unknown','window-unavailable'].includes(reply?.status)?reply.status:'source';
   row.status=code;row.issues.push(code);
  }
  completed++;onProgress({completed,total:preview.queryCount});guard();
 }
 guard();
 const incomplete=preview.status==='invalid'||preview.status==='timing-needed'||preview.existingNeedsReview||preview.timingIssues.length||windows.some(row=>row.issues.length);
 return clone({...preview,status:incomplete?'incomplete':'ready',previewStatus:preview.status,reason:incomplete?preview.reason==='supported'?'partial':preview.reason:'ready',windows,observations,candidateCount:windows.reduce((count,row)=>count+row.candidates.length,0),expiry:Math.min(...deadlines),scope:'current-timetable-meal-windows',coverage:'limited'});
}
