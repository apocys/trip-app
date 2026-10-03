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
import {HOTEL_SOURCE,HOTEL_DETAILS_SOURCE,validateHotelQuery} from '../server/hotels.mjs';
import {prepareStaySources} from '../public/stay-source-preparation.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
import {retainFuelEnergyResults,fuelEnergyOptions,selectFuelEnergySource} from '../public/fuel-energy.mjs';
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
 return {input,prepared,deps,api,starts,corridorStarts,corridorEnds,waits,requests,get clock(){return clock;},set clock(value){clock=value;},get routeCalls(){return routeCalls;},get queryCalls(){return queryCalls;}};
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
