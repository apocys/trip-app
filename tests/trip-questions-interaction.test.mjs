import test from 'node:test';
import assert from 'node:assert/strict';
import {createTripQuestions} from '../public/trip-questions.mjs';

// This models DOM identity and event delivery, not the Android native picker.
class Node {
 constructor(tag='div',attributes={},parent=null){
  this.tagName=tag.toUpperCase();this.attributes={...attributes};this.parentElement=parent;this.children=[];this.dataset={};this.value=attributes.value??'';this.disabled=Object.hasOwn(attributes,'disabled');this.hidden=false;this.open=Object.hasOwn(attributes,'open');this.textContent='';
  for(const [key,value]of Object.entries(attributes))if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase())]=value;
 }
 get isConnected(){return this instanceof Container||Boolean(this.parentElement?.isConnected);}
 getAttribute(key){return this.attributes[key]??null;}
 hasAttribute(key){return Object.hasOwn(this.attributes,key);}
 setAttribute(key,value){this.attributes[key]=String(value);if(key==='disabled')this.disabled=true;}
 removeAttribute(key){delete this.attributes[key];if(key==='disabled')this.disabled=false;}
 matches(selector){
  const tag=selector.match(/^[a-z][a-z0-9-]*/i)?.[0];if(tag&&this.tagName!==tag.toUpperCase())return false;
  for(const match of selector.matchAll(/\.([\w-]+)/g))if(!(this.attributes.class??'').split(/\s+/).includes(match[1]))return false;
  for(const match of selector.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g))if(!this.hasAttribute(match[1])||(match[2]!==undefined&&this.getAttribute(match[1])!==match[2]))return false;
  return true;
 }
 closest(selector){for(let node=this;node;node=node.parentElement)if(node.matches(selector))return node;return null;}
 contains(node){for(let current=node;current;current=current.parentElement)if(current===this)return true;return false;}
 querySelectorAll(selector){
  const parts=selector.trim().split(/\s+/),result=[];
  const accepts=node=>{if(!node.matches(parts.at(-1)))return false;let ancestor=node.parentElement;for(let index=parts.length-2;index>=0;index--){while(ancestor&&!ancestor.matches(parts[index]))ancestor=ancestor.parentElement;if(!ancestor)return false;ancestor=ancestor.parentElement;}return true;};
  const visit=node=>{for(const child of node.children){if(accepts(child))result.push(child);visit(child);}};visit(this);return result;
 }
 querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
 focus(){globalThis.document.activeElement=this;}
 replaceChildren(){for(const child of this.children)child.parentElement=null;this.children=[];}
 get innerHTML(){return this.html??'';}
 set innerHTML(value){
  this.replaceChildren();this.html=value;const stack=[this];
  for(const token of value.matchAll(/<\/?[^>]+>|[^<]+/g)){
   const text=token[0];if(!text.startsWith('<')){stack.at(-1).textContent+=text;continue;}
   if(text.startsWith('</')){if(stack.length>1)stack.pop();continue;}
   const tag=text.match(/^<([\w-]+)/)?.[1];if(!tag)continue;const attributes={};
   for(const match of text.slice(tag.length+1,-1).matchAll(/([^\s=]+)(?:="([^"]*)")?/g))attributes[match[1]]=match[2]??'';
   const parent=stack.at(-1),node=new Node(tag,attributes,parent);parent.children.push(node);
   if(tag==='option'&&node.hasAttribute('selected'))parent.value=node.value;
   if(!['input','br','img','hr'].includes(tag))stack.push(node);
  }
 }
}
class Container extends Node {
 constructor(){super();this.listeners=new Map();}
 addEventListener(name,handler){this.listeners.set(name,handler);}
 removeEventListener(name){this.listeners.delete(name);}
 emit(type,target){if(this.contains(target))this.listeners.get(type)?.({type,target});}
}
function harness(context,{answerRefresh=false}={}){
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{activeElement:null}});
 const container=new Container(),answers=[],closed=[],finished=[],values={date:'2026-10-25',time:'09:00',zone:'Europe/Paris',adults:'2',children:'0',food:'',vehicle:'petrol'};
 let busy=false,snapshot={selectedRouteId:'test-road',result:{routes:[{id:'test-road',durationSeconds:3600,distanceMeters:100000}]}};
 const ui=createTripQuestions({container,getLanguage:()=> 'fr',getValues:()=>({...values}),getSnapshot:()=>snapshot,getBusy:()=>busy,onAnswer:(key,value)=>{answers.push([key,value]);values[key]=value;if(answerRefresh)ui.render();},onClose:purpose=>closed.push(purpose),onFinish:purpose=>finished.push(purpose)});
 context.after(()=>{ui.destroy();if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document;});
 const field=key=>container.querySelector(`[data-question="${key}"]`),action=key=>container.querySelector(`[data-question-action="${key}"]`);
 return {ui,container,answers,closed,finished,values,field,action,setBusy:value=>{busy=value;},setSnapshot:value=>{snapshot=value;},click:key=>container.emit('click',action(key))};
}

test('same-step passive refresh preserves date, time, disclosure and action identities with button focus',context=>{
 const h=harness(context);h.ui.start();const date=h.field('date'),time=h.field('time'),zone=h.field('zone'),details=h.container.querySelector('.question-zone'),back=h.action('back'),next=h.action('next');details.open=true;back.focus();
 h.values.time='10:30';h.ui.render();
 for(const [key,node]of [['date',date],['time',time],['zone',zone]])assert.ok(h.field(key)===node,`${key} must remain the same control`);
 assert.equal(time.value,'10:30');assert.ok(h.container.querySelector('.question-zone')===details);assert.equal(details.open,true);assert.ok(h.action('back')===back);assert.ok(h.action('next')===next);assert.ok(document.activeElement===back);
});

test('date answer and passive road refresh preserve the native picker control and allow Back once',context=>{
 const h=harness(context,{answerRefresh:true});h.ui.start();const date=h.field('date'),back=h.action('back');date.focus();date.value='2026-10-26';h.container.emit('input',date);
 back.focus();h.setSnapshot({selectedRouteId:'test-road',result:{routes:[{id:'test-road',durationSeconds:7200,distanceMeters:150000}]}});h.ui.render();
 assert.ok(h.field('date')===date,'date picker control remains connected');assert.equal(h.field('date').value,'2026-10-26');assert.ok(h.action('back')===back,'the pending touch target remains connected after source refresh');assert.equal(back.isConnected,true);
 h.container.emit('change',date);h.container.emit('click',back);
 assert.deepEqual(h.answers,[['date','2026-10-26']]);assert.deepEqual(h.closed,['trip']);assert.equal(h.ui.getState().step,null);assert.equal(h.container.hidden,true);assert.deepEqual(h.finished,[]);
});

test('input and change dispatch one answer per value while later edits are still accepted',context=>{
 const h=harness(context);h.ui.start();const date=h.field('date');date.value='2026-10-27';h.container.emit('input',date);h.container.emit('change',date);date.value='2026-10-28';h.container.emit('input',date);h.container.emit('change',date);
 assert.deepEqual(h.answers,[['date','2026-10-27'],['date','2026-10-28']]);
});

test('first deliberate vehicle answer is kept even when it matches the existing default',context=>{
 const h=harness(context);h.ui.start({purpose:'profile'});h.click('next');const vehicle=h.field('vehicle');assert.equal(vehicle.value,'petrol');h.container.emit('input',vehicle);h.container.emit('change',vehicle);
 assert.deepEqual(h.answers,[['vehicle','petrol']],'a default-matching declaration must reach the host once');
 vehicle.value='diesel';h.container.emit('change',vehicle);assert.deepEqual(h.answers,[['vehicle','petrol'],['vehicle','diesel']]);
 h.setBusy(true);h.ui.render();assert.ok(h.field('vehicle')===vehicle);assert.equal(h.action('review').disabled,true);
});
