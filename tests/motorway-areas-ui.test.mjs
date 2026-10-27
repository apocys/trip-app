import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotorwayAreasSearch} from '../public/motorway-areas-ui.mjs';
import {roadPositionAtLegTime} from '../shared/road-stops.mjs';

// Lifecycle tests use synthetic responses and cannot serve as live-provider proof.
const START=Date.parse('2026-10-06T09:00:00.000Z');
class Node {
 constructor(tag='div',attributes={}){this.tag=tag;this.attributes=attributes;this.dataset={};this.nodes=[];this.listeners=new Map();this.hidden=false;this.isConnected=true;this.html='';for(const [key,value]of Object.entries(attributes))if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,char)=>char.toUpperCase())]=value;}
 get innerHTML(){return this.html;}
 set innerHTML(value){this.html=value;this.nodes=[];for(const match of value.matchAll(/<(details|button|select|div)\b([^>]*)>/g)){const attributes={};for(const item of match[2].matchAll(/(data-[a-z-]+)(?:="([^"]*)")?/g))attributes[item[1]]=item[2]??'';if(Object.keys(attributes).length)this.nodes.push(new (match[1]==='select'?Select:Node)(match[1],attributes));}}
 querySelectorAll(selector){return selector==='img[data-milo]'?[]:this.nodes.filter(node=>node.hasAttribute(selector.slice(1,-1)));}
 querySelector(selector){const match=/\[([^=\]]+)(?:="([^"]*)")?\]/.exec(selector);return match?this.nodes.find(node=>node.hasAttribute(match[1])&&(match[2]===undefined||node.getAttribute(match[1])===match[2]))??null:null;}
 hasAttribute(name){return Object.hasOwn(this.attributes,name);}getAttribute(name){return this.attributes[name]??null;}contains(node){return this.nodes.includes(node);}closest(selector){return selector==='button'?this:null;}focus(){globalThis.document.activeElement=this;}replaceChildren(){this.innerHTML='';}addEventListener(name,callback){this.listeners.set(name,callback);}removeEventListener(name){this.listeners.delete(name);}emit(name,target){this.listeners.get(name)?.({target});}
}
class Select extends Node {}
function road(){
 const origin={label:'TEST ONLY origin',coordinates:[2,48]},destination={label:'TEST ONLY destination',coordinates:[3,48]},leg={distanceMeters:100000,durationSeconds:21600};
 const route={id:'test-road',...leg,legs:[leg],geometry:{type:'LineString',coordinates:[origin.coordinates,destination.coordinates]},guidance:{status:'ready',steps:[{...leg,legIndex:0,stepIndex:0,geometry:{type:'LineString',coordinates:[origin.coordinates,destination.coordinates]},maneuver:{type:'depart'}},{distanceMeters:0,durationSeconds:0,legIndex:0,stepIndex:1,geometry:{type:'LineString',coordinates:[destination.coordinates,destination.coordinates]},maneuver:{type:'arrive'}}]}};
 return {origin,destination,stops:[],historical:false,selectedRouteId:route.id,result:{origin,destination,waypoints:[],routes:[route],status:'ready',dataMode:'provider-reference',providerMode:'reference',quoteToken:'R'.repeat(32),fetchedAt:new Date(START).toISOString(),quoteExpiresAt:new Date(START+900000).toISOString()}};
}
function reply(){
 const area={id:'osm-node-1',name:'TEST ONLY area',kind:'services',coordinates:[2.4,48],pointBasis:'mapped-node',sourceUrl:'https://www.openstreetmap.org/node/1',distanceMeters:200,phone:'+33123456789',website:'https://example.com/menu',openingHours:null,reportedDiet:{vegetarian:null,vegan:null},dietarySuitability:'unknown',rating:null,mealPriceCents:null,entranceVerified:false,carriagewayVerified:false,nearbyFood:[]};
 return {status:'ready',dataMode:'reported-motorway-areas',coverage:'limited',proximityOnly:true,source:{name:'OpenStreetMap',url:'https://www.openstreetmap.org/copyright'},fetchedAt:new Date(START).toISOString(),expiresAt:new Date(START+1000).toISOString(),fromCache:false,truncated:false,candidates:[area]};
}
function harness(context){
 context.mock.timers.enable({apis:['Date','setTimeout'],now:START});
 const values={document:{activeElement:null},navigator:{onLine:true},HTMLElement:Node,Element:Node,HTMLSelectElement:Select,HTMLDetailsElement:Node},saved=new Map([...Object.keys(values),'fetch'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value]of Object.entries(values))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
 const snapshot=road(),container=new Node(),requests=[],chosen=[];let food=[],response=reply(),held=null,invalidated=()=>{};
 Object.defineProperty(globalThis,'fetch',{configurable:true,writable:true,value:async(path,options)=>{requests.push({path,options});return held?await held:{ok:true,json:async()=>structuredClone(response)};}});
 const ui=createMotorwayAreasSearch({container,getLanguage:()=> 'en',getSnapshot:()=>snapshot,getContinuousMinutes:()=>150,getFoodPreferences:()=>food,onChoose:value=>chosen.push(value),onReviewInvalidated:()=>invalidated()});ui.sync();
 context.after(()=>{ui.destroy();for(const [name,descriptor]of saved)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
 const click=(attribute,value='')=>container.emit('click',new Node('button',{[attribute]:value}));
 return {ui,container,snapshot,requests,chosen,click,setInvalidated:value=>{invalidated=value;},setFood:value=>{food=value;},setReply:value=>{response=value;},setHeld:value=>{held=value;},find:async()=>{click('data-motorway-find');await new Promise(resolve=>setImmediate(resolve));}};
}
test('an explicit search uses step timing and choice forwards an unverified area for road comparison',async context=>{
 const h=harness(context);assert.equal(h.requests.length,0);await h.find();assert.equal(h.requests.length,1);assert.equal(h.requests[0].path,'/api/motorway-areas');
 assert.deepEqual(JSON.parse(h.requests[0].options.body),{coordinates:roadPositionAtLegTime(h.snapshot.result.routes[0],{legIndex:0,elapsedSeconds:9000}).coordinates,radiusMeters:15000});
 assert.match(h.container.innerHTML,/not a verified entrance/);assert.match(h.container.innerHTML,/Ratings and meal prices unavailable/);h.click('data-motorway-choose','osm-node-1');assert.equal(h.chosen.length,1);assert.equal(h.chosen[0].listedDirection,null);assert.equal(h.snapshot.stops.length,0);
});
test('cancel aborts the request and prevents a late reply from restoring selectable results',async context=>{
 const h=harness(context);let release;h.setHeld(new Promise(resolve=>{release=resolve;}));h.click('data-motorway-find');assert.equal(h.requests[0].options.signal.aborted,false);h.ui.cancel();assert.equal(h.requests[0].options.signal.aborted,true);assert.match(h.container.innerHTML,/Search cancelled/);
 release({ok:true,json:async()=>reply()});await new Promise(resolve=>setImmediate(resolve));h.click('data-motorway-choose','osm-node-1');assert.equal(h.chosen.length,0);assert.doesNotMatch(h.container.innerHTML,/data-motorway-choose=/);h.ui.destroy();h.ui.cancel();assert.equal(h.container.innerHTML,'');
});
test('cancel revokes an accepted result and its expiry timer without changing the trip',async context=>{
 const h=harness(context);await h.find();assert.match(h.container.innerHTML,/data-motorway-choose=/);h.ui.cancel();assert.doesNotMatch(h.container.innerHTML,/data-motorway-choose=/);context.mock.timers.tick(1001);assert.match(h.container.innerHTML,/Search cancelled/);h.click('data-motorway-choose','osm-node-1');assert.equal(h.chosen.length,0);assert.equal(h.snapshot.stops.length,0);
});
test('changed preferences revoke in-flight work and expiry removes accepted choices',async context=>{
 const h=harness(context);let release;h.setHeld(new Promise(resolve=>{release=resolve;}));h.click('data-motorway-find');h.setFood(['vegetarian']);h.ui.sync();assert.equal(h.requests[0].options.signal.aborted,true);release({ok:true,json:async()=>reply()});await new Promise(resolve=>setImmediate(resolve));assert.doesNotMatch(h.container.innerHTML,/data-motorway-choose=/);
 h.setHeld(null);await h.find();assert.match(h.container.innerHTML,/data-motorway-choose=/);context.mock.timers.tick(1001);h.click('data-motorway-choose','osm-node-1');assert.equal(h.chosen.length,0);assert.doesNotMatch(h.container.innerHTML,/data-motorway-choose=/);
});
test('malformed coordinates, source links, dates and overstated ratings are rejected',async context=>{
 const h=harness(context);
 for(const change of [value=>{value.candidates[0].coordinates=[181,48];},value=>{value.candidates[0].sourceUrl='javascript:alert(1)';},value=>{value.source.url='https://example.com/copyright';},value=>{value.fetchedAt='2026-02-30T09:00:00.000Z';},value=>{value.candidates[0].rating=4.9;}]){const value=reply();change(value);h.setReply(value);await h.find();assert.match(h.container.innerHTML,/source could not respond/);assert.doesNotMatch(h.container.innerHTML,/data-motorway-choose=/);}
 assert.equal(h.chosen.length,0);
});

test('later-leg motorway choice carries the fresh road identity and insertion position',async context=>{
 const h=harness(context),route=h.snapshot.result.routes[0],middle={label:'TEST ONLY earlier pause',coordinates:[2.5,48]},end=h.snapshot.destination.coordinates;
 h.snapshot.stops=[{id:'pause',point:middle,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}];h.snapshot.result.waypoints=[middle];
 route.distanceMeters=200000;route.durationSeconds=43200;route.legs=[{distanceMeters:100000,durationSeconds:21600},{distanceMeters:100000,durationSeconds:21600}];route.geometry.coordinates=[h.snapshot.origin.coordinates,middle.coordinates,end];
 route.guidance.steps=route.legs.flatMap((leg,legIndex)=>{const a=route.geometry.coordinates[legIndex],b=route.geometry.coordinates[legIndex+1];return [{...leg,legIndex,stepIndex:0,geometry:{type:'LineString',coordinates:[a,b]},maneuver:{type:'depart'}},{distanceMeters:0,durationSeconds:0,legIndex,stepIndex:1,geometry:{type:'LineString',coordinates:[b,b]},maneuver:{type:'arrive'}}];});
 h.ui.sync();const selector=new Select('select',{'data-motorway-leg':''});selector.value='1';h.container.emit('change',selector);
 await h.find();assert.equal(h.requests.length,1);h.click('data-motorway-choose','osm-node-1');
 assert.deepEqual(h.chosen[0].comparisonContext,{quoteToken:h.snapshot.result.quoteToken,routeId:route.id,insertionAfterStop:1});
 h.snapshot.selectedRouteId='changed-road';h.click('data-motorway-choose','osm-node-1');assert.equal(h.chosen.length,1);
});


test('reported area and food addresses enable exact views with fresh-source binding and search fallback',async context=>{
 const h=harness(context),value=reply(),area=value.candidates[0];area.address='12 TEST ONLY road';
 area.nearbyFood=[{...area,id:'osm-node-2',name:'TEST ONLY cafe',kind:'cafe',address:'14 TEST ONLY road',sourceUrl:'https://www.openstreetmap.org/node/2',proximityOnly:true,distanceToAreaMeters:20}];
 h.setReply(value);await h.find();
 assert.match(h.container.innerHTML,/data-google-venue=/);assert.match(h.container.innerHTML,/motorway-osm/);assert.match(h.container.innerHTML,/restaurant-osm/);
 const descriptor={namespace:'motorway-osm',id:area.id,name:area.name,address:area.address,coordinates:area.coordinates};
 assert.equal(h.ui.acceptsGoogleVenue(descriptor),true);
 assert.equal(h.ui.acceptsGoogleVenue({...descriptor,address:'Guessed address'}),false);
 h.snapshot.selectedRouteId='changed-road';assert.equal(h.ui.acceptsGoogleVenue(descriptor),false);
 h.ui.sync();assert.doesNotMatch(h.container.innerHTML,/data-google-venue=/);
});
test('missing source address retains external search without an exact view',async context=>{
 const h=harness(context);await h.find();assert.doesNotMatch(h.container.innerHTML,/data-google-venue=/);assert.match(h.container.innerHTML,/google.com/);
});


test('conflicting nearby food identities cannot offer an exact view and cancellation revokes accepted identity',async context=>{
 const h=harness(context),value=reply(),area=value.candidates[0];area.address='12 TEST ONLY road';
 const food={...area,id:'osm-node-2',name:'TEST ONLY cafe',kind:'cafe',address:'14 TEST ONLY road',sourceUrl:'https://www.openstreetmap.org/node/2',proximityOnly:true,distanceToAreaMeters:20};
 area.nearbyFood=[food,{...food,address:'Conflicting TEST ONLY address'}];h.setReply(value);await h.find();
 assert.doesNotMatch(h.container.innerHTML,/restaurant-osm/);
 assert.equal(h.ui.acceptsGoogleVenue({namespace:'restaurant-osm',id:food.id,name:food.name,address:food.address,coordinates:food.coordinates}),false);
 const descriptor={namespace:'motorway-osm',id:area.id,name:area.name,address:area.address,coordinates:area.coordinates};
 assert.equal(h.ui.acceptsGoogleVenue(descriptor),true);h.ui.cancel();assert.equal(h.ui.acceptsGoogleVenue(descriptor),false);
});
test('expiry revokes a motorway exact view even before a redraw',async context=>{
 const h=harness(context),value=reply(),area=value.candidates[0];area.address='12 TEST ONLY road';h.setReply(value);await h.find();
 const descriptor={namespace:'motorway-osm',id:area.id,name:area.name,address:area.address,coordinates:area.coordinates};
 assert.equal(h.ui.acceptsGoogleVenue(descriptor),true);context.mock.timers.tick(1001);assert.equal(h.ui.acceptsGoogleVenue(descriptor),false);assert.doesNotMatch(h.container.innerHTML,/data-google-venue=/);
});


test('invalidation callback observes already-revoked identity',async context=>{
 const h=harness(context),value=reply(),area=value.candidates[0];area.address='12 TEST ONLY road';h.setReply(value);await h.find();
 const descriptor={namespace:'motorway-osm',id:area.id,name:area.name,address:area.address,coordinates:area.coordinates};let observed=[];
 h.setInvalidated(()=>observed.push(h.ui.acceptsGoogleVenue(descriptor)));h.ui.cancel();assert.deepEqual(observed,[false]);
});

test('typing revocation aborts held motorway discovery without review callbacks or accepting its late reply',async context=>{
 const h=harness(context);let release,callbacks=0;h.setInvalidated(()=>callbacks++);h.setHeld(new Promise(resolve=>release=resolve));h.click('data-motorway-find');const before=callbacks;h.ui.revokeContext();assert.equal(h.requests[0].options.signal.aborted,true);assert.equal(callbacks,before);assert.equal(h.container.hidden,true);release({ok:true,json:async()=>reply()});await new Promise(resolve=>setImmediate(resolve));assert.equal(callbacks,before);h.click('data-motorway-choose','osm-node-1');assert.equal(h.chosen.length,0);
});
