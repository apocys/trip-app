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
 constructor(tag,attrs){this.tag=tag;this.attrs=attrs;this.value=attrs.value??'';this.checked=Object.hasOwn(attrs,'checked');this.disabled=Object.hasOwn(attrs,'disabled');this.isConnected=true;}
 getAttribute(name){return this.attrs[name]??null;}
 hasAttribute(name){return Object.hasOwn(this.attrs,name);}
 removeAttribute(name){delete this.attrs[name];}
 closest(selector){return selector==='button'&&this.tag==='button'?this:null;}
 focus(){globalThis.document.activeElement=this;}
}
class Surface {
 constructor(){this.listeners=new Map();this.classList={add(){}};this.open=false;this.nodes=[];this.html='';}
 set innerHTML(value){this.html=value;this.nodes=[];for(const match of value.matchAll(/<(input|button)\b([^>]*)>/g)){const attrs={};for(const item of match[2].matchAll(/([^\s=]+)(?:="([^"]*)")?/g))attrs[item[1]]=item[2]??'';this.nodes.push(new Node(match[1],attrs));}}
 get innerHTML(){return this.html;}
 addEventListener(name,handler){this.listeners.set(name,handler);}
 removeEventListener(name){this.listeners.delete(name);}
 querySelectorAll(selector){return selector==='[data-source-field]'?this.nodes.filter(node=>node.hasAttribute('data-source-field')):[];}
 querySelector(selector){const field=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);return field?this.nodes.find(node=>node.hasAttribute(field[1])&&(field[2]===undefined||node.getAttribute(field[1])===field[2]))??null:null;}
 replaceChildren(){this.innerHTML='';}
 showModal(){this.open=true;}
 close(){this.open=false;}
 submit(){return this.listeners.get('submit')({preventDefault(){}});}
 click(selector){const target=this.querySelector(selector);assert.ok(target,selector);this.listeners.get('click')({target});}
}
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}
function harness(context,{hold=false,noTicket=false,onPublish=()=>true}={}){
 const originalNow=Date.now,originals=new Map(['document','navigator','Element','setTimeout','clearTimeout'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 let clock=CLOCK,guard='TEST ONLY raw collector revision',timerSequence=0,sourceCalls=0,holding=false;
 const timers=new Map(),requests=[],publications=[],reviews=[],held=deferred();
 Object.defineProperty(globalThis,'document',{configurable:true,value:{activeElement:null}});Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});Object.defineProperty(globalThis,'Element',{configurable:true,value:Node});
 Object.defineProperty(globalThis,'setTimeout',{configurable:true,value:(callback,delay)=>{const id=++timerSequence;timers.set(id,{callback,delay});return id;}});Object.defineProperty(globalThis,'clearTimeout',{configurable:true,value:id=>timers.delete(id)});Date.now=()=>clock;
 const fixture=selectedItineraryFixture(),current=structuredClone(fixture.current);current.snapshot.historical=false;current.energyDraft.joint=false;current.mode='roads-stays';
 current.journey={road:{quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId},context:{departureDate:current.settings.departureDate,party:structuredClone(current.settings.party),stops:structuredClone(current.snapshot.stops),schedule:structuredClone(current.schedule)}};
 const api=createLiveTripServices({env:{},now:()=>clock}),roadRequest={origin:current.snapshot.origin,destination:current.snapshot.destination,waypoints:current.snapshot.stops.map(stop=>stop.point)};
 current.snapshot.result=api.register(current.snapshot.result,roadRequest);current.sourceExpiry=current.snapshot.result.quoteExpiresAt;
 const input={current,areas:{roadIdentity:liveHotelRoadContext(current.snapshot,{now:CLOCK}).identity,expiry:CLOCK+900000,anchors:[]},sourceBusy:false,kind:'petrol',fuelGrade:'E10',chargingFilters:{connector:'any',minPowerKw:0},guestNationality:'',childAges:[],retainedEnergy:false,retainedRecords:[]};
 assert.equal(overnightJourneyContext(current,input.areas,{now:CLOCK}).reason,'noOvernight','the current registered road must reach real source preparation');
 const feed=async search=>{sourceCalls++;return {status:'ready',searchMode:'coordinates',coordinates:search.coordinates,radiusKm:10,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',fetchedAt:new Date(CLOCK).toISOString(),totalReportedMatches:1,truncated:false,stations:[{id:'test-fuel-'+sourceCalls,address:'10 TEST ONLY road',city:'Test city',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:new Date(noTicket?CLOCK-86400001:CLOCK).toISOString(),fetchedAt:new Date(CLOCK).toISOString(),stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:search.coordinates[0],lat:search.coordinates[1]}}]};};
 const container=new Surface(),dialog=new Surface();
 const ui=createTripSourcePreparation({container,dialog,getInput:()=>input,getGuard:()=>guard,getLanguage:()=> 'en',request:async(path,body,{signal})=>{requests.push({path,body:structuredClone(body),signal});assert.equal(path,'/api/fuel-corridor');const payload=await api.fuelCorridor(body,{queryFuel:feed,signal});if(hold){holding=true;await held.promise;}return payload;},onPrepared:(prepared,original)=>{publications.push({prepared:structuredClone(prepared),original:structuredClone(original)});return onPublish(prepared,input,value=>{clock=value;});},onReview:panel=>reviews.push(panel)});
 context.after(()=>{ui.destroy();Date.now=originalNow;for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});ui.open();
 return {ui,input,container,dialog,requests,publications,reviews,timers,held,get holding(){return holding;},get sourceCalls(){return sourceCalls;},setClock:value=>{clock=value;},setGuard:value=>{guard=value;}};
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
