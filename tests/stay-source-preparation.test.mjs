import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareStaySources} from '../public/stay-source-preparation.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../server/hotels.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {collectOvernightJourneyQuotes} from '../public/overnight-journeys-ui.mjs';
const clone=structuredClone,iso=offset=>new Date(CLOCK+offset).toISOString();
function setup({nights=2,locked=[],children=1}={}){
 let clock=CLOCK,calls=0;
 const fixture=selectedItineraryFixture({noStops:true}),current=fixture.current;
 current.snapshot.historical=false;current.settings.party.children=children;
 const party=current.settings.party;
 for(const day of locked)current.snapshot.stops.push({id:'locked-'+day,point:{label:'TEST ONLY booked hotel '+day,coordinates:[2+day*.1,48]},kind:'stay',reservation:'confirmed',checkin:`2026-10-0${day+2}`,checkout:`2026-10-0${day+3}`,party:clone(party),phone:'+33123456789',sourceUrl:'https://example.com/hotel'});
 current.schedule.stops=current.snapshot.stops.map(stop=>({stopId:stop.id,breakMinutes:null,nextDepartureLocal:stop.checkout+'T08:00'}));
 current.energyDraft.joint=false;current.mode='roads-stays';current.energyDraft.stops=current.snapshot.stops.map(stop=>({id:stop.id,pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:'stay',pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false}}));
 const request={origin:current.snapshot.origin,destination:current.snapshot.destination,waypoints:current.snapshot.stops.map(stop=>stop.point)};
 const api=createLiveTripServices({env:{},now:()=>clock,hotels:{capabilities:()=>({configured:true}),query:async input=>{calls++;return rates(input);}}});
 const result={...clone(current.snapshot.result),...clone(request),routes:[{...clone(fixture.road),durationSeconds:(nights+1)*4*3600,legs:Array.from({length:request.waypoints.length+1},()=>({distanceMeters:100000,durationSeconds:(nights+1)*4*3600/(request.waypoints.length+1)})),geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(point=>point.coordinates)}}]};
 current.snapshot.result=api.register(result,request);current.sourceExpiry=current.snapshot.result.quoteExpiresAt;
 current.journey={road:{quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId},context:{departureDate:current.settings.departureDate,party:clone(party),stops:clone(current.snapshot.stops),schedule:clone(current.schedule)}};
 const anchors=api.stops({quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId,maxDailyDrivingHours:4,departureDate:current.settings.departureDate}).anchors.filter(row=>row.kind==='overnight-anchor');
 const areas={roadIdentity:liveHotelRoadContext(current.snapshot,{now:CLOCK}).identity,expiry:CLOCK+900000,anchors};
 function rates(input){const normalized=validateHotelQuery(input,clock);return {...normalized,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,fetchedAt:iso(clock-CLOCK),hotels:[1,2,3,4].map(number=>({id:'hotel-'+normalized.checkin+'-'+number,name:'TEST ONLY Hotel '+number,address:'TEST ONLY street',phone:'+33123456789',coordinates:[2+number*.08,48.1],sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'offer-'+number,checkin:normalized.checkin,checkout:normalized.checkout,nights:normalized.nights,occupancies:clone(normalized.occupancies),occupancyConfirmed:true,sandbox:false,price:{currency:'EUR',totalCents:10000*number,retailTotalCents:10000*number,publicPriceCents:10000*number,providerPublicSubtotalCents:10000*number,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true}}]}))};}
 const input={current,areas,guestNationality:'FR',childAges:Array.from({length:children},()=>7),retainedRecords:[]};
 const query=day=>{const anchor=anchors[day-1];return {anchorToken:anchor.anchorToken,checkin:anchor.checkin,checkout:anchor.checkout,adults:party.adults,rooms:party.rooms,children:clone(input.childAges),guestNationality:input.guestNationality};};
 const options={searchHotels:(query)=>api.hotelSearch(query),now:()=>clock};
 return {input,options,api,query,get calls(){return calls;},set clock(value){clock=value;}};
}
test('actual private registered areas and production hotel tickets prepare both nights sequentially without truncating choices',async()=>{
 const state=setup(),before=clone(state.input),queries=[],progress=[];let active=0;
 const result=await prepareStaySources(state.input,{...state.options,onProgress:value=>progress.push(value),searchHotels:async query=>{assert.equal(active++,0);queries.push(clone(query));await Promise.resolve();const response=await state.api.hotelSearch(query);active--;return response;}});
 assert.equal(result.status,'ready');assert.equal(result.observations.length,2);assert.deepEqual(queries,[state.query(1),state.query(2)]);assert.deepEqual(result.nights.map(row=>row.choices.length),[4,4]);assert.equal(result.records.length,2);assert.equal(result.expiry,CLOCK+600000);assert.deepEqual(state.input,before);assert.ok(progress.length>=2);
 result.nights[0].choices[0].point.coordinates[0]=0;assert.deepEqual(state.input,before);assert.equal(result.nights[0].existingStay,null);assert.ok(!JSON.stringify(result).includes('nextDepartureTime'));
});
test('zero and all locked nights need neither guest inference nor provider calls',async()=>{
 for(const config of [{nights:0},{nights:2,locked:[1,2]}]){
  const state=setup(config);delete state.input.guestNationality;delete state.input.childAges;const before=clone(state.input);
  const result=await prepareStaySources(state.input,{now:state.options.now});assert.equal(result.status,'ready');assert.equal(result.observations.length,0);assert.equal(state.calls,0);assert.deepEqual(state.input,before);assert.ok(result.nights.every(row=>row.existingStay?.reservation==='confirmed'));
 }
});
test('confirmed stays are retained exactly and only the missing night is queried',async()=>{
 const state=setup({locked:[1]}),before=clone(state.input.current.snapshot.stops);
 const result=await prepareStaySources(state.input,state.options);assert.equal(state.calls,1);assert.deepEqual(result.nights[0].existingStay,before[0]);assert.equal(result.observations[0].query.anchorToken,state.input.areas.anchors[1].anchorToken);assert.deepEqual(state.input.current.snapshot.stops,before);
});
test('explicit missing or invalid guests produce incomplete with no requests',async()=>{
 for(const patch of [{guestNationality:undefined},{guestNationality:'fr'},{childAges:undefined},{childAges:[]},{childAges:['7']},{childAges:[18]}]){
  const state=setup();Object.assign(state.input,patch);const result=await prepareStaySources(state.input,state.options);assert.equal(result.status,'incomplete');assert.equal(result.reason,'guests');assert.equal(result.observations.length,0);assert.equal(state.calls,0);
 }
});
test('original fresh retained records and all their choices are reused without source renewal',async()=>{
 const state=setup();let records=[];
 for(const day of [1,2]){const result=await state.api.hotelSearch(state.query(day));records=collectOvernightJourneyQuotes(records,result,state.query(day),state.input.areas,state.input.current,{now:CLOCK});}
 state.input.retainedRecords=clone(records);state.clock=CLOCK+1000;
 const result=await prepareStaySources(state.input,{now:state.options.now});assert.equal(state.calls,2);assert.equal(result.observations.length,0);assert.deepEqual(result.records,records);assert.equal(result.expiry,CLOCK+600000);assert.deepEqual(result.nights.map(row=>row.choices.length),[4,4]);assert.equal(result.status,'incomplete');assert.ok(result.nights.every(row=>row.issues.includes('retained-coverage-unknown')));
 state.input.childAges=[8];await assert.rejects(prepareStaySources(state.input,{now:state.options.now}),error=>error.message==='changed');
 state.input.childAges=[7];state.input.guestNationality='GB';await assert.rejects(prepareStaySources(state.input,{now:state.options.now}),error=>error.message==='changed');
 delete state.input.guestNationality;delete state.input.childAges;const missing=await prepareStaySources(state.input,{now:state.options.now});assert.equal(missing.status,'incomplete');assert.equal(missing.reason,'guests');assert.equal(state.calls,2);assert.deepEqual(missing.records,records);
});
test('raw truncated supplier observation remains incomplete after publication and actual retained preparation without a refresh',async()=>{
 const state=setup(),prepared=await prepareStaySources(state.input,{...state.options,searchHotels:async query=>({...await state.api.hotelSearch(query),truncated:true})});
 assert.equal(prepared.status,'incomplete');assert.ok(prepared.nights.every(row=>row.issues.includes('truncated')));assert.ok(prepared.records.every(row=>row.result.truncated===true));
 state.input.retainedRecords=clone(prepared.records);state.clock=CLOCK+1000;
 const retained=await prepareStaySources(state.input,{now:state.options.now,searchHotels:()=>{throw new Error('truncated retained source must not refresh');}});
 assert.equal(retained.status,'incomplete');assert.ok(retained.nights.every(row=>row.issues.includes('truncated')&&row.issues.includes('retained-coverage-unknown')));assert.deepEqual(retained.records,prepared.records);assert.equal(retained.expiry,prepared.expiry);assert.equal(state.calls,2);
});
test('provider failures permit explicit incomplete batches with successful observations, never complete claims',async()=>{
 for(const status of ['disabled','no-data','budget-exhausted','unavailable']){
  const state=setup();let count=0;const result=await prepareStaySources(state.input,{...state.options,searchHotels:query=>++count===1?state.api.hotelSearch(query):Promise.resolve({status})});
  assert.equal(result.status,'incomplete');assert.equal(result.observations.length,1);assert.equal(result.nights[0].choices.length,4);assert.ok(result.nights[1].issues.includes(status));
 }
 const state=setup();let count=0;const result=await prepareStaySources(state.input,{...state.options,searchHotels:query=>++count===1?state.api.hotelSearch(query):Promise.reject(new Error('private provider failure'))});assert.equal(result.status,'incomplete');assert.equal(result.observations.length,1);assert.ok(!JSON.stringify(result).includes('private provider failure'));
});
test('missing points, truncated pools and wrong echoed dates/guests remain explicit incomplete states',async()=>{
 for(const mutate of [r=>r.hotels[0].coordinates=null,r=>r.truncated=true,r=>r.checkin='2026-10-04',r=>r.guestNationality='GB',r=>r.occupancies[0].children=[8],r=>r.hotels[0].offers[0].occupancies[0].children=[8],r=>r.hotels[0].offers[0].occupancyConfirmed=false,r=>r.sandbox=true,r=>r.quoteToken='bad',r=>r.sourceUrl='https://example.com/forged',r=>r.hotels[0].offers.push(...clone(r.hotels[0].offers),...clone(r.hotels[0].offers),...clone(r.hotels[0].offers))]){
  const state=setup({nights:1});const result=await prepareStaySources(state.input,{...state.options,searchHotels:async query=>{const response=await state.api.hotelSearch(query);mutate(response);return response;}});assert.equal(result.status,'incomplete');assert.ok(result.nights[0].issues.length);
 }
});
test('late context changes, original mutation, abort and expiry revoke the entire result',async()=>{
 for(const invalidate of [state=>state.input.current.schedule.departureTime='10:00',state=>state.input.childAges[0]=8,state=>state.input.areas.anchors[0].coordinates[0]=9,state=>state.clock=CLOCK+600000]){
  const state=setup();let count=0;await assert.rejects(prepareStaySources(state.input,{...state.options,searchHotels:async query=>{const response=await state.api.hotelSearch(query);if(++count===2)invalidate(state);return response;}}),TypeError);
 }
 const state=setup(),controller=new AbortController();await assert.rejects(prepareStaySources(state.input,{...state.options,signal:controller.signal,searchHotels:async query=>{const result=await state.api.hotelSearch(query);controller.abort();return result;}}),error=>error.message==='cancelled');
 const changed=setup();let active=true;await assert.rejects(prepareStaySources(changed.input,{...changed.options,isCurrent:()=>active,searchHotels:async query=>{const result=await changed.api.hotelSearch(query);active=false;return result;}}),error=>error.message==='changed');
});
test('source mismatches, unsupported nights and zero-night stay bypass make no requests',async()=>{
 for(const mutate of [state=>state.input.areas.roadIdentity='other',state=>state.input.current.snapshot.historical=true,state=>state.input.areas.expiry=CLOCK,state=>state.input.current.settings.party.adults=3,state=>state.input.areas.anchors.push({...clone(state.input.areas.anchors[1]),day:3}),state=>state.input.areas.anchors=[]]){
  const state=setup({locked:[1]});mutate(state);await assert.rejects(prepareStaySources(state.input,state.options),TypeError);assert.equal(state.calls,0);
 }
});
test('an original point or quote expiry during later work revokes all completed observations',async()=>{
 const state=setup();let count=0;await assert.rejects(prepareStaySources(state.input,{...state.options,searchHotels:async query=>{
  const result=await state.api.hotelSearch(query);if(++count===1)result.hotels[0].pointExpiresAt=iso(1000);else state.clock=CLOCK+1000;return result;
 }}),error=>error.message==='expired');
 const stale=setup({nights:1});await assert.rejects(prepareStaySources(stale.input,{...stale.options,searchHotels:async query=>({...await stale.api.hotelSearch(query),quoteExpiresAt:iso(0)})}),error=>error.message==='expired');
});
test('retention capacity is checked before new searches and existing records stay byte-for-byte unchanged',async()=>{
 const state=setup(),result=await state.api.hotelSearch(state.query(1)),original=collectOvernightJourneyQuotes([],result,state.query(1),state.input.areas,state.input.current,{now:CLOCK})[0];
 state.input.retainedRecords=Array.from({length:24},(_,index)=>{const record=clone(original);record.result.quoteToken=String(index).padStart(32,'q');return record;});
 const before=clone(state.input.retainedRecords),prepared=await prepareStaySources(state.input,state.options);
 assert.equal(prepared.status,'incomplete');assert.equal(prepared.reason,'record-limit');assert.equal(state.calls,1);assert.deepEqual(prepared.records,before);assert.deepEqual(state.input.retainedRecords,before);
 state.input.retainedRecords.push(clone(original));await assert.rejects(prepareStaySources(state.input,state.options),TypeError);assert.equal(state.calls,1);
});
test('legacy retained source DTOs survive another night observation unchanged without coverage assumptions',async()=>{
 const state=setup(),result=await state.api.hotelSearch(state.query(1));
 const legacy={expiry:CLOCK+600000,query:state.query(1),result};state.input.retainedRecords=[clone(legacy)];
 const prepared=await prepareStaySources(state.input,state.options);assert.equal(prepared.status,'incomplete');assert.equal(prepared.observations.length,1);assert.deepEqual(prepared.records[0],legacy);assert.ok(prepared.nights[0].issues.includes('retained-coverage-unknown'));assert.equal(prepared.nights[1].choices.length,4);
});
