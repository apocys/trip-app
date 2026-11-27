import test from 'node:test';
import assert from 'node:assert/strict';
import {createRouteMap} from '../public/map.mjs';

function mapDom(){
 const names=['document','requestAnimationFrame','cancelAnimationFrame','ResizeObserver'];
 const originals=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 const created=[];
 class Node{
  constructor(){this.children=[];this.attributes=new Map();this.dataset={};this.style={};this.listeners=new Map();this.clientWidth=390;this.clientHeight=730;this.offsetWidth=44;this.offsetHeight=44;this.textContent='';this.classes=new Set();this.hidden=false;this.classList={add:(...values)=>values.forEach(value=>this.classes.add(value)),remove:(...values)=>values.forEach(value=>this.classes.delete(value)),toggle:(value,on)=>on?this.classes.add(value):this.classes.delete(value)};}
  setAttribute(name,value){this.attributes.set(name,value);}hasAttribute(name){return this.attributes.has(name);}append(...nodes){for(const node of nodes)this.insertBefore(node,null);}insertBefore(node,before){if(node===before)return;if(node.parent){node.parent.children=node.parent.children.filter(child=>child!==node);if(document.activeElement===node)document.activeElement=null;}const index=before?this.children.indexOf(before):this.children.length;if(index<0)throw new Error('Invalid insertion anchor');node.parent=this;node.removed=false;this.children.splice(index,0,node);}replaceChildren(...nodes){this.children=[];this.append(...nodes);}remove(){this.removed=true;if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);this.parent=null;}addEventListener(name,callback){this.listeners.set(name,callback);}removeEventListener(name){this.listeners.delete(name);}getBoundingClientRect(){return this.box??{left:0,top:0,width:this.clientWidth,height:this.clientHeight,right:this.clientWidth,bottom:this.clientHeight};}setPointerCapture(){}hasPointerCapture(){return false;}focus(){document.activeElement=this;}closest(selector){return selector.includes('data-map-stop-id')&&this.dataset.mapStopId?this:null;}querySelector(){return null;}querySelectorAll(){return [];}get firstElementChild(){return this.children[0];}get lastElementChild(){return this.children.at(-1);}fire(name,values={}){let stopped=false,prevented=false;this.listeners.get(name)?.({target:this,stopPropagation(){stopped=true;},preventDefault(){prevented=true;},...values});return {stopped,prevented};}
  showModal(){this.open=true;}close(){this.open=false;}
 }
 const container=new Node(),nodes=new Map(),overlays=[];
 container.querySelector=selector=>{if(!nodes.has(selector))nodes.set(selector,new Node());return nodes.get(selector);};
 globalThis.document={activeElement:null,querySelectorAll:selector=>overlays.filter(node=>node.className==='bottom-nav'?selector.includes('.bottom-nav'):selector.includes('journey-')),createElement:()=>{const node=new Node();created.push(node);return node;},createElementNS:()=>new Node()};
 const focusListeners=new Set();document.addEventListener=(name,callback)=>{if(name==='focusin')focusListeners.add(callback);};document.removeEventListener=(name,callback)=>{if(name==='focusin')focusListeners.delete(callback);};
 Node.prototype.focus=function(){document.activeElement=this;for(const callback of focusListeners)callback({target:this});};
 let pending=null;globalThis.requestAnimationFrame=callback=>{pending=callback;return 1;};globalThis.cancelAnimationFrame=()=>{pending=null;};
 const observers=[];globalThis.ResizeObserver=class{constructor(callback){this.callback=callback;this.observed=[];observers.push(this);}observe(node){this.observed.push(node);}disconnect(){this.disconnected=true;}};
 return {container,nodes,created,overlays,observers,Node,flush(){const callback=pending;pending=null;callback?.();},resize(){observers.forEach(observer=>observer.callback());},buttons(){return created.filter(node=>node.dataset.mapStopId&&!node.removed);},restore(){for(const [name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}}};
}
const point=(stopId,label='Hotel Central',coordinates=[2.35,48.85])=>({stopId,label,coordinates});
const marker=(dom,number)=>dom.nodes.get('svg').children.find(node=>node.attributes.get('data-marker')===number);
const anchor=node=>[Number(node.attributes.get('data-anchor-x')),Number(node.attributes.get('data-anchor-y'))];

test('layout notifications defer measurements and never revisit full road geometry',()=>{
 const dom=mapDom();let geometryReads=0,layoutReads=0;
 try{
  const map=createRouteMap(dom.container),viewport=dom.nodes.get('.route-map__viewport');
  const coordinates=Array.from({length:19506},(_,index)=>[6-index/10000,46+index/10000]);
  const geometry={type:'LineString',get coordinates(){geometryReads++;return coordinates;}};
  map.setRoutes([{id:'large-road',geometry}],'large-road');dom.observers[0].callback();dom.flush();dom.flush();
  const svg=dom.nodes.get('svg'),path=()=>svg.children.find(node=>node.attributes.get('class')?.startsWith('route-map__route'));
  const firstPath=path(),measure=viewport.getBoundingClientRect.bind(viewport);viewport.getBoundingClientRect=()=>{layoutReads++;return measure();};
  geometryReads=0;
  for(let index=0;index<10;index++)dom.observers[1].callback();
  assert.equal(layoutReads,0,'ResizeObserver delivery must not force synchronous layout');
  assert.equal(geometryReads,0,'Observer delivery must not walk the road');
  dom.flush();assert.equal(geometryReads,0,'Layout-only fitting and rendering reuse prepared road geometry');
  assert.equal(path(),firstPath,'An unchanged layout keeps the rendered road path');
  viewport.clientHeight=600;dom.resize();dom.flush();
  assert.equal(geometryReads,0,'A real viewport resize also reuses prepared geometry');
  const resizedPath=path();assert.ok(resizedPath);assert.notEqual(resizedPath.attributes.get('d'),firstPath.attributes.get('d'),'Changed camera dimensions update the road');
  map.setRoutes([{id:'replacement',geometry:{type:'LineString',coordinates:[[179,0],[-179,1]]}}],'replacement');dom.flush();
  assert.notEqual(path().attributes.get('d'),resizedPath.attributes.get('d'),'Explicit road replacement invalidates the projection');
  map.destroy();const reads=layoutReads;dom.observers[1].callback();dom.flush();assert.equal(layoutReads,reads,'Late layout callbacks after destroy are inert');
 }finally{dom.restore();}
});

test('a queued layout fit cannot overwrite a newer deliberate camera command',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),viewport=dom.nodes.get('.route-map__viewport');
  map.setPoints({label:'Start',coordinates:[2,48]},{label:'End',coordinates:[4,46]});dom.observers[0].callback();dom.flush();dom.flush();
  const before=anchor(marker(dom,'A'));
  dom.observers[1].callback();viewport.fire('keydown',{key:'ArrowDown'});dom.flush();
  const after=anchor(marker(dom,'A'));assert.ok(Math.abs(after[1]-(before[1]-80))<.001,'The latest user pan wins over the queued fit');
  map.destroy();
 }finally{dom.restore();}
});

test('full-route fitting keeps geographic anchors above an expanded tall mobile sheet',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),viewport=dom.nodes.get('.route-map__viewport');
  viewport.clientWidth=434;viewport.clientHeight=1076;viewport.box={left:0,right:434,top:58,bottom:1134,width:434,height:1076};
  const sheet=new dom.Node(),footer=new dom.Node();
  sheet.box={left:0,right:434,top:252.53125,bottom:1069,width:434,height:816.46875};
  footer.className='bottom-nav';footer.box={left:0,right:434,top:1069,bottom:1134,width:434,height:65};
  dom.overlays.push(sheet,footer);
  const origin={label:'TEST ONLY start',coordinates:[6.1,45.9]},stop=point('test-break','TEST ONLY break',[4.8,47]),destination={label:'TEST ONLY end',coordinates:[2.8,48.9]};
  map.setPoints(origin,destination);map.setStops([stop]);map.setRoutes([{id:'test-road',geometry:{type:'LineString',coordinates:[origin.coordinates,stop.coordinates,destination.coordinates]}}],'test-road');
  const assertVisible=()=>{dom.flush();for(const name of ['A','1','B']){const [x,y]=anchor(marker(dom,name));assert.ok(x>=24&&x<=434-24,`${name} geographic anchor outside horizontal fit`);assert.ok(y>=24&&y<=sheet.box.top-58-24,`${name} geographic anchor ${y} is hidden under the sheet`);}assert.equal(dom.buttons()[0].hidden,false);};
  assertVisible();
  // Inspecting another place and an explicit Fit route must return to the same usable window.
  map.focusStop('test-break');dom.flush();
  const fit=new dom.Node();fit.dataset.map='fit';fit.closest=()=>fit;dom.container.fire('click',{target:fit});assertVisible();
  dom.resize();assertVisible();
  assert.deepEqual(stop.coordinates,[4.8,47]);map.destroy();
 }finally{dom.restore();}
});

test('stable stop buttons select exact ID locally, keep addresses accessible and isolate gestures',()=>{
 const dom=mapDom(),selected=[];
 try{
  const map=createRouteMap(dom.container,{onStopSelected:id=>selected.push(id)}),original=point('night-1');
  map.setPoints({label:'Paris',coordinates:[2.3,48.8]},{label:'Lyon',coordinates:[4.8,45.7]});map.setStops([original,point('night-2','Hotel Riverside')]);dom.flush();
  const buttons=dom.buttons();assert.equal(buttons.length,2);assert.equal(buttons[0].attributes.get('aria-label'),'Open stop 1 · Hotel Central');assert.equal(buttons[0].attributes.get('aria-pressed'),'false');
  assert.equal(buttons[0].hidden,false);assert.deepEqual(buttons[0].fire('click'),{stopped:true,prevented:false});dom.flush();
  assert.deepEqual(selected,['night-1']);assert.equal(buttons[0].attributes.get('aria-pressed'),'true');assert.deepEqual(original.coordinates,[2.35,48.85]);
  assert.deepEqual(anchor(marker(dom,'1')),[195,365]);assert.ok(dom.nodes.get('svg').children.some(node=>node.attributes.has('data-marker')));
  for(const event of ['pointerdown','pointermove','pointerup','pointercancel','keydown'])assert.equal(buttons[0].fire(event,{key:'ArrowRight'}).stopped,true);
  map.clearStopSelection();dom.flush();assert.equal(buttons[0].attributes.get('aria-pressed'),'false');map.destroy();
 }finally{dom.restore();}
});

test('selected stop survives sheet fitting, reorder and language refresh; removed ID releases focus',()=>{
 const dom=mapDom();let language='en';
 try{
  const map=createRouteMap(dom.container,{getLabel:key=>key==='mapOpenStop'?(language==='fr'?'Ouvrir étape':'Open stop'):key});
  map.setPoints({label:'Paris',coordinates:[2.3,48.8]},{label:'Lyon',coordinates:[4.8,45.7]});map.setStops([point('night-1'),point('night-2','Hotel Riverside',[3,47])]);assert.equal(map.focusStop('night-2'),true);dom.flush();
  const button=dom.buttons().find(node=>node.dataset.mapStopId==='night-2');button.focus();
  const sheet=new dom.Node();sheet.box={left:0,right:390,top:490,bottom:730,width:390,height:240};dom.overlays.push(sheet);dom.resize();dom.flush();
  assert.equal(button.hidden,false);assert.equal(button.attributes.get('aria-pressed'),'true');assert.ok(anchor(marker(dom,'2'))[1]<490-22);assert.equal(document.activeElement,button);
  language='fr';map.setStops([point('night-2','Hotel Riverside',[3,47]),point('night-1')]);dom.flush();
  assert.equal(dom.buttons().find(node=>node.dataset.mapStopId==='night-2'),button);assert.equal(button.textContent,'1');assert.equal(button.attributes.get('aria-label'),'Ouvrir étape 1 · Hotel Riverside');assert.equal(button.attributes.get('aria-pressed'),'true');
  map.setStops([point('night-1')]);dom.flush();assert.equal(button.removed,true);assert.equal(document.activeElement,dom.nodes.get('.route-map__viewport'));assert.equal(map.focusStop('night-2'),false);
  map.destroy();assert.ok(dom.observers.every(observer=>observer.disconnected));assert.equal(map.focusStop('night-1'),false);
 }finally{dom.restore();}
});

test('picking, inactive and driving states hide and disable targets without triggering selection',()=>{
 const dom=mapDom(),selected=[];
 try{
  const map=createRouteMap(dom.container,{onStopSelected:id=>selected.push(id)});map.setStops([point('night-1')]);dom.flush();const button=dom.buttons()[0];
  for(const state of ['picking','inactive','driving']){
   if(state==='picking')map.setPickTarget('origin');if(state==='inactive')map.setActive(false);if(state==='driving')map.setDrivingState({active:true,coordinates:[2.35,48.85],headingDegrees:0,follow:true});dom.flush();
   assert.equal(button.hidden,true);assert.equal(button.disabled,true);assert.equal(map.focusStop('night-1'),false);button.fire('click');assert.deepEqual(selected,[]);
   map.setPickTarget(null);map.setActive(true);map.setDrivingState({active:false});dom.flush();assert.equal(button.hidden,false);
  }
  map.destroy();
 }finally{dom.restore();}
});

test('point-only and duplicate-ID callers keep SVG pins without ambiguous interactive controls',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container);map.setPoints({label:'A',coordinates:[2,48]},{label:'B',coordinates:[3,49]});map.setStops([point('same'),point('same'),{label:'Legacy pause',coordinates:[2.4,48.9]}]);dom.flush();
  assert.equal(dom.buttons().length,1);assert.deepEqual(dom.nodes.get('svg').children.filter(node=>node.attributes.has('data-marker')).map(node=>node.attributes.get('data-marker')),['A','1','2','3','B']);
  map.setStops([{label:'Legacy pause',coordinates:[2.4,48.9]}]);dom.flush();assert.equal(dom.buttons().length,0);assert.equal(map.focusStop('same'),false);map.destroy();
 }finally{dom.restore();}
});

test('reordering and inserting stops updates keyboard DOM order while retaining focused stable buttons',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container);map.setStops([point('first'),point('second')]);dom.flush();
  const layer=dom.created.find(node=>node.className==='route-map__stops'),first=dom.buttons().find(node=>node.dataset.mapStopId==='first'),second=dom.buttons().find(node=>node.dataset.mapStopId==='second');
  first.focus();map.setStops([point('second'),point('first')]);dom.flush();
  assert.deepEqual(layer.children.map(node=>node.dataset.mapStopId),['second','first']);assert.deepEqual(layer.children.map(node=>node.textContent),['1','2']);assert.equal(document.activeElement,first);assert.equal(layer.children[1],first);assert.equal(layer.children[0],second);
  map.setStops([point('inserted'),point('second'),point('first')]);dom.flush();
  assert.deepEqual(layer.children.map(node=>node.dataset.mapStopId),['inserted','second','first']);assert.deepEqual(layer.children.map(node=>node.textContent),['1','2','3']);assert.equal(document.activeElement,first);assert.equal(layer.children[2],first);assert.equal(layer.children[1],second);
  // Moving the focused node itself may blur in the browser; restore it after
  // the minimal DOM move rather than replacing any stable control.
  first.focus();map.setStops([point('first'),point('inserted'),point('second')]);dom.flush();
  assert.deepEqual(layer.children.map(node=>node.dataset.mapStopId),['first','inserted','second']);assert.equal(document.activeElement,first);assert.equal(layer.children[0],first);map.destroy();
 }finally{dom.restore();}
});

test('discovery selection clears planned-stop focus and Fit route returns to the complete itinerary',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container);map.setPoints({label:'A',coordinates:[2,48]},{label:'B',coordinates:[4,46]});map.setStops([point('night-1')]);map.setDiscoveries([{id:'fuel-1',kind:'fuel',label:'Station',coordinates:[3,47],badge:'1.789 €'}]);assert.equal(map.focusStop('night-1'),true);dom.flush();
  map.focusDiscovery('fuel-1');dom.flush();assert.equal(dom.buttons()[0].attributes.get('aria-pressed'),'false');
  assert.equal(map.focusStop('night-1'),true);dom.flush();const fit=new dom.Node();fit.dataset.map='fit';fit.closest=()=>fit;dom.container.fire('click',{target:fit});dom.flush();
  assert.equal(dom.buttons()[0].attributes.get('aria-pressed'),'false');assert.notDeepEqual(anchor(marker(dom,'1')),[195,365]);map.destroy();
 }finally{dom.restore();}
});

test('explicit card-to-map focus waits for the target render and cancels after unrelated focus',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container);map.setStops([point('night-1')]);dom.flush();const button=dom.buttons()[0],opener=new dom.Node(),other=new dom.Node(),overlay=new dom.Node();
  overlay.box={left:0,right:390,top:0,bottom:730,width:390,height:730};dom.overlays.push(overlay);opener.focus();
  assert.equal(map.focusStop('night-1',{focusButton:true}),true);dom.flush();assert.equal(button.hidden,true);assert.equal(document.activeElement,opener);
  dom.overlays.length=0;dom.resize();dom.flush();assert.equal(button.hidden,false);assert.equal(document.activeElement,button);
  dom.overlays.push(overlay);opener.focus();map.focusStop('night-1',{focusButton:true});dom.flush();other.focus();opener.focus();dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,opener);
  map.destroy();
 }finally{dom.restore();}
});

test('resize temporarily hides a focused stop and restores it only while viewport fallback retains focus',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container);map.setStops([point('night-1')]);map.focusStop('night-1',{focusButton:true});dom.flush();const button=dom.buttons()[0],other=new dom.Node(),overlay=new dom.Node();assert.equal(document.activeElement,button);
  overlay.box={left:0,right:390,top:0,bottom:730,width:390,height:730};dom.overlays.push(overlay);dom.resize();dom.flush();assert.equal(button.hidden,true);assert.equal(document.activeElement,dom.nodes.get('.route-map__viewport'));
  dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,button);
  dom.overlays.push(overlay);dom.resize();dom.flush();other.focus();dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,other);map.destroy();
 }finally{dom.restore();}
});

const discovery=(id='fuel-1',coordinates=[2.35,48.85])=>({id,kind:'fuel',label:'TEST ONLY Fuel station',coordinates,badge:'1.789 €'});
const discoveryButton=(dom,id='fuel-1')=>dom.created.find(node=>node.dataset.discoveryId===id&&!node.removed);
function coverMap(dom){const overlay=new dom.Node();overlay.box={left:0,right:390,top:0,bottom:730,width:390,height:730};dom.overlays.push(overlay);return overlay;}

test('discovery card focus waits for the visible render after sheet resize',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),opener=new dom.Node();map.setDiscoveries([discovery()]);dom.flush();const button=discoveryButton(dom);coverMap(dom);opener.focus();
  map.focusDiscovery('fuel-1',{focusButton:true});dom.flush();assert.equal(button.hidden,true);assert.equal(document.activeElement,opener);
  dom.overlays.length=0;dom.resize();dom.flush();assert.equal(button.hidden,false);assert.equal(button.disabled,false);assert.equal(document.activeElement,button);map.destroy();
 }finally{dom.restore();}
});

test('discovery pending focus cancels after unrelated focus even if the opener regains focus',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),opener=new dom.Node(),other=new dom.Node();map.setDiscoveries([discovery()]);dom.flush();coverMap(dom);opener.focus();map.focusDiscovery('fuel-1',{focusButton:true});dom.flush();
  other.focus();opener.focus();dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,opener);map.destroy();
 }finally{dom.restore();}
});

test('discovery resize hiding moves focus to map and restores only while that fallback remains focused',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),other=new dom.Node();map.setDiscoveries([discovery()]);map.focusDiscovery('fuel-1');dom.flush();const button=discoveryButton(dom);button.focus();
  coverMap(dom);dom.resize();dom.flush();assert.equal(button.hidden,true);assert.equal(document.activeElement,dom.nodes.get('.route-map__viewport'));
  dom.overlays.length=0;dom.resize();dom.flush();assert.equal(button.hidden,false);assert.equal(document.activeElement,button);
  coverMap(dom);dom.resize();dom.flush();other.focus();dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,other);map.destroy();
 }finally{dom.restore();}
});

test('removing or replacing a focused discovery releases focus and cannot restore the old target',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container);map.setDiscoveries([discovery()]);dom.flush();const button=discoveryButton(dom);button.focus();map.setDiscoveries([]);dom.flush();
  assert.equal(button.removed,true);assert.equal(document.activeElement,dom.nodes.get('.route-map__viewport'));
  map.setDiscoveries([discovery()]);dom.flush();assert.notEqual(discoveryButton(dom),button);assert.equal(document.activeElement,dom.nodes.get('.route-map__viewport'));
  const opener=new dom.Node();coverMap(dom);opener.focus();map.focusDiscovery('fuel-1',{focusButton:true});dom.flush();map.setDiscoveries([discovery('fuel-2')]);dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,opener);map.destroy();
 }finally{dom.restore();}
});

test('discovery pending focus is cancelled by explicit fit, stop, mode, picking and destruction',()=>{
 for(const state of ['fit','stop','picking','driving','inactive','replacement','selection','destroy']){
  const dom=mapDom();
  try{
   const map=createRouteMap(dom.container),opener=new dom.Node();map.setStops([point('night-1')]);map.setDiscoveries([discovery()]);dom.flush();coverMap(dom);opener.focus();map.focusDiscovery('fuel-1',{focusButton:true});dom.flush();
   if(state==='fit'){const fit=new dom.Node();fit.dataset.map='fit';fit.closest=()=>fit;dom.container.fire('click',{target:fit});}
   if(state==='stop')map.focusStop('night-1');if(state==='picking'){map.setPickTarget('origin');map.setPickTarget(null);}
   if(state==='driving'){map.setDrivingState({active:true,coordinates:[2.35,48.85],follow:true});map.setDrivingState({active:false});}
   if(state==='inactive'){map.setActive(false);map.setActive(true);map.setDiscoveries([discovery()]);}
   if(state==='replacement')map.setDiscoveries([discovery('fuel-1',[2.4,48.9])]);
   if(state==='selection')map.setDiscoveries([discovery()],{selectedId:''});if(state==='destroy')map.destroy();
   dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,opener,state);if(state!=='destroy')map.destroy();
  }finally{dom.restore();}
 }
});

test('pending discovery target changes retain only the latest deliberate request',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),opener=new dom.Node();map.setDiscoveries([discovery(),discovery('fuel-2',[2.4,48.9])]);dom.flush();coverMap(dom);opener.focus();
  map.focusDiscovery('fuel-1',{focusButton:true});dom.flush();map.focusDiscovery('fuel-2',{focusButton:true});dom.flush();dom.overlays.length=0;dom.resize();dom.flush();
  assert.equal(document.activeElement,discoveryButton(dom,'fuel-2'));assert.equal(discoveryButton(dom).hidden,true);map.destroy();
 }finally{dom.restore();}
});

test('default discovery focusing preserves caller focus and stale requests cannot steal it',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),opener=new dom.Node();map.setDiscoveries([discovery()]);dom.flush();opener.focus();map.focusDiscovery('fuel-1');dom.flush();assert.equal(document.activeElement,opener);
  coverMap(dom);map.focusDiscovery('fuel-1',{focusButton:true});dom.flush();map.focusDiscovery('fuel-1');dom.overlays.length=0;dom.resize();dom.flush();assert.equal(document.activeElement,opener);
  for(const state of ['picking','driving','inactive']){
   if(state==='picking')map.setPickTarget('origin');if(state==='driving')map.setDrivingState({active:true,coordinates:[2.35,48.85],follow:true});if(state==='inactive')map.setActive(false);
   map.focusDiscovery('fuel-1',{focusButton:true});map.setPickTarget(null);map.setDrivingState({active:false});map.setActive(true);dom.flush();assert.equal(document.activeElement,opener);
  }
  map.destroy();map.focusDiscovery('fuel-1',{focusButton:true});dom.flush();assert.equal(document.activeElement,opener);
 }finally{dom.restore();}
});

test('pending button focus is cleared by removal, picking, inactive and driving transitions',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),overlay=new dom.Node(),opener=new dom.Node();overlay.box={left:0,right:390,top:0,bottom:730,width:390,height:730};
  for(const transition of ['removal','picking','inactive','driving']){
   map.setStops([point('night-1')]);dom.overlays.push(overlay);opener.focus();map.focusStop('night-1',{focusButton:true});dom.flush();
   if(transition==='removal')map.setStops([]);if(transition==='picking')map.setPickTarget('origin');if(transition==='inactive')map.setActive(false);if(transition==='driving')map.setDrivingState({active:true,coordinates:[2.35,48.85],follow:true});
   dom.flush();dom.overlays.length=0;map.setPickTarget(null);map.setActive(true);map.setDrivingState({active:false});map.setStops([point('night-1')]);dom.resize();dom.flush();assert.equal(document.activeElement,opener);
  }
  map.destroy();
 }finally{dom.restore();}
});

test('a cluster chooser closes to the visible viewport when its opener layer becomes hidden',()=>{
 for(const state of ['picking','driving','inactive']){
  const dom=mapDom();
  try{
   const map=createRouteMap(dom.container);map.setDiscoveries([discovery(),discovery('fuel-2')],{fit:true});dom.flush();
   const cluster=dom.created.find(node=>node.dataset.discoveryCluster),layer=dom.created.find(node=>node.className==='route-map__discoveries');assert.ok(cluster);
   // Match browser focus semantics: a hidden ancestor cannot receive focus,
   // even if this individual cluster button has hidden=false.
   cluster.focus=function(){if(!layer.hidden&&!this.hidden)dom.Node.prototype.focus.call(this);};
   cluster.focus();cluster.fire('click');const dialog=dom.created.find(node=>node.className==='route-map__discovery-dialog');assert.equal(dialog.open,true);
   const choice=dom.created.find(node=>node.dataset.discoveryChoice);choice.focus();
   if(state==='picking')map.setPickTarget('origin');if(state==='driving')map.setDrivingState({active:true,coordinates:[2.35,48.85],follow:true});if(state==='inactive')map.setActive(false);
   dom.flush();assert.equal(dialog.open,false);assert.equal(document.activeElement,dom.nodes.get('.route-map__viewport'),state);map.destroy();
  }finally{dom.restore();}
 }
});

test('viewport-only resizing refits explicitly focused station and stop against the unchanged sheet',()=>{
 for(const kind of ['discovery','stop']){
  const dom=mapDom();
  try{
   const map=createRouteMap(dom.container),sheet=new dom.Node(),viewport=dom.nodes.get('.route-map__viewport');sheet.box={left:0,right:390,top:500,bottom:600,width:390,height:100};dom.overlays.push(sheet);
   dom.observers[0].callback();dom.flush();map.setDiscoveries([discovery()]);map.setStops([point('night-1')]);
   if(kind==='discovery')map.focusDiscovery('fuel-1');else map.focusStop('night-1');dom.flush();
   const before=kind==='discovery'?Number.parseFloat(discoveryButton(dom).style.top):anchor(marker(dom,'1'))[1];assert.ok(Math.abs(before-244)<.01,before);
   viewport.clientHeight=600;dom.observers[0].callback();dom.flush();
   const after=kind==='discovery'?Number.parseFloat(discoveryButton(dom).style.top):anchor(marker(dom,'1'))[1];assert.ok(Math.abs(after-244)<.01,`${kind}: ${after}`);map.destroy();
  }finally{dom.restore();}
 }
});

test('viewport-only resizing preserves the ordinary manually panned camera without an explicit focus',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container),viewport=dom.nodes.get('.route-map__viewport');map.setStops([point('night-1')]);dom.observers[0].callback();dom.flush();
  viewport.fire('keydown',{key:'ArrowDown'});dom.flush();const before=anchor(marker(dom,'1'));
  viewport.clientHeight=600;dom.observers[0].callback();dom.flush();const after=anchor(marker(dom,'1'));
  assert.ok(Math.abs(after[0]-before[0])<.01);assert.ok(Math.abs(after[1]-(before[1]-65))<.01);map.destroy();
 }finally{dom.restore();}
});

test('a focused station or stop fits above the joined compact trip sheet and bottom navigation',()=>{
 for(const kind of ['discovery','stop']){
  const dom=mapDom();
  try{
   const sheet=new dom.Node(),footer=new dom.Node();sheet.className='journey-content';footer.className='bottom-nav';
   sheet.box={left:0,right:740,top:199,bottom:255,width:740,height:56};footer.box={left:0,right:740,top:255,bottom:320,width:740,height:65};dom.overlays.push(sheet,footer);
   const map=createRouteMap(dom.container),viewport=dom.nodes.get('.route-map__viewport');viewport.clientWidth=740;viewport.clientHeight=262;viewport.box={left:0,right:740,top:58,bottom:320,width:740,height:262};
   const original=kind==='discovery'?discovery():point('night-1');
   if(kind==='discovery')map.setDiscoveries([original]);else map.setStops([original]);
   if(kind==='discovery')map.focusDiscovery('fuel-1',{focusButton:true});else map.focusStop('night-1',{focusButton:true});dom.observers[0].callback();dom.flush();
   const button=kind==='discovery'?discoveryButton(dom):dom.buttons()[0];
   const anchorY=kind==='discovery'?Number.parseFloat(button.style.top):anchor(marker(dom,'1'))[1];
   assert.ok(anchorY+58+22<sheet.box.top,`${kind} anchor ${anchorY+58} is obstructed`);
   assert.equal(button.hidden,false);assert.equal(document.activeElement,button);assert.ok(dom.observers[1].observed.includes(footer),'footer resizing must update the safe window');
   assert.deepEqual(original.coordinates,[2.35,48.85]);map.destroy();
  }finally{dom.restore();}
 }
});

test('visible tiles recover in place with bounded backoff and ignore obsolete image events', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const dom = mapDom();
  try {
    const map = createRouteMap(dom.container);
    dom.flush();
    const tiles = dom.nodes.get('.route-map__tiles');
    const status = dom.nodes.get('.route-map__status');
    const initial = [...tiles.children];
    for (const tile of initial) tile.fire('load');
    const first = initial[0];
    const retry = () => tiles.children.find(tile => tile.src === first.src);

    first.fire('error');
    assert.match(status.textContent, /unavailable/);
    t.mock.timers.tick(999);
    assert.equal(retry(), first);
    t.mock.timers.tick(1);
    const second = retry();
    assert.notEqual(second, first);
    assert.equal(second.style.cssText, first.style.cssText);
    assert.equal(tiles.children.length, initial.length);
    assert.ok(initial.slice(1).every(tile => tiles.children.includes(tile)));
    first.fire('load');
    assert.match(status.textContent, /unavailable/);
    second.fire('load');
    assert.equal(status.textContent, 'Plan IGN map');

    const persistent = initial[1];
    const current = () => tiles.children.find(tile => tile.src === persistent.src);
    persistent.fire('error');
    t.mock.timers.tick(1000);
    const attempt2 = current();
    attempt2.fire('error');
    t.mock.timers.tick(3999);
    assert.equal(current(), attempt2);
    t.mock.timers.tick(1);
    const attempt3 = current();
    assert.notEqual(attempt3, attempt2);
    attempt3.fire('error');
    t.mock.timers.tick(60000);
    assert.equal(current(), attempt3);
    assert.match(status.textContent, /unavailable/);
    map.destroy();
  } finally { dom.restore(); }
});

test('eviction and destruction cancel tile retries and ignore late errors', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const dom = mapDom();
  try {
    const map = createRouteMap(dom.container);
    dom.flush();
    const tiles = dom.nodes.get('.route-map__tiles');
    const stale = tiles.children[0];
    stale.fire('error');
    map.focusUserLocation({label:'Test point', coordinates:[120, 20]});
    dom.flush();
    assert.ok(!tiles.children.includes(stale));
    for (const tile of tiles.children) tile.fire('load');
    stale.fire('error');
    const current = [...tiles.children];
    t.mock.timers.tick(10000);
    assert.deepEqual(tiles.children, current);
    assert.equal(dom.nodes.get('.route-map__status').textContent, 'Plan IGN map');
    current[0].fire('error');
    map.destroy();
    const count = dom.created.length;
    t.mock.timers.tick(10000);
    assert.equal(dom.created.length, count);
  } finally { dom.restore(); }
});
