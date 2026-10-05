import {restaurantBreakCandidate} from '../public/restaurant-search.mjs';
import {normalizeTripMeals,mealIntentFromArea,tripPhysicalVisitCount} from '../public/trip-meals.mjs';
import {TICKET_LIMITS,checkTicketPublication} from './ticket-capacity.mjs';
import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {randomBytes} from 'node:crypto';
import {RequestError} from '../shared/planner.mjs';
import {validateRouteRequest} from './geography.mjs';
import {validRoad,validRoadResult,orderedGeometry} from './fuel-detours.mjs';
import {normalizeMealRoadContext,deriveMealRoadArea,deriveMealRoadAreas} from '../public/meal-road-position.mjs';
import {getMealPreparationContext} from '../public/meal-source-preparation.mjs';

const fail=()=>{throw new RequestError('Choose a current road and meal window.',[],'INVALID_PROVIDER_REQUEST');};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const samePoint=(a,b)=>a?.label===b?.label&&JSON.stringify(a?.coordinates)===JSON.stringify(b?.coordinates);
export function createMealRoadSearchService({getRouteEntry,provider,now=()=>Date.now()}){
 const areas=new Map();
 function road(input){
  if(!token(input.quoteToken)||typeof input.routeId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(input.routeId))fail();
  const entry=structuredClone(getRouteEntry(input));let request;try{request=validateRouteRequest(entry?.request);}catch{fail();}
  const selected=entry.routes?.find(row=>row.id===input.routeId),count=(request.waypoints?.length??0)+2,expiry=Math.min(entry.expiresAt,Date.parse(entry.result?.fetchedAt??'')+900000);
  const current=()=>Number.isFinite(expiry)&&expiry>now()&&validRoadResult(entry.result,request,now())&&selected&&validRoad(selected,count)&&orderedGeometry(selected.geometry.coordinates,request);
  if(!current())fail();return {entry,request,selected,expiry,current};
 }
 function prepare(raw){
  if(!exact(raw,['quoteToken','routeId','windowId','context'])||typeof raw.windowId!=='string'||!/^20\d{2}-\d{2}-\d{2}:(?:lunch|dinner)$/.test(raw.windowId))fail();
  const bound=road(raw);let context;try{context=normalizeMealRoadContext(raw.context);}catch{fail();}
  if(context.stops.length!==(bound.request.waypoints?.length??0)||context.stops.some((stop,index)=>!samePoint(stop.point,bound.request.waypoints[index])))fail();
  const base={road:{quoteToken:raw.quoteToken,routeId:raw.routeId},context,source:structuredClone(bound.entry.result.source),fetchedAt:bound.entry.result.fetchedAt,expiresAt:new Date(bound.expiry).toISOString()};
  return {bound,context,base};
 }
 function issuer(options,radiusMeters){
  if(!options.allowance)return null;
  const root=options.allowance.root,principal=options.principal;
  if(typeof principal!=='string'||!principal||principal.length>256||principal!==options.allowance.principal||!exact(root,['quoteToken','routeId'])||!token(root.quoteToken)||typeof root.routeId!=='string'||![500,1000,2000].includes(radiusMeters))fail();
  return {root:structuredClone(root),principal,radiusMeters};
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function assertIssuedAccess(stored,raw,options){
  if(stored.issuedFor&&!same(stored.issuedFor,issuer(options,raw.radiusMeters)))fail();
 }
 /** Shared exact allocation logic: inspection never publishes or renews records. */
 function allocation(store,base,positions,expiry,issuedFor,clock,makeToken){
  const rows=[],values=[];
  if(issuedFor)for(const stored of store.values())if(stored.expiresAt>clock&&stored.issuedFor?.principal===issuedFor.principal&&same(stored.issuedFor.root,issuedFor.root)&&same(stored.road,base.road)){
   if(stored.expiresAt!==expiry||stored.fetchedAt!==base.fetchedAt||!same(stored.source,base.source))fail();
  }
  for(const position of positions){
   let prior;
   if(issuedFor)for(const stored of [...store.values(),...rows.map(([_key,value])=>value)]){
    if(stored.expiresAt<=clock||!same(stored.issuedFor,issuedFor)||!same(stored.road,base.road)||!same(stored.context,base.context))continue;
    const {token:ignored,...derived}=stored.area;if(same(derived,position)){prior=stored;break;}
   }
   if(prior){values.push(structuredClone(prior.area));continue;}
   const value={...structuredClone(position),token:makeToken()};values.push(value);
   rows.push([value.token,{...structuredClone(base),area:structuredClone(value),expiresAt:expiry,...(issuedFor?{issuedFor:structuredClone(issuedFor)}:{})}]);
  }
  return {rows,values};
 }
 function issue(base,positions,expiry,issuedFor=null,options={}){
  checkRequest(options);const clock=now(),{rows,values}=allocation(areas,base,positions,expiry,issuedFor,clock,()=>randomBytes(24).toString('base64url'));
  checkTicketPublication(areas,rows,TICKET_LIMITS.meals,clock);checkRequest(options);
  for(const [key,value]of rows)areas.set(key,value);return values;
 }
 /** Simulate all branches on one private copy, including existing listings. */
 function admitCorridors(prepared,options={}){
  checkRequest(options);const clock=now(),snapshot=structuredClone(areas);let sequence=0,total=0,newAreas=0;
  const makeToken=()=>{let value;do{value='admission'+String(sequence++).padStart(23,'0');}while(snapshot.has(value));return value;};
  for(const branch of prepared){
   if(!branch.bound.current())fail();
   const positions=branch.windows.flatMap(row=>row.areas),issuedFor=issuer(options,branch.radiusMeters);
   if(!issuedFor)throw new PlanningLimitError('PLANNING_OPERATION',400,'Start a current trip search before checking meal composition.');
   const {rows}=allocation(snapshot,branch.base,positions,branch.bound.expiry,issuedFor,clock,makeToken);
   checkTicketPublication(snapshot,rows,TICKET_LIMITS.meals,clock);
   for(const [key,value]of rows)snapshot.set(key,value);
   total+=positions.length;newAreas+=rows.length;
  }
  checkRequest(options);return {areas:total,newAreas,reusedAreas:total-newAreas};
 }
 function area(raw){
  const {bound,context,base}=prepare(raw),derived=deriveMealRoadArea(bound.selected,context,raw.windowId);
  if(derived.status!=='ready')return {...base,...derived};
  return {...base,status:'ready',area:issue(base,[derived.area],bound.expiry)[0]};
 }
 /** Internal sampled-area issuance; coordinates remain private server choices. */
 function corridorAreas(raw){
  const {bound,context,base}=prepare(raw),derived=deriveMealRoadAreas(bound.selected,context,raw.windowId);
  return {...base,...derived,areas:derived.status==='ready'?issue(base,derived.areas,bound.expiry):[]};
 }
 /** Prepare the complete canonical agenda without issuing source authority. */
 function prepareCorridors(raw){
  if(!exact(raw,['quoteToken','routeId','context','meals','radiusMeters'])||![500,1000,2000].includes(raw.radiusMeters))fail();
  const {bound,context,base}=prepare({quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:`${raw.context?.departureDate}:lunch`});
  const snapshot={historical:false,origin:bound.request.origin,destination:bound.request.destination,stops:context.stops,selectedRouteId:raw.routeId,result:{...bound.entry.result,quoteToken:raw.quoteToken,quoteExpiresAt:base.expiresAt}};
  const preview=getMealPreparationContext({snapshot,departureDate:context.departureDate,schedule:context.schedule,mealPreferences:context.mealPreferences,foodPreferences:[],meals:raw.meals,radiusMeters:raw.radiusMeters},{now:now()});
  if(!['supported','fulfilled','no-meals'].includes(preview.status)||preview.existingNeedsReview||preview.timingIssues.length||preview.windows.some(row=>row.issues.length))fail();
  if(tripPhysicalVisitCount(preview.meals,context.stops)+preview.queryCount>8)throw new PlanningLimitError('PLANNING_ALLOWANCE',429,'This trip needs more than the supported eight stops.');
  const windows=preview.windows.filter(row=>row.willQuery).map(row=>({windowId:row.window.id,...deriveMealRoadAreas(bound.selected,context,row.window.id)}));
  if(windows.some(row=>row.status!=='ready'))fail();
  return {bound,base,windows,radiusMeters:raw.radiusMeters};
 }
 /** All areas for all windows are admitted in one publication transaction. */
 function issueCorridors(prepared,options={}){
  checkRequest(options);if(!prepared.bound.current())fail();
  const issuedFor=issuer(options,prepared.radiusMeters);
  const values=issue(prepared.base,prepared.windows.flatMap(row=>row.areas),prepared.bound.expiry,issuedFor,options);let offset=0;
  return prepared.windows.map(row=>{const count=row.areas.length,areas=values.slice(offset,offset+count);offset+=count;return {...prepared.base,...row,areas};});
 }
 function storedArea(raw){
  if(!exact(raw,['mealAreaToken','radiusMeters'])||!token(raw.mealAreaToken)||![500,1000,2000].includes(raw.radiusMeters))fail();
  const stored=areas.get(raw.mealAreaToken);if(!stored||stored.expiresAt<=now())fail();const bound=road(stored.road);
  return {stored,bound};
 }
 function areaWorkHint(raw){
  const {stored,bound}=storedArea(raw);
  if(typeof provider.queryWorkHint!=='function')return null;
  const hint=provider.queryWorkHint({coordinates:stored.area.point.coordinates.slice(),radiusMeters:raw.radiusMeters});
  const expiry=Math.min(stored.expiresAt,bound.expiry);
  return {...hint,expiresAt:hint.expiresAt===null?null:new Date(Math.min(expiry,Date.parse(hint.expiresAt))).toISOString(),roadExpiresAt:new Date(expiry).toISOString()};
 }
 function sourceResult(raw,stored,bound,result){
  if(!bound.current()||stored.expiresAt<=now())return {status:'expired',candidates:[],fetchedAt:null,expiresAt:null};
  const fetched=Date.parse(result.fetchedAt??''),expiry=Math.min(stored.expiresAt,bound.expiry,fetched+900000);
  if(['ready','no-data'].includes(result.status)&&(!Number.isFinite(fetched)||fetched>now()||expiry<=now()))return {status:'expired',candidates:[],fetchedAt:null,expiresAt:null};
  return {...result,scope:'meal-road-area',radiusMeters:raw.radiusMeters,area:structuredClone(stored.area),road:structuredClone(stored.road),context:structuredClone(stored.context),expiresAt:['ready','no-data'].includes(result.status)?new Date(expiry).toISOString():null};
 }
 function rememberSources(selectors,results,options={}){
  const updates=[];
  selectors.forEach((raw,index)=>{const result=results[index];if(!['ready','no-data'].includes(result?.status))return;const stored=areas.get(raw.mealAreaToken);if(!stored||stored.expiresAt<=now())fail();assertIssuedAccess(stored,raw,options);updates.push([raw.mealAreaToken,{...stored,listing:structuredClone(result),owner:options.allowance?{root:options.allowance.root,principal:options.principal}:null}]);});
  const remaining=new Map(areas);for(const [key]of updates)remaining.delete(key);
  checkTicketPublication(remaining,updates,TICKET_LIMITS.meals,now());
  for(const [key,value]of updates)areas.set(key,value);
 }
 /** Authorize chosen exact sourced points, rather than every discovered venue.
  * The existing bounded private area registry retains original source proof. */
 function resolvePoints(handle,points){
  handle.check();if(!Array.isArray(points)||points.length>8)fail();const candidates=[];
  for(const point of points){
   for(const stored of areas.values()){
    const source=stored.listing;if(!source||!stored.owner||stored.owner.principal!==handle.principal||JSON.stringify(stored.owner.root)!==JSON.stringify(handle.root)||stored.expiresAt<=now()||Date.parse(source.expiresAt)<=now())continue;
    try{handle.assertRoad(stored.road);}catch{handle.check();continue;}
    const candidate=source.candidates.find(row=>JSON.stringify(row.coordinates)===JSON.stringify(point?.coordinates));
    if(candidate){candidates.push({coordinates:candidate.coordinates.slice(),expiresAt:source.expiresAt});break;}
   }
  }
  return candidates;
 }
 /** Exact original area/listing and private principal ownership, with no renewal. */
 function qualifyStayDining(handle,input,stops){
  handle.check();let meals;try{meals=normalizeTripMeals(input,stops);}catch{fail();}let expiry=Infinity;
  for(const host of meals.stayDining??[]){
   for(const event of host.events){
    const stored=areas.get(event.source.areaToken),listing=stored?.listing;
    if(!stored||!listing||!stored.owner||stored.owner.principal!==handle.principal||!same(stored.owner.root,handle.root)||stored.expiresAt<=now()||Date.parse(listing.expiresAt)<=now())fail();
    handle.assertRoad(stored.road);
    const area=stored.area;
    if(area.planningBasis!=='hotel-stay-proximity'||area.hostStopId!==host.hostStopId||!same(area.hostPoint,host.hostPoint)||area.checkin!==host.checkin||area.checkout!==host.checkout||!same(mealIntentFromArea(area),event.intent))fail();
    const candidate=listing.candidates.find(row=>row.id===event.source.venueId&&same([row.osm.type,row.osm.id],JSON.parse(event.source.providerIdentity)));
    const place=candidate?restaurantBreakCandidate(candidate):null;if(!place||!same(place.point,event.point)||Object.hasOwn(event.source,'phone')&&event.source.phone!==place.phone||Object.hasOwn(event.source,'sourceUrl')&&event.source.sourceUrl!==place.sourceUrl)fail();
    expiry=Math.min(expiry,stored.expiresAt,Date.parse(listing.expiresAt));
   }
  }
  handle.check();return {meals,expiresAt:Number.isFinite(expiry)?new Date(expiry).toISOString():null};
 }
 async function searchMany(selectors,options={}){
  checkRequest(options);
  if(!Array.isArray(selectors)||selectors.length<1||selectors.length>18||typeof provider.queryMany!=='function')fail();
  const captured=selectors.map(raw=>{const found=storedArea(raw);assertIssuedAccess(found.stored,raw,options);return {raw,...found};});
  const checkpoint=()=>{checkRequest(options);if(captured.some(({stored,bound})=>!bound.current()||stored.expiresAt<=now()))fail();};
  checkpoint();
  const result=await provider.queryMany(captured.map(({raw,stored})=>({coordinates:stored.area.point.coordinates.slice(),radiusMeters:raw.radiusMeters})),{...options,check:checkpoint});
  checkpoint();
  if(!Array.isArray(result?.results)||result.results.length!==captured.length||!Number.isSafeInteger(result.supplierAttempts)||result.supplierAttempts<0||result.supplierAttempts>1||!Number.isSafeInteger(result.cacheHits)||result.cacheHits<0||result.cacheHits>captured.length)fail();
  const results=captured.map(({raw,stored,bound},index)=>sourceResult(raw,stored,bound,result.results[index]));checkpoint();rememberSources(selectors,results,options);
  return {...result,results};
 }
 async function search(raw,options={}){
  checkRequest(options);
  const {stored,bound}=storedArea(raw);assertIssuedAccess(stored,raw,options);
  const checkpoint=()=>{checkRequest(options);if(!bound.current()||stored.expiresAt<=now())throw new RequestError('The road preview expired during the meal search.',[],'INVALID_PROVIDER_REQUEST');};
  let result;try{result=await provider.query({coordinates:stored.area.point.coordinates.slice(),radiusMeters:raw.radiusMeters},{...options,signal:options.signal,check:checkpoint});}catch(error){if(error instanceof PlanningLimitError)throw error;checkRequest(options);if(bound.current()&&stored.expiresAt>now())throw error;result={};}
  checkRequest(options);
  const response=sourceResult(raw,stored,bound,result);if(['ready','no-data'].includes(response.status))rememberSources([raw],[response],options);return response;
 }
 return {area,search,corridorAreas,areaWorkHint,prepareCorridors,admitCorridors,issueCorridors,searchMany,rememberSources,resolvePoints,qualifyStayDining};
}
