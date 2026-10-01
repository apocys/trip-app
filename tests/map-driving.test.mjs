import test from 'node:test';
import assert from 'node:assert/strict';
import {createRouteMap,drivingMapFrame,normalizeDrivingHeading,visibleTiles} from '../public/map.mjs';

test('rotated driving canvas covers viewport corners at every heading within the tile cap',()=>{
 for(const [width,height]of [[320,730],[390,844],[1440,900],[4000,3000]])for(const tilted of [false,true]){
  const frame=drivingMapFrame(width,height,tilted);
  assert.ok(frame.width>=Math.hypot(width,height));assert.equal(frame.left,(width-frame.width)/2);
  for(const heading of [0,45,90,180,270,359]){
   const radians=heading*Math.PI/180;
   for(const x of [-width/2,width/2])for(const y of [-height/2,height/2]){
    assert.ok(Math.abs(x*Math.cos(radians)-y*Math.sin(radians))<=frame.width/2);
    assert.ok(Math.abs(x*Math.sin(radians)+y*Math.cos(radians))<=frame.height/2);
   }
  }
  assert.ok(visibleTiles([.51,.34],16,frame.width,frame.height).length<=25);
 }
});
test('headings wrap while unknown and invalid headings stay unknown',()=>{
 assert.equal(normalizeDrivingHeading(-90),270);assert.equal(normalizeDrivingHeading(450),90);
 for(const value of [null,undefined,NaN,Infinity,'90'])assert.equal(normalizeDrivingHeading(value),null);
});
function mapDom(){
 const names=['document','requestAnimationFrame','cancelAnimationFrame','ResizeObserver'];
 const original=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 class Node{
  constructor(){this.children=[];this.attributes=new Map();this.dataset={};this.style={};this.listeners=new Map();this.clientWidth=390;this.clientHeight=730;this.textContent='';this.classes=new Set();this.classList={add:(...names)=>names.forEach(name=>this.classes.add(name)),remove:(...names)=>names.forEach(name=>this.classes.delete(name)),toggle:(name,value)=>value?this.classes.add(name):this.classes.delete(name)};}
  setAttribute(name,value){this.attributes.set(name,value);}append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}remove(){}addEventListener(name,callback){this.listeners.set(name,callback);}removeEventListener(){}getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight,right:this.clientWidth,bottom:this.clientHeight};}setPointerCapture(){}hasPointerCapture(){return false;}fire(name,event){this.listeners.get(name)?.({preventDefault(){},...event});}
 }
 const container=new Node(),nodes=new Map();container.querySelector=selector=>{if(!nodes.has(selector))nodes.set(selector,new Node());return nodes.get(selector);};
 globalThis.document={querySelectorAll:()=>[],createElement:()=>new Node(),createElementNS:()=>new Node()};
 let pending=null;globalThis.requestAnimationFrame=callback=>{pending=callback;return 1;};globalThis.cancelAnimationFrame=()=>{};
 const observers=[];globalThis.ResizeObserver=class{constructor(callback){this.callback=callback;observers.push(this);}observe(){}disconnect(){}};
 return {container,nodes,flush(){const callback=pending;pending=null;callback?.();},resize(){observers.forEach(observer=>observer.callback());},restore(){for(const [name,descriptor]of original){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}}};
}
test('car follows actual fixes, turns north-up on inspection, recenters, and survives overlay resizing',()=>{
 const dom=mapDom(),follow=[];
 try{
  const map=createRouteMap(dom.container,{onDrivingFollowChanged:value=>follow.push(value)});
  map.setPoints({label:'Departure',coordinates:[2.3,48.8]},{label:'Destination',coordinates:[2.4,48.9]});
  map.setStops([{label:'Break',coordinates:[2.35,48.85]}]);
  map.setRoutes([{id:'road',geometry:{type:'LineString',coordinates:[[2.3,48.8],[2.4,48.9]]}}],'road');
  // Fix is deliberately away from the road; no map snapping is allowed here.
  map.setDrivingState({active:true,coordinates:[3,49],headingDegrees:90,follow:true,tilted:false});dom.flush();
  const svg=dom.nodes.get('svg'),car=()=>svg.children.find(node=>node.attributes.get('data-driving-car')==='true');
  const frame=drivingMapFrame(390,730);assert.equal(car().attributes.get('transform'),`translate(${frame.width/2} ${frame.height/2}) rotate(90)`);
  assert.match(svg.style.cssText,/rotate\(-90deg\)/);assert.deepEqual(svg.children.filter(node=>node.attributes.has('data-marker')).map(node=>node.attributes.get('data-marker')),['A','1','B']);
  dom.resize();dom.flush();assert.equal(car().attributes.get('transform'),`translate(${frame.width/2} ${frame.height/2}) rotate(90)`);
  dom.nodes.get('.route-map__viewport').fire('keydown',{key:'ArrowRight'});dom.flush();assert.deepEqual(follow,[false]);assert.match(svg.style.cssText,/rotate\(0deg\)/);
  map.setDrivingState({active:true,coordinates:[3.001,49],headingDegrees:100,follow:false,tilted:true});dom.flush();assert.doesNotMatch(svg.style.cssText,/rotateX/);assert.notEqual(car().attributes.get('transform'),`translate(${frame.width/2} ${frame.height/2}) rotate(100)`);
  map.focusDriving();dom.flush();assert.deepEqual(follow,[false,true]);assert.match(svg.style.cssText,/rotateX\(35deg\).*rotate\(-100deg\)/);
  map.resetDriving();dom.flush();assert.equal(car(),undefined);assert.equal(svg.style.cssText,'');assert.equal(dom.container.classes.has('route-map--driving'),false);
  assert.doesNotMatch(dom.nodes.get('.route-map__viewport').attributes.get('aria-label'),/49|3\.001/);
  map.destroy();
 }finally{dom.restore();}
});
test('driving rejects malformed fix positions and unknown heading does not imply a compass direction',()=>{
 const dom=mapDom();
 try{
  const map=createRouteMap(dom.container);
  map.setDrivingState({active:true,coordinates:[2,48],headingDegrees:null,follow:true,tilted:false});dom.flush();
  const car=dom.nodes.get('svg').children.find(node=>node.attributes.has('data-driving-car'));
  assert.ok(car.classes.has('route-map__car--heading-unknown'));
  map.setDrivingState({active:true,coordinates:[181,48],headingDegrees:80,follow:true,tilted:false});dom.flush();
  assert.equal(dom.nodes.get('svg').children.some(node=>node.attributes.has('data-driving-car')),false);
  map.setDrivingState({active:false});dom.flush();assert.equal(dom.container.classes.has('route-map--driving'),false);map.destroy();
 }finally{dom.restore();}
});
