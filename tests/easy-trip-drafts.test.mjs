import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareEasyTripDrafts,bindEasyTripAssessment} from '../public/easy-trip-drafts.mjs';
import {prepareMealSources} from '../public/meal-source-preparation.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {itineraryComparisonRequest,itineraryComparisonResponseCurrent} from '../public/itinerary-comparison-ui.mjs';
import {createMealRoadSearchService} from '../server/meal-road-search.mjs';
import {createMealCorridorService} from '../server/meal-corridor.mjs';
import {createRestaurantProvider} from '../server/restaurants.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';
const CLOCK=Date.parse('2026-10-03T08:00:00Z'),clone=structuredClone,iso=value=>new Date(value).toISOString();
const distance=(a,b)=>Math.round(angle(vector(a),vector(b))*R);
function road(request,at=CLOCK,number=0,hours=10){
 const points=[request.origin,...request.waypoints,request.destination],legs=points.slice(1).map((point,index)=>({distanceMeters:distance(points[index].coordinates,point.coordinates),durationSeconds:Math.floor(hours*3600/(points.length-1))})),durationSeconds=legs.reduce((sum,row)=>sum+row.durationSeconds,0),distanceMeters=legs.reduce((sum,row)=>sum+row.distanceMeters,0);
 const steps=legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,durationSeconds:0,distanceMeters:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}]);
 return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,quoteToken:String(number).padStart(32,'r'),quoteExpiresAt:iso(at+900000),fetchedAt:iso(at),...clone(request),routes:[{id:'road-'+number,distanceMeters,durationSeconds,legs,geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},guidance:{status:'ready',steps}}]};
}
const draftStop=stop=>({id:stop.id,pause:'',rest:'',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind});
async function fixture({hours=8.5,existing=false,existingMeal=false,mode='suggest'}={}){
 let clock=CLOCK,wall=0,calls=0;const waits=[],starts=[],point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48.85]}),origin=point('Origin',2.3),destination=point('Destination',3),stop={id:'mandatory',point:point('Reserved restaurant',2.8),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:'+33123456789',sourceUrl:'https://example.com/reservation'},stops=existing?[stop]:[];
 const result=road({origin,destination,waypoints:stops.map(row=>row.point)},CLOCK,0,hours),snapshot={historical:false,origin,destination,stops,selectedRouteId:result.routes[0].id,result,meals:emptyTripMeals()},schedule={version:1,timeZone:'Europe/Paris',departureTime:'11:00',stops:stops.map(row=>({stopId:row.id,breakMinutes:20,nextDepartureLocal:null}))},mealPreferences=defaultMealPreferences();mealPreferences.lunch.mode=mode;mealPreferences.dinner.mode=mode;if(existingMeal){mealPreferences.minimumMinutes=45;schedule.stops[0].breakMinutes=45;snapshot.meals={version:1,meals:[{stopId:stop.id,point:clone(stop.point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:schedule.timeZone,start:'12:00',end:'14:00',minimumMinutes:45}}]};}
 const party={adults:2,children:0,rooms:1},settings={party,vehicle:{kind:'petrol'},departureDate:'2026-10-03',preferences:{foodPreferences:['vegan'],maxDailyDrivingHours:9,maxContinuousDrivingMinutes:120,totalBudgetCents:20000}},energyDraft={joint:false,capacity:'55',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'',priorDaily:'',minimumBreak:'',minimumOvernight:'',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:stops.map(draftStop)};
 const current={mode:'roads-stays',snapshot,schedule,settings,energyDraft,sourceExpiry:CLOCK+900000,staySelections:{},expenses:{version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:null,parkingCents:200,otherCents:null},journey:{road:{quoteToken:result.quoteToken,routeId:snapshot.selectedRouteId},context:{departureDate:settings.departureDate,schedule,party,stops,totalBudgetCents:20000}}};
 const mealInput={snapshot,schedule,departureDate:settings.departureDate,mealPreferences,foodPreferences:settings.preferences.foodPreferences,meals:snapshot.meals,radiusMeters:2000},entry={request:{origin,destination,waypoints:stops.map(row=>row.point)},routes:result.routes,result:{...result},expiresAt:CLOCK+900000};
 const provider=createRestaurantProvider({env:{},lanes:{},now:()=>clock,fetchImpl:async(_url,init)=>{const match=/around:\d+,([^,]+),([^)]+)/.exec(new URLSearchParams(init.body).get('data'));return Response.json({elements:[4,2,3,1].map(id=>({type:'node',id,lat:Number(match[1])+id*.00001,lon:Number(match[2]),tags:{amenity:'restaurant',name:'TEST ONLY Cafe '+id,'addr:street':'Test meal street','addr:housenumber':String(id),phone:'+33123456789'}}))});}}),service=createMealRoadSearchService({provider,now:()=>clock,getRouteEntry:()=>entry}),corridor=createMealCorridorService({mealService:service,provider,now:()=>clock,wallNow:()=>wall,lane:{active:false},wait:async ms=>{clock+=ms;wall+=ms;}});
 const meals=await prepareMealSources(mealInput,{searchCorridor:(request,options)=>corridor.search(request,options),now:()=>clock,wait:async ms=>{clock+=ms;wall+=ms;}}),areas={roadIdentity:liveHotelRoadContext(snapshot,{now:clock}).identity,expiry:CLOCK+900000,anchors:[]},input={current,mealInput,areas},prepared={stays:null,energy:null,meals,guests:null,expiry:meals.expiry};
 const deps={now:()=>clock,wait:async ms=>{waits.push(ms);clock+=ms;wall+=ms;},route:async request=>{starts.push(clock);return road(request,clock,++calls,hours);}};
 return {input,prepared,deps,waits,starts,get calls(){return calls;},get clock(){return clock;},set clock(value){clock=value;}};
}
test('Easy composes three complete final roads from distinct source shortlists without selecting or mutating',async()=>{
 const value=await fixture(),before=clone({input:value.input,prepared:value.prepared}),batch=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);
 assert.equal(batch.plans.length,3);assert.equal(value.calls,3);assert.deepEqual(value.waits,[1000,1000]);assert.ok(value.starts.every((at,index)=>index===0||at-value.starts[index-1]>=1000));assert.deepEqual({input:value.input,prepared:value.prepared},before);assert.ok(Object.isFrozen(batch)&&Object.isFrozen(batch.plans[0].snapshot.stops));
 assert.equal(batch.proposals.length,3);assert.equal(batch.scope,'same-day-source-shortlist');assert.equal(batch.coverage,'limited');assert.ok(batch.exceptions.includes('energy-unknown')&&batch.exceptions.includes('food-cost-unknown')&&batch.exceptions.includes('availability-unverified'));
 assert.deepEqual(batch.windows.map(row=>[row.candidateCount,row.distinctCandidateCount,row.shortlistedCount,row.excludedDistinctCount]),[[12,4,3,1],[12,4,3,1]]);
 for(const plan of batch.plans){assert.equal(plan.mode,'roads-stays');assert.equal(plan.snapshot.stops.length,2);assert.equal(plan.snapshot.meals.meals.length,2);assert.deepEqual(plan.snapshot.meals.meals.map(row=>row.intent.meal),['lunch','dinner']);assert.ok(plan.schedule.stops.every(row=>row.breakMinutes===30));assert.deepEqual(plan.expenses,before.input.current.expenses);assert.equal(plan.journey.context.totalBudgetCents,20000);assert.ok(plan.energyDraft.stops.every(row=>row.cost===''&&row.offers.length===0));assert.ok(plan.expiry<=before.prepared.expiry);}
 assert.equal(itineraryComparisonRequest(batch.plans,{now:value.clock}).candidates.length,3);
});
test('mandatory confirmed point and its schedule, meal sidecar and energy offers survive final route composition',async()=>{
 const value=await fixture({existing:true});value.input.current.energyDraft.stops[0].offers=[{id:'original-offer',quantity:'',sourceMode:'reported'}];value.input.current.energyDraft.stops[0].cost='12.34';
 const original=clone(value.input.current),batch=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);
 for(const plan of batch.plans){assert.deepEqual(plan.snapshot.stops.find(row=>row.id==='mandatory'),original.snapshot.stops[0]);assert.deepEqual(plan.energyDraft.stops.find(row=>row.id==='mandatory'),original.energyDraft.stops[0]);assert.deepEqual(plan.schedule.stops.find(row=>row.stopId==='mandatory'),original.schedule.stops[0]);assert.equal(plan.snapshot.stops[0].kind,'break');assert.equal(plan.snapshot.stops[1].id,'mandatory');assert.equal(plan.snapshot.stops[2].kind,'break');}
});
test('no-meal and before-lunch same-day trips keep the unchanged source road without a route call',async()=>{
 for(const config of [{mode:'packed'},{hours:0.5}]){const value=await fixture(config);if(config.hours)value.input.current.schedule.departureTime='11:00';const batch=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);assert.equal(batch.plans.length,1);assert.equal(value.calls,0);assert.deepEqual(batch.plans[0].snapshot,value.input.current.snapshot);assert.equal(batch.expiry,value.prepared.expiry);}
});

test('unvalidated aggregate candidates are ignored and every original observation must remain source-bound',async()=>{
 const value=await fixture();value.prepared.meals.windows.forEach(row=>{row.candidates=[{name:'FORGED aggregate',coordinates:[0,0]}];});
 const batch=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);assert.ok(batch.plans.every(plan=>plan.snapshot.stops.every(stop=>!stop.point.label.includes('FORGED'))));
 for(const mutate of [v=>v.prepared.meals.observations.pop(),v=>v.prepared.meals.observations.push(clone(v.prepared.meals.observations[0])),v=>v.prepared.meals.observations[0].request.radiusMeters=500,v=>v.prepared.meals.observations[0].result.results[0].candidates[0].rating=5,v=>v.prepared.meals.observations[0].result.results[0].candidates[0].costCents=0,v=>v.prepared.meals.observations[0].result.areas[0].point.coordinates[0]=0,v=>v.prepared.meals.observations[0].result.context.departureDate='2026-10-04',v=>v.prepared.meals.observations[0].result.results[0].truncated=true,v=>v.prepared.meals.expiry=CLOCK,v=>v.prepared.expiry=CLOCK+900001]){
  const bad=await fixture();mutate(bad);await assert.rejects(prepareEasyTripDrafts(bad.input,bad.prepared,bad.deps));assert.equal(bad.calls,0);
 }
});

test('unknown timing, incomplete pools, missing new night and advanced mode reject before road calls',async()=>{
 for(const mutate of [v=>v.input.current.energyDraft.joint=true,v=>delete v.input.current.mode,v=>v.input.current.schedule.departureTime=null,v=>v.input.mealInput.mealPreferences.minimumMinutes=45,v=>v.input.mealInput.foodPreferences=['halal'],v=>v.prepared.meals.status='incomplete',v=>v.input.areas.roadIdentity='other',v=>v.input.areas.anchors=[{kind:'overnight-anchor'}]]){
  const value=await fixture();mutate(value);await assert.rejects(prepareEasyTripDrafts(value.input,value.prepared,value.deps));assert.equal(value.calls,0);
 }
 const multi=await fixture({hours:20});await assert.rejects(prepareEasyTripDrafts(multi.input,multi.prepared,multi.deps));assert.equal(multi.calls,0);
});

test('source expiry, cancellation, raw edits and host changes revoke all prior final roads',async()=>{
 for(const stage of ['route','wait'])for(const cause of ['expired','cancelled','current','prepared','meal-input','host']){
  const value=await fixture(),controller=new AbortController();let fresh=true;
  const change=()=>{if(cause==='expired')value.clock=value.prepared.expiry;if(cause==='cancelled')controller.abort();if(cause==='current')value.input.current.energyDraft.capacity='60';if(cause==='prepared')value.prepared.meals.observations.pop();if(cause==='meal-input')value.input.mealInput.radiusMeters=500;if(cause==='host')fresh=false;};
  await assert.rejects(prepareEasyTripDrafts(value.input,value.prepared,{...value.deps,signal:controller.signal,isCurrent:()=>fresh,route:async(request,options)=>{const result=await value.deps.route(request,options);if(stage==='route'&&value.calls===2)change();return result;},wait:async(ms,signal)=>{await value.deps.wait(ms,signal);if(stage==='wait')change();}}));assert.equal(value.calls,stage==='wait'?1:2);
 }
});

test('malformed later road geometry, source, waypoint order and legs never yield a subset',async()=>{
 for(const mutate of [reply=>reply.source={...reply.source,url:'https://forged.example'},reply=>reply.routes[0].geometry.coordinates.reverse(),reply=>reply.waypoints.reverse(),reply=>reply.routes[0].legs[0].durationSeconds+=10000]){
  const value=await fixture(),before=clone(value.input);await assert.rejects(prepareEasyTripDrafts(value.input,value.prepared,{...value.deps,route:async(request,options)=>{const result=await value.deps.route(request,options);if(value.calls===2)mutate(result);return result;}}),/unavailable/);assert.equal(value.calls,2);assert.deepEqual(value.input,before);
 }
});

test('route expiry clamps the entire frozen batch and cannot renew original source lifetime',async()=>{
 const value=await fixture();let expires=null;
 const batch=await prepareEasyTripDrafts(value.input,value.prepared,{...value.deps,route:async(request,options)=>{const result=await value.deps.route(request,options);if(value.calls===2){expires=value.clock+30000;result.quoteExpiresAt=iso(expires);}return result;}});
 assert.equal(batch.expiry,expires);assert.ok(batch.plans.every(plan=>plan.expiry===expires));
 const late=await fixture();await assert.rejects(prepareEasyTripDrafts(late.input,late.prepared,{...late.deps,route:async(request,options)=>{const result=await late.deps.route(request,options);if(late.calls===1)result.quoteExpiresAt=iso(late.clock+500);return result;}}),/expired/);assert.equal(late.calls,1);
});

test('one required dated window yields three whole alternatives with canonical duration and reported-point flags',async()=>{
 const value=await fixture({hours:4}),batch=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);assert.equal(batch.windows.length,1);assert.equal(batch.plans.length,3);assert.equal(batch.proposals.length,3);
 assert.deepEqual(batch.proposals.map(row=>row.mealChoices[0].venueId),['osm-node-1','osm-node-2','osm-node-3']);
 for(const proposal of batch.proposals){assert.equal(proposal.assessmentRequired,true);assert.equal(proposal.mealChoices[0].locationAcknowledgementRequired,true);assert.equal(proposal.mealChoices[0].entranceVerified,false);}
});

test('existing exact45minute selected meal is retained with its original confirmed declaration and no requery/reroute',async()=>{
 const value=await fixture({hours:4,existing:true,existingMeal:true}),before=clone(value.input.current),batch=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);
 assert.equal(value.prepared.meals.queryCount,0);assert.equal(value.calls,0);assert.equal(batch.plans.length,1);assert.deepEqual(batch.plans[0].snapshot.meals,before.snapshot.meals);assert.deepEqual(batch.plans[0].schedule,before.schedule);assert.deepEqual(batch.plans[0].energyDraft,before.energyDraft);
});
test('each prepared component deadline clamps plans independently of a forged later aggregate',async()=>{
 for(const component of ['stays','energy','meals']){
  const value=await fixture({mode:'packed'}),deadline=value.clock+2000;
  if(component==='stays')value.prepared.stays={status:'ready',areas:clone(value.input.areas),records:[],expiry:deadline};
  else if(component==='energy')value.prepared.energy={status:'ready',expiry:deadline};
  else value.prepared.meals.expiry=deadline;
  const result=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);assert.equal(result.expiry,deadline);assert.ok(result.plans.every(plan=>plan.expiry===deadline));
 }
 for(const component of ['stays','energy','meals'])for(const invalid of [CLOCK,'not-a-date',Infinity]){
  const value=await fixture({mode:'packed'});
  if(component==='stays')value.prepared.stays={status:'ready',areas:clone(value.input.areas),records:[],expiry:invalid};
  else if(component==='energy')value.prepared.energy={status:'ready',expiry:invalid};
  else value.prepared.meals.expiry=invalid;
  await assert.rejects(prepareEasyTripDrafts(value.input,value.prepared,value.deps));assert.equal(value.calls,0);
 }
});
test('reported restaurant point labels include the source address for later location acknowledgement',async()=>{
 const value=await fixture({hours:4}),batch=await prepareEasyTripDrafts(value.input,value.prepared,value.deps);assert.ok(batch.plans.every(plan=>plan.snapshot.stops[0].point.label.includes('Test meal street')));
});

async function assessmentFixture(){
 const value=await fixture({hours:4});value.prepared.energy={status:'ready',expiry:value.clock+60000};
 const drafts=await prepareEasyTripDrafts(value.input,value.prepared,value.deps),entries=new Map(drafts.plans.map(plan=>[plan.snapshot.result.quoteToken,{request:{origin:clone(plan.snapshot.origin),destination:clone(plan.snapshot.destination),waypoints:plan.snapshot.stops.map(stop=>clone(stop.point))},routes:clone(plan.snapshot.result.routes),result:clone(plan.snapshot.result),expiresAt:Date.parse(plan.snapshot.result.quoteExpiresAt)}]));
 const request=itineraryComparisonRequest(drafts.plans,{now:value.clock}),service=createItineraryComparisonService({now:()=>value.clock,getRouteEntry:input=>entries.get(input.quoteToken)}),raw=await service.compare(request);
 return {value,drafts,raw};
}
test('actual private basic assessment is conservatively bound to discovery lifetime before full response validation',async()=>{
 const {value,drafts,raw}=await assessmentFixture(),before=clone({drafts,raw});
 assert.ok(Date.parse(raw.quoteExpiresAt)>drafts.expiry);assert.equal(itineraryComparisonResponseCurrent(raw,drafts.plans,{now:value.clock}),false);
 const bound=bindEasyTripAssessment(raw,drafts,{now:value.clock});assert.equal(bound.expiry,drafts.expiry);assert.equal(bound.assessment.quoteExpiresAt,iso(drafts.expiry));assert.equal(itineraryComparisonResponseCurrent(bound.assessment,drafts.plans,{now:value.clock}),true);assert.ok(Object.isFrozen(bound)&&Object.isFrozen(bound.assessment.plans));assert.deepEqual({drafts,raw},before);
 const shorter=clone(raw);shorter.quoteExpiresAt=iso(value.clock+500);const conservative=bindEasyTripAssessment(shorter,drafts,{now:value.clock});assert.equal(conservative.expiry,value.clock+500);
});
test('assessment binding never renews expired or malformed source/private deadlines or bypasses response guards',async()=>{
 const {value,drafts,raw}=await assessmentFixture();
 for(const mutate of [state=>delete state.raw.quoteExpiresAt,state=>state.raw.quoteExpiresAt=iso(value.clock),state=>state.raw.quoteExpiresAt='invalid',state=>state.drafts.expiry=value.clock,state=>state.drafts.scope='global-optimum',state=>delete state.drafts.plans[0].mode,state=>state.drafts.plans[1].expiry=value.clock,state=>state.raw.candidateContexts[0].meals.meals[0].intent.minimumMinutes=15,state=>state.raw.candidateContexts[0].roads[0].stopLabels[0]='forged point',state=>state.raw.plans[0].mealTiming.rows[0].startInstant=iso(CLOCK),state=>state.raw.plans[0].knownSubtotalCents+=1]){
  const state=clone({drafts,raw});mutate(state);assert.throws(()=>bindEasyTripAssessment(state.raw,state.drafts,{now:value.clock}));
 }
});

test('assessment narrowing cannot hide a raw deadline beyond its actual issuer lifetime',async()=>{
 const {value,drafts,raw}=await assessmentFixture(),forged=clone(raw);forged.quoteExpiresAt=iso(value.clock+365*86400000);
 assert.throws(()=>bindEasyTripAssessment(forged,drafts,{now:value.clock}),/unavailable/);
 const noncanonical=clone(raw);noncanonical.quoteExpiresAt=raw.quoteExpiresAt.replace('.000Z','Z');assert.throws(()=>bindEasyTripAssessment(noncanonical,drafts,{now:value.clock}));
 const fetchedBound=clone(drafts);fetchedBound.plans[0].snapshot.result.fetchedAt=iso(value.clock-890000);assert.throws(()=>bindEasyTripAssessment(raw,fetchedBound,{now:value.clock}),/unavailable/);
 const stayBound=clone(raw);stayBound.candidateContexts[0].stayQuotes=[{status:'ready',fetchedAt:iso(value.clock-590000),quoteExpiresAt:iso(value.clock+900000)}];assert.throws(()=>bindEasyTripAssessment(stayBound,drafts,{now:value.clock}),/unavailable/);
 // The real private issuer lifetime may exceed the original discovery pool.
 assert.ok(Date.parse(raw.quoteExpiresAt)>drafts.expiry);assert.equal(bindEasyTripAssessment(raw,drafts,{now:value.clock}).expiry,drafts.expiry);
});
