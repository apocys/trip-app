import test from 'node:test';
import assert from 'node:assert/strict';
import {createTripSchedule,prepareAssessedJourney} from '../public/trip-schedule-ui.mjs';
import {scheduleMessages} from '../public/trip-schedule-i18n.mjs';
import {itineraryPlanForApply} from '../public/itinerary-comparison-ui.mjs';
import {declaredJourneyActivity} from '../public/energy-plan-ui.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
import {assessTripSchedule} from '../public/trip-schedule.mjs';

const stop={id:'fuel',point:{label:'TEST ONLY Fuel address',coordinates:[2.5,48]},kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null};
function fixture(){let activities=[],language='en';const elements=new Map([['[data-schedule-panel]',{open:true}],['[data-schedule-results]',{innerHTML:''}],['[data-schedule-summary]',{textContent:''}],['[data-schedule-date]',{value:''}],['[data-schedule-stop-time="0"]',{innerHTML:''}]]);const container={hidden:false,innerHTML:'',querySelector:selector=>elements.get(selector)??null,addEventListener:()=>{}};let changes=0;const controller=createTripSchedule({container,t:key=>scheduleMessages[language][key]??key,getLanguage:()=>language,getStops:()=>[stop],getDepartureDate:()=> '2026-10-01',onDepartureDate:()=>{},onChange:()=>{changes++;},getActivitySeconds:()=>activities});return {controller,container,elements,setActivities:value=>{activities=value;},setLanguage:value=>{language=value;},changes:()=>changes};}
const schedule=()=>({version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId:'fuel',breakMinutes:0,nextDepartureLocal:null}]});
const snapshot={selectedRouteId:'road',result:{dataMode:'provider-reference',waypoints:[stop.point],routes:[{id:'road',durationSeconds:7200,distanceMeters:100000,legs:[{durationSeconds:3600,distanceMeters:50000},{durationSeconds:3600,distanceMeters:50000}]}]}};

test('live activity sidecar updates settings and compact readonly clock without editing pause',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{const f=fixture();f.controller.setSettings(schedule());f.controller.setSnapshot(snapshot);const changes=f.changes();
 f.setActivities([{stopId:'fuel',seconds:600}]);f.controller.render();assert.equal(f.controller.getSettings().stops[0].activitySeconds,600);assert.equal(f.controller.getSettings().stops[0].breakMinutes,0);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-activity/);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/Energy activity/);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/10 min/);assert.equal(f.changes(),changes);
 f.setActivities([{stopId:'fuel',seconds:1200}]);f.controller.render();assert.equal(f.controller.getSettings().stops[0].activitySeconds,1200);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/20 min/);
 f.setLanguage('fr');f.controller.render();assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/Activité énergie/);assert.doesNotMatch(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/<input/);
 }finally{globalThis.document=oldDocument;}
});
test('missing callback entries preserve saved activity while explicit unknown and invalid seconds block clocks',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{const f=fixture(),saved=schedule();saved.stops[0].activitySeconds=600;f.controller.setSettings(saved);f.controller.setSnapshot(snapshot);assert.deepEqual(f.controller.getSettings(),saved);
 f.setActivities([{stopId:'other',seconds:0}]);assert.deepEqual(f.controller.getSettings(),saved);
 for(const seconds of [null,-1,0.5,31536001,'600',Infinity]){f.setActivities([{stopId:'fuel',seconds}]);f.controller.render();assert.equal(f.controller.getSettings().stops[0].activitySeconds,null);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/activity-missing/);assert.doesNotMatch(f.elements.get('[data-schedule-results]').innerHTML,/data-schedule-arrival/);}
 }finally{globalThis.document=oldDocument;}
});
function assessedFixture(){
 let activities=[{stopId:'fuel',seconds:600}],list=[structuredClone(stop)],departure='2026-10-01',language='en';const elements=new Map([['[data-schedule-panel]',{open:true}],['[data-schedule-results]',{innerHTML:''}],['[data-schedule-summary]',{textContent:''}],['[data-schedule-date]',{value:''}],['[data-schedule-stop-time="0"]',{innerHTML:''}]]),container={hidden:false,innerHTML:'',querySelector:key=>elements.get(key)??null,addEventListener:()=>{}};
 const source=structuredClone(snapshot),now=Date.now();Object.assign(source,{historical:false,origin:{label:'Start',coordinates:[2,48]},destination:{label:'Finish',coordinates:[3,49]},stops:list});Object.assign(source.result,{status:'ready',providerMode:'reference',quoteToken:'a'.repeat(32),fetchedAt:new Date(now-1000).toISOString(),quoteExpiresAt:new Date(now+60000).toISOString(),origin:source.origin,destination:source.destination});
 const settings=schedule();settings.stops[0].breakMinutes=45;settings.stops[0].activitySeconds=600;
 const controller=createTripSchedule({container,t:key=>scheduleMessages[language][key]??key,getLanguage:()=>language,getStops:()=>list,getDepartureDate:()=>departure,onDepartureDate:value=>{departure=value;},getActivitySeconds:()=>activities});controller.setSettings(settings);controller.setSnapshot(source);
 const row={stopId:'fuel',arrivalInstant:'2026-10-01T07:00:00.000Z',activityStartInstant:'2026-10-01T08:00:00.000Z',departureInstant:'2026-10-01T08:55:00.000Z',restSeconds:2700,purchaseSeconds:600,waitingSeconds:3600,arrivalContinuousDrivingSeconds:3600,arrivalDailyDrivingSeconds:3600,continuousDrivingSeconds:0,dailyDrivingSeconds:3600,issues:[]},destinationRow={...row,stopId:null,arrivalInstant:'2026-10-01T09:55:00.000Z',activityStartInstant:'2026-10-01T09:55:00.000Z',departureInstant:null,restSeconds:0,purchaseSeconds:0,waitingSeconds:0};
 const plan={snapshot:structuredClone(source),schedule:structuredClone(settings),journey:{context:{departureDate:departure,schedule:structuredClone(settings),stops:structuredClone(list),arrivalWindows:{stops:[{stopId:'fuel',required:true,earliestLocal:'2026-10-01T10:00',latestLocal:'2026-10-01T11:00',allowWait:true}],destination:{required:false,earliestLocal:null,latestLocal:null,allowWait:false}}}},appliedJourney:{planId:'journey-plan-1',expiresAt:Date.parse(source.result.quoteExpiresAt),departureInstant:'2026-10-01T06:00:00.000Z',destinationInstant:'2026-10-01T09:55:00.000Z',elapsedSeconds:14100,drivingSeconds:7200,timingRows:[row,destinationRow]}};
 return {controller,elements,source,plan,setActivities:value=>{activities=value;},setStops:value=>{list=value;},setDate:value=>{departure=value;},setLanguage:value=>{language=value;}};
}
test('source-bound assessed clocks expose arrival waiting without changing declared activity or stored assumptions',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{const f=assessedFixture();assert.equal(f.controller.setAssessedJourney(f.plan),true);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/Wait before activity.*60 min/s);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/10 min/);assert.match(f.elements.get('[data-schedule-results]').innerHTML,/3h 55/);assert.deepEqual(f.controller.getSettings(),f.plan.schedule);assert.doesNotMatch(JSON.stringify([f.controller.getSettings(),f.controller.getMeals()]),/waitingSeconds|arrivalInstant|appliedJourney/);
  f.setLanguage('fr');f.controller.render();assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/Attente avant activité.*60 min/s);f.controller.clearAssessedJourney();f.controller.render();assert.doesNotMatch(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);assert.match(f.elements.get('[data-schedule-results]').innerHTML,/2h 55/);
 }finally{globalThis.document=oldDocument;}
});
test('assessed source clocks are strict, cloned and revoked by bound timing, point, activity, source or meal changes',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{
  for(const mutate of [f=>f.setDate('2026-10-02'),f=>f.setActivities([{stopId:'fuel',seconds:601}]),f=>f.setStops([{...stop,point:{label:'Changed exact place',coordinates:[2.5,48]}}]),f=>{const next=structuredClone(f.source);next.result.quoteToken='b'.repeat(32);f.controller.setSnapshot(next);},f=>{const next=structuredClone(f.plan.schedule);next.departureTime='08:01';f.controller.setSettings(next);},f=>f.controller.setMeals({version:1,meals:[{stopId:'fuel',point:stop.point,intent:{meal:'lunch',localDate:'2026-10-01',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]})]){const f=assessedFixture();assert.equal(f.controller.setAssessedJourney(f.plan),true);mutate(f);f.controller.render();assert.doesNotMatch(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);}
  const f=assessedFixture();assert.equal(f.controller.setAssessedJourney(f.plan),true);f.plan.appliedJourney.timingRows[0].activityStartInstant='2020-01-01T00:00:00.000Z';f.controller.render();assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);
  for(const mutate of [p=>p.appliedJourney.expiresAt='2020-01-01T00:00:00.000Z',p=>p.appliedJourney.elapsedSeconds++,p=>p.appliedJourney.timingRows[0].arrivalInstant='2026-10-01T07:00:01.000Z',p=>p.appliedJourney.timingRows[0].departureInstant='2026-10-01T08:54:59.000Z',p=>p.appliedJourney.timingRows[0].stopId='foreign',p=>p.appliedJourney.timingRows.pop(),p=>p.appliedJourney.secret=true,p=>p.snapshot.historical=true,p=>p.snapshot.result.fetchedAt='2020-01-01T00:00:00.000Z',p=>p.schedule.timeZone='UTC']){const next=assessedFixture(),bad=structuredClone(next.plan);mutate(bad);assert.equal(next.controller.setAssessedJourney(bad),false);assert.doesNotMatch(next.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);}
 }finally{globalThis.document=oldDocument;}
});
test('assessed clocks expire, cannot resume after offline, and reject undeclared or ambiguous waiting',()=>{
 const oldDocument=globalThis.document,oldNow=Date.now,descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');globalThis.document={activeElement:null};
 try{
  const f=assessedFixture();assert.equal(f.controller.setAssessedJourney(f.plan),true);Date.now=()=>f.plan.appliedJourney.expiresAt;f.controller.render();assert.doesNotMatch(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);Date.now=oldNow;
  const offline=assessedFixture();assert.equal(offline.controller.setAssessedJourney(offline.plan),true);Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false}});offline.controller.render();assert.doesNotMatch(offline.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);assert.equal(offline.controller.setAssessedJourney(offline.plan),false);Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});offline.controller.render();assert.doesNotMatch(offline.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);
  for(const mutate of [p=>delete p.journey.context.arrivalWindows,p=>p.journey.context.arrivalWindows.stops[0].allowWait=false,p=>p.journey.context.arrivalWindows.stops[0].earliestLocal='2026-10-01T10:01',p=>p.journey.context.arrivalWindows.stops[0].stopId='other',p=>p.journey.context.arrivalWindows.stops[0].earliestLocal='2026-10-25T02:30']){const next=assessedFixture(),bad=structuredClone(next.plan);mutate(bad);assert.equal(next.controller.setAssessedJourney(bad),false);}
 }finally{Date.now=oldNow;globalThis.document=oldDocument;if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;}
});
test('assessed meal rows bind exact intent and its own zone rather than inferring a shared-zone fit',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{
  const create=()=>{const f=assessedFixture(),notes={version:1,meals:[{stopId:'fuel',point:structuredClone(stop.point),intent:{meal:'lunch',localDate:'2026-10-01',timeZone:'Europe/Paris',start:'10:00',end:'11:00',minimumMinutes:30}}]};f.controller.setMeals(notes);f.plan.snapshot.meals=structuredClone(notes);f.plan.journey.context.meals=structuredClone(notes);f.plan.appliedJourney.timingRows[0].mealTiming={status:'fits',startInstant:'2026-10-01T08:10:00.000Z',endInstant:'2026-10-01T08:55:00.000Z',timingOnly:true};return f;};
  const valid=create();assert.equal(valid.controller.setAssessedJourney(valid.plan),true);
  for(const mutate of [p=>p.appliedJourney.timingRows[0].mealTiming=null,p=>delete p.appliedJourney.timingRows[0].mealTiming,p=>p.appliedJourney.timingRows[0].mealTiming.startInstant='2026-10-01T07:10:00.000Z',p=>p.journey.context.meals.meals[0].intent.timeZone='UTC',p=>p.snapshot.meals.meals[0].point.label='Foreign point']){const f=create(),bad=structuredClone(f.plan);mutate(bad);assert.equal(f.controller.setAssessedJourney(bad),false);}
  const utc=create(),notes=structuredClone(utc.plan.snapshot.meals);notes.meals[0].intent.timeZone='UTC';utc.controller.setMeals(notes);utc.plan.snapshot.meals=structuredClone(notes);utc.plan.journey.context.meals=structuredClone(notes);assert.equal(utc.controller.setAssessedJourney(utc.plan),false);
 }finally{globalThis.document=oldDocument;}
});
test('transient helper expiry uses strict epoch milliseconds rather than a source ISO clock',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{const f=assessedFixture();assert.equal(Number.isSafeInteger(f.plan.appliedJourney.expiresAt),true);assert.equal(f.controller.setAssessedJourney(f.plan),true);for(const expiry of [new Date(f.plan.appliedJourney.expiresAt).toISOString(),String(f.plan.appliedJourney.expiresAt),f.plan.appliedJourney.expiresAt+0.5,NaN,Infinity,null]){const bad=structuredClone(f.plan);bad.appliedJourney.expiresAt=expiry;assert.equal(f.controller.setAssessedJourney(bad),false);}}finally{globalThis.document=oldDocument;}
});
test('actual server assessment and selected Apply payload retain clocks in the real schedule controller',async t=>{
 t.mock.method(Date,'now',()=>SELECTED_ITINERARY_CLOCK);const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{
  for(const mode of ['ordinary','meal','waited-meal','overnight']){
   const source=selectedItineraryFixture({overnight:mode==='overnight'});source.current.snapshot.historical=false;
   if(mode==='meal'||mode==='waited-meal')source.current.snapshot.meals={version:1,meals:[{stopId:source.stops[0].id,point:structuredClone(source.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:mode==='meal'?'09:00':'09:30',end:mode==='meal'?'09:40':'10:00',minimumMinutes:15}}]};
   if(mode==='waited-meal')Object.assign(source.draft.stops[0].window,{required:true,earliest:'2026-10-03T09:30',latest:'2026-10-03T10:00',allowWait:true});
   const {plan,result}=await source.assess(),row=result.plans.find(value=>value.actions.some(action=>action.offerId==='selected')),prepared=itineraryPlanForApply(plan,result,[plan],{planId:row.planId,now:SELECTED_ITINERARY_CLOCK});
   assert.equal(Number.isSafeInteger(prepared.appliedJourney.expiresAt),true);assert.equal(prepared.appliedJourney.timingRows.at(-1).stopLabel,prepared.snapshot.destination.label);assert.equal(Object.hasOwn(prepared.journey.context,'meals'),false);
   const elements=new Map([['[data-schedule-panel]',{open:true}],['[data-schedule-results]',{innerHTML:''}],['[data-schedule-summary]',{textContent:''}],['[data-schedule-date]',{value:''}],...prepared.snapshot.stops.map((stop,index)=>[`[data-schedule-stop-time="${index}"]`,{innerHTML:''}])]),container={hidden:false,innerHTML:'',querySelector:key=>elements.get(key)??null,addEventListener:()=>{}};
   const controller=createTripSchedule({container,t:key=>scheduleMessages.en[key]??key,getLanguage:()=> 'en',getStops:()=>prepared.snapshot.stops,getDepartureDate:()=>prepared.settings.departureDate,onDepartureDate:()=>{},getActivitySeconds:()=>declaredJourneyActivity(prepared.energyDraft,prepared.snapshot.stops)});controller.setSettings(prepared.schedule);controller.setMeals(prepared.snapshot.meals);controller.setSnapshot(prepared.snapshot);assert.equal(controller.setAssessedJourney(prepared),true,mode);
   if(mode==='waited-meal')assert.match(elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait.*30 min/s);
   assert.deepEqual(controller.getSettings(),prepared.schedule);assert.deepEqual(controller.getMeals(),prepared.snapshot.meals??{version:1,meals:[]});
   const forged=structuredClone(prepared);forged.journey.context.meals={version:1,meals:[]};if(mode==='meal'||mode==='waited-meal')assert.equal(controller.setAssessedJourney(forged),false);controller.destroy();
  }
 }finally{globalThis.document=oldDocument;}
});
test('actual helper-admitted source rounding replays its exact legs without changing ordinary assessment or source totals',async t=>{
 t.mock.method(Date,'now',()=>SELECTED_ITINERARY_CLOCK);const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{
  const make=extra=>{const source=selectedItineraryFixture();source.current.snapshot.historical=false;source.road.durationSeconds+=extra;source.road.distanceMeters+=extra;source.current.snapshot.result.routes[0]=structuredClone(source.road);source.entry.routes[0]=structuredClone(source.road);source.entry.result.routes[0]=structuredClone(source.road);return source;};
  const source=make(3),{plan,result}=await source.assess(),row=result.plans.find(value=>value.actions.some(action=>action.offerId==='selected')),prepared=itineraryPlanForApply(plan,result,[plan],{planId:row.planId,now:SELECTED_ITINERARY_CLOCK}),before=structuredClone(prepared.snapshot.result);
  assert.equal(assessTripSchedule(prepared.snapshot.result.routes[0],prepared.snapshot.stops,prepared.schedule,{departureDate:prepared.settings.departureDate}).status,'unknown');
  const elements=new Map([['[data-schedule-panel]',{open:true}],['[data-schedule-results]',{innerHTML:''}],['[data-schedule-summary]',{textContent:''}],['[data-schedule-date]',{value:''}],['[data-schedule-stop-time="0"]',{innerHTML:''}]]),container={hidden:false,innerHTML:'',querySelector:key=>elements.get(key)??null,addEventListener:()=>{}},controller=createTripSchedule({container,t:key=>scheduleMessages.en[key]??key,getLanguage:()=> 'en',getStops:()=>prepared.snapshot.stops,getDepartureDate:()=>prepared.settings.departureDate,onDepartureDate:()=>{},getActivitySeconds:()=>declaredJourneyActivity(prepared.energyDraft,prepared.snapshot.stops)});
  controller.setSettings(prepared.schedule);controller.setSnapshot(prepared.snapshot);assert.equal(controller.setAssessedJourney(prepared),true);assert.equal(prepared.appliedJourney.drivingSeconds,7200);assert.equal(prepared.snapshot.result.routes[0].durationSeconds,7203);assert.equal(prepared.snapshot.result.routes[0].distanceMeters,200003);assert.deepEqual(prepared.snapshot.result,before);controller.destroy();
  await assert.rejects(()=>make(4).assess());
 }finally{globalThis.document=oldDocument;}
});
test('candidate preflight rejects malformed clocks without mutating current assumptions or retained evidence',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{
  const f=assessedFixture();assert.equal(f.controller.setAssessedJourney(f.plan),true);
  const before={settings:f.controller.getSettings(),meals:f.controller.getMeals(),html:f.elements.get('[data-schedule-stop-time="0"]').innerHTML};
  for(const mutate of [p=>p.appliedJourney.elapsedSeconds++,p=>p.journey.context.schedule.departureTime='08:01',p=>p.journey.context.stops[0].point.label='Another place',p=>p.appliedJourney.expiresAt=Date.now(),p=>p.snapshot.historical=true]){
   const bad=structuredClone(f.plan);mutate(bad);assert.equal(f.controller.prepareAssessedJourney(bad),null);
   assert.deepEqual(f.controller.getSettings(),before.settings);assert.deepEqual(f.controller.getMeals(),before.meals);f.controller.render();assert.equal(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,before.html);
  }
  assert.equal(prepareAssessedJourney(f.plan,{online:false}),null);
  assert.equal(prepareAssessedJourney(f.plan,{now:f.plan.appliedJourney.expiresAt}),null);
  const proof=prepareAssessedJourney(f.plan);assert.ok(proof);assert.equal(Object.isFrozen(proof),true);assert.equal(Object.isFrozen(proof.timetable.rows[0]),true);assert.throws(()=>{proof.timetable.rows[0].waitingSeconds=0;},TypeError);
  const detached=structuredClone(proof);assert.throws(()=>f.controller.installPreparedJourney(detached),TypeError);f.controller.render();assert.equal(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,before.html);f.controller.destroy();
 }finally{globalThis.document=oldDocument;}
});
test('actual candidate preflight is independent of the current route and installs its detached proof after exact restore',async t=>{
 t.mock.method(Date,'now',()=>SELECTED_ITINERARY_CLOCK);const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{
  const source=selectedItineraryFixture();source.current.snapshot.historical=false;
  source.current.snapshot.meals={version:1,meals:[{stopId:source.stops[0].id,point:structuredClone(source.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:30',end:'10:00',minimumMinutes:15}}]};
  Object.assign(source.draft.stops[0].window,{required:true,earliest:'2026-10-03T09:30',latest:'2026-10-03T10:00',allowWait:true});
  const {plan,result}=await source.assess(),row=result.plans.find(value=>value.actions.some(action=>action.offerId==='selected')),prepared=itineraryPlanForApply(plan,result,[plan],{planId:row.planId,now:SELECTED_ITINERARY_CLOCK});
  const f=assessedFixture(),before=f.controller.getSettings(),proof=f.controller.prepareAssessedJourney(prepared);assert.ok(proof);assert.deepEqual(f.controller.getSettings(),before);assert.equal(f.controller.setAssessedJourney(prepared),false);
  const oldClock=proof.timetable.rows[0].activityStartInstant;prepared.appliedJourney.timingRows[0].activityStartInstant='2020-01-01T00:00:00.000Z';assert.equal(proof.timetable.rows[0].activityStartInstant,oldClock);
  f.setStops(prepared.snapshot.stops);f.setDate(prepared.settings.departureDate);f.setActivities(declaredJourneyActivity(prepared.energyDraft,prepared.snapshot.stops));f.controller.setSettings(prepared.schedule);f.controller.setMeals(prepared.snapshot.meals);f.controller.setSnapshot(prepared.snapshot);
  f.controller.installPreparedJourney(proof);f.controller.render();assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait.*30 min/s);assert.deepEqual(f.controller.getSettings(),prepared.schedule);assert.deepEqual(f.controller.getMeals(),prepared.snapshot.meals);
  f.setActivities([{stopId:prepared.snapshot.stops[0].id,seconds:601}]);f.controller.render();assert.doesNotMatch(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-wait/);f.controller.destroy();
 }finally{globalThis.document=oldDocument;}
});

test('timeline reads detached admitted clocks and revokes them on binding change or historical road',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{
  const f=assessedFixture();assert.equal(f.controller.getTimelineAssessment().provenance,'declared');assert.equal(f.controller.setAssessedJourney(f.plan),true);
  const read=f.controller.getTimelineAssessment();assert.equal(read.provenance,'assessed');assert.equal(read.timetable.rows[0].waitingSeconds,3600);read.timetable.rows[0].waitingSeconds=1;assert.equal(f.controller.getTimelineAssessment().timetable.rows[0].waitingSeconds,3600);
  f.setDate('2026-10-02');assert.equal(f.controller.getTimelineAssessment().provenance,'declared');assert.equal(f.controller.getTimelineAssessment().timetable.rows[0].waitingSeconds,undefined);
  f.controller.setSnapshot({...f.source,historical:true});assert.equal(f.controller.getTimelineAssessment(),null);
 }finally{globalThis.document=oldDocument;}
});
test('assessment presentation notification runs for ordinary timing changes and hidden-road rendering without another planning mutation',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};let updates=0,changes=0;
 try{const container={hidden:false,innerHTML:'',querySelector:()=>null,addEventListener:()=>{}};const controller=createTripSchedule({container,t:key=>key,getLanguage:()=> 'en',getStops:()=>[],getDepartureDate:()=> '2026-10-01',onDepartureDate:()=>{},onAssessmentChange:()=>updates++,onChange:()=>changes++});controller.render();assert.equal(updates,1);assert.equal(changes,0);controller.setSettings({version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[]});assert.equal(updates,2);assert.equal(changes,1);controller.setSnapshot(null);assert.equal(updates,3);assert.equal(changes,1);controller.destroy();}
 finally{globalThis.document=oldDocument;}
});

test('schedule draft input preserves the focused field and defers timetable presentation while revoking authority',()=>{
 const saved={document:globalThis.document,HTMLInputElement:globalThis.HTMLInputElement,HTMLSelectElement:globalThis.HTMLSelectElement};
 class Input{constructor(){this.value='31';this.dataset={scheduleBreak:'0'};}hasAttribute(name){return name==='data-schedule-break';}}
 const field=new Input(),listeners=new Map(),output={innerHTML:'',hidden:false},summary={textContent:''},panel={open:true},container={innerHTML:'',hidden:false,querySelector:selector=>selector==='[data-schedule-panel]'?panel:selector==='[data-schedule-results]'?output:selector==='[data-schedule-summary]'?summary:null,addEventListener:(name,run)=>listeners.set(name,run)};
 globalThis.document={activeElement:field};globalThis.HTMLInputElement=Input;globalThis.HTMLSelectElement=class{};let drafts=0,full=0,presentations=0;
 const ui=createTripSchedule({container,t:key=>scheduleMessages.en[key]??key,getLanguage:()=> 'en',getStops:()=>[stop],getDepartureDate:()=> '2026-10-01',onDepartureDate:()=>{},onDraftInput:()=>drafts++,onChange:()=>full++,onAssessmentChange:()=>presentations++});
 try{ui.setSettings(schedule());ui.setSnapshot(snapshot);const before={full,presentations,html:output.innerHTML};listeners.get('input')({target:field,type:'input'});assert.equal(ui.getSettings().stops[0].breakMinutes,31);assert.equal(drafts,1);assert.equal(full,before.full);assert.equal(presentations,before.presentations);assert.equal(output.innerHTML,before.html);assert.equal(document.activeElement,field);assert.equal(output.hidden,true);listeners.get('change')({target:field,type:'change'});assert.equal(drafts,1);ui.render();assert.equal(output.hidden,false);assert.ok(presentations>before.presentations);assert.equal(ui.getSettings().stops[0].breakMinutes,31);}finally{ui.destroy();Object.assign(globalThis,saved);}
});
