import {readPlannerResponse,planningOperationError,PLANNING_FAILURE_CODES} from './planner-response.mjs';
const OPERATION_MS=90000,HTTP_MS=28000;
const endpoints=new Set(['/api/hotels/search','/api/fuel-corridor','/api/charging-corridor','/api/meal-corridor/search','/api/meal-corridor/batch','/api/meal-corridor/admit','/api/route','/api/fuel-purchase-plan','/api/ev/arrival-preview','/api/ev/session-estimates','/api/itinerary-comparison','/api/planning-reviews/register','/api/planning-reviews/prepare']);
const plain=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value)));
const exact=(value,fields)=>plain(value)&&Reflect.ownKeys(value).length===fields.length&&fields.every(key=>Object.hasOwn(value,key));
const cancelled=()=>new TypeError('cancelled');
/** Declarations only; nested supplier transactions remain in their original private
 * candidate payloads and do not enter operation identity. */
export function planningOperationEnergyBinding(draft){
 if(!plain(draft))return null;
 const fields=['capacity','initial','reserve','consumption','minimum','timeValue','maxExtra','inventoryPrice','mode','joint','priorContinuous','priorDaily','minimumBreak','minimumOvernight','destinationWindow'];
 const stopFields=['id','pause','rest','cost','required','window','pointIdentity','pointVersion','stopKind'];
 return structuredClone({...Object.fromEntries(fields.filter(key=>Object.hasOwn(draft,key)).map(key=>[key,draft[key]])),stops:(draft.stops??[]).map(row=>Object.fromEntries(stopFields.filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]])))});
}
function startupBody(value,protocolVersion=1){
 try{
  if(!exact(value,['root','binding'])||!exact(value.root,['quoteToken','routeId'])||!/^[A-Za-z0-9_-]{32}$/.test(value.root.quoteToken??'')||typeof value.root.routeId!=='string'||!value.root.routeId||!exact(value.binding,['settings','schedule','energyDraft','mealsPolicy','guestNationality','childAges','nightDepartures','options',...(protocolVersion===2?['originalStops']:[])]))throw Error();
  const random=new Uint8Array(24);globalThis.crypto.getRandomValues(random);
  const attemptId=globalThis.btoa(String.fromCharCode(...random)).replace(/\+/g,'-').replace(/\//g,'_');
  const serialized=JSON.stringify({...value,...(protocolVersion===2?{version:2}:{}),attemptId});if(new TextEncoder().encode(serialized).length>65536)throw Error();
  const body=JSON.parse(serialized);const check=row=>{if(!row||typeof row!=='object')return;for(const key of Object.keys(row)){if(key==='geometry'||key==='snapshot')throw Error();check(row[key]);}};check(body.binding);return serialized;
 }catch{throw planningOperationError('PLANNING_OPERATION');}
}
/** One deliberate search owns this opaque transport closure. No authority is returned
 * in its data, persisted, copied into drafts or sent to external/provider URLs.
 * The fixed monotonic deadline includes HTTP response-body reads and cannot renew. */
export async function beginPlanningOperation(body,{choice=false,protocolVersion=1,signal=undefined,fetchImpl=globalThis.fetch,monotonic=()=>performance.now(),httpTimeoutMs=HTTP_MS,setTimer=setTimeout,clearTimer=clearTimeout,cleanupMs=2000}={}){
 const serialized=choice?JSON.stringify(body):startupBody(body,protocolVersion);if(choice&&(!exact(body,['version','review','planId','stopId','choiceId','planVersion','attemptId'])||body.version!==2))throw planningOperationError('PLANNING_OPERATION');
 if(typeof fetchImpl!=='function'||typeof monotonic!=='function'||typeof setTimer!=='function'||typeof clearTimer!=='function'||!Number.isFinite(httpTimeoutMs)||httpTimeoutMs<=0||!Number.isSafeInteger(cleanupMs)||cleanupMs<1||cleanupMs>2000)throw planningOperationError('PLANNING_OPERATION');
 const controller=new AbortController();let stopped=null,disposed=false,deadline=Infinity,expiryTimer=null,lastClock=-Infinity,operationToken=null,cleanupPromise=null;
 function stop(error){if(!stopped)stopped=error;controller.abort(stopped);}
 function clock(){const value=monotonic();if(!Number.isFinite(value)||value<lastClock){stop(planningOperationError('PLANNING_OPERATION'));throw stopped;}lastClock=value;return value;}
 function throwIfStopped(){if(stopped)throw stopped;if(disposed)throw planningOperationError('PLANNING_OPERATION');if(clock()>=deadline){stop(planningOperationError('PLANNING_DEADLINE'));throw stopped;}}
 const started=clock();
 const userAbort=()=>stop(cancelled());if(signal?.aborted)userAbort();else signal?.addEventListener('abort',userAbort,{once:true});
 function retire(ack){
  const cleanup=new AbortController();let onAbort;
  const aborted=new Promise(resolve=>{onAbort=()=>resolve(undefined);cleanup.signal.addEventListener('abort',onAbort,{once:true});});
  // Retirement has its own real, bounded lifetime. It cannot revive sources or
  // inherit a cancelled operation signal; transport/body failures are best effort.
  const timer=globalThis.setTimeout(()=>cleanup.abort(),cleanupMs);
  const work=Promise.resolve().then(async()=>{if(cleanup.signal.aborted)return;const response=await fetchImpl('/api/planning-operations/retire',{method:'POST',headers:{'Content-Type':'application/json','X-Miloroute-Planning-Operation':operationToken},body:JSON.stringify(ack),signal:cleanup.signal,keepalive:true});await response.body?.cancel?.();});
  return Promise.race([work,aborted]).catch(()=>{}).finally(()=>{globalThis.clearTimeout(timer);cleanup.signal.removeEventListener('abort',onAbort);cleanup.abort();});
 }
 function dispose(ack={}){if(disposed)return cleanupPromise;disposed=true;clearTimer(expiryTimer);signal?.removeEventListener('abort',userAbort);stop(planningOperationError('PLANNING_OPERATION'));cleanupPromise=operationToken?retire(ack):Promise.resolve();return cleanupPromise;}
 async function post(path,json,headers,requestSignal,fallback){
  throwIfStopped();const local=new AbortController(),parentAbort=()=>local.abort(controller.signal.reason),requestAbort=()=>{stop(cancelled());local.abort(stopped);};
  controller.signal.addEventListener('abort',parentAbort,{once:true});if(requestSignal?.aborted)requestAbort();else requestSignal?.addEventListener('abort',requestAbort,{once:true});
  let abortListener;const aborted=new Promise((_,reject)=>{abortListener=()=>reject(stopped??cancelled());if(local.signal.aborted)abortListener();else local.signal.addEventListener('abort',abortListener,{once:true});});
  const timer=setTimer(()=>stop(planningOperationError('PLANNING_DEADLINE')),Math.max(1,Math.min(HTTP_MS,httpTimeoutMs,deadline-clock())));
  try{
   throwIfStopped();const data=await Promise.race([Promise.resolve().then(async()=>{const response=await fetchImpl(path,{method:'POST',headers,body:json,signal:local.signal});throwIfStopped();const value=await readPlannerResponse(response,fallback);throwIfStopped();return value;}),aborted]);throwIfStopped();return data;
  }catch(error){if(stopped)throw stopped;if(PLANNING_FAILURE_CODES.includes(error?.code))stop(error);throw error;}
  finally{clearTimer(timer);controller.signal.removeEventListener('abort',parentAbort);requestSignal?.removeEventListener('abort',requestAbort);local.signal.removeEventListener('abort',abortListener);}
 }
 try{
  const result=await post(choice?'/api/planning-reviews/choice':'/api/planning-operations',serialized,{'Content-Type':'application/json'},null,'planning-operation');
  if(!exact(result,['token','remainingMs','expiresAt','limits',...(choice?['version']:[])])||choice&&result.version!==2||!/^[A-Za-z0-9_-]{32}$/.test(result.token??'')||!Number.isSafeInteger(result.remainingMs)||result.remainingMs<1||result.remainingMs>OPERATION_MS||!Number.isFinite(Date.parse(result.expiresAt))||!plain(result.limits)||Object.values(result.limits).some(value=>!Number.isSafeInteger(value)||value<0||value>128))throw planningOperationError('PLANNING_OPERATION');
  operationToken=result.token;
  deadline=started+Math.min(result.remainingMs,OPERATION_MS);throwIfStopped();expiryTimer=setTimer(()=>stop(planningOperationError('PLANNING_DEADLINE')),Math.max(1,deadline-clock()));
  return {signal:controller.signal,throwIfStopped,dispose,async request(path,value,{signal:requestSignal=undefined,fallback='source'}={}){throwIfStopped();if(!endpoints.has(path))throw planningOperationError('PLANNING_OPERATION');return post(path,JSON.stringify(value),{'Content-Type':'application/json','X-Miloroute-Planning-Operation':operationToken},requestSignal,fallback);}};
 }catch(error){await dispose();throw error;}
}

export function beginPlanningChoice(body,options={}){return beginPlanningOperation(body,{...options,choice:true});}
/** A bounded, same-origin publication sends only process-local capabilities. */
export async function publishPlanningChoice(body,{path='/api/planning-reviews/use',signal=undefined,fetchImpl=globalThis.fetch}={}){
 if(!['/api/planning-reviews/use','/api/planning-reviews/discard','/api/planning-reviews/reconcile'].includes(path))throw planningOperationError('PLANNING_OPERATION');
 const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,HTTP_MS);
 try{const result=await readPlannerResponse(await fetchImpl(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal}),'planning-operation');if(!exact(result,['version','planVersion','expiresAt',...(path.endsWith('/reconcile')?['status']:[])])||result.version!==2||path.endsWith('/reconcile')&&!['pending','published'].includes(result.status)||!Number.isSafeInteger(result.planVersion)||!Number.isFinite(Date.parse(result.expiresAt)))throw planningOperationError('PLANNING_OPERATION');return result;}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
