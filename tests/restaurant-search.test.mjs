import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {validateRestaurantSearch} from '../server/restaurant-search.mjs';
import {restaurantSearchContext,restaurantSearchReplyValid,restaurantBreakCandidate} from '../public/restaurant-search.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

const START=Date.parse('2026-10-03T12:00:00Z');
const origin={label:'TEST ONLY Origin street',coordinates:[2.30,48.85]},destination={label:'TEST ONLY Destination street',coordinates:[2.34,48.86]};
const waypoint={label:'TEST ONLY Pause street',coordinates:[2.32,48.855]};
const request={origin,destination,waypoints:[waypoint]};
function preview(input=request){const points=[input.origin,...(input.waypoints??[]),input.destination],legs=points.slice(1).map(()=>({distanceMeters:1000,durationSeconds:600}));return {status:'ready',dataMode:'provider-reference',providerMode:'reference',...structuredClone(input),source:ROUTE_SOURCE,fetchedAt:new Date(START).toISOString(),routes:[{id:'test-restaurant-road',distanceMeters:1000*legs.length,durationSeconds:600*legs.length,legs,geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)}}]};}
function setup({provider,source=preview(),registeredRequest=request}={}){
 let clock=START,calls=[];
 const restaurants=provider??createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,init)=>{calls.push(new URLSearchParams(init.body).get('data'));return Response.json({elements:[{type:'node',id:123,lon:waypoint.coordinates[0],lat:waypoint.coordinates[1],tags:{amenity:'restaurant',name:'TEST ONLY Lunch cafe','addr:street':'Pause street',phone:'+33123456789',cuisine:'vegan',opening_hours:'24/7'}}]});}});
 const api=createLiveTripServices({env:{},now:()=>clock,restaurants});const result=api.register(source,registeredRequest);
 const input={quoteToken:result.quoteToken,routeId:source.routes[0].id,at:'waypoint',index:0,radiusMeters:1000};
 const stop={id:'pause',kind:'break',point:waypoint,reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
 const snapshot={origin,destination,stops:[stop],historical:false,selectedRouteId:input.routeId,result};
 return {api,result,input,snapshot,calls,setClock:value=>{clock=value;}};
}

test('restaurant endpoint binds stored precise point and original source clocks to current road',async()=>{
 const {api,input,snapshot,calls,setClock}=setup();const reply=await api.restaurantSearch(input);
 assert.equal(reply.status,'ready');assert.deepEqual(reply.search.point,waypoint);assert.deepEqual(reply.road,{quoteToken:input.quoteToken,routeId:input.routeId});assert.match(calls[0],/around:1000,48.855,2.32/);
 const context=restaurantSearchContext(snapshot,{at:'waypoint',now:START});assert.ok(restaurantSearchReplyValid(reply,context,{now:START}));
 assert.equal(reply.candidates[0].rating,null);assert.equal(reply.candidates[0].openingStatus,'unknown');assert.equal(reply.candidates[0].dietarySuitability,'unknown');
 const candidate=restaurantBreakCandidate(reply.candidates[0]);assert.deepEqual(candidate.point.coordinates,waypoint.coordinates);assert.equal(candidate.phone,'+33123456789');assert.equal(candidate.mealIntent,undefined);
 setClock(START+1000);const cached=await api.restaurantSearch(input);assert.equal(cached.fromCache,true);assert.equal(cached.fetchedAt,reply.fetchedAt);assert.equal(cached.expiresAt,reply.expiresAt);
});

test('strict selected-road search never permits arbitrary location, URL or text queries',async()=>{
 const {api,input,calls}=setup();
 for(const patch of [{coordinates:[0,0]},{query:'restaurant'},{url:'https://private.example'},{radiusMeters:3000},{radiusMeters:'1000'},{at:'anywhere'},{at:'origin',index:1},{index:8},{index:1},{quoteToken:'x'.repeat(32)},{routeId:'unknown'}])await assert.rejects(()=>api.restaurantSearch({...input,...patch}));
 const hidden={...input};Object.defineProperty(hidden,'coordinates',{value:[0,0]});assert.throws(()=>validateRestaurantSearch(hidden));assert.equal(calls.length,0);
});

test('unbound, malformed, stale or unordered registered roads never call restaurant source',async()=>{
 let calls=0;const provider={capabilities:()=>({}),query:async()=>{calls++;return {status:'no-data'};}};
 for(const source of [{...preview(),dataMode:'sample'},{...preview(),fetchedAt:new Date(START+1).toISOString()},{...preview(),waypoints:[]},{...preview(),routes:[{...preview().routes[0],legs:[]}]},{...preview(),source:{url:'https://unapproved.example',name:'Unapproved'}}]){const item=setup({provider,source});await assert.rejects(()=>item.api.restaurantSearch(item.input));}
 const unbound=setup({provider,registeredRequest:null});await assert.rejects(()=>unbound.api.restaurantSearch(unbound.input));
 const stale=setup({provider});stale.setClock(START+900000);await assert.rejects(()=>stale.api.restaurantSearch(stale.input));assert.equal(calls,0);
});

test('a road expiring while the source is held discards all candidates',async()=>{
 let resolve;const provider={capabilities:()=>({}),query:()=>new Promise(done=>{resolve=done;})};const item=setup({provider});const pending=item.api.restaurantSearch(item.input);item.setClock(START+900001);resolve({status:'ready',source:{name:'OpenStreetMap'},fetchedAt:new Date(START).toISOString(),candidates:[{name:'Discard me'}]});const reply=await pending;assert.equal(reply.status,'expired');assert.deepEqual(reply.candidates,[]);assert.equal(reply.fetchedAt,null);
});

test('food reply guards reject mismatched scope, hidden availability claims and stale source data',async()=>{
 const item=setup(),reply=await item.api.restaurantSearch(item.input),context=restaurantSearchContext(item.snapshot,{at:'waypoint',now:START});
 for(const patch of [{search:{...reply.search,radiusMeters:500}},{road:{...reply.road,routeId:'wrong'}},{source:{...reply.source,url:'https://other.example'}},{fetchedAt:new Date(START+1).toISOString()},{expiresAt:new Date(START+900001).toISOString()},{osmBaseAt:new Date(START+1).toISOString()},{status:'no-data'},{candidates:[...reply.candidates,...reply.candidates]}])assert.equal(restaurantSearchReplyValid({...reply,...patch},context,{now:START}),false);
 for(const patch of [{rating:4.5},{costCents:2000},{openingStatus:'open'},{dietarySuitability:'vegan'},{entranceVerified:true},{sourceUrl:'https://wrong.example'},{distanceMeters:500},{coordinates:[0,0]},{pointBasis:'geometry-center'},{name:'\u202eFake'},{website:'javascript:alert(1)'}])assert.equal(restaurantSearchReplyValid({...reply,candidates:[{...reply.candidates[0],...patch}]},context,{now:START}),false);
 assert.equal(restaurantSearchReplyValid({...reply,candidates:[{...reply.candidates[0],website:'https://restaurant.example/'+ 'a'.repeat(350)}]},context,{now:START}),true);
 assert.equal(restaurantSearchReplyValid(reply,context,{now:START+900000}),false);
});

test('client context requires ordered fresh road and preserves profile invalidation',()=>{
 const {snapshot}=setup();snapshot.origin={...snapshot.origin,id:'geocoder-origin',source:ROUTE_SOURCE};snapshot.destination={...snapshot.destination,id:'geocoder-destination',source:ROUTE_SOURCE};const options={at:'waypoint',now:START};const first=restaurantSearchContext(snapshot,options);assert.ok(first);assert.notEqual(first.identity,restaurantSearchContext(snapshot,{...options,foodPreferences:['vegan']}).identity);
 for(const changed of [{...snapshot,historical:true},{...snapshot,origin:{...origin,coordinates:[1,1]}},{...snapshot,stops:[]},{...snapshot,result:{...snapshot.result,waypoints:[]}}])assert.equal(restaurantSearchContext(changed,options),null);
 assert.equal(restaurantSearchContext(snapshot,{...options,online:false}),null);assert.equal(restaurantSearchContext(snapshot,{...options,index:1}),null);
});

test('HTTP restaurant searches enforce JSON, method, origin and exact stored-point scope',async()=>{
 const item=setup(),server=createApp({env:{},now:()=>START,liveServices:item.api});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
 const post=(body,path='/api/restaurants/search',headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
 try{assert.equal((await fetch(base+'/api/restaurants/search')).status,405);assert.equal((await post(item.input,undefined,{'content-type':'text/plain'})).status,415);assert.equal((await post(item.input,'/api/restaurants/search?q=secret')).status,400);assert.equal((await post(item.input,undefined,{origin:'https://foreign.example'})).status,403);assert.equal((await post({...item.input,coordinates:[0,0]})).status,400);const response=await post(item.input,undefined,{origin:base});assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);assert.equal((await response.json()).candidates.length,1);assert.equal(item.calls.length,1);}
 finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
