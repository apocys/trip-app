import test from 'node:test';
import assert from 'node:assert/strict';
import {createItineraryComparison,projectRoadsStaysJourney,captureItineraryPlan,retainPreparedItineraries,itineraryPlanSelections,itineraryHotelOptions,itineraryComparisonRequest,itineraryIdentity,itineraryComparisonResponseCurrent,projectItineraryJourney,itineraryComparisonVisible,retainItineraryHotelQuotes,itineraryCollectedHotelOptions} from '../public/itinerary-comparison-ui.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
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
 class Node{};class Button extends Node{constructor(attrs={}){super();this.attrs=attrs;this.dataset={itineraryApply:attrs.apply,itineraryPlanResult:attrs.result};this.disabled=false;}closest(){return this;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}getAttribute(name){return this.attrs[name]??null;}}
 class Select extends Node{constructor(attrs,value){super();this.attrs=attrs;this.value=value;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}getAttribute(name){return this.attrs[name]??null;}}
 const listeners=new Map(),container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,handler)=>listeners.set(name,handler),removeEventListener:name=>listeners.delete(name),replaceChildren(){this.innerHTML='';}};
 let ui,fetches=0,applied=null,language='en',value=budgetCurrent(12345);const at=Date.now();value.snapshot.result.fetchedAt=new Date(at-1000).toISOString();value.snapshot.result.quoteExpiresAt=new Date(at+900000).toISOString();value.sourceExpiry=value.snapshot.result.quoteExpiresAt;
 try{
  Object.assign(globalThis,{HTMLElement:Node,Element:Node,HTMLButtonElement:Button,HTMLSelectElement:Select,HTMLInputElement:class extends Node{},HTMLDetailsElement:class extends Node{},document:{activeElement:null},fetch:async()=>{fetches++;const plans=ui.getPlans(),result=response(plans);result.quoteExpiresAt=new Date(at+600000).toISOString();result.status='incomplete';result.completeComparable=false;result.recommendedPlanId=null;result.cheapestPlanId=null;result.recommendationBasis='cash-budget-exceeded';result.budget={maxCashCostCents:12345,status:'exceeded',scope:'whole-trip-cash'};result.plans[0].budgetStatus='exceeded';result.plans[0].eligible=false;return {ok:true,json:async()=>result};}});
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

const tripExpenses=(patch={})=>({version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:0,parkingCents:0,otherCents:0,...patch});
test('expense capture request identity and compatibility preserve declared cents without certifying completeness',()=>{
 for(const isBasic of [false,true]){
  const value=budgetCurrent(null,{basic:isBasic});value.expenses=tripExpenses({mealsCents:123,parkingCents:null});const first=capture(value),before=structuredClone(first);
  assert.deepEqual(first.expenses,value.expenses);value.expenses.mealsCents=999;assert.equal(first.expenses.mealsCents,123);assert.throws(()=>first.expenses.otherCents=9,TypeError);
  const other=budgetCurrent(null,{basic:isBasic});other.expenses=tripExpenses({mealsCents:999,parkingCents:null});const second=capture(other,'second');
  assert.notEqual(itineraryIdentity(first),itineraryIdentity(second));const request=itineraryComparisonRequest([first,second],{now});assert.deepEqual(request.candidates[0].expenses,first.expenses);
  assert.throws(()=>itineraryComparisonRequest([first,capture(budgetCurrent(null,{basic:isBasic}),'legacy')],{now}),/mismatch/);
  assert.deepEqual(first,before);assert.deepEqual(retainPreparedItineraries([],[first],{now})[0].expenses,first.expenses);
 }
});
test('malformed expense declarations fail before keeping or querying a candidate',()=>{
 for(const patch of [{version:2},{currency:'USD'},{scope:'all-payments'},{mealsCents:-1},{parkingCents:0.5},{otherCents:1000000001},{complete:true}]){const value=current();value.expenses=tripExpenses(patch);assert.throws(()=>capture(value));}
});
function expensePlan(cap=null,patch={}){const value=budgetCurrent(cap);value.snapshot.stops=[];value.snapshot.result.waypoints=[];value.journey.context.stops=[];value.journey.context.schedule.stops=[];value.journey.context.restSeconds=[];value.schedule.stops=[];value.journey.energy.stops=[];value.expenses=tripExpenses(patch);return capture(value);}
function expenseReply(plan){const context={candidateId:plan.id,expenses:plan.expenses,roads:[{id:'road-one',originLabel:plan.snapshot.origin.label,destinationLabel:plan.snapshot.destination.label,stopLabels:[],distanceMeters:200000,durationSeconds:7200}],roadDataMode:'provider-reference',roadFetchedAt:iso(0),stayQuotes:[],tolls:{status:'ready',currency:'EUR',tollCents:200,fetchedAt:iso(0),quoteExpiresAt:iso(900000),source:{url:'https://tollguru.com/toll-api-docs'},departureAt:'2026-10-02T07:00:00Z',paymentMethod:'cash',timingScope:'initial-departure-whole-polyline-estimate'},tollTimingStatus:'initial-departure-estimate-only'},cashBreakdown=['meals','parking','other'].map(kind=>{const id=`candidate:${plan.id}/cost:trip-expense-${kind}`,cents=plan.expenses[kind+'Cents'];return {id,kind,stopId:null,offerId:null,cents,unknownComponents:cents===null?[id]:[]};});cashBreakdown.push({id:`candidate:${plan.id}/cost:toll-estimate`,kind:'tolls',stopId:null,offerId:null,cents:200,unknownComponents:[]});const knownSubtotalCents=cashBreakdown.reduce((n,row)=>n+(row.cents??0),0),unknownComponents=cashBreakdown.flatMap(row=>row.unknownComponents),row={planId:'expense-result',candidateId:plan.id,actions:[],elapsedSeconds:7200,knownSubtotalCents,cashCostCents:unknownComponents.length?null:knownSubtotalCents,estimatedTripCashCents:unknownComponents.length?null:knownSubtotalCents,cashBreakdown,totalTripCostCents:null,unknownComponents,eligible:!unknownComponents.length,constraintsComplete:true};const result={status:'ready',totalTripCostCents:null,recommendationScope:'selected-finite-itineraries-and-entered-constraints-only',cashAccountingScope:'declared-trip-expenses-and-source-estimates',payableQuote:false,quoteExpiresAt:iso(600000),candidateContexts:[context],plans:[row],completeComparable:!unknownComponents.length,recommendedPlanId:unknownComponents.length?null:row.planId,cheapestPlanId:unknownComponents.length?null:row.planId,search:{exhaustive:true}};const cap=plan.journey.energy.ranking.maxCashCostCents;if(cap!==undefined){row.budgetStatus=knownSubtotalCents>cap?'exceeded':row.estimatedTripCashCents===null?'unverified':'within-estimated-costs';if(row.budgetStatus==='exceeded'){row.eligible=false;result.completeComparable=false;result.recommendedPlanId=null;result.cheapestPlanId=null;}result.budget={maxCashCostCents:cap,status:row.budgetStatus,scope:'whole-trip-cash'};result.recommendationBasis='cash-budget-'+row.budgetStatus;}return result;}
test('ledger guard verifies declared payments and source cost accounting before accepting an estimated-budget winner',()=>{
 const plan=expensePlan(1000,{mealsCents:123,parkingCents:0,otherCents:50}),valid=expenseReply(plan);assert.equal(itineraryComparisonResponseCurrent(valid,[plan],{now}),true);
 const edits=[r=>delete r.cashAccountingScope,r=>r.payableQuote=true,r=>r.candidateContexts[0].expenses.mealsCents++,r=>r.plans[0].estimatedTripCashCents++,r=>r.plans[0].cashBreakdown[0].cents++,r=>r.plans[0].cashBreakdown.pop(),r=>r.plans[0].cashBreakdown.push(r.plans[0].cashBreakdown[0]),r=>r.candidateContexts[0].tolls.tollCents++,r=>r.candidateContexts[0].tolls.quoteExpiresAt=iso(0),r=>r.candidateContexts[0].tolls.source.url='https://example.com',r=>r.candidateContexts[0].tolls.departureAt='2026-10-02T08:00:00Z',r=>r.plans[0].totalTripCostCents=373,r=>r.budget.status='unverified'];
 for(const edit of edits){const bad=structuredClone(valid);edit(bad);assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now}),false,edit.toString());}
});
test('null expenses and unknown tolls cannot be erased by forged totals or winners',()=>{
 const plan=expensePlan(1000,{mealsCents:null}),valid=expenseReply(plan);assert.equal(itineraryComparisonResponseCurrent(valid,[plan],{now}),true);
 for(const edit of [r=>{r.plans[0].estimatedTripCashCents=200;r.plans[0].cashCostCents=200;},r=>{r.plans[0].unknownComponents=[];r.plans[0].cashBreakdown[0].unknownComponents=[];},r=>{r.completeComparable=true;r.recommendedPlanId=r.plans[0].planId;r.plans[0].eligible=true;},r=>r.budget.status='within-estimated-costs']){const bad=structuredClone(valid);edit(bad);assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now}),false);}
 const unknownToll=expenseReply(expensePlan());unknownToll.candidateContexts[0].tolls={status:'unknown',tollCents:null};assert.equal(itineraryComparisonResponseCurrent(unknownToll,[expensePlan()],{now}),false);
});
test('basic expenses add a lower bound while energy tolls and range stay unassessed',()=>{
 const value=budgetCurrent(100,{basic:true});value.expenses=tripExpenses({mealsCents:600});const plan=capture(value),result=basicBudgetResponse(plan),row=result.plans[0],context=result.candidateContexts[0];
 result.cashAccountingScope='declared-trip-expenses-and-source-estimates';result.payableQuote=false;context.tolls.tollCents=null;context.expenses=plan.expenses;context.knownSubtotalCents=600;context.budgetStatus='exceeded';row.knownSubtotalCents=600;row.budgetStatus='exceeded';row.estimatedTripCashCents=null;row.cashBreakdown=[{id:'energy',kind:'energy-unassessed',stopId:null,offerId:null,cents:null,unknownComponents:['energy']},{id:'tolls',kind:'tolls',stopId:null,offerId:null,cents:null,unknownComponents:['tolls']},{id:'stay:stay-one',kind:'lodging',stopId:'stay-one',offerId:null,cents:null,unknownComponents:['stay:stay-one']},...['meals','parking','other'].map(kind=>({id:`candidate:${plan.id}/cost:trip-expense-${kind}`,kind,stopId:null,offerId:null,cents:plan.expenses[kind+'Cents'],unknownComponents:[]}))];row.unknownComponents=row.cashBreakdown.flatMap(cost=>cost.unknownComponents);result.budget.status='exceeded';result.recommendationBasis='cash-budget-exceeded';
 assert.equal(itineraryComparisonResponseCurrent(result,[plan],{now}),true);
 for(const edit of [r=>r.candidateContexts[0].knownSubtotalCents=0,r=>r.plans[0].estimatedTripCashCents=600,r=>r.plans[0].unknownComponents=[],r=>r.candidateContexts[0].expenses.mealsCents=599]){const bad=structuredClone(result);edit(bad);assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now}),false);}
});
function reportedExpenseReply(){const value=budgetCurrent(10000);value.expenses=tripExpenses();const selector={stopId:'stay-one',offerId:'pump-one',fuelToken:'f'.repeat(32),stationId:'fr-fuel-one',fuel:'E10',compatible:true,extraCostCents:null},offer={id:'pump-one',purchaseMilliUnits:10000,fromMilliUnits:null,durationSeconds:600,costCents:null,unknownComponents:[]};value.journey.energy.stops[0].energyOffers=[offer];value.journey.energy.stops[0].energyRequired=true;value.journey.energy.stops[0].costs=[{id:'other-stop',cents:0}];value.journey.energy.fuelPrices=[selector];value.fuelExpiry=iso(600000);const plan=capture(value),result=expenseReply(plan),context=result.candidateContexts[0];context.roads[0].stopLabels=[stay().point.label];context.stayQuotes=[{stopId:'stay-one',stopLabel:stay().point.label,status:'unknown',priceCents:null}];context.fuelPrices=[{...selector,fuelToken:undefined,status:'estimated',priceMilliEurosPerLitre:1999,purchaseMilliUnits:10000,pumpCostCents:1999,costCents:1999,unknownComponents:['extra-cost'],observedAt:iso(0),fetchedAt:iso(0),quoteExpiresAt:iso(600000),source:{url:'https://www.prix-carburants.gouv.fr/rubrique/opendata/'},payableQuote:false}];const id=`candidate:${plan.id}/stop:stay-one/offer:pump-one`,row=result.plans[0];row.actions=[{stopId:'stay-one',offerId:'pump-one',purchaseMilliUnits:10000,durationSeconds:600,costCents:1999,unknownComponents:[id+'/extra-cost']}];row.cashBreakdown.push({id:`candidate:${plan.id}/cost:toll-timing`,kind:'toll-timing',stopId:null,offerId:null,cents:null,unknownComponents:[`candidate:${plan.id}/cost:toll-timing`]},{id:`candidate:${plan.id}/stop:stay-one/cost:other-stop`,kind:'stop-extra',stopId:'stay-one',offerId:null,cents:0,unknownComponents:[]},{id:`candidate:${plan.id}/stop:stay-one/cost:hotel-quote`,kind:'lodging',stopId:'stay-one',offerId:null,cents:null,unknownComponents:[`candidate:${plan.id}/stop:stay-one/cost:hotel-quote`]},{id,kind:'energy-purchase',stopId:'stay-one',offerId:'pump-one',cents:1999,unknownComponents:[id+'/extra-cost']});row.knownSubtotalCents=2199;row.cashCostCents=null;row.estimatedTripCashCents=null;row.unknownComponents=row.cashBreakdown.flatMap(cost=>cost.unknownComponents);row.eligible=false;row.budgetStatus='unverified';result.completeComparable=false;result.recommendedPlanId=null;result.cheapestPlanId=null;result.budget.status='unverified';result.recommendationBasis='cash-budget-unverified';return {plan,result};}
test('reported fuel amount fees source freshness and overnight toll timing bind the cash ledger',()=>{
 const {plan,result}=reportedExpenseReply();assert.equal(itineraryComparisonResponseCurrent(result,[plan],{now}),true);
 for(const edit of [r=>r.candidateContexts[0].fuelPrices[0].extraCostCents=0,r=>r.candidateContexts[0].fuelPrices[0].stationId='wrong',r=>r.candidateContexts[0].fuelPrices[0].quoteExpiresAt=iso(0),r=>r.candidateContexts[0].fuelPrices[0].pumpCostCents=1998,r=>r.candidateContexts[0].fuelPrices[0].unknownComponents=[],r=>{r.plans[0].cashBreakdown=r.plans[0].cashBreakdown.filter(row=>row.kind!=='toll-timing');},r=>{r.plans[0].cashCostCents=2199;r.plans[0].estimatedTripCashCents=2199;r.plans[0].unknownComponents=[];r.budget.status='within-estimated-costs';}]){const bad=structuredClone(result);edit(bad);assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now}),false,edit.toString());}
});
test('EV modeled sessions keep charging fees and arrival tariffs unknown despite declared trip extras',async()=>{
 const originalNow=Date.now;Date.now=()=>SELECTED_ITINERARY_CLOCK;
 try{
  const f=selectedItineraryFixture({kind:'ev',source:true});f.current.expenses=tripExpenses();f.draft.stops[0].offers=f.draft.stops[0].offers.filter(offer=>offer.sourceMode==='ev-session');
  const {plan,result}=await f.assess(),row=result.plans[0];
  assert.equal(row.actions[0].evSessionClock.status,'matched');assert.equal(itineraryComparisonResponseCurrent(result,[plan],{now:SELECTED_ITINERARY_CLOCK}),true);
  for(const edit of [r=>r.candidateContexts[0].evSessions[0].feesComplete=true,r=>r.candidateContexts[0].evSessions[0].arrivalTariffVerified=true,r=>r.candidateContexts[0].evSessions[0].unknownComponents=[],r=>r.candidateContexts[0].evSessions[0].quoteExpiresAt=new Date(SELECTED_ITINERARY_CLOCK).toISOString(),r=>r.candidateContexts[0].evSessions[0].vehicleId='wrong',r=>{r.plans[0].estimatedTripCashCents=row.knownSubtotalCents;r.plans[0].cashCostCents=row.knownSubtotalCents;r.plans[0].unknownComponents=[];}]){const bad=structuredClone(result);edit(bad);assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now:SELECTED_ITINERARY_CLOCK}),false);}
 }finally{Date.now=originalNow;}
});
test('a ledger cannot omit a required purchase or invent two transactions at one stop',()=>{
 const original=reportedExpenseReply(),plan=structuredClone(original.plan),result=structuredClone(original.result),row=result.plans[0];
 plan.journey.energy.stops[0].energyOffers.push({id:'second-purchase',purchaseMilliUnits:1000,fromMilliUnits:null,durationSeconds:60,costCents:1,unknownComponents:[]});
 const id=`candidate:${plan.id}/stop:stay-one/offer:second-purchase`;
 row.actions.push({stopId:'stay-one',offerId:'second-purchase',purchaseMilliUnits:1000,durationSeconds:60,costCents:1,unknownComponents:[]});
 row.cashBreakdown.push({id,kind:'energy-purchase',stopId:'stay-one',offerId:'second-purchase',cents:1,unknownComponents:[]});row.knownSubtotalCents++;
 assert.equal(itineraryComparisonResponseCurrent(result,[plan],{now}),false);
 const omitted=structuredClone(original.result),omittedRow=omitted.plans[0];omittedRow.actions=[];omittedRow.cashBreakdown=omittedRow.cashBreakdown.filter(cost=>cost.kind!=='energy-purchase');omittedRow.knownSubtotalCents=200;omittedRow.unknownComponents=omittedRow.cashBreakdown.flatMap(cost=>cost.unknownComponents);
 assert.equal(itineraryComparisonResponseCurrent(omitted,[original.plan],{now}),false);
});
test('estimated budget fit can be shown while unknown feasibility still forbids a recommendation',()=>{
 const plan=expensePlan(1000),result=expenseReply(plan);result.plans[0].constraintsComplete=false;result.plans[0].eligible=false;result.completeComparable=false;result.recommendedPlanId=null;result.cheapestPlanId=null;
 assert.equal(result.budget.status,'within-estimated-costs');assert.equal(itineraryComparisonResponseCurrent(result,[plan],{now}),true);
 const forged=structuredClone(result);forged.completeComparable=true;forged.recommendedPlanId=forged.plans[0].planId;forged.plans[0].eligible=true;assert.equal(itineraryComparisonResponseCurrent(forged,[plan],{now}),false);
});
test('kept cards show their own expense declarations before comparison and after main edits',()=>{
 const names=['HTMLElement','Element','HTMLButtonElement','HTMLSelectElement','HTMLInputElement','HTMLDetailsElement','document'],saved=Object.fromEntries(names.map(key=>[key,{exists:Object.hasOwn(globalThis,key),value:globalThis[key]}])),oldNow=Date.now;
 class Node{};class Button extends Node{constructor(attrs){super();this.attrs=attrs;this.dataset={};this.disabled=false;}closest(){return this;}hasAttribute(key){return Object.hasOwn(this.attrs,key);}}
 const listeners=new Map(),container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,handler)=>listeners.set(name,handler),removeEventListener:name=>listeners.delete(name),replaceChildren(){this.innerHTML='';}};
 let ui,language='en',value=budgetCurrent(null);value.expenses=tripExpenses({mealsCents:1000,parkingCents:234,otherCents:null});
 try{Date.now=()=>now;Object.assign(globalThis,{HTMLElement:Node,Element:Node,HTMLButtonElement:Button,HTMLSelectElement:Node,HTMLInputElement:Node,HTMLDetailsElement:Node,document:{activeElement:null}});ui=createItineraryComparison({container,getLanguage:()=>language,getCurrentPlan:()=>value,onApplyPlan:()=>{}});listeners.get('click')({target:new Button({'data-itinerary-keep':true})});
  assert.match(container.innerHTML,/data-itinerary-trip-expenses/);assert.match(container.innerHTML,/Meals <b>€10\.00/);assert.match(container.innerHTML,/Parking <b>€2\.34/);assert.match(container.innerHTML,/Other <b>Unconfirmed/);
  value.expenses=tripExpenses({mealsCents:9999,parkingCents:0,otherCents:0});ui.sync();assert.match(container.innerHTML,/Meals <b>€10\.00/);assert.doesNotMatch(container.innerHTML,/€99\.99/);
  language='fr';ui.render();assert.match(container.innerHTML,/Repas <b>10,00/);assert.match(container.innerHTML,/Stationnement <b>2,34/);assert.match(container.innerHTML,/Autres <b>Non confirmé/);
 }finally{ui?.destroy();Date.now=oldNow;for(const key of names){if(saved[key].exists)globalThis[key]=saved[key].value;else delete globalThis[key];}}
});

async function withSinglePlanAssessment(run){
 const names=['HTMLElement','Element','HTMLButtonElement','HTMLSelectElement','HTMLInputElement','HTMLDetailsElement','document','fetch','navigator'],saved=Object.fromEntries(names.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)])),oldNow=Date.now;
 class Node{};class Button extends Node{constructor(attrs){super();this.attrs=attrs;this.dataset={itineraryApply:attrs.apply,itineraryPlanResult:attrs.result};this.disabled=false;}closest(){return this;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}getAttribute(name){return this.attrs[name]??null;}}
 class Select extends Node{constructor(attrs,value){super();this.attrs=attrs;this.value=value;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}getAttribute(name){return this.attrs[name]??null;}}
 const listeners=new Map(),container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,handler)=>listeners.set(name,handler),removeEventListener:name=>listeners.delete(name),replaceChildren(){this.innerHTML='';}};
 const state={value:current(),language:'en',at:now,online:true,calls:[],applied:null,respond:null};let ui;
 try{
  Date.now=()=>state.at;
  Object.assign(globalThis,{HTMLElement:Node,Element:Node,HTMLButtonElement:Button,HTMLSelectElement:Select,HTMLInputElement:class extends Node{},HTMLDetailsElement:class extends Node{},document:{activeElement:null},fetch:async(url,options)=>{state.calls.push({url,options,body:JSON.parse(options.body)});return state.respond?state.respond():{ok:true,json:async()=>response(ui.getPlans())};}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{get onLine(){return state.online;}}});
  ui=createItineraryComparison({container,getLanguage:()=>state.language,getCurrentPlan:()=>state.value,onApplyPlan:plan=>{state.applied=plan;return state.applyResult;}});
  const click=attrs=>listeners.get('click')({target:new Button(attrs)}),button=()=>container.innerHTML.match(/<button[^>]*data-itinerary-compare[^>]*>[\s\S]*?<\/button>/)?.[0];
  await run({state,ui,container,click,button,select:(attrs,value)=>listeners.get('change')({target:new Select(attrs,value)}),settle:()=>new Promise(resolve=>setImmediate(resolve))});
 }finally{ui?.destroy();Date.now=oldNow;for(const key of names){if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key];}}
}
test('one retained plan offers explicit bilingual assessment and sends one captured candidate to the comparison endpoint',async()=>{
 await withSinglePlanAssessment(async({state,ui,container,click,button,settle})=>{
  assert.match(button(),/disabled/);assert.equal(ui.retainPreparedPlans([capture()]),true);
  assert.doesNotMatch(button(),/disabled/);assert.match(button(),/Assess plan/);assert.equal(state.calls.length,0);
  state.language='fr';ui.render();assert.match(button(),/Évaluer le trajet/);assert.equal(state.calls.length,0);
  state.language='en';ui.render();click({'data-itinerary-compare':true});await settle();
  assert.equal(state.calls.length,1);assert.equal(state.calls[0].url,'/api/itinerary-comparison');assert.equal(state.calls[0].options.method,'POST');
  assert.equal(state.calls[0].body.candidates.length,1);assert.deepEqual(state.calls[0].body,itineraryComparisonRequest(ui.getPlans(),{now}));
  assert.match(container.innerHTML,/data-itinerary-toll-status/);assert.match(container.innerHTML,/Compared cash estimate/);
  assert.match(container.innerHTML,/<button[^>]*data-itinerary-apply[^>]*disabled/);click({apply:ui.getPlans()[0].id,result:'kernel-1'});assert.equal(state.applied,null);assert.equal(state.calls.length,1);
  const next=current();next.snapshot.selectedRouteId='road-two';next.snapshot.result.routes[0].id='road-two';next.journey.energy.routeIds=['road-two'];
  assert.equal(ui.retainPreparedPlans([capture(next,'second')]),true);assert.match(button(),/Compare selected plans/);assert.doesNotMatch(button(),/disabled/);
 });
});
test('one-plan assessment preserves unavailable and source-expiry guards without automatic requests',async()=>{
 for(const reason of ['unavailable','expired','offline'])await withSinglePlanAssessment(async({state,ui,container,click,button,settle})=>{
  assert.equal(ui.retainPreparedPlans([capture()]),true);
  if(reason==='unavailable'){
   state.respond=()=>({ok:false,status:503,json:async()=>response(ui.getPlans())});click({'data-itinerary-compare':true});await settle();
   assert.equal(state.calls.length,1);assert.match(container.innerHTML,/Comparison unavailable/);assert.doesNotMatch(container.innerHTML,/data-itinerary-toll-status/);
  }else{
   if(reason==='expired')state.at=now+900000;else state.online=false;
   ui.sync();assert.match(button(),/disabled/);click({'data-itinerary-compare':true});await settle();assert.equal(state.calls.length,0);assert.doesNotMatch(container.innerHTML,/data-itinerary-toll-status/);
  }
 });
});
test('a held one-plan assessment aborts after profile edits or expiry and ignores late results',async()=>{
 for(const reason of ['profile','expired'])await withSinglePlanAssessment(async({state,ui,container,click,settle})=>{
  assert.equal(ui.retainPreparedPlans([capture()]),true);const captured=ui.getPlans();let release;
  state.respond=()=>new Promise(resolve=>{release=resolve;});click({'data-itinerary-compare':true});await settle();assert.equal(state.calls.length,1);
  if(reason==='profile')state.value.energyDraft.capacity='55';else state.at=now+900000;
  ui.sync();assert.equal(state.calls[0].options.signal.aborted,true);
  release({ok:true,json:async()=>response(captured)});await settle();
  assert.doesNotMatch(container.innerHTML,/data-itinerary-toll-status/);assert.doesNotMatch(container.innerHTML,/Compared cash estimate/);assert.deepEqual(ui.getPlans(),captured);assert.equal(state.calls.length,1);
 });
});


function mealCurrent(){const value=current(),stop=value.snapshot.stops[0];stop.kind='break';stop.checkin=null;stop.checkout=null;stop.party=null;value.schedule.stops[0].breakMinutes=45;value.schedule.stops[0].nextDepartureLocal=null;value.journey.context.restSeconds=[{stopId:stop.id,seconds:2700}];value.snapshot.result.routes[0].durationSeconds=14400;value.snapshot.result.routes[0].legs=[{distanceMeters:100000,durationSeconds:10800},{distanceMeters:100000,durationSeconds:3600}];value.snapshot.meals={version:1,meals:[{stopId:stop.id,point:structuredClone(stop.point),intent:{meal:'lunch',localDate:'2026-10-02',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]};return value;}
test('captured meal purpose stays immutable and reaches only the bound journey context',()=>{
 const value=mealCurrent(),a=capture(value);assert.deepEqual(a.snapshot.meals,value.snapshot.meals);value.snapshot.meals.meals[0].intent.end='15:00';const b=capture(value,'other');assert.notEqual(itineraryIdentity(a),itineraryIdentity(b));assert.equal(a.snapshot.meals.meals[0].intent.end,'14:00');const body=itineraryComparisonRequest([a],{now});assert.deepEqual(body.candidates[0].journey.context.meals,a.snapshot.meals);assert.equal(body.candidates[0].meals,undefined);
});
test('capturing a prepared alternative prunes replaced meal points and rejects hidden sidecar fields',()=>{
 const value=mealCurrent();value.snapshot.meals.meals[0].point.coordinates[0]+=1;assert.deepEqual(capture(value).snapshot.meals,{version:1,meals:[]});
 const bad=mealCurrent();bad.snapshot.meals.meals[0].intent.quoteToken='private';assert.throws(()=>capture(bad));
});

 test('meal policy cannot disappear or change between compared candidates, while exact venues may differ',()=>{
  const first=capture(mealCurrent()),secondValue=mealCurrent();secondValue.snapshot.stops[0].point={label:'TEST ONLY Other lunch',coordinates:[2.6,48.9]};secondValue.journey.energy.stops[0].point=secondValue.snapshot.stops[0].point;secondValue.snapshot.result.waypoints=[secondValue.snapshot.stops[0].point];secondValue.snapshot.meals.meals[0].point=secondValue.snapshot.stops[0].point;
  assert.equal(itineraryComparisonRequest([first,capture(secondValue,'second')],{now}).candidates.length,2);
  const dropped=mealCurrent();delete dropped.snapshot.meals;assert.throws(()=>itineraryComparisonRequest([first,capture(dropped,'dropped')],{now}),/mismatch/);
  const changed=mealCurrent();changed.snapshot.meals.meals[0].intent.minimumMinutes=45;assert.throws(()=>itineraryComparisonRequest([first,capture(changed,'changed')],{now}),/mismatch/);
 });
 test('both projectors validate exact meal sidecars and preserve arrival-window and budget options',()=>{
  const value=mealCurrent();value.journey.context.meals=value.snapshot.meals;assert.deepEqual(projectItineraryJourney(value.journey).context.meals,value.snapshot.meals);
  const ordinary={road:{quoteToken:'r'.repeat(32),routeId:'road-one'},context:{departureDate:value.journey.context.departureDate,schedule:value.schedule,party:value.settings.party,stops:value.snapshot.stops,totalBudgetCents:100,meals:value.snapshot.meals}};
  assert.deepEqual(projectRoadsStaysJourney(ordinary).context.meals,value.snapshot.meals);
  for(const edit of [m=>m.meals[0].point.coordinates[0]++,m=>m.meals[0].intent.rating=5,m=>m.meals[0].stopId='other']){const bad=structuredClone(value.journey);edit(bad.context.meals);assert.throws(()=>projectItineraryJourney(bad));}
 });

function mealReply(plan){
 const reply=response([plan]),context=reply.candidateContexts[0],row=reply.plans[0],meal=plan.snapshot.meals.meals[0],route=plan.snapshot.result.routes[0];
 Object.assign(context,{meals:plan.snapshot.meals,mealWindowStatuses:[{stopId:meal.stopId,status:'known'}],roadDataMode:'provider-reference',roadFetchedAt:plan.snapshot.result.fetchedAt,roads:[{id:route.id,originLabel:plan.snapshot.origin.label,destinationLabel:plan.snapshot.destination.label,stopLabels:plan.snapshot.stops.map(stop=>stop.point.label),distanceMeters:route.distanceMeters,durationSeconds:route.durationSeconds}]});
 row.actions=[];row.elapsedSeconds=17100;row.timingRows=[{stopId:meal.stopId,arrivalInstant:'2026-10-02T10:00:00.000Z',activityStartInstant:'2026-10-02T10:00:00.000Z',departureInstant:'2026-10-02T10:45:00.000Z',restSeconds:2700,purchaseSeconds:0,waitingSeconds:0,mealTiming:{status:'fits',startInstant:'2026-10-02T10:00:00.000Z',endInstant:'2026-10-02T10:45:00.000Z',timingOnly:true}},{stopId:null,arrivalInstant:'2026-10-02T11:45:00.000Z',activityStartInstant:'2026-10-02T11:45:00.000Z'}];return reply;
}
test('meal response guard replays source legs and rejects swapped requirements, purchase or fabricated clocks',()=>{
 const plan=capture(mealCurrent()),valid=mealReply(plan);assert.equal(itineraryComparisonResponseCurrent(valid,[plan],{now}),true);
 for(const edit of [r=>delete r.candidateContexts[0].meals,r=>r.candidateContexts[0].meals.meals[0].point.coordinates[0]++,r=>r.candidateContexts[0].mealWindowStatuses[0].status='unknown',r=>r.candidateContexts[0].roads[0].stopLabels=[],r=>r.plans[0].timingRows[0].mealTiming.endInstant='2026-10-02T10:30:00.000Z',r=>r.plans[0].timingRows[0].restSeconds=1800,r=>r.plans[0].timingRows[0].purchaseSeconds=600,r=>r.plans[0].timingRows[0].arrivalInstant='2026-10-02T10:15:00.000Z',r=>r.plans[0].elapsedSeconds++,r=>r.plans[0].timingRows.pop(),r=>r.plans[0].actions.push({stopId:'wrong'})]){const bad=structuredClone(valid);edit(bad);assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now}),false);}
});
test('meal response guard uses actual selected purchase and ignores presentation activity',()=>{
 const value=mealCurrent();value.schedule.stops[0].activitySeconds=9999;const energy=value.journey.energy.stops[0];energy.elapsedSeconds=300;energy.energyRequired=true;energy.energyOffers=[{id:'selected',purchaseMilliUnits:1000,fromMilliUnits:null,durationSeconds:600,costCents:100,unknownComponents:[]}];const plan=capture(value),reply=mealReply(plan),row=reply.plans[0],timing=row.timingRows[0];
 row.actions=[{stopId:energy.id,offerId:'selected',purchaseMilliUnits:1000,durationSeconds:600,startInstant:'2026-10-02T10:05:00.000Z',endInstant:'2026-10-02T10:15:00.000Z'}];row.elapsedSeconds+=900;timing.purchaseSeconds=600;timing.departureInstant='2026-10-02T11:00:00.000Z';timing.mealTiming.startInstant='2026-10-02T10:15:00.000Z';timing.mealTiming.endInstant='2026-10-02T11:00:00.000Z';row.timingRows[1].arrivalInstant='2026-10-02T12:00:00.000Z';row.timingRows[1].activityStartInstant=row.timingRows[1].arrivalInstant;
 assert.equal(itineraryComparisonResponseCurrent(reply,[plan],{now}),true);row.actions[0].durationSeconds=300;assert.equal(itineraryComparisonResponseCurrent(reply,[plan],{now}),false);
});
test('advanced meal replay accepts the authoritative source rounding boundary but rejects larger drift',()=>{
 const value=mealCurrent();value.snapshot.result.routes[0].distanceMeters+=3;value.snapshot.result.routes[0].durationSeconds+=3;const plan=capture(value),reply=mealReply(plan);assert.equal(itineraryComparisonResponseCurrent(reply,[plan],{now}),true);
 const bad=mealCurrent();bad.snapshot.result.routes[0].durationSeconds+=4;const detached=capture(bad);assert.equal(itineraryComparisonResponseCurrent(mealReply(detached),[detached],{now}),false);
});
test('missing essential driving counters cannot grant required-meal Apply through forged ready rows',()=>{
 for(const field of ['initialContinuousDrivingSeconds','initialDailyDrivingSeconds']){const value=mealCurrent();value.journey.context[field]=null;const plan=capture(value);assert.equal(itineraryComparisonResponseCurrent(mealReply(plan),[plan],{now}),false);}
});

// Apply acceptance uses real private solver evidence, rather than display-only DTOs.
test('assessed result selector applies only its chosen purchase without another request',async()=>{
 await withSinglePlanAssessment(async({state,ui,container,click,select,settle})=>{
  state.at=SELECTED_ITINERARY_CLOCK;const fixture=selectedItineraryFixture(),plan=fixture.capture();state.value=fixture.current;
  const proof=await fixture.assess(plan);state.respond=()=>({ok:true,json:async()=>proof.result});
  assert.equal(ui.retainPreparedPlans([plan]),true);click({'data-itinerary-compare':true});await settle();
  assert.match(container.innerHTML,/data-itinerary-assessed/);const chosen=proof.result.plans.find(row=>row.actions.some(action=>action.offerId==='selected'));
  select({'data-itinerary-assessed':plan.id},chosen.planId);assert.equal(state.calls.length,1);
  assert.match(container.innerHTML,new RegExp(`data-itinerary-plan-result="${chosen.planId}"`));
  state.applyResult=false;click({apply:plan.id,result:chosen.planId});assert.match(container.innerHTML,/data-itinerary-assessed/);assert.match(container.innerHTML,new RegExp(`data-itinerary-plan-result="${chosen.planId}"`));state.applyResult=true;click({apply:plan.id,result:chosen.planId});assert.equal(state.calls.length,1);assert.equal(state.applied.appliedJourney.planId,chosen.planId);
  assert.deepEqual(state.applied.energyDraft.stops[0].offers.map(offer=>offer.id),['selected']);assert.equal(state.applied.schedule.stops[0].activitySeconds,600);
 });
});

test('prepared Apply installs exact new hotel selectors without supplier work and returns refusal without changing them',async()=>{
 await withSinglePlanAssessment(async({state,ui})=>{
  const value=current(),rates=hotelResult(),query=hotelQuery(),options=itineraryHotelOptions(rates,query,value.snapshot.stops,{now}),plan=captureItineraryPlan(value,{'stay-one':options[0].key},options,{id:'prepared-stay',now});
  ui.setHotelQuotes(rates,query);assert.deepEqual(ui.getStaySelections(),{});state.applyResult=false;
  assert.equal(ui.applyPreparedPlan(plan),false);assert.deepEqual(ui.getStaySelections(),{});assert.equal(state.calls.length,0);
  state.applyResult=true;assert.equal(ui.applyPreparedPlan(plan),true);assert.deepEqual(ui.getStaySelections(),{'stay-one':options[0].key});assert.deepEqual(state.applied.stays,plan.stays);assert.equal(state.calls.length,0);
  assert.equal(ui.applyPreparedPlan(capture(value)),true);assert.deepEqual(ui.getStaySelections(),{});assert.equal(state.calls.length,0);
 });
});
test('prepared Apply revalidates quote, point, dates and lifetime before invoking the trip mutation',async()=>{
 await withSinglePlanAssessment(async({state,ui})=>{
  const value=current(),rates=hotelResult(),query=hotelQuery(),options=itineraryHotelOptions(rates,query,value.snapshot.stops,{now}),plan=captureItineraryPlan(value,{'stay-one':options[0].key},options,{now});ui.setHotelQuotes(rates,query);
  for(const mutate of [p=>p.expiry=now,p=>p.stays[0].quote.offerId='unknown',p=>p.snapshot.stops[0].point.coordinates[0]+=.001,p=>p.stays[0].quote.guestNationality='GB']){const bad=structuredClone(plan);mutate(bad);state.applied=null;assert.equal(ui.applyPreparedPlan(bad),false);assert.equal(state.applied,null);assert.deepEqual(ui.getStaySelections(),{});}
  state.online=false;assert.equal(ui.applyPreparedPlan(plan),false);assert.equal(state.applied,null);state.online=true;state.at=now+600000;assert.equal(ui.applyPreparedPlan(plan),false);assert.equal(state.applied,null);assert.equal(state.calls.length,0);
 });
});

function qualifiedBasicCurrent(){const value=budgetCurrent(20000,{basic:true});value.snapshot.result.routes[0].legs=[{distanceMeters:100000,durationSeconds:3600},{distanceMeters:100000,durationSeconds:3600}];return value;}
test('basic response replays qualified dated duration and rejects forged amount or a complete clock called unknown',()=>{
 const value=qualifiedBasicCurrent(),plan=capture(value),reply=basicBudgetResponse(plan);reply.plans[0].elapsedSeconds=90000;assert.equal(itineraryComparisonResponseCurrent(reply,[plan],{now}),true);
 for(const amount of [null,7200,90001,-1,0.5,'90000',Infinity,367*86400]){const bad=structuredClone(reply);bad.plans[0].elapsedSeconds=amount;assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now}),false);}
 const later=qualifiedBasicCurrent();later.schedule.stops[0].nextDepartureLocal='2026-10-03T11:00';const laterPlan=capture(later),laterReply=basicBudgetResponse(laterPlan);laterReply.plans[0].elapsedSeconds=97200;assert.equal(itineraryComparisonResponseCurrent(laterReply,[laterPlan],{now}),true);assert.equal(itineraryComparisonResponseCurrent(reply,[laterPlan],{now}),false);
 for(const edit of [r=>r.candidateContexts[0].departureDate='2026-10-03',r=>r.candidateContexts[0].schedule.departureTime='10:00',r=>r.candidateContexts[0].roads[0].id='changed',r=>r.quoteExpiresAt=iso(900001)]){const bad=structuredClone(reply);edit(bad);assert.equal(itineraryComparisonResponseCurrent(bad,[plan],{now}),false);}assert.equal(itineraryComparisonResponseCurrent(reply,[plan],{now:now+900000}),false);
});
test('basic duration remains null when timing is missing, conflicting or source leg assessment is unqualified',()=>{
 for(const edit of [v=>v.schedule.departureTime=null,v=>v.schedule.stops[0].nextDepartureLocal=null,v=>v.schedule.stops[0].activitySeconds=null,v=>v.snapshot.result.routes[0].durationSeconds+=3,v=>{v.schedule.stops[0].nextDepartureLocal='2026-10-02T08:00';}]){const value=qualifiedBasicCurrent();edit(value);const plan=capture(value),reply=basicBudgetResponse(plan);assert.equal(itineraryComparisonResponseCurrent(reply,[plan],{now}),true);reply.plans[0].elapsedSeconds=90000;assert.equal(itineraryComparisonResponseCurrent(reply,[plan],{now}),false);}
});

test('basic duration cannot bless a restore snapshot or schedule detached from its canonical request context',()=>{
 const plan=capture(qualifiedBasicCurrent());
 for(const edit of [p=>p.schedule.stops[0].nextDepartureLocal='2026-10-03T11:00',p=>p.snapshot.stops[0].checkin='2026-10-01']){const detached=structuredClone(plan);edit(detached);const reply=basicBudgetResponse(plan);reply.plans[0].elapsedSeconds=detached.schedule.stops[0].nextDepartureLocal.endsWith('11:00')?97200:null;assert.equal(itineraryComparisonResponseCurrent(reply,[detached],{now}),false);}
 const changed=structuredClone(plan);changed.snapshot.result.routes[0].legs[1].durationSeconds++;const reply=basicBudgetResponse(plan);reply.plans[0].elapsedSeconds=90000;assert.equal(itineraryComparisonResponseCurrent(reply,[changed],{now}),false);
});

test('rendering a long-road comparison validates current inputs without cloning or freezing a retained plan',async context=>{
 await withSinglePlanAssessment(async({state,ui,container})=>{
  state.value.snapshot.result.routes[0].geometry={type:'LineString',coordinates:Array.from({length:20000},(_,i)=>[2+i/100000,48])};
  const before=structuredClone(state.value),originalClone=globalThis.structuredClone,originalFreeze=Object.freeze;let geometryCopies=0,geometryFreezes=0;
  const longRoad=value=>Boolean(value?.result?.routes?.some(row=>row.geometry?.coordinates?.length===20000)||value?.snapshot?.result?.routes?.some(row=>row.geometry?.coordinates?.length===20000));
  context.mock.method(globalThis,'structuredClone',value=>{if(longRoad(value))geometryCopies++;return originalClone(value);});
  context.mock.method(Object,'freeze',value=>{if(Array.isArray(value)&&value.length===20000)geometryFreezes++;return originalFreeze(value);});
  ui.render();ui.render();assert.equal(geometryCopies,0,'presentation must not construct a detached stored road');assert.equal(geometryFreezes,0,'presentation must not freeze all geometry coordinates');assert.deepEqual(state.value,before);assert.equal(Object.isFrozen(state.value.snapshot.result.routes[0].geometry.coordinates),false);assert.match(container.innerHTML,/data-itinerary-keep/);
  const plan=capture(state.value);assert.ok(geometryCopies>0,'explicit capture remains detached');assert.ok(geometryFreezes>0,'explicit capture remains deeply immutable');assert.equal(Object.isFrozen(plan.snapshot.result.routes[0].geometry.coordinates[0]),true);state.value.snapshot.result.routes[0].geometry.coordinates[0][0]=99;assert.equal(plan.snapshot.result.routes[0].geometry.coordinates[0][0],2);assert.throws(()=>{plan.snapshot.result.routes[0].geometry.coordinates[0][0]=1;},TypeError);
 });
});

test('budget revocation aborts held comparison and blocks stale Apply before presentation runs',async()=>{
 await withSinglePlanAssessment(async({state,ui,container,click,settle})=>{
  const plan=capture();ui.retainPreparedPlans([plan]);let release;state.respond=()=>new Promise(resolve=>release=resolve);click({'data-itinerary-compare':true});await settle();const request=state.calls[0];
  try{ui.revokeContext();assert.equal(request.options.signal.aborted,true);assert.equal(container.hidden,true);click({apply:plan.id,result:'kernel-1'});assert.equal(state.applied,null);}
  finally{release({ok:true,json:async()=>response([plan])});await settle();}
  assert.equal(state.applied,null);assert.equal(container.hidden,true,'late response cannot reshow revoked output');
 });
});
