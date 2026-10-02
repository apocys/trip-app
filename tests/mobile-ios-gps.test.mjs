import test from 'node:test';
import assert from 'node:assert/strict';
import {createMobileController} from '../public/mobile.mjs';

function harness() {
 const positions=[],busy=[],messages=[],requests=[];let cancels=0;
 const environment={native:{platform:'ios',supports:['location'],getLocation:()=>new Promise((resolve,reject)=>requests.push({resolve,reject})),cancelLocation:async()=>{cancels++;return {cancelled:true};}},navigator:{},secure:true};
 const controller=createMobileController({environment,onLocation:(target,point)=>positions.push({target,point}),onBusy:value=>busy.push(value),onFeedback:value=>messages.push(value),t:key=>key});
 return {controller,positions,busy,messages,requests,get cancels(){return cancels;}};
}
const fix={longitude:2.35,latitude:48.85,accuracy:12};

test('iOS app consent can take 25 seconds before a valid foreground fix',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});const h=harness();const pending=h.controller.locate();
 context.mock.timers.tick(25000);assert.equal(h.busy.at(-1),true);assert.equal(h.cancels,0);
 h.requests[0].resolve(fix);assert.equal((await pending).status,'ready');assert.equal(h.positions.length,1);assert.deepEqual(h.positions[0].point.coordinates,[2.35,48.85]);assert.equal(h.busy.at(-1),false);h.controller.destroy();
});

test('iOS native allowance remains bounded and rejects a late fix after timeout',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});const h=harness();const pending=h.controller.locate();
 context.mock.timers.tick(69999);assert.equal(h.cancels,0);assert.equal(h.busy.at(-1),true);
 context.mock.timers.tick(1);assert.equal((await pending).status,'timeout');assert.equal(h.cancels,1);assert.equal(h.busy.at(-1),false);
 h.requests[0].resolve(fix);await Promise.resolve();assert.equal(h.positions.length,0);h.controller.destroy();assert.equal(h.cancels,1);
});

test('iOS retry after delayed consent cancels the old native request without losing the new fix',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});const h=harness();const old=h.controller.locate();context.mock.timers.tick(25000);
 const retry=h.controller.locate('destination');assert.equal((await old).status,'cancelled');assert.equal(h.cancels,1);
 h.requests[0].resolve(fix);await Promise.resolve();assert.equal(h.positions.length,0);assert.equal(h.busy.at(-1),true);
 h.requests[1].resolve({...fix,longitude:4.83,latitude:45.75});assert.equal((await retry).status,'ready');assert.equal(h.positions.length,1);assert.equal(h.positions[0].target,'destination');h.controller.destroy();
});

test('ordinary browser GPS still has its 20-second guard',async context=>{
 context.mock.timers.enable({apis:['setTimeout']});let success;const positions=[];
 const controller=createMobileController({environment:{secure:true,navigator:{geolocation:{getCurrentPosition:callback=>{success=callback;}}}},onLocation:(_target,point)=>positions.push(point)});
 const pending=controller.locate();context.mock.timers.tick(20000);assert.equal((await pending).status,'timeout');success({coords:fix});await Promise.resolve();assert.equal(positions.length,0);controller.destroy();
});

test('iOS globally disabled Location remains distinct from app permission denial',async()=>{
 for(const [message,status,feedback]of [['Location services disabled','disabled','gpsDisabled'],['Location permission disabled','denied','gpsDenied']]){
  const h=harness(),pending=h.controller.locate();h.requests[0].reject(new Error(message));
  assert.equal((await pending).status,status);assert.equal(h.messages.at(-1),feedback);assert.equal(h.busy.at(-1),false);assert.equal(h.positions.length,0);h.controller.destroy();
 }
});
