import test from 'node:test';
import assert from 'node:assert/strict';
import {createChargingJourneys} from '../public/charging-journeys-ui.mjs';
import {chargingJourneysMessages} from '../public/charging-journeys-i18n.mjs';
import {EV_ENERGY_SOURCE,evEnergySourceKey,retainEvEnergyResults} from '../public/ev-energy.mjs';

const time=Date.parse('2026-10-02T08:00:00Z'),iso=offset=>new Date(time+offset).toISOString();
const vehicle='12345678-1234-1234-1234-123456789012',tariff='87654321-4321-4321-4321-210987654321';
const point=index=>({label:`TEST ONLY Charger ${index} · 12 rue du Parc`,coordinates:[2.3+index/10,48.8]});
const quote=(index=0)=>({status:'ready',sourceUrl:EV_ENERGY_SOURCE,sessionToken:String(index).padStart(32,'e'),sessionExpiresAt:iso(600000),sessionPoint:point(index),sessionVehicleLabel:'TEST ONLY Vehicle 60 kWh',stationId:'ocm:'+index,vehicleId:vehicle,socStart:20,socEnd:70,startTimeMinutes:540,observedAt:iso(0),offers:[{tariffId:tariff,name:'TEST ONLY Direct payment',currency:'EUR',startTimeMinutes:540,pointEstimates:[{plug:'ccs',powerKw:150,energyKwh:30,durationMinutes:25,sessionCents:1800,sessionEstimateAvailable:true,isAveragePrice:false,noPriceReason:null}]}]});
const source=(index=0)=>retainEvEnergyResults([],quote(index),{now:time})[0].sources[0];
const current=()=>({snapshot:{origin:{label:'Start',coordinates:[2,48]},destination:{label:'End',coordinates:[3,49]},selectedRouteId:'road',stops:[],result:{status:'ready',dataMode:'provider-reference',quoteToken:'r'.repeat(32),quoteExpiresAt:iso(900000),routes:[{id:'road'}]}},energyDraft:{joint:true,capacity:'60',stops:[]},settings:{vehicle:{kind:'ev'}},journey:{energy:{vehicle:{kind:'ev',capacityMilliUnits:60000}}}});
class Container {constructor(){this.listeners=new Map();this.classList={add(){}};this.innerHTML='';}addEventListener(name,fn){this.listeners.set(name,fn);}removeEventListener(name){this.listeners.delete(name);}querySelectorAll(){return [];}querySelector(){return null;}contains(){return false;}replaceChildren(){this.innerHTML='';}}
class Input {constructor(attrs,value='',checked=false){this.attrs=attrs;this.value=value;this.checked=checked;this.disabled=false;}hasAttribute(name){return Object.hasOwn(this.attrs,name);}getAttribute(name){return this.attrs[name]??null;}}
async function harness(run){
 const globals=['Element','HTMLInputElement','addEventListener','removeEventListener'],saved=Object.fromEntries(globals.map(name=>[name,globalThis[name]])),oldNow=Date.now,events=new Map();let planReads=0,clock=time,value=current(),changes=0,lang='en';Date.now=()=>clock;
 globalThis.Element=Input;globalThis.HTMLInputElement=Input;globalThis.addEventListener=(name,fn)=>events.set(name,fn);globalThis.removeEventListener=name=>events.delete(name);
 const container=new Container(),ui=createChargingJourneys({container,t:()=>'',getLanguage:()=>lang,getCurrent:()=>{planReads++;return value;},onChange:()=>changes++});
 try{await run({ui,container,events,get planReads(){return planReads;},get changes(){return changes;},get value(){return value;},set value(next){value=next;},set clock(next){clock=next;},set lang(next){lang=next;}});}finally{ui.destroy();Date.now=oldNow;for(const name of globals){if(saved[name]===undefined)delete globalThis[name];else globalThis[name]=saved[name];}}
}
const change=(container,attribute,key,checked=true)=>container.listeners.get('change')({target:new Input({[attribute]:key},'',checked)});
const input=(container,field,key,value)=>container.listeners.get('input')({target:new Input({['data-charging-journeys-'+field]:'','data-source':key},value)});
const choose=(state,index=0)=>{state.ui.setEvResult(quote(index));const key=evEnergySourceKey(source(index));change(state.container,'data-charging-journeys-source',key);return key;};
const confirm=(state,key,rest='0',fees='')=>{change(state.container,'data-charging-journeys-compatible',key);change(state.container,'data-charging-journeys-eligible',key);input(state.container,'rest',key,rest);input(state.container,'fees',key,fees);};

test('zero deliberately selected sessions is ready; quote callbacks and rendering perform no provider query',async()=>harness(async state=>{
 const oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw new Error('unexpected query');};try{assert.deepEqual(state.ui.getAutomaticSelection(),{status:'ready',selection:null});state.ui.setEvResult(quote());state.ui.render();state.ui.refreshSelection();assert.deepEqual(state.ui.getAutomaticSelection(),{status:'ready',selection:null});assert.match(state.container.innerHTML,/TEST ONLY Charger 0/);}finally{globalThis.fetch=oldFetch;}
}));
test('selected fixed session requires both confirmations and explicit rest while blank fees stay unknown',async()=>harness(async state=>{
 const key=choose(state);assert.equal(state.ui.getAutomaticSelection().status,'unavailable');change(state.container,'data-charging-journeys-compatible',key);input(state.container,'rest',key,'0');assert.equal(state.ui.getAutomaticSelection().status,'unavailable');change(state.container,'data-charging-journeys-eligible',key);
 const result=state.ui.getAutomaticSelection();assert.deepEqual(result.selection.selections,[{source:source(),compatible:true,eligible:true,breakMinutes:0,extraCostCents:null}]);result.selection.selections[0].source.sessionCents=1;assert.equal(state.ui.getAutomaticSelection().selection.selections[0].source.sessionCents,1800);assert.match(state.container.innerHTML,/30 kWh/);assert.match(state.container.innerHTML,/25 min/);assert.match(state.container.innerHTML,/20% → 70%/);
 for(const [rest,fees] of [['1441','0'],['1.5','0'],['','0'],['0','0.001'],['-1','']]){input(state.container,'rest',key,rest);input(state.container,'fees',key,fees);assert.equal(state.ui.getAutomaticSelection().status,'unavailable');}
 input(state.container,'rest',key,'15');input(state.container,'fees',key,'2,50');assert.equal(state.ui.getAutomaticSelection().selection.selections[0].extraCostCents,250);
}));
test('two distinct same-vehicle sessions form a finite pool and a third cannot be silently added',async()=>harness(async state=>{
 for(const i of [0,1]){const key=choose(state,i);confirm(state,key,'15','0');}assert.equal(state.ui.getAutomaticSelection().selection.selections.length,2);const key=choose(state,2);assert.equal(state.ui.getAutomaticSelection().selection.selections.length,2);assert.match(state.container.innerHTML,/two sessions/);change(state.container,'data-charging-journeys-source',key,false);
}));
test('same point alternate tariffs, fixed trip points and different vehicle estimates cannot mix',async()=>harness(async state=>{
 const first=choose(state);confirm(state,first);const alternate=quote(1);alternate.sessionPoint=point(0);state.ui.setEvResult(alternate);const altKey=evEnergySourceKey(retainEvEnergyResults([],alternate,{now:time})[0].sources[0]);change(state.container,'data-charging-journeys-source',altKey);assert.equal(state.ui.getAutomaticSelection().selection.selections.length,1);assert.match(state.container.innerHTML,/same stop/);
 const other=quote(2);other.vehicleId='11111111-1111-1111-1111-111111111111';state.ui.setEvResult(other);change(state.container,'data-charging-journeys-source',evEnergySourceKey(retainEvEnergyResults([],other,{now:time})[0].sources[0]));assert.equal(state.ui.getAutomaticSelection().selection.selections.length,1);assert.match(state.container.innerHTML,/same vehicle/);
 state.value.snapshot.stops.push({id:'old',point:point(0)});state.ui.syncSelection();assert.equal(state.ui.getAutomaticSelection().status,'unavailable');assert.match(state.container.innerHTML,/Trip changed/);
}));
test('declared battery capacity and existing vehicle sources gate the selected whole quantity',async()=>harness(async state=>{
 const key=choose(state);confirm(state,key);state.value.journey.energy.vehicle.capacityMilliUnits=61000;state.ui.refreshSelection();assert.equal(state.ui.getAutomaticSelection().status,'unavailable');assert.match(state.container.innerHTML,/battery capacity/);state.value.journey.energy.vehicle.capacityMilliUnits=60000;assert.equal(state.ui.getAutomaticSelection().status,'ready');
 state.value.energyDraft.stops=[{offers:[{sourceMode:'ev-session',evSource:{vehicleId:'11111111-1111-1111-1111-111111111111'}}]}];state.ui.refreshSelection();assert.equal(state.ui.getAutomaticSelection().status,'unavailable');
}));
test('expired selected evidence stays unavailable across repeated syncs rather than becoming zero sources',async()=>harness(async state=>{
 const key=choose(state);confirm(state,key);state.clock=time+600000;state.ui.syncSelection();for(let i=0;i<3;i++)assert.equal(state.ui.getAutomaticSelection().status,'unavailable');assert.match(state.container.innerHTML,/expired/);
}));
test('same cached ticket never renews selected cents or deadline; invalid callbacks do not restore lost authority',async()=>harness(async state=>{
 const key=choose(state);confirm(state,key);const newer=quote();newer.offers[0].pointEstimates[0].sessionCents=1;newer.sessionExpiresAt=iso(900000);state.ui.setEvResult(newer);assert.equal(state.ui.getAutomaticSelection().selection.selections[0].source.sessionCents,1800);state.clock=time+600000;state.ui.syncSelection();state.ui.setEvResult({status:'unknown'});assert.equal(state.ui.getAutomaticSelection().status,'unavailable');
}));
test('pending quote, offline and page hide cannot publish a zero-source fallback',async()=>{
 for(const event of ['loading','offline','pagehide'])await harness(async state=>{const key=choose(state);confirm(state,key);if(event==='loading')state.ui.setBusy(true);else state.events.get(event)();assert.equal(state.ui.getAutomaticSelection().status,'unavailable');state.ui.syncSelection();assert.equal(state.ui.getAutomaticSelection().status,'unavailable');assert.ok(state.changes>0);});
});
test('human labels are escaped and bilingual copy explains whole sessions, unknown fees and exact arrival battery',async()=>harness(async state=>{
 const result=quote();result.sessionPoint.label='<img onerror=alert(1)> 12 rue';state.ui.setEvResult(result);assert.match(state.container.innerHTML,/&lt;img/);assert.doesNotMatch(state.container.innerHTML,/>\s*12345678-1234/);assert.doesNotMatch(state.container.innerHTML,/>\s*2\.3,48\.8/);state.lang='fr';state.ui.render();assert.match(state.container.innerHTML,/recharge/i);assert.deepEqual(Object.keys(chargingJourneysMessages.en).sort(),Object.keys(chargingJourneysMessages.fr).sort());assert.match(chargingJourneysMessages.en.scope,/whole sessions/);assert.match(chargingJourneysMessages.en.arrival,/exact/);
}));


test('an unrelated failed quote ends busy state without erasing valid selected evidence',async()=>harness(async state=>{
 const key=choose(state);confirm(state,key,'15','0');const before=state.ui.getAutomaticSelection();state.ui.setBusy(true);assert.equal(state.ui.getAutomaticSelection().status,'unavailable');state.ui.setEvResult({status:'unknown'});assert.equal(state.ui.getAutomaticSelection().status,'unavailable');state.ui.setBusy(false);assert.deepEqual(state.ui.getAutomaticSelection(),before);
}));

function simulateReplacement(container,duringReplace){
 let html=container.innerHTML,depth=0;
 Object.defineProperty(container,'innerHTML',{get:()=>html,set:value=>{if(depth)throw new Error('DOM replacement re-entered from blur/change');depth++;try{duringReplace();html=value;}finally{depth--;}}});
}
test('replacement-triggered text change does not recursively replace focused inputs or lose their declaration',async()=>harness(async state=>{
 const key=choose(state);confirm(state,key,'15','0');let once=true;
 simulateReplacement(state.container,()=>{if(!once)return;once=false;state.container.listeners.get('change')({target:new Input({'data-charging-journeys-rest':'','data-source':key},'15')});});
 assert.doesNotThrow(()=>input(state.container,'fees',key,'2,50'));assert.equal(state.ui.getAutomaticSelection().selection.selections[0].extraCostCents,250);assert.equal(state.ui.getAutomaticSelection().selection.selections[0].breakMinutes,15);
}));
test('provider busy notification during DOM replacement is queued, then rendered with original input values',async()=>harness(async state=>{
 const key=choose(state);confirm(state,key,'15','2.50');let once=true;
 simulateReplacement(state.container,()=>{if(!once)return;once=false;state.ui.setBusy(true);});
 assert.doesNotThrow(()=>input(state.container,'rest',key,'20'));await new Promise(resolve=>setImmediate(resolve));assert.equal(state.ui.getAutomaticSelection().reason,'busy');assert.match(state.container.innerHTML,/value="20" required disabled/);state.ui.setBusy(false);assert.equal(state.ui.getAutomaticSelection().selection.selections[0].breakMinutes,20);assert.equal(state.ui.getAutomaticSelection().selection.selections[0].extraCostCents,250);
}));

test('review key binds raw EV declarations while incomplete profile masks normalized selection',async()=>harness(async state=>{
 const id=choose(state);confirm(state,id);state.value={...state.value,energyDraft:{...state.value.energyDraft,joint:false}};
 const unavailable=state.ui.getAutomaticSelection(),before=state.ui.getReviewKey();assert.equal(unavailable.status,'unavailable');assert.equal(state.ui.getReviewKey(),before);
 change(state.container,'data-charging-journeys-compatible',id,false);assert.deepEqual(state.ui.getAutomaticSelection(),unavailable);assert.notEqual(state.ui.getReviewKey(),before);
 const after=state.ui.getReviewKey();input(state.container,'fees',id,'0');assert.notEqual(state.ui.getReviewKey(),after);
}));

test('empty charging pool avoids itinerary reads while preserving an empty ready selection',async()=>harness(async state=>{
 const before=state.planReads;for(let i=0;i<5;i++){state.ui.render();assert.deepEqual(state.ui.getAutomaticSelection(),{status:'ready',selection:null});assert.equal(JSON.parse(state.ui.getReviewKey()).records.length,0);assert.equal(state.ui.isBusy(),false);}
 assert.equal(state.planReads,before);
}));
