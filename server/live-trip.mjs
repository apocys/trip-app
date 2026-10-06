import {parseEnergyDecimal,arrivalWindowsFromDraft} from '../public/energy-plan-ui.mjs';
import {TICKET_LIMITS,checkTicketCapacity,checkTicketPublication,publishTickets} from './ticket-capacity.mjs';
import {checkRequest,PlanningLimitError} from './request-lifetime.mjs';
import {createRestaurantProvider} from './restaurants.mjs';
import {createMealCorridorService} from './meal-corridor.mjs';
import {createMealRoadSearchService} from './meal-road-search.mjs';
import {createRestaurantSearchService} from './restaurant-search.mjs';
import {randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {assessMealAgenda} from '../public/meal-agenda.mjs';
import {assessTripSchedule,resolveScheduleLocal} from '../public/trip-schedule.mjs';
import {assessTripMeals} from '../public/trip-meals.mjs';
import {normalizeTripMeals,reviewStayDiningDeclarations,tripPhysicalVisitCount} from '../public/trip-meals.mjs';
import {getMealPreparationContext} from '../public/meal-source-preparation.mjs';
import {RequestError} from '../shared/planner.mjs';
import {calculateRouteCost,rankRouteCosts,validateCostProfile} from '../shared/costs.mjs';
import {createProviderBudget} from './provider-budget.mjs';
import {createHotelProvider,validateHotelQuery} from './hotels.mjs';
import {createTollProvider} from './tolls.mjs';
import {suggestedRoadStops} from '../shared/road-stops.mjs';
import {createEvSessionRegistry,evDiscoveryPoint,EV_SESSION_TTL} from './ev-sessions.mjs';
import {createEvPriceProvider,validateEvPriceQuery} from './ev-prices.mjs';
import {createEvVehicleCatalog} from './ev-vehicles.mjs';
import {validateRouteRequest} from './geography.mjs';
import {createFuelDetourService} from './fuel-detours.mjs';
import {createFuelCorridorService} from './fuel-corridor.mjs';
import {createChargingCorridorService} from './charging-corridor.mjs';
import {createEnergyTripService} from './energy-trip.mjs';
import {createJourneyTripService} from './journey-trip.mjs';
import {createEvBackupService} from './ev-backup.mjs';
import {createEvArrivalService} from './ev-arrival.mjs';
import {createStayDetourService} from './stay-detours.mjs';
import {createBreakDetourService} from './break-detours.mjs';
import {createChargingDetourService} from './charging-detours.mjs';
import {createStayQuoteRegistry} from './stay-quotes.mjs';
import {createItineraryComparisonService,createItinerarySearchService} from './itinerary-comparison.mjs';

const error=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
function exactKeys(input,allowed) {
  if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).some(key=>!allowed.includes(key)))error('Send supported provider fields only.');
}
export function approvedHotelImageOrigins(env=process.env) {
  if(env.TRIP_VISUAL_RIGHTS_APPROVED!=='true'||!env.TRIP_HOTEL_IMAGE_HOSTS)return [];
  const hosts=env.TRIP_HOTEL_IMAGE_HOSTS.split(',').map(host=>host.trim().toLowerCase());
  if(hosts.length>8||hosts.some(host=>host.length>253||!host.includes('.')||!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||/(?:^|\.)(?:localhost|local|internal|invalid|test)$/.test(host)))return [];
  return [...new Set(hosts)].map(host=>`https://${host}`);
}
export function createLiveTripServices({env=process.env,now=()=>Date.now(),budget=/** @type {Omit<ReturnType<typeof createProviderBudget>,'close'> & {close?:()=>Promise<void>}} */(createProviderBudget({env,now})),hotels=createHotelProvider({env,now,budget}),tolls=createTollProvider({env,now,budget}),evPrices=createEvPriceProvider({env,now,budget}),vehicleCatalog=createEvVehicleCatalog({env,now}),restaurants=createRestaurantProvider({env,now,budget})}={}) {
  const routes=new Map(),anchors=new Map(),hotelSearches=new Map(),stations=new Map(),stayQuotes=createStayQuoteRegistry({now});
  const put=(store,value,expiresAt,limits)=>{const token=randomBytes(24).toString('base64url');publishTickets(store,[[token,{...value,expiresAt}]],limits,now());return token;};
  const imageOrigins=approvedHotelImageOrigins(env);
  const approvePhotos=hotel=>({...hotel,photos:(hotel.photos??[]).slice(0,10).map(photo=>{let displayApproved=false;try{const url=new URL(photo.url);displayApproved=!url.username&&!url.password&&imageOrigins.includes(url.origin);}catch{}return {...photo,displayApproved};})});
  function register(result,routeRequest=undefined,sourceExpiry=Infinity) {
    if(result.status!=='ready'||!Array.isArray(result.routes)||!result.routes.length)return result;
    const time=now();checkTicketCapacity(routes,TICKET_LIMITS.routes,time);
    // A new ticket may reference a cached observation, but cannot renew it.
    const observed=Date.parse(result.fetchedAt??''),token=randomBytes(24).toString('base64url'),expiresAt=Math.min(sourceExpiry,time+900000,Number.isFinite(observed)?observed+900000:time+900000);
    let request;try{if(routeRequest)request=validateRouteRequest(routeRequest);}catch{}
    const storedResult=structuredClone(result);
    publishTickets(routes,[[token,{routes:storedResult.routes,result:storedResult,request,expiresAt}]],TICKET_LIMITS.routes,time);
    return {...result,quoteToken:token,quoteExpiresAt:new Date(expiresAt).toISOString()};
  }
  function getRoutes(input) {
    if(typeof input.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(input.quoteToken))error('Recheck the road before requesting estimates.');
    const entry=routes.get(input.quoteToken);
    if(!entry||entry.expiresAt<=now())error('The road preview expired. Recheck it before requesting estimates.');
    return entry.routes;
  }
  const fuelDetourService=createFuelDetourService({now,getRouteEntry:input=>{getRoutes(input);return routes.get(input.quoteToken);}});
  const routeEntry=input=>{getRoutes(input);return routes.get(input.quoteToken);};
  const mealRoadService=createMealRoadSearchService({now,getRouteEntry:routeEntry,provider:restaurants});
  const mealCorridorService=createMealCorridorService({mealService:mealRoadService,provider:restaurants,now});
  const restaurantSearchService=createRestaurantSearchService({now,getRouteEntry:routeEntry,provider:restaurants});
  const fuelCorridorService=createFuelCorridorService({now,getRouteEntry:routeEntry,registerCorridor:fuelDetourService.registerCorridor,assertAdmission:fuelDetourService.checkCapacity});
  const chargingCorridorService=createChargingCorridorService({now,getRouteEntry:routeEntry,registerCorridor:registerChargingCorridor,assertAdmission:()=>checkTicketCapacity(stations,TICKET_LIMITS.charging,now())});
  const resolveFuelPrice=fuelDetourService.resolveFuelPrice;
  const evSessions=createEvSessionRegistry({now,retentionApproved:()=>env.TRIP_CHARGEPRICE_CACHE_APPROVED==='true'&&evPrices.capabilities().cacheApproved===true});
  const resolveEvSession=evSessions.resolveEvSession;
  const energyTripService=createEnergyTripService({now,getRouteEntry:routeEntry,resolveFuelPrice,resolveEvSession});
  const journeyTripService=createJourneyTripService({now,getRouteEntry:routeEntry,resolveFuelPrice,resolveEvSession});
  const evArrivalService=createEvArrivalService({now,getRouteEntry:routeEntry,resolveEvSession});
  const evBackupService=createEvBackupService({now,getRouteEntry:routeEntry,resolveEvSession,compareItinerary:input=>itineraryService.compare(input)});
  const stayDetourService=createStayDetourService({now,getRouteEntry:routeEntry});
  const breakDetourService=createBreakDetourService({now,getRouteEntry:routeEntry});
  const chargingDetourService=createChargingDetourService({now,getRouteEntry:routeEntry,getChargingEntry:input=>stations.get(input.stationToken)});
  const itineraryService=createItineraryComparisonService({now,getRouteEntry:routeEntry,resolveFuelPrice,resolveEvSession,resolveStayQuote:selection=>stayQuotes.resolve(selection),quoteTolls:(input,options)=>tolls.query(input,options)});
  const itinerarySearchService=createItinerarySearchService({now,getRouteEntry:routeEntry,resolveFuelPrice,resolveEvSession,resolveStayQuote:selection=>stayQuotes.resolve(selection),quoteTolls:(input,options)=>tolls.query(input,options)});
  function stayRoadDeadline(entry) {
    const time=now(),observed=Date.parse(entry?.result?.fetchedAt??'');
    if(!entry||!Number.isFinite(time)||!Number.isFinite(entry.expiresAt)
      ||(Object.hasOwn(entry.result,'fetchedAt')||entry.result.dataMode==='provider-reference')&&(!Number.isFinite(observed)||observed>time))error('Recheck the road before searching for stays.');
    const deadline=Math.min(entry.expiresAt,Number.isFinite(observed)?observed+900000:entry.expiresAt);
    if(deadline<=time)error('The road preview expired. Recheck it before searching for stays.');
    return deadline;
  }
  function currentStayArea(binding) {
    if(!binding||!Number.isFinite(binding.expiresAt)||binding.expiresAt<=now())error('Recheck the overnight area before searching for stays.');
    const entry=routes.get(binding.roadToken),deadline=stayRoadDeadline(entry);
    if(!entry.routes.some(route=>route.id===binding.routeId))error('Recheck the selected road before searching for stays.');
    return Math.min(binding.expiresAt,deadline);
  }
  function stops(input) {
    exactKeys(input,['quoteToken','routeId','maxDailyDrivingHours','departureDate']);
    const route=getRoutes(input).find(route=>route.id===input.routeId);
    if(!route)error('Choose a road from the current preview.');
    const deadline=stayRoadDeadline(routes.get(input.quoteToken));
    let suggestions;try{suggestions=suggestedRoadStops(route,{maxDailyDrivingHours:input.maxDailyDrivingHours,departureDate:input.departureDate});}catch{error('Choose a valid driving day and departure date.');}
    const issued=suggestions.map(anchor=>({...anchor,anchorToken:randomBytes(24).toString('base64url'),anchorExpiresAt:new Date(deadline).toISOString()}));
    publishTickets(anchors,issued.map(anchor=>[anchor.anchorToken,{coordinates:anchor.coordinates,checkin:anchor.checkin,checkout:anchor.checkout,roadToken:input.quoteToken,routeId:input.routeId,expiresAt:deadline}]),TICKET_LIMITS.anchors,now());
    return {status:'ready',anchors:issued,disclosure:suggestions.some(anchor=>anchor.planningBasis==='provider-step-time')?'Approximate areas balanced by reported step driving time. Within-step times are interpolated; traffic, hotel detours, rest stops and arrival hours are not verified.':suggestions.length===1?'Destination area with reported total driving time. Traffic, hotel detours, rest stops and arrival hours are not verified.':'Approximate areas spaced by distance. Daily driving times are unknown; traffic, hotel detours, rest stops and arrival hours are not verified.'};
  }
  async function hotelSearch(input,options={}) {
    checkRequest(options);
    exactKeys(input,['anchorToken','checkin','checkout','adults','children','rooms','guestNationality','radiusKm']);
    const anchor=structuredClone(anchors.get(input.anchorToken));currentStayArea(anchor);
    const lifetime={...options,signal:options.signal,check:()=>{checkRequest(options);currentStayArea(anchor);}};
    const {anchorToken,...query}=structuredClone(input),hotelQuery={...query,coordinates:anchor.coordinates};
    validateHotelQuery(hotelQuery,now());checkRequest(lifetime);
    checkTicketCapacity(hotelSearches,TICKET_LIMITS.hotelDetails,now());stayQuotes.checkCapacity();
    const result=await hotels.query(hotelQuery,lifetime);
    checkRequest(lifetime);
    const deadline=currentStayArea(anchor);
    if(result.status!=='ready')return result;
    const observed=Date.parse(result.fetchedAt??'');
    if(Number.isFinite(observed)&&observed>now())error('Refresh the hotel search before requesting details.');
    const detailDeadline=Math.min(deadline,now()+600000,Number.isFinite(observed)?observed+600000:deadline);
    if(detailDeadline<=now())error('Refresh the hotel search before requesting details.');
    const detailValue={ids:(result.hotels??[]).map(hotel=>hotel.id),roadToken:anchor.roadToken,routeId:anchor.routeId,expiresAt:detailDeadline};
    // Check both stores before issuing either token. Synchronous commit cannot
    // interleave another request; exact admission succeeds in both stores first.
    checkTicketCapacity(hotelSearches,TICKET_LIMITS.hotelDetails,now());
    const detailToken=randomBytes(24).toString('base64url');
    const quote=stayQuotes.prepare({result,request:{...query,coordinates:anchor.coordinates}});
    const detailRow={...detailValue,quoteToken:quote?.ticket.quoteToken??null};
    // Preflight the exact detail envelope before committing the supplier quote.
    checkTicketPublication(hotelSearches,[[detailToken,detailRow]],TICKET_LIMITS.hotelDetails,now());
    quote?.commit();
    hotelSearches.set(detailToken,detailRow);
    return {...result,...(quote?.ticket??{}),hotels:result.hotels.map(approvePhotos),detailToken,detailExpiresAt:new Date(detailDeadline).toISOString(),roadExpiresAt:new Date(deadline).toISOString(),detourStatus:'unverified'};
  }
  async function hotelDetail(input,options={}) {
    checkRequest(options);
    exactKeys(input,['detailToken','hotelId']);input=structuredClone(input);const search=structuredClone(hotelSearches.get(input.detailToken));
    if(!search||search.expiresAt<=now()||!search.ids.includes(input.hotelId))error('Choose a stay from a current search.');
    currentStayArea(search);
    const lifetime={...options,signal:options.signal,check:()=>{checkRequest(options);currentStayArea(search);}};
    const result=await hotels.detail({hotelId:input.hotelId},lifetime);checkRequest(lifetime);
    if(search.quoteToken)stayQuotes.registerDetails({quoteToken:search.quoteToken,hotelId:input.hotelId,result});return result.hotel?{...result,hotel:approvePhotos(result.hotel)}:result;
  }
  function registerCharging(result) {
    if(!['ready','stale-cache'].includes(result.status)||!Array.isArray(result.stations)||!result.stations.length)return result;
    return {...result,stationToken:put(stations,{ids:result.stations.map(station=>station.id),stations:structuredClone(result.stations),status:result.status,fetchedAt:result.fetchedAt},now()+EV_SESSION_TTL,TICKET_LIMITS.charging)};
  }
  function registerChargingCorridor(result,road) {
    if(result.status!=='ready'||!Array.isArray(result.stations)||!result.stations.length)return result;
    const time=now(),dates=[result.fetchedAt,...result.stations.map(station=>station.fetchedAt)].map(value=>Date.parse(value));
    if(!Number.isFinite(time)||dates.some(value=>!Number.isFinite(value)||value>time||value+EV_SESSION_TTL<=time)||!Number.isFinite(road.expiresAt)||road.expiresAt<=time)return result;
    const expiresAt=Math.min(road.expiresAt,...dates.map(value=>value+EV_SESSION_TTL));
    return {...result,stationToken:put(stations,{ids:result.stations.map(station=>station.id),stations:structuredClone(result.stations),status:result.status,fetchedAt:result.fetchedAt,corridorRoad:{quoteToken:road.quoteToken,routeId:road.routeId}},expiresAt,TICKET_LIMITS.charging),stationExpiresAt:new Date(expiresAt).toISOString()};
  }
  async function evEstimate(input,options={}) {
    checkRequest(options);
    exactKeys(input,['stationToken','stationId','vehicleId','socStart','socEnd','startTimeMinutes','tariffIds','maxMonthlyFees','language']);
    input=structuredClone(input);const found=structuredClone(stations.get(input.stationToken));
    if(!found||found.expiresAt<=now()||!found.ids.includes(input.stationId))error('Recheck nearby charging before requesting a session price.');
    const station=found.stations.find(station=>station.id===input.stationId),point=evDiscoveryPoint(station),fetched=Date.parse(station?.fetchedAt??found.fetchedAt);
    if(!point||!Number.isFinite(fetched)||fetched>now()||fetched+EV_SESSION_TTL<=now())error('Recheck a fresh charging point before requesting a session price.');
    const discoveryExpiresAt=Math.min(found.expiresAt,fetched+EV_SESSION_TTL);
    const lifetime={...options,signal:options.signal,check:()=>{checkRequest(options);if(discoveryExpiresAt<=now())error('The charging search expired before requesting a session price.');}};
    const {stationToken,...query}=input;
    try{if('missing' in validateEvPriceQuery(query))error('Provide a complete charging session request.');}catch{error('Choose valid charging session values and options.');}
    checkRequest(lifetime);evSessions.checkCapacity();
    const catalog=await vehicleCatalog.query(lifetime);checkRequest(lifetime);
    if(catalog.status!=='ready'||!catalog.vehicles.some(vehicle=>vehicle.id===input.vehicleId))error('Choose a vehicle from the current connected model list.');
    if(discoveryExpiresAt<=now())error('The charging search expired before requesting a session price.');
    const result=await evPrices.query(query,point.coordinates.slice(),lifetime);
    checkRequest(lifetime);
    const currentCatalog=await vehicleCatalog.query(lifetime);checkRequest(lifetime);const vehicle=currentCatalog.vehicles?.find(vehicle=>vehicle.id===input.vehicleId);
    if(discoveryExpiresAt<=now()||currentCatalog.status!=='ready'||!vehicle)error('The charging point or vehicle list expired during the session request.');
    return evSessions.register({result,request:query,point,vehicleLabel:vehicle.label,discoveryExpiresAt});
  }
  async function estimate(input,options={}) {
    checkRequest(options);
    const tollsOnly=input?.mode==='tolls-only';
    exactKeys(input,tollsOnly?['quoteToken','mode','routeId','departureAt','paymentMethod']:['quoteToken','profile','departureAt','paymentMethod','valueOfTimeCentsPerHour','maxExtraMinutes']);
    const entry=structuredClone(routeEntry(input)),saved=entry.routes;input=structuredClone(input);if(!tollsOnly&&!validateCostProfile(input.profile))error('Choose valid energy consumption and prices.');const profile=input.profile;
    if(input.departureAt!==undefined&&(typeof input.departureAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(input.departureAt)||!Number.isFinite(Date.parse(input.departureAt))))error('Choose a valid departure time.');
    if(tollsOnly&&(input.departureAt===undefined||new Date(Date.parse(input.departureAt)).toISOString()!==input.departureAt))error('Use an exact trip departure instant for toll estimates.');
    if(tollsOnly&&input.routeId!==undefined&&!saved.some(route=>route.id===input.routeId))error('Choose a road from the current preview.');
    if(input.paymentMethod!==undefined&&!['cash','tag'].includes(input.paymentMethod))error('Choose cash or tag toll payment.');
    for(const [key,max] of [['valueOfTimeCentsPerHour',100000],['maxExtraMinutes',1440]])if(input[key]!==undefined&&(!Number.isSafeInteger(input[key])||input[key]<0||input[key]>max))error('Choose a valid time preference.');
    const lifetime={...options,signal:options.signal,check:()=>{checkRequest(options);if(!Number.isFinite(now())||!Number.isFinite(entry.expiresAt)||entry.expiresAt<=now())error('The road preview expired. Recheck it before requesting estimates.');}};
    // Sequential requests keep concurrency, retries and invoice exposure bounded.
    const estimates=[];
    for(const route of (tollsOnly&&input.routeId!==undefined?saved.filter(route=>route.id===input.routeId):saved).slice(0,3)) {
      checkRequest(lifetime);
      const toll=await tolls.query({route:structuredClone(route.geometry),departureAt:input.departureAt,paymentMethod:input.paymentMethod??'cash'},lifetime);
      checkRequest(lifetime);
      const withToll={...route,tolls:{status:toll.status==='ready'?'estimated':'unknown',costCents:toll.tollCents??toll.costCents??null,currency:toll.currency}};
      estimates.push({...withToll,tollSource:toll,cost:tollsOnly?null:calculateRouteCost(withToll,profile)});
    }
    checkRequest(lifetime);
    if(tollsOnly)return {status:'ready',mode:'tolls-only',routes:estimates.map(route=>({id:route.id,distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds,tollSource:route.tollSource,cost:null})),comparison:null,fetchedAt:new Date(now()).toISOString(),disclosure:'Toll provider estimates only for the supplied departure instant and server-owned road. Energy consumption and trip totals are not assessed; current tariffs and vehicle/payment eligibility need confirmation.'};
    const comparison=rankRouteCosts(estimates,profile,{valueOfTimeCentsPerHour:input.valueOfTimeCentsPerHour,maxExtraMinutes:input.maxExtraMinutes});
    return {status:'ready',routes:estimates.map(route=>({id:route.id,distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds,tollSource:route.tollSource,cost:route.cost})),comparison,fetchedAt:new Date(now()).toISOString(),disclosure:'Road and energy estimates only. Hotels, parking, detours, meals and actual charging sessions are excluded. Unknown components prevent a cheapest-total claim.'};
  }
  function planningRoot(input) {
    exactKeys(input,['quoteToken','routeId']);const entry=routeEntry(input);
    if(!entry.routes.some(route=>route.id===input.routeId)||!entry.request)error('Choose a current road before searching.');
    return {request:structuredClone(entry.request),expiresAt:stayRoadDeadline(entry)};
  }
  function assertPlanningRequest(handle,pathname,input) {
    handle.check();const binding=handle.binding;
    const deny=()=>{throw new PlanningLimitError('PLANNING_OPERATION',400,'Use the original trip search inputs.');};
    const checkField=(actual,expected)=>{if(!isDeepStrictEqual(actual,expected))deny();};
    const road=(token,id)=>handle.assertRoad({quoteToken:token,routeId:id});
    const dated=context=>{
      checkField(context?.departureDate,binding.settings?.departureDate);
      checkField(context?.schedule?.departureTime,binding.schedule?.departureTime);
      checkField(context?.schedule?.timeZone,binding.schedule?.timeZone);
      if(context?.party!==undefined)checkField(context.party,binding.settings?.party);
    };
    const jointGlobals=(energy,context=null)=>{
      if(binding.originalStops===undefined||binding.energyDraft?.joint!==true)return;
      const draft=binding.energyDraft,number=(name,places,max=1000000000,optional=false)=>{if(optional&&typeof draft[name]==='string'&&!draft[name].trim())return null;const value=parseEnergyDecimal(draft[name],places,max);if(value===null)deny();return value;};
      checkField(energy?.vehicle,{kind:binding.settings.vehicle.kind,capacityMilliUnits:number('capacity',3),initialMilliUnits:number('initial',3),reserveMilliUnits:number('reserve',3),consumptionMilliUnitsPer100Km:number('consumption',3,2000000)});
      checkField(energy?.terminal,{minimumMilliUnits:number('minimum',3),comparisonMode:draft.mode,inventoryPriceMilliEurosPerUnit:draft.mode==='explicit-inventory-value'?number('inventoryPrice',3,100000):null});
      const extra=number('maxExtra',0,525600,true),cap=binding.settings.preferences?.totalBudgetCents;checkField(energy?.ranking,{valueOfTimeCentsPerHour:number('timeValue',2,10000000),maxExtraSeconds:extra===null?null:extra*60,...(cap===null||cap===undefined?{}:{maxCashCostCents:cap})});
      if(context){dated(context);const preferences=binding.settings.preferences;checkField(context.rules,{maxContinuousDrivingSeconds:preferences.maxContinuousDrivingMinutes*60,maxDailyDrivingSeconds:preferences.maxDailyDrivingHours*3600,minimumBreakSeconds:number('minimumBreak',0,1440)*60,minimumOvernightRestSeconds:number('minimumOvernight',0,1440)*60});checkField(context.initialContinuousDrivingSeconds,number('priorContinuous',0,525600)*60);checkField(context.initialDailyDrivingSeconds,number('priorDaily',0,525600)*60);
        const windows=arrivalWindowsFromDraft(binding.originalStops,draft);checkField(context.arrivalWindows?.destination,windows.destination);for(const window of windows.stops)checkField(context.arrivalWindows?.stops.find(row=>row.stopId===window.stopId),window);
      }
    };
    const diningPreflight=()=>{try{
      if(binding.options?.generate!==true||binding.options?.meals!==true)return;
      const selected=routeEntry(input),route=selected.routes.find(row=>row.id===input.routeId),context=input.context;
      if(!route||!context||!Array.isArray(context.stops))deny();
      // The private road has already admitted these physical source points. A
      // caller cannot invent a hotel coordinate while borrowing its meal dates.
      checkField(context.stops.map(stop=>stop.point),selected.request.waypoints??[]);
      if(context.foodPreferences!==undefined)checkField(context.foodPreferences,binding.settings?.preferences?.foodPreferences);
      const original=binding.originalStops??[];
      for(const stop of original){checkField(context.stops.find(row=>row.id===stop.id),stop);checkField(context.schedule?.stops?.find(row=>row.stopId===stop.id),binding.schedule?.stops?.find(row=>row.stopId===stop.id));}
      const meals=normalizeTripMeals(input.meals??binding.options.tripMeals,context.stops),snapshot={historical:false,origin:selected.request.origin,destination:selected.request.destination,stops:context.stops,selectedRouteId:route.id,result:{...selected.result,quoteToken:input.quoteToken,quoteExpiresAt:new Date(selected.expiresAt).toISOString()}};
      const preview=getMealPreparationContext({snapshot,schedule:context.schedule,departureDate:context.departureDate,mealPreferences:context.mealPreferences,foodPreferences:binding.settings.preferences.foodPreferences,meals,radiusMeters:input.radiusMeters},{now:now()});
      if(!['supported','fulfilled','no-meals'].includes(preview.status)||preview.existingNeedsReview||preview.timingIssues.length||preview.windows.some(row=>row.issues.length||['unknown','not-searched'].includes(row.status))||tripPhysicalVisitCount(meals,context.stops)+preview.queryCount>8)deny();
      const retained=binding.options.stayDiningDeclarations??[];
      if(!Array.isArray(retained)||retained.some(row=>!original.some(stop=>stop.id===row.hostStopId&&stop.kind==='stay')))deny();
      const declarations=structuredClone(retained);
      for(const host of context.stops.filter(stop=>stop.kind==='stay'&&!original.some(row=>row.id===stop.id))){
        const nights=(binding.options.nightDeclarations??[]).filter(row=>{const anchor=anchors.get(row.anchorToken);return anchor&&anchor.checkin===host.checkin&&anchor.checkout===host.checkout;});
        const windows=preview.windows.filter(row=>row.willQuery&&row.window.stopOptions.some(option=>option.kind==='stay'&&option.stopId===host.id&&option.meetsMinimum));
        if(!windows.length)continue;if(nights.length!==1||!nights[0].dining)deny();
        const night=nights[0],anchor=anchors.get(night.anchorToken),dining=night.dining;currentStayArea(anchor);checkField(anchor.roadToken,handle.root.quoteToken);checkField(anchor.routeId,handle.root.routeId);
        const departure=binding.nightDepartures?.find(row=>row.anchorToken===night.anchorToken),timing=context.schedule.stops.find(row=>row.stopId===host.id);
        checkField(timing?.activitySeconds,night.activityMinutes*60);checkField(timing?.nextDepartureLocal,host.checkout+'T'+departure?.nextDepartureTime);
        if(!dining||Object.keys(dining).length!==5||!['outboundMinutes','returnMinutes','restStartTime','lunchTime','dinnerTime'].every(key=>Object.hasOwn(dining,key)))deny();
        declarations.push({hostStopId:host.id,hostPoint:structuredClone(host.point),checkin:host.checkin,checkout:host.checkout,restStartLocal:host.checkin+'T'+dining.restStartTime,restMinutes:night.restMinutes,events:windows.map(row=>({windowId:row.window.id,mealStartLocal:row.window.localDate+'T'+(row.window.meal==='lunch'?dining.lunchTime:dining.dinnerTime),outboundMinutes:dining.outboundMinutes,returnMinutes:dining.returnMinutes}))});
      }
      try{reviewStayDiningDeclarations(declarations,preview,context.stops);}catch{deny();}
      if(binding.energyDraft?.joint===true)for(const host of declarations){const row=binding.energyDraft.stops.find(row=>row.id===host.hostStopId);if(row)checkField(host.restMinutes,parseEnergyDecimal(row.rest,0,1440));}
    }catch{deny();}};
    if(pathname==='/api/meal-corridor/admit'){
      if(!input||Object.keys(input).length!==1||!Array.isArray(input.branches)||input.branches.length<1||input.branches.length>3||Reflect.ownKeys(input.branches).length!==input.branches.length+1)deny();
      for(const branch of input.branches)assertPlanningRequest(handle,'/api/meal-corridor/batch',branch);return;
    }
    if(pathname==='/api/route'){handle.authorizeRoute(input,mealRoadService.resolvePoints(handle,input?.waypoints??[]));return;}
    if(pathname==='/api/hotels/search'){
      const anchor=anchors.get(input?.anchorToken);currentStayArea(anchor);road(anchor.roadToken,anchor.routeId);
      if(binding.originalStops!==undefined){checkField(anchor.roadToken,handle.root.quoteToken);checkField(anchor.routeId,handle.root.routeId);checkField(input.checkin,anchor.checkin);checkField(input.checkout,anchor.checkout);}
      const party=binding.settings?.party;if(!party)deny();
      checkField(input.adults,party.adults);checkField(input.rooms,party.rooms);
      checkField(input.children,binding.childAges);checkField(input.guestNationality,binding.guestNationality);
      const departure=Date.parse(binding.settings.departureDate),checkin=Date.parse(input.checkin),checkout=Date.parse(input.checkout);
      if(!Number.isFinite(departure)||checkin<departure||checkin>departure+2*86400000||checkout-checkin!==86400000)deny();return;
    }
    if(pathname==='/api/ev/session-estimates'){
      const entry=stations.get(input?.stationToken);if(!entry||entry.expiresAt<=now()||!entry.corridorRoad)deny();
      road(entry.corridorRoad.quoteToken,entry.corridorRoad.routeId);
      const declaration=binding.options?.evDeclaration;
      if(!declaration||typeof declaration!=='object'||Array.isArray(declaration))deny();
      // Reuse the provider's existing defaults and tariff-set normalization.
      // Arrival SOC and start time remain separately derived per road prefix;
      // this immutable-declaration guard does not qualify those derived values.
      let requested,declared;
      try{
        const {stationToken,...query}=input;
        requested=validateEvPriceQuery(query);
        declared=validateEvPriceQuery({stationId:'planning-declaration',vehicleId:declaration.vehicleId,socStart:0,socEnd:declaration.targetSoc,startTimeMinutes:0,tariffIds:declaration.tariffIds,maxMonthlyFees:declaration.maxMonthlyFees,language:declaration.language});
      }catch{deny();}
      if('missing' in requested||'missing' in declared)deny();
      for(const field of ['vehicleId','socEnd','tariffIds','maxMonthlyFees','language'])checkField(requested[field],declared[field]);
      const station=entry.stations.find(row=>row.id===input.stationId);if(!station)deny();handle.assertEvSession?.(input,evDiscoveryPoint(station));
      return;
    }
    if(pathname==='/api/itinerary-comparison'){
      for(const candidate of input.candidates??[])if(candidate.journey?.context?.meals?.version===2)mealRoadService.qualifyStayDining(handle,candidate.journey.context.meals,candidate.journey.context.stops);
      handle.assertChoiceComparison?.(input);
      if(!Array.isArray(input?.candidates)||input.candidates.length>24)deny();
      for(const candidate of input.candidates){
        const journey=candidate?.journey;if(journey?.road)road(journey.road.quoteToken,journey.road.routeId);
        else {if(!Array.isArray(journey?.energy?.routeIds)||journey.energy.routeIds.length!==1)deny();road(journey.energy.quoteToken,journey.energy.routeIds[0]);}
        dated(journey.context);if(journey.energy)jointGlobals(journey.energy,journey.context);
        if(journey.energy?.vehicle?.kind!==undefined)checkField(journey.energy.vehicle.kind,binding.settings?.vehicle?.kind);
      }return;
    }
    // Fuel sizing accepts the energy record itself; arrival forecasts wrap it in journey.energy.
    // Corridors carry the selected quoteToken/routeId at the root.
    const selected=pathname==='/api/fuel-purchase-plan'?input:input?.energy??input?.journey?.energy;
    if(selected){jointGlobals(selected,input?.journey?.context??input?.context??null);if(!Array.isArray(selected.routeIds)||selected.routeIds.length!==1)deny();road(selected.quoteToken,selected.routeIds[0]);}
    else road(input?.quoteToken,input?.routeId);
    if(['/api/meal-corridor/search','/api/meal-corridor/batch','/api/meal-road-area'].includes(pathname)){dated(input.context);checkField(input.context?.mealPreferences,binding.mealsPolicy);diningPreflight();}
    if(pathname==='/api/meal-corridor/batch'){
      let meals;try{meals=normalizeTripMeals(input.meals,input.context?.stops);}catch{deny();}
      checkField(meals,binding.options?.tripMeals);
    }
    if(input?.context?.departureDate!==undefined)dated(input.context);
  }
  function reviewCandidate(handle,candidate){
    handle.check();const binding=handle.binding,context=candidate.journey.context,root=candidate.journey.road??{quoteToken:candidate.journey.energy.quoteToken,routeId:candidate.journey.energy.routeIds[0]},entry=routeEntry(root),route=entry.routes.find(row=>row.id===root.routeId);
    const deny=()=>{throw new PlanningLimitError('PLANNING_OPERATION',410,'Preserve the original reviewed meal obligations.');};
    const original=binding.options?.tripMeals?.meals??[],selected=context.meals?.meals??[];if(original.some(meal=>!selected.some(row=>isDeepStrictEqual(row,meal))))deny();
    const diningProof=mealRoadService.qualifyStayDining(handle,context.meals??{version:1,meals:[]},context.stops);
    const oldDining=binding.options?.tripMeals?.stayDining??[],newDining=context.meals?.stayDining??[];if(oldDining.some(host=>!newDining.some(row=>isDeepStrictEqual({...row,events:[]},{...host,events:[]})&&host.events.every(event=>row.events.some(selected=>isDeepStrictEqual(selected,event))))))deny();
    if(binding.options?.meals!==true)return diningProof;const agenda=assessMealAgenda(route,context.stops,context.schedule,{departureDate:context.departureDate,preferences:binding.mealsPolicy}),rows=assessTripMeals(route,context.stops,context.schedule,context.meals??{version:1,meals:[]},{departureDate:context.departureDate}).rows;
    if(agenda.status!=='estimated'||agenda.truncated||agenda.issues.length)deny();
    const windows=agenda.windows;
    for(const window of windows)if(window.mode==='suggest'&&!rows.some(row=>row.status==='fits'&&row.intent.meal===window.meal&&row.intent.localDate===window.localDate&&row.intent.timeZone===agenda.timeZone&&Date.parse(row.startInstant)>=Date.parse(window.startInstant)&&Date.parse(row.endInstant)<=Date.parse(window.endInstant)&&Date.parse(row.endInstant)-Date.parse(row.startInstant)>=binding.mealsPolicy.minimumMinutes*60000))throw new RequestError('A required meal has no qualified stop in its declared window.',[{meal:window.meal,localDate:window.localDate,timeZone:agenda.timeZone,start:binding.mealsPolicy[window.meal].start,end:binding.mealsPolicy[window.meal].end,minimumMinutes:binding.mealsPolicy.minimumMinutes}],'MEAL_OBLIGATION_UNSUPPORTED');
    return diningProof;
  }
  function reviewHotel(selection){const value=stayQuotes.resolve(selection),expiry=Date.parse(value.quoteExpiresAt??'');if(!Number.isFinite(expiry)||expiry<=now()||value.reasons.some(reason=>!['price-unconfirmed'].includes(reason)))throw new PlanningLimitError('PLANNING_OPERATION',410,'Recheck the original stay source.');return {expiresAt:expiry};}
  return {budget,planningRoot,reviewHotel,reviewCandidate,assertPlanningRequest,assertRouteAdmission:()=>checkTicketCapacity(routes,TICKET_LIMITS.routes,now()),assertChargingAdmission:()=>checkTicketCapacity(stations,TICKET_LIMITS.charging,now()),assertFuelAdmission:fuelDetourService.checkCapacity,register,mealCorridor:mealCorridorService.search,mealCorridorBatch:mealCorridorService.batch,mealCorridorAdmit:mealCorridorService.admit,mealAreas:mealRoadService.area,mealRestaurantSearch:mealRoadService.search,restaurantSearch:restaurantSearchService.search,itineraryComparison:itineraryService.compare,itinerarySearch:itinerarySearchService.compare,energyTrip:energyTripService.energyTrip,fuelPurchasePlan:energyTripService.fuelPurchasePlan,journeyTrip:journeyTripService.journeyTrip,evArrival:evArrivalService.evArrival,evBackup:evBackupService.evBackup,evBackupComparison:evBackupService.evBackupComparison,stayDetours:stayDetourService.stayDetours,breakDetours:breakDetourService.breakDetours,chargingDetours:chargingDetourService.chargingDetours,fuelCorridor:fuelCorridorService.fuelCorridor,chargingCorridor:chargingCorridorService.chargingCorridor,registerFuel:fuelDetourService.registerFuel,fuelDetours:fuelDetourService.fuelDetours,registerCharging,evEstimate,estimate,stops,hotelSearch,hotelDetail,hotels,capabilities:()=>({restaurants:restaurants.capabilities(),hotels:hotels.capabilities(),tolls:tolls.capabilities(),evTariffs:evPrices.capabilities(),booking:'contact-handoff',energyPlanning:'finite-user-assumptions',journeyPlanning:'finite-declared-timing-and-driving-constraints',itineraryComparison:'selected-source-quotes-and-declared-assumptions'})};
}
