import {optimizeTwoFuelPurchases} from './fuel-split.mjs';

const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const fail=reason=>{throw new TypeError(reason);};
const price=(quantity,unit)=>Number((BigInt(quantity)*BigInt(unit)+5000n)/10000n);
const MODULUS=10000,MAX_STATES=1000000;

/** Exact integer-mL purchases at 1..8 required ordered liquid-fuel stations.
 * The road, prices, constant consumption and equal terminal inventory are
 * fixed inputs. It does not search station choice, order, timing or fees.
 * Oversized domains fail before search rather than return a partial optimum.
 * @param {{vehicle:any,terminal:any,legs:any[],stationStopIndices:number[],priceMilliEurosPerLitre:number[]}} input
 */
export function optimizeFuelPurchases(input){
 if(!exact(input,['vehicle','terminal','legs','stationStopIndices','priceMilliEurosPerLitre']))fail('invalid-fuel-purchases');
 const {vehicle:v,terminal:t,legs,stationStopIndices:indices,priceMilliEurosPerLitre:prices}=input;
 if(!exact(v,['kind','capacityMilliUnits','initialMilliUnits','reserveMilliUnits','consumptionMilliUnitsPer100Km'])||!['petrol','diesel'].includes(v.kind)||!integer(v.capacityMilliUnits,1,1000000000)||!integer(v.initialMilliUnits,0,v.capacityMilliUnits)||!integer(v.reserveMilliUnits,0,v.capacityMilliUnits)||!integer(v.consumptionMilliUnitsPer100Km,1,2000000)||!exact(t,['minimumMilliUnits','comparisonMode','inventoryPriceMilliEurosPerUnit'])||t.comparisonMode!=='equal-inventory'||!integer(t.minimumMilliUnits,0,v.capacityMilliUnits)||t.inventoryPriceMilliEurosPerUnit!==null&&!integer(t.inventoryPriceMilliEurosPerUnit,0,100000))fail('invalid-fuel-purchases');
 if(!dense(legs,2,9)||legs.some(leg=>!exact(leg,['distanceMeters','durationSeconds'])||!integer(leg.distanceMeters,0,50000000)||!integer(leg.durationSeconds,0,31536000))||!dense(indices,1,8)||!indices.every((index,i)=>integer(index,0,legs.length-2)&&(i===0||indices[i-1]<index))||!dense(prices,indices.length,indices.length)||!prices.every(value=>integer(value,1,9999)))fail('invalid-fuel-purchases');
 // Keep the analytic two-pump reduction, including its large-tank support.
 if(indices.length===2)return optimizeTwoFuelPurchases(input);
 const consumed=legs.map(leg=>Number((BigInt(leg.distanceMeters)*BigInt(v.consumptionMilliUnitsPer100Km)+99999n)/100000n)),cumulative=[];let sum=0;
 for(const value of consumed){sum+=value;cumulative.push(sum);}
 const I=v.initialMilliUnits,C=v.capacityMilliUnits,R=v.reserveMilliUnits,T=Math.max(R,t.minimumMilliUnits),Q=T+sum-I,n=indices.length;
 if(n===1){
  if(!integer(Q,1,C))fail('no-feasible-split');
  let inventory=I;
  for(const [index,used] of consumed.entries()){
   inventory-=used;if(inventory<R)fail('no-feasible-split');
   if(index===indices[0]){inventory+=Q;if(inventory>C)fail('no-feasible-split');}
  }
  if(inventory!==T)fail('no-feasible-split');
  const cents=price(Q,prices[0]);
  return {purchaseMilliUnits:[Q],pumpCostCents:[cents],totalPumpCostCents:cents,terminalMilliUnits:inventory,search:{complete:true,evaluatedStates:1,feasibleStates:1,algorithm:'single-terminal-deficit'}};
 }
 if(I-cumulative[indices[0]]<R||I+Q-cumulative[indices[n-1]]>C||Q<n)fail('no-feasible-split');
 // P is total bought so far. Arrival at the next pump imposes its lower
 // bound; current tank headroom imposes its upper bound. Q fixes the tail.
 const bounds=indices.map((index,i)=>i===n-1?{lower:Q,upper:Q}:{lower:Math.max(i+1,R-I+cumulative[indices[i+1]]),upper:Math.min(Q-(n-i-1),C-I+cumulative[index])});
 for(let i=1;i<n;i++)bounds[i].lower=Math.max(bounds[i].lower,bounds[i-1].lower+1);
 for(let i=n-2;i>=0;i--)bounds[i].upper=Math.min(bounds[i].upper,bounds[i+1].upper-1);
 if(bounds.some(row=>row.lower>row.upper))fail('no-feasible-split');
 const feasibleStates=bounds.reduce((total,row)=>total+row.upper-row.lower+1,0);
 if(feasibleStates>MAX_STATES)fail('search-limit');
 // Products stay exact Number integers: at most 9e9 mL * 9999. Consumed
 // units and final transaction multiplication are independently BigInt.
 let previous={lower:0,costs:new Float64Array([0]),ranks:new Int32Array([0])};
 const stages=[];let evaluatedStates=0;
 for(let stage=0;stage<n;stage++){
  const {lower,upper}=bounds[stage],width=upper-lower+1,p=prices[stage],costs=new Float64Array(width).fill(Infinity),ranks=new Int32Array(width).fill(-1),parents=new Int32Array(width).fill(-1),adjusted=new Float64Array(previous.costs.length),prefix=new Int32Array(MODULUS+1).fill(-1),suffix=new Int32Array(MODULUS+1).fill(-1);
  const better=(a,b)=>a<0?b:b<0?a:adjusted[a]<adjusted[b]||adjusted[a]===adjusted[b]&&previous.ranks[a]<previous.ranks[b]?a:b;
  const insert=(tree,key,index)=>{for(let k=key;k<=MODULUS;k+=k&-k)tree[k]=better(tree[k],index);};
  const query=(tree,key)=>{let best=-1;for(let k=key;k>0;k-=k&-k)best=better(best,tree[k]);return best;};
  let eligible=0;
  for(let index=0;index<width;index++){
   const y=lower+index;
   while(eligible<previous.costs.length&&previous.lower+eligible<y){
    if(Number.isFinite(previous.costs[eligible])){const product=p*(previous.lower+eligible),residue=product%MODULUS;adjusted[eligible]=previous.costs[eligible]-Math.floor(product/MODULUS);insert(prefix,residue+1,eligible);insert(suffix,MODULUS-residue,eligible);}
    eligible++;
   }
   const product=p*y+5000,residue=product%MODULUS,a=query(prefix,residue+1),b=query(suffix,MODULUS-residue-1),aCost=a<0?Infinity:adjusted[a],bCost=b<0?Infinity:adjusted[b]-1;
   let parent=-1;
   if(aCost<bCost)parent=a;else if(bCost<aCost)parent=b;else if(a>=0&&b>=0)parent=previous.ranks[a]<previous.ranks[b]?a:b;else parent=a>=0?a:b;
   if(parent>=0){parents[index]=parent;costs[index]=Math.floor(product/MODULUS)+Math.min(aCost,bCost);}
   evaluatedStates++;
  }
  // Rank complete prefixes lexicographically. Ascending y visits quantities
  // ascending within a fixed parent; stable buckets avoid an O(C log C) sort.
  const heads=new Int32Array(previous.costs.length).fill(-1),tails=new Int32Array(previous.costs.length).fill(-1),next=new Int32Array(width).fill(-1);
  for(let index=0;index<width;index++){if(parents[index]<0)continue;const rank=previous.ranks[parents[index]];if(heads[rank]<0)heads[rank]=index;else next[tails[rank]]=index;tails[rank]=index;}
  let rank=0;for(const head of heads)for(let index=head;index>=0;index=next[index])ranks[index]=rank++;
  if(rank===0)fail('no-feasible-split');
  stages.push({lower,parents});previous={lower,costs,ranks};
 }
 const quantities=new Array(n);let current=0;
 for(let stage=n-1;stage>=0;stage--){const y=stages[stage].lower+current,parent=stages[stage].parents[current],x=stage===0?0:stages[stage-1].lower+parent;quantities[stage]=y-x;current=parent;}
 let inventory=I,pump=0;
 for(let leg=0;leg<consumed.length;leg++){inventory-=consumed[leg];if(inventory<R)fail('no-feasible-split');if(indices[pump]===leg)inventory+=quantities[pump++];if(inventory>C)fail('no-feasible-split');}
 if(inventory!==T||quantities.some(q=>!integer(q,1,C)))fail('no-feasible-split');
 const pumpCostCents=quantities.map((q,i)=>price(q,prices[i])),totalPumpCostCents=pumpCostCents.reduce((a,b)=>a+b,0);
 if(totalPumpCostCents!==previous.costs[0])fail('no-feasible-split');
 return {purchaseMilliUnits:quantities,pumpCostCents,totalPumpCostCents,terminalMilliUnits:inventory,search:{complete:true,evaluatedStates,feasibleStates,algorithm:'integer-residue-dp'}};
}
