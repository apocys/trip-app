import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../native/android/app/src/main/assets/bridge.js',import.meta.url),'utf8');
function harness(){
 const listeners=new Map(),events=[],sent=[],timers=new Map();let timerId=0;
 const window={location:{origin:'https://trips.example.test'},confirm:()=>true,addEventListener:(name,fn)=>listeners.set(name,fn),dispatchEvent:event=>events.push(event.type)};window.top=window;
 const navigator={userActivation:{isActive:false}};
 vm.runInNewContext(source,{window,navigator,Event:class{constructor(type){this.type=type;}},setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id)});
 const makePort=()=>({closed:false,start(){},close(){this.closed=true;},postMessage(value){sent.push(JSON.parse(value));},onmessage:null});
 const connect=(port=makePort())=>{listeners.get('message')({data:JSON.stringify({type:'miloroute-native-channel',origin:window.location.origin}),origin:'',ports:[port]});return port;};
 return {window,navigator,events,sent,timers,listeners,makePort,connect};
}
test('Android bridge accepts the platform string handshake and announces readiness only after acknowledgement',async()=>{
 const h=harness();assert.equal(h.sent.length,0);assert.deepEqual(h.events,[]);
 await assert.rejects(h.window.MilorouteNative.getLocation(),/not ready/);
 const port=h.connect();assert.deepEqual(h.sent,[{action:'ready'}]);assert.equal(h.events.length,0);
 port.onmessage({data:'{"ready":true}'});assert.deepEqual(h.events,['miloroute-native-ready']);
 assert.equal(Object.isFrozen(h.window.MilorouteNative),true);assert.equal(h.window.MilorouteNative.platform,'android');
 assert.equal(h.window.MilorouteNative.supports.includes('locationWatch'),false);
 for(const call of [()=>h.window.MilorouteNative.getLocation(),()=>h.window.MilorouteNative.share({}),()=>h.window.MilorouteNative.notify({}),()=>h.window.MilorouteNative.haptic(),()=>h.window.MilorouteNative.openExternal({})])await assert.rejects(call(),/button/);
 assert.equal(h.sent.length,1);assert.equal(h.timers.size,0);
});
test('Android bridge preserves native results, rejects foreign channels and cancels pending replies when revoked',async()=>{
 const h=harness(),foreign=h.makePort();h.listeners.get('message')({data:JSON.stringify({type:'miloroute-native-channel',origin:h.window.location.origin}),origin:'https://foreign.example',ports:[foreign]});assert.equal(h.sent.length,0);
 const port=h.connect();port.onmessage({data:'{"ready":true}'});h.navigator.userActivation.isActive=true;
 const shared=h.window.MilorouteNative.share({text:'Part 1\nPart 2'});assert.equal(h.sent.at(-1).text,'Part 1\nPart 2');
 port.onmessage({data:JSON.stringify({id:h.sent.at(-1).id,result:{presented:true,shared:false}})});assert.equal((await shared).presented,true);assert.equal(h.timers.size,0);
 const gps=h.window.MilorouteNative.getLocation();h.window.__milorouteNativeRevoke();await assert.rejects(gps,error=>error.code==='cancelled');assert.equal(port.closed,true);assert.equal(h.timers.size,0);
 await assert.rejects(h.window.MilorouteNative.getLocation(),/not ready/);
 const resumed=h.connect();resumed.onmessage({data:'{"ready":true}'});h.navigator.userActivation.isActive=false;
 const cancelled=h.window.MilorouteNative.cancelLocation();assert.equal(h.sent.at(-1).action,'cancelLocation');resumed.onmessage({data:JSON.stringify({id:h.sent.at(-1).id,result:{cancelled:true}})});assert.equal((await cancelled).cancelled,true);
});

test('Android permission suspension preserves one pending reply while refusing new actions until resumed',async()=>{
 const h=harness(),port=h.connect();port.onmessage({data:'{"ready":true}'});h.navigator.userActivation.isActive=true;
 const gps=h.window.MilorouteNative.getLocation();const id=h.sent.at(-1).id;
 h.window.__milorouteNativeSuspend();assert.equal(h.timers.size,1);assert.equal(port.closed,false);
 await assert.rejects(h.window.MilorouteNative.share({text:'Trip'}),/not ready/);assert.equal(h.sent.at(-1).id,id);
 port.onmessage({data:'{"ready":true}'});port.onmessage({data:JSON.stringify({id,result:{latitude:48.8584,longitude:2.2945,accuracy:4}})});
 assert.equal((await gps).accuracy,4);assert.equal(h.timers.size,0);
});

test('Android reminder clearing requires a fresh action and retains exact native outcome',async()=>{
 const h=harness(),port=h.connect();port.onmessage({data:'{"ready":true}'});
 await assert.rejects(h.window.MilorouteNative.cancelReminder(),/button/);assert.equal(h.sent.length,1);
 h.navigator.userActivation.isActive=true;const pending=h.window.MilorouteNative.cancelReminder();assert.equal(h.sent.at(-1).action,'cancelReminder');
 port.onmessage({data:JSON.stringify({id:h.sent.at(-1).id,result:{cleared:true,id:'miloroute.trip-reminder'}})});assert.equal((await pending).id,'miloroute.trip-reminder');
 h.window.__milorouteNativeSuspend();await assert.rejects(h.window.MilorouteNative.cancelReminder(),/not ready/);
 h.window.__milorouteNativeRevoke();await assert.rejects(h.window.MilorouteNative.cancelReminder(),/not ready/);assert.equal(h.timers.size,0);
});
