import test from 'node:test';
import assert from 'node:assert/strict';
import {stayResultReady} from '../public/stay-comparison-ui.mjs';
import {chargingResultReady} from '../public/charging-comparison-ui.mjs';
// Rounded actual public provider metrics, no source tickets or coordinates.
const common={status:'ready',extraDistanceMeters:4252,extraDrivingSeconds:474,distanceMeters:488671,durationSeconds:21596,withinTimeLimit:true,totalTripCostCents:null};
test('public provider independently rounded whole and leg seconds remain usable in charging and stay comparisons',()=>{
 assert.equal(chargingResultReady({...common,drivingBeforeStopSeconds:8682,drivingAfterStopSeconds:12913}),true);
 assert.equal(stayResultReady({...common,drivingBeforeStaySeconds:8682,drivingAfterStaySeconds:12913}),true);
 assert.equal(chargingResultReady({...common,durationSeconds:21298,drivingBeforeStopSeconds:8612,drivingAfterStopSeconds:12687}),true);
});
test('rounding tolerance is bounded by the maximum ordered road point count and never admits fractional or negative legs',()=>{
 for(const difference of [-10,10])assert.equal(chargingResultReady({...common,durationSeconds:21595+difference,drivingBeforeStopSeconds:8682,drivingAfterStopSeconds:12913}),true);
 for(const difference of [-11,11]){assert.equal(chargingResultReady({...common,durationSeconds:21595+difference,drivingBeforeStopSeconds:8682,drivingAfterStopSeconds:12913}),false);assert.equal(stayResultReady({...common,durationSeconds:21595+difference,drivingBeforeStaySeconds:8682,drivingAfterStaySeconds:12913}),false);}
 assert.equal(chargingResultReady({...common,drivingBeforeStopSeconds:8682.5,drivingAfterStopSeconds:12913.5}),false);
 assert.equal(stayResultReady({...common,drivingBeforeStaySeconds:-1,drivingAfterStaySeconds:21597}),false);
});
