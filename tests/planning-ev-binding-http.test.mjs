import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createEvPriceProvider,EV_PRICE_SOURCE} from '../server/ev-prices.mjs';
import {createProviderBudget,initializeProviderBudget} from '../server/provider-budget.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {CHARGING_SOURCE} from '../server/charging.mjs';

// Real local HTTP, private road/corridor registration, operation authority and
// durable test ledger; all directory/catalog/Chargeprice upstream data is synthetic.
const START=Date.parse('2026-10-05T08:00:00Z'),iso=new Date(START).toISOString();
const VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71',OTHER_VEHICLE='46adf982-4e41-431b-833a-dfa89b484c72';
const TARIFF='c6adf982-4e41-431b-833a-dfa89b484c75',OTHER_TARIFF='c6adf982-4e41-431b-833a-dfa89b484c76';
const request={origin:{label:'TEST ONLY start',coordinates:[2,47]},destination:{label:'TEST ONLY end',coordinates:[2.3,47]},waypoints:[]};
const station={id:'binding-station',name:'TEST ONLY charger',address:'10 TEST ONLY road',city:'Test city',coordinates:[2,47],sourceUrl:CHARGING_SOURCE,directorySourceUrl:CHARGING_SOURCE,fetchedAt:iso,points:[{id:'FRTESTPOINT',connectors:['ccs'],powerKw:150,availability:'unknown',availabilityObservedAt:null}]};
const declaration=()=>({vehicleId:VEHICLE,targetSoc:80,tariffIds:[TARIFF,OTHER_TARIFF],maxMonthlyFees:5,language:'fr'});
function binding(evDeclaration){return {settings:{departureDate:'2026-10-06',party:{adults:1,children:0,rooms:1},vehicle:{kind:'ev'}},schedule:{version:1,timeZone:'Europe/Paris',departureTime:'10:00',stops:[]},options:evDeclaration===undefined?{}:{evDeclaration}};}
async function fixture(t){
 const directory=await mkdtemp(path.join(tmpdir(),'miloroute-ev-binding-')),ledger=path.join(directory,'budget.json'),mapping=path.join(directory,'stations.json');
 assert.equal(await initializeProviderBudget(ledger,{fairness:true,now:()=>START}),true);
 await writeFile(mapping,JSON.stringify({version:1,stations:{[station.id]:{network:TARIFF,coordinates:station.coordinates,country:'FR',chargePoints:[{plug:'ccs',powerKw:150}],sourceUrl:EV_PRICE_SOURCE,verifiedAt:'2026-10-05'}}}));
 const env={TRIP_PROVIDER_BUDGET_FILE:ledger,TRIP_EV_DAILY_LIMIT:'10',TRIP_EV_MONTHLY_LIMIT:'10',TRIP_EV_PRICES_ENABLED:'true',TRIP_CHARGEPRICE_KEY:'test-only-no-real-key',TRIP_CHARGEPRICE_COMMERCIAL_APPROVED:'true',TRIP_CHARGEPRICE_MAPPING_APPROVED:'true',TRIP_CHARGEPRICE_STATION_MAP_FILE:mapping};
 const calls={prices:[],catalog:0,estimates:0,reservations:0};
 const ledgerBudget=createProviderBudget({env,now:()=>START});
 const budget={...ledgerBudget,reserve:async(provider,options)=>{calls.reservations++;return ledgerBudget.reserve(provider,options);}};
 const prices=createEvPriceProvider({env,now:()=>START,budget,fetchImpl:async(url,options)=>{assert.equal(url,'https://api.chargeprice.app/v1/charge_prices');calls.prices.push({body:JSON.parse(options.body),language:options.headers['Accept-Language']});return Response.json({data:[]});}});
 const live=createLiveTripServices({env,now:()=>START,budget,evPrices:{capabilities:prices.capabilities,query:async(...args)=>{calls.estimates++;return prices.query(...args);}},vehicleCatalog:{query:async()=>{calls.catalog++;return {status:'ready',vehicles:[{id:VEHICLE,label:'TEST ONLY model'},{id:OTHER_VEHICLE,label:'TEST ONLY other model'}]};}}});
 const server=createApp({env,now:()=>START,apiLimit:1000,planningDeadlineMs:15000,liveServices:live,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'ready',...structuredClone(request),routes:[{id:'binding-road',distanceMeters:22000,durationSeconds:1800,geometry:{type:'LineString',coordinates:[request.origin.coordinates,request.destination.coordinates]},legs:[{distanceMeters:22000,durationSeconds:1800}]}],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso})},chargingProvider:{query:async search=>({status:'ready',coordinates:search.coordinates,radiusKm:10,sourceUrl:CHARGING_SOURCE,fetchedAt:iso,totalReportedRowsInBoundingBox:1,returnedReportedRows:1,truncated:false,stations:[structuredClone(station)]})}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{await server.shutdown();await rm(directory,{recursive:true,force:true});});
 const base=`http://127.0.0.1:${server.address().port}`;
 const post=(pathname,input,operation)=>fetch(base+pathname,{method:'POST',headers:{'content-type':'application/json',...(operation?{'X-Miloroute-Planning-Operation':operation}: {})},body:JSON.stringify(input)});
 const routed=await post('/api/route',request);assert.equal(routed.status,200);const root=await routed.json();
 async function begin(value){const response=await post('/api/planning-operations',{root:{quoteToken:root.quoteToken,routeId:'binding-road'},binding:binding(value)});assert.equal(response.status,200);return (await response.json()).token;}
 // The actual corridor issues its private token; no client registry/proof injection.
 const found=await post('/api/charging-corridor',{quoteToken:root.quoteToken,routeId:'binding-road'});assert.equal(found.status,200);const corridor=await found.json();assert.equal(corridor.status,'ready');assert.match(corridor.stationToken,/^[A-Za-z0-9_-]{32}$/);assert.equal(corridor.stations[0].id,station.id);
 const query={stationToken:corridor.stationToken,stationId:station.id,vehicleId:VEHICLE,socStart:20,socEnd:80,startTimeMinutes:600,tariffIds:[TARIFF,OTHER_TARIFF],maxMonthlyFees:5,language:'fr'};
 const spent=async()=>(await budget.status()).providers.ev.dailyUsed;
 return {post,begin,calls,query,spent};
}
async function denied(response){assert.equal(response.status,400);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal((await response.json()).error.code,'PLANNING_OPERATION');}

test('operation rejects changed immutable EV declarations before catalog, price dispatch or reservation', {timeout:10000},async t=>{
 const f=await fixture(t),operation=await f.begin(declaration());
 for(const patch of [{vehicleId:OTHER_VEHICLE},{socEnd:70},{tariffIds:[]},{tariffIds:[TARIFF]},{maxMonthlyFees:6},{language:'en'},{tariffIds:[TARIFF,TARIFF]}]){
  await denied(await f.post('/api/ev/session-estimates',{...f.query,...patch},operation));
  assert.equal(f.calls.catalog,0);assert.equal(f.calls.estimates,0);assert.equal(f.calls.reservations,0);assert.deepEqual(f.calls.prices,[]);assert.equal(await f.spent(),0);
 }
});

test('operation keeps tariff-set identity but permits separately derived arrival SOC and start clocks', {timeout:10000},async t=>{
 const f=await fixture(t),operation=await f.begin(declaration());
 for(const patch of [{tariffIds:[OTHER_TARIFF,TARIFF]},{socStart:35.5,startTimeMinutes:780}]){
  const response=await f.post('/api/ev/session-estimates',{...f.query,...patch},operation);assert.equal(response.status,200);assert.equal((await response.json()).status,'no-data');
 }
 assert.equal(f.calls.catalog,4);assert.equal(f.calls.estimates,2);assert.equal(f.calls.reservations,2);assert.equal(f.calls.prices.length,2);assert.equal(await f.spent(),2);
 assert.deepEqual(f.calls.prices.map(row=>row.body.data.attributes.options.battery_range),[[20,80],[35.5,80]]);
 assert.deepEqual(f.calls.prices.map(row=>row.body.data.attributes.options.start_time),[600,780]);
 assert.ok(f.calls.prices.every(row=>row.language==='fr'&&row.body.data.attributes.options.max_monthly_fees===5));
});

test('absent, null or incomplete EV declaration cannot authorize a session under another operation', {timeout:10000},async t=>{
 const f=await fixture(t);
 for(const value of [undefined,null,{}]){const operation=await f.begin(value);await denied(await f.post('/api/ev/session-estimates',f.query,operation));}
 assert.equal(f.calls.catalog,0);assert.equal(f.calls.estimates,0);assert.equal(f.calls.reservations,0);assert.deepEqual(f.calls.prices,[]);assert.equal(await f.spent(),0);
});

test('existing EV option defaults normalize equally and direct manual requests keep their own contract', {timeout:10000},async t=>{
 const f=await fixture(t),operation=await f.begin({vehicleId:VEHICLE,targetSoc:80});
 const {tariffIds,maxMonthlyFees,language,...defaults}=f.query;
 for(const input of [defaults,{...defaults,tariffIds:[],maxMonthlyFees:0,language:'en'}]){const response=await f.post('/api/ev/session-estimates',input,operation);assert.equal(response.status,200);assert.equal((await response.json()).status,'no-data');}
 const manual=await f.post('/api/ev/session-estimates',{...f.query,vehicleId:OTHER_VEHICLE,socEnd:90,language:'en'});assert.equal(manual.status,200);assert.equal((await manual.json()).status,'no-data');
 assert.equal(f.calls.catalog,6);assert.equal(f.calls.estimates,3);assert.equal(f.calls.reservations,3);assert.equal(f.calls.prices.length,3);assert.equal(await f.spent(),3);
 assert.deepEqual(f.calls.prices[2].body.data.attributes.options.battery_range,[20,90]);
});
