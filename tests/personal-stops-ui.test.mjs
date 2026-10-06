import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalStops} from '../public/personal-stops-ui.mjs';
import {PERSONAL_STOPS_STORAGE_KEY,readPersonalStops,savePersonalStops} from '../public/personal-stops.mjs';
class Element{constructor(attributes={}){this.attributes=attributes;}closest(selector){return selector==='button'?this:null;}getAttribute(name){return this.attributes[name]??null;}hasAttribute(name){return Object.hasOwn(this.attributes,name);}}
const place=(id=1)=>({id:`osm-node-${id}`,name:`TEST ONLY area ${id}`,kind:'services',coordinates:[2+id/1000,48],sourceUrl:`https://www.openstreetmap.org/node/${id}`});
function harness(context,{denied=false}={}){
 const previous=Object.getOwnPropertyDescriptor(globalThis,'Element');Object.defineProperty(globalThis,'Element',{configurable:true,value:Element});const values=new Map(),listeners=new Map(),container={addEventListener:(name,callback)=>listeners.set(name,callback),removeEventListener:name=>listeners.delete(name)},storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{if(denied)throw Error('blocked');values.set(key,value);},removeItem:key=>{if(denied)throw Error('blocked');values.delete(key);}};
 let language='en',changes=0;const ui=createPersonalStops({container,getLanguage:()=>language,onChange:()=>changes++,storage,now:()=>Date.parse('2026-10-06T09:00:00.000Z')});context.after(()=>{ui.destroy();if(previous)Object.defineProperty(globalThis,'Element',previous);else delete globalThis.Element;});
 const key=item=>ui.html(item).match(/data-personal-key="([^"]+)"/)[1],click=attributes=>listeners.get('click')?.({target:new Element(attributes)});
 return {ui,values,storage,key,click,setLanguage:value=>{language=value;},changes:()=>changes,listeners};
}
test('inline buttons save exact favourites/avoid and personal stars with source separation',context=>{
 const h=harness(context),item=place(),key=h.key(item);h.click({'data-personal-key':key,'data-personal-preference':'favourite'});assert.equal(h.ui.get(item).preference,'favourite');h.click({'data-personal-key':key,'data-personal-rating':'4'});assert.equal(h.ui.get(item).rating,4);assert.equal(readPersonalStops(h.storage)[0].rating,4);
 const html=h.ui.html(item);assert.match(html,/separate from Google ratings/);assert.match(html,/My rating 4\/5/);assert.equal((html.match(/aria-label="My rating: [1-5] out of 5"/g)??[]).length,5);assert.match(html,/aria-pressed="true"/);assert.equal(h.changes(),2);
 h.click({'data-personal-key':key,'data-personal-preference':'avoid'});assert.equal(h.ui.get(item).preference,'avoid');assert.match(h.ui.html(item),/may still appear/);assert.match(h.ui.html(item),/need rechecking/);
});
test('toggling favourite off removes an empty declaration, and clearing rating preserves favourite',context=>{
 const h=harness(context),item=place(),key=h.key(item);h.click({'data-personal-key':key,'data-personal-preference':'favourite'});h.click({'data-personal-key':key,'data-personal-preference':'favourite'});assert.equal(h.ui.get(item),null);
 h.click({'data-personal-key':key,'data-personal-preference':'favourite'});h.click({'data-personal-key':key,'data-personal-rating':'5'});h.click({'data-personal-key':key,'data-personal-clear-rating':''});assert.equal(h.ui.get(item).preference,'favourite');assert.equal(h.ui.get(item).rating,null);
});
test('manager lists saved places and offers per-place deletion and delete-all',context=>{
 const h=harness(context),a=place(1),b=place(2),key=h.key(a);h.click({'data-personal-key':key,'data-personal-rating':'2'});h.click({'data-personal-key':h.key(b),'data-personal-preference':'favourite'});assert.match(h.ui.managerHtml(),/My saved stop preferences \(2\)/);assert.match(h.ui.managerHtml(),/Forget this place/);
 h.click({'data-personal-key':key,'data-personal-remove':''});assert.equal(h.ui.get(a),null);assert.equal(readPersonalStops(h.storage).length,1);h.click({'data-personal-clear-all':''});assert.equal(h.values.has(PERSONAL_STOPS_STORAGE_KEY),false);assert.match(h.ui.managerHtml(),/No saved stop preferences/);
});
test('French labels and own ratings appear together, with escaped names',context=>{
 const h=harness(context);h.setLanguage('fr');const item={...place(),name:'TEST ONLY <script> & "quoted"'};const key=h.key(item);h.click({'data-personal-key':key,'data-personal-rating':'3'});assert.match(h.ui.html(item),/Ma note 3\/5/);assert.match(h.ui.html(item),/distinctes des notes Google/);assert.match(h.ui.managerHtml(),/&lt;script&gt; &amp; &quot;quoted&quot;/);assert.doesNotMatch(h.ui.managerHtml(),/<script>/);
});
test('storage denial keeps explicitly labelled session-only preferences and deletion failure visible',context=>{
 const h=harness(context,{denied:true}),item=place();h.click({'data-personal-key':h.key(item),'data-personal-preference':'favourite'});assert.equal(h.ui.get(item).preference,'favourite');assert.match(h.ui.html(item),/Session only/);assert.match(h.ui.managerHtml(),/Could not save/);assert.equal(h.ui.clear(),false);assert.equal(h.ui.get(item),null);assert.match(h.ui.managerHtml(),/previously saved preferences may return/);
});
test('invalid UI values, unrendered identities and destroyed controls do not mutate preferences',context=>{
 const h=harness(context),item=place(),key=h.key(item);for(const attributes of [{'data-personal-key':key,'data-personal-rating':'6'},{'data-personal-key':key,'data-personal-rating':'1.0'},{'data-personal-key':key,'data-personal-preference':'verified'},{'data-personal-key':'unknown','data-personal-rating':'5'}])h.click(attributes);assert.equal(h.ui.get(item),null);assert.equal(h.changes(),0);assert.equal(h.ui.html({...item,coordinates:[999,48]}),'');h.ui.destroy();assert.equal(h.listeners.size,0);assert.equal(h.ui.clear(),false);
});
test('restoring saved preference only matches the precise venue, not its nearby restaurant',context=>{
 const h=harness(context),item=place(),key=h.key(item);h.click({'data-personal-key':key,'data-personal-preference':'favourite'});assert.equal(h.ui.get({...item,kind:'restaurant'}),null);assert.equal(h.ui.get({...item,coordinates:[2,49]}),null);assert.equal(h.ui.get({...item,name:'TEST ONLY renamed area'}),null);assert.equal(h.ui.compare(item,place(2))<0,true);
});
test('bounded store refuses a new place but permits updating or deleting an existing one',context=>{
 const h=harness(context);const entries=Array.from({length:100},(_,i)=>({place:place(i+1),preference:'favourite',rating:null,updatedAt:'2026-10-06T09:00:00.000Z'}));savePersonalStops(entries,h.storage);
 const listeners=new Map(),ui=createPersonalStops({container:{addEventListener:(name,callback)=>listeners.set(name,callback),removeEventListener:name=>listeners.delete(name)},getLanguage:()=> 'en',storage:h.storage});context.after(()=>ui.destroy());const key=item=>ui.html(item).match(/data-personal-key="([^"]+)"/)[1],click=attributes=>listeners.get('click')({target:new Element(attributes)});
 click({'data-personal-key':key(place(101)),'data-personal-rating':'5'});assert.equal(ui.get(place(101)),null);assert.match(ui.managerHtml(),/Forget a place/);click({'data-personal-key':key(place(1)),'data-personal-rating':'4'});assert.equal(ui.get(place(1)).rating,4);assert.equal(readPersonalStops(h.storage).length,100);click({'data-personal-key':key(place(1)),'data-personal-remove':''});assert.equal(readPersonalStops(h.storage).length,99);
});
test('Saved and discovery instances reread preferences before rendering, sorting and editing',context=>{
 const h=harness(context),listeners=new Map(),second=createPersonalStops({container:{addEventListener:(name,callback)=>listeners.set(name,callback),removeEventListener:name=>listeners.delete(name)},getLanguage:()=> 'en',storage:h.storage});context.after(()=>second.destroy());
 const a=place(1),b=place(2),secondKey=item=>second.html(item).match(/data-personal-key="([^"]+)"/)[1],secondClick=attributes=>listeners.get('click')({target:new Element(attributes)});
 secondKey(a);secondKey(b);h.click({'data-personal-key':h.key(a),'data-personal-preference':'favourite'});assert.equal(second.get(a).preference,'favourite');assert.ok(second.compare(a,b)<0);assert.match(second.managerHtml(),/\(1\)/);
 secondClick({'data-personal-key':secondKey(b),'data-personal-rating':'5'});assert.equal(h.ui.get(b).rating,5);assert.equal(readPersonalStops(h.storage).length,2);h.click({'data-personal-key':h.key(a),'data-personal-remove':''});assert.equal(second.get(a),null);assert.equal(second.get(b).rating,5);second.clear();assert.equal(h.ui.get(b),null);assert.match(h.ui.managerHtml(),/No saved stop preferences/);
});
test('editing an inline preference preserves disclosure and restores the changed keyboard control',context=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'Element');Object.defineProperty(globalThis,'Element',{configurable:true,value:Element});context.after(()=>{if(previous)Object.defineProperty(globalThis,'Element',previous);else delete globalThis.Element;});
 const listeners=new Map(),values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},focused=[],container={addEventListener:(name,callback)=>listeners.set(name,callback),removeEventListener:name=>listeners.delete(name),querySelector:selector=>({focus:()=>focused.push(selector)})};let rendered='',ui;ui=createPersonalStops({container,getLanguage:()=> 'en',storage,onChange:()=>{rendered=ui.html(place());}});context.after(()=>ui.destroy());const key=ui.html(place()).match(/data-personal-key="([^"]+)"/)[1];listeners.get('click')({target:new Element({'data-personal-key':key,'data-personal-rating':'4'})});assert.match(rendered,/data-personal-panel="[^"]+" open/);assert.match(focused[0],/data-personal-rating="4"/);
});
