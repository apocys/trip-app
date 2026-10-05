import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixtures/ev-backup-source.mjs';
import {createEvBackupService} from '../server/ev-backup.mjs';
function setup(){
 const f=fixture({count:3});
 // First source succeeds; second is the failed primary; third is the backup.
 f.add({index:1,id:'primary',socStart:60,amount:16000,startTimeMinutes:655});
 f.add({index:2,id:'backup',socStart:40,amount:32000,startTimeMinutes:720});
 f.input.journey.energy.stops[1].energyRequired=true;f.input.journey.energy.stops[2].energyRequired=true;
 f.input.journey.energy.terminal.minimumMilliUnits=10000;f.input.journey.energy.ranking.maxCashCostCents=10000;
 const input={baseJourney:structuredClone(f.input.journey),journey:f.input.journey,failedStopId:'stop-1',backupStopId:'stop-2',priorPath:[f.input.priorPath[0]],failedAttemptMinutes:5,failedRestMinutes:0};
 const api=createEvBackupService({now:f.clock,getRouteEntry:()=>f.entry,resolveEvSession:f.resolver});return {f,input,api};
}
test('backup arrival removes failed purchase and successful charge time, retains earlier actual session',()=>{
 const {f,input,api}=setup(),before=structuredClone(input);const result=api.evBackup(input);
 assert.equal(result.status,'ready');assert.equal(result.arrival.fromMilliUnits,32000);assert.equal(result.arrival.socStart,40);assert.equal(result.arrival.priorSessionCount,1);
 assert.equal(result.arrival.chargingStartInstant,'2026-10-03T10:00:00.000Z');
 assert.equal(result.failedPurchaseIncluded,false);assert.equal(result.stationAvailability,'unverified');assert.equal(result.stationAccess,'unverified');assert.equal(result.fullProductReady,false);
 assert.equal(result.journey.energy.stops[1].energyOffers.length,0);assert.equal(result.journey.energy.stops[1].elapsedSeconds,300);assert.equal(result.journey.context.restSeconds[1].seconds,0);
 assert.ok(result.assessment.plans.some(p=>p.constraintsComplete&&p.actions.every(a=>a.stopId!=='stop-1')));assert.deepEqual(input,before);
});
test('failed charge supplies no energy on the road to the backup',()=>{
 const {f,input,api}=setup();for(const r of [f.entry.routes[0],f.entry.result.routes[0]]){r.legs[2].distanceMeters=250000;r.distanceMeters+=150000;}
 const result=api.evBackup(input);assert.equal(result.status,'no-feasible');assert.ok(!Object.hasOwn(result,'journey'));assert.equal(result.reason,'backup-not-reachable');
});
test('wrong connector, vehicle and private source expiry cannot qualify a backup',()=>{
 for(const mutation of [v=>v.input.journey.energy.evSessions.find(s=>s.stopId==='stop-2').plug='type2',v=>v.input.journey.energy.evSessions.find(s=>s.stopId==='stop-2').vehicleId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',v=>v.f.setClock(Date.parse('2026-10-03T12:10:00Z'))]){
  const v=setup();mutation(v);assert.throws(()=>v.api.evBackup(v.input),e=>e.code==='INVALID_PROVIDER_REQUEST');
 }
});
test('fixed meals, stops and actual previous clocks cannot be silently removed',()=>{
 const {input,api}=setup();input.priorPath[0].startInstant='2026-10-03T07:06:00.000Z';assert.equal(api.evBackup(input).status,'incomplete');
 const v=setup();v.input.journey.context.meals={version:1,meals:[{stopId:'stop-1',point:structuredClone(v.input.journey.context.stops[1].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'10:50',end:'11:30',minimumMinutes:15}}]};v.input.baseJourney=structuredClone(v.input.journey);assert.equal(v.api.evBackup(v.input).status,'no-feasible');
});
test('route mismatch and invented failed dwell/rest reject before result publication',()=>{
 for(const change of [v=>v.f.entry.result.routes[0].legs[2].distanceMeters++,v=>v.input.failedAttemptMinutes=null,v=>v.input.failedRestMinutes=1441,v=>v.input.backupStopId='stop-0',v=>v.input.priorPath=[],v=>v.input.extra=true]){const v=setup();change(v);assert.throws(()=>v.api.evBackup(v.input),e=>e.code==='INVALID_PROVIDER_REQUEST');}
});
