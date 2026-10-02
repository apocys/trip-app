import test from 'node:test';
import assert from 'node:assert/strict';
import {buildNavigationHandoffs,validNavigationPoint,GOOGLE_WAYPOINT_LIMIT,navigationShareText,NAVIGATION_SHARE_LIMIT} from '../public/navigation.mjs';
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

test('multi-part navigation share text includes all eight stops, all three URLs and ordered chunk endpoints',()=>{
 const stops=Array.from({length:8},(_,index)=>point(`Hotel ${index}`));
 const handoff=buildNavigationHandoffs({origin:start,destination:end,stops});
 assert.equal(handoff.google.length,3);
 const text=navigationShareText(handoff,'Part');
 for(const chunk of handoff.google)assert.ok(text.includes(chunk.url));
 assert.ok(text.includes('Part 1'));assert.ok(text.includes('Part 2'));assert.ok(text.includes('Part 3'));
 const rebuilt=[handoff.google[0].origin.label];for(const chunk of handoff.google)rebuilt.push(...chunk.stops.map(value=>value.label),chunk.destination.label);
 assert.deepEqual(rebuilt,['Paris',...stops.map(value=>value.label),'Lyon']);
 assert.ok(text.length<=NAVIGATION_SHARE_LIMIT);
 assert.throws(()=>navigationShareText(buildNavigationHandoffs({origin:point('é'.repeat(240)),destination:point('é'.repeat(240)),stops:Array.from({length:32},()=>point('é'.repeat(240)))})),RangeError);
});

test('web and native sharing retain full multi-part itinerary text with line breaks and bounded control cleanup',async()=>{
 const handoff=buildNavigationHandoffs({origin:start,destination:end,stops:Array.from({length:8},(_,index)=>point(`Hotel ${index}`))});
 const text=navigationShareText(handoff),url=handoff.google[0].url;let webData,nativeData;
 const web=harness({navigator:{canShare:data=>data.text===text,share:async data=>{webData=data;}}});
 assert.equal((await web.controller.share({title:'Trip',text,url,copyText:text})).status,'shared');assert.equal(webData.text,text);assert.equal(webData.url,url);
 const native=harness({native:{supports:['share'],share:async data=>{nativeData=data;return {shared:true};}}});
 assert.equal((await native.controller.share({title:'Trip',text:`${text}\r\nEnd\u0000\u202e`,url,copyText:text})).status,'shared');assert.equal(nativeData.text,`${text}\nEnd`);
 const longText=`Part 1\n${'a'.repeat(5000)}\nPart 2\nhttps://www.google.com/maps/?api=1`;await native.controller.share({text:longText,url,copyText:longText});assert.equal(nativeData.text,longText);
 const bounded=harness({navigator:{share:async data=>{webData=data;}}});await bounded.controller.share({text:'a'.repeat(13000),url});assert.equal(webData.text.length,12000);
});

test('unsupported sharing copies every trip part while failed share requires a fresh explicit copy action',async()=>{
 const handoff=buildNavigationHandoffs({origin:start,destination:end,stops:Array.from({length:8},(_,index)=>point(`Hotel ${index}`))});
 const text=navigationShareText(handoff),url=handoff.google[0].url;let copied=null,copies=0;
 const clipboard={writeText:async value=>{copied=value;copies++;}};
 const fallback=harness({navigator:{clipboard}});assert.equal((await fallback.controller.share({title:'Trip',text,url,copyText:text})).status,'copied');assert.equal(copied,text);
 const failure=harness({navigator:{clipboard,share:async()=>{throw new Error('Share target failed');}}});const result=await failure.controller.share({text,url,copyText:text});
 assert.equal(result.status,'failed');assert.equal(result.copyText,text);assert.equal(copies,1);
 assert.equal((await failure.controller.copy(result.copyText)).status,'copied');assert.equal(copied,text);assert.equal(copies,2);
 const native=harness({navigator:{clipboard},native:{supports:['share'],share:async()=>{throw new Error('Native sheet failed');}}});
 const nativeFailure=await native.controller.share({text,url,copyText:text});assert.equal(nativeFailure.copyText,text);assert.equal(copies,2);
 const deniedClipboard=harness({navigator:{clipboard:{writeText:async()=>{throw new Error('Clipboard permission denied');}}}});const deniedCopy=await deniedClipboard.controller.share({text,url,copyText:text});assert.equal(deniedCopy.status,'failed');assert.equal(deniedCopy.copyText,text);
 const unavailable=harness();const unsupported=await unavailable.controller.share({text,url,copyText:text});assert.equal(unsupported.status,'unsupported');assert.equal(unsupported.copyText,text);
});

test('multi-part share dismissal remains cancellation and does not copy or emit failure feedback',async()=>{
 let copies=0;const clipboard={writeText:async()=>{copies++;}};const text='Part 1\nhttps://www.google.com/maps/\n\nPart 2\nhttps://www.google.com/maps/?api=1';
 const web=harness({navigator:{clipboard,share:async()=>{const error=new Error('closed');error.name='AbortError';throw error;}}});
 assert.deepEqual(await web.controller.share({text,url:'https://www.google.com/maps/',copyText:text}),{status:'cancelled'});assert.equal(copies,0);assert.deepEqual(web.messages,[]);
 const native=harness({navigator:{clipboard},native:{supports:['share'],share:async()=>({shared:false})}});
 assert.deepEqual(await native.controller.share({text,url:'https://www.google.com/maps/',copyText:text}),{status:'cancelled'});assert.equal(copies,0);assert.deepEqual(native.messages,[]);
});

test('Organic Maps per-leg universal links preserve all stops and the native ordered query contract',()=>{
 const stops=[point('Hotel & café',[3,47]),point('Charging break',[4,46])];
 const handoff=buildNavigationHandoffs({origin:start,destination:end,stops});
 const pairs=handoff.legs.map(leg=>{const app=new URL(leg.organicAppUrl);assert.equal(app.protocol,'om:');assert.equal(app.hostname,'route');assert.equal(app.pathname,'');const url=new URL(leg.organicUrl);assert.equal(app.search,url.search);assert.equal(url.origin,'https://omaps.app');assert.equal(url.pathname,'/route');assert.deepEqual([...url.searchParams.keys()],['sll','saddr','dll','daddr','type']);assert.equal(url.searchParams.get('type'),'vehicle');assert.equal(url.searchParams.get('saddr'),leg.origin.label);assert.equal(url.searchParams.get('daddr'),leg.destination.label);return [url.searchParams.get('sll'),url.searchParams.get('dll')];});
 assert.deepEqual(pairs,[['48.85,2.35','47,3'],['47,3','46,4'],['46,4','45.75,4.83']]);
});
test('Organic Maps unavailable coordinate legs never discard other navigation providers or invent a location',()=>{
 const handoff=buildNavigationHandoffs({origin:start,destination:end,stops:[point('Unresolved hotel address'),point('Confirmed charger',[4,46])]});
 assert.deepEqual(handoff.legs.map(leg=>Boolean(leg.organicUrl)),[false,false,true]);assert.equal(handoff.legs.length,3);assert.equal(handoff.google.length,1);
 assert.ok(handoff.legs.every(leg=>leg.wazeUrl&&leg.appleUrl));
});
test('Organic Maps labels cannot inject callbacks and oversized names fail only that handoff',()=>{
 const handoff=buildNavigationHandoffs({origin:point('Hotel &callback=evil://x',[2,48]),destination:point('Café #2?x=y',[3,47])});
 const url=new URL(handoff.legs[0].organicUrl);assert.equal(url.searchParams.get('saddr'),'Hotel &callback=evil://x');assert.equal(url.searchParams.get('daddr'),'Café #2?x=y');assert.equal(url.searchParams.has('callback'),false);assert.equal(url.hash,'');
 // Existing app exports fit while the two extra encoded labels exceed Organic Maps' shared URL bound.
 const long=buildNavigationHandoffs({origin:point('é'.repeat(240),[2,48]),destination:point('é'.repeat(240),[3,47])});
 assert.equal(long.legs[0].organicUrl,null);assert.equal(long.legs[0].organicAppUrl,null);assert.ok(long.google[0].url);assert.ok(long.legs[0].wazeUrl);
});

test('a native bridge arriving after controller creation is used only on a subsequent explicit action',async()=>{
 const previous=globalThis.MilorouteNative;delete globalThis.MilorouteNative;
 const messages=[];let calls=0;const controller=createMobileController({t:key=>key,onFeedback:key=>messages.push(key)});
 try{
  globalThis.MilorouteNative={supports:['share'],share:async()=>{calls++;return {presented:true,shared:false};}};
  assert.equal(calls,0);
  assert.deepEqual(await controller.share({url:'https://www.google.com/maps/'}),{status:'presented'});
  assert.equal(calls,1);assert.deepEqual(messages,['sharePresented']);
  delete globalThis.MilorouteNative;
  assert.equal((await controller.scheduleLocalNotification({title:'Trip'})).status,'unsupported');
 }finally{controller.destroy();if(previous===undefined)delete globalThis.MilorouteNative;else globalThis.MilorouteNative=previous;}
});
test('an Android sharing chooser reports presentation without claiming transmission or copying',async()=>{
 let copies=0;const h=harness({native:{supports:['share'],share:async()=>({presented:true,shared:false})},navigator:{clipboard:{writeText:async()=>{copies++;}}}});
 assert.deepEqual(await h.controller.share({url:'https://www.google.com/maps/'}),{status:'presented'});
 assert.deepEqual(h.messages,['sharePresented']);assert.equal(copies,0);
 const invalid=harness({native:{supports:['share'],share:async()=>({})}});
 assert.equal((await invalid.controller.share({url:'https://www.google.com/maps/'})).status,'failed');assert.deepEqual(invalid.messages,['shareFailed']);
});

test('native notification permission denial remains actionable with localized Android messages',async()=>{
 const h=harness({native:{supports:['notifications'],notify:async()=>{const error=new Error('Notifications désactivées');error.code='denied';throw error;}}});
 assert.equal((await h.controller.scheduleLocalNotification({title:'Trip',body:'Maps',delaySeconds:60})).status,'denied');assert.deepEqual(h.messages,['notificationsDenied']);
});

test('native reminder clearing is explicit, scoped and available after controller recreation',async()=>{
 let calls=0;const native={supports:['notifications'],notify:async()=>({scheduled:true}),cancelReminder:async()=>{calls++;return {cleared:true,id:'miloroute.trip-reminder'};}};
 const first=harness({native});assert.equal(calls,0);assert.equal(first.controller.canClearReminder(),true);assert.equal(first.controller.canScheduleReminder(),true);
 first.controller.destroy();const reopened=harness({native});assert.equal(calls,0);
 assert.deepEqual(await reopened.controller.clearLocalReminder(),{status:'cleared',id:'miloroute.trip-reminder'});assert.equal(calls,1);assert.equal(reopened.messages.at(-1),'reminderCleared');
 assert.equal(reopened.data.has('miloroute.reminder'),false);
});
test('reminder actions serialize scheduling and clearing without misreporting unknown native results',async()=>{
 let release,clears=0;const h=harness({native:{supports:['notifications'],notify:()=>new Promise(resolve=>{release=resolve;}),cancelReminder:async()=>{clears++;return {cleared:false,id:'miloroute.trip-reminder'};}}});
 const pending=h.controller.scheduleLocalNotification({title:'Trip',body:'A reminder',delaySeconds:60});
 assert.equal((await h.controller.clearLocalReminder()).status,'busy');assert.equal(clears,0);
 release({scheduled:true,id:'miloroute.trip-reminder'});assert.equal((await pending).status,'scheduled');
 assert.equal((await h.controller.clearLocalReminder()).status,'failed');assert.equal(h.messages.at(-1),'reminderClearFailed');
 h.environment.native.cancelReminder=async()=>({cleared:true,id:'some-other-app'});assert.equal((await h.controller.clearLocalReminder()).status,'failed');
});
test('browser and older native shells do not pretend to cancel a scheduled native reminder',async()=>{
 for(const native of [null,{supports:['notifications'],notify:async()=>({scheduled:true})},{supports:[],cancelReminder:async()=>({cleared:true,id:'miloroute.trip-reminder'})}]){
  const h=harness({native});assert.equal(h.controller.canClearReminder(),false);assert.equal((await h.controller.clearLocalReminder()).status,'unsupported');
 }
 const h=harness({native:{supports:['notifications'],cancelReminder:async()=>{throw new Error('Native failed');}}});assert.equal((await h.controller.clearLocalReminder()).status,'failed');
 h.controller.destroy();assert.equal((await h.controller.clearLocalReminder()).status,'cancelled');
});

test('Android consent time cannot exhaust acquisition before a valid fix arrives',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});let resolveFix,cancelled=0;
 const h=harness({native:{platform:'android',supports:['location'],getLocation:()=>new Promise(resolve=>{resolveFix=resolve;}),cancelLocation:async()=>{cancelled++;}}});
 const pending=h.controller.locate();context.mock.timers.tick(25000);assert.equal(h.busy.at(-1),true);assert.equal(cancelled,0);
 resolveFix({longitude:2.35,latitude:48.85,accuracy:10});assert.equal((await pending).status,'ready');assert.equal(h.locations.length,1);h.controller.destroy();
});
test('a valid GPS fix survives a hanging optional address lookup with its selectable pin',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});let finishLookup,signal;const h=harness({navigator:{geolocation:{getCurrentPosition:success=>success({coords:{longitude:2.35,latitude:48.85,accuracy:12}})}}});
 const controller=createMobileController({environment:h.environment,reverseGeocode:(_point,options)=>{signal=options.signal;return new Promise(resolve=>{finishLookup=resolve;});},onLocation:(target,point)=>h.locations.push({target,point}),t:key=>key,onBusy:busy=>h.busy.push(busy)});
 const pending=controller.locate();context.mock.timers.tick(3000);await Promise.resolve();await Promise.resolve();assert.equal(h.locations.length,1);const result=await pending;assert.equal(result.status,'ready');assert.equal(result.point.label,'currentLocation');assert.deepEqual(result.point.coordinates,[2.35,48.85]);assert.equal(signal.aborted,true);assert.equal(h.busy.at(-1),false);
 finishLookup({label:'Too late street'});await Promise.resolve();assert.equal(h.locations.length,1);controller.destroy();
});
test('system location disabled is distinct from denied permission and generic signal failure',async()=>{
 const h=harness({native:{platform:'android',supports:['location'],getLocation:async()=>{throw Object.assign(new Error('Location is off'),{code:'disabled'});}}});assert.equal((await h.controller.locate()).status,'disabled');assert.equal(h.messages.at(-1),'gpsDisabled');assert.equal(h.busy.at(-1),false);h.controller.destroy();
});

test('Android outer deadline cancels the native listener and rejects late fixes exactly once',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});let resolveFix,cancelled=0;const h=harness({native:{platform:'android',supports:['location'],getLocation:()=>new Promise(resolve=>{resolveFix=resolve;}),cancelLocation:async()=>{cancelled++;}}});
 const pending=h.controller.locate();context.mock.timers.tick(69999);assert.equal(cancelled,0);context.mock.timers.tick(1);assert.equal((await pending).status,'timeout');assert.equal(cancelled,1);resolveFix({longitude:2.35,latitude:48.85,accuracy:10});await Promise.resolve();assert.equal(h.locations.length,0);h.controller.destroy();assert.equal(cancelled,1);
});
test('cancelling a hanging GPS address lookup aborts it and resolves without a late selection',async()=>{
 let signal;const h=harness({navigator:{geolocation:{getCurrentPosition:success=>success({coords:{longitude:2.35,latitude:48.85,accuracy:12}})}}});const controller=createMobileController({environment:h.environment,reverseGeocode:(_point,options)=>{signal=options.signal;return new Promise(()=>{});},onLocation:(target,point)=>h.locations.push(point)});
 const pending=controller.locate();controller.cancelLocation();assert.equal((await pending).status,'cancelled');assert.equal(signal.aborted,true);assert.equal(h.locations.length,0);controller.destroy();
});

test('localized native consent cancellation stays quiet and restores location controls',async()=>{
 const h=harness({native:{platform:'android',supports:['location'],getLocation:async()=>{throw Object.assign(new Error('Action annulée'),{code:'cancelled'});}}});assert.equal((await h.controller.locate()).status,'cancelled');assert.equal(h.messages.at(-1),'gpsFinding');assert.equal(h.busy.at(-1),false);assert.equal(h.locations.length,0);h.controller.destroy();
});
