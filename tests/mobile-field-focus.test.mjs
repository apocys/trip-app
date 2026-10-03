import test from 'node:test';
import assert from 'node:assert/strict';
import {createMobileFieldFocus} from '../public/mobile-field-focus.mjs';
class Events{
 listeners=new Map();
 addEventListener(name,listener,options){const rows=this.listeners.get(name)??new Map();rows.set(listener,options);this.listeners.set(name,rows);}
 removeEventListener(name,listener){this.listeners.get(name)?.delete(listener);}
 emit(name,properties={}){for(const listener of [...this.listeners.get(name)?.keys()??[]])listener({type:name,target:this,...properties});}
 get count(){return [...this.listeners.values()].reduce((sum,rows)=>sum+rows.size,0);}
}
function fixture({coarse=true}={}){
 const frames=new Map(),body={tagName:'BODY',scrollTop:0,parentElement:null},document=Object.assign(new Events(),{body,documentElement:{tagName:'HTML',scrollTop:0},activeElement:body}),window=Object.assign(new Events(),{visualViewport:new Events(),matchMedia:()=>({matches:coarse}),getComputedStyle:node=>({overflowY:node.overflowY??'visible'})});let next=0,forbidden=0,blurs=0;
 window.requestAnimationFrame=callback=>{const id=++next;frames.set(id,callback);return id;};window.cancelAnimationFrame=id=>frames.delete(id);window.scrollTo=()=>forbidden++;
 const scroller=(parent=body,{top=100,scrollHeight=1000,clientHeight=300,overflowY='auto'}={})=>({parentElement:parent,top,scrollTop:0,scrollHeight,clientHeight,overflowY,getBoundingClientRect(){return {top:this.top};}});
 const panel=scroller(),form={tagName:'FORM'},field={tagName:'INPUT',type:'text',disabled:false,readOnly:false,parentElement:panel,form,value:'Exact unsaved address',selectionStart:6,selectionEnd:13,baseTop:290,getBoundingClientRect(){let offset=0;for(let node=this.parentElement;node;node=node.parentElement)offset+=node.scrollTop??0;return {top:this.baseTop-offset};},focus(){forbidden++;},scrollIntoView(){forbidden++;},blur(){blurs++;document.activeElement=body;}};
 return {window,document,body,panel,field,form,frames,scroller,activate(){document.activeElement=field;},flush(){const batch=[...frames.values()];frames.clear();for(const callback of batch)callback();},get forbidden(){return forbidden;},get blurs(){return blurs;},start(){return createMobileFieldFocus({window,document});}};
}
test('coarse editable field aligns in its nearest genuinely overflowing panel without changing raw text or selection',()=>{
 const f=fixture(),helper=f.start();f.activate();const raw={value:f.field.value,start:f.field.selectionStart,end:f.field.selectionEnd};f.document.emit('focusin',{target:f.field});assert.equal(f.frames.size,1);f.flush();assert.equal(f.field.getBoundingClientRect().top,108);assert.equal(f.panel.scrollTop,182);assert.deepEqual({value:f.field.value,start:f.field.selectionStart,end:f.field.selectionEnd},raw);assert.equal(f.body.scrollTop,0);assert.equal(f.document.documentElement.scrollTop,0);assert.equal(f.forbidden,0);assert.equal(f.blurs,0);helper.destroy();
});
test('nested scroll containers choose the nearest overflow, skipping auto panels with no scroll range',()=>{
 const f=fixture(),outer=f.panel,inner=f.scroller(outer,{top:150}),noOverflow=f.scroller(inner,{top:160,scrollHeight:200,clientHeight:200});f.field.parentElement=noOverflow;f.activate();const helper=f.start();helper.reveal();f.flush();assert.equal(inner.scrollTop,132);assert.equal(outer.scrollTop,0);assert.equal(noOverflow.scrollTop,0);assert.equal(f.field.getBoundingClientRect().top,158);helper.destroy();
});
test('fine-pointer devices and unsupported environments remain inert',()=>{
 const f=fixture({coarse:false}),helper=f.start();f.activate();f.document.emit('focusin',{target:f.field});helper.reveal();f.window.visualViewport.emit('resize');f.flush();assert.equal(f.panel.scrollTop,0);assert.equal(f.frames.size,0);f.document.emit('submit',{target:f.form});assert.equal(f.blurs,0);helper.destroy();for(const options of [{window:null,document:null},{window:{},document:{}}]){const inert=createMobileFieldFocus(options);inert.reveal();inert.destroy();inert.destroy();}
});
test('disabled, readonly and noneditable controls never scroll or blur',()=>{
 for(const properties of [{disabled:true},{readOnly:true},{type:'checkbox'},{type:'radio'},{type:'button'},{type:'submit'},{type:'hidden'},{type:'range'},{type:'date'},{tagName:'SELECT'},{tagName:'BUTTON'},{tagName:'DIV'}]){const f=fixture(),helper=f.start();Object.assign(f.field,properties);f.activate();helper.reveal();f.document.emit('focusin',{target:f.field});f.document.emit('submit',{target:f.form});f.flush();assert.equal(f.panel.scrollTop,0,JSON.stringify(properties));assert.equal(f.blurs,0);helper.destroy();}
});
test('supported input types and textarea scroll without opening hidden details or calling focus',()=>{
 for(const type of ['text','search','number','email','url','tel','password','textarea']){const f=fixture();if(type==='textarea')f.field.tagName='TEXTAREA';else f.field.type=type;const details={tagName:'DETAILS',open:false,parentElement:f.panel,scrollTop:0};f.field.parentElement=details;f.activate();const helper=f.start();helper.reveal();f.flush();assert.equal(f.panel.scrollTop,182,type);assert.equal(details.open,false);assert.equal(f.forbidden,0);helper.destroy();}
});
test('resize/orientation events coalesce and repeated settled geometry cannot double scroll',()=>{
 const f=fixture(),helper=f.start();f.activate();helper.reveal();f.window.visualViewport.emit('resize');f.window.emit('orientationchange');f.window.emit('pageshow',{persisted:true});assert.equal(f.frames.size,1);f.flush();assert.equal(f.panel.scrollTop,182);f.window.visualViewport.emit('resize');f.window.emit('orientationchange');f.flush();assert.equal(f.panel.scrollTop,182);assert.equal(f.blurs,0);helper.destroy();
});
test('capture submit blurs only the active editable field of the submitted form',()=>{
 const f=fixture(),helper=f.start();f.activate();helper.reveal();f.document.emit('submit',{target:{tagName:'FORM'}});assert.equal(f.blurs,0);assert.equal(f.frames.size,1);assert.ok([...f.document.listeners.get('submit').values()].every(option=>option===true||option?.capture===true));f.document.emit('submit',{target:f.form});assert.equal(f.blurs,1);assert.equal(f.frames.size,0);assert.equal(f.field.value,'Exact unsaved address');assert.equal(f.forbidden,0);helper.destroy();
});
test('cached pagehide cancels pending work, pageshow requeues, and permanent cleanup is idempotent',()=>{
 const f=fixture(),helper=f.start();f.activate();helper.reveal();assert.equal(f.frames.size,1);f.window.emit('pagehide',{persisted:true});assert.equal(f.frames.size,0);f.window.emit('pageshow',{persisted:true});assert.equal(f.frames.size,1);f.flush();assert.equal(f.panel.scrollTop,182);helper.reveal();f.window.emit('pagehide',{persisted:false});assert.equal(f.frames.size,0);assert.equal(f.window.count,0);assert.equal(f.window.visualViewport.count,0);assert.equal(f.document.count,0);helper.reveal();f.window.emit('pageshow',{persisted:true});f.document.emit('submit',{target:f.form});f.flush();assert.equal(f.blurs,0);helper.destroy();helper.destroy();
});
test('a field without a scrollable ancestor never pans the document and focus changes are respected',()=>{
 const f=fixture(),helper=f.start();f.field.parentElement=f.body;f.activate();helper.reveal();f.flush();assert.equal(f.body.scrollTop,0);assert.equal(f.forbidden,0);f.field.parentElement=f.panel;helper.reveal();f.document.activeElement=f.body;f.flush();assert.equal(f.panel.scrollTop,0);helper.destroy();
});
