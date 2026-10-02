import test from 'node:test';
import assert from 'node:assert/strict';
import {optimizeFuelPurchases} from '../shared/fuel-purchases.mjs';

const input=()=>({vehicle:{kind:'petrol',capacityMilliUnits:10000,initialMilliUnits:3000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:10000},terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},legs:[{distanceMeters:10000,durationSeconds:60},{distanceMeters:30000,durationSeconds:180}],stationStopIndices:[0],priceMilliEurosPerLitre:[1701]});
test('one source pump purchases the exact terminal deficit with transaction cent rounding',()=>{
 const value=input(),result=optimizeFuelPurchases(value);
 assert.deepEqual(result.purchaseMilliUnits,[2000]);assert.deepEqual(result.pumpCostCents,[340]);assert.equal(result.terminalMilliUnits,1000);assert.equal(result.totalPumpCostCents,340);assert.equal(result.search.complete,true);assert.equal(result.search.algorithm,'single-terminal-deficit');
});
test('one pump respects per-leg ceiling, intervening stops and exact reserve',()=>{
 const value=input();value.vehicle.consumptionMilliUnitsPer100Km=1000;value.vehicle.initialMilliUnits=1002;value.legs=[1,1,10001].map(distanceMeters=>({distanceMeters,durationSeconds:1}));value.stationStopIndices=[1];
 const result=optimizeFuelPurchases(value);assert.deepEqual(result.purchaseMilliUnits,[101]);assert.equal(result.terminalMilliUnits,1000);
});
test('one-pump infeasibility differs from invalid evidence and includes unneeded purchases',()=>{
 for(const modify of [v=>v.vehicle.initialMilliUnits=1999,v=>v.vehicle.capacityMilliUnits=3500,v=>v.vehicle.initialMilliUnits=5000]){const value=input();modify(value);assert.throws(()=>optimizeFuelPurchases(value),/no-feasible-split/);}
 const value=input();value.stationStopIndices=[1];assert.throws(()=>optimizeFuelPurchases(value),/invalid-fuel-purchases/);
});
