/** TEST ONLY actual planner with public landmarks and synthetic road input.
 * Receiving map applications calculate their own real roads. No provider,
 * location, room, money or booking evidence is supplied by this fixture. */
import https from 'node:https';
import {createApp} from '../../server/app.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';

export const navigationPhonePlaces=Object.freeze([
 Object.freeze({id:'test-only-eiffel',label:'TEST ONLY · Tour Eiffel, Paris',coordinates:Object.freeze([2.2945,48.8584])}),
 Object.freeze({id:'test-only-arc',label:'TEST ONLY · Arc de Triomphe, Paris',coordinates:Object.freeze([2.295,48.8738])}),
 Object.freeze({id:'test-only-louvre',label:'TEST ONLY · Musée du Louvre, Paris',coordinates:Object.freeze([2.3364,48.8606])})
]);
export function navigationPhoneProvider(){
 const calls={geocode:0,roads:0,reverse:0},copy=point=>({id:point.id,label:point.label,coordinates:[...point.coordinates],source:ROUTE_SOURCE});
 const geographyProvider={capabilities:()=>({geocoding:'test-only',routing:'test-only'}),geocode:async query=>{calls.geocode++;const candidate=navigationPhonePlaces.find(point=>point.label.toLowerCase().includes(query.toLowerCase()));return {status:candidate?'ready':'no-results',source:ROUTE_SOURCE,candidates:candidate?[copy(candidate)]:[]};},reverse:async()=>{calls.reverse++;return {status:'unavailable',candidates:[],source:ROUTE_SOURCE};},route:async input=>{
  calls.roads++;const points=[input.origin,...input.waypoints??[],input.destination],coordinates=points.map(point=>[...point.coordinates]);
  if(points.some(point=>!navigationPhonePlaces.some(place=>JSON.stringify(place.coordinates)===JSON.stringify(point.coordinates))))return {status:'unavailable',source:ROUTE_SOURCE,routes:[]};
  const legs=coordinates.slice(1).map(()=>({distanceMeters:5000,durationSeconds:900}));
  return {status:'ready',...input,waypoints:input.waypoints??[],source:ROUTE_SOURCE,providerMode:'reference',dataMode:'provider-reference',fetchedAt:new Date().toISOString(),routes:[{id:'test-only-public-landmarks-'+calls.roads,distanceMeters:legs.length*5000,durationSeconds:legs.length*900,geometry:{type:'LineString',coordinates},legs,guidance:{status:'unavailable',steps:[]}}]};
 }};
 return {geographyProvider,calls};
}

/** @param {{key:any,cert:any,port?:number}} options */
export async function startNavigationPhoneFixture({key,cert,port=0}){
 const {geographyProvider,calls}=navigationPhoneProvider();
 const unavailable=async()=>({status:'unavailable',stations:[]}),app=createApp({env:{NODE_ENV:'production'},apiLimit:200,geographyProvider,fuelProvider:{query:unavailable},chargingProvider:{query:unavailable},placesProvider:async()=>[]});
 const server=https.createServer({key,cert},(req,res)=>app.emit('request',req,res));
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.removeListener('error',reject);resolve(undefined);});});
 return {server,calls,base:`https://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(server.address())).port}`,async close(){server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}};
}
