import {createPlanningOperations} from '../server/planning-operations.mjs';
import {addStayDining} from '../public/trip-meals.mjs';
import {restaurantBreakCandidate} from '../public/restaurant-search.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMealSources,getMealPreparationContext} from '../public/meal-source-preparation.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createRestaurantProvider,RESTAURANT_SOURCE} from '../server/restaurants.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
const CLOCK=Date.parse('2026-10-03T08:00:00Z'),clone=structuredClone,iso=value=>new Date(value).toISOString();
const distance=points=>Math.round(points.slice(1).reduce((sum,point,index)=>sum+angle(vector(points[index]),vector(point))*R,0));
function setup({hours=13,days=null,meal=false,breakMinutes=30,outcomes=[],corridorOutcomes=[]}={}){
 let clock=CLOCK,wall=0,listingCalls=0,searchCalls=0;const waits=[];
 const point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48.85]}),origin=point('Origin',2.3),destination=point('Destination',3),stop={id:'selected-meal',point:point('Booked meal',2.4),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:'+33123456789',sourceUrl:'https://example.com/restaurant'},stops=meal?[stop]:[];
 if(days!==null)for(let index=1;index<days;index++)stops.push({id:`dated-night-${index}`,point:point(`Confirmed hotel ${index}`,2.3+.7*index/days),kind:'stay',reservation:'confirmed',checkin:`2026-10-${String(2+index).padStart(2,'0')}`,checkout:`2026-10-${String(3+index).padStart(2,'0')}`,party:{adults:2,children:0,rooms:1},phone:'+33123456789',sourceUrl:'https://example.com/hotel'});
 const points=[origin,...stops.map(row=>row.point),destination],durations=days===2?[4*3600,4*3600]:[hours*3600];
 const steps=durations.flatMap((duration,index)=>[{legIndex:index,stepIndex:0,durationSeconds:duration,distanceMeters:distance([points[index].coordinates,points[index+1].coordinates]),geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}]);
 const road={id:'meal-test-road',durationSeconds:durations.reduce((sum,value)=>sum+value,0),distanceMeters:steps.reduce((sum,row)=>sum+row.distanceMeters,0),legs:durations.map((duration,index)=>({durationSeconds:duration,distanceMeters:steps[index*2].distanceMeters})),geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},guidance:{status:'ready',steps}};
 const result={status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(CLOCK),origin,destination,waypoints:stops.map(row=>row.point),routes:[road]},snapshot={historical:false,origin,destination,stops,selectedRouteId:road.id,result:{...result,quoteToken:'r'.repeat(32),quoteExpiresAt:iso(CLOCK+900000)}};
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:stops.map(row=>({stopId:row.id,breakMinutes:row.kind==='stay'?null:breakMinutes,activitySeconds:row.kind==='stay'?1800:0,nextDepartureLocal:row.kind==='stay'?`${row.checkout}T08:00`:null}))},mealPreferences=defaultMealPreferences(),meals=meal?{version:1,meals:[{stopId:stop.id,point:clone(stop.point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]}:emptyTripMeals();
 const input={snapshot,schedule,departureDate:'2026-10-03',mealPreferences,foodPreferences:['vegan'],meals,radiusMeters:2000};
 const delegate=createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,init)=>{const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(init.body).get('data'));return Response.json({elements:[{type:'node',id:501,lat:Number(match[1]),lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY Listed cafe',phone:'+33123456789'}}]});}});
 const provider={capabilities:()=>delegate.capabilities(),query:async request=>{const outcome=outcomes[listingCalls++]??'ready';if(outcome==='throw')throw new Error('private provider error');if(!['ready','no-data'].includes(outcome))return {status:outcome,dataMode:'reported-places',source:RESTAURANT_SOURCE,candidates:[],coverage:'limited',truncated:false,fromCache:false,osmBaseAt:null,fetchedAt:null};const row=await delegate.query(request);return outcome==='no-data'?{...row,status:'no-data',candidates:[]}:row;}};
 const entry={request:{origin,destination,waypoints:stops.map(row=>row.point)},routes:[road],result,expiresAt:CLOCK+900000},mealService=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:()=>entry}),corridor=createMealCorridorService({mealService,provider,now:()=>clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{clock+=ms;wall+=ms;}});
 const options={now:()=>clock,wait:async(ms,signal)=>{assert.equal(signal?.aborted??false,false);waits.push(ms);clock+=ms;wall+=ms;},searchCorridor:async(request,options)=>{const outcome=corridorOutcomes[searchCalls++]??'ready';if(outcome!=='ready')return {status:outcome};return corridor.search(request,options);}};
 return {input,options,road,waits,entry,mealService,corridor,get searchCalls(){return searchCalls;},get listingCalls(){return listingCalls;},get clock(){return clock;},set clock(value){clock=value;}};
}

test('ordinary noon hotel arrival discovers lunch and dinner around the exact hotel without car waypoints',async()=>{
 const state=setup({days:2}),before=clone(state.input),preview=getMealPreparationContext(state.input,{now:CLOCK});
 assert.equal(preview.queryCount,2);assert.deepEqual(preview.windows.map(row=>row.window.id),['2026-10-03:lunch','2026-10-03:dinner']);
 const batch=await prepareMealSources(state.input,state.options);
 assert.equal(batch.status,'ready');assert.equal(state.listingCalls,2);
 assert.ok(batch.windows.every(row=>row.areas.length===1&&row.areas[0].planningBasis==='hotel-stay-proximity'&&row.areas[0].hostStopId==='dated-night-1'));
 assert.deepEqual(state.input,before);assert.equal(batch.expiry,CLOCK+900000);assert.ok(batch.windows.every(row=>row.candidates[0].openingStatus==='unknown'));
});

test('genuine batched private area/listing binds exact restaurant and host to the original principal horizon',async()=>{
 const state=setup({days:2}),operations=createPlanningOperations({now:()=>state.clock,monotonicNow:()=>0});
 const begin=principal=>operations.acquire(operations.begin({root:{quoteToken:'r'.repeat(32),routeId:state.road.id},binding:{}},principal,{request:state.entry.request,expiresAt:CLOCK+900000}).token,principal);
 const handle=begin('owner-a');
 try{
  const batch=await prepareMealSources(state.input,{...state.options,searchBatch:(request,options)=>state.corridor.batch(request,{...options,allowance:handle,principal:'owner-a'})});
  const host=state.input.snapshot.stops[0],events=batch.windows.map((row,index)=>{const candidate=row.candidates[0],area=row.areas[0];return {id:'private-dining-'+index,point:restaurantBreakCandidate(candidate).point,intent:{meal:area.meal,localDate:area.localDate,timeZone:area.timeZone,start:area.meal==='lunch'?'12:00':'19:00',end:area.meal==='lunch'?'14:00':'21:00',minimumMinutes:30},mealStartLocal:area.localDate+'T'+(area.meal==='lunch'?'12:40':'19:00'),outboundMinutes:10,returnMinutes:10,accessBasis:'traveller-reviewed-walk',source:{areaToken:area.token,venueId:candidate.id,providerIdentity:JSON.stringify([candidate.osm.type,candidate.osm.id])}};});
  const meals=addStayDining(emptyTripMeals(),[host],host.id,{restStartLocal:host.checkin+'T20:00',restMinutes:480,events});
  const qualified=state.mealService.qualifyStayDining(handle,meals,[host]);assert.deepEqual(qualified.meals,meals);assert.equal(qualified.expiresAt,iso(CLOCK+900000));
  assert.throws(()=>state.mealService.qualifyStayDining(begin('owner-b'),meals,[host]));
  for(const mutate of [value=>value.stayDining[0].events[0].point.label='Other entrance',value=>value.stayDining[0].events[0].source.venueId='osm-node-999',value=>value.stayDining[0].events[0].source.areaToken='x'.repeat(32),value=>value.stayDining[0].events[0].intent.start='12:01']){const forged=clone(meals);mutate(forged);assert.throws(()=>state.mealService.qualifyStayDining(handle,forged,[host]));}
  const count=state.listingCalls;state.clock=CLOCK+900000;assert.throws(()=>state.mealService.qualifyStayDining(handle,meals,[host]));assert.equal(state.listingCalls,count);
 }finally{operations.dispose();}
});

import {createLiveTripServices} from '../server/live-trip.mjs';
import {mealRoadContext} from '../public/meal-road-search.mjs';
test('private retained-hotel dining preflight rejects impossible declarations before actual supplier discovery',async()=>{
 const state=setup({days:2}),host=state.input.snapshot.stops[0],preview=getMealPreparationContext(state.input,{now:CLOCK}),declaration={hostStopId:host.id,hostPoint:clone(host.point),checkin:host.checkin,checkout:host.checkout,restStartLocal:host.checkin+'T20:00',restMinutes:480,events:preview.windows.map(row=>({windowId:row.window.id,mealStartLocal:row.window.localDate+'T'+(row.window.meal==='lunch'?'12:40':'19:00'),outboundMinutes:10,returnMinutes:10}))};
 let paid=0;const delegate=createRestaurantProvider({env:{},lanes:{},now:()=>CLOCK,fetchImpl:async()=>{paid++;return Response.json({elements:[{type:'count',id:0,tags:{nodes:'0',ways:'0',relations:'0',total:'0'}}]});}}),api=createLiveTripServices({env:{},now:()=>CLOCK,restaurants:delegate}),registered=api.register(state.entry.result,state.entry.request);
 state.input.snapshot.result=registered;state.input.snapshot.selectedRouteId=registered.routes[0].id;
 const base=mealRoadContext(state.input.snapshot,{departureDate:state.input.departureDate,schedule:state.input.schedule,mealPreferences:state.input.mealPreferences,foodPreferences:state.input.foodPreferences,now:CLOCK}).requestBase,body={...base,meals:emptyTripMeals(),radiusMeters:2000};
 const binding={settings:{departureDate:state.input.departureDate,vehicle:{kind:'petrol'},party:host.party,preferences:{foodPreferences:state.input.foodPreferences}},schedule:state.input.schedule,originalStops:state.input.snapshot.stops,mealsPolicy:state.input.mealPreferences,options:{generate:true,meals:true,tripMeals:emptyTripMeals(),stayDiningDeclarations:[declaration]}};
 const withHandle=async(raw,run)=>{const ops=createPlanningOperations({now:()=>CLOCK,monotonicNow:()=>0});try{const issued=ops.begin({root:{quoteToken:registered.quoteToken,routeId:registered.routes[0].id},binding:raw},'dining-owner',{request:state.entry.request,expiresAt:CLOCK+900000}),handle=ops.acquire(issued.token,'dining-owner');return await run(handle);}finally{ops.dispose();}};
 for(const mutate of [value=>value.options.stayDiningDeclarations=[],value=>value.options.stayDiningDeclarations[0].restStartLocal=host.checkin+'T19:00',value=>value.options.stayDiningDeclarations[0].events[0].mealStartLocal=host.checkin+'T14:00',value=>value.options.stayDiningDeclarations[0].events[0].outboundMinutes=180,value=>value.options.stayDiningDeclarations[0].hostPoint.coordinates[0]+=.1,value=>value.options.stayDiningDeclarations[0].events[0].mealStartLocal='2026-03-29T02:30',value=>value.options.stayDiningDeclarations[0].events[0].returnMinutes=null]){const forged=clone(binding);mutate(forged);await assert.rejects(withHandle(forged,async handle=>{api.assertPlanningRequest(handle,'/api/meal-corridor/batch',body);return api.mealCorridorBatch(body,{allowance:handle,principal:'dining-owner'});}),error=>error.code==='PLANNING_OPERATION');assert.equal(paid,0);}
 await withHandle(binding,async handle=>{api.assertPlanningRequest(handle,'/api/meal-corridor/batch',body);const result=await api.mealCorridorBatch(body,{allowance:handle,principal:'dining-owner'});assert.equal(result.status,'no-data');});assert.equal(paid,1);
});

import {createApp} from '../server/app.mjs';
test('ordinary no-hotel10:30 trip accepts an absent waypoint list before bounded actual HTTP meal discovery',async t=>{
 const state=setup({hours:5});state.input.schedule.departureTime='10:30';let paid=0;
 const provider=createRestaurantProvider({env:{},lanes:{},now:()=>CLOCK,fetchImpl:async(_url,init)=>{paid++;const query=new URLSearchParams(init.body).get('data'),samples=[...query.matchAll(/around:\d+,([^,]+),([^)]+)/g)];return Response.json({elements:samples.map(()=>({type:'count',id:0,tags:{nodes:'0',ways:'0',relations:'0',total:'0'}}))});}}),live=createLiveTripServices({env:{},now:()=>CLOCK,restaurants:provider}),request={origin:state.entry.request.origin,destination:state.entry.request.destination},registered=live.register(state.entry.result,request);
 state.input.snapshot.result=registered;state.input.snapshot.selectedRouteId=registered.routes[0].id;
 const raw={...mealRoadContext(state.input.snapshot,{departureDate:state.input.departureDate,schedule:state.input.schedule,mealPreferences:state.input.mealPreferences,foodPreferences:state.input.foodPreferences,now:CLOCK}).requestBase,meals:emptyTripMeals(),radiusMeters:2000};
 const server=createApp({env:{},now:()=>CLOCK,liveServices:live,geographyProvider:{capabilities:()=>({}),route:async()=>{throw Error('Unexpected route');},geocode:async()=>{throw Error('Unexpected geocode');}}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const base='http://127.0.0.1:'+server.address().port,post=async(path,input,token)=>{const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'X-Miloroute-Planning-Operation':token}:{})},body:JSON.stringify(input)});return {status:response.status,body:await response.json()};};
 const binding={settings:{departureDate:state.input.departureDate,vehicle:{kind:'petrol'},preferences:{foodPreferences:state.input.foodPreferences}},schedule:state.input.schedule,originalStops:[],mealsPolicy:state.input.mealPreferences,options:{generate:true,meals:true,tripMeals:emptyTripMeals(),stayDiningDeclarations:[]}},operation=await post('/api/planning-operations',{root:{quoteToken:registered.quoteToken,routeId:registered.routes[0].id},binding});assert.equal(operation.status,200);
 const forged=clone(raw);forged.context.stops=[{id:'copied-hotel',point:{label:'Copied point',coordinates:[2.4,48.85]},kind:'stay',reservation:'planned',checkin:'2026-10-03',checkout:'2026-10-04',party:{adults:2,children:0,rooms:1},phone:null,sourceUrl:null}];assert.equal((await post('/api/meal-corridor/batch',forged,operation.body.token)).status,400);assert.equal(paid,0);
 const result=await post('/api/meal-corridor/batch',raw,operation.body.token);assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(result.body.status,'no-data');assert.deepEqual(result.body.windowIds,['2026-10-03:lunch']);assert.equal(result.body.counts.areas,3);assert.equal(paid,1);
});
