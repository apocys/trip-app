import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateRouteCost,rankRouteCosts,validateCostProfile} from '../shared/costs.mjs';
const fuel={kind:'petrol',consumptionPer100:6.5,priceMilliEurosPerUnit:1900};
const route=(id='road',distanceMeters=100000,durationSeconds=3600,tolls={status:'verified',costCents:0,currency:'EUR'})=>({id,distanceMeters,durationSeconds,tolls});

test('fuel and EV units preserve three decimal unit prices and integer cents',()=>{
 const cost=calculateRouteCost(route(),fuel);assert.equal(cost.energyEstimateCents,1235);assert.equal(cost.energyConsumedUnits,6.5);assert.equal(cost.totalEstimateCents,1235);assert.equal(cost.energyUnit,'litres');assert.equal(cost.estimated,true);assert.equal(cost.scope,'driving-only');
 const ev=calculateRouteCost(route(),{kind:'ev',consumptionPer100:18,priceMilliEurosPerUnit:589,fixedSessionCents:150,sessionCount:2,reservePercent:10});
 assert.equal(ev.energyEstimateCents,1060);assert.equal(ev.sessionEstimateCents,300);assert.equal(ev.totalEstimateCents,1360);assert.equal(ev.energyUnit,'kWh');assert.equal(ev.assumptions.reservePlanning,'not-modelled');
 assert.equal(calculateRouteCost(route(),{...fuel,priceMilliEurosPerUnit:1876}).energyEstimateCents,1219);
});
test('rational cent rounding happens once and uses half-up rather than floating-point artifacts',()=>{
 assert.equal(calculateRouteCost(route('half',500,60),{kind:'diesel',consumptionPer100:1,priceMilliEurosPerUnit:1000}).energyEstimateCents,1);
 assert.equal(calculateRouteCost(route('below',499,60),{kind:'diesel',consumptionPer100:1,priceMilliEurosPerUnit:1000}).energyEstimateCents,0);
 assert.equal(calculateRouteCost(route('fraction',100000,3600),{...fuel,consumptionPer100:6.555,priceMilliEurosPerUnit:1999}).energyEstimateCents,1310);
 const huge=calculateRouteCost(route('large',50000000,31536000),{kind:'ev',consumptionPer100:200,priceMilliEurosPerUnit:100000,fixedSessionCents:1000000,sessionCount:1000});assert.ok(Number.isSafeInteger(huge.totalEstimateCents));assert.equal(huge.totalEstimateCents,2000000000);
});
test('missing energy inputs and unknown or non-EUR tolls never turn into a complete price',()=>{
 for(const price of [null,undefined]){const cost=calculateRouteCost(route(),{...fuel,priceMilliEurosPerUnit:price});assert.equal(cost.energyEstimateCents,null);assert.equal(cost.totalEstimateCents,null);assert.deepEqual(cost.unknownComponents,['energy']);}
 for(const tolls of [undefined,{status:'unknown',costCents:0},{status:'verified',costCents:null},{status:'verified',costCents:0,currency:'USD'},{status:'verified',costCents:-1},{status:'verified',costCents:2.4}]){const cost=calculateRouteCost({...route('unknown'),tolls},fuel);assert.equal(cost.tollEstimateCents,null);assert.equal(cost.totalEstimateCents,null);assert.equal(cost.knownSubtotalCents,1235);}
 const free=calculateRouteCost(route(),{...fuel,priceMilliEurosPerUnit:0});assert.equal(free.totalEstimateCents,0);
 assert.equal(calculateRouteCost(route(),{...fuel,consumptionPer100:null}).totalEstimateCents,null);
});
test('charging fees require declared sessions and fee; reserve does not infer a charging path',()=>{
 const profile={kind:'ev',consumptionPer100:18,priceMilliEurosPerUnit:500,reservePercent:50};
 const unknown=calculateRouteCost(route(),profile);assert.equal(unknown.energyEstimateCents,900);assert.equal(unknown.totalEstimateCents,null);assert.deepEqual(unknown.unknownComponents,['chargingFees']);
 assert.equal(calculateRouteCost(route(),{...profile,sessionCount:2}).sessionEstimateCents,null);
 assert.equal(calculateRouteCost(route(),{...profile,fixedSessionCents:100}).sessionEstimateCents,null);
 assert.equal(calculateRouteCost(route(),{...profile,sessionCount:0}).totalEstimateCents,900);
 assert.equal(calculateRouteCost(route(),{...profile,sessionCount:2,fixedSessionCents:0}).totalEstimateCents,900);
 assert.equal(calculateRouteCost(route(),{...profile,sessionCount:0,reservePercent:10}).energyEstimateCents,900);
});
test('profile and route validation reject bad units, excessive precision, unsafe values and impossible bounds',()=>{
 assert.equal(validateCostProfile(fuel),true);assert.equal(validateCostProfile({kind:'ev'}),true);
 for(const invalid of [{...fuel,kind:'gas'},{...fuel,currency:'USD'},{...fuel,consumptionPer100:'6.5'},{...fuel,consumptionPer100:6.5555},{...fuel,consumptionPer100:0},{...fuel,priceMilliEurosPerUnit:1.5},{...fuel,priceMilliEurosPerUnit:NaN},{...fuel,sessionCount:-1},{...fuel,fixedSessionCents:Infinity},{...fuel,reservePercent:101}]){assert.equal(validateCostProfile(invalid),false);assert.throws(()=>calculateRouteCost(route(),invalid),TypeError);}
 for(const invalid of [{...route(),id:''},{...route(),distanceMeters:1.2},{...route(),durationSeconds:-1},{...route(),distanceMeters:Number.MAX_SAFE_INTEGER}])assert.throws(()=>calculateRouteCost(invalid,fuel),TypeError);
});
test('complete comparisons identify the cost/time frontier and use explicit time value for recommendation',()=>{
 const routes=[route('fast',100000,3600,{status:'known',costCents:2000}),route('cheap',100000,5400,{status:'known',costCents:0}),route('dominated',110000,6000,{status:'known',costCents:1000})];
 const cheap=rankRouteCosts(routes,fuel);assert.equal(cheap.completeComparable,true);assert.deepEqual(cheap.paretoRouteIds,['cheap','fast']);assert.equal(cheap.recommendedRouteId,'cheap');assert.equal(cheap.recommendationBasis,'lowest-complete-estimate');
 const time=rankRouteCosts(routes,fuel,{valueOfTimeCentsPerHour:5000});assert.equal(time.recommendedRouteId,'fast');assert.equal(time.cheapestRouteId,'cheap');assert.equal(time.recommendationBasis,'cost-time-estimate');
 const bounded=rankRouteCosts(routes,fuel,{maxExtraMinutes:20});assert.equal(bounded.recommendedRouteId,'fast');assert.deepEqual(bounded.paretoRouteIds,['fast']);assert.equal(bounded.costs.find(c=>c.routeId==='cheap').eligible,false);
});
test('one incomplete candidate prevents a cheapest claim or misleading Pareto frontier',()=>{
 const routes=[route('known-slow',100000,5400),route('unknown-fast',100000,3600,{status:'unknown',costCents:null})];
 const ranked=rankRouteCosts(routes,fuel,{valueOfTimeCentsPerHour:2000});assert.equal(ranked.recommendedRouteId,'unknown-fast');assert.equal(ranked.fastestRouteId,'unknown-fast');assert.equal(ranked.cheapestRouteId,null);assert.equal(ranked.completeComparable,false);assert.deepEqual(ranked.paretoRouteIds,[]);assert.equal(ranked.recommendationBasis,'fastest-incomplete-costs');assert.ok(ranked.costs.every(c=>c.timePenaltyCents===null));
});
test('comparison is deterministic on ties and rejects duplicate ids or invalid time preferences',()=>{
 const routes=[route('b'),route('a')];assert.equal(rankRouteCosts(routes,fuel).recommendedRouteId,'a');assert.equal(rankRouteCosts([...routes].reverse(),fuel).recommendedRouteId,'a');
 assert.throws(()=>rankRouteCosts([route('same'),route('same')],fuel),TypeError);
 for(const options of [{valueOfTimeCentsPerHour:-1},{valueOfTimeCentsPerHour:1.5},{maxExtraMinutes:-1},{maxExtraMinutes:Infinity}])assert.throws(()=>rankRouteCosts(routes,fuel,options),TypeError);
 assert.equal(rankRouteCosts([],fuel).recommendedRouteId,null);
});
