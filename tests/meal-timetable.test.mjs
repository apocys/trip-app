import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMealSources,getMealPreparationContext} from '../public/meal-source-preparation.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createPlanningOperations} from '../server/planning-operations.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {TICKET_LIMITS} from '../server/ticket-capacity.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
const CLOCK=Date.parse('2026-10-03T08:00:00Z'),clone=structuredClone,iso=value=>new Date(value).toISOString();
const distance=points=>Math.round(points.slice(1).reduce((sum,point,index)=>sum+angle(vector(points[index]),vector(point))*R,0));
// Capacity fixtures keep all six meals on driving legs by arriving after dinner.
// Genuine during-stay dining is covered separately by stay-dining-source/hotel.
function setup({hours=13,days=null,meal=false,breakMinutes=30,outcomes=[],corridorOutcomes=[],venues=1,failFirst=false,richVenues=false}={}){
 let clock=CLOCK,wall=0,listingCalls=0,searchCalls=0;const waits=[],supplierBytes=[],supplierLane={};
 const point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48.85]}),origin=point('Origin',2.3),destination=point('Destination',3),stop={id:'selected-meal',point:point('Booked meal',2.4),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:'+33123456789',sourceUrl:'https://example.com/restaurant'},stops=meal?[stop]:[];
 if(days!==null)for(let index=1;index<days;index++)stops.push({id:`dated-night-${index}`,point:point(`Confirmed hotel ${index}`,2.3+.7*index/days),kind:'stay',reservation:'confirmed',checkin:`2026-10-${String(2+index).padStart(2,'0')}`,checkout:`2026-10-${String(3+index).padStart(2,'0')}`,party:{adults:2,children:0,rooms:1},phone:'+33123456789',sourceUrl:'https://example.com/hotel'});
 const points=[origin,...stops.map(row=>row.point),destination],durations=days===null?(meal?[7200,hours*3600-7200]:[hours*3600]):meal?[7200,8*3600,...Array(days-1).fill(10*3600)]:Array(days).fill(10*3600);
 const steps=durations.flatMap((duration,index)=>[{legIndex:index,stepIndex:0,durationSeconds:duration,distanceMeters:distance([points[index].coordinates,points[index+1].coordinates]),geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}]);
 const road={id:'meal-test-road',durationSeconds:durations.reduce((sum,value)=>sum+value,0),distanceMeters:steps.reduce((sum,row)=>sum+row.distanceMeters,0),legs:durations.map((duration,index)=>({durationSeconds:duration,distanceMeters:steps[index*2].distanceMeters})),geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},guidance:{status:'ready',steps}};
 const result={status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(CLOCK),origin,destination,waypoints:stops.map(row=>row.point),routes:[road]},snapshot={historical:false,origin,destination,stops,selectedRouteId:road.id,result:{...result,quoteToken:'r'.repeat(32),quoteExpiresAt:iso(CLOCK+900000)}};
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'11:00',stops:stops.map(row=>({stopId:row.id,breakMinutes:row.kind==='stay'?null:breakMinutes,nextDepartureLocal:row.kind==='stay'?`${row.checkout}T11:00`:null}))},mealPreferences=defaultMealPreferences(),meals=meal?{version:1,meals:[{stopId:stop.id,point:clone(stop.point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]}:emptyTripMeals();
 const input={snapshot,schedule,departureDate:'2026-10-03',mealPreferences,foodPreferences:['vegan'],meals,radiusMeters:2000};
 const delegate=createRestaurantProvider({env:{},lanes:supplierLane,now:()=>clock,fetchImpl:async(_url,init)=>{
  listingCalls++;if(failFirst&&listingCalls===1)throw new Error('TEST ONLY failed supplier attempt');const query=new URLSearchParams(init.body).get('data'),samples=[...query.matchAll(/around:\d+,([^,]+),([^)]+)/g)],elements=[];
  samples.forEach((match,index)=>{for(let venue=0;venue<venues;venue++)elements.push({type:'node',id:501+index*12+venue,lat:Number(match[1]),lon:Number(match[2])+venue*.000001,tags:{amenity:'restaurant',name:richVenues?'TEST ONLY cafe '+String(venue).padStart(2,'0')+'n'.repeat(143):'TEST ONLY Listed cafe '+index+' '+venue,phone:'+33123456789',...(richVenues?{'addr:street':'s'.repeat(120),cuisine:'c'.repeat(120),website:'https://example.com/'+ 'w'.repeat(80)}:{})}});if(samples.length>1||query.includes('out count'))elements.push({type:'count',id:0,tags:{nodes:String(venues),ways:'0',relations:'0',total:String(venues)}});});const response=Response.json({elements});supplierBytes.push(Number(response.headers.get('content-length'))||Buffer.byteLength(JSON.stringify({elements})));return response;
 }}),provider=delegate;
 const entry={request:{origin,destination,waypoints:stops.map(row=>row.point)},routes:[road],result,expiresAt:CLOCK+900000},mealService=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:()=>entry}),corridor=createMealCorridorService({mealService,provider,now:()=>clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{clock+=ms;wall+=ms;}});
 const options={now:()=>clock,wait:async(ms,signal)=>{assert.equal(signal?.aborted??false,false);waits.push(ms);clock+=ms;wall+=ms;},searchCorridor:async(request,options)=>{const outcome=corridorOutcomes[searchCalls++]??'ready';if(outcome!=='ready')return {status:outcome};return corridor.search(request,options);}};
 return {input,options,road,entry,mealService,corridor,provider,waits,supplierBytes,supplierLane,get searchCalls(){return searchCalls;},get listingCalls(){return listingCalls;},get clock(){return clock;},set clock(value){clock=value;}};
}

function batchRequest(f){return {quoteToken:f.input.snapshot.result.quoteToken,routeId:f.road.id,context:{departureDate:f.input.departureDate,schedule:clone(f.input.schedule),stops:clone(f.input.snapshot.stops),mealPreferences:clone(f.input.mealPreferences)},meals:clone(f.input.meals),radiusMeters:f.input.radiusMeters};}
function family(t,f,limits,principal='TEST ONLY batch family'){const operations=createPlanningOperations({now:()=>f.clock,monotonicNow:()=>f.clock-CLOCK,...(limits?{limits}:{})});t.after(()=>operations.dispose());const raw=batchRequest(f),root={quoteToken:raw.quoteToken,routeId:raw.routeId},issued=operations.begin({root,binding:{settings:{departureDate:raw.context.departureDate,vehicle:{kind:'petrol'}},schedule:raw.context.schedule,mealsPolicy:raw.context.mealPreferences,options:{tripMeals:raw.meals}}},principal,{request:f.entry.request,expiresAt:f.entry.expiresAt}),handle=operations.acquire(issued.token,principal);return {handle,options:{signal:handle.signal,check:handle.check,allowance:handle,principal}};}
test('six required dated windows preserve eighteen samples under default twelve-attempt family; warm repetition spends nothing',async t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),result=await f.corridor.batch(raw,op.options);
 assert.equal(result.scope,'meal-timetable-corridors');assert.equal(result.status,'ready');assert.equal(result.completed,true);assert.deepEqual(result.windowIds,getMealPreparationContext(f.input,{now:f.clock}).windows.filter(row=>row.willQuery).map(row=>row.window.id));assert.equal(result.results.length,6);assert.equal(result.counts.windows,6);assert.equal(result.counts.areas,18);assert.equal(result.counts.supplierAttempts,1);assert.equal(f.listingCalls,1);assert.equal(op.handle.snapshotAllowance().restaurants.spent,1);assert.ok(result.results.every(row=>row.areas.length===3&&row.counts.queried===3&&row.completed));
 const prepared=await prepareMealSources(f.input,{now:()=>f.clock,searchBatch:(input,options)=>f.corridor.batch(input,{...op.options,...options})});assert.equal(prepared.status,'ready');assert.equal(prepared.observations.length,6);assert.equal(prepared.candidateCount,18);assert.equal(f.listingCalls,1);assert.equal(op.handle.snapshotAllowance().restaurants.spent,1);assert.equal(prepared.expiry,CLOCK+900000);
});
test('required windows beyond six and known stop overflow reject before supplier work',async t=>{
 const f=setup({days:4}),op=family(t,f);await assert.rejects(f.corridor.batch(batchRequest(f),op.options));assert.equal(f.listingCalls,0);
 const overflow=setup({days:3,meal:true});overflow.input.meals=emptyTripMeals();assert.equal(getMealPreparationContext(overflow.input,{now:overflow.clock}).queryCount,6);await assert.rejects(overflow.corridor.batch(batchRequest(overflow)),{code:'PLANNING_ALLOWANCE'});assert.equal(overflow.listingCalls,0);
});
test('complete cold work cannot start with exhausted conserved family, while warm all-area reuse can',async t=>{
 const f=setup({days:3}),op=family(t,f,{restaurants:1}),raw=batchRequest(f);await f.corridor.batch(raw,op.options);assert.equal(op.handle.snapshotAllowance().restaurants.remaining,0);await f.corridor.batch(raw,op.options);assert.equal(f.listingCalls,1);const cold={...raw,radiusMeters:1000};await assert.rejects(f.corridor.batch(cold,op.options),{code:'PLANNING_ALLOWANCE'});assert.equal(f.listingCalls,1);
});
test('meal area publication is all-or-nothing when complete manifest exceeds ticket capacity',async t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f);let first;
 for(let index=0;index<5;index++){const owner=index===0?op:family(t,f,undefined,'TEST ONLY capacity owner '+index),result=await f.corridor.batch(raw,owner.options);first??=result;}
 const overflowOwner=family(t,f,undefined,'TEST ONLY capacity overflow');
 await assert.rejects(f.corridor.batch(raw,overflowOwner.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,1);
 const single={quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:first.windowIds[0]};for(let index=0;index<3;index++)assert.equal(f.mealService.corridorAreas(single).areas.length,3);
 await assert.rejects(f.mealService.search({mealAreaToken:'x'.repeat(32),radiusMeters:2000}));assert.equal((await f.mealService.search({mealAreaToken:first.results[0].areas[0].token,radiusMeters:2000},op.options)).status,'ready');
});
test('batch rejects foreign input fields, reordered context stops and cancelled authority without queries',async()=>{
 const f=setup({days:3}),raw=batchRequest(f);for(const input of [{...raw,windowIds:['2026-10-03:lunch']},{...raw,coordinates:[0,0]},{...raw,radiusMeters:'2000'},{...raw,context:{...raw.context,stops:raw.context.stops.slice().reverse()}}])await assert.rejects(f.corridor.batch(input));assert.equal(f.listingCalls,0);const controller=new AbortController();controller.abort();assert.equal((await f.corridor.batch(raw,{signal:controller.signal})).status,'cancelled');assert.equal(f.listingCalls,0);
});

test('held uncooperative batch cannot keep logical search alive after deadline or cancellation',async()=>{
 for(const cause of ['cancelled','deadline']){
  const f=setup({days:3}),controller=new AbortController();let release,started;const begun=new Promise(resolve=>{started=resolve;});
  const provider={...f.provider,queryManyWorkHint:()=>({kind:'cache',nextAdmissionDelayMs:0,expiresAt:iso(CLOCK+900000)}),queryMany:()=>{started();return new Promise(resolve=>{release=resolve;});}};
  const service=createMealRoadSearchService({provider,now:()=>f.clock,getRouteEntry:()=>f.entry}),lane={active:false},corridor=createMealCorridorService({mealService:service,provider,now:()=>f.clock,lane,timeoutMs:cause==='deadline'?30:25000});
  const pending=corridor.batch(batchRequest(f),{signal:controller.signal});await begun;if(cause==='cancelled')controller.abort();const result=await pending;assert.equal(result.status,cause);assert.deepEqual(result.results,[]);assert.equal(lane.active,false);release({results:[],supplierAttempts:0,cacheHits:0,joined:false});await new Promise(resolve=>setImmediate(resolve));assert.equal(f.listingCalls,0);
 }
});
test('all discovered choices remain visible while only exact chosen source points gain family authority',async t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),result=await f.corridor.batch(raw,op.options),selected=result.results[0].results[0].candidates[0],point={label:'TEST ONLY selected sourced venue',coordinates:selected.coordinates},route={...f.entry.request,waypoints:[...f.entry.request.waypoints,point]};
 op.handle.observe(result);assert.throws(()=>op.handle.authorizeRoute(route),{code:'PLANNING_OPERATION'});const proofs=f.mealService.resolvePoints(op.handle,route.waypoints);assert.throws(()=>op.handle.authorizeRoute({...route,origin:{label:'TEST ONLY wrong endpoint',coordinates:[1,48]}},proofs),{code:'PLANNING_OPERATION'});assert.throws(()=>op.handle.authorizeRoute(route),{code:'PLANNING_OPERATION'});assert.doesNotThrow(()=>op.handle.authorizeRoute(route,proofs));
 const foreign=family(t,f);foreign.handle.observe({status:'ready',context:{candidates:[{coordinates:[2.8,48.8]}]},results:[]});assert.throws(()=>foreign.handle.authorizeRoute({...f.entry.request,waypoints:[...f.entry.request.waypoints,{label:'TEST ONLY forged',coordinates:[2.8,48.8]}]}),{code:'PLANNING_OPERATION'});
 f.clock=CLOCK+900000;assert.throws(()=>f.mealService.resolvePoints(op.handle,route.waypoints));
});
test('actual HTTP requires captured operation and meal declarations; returns all six current windows in one adapter attempt',async t=>{
 const f=setup({days:3}),live=createLiveTripServices({env:{},now:()=>f.clock,restaurants:f.provider}),registered=live.register(f.entry.result,f.entry.request);f.input.snapshot.result={...f.input.snapshot.result,quoteToken:registered.quoteToken,quoteExpiresAt:registered.quoteExpiresAt};
 const raw=batchRequest(f),server=createApp({env:{},now:()=>f.clock,liveServices:live,geographyProvider:{capabilities:()=>({}),route:async()=>{throw Error('Unexpected routing');},geocode:async()=>{throw Error('Unexpected geocoding');}}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const url='http://127.0.0.1:'+server.address().port,post=async(path,input,token)=>{const response=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'X-Miloroute-Planning-Operation':token}:{})},body:JSON.stringify(input)});return {status:response.status,body:await response.json()};};
 assert.equal((await post('/api/meal-corridor/batch',raw)).status,400);assert.equal(f.listingCalls,0);
 const created=await post('/api/planning-operations',{root:{quoteToken:raw.quoteToken,routeId:raw.routeId},binding:{settings:{departureDate:raw.context.departureDate,vehicle:{kind:'petrol'}},schedule:raw.context.schedule,mealsPolicy:raw.context.mealPreferences,options:{tripMeals:raw.meals}}});assert.equal(created.status,200);
 const token=created.body.token,changed=await post('/api/meal-corridor/batch',{...raw,meals:{version:1,meals:[{}]}},token);assert.equal(changed.status,400);assert.equal(f.listingCalls,0);
 const result=await post('/api/meal-corridor/batch',raw,token);assert.equal(result.status,200);assert.equal(result.body.status,'ready');assert.equal(result.body.results.length,6);assert.deepEqual(result.body.counts,{windows:6,areas:18,supplierAttempts:1,cacheHits:0});assert.equal(f.listingCalls,1);
 assert.equal((await post('/api/meal-corridor/batch',raw,token)).body.counts.supplierAttempts,0);assert.equal(f.listingCalls,1);
});

test('144 untruncated choices fit discovery without consuming128 point slots; foreign caller and rejected route cannot promote them',async t=>{
 const f=setup({days:3,venues:8}),op=family(t,f),result=await f.corridor.batch(batchRequest(f),op.options);assert.equal(result.status,'ready');assert.equal(result.results.flatMap(row=>row.results.flatMap(source=>source.candidates)).length,144);assert.ok(result.results.every(row=>row.results.every(source=>source.truncated===false)));op.handle.observe(result);
 const selected=result.results[0].results[0].candidates[0],point={label:selected.name,coordinates:selected.coordinates},route={...f.entry.request,waypoints:[...f.entry.request.waypoints,point]},proofs=f.mealService.resolvePoints(op.handle,route.waypoints);assert.equal(proofs.length,1);
 const foreign=family(t,f,undefined,'TEST ONLY foreign caller');assert.deepEqual(f.mealService.resolvePoints(foreign.handle,route.waypoints),[]);assert.throws(()=>foreign.handle.authorizeRoute(route),{code:'PLANNING_OPERATION'});
 for(const invalid of [{...route,destination:{label:'TEST ONLY changed',coordinates:[1,48]}},{...route,waypoints:[point]},{...route,waypoints:[point,...f.entry.request.waypoints.slice().reverse()]}]){assert.throws(()=>op.handle.authorizeRoute(invalid,proofs),{code:'PLANNING_OPERATION'});assert.throws(()=>op.handle.authorizeRoute(route),{code:'PLANNING_OPERATION'});}
 assert.doesNotThrow(()=>op.handle.authorizeRoute(route,proofs));assert.equal(f.listingCalls,1);
});
test('warm private selection proof keeps its original shorter listing deadline',async t=>{
 const f=setup({days:3}),raw=batchRequest(f),positions=f.mealService.prepareCorridors(raw).windows.flatMap(row=>row.areas);f.clock=CLOCK-899950;await f.provider.queryMany(positions.map(area=>({coordinates:area.point.coordinates,radiusMeters:2000})));f.clock=CLOCK;const op=family(t,f),result=await f.corridor.batch(raw,op.options);assert.equal(result.status,'ready');assert.equal(result.expiresAt,iso(CLOCK+50));assert.equal(result.counts.supplierAttempts,0);
 const selected=result.results[0].results[0].candidates[0],route={...f.entry.request,waypoints:[...f.entry.request.waypoints,{label:selected.name,coordinates:selected.coordinates}]};assert.equal(f.mealService.resolvePoints(op.handle,route.waypoints).length,1);f.clock=CLOCK+51;assert.deepEqual(f.mealService.resolvePoints(op.handle,route.waypoints),[]);assert.throws(()=>op.handle.authorizeRoute(route),{code:'PLANNING_OPERATION'});assert.equal(f.listingCalls,1);
});

test('repeated owned meal manifests reuse exact authority and leave capacity for another principal',async t=>{
 const f=setup({days:3}),raw=batchRequest(f),first=family(t,f),prepared=f.mealService.prepareCorridors(raw);
 const initial=f.mealService.issueCorridors(prepared,first.options),tokens=initial.flatMap(row=>row.areas.map(area=>area.token));
 for(let index=0;index<20;index++)assert.deepEqual(f.mealService.issueCorridors(prepared,first.options).flatMap(row=>row.areas.map(area=>area.token)),tokens);
 const second=family(t,f,undefined,'TEST ONLY second traveller'),other=f.mealService.issueCorridors(prepared,second.options).flatMap(row=>row.areas.map(area=>area.token));assert.equal(other.length,18);assert.ok(other.every(token=>!tokens.includes(token)));
 assert.equal(f.listingCalls,0);assert.equal(f.mealService.corridorAreas({quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:raw.context.departureDate+':lunch'}).areas.length,3);
});
test('reused meal authority keeps original clocks and distinguishes radius and normalized context',async t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),get=raw=>f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options),first=get(raw),tokens=first.flatMap(row=>row.areas.map(area=>area.token));
 const smaller=get({...raw,radiusMeters:1000}),changed=get({...raw,context:{...raw.context,schedule:{...raw.context.schedule,departureTime:'10:30'}}});
 assert.ok(smaller.flatMap(row=>row.areas).every(area=>!tokens.includes(area.token)));assert.ok(changed.flatMap(row=>row.areas).every(area=>!tokens.includes(area.token)));
 f.clock+=1000;const repeated=get(raw);assert.deepEqual(repeated,first);assert.equal(repeated[0].expiresAt,iso(CLOCK+900000));
 const borrowed={...op.options,principal:'TEST ONLY wrong issuer'};assert.throws(()=>f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),borrowed));
});
test('owned warm batches preserve first source proof and other travellers after repeated Generate',async t=>{
 const f=setup({days:3}),raw=batchRequest(f),first=family(t,f),result=await f.corridor.batch(raw,first.options),tokens=result.results.flatMap(row=>row.areas.map(area=>area.token)),selected=result.results[0].results[0].candidates[0],point={label:selected.name,coordinates:selected.coordinates};
 for(let index=0;index<12;index++)assert.deepEqual((await f.corridor.batch(raw,first.options)).results.flatMap(row=>row.areas.map(area=>area.token)),tokens);
 assert.equal(f.listingCalls,1);assert.equal(f.mealService.resolvePoints(first.handle,[point]).length,1);
 const other=family(t,f,undefined,'TEST ONLY another warm traveller'),reply=await f.corridor.batch(raw,other.options);assert.equal(reply.status,'ready');assert.ok(reply.results.flatMap(row=>row.areas).every(area=>!tokens.includes(area.token)));assert.equal(f.listingCalls,1);assert.equal(f.mealService.resolvePoints(first.handle,[point]).length,1);
 const selector={mealAreaToken:tokens[0],radiusMeters:2000};await assert.rejects(f.mealService.searchMany([selector],other.options));await assert.rejects(f.mealService.search(selector,other.options));assert.equal(f.mealService.resolvePoints(first.handle,[point]).length,1);assert.equal(f.listingCalls,1);
 assert.throws(()=>f.mealService.rememberSources([selector],[result.results[0].results[0]],other.options));assert.throws(()=>f.mealService.rememberSources([selector],[result.results[0].results[0]],{}));
 assert.equal(f.mealService.resolvePoints(first.handle,[point]).length,1);
});
test('changed same-token road clocks cannot renew previously issued owned meal authority',async t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),prepared=f.mealService.prepareCorridors(raw),first=f.mealService.issueCorridors(prepared,op.options),token=first[0].areas[0].token;
 f.entry.expiresAt+=60000;f.entry.result.fetchedAt=iso(CLOCK+1);f.clock+=2;
 assert.throws(()=>f.mealService.issueCorridors(f.mealService.prepareCorridors({...raw,radiusMeters:1000}),op.options),{code:'INVALID_PROVIDER_REQUEST'});
 f.entry.expiresAt=CLOCK+900000;f.entry.result.fetchedAt=iso(CLOCK);assert.equal(f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options)[0].areas[0].token,token);
});
test('owned reuse succeeds at full registry capacity without evicting a live traveller',async t=>{
 const f=setup({days:3}),raw=batchRequest(f),first=family(t,f),original=await f.corridor.batch(raw,first.options),tokens=original.results.flatMap(row=>row.areas.map(area=>area.token));
 for(let index=1;index<5;index++)await f.corridor.batch(raw,family(t,f,undefined,'TEST ONLY full owner '+index).options);
 const single={quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:original.windowIds[0]};for(let index=0;index<10;index++)assert.equal(f.mealService.area(single).status,'ready');
 const repeat=await f.corridor.batch(raw,first.options);assert.equal(repeat.status,'ready');assert.deepEqual(repeat.results.flatMap(row=>row.areas.map(area=>area.token)),tokens);assert.equal(f.listingCalls,1);
 assert.throws(()=>f.mealService.area(single),{code:'PLANNER_CAPACITY'});await assert.rejects(f.corridor.batch({...raw,radiusMeters:1000},first.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,1);
 assert.deepEqual((await f.corridor.batch(raw,first.options)).results.flatMap(row=>row.areas.map(area=>area.token)),tokens);
});
test('retired search nonce reuses owned evidence without restoring original spend or lifetime',async t=>{
 const f=setup({days:3}),raw=batchRequest(f),principal='TEST ONLY continuous family',operations=createPlanningOperations({now:()=>f.clock,monotonicNow:()=>f.clock-CLOCK});t.after(()=>operations.dispose());
 const declaration={root:{quoteToken:raw.quoteToken,routeId:raw.routeId},binding:{settings:{departureDate:raw.context.departureDate,vehicle:{kind:'petrol'}},schedule:raw.context.schedule,mealsPolicy:raw.context.mealPreferences,options:{tripMeals:raw.meals}}},source={request:f.entry.request,expiresAt:f.entry.expiresAt},issued=operations.begin(declaration,principal,source),handle=operations.acquire(issued.token,principal),options={signal:handle.signal,check:handle.check,allowance:handle,principal};
 const first=await f.corridor.batch(raw,options),tokens=first.results.flatMap(row=>row.areas.map(area=>area.token)),spent=handle.snapshotAllowance().restaurants.spent;operations.retire(issued.token,principal);f.clock+=1000;
 const next=operations.begin({...declaration,attemptId:'n'.repeat(32)},principal,source),current=operations.acquire(next.token,principal),nextOptions={signal:current.signal,check:current.check,allowance:current,principal};assert.throws(()=>handle.check(),{code:'PLANNING_OPERATION'});
 const repeat=await f.corridor.batch(raw,nextOptions);assert.deepEqual(repeat.results.flatMap(row=>row.areas.map(area=>area.token)),tokens);assert.equal(current.snapshotAllowance().restaurants.spent,spent);assert.equal(current.remainingMs(),89000);assert.equal(f.listingCalls,1);
 const candidate=first.results[0].results[0].candidates[0],point={label:candidate.name,coordinates:candidate.coordinates};assert.throws(()=>f.mealService.resolvePoints(handle,[point]),{code:'PLANNING_OPERATION'});assert.equal(f.mealService.resolvePoints(current,[point]).length,1);
 f.clock=CLOCK+90001;await assert.rejects(f.corridor.batch(raw,nextOptions),{code:'PLANNING_DEADLINE'});assert.equal(f.listingCalls,1);
});
test('mixed reusable and new owned areas fit atomically or leave every remaining slot untouched',async t=>{
 for(const remaining of [2,3]){
  const f=setup({days:2,meal:true}),op=family(t,f),raw=batchRequest(f),initial=f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options),tokens=initial.flatMap(row=>row.areas.map(area=>area.token));assert.equal(tokens.length,9);
  const single={quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:raw.context.departureDate+':lunch'};
  for(let index=0;index<100-remaining-tokens.length;index++)f.mealService.area(single);
  const complete=f.mealService.prepareCorridors({...raw,meals:emptyTripMeals()});assert.equal(complete.windows.length,4);
  if(remaining===2){
   assert.throws(()=>f.mealService.issueCorridors(complete,op.options),{code:'PLANNER_CAPACITY'});
   for(let index=0;index<remaining;index++)assert.equal(f.mealService.area(single).status,'ready');
  }else{
   const all=f.mealService.issueCorridors(complete,op.options).flatMap(row=>row.areas.map(area=>area.token));assert.equal(all.length,12);assert.equal(all.filter(token=>tokens.includes(token)).length,9);
   assert.deepEqual(f.mealService.issueCorridors(complete,op.options).flatMap(row=>row.areas.map(area=>area.token)),all);
  }
  assert.throws(()=>f.mealService.area(single),{code:'PLANNER_CAPACITY'});assert.deepEqual(f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options).flatMap(row=>row.areas.map(area=>area.token)),tokens);assert.equal(f.listingCalls,0);
 }
});
test('failed actual adapter work reuses issued areas without inventing a venue proof or refunding spend',async t=>{
 const f=setup({days:3,failFirst:true}),op=family(t,f),raw=batchRequest(f),failed=await f.corridor.batch(raw,op.options);assert.equal(failed.status,'unavailable');assert.equal(failed.counts.supplierAttempts,1);assert.equal(op.handle.snapshotAllowance().restaurants.spent,1);
 const tokens=failed.results.flatMap(row=>row.areas.map(area=>area.token)),areaPoint=failed.results[0].areas[0].point;assert.deepEqual(f.mealService.resolvePoints(op.handle,[areaPoint]),[]);
 const recovered=await f.corridor.batch(raw,op.options);assert.equal(recovered.status,'ready');assert.deepEqual(recovered.results.flatMap(row=>row.areas.map(area=>area.token)),tokens);assert.equal(f.listingCalls,2);assert.equal(op.handle.snapshotAllowance().restaurants.spent,2);
 const candidate=recovered.results[0].results[0].candidates[0];assert.equal(f.mealService.resolvePoints(op.handle,[{label:candidate.name,coordinates:candidate.coordinates}]).length,1);assert.equal(recovered.expiresAt,iso(CLOCK+900000));
});


test('valid bounded supplier listings hit the private512KiB byte limit atomically while previous source proofs and committed spend survive',async t=>{
 assert.deepEqual(TICKET_LIMITS.meals,{maxEntries:100,maxBytes:512*1024});
 const f=setup({days:3,venues:8,richVenues:true}),raw=batchRequest(f),owners=[],published=[];
 for(let index=0;index<4;index++){
  const owner=family(t,f,undefined,'TEST ONLY byte capacity owner '+index);owners.push(owner);
  try{published.push(await f.corridor.batch(raw,owner.options));}catch(error){assert.equal(error.code,'PLANNER_CAPACITY');break;}
 }
 assert.ok(published.length>=1&&published.length<4,'valid source evidence must reach the byte budget before the100-entry limit: '+JSON.stringify({statuses:published.map(row=>row.status),bytes:f.supplierBytes}));assert.equal(f.listingCalls,1);assert.ok(f.supplierBytes.every(bytes=>bytes<=128*1024));assert.equal(f.supplierLane.bytes,128*1024);
 assert.equal(published.length,2);const denied=owners.at(-1);assert.equal(denied.handle.snapshotAllowance().restaurants.spent,0,'warm supplier evidence has no new physical attempt');
 const tokens=published.map(reply=>reply.results.flatMap(row=>row.areas.map(area=>area.token))),points=published.map(reply=>{const candidate=reply.results[0].results[0].candidates[0];return {label:candidate.name,coordinates:candidate.coordinates};});
 for(let index=0;index<published.length;index++){assert.equal(published[index].status,'ready');assert.equal(published[index].results.flatMap(row=>row.results.flatMap(area=>area.candidates)).length,144);assert.equal(f.mealService.resolvePoints(owners[index].handle,[points[index]]).length,1);assert.equal((await f.corridor.batch(raw,owners[index].options)).expiresAt,iso(CLOCK+900000));}
 const sourcePoints=published[0].results.flatMap(row=>row.results.map(area=>{const candidate=area.candidates[0];return {label:candidate.name,coordinates:candidate.coordinates};})),chunks=points=>Array.from({length:Math.ceil(points.length/8)},(_,index)=>points.slice(index*8,index*8+8));
 for(const group of chunks(sourcePoints)){assert.deepEqual(f.mealService.resolvePoints(denied.handle,group),[]);for(const owner of owners.slice(0,published.length)){const proofs=f.mealService.resolvePoints(owner.handle,group);assert.equal(proofs.length,group.length);assert.ok(proofs.every(proof=>proof.expiresAt===iso(CLOCK+900000)));}}
 const issued=f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),denied.options);assert.equal(issued.flatMap(row=>row.areas).length,18,'denied listing publication retains its issued base areas');
 await assert.rejects(f.corridor.batch({...raw,radiusMeters:1000},denied.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,1,'new area byte admission rejects before supplier work');
 for(let batch=0;batch<2;batch++){f.clock+=2000;const eviction=await f.provider.queryMany(Array.from({length:18},(_,index)=>({coordinates:[1+batch*.5+index*.01,47],radiusMeters:500})));assert.equal(eviction.supplierAttempts,1);assert.ok(eviction.results.every(row=>row.status==='ready'));}
 assert.equal(f.supplierLane.cache.size,50);const firstPoint=issued[0].areas[0].point.coordinates;assert.equal(f.provider.queryWorkHint({coordinates:firstPoint,radiusMeters:2000}).kind,'busy','evicted original work is now cold with supplier cooldown');const attempts=f.listingCalls;
 await assert.rejects(f.corridor.batch(raw,denied.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,attempts+1);assert.equal(denied.handle.snapshotAllowance().restaurants.spent,1);assert.equal(f.supplierLane.bytes,4*128*1024);assert.ok(f.supplierBytes.every(bytes=>bytes<=128*1024));for(const group of chunks(sourcePoints))assert.deepEqual(f.mealService.resolvePoints(denied.handle,group),[]);
 for(let index=0;index<published.length;index++){const repeated=f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),owners[index].options);assert.deepEqual(repeated.flatMap(row=>row.areas.map(area=>area.token)),tokens[index]);assert.equal(repeated[0].expiresAt,iso(CLOCK+900000));assert.equal(f.mealService.resolvePoints(owners[index].handle,[points[index]]).length,1);}
 const prepared=f.mealService.prepareCorridors(raw),deniedAreas=f.mealService.issueCorridors(prepared,denied.options),selectors=deniedAreas.flatMap(row=>row.areas.map(area=>({mealAreaToken:area.token,radiusMeters:2000})));
 const partial=await f.mealService.searchMany(selectors.slice(0,1),denied.options);assert.equal(partial.results[0].status,'ready');assert.equal(partial.supplierAttempts,0);assert.equal(partial.results[0].expiresAt,iso(CLOCK+900000));assert.equal(f.mealService.resolvePoints(denied.handle,[points[0]]).length,1);
 f.clock+=2000;await assert.rejects(f.mealService.searchMany(selectors,denied.options),{code:'PLANNER_CAPACITY'});assert.equal(f.mealService.resolvePoints(denied.handle,[points[0]]).length,1);assert.equal(denied.handle.snapshotAllowance().restaurants.spent,2);assert.equal(f.listingCalls,attempts+2);for(const group of chunks(sourcePoints.slice(1)))assert.deepEqual(f.mealService.resolvePoints(denied.handle,group),[]);
 f.clock+=1000;assert.equal((await f.mealService.searchMany(selectors.slice(0,1),denied.options)).results[0].expiresAt,iso(CLOCK+900000));assert.equal(denied.handle.remainingMs(),79000);
 for(const owner of owners.slice(0,published.length))for(const group of chunks(sourcePoints)){const proofs=f.mealService.resolvePoints(owner.handle,group);assert.equal(proofs.length,group.length);assert.ok(proofs.every(proof=>proof.expiresAt===iso(CLOCK+900000)));}
 await assert.rejects(f.mealService.search({mealAreaToken:tokens[0][0],radiusMeters:2000},denied.options),{code:'INVALID_PROVIDER_REQUEST'});assert.equal(f.listingCalls,5);assert.equal(owners[0].handle.snapshotAllowance().restaurants.spent,1);assert.equal(owners[1].handle.snapshotAllowance().restaurants.spent,0);
 t.diagnostic(JSON.stringify({publishedOwners:published.length,issuedAreas:issued.length*3+published.length*18,supplierBodyBytes:f.supplierBytes,physicalAttempts:f.listingCalls,deniedFamilySpent:denied.handle.snapshotAllowance().restaurants.spent,remainingMs:denied.handle.remainingMs(),originalExpiry:iso(CLOCK+900000)}));
});
