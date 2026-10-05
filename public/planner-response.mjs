import {normalizeMealIntent} from './trip-meals.mjs';
export const PLANNING_FAILURE_CODES=Object.freeze(['PLANNING_DEADLINE','PLANNING_ALLOWANCE','PLANNING_OPERATION']);
export function planningOperationError(code){
 const names={PLANNING_DEADLINE:'planning-deadline',PLANNING_ALLOWANCE:'planning-allowance',PLANNING_OPERATION:'planning-operation'},statuses={PLANNING_DEADLINE:504,PLANNING_ALLOWANCE:429,PLANNING_OPERATION:410};
 return Object.assign(new TypeError(names[code]??names.PLANNING_OPERATION),{code:PLANNING_FAILURE_CODES.includes(code)?code:'PLANNING_OPERATION',status:statuses[code]??410,retryAfterSeconds:null});
}
/** Distinguish bounded capacity, ordinary throttling and operation/source failures. Never expose supplier error text. */
export function plannerResponseError(response,data,fallback='unavailable') {
 if(data?.error?.code==='PLANNING_DEADLINE'&&response.status===504||data?.error?.code==='PLANNING_ALLOWANCE'&&response.status===429||data?.error?.code==='PLANNING_OPERATION'&&[400,410].includes(response.status))return Object.assign(planningOperationError(data.error.code),{status:response.status});
 if(response.status===400&&data?.error?.code==='MEAL_OBLIGATION_UNSUPPORTED'&&Array.isArray(data.error.fields)&&data.error.fields.length===1){try{const mealWindow=normalizeMealIntent(data.error.fields[0]);return Object.assign(new TypeError('meal-obligation-unsupported'),{status:400,code:'MEAL_OBLIGATION_UNSUPPORTED',retryAfterSeconds:null,mealWindow});}catch{}}
 const code=response.status===429&&['PLANNER_CAPACITY','RATE_LIMITED'].includes(data?.error?.code)?data.error.code:null;
 const raw=response.headers?.get?.('Retry-After'),seconds=typeof raw==='string'&&/^\d+$/.test(raw.trim())?Number(raw):typeof raw==='string'?Math.ceil((Date.parse(raw)-Date.now())/1000):NaN;
 const retryAfterSeconds=code==='RATE_LIMITED'?(Number.isFinite(seconds)&&seconds>0?Math.min(86400,Math.ceil(seconds)):60):null;
 return Object.assign(new TypeError(code==='PLANNER_CAPACITY'?'capacity':code==='RATE_LIMITED'?'rate-limit':fallback),{status:response.status,code,retryAfterSeconds});
}
export async function readPlannerResponse(response,fallback='unavailable') {
 const data=await response.json();
 if(!response.ok)throw plannerResponseError(response,data,fallback);
 return data;
}
