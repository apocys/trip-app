import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMealSources,getMealPreparationContext} from '../public/meal-source-preparation.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {RESTAURANT_ODS_SOURCE} from '../public/restaurant-source.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

const CLOCK=Date.parse('2026-10-29T08:00:00Z'),iso=value=>new Date(value).toISOString();
function setup({outside=false}={}){
 const origin={label:'TEST ONLY Origin',coordinates:[2.3,48.85]},destination={label:'TEST ONLY Destination',coordinates:[3,48.85]},distanceMeters=Math.round(angle(vector(origin.coordinates),vector(destination.coordinates))*R),durationSeconds=10800;
 const geometry={type:'LineString',coordinates:[origin.coordinates,destination.coordinates]},road={id:'test-ods-meal-road',durationSeconds,distanceMeters,legs:[{durationSeconds,distanceMeters}],geometry,guidance:{status:'ready',steps:[{legIndex:0,stepIndex:0,durationSeconds,distanceMeters,geometry,maneuver:{type:'depart'}},{legIndex:0,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[destination.coordinates,destination.coordinates]},maneuver:{type:'arrive'}}]}};
 const result={status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(CLOCK),origin,destination,waypoints:[],routes:[road]},snapshot={historical:false,origin,destination,stops:[],selectedRouteId:road.id,result:{...result,quoteToken:'r'.repeat(32),quoteExpiresAt:iso(CLOCK+900000)}};
 const input={snapshot,schedule:{version:1,timeZone:'Europe/Paris',departureTime:'11:00',stops:[]},departureDate:'2026-10-29',mealPreferences:defaultMealPreferences(),foodPreferences:['vegetarian'],meals:emptyTripMeals(),radiusMeters:2000};
 let calls=0,reply;const lanes={},provider=createRestaurantProvider({env:{TRIP_RESTAURANT_FORMAT:'ods-france'},lanes,now:()=>CLOCK,fetchImpl:async(url,init)=>{
  calls++;assert.equal(init.method,'GET');const circles=[...new URL(url).searchParams.get('where').matchAll(/POINT\(([^ ]+) ([^)]+)\)/g)].map(match=>({lon:Number(match[1]),lat:Number(match[2])}));assert.equal(circles.length,3);
  return Response.json({total_count:100,results:Array.from({length:80},(_,index)=>({name:'TEST ONLY Restaurant '+index,type:'restaurant',meta_osm_id:String(index+1),meta_osm_url:'https://www.openstreetmap.org/node/'+(index+1),meta_geo_point:outside?{lon:10,lat:10}:circles[index%circles.length],cuisine:['vegetarian'],opening_hours:null,phone:null,website:null,meta_name_com:null}))});
 }});
 const entry={request:{origin,destination,waypoints:[]},routes:[road],result,expiresAt:CLOCK+900000},service=createMealRoadSearchService({provider,now:()=>CLOCK,getRouteEntry:()=>entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>CLOCK,wallNow:()=>0,lane:{active:false}});
 return {input,lanes,get calls(){return calls;},get reply(){return reply;},options:{now:()=>CLOCK,searchBatch:async(request,options)=>{reply=await corridor.batch(request,options);return reply;},searchCorridor:async()=>assert.fail('No per-area fallback is permitted')}};
}

test('an unrepresented capped ODS union remains canonical unavailable through actual timetable preparation',async()=>{
 const state=setup({outside:true}),progress=[];assert.equal(getMealPreparationContext(state.input,{now:CLOCK}).queryCount,1);
 await assert.rejects(prepareMealSources(state.input,{...state.options,onProgress:value=>progress.push(value)}),{message:'meal-source-unavailable'});
 assert.equal(state.reply.status,'unavailable');assert.equal(state.reply.completed,false);assert.equal(state.reply.counts.supplierAttempts,1);assert.deepEqual(progress,[]);
 const sources=state.reply.results.flatMap(window=>window.results);assert.equal(sources.length,3);
 for(const source of sources){assert.equal(source.status,'unavailable');assert.equal(source.truncated,false);assert.equal(source.fetchedAt,null);assert.equal(source.expiresAt,null);assert.equal(source.osmBaseAt,null);assert.equal(source.fromCache,false);assert.deepEqual(source.candidates,[]);assert.deepEqual(source.source,RESTAURANT_ODS_SOURCE);}
 assert.equal(state.calls,1);assert.equal(state.lanes.requests,1);assert.equal(state.lanes.bytes,131072);assert.equal(state.lanes.cache.size,0);
});

test('represented capped ODS areas retain authentic choices and disclosed incomplete coverage',async()=>{
 const state=setup(),progress=[],prepared=await prepareMealSources(state.input,{...state.options,onProgress:value=>progress.push(value)});
 assert.equal(prepared.status,'incomplete');assert.equal(prepared.observations.length,1);assert.equal(prepared.candidateCount,36);assert.ok(prepared.windows[0].issues.includes('truncated'));assert.deepEqual(progress,[{completed:1,total:1}]);
 for(const source of state.reply.results.flatMap(window=>window.results)){assert.equal(source.status,'ready');assert.equal(source.truncated,true);assert.equal(source.fetchedAt,iso(CLOCK));assert.equal(source.osmBaseAt,null);assert.equal(source.candidates.length,12);assert.ok(source.candidates.every(candidate=>candidate.pointBasis==='dataset-point'));}
 assert.equal(state.calls,1);assert.equal(state.lanes.cache.size,3);
});
