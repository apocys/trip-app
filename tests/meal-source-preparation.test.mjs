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
 const points=[origin,...stops.map(row=>row.point),destination],durations=days===null?(meal?[7200,hours*3600-7200]:[hours*3600]):meal?[7200,7*3600,...Array(days-1).fill(9*3600)]:Array(days).fill(9*3600);
 const steps=durations.flatMap((duration,index)=>[{legIndex:index,stepIndex:0,durationSeconds:duration,distanceMeters:distance([points[index].coordinates,points[index+1].coordinates]),geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}]);
 const road={id:'meal-test-road',durationSeconds:durations.reduce((sum,value)=>sum+value,0),distanceMeters:steps.reduce((sum,row)=>sum+row.distanceMeters,0),legs:durations.map((duration,index)=>({durationSeconds:duration,distanceMeters:steps[index*2].distanceMeters})),geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},guidance:{status:'ready',steps}};
 const result={status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(CLOCK),origin,destination,waypoints:stops.map(row=>row.point),routes:[road]},snapshot={historical:false,origin,destination,stops,selectedRouteId:road.id,result:{...result,quoteToken:'r'.repeat(32),quoteExpiresAt:iso(CLOCK+900000)}};
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'11:00',stops:stops.map(row=>({stopId:row.id,breakMinutes:row.kind==='stay'?null:breakMinutes,nextDepartureLocal:row.kind==='stay'?`${row.checkout}T11:00`:null}))},mealPreferences=defaultMealPreferences(),meals=meal?{version:1,meals:[{stopId:stop.id,point:clone(stop.point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]}:emptyTripMeals();
 const input={snapshot,schedule,departureDate:'2026-10-03',mealPreferences,foodPreferences:['vegan'],meals,radiusMeters:2000};
 const delegate=createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,init)=>{const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(init.body).get('data'));return Response.json({elements:[{type:'node',id:501,lat:Number(match[1]),lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY Listed cafe',phone:'+33123456789'}}]});}});
 const provider={capabilities:()=>delegate.capabilities(),query:async request=>{const outcome=outcomes[listingCalls++]??'ready';if(outcome==='throw')throw new Error('private provider error');if(!['ready','no-data'].includes(outcome))return {status:outcome,dataMode:'reported-places',source:RESTAURANT_SOURCE,candidates:[],coverage:'limited',truncated:false,fromCache:false,osmBaseAt:null,fetchedAt:null};const row=await delegate.query(request);return outcome==='no-data'?{...row,status:'no-data',candidates:[]}:row;}};
 const entry={request:{origin,destination,waypoints:stops.map(row=>row.point)},routes:[road],result,expiresAt:CLOCK+900000},mealService=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:()=>entry}),corridor=createMealCorridorService({mealService,provider,now:()=>clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{clock+=ms;wall+=ms;}});
 const options={now:()=>clock,wait:async(ms,signal)=>{assert.equal(signal?.aborted??false,false);waits.push(ms);clock+=ms;wall+=ms;},searchCorridor:async(request,options)=>{const outcome=corridorOutcomes[searchCalls++]??'ready';if(outcome!=='ready')return {status:outcome};return corridor.search(request,options);}};
 return {input,options,road,waits,get searchCalls(){return searchCalls;},get listingCalls(){return listingCalls;},get clock(){return clock;},set clock(value){clock=value;}};
}
test('side-effect-free preview enumerates actual two windows and preserves explicit2km radius and food identity',()=>{
 const state=setup(),before=clone(state.input),context=getMealPreparationContext(state.input,{now:CLOCK});
 assert.equal(context.status,'supported');assert.equal(context.queryCount,2);assert.equal(context.radiusMeters,2000);assert.deepEqual(context.windows.map(row=>row.window.id),['2026-10-03:lunch','2026-10-03:dinner']);assert.equal(state.searchCalls,0);assert.equal(state.listingCalls,0);assert.deepEqual(state.input,before);
 const other=clone(state.input);other.foodPreferences=['halal'];assert.notEqual(getMealPreparationContext(other,{now:CLOCK}).contextIdentity,context.contextIdentity);
});
test('two sequential private meal corridors retain every source group and duplicate venue candidate without selection',async()=>{
 const state=setup(),before=clone(state.input),requests=[];let active=0;
 const batch=await prepareMealSources(state.input,{...state.options,searchCorridor:async(request,options)=>{assert.equal(active++,0);requests.push(clone(request));const result=await state.options.searchCorridor(request,options);active--;return result;}});
 assert.equal(batch.status,'ready',JSON.stringify(batch.windows.map(row=>({status:row.status,issues:row.issues,sources:row.sources.map(source=>source.status)}))));assert.deepEqual(state.waits,[2000]);assert.equal(batch.coverage,'limited');assert.equal(batch.observations.length,2);assert.equal(batch.candidateCount,6);assert.equal(state.listingCalls,6);assert.deepEqual(requests.map(row=>row.windowId),['2026-10-03:lunch','2026-10-03:dinner']);assert.ok(requests.every(row=>row.radiusMeters===2000));assert.deepEqual(batch.windows.map(row=>row.sources.length),[3,3]);assert.ok(batch.windows.every(row=>row.candidates.length===3));assert.equal(new Set(batch.windows.flatMap(row=>row.candidates.map(candidate=>candidate.id))).size,1);assert.deepEqual(state.input,before);assert.ok(batch.windows.flatMap(row=>row.candidates).every(candidate=>candidate.rating===null&&candidate.costCents===null&&candidate.openingStatus==='unknown'&&candidate.dietarySuitability==='unknown'));
 batch.windows[0].candidates[0].name='Changed';assert.deepEqual(state.input,before);
});
test('packed and skipped modes and trips outside meal windows make no restaurant requests',async()=>{
 for(const mode of ['packed','skip']){const state=setup();state.input.mealPreferences.lunch.mode=mode;state.input.mealPreferences.dinner.mode=mode;assert.equal(getMealPreparationContext(state.input,{now:CLOCK}).status,'no-meals');const batch=await prepareMealSources(state.input,state.options);assert.equal(batch.status,'ready');assert.equal(batch.queryCount,0);assert.equal(state.searchCalls,0);}
 const state=setup({hours:1});state.input.schedule.departureTime='07:00';assert.equal(getMealPreparationContext(state.input,{now:CLOCK}).status,'no-meals');assert.equal((await prepareMealSources(state.input,state.options)).status,'ready');assert.equal(state.searchCalls,0);
});
test('unknown or invalid clocks, preferences and guidance remain explicit without inventing future positions',async()=>{
 for(const mutate of [input=>input.schedule.departureTime=null,input=>input.schedule.departureTime='25:00',input=>input.mealPreferences.minimumMinutes=0,input=>delete input.snapshot.result.routes[0].guidance]){
  const state=setup();mutate(state.input);const preview=getMealPreparationContext(state.input,{now:CLOCK});assert.ok(['timing-needed','invalid'].includes(preview.status));const batch=await prepareMealSources(state.input,state.options);assert.equal(batch.status,'incomplete');assert.equal(state.searchCalls,0);
 }
 const state=setup();state.input.departureDate='2026-10-25';state.input.schedule.departureTime='02:30';const batch=await prepareMealSources(state.input,state.options);assert.equal(batch.status,'incomplete');assert.equal(state.searchCalls,0);
});
test('exact selected confirmed meal intent suppresses discovery even outside or shorter than its window',async()=>{
 for(const breakMinutes of [30,10,null]){
  const state=setup({meal:true,breakMinutes}),before=clone(state.input.meals);const preview=getMealPreparationContext(state.input,{now:CLOCK});assert.equal(preview.windows[0].status,'fulfilled');assert.deepEqual(preview.windows[0].existingMeals[0].intent,before.meals[0].intent);
  const batch=await prepareMealSources(state.input,state.options);assert.ok(batch.observations.every(row=>row.windowId!=='2026-10-03:lunch'));assert.deepEqual(batch.meals,before);assert.equal(batch.existingNeedsReview,breakMinutes!==30);if(breakMinutes!==30)assert.equal(batch.status,'incomplete');assert.deepEqual(state.input.meals,before);
 }
 const state=setup({meal:true});state.input.schedule.departureTime='14:00';const batch=await prepareMealSources(state.input,state.options);assert.equal(batch.existingNeedsReview,true);assert.ok(batch.observations.every(row=>row.windowId!=='2026-10-03:lunch'));assert.deepEqual(batch.meals,state.input.meals);
});
test('excess supported windows remain unsearched and force incomplete bounded coverage',async()=>{
 const state=setup({days:4}),preview=getMealPreparationContext(state.input,{now:CLOCK});assert.equal(preview.queryCount,6);assert.ok(preview.windows.filter(row=>row.status==='not-searched').length>=1);
 const batch=await prepareMealSources(state.input,state.options);assert.equal(state.searchCalls,6);assert.equal(batch.status,'incomplete');assert.ok(batch.windows.some(row=>row.issues.includes('window-limit')));
});
test('partial and empty provider sources preserve exact evidence with explicit unknown coverage',async()=>{
 const partial=setup({outcomes:['ready','busy','no-data']}),batch=await prepareMealSources(partial.input,partial.options);assert.equal(batch.status,'incomplete');assert.equal(batch.observations.length,2);assert.deepEqual(batch.windows[0].sources.map(row=>row.status),['ready','busy','no-data']);assert.ok(batch.windows[0].issues.includes('partial'));
 const empty=setup({outcomes:Array(6).fill('no-data')}),none=await prepareMealSources(empty.input,empty.options);assert.equal(none.status,'incomplete');assert.equal(none.candidateCount,0);assert.ok(none.windows.every(row=>row.issues.includes('no-data')));
});
test('raw input or host guard changes, abort and any source expiry revoke prior observations',async()=>{
 for(const mutate of [state=>state.input.foodPreferences=['halal'],state=>state.input.mealPreferences.minimumMinutes=45,state=>state.input.schedule.departureTime='12:00',state=>state.input.meals={version:1,meals:[]},state=>state.clock=CLOCK+900000]){
  const state=setup({meal:true});let count=0;await assert.rejects(prepareMealSources(state.input,{...state.options,searchCorridor:async(request,options)=>{const result=await state.options.searchCorridor(request,options);if(++count===1)mutate(state);return result;}}),TypeError);
 }
 const state=setup(),controller=new AbortController();await assert.rejects(prepareMealSources(state.input,{...state.options,signal:controller.signal,searchCorridor:async(request,options)=>{const result=await state.options.searchCorridor(request,options);controller.abort();return result;}}),error=>error.message==='cancelled');
 const host=setup();let fresh=true;await assert.rejects(prepareMealSources(host.input,{...host.options,isCurrent:()=>fresh,searchCorridor:async(request,options)=>{const result=await host.options.searchCorridor(request,options);fresh=false;return result;}}),error=>error.message==='changed');
});
test('forged corridor source clocks completeness and candidate facts are never published as valid observations',async()=>{
 for(const mutate of [reply=>reply.coverage='complete',reply=>reply.context.departureDate='2026-10-04',reply=>reply.results[0].candidates[0].rating=5,reply=>reply.results[0].candidates[0].costCents=0,reply=>reply.areas[0].point.coordinates[0]=0]){
  const state=setup(),batch=await prepareMealSources(state.input,{...state.options,searchCorridor:async(request,options)=>{const reply=await state.options.searchCorridor(request,options);mutate(reply);return reply;}});assert.equal(batch.status,'incomplete');assert.equal(batch.observations.length,0);assert.equal(batch.candidateCount,0);assert.ok(batch.windows.every(row=>row.issues.includes('source')));
 }
});

test('between-corridor pacing guards expiry, cancellation and changes before publishing prior work',async()=>{
 for(const cause of ['expired','cancelled','changed']){
  const state=setup(),controller=new AbortController();let current=true;
  await assert.rejects(prepareMealSources(state.input,{...state.options,signal:controller.signal,isCurrent:()=>current,wait:async()=>{
   assert.equal(state.searchCalls,1);
   if(cause==='expired')state.clock=CLOCK+900000;
   if(cause==='cancelled')controller.abort();
   if(cause==='changed')current=false;
  }}),error=>error.message===cause);
  assert.equal(state.searchCalls,1);
 }
 const state=setup(),controller=new AbortController();
 await assert.rejects(prepareMealSources(state.input,{...state.options,wait:undefined,signal:controller.signal,onProgress:()=>{setTimeout(()=>controller.abort(),5);}}),error=>error.message==='cancelled');
 assert.equal(state.searchCalls,1);
});

test('shortest accepted restaurant source expires during pacing and revokes the complete batch',async()=>{
 const state=setup();
 await assert.rejects(prepareMealSources(state.input,{...state.options,searchCorridor:async(request,options)=>{
  const reply=await state.options.searchCorridor(request,options),deadline=iso(state.clock+1000);
  reply.results[0].expiresAt=deadline;reply.expiresAt=deadline;return reply;
 }}),error=>error.message==='expired');
 assert.equal(state.searchCalls,1);assert.deepEqual(state.waits,[2000]);
});

test('source-blocked and invalid explicit search inputs cannot produce readiness or provider requests',async()=>{
 const offline=setup();assert.equal(getMealPreparationContext(offline.input,{now:CLOCK,online:false}).reason,'offline');
 for(const mutate of [input=>input.snapshot.historical=true,input=>input.snapshot.result.quoteExpiresAt=iso(CLOCK),input=>input.snapshot.selectedRouteId='absent']){
  const state=setup();mutate(state.input);assert.equal(getMealPreparationContext(state.input,{now:CLOCK}).status,'blocked');await assert.rejects(prepareMealSources(state.input,state.options));assert.equal(state.searchCalls,0);
 }
 for(const mutate of [input=>input.radiusMeters=3000,input=>input.foodPreferences=[{}]]){
  const state=setup();mutate(state.input);const result=await prepareMealSources(state.input,state.options);assert.equal(result.status,'incomplete');assert.equal(result.previewStatus,'invalid');assert.equal(state.searchCalls,0);assert.equal(result.expiry,CLOCK+900000);
 }
});

test('failed sources remain explicit incomplete and never supply invented observations or candidate facts',async()=>{
 for(const status of ['disabled','budget-exhausted','busy','throw']){
  const state=setup({outcomes:Array(6).fill(status)}),batch=await prepareMealSources(state.input,state.options);
  assert.equal(batch.status,'incomplete');assert.equal(batch.observations.length,0);assert.equal(batch.candidateCount,0);assert.ok(batch.windows.every(row=>row.issues.length));assert.equal(state.searchCalls,2);
 }
});

test('actual three-day private road with dated overnight departures searches six real windows sequentially',async()=>{
 const state=setup({days:3}),before=clone(state.input),preview=getMealPreparationContext(state.input,{now:CLOCK}),expected=['2026-10-03:lunch','2026-10-03:dinner','2026-10-04:lunch','2026-10-04:dinner','2026-10-05:lunch','2026-10-05:dinner'];assert.equal(preview.agendaStatus,'estimated');assert.equal(preview.queryCount,6);assert.deepEqual(preview.windows.map(row=>row.window.id),expected);assert.ok(preview.windows.every(row=>row.willQuery&&row.status==='supported'));assert.equal(state.searchCalls,0);
 const requests=[],progress=[];let active=0;const batch=await prepareMealSources(state.input,{...state.options,onProgress:value=>progress.push(clone(value)),searchCorridor:async(request,options)=>{assert.equal(active++,0);requests.push(clone(request));const reply=await state.options.searchCorridor(request,options);active--;return reply;}});assert.equal(batch.status,'ready');assert.equal(batch.coverage,'limited');assert.equal(state.searchCalls,6);assert.equal(batch.observations.length,6);assert.deepEqual(requests.map(row=>row.windowId),expected);assert.deepEqual(state.waits,Array(5).fill(2000));assert.deepEqual(progress,Array.from({length:6},(_,index)=>({completed:index+1,total:6})));assert.equal(batch.expiry,CLOCK+900000);assert.ok(batch.windows.every(row=>row.sources.length>=1&&row.sources.length<=3&&row.sources.every(source=>source.status==='ready')));assert.equal(state.listingCalls,batch.windows.reduce((sum,row)=>sum+row.sources.length,0));assert.deepEqual(state.input,before);
});
test('seventh dated suggest window remains explicitly unsearched after six private corridors',async()=>{
 const state=setup({days:4}),preview=getMealPreparationContext(state.input,{now:CLOCK});assert.equal(preview.queryCount,6);assert.deepEqual(preview.windows.slice(6).map(row=>[row.window.id,row.status,row.willQuery,row.issues]),[['2026-10-06:lunch','not-searched',false,['window-limit']],['2026-10-06:dinner','not-searched',false,['window-limit']]]);
 const batch=await prepareMealSources(state.input,state.options);assert.equal(batch.status,'incomplete');assert.equal(batch.queryCount,6);assert.equal(state.searchCalls,6);assert.equal(batch.observations.length,6);assert.ok(batch.windows.slice(6).every(row=>row.sources.length===0&&row.candidates.length===0));assert.equal(batch.coverage,'limited');
});
test('packed and existing dated meals do not consume the six-source allowance or change preserved intent',async()=>{
 const state=setup({days:4,meal:true}),before=clone(state.input.meals),preview=getMealPreparationContext(state.input,{now:CLOCK});assert.equal(preview.windows[0].status,'fulfilled');assert.equal(preview.queryCount,6);assert.equal(preview.windows[6].willQuery,true);assert.equal(preview.windows[7].status,'not-searched');const batch=await prepareMealSources(state.input,state.options);assert.deepEqual(batch.meals,before);assert.equal(state.searchCalls,6);assert.ok(batch.observations.every(row=>row.windowId!=='2026-10-03:lunch'));
 const packed=setup({days:4});packed.input.mealPreferences.dinner.mode='packed';const packet=await prepareMealSources(packed.input,packed.options);assert.equal(packet.status,'ready');assert.equal(packed.searchCalls,4);assert.equal(packet.queryCount,4);assert.ok(packet.windows.filter(row=>row.window.meal==='dinner').every(row=>row.status==='packed'&&!row.willQuery&&row.sources.length===0));
});
test('later provider budget failures retain honest bounded evidence without changing six-window request quota',async()=>{
 const state=setup({days:3,corridorOutcomes:['ready','ready','ready','ready','budget-exhausted','budget-exhausted']}),batch=await prepareMealSources(state.input,state.options);assert.equal(state.searchCalls,6);assert.equal(batch.status,'incomplete');assert.equal(batch.observations.length,4);assert.equal(state.listingCalls,batch.windows.slice(0,4).reduce((sum,row)=>sum+row.sources.length,0));assert.ok(batch.windows.slice(4).every(row=>row.status==='budget-exhausted'&&row.issues.includes('budget-exhausted')&&row.candidates.length===0));assert.equal(batch.coverage,'limited');
});
test('fifth-window cancellation edits and earliest source expiry revoke earlier multi-day observations',async()=>{
 for(const cause of ['cancelled','changed','expired']){const state=setup({days:3}),controller=new AbortController();let fresh=true;await assert.rejects(prepareMealSources(state.input,{...state.options,signal:controller.signal,isCurrent:()=>fresh,searchCorridor:async(request,options)=>{const reply=await state.options.searchCorridor(request,options);if(state.searchCalls===5){if(cause==='cancelled')controller.abort();if(cause==='changed')fresh=false;if(cause==='expired')state.clock=CLOCK+900000;}return reply;}}),error=>error.message===cause);assert.equal(state.searchCalls,5);}
 const state=setup({days:3});await assert.rejects(prepareMealSources(state.input,{...state.options,searchCorridor:async(request,options)=>{const reply=await state.options.searchCorridor(request,options);if(state.searchCalls===4){const deadline=iso(state.clock+1000);reply.results[0].expiresAt=deadline;reply.expiresAt=deadline;}return reply;}}),error=>error.message==='expired');assert.equal(state.searchCalls,4);assert.equal(state.waits.length,4);
});
