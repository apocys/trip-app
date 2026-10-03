import test from 'node:test';
import assert from 'node:assert/strict';
import {createMealAgenda} from '../public/meal-agenda-ui.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {createTripSchedule} from '../public/trip-schedule-ui.mjs';
import {createFuelSearch} from '../public/fuel-ui.mjs';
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

function fuelFixture(){
 const container=new Node(),controls=new Node(),button=new Button(),publications=[];let current={vehicle:'petrol',sample:false,destination:{label:'TEST ONLY destination',coordinates:[2,48]},stops:[]};
 const ui=createFuelSearch({container,controls,button,t:key=>key,getLanguage:()=> 'en',getContext:()=>current,onAddBreak:()=>false,onFeedback:()=>{},onData:data=>publications.push(data)});
 return {ui,container,controls,button,publications,set vehicle(value){current={...current,vehicle:value};}};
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
