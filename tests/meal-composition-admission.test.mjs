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
// Each logical query uses a fresh real adapter: no cache/work-hint contract is
// exported, while every actual upstream dispatch still pays the owned allowance.
function uncachedFallback(f){
 const starts=[],provider={query:async(input,options)=>createRestaurantProvider({env:{},lanes:{},now:()=>f.clock,fetchImpl:async()=>{starts.push(f.clock);return Response.json({elements:[{type:'node',id:9001,lat:input.coordinates[1],lon:input.coordinates[0],tags:{amenity:'restaurant',name:'TEST ONLY uncached cafe'}}]});}}).query(input,options)};
 const mealService=createMealRoadSearchService({provider,now:()=>f.clock,getRouteEntry:()=>f.entry}),corridor=createMealCorridorService({mealService,provider,now:()=>f.clock,wallNow:()=>f.clock,lane:{active:false},wait:async ms=>{f.clock+=ms;}});
 return {starts,provider,mealService,corridor};
}
test('unknown query-only repeated branches project every physical dispatch and preserve paid allowance',async t=>{
 const f=setup({hours:3}),op=family(t,f),raw=batchRequest(f),fallback=uncachedFallback(f),before=op.handle.snapshotAllowance(),count=fallback.mealService.prepareCorridors(raw).windows.flatMap(row=>row.areas).length;
 assert.equal(count,3);const admitted=fallback.corridor.admit({branches:[raw,raw]},op.options);
 assert.equal(admitted.counts.physicalAttempts,count*2);assert.deepEqual(op.handle.snapshotAllowance(),before);assert.equal(fallback.starts.length,0);
 for(const branch of [raw,raw])assert.equal((await fallback.corridor.batch(branch,op.options)).status,'ready');
 assert.equal(fallback.starts.length,admitted.counts.physicalAttempts);assert.equal(op.handle.snapshotAllowance().restaurants.spent,count*2);
 assert.ok(fallback.starts.slice(1).every((start,index)=>start-fallback.starts[index]>=2000));
});
test('unknown query-only repeated samples within dated windows retain every physical dispatch',async t=>{
 const f=setup({hours:3}),op=family(t,f),raw=batchRequest(f),fallback=uncachedFallback(f),prepare=fallback.mealService.prepareCorridors;
 // A prepared-area double isolates repeated sample geometry without bypassing
 // the real private issuer, adapter or owned physical-attempt accounting.
 fallback.mealService.prepareCorridors=input=>{const prepared=prepare(input);for(const window of prepared.windows)for(const area of window.areas)area.point.coordinates=clone(window.areas[0].point.coordinates);return prepared;};
 const admitted=fallback.corridor.admit({branches:[raw]},op.options);assert.equal(admitted.counts.physicalAttempts,3);
 assert.equal((await fallback.corridor.batch(raw,op.options)).status,'ready');assert.equal(fallback.starts.length,3);assert.equal(op.handle.snapshotAllowance().restaurants.spent,3);
});
test('unknown query-only repeated branches reject insufficient original attempt and pacing lifetime',t=>{
 const f=setup({hours:3}),raw=batchRequest(f),fallback=uncachedFallback(f),limited=family(t,f,{restaurants:3});
 assert.throws(()=>fallback.corridor.admit({branches:[raw,raw]},limited.options),{code:'PLANNING_ALLOWANCE'});
 const op=family(t,f,undefined,'TEST ONLY short remaining lifetime');f.clock+=81000;
 assert.throws(()=>fallback.corridor.admit({branches:[raw,raw]},op.options),{code:'PLANNING_DEADLINE'});
 assert.equal(fallback.starts.length,0);assert.equal(op.handle.snapshotAllowance().restaurants.spent,0);assert.equal(limited.handle.snapshotAllowance().restaurants.spent,0);
});
test('a recognized cold hint without an explicit cache contract cannot suppress repeated fallback calls',async t=>{
 const f=setup({hours:3}),op=family(t,f),raw=batchRequest(f),fallback=uncachedFallback(f);
 fallback.provider.queryWorkHint=()=>({kind:'cold',expiresAt:null,nextAdmissionDelayMs:0});
 const admitted=fallback.corridor.admit({branches:[raw,raw]},op.options);assert.equal(admitted.counts.physicalAttempts,6);
 for(const branch of [raw,raw])await fallback.corridor.batch(branch,op.options);assert.equal(fallback.starts.length,6);assert.equal(op.handle.snapshotAllowance().restaurants.spent,6);
});
test('unknown batched work retains one attempt per branch without inventing future cached reuse',t=>{
 const f=setup({hours:3}),op=family(t,f),raw=batchRequest(f),provider={query:f.provider.query,queryMany:f.provider.queryMany},service=createMealRoadSearchService({provider,now:()=>f.clock,getRouteEntry:()=>f.entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>f.clock,lane:{active:false}});
 assert.equal(corridor.admit({branches:[raw,raw,raw]},op.options).counts.physicalAttempts,3);assert.equal(f.listingCalls,0);
});
test('declared successful cache retention expires on its prospective original clock before repeated fallback work',t=>{
 const f=setup({hours:3}),op=family(t,f),raw=batchRequest(f),provider={query:f.provider.query,queryWorkHint:f.provider.queryWorkHint,capabilities:()=>({...f.provider.capabilities(),cacheRetentionMs:1000})},service=createMealRoadSearchService({provider,now:()=>f.clock,getRouteEntry:()=>f.entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>f.clock,lane:{active:false}});
 assert.equal(corridor.admit({branches:[raw,raw]},op.options).counts.physicalAttempts,6);assert.equal(f.listingCalls,0);
});
test('invalid retention declarations do not create successful cold reuse and warm hints keep their exact expiry',async t=>{
 const f=setup({hours:3}),op=family(t,f),raw=batchRequest(f);
 for(const cacheRetentionMs of [0,-1,NaN,Infinity]){
  const provider={query:f.provider.query,queryWorkHint:f.provider.queryWorkHint,capabilities:()=>({cacheRetentionMs})},service=createMealRoadSearchService({provider,now:()=>f.clock,getRouteEntry:()=>f.entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>f.clock,lane:{active:false}});
  assert.equal(corridor.admit({branches:[raw,raw]},op.options).counts.physicalAttempts,6);
 }
 await f.corridor.batch(raw,op.options);const before=op.handle.snapshotAllowance(),provider={query:f.provider.query,queryWorkHint:f.provider.queryWorkHint},service=createMealRoadSearchService({provider,now:()=>f.clock,getRouteEntry:()=>f.entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>f.clock,lane:{active:false}});
 assert.equal(corridor.admit({branches:[raw,raw]},op.options).counts.physicalAttempts,0);assert.equal(f.listingCalls,1);assert.deepEqual(op.handle.snapshotAllowance(),before);
});
test('composition admission derives all three six-window branches without source work or authority issuance',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),branches=[raw,{...raw,radiusMeters:1000},{...raw,radiusMeters:500}],before=op.handle.snapshotAllowance();
 const admitted=f.corridor.admit({branches},op.options);
 assert.equal(admitted.status,'admitted');assert.equal(admitted.scope,'meal-composition-admission');assert.deepEqual(admitted.counts,{areas:54,newAreas:54,reusedAreas:0,physicalAttempts:3});
 assert.equal(admitted.branches.length,3);for(const branch of admitted.branches){assert.equal(branch.windowIds.length,6);assert.equal(branch.areaCount,18);assert.equal(branch.expiresAt,iso(CLOCK+900000));assert.equal(Object.keys(branch).length,6);}
 assert.equal(admitted.expiresAt,iso(CLOCK+900000));assert.equal(f.listingCalls,0);assert.deepEqual(op.handle.snapshotAllowance(),before);
 const issued=f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options);assert.equal(issued.flatMap(row=>row.areas).length,18);
 const next=f.corridor.admit({branches},op.options);assert.deepEqual(next.counts,{areas:54,newAreas:36,reusedAreas:18,physicalAttempts:3});
});
test('duplicate branches simulate owned reuse and physical query subset reuse without rewriting any token',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),first=f.corridor.admit({branches:[raw,raw,raw]},op.options);
 assert.deepEqual(first.counts,{areas:54,newAreas:18,reusedAreas:36,physicalAttempts:1});
 const full=f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options),tokens=full.flatMap(row=>row.areas.map(area=>area.token));
 const repeated=f.corridor.admit({branches:[raw,raw]},op.options);assert.deepEqual(repeated.counts,{areas:36,newAreas:0,reusedAreas:36,physicalAttempts:1});
 assert.deepEqual(f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options).flatMap(row=>row.areas.map(area=>area.token)),tokens);assert.equal(f.listingCalls,0);
});
test('cumulative private area count rejects before work while each branch independently fits',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),prepared=f.mealService.prepareCorridors(raw);
 for(let owner=0;owner<3;owner++)f.mealService.issueCorridors(prepared,family(t,f,undefined,'TEST ONLY other '+owner).options);
 const branches=[raw,{...raw,radiusMeters:1000},{...raw,radiusMeters:500}];for(const branch of branches)assert.equal(f.corridor.admit({branches:[branch]},op.options).status,'admitted');
 assert.throws(()=>f.corridor.admit({branches},op.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,0);assert.equal(op.handle.snapshotAllowance().restaurants.spent,0);
 // Rejection inserted no partial rows: all forty-six remaining slots can still be filled.
 f.mealService.issueCorridors(prepared,op.options);f.mealService.issueCorridors(f.mealService.prepareCorridors(branches[1]),op.options);
 for(let index=0;index<10;index++)f.mealService.area({quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:raw.context.departureDate+':lunch'});
 assert.throws(()=>f.mealService.area({quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:raw.context.departureDate+':lunch'}),{code:'PLANNER_CAPACITY'});
});
test('admission preserves foreign ownership and original road clocks and detects immutable source stamp changes',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),prepared=f.mealService.prepareCorridors(raw),foreign=family(t,f,undefined,'TEST ONLY foreign');
 f.mealService.issueCorridors(prepared,foreign.options);assert.equal(f.corridor.admit({branches:[raw]},op.options).counts.newAreas,18);
 const owned=f.mealService.issueCorridors(prepared,op.options);f.clock+=1000;assert.equal(f.corridor.admit({branches:[raw]},op.options).expiresAt,iso(CLOCK+900000));
 assert.deepEqual(f.mealService.issueCorridors(f.mealService.prepareCorridors(raw),op.options),owned);
 f.entry.result.fetchedAt=iso(CLOCK+1000);assert.throws(()=>f.corridor.admit({branches:[raw]},op.options),{code:'INVALID_PROVIDER_REQUEST'});assert.equal(f.listingCalls,0);
});
test('exhausted cold family rejects prospective work but existing warm source permits admission without renewed expiry',async t=>{
 const f=setup({days:3}),op=family(t,f,{restaurants:1}),raw=batchRequest(f);await f.corridor.batch(raw,op.options);const before=op.handle.snapshotAllowance();
 assert.equal(f.corridor.admit({branches:[raw,raw]},op.options).counts.physicalAttempts,0);assert.equal(f.listingCalls,1);assert.deepEqual(op.handle.snapshotAllowance(),before);
 assert.throws(()=>f.corridor.admit({branches:[{...raw,radiusMeters:500}]},op.options),{code:'PLANNING_ALLOWANCE'});assert.equal(f.listingCalls,1);
});
test('prospective composition lifetime is cumulative, while warm branches retain original deadline',async t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f);f.clock+=75000;
 assert.equal(f.corridor.admit({branches:[raw]},op.options).status,'admitted');
 assert.throws(()=>f.corridor.admit({branches:[raw,{...raw,radiusMeters:500},{...raw,radiusMeters:1000}]},op.options),{code:'PLANNING_DEADLINE'});assert.equal(f.listingCalls,0);
 await f.corridor.batch(raw,op.options);f.clock=CLOCK+89999;assert.equal(f.corridor.admit({branches:[raw]},op.options).counts.physicalAttempts,0);f.clock++;
 assert.throws(()=>f.corridor.admit({branches:[raw]},op.options),{code:'PLANNING_DEADLINE'});
});
test('malformed, sparse, oversize and unauthorized compositions reject before source work',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),sparse=Array(2);sparse[1]=raw;
 for(const input of [{branches:[]},{branches:Array(4).fill(raw)},{branches:sparse},{branches:[raw],extra:true},{branches:[{...raw,extra:true}]}])assert.throws(()=>f.corridor.admit(input,op.options));
 assert.throws(()=>f.corridor.admit({branches:[raw]}),{code:'PLANNING_OPERATION'});
 assert.throws(()=>f.corridor.admit({branches:[{...raw,extra:'x'.repeat(16384)}]},op.options),{code:'BODY_TOO_LARGE'});assert.equal(f.listingCalls,0);
});
test('admission is a snapshot: a later capacity race remains guarded by actual issuance',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),prepared=f.mealService.prepareCorridors(raw);assert.equal(f.corridor.admit({branches:[raw]},op.options).status,'admitted');
 for(let index=0;index<5;index++)f.mealService.issueCorridors(prepared,family(t,f,undefined,'TEST ONLY racer '+index).options);
 assert.throws(()=>f.mealService.issueCorridors(prepared,op.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,0);
});

test('known active lane and logically cancelled unknown physical drain refuse snapshot admission',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),lane={active:true},corridor=createMealCorridorService({mealService:f.mealService,provider:f.provider,now:()=>f.clock,lane});
 assert.throws(()=>corridor.admit({branches:[raw]},op.options),{code:'PLANNER_CAPACITY'});lane.active=false;lane.fallbackDrain=Promise.resolve();
 assert.throws(()=>corridor.admit({branches:[raw]},op.options),{code:'PLANNER_CAPACITY'});lane.fallbackDrain=null;
 const busyProvider={...f.provider,queryManyWorkHint:()=>({kind:'busy',expiresAt:null,nextAdmissionDelayMs:null})};
 assert.throws(()=>createMealCorridorService({mealService:f.mealService,provider:busyProvider,now:()=>f.clock,lane}).admit({branches:[raw]},op.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,0);
});
test('query-only cold admission counts unique inputs across exact duplicate and genuine subset manifests',t=>{
 const f=setup({days:2,meal:true}),op=family(t,f),raw=batchRequest(f),full={...raw,meals:emptyTripMeals()},legacy={query:f.provider.query,queryWorkHint:f.provider.queryWorkHint,capabilities:f.provider.capabilities},service=createMealRoadSearchService({provider:legacy,now:()=>f.clock,getRouteEntry:()=>f.entry}),corridor=createMealCorridorService({mealService:service,provider:legacy,now:()=>f.clock,lane:{active:false}});
 const all=service.prepareCorridors(full),subset=service.prepareCorridors(raw);assert.equal(all.windows.length,4);assert.equal(subset.windows.length,3);
 const admitted=corridor.admit({branches:[full,raw,full]},op.options);assert.equal(admitted.counts.physicalAttempts,12);assert.equal(f.listingCalls,0);
 const different={...full,radiusMeters:500};assert.throws(()=>corridor.admit({branches:[full,different]},op.options),{code:'PLANNING_ALLOWANCE'});assert.equal(f.listingCalls,0);
});
test('cumulative exact byte accounting retains listings and rejects combined branches which each fit',async t=>{
 const f=setup({days:3,venues:8,richVenues:true}),raw=batchRequest(f);
 const a=family(t,f,undefined,'TEST ONLY listing owner A'),b=family(t,f,undefined,'TEST ONLY listing owner B');
 const first=await f.corridor.batch(raw,a.options);await f.corridor.batch(raw,b.options);
 const op=family(t,f,undefined,'TEST ONLY prospective owner'),branches=[raw,{...raw,radiusMeters:1000},{...raw,radiusMeters:500}];
 for(const branch of branches)assert.equal(f.corridor.admit({branches:[branch]},op.options).status,'admitted');
 assert.throws(()=>f.corridor.admit({branches},op.options),{code:'PLANNER_CAPACITY'});assert.equal(f.listingCalls,1);assert.equal(op.handle.snapshotAllowance().restaurants.spent,0);
 const point=first.results[0].results[0].candidates[0].coordinates;assert.equal(f.mealService.resolvePoints(a.handle,[{coordinates:point}]).length,1);assert.deepEqual(f.mealService.resolvePoints(op.handle,[{coordinates:point}]),[]);
 assert.equal(f.corridor.admit({branches:[raw]},a.options).counts.newAreas,0);assert.equal(f.corridor.admit({branches:[raw]},a.options).expiresAt,first.expiresAt);
});
test('actual HTTP validates every owned nested binding and branch bound before capacity or source work',async t=>{
 const f=setup({days:3}),live=createLiveTripServices({env:{},now:()=>f.clock,restaurants:f.provider}),registered=live.register(f.entry.result,f.entry.request);f.input.snapshot.result={...f.input.snapshot.result,quoteToken:registered.quoteToken,quoteExpiresAt:registered.quoteExpiresAt};
 const raw=batchRequest(f),server=createApp({env:{},now:()=>f.clock,liveServices:live,geographyProvider:{capabilities:()=>({}),route:async()=>{throw Error('Unexpected routing');},geocode:async()=>{throw Error('Unexpected geocoding');}}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const base='http://127.0.0.1:'+server.address().port,post=async(path,input,token)=>{const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'X-Miloroute-Planning-Operation':token}:{})},body:JSON.stringify(input)});return {status:response.status,body:await response.json()};};
 const endpoint='/api/meal-corridor/admit';assert.equal((await post(endpoint,{branches:[raw]})).body.error.code,'PLANNING_OPERATION');
 const created=await post('/api/planning-operations',{root:{quoteToken:raw.quoteToken,routeId:raw.routeId},binding:{settings:{departureDate:raw.context.departureDate,vehicle:{kind:'petrol'}},schedule:raw.context.schedule,mealsPolicy:raw.context.mealPreferences,options:{tripMeals:raw.meals}}});assert.equal(created.status,200);const token=created.body.token;
 const expected=await post(endpoint,{branches:[raw,{...raw,radiusMeters:500},{...raw,radiusMeters:1000}]},token);assert.equal(expected.status,200);assert.deepEqual(expected.body.counts,{areas:54,newAreas:54,reusedAreas:0,physicalAttempts:3});
 for(const changed of [{...raw,quoteToken:'x'.repeat(32)},{...raw,context:{...raw.context,departureDate:'2026-10-04'}},{...raw,context:{...raw.context,schedule:{...raw.context.schedule,timeZone:'UTC'}}},{...raw,context:{...raw.context,mealPreferences:{...raw.context.mealPreferences,enabled:false}}},{...raw,meals:{version:1,meals:[{}]}}]){
  const denied=await post(endpoint,{branches:[raw,changed]},token);assert.equal(denied.status,changed.quoteToken===raw.quoteToken?400:410);assert.equal(denied.body.error.code,'PLANNING_OPERATION');
 }
 const oversize=await post(endpoint,{branches:[{...raw,extra:'x'.repeat(16384)}]},token);assert.equal(oversize.body.error.code,'BODY_TOO_LARGE');
 const aggregate=await post(endpoint,{branches:[{...raw,extra:'x'.repeat(49000)}]},token);assert.equal(aggregate.body.error.code,'BODY_TOO_LARGE');
 assert.equal(f.listingCalls,0);const current=await post(endpoint,{branches:[raw]},token);assert.equal(current.body.counts.newAreas,18,'admission issued no live tokens');assert.equal(current.body.expiresAt,registered.quoteExpiresAt);
 const batch=await post('/api/meal-corridor/batch',raw,token);assert.equal(batch.body.status,'ready');assert.equal(f.listingCalls,1);
 const warm=await post(endpoint,{branches:[raw]},token);assert.deepEqual(warm.body.counts,{areas:18,newAreas:0,reusedAreas:18,physicalAttempts:0});assert.equal(warm.body.expiresAt,registered.quoteExpiresAt);assert.equal(f.listingCalls,1);
 const single={quoteToken:raw.quoteToken,routeId:raw.routeId,context:raw.context,windowId:raw.context.departureDate+':lunch'};
 for(let index=0;index<82;index++)live.mealAreas(single);
 const full=await post(endpoint,{branches:[{...raw,radiusMeters:500}]},token);assert.equal(full.body.error.code,'PLANNER_CAPACITY');
 const forged=await post(endpoint,{branches:[{...raw,radiusMeters:500},{...raw,context:{...raw.context,departureDate:'2026-10-04'}}]},token);assert.equal(forged.body.error.code,'PLANNING_OPERATION','every nested binding validates before the capacity check');assert.equal(f.listingCalls,1);
});

test('expired original cache clocks cannot suppress cold batch work or bypass exhausted allowance',async t=>{
 const f=setup({days:3}),op=family(t,f,{restaurants:1}),raw=batchRequest(f);await f.corridor.batch(raw,op.options);
 // Recreate the documented at-versus-fetchedAt discrepancy on the real adapter.
 f.clock+=2000;
 for(const cached of f.supplierLane.cache.values()){cached.at=f.clock;cached.data.fetchedAt=iso(f.clock-900000);}
 const inputs=f.mealService.prepareCorridors(raw).windows.flatMap(row=>row.areas).map(area=>({coordinates:area.point.coordinates,radiusMeters:raw.radiusMeters}));
 assert.equal(f.provider.queryManyWorkHint(inputs).kind,'cold');assert.equal(f.provider.queryWorkHint(inputs[0]).kind,'cache');assert.equal(f.provider.queryWorkHint(inputs[0]).expiresAt,iso(f.clock));
 const before=op.handle.snapshotAllowance();assert.throws(()=>f.corridor.admit({branches:[raw]},op.options),{code:'PLANNING_ALLOWANCE'});assert.equal(f.listingCalls,1);assert.deepEqual(op.handle.snapshotAllowance(),before);
});
test('warm future branch cache which expires during projected earlier work is counted cold',t=>{
 const f=setup({days:3}),op=family(t,f,{restaurants:1}),raw=batchRequest(f),provider={...f.provider,queryManyWorkHint:inputs=>inputs[0].radiusMeters===500?{kind:'cache',expiresAt:iso(f.clock+1000),nextAdmissionDelayMs:0}:{kind:'cold',expiresAt:null,nextAdmissionDelayMs:0},queryWorkHint:input=>input.radiusMeters===500?{kind:'cache',expiresAt:iso(f.clock+1000),nextAdmissionDelayMs:0}:{kind:'cold',expiresAt:null,nextAdmissionDelayMs:0}},corridor=createMealCorridorService({mealService:f.mealService,provider,now:()=>f.clock,lane:{active:false}});
 assert.equal(corridor.admit({branches:[{...raw,radiusMeters:500}]},op.options).counts.physicalAttempts,0);
 assert.throws(()=>corridor.admit({branches:[raw,{...raw,radiusMeters:500}]},op.options),{code:'PLANNING_ALLOWANCE'});
 assert.throws(()=>corridor.admit({branches:[{...raw,radiusMeters:500},raw,{...raw,radiusMeters:500}]},op.options),{code:'PLANNING_ALLOWANCE'});assert.equal(f.listingCalls,0);
});

test('three physical batches reuse elapsed supplier start pacing and fit twenty-four remaining seconds',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),branches=[raw,{...raw,radiusMeters:500},{...raw,radiusMeters:1000}],before=op.handle.snapshotAllowance();f.clock+=66000;
 assert.equal(f.corridor.admit({branches},op.options).counts.physicalAttempts,3);assert.equal(f.listingCalls,0);assert.deepEqual(op.handle.snapshotAllowance(),before);
 f.clock=CLOCK+69000;assert.throws(()=>f.corridor.admit({branches},op.options),{code:'PLANNING_DEADLINE'});assert.equal(f.listingCalls,0);
});
test('current provider cooldown is one absolute earliest start rather than repeated branch delay',t=>{
 const f=setup({days:3}),op=family(t,f),raw=batchRequest(f),provider={...f.provider,queryManyWorkHint:()=>({kind:'busy',expiresAt:null,nextAdmissionDelayMs:6000}),queryWorkHint:()=>({kind:'busy',expiresAt:null,nextAdmissionDelayMs:6000})},corridor=createMealCorridorService({mealService:f.mealService,provider,now:()=>f.clock,lane:{active:false}}),branches=[raw,{...raw,radiusMeters:500},{...raw,radiusMeters:1000}];f.clock+=62000;
 assert.equal(corridor.admit({branches},op.options).counts.physicalAttempts,3);f.clock=CLOCK+63000;assert.throws(()=>corridor.admit({branches},op.options),{code:'PLANNING_DEADLINE'});assert.equal(f.listingCalls,0);
});
