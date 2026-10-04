import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';

const START=Date.parse('2026-10-02T12:00:00Z');
const road={id:'test-road',distanceMeters:100000,durationSeconds:7200,geometry:{type:'LineString',coordinates:[[2,48],[3,47]]}};
const areaQuery=quoteToken=>({quoteToken,routeId:road.id,maxDailyDrivingHours:6,departureDate:'2026-10-03'});
const hotelQuery=anchorToken=>({anchorToken,checkin:'2026-10-03',checkout:'2026-10-04',adults:2,children:[],rooms:1,guestNationality:'FR'});
function fixture({sourceAge=0,query=null,detail=null}={}){
 let time=START;
 const calls={search:0,detail:0};
 const hotels={capabilities:()=>({configured:true}),query:async input=>{calls.search++;return query?query(input,()=>time,value=>{time=value;}):{status:'ready',fetchedAt:new Date(time).toISOString(),hotels:[{id:'test-hotel',offers:[]}]};},detail:async input=>{calls.detail++;return detail?detail(input,()=>time,value=>{time=value;}):{status:'ready',hotel:{id:input.hotelId,phone:'+33123456789'}};}};
 const api=createLiveTripServices({env:{},now:()=>time,hotels});
 const result=api.register({status:'ready',fetchedAt:new Date(START-sourceAge).toISOString(),routes:[structuredClone(road)]});
 return {api,result,calls,setTime:value=>{time=value;}};
}

test('Stay areas issued late cannot renew the parent road deadline or reach a hotel provider after it',async()=>{
 const f=fixture();f.setTime(START+840000);
 const area=f.api.stops(areaQuery(f.result.quoteToken)).anchors[0];
 f.setTime(START+900000);
 await assert.rejects(()=>f.api.hotelSearch(hotelQuery(area.anchorToken)));
 assert.equal(f.calls.search,0);
});

test('Cached source age, rather than fresh ticket issuance, bounds stay area searches',async()=>{
 const f=fixture({sourceAge:840000});
 const area=f.api.stops(areaQuery(f.result.quoteToken)).anchors[0];
 f.setTime(START+60000);
 await assert.rejects(()=>f.api.hotelSearch(hotelQuery(area.anchorToken)));
 assert.equal(f.calls.search,0);
 assert.throws(()=>f.api.stops(areaQuery(f.result.quoteToken)));
});

for(const status of ['ready','unavailable'])test(`A ${status} hotel reply crossing road expiry cannot publish new quote/detail tickets`,async()=>{
 const f=fixture({query:async(_input,_getTime,setTime)=>{setTime(START+900000);return {status,hotels:[{id:'test-hotel',offers:[]}]};}});
 const area=f.api.stops(areaQuery(f.result.quoteToken)).anchors[0];
 f.setTime(START+899999);
 await assert.rejects(()=>f.api.hotelSearch(hotelQuery(area.anchorToken)));
 assert.equal(f.calls.search,1);
});

test('Fresh returned contacts keep exact identity but their detail access cannot outlive the parent road',async()=>{
 const f=fixture();f.setTime(START+840000);
 const area=f.api.stops(areaQuery(f.result.quoteToken)).anchors[0];
 const result=await f.api.hotelSearch(hotelQuery(area.anchorToken));
 const input={detailToken:result.detailToken,hotelId:'test-hotel'};
 const detail=await f.api.hotelDetail(input);assert.equal(detail.hotel.id,'test-hotel');
 f.setTime(START+900000);
 await assert.rejects(()=>f.api.hotelDetail(input));
 assert.equal(f.calls.detail,1);
});

test('A delayed hotel contact response crossing the road deadline is rejected after its one explicit call',async()=>{
 const f=fixture({detail:async(input,_getTime,setTime)=>{setTime(START+900000);return {status:'ready',hotel:{id:input.hotelId,phone:'+33123456789'}};}});
 f.setTime(START+840000);
 const area=f.api.stops(areaQuery(f.result.quoteToken)).anchors[0];
 const result=await f.api.hotelSearch(hotelQuery(area.anchorToken));
 f.setTime(START+899999);
 await assert.rejects(()=>f.api.hotelDetail({detailToken:result.detailToken,hotelId:'test-hotel'}));
 assert.equal(f.calls.detail,1);
});

test('Unrelated road capacity cannot revoke a live parent road or its fresh hotel area',async()=>{
 const f=fixture();const area=f.api.stops(areaQuery(f.result.quoteToken)).anchors[0];
 for(let i=1;i<100;i++)f.api.register({status:'ready',fetchedAt:new Date(START).toISOString(),routes:[structuredClone(road)]});
 assert.throws(()=>f.api.register({status:'ready',fetchedAt:new Date(START).toISOString(),routes:[structuredClone(road)]}),error=>error.code==='PLANNER_CAPACITY');
 assert.equal((await f.api.hotelSearch(hotelQuery(area.anchorToken))).status,'ready');
 assert.equal(f.calls.search,1);
});

test('Future or invalid provided road observation times cannot authorize stay areas',()=>{
 const f=fixture();
 for(const fetchedAt of ['invalid',new Date(START+1).toISOString()]){
  const result=f.api.register({status:'ready',fetchedAt,routes:[structuredClone(road)]});
  assert.throws(()=>f.api.stops(areaQuery(result.quoteToken)));
 }
 assert.equal(f.calls.search,0);
 const missing=f.api.register({status:'ready',dataMode:'provider-reference',routes:[structuredClone(road)]});
 assert.throws(()=>f.api.stops(areaQuery(missing.quoteToken)));
});

test('Contact deadlines use original hotel observation age without renewing cached quotes',async()=>{
 const f=fixture({query:async()=>({status:'ready',fetchedAt:new Date(START-300000).toISOString(),hotels:[{id:'test-hotel',offers:[]}]})});
 const area=f.api.stops(areaQuery(f.result.quoteToken)).anchors[0];
 const result=await f.api.hotelSearch(hotelQuery(area.anchorToken));
 assert.equal(result.roadExpiresAt,new Date(START+900000).toISOString());
 assert.equal(result.detailExpiresAt,new Date(START+300000).toISOString());
 f.setTime(START+300000);
 await assert.rejects(()=>f.api.hotelDetail({detailToken:result.detailToken,hotelId:'test-hotel'}));
 assert.equal(f.calls.detail,0);
});

test('Expired road-area HTTP requests return no-store 400 without reaching hotel search',async()=>{
 const f=fixture();f.setTime(START+840000);
 const server=createApp({env:{},now:()=>START,liveServices:f.api});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(undefined)));
 const base=`http://127.0.0.1:${server.address().port}`;
 const post=(path,input)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
 try{
  const areaResponse=await post('/api/trip-stops',areaQuery(f.result.quoteToken));assert.equal(areaResponse.status,200);
  const area=(await areaResponse.json()).anchors[0];assert.equal(area.anchorExpiresAt,new Date(START+900000).toISOString());
  f.setTime(START+900000);
  const response=await post('/api/hotels/search',hotelQuery(area.anchorToken));assert.equal(response.status,400);assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();assert.equal(data.error.code,'INVALID_PROVIDER_REQUEST');assert.equal(data.detailToken,undefined);assert.equal(data.quoteToken,undefined);assert.equal(f.calls.search,0);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(()=>resolve(undefined)));}
});
