import test from 'node:test';
import assert from 'node:assert/strict';
import {optimizeFuelPurchases} from '../shared/fuel-purchases.mjs';
import {optimizeTwoFuelPurchases} from '../shared/fuel-split.mjs';

const fixture=(count=3)=>({vehicle:{kind:'petrol',capacityMilliUnits:30,initialMilliUnits:10,reserveMilliUnits:2,consumptionMilliUnitsPer100Km:100000},terminal:{minimumMilliUnits:2,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},legs:Array.from({length:count+1},(_,i)=>({distanceMeters:i===0?5:8,durationSeconds:0})),stationStopIndices:Array.from({length:count},(_,i)=>i),priceMilliEurosPerLitre:Array.from({length:count},(_,i)=>1703+i*101)});
const cents=(q,p)=>Number((BigInt(q)*BigInt(p)+5000n)/10000n);
// Enumerate complete positive quantity vectors, then replay the road. This
// oracle does not use the production cumulative-state bounds or residues.
function oracle(input){
 const {vehicle:v,terminal:t,legs,stationStopIndices:indices,priceMilliEurosPerLitre:prices}=input;
 const consumed=legs.map(l=>Number((BigInt(l.distanceMeters)*BigInt(v.consumptionMilliUnitsPer100Km)+99999n)/100000n)),target=Math.max(v.reserveMilliUnits,t.minimumMilliUnits),total=target+consumed.reduce((a,b)=>a+b,0)-v.initialMilliUnits;
 let best=null;
 function visit(q,remaining){
  if(q.length===indices.length-1){if(remaining<1)return;const quantities=[...q,remaining];let inventory=v.initialMilliUnits,pump=0;
   for(let leg=0;leg<legs.length;leg++){inventory-=consumed[leg];if(inventory<v.reserveMilliUnits)return;if(indices[pump]===leg)inventory+=quantities[pump++];if(inventory>v.capacityMilliUnits)return;}
   if(inventory!==target)return;const costs=quantities.map((value,i)=>cents(value,prices[i])),cost=costs.reduce((a,b)=>a+b,0);
   if(best===null||cost<best.totalPumpCostCents)best={purchaseMilliUnits:quantities,pumpCostCents:costs,totalPumpCostCents:cost,terminalMilliUnits:inventory};return;
  }
  for(let value=1;value<=remaining-(indices.length-q.length-1);value++)visit([...q,value],remaining-value);
 }
 if(total>=indices.length)visit([],total);return best;
}
function compare(input){const expected=oracle(input);if(!expected){assert.throws(()=>optimizeFuelPurchases(input),/no-feasible-split/);return;}const actual=optimizeFuelPurchases(input);for(const key of ['purchaseMilliUnits','pumpCostCents','totalPumpCostCents','terminalMilliUnits'])assert.deepEqual(actual[key],expected[key]);assert.equal(actual.search.complete,true);}

test('three mandatory purchases match an independent full-vector cent oracle',()=>compare(fixture()));
test('two-station callers preserve the existing exact analytic solver and metadata',()=>{const input=fixture(2);assert.deepEqual(optimizeFuelPurchases(input),optimizeTwoFuelPurchases(input));});
test('seeded small exhaustive vectors cover reserve, capacity, terminal, distinct price orders and lexicographic ties',()=>{
 let seed=72631;const random=max=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%max;};
 for(let attempt=0;attempt<240;attempt++){const count=3+random(3),input=fixture(count);input.vehicle.capacityMilliUnits=8+random(18);input.vehicle.initialMilliUnits=3+random(6);input.vehicle.reserveMilliUnits=random(3);input.terminal.minimumMilliUnits=random(4);input.legs=input.legs.map((_,i)=>({distanceMeters:i?1+random(4):random(4),durationSeconds:0}));input.priceMilliEurosPerLitre=input.priceMilliEurosPerLitre.map(()=>[1,1703,1999,2000,2001,9999][random(6)]);compare(input);}
});
test('eight mandatory purchases and zero-cost-cent ties retain the lexicographically smallest whole vector',()=>{const input=fixture(8);input.vehicle.initialMilliUnits=2;input.vehicle.capacityMilliUnits=20;input.vehicle.reserveMilliUnits=0;input.terminal.minimumMilliUnits=0;input.legs=input.legs.map((_,i)=>({distanceMeters:i===8?12:0,durationSeconds:0}));input.priceMilliEurosPerLitre.fill(1);compare(input);assert.deepEqual(optimizeFuelPurchases(input).purchaseMilliUnits,[1,1,1,1,1,1,1,3]);});
test('gapped station positions preserve independent per-leg consumption ceilings',()=>{const input=fixture();input.vehicle.consumptionMilliUnitsPer100Km=50001;input.legs=[1,1,3,1,3,1,13].map(distanceMeters=>({distanceMeters,durationSeconds:1}));input.stationStopIndices=[0,2,5];compare(input);});
test('each refill is necessary on the long road and tank capacity is respected',()=>{const input=fixture();input.vehicle={kind:'diesel',capacityMilliUnits:25000,initialMilliUnits:12000,reserveMilliUnits:5000,consumptionMilliUnitsPer100Km:8000};input.legs=[50000,200000,200000,200000].map(distanceMeters=>({distanceMeters,durationSeconds:100}));input.terminal.minimumMilliUnits=5000;const actual=optimizeFuelPurchases(input);assert.equal(actual.purchaseMilliUnits.length,3);assert.equal(actual.purchaseMilliUnits.reduce((a,b)=>a+b,0),45000);assert.equal(actual.terminalMilliUnits,5000);assert.equal(actual.search.algorithm,'integer-residue-dp');assert.ok(actual.search.evaluatedStates<=1000000);});
test('a 100-litre eight-pump search covers every state within the resource limit',()=>{const input=fixture(8);input.vehicle={kind:'petrol',capacityMilliUnits:100000,initialMilliUnits:0,reserveMilliUnits:0,consumptionMilliUnitsPer100Km:100000};input.terminal.minimumMilliUnits=0;input.legs=input.legs.map((_,i)=>({distanceMeters:i===8?100000:0,durationSeconds:0}));input.priceMilliEurosPerLitre.fill(2000);const actual=optimizeFuelPurchases(input);assert.equal(actual.search.complete,true);assert.equal(actual.search.feasibleStates,699952);assert.equal(actual.search.evaluatedStates,699952);assert.equal(actual.purchaseMilliUnits.reduce((a,b)=>a+b,0),100000);});
test('oversized exact search fails explicitly before allocation and never returns a partial optimum',()=>{const input=fixture();input.vehicle={kind:'petrol',capacityMilliUnits:1000000000,initialMilliUnits:0,reserveMilliUnits:0,consumptionMilliUnitsPer100Km:2000000};input.terminal.minimumMilliUnits=0;input.legs=[0,0,0,50000000].map(distanceMeters=>({distanceMeters,durationSeconds:0}));assert.throws(()=>optimizeFuelPurchases(input),/search-limit/);});
test('strict schema rejects extra data, nonpositive prices, sparse arrays and unordered duplicate pumps',()=>{for(const change of [v=>v.extra=true,v=>v.vehicle.kind='ev',v=>v.stationStopIndices=[0,0,2],v=>v.stationStopIndices=[1,0,2],v=>v.priceMilliEurosPerLitre[0]=0,v=>delete v.legs[1],v=>v.stationStopIndices=[0],v=>v.terminal.comparisonMode='explicit-inventory-value',v=>v.vehicle.capacityMilliUnits=1.2]){const input=fixture();change(input);assert.throws(()=>optimizeFuelPurchases(input),/invalid-fuel-purchases/);}});

test('complete constrained quantity vectors across three rounding periods match exact cost and lexicographic ties',()=>{
 const capacity=30000;
 for(const count of [3,5,8])for(const pair of [[1234,1235],[1235,1234],[2000,2000],[1,9999],[9999,1]]){
  const input=fixture(count);input.vehicle={kind:'petrol',capacityMilliUnits:capacity,initialMilliUnits:0,reserveMilliUnits:0,consumptionMilliUnitsPer100Km:100000};input.terminal.minimumMilliUnits=0;
  input.legs=Array.from({length:count+1},(_,index)=>({distanceMeters:index<2?0:index===count?5:capacity,durationSeconds:0}));input.priceMilliEurosPerLitre=[...pair,...Array(count-2).fill(1703)];
  // A full tank is consumed between every later pair of pumps. Replaying
  // these legs forces q1+q2=capacity, each intervening refill=capacity and
  // the last refill=5. Enumerate every remaining complete vector directly;
  // the oracle uses neither production bounds nor the residue transition.
  let expected=null;
  for(let first=1;first<capacity;first++){
   const quantities=[first,capacity-first,...Array(count-3).fill(capacity),5],costs=quantities.map((quantity,index)=>cents(quantity,input.priceMilliEurosPerLitre[index])),total=costs.reduce((sum,value)=>sum+value,0);
   if(expected===null||total<expected.totalPumpCostCents)expected={purchaseMilliUnits:quantities,pumpCostCents:costs,totalPumpCostCents:total};
  }
  if(expected===null)throw new Error('empty constrained oracle');
  const actual=optimizeFuelPurchases(input);
  for(const key of ['purchaseMilliUnits','pumpCostCents','totalPumpCostCents'])assert.deepEqual(actual[key],expected[key],`count=${count}, prices=${pair.join(',')}, field=${key}`);
  assert.equal(actual.terminalMilliUnits,0);assert.equal(actual.search.complete,true);
 }
});

test('narrow feasible domains keep cumulative quantities and exact cents above signed 32-bit bounds',()=>{
 const quantity=1000000000,input=fixture(8);input.vehicle={kind:'petrol',capacityMilliUnits:quantity,initialMilliUnits:quantity,reserveMilliUnits:0,consumptionMilliUnitsPer100Km:2000000};input.terminal.minimumMilliUnits=0;
 input.legs=Array.from({length:9},()=>({distanceMeters:50000000,durationSeconds:0}));input.priceMilliEurosPerLitre=[9999,9998,1,5000,5001,9999,2001,9999];
 // Every leg consumes the entire tank, independently forcing every refill
 // to its capacity. The direct BigInt pump oracle never uses DP arithmetic.
 const expectedCosts=input.priceMilliEurosPerLitre.map(unit=>Number((BigInt(quantity)*BigInt(unit)+5000n)/10000n)),actual=optimizeFuelPurchases(input);
 assert.deepEqual(actual.purchaseMilliUnits,Array(8).fill(quantity));assert.deepEqual(actual.pumpCostCents,expectedCosts);
 assert.equal(actual.purchaseMilliUnits.reduce((sum,value)=>sum+value,0),8000000000);assert.equal(actual.totalPumpCostCents,5199800000);assert.equal(actual.totalPumpCostCents,expectedCosts.reduce((sum,value)=>sum+value,0));
 assert.equal(actual.terminalMilliUnits,0);assert.equal(actual.search.complete,true);assert.equal(actual.search.feasibleStates,8);assert.equal(actual.search.evaluatedStates,8);
});
