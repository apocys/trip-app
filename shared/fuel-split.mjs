const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===keys.length&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&keys.includes(key));
const dense=(value,min,max)=>Array.isArray(value)&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const fail=()=>{throw new TypeError('invalid-fuel-split');};
const impossible=()=>{throw new TypeError('no-feasible-split');};
const price=(quantity,unit)=>Number((BigInt(quantity)*BigInt(unit)+5000n)/10000n);

/** Exact two-positive-purchase optimum for fixed ordered source stations and
 * declared constant consumption. Every leg rounds consumption upward in mL;
 * each pump transaction rounds separately to cents. No traffic, fees, access,
 * timing or alternative station search is inferred.
 * @param {{vehicle:any,terminal:any,legs:any[],stationStopIndices:number[],priceMilliEurosPerLitre:number[]}} input
 */
export function optimizeTwoFuelPurchases(input){
 if(!exact(input,['vehicle','terminal','legs','stationStopIndices','priceMilliEurosPerLitre']))fail();
 const {vehicle:v,terminal:t,legs,stationStopIndices:indices,priceMilliEurosPerLitre:prices}=input;
 if(!exact(v,['kind','capacityMilliUnits','initialMilliUnits','reserveMilliUnits','consumptionMilliUnitsPer100Km'])||!['petrol','diesel'].includes(v.kind)||!integer(v.capacityMilliUnits,1,1000000000)||!integer(v.initialMilliUnits,0,v.capacityMilliUnits)||!integer(v.reserveMilliUnits,0,v.capacityMilliUnits)||!integer(v.consumptionMilliUnitsPer100Km,1,2000000)||!exact(t,['minimumMilliUnits','comparisonMode','inventoryPriceMilliEurosPerUnit'])||t.comparisonMode!=='equal-inventory'||!integer(t.minimumMilliUnits,0,v.capacityMilliUnits)||t.inventoryPriceMilliEurosPerUnit!==null&&!integer(t.inventoryPriceMilliEurosPerUnit,0,100000))fail();
 if(!dense(legs,3,9)||legs.some(leg=>!exact(leg,['distanceMeters','durationSeconds'])||!integer(leg.distanceMeters,0,50000000)||!integer(leg.durationSeconds,0,31536000))||!dense(indices,2,2)||!indices.every(index=>integer(index,0,legs.length-2))||indices[0]>=indices[1]||!dense(prices,2,2)||!prices.every(value=>integer(value,1,9999)))fail();
 const consumed=legs.map(leg=>Number((BigInt(leg.distanceMeters)*BigInt(v.consumptionMilliUnitsPer100Km)+99999n)/100000n)),cumulative=[];let sum=0;
 for(const value of consumed){sum+=value;cumulative.push(sum);}
 const [a,b]=indices,I=v.initialMilliUnits,C=v.capacityMilliUnits,R=v.reserveMilliUnits,T=Math.max(R,t.minimumMilliUnits),Q=T+sum-I;
 if(I-cumulative[a]<R||I+Q-cumulative[b]>C||Q<2)impossible();
 const lower=Math.max(1,R+cumulative[b]-I),upper=Math.min(Q-1,C-I+cumulative[a]);
 if(lower>upper)impossible();
 // f(x+10000)=f(x)+p1-p2 exactly. A cheaper first pump moves
 // every residue to the final period; otherwise the initial period contains
 // its optimum and the globally smallest first quantity on a cent-cost tie.
 const start=prices[0]<prices[1]?Math.max(lower,upper-9999):lower,end=prices[0]<prices[1]?upper:Math.min(upper,lower+9999);
 let best=null;
 for(let q1=start;q1<=end;q1++){const q2=Q-q1,cents=[price(q1,prices[0]),price(q2,prices[1])],total=cents[0]+cents[1];if(best===null||total<best.totalPumpCostCents)best={purchaseMilliUnits:[q1,q2],pumpCostCents:cents,totalPumpCostCents:total};}
 let inventory=I;
 for(let index=0;index<consumed.length;index++){inventory-=consumed[index];if(inventory<R)impossible();if(index===a)inventory+=best.purchaseMilliUnits[0];if(index===b)inventory+=best.purchaseMilliUnits[1];if(inventory>C)impossible();}
 if(inventory!==T)impossible();
 return {...best,terminalMilliUnits:inventory,search:{complete:true,evaluatedSplits:end-start+1,feasibleSplits:upper-lower+1}};
}
