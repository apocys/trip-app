/** TEST ONLY suppliers behind the actual app server. No upstream accounts or clock replacement. */
import {createApp} from '../../server/app.mjs';
import {createLiveTripServices} from '../../server/live-trip.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../../server/hotels.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';
export {dates,party,origin,destination,venues} from './overnight-alternatives-browser.mjs';
import {origin,destination,venues} from './overnight-alternatives-browser.mjs';

export const fuel={id:'test-only-fuel',label:'TEST ONLY — Fuel and food pause',coordinates:[2.8,48.2],source:ROUTE_SOURCE};
export const original={id:'test-only-original',label:'TEST ONLY — Original planned stay',coordinates:[3.05,47.95],source:ROUTE_SOURCE};
export const fixed={id:'test-only-confirmed',label:'TEST ONLY — Confirmed later stay',coordinates:[4.1,46.5],source:ROUTE_SOURCE};
export async function startOvernightTripFixture(){
 const calls={roads:[],roadTimes:[],hotels:[],details:[],comparisons:[],geocodes:[],tolls:0,unexpected:0};
 const state={missingPoint:false,detailMode:'opposite',firstDetailAt:null};
 const forbidden=async()=>{calls.unexpected++;throw new Error('Unexpected provider action in TEST ONLY full-trip proof');};
 const services=createLiveTripServices({env:{},budget:{reserve:forbidden,status:async()=>({enabled:false})},hotels:{capabilities:()=>(/** @type {any} */({configured:true,sandbox:false})),query:async input=>{
  calls.hotels.push(structuredClone(input));const query=validateHotelQuery(input);
  return {...query,status:'ready',environment:'production',sandbox:false,fetchedAt:new Date().toISOString(),sourceUrl:HOTEL_SOURCE,recommendation:null,hotels:venues.slice(0,2).map((venue,index)=>({...venue,...(state.missingPoint&&index===0?{coordinates:null,phone:null}:{}),sandbox:false,sourceUrl:HOTEL_DETAILS_SOURCE,photos:[],offers:[{id:'fixture-offer-'+index,roomName:'TEST ONLY — Family room',checkin:query.checkin,checkout:query.checkout,nights:query.nights,occupancies:query.occupancies,occupancyConfirmed:true,sandbox:false,refundableTag:'RFN',cancellationPolicies:[],price:{complete:true,status:'complete-provider-quote',currency:'EUR',basis:'whole-stay-all-requested-rooms',totalCents:10400+index*5000,retailTotalCents:10400+index*5000,publicPriceCents:10400+index*5000,providerPublicSubtotalCents:10400+index*5000,excludedTaxesAndFeesCents:0,taxesAndFees:[]}}]}))};
 },detail:async input=>{
  calls.details.push(structuredClone(input));const venue=venues[0],opposite=state.detailMode==='opposite',aged=state.detailMode==='aged',at=Date.now()-(aged?599000:0);if(aged)state.firstDetailAt=at;
  return {status:'ready',environment:'production',sandbox:false,fetchedAt:new Date(at).toISOString(),sourceUrl:HOTEL_DETAILS_SOURCE,hotel:{id:input.hotelId,name:opposite?'TEST ONLY — Wrong opposite property':venue.name,address:opposite?'TEST ONLY — Wrong opposite address':venue.address,...(state.detailMode==='phone'?{}:{coordinates:opposite?venues[1].coordinates:venue.coordinates}),phone:opposite?venues[1].phone:state.detailMode==='phone'?'+33123456788':venue.phone,sourceUrl:HOTEL_DETAILS_SOURCE}};
 }},tolls:{capabilities:()=>(/** @type {any} */({configured:false})),query:forbidden},evPrices:{capabilities:()=>(/** @type {any} */({configured:false})),query:forbidden},vehicleCatalog:{query:forbidden}});
 const comparison=services.itineraryComparison;services.itineraryComparison=async(input,options)=>{calls.comparisons.push(structuredClone(input));return comparison(input,options);};
 const geographyProvider={geocode:async query=>{calls.geocodes.push(query);const point=query.includes('Departure')?origin:query.includes('Arrival')?destination:query.includes('Fuel')?fuel:query.includes('Confirmed')?fixed:query.includes('Original')?original:{...venues[query.includes('Riverside')?1:0],label:venues[query.includes('Riverside')?1:0].name};return {status:'ready',source:ROUTE_SOURCE,candidates:[{...point,id:point.id??'test-only-endpoint',source:ROUTE_SOURCE}]};},route:async input=>{
  calls.roads.push(structuredClone(input));calls.roadTimes.push(Date.now());const points=[input.origin,...(input.waypoints??[]),input.destination],index=venues.findIndex(venue=>(input.waypoints??[]).some(point=>JSON.stringify(point.coordinates)===JSON.stringify(venue.coordinates))),durationSeconds=7200+Math.max(0,index)*300,distanceMeters=200000+Math.max(0,index)*10000,count=points.length-1;
  const route={id:'test-only-full-trip-'+(index<0?'original':index),distanceMeters,durationSeconds,geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},legs:Array.from({length:count},(_,i)=>({durationSeconds:i===count-1?durationSeconds-Math.floor(durationSeconds/count)*(count-1):Math.floor(durationSeconds/count),distanceMeters:i===count-1?distanceMeters-Math.floor(distanceMeters/count)*(count-1):Math.floor(distanceMeters/count)}))};
  return {status:'ready',...input,waypoints:input.waypoints??[],source:ROUTE_SOURCE,providerMode:'reference',dataMode:'provider-reference',fetchedAt:new Date().toISOString(),routes:[route]};
 }};
 const server=createApp({env:{},apiLimit:2000,liveServices:services,vehicleCatalog:{query:forbidden},geographyProvider,fuelProvider:{query:async()=>({status:'no-data',stations:[]})},chargingProvider:{query:async()=>({status:'no-data',stations:[]})},placesProvider:async()=>[]});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
 return {base,calls,state,async close(){server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}};
}
