/** TEST ONLY isolated createApp fixture. No provider, booking or device calls.
 * Production source/config are mounted read-only; this diagnostic wrapper is
 * never part of the normal server entrypoint. */
import {pathToFileURL} from 'node:url';
import {createApp} from '../../server/app.mjs';
import {createLiveTripServices} from '../../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';

export function proxyBoundaryRoad(index) {
 const origin={label:'TEST ONLY public Paris departure',coordinates:[2.29,48.85]},destination={label:'TEST ONLY public Paris destination',coordinates:[2.34,48.88]};
 const waypoints=Array.from({length:6},(_,i)=>({label:`TEST ONLY public waypoint ${index}-${i} ${'bounded address '.repeat(10)}`.trim(),coordinates:[2.3+i*.004,48.855+i*.003]}));
 const route={id:`test-road-${index}`,distanceMeters:7000,durationSeconds:420,legs:Array.from({length:7},()=>({distanceMeters:1000,durationSeconds:60})),geometry:{type:'LineString',coordinates:[origin,...waypoints,destination].map(point=>point.coordinates)}};
 return {request:{origin,destination,waypoints},route};
}

export function proxyBoundaryComparison(tickets) {
 return {candidates:tickets.map((ticket,index)=>{
  const {request,route}=proxyBoundaryRoad(index),stops=request.waypoints.map((point,i)=>({id:`test-stop-${index}-${i}`,point,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}));
  return {id:`test-itinerary-${index}`,journey:{energy:{quoteToken:ticket,routeIds:[route.id],vehicle:{kind:'petrol',capacityMilliUnits:100000,initialMilliUnits:50000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},stops:stops.map(stop=>({id:stop.id,point:stop.point,elapsedSeconds:0,costs:Array.from({length:20},(_,i)=>({id:`declared-test-cost-${i}`,cents:0})),energyRequired:true,energyOffers:[{id:'test-finite-purchase',purchaseMilliUnits:1000,fromMilliUnits:null,durationSeconds:60,costCents:100,unknownComponents:[]}]})),terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:null}},context:{departureDate:'2026-10-03',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:15,nextDepartureLocal:null}))},party:{adults:2,children:0,rooms:1},stops,rules:{maxContinuousDrivingSeconds:16200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:stops.map(stop=>({stopId:stop.id,seconds:900}))}},stays:[],tolls:'unknown'};
 })};
}

export function startProxyBoundaryFixture() {
 const counters={itinerary:0,search:0,energy:0,externalProviderAttempts:0},clock=Date.now();
 globalThis.fetch=async()=>{counters.externalProviderAttempts++;throw new Error('TEST ONLY external requests are forbidden.');};
 const env={NODE_ENV:'production',TRIP_TRUST_PROXY:'true',TRIP_GEOGRAPHY_ENABLED:'false'};
 const services=createLiveTripServices({env,now:()=>clock});
 const tickets=Array.from({length:3},(_,index)=>{const {request,route}=proxyBoundaryRoad(index);return services.register({status:'ready',...request,routes:[route],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()},request).quoteToken;});
 // Real privately issued roads, with long public venue references rather than
 // transport padding. A three-road basic review exceeds the ordinary envelope.
 const reviewStops=proxyBoundaryRoad(0).request.waypoints.map((point,i)=>({id:`test-review-stop-${i}`,point,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:`https://example.invalid/public-venue/${i}/${'reference-'.repeat(150)}`,party:null}));
 const reviewRootRoad=proxyBoundaryRoad(0),reviewRoot=services.register({status:'ready',...reviewRootRoad.request,routes:[reviewRootRoad.route],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()},reviewRootRoad.request);
 const reviewSchedule={version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:reviewStops.map(stop=>({stopId:stop.id,breakMinutes:15,nextDepartureLocal:null}))};
 const reviewStartup={version:2,attemptId:'P'.repeat(32),root:{quoteToken:reviewRoot.quoteToken,routeId:reviewRootRoad.route.id},binding:{settings:{departureDate:'2026-10-07',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'}},schedule:reviewSchedule,energyDraft:{joint:false},mealsPolicy:{version:1,minimumMinutes:30,lunch:{mode:'skip',start:'12:00',end:'14:00'},dinner:{mode:'skip',start:'19:00',end:'21:00'}},guestNationality:'FR',childAges:[],nightDepartures:[],options:{generate:true,meals:false},originalStops:reviewStops}};
 const reviewInput={startup:reviewStartup,context:{departureDate:'2026-10-07',schedule:reviewSchedule,party:{adults:2,children:0,rooms:1},stops:reviewStops},routeRequest:reviewRootRoad.request};
 const comparison=proxyBoundaryComparison(tickets),originalCompare=services.itineraryComparison,originalEnergy=services.energyTrip;
 const searchTickets=Array.from({length:24},(_,index)=>{
  const {request,route}=proxyBoundaryRoad(index);request.waypoints=[];route.legs=[{distanceMeters:1000,durationSeconds:60}];route.distanceMeters=1000;route.durationSeconds=60;route.geometry.coordinates=[request.origin.coordinates,request.destination.coordinates];
  return services.register({status:'ready',...request,routes:[route],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()},request).quoteToken;
 });
 const search=proxyBoundaryComparison(searchTickets);for(const candidate of search.candidates){candidate.journey.energy.stops=[];candidate.journey.context.stops=[];candidate.journey.context.schedule.stops=[];candidate.journey.context.restSeconds=[];}
 const originalSearch=services.itinerarySearch;services.itinerarySearch=async(input,options)=>{counters.search++;return originalSearch(input,options);};
 services.itineraryComparison=async(input,options)=>{counters.itinerary++;return originalCompare(input,options);};
 services.energyTrip=input=>{counters.energy++;return originalEnergy(input);};
 const never=async()=>{counters.externalProviderAttempts++;throw new Error('TEST ONLY provider fixture must not be called.');};
 const server=createApp({env,now:()=>clock,apiLimit:60,liveServices:services,geographyProvider:{geocode:never,reverse:never,route:async input=>{const {route}=proxyBoundaryRoad(0);return {status:'ready',...input,routes:[{...route,id:'test-review-derived-road'}],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()};},capabilities:()=>({routing:'disabled',geocoding:'disabled',reverseGeocoding:'disabled'})},fuelProvider:{query:never},chargingProvider:{query:never}});
 const handler=server.listeners('request')[0];server.removeAllListeners('request');
 server.on('request',(req,res)=>{
  if(req.method==='GET'&&['/__proxy-boundary-report','/__proxy-boundary-input','/__proxy-boundary-search-input','/__proxy-boundary-review-input'].includes(req.url)){
   res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
   res.end(JSON.stringify(req.url==='/__proxy-boundary-input'?comparison:req.url==='/__proxy-boundary-search-input'?search:req.url==='/__proxy-boundary-review-input'?(()=>{const value=structuredClone(reviewInput),issued=services.register({status:'ready',...reviewRootRoad.request,routes:[reviewRootRoad.route],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(clock).toISOString()},reviewRootRoad.request);value.startup.root.quoteToken=issued.quoteToken;return value;})():{testOnly:true,...counters,uid:process.getuid?.(),nodeVersion:process.version,forwardedClientIp:req.headers['x-miloroute-client-ip']??null}));return;
  }
  // These paths are unsupported by the real app. This reader exists ONLY to
  // prove the proxy selected the smaller raw-URI envelope, rather than inferring
  // a byte limit from an application 404 that never consumes its request body.
  if(req.method==='POST'&&[...['register','prepare'].flatMap(endpoint=>[`/api/planning%2dreviews/${endpoint}`,`/api%2Fplanning-reviews/${endpoint}`,`/API/planning-reviews/${endpoint}`,`/api//planning-reviews/${endpoint}`,`/api/planning-reviews/${endpoint}/`,`/api/planning-reviews/${endpoint}-suffix`,`/api/./planning-reviews/${endpoint}`]),'/api/itinerary%2dcomparison','/api%2Fitinerary-comparison','/API/itinerary-comparison','/api//itinerary-comparison','/api/itinerary-comparison/','/api/itinerary-comparison-suffix','/api/./itinerary-comparison','/api/itinerary%2dsearch','/api%2Fitinerary-search','/API/itinerary-search','/api//itinerary-search','/api/itinerary-search/','/api/itinerary-search-suffix','/api/./itinerary-search'].includes(req.url)){
   let bytes=0;req.on('data',chunk=>{bytes+=chunk.length;});req.on('error',()=>{});req.on('end',()=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({testOnly:true,scope:'forced-raw-alias-body-reader',bytes}));});return;
  }
  void handler.call(server,req,res);
 });
 server.listen(4173,'0.0.0.0');
 return server;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)startProxyBoundaryFixture();
