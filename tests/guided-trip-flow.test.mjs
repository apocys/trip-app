import test from 'node:test';
import assert from 'node:assert/strict';
import {createGuidedTripFlow} from '../public/guided-trip-flow.mjs';
import {guidedTripMessages} from '../public/guided-trip-i18n.mjs';
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
function fixture(){let context={address:'selected point',date:'2026-10-04',energy:null},sources={sourceBusy:true,areas:null},continued=0,accepted=true;const road=deferred(),states=[];
 const flow=createGuidedTripFlow({getContext:()=>context,getSources:()=>sources,planRoad:()=>road.promise,onContinue:()=>{continued++;flow.refresh();return accepted;},onState:state=>states.push(state)});
 return {flow,road,states,setContext:value=>context=value,setSources:value=>sources=value,setAccepted:value=>accepted=value,get continued(){return continued;}};
}
test('one deliberate request waits for road and matching ready source context, continuing exactly once',async()=>{const h=fixture(),started=h.flow.start();h.flow.refresh();assert.equal(h.continued,0);h.road.resolve('success');await started;assert.equal(h.continued,0);h.setSources({sourceBusy:false,areas:{expiry:Date.now()+60000}});h.flow.refresh();h.flow.refresh();assert.equal(h.continued,1);assert.deepEqual(h.states,['routing','stops','ready']);});
test('source reply arriving before road completion does not continue early',async()=>{const h=fixture(),started=h.flow.start();h.setSources({sourceBusy:false,areas:{expiry:Date.now()+60000}});h.flow.refresh();assert.equal(h.continued,0);h.road.resolve('success');await started;assert.equal(h.continued,1);});
for(const boundary of ['cancel','changed','destroy'])test(`${boundary} while waiting revokes a late continuation`,async()=>{const h=fixture(),started=h.flow.start();if(boundary==='changed')h.setContext({address:'another exact point'});else h.flow[boundary]();h.setSources({sourceBusy:false,areas:{expiry:Date.now()+60000}});h.road.resolve('success');await started;h.flow.refresh();assert.equal(h.continued,0);});
test('changed input during corridor work cannot open the old request',async()=>{const h=fixture(),started=h.flow.start();h.road.resolve('success');await started;h.setContext({address:'same point',date:'2026-10-05'});h.setSources({sourceBusy:false,areas:{expiry:Date.now()+60000}});h.flow.refresh();assert.equal(h.continued,0);assert.equal(h.states.at(-1),'changed');});
for(const result of ['failed','cancelled'])test(`${result} road cannot continue to suppliers`,async()=>{const h=fixture(),started=h.flow.start();h.setSources({sourceBusy:false,areas:{expiry:Date.now()+60000}});h.road.resolve(result);await started;assert.equal(h.continued,0);});
for(const areas of [null,{expiry:0},{expiry:'2099-01-01'}])test('missing/expired source context fails once without retry',async()=>{const h=fixture(),started=h.flow.start();h.setSources({sourceBusy:false,areas});h.road.resolve('success');await started;h.flow.refresh();assert.equal(h.continued,0);assert.equal(h.states.at(-1),'unavailable');});
test('invalid advanced context stays an input task rather than starting road work',async()=>{const h=fixture();h.setContext(null);assert.equal(await h.flow.start(),false);assert.deepEqual(h.states,['inputs']);assert.equal(h.continued,0);});
test('superseding requests prevent the first completion from opening twice',async()=>{const h=fixture(),first=h.flow.start(),second=h.flow.start();h.setSources({sourceBusy:false,areas:{expiry:Date.now()+60000}});h.road.resolve('success');await Promise.all([first,second]);assert.equal(h.continued,1);});
test('host can direct missing timing to input review without claiming source readiness',async()=>{const h=fixture(),started=h.flow.start();h.setAccepted(false);h.setSources({sourceBusy:false,areas:{expiry:Date.now()+60000}});h.road.resolve('success');await started;assert.equal(h.states.at(-1),'inputs');});
test('EN/FR guided controls have matching keys',()=>assert.deepEqual(Object.keys(guidedTripMessages.en).sort(),Object.keys(guidedTripMessages.fr).sort()));

test('unreadable retained input is an input recovery task, not a supplier outage',async()=>{const h=fixture(),started=h.flow.start();h.setSources(null);h.road.resolve('success');await started;assert.equal(h.continued,0);assert.equal(h.states.at(-1),'inputs');});

test('cheap budget revocation blocks late continuation without calling context or presentation callbacks',async()=>{
 const road=deferred();let reads=0,callbacks=0,continued=0;
 const flow=createGuidedTripFlow({getContext:()=>{reads++;return {budget:null};},getSources:()=>{throw new Error('No source traversal during editing');},planRoad:()=>road.promise,onContinue:()=>continued++,onState:()=>callbacks++});
 const pending=flow.start(),before={reads,callbacks};assert.equal(flow.revokeContext(),true);flow.refresh();assert.deepEqual({reads,callbacks},before);road.resolve('success');await pending;assert.deepEqual({reads,callbacks},before);assert.equal(continued,0);assert.equal(flow.revokeContext(),false);flow.destroy();
});
