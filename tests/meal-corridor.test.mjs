import test from 'node:test';
import assert from 'node:assert/strict';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createRestaurantProvider,RESTAURANT_SOURCE} from '../server/restaurants.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {mealRoadContext,mealCorridorReplyValid} from '../public/meal-road-search.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

const START=Date.parse('2026-10-03T08:00:00Z'),WINDOW='2026-10-03:lunch',TOKEN='a'.repeat(32);
const origin={label:'TEST ONLY Origin street',coordinates:[2.3,48.85]},destination={label:'TEST ONLY Destination street',coordinates:[3,48.85]};
const distance=points=>Math.round(points.slice(1).reduce((sum,p,index)=>sum+angle(vector(points[index]),vector(p))*R,0));
function source(fetchedAt=START){const points=[origin.coordinates,[2.4,48.85],destination.coordinates],steps=[{legIndex:0,stepIndex:0,durationSeconds:10800,distanceMeters:distance(points.slice(0,2)),geometry:{type:'LineString',coordinates:points.slice(0,2)},maneuver:{type:'depart'}},{legIndex:0,stepIndex:1,durationSeconds:3600,distanceMeters:distance(points.slice(1)),geometry:{type:'LineString',coordinates:points.slice(1)},maneuver:{type:'continue'}},{legIndex:0,stepIndex:2,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points.at(-1),points.at(-1)]},maneuver:{type:'arrive'}}],distanceMeters=steps.reduce((sum,row)=>sum+row.distanceMeters,0);return {status:'ready',dataMode:'provider-reference',providerMode:'reference',origin:structuredClone(origin),destination:structuredClone(destination),waypoints:[],source:ROUTE_SOURCE,fetchedAt:new Date(fetchedAt).toISOString(),routes:[{id:'test-meal-corridor-road',durationSeconds:14400,distanceMeters,legs:[{durationSeconds:14400,distanceMeters}],geometry:{type:'LineString',coordinates:points},guidance:{status:'ready',steps}}]};}
const context=()=>({departureDate:'2026-10-03',stops:[],schedule:{...emptyTripSchedule([]),departureTime:'11:00'},mealPreferences:defaultMealPreferences()});
const unavailable=status=>({status,dataMode:'reported-places',source:RESTAURANT_SOURCE,candidates:[],coverage:'limited',truncated:false,fromCache:false,osmBaseAt:null,fetchedAt:null});
function setup({outcomes=[],preview=source(),timeoutMs=25000,realClock=false}={}){
 let clock=START,wall=0;const realStart=Date.now(),calls=[],waits=[],now=()=>realClock?START+Date.now()-realStart:clock,wallNow=()=>realClock?Date.now():wall;
 const delegate=createRestaurantProvider({env:{},lanes:{},now,fetchImpl:async(_url,init)=>{const query=new URLSearchParams(init.body).get('data'),match=/around:\d+,([^,]+),([^)]+)/.exec(query);return Response.json({elements:[{type:'node',id:501+calls.length,lat:Number(match[1]),lon:Number(match[2]),tags:{amenity:'restaurant',name:`TEST ONLY Source restaurant ${calls.length}`,phone:'+33123456789'}}]});}});
 const provider={capabilities:()=>delegate.capabilities(),async query(input){calls.push({input:structuredClone(input),clock:now(),wall:wallNow()});const outcome=outcomes[calls.length-1]??'ready';if(typeof outcome==='function')return outcome(input,delegate);if(outcome==='throw')throw new Error('TEST ONLY source unavailable');if(outcome!=='ready'&&outcome!=='no-data')return unavailable(outcome);const reply=await delegate.query(input);return outcome==='no-data'?{...reply,status:'no-data',candidates:[]}:reply;}};
 const entry={routes:preview.routes,result:preview,request:{origin,destination},expiresAt:START+900000},mealService=createMealRoadSearchService({provider,now,getRouteEntry:input=>{assert.equal(input.quoteToken,TOKEN);return entry;}}),wait=async(ms,signal)=>{waits.push(ms);if(!signal?.aborted){clock+=ms;wall+=ms;}},lane={active:false},corridor=createMealCorridorService({mealService,provider,now,wallNow,wait,lane,timeoutMs});
 const input={quoteToken:TOKEN,routeId:preview.routes[0].id,windowId:WINDOW,context:context(),radiusMeters:1000},snapshot={origin:structuredClone(origin),destination:structuredClone(destination),stops:[],historical:false,selectedRouteId:input.routeId,result:{...preview,quoteToken:TOKEN,quoteExpiresAt:new Date(START+900000).toISOString()}};
 return {corridor,mealService,provider,input,snapshot,calls,waits,lane,now,wallNow,wait,advance(ms){clock+=ms;wall+=ms;}};
}

test('bounded meal corridor uses three private timed samples with two-second query spacing',async()=>{
 const item=setup(),result=await item.corridor.search(item.input);assert.equal(result.status,'ready');assert.equal(result.scope,'meal-window-corridor');assert.equal(result.coverage,'limited');assert.equal(result.timetableStatus,'estimated');assert.equal(result.completed,true);assert.deepEqual(result.counts,{planned:3,queried:3,completed:3});assert.deepEqual(result.areas.map(area=>area.sample),['middle','early','late']);assert.equal(new Set(result.areas.map(area=>area.token)).size,3);assert.equal(item.calls.length,3);assert.deepEqual(item.waits,[2000,2000]);assert.deepEqual(item.calls.map(call=>call.wall),[0,2000,4000]);
 for(const [index,row] of result.results.entries()){assert.deepEqual(row.area,result.areas[index]);assert.deepEqual(item.calls[index].input,{coordinates:row.area.point.coordinates,radiusMeters:1000});assert.equal(row.candidates[0].rating,null);assert.equal(row.candidates[0].openingStatus,'unknown');}
 assert.equal(result.fetchedAt,new Date(START).toISOString());assert.equal(result.expiresAt,new Date(START+900000).toISOString());const client=mealRoadContext(item.snapshot,{...context(),now:item.now()});assert.ok(mealCorridorReplyValid(result,client,WINDOW,1000,{now:item.now()}));
});

test('private area issuance is detached from returned coordinates and context and never calls providers',async()=>{
 const item=setup(),{radiusMeters:_radius,...input}=item.input,issued=item.mealService.corridorAreas(input),saved=structuredClone(issued);assert.equal(item.calls.length,0);issued.areas[0].point.coordinates[0]=0;issued.context.schedule.departureTime='18:00';issued.road.routeId='forged';
 const reply=await item.mealService.search({mealAreaToken:saved.areas[0].token,radiusMeters:1000});assert.deepEqual(reply.area,saved.areas[0]);assert.deepEqual(reply.context,saved.context);assert.deepEqual(reply.road,saved.road);assert.equal(item.calls.length,1);
 await assert.rejects(()=>item.mealService.search({mealAreaToken:saved.areas[0].token,radiusMeters:1000,coordinates:[0,0]}));assert.equal(item.calls.length,1);
});

test('strict meal corridor input rejects free queries and forged source context before provider calls',async()=>{
 const item=setup();for(const patch of [{coordinates:[0,0]},{query:'cafe'},{url:'https://private.example'},{mealAreaToken:TOKEN},{routeId:'wrong-road'},{quoteToken:'bad'},{radiusMeters:3000},{radiusMeters:'1000'},{context:{...context(),query:'cafe'}},{context:{...context(),stops:[{}]}}])await assert.rejects(()=>item.corridor.search({...item.input,...patch}));assert.equal(item.calls.length,0);
 const hidden={...item.input};Object.defineProperty(hidden,'coordinates',{value:[0,0]});await assert.rejects(()=>item.corridor.search(hidden));
});

test('unavailable guidance and expired road cannot consume restaurant queries',async()=>{
 const preview=source();delete preview.routes[0].guidance;const unknown=setup({preview}),result=await unknown.corridor.search(unknown.input);assert.equal(result.status,'position-unknown');assert.deepEqual(result.areas,[]);assert.deepEqual(result.results,[]);assert.equal(result.completed,false);assert.equal(unknown.calls.length,0);
 const expired=setup();expired.advance(900000);await assert.rejects(()=>expired.corridor.search(expired.input));assert.equal(expired.calls.length,0);
});

test('partial failures preserve independent source groups and never retry a busy or unavailable sample',async()=>{
 for(const failure of ['busy','unavailable','throw']){const item=setup({outcomes:['ready',failure,'no-data']}),result=await item.corridor.search(item.input);assert.equal(result.status,'partial');assert.equal(result.completed,false);assert.deepEqual(result.counts,{planned:3,queried:3,completed:2});assert.deepEqual(result.results.map(row=>row.status),['ready',failure==='throw'?'unavailable':failure,'no-data']);assert.equal(item.calls.length,3);assert.ok(mealCorridorReplyValid(result,mealRoadContext(item.snapshot,{...context(),now:item.now()}),WINDOW,1000,{now:item.now()}));}
});

test('disabled or exhausted source stops later samples instead of searching or retrying them',async()=>{
 for(const stop of ['disabled','budget-exhausted']){
  const item=setup({outcomes:['ready',stop,'ready']}),result=await item.corridor.search(item.input);assert.equal(result.status,'partial');assert.deepEqual(result.results.map(row=>row.status),['ready',stop,'not-searched']);assert.deepEqual(result.counts,{planned:3,queried:2,completed:1});assert.equal(result.completed,false);assert.equal(item.calls.length,2);assert.ok(mealCorridorReplyValid(result,mealRoadContext(item.snapshot,{...context(),now:item.now()}),WINDOW,1000,{now:item.now()}));
  const first=setup({outcomes:[stop]}),all=await first.corridor.search(first.input);assert.equal(all.status,stop);assert.deepEqual(all.results.map(row=>row.status),[stop,'not-searched','not-searched']);assert.deepEqual(all.counts,{planned:3,queried:1,completed:0});assert.equal(first.calls.length,1);
 }
});

test('all searched empty areas report no-data with limited coverage rather than a complete venue universe',async()=>{
 const item=setup({outcomes:['no-data','no-data','no-data']}),result=await item.corridor.search(item.input);assert.equal(result.status,'no-data');assert.equal(result.completed,true);assert.equal(result.coverage,'limited');assert.deepEqual(result.counts,{planned:3,queried:3,completed:3});assert.ok(result.results.every(row=>row.candidates.length===0));assert.ok(mealCorridorReplyValid(result,mealRoadContext(item.snapshot,{...context(),now:item.now()}),WINDOW,1000,{now:item.now()}));
});

test('original road and listing deadlines are retained across sampled queries',async()=>{
 const item=setup({preview:source(START-899000)}),result=await item.corridor.search(item.input);assert.equal(result.status,'expired');assert.deepEqual(result.results,[]);assert.deepEqual(result.areas,[]);assert.equal(item.calls.length,1);
 const listing=setup({outcomes:[async(input,delegate)=>({...await delegate.query(input),fetchedAt:new Date(START-899000).toISOString()}),'ready','ready']}),expired=await listing.corridor.search(listing.input);assert.equal(expired.status,'expired');assert.deepEqual(expired.results,[]);assert.equal(expired.completed,false);
 assert.equal(listing.calls.length,1,'the first listing expires before the two-second spacing wait, so later samples must not dispatch');
});

test('abort during a held source returns promptly and prevents every later query',async()=>{
 let release;const item=setup({outcomes:[()=>new Promise(resolve=>{release=resolve;})]}),controller=new AbortController(),pending=item.corridor.search(item.input,{signal:controller.signal});assert.equal(item.calls.length,1);controller.abort();const result=await pending;assert.equal(result.status,'cancelled');assert.deepEqual(result.results,[]);assert.deepEqual(result.areas,[]);assert.equal(item.lane.active,false);release(unavailable('unavailable'));await new Promise(resolve=>setImmediate(resolve));assert.equal(item.calls.length,1);assert.deepEqual(item.waits,[]);
 const before=setup(),cancelled=new AbortController();cancelled.abort();assert.equal((await before.corridor.search(before.input,{signal:cancelled.signal})).status,'cancelled');assert.equal(before.calls.length,0);
});

test('a road expiring during a held source discards prior results and stops future queries',async()=>{
 let release;const item=setup({outcomes:[()=>new Promise(resolve=>{release=resolve;})]}),pending=item.corridor.search(item.input);assert.equal(item.calls.length,1);item.advance(900001);release(unavailable('unavailable'));const result=await pending;assert.equal(result.status,'expired');assert.deepEqual(result.results,[]);assert.deepEqual(result.areas,[]);assert.equal(result.completed,false);assert.deepEqual(result.counts,{planned:3,queried:1,completed:0});assert.equal(item.calls.length,1);assert.equal(item.lane.active,false);
});

test('cancelling the spacing wait prevents dispatch of the next planned sample',async()=>{
 const item=setup(),controller=new AbortController();let spacingCalls=0;
 const corridor=createMealCorridorService({mealService:item.mealService,provider:item.provider,now:item.now,wallNow:item.wallNow,lane:{active:false},wait:async(_ms,signal)=>{spacingCalls++;controller.abort();assert.equal(signal.aborted,true);}}),result=await corridor.search(item.input,{signal:controller.signal});assert.equal(result.status,'cancelled');assert.equal(item.calls.length,1);assert.equal(spacingCalls,1);assert.deepEqual(result.results,[]);assert.deepEqual(result.areas,[]);
});

test('the bounded deadline releases a held search and never continues later samples',{timeout:2000},async()=>{
 let release;const item=setup({timeoutMs:15,outcomes:[()=>new Promise(resolve=>{release=resolve;})]}),start=Date.now(),result=await item.corridor.search(item.input);assert.equal(result.status,'deadline');assert.ok(Date.now()-start<1000);assert.deepEqual(result.areas,[]);assert.deepEqual(result.results,[]);assert.equal(item.calls.length,1);assert.equal(item.lane.active,false);release(unavailable('unavailable'));await new Promise(resolve=>setImmediate(resolve));assert.equal(item.calls.length,1);
});

test('a successful source row cannot renew the original wall-clock hard deadline',{timeout:1500},async()=>{
 let release;const item=setup({timeoutMs:100,outcomes:[async(input,delegate)=>{const row=await delegate.query(input);item.advance(2001);return row;},()=>new Promise(resolve=>{release=resolve;})]}),result=await item.corridor.search(item.input);
 if(release)release(unavailable('unavailable'));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(result.status,'deadline');assert.deepEqual(result.areas,[]);assert.deepEqual(result.results,[]);assert.equal(item.calls.length,1,'advancing past the original hard deadline while receiving a good row must prevent the held second source from starting');assert.equal(item.lane.active,false);
});

test('independent service factories share an active lane and return busy without queueing',async()=>{
 let release;const item=setup({outcomes:[()=>new Promise(resolve=>{release=resolve;})]}),options={mealService:item.mealService,provider:item.provider,now:item.now,wallNow:item.wallNow,wait:item.wait},one=createMealCorridorService(options),two=createMealCorridorService(options),controller=new AbortController(),pending=one.search(item.input,{signal:controller.signal});assert.equal(item.calls.length,1);const busy=await two.search(item.input);assert.equal(busy.status,'busy');assert.deepEqual(busy.results,[]);assert.equal(item.calls.length,1);controller.abort();assert.equal((await pending).status,'cancelled');release(unavailable('unavailable'));await new Promise(resolve=>setImmediate(resolve));assert.equal(item.calls.length,1);
});

test('client sampled reply guard rejects altered timing source area tokens counts and completeness claims',async()=>{
 const item=setup(),reply=await item.corridor.search(item.input),client=mealRoadContext(item.snapshot,{...context(),now:item.now()}),valid=value=>mealCorridorReplyValid(value,client,WINDOW,1000,{now:item.now()});assert.ok(valid(reply));
 for(const patch of [{scope:'whole-route'},{coverage:'complete'},{radiusMeters:500},{completed:false},{counts:{...reply.counts,queried:2}},{counts:{...reply.counts,planned:4}},{timetableStatus:'partial'},{source:{...reply.source,url:'https://other.example'}},{road:{...reply.road,routeId:'wrong'}},{context:{...reply.context,departureDate:'2026-10-04'}},{fetchedAt:new Date(START+1).toISOString()},{expiresAt:new Date(Date.parse(reply.expiresAt)+1).toISOString()},{areas:reply.areas.slice(0,2)},{results:reply.results.slice(0,2)},{areas:[...reply.areas,reply.areas[0]]}])assert.equal(valid({...reply,...patch}),false);
 for(const patch of [{token:'bad'},{token:reply.areas[1].token},{searchInstant:'2026-10-03T10:46:00Z'},{samples:['middle','late']},{point:{...reply.areas[0].point,coordinates:[reply.areas[0].point.coordinates[0],reply.areas[0].point.coordinates[1]+1e-6]}}]){const altered=structuredClone(reply);altered.areas[0]={...altered.areas[0],...patch};altered.results[0].area=structuredClone(altered.areas[0]);assert.equal(valid(altered),false);}
 const tiny=structuredClone(reply);tiny.areas[0].point.coordinates[1]+=7e-15;tiny.results[0].area=structuredClone(tiny.areas[0]);assert.ok(valid(tiny));const capturedMismatch=structuredClone(reply);capturedMismatch.results[0].area.point.coordinates[1]+=7e-15;assert.equal(valid(capturedMismatch),false);
 const invented=structuredClone(reply);invented.results[0].candidates[0].rating=4.5;assert.equal(valid(invented),false);
});

test('partial client evidence cannot be promoted to complete or used with altered failed-group provenance',async()=>{
 const item=setup({outcomes:['ready','busy','no-data']}),reply=await item.corridor.search(item.input),client=mealRoadContext(item.snapshot,{...context(),now:item.now()}),valid=value=>mealCorridorReplyValid(value,client,WINDOW,1000,{now:item.now()});assert.ok(valid(reply));assert.equal(valid({...reply,status:'ready',completed:true}),false);
 for(const patch of [{candidates:[reply.results[0].candidates[0]]},{fetchedAt:new Date(START).toISOString()},{expiresAt:reply.expiresAt},{area:reply.areas[0]},{scope:'food-anywhere'}]){const changed=structuredClone(reply);changed.results[1]={...changed.results[1],...patch};assert.equal(valid(changed),false);}
});

test('HTTP sampled meal endpoint validates scope and spaces actual source queries by at least two seconds',async()=>{
 const item=setup({realClock:true}),api=createLiveTripServices({env:{},now:item.now,restaurants:item.provider}),registered=api.register(source(),{origin,destination}),input={...item.input,quoteToken:registered.quoteToken},server=createApp({env:{},now:item.now,liveServices:api});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`,path='/api/meal-corridor/search',post=(body=input,headers={},suffix='')=>fetch(base+path+suffix,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
 try{
  assert.equal((await fetch(base+path)).status,405);assert.equal((await post(input,{'content-type':'text/plain'})).status,415);assert.equal((await post(input,{},'?q=cafe')).status,400);assert.equal((await post(input,{origin:'https://foreign.example'})).status,403);assert.equal((await post(input,{'sec-fetch-site':'cross-site'})).status,403);assert.equal((await post({...input,coordinates:[0,0]})).status,400);assert.equal((await post({...input,padding:'x'.repeat(17000)})).status,413);assert.equal(item.calls.length,0);
  const response=await post(input,{origin:base});assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);const reply=await response.json();assert.equal(reply.status,'ready');assert.equal(item.calls.length,3);for(let index=1;index<item.calls.length;index++)assert.ok(item.calls[index].wall-item.calls[index-1].wall>=2000);assert.deepEqual(reply.counts,{planned:3,queried:3,completed:3});
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});


test('meal corridor spaces source calls after asynchronous validation overhead',async()=>{
 const item=setup(),starts=[];
 const mealService={corridorAreas:request=>item.mealService.corridorAreas(request),search:async request=>{if(!starts.length)item.advance(7);starts.push(item.wallNow());return item.mealService.search(request);}};
 const corridor=createMealCorridorService({mealService,provider:item.provider,now:item.now,wallNow:item.wallNow,wait:item.wait,lane:{active:false}});
 const reply=await corridor.search(item.input);assert.equal(reply.status,'ready');assert.equal(starts.length,3);assert.ok(starts.every((at,index)=>index===0||at-starts[index-1]>=2000));assert.deepEqual(reply.counts,{planned:3,queried:3,completed:3});
});
