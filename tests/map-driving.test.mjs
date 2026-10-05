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

const osmSource={name:'OSRM · FOSSGIS reference server',url:'https://routing.openstreetmap.de/about.html',attribution:'© OpenStreetMap contributors · OSRM · FOSSGIS'};
const tomtomSource={name:'TomTom Routing',url:'https://www.tomtom.com/copyright',attribution:'© TomTom'};
test('map credits follow captured road provider, clear, and qualify sample/history/replay without inventing copyright',()=>{
 const dom=mapDom();let language='en';
 try{
  const map=createRouteMap(dom.container,{getLabel:key=>({en:{mapRouteSaved:'Saved',mapRouteReplay:'Replay',mapRouteSample:'Sample',mapRouteUnknown:'Route source unconfirmed'},fr:{mapRouteSaved:'Enregistré',mapRouteReplay:'Simulation',mapRouteSample:'Fictif',mapRouteUnknown:'Source routière à confirmer'}}[language][key])});
  const credit=()=>dom.nodes.get('[data-map-route-credit]'),text=()=>credit().children.map(n=>n.textContent).join('');
  dom.flush();assert.equal(credit().hidden,true,'Blank map has no road provider credit');
  const roads=[{id:'road',geometry:{type:'LineString',coordinates:[[2,48],[3,47]]}},{id:'other',geometry:{type:'LineString',coordinates:[[2,48],[3.1,47]]}}];
  map.setRoutes(roads,'road',{source:tomtomSource,dataMode:'provider-reference'});dom.flush();assert.match(text(),/© TomTom/);assert.doesNotMatch(text(),/OpenStreetMap/);assert.equal(credit().children.find(n=>n.href)?.href,'https://www.tomtom.com/legal/copyrights/');const capturedLink=credit().children.find(n=>n.href);map.fit();dom.flush();assert.equal(credit().children.find(n=>n.href),capturedLink,'Map redraw must preserve the focused source link');
  map.selectRoute('other');dom.flush();assert.match(text(),/© TomTom/);
  map.setRoutes(roads,'road',{source:osmSource,dataMode:'provider-reference'});dom.flush();assert.match(text(),/© OpenStreetMap contributors · OSRM · FOSSGIS/);assert.equal(credit().children.find(n=>n.href)?.href,osmSource.url);
  map.setRoutes(roads,'road',{source:{...osmSource,url:'https://project-osrm.org/',name:'OSRM · configured road service',attribution:'© OpenStreetMap contributors · OSRM'},dataMode:'provider-reference',historical:true});dom.flush();assert.match(text(),/Saved/);assert.match(text(),/OSRM/);assert.doesNotMatch(text(),/FOSSGIS/);
  map.setRoutes(roads,'road',{source:tomtomSource,dataMode:'provider-reference',replay:true});dom.flush();assert.match(text(),/Replay.*© TomTom/);
  language='fr';map.refreshLabels();dom.flush();assert.match(text(),/Simulation.*© TomTom/);
  map.setRoutes(roads,'road',{source:tomtomSource,dataMode:'sample',historical:true,replay:true});dom.flush();assert.match(text(),/Fictif/);assert.doesNotMatch(text(),/TomTom|OpenStreetMap/);assert.equal(credit().children.some(n=>n.href),false);
  for(const context of [{},{source:{},dataMode:'provider-reference'},{source:{url:tomtomSource.url},dataMode:'provider-reference'},{source:tomtomSource},{source:{...tomtomSource,url:'https://www.tomtom.com/copyright.evil.invalid'},dataMode:'provider-reference'},{source:{...osmSource,attribution:'© TomTom'},dataMode:'provider-reference'}]){map.setRoutes(roads,'road',context);dom.flush();assert.match(text(),/Source routière à confirmer/);assert.doesNotMatch(text(),/TomTom|OpenStreetMap/);assert.equal(credit().children.some(n=>n.href),false);}
  map.setRoutes(roads,'road',{source:osmSource,dataMode:'provider-reference'});dom.flush();map.setActive(false);dom.flush();assert.equal(credit().hidden,true);map.setActive(true);dom.flush();assert.equal(credit().hidden,false);assert.match(text(),/OSRM/);
  map.setRoutes([],null);dom.flush();assert.equal(credit().hidden,true);assert.equal(text(),'');assert.match(dom.container.innerHTML,/© IGN \/ Géoplateforme/);assert.doesNotMatch(dom.container.innerHTML,/Routes © OpenStreetMap/);map.destroy();assert.deepEqual(dom.container.children,[]);
 }finally{dom.restore();}
});

test('incomplete route metadata cannot create a provider attribution link',()=>{
 const dom=mapDom();
 try{const map=createRouteMap(dom.container);map.setRoutes([{id:'road',geometry:{type:'LineString',coordinates:[[2,48],[3,47]]}}],'road',{source:{},dataMode:'provider-reference'});dom.flush();const credit=dom.nodes.get('[data-map-route-credit]');assert.equal(credit.children.some(node=>Object.hasOwn(node,'href')),false);assert.match(credit.children.map(node=>node.textContent).join(''),/Route source unconfirmed/);map.destroy();}finally{dom.restore();}
});

test('captured OSRM fix-map metadata renders a separate safe link without borrowing authority',()=>{
 const dom=mapDom();let lang='en';
 try{
  const map=createRouteMap(dom.container,{getLabel:key=>key==='mapRouteFix'?(lang==='en'?'Fix map':'Corriger la carte'):undefined});
  const roads=[{id:'road',geometry:{type:'LineString',coordinates:[[2,48],[3,47]]}}],fix='https://www.openstreetmap.org/fixthemap',credit=()=>dom.nodes.get('[data-map-route-credit]'),links=()=>credit().children.filter(n=>n.href),source=()=>links().find(n=>n.dataset.mapRouteSource!==undefined),repair=()=>links().find(n=>n.dataset.mapRouteFix!==undefined);
  map.setRoutes(roads,'road',{source:{...osmSource,fixMapUrl:fix},dataMode:'provider-reference'});dom.flush();assert.equal(links().length,2);assert.equal(source().href,osmSource.url);assert.equal(repair().href,fix);assert.equal(repair().textContent,'Fix map');const original=links();map.fit();dom.flush();assert.deepEqual(links(),original,'Both focused links survive unchanged map redraw');
  lang='fr';map.refreshLabels();dom.flush();assert.equal(repair().textContent,'Corriger la carte');assert.equal(source().textContent,osmSource.attribution);
  map.setRoutes(roads,'road',{source:{...osmSource,fixMapUrl:fix},dataMode:'provider-reference',historical:true});dom.flush();assert.equal(repair().href,fix);
  for(const sourceValue of [osmSource,{...osmSource,fixMapUrl:'http://www.openstreetmap.org/fixthemap'},{...osmSource,fixMapUrl:'https://www.openstreetmap.org/fixthemap?next=evil'},{...osmSource,fixMapUrl:'https://www.openstreetmap.org.evil.invalid/fixthemap'},{...osmSource,fixMapUrl:'javascript:alert(1)'},{...tomtomSource,fixMapUrl:fix},{url:osmSource.url,fixMapUrl:fix,attribution:'© TomTom'}]){map.setRoutes(roads,'road',{source:sourceValue,dataMode:'provider-reference',historical:true});dom.flush();assert.equal(repair(),undefined,'No guessed/unsafe or different-provider correction link');}
  for(const dataMode of ['sample','demo','unknown']){map.setRoutes(roads,'road',{source:{...osmSource,fixMapUrl:fix},dataMode});dom.flush();assert.equal(repair(),undefined);}
  map.setRoutes([],null);dom.flush();assert.equal(credit().hidden,true);assert.equal(links().length,0);map.destroy();
 }finally{dom.restore();}
});

test('fresh canonical and legacy stored TomTom display safe copyright without changing captured source',()=>{const dom=mapDom();try{const map=createRouteMap(dom.container),roads=[{id:'road',geometry:{type:'LineString',coordinates:[[2,48],[3,47]]}}];for(const url of ['https://www.tomtom.com/legal/copyrights/','https://www.tomtom.com/copyright']){const context={source:{url,attribution:'© TomTom',fixMapUrl:'https://www.openstreetmap.org/fixthemap'},dataMode:'provider-reference',historical:url.endsWith('/copyright')},before=structuredClone(context);map.setRoutes(roads,'road',context);dom.flush();const links=dom.nodes.get('[data-map-route-credit]').children.filter(n=>n.href);assert.equal(links.length,1);assert.equal(links[0].href,'https://www.tomtom.com/legal/copyrights/');assert.equal(links[0].textContent,'© TomTom');assert.deepEqual(context,before);}for(const source of [{url:'https://www.tomtom.com/legal/copyrights/.evil.invalid',attribution:'© TomTom'},{url:'https://www.tomtom.com.evil.invalid/legal/copyrights/',attribution:'© TomTom'},{url:'https://www.tomtom.com/legal/copyrights/'}]){map.setRoutes(roads,'road',{source,dataMode:'provider-reference'});dom.flush();assert.equal(dom.nodes.get('[data-map-route-credit]').children.some(n=>n.href),false);}map.destroy();}finally{dom.restore();}});
