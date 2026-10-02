/** TEST ONLY suppliers, real createApp route/fuel registries and itinerary service. */
import {createApp} from '../../server/app.mjs';
import {FUEL_SOURCE} from '../../server/fuel.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';
import {angle,vector,R} from '../../shared/road-areas.mjs';
const day=n=>{const d=new Date();d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const dates={departure:day(2),second:day(3)},party={adults:2,children:0,rooms:1};
export const origin={label:'TEST ONLY — Place Bellecour, Lyon',coordinates:[4.8357,45.764]};
export const fixed={label:'TEST ONLY — Confirmed riverside stay, Valence',coordinates:[4.8924,44.9334]};
export const destination={label:'TEST ONLY — Allées provençales, Montélimar',coordinates:[4.75,44.559]};
export const stations=[{id:'test-only-fuel-garden',coordinates:[4.858,45.46],price:1703,address:'TEST ONLY — Garden refill avenue'},{id:'test-only-fuel-river',coordinates:[4.872,45.44],price:1649,address:'TEST ONLY — River refill avenue'},{id:'test-only-fuel-hill',coordinates:[4.865,45.451],price:1681,address:'TEST ONLY — Hill refill avenue'}];
const length=coordinates=>coordinates.slice(1).map((p,i)=>angle(vector(coordinates[i]),vector(p))*R);
export async function startFuelJourneysFixture(){
 const observation=new Date().toISOString();
 const calls={roads:[],fuel:[],comparisons:[],requests:[],unexpected:0},state={hold:null,fuelAgeMs:0,roadAgeMs:0,failNext:false};
 const geographyProvider={geocode:async query=>({status:'ready',source:ROUTE_SOURCE,candidates:[{...(query.includes('Bellecour')?origin:query.includes('provençales')?destination:fixed),id:'test-only-point',source:ROUTE_SOURCE}]}),route:async input=>{
  calls.roads.push(structuredClone(input));if(state.hold)await state.hold.promise;if(state.failNext){state.failNext=false;return {status:'unavailable',source:ROUTE_SOURCE,routes:[]};}
  const points=[input.origin,...input.waypoints??[],input.destination],coordinates=points.map(p=>p.coordinates),via=points.find(p=>p.label.includes('refill avenue')),river=via?.label.includes('River'),distanceMeters=via?(river?175000:170000):160000,durationSeconds=via?(river?9900:9600):9000,distances=length(coordinates),sum=distances.reduce((a,b)=>a+b,0);
  let distanceDone=0,timeDone=0;const legs=distances.map((distance,i)=>{const last=i===distances.length-1,d=last?distanceMeters-distanceDone:Math.floor(distanceMeters*distance/sum),s=last?durationSeconds-timeDone:Math.floor(durationSeconds*distance/sum);distanceDone+=d;timeDone+=s;return {distanceMeters:d,durationSeconds:s};});
  return {status:'ready',...input,waypoints:input.waypoints??[],source:ROUTE_SOURCE,providerMode:'reference',dataMode:'provider-reference',fetchedAt:new Date(Date.now()-state.roadAgeMs).toISOString(),routes:[{id:'test-only-fuel-road-'+calls.roads.length,distanceMeters,durationSeconds,geometry:{type:'LineString',coordinates},legs,guidance:{status:'ready',provider:'TEST ONLY',steps:legs.flatMap((leg,i)=>[{...leg,legIndex:i,stepIndex:0,name:'TEST ONLY road',ref:'',destinations:'',geometry:{type:'LineString',coordinates:[coordinates[i],coordinates[i+1]]},maneuver:{type:'depart',modifier:null,location:coordinates[i],bearingBefore:180,bearingAfter:180,exit:null},lanes:[]},{distanceMeters:0,durationSeconds:0,legIndex:i,stepIndex:1,name:'TEST ONLY arrival',geometry:{type:'LineString',coordinates:[coordinates[i+1],coordinates[i+1]]},maneuver:{type:'arrive',location:coordinates[i+1]},lanes:[]}])}}]};
 }};
 const fuelProvider={query:async(search,fuel)=>{calls.fuel.push({search:structuredClone(search),fuel});const fetchedAt=new Date(Date.now()-state.fuelAgeMs).toISOString(),observedAt=observation;return {status:'ready',searchMode:'coordinates',coordinates:search.coordinates,radiusKm:search.radiusKm,fuel,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fetchedAt,truncated:false,stations:stations.map(s=>({id:s.id,address:s.address,city:'TEST ONLY fixture town',postalCode:'26000',coordinates:{lon:s.coordinates[0],lat:s.coordinates[1]},fuel,priceMilliEurosPerLitre:s.price,pricePerLitre:s.price/1000,observedAt,fetchedAt,freshness:'reported-within-24h',stockStatus:'unknown',sourceUrl:FUEL_SOURCE}))};}};
 const server=createApp({env:{},apiLimit:2000,geographyProvider,fuelProvider,chargingProvider:{query:async()=>({status:'no-data',stations:[]})},placesProvider:async()=>[]});
 server.on('request',(req,res)=>{if(!req.url?.startsWith('/api/'))return;const evidence={path:req.url,closedBeforeResponse:false};calls.requests.push(evidence);res.once('close',()=>{evidence.closedBeforeResponse=!res.writableEnded;});if(req.url.startsWith('/api/itinerary-comparison')){let body='';req.on('data',chunk=>{body+=chunk;});req.on('end',()=>{try{calls.comparisons.push(JSON.parse(body));}catch{/* Explicit abort. */}});}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`;
 return {base,calls,state,hold(){let release;const promise=new Promise(resolve=>{release=resolve;});state.hold={promise,release:()=>{state.hold=null;release(undefined);}};return state.hold;},async close(){state.hold?.release();server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}};
}
