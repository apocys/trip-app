/** Distinguish bounded capacity, ordinary throttling and source failures. Never expose supplier error text. */
export function plannerResponseError(response,data,fallback='unavailable') {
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
