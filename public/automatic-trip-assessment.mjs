import {prepareAutomaticTripJourneys} from './automatic-trip-journeys.mjs';
import {itineraryComparisonRequest,itineraryComparisonResponseCurrent,itineraryCompatibilityKey} from './itinerary-comparison-ui.mjs';

const fail=code=>{throw new TypeError(code);};
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};

/** The ordinary three-card endpoint stays bounded. Automatic searches send the
 * entire closed universe to a separate private assessment, never chunk winners.
 */
export function automaticTripAssessmentRequest(plans,{now=Date.now(),online=true}={}){
 if(!Array.isArray(plans)||plans.length<1||plans.length>24||Reflect.ownKeys(plans).length!==plans.length+1||Array.from({length:plans.length},(_,index)=>!Object.hasOwn(plans,index)).some(Boolean)||plans.some(plan=>plan?.mode!==undefined)||new Set(plans.map(plan=>plan.id)).size!==plans.length)fail('invalid');
 if(new Set(plans.map(itineraryCompatibilityKey)).size!==1)fail('changed');
 const request={candidates:plans.map(plan=>itineraryComparisonRequest([plan],{now,online,requestTolls:false}).candidates[0])};
 if(new TextEncoder().encode(JSON.stringify(request)).length>262144)fail('searchLimit');
 return request;
}

const assess=async(request,{signal})=>{
 const response=await fetch('/api/itinerary-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});
 if(!response.ok)fail('unavailable');return response.json();
};
const purchases=async(request,{signal})=>{
 const response=await fetch('/api/fuel-purchase-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});
 if(!response.ok)fail('unavailable');return response.json();
};

/** Detached generation and one global private comparison. Search completion
 * only covers the supplied offer/station universe; unknown costs remain unknown.
 * @param {any} current
 * @param {any} batch
 * @param {any} dependencies
 */
export async function assessAutomaticTripJourneys(current,batch,dependencies={}){
 const {assessItineraries=assess,planFuelPurchases=purchases,now=()=>Date.now(),signal,isCurrent=()=>true,...rest}=dependencies;
 const clock=typeof now==='function'?now:()=>now,identity=JSON.stringify(current),inputIdentity=JSON.stringify(batch);
 function guard(){if(signal?.aborted)fail('cancelled');if(!isCurrent()||JSON.stringify(current)!==identity||JSON.stringify(batch)!==inputIdentity)fail('changed');}
 guard();
 const result=await prepareAutomaticTripJourneys(current,batch,{...rest,planFuelPurchases,signal,now:clock,isCurrent:()=>{guard();return true;}});
 const proofCurrent=()=>{guard();if(!Number.isFinite(result.search?.expiry)||clock()>=result.search.expiry)fail('expired');};
 proofCurrent();if(result.search?.complete!==true)fail('searchLimit');
 const request=automaticTripAssessmentRequest(result.plans,{now:clock()}),assessment=await assessItineraries(request,{signal});
 proofCurrent();if(assessment?.status==='search-limit'||assessment?.search?.exhaustive===false)fail('searchLimit');
 if(!itineraryComparisonResponseCurrent(assessment,result.plans,{now:clock()}))fail('unavailable');
 return freeze({...result,assessment:{...assessment,quoteExpiresAt:new Date(Math.min(Date.parse(assessment.quoteExpiresAt),result.search.expiry)).toISOString()}});
}
