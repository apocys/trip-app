import {captureItineraryPlan,itineraryHotelOptions,itineraryCollectedHotelOptions,itineraryCompatibilityKey,itineraryIdentity,projectItineraryJourney,projectRoadsStaysJourney} from './itinerary-comparison-ui.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';
import {stayCandidate,stayDateLabel} from './stay-comparison-ui.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
import {validRoadSnapshot} from './route-drafts.mjs';

const clone=value=>structuredClone(value);
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const key=value=>JSON.stringify(value);
const fail=code=>{throw new TypeError(code);};
const human=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').replace(/[+-]?\d{1,3}[.,]\d{3,}\s*[,;]\s*[+-]?\d{1,3}[.,]\d{3,}/g,'').trim().slice(0,240):'';
const party=query=>({adults:query?.adults,children:(query?.children??query?.childAges)?.length,rooms:query?.rooms});
const sameParty=(a,b)=>a&&b&&['adults','children','rooms'].every(field=>a[field]===b[field]);
const emptyStop={id:'source-hotel',kind:'stay',reservation:'planned',phone:null,sourceUrl:null};

/** Explicit, production source offers only. Display prices never become assumptions. */
export function overnightHotelChoices(result,query,{now=Date.now()}={}) {
  const choices=[];
  for(const hotel of (Array.isArray(result?.hotels)?result.hotels:[]).slice(0,12)) {
    const candidate=stayCandidate({point:{label:human(hotel.name)||human(hotel.address),coordinates:hotel.coordinates},phone:hotel.phone,sourceUrl:hotel.website??hotel.sourceUrl,checkin:query?.checkin,checkout:query?.checkout,party:party(query)});
    if(!candidate?.checkin||!candidate.checkout||!candidate.party)continue;
    const stop={...emptyStop,...candidate};
    let options;try{options=itineraryHotelOptions({...result,hotels:[hotel]},query,[stop],{now});}catch{continue;}
    for(const option of options) {
      const offer=hotel.offers.find(row=>row.id===option.quote.offerId),choiceKey=key([option.quote.quoteToken,hotel.id,offer.id]);
      const deadlines=['roadExpiresAt','detailExpiresAt'].filter(field=>result[field]!==undefined).map(field=>Date.parse(result[field]));
      if(deadlines.some(expiry=>!Number.isFinite(expiry)||expiry<=now))continue;
      const expiry=Math.min(option.expiry,...deadlines);
      const price=offer.price?{totalCents:Number.isSafeInteger(offer.price.totalCents)&&offer.price.totalCents>=0?offer.price.totalCents:null,currency:typeof offer.price.currency==='string'&&/^[A-Z]{3}$/.test(offer.price.currency)?offer.price.currency:null,complete:offer.price.complete===true}:null;
      if(choices.some(row=>row.key===choiceKey))continue;
      choices.push({key:choiceKey,id:choiceKey,hotelId:hotel.id,offerId:offer.id,name:option.name,room:option.room,address:human(hotel.address),point:candidate.point,phone:candidate.phone,sourceUrl:candidate.sourceUrl,quote:option.quote,expiry,checkin:candidate.checkin,checkout:candidate.checkout,party:candidate.party,price});
    }
  }
  return freeze(choices);
}
function targetAllowed(current,stop,{allowDeclaredZeroFees=false}={}) {
  const departure=current.journey?.context?.departureDate;
  if(!stayDateLabel(departure)||current.settings?.departureDate!==departure||stop.checkin<departure)return false;
  if(stop.kind!=='stay'||stop.reservation!=='planned'||!stop.checkin||!stop.checkout||!stop.party||!sameParty(stop.party,current.journey?.context?.party)||!sameParty(stop.party,current.settings?.party))return false;
  const energy=current.journey?.energy?.stops?.find(row=>row.id===stop.id),draft=current.energyDraft?.stops?.find(row=>row.id===stop.id);
  if(!draft||draft.pointIdentity!==key(stop.point))return false;
  if(current.mode!=='roads-stays'&&(!energy||energy.energyRequired||energy.energyOffers?.length||energy.costs?.some(row=>row.cents!==null&&(!allowDeclaredZeroFees||row.cents!==0))||current.journey.energy.fuelPrices?.some(row=>row.stopId===stop.id)||current.journey.energy.evSessions?.some(row=>row.stopId===stop.id)))return false;
  if(draft&&(draft.required||draft.offers?.length||typeof draft.cost==='string'&&draft.cost.trim()&&(!allowDeclaredZeroFees||!/^0+(?:[.,]0+)?$/.test(draft.cost.trim()))||draft.window?.required))return false;
  return !current.journey?.context?.arrivalWindows?.stops?.some(row=>row.stopId===stop.id&&row.required);
}
/** Replacement slots retain their dates, party, position, rest and next departure. */
export function overnightStaySlots(current,result,query,{now=Date.now(),allowDeclaredZeroFees=false}={}) {
  try {
    if(!liveHotelRoadContext(current?.snapshot,{now})||!validRoadSnapshot(current.snapshot)||!overnightHotelChoices(result,query,{now}).length)return [];
    return freeze(normalizeTripStops(current.snapshot.stops).filter(stop=>targetAllowed(current,stop,{allowDeclaredZeroFees})&&stop.checkin===query.checkin&&stop.checkout===query.checkout&&sameParty(stop.party,party(query))));
  }catch{return [];}
}
const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new TypeError('cancelled'));return;}
  const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new TypeError('cancelled'));};
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
  signal?.addEventListener('abort',abort,{once:true});
});
const routePoint=point=>({label:point.label,coordinates:[...point.coordinates]});
function sourceSame(a,b){return a.providerMode===b.providerMode&&a.source?.url===b.source?.url&&a.source?.name===b.source?.name&&(a.routingProvider??'osrm')===(b.routingProvider??'osrm');}
// Keep this browser module self-contained: server/shared files are not public
// static assets. Great-circle projection also works across the antimeridian.
const earthRadius=6371008.8;
const dot=(a,b)=>a.reduce((sum,value,index)=>sum+value*b[index],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const angle=(a,b)=>Math.atan2(Math.hypot(...cross(a,b)),Math.max(-1,Math.min(1,dot(a,b))));
const vector=point=>{const lon=point[0]*Math.PI/180,lat=point[1]*Math.PI/180;return [Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)];};
function orderedRoad(coordinates,request) {
  try {
  const vertices=coordinates.map(vector),segments=[];let length=0;
  if(angle(vector(request.origin.coordinates),vertices[0])*earthRadius>1001||angle(vector(request.destination.coordinates),vertices.at(-1))*earthRadius>1001)return false;
  for(let index=1;index<vertices.length;index++) {
    const a=vertices[index-1],b=vertices[index],arc=angle(a,b);
    if(arc>=Math.PI-1e-8)return false;
    if(arc<1e-12)continue;
    const normal=cross(a,b),norm=Math.hypot(...normal);
    segments.push({a,b,arc,start:length,length:arc*earthRadius,normal:normal.map(value=>value/norm)});length+=arc*earthRadius;
  }
  if(!segments.length)return false;
  let progress=0;
  for(const point of request.waypoints) {
    const p=vector(point.coordinates);let best=/** @type {{metres:number,position:number}|null} */(null);
    const consider=(q,position)=>{if(position+1e-6<progress)return;const metres=angle(p,q)*earthRadius;if(!best||metres<best.metres-1e-6)best={metres,position};};
    for(const segment of segments) {
      if(segment.start+segment.length<progress)continue;
      consider(segment.a,segment.start);consider(segment.b,segment.start+segment.length);
      // Clamp the first partial segment to already consumed route progress.
      if(progress>segment.start&&progress<segment.start+segment.length) {
        const fraction=(progress-segment.start)/segment.length;
        const q=segment.a.map((value,index)=>(value*Math.sin((1-fraction)*segment.arc)+segment.b[index]*Math.sin(fraction*segment.arc))/Math.sin(segment.arc));
        consider(q,progress);
      }
      const projected=p.map((value,index)=>value-dot(p,segment.normal)*segment.normal[index]),norm=Math.hypot(...projected);
      if(norm<1e-12)continue;
      const q=projected.map(value=>value/norm),along=angle(segment.a,q);
      if(Math.abs(along+angle(q,segment.b)-segment.arc)<1e-8)consider(q,segment.start+along*earthRadius);
    }
    if(!best||best.metres>1001)return false;
    progress=best.position;
  }
  return true;
  }catch{return false;}
}
function freshRoute(result,request,previous,stops,now) {
  if(!result||!sourceSame(result,previous))return null;
  return validateFreshRoad(result,request,stops,now);
}
/** Validate a current routing response without borrowing provider authority from saved history. */
export function validateFreshRoad(result,request,stops,now) {
  if(!result||result.sandbox===true||key(result.origin)!==key(request.origin)||key(result.destination)!==key(request.destination)||key(result.waypoints??[])!==key(request.waypoints)||!Array.isArray(result.routes)||result.routes.length<1||result.routes.length>3)return null;
  const routes=result.routes.filter(route=>{
    const snapshot={origin:request.origin,destination:request.destination,stops,selectedRouteId:route?.id,result:{...result,routes:[route]}};
    if(!validRoadSnapshot(snapshot)||!orderedRoad(route.geometry.coordinates,request)||route.distanceMeters>50000000||route.durationSeconds>10000000||!Array.isArray(route.legs)||route.legs.length!==stops.length+1||route.legs.some(leg=>leg.distanceMeters>50000000||leg.durationSeconds>10000000))return false;
    return ['distanceMeters','durationSeconds'].every(field=>Math.abs(route.legs.reduce((sum,leg)=>sum+leg[field],0)-route[field])<=Math.max(5,route[field]*.01));
  });
  if(!routes.length||new Set(routes.map(row=>row.id)).size!==routes.length)return null;
  const selected=[...routes].sort((a,b)=>a.durationSeconds-b.durationSeconds||a.distanceMeters-b.distanceMeters||a.id.localeCompare(b.id))[0];
  const snapshot={historical:false,origin:request.origin,destination:request.destination,stops,selectedRouteId:selected.id,result:{...result,routes}};
  return liveHotelRoadContext(snapshot,{now})?snapshot:null;
}

// Whole-journey proposals use the same source/geometry/leg validation as replacements.
export {freshRoute as validateOvernightRoad};

/** Explicit bounded batch. Every choice is checked before the first request;
 * source expiry/context changes cancel the entire batch, never publishing part.
 * @param {any} current
 * @param {any} batch
 * @param {{route?:(request:any,options:{signal?:AbortSignal})=>Promise<any>,signal?:AbortSignal,now?:(()=>number)|number,wait?:(ms:number,signal?:AbortSignal)=>Promise<any>,isCurrent?:()=>boolean,allowDeclaredZeroFees?:boolean}} dependencies
 */
export async function prepareOvernightAlternatives(current,{stopId,choices,hotelRecords=[],existingPlans=[]},{route,signal,now=()=>Date.now(),wait=sleep,isCurrent=()=>true,allowDeclaredZeroFees=false}={}) {
  const clock=typeof now==='function'?now:()=>now,initial=clock(),identity=key(current);
  if(signal?.aborted)fail('cancelled');
  if(!isCurrent())fail('changed');
  if(typeof route!=='function'||!liveHotelRoadContext(current?.snapshot,{now:initial})||!validRoadSnapshot(current.snapshot))fail('need');
  if(!Array.isArray(choices)||choices.length<1||choices.length>3||!Array.isArray(existingPlans)||existingPlans.length+choices.length>3)fail('limit');
  const captured=clone(current),options=itineraryCollectedHotelOptions(hotelRecords,captured.snapshot.stops,{now:initial});
  const base=captureItineraryPlan(captured,captured.staySelections??{},options,{id:'overnight-base',now:initial});
  if(existingPlans.some(plan=>itineraryCompatibilityKey(plan)!==itineraryCompatibilityKey(base)))fail('invalid');
  const target=base.snapshot.stops.find(row=>row.id===stopId);
  if(!target||!targetAllowed(captured,target,{allowDeclaredZeroFees}))fail('invalid');
  const candidates=(Array.isArray(hotelRecords)?hotelRecords:[]).filter(record=>record.expiry>initial).flatMap(record=>overnightHotelChoices(record.result,record.query,{now:initial}));
  const seenKeys=new Set(),seenPoints=new Set(),seenHotels=new Set(),fixedPoints=new Set([base.snapshot.origin,...base.snapshot.stops.filter(row=>row.id!==stopId).map(row=>row.point),base.snapshot.destination].map(point=>key(point.coordinates)));
  const selected=choices.map(choice=>{
    const source=candidates.find(row=>row.key===choice?.key&&key(row.quote)===key(choice.quote)&&key(row.point)===key(choice.point));
    if(!source||source.expiry<=initial)fail('expired');
    if(source.checkin!==target.checkin||source.checkout!==target.checkout||!sameParty(source.party,target.party))fail('invalid');
    const coordinates=key(source.point.coordinates);
    if(seenKeys.has(source.key)||seenPoints.has(coordinates)||seenHotels.has(source.hotelId)||fixedPoints.has(coordinates))fail('duplicate');
    if(existingPlans.some(plan=>plan.snapshot?.stops?.some(stop=>stop.id===stopId&&key(stop.point.coordinates)===coordinates)&&plan.stays?.some(stay=>stay.stopId===stopId&&stay.quote?.hotelId===source.hotelId&&stay.quote?.offerId===source.offerId)))fail('duplicate');
    seenKeys.add(source.key);seenPoints.add(coordinates);seenHotels.add(source.hotelId);return source;
  });
  if(new Set(selected.map(choice=>choice.quote.quoteToken)).size!==1)fail('invalid');
  const earliest=Math.min(base.expiry,...selected.map(row=>row.expiry),...existingPlans.map(plan=>plan.expiry));
  function guard(){if(signal?.aborted)fail('cancelled');if(!isCurrent()||key(current)!==identity)fail('changed');if(!Number.isFinite(earliest)||clock()>=earliest)fail('expired');}
  guard();
  const plans=[];let lastRequest=-Infinity;
  for(const choice of selected) {
    if(lastRequest!==-Infinity){guard();await wait(Math.max(0,1000-(clock()-lastRequest)),signal);guard();}
    guard();
    const stops=normalizeTripStops(base.snapshot.stops.map(stop=>stop.id===stopId?{...stop,point:choice.point,phone:choice.phone,sourceUrl:choice.sourceUrl}:stop));
    const request={origin:routePoint(base.snapshot.origin),destination:routePoint(base.snapshot.destination),waypoints:tripWaypointPoints(stops)};
    lastRequest=clock();
    let result;try{result=await route(clone(request),{signal});}catch(error){guard();throw error;}guard();
    const fresh=freshRoute(result,request,base.snapshot.result,stops,clock());if(!fresh)fail('unavailable');
    const snapshot={...clone(base.snapshot),...fresh,origin:clone(base.snapshot.origin),destination:clone(base.snapshot.destination)};
    const basic=base.mode==='roads-stays',journey=basic?projectRoadsStaysJourney(base.journey):projectItineraryJourney(base.journey);
    journey.context.stops=clone(stops);
    if(basic)journey.road={quoteToken:snapshot.result.quoteToken,routeId:snapshot.selectedRouteId};
    else{journey.energy.quoteToken=snapshot.result.quoteToken;journey.energy.routeIds=[snapshot.selectedRouteId];journey.energy.stops=journey.energy.stops.map(row=>row.id===stopId?{...row,point:clone(choice.point)}:row);}
    const energyDraft=clone(base.energyDraft),draft=energyDraft.stops?.find(row=>row.id===stopId);if(draft){draft.pointIdentity=key(choice.point);if(Number.isSafeInteger(draft.pointVersion))draft.pointVersion++;}
    const next={...captured,journey,snapshot,energyDraft,sourceExpiry:Math.min(base.expiry,Date.parse(snapshot.result.quoteExpiresAt))};
    const nextOptions=itineraryCollectedHotelOptions(hotelRecords,stops,{now:clock()}),option=nextOptions.find(row=>row.stopId===stopId&&key(row.quote)===key(choice.quote));if(!option)fail('expired');
    const selections={...(captured.staySelections??{}),[stopId]:option.key};
    const plan=captureItineraryPlan(next,selections,nextOptions,{id:`overnight-${globalThis.crypto.randomUUID()}`,now:clock()});
    if(existingPlans.some(row=>itineraryCompatibilityKey(row)!==itineraryCompatibilityKey(plan)))fail('invalid');
    if([...existingPlans,...plans].some(row=>itineraryIdentity(row)===itineraryIdentity(plan)))fail('duplicate');
    plans.push(plan);guard();
  }
  guard();if(plans.some(plan=>plan.expiry<=clock()))fail('expired');
  return freeze(plans);
}
