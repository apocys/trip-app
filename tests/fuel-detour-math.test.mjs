import test from 'node:test';
import assert from 'node:assert/strict';
import {assessFuelDetour,rankFuelDetours} from '../shared/fuel-detour.mjs';
const base={distanceMeters:100000,durationSeconds:3600};
const prefs={stationId:'station',litres:40,baselinePriceMilliEurosPerLitre:2000,stationPriceMilliEurosPerLitre:1800,consumptionPer100:6.5,valueOfTimeCentsPerHour:2000,maxExtraMinutes:30,serviceMinutes:10};
test('40 litres at 20c cheaper includes 5km extra energy and 15 minutes valued time',()=>{
  const value=assessFuelDetour(base,{distanceMeters:105000,durationSeconds:3900},prefs);
  assert.equal(value.purchaseSavingsCents,800);assert.equal(value.extraEnergyCents,59);assert.equal(value.fuelSavingsCents,741);assert.equal(value.extraSeconds,900);assert.equal(value.timePenaltyCents,500);assert.equal(value.benefitCents,241);
  assert.equal(value.totalTripCostCents,null);assert.deepEqual(value.unknownComponents,['toll-difference']);assert.equal(value.assumptions.range,'not-modelled');assert.equal(value.eligible,true);
});
test('signed provider route differences do not invent detour distances and exact half cents round away from zero',()=>{
  const value=assessFuelDetour(base,{distanceMeters:95000,durationSeconds:3300},{...prefs,serviceMinutes:0});
  assert.equal(value.extraEnergyCents,-59);assert.equal(value.extraSeconds,-300);assert.equal(value.timePenaltyCents,-167);assert.equal(value.benefitCents,1026);
  assert.equal(assessFuelDetour(base,base,{...prefs,litres:0.1,baselinePriceMilliEurosPerLitre:1850}).purchaseSavingsCents,1);
  assert.equal(assessFuelDetour(base,base,{...prefs,litres:0.1,baselinePriceMilliEurosPerLitre:1750}).purchaseSavingsCents,-1);
});
test('explicit stay option defeats unprofitable or over-limit candidates; unknown cannot win',()=>{
  const lose=assessFuelDetour(base,base,{...prefs,stationId:'lose',baselinePriceMilliEurosPerLitre:1700});
  const over=assessFuelDetour(base,{...base,durationSeconds:6000},{...prefs,stationId:'over',valueOfTimeCentsPerHour:0});
  assert.equal(over.withinTimeLimit,false);assert.equal(rankFuelDetours([lose,over,{stationId:'unknown',status:'unknown'}]).recommendedStationId,null);
  assert.equal(rankFuelDetours([lose]).recommendation,'stay-on-route');
});
test('ranking compares scoped positive benefits with deterministic tie ordering and zero has no recommendation',()=>{
  const value=assessFuelDetour(base,base,{...prefs,serviceMinutes:0});
  assert.equal(rankFuelDetours([{...value,stationId:'z'}, {...value,stationId:'a'}]).recommendedStationId,'a');
  assert.equal(rankFuelDetours([{...value,benefitCents:0}]).recommendedStationId,null);
  assert.throws(()=>rankFuelDetours([value,value]));assert.throws(()=>rankFuelDetours(Array(4).fill(value)));
});
test('rejects unsupported fractional precision, units, bounds and untrusted road metrics',()=>{
  for(const changes of [{litres:0},{litres:150.001},{litres:1.0001},{consumptionPer100:0},{consumptionPer100:50.001},{stationPriceMilliEurosPerLitre:1.2},{baselinePriceMilliEurosPerLitre:10000},{serviceMinutes:61},{maxExtraMinutes:-1},{valueOfTimeCentsPerHour:100001}])assert.throws(()=>assessFuelDetour(base,base,{...prefs,...changes}));
  for(const route of [{...base,distanceMeters:NaN},{...base,durationSeconds:1.1},{...base,distanceMeters:-1},{...base,distanceMeters:50000001}])assert.throws(()=>assessFuelDetour(route,base,prefs));
});
