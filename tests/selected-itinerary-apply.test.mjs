import test from 'node:test';
import assert from 'node:assert/strict';
import * as ui from '../public/itinerary-comparison-ui.mjs';
import {declaredJourneyActivity} from '../public/energy-plan-ui.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK} from './fixtures/selected-itinerary-fixture.mjs';

const CLOCK=SELECTED_ITINERARY_CLOCK,iso=seconds=>new Date(CLOCK+seconds*1000).toISOString(),clone=structuredClone;
function selected(result,id='selected'){return result.plans.find(row=>row.actions.some(action=>action.offerId===id));}
const apply=(plan,result,row)=>ui.itineraryPlanForApply(plan,result,[plan],{planId:row.planId,now:CLOCK});

test('reviewed Apply narrows multiple offers to the selected action and restores known actual activity without mutation',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const value=selectedItineraryFixture(),{plan,result}=await value.assess(),row=selected(result),before=clone({plan,result});
 const applied=apply(plan,result,row);
 assert.equal(applied.energyDraft.stops[0].offers.length,1);assert.deepEqual(applied.energyDraft.stops[0].offers[0],plan.energyDraft.stops[0].offers.find(offer=>offer.id==='selected'));assert.equal(applied.energyDraft.stops[0].required,true);
 assert.deepEqual(declaredJourneyActivity(applied.energyDraft,applied.snapshot.stops),[{stopId:'meal-break',seconds:600}]);assert.equal(applied.schedule.stops[0].activitySeconds,600);assert.equal(applied.schedule.stops[0].breakMinutes,15);assert.deepEqual(applied.snapshot.schedule,applied.schedule);assert.deepEqual(applied.journey.context.schedule,applied.schedule);
 assert.deepEqual(applied.appliedJourney,{planId:row.planId,expiresAt:CLOCK+900000,departureInstant:row.departureInstant,destinationInstant:row.destinationInstant,elapsedSeconds:row.elapsedSeconds,drivingSeconds:7200,timingRows:row.timingRows});
 assert.deepEqual({plan,result},before);assert.deepEqual(applied.settings,plan.settings);assert.deepEqual(applied.snapshot.stops,plan.snapshot.stops);assert.deepEqual(applied.journey.context.rules,plan.journey.context.rules);
 const recaptured=ui.captureItineraryPlan({...applied,sourceExpiry:applied.expiry},{},[],{id:plan.id,now:CLOCK});assert.deepEqual(recaptured.journey,applied.journey);
});
test('reviewed optional no-purchase Apply clears all offers without manufacturing activity or prices',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const value=selectedItineraryFixture({optional:true}),{plan,result}=await value.assess(),row=result.plans.find(row=>row.actions.length===0),applied=apply(plan,result,row);
 assert.deepEqual(applied.energyDraft.stops[0].offers,[]);assert.equal(applied.energyDraft.stops[0].required,false);assert.equal(applied.schedule.stops[0].activitySeconds,0);assert.deepEqual(applied.journey.energy.stops[0].energyOffers,[]);assert.deepEqual(applied.journey.energy.stops[0].costs,plan.journey.energy.stops[0].costs);
});
test('selected fuel and EV source quantities, confirmations, selectors and original expiry remain exact',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 for(const kind of ['petrol','ev']){
  const value=selectedItineraryFixture({kind,source:true}),{plan,result}=await value.assess(),row=selected(result),applied=apply(plan,result,row),offer=applied.energyDraft.stops[0].offers[0],original=plan.energyDraft.stops[0].offers[1];
  assert.deepEqual(offer,original);assert.equal(offer.quantity,'2');assert.equal(offer.duration,'10');assert.equal(offer.extraCost,'0.05');assert.equal(offer.price,'');assert.equal(offer.compatible,true);assert.equal(applied.appliedJourney.expiresAt,CLOCK+300000);
  const key=kind==='ev'?'evSessions':'fuelPrices';assert.deepEqual(applied.journey.energy[key],plan.journey.energy[key]);if(kind==='ev'){assert.equal(offer.eligible,true);assert.equal(offer.from,'4');assert.equal(offer.evSource.expiresAt,CLOCK+300000);}else assert.equal(offer.fuelSource.expiresAt,CLOCK+300000);
  assert.throws(()=>ui.itineraryPlanForApply(plan,result,[plan],{planId:row.planId,now:CLOCK+300000}),TypeError);
 }
});
test('selected overnight and explicit arrival waiting retain canonical commitments and full assessed clocks',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const value=selectedItineraryFixture({overnight:true});value.draft.stops[1].offers=[];value.draft.stops[1].required=false;
 const {plan,result}=await value.assess(),row=result.plans[0],applied=apply(plan,result,row);
 assert.deepEqual(applied.snapshot.stops[0],plan.snapshot.stops[0]);assert.equal(applied.snapshot.stops[0].reservation,'confirmed');assert.equal(applied.schedule.stops[0].nextDepartureLocal,'2026-10-04T08:00');assert.equal(applied.energyDraft.stops[0].rest,'480');assert.deepEqual(applied.stays,plan.stays);assert.deepEqual(applied.appliedJourney.timingRows,row.timingRows);
 const waited=selectedItineraryFixture();Object.assign(waited.draft.stops[0].window,{required:true,earliest:'2026-10-03T09:30',latest:'2026-10-03T10:00',allowWait:true});Object.assign(waited.draft.destinationWindow,{required:true,earliest:'2026-10-03T11:30',latest:'2026-10-03T12:00',allowWait:true});
 const proof=await waited.assess(),chosen=selected(proof.result),restored=apply(proof.plan,proof.result,chosen);
 assert.equal(restored.schedule.stops[0].activitySeconds,600);assert.equal(restored.appliedJourney.timingRows[0].waitingSeconds,1800);assert.equal(restored.appliedJourney.timingRows.at(-1).waitingSeconds,2100);assert.equal(restored.appliedJourney.destinationInstant,'2026-10-03T09:30:00.000Z');
});
test('chosen row IDs, source clocks, energy arithmetic and incomplete constraints cannot be forged for Apply',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const value=selectedItineraryFixture(),{plan,result}=await value.assess(),row=selected(result);
 assert.throws(()=>ui.itineraryPlanForApply(plan,result,[plan],{planId:'not-selected',now:CLOCK}),TypeError);
 for(const edit of [r=>r.plans.find(p=>p.planId===row.planId).candidateId='other',r=>r.plans.find(p=>p.planId===row.planId).constraintsComplete=false,r=>r.plans.find(p=>p.planId===row.planId).terminalMilliUnits++,r=>r.plans.find(p=>p.planId===row.planId).legs[0].remainingMilliUnits++,r=>r.plans.find(p=>p.planId===row.planId).actions[0].fromMilliUnits++,r=>r.plans.find(p=>p.planId===row.planId).actions[0].toMilliUnits++,r=>r.plans.find(p=>p.planId===row.planId).actions[0].purchaseMilliUnits++,r=>r.plans.find(p=>p.planId===row.planId).timingRows[0].arrivalInstant=iso(3601),r=>r.plans.find(p=>p.planId===row.planId).destinationInstant=iso(0),r=>r.candidateContexts[0].roads[0].distanceMeters++,r=>r.quoteExpiresAt=iso(0),r=>r.plans.push(clone(r.plans.find(p=>p.planId===row.planId)))]){
  const bad=clone(result);edit(bad);assert.throws(()=>apply(plan,bad,row),TypeError);
 }
 const inconsistent=clone(plan);inconsistent.energyDraft.stops[0].offers[1].quantity='2.001';assert.throws(()=>apply(inconsistent,result,row),TypeError);
});
test('source-bound no-stop roads use the server total-metrics leg fallback',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const value=selectedItineraryFixture({noStops:true}),{plan,result}=await value.assess(),applied=apply(plan,result,result.plans[0]);assert.equal(applied.appliedJourney.drivingSeconds,3600);assert.equal(applied.appliedJourney.timingRows.length,1);assert.deepEqual(plan.snapshot.result.routes[0].legs,[]);
});

test('chosen meal proof remains bound and selected purchases reproduce the same private assessment clocks',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const value=selectedItineraryFixture();value.schedule.stops[0].activitySeconds=null;
 value.current.snapshot.meals={version:1,meals:[{stopId:value.stops[0].id,point:clone(value.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:00',end:'09:40',minimumMinutes:15}}]};
 const {plan,result}=await value.assess(),row=selected(result),applied=apply(plan,result,row);
 assert.deepEqual(applied.snapshot.meals,plan.snapshot.meals);assert.equal(applied.schedule.stops[0].activitySeconds,600);assert.equal(applied.appliedJourney.timingRows[0].mealTiming.status,'fits');assert.equal(applied.appliedJourney.timingRows[0].mealTiming.startInstant,'2026-10-03T07:10:00.000Z');
 const {result:reassessed}=await value.assess(applied);assert.equal(reassessed.plans.length,1);assert.equal(reassessed.plans[0].elapsedSeconds,row.elapsedSeconds);assert.equal(reassessed.plans[0].destinationInstant,row.destinationInstant);assert.deepEqual(reassessed.plans[0].actions,row.actions);assert.deepEqual(reassessed.plans[0].timingRows,row.timingRows);
});
test('exceeded budgets block selection while unknown full-trip costs remain a reviewable declaration',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);
 const exceeded=selectedItineraryFixture();exceeded.current.settings.preferences.totalBudgetCents=0;const proof=await exceeded.assess(),row=selected(proof.result);assert.equal(row.budgetStatus,'exceeded');assert.throws(()=>apply(proof.plan,proof.result,row),TypeError);
 const unverified=selectedItineraryFixture();unverified.current.settings.preferences.totalBudgetCents=200;const other=await unverified.assess(),choice=selected(other.result);assert.equal(choice.budgetStatus,'unverified');assert.equal(choice.cashCostCents,null);assert.equal(choice.eligible,false);assert.equal(apply(other.plan,other.result,choice).settings.preferences.totalBudgetCents,200);
});
test('selected source declarations and driving counters cannot be substituted through a forged restore draft',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const value=selectedItineraryFixture(),{plan,result}=await value.assess(),row=selected(result);
 for(const edit of [p=>p.energyDraft.capacity='20',p=>p.energyDraft.initial='5.001',p=>p.energyDraft.stops[0].offers[1].duration='11',p=>p.energyDraft.stops[0].offers[1].price='0',p=>p.energyDraft.stops[0].pointIdentity='other',p=>p.journey.context.initialDailyDrivingSeconds=null]){const bad=clone(plan);edit(bad);assert.throws(()=>ui.itineraryPlanForApply(bad,result,[bad],{planId:row.planId,now:CLOCK}),TypeError);}
 for(const edit of [p=>p.finalDailyDrivingSeconds++,p=>p.timingRows[0].dailyDrivingSeconds++,p=>p.timingRows.at(-1).waitingSeconds++,p=>p.actions[0].durationSeconds++,p=>p.legs[0].consumedMilliUnits++]){const bad=clone(result);edit(bad.plans.find(value=>value.planId===row.planId));assert.throws(()=>apply(plan,bad,row),TypeError);}
});
