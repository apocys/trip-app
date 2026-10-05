import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMealSources,getMealPreparationContext} from '../public/meal-source-preparation.mjs';
import {prepareEasyTripDrafts,bindEasyTripAssessment} from '../public/easy-trip-drafts.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {captureItineraryPlan,itineraryPlanForApply} from '../public/itinerary-comparison-ui.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

const CLOCK=Date.parse('2026-10-03T08:00:00Z'),iso=value=>new Date(value).toISOString();
const distance=(a,b)=>Math.round(angle(vector(a),vector(b))*R);
// Preserve six default meal windows and18road samples for budget exhaustion.
//10h driving legs arrive after dinner; genuine hotel-dining fixtures stay separate.
function trip(offset=0){
 const point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x+offset,48.85]}),origin=point('Origin',2.3),destination=point('Destination',3),party={adults:2,children:0,rooms:1};
 const stops=[1,2].map(index=>({id:'dated-night-'+index,point:point('Confirmed hotel '+index,2.3+.7*index/3),kind:'stay',reservation:'confirmed',checkin:`2026-10-0${2+index}`,checkout:`2026-10-0${3+index}`,party,phone:'+33123456789',sourceUrl:'https://example.com/hotel'}));
 const points=[origin,...stops.map(row=>row.point),destination],legs=points.slice(1).map((point,index)=>({distanceMeters:distance(points[index].coordinates,point.coordinates),durationSeconds:10*3600}));
 const steps=legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}]);
 const road={id:'multi-day-budget-road',durationSeconds:30*3600,distanceMeters:legs.reduce((sum,row)=>sum+row.distanceMeters,0),legs,geometry:{type:'LineString',coordinates:points.map(row=>row.coordinates)},guidance:{status:'ready',steps}};
 const result={status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(CLOCK),origin,destination,waypoints:stops.map(row=>row.point),routes:[road]},snapshot={historical:false,origin,destination,stops,selectedRouteId:road.id,result:{...result,quoteToken:(offset?'s':'r').repeat(32),quoteExpiresAt:iso(CLOCK+900000)}};
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'11:00',stops:stops.map(row=>({stopId:row.id,breakMinutes:null,nextDepartureLocal:row.checkout+'T11:00'}))};
 return {input:{snapshot,schedule,departureDate:'2026-10-03',mealPreferences:defaultMealPreferences(),foodPreferences:['vegan'],meals:emptyTripMeals(),radiusMeters:2000},entry:{request:{origin,destination,waypoints:stops.map(row=>row.point)},routes:[road],result,expiresAt:CLOCK+900000}};
}
function fixture({dailyRequestLimit=4,dailyByteLimit=5000000}={}){
 let clock=CLOCK,wall=0;const dispatches=[],replies=[],lanes={},trips=[trip(),trip(.02)],entries=new Map(trips.map(row=>[row.input.snapshot.result.quoteToken,row.entry]));
 const wait=async milliseconds=>{clock+=milliseconds;wall+=milliseconds;};
 const provider=createRestaurantProvider({env:{},lanes,now:()=>clock,dailyRequestLimit,dailyByteLimit,fetchImpl:async(_url,init)=>{
  const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(init.body).get('data'));assert.ok(match);dispatches.push([Number(match[2]),Number(match[1])]);
  return Response.json({elements:[{type:'node',id:dispatches.length,lat:Number(match[1]),lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY Budget cafe',phone:'+33123456789'}}]});
 }});
 const mealService=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:request=>entries.get(request.quoteToken)}),corridor=createMealCorridorService({mealService,provider,now:()=>clock,wallNow:()=>wall,wait,lane:{active:false}});
 const searchCorridor=async(request,options)=>{const reply=await corridor.search(request,options);replies.push(structuredClone(reply));return reply;};
 return {trips,provider,lanes,dispatches,replies,options:{now:()=>clock,wait,searchCorridor},get clock(){return clock;}};
}
function corridorRequest(input,windowId){
 return {quoteToken:input.snapshot.result.quoteToken,routeId:input.snapshot.selectedRouteId,windowId,context:{departureDate:input.departureDate,schedule:input.schedule,stops:input.snapshot.stops,mealPreferences:input.mealPreferences},radiusMeters:input.radiusMeters};
}
async function rejectIncomplete(state,batch){
 const mealInput=state.trips[0].input,{snapshot,schedule,departureDate}=mealInput,party={adults:2,children:0,rooms:1};let routeCalls=0;
 const energyDraft={joint:false,capacity:'55',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'',priorDaily:'',minimumBreak:'',minimumOvernight:'',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:snapshot.stops.map(stop=>({id:stop.id,pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind}))};
 const current={mode:'roads-stays',snapshot,schedule,settings:{party,vehicle:{kind:'petrol'},departureDate,preferences:{foodPreferences:['vegan'],maxDailyDrivingHours:9,maxContinuousDrivingMinutes:120,totalBudgetCents:20000}},energyDraft,sourceExpiry:CLOCK+900000,staySelections:{},expenses:{version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:null,parkingCents:200,otherCents:null},journey:{road:{quoteToken:snapshot.result.quoteToken,routeId:snapshot.selectedRouteId},context:{departureDate,schedule,party,stops:snapshot.stops,totalBudgetCents:20000}}};
 const input={current,mealInput,areas:{roadIdentity:liveHotelRoadContext(snapshot,{now:state.clock}).identity,expiry:CLOCK+900000,anchors:[]}},prepared={stays:null,energy:null,meals:batch,guests:null,expiry:batch.expiry};
 await assert.rejects(prepareEasyTripDrafts(input,prepared,{now:()=>state.clock,route:async()=>{routeCalls++;throw new Error('Unexpected road dispatch');}}),error=>error.message==='meal-coverage');
 assert.equal(routeCalls,0);
 // An incomplete source collection has neither a reviewed draft nor private
 // assessment authority and cannot enter the public Apply materializer.
 assert.throws(()=>bindEasyTripAssessment(batch,batch,{now:state.clock}),TypeError);
 const keptBase=captureItineraryPlan(current,{},[],{id:'kept-base',now:state.clock});
 assert.throws(()=>itineraryPlanForApply(keptBase,batch,[keptBase],{now:state.clock}),TypeError);
}

test('actual daily restaurant request exhaustion makes the six-window collector incomplete and prevents drafts/Apply',async()=>{
 const state=fixture(),preview=getMealPreparationContext(state.trips[0].input,{now:CLOCK});assert.equal(preview.queryCount,6);
 const batch=await prepareMealSources(state.trips[0].input,state.options);
 assert.equal(state.replies.length,6);assert.equal(state.dispatches.length,4);assert.equal(state.lanes.requests,4);assert.equal(state.lanes.bytes,4*131072);
 assert.equal(state.replies[0].status,'ready');assert.equal(state.replies[1].status,'partial');assert.ok(state.replies.slice(2).every(row=>row.status==='budget-exhausted'));
 assert.ok(state.replies[1].results.some(row=>row.status==='budget-exhausted'));assert.equal(batch.status,'incomplete');assert.equal(batch.queryCount,6);assert.equal(batch.expiry,CLOCK+900000);
 assert.equal(state.provider.capabilities().maxDailyRequests,4);assert.equal(state.provider.capabilities().processLocalLimits,true);
 await rejectIncomplete(state,batch);assert.equal(state.dispatches.length,4);
});

test('actual daily response-byte reservation exhaustion also forbids a partial recommendation',async()=>{
 const state=fixture({dailyRequestLimit:40,dailyByteLimit:2*131072}),batch=await prepareMealSources(state.trips[0].input,state.options);
 assert.equal(state.provider.capabilities().maxDailyRequests,40);assert.equal(state.dispatches.length,2);assert.equal(state.lanes.requests,2);assert.equal(state.lanes.bytes,2*131072);
 assert.equal(state.replies[0].status,'partial');assert.ok(state.replies.slice(1).every(row=>row.status==='budget-exhausted'));assert.equal(batch.status,'incomplete');assert.equal(batch.queryCount,6);
 await rejectIncomplete(state,batch);assert.equal(state.dispatches.length,2);
});

test('exact cached private areas survive exhaustion without renewing source life; rerouted areas do not assume a cache hit',async()=>{
 const state=fixture({dailyRequestLimit:3}),preview=getMealPreparationContext(state.trips[0].input,{now:CLOCK}),request=corridorRequest(state.trips[0].input,preview.windows[0].window.id);
 const original=await state.options.searchCorridor(request);assert.equal(original.status,'ready');assert.equal(state.dispatches.length,3);assert.ok(original.results.every(row=>row.fromCache===false));
 const cached=await state.options.searchCorridor(request);assert.equal(cached.status,'ready');assert.equal(state.dispatches.length,3);assert.ok(cached.results.every(row=>row.fromCache===true));assert.equal(cached.expiresAt,original.expiresAt);assert.deepEqual(cached.results.map(row=>row.fetchedAt),original.results.map(row=>row.fetchedAt));
 const rerouted=getMealPreparationContext(state.trips[1].input,{now:state.clock}),changed=await state.options.searchCorridor(corridorRequest(state.trips[1].input,rerouted.windows[0].window.id));
 assert.equal(changed.status,'budget-exhausted');assert.equal(changed.completed,false);assert.equal(changed.results[0].fromCache,false);assert.equal(state.dispatches.length,3);assert.equal(state.lanes.requests,3);
 const batch=await prepareMealSources(state.trips[0].input,state.options);assert.equal(batch.status,'incomplete');assert.equal(state.dispatches.length,3);await rejectIncomplete(state,batch);
});
