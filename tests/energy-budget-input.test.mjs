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


test('assessment revocation does no source or planning work while preserving current controls',context=>{
 const globals=['document'],originals=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{activeElement:null}});
 let forbidReads=false,forbiddenReads=0;const read=()=>{if(forbidReads){forbiddenReads++;throw new Error('Typing must not read road, stop or planning context');}};
 const container=new Container(),ui=createEnergyPlanner({container,t:key=>key,getLanguage:()=> 'en',getKind:()=> 'petrol',getStops:()=>{read();return [];},getPlanningContext:()=>{read();return null;}});
 context.after(()=>{ui.destroy();for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.restoreDraft(assumptions());ui.setSnapshot(road());const initial=container.querySelector('[data-energy-path="initial"]');initial.value='20';const markup=container.innerHTML;
 forbidReads=true;ui.clearAssessment();ui.clearStartingEnergy();assert.equal(initial.value,'');assert.equal(container.querySelector('[data-energy-path="initial"]'),initial);assert.equal(container.innerHTML,markup);assert.equal(ui.snapshotDraft().initial,'');assert.equal(ui.snapshotDraft().capacity,'55');
 assert.equal(container.querySelector('[data-energy-results]').innerHTML,'');assert.equal(forbiddenReads,0);
});


test('draft typing aborts held assessment before cheap notification and late replies cannot revive edit-revert results',async context=>{
 class Input extends Node{constructor(path,value){super();this.dataset={energyPath:path};this.value=value;}hasAttribute(name){return name==='data-energy-path';}}
 let held,resolve,reads=0,draftInputs=0;const reply=new Promise(done=>resolve=done),globals=['fetch','document','Element','HTMLButtonElement','HTMLInputElement','HTMLSelectElement'],originals=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value]of Object.entries({document:{activeElement:null,querySelector:()=>null},Element:Node,HTMLButtonElement:Node,HTMLInputElement:Input,HTMLSelectElement:class extends Input{},fetch:async(path,options)=>{held={path,...options};return reply;}}))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
 const container=new Container(),ui=createEnergyPlanner({container,t:key=>key,getLanguage:()=> 'en',getKind:()=> 'petrol',getStops:()=>[],getPlanningContext:()=>{reads++;return null;},onDraftInput(){assert.equal(held.signal.aborted,true,'Authority must be revoked before host notification');draftInputs++;},onContextChange(){throw new Error('Typing cannot invoke the full host refresh');}});
 context.after(()=>{ui.destroy();for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.restoreDraft(assumptions());ui.setSnapshot(road());const assess=()=>container.listeners.get('click')({target:new Node()});assess();assert.ok(held);const beforeReads=reads,field=new Input('initial','21');
 container.listeners.get('input')({type:'input',target:field});assert.equal(ui.snapshotDraft().initial,'21');assert.equal(draftInputs,1);assert.equal(reads,beforeReads);
 field.value='20';container.listeners.get('input')({type:'input',target:field});assert.equal(draftInputs,2);assert.equal(reads,beforeReads);container.listeners.get('change')({type:'change',target:field});assert.equal(draftInputs,2);
 resolve({ok:true,json:async()=>({status:'ready',plans:[],recommendationBasis:'complete'})});for(let i=0;i<8;i++)await Promise.resolve();assert.equal(container.querySelector('[data-energy-summary]').textContent,'energySet');assert.equal(container.querySelector('[data-energy-results]').innerHTML,'');
 field.value='.';container.listeners.get('input')({type:'input',target:field});assert.equal(ui.snapshotDraft().initial,'.','Raw incomplete input is retained and cannot silently reuse old inventory');const previous=held;assess();assert.equal(held,previous,'Explicit Assess still rejects incomplete declarations before sending');
});


for(const [from,to]of [['petrol','ev'],['diesel','ev'],['ev','petrol'],['ev','diesel'],['petrol','diesel'],['diesel','petrol']])test(`${from} to ${to} cannot assess or expose old units before deferred rendering`,async context=>{
 let kind=from,requests=0;const globals=['fetch','document','Element','HTMLButtonElement'],originals=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value]of Object.entries({document:{activeElement:null,querySelector:()=>null},Element:Node,HTMLButtonElement:Node,fetch:async()=>{requests++;return {ok:true,json:async()=>({status:'ready',plans:[],recommendationBasis:'complete'})};}}))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
 const planning={departureDate:'2026-10-27',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[]},party:{adults:2,children:0,rooms:1},preferences:{maxContinuousDrivingMinutes:120,maxDailyDrivingHours:6},stops:[]};
 const container=new Container(),ui=createEnergyPlanner({container,t:key=>key,getLanguage:()=> 'en',getKind:()=>kind,getStops:()=>[],getPlanningContext:()=>planning,onDraftInput:()=>{}});
 context.after(()=>{ui.destroy();for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.restoreDraft({...assumptions(),joint:true});ui.setSnapshot(road());assert.equal(ui.getJourneyRequest().energy.vehicle.kind,from);
 kind=to;ui.clearAssessment();assert.equal(container.querySelector('[data-energy-compare]').disabled,true,'Old controls cannot offer Assess while waiting for render');
 container.listeners.get('click')({target:new Node()});assert.equal(requests,0,'Immediate click must not send old vehicle kind');assert.throws(()=>ui.getJourneyRequest(),/source|vehicle|timing|assumptions/);
 const raw=ui.snapshotDraft();assert.equal(raw.initial,'');assert.equal(raw.capacity,'');assert.equal(raw.consumption,'');
 ui.render();const reset=ui.snapshotDraft();assert.equal(reset.initial,'');assert.equal(reset.capacity,'');container.listeners.get('click')({target:new Node()});for(let i=0;i<8;i++)await Promise.resolve();assert.equal(requests,0,'New units require fresh declarations after render');
});


test('an assessment response cannot publish against an externally changed vehicle before render',async context=>{
 let kind='diesel',resolve;const reply=new Promise(done=>resolve=done),globals=['fetch','document','Element','HTMLButtonElement'],originals=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value]of Object.entries({document:{activeElement:null,querySelector:()=>null},Element:Node,HTMLButtonElement:Node,fetch:async()=>reply}))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
 const container=new Container(),ui=createEnergyPlanner({container,t:key=>key,getLanguage:()=> 'en',getKind:()=>kind,getStops:()=>[],onDraftInput:()=>{}});
 context.after(()=>{ui.destroy();for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.restoreDraft(assumptions());ui.setSnapshot(road());container.listeners.get('click')({target:new Node()});kind='ev';
 resolve({ok:true,json:async()=>({status:'ready',plans:[],recommendationBasis:'complete'})});for(let i=0;i<8;i++)await Promise.resolve();
 assert.equal(container.querySelector('[data-energy-summary]').textContent,'energySet');assert.equal(container.querySelector('[data-energy-results]').innerHTML,'');assert.equal(container.querySelector('[data-energy-compare]').disabled,true);
});
