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
async function fixture({mode='suggest',mandatory=false,nights=2,dayHours=4,hotelOptions=[4,2,3,1],hotelTruncated=false}={}){
 let clock=CLOCK,wall=0,routeCalls=0,queryCalls=0;const entries=new Map(),starts=[],corridorStarts=[],corridorEnds=[],waits=[],requests=[],party={adults:2,children:0,rooms:1},hours=(nights+1)*dayHours,providerLanes={},providerQueries=[];
 const api=createLiveTripServices({env:{},now:()=>clock,hotels:{capabilities:()=>({configured:true}),query:async input=>{
  const q=validateHotelQuery(input,clock),day=Number(q.checkin.slice(-2))-3;
  return {...q,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,fetchedAt:iso(clock),hotels:hotelOptions.map(i=>({id:'hotel-'+day+'-'+i,name:'TEST ONLY Hotel '+day+'-'+i,address:i+' Hotel street',coordinates:[2.4+day*.25+i*.02,48.85],pointExpiresAt:iso(CLOCK+500000),phone:'+33123456789',sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'room-'+i,checkin:q.checkin,checkout:q.checkout,nights:q.nights,occupancies:clone(q.occupancies),occupancyConfirmed:true,sandbox:false,price:{currency:'EUR',totalCents:i*10000,retailTotalCents:i*10000,publicPriceCents:i*10000,providerPublicSubtotalCents:i*10000,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true}}]}))};
 }}});
 function register(request,number=0){const result=api.register(road(request,clock,number,hours,dayHours===4?null:dayHours),request);entries.set(result.quoteToken,{request:clone(request),routes:clone(result.routes),result:clone(result),expiresAt:Date.parse(result.quoteExpiresAt)});return result;}
 const origin=point('Origin',2.3),destination=point('Destination',3.1),stops=mandatory?[{id:'mandatory',point:point('Confirmed checkpoint',2.65),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:'+33123456789',sourceUrl:'https://example.com/reservation'}]:[],result=register({origin,destination,waypoints:stops.map(row=>row.point)}),snapshot={historical:false,origin,destination,stops,selectedRouteId:result.routes[0].id,result,meals:emptyTripMeals()},schedule={version:1,timeZone:'Europe/Paris',departureTime:'10:30',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:20,nextDepartureLocal:null}))},settings={vehicle:{kind:'petrol'},party,departureDate:'2026-10-03',preferences:{foodPreferences:['vegan'],maxDailyDrivingHours:dayHours,maxContinuousDrivingMinutes:120,totalBudgetCents:100000}},energyDraft={joint:false,capacity:'55',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'',priorDaily:'',minimumBreak:'',minimumOvernight:'',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:stops.map(blank)},current={mode:'roads-stays',snapshot,schedule,settings,energyDraft,sourceExpiry:CLOCK+900000,staySelections:{},expenses:{version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:null,parkingCents:200,otherCents:null},journey:{road:{quoteToken:result.quoteToken,routeId:snapshot.selectedRouteId},context:{departureDate:settings.departureDate,schedule,party,stops,totalBudgetCents:100000}}};
 const anchors=api.stops({quoteToken:result.quoteToken,routeId:snapshot.selectedRouteId,maxDailyDrivingHours:dayHours,departureDate:settings.departureDate}).anchors.filter(row=>row.kind==='overnight-anchor'),areas={roadIdentity:liveHotelRoadContext(snapshot,{now:clock}).identity,expiry:CLOCK+900000,anchors},guests={guestNationality:'FR',childAges:[]};
 const stays=await prepareStaySources({current,areas,...guests},{searchHotels:async query=>({...await api.hotelSearch(query),...(hotelTruncated?{truncated:true}:{})}),now:()=>clock});assert.equal(stays.status,hotelTruncated?'incomplete':'ready');
 const prefs=defaultMealPreferences();prefs.lunch.mode=mode;prefs.dinner.mode='skip';prefs.minimumMinutes=45;
 const mealInput={snapshot,schedule,departureDate:settings.departureDate,mealPreferences:prefs,foodPreferences:settings.preferences.foodPreferences,meals:snapshot.meals,radiusMeters:2000};
 const provider=createRestaurantProvider({env:{},lanes:providerLanes,now:()=>clock,fetchImpl:async(_url,init)=>{const data=new URLSearchParams(init.body).get('data'),matches=[...data.matchAll(/around:\d+,([^,]+),([^)]+)/g)],framed=data.includes('out count');return Response.json({elements:matches.flatMap(match=>{const lat=Number(match[1]),lon=Number(match[2]),identity=Math.round(lon*100000)*10,venues=[4,2,3,1].map(i=>({type:'node',id:identity+i,lat:lat+i*.00001,lon,tags:{amenity:'restaurant',name:'TEST ONLY Cafe '+i,'addr:street':'Restaurant street','addr:housenumber':String(i),phone:'+33123456789'}}));return framed?[...venues,{type:'count',id:0,tags:{nodes:'4',ways:'0',relations:'0',total:'4'}}]:venues;})});}}),service=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken)}),corridor=createMealCorridorService({mealService:service,provider,now:()=>clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{clock+=ms;wall+=ms;}});
 const input={current,mealInput,areas,hotelRecords:[]},prepared={stays,energy:null,meals:null,guests,expiry:stays.expiry,nightDepartures:anchors.map((anchor,index)=>({anchorToken:anchor.anchorToken,nextDepartureTime:index===0?'10:30':'07:00'}))};
 const originalQuery=provider.query;provider.query=async input=>{const result=await originalQuery(input);providerQueries.push({status:result.status,fromCache:result.fromCache});return result;};
 const deps={now:()=>clock,wait:async ms=>{waits.push(ms);clock+=ms;wall+=ms;},route:async request=>{starts.push(clock);requests.push(clone(request));return register(request,++routeCalls);},searchCorridor:async(request,options)=>{queryCalls++;corridorStarts.push(clock);const result=await corridor.search(request,options);corridorEnds.push(clock);return result;}};
 return {input,prepared,deps,api,corridor,providerLanes,providerQueries,starts,corridorStarts,corridorEnds,waits,requests,get clock(){return clock;},set clock(value){clock=value;},get routeCalls(){return routeCalls;},get queryCalls(){return queryCalls;}};
}
test('actual original hotel tickets and dated restaurant corridors form three bounded private-assessable trips',async()=>{
 const value=await fixture(),before=clone({input:value.input,prepared:value.prepared}),drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);
 assert.equal(drafts.scope,'fresh-hotel-source-shortlist');assert.equal(drafts.plans.length,3);assert.equal(drafts.routedCount,6);assert.equal(drafts.mealQueryCount,6);assert.deepEqual({input:value.input,prepared:value.prepared},before);assert.ok(Object.isFrozen(drafts.plans[0].snapshot));
 assert.deepEqual(drafts.hotelPoolCounts.map(row=>[row.offerCount,row.distinctHotelCount]),[[4,4],[4,4]]);assert.ok(value.starts.every((at,i)=>!i||at-value.starts[i-1]>=1000));assert.ok(value.corridorStarts.every((at,i)=>!i||at-value.corridorEnds[i-1]>=2000));
 for(const [index,plan] of drafts.plans.entries()){
  assert.deepEqual(plan.stays.map(row=>row.quote.hotelId),['hotel-0-1','hotel-1-'+(index+1)]);assert.deepEqual(plan.snapshot.meals.meals.map(row=>row.intent.localDate),['2026-10-03','2026-10-04']);assert.ok(plan.snapshot.meals.meals.every(row=>row.intent.minimumMinutes===45));assert.deepEqual(plan.schedule.stops.filter(row=>row.nextDepartureLocal).map(row=>row.nextDepartureLocal),['2026-10-04T10:30','2026-10-05T07:00']);assert.deepEqual(plan.expenses,before.input.current.expenses);assert.equal(plan.expiry,CLOCK+500000);
  assert.equal(drafts.proposals[index].hotelChoices.length,2);assert.ok(drafts.proposals[index].hotelChoices.every(row=>row.locationAcknowledgementRequired));
 }
 const raw=await value.api.itineraryComparison(itineraryComparisonRequest(drafts.plans,{now:value.clock})),bound=bindEasyTripAssessment(raw,drafts,{now:value.clock});
 assert.ok(bound.assessment.plans.every(plan=>plan.mealsEligible));assert.ok(bound.assessment.candidateContexts.every(context=>context.stayQuotes.length===2&&context.stayQuotes.every(row=>row.status==='ready')));assert.equal(itineraryComparisonResponseCurrent(bound.assessment,drafts.plans,{now:value.clock}),true);assert.equal(bound.expiry,CLOCK+500000);
});
test('packed road meals make only the three hotel routes and preserve mandatory reservations and declarations',async()=>{
 const value=await fixture({mode:'packed',mandatory:true}),original=clone(value.input.current),drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);assert.equal(value.queryCalls,0);assert.equal(value.routeCalls,3);
 for(const plan of drafts.plans){assert.deepEqual(plan.snapshot.stops.find(row=>row.id==='mandatory'),original.snapshot.stops[0]);assert.deepEqual(plan.schedule.stops.find(row=>row.stopId==='mandatory'),original.schedule.stops[0]);assert.deepEqual(plan.energyDraft.stops.find(row=>row.id==='mandatory'),original.energyDraft.stops[0]);assert.equal(plan.snapshot.stops[0].kind,'stay');assert.equal(plan.snapshot.stops[1].id,'mandatory');assert.equal(plan.snapshot.stops[2].kind,'stay');}
});

test('hotel choices come from original validated records rather than aggregate display candidates',async()=>{
 const value=await fixture({mode:'packed'});value.prepared.stays.nights.forEach(row=>row.choices=[{hotelId:'FORGED',coordinates:[0,0]}]);
 const drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);assert.ok(drafts.proposals.every(row=>row.hotelChoices.every(hotel=>hotel.hotelId.startsWith('hotel-'))));assert.equal(value.routeCalls,3);
});
async function retainedFixture(){
 const value=await fixture({mode:'packed'}),original=clone(value.prepared.stays);
 value.prepared.stays=await prepareStaySources({current:value.input.current,areas:value.input.areas,...value.prepared.guests,retainedRecords:original.records},{now:()=>value.clock,searchHotels:()=>{throw new Error('retained retry must not refresh hotels');}});
 assert.equal(value.prepared.stays.status,'incomplete');assert.equal(value.prepared.stays.reason,'retained-coverage-unknown');assert.ok(value.prepared.stays.nights.every(row=>row.choices.length&&JSON.stringify(row.issues)==='["retained-coverage-unknown"]'));
 return {value,original};
}
test('deliberate hotel retry composes an actual fresh bound retained shortlist without promoting its unknown coverage or renewing deadlines',async()=>{
 const {value,original}=await retainedFixture(),before=clone({input:value.input,prepared:value.prepared});
 const drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);
 assert.equal(drafts.plans.length,3);assert.equal(value.routeCalls,3);assert.equal(value.queryCalls,0);assert.equal(drafts.coverage,'limited');assert.equal(drafts.globalOptimum,false);assert.equal(drafts.expiry,original.expiry);assert.deepEqual(value.prepared.stays.records,original.records);assert.deepEqual({input:value.input,prepared:value.prepared},before);assert.equal(value.prepared.stays.status,'incomplete');
});
test('published raw truncated hotel response cannot become an admissible retained shortlist on a deliberate retry',async()=>{
 const value=await fixture({mode:'packed',hotelTruncated:true}),original=clone(value.prepared.stays);
 value.prepared.stays=await prepareStaySources({current:value.input.current,areas:value.input.areas,...value.prepared.guests,retainedRecords:original.records},{now:()=>value.clock,searchHotels:()=>{throw new Error('truncated hotel retry must not refresh');}});
 assert.equal(value.prepared.stays.status,'incomplete');assert.ok(value.prepared.stays.nights.every(row=>row.issues.includes('truncated')));
 await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),/missing-stays/);assert.equal(value.routeCalls,0);assert.equal(value.queryCalls,0);assert.deepEqual(value.prepared.stays.records,original.records);assert.equal(value.prepared.stays.expiry,original.expiry);
});
test('retained retry never broadens unbound legacy records, other coverage issues, incomplete display claims or invalid guests and points',async()=>{
 const mutations=[
  v=>delete v.prepared.stays.records[0].binding,
  v=>v.prepared.stays.records[0].binding='other',
  v=>v.prepared.stays.records[0].result.truncated=true,
  v=>v.prepared.stays.records[0].result.hotels[0].coordinates=null,
  v=>v.prepared.stays.records[0].result.hotels[0].offers[0].occupancyConfirmed=false,
  v=>v.prepared.stays.reason='partial',
  v=>v.prepared.stays.nights[0].issues.push('truncated'),
  v=>v.prepared.stays.nights[0].choices=[],
  v=>v.prepared.stays.nights[0].issues=[],
  v=>v.prepared.stays.records.pop(),
  v=>v.prepared.guests.guestNationality='GB',
  v=>v.prepared.guests.childAges=[7]
 ];
 for(const [index,mutate]of mutations.entries()){const {value}=await retainedFixture();mutate(value);await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),undefined,'retained mutation '+index);assert.equal(value.routeCalls,0);assert.equal(value.queryCalls,0);}
});
test('fresh retained hotel retry still rejects cancellation, host or raw edits and each original source expiry before routing',async()=>{
 for(const reason of ['abort','host','raw','batch','record','quote','point']){
  const {value}=await retainedFixture(),controller=new AbortController();let current=true;
  if(reason==='abort')controller.abort();if(reason==='host')current=false;if(reason==='raw')value.input.current.settings.preferences.foodPreferences=['halal'];if(reason==='batch')value.prepared.stays.expiry=CLOCK;if(reason==='record')value.prepared.stays.records[0].expiry=CLOCK;if(reason==='quote')value.prepared.stays.records[0].result.quoteExpiresAt=iso(CLOCK);if(reason==='point')value.prepared.stays.records[0].result.hotels[0].pointExpiresAt=iso(CLOCK);
  await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,signal:controller.signal,isCurrent:()=>current}),undefined,reason);assert.equal(value.routeCalls,0);assert.equal(value.queryCalls,0);
 }
});
test('independent retained source revalidation cannot conceal a concurrent edit, cancellation or expired original point',async()=>{
 for(const reason of ['raw','prepared','abort','host','expired']){
  const {value}=await retainedFixture(),controller=new AbortController();let guards=0;
  await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,signal:controller.signal,isCurrent:()=>{
   if(++guards===2){if(reason==='raw')value.input.current.expenses.otherCents=10;if(reason==='prepared')value.prepared.guests.guestNationality='GB';if(reason==='abort')controller.abort();if(reason==='expired')value.clock=CLOCK+500000;}
   return reason!=='host'||guards<2;
  }}),undefined,reason);assert.equal(value.routeCalls,0);assert.equal(value.queryCalls,0);
 }
});
test('wrong mode, source identity, guests, declarations and unsupported anchor clocks make no route or restaurant calls',async()=>{
 const mutations=[v=>v.input.current.energyDraft.joint=true,v=>v.prepared.stays.status='incomplete',v=>v.input.areas.roadIdentity='other',v=>v.prepared.guests.guestNationality='GB',v=>v.prepared.guests.childAges=[7],v=>delete v.prepared.nightDepartures,v=>v.prepared.nightDepartures.reverse(),v=>v.prepared.nightDepartures[0].nextDepartureTime='24:00',v=>v.input.areas.anchors[0].planningBasis='distance',v=>v.input.areas.anchors[1].estimatedDrivingSeconds=0,v=>v.input.areas.anchors[1].estimatedDrivingSeconds=999999,v=>v.input.mealInput.radiusMeters=250,v=>v.prepared.stays.records[0].query.guestNationality='GB',v=>v.prepared.stays.records[0].result.hotels[0].pointExpiresAt=iso(CLOCK)];
 for(const [index,mutate] of mutations.entries()){const value=await fixture({mode:'packed'});mutate(value);await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),undefined,'mutation '+index);assert.equal(value.routeCalls,0);assert.equal(value.queryCalls,0);}
});
test('complete route timing is required even when meals are packed and no default departure is invented',async()=>{
 for(const mutate of [v=>v.input.current.schedule.departureTime=null,v=>v.input.current.schedule.departureTime='25:00']){
  const value=await fixture({mode:'packed'});mutate(value);await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps));assert.equal(value.queryCalls,0);
 }
});
test('cumulative per-day source driving targets place both nights against original legs with an exact tie before the checkpoint',async()=>{
 const value=await fixture({mode:'packed',mandatory:true});value.input.areas.anchors[0].estimatedDrivingSeconds=21600;value.input.areas.anchors[1].estimatedDrivingSeconds=10800;value.prepared.stays.areas=clone(value.input.areas);
 // Updating area estimates does not change the opaque collector road binding.
 const drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);for(const plan of drafts.plans){assert.equal(plan.snapshot.stops[0].kind,'stay');assert.equal(plan.snapshot.stops[1].id,'mandatory');assert.equal(plan.snapshot.stops[2].kind,'stay');}assert.equal(value.requests[0].waypoints[1].label,value.input.current.snapshot.stops[0].point.label);
});
test('late cancellation, source expiry, input edits and host changes discard every prior branch at each asynchronous boundary',async()=>{
 for(const stage of ['route','corridor','wait'])for(const reason of ['abort','expired','raw','host']){
  const value=await fixture(),controller=new AbortController();let valid=true;
  const change=()=>{if(reason==='abort')controller.abort();if(reason==='expired')value.clock=CLOCK+500000;if(reason==='raw')value.input.current.settings.preferences.foodPreferences=['halal'];if(reason==='host')valid=false;};
  let waits=0;await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,signal:controller.signal,isCurrent:()=>valid,route:async(request,options)=>{const result=await value.deps.route(request,options);if(stage==='route'&&value.routeCalls===2)change();return result;},searchCorridor:async(request,options)=>{const result=await value.deps.searchCorridor(request,options);if(stage==='corridor'&&value.queryCalls===2)change();return result;},wait:async(ms,signal)=>{await value.deps.wait(ms,signal);if(stage==='wait'&&++waits===1)change();}}));
  assert.equal(value.routeCalls,stage==='route'?2:stage==='wait'?1:3);assert.equal(value.queryCalls,stage==='corridor'?2:0);
 }
});
test('a later provider failure or malformed road never publishes a smaller apparently complete batch',async()=>{
 const partial=await fixture();await assert.rejects(prepareEasyHotelDrafts(partial.input,partial.prepared,{...partial.deps,searchCorridor:async(request,options)=>{const result=await partial.deps.searchCorridor(request,options);return partial.queryCalls===3?{status:'disabled'}:result;}}));assert.equal(partial.routeCalls,4);assert.equal(partial.queryCalls,4);
 for(const mutate of [r=>r.routes[0].geometry.coordinates.reverse(),r=>r.source.url='https://forged.example',r=>r.routes[0].legs[0].durationSeconds+=10000]){
  const value=await fixture({mode:'packed'});await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,route:async(request,options)=>{const result=await value.deps.route(request,options);if(value.routeCalls===2)mutate(result);return result;}}));assert.equal(value.routeCalls,2);assert.equal(value.queryCalls,0);
 }
});
test('each original source deadline is independently binding and a ready energy pool cannot hide an expired authority',async()=>{
 for(const component of ['stays','energy','meals']){
  const value=await fixture({mode:'packed'}),expiry=CLOCK+90000;
  if(component==='stays')value.prepared.stays.expiry=expiry;else value.prepared[component]={status:'ready',expiry};
  const drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);assert.equal(drafts.expiry,expiry);assert.ok(drafts.plans.every(plan=>plan.expiry===expiry));
 }
 for(const component of ['stays','energy','meals']){
  const value=await fixture({mode:'packed'});if(component==='stays')value.prepared.stays.expiry=CLOCK;else value.prepared[component]={status:'ready',expiry:CLOCK};await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),/expired/);assert.equal(value.routeCalls,0);
 }
 const unavailable=await fixture({mode:'packed'});unavailable.prepared.energy={status:'disabled',expiry:null};const drafts=await prepareEasyHotelDrafts(unavailable.input,unavailable.prepared,unavailable.deps);assert.ok(drafts.exceptions.includes('energy-unknown'));
});
test('three dated meal obligations remain complete across every hotel branch and actual private assessment',async t=>{
 const value=await fixture();value.prepared.nightDepartures[1].nextDepartureTime='10:30';t.mock.method(Date,'now',()=>value.clock);
 const before=clone({input:value.input,prepared:value.prepared}),drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);assert.equal(drafts.plans.length,3);assert.equal(value.routeCalls,6);assert.equal(value.queryCalls,9);assert.equal(drafts.mealCallLimit,18);assert.equal(drafts.mealWindowLimit,6);assert.deepEqual({input:value.input,prepared:value.prepared},before);
 for(const plan of drafts.plans){assert.equal(plan.snapshot.stops.length,5);assert.deepEqual(plan.snapshot.meals.meals.map(row=>[row.intent.meal,row.intent.localDate]),[['lunch','2026-10-03'],['lunch','2026-10-04'],['lunch','2026-10-05']]);}
 assert.deepEqual(retainPreparedItineraries([],drafts.plans,{hotelRecords:value.prepared.stays.records,now:value.clock}),drafts.plans);
 const raw=await value.api.itineraryComparison(itineraryComparisonRequest(drafts.plans,{now:value.clock})),bound=bindEasyTripAssessment(raw,drafts,{now:value.clock});assert.ok(itineraryComparisonResponseCurrent(bound.assessment,drafts.plans,{now:value.clock}));assert.ok(raw.plans.every(row=>row.mealsEligible&&row.mealTiming.rows.length===3));assert.ok(raw.candidateContexts.every(row=>row.stayQuotes.length===2&&row.stayQuotes.every(stay=>stay.status==='ready')));assert.equal(raw.recommendedPlanId,null);
});
test('a short newly returned road cannot renew itself while waiting on later alternatives',async()=>{
 const value=await fixture({mode:'packed'});await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,route:async(request,options)=>{const result=await value.deps.route(request,options);if(value.routeCalls===1)result.quoteExpiresAt=iso(value.clock+500);return result;}}),/expired/);assert.equal(value.routeCalls,1);
});

test('different provider hotel IDs sharing one reported point do not consume complete road shortlist slots',async()=>{
 const value=await fixture({mode:'packed'});
 for(const record of value.prepared.stays.records){const copy=clone(record.result.hotels[0]);copy.id='zz-copy-'+copy.id;record.result.hotels.push(copy);}
 const drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);assert.equal(drafts.plans.length,3);assert.equal(value.routeCalls,3);assert.deepEqual(drafts.hotelPoolCounts.map(row=>[row.offerCount,row.distinctHotelCount]),[[5,4],[5,4]]);
 const signatures=drafts.plans.map(plan=>JSON.stringify(plan.snapshot.stops.map(stop=>stop.point.coordinates)));assert.equal(new Set(signatures).size,3);assert.ok(drafts.proposals.every(row=>row.hotelChoices.every(choice=>!choice.hotelId.startsWith('zz-'))));
 const fixed=await fixture({mode:'packed',mandatory:true});for(const hotel of fixed.prepared.stays.records[0].result.hotels)hotel.coordinates=clone(fixed.input.current.snapshot.stops[0].point.coordinates);await assert.rejects(prepareEasyHotelDrafts(fixed.input,fixed.prepared,fixed.deps));assert.equal(fixed.routeCalls,0);
});

test('explicit optional night declarations enter every detached hotel timetable before restaurant searches',async()=>{
 const value=await fixture(),before=clone(value.input);value.prepared.nightDeclarations=value.input.areas.anchors.map((anchor,index)=>({anchorToken:anchor.anchorToken,activityMinutes:index?0:37,restMinutes:1500,extraCost:index?'0':''}));
 const seen=[];const drafts=await prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,searchCorridor:async(request,options)=>{seen.push(clone(request));return value.deps.searchCorridor(request,options);}});
 assert.equal(seen.length,6);for(const request of seen){const stays=request.context.stops.filter(stop=>stop.kind==='stay');for(const [index,stay]of stays.entries())assert.equal(request.context.schedule.stops.find(row=>row.stopId===stay.id).activitySeconds,index?0:2220);}
 for(const plan of drafts.plans)for(const [index,stay]of plan.snapshot.stops.filter(stop=>stop.kind==='stay').entries()){const row=plan.energyDraft.stops.find(row=>row.id===stay.id);assert.equal(row.pause,index?'0':'37');assert.equal(row.rest,'1500');assert.equal(row.cost,index?'0':'');assert.equal(plan.schedule.stops.find(row=>row.stopId===stay.id).activitySeconds,index?0:2220);}assert.deepEqual(value.input,before);
});
test('explicit night declaration schema rejects missing, guessed or changed anchors before any route or meal provider',async()=>{
 const mutations=[v=>v.prepared.nightDeclarations.pop(),v=>v.prepared.nightDeclarations.reverse(),v=>v.prepared.nightDeclarations[0].anchorToken='other',v=>v.prepared.nightDeclarations[0].activityMinutes='',v=>v.prepared.nightDeclarations[0].restMinutes=null,v=>v.prepared.nightDeclarations[0].activityMinutes=525601,v=>v.prepared.nightDeclarations[0].restMinutes=525601,v=>v.prepared.nightDeclarations[0].extraCost='oops',v=>v.prepared.nightDeclarations[0].extraCost=0,v=>v.prepared.nightDeclarations[0].inferred=true];
 for(const mutate of mutations){const value=await fixture({mode:'packed'});value.prepared.nightDeclarations=value.input.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:0,restMinutes:480,extraCost:''}));mutate(value);await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps));assert.equal(value.routeCalls,0);assert.equal(value.queryCalls,0);}
});
test('an explicit new hotel activity that crosses its fixed departure blocks restaurant discovery',async()=>{
 const value=await fixture();value.prepared.nightDeclarations=value.input.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:1500,restMinutes:480,extraCost:'0'}));await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),/timing-needed/);assert.equal(value.queryCalls,0);
});

test('hotel branch reuse refuses sparse, out-of-range or dropped source selections before meal or transform work',async()=>{
 for(const indices of [[],[0],[0,1,3],[0,,2],[0,1,2,2]]){
  const value=await fixture({mode:'packed'});let transformed=0;
  await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,selectHotelBranches:()=>indices,transformBranch:async plan=>{transformed++;return plan;}}),/invalid/);
  assert.equal(transformed,0);assert.equal(value.queryCalls,0);
 }
 const value=await fixture({mode:'packed'});await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,selectHotelBranches:()=>[0,1,2]}),/invalid/);assert.equal(value.routeCalls,0);
});

test('hotel branch selections are detached before asynchronous transform work',async()=>{
 const value=await fixture({mode:'packed'}),indices=[0,1,2],seen=[];
 const drafts=await prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,selectHotelBranches:()=>indices,transformBranch:async(plan,{index})=>{seen.push(index);if(index===0){indices[1]=2;indices.push(2);}return plan;}});
 assert.deepEqual(seen,[0,1,2]);assert.equal(drafts.plans.length,3);assert.deepEqual(drafts.plans.map(plan=>plan.stays[1].quote.hotelId),['hotel-1-1','hotel-1-2','hotel-1-3']);
});
test('hotel branch selections reject sparse arrays padded by named properties',async()=>{
 const value=await fixture({mode:'packed'}),indices=[0,,2];indices.extra=1;let transforms=0;
 await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,{...value.deps,selectHotelBranches:()=>indices,transformBranch:async plan=>{transforms++;return plan;}}),/invalid/);assert.equal(transforms,0);
});

 test('six dated road meals and two original private stays fit eight stops and actual basic controller Apply within provider quota',async t=>{
 const value=await fixture({dayHours:9,hotelOptions:[1]});value.prepared.nightDepartures[1].nextDepartureTime='10:30';Object.assign(value.input.mealInput.mealPreferences.lunch,{start:'13:00',end:'15:00'});Object.assign(value.input.mealInput.mealPreferences.dinner,{mode:'suggest',start:'16:00',end:'18:30'});t.mock.method(Date,'now',()=>value.clock);
 const before=clone({input:value.input,prepared:value.prepared}),batch=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps);assert.equal(batch.plans.length,1);assert.equal(batch.mealQueryCount,6);assert.equal(batch.mealCallLimit,18);assert.equal(batch.mealWindowLimit,6);assert.equal(value.routeCalls,2);assert.deepEqual(batch.hotelPoolCounts.map(row=>row.offerCount),[1,1]);assert.deepEqual({input:value.input,prepared:value.prepared},before);
 const plan=batch.plans[0];assert.equal(plan.snapshot.stops.length,8);assert.deepEqual(plan.snapshot.meals.meals.map(row=>[row.intent.localDate,row.intent.meal]),['2026-10-03','2026-10-04','2026-10-05'].flatMap(date=>[[date,'lunch'],[date,'dinner']]));assert.deepEqual(plan.snapshot.stops.map(row=>row.kind),['break','break','stay','break','break','stay','break','break']);assert.deepEqual(retainPreparedItineraries([],batch.plans,{hotelRecords:value.prepared.stays.records,now:value.clock}),batch.plans);
 assert.equal(value.providerQueries.length,18);assert.ok(value.providerQueries.every(row=>row.status==='ready'));assert.equal(value.providerLanes.requests,value.providerQueries.filter(row=>!row.fromCache).length);assert.ok(value.providerLanes.requests<=18);assert.equal(value.providerLanes.requests+value.providerQueries.filter(row=>row.fromCache).length,18);assert.ok(value.providerLanes.requests<=40);assert.ok(value.providerLanes.bytes<=5_000_000);t.diagnostic(JSON.stringify({corridors:value.queryCalls,sampledFeeds:value.providerQueries.length,upstreamDispatches:value.providerLanes.requests,sourceCacheHits:value.providerQueries.filter(row=>row.fromCache).length,reservedBytes:value.providerLanes.bytes,requestLimit:40,byteLimit:5_000_000}));
 const raw=await value.api.itineraryComparison(itineraryComparisonRequest(batch.plans,{now:value.clock})),bound=bindEasyTripAssessment(raw,batch,{now:value.clock});assert.equal(raw.mode,'roads-stays');assert.equal(raw.plans.length,1);assert.equal(raw.plans[0].elapsedSeconds,210600);assert.equal(raw.plans[0].mealsEligible,true);assert.equal(raw.plans[0].mealTiming.rows.length,6);assert.equal(raw.plans[0].cashCostCents,null);assert.equal(raw.recommendedPlanId,null);assert.ok(raw.candidateContexts[0].stayQuotes.every(stay=>stay.status==='ready'));assert.ok(itineraryComparisonResponseCurrent(bound.assessment,batch.plans,{now:value.clock}));
 const saved=Object.getOwnPropertyDescriptor(globalThis,'HTMLElement');globalThis.HTMLElement=class{};const container={hidden:false,innerHTML:'',classList:{add(){}},dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},replaceChildren(){}};let live=value.input.current,controller;
 try{controller=createItineraryComparison({container,getLanguage:()=> 'en',getCurrentPlan:()=>live,onApplyPlan:next=>{live=clone(next);return true;}});for(const record of value.prepared.stays.records)controller.setHotelQuotes(record.result,record.query);assert.equal(controller.applyPreparedPlan(plan),true);assert.equal(live.snapshot.stops.length,8);assert.equal(live.snapshot.meals.meals.length,6);assert.deepEqual(live.snapshot.stops,plan.snapshot.stops);}finally{controller?.destroy();if(saved)Object.defineProperty(globalThis,'HTMLElement',saved);else delete globalThis.HTMLElement;}
 // Basic assessment checks road meals and private stay tickets; continuous-driving/energy feasibility remains unassessed.
 });
 test('six dated meals cannot discard a committed ninth stop and reject before restaurant discovery',async()=>{
 const value=await fixture({dayHours:9,hotelOptions:[1],mandatory:true});value.prepared.nightDepartures[1].nextDepartureTime='10:30';Object.assign(value.input.mealInput.mealPreferences.lunch,{start:'13:00',end:'15:00'});Object.assign(value.input.mealInput.mealPreferences.dinner,{mode:'suggest',start:'16:00',end:'18:30'});const original=clone(value.input.current.snapshot.stops);
 await assert.rejects(prepareEasyHotelDrafts(value.input,value.prepared,value.deps),/limit/);assert.equal(value.queryCalls,0);assert.deepEqual(value.input.current.snapshot.stops,original);
 });

test('a supplied complete meal batch is used on each hotel road without falling back to per-window dispatch',async()=>{
 const f=await fixture();let batchCalls=0,corridorCalls=0;
 await assert.rejects(prepareEasyHotelDrafts(f.input,f.prepared,{...f.deps,searchBatch:async request=>{batchCalls++;assert.deepEqual(Object.keys(request).sort(),['quoteToken','routeId','context','meals','radiusMeters'].sort());assert.equal(Object.hasOwn(request,'windowIds'),false);throw Object.assign(new Error('TEST ONLY batch reached'),{code:'PLANNING_OPERATION'});},searchCorridor:async()=>{corridorCalls++;throw new Error('legacy corridor must not run');}}),/TEST ONLY batch reached/);assert.equal(batchCalls,1);assert.equal(corridorCalls,0);
});

test('complete six-window batch retains all eighteen samples across three hotel alternatives within logical limits',async t=>{
 const f=await fixture({dayHours:9,hotelOptions:[1,2]});f.prepared.nightDepartures[1].nextDepartureTime='10:30';Object.assign(f.input.mealInput.mealPreferences.lunch,{start:'13:00',end:'15:00'});Object.assign(f.input.mealInput.mealPreferences.dinner,{mode:'suggest',start:'16:00',end:'18:30'});t.mock.method(Date,'now',()=>f.clock);const manifests=[],before=clone({input:f.input,prepared:f.prepared});
 const drafts=await prepareEasyHotelDrafts(f.input,f.prepared,{...f.deps,searchBatch:async(request,options)=>{const reply=await f.corridor.batch(request,options);manifests.push(reply);return reply;},searchCorridor:async()=>{throw new Error('legacy transport must not run');}});assert.equal(drafts.plans.length,3);assert.equal(drafts.mealQueryCount,18);assert.equal(manifests.length,3);assert.ok(manifests.every(reply=>reply.windowIds.length===6&&reply.results.every(row=>row.areas.length===3&&row.results.length===3)));assert.ok(drafts.plans.every(plan=>plan.snapshot.stops.length===8&&plan.snapshot.meals.meals.length===6));assert.ok(f.waits.every(ms=>ms<=1000),'client route pacing remains; no two-second per-window meal padding');assert.deepEqual({input:f.input,prepared:f.prepared},before);
 const raw=await f.api.itineraryComparison(itineraryComparisonRequest(drafts.plans,{now:f.clock}));assert.ok(raw.plans.every(row=>row.mealsEligible&&row.mealTiming.rows.length===6));assert.ok(bindEasyTripAssessment(raw,drafts,{now:f.clock}));assert.ok(f.providerLanes.requests<=3,'at most one physical cold fetch per complete branch');
});

test('all detached hotel seeds are transformed before the first restaurant discovery',async()=>{
 const f=await fixture(),transformed=[];
 const drafts=await prepareEasyHotelDrafts(f.input,f.prepared,{...f.deps,transformBranch:async(plan,{index})=>{transformed.push(index);return plan;},searchCorridor:async(request,options)=>{assert.deepEqual(transformed,[0,1,2]);return f.deps.searchCorridor(request,options);}});
 assert.equal(drafts.plans.length,3);assert.equal(f.queryCalls,6);
});
test('a later invalid hotel seed and the aggregate logical allowance reject before any restaurant discovery',async()=>{
 for(const cause of ['later-timing','aggregate-limit']){
  const f=await fixture();let transformed=0;
  await assert.rejects(prepareEasyHotelDrafts(f.input,f.prepared,{...f.deps,...(cause==='aggregate-limit'?{mealCallLimit:5}:{}),transformBranch:async(plan,{index})=>{transformed++;if(cause==='later-timing'&&index===2)plan.schedule.departureTime=null;return plan;}}),new RegExp(cause==='aggregate-limit'?'limit':'meal-policy'));
  assert.equal(transformed,3);assert.equal(f.queryCalls,0);
 }
});
test('complete initial hotel admission is explicit and a rejection spends no restaurant request',async()=>{
 const f=await fixture();let admissions=0;
 await assert.rejects(prepareEasyHotelDrafts(f.input,f.prepared,{...f.deps,admitBranches:async request=>{admissions++;assert.equal(request.branches.length,3);assert.equal(new Set(request.branches.map(row=>row.quoteToken)).size,3);assert.ok(request.branches.every(row=>!Object.hasOwn(row,'windowIds')));throw new TypeError('limit');}}),/limit/);
 assert.equal(admissions,1);assert.equal(f.queryCalls,0);assert.equal(f.routeCalls,3);
});
test('hotel admission guards cancellation, captured edits, host changes and original expiry',async()=>{
 for(const reason of ['cancel','edit','host','expiry']){
  const f=await fixture(),controller=new AbortController();let current=true,admissions=0;
  await assert.rejects(prepareEasyHotelDrafts(f.input,f.prepared,{...f.deps,signal:controller.signal,isCurrent:()=>current,admitBranches:async()=>{admissions++;if(reason==='cancel')controller.abort();if(reason==='edit')f.input.current.settings.preferences.foodPreferences=['halal'];if(reason==='host')current=false;if(reason==='expiry')f.clock=CLOCK+500000;}}),new RegExp(reason==='cancel'?'cancelled':reason==='expiry'?'expired':'changed'));
  assert.equal(admissions,1);assert.equal(f.queryCalls,0);
 }
});

// A18: assertions use actual private road/hotel registries and bound assessments.
import {tripDecisionFacts,tripDecisionDeltas} from '../public/trip-source-preparation-ui.mjs';
test('decision facts name exact hotel rooms and derive arrival from the same dated assessed clock',async()=>{
 const value=await fixture({mode:'packed'}),drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps),raw=await value.api.itineraryComparison(itineraryComparisonRequest(drafts.plans,{now:value.clock})),bound=bindEasyTripAssessment(raw,drafts,{now:value.clock});
 const facts=drafts.plans.map(plan=>tripDecisionFacts({plan,assessment:bound.assessment,plans:drafts.plans,row:bound.assessment.plans.find(row=>row.candidateId===plan.id),hotelRecords:value.prepared.stays.records,now:value.clock}));
 assert.ok(facts.every(Boolean));assert.equal(facts[0].stops.length,2);assert.match(facts[0].stops[0].name,/Hotel 0-1/);assert.equal(facts[0].stops[0].room,null,'fixture offers no room name; do not invent one');assert.equal(facts[0].timeZone,'Europe/Paris');assert.equal(facts[0].departure,'2026-10-03T08:30:00.000Z');assert.ok(facts[0].arrival.startsWith('2026-10-05T'));assert.equal(facts[0].elapsedSeconds,(Date.parse(facts[0].arrival)-Date.parse(facts[0].departure))/1000);assert.deepEqual(facts[0].party,{adults:2,children:0,rooms:1});assert.deepEqual(new Set(facts[0].unknownCategories),new Set(['energy','tolls','meals','other']));
 const delta=tripDecisionDeltas(facts[1],facts[0],true);assert.equal(delta.cashCents,10000);assert.equal(delta.timeSeconds,0);assert.deepEqual(tripDecisionDeltas(facts[1],facts[0],false),{cashCents:null,timeSeconds:null});
 const input={plan:drafts.plans[0],assessment:bound.assessment,plans:drafts.plans,row:bound.assessment.plans[0],now:value.clock};assert.equal(tripDecisionFacts({...input,now:bound.expiry}),null);assert.equal(tripDecisionFacts({...input,row:{...input.row,elapsedSeconds:1}}),null);assert.equal(tripDecisionFacts({...input,row:{...input.row,knownSubtotalCents:1}}),null);assert.equal(tripDecisionFacts({...input,row:{...input.row,candidateId:drafts.plans[1].id}}),null);
 const noNames=tripDecisionFacts({...input,hotelRecords:[{expiry:value.clock-1,result:{},query:{}}]});assert.equal(noNames.stops[0].room,null);
});
test('unpriced meal identities suppress cash deltas even when category names match',async()=>{
 const value=await fixture({nights:1}),drafts=await prepareEasyHotelDrafts(value.input,value.prepared,value.deps),raw=await value.api.itineraryComparison(itineraryComparisonRequest(drafts.plans,{now:value.clock})),bound=bindEasyTripAssessment(raw,drafts,{now:value.clock});
 const facts=drafts.plans.map(plan=>tripDecisionFacts({plan,assessment:bound.assessment,plans:drafts.plans,row:bound.assessment.plans.find(row=>row.candidateId===plan.id),now:value.clock}));assert.ok(facts.every(Boolean));
 assert.ok(facts[0].stops.some(stop=>stop.kind==='meal'));const delta=tripDecisionDeltas(facts[1],facts[0],true);assert.equal(delta.cashCents,null,'different unpaid meal venues are different unknown obligations');
});
