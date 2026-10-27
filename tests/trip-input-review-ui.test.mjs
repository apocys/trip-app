import test from 'node:test';
import assert from 'node:assert/strict';
import {createTripInputReview} from '../public/trip-input-review-ui.mjs';
import {tripInputReview} from '../public/trip-input-review.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';

class Field {
 constructor(attrs){this.attrs=attrs;this.value=attrs.value??'';this.type=attrs.type??'text';this.isConnected=true;}
 getAttribute(name){return this.attrs[name]??null;}
 hasAttribute(name){return Object.hasOwn(this.attrs,name);}
 focus(){globalThis.document.activeElement=this;}
}
class Surface {
 constructor(){this.listeners=new Map();this.classList={add(){}};this.open=false;this.fields=[];this.html='';}
 set innerHTML(value){
  this.html=value;this.fields=[];
  for(const match of value.matchAll(/<input\b([^>]*)>/g)){
   const attrs={};for(const attribute of match[1].matchAll(/([^\s=]+)(?:="([^"]*)")?/g))attrs[attribute[1]]=attribute[2]??'';
   this.fields.push(new Field(attrs));
  }
 }
 get innerHTML(){return this.html;}
 addEventListener(name,handler){this.listeners.set(name,handler);}
 removeEventListener(name){this.listeners.delete(name);}
 querySelectorAll(selector){return selector==='[data-trip-review-field]'?this.fields:[];}
 querySelector(selector){
  const field=/^\[data-trip-review-field="([^"]+)"\]$/.exec(selector);
  if(field)return this.fields.find(node=>node.getAttribute('data-trip-review-field')===field[1])??null;
  if(selector==='[aria-invalid="true"]')return this.fields.find(node=>node.getAttribute('aria-invalid')==='true')??null;
  return null;
 }
 contains(){return false;}
 replaceChildren(){this.innerHTML='';}
 showModal(){this.open=true;}
 close(){this.open=false;}
 submit(){this.listeners.get('submit')({preventDefault(){}});}
}

function harness(context,options={}){
 const fixture=selectedItineraryFixture({source:true});
 const input={snapshot:structuredClone(fixture.current.snapshot),kind:'petrol',stops:structuredClone(fixture.stops),draft:structuredClone(fixture.draft),context:{...structuredClone(fixture.current.settings),schedule:structuredClone(fixture.schedule),stops:structuredClone(fixture.stops)}};
 input.snapshot.historical=false;
 assert.equal(tripInputReview(input,{now:CLOCK}).status,'reviewable','the retained-source fixture must reach validation');
 const originals=new Map(['document','navigator','fetch'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)])),originalNow=Date.now;
 let clock=CLOCK,nextClockRead=null,guardReads=0,guardHook=null,networkCalls=0,findCalls=0,freshCalls=0,freshReads=0,automaticReads=0;
 let freshState=options.freshState??{ready:true,busy:false,reason:'ready'},automaticState=options.automaticState??{ready:false,busy:false,reason:'inputs'},freshHook=null,saveHook=null;
 Object.defineProperty(globalThis,'document',{configurable:true,value:{activeElement:null}});
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
 Object.defineProperty(globalThis,'fetch',{configurable:true,value:()=>{networkCalls++;throw new Error('Unexpected supplier request');}});
 Date.now=()=>{if(nextClockRead){const hook=nextClockRead;nextClockRead=null;return hook();}return clock;};
 const container=new Surface(),dialog=new Surface(),saved=[];
 const ui=createTripInputReview({container,dialog,getLanguage:()=> options.language??'en',getInput:()=>input,getGuard:()=>{guardReads++;return guardHook?guardHook(guardReads):'retained-source-revision';},getAutomaticState:()=>{automaticReads++;return automaticState;},getFreshState:options.omitFreshState?undefined:()=>{freshReads++;return freshHook?freshHook():freshState;},onFreshContinue:()=>freshCalls++,onSave:(prepared,original)=>{if(saveHook&&saveHook(prepared,original)!==true)return false;saved.push({prepared:structuredClone(prepared),original});input.draft=structuredClone(prepared.draft);input.context.schedule=structuredClone(prepared.schedule);return true;},onFindOptions:()=>findCalls++,onProfile:options.onProfile});
 context.after(()=>{ui.destroy();Date.now=originalNow;for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.open(options.open);
 return {input,dialog,saved,ui,get findCalls(){return findCalls;},get freshCalls(){return freshCalls;},get freshReads(){return freshReads;},get automaticReads(){return automaticReads;},setFreshState:value=>{freshState=value;},setFreshHook:hook=>{freshHook=hook;},setSaveHook:hook=>{saveHook=hook;},setAutomaticState:value=>{automaticState=value;},get networkCalls(){return networkCalls;},get guardReads(){return guardReads;},setGuardHook:hook=>{guardHook=hook;},atValidation:hook=>{nextClockRead=()=>{hook();return CLOCK;};},setClock:value=>{clock=value;}};
}

test('source deadline crossed during synchronous validation cannot publish declarations',context=>{
 const h=harness(context),before=structuredClone(h.input);
 // The projector captures a valid clock, while real time reaches the original
 // deadline before the save callback. No timer or provider callback runs.
 h.atValidation(()=>h.setClock(CLOCK+900000));h.dialog.submit();
 assert.equal(h.saved.length,0);assert.deepEqual(h.input,before);assert.equal(h.dialog.open,true);assert.equal(h.findCalls,0);assert.equal(h.networkCalls,0);
});
test('deadline crossed by final source guard cannot publish declarations',context=>{
 const h=harness(context),before=structuredClone(h.input),reads=h.guardReads;
 h.setGuardHook(count=>{if(count===reads+2)h.setClock(CLOCK+900000);return 'retained-source-revision';});h.dialog.submit();
 assert.equal(h.saved.length,0);assert.deepEqual(h.input,before);assert.equal(h.dialog.open,true);assert.equal(h.networkCalls,0);
});
for(const [name,change]of [['road source',input=>{input.snapshot.result.quoteToken='s'.repeat(32);}],['departure input',input=>{input.draft.initial='4';}]])test(`${name} changed during validation cannot be overwritten by the captured modal`,context=>{
 const h=harness(context);h.atValidation(()=>change(h.input));h.dialog.submit();
 assert.equal(h.saved.length,0);assert.equal(h.dialog.open,true);assert.equal(h.findCalls,0);assert.equal(h.networkCalls,0);
 if(name==='road source')assert.equal(h.input.snapshot.result.quoteToken,'s'.repeat(32));else assert.equal(h.input.draft.initial,'4');
});
test('source revision changed after preparation prevents save despite unchanged input',context=>{
 const h=harness(context),before=structuredClone(h.input),reads=h.guardReads;
 h.setGuardHook(count=>count>=reads+2?'replacement-source-revision':'retained-source-revision');h.dialog.submit();
 assert.equal(h.saved.length,0);assert.deepEqual(h.input,before);assert.equal(h.dialog.open,true);assert.equal(h.networkCalls,0);
});
test('valid local save preserves exact detailed stops and retained source declarations',context=>{
 const h=harness(context),before=structuredClone(h.input);
 h.dialog.querySelector('[data-trip-review-field="initial"]').value='4';h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.input.draft.initial,'4');assert.deepEqual(h.input.draft.stops,before.draft.stops);assert.deepEqual(h.input.context.schedule.stops,before.context.schedule.stops);assert.deepEqual(h.input.snapshot,before.snapshot);assert.deepEqual(h.saved[0].original,before);assert.equal(h.dialog.open,true);assert.equal(h.findCalls,0);assert.equal(h.networkCalls,0);
});


test('fresh purpose uses fresh readiness and continues only after saving local declarations',context=>{
 const h=harness(context,{open:{purpose:'fresh'},automaticState:{ready:false,reason:'fuel'}});
 assert.match(h.dialog.innerHTML,/Continue planning/);assert.doesNotMatch(h.dialog.innerHTML,/data-trip-review-edit="fuel"/);
 assert.equal(h.automaticReads,0);assert.equal(h.freshCalls,0);assert.equal(h.networkCalls,0);
 h.dialog.querySelector('[data-trip-review-field="initial"]').value='4';h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.input.draft.initial,'4');assert.equal(h.freshCalls,1);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,false);assert.equal(h.networkCalls,0);
});
test('fresh primary action is translated',context=>{
 const h=harness(context,{open:{purpose:'fresh'},language:'fr'});assert.match(h.dialog.innerHTML,/Continuer le trajet/);
});
for(const purpose of [undefined,'unknown','Fresh'])test(`purpose ${purpose} retains automatic-only authority`,context=>{
 const h=harness(context,{open:{purpose},automaticState:{ready:true,reason:'ready'}});h.dialog.submit();
 assert.equal(h.findCalls,1);assert.equal(h.freshCalls,0);assert.equal(h.freshReads,0);assert.equal(h.networkCalls,0);
});
for(const freshState of [{ready:false,reason:'road'},{ready:true,busy:true,reason:'busy'}])test(`fresh ${freshState.reason} state saves locally without continuing`,context=>{
 const h=harness(context,{open:{purpose:'fresh'},freshState});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,true);assert.equal(h.networkCalls,0);
});
test('fresh readiness exceptions leave saved checks open without retained fallback',context=>{
 const h=harness(context,{open:{purpose:'fresh'},automaticState:{ready:true,reason:'ready'}});h.setFreshHook(()=>{throw new Error('Not ready');});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,true);assert.equal(h.networkCalls,0);
});
test('fresh local invalid input never saves or launches planning',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.dialog.querySelector('[data-trip-review-field="initial"]').value='';h.dialog.submit();
 assert.equal(h.saved.length,0);assert.equal(h.freshCalls,0);assert.equal(h.dialog.open,true);assert.equal(h.networkCalls,0);
});
test('fresh input edit invalidates the captured guard before save',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.input.context.party.adults=3;h.dialog.submit();
 assert.equal(h.saved.length,0);assert.equal(h.freshCalls,0);assert.equal(h.dialog.open,true);assert.equal(h.networkCalls,0);
});
test('fresh expiry during validation blocks local save',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.atValidation(()=>h.setClock(CLOCK+900000));h.dialog.submit();
 assert.equal(h.saved.length,0);assert.equal(h.freshCalls,0);assert.equal(h.networkCalls,0);
});
test('fresh expiry during final readiness blocks continuation after the local save',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.setFreshHook(()=>{h.setClock(CLOCK+900000);return {ready:true,reason:'ready'};});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,true);
});
test('fresh detailed stop timing remains visible and prevents continuation',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.input.context.schedule.stops[0].breakMinutes=null;h.ui.open({purpose:'fresh'});
 assert.match(h.dialog.innerHTML,/data-trip-review-edit="timing"/);h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.dialog.open,true);
});
test('cancel then reopen defaults back to retained planning',context=>{
 const h=harness(context,{open:{purpose:'fresh'},automaticState:{ready:true,reason:'ready'}});
 h.dialog.listeners.get('cancel')({preventDefault(){}});h.dialog.submit();assert.equal(h.saved.length,0);assert.equal(h.freshCalls,0);
 h.ui.open();h.dialog.submit();assert.equal(h.findCalls,1);assert.equal(h.freshCalls,0);
});
test('fresh rejected save cannot launch planning',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.setSaveHook(()=>false);h.dialog.submit();assert.equal(h.saved.length,0);assert.equal(h.freshCalls,0);assert.equal(h.dialog.open,true);
});
test('cancel inside fresh save revokes continuation authority',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.setSaveHook(()=>{h.dialog.listeners.get('cancel')({preventDefault(){}});return true;});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,false);
});
test('fresh readiness cannot continue after mutating the saved trip',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.setFreshHook(()=>{h.input.context.party.adults=4;return {ready:true,reason:'ready'};});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.dialog.open,true);
});


test('fresh purpose without a fresh readiness provider never borrows retained readiness',context=>{
 const h=harness(context,{open:{purpose:'fresh'},omitFreshState:true,automaticState:{ready:true,reason:'ready'}});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,true);assert.equal(h.automaticReads,0);
});
test('fresh readiness requires an explicit boolean approval',context=>{
 const h=harness(context,{open:{purpose:'fresh'},freshState:{ready:'yes',reason:'ready'}});h.dialog.submit();assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);
});
test('fresh offline boundary blocks publishing declarations',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});globalThis.navigator.onLine=false;h.dialog.submit();
 assert.equal(h.saved.length,0);assert.equal(h.freshCalls,0);assert.equal(h.networkCalls,0);assert.match(h.dialog.innerHTML,/Reconnect to check this trip/);
});
test('fresh readiness becoming offline after save prevents continuation',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.setFreshHook(()=>{globalThis.navigator.onLine=false;return {ready:true,reason:'ready'};});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.dialog.open,true);
});
test('cancel and retained reopen during fresh readiness cannot transfer authority',context=>{
 const h=harness(context,{open:{purpose:'fresh'},automaticState:{ready:true,reason:'ready'}});
 h.setFreshHook(()=>{h.dialog.listeners.get('cancel')({preventDefault(){}});h.ui.open();return {ready:true,reason:'ready'};});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,true);assert.match(h.dialog.innerHTML,/Find trip options/);
 h.dialog.submit();assert.equal(h.findCalls,1);assert.equal(h.freshCalls,0);
});


test('fresh retained energy source expiring during readiness prevents continuation',context=>{
 const h=harness(context,{open:{purpose:'fresh'}});h.setFreshHook(()=>{h.setClock(CLOCK+300000);return {ready:true,reason:'ready'};});h.dialog.submit();
 assert.equal(h.saved.length,1);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.dialog.open,true);
});

for(const purpose of ['fresh','retained'])test(`saved preferences handoff preserves ${purpose} purpose after closing local review`,context=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Element');
 class Button{hasAttribute(name){return name==='data-trip-review-profile';}closest(){return this;}}
 Object.defineProperty(globalThis,'Element',{configurable:true,value:Button});context.after(()=>{if(descriptor)Object.defineProperty(globalThis,'Element',descriptor);else delete globalThis.Element;});
 let received=null,closed=false;const h=harness(context,{open:{purpose},onProfile:options=>{received=options;closed=!h.dialog.open;}});
 h.dialog.listeners.get('click')({target:new Button()});
 assert.deepEqual(received,{purpose});assert.equal(closed,true);assert.equal(h.saved.length,0);assert.equal(h.freshCalls,0);assert.equal(h.findCalls,0);assert.equal(h.networkCalls,0);
});

test('a closed input-review entry does not validate or copy the full road until explicitly opened',context=>{
 const h=harness(context);h.dialog.close();const original=globalThis.structuredClone;let validations=0;
 context.mock.method(globalThis,'structuredClone',value=>{if(value===h.input)validations++;return original(value);});
 for(let i=0;i<5;i++)h.ui.render();assert.equal(validations,0,'closed entry needs only road presence');
 h.ui.open();assert.ok(validations>0,'opening still captures and validates current provider facts');assert.equal(h.dialog.open,true);
});

test('budget revocation permanently blocks a captured input review even after the budget is reverted',context=>{
 const h=harness(context),before=structuredClone(h.input);h.ui.revokeContext();assert.deepEqual(h.input,before);h.dialog.submit();assert.equal(h.saved.length,0);assert.equal(h.findCalls,0);h.ui.render();h.dialog.submit();assert.equal(h.saved.length,0,'rendering unchanged inputs must not revive a revoked approval');h.ui.open();h.dialog.submit();assert.equal(h.saved.length,1,'a deliberate reopening captures fresh facts');
});
