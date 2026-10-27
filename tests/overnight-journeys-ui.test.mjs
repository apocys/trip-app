import test from 'node:test';
import assert from 'node:assert/strict';
import {collectOvernightJourneyQuotes,overnightJourneyContext,createOvernightJourneys} from '../public/overnight-journeys-ui.mjs';
import {overnightJourneysMessages} from '../public/overnight-journeys-i18n.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK} from './fixtures/selected-itinerary-fixture.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
const time=Date.parse('2026-10-02T08:00:00Z'),iso=offset=>new Date(time+offset).toISOString();
const party={adults:2,children:1,rooms:1},point=(label,coordinates)=>({label,coordinates});
function current(){
 const stops=[],schedule={version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[]};
 const result={status:'ready',dataMode:'provider-reference',providerMode:'configured',sandbox:false,source:{name:'OSRM · configured road service',url:'https://project-osrm.org/'},quoteToken:'r'.repeat(32),fetchedAt:iso(0),quoteExpiresAt:iso(900000),origin:point('TEST ONLY Paris',[2,48]),destination:point('TEST ONLY Lyon',[3,49]),waypoints:[],routes:[{id:'road-one',distanceMeters:400000,durationSeconds:72000,geometry:{type:'LineString',coordinates:[[2,48],[3,49]]},legs:[{distanceMeters:400000,durationSeconds:72000}]}]};
 return {mode:'roads-stays',snapshot:{origin:result.origin,destination:result.destination,historical:false,selectedRouteId:'road-one',stops,result},journey:{road:{quoteToken:result.quoteToken,routeId:'road-one'},context:{departureDate:'2026-10-02',schedule,party,stops}},settings:{departureDate:'2026-10-02',party},schedule,sourceExpiry:iso(900000),energyDraft:{joint:false,capacity:'',stops:[]},staySelections:{}};
}
function areas(value=current()){return {roadIdentity:liveHotelRoadContext(value.snapshot,{now:time}).identity,expiry:time+900000,anchors:[1,2].map(day=>({day,kind:'overnight-anchor',coordinates:[2+day/3,48+day/3],checkin:`2026-10-0${day+1}`,checkout:`2026-10-0${day+2}`,anchorToken:String(day).repeat(32),anchorExpiresAt:iso(900000)}))};}
function query(day=1){return {anchorToken:String(day).repeat(32),checkin:`2026-10-0${day+1}`,checkout:`2026-10-0${day+2}`,adults:2,rooms:1,children:[7],guestNationality:'FR'};}
function rates(day=1){const request=query(day);return {status:'ready',sandbox:false,environment:'production',quoteToken:(day===1?'h':'j').repeat(32),quoteExpiresAt:iso(600000),fetchedAt:iso(0),roadExpiresAt:iso(900000),hotels:[{id:`hotel-${day}`,name:`TEST ONLY Hotel ${day}`,address:'Test street',phone:'+33123456789',sourceUrl:'https://example.com/hotel',coordinates:[2+day/4,48+day/4],sandbox:false,offers:[{id:`offer-${day}`,roomName:'Family room',checkin:request.checkin,checkout:request.checkout,occupancyConfirmed:true,sandbox:false,price:{complete:true,totalCents:10000*day,currency:'EUR'}}]}]};}
const collect=(records,result,request=query(),value=current(),area=areas(value),now=time)=>collectOvernightJourneyQuotes(records,result,request,area,value,{now});

test('source areas support zero-to-two complete nights without placeholder stays or energy data',()=>{
 const value=current(),before=structuredClone(value),context=overnightJourneyContext(value,areas(value),{now:time});
 assert.equal(context.reason,'');assert.equal(context.nights.length,2);assert.ok(context.nights.every(row=>row.stay===null));assert.deepEqual(value,before);
 for(const mutate of [a=>a.roadIdentity='wrong',a=>a.expiry=time,a=>a.expiry=time+900001]){const area=areas(value);mutate(area);assert.equal(overnightJourneyContext(value,area,{now:time}).reason,'need');}
 for(const mutate of [a=>a.anchors[0].checkin='2026-10-03',a=>a.anchors[1].day=3,a=>a.anchors[1].anchorToken=a.anchors[0].anchorToken,a=>a.anchors[0].anchorExpiresAt=iso(0)]){const area=areas(value);mutate(area);assert.equal(overnightJourneyContext(value,area,{now:time}).reason,'mismatch');}
 const invalid=current();invalid.energyDraft.joint=true;assert.equal(overnightJourneyContext(invalid,areas(),{now:time}).reason,'need');
 const advanced=current();delete advanced.mode;advanced.energyDraft.joint=true;advanced.journey.energy={vehicle:{kind:'petrol'}};assert.equal(overnightJourneyContext(advanced,areas(advanced),{now:time}).reason,'');
});
test('exact existing stay is read only; outside, overlapping or party-mismatched stays are refused',()=>{
 const value=current(),stay={id:'locked',point:point('TEST ONLY Locked hotel',[2.25,48.25]),kind:'stay',reservation:'confirmed',checkin:query().checkin,checkout:query().checkout,party,phone:null,sourceUrl:null};
 value.snapshot.stops=[stay];value.snapshot.result.waypoints=[stay.point];value.snapshot.result.routes[0].legs=[{distanceMeters:200000,durationSeconds:36000},{distanceMeters:200000,durationSeconds:36000}];
 const area=areas(value),context=overnightJourneyContext(value,area,{now:time});assert.deepEqual(context.nights[0].stay,stay);assert.equal(context.nights[1].stay,null);assert.equal(stay.reservation,'confirmed');
 for(const mutate of [s=>s.party={...party,adults:3},s=>s.checkout='2026-10-04',s=>{s.checkin='2026-10-04';s.checkout='2026-10-05';}]){const next=structuredClone(value);mutate(next.snapshot.stops[0]);next.snapshot.result.waypoints=[next.snapshot.stops[0].point];assert.equal(overnightJourneyContext(next,areas(next),{now:time}).reason,'mismatch');}
});
test('searching second night retains exact original first-night ticket, strict anchor and source lifetime',()=>{
 const value=current(),area=areas(value),original=rates();original.hotels[0].offers[0].price.providerSecret='omit';const first=collect([],original,query(),value,area),records=collect(first,rates(2),query(2),value,area);
 assert.equal(records.length,2);assert.deepEqual(records[0],first[0]);assert.equal(records[0].query.anchorToken,'1'.repeat(32));assert.equal(records[1].query.anchorToken,'2'.repeat(32));assert.equal(records[0].expiry,time+600000);
 assert.equal(records[0].result.hotels[0].offers[0].price,undefined);assert.equal(records[0].displayPrices['["hotel-1","offer-1"]'].totalCents,10000);assert.equal(records[0].displayPrices['["hotel-1","offer-1"]'].providerSecret,undefined);
 assert.throws(()=>records[0].query.children.push(8));assert.equal(first.length,1);
});
test('collector refuses wrong anchor, dates, guests, nationality, sandbox and quote provenance before any retention',()=>{
 for(const change of [{anchorToken:'x'.repeat(32)},{anchorToken:query(2).anchorToken},{checkin:'2026-10-03'},{adults:3},{children:[]},{children:['7']},{guestNationality:'fr'}])assert.deepEqual(collect([],rates(),{...query(),...change}),[]);
 for(const mutate of [r=>r.sandbox=true,r=>r.environment='sandbox',r=>r.fetchedAt=iso(1),r=>r.quoteExpiresAt=iso(0),r=>r.quoteToken='bad']){const result=rates();mutate(result);assert.deepEqual(collect([],result),[]);}
 const first=collect([],rates());const otherAge=collect(first,rates(2),{...query(2),children:[8]});assert.equal(otherAge.length,1);assert.deepEqual(otherAge[0].query.children,[8]);assert.equal(otherAge[0].query.anchorToken,query(2).anchorToken);const otherCountry=collect(first,rates(2),{...query(2),guestNationality:'GB'});assert.equal(otherCountry.length,1);assert.equal(otherCountry[0].query.guestNationality,'GB');
 const forged=rates(2);forged.quoteToken=rates().quoteToken;assert.deepEqual(collect(first,forged,query(2)),first);
});
test('same-ticket detail fill never renews rates or adopts a changed price, offer or property point',()=>{
 const value=current(),area=areas(value),missing=rates();missing.hotels[0].coordinates=null;
 const first=collect([],missing,query(),value,area),later=rates();later.fetchedAt=iso(100000);later.quoteExpiresAt=iso(700000);later.hotels[0].offers[0].price.totalCents=1;later.hotels[0].offers[0].id='new-rate';
 const filled=collect(first,later,query(),value,area,time+100000);
 assert.equal(filled[0].result.fetchedAt,iso(0));assert.equal(filled[0].expiry,time+600000);assert.deepEqual(filled[0].result.hotels[0].coordinates,rates().hotels[0].coordinates);assert.equal(filled[0].result.hotels[0].offers[0].id,'offer-1');assert.equal(filled[0].displayPrices['["hotel-1","offer-1"]'].totalCents,10000);
 later.hotels[0].coordinates=[9,9];const unchanged=collect(filled,later,query(),value,area,time+100000);assert.deepEqual(unchanged[0].result.hotels[0].coordinates,rates().hotels[0].coordinates);
 later.detailExpiresAt=iso(150000);const capped=collect(unchanged,later,query(),value,area,time+100000);assert.equal(capped[0].expiry,time+150000);
 assert.deepEqual(collect(capped,null,query(),value,area,time+150000),[]);
});
test('collector preserves known supplier truncation without turning omitted or false coverage into completeness',()=>{
 const raw=rates();raw.truncated=true;const before=structuredClone(raw),records=collect([],raw);
 assert.equal(records[0].result.truncated,true);assert.deepEqual(raw,before);assert.equal(records[0].expiry,time+600000);assert.equal(records[0].result.fetchedAt,iso(0));assert.ok(Object.isFrozen(records[0].result));
 for(const flag of [undefined,false]){const other=rates();if(flag!==undefined)other.truncated=flag;assert.equal(collect([],other)[0].result.truncated,undefined);}
});
test('same-ticket omitted or false detail coverage never clears known truncation or renews its original deadlines',()=>{
 const raw=rates();raw.truncated=true;const original=collect([],raw);
 for(const flag of [undefined,false,true]){
  const detail=rates();detail.fetchedAt=iso(100000);detail.quoteExpiresAt=iso(700000);if(flag!==undefined)detail.truncated=flag;
  const retained=collect(original,detail,query(),current(),areas(),time+100000);
  assert.equal(retained[0].result.truncated,true);assert.equal(retained[0].expiry,time+600000);assert.equal(retained[0].result.fetchedAt,iso(0));assert.equal(retained[0].result.quoteExpiresAt,iso(600000));
 }
 const first=collect([],rates()),detail=rates();detail.truncated=true;
 assert.equal(collect(first,detail)[0].result.truncated,true);assert.equal(first[0].result.truncated,undefined);
});
test('editing timetable or road context purges all retained nights without retimestamping',()=>{
 const first=collect([],rates()),changed=current();changed.schedule.departureTime='10:00';
 assert.deepEqual(collect(first,null,query(),changed,areas(changed)),[]);
 const next=current();next.snapshot.result.routes[0].geometry.coordinates[0]=[2.1,48];assert.deepEqual(collect(first,null,query(),next,areas(next)),[]);
});

class FakeContainer {
 constructor(){this.listeners=new Map();this.classList={add(){}};this.innerHTML='';this.hidden=false;}
 addEventListener(name,handler){this.listeners.set(name,handler);}
 removeEventListener(name){this.listeners.delete(name);}
 querySelectorAll(){return [];}
 querySelector(){return null;}
 contains(){return false;}
 replaceChildren(){this.innerHTML='';}
}
class FakeElement {constructor(attrs={},value=''){this.attrs=attrs;this.value=value;this.disabled=false;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}getAttribute(name){return this.attrs[name]??null;}closest(){return this;}}
class FakeSelect extends FakeElement{}
class FakeButton extends FakeElement{}
class FakeInput extends FakeElement{}
async function controllerTest(run){
 const oldNow=Date.now,globals=['Element','HTMLSelectElement','HTMLButtonElement','HTMLInputElement','HTMLDetailsElement','addEventListener','removeEventListener'],saved=Object.fromEntries(globals.map(key=>[key,globalThis[key]])),events=new Map();
 let clock=time;Date.now=()=>clock;globalThis.Element=FakeElement;globalThis.HTMLSelectElement=FakeSelect;globalThis.HTMLButtonElement=FakeButton;globalThis.HTMLInputElement=FakeInput;globalThis.HTMLDetailsElement=FakeElement;globalThis.addEventListener=(name,handler)=>events.set(name,handler);globalThis.removeEventListener=name=>events.delete(name);
 const container=new FakeContainer();let planReads=0,value=current(),calls=0,published=0,fuel=null,pool={status:'ready',selection:null},chargingPool={status:'ready',selection:null},automaticHandler=null,automaticResults=[],applied=[],applyResult=true,combinedHandler=null,routeHandler=async()=>{throw new Error('unavailable');};
 const ui=createOvernightJourneys({container,getLanguage:()=> 'en',getCurrentPlan:()=>{planReads++;return value;},getExistingPlans:()=>[],onPreparedPlans:()=>{published++;return true;},route:async(request,options)=>{calls++;return routeHandler(request,options);},getFuelSelection:()=>fuel,prepareCombined:(...args)=>combinedHandler(...args),getFuelPool:()=>pool,getChargingPool:()=>chargingPool,prepareAutomatic:(...args)=>automaticHandler(...args),onAutomaticResult:result=>automaticResults.push(result),onApplyPlan:plan=>{applied.push(plan);return applyResult;}});
 try{await run({ui,container,events,get planReads(){return planReads;},get calls(){return calls;},get published(){return published;},get value(){return value;},set value(next){value=next;},set route(next){routeHandler=next;},set fuel(next){fuel=next;},set combined(next){combinedHandler=next;},set pool(next){pool=next;},get chargingPool(){return chargingPool;},set chargingPool(next){chargingPool=next;},set automatic(next){automaticHandler=next;},get automaticResults(){return automaticResults;},get applied(){return applied;},set applyResult(value){applyResult=value;},get clock(){return clock;},set clock(next){clock=next;}});}finally{ui.destroy();Date.now=oldNow;for(const key of globals){if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];}}
}
const choiceKey=day=>JSON.stringify([(day===1?'h':'j').repeat(32),`hotel-${day}`,`offer-${day}`]);
const select=(container,attrs,value)=>container.listeners.get('change')({target:new FakeSelect(attrs,value)});
const press=(container,name)=>container.listeners.get('click')({target:new FakeButton({[name]:''})});
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('UI explicit two-night selection makes zero route requests until Build and preserves first-night choice',async()=>controllerTest(async state=>{
 const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());
 select(container,{'data-overnight-journeys-choice':'','data-version':'0','data-anchor':'1'.repeat(32)},choiceKey(1));
 ui.setHotelQuotes(rates(2),query(2));assert.match(container.innerHTML,/TEST ONLY Hotel 1/);assert.match(container.innerHTML,/value="\[&quot;h{32}&quot;,&quot;hotel-1&quot;,&quot;offer-1&quot;\]" selected/);
 select(container,{'data-overnight-journeys-choice':'','data-version':'0','data-anchor':'2'.repeat(32)},choiceKey(2));assert.equal(state.calls,0);
 press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,1);assert.equal(state.published,0);assert.match(container.innerHTML,/Roads could not be checked/);
}));
test('context edits and page hide clear both selected nights and cancel preparation without partial publication',async()=>controllerTest(async state=>{
 const {ui,container,events}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));
 for(const day of [1,2])select(container,{'data-overnight-journeys-choice':'','data-version':'0','data-anchor':String(day).repeat(32)},choiceKey(day));
 events.get('pagehide')();assert.doesNotMatch(container.innerHTML,/TEST ONLY Hotel 1/);assert.match(container.innerHTML,/Search cancelled/);assert.equal(state.calls,0);
 ui.setHotelQuotes(rates(),query());state.value=structuredClone(state.value);state.value.schedule.departureTime='10:00';ui.sync();assert.doesNotMatch(container.innerHTML,/TEST ONLY Hotel 1/);assert.match(container.innerHTML,/Trip changed/);assert.equal(state.published,0);
}));
test('UI renders bilingual concise messages and avoids coordinate text or a full-cost recommendation',()=>{
 assert.deepEqual(Object.keys(overnightJourneysMessages.en).sort(),Object.keys(overnightJourneysMessages.fr).sort());
 assert.equal(overnightJourneysMessages.en.scope,'Selected combinations · full costs unconfirmed');assert.ok(Object.values(overnightJourneysMessages.fr).every(value=>typeof value==='string'&&value.length<120));
});

function roadReply(request){return {status:'ready',dataMode:'provider-reference',providerMode:'configured',sandbox:false,source:{name:'OSRM · configured road service',url:'https://project-osrm.org/'},quoteToken:'n'.repeat(32),fetchedAt:iso(0),quoteExpiresAt:iso(900000),...structuredClone(request),routes:[{id:'new-road',distanceMeters:400000,durationSeconds:72000,geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(row=>row.coordinates)},legs:Array.from({length:request.waypoints.length+1},()=>({distanceMeters:400000/(request.waypoints.length+1),durationSeconds:72000/(request.waypoints.length+1)}))}]};}
const chooseBoth=container=>{for(const day of [1,2])select(container,{'data-overnight-journeys-choice':'','data-version':'0','data-anchor':String(day).repeat(32)},choiceKey(day));};
test('held route cancelled by button, edit, source expiry or page hide publishes no partial trip',async()=>{
 for(const cause of ['button','edit','expiry','pagehide'])await controllerTest(async state=>{
  const {ui,container,events}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);
  let reply,signal;state.route=(request,options)=>{signal=options.signal;return new Promise(resolve=>{reply=()=>resolve(roadReply(request));});};
  press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,1);assert.match(container.innerHTML,/Milo is checking each road/);
  if(cause==='button')press(container,'data-overnight-journeys-cancel');
  else if(cause==='edit'){state.value=structuredClone(state.value);state.value.schedule.departureTime='10:00';ui.sync();}
  else if(cause==='expiry'){state.clock=time+600000;ui.sync();}
  else events.get('pagehide')();
  assert.equal(signal.aborted,true);reply();await flush();assert.equal(state.published,0);assert.equal(state.calls,1);assert.doesNotMatch(container.innerHTML,/Milo is checking each road/);
 });
});
test('an existing stop requires explicit insertion positions and versions have no hidden hotel defaults',async()=>controllerTest(async state=>{
 const value=current(),stop={id:'break-one',point:point('TEST ONLY Lunch',[2.1,48.1]),kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null};
 value.snapshot.stops=[stop];value.snapshot.result.waypoints=[stop.point];value.snapshot.result.routes[0].geometry.coordinates=[[2,48],stop.point.coordinates,[3,49]];value.snapshot.result.routes[0].legs=[{distanceMeters:200000,durationSeconds:36000},{distanceMeters:200000,durationSeconds:36000}];value.journey.context.stops=[stop];value.schedule.stops=[{stopId:stop.id,breakMinutes:15,nextDepartureLocal:null}];value.energyDraft.stops=[{id:stop.id,pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:'break'}];state.value=value;
 const {ui,container}=state;ui.setStayAreas(areas(value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);
 press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,0);assert.match(container.innerHTML,/Choose every new night and its place/);
 for(const day of [1,2])select(container,{'data-overnight-journeys-position':String(day).repeat(32)},'__end');
 select(container,{'data-overnight-journeys-versions':''},'2');press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,0);assert.match(container.innerHTML,/Option 2/);
 select(container,{'data-overnight-journeys-versions':''},'1');press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,1);
}));
test('fresh child-age or nationality search clears previous-night selections; same-ticket rebinding is rejected',async()=>controllerTest(async state=>{
 const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());select(container,{'data-overnight-journeys-choice':'','data-version':'0','data-anchor':'1'.repeat(32)},choiceKey(1));
 ui.setHotelQuotes(rates(2),{...query(2),children:[8]});assert.doesNotMatch(container.innerHTML,/TEST ONLY Hotel 1/);press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,0);
 const first=collect([],rates());assert.deepEqual(collect(first,rates(),{...query(),children:[8]}),first);
}));

test('guest input change cancels a held road and clears all prior offers while retaining source areas',async()=>controllerTest(async state=>{
 const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);
 let reply,signal;state.route=(request,options)=>{signal=options.signal;return new Promise(resolve=>{reply=()=>resolve(roadReply(request));});};
 press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,1);ui.clearGuestQuotes();assert.equal(signal.aborted,true);assert.equal(container.hidden,false);assert.doesNotMatch(container.innerHTML,/TEST ONLY Hotel/);assert.match(container.innerHTML,/Trip changed/);reply();await flush();assert.equal(state.published,0);assert.equal(state.calls,1);
}));
test('expiry of an unused older ticket retains selected fresh night offers and insertion choices',async()=>controllerTest(async state=>{
 const {ui,container}=state;ui.setStayAreas(areas(state.value));const older=rates();older.quoteExpiresAt=iso(1000);ui.setHotelQuotes(older,query());
 const newer=rates();newer.quoteToken='k'.repeat(32);ui.setHotelQuotes(newer,query());ui.setHotelQuotes(rates(2),query(2));
 select(container,{'data-overnight-journeys-choice':'','data-version':'0','data-anchor':'1'.repeat(32)},JSON.stringify(['k'.repeat(32),'hotel-1','offer-1']));select(container,{'data-overnight-journeys-choice':'','data-version':'0','data-anchor':'2'.repeat(32)},choiceKey(2));
 state.clock=time+1001;ui.sync();assert.match(container.innerHTML,/value="\[&quot;k{32}&quot;,&quot;hotel-1&quot;,&quot;offer-1&quot;\]" selected/);assert.match(container.innerHTML,/value="\[&quot;j{32}&quot;,&quot;hotel-2&quot;,&quot;offer-2&quot;\]" selected/);assert.equal(state.calls,0);
}));

test('a short road with no overnight anchors does not claim stays are already present',()=>{
 const value=current(),area={...areas(value),anchors:[]},before=structuredClone(value),context=overnightJourneyContext(value,area,{now:time});
 assert.equal(context.reason,'noOvernight');assert.deepEqual(context.nights,[]);assert.deepEqual(value,before);
});

test('a fully covered required night still reports the existing stay is kept',()=>{
 const value=current(),stay={id:'locked',point:point('TEST ONLY Locked hotel',[2.25,48.25]),kind:'stay',reservation:'confirmed',checkin:query().checkin,checkout:query().checkout,party,phone:null,sourceUrl:null};
 value.snapshot.stops=[stay];value.snapshot.result.waypoints=[stay.point];value.snapshot.result.routes[0].legs=[{distanceMeters:200000,durationSeconds:36000},{distanceMeters:200000,durationSeconds:36000}];const area=areas(value);area.anchors=area.anchors.slice(0,1);const context=overnightJourneyContext(value,area,{now:time});assert.equal(context.reason,'noNewNight');assert.equal(context.nights[0].stay.reservation,'confirmed');assert.equal(context.nights[0].stay.id,'locked');
});

const advancedCurrent=()=>{const value=current();delete value.mode;value.energyDraft.joint=true;value.journey.energy={vehicle:{kind:'petrol'}};return value;};
const editNight=(container,day,field,value)=>container.listeners.get('input')({target:new FakeInput({'data-overnight-journeys-assumption':field,'data-anchor':String(day).repeat(32)},value)});
const declareNights=container=>{for(const day of [1,2])for(const [field,value] of Object.entries({activityMinutes:'0',restMinutes:'480',nextDepartureTime:'09:00',extraCost:''}))editNight(container,day,field,value);};
test('advanced nights require explicit timing and preserve unknown fees with no hidden defaults',async()=>controllerTest(async state=>{
 state.value=advancedCurrent();const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);
 assert.match(container.innerHTML,/data-overnight-journeys-assumption="restMinutes"/);assert.match(container.innerHTML,/value="" required/);press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,0);
 declareNights(container);assert.match(container.innerHTML,/<button[^>]+data-overnight-journeys-build[^>]*data-overnight-journeys-focus="build" >/);assert.equal(state.calls,0);
}));
test('combined build requires ordered placements and guards changed fuel snapshot while pending',async()=>controllerTest(async state=>{
 state.value=advancedCurrent();const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);declareNights(container);
 const box=new FakeInput({'data-overnight-journeys-combined':''});box.checked=true;container.listeners.get('change')({target:box});assert.match(container.innerHTML,/Choose split refills first/);
 state.fuel={purchaseMode:'multi-stop-split',stationIds:['one','two'],fuelRecord:{sources:[{stationId:'one',point:{label:'First pump',address:'One street'}},{stationId:'two',point:{label:'Second pump',address:'Two street'}}]}};ui.sync();
 for(const stationId of ['one','two'])select(container,{'data-overnight-journeys-fuel-position':stationId},'origin');
 let finish,signal,captured;state.combined=async(value,batch,options)=>{captured=batch;signal=options.signal;return new Promise(resolve=>{finish=resolve;});};press(container,'data-overnight-journeys-build');await flush();assert.equal(state.calls,0);assert.deepEqual(captured.placements,[{stationId:'one',position:'origin'},{stationId:'two',position:'origin'}]);assert.equal(captured.overnight.nightAssumptions[0].extraCostCents,null);assert.equal(captured.overnight.nightAssumptions[0].restMinutes,480);
 state.fuel={...state.fuel,stationIds:['two','one']};ui.syncFuelSelection();assert.equal(signal.aborted,true);finish([]);await flush();assert.equal(state.published,0);
}));

const buildDisabled=container=>/data-overnight-journeys-focus="build" disabled/.test(container.innerHTML);
const fuelBatch=()=>({purchaseMode:'multi-stop-split',stationIds:['one','two'],fuelRecord:{sources:[{stationId:'one',point:{label:'First pump · One street'}},{stationId:'two',point:{label:'Second pump · Two street'}}]}});
const chooseCombined=container=>{const box=new FakeInput({'data-overnight-journeys-combined':''});box.checked=true;container.listeners.get('change')({target:box});};
test('advanced inputs reject missing, excessive or imprecise durations and invalid clocks or fees',async()=>controllerTest(async state=>{
 state.value=advancedCurrent();const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);declareNights(container);assert.equal(buildDisabled(container),false);
 for(const [field,invalid,valid] of [['activityMinutes','','0'],['activityMinutes','1441','0'],['restMinutes','2.5','480'],['restMinutes','-1','480'],['nextDepartureTime','24:00','09:00'],['extraCost','1.001','0'],['extraCost','1e2','0']]){editNight(container,1,field,invalid);assert.equal(buildDisabled(container),true,field+' '+invalid);editNight(container,1,field,valid);assert.equal(buildDisabled(container),false);}
}));
test('combined placements have no defaults and cannot reverse the chosen station order',async()=>controllerTest(async state=>{
 state.value=advancedCurrent();state.fuel=fuelBatch();const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);declareNights(container);chooseCombined(container);
 assert.match(container.innerHTML,/First pump · One street/);assert.equal(buildDisabled(container),true);
 assert.match(container.innerHTML,/Before Night 1/);assert.doesNotMatch(container.innerHTML,/After Night [12]/);
 select(container,{'data-overnight-journeys-fuel-position':'one'},'end');select(container,{'data-overnight-journeys-fuel-position':'two'},'origin');assert.equal(buildDisabled(container),true);
 select(container,{'data-overnight-journeys-fuel-position':'one'},'night:'+query().anchorToken);select(container,{'data-overnight-journeys-fuel-position':'two'},'end');assert.equal(buildDisabled(container),false);
}));
test('night or placement edits abort a held combined build and publish no partial plan',async()=>{
 for(const cause of ['night','placement'])await controllerTest(async state=>{
  state.value=advancedCurrent();state.fuel=fuelBatch();const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);declareNights(container);chooseCombined(container);for(const id of ['one','two'])select(container,{'data-overnight-journeys-fuel-position':id},'origin');
  let finish,signal;state.combined=async(value,batch,options)=>{signal=options.signal;return new Promise(resolve=>{finish=resolve;});};press(container,'data-overnight-journeys-build');await flush();assert.equal(signal.aborted,false);
  if(cause==='night')editNight(container,1,'restMinutes','600');else select(container,{'data-overnight-journeys-fuel-position':'two'},'end');assert.equal(signal.aborted,true);finish([{id:'must-not-publish'}]);await flush();assert.equal(state.published,0);assert.equal(state.calls,0);
 });
});

const automaticResult=()=>({plans:[{id:'candidate-one',expiry:time+600000,snapshot:{stops:[{kind:'stay',point:{label:'First hotel'}},{kind:'break',point:{label:'Pump address'}}]}}],search:{complete:true,expiry:time+600000,completed:1,total:1},assessment:{status:'ready',completeComparable:false,recommendedPlanId:null,frontiers:[{planIds:['solver-one']}],plans:[{planId:'solver-one',candidateId:'candidate-one',eligible:true,constraintsComplete:true,knownSubtotalCents:12345,cashCostCents:null,elapsedSeconds:36000,unknownComponents:['tolls']}]}});
const automaticSetup=(state,kind='petrol')=>{state.value=advancedCurrent();state.value.journey.energy.vehicle.kind=kind;const {ui,container}=state;ui.setStayAreas(areas(state.value));ui.setHotelQuotes(rates(),query());ui.setHotelQuotes(rates(2),query(2));chooseBoth(container);declareNights(container);};
test('day-trip action uses zero-night authority without hotel controls or unrequested sources',async()=>controllerTest(async state=>{
 state.value=advancedCurrent();const area=areas(state.value);area.anchors=[];state.ui.setStayAreas(area);
 assert.match(state.container.innerHTML,/Day trip options/);assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-choice|data-overnight-journeys-assumption|data-overnight-journeys-build/);
 let captured;state.automatic=async(value,batch)=>{captured=batch;return {...automaticResult(),assessment:{status:'no-feasible',plans:[],completeComparable:false}};};press(state.container,'data-overnight-journeys-automatic');await flush();
 assert.deepEqual(captured,{overnight:null,fuel:null,existingPlans:[]});assert.equal(state.calls,0);assert.equal(state.published,0);assert.match(state.container.innerHTML,/No option meets these declared limits/);
}));
test('day-trip action refuses missing vehicle assumptions and invalid or expired area authority',async()=>controllerTest(async state=>{
 const area=areas(state.value);area.anchors=[];state.ui.setStayAreas(area);assert.match(state.container.innerHTML,/Check vehicle and departure energy/);let calls=0;state.automatic=async()=>{calls++;return automaticResult();};press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(calls,0);
 state.value=advancedCurrent();const bad=areas(state.value);bad.anchors=[];bad.roadIdentity='unrelated';state.ui.setStayAreas(bad);press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(calls,0);
 const expired=areas(state.value);expired.anchors=[];state.ui.setStayAreas(expired);state.clock=expired.expiry;state.ui.sync();press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(calls,0);
}));
test('automatic search displays its reviewed pool but an incomplete proof cannot be kept',async()=>controllerTest(async state=>{
 automaticSetup(state);let captured;state.automatic=async(value,batch,options)=>{captured=batch;options.onProgress({completed:1,total:1});return automaticResult();};press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(state.automaticResults.length,1);assert.equal(state.published,0);assert.equal(captured.fuel,null);assert.deepEqual(captured.existingPlans,[]);assert.match(state.container.innerHTML,/Keep option/);assert.match(state.container.innerHTML,/Cost unconfirmed/);assert.doesNotMatch(state.container.innerHTML,/Recommended/);state.container.listeners.get('click')({target:new FakeButton({'data-overnight-journeys-auto-keep':'candidate-one'})});await flush();assert.equal(state.published,0);
}));
test('invalid fuel pool blocks automatic search rather than silently searching zero refills',async()=>controllerTest(async state=>{
 automaticSetup(state);state.pool={status:'unavailable',reason:'fuel-pool-limit'};state.ui.sync();let calls=0;state.automatic=async()=>{calls++;return automaticResult();};assert.match(state.container.innerHTML,/Choose up to two stations/);press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(calls,0);assert.equal(state.published,0);
}));
test('held automatic result rejects a changed source pool and never retains a partial search',async()=>controllerTest(async state=>{
 automaticSetup(state);let finish,signal;state.automatic=async(value,batch,options)=>{signal=options.signal;return new Promise(resolve=>{finish=resolve;});};press(state.container,'data-overnight-journeys-automatic');await flush();state.pool={status:'ready',selection:{stationIds:['different']}};state.ui.syncFuelSelection();assert.equal(signal.aborted,true);finish(automaticResult());await flush();assert.equal(state.automaticResults.length,0);assert.equal(state.published,0);
}));

test('automatic search rejects partial census and stale reviewed results rather than keeping them',async()=>{
 for(const cause of ['partial','expired','edit','offline'])await controllerTest(async state=>{automaticSetup(state);state.automatic=async()=>{const result=automaticResult();if(cause==='partial')result.search.complete=false;return result;};press(state.container,'data-overnight-journeys-automatic');await flush();if(cause==='partial'){assert.equal(state.automaticResults.length,0);assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-auto-keep/);}else{assert.equal(state.automaticResults.length,1);if(cause==='expired'){state.clock=time+600000;state.ui.sync();}if(cause==='edit')editNight(state.container,1,'restMinutes','600');if(cause==='offline')state.events.get('offline')();assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-auto-keep/);}assert.equal(state.published,0);});
});
test('unknown cash budget may be reviewed but exceeded cash and failed constraints may not',async()=>controllerTest(async state=>{
 automaticSetup(state);state.automatic=async()=>{const result=automaticResult(),row=result.assessment.plans[0];row.eligible=false;row.budgetStatus='unverified';return result;};press(state.container,'data-overnight-journeys-automatic');await flush();assert.match(state.container.innerHTML,/data-overnight-journeys-auto-keep/);assert.match(state.container.innerHTML,/Cost unconfirmed/);
 for(const change of [row=>row.budgetStatus='exceeded',row=>row.constraintsComplete=false]){state.automatic=async()=>{const result=automaticResult();change(result.assessment.plans[0]);return result;};press(state.container,'data-overnight-journeys-automatic');await flush();assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-auto-keep/);assert.match(state.container.innerHTML,/No option meets these declared limits/);}
}));

test('the complete-universe deadline clears cards before a retained candidate source expires',async()=>controllerTest(async state=>{
 automaticSetup(state);state.automatic=async()=>{const result=automaticResult();result.search.expiry=time+1000;return result;};press(state.container,'data-overnight-journeys-automatic');await flush();assert.match(state.container.innerHTML,/data-overnight-journeys-auto-keep/);state.clock=time+1001;state.ui.sync();assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-auto-keep/);assert.match(state.container.innerHTML,/Quotes expired/);assert.equal(state.published,0);
}));

test('automatic shortlist uses assessed frontiers and source order without guessing from a lower subtotal',async()=>controllerTest(async state=>{
 automaticSetup(state);state.automatic=async()=>{const result=automaticResult(),template=result.plans[0],row=result.assessment.plans[0];result.plans=Array.from({length:4},(_,index)=>({...structuredClone(template),id:'candidate-'+index,snapshot:{stops:[{kind:'stay',point:{label:'Hotel '+index}}]}}));result.assessment.plans=[3,1,2,0].map(index=>({...row,planId:'solver-'+index,candidateId:'candidate-'+index,knownSubtotalCents:index?100:99999}));result.assessment.frontiers=[{planIds:['solver-3','solver-2','solver-1','solver-0']}];return result;};press(state.container,'data-overnight-journeys-automatic');await flush();const html=state.container.innerHTML;assert.ok(html.indexOf('data-overnight-journeys-auto-keep="candidate-0"')<html.indexOf('data-overnight-journeys-auto-keep="candidate-1"'));assert.doesNotMatch(html,/data-overnight-journeys-auto-keep="candidate-3"/);assert.doesNotMatch(html,/Recommended in this pool/);assert.equal(state.published,0);
}));

test('automatic results show compact whole-trip elapsed days rather than a long minute count',async()=>controllerTest(async state=>{
 automaticSetup(state);state.automatic=async()=>{const result=automaticResult();result.assessment.plans[0].elapsedSeconds=108300;return result;};press(state.container,'data-overnight-journeys-automatic');await flush();assert.match(state.container.innerHTML,/1d 6h 5min/);assert.match(state.container.innerHTML,/whole trip/);assert.doesNotMatch(state.container.innerHTML,/1805/);
}));

test('a completed census with no feasible choices reports no option rather than ready to review',async()=>controllerTest(async state=>{
 automaticSetup(state);state.automatic=async()=>{const result=automaticResult();result.assessment.status='no-feasible';result.assessment.plans=[];return result;};press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(state.automaticResults.length,1);assert.doesNotMatch(state.container.innerHTML,/Options ready to review/);assert.match(state.container.innerHTML,/data-overnight-journeys-status>No option meets these declared limits/);assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-auto-keep/);assert.equal(state.published,0);
}));


test('EV automatic search uses only charging pool, displays whole-session caveat and hides liquid placements',async()=>controllerTest(async state=>{
 automaticSetup(state,'ev');state.pool={status:'unavailable',reason:'fuel-pool-invalid'};state.chargingPool={status:'ready',selection:{selections:[{source:{point:{label:'TEST ONLY Charge avenue'},purchaseMilliUnits:30000,durationSeconds:1500,socStart:20,socEnd:70},compatible:true,eligible:true,breakMinutes:15,extraCostCents:null}]}};state.ui.sync();let captured;state.automatic=async(value,batch)=>{captured=batch;return automaticResult();};press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(Object.hasOwn(captured,'fuel'),false);assert.deepEqual(captured.charging,state.chargingPool.selection);assert.equal(state.automaticResults.length,1);assert.match(state.container.innerHTML,/whole quoted sessions/);assert.match(state.container.innerHTML,/exactly/);assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-combined/);assert.equal(state.published,0);
}));
test('invalid or lost EV selection gates automatic search and changed pool cancels a held road',async()=>controllerTest(async state=>{
 automaticSetup(state,'ev');state.chargingPool={status:'unavailable',reason:'capacity'};state.ui.sync();let calls=0;state.automatic=async()=>{calls++;return automaticResult();};press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(calls,0);assert.match(state.container.innerHTML,/charging sessions/);
 state.chargingPool={status:'ready',selection:null};state.ui.sync();let finish,signal;state.automatic=async(value,batch,options)=>{calls++;signal=options.signal;return new Promise(resolve=>{finish=resolve;});};press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(calls,1);state.chargingPool={status:'unavailable',reason:'busy'};state.ui.sync();assert.equal(signal.aborted,true);finish(automaticResult());await flush();assert.equal(state.automaticResults.length,0);assert.equal(state.published,0);assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-auto-keep/);
}));

test('automatic direct Apply and Keep materialize real chosen evidence with no extra search',async()=>{
 for(const action of ['apply','keep','apply-refused'])await controllerTest(async state=>{
  state.clock=SELECTED_ITINERARY_CLOCK;const fixture=selectedItineraryFixture({overnight:true});fixture.current.snapshot.historical=false;const plan=fixture.capture(),proof=await fixture.assess(plan);state.value=fixture.current;
  // The exact existing reserved stay satisfies the sole fresh overnight area.
  state.ui.setStayAreas({roadIdentity:liveHotelRoadContext(state.value.snapshot,{now:state.clock}).identity,expiry:plan.expiry,anchors:[{day:1,kind:'overnight-anchor',coordinates:fixture.stops[0].point.coordinates,checkin:'2026-10-03',checkout:'2026-10-04',anchorToken:'1'.repeat(32),anchorExpiresAt:new Date(plan.expiry).toISOString()}]});state.ui.sync();let searches=0;state.automatic=async()=>{searches++;return {plans:[plan],search:{complete:true,expiry:plan.expiry,completed:1,total:1},assessment:proof.result};};
  press(state.container,'data-overnight-journeys-automatic');await flush();assert.equal(searches,1);assert.equal(state.published,0);assert.equal(state.applied.length,0);
  if(action==='apply-refused')state.applyResult=false;state.container.listeners.get('click')({target:new FakeButton({[`data-overnight-journeys-auto-${action==='apply-refused'?'apply':action}`]:plan.id})});await flush();assert.equal(searches,1);
  if(action==='keep')assert.equal(state.published,1);else {assert.equal(state.applied.length,1);assert.ok(state.applied[0].appliedJourney);assert.equal(state.applied[0].energyDraft.stops[1].offers.length,1);assert.equal(state.published,0);if(action==='apply-refused'){assert.match(state.container.innerHTML,/data-overnight-journeys-auto-results/);state.applyResult=true;state.container.listeners.get('click')({target:new FakeButton({'data-overnight-journeys-auto-apply':plan.id})});assert.equal(state.applied.length,2);assert.doesNotMatch(state.container.innerHTML,/data-overnight-journeys-auto-results/);}}
 });
});

test('zero-night preparation errors point to vehicle and timing rather than hotel selection',async()=>controllerTest(async state=>{
 automaticSetup(state);const area=areas(state.value);area.anchors=[];state.ui.setStayAreas(area);state.automatic=async()=>{throw new TypeError('invalid');};press(state.container,'data-overnight-journeys-automatic');await flush();assert.match(state.container.innerHTML,/Check selected stops, vehicle and timing/);assert.doesNotMatch(state.container.innerHTML,/Choose every new night and its place/);assert.equal(state.published,0);assert.equal(state.applied.length,0);
}));

test('guided review reads original automatic prerequisites without queries or bypassing night/source choices',async()=>controllerTest(async state=>{
 assert.equal(state.ui.getAutomaticState().ready,false);assert.equal(state.ui.getAutomaticState().reason,'road');state.ui.setStayAreas(areas(state.value));assert.equal(state.ui.getAutomaticState().reason,'inputs');
 automaticSetup(state);const area=areas(state.value);area.anchors=[];state.ui.setStayAreas(area);assert.deepEqual(state.ui.getAutomaticState(),{ready:true,busy:false,reason:'ready'});
 state.pool={status:'unavailable',reason:'expired'};assert.equal(state.ui.getAutomaticState().reason,'fuel');assert.equal(state.ui.getAutomaticState().ready,false);
 state.pool={status:'ready',selection:null};state.ui.setStayAreas(areas(state.value));assert.equal(state.ui.getAutomaticState().ready,false);assert.equal(state.ui.getAutomaticState().reason,'nights');
 assert.equal(state.calls,0);assert.equal(state.published,0);assert.equal(state.applied.length,0);
}));

test('programmatic guided generation cannot replace an in-flight automatic search',async()=>controllerTest(async state=>{
 automaticSetup(state);const area=areas(state.value);area.anchors=[];state.ui.setStayAreas(area);let finish,calls=0,signal;
 state.automatic=async(value,batch,options)=>{calls++;signal=options.signal;return new Promise(resolve=>{finish=resolve;});};
 const pending=state.ui.findAutomatic();await flush();assert.deepEqual(state.ui.getAutomaticState(),{ready:false,busy:true,reason:'busy'});await state.ui.findAutomatic();assert.equal(calls,1);assert.equal(signal.aborted,false);
 finish(automaticResult());await pending;assert.equal(calls,1);assert.equal(state.automaticResults.length,1);assert.equal(state.published,0);
}));

test('overnight tools with no search or authority do not read the full itinerary',async()=>controllerTest(async state=>{
 const before=state.planReads;for(let i=0;i<5;i++){state.ui.render();assert.deepEqual(state.ui.getAutomaticState(),{ready:false,busy:false,reason:'road'});assert.deepEqual(state.ui.getSourceRecords(),[]);state.ui.getAutomaticRevision();}
 assert.equal(state.planReads,before);assert.equal(state.container.hidden,true);
}));

test('budget revocation drops old overnight quote authority without reading a road projection',()=>controllerTest(async s=>{
 s.ui.setStayAreas(areas(s.value));s.ui.setHotelQuotes(rates(),query());assert.equal(s.ui.getSourceRecords().length,1);const before=s.planReads;
 s.ui.revokeContext();assert.equal(s.planReads,before);assert.equal(s.container.hidden,true);assert.deepEqual(s.ui.getSourceRecords(),[]);assert.equal(s.planReads,before);assert.equal(s.automaticResults.length,0);assert.equal(s.published,0);
}));
