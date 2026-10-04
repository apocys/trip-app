import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {validateHotelQuery} from '../server/hotels.mjs';
import {createEvPriceProvider,EV_PRICE_SOURCE} from '../server/ev-prices.mjs';

// TEST ONLY source-shaped responses, fixed clock and loopback HTTP. No paid providers.
const START=Date.parse('2026-10-04T08:00:00Z'),iso=time=>new Date(time).toISOString(),VEHICLE='46adf982-4e41-431b-833a-dfa89b484c71',TARIFF='c6adf982-4e41-431b-833a-dfa89b484c75';
const hotel={checkin:'2026-10-05',checkout:'2026-10-06',adults:1,children:[],rooms:1,guestNationality:'FR'};
const ev={stationId:'test-station',vehicleId:VEHICLE,socStart:20,socEnd:80,startTimeMinutes:720};
const hotelBad=[{checkin:'garbage'},{checkin:'2026-02-30'},{checkout:'2026-10-05'},{checkin:'2026-09-01'},{adults:0},{adults:'1'},{rooms:5},{rooms:2},{children:[18]},{children:[null]},{guestNationality:'fr'},{radiusKm:0}];
const evBad=[{socStart:-1},{socStart:80},{socEnd:101},{socEnd:'80'},{socStart:null},{startTimeMinutes:-1},{startTimeMinutes:1440},{startTimeMinutes:1.5},{vehicleId:'bad-model'},{tariffIds:['bad-tariff']},{tariffIds:[TARIFF,TARIFF]},{maxMonthlyFees:-1},{maxMonthlyFees:'5'},{language:'de'}];
async function fixture(t){
 let clock=START;const calls={hotels:0,catalog:0,tariff:0},now=()=>clock,validation=createEvPriceProvider({env:{},now});
 const live=createLiveTripServices({env:{TRIP_CHARGEPRICE_CACHE_APPROVED:'true'},now,hotels:{query:async input=>{validateHotelQuery(input,clock);calls.hotels++;return {status:'ready',fetchedAt:iso(clock),hotels:[{id:'test-hotel',offers:[]}]};},detail:async()=>({status:'ready',hotel:{id:'test-hotel'}}),capabilities:()=>({})},vehicleCatalog:{query:async()=>{calls.catalog++;return {status:'ready',vehicles:[{id:VEHICLE,label:'TEST ONLY EV'}]};}},evPrices:{capabilities:()=>({cacheApproved:true}),query:async input=>{await validation.query(input);calls.tariff++;return {status:'ready',...input,observedAt:iso(clock),sourceUrl:EV_PRICE_SOURCE,offers:[{tariffId:TARIFF,currency:'EUR',startTimeMinutes:input.startTimeMinutes,monthlyFeeCents:0,monthlyMinSpendCents:0,eligibility:'unknown',pointEstimates:[{plug:'ccs',powerKw:150,sessionCents:1800,energyKwh:30,durationMinutes:30,isAveragePrice:false,noPriceReason:null}]}]};}}});
 const road=live.register({status:'ready',fetchedAt:iso(clock),routes:[{id:'test-road',distanceMeters:100000,durationSeconds:3600,legs:[{distanceMeters:100000,durationSeconds:3600}],geometry:{type:'LineString',coordinates:[[4.8,45.7],[2.3,48.8]]}}]}),anchor=live.stops({quoteToken:road.quoteToken,routeId:'test-road',maxDailyDrivingHours:6,departureDate:'2026-10-05'}).anchors[0],discovered=live.registerCharging({status:'ready',fetchedAt:iso(clock),stations:[{id:'test-station',name:'TEST ONLY charging',coordinates:[2.3,48.87]}]});
 const inputs={hotel:{...hotel,anchorToken:anchor.anchorToken},ev:{...ev,stationToken:discovered.stationToken}},paths={hotel:'/api/hotels/search',ev:'/api/ev/session-estimates'},server=createApp({env:{},now,liveServices:live});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 const post=(kind,input=inputs[kind])=>fetch(`http://127.0.0.1:${server.address().port}${paths[kind]}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
 async function fill(kind){let first;for(let i=0;i<(kind==='hotel'?200:100);i++){const result=await live[kind==='hotel'?'hotelSearch':'evEstimate'](inputs[kind]);if(!first)first=result;assert.match(result.detailToken??result.sessionToken,/^[A-Za-z0-9_-]{32}$/);}return first;}
 return {live,calls,inputs,post,fill,advance:ms=>{clock+=ms;}};
}
for(const kind of ['hotel','ev'])for(const full of [false,true])test(`${kind} ${full?'full':'empty'} authority: invalid field values reject before admission and every supplier dispatch`,async t=>{
 const f=await fixture(t);if(full)await f.fill(kind);const before={...f.calls};
 for(const patch of kind==='hotel'?hotelBad:evBad){const response=await f.post(kind,{...f.inputs[kind],...patch});assert.equal(response.status,400,JSON.stringify(patch));assert.equal((await response.json()).error.code,kind==='hotel'?'INVALID_HOTEL_QUERY':'INVALID_PROVIDER_REQUEST');assert.deepEqual(f.calls,before,'invalid values must not call hotel, vehicle or tariff suppliers');}
});
for(const kind of ['hotel','ev'])test(`${kind} full authority: source identity, original expiry and cancellation take precedence over values and capacity`,async t=>{
 const f=await fixture(t),first=await f.fill(kind),before={...f.calls},bad={...f.inputs[kind],...(kind==='hotel'?{checkin:'garbage'}:{socStart:-1})};
 const forged=await f.post(kind,{...bad,...(kind==='hotel'?{anchorToken:'X'.repeat(32)}:{stationToken:'X'.repeat(32)})});assert.equal(forged.status,400);assert.equal((await forged.json()).error.code,'INVALID_PROVIDER_REQUEST');assert.deepEqual(f.calls,before);
 const controller=new AbortController();controller.abort();await assert.rejects(()=>f.live[kind==='hotel'?'hotelSearch':'evEstimate'](bad,{signal:controller.signal}),error=>error.name==='AbortError');assert.deepEqual(f.calls,before);
 const saturated=await f.post(kind);assert.equal(saturated.status,429);assert.equal((await saturated.json()).error.code,'PLANNER_CAPACITY');assert.deepEqual(f.calls,before);
 if(kind==='hotel')assert.equal((await f.live.hotelDetail({detailToken:first.detailToken,hotelId:'test-hotel'})).status,'ready');
 f.advance(kind==='hotel'?900000:600000);const expired=await f.post(kind,bad);assert.equal(expired.status,400);assert.equal((await expired.json()).error.code,'INVALID_PROVIDER_REQUEST');assert.deepEqual(f.calls,before);
});
