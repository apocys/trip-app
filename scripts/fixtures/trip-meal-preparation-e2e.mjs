/** TEST ONLY meal-preparation suppliers; faithful copied source fixture, private timed corridors and bounded source holds. */
import {createApp} from '../../server/app.mjs';
import {createLiveTripServices} from '../../server/live-trip.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../../server/hotels.mjs';
import {FUEL_SOURCE} from '../../server/fuel.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';
import {angle,vector,R} from '../../shared/road-areas.mjs';
import {exactEvSocEnergy} from '../../server/ev-sessions.mjs';
import {EV_PRICE_SOURCE} from '../../server/ev-prices.mjs';
import {CHARGING_DIRECTORY_SOURCE} from '../../public/charging-search.mjs';
import {createRestaurantProvider,RESTAURANT_SOURCE} from '../../server/restaurants.mjs';
const day=n=>{const d=new Date();d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const dates={departure:day(2),second:day(3),end:day(4)},party={adults:2,children:0,rooms:1};
export const origin={label:'TEST ONLY — Place Bellecour, Lyon',coordinates:[4.8357,45.764]};
export const fixed={label:'TEST ONLY — Confirmed riverside stay, Valence',coordinates:[4.8924,44.9334]};
export const destination={label:'TEST ONLY — Allées provençales, Montélimar',coordinates:[4.75,44.559]};
export const stations=[{id:'test-only-fuel-garden',coordinates:[4.858,45.46],price:1703,address:'TEST ONLY — Garden refill avenue'},{id:'test-only-fuel-river',coordinates:[4.872,45.44],price:1649,address:'TEST ONLY — River refill avenue'},{id:'test-only-fuel-hill',coordinates:[4.865,45.451],price:1681,address:'TEST ONLY — Hill refill avenue'}];
export const jointStations=stations.map(station=>({...station,coordinates:[4.813,station.coordinates[1]]}));
export const evVehicleId='46adf982-4e41-431b-833a-dfa89b484c71';
export const chargingStations=jointStations.slice(0,2).map((station,i)=>({id:`test-only-charging-${i}`,name:`TEST ONLY — Charging ${i?'river':'garden'}`,address:`TEST ONLY — ${i+1} charging avenue`,city:'Fixture town',coordinates:station.coordinates,sourceUrl:CHARGING_DIRECTORY_SOURCE,points:[{id:`test-only-evse-${i}`,connectors:['ccs'],powerKw:150,availability:'unknown',availabilityFreshness:'unknown',connectorStates:{ccs:'unknown'}}]}));
export const venues=[0,1].map(night=>[0,1].map(option=>({id:`test-only-joint-night-${night}-hotel-${option}`,name:`TEST ONLY — Night ${night+1} ${option?'Riverside':'Garden'}`,address:`TEST ONLY — ${10+option} overnight avenue, area ${night+1}`,coordinates:[4.86+option*.002,45.3-night*.4],phone:`+3312345678${night*2+option}`,sourceUrl:HOTEL_DETAILS_SOURCE})));
const length=coordinates=>coordinates.slice(1).map((p,i)=>angle(vector(coordinates[i]),vector(p))*R);
// Opt-in dense upstream fixture. Keep every original waypoint and the exact
// declared point count before the real server validates/mints the road quote.
function denseLine(points,count){
 if(!count||count<=points.length)return points;
 const edges=points.length-1,base=Math.floor((count-1)/edges),extra=(count-1)%edges,result=[];
 for(let i=0;i<edges;i++){const steps=base+(i<extra?1:0);for(let j=0;j<steps;j++)result.push(points[i].map((value,axis)=>value+(points[i+1][axis]-value)*j/steps));}
 result.push(points.at(-1));return result;
}

export async function startTripMealFixture({withHotels=true,withEV=true,googleEnv={},freshFuelMealExtraMeters=0,baselineMealExtraMeters=0,freshEvSessions=false,freshEvMealExtraMeters=0,freshEvMultiSessions=false,restaurantAdapter='legacy',geometryPoints=0}={}){
 if(!Number.isInteger(geometryPoints)||(geometryPoints!==0&&(geometryPoints<2||geometryPoints>20000)))throw new RangeError('TEST ONLY geometryPoints must be zero or 2 to 20000');
 if(!Number.isSafeInteger(freshFuelMealExtraMeters)||freshFuelMealExtraMeters<0||freshFuelMealExtraMeters>200000)throw new RangeError("TEST ONLY fresh fuel meal detour must be an integer from 0 to 200000 metres");
 if(!Number.isSafeInteger(baselineMealExtraMeters)||baselineMealExtraMeters<0||baselineMealExtraMeters>200000)throw new RangeError("TEST ONLY baseline meal detour must be an integer from 0 to 200000 metres");
 if(typeof freshEvSessions!=='boolean'||typeof freshEvMultiSessions!=='boolean'||!Number.isSafeInteger(freshEvMealExtraMeters)||freshEvMealExtraMeters<0||freshEvMealExtraMeters>200000)throw new RangeError('TEST ONLY EV fixture declarations invalid');
 if(!['legacy','batch'].includes(restaurantAdapter))throw new RangeError('TEST ONLY restaurant adapter must be legacy or batch');
 const observation=new Date().toISOString();
 const calls={roads:[],roadTimes:[],fuel:[],hotels:[],comparisons:[],requests:[],charging:[],evQuotes:[],restaurants:[],restaurantFetches:[],unexpected:0},state={addressChoices:null,hold:null,fuelAgeMs:0,rateAgeMs:0,roadAgeMs:0,hours:null,failNext:false,pairedDistances:null,refillDistances:null,evAgeMs:0,evArrivalMismatch:false,evDurationMinutes:30,evAlternatingDuration:false,evSessionMode:'ready',sourceHold:null,sourceFailure:null,sourceFailureCalls:0,restaurantAgeMs:0,restaurantMode:'ready',restaurantHoldAt:1,baselineMealExtraMeters,evMultiSessionRoads:freshEvMultiSessions,reviewDetourMeters:0,reviewDetourSeconds:0};
 const forbidden=async()=>{calls.unexpected++;throw new Error('Unexpected provider in TEST ONLY combined journey');};
 const restaurantPlaces=new Map(),restaurantSamples=new Map();
 const restaurantDistance=(a,b)=>Math.round(angle(vector(a),vector(b))*R);
 const restaurantCapabilities=createRestaurantProvider({env:{}}).capabilities();
 const legacyRestaurants={clear(){},capabilities:()=>structuredClone(restaurantCapabilities),query:async input=>{
  const index=calls.restaurants.length+1,mode=state.restaurantMode,at=Date.now();calls.restaurants.push({...structuredClone(input),startedAt:at,mode,index});
  if(state.sourceHold?.kind==='restaurants'&&index>=state.restaurantHoldAt)await state.sourceHold.promise;
  if(mode==='partial'&&index%3===2)throw new Error('TEST ONLY unavailable sampled restaurant source');
  const status=mode==='disabled'?'disabled':mode==='empty'?'no-data':'ready',good=['ready','no-data'].includes(status);
  const sampleKey=JSON.stringify(input.coordinates);if(freshEvSessions&&!restaurantSamples.has(sampleKey))restaurantSamples.set(sampleKey,index);const sample=freshEvSessions?restaurantSamples.get(sampleKey):index;
  const candidates=[0,1].map(option=>{const id=7000+sample*10+option,type=option?'way':'node',coordinates=[input.coordinates[0]+.0005*(option+1),input.coordinates[1]+.0005*(option+1)];return {id:`osm-${type}-${id}`,osm:{type,id},name:`TEST ONLY — Sample ${sample} ${option?'Cafe':'Restaurant'}`,kind:option?'cafe':'restaurant',coordinates,pointBasis:option?'geometry-center':'mapped-node',distanceMeters:restaurantDistance(input.coordinates,coordinates),address:`TEST ONLY — ${20+option} food avenue`,cuisine:null,openingHours:null,phone:option?null:'+33400000003',website:null,sourceUrl:`https://www.openstreetmap.org/${type}/${id}`,rating:null,costCents:null,openingStatus:'unknown',dietarySuitability:'unknown',entranceVerified:false};});
  candidates.forEach(item=>restaurantPlaces.set(item.name,{label:item.name,coordinates:structuredClone(item.coordinates)}));
  return {status,dataMode:'reported-places',source:RESTAURANT_SOURCE,candidates:status==='ready'?candidates:[],fetchedAt:good?new Date(at-state.restaurantAgeMs).toISOString():null,osmBaseAt:null,coverage:'limited',truncated:false,fromCache:false};
 }};
 // Opt-in production adapter: only the upstream response is synthetic. All
 // admission, physical spending, framing, pacing, cache and drain remain real.
 let restaurantLanes=/** @type {any} */({}),batchedRestaurants,disabledRestaurants;
 function initializeRestaurants(){
  restaurantLanes={};
  const now=()=>Date.now()-state.restaurantAgeMs;
  batchedRestaurants=createRestaurantProvider({env:{},lanes:restaurantLanes,now,fetchImpl:async(_url,init)=>{
   const at=Date.now(),mode=state.restaurantMode,query=new URLSearchParams(init.body).get('data'),groups=[...query.matchAll(/around:(\d+),([^,]+),([^)]+)/g)].map(match=>({coordinates:[Number(match[3]),Number(match[2])],radiusMeters:Number(match[1])}));
   const physical={index:calls.restaurantFetches.length+1,startedAt:at,mode,groups:structuredClone(groups),query};calls.restaurantFetches.push(physical);
   const samples=groups.map(input=>{const index=calls.restaurants.length+1;calls.restaurants.push({...structuredClone(input),startedAt:at,mode,index,physicalRequest:physical.index});const key=JSON.stringify(input.coordinates);if(!restaurantSamples.has(key))restaurantSamples.set(key,index);return {input,sample:restaurantSamples.get(key)};});
   if(state.sourceHold?.kind==='restaurants'&&calls.restaurants.length>=state.restaurantHoldAt)await state.sourceHold.promise;
   if(state.sourceFailure==='restaurants')throw new Error('TEST ONLY unavailable physical restaurant source');
   const framed=query.includes('out count'),elements=samples.flatMap(({input,sample})=>{
    const rows=mode==='empty'?[]:[0,1].map(option=>{const type=option?'way':'node',id=7000+sample*10+option,coordinates=[input.coordinates[0]+.0005*(option+1),input.coordinates[1]+.0005*(option+1)],name=`TEST ONLY — Sample ${sample} ${option?'Cafe':'Restaurant'}`;restaurantPlaces.set(name,{label:name,coordinates:structuredClone(coordinates)});return {type,id,...(type==='node'?{lon:coordinates[0],lat:coordinates[1]}:{center:{lon:coordinates[0],lat:coordinates[1]}}),tags:{amenity:option?'cafe':'restaurant',name,'addr:street':`TEST ONLY — ${20+option} food avenue`,...(!option?{phone:'+33400000003'}:{})}};});
    return framed?[...rows,{type:'count',id:0,tags:{nodes:mode==='empty'?'0':'1',ways:mode==='empty'?'0':'1',relations:'0',total:String(rows.length)}}]:rows;
   });
   // Batch parsing is deliberately atomic; the legacy mode retains separate
   // partial-sample behaviour for its dedicated fallback scenarios.
   return Response.json(mode==='partial'?{elements,remark:'TEST ONLY incomplete source frame'}:{elements});
  }});
  disabledRestaurants=createRestaurantProvider({env:{TRIP_RESTAURANTS_ENABLED:'false'},lanes:restaurantLanes,now});
 }
 if(restaurantAdapter==='batch')initializeRestaurants();
 const selectedRestaurants=()=>state.restaurantMode==='disabled'?disabledRestaurants:batchedRestaurants;
 const restaurants=restaurantAdapter==='legacy'?legacyRestaurants:{
  clear:()=>selectedRestaurants().clear(),capabilities:()=>selectedRestaurants().capabilities(),
  query:(input,options)=>selectedRestaurants().query(input,options),queryMany:(inputs,options)=>selectedRestaurants().queryMany(inputs,options),
  queryWorkHint:input=>selectedRestaurants().queryWorkHint(input),queryManyWorkHint:inputs=>selectedRestaurants().queryManyWorkHint(inputs),
 };
 async function drainRestaurantWork(){while(restaurantLanes.pending?.size)await Promise.allSettled([...restaurantLanes.pending.values()].map(row=>row.drain));}
 async function resetRestaurantScenario(){if(restaurantAdapter!=='batch')return;await drainRestaurantWork();initializeRestaurants();}
 const restaurantStats=()=>({adapter:restaurantAdapter,requests:restaurantLanes.requests??0,bytes:restaurantLanes.bytes??0,pending:restaurantLanes.pending?.size??0,cacheEntries:restaurantLanes.cache?.size??0});
 const vehicleCatalog={query:withEV?async()=>({status:'ready',vehicles:[{id:evVehicleId,label:'TEST ONLY — Car 50 kWh'}],sourceUrl:EV_PRICE_SOURCE,observedAt:observation.slice(0,10)}):forbidden};
 const evPrices={capabilities:()=>(/** @type {any} */({configured:withEV,cacheApproved:withEV})),query:withEV?async input=>{
  calls.evQuotes.push(structuredClone(input));if(state.sourceHold?.kind==='ev')await state.sourceHold.promise;const observedAt=new Date(Date.now()-state.evAgeMs).toISOString(),index=chargingStations.findIndex(station=>station.id===input.stationId);
  return {status:state.evSessionMode,provider:'chargeprice',quoteKind:'provider-session-estimate',configured:true,sourceUrl:EV_PRICE_SOURCE,observedAt,fromCache:false,stationId:input.stationId,vehicleId:input.vehicleId,socStart:input.socStart,socEnd:input.socEnd,startTimeMinutes:input.startTimeMinutes,offers:[{tariffId:`c6adf982-4e41-431b-833a-dfa89b484c7${index+1}`,provider:'TEST ONLY — Charging provider',name:'TEST ONLY — Direct session',currency:'EUR',eligibility:'reported-direct-payment',directPayment:true,providerCustomerOnly:false,monthlyFeeCents:0,monthlyMinSpendCents:0,startTimeMinutes:input.startTimeMinutes,observedAt,sourceUrl:EV_PRICE_SOURCE,feesComplete:false,pointEstimates:[{plug:'ccs',powerKw:150,sessionCents:1000+index*500,energyKwh:freshEvSessions?exactEvSocEnergy(50000,input.socStart,input.socEnd).purchaseMilliUnits/1000:30,durationMinutes:freshEvSessions?state.evDurationMinutes+(state.evAlternatingDuration?calls.evQuotes.length%2*15:0):30,isAveragePrice:false,sessionEstimateAvailable:true,noPriceReason:null,feesComplete:false,estimateComplete:false}]}]};
 }:forbidden};
 const services=withHotels?createLiveTripServices({env:withEV?{TRIP_CHARGEPRICE_CACHE_APPROVED:'true'}:{},restaurants,budget:{reserve:forbidden,status:async()=>({enabled:false})},hotels:{capabilities:()=>(/** @type {any} */({configured:true,sandbox:false})),query:async input=>{
  calls.hotels.push(structuredClone(input));if(state.sourceHold?.kind==='hotels')await state.sourceHold.promise;if(state.sourceFailure==='hotels')return {status:'disabled'};const query=validateHotelQuery(input),night=query.checkin===dates.second?1:0;
  return {...query,status:'ready',environment:'production',sandbox:false,fetchedAt:new Date(Date.now()-state.rateAgeMs).toISOString(),sourceUrl:HOTEL_SOURCE,recommendation:null,truncated:false,hotels:venues[night].map((hotel,index)=>({...hotel,sandbox:false,photos:[],offers:[{id:`test-only-joint-offer-${night}-${index}`,roomName:'TEST ONLY — Family room',checkin:query.checkin,checkout:query.checkout,nights:query.nights,occupancies:query.occupancies,occupancyConfirmed:true,sandbox:false,refundableTag:'RFN',cancellationPolicies:[],price:{complete:true,status:'complete-provider-quote',currency:'EUR',basis:'whole-stay-all-requested-rooms',totalCents:10000+night*2000+index*3000,retailTotalCents:10000+night*2000+index*3000,publicPriceCents:10000+night*2000+index*3000,providerPublicSubtotalCents:10000+night*2000+index*3000,excludedTaxesAndFeesCents:0,taxesAndFees:[]}}]}))};
 },detail:forbidden},tolls:{capabilities:()=>(/** @type {any} */({configured:false})),query:forbidden},evPrices,vehicleCatalog}):null;
 const geographyProvider={geocode:async query=>state.addressChoices&&query.startsWith('TEST ONLY Replacement')?{status:'ready',source:ROUTE_SOURCE,candidates:state.addressChoices.map((point,i)=>({...point,id:`test-only-replacement-${i}`,displayName:point.label,context:'TEST ONLY fixture district',source:ROUTE_SOURCE}))}:({status:'ready',source:ROUTE_SOURCE,candidates:[{...([...restaurantPlaces].find(([name])=>query.startsWith(name))?.[1]??(query.includes('Bellecour')?origin:query.includes('provençales')?destination:fixed)),id:'test-only-point',source:ROUTE_SOURCE}]}),route:async input=>{
  calls.roads.push(structuredClone(input));calls.roadTimes.push(Date.now());if(state.hold)await state.hold.promise;if(state.failNext){state.failNext=false;return {status:'unavailable',source:ROUTE_SOURCE,routes:[]};}
  const points=[input.origin,...input.waypoints??[],input.destination],coordinates=points.map(p=>p.coordinates),via=points.find(p=>p.label.includes('refill avenue')),river=via?.label.includes('River'),refillDistances=via?(state.refillDistances??(points.filter(p=>p.label.includes('refill avenue')).length===2?state.pairedDistances:null)):null,distanceMeters=refillDistances?refillDistances.reduce((total,d)=>total+d,0):via?(river?175000:170000):160000,durationSeconds=state.hours===null?(via?(river?9900:9600):9000):state.hours*3600,distances=length(coordinates),sum=distances.reduce((a,b)=>a+b,0);
  let distanceDone=0,timeDone=0;const legs=distances.map((distance,i)=>{const last=i===distances.length-1,d=last?distanceMeters-distanceDone:Math.floor(distanceMeters*distance/sum),s=last?durationSeconds-timeDone:withHotels?Math.floor(durationSeconds/distances.length):Math.floor(durationSeconds*distance/sum);distanceDone+=d;timeDone+=s;return {distanceMeters:refillDistances?refillDistances[i]:d,durationSeconds:s};});
  if(withEV){const indices=points.map((point,i)=>point.label.includes('charging avenue')?i:-1).filter(i=>i>=0);if(indices.length){let previous=0;for(const [position,index]of [...indices,points.length-1].entries()){const meters=position===0?100000+(state.evArrivalMismatch?1000:0):position===indices.length?(state.evMultiSessionRoads&&indices.length===1?650000:350000):300000,count=index-previous;for(let i=previous;i<index;i++)legs[i].distanceMeters=Math.floor(meters/count)+(i-previous<meters%count?1:0);previous=index;}}}
  const extraMealDetour=points.some(point=>point.label.includes("Sample "))?(points.some(point=>point.label.includes('charging avenue'))?freshEvMealExtraMeters:via?freshFuelMealExtraMeters:state.baselineMealExtraMeters):0;
  const reviewDetour=state.reviewDetourMeters;if(!Number.isSafeInteger(reviewDetour)||reviewDetour<0||reviewDetour>200000||!Number.isSafeInteger(state.reviewDetourSeconds)||state.reviewDetourSeconds<0||state.reviewDetourSeconds>3600)throw new RangeError('TEST ONLY review road detour bounds');
  legs[0].distanceMeters+=reviewDetour;legs[0].durationSeconds+=state.reviewDetourSeconds;
  if(extraMealDetour)legs[0].distanceMeters+=extraMealDetour;
  const legCoordinates=legs.map((_,i)=>i===0&&extraMealDetour?[coordinates[i],[coordinates[i][0]+.15,coordinates[i][1]+.08],coordinates[i+1]]:[coordinates[i],coordinates[i+1]]),routeCoordinates=extraMealDetour?legCoordinates.flatMap((line,i)=>i?line.slice(1):line):coordinates;
  const routedDistance=legs.reduce((total,leg)=>total+leg.distanceMeters,0),routedDuration=legs.reduce((total,leg)=>total+leg.durationSeconds,0);
  return {status:'ready',...input,waypoints:input.waypoints??[],source:ROUTE_SOURCE,providerMode:'reference',dataMode:'provider-reference',fetchedAt:new Date(Date.now()-state.roadAgeMs).toISOString(),routes:[{id:'test-only-fuel-road-'+calls.roads.length,distanceMeters:routedDistance,durationSeconds:routedDuration,geometry:{type:'LineString',coordinates:denseLine(routeCoordinates,geometryPoints)},legs,guidance:state.mealGuidance===false?{status:'unavailable',steps:[]}:{status:'ready',provider:'TEST ONLY',steps:legs.flatMap((leg,i)=>[{...leg,legIndex:i,stepIndex:0,name:'TEST ONLY road',ref:'',destinations:'',geometry:{type:'LineString',coordinates:legCoordinates[i]},maneuver:{type:'depart',modifier:null,location:coordinates[i],bearingBefore:180,bearingAfter:180,exit:null},lanes:[]},{distanceMeters:0,durationSeconds:0,legIndex:i,stepIndex:1,name:'TEST ONLY arrival',geometry:{type:'LineString',coordinates:[coordinates[i+1],coordinates[i+1]]},maneuver:{type:'arrive',location:coordinates[i+1]},lanes:[]}])}}]};
 }};
 const fuelProvider={query:async(search,fuel)=>{calls.fuel.push({search:structuredClone(search),fuel});if(state.sourceHold?.kind==='fuel')await state.sourceHold.promise;if(state.sourceFailure==='fuel'&&++state.sourceFailureCalls===2)throw new Error('TEST ONLY partial fuel');const fetchedAt=new Date(Date.now()-state.fuelAgeMs).toISOString(),observedAt=observation;return {status:'ready',searchMode:'coordinates',coordinates:search.coordinates,radiusKm:search.radiusKm,fuel,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fetchedAt,truncated:false,stations:(withHotels?jointStations:stations).map(s=>({id:s.id,address:s.address,city:'TEST ONLY fixture town',postalCode:'26000',coordinates:{lon:s.coordinates[0],lat:s.coordinates[1]},fuel,priceMilliEurosPerLitre:s.price,pricePerLitre:s.price/1000,observedAt,fetchedAt,freshness:'reported-within-24h',stockStatus:'unknown',sourceUrl:FUEL_SOURCE}))};}};
 const server=createApp({env:googleEnv,apiLimit:2000,...(services?{liveServices:services}:{}),vehicleCatalog,geographyProvider,fuelProvider,chargingProvider:{query:async input=>{calls.charging.push(structuredClone(input));if(state.sourceHold?.kind==='charging')await state.sourceHold.promise;if(state.sourceFailure==='charging'&&++state.sourceFailureCalls===2)throw new Error('TEST ONLY partial charging');const fetchedAt=new Date().toISOString();return withEV?{status:'ready',coordinates:input.coordinates,radiusKm:input.radiusKm,fetchedAt,sourceUrl:CHARGING_DIRECTORY_SOURCE,totalReportedRowsInBoundingBox:chargingStations.length,returnedReportedRows:chargingStations.length,truncated:false,staticDataOnly:true,stations:chargingStations.map(station=>({...structuredClone(station),directorySourceUrl:CHARGING_DIRECTORY_SOURCE,fetchedAt}))}:{status:'no-data',coordinates:input.coordinates,radiusKm:input.radiusKm,fetchedAt,sourceUrl:CHARGING_DIRECTORY_SOURCE,stations:[]};}},placesProvider:async()=>[]});
 server.on('request',(req,res)=>{if(!req.url?.startsWith('/api/'))return;const evidence={path:req.url,closedBeforeResponse:false};calls.requests.push(evidence);res.once('close',()=>{evidence.closedBeforeResponse=!res.writableEnded;});if(req.url.startsWith('/api/itinerary-comparison')){let body='';req.on('data',chunk=>{body+=chunk;});req.on('end',()=>{try{calls.comparisons.push(JSON.parse(body));}catch{/* Explicit abort. */}});}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
 return {base,calls,state,restaurantSource:restaurants,restaurantStats,resetRestaurantScenario,holdSource(kind){let release;const promise=new Promise(resolve=>{release=()=>{state.sourceHold=null;resolve(undefined);};});state.sourceHold={kind,promise,release};return state.sourceHold;},hold(){let release;const promise=new Promise(resolve=>{release=resolve;});state.hold={promise,release:()=>{state.hold=null;release(undefined);}};return state.hold;},async close(){state.sourceHold?.release();state.hold?.release();await drainRestaurantWork();server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}};
}
