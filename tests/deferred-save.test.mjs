import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeferredSave} from '../public/deferred-save.mjs';
function clock(withIdle=true){let now=0,id=0;const timers=new Map(),idle=new Map();return {timers,idle,options:{setTimer:(run,delay)=>{const key=++id;timers.set(key,{run,at:now+delay});return key;},clearTimer:key=>timers.delete(key),requestIdle:withIdle?(run,options)=>{const key=++id;idle.set(key,{run,options});return key;}:null,cancelIdle:key=>idle.delete(key)},tick(ms){now+=ms;for(const [key,item]of timers)if(item.at<=now){timers.delete(key);item.run();}},settle(){const calls=[...idle.values()];idle.clear();for(const item of calls)item.run();}};}
test('typing a long route draft postpones serialization until the pause and idle opportunity',()=>{
 const c=clock(),route={coordinates:Array.from({length:20000},(_,i)=>[i/100000,48])};let reads=0,stored=null,label='';
 const save=createDeferredSave(()=>{reads++;stored=JSON.stringify({label,route});},c.options);
 for(const char of 'Precise destination'){label+=char;save.queue();c.tick(200);assert.equal(reads,0);}
 c.tick(550);assert.equal(reads,0);assert.equal(c.idle.size,1);assert.equal([...c.idle.values()][0].options.timeout,1500);c.settle();assert.equal(reads,1);assert.equal(JSON.parse(stored).route.coordinates.length,20000);assert.equal(JSON.parse(stored).label,label);
});
test('a resumed edit cancels a queued idle save and only the current draft is written',()=>{
 const c=clock(),values=[];let value='first';const save=createDeferredSave(()=>values.push(value),c.options);save.queue();c.tick(750);const obsolete=[...c.idle.values()][0].run;value='latest';save.queue();obsolete();assert.deepEqual(values,[]);c.tick(750);c.settle();assert.deepEqual(values,['latest']);
});
test('lifecycle flush writes the pending draft immediately once and cancellation discards work',()=>{
 const c=clock();let calls=0;const save=createDeferredSave(()=>calls++,c.options);save.queue();save.flush();assert.equal(calls,1);save.flush();c.tick(2000);c.settle();assert.equal(calls,1);save.queue();save.cancel();c.tick(2000);c.settle();assert.equal(calls,1);
});
test('browsers without idle callbacks still save after typing settles',()=>{
 const c=clock(false);let calls=0;const save=createDeferredSave(()=>calls++,c.options);save.queue();c.tick(749);assert.equal(calls,0);c.tick(1);assert.equal(calls,1);
});
