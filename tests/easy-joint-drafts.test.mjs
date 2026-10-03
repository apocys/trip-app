import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareEasyJointDrafts,bindEasyJointAssessment} from '../public/easy-joint-drafts.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {prepareMealSources} from '../public/meal-source-preparation.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {FUEL_ENERGY_SOURCE} from '../public/fuel-energy.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {journeyRequestFromDraft,declaredJourneyActivity} from '../public/energy-plan-ui.mjs';
import {HOTEL_SOURCE} from '../server/hotels.mjs';
import {itineraryCollectedHotelOptions,itineraryComparisonRequest,itineraryComparisonResponseCurrent,itineraryPlanForApply} from '../public/itinerary-comparison-ui.mjs';
const clone=structuredClone,iso=value=>new Date(value).toISOString();
function fixture(t,options={}){
 let clock=CLOCK;t.mock.method(Date,'now',()=>clock);const privateFixture=selectedItineraryFixture(options),current=clone(privateFixture.capture());
 current.snapshot.historical=false;current.sourceExpiry=current.expiry;current.staySelections={};current.snapshot.meals=emptyTripMeals();current.settings.preferences.foodPreferences=[];
 const activity=declaredJourneyActivity(current.energyDraft,current.snapshot.stops);current.schedule.stops.forEach(row=>{row.activitySeconds=activity.find(value=>value.stopId===row.stopId).seconds;});
 // Multiple finite offers leave presentation activity unknown. The fixture
 // supplies its actual chosen single service duration only in single-offer runs.
 if(options.single!==false){current.energyDraft.stops.forEach(row=>{if(row.offers.length)row.offers=[row.offers.at(-1)];});current.schedule.stops.forEach(row=>{row.activitySeconds=declaredJourneyActivity(current.energyDraft,current.snapshot.stops).find(value=>value.stopId===row.stopId).seconds;});}

 current.journey=journeyRequestFromDraft(current.snapshot,current.settings.vehicle.kind,current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:clock});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];
 const mealPreferences=defaultMealPreferences();mealPreferences.lunch.mode='packed';mealPreferences.dinner.mode='packed';
 const mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences,foodPreferences:[],meals:current.snapshot.meals,radiusMeters:1000};
 const input={current,mealInput,areas:{roadIdentity:liveHotelRoadContext(current.snapshot,{now:clock}).identity,expiry:current.expiry,anchors:[]},hotelRecords:[]},prepared={stays:null,energy:null,meals:null,guests:null,expiry:current.expiry};
 return {input,prepared,privateFixture,deps:{now:()=>clock},get clock(){return clock;},set clock(value){clock=value;}};
}
test('retained required petrol and modeled EV transactions survive joint Easy composition and actual private assessment',async t=>{
 for(const kind of ['petrol','ev']){
  const f=fixture(t,{kind,source:true}),before=clone(f.input),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
  assert.equal(batch.assessmentMode,'joint');assert.equal(batch.qualifiedEnergyScope,'retained-selected-offers');assert.equal(batch.scope,'same-day-source-shortlist');assert.equal(batch.plans.length,1);assert.equal(batch.plans[0].mode,undefined);assert.equal(batch.plans[0].energyDraft.joint,true);assert.deepEqual(f.input,before);assert.deepEqual(batch.plans[0].energyDraft,before.current.energyDraft);assert.ok(Object.isFrozen(batch.plans[0].journey));
  const {result}=await f.privateFixture.assess(batch.plans[0]),bound=bindEasyJointAssessment(result,batch,{now:f.clock});
  assert.equal(bound.assessment.plans.length,1);assert.ok(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:f.clock}));
  const selected=bound.assessment.plans.find(row=>row.actions.some(action=>action.offerId==='selected'));
  const applied=itineraryPlanForApply(batch.plans[0],bound.assessment,batch.plans,{planId:selected.planId,now:f.clock});assert.equal(applied.energyDraft.stops[0].offers.length,1);assert.equal(applied.energyDraft.stops[0].offers[0].id,'selected');assert.ok(applied.appliedJourney);
  assert.equal(itineraryComparisonRequest(batch.plans,{now:f.clock}).mode,undefined);
 }
});
test('fully dated confirmed overnight stays and declared rest remain intact',async t=>{
 const f=fixture(t,{overnight:true}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(batch.scope,'scheduled-trip-source-shortlist');assert.deepEqual(batch.plans[0].snapshot.stops,f.input.current.snapshot.stops);assert.deepEqual(batch.plans[0].energyDraft,f.input.current.energyDraft);assert.deepEqual(batch.plans[0].stays,[{stopId:'confirmed-stay',quote:null}]);const {result}=await f.privateFixture.assess(batch.plans[0]);assert.ok(bindEasyJointAssessment(result,batch,{now:f.clock}));
});
test('unknown fees and whole-trip budget remain unknown rather than inferred cash',async t=>{
 const f=fixture(t,{source:true,single:true});f.input.current.energyDraft.stops[0].cost='';f.input.current.energyDraft.stops[0].offers[0].extraCost='';f.input.current.settings.preferences.totalBudgetCents=20000;
 f.input.current.journey=journeyRequestFromDraft(f.input.current.snapshot,'petrol',f.input.current.snapshot.stops,f.input.current.energyDraft,{...f.input.current.settings,schedule:f.input.current.schedule,stops:f.input.current.snapshot.stops},{now:f.clock});f.input.current.journey.energy.routeIds=[f.input.current.snapshot.selectedRouteId];
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),{result}=await f.privateFixture.assess(batch.plans[0]),bound=bindEasyJointAssessment(result,batch,{now:f.clock});assert.equal(bound.assessment.completeComparable,false);assert.equal(bound.assessment.recommendedPlanId,null);assert.equal(bound.assessment.budget.status,'unverified');assert.equal(bound.assessment.plans[0].cashCostCents,null);assert.equal(batch.plans[0].journey.energy.stops[0].costs[0].cents,null);
});
test('discovery pools constrain deadlines without promoting directory stations',async t=>{
 const f=fixture(t,{source:true});f.prepared.energy={status:'ready',expiry:CLOCK+120000,results:[{stations:[{id:'not-qualified',price:0}]}]};f.prepared.expiry=CLOCK+120000;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(batch.expiry,CLOCK+120000);assert.deepEqual(batch.plans[0].snapshot.stops,f.input.current.snapshot.stops);assert.deepEqual(batch.plans[0].energyDraft,f.input.current.energyDraft);
 const {result}=await f.privateFixture.assess(batch.plans[0]);assert.ok(Date.parse(result.quoteExpiresAt)>batch.expiry);const bound=bindEasyJointAssessment(result,batch,{now:f.clock});assert.equal(bound.expiry,batch.expiry);assert.equal(bound.assessment.quoteExpiresAt,iso(batch.expiry));
});
test('malformed, expired or mismatched original joint declarations fail before route',async t=>{
 const mutations=[f=>{f.input.current.mode='roads-stays';},f=>{f.input.current.energyDraft.joint=false;},f=>{f.input.current.energyDraft.initial='';},f=>{f.input.current.journey.energy.vehicle.initialMilliUnits++;},f=>{f.input.current.energyDraft.stops[0].offers[0].compatible=false;},f=>{f.input.current.energyDraft.stops[0].offers[0].fuelSource.priceMilliEurosPerLitre=0;},f=>{f.input.current.energyDraft.stops[0].offers[0].fuelSource.expiresAt=CLOCK;},f=>{f.input.current.schedule.stops[0].breakMinutes=null;},f=>{f.input.areas.anchors=[{checkin:'2026-10-03',checkout:'2026-10-04'}];}];
 for(const mutate of mutations){const f=fixture(t,{source:true});mutate(f);let routes=0;await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,route:async()=>{routes++;}}));assert.equal(routes,0);}
});
test('cancelled, offline host and changed input never publish a batch',async t=>{
 const f=fixture(t,{source:true}),controller=new AbortController();controller.abort();await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal}),/cancelled/);await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,isCurrent:()=>false}),/changed/);
 let checks=0;await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,isCurrent:()=>{if(++checks===3)f.input.current.energyDraft.initial='7';return true;}}),/changed/);
});
test('joint binder cannot renew expired sources or launder a malicious issuer deadline',async t=>{
 const f=fixture(t,{source:true}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),{result}=await f.privateFixture.assess(batch.plans[0]);
 for(const mutate of [raw=>{raw.quoteExpiresAt=iso(CLOCK+365*86400000);},raw=>{raw.quoteExpiresAt=iso(CLOCK);},raw=>{raw.quoteExpiresAt=null;},raw=>{raw.candidateContexts[0].fuelPrices[0].quoteExpiresAt=iso(CLOCK);},raw=>{raw.plans[0].elapsedSeconds=-1;}]){const raw=clone(result);mutate(raw);assert.throws(()=>bindEasyJointAssessment(raw,batch,{now:f.clock}));}
 assert.throws(()=>bindEasyJointAssessment(result,batch,{now:batch.expiry}),/expired|unavailable/);assert.throws(()=>bindEasyJointAssessment(result,{...batch,scope:'global-optimum'},{now:f.clock}));
});

async function mealFixture(t){
 const f=fixture(t,{source:true,single:true}),current=f.input.current;current.schedule.departureTime='11:00';
 const route=current.snapshot.result.routes[0],points=[current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination];
 route.guidance={status:'ready',steps:route.legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}])};
 current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:f.clock});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];
 f.input.areas.roadIdentity=liveHotelRoadContext(current.snapshot,{now:f.clock}).identity;f.input.mealInput.mealPreferences.lunch.mode='suggest';f.input.mealInput.mealPreferences.minimumMinutes=45;
 const entry={request:{origin:current.snapshot.origin,destination:current.snapshot.destination,waypoints:current.snapshot.stops.map(stop=>stop.point)},routes:current.snapshot.result.routes,result:current.snapshot.result,expiresAt:CLOCK+900000},entries=new Map([[current.snapshot.result.quoteToken,entry]]);let wall=0,calls=0;
 const provider=createRestaurantProvider({env:{},lanes:{},now:()=>f.clock,fetchImpl:async(_url,init)=>{const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(init.body).get('data'));return Response.json({elements:[1,2,3].map(id=>({type:'node',id,lat:Number(match[1])+id*.00001,lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY Cafe '+id,'addr:street':'Meal street','addr:housenumber':String(id)}}))});}});
 const service=createMealRoadSearchService({provider,now:()=>f.clock,getRouteEntry:input=>entries.get(input.quoteToken)}),corridor=createMealCorridorService({mealService:service,provider,now:()=>f.clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{f.clock+=ms;wall+=ms;}});
 f.prepared.meals=await prepareMealSources(f.input.mealInput,{searchCorridor:(request,options)=>corridor.search(request,options),now:()=>f.clock});
 f.deps.wait=async ms=>{f.clock+=ms;wall+=ms;};
 f.deps.route=async request=>{
  const result=clone(current.snapshot.result),all=[request.origin,...request.waypoints,request.destination],legs=all.slice(1).map(()=>({distanceMeters:Math.floor(200000/(all.length-1)),durationSeconds:Math.floor(7200/(all.length-1))}));
  Object.assign(result,clone(request),{quoteToken:String(++calls).padStart(32,'n'),fetchedAt:iso(f.clock),quoteExpiresAt:iso(f.clock+900000),routes:[{id:'final-'+calls,distanceMeters:legs.reduce((sum,row)=>sum+row.distanceMeters,0),durationSeconds:legs.reduce((sum,row)=>sum+row.durationSeconds,0),legs,geometry:{type:'LineString',coordinates:all.map(point=>point.coordinates)},guidance:{status:'ready',steps:legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[all[index].coordinates,all[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[all[index+1].coordinates,all[index+1].coordinates]},maneuver:{type:'arrive'}}])}}]});
  entries.set(result.quoteToken,{request:clone(request),routes:clone(result.routes),result:clone(result),expiresAt:f.clock+900000});return result;
 };
 const assess=createItineraryComparisonService({now:()=>f.clock,getRouteEntry:input=>entries.get(input.quoteToken),resolveFuelPrice:input=>({status:'ready',stationId:input.stationId,fuel:input.fuel,point:clone(current.snapshot.stops[0].point),priceMilliEurosPerLitre:1750,observedAt:iso(CLOCK),fetchedAt:iso(CLOCK),quoteExpiresAt:iso(CLOCK+300000),source:{url:FUEL_ENERGY_SOURCE}})});
 return {...f,input:f.input,prepared:f.prepared,deps:f.deps,clockNow:()=>f.clock,get calls(){return calls;},setClock:value=>{f.clock=value;},assess:plans=>assess.compare(itineraryComparisonRequest(plans,{now:f.clock}))};
}
test('fresh source restaurants reroute all three joint alternatives while retaining qualified fuel and exact full meal clocks',async t=>{
 const f=await mealFixture(t),before=clone(f.input),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(f.calls,3);assert.equal(batch.plans.length,3);assert.deepEqual(f.input,before);
 for(const plan of batch.plans){assert.equal(plan.snapshot.stops.length,2);assert.equal(plan.snapshot.meals.meals.length,1);assert.deepEqual(plan.energyDraft.stops.find(row=>row.id==='meal-break'),before.current.energyDraft.stops[0]);const added=plan.energyDraft.stops.find(row=>row.id!=='meal-break');assert.equal(added.cost,'');assert.equal(added.required,false);assert.deepEqual(added.offers,[]);assert.equal(plan.schedule.stops.find(row=>row.stopId===added.id).breakMinutes,45);}
 const raw=await f.assess(batch.plans),bound=bindEasyJointAssessment(raw,batch,{now:f.clockNow()});assert.ok(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:f.clockNow()}));assert.ok(bound.assessment.plans.length>0);for(const row of bound.assessment.plans){assert.equal(row.constraintsComplete,true);const meal=row.timingRows.find(value=>value.mealTiming);assert.equal(Date.parse(meal.mealTiming.endInstant)-Date.parse(meal.mealTiming.startInstant),2700000);assert.equal(row.cashCostCents,null);}
});
test('held restaurant route cancellation, original ticket expiry and host edits revoke the entire joint batch',async t=>{
 for(const scenario of ['cancel','expire','edit']){
  const f=await mealFixture(t),controller=new AbortController();let release,entered;const waiting=new Promise(resolve=>{entered=resolve;});const original=f.deps.route;
  const task=prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal,route:async request=>{entered();await new Promise(resolve=>{release=resolve;});return original(request);}});await waiting;
  if(scenario==='cancel')controller.abort();if(scenario==='expire')f.setClock(CLOCK+300000);if(scenario==='edit')f.input.current.energyDraft.initial='7';release();await assert.rejects(task,new RegExp(scenario==='cancel'?'cancelled':scenario==='expire'?'expired':'changed'));assert.equal(f.calls,1);
 }
});

test('mixed fitting and incomplete meal response rows fail closed without filtering an invented winner',async t=>{
 const f=await mealFixture(t),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),raw=await f.assess(batch.plans);assert.ok(raw.plans.length>0);
 // Keep a genuine fitting row beside a deliberately nonfitting provider-clock
 // row; the unchanged validator must reject the whole unfiltered response.
 const altered=clone(raw),fitting=altered.plans.find(row=>row.timingRows?.some(value=>value.mealTiming));assert.ok(fitting);const bad=clone(fitting);bad.planId+='-bad';const meal=bad.timingRows.find(row=>row.mealTiming);meal.mealTiming.startInstant=iso(Date.parse(meal.mealTiming.startInstant)+7200000);altered.plans.push(bad);assert.throws(()=>bindEasyJointAssessment(altered,batch,{now:f.clockNow()}));
});
test('client display pump-price changes cannot spoof private source pricing',async t=>{
 const f=fixture(t,{source:true,single:true}),current=f.input.current;current.energyDraft.stops[0].offers[0].fuelSource.priceMilliEurosPerLitre=9999;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),{result}=await f.privateFixture.assess(batch.plans[0]),bound=bindEasyJointAssessment(result,batch,{now:f.clock});assert.equal(bound.assessment.candidateContexts[0].fuelPrices[0].priceMilliEurosPerLitre,1750);
});

test('selected ordinary hotel ticket and original point deadline survive scheduled joint composition',async t=>{
 const f=fixture(t,{overnight:true}),current=f.input.current,stay=current.snapshot.stops[0],record={expiry:CLOCK+250000,query:{checkin:stay.checkin,checkout:stay.checkout,adults:2,rooms:1,children:[],guestNationality:'FR'},result:{status:'ready',environment:'production',sandbox:false,quoteToken:'h'.repeat(32),fetchedAt:iso(CLOCK),quoteExpiresAt:iso(CLOCK+250000),hotels:[{id:'hotel',name:'TEST ONLY Reserved hotel',coordinates:clone(stay.point.coordinates),pointExpiresAt:iso(CLOCK+120000),sandbox:false,offers:[{id:'room',checkin:stay.checkin,checkout:stay.checkout,occupancyConfirmed:true,sandbox:false}]}]}};
 f.input.hotelRecords=[record];const option=itineraryCollectedHotelOptions([record],current.snapshot.stops,{now:f.clock})[0];current.staySelections={};current.stays=[{stopId:stay.id,quote:clone(option.quote)}];delete current.staySelections;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(batch.expiry,CLOCK+120000);assert.deepEqual(batch.plans[0].stays,current.stays);assert.deepEqual(batch.plans[0].snapshot.stops,current.snapshot.stops);
 const service=createItineraryComparisonService({now:()=>f.clock,getRouteEntry:()=>f.privateFixture.entry,resolveStayQuote:selection=>({status:'ready',hotelId:selection.hotelId,offerId:selection.offerId,priceCents:10000,currency:'EUR',fetchedAt:iso(CLOCK),quoteExpiresAt:iso(CLOCK+250000),source:{url:HOTEL_SOURCE}})}),raw=await service.compare(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});assert.equal(bound.expiry,CLOCK+120000);assert.equal(bound.assessment.candidateContexts[0].stayQuotes[0].priceCents,10000);
 record.result.hotels[0].pointExpiresAt=iso(CLOCK);await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,f.deps));
});
test('declared arrival waiting remains in the privately selected timetable without changing canonical pause or rest',async t=>{
 const f=fixture(t,{source:true,single:true}),current=f.input.current;current.energyDraft.stops[0].window={required:true,earliest:'2026-10-03T10:00',latest:'2026-10-03T12:00',allowWait:true,open:true};
 current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:f.clock});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),{result}=await f.privateFixture.assess(batch.plans[0]),bound=bindEasyJointAssessment(result,batch,{now:f.clock});assert.deepEqual(batch.plans[0].energyDraft,current.energyDraft);const row=bound.assessment.plans[0];assert.equal(row.timingRows[0].waitingSeconds,3600);const applied=itineraryPlanForApply(batch.plans[0],bound.assessment,batch.plans,{planId:row.planId,now:f.clock});assert.equal(applied.appliedJourney.timingRows[0].waitingSeconds,3600);assert.equal(applied.schedule.stops[0].breakMinutes,15);
});
test('unresolved multiple or optional purchase activity is never replaced by ordinary timetable zero',async t=>{
 for(const change of [current=>{delete current.schedule.stops[0].activitySeconds;},current=>{current.schedule.stops[0].activitySeconds=0;},current=>{current.energyDraft.stops[0].required=false;},current=>{current.energyDraft.stops[0].offers.push({...clone(current.energyDraft.stops[0].offers[0]),id:'second'});}]){
  const f=fixture(t,{source:true,single:true}),current=f.input.current;change(current);current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:f.clock});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];let calls=0;
  await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,route:async()=>{calls++;}}),/timing-needed/);assert.equal(calls,0);
 }
});
