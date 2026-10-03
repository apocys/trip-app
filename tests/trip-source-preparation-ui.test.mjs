import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {createTripSourcePreparation} from '../public/trip-source-preparation-ui.mjs';
import {overnightJourneyContext} from '../public/overnight-journeys-ui.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';

class Node {
 constructor(tag,attrs){this.tag=tag;this.attrs=attrs;this.value=attrs.value??'';this.checked=Object.hasOwn(attrs,'checked');this.disabled=Object.hasOwn(attrs,'disabled');this.isConnected=true;this.scrollTop=0;}
 getAttribute(name){return this.attrs[name]??null;}
 hasAttribute(name){return Object.hasOwn(this.attrs,name);}
 removeAttribute(name){delete this.attrs[name];}
 closest(selector){return selector==='button'&&this.tag==='button'?this:null;}
 focus(){globalThis.document.activeElement=this;}
}
class Surface {
 constructor(){this.listeners=new Map();this.classList={add(){}};this.open=false;this.nodes=[];this.html='';}
 set innerHTML(value){this.html=value;this.nodes=[];for(const match of value.matchAll(/<(input|button|a|div|li|small|article)\b([^>]*)>/g)){const attrs={};for(const item of match[2].matchAll(/([^\s=]+)(?:="([^"]*)")?/g))attrs[item[1]]=item[2]??'';this.nodes.push(new Node(match[1],attrs));}}
 get innerHTML(){return this.html;}
 addEventListener(name,handler){this.listeners.set(name,handler);}
 removeEventListener(name){this.listeners.delete(name);}
 querySelectorAll(selector){return selector==='[data-source-field]'?this.nodes.filter(node=>node.hasAttribute('data-source-field')):[];}
 querySelector(selector){if(selector==='.source-body')return this.nodes.find(node=>node.getAttribute('class')==='source-body')??null;const field=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);return field?this.nodes.find(node=>node.hasAttribute(field[1])&&(field[2]===undefined||node.getAttribute(field[1])===field[2]))??null:null;}
 replaceChildren(){this.innerHTML='';}
 showModal(){this.open=true;}
 close(){this.open=false;}
 submit(selector){return this.listeners.get('submit')({preventDefault(){},submitter:selector?this.querySelector(selector):null});}
 click(selector){const target=this.querySelector(selector);assert.ok(target,selector);this.listeners.get('click')({target});}
}
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}
function harness(context,{hold=false,noTicket=false,guidance=false,overnight=false,onPublish=()=>true,onGenerate,onApplyDraft}={}){
 const originalNow=Date.now,originals=new Map(['document','navigator','Element','CSS','setTimeout','clearTimeout'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 let clock=CLOCK,guard='TEST ONLY raw collector revision',timerSequence=0,sourceCalls=0,holding=false,language='en';
 const timers=new Map(),requests=[],publications=[],reviews=[],held=deferred();
 Object.defineProperty(globalThis,'document',{configurable:true,value:{activeElement:null}});Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});Object.defineProperty(globalThis,'Element',{configurable:true,value:Node});
 Object.defineProperty(globalThis,'CSS',{configurable:true,value:{escape:value=>value}});
 Object.defineProperty(globalThis,'setTimeout',{configurable:true,value:(callback,delay)=>{const id=++timerSequence;timers.set(id,{callback,delay});return id;}});Object.defineProperty(globalThis,'clearTimeout',{configurable:true,value:id=>timers.delete(id)});Date.now=()=>clock;
 const fixture=selectedItineraryFixture({overnight}),current=structuredClone(fixture.current);current.snapshot.historical=false;current.energyDraft.joint=false;current.mode='roads-stays';
 if(guidance){const road=current.snapshot.result.routes[0],points=[current.snapshot.origin.point??current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination];road.guidance={status:'ready',steps:road.legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}])};}
 current.journey={road:{quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId},context:{departureDate:current.settings.departureDate,party:structuredClone(current.settings.party),stops:structuredClone(current.snapshot.stops),schedule:structuredClone(current.schedule)}};
 const api=createLiveTripServices({env:{},now:()=>clock}),roadRequest={origin:current.snapshot.origin,destination:current.snapshot.destination,waypoints:current.snapshot.stops.map(stop=>stop.point)};
 current.snapshot.result=api.register(current.snapshot.result,roadRequest);current.sourceExpiry=current.snapshot.result.quoteExpiresAt;
 const input={current,areas:{roadIdentity:liveHotelRoadContext(current.snapshot,{now:CLOCK}).identity,expiry:CLOCK+900000,anchors:[]},sourceBusy:false,kind:'petrol',fuelGrade:'E10',chargingFilters:{connector:'any',minPowerKw:0},guestNationality:'',childAges:[],retainedEnergy:false,retainedRecords:[]};
 if(overnight){const stay=current.snapshot.stops.find(stop=>stop.kind==='stay');input.areas.anchors=[{kind:'overnight-anchor',day:1,anchorToken:'A'.repeat(32),checkin:stay.checkin,checkout:stay.checkout,anchorExpiresAt:new Date(CLOCK+900000).toISOString()}];}
 assert.equal(overnightJourneyContext(current,input.areas,{now:CLOCK}).reason,overnight?'noNewNight':'noOvernight','the current registered road must reach real source preparation');
 const feed=async search=>{sourceCalls++;return {status:'ready',searchMode:'coordinates',coordinates:search.coordinates,radiusKm:10,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',fetchedAt:new Date(CLOCK).toISOString(),totalReportedMatches:1,truncated:false,stations:[{id:'test-fuel-'+sourceCalls,address:'10 TEST ONLY road',city:'Test city',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:new Date(noTicket?CLOCK-86400001:CLOCK).toISOString(),fetchedAt:new Date(CLOCK).toISOString(),stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:search.coordinates[0],lat:search.coordinates[1]}}]};};
 const container=new Surface(),dialog=new Surface();
 const ui=createTripSourcePreparation({container,dialog,getInput:()=>input,getGuard:()=>guard,getLanguage:()=>language,request:async(path,body,{signal})=>{requests.push({path,body:structuredClone(body),signal});assert.equal(path,'/api/fuel-corridor');const payload=await api.fuelCorridor(body,{queryFuel:feed,signal});if(hold){holding=true;await held.promise;}return payload;},onPrepared:(prepared,original)=>{publications.push({prepared:structuredClone(prepared),original:structuredClone(original)});return onPublish(prepared,input,value=>{clock=value;});},onReview:panel=>reviews.push(panel),onGenerate,onApplyDraft});
 context.after(()=>{ui.destroy();Date.now=originalNow;for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});ui.open();
 return {ui,input,container,dialog,requests,publications,reviews,timers,held,get holding(){return holding;},get sourceCalls(){return sourceCalls;},setClock:value=>{clock=value;},setGuard:value=>{guard=value;},setLanguage:value=>{language=value;}};
}
async function awaitRequest(h){for(let i=0;i<100&&!h.holding;i++)await Promise.resolve();assert.equal(h.requests.length,1);assert.equal(h.sourceCalls,3,'real private corridor service must finish the sampled source pool');assert.equal(h.holding,true,'the validated private reply must remain held before publication');}

test('valid registered corridor prepares options without selecting or rewriting detailed trip declarations',async context=>{
 const h=harness(context),before=structuredClone(h.input);await h.dialog.submit();
 assert.equal(h.publications.length,1);assert.equal(h.publications[0].prepared.energy.status,'ready');assert.equal(h.publications[0].prepared.energy.candidateCount,3);assert.equal(h.publications[0].prepared.expiry,CLOCK+600000);assert.deepEqual(h.input,before);assert.deepEqual(h.publications[0].original,before);assert.equal(h.requests.length,1);assert.equal(h.sourceCalls,3);assert.match(h.dialog.innerHTML,/Options ready to review/);assert.equal(h.dialog.querySelector('[data-source-review="fuel"]').disabled,false);
 h.dialog.click('[data-source-review="fuel"]');assert.deepEqual(h.reviews,['fuel']);assert.equal(h.dialog.open,false);
});
test('completed ticket expiry blocks review at its exact deadline without running expiry timers',async context=>{
 const h=harness(context);await h.dialog.submit();assert.equal(h.publications.length,1);assert.ok(h.timers.size>0);h.setClock(CLOCK+600000);
 h.dialog.click('[data-source-review="inputs"]');assert.deepEqual(h.reviews,[]);assert.equal(h.dialog.open,true);assert.equal(h.dialog.querySelector('[data-source-review="inputs"]').disabled,true);assert.equal(h.requests.length,1);
});
for(const [name,change]of [['trip input',h=>{h.input.current.settings.party.adults=3;}],['raw collector guard',h=>h.setGuard('TEST ONLY replacement raw collector')]])test(`${name} changed during a held request prevents publication`,async context=>{
 const h=harness(context,{hold:true}),pending=h.dialog.submit();await awaitRequest(h);change(h);const changed=structuredClone(h.input);h.held.resolve();await pending;
 assert.equal(h.publications.length,0);assert.deepEqual(h.input,changed);assert.deepEqual(h.reviews,[]);assert.equal(h.requests.length,1);assert.equal(h.dialog.open,true);assert.match(h.dialog.innerHTML,/Trip changed/);
});
test('cancel aborts held request and prevents any late publication or reopening',async context=>{
 const h=harness(context,{hold:true}),before=structuredClone(h.input),pending=h.dialog.submit();await awaitRequest(h);h.dialog.click('[data-source-close]');assert.equal(h.requests[0].signal.aborted,true);h.held.resolve();await pending;
 assert.equal(h.publications.length,0);assert.deepEqual(h.input,before);assert.equal(h.dialog.open,false);assert.deepEqual(h.reviews,[]);assert.equal(h.requests.length,1);
});
test('host preflight rejection never advertises a successful source batch',async context=>{
 const h=harness(context,{onPublish:()=>false}),before=structuredClone(h.input);await h.dialog.submit();assert.equal(h.publications.length,1);assert.deepEqual(h.input,before);assert.equal(h.dialog.querySelector('[data-source-review="inputs"]'),null);assert.match(h.dialog.innerHTML,/Trip changed/);assert.deepEqual(h.reviews,[]);
});
test('deadline crossing during synchronous host publication cannot leave ready result cards',async context=>{
 const h=harness(context,{onPublish:(prepared,input,setClock)=>{setClock(prepared.expiry);return true;}});await h.dialog.submit();assert.equal(h.publications.length,1);assert.equal(h.dialog.querySelector('[data-source-review="inputs"]'),null);assert.doesNotMatch(h.dialog.innerHTML,/Options ready to review|Milo is finding/);assert.match(h.dialog.innerHTML,/Sources expired/);assert.deepEqual(h.reviews,[]);
});
test('reported rows without price authority review read-only fuel discovery',async context=>{
 const h=harness(context,{noTicket:true});await h.dialog.submit();assert.equal(h.publications.length,1);assert.equal(h.publications[0].prepared.energy.status,'no-eligible-sources');assert.equal(h.publications[0].prepared.energy.results.stations.length,3);assert.match(h.dialog.innerHTML,/No current price ticket/);h.dialog.click('[data-source-review="fuel-discovery"]');assert.deepEqual(h.reviews,['fuel-discovery']);assert.equal(h.requests.length,1);
});
test('unsupported declared fuel cannot trigger a source batch even if its disabled control is altered',async context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');h.input.fuelGrade='GPLc';h.ui.open();
 assert.equal(h.dialog.querySelector('[data-source-field="energy"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="energy"]').checked,false);assert.match(h.dialog.innerHTML,/Source not supported/);
 h.dialog.querySelector('[data-source-field="energy"]').checked=true;await h.dialog.submit();assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);assert.match(h.dialog.innerHTML,/Source not supported/);
});
test('lost previous energy choices stay explicit and never advertise kept current sources',context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');h.input.retainedEnergy=true;h.input.energyChoicesLost=true;h.ui.open();
 assert.equal(h.dialog.querySelector('[data-source-field="energy"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="energy"]').checked,false);assert.match(h.dialog.innerHTML,/Review previous energy choices/);assert.doesNotMatch(h.dialog.innerHTML,/Chosen stops kept|Your chosen energy stops stay/);assert.equal(h.requests.length,0);
});
test('closing expired sources restores an enabled route action when the original entry is disabled',context=>{
 const h=harness(context),fallback=new Node('button',{});globalThis.document.querySelector=()=>fallback;h.setClock(h.input.areas.expiry);h.ui.render();h.container.querySelector('[data-source-open]').disabled=true;h.dialog.click('[data-source-close]');assert.equal(globalThis.document.activeElement,fallback);assert.equal(h.dialog.open,false);
});

test('missing meal departure time opens actual timing review without any discovery request',context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');const current=h.input.current;h.input.mealInput={snapshot:current.snapshot,schedule:{...current.schedule,departureTime:null},departureDate:current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();
 assert.equal(h.dialog.querySelector('[data-source-field="meals"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').checked,false);assert.match(h.dialog.innerHTML,/Set departure timing/);h.dialog.click('[data-source-review="inputs"]');assert.deepEqual(h.reviews,['inputs']);assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);
});
test('skip preferences do not offer or infer an unnecessary restaurant search',context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');const current=h.input.current,preferences=defaultMealPreferences();preferences.lunch.mode='skip';preferences.dinner.mode='skip';h.input.mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:preferences,foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();assert.equal(h.dialog.querySelector('[data-source-field="meals"]'),null);assert.equal(h.requests.length,0);
});

function easyBundle(captured,{meals=false,eligible=true,expiry=CLOCK+300000}={}){
 const plan=structuredClone(captured.current),stop=plan.snapshot.stops.find(stop=>stop.kind==='break');plan.id='TEST-ONLY-easy-1';plan.expiry=expiry;plan.snapshot.meals={version:1,meals:meals?[{stopId:stop.id,point:structuredClone(stop.point),intent:{meal:'lunch',localDate:'2026-10-04',start:'12:00',end:'14:00',timeZone:'Europe/Paris',minimumMinutes:30}}]:[]};
 return {plans:[plan],scope:plan.snapshot.stops.some(stop=>stop.kind==='stay')?'scheduled-trip-source-shortlist':'same-day-source-shortlist',expiry,assessment:{mode:'roads-stays',quoteExpiresAt:new Date(expiry).toISOString(),plans:[{candidateId:plan.id,planId:'TEST-ONLY-road-1',drivingSeconds:7200,distanceMeters:200000,mealsEligible:eligible,knownSubtotalCents:0,totalTripCostCents:null}]}};
}
test('explicit same-day generation accepts unchanged draft without supplier requests or automatic Apply',async context=>{
 const calls=[],applied=[],h=harness(context,{onGenerate:async(prepared,captured,options)=>{assert.equal(options.isCurrent(),true);calls.push({prepared,captured,options});return easyBundle(captured);},onApplyDraft:plan=>{applied.push(plan);return true;}});
 const original=structuredClone(h.input);
 const button=h.dialog.querySelector('[data-source-generate]');assert.ok(button);assert.equal(button.disabled,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;
 await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,1);assert.equal(calls.length,1);assert.equal(applied.length,0);assert.deepEqual(h.input,original);assert.match(h.dialog.innerHTML,/Shortest driving|Fuel and charging are not planned/);
 h.dialog.click('[data-easy-apply="TEST-ONLY-easy-1"]');assert.equal(applied.length,1);assert.equal(h.dialog.open,false);assert.equal(h.dialog.querySelector('[data-easy-review]'),null);
});
test('meal draft Apply needs its own explicit location and opening-hours acknowledgement',async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');
 assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-1"]').disabled,true);h.dialog.click('[data-easy-apply="TEST-ONLY-easy-1"]');assert.equal(applied.length,0);
 assert.equal(h.dialog.querySelector('[data-easy-source]').getAttribute('href'),'https://example.com/meal');assert.equal(h.dialog.querySelector('[data-easy-call]').getAttribute('href'),'tel:+33123456789');const ack=h.dialog.querySelector('[data-easy-review="TEST-ONLY-easy-1"]');assert.ok(ack);ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-1"]').disabled,false);h.dialog.click('[data-easy-apply="TEST-ONLY-easy-1"]');assert.equal(applied.length,1);
});
for(const [name,mutate]of [['close',h=>h.dialog.click('[data-source-close]')],['offline',()=>{globalThis.navigator.onLine=false;}],['trip changed',h=>{h.input.current.settings.party.adults=3;}],['raw source changed',h=>h.setGuard('different source')],['source expired',h=>h.setClock(CLOCK+900000)]])test(`held draft generation cannot publish or Apply after ${name}`,async context=>{
 const held=deferred(),applied=[],calls=[],h=harness(context,{onGenerate:async(_prepared,captured,options)=>{calls.push(options);options.onProgress({completed:1,total:3});await held.promise;return easyBundle(captured);},onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;const pending=h.dialog.submit('[data-source-generate]');for(let i=0;i<20&&!calls.length;i++)await Promise.resolve();assert.equal(calls.length,1);assert.match(h.dialog.innerHTML,/1\/3/);assert.equal(calls[0].isCurrent(),true);mutate(h);assert.equal(calls[0].isCurrent(),false);held.resolve();await pending;assert.equal(applied.length,0);assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.equal(h.requests.length,0);if(name==='close'){assert.equal(calls[0].signal.aborted,true);assert.equal(h.dialog.open,false);}
});
test('source publication is rebased before generation and later source changes still revoke drafts',async context=>{
 let h;const calls=[];h=harness(context,{onPublish:(_prepared,input)=>{input.retainedRecords=[{id:'TEST ONLY freshly delivered record'}];h.setGuard('post-publication guard');return true;},onGenerate:async(_prepared,captured,options)=>{assert.equal(options.isCurrent(),true);assert.deepEqual(captured.retainedRecords,h.input.retainedRecords);calls.push(captured);return easyBundle(captured);},onApplyDraft:()=>true});await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,1);assert.equal(calls.length,1);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,false);h.setGuard('later source edit');h.dialog.click('[data-easy-apply]');assert.equal(h.dialog.open,true);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
});
test('each candidate needs its own acknowledgement and changing a check preserves focus',async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured,{meals:true}),second=structuredClone(bundle.plans[0]);second.id='TEST-ONLY-easy-2';bundle.plans.push(second);bundle.assessment.plans.push({...bundle.assessment.plans[0],candidateId:second.id,planId:'TEST-ONLY-road-2',drivingSeconds:9000});return bundle;},onApplyDraft:plan=>{applied.push(plan.id);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');const ack=h.dialog.querySelector('[data-easy-review="TEST-ONLY-easy-1"]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(globalThis.document.activeElement.getAttribute('data-easy-review'),'TEST-ONLY-easy-1');assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-1"]').disabled,false);assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-2"]').disabled,true);h.dialog.click('[data-easy-apply="TEST-ONLY-easy-2"]');assert.deepEqual(applied,[]);
});
test('draft acknowledgement and language redraw preserve review scroll but reopening starts at the top',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;h.dialog.querySelector('.source-body').scrollTop=90;await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('.source-body').scrollTop,0,'new result stage starts at its top');
 h.dialog.querySelector('.source-body').scrollTop=482;const ack=h.dialog.querySelector('[data-easy-review]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('.source-body').scrollTop,482,'acknowledgement keeps the selected card visible');assert.equal(globalThis.document.activeElement.getAttribute('data-easy-review'),'TEST-ONLY-easy-1');
 h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Appliquer ce trajet/);assert.equal(h.dialog.querySelector('.source-body').scrollTop,482,'language redraw keeps the same review position');assert.equal(h.dialog.querySelector('[data-easy-review]').checked,true);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,false);
 h.dialog.click('[data-source-close]');h.ui.open();assert.equal(h.dialog.querySelector('.source-body').scrollTop,0);assert.equal(h.dialog.querySelector('[data-easy-review]'),null);
});
for(const reason of ['meal timing','exceeded budget'])test(`${reason} blocks Apply even after explicit review`,async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured,{meals:true,eligible:reason!=='meal timing'});if(reason==='exceeded budget')bundle.assessment.plans[0].budgetStatus='exceeded';return bundle;},onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');const ack=h.dialog.querySelector('[data-easy-review]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);h.dialog.click('[data-easy-apply]');assert.equal(applied.length,0);assert.equal(h.dialog.querySelector('[data-easy-recommended]'),null);
});
test('bundle expiry is checked on Apply without relying on timers',async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');h.setClock(CLOCK+300000);h.dialog.click('[data-easy-apply]');assert.equal(applied.length,0);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);assert.equal(h.dialog.open,true);
});
test('refused Apply leaves reviewed choices open and does not report success',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:()=>false});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');h.dialog.click('[data-easy-apply]');assert.equal(h.dialog.open,true);assert.match(h.dialog.innerHTML,/Draft was not applied/);
});
test('missing meal timing blocks forged Easy submit before source work',async context=>{
 const calls=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{calls.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');const current=h.input.current;h.input.mealInput={snapshot:current.snapshot,schedule:{...current.schedule,departureTime:null},departureDate:current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);assert.equal(calls.length,0);
});
test('unchecking an unmet suggested meal blocks generation before any source query',async context=>{
 const calls=[],h=harness(context,{guidance:true,onGenerate:async(_prepared,captured)=>{calls.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');const current=h.input.current;current.schedule.departureTime='11:00';h.input.mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();const meals=h.dialog.querySelector('[data-source-field="meals"]');assert.equal(meals.checked,true);meals.checked=false;h.dialog.listeners.get('change')({target:meals});assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);assert.equal(calls.length,0);assert.match(h.dialog.innerHTML,/Include meals/);
});
test('fulfilled mandatory meal remains intact and generates without a restaurant lookup',async context=>{
 const calls=[],h=harness(context,{onGenerate:async(prepared,captured)=>{calls.push({prepared,captured});return easyBundle(captured,{meals:true});},onApplyDraft:()=>true});h.dialog.click('[data-source-close]');const current=h.input.current,preferences=defaultMealPreferences();preferences.minimumMinutes=15;current.schedule.departureTime='11:00';current.snapshot.meals={version:1,meals:[{stopId:current.snapshot.stops[0].id,point:structuredClone(current.snapshot.stops[0].point),intent:{meal:'lunch',localDate:current.settings.departureDate,timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:15}}]};h.input.mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:preferences,foodPreferences:[],meals:current.snapshot.meals,radiusMeters:1000};const original=structuredClone(h.input);h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').checked,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(calls.length,1);assert.equal(calls[0].prepared.meals,null);assert.deepEqual(calls[0].captured.current.snapshot.meals,original.current.snapshot.meals);assert.deepEqual(h.input,original);assert.equal(h.requests.length,0);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
});
test('advanced mode does not expose Easy generation',context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');h.input.current.mode='energy-timing';h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]'),null);assert.equal(h.requests.length,0);
});
test('chosen scheduled stay permits Easy generation and preserves reservation and contacts on Apply',async context=>{
 const applied=[],h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:plan=>{applied.push(plan);return true;}}),original=structuredClone(h.input.current.snapshot.stops);assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);assert.equal(h.dialog.querySelector('[data-source-field="stays"]').checked,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.ok(h.dialog.querySelector('[data-easy-stay]'));assert.match(h.dialog.innerHTML,/2026-10-03.*2026-10-04/);assert.match(h.dialog.innerHTML,/2026-10-04.*08:00/);assert.equal(h.dialog.querySelector('[data-easy-source]').getAttribute('href'),'https://example.com/hotel');assert.equal(h.dialog.querySelector('[data-easy-call]').getAttribute('href'),'tel:+33111111111');h.dialog.click('[data-easy-apply]');assert.equal(applied.length,1);assert.deepEqual(applied[0].snapshot.stops,original);assert.deepEqual(h.input.current.snapshot.stops,original);assert.equal(applied[0].snapshot.stops[0].reservation,'confirmed');
});
test('chosen stay with no remaining source anchors still permits complete scheduled drafts',async context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');h.input.areas.anchors=[];h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.ok(h.dialog.querySelector('[data-easy-draft]'));assert.equal(h.requests.length,0);
});
for(const [name,change]of [['missing overnight departure',h=>{h.input.current.schedule.stops[0].nextDepartureLocal=null;}],['checkout conflict',h=>{h.input.current.schedule.stops[0].nextDepartureLocal='2026-10-05T08:00';}],['unknown break duration',h=>{h.input.current.schedule.stops[1].breakMinutes=null;}],['unknown departure',h=>{h.input.current.schedule.departureTime=null;}]])test(`${name} withholds Easy before providers even without meal preferences`,async context=>{
 const generated=[],h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>{generated.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');change(h);h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(generated.length,0);assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);h.dialog.click('[data-source-review="inputs"]');assert.deepEqual(h.reviews,['inputs']);assert.equal(h.dialog.open,false);
});
for(const [departureDate,checkout]of [['2026-03-28','2026-03-29'],['2026-10-24','2026-10-25']])test('invalid or ambiguous DST stay departure cannot consume source calls',async context=>{
 const calls=[],h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>{calls.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');const value=h.input.current,stay=value.snapshot.stops[0];value.settings.departureDate=departureDate;value.journey.context.departureDate=departureDate;stay.checkin=departureDate;stay.checkout=checkout;value.schedule.stops[0].nextDepartureLocal=checkout+'T02:30';h.input.areas.anchors=[];h.input.areas.roadIdentity=liveHotelRoadContext(value.snapshot,{now:CLOCK}).identity;h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(calls.length,0);assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);
});
test('more than two retained stays keeps Easy outside its bounded scope',context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');const stay=h.input.current.snapshot.stops[0];h.input.current.snapshot.stops.push({...structuredClone(stay),id:'TEST ONLY second stay'},{...structuredClone(stay),id:'TEST ONLY third stay'});h.input.areas.anchors=[];h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]'),null);assert.equal(h.requests.length,0);
});
test('uncovered source night keeps manual hotel preparation without an Easy entry',context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');h.input.areas.anchors=[{kind:'overnight-anchor',day:1,anchorToken:'A'.repeat(32),checkin:'2026-10-03',checkout:'2026-10-04',anchorExpiresAt:new Date(CLOCK+900000).toISOString()}];h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]'),null);assert.equal(h.dialog.querySelector('[data-source-field="stays"]').checked,true);assert.ok(h.dialog.querySelector('[data-source-search]'));assert.equal(h.requests.length,0);
});
test('scheduled meal draft shows its dated intent and scoped EN/FR labels',async context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.match(h.dialog.innerHTML,/Scheduled trip drafts/);assert.match(h.dialog.innerHTML,/Lunch.*2026-10-04.*12:00.*14:00.*Europe\/Paris/);assert.ok(h.dialog.querySelector('[data-easy-meal-window]'));assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Trajets avec séjours prévus/);assert.match(h.dialog.innerHTML,/Déjeuner/);assert.match(h.dialog.innerHTML,/Départ suivant/);
});
for(const [name,quote,foreign,expected]of [['ready',{status:'ready',priceCents:10000,currency:'EUR'},false,'€100.00'],['unknown',{status:'unknown',priceCents:10000,currency:'EUR'},false,'Price unconfirmed'],['foreign candidate',{status:'ready',priceCents:10000,currency:'EUR'},true,'Price unconfirmed']])test(`stay price uses only its matching assessment ${name} evidence`,async context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured),plan=bundle.plans[0];bundle.assessment.candidateContexts=[{candidateId:foreign?'OTHER-CANDIDATE':plan.id,stayQuotes:[{stopId:plan.snapshot.stops.find(stop=>stop.kind==='stay').id,...quote}]}];return bundle;},onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.ok(h.dialog.querySelector('[data-easy-stay-price]'));assert.ok(h.dialog.innerHTML.includes(expected));assert.match(h.dialog.innerHTML,/Hotel quote/);assert.match(h.dialog.innerHTML,/Full trip cost and budget remain unverified/);if(name!=='ready')assert.equal(h.dialog.innerHTML.includes('€100.00'),false);h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Séjour estimé/);
});
for(const [overnight,scope]of [[true,'same-day-source-shortlist'],[false,'scheduled-trip-source-shortlist']])test('bundle scope must match whether the captured trip has scheduled stays',async context=>{
 const h=harness(context,{overnight,onGenerate:async(_prepared,captured)=>({...easyBundle(captured),scope}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.equal(h.dialog.open,true);
});
for(const mutate of [bundle=>{bundle.scope='full-trip';},bundle=>{bundle.plans.push(bundle.plans[0]);},bundle=>{bundle.assessment.plans[0].candidateId='forged';},bundle=>{bundle.expiry=CLOCK;}])test('invalid or unmatched bundle cannot render an applicable draft',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured);mutate(bundle);return bundle;},onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.equal(h.dialog.open,true);
});
