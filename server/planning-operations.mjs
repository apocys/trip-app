import {validateEvPriceQuery} from './ev-prices.mjs';
import {qualifiedReviewEnergy,qualifiedRetainedReviewEnergy,applyQualifiedEnergyChange} from './planning-review-energy.mjs';
import {isDeepStrictEqual} from 'node:util';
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
const same=isDeepStrictEqual;

/** Process-local source family and operation ceiling; persistent principal/global spend is owned by the provider ledger. */
export function createPlanningOperations({now=Date.now,monotonicNow=()=>performance.now(),timeoutMs=90000,maxActive=64,maxPerPrincipal=3,maxRetained=256,limits=DEFAULT_LIMITS}={}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>300000||!Number.isSafeInteger(maxActive)||maxActive<1||maxActive>256||!Number.isSafeInteger(maxPerPrincipal)||maxPerPrincipal<1||maxPerPrincipal>maxActive||!Number.isSafeInteger(maxRetained)||maxRetained<1||maxRetained>4096||!plain(limits)||Object.keys(limits).some(key=>!PROVIDERS.has(key)||!Number.isSafeInteger(limits[key])||limits[key]<0||limits[key]>128))throw new TypeError('Invalid planning operation configuration.');
 const caps=Object.freeze({...limits}),operations=new Map(),families=new Map(),reviews=new Map(),lineage=new Map();
 let closing=false,closePromise;
 const time=()=>{const utc=now(),mono=monotonicNow();if(!Number.isFinite(utc)||!Number.isFinite(mono))invalid();return {utc,mono};};
 function stopFamily(family){for(const entry of family.entries){entry.controller.abort(family.reason);clearTimeout(entry.timer);}}
 function checkFamily(family){
  const clock=time();if(clock.mono<family.lastMonotonic)family.reason??=new PlanningLimitError('PLANNING_OPERATION',410,'Start a current trip search.');
  family.lastMonotonic=Math.max(family.lastMonotonic,clock.mono);
  if(family.protocol===2&&clock.utc<family.lastUtc)family.reason??=new PlanningLimitError('PLANNING_OPERATION',410,'Start a current trip search.');family.lastUtc=Math.max(family.lastUtc,clock.utc);
  if((family.protocol!==2&&clock.mono>=family.deadline)||clock.utc>=family.sourceExpiresAt)family.reason??=deadline();
  if(family.reason){stopFamily(family);throw family.reason;}
 }
 function checkEntry(entry,generation=entry.generation){
  if(closing)invalid();
  if(generation!==entry.generation||entry.retired)invalid();checkFamily(entry.family);
  if(entry.family.protocol===2&&(time().mono>=entry.deadline||time().utc>=entry.sourceExpiresAt)){entry.controller.abort(deadline());clearTimeout(entry.timer);}
  if(entry.controller.signal.aborted)throw entry.controller.signal.reason??deadline();
 }
 function remaining(entry,generation=entry.generation){checkEntry(entry,generation);const clock=time();return Math.max(0,Math.floor(Math.min(entry.deadline-clock.mono,entry.sourceExpiresAt-clock.utc)));}
 const occupied=entry=>entry.drains.size>0||!entry.retired&&!entry.controller.signal.aborted;
 function prune(){
  const clock=time();for(const [token,row]of lineage)if(clock.utc>=row.expiresAt)lineage.delete(token);for(const [key,family] of families){try{checkFamily(family);}catch{}
   // Neither a deadline nor caller retirement refunds retained identity or a late reservation.
   if(clock.utc>=family.sourceExpiresAt&&[...family.entries].every(entry=>entry.drains.size===0)&&Object.values(family.counts).every(row=>row.pending===0)){
    for(const entry of family.entries){clearTimeout(entry.timer);operations.delete(entry.token);}families.delete(key);if(family.review)reviews.delete(family.review);
   }
  }
 }
 function metadata(entry){return {token:entry.token,remainingMs:remaining(entry),expiresAt:new Date(entry.publicExpiresAt).toISOString(),limits:{...caps}};}
 function capacity(principal){const active=[...operations.values()].filter(occupied);if(active.length>=maxActive||active.filter(entry=>entry.principal===principal).length>=maxPerPrincipal)limited();}
 function activate(entry){
  entry.generation++;entry.retired=false;entry.controller=new AbortController();
  const generation=entry.generation,clock=time();entry.timer=setTimeout(()=>{if(entry.generation!==generation||entry.retired)return;if(entry.family.protocol===2)entry.controller.abort(deadline());else{entry.family.reason??=deadline();stopFamily(entry.family);}},Math.max(1,Math.min(entry.deadline-clock.mono,entry.sourceExpiresAt-clock.utc)));entry.timer.unref?.();
 }
 function begin(raw,principal,/** @type {{request?:any,expiresAt?:number}} */ {request,expiresAt}={}){
  if(closing)invalid();
  if(!exact(raw,['root','binding',...(Object.hasOwn(raw??{},'version')?['version']:[]),...(Object.hasOwn(raw??{},'attemptId')?['attemptId']:[])])||Object.hasOwn(raw,'version')&&raw.version!==2||Object.hasOwn(raw,'attemptId')&&!token(raw.attemptId)||!exact(raw.root,['quoteToken','routeId'])||!token(raw.root.quoteToken)||!routeId(raw.root.routeId)||typeof principal!=='string'||!principal||principal.length>256||!plain(raw.binding))invalid();
  const clock=time();if(!Number.isFinite(expiresAt)||expiresAt<=clock.utc)throw deadline();
  // The client nonce distinguishes deliberate attempts, never their authority or family ceiling.
  const root={quoteToken:raw.root.quoteToken,routeId:raw.root.routeId},normalized=canonical(raw.binding),original=routeRequest(request),identity=JSON.stringify({root,binding:normalized,...(Object.hasOwn(raw,'attemptId')?{attemptId:raw.attemptId}:{})}),familyKey=JSON.stringify([principal,root.quoteToken,root.routeId]);
  prune();if(lineage.has(root.quoteToken))invalid();let family=families.get(familyKey);
  if(raw.version===2&&(!dense(normalized.originalStops)||normalized.originalStops.length>8||normalized.options?.generate!==true||!same(normalized.originalStops.map(stop=>stop?.point?.coordinates),(original.waypoints??[]).map(point=>point.coordinates))))invalid();
  if(family){if(family.protocol!==(raw.version??1)||family.protocol===2&&!same(family.binding,normalized))invalid();if(!same(original,family.request)||expiresAt!==family.sourceExpiresAt)invalid();checkFamily(family);}
  // Retired tokens remain tombstones: delayed cleanup must never retire a resumed caller.
  for(const entry of family?.entries??[])if(entry.identity===identity&&!entry.retired)return metadata(entry);
  capacity(principal);if(operations.size>=maxRetained)limited();
  if(!family){family=/** @type {any} */({protocol:raw.version??1,root:structuredClone(root),binding:structuredClone(normalized),review:null,reviewState:null,hotelTokens:new Set(),stationTokens:new Set(),lastUtc:clock.utc,request:original,sourceExpiresAt:expiresAt,deadline:clock.mono+timeoutMs,lastMonotonic:clock.mono,publicExpiresAt:Math.min(expiresAt,clock.utc+timeoutMs),reason:null,entries:new Set(),counts:Object.fromEntries(Object.keys(caps).map(provider=>[provider,{pending:0,spent:0}])),points:new Map(),roads:new Map([[root.quoteToken,{ids:new Set([root.routeId]),expiresAt}]])});families.set(familyKey,family);}
  const id=randomBytes(24).toString('base64url'),entry=/** @type {any} */({deadline:family.deadline,publicExpiresAt:family.publicExpiresAt,choice:null,comparison:null,token:id,principal,identity,root,binding:normalized,request:original,sourceExpiresAt:expiresAt,family,controller:new AbortController(),timer:undefined,generation:0,retired:true,retirementAdmissions:0,drains:new Set(),counts:family.counts,points:family.points,roads:family.roads});
  family.entries.add(entry);operations.set(id,entry);activate(entry);return metadata(entry);
 }
 // Three authenticated cleanup attempts can release capacity after API pacing is exhausted.
 // Admission is consumed before body work, including malformed attempts and retired-token replays.
 function admitRetirement(id,principal){
  if(!token(id)||typeof principal!=='string')return false;const entry=operations.get(id);
  if(!entry||entry.principal!==principal||entry.retirementAdmissions>=3)return false;
  entry.retirementAdmissions++;return true;
 }
 function retire(id,principal,ack={}){
  if(!token(id)||typeof principal!=='string')invalid();const entry=operations.get(id);if(!entry||entry.principal!==principal)invalid();
  const pending=entry.family.reviewState?.pending;if(Object.keys(ack).length){if(!exact(ack,['version','preview'])||ack.version!==2||!entry.choice||pending?.owner!==id||pending.preview!==ack.preview)invalid();if(!entry.retired)checkEntry(entry);pending.acknowledged=true;}else if(pending?.owner===id)entry.family.reviewState.pending=null;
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
   if(entry.choice){const current=entry.family.reviewState;if(!current||current.version!==entry.choice.planVersion)invalid();const candidate=reviewCandidates(current).find(row=>row.id===entry.choice.planId),stops=candidate.journey.context.stops.map(stop=>stop.id===entry.choice.stopId?{...stop,point:entry.choice.quote.point}:stop);if(!same(request.origin.coordinates,base.origin.coordinates)||!same(request.destination.coordinates,base.destination.coordinates)||!same((request.waypoints??[]).map(point=>point.coordinates),stops.map(stop=>stop.point.coordinates)))invalid();}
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
   if(entry.roads.size>=24)limited();entry.roads.set(result.quoteToken,{ids,expiresAt:Math.min(expiry,entry.sourceExpiresAt)});if(lineage.size>=maxRetained*24)limited();lineage.set(result.quoteToken,{family:entry.family,expiresAt:expiry});
  }
  function assertRoad(root){check();if(!exact(root,['quoteToken','routeId'])||!token(root.quoteToken)||!routeId(root.routeId))invalid();const road=entry.roads.get(root.quoteToken);if(!road||!road.ids.has(root.routeId)||road.expiresAt<=time().utc)invalid();}
  function observe(result){
   check();if(!['ready','no-data','partial'].includes(result?.status))return;
   if(entry.family.protocol===2&&token(result.quoteToken)&&Array.isArray(result.hotels))entry.family.hotelTokens.add(result.quoteToken);
   if(entry.family.protocol===2&&token(result.stationToken)&&Array.isArray(result.stations))entry.family.stationTokens.add(result.stationToken);
   const points=new Map(),clock=time().utc;
   const expiry=(value,parent)=>{let deadline=parent;for(const key of ['expiresAt','quoteExpiresAt','pointExpiresAt','stationExpiresAt','fuelExpiresAt'])if(value?.[key]!==undefined&&value[key]!==null){const time=typeof value[key]==='number'?value[key]:Date.parse(value[key]);if(!Number.isFinite(time))return -Infinity;deadline=Math.min(deadline,time);}return deadline;};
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
   entry.family.discoveryExpiresAt=Math.min(entry.family.discoveryExpiresAt??Infinity,expiry(result,entry.sourceExpiresAt),...points.values());
  }
  function recordEnergy(path,input,result){
   check();if(entry.family.protocol!==2||!['/api/fuel-purchase-plan','/api/ev/arrival-preview','/api/ev/session-estimates'].includes(path)||result?.status!=='ready')return;
   const expiry=Date.parse(result.quoteExpiresAt??result.sessionExpiresAt??'');if(!Number.isFinite(expiry)||expiry<=time().utc)invalid();
   entry.energyPackets??=[];if(entry.energyPackets.length>=32)limited();const arrival=path==='/api/ev/session-estimates'?entry.sessionAuthorizations?.get(JSON.stringify(input)):null;if(path==='/api/ev/session-estimates'&&entry.binding.options?.evPlan===true&&!arrival)invalid();entry.energyPackets.push({path,input:structuredClone(input),result:structuredClone(result),expiry:Math.min(expiry,entry.sourceExpiresAt),...(arrival?{arrival:structuredClone(arrival)}:{})});
  }
  function assertEvSession(input,point){
   check();if(entry.family.protocol!==2||entry.binding.options?.evPlan!==true)return;
   const declaration=entry.binding.options.evDeclaration;if(!declaration||!entry.family.stationTokens.has(input.stationToken))invalid();
   // Keep the provider's normalized immutable declarations and the separately
   // issued exact arrival prefix. Default fields and tariff order are equivalent.
   let requested,declared;try{const {stationToken,...query}=input;requested=validateEvPriceQuery(query);declared=validateEvPriceQuery({stationId:'planning-declaration',vehicleId:declaration.vehicleId,socStart:0,socEnd:declaration.targetSoc,startTimeMinutes:0,tariffIds:declaration.tariffIds,maxMonthlyFees:declaration.maxMonthlyFees,language:declaration.language});}catch{invalid();}
   if('missing' in requested||'missing' in declared)invalid();for(const field of ['vehicleId','socEnd','tariffIds','maxMonthlyFees','language'])if(!same(requested[field],declared[field]))invalid();
   // Only this execution's actually published private prefix can derive SOC
   // and clock. A previous generation/action packet cannot authorize a quote.
   const arrival=[...(entry.energyPackets??[])].reverse().find(row=>row.path==='/api/ev/arrival-preview'&&row.expiry>time().utc&&same(row.input.journey.context.stops.find(stop=>stop.id===row.input.stopId)?.point.coordinates,point?.coordinates));
   if(!arrival||arrival.result.socStart!==input.socStart||arrival.result.startTimeMinutes!==input.startTimeMinutes)invalid();
   assertRoad({quoteToken:arrival.input.journey.energy.quoteToken,routeId:arrival.input.journey.energy.routeIds[0]});entry.sessionAuthorizations??=new Map();if(entry.sessionAuthorizations.size>=9&&!entry.sessionAuthorizations.has(JSON.stringify(input)))limited();entry.sessionAuthorizations.set(JSON.stringify(input),structuredClone(arrival));
  }
  function assertBinding(raw){check();if(!plain(raw)||!Object.keys(raw).length)invalid();const normalized=canonical(raw);for(const [key,value] of Object.entries(normalized))if(!Object.hasOwn(entry.binding,key)||!same(value,entry.binding[key]))invalid();}
  const handle={token:id,signal,get principal(){return entry.principal;},get root(){return structuredClone(entry.root);},get binding(){return structuredClone(entry.binding);},get sourceExpiresAt(){return entry.sourceExpiresAt;},get allowance(){return handle;},check,remainingMs:()=>remaining(entry,generation),snapshotAllowance,admit,trackDrain,authorizeRoute,preflightRoad,registerRoad,assertRoad,observe,addPoint,assertBinding,recordEnergy,assertEvSession,recordComparison(raw,result){check();assertChoiceComparison(entry,raw);entry.comparison={raw:structuredClone(raw),result:structuredClone(result)};entry.comparisons??=new Map();const key=JSON.stringify(raw.candidates.map(row=>row.id));if(entry.comparisons.size>=3&&!entry.comparisons.has(key))limited();entry.comparisons.set(key,entry.comparison);},assertChoiceComparison(raw){check();assertChoiceComparison(entry,raw);}};return handle;
 }

 // Review packets are only minted from a comparison completed by this very
 // server action. Caller JSON selects private sources; it never creates them.
 function reviewCandidates(state){return (state.comparisons??[state.comparison]).flatMap(row=>row.candidates);}
 function requestComparisons(raw,choices=false){
  const grouped=Object.hasOwn(raw??{},'comparisons'),field=grouped?'comparisons':'comparison';if(!exact(raw,['version',field,...(choices?['choices']:[])])||raw.version!==2)invalid();const rows=grouped?raw.comparisons:[raw.comparison];if(!dense(rows)||!rows.length||rows.length>3||rows.some(row=>!dense(row?.candidates)||!row.candidates.length||row.candidates.length>3))invalid();
  if(grouped&&rows.some(row=>row.mode!==undefined)||!grouped&&rows[0]?.mode!=='roads-stays')invalid();const ids=rows.flatMap(row=>row.candidates.map(candidate=>candidate.id));if(ids.length>3||new Set(ids).size!==ids.length)invalid();return rows;
 }
 function actualComparisons(entry,raw,choices=false){const rows=requestComparisons(raw,choices);if(choices&&entry.comparisons?.size!==rows.length)invalid();for(const row of rows){const issued=entry.comparisons?.get(JSON.stringify(row.candidates.map(candidate=>candidate.id)))??entry.comparison;if(!issued||!same(row,issued.raw))invalid();}return rows;}
 function reviewEnergy(entry,candidate,assessment){
  const retained=entry.binding.options.retainedEnergy;
  if(!retained)return qualifiedReviewEnergy(candidate,entry.energyPackets??[],entry.binding.options,time().utc);
  if(!dense(retained.stops)||retained.stops.some(row=>!entry.binding.originalStops.some(stop=>stop.id===row.id&&same(stop.point,row.point))))invalid();
  return qualifiedRetainedReviewEnergy(candidate,retained,assessment,time().utc);
 }
 function assertChoiceComparison(entry,raw){
  if(!entry.choice)return;
  const state=entry.family.reviewState,choice=entry.choice;if(!state||state.version!==choice.planVersion)invalid();
  const group=(state.comparisons??[state.comparison]).find(row=>same(row.candidates.map(candidate=>candidate.id),raw?.candidates?.map(candidate=>candidate.id)));if(!group)invalid();
  const expected=structuredClone(group),candidate=expected.candidates.find(row=>row.id===choice.planId);if(!candidate){if(!same(raw,expected))invalid();return;}
  const actual=raw.candidates.find(row=>row.id===choice.planId),basic=expected.mode==='roads-stays',road=basic?actual?.journey?.road:{quoteToken:actual?.journey?.energy?.quoteToken,routeId:actual?.journey?.energy?.routeIds?.[0]},oldRoad=basic?candidate.journey.road:{quoteToken:candidate.journey.energy.quoteToken,routeId:candidate.journey.energy.routeIds[0]},row=entry.roads.get(road?.quoteToken);if(!row||!row.ids.has(road.routeId)||row.expiresAt<=time().utc||same(road,oldRoad))invalid();
  if(basic)candidate.journey.road=structuredClone(road);else{candidate.journey.energy.quoteToken=road.quoteToken;candidate.journey.energy.routeIds=[road.routeId];candidate.journey.energy.stops=candidate.journey.energy.stops.map(stop=>stop.id===choice.stopId?{...stop,point:structuredClone(choice.quote.point)}:stop);}
  candidate.journey.context.stops=candidate.journey.context.stops.map(stop=>stop.id===choice.stopId?{...stop,point:structuredClone(choice.quote.point),phone:choice.phone??null,sourceUrl:choice.sourceUrl??null}:stop);
  candidate.stays=candidate.stays.map(stay=>stay.stopId===choice.stopId?{...stay,quote:Object.fromEntries(['quoteToken','hotelId','offerId','childAges','guestNationality'].map(key=>[key,structuredClone(choice.quote[key])]))}:stay);
  if(!basic){try{const fresh=reviewEnergy(entry,actual,state.assessment);applyQualifiedEnergyChange(candidate,actual,state.energyOwned.get(candidate.id),fresh);}catch{invalid();}}
  const withoutContacts=value=>{const copy=structuredClone(value);for(const candidate of copy.candidates)for(const stop of candidate.journey.context.stops)if(stop.id===choice.stopId&&candidate.id===choice.planId){delete stop.phone;delete stop.sourceUrl;}return copy;};
  if(!same(withoutContacts(raw),withoutContacts(expected)))invalid();
 }
 function reviewOwned(raw,principal){
  if(raw?.version!==2||!token(raw.review)||typeof principal!=='string')invalid();prune();const family=reviews.get(raw.review);if(!family||family.principal!==principal||!family.reviewState)invalid();checkFamily(family);return family;
 }
 function sourceCheck(family,quote,validate){
  if(!family.hotelTokens.has(quote?.quoteToken)||typeof validate!=='function')invalid();const proof=validate(structuredClone(quote));if(!Number.isFinite(proof?.expiresAt)||proof.expiresAt<=time().utc)invalid();return Math.min(proof.expiresAt,family.sourceExpiresAt);
 }
 function assertReviewSources(family,state,validate){
  if(state.expiry<=time().utc)invalid();for(const candidate of reviewCandidates(state)){for(const stop of candidate.journey.context.stops)if(!family.binding.originalStops.some(row=>row.id===stop.id)&&!(family.points.get(coordinateKey(stop.point))>time().utc))invalid();const root=candidate.journey.road??{quoteToken:candidate.journey.energy.quoteToken,routeId:candidate.journey.energy.routeIds[0]},road=family.roads.get(root.quoteToken);if(!road||!road.ids.has(root.routeId)||road.expiresAt<=time().utc)invalid();for(const stay of candidate.stays){const stop=candidate.journey.context.stops.find(row=>row.id===stay.stopId);if(stay.quote&&!family.binding.originalStops.some(row=>row.id===stop.id))sourceCheck(family,{...stay.quote,point:stop.point,checkin:stop.checkin,checkout:stop.checkout,party:stop.party},validate);}}
 }
 function registerReview(id,principal,raw,validate,validateCandidate=null){
  const h=acquire(id,principal),entry=operations.get(id),family=entry.family;h.check();
  if(family.protocol!==2||family.reviewState||!dense(raw?.choices)||raw.choices.length>72)invalid();const comparisons=actualComparisons(entry,raw,true),candidates=comparisons.flatMap(row=>row.candidates),original=family.binding.originalStops,choiceIds=new Set(),energyOwned=new Map();let expiry=Math.min(family.sourceExpiresAt,family.discoveryExpiresAt??Infinity);
  for(const comparison of comparisons){const completed=entry.comparisons?.get(JSON.stringify(comparison.candidates.map(row=>row.id)))??entry.comparison;expiry=Math.min(expiry,Date.parse(completed.result.quoteExpiresAt??''));}
  if(!Number.isFinite(expiry)||expiry<=time().utc)invalid();
  for(const candidate of candidates){
   const stops=candidate.journey.context.stops;if(!dense(stops)||stops.length>8||candidate.stays.length>2)invalid();const diningProof=validateCandidate?.(candidate);if(diningProof?.expiresAt!==null&&diningProof?.expiresAt!==undefined)expiry=Math.min(expiry,Date.parse(diningProof.expiresAt));let index=0;
   for(const stop of stops){if(original[index]?.id===stop.id){if(!same(stop,original[index]))invalid();index++;}else if(original.some(row=>row.id===stop.id))invalid();else{const pointExpiry=family.points.get(coordinateKey(stop.point));if(!Number.isFinite(pointExpiry)||pointExpiry<=time().utc)invalid();expiry=Math.min(expiry,pointExpiry);}}
   if(index!==original.length)invalid();
   for(const stay of candidate.stays){const stop=stops.find(row=>row.id===stay.stopId);if(!stop)invalid();if(!original.some(row=>row.id===stop.id)){if(stop.kind!=='stay'||!stay.quote)invalid();expiry=Math.min(expiry,sourceCheck(family,{...stay.quote,point:stop.point,checkin:stop.checkin,checkout:stop.checkout,party:stop.party},validate));}}
   if(candidate.journey.energy){try{const completed=entry.comparisons?.get(JSON.stringify(comparisons.find(row=>row.candidates.some(value=>value.id===candidate.id)).candidates.map(row=>row.id)))??entry.comparison,proof=reviewEnergy(entry,candidate,completed.result);if(proof.kind!=='retained'&&proof.slots.some(slot=>original.some(row=>row.id===slot.stopId)))invalid();energyOwned.set(candidate.id,proof);expiry=Math.min(expiry,proof.expiry);}catch{invalid();}}
  }
  const choices=new Map();for(const choice of raw.choices){
   if(!exact(choice,['id','planId','stopId','quote'])||typeof choice.id!=='string'||choice.id.length>200||choiceIds.has(choice.id))invalid();choiceIds.add(choice.id);
   const candidate=candidates.find(row=>row.id===choice.planId),stop=candidate?.journey.context.stops.find(row=>row.id===choice.stopId);
   if(!stop||stop.kind!=='stay'||stop.reservation!=='planned'||original.some(row=>row.id===stop.id)||!same(choice.quote?.party,stop.party)||choice.quote?.checkin!==stop.checkin||choice.quote?.checkout!==stop.checkout)invalid();
   const deadline=sourceCheck(family,choice.quote,validate);choices.set(choice.id,{...structuredClone(choice),expiresAt:Math.min(expiry,deadline)});
  }
  family.review=randomBytes(24).toString('base64url');family.principal=principal;family.reviewState={comparison:structuredClone(comparisons[0]),comparisons:structuredClone(comparisons),energyOwned,assessment:structuredClone(entry.comparison.result),version:0,expiry,choices,pending:null,published:new Map()};reviews.set(family.review,family);return {version:2,review:family.review,planVersion:0,expiresAt:new Date(expiry).toISOString()};
 }
 function beginChoice(raw,principal,validate){
  if(!exact(raw,['version','review','planId','stopId','choiceId','planVersion','attemptId'])||!token(raw.attemptId))invalid();const family=reviewOwned(raw,principal),state=family.reviewState,choice=state.choices.get(raw.choiceId);
  if(!choice||raw.planVersion!==state.version||choice.planId!==raw.planId||choice.stopId!==raw.stopId||state.expiry<=time().utc||choice.expiresAt<=time().utc)invalid();
  assertReviewSources(family,state,validate);const candidate=reviewCandidates(state).find(row=>row.id===choice.planId),selected=candidate.stays.find(row=>row.stopId===choice.stopId);if(same(selected.quote,Object.fromEntries(['quoteToken','hotelId','offerId','childAges','guestNationality'].map(key=>[key,choice.quote[key]])))&&same(candidate.journey.context.stops.find(row=>row.id===choice.stopId).point.coordinates,choice.quote.point.coordinates))invalid();if(!family.counts.routing||family.counts.routing.pending+family.counts.routing.spent>=caps.routing)limited();
  const sourceExpiry=Math.min(state.expiry,choice.expiresAt,sourceCheck(family,choice.quote,validate));
  const identity=JSON.stringify(raw);for(const entry of family.entries)if(entry.choice&&entry.attemptId===raw.attemptId&&entry.identity!==identity)invalid();for(const entry of family.entries)if(entry.choice&&entry.identity===identity){if(entry.retired||entry.controller.signal.aborted)invalid();return {...metadata(entry),version:2};}
  if([...family.entries].some(entry=>entry.choice&&occupied(entry)))limited();capacity(principal);if(operations.size>=maxRetained)limited();const clock=time();
  const id=randomBytes(24).toString('base64url'),entry=/** @type {any} */({token:id,principal,identity,root:structuredClone(family.root),binding:family.binding,request:family.request,sourceExpiresAt:sourceExpiry,family,controller:new AbortController(),timer:undefined,generation:0,retired:true,retirementAdmissions:0,drains:new Set(),counts:family.counts,points:family.points,roads:family.roads,deadline:Math.min(clock.mono+timeoutMs,clock.mono+sourceExpiry-clock.utc),publicExpiresAt:Math.min(clock.utc+timeoutMs,sourceExpiry),choice:{...choice,planVersion:raw.planVersion},attemptId:raw.attemptId,comparison:null});
  state.pending=null;family.entries.add(entry);operations.set(id,entry);activate(entry);return {...metadata(entry),version:2};
 }
 function qualifiedChoiceAssessment(comparisons,result,planId){
  const candidate=comparisons.flatMap(row=>row.candidates).find(row=>row.id===planId),basic=candidate?.journey?.road!==undefined;
  if(!candidate||!['ready','incomplete'].includes(result?.status)||!dense(result.plans)||!dense(result.candidateContexts))invalid();
  const contexts=result.candidateContexts.filter(row=>row.candidateId===planId),rows=result.plans.filter(row=>row.candidateId===planId),roadId=basic?candidate.journey.road.routeId:candidate.journey.energy.routeIds[0];
  if(contexts.length!==1||!dense(contexts[0].roads)||contexts[0].roads.length!==1||contexts[0].roads[0].id!==roadId||rows.length!==1)invalid();
  const row=rows[0],cap=basic?candidate.journey.context.totalBudgetCents:candidate.journey.energy.ranking?.maxCashCostCents,maxExtra=candidate.journey.energy?.ranking?.maxExtraSeconds;
  if(typeof row.planId!=='string'||!row.planId||!Number.isSafeInteger(row.elapsedSeconds)||row.elapsedSeconds<0||row.elapsedSeconds>366*86400||row.budgetStatus==='exceeded'||cap!=null&&(!Number.isSafeInteger(row.knownSubtotalCents)||row.knownSubtotalCents>cap))invalid();
  if(basic){if((candidate.journey.context.meals?.meals?.length||(candidate.journey.context.meals?.stayDining??[]).some(host=>host.events?.length))&&row.mealsEligible!==true)invalid();}
  else{
   if(row.constraintsComplete!==true||!dense(row.unknownConstraints)||row.unknownConstraints.length||!Number.isSafeInteger(row.extraSeconds)||maxExtra!=null&&row.extraSeconds>maxExtra)invalid();
   // Unknown whole-trip costs deliberately remain reviewable. Infeasible or
   // exceeded constraints are never converted into that partial-cost exception.
   if(row.eligible!==true&&!(row.eligible===false&&row.budgetStatus==='unverified'&&result.completeComparable===false&&row.cashCostCents===null&&dense(row.unknownComponents)&&row.unknownComponents.length))invalid();
   for(const meal of candidate.journey.context.meals?.meals??[]){const timing=row.timingRows?.filter(value=>value.stopId===meal.stopId);if(!timing||timing.length!==1||timing[0].mealTiming?.status!=='fits')invalid();}
   for(const host of candidate.journey.context.meals?.stayDining??[]){const timing=row.timingRows?.filter(value=>value.stopId===host.hostStopId);if(!timing||timing.length!==1||timing[0].stayDining?.status!=='fits'||host.events.some(event=>!timing[0].stayDining.events?.some(row=>row.id===event.id&&row.status==='fits')))invalid();}
  }
  return candidate;
 }
 function prepareChoice(id,principal,raw,validate,validateCandidate=null){
  const h=acquire(id,principal),entry=operations.get(id),family=entry.family,state=family.reviewState;h.check();if(!entry.choice||state.version!==entry.choice.planVersion)invalid();
  const comparisons=actualComparisons(entry,raw);if(!same(comparisons.map(row=>row.candidates.map(candidate=>candidate.id)),state.comparisons.map(row=>row.candidates.map(candidate=>candidate.id))))invalid();sourceCheck(family,entry.choice.quote,validate);for(const comparison of comparisons)assertChoiceComparison(entry,comparison);
  const changedGroup=comparisons.find(row=>row.candidates.some(candidate=>candidate.id===entry.choice.planId)),completed=entry.comparisons?.get(JSON.stringify(changedGroup.candidates.map(candidate=>candidate.id)))??entry.comparison,changedAssessment=completed.result;
  const changedCandidate=qualifiedChoiceAssessment(comparisons,changedAssessment,entry.choice.planId);const diningProof=validateCandidate?.(changedCandidate,h);h.check();
  const energyOwned=new Map(state.energyOwned);let expiry=Math.min(state.expiry,entry.choice.expiresAt);if(diningProof?.expiresAt!==null&&diningProof?.expiresAt!==undefined)expiry=Math.min(expiry,Date.parse(diningProof.expiresAt));for(const comparison of comparisons){const completed=entry.comparisons?.get(JSON.stringify(comparison.candidates.map(candidate=>candidate.id)))??entry.comparison;expiry=Math.min(expiry,Date.parse(completed.result.quoteExpiresAt??''));for(const candidate of comparison.candidates)if(candidate.id===entry.choice.planId&&candidate.journey.energy){let proof;try{proof=reviewEnergy(entry,candidate,completed.result);}catch{invalid();}energyOwned.set(candidate.id,proof);expiry=Math.min(expiry,proof.expiry);}}
  if(!Number.isFinite(expiry)||expiry<=time().utc)invalid();const preview=randomBytes(24).toString('base64url');state.pending={preview,owner:id,acknowledged:false,version:state.version,comparison:structuredClone(comparisons[0]),comparisons:structuredClone(comparisons),energyOwned,assessment:structuredClone(changedAssessment),choice:entry.choice,expiry};return {version:2,preview,planVersion:state.version,expiresAt:new Date(expiry).toISOString()};
 }
 function discardChoice(raw,principal){
  if(!exact(raw,['version','review','preview','planVersion']))invalid();const family=reviewOwned(raw,principal),state=family.reviewState;if(!token(raw.preview)||raw.planVersion!==state.version||state.pending?.preview!==raw.preview)invalid();state.pending=null;return {version:2,planVersion:state.version,expiresAt:new Date(state.expiry).toISOString()};
 }
 function useChoice(raw,principal,validate,validateCandidate=null){
  if(!exact(raw,['version','review','preview','planVersion']))invalid();const family=reviewOwned(raw,principal),state=family.reviewState;
  assertReviewSources(family,state,validate);const published=state.published.get(raw.preview);if(published){if(published.fromVersion!==raw.planVersion||published.toVersion!==state.version||published.expiry<=time().utc)invalid();sourceCheck(family,published.choice.quote,validate);return {version:2,planVersion:published.toVersion,expiresAt:new Date(published.expiry).toISOString()};}
  const pending=state.pending;if(!pending||!pending.acknowledged||pending.preview!==raw.preview||pending.version!==raw.planVersion||state.version!==raw.planVersion||pending.expiry<=time().utc)invalid();sourceCheck(family,pending.choice.quote,validate);
  const changedCandidate=qualifiedChoiceAssessment(pending.comparisons,pending.assessment,pending.choice.planId),retained={check(){checkFamily(family);if(pending.expiry<=time().utc)invalid();},get binding(){return structuredClone(family.binding);},get principal(){return family.principal;},get root(){return structuredClone(family.root);},assertRoad(road){this.check();const source=family.roads.get(road.quoteToken);if(!source||!source.ids.has(road.routeId)||source.expiresAt<=time().utc)invalid();}};const diningProof=validateCandidate?.(changedCandidate,retained);retained.check();if(diningProof?.expiresAt!==null&&diningProof?.expiresAt!==undefined){pending.expiry=Math.min(pending.expiry,Date.parse(diningProof.expiresAt));if(!Number.isFinite(pending.expiry)||pending.expiry<=time().utc)invalid();}
  state.comparison=pending.comparison;state.comparisons=pending.comparisons;state.energyOwned=pending.energyOwned;state.assessment=pending.assessment;state.expiry=Math.min(state.expiry,pending.expiry);state.version++;state.published.set(pending.preview,{fromVersion:pending.version,toVersion:state.version,expiry:state.expiry,choice:pending.choice});state.pending=null;
  return {version:2,planVersion:state.version,expiresAt:new Date(state.expiry).toISOString()};
 }
 function reconcileChoice(raw,principal,validate){
  if(!exact(raw,['version','review','preview','planVersion']))invalid();const family=reviewOwned(raw,principal),state=family.reviewState;assertReviewSources(family,state,validate);
  const published=state.published.get(raw.preview);if(published){if(published.fromVersion!==raw.planVersion||published.toVersion!==state.version||published.expiry<=time().utc)invalid();sourceCheck(family,published.choice.quote,validate);return {version:2,planVersion:state.version,expiresAt:new Date(published.expiry).toISOString(),status:'published'};}
  const pending=state.pending;if(!pending||!pending.acknowledged||pending.preview!==raw.preview||pending.version!==raw.planVersion||state.version!==raw.planVersion||pending.expiry<=time().utc)invalid();sourceCheck(family,pending.choice.quote,validate);return {version:2,planVersion:state.version,expiresAt:new Date(pending.expiry).toISOString(),status:'pending'};
 }
 function abortAll(){closing=true;for(const entry of operations.values()){clearTimeout(entry.timer);entry.controller.abort(new PlanningLimitError('PLANNING_OPERATION',410,'Start a current trip search.'));}}
 function dispose(){abortAll();operations.clear();families.clear();reviews.clear();lineage.clear();}
 function close(){
  if(closePromise)return closePromise;
  abortAll();
  const drains=[...operations.values()].flatMap(entry=>[...entry.drains]);
  closePromise=Promise.allSettled(drains).then(()=>{operations.clear();families.clear();reviews.clear();lineage.clear();});
  return closePromise;
 }
 return {begin,acquire,retire,admitRetirement,registerReview,beginChoice,prepareChoice,useChoice,discardChoice,reconcileChoice,dispose,close};
}
