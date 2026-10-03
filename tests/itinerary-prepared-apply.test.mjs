import test from 'node:test';
import assert from 'node:assert/strict';
import {createItineraryComparison,itineraryPlanForApply,captureItineraryPlan,itineraryHotelOptions,itineraryComparisonRequest} from '../public/itinerary-comparison-ui.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
const clone=structuredClone;
async function controllerTest(t,fixture,run){
 const names=['HTMLElement','Element','HTMLButtonElement','HTMLSelectElement','HTMLInputElement','HTMLDetailsElement','document','fetch','navigator'];
 const saved=Object.fromEntries(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 const state={current:fixture.current,online:true,allowed:true,at:CLOCK,applied:[],requests:0,accept:true};
 class Node{}
 const container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},replaceChildren(){this.innerHTML='';}};
 const savedNow=Date.now;Date.now=()=>state.at;let ui;
 try{
  for(const name of names.filter(name=>name.startsWith('HTML')||name==='Element'))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:Node});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{activeElement:null}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{get onLine(){return state.online;}}});
  Object.defineProperty(globalThis,'fetch',{configurable:true,value:async()=>{state.requests++;throw Error('No requests authorized');}});
  ui=createItineraryComparison({container,getLanguage:()=> 'en',getCurrentPlan:()=>state.current,canApplyPlan:()=>state.allowed,onApplyPlan:plan=>{state.applied.push(clone(plan));return state.accept;}});
  await run({ui,state,container});assert.equal(state.requests,0);
 }finally{ui?.destroy();Date.now=savedNow;for(const name of names){if(saved[name])Object.defineProperty(globalThis,name,saved[name]);else delete globalThis[name];}}
}
const chosen=result=>result.plans.find(row=>row.actions.some(action=>action.offerId==='selected'));

test('generated joint Apply reconstructs exact finite fuel/EV actions and source-bound assessed clocks after retention',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 for(const kind of ['petrol','ev']){
  const fixture=selectedItineraryFixture({kind,source:true}),{plan,result}=await fixture.assess(),row=chosen(result),before=clone({plan,result});
  await controllerTest(t,fixture,async({ui,state})=>{
   assert.equal(typeof ui.applyAssessedPreparedPlan,'function');
   assert.equal(ui.applyAssessedPreparedPlan(plan,result,[plan],{planId:row.planId}),true);
   assert.deepEqual(state.applied,[itineraryPlanForApply(plan,result,[plan],{planId:row.planId,now:CLOCK})]);
   assert.deepEqual(state.applied[0].energyDraft.stops[0].offers,[plan.energyDraft.stops[0].offers[1]]);
   assert.equal(state.applied[0].appliedJourney.expiresAt,CLOCK+300000);
   assert.deepEqual({plan,result},before);
  });
 }
});
test('generated joint Apply preserves chosen waiting, meal activity and overnight commitments',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 for(const scenario of ['waiting-meal','overnight']){
  const fixture=selectedItineraryFixture({overnight:scenario==='overnight'});
  if(scenario==='overnight'){fixture.draft.stops[1].offers=[];fixture.draft.stops[1].required=false;}
  else{
   Object.assign(fixture.draft.stops[0].window,{required:true,earliest:'2026-10-03T09:30',latest:'2026-10-03T10:00',allowWait:true});
   Object.assign(fixture.draft.destinationWindow,{required:true,earliest:'2026-10-03T11:30',latest:'2026-10-03T12:00',allowWait:true});
   fixture.schedule.stops[0].activitySeconds=null;
   fixture.current.snapshot.meals={version:1,meals:[{stopId:fixture.stops[0].id,point:clone(fixture.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:30',end:'10:00',minimumMinutes:15}}]};
  }
  const {plan,result}=await fixture.assess(),row=scenario==='overnight'?result.plans[0]:chosen(result);
  await controllerTest(t,fixture,async({ui,state})=>{
   assert.equal(ui.applyAssessedPreparedPlan(plan,result,[plan],{planId:row.planId}),true);
   const applied=state.applied[0];assert.deepEqual(applied.appliedJourney.timingRows,row.timingRows);assert.deepEqual(applied.snapshot.stops,plan.snapshot.stops);
   if(scenario==='overnight'){assert.equal(applied.snapshot.stops[0].reservation,'confirmed');assert.equal(applied.schedule.stops[0].nextDepartureLocal,'2026-10-04T08:00');}
   else{assert.equal(applied.appliedJourney.timingRows[0].waitingSeconds,1800);assert.equal(applied.appliedJourney.timingRows[0].mealTiming.status,'fits');assert.equal(applied.schedule.stops[0].activitySeconds,600);}
  });
 }
});
test('forged or expired assessment, missing selected row and incoming timetable never reach the host or alter retained state',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 const fixture=selectedItineraryFixture(),{plan,result}=await fixture.assess(),row=chosen(result);
 await controllerTest(t,fixture,async({ui,state})=>{
  assert.equal(ui.retainPreparedPlans([plan]),true);const retained=ui.getPlans(),selectors=ui.getStaySelections();
  const cases=[{plan,result,planId:undefined},{plan,result,planId:'missing'},{plan:{...clone(plan),appliedJourney:{planId:row.planId}},result,planId:row.planId},{plan,result:{...clone(result),quoteExpiresAt:new Date(CLOCK).toISOString()},planId:row.planId}];
  const forged=clone(result);forged.plans.find(value=>value.planId===row.planId).timingRows[0].arrivalInstant='2026-10-03T06:00:00.000Z';cases.push({plan,result:forged,planId:row.planId});
  for(const value of cases){assert.equal(ui.applyAssessedPreparedPlan(value.plan,value.result,[value.plan],{planId:value.planId}),false);assert.deepEqual(ui.getPlans(),retained);assert.deepEqual(ui.getStaySelections(),selectors);}
  assert.equal(state.applied.length,0);
 });
});
test('current mode, source, context, expiry, offline and host refusal remain atomic without requests',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 for(const change of ['budget','source','initial','mode','offline','expiry','blocked','refused']){
  const fixture=selectedItineraryFixture(),{plan,result}=await fixture.assess(),row=chosen(result);
  await controllerTest(t,fixture,async({ui,state})=>{
   assert.equal(ui.retainPreparedPlans([plan]),true);const retained=ui.getPlans(),selectors=ui.getStaySelections();
   if(change==='budget')state.current.settings.preferences.totalBudgetCents=100;
   if(change==='source')state.current.snapshot.result.quoteToken='s'.repeat(32);
   if(change==='initial')state.current.energyDraft.initial='6';
   if(change==='mode')state.current.mode='roads-stays';
   if(change==='offline')state.online=false;
   if(change==='expiry')state.at=plan.expiry;
   if(change==='blocked')state.allowed=false;
   if(change==='refused')state.accept=false;
   assert.equal(ui.applyAssessedPreparedPlan(plan,result,[plan],{planId:row.planId}),false);
   assert.deepEqual(ui.getPlans(),retained);assert.deepEqual(ui.getStaySelections(),selectors);assert.equal(state.applied.length,change==='refused'?1:0);
  });
 }
});

test('all original candidates are validated together and changed unselected context cannot be ignored',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 const fixture=selectedItineraryFixture(),plan=fixture.capture();
 fixture.draft.stops[0].offers[0].price='2';fixture.draft.stops[0].offers[1].price='3';
 fixture.capture();const second=captureItineraryPlan(fixture.current,{},[],{id:'other-candidate',now:CLOCK});
 const all=[plan,second],result=await createItineraryComparisonService({now:()=>CLOCK,getRouteEntry:()=>fixture.entry}).compare(itineraryComparisonRequest(all,{now:CLOCK})),row=chosen(result);
 await controllerTest(t,fixture,async({ui,state})=>{
  const bad=clone(all);bad[1].snapshot.stops[0].phone=null;
  assert.equal(ui.applyAssessedPreparedPlan(plan,result,bad,{planId:row.planId}),false);
  assert.equal(ui.applyAssessedPreparedPlan(plan,result,all.concat(clone(all)),{planId:row.planId}),false);
  assert.equal(state.applied.length,0);
  assert.equal(ui.applyAssessedPreparedPlan(plan,result,all,{planId:row.planId}),true);
  assert.deepEqual(state.applied[0].appliedJourney.timingRows,row.timingRows);
 });
});
test('hotel selectors must resolve from current exact retained source records before any joint host mutation',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 const fixture=selectedItineraryFixture({overnight:true});fixture.draft.stops[1].offers=[];fixture.draft.stops[1].required=false;fixture.capture();
 const stay=fixture.stops[0],iso=seconds=>new Date(CLOCK+seconds*1000).toISOString();
 const rates={status:'ready',environment:'production',sandbox:false,quoteToken:'h'.repeat(32),quoteExpiresAt:iso(300),fetchedAt:iso(0),hotels:[{id:'hotel-one',name:stay.point.label,coordinates:clone(stay.point.coordinates),sandbox:false,offers:[{id:'hotel-rate',roomName:'TEST ONLY Room',checkin:stay.checkin,checkout:stay.checkout,occupancyConfirmed:true,sandbox:false}]}]},query={checkin:stay.checkin,checkout:stay.checkout,adults:2,rooms:1,children:[],guestNationality:'FR'};
 const options=itineraryHotelOptions(rates,query,fixture.stops,{now:CLOCK}),plan=captureItineraryPlan(fixture.current,{[stay.id]:options[0].key},options,{id:'hotel-candidate',now:CLOCK}),{result}=await fixture.assess(plan),row=result.plans[0];
 result.quoteExpiresAt=new Date(plan.expiry).toISOString();
 await controllerTest(t,fixture,async({ui,state})=>{
  assert.equal(ui.applyAssessedPreparedPlan(plan,result,[plan],{planId:row.planId}),false);assert.equal(state.applied.length,0);
  ui.setHotelQuotes(rates,query);const records=ui.getHotelRecords();state.accept=false;
  assert.equal(ui.applyAssessedPreparedPlan(plan,result,[plan],{planId:row.planId}),false);assert.deepEqual(ui.getStaySelections(),{});assert.deepEqual(ui.getHotelRecords(),records);
  state.accept=true;
  assert.equal(ui.applyAssessedPreparedPlan(plan,result,[plan],{planId:row.planId}),true);
  assert.deepEqual(ui.getStaySelections(),{[stay.id]:options[0].key});assert.deepEqual(state.applied.at(-1).stays,plan.stays);assert.equal(state.applied.at(-1).snapshot.stops[0].reservation,'confirmed');
 });
});
