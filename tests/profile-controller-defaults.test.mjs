import test from 'node:test';
import assert from 'node:assert/strict';
import {createMealAgenda} from '../public/meal-agenda-ui.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {createTripSchedule} from '../public/trip-schedule-ui.mjs';
import {createFuelSearch} from '../public/fuel-ui.mjs';
import {createRestaurantSearch} from '../public/restaurant-search-ui.mjs';
import {FUEL_SOURCE_URL} from '../public/fuel-search.mjs';
import {declaredJourneyActivity} from '../public/energy-plan-ui.mjs';
import {itineraryPlanForApply} from '../public/itinerary-comparison-ui.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK} from './fixtures/selected-itinerary-fixture.mjs';

class Node {
 constructor(attrs={},value=''){this.attrs=attrs;this.value=value;this.listeners=new Map();this.dataset=Object.fromEntries(Object.entries(attrs).filter(([key])=>key.startsWith('data-')).map(([key,value])=>[key.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase()),value]));this.innerHTML='';this.hidden=false;this.disabled=false;}
 addEventListener(name,handler){this.listeners.set(name,handler);}
 removeEventListener(name){this.listeners.delete(name);}
 querySelector(selector){if(selector==='[data-meal-panel]')return this.innerHTML.includes('data-meal-panel')?{open:true}:null;if(selector==='[data-meal-results]')return this.mealResults??=new Node();return this.elements?.get(selector)??null;}
 querySelectorAll(){return [];}
 setAttribute(name,value){this.attrs[name]=value;}
 hasAttribute(name){return Object.hasOwn(this.attrs,name);}
 closest(){return this;}
}
class Input extends Node {} class Select extends Node {} class Button extends Node {}
async function environment(run){
 const names=['window','document','navigator','Element','HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLButtonElement','fetch'],saved=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)])),cleanup=[];let calls=0,request=async()=>{throw new Error('Unexpected provider request');};
 for(const [name,value] of Object.entries({window:{addEventListener(){}},document:{activeElement:null},navigator:{onLine:true},Element:Node,HTMLElement:Node,HTMLInputElement:Input,HTMLSelectElement:Select,HTMLButtonElement:Button,fetch:(...args)=>{calls++;return request(...args);}}))Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
 try{await run({dispose:fn=>cleanup.push(fn),get calls(){return calls;},set request(value){request=value;}});}finally{for(const dispose of cleanup)dispose();for(const [name,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}}
}
const customPreferences=()=>({version:1,minimumMinutes:45,lunch:{mode:'packed',start:'11:30',end:'13:30'},dinner:{mode:'skip',start:'18:00',end:'20:00'}});

test('empty restaurant selection skips source context before and after revocation',async()=>environment(async env=>{
 const reads={snapshot:0,food:0},ui=createRestaurantSearch({container:new Node(),getLanguage:()=> 'en',getSnapshot:()=>{reads.snapshot++;return null;},getFoodPreferences:()=>{reads.food++;return [];}});
 env.dispose(()=>ui.destroy());
 assert.equal(ui.getSelection(),null);assert.deepEqual(reads,{snapshot:0,food:0},'No captured restaurant result needs a source context');
 ui.revokeContext();
 assert.equal(ui.getSelection(),null);assert.deepEqual(reads,{snapshot:0,food:0},'Revocation leaves an empty selection without reading the road or profile');
 assert.equal(env.calls,0);
}));

test('meal profile preferences validate atomically, detach values and rebuild mounted controls without requests',async()=>environment(async env=>{
 const container=new Node();let changes=0;const ui=createMealAgenda({container,getLanguage:()=> 'en',onPreferencesChange:()=>changes++});
 env.dispose(()=>ui.destroy());assert.deepEqual(ui.getPreferences(),defaultMealPreferences());
 ui.setContext({snapshot:{},stops:[],settings:{timeZone:'Europe/Paris'},departureDate:'2026-10-03'});assert.match(container.innerHTML,/value="12:00"/);
 const incoming=customPreferences();ui.setPreferences(incoming);assert.equal(changes,1);assert.match(container.innerHTML,/value="11:30"/);assert.match(container.innerHTML,/value="45"/);assert.deepEqual(ui.getPreferences(),incoming);
 incoming.lunch.start='10:00';const read=ui.getPreferences();read.dinner.mode='suggest';assert.equal(ui.getPreferences().lunch.start,'11:30');assert.equal(ui.getPreferences().dinner.mode,'skip');
 const before=ui.getPreferences(),markup=container.innerHTML;for(const bad of [null,{...customPreferences(),minimumMinutes:0},{...customPreferences(),lunch:{mode:'packed',start:'23:00',end:'01:00'}},{...customPreferences(),quoteToken:'secret'}]){assert.throws(()=>ui.setPreferences(bad));assert.deepEqual(ui.getPreferences(),before);assert.equal(container.innerHTML,markup);assert.equal(changes,1);}
 assert.equal(env.calls,0);ui.destroy();
}));

test('schedule meal defaults revoke retained clocks while preserving trip date, schedule and dated meal intents',async t=>environment(async env=>{
 t.mock.method(Date,'now',()=>SELECTED_ITINERARY_CLOCK);const source=selectedItineraryFixture();source.current.snapshot.historical=false;source.current.snapshot.meals={version:1,meals:[{stopId:source.stops[0].id,point:structuredClone(source.stops[0].point),intent:{meal:'lunch',localDate:'2026-10-03',timeZone:'Europe/Paris',start:'09:30',end:'10:00',minimumMinutes:15}}]};Object.assign(source.draft.stops[0].window,{required:true,earliest:'2026-10-03T09:30',latest:'2026-10-03T10:00',allowWait:true});
 const {plan,result}=await source.assess(),row=result.plans.find(value=>value.actions.some(action=>action.offerId==='selected')),prepared=itineraryPlanForApply(plan,result,[plan],{planId:row.planId,now:SELECTED_ITINERARY_CLOCK});
 const container=new Node(),mealContainer=new Node(),clock=new Node();container.elements=new Map([['[data-schedule-results]',new Node()],['[data-schedule-stop-time="0"]',clock]]);let changes=0,mealChanges=0,date=prepared.settings.departureDate;
 const ui=createTripSchedule({container,mealContainer,t:key=>key,getLanguage:()=> 'en',getStops:()=>prepared.snapshot.stops,getDepartureDate:()=>date,onDepartureDate:value=>date=value,onChange:()=>changes++,onMealPreferencesChange:()=>mealChanges++,getActivitySeconds:()=>declaredJourneyActivity(prepared.energyDraft,prepared.snapshot.stops)});
 env.dispose(()=>ui.destroy());
 ui.setSettings(prepared.schedule);ui.setMeals(prepared.snapshot.meals);ui.setSnapshot(prepared.snapshot);assert.equal(ui.setAssessedJourney(prepared),true);assert.match(clock.innerHTML,/data-schedule-wait/);const before={schedule:ui.getSettings(),notes:ui.getMeals(),changes,html:clock.innerHTML};
 assert.throws(()=>ui.setMealPreferences({...customPreferences(),minimumMinutes:0}));assert.equal(clock.innerHTML,before.html);assert.equal(changes,before.changes);assert.equal(mealChanges,0);
 const preferences=customPreferences();ui.setMealPreferences(preferences);assert.doesNotMatch(clock.innerHTML,/data-schedule-wait/);assert.equal(changes,before.changes+1);assert.equal(mealChanges,1);assert.deepEqual(ui.getSettings(),before.schedule);assert.deepEqual(ui.getMeals(),before.notes);assert.equal(date,prepared.settings.departureDate);
 preferences.lunch.start='10:00';assert.equal(ui.getMealPreferences().lunch.start,'11:30');assert.equal(env.calls,0);ui.destroy();
}));

function fuelFixture(overrides={},onData=_data=>{}){
 const container=new Node(),controls=new Node(),button=new Button(),publications=[],comparisons=[];let current={vehicle:'petrol',sample:false,destination:{label:'TEST ONLY destination',coordinates:[2,48]},stops:[],...overrides};
 const ui=createFuelSearch({container,controls,button,t:key=>key,getLanguage:()=> 'en',getContext:()=>current,onAddBreak:()=>false,onFeedback:()=>{},onData:data=>{publications.push(data);onData(data);},onCompareStation:id=>{comparisons.push(id);return true;}});
 return {ui,container,controls,button,publications,comparisons,set vehicle(value){current={...current,vehicle:value};},set snapshot(value){current={...current,snapshot:value};}};
}
test('fuel defaults only retain compatible grades, reject malformed values atomically and survive vehicle reset',async()=>environment(async env=>{
 const f=fuelFixture();assert.deepEqual(f.ui.getProfileDefaults(),{fuelGrade:'E10'});const before=f.controls.innerHTML,count=f.publications.length;
 f.ui.applyProfileDefaults({});assert.equal(f.publications.length,count);
 for(const bad of [null,[],{fuelGrade:'Gazole'},{fuelGrade:'GPLc'},{fuelGrade:'kerosene'},{fuelGrade:undefined}]){assert.throws(()=>f.ui.applyProfileDefaults(bad));assert.equal(f.controls.innerHTML,before);assert.deepEqual(f.ui.getProfileDefaults(),{fuelGrade:'E10'});assert.equal(f.publications.length,count);}
 const incoming={fuelGrade:'SP98'};f.ui.applyProfileDefaults(incoming);incoming.fuelGrade='SP95';const read=f.ui.getProfileDefaults();read.fuelGrade='E85';assert.deepEqual(f.ui.getProfileDefaults(),{fuelGrade:'SP98'});assert.match(f.controls.innerHTML,/<option value="SP98" selected>/);
 f.vehicle='diesel';f.ui.applyProfileDefaults({fuelGrade:'Gazole'});assert.deepEqual(f.ui.getProfileDefaults(),{fuelGrade:'Gazole'});f.vehicle='petrol';f.ui.applyProfileDefaults({fuelGrade:'E85'});assert.deepEqual(f.ui.getProfileDefaults(),{fuelGrade:'E85'});
 f.controls.listeners.get('change')({target:Object.assign(new Select({},'GPLc'),{id:'fuel-grade'})});assert.deepEqual(f.ui.getProfileDefaults(),{});f.vehicle='ev';assert.deepEqual(f.ui.getProfileDefaults(),{});assert.throws(()=>f.ui.applyProfileDefaults({fuelGrade:'E10'}));assert.equal(env.calls,0);f.ui.cancel();
}));
test('applying a fuel profile clears source data and prevents an older lookup from publishing',async()=>environment(async env=>{
 const f=fuelFixture();let resolve,signal;env.request=async(_url,options)=>{signal=options.signal;return new Promise(done=>resolve=done);};f.button.listeners.get('click')();assert.equal(env.calls,1);assert.equal(f.button.disabled,true);
 f.ui.applyProfileDefaults({fuelGrade:'SP98'});assert.equal(signal.aborted,true);assert.equal(f.button.disabled,false);assert.equal(f.publications.at(-1),null);const after=f.publications.length;
 resolve({ok:true,json:async()=>({status:'ready',stations:[],fetchedAt:new Date().toISOString(),sourceUrl:'https://example.com'})});await new Promise(done=>setImmediate(done));assert.equal(f.publications.length,after);assert.equal(env.calls,1);assert.deepEqual(f.ui.getProfileDefaults(),{fuelGrade:'SP98'});f.ui.cancel();
}));
test('settled reported source results clear on fuel profile apply without triggering a replacement query',async()=>environment(async env=>{
 const f=fuelFixture(),reply={status:'ready',stations:[],fetchedAt:new Date().toISOString()};env.request=async()=>({ok:true,json:async()=>reply});f.button.listeners.get('click')();await new Promise(done=>setImmediate(done));assert.equal(f.publications.at(-1),reply);
 f.ui.applyProfileDefaults({fuelGrade:'SP95'});assert.equal(f.publications.at(-1),null);assert.equal(env.calls,1);assert.equal(f.button.disabled,false);assert.match(f.controls.innerHTML,/<option value="SP95" selected>/);f.ui.cancel();
}));

const FUEL_CLOCK=Date.parse('2026-10-28T09:00:00Z');
function fuelRoad(){return {historical:false,selectedRouteId:'test-only-road',result:{status:'ready',dataMode:'provider-reference',providerMode:'configured',quoteToken:'r'.repeat(32),fetchedAt:new Date(FUEL_CLOCK).toISOString(),quoteExpiresAt:new Date(FUEL_CLOCK+600000).toISOString(),routes:[{id:'test-only-road',geometry:{type:'LineString',coordinates:[[2,48],[3,48]]}}]}};}
function fuelEvidence({now=Date.now(),token='f',lifetime=5000}={}){
 const stamp=new Date(now).toISOString(),station={id:'test-only-fuel',address:'TEST ONLY fuel avenue',city:'TEST ONLY town',coordinates:{lon:2.5,lat:48},fuel:'E10',sourceUrl:FUEL_SOURCE_URL,priceMilliEurosPerLitre:1700,pricePerLitre:1.7,observedAt:stamp,fetchedAt:stamp,freshness:'reported-within-24h',stockStatus:'unknown'};
 return {status:'ready',searchMode:'corridor',scope:'sampled-road-areas',coverageComplete:false,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE_URL,routeId:'test-only-road',fuel:'E10',fuelToken:token.repeat(32),fuelExpiresAt:new Date(now+lifetime).toISOString(),fetchedAt:stamp,eligibleStationIds:[station.id],stations:[station]};
}
function acceptFuel(f,data){const accept=f.ui.prepareResultAcceptance(data);assert.equal(typeof accept,'function','A bounded fresh private fuel source remains acceptable');accept();return f.publications.at(-1);}
function fuelSelect(f,id,value){f.controls.listeners.get('change')({target:Object.assign(new Select({},value),{id})});}
function compareFuel(f){f.container.listeners.get('click')({target:new Button({'data-fuel-compare':'0'})});}

test('empty fuel presentation publishes initial absence once and suppresses duplicate refresh, cancel and revoke cascades',async()=>environment(async env=>{
 const f=fuelFixture();assert.deepEqual(f.publications,[null],'Initial absence must still reach downstream controllers exactly once');
 for(const action of [()=>f.ui.refreshContext(),()=>f.ui.refreshContext(),()=>f.ui.cancel(),()=>{f.ui.revokeContext();f.ui.refreshContext();},()=>f.ui.cancel()]){action();assert.deepEqual(f.publications,[null]);}
 assert.equal(env.calls,0);assert.equal(f.button.disabled,false);f.ui.cancel();
}));

test('fresh accepted fuel data still republishes the same object on every explicit context refresh',async t=>environment(async env=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:FUEL_CLOCK});const f=fuelFixture({snapshot:fuelRoad()}),reply=fuelEvidence(),published=acceptFuel(f,reply);
 assert.deepEqual(published,reply);assert.notEqual(published,reply,'Accepted source ownership stays detached');
 const before=f.publications.length;f.ui.refreshContext();f.ui.refreshContext();assert.equal(f.publications.length,before+2);assert.ok(f.publications.slice(before).every(value=>value===published));compareFuel(f);assert.deepEqual(f.comparisons,['test-only-fuel']);assert.equal(env.calls,0);f.ui.cancel();
}));

test('reentrant fresh acceptance during withdrawal cannot suppress the later source withdrawal',async t=>environment(async env=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:FUEL_CLOCK});let reenter=false,accepted=0;const replacement=fuelEvidence({token:'g'});
 const f=fuelFixture({snapshot:fuelRoad()},data=>{if(data===null&&reenter){reenter=false;accepted++;acceptFuel(f,replacement);}});acceptFuel(f,fuelEvidence());
 reenter=true;f.ui.cancel();assert.equal(accepted,1,'The downstream callback accepts fresh evidence exactly once');assert.equal(f.publications.at(-1).fuelToken,replacement.fuelToken);compareFuel(f);assert.deepEqual(f.comparisons,['test-only-fuel']);const before=f.publications.length;
 f.ui.cancel();assert.deepEqual(f.publications.slice(before),[null],'The nested fresh publication must not be overwritten by the outer withdrawal flag');compareFuel(f);assert.equal(f.comparisons.length,1);f.ui.refreshContext();assert.equal(f.publications.length,before+1);assert.equal(env.calls,0);
}));

for(const cause of ['cancel','route','grade','expiry'])test(`fuel ${cause} publishes the first source withdrawal once while a later fresh result and station action remain available`,async t=>environment(async env=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:FUEL_CLOCK});const road=fuelRoad(),f=fuelFixture({snapshot:road});acceptFuel(f,fuelEvidence());compareFuel(f);assert.deepEqual(f.comparisons,['test-only-fuel']);const before=f.publications.length;
 if(cause==='cancel')f.ui.cancel();
 if(cause==='route'){f.snapshot={...road,selectedRouteId:'changed-road',result:{...road.result,routes:[{id:'changed-road'}]}};f.ui.refreshContext();}
 if(cause==='grade')fuelSelect(f,'fuel-grade','SP95');
 if(cause==='expiry')t.mock.timers.tick(5001);
 assert.deepEqual(f.publications.slice(before),[null],'The first withdrawal must propagate exactly once');compareFuel(f);assert.equal(f.comparisons.length,1,'A stale station action cannot survive withdrawal');
 f.ui.refreshContext();f.ui.cancel();assert.equal(f.publications.length,before+1,'Repeated absence must not rerender downstream controllers');
 if(cause==='route')f.snapshot=road;if(cause==='grade')fuelSelect(f,'fuel-grade','E10');f.ui.refreshContext();const after=f.publications.length;
 const reply=fuelEvidence({token:'g'}),fresh=acceptFuel(f,reply);assert.deepEqual(fresh,reply);assert.ok(f.publications.length>after,'New source evidence must publish after withdrawal');compareFuel(f);assert.equal(f.comparisons.length,2);assert.equal(env.calls,0);f.ui.cancel();
}));
