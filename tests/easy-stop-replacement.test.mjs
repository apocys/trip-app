import test from 'node:test';
import assert from 'node:assert/strict';
import {createEasyStopReplacement} from '../public/easy-stop-replacement.mjs';
import {overnightHotelChoices} from '../public/overnight-alternatives.mjs';
import {captureItineraryPlan,retainItineraryHotelQuotes,itineraryCollectedHotelOptions,itineraryComparisonRequest} from '../public/itinerary-comparison-ui.mjs';
import {bindEasyTripAssessment} from '../public/easy-trip-drafts.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
const time=Date.parse('2026-10-02T08:00:00Z'),iso=offset=>new Date(time+offset).toISOString(),query={checkin:'2026-10-02',checkout:'2026-10-03',adults:2,rooms:1,children:[],guestNationality:'FR'},party={adults:2,children:0,rooms:1};
const point=(label,coordinates)=>({label,coordinates});
const source={name:'OSRM · configured road service',url:'https://project-osrm.org/'};
function current(){
 const stops=[{id:'break',point:point('TEST ONLY Fuel stop',[2.2,48.2]),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null},{id:'stay',point:point('TEST ONLY Original hotel',[2.4,48.8]),kind:'stay',reservation:'planned',checkin:query.checkin,checkout:query.checkout,party,phone:'+33123456789',sourceUrl:'https://example.com/old'},{id:'confirmed',point:point('TEST ONLY Confirmed hotel',[2.8,48.9]),kind:'stay',reservation:'confirmed',checkin:'2026-10-03',checkout:'2026-10-04',party,phone:'+33123456780',sourceUrl:'https://example.com/confirmed'}];
 const schedule={version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[{stopId:'break',breakMinutes:15,nextDepartureLocal:null},{stopId:'stay',breakMinutes:null,nextDepartureLocal:'2026-10-03T09:00'},{stopId:'confirmed',breakMinutes:null,nextDepartureLocal:'2026-10-04T09:00'}]};
 const energy={quoteToken:'r'.repeat(32),routeIds:['original'],vehicle:{kind:'petrol',capacityMilliUnits:50000,initialMilliUnits:40000,reserveMilliUnits:5000,consumptionMilliUnitsPer100Km:6000},stops:stops.map(stop=>({id:stop.id,point:stop.point,elapsedSeconds:stop.kind==='break'?0:1800,costs:[{id:'other-stop',cents:null}],energyRequired:false,energyOffers:[]})),terminal:{minimumMilliUnits:5000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:1000,maxExtraSeconds:1800}};
 const context={departureDate:query.checkin,schedule,party,stops,rules:{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800},initialContinuousDrivingSeconds:0,initialDailyDrivingSeconds:0,restSeconds:stops.map(stop=>({stopId:stop.id,seconds:stop.kind==='stay'?28800:900})),arrivalWindows:{version:1,stops:stops.map(stop=>({stopId:stop.id,required:false,earliestLocal:null,latestLocal:null,allowWait:false})),destination:{required:false,earliestLocal:null,latestLocal:null,allowWait:false}}};
 const origin=point('TEST ONLY Origin',[2,48]),destination=point('TEST ONLY Destination',[3,49]);
 const result=roadResult({origin,destination,waypoints:stops.map(stop=>stop.point)});result.routes[0].id='original';result.quoteToken=energy.quoteToken;
 return {journey:{energy,context},snapshot:{origin,destination,historical:false,selectedRouteId:'original',stops,result},settings:{party,departureDate:query.checkin,preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120}},schedule,sourceExpiry:iso(900000),energyDraft:{joint:true,capacity:'50',stops:stops.map(stop=>({id:stop.id,pause:stop.kind==='stay'?'30':'0',rest:'480',cost:'',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind}))},staySelections:{}};
}
function hotelResult(){return {status:'ready',environment:'production',sandbox:false,quoteToken:'h'.repeat(32),quoteExpiresAt:iso(600000),fetchedAt:iso(0),hotels:[1,2,3].map(i=>({id:`hotel-${i}`,name:`TEST ONLY Hotel ${i}`,address:`${i} Test street`,coordinates:[2.3+i*.1,48.9],phone:'+33123456789',sourceUrl:`https://example.com/hotel-${i}`,sandbox:false,offers:[{id:`offer-${i}`,roomName:'Double room',checkin:query.checkin,checkout:query.checkout,occupancyConfirmed:true,sandbox:false,price:{complete:true,totalCents:10000*i,currency:'EUR'}}]}))};}
function roadResult(request,index=1){return {status:'ready',historical:false,dataMode:'provider-reference',providerMode:'configured',source,quoteToken:String(index).padStart(32,'n'),fetchedAt:iso(0),quoteExpiresAt:iso(900000),...structuredClone(request),routes:[{id:`new-${index}`,distanceMeters:4000,durationSeconds:7200,legs:Array.from({length:4},()=>({distanceMeters:1000,durationSeconds:1800})),geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(p=>p.coordinates)}}]};}
function setup(){const result=hotelResult();return {result,choices:overnightHotelChoices(result,query,{now:time}),hotelRecords:retainItineraryHotelQuotes([],result,query,{now:time})};}
const deps=route=>({route,now:()=>time,wait:async()=>{},isCurrent:()=>true});

function basicCurrent(){
 const value=current();value.mode='roads-stays';
 value.journey={road:{quoteToken:value.snapshot.result.quoteToken,routeId:value.snapshot.selectedRouteId},context:{departureDate:value.settings.departureDate,schedule:structuredClone(value.schedule),party:structuredClone(party),stops:structuredClone(value.snapshot.stops)}};
 value.energyDraft.joint=false;value.energyDraft.capacity='';
 value.energyDraft.stops.forEach(row=>{row.pause='';row.rest='';});
 return value;
}

async function replacementFixture(lifecycle=false,reviewExpires=iso(600000)){
 let clock=time,held=null,routeCalls=0,disposed=0;const begins=[],entries=new Map(),value=basicCurrent(),{hotelRecords,choices}=setup();
 value.snapshot.stops[1]={...value.snapshot.stops[1],point:structuredClone(choices[0].point)};value.journey.context.stops=structuredClone(value.snapshot.stops);value.snapshot.result.waypoints=value.snapshot.stops.map(stop=>stop.point);value.snapshot.result.routes[0].geometry.coordinates=[value.snapshot.origin,...value.snapshot.stops.map(row=>row.point),value.snapshot.destination].map(point=>point.coordinates);value.energyDraft.stops[1].pointIdentity=JSON.stringify(choices[0].point);
 const options=itineraryCollectedHotelOptions(hotelRecords,value.snapshot.stops,{now:clock});value.staySelections={stay:options.find(row=>row.stopId==='stay').key};
 const plan=captureItineraryPlan(value,value.staySelections,options,{id:'draft-1',now:clock});
 const register=result=>entries.set(result.quoteToken,{request:{origin:result.origin,destination:result.destination,waypoints:result.waypoints},routes:result.routes,result,expiresAt:Date.parse(result.quoteExpiresAt)});register(value.snapshot.result);
 const compare=createItineraryComparisonService({now:()=>clock,getRouteEntry:input=>entries.get(input.quoteToken),resolveStayQuote:()=>null});
 let bundle={plans:[plan],scope:'fresh-hotel-source-shortlist',expiry:plan.expiry};bundle={...bundle,...bindEasyTripAssessment(await compare.compare(itineraryComparisonRequest([plan],{now:clock})),bundle,{now:clock})};
 const input={current:structuredClone(value),hotelRecords};input.current.snapshot.stops=input.current.snapshot.stops.filter(row=>row.id!=='stay');
 const startup={root:{quoteToken:input.current.snapshot.result.quoteToken,routeId:input.current.snapshot.selectedRouteId},binding:{settings:structuredClone(value.settings),schedule:structuredClone(value.schedule)}};
 if(lifecycle)startup.binding.originalStops=structuredClone(input.current.snapshot.stops);
 const prepared={stays:{records:hotelRecords},expiry:bundle.expiry};
 const beginOperation=async body=>{begins.push(body);const signal=new AbortController().signal;return {signal,throwIfStopped(){},async request(path,request){if(path==='/api/route'){routeCalls++;if(held)await held.promise;const result=roadResult(request,routeCalls);register(result);return result;}if(path==='/api/planning-reviews/prepare')return {version:2,preview:'p'.repeat(32),planVersion:0,expiresAt:iso(600000)};assert.equal(path,'/api/itinerary-comparison');return compare.compare(request);},async dispose(){disposed++;}};};
 let lost=false,published=false,registered=null;const publicationCalls=[];const publishChoice=async(body,{path='/api/planning-reviews/use'}={})=>{publicationCalls.push(path);if(path.endsWith('/reconcile'))return {version:2,planVersion:published?1:0,expiresAt:iso(600000),status:published?'published':'pending'};if(path.endsWith('/discard')){assert.equal(published,false,'Uncertain atomic publication must not be treated as discarded');return {version:2,planVersion:0,expiresAt:iso(600000)};}published=true;if(lost)throw Error('lost response');return {version:2,planVersion:1,expiresAt:iso(600000)};};
 const controller=createEasyStopReplacement({input,prepared,bundle,startup,startedAt:clock},{now:()=>clock,beginOperation,...(lifecycle?{beginChoice:beginOperation,publishChoice}:{})});if(lifecycle)await controller.register(async(_path,body)=>{registered=body;return {version:2,review:'v'.repeat(32),planVersion:0,expiresAt:reviewExpires};});
 const choose=()=>({planId:plan.id,stopId:'stay',choiceId:controller.choices(plan.id,'stay').choices[0].id});
 return {controller,choose,get registered(){return registered;},publicationCalls,loseResponse(){lost=true;},input,prepared,bundle,startup,begins,options,get routeCalls(){return routeCalls;},get disposed(){return disposed;},setClock(value){clock=value;},hold(){let release;const promise=new Promise(resolve=>release=resolve);held={promise};return()=>{held=null;release();};}};
}
test('a private exact hotel choice has display-only opaque IDs; original and confirmed stays are locked',async()=>{
 const f=await replacementFixture(),list=f.controller.choices('draft-1','stay');assert.equal(list.choices.length,2);assert.ok(list.choices.every(row=>row.name.startsWith('TEST ONLY Hotel')&&row.address&&row.point));assert.equal(JSON.stringify(list).includes('quoteToken'),false);assert.equal(JSON.stringify(list).includes('h'.repeat(32)),false);assert.equal(f.controller.choices('draft-1','confirmed'),null);assert.equal(f.begins.length,0);
});
test('an invented or other-target choice is rejected before operation or route work',async()=>{
 for(const bad of [{planId:'invented'},{stopId:'confirmed'},{choiceId:'copied-ticket-key'}]){const f=await replacementFixture();await assert.rejects(f.controller.check({...f.choose(),...bad}),/invalid/);assert.equal(f.begins.length,0);assert.equal(f.routeCalls,0);}
});
test('checking and deliberately using a hotel preserve IDs, other reservation, declarations and exact source deadlines',async()=>{
 const f=await replacementFixture(),before=structuredClone(f.bundle),preview=await f.controller.check(f.choose());assert.deepEqual(f.bundle,before);assert.deepEqual(f.begins,[f.startup]);assert.equal(f.routeCalls,1);assert.equal(f.disposed,1);assert.equal(preview.knownCashDeltaCents,null,'Unknown hotel costs never become a zero cost difference or gain authority from display prices.');assert.equal(preview.expiry,before.expiry);
 const next=f.controller.use(preview.token),a=next.plans[0],b=before.plans[0];assert.deepEqual(a.snapshot.stops.filter(row=>row.id!=='stay'),b.snapshot.stops.filter(row=>row.id!=='stay'));assert.deepEqual(a.schedule,b.schedule);assert.deepEqual(a.settings,b.settings);assert.deepEqual(a.energyDraft.stops.filter(row=>row.id!=='stay'),b.energyDraft.stops.filter(row=>row.id!=='stay'));assert.equal(a.energyDraft.stops[1].pointVersion,b.energyDraft.stops[1].pointVersion+1);assert.deepEqual(a.stays.filter(row=>row.stopId!=='stay'),b.stays.filter(row=>row.stopId!=='stay'));assert.equal(a.snapshot.stops[1].id,'stay');assert.notDeepEqual(a.snapshot.stops[1].point,b.snapshot.stops[1].point);assert.equal(next.expiry,before.expiry);assert.throws(()=>f.controller.use(preview.token),/changed/);
});
test('cancelled private previews cannot Use or publish a late held route',async()=>{
 const f=await replacementFixture(),release=f.hold(),promise=f.controller.check(f.choose());await new Promise(resolve=>setImmediate(resolve));f.controller.cancel();release();await assert.rejects(promise,/changed/);assert.equal(f.disposed,1);assert.deepEqual(f.bundle.plans[0].snapshot.stops[1].point.label,'TEST ONLY Hotel 1');
 const second=await replacementFixture(),preview=await second.controller.check(second.choose());second.controller.cancel();assert.throws(()=>second.controller.use(preview.token),/changed/);
});
test('original absolute execution deadline blocks a late human Check while the source list remains available',async()=>{
 const f=await replacementFixture(),choice=f.choose();f.setClock(time+90000);assert.ok(f.controller.choices('draft-1','stay'));await assert.rejects(f.controller.check(choice),error=>error.code==='PLANNING_DEADLINE');assert.equal(f.begins.length,0);assert.equal(f.routeCalls,0);
});
test('completed exact preview stays selectable after execution retirement only until its original source expires',async()=>{
 const f=await replacementFixture(),preview=await f.controller.check(f.choose());f.setClock(time+91000);assert.ok(f.controller.use(preview.token));assert.equal(f.begins.length,1);
 const expired=await replacementFixture(),old=await expired.controller.check(expired.choose());expired.setClock(expired.bundle.expiry);assert.equal(expired.controller.choices('draft-1','stay'),null);assert.throws(()=>expired.controller.use(old.token),/expired/);
});
test('mutating retained surrounding declarations or source records withdraws private membership before a supplier call',async()=>{
 for(const mutate of [f=>f.input.current.settings.party.adults=3,f=>f.prepared.stays.records[0].result.hotels[0].offers[0].id='forged',f=>f.startup.root.quoteToken='x'.repeat(32)]){const f=await replacementFixture(),choice=f.choose();mutate(f);assert.equal(f.controller.choices('draft-1','stay'),null);await assert.rejects(f.controller.check(choice),/changed/);assert.equal(f.begins.length,0);}
});
test('copied assessed plans with altered energy declarations cannot gain a replacement controller',async()=>{
 const f=await replacementFixture(),bundle=structuredClone(f.bundle);bundle.plans[0].mode=undefined;bundle.plans[0].energyDraft.joint=true;
 assert.throws(()=>createEasyStopReplacement({input:f.input,prepared:f.prepared,bundle,startup:f.startup,startedAt:time},{now:()=>time,beginOperation:async()=>{throw Error('must not dispatch');}}),/invalid/);
});
test('display publication rejection is atomic and leaves the private checked choice available',async()=>{
 const f=await replacementFixture(),preview=await f.controller.check(f.choose());assert.throws(()=>f.controller.use(preview.token,{validate:()=>false}),/changed/);assert.ok(f.controller.use(preview.token));assert.equal(f.routeCalls,1);
});

test('lost atomic Use response and Cancel preserve private reconciliation and block unrelated checks until deliberate recovery',async()=>{const f=await replacementFixture(true),chosen=f.choose(),shown=await f.controller.check(chosen);f.loseResponse();await assert.rejects(f.controller.use(shown.token),/lost response/);f.controller.cancel();assert.equal(f.controller.choices('draft-1','stay').status,'replacementReconcile');assert.equal(f.controller.choices('draft-1','stay').preview.token,shown.token);await assert.rejects(f.controller.check(chosen),/reconciliation-needed/);assert.equal(f.routeCalls,1);const recovered=await f.controller.use(shown.token);assert.equal(recovered.plans[0].snapshot.stops[1].point.label,'TEST ONLY Hotel 2');assert.deepEqual(f.publicationCalls,['/api/planning-reviews/use','/api/planning-reviews/reconcile']);assert.deepEqual(f.bundle.plans[0].snapshot.stops[1].point.label,'TEST ONLY Hotel 1');});

test('registered review expiry must be finite, future and within original horizon; earlier authority bounds choices and checks',async()=>{for(const expiry of [undefined,'invalid',iso(0),iso(900001)])await assert.rejects(replacementFixture(true,expiry===undefined?null:expiry),/planning-operation/);const f=await replacementFixture(true,iso(180000));assert.equal(f.controller.choices('draft-1','stay').expiry,time+180000);f.setClock(time+180000);assert.equal(f.controller.choices('draft-1','stay'),null);await assert.rejects(f.controller.check({planId:'draft-1',stopId:'stay',choiceId:'anything'}),/expired/);});

test('original selected source remains registered for deliberate change-back and no-op stays hidden',async()=>{const f=await replacementFixture(true);const selected=f.bundle.plans[0].stays.find(row=>row.stopId==='stay').quote;assert.ok(f.registered.choices.some(row=>row.quote.hotelId===selected.hotelId&&row.quote.offerId===selected.offerId));assert.equal(f.controller.choices('draft-1','stay').choices.some(row=>row.name==='TEST ONLY Hotel 1'),false);const p=await f.controller.check(f.choose());await f.controller.use(p.token);const back=f.controller.choices('draft-1','stay').choices.find(row=>row.name==='TEST ONLY Hotel 1');assert.ok(back);assert.ok(f.registered.choices.some(row=>row.id===back.id));});
