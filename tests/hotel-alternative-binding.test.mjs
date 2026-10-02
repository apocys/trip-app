import test from 'node:test';
import assert from 'node:assert/strict';
import {liveHotelQuoteDetails} from '../public/live-planner.mjs';
import {itineraryHotelOptions,retainItineraryHotelQuotes} from '../public/itinerary-comparison-ui.mjs';

const now=1800000000000,iso=n=>new Date(now+n).toISOString();
const query={checkin:'2027-01-16',checkout:'2027-01-17',adults:2,children:[],rooms:1,guestNationality:'FR'};
const hotel=()=>({id:'hotel-one',name:'TEST ONLY Hotel',address:'TEST ONLY public address',coordinates:null,sandbox:false,sourceUrl:'https://docs.liteapi.travel/reference/get_data-hotel',offers:[{id:'offer-one',roomName:'TEST ONLY Room',checkin:query.checkin,checkout:query.checkout,sandbox:false,occupancyConfirmed:true}]});
const rates=()=>({status:'ready',environment:'production',sandbox:false,fetchedAt:iso(0),quoteToken:'q'.repeat(32),quoteExpiresAt:iso(600000),detailExpiresAt:iso(600000),roadExpiresAt:iso(900000),hotels:[hotel()]});
const detail=()=>({status:'ready',environment:'production',sandbox:false,fetchedAt:iso(-500000),sourceUrl:'https://docs.liteapi.travel/reference/get_data-hotel',hotel:{...hotel(),name:'TEST ONLY verified hotel',coordinates:[2.4,48.8],phone:'+33123456789'}});
const stay=()=>({id:'stay-one',kind:'stay',point:{label:'TEST ONLY Hotel',coordinates:[2.4,48.8]},reservation:'planned',checkin:query.checkin,checkout:query.checkout,phone:null,sourceUrl:null,party:{adults:2,children:0,rooms:1}});

test('only fresh matching supplier details can fill missing rate coordinates',()=>{
 const source=rates(),reply=detail(),merged=liveHotelQuoteDetails(source,new Map([['hotel-one',reply]]),{now});
 assert.deepEqual(merged.hotels[0].coordinates,[2.4,48.8]);assert.equal(merged.hotels[0].pointExpiresAt,iso(100000));assert.equal(merged.hotels[0].phone,'+33123456789');assert.equal(source.hotels[0].coordinates,null);assert.deepEqual(merged.hotels[0].offers,source.hotels[0].offers);
 for(const mutate of [v=>v.fetchedAt=iso(-600000),v=>v.fetchedAt=iso(1),v=>v.sandbox=true,v=>v.environment='sandbox',v=>v.status='unavailable',v=>v.hotel.id='another-hotel',v=>v.sourceUrl='https://example.com/wrong-source',v=>v.hotel.coordinates=[181,48]]){
  const invalid=detail();mutate(invalid);assert.equal(liveHotelQuoteDetails(source,new Map([['hotel-one',invalid]]),{now}).hotels[0].coordinates,null);
 }
});

test('known supplier points cannot be retargeted by a detail response or carry another point contact',()=>{
 const source=rates();source.hotels[0].coordinates=[2.4,48.8];source.hotels[0].phone='+33111111111';
 const reply=detail();reply.hotel.coordinates=[2.5,48.9];reply.hotel.phone='+33222222222';
 const merged=liveHotelQuoteDetails(source,new Map([['hotel-one',reply]]),{now});
 assert.deepEqual(merged.hotels[0].coordinates,[2.4,48.8]);assert.equal(merged.hotels[0].phone,'+33111111111');
});

test('collected quote choices retain the original detail-point deadline',()=>{
 const source=rates(),merged=liveHotelQuoteDetails(source,new Map([['hotel-one',detail()]]),{now});
 let records=retainItineraryHotelQuotes([],source,query,{now});assert.equal(itineraryHotelOptions(records[0].result,query,[stay()],{now}).length,0);
 records=retainItineraryHotelQuotes(records,merged,query,{now});assert.deepEqual(records[0].result.hotels[0].coordinates,[2.4,48.8]);
 assert.equal(records[0].result.hotels[0].phone,'+33123456789');assert.equal(itineraryHotelOptions(records[0].result,query,[stay()],{now})[0].expiry,now+100000);
 const renewed=structuredClone(merged);renewed.hotels[0].pointExpiresAt=iso(600000);records=retainItineraryHotelQuotes(records,renewed,query,{now:now+50000});
 assert.equal(itineraryHotelOptions(records[0].result,query,[stay()],{now:now+100000}).length,0);
});
