import test from 'node:test';
import assert from 'node:assert/strict';
import {createBreakReminder,parseBreakReminderMinutes} from '../public/break-reminder-ui.mjs';
import {breakReminderMessages} from '../public/break-reminder-i18n.mjs';

class Node{
 constructor(document,attrs={}){this.document=document;this.attrs=attrs;this.value='';this.isConnected=true;this.hidden=false;this.focuses=0;this.validity='';this.textContent='';}
 getAttribute(key){return this.attrs[key]??null;}
 hasAttribute(key){return Object.hasOwn(this.attrs,key);}
 setAttribute(key,value){this.attrs[key]=value;}
 closest(){return this;}
 focus(){this.document.activeElement=this;this.focuses++;}
 setCustomValidity(value){this.validity=value;}
 reportValidity(){this.reported=true;return !this.validity;}
 getClientRects(){return this.hidden?[]:[{}];}
}
class Dialog{
 constructor(){this.listeners=new Map();this.pageListeners=new Map();this.ownerDocument={activeElement:null,defaultView:{addEventListener:(key,fn)=>this.pageListeners.set(key,fn),removeEventListener:key=>this.pageListeners.delete(key)}};this.classList={add(){}};this.attrs={};this.open=false;this.nodes=[];this.html='';}
 set innerHTML(value){
  this.html=value;for(const node of this.nodes)node.isConnected=false;
  this.nodes=[];
  for(const tag of value.matchAll(/<(input|button|p)\b([^>]*)>/g)){
   const attrs={};for(const match of tag[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g))attrs[match[1]]=match[2]??'';
   const node=new Node(this.ownerDocument,attrs);node.value=attrs.value??'';this.nodes.push(node);
  }
 }
 get innerHTML(){return this.html;}
 setAttribute(key,value){this.attrs[key]=value;}
 addEventListener(key,fn){this.listeners.set(key,fn);}
 removeEventListener(key){this.listeners.delete(key);}
 contains(node){return this.nodes.includes(node);}
 querySelectorAll(selector){return this.nodes.filter(node=>{if(selector.startsWith('#'))return node.attrs.id===selector.slice(1);const [,key,value]=selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/)??[];return node.hasAttribute(key)&&(value===undefined||node.attrs[key]===value);});}
 querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
 showModal(){this.open=true;}
 close(){this.open=false;this.listeners.get('close')?.({});}
 emit(key,target){let prevented=false;this.listeners.get(key)?.({target,preventDefault(){prevented=true;}});return prevented;}
}
const tick=()=>Promise.resolve();
function setup({schedule=()=>({status:'scheduled'}),canSchedule=()=>true}={}){
 const dialog=new Dialog(),opener=new Node(dialog.ownerDocument),calls=[],scheduled=[];let language='en';opener.focus();
 const ui=createBreakReminder({dialog,getLanguage:()=>language,schedule:payload=>{calls.push(payload);return schedule(payload);},onScheduled:result=>scheduled.push(result),canSchedule});
 const input=()=>dialog.querySelector('[data-break-reminder-minutes]');
 const edit=value=>{input().value=value;dialog.emit('input',input());};
 const click=selector=>dialog.emit('click',dialog.querySelector(selector));
 return {dialog,opener,ui,calls,scheduled,input,edit,click,submit:()=>dialog.emit('submit'),setLanguage:value=>{language=value;ui.render();}};
}

test('whole-minute parser rejects fractions, signs, exponents and out-of-range values',()=>{
 for(const [raw,expected] of [['1',1],['1440',1440],[' 30 ',30],['0030',30]])assert.equal(parseBreakReminderMinutes(raw),expected);
 for(const raw of ['',null,undefined,'0','1441','30.0','1.5','1e2','+15','-15','abc','Infinity','9007199254740993'])assert.equal(parseBreakReminderMinutes(raw),null);
});

test('open, language render, cancel, Escape and pagehide never schedule',()=>{
 const s=setup();s.ui.open();assert.equal(s.dialog.open,true);s.setLanguage('fr');s.click('[data-break-reminder-cancel]');assert.equal(s.dialog.open,false);assert.equal(s.dialog.ownerDocument.activeElement,s.opener);
 s.ui.open();assert.equal(s.dialog.emit('cancel'),true);s.ui.open();s.dialog.close();assert.equal(s.dialog.open,false);s.ui.open();s.dialog.pageListeners.get('pagehide')();assert.equal(s.dialog.open,false);assert.deepEqual(s.calls,[]);s.ui.destroy();assert.equal(s.dialog.pageListeners.size,0);
});

test('explicit submit invokes schedule synchronously with exact selected seconds',async()=>{
 const s=setup();s.ui.open();s.click('[data-break-reminder-preset="90"]');assert.equal(s.input().value,'90');
 assert.equal(s.submit(),true);assert.deepEqual(s.calls,[{title:'Miloroute',body:breakReminderMessages.en.body,delaySeconds:5400}]);assert.equal(s.dialog.open,true);
 await tick();assert.equal(s.dialog.open,false);assert.equal(s.scheduled.length,1);assert.equal(s.dialog.ownerDocument.activeElement,s.opener);s.ui.destroy();
});

test('custom typed minutes override the preset and use localized notification copy',async()=>{
 const s=setup();s.ui.open();s.click('[data-break-reminder-preset="15"]');s.edit('7');s.setLanguage('fr');s.submit();assert.deepEqual(s.calls,[{title:'Miloroute',body:breakReminderMessages.fr.body,delaySeconds:420}]);await tick();s.ui.destroy();
});

test('invalid native numeric input cannot schedule, stays visible and survives translation',()=>{
 const s=setup();s.ui.open();for(const value of ['','0','1441','1e2','2.5']){s.edit(value);s.submit();assert.equal(s.dialog.open,true);assert.equal(s.input().getAttribute('aria-invalid'),'true');assert.ok(s.input().validity);assert.equal(s.input().reported,true);}
 s.setLanguage('fr');assert.equal(s.input().value,'2.5');assert.equal(s.input().validity,breakReminderMessages.fr.invalid);assert.deepEqual(s.calls,[]);s.ui.destroy();
});

test('pending close/reopen is locked; stale success neither closes nor steals focus',async()=>{
 let resolve;const s=setup({schedule:()=>new Promise(done=>{resolve=done;})});s.ui.open();s.edit('42');s.submit();s.submit();assert.equal(s.calls.length,1);s.ui.close();s.ui.open();s.submit();assert.equal(s.calls.length,1);const focused=s.input();focused.focus();
 resolve({status:'scheduled'});await tick();assert.equal(s.dialog.open,true);assert.equal(s.scheduled.length,1);assert.equal(s.input().value,'42');assert.equal(s.dialog.ownerDocument.activeElement,s.input());assert.equal(s.dialog.querySelector('[data-break-reminder-focus="submit"]').hasAttribute('disabled'),false);
 s.submit();assert.equal(s.calls.length,2);s.ui.destroy();
});

test('stale denial after reopen unlocks without replacing new status or input',async()=>{
 let resolve;const s=setup({schedule:()=>new Promise(done=>{resolve=done;})});s.ui.open();s.edit('17');s.submit();s.ui.close();s.ui.open();resolve({status:'denied'});await tick();assert.equal(s.dialog.open,true);assert.equal(s.input().value,'17');assert.equal(s.dialog.querySelector('#break-reminder-status').textContent,'');assert.doesNotMatch(s.dialog.innerHTML,/Notifications are off/);s.ui.destroy();
});

test('denial keeps input and requires another deliberate submit to retry',async()=>{
 const s=setup({schedule:()=>({status:'denied'})});s.ui.open();s.edit('29');s.submit();await tick();assert.equal(s.dialog.open,true);assert.equal(s.input().value,'29');assert.match(s.dialog.innerHTML,/Notifications are off/);s.ui.render();s.setLanguage('fr');await tick();assert.equal(s.calls.length,1);s.submit();assert.equal(s.calls.length,2);await tick();s.ui.destroy();
});

test('throw/rejection/malformed results report failure rather than scheduled success',async()=>{
 for(const schedule of [()=>{throw new Error('private');},()=>Promise.reject(new Error('private')),()=>({status:'unknown'})]){const s=setup({schedule});s.ui.open();s.submit();await tick();await tick();assert.equal(s.dialog.open,true);assert.match(s.dialog.innerHTML,/Reminder not set/);assert.equal(s.scheduled.length,0);assert.doesNotMatch(s.dialog.innerHTML,/private/);s.ui.destroy();}
});

test('external busy and capability guards never submit; clear busy releases the dialog',async()=>{
 const s=setup();s.ui.open();s.ui.setBusy(true);s.submit();assert.equal(s.calls.length,0);s.ui.setBusy(false);s.submit();assert.equal(s.calls.length,1);await tick();s.ui.destroy();
 const unsupported=setup({canSchedule:()=>false});unsupported.ui.open();unsupported.submit();assert.equal(unsupported.calls.length,0);assert.match(unsupported.dialog.innerHTML,/mobile app/);unsupported.ui.destroy();
});

test('translation preserves entered duration, invalid state and field focus',()=>{
 const s=setup();s.ui.open();s.edit('123');s.input().focus();s.setLanguage('fr');assert.equal(s.input().value,'123');assert.equal(s.dialog.ownerDocument.activeElement,s.input());assert.match(s.dialog.innerHTML,/Rappel de pause/);assert.deepEqual(Object.keys(breakReminderMessages.en).sort(),Object.keys(breakReminderMessages.fr).sort());s.ui.destroy();
});

test('hidden/disconnected opener is not focused and destroy ignores pending results',async()=>{
 let resolve;const s=setup({schedule:()=>new Promise(done=>{resolve=done;})});s.ui.open();s.opener.hidden=true;const focusCount=s.opener.focuses;s.ui.close();assert.equal(s.opener.focuses,focusCount);s.opener.hidden=false;s.ui.open();s.submit();s.ui.destroy();resolve({status:'scheduled'});await tick();assert.equal(s.scheduled.length,0);assert.equal(s.dialog.open,false);assert.equal(s.dialog.listeners.size,0);
});
