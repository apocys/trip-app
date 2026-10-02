import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareJointTripJourneys} from '../public/joint-trip-journeys.mjs';
import {overnightHotelChoices} from '../public/overnight-alternatives.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {captureItineraryPlan,itineraryCollectedHotelOptions,itineraryComparisonRequest} from '../public/itinerary-comparison-ui.mjs';
import {journeyRequestFromDraft} from '../public/energy-plan-ui.mjs';
import {scheduleForStops} from '../public/trip-schedule.mjs';
import {FUEL_ENERGY_SOURCE} from '../public/fuel-energy.mjs';
import {createEnergyTripService} from '../server/energy-trip.mjs';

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
function setup({existing=[],candidates=2}={}){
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

test('two new nights and three selected refills form detached complete candidates in declared driving order',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup(),before=structuredClone(value),run=harness(value);
 const plans=await prepareJointTripJourneys(value.current,value.batch,run.dependencies);
 assert.equal(plans.length,2);assert.equal(run.roads,4);assert.equal(run.prices,2);assert.deepEqual(value,before);
 for(const [index,plan] of plans.entries()){
  assert.equal(plan.energyDraft.joint,true);assert.equal(plan.mode,undefined);assert.ok(Object.isFrozen(plan));
  assert.deepEqual(plan.snapshot.stops.map(row=>row.kind),['break','stay','break','stay','break']);
  assert.deepEqual(plan.snapshot.stops.filter(row=>row.kind==='break').map(row=>row.point),value.batch.fuel.fuelRecord.sources.map(row=>row.point));
  assert.deepEqual(plan.stays.map(row=>row.quote.hotelId),[`hotel-0-${index+1}`,`hotel-1-${index+1}`]);
  assert.ok(plan.stays.every(row=>row.quote.childAges[0]===7&&row.quote.guestNationality==='FR'&&!Object.hasOwn(row.quote,'totalCents')));
  assert.deepEqual(plan.journey.energy.fuelPrices.map(row=>row.stationId),value.batch.fuel.stationIds);
  assert.deepEqual(run.assessments[index].request.stops.flatMap((row,i)=>row.energyRequired?[i]:[]),[0,2,4]);
  const purchases=plan.journey.energy.stops.flatMap(row=>row.energyOffers.map(offer=>offer.purchaseMilliUnits));assert.equal(purchases.reduce((a,b)=>a+b,0),2000);assert.ok(purchases.every(row=>row>0));
  assert.equal(run.assessments[index].result.terminalMilliUnits,5000);assert.equal(run.assessments[index].result.search.complete,true);assert.equal(run.assessments[index].result.payableQuote,false);
  assert.deepEqual(plan.schedule.stops.filter(row=>row.nextDepartureLocal).map(row=>row.nextDepartureLocal),['2026-10-03T08:15','2026-10-04T08:15']);
  assert.deepEqual(plan.settings,before.current.settings);assert.deepEqual(plan.journey.energy.vehicle,before.current.journey.energy.vehicle);assert.equal(plan.expiry,time+500000);
  assert.deepEqual(plan.snapshot.result.waypoints,plan.snapshot.stops.map(row=>row.point));assert.equal(plan.snapshot.result.quoteToken,plan.journey.energy.quoteToken);
 }
 assert.equal(itineraryComparisonRequest(plans,{now:time}).candidates.length,2);
});

test('all night and combined road starts share one rate limit across three final candidates',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({candidates:3}),run=harness(value);
 const plans=await prepareJointTripJourneys(value.current,value.batch,run.dependencies);
 assert.equal(plans.length,3);assert.equal(run.roads,6);assert.equal(run.prices,3);assert.deepEqual(run.starts,Array.from({length:6},(_,i)=>time+i*1000));
 assert.equal(itineraryComparisonRequest(plans,{now:time}).candidates.length,3);
});

test('confirmed stay exact quote timing window and extra fee survive new night and interleaved purchases',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({existing:[pause('locked-break',2.9),stay('locked-night',2,2.65)]});
 const record=value.batch.overnight.hotelRecords[1];record.result.hotels[0].coordinates=[2.65,48];record.result.detailExpiresAt=iso(45000);
 const options=itineraryCollectedHotelOptions(value.batch.overnight.hotelRecords,value.current.snapshot.stops,{now:time});value.current.staySelections={'locked-night':options[0].key};value.batch.fuel.hotelOptions=options;
 for(const proposal of value.batch.overnight.proposals){proposal.nights[0].beforeStopId='locked-night';proposal.nights[1].choiceKey=null;}
 value.current.energyDraft.stops[1].cost='12.34';value.current.energyDraft.stops[1].window={required:true,earliest:'2026-10-03T16:00',latest:'2026-10-03T22:00',allowWait:true,open:true};project(value.current);
 const before=structuredClone(value.current),run=harness(value),plans=await prepareJointTripJourneys(value.current,value.batch,run.dependencies);
 for(const plan of plans){
  assert.deepEqual(plan.snapshot.stops.filter(row=>row.id.startsWith('locked-')),before.snapshot.stops);assert.deepEqual(plan.energyDraft.stops.filter(row=>row.id.startsWith('locked-')),before.energyDraft.stops);assert.deepEqual(plan.schedule.stops.filter(row=>row.stopId.startsWith('locked-')),before.schedule.stops);
  assert.deepEqual(plan.stays.find(row=>row.stopId==='locked-night').quote,options[0].quote);assert.equal(plan.expiry,time+45000);
  assert.equal(plan.snapshot.stops.filter(row=>row.kind==='stay').length,2);assert.equal(plan.snapshot.stops.findIndex(row=>row.id==='locked-night')-plan.snapshot.stops.findIndex(row=>row.point.label==='TEST ONLY station 2'),1);
 }
 assert.deepEqual(value.current,before);
});

test('unknown stay and refill extras remain unknown and source room prices are never duplicated',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({candidates:1});value.batch.overnight.nightAssumptions[1].extraCostCents=123;
 const run=harness(value),[plan]=await prepareJointTripJourneys(value.current,value.batch,run.dependencies);
 assert.deepEqual(plan.energyDraft.stops.filter(row=>row.stopKind==='stay').map(row=>row.cost),['','1.23']);
 assert.deepEqual(plan.journey.energy.stops.filter(row=>!row.energyRequired).map(row=>row.costs),[[{id:'other-stop',cents:null}],[{id:'other-stop',cents:123}]]);
 assert.ok(plan.journey.energy.stops.every(row=>row.costs.every(cost=>cost.id!=='hotel-quote')));
 assert.ok(plan.journey.energy.fuelPrices.every(row=>row.extraCostCents===null));assert.ok(plan.journey.energy.stops.filter(row=>row.energyRequired).every(row=>row.costs[0].cents===0&&row.energyOffers[0].costCents===null));
 assert.ok(run.assessments[0].result.fuelPrices.every(row=>row.unknownComponents.includes('extra-cost')));
});

test('invalid fuel selection declarations and placement order fail before any provider road call',async t=>{
 t.mock.method(Date,'now',()=>time);
 const mutations=[v=>v.batch.placements.reverse(),v=>v.batch.placements[0].position='end',v=>v.batch.placements[1].position='night:absent',v=>v.batch.placements[0].extra=true,v=>v.batch.placements.pop(),v=>{delete v.batch.placements[0];},v=>v.batch.fuel.stationIds[1]='station-1',v=>v.batch.fuel.stationIds[1]='absent',v=>v.batch.fuel.fuelRecord.sources[0].fuel='Gazole',v=>v.batch.fuel.compatible=false,v=>v.batch.fuel.serviceMinutes=61,v=>v.batch.fuel.breakMinutes=1441,v=>v.batch.fuel.extraCostCents=-1,v=>v.batch.fuel.purchaseMode='minimum-terminal',v=>v.batch.fuel.purchaseMilliUnits=1000,v=>v.batch.overnight.nightAssumptions[0].restMinutes=1.5,v=>v.batch.overnight.nightAssumptions[0].nextDepartureTime='24:00',v=>v.current.mode='roads-stays',v=>v.current.energyDraft.joint=false,v=>v.current.energyDraft.capacity='54'];
 for(const mutate of mutations){const value=setup();mutate(value);const run=harness(value);await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies),undefined,mutate.toString());assert.equal(run.roads,0,mutate.toString());assert.equal(run.prices,0);}
});

test('later whole-road or private-price failure rejects the entire candidate batch',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const stage of ['night-road','combined-road','private-price']){
  const value=setup(),before=structuredClone(value.current);let run;
  run=harness(value,{onRoad:({index})=>{if(index===(stage==='night-road'?2:4)&&stage!=='private-price')throw new Error('TEST ONLY later road failure');},onPrice:({index,result})=>{if(stage==='private-price'&&index===2)result.purchases[0].purchaseMilliUnits++;}});
  await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies));assert.deepEqual(value.current,before);assert.equal(run.roads,stage==='night-road'?2:4);assert.equal(run.prices,stage==='night-road'?0:stage==='combined-road'?1:2);
 }
});

test('cancellation profile source and placement edits at every await discard all proposals',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const stage of ['night-road','combined-road','private-price'])for(const reason of ['abort','profile','source','placements','isCurrent','expiry']){
  const value=setup({candidates:1}),controller=new AbortController();let valid=true;
  const change=({setClock})=>{if(reason==='abort')controller.abort();if(reason==='profile')value.current.settings.preferences.totalBudgetCents++;if(reason==='source')value.batch.fuel.fuelRecord.sources[0].priceMilliEurosPerLitre++;if(reason==='placements')value.batch.placements[0].position='end';if(reason==='isCurrent')valid=false;if(reason==='expiry')setClock(time+500000);};
  const run=harness(value,{onRoad:details=>{if(details.index===(stage==='night-road'?1:2)&&stage!=='private-price')change(details);},onPrice:details=>{if(stage==='private-price')change(details);}});
  Object.assign(run.dependencies,{signal:controller.signal,isCurrent:()=>valid});await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies),undefined,stage+' '+reason);
  assert.equal(run.roads,stage==='night-road'?1:2);assert.equal(run.prices,stage==='private-price'?1:0);
 }
});

test('original and private source deadlines clamp the final batch and cannot be renewed',async t=>{
 t.mock.method(Date,'now',()=>time);
 const original=setup();original.current.sourceExpiry=iso(15000);const first=harness(original),plans=await prepareJointTripJourneys(original.current,original.batch,first.dependencies);assert.ok(plans.every(plan=>plan.expiry===time+15000));
 const privatePrice=setup(),second=harness(privatePrice,{priceExpiry:time+30000}),limited=await prepareJointTripJourneys(privatePrice.current,privatePrice.batch,second.dependencies);assert.ok(limited.every(plan=>plan.expiry===time+30000));
 for(const mutate of [v=>v.batch.fuel.fuelRecord.expiry=time,v=>v.batch.fuel.fuelRecord.sources[0].expiresAt=time,v=>v.batch.overnight.areas.expiry=time,v=>v.batch.overnight.hotelRecords[0].result.hotels[0].pointExpiresAt=iso(0),v=>v.current.sourceExpiry=iso(0)]){const value=setup();mutate(value);const run=harness(value);await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies));assert.equal(run.roads,0);}
});

test('global three-candidate and eight-stop capacity is checked before intermediate requests',async t=>{
 t.mock.method(Date,'now',()=>time);
 const value=setup(),base=captureItineraryPlan(value.current,{},[],{now:time});value.batch.existingPlans=[{...base,id:'kept-a'},{...base,id:'kept-b'}];value.batch.fuel.existingPlans=value.batch.existingPlans;value.batch.overnight.existingPlans=value.batch.existingPlans;
 const run=harness(value);await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies));assert.equal(run.roads,0);
 const tooManyStops=setup({existing:Array.from({length:4},(_,i)=>pause('locked-'+i,2.7+i*.02))}),full=harness(tooManyStops);await assert.rejects(prepareJointTripJourneys(tooManyStops.current,tooManyStops.batch,full.dependencies));assert.equal(full.roads,0);
 const allowed=setup({candidates:1}),other=setup({existing:[pause('kept-stop',2.8)]});const retained=captureItineraryPlan(allowed.current,{},[],{now:time}),otherRetained=captureItineraryPlan(other.current,{},[],{now:time});allowed.batch.existingPlans=[{...retained,id:'kept-a'},{...otherRetained,id:'kept-b'}];allowed.batch.fuel.existingPlans=allowed.batch.existingPlans;allowed.batch.overnight.existingPlans=allowed.batch.existingPlans;
 const ready=harness(allowed),plans=await prepareJointTripJourneys(allowed.current,allowed.batch,ready.dependencies);assert.equal(plans.length,1);assert.equal(ready.roads,2);assert.equal(itineraryComparisonRequest([...allowed.batch.existingPlans,...plans],{now:time}).candidates.length,3);
});

test('the default private endpoint sends only the captured whole-road request and abort signal',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({candidates:1}),run=harness(value),controller=new AbortController();let calls=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls++;assert.equal(url,'/api/fuel-purchase-plan');assert.equal(options.method,'POST');assert.deepEqual(options.headers,{'Content-Type':'application/json'});assert.equal(options.signal,controller.signal);
  const request=JSON.parse(options.body);assert.equal(request.quoteToken,run.requests.length?String(run.roads).padStart(32,'r'):null);assert.equal(request.fuelPrices.length,3);assert.equal(request.stops.length,5);assert.ok(request.fuelPrices.every(row=>!Object.hasOwn(row,'priceMilliEurosPerLitre')));
  const response=await run.dependencies.planFuelPurchases(request,{signal:options.signal});return {ok:true,json:async()=>response};
 });
 const {planFuelPurchases:unused,...dependencies}=run.dependencies;const plans=await prepareJointTripJourneys(value.current,value.batch,{...dependencies,signal:controller.signal});assert.equal(plans.length,1);assert.equal(calls,1);assert.equal(run.prices,1);
});

test('cancellation and source changes during the global pacing wait prevent the next road request',async t=>{
 t.mock.method(Date,'now',()=>time);
 for(const candidates of [1,2])for(const reason of ['abort','source','profile','expiry']){
  const value=setup({candidates}),controller=new AbortController(),run=harness(value);let clock=time;
  Object.assign(run.dependencies,{now:()=>clock,signal:controller.signal,wait:async ms=>{clock+=ms;if(ms<=0)return;if(reason==='abort')controller.abort();if(reason==='source')value.batch.overnight.hotelRecords[0].result.hotels[0].coordinates=[2.95,48];if(reason==='profile')value.current.energyDraft.initial='5.5';if(reason==='expiry')clock=time+500000;}});
  await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies));assert.equal(run.roads,1);assert.equal(run.prices,0);
 }
});

test('an early final version expiring before the next road blocks all later work and publication',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup(),run=harness(value,{priceExpiry:time+2500});
 await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies),/expired/);assert.equal(run.roads,3);assert.equal(run.prices,1);assert.deepEqual(run.starts,[time,time+1000,time+2000]);
});

test('opaque confirmed-stay selections reconstruct without relying on stale live field keys',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup({existing:[stay('locked-night',2,2.65)],candidates:1}),record=value.batch.overnight.hotelRecords[1];record.result.hotels[0].coordinates=[2.65,48];record.result.detailExpiresAt=iso(25000);
 const options=itineraryCollectedHotelOptions(value.batch.overnight.hotelRecords,value.current.snapshot.stops,{now:time});value.current.stays=[{stopId:'locked-night',quote:options[0].quote}];delete value.current.staySelections;value.batch.fuel.hotelOptions=options;
 value.batch.overnight.proposals[0].nights[0].beforeStopId='locked-night';value.batch.overnight.proposals[0].nights[1].choiceKey=null;
 const run=harness(value),[plan]=await prepareJointTripJourneys(value.current,value.batch,run.dependencies);assert.deepEqual(plan.stays.find(row=>row.stopId==='locked-night'),value.current.stays[0]);assert.equal(plan.expiry,time+25000);
});

test('a selected fuel point colliding with a proposed hotel fails before requesting any roads',async t=>{
 t.mock.method(Date,'now',()=>time);const value=setup();value.batch.fuel.fuelRecord.sources[0].point.coordinates=[...value.batch.overnight.hotelRecords[0].result.hotels[0].coordinates];
 const run=harness(value);await assert.rejects(prepareJointTripJourneys(value.current,value.batch,run.dependencies),/duplicate/);assert.equal(run.roads,0);assert.equal(run.prices,0);
});
