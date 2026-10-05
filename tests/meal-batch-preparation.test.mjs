import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMealSources,getMealPreparationContext} from '../public/meal-source-preparation.mjs';
import * as mealSources from '../public/meal-source-preparation.mjs';
import {mealRoadContext} from '../public/meal-road-search.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {PlanningLimitError} from '../server/request-lifetime.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

const START=Date.parse('2026-10-05T08:00:00Z'),iso=value=>new Date(value).toISOString(),clone=structuredClone;
async function fixture({days=3,empty=false,existingMeal=false}={}){
 let clock=START,wall=0,fetches=0;
 const point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48.85]}),origin=point('departure',2.3),destination=point('arrival',3);
 const stays=Array.from({length:days-1},(_,index)=>({id:'night-'+index,kind:'stay',reservation:'confirmed',point:point('dated stay '+index,2.3+.7*(index+1)/days),checkin:'2026-10-'+String(5+index).padStart(2,'0'),checkout:'2026-10-'+String(6+index).padStart(2,'0'),party:{adults:2,children:0,rooms:1},phone:'+33123456789',sourceUrl:'https://example.com/hotel'}));
 const mealStop={id:'existing-meal',kind:'break',reservation:'planned',point:point('existing meal',2.31),checkin:null,checkout:null,party:null,phone:null,sourceUrl:null},stops=existingMeal?[mealStop,...stays]:stays;
 const points=[origin,...stops.map(stop=>stop.point),destination],durations=existingMeal?[7200,8*3600,...Array(days-1).fill(10*3600)]:Array(days).fill(10*3600);
 const legs=durations.map((durationSeconds,index)=>({durationSeconds,distanceMeters:Math.round(angle(vector(points[index].coordinates),vector(points[index+1].coordinates))*R)}));
 const route={id:'meal-batch-road',durationSeconds:legs.reduce((total,row)=>total+row.durationSeconds,0),distanceMeters:legs.reduce((total,row)=>total+row.distanceMeters,0),legs,geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},guidance:{status:'ready',steps:legs.flatMap((leg,index)=>[{...leg,legIndex:index,stepIndex:0,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{durationSeconds:0,distanceMeters:0,legIndex:index,stepIndex:1,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}])}};
 const result={status:'ready',origin,destination,waypoints:stops.map(stop=>stop.point),routes:[route],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:iso(START)};
 const snapshot={historical:false,origin,destination,stops,selectedRouteId:route.id,result:{...result,quoteToken:'r'.repeat(32),quoteExpiresAt:iso(START+900000)}};
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'11:00',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:stop.kind==='break'?30:null,nextDepartureLocal:stop.kind==='stay'?stop.checkout+'T11:00':null}))},mealPreferences=defaultMealPreferences();
 const meals=existingMeal?{version:1,meals:[{stopId:mealStop.id,point:clone(mealStop.point),intent:{meal:'lunch',localDate:'2026-10-05',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]}:emptyTripMeals();
 const input={snapshot,schedule,mealPreferences,meals,departureDate:'2026-10-05',foodPreferences:['vegan'],radiusMeters:2000};
 const provider=createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,options)=>{fetches++;const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(options.body).get('data'));return Response.json({elements:empty?[]:[{type:'node',id:fetches,lat:Number(match[1]),lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY restaurant '+fetches}}]});}});
 const service=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:()=>({request:{origin,destination,waypoints:stops.map(stop=>stop.point)},routes:[route],result,expiresAt:START+900000})});
 const corridor=createMealCorridorService({mealService:service,provider,lane:{active:false},now:()=>clock,wallNow:()=>wall,wait:async ms=>{clock+=ms;wall+=ms;}});
 const context=mealRoadContext(snapshot,{...input,now:clock}),preview=getMealPreparationContext(input,{now:clock}),windowIds=preview.windows.filter(row=>row.willQuery).map(row=>row.window.id),results=[];
 for(const windowId of windowIds)results.push(await corridor.search({...clone(context.requestBase),windowId,radiusMeters:input.radiusMeters}));
 const areas=results.reduce((sum,row)=>sum+row.counts.planned,0),expiry=Math.min(START+900000,...results.map(row=>Date.parse(row.expiresAt)));
 const reply={scope:'meal-timetable-corridors',road:{quoteToken:context.requestBase.quoteToken,routeId:context.requestBase.routeId},context:clone(context.requestBase.context),radiusMeters:input.radiusMeters,windowIds,results,expiresAt:iso(expiry),counts:{windows:windowIds.length,areas,supplierAttempts:fetches,cacheHits:0},completed:true,status:empty?'no-data':'ready'};
 return {input,context,preview,reply,entry:{request:{origin,destination,waypoints:stops.map(stop=>stop.point)},routes:[route],result,expiresAt:START+900000},get clock(){return clock;},set clock(value){clock=value;},get fetches(){return fetches;}};
}
async function failureFixture(status){
 const state=await fixture(),provider=createRestaurantProvider({env:status==='disabled'?{TRIP_RESTAURANTS_ENABLED:'false'}:{},lanes:{},dailyRequestLimit:status==='budget-exhausted'?0:12,now:()=>state.clock,fetchImpl:async()=>{throw new Error('TEST ONLY unavailable supplier');}});
 const service=createMealRoadSearchService({provider,now:()=>state.clock,getRouteEntry:()=>state.entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>state.clock,lane:{active:status==='busy'}});
 state.reply=await corridor.batch({...clone(state.context.requestBase),meals:clone(state.preview.meals),radiusMeters:2000});assert.equal(state.reply.status,status);return state;
}
function options(state,overrides={}){
 return {now:()=>state.clock,wait:async()=>assert.fail('batch requests must not add client window pacing'),searchCorridor:async()=>assert.fail('batch work must never fall back to per-window discovery'),searchBatch:async()=>clone(state.reply),...overrides};
}

test('one timetable batch retains all six actual dated corridors as unchanged source observations',async()=>{
 const state=await fixture(),before=clone(state.input),requests=[],progress=[];
 assert.equal(state.preview.queryCount,6);assert.equal(state.reply.results.length,6);
 const prepared=await prepareMealSources(state.input,options(state,{searchBatch:async(request,transport)=>{requests.push(clone(request));assert.deepEqual(transport,{signal:undefined});return clone(state.reply);},onProgress:value=>progress.push(clone(value))}));
 assert.equal(requests.length,1);assert.deepEqual(Object.keys(requests[0]).sort(),['context','meals','quoteToken','radiusMeters','routeId']);assert.deepEqual(requests[0],{...clone(state.context.requestBase),meals:clone(state.preview.meals),radiusMeters:2000});
 assert.equal(prepared.status,'ready');assert.equal(prepared.candidateCount,18);assert.equal(prepared.observations.length,6);assert.equal(prepared.expiry,Date.parse(state.reply.expiresAt));assert.deepEqual(prepared.observations,state.reply.results.map((result,index)=>({windowId:state.reply.windowIds[index],request:{...clone(state.context.requestBase),windowId:state.reply.windowIds[index],radiusMeters:2000},result})));
 assert.deepEqual(progress,Array.from({length:6},(_,index)=>({completed:index+1,total:6})));assert.deepEqual(state.input,before);prepared.observations[0].result.results[0].candidates[0].name='changed';assert.notEqual(state.reply.results[0].results[0].candidates[0].name,'changed');
});

const forgeries={
 'missing outer key':reply=>delete reply.completed,
 'extra outer key':reply=>reply.windowSubset=[],
 'missing window':reply=>reply.windowIds.pop(),
 'duplicate window':reply=>reply.windowIds[1]=reply.windowIds[0],
 'reordered windows':reply=>reply.windowIds.reverse(),
 'missing corridor':reply=>reply.results.pop(),
 'extra corridor':reply=>reply.results.push(clone(reply.results[0])),
 'sparse corridor with disguised property':reply=>{delete reply.results[0];reply.results.other=clone(reply.results[1]);reply.counts.areas-=3;},
 'reordered corridors':reply=>reply.results.reverse(),
 'wrong road':reply=>reply.road.routeId='foreign-road',
 'extra road authority':reply=>reply.road.coordinates=[0,0],
 'wrong context':reply=>reply.context.schedule.departureTime='10:00',
 'wrong radius':reply=>reply.radiusMeters=500,
 'wrong window count':reply=>reply.counts.windows--,
 'wrong area count':reply=>reply.counts.areas--,
 'negative supplier attempts':reply=>reply.counts.supplierAttempts=-1,
 'too many supplier attempts':reply=>reply.counts.supplierAttempts=19,
 'fractional supplier attempts':reply=>reply.counts.supplierAttempts=.5,
 'too many cache hits':reply=>reply.counts.cacheHits=reply.counts.areas+1,
 'negative cache hits':reply=>reply.counts.cacheHits=-1,
 'fractional cache hits':reply=>reply.counts.cacheHits=.5,
 'extra counter':reply=>reply.counts.credits=99,
 'renewed expiry':reply=>reply.expiresAt=iso(Date.parse(reply.expiresAt)+1),
 'inconsistent earlier expiry':reply=>reply.expiresAt=iso(Date.parse(reply.expiresAt)-1),
 'malformed expiry':reply=>reply.expiresAt='tomorrow',
 'false completed':reply=>reply.completed=false,
 'invented partial status':reply=>reply.status='partial',
 'forged inner authority':reply=>reply.results[0].results[0].area.point.coordinates=[0,0]
};
for(const [name,mutate]of Object.entries(forgeries))test(`batch rejects ${name} without publishing progress or retrying discovery`,async()=>{
 const state=await fixture();let calls=0;const progress=[];
 await assert.rejects(prepareMealSources(state.input,options(state,{searchBatch:async()=>{calls++;const reply=clone(state.reply);mutate(reply);return reply;},onProgress:value=>progress.push(value)})),error=>error instanceof TypeError&&error.message==='source');
 assert.equal(calls,1);assert.deepEqual(progress,[]);
});

test('valid partial area evidence and truncated listings remain incomplete',async()=>{
 const partial=await fixture(),reply=partial.reply,row=reply.results[0],source=row.results[1];
 row.results[1]={scope:'meal-road-area',radiusMeters:source.radiusMeters,road:clone(source.road),context:clone(source.context),area:clone(source.area),status:'busy',candidates:[],fetchedAt:null,expiresAt:null};row.counts.completed--;row.status='partial';row.completed=false;reply.completed=false;reply.status='partial';
 const prepared=await prepareMealSources(partial.input,options(partial));assert.equal(prepared.status,'incomplete');assert.equal(prepared.observations.length,6);assert.equal(prepared.windows[0].status,'partial');
 const truncated=await fixture();truncated.reply.results[0].results[0].truncated=true;truncated.reply.status='partial';const limited=await prepareMealSources(truncated.input,options(truncated));assert.equal(limited.status,'incomplete');assert.ok(limited.windows[0].issues.includes('truncated'));
 truncated.reply.status='ready';await assert.rejects(prepareMealSources(truncated.input,options(truncated)),{message:'source'});
});

test('all no-data sources retain the complete manifest but cannot become useful ready meal choices',async()=>{
 const state=await fixture({empty:true}),prepared=await prepareMealSources(state.input,options(state));assert.equal(prepared.status,'incomplete');assert.equal(prepared.observations.length,6);assert.equal(prepared.candidateCount,0);assert.ok(prepared.windows.every(row=>row.issues.includes('no-data')));
});

test('batch retains earliest original listing expiry and rejects an expired retained source',async()=>{
 const state=await fixture(),source=state.reply.results[3].results[0],deadline=START+300000;source.fetchedAt=iso(START-600000);source.expiresAt=iso(deadline);state.reply.results[3].expiresAt=iso(deadline);state.reply.expiresAt=iso(deadline);
 const prepared=await prepareMealSources(state.input,options(state));assert.equal(prepared.expiry,deadline);
 state.clock=deadline;await assert.rejects(prepareMealSources(state.input,options(state)),{message:'expired'});
});

test('existing meals remain normalized in the batch request and remove only their fulfilled window',async()=>{
 const state=await fixture({existingMeal:true}),before=clone(state.input.meals);let request;
 const prepared=await prepareMealSources(state.input,options(state,{searchBatch:async body=>{request=body;return clone(state.reply);}}));assert.equal(prepared.queryCount,5);assert.equal(prepared.observations.length,5);assert.ok(prepared.observations.every(row=>row.windowId!=='2026-10-05:lunch'));assert.deepEqual(request.meals,before);assert.deepEqual(prepared.meals,before);
});

test('partial timetable coverage cannot be made ready by a complete six-window reply',async()=>{
 const state=await fixture({days:4}),prepared=await prepareMealSources(state.input,options(state));assert.equal(prepared.status,'incomplete');assert.equal(prepared.observations.length,6);assert.ok(prepared.windows.slice(6).every(row=>row.status==='not-searched'&&row.issues.includes('window-limit')));
});

test('packed or skipped agendas never invoke the optional batch provider',async()=>{
 for(const mode of ['packed','skip']){const state=await fixture();state.input.mealPreferences.lunch.mode=mode;state.input.mealPreferences.dinner.mode=mode;const prepared=await prepareMealSources(state.input,options(state,{searchBatch:async()=>assert.fail('no meal discovery')}));assert.equal(prepared.status,'ready');assert.equal(prepared.queryCount,0);assert.deepEqual(prepared.observations,[]);}
});

test('batch cancellation, input edits and shared expiry reject every retained observation',async()=>{
 for(const cause of ['cancelled','changed','expired']){const state=await fixture(),controller=new AbortController();let calls=0;await assert.rejects(prepareMealSources(state.input,options(state,{signal:controller.signal,searchBatch:async()=>{calls++;if(cause==='cancelled')controller.abort();if(cause==='changed')state.input.foodPreferences.push('halal');if(cause==='expired')state.clock=START+900000;return clone(state.reply);}})),{message:cause});assert.equal(calls,1);}
 const state=await fixture(),controller=new AbortController();controller.abort();await assert.rejects(prepareMealSources(state.input,options(state,{signal:controller.signal,searchBatch:async()=>assert.fail('cancelled request')})),{message:'cancelled'});
});

test('typed planning failures and terminal batch statuses never fall back or retry',async()=>{
 for(const code of ['PLANNING_DEADLINE','PLANNING_ALLOWANCE','PLANNING_OPERATION']){const state=await fixture(),error=new PlanningLimitError(code);await assert.rejects(prepareMealSources(state.input,options(state,{searchBatch:async()=>{throw error;}})),value=>value===error);}
 for(const status of ['expired','cancelled','deadline','busy','disabled','unavailable','budget-exhausted']){const state=await fixture();state.reply.status=status;await assert.rejects(prepareMealSources(state.input,options(state)),{message:'source'});}
});

for(const status of ['busy','disabled','budget-exhausted','unavailable'])test(`actual server ${status} batch retains its cause without progress or fallback`,async()=>{
 const state=await failureFixture(status),progress=[];let calls=0;
 assert.equal(state.reply.completed,false);assert.equal(state.reply.counts.windows,6);assert.equal(state.reply.counts.areas,18);assert.equal(state.reply.results.length,status==='busy'?0:6);
 await assert.rejects(prepareMealSources(state.input,options(state,{onProgress:value=>progress.push(value),searchBatch:async()=>{calls++;return clone(state.reply);}})),{message:'meal-source-'+status});assert.equal(calls,1);assert.deepEqual(progress,[]);
});

test('actual held server batch deadline preserves its cause and releases owned work',async()=>{
 const state=await fixture();let release,started;const begun=new Promise(resolve=>{started=resolve;}),provider={queryManyWorkHint:()=>({kind:'cache',nextAdmissionDelayMs:0}),queryMany:()=>{started();return new Promise(resolve=>{release=resolve;});}};
 const service=createMealRoadSearchService({provider,now:()=>state.clock,getRouteEntry:()=>state.entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>state.clock,lane:{active:false},timeoutMs:20});
 try{const pending=corridor.batch({...clone(state.context.requestBase),meals:clone(state.preview.meals),radiusMeters:2000});await begun;state.reply=await pending;assert.equal(state.reply.status,'deadline');await assert.rejects(prepareMealSources(state.input,options(state)),{message:'meal-source-deadline'});}finally{release?.({results:[],supplierAttempts:0,cacheHits:0});await new Promise(resolve=>setImmediate(resolve));}
});

test('strict cause-only framed expiry and cancellation remain terminal while unframed replies have no authority',async()=>{
 for(const status of ['expired','cancelled']){const state=await failureFixture('busy');state.reply.status=status;await assert.rejects(prepareMealSources(state.input,options(state)),{message:status});}
 for(const status of ['busy','expired','cancelled','deadline','disabled','budget-exhausted','unavailable']){const state=await fixture();state.reply={status,results:[]};await assert.rejects(prepareMealSources(state.input,options(state)),{message:'source'});}
});

const failureForgeries={
 'wrong road':reply=>reply.road.routeId='foreign',
 'wrong context':reply=>reply.context.schedule.departureTime='10:00',
 'missing window':reply=>reply.windowIds.pop(),
 'wrong planned area count':reply=>reply.counts.areas--,
 'renewed expiry':reply=>reply.expiresAt=iso(START+900001),
 'invented cache hit':reply=>reply.counts.cacheHits=1,
 'completed failure':reply=>reply.completed=true,
 'reordered failed corridors':reply=>reply.results.reverse(),
 'forged area':reply=>reply.results[0].areas[0].point.coordinates=[0,0],
 'reused area token':reply=>{const token=reply.results[0].areas[0].token;reply.results[1].areas[0].token=token;reply.results[1].results[0].area.token=token;},
 'failed source context':reply=>reply.results[0].results[0].context.schedule.departureTime='10:00',
 'failed source with candidates':reply=>reply.results[0].results[0].candidates=[{name:'invented'}],
 'failed source with timestamp':reply=>reply.results[0].results[0].fetchedAt=iso(START),
 'failed source with expiry':reply=>reply.results[0].results[0].expiresAt=iso(START+900000),
 'failed source with truncation':reply=>reply.results[0].results[0].truncated=true,
 'wrong completed count':reply=>reply.results[0].counts.completed=1,
 'wrong queried count':reply=>reply.results[0].counts.queried=0,
 'invented outer cause':reply=>reply.status='disabled',
 'invented corridor cause':reply=>reply.results[0].status='disabled',
 'sparse failed sources':reply=>{delete reply.results[0].results[0];reply.results[0].results.other=clone(reply.results[0].results[1]);}
};
for(const [name,mutate]of Object.entries(failureForgeries))test(`failed batch rejects ${name} without disguising forged source authority`,async()=>{
 const state=await failureFixture('unavailable');mutate(state.reply);await assert.rejects(prepareMealSources(state.input,options(state)),{message:'source'});
});
test('cause-only failure rejects false work counts and attached successful evidence',async()=>{
 for(const mutate of [reply=>reply.counts.supplierAttempts=1,reply=>reply.counts.cacheHits=1,reply=>reply.counts.areas--,reply=>reply.results=[{}],reply=>reply.completed=true]){const state=await failureFixture('busy');mutate(state.reply);await assert.rejects(prepareMealSources(state.input,options(state)),{message:'source'});}
});

test('a late transport rejection cannot mask captured cancellation, edits or expiry',async()=>{
 for(const cause of ['cancelled','changed','expired']){const state=await fixture(),controller=new AbortController();await assert.rejects(prepareMealSources(state.input,options(state,{signal:controller.signal,searchBatch:async()=>{if(cause==='cancelled')controller.abort();if(cause==='changed')state.input.foodPreferences.push('halal');if(cause==='expired')state.clock=START+900000;throw new TypeError('unavailable');}})),{message:cause});}
});

test('batch progress callbacks cannot publish beyond changed or expired captured authority',async()=>{
 for(const cause of ['changed','expired']){const state=await fixture(),progress=[];await assert.rejects(prepareMealSources(state.input,options(state,{onProgress:value=>{progress.push(value);if(cause==='changed')state.input.schedule.departureTime='10:00';else state.clock=START+900000;}})),{message:cause});assert.equal(progress.length,1);}
});

test('legacy injected callers keep six sequential requests, pauses and original observation shape',async()=>{
 const state=await fixture(),requests=[],waits=[],progress=[];const prepared=await prepareMealSources(state.input,{now:()=>state.clock,searchCorridor:async request=>{requests.push(clone(request));return clone(state.reply.results[requests.length-1]);},wait:async milliseconds=>waits.push(milliseconds),onProgress:value=>progress.push(value)});
 assert.equal(prepared.status,'ready');assert.equal(requests.length,6);assert.deepEqual(waits,Array(5).fill(2000));assert.deepEqual(prepared.observations,state.reply.results.map((result,index)=>({windowId:state.reply.windowIds[index],request:requests[index],result})));assert.equal(progress.length,6);
});

function admittedReply(request,clock){
 const branches=request.branches.map(raw=>({road:{quoteToken:raw.quoteToken,routeId:raw.routeId},context:clone(raw.context),radiusMeters:raw.radiusMeters,windowIds:raw.context.stops.length===2?['2026-10-05:lunch','2026-10-05:dinner','2026-10-06:lunch','2026-10-06:dinner','2026-10-07:lunch','2026-10-07:dinner']:[],areaCount:18,expiresAt:iso(START+900000)}));
 return {status:'admitted',scope:'meal-composition-admission',branches,expiresAt:iso(START+900000),counts:{areas:18*branches.length,newAreas:18,reusedAreas:18*(branches.length-1),physicalAttempts:1}};
}
test('whole-branch admission validates every obligation before one side-effect-free transport request',async()=>{
 const f=await fixture(),before=clone(f.input),received=[];
 await mealSources.admitMealSourceBranches([f.input,clone(f.input),clone(f.input)],{now:()=>f.clock,admitBranches:async request=>{received.push(clone(request));return admittedReply(request,f.clock);}});
 assert.equal(received.length,1);assert.equal(received[0].branches.length,3);assert.deepEqual(Object.keys(received[0]),['branches']);assert.deepEqual(received[0].branches[0],{...clone(f.context.requestBase),meals:clone(f.preview.meals),radiusMeters:2000});assert.deepEqual(f.input,before);
});
test('a later required energy/meal overflow prevents all composition admission work',async()=>{
 const f=await fixture(),overflow=await fixture({existingMeal:true});overflow.input.meals=emptyTripMeals();assert.equal(getMealPreparationContext(overflow.input,{now:overflow.clock}).queryCount,6);let calls=0;
 await assert.rejects(mealSources.admitMealSourceBranches([f.input,overflow.input],{now:()=>Math.max(f.clock,overflow.clock),admitBranches:async()=>{calls++;}}),{message:'limit'});assert.equal(calls,0);
});
for(const [name,mutate]of Object.entries({
 missing:reply=>reply.branches.pop(),reordered:reply=>reply.branches.reverse(),renewed:reply=>reply.expiresAt=iso(START+900001),extra:reply=>reply.token='invented',inconsistent:reply=>reply.counts.newAreas++,forgedRoad:reply=>reply.branches[0].road.quoteToken='x'.repeat(32),forgedWindow:reply=>reply.branches[0].windowIds.pop(),authority:reply=>reply.branches[0].areas=[]
}))test('composition admission rejects '+name+' without any usable authority',async()=>{
 const f=await fixture(),second=clone(f.input);second.radiusMeters=1000;let calls=0;
 await assert.rejects(mealSources.admitMealSourceBranches([f.input,second],{now:()=>f.clock,admitBranches:async request=>{calls++;const reply=admittedReply(request,f.clock);mutate(reply);return reply;}}),{message:'source'});assert.equal(calls,1);
});
for(const reason of ['cancelled','changed','expired'])test('composition admission checks '+reason+' after transport returns',async()=>{
 const f=await fixture(),controller=new AbortController();let calls=0;
 await assert.rejects(mealSources.admitMealSourceBranches([f.input],{now:()=>f.clock,signal:controller.signal,admitBranches:async request=>{calls++;const reply=admittedReply(request,f.clock);if(reason==='cancelled')controller.abort();if(reason==='changed')f.input.radiusMeters=1000;if(reason==='expired')f.clock=START+900000;return reply;}}),{message:reason});assert.equal(calls,1);
});
test('composition admission propagates conserved allowance errors and rejects sparse/oversize branch declarations',async()=>{
 const f=await fixture(),error=new PlanningLimitError('PLANNING_ALLOWANCE',429,'TEST ONLY exhausted family');
 await assert.rejects(mealSources.admitMealSourceBranches([f.input],{now:()=>f.clock,admitBranches:async()=>{throw error;}}),value=>value===error);
 let calls=0;for(const inputs of [[f.input,f.input,f.input,f.input],Object.assign([f.input,f.input],{other:true}),[f.input,,f.input]])await assert.rejects(mealSources.admitMealSourceBranches(inputs,{now:()=>f.clock,admitBranches:async()=>{calls++;}}),{message:'invalid'});assert.equal(calls,0);
});
