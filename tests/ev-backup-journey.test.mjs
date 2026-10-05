import test from 'node:test';
import assert from 'node:assert/strict';
import {backupJourneyFixture} from './fixtures/ev-backup-journey.mjs';
import {prepareEvBackupPlan} from '../public/ev-backup.mjs';
import {itineraryPlanForApply} from '../public/itinerary-comparison-ui.mjs';
test('single primary creates independent backup road and genuine failed-primary Apply plan',async()=>{
 const f=backupJourneyFixture(),before=structuredClone(f.current),calls=[];
 const result=await prepareEvBackupPlan(f.current,{failedStopId:'primary',selection:f.selection,failedAttemptMinutes:5,failedRestMinutes:0},{route:async input=>{calls.push(input);return f.route(input);},request:f.request,now:f.clock});
 assert.equal(calls.length,1);assert.equal(calls[0].waypoints.length,2);assert.equal(result.qualification.arrival.fromMilliUnits,28000);assert.equal(result.plan.energyDraft.stops[0].offers.length,0);assert.equal(result.plan.journey.energy.evSessions.length,1);
 const applied=itineraryPlanForApply(result.plan,result.comparison,[result.plan],{planId:result.planId});assert.ok(applied);assert.equal(applied.energyDraft.stops[0].required,false);assert.equal(applied.schedule.stops[0].activitySeconds,300);assert.equal(applied.snapshot.stops.length,2);assert.deepEqual(f.current,before);
});
test('source-backed nearby backup on a long actual road fails reserve without dropping original',async()=>{
 const f=backupJourneyFixture({extraDistance:250000}),before=structuredClone(f.current);const original=await f.request('/api/journey-trip',f.current.journey);assert.equal(original.status,'ready');assert.ok(original.plans.some(plan=>plan.constraintsComplete));
 await assert.rejects(prepareEvBackupPlan(f.current,{failedStopId:'primary',selection:f.selection,failedAttemptMinutes:5,failedRestMinutes:0},{route:f.route,request:f.request,now:f.clock}),/backup-not-reachable/);assert.deepEqual(f.current,before);
});

test('a reviewed meal remains bound to the failed stop and requires its actual separate rest',async()=>{
 const f=backupJourneyFixture({backupStartTimeMinutes:620});f.current.snapshot.meals={version:1,meals:[{stopId:'primary',point:structuredClone(f.current.snapshot.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:00',end:'10:00',minimumMinutes:15}}]};
 const result=await prepareEvBackupPlan(f.current,{failedStopId:'primary',selection:f.selection,failedAttemptMinutes:5,failedRestMinutes:15},{route:f.route,request:f.request,now:f.clock});assert.deepEqual(result.plan.journey.context.meals,f.current.snapshot.meals);assert.equal(result.qualification.arrival.fromMilliUnits,28000);assert.equal(result.plan.journey.context.restSeconds[0].seconds,900);assert.ok(itineraryPlanForApply(result.plan,result.comparison,[result.plan],{planId:result.planId}));
});

test('removing failed session cannot renew the original private road deadline at comparison or Apply',async()=>{
 const f=backupJourneyFixture(),deadline=f.clock()+5000,entry=f.dependencies.getRouteEntry(f.current.journey.energy);entry.expiresAt=deadline;f.current.snapshot.result.quoteExpiresAt=new Date(deadline).toISOString();f.current.sourceExpiry=deadline;
 const result=await prepareEvBackupPlan(f.current,{failedStopId:'primary',selection:f.selection,failedAttemptMinutes:5,failedRestMinutes:0},{route:f.route,request:f.request,now:f.clock});
 assert.equal(result.plan.expiry,deadline);assert.equal(Date.parse(result.comparison.quoteExpiresAt),deadline);assert.ok(itineraryPlanForApply(result.plan,result.comparison,[result.plan],{planId:result.planId,now:f.clock()}));
});
test('private backup comparison rejects replacement purchases not covered by the failure qualification',async()=>{
 const f=backupJourneyFixture();await assert.rejects(prepareEvBackupPlan(f.current,{failedStopId:'primary',selection:f.selection,failedAttemptMinutes:5,failedRestMinutes:0},{route:f.route,now:f.clock,request:(path,body)=>{if(path==='/api/ev/backup-comparison'){body.comparison.candidates[0].journey.energy.stops[0].energyOffers=structuredClone(f.current.journey.energy.stops[0].energyOffers);}return f.request(path,body);}}),e=>e.code==='INVALID_PROVIDER_REQUEST');
});
