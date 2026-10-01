import test from 'node:test';
import assert from 'node:assert/strict';
import {buildNavigationHandoffs,validNavigationPoint,GOOGLE_WAYPOINT_LIMIT} from '../public/navigation.mjs';
import {createMobileController} from '../public/mobile.mjs';
const point=(label,coordinates)=>({label,...(coordinates?{coordinates}:{})});
const start=point('Paris',[2.35,48.85]),end=point('Lyon',[4.83,45.75]);

test('navigation sends precise internal points to trusted map apps without exporting route geometry',()=>{
 const handoff=buildNavigationHandoffs({origin:start,destination:end,stops:[point('Hotel & restaurant',[3,47])]});
 assert.equal(handoff.recalculated,true);assert.equal(handoff.google.length,1);assert.equal(handoff.legs.length,2);
 const google=new URL(handoff.google[0].url);assert.equal(google.origin,'https://www.google.com');assert.equal(google.searchParams.get('api'),'1');assert.equal(google.searchParams.get('origin'),'48.85,2.35');assert.equal(google.searchParams.get('waypoints'),'47,3');
 assert.equal(new URL(handoff.legs[1].appleUrl).searchParams.get('daddr'),'45.75,4.83');
 const waze=new URL(handoff.legs[1].wazeUrl);assert.equal(waze.origin,'https://waze.com');assert.equal(waze.searchParams.get('ll'),'45.75,4.83');assert.equal(waze.searchParams.has('origin'),false);
});
test('Google chunks preserve every stop in order at the conservative mobile limit',()=>{
 const stops=Array.from({length:9},(_,i)=>point(`Stop ${i}`));
 const handoff=buildNavigationHandoffs({origin:start,destination:end,stops});
 assert.equal(GOOGLE_WAYPOINT_LIMIT,3);assert.equal(handoff.google.length,3);assert.equal(handoff.legs.length,10);
 const rebuilt=[handoff.google[0].origin.label];
 for(const chunk of handoff.google){assert.ok(chunk.stops.length<=3);rebuilt.push(...chunk.stops.map(p=>p.label),chunk.destination.label);}
 assert.deepEqual(rebuilt,['Paris',...stops.map(p=>p.label),'Lyon']);
 for(let i=1;i<handoff.google.length;i++)assert.deepEqual(handoff.google[i].origin,handoff.google[i-1].destination);
});
test('address text cannot inject URL parameters, delimiters, unbounded lists, or invalid points',()=>{
 const handoff=buildNavigationHandoffs({origin:point('Rue du Quai &avoid=tolls'),destination:point('Hôtel #1?x=y')});
 const url=new URL(handoff.google[0].url);assert.equal(url.searchParams.get('origin'),'Rue du Quai &avoid=tolls');assert.equal(url.searchParams.has('avoid'),false);assert.equal(url.hash,'');
 for(const invalid of [point(''),point('Stop|Hidden stop'),point('Bad\npoint'),point('Place',[2,91]),point('Place',[NaN,45]),point('Place',['2',45])])assert.equal(validNavigationPoint(invalid),false);
 assert.throws(()=>buildNavigationHandoffs({origin:start,destination:end,stops:Array(33).fill(start)}),RangeError);
 assert.throws(()=>buildNavigationHandoffs({origin:point('é'.repeat(240)),destination:point('é'.repeat(240)),stops:Array(3).fill(point('é'.repeat(240)))}),RangeError);
});

function harness(overrides={}) {
 const data=new Map(),messages=[],changes=[],locations=[],busy=[];
 const environment={navigator:{},secure:true,storage:{getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)},notification:null,now:()=>Date.parse('2026-10-01T12:00:00Z'),id:(()=>{let id=0;return()=>String(++id);})(),...overrides};
 const controller=createMobileController({environment,t:key=>key,onFeedback:value=>messages.push(value),onNotifications:value=>changes.push(value),onLocation:(target,p)=>locations.push({target,point:p}),onBusy:value=>busy.push(value)});
 return {controller,environment,messages,changes,locations,busy,data};
}
test('constructing mobile capabilities never asks permission and cancellation discards a late GPS fix',async()=>{
 let called=0,success;const h=harness({navigator:{geolocation:{getCurrentPosition:callback=>{called++;success=callback;}}}});
 assert.equal(called,0);const pending=h.controller.locate();assert.equal(called,1);h.controller.cancelLocation();assert.equal((await pending).status,'cancelled');
 success({coords:{longitude:2,latitude:48,accuracy:10}});await Promise.resolve();assert.equal(h.locations.length,0);assert.equal(h.busy.at(-1),false);
});
test('GPS permission failure is actionable and approximate coordinates are never reverse-geocoded into a precise address',async()=>{
 const denied=harness({navigator:{geolocation:{getCurrentPosition:(success,error)=>error({code:1})}}});assert.equal((await denied.controller.locate()).status,'denied');assert.equal(denied.messages.at(-1),'gpsDenied');
 let reverseCalls=0,received;const controller=createMobileController({environment:{...harness().environment,navigator:{geolocation:{getCurrentPosition:success=>success({coords:{longitude:2.35,latitude:48.85,accuracy:900}})}}},reverseGeocode:async()=>{reverseCalls++;return {label:'Street'};},onLocation:(target,p)=>{received=p;},t:key=>key});
 const result=await controller.locate();assert.equal(result.status,'ready');assert.equal(reverseCalls,0);assert.equal(received.approximate,true);assert.equal(received.label,'currentLocation');assert.deepEqual(received.coordinates,[2.35,48.85]);controller.destroy();
});
test('GPS address resolution keeps device coordinates, handles lookup failure, and suppresses cancelled async lookup',async()=>{
 let finishLookup;const h=harness({navigator:{geolocation:{getCurrentPosition:success=>success({coords:{longitude:2.35,latitude:48.85,accuracy:12}})}}});
 const controller=createMobileController({environment:h.environment,reverseGeocode:()=>new Promise(resolve=>{finishLookup=resolve;}),onLocation:(target,p)=>h.locations.push(p)});
 const pending=controller.locate();controller.cancelLocation();finishLookup({label:'Late address'});assert.equal((await pending).status,'cancelled');await Promise.resolve();assert.equal(h.locations.length,0);
 const fallback=createMobileController({environment:h.environment,reverseGeocode:async()=>{throw new Error('offline');},t:key=>key});const result=await fallback.locate();assert.equal(result.point.label,'currentLocation');assert.deepEqual(result.point.coordinates,[2.35,48.85]);fallback.destroy();controller.destroy();
});
test('sharing preserves cancellation and rejects unsafe URLs; unsupported share copies on explicit action',async()=>{
 let copied;const h=harness({navigator:{clipboard:{writeText:async text=>{copied=text;}}}});assert.equal((await h.controller.share({url:'https://www.google.com/maps/'})).status,'copied');assert.equal(copied,'https://www.google.com/maps/');
 for(const url of ['javascript:alert(1)','https://user:secret@example.com','http://example.com'])assert.equal((await h.controller.share({url})).status,'invalid');
 const cancelled=harness({navigator:{share:async()=>{const error=new Error('closed');error.name='AbortError';throw error;}}});assert.equal((await cancelled.controller.share({url:'https://www.google.com/maps/'})).status,'cancelled');assert.equal(cancelled.messages.length,0);
});
test('notification tray is bounded and persistent without requesting system permission',async()=>{
 let asked=0,shown=0;const h=harness({notification:{permission:'default',requestPermission:async()=>{asked++;return 'granted';}},navigator:{serviceWorker:{getRegistration:async()=>({showNotification:async()=>{shown++;}})}}});
 for(let i=0;i<30;i++)h.controller.notify({title:`Alert ${i}`,body:'message',kind:'warning'});assert.equal(h.controller.listNotifications().length,24);assert.equal(asked,0);assert.equal((await h.controller.showSystemNotification({title:'Trip'})).status,'unsupported');assert.equal(shown,0);
 h.controller.markRead();assert.ok(h.controller.listNotifications().every(item=>item.read));
 const restored=createMobileController({environment:h.environment});assert.equal(restored.listNotifications().length,24);restored.clearNotifications();assert.equal(h.data.size,0);
 assert.equal((await h.controller.requestSystemNotifications()).status,'granted');assert.equal(asked,1);
});
test('device alerts use only an existing service worker and granted permission',async()=>{
 let requested=0,sent;const h=harness({notification:{permission:'granted',requestPermission:()=>{requested++;}},navigator:{serviceWorker:{getRegistration:async()=>({showNotification:async(title,options)=>{sent={title,options};}})}}});
 assert.equal((await h.controller.showSystemNotification({title:'Route ready',body:'Open maps'})).status,'shown');assert.equal(requested,0);assert.equal(sent.options.data.url,'/');
 const denied=harness({notification:{permission:'denied',requestPermission:()=>{throw new Error('must not ask');}},navigator:{serviceWorker:{}}});assert.equal((await denied.controller.requestSystemNotifications()).status,'denied');
});
test('native bridge is preferred only on explicit actions and scheduling is a separate user action',async()=>{
 let gps=0,shared=0,alerts=0,haptics=0;
 const h=harness({native:{supports:['location','share','notifications','haptics'],getLocation:async()=>{gps++;return {latitude:48.85,longitude:2.35,accuracy:10,timestamp:Date.now()};},share:async()=>{shared++;return {shared:true};},notify:async()=>{alerts++;return {scheduled:true,id:'native-id'};},haptic:async()=>{haptics++;return {performed:true};}}});
 assert.equal(gps+shared+alerts+haptics,0);assert.equal((await h.controller.locate()).status,'ready');assert.equal(gps,1);
 assert.equal((await h.controller.share({url:'https://www.google.com/maps/'})).status,'shared');assert.equal(shared,1);
 assert.equal((await h.controller.showSystemNotification({title:'Trip'})).status,'unsupported');assert.equal(alerts,0);
 assert.equal((await h.controller.requestSystemNotifications()).status,'requires-schedule');assert.equal(alerts,0);
 assert.equal((await h.controller.scheduleLocalNotification({title:'Trip',delaySeconds:1})).status,'invalid');assert.equal(alerts,0);
 assert.equal((await h.controller.scheduleLocalNotification({title:'Trip',delaySeconds:60})).status,'scheduled');assert.equal(alerts,1);
 assert.equal(h.controller.vibrate(),true);await Promise.resolve();assert.equal(haptics,1);
});
test('native cancellation is posted before an immediate retry without waiting for its acknowledgement',async()=>{
 const calls=[],requests=[];let active=null,cancelReply;
 const h=harness({native:{supports:['location'],getLocation:()=>{
   calls.push('get');if(active)return Promise.reject(new Error('Location request already active'));
   return new Promise((resolve,reject)=>{active={resolve,reject};requests.push(active);});
 },cancelLocation:()=>{calls.push('cancel');active?.reject(new Error('Location request cancelled'));active=null;return new Promise(resolve=>{cancelReply=resolve;});}}});
 h.controller.cancelLocation();assert.deepEqual(calls,[]);
 const old=h.controller.locate(),retry=h.controller.locate('destination');
 assert.deepEqual(calls,['get','cancel','get']);assert.equal((await old).status,'cancelled');
 // The previous rejection must not clear the second request's pending token.
 await Promise.resolve();h.controller.cancelLocation();assert.deepEqual(calls,['get','cancel','get','cancel']);assert.equal((await retry).status,'cancelled');
 const successful=h.controller.locate('destination');requests.at(-1).resolve({longitude:4.83,latitude:45.75,accuracy:10});active=null;
 assert.equal((await successful).status,'ready');assert.equal(h.locations.length,1);assert.equal(h.locations[0].target,'destination');
 cancelReply({cancelled:true});h.controller.cancelLocation();h.controller.destroy();assert.deepEqual(calls,['get','cancel','get','cancel','get']);
});
test('disposing an active native request stops it, while cancelling address lookup sends no redundant native cancellation',async()=>{
 let cancellations=0,resolveFix,resolveAddress;
 const h=harness({native:{supports:['location'],getLocation:()=>new Promise(resolve=>{resolveFix=resolve;}),cancelLocation:async()=>{cancellations++;return {cancelled:true};}}});
 const active=h.controller.locate();h.controller.destroy();assert.equal(cancellations,1);assert.equal((await active).status,'cancelled');resolveFix({longitude:2.35,latitude:48.85,accuracy:10});await Promise.resolve();assert.equal(h.locations.length,0);
 const lookup=createMobileController({environment:h.environment,reverseGeocode:()=>new Promise(resolve=>{resolveAddress=resolve;})});
 const pending=lookup.locate();resolveFix({longitude:2.35,latitude:48.85,accuracy:10});await Promise.resolve();lookup.cancelLocation();assert.equal(cancellations,1);assert.equal((await pending).status,'cancelled');resolveAddress({label:'Late street'});lookup.destroy();
});
test('the total location deadline stops a still-pending native manager without another gesture',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});
 let cancellations=0;
 const h=harness({native:{supports:['location'],getLocation:()=>new Promise(()=>{}),cancelLocation:async()=>{cancellations++;return {cancelled:true};}}});
 const pending=h.controller.locate();context.mock.timers.tick(20000);
 assert.equal((await pending).status,'timeout');assert.equal(cancellations,1);assert.equal(h.busy.at(-1),false);
 h.controller.cancelLocation();h.controller.destroy();assert.equal(cancellations,1);
});
