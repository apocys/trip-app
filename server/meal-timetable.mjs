import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {RequestError} from '../shared/planner.mjs';
import {pause} from './fuel-detours.mjs';

const good=row=>['ready','no-data'].includes(row?.status);
export const mealLaneBusy=lane=>Boolean(lane.active||lane.fallbackDrain);
export const mealFallbackDelay=(lane,clock,spacing)=>Number.isFinite(lane.fallbackLastEnd)?Math.max(0,spacing-(clock-lane.fallbackLastEnd)):0;
/** One bounded physical fallback owner per existing lane; logical cancellation never implies drain. */
export function trackMealQuery(lane,promise,wallNow,unknown){
 const actual=Promise.resolve(promise);if(unknown)lane.fallbackDrain=actual;
 const completed=()=>{const end=wallNow();if(Number.isFinite(end))lane.fallbackLastEnd=end;if(lane.fallbackDrain===actual)lane.fallbackDrain=null;};
 void actual.then(completed,completed);return actual;
}
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_row,index)=>Object.hasOwn(value,index)).every(Boolean);
const busy=()=>{throw new RequestError('The planner is busy. Try again shortly; your current trip is kept.',[],'PLANNER_CAPACITY');};
/** No tokens, supplier calls, spend reservations or live registry/cache pruning.
 * Physical attempts model successful earlier work; later failures, cache eviction,
 * source bytes and concurrent admission still require the existing actual guards. */
export function createMealCompositionAdmission({mealService,provider,now=Date.now,wallNow=Date.now,lane,timeoutMs=25000}){
 return function admit(raw,options={}){
  checkRequest(options);
  if(!options.allowance)throw new PlanningLimitError('PLANNING_OPERATION',400,'Start a current trip search before checking meal composition.');
  if(!exact(raw,['branches'])||!dense(raw.branches)||raw.branches.length<1||raw.branches.length>3)throw new RequestError('Provide every meal composition branch.',[],'INVALID_PROVIDER_REQUEST');
  if(raw.branches.some(branch=>Buffer.byteLength(JSON.stringify(branch),'utf8')>16384)||Buffer.byteLength(JSON.stringify(raw),'utf8')>3*16384+64)throw new RequestError('Request is too large.',[],'BODY_TOO_LARGE');
  // Derive every dense agenda first: a later invalid branch cannot observe capacity.
  const prepared=raw.branches.map(branch=>mealService.prepareCorridors(branch));
  if(mealLaneBusy(lane))busy();
  const counts=mealService.admitCorridors(prepared,options),batched=typeof provider.queryMany==='function';
  const capabilities=provider.capabilities?.(),reportedSpacing=capabilities?.minimumIntervalMs,spacing=Number.isFinite(reportedSpacing)?Math.max(2000,reportedSpacing):2000;
  const cacheRetention=capabilities?.cacheRetentionMs,canRetain=Number.isFinite(cacheRetention)&&cacheRetention>0;
  const projected=new Map(),remaining=options.allowance.snapshotAllowance?.().restaurants?.remaining;let physicalAttempts=0,elapsed=0,lastProjectedStart=-Infinity;
  const needsCold=(hint,clock)=>{
   if(!hint)return true;
   if(hint.kind==='cache')return !Number.isFinite(Date.parse(hint.expiresAt))||Date.parse(hint.expiresAt)<=clock;
   return !['join','disabled'].includes(hint.kind);
  };
  for(const branch of prepared){
   const inputs=branch.windows.flatMap(row=>row.areas).map(area=>({coordinates:area.point.coordinates.slice(),radiusMeters:branch.radiusMeters}));
   if(!inputs.length)continue;
   const hint=batched&&typeof provider.queryManyWorkHint==='function'?provider.queryManyWorkHint(inputs):null;
   const hints=inputs.map(input=>typeof provider.queryWorkHint==='function'?provider.queryWorkHint(input):null);
   if(hint?.kind==='busy'&&hint.nextAdmissionDelayMs===null||hints.some(row=>row?.kind==='busy'&&row.nextAdmissionDelayMs===null))busy();
   const clock=now(),previousElapsed=elapsed;
   const delayFor=work=>work&&['cold','busy'].includes(work.kind)&&Number.isFinite(work.nextAdmissionDelayMs)?Math.max(0,work.nextAdmissionDelayMs):work&&['cache','join','disabled'].includes(work.kind)?0:mealFallbackDelay(lane,wallNow(),spacing);
   const retain=(input,work,start)=>{
    const key=JSON.stringify(input),forecast=clock+start;
    if((projected.get(key)??-Infinity)>forecast)return;
    if(work?.kind==='cache'&&!needsCold(work,forecast))projected.set(key,Date.parse(work.expiresAt));
    else if(canRetain&&work&&['cache','cold','busy','join'].includes(work.kind))projected.set(key,Math.min(branch.bound.expiry,forecast+cacheRetention));
   };
   if(batched){
    const forecast=clock+elapsed,novel=inputs.some((input,index)=>(projected.get(JSON.stringify(input))??-Infinity)<=forecast&&needsCold(hints[index],forecast));
    const cold=needsCold(hint,forecast)&&novel?1:0;
    if(cold){const start=Math.max(elapsed,delayFor(hint),lastProjectedStart+spacing);elapsed=start+7000;lastProjectedStart=start;physicalAttempts++;inputs.forEach((input,index)=>retain(input,hints[index]??hint,start));}
    else inputs.forEach((input,index)=>retain(input,hints[index],elapsed));
   }else{
    // Unknown or cache-less adapters dispatch each selector. Only an explicit
    // retention contract plus an authoritative hint can project later reuse.
    for(const [index,input]of inputs.entries()){
     const work=hints[index],forecast=clock+elapsed;
     if((projected.get(JSON.stringify(input))??-Infinity)>forecast||!needsCold(work,forecast)){retain(input,work,elapsed);continue;}
     const start=Math.max(elapsed,delayFor(work),lastProjectedStart+spacing);elapsed=start;lastProjectedStart=start;physicalAttempts++;retain(input,work,start);
    }
   }
   if(Number.isFinite(remaining)&&physicalAttempts>remaining)throw new PlanningLimitError('PLANNING_ALLOWANCE',429,'The complete meal composition exceeds this trip search allowance.');
   // Keep the same prospective single-batch timeout and minimum legacy pacing;
   // cumulative branches consume one family lifetime, never fresh ninety seconds.
   const cap=Number.isFinite(timeoutMs)?Math.max(1,Math.min(25000,timeoutMs)):25000;
   if(elapsed-previousElapsed>=cap||elapsed>=Math.min(branch.bound.expiry-now(),options.allowance.remainingMs?.()??Infinity))throw new PlanningLimitError('PLANNING_DEADLINE',504,'The complete meal composition cannot fit the remaining search lifetime.');
  }
  checkRequest(options);if(prepared.some(branch=>!branch.bound.current()))throw new RequestError('The meal composition expired.',[],'INVALID_PROVIDER_REQUEST');
  const branches=prepared.map(branch=>({road:structuredClone(branch.base.road),context:structuredClone(branch.base.context),radiusMeters:branch.radiusMeters,windowIds:branch.windows.map(row=>row.windowId),areaCount:branch.windows.reduce((sum,row)=>sum+row.areas.length,0),expiresAt:new Date(branch.bound.expiry).toISOString()}));
  return {status:'admitted',scope:'meal-composition-admission',branches,expiresAt:new Date(Math.min(...prepared.map(branch=>branch.bound.expiry))).toISOString(),counts:{...counts,physicalAttempts}};
 };
}
/** Complete dated meal discovery. All geographic positions remain server-owned. */
export function createMealTimetableSearch({mealService,provider,now=Date.now,wallNow=Date.now,wait=pause,lane,timeoutMs=25000}){
 return async function batch(raw,options={}){
  const {signal}=options;
  if(signal?.aborted){if(signal.reason instanceof PlanningLimitError)throw signal.reason;return {status:'cancelled',results:[]};}
  checkRequest(options);
  const prepared=mealService.prepareCorridors(raw),positions=prepared.windows.flatMap(row=>row.areas),inputs=positions.map(area=>({coordinates:area.point.coordinates.slice(),radiusMeters:prepared.radiusMeters}));
  const expiry=prepared.bound.expiry,windowIds=prepared.windows.map(row=>row.windowId);
  const envelope={scope:'meal-timetable-corridors',road:structuredClone(prepared.base.road),context:structuredClone(prepared.base.context),radiusMeters:prepared.radiusMeters,windowIds,results:[],expiresAt:new Date(expiry).toISOString(),counts:{windows:windowIds.length,areas:positions.length,supplierAttempts:0,cacheHits:0},completed:false};
  if(!positions.length)return {...envelope,status:'no-data',completed:true};
  if(mealLaneBusy(lane))return {...envelope,status:'busy'};
  const batched=typeof provider.queryMany==='function';
  const hint=batched&&typeof provider.queryManyWorkHint==='function'?provider.queryManyWorkHint(inputs):null;
  const individual=batched?[]:inputs.map(input=>typeof provider.queryWorkHint==='function'?provider.queryWorkHint(input):null);
  const needsCold=work=>!work||!['cache','join','disabled'].includes(work.kind);
  const cold=batched?(needsCold(hint)?1:0):new Set(inputs.filter((_row,index)=>needsCold(individual[index])).map(row=>JSON.stringify(row))).size;
  const allowance=options.allowance?.snapshotAllowance?.().restaurants;
  if(allowance&&cold>allowance.remaining)throw new PlanningLimitError('PLANNING_ALLOWANCE',429,'The complete meal search exceeds this trip search allowance.');
  const reportedSpacing=provider.capabilities?.().minimumIntervalMs,spacing=Number.isFinite(reportedSpacing)?Math.max(2000,reportedSpacing):2000;
  const knownBatch=hint&&['cache','join','cold','disabled','busy'].includes(hint.kind);
  const firstWork=individual[0],knownFirst=firstWork&&['cache','join','cold','disabled','busy'].includes(firstWork.kind);
  const initial=batched?hint:firstWork,knownInitial=batched?knownBatch:knownFirst;
  const delay=knownInitial?['cold','busy'].includes(initial.kind)&&Number.isFinite(initial.nextAdmissionDelayMs)?initial.nextAdmissionDelayMs:0:mealFallbackDelay(lane,wallNow(),spacing);
  const cap=Number.isFinite(timeoutMs)?Math.max(1,Math.min(25000,timeoutMs)):25000;
  const available=Math.min(cap,expiry-now(),options.allowance?.remainingMs?.()??Infinity);
  // Reserve the bounded single-batch provider timeout; legacy work is admitted
  // only when its known minimum pacing can fit. Actual deadlines stay final.
  if(delay+(batched&&cold?7000:Math.max(0,cold-1)*spacing)>=available)throw new PlanningLimitError('PLANNING_DEADLINE',504,'The complete meal search cannot fit the remaining search lifetime.');
  if(hint?.kind==='busy'&&hint.nextAdmissionDelayMs===null)return {...envelope,status:'busy'};
  const active=new AbortController(),workSignal=signal?AbortSignal.any([signal,active.signal]):active.signal,hardDeadline=wallNow()+cap;
  const timer=setTimeout(()=>active.abort(),Math.max(1,Math.min(cap,expiry-now())));lane.active=true;
  const checkpoint=()=>{checkRequest({...options,signal:workSignal});if(!prepared.bound.current()||expiry<=now()||wallNow()>=hardDeadline)throw new RequestError('The meal timetable expired.',[],'INVALID_PROVIDER_REQUEST');};
  async function awaitWork(promise){
   let abort;const stopped=new Promise(resolve=>{abort=()=>resolve(null);workSignal.addEventListener('abort',abort,{once:true});if(workSignal.aborted)abort();});
   try{const result=await Promise.race([promise,stopped]);checkpoint();return result;}finally{workSignal.removeEventListener('abort',abort);}
  }
  try{
   if(delay>0)await wait(delay,workSignal);checkpoint();
   const windows=mealService.issueCorridors(prepared,options),areas=windows.flatMap(row=>row.areas),selectors=areas.map(area=>({mealAreaToken:area.token,radiusMeters:prepared.radiusMeters}));
   let rows,supplierAttempts=0,cacheHits=0;
   if(batched){
    const result=await awaitWork(trackMealQuery(lane,mealService.searchMany(selectors,{...options,signal:workSignal,check:()=>{checkRequest(options);checkpoint();}}),wallNow,!knownBatch));checkpoint();rows=result.results;supplierAttempts=result.supplierAttempts;cacheHits=result.cacheHits;
   }else{
    rows=[];
    for(const selector of selectors){
     checkpoint();const work=mealService.areaWorkHint(selector),known=work&&['cache','join','cold','disabled','busy'].includes(work.kind);
     const padding=known?['cold','busy'].includes(work.kind)&&Number.isFinite(work.nextAdmissionDelayMs)?work.nextAdmissionDelayMs:0:mealFallbackDelay(lane,wallNow(),spacing);
     if(padding>0)await wait(padding,workSignal);checkpoint();
     const row=await awaitWork(trackMealQuery(lane,mealService.search(selector,{...options,signal:workSignal,check:()=>{checkRequest(options);checkpoint();}}),wallNow,!known));checkpoint();rows.push(row);if(row.fromCache===true)cacheHits++;else if(good(row))supplierAttempts++;
    }
   }
   checkpoint();if(rows.some(row=>row.status==='expired'))return {...envelope,status:'expired'};
   if(!batched)mealService.rememberSources(selectors,rows,options);
   let offset=0;const results=windows.map(window=>{
    const sources=rows.slice(offset,offset+window.areas.length);offset+=window.areas.length;
    const completed=sources.filter(good).length,choices=sources.some(row=>good(row)&&row.candidates.length),all=completed===window.areas.length;
    const deadline=Math.min(expiry,...sources.filter(good).map(row=>Date.parse(row.expiresAt)));
    return {...window,status:all?(choices?'ready':'no-data'):completed?'partial':sources[0]?.status??'unavailable',scope:'meal-window-corridor',radiusMeters:prepared.radiusMeters,results:sources,counts:{planned:window.areas.length,queried:sources.filter(row=>row.status!=='not-searched').length,completed},completed:all,expiresAt:new Date(deadline).toISOString()};
   });
   const deadline=Math.min(expiry,...results.map(row=>Date.parse(row.expiresAt)));checkpoint();if(!Number.isFinite(deadline)||deadline<=now())return {...envelope,status:'expired'};
   const completed=results.every(row=>row.completed),truncated=rows.some(row=>row.truncated===true),choices=rows.some(row=>good(row)&&row.candidates.length);
   const status=completed?(truncated?'partial':choices?'ready':'no-data'):rows.some(good)?'partial':rows[0]?.status??'unavailable';
   return {...envelope,status,results,expiresAt:new Date(deadline).toISOString(),counts:{windows:results.length,areas:areas.length,supplierAttempts,cacheHits},completed};
  }catch(error){
   if(error instanceof PlanningLimitError)throw error;
   if(workSignal.aborted)return {...envelope,status:signal?.aborted?'cancelled':expiry<=now()?'expired':'deadline'};
   checkRequest(options);if(expiry<=now())return {...envelope,status:'expired'};
   throw error;
  }finally{clearTimeout(timer);lane.active=false;}
 };
}
