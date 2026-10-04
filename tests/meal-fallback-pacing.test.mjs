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
const START=Date.parse('2026-10-06T08:00:00Z'),TOKEN='a'.repeat(32),iso=time=>new Date(time).toISOString();
function deferred(){let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};}
function fixture({hinted=false,reportedSpacing=2000,query,wait:waitOverride,timeoutMs=25000}={}){
 let clock=START,wall=0;const starts=[],queries=[],waits=[],lane={active:false},supplierLane={};
 const origin={label:'TEST ONLY A',coordinates:[2.3,48.85]},destination={label:'TEST ONLY B',coordinates:[3,48.85]},points=[origin.coordinates,destination.coordinates],distance=Math.round(angle(vector(points[0]),vector(points[1]))*R);
 const road={id:'test-only-fallback-road',durationSeconds:14400,distanceMeters:distance,legs:[{durationSeconds:14400,distanceMeters:distance}],geometry:{type:'LineString',coordinates:points},guidance:{status:'ready',steps:[{legIndex:0,stepIndex:0,durationSeconds:14400,distanceMeters:distance,geometry:{type:'LineString',coordinates:points},maneuver:{type:'depart'}},{legIndex:0,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[1],points[1]]},maneuver:{type:'arrive'}}]}},request={origin,destination,waypoints:[]},entry={request,routes:[road],expiresAt:START+900000,result:{status:'ready',...request,routes:[road],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(START)}};
 const now=()=>clock,wallNow=()=>wall,advance=ms=>{clock+=ms;wall+=ms;};
 const actual=createRestaurantProvider({env:{},lanes:supplierLane,now,fetchImpl:async(_url,init)=>{starts.push(wall);const text=new URLSearchParams(init.body).get('data'),areas=[...text.matchAll(/around:\d+,([^,]+),([^)]+)/g)];return Response.json({elements:areas.flatMap((match,index)=>[{type:'node',id:index+1,lat:Number(match[1]),lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY cafe'}},...(text.includes('out count')?[{type:'count',id:0,tags:{nodes:'1',ways:'0',relations:'0',total:'1'}}]:[])])});}});
 const wrapped={capabilities:()=>({...actual.capabilities(),minimumIntervalMs:reportedSpacing}),query:async(input,options)=>{queries.push(wall);return query?query(input,options):actual.query(input,options);}},provider=hinted?actual:wrapped;
 const mealService=createMealRoadSearchService({provider,now,getRouteEntry:()=>entry}),wait=async(ms,signal)=>{waits.push(ms);if(waitOverride)return waitOverride(ms,signal,advance);advance(ms);},corridor=createMealCorridorService({mealService,provider,now,wallNow,wait,lane,timeoutMs});
 const context={departureDate:'2026-10-06',stops:[],schedule:{...emptyTripSchedule([]),departureTime:'11:00'},mealPreferences:defaultMealPreferences()},raw={quoteToken:TOKEN,routeId:road.id,context,meals:{version:1,meals:[]},radiusMeters:500};
 return {raw,actual,provider,mealService,corridor,lane,supplierLane,starts,queries,waits,now,wallNow,wait,advance,create:()=>createMealCorridorService({mealService,provider,now,wallNow,wait,lane,timeoutMs}),single(radiusMeters=2000){const {meals,...single}=raw;return {...single,radiusMeters,windowId:'2026-10-06:lunch'};}};
}

test('query-only batch and single calls preserve two-second cold admission across one shared lane',async()=>{
 const f=fixture(),other=f.create(),first=await f.corridor.batch(f.raw),second=await other.batch({...f.raw,radiusMeters:1000}),third=await f.corridor.search(f.single());assert.deepEqual([first.status,second.status,third.status],['ready','ready','ready']);assert.deepEqual(f.queries,[0,2000,4000,6000,8000,10000,12000,14000,16000]);assert.deepEqual(f.starts,f.queries);assert.equal(f.waits.length,8);
 const fourth=await other.batch(f.raw);assert.equal(fourth.status,'ready');assert.equal(f.starts.length,9);assert.deepEqual(f.queries.slice(-3),[18000,20000,22000]);assert.equal(fourth.counts.cacheHits,3);
});

test('unknown capability intervals remain finite and conservatively at least two seconds',async()=>{
 for(const reportedSpacing of [NaN,Infinity,-1]){const f=fixture({reportedSpacing}),first=await f.corridor.batch(f.raw),second=await f.corridor.search(f.single());assert.deepEqual([first.status,second.status],['ready','ready']);assert.deepEqual(f.starts,[0,2000,4000,6000,8000,10000]);assert.ok(f.waits.every(ms=>Number.isFinite(ms)&&ms>=2000));}
});

test('shared initial fallback cooldown counts toward remaining-lifetime preflight before supplier dispatch',async()=>{
 const f=fixture();await f.corridor.batch(f.raw);const count=f.queries.length;
 await assert.rejects(f.corridor.batch({...f.raw,radiusMeters:1000},{allowance:{check(){},snapshotAllowance:()=>({restaurants:{remaining:12}}),remainingMs:()=>5000}}),{code:'PLANNING_DEADLINE'});assert.equal(f.queries.length,count);assert.equal(f.lane.active,false);
});

test('failed dispatched fallback work releases physical occupancy but preserves its conservative end cooldown',async()=>{
 let calls=0;const failure=new Error('TEST ONLY source failure'),f=fixture({query:async()=>{calls++;if(calls===1){f.advance(3000);throw failure;}return {status:'no-data',candidates:[],fetchedAt:iso(f.now())};}});
 await assert.rejects(f.corridor.batch(f.raw),error=>error===failure);assert.equal(f.lane.active,false);assert.equal(f.lane.fallbackDrain,null);assert.equal(f.lane.fallbackLastEnd,3000);
 assert.equal((await f.corridor.search(f.single())).status,'no-data');assert.deepEqual(f.queries,[0,5000,7000,9000]);assert.equal(calls,4);
});

test('cancellation before dispatch or during shared cooldown cannot send a new query or move its end time',async()=>{
 const controller=new AbortController(),f=fixture({wait:async(ms,signal,advance)=>{if(f.queries.length>=3){controller.abort(new PlanningLimitError('PLANNING_DEADLINE'));return;}advance(ms);}});await f.corridor.batch(f.raw);const last=f.lane.fallbackLastEnd,waits=f.waits.length;
 await assert.rejects(f.corridor.batch({...f.raw,radiusMeters:1000},{signal:controller.signal}),{code:'PLANNING_DEADLINE'});assert.equal(f.queries.length,3);assert.equal(f.lane.fallbackLastEnd,last);assert.equal(f.waits.length,waits+1);assert.equal(f.lane.active,false);
 const before=new AbortController();before.abort();assert.equal((await f.corridor.search(f.single(),{signal:before.signal})).status,'cancelled');assert.equal(f.queries.length,3);assert.equal(f.lane.fallbackLastEnd,last);
});

test('unknown held work remains physically busy after logical cancellation and cooldown begins on physical completion', {timeout:2000},async t=>{
 const started=deferred(),held=deferred(),controller=new AbortController();let calls=0;const f=fixture({query:async()=>{calls++;if(calls===1){started.resolve();return held.promise;}return {status:'no-data',candidates:[],fetchedAt:iso(f.now())};}});t.after(()=>held.resolve({status:'no-data',candidates:[],fetchedAt:iso(f.now())}));
 const work=f.corridor.search(f.single(),{signal:controller.signal});void work.catch(()=>{});await started.promise;controller.abort();const cancelled=await work;assert.equal(cancelled.status,'cancelled');assert.deepEqual(cancelled.results,[]);assert.equal(f.lane.active,false);
 const busy=f.corridor.batch(f.raw);void busy.catch(()=>{});await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,1,'logical cancellation must not release unknown physical supplier capacity');assert.equal((await busy).status,'busy');assert.ok(f.lane.fallbackDrain);const drain=f.lane.fallbackDrain;f.advance(3000);held.resolve({status:'no-data',candidates:[],fetchedAt:iso(f.now())});await assert.rejects(drain,{name:'AbortError'});await new Promise(resolve=>setImmediate(resolve));assert.equal(f.lane.fallbackDrain,null);assert.equal(f.lane.fallbackLastEnd,3000);
 const next=await f.corridor.batch(f.raw);assert.equal(next.status,'no-data');assert.deepEqual(f.queries,[0,5000,7000,9000]);assert.equal(calls,4);
});

test('actual hinted cache and join paths stay fast despite conservative fallback history',async()=>{
 const f=fixture({hinted:true});await f.corridor.batch(f.raw);const physical=f.starts.length,waits=f.waits.length;f.lane.fallbackLastEnd=f.wallNow();const warm=await f.corridor.batch(f.raw);assert.equal(warm.status,'ready');assert.equal(warm.counts.cacheHits,3);await f.corridor.search(f.single(500));assert.equal(f.starts.length,physical);assert.equal(f.waits.length,waits);
 const held=deferred(),begun=deferred();let queryCalls=0;const source={...f.mealService,areaWorkHint:()=>({kind:'join',nextAdmissionDelayMs:0}),search:async()=>{queryCalls++;if(queryCalls===1){begun.resolve();await held.promise;}return {status:'no-data',candidates:[],fetchedAt:iso(f.now()),expiresAt:iso(START+900000)};}},corridor=createMealCorridorService({mealService:source,provider:f.provider,now:f.now,wallNow:f.wallNow,wait:f.wait,lane:f.lane});const join=corridor.search(f.single(500));await begun.promise;assert.equal(f.waits.length,waits);held.resolve();assert.equal((await join).status,'no-data');assert.equal(f.waits.length,waits);
});
