import test from 'node:test';
import assert from 'node:assert/strict';
import {createStayComparison} from '../public/stay-comparison-ui.mjs';
import {createAreaComparison} from '../public/area-comparison-ui.mjs';
import {createItineraryComparison} from '../public/itinerary-comparison-ui.mjs';
import {createOvernightAlternatives} from '../public/overnight-alternatives-ui.mjs';
function mount(context,kind){
 const names=['Element','HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLButtonElement','HTMLDetailsElement','HTMLFormElement','document','window','navigator'],old=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 class Node{constructor(){this.open=false;}hasAttribute(name){return name===`data-${kind==='itinerary'?'itinerary':kind==='overnight'?'overnight':'stay'}-panel`;}getAttribute(){return null;} }
 const panel=new Node(),listeners=new Map(),events=new EventTarget(),selector=`[data-${kind==='itinerary'?'itinerary':kind==='overnight'?'overnight':'stay'}-panel]`,container={hidden:false,innerHTML:'',dataset:{},classList:{add(){}},contains:()=>false,querySelector:key=>key===selector?panel:null,querySelectorAll:()=>[],addEventListener:(name,run)=>listeners.set(name,run),removeEventListener:name=>listeners.delete(name),replaceChildren(){this.innerHTML='';}};
 for(const [name,value]of Object.entries({Element:Node,HTMLElement:Node,HTMLInputElement:Node,HTMLSelectElement:Node,HTMLButtonElement:Node,HTMLDetailsElement:Node,HTMLFormElement:Node,document:{activeElement:null},window:events,navigator:{onLine:true}}))Object.defineProperty(globalThis,name,{configurable:true,value});let reads=0;
 const options={container,getLanguage:()=> 'en',getSnapshot:()=>{reads++;return null;},getCurrentPlan:()=>{reads++;return null;},getExistingPlans:()=>[],onPreparedPlans:()=>false,onApplyPlan:()=>false,onAddStay:()=>false,onAddBreak:()=>false},ui=kind==='itinerary'?createItineraryComparison(options):kind==='overnight'?createOvernightAlternatives(options):kind==='area'?createAreaComparison(options):createStayComparison(options);
 context.after(()=>{ui.destroy();for(const [name,descriptor]of old)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 return {ui,container,panel,reads:()=>reads,reset:()=>{reads=0;},open(){panel.open=true;listeners.get('toggle')?.({target:panel});}};
}
for(const kind of ['stay','area','itinerary'])test(`${kind}: closed empty input presentation reads no route and opening refreshes current disabled actions`,context=>{
 const h=mount(context,kind);h.reset();h.ui.revokeContext();h.ui.syncAfterInput();assert.equal(h.reads(),0);assert.equal(h.container.hidden,false);h.open();assert.ok(h.reads()>0);assert.match(h.container.innerHTML,kind==='itinerary'?/data-itinerary-keep[^>]*disabled/:/data-stay-blocked/);
});
test('empty overnight alternatives do not fingerprint a road or publish a heading before source choices exist',context=>{const h=mount(context,'overnight');h.reset();h.ui.revokeContext();h.ui.syncAfterInput();assert.equal(h.reads(),0);assert.equal(h.container.hidden,true);});
