import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlanningOperations} from '../server/planning-operations.mjs';
const token=char=>char.repeat(32),point=(label,x)=>({label,coordinates:[x,45]});
function fixture({retained=false}={}){
 let utc=2000000;const ops=createPlanningOperations({now:()=>utc,monotonicNow:()=>0}),root={quoteToken:token('r'),routeId:'root'},stop={id:'fuel',kind:'break',reservation:'planned',point:point('Station',4.5)},slot={id:stop.id,point:stop.point,elapsedSeconds:0,energyRequired:true,costs:[{id:'other-stop',cents:125}],energyOffers:[{id:'selected',purchaseMilliUnits:5000,fromMilliUnits:null,durationSeconds:600,costCents:null,unknownComponents:[]}]},selection={stopId:stop.id,offerId:'selected',fuelToken:token('f'),stationId:'station',fuel:'E10',compatible:true,extraCostCents:250},schedule={stopId:stop.id,breakMinutes:15,nextDepartureLocal:null,activitySeconds:600};
 const retainedEnergy={stops:[slot],fuelPrices:[selection],evSessions:[],schedule:[schedule],restSeconds:[{stopId:stop.id,seconds:900}]},binding={originalStops:retained?[stop]:[],energyDraft:{joint:retained},options:{generate:true,...(retained?{retainedEnergy}:{})}},request={origin:point('from',4),destination:point('to',5),waypoints:retained?[stop.point]:[]},started=ops.begin({version:2,root,binding,attemptId:token('n')},'owner',{request,expiresAt:utc+900000}),h=ops.acquire(started.token,'owner');
 const candidate={id:'plan',journey:retained?{energy:{quoteToken:root.quoteToken,routeIds:[root.routeId],stops:[slot],fuelPrices:[selection]},context:{stops:[stop],schedule:{stops:[schedule]},restSeconds:retainedEnergy.restSeconds}}:{road:root,context:{stops:[]}},stays:[]},comparison=retained?{candidates:[candidate]}:{mode:'roads-stays',candidates:[candidate]},assessment={quoteExpiresAt:new Date(utc+900000).toISOString(),candidateContexts:[{candidateId:candidate.id,fuelPrices:[{...selection,status:'estimated',purchaseMilliUnits:5000,quoteExpiresAt:new Date(utc+600000).toISOString()}]}]};
 return {ops,h,started,candidate,comparison,assessment,register(){h.recordComparison(comparison,assessment);return ops.registerReview(started.token,'owner',{version:2,...(retained?{comparisons:[comparison]}:{comparison}),choices:[]},()=>({expiresAt:utc+900000}));},advance(ms){utc+=ms;},now:()=>utc};
}
test('basic no-hotel review remains inside the privately observed fuel discovery horizon',()=>{
 const f=fixture();try{f.h.observe({status:'ready',fuelToken:token('f'),fuelExpiresAt:new Date(f.now()+600000).toISOString(),stations:[{coordinates:[4.5,45]}]});assert.equal(Date.parse(f.register().expiresAt),f.now()+600000);}finally{f.ops.dispose();}
});
test('retained reported fuel registers only the exact original offer and private estimated source lifetime',()=>{
 const f=fixture({retained:true});try{assert.equal(Date.parse(f.register().expiresAt),f.now()+600000);}finally{f.ops.dispose();}
});
test('changed retained offers, source selectors, activity, rest, missing or expired private evidence cannot register',()=>{
 for(const mutate of [f=>f.candidate.journey.energy.stops[0].energyOffers[0].purchaseMilliUnits++,f=>f.candidate.journey.energy.fuelPrices[0].fuelToken=token('x'),f=>f.candidate.journey.context.schedule.stops[0].activitySeconds++,f=>f.candidate.journey.context.restSeconds[0].seconds++,f=>f.assessment.candidateContexts=[],f=>f.assessment.candidateContexts[0].fuelPrices[0].status='unknown',f=>f.assessment.candidateContexts[0].fuelPrices[0].quoteExpiresAt=new Date(f.now()).toISOString()]){
  const f=fixture({retained:true}); // Comparison edits are detached from the captured original binding.
  f.candidate=structuredClone(f.candidate);f.comparison.candidates=[f.candidate];mutate(f);try{assert.throws(()=>f.register(),error=>error.code==='PLANNING_OPERATION');}finally{f.ops.dispose();}
 }
});
