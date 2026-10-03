import test from 'node:test';
import assert from 'node:assert/strict';
import {observeAppUpdates} from '../public/app-updates.mjs';
class Events{
 listeners=new Map();
 addEventListener(name,listener){const rows=this.listeners.get(name)??new Set();rows.add(listener);this.listeners.set(name,rows);}
 removeEventListener(name,listener){this.listeners.get(name)?.delete(listener);}
 emit(name,properties={}){for(const listener of [...this.listeners.get(name)??[]])listener({type:name,target:this,...properties});}
 get count(){return [...this.listeners.values()].reduce((sum,rows)=>sum+rows.size,0);}
}
const worker=(state='installing')=>Object.assign(new Events(),{state});
function fixture({active=true,controller=true}={}){const registration=Object.assign(new Events(),{active:active?worker('activated'):null,installing:null,waiting:null}),serviceWorker=Object.assign(new Events(),{controller:controller?registration.active:null}),changes=[];return {registration,serviceWorker,changes,observe:()=>observeAppUpdates(registration,{serviceWorker,onChange:value=>changes.push(value)})};}
test('an already waiting update is reported once without changing workers or existing trip data',()=>{
 const f=fixture(),waiting=worker('installed'),trip={stops:['My hotel'],address:'Lyon'};f.registration.waiting=waiting;let forbidden=0;waiting.postMessage=()=>forbidden++;f.registration.update=()=>forbidden++;f.serviceWorker.register=()=>forbidden++;
 const observer=f.observe();assert.equal(observer.pending,true);assert.deepEqual(f.changes,[{pending:true}]);assert.ok(Object.isFrozen(f.changes[0]));f.registration.emit('updatefound');waiting.emit('statechange');f.serviceWorker.emit('controllerchange');assert.deepEqual(f.changes,[{pending:true}]);assert.equal(f.registration.waiting,waiting);assert.deepEqual(trip,{stops:['My hotel'],address:'Lyon'});assert.equal(forbidden,0);observer.destroy();
});
test('installing update becomes pending on installed, repeated events are idempotent, and controller activation clears it',()=>{
 const f=fixture(),observer=f.observe(),installing=worker();f.registration.installing=installing;f.registration.emit('updatefound');assert.equal(observer.pending,false);assert.deepEqual(f.changes,[]);assert.equal(installing.count,1);
 installing.state='installed';f.registration.installing=null;f.registration.waiting=installing;installing.emit('statechange');installing.emit('statechange');f.registration.emit('updatefound');assert.equal(observer.pending,true);assert.deepEqual(f.changes,[{pending:true}]);f.serviceWorker.controller=installing;f.registration.active=installing;f.registration.waiting=null;f.serviceWorker.emit('controllerchange');f.serviceWorker.emit('controllerchange');assert.equal(observer.pending,false);assert.deepEqual(f.changes,[{pending:true},{pending:false}]);observer.destroy();
});
test('first installation and its controllerchange never report a pending update',()=>{
 const f=fixture({active:false,controller:false}),installing=worker();f.registration.installing=installing;const observer=f.observe();installing.state='installed';f.registration.waiting=installing;installing.emit('statechange');assert.equal(observer.pending,false);installing.state='activated';f.registration.active=installing;f.registration.waiting=null;f.serviceWorker.controller=installing;installing.emit('statechange');f.serviceWorker.emit('controllerchange');assert.deepEqual(f.changes,[]);assert.equal(observer.pending,false);observer.destroy();
});
test('an uncontrolled tab can observe an update to an existing active registration',()=>{
 const f=fixture({controller:false}),installing=worker();f.registration.installing=installing;const observer=f.observe();installing.state='installed';f.registration.waiting=installing;installing.emit('statechange');assert.deepEqual(f.changes,[{pending:true}]);observer.destroy();
});
test('missing registration, absent service worker support and malformed dependencies are inert',()=>{
 for(const registration of [null,undefined,{},false]){let calls=0;const observer=observeAppUpdates(registration,{serviceWorker:null,onChange:()=>calls++});assert.equal(observer.pending,false);observer.destroy();observer.destroy();assert.equal(calls,0);}
 const f=fixture();f.registration.waiting=worker('installed');const observer=observeAppUpdates(f.registration,{serviceWorker:null,onChange:()=>{throw Error('unsupported notification');}});assert.equal(observer.pending,false);observer.destroy();
});
test('cleanup detaches registration, every tracked worker and controller events and prevents later callbacks',()=>{
 const f=fixture(),first=worker(),second=worker();f.registration.installing=first;const observer=f.observe();f.registration.installing=second;f.registration.emit('updatefound');assert.ok(f.registration.count>0);assert.ok(f.serviceWorker.count>0);assert.equal(first.count,1);assert.equal(second.count,1);observer.destroy();observer.destroy();assert.equal(f.registration.count,0);assert.equal(f.serviceWorker.count,0);assert.equal(first.count,0);assert.equal(second.count,0);f.registration.waiting=second;second.state='installed';second.emit('statechange');f.registration.emit('updatefound');f.serviceWorker.emit('controllerchange');assert.deepEqual(f.changes,[]);
});
test('failed and redundant installing workers never announce an update',()=>{
 const f=fixture(),observer=f.observe(),installing=worker();f.registration.installing=installing;f.registration.emit('updatefound');installing.state='redundant';f.registration.installing=null;installing.emit('statechange');assert.equal(observer.pending,false);assert.deepEqual(f.changes,[]);observer.destroy();
});
test('observer survives initial installation, recognizes the later update and clears a redundant waiting worker',()=>{
 const f=fixture({active:false,controller:false}),initial=worker();f.registration.installing=initial;const observer=f.observe();initial.state='installed';f.registration.waiting=initial;initial.emit('statechange');f.registration.waiting=null;initial.state='activated';f.registration.active=initial;f.serviceWorker.controller=initial;f.serviceWorker.emit('controllerchange');assert.deepEqual(f.changes,[]);
 const later=worker();f.registration.installing=later;f.registration.emit('updatefound');later.state='installed';f.registration.waiting=later;later.emit('statechange');assert.equal(observer.pending,true);assert.deepEqual(f.changes,[{pending:true}]);later.state='redundant';later.emit('statechange');assert.equal(observer.pending,false);assert.deepEqual(f.changes,[{pending:true},{pending:false}]);observer.destroy();assert.equal(initial.count,0);assert.equal(later.count,0);
});

test('restored page observes a waiting update whose worker events were missed while cached',()=>{
 const f=fixture(),page=new Events(),document=Object.assign(new Events(),{hidden:false}),trip={address:'Unsaved precise address',capacity:'37.5'},observer=observeAppUpdates(f.registration,{serviceWorker:f.serviceWorker,page,document,onChange:value=>f.changes.push(value)});
 page.emit('pagehide',{persisted:true});assert.equal(f.registration.count,0);assert.equal(f.serviceWorker.count,0);const waiting=worker('installed');f.registration.waiting=waiting;f.registration.emit('updatefound');assert.deepEqual(f.changes,[]);page.emit('pageshow',{persisted:true});assert.equal(observer.pending,true);assert.deepEqual(f.changes,[{pending:true}]);assert.equal(f.registration.count,1);assert.equal(f.serviceWorker.count,1);assert.equal(waiting.count,1);page.emit('pageshow',{persisted:true});document.emit('visibilitychange');assert.deepEqual(f.changes,[{pending:true}]);assert.equal(waiting.count,1);assert.deepEqual(trip,{address:'Unsaved precise address',capacity:'37.5'});observer.destroy();assert.equal(page.count,0);assert.equal(document.count,0);assert.equal(waiting.count,0);
});
test('visible resume reads missed waiting state and activation without issuing worker commands',()=>{
 const f=fixture(),page=new Events(),document=Object.assign(new Events(),{hidden:true});let forbidden=0;f.registration.update=()=>forbidden++;const observer=observeAppUpdates(f.registration,{serviceWorker:f.serviceWorker,page,document,onChange:value=>f.changes.push(value)}),waiting=worker('installed');waiting.postMessage=()=>forbidden++;f.registration.waiting=waiting;document.emit('visibilitychange');assert.deepEqual(f.changes,[]);document.hidden=false;document.emit('visibilitychange');assert.equal(observer.pending,true);assert.deepEqual(f.changes,[{pending:true}]);f.registration.waiting=null;f.registration.active=waiting;f.serviceWorker.controller=waiting;document.emit('visibilitychange');assert.equal(observer.pending,false);assert.deepEqual(f.changes,[{pending:true},{pending:false}]);assert.equal(forbidden,0);observer.destroy();document.emit('visibilitychange');page.emit('pageshow');assert.deepEqual(f.changes,[{pending:true},{pending:false}]);
});
test('noncached pagehide destroys lifecycle observers permanently and first install stays quiet on restore',()=>{
 const f=fixture({active:false,controller:false}),page=new Events(),document=Object.assign(new Events(),{hidden:false}),observer=observeAppUpdates(f.registration,{serviceWorker:f.serviceWorker,page,document,onChange:value=>f.changes.push(value)});page.emit('pagehide',{persisted:true});f.registration.waiting=worker('installed');page.emit('pageshow',{persisted:true});assert.equal(observer.pending,false);assert.deepEqual(f.changes,[]);page.emit('pagehide',{persisted:false});assert.equal(page.count,0);assert.equal(document.count,0);assert.equal(f.registration.count,0);assert.equal(f.serviceWorker.count,0);f.registration.active=worker('activated');page.emit('pageshow',{persisted:true});document.emit('visibilitychange');assert.deepEqual(f.changes,[]);observer.destroy();observer.destroy();
});

test('a frozen page resume resynchronizes while hidden without waiting for a visibility transition',()=>{
 const f=fixture(),page=new Events(),document=Object.assign(new Events(),{hidden:true}),observer=observeAppUpdates(f.registration,{serviceWorker:f.serviceWorker,page,document,onChange:value=>f.changes.push(value)});f.registration.waiting=worker('installed');document.emit('resume');assert.equal(observer.pending,true);document.emit('resume');assert.deepEqual(f.changes,[{pending:true}]);observer.destroy();assert.equal(document.count,0);document.emit('resume');assert.deepEqual(f.changes,[{pending:true}]);
});
