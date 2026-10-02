import test from 'node:test';
import assert from 'node:assert/strict';
import * as energyUi from '../public/energy-plan-ui.mjs';
import {parseEnergyDecimal,energyRequestFromDraft,journeyRequestFromDraft,arrivalWindowsFromDraft} from '../public/energy-plan-ui.mjs';
import {normalizeEnergyItinerary} from '../shared/energy-itinerary.mjs';

const stop=()=>({id:'stop-1',point:{label:'A real-looking TEST ONLY street',coordinates:[2.3,48.8]},kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null});
const snapshot=()=>({selectedRouteId:'road-1',result:{dataMode:'provider-reference',quoteToken:'test-ticket',quoteExpiresAt:new Date(Date.now()+60000).toISOString(),waypoints:[stop().point],routes:[{id:'road-1'},{id:'road-2'}]}});
const draft=()=>({capacity:'55',initial:'20.125',reserve:'5',consumption:'6,5',minimum:'5',timeValue:'20.25',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',stops:[{id:'stop-1',pause:'0',cost:'',required:false,offers:[{id:'manual-1',quantity:'10.125',from:'',price:'20.35',duration:'5'}]}]});
test('decimal inputs project exact milliunits and cents without exponent, rounding or silent zero',()=>{
 assert.equal(parseEnergyDecimal('20.125'),20125);assert.equal(parseEnergyDecimal('6,5'),6500);assert.equal(parseEnergyDecimal('0'),0);assert.equal(parseEnergyDecimal(' 1.23 ',2),123);
 for(const value of ['',' ','1e2','+1','-1','1.0001','1,2.3','.2','NaN','Infinity'])assert.equal(parseEnergyDecimal(value),null,value);
 assert.equal(parseEnergyDecimal('1.001',2),null);assert.equal(parseEnergyDecimal('10',0,9),null);
});
test('manual transaction request preserves every source route and exact ordered human point',()=>{
 const input=draft(),copy=structuredClone(input),body=energyRequestFromDraft(snapshot(),'petrol',[stop()],input);
 assert.deepEqual(body.routeIds,['road-1','road-2']);assert.equal(body.vehicle.initialMilliUnits,20125);assert.equal(body.vehicle.consumptionMilliUnitsPer100Km,6500);assert.equal(body.ranking.valueOfTimeCentsPerHour,2025);assert.equal(body.ranking.maxExtraSeconds,null);
 assert.equal(body.stops[0].elapsedSeconds,0);assert.equal(body.stops[0].costs[0].cents,null);assert.deepEqual(body.stops[0].point,stop().point);
 assert.deepEqual(body.stops[0].energyOffers[0],{id:'manual-1',purchaseMilliUnits:10125,fromMilliUnits:null,durationSeconds:300,costCents:2035,unknownComponents:[]});assert.deepEqual(input,copy);
 const kernel={version:1,vehicle:body.vehicle,terminal:body.terminal,ranking:body.ranking,candidates:[{id:'road-1',legs:[{distanceMeters:1000,durationSeconds:100},{distanceMeters:1000,durationSeconds:100}],routeCosts:[],stops:body.stops.map(({point,...value})=>value)}]};
 assert.deepEqual(normalizeEnergyItinerary(kernel).vehicle,body.vehicle);
});
test('blank required assumptions and fractional minutes remain missing rather than defaults',()=>{
 for(const field of ['capacity','initial','reserve','consumption','minimum','timeValue']){const value=draft();value[field]='';assert.throws(()=>energyRequestFromDraft(snapshot(),'diesel',[stop()],value),error=>error.fields.includes(field));}
 for(const [path,value]of [['pause','0.5'],['pause',''],['cost','1.001']]){const input=draft();input.stops[0][path]=value;assert.throws(()=>energyRequestFromDraft(snapshot(),'petrol',[stop()],input));}
 const input=draft();input.stops[0].offers[0].price='';assert.equal(energyRequestFromDraft(snapshot(),'petrol',[stop()],input).stops[0].energyOffers[0].costCents,null);
});
test('EV options require exact starting kWh and never reinterpret fuel transactions',()=>{
 const input=draft();assert.throws(()=>energyRequestFromDraft(snapshot(),'ev',[stop()],input),error=>error.fields.includes('stop.0.offer.0.from'));
 input.stops[0].offers[0].from='8.123';const body=energyRequestFromDraft(snapshot(),'ev',[stop()],input);assert.equal(body.stops[0].energyOffers[0].fromMilliUnits,8123);
 input.stops[0].offers[0].from='50';assert.throws(()=>energyRequestFromDraft(snapshot(),'ev',[stop()],input),error=>error.fields.includes('stop.0.offer.0.quantity'));
});
test('inventory valuation is explicit and distinct from reserve and purchase amounts',()=>{
 const input=draft();input.mode='explicit-inventory-value';assert.throws(()=>energyRequestFromDraft(snapshot(),'petrol',[stop()],input),error=>error.fields.includes('inventoryPrice'));
 input.inventoryPrice='1.999';input.maxExtra='30';const body=energyRequestFromDraft(snapshot(),'petrol',[stop()],input);assert.equal(body.terminal.inventoryPriceMilliEurosPerUnit,1999);assert.equal(body.ranking.maxExtraSeconds,1800);
 input.initial='56';assert.throws(()=>energyRequestFromDraft(snapshot(),'petrol',[stop()],input),error=>error.fields.includes('initial'));
});
test('missing, historical, expired or mismatched source routes cannot be assessed',()=>{
 for(const change of [value=>value.historical=true,value=>value.result.quoteToken='',value=>value.result.quoteExpiresAt='2020-01-01T00:00:00Z',value=>value.result.dataMode='demo',value=>value.result.waypoints=[],value=>value.result.routes.push({id:'road-1'})]){const value=snapshot();change(value);assert.throws(()=>energyRequestFromDraft(value,'petrol',[stop()],draft()),/source/);}
});

const planning=(list=[stop()])=>({departureDate:'2026-10-01',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:list.map(s=>({stopId:s.id,breakMinutes:s.kind==='break'?30:null,nextDepartureLocal:s.kind==='stay'?'2026-10-02T09:00':null}))},party:{adults:2,children:0,rooms:1},preferences:{maxContinuousDrivingMinutes:120,maxDailyDrivingHours:6},stops:list});
const jointDraft=()=>({...draft(),joint:true,priorContinuous:'0',priorDaily:'90',minimumBreak:'15',minimumOvernight:'480'});
test('joint request inherits timing and driving preferences without duplicating break activity or rest',()=>{
 const d=jointDraft();d.stops[0].pause='';const p=planning(),before=structuredClone(p),body=journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,p);
 assert.equal(body.energy.stops[0].elapsedSeconds,0);assert.deepEqual(body.context.restSeconds,[{stopId:'stop-1',seconds:1800}]);assert.equal(body.context.initialContinuousDrivingSeconds,0);assert.equal(body.context.initialDailyDrivingSeconds,5400);
 assert.deepEqual(body.context.rules,{maxContinuousDrivingSeconds:7200,maxDailyDrivingSeconds:21600,minimumBreakSeconds:900,minimumOvernightRestSeconds:28800});assert.deepEqual(p,before);assert.equal(d.stops[0].pause,'');
 p.schedule.stops[0].breakMinutes=null;assert.equal(journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,p).context.restSeconds[0].seconds,null);
});
test('joint stay activity and explicit rest remain separate, and missing driving never becomes zero',()=>{
 const stay={...stop(),kind:'stay',checkin:'2026-10-01',checkout:'2026-10-02'},p=planning([stay]),d=jointDraft();d.stops[0].pause='20';d.stops[0].rest='480';
 let body=journeyRequestFromDraft(snapshot(),'petrol',[stay],d,p);assert.equal(body.energy.stops[0].elapsedSeconds,1200);assert.equal(body.context.restSeconds[0].seconds,28800);
 for(const key of ['priorContinuous','priorDaily','minimumBreak','minimumOvernight']){const missing=structuredClone(d);missing[key]='';assert.throws(()=>journeyRequestFromDraft(snapshot(),'petrol',[stay],missing,p),e=>e.fields.includes(key));}
 d.stops[0].rest='';assert.throws(()=>journeyRequestFromDraft(snapshot(),'petrol',[stay],d,p),e=>e.fields.includes('stop.0.rest'));
 d.stops[0].rest='0';assert.equal(journeyRequestFromDraft(snapshot(),'petrol',[stay],d,p).context.restSeconds[0].seconds,0);
});
test('joint projection rejects detached metadata and unsupported limits without modifying energy-only behavior',()=>{
 const p=planning(),d=jointDraft();p.stops[0].reservation='confirmed';assert.throws(()=>journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,p),/timing/);
 const other=planning();other.preferences.maxContinuousDrivingMinutes=60;assert.throws(()=>journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,other),/timing/);
 assert.deepEqual(energyRequestFromDraft(snapshot(),'petrol',[stop()],d),energyRequestFromDraft(snapshot(),'petrol',[stop()],draft()));
});

test('joint prior counters and qualification thresholds are bounded before a request',()=>{
 const d=jointDraft(),p=planning();d.priorContinuous='100';d.priorDaily='90';assert.throws(()=>journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,p),e=>e.fields.includes('priorContinuous'));
 d.priorContinuous='0';d.minimumOvernight='1441';assert.throws(()=>journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,p),e=>e.fields.includes('minimumOvernight'));
 d.minimumOvernight='1440';assert.equal(journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,p).context.rules.minimumOvernightRestSeconds,86400);
});

const windowDraft=()=>({required:false,earliest:'',latest:'',allowWait:false});
test('optional arrival windows project exact ordered local sidecars and explicitly unknown required bounds',()=>{
 const d=jointDraft();d.stops[0].window={...windowDraft(),earliest:'bad ignored draft',latest:'2026-10-01T08:00',allowWait:true};d.destinationWindow=windowDraft();
 let result=arrivalWindowsFromDraft([stop()],d);assert.deepEqual(result,{version:1,stops:[{stopId:'stop-1',required:false,earliestLocal:null,latestLocal:null,allowWait:false}],destination:{required:false,earliestLocal:null,latestLocal:null,allowWait:false}});
 d.stops[0].window={...windowDraft(),required:true};result=arrivalWindowsFromDraft([stop()],d);assert.deepEqual(result.stops[0],{stopId:'stop-1',required:true,earliestLocal:null,latestLocal:null,allowWait:false});
 d.destinationWindow={required:true,earliest:'2026-10-01T12:00',latest:'2026-10-01T13:00',allowWait:true};const p=planning();p.schedule.timeZone='Europe/Madrid';const body=journeyRequestFromDraft(snapshot(),'petrol',[stop()],d,p);assert.equal(body.context.schedule.timeZone,'Europe/Madrid');assert.deepEqual(body.context.arrivalWindows.destination,{required:true,earliestLocal:'2026-10-01T12:00',latestLocal:'2026-10-01T13:00',allowWait:true});
 assert.equal(energyRequestFromDraft(snapshot(),'petrol',[stop()],d).arrivalWindows,undefined);
});
test('arrival-window projection rejects coerced flags and malformed local minutes but leaves DST resolution to the server',()=>{
 const d=jointDraft();d.destinationWindow={...windowDraft(),required:true};
 for(const key of ['required','allowWait']){const bad=structuredClone(d);bad.destinationWindow[key]='true';assert.throws(()=>arrivalWindowsFromDraft([stop()],bad),e=>e.fields.includes('destinationWindow.'+key));}
 for(const value of ['2026-02-30T09:00','2026-10-01T09:00:30','2026-10-01T09:00Z','2026-10-01T24:00','1900-01-01T00:00']){d.destinationWindow.earliest=value;assert.throws(()=>arrivalWindowsFromDraft([stop()],d),e=>e.fields.includes('destinationWindow.earliest'));}
 d.destinationWindow.earliest='2026-03-29T02:30';assert.equal(arrivalWindowsFromDraft([stop()],d).destination.earliestLocal,'2026-03-29T02:30');
 const second={...stop(),id:'stop-2'},ordered=[second,stop()];d.stops.push({...d.stops[0],id:'stop-2',window:{required:true,earliest:'2026-10-01T09:00',latest:'2026-10-01T10:00',allowWait:false}});assert.deepEqual(arrivalWindowsFromDraft(ordered,d).stops.map(row=>row.stopId),['stop-2','stop-1']);
});


test('cash cap projection preserves exact cents including zero and unlimited legacy requests',()=>{
 const source=snapshot(),input=draft(),legacy=energyRequestFromDraft(source,'petrol',[stop()],input);
 for(const maxCashCostCents of [0,1,2035,1000000000]){
  const result=energyRequestFromDraft(source,'petrol',[stop()],input,{maxCashCostCents});
  assert.equal(result.ranking.maxCashCostCents,maxCashCostCents);
  assert.deepEqual({...result,ranking:legacy.ranking},legacy);
 }
 for(const maxCashCostCents of [null,undefined])assert.deepEqual(energyRequestFromDraft(source,'petrol',[stop()],input,{maxCashCostCents}),legacy);
 assert.equal(input.maxCashCostCents,undefined);
});
test('invalid caps cannot silently become unlimited or pass to an assessment',()=>{
 for(const maxCashCostCents of [-1,0.5,1000000001,Number.MAX_SAFE_INTEGER,NaN,Infinity,'100',true,{}])
  assert.throws(()=>energyRequestFromDraft(snapshot(),'petrol',[stop()],draft(),{maxCashCostCents}),error=>error.fields.includes('tripBudget'));
});
test('joint energy requests inherit the main cash cap without changing captured preferences',()=>{
 const context=planning();context.preferences.totalBudgetCents=2035;
 const before=structuredClone(context),input=jointDraft();
 assert.equal(journeyRequestFromDraft(snapshot(),'petrol',[stop()],input,context).energy.ranking.maxCashCostCents,2035);
 assert.deepEqual(context,before);assert.equal(input.maxCashCostCents,undefined);
 context.preferences.totalBudgetCents=NaN;
 assert.throws(()=>journeyRequestFromDraft(snapshot(),'petrol',[stop()],input,context),error=>error.fields.includes('tripBudget'));
});
const budgetResponse=(cap=2035,subtotals=[2035])=>{
 const plans=subtotals.map((knownSubtotalCents,index)=>({planId:'plan-'+index,knownSubtotalCents,totalTripCostCents:null,eligible:false,budgetStatus:knownSubtotalCents>cap?'exceeded':'unverified'}));
 const status=plans.length&&plans.every(plan=>plan.budgetStatus==='exceeded')?'exceeded':'unverified';
 return {status:'ready',plans,budget:{maxCashCostCents:cap,status,scope:'whole-trip-cash'},recommendedPlanId:null,cheapestPlanId:null,completeComparable:false,recommendationBasis:'cash-budget-'+status,search:{exhaustive:true}};
};
test('whole trip cap guard accepts only lower-bound rejection or explicitly unverified results',()=>{
 assert.equal(typeof energyUi.energyBudgetResponseCurrent,'function');
 for(const [cap,subtotals] of [[0,[0]],[0,[1]],[2035,[2035]],[2035,[2036]],[2035,[0,9999]],[2035,[]]])
  assert.equal(energyUi.energyBudgetResponseCurrent(budgetResponse(cap,subtotals),cap),true);
 assert.equal(energyUi.energyBudgetResponseCurrent({},undefined),true);
 assert.equal(energyUi.energyBudgetResponseCurrent({},null),true);
});
test('whole trip cap guard rejects stale limits, claimed winners and malformed subtotal evidence',()=>{
 assert.equal(typeof energyUi.energyBudgetResponseCurrent,'function');
 const changes=[r=>delete r.budget,r=>r.budget.maxCashCostCents=2036,r=>r.budget.scope='energy-only',r=>r.budget.status='within-declared-costs',r=>r.recommendedPlanId='plan-0',r=>r.cheapestPlanId='plan-0',r=>r.completeComparable=true,r=>r.recommendationBasis='cash-budget-exceeded',r=>r.plans[0].budgetStatus='exceeded',r=>r.plans[0].eligible=true,r=>r.plans[0].knownSubtotalCents=-1,r=>r.plans[0].knownSubtotalCents=0.5,r=>delete r.plans[0].totalTripCostCents,r=>r.plans[0].totalTripCostCents=2035];
 for(const change of changes){const response=budgetResponse();change(response);assert.equal(energyUi.energyBudgetResponseCurrent(response,2035),false,change.toString());}
 for(const cap of [NaN,-1,'2035',1000000001])assert.equal(energyUi.energyBudgetResponseCurrent(budgetResponse(),cap),false);
});
test('search-limited over-budget witnesses cannot imply an exhaustive budget rejection',()=>{
 assert.equal(typeof energyUi.energyBudgetResponseCurrent,'function');
 const response=budgetResponse(0,[1]);response.status='search-limit';response.search.exhaustive=false;
 assert.equal(energyUi.energyBudgetResponseCurrent(response,0),false);
 response.budget.status='unverified';response.recommendationBasis='cash-budget-unverified';
 assert.equal(energyUi.energyBudgetResponseCurrent(response,0),true);
});

const activityDraft=(list=[stop()])=>({joint:true,stops:list.map(s=>({id:s.id,pointIdentity:JSON.stringify(s.point),stopKind:s.kind,pause:'0',rest:'480',required:true,offers:[{id:'declared-purchase',duration:'10'}]}))});
test('primary activity projection includes required purchase minutes without claiming fuel work is rest',()=>{
 assert.equal(typeof energyUi.declaredJourneyActivity,'function');
 const input=activityDraft(),before=structuredClone(input);
 assert.deepEqual(energyUi.declaredJourneyActivity(input,[stop()]),[{stopId:'stop-1',seconds:600}]);
 assert.deepEqual(input,before);
 input.stops[0].offers[0].duration='15';assert.deepEqual(energyUi.declaredJourneyActivity(input,[stop()]),[{stopId:'stop-1',seconds:900}]);
 input.stops[0].pause='120';input.stops[0].rest='0';assert.deepEqual(energyUi.declaredJourneyActivity(input,[stop()]),[{stopId:'stop-1',seconds:900}]);
 input.stops[0].offers[0].duration='0';assert.deepEqual(energyUi.declaredJourneyActivity(input,[stop()]),[{stopId:'stop-1',seconds:0}]);
});
test('stay activity is added once to a required purchase and stays separate from explicit overnight rest',()=>{
 const stay={...stop(),kind:'stay',checkin:'2026-10-01',checkout:'2026-10-02'},input=activityDraft([stay]);input.stops[0].pause='20';
 assert.deepEqual(energyUi.declaredJourneyActivity(input,[stay]),[{stopId:'stop-1',seconds:1800}]);
 input.stops[0].rest='';assert.deepEqual(energyUi.declaredJourneyActivity(input,[stay]),[{stopId:'stop-1',seconds:1800}]);
 input.stops[0].offers=[];input.stops[0].required=false;assert.deepEqual(energyUi.declaredJourneyActivity(input,[stay]),[{stopId:'stop-1',seconds:1200}]);
 for(const pause of ['',null,'0.5','1e2','-1','525601']){input.stops[0].pause=pause;assert.deepEqual(energyUi.declaredJourneyActivity(input,[stay]),[{stopId:'stop-1',seconds:null}]);}
});
test('optional, multiple, missing and invalid purchase declarations leave primary activity unconfirmed',()=>{
 for(const mutate of [d=>d.stops[0].required=false,d=>d.stops[0].required='true',d=>d.stops[0].offers.push({duration:'2'}),d=>d.stops[0].offers=[],d=>d.stops[0].offers=null,d=>d.stops[0].offers[0].duration='',d=>d.stops[0].offers[0].duration='0.5',d=>d.stops[0].offers[0].duration='1e2',d=>d.stops[0].offers[0].duration='525601']){
  const input=activityDraft();mutate(input);assert.deepEqual(energyUi.declaredJourneyActivity(input,[stop()]),[{stopId:'stop-1',seconds:null}],mutate.toString());
 }
 const input=activityDraft();input.stops[0].required=false;input.stops[0].offers=[];assert.deepEqual(energyUi.declaredJourneyActivity(input,[stop()]),[{stopId:'stop-1',seconds:0}]);
});
test('activity projection binds every row to ordered current stop identity and kind',()=>{
 const second={...stop(),id:'stop-2',point:{label:'TEST ONLY second street',coordinates:[2.4,48.8]}},list=[second,stop()],input=activityDraft(list);input.stops[0].offers[0].duration='5';
 assert.deepEqual(energyUi.declaredJourneyActivity(input,list),[{stopId:'stop-2',seconds:300},{stopId:'stop-1',seconds:600}]);
 for(const mutate of [d=>d.stops[0].id='detached',d=>d.stops[0].pointIdentity='detached',d=>d.stops[0].stopKind='stay',d=>d.stops=[],d=>d.stops.push(structuredClone(d.stops[0]))]){
  const d=activityDraft();mutate(d);assert.deepEqual(energyUi.declaredJourneyActivity(d,[stop()]),[{stopId:'stop-1',seconds:null}],mutate.toString());
 }
 const renamed={...stop(),point:{...stop().point,label:'TEST ONLY edited street'}};assert.deepEqual(energyUi.declaredJourneyActivity(activityDraft(),[renamed]),[{stopId:'stop-1',seconds:null}]);
});
test('legacy energy-only drafts do not change primary timetable activity',()=>{
 for(const input of [null,{},draft(),{...activityDraft(),joint:false},{...activityDraft(),joint:'true'}])assert.deepEqual(energyUi.declaredJourneyActivity(input,[stop()]),[]);
});
test('combined declared stay and purchase activity obeys the primary schedule bound',()=>{
 const stay={...stop(),kind:'stay',checkin:'2026-10-01',checkout:'2026-10-02'},input=activityDraft([stay]);
 input.stops[0].pause='525590';assert.deepEqual(energyUi.declaredJourneyActivity(input,[stay]),[{stopId:'stop-1',seconds:31536000}]);
 input.stops[0].pause='525591';assert.deepEqual(energyUi.declaredJourneyActivity(input,[stay]),[{stopId:'stop-1',seconds:null}]);
});
