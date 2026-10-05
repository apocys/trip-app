import {createPlanningOperations} from '../../server/planning-operations.mjs';
let utc=Date.parse('2026-10-05T10:00:00.000Z'),mono=0;
const registry=createPlanningOperations({now:()=>utc,monotonicNow:()=>mono});
const raw={root:{quoteToken:'A'.repeat(32),routeId:'road-1'},binding:{settings:{language:'en'}}};
const request={origin:{label:'TEST ONLY Start',coordinates:[4.83,45.76]},destination:{label:'TEST ONLY Finish',coordinates:[5.05,44.05]}};
const sourceExpiry=utc+900000;
const first=registry.begin(raw,'TEST ONLY traveller',{request,expiresAt:sourceExpiry});
registry.retire(first.token,'TEST ONLY traveller');
utc+=180000;mono+=180000;
let restarted;try{registry.begin(raw,'TEST ONLY traveller',{request,expiresAt:sourceExpiry});restarted='started';}catch(error){restarted=error.code;}
console.log(JSON.stringify({scope:'TEST ONLY source-family helper, not HTTP/browser or Apply',sourceRemainingSeconds:(sourceExpiry-utc)/1000,initialSearchAllowanceSeconds:first.remainingMs/1000,restartAfter180Seconds:restarted}));
registry.dispose();
