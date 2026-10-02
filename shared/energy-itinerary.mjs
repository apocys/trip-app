/** Finite user-declared energy transactions. No tariff, traffic or venue feasibility is inferred. */
const MAX_ENERGY = 1000000000;
const MAX_SECONDS = 31536000;
const MAX_CENTS = 1000000000;
export const ENERGY_SEARCH_LIMITS = Object.freeze({maxLabels:50000,maxTransitions:1000000,maxPlans:2000});
const lexical = (a,b) => a<b?-1:a>b?1:0;
const safeId = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/;
const safeUnknown = /^[a-z][a-z0-9-]{0,63}$/;

function record(value, fields) {
  if (!value || typeof value!=='object' || Array.isArray(value) || ![Object.prototype,null].includes(Object.getPrototypeOf(value))) throw new TypeError('Use a plain finite energy record.');
  const keys=Reflect.ownKeys(value);
  if (keys.length!==fields.length || keys.some(key=>typeof key!=='string'||!fields.includes(key))) throw new TypeError('Unsupported energy fields.');
}
function integer(value,min,max) {
  if (!Number.isSafeInteger(value)||value<min||value>max) throw new TypeError('Use a bounded integer with explicit energy, time or cent units.');
  return value===0?0:value;
}
function identifier(value) {
  if (typeof value!=='string'||!safeId.test(value)) throw new TypeError('Use a safe unique identifier.');
  return value;
}
function array(value,max) {
  if (!Array.isArray(value)||value.length>max||Reflect.ownKeys(value).length!==value.length+1||value.some((_,index)=>!Object.hasOwn(value,index))) throw new TypeError('Use a bounded dense energy array.');
  for(let index=0;index<value.length;index++)if(!Object.hasOwn(value,index))throw new TypeError('Use a dense energy array.');
  return value;
}
function unique(items) {
  if (new Set(items.map(item=>item.id)).size!==items.length) throw new TypeError('Energy identifiers must be unique within their scope.');
  return items.sort((a,b)=>lexical(a.id,b.id));
}
function costs(value) {
  return unique(array(value,32).map(item=>{
    record(item,['id','cents']);
    return {id:identifier(item.id),cents:item.cents===null?null:integer(item.cents,0,MAX_CENTS)};
  }));
}
/** Strict JSON projection; unsupported constraints/tariff fields are rejected rather than ignored. */
export function normalizeEnergyItinerary(input) {
  return normalizeEnergyModel(input,3);
}
/** Internal closed-universe projection. Public finite comparisons stay at three. */
export function normalizeEnergySearchItinerary(input) {
  return normalizeEnergyModel(input,24);
}
function normalizeEnergyModel(input,candidateLimit) {
  record(input,['version','vehicle','candidates','terminal','ranking']);
  if(input.version!==1)throw new TypeError('Unsupported energy model version.');
  record(input.vehicle,['kind','capacityMilliUnits','initialMilliUnits','reserveMilliUnits','consumptionMilliUnitsPer100Km']);
  const sourceVehicle=input.vehicle;
  if(!['petrol','diesel','ev'].includes(sourceVehicle.kind))throw new TypeError('Unsupported energy unit.');
  const capacity=integer(sourceVehicle.capacityMilliUnits,1,MAX_ENERGY);
  const vehicle={kind:sourceVehicle.kind,capacityMilliUnits:capacity,initialMilliUnits:integer(sourceVehicle.initialMilliUnits,0,capacity),reserveMilliUnits:integer(sourceVehicle.reserveMilliUnits,0,capacity),consumptionMilliUnitsPer100Km:integer(sourceVehicle.consumptionMilliUnitsPer100Km,1,2000000)};
  record(input.terminal,['minimumMilliUnits','comparisonMode','inventoryPriceMilliEurosPerUnit']);
  if(!['equal-inventory','explicit-inventory-value'].includes(input.terminal.comparisonMode))throw new TypeError('Choose an explicit terminal inventory comparison.');
  const terminal={minimumMilliUnits:integer(input.terminal.minimumMilliUnits,0,capacity),comparisonMode:input.terminal.comparisonMode,inventoryPriceMilliEurosPerUnit:input.terminal.inventoryPriceMilliEurosPerUnit===null?null:integer(input.terminal.inventoryPriceMilliEurosPerUnit,0,100000)};
  const hasCashCap=Object.hasOwn(input.ranking??{},'maxCashCostCents');
  record(input.ranking,['valueOfTimeCentsPerHour','maxExtraSeconds',...(hasCashCap?['maxCashCostCents']:[])]);
  const ranking={valueOfTimeCentsPerHour:integer(input.ranking.valueOfTimeCentsPerHour,0,10000000),maxExtraSeconds:input.ranking.maxExtraSeconds===null?null:integer(input.ranking.maxExtraSeconds,0,MAX_SECONDS)};
  if(hasCashCap)ranking.maxCashCostCents=input.ranking.maxCashCostCents===null?null:integer(input.ranking.maxCashCostCents,0,MAX_CENTS);
  const candidates=unique(array(input.candidates,candidateLimit).map(candidate=>{
    record(candidate,['id','legs','stops','routeCosts']);
    const id=identifier(candidate.id);
    const legs=array(candidate.legs,9).map(leg=>{
      record(leg,['distanceMeters','durationSeconds']);
      return {distanceMeters:integer(leg.distanceMeters,0,50000000),durationSeconds:integer(leg.durationSeconds,0,MAX_SECONDS)};
    });
    if(!legs.length)throw new TypeError('A finite candidate requires a road leg.');
    const stops=array(candidate.stops,8).map(stop=>{
      record(stop,['id','elapsedSeconds','costs','energyOffers','energyRequired']);
      if(typeof stop.energyRequired!=='boolean')throw new TypeError('Declare whether energy purchase is required.');
      const energyOffers=unique(array(stop.energyOffers,32).map(offer=>{
        record(offer,['id','purchaseMilliUnits','fromMilliUnits','durationSeconds','costCents','unknownComponents']);
        if(vehicle.kind==='ev'&&offer.fromMilliUnits===null)throw new TypeError('An EV transaction requires its exact starting energy.');
        const unknownComponents=array(offer.unknownComponents,32).map(key=>{
          if(typeof key!=='string'||!safeUnknown.test(key))throw new TypeError('Use safe unknown cost keys.');
          return key;
        });
        if(new Set(unknownComponents).size!==unknownComponents.length)throw new TypeError('Unknown cost keys must be unique.');
        return {id:identifier(offer.id),purchaseMilliUnits:integer(offer.purchaseMilliUnits,1,capacity),fromMilliUnits:offer.fromMilliUnits===null?null:integer(offer.fromMilliUnits,0,capacity),durationSeconds:integer(offer.durationSeconds,0,MAX_SECONDS),costCents:offer.costCents===null?null:integer(offer.costCents,0,MAX_CENTS),unknownComponents:unknownComponents.sort(lexical)};
      }));
      return {id:identifier(stop.id),elapsedSeconds:integer(stop.elapsedSeconds,0,MAX_SECONDS),costs:costs(stop.costs),energyOffers,energyRequired:stop.energyRequired};
    });
    if(stops.length!==legs.length-1||new Set(stops.map(stop=>stop.id)).size!==stops.length)throw new TypeError('Unique ordered stops must match road legs.');
    return {id,legs,stops,routeCosts:costs(candidate.routeCosts)};
  }));
  return {version:1,vehicle,candidates,terminal,ranking};
}
function limitsFor(options) {
  if(!options||typeof options!=='object'||Array.isArray(options)||![Object.prototype,null].includes(Object.getPrototypeOf(options)))throw new TypeError('Use explicit bounded search limits.');
  const keys=Reflect.ownKeys(options);
  if(keys.some(key=>typeof key!=='string'||!Object.hasOwn(ENERGY_SEARCH_LIMITS,key)))throw new TypeError('Unsupported search limit.');
  return Object.fromEntries(Object.entries(ENERGY_SEARCH_LIMITS).map(([key,max])=>[key,Object.hasOwn(options,key)?integer(options[key],1,max):max]));
}
function rounded(numerator,denominator) {
  const result=Number((numerator+denominator/2n)/denominator);
  if(!Number.isSafeInteger(result))throw new RangeError('Energy estimate exceeds integer cents.');
  return result;
}
function componentCosts(items,prefix) {
  let cash=0;
  const unknown=[];
  for(const item of items)if(item.cents===null)unknown.push(`${prefix}/cost:${item.id}`);else cash+=item.cents;
  return {cash,unknown};
}
function obligations(...lists) {return [...new Set(lists.flat())].sort(lexical);}
function stateKey(label) {return JSON.stringify([label.energy,label.unknown]);}
function signature(label) {return JSON.stringify([label.candidateId,label.actions.map(action=>[action.stopId,action.offerId])]);}
/** Exact identical-inventory/obligation dominance; surplus and unknown fees are never substituted. */
function keepLabel(groups,label) {
  const key=stateKey(label),frontier=groups.get(key)??[];
  // Cash ascends and elapsed time strictly descends on this two-dimensional
  // frontier. Binary search avoids an all-pairs dominance scan per transition.
  let low=0,high=frontier.length;
  while(low<high){const middle=(low+high)>>>1;if(frontier[middle].cash<label.cash)low=middle+1;else high=middle;}
  const index=low,previous=frontier[index-1],sameCash=frontier[index];
  if(previous&&previous.elapsed<=label.elapsed)return;
  if(sameCash&&sameCash.cash===label.cash&&(sameCash.elapsed<label.elapsed||sameCash.elapsed===label.elapsed&&lexical(signature(sameCash),signature(label))<=0))return;
  let end=index;
  while(end<frontier.length&&frontier[end].elapsed>=label.elapsed)end++;
  frontier.splice(index,end-index,label);
  groups.set(key,frontier);
}
function flatten(groups) {return [...groups.values()].flat();}
class SearchLimit extends Error {}
/**
 * Integer mL for liquid fuel, Wh for EV; constant declared consumption per 100km.
 * Purchase offers are finite complete transactions, not tariffs to interpolate.
 * Every arrival must retain reserve; stop and energy durations add separately.
 * Limits bound generated feasible labels, attempted transitions and terminal plans.
 * No global or full-trip optimality is claimed beyond the supplied finite choices.
 * @param {any} input
 * @param {{maxLabels?:number,maxTransitions?:number,maxPlans?:number}} options
 */
export function optimizeEnergyItinerary(input,options={}) {
  return optimizeEnergyModel(normalizeEnergyItinerary(input),options);
}
/** Assess a complete internal universe together; never merge chunk winners.
 * @param {any} input
 * @param {{maxLabels?:number,maxTransitions?:number,maxPlans?:number}} options
 */
export function optimizeEnergySearchItinerary(input,options={}) {
  return optimizeEnergyModel(normalizeEnergySearchItinerary(input),options);
}
function optimizeEnergyModel(model,options) {
  const limits=limitsFor(options);
  const search={labels:0,transitions:0,plans:0,exhaustive:true,limits};
  const terminals=new Map();
  const count=kind=>{if(search[kind]>=limits[kind==='labels'?'maxLabels':'maxTransitions'])throw new SearchLimit();search[kind]++;};
  const generated=label=>{count('labels');return label;};
  let exhausted=false;
  try {
    for(const candidate of model.candidates) {
      const initialCosts=componentCosts(candidate.routeCosts,`candidate:${candidate.id}`);
      let active=[generated({candidateId:candidate.id,energy:model.vehicle.initialMilliUnits,cash:initialCosts.cash,elapsed:0,unknown:initialCosts.unknown,actions:[],legs:[]})];
      for(let index=0;index<candidate.legs.length;index++) {
        const leg=candidate.legs[index];
        const consumed=Number((BigInt(leg.distanceMeters)*BigInt(model.vehicle.consumptionMilliUnitsPer100Km)+99999n)/100000n);
        const driven=new Map();
        for(const label of active) {
          count('transitions');
          const remaining=label.energy-consumed;
          if(remaining<model.vehicle.reserveMilliUnits)continue;
          const next=generated({...label,energy:remaining,elapsed:label.elapsed+leg.durationSeconds,legs:[...label.legs,{index,distanceMeters:leg.distanceMeters,durationSeconds:leg.durationSeconds,consumedMilliUnits:consumed,remainingMilliUnits:remaining}]});
          keepLabel(driven,next);
        }
        active=flatten(driven);
        const stop=candidate.stops[index];
        if(stop) {
          const advanced=new Map(),stopCosts=componentCosts(stop.costs,`candidate:${candidate.id}/stop:${stop.id}`);
          // Scoped obligations depend on the declared offer, never the active
          // energy label. Reuse one list instead of allocating it per branch.
          const offers=[...(stop.energyRequired?[]:[null]),...stop.energyOffers].map(offer=>({offer,unknown:offer?obligations(offer.costCents===null?[`candidate:${candidate.id}/stop:${stop.id}/offer:${offer.id}/cost`]:[],offer.unknownComponents.map(key=>`candidate:${candidate.id}/stop:${stop.id}/offer:${offer.id}/${key}`)):[]}));
          for(const label of active)for(const {offer,unknown:offerUnknown} of offers) {
            count('transitions');
            if(offer&&offer.fromMilliUnits!==null&&offer.fromMilliUnits!==label.energy)continue;
            const energy=label.energy+(offer?.purchaseMilliUnits??0);
            if(energy>model.vehicle.capacityMilliUnits)continue;
            const action=offer?{stopId:stop.id,offerId:offer.id,purchaseMilliUnits:offer.purchaseMilliUnits,fromMilliUnits:label.energy,toMilliUnits:energy,durationSeconds:offer.durationSeconds,costCents:offer.costCents,unknownComponents:offerUnknown}:null;
            const next=generated({...label,energy,cash:label.cash+stopCosts.cash+(offer?.costCents??0),elapsed:label.elapsed+stop.elapsedSeconds+(offer?.durationSeconds??0),unknown:obligations(label.unknown,stopCosts.unknown,offerUnknown),actions:action?[...label.actions,action]:label.actions});
            keepLabel(advanced,next);
          }
          active=flatten(advanced);
        }
        if(!active.length)break;
      }
      for(const label of active) {
        if(label.energy<model.terminal.minimumMilliUnits)continue;
        keepLabel(terminals,label);
        const terminalCount=flatten(terminals).length;
        if(terminalCount>limits.maxPlans)throw new SearchLimit();
        search.plans=terminalCount;
      }
    }
  } catch(error) {if(!(error instanceof SearchLimit))throw error;exhausted=true;search.exhaustive=false;}
  const terminalLabels=flatten(terminals).sort((a,b)=>lexical(signature(a),signature(b)));
  // A prospective insertion may trigger the output bound; retain only a bounded
  // partial witness set and explicitly prohibit every winner after exhaustion.
  const bounded=terminalLabels.slice(0,limits.maxPlans);
  search.plans=bounded.length;
  const cashCap=model.ranking.maxCashCostCents??null;
  // Unknown charges can only increase this nonnegative payable lower bound.
  // Retain exceeded terminal witnesses; never prune purchases by adjusted value.
  const cashFeasible=bounded.filter(label=>cashCap===null||label.cash<=cashCap);
  const fastest=cashFeasible.length?Math.min(...cashFeasible.map(label=>label.elapsed)):0;
  const valued=model.terminal.comparisonMode==='explicit-inventory-value'&&model.terminal.inventoryPriceMilliEurosPerUnit!==null;
  const plans=bounded.map((label,index)=>{
    const cashCostCents=label.unknown.length?null:label.cash;
    const terminalInventoryValueCents=valued?rounded(BigInt(label.energy)*BigInt(model.terminal.inventoryPriceMilliEurosPerUnit),10000n):null;
    const adjustedCostCents=cashCostCents!==null&&terminalInventoryValueCents!==null?cashCostCents-terminalInventoryValueCents:null;
    const extraSeconds=label.elapsed-fastest;
    return {planId:`energy-plan-${index+1}`,candidateId:label.candidateId,legs:label.legs,actions:label.actions,terminalMilliUnits:label.energy,elapsedSeconds:label.elapsed,knownSubtotalCents:label.cash,cashCostCents,unknownComponents:[...label.unknown],terminalInventoryValueCents,adjustedCostCents,comparisonCostCents:valued?adjustedCostCents:cashCostCents,timePenaltyCents:rounded(BigInt(label.elapsed)*BigInt(model.ranking.valueOfTimeCentsPerHour),3600n),extraSeconds,eligible:(cashCap===null||label.cash<=cashCap)&&(model.ranking.maxExtraSeconds===null||extraSeconds<=model.ranking.maxExtraSeconds),...(cashCap===null?{}:{budgetStatus:label.cash>cashCap?'exceeded':label.unknown.length?'unverified':'within-declared-costs'})};
  });
  const eligible=plans.filter(plan=>plan.eligible);
  const unknownCandidateIds=[...new Set(plans.filter(plan=>plan.budgetStatus!=='exceeded'&&plan.unknownComponents.length).map(plan=>plan.candidateId))].sort(lexical);
  const groups=new Map();
  for(const plan of eligible) {
    const key=valued?'valued':`${plan.terminalMilliUnits}`;
    const grouped=groups.get(key)??[];grouped.push(plan);groups.set(key,grouped);
  }
  const frontiers=[...groups.entries()].sort(([a],[b])=>valued?0:Number(a)-Number(b)).map(([,group])=>{
    const frontier=group.filter(plan=>!group.some(other=>other!==plan&&other.comparisonCostCents!==null&&plan.comparisonCostCents!==null&&JSON.stringify(other.unknownComponents)===JSON.stringify(plan.unknownComponents)&&other.comparisonCostCents<=plan.comparisonCostCents&&other.elapsedSeconds<=plan.elapsedSeconds&&(other.comparisonCostCents<plan.comparisonCostCents||other.elapsedSeconds<plan.elapsedSeconds||lexical(other.planId,plan.planId)<0)));
    return {terminalMilliUnits:valued?null:group[0].terminalMilliUnits,planIds:frontier.map(plan=>plan.planId)};
  });
  const completeComparable=!exhausted&&eligible.length>0&&unknownCandidateIds.length===0&&(valued||model.terminal.comparisonMode==='equal-inventory'&&groups.size===1);
  let recommendedPlanId=null,cheapestPlanId=null;
  const tie=(a,b)=>a.elapsedSeconds-b.elapsedSeconds||lexical(a.planId,b.planId);
  if(completeComparable) {
    const byCash=[...eligible].sort((a,b)=>a.comparisonCostCents-b.comparisonCostCents||tie(a,b));
    const score=plan=>BigInt(plan.comparisonCostCents)*3600n+BigInt(plan.elapsedSeconds)*BigInt(model.ranking.valueOfTimeCentsPerHour);
    const byScore=[...eligible].sort((a,b)=>{const delta=score(a)-score(b);return delta<0n?-1:delta>0n?1:tie(a,b);});
    cheapestPlanId=byCash[0].planId;recommendedPlanId=byScore[0].planId;
  }
  const status=exhausted?'search-limit':plans.length?'ready':'no-feasible';
  const recommendationBasis=exhausted?'search-limit':!plans.length?'no-feasible':cashCap!==null&&!cashFeasible.length?'cash-budget-exceeded':unknownCandidateIds.length?'unknown-costs':model.terminal.comparisonMode==='explicit-inventory-value'&&!valued?'inventory-value-missing':!completeComparable?'unequal-terminal-inventory':'complete-cost-time';
  return {status,scope:'provided-finite-candidates',plans,frontiers,recommendedPlanId,cheapestPlanId,completeComparable,unknownCandidateIds,recommendationBasis,search};
}
