import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareEasyHotelDrafts} from '../public/easy-hotel-drafts.mjs';
import {prepareStaySources} from '../public/stay-source-preparation.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {itineraryComparisonRequest,itineraryComparisonResponseCurrent,retainPreparedItineraries,createItineraryComparison} from '../public/itinerary-comparison-ui.mjs';
import {bindEasyTripAssessment} from '../public/easy-trip-drafts.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../server/hotels.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
const CLOCK=Date.parse('2026-10-03T08:00:00Z'),clone=structuredClone,iso=value=>new Date(value).toISOString();
const distance=(a,b)=>Math.round(angle(vector(a),vector(b))*R),point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48.85]});
const blank=stop=>({id:stop.id,pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind});
function road(request,at,number,hours,dayHours=null){
 const points=[request.origin,...request.waypoints,request.destination],boundaries=[0,...points.flatMap((p,i)=>p.label.includes('Hotel')?[i]:[]),points.length-1],legs=points.slice(1).map((p,i)=>{const segment=boundaries.findIndex((end,j)=>j>0&&i<end),count=segment>0?boundaries[segment]-boundaries[segment-1]:points.length-1;return {distanceMeters:distance(points[i].coordinates,p.coordinates),durationSeconds:Math.floor((dayHours&&boundaries.length>2?dayHours:hours)*3600/(dayHours?count:points.length-1))};});
 const steps=legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}]);
 return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(at),...clone(request),routes:[{id:'road-'+number,distanceMeters:legs.reduce((s,r)=>s+r.distanceMeters,0),durationSeconds:legs.reduce((s,r)=>s+r.durationSeconds,0),legs,geometry:{type:'LineString',coordinates:points.map(p=>p.coordinates)},guidance:{status:'ready',steps}}]};
}
async function fixture({mode='suggest',mandatory=false,nights=2,dayHours=4,hotelOptions=[4,2,3,1],hotelTruncated=false,emptyRestaurants=false}={}){
 let clock=CLOCK,wall=0,routeCalls=0,queryCalls=0;const entries=new Map(),starts=[],corridorStarts=[],corridorEnds=[],waits=[],requests=[],party={adults:2,children:0,rooms:1},hours=(nights+1)*dayHours,providerLanes={},providerQueries=[];
 const api=createLiveTripServices({env:{},now:()=>clock,hotels:{capabilities:()=>({configured:true}),query:async input=>{
  const q=validateHotelQuery(input,clock),day=Number(q.checkin.slice(-2))-3;
  return {...q,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,fetchedAt:iso(clock),hotels:hotelOptions.map(i=>({id:'hotel-'+day+'-'+i,name:'TEST ONLY Hotel '+day+'-'+i,address:i+' Hotel street',coordinates:[2.4+day*.25+i*.02,48.85],pointExpiresAt:iso(CLOCK+500000),phone:'+33123456789',sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'room-'+i,checkin:q.checkin,checkout:q.checkout,nights:q.nights,occupancies:clone(q.occupancies),occupancyConfirmed:true,sandbox:false,price:{currency:'EUR',totalCents:i*10000,retailTotalCents:i*10000,publicPriceCents:i*10000,providerPublicSubtotalCents:i*10000,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true}}]}))};
 }}});
 function register(request,number=0){const result=api.register(road(request,clock,number,hours,dayHours===4?null:dayHours),request);entries.set(result.quoteToken,{request:clone(request),routes:clone(result.routes),result:clone(result),expiresAt:Date.parse(result.quoteExpiresAt)});return result;}
 const origin=point('Origin',2.3),destination=point('Destination',3.1),stops=mandatory?[{id:'mandatory',point:point('Confirmed checkpoint',2.65),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:'+33123456789',sourceUrl:'https://example.com/reservation'}]:[],result=register({origin,destination,waypoints:stops.map(row=>row.point)}),snapshot={historical:false,origin,destination,stops,selectedRouteId:result.routes[0].id,result,meals:emptyTripMeals()},schedule={version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:20,nextDepartureLocal:null}))},settings={vehicle:{kind:'petrol'},party,departureDate:'2026-10-03',preferences:{foodPreferences:['vegan'],maxDailyDrivingHours:dayHours,maxContinuousDrivingMinutes:120,totalBudgetCents:100000}},energyDraft={joint:false,capacity:'55',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'',priorDaily:'',minimumBreak:'',minimumOvernight:'',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:stops.map(blank)},current={mode:'roads-stays',snapshot,schedule,settings,energyDraft,sourceExpiry:CLOCK+900000,staySelections:{},expenses:{version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:null,parkingCents:200,otherCents:null},journey:{road:{quoteToken:result.quoteToken,routeId:snapshot.selectedRouteId},context:{departureDate:settings.departureDate,schedule,party,stops,totalBudgetCents:100000}}};
 const anchors=api.stops({quoteToken:result.quoteToken,routeId:snapshot.selectedRouteId,maxDailyDrivingHours:dayHours,departureDate:settings.departureDate}).anchors.filter(row=>row.kind==='overnight-anchor'),areas={roadIdentity:liveHotelRoadContext(snapshot,{now:clock}).identity,expiry:CLOCK+900000,anchors},guests={guestNationality:'FR',childAges:[]};
 const stays=await prepareStaySources({current,areas,...guests},{searchHotels:async query=>({...await api.hotelSearch(query),...(hotelTruncated?{truncated:true}:{})}),now:()=>clock});assert.equal(stays.status,hotelTruncated?'incomplete':'ready');
 const prefs=defaultMealPreferences();prefs.lunch.mode=mode;prefs.dinner.mode=mode;prefs.minimumMinutes=30;
 const mealInput={snapshot,schedule,departureDate:settings.departureDate,mealPreferences:prefs,foodPreferences:settings.preferences.foodPreferences,meals:snapshot.meals,radiusMeters:2000};
 const provider=createRestaurantProvider({env:{},lanes:providerLanes,now:()=>clock,fetchImpl:async(_url,init)=>{const data=new URLSearchParams(init.body).get('data'),matches=[...data.matchAll(/around:\d+,([^,]+),([^)]+)/g)],framed=data.includes('out count');return Response.json({elements:matches.flatMap(match=>{const lat=Number(match[1]),lon=Number(match[2]),identity=Math.round(lon*100000)*10,venues=(emptyRestaurants?[]:[4,2,3,1]).map(i=>({type:'node',id:identity+i,lat:lat+i*.00001,lon,tags:{amenity:'restaurant',name:'TEST ONLY Cafe '+i,'addr:street':'Restaurant street','addr:housenumber':String(i),phone:'+33123456789'}}));return framed?[...venues,{type:'count',id:0,tags:{nodes:emptyRestaurants?'0':'4',ways:'0',relations:'0',total:emptyRestaurants?'0':'4'}}]:venues;})});}}),service=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken)}),corridor=createMealCorridorService({mealService:service,provider,now:()=>clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{clock+=ms;wall+=ms;}});
 const input={current,mealInput,areas,hotelRecords:[]},prepared={stays,energy:null,meals:null,guests,expiry:stays.expiry,nightDepartures:anchors.map((anchor,index)=>({anchorToken:anchor.anchorToken,nextDepartureTime:'08:00'}))};
 const originalQuery=provider.query;provider.query=async input=>{const result=await originalQuery(input);providerQueries.push({status:result.status,fromCache:result.fromCache});return result;};
 const deps={now:()=>clock,wait:async ms=>{waits.push(ms);clock+=ms;wall+=ms;},route:async request=>{starts.push(clock);requests.push(clone(request));return register(request,++routeCalls);},searchCorridor:async(request,options)=>{queryCalls++;corridorStarts.push(clock);const result=await corridor.search(request,options);corridorEnds.push(clock);return result;}};
 return {input,prepared,deps,api,corridor,providerLanes,providerQueries,starts,corridorStarts,corridorEnds,waits,requests,get clock(){return clock;},set clock(value){clock=value;},get routeCalls(){return routeCalls;},get queryCalls(){return queryCalls;}};
}

test('actual one-night hotel quote and sourced restaurants deliver noon lunch and evening dinner inside the stay',async()=>{
 const value=await fixture({nights:1,dayHours:4,hotelOptions:[1]});
 value.prepared.nightDeclarations=value.input.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:30,restMinutes:480,extraCost:'',dining:{outboundMinutes:10,returnMinutes:10,restStartTime:'20:00',lunchTime:'12:40',dinnerTime:'19:00'}}));
 const before=clone({input:value.input,prepared:value.prepared}),drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);
 assert.equal(drafts.plans.length,1);assert.equal(value.routeCalls,1);assert.equal(value.queryCalls,2);
 const plan=drafts.plans[0],dining=plan.snapshot.meals.stayDining[0];
 assert.equal(plan.snapshot.stops.length,1);assert.equal(plan.snapshot.stops[0].kind,'stay');assert.equal(plan.stays[0].quote.hotelId,'hotel-0-1');assert.equal(dining.events.length,2);assert.deepEqual(dining.events.map(row=>row.mealStartLocal),['2026-10-03T12:40','2026-10-03T19:00']);assert.equal(dining.restStartLocal,'2026-10-03T20:00');assert.equal(plan.schedule.stops[0].nextDepartureLocal,'2026-10-04T08:00');
 const request=itineraryComparisonRequest(drafts.plans,{now:value.clock});assert.equal(request.candidates[0].journey.context.meals.stayDining[0].events.length,2);
 const result=await value.api.itineraryComparison(request),bound=bindEasyTripAssessment(result,drafts,{now:value.clock});
 assert.ok(bound.assessment.plans[0].mealsEligible);assert.ok(bound.assessment.candidateContexts[0].stayQuotes.every(row=>row.status==='ready'));assert.equal(itineraryComparisonResponseCurrent(bound.assessment,drafts.plans,{now:value.clock}),true);assert.equal(plan.expiry,CLOCK+500000);assert.deepEqual({input:value.input,prepared:value.prepared},before);
});
test('missing or conflicting walking/rest declarations prevent all restaurant discovery',async()=>{
 for(const mutate of [v=>{},v=>v.prepared.nightDeclarations[0].dining.returnMinutes=null,v=>v.prepared.nightDeclarations[0].dining.restStartTime='19:00',v=>v.prepared.nightDeclarations[0].dining.lunchTime='14:00']){
  const value=await fixture({nights:1,dayHours:4,hotelOptions:[1]});value.prepared.nightDeclarations=value.input.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:30,restMinutes:480,extraCost:'',dining:{outboundMinutes:10,returnMinutes:10,restStartTime:'20:00',lunchTime:'12:40',dinnerTime:'19:00'}}));
  if(mutate.toString().includes('v=>{}'))delete value.prepared.nightDeclarations[0].dining;else mutate(value);
  await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),/dining-declarations/);assert.equal(value.queryCalls,0);
 }
});

test('genuine hotel source with no restaurant data yields no silently substituted dining proposal',async()=>{const value=await fixture({nights:1,dayHours:4,hotelOptions:[1],emptyRestaurants:true});value.prepared.nightDeclarations=value.input.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:30,restMinutes:480,extraCost:'',dining:{outboundMinutes:10,returnMinutes:10,restStartTime:'20:00',lunchTime:'12:40',dinnerTime:'19:00'}}));await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),/meal-policy/);assert.equal(value.routeCalls,1);assert.equal(value.queryCalls,2);assert.equal(value.input.current.snapshot.stops.length,0);});
