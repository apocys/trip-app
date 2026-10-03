/** TEST ONLY normalized supplier/geography adapters behind actual app HTTP services. */
import {createApp} from '../../server/app.mjs';
import {createLiveTripServices} from '../../server/live-trip.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../../server/hotels.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';
import {TOLL_SOURCE} from '../../server/tolls.mjs';
import {journeyRequestFromDraft} from '../../public/energy-plan-ui.mjs';

const day=offset=>{const date=new Date();date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10);};
export const dates={departure:day(2),checkin:day(2),checkout:day(3),fixedCheckout:day(4)};
export const party={adults:2,children:1,rooms:1};
export const origin={label:'TEST ONLY — Departure avenue, Paris',coordinates:[2.3,48.8]},destination={label:'TEST ONLY — Arrival square, Lyon',coordinates:[4.8,45.7]};
export const venues=[
 {id:'fixture-garden',name:'TEST ONLY — Garden stay',address:'TEST ONLY — 12 rue du Parc, Beaune',coordinates:[3.1,47.9],phone:'+33123456789',sourceUrl:HOTEL_DETAILS_SOURCE},
 {id:'fixture-riverside',name:'TEST ONLY — Riverside stay',address:'TEST ONLY — 48 quai des Fleurs, Dijon',coordinates:[3.2,47.8],phone:'+33987654321',sourceUrl:HOTEL_DETAILS_SOURCE},
 {id:'fixture-orchard',name:'TEST ONLY — Orchard stay',address:'TEST ONLY — 8 allée du Verger, Beaune',coordinates:[3.3,47.7],phone:'+33123456788',sourceUrl:HOTEL_DETAILS_SOURCE},
 {id:'fixture-fourth',name:'TEST ONLY — Fourth stay',address:'TEST ONLY — 24 rue des Voyageurs, Dijon',coordinates:[3.4,47.6],phone:'+33123456787',sourceUrl:HOTEL_DETAILS_SOURCE},
];
const planned=(id,label,coordinates,kind='break')=>({id,point:{label,coordinates},kind,reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null});
export function baseStops(){return [
 planned('fuel-before','TEST ONLY — Fuel and food pause',[2.8,48.2]),
 {...planned('stay-target','TEST ONLY — Original planned stay',[3.05,47.95],'stay'),checkin:dates.checkin,checkout:dates.checkout,phone:'+33123456111',sourceUrl:'https://example.com/test-only-original',party},
 {...planned('stay-fixed','TEST ONLY — Confirmed later stay',[4.1,46.5],'stay'),reservation:'confirmed',checkin:dates.checkout,checkout:dates.fixedCheckout,phone:'+33123456222',sourceUrl:'https://example.com/test-only-confirmed',party},
];}
export function currentPlan(result){
 const stops=baseStops(),schedule={version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId:'fuel-before',breakMinutes:20,nextDepartureLocal:null},{stopId:'stay-target',breakMinutes:null,nextDepartureLocal:dates.checkout+'T08:00'},{stopId:'stay-fixed',breakMinutes:null,nextDepartureLocal:dates.fixedCheckout+'T08:00'}]};
 const draftWindow=()=>({required:false,earliest:'',latest:'',allowWait:false,open:false});
 const energyDraft={capacity:'60',initial:'40',reserve:'5',consumption:'6',minimum:'5',timeValue:'10',maxExtra:'30',inventoryPrice:'1.8',mode:'equal-inventory',joint:true,priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480',destinationWindow:draftWindow(),stops:stops.map((stop,index)=>({id:stop.id,pointVersion:index+1,pointIdentity:JSON.stringify(stop.point),stopKind:stop.kind,pause:index===0?'20':'0',rest:index===0?'20':'480',cost:index===0?'4':index===1?'':'0',required:index===0,window:draftWindow(),offers:index===0?[{id:'entered-fuel',sourceMode:'manual',quantity:'10',from:'',duration:'10',price:'18',compatible:false,eligible:false}]:[]}))};
 const settings={departureDate:dates.departure,party,preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120},vehicle:{kind:'petrol'}};
 const snapshot={historical:false,origin,destination,selectedRouteId:result.routes[0].id,stops,result},journey=journeyRequestFromDraft(snapshot,'petrol',stops,energyDraft,{...settings,schedule,stops});
 journey.energy.routeIds=[result.routes[0].id];
 return {journey,snapshot,settings,schedule,energyDraft,sourceExpiry:new Date(Math.min(Date.parse(result.quoteExpiresAt),Date.parse(result.fetchedAt)+900000)).toISOString(),fuelExpiry:null,evExpiry:null};
}
function road(input){
 const points=[input.origin,...(input.waypoints??[]),input.destination],index=venues.findIndex(venue=>(input.waypoints??[]).some(point=>JSON.stringify(point.coordinates)===JSON.stringify(venue.coordinates))),durationSeconds=7200+Math.max(0,index)*300,distanceMeters=200000+Math.max(0,index)*10000,count=points.length-1;
 return {id:'test-only-road-'+(index<0?'base':index),durationSeconds,distanceMeters,geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},legs:Array.from({length:count},(_,i)=>({durationSeconds:i===count-1?durationSeconds-Math.floor(durationSeconds/count)*(count-1):Math.floor(durationSeconds/count),distanceMeters:i===count-1?distanceMeters-Math.floor(distanceMeters/count)*(count-1):Math.floor(distanceMeters/count)}))};
}
export async function startOvernightAlternativesFixture(){
 const calls={roads:[],roadTimes:[],hotels:[],tolls:[],comparisons:[]},state={hold:null,failVenue:null,sourceAgeMs:0,rateAgeMs:0,expiringVenue:null,missingPhoneVenue:null,pointExpiryMs:2000,activeRoads:0,maxActiveRoads:0};
 const unexpected=async()=>{throw new Error('Unexpected account/provider action in TEST ONLY overnight alternative fixture');};
 const services=createLiveTripServices({env:{},budget:{reserve:unexpected,status:async()=>({enabled:false})},hotels:{capabilities:()=>(/** @type {any} */({configured:true})),query:async input=>{
  calls.hotels.push(structuredClone(input));const query=validateHotelQuery(input);
  return {...query,status:'ready',environment:'production',sandbox:false,fetchedAt:new Date(Date.now()-state.rateAgeMs).toISOString(),sourceUrl:HOTEL_SOURCE,recommendation:null,hotels:venues.map((venue,index)=>({...venue,phone:venue.id===state.missingPhoneVenue?null:venue.phone,...(venue.id===state.expiringVenue?{pointExpiresAt:new Date(Date.now()+state.pointExpiryMs).toISOString()}:{}),sandbox:false,photos:[],offers:[{id:'fixture-offer-'+index,roomName:'TEST ONLY — Family room',checkin:query.checkin,checkout:query.checkout,nights:query.nights,occupancies:query.occupancies,occupancyConfirmed:true,sandbox:false,refundableTag:'RFN',cancellationPolicies:[],price:{complete:true,status:'complete-provider-quote',currency:'EUR',basis:'whole-stay-all-requested-rooms',totalCents:10400+index*5000,retailTotalCents:10400+index*5000,publicPriceCents:10400+index*5000,providerPublicSubtotalCents:10400+index*5000,excludedTaxesAndFeesCents:0,taxesAndFees:[]}}]}))};
 },detail:unexpected},tolls:{capabilities:()=>(/** @type {any} */({configured:true})),query:async input=>{calls.tolls.push(structuredClone(input));return {status:'ready',currency:'EUR',tollCents:500,sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',departureAt:input.departureAt,observedAt:new Date().toISOString(),hasTolls:true};}},evPrices:{capabilities:()=>(/** @type {any} */({configured:false})),query:unexpected},vehicleCatalog:{query:unexpected}});
 const compare=services.itineraryComparison;services.itineraryComparison=async(input,options)=>{calls.comparisons.push(structuredClone(input));return compare(input,options);};
 const server=createApp({env:{},liveServices:services,apiLimit:2000,vehicleCatalog:{query:unexpected},geographyProvider:{geocode:unexpected,route:async input=>{
  calls.roads.push(structuredClone(input));calls.roadTimes.push(Date.now());state.activeRoads++;state.maxActiveRoads=Math.max(state.maxActiveRoads,state.activeRoads);
  try{const venue=venues.find(venue=>(input.waypoints??[]).some(point=>JSON.stringify(point.coordinates)===JSON.stringify(venue.coordinates)));if(venue&&state.hold)await state.hold.promise;if(venue?.id===state.failVenue)return {status:'unavailable',source:ROUTE_SOURCE,routes:[]};return {status:'ready',...input,waypoints:input.waypoints??[],source:ROUTE_SOURCE,providerMode:'reference',dataMode:'provider-reference',fetchedAt:new Date(Date.now()-state.sourceAgeMs).toISOString(),routes:[road(input)]};}finally{state.activeRoads--;}
 }},fuelProvider:{query:unexpected},chargingProvider:{query:unexpected},placesProvider:async()=>[]});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
 return {server,base,state,calls,hold(){let release;const promise=new Promise(resolve=>{release=resolve;});state.hold={promise,release:()=>release(undefined)};return state.hold;},async seed(){const response=await fetch(base+'/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({origin,destination,waypoints:baseStops().map(stop=>stop.point)})});if(!response.ok)throw new Error('TEST ONLY seed road failed');const result=await response.json();const areasResponse=await fetch(base+'/api/trip-stops',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({quoteToken:result.quoteToken,routeId:result.routes[0].id,maxDailyDrivingHours:6,departureDate:dates.departure})});if(!areasResponse.ok)throw new Error('TEST ONLY seed area failed');const areas=await areasResponse.json(),query={anchorToken:areas.anchors[0].anchorToken,checkin:dates.checkin,checkout:dates.checkout,adults:party.adults,children:[7],rooms:party.rooms,guestNationality:'FR'};const ratesResponse=await fetch(base+'/api/hotels/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(query)});if(!ratesResponse.ok)throw new Error('TEST ONLY seed rates failed');return {current:currentPlan(result),rates:await ratesResponse.json(),query};},async close(){state.hold?.release();server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}};
}
