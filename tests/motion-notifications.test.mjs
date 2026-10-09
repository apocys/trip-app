import test from 'node:test';
import assert from 'node:assert/strict';
import {createMiloToast} from '../public/milo-notifications.mjs';

test('every notice replaces success semantics; stale expiry cannot hide its successor', context => {
 context.mock.timers.enable({apis:['setTimeout']});
 const box={hidden:true,dataset:{}},text={textContent:''},image={},calls=[];
 const notice=createMiloToast({box,text,image,setState:(_image,state)=>calls.push(state),reset:()=>calls.push('idle')});
 notice.show('Saved','success');assert.equal(calls.at(-1),'celebrate');
 context.mock.timers.tick(3000);notice.show('Cancelled');
 assert.equal(calls.at(-1),'notice');assert.equal(box.dataset.kind,'info');
 context.mock.timers.tick(800);assert.equal(box.hidden,false);
 notice.show('Source unavailable','error');assert.equal(calls.at(-1),'error');
 notice.show('Please check access','warning');assert.equal(calls.at(-1),'warning');
 context.mock.timers.tick(3800);assert.equal(box.hidden,true);assert.equal(calls.at(-1),'idle');
 notice.show('Saved',true);assert.equal(calls.at(-1),'celebrate');notice.hide();assert.equal(box.hidden,true);
});
