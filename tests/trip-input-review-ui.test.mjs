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

function harness(context){
 const fixture=selectedItineraryFixture({source:true});
 const input={snapshot:structuredClone(fixture.current.snapshot),kind:'petrol',stops:structuredClone(fixture.stops),draft:structuredClone(fixture.draft),context:{...structuredClone(fixture.current.settings),schedule:structuredClone(fixture.schedule),stops:structuredClone(fixture.stops)}};
 input.snapshot.historical=false;
 assert.equal(tripInputReview(input,{now:CLOCK}).status,'reviewable','the retained-source fixture must reach validation');
 const originals=new Map(['document','navigator','fetch'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)])),originalNow=Date.now;
 let clock=CLOCK,nextClockRead=null,guardReads=0,guardHook=null,networkCalls=0,findCalls=0;
 Object.defineProperty(globalThis,'document',{configurable:true,value:{activeElement:null}});
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
 Object.defineProperty(globalThis,'fetch',{configurable:true,value:()=>{networkCalls++;throw new Error('Unexpected supplier request');}});
 Date.now=()=>{if(nextClockRead){const hook=nextClockRead;nextClockRead=null;return hook();}return clock;};
 const container=new Surface(),dialog=new Surface(),saved=[];
 const ui=createTripInputReview({container,dialog,getLanguage:()=> 'en',getInput:()=>input,getGuard:()=>{guardReads++;return guardHook?guardHook(guardReads):'retained-source-revision';},getAutomaticState:()=>({ready:false,busy:false,reason:'inputs'}),onSave:(prepared,original)=>{saved.push({prepared:structuredClone(prepared),original});input.draft=structuredClone(prepared.draft);input.context.schedule=structuredClone(prepared.schedule);return true;},onFindOptions:()=>findCalls++});
 context.after(()=>{ui.destroy();Date.now=originalNow;for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 ui.open();
 return {input,dialog,saved,ui,get findCalls(){return findCalls;},get networkCalls(){return networkCalls;},get guardReads(){return guardReads;},setGuardHook:hook=>{guardHook=hook;},atValidation:hook=>{nextClockRead=()=>{hook();return CLOCK;};},setClock:value=>{clock=value;}};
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
