import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createEvSessionRegistry,exactEvSessionUnits,exactEvSocEnergy} from '../server/ev-sessions.mjs';
import {createEvPriceProvider,EV_PRICE_SOURCE} from '../server/ev-prices.mjs';
import {createEnergyTripService} from '../server/energy-trip.mjs';
import {createJourneyTripService} from '../server/journey-trip.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {TOLL_SOURCE} from '../server/tolls.mjs';
const CLOCK=Date.parse('2026-10-02T12:00:00Z'),iso=value=>new Date(value).toISOString(),VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71',TARIFF='c6adf982-4e41-431b-833a-dfa89b484c75';
// TEST ONLY modeled session, exact finite road and no external provider calls.
function fixture({observed=CLOCK,approved=true,energyKwh=30,durationMinutes=30,socStart=20,socEnd=80}={}){
 let clock=CLOCK;
 const point={label:'TEST ONLY Avenue Paris charging station',coordinates:[2.3,48.87]},request={stationId:'station-one',vehicleId:VEHICLE,socStart,socEnd,startTimeMinutes:720};
 const result={status:'ready',...request,observedAt:iso(observed),sourceUrl:EV_PRICE_SOURCE,offers:[{tariffId:TARIFF,currency:'EUR',startTimeMinutes:720,monthlyFeeCents:1299,monthlyMinSpendCents:2000,eligibility:'registration-or-membership-needs-confirmation',feesComplete:false,pointEstimates:[{plug:'ccs',powerKw:150,sessionCents:1875,energyKwh,durationMinutes,isAveragePrice:false,noPriceReason:null,blockingFeeStartMinutes:60,feesComplete:false}]}]};
 const registry=createEvSessionRegistry({now:()=>clock,retentionApproved:()=>approved}),registered=registry.register({result,request,point,vehicleLabel:'TEST ONLY 50 kWh model',discoveryExpiresAt:CLOCK+600000});
 const selector={stopId:'ev-stop',offerId:'purchase',sessionToken:registered.sessionToken??'X'.repeat(32),tariffId:TARIFF,plug:'ccs',powerKw:150,vehicleId:VEHICLE,compatible:true,eligible:true,extraCostCents:0};
 const routeRequest={origin:{label:'TEST ONLY origin',coordinates:[2.29,48.85]},waypoints:[point],destination:{label:'TEST ONLY destination',coordinates:[2.32,48.89]}};
 const road={id:'test-road',distanceMeters:20000,durationSeconds:2000,legs:[{distanceMeters:10000,durationSeconds:1000},{distanceMeters:10000,durationSeconds:1000}],geometry:{type:'LineString',coordinates:[routeRequest.origin.coordinates,point.coordinates,routeRequest.destination.coordinates]}};
 const roadResult={status:'ready',...routeRequest,routes:[road],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(CLOCK)},entry={request:routeRequest,result:roadResult,routes:[road],expiresAt:CLOCK+900000};
 const energy={quoteToken:'R'.repeat(32),routeIds:[road.id],vehicle:{kind:'ev',capacityMilliUnits:50000,initialMilliUnits:(exactEvSocEnergy(50000,socStart,socEnd)?.fromMilliUnits??10000)+1000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:10000},stops:[{id:'ev-stop',point,elapsedSeconds:0,costs:[],energyRequired:true,energyOffers:[{id:'purchase',purchaseMilliUnits:30000,fromMilliUnits:exactEvSocEnergy(50000,socStart,socEnd)?.fromMilliUnits??10000,durationSeconds:1800,costCents:null,unknownComponents:[]}]}],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:null},evSessions:[selector]};
 const fullStop={id:'ev-stop',point,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null},context={departureDate:'2026-10-02',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'14:00',stops:[{stopId:'ev-stop',breakMinutes:15,nextDepartureLocal:null}]},party:{adults:1,children:0,rooms:1},stops:[fullStop],rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:'ev-stop',seconds:900}]};
 const options={now:()=>clock,getRouteEntry:()=>entry,resolveEvSession:registry.resolveEvSession};
 return {point,request,result,registry,registered,selector,energy,context,roadResult,routeRequest,entry,options,clock:()=>clock,setClock:value=>clock=value};
}
const candidate=f=>({id:'a',journey:{energy:f.energy,context:f.context},stays:[],tolls:'unknown'});
test('private modeled session binds original point/model/tariff/connector without label inference or mutation',()=>{
 const f=fixture(),before=structuredClone(f.result),lookup={...f.selector,point:f.point};assert.equal(f.registry.resolveEvSession(lookup).sessionCents,1875);assert.deepEqual(f.result,before);assert.equal(f.registered.sessionExpiresAt,iso(CLOCK+600000));
 assert.equal(f.registry.resolveEvSession({...lookup,point:{...f.point,label:'Different human stop label'}}).status,'ready');
 for(const patch of [{sessionToken:'X'.repeat(32)},{vehicleId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'},{tariffId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'},{plug:'type2'},{powerKw:151},{compatible:false},{eligible:false},{point:{...f.point,coordinates:[2.31,48.87]}}])assert.equal(f.registry.resolveEvSession({...lookup,...patch}).status,'unknown');
 f.result.offers[0].pointEstimates[0].sessionCents=1;assert.equal(f.registry.resolveEvSession(lookup).sessionCents,1875);
});
test('retention approval and original cached observation bound ticket lifetime without price renewal',()=>{
 const no=fixture({approved:false});assert.equal(no.registered.sessionToken,undefined);assert.equal(no.registry.resolveEvSession({...no.selector,point:no.point}).status,'unknown');
 for(const observed of [CLOCK+1,CLOCK-600000])assert.equal(fixture({observed}).registered.sessionToken,undefined);
 const f=fixture({observed:CLOCK-599999});assert.equal(f.registered.sessionExpiresAt,iso(CLOCK+1));f.setClock(CLOCK+1);assert.equal(f.registry.resolveEvSession({...f.selector,point:f.point}).status,'unknown');
});
test('whole modeled energy/duration must represent exact integer milli-units and seconds without interpolation',()=>{
 assert.deepEqual(exactEvSessionUnits({energyKwh:30.001,durationMinutes:1.5}),{purchaseMilliUnits:30001,durationSeconds:90});
 for(const values of [{energyKwh:30.0001,durationMinutes:30},{energyKwh:30,durationMinutes:30.001},{energyKwh:Infinity,durationMinutes:30},{energyKwh:0,durationMinutes:30}])assert.equal(exactEvSessionUnits(values),null);
 assert.equal(fixture({energyKwh:30.0001}).registered.sessionToken,undefined);
 assert.deepEqual(exactEvSessionUnits({energyKwh:1.001,durationMinutes:0.05}),{purchaseMilliUnits:1001,durationSeconds:3});
 assert.deepEqual(exactEvSocEnergy(50000,20.1,80.1),{fromMilliUnits:10050,purchaseMilliUnits:30000});
 assert.equal(exactEvSocEnergy(50001,20.1,80.1),null);
 assert.equal(exactEvSessionUnits({energyKwh:'30',durationMinutes:30}),null);
});
test('EV purchases count whole session once and retain fees and arrival-tariff uncertainty even with entered zero extras',()=>{
 const f=fixture(),before=structuredClone(f.energy),r=createEnergyTripService(f.options).energyTrip(f.energy);
 assert.equal(r.plans[0].knownSubtotalCents,1875);assert.equal(r.plans[0].cashCostCents,null);assert.equal(r.plans[0].actions[0].costCents,1875);assert.equal(r.plans[0].actions[0].purchaseMilliUnits,30000);assert.equal(r.plans[0].terminalMilliUnits,39000);assert.equal(r.recommendedPlanId,null);assert.equal(r.evSessions[0].monthlyFeeCents,1299);assert.equal(r.evSessions[0].monthlyMinSpendCents,2000);assert.deepEqual(r.evSessions[0].unknownComponents,['charging-fees','arrival-tariff']);assert.equal(r.energyDataMode,'provider-ev-sessions-and-user-assumptions');assert.equal(r.quoteExpiresAt,iso(CLOCK+600000));assert.equal(r.evSessionExpiresAt,iso(CLOCK+600000));assert.deepEqual(f.energy,before);
 const encoded=JSON.stringify(r);for(const forbidden of ['sessionToken','coordinates',f.selector.sessionToken])assert.ok(!encoded.includes(forbidden));assert.equal(r.totalTripCostCents,null);assert.equal(r.evSessions[0].payableQuote,false);
 f.selector.extraCostCents=250;assert.equal(createEnergyTripService(f.options).energyTrip(f.energy).plans[0].knownSubtotalCents,2125);
 f.selector.extraCostCents=null;assert.deepEqual(createEnergyTripService(f.options).energyTrip(f.energy).evSessions[0].unknownComponents,['charging-fees','arrival-tariff','extra-cost']);
});
test('EV source bridge rejects monetary/shape spoofing and any change in declared SOC capacity or whole purchase',()=>{
 for(const edit of [e=>e.vehicle.kind='petrol',e=>e.vehicle.capacityMilliUnits=51000,e=>e.stops[0].energyOffers[0].purchaseMilliUnits=29999,e=>e.stops[0].energyOffers[0].fromMilliUnits=9999,e=>e.stops[0].energyOffers[0].durationSeconds=1799,e=>e.stops[0].energyOffers[0].costCents=1,e=>e.stops[0].energyOffers[0].unknownComponents=['fees'],e=>e.evSessions.push({...e.evSessions[0]}),e=>e.evSessions[0].compatible=false,e=>e.evSessions[0].eligible=false,e=>e.evSessions[0].extraCostCents=-1,e=>e.evSessions[0].sessionCents=1,e=>e.evSessions=[],e=>e.evSessions[0].stopId='other',e=>e.evSessions[0].offerId='other']){const f=fixture();edit(f.energy);assert.throws(()=>createEnergyTripService(f.options).energyTrip(f.energy));}
});
test('expired/unmatched EV sessions never become manual prices in energy, journey or comparison',async()=>{
 const f=fixture();f.setClock(CLOCK+600000);for(const r of [createEnergyTripService(f.options).energyTrip(f.energy),createJourneyTripService(f.options).journeyTrip({energy:f.energy,context:f.context}),await createItineraryComparisonService(f.options).compare({candidates:[candidate(f)]})]){assert.equal(r.plans[0].knownSubtotalCents,0);assert.equal(r.plans[0].actions[0].costCents,r.plans[0].actions[0].evSessionClock?0:null);assert.equal(r.recommendedPlanId,null);assert.equal((r.evSessions??r.candidateContexts[0].evSessions)[0].status,'unknown');}
});
test('comparison re-resolves EV sessions after provider waits and rejects different model identities across alternatives',async()=>{
 const f=fixture(),service=createItineraryComparisonService({...f.options,quoteTolls:async input=>{f.setClock(CLOCK+600000);return {status:'ready',sourceUrl:TOLL_SOURCE,quoteKind:'provider-estimate',vehicleType:'2AxlesAuto',paymentMethod:'cash',departureAt:input.departureAt,currency:'EUR',tollCents:0,hasTolls:false,observedAt:iso(f.clock())};}}),a=candidate(f);a.tolls='request';const r=await service.compare({candidates:[a]});assert.equal(r.candidateContexts[0].evSessions[0].status,'unknown');assert.equal(r.plans[0].knownSubtotalCents,0);
 const fresh=fixture(),first=candidate(fresh),second=structuredClone(first);second.id='b';second.journey.energy.evSessions[0].vehicleId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';await assert.rejects(()=>createItineraryComparisonService(fresh.options).compare({candidates:[first,second]}),/same provider vehicle/);
});
test('expiry crossing synchronous energy and journey search rejects stale source evidence',()=>{
 for(const joint of [false,true]){const f=fixture();let reads=0;const options={...f.options,now:()=>{if(++reads>=3)f.setClock(CLOCK+600000);return f.clock();}};assert.throws(()=>joint?createJourneyTripService(options).journeyTrip({energy:f.energy,context:f.context}):createEnergyTripService(options).energyTrip(f.energy),/EV session expired/);}
});
test('unknown source fee expansion accepts 64 slots exactly and rejects excess before assessment',()=>{
 const f=fixture(),offer=f.energy.stops[0].energyOffers[0],row=f.selector;f.energy.stops[0].energyOffers=Array.from({length:32},(_,i)=>({...offer,id:`offer-${i}`}));f.energy.evSessions=Array.from({length:32},(_,i)=>({...row,offerId:`offer-${i}`}));const r=createEnergyTripService(f.options).energyTrip(f.energy);assert.equal(r.evSessions.length,32);assert.ok(r.evSessions.every(row=>row.unknownComponents.length===2));f.energy.stops[0].costs=[{id:'extra',cents:null}];assert.throws(()=>createEnergyTripService(f.options).energyTrip(f.energy),/64 unknown/);
});
test('trusted discovery coordinates reject a licensed mapping mismatch before budget or paid fetch',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'ev-session-map-'));t.after(()=>rm(root,{recursive:true,force:true}));const filename=path.join(root,'stations.json');await writeFile(filename,JSON.stringify({version:1,stations:{'station-one':{network:TARIFF,coordinates:[2.3,48.87],country:'FR',chargePoints:[{plug:'ccs',powerKw:150}],sourceUrl:EV_PRICE_SOURCE,verifiedAt:'2026-10-02'}}}));let budget=0,calls=0;const provider=createEvPriceProvider({env:{TRIP_EV_PRICES_ENABLED:'true',TRIP_CHARGEPRICE_KEY:'test-private-key',TRIP_CHARGEPRICE_COMMERCIAL_APPROVED:'true',TRIP_CHARGEPRICE_MAPPING_APPROVED:'true',TRIP_CHARGEPRICE_STATION_MAP_FILE:filename},now:()=>CLOCK,budget:{reserve:async()=>{budget++;return true;}},fetchImpl:async()=>{calls++;return new Response(JSON.stringify({data:[]}));}}),f=fixture();
 assert.equal((await provider.query(f.request,[2.31,48.87])).status,'unmapped');assert.equal(budget,0);assert.equal(calls,0);assert.equal((await provider.query(f.request,[2.3,48.87])).status,'no-data');assert.equal(budget,1);assert.equal(calls,1);
});
async function liveFixture({approved=true,providerApproved=true,onPrice=null,onCatalog=null}={}){
 const f=fixture(),calls=[],env=approved?{TRIP_CHARGEPRICE_CACHE_APPROVED:'true'}:{};let catalogCalls=0;
 const live=createLiveTripServices({env,now:f.clock,evPrices:{capabilities:()=>({cacheApproved:providerApproved}),query:async(input,expected)=>{calls.push({input,expected});onPrice?.(f);return f.result;}},vehicleCatalog:{query:async()=>{catalogCalls++;return onCatalog?.(f,catalogCalls)??{status:'ready',vehicles:[{id:VEHICLE,label:'TEST ONLY 50 kWh model'}]};}}});
 const discovered=live.registerCharging({status:'ready',fetchedAt:iso(CLOCK),stations:[{id:'station-one',name:f.point.label,coordinates:f.point.coordinates}]});return {...f,live,calls,discovered};
}
test('live EV registry requires both cache approvals and protects discovery/catalog expiry after awaits',async()=>{
 for(const settings of [{approved:false},{providerApproved:false}]){const f=await liveFixture(settings);const r=await f.live.evEstimate({...f.request,stationToken:f.discovered.stationToken});assert.equal(r.status,'ready');assert.equal(r.sessionToken,undefined);}
 const f=await liveFixture();const r=await f.live.evEstimate({...f.request,stationToken:f.discovered.stationToken});assert.equal(typeof r.sessionToken,'string');assert.deepEqual(r.sessionPoint,f.point);assert.equal(r.sessionVehicleLabel,'TEST ONLY 50 kWh model');assert.deepEqual(f.calls[0].expected,f.point.coordinates);assert.equal(f.calls[0].input.stationToken,undefined);
 for(const settings of [{onPrice:f=>f.setClock(CLOCK+600000)},{onCatalog:(f,count)=>count>1?{status:'unavailable',vehicles:[]}:null},{onCatalog:(f,count)=>{if(count===1)f.setClock(CLOCK+600000);return null;}}]){const expired=await liveFixture(settings);await assert.rejects(()=>expired.live.evEstimate({...expired.request,stationToken:expired.discovered.stationToken}),/expired/);if(settings.onCatalog&&expired.clock()===CLOCK+600000)assert.equal(expired.calls.length,0);}
});
test('same-origin HTTP energy/journey/comparison endpoints use licensed private EV evidence without extra provider requests',async()=>{
 const f=await liveFixture(),session=await f.live.evEstimate({...f.request,stationToken:f.discovered.stationToken}),road=f.live.register(f.roadResult,f.routeRequest);f.energy.quoteToken=road.quoteToken;f.selector.sessionToken=session.sessionToken;const server=createApp({env:{},now:f.clock,liveServices:f.live});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${server.address().port}`;
 try{for(const [endpoint,body]of [['energy-trip',f.energy],['journey-trip',{energy:f.energy,context:f.context}],['itinerary-comparison',{candidates:[candidate(f)]}]]){const response=await fetch(`${base}/api/${endpoint}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,200,endpoint);assert.equal(response.headers.get('cache-control'),'no-store');const r=await response.json();assert.equal(r.plans[0].actions[0].costCents,endpoint==='energy-trip'?1875:0);assert.equal(r.plans[0].knownSubtotalCents,endpoint==='energy-trip'?1875:0);if(endpoint!=='energy-trip')assert.equal(r.plans[0].actions[0].evSessionClock.status,'mismatched');assert.equal(r.plans[0].cashCostCents,null);assert.equal(r.recommendedPlanId,null);assert.equal(r.quoteExpiresAt,iso(CLOCK+600000));assert.ok(!JSON.stringify(r).includes(session.sessionToken));}assert.equal(f.calls.length,1);}
 finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});

test('actual source projection accepts exact decimal SOC with no binary subtraction or energy-price scaling',()=>{
 const f=fixture({socStart:20.1,socEnd:80.1}),r=createEnergyTripService(f.options).energyTrip(f.energy);assert.equal(r.evSessions[0].status,'estimated');assert.equal(r.plans[0].knownSubtotalCents,1875);assert.equal(r.plans[0].actions[0].fromMilliUnits,10050);assert.equal(r.plans[0].actions[0].purchaseMilliUnits,30000);assert.equal(r.plans[0].terminalMilliUnits,39050);
});
test('bounded private registry rejects new admission and revoked retention withholds live source tickets',()=>{
 const f=fixture();let approved=true;const registry=createEvSessionRegistry({now:f.clock,retentionApproved:()=>approved});const input={result:f.result,request:f.request,point:f.point,vehicleLabel:'TEST ONLY vehicle',discoveryExpiresAt:CLOCK+600000},first=registry.register(input);let recent;for(let i=1;i<100;i++)recent=registry.register(input);assert.throws(()=>registry.register(input),error=>error.code==='PLANNER_CAPACITY');assert.equal(registry.resolveEvSession({...f.selector,sessionToken:first.sessionToken,point:f.point}).status,'ready');assert.equal(registry.resolveEvSession({...f.selector,sessionToken:recent.sessionToken,point:f.point}).status,'ready');approved=false;assert.equal(registry.resolveEvSession({...f.selector,sessionToken:recent.sessionToken,point:f.point}).status,'unknown');assert.equal(registry.register(input).sessionToken,undefined);
});
