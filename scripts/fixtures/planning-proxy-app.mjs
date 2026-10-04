/** TEST ONLY held supplier against the real createApp default HTTP deadline.
 * Mounted read-only in a private network; never imported by the server entrypoint. */
import {pathToFileURL} from 'node:url';
import {createApp} from '../../server/app.mjs';
import {createLiveTripServices} from '../../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../../server/geography.mjs';
import {TICKET_LIMITS} from '../../server/ticket-capacity.mjs';

const HOLD_MS=37000;
const request={origin:{label:'TEST ONLY public departure',coordinates:[2.35,48.85]},destination:{label:'TEST ONLY public arrival',coordinates:[4.83,45.76]},waypoints:[]};
function preview(input,id='held-road') {
 return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:new Date().toISOString(),...structuredClone(input),routes:[{id,distanceMeters:100000,durationSeconds:3600,legs:[{distanceMeters:100000,durationSeconds:3600}],geometry:{type:'LineString',coordinates:[input.origin.coordinates,input.destination.coordinates]}}]};
}
export function startPlanningProxyFixture() {
 const counters={routeCalls:0,routeReturned:false,routeAborted:false,abortElapsedMs:null,routeElapsedMs:null,registrationCalls:0,externalProviderAttempts:0};
 globalThis.fetch=async()=>{counters.externalProviderAttempts++;throw new Error('TEST ONLY external requests are forbidden.');};
 const env={NODE_ENV:'production',TRIP_TRUST_PROXY:'true',TRIP_GEOGRAPHY_ENABLED:'false'};
 const live=createLiveTripServices({env});
 const seeds=Array.from({length:TICKET_LIMITS.routes.maxEntries-1},(_,index)=>live.register(preview(request,'seed-'+index),request));
 const register=live.register;
 live.register=(result,input)=>{counters.registrationCalls++;return register(result,input);};
 const never=async()=>{counters.externalProviderAttempts++;throw new Error('TEST ONLY other providers are forbidden.');};
 const server=createApp({env,apiLimit:60,liveServices:live,geographyProvider:{geocode:never,reverse:never,capabilities:()=>({routing:'disabled',geocoding:'disabled'}),route:async(input,options)=>{
  counters.routeCalls++;const started=performance.now();
  const aborted=()=>{counters.routeAborted=true;counters.abortElapsedMs=Math.round(performance.now()-started);};
  options.signal.addEventListener('abort',aborted,{once:true});
  try {await new Promise(resolve=>setTimeout(resolve,HOLD_MS));counters.routeReturned=true;counters.routeElapsedMs=Math.round(performance.now()-started);return preview(input);}
  finally {options.signal.removeEventListener('abort',aborted);}
 }},fuelProvider:{query:never},chargingProvider:{query:never}});
 const handler=server.listeners('request')[0];server.removeAllListeners('request');let capacityProof;
 server.on('request',(req,res)=>{
  if(req.method==='GET'&&['/__planning-proxy/input','/__planning-proxy/report'].includes(req.url)) {
   res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(req.url.endsWith('/input')?request:{testOnly:true,...counters,holdMs:HOLD_MS,seededRoads:seeds.length,uid:process.getuid?.(),nodeVersion:process.version}));return;
  }
  if(req.method==='POST'&&req.url==='/__planning-proxy/capacity') {
   if(!capacityProof){
    if(!counters.routeReturned||counters.registrationCalls!==0){res.writeHead(409);res.end('{}');return;}
    let finalSlotAccepted=false,overflowRejected=false,originalRoadValid=false;
    try{live.register(preview(request,'last-free-slot'),request);finalSlotAccepted=true;}catch{}
    try{live.register(preview(request,'overflow'),request);}catch(error){overflowRejected=error.code==='PLANNER_CAPACITY';}
    try{const root=seeds[0];originalRoadValid=live.stops({quoteToken:root.quoteToken,routeId:root.routes[0].id,maxDailyDrivingHours:6,departureDate:new Date().toISOString().slice(0,10)}).status==='ready';}catch{}
    capacityProof={testOnly:true,finalSlotAccepted,overflowRejected,originalRoadValid,registrationCalls:counters.registrationCalls,externalProviderAttempts:counters.externalProviderAttempts};
   }
   res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(capacityProof));return;
  }
  void handler.call(server,req,res);
 });
 server.listen(4173,'0.0.0.0');return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)startPlanningProxyFixture();
