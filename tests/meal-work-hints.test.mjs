import test from 'node:test';
import assert from 'node:assert/strict';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {PlanningLimitError} from '../server/request-lifetime.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
import {pause} from '../server/fuel-detours.mjs';

const START=Date.parse('2026-10-05T08:00:00Z'),TOKEN='a'.repeat(32);
const origin={label:'TEST ONLY departure',coordinates:[2.3,48.85]},destination={label:'TEST ONLY arrival',coordinates:[3,48.85]};
const request={origin,destination,waypoints:[]};
function deferred(){let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};}
function roadFixture(){
 const points=[origin.coordinates,destination.coordinates],distance=Math.round(angle(vector(points[0]),vector(points[1]))*R);
 const route={id:'meal-work-road',durationSeconds:14400,distanceMeters:distance,legs:[{durationSeconds:14400,distanceMeters:distance}],geometry:{type:'LineString',coordinates:points},guidance:{status:'ready',steps:[{legIndex:0,stepIndex:0,durationSeconds:14400,distanceMeters:distance,geometry:{type:'LineString',coordinates:points},maneuver:{type:'depart'}},{legIndex:0,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[1],points[1]]},maneuver:{type:'arrive'}}]}};
 return {request,result:{status:'ready',...request,routes:[route],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(START).toISOString()},routes:[route],expiresAt:START+900000};
}
function setup({fetchImpl,legacy=false,realClock=false,responseDurationMs=0}={}){
 let clock=START,wall=0;const starts=[],waits=[],lanes={},startedAt=Date.now(),now=()=>realClock?START+Date.now()-startedAt:clock,wallNow=()=>realClock?Date.now()-startedAt:wall;
 const provider=createRestaurantProvider({env:{},lanes,now,fetchImpl:async(...args)=>{starts.push(wallNow());clock+=responseDurationMs;wall+=responseDurationMs;return fetchImpl?fetchImpl(...args):Response.json({elements:[]});}});
 const delegate=legacy?{query:provider.query,capabilities:provider.capabilities}:provider,entry=roadFixture();
 const mealService=createMealRoadSearchService({provider:delegate,now,getRouteEntry:root=>{assert.equal(root.quoteToken,TOKEN);assert.equal(root.routeId,entry.routes[0].id);return entry;}});
 const lane={active:false},corridor=createMealCorridorService({mealService,provider:delegate,now,wallNow,wait:async(milliseconds,signal)=>{waits.push(milliseconds);if(realClock)await pause(milliseconds,signal);else{clock+=milliseconds;wall+=milliseconds;}},lane});
 const input={quoteToken:TOKEN,routeId:entry.routes[0].id,windowId:'2026-10-05:lunch',radiusMeters:1000,context:{departureDate:'2026-10-05',stops:[],schedule:{...emptyTripSchedule([]),departureTime:'11:00'},mealPreferences:defaultMealPreferences()}};
 const {radiusMeters,...areaInput}=input;
 return {provider,mealService,corridor,input,entry,lane,lanes,starts,waits,areaInput,advance(milliseconds){clock+=milliseconds;wall+=milliseconds;}};
}

test('restaurant work hints validate exact queries and observe cache expiry without calls or mutations',async()=>{
 let clock=START,fetches=0;const lanes={},provider=createRestaurantProvider({env:{},lanes,now:()=>clock,fetchImpl:async()=>{fetches++;return Response.json({elements:[]});}}),input={coordinates:origin.coordinates,radiusMeters:1000};
 assert.equal(provider.capabilities().cacheRetentionMs,900000,'successful cold reuse requires an explicit original observation retention contract');
 assert.deepEqual(provider.queryWorkHint(input),{kind:'cold',expiresAt:null,nextAdmissionDelayMs:0});assert.deepEqual(provider.queryWorkHint({coordinates:origin.coordinates}),provider.queryWorkHint(input));assert.equal(fetches,0);assert.equal(lanes.requests,0);assert.equal(lanes.bytes,0);assert.equal(lanes.pending.size,0);assert.equal(lanes.cache.size,0);
 for(const invalid of [{...input,extra:true},{...input,radiusMeters:3000},{coordinates:[NaN,0]}])assert.throws(()=>provider.queryWorkHint(invalid),{code:'INVALID_RESTAURANT_QUERY'});
 await provider.query(input);const stored=[...lanes.cache.values()][0],expiry=new Date(START+900000).toISOString();clock+=500;
 assert.deepEqual(provider.queryWorkHint(input),{kind:'cache',expiresAt:expiry,nextAdmissionDelayMs:0});assert.deepEqual(provider.queryWorkHint({...input,radiusMeters:500}),{kind:'busy',expiresAt:null,nextAdmissionDelayMs:1500});assert.equal(fetches,1);assert.equal(lanes.requests,1);assert.equal(lanes.bytes,131072);assert.equal([...lanes.cache.values()][0],stored);
 clock=START+900000;assert.deepEqual(provider.queryWorkHint(input),{kind:'cold',expiresAt:null,nextAdmissionDelayMs:0});assert.equal(lanes.cache.size,1,'hint must not prune stale cache');assert.equal([...lanes.cache.values()][0],stored);
 const disabled=createRestaurantProvider({env:{TRIP_RESTAURANTS_ENABLED:'false'},lanes:{}});assert.deepEqual(disabled.queryWorkHint(input),{kind:'disabled',expiresAt:null,nextAdmissionDelayMs:0});
});

test('an advancing clock keeps hint expiry on the original observation while cache eligibility stays unchanged',async()=>{
 let clock=START,advancing=true,fetches=0;const lanes={},provider=createRestaurantProvider({env:{},lanes,now:()=>advancing?clock++:clock,fetchImpl:async()=>{fetches++;return Response.json({elements:[]});}}),input={coordinates:origin.coordinates,radiusMeters:1000};
 const result=await provider.query(input),cached=[...lanes.cache.values()][0],sourceExpiry=Date.parse(result.fetchedAt)+900000;assert.ok(cached.at>Date.parse(result.fetchedAt));
 advancing=false;assert.deepEqual(provider.queryWorkHint(input),{kind:'cache',expiresAt:new Date(sourceExpiry).toISOString(),nextAdmissionDelayMs:0});assert.equal(fetches,1);assert.equal([...lanes.cache.values()][0],cached);
 clock=sourceExpiry;assert.equal(provider.queryWorkHint(input).kind,'cache');assert.equal(provider.queryWorkHint(input).expiresAt,new Date(sourceExpiry).toISOString());assert.equal((await provider.query(input)).fromCache,true);assert.equal(fetches,1);
 clock=cached.at+900000;assert.equal(provider.queryWorkHint(input).kind,'cold');assert.equal(lanes.cache.size,1);assert.equal([...lanes.cache.values()][0],cached);
});

test('live same-key work is joinable but an aborted physical drainer remains busy until drained', {timeout:3000},async t=>{
 const started=deferred(),held=deferred(),controller=new AbortController();let clock=START,fetches=0;const lanes={};
 const provider=createRestaurantProvider({env:{},lanes,now:()=>clock,fetchImpl:async()=>{fetches++;started.resolve();return held.promise;}}),input={coordinates:origin.coordinates,radiusMeters:1000};
 t.after(()=>{controller.abort();held.resolve(Response.json({elements:[]}));});
 const work=provider.query(input,{signal:controller.signal});void work.catch(()=>{});await started.promise;const pending=[...lanes.pending.values()][0];
 assert.deepEqual(provider.queryWorkHint(input),{kind:'join',expiresAt:null,nextAdmissionDelayMs:0});assert.deepEqual(provider.queryWorkHint({coordinates:destination.coordinates,radiusMeters:1000}),{kind:'busy',expiresAt:null,nextAdmissionDelayMs:null});
 controller.abort();await assert.rejects(work,{name:'AbortError'});assert.deepEqual(provider.queryWorkHint(input),{kind:'busy',expiresAt:null,nextAdmissionDelayMs:null});assert.equal(fetches,1);assert.equal(lanes.cache.size,0);
 held.resolve(Response.json({elements:[]}));await pending.drain;clock+=2000;assert.deepEqual(provider.queryWorkHint(input),{kind:'cold',expiresAt:null,nextAdmissionDelayMs:0});assert.equal(lanes.cache.size,0);
});

test('private meal area work hints validate road authority and retain original source expiry',async()=>{
 const f=setup(),issued=f.mealService.corridorAreas(f.areaInput),area=issued.areas[0],selector={mealAreaToken:area.token,radiusMeters:1000};
 assert.equal(f.mealService.areaWorkHint(selector).kind,'cold');assert.equal(f.starts.length,0);
 for(const invalid of [{...selector,coordinates:[0,0]},{...selector,mealAreaToken:'z'.repeat(32)},{...selector,radiusMeters:3000}])assert.throws(()=>f.mealService.areaWorkHint(invalid),{code:'INVALID_PROVIDER_REQUEST'});
 await f.mealService.search(selector);f.advance(500);const hint=f.mealService.areaWorkHint(selector);assert.equal(hint.kind,'cache');assert.equal(hint.expiresAt,new Date(START+900000).toISOString());assert.equal(hint.roadExpiresAt,issued.expiresAt);assert.equal(f.starts.length,1);
 f.advance(900000);assert.throws(()=>f.mealService.areaWorkHint(selector),{code:'INVALID_PROVIDER_REQUEST'});
});

test('actual cold meal starts stay paced while valid cached corridor rows add no padding or expiry',async()=>{
 const f=setup(),cold=await f.corridor.search(f.input);assert.equal(cold.status,'no-data');assert.deepEqual(f.starts,[0,2000,4000]);assert.deepEqual(f.waits,[2000,2000]);
 const cached=await f.corridor.search(f.input);assert.equal(cached.status,'no-data');assert.equal(cached.completed,true);assert.ok(cached.results.every(row=>row.fromCache===true));assert.deepEqual(f.starts,[0,2000,4000]);assert.deepEqual(f.waits,[2000,2000]);assert.equal(cached.expiresAt,cold.expiresAt);assert.equal(cached.fetchedAt,cold.fetchedAt);
});

test('mixed cached and cold meal areas wait only for the next supplier admission',async()=>{
 const f=setup(),issued=f.mealService.corridorAreas(f.areaInput);await f.mealService.search({mealAreaToken:issued.areas[0].token,radiusMeters:1000});f.advance(2000);
 const result=await f.corridor.search(f.input);assert.equal(result.status,'no-data');assert.equal(result.results[0].fromCache,true);assert.deepEqual(f.starts,[0,2000,4000]);assert.deepEqual(f.waits,[2000]);
});

test('slow source responses consume start spacing without extending the original twenty-five second corridor cap',async()=>{
 const feasible=setup({responseDurationMs:3000}),result=await feasible.corridor.search(feasible.input);assert.equal(result.status,'no-data');assert.deepEqual(feasible.starts,[0,3000,6000]);assert.deepEqual(feasible.waits,[]);
 const expired=setup({responseDurationMs:9000}),late=await expired.corridor.search(expired.input);assert.equal(late.status,'deadline');assert.equal(late.completed,false);assert.deepEqual(late.results,[]);assert.deepEqual(expired.starts,[0,9000,18000]);assert.deepEqual(expired.waits,[]);
});

test('pure work hints and a warm query never reserve a supplier attempt or an exhausted allowance',async()=>{
 let clock=START,fetches=0,reservations=0,admissions=0,commits=0;const provider=createRestaurantProvider({env:{NODE_ENV:'production',TRIP_RESTAURANT_ENDPOINT:'https://restaurants.example.com/interpreter',TRIP_RESTAURANTS_ENABLED:'true',TRIP_RESTAURANT_SOURCE_APPROVED:'true'},lanes:{},now:()=>clock,budget:{reserve:async(provider,options)=>{assert.equal(provider,'restaurants');assert.equal(options.principal,'test-only-principal');reservations++;return true;}},fetchImpl:async()=>{fetches++;return Response.json({elements:[]});}}),input={coordinates:origin.coordinates,radiusMeters:1000};
 const allowance={check(){},admit(provider){assert.equal(provider,'restaurants');admissions++;return {commit(){commits++;},release(){assert.fail('accepted cold attempt must remain spent');}};}},options={allowance,principal:'test-only-principal'};
 assert.equal(provider.queryWorkHint(input).kind,'cold');assert.equal(reservations,0);assert.equal(admissions,0);await provider.query(input,options);assert.equal(fetches,1);assert.equal(reservations,1);assert.equal(admissions,1);assert.equal(commits,1);
 const exhausted={...options,allowance:{check(){},admit(){admissions++;throw new PlanningLimitError('PLANNING_ALLOWANCE');}}};clock+=2000;
 for(let index=0;index<5;index++)assert.equal(provider.queryWorkHint(input).kind,'cache');const cached=await provider.query(input,exhausted);assert.equal(cached.fromCache,true);assert.equal(fetches,1);assert.equal(reservations,1);assert.equal(admissions,1);assert.equal(commits,1);
 await assert.rejects(provider.query({...input,radiusMeters:500},exhausted),{code:'PLANNING_ALLOWANCE'});assert.equal(admissions,2);assert.equal(fetches,1);assert.equal(reservations,1);assert.equal(commits,1);
});

test('legacy providers retain the existing spacing fallback even when their returned rows are cached',async()=>{
 const f=setup({legacy:true});await f.corridor.search(f.input);await f.corridor.search(f.input);assert.deepEqual(f.starts,[0,2000,4000]);assert.deepEqual(f.waits,[2000,2000,2000,2000,2000]);
});

test('work hints cannot bypass the shared corridor lane or typed cancellation and late-cache guards', {timeout:3000},async t=>{
 const started=deferred(),held=deferred(),controller=new AbortController(),f=setup({fetchImpl:async()=>{started.resolve();return held.promise;}}),reason=new PlanningLimitError('PLANNING_DEADLINE');
 t.after(()=>{controller.abort(reason);held.resolve(Response.json({elements:[]}));});
 const work=f.corridor.search(f.input,{signal:controller.signal});void work.catch(()=>{});await started.promise;const pending=[...f.lanes.pending.values()][0];assert.equal((await f.corridor.search(f.input)).status,'busy');assert.equal(f.starts.length,1);
 controller.abort(reason);await assert.rejects(work,{code:'PLANNING_DEADLINE'});assert.equal(f.lane.active,false);held.resolve(Response.json({elements:[]}));await pending.drain;assert.equal(f.lanes.cache.size,0);assert.equal(f.starts.length,1);
});

test('real runtime keeps cold supplier starts two seconds apart and repeated cache rows finish without padding', {timeout:10000},async()=>{
 const f=setup({realClock:true}),cold=await f.corridor.search(f.input);assert.equal(cold.status,'no-data');assert.equal(f.starts.length,3);assert.ok(f.starts[1]-f.starts[0]>=2000);assert.ok(f.starts[2]-f.starts[1]>=2000);
 const started=Date.now(),cached=await f.corridor.search(f.input),elapsed=Date.now()-started;assert.equal(cached.status,'no-data');assert.equal(cached.expiresAt,cold.expiresAt);assert.ok(elapsed<1500,`cached corridor took ${elapsed}ms`);assert.equal(f.starts.length,3);
});
