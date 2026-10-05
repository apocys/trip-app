import test from 'node:test';
import assert from 'node:assert/strict';
import {addStayDining,normalizeTripMeals,emptyTripMeals,stayDiningTiming,tripMealPolicy,tripPhysicalVisitCount,tripMealsForStorage} from '../public/trip-meals.mjs';
import {assessStayDining} from '../shared/stay-dining.mjs';
import {optimizeJourneyItinerary} from '../shared/journey-itinerary.mjs';
const hotel={id:'hotel',kind:'stay',point:{label:'Reviewed hotel address',coordinates:[2.3,48.8]},reservation:'planned',checkin:'2026-10-03',checkout:'2026-10-04',phone:null,sourceUrl:null,party:null};
const event=(meal='lunch')=>({id:'dining-'+meal,point:{label:'Listed restaurant address',coordinates:[2.301,48.8]},intent:{meal,localDate:'2026-10-03',timeZone:'Europe/Paris',start:meal==='lunch'?'12:00':'19:00',end:meal==='lunch'?'14:00':'21:00',minimumMinutes:30},mealStartLocal:meal==='lunch'?'2026-10-03T12:40':'2026-10-03T19:00',outboundMinutes:10,returnMinutes:10,accessBasis:'traveller-reviewed-walk',source:{areaToken:'a'.repeat(32),venueId:'osm-node-501',providerIdentity:'["node",501]'}});
const reviewed=()=>addStayDining(emptyTripMeals(),[hotel],'hotel',{restStartLocal:'2026-10-03T20:00',restMinutes:480,events:[event(),event('dinner')]});
const assess=(overrides={})=>assessStayDining({...stayDiningTiming(reviewed().stayDining[0]),readyInstant:'2026-10-03T10:30:00.000Z',nextDepartureInstant:'2026-10-04T06:00:00.000Z',restSeconds:28800,...overrides});
test('two distinct dining obligations share the exact hotel while car stops remain unchanged',()=>{
 const before=structuredClone(hotel),meals=reviewed();assert.equal(meals.version,2);assert.equal(meals.stayDining[0].events.length,2);assert.deepEqual(hotel,before);assert.equal(tripPhysicalVisitCount(meals,[hotel]),3);assert.equal(tripMealPolicy(meals,[hotel]).length,2);
 const r=assess();assert.equal(r.status,'fits');assert.deepEqual(r.rest,{startInstant:'2026-10-03T18:00:00.000Z',endInstant:'2026-10-04T02:00:00.000Z',seconds:28800,uninterrupted:true,userAssumption:true});assert.equal(r.events[0].outboundStartInstant,'2026-10-03T10:30:00.000Z');assert.equal(r.events[1].returnEndInstant,'2026-10-03T17:40:00.000Z');assert.ok(r.events.every(row=>row.availability==='unknown'&&row.accessBasis==='traveller-reviewed-walk'));
});
test('source identity, reviewed access and exact host/date binding fail closed',()=>{
 for(const mutate of [v=>delete v.stayDining[0].events[0].outboundMinutes,v=>v.stayDining[0].events[0].accessBasis='car',v=>v.stayDining[0].events[0].source.areaToken='invented',v=>v.stayDining[0].events[1].id=v.stayDining[0].events[0].id,v=>v.stayDining[0].hostPoint.label='Other hotel',v=>v.stayDining[0].checkout='2026-10-05',v=>v.stayDining[0].events[0].outboundMinutes=-1]){const value=reviewed();mutate(value);assert.throws(()=>normalizeTripMeals(value,[hotel]));}
 const changed=structuredClone(hotel);changed.point.coordinates[0]+=.001;assert.throws(()=>normalizeTripMeals(reviewed(),[changed]));
});
test('meal/access/service and retained contiguous rest cannot overlap',()=>{
 assert.deepEqual(assess({readyInstant:'2026-10-03T10:31:00.000Z'}).issues,['stay-dining-outside-stay']);
 assert.deepEqual(assess({nextDepartureInstant:'2026-10-03T17:39:00.000Z'}).issues,['stay-dining-outside-stay']);
 assert.deepEqual(assess({restStartInstant:'2026-10-03T16:00:00.000Z'}).issues,['overnight-rest-dining-conflict']);
 const projection=stayDiningTiming(reviewed().stayDining[0]);projection.events[0].startInstant='2026-10-03T12:00:00.000Z';projection.events[0].endInstant='2026-10-03T12:30:00.000Z';assert.deepEqual(assess(projection).issues,['meal-outside-window']);
 projection.events[1]={...projection.events[0],id:'other'};assert.deepEqual(assess(projection).issues,['meal-outside-window']);
 const fragmented=stayDiningTiming(reviewed().stayDining[0]);fragmented.restStartInstant='2026-10-03T10:40:00.000Z';assert.deepEqual(assess(fragmented).issues,['overnight-rest-dining-conflict']);
});
test('ninth off-site dining visit is rejected even though car route has only three stops',()=>{
 const extra=[1,2].map(n=>({...structuredClone(hotel),id:'stay-'+n,point:{label:'Hotel '+n,coordinates:[2.3+n/100,48.8]}}));
 const value=reviewed();value.stayDining[0].events.push(...['a','b','c','d'].map(id=>({...event(),id})));assert.throws(()=>normalizeTripMeals(value,[hotel,...extra]),/eight physical/);
});
test('ambiguous and nonexistent local dining/rest clocks never choose a DST offset',()=>{
 for(const [day,clock]of [['2026-10-25','02:30'],['2026-03-29','02:30']]){const stop={...hotel,checkin:day,checkout:new Date(Date.parse(day)+86400000).toISOString().slice(0,10)},row=event();row.intent.localDate=day;row.mealStartLocal=day+'T'+clock;assert.throws(()=>addStayDining(emptyTripMeals(),[stop],'hotel',{restStartLocal:day+'T20:00',restMinutes:480,events:[row]}));}
});
const window={status:'not-required',earliestInstant:null,latestInstant:null,allowWait:false};
function kernel(kind='petrol'){
 const energy={version:1,vehicle:{kind,capacityMilliUnits:10000,initialMilliUnits:5000,reserveMilliUnits:1000,consumptionMilliUnitsPer100Km:1000},candidates:[{id:'road',legs:[{distanceMeters:1000,durationSeconds:14400},{distanceMeters:1000,durationSeconds:14400}],stops:[{id:'hotel',elapsedSeconds:1800,costs:[],energyRequired:false,energyOffers:[]}],routeCosts:[]}],terminal:{minimumMilliUnits:1000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:null}};
 return {version:1,energy,timing:{departureInstant:'2026-10-03T06:00:00.000Z',timeZone:'Europe/Paris',initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,rules:{maxContinuousDrivingSeconds:14400,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},stops:[{stopId:'hotel',kind:'stay',restSeconds:28800,nextDepartureInstant:'2026-10-04T06:00:00.000Z',arrivalWindow:window,checkin:hotel.checkin,checkout:hotel.checkout,bookingPartyMatches:true,stayDining:stayDiningTiming(reviewed().stayDining[0])}],destinationWindow:window}};
}
test('joint petrol and EV kernel retains dated dining/rest with the genuine car prefix unchanged',()=>{
 for(const kind of ['petrol','ev']){const input=kernel(kind),before=structuredClone(input),r=optimizeJourneyItinerary(input);assert.equal(r.status,'ready');assert.equal(r.plans[0].timingRows[0].stayDining.status,'fits');assert.equal(r.plans[0].timingRows[0].departureInstant,'2026-10-04T06:00:00.000Z');assert.equal(r.plans[0].terminalMilliUnits,4980);assert.equal(r.plans[0].finalDailyDrivingSeconds,14400);assert.deepEqual(input,before);assert.equal(r.plans[0].timingRows[0].waitingSeconds,35400);}
});
test('joint kernel rejects a changed actual route arrival and a rest conflict before publication',()=>{
 let value=kernel();value.energy.candidates[0].legs[0].durationSeconds=15000;value.timing.rules.maxContinuousDrivingSeconds=20000;assert.ok(optimizeJourneyItinerary(value).constraintIssues.includes('stay-dining-outside-stay'));
 value=kernel();value.timing.stops[0].stayDining.restStartInstant='2026-10-03T16:00:00.000Z';assert.ok(optimizeJourneyItinerary(value).constraintIssues.includes('overnight-rest-dining-conflict'));
});

test('saved declarations retain both dining venues and clocks but remove every live area capability',()=>{
 const live=reviewed(),saved=tripMealsForStorage(live,[hotel]);assert.ok(saved.stayDining[0].events.every(event=>event.source.areaToken===null));assert.deepEqual(saved.stayDining[0].events.map(row=>[row.id,row.point,row.mealStartLocal]),live.stayDining[0].events.map(row=>[row.id,row.point,row.mealStartLocal]));assert.deepEqual(normalizeTripMeals(saved,[hotel]),saved);assert.ok(live.stayDining[0].events.every(event=>event.source.areaToken!==null));
});
