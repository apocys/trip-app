import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareOvernightJourneys} from '../public/overnight-journeys.mjs';
import {overnightHotelChoices} from '../public/overnight-alternatives.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {itineraryComparisonRequest,itineraryCollectedHotelOptions,captureItineraryPlan} from '../public/itinerary-comparison-ui.mjs';
import {scheduleForStops} from '../public/trip-schedule.mjs';
import {journeyRequestFromDraft} from '../public/energy-plan-ui.mjs';
import {FUEL_ENERGY_SOURCE} from '../public/fuel-energy.mjs';
import {EV_ENERGY_SOURCE} from '../public/ev-energy.mjs';

const time=Date.parse('2026-10-02T08:00:00Z'),iso=offset=>new Date(time+offset).toISOString();
const party={adults:2,children:1,rooms:1};
const point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48]});
const source={name:'OSRM configured road service',url:'https://project-osrm.org/'};
function road(request,index=0){
 const count=request.waypoints.length+1;
 return {status:'ready',sandbox:false,dataMode:'provider-reference',providerMode:'configured',routingProvider:'osrm',source,quoteToken:String(index).padStart(32,'r'),quoteExpiresAt:iso(900000),fetchedAt:iso(0),...structuredClone(request),routes:[{id:index?'road-'+index:'base-road',distanceMeters:count*1000,durationSeconds:64800,legs:Array.from({length:count},()=>({distanceMeters:1000,durationSeconds:64800/count})),geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(row=>row.coordinates)}}]};
}
function blankStop(stop){return {id:stop.id,pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind};}
function setup({existing=[]}={}){
 const origin=point('Origin',2),destination=point('Destination',3),stops=structuredClone(existing);
 const snapshot={historical:false,origin,destination,stops,selectedRouteId:'base-road',result:road({origin,destination,waypoints:stops.map(row=>row.point)})};
 const schedule=scheduleForStops({version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[]},stops);
 const energyDraft={joint:false,capacity:'55',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'',priorDaily:'',minimumBreak:'15',minimumOvernight:'480',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:stops.map(blankStop)};
 const current={mode:'roads-stays',snapshot,schedule,settings:{party,departureDate:'2026-10-02',preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120}},journey:{road:{quoteToken:snapshot.result.quoteToken,routeId:snapshot.selectedRouteId},context:{departureDate:'2026-10-02',schedule,party,stops}},energyDraft,sourceExpiry:iso(900000),staySelections:{}};
 const anchors=[1,2].map(day=>({day,kind:'overnight-anchor',coordinates:[2+day*.3,48],checkin:`2026-10-0${day+1}`,checkout:`2026-10-0${day+2}`,planningBasis:'provider-step-time',estimatedDrivingSeconds:21600,detourStatus:'unverified',approximate:true,anchorToken:String(day).padStart(32,'a'),anchorExpiresAt:iso(600000)}));
 const areas={roadIdentity:liveHotelRoadContext(snapshot,{now:time}).identity,expiry:time+600000,anchors};
 const hotelRecords=anchors.map((anchor,index)=>{
  const query={anchorToken:anchor.anchorToken,checkin:anchor.checkin,checkout:anchor.checkout,adults:2,rooms:1,children:[7],guestNationality:'FR'};
  const result={status:'ready',environment:'production',sandbox:false,quoteToken:String(index).padStart(32,'h'),quoteExpiresAt:iso(600000),fetchedAt:iso(0),roadExpiresAt:iso(600000),detailExpiresAt:iso(600000),hotels:[1,2,3].map(number=>({id:`hotel-${index}-${number}`,name:`TEST ONLY Hotel ${index}-${number}`,address:`${number} Test street`,coordinates:[2.1+index*.4+number*.05,48],pointExpiresAt:iso(500000),phone:'+33123456789',sourceUrl:`https://example.com/hotel-${index}-${number}`,sandbox:false,offers:[{id:`offer-${index}-${number}`,roomName:'Family room',checkin:anchor.checkin,checkout:anchor.checkout,occupancyConfirmed:true,sandbox:false,price:{complete:true,totalCents:10000*number,currency:'EUR'}}]}))};
  return {expiry:time+600000,query,result};
 });
 const proposals=[0,1].map(index=>({nights:hotelRecords.map((record,night)=>({anchorToken:anchors[night].anchorToken,choiceKey:overnightHotelChoices(record.result,record.query,{now:time})[index].key,beforeStopId:null}))}));
 return {current,batch:{areas,hotelRecords,proposals}};
}
const deps=route=>({route,now:()=>time,wait:async()=>{},isCurrent:()=>true});
const stay=(id,day,x,reservation='confirmed')=>({id,point:point(id,x),kind:'stay',reservation,checkin:`2026-10-0${day+1}`,checkout:`2026-10-0${day+2}`,party,phone:'+33123456789',sourceUrl:'https://example.com/confirmed'});
const pause=(id,x)=>({id,point:point(id,x),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null});

test('ordinary two-night route assembles complete fresh proposals without placeholder stays',async()=>{
 const {current,batch}=setup(),before=structuredClone(current),requests=[];
 const plans=await prepareOvernightJourneys(current,batch,deps(async request=>{requests.push(request);return road(request,requests.length);}));
 assert.equal(plans.length,2);assert.equal(requests.length,2);assert.deepEqual(current,before);
 for(const [index,plan] of plans.entries()){
  assert.equal(plan.mode,'roads-stays');assert.equal(plan.snapshot.stops.length,2);
  assert.deepEqual(plan.snapshot.stops.map(row=>row.checkin),['2026-10-02','2026-10-03']);
  assert.ok(plan.snapshot.stops.every(row=>row.reservation==='planned'));
  assert.deepEqual(plan.stays.map(row=>row.quote.hotelId),[`hotel-0-${index+1}`,`hotel-1-${index+1}`]);
  assert.ok(plan.stays.every(row=>row.quote.childAges[0]===7&&row.quote.guestNationality==='FR'&&row.quote.totalCents===undefined));
  assert.equal(plan.energyDraft.capacity,'55');assert.equal(plan.energyDraft.initial,'');assert.equal(plan.energyDraft.joint,false);
  assert.ok(plan.energyDraft.stops.every(row=>!row.cost&&!row.pause&&!row.rest&&!row.offers.length));
  assert.deepEqual(plan.schedule.stops,plan.snapshot.stops.map(row=>({stopId:row.id,breakMinutes:null,nextDepartureLocal:null})));
  assert.equal(plan.expiry,time+500000);
  assert.deepEqual(requests[index].waypoints,plan.snapshot.stops.map(row=>row.point));
  assert.deepEqual(Object.keys(requests[index]).sort(),['destination','origin','waypoints']);
 }
 assert.deepEqual(plans[0].snapshot.stops.map(row=>row.id),plans[1].snapshot.stops.map(row=>row.id));
 assert.equal(itineraryComparisonRequest(plans,{now:time}).candidates.length,2);
 assert.throws(()=>plans[0].snapshot.stops.push({}));
});

test('explicit insertions retain existing break, confirmed night, timing and partial draft records',async()=>{
 const {current,batch}=setup({existing:[pause('break',2.1),stay('locked',2,2.8)]});
 current.schedule.stops[0].breakMinutes=35;current.schedule.stops[1].nextDepartureLocal='2026-10-04T08:15';
 current.energyDraft.stops[0].rest='35';current.energyDraft.stops[1].cost='unknown';
 const before=structuredClone(current);
 for(const proposal of batch.proposals){proposal.nights[0].beforeStopId='locked';proposal.nights[1].choiceKey=null;}
 const plans=await prepareOvernightJourneys(current,batch,deps(async request=>road(request,1)));
 for(const plan of plans){
  assert.deepEqual(plan.snapshot.stops.filter(row=>['break','locked'].includes(row.id)),before.snapshot.stops);
  assert.deepEqual(plan.schedule.stops.filter(row=>['break','locked'].includes(row.stopId)),before.schedule.stops);
  assert.deepEqual(plan.energyDraft.stops.filter(row=>['break','locked'].includes(row.id)),before.energyDraft.stops);
  assert.deepEqual(plan.snapshot.stops.map(row=>row.id),['break',plan.snapshot.stops[1].id,'locked']);
  assert.equal(plan.stays[1].quote,null);
 }
 assert.deepEqual(current,before);
});

test('wrong anchor, dates, party, ages, nationality, mode and insertion are rejected before routing',async()=>{
 const mutations=[s=>s.batch.areas.roadIdentity='other-road',s=>s.batch.hotelRecords[0].query.anchorToken='z'.repeat(32),s=>s.batch.hotelRecords[0].query.checkin='2026-10-01',s=>s.batch.hotelRecords[0].query.adults=3,s=>s.batch.hotelRecords[1].query.children=[8],s=>s.batch.hotelRecords[1].query.guestNationality='GB',s=>s.current.mode=undefined,s=>s.current.energyDraft.joint=true,s=>s.batch.proposals[0].nights[0].beforeStopId='absent',s=>s.batch.proposals[0].nights.reverse(),s=>s.batch.proposals[0].nights.pop(),s=>s.batch.areas.anchors[0].checkin='2026-10-01'];
 for(const mutate of mutations){const value=setup();mutate(value);let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);}
});

test('duplicate proposals, duplicate stops, excess candidates or nights and capacity reject before routes',async()=>{
 const mutations=[s=>s.batch.proposals=[s.batch.proposals[0],s.batch.proposals[0]],s=>s.batch.proposals=Array(4).fill(s.batch.proposals[0]),s=>s.batch.areas.anchors.push({...s.batch.areas.anchors[1],day:3}),s=>{s.batch.hotelRecords[0].result.hotels.forEach(row=>row.coordinates=[2,48]);},s=>s.batch.areas.anchors=[]];
 for(const mutate of mutations){const value=setup();mutate(value);let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);}
 const value=setup({existing:Array.from({length:7},(_,index)=>pause('break-'+index,2.01+index*.01))});let calls=0;
 await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})),/limit/);assert.equal(calls,0);
});

test('all source and per-point deadlines are authoritative before routing',async()=>{
 const mutations=[s=>s.batch.areas.expiry=time,s=>s.batch.areas.anchors[0].anchorExpiresAt=iso(0),s=>s.batch.hotelRecords[0].expiry=time,s=>s.batch.hotelRecords[0].result.quoteExpiresAt=iso(0),s=>s.batch.hotelRecords[0].result.roadExpiresAt=iso(0),s=>s.batch.hotelRecords[0].result.detailExpiresAt=iso(0),s=>s.batch.hotelRecords[0].result.hotels[0].pointExpiresAt=iso(0),s=>s.batch.hotelRecords[0].result.fetchedAt=iso(1)];
 for(const mutate of mutations){const value=setup();mutate(value);let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);}
});

test('later response expiry, cancellation and changed context discard complete batch atomically',async()=>{
 for(const change of ['expiry','abort','changed','mutation']){
  const {current,batch}=setup(),controller=new AbortController();let clock=time,calls=0,valid=true;
  await assert.rejects(prepareOvernightJourneys(current,batch,{route:async request=>{calls++;if(calls===2){if(change==='expiry')clock+=500000;if(change==='abort')controller.abort();if(change==='changed')valid=false;if(change==='mutation')batch.hotelRecords[0].result.hotels[0].coordinates=[2.9,48];}return road(request,calls);},now:()=>clock,wait:async()=>{},isCurrent:()=>valid,signal:controller.signal}));
  assert.equal(calls,2);
 }
});

test('whole-road starts are paced; original source life cannot be renewed by routed proposals',async()=>{
 const {current,batch}=setup();current.sourceExpiry=iso(45000);batch.areas.expiry=time+45000;batch.areas.anchors.forEach(row=>row.anchorExpiresAt=iso(45000));let clock=time;const starts=[],waits=[];
 const plans=await prepareOvernightJourneys(current,batch,{route:async request=>{starts.push(clock);return road(request,starts.length);},now:()=>clock,wait:async ms=>{waits.push(ms);clock+=ms;}});
 assert.deepEqual(starts,[time,time+1000]);assert.deepEqual(waits,[1000]);assert.ok(plans.every(row=>row.expiry===time+45000));
});

test('late road failure, wrong source, geometry order or inconsistent leg totals cannot publish subset',async()=>{
 for(const mutation of [r=>r.source={...source,url:'https://different.example/'},r=>r.routes[0].geometry.coordinates.reverse(),r=>r.routes[0].legs[0].durationSeconds+=1000,r=>r.waypoints.reverse()]){
  const {current,batch}=setup();let calls=0;
  await assert.rejects(prepareOvernightJourneys(current,batch,deps(async request=>{calls++;const result=road(request,calls);if(calls===2)mutation(result);return result;})),/unavailable/);assert.equal(calls,2);
 }
 const {current,batch}=setup(),before=structuredClone(current);let calls=0;
 await assert.rejects(prepareOvernightJourneys(current,batch,deps(async request=>{calls++;if(calls===2)throw new Error('later provider failure');return road(request,calls);})),/later provider failure/);
 assert.equal(calls,2);assert.deepEqual(current,before);
});

test('one-night assembly and already-complete zero/new-night paths are explicit',async()=>{
 const value=setup();value.batch.areas.anchors.splice(1);value.batch.hotelRecords.splice(1);value.batch.proposals.forEach(row=>row.nights.splice(1));
 const plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));assert.equal(plans[0].snapshot.stops.length,1);
 const complete=setup({existing:[stay('first',1,2.3),stay('second',2,2.7)]});complete.batch.proposals.forEach(proposal=>proposal.nights.forEach(row=>{row.choiceKey=null;row.beforeStopId=null;}));let calls=0;
 await assert.rejects(prepareOvernightJourneys(complete.current,complete.batch,deps(async()=>{calls++;})),/noNewNight/);assert.equal(calls,0);
});

test('existing selected rate preserves exact opaque selector and original detail deadline',async()=>{
 const value=setup({existing:[stay('locked',2,2.65)]}),record=value.batch.hotelRecords[1];
 record.result.hotels[0].coordinates=[2.65,48];record.result.detailExpiresAt=iso(60000);
 const options=itineraryCollectedHotelOptions(value.batch.hotelRecords,value.current.snapshot.stops,{now:time});value.current.staySelections={locked:options[0].key};
 for(const proposal of value.batch.proposals){proposal.nights[0].beforeStopId='locked';proposal.nights[1].choiceKey=null;}
 const plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));
 for(const plan of plans){assert.deepEqual(plan.stays[1].quote,options[0].quote);assert.equal(plan.expiry,time+60000);assert.deepEqual(plan.snapshot.stops[1],value.current.snapshot.stops[0]);}
 const expired=setup({existing:[stay('locked',2,2.65)]});expired.batch.hotelRecords[1].result.hotels[0].coordinates=[2.65,48];
 const staleOptions=itineraryCollectedHotelOptions(expired.batch.hotelRecords,expired.current.snapshot.stops,{now:time});expired.current.staySelections={locked:staleOptions[0].key};expired.batch.hotelRecords[1].result.detailExpiresAt=iso(0);
 for(const proposal of expired.batch.proposals){proposal.nights[0].beforeStopId='locked';proposal.nights[1].choiceKey=null;}
 let calls=0;await assert.rejects(prepareOvernightJourneys(expired.current,expired.batch,deps(async()=>{calls++;})),/expired/);assert.equal(calls,0);
});

test('ambiguous or extra existing nights and changed reservation/child scopes cannot be retargeted',async()=>{
 for(const existing of [[stay('first',2,2.7),stay('other',2,2.8)],[stay('outside',3,2.8)],[{...stay('mismatch',2,2.8),party:{...party,adults:3}}]]){
  const value=setup({existing});let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})),/invalid/);assert.equal(calls,0);
 }
 const value=setup({existing:[stay('locked',2,2.65)]});value.batch.hotelRecords[1].result.hotels[0].coordinates=[2.65,48];value.batch.hotelRecords[1].query.children=[9];
 const options=itineraryCollectedHotelOptions(value.batch.hotelRecords,value.current.snapshot.stops,{now:time});value.current.staySelections={locked:options[0].key};
 for(const proposal of value.batch.proposals){proposal.nights[0].beforeStopId='locked';proposal.nights[1].choiceKey=null;}
 let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})),/invalid/);assert.equal(calls,0);
});

test('duplicate selected room roads and incompatible or expired retained trips reject before requests',async()=>{
 const room=setup(),hotel=room.batch.hotelRecords[0].result.hotels[0];hotel.offers.push({...hotel.offers[0],id:'other-room'});
 room.batch.proposals[1].nights[0].choiceKey=overnightHotelChoices(room.batch.hotelRecords[0].result,room.batch.hotelRecords[0].query,{now:time})[1].key;
 room.batch.proposals[1].nights[1].choiceKey=room.batch.proposals[0].nights[1].choiceKey;
 let calls=0;await assert.rejects(prepareOvernightJourneys(room.current,room.batch,deps(async()=>{calls++;})),/duplicate/);assert.equal(calls,0);
 for(const change of ['incompatible','expired']){
  const value=setup(),other=setup().current;if(change==='incompatible'){other.settings.party={...party,adults:3};other.journey.context.party=other.settings.party;}
  const retained=captureItineraryPlan(other,{},[],{now:time});value.batch.existingPlans=[change==='expired'?{...retained,expiry:time}:retained];calls=0;
  await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);
 }
});

test('paced cancellation or context mutation prevents a subsequent request, and final roads expire atomically',async()=>{
 for(const change of ['abort','current','records']){
  const value=setup(),controller=new AbortController();let calls=0;
  await assert.rejects(prepareOvernightJourneys(value.current,value.batch,{route:async request=>{calls++;return road(request,1);},now:()=>time,wait:async()=>{if(change==='abort')controller.abort();if(change==='current')value.current.energyDraft.capacity='60';if(change==='records')value.batch.hotelRecords.pop();},signal:controller.signal}));assert.equal(calls,1);
 }
 const value=setup();let calls=0,clock=time;
 await assert.rejects(prepareOvernightJourneys(value.current,value.batch,{route:async request=>{calls++;const result=road(request,calls);if(calls===1)result.quoteExpiresAt=iso(10000);else clock+=20000;return result;},now:()=>clock,wait:async()=>{}}),/expired/);assert.equal(calls,2);
});

function advancedSetup({existing=[],kind='petrol'}={}){
 const value=setup({existing}),{current,batch}=value;delete current.mode;
 Object.assign(current.energyDraft,{joint:true,initial:'50',reserve:'5',consumption:'8',minimum:'5',timeValue:'10',priorContinuous:'0',priorDaily:'0'});
 current.energyDraft.stops.forEach(row=>Object.assign(row,{pause:'0',rest:row.stopKind==='stay'?'480':'',cost:'0'}));
 current.settings.vehicle={kind};current.settings.preferences.totalBudgetCents=30000;
 current.schedule.stops.forEach((row,index)=>{if(existing[index].kind==='break')row.breakMinutes=20;else row.nextDepartureLocal=existing[index].checkout+'T08:15';});
 batch.nightAssumptions=batch.areas.anchors.filter(anchor=>!existing.some(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin)).map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:30,restMinutes:480,nextDepartureTime:'08:15',extraCostCents:null}));
 current.journey=journeyRequestFromDraft(current.snapshot,kind,current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops});current.journey.energy.routeIds=['base-road'];return value;
}
function projectAdvanced(current){current.journey=journeyRequestFromDraft(current.snapshot,current.settings.vehicle.kind,current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops});current.journey.energy.routeIds=['base-road'];}

test('advanced nights preserve joint profile and explicit activity rest departure and cent fees',async t=>{
 t.mock.method(Date,'now',()=>time);const value=advancedSetup();value.batch.nightAssumptions[1].extraCostCents=123;
 const before=structuredClone(value.current),plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));
 assert.deepEqual(value.current,before);assert.equal(plans.length,2);
 for(const plan of plans){
  assert.equal(plan.mode,undefined);assert.equal(plan.energyDraft.joint,true);assert.deepEqual(plan.journey.energy.vehicle,before.journey.energy.vehicle);assert.deepEqual(plan.journey.energy.ranking,before.journey.energy.ranking);
  assert.deepEqual(plan.journey.energy.terminal,before.journey.energy.terminal);assert.equal(plan.journey.energy.quoteToken,plan.snapshot.result.quoteToken);assert.deepEqual(plan.journey.energy.routeIds,[plan.snapshot.selectedRouteId]);
  assert.deepEqual(plan.energyDraft.stops.map(row=>[row.pause,row.rest,row.cost,row.required,row.offers]),[['30','480','',false,[]],['30','480','1.23',false,[]]]);
  assert.deepEqual(plan.journey.energy.stops.map(row=>row.elapsedSeconds),[1800,1800]);assert.deepEqual(plan.journey.context.restSeconds.map(row=>row.seconds),[28800,28800]);
  assert.deepEqual(plan.journey.energy.stops.map(row=>row.costs),[[{id:'other-stop',cents:null}],[{id:'other-stop',cents:123}]]);
  assert.deepEqual(plan.schedule.stops.map(row=>row.nextDepartureLocal),['2026-10-03T08:15','2026-10-04T08:15']);assert.ok(plan.schedule.stops.every(row=>!Object.hasOwn(row,'activitySeconds')));
  assert.deepEqual(plan.stays.map(row=>row.quote.hotelId),plan.snapshot.stops.map((_,i)=>'hotel-'+i+'-'+(plans.indexOf(plan)+1)));assert.equal(plan.expiry,time+500000);
 }
 assert.equal(itineraryComparisonRequest(plans,{now:time}).candidates.length,2);
});

test('advanced night declarations must exactly cover new anchors before any routing',async t=>{
 t.mock.method(Date,'now',()=>time);
 const mutations=[v=>delete v.batch.nightAssumptions,v=>v.batch.nightAssumptions.pop(),v=>v.batch.nightAssumptions.reverse(),v=>v.batch.nightAssumptions[0].extra=1,v=>v.batch.nightAssumptions[0].anchorToken='x'.repeat(32),v=>v.batch.nightAssumptions[0].activityMinutes=1.5,v=>v.batch.nightAssumptions[0].restMinutes=1441,v=>v.batch.nightAssumptions[0].extraCostCents=-1,v=>v.batch.nightAssumptions[0].extraCostCents=1.1,v=>v.batch.nightAssumptions[0].nextDepartureTime='24:00',v=>v.batch.nightAssumptions[0].nextDepartureTime='8:15',v=>delete v.batch.nightAssumptions[0].extraCostCents,v=>{delete v.batch.nightAssumptions[0];},v=>v.current.energyDraft.capacity='54',v=>v.current.journey.context.initialDailyDrivingSeconds=1,v=>v.current.energyDraft.stops=[]];
 for(const mutate of mutations){const value=advancedSetup({existing:[pause('break',2.01)]});mutate(value);let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})),undefined,mutate.toString());assert.equal(calls,0);}
 const basic=setup();basic.batch.nightAssumptions=[];let calls=0;await assert.rejects(prepareOvernightJourneys(basic.current,basic.batch,deps(async()=>{calls++;})));assert.equal(calls,0);
});

test('advanced existing confirmed stay selector can be reconstructed and all assumptions survive',async t=>{
 t.mock.method(Date,'now',()=>time);const value=advancedSetup({existing:[pause('break',2.01),stay('locked',2,2.65)]});
 value.batch.hotelRecords[1].result.hotels[0].coordinates=[2.65,48];value.batch.hotelRecords[1].result.detailExpiresAt=iso(45000);
 const options=itineraryCollectedHotelOptions(value.batch.hotelRecords,value.current.snapshot.stops,{now:time});value.current.stays=[{stopId:'locked',quote:options[0].quote}];delete value.current.staySelections;
 for(const proposal of value.batch.proposals){proposal.nights[0].beforeStopId='locked';proposal.nights[1].choiceKey=null;}
 value.current.energyDraft.stops[1].cost='12.34';value.current.energyDraft.stops[1].window={required:true,earliest:'2026-10-03T16:00',latest:'2026-10-03T22:00',allowWait:true,open:true};projectAdvanced(value.current);
 const before=structuredClone(value.current),plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));
 for(const plan of plans){assert.equal(plan.expiry,time+45000);assert.deepEqual(plan.stays[1],{stopId:'locked',quote:options[0].quote});assert.deepEqual(plan.energyDraft.stops.filter(row=>['break','locked'].includes(row.id)),before.energyDraft.stops);assert.deepEqual(plan.snapshot.stops.filter(row=>['break','locked'].includes(row.id)),before.snapshot.stops);assert.deepEqual(plan.schedule.stops.filter(row=>['break','locked'].includes(row.stopId)),before.schedule.stops);}
 assert.deepEqual(value.current,before);
});

test('advanced nights preserve source-bound fuel and EV purchases and cannot renew their original lifetime',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const kind of ['petrol','ev']){
  const value=advancedSetup({existing:[pause('energy',2.01)],kind}),row=value.current.energyDraft.stops[0];row.required=true;
  if(kind==='petrol'){
   const fuelSource={fuelToken:'f'.repeat(32),stationId:'original',fuel:'E10',point:value.current.snapshot.stops[0].point,stopKind:'break',priceMilliEurosPerLitre:1999,observedAt:iso(-10000),fetchedAt:iso(0),expiresAt:time+30000,sourceUrl:FUEL_ENERGY_SOURCE};
   row.offers=[{id:'old',quantity:'2',from:'',duration:'3',price:'',sourceMode:'reported',compatible:true,extraCost:'0',fuelSource}];value.current.fuelExpiry=iso(20000);
  }else{
   Object.assign(value.current.energyDraft,{capacity:'60',initial:'12',reserve:'6',minimum:'6',consumption:'18'});
   const evSource={sessionToken:'e'.repeat(32),stationId:'charger',tariffId:'11111111-1111-4111-8111-111111111111',vehicleId:'22222222-2222-4222-8222-222222222222',vehicleLabel:'TEST ONLY EV',plug:'ccs',powerKw:100,point:value.current.snapshot.stops[0].point,stopKind:'break',socStart:20,socEnd:40,startTimeMinutes:540,purchaseMilliUnits:12000,durationSeconds:600,sessionCents:480,observedAt:iso(0),expiresAt:time+30000,sourceUrl:EV_ENERGY_SOURCE};
   row.offers=[{id:'old',quantity:'12',from:'12',duration:'10',price:'',sourceMode:'ev-session',compatible:true,eligible:true,extraCost:'0',evSource}];value.current.evExpiry=iso(20000);
  }
  projectAdvanced(value.current);const before=structuredClone(value.current),plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));
  for(const plan of plans){assert.equal(plan.expiry,time+20000);assert.deepEqual(plan.energyDraft.stops[0],before.energyDraft.stops[0]);assert.deepEqual(plan.journey.energy.stops[0],before.journey.energy.stops[0]);assert.deepEqual(plan.journey.energy[kind==='petrol'?'fuelPrices':'evSessions'],before.journey.energy[kind==='petrol'?'fuelPrices':'evSessions']);}
 }
});

test('advanced every asynchronous boundary discards the full batch on cancellation edits or expiry',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const stage of ['route','wait'])for(const reason of ['abort','current','input','expiry']){
  const value=advancedSetup(),controller=new AbortController();let calls=0,clock=time;
  const change=()=>{if(reason==='abort')controller.abort();if(reason==='current')value.current.energyDraft.capacity='54';if(reason==='input')value.batch.nightAssumptions[0].restMinutes=500;if(reason==='expiry')clock=time+500000;};
  await assert.rejects(prepareOvernightJourneys(value.current,value.batch,{route:async request=>{calls++;if(stage==='route'&&calls===2)change();return road(request,calls);},wait:async()=>{if(stage==='wait')change();},now:()=>clock,signal:controller.signal}));assert.equal(calls,stage==='wait'?1:2);
 }
});


test('advanced night zero declarations remain explicit and upper fee bounds stay exact',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const extraCostCents of [0,1,1000000000]){
  const value=advancedSetup();value.batch.proposals.splice(1);value.batch.nightAssumptions.forEach(row=>Object.assign(row,{activityMinutes:0,restMinutes:0,nextDepartureTime:'00:00',extraCostCents}));
  const [plan]=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));
  assert.deepEqual(plan.journey.energy.stops.map(row=>row.costs),Array(2).fill([{id:'other-stop',cents:extraCostCents}]));assert.ok(plan.journey.energy.stops.every(row=>row.elapsedSeconds===0));assert.ok(plan.journey.context.restSeconds.every(row=>row.seconds===0));assert.deepEqual(plan.schedule.stops.map(row=>row.nextDepartureLocal),['2026-10-03T00:00','2026-10-04T00:00']);
 }
});

test('advanced existing quote must match one original source and cannot detach fuel evidence from its draft',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const mutation of [v=>v.current.stays[0].quote.offerId='other',v=>v.batch.hotelRecords.splice(1),v=>v.batch.hotelRecords.push(structuredClone(v.batch.hotelRecords[1])),v=>v.current.staySelections={locked:'forged'}]){
  const value=advancedSetup({existing:[stay('locked',2,2.65)]});value.batch.hotelRecords[1].result.hotels[0].coordinates=[2.65,48];const options=itineraryCollectedHotelOptions(value.batch.hotelRecords,value.current.snapshot.stops,{now:time});value.current.stays=[{stopId:'locked',quote:structuredClone(options[0].quote)}];
  for(const proposal of value.batch.proposals){proposal.nights[0].beforeStopId='locked';proposal.nights[1].choiceKey=null;}mutation(value);let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);
 }
 const value=advancedSetup({existing:[pause('fuel',2.01)]}),row=value.current.energyDraft.stops[0];row.required=true;
 row.offers=[{id:'old',quantity:'2',from:'',duration:'3',price:'',sourceMode:'reported',compatible:true,extraCost:'0',fuelSource:{fuelToken:'f'.repeat(32),stationId:'old',fuel:'E10',point:value.current.snapshot.stops[0].point,stopKind:'break',priceMilliEurosPerLitre:1900,observedAt:iso(-1000),fetchedAt:iso(0),expiresAt:time+10000,sourceUrl:FUEL_ENERGY_SOURCE}}];value.current.fuelExpiry=iso(45000);projectAdvanced(value.current);
 const plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));assert.ok(plans.every(plan=>plan.expiry===time+10000));
 row.offers[0].fuelSource.expiresAt=time;let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})));assert.equal(calls,0);
});

test('basic explicit night departures complete dated schedules without inventing energy activity rest or fees',async()=>{
 const value=setup();value.batch.nightDepartures=value.batch.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,nextDepartureTime:'08:15'}));
 const before=structuredClone(value.current),plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));
 assert.deepEqual(value.current,before);for(const plan of plans){assert.deepEqual(plan.schedule.stops.map(row=>row.nextDepartureLocal),['2026-10-03T08:15','2026-10-04T08:15']);assert.ok(plan.schedule.stops.every(row=>!Object.hasOwn(row,'activitySeconds')));assert.ok(plan.energyDraft.stops.every(row=>row.pause===''&&row.rest===''&&row.cost===''&&row.offers.length===0));}
});
test('basic departure declarations cover only new nights and malformed or advanced fields fail before routes',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const mutate of [value=>value.batch.nightDepartures.pop(),value=>value.batch.nightDepartures.reverse(),value=>value.batch.nightDepartures[0].nextDepartureTime='24:00',value=>value.batch.nightDepartures[0].restMinutes=480,value=>value.batch.nightDepartures[0].anchorToken='x'.repeat(32)]){
  const value=setup();value.batch.nightDepartures=value.batch.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,nextDepartureTime:'08:15'}));mutate(value);let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})),/invalid/);assert.equal(calls,0);
 }
 const value=advancedSetup();value.batch.nightDepartures=[];let calls=0;await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})),/invalid/);assert.equal(calls,0);
});

test('basic explicit departures reject ambiguous checkout local clocks rather than choosing an offset',async()=>{
 const value=setup();value.current.settings.departureDate='2026-10-24';value.current.journey.context.departureDate='2026-10-24';
 value.batch.areas.anchors.forEach((anchor,index)=>{anchor.checkin='2026-10-'+(24+index);anchor.checkout='2026-10-'+(25+index);});
 value.batch.nightDepartures=value.batch.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,nextDepartureTime:'02:30'}));let calls=0;
 await assert.rejects(prepareOvernightJourneys(value.current,value.batch,deps(async()=>{calls++;})),/invalid/);assert.equal(calls,0);
});
test('basic separate ordinary selected hotel records preserve opaque quotes and every original deadline',async()=>{
 const value=setup({existing:[stay('locked',1,2.25)]}),record=structuredClone(value.batch.hotelRecords[0]);record.result.hotels[0].coordinates=[2.25,48];record.expiry=time+120000;delete record.query.anchorToken;
 const options=itineraryCollectedHotelOptions([record],value.current.snapshot.stops,{now:time});value.current.stays=[{stopId:'locked',quote:structuredClone(options[0].quote)}];value.batch.baseHotelRecords=[record];value.batch.hotelRecords.splice(0,1);
 value.current.schedule.stops[0].nextDepartureLocal='2026-10-03T08:15';for(const proposal of value.batch.proposals){proposal.nights[0].choiceKey=null;proposal.nights[0].beforeStopId=null;}value.batch.nightDepartures=[{anchorToken:value.batch.areas.anchors[1].anchorToken,nextDepartureTime:'07:00'}];
 const plans=await prepareOvernightJourneys(value.current,value.batch,deps(async request=>road(request,1)));assert.ok(plans.every(plan=>plan.expiry===time+120000));assert.ok(plans.every(plan=>JSON.stringify(plan.stays[0])===JSON.stringify(value.current.stays[0])));
 const stale=structuredClone(value);stale.batch.baseHotelRecords[0].expiry=time;let calls=0;await assert.rejects(prepareOvernightJourneys(stale.current,stale.batch,deps(async()=>{calls++;})),/expired/);assert.equal(calls,0);
 const clear=structuredClone(value);clear.current.staySelections={locked:''};clear.batch.baseHotelRecords[0].expiry=time;const unknown=await prepareOvernightJourneys(clear.current,clear.batch,deps(async request=>road(request,1)));assert.ok(unknown.every(plan=>plan.stays[0].quote===null));
});
