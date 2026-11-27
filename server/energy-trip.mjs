import {isIgnRouteSource} from '../public/ign-route-source.mjs';
import {RequestError} from '../shared/planner.mjs';
import {normalizeEnergyItinerary,optimizeEnergyItinerary} from '../shared/energy-itinerary.mjs';
import {validateRouteRequest,validCoordinates,ROUTE_SOURCE,TOMTOM_ROUTE_SOURCE} from './geography.mjs';
import {EV_PRICE_SOURCE} from './ev-prices.mjs';
import {EV_SESSION_PLUGS,exactEvSocEnergy} from './ev-sessions.mjs';
import {FUEL_SOURCE} from './fuel.mjs';
import {optimizeFuelPurchases} from '../shared/fuel-purchases.mjs';

const ROAD_TTL=900000,INPUT_LIMIT=16384,UNKNOWN_LIMIT=64,OUTPUT_LIMIT=256*1024;
export const ENERGY_TRIP_SEARCH_LIMITS=Object.freeze({maxLabels:10000,maxTransitions:100000,maxPlans:128});
const INPUT_KEYS=['quoteToken','routeIds','vehicle','stops','terminal','ranking'];
const STOP_KEYS=['id','point','elapsedSeconds','costs','energyRequired','energyOffers'];
/** @type {Map<string,{name:string,url:string,attribution:string,termsUrl?:string,fixMapUrl?:string}>} */
const SOURCES=new Map();
SOURCES.set(ROUTE_SOURCE.url,ROUTE_SOURCE);
SOURCES.set(TOMTOM_ROUTE_SOURCE.url,TOMTOM_ROUTE_SOURCE);
SOURCES.set('https://project-osrm.org/',{name:'OSRM · configured road service',url:'https://project-osrm.org/',attribution:'© OpenStreetMap contributors · OSRM'});
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const exact=(value,keys)=>record(value)&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>index).every(index=>Object.hasOwn(value,index));
const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const humanLabel=value=>typeof value==='string'&&value===value.trim()&&value.length>0&&value.length<=240&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value)&&!/^[-+\d.,()\s]+$/.test(value);
const coordinates=value=>dense(value,2,2)&&validCoordinates(value);
const point=value=>exact(value,['label','coordinates'])&&humanLabel(value.label)&&coordinates(value.coordinates);
const samePoint=(a,b)=>point(a)&&point(b)&&a.label===b.label&&a.coordinates.every((value,index)=>value===b.coordinates[index]);
const points=request=>[request.origin,...(request.waypoints??[]),request.destination];
const fresh=(timestamp,clock)=>typeof timestamp==='string'&&timestamp.length<=40&&Number.isFinite(Date.parse(timestamp))&&clock-Date.parse(timestamp)>=0&&clock-Date.parse(timestamp)<=ROAD_TTL;

// The provider may snap a point to a road. Require all requested points in order
// within the same 1 km vicinity allowance used for source-bound fuel detours.
function orderedGeometry(coordinates,request) {
  const requested=points(request);
  const distance=(target,a,b=a)=>{
    const scale=111195,cos=Math.cos(target[1]*Math.PI/180);
    const x1=(a[0]-target[0])*cos*scale,y1=(a[1]-target[1])*scale,x2=(b[0]-target[0])*cos*scale,y2=(b[1]-target[1])*scale;
    const dx=x2-x1,dy=y2-y1,denominator=dx*dx+dy*dy;
    const fraction=denominator?Math.max(0,Math.min(1,-(x1*dx+y1*dy)/denominator)):0;
    return {metres:Math.hypot(x1+fraction*dx,y1+fraction*dy),fraction};
  };
  if(distance(requested[0].coordinates,coordinates[0]).metres>1001||distance(requested.at(-1).coordinates,coordinates.at(-1)).metres>1001)return false;
  let progress=0;
  for(const target of requested.slice(1,-1)){
    let best=null;
    for(let index=Math.floor(progress);index<coordinates.length-1;index++){
      const match=distance(target.coordinates,coordinates[index],coordinates[index+1]),position=index+match.fraction;
      if(position+1e-9>=progress&&(!best||match.metres<best.metres))best={metres:match.metres,position};
    }
    if(!best||best.metres>1001)return false;
    progress=best.position;
  }
  return true;
}

function validatedLegs(route,request) {
  if(!record(route)||!safeId(route.id)||!integer(route.distanceMeters,1,50000000)||!integer(route.durationSeconds,1,10000000)||route.geometry?.type!=='LineString'||!dense(route.geometry.coordinates,2,20000)||!route.geometry.coordinates.every(coordinates)||!orderedGeometry(route.geometry.coordinates,request))fail('Choose a complete road from the current precise preview.');
  const count=(request.waypoints??[]).length+1;
  if(!dense(route.legs,0,9))fail('The road must contain ordered leg metrics.');
  // A direct route has one leg, so validated whole-route totals are sufficient
  // when its provider omitted that sole leg. Multi-stop roads never infer legs.
  if(count===1&&route.legs.length===0)return [{distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds}];
  if(route.legs.length!==count||!route.legs.every(leg=>record(leg)&&integer(leg.distanceMeters,0,50000000)&&integer(leg.durationSeconds,0,10000000)))fail('Recheck the ordered road legs before estimating energy.');
  const distance=route.legs.reduce((sum,leg)=>sum+leg.distanceMeters,0),duration=route.legs.reduce((sum,leg)=>sum+leg.durationSeconds,0);
  if(Math.abs(distance-route.distanceMeters)>count+1||Math.abs(duration-route.durationSeconds)>count+1)fail('The road totals and ordered legs must agree.');
  return route.legs.map(leg=>({distanceMeters:leg.distanceMeters,durationSeconds:leg.durationSeconds}));
}

function validateInput(input) {
  if(!record(input)||!exact(input,[...INPUT_KEYS,...(Object.hasOwn(input,'fuelPrices')?['fuelPrices']:[]),...(Object.hasOwn(input,'evSessions')?['evSessions']:[])]))fail('Send only the supported energy itinerary fields.');
  let size;
  try {size=Buffer.byteLength(JSON.stringify(input));}catch {fail('Send a bounded JSON energy itinerary.');}
  if(size>INPUT_LIMIT)fail('The energy itinerary exceeds the request size limit.');
  if(typeof input.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(input.quoteToken)||!dense(input.routeIds,1,3)||!input.routeIds.every(safeId)||new Set(input.routeIds).size!==input.routeIds.length)fail('Choose up to three distinct roads from a current precise preview.');
  if(!dense(input.stops,0,8)||!input.stops.every(stop=>exact(stop,STOP_KEYS)&&safeId(stop.id)&&point(stop.point))||new Set(input.stops.map(stop=>stop.id)).size!==input.stops.length)fail('Use up to eight distinct energy stops with precise human addresses.');
  if(Object.hasOwn(input,'fuelPrices')){
    if(!dense(input.fuelPrices,1,32)||!input.fuelPrices.every(row=>exact(row,['stopId','offerId','fuelToken','stationId','fuel','compatible','extraCostCents'])&&safeId(row.stopId)&&safeId(row.offerId)&&typeof row.fuelToken==='string'&&/^[A-Za-z0-9_-]{32}$/.test(row.fuelToken)&&safeId(row.stationId)&&['E10','SP95','SP98','E85','Gazole'].includes(row.fuel)&&row.compatible===true&&(row.extraCostCents===null||integer(row.extraCostCents,0,1000000000)))||new Set(input.fuelPrices.map(row=>JSON.stringify([row.stopId,row.offerId]))).size!==input.fuelPrices.length)fail('Select up to 32 exact reported fuel prices with explicit compatibility and additional fees.');
  }
  if(Object.hasOwn(input,'evSessions')){
    const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
    if(!dense(input.evSessions,1,32)||!input.evSessions.every(row=>exact(row,['stopId','offerId','sessionToken','tariffId','plug','powerKw','vehicleId','compatible','eligible','extraCostCents'])&&safeId(row.stopId)&&safeId(row.offerId)&&typeof row.sessionToken==='string'&&/^[A-Za-z0-9_-]{32}$/.test(row.sessionToken)&&uuid(row.tariffId)&&uuid(row.vehicleId)&&EV_SESSION_PLUGS.includes(row.plug)&&typeof row.powerKw==='number'&&Number.isFinite(row.powerKw)&&row.powerKw>0&&row.powerKw<=1500&&row.compatible===true&&row.eligible===true&&(row.extraCostCents===null||integer(row.extraCostCents,0,1000000000)))||new Set(input.evSessions.map(row=>JSON.stringify([row.stopId,row.offerId]))).size!==input.evSessions.length||new Set(input.evSessions.map(row=>row.vehicleId)).size!==1)fail('Select exact whole EV sessions for one vehicle with explicit compatibility, eligibility and additional fees.');
  }
  return input;
}

function prepareFuelPrices(input,energy,metadata,roadExpiry,now,resolveFuelPrice) {
  const selected=(input.fuelPrices??[]).map(row=>{
    const stop=energy.candidates[0].stops.find(stop=>stop.id===row.stopId),offer=stop?.energyOffers.find(offer=>offer.id===row.offerId),bound=input.stops.find(stop=>stop.id===row.stopId);
    if(!['petrol','diesel'].includes(energy.vehicle.kind)||!offer||offer.costCents!==null||offer.unknownComponents.length)fail('Reported fuel prices must bind an existing liquid-fuel offer with unknown price and no client price obligations.');
    return {row,point:structuredClone(bound.point),purchaseMilliUnits:offer.purchaseMilliUnits};
  });
  const refreshFuelPrices=()=>{
    if(!selected.length)return;
    const clock=now();
    metadata.fuelPrices=selected.map(({row,point,purchaseMilliUnits})=>{
      let evidence;
      try{evidence=typeof resolveFuelPrice==='function'?resolveFuelPrice({fuelToken:row.fuelToken,stationId:row.stationId,fuel:row.fuel,point:structuredClone(point),kind:energy.vehicle.kind,compatible:true}):null;}catch{evidence=null;}
      const fetched=Date.parse(evidence?.fetchedAt),observed=Date.parse(evidence?.observedAt),expiry=Date.parse(evidence?.quoteExpiresAt);
      const valid=evidence?.status==='ready'&&evidence.stationId===row.stationId&&evidence.fuel===row.fuel&&(energy.vehicle.kind==='diesel')===(row.fuel==='Gazole')&&integer(evidence.priceMilliEurosPerLitre,1,9999)&&evidence.source?.url===FUEL_SOURCE&&Number.isFinite(clock)&&fetched<=clock&&observed<=clock&&expiry>clock&&expiry<=Math.min(fetched+600000,observed+86400000);
      const pumpCostCents=valid?Number((BigInt(purchaseMilliUnits)*BigInt(evidence.priceMilliEurosPerLitre)+5000n)/10000n):null;
      const cashCapActive=energy.ranking.maxCashCostCents!==null&&energy.ranking.maxCashCostCents!==undefined;
      const costCents=pumpCostCents===null?(cashCapActive?row.extraCostCents??0:null):pumpCostCents+(row.extraCostCents??0),unknownComponents=[...(pumpCostCents===null&&cashCapActive?['fuel-price']:[]),...(row.extraCostCents===null?['extra-cost']:[])];
      if(costCents!==null&&!integer(costCents,0,1000000000))fail('The reported purchase and entered fees exceed the supported cent bound.');
      for(const candidate of energy.candidates){const offer=candidate.stops.find(stop=>stop.id===row.stopId).energyOffers.find(offer=>offer.id===row.offerId);offer.costCents=costCents;offer.unknownComponents=[...unknownComponents];}
      return {stopId:row.stopId,offerId:row.offerId,stationId:row.stationId,fuel:row.fuel,status:valid?'estimated':'unknown',priceMilliEurosPerLitre:valid?evidence.priceMilliEurosPerLitre:null,purchaseMilliUnits,pumpCostCents,extraCostCents:row.extraCostCents,costCents,unknownComponents,reason:valid?null:'fuel-evidence-unavailable-or-unmatched',observedAt:valid?evidence.observedAt:null,fetchedAt:valid?evidence.fetchedAt:null,quoteExpiresAt:valid?evidence.quoteExpiresAt:null,source:valid?{name:'French reported fuel prices',url:FUEL_SOURCE}:null,compatibility:'user-confirmed',pricing:'reported-pump-estimate',payableQuote:false};
    });
    const expiries=metadata.fuelPrices.filter(row=>row.status==='estimated').map(row=>Date.parse(row.quoteExpiresAt));
    metadata.fuelPriceExpiresAt=expiries.length?new Date(Math.min(...expiries)).toISOString():null;
    metadata.quoteExpiresAt=new Date(Math.min(roadExpiry,...expiries)).toISOString();
    metadata.energyDataMode='reported-fuel-prices-and-user-assumptions';
    const unknownSlots=energy.candidates[0].stops.reduce((sum,stop)=>sum+stop.costs.filter(cost=>cost.cents===null).length+stop.energyOffers.reduce((count,offer)=>count+(offer.costCents===null?1:0)+offer.unknownComponents.length,0),0);
    if(unknownSlots>UNKNOWN_LIMIT)fail('Use at most 64 unknown cost and energy obligation slots across the declared stops and offers.');
  };
  const checkFuelPricesCurrent=()=>{if((metadata.fuelPrices??[]).some(row=>row.status==='estimated'&&Date.parse(row.quoteExpiresAt)<=now()))fail('A reported fuel price expired during assessment; refresh its evidence.');};
  refreshFuelPrices();
  return {refreshFuelPrices,checkFuelPricesCurrent};
}

function prepareEvSessions(input,energy,metadata,roadExpiry,now,resolveEvSession) {
  const selected=(input.evSessions??[]).map(row=>{
    const stop=energy.candidates[0].stops.find(stop=>stop.id===row.stopId),offer=stop?.energyOffers.find(offer=>offer.id===row.offerId),bound=input.stops.find(stop=>stop.id===row.stopId);
    if(energy.vehicle.kind!=='ev'||!offer||offer.costCents!==null||offer.unknownComponents.length)fail('EV sessions must bind an existing electric offer with unknown client price and no client obligations.');
    return {row,point:structuredClone(bound.point),offer:structuredClone(offer)};
  });
  const refreshEvSessions=()=>{
    if(!selected.length)return;
    const clock=now();
    metadata.evSessions=selected.map(({row,point,offer})=>{
      let evidence;
      try{evidence=typeof resolveEvSession==='function'?resolveEvSession({sessionToken:row.sessionToken,tariffId:row.tariffId,plug:row.plug,powerKw:row.powerKw,vehicleId:row.vehicleId,compatible:true,eligible:true,point:structuredClone(point)}):null;}catch{evidence=null;}
      const observed=Date.parse(evidence?.observedAt),expiry=Date.parse(evidence?.quoteExpiresAt),capacity=energy.vehicle.capacityMilliUnits;
      const valid=evidence?.status==='ready'&&evidence.vehicleId===row.vehicleId&&evidence.tariffId===row.tariffId&&evidence.plug===row.plug&&evidence.powerKw===row.powerKw&&integer(evidence.sessionCents,0,1000000000)&&integer(evidence.purchaseMilliUnits,1,capacity)&&integer(evidence.durationSeconds,1,86400)&&evidence.source?.url===EV_PRICE_SOURCE&&Number.isFinite(clock)&&observed<=clock&&expiry>clock&&expiry<=observed+600000;
      const soc=valid?exactEvSocEnergy(capacity,evidence.socStart,evidence.socEnd):null;
      if(valid&&(!soc||offer.purchaseMilliUnits!==evidence.purchaseMilliUnits||offer.durationSeconds!==evidence.durationSeconds||soc.fromMilliUnits!==offer.fromMilliUnits||soc.purchaseMilliUnits!==offer.purchaseMilliUnits))fail('Use the exact whole EV session quantity, duration and starting SOC with the declared battery capacity.');
      const cashCapActive=energy.ranking.maxCashCostCents!==null&&energy.ranking.maxCashCostCents!==undefined;
      const sessionCents=valid?evidence.sessionCents:null,costCents=sessionCents===null?(cashCapActive?row.extraCostCents??0:null):sessionCents+(row.extraCostCents??0),unknownComponents=['charging-fees','arrival-tariff',...(sessionCents===null&&cashCapActive?['session-price']:[]),...(row.extraCostCents===null?['extra-cost']:[])];
      if(costCents!==null&&!integer(costCents,0,1000000000))fail('The modeled session and entered fees exceed the supported cent bound.');
      for(const candidate of energy.candidates){const target=candidate.stops.find(stop=>stop.id===row.stopId).energyOffers.find(offer=>offer.id===row.offerId);target.costCents=costCents;target.unknownComponents=[...unknownComponents];}
      return {stopId:row.stopId,offerId:row.offerId,vehicleId:row.vehicleId,tariffId:row.tariffId,plug:row.plug,powerKw:row.powerKw,status:valid?'estimated':'unknown',sessionCents,extraCostCents:row.extraCostCents,costCents,purchaseMilliUnits:offer.purchaseMilliUnits,fromMilliUnits:offer.fromMilliUnits,durationSeconds:offer.durationSeconds,socStart:valid?evidence.socStart:null,socEnd:valid?evidence.socEnd:null,startTimeMinutes:valid?evidence.startTimeMinutes:null,vehicleLabel:valid?evidence.vehicleLabel:null,stationId:valid?evidence.stationId:null,monthlyFeeCents:valid?evidence.monthlyFeeCents:null,monthlyMinSpendCents:valid?evidence.monthlyMinSpendCents:null,blockingFeeStartMinutes:valid?evidence.blockingFeeStartMinutes:null,unknownComponents,reason:valid?null:'ev-session-evidence-unavailable-or-unmatched',observedAt:valid?evidence.observedAt:null,quoteExpiresAt:valid?evidence.quoteExpiresAt:null,source:valid?{name:'Chargeprice modeled session',url:EV_PRICE_SOURCE}:null,compatibility:'user-confirmed',eligibility:'user-confirmed-not-verified',capacity:'user-declared',feesComplete:false,arrivalTariffVerified:false,availability:'unconfirmed',pricing:'provider-whole-session-estimate',payableQuote:false};
    });
    const expiries=metadata.evSessions.filter(row=>row.status==='estimated').map(row=>Date.parse(row.quoteExpiresAt));
    metadata.evSessionExpiresAt=expiries.length?new Date(Math.min(...expiries)).toISOString():null;
    metadata.quoteExpiresAt=new Date(Math.min(roadExpiry,...expiries,...(metadata.fuelPriceExpiresAt?[Date.parse(metadata.fuelPriceExpiresAt)]:[]))).toISOString();
    metadata.energyDataMode=metadata.fuelPrices?'reported-fuel-and-provider-ev-sessions-and-user-assumptions':'provider-ev-sessions-and-user-assumptions';
    const unknownSlots=energy.candidates[0].stops.reduce((sum,stop)=>sum+stop.costs.filter(cost=>cost.cents===null).length+stop.energyOffers.reduce((count,offer)=>count+(offer.costCents===null?1:0)+offer.unknownComponents.length,0),0);
    if(unknownSlots>UNKNOWN_LIMIT)fail('Use at most 64 unknown cost and energy obligation slots across the declared stops and offers.');
  };
  const checkEvSessionsCurrent=()=>{if((metadata.evSessions??[]).some(row=>row.status==='estimated'&&Date.parse(row.quoteExpiresAt)<=now()))fail('An EV session expired during assessment; refresh its evidence.');};
  refreshEvSessions();
  return {refreshEvSessions,checkEvSessionsCurrent};
}

/** A declared subtotal can disprove, but never prove, a whole-trip cash cap. */
export function projectWholeTripBudget(response,maxCashCostCents) {
  if(maxCashCostCents===null||maxCashCostCents===undefined)return response;
  const plans=response.plans.map(plan=>({...plan,budgetStatus:plan.knownSubtotalCents>maxCashCostCents?'exceeded':'unverified',eligible:false}));
  const status=plans.length>0&&response.search?.exhaustive!==false&&plans.every(plan=>plan.budgetStatus==='exceeded')?'exceeded':'unverified';
  return {...response,plans,budget:{maxCashCostCents,status,scope:'whole-trip-cash'},completeComparable:false,recommendedPlanId:null,cheapestPlanId:null,recommendationBasis:'cash-budget-'+status,
    ...(Object.hasOwn(response,'destinationInstant')?{destinationInstant:null}:{})};
}

/** Cash estimate coverage for the opt-in expense ledger. Payable totals remain
 * unknown; a scoped estimate never establishes a provider receipt or booking. */
export function projectEstimatedTripBudget(response,maxCashCostCents){
 const cap=maxCashCostCents??null,active=cap!==null;
 if(active&&!integer(cap,0,1000000000))fail('Use a bounded whole-cent trip budget.');
 const plans=response.plans.map(plan=>{
  const known=Number.isSafeInteger(plan.estimatedTripCashCents)&&plan.estimatedTripCashCents>=0&&plan.estimatedTripCashCents===plan.cashCostCents&&plan.estimatedTripCashCents===plan.knownSubtotalCents&&Array.isArray(plan.unknownComponents)&&plan.unknownComponents.length===0;
  return {...plan,estimatedTripCashCents:known?plan.estimatedTripCashCents:null,eligible:plan.eligible!==false&&known&&plan.constraintsComplete!==false,...(active?{budgetStatus:plan.knownSubtotalCents>cap?'exceeded':known?'within-estimated-costs':'unverified'}:{})};
 });
 const relevant=plans.filter(plan=>!active||plan.knownSubtotalCents<=cap),moneyComplete=relevant.length>0&&relevant.every(plan=>plan.estimatedTripCashCents!==null),completeComparable=response.completeComparable===true&&moneyComplete&&response.search?.exhaustive!==false;
 const eligibleIds=new Set(plans.filter(plan=>plan.eligible).map(plan=>plan.planId));
 const result={...response,plans,completeComparable,recommendedPlanId:completeComparable?response.recommendedPlanId:null,cheapestPlanId:completeComparable?response.cheapestPlanId:null,...(Array.isArray(response.frontiers)?{frontiers:response.frontiers.map(group=>({...group,planIds:group.planIds.filter(id=>eligibleIds.has(id))})).filter(group=>group.planIds.length)}:{})};
 if(!active)return result;
 const status=response.search?.exhaustive===false?'unverified':plans.length&&plans.every(plan=>plan.knownSubtotalCents>cap)?'exceeded':moneyComplete?'within-estimated-costs':'unverified';
 return {...result,budget:{maxCashCostCents:cap,status,scope:'whole-trip-cash'},recommendationBasis:'cash-budget-'+status,...(!completeComparable&&Object.hasOwn(response,'destinationInstant')?{destinationInstant:null}:{})};
}

export function boundedResponse(response) {
  const size=value=>Buffer.byteLength(JSON.stringify(value));
  if(size(response)<=OUTPUT_LIMIT)return response;
  const truncate=count=>{
    const plans=response.plans.slice(0,count),ids=new Set(plans.map(plan=>plan.planId));
    return {...response,status:'search-limit',plans,
      frontiers:response.frontiers.map(group=>({...group,planIds:group.planIds.filter(id=>ids.has(id))})).filter(group=>group.planIds.length),
      unknownCandidateIds:[...new Set(plans.filter(plan=>plan.unknownComponents.length||plan.constraintsComplete===false).map(plan=>plan.candidateId))].sort(),
      ...(Object.hasOwn(response,'constraintsComplete')?{constraintsComplete:false,destinationInstant:null}:{}),
      completeComparable:false,recommendedPlanId:null,cheapestPlanId:null,recommendationBasis:response.budget?'cash-budget-unverified':'search-limit',
      ...(response.budget?{budget:{...response.budget,status:'unverified'}}:{}),
      search:{...response.search,plans:plans.length,exhaustive:false,truncationReason:'output-byte-limit'}};
  };
  // Measure actual UTF-8 metadata before admitting witnesses. Never count only
  // plan characters or omit the addresses, provenance and frontier overhead.
  let result=truncate(0);
  if(size(result)>OUTPUT_LIMIT)fail('The energy assessment metadata exceeds the response size limit.');
  let low=0,high=response.plans.length-1;
  while(low<=high){
    const middle=Math.floor((low+high)/2),candidate=truncate(middle);
    if(size(candidate)<=OUTPUT_LIMIT){result=candidate;low=middle+1;}else high=middle-1;
  }
  return result;
}

/** Private source-road binding shared by energy and roads/stays comparisons. */
export function prepareSourceBoundRoad(input,{now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null)}={}) {
    if(!exact(input,['quoteToken','routeIds','stops'])||typeof input.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(input.quoteToken)||!dense(input.routeIds,1,3)||!input.routeIds.every(safeId)||new Set(input.routeIds).size!==input.routeIds.length||!dense(input.stops,0,8)||!input.stops.every(stop=>exact(stop,['id','point'])&&safeId(stop.id)&&point(stop.point))||new Set(input.stops.map(stop=>stop.id)).size!==input.stops.length)fail('Choose current source roads and exact ordered named stops.');
    const clock=now();
    if(!Number.isFinite(clock)||typeof getRouteEntry!=='function')fail('Recheck a precise road before estimating energy.');
    const entry=structuredClone(getRouteEntry(input)),result=entry?.result;
    const roadSource=result?.routingProvider==='ign'&&result.providerMode==='configured'&&isIgnRouteSource(result.source)
      ? {name:result.source.name,url:result.source.url,attribution:result.source.attribution}
      : SOURCES.get(result?.source?.url);
    if(!entry?.request||!Number.isFinite(entry.expiresAt)||entry.expiresAt<=clock||entry.expiresAt>clock+ROAD_TTL||result?.status!=='ready'||result.dataMode!=='provider-reference'||!['reference','configured'].includes(result.providerMode)||!roadSource||!fresh(result.fetchedAt,clock))fail('Recheck a current provider road before estimating energy.');
    let request;
    try {request=validateRouteRequest(entry.request);}catch {fail('The road must have its original precise request.');}
    if(!points(request).every(point)||!samePoint(result.origin,request.origin)||!samePoint(result.destination,request.destination)||!dense(result.waypoints,0,8)||result.waypoints.length!==(request.waypoints??[]).length||!result.waypoints.every((value,index)=>samePoint(value,request.waypoints[index]))||input.stops.length!==(request.waypoints??[]).length||!input.stops.every((stop,index)=>samePoint(stop.point,request.waypoints[index])))fail('Energy stops must exactly match the road addresses in their original order.');
    if(!dense(entry.routes,1,3)||!entry.routes.every(route=>record(route)&&safeId(route.id))||new Set(entry.routes.map(route=>route.id)).size!==entry.routes.length||!dense(result.routes,1,3)||!result.routes.every(route=>record(route)&&safeId(route.id))||result.routes.length!==entry.routes.length)fail('The road preview contains inconsistent route identities.');
    const selected=input.routeIds.map(id=>{
      const route=entry.routes.find(route=>route.id===id),legs=validatedLegs(route,request),sourceRoute=result.routes.find(value=>value?.id===route.id);
      if(!sourceRoute||result.routes.filter(value=>value?.id===route.id).length!==1||JSON.stringify(sourceRoute)!==JSON.stringify(route))fail('The stored road evidence must match the selected route.');
      return {route,legs};
    });
    const checkFresh=()=>{
      const responseTime=now();
      if(!Number.isFinite(responseTime)||entry.expiresAt<=responseTime||!fresh(result.fetchedAt,responseTime))fail('The road expired while estimating energy; recheck the preview.');
      return responseTime;
    };
    const metadata={roads:selected.map(({route})=>({id:route.id,originLabel:request.origin.label,destinationLabel:request.destination.label,stopLabels:input.stops.map(stop=>stop.point.label),distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds})),routeSource:{...roadSource},roadFetchedAt:result.fetchedAt,roadDataMode:'provider-reference'};
    return {entry,request,selected,checkFresh,metadata};
}

/** Server-only preparation; precise points and private source lifetime never enter the response. */
export function prepareSourceBoundEnergy(raw,{now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveFuelPrice=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={}) {
    const input=validateInput(raw),bound=prepareSourceBoundRoad({quoteToken:input.quoteToken,routeIds:input.routeIds,stops:input.stops.map(stop=>({id:stop.id,point:stop.point}))},{now,getRouteEntry}),{entry,selected,checkFresh}=bound,result=entry.result;
    const candidates=selected.map(({route,legs})=>({id:route.id,legs,stops:input.stops.map(({point:unused,...stop})=>stop),routeCosts:[]}));
    let normalized;
    try {
      normalized=normalizeEnergyItinerary({version:1,vehicle:input.vehicle,candidates,terminal:input.terminal,ranking:input.ranking});
      const unknownSlots=normalized.candidates[0].stops.reduce((sum,stop)=>sum+stop.costs.filter(cost=>cost.cents===null).length+stop.energyOffers.reduce((count,offer)=>count+(offer.costCents===null?1:0)+offer.unknownComponents.length,0),0);
      if(unknownSlots>UNKNOWN_LIMIT)fail('Use at most 64 unknown cost and energy obligation slots across the declared stops and offers.');
    } catch(error) {
      if(error instanceof TypeError)fail('Check the supported vehicle, finite energy offers and cost assumptions.');
      throw error;
    }
    const metadata=/** @type {any} */({...bound.metadata,energyDataMode:'user-assumptions'});
    const fuel=prepareFuelPrices(input,normalized,metadata,Math.min(entry.expiresAt,Date.parse(result.fetchedAt)+ROAD_TTL),now,resolveFuelPrice);
    const ev=prepareEvSessions(input,normalized,metadata,Math.min(entry.expiresAt,Date.parse(result.fetchedAt)+ROAD_TTL),now,resolveEvSession);
    return {energy:normalized,checkFresh,...fuel,...ev,labels:new Map(input.stops.map(stop=>[stop.id,stop.point.label])),boundStops:input.stops.map(stop=>({id:stop.id,point:{label:stop.point.label,coordinates:stop.point.coordinates.slice()}})),metadata};
}

/** Uses private route tickets and declared finite assumptions; never calls providers. */
/** Quantity-only planning against two to eight existing immutable pump tickets. No
 * source ticket is minted, no source query is sent, and caller quantities are
 * seeds only. Repreparing the chosen quantities avoids reusing seed price rows. */
function fuelPurchasePlan(raw,{now,getRouteEntry,resolveFuelPrice}){
 let input=validateInput(raw);
 try{normalizeEnergyItinerary({version:1,vehicle:input.vehicle,terminal:input.terminal,ranking:input.ranking,candidates:[{id:'quantity-plan',legs:Array.from({length:input.stops.length+1},()=>({distanceMeters:0,durationSeconds:0})),stops:input.stops.map(({point:unused,...stop})=>stop),routeCosts:[]}]});}catch(error){if(error instanceof TypeError)fail('Use supported bounded vehicle, terminal and finite purchase assumptions.');throw error;}
 input=structuredClone(input);
 const offers=input.stops.flatMap((stop,index)=>stop.energyOffers.map(offer=>({stop,index,offer})));
 if(input.routeIds.length!==1||!['petrol','diesel'].includes(input.vehicle?.kind)||input.terminal?.comparisonMode!=='equal-inventory'||input.evSessions!==undefined||offers.length<1||offers.length>8||!dense(input.fuelPrices,offers.length,offers.length)||offers.some((row,index)=>index>0&&offers[index-1].index>=row.index)||new Set(input.fuelPrices.map(row=>row.stationId)).size!==offers.length)fail('Choose one to eight ordered source-backed liquid-fuel stops on one road.');
 for(const {stop,offer}of offers){
  if(stop.energyRequired!==true||offer.purchaseMilliUnits!==1||offer.fromMilliUnits!==null||offer.costCents!==null||!dense(offer.unknownComponents,0,0)||input.fuelPrices.filter(row=>row.stopId===stop.id&&row.offerId===offer.id).length!==1)fail('Use one required reported-price offer with a one-mL seed at each fuel stop.');
 }
 if(input.stops.some(stop=>stop.energyRequired===true&&!offers.some(row=>row.stop.id===stop.id)))fail('Additional required purchases are unsupported in this quantity plan.');
 const unavailable=reason=>({status:'unavailable',reason,payableQuote:false,fullProductReady:false});
 let first;
 try{first=prepareSourceBoundEnergy(input,{now,getRouteEntry,resolveFuelPrice});}catch(error){if(error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST')return unavailable('fuel-evidence-unavailable');throw error;}
 const firstPrices=offers.map(({stop,offer})=>first.metadata.fuelPrices.find(row=>row.stopId===stop.id&&row.offerId===offer.id));
 if(firstPrices.some(row=>row?.status!=='estimated'))return unavailable('fuel-evidence-unavailable');
 let optimized;
 try{optimized=optimizeFuelPurchases({vehicle:first.energy.vehicle,terminal:first.energy.terminal,legs:first.energy.candidates[0].legs,stationStopIndices:offers.map(row=>row.index),priceMilliEurosPerLitre:firstPrices.map(row=>row.priceMilliEurosPerLitre)});}catch(error){if(error instanceof TypeError&&['no-feasible-split','search-limit'].includes(error.message))return unavailable(error.message);throw error;}
 const chosen=structuredClone(input);
 for(const [index,{stop,offer}]of offers.entries()){
  if(optimized.pumpCostCents[index]+(input.fuelPrices.find(row=>row.stopId===stop.id&&row.offerId===offer.id).extraCostCents??0)>1000000000)return unavailable('purchase-cost-bound');
  chosen.stops.find(row=>row.id===stop.id).energyOffers.find(row=>row.id===offer.id).purchaseMilliUnits=optimized.purchaseMilliUnits[index];
 }
 let final;
 try{final=prepareSourceBoundEnergy(chosen,{now,getRouteEntry,resolveFuelPrice});}catch(error){if(error instanceof RequestError&&error.code==='INVALID_PROVIDER_REQUEST')return unavailable('fuel-evidence-unavailable');throw error;}
 if(JSON.stringify(first.energy.candidates[0].legs)!==JSON.stringify(final.energy.candidates[0].legs))return unavailable('road-evidence-changed');
 const finalPrices=offers.map(({stop,offer})=>final.metadata.fuelPrices.find(row=>row.stopId===stop.id&&row.offerId===offer.id));
 if(finalPrices.some((row,index)=>row?.status!=='estimated'||row.priceMilliEurosPerLitre!==firstPrices[index].priceMilliEurosPerLitre||row.observedAt!==firstPrices[index].observedAt||row.fetchedAt!==firstPrices[index].fetchedAt||row.purchaseMilliUnits!==optimized.purchaseMilliUnits[index]||row.pumpCostCents!==optimized.pumpCostCents[index]))return unavailable('fuel-evidence-changed');
 const expiry=Math.min(Date.parse(first.metadata.quoteExpiresAt),Date.parse(final.metadata.quoteExpiresAt));let assessedAt;
 try{assessedAt=final.checkFresh();first.checkFresh();first.checkFuelPricesCurrent();final.checkFuelPricesCurrent();}catch(error){if(error instanceof RequestError)return unavailable('fuel-evidence-unavailable');throw error;}
 if(!Number.isFinite(expiry)||!Number.isFinite(assessedAt)||assessedAt>=expiry)return unavailable('fuel-evidence-unavailable');
 return {status:'ready',pricingScope:offers.length===1?'selected-one-stop-reported-pump-estimate':offers.length===2?'selected-two-stop-reported-pump-estimate':'selected-stops-reported-pump-estimate',quoteToken:input.quoteToken,routeId:input.routeIds[0],vehicle:structuredClone(input.vehicle),terminal:structuredClone(input.terminal),quoteExpiresAt:new Date(expiry).toISOString(),assessedAt:new Date(assessedAt).toISOString(),purchases:offers.map(({stop,offer},index)=>({stopId:stop.id,offerId:offer.id,stationId:finalPrices[index].stationId,fuel:finalPrices[index].fuel,purchaseMilliUnits:optimized.purchaseMilliUnits[index],pumpCostCents:optimized.pumpCostCents[index]})),fuelPrices:finalPrices.map((row,index)=>({...row,quoteExpiresAt:new Date(Math.min(Date.parse(row.quoteExpiresAt),Date.parse(firstPrices[index].quoteExpiresAt))).toISOString()})),totalPumpCostCents:optimized.totalPumpCostCents,terminalMilliUnits:optimized.terminalMilliUnits,search:optimized.search,payableQuote:false,fullProductReady:false};
}

export function createEnergyTripService({now=()=>Date.now(),getRouteEntry=/** @type {((input:any)=>any)|null} */(null),resolveFuelPrice=/** @type {((input:any)=>any)|null} */(null),resolveEvSession=/** @type {((input:any)=>any)|null} */(null)}={}) {
  function energyTrip(raw) {
    const prepared=prepareSourceBoundEnergy(raw,{now,getRouteEntry,resolveFuelPrice,resolveEvSession});
    const assessment=optimizeEnergyItinerary(prepared.energy,ENERGY_TRIP_SEARCH_LIMITS);
    const responseTime=prepared.checkFresh(),labels=prepared.labels;
    prepared.checkFuelPricesCurrent();
    prepared.checkEvSessionsCurrent();
    return boundedResponse(projectWholeTripBudget({...assessment,plans:assessment.plans.map(plan=>({...plan,actions:plan.actions.map(action=>({...action,stopLabel:labels.get(action.stopId)})),energyAndDeclaredStopCostCents:plan.cashCostCents,totalTripCostCents:null})),
      ...prepared.metadata,assessedAt:new Date(responseTime).toISOString(),
      pricingScope:'energy-and-declared-stop-assumptions',excludedCostComponents:['tolls','parking','meals'],recommendationScope:'energy-and-declared-stop-assumptions-only',totalTripCostCents:null,fullProductReady:false,
      disclosure:'Any recommendation compares only finite user-declared energy and stop assumptions on the selected provider roads. Energy use, access, opening, availability and purchase prices are unverified. Tolls, parking and meals are excluded and remain unknown; this is not a whole-trip cheapest recommendation, whole-trip price or payable quote.'+(prepared.metadata.fuelPrices?' Selected reported pump prices estimate only the entered purchase quantities; compatibility and additional fees are user declarations. This is not a payable or guaranteed future fuel price.':'')+(prepared.metadata.evSessions?' Selected whole EV sessions retain unknown charging fees and arrival tariffs; declared capacity, compatibility and eligibility are not verified.':'')},prepared.energy.ranking.maxCashCostCents));
  }
  return {energyTrip,fuelPurchasePlan:raw=>fuelPurchasePlan(raw,{now,getRouteEntry,resolveFuelPrice})};
}
