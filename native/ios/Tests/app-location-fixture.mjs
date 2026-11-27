/** TEST ONLY: ordinary app and genuine native bridge; synthetic geography only. */
import https from 'node:https';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createApp} from '../../../server/app.mjs';

const source=Object.freeze({name:'TEST ONLY GPS geography fixture',url:'https://127.0.0.1:4445/__qa/health',attribution:'TEST ONLY synthetic address and road; no production routing evidence.'});
const paris=Object.freeze([2.3522,48.8566]),lyon=Object.freeze([4.8357,45.764]);
const near=(coordinates,target)=>coordinates.every((value,index)=>Math.abs(value-target[index])<0.00001);
const point=(id,label,coordinates)=>({id,label,coordinates:[...coordinates],source:{...source}});
// A fresh fixed environment prevents inherited account credentials or provider approvals.
const env=Object.freeze({NODE_ENV:'production',TRIP_HOTELS_ENABLED:'false',TRIP_TOLLS_ENABLED:'false',TRIP_EV_PRICES_ENABLED:'false',TRIP_TOMTOM_ROUTING_ENABLED:'false',TRIP_REFERENCE_ROUTING_ENABLED:'false',TRIP_IGN_USAGE_APPROVED:'false',TRIP_CHARGEPRICE_COMMERCIAL_APPROVED:'false',TRIP_CHARGEPRICE_MAPPING_APPROVED:'false',TRIP_CHARGEPRICE_CACHE_APPROVED:'false',TRIP_CHARGEPRICE_VEHICLES_APPROVED:'false',TRIP_PRIVACY_APPROVED:'false',TRIP_VISUAL_RIGHTS_APPROVED:'false'});

/** No browser script, asset rewrite, location callback or clock replacement. */
export function createAppLocationFixture({key,cert,runId=randomUUID()}) {
 const calls={geocode:[],reverse:[],roads:[],fuel:[],charging:[],http:[]};
 const geographyProvider={
  capabilities:()=>({geocoding:'test-only',routing:'test-only'}),
  geocode:async query=>{
   calls.geocode.push({query,receivedAt:new Date().toISOString()});
   const candidate=/lyon/iu.test(query)?point('test-only-lyon','TEST ONLY — Lyon arrival',lyon):null;
   return {status:candidate?'ready':'no-results',source:{...source},candidates:candidate?[candidate]:[]};
  },
  reverse:async coordinates=>{
   calls.reverse.push({coordinates:[...coordinates],receivedAt:new Date().toISOString()});
   // Deliberately distinct from the sensor point: address enrichment must not snap GPS.
   const candidate=near(coordinates,paris)?{...point('test-only-paris-address','TEST ONLY — Paris departure address',[2.3532,48.8576]),precision:'address',distanceMeters:133}:null;
   return {status:candidate?'ready':'no-results',source:{...source},candidates:candidate?[candidate]:[]};
  },
  route:async input=>{
   calls.roads.push({input:structuredClone(input),receivedAt:new Date().toISOString()});
   if(!near(input.origin.coordinates,paris)||!near(input.destination.coordinates,lyon))return {status:'unavailable',source:{...source},routes:[]};
   const coordinates=[input.origin,...input.waypoints??[],input.destination].map(row=>[...row.coordinates]);
   const count=coordinates.length-1,split=(total,index)=>Math.floor(total/count)+(index<total%count?1:0);
   const legs=coordinates.slice(1).map((_,index)=>({distanceMeters:split(460000,index),durationSeconds:split(18000,index)}));
   return {status:'ready',...structuredClone(input),waypoints:structuredClone(input.waypoints??[]),source:{...source},providerMode:'reference',dataMode:'provider-reference',fetchedAt:new Date().toISOString(),routes:[{id:'test-only-gps-lyon-'+createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0,16),distanceMeters:460000,durationSeconds:18000,geometry:{type:'LineString',coordinates},legs,guidance:{status:'unavailable',steps:[]}}]};
  }
 };
 const noData=name=>async(...args)=>{calls[name].push({args:structuredClone(args.slice(0,-1)),receivedAt:new Date().toISOString()});return {status:'unavailable',stations:[],sourceUrl:source.url,disclosure:'TEST ONLY no supplier data.'};};
 const app=createApp({env,apiLimit:500,geographyProvider,fuelProvider:{query:noData('fuel')},chargingProvider:{query:noData('charging')},placesProvider:async()=>[]});
 const server=https.createServer({key,cert},(request,response)=>{
  const path=new URL(request.url,'https://127.0.0.1').pathname;
  if(path.startsWith('/api/'))calls.http.push({method:request.method,path,host:request.headers.host,origin:request.headers.origin??null,receivedAt:new Date().toISOString()});
  if(path==='/__qa/health'||path==='/__qa/state'){
   const allowed=request.method==='GET'&&request.headers['sec-fetch-site']!=='cross-site'&&(!request.headers.origin||request.headers.origin===`https://${request.headers.host}`);
   response.writeHead(allowed?200:403,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   response.end(JSON.stringify(allowed?{testOnly:true,runId,fixture:'ordinary-app-location',paidProvidersEnabled:false,...(path==='/__qa/state'?{calls}:{} )}:{error:'Fixture same-origin GET required'}));return;
  }
  // Forward the original request, including its host, origin and untouched body.
  app.emit('request',request,response);
 });
 return {server,calls,runId};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {server,runId}=createAppLocationFixture({key:readFileSync(process.env.MILOROUTE_TEST_TLS_KEY),cert:readFileSync(process.env.MILOROUTE_TEST_TLS_CERT)});
 server.listen(4445,'127.0.0.1',()=>console.log(JSON.stringify({testOnly:true,origin:'https://127.0.0.1:4445',fixture:'ordinary-app-location',runId})));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.closeAllConnections();server.close(()=>process.exit(0));});
}
