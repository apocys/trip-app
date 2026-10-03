import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareAutomaticTripJourneys} from '../public/automatic-trip-journeys.mjs';
import {overnightHotelChoices} from '../public/overnight-alternatives.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {captureItineraryPlan,itineraryCollectedHotelOptions,itineraryComparisonRequest} from '../public/itinerary-comparison-ui.mjs';
import {journeyRequestFromDraft} from '../public/energy-plan-ui.mjs';
import {scheduleForStops} from '../public/trip-schedule.mjs';
import {FUEL_ENERGY_SOURCE} from '../public/fuel-energy.mjs';
import {EV_ENERGY_SOURCE,retainEvEnergyResults,selectEvEnergySource} from '../public/ev-energy.mjs';
import {createEvSessionRegistry} from '../server/ev-sessions.mjs';
import {createEnergyTripService} from '../server/energy-trip.mjs';
import {createItinerarySearchService} from '../server/itinerary-comparison.mjs';
import {automaticTripAssessmentRequest} from '../public/automatic-trip-assessment.mjs';

const time=Date.parse('2026-10-02T08:00:00Z'),iso=offset=>new Date(time+offset).toISOString();
const party={adults:2,children:1,rooms:1},point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48]});
const roadSource={name:'OSRM configured road service',url:'https://project-osrm.org/'};
function road(request,index=0){
 const count=request.waypoints.length+1,legs=Array.from({length:count},(_,i)=>({distanceMeters:Math.floor(30000/count)+(i<30000%count?1:0),durationSeconds:Math.floor(64800/count)+(i<64800%count?1:0)}));
 return {status:'ready',sandbox:false,dataMode:'provider-reference',providerMode:'configured',routingProvider:'osrm',source:structuredClone(roadSource),quoteToken:String(index).padStart(32,'r'),quoteExpiresAt:iso(900000),fetchedAt:iso(0),...structuredClone(request),routes:[{id:index?'road-'+index:'base-road',distanceMeters:30000,durationSeconds:64800,legs,geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(row=>row.coordinates)}}]};
}
const stay=(id,day,x)=>({id,point:point(id,x),kind:'stay',reservation:'confirmed',checkin:`2026-10-0${day+1}`,checkout:`2026-10-0${day+2}`,party,phone:'+33123456789',sourceUrl:'https://example.com/confirmed'});
const pause=(id,x)=>({id,point:point(id,x),kind:'break',reservation:'confirmed',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null});
const draftStop=stop=>({id:stop.id,pause:'0',rest:stop.kind==='stay'?'480':'',cost:'0',required:false,offers:[],window:{required:false,earliest:'',latest:'',allowWait:false,open:false},pointIdentity:JSON.stringify(stop.point),pointVersion:3,stopKind:stop.kind});
function project(current){current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops});current.journey.energy.routeIds=['base-road'];}
function fullSetup({existing=[],candidates=2}={}){
 const origin=point('Origin',2),destination=point('Destination',3),stops=structuredClone(existing);
 const snapshot={historical:false,origin,destination,stops,selectedRouteId:'base-road',result:road({origin,destination,waypoints:stops.map(row=>row.point)})};
 const schedule=scheduleForStops({version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[]},stops);
 schedule.stops.forEach((row,i)=>{if(stops[i].kind==='stay')row.nextDepartureLocal=stops[i].checkout+'T08:15';else row.breakMinutes=20;});
 const energyDraft={joint:true,capacity:'55',initial:'5.4',reserve:'5',consumption:'8',minimum:'5',timeValue:'10',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:stops.map(draftStop)};
 const current={snapshot,schedule,settings:{vehicle:{kind:'petrol'},party,departureDate:'2026-10-02',preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,totalBudgetCents:50000}},energyDraft,sourceExpiry:iso(900000),staySelections:{}};project(current);
 const anchors=[1,2].map(day=>({day,kind:'overnight-anchor',coordinates:[2+day*.3,48],checkin:`2026-10-0${day+1}`,checkout:`2026-10-0${day+2}`,planningBasis:'provider-step-time',estimatedDrivingSeconds:21600,detourStatus:'unverified',approximate:true,anchorToken:String(day).padStart(32,'a'),anchorExpiresAt:iso(600000)}));
 const areas={roadIdentity:liveHotelRoadContext(snapshot,{now:time}).identity,expiry:time+600000,anchors};
 const hotelRecords=anchors.map((anchor,index)=>({expiry:time+600000,query:{anchorToken:anchor.anchorToken,checkin:anchor.checkin,checkout:anchor.checkout,adults:2,rooms:1,children:[7],guestNationality:'FR'},result:{status:'ready',environment:'production',sandbox:false,quoteToken:String(index).padStart(32,'h'),quoteExpiresAt:iso(600000),fetchedAt:iso(0),roadExpiresAt:iso(600000),detailExpiresAt:iso(600000),hotels:[1,2,3].map(number=>({id:`hotel-${index}-${number}`,name:`TEST ONLY Hotel ${index}-${number}`,address:`${number} Test street`,coordinates:[2.1+index*.4+number*.05,48],pointExpiresAt:iso(500000),phone:'+33123456789',sourceUrl:`https://example.com/hotel-${index}-${number}`,sandbox:false,offers:[{id:`offer-${index}-${number}`,roomName:'Family room',checkin:anchor.checkin,checkout:anchor.checkout,occupancyConfirmed:true,sandbox:false,price:{complete:true,totalCents:10000*number,currency:'EUR'}}]}))}}));
 const proposals=Array.from({length:candidates},(_,index)=>({nights:hotelRecords.map((record,night)=>({anchorToken:anchors[night].anchorToken,choiceKey:overnightHotelChoices(record.result,record.query,{now:time})[index].key,beforeStopId:null}))}));
 const nightAssumptions=anchors.filter(anchor=>!stops.some(stop=>stop.kind==='stay'&&stop.checkin===anchor.checkin)).map(anchor=>({anchorToken:anchor.anchorToken,activityMinutes:30,restMinutes:480,nextDepartureTime:'08:15',extraCostCents:null}));
 const fuelToken='f'.repeat(32),sources=[1,2,3].map(number=>({fuelToken,stationId:'station-'+number,fuel:'E10',point:point('station '+number,2.01+number*.01),priceMilliEurosPerLitre:1999,observedAt:iso(-10000),fetchedAt:iso(0),expiresAt:time+600000,sourceUrl:FUEL_ENERGY_SOURCE}));
 const fuel={fuelRecord:{fuelToken,expiry:time+600000,sources},stationIds:sources.map(row=>row.stationId),insertionAfterStop:null,serviceMinutes:5,breakMinutes:15,compatible:true,extraCostCents:null,purchaseMode:'multi-stop-split',purchaseMilliUnits:null,hotelOptions:[],existingPlans:[]};
 const placements=[{stationId:'station-1',position:'origin'},{stationId:'station-2',position:'night:'+anchors[1].anchorToken},{stationId:'station-3',position:'end'}];
 return {current,batch:{overnight:{areas,hotelRecords,proposals,nightAssumptions,existingPlans:[]},fuel,placements,existingPlans:[]}};
}
function harness(value,{onRoad=()=>{},onPrice=()=>{},priceExpiry=time+600000}={}){
 let clock=time,roads=0,prices=0;const starts=[],requests=[],assessments=[],snapshots=new Map();
 const dependencies={now:()=>clock,wait:async ms=>{clock+=ms;},route:async(request,options)=>{roads++;starts.push(clock);requests.push(structuredClone(request));const result=road(request,roads);snapshots.set(result.quoteToken,{origin:request.origin,destination:request.destination,result});await onRoad({request,result,options,index:roads,setClock:value=>{clock=value;}});return result;},planFuelPurchases:async(request,options)=>{
  prices++;const snapshot=snapshots.get(request.quoteToken);assert.ok(snapshot,'private assessment uses the newly routed whole trip');
  const service=createEnergyTripService({now:()=>clock,getRouteEntry:()=>({request:{origin:snapshot.origin,destination:snapshot.destination,waypoints:snapshot.result.waypoints},routes:snapshot.result.routes,result:snapshot.result,expiresAt:time+900000}),resolveFuelPrice:selection=>({status:'ready',stationId:selection.stationId,fuel:selection.fuel,priceMilliEurosPerLitre:2000,observedAt:iso(-10000),fetchedAt:iso(0),quoteExpiresAt:new Date(priceExpiry).toISOString(),source:{url:FUEL_ENERGY_SOURCE}})});
  const result=service.fuelPurchasePlan(request);assessments.push({request:structuredClone(request),result:structuredClone(result)});await onPrice({request,result,options,index:prices,setClock:value=>{clock=value;}});return result;
 }};
 return {dependencies,starts,requests,assessments,get roads(){return roads;},get prices(){return prices;}};
}

function setup({existing=[],candidates=2,pumps=2,nights=1}={}){
 const value=fullSetup({existing,candidates});value.current.energyDraft.initial='7';project(value.current);
 if(nights===1){value.batch.overnight.areas.anchors.splice(1);value.batch.overnight.hotelRecords.splice(1);value.batch.overnight.proposals.forEach(row=>row.nights.splice(1));value.batch.overnight.nightAssumptions.splice(1);}
 const {overnight,fuel,existingPlans}=value.batch;fuel.stationIds.splice(pumps);fuel.fuelRecord.sources.splice(pumps);fuel.purchaseMode=pumps===1?'single-stop-source':'two-stop-split';
 value.batch={overnight,fuel:pumps?fuel:null,existingPlans};return value;
}
const signature=plan=>plan.snapshot.stops.map(row=>row.kind==='stay'?plan.stays.find(stay=>stay.stopId===row.id).quote?.hotelId??row.id:row.point.label.replace('TEST ONLY station ','S')).join('|');

test('complete one-night two-hotel two-pump universe matches an independent 22-road oracle',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup(),before=structuredClone(value),run=harness(value),progress=[];
 const result=await prepareAutomaticTripJourneys(value.current,value.batch,{...run.dependencies,onProgress:event=>progress.push(event)});
 assert.deepEqual(value,before);assert.ok(Object.isFrozen(result));assert.ok(Object.isFrozen(result.search));assert.ok(Object.isFrozen(result.plans));
 assert.deepEqual(result.search,{complete:true,candidateCount:22,routedCount:22,feasibleQuantityCount:20,infeasibleQuantityCount:0,hotelCombinationCount:2,stationPoolCount:2,scope:'retained-offer-station-order-gap-universe',expiry:time+500000});
 const expected=[];for(const hotel of ['hotel-0-1','hotel-0-2']){
  expected.push(hotel);
  for(const station of ['S1','S2'])expected.push(station+'|'+hotel,hotel+'|'+station);
  for(const order of [['S1','S2'],['S2','S1']])expected.push([...order,hotel].join('|'),[order[0],hotel,order[1]].join('|'),[hotel,...order].join('|'));
 }
 assert.deepEqual(result.plans.map(signature).sort(),expected.sort());assert.equal(new Set(result.plans.map(plan=>plan.id)).size,22);assert.equal(run.roads,22);assert.equal(run.prices,20);
 assert.deepEqual(run.starts,Array.from({length:22},(_,i)=>time+i*1000));assert.deepEqual(progress,Array.from({length:22},(_,i)=>({completed:i+1,total:22})));
 assert.ok(run.assessments.every(row=>row.result.status==='ready'&&row.result.payableQuote===false&&row.result.search.complete===true));
});

test('zero and one-pump optional pools include zero-refill alternatives rather than forcing a purchase',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const pumps of [0,1]){const value=setup({pumps}),run=harness(value),result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);
  assert.equal(result.search.candidateCount,pumps?6:2);assert.equal(result.plans.length,pumps?6:2);assert.equal(run.roads,pumps?6:2);assert.equal(run.prices,pumps?4:0);
  assert.equal(result.plans.filter(plan=>!plan.journey.energy.fuelPrices?.length).length,2);assert.ok(result.plans.every(plan=>plan.stays.length===1));
 }
});

test('Cartesian hotel keys combine across proposals instead of evaluating only their supplied pairings',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({nights:2,pumps:0}),run=harness(value),result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);
 assert.equal(result.search.hotelCombinationCount,4);assert.equal(result.search.candidateCount,4);assert.equal(run.roads,4);
 assert.deepEqual(result.plans.map(plan=>plan.stays.map(row=>row.quote.hotelId).join('|')).sort(),['hotel-0-1|hotel-1-1','hotel-0-1|hotel-1-2','hotel-0-2|hotel-1-1','hotel-0-2|hotel-1-2']);
});

test('more than 24 complete variants are rejected before any road rather than silently pruned',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const value of [setup({candidates:3}),setup({nights:2}),setup({existing:[pause('locked-break',2.8)]})]){
  const run=harness(value);await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),/searchLimit/);assert.equal(run.roads,0);assert.equal(run.prices,0);
 }
});

test('the exact 24-candidate boundary is complete and never limited to three retained plans',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({existing:Array.from({length:5},(_,i)=>pause('locked-'+i,2.7+i*.02)),candidates:3,pumps:1});value.current.energyDraft.initial='7.3';project(value.current);
 const run=harness(value),result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);assert.equal(result.search.candidateCount,24);assert.equal(result.search.routedCount,24);assert.equal(result.search.feasibleQuantityCount,21);assert.equal(result.search.infeasibleQuantityCount,0);assert.equal(result.plans.length,24);assert.equal(run.roads,24);assert.equal(run.prices,21);
});

test('locked complete nights reuse the original zero-refill road and retain their exact quote authority',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({existing:[stay('locked-night',1,2.15)],candidates:1}),record=value.batch.overnight.hotelRecords[0];record.result.hotels[0].coordinates=[2.15,48];record.result.detailExpiresAt=iso(45000);
 const options=itineraryCollectedHotelOptions(value.batch.overnight.hotelRecords,value.current.snapshot.stops,{now:time});value.current.stays=[{stopId:'locked-night',quote:options[0].quote}];delete value.current.staySelections;value.batch.fuel.hotelOptions=options;
 value.batch.overnight.proposals[0].nights[0].choiceKey=null;value.batch.overnight.proposals[0].nights[0].beforeStopId=null;value.batch.overnight.nightAssumptions=[];
 const before=structuredClone(value.current),run=harness(value),result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);
 assert.equal(result.search.candidateCount,11);assert.equal(result.search.routedCount,10);assert.equal(run.roads,10);assert.equal(run.prices,10);assert.equal(result.plans.length,11);
 assert.equal(result.plans[0].snapshot.result.quoteToken,value.current.snapshot.result.quoteToken);
 for(const plan of result.plans){assert.deepEqual(plan.snapshot.stops.find(row=>row.id==='locked-night'),before.snapshot.stops[0]);assert.deepEqual(plan.energyDraft.stops.find(row=>row.id==='locked-night'),before.energyDraft.stops[0]);assert.deepEqual(plan.schedule.stops.find(row=>row.stopId==='locked-night'),before.schedule.stops[0]);assert.deepEqual(plan.stays,[{stopId:'locked-night',quote:options[0].quote}]);assert.equal(plan.expiry,time+45000);}
 assert.deepEqual(value.current,before);
});

test('inconsistent positions invalid source pools and any chosen hotel collision reject before providers',async t=>{
 t.mock.method(Date,'now',()=>time);
 const mutations=[v=>v.batch.overnight.proposals[1].nights[0].beforeStopId='absent',v=>v.batch.overnight.proposals[1].nights[0].anchorToken='x'.repeat(32),v=>v.batch.fuel.stationIds=['station-1','station-1'],v=>v.batch.fuel.stationIds=['station-1','absent'],v=>v.batch.fuel.fuelRecord.sources[0].fuel='Gazole',v=>v.batch.fuel.compatible=false,v=>v.batch.fuel.serviceMinutes=61,v=>v.batch.fuel.fuelRecord.expiry=time,v=>v.batch.fuel.fuelRecord.sources[0].point.coordinates=[...v.batch.overnight.hotelRecords[0].result.hotels[0].coordinates],v=>v.batch.overnight.nightAssumptions[0].restMinutes=1.5,v=>v.current.energyDraft.capacity='54',v=>v.current.energyDraft.stops.push({offers:[{}]}),v=>v.batch.overnight.hotelRecords[0].result.hotels[1].pointExpiresAt=iso(0)];
 for(const mutate of mutations){const value=setup();mutate(value);const run=harness(value);await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),undefined,mutate.toString());assert.equal(run.roads,0,mutate.toString());assert.equal(run.prices,0);}
 const mismatched=setup({existing:[pause('locked-break',2.8)],candidates:2,pumps:0});mismatched.batch.overnight.proposals[1].nights[0].beforeStopId='locked-break';const run=harness(mismatched);await assert.rejects(prepareAutomaticTripJourneys(mismatched.current,mismatched.batch,run.dependencies),/invalid/);assert.equal(run.roads,0);
});

test('only validated private no-feasible classification skips a candidate; arbitrary failures abort all',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup(),run=harness(value,{onPrice:({index,result})=>{if(index===1){for(const field of Object.keys(result))delete result[field];Object.assign(result,{status:'unavailable',reason:'no-feasible-split',payableQuote:false,fullProductReady:false});}}});
 const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);assert.equal(result.plans.length,21);assert.equal(result.search.complete,true);assert.equal(result.search.candidateCount,22);assert.equal(result.search.feasibleQuantityCount,19);assert.equal(result.search.infeasibleQuantityCount,1);assert.equal(run.roads,22);assert.equal(run.prices,20);
 for(const stage of ['road','private-error','malformed-no-feasible','unavailable','tampered-quantity']){
  const source=setup({candidates:1}),bad=harness(source,{onRoad:({index})=>{if(stage==='road'&&index===2)throw new TypeError('noFeasible');},onPrice:({index,result})=>{if(index!==1)return;if(stage==='private-error')throw new TypeError('noFeasible');if(stage==='malformed-no-feasible'){for(const field of Object.keys(result))delete result[field];Object.assign(result,{status:'unavailable',reason:'no-feasible-split',payableQuote:false,fullProductReady:false,extra:true});}if(stage==='unavailable')result.status='unavailable';if(stage==='tampered-quantity')result.purchases[0].purchaseMilliUnits++;}});
  await assert.rejects(prepareAutomaticTripJourneys(source.current,source.batch,bad.dependencies),undefined,stage);assert.equal(bad.roads,2);assert.equal(bad.prices,stage==='road'?0:1);
 }
});

test('late provider or price failure rejects all earlier evaluated versions atomically',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const stage of ['road','price']){const value=setup(),before=structuredClone(value),run=harness(value,{onRoad:({index})=>{if(stage==='road'&&index===22)throw new Error('TEST ONLY final road failure');},onPrice:({index})=>{if(stage==='price'&&index===20)throw new Error('TEST ONLY final price failure');}});
  await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),/TEST ONLY final/);assert.deepEqual(value,before);assert.equal(run.roads,22);assert.equal(run.prices,stage==='road'?19:20);
 }
});

test('road and price await boundaries reject cancellation source profile edits and expiry',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const stage of ['road','price'])for(const reason of ['abort','input','profile','expiry','isCurrent']){
  const value=setup({candidates:1}),controller=new AbortController();let valid=true;
  const change=({setClock})=>{if(reason==='abort')controller.abort();if(reason==='input')value.batch.fuel.stationIds.reverse();if(reason==='profile')value.current.settings.preferences.totalBudgetCents++;if(reason==='expiry')setClock(time+500000);if(reason==='isCurrent')valid=false;};
  const run=harness(value,{onRoad:details=>{if(stage==='road'&&details.index===2)change(details);},onPrice:details=>{if(stage==='price'&&details.index===1)change(details);}});Object.assign(run.dependencies,{signal:controller.signal,isCurrent:()=>valid});
  await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies));assert.equal(run.roads,2);assert.equal(run.prices,stage==='road'?0:1);
 }
});

test('progress callback and global wait mutations cannot publish or start another candidate',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const stage of ['progress','wait']){const value=setup(),run=harness(value),controller=new AbortController();run.dependencies.signal=controller.signal;
  if(stage==='progress')run.dependencies.onProgress=()=>controller.abort();else run.dependencies.wait=async()=>{value.batch.overnight.nightAssumptions[0].restMinutes++;};
  await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies));assert.equal(run.roads,1);assert.equal(run.prices,0);
 }
});

test('exact private source lifetimes and unknown declarations survive without room price duplication',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({candidates:1,pumps:1});value.current.sourceExpiry=iso(45000);value.batch.overnight.nightAssumptions[0].extraCostCents=null;const run=harness(value,{priceExpiry:time+30000}),result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);
 assert.equal(result.plans[0].expiry,time+45000);assert.ok(result.plans.slice(1).every(plan=>plan.expiry===time+30000));
 for(const plan of result.plans){assert.equal(plan.energyDraft.stops.find(row=>row.stopKind==='stay').cost,'');assert.ok(plan.journey.energy.stops.every(row=>row.costs.every(cost=>cost.id!=='hotel-quote')));assert.ok(plan.stays[0].quote&&!Object.hasOwn(plan.stays[0].quote,'totalCents'));assert.ok((plan.journey.energy.fuelPrices??[]).every(row=>row.extraCostCents===null));}
});

test('excluded infeasible candidate roads still bind the complete search proof deadline',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup(),run=harness(value,{onRoad:({index,result})=>{if(index===2)result.quoteExpiresAt=iso(25000);},onPrice:({index,result})=>{if(index===1){for(const field of Object.keys(result))delete result[field];Object.assign(result,{status:'unavailable',reason:'no-feasible-split',payableQuote:false,fullProductReady:false});}}});
 const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);assert.equal(result.search.expiry,time+25000);assert.equal(result.search.infeasibleQuantityCount,1);assert.equal(result.plans.length,21);assert.ok(result.plans.every(plan=>plan.expiry>result.search.expiry));assert.equal(run.roads,22);
});

test('hotel pool child ages and nationality cannot silently vary across the Cartesian universe',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const field of ['children','guestNationality']){
  const value=setup({pumps:0}),other=structuredClone(value.batch.overnight.hotelRecords[0]);other.result.quoteToken='z'.repeat(32);other.query[field]=field==='children'?[8]:'GB';value.batch.overnight.hotelRecords.push(other);
  value.batch.overnight.proposals[1].nights[0].choiceKey=overnightHotelChoices(other.result,other.query,{now:time})[1].key;
  const run=harness(value);await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),/invalid/);assert.equal(run.roads,0);assert.equal(run.prices,0);
 }
});

function evSetup({existing=[],candidates=2,stations=2}={}){
 const value=setup({existing,candidates,pumps:0});value.current.settings.vehicle.kind='ev';Object.assign(value.current.energyDraft,{capacity:'60',initial:'30',reserve:'6',minimum:'6',consumption:'18'});
 value.current.journey=journeyRequestFromDraft(value.current.snapshot,'ev',value.current.snapshot.stops,value.current.energyDraft,{...value.current.settings,schedule:value.current.schedule,stops:value.current.snapshot.stops});value.current.journey.energy.routeIds=['base-road'];
 const registry=createEvSessionRegistry({now:()=>time,retentionApproved:()=>true}),vehicleId='22222222-2222-4222-8222-222222222222',selections=[];
 for(let index=0;index<stations;index++){
  const stationId='station-'+(index+1),tariffId=(index?'bbbbbbbb':'aaaaaaaa')+'-1111-4111-8111-111111111111',stationPoint=point('station '+(index+1),2.02+index*.02),socStart=20+index*20,socEnd=socStart+20,request={stationId,vehicleId,socStart,socEnd,startTimeMinutes:540};
  const result={status:'ready',...request,observedAt:iso(0),sourceUrl:EV_ENERGY_SOURCE,offers:[{tariffId,name:'TEST ONLY tariff '+index,currency:'EUR',startTimeMinutes:540,monthlyFeeCents:0,monthlyMinSpendCents:0,eligibility:'registration-needs-confirmation',feesComplete:false,pointEstimates:[{plug:'ccs',powerKw:100,sessionCents:480,energyKwh:12,durationMinutes:10,isAveragePrice:false,noPriceReason:null,sessionEstimateAvailable:true,blockingFeeStartMinutes:60,feesComplete:false}]}]};
  const registered=registry.register({result,request,point:stationPoint,vehicleLabel:'TEST ONLY 60 kWh EV',discoveryExpiresAt:time+600000}),source=retainEvEnergyResults([],registered,{now:time})[0].sources[0];
  selections.push({source,compatible:true,eligible:true,breakMinutes:15,extraCostCents:null});
 }
 value.batch={overnight:value.batch.overnight,charging:stations?{selections}:null,existingPlans:value.batch.existingPlans};return {...value,registry};
}
function existingEvSource(value,stop){
 const template=value.batch.charging.selections[0].source,request={stationId:stop.id,vehicleId:template.vehicleId,socStart:template.socStart,socEnd:template.socEnd,startTimeMinutes:template.startTimeMinutes};
 const result={status:'ready',...request,observedAt:template.observedAt,sourceUrl:EV_ENERGY_SOURCE,offers:[{tariffId:template.tariffId,currency:'EUR',startTimeMinutes:template.startTimeMinutes,monthlyFeeCents:0,monthlyMinSpendCents:0,feesComplete:false,pointEstimates:[{plug:template.plug,powerKw:template.powerKw,sessionCents:template.sessionCents,energyKwh:template.purchaseMilliUnits/1000,durationMinutes:template.durationSeconds/60,isAveragePrice:false,noPriceReason:null,sessionEstimateAvailable:true,feesComplete:false}]}]};
 const registered=value.registry.register({result,request,point:stop.point,vehicleLabel:template.vehicleLabel,discoveryExpiresAt:time+600000}),source=retainEvEnergyResults([],registered,{now:time})[0].sources[0];return selectEvEnergySource(source,stop,'ev',{now:time});
}

test('EV whole-session optional universe has all 22 roads without any local quantity or tariff query',async t=>{
 t.mock.method(Date,'now',()=>time);const value=evSetup(),before=structuredClone({current:value.current,batch:value.batch}),run=harness(value);delete run.dependencies.planFuelPurchases;
 const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);
 assert.equal(result.plans.length,22);assert.equal(result.search.candidateCount,22);assert.equal(result.search.routedCount,22);assert.equal(result.search.infeasibleQuantityCount,0);assert.equal(result.search.feasibleQuantityCount,0);assert.equal(run.prices,0);assert.equal(run.roads,22);
 const expected=[];for(const hotel of ['hotel-0-1','hotel-0-2']){expected.push(hotel);for(const station of ['S1','S2'])expected.push(station+'|'+hotel,hotel+'|'+station);for(const order of [['S1','S2'],['S2','S1']])expected.push([...order,hotel].join('|'),[order[0],hotel,order[1]].join('|'),[hotel,...order].join('|'));}
 assert.deepEqual(result.plans.map(signature).sort(),expected.sort());assert.deepEqual(run.starts,Array.from({length:22},(_,i)=>time+i*1000));assert.deepEqual({current:value.current,batch:value.batch},before);
 for(const plan of result.plans)for(const selector of plan.journey.energy.evSessions??[]){
  const selection=value.batch.charging.selections.find(row=>row.source.sessionToken===selector.sessionToken),offer=plan.journey.energy.stops.find(row=>row.id===selector.stopId).energyOffers[0];
  assert.equal(offer.fromMilliUnits,selection.source.socStart*600);assert.equal(offer.purchaseMilliUnits,12000);assert.equal(offer.durationSeconds,600);assert.equal(offer.costCents,null);assert.equal(selector.extraCostCents,null);assert.equal(selector.compatible,true);assert.equal(selector.eligible,true);
 }
});

test('EV zero and single-source pools remain optional with immutable source SOC',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const stations of [0,1]){const value=evSetup({stations}),run=harness(value);delete run.dependencies.planFuelPurchases;const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);assert.equal(result.plans.length,stations?6:2);assert.equal(run.roads,stations?6:2);assert.equal(run.prices,0);assert.equal(result.plans.filter(plan=>!plan.journey.energy.evSessions?.length).length,2);}
});

test('EV exact starting-energy mismatch stays in the road universe for private kernel rejection',async t=>{
 t.mock.method(Date,'now',()=>time);const value=evSetup(),run=harness(value);delete run.dependencies.planFuelPurchases;const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);let feasible=0,infeasible=0;
 for(const plan of result.plans){const assessment=createEnergyTripService({now:()=>time,getRouteEntry:()=>({request:{origin:plan.snapshot.origin,destination:plan.snapshot.destination,waypoints:plan.snapshot.result.waypoints},routes:plan.snapshot.result.routes,result:plan.snapshot.result,expiresAt:plan.expiry}),resolveEvSession:selection=>value.registry.resolveEvSession(selection)}).energyTrip(plan.journey.energy);if(assessment.status==='no-feasible')infeasible++;else{feasible++;assert.equal(assessment.recommendedPlanId,null);}}
 assert.equal(feasible,2);assert.equal(infeasible,20);assert.equal(result.search.infeasibleQuantityCount,0);assert.equal(result.search.candidateCount,22);
});

test('EV existing source-backed offers and their original deadline survive every added station variant',async t=>{
 t.mock.method(Date,'now',()=>time);const value=evSetup({existing:[pause('old-charger',2.8)],candidates:1}),existing=value.current.snapshot.stops[0],source=existingEvSource(value,existing);assert.equal(value.registry.resolveEvSession({sessionToken:source.sessionToken,tariffId:source.tariffId,plug:source.plug,powerKw:source.powerKw,vehicleId:source.vehicleId,compatible:true,eligible:true,point:existing.point}).status,'ready');
 value.current.energyDraft.stops[0].required=true;value.current.energyDraft.stops[0].offers=[{id:'old-session',quantity:'12',from:'12',duration:'10',price:'',sourceMode:'ev-session',compatible:true,eligible:true,extraCost:'0',evSource:source}];value.current.evExpiry=iso(45000);
 value.current.journey=journeyRequestFromDraft(value.current.snapshot,'ev',value.current.snapshot.stops,value.current.energyDraft,{...value.current.settings,schedule:value.current.schedule,stops:value.current.snapshot.stops});value.current.journey.energy.routeIds=['base-road'];
 const before=structuredClone(value.current),run=harness(value);delete run.dependencies.planFuelPurchases;const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);assert.equal(result.plans.length,19);assert.equal(result.search.expiry,time+45000);
 for(const plan of result.plans){assert.deepEqual(plan.snapshot.stops.find(row=>row.id==='old-charger'),before.snapshot.stops[0]);assert.deepEqual(plan.energyDraft.stops.find(row=>row.id==='old-charger'),before.energyDraft.stops[0]);assert.deepEqual(plan.schedule.stops.find(row=>row.stopId==='old-charger'),before.schedule.stops[0]);assert.equal(plan.expiry,time+45000);}
 assert.deepEqual(value.current,before);
});

test('EV capacity vehicle confirmations expiry and coordinate authority reject before any road',async t=>{
 t.mock.method(Date,'now',()=>time);
 const mutations=[v=>v.batch.charging.selections[0].compatible=false,v=>v.batch.charging.selections[0].eligible=false,v=>v.batch.charging.selections[0].breakMinutes=1441,v=>v.batch.charging.selections[0].extraCostCents=-1,v=>v.batch.charging.selections[0].source.purchaseMilliUnits++,v=>v.batch.charging.selections[1].source.vehicleId='33333333-3333-4333-8333-333333333333',v=>v.batch.charging.selections[0].source.expiresAt=time,v=>v.batch.charging.selections[0].source.point.coordinates=[...v.batch.overnight.hotelRecords[0].result.hotels[0].coordinates],v=>v.batch.charging.selections[1].source.point.coordinates=[...v.batch.charging.selections[0].source.point.coordinates],v=>v.batch.charging.selections[0].source.sourceUrl='https://example.com/',v=>v.batch.fuel=null,v=>v.current.settings.vehicle.kind='petrol'];
 for(const mutate of mutations){const value=evSetup();mutate(value);const run=harness(value);delete run.dependencies.planFuelPurchases;await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),undefined,mutate.toString());assert.equal(run.roads,0,mutate.toString());}
 const bound=evSetup({candidates:3}),run=harness(bound);delete run.dependencies.planFuelPurchases;await assert.rejects(prepareAutomaticTripJourneys(bound.current,bound.batch,run.dependencies),/searchLimit/);assert.equal(run.roads,0);
});

test('EV cancellation profile source edits and expiry during a later road discard the complete pool',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const reason of ['abort','profile','source','expiry']){const value=evSetup(),controller=new AbortController(),run=harness(value,{onRoad:({index,setClock})=>{if(index!==2)return;if(reason==='abort')controller.abort();if(reason==='profile')value.current.energyDraft.initial='31';if(reason==='source')value.batch.charging.selections[0].source.sessionCents++;if(reason==='expiry')setClock(time+500000);}});delete run.dependencies.planFuelPurchases;run.dependencies.signal=controller.signal;await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies));assert.equal(run.roads,2);assert.equal(run.prices,0);}
});

test('EV declared capacity must independently match retained sessions and the full selector pool stays bounded',async t=>{
 t.mock.method(Date,'now',()=>time);const mismatch=evSetup();mismatch.current.energyDraft.capacity='59';mismatch.current.journey=journeyRequestFromDraft(mismatch.current.snapshot,'ev',[],mismatch.current.energyDraft,{...mismatch.current.settings,schedule:mismatch.current.schedule,stops:[]});mismatch.current.journey.energy.routeIds=['base-road'];
 const first=harness(mismatch);delete first.dependencies.planFuelPurchases;await assert.rejects(prepareAutomaticTripJourneys(mismatch.current,mismatch.batch,first.dependencies),/ev-source/);assert.equal(first.roads,0);
 const full=evSetup({existing:[pause('old-charger',2.8)],candidates:1,stations:1}),stop=full.current.snapshot.stops[0],source=existingEvSource(full,stop);
 full.current.energyDraft.stops[0].offers=Array.from({length:32},(_,i)=>({id:'old-'+i,quantity:'12',from:'12',duration:'10',price:'',sourceMode:'ev-session',compatible:true,eligible:true,extraCost:'0',evSource:source}));full.current.evExpiry=iso(45000);full.current.journey=journeyRequestFromDraft(full.current.snapshot,'ev',full.current.snapshot.stops,full.current.energyDraft,{...full.current.settings,schedule:full.current.schedule,stops:full.current.snapshot.stops});full.current.journey.energy.routeIds=['base-road'];
 const second=harness(full);delete second.dependencies.planFuelPurchases;await assert.rejects(prepareAutomaticTripJourneys(full.current,full.batch,second.dependencies),/limit/);assert.equal(second.roads,0);
});
function sameDay(value){value.batch.overnight=null;return value;}
test('same-day null overnight retains one fresh no-source base with no hotel or road request',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const value of [sameDay(setup({pumps:0})),sameDay(evSetup({stations:0}))]){
  const before=structuredClone({current:value.current,batch:value.batch}),run=harness(value);delete run.dependencies.planFuelPurchases;
  const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);
  assert.deepEqual({current:value.current,batch:value.batch},before);assert.equal(result.plans.length,1);assert.equal(run.roads,0);assert.equal(run.prices,0);
  assert.deepEqual(result.search,{complete:true,candidateCount:1,routedCount:0,feasibleQuantityCount:0,infeasibleQuantityCount:0,hotelCombinationCount:1,stationPoolCount:0,scope:'retained-offer-station-order-gap-universe',expiry:time+900000});
  assert.equal(result.plans[0].snapshot.result.quoteToken,value.current.snapshot.result.quoteToken);assert.deepEqual(result.plans[0].stays,[]);assert.ok(Object.isFrozen(result));
 }
});
test('same-day petrol and EV enumerate every retained optional station subset and order',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const electric of [false,true])for(const count of [1,2]){
  const value=sameDay(electric?evSetup({stations:count}):setup({pumps:count})),run=harness(value);if(electric)delete run.dependencies.planFuelPurchases;
  const result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),expected=count===1?['','S1']:['','S1','S2','S1|S2','S2|S1'];
  assert.deepEqual(result.plans.map(signature).sort(),expected.sort());assert.equal(result.search.candidateCount,expected.length);assert.equal(result.search.hotelCombinationCount,1);assert.equal(result.search.routedCount,expected.length-1);assert.equal(run.prices,electric?0:expected.length-1);assert.equal(new Set(result.plans.map(row=>row.id)).size,expected.length);
 }
});
test('same-day insertion gaps retain exact declared breaks, meals, party, budget and rest assumptions',async t=>{
 t.mock.method(Date,'now',()=>time);const value=sameDay(setup({existing:[pause('meal-stop',2.8)],pumps:2}));
 value.current.snapshot.meals={version:1,meals:[{stopId:'meal-stop',point:structuredClone(value.current.snapshot.stops[0].point),intent:{meal:'dinner',localDate:'2026-10-02',timeZone:'Europe/Paris',start:'19:00',end:'21:00',minimumMinutes:15}}]};
 const before=structuredClone(value.current),run=harness(value),result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);
 assert.equal(result.search.candidateCount,11);assert.equal(result.search.routedCount,10);assert.equal(result.plans.length,11);
 const expected=['meal-stop','S1|meal-stop','meal-stop|S1','S2|meal-stop','meal-stop|S2','S1|S2|meal-stop','S1|meal-stop|S2','meal-stop|S1|S2','S2|S1|meal-stop','S2|meal-stop|S1','meal-stop|S2|S1'];
 assert.deepEqual(result.plans.map(signature).map(value=>value.replaceAll('TEST ONLY ','')).sort(),expected.sort());
 for(const plan of result.plans){assert.deepEqual(plan.snapshot.meals,before.snapshot.meals);assert.deepEqual(plan.snapshot.stops.find(row=>row.id==='meal-stop'),before.snapshot.stops[0]);assert.deepEqual(plan.schedule.stops.find(row=>row.stopId==='meal-stop'),before.schedule.stops[0]);assert.deepEqual(plan.energyDraft.stops.find(row=>row.id==='meal-stop'),before.energyDraft.stops[0]);assert.deepEqual(plan.settings,before.settings);assert.deepEqual(plan.journey.context.rules,before.journey.context.rules);assert.deepEqual(plan.journey.context.party,party);}
});
test('same-day null mode rejects every existing stay and malformed night contract before any source request',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const reservation of ['confirmed','planned']){const existing=stay('retained-night',1,2.8);existing.reservation=reservation;const value=sameDay(setup({existing:[existing]})),run=harness(value);await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),/invalid/);assert.equal(run.roads,0);assert.equal(run.prices,0);}
 for(const overnight of [undefined,{}, {nights:[]}]){const value=sameDay(setup());value.batch.overnight=overnight;const run=harness(value);await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),/invalid/);assert.equal(run.roads,0);}
});
test('same-day source expiry is road-derived and can only shorten with retained evidence',async t=>{
 t.mock.method(Date,'now',()=>time);const value=sameDay(setup({pumps:0}));delete value.current.sourceExpiry;const run=harness(value),result=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies);assert.equal(result.search.expiry,time+900000);
 const bounded=sameDay(setup({pumps:1}));bounded.current.sourceExpiry=iso(45000);const priced=harness(bounded,{priceExpiry:time+30000}),second=await prepareAutomaticTripJourneys(bounded.current,bounded.batch,priced.dependencies);assert.equal(second.search.expiry,time+30000);
 for(const mutate of [v=>v.current.snapshot.historical=true,v=>v.current.snapshot.result.quoteExpiresAt=iso(0),v=>v.current.sourceExpiry=iso(0),v=>v.batch.fuel.fuelRecord.sources[0].expiresAt=time]){const bad=sameDay(setup({pumps:1}));mutate(bad);const failed=harness(bad);await assert.rejects(prepareAutomaticTripJourneys(bad.current,bad.batch,failed.dependencies));assert.equal(failed.roads,0);assert.equal(failed.prices,0);}
});
test('same-day cancels or rejects changes during routing and bounds the full universe before requests',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const reason of ['cancel','profile','source','expiry']){const value=sameDay(setup({pumps:2})),controller=new AbortController(),run=harness(value,{onRoad:({index,setClock})=>{if(index!==1)return;if(reason==='cancel')controller.abort();if(reason==='profile')value.current.energyDraft.initial='8';if(reason==='source')value.batch.fuel.fuelRecord.sources[0].priceMilliEurosPerLitre++;if(reason==='expiry')setClock(time+600000);}});run.dependencies.signal=controller.signal;await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies));assert.equal(run.roads,1);assert.equal(run.prices,0);}
 for(const electric of [false,true]){const value=sameDay(electric?evSetup({existing:[pause('A',2.6),pause('B',2.7),pause('C',2.8)]}):setup({existing:[pause('A',2.6),pause('B',2.7),pause('C',2.8)]})),run=harness(value);await assert.rejects(prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),/searchLimit/);assert.equal(run.roads,0);assert.equal(run.prices,0);}
});
test('same-day generated base reaches the existing private kernel with exact retained meal timing and unknown costs',async t=>{
 t.mock.method(Date,'now',()=>time);const value=sameDay(setup({existing:[pause('meal-stop',2.8)],pumps:0})),route=value.current.snapshot.result.routes[0];
 route.durationSeconds=7200;route.legs.forEach(row=>{row.durationSeconds=3600;});value.current.energyDraft.initial='20';project(value.current);
 value.current.snapshot.meals={version:1,meals:[{stopId:'meal-stop',point:structuredClone(value.current.snapshot.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-02',timeZone:'Europe/Paris',start:'10:00',end:'11:00',minimumMinutes:15}}]};
 const run=harness(value),generated=await prepareAutomaticTripJourneys(value.current,value.batch,run.dependencies),request=automaticTripAssessmentRequest(generated.plans,{now:time});
 assert.deepEqual(request.candidates[0].journey.context.meals,value.current.snapshot.meals);
 const snapshot=generated.plans[0].snapshot,entry={request:{origin:snapshot.origin,destination:snapshot.destination,waypoints:snapshot.result.waypoints},routes:snapshot.result.routes,result:snapshot.result,expiresAt:generated.search.expiry};
 const assessment=await createItinerarySearchService({now:()=>time,getRouteEntry:()=>entry}).compare(request);
 assert.equal(assessment.plans.length,1);assert.equal(assessment.fullProductReady,false);assert.equal(assessment.totalTripCostCents,null);assert.ok(assessment.plans[0].unknownComponents.length);
 assert.deepEqual(assessment.plans[0].timingRows[0].mealTiming,{status:'fits',startInstant:'2026-10-02T08:00:00.000Z',endInstant:'2026-10-02T08:20:00.000Z',timingOnly:true});assert.equal(run.roads,0);assert.equal(run.prices,0);
 const conflicting=structuredClone(request);conflicting.candidates[0].journey.context.meals.meals[0].intent.start='10:30';const outside=await createItinerarySearchService({now:()=>time,getRouteEntry:()=>entry}).compare(conflicting);assert.equal(outside.status,'no-feasible');assert.deepEqual(outside.plans,[]);
});
