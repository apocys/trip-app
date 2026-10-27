import {qualifiedReviewEnergy} from '../server/planning-review-energy.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareEasyJointDrafts,bindEasyJointAssessment,easyJointComparisonGroups,bindEasyJointAssessments} from '../public/easy-joint-drafts.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {defaultMealPreferences,assessMealAgenda} from '../public/meal-agenda.mjs';
import {deriveMealRoadAreas} from '../public/meal-road-position.mjs';
import {prepareMealSources} from '../public/meal-source-preparation.mjs';
import {prepareEnergySources} from '../public/energy-source-preparation.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {FUEL_ENERGY_SOURCE} from '../public/fuel-energy.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {journeyRequestFromDraft,declaredJourneyActivity} from '../public/energy-plan-ui.mjs';
import {HOTEL_SOURCE,HOTEL_DETAILS_SOURCE,validateHotelQuery} from '../server/hotels.mjs';
import {prepareStaySources} from '../public/stay-source-preparation.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
import {retainFuelEnergyResults,fuelEnergyOptions,selectFuelEnergySource} from '../public/fuel-energy.mjs';
import {itineraryCollectedHotelOptions,itineraryComparisonRequest,itineraryComparisonResponseCurrent,itineraryPlanForApply,retainPreparedItineraries,createItineraryComparison} from '../public/itinerary-comparison-ui.mjs';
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
 const f=await mealFixture(t),before=clone(f.input),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(f.calls,3);assert.equal(batch.plans.length,3);assert.deepEqual(f.input,before);assert.equal(batch.windows.length,1);assert.equal(batch.windows[0].windowId,'2026-10-03:lunch');assert.equal(batch.windows[0].shortlistedCount,3);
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

// Actual private route, hotel and fuel registries; provider rows are TEST ONLY.
const distance=(a,b)=>Math.round(angle(vector(a),vector(b))*R),point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48.85]});
const blank=stop=>({id:stop.id,pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind});
function freshHotelRoad(request,at,number,hours){
 const points=[request.origin,...request.waypoints,request.destination],boundaries=[0,...points.map((p,i)=>p.label.includes('Hotel')?i:0).filter(Boolean),points.length-1];
 const legs=points.slice(1).map((p,i)=>{const segment=boundaries.findIndex((end,j)=>j>0&&i<end),count=segment>0?boundaries[segment]-boundaries[segment-1]:points.length-1;return {distanceMeters:distance(points[i].coordinates,p.coordinates),durationSeconds:Math.floor((boundaries.length>2?4:hours)*3600/count)};});
 const steps=legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}]);
 return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(at),...clone(request),routes:[{id:'road-'+number,distanceMeters:legs.reduce((s,r)=>s+r.distanceMeters,0),durationSeconds:legs.reduce((s,r)=>s+r.durationSeconds,0),legs,geometry:{type:'LineString',coordinates:points.map(p=>p.coordinates)},guidance:{status:'ready',steps}}]};
}
async function freshJointFixture(t,{mode='suggest',mandatory=false,nights=2}={}){
 let clock=CLOCK;t.mock.method(Date,'now',()=>clock);let wall=0,routeCalls=0,queryCalls=0;const entries=new Map(),starts=[],corridorStarts=[],corridorEnds=[],waits=[],requests=[],party={adults:2,children:0,rooms:1},hours=(nights+1)*4;
 const api=createLiveTripServices({env:{},now:()=>clock,hotels:{capabilities:()=>({configured:true}),query:async input=>{
  const q=validateHotelQuery(input,clock),day=Number(q.checkin.slice(-2))-3;
  return {...q,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,fetchedAt:iso(clock),hotels:[4,2,3,1].map(i=>({id:'hotel-'+day+'-'+i,name:'TEST ONLY Hotel '+day+'-'+i,address:i+' Hotel street',coordinates:[2.4+day*.25+i*.02,48.85],pointExpiresAt:iso(CLOCK+500000),phone:'+33123456789',sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'room-'+i,checkin:q.checkin,checkout:q.checkout,nights:q.nights,occupancies:clone(q.occupancies),occupancyConfirmed:true,sandbox:false,price:{currency:'EUR',totalCents:i*10000,retailTotalCents:i*10000,publicPriceCents:i*10000,providerPublicSubtotalCents:i*10000,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true}}]}))};
 }}});
 function register(request,number=0){const result=api.register(freshHotelRoad(request,clock,number,hours),request);entries.set(result.quoteToken,{request:clone(request),routes:clone(result.routes),result:clone(result),expiresAt:Date.parse(result.quoteExpiresAt)});return result;}
 const origin=point('Origin',2.3),destination=point('Destination',3.1),stops=mandatory?[{id:'mandatory',point:point('Confirmed checkpoint',2.65),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:'+33123456789',sourceUrl:'https://example.com/reservation'}]:[],result=register({origin,destination,waypoints:stops.map(row=>row.point)}),snapshot={historical:false,origin,destination,stops,selectedRouteId:result.routes[0].id,result,meals:emptyTripMeals()},schedule={version:1,timeZone:'Europe/Paris',departureTime:'10:30',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:20,nextDepartureLocal:null}))},settings={vehicle:{kind:'petrol'},party,departureDate:'2026-10-03',preferences:{foodPreferences:['vegan'],maxDailyDrivingHours:4,maxContinuousDrivingMinutes:120,totalBudgetCents:100000}},energyDraft={joint:false,capacity:'55',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'',priorDaily:'',minimumBreak:'',minimumOvernight:'',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:stops.map(blank)},current={mode:'roads-stays',snapshot,schedule,settings,energyDraft,sourceExpiry:CLOCK+900000,staySelections:{},expenses:{version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:null,parkingCents:200,otherCents:null},journey:{road:{quoteToken:result.quoteToken,routeId:snapshot.selectedRouteId},context:{departureDate:settings.departureDate,schedule,party,stops,totalBudgetCents:100000}}};
 delete current.mode;Object.assign(energyDraft,{joint:true,initial:'50',reserve:'1',consumption:'5',minimum:'1',timeValue:'10',priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480'});schedule.departureTime='10:45';
 for(const row of schedule.stops)row.activitySeconds=0;
 if(mandatory){
  const stop=stops[0],[lon,lat]=stop.point.coordinates;
  const data=api.registerFuel({status:'ready',searchMode:'coordinates',reportedPricesOnly:true,sourceUrl:FUEL_ENERGY_SOURCE,coordinates:[lon,lat],fetchedAt:iso(clock),fuel:'E10',stations:[{id:'retained-pump',address:'TEST ONLY Pump street',city:'Test city',fuel:'E10',sourceUrl:FUEL_ENERGY_SOURCE,freshness:'reported-within-24h',stockStatus:'unknown',observedAt:iso(clock),fetchedAt:iso(clock),priceMilliEurosPerLitre:1750,coordinates:{lon,lat}}]},{coordinates:[lon,lat]});
  const records=retainFuelEnergyResults([],data,{now:clock}),source=selectFuelEnergySource(fuelEnergyOptions(records,stop,'petrol',{now:clock})[0],stop,'petrol',{now:clock});
  Object.assign(energyDraft.stops[0],{pause:'0',required:true,offers:[{id:'retained-pump',quantity:'2',from:'',duration:'5',price:'',sourceMode:'reported',compatible:true,extraCost:'',fuelSource:source}]});schedule.stops[0].activitySeconds=300;current.fuelExpiry=data.fuelExpiresAt;
 }
 current.journey=journeyRequestFromDraft(snapshot,'petrol',stops,energyDraft,{...settings,schedule,stops},{now:clock});current.journey.energy.routeIds=[snapshot.selectedRouteId];
 const anchors=api.stops({quoteToken:result.quoteToken,routeId:snapshot.selectedRouteId,maxDailyDrivingHours:4,departureDate:settings.departureDate}).anchors.filter(row=>row.kind==='overnight-anchor'),areas={roadIdentity:liveHotelRoadContext(snapshot,{now:clock}).identity,expiry:CLOCK+900000,anchors},guests={guestNationality:'FR',childAges:[]};
 const stays=await prepareStaySources({current,areas,...guests},{searchHotels:query=>api.hotelSearch(query),now:()=>clock});assert.equal(stays.status,'ready');
 const prefs=defaultMealPreferences();prefs.lunch.mode=mode;prefs.dinner.mode='skip';prefs.minimumMinutes=45;
 const mealInput={snapshot,schedule,departureDate:settings.departureDate,mealPreferences:prefs,foodPreferences:settings.preferences.foodPreferences,meals:snapshot.meals,radiusMeters:2000};
 const provider=createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,init)=>{const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(init.body).get('data'));const lat=Number(match[1]),lon=Number(match[2]),identity=Math.round(lon*100000)*10;return Response.json({elements:[4,2,3,1].map(i=>({type:'node',id:identity+i,lat:lat+i*.00001,lon,tags:{amenity:'restaurant',name:'TEST ONLY Cafe '+i,'addr:street':'Restaurant street','addr:housenumber':String(i),phone:'+33123456789'}}))});}}),service=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken)}),corridor=createMealCorridorService({mealService:service,provider,now:()=>clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{clock+=ms;wall+=ms;}});
 const input={current,mealInput,areas,hotelRecords:[]},prepared={stays,energy:null,meals:null,guests,expiry:stays.expiry,nightDepartures:anchors.map((anchor,index)=>({anchorToken:anchor.anchorToken,nextDepartureTime:index===0?'10:45':'07:00'}))};
 prepared.nightDeclarations=anchors.map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:15,restMinutes:480,extraCost:''}));
 const deps={now:()=>clock,wait:async ms=>{waits.push(ms);clock+=ms;wall+=ms;},route:async request=>{starts.push(clock);requests.push(clone(request));return register(request,++routeCalls);},searchCorridor:async(request,options)=>{queryCalls++;corridorStarts.push(clock);const result=await corridor.search(request,options);corridorEnds.push(clock);return result;}};
 return {input,prepared,deps,api,entries,starts,corridorStarts,corridorEnds,waits,requests,get clock(){return clock;},set clock(value){clock=value;},get routeCalls(){return routeCalls;},get queryCalls(){return queryCalls;}};
}

test('fresh joint hotel quotes, declared stay activity and dated meals bind to actual retained fuel assessment',async t=>{
 const f=await freshJointFixture(t,{mandatory:true,nights:1}),before=clone({input:f.input,prepared:f.prepared});
 // Discovery was collected against the full joint profile; a conservative local
 // cap differs from the original road lifetime and must not rewrite that proof.
 f.prepared.expiry=CLOCK+400000;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.scope,'fresh-hotel-source-shortlist');assert.equal(batch.assessmentMode,'joint');assert.equal(batch.plans.length,3);assert.equal(f.routeCalls,6);assert.equal(f.queryCalls,6);
 assert.deepEqual(f.input,before.input);assert.deepEqual(f.prepared.stays,before.prepared.stays);assert.equal(batch.expiry,CLOCK+400000);
 for(const plan of batch.plans){
  assert.deepEqual(plan.energyDraft.stops.find(row=>row.id==='mandatory'),before.input.current.energyDraft.stops[0]);assert.deepEqual(plan.snapshot.stops.find(row=>row.id==='mandatory'),before.input.current.snapshot.stops[0]);
  const stay=plan.snapshot.stops.find(row=>row.kind==='stay'),draft=plan.energyDraft.stops.find(row=>row.id===stay.id),timing=plan.schedule.stops.find(row=>row.stopId===stay.id);
  assert.equal(draft.pause,'15');assert.equal(draft.rest,'480');assert.equal(draft.cost,'');assert.equal(timing.activitySeconds,900);assert.equal(timing.nextDepartureLocal,'2026-10-04T10:45');assert.equal(plan.stays.length,1);assert.ok(plan.stays[0].quote);
  assert.deepEqual(plan.snapshot.meals.meals.map(row=>row.intent.localDate),['2026-10-03','2026-10-04']);
 }
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});
 assert.ok(bound.assessment.plans.length>0);assert.ok(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:f.clock}));
 assert.ok(bound.assessment.candidateContexts.every(row=>row.stayQuotes.length===1&&row.stayQuotes[0].status==='ready'&&row.fuelPrices[0].priceMilliEurosPerLitre===1750));
 for(const row of bound.assessment.plans){assert.equal(row.constraintsComplete,true);assert.equal(row.cashCostCents,null);assert.equal(row.timingRows.filter(row=>row.mealTiming?.status==='fits').length,2);}
 const selected=bound.assessment.plans[0],plan=batch.plans.find(row=>row.id===selected.candidateId),applied=itineraryPlanForApply(plan,bound.assessment,batch.plans,{planId:selected.planId,now:f.clock});assert.ok(applied.appliedJourney);assert.equal(applied.energyDraft.stops.find(row=>row.id==='mandatory').offers[0].id,'retained-pump');
});
test('fresh joint declarations and original bound hotel quote changes fail before any provider',async t=>{
 for(const mutate of [f=>delete f.prepared.nightDeclarations,f=>f.prepared.nightDeclarations[0].activityMinutes='',f=>f.prepared.nightDeclarations[0].restMinutes=null,f=>f.prepared.stays.records[0].binding='forged',f=>f.prepared.stays.records[0].result.hotels[0].pointExpiresAt=iso(CLOCK)]){
  const f=await freshJointFixture(t,{nights:1,mode:'packed'});mutate(f);await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,f.deps));assert.equal(f.routeCalls,0);assert.equal(f.queryCalls,0);
 }
});
test('held fresh joint hotel roads revoke all work on cancellation, quote expiry and source-context edits',async t=>{
 for(const scenario of ['cancel','expire','edit']){
  const f=await freshJointFixture(t,{nights:1,mode:'packed'}),controller=new AbortController();let release,entered;const waiting=new Promise(resolve=>{entered=resolve;});const original=f.deps.route;
  const task=prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal,route:async request=>{entered();await new Promise(resolve=>{release=resolve;});return original(request);}});await waiting;
  if(scenario==='cancel')controller.abort();if(scenario==='expire')f.clock=CLOCK+500000;if(scenario==='edit')f.input.current.energyDraft.initial='49';release();await assert.rejects(task,new RegExp(scenario==='cancel'?'cancelled':scenario==='expire'?'expired':'changed'));assert.equal(f.routeCalls,1);assert.equal(f.queryCalls,0);
 }
});
test('two declared new nights preserve dated quotes and meals without inventing feasibility for an uninterrupted final day',async t=>{
 const f=await freshJointFixture(t,{nights:2});Object.assign(f.prepared.nightDeclarations[1],{activityMinutes:0,restMinutes:0,extraCost:'0'});
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(batch.plans.length,3);assert.equal(f.routeCalls,6);assert.equal(f.queryCalls,6);
 for(const plan of batch.plans){
  assert.deepEqual(plan.snapshot.meals.meals.map(row=>row.intent.localDate),['2026-10-03','2026-10-04']);
  const stays=plan.snapshot.stops.filter(row=>row.kind==='stay');assert.deepEqual(stays.map(row=>[row.checkin,row.checkout]),[['2026-10-03','2026-10-04'],['2026-10-04','2026-10-05']]);assert.equal(plan.stays.length,2);
  const second=plan.energyDraft.stops.find(row=>row.id===stays[1].id);assert.equal(second.pause,'0');assert.equal(second.rest,'0');assert.equal(second.cost,'0');assert.equal(plan.schedule.stops.find(row=>row.stopId===second.id).activitySeconds,0);
 }
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock}));assert.equal(raw.status,'no-feasible');assert.equal(raw.plans.length,0);assert.ok(raw.candidateContexts.every(row=>row.stayQuotes.length===2&&row.stayQuotes.every(quote=>quote.status==='ready')));
 assert.ok(bindEasyJointAssessment(raw,batch,{now:f.clock}));
});
test('fresh joint hotel authority cannot downgrade to unbound legacy records after vehicle edits',async t=>{
 for(const changed of [false,true]){
  const f=await freshJointFixture(t,{nights:1,mode:'packed'});delete f.prepared.stays.records[0].binding;
  if(changed){const current=f.input.current;current.energyDraft.initial='49';current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:f.clock});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];}
  await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,f.deps),/changed/);assert.equal(f.routeCalls,0);assert.equal(f.queryCalls,0);
 }
});

async function addFreshFuel(f){
 const current=f.input.current;current.energyDraft.initial='15';current.energyDraft.consumption='30';current.energyDraft.minimum='1';
 current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:f.clock});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];
 f.prepared.stays=await prepareStaySources({current,areas:f.input.areas,...f.prepared.guests},{searchHotels:q=>f.api.hotelSearch(q),now:()=>f.clock});
 const sourceInput={snapshot:current.snapshot,kind:'petrol',fuelGrade:'E10'};let queries=0;
 f.prepared.energy=await prepareEnergySources(sourceInput,{now:()=>f.clock,request:(_path,body)=>f.api.fuelCorridor(body,{queryFuel:async search=>({status:'ready',searchMode:'coordinates',coordinates:search.coordinates,radiusKm:10,reportedPricesOnly:true,sourceUrl:FUEL_ENERGY_SOURCE,fuel:'E10',fetchedAt:iso(f.clock),totalReportedMatches:1,truncated:false,stations:[{id:'fresh-pump-'+(++queries),address:'TEST ONLY Fuel street',city:'Test city',fuel:'E10',sourceUrl:FUEL_ENERGY_SOURCE,observedAt:iso(f.clock),fetchedAt:iso(f.clock),stockStatus:'unknown',priceMilliEurosPerLitre:1700+queries,coordinates:{lon:search.coordinates[0],lat:search.coordinates[1]}}]})})});
 f.input.sourceInput=sourceInput;f.prepared.fuelDeclaration={fuelGrade:'E10',compatible:true,serviceMinutes:7,breakMinutes:20,extraCost:''};f.prepared.expiry=Math.min(f.prepared.stays.expiry,f.prepared.energy.expiry);f.deps.planFuelPurchases=request=>f.api.fuelPurchasePlan(request);return f;
}
test('fresh joint hotel and fuel pairs finalize private purchases before complete assessment',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1,mode:'packed'})),before=clone({input:f.input,prepared:f.prepared}),privateReviews=new Map(),packets=[],batch=await prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,planFuelPurchases:async input=>{const result=await f.deps.planFuelPurchases(input);packets.push({path:'/api/fuel-purchase-plan',input:clone(input),result:clone(result),expiry:Date.parse(result.quoteExpiresAt)});return result;},onReviewBranch:(planId,proof)=>privateReviews.set(planId,proof)});assert.equal(privateReviews.size,3);for(const [id,proof]of privateReviews){assert.ok(batch.plans.some(plan=>plan.id===id));assert.equal(proof.kind,id===batch.plans[0].id?'none':'fuel');assert.deepEqual(proof.handle,{});}assert.equal(JSON.stringify(batch).includes('handle'),false);for(const plan of batch.plans){const candidate=itineraryComparisonRequest([plan],{now:f.clock}).candidates[0],proof=qualifiedReviewEnergy(candidate,packets,f.prepared,f.clock);assert.equal(proof.kind,plan.energyDraft.stops.some(row=>row.offers.length)?'fuel':'none');if(proof.kind==='fuel'){assert.throws(()=>qualifiedReviewEnergy(candidate,[],f.prepared,f.clock));const forged=clone(candidate);forged.journey.energy.stops.find(row=>row.energyOffers.length).energyOffers[0].purchaseMilliUnits++;assert.throws(()=>qualifiedReviewEnergy(forged,packets,f.prepared,f.clock));}}
 assert.equal(batch.qualifiedEnergyScope,'fresh-reported-fuel-shortlist');assert.equal(batch.fuelSourceCount,3);assert.equal(batch.plans.length,3);assert.equal(batch.routedCount,5);assert.equal(batch.mealQueryCount,0);
 assert.equal(batch.noRefillCandidateCount,1);assert.ok(batch.plans[0].energyDraft.stops.every(row=>row.offers.length===0));for(const plan of batch.plans.slice(1)){const energy=plan.energyDraft.stops.find(row=>row.offers.length);assert.ok(energy);assert.notEqual(energy.offers[0].quantity,'0.001');assert.equal(energy.cost,'');assert.equal(energy.offers[0].extraCost,'');assert.equal(plan.schedule.stops.find(row=>row.stopId===energy.id).activitySeconds,420);assert.equal(plan.schedule.stops.find(row=>row.stopId===energy.id).breakMinutes,20);assert.equal(plan.snapshot.stops.filter(row=>row.kind==='stay').length,1);}
 assert.deepEqual({input:f.input,prepared:f.prepared},before);const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock}));assert.ok(bindEasyJointAssessment(raw,batch,{now:f.clock}));
});

test('three fresh fuel alternatives search meals on their declared service roads and cap all hotel calls at nine',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1})),seen=[];let sized=0;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,searchCorridor:async(request,options)=>{seen.push(clone(request));return f.deps.searchCorridor(request,options);},planFuelPurchases:async request=>{sized++;return f.deps.planFuelPurchases(request);}});
 assert.equal(batch.routedCount,8);assert.equal(batch.mealQueryCount,6);assert.equal(batch.roadCallLimit,9);assert.equal(batch.mealCallLimit,18);assert.equal(f.routeCalls,8);assert.equal(sized,2);assert.equal(seen.length,6);assert.equal(batch.selectionPolicy,'balanced-hotel-and-stable-fuel-id-with-meal-distance-shortlist');
 assert.equal(batch.plans[0].snapshot.meals.meals.length,2);for(const plan of batch.plans.slice(1)){assert.equal(plan.snapshot.meals.meals.length,2);const offer=plan.energyDraft.stops.flatMap(row=>row.offers)[0],route=plan.snapshot.result.routes[0];const consumed=route.legs.reduce((sum,leg)=>sum+Math.ceil(leg.distanceMeters*30000/100000),0);assert.equal(Number(offer.quantity)*1000,1000+consumed-15000);assert.notEqual(offer.quantity,'0.001');}
 assert.ok(seen.every(request=>request.quoteToken!==f.input.current.snapshot.result.quoteToken));for(let i=1;i<f.starts.length;i++)assert.ok(f.starts[i]-f.starts[i-1]>=1000);for(let i=1;i<f.corridorStarts.length;i++)assert.ok(f.corridorStarts[i]-f.corridorEnds[i-1]>=2000);
});
test('source-only fresh refill alternatives preserve legacy scope and avoid hotel source queries',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1,mode:'packed'}));f.input.areas.anchors=[];f.prepared.stays=null;delete f.prepared.nightDeclarations;delete f.prepared.nightDepartures;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);assert.equal(batch.scope,'same-day-source-shortlist');assert.equal(batch.plans.length,3);assert.equal(batch.routedCount,2);assert.equal(batch.mealQueryCount,0);assert.equal(batch.plans[0].snapshot.stops.length,0);assert.ok(batch.plans.slice(1).every(plan=>plan.snapshot.stops.length===1&&plan.stays.length===0));
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock}));assert.ok(bindEasyJointAssessment(raw,batch,{now:f.clock}));
});
test('fresh fuel declaration, partial corridor and edited captured packet fail before any new road',async t=>{
 for(const mutate of [f=>f.prepared.fuelDeclaration.compatible=false,f=>f.prepared.energy.status='partial',f=>f.prepared.energy.results.eligibleStationIds.push('forged'),f=>f.input.sourceInput.fuelGrade='SP98']){
  const f=await addFreshFuel(await freshJointFixture(t,{nights:1,mode:'packed'}));mutate(f);await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,f.deps));assert.equal(f.routeCalls,0);assert.equal(f.queryCalls,0);
 }
});
test('transport purchase failures and late host edits revoke the whole balanced batch',async t=>{
 for(const reason of ['failed','edit','cancel']){
  const f=await addFreshFuel(await freshJointFixture(t,{nights:1,mode:'packed'})),controller=new AbortController();let calls=0;
  if(reason==='none'){f.input.current.energyDraft.initial='50';f.input.current.journey=journeyRequestFromDraft(f.input.current.snapshot,'petrol',f.input.current.snapshot.stops,f.input.current.energyDraft,{...f.input.current.settings,schedule:f.input.current.schedule,stops:f.input.current.snapshot.stops},{now:f.clock});f.input.current.journey.energy.routeIds=[f.input.current.snapshot.selectedRouteId];f.prepared.stays=await prepareStaySources({current:f.input.current,areas:f.input.areas,...f.prepared.guests},{searchHotels:q=>f.api.hotelSearch(q),now:()=>f.clock});}
  await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal,planFuelPurchases:async request=>{calls++;if(reason==='failed'&&calls===2)throw new TypeError('noFeasible');const raw=await f.deps.planFuelPurchases(request);if(reason==='edit')f.input.current.energyDraft.initial='9';if(reason==='cancel')controller.abort();return raw;}}));assert.equal(calls,reason==='failed'?2:1);
 }
});
test('fresh hotel plus fuel preserves a confirmed original stop and explicit zero fee',async t=>{
 const f=await freshJointFixture(t,{mandatory:true,nights:1,mode:'packed'}),current=f.input.current;current.energyDraft.stops[0].offers=[];current.energyDraft.stops[0].required=false;current.schedule.stops[0].activitySeconds=0;delete current.fuelExpiry;await addFreshFuel(f);f.prepared.fuelDeclaration.extraCost='0';
 const original=clone(current.snapshot.stops[0]),draft=clone(current.energyDraft.stops[0]),schedule=clone(current.schedule.stops[0]),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 for(const plan of batch.plans){assert.deepEqual(plan.snapshot.stops.find(row=>row.id===original.id),original);assert.deepEqual(plan.energyDraft.stops.find(row=>row.id===original.id),draft);assert.deepEqual(plan.schedule.stops.find(row=>row.stopId===original.id),schedule);const added=plan.energyDraft.stops.find(row=>row.offers.length);if(added){assert.equal(added.offers[0].extraCost,'0');assert.equal(added.cost,'');}}
});

async function enoughFreshFuel(f){
 f.input.current.energyDraft.initial='50';
 const c=f.input.current;c.journey=journeyRequestFromDraft(c.snapshot,'petrol',c.snapshot.stops,c.energyDraft,{...c.settings,schedule:c.schedule,stops:c.snapshot.stops},{now:f.clock});c.journey.energy.routeIds=[c.snapshot.selectedRouteId];
 f.prepared.stays=await prepareStaySources({current:c,areas:f.input.areas,...f.prepared.guests},{searchHotels:q=>f.api.hotelSearch(q),now:()=>f.clock});return f;
}
test('fresh fuel flow keeps a genuine no-refill hotel road when positive pump purchases are unnecessary',async t=>{
 const f=await enoughFreshFuel(await addFreshFuel(await freshJointFixture(t,{nights:1}))),before=clone({input:f.input,prepared:f.prepared});
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.noRefillCandidateCount,1);assert.equal(batch.rejectedRefillCandidateCount,2);assert.equal(batch.plans.length,1);assert.equal(batch.proposalCount,1);assert.equal(batch.fuelComparedSourceCount,0);
 const plan=batch.plans[0];assert.ok(plan.energyDraft.stops.every(row=>row.offers.length===0));assert.equal(plan.snapshot.stops.filter(row=>row.kind==='stay').length,1);assert.equal(plan.snapshot.meals.meals.length,2);assert.ok(batch.proposals.every(row=>row.planId===plan.id));assert.ok(batch.windows.every(row=>row.planId===plan.id));assert.ok(!batch.exceptions.includes('positive-purchase-required'));
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});
 const selected=bound.assessment.plans.find(row=>row.candidateId===plan.id);assert.ok(selected,JSON.stringify(raw));assert.ok(selected.actions.every(row=>row.purchaseMilliUnits===0));
 const applied=itineraryPlanForApply(plan,bound.assessment,batch.plans,{planId:selected.planId,now:f.clock});assert.ok(applied.energyDraft.stops.every(row=>row.offers.length===0));assert.deepEqual(applied.snapshot.stops,plan.snapshot.stops);assert.deepEqual({input:f.input,prepared:f.prepared},before);
});
test('a single hotel source still provides no-refill and privately sized refill variants',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1,mode:'packed'}));
 for(const record of f.prepared.stays.records)record.result.hotels=record.result.hotels.slice(0,1);
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.plans.length,3);assert.equal(new Set(batch.plans.map(row=>row.id)).size,3);assert.equal(batch.hotelCombinationCount,1);assert.equal(batch.noRefillCandidateCount,1);assert.equal(batch.fuelComparedSourceCount,2);
 assert.equal(new Set(batch.plans.map(row=>row.snapshot.stops.find(stop=>stop.kind==='stay').point.label)).size,1);
 assert.ok(batch.plans[0].energyDraft.stops.every(row=>row.offers.length===0));assert.ok(batch.plans.slice(1).every(row=>row.energyDraft.stops.some(stop=>stop.offers.length===1)));
 assert.ok(batch.routedCount<=9);assert.ok(batch.mealQueryCount<=6);
});
test('a false private no-feasible response cannot exclude a genuinely feasible positive purchase',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1,mode:'packed'}));
 await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,planFuelPurchases:async()=>({status:'unavailable',reason:'no-feasible-split',payableQuote:false,fullProductReady:false})}),/unavailable/);
});

test('malformed and search-limited pump replies remain atomic even when the no-refill road exists',async t=>{
 for(const response of [{status:'unavailable',reason:'no-feasible-split',payableQuote:false,fullProductReady:false,forged:true},{status:'unavailable',reason:'search-limit',payableQuote:false,fullProductReady:false}]){
  const f=await enoughFreshFuel(await addFreshFuel(await freshJointFixture(t,{nights:1,mode:'packed'})));
  await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,planFuelPurchases:async()=>clone(response)}),/unavailable|searchLimit/);
 }
});

test('different meal obligations retain genuine separate assessments and group-local Apply authority',async t=>{
 const f=await mealFixture(t),mealBatch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 const packed=clone(f.input);packed.mealInput.mealPreferences.lunch.mode='packed';
 const base=await prepareEasyJointDrafts(packed,{...f.prepared,meals:null},f.deps);
 const drafts={...mealBatch,plans:[base.plans[0],...mealBatch.plans.slice(0,2)]};
 const groups=easyJointComparisonGroups(drafts,{now:f.clockNow()});assert.deepEqual(groups.map(group=>group.length),[1,2]);
 assert.throws(()=>itineraryComparisonRequest(drafts.plans,{now:f.clockNow()}),/mismatch/);
 const raw=[];for(const group of groups)raw.push(await f.assess(group));
 const bound=bindEasyJointAssessments(raw,drafts,{now:f.clockNow()});assert.equal(bound.assessment,null);assert.equal(bound.assessmentGroups.length,2);
 assert.equal(bound.expiry,Math.min(...bound.assessmentGroups.map(group=>group.expiry)));assert.ok(Object.isFrozen(bound.assessmentGroups));
 for(const [index,group]of bound.assessmentGroups.entries()){
  assert.equal(itineraryComparisonResponseCurrent(group.assessment,group.plans,{now:f.clockNow()}),true);
  assert.equal(Date.parse(group.assessment.quoteExpiresAt),bound.expiry);
  assert.equal(group.assessment.candidateContexts.every(context=>(context.meals?.meals.length??0)===(index===0?0:1)),true);
  const plan=group.plans[0],row=group.assessment.plans.find(row=>row.candidateId===plan.id&&row.constraintsComplete);assert.ok(row);
  const applied=itineraryPlanForApply(plan,group.assessment,group.plans,{planId:row.planId,now:f.clockNow()});assert.ok(applied.appliedJourney);
  assert.throws(()=>itineraryPlanForApply(plan,bound.assessmentGroups[1-index].assessment,bound.assessmentGroups[1-index].plans,{planId:row.planId,now:f.clockNow()}));
 }
 assert.throws(()=>bindEasyJointAssessments(raw.toReversed(),drafts,{now:f.clockNow()}));
 assert.throws(()=>bindEasyJointAssessments(raw.slice(0,1),drafts,{now:f.clockNow()}));
 const expired=clone(raw);expired[1].quoteExpiresAt=iso(f.clockNow());assert.throws(()=>bindEasyJointAssessments(expired,drafts,{now:f.clockNow()}));
 const changed=clone(drafts);changed.plans[1].journey.energy.vehicle.initialMilliUnits++;assert.throws(()=>easyJointComparisonGroups(changed,{now:f.clockNow()}),/changed/);
 assert.throws(()=>easyJointComparisonGroups({...drafts,comparisonGroups:groups.toReversed().map(group=>group.map(plan=>plan.id))},{now:f.clockNow()}),/changed/);
});

test('three dated lunches with two new private stays receive full joint assessment and controller Apply',async t=>{
 const f=await freshJointFixture(t);f.prepared.nightDepartures[1].nextDepartureTime='10:45';const before=clone({input:f.input,prepared:f.prepared}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps);
 assert.equal(batch.plans.length,3);assert.equal(batch.mealQueryCount,9);assert.equal(batch.mealCallLimit,18);assert.equal(batch.mealWindowLimit,6);assert.deepEqual({input:f.input,prepared:f.prepared},before);assert.deepEqual(retainPreparedItineraries([],batch.plans,{hotelRecords:f.prepared.stays.records,now:f.clock}),batch.plans);
 for(const plan of batch.plans){assert.equal(plan.snapshot.stops.length,5);assert.deepEqual(plan.snapshot.meals.meals.map(row=>row.intent.localDate),['2026-10-03','2026-10-04','2026-10-05']);}
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:f.clock})),bound=bindEasyJointAssessment(raw,batch,{now:f.clock});assert.equal(raw.plans.length,3);assert.ok(raw.plans.every(row=>row.constraintsComplete&&row.timingRows.filter(timing=>timing.mealTiming).length===3));assert.ok(raw.candidateContexts.every(row=>row.stayQuotes.length===2&&row.stayQuotes.every(stay=>stay.status==='ready')));assert.equal(raw.recommendedPlanId,null);
 const saved=Object.getOwnPropertyDescriptor(globalThis,'HTMLElement');globalThis.HTMLElement=class{};const container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},replaceChildren(){}};let live=f.input.current,controller;
 try{controller=createItineraryComparison({container,getLanguage:()=> 'en',getCurrentPlan:()=>live,onApplyPlan:plan=>{live=clone(plan);return true;}});for(const record of f.prepared.stays.records)controller.setHotelQuotes(record.result,record.query);const plan=batch.plans[0],row=raw.plans.find(row=>row.candidateId===plan.id);assert.equal(controller.applyAssessedPreparedPlan(plan,bound.assessment,batch.plans,{planId:row.planId}),true);assert.deepEqual(live.snapshot.stops,plan.snapshot.stops);assert.equal(live.snapshot.meals.meals.length,3);assert.equal(live.appliedJourney.timingRows.filter(row=>row.mealTiming).length,3);}finally{controller?.destroy();if(saved)Object.defineProperty(globalThis,'HTMLElement',saved);else delete globalThis.HTMLElement;}
});

test('fresh source-only fuel meal stabilization dispatches the supplied complete batch',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1}));f.input.areas.anchors=[];f.prepared.stays=null;delete f.prepared.nightDeclarations;delete f.prepared.nightDepartures;let batchCalls=0,corridorCalls=0;
 await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,searchBatch:async request=>{batchCalls++;assert.deepEqual(Object.keys(request).sort(),['quoteToken','routeId','context','meals','radiusMeters'].sort());assert.equal(Object.hasOwn(request,'windowIds'),false);throw Object.assign(new Error('TEST ONLY batch reached'),{code:'PLANNING_OPERATION'});},searchCorridor:async()=>{corridorCalls++;throw new Error('legacy corridor must not run');}}),/TEST ONLY batch reached/);assert.equal(batchCalls,1);assert.equal(corridorCalls,0);
});

test('source-only fuel gathers both real refill roads before any meal discovery or final purchase sizing',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1}));f.input.areas.anchors=[];f.prepared.stays=null;delete f.prepared.nightDeclarations;delete f.prepared.nightDepartures;let meals=0,sized=0,admissions=0;
 const batch=await prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,admitBranches:async request=>{admissions++;if(admissions===1){assert.equal(request.branches.length,3);assert.equal(new Set(request.branches.map(row=>row.quoteToken)).size,3);assert.equal(f.routeCalls,2);assert.equal(meals,0);assert.equal(sized,0);}return admissionReply(request,f.entries);},searchCorridor:async(request,options)=>{meals++;assert.ok(f.routeCalls>=2);return f.deps.searchCorridor(request,options);},planFuelPurchases:async request=>{sized++;assert.ok(meals>0);return f.deps.planFuelPurchases(request);}});
 assert.equal(batch.plans.length,3);assert.equal(sized,2);assert.equal(admissions,4);assert.equal(meals,batch.mealQueryCount);
});
test('source-only fuel admission denial keeps all original declarations and spends no meal or purchase query',async t=>{
 const f=await addFreshFuel(await freshJointFixture(t,{nights:1}));f.input.areas.anchors=[];f.prepared.stays=null;delete f.prepared.nightDeclarations;delete f.prepared.nightDepartures;const before=clone({input:f.input,prepared:f.prepared});let sized=0,admissions=0;
 await assert.rejects(prepareEasyJointDrafts(f.input,f.prepared,{...f.deps,admitBranches:async request=>{admissions++;assert.equal(request.branches.length,3);throw new TypeError('limit');},planFuelPurchases:async()=>{sized++;}}),/limit/);
 assert.equal(admissions,1);assert.equal(f.routeCalls,2);assert.equal(f.queryCalls,0);assert.equal(sized,0);assert.deepEqual({input:f.input,prepared:f.prepared},before);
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

// A18: exact joint range/activity clocks remain distinct from label presentation.
import {EV_ENERGY_SOURCE} from '../public/ev-energy.mjs';
import {tripDecisionFacts,tripDecisionDeltas,tripDecisionStopNames} from '../public/trip-source-preparation-ui.mjs';
test('decision cards preserve qualified petrol/EV purchases and destination clocks from actual private assessment',async t=>{
 for(const kind of ['petrol','ev']){
  const f=fixture(t,{kind,source:true}),batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),{result}=await f.privateFixture.assess(batch.plans[0]),bound=bindEasyJointAssessment(result,batch,{now:f.clock}),row=bound.assessment.plans.find(value=>value.actions.some(action=>action.offerId==='selected'));
  const plan=batch.plans[0],input={plan,assessment:bound.assessment,plans:batch.plans,row,now:f.clock},facts=tripDecisionFacts(input),applied=itineraryPlanForApply(plan,bound.assessment,batch.plans,{planId:row.planId,now:f.clock});
  assert.ok(facts);assert.ok(facts.unknownCategories.includes('tolls')&&facts.unknownCategories.includes('parking')&&facts.unknownCategories.includes('meals'),'Actual excluded whole-trip categories stay unpriced');assert.equal(facts.arrival,applied.appliedJourney.destinationInstant);assert.equal(facts.elapsedSeconds,applied.appliedJourney.elapsedSeconds);assert.ok(facts.stops.some(stop=>stop.kind==='energy'&&stop.symbol===(kind==='ev'?'bolt':'fuel')));
  assert.equal(tripDecisionFacts({...input,row:null}),null);assert.ok(tripDecisionStopNames(plan,[],[],null,f.clock).some(stop=>stop.kind==='energy'),'Names remain visible before choosing a purchase variant without promoting its price or arrival');assert.equal(tripDecisionFacts({...input,row:{...row,destinationInstant:'2026-10-03T09:00:00.000Z'}}),null);assert.equal(tripDecisionFacts({...input,now:batch.expiry}),null);assert.deepEqual(tripDecisionDeltas(facts,facts,true),{cashCents:null,timeSeconds:null});
 }
});
async function actualEvDecisionPair(t,{ledger=false,change=null}={}){
 t.mock.method(Date,'now',()=>CLOCK);
 const first=selectedItineraryFixture({kind:'ev',source:true}),second=selectedItineraryFixture({kind:'ev',source:true});
 if(change==='tariff')second.draft.stops[0].offers[1].evSource={...second.draft.stops[0].offers[1].evSource,tariffId:'22222222-3333-4444-8555-666666666666'};
 if(change==='station')second.draft.stops[0].offers[1].evSource={...second.draft.stops[0].offers[1].evSource,stationId:'charger-two'};
 if(change==='ticket')second.draft.stops[0].offers[1].evSource={...second.draft.stops[0].offers[1].evSource,sessionToken:'x'.repeat(32)};
 if(change==='offer')second.draft.stops[0].offers[1].id='selected-other';
 if(change==='stop'){second.stops[0].id='meal-break-other';second.draft.stops[0].id='meal-break-other';second.schedule.stops[0].stopId='meal-break-other';}
 second.draft.stops[0].cost='0.10';
 if(ledger)for(const value of [first,second])value.current.expenses={version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:0,parkingCents:0,otherCents:0};
 const plans=[clone(first.capture()),clone(second.capture())];plans.forEach((plan,index)=>plan.id='decision-ev-'+index);
 const service=createItineraryComparisonService({now:()=>CLOCK,getRouteEntry:()=>first.entry,resolveEvSession:input=>({status:'ready',vehicleId:input.vehicleId,tariffId:input.tariffId,plug:input.plug,powerKw:input.powerKw,purchaseMilliUnits:2000,durationSeconds:600,socStart:40,socEnd:60,startTimeMinutes:540,sessionCents:100,observedAt:iso(CLOCK),quoteExpiresAt:iso(CLOCK+300000),source:{url:EV_ENERGY_SOURCE}})});
 const assessment=await service.compare(itineraryComparisonRequest(plans,{now:CLOCK})),rows=plans.map(plan=>assessment.plans.find(row=>row.candidateId===plan.id&&row.actions.some(action=>action.offerId===plan.energyDraft.stops[0].offers[1].id)));
 assert.ok(rows.every(Boolean));assert.ok(rows.every(row=>Boolean(row.cashBreakdown)===ledger));const facts=plans.map((plan,index)=>tripDecisionFacts({plan,assessment,plans,row:rows[index],now:CLOCK}));assert.ok(facts.every(Boolean),'actual private issuer and Apply authority must validate without forged fact edits');return {plans,rows,facts,delta:tripDecisionDeltas(facts[1],facts[0],true)};
}
test('actual matching EV source and unknown obligations preserve the ten-cent known-cost difference in both cash schemas',async t=>{
 for(const ledger of [false,true]){const value=await actualEvDecisionPair(t,{ledger});assert.equal(value.delta.cashCents,10);assert.equal(value.facts[0].cashCoverage,value.facts[1].cashCoverage);assert.equal(value.rows[1].knownSubtotalCents-value.rows[0].knownSubtotalCents,10);assert.deepEqual(tripDecisionDeltas(value.facts[1],value.facts[0],false),{cashCents:null,timeSeconds:null});}
});
test('actual distinct EV tariff unknowns suppress the ten-cent cash difference in both cash schemas',async t=>{
 for(const ledger of [false,true]){const value=await actualEvDecisionPair(t,{ledger,change:'tariff'});assert.equal(value.delta.cashCents,null,'different actual tariff obligation must not become cash-comparable');assert.notEqual(value.facts[0].cashCoverage,value.facts[1].cashCoverage);assert.equal(value.rows[1].knownSubtotalCents-value.rows[0].knownSubtotalCents,10);}
});
test('actual unknown EV station, source ticket, stop and selected offer identities cannot collapse in either cash schema',async t=>{
 for(const ledger of [false,true])for(const change of ['station','ticket','offer','stop']){const value=await actualEvDecisionPair(t,{ledger,change});assert.equal(value.delta.cashCents,null,`${ledger}:${change} must retain exact unknown source/offer identity`);assert.notEqual(value.facts[0].cashCoverage,value.facts[1].cashCoverage);}
});

test('fresh qualified joint Apply refreshes an inactive tool after input without a presentation render',async t=>{
 const f=fixture(t,{source:true,single:true}),saved=Object.getOwnPropertyDescriptor(globalThis,'HTMLElement');globalThis.HTMLElement=class{};
 f.input.current.fuelExpiry=f.privateFixture.current.fuelExpiry;
 const container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},replaceChildren(){}};let applied=null,controller;
 try{
  controller=createItineraryComparison({container,getLanguage:()=> 'en',getCurrentPlan:()=>f.input.current,onApplyPlan:plan=>{applied=plan;return true;}});
  f.input.current.energyDraft.initial='6';f.input.current.journey=journeyRequestFromDraft(f.input.current.snapshot,'petrol',f.input.current.snapshot.stops,f.input.current.energyDraft,{...f.input.current.settings,schedule:f.input.current.schedule,stops:f.input.current.snapshot.stops},{now:f.clock});f.input.current.journey.energy.routeIds=[f.input.current.snapshot.selectedRouteId];
  controller.revokeContext();controller.syncAfterInput();
  const batch=await prepareEasyJointDrafts(f.input,f.prepared,f.deps),{result}=await f.privateFixture.assess(batch.plans[0]),bound=bindEasyJointAssessment(result,batch,{now:f.clock}),selected=bound.assessment.plans.find(row=>row.actions.some(action=>action.offerId==='selected'));
  assert.ok(selected);assert.equal(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:f.clock}),true);
  assert.equal(controller.applyAssessedPreparedPlan(batch.plans[0],bound.assessment,batch.plans,{planId:selected.planId}),true,'a fresh independently reviewed draft must not depend on an inactive panel render');assert.ok(applied?.appliedJourney);assert.equal(applied.energyDraft.initial,'6');
  applied=null;f.input.current.energyDraft.initial='7';f.input.current.journey=journeyRequestFromDraft(f.input.current.snapshot,'petrol',f.input.current.snapshot.stops,f.input.current.energyDraft,{...f.input.current.settings,schedule:f.input.current.schedule,stops:f.input.current.snapshot.stops},{now:f.clock});f.input.current.journey.energy.routeIds=[f.input.current.snapshot.selectedRouteId];controller.revokeContext();controller.syncAfterInput();assert.equal(controller.applyAssessedPreparedPlan(batch.plans[0],bound.assessment,batch.plans,{planId:selected.planId}),false,'an actual changed global energy assumption still rejects the old draft');assert.equal(applied,null);
  f.input.current.energyDraft.initial='6';f.input.current.journey=journeyRequestFromDraft(f.input.current.snapshot,'petrol',f.input.current.snapshot.stops,f.input.current.energyDraft,{...f.input.current.settings,schedule:f.input.current.schedule,stops:f.input.current.snapshot.stops},{now:f.clock});f.input.current.journey.energy.routeIds=[f.input.current.snapshot.selectedRouteId];f.input.current.fuelExpiry=f.clock;controller.revokeContext();controller.syncAfterInput();assert.equal(controller.applyAssessedPreparedPlan(batch.plans[0],bound.assessment,batch.plans,{planId:selected.planId}),false,'an expired current qualified source still rejects the draft');assert.equal(applied,null);
 }finally{controller?.destroy();if(saved)Object.defineProperty(globalThis,'HTMLElement',saved);else delete globalThis.HTMLElement;}
});
