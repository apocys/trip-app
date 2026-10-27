import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeferredPresentation} from '../public/deferred-presentation.mjs';
function clock(){let id=0;const timers=new Map(),idle=new Map();return {timers,idle,options:{setTimer:(run,delay)=>{const key=++id;timers.set(key,{run,delay});return key;},clearTimer:key=>timers.delete(key),requestIdle:run=>{const key=++id;idle.set(key,run);return key;},cancelIdle:key=>idle.delete(key)},timer(){const [key,job]=timers.entries().next().value;timers.delete(key);job.run();},idleStep(){const [key,run]=idle.entries().next().value;idle.delete(key);run();}};}
test('presentation does no work while editing and yields between controller tasks',()=>{
 const c=clock(),calls=[],ui=createDeferredPresentation([()=>calls.push('first'),()=>calls.push('second')],c.options);
 ui.queue();assert.deepEqual(calls,[]);c.timer();assert.deepEqual(calls,[]);c.idleStep();assert.deepEqual(calls,['first']);assert.equal(c.idle.size,0);assert.equal(c.timers.size,1);c.timer();c.idleStep();assert.deepEqual(calls,['first','second']);
});
test('resumed typing cancels queued presentation, including callbacks already delivered by the browser',()=>{
 const c=clock(),calls=[];let value='first';const ui=createDeferredPresentation([()=>calls.push(value),()=>calls.push('tail '+value)],c.options);
 ui.queue();c.timer();const stale=[...c.idle.values()][0];value='latest';ui.queue();stale();assert.deepEqual(calls,[]);c.timer();c.idleStep();assert.deepEqual(calls,['latest']);const trailing=[...c.timers.values()][0].run;value='reverted';ui.queue();trailing();assert.equal(c.idle.size,0);c.timer();c.idleStep();assert.deepEqual(calls,['latest','reverted']);
});
test('commit expedites presentation without performing synchronous work and cancel discards it',()=>{
 const c=clock();let calls=0;const ui=createDeferredPresentation([()=>calls++],c.options);ui.queue();ui.expedite();assert.equal(calls,0);assert.equal([...c.timers.values()][0].delay,0);c.timer();c.idleStep();assert.equal(calls,1);ui.queue();ui.cancel();assert.equal(c.timers.size,0);assert.equal(c.idle.size,0);ui.expedite();assert.equal(c.timers.size,0);
});
test('each yielded task observes current source expiry and errors do not strand later presentation',()=>{
 const c=clock(),calls=[];let expiry=10,now=0;const ui=createDeferredPresentation([()=>{calls.push(now<expiry?'fresh':'expired');throw new Error('unavailable presentation');},()=>calls.push(now<expiry?'fresh':'expired')],{...c.options,onError:error=>calls.push(error.message)});ui.queue();c.timer();now=20;c.idleStep();assert.deepEqual(calls,['expired','unavailable presentation']);c.timer();c.idleStep();assert.deepEqual(calls,['expired','unavailable presentation','expired']);
});
