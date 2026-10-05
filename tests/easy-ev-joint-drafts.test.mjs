import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareEasyJointDrafts,bindEasyJointAssessment,easyJointComparisonGroups,bindEasyJointAssessments} from '../public/easy-joint-drafts.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
import {journeyRequestFromDraft,declaredJourneyActivity} from '../public/energy-plan-ui.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {defaultMealPreferences,assessMealAgenda} from '../public/meal-agenda.mjs';
import {deriveMealRoadAreas} from '../public/meal-road-position.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
const clone=structuredClone;
test('fresh modeled EV scope binds genuine private assessment without weakening issuer validation',async t=>{
 t.mock.method(Date,'now',()=>CLOCK);const privateFixture=selectedItineraryFixture({kind:'ev',source:true}),current=clone(privateFixture.capture());
 current.snapshot.historical=false;current.sourceExpiry=current.expiry;current.staySelections={};current.snapshot.meals=emptyTripMeals();current.settings.preferences.foodPreferences=[];
 current.energyDraft.stops.forEach(row=>{if(row.offers.length)row.offers=[row.offers.at(-1)];});
 current.schedule.stops.forEach(row=>{row.activitySeconds=declaredJourneyActivity(current.energyDraft,current.snapshot.stops).find(value=>value.stopId===row.stopId).seconds;});
 current.journey=journeyRequestFromDraft(current.snapshot,'ev',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:CLOCK});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];
 const mealPreferences=defaultMealPreferences();mealPreferences.lunch.mode='packed';mealPreferences.dinner.mode='packed';
 const input={current,mealInput:{snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences,foodPreferences:[],meals:current.snapshot.meals,radiusMeters:1000},areas:{roadIdentity:liveHotelRoadContext(current.snapshot,{now:CLOCK}).identity,expiry:current.expiry,anchors:[]},hotelRecords:[]};
 const batch=await prepareEasyJointDrafts(input,{stays:null,energy:null,meals:null,guests:null,expiry:current.expiry},{now:()=>CLOCK}),{result}=await privateFixture.assess(batch.plans[0]);
 assert.ok(bindEasyJointAssessment(result,{...batch,qualifiedEnergyScope:'fresh-modeled-ev-shortlist'},{now:CLOCK}));
 const altered=clone(result);altered.quoteExpiresAt=new Date(CLOCK+900001).toISOString();assert.throws(()=>bindEasyJointAssessment(altered,{...batch,qualifiedEnergyScope:'fresh-modeled-ev-shortlist'},{now:CLOCK}));
});

import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {CHARGING_SOURCE} from '../server/charging.mjs';
import {EV_PRICE_SOURCE} from '../server/ev-prices.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {prepareStaySources} from '../public/stay-source-preparation.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../server/hotels.mjs';
import {prepareEnergySources} from '../public/energy-source-preparation.mjs';
import {itineraryComparisonRequest,itineraryComparisonResponseCurrent,itineraryPlanForApply,retainPreparedItineraries,createItineraryComparison} from '../public/itinerary-comparison-ui.mjs';
const iso=value=>new Date(value).toISOString(),point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48]});
const vehicleId='46adf982-4e41-431b-833a-dfa89b484c71',tariffId='c6adf982-4e41-431b-833a-dfa89b484c75';
const blank=stop=>({id:stop.id,pause:'0',rest:'',cost:'0',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind});
async function evFixture(t,{stops=[],duration=()=>30,meal='packed',roadSeconds=900,priceObservedAt=(_count,time)=>time,totalRoadSeconds=null,distanceProfile=null}={}){
 let clock=CLOCK,number=0,roads=0,sourceCalls=0,arrivals=0,quotes=0;const requests=[],forecasts=[],starts=[],entries=new Map(),mealCalls=[];t.mock.method(Date,'now',()=>clock);
 const label='TEST ONLY 50 kWh model',api=createLiveTripServices({env:{TRIP_CHARGEPRICE_CACHE_APPROVED:'true'},now:()=>clock,hotels:{capabilities:()=>({configured:true}),query:async input=>{const q=validateHotelQuery(input,clock);return {...q,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,fetchedAt:iso(clock),hotels:[1,2,3].map(i=>({id:'hotel-'+i,name:'TEST ONLY Hotel '+i,address:i+' Hotel street',coordinates:[2.7+i*.02,48],pointExpiresAt:iso(CLOCK+400000),phone:'+33123456789',sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'room-'+i,checkin:q.checkin,checkout:q.checkout,nights:q.nights,occupancies:clone(q.occupancies),occupancyConfirmed:true,sandbox:false,price:{currency:'EUR',totalCents:i*10000,retailTotalCents:i*10000,publicPriceCents:i*10000,providerPublicSubtotalCents:i*10000,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true}}]}))};}},vehicleCatalog:{query:async()=>({status:'ready',vehicles:[{id:vehicleId,label}]})},evPrices:{capabilities:()=>({cacheApproved:true}),query:async request=>({status:'ready',...clone(request),observedAt:iso(priceObservedAt(quotes,clock)),sourceUrl:EV_PRICE_SOURCE,offers:[{name:'TEST ONLY direct tariff',tariffId,currency:'EUR',startTimeMinutes:request.startTimeMinutes,directPayment:true,providerCustomerOnly:false,monthlyFeeCents:0,monthlyMinSpendCents:0,eligibility:'reported-direct-payment',pointEstimates:[{plug:'ccs',powerKw:150,sessionEstimateAvailable:true,sessionCents:1875,energyKwh:(request.socEnd-request.socStart)*.5,durationMinutes:duration(quotes,request),isAveragePrice:false,noPriceReason:null}]}]})}}),origin=point('origin',2),destination=point('destination',3);
 function road(request,distances){if(distanceProfile)distances=distanceProfile(request);const points=[request.origin,...request.waypoints,request.destination],legs=(distances??points.slice(1).map(()=>Math.floor(100000/(points.length-1)))).map(distanceMeters=>({distanceMeters,durationSeconds:totalRoadSeconds===null?roadSeconds:Math.floor(totalRoadSeconds/(points.length-1))}));const result=api.register({status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(clock),...clone(request),routes:[{id:'road-'+number++,distanceMeters:legs.reduce((sum,row)=>sum+row.distanceMeters,0),durationSeconds:legs.reduce((sum,row)=>sum+row.durationSeconds,0),legs,geometry:{type:'LineString',coordinates:points.map(row=>row.coordinates)},guidance:{status:'ready',steps:legs.flatMap((leg,i)=>[{legIndex:i,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[i].coordinates,points[i+1].coordinates]},maneuver:{type:'depart'}},{legIndex:i,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[points[i+1].coordinates,points[i+1].coordinates]},maneuver:{type:'arrive'}}])}}]},request);entries.set(result.quoteToken,{request:clone(request),routes:clone(result.routes),result:clone(result),expiresAt:Date.parse(result.quoteExpiresAt)});return result;}
 const result=road({origin,destination,waypoints:stops.map(row=>row.point)}),snapshot={historical:false,origin,destination,stops:clone(stops),selectedRouteId:result.routes[0].id,result,meals:emptyTripMeals()},schedule={version:1,timeZone:'Europe/Paris',departureTime:meal==='suggest'?'11:00':'10:30',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:20,nextDepartureLocal:null,activitySeconds:0}))},settings={vehicle:{kind:'ev'},party:{adults:2,children:0,rooms:1},departureDate:'2026-10-03',preferences:{foodPreferences:[],maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,totalBudgetCents:10000}},energyDraft={joint:true,capacity:'50',initial:'40',reserve:'2',consumption:'20',minimum:'20',timeValue:'10',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:stops.map(blank)},current={snapshot,schedule,settings,energyDraft,sourceExpiry:CLOCK+900000,staySelections:{}};
 function project(candidate){candidate.journey=journeyRequestFromDraft(candidate.snapshot,'ev',candidate.snapshot.stops,candidate.energyDraft,{...candidate.settings,schedule:candidate.schedule,stops:candidate.snapshot.stops},{now:clock});candidate.journey.energy.routeIds=[candidate.snapshot.selectedRouteId];if(candidate.snapshot.meals)candidate.journey.context.meals=clone(candidate.snapshot.meals);return candidate;}project(current);
 const sourceInput={snapshot,kind:'ev',chargingFilters:{connector:'ccs',minPowerKw:150}},energy=await prepareEnergySources(sourceInput,{now:()=>clock,request:(path,body)=>api.chargingCorridor(body,{queryCharging:async search=>{sourceCalls++;clock+=1000;return {status:'ready',coordinates:search.coordinates,radiusKm:10,sourceUrl:CHARGING_SOURCE,fetchedAt:iso(clock),staticDataOnly:true,totalReportedRowsInBoundingBox:1,returnedReportedRows:1,truncated:false,stations:[{id:'charging-'+sourceCalls,name:'TEST ONLY Charger '+sourceCalls,address:'10 Test road',city:'Test city',coordinates:search.coordinates,sourceUrl:CHARGING_SOURCE,directorySourceUrl:CHARGING_SOURCE,fetchedAt:iso(clock),points:[{id:'FRTEST'+sourceCalls,connectors:['ccs'],powerKw:150,availability:'unknown'}]}]};}})});
 const mealPreferences=defaultMealPreferences();mealPreferences.lunch.mode=meal;mealPreferences.dinner.mode='packed';
 const input={current,sourceInput,mealInput:{snapshot,schedule,departureDate:settings.departureDate,mealPreferences,foodPreferences:[],meals:snapshot.meals,radiusMeters:1000},areas:{roadIdentity:liveHotelRoadContext(snapshot,{now:clock}).identity,expiry:CLOCK+900000,anchors:[]},hotelRecords:[]},prepared={energy,stays:null,meals:null,expiry:energy.expiry,evDeclaration:{vehicleId,vehicleLabel:label,targetSoc:80,connector:'ccs',minPowerKw:150,serviceMinutes:5,breakMinutes:20,compatible:true,eligible:true,extraCost:'',tariffIds:[],maxMonthlyFees:0,language:'en'}};
 const deps={now:()=>clock,wait:async ms=>{clock+=ms;},route:async request=>{roads++;starts.push(clock);requests.push(clone(request));return road(request,request.waypoints.length===1?[50000,70000]:request.waypoints.map(()=>30000).concat(70000));},evArrival:async request=>{arrivals++;forecasts.push(clone(request));return api.evArrival(request);},sessionEstimates:async request=>{quotes++;return api.evEstimate(request);}};
 const provider=createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,init)=>{const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(init.body).get('data'));return Response.json({elements:[{type:'node',id:Math.round(Number(match[2])*100000),lat:Number(match[1])+.00001,lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY lunch cafe','addr:street':'Lunch street','addr:housenumber':'12'}}]});}}),service=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken)}),corridor=createMealCorridorService({mealService:service,provider,now:()=>clock,wallNow:()=>clock,lane:{active:false},wait:async ms=>{clock+=ms;}});
 deps.searchCorridor=async(request,options)=>{mealCalls.push(clone(request));return corridor.search(request,options);};
 return {input,prepared,deps,api,entries,project,road,requests,forecasts,starts,mealCalls,get clock(){return clock;},set clock(value){clock=value;},get roads(){return roads;},get sourceCalls(){return sourceCalls;},get arrivals(){return arrivals;},get quotes(){return quotes;}};
}
test('fresh Easy retains no-charge baseline and two final-road privately qualified charging alternatives',async t=>{
 const f=await evFixture(t),before=clone({input:f.input,prepared:f.prepared}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.qualifiedEnergyScope,'fresh-modeled-ev-shortlist');assert.equal(batch.plans.length,3);assert.equal(batch.noChargeCandidateCount,1);assert.equal(batch.evComparedSourceCount,2);assert.equal(batch.evArrivalCount,4);assert.equal(batch.evSessionCount,4);assert.equal(f.roads,2);assert.equal(f.sourceCalls,3);assert.deepEqual({input:f.input,prepared:f.prepared},before);
 assert.deepEqual(retainPreparedItineraries([],batch.plans,{now:f.clock}),batch.plans);assert.equal(batch.plans[0].snapshot.stops.length,0);assert.ok(batch.plans.slice(1).every(plan=>plan.energyDraft.stops[0].required&&plan.energyDraft.stops[0].offers[0].sourceMode==='ev-session'));assert.ok(batch.plans.slice(1).every(plan=>plan.energyDraft.stops[0].offers[0].from==='30'&&plan.energyDraft.stops[0].offers[0].evSource.purchaseMilliUnits===10000));
 assert.ok(f.starts.slice(1).every((value,index)=>value-f.starts[index]>=1000));
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});assert.ok(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:f.clock}));assert.equal(raw.recommendedPlanId,null);assert.equal(raw.completeComparable,false);
 for(const plan of batch.plans.slice(1)){const row=raw.plans.find(row=>row.candidateId===plan.id);assert.ok(row);assert.equal(row.actions[0].purchaseMilliUnits,10000);const applied=itineraryPlanForApply(plan,bound.assessment,batch.plans,{planId:row.planId,now:f.clock});assert.equal(applied.energyDraft.stops[0].offers[0].evSource.sessionToken,plan.energyDraft.stops[0].offers[0].evSource.sessionToken);}
});
test('bounded changing session durations keep the baseline and withhold every unconverged charging alternative',async t=>{
 const f=await evFixture(t,{duration:count=>count%3===1?10:count%3===2?20:30}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.plans.length,1);assert.equal(batch.unresolvedChargingCandidateCount,2);assert.equal(batch.rejectedChargingCandidateCount,0);assert.equal(batch.evArrivalCount,6);assert.equal(batch.evSessionCount,6);assert.equal(batch.evStabilizationIterations,6);assert.equal(batch.proposals.length,1);assert.ok(batch.exceptions.includes('charging-candidates-unresolved'));assert.equal(batch.plans[0].snapshot.stops.length,0);
});
test('private infeasible charging arrivals preserve original no-charge candidate without querying a session',async t=>{
 const f=await evFixture(t);f.input.current.energyDraft.initial='3';f.project(f.input.current);const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.plans.length,1);assert.equal(batch.rejectedChargingCandidateCount,2);assert.equal(batch.unresolvedChargingCandidateCount,0);assert.equal(batch.evSessionCount,0);assert.equal(f.arrivals,2);assert.equal(batch.plans[0].energyDraft.initial,'3');
});
test('held charging forecast/session host edits cancellation expiry and malformed answers revoke entire unpublished batch',async t=>{
 for(const stage of ['evArrival','sessionEstimates'])for(const reason of ['cancel','expiry','edit','malformed']){
  const f=await evFixture(t),controller=new AbortController(),original=f.deps[stage];
  await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal,[stage]:async request=>{const result=await original(request);if(reason==='cancel')controller.abort();if(reason==='expiry')f.clock=f.prepared.expiry;if(reason==='edit')f.input.current.energyDraft.initial='39';if(reason==='malformed')result.status='ready-but-unknown';return result;}}));
 }
});
test('real final restaurant detours change the forecast and every retained ticket belongs to its complete meal road',async t=>{
 const f=await evFixture(t,{meal:'suggest',roadSeconds:7200}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.plans.length,3);assert.ok(batch.mealQueryCount>0);assert.equal(batch.mealQueryCount,f.mealCalls.length);assert.ok(batch.mealQueryCount<=14);
 for(const plan of batch.plans.slice(1)){
  assert.equal(plan.snapshot.meals.meals.length,1);const charger=plan.energyDraft.stops.find(row=>row.offers.length),meal=plan.snapshot.meals.meals[0];assert.ok(plan.snapshot.stops.findIndex(row=>row.id===meal.stopId)<plan.snapshot.stops.findIndex(row=>row.id===charger.id));
  assert.equal(charger.offers[0].evSource.socStart,56);assert.equal(charger.offers[0].from,'28');assert.equal(charger.offers[0].quantity,'12');
  const forecast=f.forecasts.filter(row=>row.stopId===charger.id).at(-1);assert.equal(forecast.journey.energy.quoteToken,plan.snapshot.result.quoteToken);assert.deepEqual(forecast.journey.context.meals,plan.snapshot.meals);assert.equal(charger.offers[0].evSource.startTimeMinutes,(await f.api.evArrival(forecast)).startTimeMinutes);
 }
});
test('actual session time moves the later lunch search; generated meals are replaced until final clocks and road stabilize',async t=>{
 const f=await evFixture(t,{meal:'suggest',roadSeconds:900}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.plans.length,3);assert.equal(batch.evStabilizationIterations,6);assert.equal(batch.evArrivalCount,6);assert.equal(batch.evSessionCount,6);assert.equal(batch.plans[0].snapshot.meals.meals.length,0);
 for(const plan of batch.plans.slice(1)){
  assert.equal(plan.snapshot.meals.meals.length,1);assert.equal(plan.snapshot.stops.length,2);const charger=plan.energyDraft.stops.find(row=>row.offers.length),meal=plan.snapshot.meals.meals[0];assert.ok(plan.snapshot.stops.findIndex(row=>row.id===meal.stopId)>plan.snapshot.stops.findIndex(row=>row.id===charger.id));assert.equal(charger.offers[0].from,'34');assert.equal(charger.offers[0].evSource.purchaseMilliUnits,6000);assert.equal(charger.offers[0].evSource.startTimeMinutes,680);assert.equal(plan.schedule.stops.find(row=>row.stopId===charger.id).activitySeconds,2100);
  const forecasts=f.forecasts.filter(row=>row.stopId===charger.id);assert.equal(forecasts[0].journey.context.meals.meals.length,0);assert.equal(forecasts.at(-1).journey.context.meals.meals.length,1);assert.equal(forecasts.at(-1).journey.energy.quoteToken,plan.snapshot.result.quoteToken);
 }
});
test('separate meal-policy requests keep private group authority and Apply never manufactures a whole-batch winner',async t=>{
 const f=await evFixture(t,{meal:'suggest'}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),groups=easyJointComparisonGroups(batch,{now:f.clock});assert.equal(groups.length,2);assert.deepEqual(groups.map(group=>group.length),[1,2]);for(const group of groups)assert.deepEqual(retainPreparedItineraries([],group,{now:f.clock}),group);
 const raw=await Promise.all(groups.map(group=>f.api.itineraryComparison(itineraryComparisonRequest(group,{now:f.clock})))),bound=bindEasyJointAssessments(raw,batch,{now:f.clock});assert.equal(bound.assessment,null);assert.equal(bound.assessmentGroups.length,2);
 for(const group of bound.assessmentGroups){assert.ok(itineraryComparisonResponseCurrent(group.assessment,group.plans,{now:f.clock}));assert.equal(group.assessment.recommendedPlanId,null);for(const plan of group.plans){const row=group.assessment.plans.find(row=>row.candidateId===plan.id);assert.ok(row);const applied=itineraryPlanForApply(plan,group.assessment,group.plans,{planId:row.planId,now:f.clock});assert.deepEqual(applied.snapshot.stops,plan.snapshot.stops);}}
 assert.throws(()=>itineraryComparisonRequest(batch.plans,{now:f.clock}));
});
test('a discarded early session deadline narrows later tickets and every candidate without renewal',async t=>{
 const f=await evFixture(t,{priceObservedAt:(count,time)=>count===1?CLOCK-400000:time}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.expiry,CLOCK+200000);assert.ok(batch.plans.every(plan=>plan.expiry===CLOCK+200000));assert.ok(batch.plans.slice(1).every(plan=>Date.parse(plan.energyDraft.stops[0].offers[0].evSource.observedAt)>CLOCK));
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});assert.equal(bound.expiry,CLOCK+200000);assert.ok(Date.parse(raw.quoteExpiresAt)>bound.expiry);
});
test('fresh overnight hotel proposals pair baseline and charging branches while retaining private stay quotes and dated clocks',async t=>{
 for(const maxSessions of [1,2]){
 const stops=[2.22,2.52,2.82].map((x,index)=>({id:'original-break-'+index,point:point('Reserved break '+index,x),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null})),f=await evFixture(t,{totalRoadSeconds:8*3600,stops}),current=f.input.current;current.energyDraft.initial='45';current.energyDraft.minimum='2';f.project(current);if(maxSessions===2)f.prepared.evDeclaration.maxSessions=2;
 const anchors=f.api.stops({quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId,maxDailyDrivingHours:6,departureDate:current.settings.departureDate}).anchors.filter(row=>row.kind==='overnight-anchor');assert.equal(anchors.length,1);f.input.areas.anchors=anchors;
 f.prepared.guests={guestNationality:'FR',childAges:[]};f.prepared.stays=await prepareStaySources({current,areas:f.input.areas,...f.prepared.guests},{searchHotels:request=>f.api.hotelSearch(request),now:()=>f.clock});f.prepared.expiry=Math.min(f.prepared.expiry,f.prepared.stays.expiry);
 f.prepared.nightDepartures=anchors.map(anchor=>({anchorToken:anchor.anchorToken,nextDepartureTime:'10:30'}));f.prepared.nightDeclarations=anchors.map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:15,restMinutes:480,extraCost:'0'}));
 const route=f.deps.route;let routed=0;f.deps.route=async request=>{if(routed++===0)f.clock+=700;const result=await route(request);f.clock+=200;return result;};
 const before=clone({input:f.input,prepared:f.prepared}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.ok(f.starts.slice(1).every((value,index)=>value-f.starts[index]>=1000),'Hotel provider calls must remain spaced after delayed transport');assert.equal(batch.scope,'fresh-hotel-source-shortlist');assert.equal(batch.plans.length,3);assert.equal(batch.hotelCombinationCount,3);if(maxSessions===2)assert.deepEqual(batch.plans.map(plan=>plan.energyDraft.stops.filter(row=>row.offers.length).length),[0,1,2]);assert.equal(batch.noChargeCandidateCount,1);assert.equal(batch.evComparedSourceCount,2);assert.equal(batch.expiry,CLOCK+400000);assert.deepEqual({input:f.input,prepared:f.prepared},before);assert.deepEqual(retainPreparedItineraries([],batch.plans,{hotelRecords:f.prepared.stays.records,now:f.clock}),batch.plans);
 for(const plan of batch.plans){const stay=plan.snapshot.stops.find(row=>row.kind==='stay'),choice=batch.proposals.find(row=>row.planId===plan.id).hotelChoices[0];assert.ok(stay);assert.equal(choice.stopId,stay.id);assert.deepEqual(choice.point,stay.point);assert.ok(plan.stays.find(row=>row.stopId===stay.id).quote);assert.equal(plan.schedule.stops.find(row=>row.stopId===stay.id).nextDepartureLocal,'2026-10-04T10:30');assert.equal(plan.energyDraft.stops.find(row=>row.id===stay.id).rest,'480');}
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});assert.ok(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:f.clock}));assert.ok(raw.candidateContexts.every(row=>row.stayQuotes.length===1&&row.stayQuotes[0].status==='ready'));
 }
});
test('road pacing waits after completion so delayed transport cannot bunch provider requests below one second',async t=>{
 const f=await evFixture(t),route=f.deps.route;let calls=0;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,route:async request=>{if(calls++===0)f.clock+=700;const result=await route(request);f.clock+=200;return result;}});
 assert.equal(batch.routedCount,2);assert.equal(f.starts.length,2);assert.ok(f.starts[1]-f.starts[0]>=1000,'Provider receipts were only '+(f.starts[1]-f.starts[0])+'ms apart');
});

test('explicit two-session Easy option qualifies the entire long trip and applies both whole private sessions',async t=>{
 const f=await evFixture(t,{distanceProfile:request=>request.waypoints.length===0?[400000]:request.waypoints.length===1?[100000,300000]:[100000,150000,150000]});
 f.input.current.energyDraft.initial='30';f.input.current.energyDraft.minimum='5';f.input.current.energyDraft.reserve='5';f.project(f.input.current);f.prepared.evDeclaration.maxSessions=2;
 const before=clone({input:f.input,prepared:f.prepared}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.plans.length,3);assert.deepEqual(batch.plans.map(plan=>plan.energyDraft.stops.filter(row=>row.offers.length).length),[0,1,2]);assert.equal(batch.evForecastCallLimit,9);assert.equal(batch.evSessionCallLimit,9);assert.ok(batch.evArrivalCount<=9);assert.ok(batch.evSessionCount<=9);assert.equal(batch.globalOptimum,false);assert.ok(batch.exceptions.includes('up-to-two-generated-sessions'));assert.ok(batch.exceptions.includes('charging-order-shortlist-limited'));assert.ok(!batch.exceptions.includes('one-generated-session-only'));assert.deepEqual({input:f.input,prepared:f.prepared},before);
 assert.deepEqual(retainPreparedItineraries([],batch.plans,{now:f.clock}),batch.plans);
 const pair=batch.plans[2],rows=pair.energyDraft.stops.filter(row=>row.offers.length);assert.deepEqual(rows.map(row=>row.offers[0].from),['10','10']);assert.deepEqual(rows.map(row=>row.offers[0].quantity),['30','30']);assert.notEqual(rows[0].offers[0].evSource.stationId,rows[1].offers[0].evSource.stationId);
 const second=f.forecasts.filter(request=>request.stopId===rows[1].id).at(-1);assert.equal(second.priorPath.length,1);assert.equal(second.priorPath[0].stopId,rows[0].id);assert.equal(second.priorPath[0].offerId,rows[0].offers[0].id);assert.ok(Number.isFinite(Date.parse(second.priorPath[0].startInstant)));assert.equal(second.journey.energy.quoteToken,pair.snapshot.result.quoteToken);
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});assert.ok(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:f.clock}));assert.equal(raw.plans.length,1);assert.equal(raw.plans[0].candidateId,pair.id);assert.deepEqual(raw.plans[0].actions.map(action=>action.purchaseMilliUnits),[30000,30000]);assert.equal(raw.plans[0].knownSubtotalCents,3750);assert.equal(raw.plans[0].cashCostCents,null);assert.equal(raw.candidateContexts.find(row=>row.candidateId===pair.id).evSessions.length,2);assert.equal(raw.recommendedPlanId,null);
 const applied=itineraryPlanForApply(pair,bound.assessment,batch.plans,{planId:raw.plans[0].planId,now:f.clock});assert.deepEqual(applied.snapshot.stops,pair.snapshot.stops);assert.deepEqual(applied.energyDraft.stops,pair.energyDraft.stops);
 const saved=Object.getOwnPropertyDescriptor(globalThis,'HTMLElement');globalThis.HTMLElement=class{};
 const container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},replaceChildren(){}};let live=f.input.current,controller;
 try{controller=createItineraryComparison({container,getLanguage:()=> 'en',getCurrentPlan:()=>live,onApplyPlan:plan=>{live=clone(plan);return true;}});assert.equal(controller.applyAssessedPreparedPlan(pair,bound.assessment,batch.plans,{planId:raw.plans[0].planId}),true);assert.deepEqual(live.snapshot.stops,pair.snapshot.stops);assert.deepEqual(live.energyDraft.stops,pair.energyDraft.stops);assert.equal(live.appliedJourney.timingRows.filter(row=>row.purchaseSeconds>0).length,2);}finally{controller?.destroy();if(saved)Object.defineProperty(globalThis,'HTMLElement',saved);else delete globalThis.HTMLElement;}
});
test('two-session duration stabilization respects nine exact quote pairs and withholds unconverged chains',async t=>{
 const f=await evFixture(t,{duration:count=>10+count});f.prepared.evDeclaration.maxSessions=2;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(batch.plans.length,1);assert.equal(batch.unresolvedChargingCandidateCount,2);assert.equal(batch.evArrivalCount,9);assert.equal(batch.evSessionCount,9);assert.equal(batch.evStabilizationIterations,6);assert.ok(batch.routedCount<=15);assert.ok(batch.mealQueryCount<=14);assert.equal(batch.plans[0].snapshot.stops.length,0);assert.deepEqual(retainPreparedItineraries([],batch.plans,{now:f.clock}),batch.plans);
});
test('cancellation edit expiry and malformed second-session answers revoke the unpublished paired batch',async t=>{
 for(const reason of ['cancel','edit','expiry','malformed']){
  const f=await evFixture(t),controller=new AbortController();f.prepared.evDeclaration.maxSessions=2;let reached=false;
  await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal,sessionEstimates:async request=>{const result=await f.deps.sessionEstimates(request);if(f.forecasts.at(-1).priorPath?.some(row=>row.offerId!==null)){reached=true;if(reason==='cancel')controller.abort();if(reason==='edit')f.input.current.energyDraft.initial='39';if(reason==='expiry')f.clock=f.prepared.expiry;if(reason==='malformed')result.status='ready-but-invalid';}return result;}}));
  assert.equal(reached,true,'Must reach the second session before '+reason);
 }
});
test('actual committed stops plus two sessions exceeding capacity reject before any generated road forecast or quote',async t=>{
 const stops=[2.12,2.22,2.32,2.52,2.62,2.72,2.92].map((x,index)=>({id:'kept-break-'+index,point:point('Kept break '+index,x),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null})),f=await evFixture(t,{stops,meal:'suggest'});f.prepared.evDeclaration.maxSessions=2;
 await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,f.deps),/limit/);assert.equal(f.roads,0);assert.equal(f.arrivals,0);assert.equal(f.quotes,0);
});

test('two-session meal capacity uses the actual dated agenda instead of reserving two guessed meals',async t=>{
 const stops=[2.12,2.32,2.52,2.72,2.92].map((x,index)=>({id:'kept-break-'+index,point:point('Kept break '+index,x),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null})),f=await evFixture(t,{stops,meal:'suggest'});f.prepared.evDeclaration.maxSessions=2;
 const before=clone(f.input),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.ok(batch.plans.length);assert.equal(batch.mealCallLimit,42);assert.ok(batch.plans.every(plan=>plan.snapshot.stops.length<=8));
 for(const plan of batch.plans){assert.deepEqual(plan.snapshot.stops.filter(stop=>stop.id.startsWith('kept-break-')),before.current.snapshot.stops);assert.equal(plan.snapshot.meals.meals.length,1);assert.equal(plan.snapshot.meals.meals[0].intent.localDate,'2026-10-03');}
 assert.deepEqual(f.input,before);
});

test('all actual initial EV roads are admitted together before first meal discovery and final forecasting',async t=>{
 const f=await evFixture(t,{meal:'suggest',roadSeconds:7200}),admissions=[];
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,admitBranches:async request=>{admissions.push(clone(request));if(admissions.length===1){assert.equal(request.branches.length,3);assert.equal(new Set(request.branches.map(row=>row.quoteToken)).size,3);assert.equal(f.roads,2);assert.equal(f.mealCalls.length,0);assert.equal(f.arrivals,0);assert.equal(f.quotes,0);}return admissionReply(request,f.entries);},searchCorridor:async(request,options)=>{assert.ok(f.roads>=2);const admitted=admissions.at(-1).branches;assert.equal(admitted.length,1);assert.equal(admitted[0].quoteToken,request.quoteToken);assert.deepEqual(admitted[0].context,request.context);return f.deps.searchCorridor(request,options);}});
 assert.equal(batch.plans.length,3);assert.ok(admissions.length>=4);assert.equal(batch.mealQueryCount,f.mealCalls.length);
});
test('a revised EV meal seed is re-admitted before discovery and rejection spends no next-round source query',async t=>{
 const f=await evFixture(t,{meal:'suggest',roadSeconds:1200}),before=clone({input:f.input,prepared:f.prepared});let admissions=0,initialActivity=null,mealsAtDenial=null;
 await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,admitBranches:async request=>{admissions++;if(request.branches.length>1){assert.equal(request.branches.length,3);assert.equal(f.mealCalls.length,0);return admissionReply(request,f.entries);}const stop=request.branches[0].context.stops.find(row=>row.id.startsWith('easy-ev-')),activity=request.branches[0].context.schedule.stops.find(row=>row.stopId===stop?.id)?.activitySeconds;if(initialActivity===null)initialActivity=activity;else if(activity!==initialActivity){assert.ok(f.quotes>0);mealsAtDenial=f.mealCalls.length;throw new TypeError('limit');}return admissionReply(request,f.entries);}}),/limit/);
 assert.ok(admissions>=3);assert.ok(Number.isSafeInteger(mealsAtDenial));assert.equal(f.mealCalls.length,mealsAtDenial);assert.deepEqual({input:f.input,prepared:f.prepared},before);
});

// TEST ONLY admission envelope from the fixture's actual registered roads;
// it supplies no source observation or selected venue authority.
function admissionReply(request,entries){
 const branches=request.branches.map(raw=>{
  const entry=entries.get(raw.quoteToken),selected=entry.routes.find(row=>row.id===raw.routeId),agenda=assessMealAgenda(selected,raw.context.stops,raw.context.schedule,{departureDate:raw.context.departureDate,preferences:raw.context.mealPreferences}),windowIds=agenda.windows.filter(row=>row.mode==='suggest').map(row=>row.id);
  return {road:{quoteToken:raw.quoteToken,routeId:raw.routeId},context:clone(raw.context),radiusMeters:raw.radiusMeters,windowIds,areaCount:windowIds.reduce((sum,id)=>sum+deriveMealRoadAreas(selected,raw.context,id).areas.length,0),expiresAt:iso(entry.expiresAt)};
 }),areas=branches.reduce((sum,row)=>sum+row.areaCount,0),expiry=Math.min(...branches.map(row=>Date.parse(row.expiresAt)));
 return {status:'admitted',scope:'meal-composition-admission',branches,expiresAt:iso(expiry),counts:{areas,newAreas:areas,reusedAreas:0,physicalAttempts:Math.min(areas,branches.length)}};
}

test('source-only EV preflight cancellation, captured edits and original expiry stop discovery and forecasting',async t=>{
 for(const reason of ['cancel','edit','expiry']){
  const f=await evFixture(t,{meal:'suggest',roadSeconds:7200}),controller=new AbortController();let admissions=0;
  await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal,admitBranches:async request=>{admissions++;const reply=admissionReply(request,f.entries);if(reason==='cancel')controller.abort();if(reason==='edit')f.input.current.energyDraft.initial='39';if(reason==='expiry')f.clock=f.prepared.expiry;return reply;}}),new RegExp(reason==='cancel'?'cancelled':reason==='edit'?'changed':'expired'));
  assert.equal(admissions,1);assert.equal(f.roads,2);assert.equal(f.mealCalls.length,0);assert.equal(f.arrivals,0);assert.equal(f.quotes,0);
 }
});
