import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createEnergyPlanner,journeyRequestFromDraft} from '../public/energy-plan-ui.mjs';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const road=()=>({selectedRouteId:'road',result:{dataMode:'provider-reference',quoteToken:'test-budget-ticket',quoteExpiresAt:new Date(Date.now()+60000).toISOString(),waypoints:[],routes:[{id:'road'}]}});
const assumptions=()=>({capacity:'55',initial:'20',reserve:'5',consumption:'6.5',minimum:'5',timeValue:'0',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',joint:false,priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480',destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:[]});
class Node{value='';textContent='';innerHTML='';hidden=false;disabled=false;dataset={};open=false;replaceChildren(){this.innerHTML='';}removeAttribute(){}setAttribute(){}focus(){}hasAttribute(name){return name==='data-energy-compare';}closest(){return this;}}
class Container extends Node{nodes=new Map();listeners=new Map();id='test-energy';querySelector(selector){if(!this.nodes.has(selector))this.nodes.set(selector,new Node());return this.nodes.get(selector);}querySelectorAll(){return [];}contains(value){return value!==null;}addEventListener(name,handler){this.listeners.set(name,handler);}removeEventListener(name){this.listeners.delete(name);}}
test('blank-to-malformed budget aborts a held energy assessment and suppresses its late result',async context=>{
 let raw='',cap=null;const settings={departureDate:'2026-10-26',party:{adults:2,children:0,rooms:1},preferences:{totalBudgetCents:cap,maxContinuousDrivingMinutes:120,maxDailyDrivingHours:6}},schedule={version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[]};
 const scope={formRequest:()=>({...settings,preferences:{...settings.preferences,totalBudgetCents:cap}}),value:()=>raw,tripSchedule:{getSettings:()=>schedule},tripStops:{getStops:()=>[]}};
 const start=app.indexOf('function energyPlanningContext()'),end=app.indexOf('\nfunction editTripTiming()',start);vm.runInNewContext(app.slice(start,end),scope);
 let held,resolve;const reply=new Promise(done=>resolve=done),globals=['fetch','document','Element','HTMLButtonElement'],originals=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value]of Object.entries({document:{activeElement:null},Element:Node,HTMLButtonElement:Node,fetch:async(path,options)=>{held={path,...options};return reply;}}))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
 const container=new Container(),ui=createEnergyPlanner({container,t:key=>key,getLanguage:()=> 'en',getKind:()=> 'petrol',getStops:()=>[],getPlanningContext:()=>scope.energyPlanningContext()});
 context.after(()=>{ui.destroy();for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.restoreDraft(assumptions());ui.setSnapshot(road());container.listeners.get('click')({target:new Node()});assert.ok(held,'real energy controller starts the deliberate assessment');assert.equal(held.signal.aborted,false);assert.doesNotMatch(held.body,/budgetInput/);
 raw='.';cap=NaN;ui.render();assert.equal(held.signal.aborted,true,'malformed input must not alias unlimited budget during synchronous invalidation');
 resolve({ok:true,json:async()=>({status:'ready',plans:[],recommendationBasis:'complete'})});for(let i=0;i<8;i++)await Promise.resolve();assert.equal(container.querySelector('[data-energy-summary]').textContent,'energySet');assert.equal(container.querySelector('[data-energy-results]').innerHTML,'');
});
test('raw UI budget identity never changes the whitelisted journey request schema',()=>{
 const context={departureDate:'2026-10-26',party:{adults:2,children:0,rooms:1},preferences:{totalBudgetCents:10000,maxContinuousDrivingMinutes:120,maxDailyDrivingHours:6},schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[]},stops:[]},draft={...assumptions(),joint:true},source=road();
 const baseline=journeyRequestFromDraft(source,'petrol',[],draft,context),withRaw=journeyRequestFromDraft(source,'petrol',[],draft,{...context,budgetInput:'0100.00'});
 assert.deepEqual(withRaw,baseline);assert.equal(withRaw.energy.ranking.maxCashCostCents,10000);assert.doesNotMatch(JSON.stringify(withRaw),/budgetInput|0100/);
});

test('cash-cap assessment clearing aborts held work, clears published results and preserves energy inputs',async context=>{
 let held,resolve,requests=0,cap=null;const reply=new Promise(done=>resolve=done),globals=['fetch','document','Element','HTMLButtonElement'],originals=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 const result={status:'ready',plans:[],recommendationBasis:'complete'};
 for(const [name,value]of Object.entries({document:{activeElement:null,querySelector:()=>null},Element:Node,HTMLButtonElement:Node,fetch:async(path,options)=>{requests++;held={path,...options};return reply;}}))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
 const container=new Container(),ui=createEnergyPlanner({container,t:key=>key,getLanguage:()=> 'en',getKind:()=> 'petrol',getStops:()=>[],getPlanningContext:()=>({preferences:{totalBudgetCents:cap}})});
 context.after(()=>{ui.destroy();for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.restoreDraft(assumptions());ui.setSnapshot(road());const field=container.querySelector('[data-energy-path="capacity"]');field.value='55';const markup=container.innerHTML;
 const assess=()=>container.listeners.get('click')({target:new Node()}),settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
 assess();assert.ok(held);assert.equal(held.signal.aborted,false);ui.clearAssessment();assert.equal(held.signal.aborted,true);assert.equal(container.querySelector('[data-energy-results]').innerHTML,'');assert.equal(container.innerHTML,markup);assert.equal(container.querySelector('[data-energy-path="capacity"]'),field);assert.equal(field.value,'55');
 resolve({ok:true,json:async()=>result});await settle();assert.equal(container.querySelector('[data-energy-summary]').textContent,'energySet');
 globalThis.fetch=async()=>{requests++;return {ok:true,json:async()=>result};};assess();await settle();assert.equal(container.querySelector('[data-energy-summary]').textContent,'0 energyCount');ui.clearAssessment();assert.equal(container.querySelector('[data-energy-summary]').textContent,'energySet');assert.equal(container.querySelector('[data-energy-results]').innerHTML,'');assert.equal(container.innerHTML,markup);assert.equal(field.value,'55');
 cap=NaN;const before=requests;assess();await settle();assert.equal(requests,before,'explicit assess still validates the latest cash cap before a request');
});
