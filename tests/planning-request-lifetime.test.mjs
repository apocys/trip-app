import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../server/request-lifetime.mjs';
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function allowance(limit=1){let used=0,pending=0;return {get used(){return used;},get pending(){return pending;},check(){},admit(){if(used+pending>=limit)throw new api.PlanningLimitError('PLANNING_ALLOWANCE');pending++;let settled=false;return {commit(){if(!settled){settled=true;pending--;used++;}},release(){if(!settled){settled=true;pending--;}}};}};}
test('typed planning reasons survive signal cancellation and allowance authority is checked',()=>{
 const deadline=new api.PlanningLimitError('PLANNING_DEADLINE');assert.equal(deadline.status,504);assert.equal(new api.PlanningLimitError('PLANNING_ALLOWANCE').status,429);assert.equal(new api.PlanningLimitError('PLANNING_OPERATION',400).status,400);
 const abort=new AbortController();abort.abort(deadline);assert.throws(()=>api.checkRequest({signal:abort.signal}),error=>error===deadline);const expired=new api.PlanningLimitError('PLANNING_OPERATION');assert.throws(()=>api.checkRequest({allowance:{check(){throw expired;},admit(){throw Error('unused');}}}),error=>error===expired);
});
test('owned monotonic deadline expires without relying on wall clock and preserves physical drain',async()=>{
 let now=100;const lifetime=api.createRequestLifetime({timeoutMs:30,monotonicNow:()=>now});const held=deferred();const waiting=lifetime.wait(held.promise);now=130;assert.throws(()=>lifetime.check(),{code:'PLANNING_DEADLINE',status:504});await assert.rejects(waiting,{code:'PLANNING_DEADLINE'});let drained=false;const draining=lifetime.drain().then(()=>drained=true);await tick();assert.equal(drained,false);held.resolve('late');await draining;assert.equal(drained,true);lifetime.dispose();
});
test('real deadline bounds a never-cooperative promise and dispose keeps an external typed reason',async()=>{
 const lifetime=api.createRequestLifetime({timeoutMs:20});const held=deferred();const started=performance.now();await assert.rejects(lifetime.wait(held.promise),{code:'PLANNING_DEADLINE'});assert.ok(performance.now()-started<1000);held.resolve();await lifetime.drain();lifetime.dispose();
 const controller=new AbortController(),reason=new api.PlanningLimitError('PLANNING_OPERATION',410);controller.abort(reason);const pre=api.createRequestLifetime({signal:controller.signal});assert.throws(()=>pre.check(),error=>error===reason);pre.dispose();
});
test('short deadline subscriber expires without cancelling surviving shared supplier or double charging',async()=>{
 const pending=new Map(),requests=api.createRequestCoalescer({pending,maxPending:1}),held=deferred(),a=allowance(),b=allowance();const first=api.createRequestLifetime({timeoutMs:20}),second=api.createRequestLifetime({timeoutMs:500});let calls=0,signal;
 const task=async lifetime=>{assert.equal(await lifetime.admit('routing'),true);calls++;signal=lifetime.signal;return lifetime.wait(held.promise);};
 const stale=requests.run('same',{...first,allowance:a,principal:'a'},task,'busy');const live=requests.run('same',{...second,allowance:b,principal:'b'},task,'busy');await assert.rejects(stale,{code:'PLANNING_DEADLINE'});assert.equal(signal.aborted,false);held.resolve({ready:true});assert.deepEqual(await live,{ready:true});assert.equal(calls,1);assert.equal(a.used,1);assert.equal(b.used,0);first.dispose();second.dispose();
});
test('exhausted first subscriber settles alone while eligible survivor owns one permit and budget principal',async()=>{
 const requests=api.createRequestCoalescer(),a=allowance(0),b=allowance(),seen=[];const task=async lifetime=>{assert.equal(await lifetime.admit('hotels',{reserve:async(provider,options)=>{options.check();seen.push([provider,options.principal]);return true;}}),true);return 'ready';};
 const exhausted=requests.run('same',{allowance:a,principal:'first'},task,'busy');const live=requests.run('same',{allowance:b,principal:'second'},task,'busy');await assert.rejects(exhausted,{code:'PLANNING_ALLOWANCE'});assert.equal(await live,'ready');assert.deepEqual(seen,[['hotels','second']]);assert.equal(a.used,0);assert.equal(b.used,1);
});
test('global denial releases plan permit with no plan charge and no phantom fetch',async()=>{
 const plan=allowance(),requests=api.createRequestCoalescer();let fetches=0;const result=await requests.run('key',{allowance:plan},async lifetime=>{if(!await lifetime.admit('ev',{reserve:async()=>false}))return 'budget-exhausted';fetches++;return 'ready';},'busy');assert.equal(result,'budget-exhausted');assert.equal(plan.used,0);assert.equal(plan.pending,0);assert.equal(fetches,0);
});
test('reservation finishing after all deadlines remains charged and occupies capacity until physically drained',async()=>{
 const plan=allowance(),held=deferred(),pending=new Map(),requests=api.createRequestCoalescer({pending,maxPending:1}),caller=api.createRequestLifetime({timeoutMs:20});let fetches=0;
 const result=requests.run('first',{...caller,allowance:plan},async lifetime=>{await lifetime.admit('tolls',{reserve:async()=>held.promise});fetches++;return 'ready';},'busy');await assert.rejects(result,{code:'PLANNING_DEADLINE'});await tick();assert.equal(pending.size,1);assert.equal(plan.pending,1);assert.equal(await requests.run('replacement',{},async()=>{fetches++;return 'ready';},'busy'),'busy');held.resolve(true);await tick();await tick();assert.equal(plan.used,1);assert.equal(plan.pending,0);assert.equal(fetches,0);assert.equal(pending.size,0);caller.dispose();
});
test('paid captured owner expiry during reservation does not couple a live shared subscriber or charge twice',async()=>{
 const a=allowance(),b=allowance(),held=deferred(),first=api.createRequestLifetime({timeoutMs:20}),second=api.createRequestLifetime({timeoutMs:500}),requests=api.createRequestCoalescer();let reservations=0,fetches=0,scope;
 const task=async lifetime=>{assert.equal(await lifetime.admit('routing',{reserve:async(provider,options)=>{reservations++;scope=options;await held.promise;options.check();return true;}}),true);fetches++;return 'ready';};
 const expired=requests.run('same',{...first,allowance:a,principal:'a'},task,'busy'),valid=requests.run('same',{...second,allowance:b,principal:'b'},task,'busy');await assert.rejects(expired,{code:'PLANNING_DEADLINE'});assert.equal(scope.signal.aborted,false);held.resolve();assert.equal(await valid,'ready');assert.equal(a.used,1);assert.equal(b.used,0);assert.equal(reservations,1);assert.equal(fetches,1);first.dispose();second.dispose();
});
test('every exhausted subscriber receives typed allowance and no global reservation starts',async()=>{
 let reserves=0;const requests=api.createRequestCoalescer();const task=async lifetime=>{await lifetime.admit('routing',{reserve:async()=>{reserves++;return true;}});return 'ready';};
 const calls=[requests.run('same',{allowance:allowance(0)},task,'busy'),requests.run('same',{allowance:allowance(0)},task,'busy')];await Promise.all(calls.map(call=>assert.rejects(call,{code:'PLANNING_ALLOWANCE'})));assert.equal(reserves,0);
});
test('legacy caller without allowance still uses admission and exactly one cold reservation',async()=>{
 const requests=api.createRequestCoalescer();let reserves=0;assert.equal(await requests.run('same',{},async lifetime=>{assert.equal(await lifetime.admit('routing',{reserve:async()=>{reserves++;return true;}}),true);return 'ready';},'busy'),'ready');assert.equal(reserves,1);
});
test('pre-aborted and invalid deadline lifetimes retain typed status without supplier work',()=>{
 for(const timeoutMs of [0,-1,Infinity,NaN])assert.throws(()=>api.createRequestLifetime({timeoutMs}),{code:'PLANNING_OPERATION',status:400});
 const controller=new AbortController(),reason=new api.PlanningLimitError('PLANNING_ALLOWANCE');controller.abort(reason);const lifetime=api.createRequestLifetime({signal:controller.signal});assert.throws(()=>lifetime.check(),error=>error===reason);lifetime.dispose();
});
test('lost monotonic authority fails closed instead of extending a planning deadline',()=>{
 let now=100;const lifetime=api.createRequestLifetime({monotonicNow:()=>now});now=99;assert.throws(()=>lifetime.check(),{code:'PLANNING_OPERATION',status:410});assert.equal(lifetime.signal.aborted,true);lifetime.dispose();
});
test('synchronous or asynchronous budget errors release an unspent permit',async()=>{
 for(const synchronous of [true,false]){
  const plan=allowance(),requests=api.createRequestCoalescer(),reason=new Error('TEST ONLY unavailable ledger');
  const budget={reserve(){if(synchronous)throw reason;return Promise.reject(reason);}};
  await assert.rejects(requests.run('key',{allowance:plan},async lifetime=>lifetime.admit('routing',budget),'busy'),error=>error===reason);assert.equal(plan.used,0);assert.equal(plan.pending,0);
 }
});
test('all callers expire while a reservation declines later: pending capacity drains without spend',async()=>{
 const held=deferred(),pending=new Map(),plan=allowance(),requests=api.createRequestCoalescer({pending,maxPending:1}),caller=api.createRequestLifetime({timeoutMs:20});
 const result=requests.run('key',{...caller,allowance:plan},async lifetime=>lifetime.admit('routing',{reserve:async()=>held.promise}),'busy');await assert.rejects(result,{code:'PLANNING_DEADLINE'});assert.equal(plan.pending,1);assert.equal(pending.size,1);held.resolve(false);await tick();await tick();assert.equal(plan.pending,0);assert.equal(plan.used,0);assert.equal(pending.size,0);caller.dispose();
});
test('request-owned late response cancellation itself remains physically draining',async()=>{
 const held=deferred(),cancelled=deferred(),lifetime=api.createRequestLifetime({timeoutMs:20});let cancellations=0;
 const result=lifetime.wait(held.promise);await assert.rejects(result,{code:'PLANNING_DEADLINE'});held.resolve(new Response(new ReadableStream({cancel(){cancellations++;return cancelled.promise;}})));await tick();let drained=false;const draining=lifetime.drain().then(()=>drained=true);await tick();assert.equal(cancellations,1);assert.equal(drained,false);cancelled.resolve();await draining;assert.equal(drained,true);lifetime.dispose();
});
test('typed authority lost just before cold admission settles only that owner',async()=>{
 const requests=api.createRequestCoalescer(),a=allowance(),b=allowance();let checks=0,fetches=0;const reason=new api.PlanningLimitError('PLANNING_OPERATION',410);
 const operation={...a,check(){checks++;if(checks>=4)throw reason;},admit:a.admit.bind(a)};
 const task=async lifetime=>{assert.equal(await lifetime.admit('restaurants'),true);fetches++;return 'ready';};
 const expired=requests.run('same',{allowance:operation},task,'busy'),valid=requests.run('same',{allowance:b},task,'busy');await assert.rejects(expired,error=>error===reason);assert.equal(await valid,'ready');assert.equal(a.used,0);assert.equal(b.used,1);assert.equal(fetches,1);
});
test('every subscriber tracks the identical physical drain promise without delaying cancellation or survivor delivery',async()=>{
 const pending=new Map(),held=deferred(),requests=api.createRequestCoalescer({pending,maxPending:1}),controller=new AbortController(),seenA=[],seenB=[];let drained=false,releases=0;
 const a=allowance(),b=allowance();a.trackDrain=promise=>seenA.push(promise);b.trackDrain=promise=>seenB.push(promise);
 const task=async lifetime=>{await lifetime.admit('routing');return lifetime.wait(held.promise);};
 const cancelled=requests.run('same',{signal:controller.signal,allowance:a},task,'busy',{onDrain(){releases++;}});const survivor=requests.run('same',{allowance:b},task,'busy');
 assert.equal(seenA.length,1);assert.equal(seenB.length,1);assert.equal(seenA[0],seenB[0]);seenA[0].then(()=>{assert.equal(pending.size,0);assert.equal(releases,1);drained=true;});await tick();controller.abort();await assert.rejects(cancelled,{name:'AbortError'});assert.equal(drained,false);assert.equal(pending.size,1);held.resolve('ready');assert.equal(await survivor,'ready');await seenA[0];assert.equal(drained,true);assert.equal(a.used,1);assert.equal(b.used,0);
});
test('logical timeout leaves operation drain unresolved until a non-abortable physical supplier settles',async()=>{
 const pending=new Map(),held=deferred(),requests=api.createRequestCoalescer({pending,maxPending:1}),caller=api.createRequestLifetime({timeoutMs:20});let physicalDrain,drained=false,releases=0;
 const plan={...allowance(),trackDrain:promise=>physicalDrain=promise};const result=requests.run('first',{...caller,allowance:plan},lifetime=>lifetime.wait(held.promise),'busy',{onDrain(){releases++;}});
 physicalDrain.then(()=>drained=true);await assert.rejects(result,{code:'PLANNING_DEADLINE'});await tick();assert.equal(drained,false);assert.equal(releases,0);assert.equal(pending.size,1);assert.equal(await requests.run('replacement',{},async()=> 'ready','busy'),'busy');held.resolve('ignored-late-result');await physicalDrain;assert.equal(drained,true);assert.equal(releases,1);assert.equal(pending.size,0);caller.dispose();
});
test('joiners receive the original drain identity so an operation can deduplicate repeated tracking',async()=>{
 const held=deferred(),requests=api.createRequestCoalescer(),tracked=new Set();let trackingCalls=0;const operation={...allowance(),trackDrain(promise){trackingCalls++;tracked.add(promise);}};
 const task=lifetime=>lifetime.wait(held.promise),first=requests.run('same',{allowance:operation},task,'busy');await tick();const second=requests.run('same',{allowance:operation},task,'busy'),third=requests.run('same',{allowance:operation},task,'busy');assert.equal(trackingCalls,3);assert.equal(tracked.size,1);held.resolve('ready');assert.deepEqual(await Promise.all([first,second,third]),['ready','ready','ready']);await Promise.all([...tracked]);
});
test('a rejected drain tracker cannot leave a phantom subscriber or cancel a valid joiner',async()=>{
 const pending=new Map(),requests=api.createRequestCoalescer({pending,maxPending:1}),held=deferred(),reason=new api.PlanningLimitError('PLANNING_OPERATION',410),plan=allowance();plan.trackDrain=()=>{throw reason;};
 const rejected=requests.run('first',{allowance:plan},async lifetime=>lifetime.wait(held.promise),'busy');await assert.rejects(rejected,error=>error===reason);await tick();assert.equal(pending.size,0);
 const valid=requests.run('second',{},lifetime=>lifetime.wait(held.promise),'busy');const joiner=requests.run('second',{allowance:plan},async()=>{throw Error('TEST ONLY duplicated task');},'busy');await assert.rejects(joiner,error=>error===reason);assert.equal(pending.size,1);held.resolve('ready');assert.equal(await valid,'ready');await tick();assert.equal(pending.size,0);
});
