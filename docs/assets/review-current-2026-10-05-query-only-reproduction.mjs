// Review-only synthetic helper contract. No HTTP/provider/ledger/authority claim.
import {createMealCompositionAdmission,createMealTimetableSearch} from '../../server/meal-timetable.mjs';
let clock=Date.now(),physical=0;const expiry=clock+90000;
const prepared={windows:[{windowId:'sample-window',areas:[{point:{coordinates:[2,48]}},{point:{coordinates:[2,48]}}]}],radiusMeters:1000,bound:{expiry,current:()=>true},base:{road:{},context:{}}};
const provider={query(){}};
const service={prepareCorridors:()=>prepared,admitCorridors:()=>({areas:2,newAreas:2,reusedAreas:0}),issueCorridors:()=>[{windowId:'sample-window',areas:[{token:'a'},{token:'b'}]}],areaWorkHint:()=>null,search:async()=>{physical++;return {status:'ready',candidates:[],expiresAt:new Date(expiry).toISOString()};},rememberSources(){}};
const options={allowance:{check(){},snapshotAllowance:()=>({restaurants:{remaining:12}}),remainingMs:()=>90000}};
const lane={active:false};const admission=createMealCompositionAdmission({mealService:service,provider,lane,now:()=>clock,wallNow:()=>clock});
const result=admission({branches:[{}]},options);const batch=createMealTimetableSearch({mealService:service,provider,lane,now:()=>clock,wallNow:()=>clock,wait:async ms=>{clock+=ms;}});const actual=await batch({},options);
console.log(JSON.stringify({projectedPhysicalAttempts:result.counts.physicalAttempts,actualPhysicalCalls:physical,actualReportedAttempts:actual.counts.supplierAttempts,status:actual.status}));
