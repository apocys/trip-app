import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMealRoadContext,deriveMealRoadArea} from '../public/meal-road-position.mjs';
import {mealRoadContext,mealAreaReplyValid,mealRestaurantsReplyValid} from '../public/meal-road-search.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createApp} from '../server/app.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-areas.mjs';

const START=Date.parse('2026-10-03T08:00:00Z'),WINDOW='2026-10-03:lunch',TOKEN='a'.repeat(32);
const origin={label:'TEST ONLY Origin street',coordinates:[2.3,48.85]},destination={label:'TEST ONLY Destination street',coordinates:[3,48.85]};
const distance=points=>Math.round(points.slice(1).reduce((sum,point,index)=>sum+angle(vector(points[index]),vector(point))*R,0));
const step=(points,durationSeconds,stepIndex,type)=>({legIndex:0,stepIndex,durationSeconds,distanceMeters:distance(points),geometry:{type:'LineString',coordinates:points},maneuver:{type}});
function road(){
 const points=[origin.coordinates,[2.4,48.85],destination.coordinates],steps=[step(points.slice(0,2),10800,0,'depart'),step(points.slice(1),3600,1,'continue'),step([points.at(-1),points.at(-1)],0,2,'arrive')],distanceMeters=steps.reduce((sum,row)=>sum+row.distanceMeters,0);
 return {id:'test-timed-food-road',distanceMeters,durationSeconds:14400,legs:[{distanceMeters,durationSeconds:14400}],geometry:{type:'LineString',coordinates:points},guidance:{status:'ready',steps}};
}
function context(extra={}){return {departureDate:'2026-10-03',schedule:{...emptyTripSchedule([]),departureTime:'11:00'},stops:[],mealPreferences:defaultMealPreferences(),...extra};}
function preview(route=road(),fetchedAt=START){return {status:'ready',dataMode:'provider-reference',providerMode:'reference',origin:structuredClone(origin),destination:structuredClone(destination),waypoints:[],source:ROUTE_SOURCE,fetchedAt:new Date(fetchedAt).toISOString(),routes:[route]};}
function setup({provider,source=preview(),entryRequest={origin,destination},entryExpiry=START+900000}={}){
 let clock=START;const calls=[],entry={routes:source.routes,result:source,request:entryRequest,expiresAt:entryExpiry};
 const restaurants=provider??createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,init)=>{
  const query=new URLSearchParams(init.body).get('data');calls.push(query);const match=/around:\d+,([^,]+),([^)]+)/.exec(query);
  return Response.json({elements:[{type:'node',id:501,lat:Number(match[1]),lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY Road lunch','addr:street':'Source street',phone:'+33123456789',opening_hours:'12:00-14:00',cuisine:'vegetarian'}}]});
 }});
 const service=createMealRoadSearchService({now:()=>clock,provider:restaurants,getRouteEntry:input=>{assert.equal(input.quoteToken,TOKEN);return entry;}}),input={quoteToken:TOKEN,routeId:road().id,windowId:WINDOW,context:context()};
 const result={...source,quoteToken:TOKEN,quoteExpiresAt:new Date(entryExpiry).toISOString()},snapshot={origin:structuredClone(origin),destination:structuredClone(destination),result,selectedRouteId:road().id,stops:[],historical:false};
 return {service,input,entry,snapshot,restaurants,calls,setClock:value=>{clock=value;},now:()=>clock};
}

test('meal road area follows step speeds inside the dated lunch window without inserting a venue',()=>{
 const source=road(),input=context(),before=structuredClone({source,input}),reply=deriveMealRoadArea(source,input,WINDOW);
 assert.equal(reply.status,'ready');assert.equal(reply.area.searchInstant,'2026-10-03T10:45:00.000Z');assert.equal(reply.area.windowStartInstant,'2026-10-03T10:00:00.000Z');assert.equal(reply.area.windowEndInstant,'2026-10-03T12:00:00.000Z');
 assert.equal(reply.area.elapsedSeconds,6300);assert.equal(reply.area.minimumMinutes,30);assert.equal(reply.area.timeZone,'Europe/Paris');assert.equal(reply.area.legIndex,0);assert.equal(reply.area.planningBasis,'provider-step-time');assert.equal(reply.area.approximate,true);assert.equal(reply.area.entranceVerified,false);
 assert.ok(Math.abs(reply.area.point.coordinates[0]-(2.3+.1*6300/10800))<1e-6,'position lies inside the slow first step, not at the whole-road distance fraction');
 assert.doesNotMatch(JSON.stringify(reply),/rating|costCents|booking|availability/);assert.deepEqual({source,input},before);
 reply.area.point.coordinates[0]=99;assert.deepEqual({source,input},before);
});

test('meal context is exact, detached and rejects impossible dates and hidden fields',()=>{
 const input=context(),value=normalizeMealRoadContext(input);value.mealPreferences.lunch.start='11:30';assert.equal(input.mealPreferences.lunch.start,'12:00');
 const hidden=context();Object.defineProperty(hidden,'coordinates',{value:[0,0]});
 for(const raw of [null,[],{...input,coordinates:[0,0]},hidden,{...input,departureDate:'2026-02-30'},{...input,departureDate:'03/10/2026'},{...input,schedule:{...input.schedule,freeText:'secret'}},{...input,mealPreferences:{...input.mealPreferences,minimumMinutes:0}},{...input,stops:[{}]}])assert.throws(()=>normalizeMealRoadContext(raw));
});

test('meal positions use explicit DST dates and reject ambiguous or nonexistent departure time',()=>{
 for(const [departureDate,expected] of [['2026-03-29','2026-03-29T10:45:00.000Z'],['2026-10-25','2026-10-25T11:45:00.000Z']]){
  const reply=deriveMealRoadArea(road(),context({departureDate}),`${departureDate}:lunch`);assert.equal(reply.status,'ready');assert.equal(reply.area.searchInstant,expected);assert.equal(reply.area.elapsedSeconds,6300);
 }
 for(const departureDate of ['2026-03-29','2026-10-25'])assert.equal(deriveMealRoadArea(road(),context({departureDate,schedule:{...emptyTripSchedule([]),departureTime:'02:30'}}),`${departureDate}:lunch`).status,'window-unavailable');
});

test('timed meal area accounts for a declared waypoint break and rejects a forged source waypoint',()=>{
 const waypoint={label:'TEST ONLY Planned pause',coordinates:[2.4,48.85]},stop={id:'planned-pause',point:waypoint,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null},source=preview(),route=source.routes[0];
 route.guidance.steps=[step([origin.coordinates,waypoint.coordinates],3600,0,'depart'),step([waypoint.coordinates,waypoint.coordinates],0,1,'arrive'),{...step([waypoint.coordinates,destination.coordinates],10800,0,'depart'),legIndex:1},{...step([destination.coordinates,destination.coordinates],0,1,'arrive'),legIndex:1}];
 route.legs=[{distanceMeters:route.guidance.steps[0].distanceMeters,durationSeconds:3600},{distanceMeters:route.guidance.steps[2].distanceMeters,durationSeconds:10800}];source.waypoints=[waypoint];
 const schedule={...emptyTripSchedule([stop]),departureTime:'11:00'};schedule.stops[0].breakMinutes=45;const raw=context({stops:[stop],schedule}),item=setup({source,entryRequest:{origin,destination,waypoints:[waypoint]}}),reply=item.service.area({...item.input,context:raw});
 assert.equal(reply.status,'ready');assert.equal(reply.area.legIndex,1);assert.equal(reply.area.searchInstant,'2026-10-03T11:07:30.000Z');assert.equal(reply.area.elapsedSeconds,1350);assert.ok(Math.abs(reply.area.point.coordinates[0]-2.475)<1e-6);
 const forged=structuredClone(raw);forged.stops[0].point.coordinates=[0,0];assert.throws(()=>item.service.area({...item.input,context:forged}));assert.equal(item.calls.length,0);
});

test('missing or malformed timing cannot create a provider-search position or distance fallback',async()=>{
 for(const change of [value=>delete value.guidance,value=>value.guidance.status='unavailable',value=>value.guidance.steps.reverse(),value=>value.guidance.steps[1].geometry.coordinates[0]=[2.4,49],value=>value.guidance.steps[0].durationSeconds=0]){
  const source=preview();change(source.routes[0]);const item=setup({source}),reply=item.service.area(item.input);assert.equal(reply.status,'position-unknown');assert.equal(reply.area,null);assert.equal(item.calls.length,0);assert.equal(reply.areaToken,undefined);
 }
 for(const mode of ['packed','skip']){const preferences=defaultMealPreferences();preferences.lunch.mode=mode;const item=setup(),reply=item.service.area({...item.input,context:context({mealPreferences:preferences})});assert.equal(reply.status,'window-unavailable');assert.equal(reply.area,null);assert.equal(item.calls.length,0);}
 const item=setup();assert.equal(item.service.area({...item.input,windowId:'2026-10-03:dinner'}).status,'window-unavailable');assert.equal(item.calls.length,0);
});

test('meal area service authorizes only exact current road context and source-selected meal window',()=>{
 const item=setup();
 for(const patch of [{coordinates:[0,0]},{query:'cafe'},{url:'https://private.example'},{routeId:'unknown'},{quoteToken:'invalid'},{windowId:'lunch'},{windowId:'2026-10-03:snack'},{context:{...context(),coordinates:[0,0]}},{context:context({stops:[{id:'forged',point:origin,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}],schedule:{...emptyTripSchedule([]),stops:[{stopId:'forged',breakMinutes:30,nextDepartureLocal:null}]}})}])assert.throws(()=>item.service.area({...item.input,...patch}));
 assert.equal(item.calls.length,0);const area=item.service.area(item.input);assert.match(area.area.token,/^[A-Za-z0-9_-]{32}$/);assert.equal(area.expiresAt,new Date(START+900000).toISOString());
});

test('meal restaurant query uses a private immutable area rather than client location or context',async()=>{
 const item=setup(),reply=item.service.area(item.input),expected=structuredClone(reply),token=reply.area.token;
 reply.area.point.coordinates[0]=99;reply.context.schedule.departureTime='18:00';reply.context.mealPreferences.lunch.mode='skip';reply.road.routeId='forged-road';reply.source.name='Forged';
 const result=await item.service.search({mealAreaToken:token,radiusMeters:1000});assert.equal(result.status,'ready');assert.deepEqual(result.area,expected.area);assert.deepEqual(result.context,expected.context);assert.deepEqual(result.road,expected.road);assert.equal(result.scope,'meal-road-area');assert.equal(result.radiusMeters,1000);assert.equal(item.calls.length,1);
 assert.equal(result.candidates[0].openingStatus,'unknown');assert.equal(result.candidates[0].dietarySuitability,'unknown');assert.equal(result.candidates[0].rating,null);
 result.area.point.coordinates[0]=98;result.context.schedule.departureTime='20:00';const cached=await item.service.search({mealAreaToken:token,radiusMeters:1000});assert.deepEqual(cached.area,expected.area);assert.deepEqual(cached.context,expected.context);assert.equal(cached.fetchedAt,result.fetchedAt);assert.equal(cached.expiresAt,result.expiresAt);assert.equal(cached.fromCache,true);
});

test('meal restaurant search rejects free coordinates, foreign tickets, URLs and extra context before source calls',async()=>{
 const item=setup(),reply=item.service.area(item.input),input={mealAreaToken:reply.area.token,radiusMeters:1000};
 for(const patch of [{coordinates:[0,0]},{context:context()},{quoteToken:TOKEN},{query:'cafe'},{url:'https://private.example'},{mealAreaToken:'z'.repeat(32)},{radiusMeters:3000},{radiusMeters:'1000'}])await assert.rejects(()=>item.service.search({...input,...patch}));
 const other=setup();await assert.rejects(()=>other.service.search(input));assert.equal(item.calls.length,0);assert.equal(other.calls.length,0);
});

test('original road source clock limits derived area lifetime instead of refreshing on token issuance',async()=>{
 const item=setup({source:preview(road(),START-899000)}),reply=item.service.area(item.input);assert.equal(reply.expiresAt,new Date(START+1000).toISOString());assert.equal(reply.fetchedAt,new Date(START-899000).toISOString());item.setClock(START+1000);assert.throws(()=>item.service.area(item.input));await assert.rejects(()=>item.service.search({mealAreaToken:reply.area.token,radiusMeters:1000}));assert.equal(item.calls.length,0);
 for(const source of [{...preview(),fetchedAt:new Date(START+1).toISOString()},{...preview(),dataMode:'sample'},{...preview(),source:{name:'Other',url:'https://unapproved.example'}},{...preview(),origin:{...origin,coordinates:[0,0]}}]){const bad=setup({source});assert.throws(()=>bad.service.area(bad.input));assert.equal(bad.calls.length,0);}
});

test('source search held across road expiry discards every candidate and clock',async()=>{
 let release;const provider={capabilities:()=>({}),query:()=>new Promise(resolve=>{release=resolve;})},item=setup({provider}),reply=item.service.area(item.input),pending=item.service.search({mealAreaToken:reply.area.token,radiusMeters:1000});
 item.setClock(START+900001);release({status:'ready',fetchedAt:new Date(START).toISOString(),candidates:[{name:'Discard me'}]});const result=await pending;assert.equal(result.status,'expired');assert.deepEqual(result.candidates,[]);assert.equal(result.fetchedAt,null);assert.equal(result.expiresAt,null);
});

test('restaurant evidence retains its original age and never gains a new source lifetime',async()=>{
 for(const fetchedAt of [START-900000,START+1]){
  const provider={capabilities:()=>({}),query:async()=>({status:'ready',fetchedAt:new Date(fetchedAt).toISOString(),candidates:[{name:'Discard me'}]})},item=setup({provider}),reply=item.service.area(item.input),result=await item.service.search({mealAreaToken:reply.area.token,radiusMeters:500});assert.equal(result.status,'expired');assert.deepEqual(result.candidates,[]);
 }
 const item=setup(),reply=item.service.area(item.input),first=await item.service.search({mealAreaToken:reply.area.token,radiusMeters:500});item.setClock(START+1000);const cached=await item.service.search({mealAreaToken:reply.area.token,radiusMeters:500});assert.equal(cached.fetchedAt,first.fetchedAt);assert.equal(cached.expiresAt,first.expiresAt);assert.equal(cached.fromCache,true);
});

test('client meal context binds fresh ordered roads and revokes timing and food-profile identity',()=>{
 const item=setup(),options={...context(),now:START},first=mealRoadContext(item.snapshot,options);assert.ok(first);
 assert.notEqual(first.identity,mealRoadContext(item.snapshot,{...options,foodPreferences:['vegan']}).identity);
 assert.notEqual(first.identity,mealRoadContext(item.snapshot,{...options,schedule:{...options.schedule,departureTime:'10:00'}}).identity);
 assert.notEqual(first.identity,mealRoadContext(item.snapshot,{...options,mealPreferences:{...options.mealPreferences,minimumMinutes:45}}).identity);
 assert.equal(mealRoadContext(item.snapshot,{...options,online:false}),null);assert.equal(mealRoadContext(item.snapshot,{...options,now:START+900000}),null);
 for(const snapshot of [{...item.snapshot,historical:true},{...item.snapshot,origin:{...origin,coordinates:[0,0]}},{...item.snapshot,selectedRouteId:'wrong'},{...item.snapshot,result:{...item.snapshot.result,waypoints:[origin]}},{...item.snapshot,result:{...item.snapshot.result,dataMode:'sample'}}])assert.equal(mealRoadContext(snapshot,options),null);
 const snapshot=structuredClone(item.snapshot);snapshot.origin.id='origin-source-id';snapshot.origin.source=ROUTE_SOURCE;snapshot.destination.id='destination-source-id';snapshot.destination.source=ROUTE_SOURCE;assert.ok(mealRoadContext(snapshot,options));
 const captured=structuredClone(first),original=structuredClone(item.snapshot);first.selected.geometry.coordinates[0][0]=99;first.requestBase.context.mealPreferences.lunch.start='11:00';assert.deepEqual(item.snapshot,original);assert.equal(captured.requestBase.context.mealPreferences.lunch.start,'12:00');
});

test('client area guard recomputes source position and rejects altered clocks, timing, context or source',()=>{
 const item=setup(),client=mealRoadContext(item.snapshot,{...context(),now:START}),reply=item.service.area(item.input);assert.ok(mealAreaReplyValid(reply,client,WINDOW,{now:START}));
 for(const patch of [{status:'position-unknown'},{road:{...reply.road,routeId:'wrong'}},{context:context({schedule:{...emptyTripSchedule([]),departureTime:'10:00'}})},{source:{...reply.source,url:'https://other.example'}},{fetchedAt:new Date(START+1).toISOString()},{expiresAt:new Date(START+900001).toISOString()}])assert.equal(mealAreaReplyValid({...reply,...patch},client,WINDOW,{now:START}),false);
 for(const patch of [{token:'bad'},{id:'2026-10-03:dinner'},{legIndex:1},{elapsedSeconds:6301},{searchInstant:'2026-10-03T10:46:00.000Z'},{minimumMinutes:0},{point:{...reply.area.point,coordinates:[0,0]}},{planningBasis:'distance-only'},{entranceVerified:true},{approximate:false},{secret:'unbound'}])assert.equal(mealAreaReplyValid({...reply,area:{...reply.area,...patch}},client,WINDOW,{now:START}),false);
 assert.equal(mealAreaReplyValid(reply,client,'2026-10-03:dinner',{now:START}),false);assert.equal(mealAreaReplyValid(reply,client,WINDOW,{now:START+900000}),false);
 const changed=mealRoadContext(item.snapshot,{...context(),mealPreferences:{...defaultMealPreferences(),minimumMinutes:45},now:START});assert.equal(mealAreaReplyValid(reply,changed,WINDOW,{now:START}),false);
});

test('client area recomputation tolerates browser floating-point drift only within five millimetres',()=>{
 const item=setup(),client=mealRoadContext(item.snapshot,{...context(),now:START}),reply=item.service.area(item.input),point=reply.area.point;
 // Actual Node/Chromium regression: 45.775002943080665 versus
 // 45.77500294308067 at longitude 4.834987893345818, one latitude ulp.
 const ulp=45.77500294308067-45.775002943080665,latitudeDelta=metres=>metres/R*180/Math.PI;
 assert.ok(ulp>0);
 for(const delta of [ulp,latitudeDelta(.001),latitudeDelta(.004)]){
  const area={...reply.area,point:{...point,coordinates:[point.coordinates[0],point.coordinates[1]+delta]}};
  assert.notEqual(area.point.coordinates[1],point.coordinates[1]);assert.ok(mealAreaReplyValid({...reply,area},client,WINDOW,{now:START}));
 }
 for(const delta of [latitudeDelta(.006),1e-6])assert.equal(mealAreaReplyValid({...reply,area:{...reply.area,point:{...point,coordinates:[point.coordinates[0],point.coordinates[1]+delta]}}},client,WINDOW,{now:START}),false);
 for(const replacement of [null,[],{...point,coordinates:null},{...point,coordinates:[point.coordinates[0]]},{...point,coordinates:[...point.coordinates,0]},{...point,coordinates:[point.coordinates[0],NaN]},{...point,coordinates:[181,point.coordinates[1]]},{...point,secret:'unbound'},{...point,label:'Different area'}])assert.equal(mealAreaReplyValid({...reply,area:{...reply.area,point:replacement}},client,WINDOW,{now:START}),false);
 for(const patch of [{secret:'unbound'},{elapsedSeconds:reply.area.elapsedSeconds+1},{minimumMinutes:31},{planningBasis:'distance-only'}])assert.equal(mealAreaReplyValid({...reply,area:{...reply.area,...patch}},client,WINDOW,{now:START}),false);
});

test('restaurant recomputation accepts tiny source-area drift while captured area and token stay exact',async()=>{
 const item=setup(),client=mealRoadContext(item.snapshot,{...context(),now:START}),area=item.service.area(item.input),reply=await item.service.search({mealAreaToken:area.area.token,radiusMeters:1000}),point=area.area.point,ulp=45.77500294308067-45.775002943080665;
 for(const delta of [ulp,.001/R*180/Math.PI]){
  const capture={...area.area,point:{...point,coordinates:[point.coordinates[0],point.coordinates[1]+delta]}},matching={...reply,area:capture};
  assert.ok(mealRestaurantsReplyValid(matching,client,capture,1000,{now:START}));
  assert.equal(mealRestaurantsReplyValid(matching,client,area.area,1000,{now:START}),false,'reply point must equal its captured source area exactly');
  assert.equal(mealRestaurantsReplyValid(reply,client,capture,1000,{now:START}),false,'the recomputation allowance must not widen captured area equality');
  assert.equal(mealRestaurantsReplyValid({...matching,area:{...capture,token:'z'.repeat(32)}},client,capture,1000,{now:START}),false);
 }
 const shifted={...area.area,point:{...point,coordinates:[point.coordinates[0],point.coordinates[1]+1e-6]}};assert.equal(mealRestaurantsReplyValid({...reply,area:shifted},client,shifted,1000,{now:START}),false);
 for(const patch of [{point:{...point,coordinates:[...point.coordinates,0]}},{point:{...point,secret:'unbound'}},{secret:'unbound'},{searchInstant:'2026-10-03T10:46:00.000Z'}]){const capture={...area.area,...patch};assert.equal(mealRestaurantsReplyValid({...reply,area:capture},client,capture,1000,{now:START}),false);}
});

test('client restaurant guard binds exact timed area and rejects unsupported availability, cost or ratings claims',async()=>{
 const item=setup(),client=mealRoadContext(item.snapshot,{...context(),now:START}),area=item.service.area(item.input),reply=await item.service.search({mealAreaToken:area.area.token,radiusMeters:1000});assert.ok(mealRestaurantsReplyValid(reply,client,area.area,1000,{now:START}));
 for(const patch of [{scope:'selected-stop'},{radiusMeters:500},{area:{...reply.area,token:'z'.repeat(32)}},{road:{...reply.road,routeId:'wrong'}},{context:context({departureDate:'2026-10-04'})},{source:{...reply.source,url:'https://other.example'}},{fetchedAt:new Date(START+1).toISOString()},{expiresAt:new Date(START+900001).toISOString()},{status:'no-data'},{candidates:[...reply.candidates,...reply.candidates]}])assert.equal(mealRestaurantsReplyValid({...reply,...patch},client,area.area,1000,{now:START}),false);
 for(const patch of [{rating:4.5},{costCents:1500},{openingStatus:'open'},{dietarySuitability:'vegetarian'},{entranceVerified:true},{coordinates:[0,0]},{distanceMeters:1000},{sourceUrl:'https://other.example'},{website:'javascript:alert(1)'}])assert.equal(mealRestaurantsReplyValid({...reply,candidates:[{...reply.candidates[0],...patch}]},client,area.area,1000,{now:START}),false);
 const wrongArea={...area.area,point:{...area.area.point,coordinates:[0,0]}};assert.equal(mealRestaurantsReplyValid({...reply,area:wrongArea},client,wrongArea,1000,{now:START}),false);
 assert.equal(mealRestaurantsReplyValid(reply,client,area.area,3000,{now:START}),false);assert.equal(mealRestaurantsReplyValid(reply,client,area.area,1000,{now:START+900000}),false);
 assert.ok(mealRestaurantsReplyValid({...reply,status:'no-data',candidates:[]},client,area.area,1000,{now:START}));
});

test('HTTP meal endpoints enforce JSON, method, origin and private source scope',async()=>{
 const item=setup(),api=createLiveTripServices({env:{},now:item.now,restaurants:item.restaurants}),registered=api.register(preview(),{origin,destination}),input={...item.input,quoteToken:registered.quoteToken};
 const server=createApp({env:{},now:item.now,liveServices:api});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`,post=(path,body,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
 try{
  for(const path of ['/shared/road-stops.mjs','/shared/road-sphere.mjs']){const response=await fetch(base+path);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/javascript/);}
  assert.equal((await fetch(base+'/shared/planner.mjs')).status,404);assert.equal((await fetch(base+'/shared/road-areas.mjs')).status,404);
  for(const path of ['/api/meal-areas','/api/meal-restaurants/search']){
   assert.equal((await fetch(base+path)).status,405);assert.equal((await post(path,input,{'content-type':'text/plain'})).status,415);assert.equal((await post(`${path}?coordinates=0,0`,input)).status,400);assert.equal((await post(path,input,{origin:'https://foreign.example'})).status,403);assert.equal((await post(path,{...input,coordinates:[0,0]})).status,400);
  }
  const areaResponse=await post('/api/meal-areas',input,{origin:base});assert.equal(areaResponse.status,200);assert.match(areaResponse.headers.get('cache-control'),/no-store/);const area=await areaResponse.json();assert.equal(area.status,'ready');assert.equal(item.calls.length,0);
  const searchResponse=await post('/api/meal-restaurants/search',{mealAreaToken:area.area.token,radiusMeters:1000},{origin:base});assert.equal(searchResponse.status,200);assert.match(searchResponse.headers.get('cache-control'),/no-store/);const result=await searchResponse.json();assert.equal(result.status,'ready');assert.equal(result.scope,'meal-road-area');assert.equal(result.candidates.length,1);assert.equal(item.calls.length,1);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
