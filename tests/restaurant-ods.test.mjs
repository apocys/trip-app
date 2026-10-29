import test from 'node:test';
import assert from 'node:assert/strict';
import {createRestaurantProvider,restaurantConfiguration,RESTAURANT_ENDPOINT} from '../server/restaurants.mjs';
import {RESTAURANT_ODS_SOURCE} from '../public/restaurant-source.mjs';
import {PlanningLimitError} from '../server/request-lifetime.mjs';

const ENDPOINT='https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/osm-france-food-service/records';
const SELECT='name,type,meta_osm_id,meta_osm_url,meta_geo_point,cuisine,opening_hours,phone,website,meta_name_com';
const START=Date.parse('2026-10-29T12:00:00Z'),area={coordinates:[2.35,48.85],radiusMeters:1000};
const row=(id=1,changes={})=>({name:'TEST ONLY Cafe '+id,type:'restaurant',meta_osm_id:String(id),meta_osm_url:'https://www.openstreetmap.org/node/'+id,meta_geo_point:{lon:2.35,lat:48.85},cuisine:null,opening_hours:null,phone:null,website:null,meta_name_com:'TEST ONLY Paris',...changes});
const payload=(rows=[row()],total=rows.length)=>({total_count:total,results:rows});
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};}
function fixture(options={}){let clock=START,calls=0;const lanes={},captured=[];const source=createRestaurantProvider({env:{TRIP_RESTAURANT_FORMAT:'ods-france'},lanes,now:()=>clock,...options,fetchImpl:async(url,init)=>{calls++;captured.push({url,init});return options.fetchImpl?options.fetchImpl(url,init):Response.json(payload());}});return{source,lanes,captured,get calls(){return calls;},advance(ms){clock+=ms;},setClock(value){clock=value;}};}

test('ODS is explicit fixed development format and production cannot enable it',async()=>{
 assert.equal(restaurantConfiguration({}).endpoint,RESTAURANT_ENDPOINT);
 const config=restaurantConfiguration({TRIP_RESTAURANT_FORMAT:'ods-france'});assert.equal(config.endpoint,ENDPOINT);assert.equal(config.enabled,true);assert.equal(config.format,'ods-france');
 assert.throws(()=>restaurantConfiguration({TRIP_RESTAURANT_FORMAT:'unknown'}));
 for(const endpoint of ['https://other.example/records',ENDPOINT])assert.throws(()=>restaurantConfiguration({TRIP_RESTAURANT_FORMAT:'ods-france',TRIP_RESTAURANT_ENDPOINT:endpoint}));
 const f=fixture({env:{NODE_ENV:'production',TRIP_RESTAURANT_FORMAT:'ods-france',TRIP_RESTAURANTS_ENABLED:'true',TRIP_RESTAURANT_SOURCE_APPROVED:'true'},budget:{reserve(){throw Error('Must not reserve');}}});assert.equal(f.source.capabilities().enabled,false);assert.equal((await f.source.query(area)).status,'disabled');assert.equal((await f.source.queryMany([area])).results[0].status,'disabled');assert.equal(f.calls,0);assert.equal(f.lanes.requests,0);
 for(const host of ['maps.mail.ru','sub.maps.mail.ru'])assert.throws(()=>restaurantConfiguration({NODE_ENV:'production',TRIP_RESTAURANT_ENDPOINT:'https://'+host+'/osm/tools/overpass/api/interpreter',TRIP_RESTAURANTS_ENABLED:'true',TRIP_RESTAURANT_SOURCE_APPROVED:'true'}));
});

test('eighteen exact areas share one bounded fixed GET and one restaurant permit',async()=>{
 let permits=0;const inputs=Array.from({length:18},(_,i)=>({coordinates:[2.35+i*.0001,48.85],radiusMeters:[500,1000,2000][i%3]})),f=fixture();
 const result=await f.source.queryMany(inputs,{allowance:{check(){},admit(provider){assert.equal(provider,'restaurants');return{commit(){permits++;},release(){}};}}});
 assert.equal(f.calls,1);assert.equal(permits,1);assert.equal(result.supplierAttempts,1);assert.equal(result.results.length,18);assert(result.results.every(value=>value.status==='ready'));assert.equal(f.lanes.requests,1);assert.equal(f.lanes.bytes,131072);assert.equal(f.lanes.cache.size,18);
 const {url,init}=f.captured[0],parsed=new URL(url);assert.equal(parsed.origin+parsed.pathname,ENDPOINT);assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.body,undefined);assert.equal(parsed.searchParams.get('limit'),'80');assert.equal(parsed.searchParams.get('select'),SELECT);const where=parsed.searchParams.get('where');assert.match(where,/type IN \('restaurant','fast_food','cafe'\)/);assert.equal([...where.matchAll(/within_distance\(/g)].length,18);for(const input of inputs)assert(where.includes(`geom'POINT(${input.coordinates.join(' ')})', ${input.radiusMeters}m)`));assert.deepEqual([...parsed.searchParams.keys()].sort(),['limit','select','where']);
});

test('reported dataset points and exact OSM identities retain unknown claims and selected nullable fields',async()=>{
 const f=fixture({fetchImpl:async()=>Response.json(payload([row(1,{name:' \u202eTEST ONLY Lunch\u0000 ',cuisine:['pizza','italian'],opening_hours:'Mo-Fr 12:00-14:00',phone:'+33 (1) 23 45 67 89',website:'https://restaurant.example/',vegetarian:'yes',stars:5}),row(2,{meta_osm_url:'https://www.openstreetmap.org/way/2',type:'cafe'}),row(3,{meta_osm_url:'https://www.openstreetmap.org/relation/3'})]))});
 const result=await f.source.query(area);assert.equal(result.status,'ready');assert.deepEqual(result.source,RESTAURANT_ODS_SOURCE);assert.equal(result.osmBaseAt,null);assert(result.candidates.every(value=>value.pointBasis==='dataset-point'&&value.rating===null&&value.costCents===null&&value.openingStatus==='unknown'&&value.dietarySuitability==='unknown'&&value.entranceVerified===false));assert.deepEqual(result.candidates.map(value=>value.osm.type),['node','relation','way']);const item=result.candidates[0];assert.equal(item.name,'TEST ONLY Lunch');assert.equal(item.cuisine,'pizza;italian');assert.equal(item.openingHours,'Mo-Fr 12:00-14:00');assert.equal(item.phone,'+33123456789');assert.equal(item.website,'https://restaurant.example/');assert.equal(item.address,'TEST ONLY Paris');assert.equal(f.source.capabilities().source.name,RESTAURANT_ODS_SOURCE.name);
});

test('one union response is projected by exact distance for each area and filtered kinds stay absent',async()=>{
 const second={coordinates:[2.5,48.85],radiusMeters:500},f=fixture({fetchImpl:async()=>Response.json(payload([row(1),row(2,{meta_geo_point:{lon:2.5,lat:48.85}}),row(3,{meta_geo_point:{lon:3,lat:49}}),row(4,{type:'bar'}),row(5,{name:null})]))});
 const result=await f.source.queryMany([area,second]);assert.deepEqual(result.results.map(value=>value.candidates.map(item=>item.osm.id)),[[1],[2]]);assert(result.results.every(value=>value.candidates[0].distanceMeters===0));assert.equal(f.calls,1);
});

test('global result truncation is disclosed for every area without invented per-area completeness',async()=>{
 const rows=Array.from({length:80},(_,i)=>row(i+1,{meta_geo_point:{lon:2.35+i*.000001,lat:48.85}})),f=fixture({fetchImpl:async()=>Response.json(payload(rows,100))});const result=await f.source.queryMany([area,{coordinates:[2.5,48.85],radiusMeters:500}]);assert.equal(result.results[0].truncated,true);assert.equal(result.results[0].candidates.length,12);assert.equal(result.results[1].status,'unavailable');assert.equal(result.results[1].truncated,false);assert.equal(result.results[1].candidates.length,0);assert.equal(result.results[1].fetchedAt,null);assert.equal(result.results[1].osmBaseAt,null);assert.equal(f.lanes.cache.size,1);
});

test('short fixed pages cannot publish or cache count-inconsistent supplier evidence',async()=>{
 for(const total of [3,100]){const f=fixture({fetchImpl:async()=>Response.json(payload([row()],total))}),result=await f.source.queryMany([area]);assert.equal(result.results[0].status,'unavailable');assert.equal(result.results[0].fetchedAt,null);assert.equal(result.results[0].truncated,false);assert.equal(f.lanes.cache.size,0);assert.equal(f.calls,1);}
});

test('malformed count/envelope, exact identity mismatches, duplicate identities and invalid points fail atomically',async t=>{
 const invalid=[null,{results:[]},{total_count:'1',results:[row()]},payload([row()],0),payload([row()],1.5),payload(Array.from({length:81},(_,i)=>row(i+1))),payload([row(1,{meta_osm_id:'2'})]),payload([row(1,{meta_osm_id:'01'})]),payload([row(1,{meta_osm_url:'https://other.example/node/1'})]),payload([row(1,{meta_osm_url:'https://www.openstreetmap.org/node/1?q=x'})]),payload([row(1,{meta_osm_url:'https://www.openstreetmap.org/node/1/'})]),payload([row(1,{meta_geo_point:{lon:'2.35',lat:48.85}})]),payload([row(),row()]),payload([row(1,{cuisine:{secret:'invalid'}})])];
 for(let i=0;i<invalid.length;i++)await t.test('invalid '+i,async()=>{const f=fixture({fetchImpl:async()=>Response.json(invalid[i])}),result=await f.source.queryMany([area,{coordinates:[2.351,48.85],radiusMeters:1000}]);assert(result.results.every(value=>value.status==='unavailable'&&value.fetchedAt===null));assert.equal(f.lanes.cache.size,0);assert.equal(f.calls,1);assert.equal(f.lanes.requests,1);assert.equal(f.lanes.bytes,131072);});
});

test('HTTP failures, oversized headers/streams, malformed JSON and timeout preserve source failure and spend',async t=>{
 const suppliers=[async()=>new Response('failure',{status:502}),async()=>new Response('{}',{headers:{'content-length':'131073'}}),async()=>new Response('x'.repeat(131073)),async()=>new Response('{bad'),async(_url,init)=>new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true}))];
 for(let i=0;i<suppliers.length;i++)await t.test('failure '+i,async()=>{const f=fixture({timeoutMs:15,fetchImpl:suppliers[i]});assert.equal((await f.source.query(area)).status,'unavailable');assert.equal(f.lanes.cache.size,0);assert.equal(f.lanes.requests,1);assert.equal(f.lanes.bytes,131072);assert.equal(f.calls,1);});
});

test('duplicate input areas coalesce cold work, preserve input order and original detached cache clocks',async()=>{
 const b={coordinates:[2.3501,48.85],radiusMeters:1000},f=fixture(),result=await f.source.queryMany([b,area,b]);assert.equal(f.calls,1);assert.equal(f.lanes.cache.size,2);assert.equal([...new URL(f.captured[0].url).searchParams.get('where').matchAll(/within_distance\(/g)].length,2);assert.equal(result.results.length,3);result.results[0].candidates[0].name='changed';assert.notEqual(result.results[2].candidates[0].name,'changed');f.advance(1000);const warm=await f.source.queryMany([area,b]);assert.equal(warm.supplierAttempts,0);assert.equal(warm.cacheHits,2);assert.equal(f.calls,1);assert(warm.results.every(value=>value.fromCache&&value.fetchedAt===new Date(START).toISOString()));f.advance(899000);assert.equal((await f.source.query(area)).fromCache,false);assert.equal(f.calls,2);
});

test('cancelled held request spends once, remains busy until drain and cannot publish late rows', {timeout:3000},async()=>{
 const begun=deferred(),held=deferred(),controller=new AbortController();let supplierSignal;const f=fixture({fetchImpl:async(_url,init)=>{supplierSignal=init.signal;begun.resolve();return held.promise;}});const work=f.source.queryMany([area],{signal:controller.signal});void work.catch(()=>{});await begun.promise;const pending=[...f.lanes.pending.values()][0];controller.abort();await assert.rejects(work,{name:'AbortError'});assert.equal(supplierSignal.aborted,true);assert.equal((await f.source.queryMany([{coordinates:[2.36,48.85],radiusMeters:1000}])).results[0].status,'busy');held.resolve(Response.json(payload()));await pending.drain;assert.equal(f.lanes.cache.size,0);assert.equal(f.lanes.requests,1);assert.equal(f.lanes.active,false);
});

test('edit authority and immutable source clocks reject stale result without weakening reservations',async()=>{
 let valid=true;const f=fixture({fetchImpl:async()=>{valid=false;return Response.json(payload());}});await assert.rejects(f.source.queryMany([area],{check(){if(!valid)throw new PlanningLimitError('PLANNING_OPERATION');}}),{code:'PLANNING_OPERATION'});assert.equal(f.lanes.cache.size,0);assert.equal(f.lanes.requests,1);
 const limited=fixture({dailyRequestLimit:1});assert.equal((await limited.source.query(area)).status,'ready');limited.advance(2000);assert.equal((await limited.source.query({...area,radiusMeters:500})).status,'budget-exhausted');limited.source.clear();assert.equal((await limited.source.query(area)).status,'budget-exhausted');assert.equal(limited.calls,1);
});


test('complete empty source is observed no-data, while an empty capped single area is never cached',async()=>{
 const empty=fixture({fetchImpl:async()=>Response.json(payload([]))});const first=await empty.source.query(area);assert.equal(first.status,'no-data');assert.equal(first.truncated,false);assert.equal(first.fetchedAt,new Date(START).toISOString());empty.advance(1000);assert.equal((await empty.source.query(area)).fromCache,true);assert.equal(empty.calls,1);
 const capped=fixture({fetchImpl:async()=>Response.json(payload(Array.from({length:80},(_,index)=>row(index+1,{meta_geo_point:{lon:3,lat:49}})),100))});const absent=await capped.source.query(area);assert.equal(absent.status,'unavailable');assert.equal(absent.truncated,false);assert.equal(absent.fetchedAt,null);assert.equal(absent.osmBaseAt,null);assert.equal(capped.lanes.cache.size,0);
});

test('coalesced ODS subscribers share one request while independent cancellation cannot revoke the survivor',{timeout:3000},async()=>{
 const started=deferred(),held=deferred(),controller=new AbortController(),b={coordinates:[2.3501,48.85],radiusMeters:1000},f=fixture({fetchImpl:async()=>{started.resolve();return held.promise;}});
 const cancelled=f.source.queryMany([area,b],{signal:controller.signal});void cancelled.catch(()=>{});await started.promise;const survivor=f.source.queryMany([b,area]);controller.abort();await assert.rejects(cancelled,{name:'AbortError'});held.resolve(Response.json(payload()));const result=await survivor;assert.equal(result.joined,true);assert.equal(result.supplierAttempts,1);assert(result.results.every(value=>value.status==='ready'));assert.equal(f.calls,1);assert.equal(f.lanes.requests,1);
});
