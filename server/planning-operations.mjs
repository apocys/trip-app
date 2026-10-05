import {randomBytes} from 'node:crypto';
import {PlanningLimitError} from './request-lifetime.mjs';

// A cold charging corridor needs three sampled directory queries and one shared national occupancy feed.
const DEFAULT_LIMITS=Object.freeze({restaurants:12,hotels:6,tolls:24,ev:9,routing:15,fuel:3,charging:4,geocoding:8,catalog:1});
const PROVIDERS=new Set(Object.keys(DEFAULT_LIMITS));
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const routeId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const exact=(value,keys)=>plain(value)&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const invalid=()=>{throw new PlanningLimitError('PLANNING_OPERATION',410,'Start a current trip search.');};
const limited=()=>{throw new PlanningLimitError('PLANNING_ALLOWANCE',429,'Search allowance reached.');};
const deadline=()=>new PlanningLimitError('PLANNING_DEADLINE',504,'Search time reached.');
const dense=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);

/** Canonical JSON identity accepts no prototypes, cycles, sparse arrays or hidden keys. */
function canonical(value){
 let keys=0;const seen=new Set();
 const visit=(row,depth)=>{
  if(depth>12)invalid();
  if(row===null||typeof row==='boolean')return row;
  if(typeof row==='number'){if(!Number.isFinite(row))invalid();return row;}
  if(typeof row==='string'){if(row.length>65536)invalid();return row;}
  if(typeof row!=='object'||seen.has(row))invalid();seen.add(row);
  let result;
  if(Array.isArray(row)){if(!dense(row)||row.length>128)invalid();result=row.map(item=>visit(item,depth+1));}
  else{if(!plain(row))invalid();const own=Reflect.ownKeys(row);keys+=own.length;if(keys>512||own.some(key=>typeof key!=='string'||key.length>100||['__proto__','constructor','prototype'].includes(key)))invalid();result=Object.fromEntries(own.sort().map(key=>{const descriptor=Object.getOwnPropertyDescriptor(row,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,'value'))invalid();return [key,visit(descriptor.value,depth+1)];}));}
  seen.delete(row);return result;
 };
 const normalized=visit(value,0);if(Buffer.byteLength(JSON.stringify(normalized))>65536)invalid();return normalized;
}
const coordinates=value=>dense(value)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
function routeRequest(raw){
 if(!exact(raw,['origin','destination',...(Object.hasOwn(raw??{},'waypoints')?['waypoints']:[])]))invalid();
 const point=value=>{if(!exact(value,['label','coordinates'])||typeof value.label!=='string'||!value.label.trim()||value.label.length>240||/[\u0000-\u001f\u007f]/.test(value.label)||!coordinates(value.coordinates))invalid();return {label:value.label.trim(),coordinates:value.coordinates.slice()};};
 const waypoints=raw.waypoints??[];if(!dense(waypoints)||waypoints.length>8)invalid();
 return {origin:point(raw.origin),destination:point(raw.destination),...(Object.hasOwn(raw,'waypoints')?{waypoints:waypoints.map(point)}:{})};
}
const coordinateKey=value=>JSON.stringify(value.coordinates??value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

/** Process-local source family and operation ceiling; persistent principal/global spend is owned by the provider ledger. */
export function createPlanningOperations({now=Date.now,monotonicNow=()=>performance.now(),timeoutMs=90000,maxActive=64,maxPerPrincipal=3,maxRetained=256,limits=DEFAULT_LIMITS}={}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>300000||!Number.isSafeInteger(maxActive)||maxActive<1||maxActive>256||!Number.isSafeInteger(maxPerPrincipal)||maxPerPrincipal<1||maxPerPrincipal>maxActive||!Number.isSafeInteger(maxRetained)||maxRetained<1||maxRetained>4096||!plain(limits)||Object.keys(limits).some(key=>!PROVIDERS.has(key)||!Number.isSafeInteger(limits[key])||limits[key]<0||limits[key]>128))throw new TypeError('Invalid planning operation configuration.');
 const caps=Object.freeze({...limits}),operations=new Map(),families=new Map();
 let closing=false,closePromise;
 const time=()=>{const utc=now(),mono=monotonicNow();if(!Number.isFinite(utc)||!Number.isFinite(mono))invalid();return {utc,mono};};
 function stopFamily(family){for(const entry of family.entries){entry.controller.abort(family.reason);clearTimeout(entry.timer);}}
 function checkFamily(family){
  const clock=time();if(clock.mono<family.lastMonotonic)family.reason??=new PlanningLimitError('PLANNING_OPERATION',410,'Start a current trip search.');
  family.lastMonotonic=Math.max(family.lastMonotonic,clock.mono);
  if(clock.mono>=family.deadline||clock.utc>=family.sourceExpiresAt)family.reason??=deadline();
  if(family.reason){stopFamily(family);throw family.reason;}
 }
 function checkEntry(entry,generation=entry.generation){
  if(closing)invalid();
  if(generation!==entry.generation||entry.retired)invalid();checkFamily(entry.family);
  if(entry.controller.signal.aborted)throw entry.controller.signal.reason??deadline();
 }
 function remaining(entry,generation=entry.generation){checkEntry(entry,generation);const clock=time();return Math.max(0,Math.floor(Math.min(entry.family.deadline-clock.mono,entry.sourceExpiresAt-clock.utc)));}
 const occupied=entry=>entry.drains.size>0||!entry.retired&&!entry.controller.signal.aborted;
 function prune(){
  const clock=time();for(const [key,family] of families){try{checkFamily(family);}catch{}
   // Neither a deadline nor caller retirement refunds retained identity or a late reservation.
   if(clock.utc>=family.sourceExpiresAt&&[...family.entries].every(entry=>entry.drains.size===0)&&Object.values(family.counts).every(row=>row.pending===0)){
    for(const entry of family.entries){clearTimeout(entry.timer);operations.delete(entry.token);}families.delete(key);
   }
  }
 }
 function metadata(entry){return {token:entry.token,remainingMs:remaining(entry),expiresAt:new Date(entry.family.publicExpiresAt).toISOString(),limits:{...caps}};}
 function capacity(principal){const active=[...operations.values()].filter(occupied);if(active.length>=maxActive||active.filter(entry=>entry.principal===principal).length>=maxPerPrincipal)limited();}
 function activate(entry){
  entry.generation++;entry.retired=false;entry.controller=new AbortController();
  const generation=entry.generation,clock=time();entry.timer=setTimeout(()=>{if(entry.generation!==generation||entry.retired)return;entry.family.reason??=deadline();stopFamily(entry.family);},Math.max(1,Math.min(entry.family.deadline-clock.mono,entry.sourceExpiresAt-clock.utc)));entry.timer.unref?.();
 }
 function begin(raw,principal,/** @type {{request?:any,expiresAt?:number}} */ {request,expiresAt}={}){
  if(closing)invalid();
  if(!exact(raw,['root','binding',...(Object.hasOwn(raw??{},'attemptId')?['attemptId']:[])])||Object.hasOwn(raw,'attemptId')&&!token(raw.attemptId)||!exact(raw.root,['quoteToken','routeId'])||!token(raw.root.quoteToken)||!routeId(raw.root.routeId)||typeof principal!=='string'||!principal||principal.length>256||!plain(raw.binding))invalid();
  const clock=time();if(!Number.isFinite(expiresAt)||expiresAt<=clock.utc)throw deadline();
  // The client nonce distinguishes deliberate attempts, never their authority or family ceiling.
  const root={quoteToken:raw.root.quoteToken,routeId:raw.root.routeId},normalized=canonical(raw.binding),original=routeRequest(request),identity=JSON.stringify({root,binding:normalized,...(Object.hasOwn(raw,'attemptId')?{attemptId:raw.attemptId}:{})}),familyKey=JSON.stringify([principal,root.quoteToken,root.routeId]);
  prune();let family=families.get(familyKey);
  if(family){if(!same(original,family.request)||expiresAt!==family.sourceExpiresAt)invalid();checkFamily(family);}
  // Retired tokens remain tombstones: delayed cleanup must never retire a resumed caller.
  for(const entry of family?.entries??[])if(entry.identity===identity&&!entry.retired)return metadata(entry);
  capacity(principal);if(operations.size>=maxRetained)limited();
  if(!family){family={request:original,sourceExpiresAt:expiresAt,deadline:clock.mono+timeoutMs,lastMonotonic:clock.mono,publicExpiresAt:Math.min(expiresAt,clock.utc+timeoutMs),reason:null,entries:new Set(),counts:Object.fromEntries(Object.keys(caps).map(provider=>[provider,{pending:0,spent:0}])),points:new Map(),roads:new Map([[root.quoteToken,{ids:new Set([root.routeId]),expiresAt}]])};families.set(familyKey,family);}
  const id=randomBytes(24).toString('base64url'),entry={token:id,principal,identity,root,binding:normalized,request:original,sourceExpiresAt:expiresAt,family,controller:new AbortController(),timer:undefined,generation:0,retired:true,retirementAdmissions:0,drains:new Set(),counts:family.counts,points:family.points,roads:family.roads};
  family.entries.add(entry);operations.set(id,entry);activate(entry);return metadata(entry);
 }
 // Three authenticated cleanup attempts can release capacity after API pacing is exhausted.
 // Admission is consumed before body work, including malformed attempts and retired-token replays.
 function admitRetirement(id,principal){
  if(!token(id)||typeof principal!=='string')return false;const entry=operations.get(id);
  if(!entry||entry.principal!==principal||entry.retirementAdmissions>=3)return false;
  entry.retirementAdmissions++;return true;
 }
 function retire(id,principal){
  if(!token(id)||typeof principal!=='string')invalid();const entry=operations.get(id);if(!entry||entry.principal!==principal)invalid();
  entry.retired=true;clearTimeout(entry.timer);entry.controller.abort(new PlanningLimitError('PLANNING_OPERATION',410,'Start a current trip search.'));
 }
 function acquire(id,principal){
  if(!token(id)||typeof principal!=='string')invalid();const entry=operations.get(id);if(!entry||entry.principal!==principal)invalid();checkEntry(entry);const generation=entry.generation,signal=entry.controller.signal,check=()=>checkEntry(entry,generation);
  const snapshotAllowance=()=>Object.fromEntries(Object.entries(entry.counts).map(([provider,value])=>[provider,{limit:caps[provider],pending:value.pending,spent:value.spent,remaining:caps[provider]-value.pending-value.spent}]));
  function admit(provider){
   check();if(!Object.hasOwn(entry.counts,provider))limited();const row=entry.counts[provider];if(row.pending+row.spent>=caps[provider])limited();row.pending++;let state='pending';
   // A completed durable reservation remains spent even if expiry occurred during its write.
   return {commit(){if(state!=='pending')return false;state='spent';row.pending--;row.spent++;return true;},release(){if(state!=='pending')return false;state='released';row.pending--;return true;}};
  }
  function addPoint(value){check();if(!plain(value)||!coordinates(value.coordinates))invalid();const key=coordinateKey(value),expiry=value.expiresAt===undefined?entry.sourceExpiresAt:typeof value.expiresAt==='string'?Date.parse(value.expiresAt):value.expiresAt;if(!Number.isFinite(expiry)||expiry<=time().utc)invalid();if(!entry.points.has(key)&&entry.points.size>=128)limited();entry.points.set(key,Math.min(entry.sourceExpiresAt,expiry,entry.points.get(key)??Infinity));}
  function authorizeRoute(raw,proofs=[]){
   check();const request=routeRequest(raw),base=entry.request;
   if(coordinateKey(request.origin)!==coordinateKey(base.origin)||coordinateKey(request.destination)!==coordinateKey(base.destination))invalid();
   if(!dense(proofs)||proofs.length>8)invalid();const promoted=new Map();
   for(const proof of proofs){if(!plain(proof)||!coordinates(proof.coordinates))invalid();const deadline=Date.parse(proof.expiresAt??'');if(!Number.isFinite(deadline)||deadline<=time().utc)invalid();const key=coordinateKey(proof);promoted.set(key,Math.min(entry.sourceExpiresAt,deadline,entry.points.get(key)??Infinity,promoted.get(key)??Infinity));}
   const allowed=new Map([...entry.points,...promoted]);
   const expected=base.waypoints??[],actual=request.waypoints??[];let index=0;const seen=new Set();
   for(const item of actual){const key=coordinateKey(item);if(seen.has(key)||key===coordinateKey(base.origin)||key===coordinateKey(base.destination))invalid();seen.add(key);if(index<expected.length&&key===coordinateKey(expected[index]))index++;else if(!(allowed.get(key)>time().utc)||expected.some(point=>coordinateKey(point)===key))invalid();}
   if(index!==expected.length||[...promoted.keys()].some(key=>!seen.has(key)))invalid();
   if(allowed.size>128)limited();check();
   for(const [key,expiry]of promoted)entry.points.set(key,expiry);
   return structuredClone(request);
  }
  function preflightRoad(){check();if(entry.roads.size>=24)limited();}
  function trackDrain(promise){check();const actual=Promise.resolve(promise);entry.drains.add(actual);void actual.then(()=>entry.drains.delete(actual),()=>entry.drains.delete(actual));return actual;}
  function registerRoad(result,request){
   authorizeRoute(request);if(result?.status!=='ready'||!token(result.quoteToken)||!dense(result.routes)||result.routes.length<1||result.routes.length>3||result.routes.some(row=>!routeId(row?.id))||new Set(result.routes.map(row=>row.id)).size!==result.routes.length)invalid();
   const expiry=Date.parse(result.quoteExpiresAt??'');if(!Number.isFinite(expiry)||expiry<=time().utc)invalid();const existing=entry.roads.get(result.quoteToken),ids=new Set(result.routes.map(row=>row.id));
   if(existing){if(existing.ids.size!==ids.size||[...ids].some(id=>!existing.ids.has(id)))invalid();return;}
   if(entry.roads.size>=24)limited();entry.roads.set(result.quoteToken,{ids,expiresAt:Math.min(expiry,entry.sourceExpiresAt)});
  }
  function assertRoad(root){check();if(!exact(root,['quoteToken','routeId'])||!token(root.quoteToken)||!routeId(root.routeId))invalid();const road=entry.roads.get(root.quoteToken);if(!road||!road.ids.has(root.routeId)||road.expiresAt<=time().utc)invalid();}
  function observe(result){
   check();if(!['ready','no-data','partial'].includes(result?.status))return;
   const points=new Map(),clock=time().utc;
   const expiry=(value,parent)=>{let deadline=parent;for(const key of ['expiresAt','quoteExpiresAt','pointExpiresAt','stationExpiresAt'])if(value?.[key]!==undefined&&value[key]!==null){const time=typeof value[key]==='number'?value[key]:Date.parse(value[key]);if(!Number.isFinite(time))return -Infinity;deadline=Math.min(deadline,time);}return deadline;};
   const point=(value,deadline)=>{if(coordinates(value)&&deadline>clock){const key=coordinateKey(value);points.set(key,Math.min(deadline,points.get(key)??Infinity));}};
   const collect=(source,parent)=>{
    const deadline=expiry(source,parent);
    for(const row of (Array.isArray(source.hotels)?source.hotels:[]).slice(0,128))point(row?.coordinates,expiry(row,deadline));
    for(const row of (Array.isArray(source.candidates)?source.candidates:[]).slice(0,128))point(row?.coordinates??row?.point?.coordinates,expiry(row,deadline));
    for(const row of (Array.isArray(source.stations)?source.stations:[]).slice(0,128)){const value=row?.coordinates;point(Array.isArray(value)?value:plain(value)?[value.lon,value.lat]:null,expiry(row,deadline));}
   };
   collect(result,entry.sourceExpiresAt);
   // Only explicit successful corridor rows contribute points; echoed context and geometry never do.
   for(const row of (Array.isArray(result.results)?result.results:[]).slice(0,128))if(['ready','no-data'].includes(row?.status))collect(row,expiry(result,entry.sourceExpiresAt));
   if(new Set([...entry.points.keys(),...points.keys()]).size>128)limited();
   for(const [key,expiry] of points)entry.points.set(key,Math.min(expiry,entry.points.get(key)??Infinity));
  }
  function assertBinding(raw){check();if(!plain(raw)||!Object.keys(raw).length)invalid();const normalized=canonical(raw);for(const [key,value] of Object.entries(normalized))if(!Object.hasOwn(entry.binding,key)||!same(value,entry.binding[key]))invalid();}
  const handle={token:id,signal,get principal(){return entry.principal;},get root(){return structuredClone(entry.root);},get binding(){return structuredClone(entry.binding);},get allowance(){return handle;},check,remainingMs:()=>remaining(entry,generation),snapshotAllowance,admit,trackDrain,authorizeRoute,preflightRoad,registerRoad,assertRoad,observe,addPoint,assertBinding};return handle;
 }
 function abortAll(){closing=true;for(const entry of operations.values()){clearTimeout(entry.timer);entry.controller.abort(new PlanningLimitError('PLANNING_OPERATION',410,'Start a current trip search.'));}}
 function dispose(){abortAll();operations.clear();families.clear();}
 function close(){
  if(closePromise)return closePromise;
  abortAll();
  const drains=[...operations.values()].flatMap(entry=>[...entry.drains]);
  closePromise=Promise.allSettled(drains).then(()=>{operations.clear();families.clear();});
  return closePromise;
 }
 return {begin,acquire,retire,admitRetirement,dispose,close};
}
