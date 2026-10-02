import test from 'node:test';
import assert from 'node:assert/strict';
import {createItineraryComparison,projectRoadsStaysJourney,captureItineraryPlan,retainPreparedItineraries,itineraryPlanSelections,itineraryHotelOptions,itineraryComparisonRequest,itineraryIdentity,itineraryComparisonResponseCurrent,projectItineraryJourney,itineraryComparisonVisible,retainItineraryHotelQuotes,itineraryCollectedHotelOptions} from '../public/itinerary-comparison-ui.mjs';
import {itineraryComparisonMessages} from '../public/itinerary-comparison-i18n.mjs';
const now=Date.parse('2026-10-02T08:00:00Z'),iso=offset=>new Date(now+offset).toISOString();
const stay=()=>({id:'stay-one',point:{label:'TEST ONLY Hotel Rivage',coordinates:[2.4,48.8]},kind:'stay',reservation:'planned',checkin:'2026-10-02',checkout:'2026-10-03',phone:'+33123456789',sourceUrl:'https://example.com/hotel',party:{adults:2,children:1,rooms:1}});
function current(){const stops=[stay()],schedule={version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[{stopId:'stay-one',breakMinutes:null,nextDepartureLocal:'2026-10-03T09:00'}]},energy={quoteToken:'r'.repeat(32),routeIds:['road-one'],vehicle:{kind:'petrol',capacityMilliUnits:50000,initialMilliUnits:40000,reserveMilliUnits:5000,consumptionMilliUnitsPer100Km:6000},stops:[{id:'stay-one',point:stay().point,elapsedSeconds:0,costs:[{id:'other-stop',cents:null}],energyRequired:false,energyOffers:[]}],terminal:{minimumMilliUnits:5000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:1800}},context={departureDate:'2026-10-02',schedule,party:stay().party,stops,rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:[{stopId:'stay-one',seconds:28800}]};return {journey:{energy,context},snapshot:{origin:{label:'TEST ONLY Origin',coordinates:[2,48]},destination:{label:'TEST ONLY Destination',coordinates:[3,49]},selectedRouteId:'road-one',stops,result:{status:'ready',dataMode:'provider-reference',quoteToken:energy.quoteToken,quoteExpiresAt:iso(900000),fetchedAt:iso(0),waypoints:stops.map(row=>row.point),routes:[{id:'road-one',distanceMeters:200000,durationSeconds:7200}]}},settings:{party:stay().party,departureDate:'2026-10-02'},schedule,energyDraft:{joint:true,capacity:'50'},sourceExpiry:iso(900000)};}
function hotelResult(){return {status:'ready',environment:'production',sandbox:false,quoteToken:'h'.repeat(32),quoteExpiresAt:iso(600000),fetchedAt:iso(0),hotels:[{id:'hotel-one',name:'TEST ONLY Hotel Rivage',coordinates:stay().point.coordinates,sandbox:false,offers:[{id:'offer-one',roomName:'Family room',checkin:'2026-10-02',checkout:'2026-10-03',occupancyConfirmed:true,sandbox:false,price:{complete:true,totalCents:20000}}]}]};}
const hotelQuery=()=>({checkin:'2026-10-02',checkout:'2026-10-03',adults:2,rooms:1,children:[7],guestNationality:'FR'});
const capture=(value=current(),id='plan-one')=>captureItineraryPlan(value,{},[],{id,now});
test('capture is immutable, includes complete stop contacts and restore drafts, and uses minimum source expiry',()=>{const value=current(),offers=itineraryHotelOptions(hotelResult(),hotelQuery(),value.snapshot.stops,{now}),before=structuredClone(value),plan=captureItineraryPlan(value,{'stay-one':offers[0].key},offers,{id:'one',now});assert.equal(plan.expiry,now+600000);assert.equal(plan.snapshot.stops[0].phone,'+33123456789');assert.deepEqual(plan.energyDraft,value.energyDraft);assert.deepEqual(value,before);value.snapshot.stops[0].point.label='Changed';assert.equal(plan.snapshot.stops[0].point.label,stay().point.label);assert.throws(()=>{plan.stays[0].quote.childAges.push(9);},TypeError);});
test('unknown stays remain explicit null and exact API projection never sends hotel prices or restore snapshots',()=>{const value=current();value.journey.energy.hotelPriceCents=1;value.journey.energy.vehicle.providerSecret='drop';value.journey.context.fakeCostCents=1;const plan=capture(value),body=itineraryComparisonRequest([plan],{now});assert.deepEqual(Object.keys(body),['candidates']);assert.deepEqual(Object.keys(body.candidates[0]),['id','journey','stays','tolls']);assert.deepEqual(body.candidates[0].stays,[{stopId:'stay-one',quote:null}]);assert.equal(body.candidates[0].tolls,'unknown');assert.equal(body.candidates[0].journey.energy.hotelPriceCents,undefined);assert.equal(body.candidates[0].journey.energy.vehicle.providerSecret,undefined);assert.equal(body.candidates[0].journey.context.fakeCostCents,undefined);assert.equal(body.candidates[0].snapshot,undefined);body.candidates[0].journey.context.stops[0].phone=null;assert.equal(plan.journey.context.stops[0].phone,'+33123456789');assert.equal(itineraryComparisonRequest([plan],{now,requestTolls:true}).candidates[0].tolls,'request');});
test('fresh production offers require exact point, dates, party, explicit child ages and nationality',()=>{const value=current(),result=hotelResult(),query=hotelQuery(),options=itineraryHotelOptions(result,query,value.snapshot.stops,{now});assert.equal(options.length,1);assert.deepEqual(options[0].quote,{quoteToken:'h'.repeat(32),hotelId:'hotel-one',offerId:'offer-one',childAges:[7],guestNationality:'FR'});assert.equal(options[0].quote.totalCents,undefined);for(const mutate of [r=>r.sandbox=true,r=>r.environment='sandbox',r=>r.hotels[0].sandbox=true,r=>r.hotels[0].offers[0].sandbox=true,r=>r.hotels[0].coordinates[0]+=0.00000001,r=>r.hotels[0].offers[0].checkout='2026-10-04',r=>r.hotels[0].offers[0].occupancyConfirmed=false,r=>r.quoteExpiresAt=iso(-1),r=>r.quoteToken='invalid',r=>r.fetchedAt=iso(1)]){const r=hotelResult();mutate(r);assert.deepEqual(itineraryHotelOptions(r,query,value.snapshot.stops,{now}),[]);}for(const change of [{adults:3},{rooms:2},{children:[]},{children:['7']},{guestNationality:''},{checkin:'2026-10-03'}])assert.deepEqual(itineraryHotelOptions(result,{...query,...change},value.snapshot.stops,{now}),[]);});
test('incomplete provider prices are never converted to zero; unknown-rate opaque offer can remain selected',()=>{const result=hotelResult();result.hotels[0].offers[0].price={complete:false,totalCents:null};const value=current(),offers=itineraryHotelOptions(result,hotelQuery(),value.snapshot.stops,{now});assert.equal(offers.length,1);const plan=captureItineraryPlan(value,{'stay-one':offers[0].key},offers,{now});assert.equal(plan.stays[0].quote.offerId,'offer-one');assert.equal(plan.stays[0].quote.price,undefined);});
test('road/quote expiry, historical/sample contexts and detached stops cannot be captured',()=>{for(const change of [v=>v.snapshot.historical=true,v=>v.snapshot.result.dataMode='sample',v=>v.snapshot.result.status='unavailable',v=>v.snapshot.result.quoteToken='other',v=>v.snapshot.result.fetchedAt=iso(1),v=>v.sourceExpiry=iso(0),v=>{v.snapshot.stops=structuredClone(v.snapshot.stops);v.snapshot.stops[0].phone=null;},v=>v.snapshot.result.waypoints=[],v=>v.journey.energy.routeIds.push('second')]){const value=current();change(value);assert.throws(()=>capture(value));}const value=current(),offers=itineraryHotelOptions(hotelResult(),hotelQuery(),value.snapshot.stops,{now});assert.throws(()=>captureItineraryPlan(value,{'stay-one':offers[0].key},offers,{now:now+600000}),/expired/);});
test('comparison bounds candidates, detects incompatible assumptions, and keeps captured versions after current changes',()=>{const first=capture(),second=capture(current(),'plan-two');assert.equal(itineraryComparisonRequest([first,second],{now}).candidates.length,2);for(const values of [[],[first,first],Array.from({length:4},(_,i)=>capture(current(),`p${i}`))])assert.throws(()=>itineraryComparisonRequest(values,{now}));assert.throws(()=>itineraryComparisonRequest([first],{now,online:false}),/offline/);assert.throws(()=>itineraryComparisonRequest([first],{now:now+900000}),/expired/);for(const mutate of [v=>v.snapshot.destination.coordinates[0]+=1,v=>v.journey.energy.vehicle.initialMilliUnits+=1,v=>v.journey.energy.ranking.valueOfTimeCentsPerHour+=1,v=>v.journey.context.party.adults=3,v=>v.journey.context.schedule.departureTime='10:00']){const value=current();mutate(value);assert.throws(()=>itineraryComparisonRequest([first,capture(value,'two')],{now}),/mismatch/);}const editing=current();editing.settings.departureDate='2026-10-04';assert.equal(itineraryComparisonRequest([first,second],{now}).candidates[0].journey.context.departureDate,'2026-10-02');});
test('stable duplicate identity excludes refreshed opaque tickets but includes selected offers and road choice',()=>{const a=capture(),value=current();value.journey.energy.quoteToken='b'.repeat(32);value.snapshot.result.quoteToken='b'.repeat(32);const b=capture(value,'second');assert.equal(itineraryIdentity(a),itineraryIdentity(b));const offers=itineraryHotelOptions(hotelResult(),hotelQuery(),value.snapshot.stops,{now}),quoted=captureItineraryPlan(value,{'stay-one':offers[0].key},offers,{id:'q',now});assert.notEqual(itineraryIdentity(a),itineraryIdentity(quoted));});
function response(plans){return {status:'ready',totalTripCostCents:null,recommendationScope:'selected-finite-itineraries-and-entered-constraints-only',quoteExpiresAt:iso(600000),candidateContexts:plans.map(row=>({candidateId:row.id,stayQuotes:[],tolls:{status:'unknown'}})),completeComparable:true,recommendedPlanId:'kernel-1',plans:[{planId:'kernel-1',candidateId:plans[0].id,knownSubtotalCents:20000,cashCostCents:20000,totalTripCostCents:null,elapsedSeconds:30000,unknownComponents:[],eligible:true,constraintsComplete:true}]};}
test('response guard allows globally dominated candidate omission without declaring it infeasible',()=>{const plans=[capture(),capture(current(),'two')],result=response(plans);assert.equal(itineraryComparisonResponseCurrent(result,plans,{now}),true);for(const change of [r=>r.plans[0].candidateId='unknown',r=>r.candidateContexts.pop(),r=>r.quoteExpiresAt=iso(900001),r=>r.quoteExpiresAt=iso(0),r=>r.totalTripCostCents=20000,r=>r.completeComparable=false,r=>r.plans[0].eligible=false,r=>r.plans[0].unknownComponents=['tolls'],r=>r.plans[0].cashCostCents=null,r=>r.plans[0].knownSubtotalCents=-1,r=>r.recommendationScope='complete-trip']){const bad=response(plans);change(bad);assert.equal(itineraryComparisonResponseCurrent(bad,plans,{now}),false);}result.status='incomplete';result.completeComparable=false;result.recommendedPlanId=null;result.plans[0].cashCostCents=null;result.plans[0].unknownComponents=['tolls'];assert.equal(itineraryComparisonResponseCurrent(result,plans,{now}),true);});
test('EN/FR strings stay paired and exact projection drops outer metadata',()=>{assert.deepEqual(Object.keys(itineraryComparisonMessages.en).sort(),Object.keys(itineraryComparisonMessages.fr).sort());const value=current().journey;value.secret='omit';assert.equal(projectItineraryJourney(value).secret,undefined);});

test('restoration metadata and road source lifetimes are mandatory and bounded',()=>{for(const field of ['settings','schedule','energyDraft']){const value=current();delete value[field];assert.throws(()=>capture(value),/invalid/);}const mismatch=current();mismatch.schedule=structuredClone(mismatch.schedule);mismatch.schedule.departureTime='11:00';assert.throws(()=>capture(mismatch),/invalid/);const value=current();value.sourceExpiry=iso(45000);assert.equal(capture(value).expiry,now+45000);value.sourceExpiry=iso(9999999);value.snapshot.result.quoteExpiresAt=iso(9999999);assert.equal(capture(value).expiry,now+900000);});

test('shell visibility shows precise guidance before assumptions are complete and retains captured alternatives',()=>{assert.equal(itineraryComparisonVisible(true,[]),true);assert.equal(itineraryComparisonVisible(false,[]),false);assert.equal(itineraryComparisonVisible(false,[capture()]),true);assert.equal(itineraryComparisonVisible(false,null),false);});

test('reported fuel selectors survive exact projection without client pump amounts and bound retained-plan lifetime',()=>{
 const value=current(),selector={stopId:'stay-one',offerId:'pump-one',fuelToken:'f'.repeat(32),stationId:'fr-fuel-one',fuel:'E10',compatible:true,extraCostCents:0};
 value.journey.energy.stops[0].energyOffers=[{id:'pump-one',purchaseMilliUnits:10000,fromMilliUnits:null,durationSeconds:600,costCents:null,unknownComponents:[]}];
 value.journey.energy.fuelPrices=[{...selector,priceMilliEurosPerLitre:1,providerSecret:'omit'}];value.fuelExpiry=iso(90000);
 const plan=capture(value),body=itineraryComparisonRequest([plan],{now});
 assert.deepEqual(body.candidates[0].journey.energy.fuelPrices,[selector]);assert.equal(plan.expiry,now+90000);assert.equal(body.candidates[0].journey.energy.stops[0].energyOffers[0].costCents,null);
 value.journey.energy.fuelPrices[0].fuel='E85';assert.equal(plan.journey.energy.fuelPrices[0].fuel,'E10');
 assert.throws(()=>itineraryComparisonRequest([plan],{now:now+90000}),/expired/);
 for(const expiry of [undefined,null,NaN,iso(0),iso(-1)]){const bad=current();bad.journey.energy.fuelPrices=[selector];bad.fuelExpiry=expiry;assert.throws(()=>capture(bad),/expired/);}
 for(const invalid of [[],{},Array.from({length:33},()=>selector)]){const bad=current();bad.journey.energy.fuelPrices=invalid;assert.throws(()=>projectItineraryJourney(bad.journey),/invalid/);}
});


test('two different stay dates retain independently selected fresh quote tickets in one captured journey',()=>{
 const value=current(),second={...stay(),id:'stay-two',point:{label:'TEST ONLY Hotel Forest',coordinates:[2.7,49]},checkin:'2026-10-03',checkout:'2026-10-04'},stops=[stay(),second];
 value.snapshot.stops=stops;value.snapshot.result.waypoints=stops.map(row=>row.point);value.journey.context.stops=stops;
 value.journey.context.schedule.stops.push({stopId:second.id,breakMinutes:null,nextDepartureLocal:'2026-10-04T09:00'});value.journey.context.restSeconds.push({stopId:second.id,seconds:28800});
 value.journey.energy.stops.push({...structuredClone(value.journey.energy.stops[0]),id:second.id,point:second.point});
 const first=hotelResult(),next=hotelResult();next.quoteToken='j'.repeat(32);next.quoteExpiresAt=iso(300000);next.hotels[0].id='hotel-two';next.hotels[0].name=second.point.label;next.hotels[0].coordinates=second.point.coordinates;next.hotels[0].offers[0].checkin=second.checkin;next.hotels[0].offers[0].checkout=second.checkout;
 let records=retainItineraryHotelQuotes([],first,hotelQuery(),{now});records=retainItineraryHotelQuotes(records,null,null,{now});records=retainItineraryHotelQuotes(records,next,{...hotelQuery(),checkin:second.checkin,checkout:second.checkout},{now});
 const options=itineraryCollectedHotelOptions(records,stops,{now});assert.equal(options.length,2);
 const selections=Object.fromEntries(options.map(row=>[row.stopId,row.key])),plan=captureItineraryPlan(value,selections,options,{now});
 assert.deepEqual(plan.stays.map(row=>row.quote.hotelId),['hotel-one','hotel-two']);assert.equal(plan.expiry,now+300000);
 const body=itineraryComparisonRequest([plan],{now});assert.deepEqual(body.candidates[0].stays.map(row=>row.quote.quoteToken),['h'.repeat(32),'j'.repeat(32)]);
});
test('same-ticket details fill a missing point without extending the rate lifetime or replacing original rates',()=>{
 const first=hotelResult();first.hotels[0].coordinates=null;first.providerSecret='never retain';let records=retainItineraryHotelQuotes([],first,hotelQuery(),{now});assert.equal(itineraryCollectedHotelOptions(records,[stay()],{now}).length,0);
 const details=hotelResult();details.fetchedAt=iso(100000);details.quoteExpiresAt=iso(700000);details.hotels[0].offers[0].id='new-rate-not-original';records=retainItineraryHotelQuotes(records,details,hotelQuery(),{now:now+100000});
 assert.equal(records.length,1);assert.equal(records[0].expiry,now+600000);assert.equal(records[0].result.fetchedAt,iso(0));assert.equal(records[0].result.providerSecret,undefined);assert.equal(records[0].result.hotels[0].offers[0].price,undefined);
 let options=itineraryCollectedHotelOptions(records,[stay()],{now:now+100000});assert.equal(options[0].quote.offerId,'offer-one');
 details.hotels[0].coordinates=[9,9];records=retainItineraryHotelQuotes(records,details,hotelQuery(),{now:now+100000});assert.deepEqual(records[0].result.hotels[0].coordinates,stay().point.coordinates);
 const wrong=retainItineraryHotelQuotes(records,details,{...hotelQuery(),children:[8]},{now:now+100000});assert.deepEqual(wrong,records);
 assert.equal(itineraryCollectedHotelOptions(records,[stay()],{now:now+600000}).length,0);
});
test('collector stays bounded, evicts oldest ticket, prunes expiry and never silently retargets refreshed offers',()=>{
 let records=[];for(let index=0;index<25;index++){const result=hotelResult();result.quoteToken=String(index).padStart(32,'q');records=retainItineraryHotelQuotes(records,result,hotelQuery(),{now});}
 assert.equal(records.length,24);assert.equal(records.some(row=>row.result.quoteToken==='0'.padStart(32,'q')),false);
 const original=itineraryCollectedHotelOptions(records,[stay()],{now})[0],refresh=hotelResult();refresh.quoteToken='z'.repeat(32);const updated=retainItineraryHotelQuotes(records,refresh,hotelQuery(),{now});const choices=itineraryCollectedHotelOptions(updated,[stay()],{now});assert.notEqual(choices.at(-1).key,original.key);
 assert.deepEqual(retainItineraryHotelQuotes(updated,null,null,{now:now+600000}),[]);
 const sandbox=hotelResult();sandbox.environment='sandbox';assert.equal(retainItineraryHotelQuotes([],sandbox,hotelQuery(),{now}).length,0);
});


test('selected EV sessions project private selectors only and bind retained-plan lifetime',()=>{
 const value=current(),selector={stopId:'stay-one',offerId:'ev-one',sessionToken:'e'.repeat(32),tariffId:'c6adf982-4e41-431b-833a-dfa89b484c75',plug:'ccs',powerKw:150,vehicleId:'46adf982-4e41-431b-833a-dfa89b484c71',compatible:true,eligible:true,extraCostCents:0};
 value.journey.energy.vehicle.kind='ev';value.journey.energy.stops[0].energyOffers=[{id:'ev-one',purchaseMilliUnits:30000,fromMilliUnits:10000,durationSeconds:1800,costCents:null,unknownComponents:[]}];
 value.journey.energy.evSessions=[{...selector,sessionCents:1,providerSecret:'omit'}];value.evExpiry=iso(45000);
 const plan=capture(value),body=itineraryComparisonRequest([plan],{now});assert.deepEqual(body.candidates[0].journey.energy.evSessions,[selector]);assert.equal(plan.expiry,now+45000);assert.equal(body.candidates[0].journey.energy.stops[0].energyOffers[0].costCents,null);
 value.journey.energy.evSessions[0].plug='type2';assert.equal(plan.journey.energy.evSessions[0].plug,'ccs');assert.throws(()=>itineraryComparisonRequest([plan],{now:now+45000}),/expired/);
 for(const expiry of [undefined,null,NaN,iso(0),iso(-1)]){const bad=current();bad.journey.energy.evSessions=[selector];bad.evExpiry=expiry;assert.throws(()=>capture(bad),/expired/);}
 for(const invalid of [[],{},Array.from({length:33},()=>selector)]){const bad=current();bad.journey.energy.evSessions=invalid;assert.throws(()=>projectItineraryJourney(bad.journey),/invalid/);}
});


test('prepared batch retention is atomic, bounded and rejects duplicate or incompatible alternatives',()=>{
 const base=capture(),other=current();other.snapshot.selectedRouteId='road-two';other.snapshot.result.routes[0].id='road-two';other.journey.energy.routeIds=['road-two'];
 const next=capture(other,'plan-two'),before=JSON.stringify([base,next]);
 const retained=retainPreparedItineraries([base],[next],{now});assert.equal(retained.length,2);assert.equal(retained[0],base);assert.equal(JSON.stringify([base,next]),before);
 assert.throws(()=>retainPreparedItineraries([base],[capture(current(),'duplicate')],{now}),/duplicate/);
 assert.throws(()=>retainPreparedItineraries([base,next],[base,next],{now}),/limit/);
 const wrong=current();wrong.journey.context.party.adults=3;assert.throws(()=>retainPreparedItineraries([base],[capture(wrong,'wrong')],{now}),/mismatch/);
 assert.throws(()=>retainPreparedItineraries([base],[next],{now:now+900000}),/expired/);
 assert.throws(()=>retainPreparedItineraries([base],[next],{now,online:false}),/offline/);
 assert.equal(JSON.stringify([base,next]),before);
});
test('prepared batch retention revalidates opaque stay selections against current collected rates',()=>{
 const value=current(),records=retainItineraryHotelQuotes([],hotelResult(),hotelQuery(),{now}),available=itineraryCollectedHotelOptions(records,value.snapshot.stops,{now});
 const quoted=captureItineraryPlan(value,{'stay-one':available[0].key},available,{id:'quoted',now});
 assert.throws(()=>retainPreparedItineraries([],[quoted],{now}),/expired/);
 const retained=retainPreparedItineraries([],[quoted],{hotelRecords:records,now});assert.deepEqual(retained[0].stays,quoted.stays);assert.equal(retained[0].expiry,now+600000);
 const invalid=structuredClone(quoted);invalid.stays[0].quote.hotelId='another-hotel';assert.throws(()=>retainPreparedItineraries([],[invalid],{hotelRecords:records,now}),/expired/);
});


test('applying a prepared property restores that exact offer selection rather than the former hotel',()=>{
 const value=current(),result=hotelResult(),records=retainItineraryHotelQuotes([],result,hotelQuery(),{now}),options=itineraryCollectedHotelOptions(records,value.snapshot.stops,{now});
 const plan=captureItineraryPlan(value,{'stay-one':options[0].key},options,{id:'applied',now});
 const restored=itineraryPlanSelections(plan,records,{now});assert.equal(restored['stay-one'],options[0].key);
 assert.deepEqual(captureItineraryPlan(value,restored,options,{now}).stays,plan.stays);
 assert.deepEqual(itineraryPlanSelections(capture(value),records,{now}),{});
 assert.throws(()=>itineraryPlanSelections(plan,records,{now:now+600000}),/expired/);
 const wrong=structuredClone(plan);wrong.stays[0].stopId='another-stay';assert.throws(()=>itineraryPlanSelections(wrong,records,{now}),/invalid/);
});

function budgetCurrent(cap,{basic=false}={}){
 const value=current();value.settings.preferences={totalBudgetCents:cap};
 if(basic){value.mode='roads-stays';value.energyDraft.joint=false;value.journey={road:{quoteToken:value.journey.energy.quoteToken,routeId:'road-one'},context:{departureDate:value.journey.context.departureDate,schedule:value.schedule,party:value.settings.party,stops:value.snapshot.stops,totalBudgetCents:cap}};}
 else value.journey.energy.ranking.maxCashCostCents=cap;
 return value;
}
test('whole-trip caps capture exact cents, restore settings and project only the appropriate optional field',()=>{
 for(const basic of [false,true])for(const cap of [0,12345,1000000000]){
  const value=budgetCurrent(cap,{basic}),before=structuredClone(value),plan=capture(value),retained=retainPreparedItineraries([],[plan],{now}),body=itineraryComparisonRequest(retained,{now});
  assert.deepEqual(value,before);assert.equal(retained[0].settings.preferences.totalBudgetCents,cap);assert.equal(retained[0].expiry,plan.expiry);
  assert.equal(basic?body.candidates[0].journey.context.totalBudgetCents:body.candidates[0].journey.energy.ranking.maxCashCostCents,cap);
  value.settings.preferences.totalBudgetCents=99;assert.equal(plan.settings.preferences.totalBudgetCents,cap);
 }
});
test('malformed or detached caps are rejected at projection, capture and request rather than silently unlimited',()=>{
 for(const basic of [false,true])for(const cap of [-1,1000000001,1.5,'123',NaN,Infinity,{},false])assert.throws(()=>capture(budgetCurrent(cap,{basic})),/invalid/);
 for(const basic of [false,true]){
  const mismatch=budgetCurrent(100,{basic});mismatch.settings.preferences.totalBudgetCents=101;assert.throws(()=>capture(mismatch),/invalid/);
  const missing=budgetCurrent(100,{basic});delete missing.settings.preferences.totalBudgetCents;assert.throws(()=>capture(missing),/invalid/);
  const dropped=budgetCurrent(100,{basic});if(basic)delete dropped.journey.context.totalBudgetCents;else delete dropped.journey.energy.ranking.maxCashCostCents;assert.throws(()=>capture(dropped),/invalid/);
  const detached=structuredClone(capture(budgetCurrent(100,{basic})));detached.settings.preferences.totalBudgetCents=101;assert.throws(()=>itineraryComparisonRequest([detached],{now}),/invalid/);
  const malformed=structuredClone(capture(budgetCurrent(100,{basic})));if(basic)malformed.journey.context.totalBudgetCents='100';else malformed.journey.energy.ranking.maxCashCostCents='100';assert.throws(()=>itineraryComparisonRequest([malformed],{now}),/invalid/);
 }
});
test('every compared candidate must retain the same normalized cap; null and omitted remain legacy unlimited',()=>{
 for(const basic of [false,true]){
  const first=capture(budgetCurrent(100,{basic})),second=capture(budgetCurrent(101,{basic}),'second');assert.throws(()=>itineraryComparisonRequest([first,second],{now}),/mismatch/);
  const unlimited=budgetCurrent(null,{basic}),omitted=budgetCurrent(null,{basic});delete omitted.settings.preferences.totalBudgetCents;if(basic)delete omitted.journey.context.totalBudgetCents;else delete omitted.journey.energy.ranking.maxCashCostCents;
  const a=capture(unlimited),b=capture(omitted,'second');assert.equal(itineraryIdentity(a),itineraryIdentity(b));assert.equal(itineraryComparisonRequest([a,b],{now}).candidates.length,2);
  const projected=itineraryComparisonRequest([a],{now}).candidates[0].journey;assert.equal(Object.hasOwn(basic?projected.context:projected.energy.ranking,basic?'totalBudgetCents':'maxCashCostCents'),false);
  assert.throws(()=>itineraryComparisonRequest([first,b],{now}),/mismatch/);
 }
});
test('active whole-trip caps require explicit partial-budget evidence and can never accept a winner',()=>{
 const plans=[capture(budgetCurrent(20000))],valid=()=>{const result=response(plans);result.status='incomplete';result.completeComparable=false;result.recommendedPlanId=null;result.cheapestPlanId=null;result.recommendationBasis='cash-budget-unverified';result.budget={maxCashCostCents:20000,status:'unverified',scope:'whole-trip-cash'};result.plans[0].budgetStatus='unverified';result.plans[0].eligible=false;return result;};
 assert.equal(itineraryComparisonResponseCurrent(valid(),plans,{now}),true);
 for(const mutate of [r=>delete r.budget,r=>r.budget.maxCashCostCents=20001,r=>r.budget.scope='selected-costs',r=>r.budget.status='within',r=>delete r.plans[0].budgetStatus,r=>r.plans[0].budgetStatus='within',r=>r.plans[0].budgetStatus='exceeded',r=>r.recommendedPlanId='kernel-1',r=>r.cheapestPlanId='kernel-1',r=>r.completeComparable=true]){const result=valid();mutate(result);assert.equal(itineraryComparisonResponseCurrent(result,plans,{now}),false);}
 const exceeded=valid();exceeded.plans[0].knownSubtotalCents=20001;exceeded.plans[0].cashCostCents=20001;exceeded.plans[0].budgetStatus='exceeded';exceeded.budget.status='exceeded';exceeded.recommendationBasis='cash-budget-exceeded';assert.equal(itineraryComparisonResponseCurrent(exceeded,plans,{now}),true);
});

function basicBudgetResponse(plan){
 const route=plan.snapshot.result.routes[0];
 return {mode:'roads-stays',status:'incomplete',recommendationBasis:'cash-budget-unverified',completeComparable:false,recommendedPlanId:null,cheapestPlanId:null,constraintsComplete:false,energyStatus:'unknown',totalTripCostCents:null,recommendationScope:'selected-roads-and-stay-quotes-only',quoteExpiresAt:iso(600000),budget:{maxCashCostCents:plan.settings.preferences.totalBudgetCents,status:'unverified',scope:'whole-trip-cash'},candidateContexts:[{candidateId:plan.id,departureDate:plan.journey.context.departureDate,schedule:plan.schedule,party:plan.journey.context.party,roads:[{id:route.id,originLabel:plan.snapshot.origin.label,destinationLabel:plan.snapshot.destination.label,stopLabels:plan.snapshot.stops.map(stop=>stop.point.label),distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds}],roadDataMode:'provider-reference',roadFetchedAt:plan.snapshot.result.fetchedAt,energyDataMode:'unknown',stayQuotes:[{stopId:'stay-one',status:'unknown',priceCents:null}],tolls:{status:'unknown'},quotedStaysCents:0,budgetStatus:'unverified'}],plans:[{planId:'basic-one',budgetStatus:'unverified',eligible:false,candidateId:plan.id,routeId:route.id,distanceMeters:route.distanceMeters,drivingSeconds:route.durationSeconds,knownSubtotalCents:0,cashCostCents:null,totalTripCostCents:null,elapsedSeconds:null,unknownComponents:['energy','tolls','stay:stay-one'],constraintsComplete:false}]};
}
test('basic cap evidence binds to the exact quoted-stay lower bound and never calls zero an affordable whole trip',()=>{
 const plan=capture(budgetCurrent(0,{basic:true})),valid=()=>basicBudgetResponse(plan);assert.equal(itineraryComparisonResponseCurrent(valid(),[plan],{now}),true);
 for(const mutate of [r=>delete r.budget,r=>r.budget.status='exceeded',r=>delete r.candidateContexts[0].budgetStatus,r=>r.candidateContexts[0].budgetStatus='within',r=>r.candidateContexts[0].budgetStatus='exceeded',r=>r.candidateContexts[0].quotedStaysCents=1,r=>delete r.candidateContexts[0].quotedStaysCents]){const result=valid();mutate(result);assert.equal(itineraryComparisonResponseCurrent(result,[plan],{now}),false);}
 for(const value of [-1,'0',NaN,1000000001]){const journey=structuredClone(plan.journey);journey.context.totalBudgetCents=value;assert.throws(()=>projectRoadsStaysJourney(journey),/invalid/);}
 const value=budgetCurrent(19999,{basic:true}),offers=itineraryHotelOptions(hotelResult(),hotelQuery(),value.snapshot.stops,{now}),quoted=captureItineraryPlan(value,{'stay-one':offers[0].key},offers,{id:'quoted',now}),over=basicBudgetResponse(quoted);
 over.budget.status='exceeded';over.recommendationBasis='cash-budget-exceeded';over.plans[0].budgetStatus='exceeded';over.candidateContexts[0].budgetStatus='exceeded';over.candidateContexts[0].quotedStaysCents=20000;over.plans[0].knownSubtotalCents=20000;over.plans[0].unknownComponents=['energy','tolls','parking','meals'];over.candidateContexts[0].stayQuotes[0]={stopId:'stay-one',stopLabel:stay().point.label,status:'ready',hotelId:'hotel-one',offerId:'offer-one',currency:'EUR',priceCents:20000,fetchedAt:iso(0),quoteExpiresAt:iso(600000),source:{name:'Nuitee Connect / LiteAPI',url:'https://docs.liteapi.travel/reference/post_hotels-rates'}};
 assert.equal(itineraryComparisonResponseCurrent(over,[quoted],{now}),true);over.candidateContexts[0].quotedStaysCents=19999;assert.equal(itineraryComparisonResponseCurrent(over,[quoted],{now}),false);
});
test('a bounded or empty advanced search cannot establish all plans over the whole-trip cap',()=>{
 const plans=[capture(budgetCurrent(100))],result=response(plans);result.status='search-limit';result.completeComparable=false;result.recommendedPlanId=null;result.cheapestPlanId=null;result.plans[0].eligible=false;result.plans[0].budgetStatus='exceeded';result.recommendationBasis='cash-budget-unverified';result.budget={maxCashCostCents:100,status:'unverified',scope:'whole-trip-cash'};result.search={exhaustive:false};assert.equal(itineraryComparisonResponseCurrent(result,plans,{now}),true);result.budget.status='exceeded';assert.equal(itineraryComparisonResponseCurrent(result,plans,{now}),false);result.plans=[];result.status='no-feasible';result.budget.status='unverified';assert.equal(itineraryComparisonResponseCurrent(result,plans,{now}),true);
});
test('kept cap badges, local edit invalidation and explicit Apply restore the captured cap without fetching',async()=>{
 const names=['HTMLElement','Element','HTMLButtonElement','HTMLSelectElement','HTMLInputElement','HTMLDetailsElement','document','fetch'],saved=Object.fromEntries(names.map(key=>[key,{exists:Object.hasOwn(globalThis,key),value:globalThis[key]}]));
 class Node{};class Button extends Node{constructor(attrs={}){super();this.attrs=attrs;this.dataset={itineraryApply:attrs.apply};this.disabled=false;}closest(){return this;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}}
 const listeners=new Map(),container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,handler)=>listeners.set(name,handler),removeEventListener:name=>listeners.delete(name),replaceChildren(){this.innerHTML='';}};
 let ui,fetches=0,applied=null,language='en',value=budgetCurrent(12345);const at=Date.now();value.snapshot.result.fetchedAt=new Date(at-1000).toISOString();value.snapshot.result.quoteExpiresAt=new Date(at+900000).toISOString();value.sourceExpiry=value.snapshot.result.quoteExpiresAt;
 try{
  Object.assign(globalThis,{HTMLElement:Node,Element:Node,HTMLButtonElement:Button,HTMLSelectElement:class extends Node{},HTMLInputElement:class extends Node{},HTMLDetailsElement:class extends Node{},document:{activeElement:null},fetch:async()=>{fetches++;const plans=ui.getPlans(),result=response(plans);result.quoteExpiresAt=new Date(at+600000).toISOString();result.status='incomplete';result.completeComparable=false;result.recommendedPlanId=null;result.cheapestPlanId=null;result.recommendationBasis='cash-budget-exceeded';result.budget={maxCashCostCents:12345,status:'exceeded',scope:'whole-trip-cash'};result.plans[0].budgetStatus='exceeded';result.plans[0].eligible=false;return {ok:true,json:async()=>result};}});
  ui=createItineraryComparison({container,getLanguage:()=>language,getCurrentPlan:()=>value,onApplyPlan:plan=>{applied=plan;value=structuredClone(plan);}});
  const click=attrs=>listeners.get('click')({target:new Button(attrs)});click({'data-itinerary-keep':true});assert.match(container.innerHTML,/Budget unverified/);assert.match(container.innerHTML,/€123\.45/);assert.match(container.innerHTML,/Whole-trip expenses/);
  language='fr';ui.render();assert.match(container.innerHTML,/Budget à confirmer/);assert.match(container.innerHTML,/Dépenses du voyage complet/);language='en';
  value.snapshot.selectedRouteId='road-two';value.snapshot.result.routes[0].id='road-two';value.journey.energy.routeIds=['road-two'];click({'data-itinerary-keep':true});click({'data-itinerary-compare':true});await new Promise(resolve=>setImmediate(resolve));assert.equal(fetches,1);assert.match(container.innerHTML,/data-itinerary-toll-status/);assert.match(container.innerHTML,/Over budget/);assert.doesNotMatch(container.innerHTML,/Best among selected plans/);
  const before=ui.getPlans();value.settings.preferences.totalBudgetCents=22222;value.journey.energy.ranking.maxCashCostCents=22222;ui.sync();assert.doesNotMatch(container.innerHTML,/data-itinerary-toll-status/);assert.match(container.innerHTML,/Previous results cleared/);assert.equal(fetches,1);assert.deepEqual(ui.getPlans(),before);
  click({apply:before[0].id});assert.equal(applied.settings.preferences.totalBudgetCents,12345);assert.equal(applied.journey.energy.ranking.maxCashCostCents,12345);assert.equal(applied.expiry,before[0].expiry);assert.equal(fetches,1);
 }finally{ui?.destroy();for(const key of names){if(saved[key].exists)globalThis[key]=saved[key].value;else delete globalThis[key];}}
});

test('active comparison budget rejects contradictory recommendation basis and per-plan affordability metadata',()=>{
 const plan=capture(budgetCurrent(20000)),advanced=()=>{const result=response([plan]);Object.assign(result,{status:'incomplete',completeComparable:false,recommendedPlanId:null,cheapestPlanId:null,recommendationBasis:'cash-budget-unverified',budget:{maxCashCostCents:20000,status:'unverified',scope:'whole-trip-cash'}});Object.assign(result.plans[0],{budgetStatus:'unverified',eligible:false});return result;},basicPlan=capture(budgetCurrent(20000,{basic:true}));
 for(const [plans,valid]of [[[plan],advanced],[[basicPlan],()=>basicBudgetResponse(basicPlan)]]){
  assert.equal(itineraryComparisonResponseCurrent(valid(),plans,{now}),true);
  for(const mutate of [r=>delete r.recommendationBasis,r=>r.recommendationBasis='complete-cost-time',r=>r.recommendationBasis='cash-budget-exceeded',r=>r.plans[0].eligible=true,r=>delete r.plans[0].eligible,r=>r.plans[0].budgetStatus='within',r=>delete r.plans[0].budgetStatus,r=>r.plans[0].totalTripCostCents=20000,r=>delete r.plans[0].totalTripCostCents]){const result=valid();mutate(result);assert.equal(itineraryComparisonResponseCurrent(result,plans,{now}),false);}
 }
});
