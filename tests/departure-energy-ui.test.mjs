import test from 'node:test';
import assert from 'node:assert/strict';
import {createDepartureEnergyPrompt} from '../public/departure-energy-ui.mjs';
const decode=value=>value.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
class Element{
 constructor(attrs={},value=''){this.attrs=attrs;this.value=value;this.dataset={departureField:attrs['data-departure-field']};this.textContent='';this.disabled=false;}
 hasAttribute(name){return Object.hasOwn(this.attrs,name);}setAttribute(name,value){this.attrs[name]=value;}getAttribute(name){return this.attrs[name]??null;}removeAttribute(name){delete this.attrs[name];}
 closest(selector){return selector==='[data-departure-apply]'&&this.hasAttribute('data-departure-apply')?this:null;}
 focus(){globalThis.document.activeElement=this;}
}
class Input extends Element{constructor(attrs,value){super(attrs,value);this.selectionStart=0;this.selectionEnd=0;}setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}}
class Select extends Element{}
/** Form/controller lifecycle stub only: final browser/phone layout tests are separate. */
class Container{
 constructor(){this.listeners=new Map();this.fields=[];this.nodes=new Map();this.html='';}
 addEventListener(name,handler){this.listeners.set(name,handler);}removeEventListener(name){this.listeners.delete(name);}contains(node){return this.fields.includes(node)||[...this.nodes.values()].includes(node);}
 querySelectorAll(selector){return selector==='[data-departure-field]'?this.fields:[];}
 querySelector(selector){const field=selector.match(/^\[data-departure-field="([^"]+)"\]$/)?.[1];if(field)return this.fields.find(node=>node.dataset.departureField===field)??null;if(selector==='[aria-invalid="true"]')return this.fields.find(node=>node.getAttribute('aria-invalid')==='true')??null;return this.nodes.get(selector)??null;}
 replaceChildren(){this.html='';this.fields=[];this.nodes.clear();}
 get innerHTML(){return this.html;}
 set innerHTML(html){
  this.html=html;this.fields=[];this.nodes.clear();
  for(const match of html.matchAll(/<(input|select)\b([^>]*\bdata-departure-field="([^"]+)"[^>]*)>/g)){
   const [,tag,attrs,encoded]=match;let value=decode(attrs.match(/\bvalue="([^"]*)"/)?.[1]??'');
   if(tag==='select'){const children=html.slice(match.index+match[0].length).split('</select>')[0],options=[...children.matchAll(/<option\b([^>]*)>/g)],selected=options.find(row=>/\bselected\b/.test(row[1]))??options[0];value=decode(selected?.[1].match(/\bvalue="([^"]*)"/)?.[1]??'');}
   this.fields.push(new(tag==='input'?Input:Select)({'data-departure-field':decode(encoded)},value));
  }
  for(const key of ['summary','feedback','apply','assumptions']){const node=new Element({['data-departure-'+key]:''});if(key==='assumptions')node.open=/<details data-departure-assumptions open>/.test(html);this.nodes.set(`[data-departure-${key}]`,node);}
 }
}
function exercise(run,{draftInput=false}={}){
 const globals={Element,HTMLElement:Element,HTMLInputElement:Input,HTMLSelectElement:Select,document:{activeElement:null}},saved=Object.fromEntries(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value]of Object.entries(globals))Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
 const container=new Container();let kind='diesel',language='en',draft={initial:'30',capacity:'60',reserve:'6',consumption:'6',minimum:'6',stops:[]},published=[],changes=0,draftInputs=0;
 const ui=createDepartureEnergyPrompt({container,getKind:()=>kind,getLanguage:()=>language,getEnergyDraft:()=>draft,onChange(){changes++;draft={...draft,initial:''};},...(draftInput?{onDraftInput(){draftInputs++;draft={...draft,initial:''};}}:{}),onApply(value){published.push(structuredClone(value));draft={...draft,...value};}});
 const field=key=>container.querySelector(`[data-departure-field="${key}"]`),input=(key,value,type='input')=>{const node=field(key);assert.ok(node,key);node.value=value;container.listeners.get(type)?.({type,target:node});},apply=()=>container.listeners.get('click')?.({target:container.querySelector('[data-departure-apply]')});
 try{run({ui,container,field,input,apply,get draft(){return draft;},set draft(value){draft=value;},get published(){return published;},get changes(){return changes;},get draftInputs(){return draftInputs;},set kind(value){kind=value;},set language(value){language=value;}});}finally{ui.destroy();for(const key of Object.keys(globals)){if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key];}}
}
test('editing a quantity revokes old authoritative inventory until explicit Apply',()=>exercise(s=>{
 s.input('level','20');assert.equal(s.draft.initial,'');assert.equal(s.published.length,0);assert.equal(s.ui.snapshot().level,'20');assert.equal(s.changes,1);
 s.apply();assert.equal(s.draft.initial,'20');assert.equal(s.published.length,1);assert.equal(s.draft.minimum,'6');assert.deepEqual(s.draft.stops,[]);
 s.input('consumption','7');assert.equal(s.draft.initial,'');assert.equal(s.published.length,1);s.apply();assert.equal(s.draft.initial,'20');assert.equal(s.draft.consumption,'7');
}));
test('unknown is an explicit valid trip update, never a restored full tank',()=>exercise(s=>{
 s.input('mode','unknown');assert.equal(s.ui.snapshot().level,'');assert.equal(s.field('level'),null);assert.equal(s.draft.initial,'');s.apply();
 assert.equal(s.published.at(-1).initial,'');assert.match(s.container.querySelector('[data-departure-feedback]').textContent,/unknown/);
 s.input('mode','fraction');assert.equal(s.ui.snapshot().level,'');assert.equal(s.draft.initial,'');s.input('level','half');s.apply();assert.equal(s.draft.initial,'30');
}));
test('invalid quantity and reserve edits cannot publish even if Apply is programmatically dispatched',()=>exercise(s=>{
 s.input('level','61');assert.equal(s.draft.initial,'');assert.equal(s.field('level').getAttribute('aria-invalid'),'true');assert.equal(s.container.querySelector('[data-departure-apply]').disabled,true);s.apply();assert.equal(s.published.length,0);
 s.input('level','20');s.input('reserve','70');s.apply();assert.equal(s.published.length,0);assert.equal(s.field('reserve').getAttribute('aria-invalid'),'true');
 s.input('reserve','6');s.apply();assert.equal(s.published.length,1);assert.equal(s.draft.initial,'20');
}));
test('fuel to EV render clears raw litres and vehicle assumptions without reinterpretation',()=>exercise(s=>{
 s.input('mode','fraction');s.input('level','half');s.kind='ev';s.ui.render();
 const current=s.ui.snapshot();assert.equal(current.kind,'ev');assert.equal(current.mode,'unknown');assert.equal(current.level,'');assert.equal(current.capacity,'');assert.equal(current.consumption,'');assert.equal(current.reserve,'');
 assert.match(s.container.innerHTML,/Battery at departure/);assert.doesNotMatch(s.container.innerHTML,/Tank gauge/);assert.equal(s.container.querySelector('[data-departure-assumptions]').open,false);
 // The parent kind switch also resets its authoritative controller. A new profile
 // can then explicitly seed this prompt; no old departure quantity comes with it.
 s.draft={initial:'',capacity:'72',consumption:'18',reserve:'7'};s.ui.sync();s.input('mode','percent');s.input('level','75');s.apply();assert.equal(s.draft.initial,'54');
}));
test('render preserves unsubmitted edits, focused field and caret when language changes',()=>exercise(s=>{
 s.input('level','20,125');const old=s.field('level');old.focus();old.setSelectionRange(3,5);s.language='fr';s.ui.render();
 const next=s.field('level');assert.notEqual(next,old);assert.equal(next.value,'20,125');assert.equal(globalThis.document.activeElement,next);assert.equal(next.selectionStart,3);assert.equal(next.selectionEnd,5);assert.equal(s.published.length,0);assert.match(s.container.innerHTML,/Avant de partir/);
 s.apply();assert.equal(s.draft.initial,'20.125');
}));
test('sync intentionally adopts controller/profile inputs while ordinary render does not',()=>exercise(s=>{
 s.input('level','25');s.field('level').focus();s.draft={initial:'',capacity:'55',consumption:'5.5',reserve:'4'};
 s.ui.render();assert.equal(s.ui.snapshot().level,'25');assert.equal(s.ui.snapshot().capacity,'60');
 s.ui.sync();assert.equal(s.ui.snapshot().mode,'unknown');assert.equal(s.ui.snapshot().level,'');assert.equal(s.ui.snapshot().capacity,'55');assert.equal(globalThis.document.activeElement,s.field('mode'));
 s.draft={initial:'44.001',capacity:'72',consumption:'18',reserve:'7'};s.kind='ev';s.ui.sync();assert.equal(s.ui.snapshot().mode,'units');assert.equal(s.ui.snapshot().level,'44.001');s.apply();assert.equal(s.draft.initial,'44.001');
}));
test('reset keeps reusable vehicle assumptions but clears this trip departure quantity',()=>exercise(s=>{
 s.ui.reset();assert.equal(s.ui.snapshot().mode,'unknown');assert.equal(s.ui.snapshot().level,'');assert.equal(s.ui.snapshot().capacity,'60');assert.equal(s.published.length,0);
}));
test('unknown setup is compact; choosing a level opens missing assumptions without losing focus',()=>exercise(s=>{
 s.draft={initial:'',capacity:'',consumption:'',reserve:''};s.ui.sync();
 assert.equal(s.container.querySelector('[data-departure-assumptions]').open,false);
 const details=s.container.innerHTML.split('<details data-departure-assumptions')[1].split('</details>')[0];assert.match(details,/Weather, speed and road conditions/);
 assert.doesNotMatch(s.container.innerHTML.split('</details>')[1],/Weather, speed and road conditions/);
 s.input('mode','units');assert.equal(s.container.querySelector('[data-departure-assumptions]').open,true);assert.equal(globalThis.document.activeElement,s.field('level'));
 s.input('mode','unknown');assert.equal(s.container.querySelector('[data-departure-assumptions]').open,false);s.apply();assert.equal(s.published.at(-1).initial,'');
}));
test('destroy removes listeners and late callbacks cannot publish or rebuild the prompt',()=>exercise(s=>{
 const input=s.container.listeners.get('input'),click=s.container.listeners.get('click'),level=s.field('level'),button=s.container.querySelector('[data-departure-apply]');s.ui.destroy();
 assert.equal(s.container.listeners.size,0);assert.equal(s.container.innerHTML,'');level.value='10';input({target:level,type:'input'});click({target:button});s.ui.render();s.ui.sync();s.ui.reset();
 assert.equal(s.published.length,0);assert.equal(s.changes,0);assert.equal(s.container.innerHTML,'');
}));

test('typed departure feedback uses the cheap callback without replacing the focused control',()=>exercise(s=>{
 const field=s.field('level');field.focus();field.setSelectionRange(1,1);const markup=s.container.innerHTML;
 s.input('level','25');assert.equal(s.draftInputs,1);assert.equal(s.changes,0);assert.equal(s.draft.initial,'');assert.equal(s.ui.snapshot().level,'25');assert.equal(s.field('level'),field);assert.equal(globalThis.document.activeElement,field);assert.equal(s.container.innerHTML,markup);assert.match(s.container.querySelector('[data-departure-summary]').textContent,/316 km/);
 s.input('level','30');assert.equal(s.draftInputs,2);s.input('level','30','change');assert.equal(s.draftInputs,2);assert.equal(s.published.length,0);
 s.apply();assert.equal(s.published.at(-1).initial,'30');
},{draftInput:true}));
