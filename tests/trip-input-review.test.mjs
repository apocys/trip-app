import test from 'node:test';
import assert from 'node:assert/strict';
import {tripInputReview,prepareTripInputReview,TRIP_REVIEW_ENERGY_FIELDS} from '../public/trip-input-review.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';

function fixture(options={}){
 const f=selectedItineraryFixture(options);f.current.snapshot.historical=false;
 return {f,input:{snapshot:f.current.snapshot,kind:options.kind??'petrol',stops:f.stops,draft:f.draft,context:{...f.current.settings,schedule:f.schedule,stops:f.stops}}};
}
const review=input=>tripInputReview(input,{now:CLOCK});
test('independent energy and journey failures are reported together without fabricating values',()=>{
 const {input}=fixture();input.draft.capacity='';input.draft.priorDaily='';input.context.schedule.departureTime=null;input.context.schedule.stops[0].breakMinutes=null;input.draft.joint=false;
 const before=structuredClone(input),result=review(input);
 assert.equal(result.status,'needs-input');
 for(const path of ['capacity','priorDaily','departureTime','stop.0.breakMinutes','joint'])assert.ok(result.fields.includes(path),path);
 assert.ok(!result.fields.includes('stop.0.pause'));assert.equal(new Set(result.fields).size,result.fields.length);assert.deepEqual(input,before);
});
test('valid alternative offers are reviewable despite unknown ordinary activity clocks',()=>{
 const {input}=fixture();input.draft.stops[0].pause='';input.context.schedule.stops[0].activitySeconds=null;
 const result=review(input);assert.equal(result.status,'reviewable');assert.deepEqual(result.fields,[]);assert.ok(result.timingIssues.some(row=>row.code==='activity-missing'));assert.equal(result.expiry,CLOCK+900000);
 result.issues.push({code:'tamper',fields:[]});assert.equal(review(input).issues.length,0);
});
test('blank and explicit zero assumptions retain projector boundaries and relationships',()=>{
 const {input}=fixture();input.draft.initial='0';input.draft.reserve='0';input.draft.minimum='0';input.draft.timeValue='0';input.draft.maxExtra='0';assert.equal(review(input).status,'reviewable');
 input.draft.capacity='0';input.draft.consumption='0';input.draft.minimumBreak='0';input.draft.priorContinuous='1';
 const result=review(input);for(const path of ['capacity','consumption','minimumBreak','priorContinuous'])assert.ok(result.fields.includes(path),path);
});
test('injected clock controls road and declared fuel freshness without global time',()=>{
 const {input}=fixture({source:true});assert.equal(review(input).status,'reviewable');
 const sourceExpired=tripInputReview(input,{now:CLOCK+300000});assert.equal(sourceExpired.status,'needs-input');assert.ok(sourceExpired.fields.includes('stop.0.offer.1.sourceChoice'));
 assert.equal(tripInputReview(input,{now:CLOCK+900000}).status,'blocked');assert.equal(tripInputReview(input,{now:CLOCK,online:false}).reason,'offline');
 for(const mutate of [value=>value.snapshot.historical=true,value=>value.stops[0].point.coordinates[0]=9,value=>value.snapshot.result.source.url='http://example.com']){
  const detached=structuredClone(input);mutate(detached);assert.equal(review(detached).status,'blocked');
 }
});
test('departure and stay DST gaps and overlaps identify editable clock paths',()=>{
 for(const [date,status]of [['2026-03-29','local-time-invalid'],['2026-10-25','local-time-ambiguous']]){
  const {input}=fixture();input.context.departureDate=date;input.context.schedule.departureTime='02:30';const result=review(input);
  assert.ok(result.fields.includes('departureTime'));assert.ok(result.issues.some(row=>row.code===status));
 }
 const {input}=fixture({overnight:true});input.context.schedule.stops[0].nextDepartureLocal='2026-10-25T02:30';
 assert.ok(review(input).fields.includes('stop.0.nextDepartureLocal'));
 input.context.schedule.stops[0].nextDepartureLocal=null;assert.ok(review(input).fields.includes('stop.0.nextDepartureLocal'));
 const invalid=fixture().input;invalid.context.schedule.departureTime='25:00';assert.ok(review(invalid).fields.includes('departureTime'));assert.ok(!review(invalid).fields.includes('stop.0.breakMinutes'));
});
test('required arrival windows remain unknown until explicit local clocks are provided',()=>{
 const {input}=fixture();Object.assign(input.draft.destinationWindow,{required:true,earliest:'',latest:''});let result=review(input);
 assert.ok(result.fields.includes('destinationWindow.earliest'));assert.ok(result.fields.includes('destinationWindow.latest'));
 Object.assign(input.draft.destinationWindow,{earliest:'2026-10-25T02:30',latest:'2026-10-25T03:30'});result=review(input);assert.ok(result.fields.includes('destinationWindow.earliest'));
 Object.assign(input.draft.destinationWindow,{earliest:'2026-10-03T11:00',latest:'2026-10-03T10:00'});assert.ok(review(input).issues.some(row=>row.code==='arrival-window-order'));
});
test('ordinary chronology uncertainty is reported without claiming kernel feasibility',()=>{
 const {input}=fixture({overnight:true});input.context.schedule.stops[0].nextDepartureLocal='2026-10-03T08:00';
 const result=review(input);assert.equal(result.status,'reviewable');assert.ok(result.timingIssues.some(row=>row.code==='departure-before-arrival'));
});
test('save checks repairs globals and keeps every detailed current-trip declaration detached',()=>{
 const {input}=fixture({overnight:true});input.draft.capacity='';input.draft.priorDaily='';input.draft.joint=false;input.context.schedule.departureTime=null;input.context.schedule.stops[0].nextDepartureLocal=null;
 const before=structuredClone(input),prepared=prepareTripInputReview(input,{energy:{capacity:'10',priorDaily:'0'},departureTime:'08:00'},{now:CLOCK});
 assert.equal(prepared.draft.joint,true);assert.equal(prepared.review.status,'needs-input');assert.ok(prepared.review.fields.includes('stop.0.nextDepartureLocal'));
 assert.deepEqual(prepared.draft.stops,before.draft.stops);assert.deepEqual(prepared.draft.destinationWindow,before.draft.destinationWindow);assert.deepEqual(prepared.schedule.stops,before.context.schedule.stops);assert.deepEqual(input,before);
 prepared.draft.stops[0].cost='999';prepared.schedule.stops[0].nextDepartureLocal='2026-10-04T09:00';assert.deepEqual(input,before);
});
test('strict patch rejects injected source, numbers, unknown fields, malformed globals and clocks',()=>{
 const {input}=fixture();assert.ok(Object.isFrozen(TRIP_REVIEW_ENERGY_FIELDS));
 for(const patch of [{energy:{capacity:10},departureTime:'08:00'},{energy:{inventoryPrice:'1'},departureTime:'08:00'},{energy:{capacity:'10'},departureTime:'08:00',snapshot:{}},{energy:{capacity:''},departureTime:'08:00'},{energy:{initial:'11'},departureTime:'08:00'},{energy:{priorContinuous:'1'},departureTime:'08:00'},{energy:{},departureTime:'25:00'},{energy:{},departureTime:null},{energy:{},departureTime:'02:30'}]){
  const candidate=structuredClone(input);if(patch.departureTime==='02:30')candidate.context.departureDate='2026-10-25';assert.throws(()=>prepareTripInputReview(candidate,patch,{now:CLOCK}),TypeError);
 }
 const getter={};Object.defineProperty(getter,'capacity',{enumerable:true,get(){throw new Error('must not execute');}});assert.throws(()=>prepareTripInputReview(input,{energy:getter,departureTime:'08:00'},{now:CLOCK}),TypeError);
 assert.throws(()=>prepareTripInputReview(input,{energy:{},departureTime:'08:00'},{now:CLOCK+900000}),TypeError);
});
test('unvalidated globals cannot be saved through a structurally malformed timing context',()=>{
 const {input}=fixture();input.context.schedule.stops[0].breakMinutes='bad';input.draft.priorDaily='bad';
 assert.throws(()=>prepareTripInputReview(input,{energy:{},departureTime:'08:00'},{now:CLOCK}),TypeError);
 assert.equal(review(input).status,'needs-input');assert.ok(review(input).fields.includes('stop.0.breakMinutes'));
});
test('valid save checks preserve reported fuel confirmations and offer choices',()=>{
 const {input}=fixture({source:true}),before=structuredClone(input);
 const prepared=prepareTripInputReview(input,{energy:{timeValue:'12.50'},departureTime:'08:30'},{now:CLOCK});
 assert.equal(prepared.review.status,'reviewable');assert.deepEqual(prepared.draft.stops,before.draft.stops);assert.deepEqual(input,before);
});
test('EV session eligibility and fresh amounts use the same independent projector',()=>{
 const {input}=fixture({kind:'ev',source:true});assert.equal(review(input).status,'reviewable');input.draft.priorDaily='';input.draft.stops[0].offers[1].eligible=false;
 const result=review(input);assert.ok(result.fields.includes('priorDaily'));assert.ok(result.fields.includes('stop.0.offer.1.eligible'));
 input.draft.priorDaily='0';input.draft.stops[0].offers[1].eligible=true;
 const prepared=prepareTripInputReview(input,{energy:{timeValue:'0'},departureTime:'08:00'},{now:CLOCK});assert.equal(prepared.review.status,'reviewable');assert.deepEqual(prepared.draft.stops,input.draft.stops);
});
test('local review and valid save checks never call providers',()=>{
 const {input}=fixture(),previous=globalThis.fetch;let calls=0;globalThis.fetch=()=>{calls++;throw new Error('network forbidden');};
 try{assert.equal(review(input).status,'reviewable');assert.equal(prepareTripInputReview(input,{energy:{timeValue:'0'},departureTime:'08:00'},{now:CLOCK}).review.status,'reviewable');assert.equal(calls,0);}finally{globalThis.fetch=previous;}
});
