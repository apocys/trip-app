/** Fixture contract tests only. Isolated bridge doubles are not iOS permission or GPS evidence. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {locationFixturePage} from './location-fixture.mjs';

const runId='12345678-1234-1234-1234-123456789abc';
const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
function harness(overrides={}){
 const ids=['qa-get','qa-cancel','qa-retry','qa-background','qa-state','qa-status','qa-events'];
 const nodes=Object.fromEntries(ids.map(id=>[id,{id,textContent:'',disabled:false}]));
 const requests=[],reports=[],timers=[],listeners=new Map();let calls=0,cancels=0;
 const native={platform:'ios',supports:['location'],getLocation:()=>{calls++;return new Promise((resolve,reject)=>requests.push({resolve,reject}));},cancelLocation:async()=>{cancels++;return {cancelled:true};},...overrides};
 const document={visibilityState:'visible',getElementById:id=>nodes[id],querySelectorAll:()=>ids.filter(id=>!['qa-status','qa-events'].includes(id)).map(id=>nodes[id]),addEventListener:(event,callback)=>listeners.set(event,callback)};
 const script=locationFixturePage(runId).match(/<script>([\s\S]*?)<\/script>/)[1];
 vm.runInNewContext(script,{window:{MilorouteNative:native},document,fetch:async(_url,options)=>{reports.push(JSON.parse(options.body));},setTimeout:(callback,delay)=>{timers.push({callback,delay});return timers.length;}});
 return {nodes,requests,reports,timers,document,listeners,get calls(){return calls;},get cancels(){return cancels;},read(prefix){const text=nodes['qa-status'].textContent;assert.ok(text.startsWith(prefix+' '),text);return JSON.parse(text.slice(prefix.length+1));}};
}

test('GPS fixture never invokes native location or permission work passively',()=>{
 const h=harness();assert.equal(h.calls,0);assert.equal(h.cancels,0);assert.deepEqual(h.reports,[]);assert.equal(h.read('QA GPS IDLE').platform,'ios');
 h.nodes['qa-state'].onclick();const state=h.read('QA GPS STATE');assert.equal(state.nativeAvailable,true);assert.equal(state.requestNumber,0);assert.equal(state.pending,null);assert.deepEqual(state.events,[]);assert.equal(h.calls+h.cancels,0);assert.deepEqual(h.reports,[]);
 assert.throws(()=>locationFixturePage('</script>'),TypeError);
});

test('GPS fixture preserves an opaque native return and never manufactures a fresh timestamp',async()=>{
 const h=harness();h.nodes['qa-get'].onclick();assert.equal(h.calls,1);assert.equal(h.reports[0].stage,'start');assert.equal(h.reports[0].action,'qa-get');
 // Deliberately stale transport values verify pass-through only; they are not a claimed device fix.
 const nativeReturn=Object.freeze({latitude:1,longitude:2,accuracy:3,timestamp:1});h.requests[0].resolve(nativeReturn);await flush();
 const result=h.read('QA GPS READY');assert.deepEqual(result.position,nativeReturn);assert.equal(result.position.timestamp,1);assert.ok(result.observedAt>result.position.timestamp);assert.equal(result.outcome,'ready');
 assert.deepEqual(h.reports.at(-1).result.position,nativeReturn);assert.equal(h.reports.at(-1).stage,'settled');assert.equal(h.reports.at(-1).requestNumber,h.reports[0].requestNumber);assert.equal(h.reports.at(-1).startedAt,h.reports[0].startedAt);assert.equal(h.reports.at(-1).runId,runId);
 for(const id of ['qa-get','qa-cancel','qa-retry','qa-background'])assert.equal(h.nodes[id].disabled,false);
});

test('Pending GPS blocks overlaps, and native rejection restores controls with a readable failure',async()=>{
 const h=harness();h.nodes['qa-get'].onclick();h.nodes['qa-get'].onclick();h.nodes['qa-retry'].onclick();assert.equal(h.calls,1);assert.equal(h.reports.length,1);
 for(const id of ['qa-get','qa-cancel','qa-retry','qa-background'])assert.equal(h.nodes[id].disabled,true);
 h.requests[0].reject(new Error('Location permission disabled'));await flush();const denied=h.read('QA GPS ERROR');assert.equal(denied.error,'Location permission disabled');assert.equal(denied.outcome,'error');
 for(const id of ['qa-get','qa-cancel','qa-retry','qa-background'])assert.equal(h.nodes[id].disabled,false);
 h.nodes['qa-retry'].onclick();assert.equal(h.calls,2);assert.equal(h.read('QA GPS PENDING').requestNumber,denied.requestNumber+1);h.requests[1].reject(new Error('Location permission disabled'));await flush();assert.equal(h.read('QA GPS ERROR').action,'qa-retry');assert.ok(h.read('QA GPS ERROR').requestNumber>denied.requestNumber);
});

test('Cancel acknowledgement cannot invent cancellation of a still-pending native request',async()=>{
 const h=harness();h.nodes['qa-cancel'].onclick();assert.equal(h.timers.length,1);assert.equal(h.timers[0].delay,1500);h.timers[0].callback();await flush();assert.equal(h.cancels,1);
 assert.equal(h.read('QA GPS PENDING').action,'qa-cancel');assert.equal(h.reports.at(-1).stage,'cancel-ack');assert.equal(h.reports.at(-1).result.cancelled,true);assert.equal(h.reports.some(event=>event.stage==='settled'),false);
 h.requests[0].reject(new Error('Location request cancelled'));await flush();const result=h.read('QA GPS CANCELLED');assert.equal(result.outcome,'cancelled');assert.equal(result.action,'qa-cancel');assert.equal(h.reports.at(-1).result.error,'Location request cancelled');assert.equal(h.nodes['qa-retry'].disabled,false);
});

test('Background observation never fabricates a native result or cancellation',async()=>{
 const h=harness();h.nodes['qa-background'].onclick();h.document.visibilityState='hidden';h.listeners.get('visibilitychange')();assert.equal(h.read('QA GPS PENDING').action,'qa-background');
 assert.equal(h.reports.at(-1).stage,'visibility');assert.equal(h.reports.at(-1).result.state,'hidden');assert.equal(h.reports.some(event=>event.stage==='settled'),false);assert.equal(h.cancels,0);
 h.requests[0].reject(new Error('Location request cancelled'));await flush();assert.equal(h.read('QA GPS CANCELLED').action,'qa-background');assert.equal(h.nodes['qa-get'].disabled,false);
});

test('Malformed native replies and synchronous native failures cannot become positions',async()=>{
 const malformed=harness();malformed.nodes['qa-get'].onclick();malformed.requests[0].resolve({latitude:1,longitude:2,accuracy:3});await flush();assert.equal(malformed.read('QA GPS ERROR').error,'Malformed native location result');assert.equal(malformed.reports.some(event=>event.result.outcome==='ready'),false);assert.equal(malformed.nodes['qa-get'].disabled,false);
 const thrown=harness({getLocation:()=>{throw new Error('Native bridge unavailable');}});thrown.nodes['qa-get'].onclick();await flush();assert.equal(thrown.read('QA GPS ERROR').error,'Native bridge unavailable');assert.equal(thrown.nodes['qa-get'].disabled,false);
});
