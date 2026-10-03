import test from 'node:test';
import assert from 'node:assert/strict';
import {createTravellerProfile} from '../public/traveller-profile-ui.mjs';
import {normalizeTravellerProfile,readTravellerProfile,saveTravellerProfile} from '../public/traveller-profiles.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {travellerProfileMessages} from '../public/traveller-profile-i18n.mjs';

const key='miloroute.traveller-profile.v1';
const base=()=>normalizeTravellerProfile({name:'Family',party:{adults:2,children:0,rooms:1},vehicle:{kind:'ev',energy:{}},preferences:{totalBudgetCents:null,maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}});
function setup(t,profile,{saved=null}={}){
 const global=(key,value)=>{const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});t.after(()=>{if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];});};
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};global('localStorage',storage);global('document',{activeElement:null});
 if(saved)saveTravellerProfile(saved,storage);
 class Node{constructor(attributes={}){this.attributes=attributes;this.handlers=new Map();this.value='';this.checked=false;this.open=false;this.focuses=0;}hasAttribute(key){return Object.hasOwn(this.attributes,key);}getAttribute(key){return this.attributes[key]??null;}setAttribute(key,value){this.attributes[key]=value;}closest(){return this;}addEventListener(key,handler){this.handlers.set(key,handler);}removeEventListener(key){this.handlers.delete(key);}focus(){this.focuses++;document.activeElement=this;}fire(key,event={}){this.handlers.get(key)?.({target:this,...event});}}
 global('Element',Node);const nodes=new Map(),button=new Node(),dialog=new Node();dialog.querySelector=selector=>nodes.get(selector)??null;dialog.contains=node=>[...nodes.values()].includes(node);dialog.replaceChildren=()=>{nodes.clear();dialog.innerHTML='';};dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;};
 let language='en',applied=0;const feedback=[],controller=createTravellerProfile({buttons:[button],dialog,getLanguage:()=>language,getCurrent:()=>structuredClone(profile),onApply:()=>{applied++;return true;},onEditOptions:()=>{},onFeedback:text=>feedback.push(text)});
 const field=(path,value)=>{const node=new Node({'data-profile-default':path});node.value=value;nodes.set(`[data-profile-default="${path}"]`,node);return node;};
 const toggle=(name,checked)=>{const node=new Node({'data-profile-default-enabled':name});node.checked=checked;nodes.set(`[data-profile-default-enabled="${name}"]`,node);return node;};
 const submit=()=>dialog.fire('submit',{target:{matches:selector=>selector==='[data-profile-form]'},preventDefault(){}});
 const name=value=>{const node=new Node({'data-profile-name':''});node.value=value;nodes.set('[data-profile-name]',node);};
 const energy=(key,value)=>{const node=new Node({'data-profile-energy':key});node.value=value;nodes.set(`[data-profile-energy="${key}"]`,node);return node;};
 return {controller,dialog,nodes,storage,values,button,field,toggle,name,energy,submit,feedback,applied:()=>applied,setLanguage:value=>{language=value;}};
}
test('dialog captures supported defaults, retains focus and details across languages, and saves declarations only',t=>{
 const current=base();current.mealPreferences=defaultMealPreferences();current.vehicle.charging={connector:'ccs',minPowerKw:50};current.driverRest={minimumBreakMinutes:15,minimumOvernightRestMinutes:null};const f=setup(t,current);f.button.fire('click');f.name('Family');
 assert.match(f.dialog.innerHTML,/data-profile-defaults-panel/);assert.match(f.dialog.innerHTML,/data-profile-default-enabled="meals" checked/);assert.match(f.dialog.innerHTML,/data-profile-default-enabled="charging" checked/);assert.match(f.dialog.innerHTML,/data-profile-default-enabled="rest" checked/);
 const start=f.field('meal.lunch.start','11:30');f.field('meal.lunch.end','13:15');f.field('meal.minimumMinutes','45');f.field('charging.connector','type2');f.field('charging.minPowerKw','22');f.field('rest.minimumBreakMinutes','');f.field('rest.minimumOvernightRestMinutes','540');
 f.nodes.set('[data-profile-defaults-panel]',{open:true});f.nodes.set('[data-profile-save-panel]',{open:true});start.focus();f.setLanguage('fr');f.controller.render();
 assert.match(f.dialog.innerHTML,/data-profile-defaults-panel open/);assert.match(f.dialog.innerHTML,/value="11:30"/);assert.match(f.dialog.innerHTML,/Enregistrer les horaires des repas/);assert.equal(document.activeElement,start);assert.equal(start.focuses,2);f.submit();
 const result=readTravellerProfile(f.storage);assert.equal(result.mealPreferences.lunch.start,'11:30');assert.equal(result.mealPreferences.minimumMinutes,45);assert.deepEqual(result.vehicle.charging,{connector:'type2',minPowerKw:22});assert.deepEqual(result.driverRest,{minimumBreakMinutes:null,minimumOvernightRestMinutes:540});assert.equal(f.applied(),0);assert.equal(f.dialog.open,false);assert.doesNotMatch(f.values.get(key),/localDate|quoteToken|coordinates|priorDaily|socStart/);f.controller.destroy();
});
test('legacy dialog save keeps new fields absent; enabling daily meals and unknown rest is deliberate',t=>{
 const f=setup(t,base());f.button.fire('click');f.name('Family');assert.match(f.dialog.innerHTML,/data-profile-default-enabled="meals" ><span/);f.submit();let result=readTravellerProfile(f.storage);assert.equal(Object.hasOwn(result,'mealPreferences'),false);assert.equal(Object.hasOwn(result,'driverRest'),false);assert.equal(Object.hasOwn(result.vehicle,'charging'),false);
 f.button.fire('click');const meals=f.toggle('meals',true),rest=f.toggle('rest',true);meals.focus();f.dialog.fire('change',{target:meals});assert.match(f.dialog.innerHTML,/data-profile-default-enabled="meals" checked/);rest.focus();f.dialog.fire('change',{target:rest});f.submit();result=readTravellerProfile(f.storage);assert.deepEqual(result.mealPreferences,defaultMealPreferences());assert.deepEqual(result.driverRest,{minimumBreakMinutes:null,minimumOvernightRestMinutes:null});f.controller.destroy();
});
test('invalid meal edits retain saved profile and explicit unknown rest is labelled in both review languages',t=>{
 const current=base();current.mealPreferences=defaultMealPreferences();current.driverRest={minimumBreakMinutes:null,minimumOvernightRestMinutes:480};const f=setup(t,current,{saved:current}),before=f.values.get(key);f.button.fire('click');
 assert.match(f.dialog.innerHTML,/data-profile-saved-defaults/);assert.match(f.dialog.innerHTML,/<dd>Unknown<\/dd>/);f.nodes.set('[data-profile-saved-defaults]',{open:true});f.field('meal.minimumMinutes','14');f.submit();assert.equal(f.values.get(key),before);assert.equal(f.dialog.open,true);assert.match(f.dialog.innerHTML,/Check trip, meal and vehicle settings/);
 f.setLanguage('fr');f.controller.render();assert.match(f.dialog.innerHTML,/data-profile-saved-defaults open/);assert.match(f.dialog.innerHTML,/<dd>Inconnu<\/dd>/);assert.match(f.dialog.innerHTML,/Vérifiez les réglages du voyage, des repas et du véhicule/);f.controller.destroy();
});
test('profile translations expose exactly matching EN and FR defaults keys',()=>{
 assert.deepEqual(Object.keys(travellerProfileMessages.en).sort(),Object.keys(travellerProfileMessages.fr).sort());
});
test('legacy callback without energy remains editable and creates an energy sidecar only for mounted fields',t=>{
 const current=base();delete current.vehicle.energy;const f=setup(t,current);f.button.fire('click');f.name('Legacy');f.submit();assert.equal(Object.hasOwn(readTravellerProfile(f.storage).vehicle,'energy'),false);
 f.button.fire('click');const input=f.energy('capacity','55');input.focus();f.setLanguage('fr');assert.doesNotThrow(()=>f.controller.render());assert.equal(document.activeElement,input);f.submit();const result=readTravellerProfile(f.storage);assert.equal(result.vehicle.energy.capacity,'55');assert.equal(result.vehicle.energy.reserve,'');f.controller.destroy();
});
