import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {reminderFixturePage} from './reminder-fixture.mjs';

const runId='12345678-1234-1234-1234-123456789abc';
function harness(native,qa){
  const ids=['qa-schedule-pending','qa-clear','qa-schedule-delivery','qa-inspect','qa-reload','qa-status','qa-observations'];
  const nodes=Object.fromEntries(ids.map(id=>[id,{id,textContent:'',disabled:false}]));
  const reports=[];let reloads=0;
  const page=reminderFixturePage(runId),script=page.match(/<script>([\s\S]*)<\/script>/)[1];
  const context={window:{MilorouteNative:native,MilorouteReminderQA:qa},document:{getElementById:id=>nodes[id],querySelectorAll:()=>ids.filter(id=>!['qa-status','qa-observations'].includes(id)).map(id=>nodes[id])},location:{reload(){reloads++;}},fetch:async(url,options)=>{reports.push(JSON.parse(options.body));}};
  vm.runInNewContext(script,context);
  return {nodes,reports,reloads:()=>reloads};
}
const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
test('iOS reminder fixture is explicit, scoped and makes no passive native calls',async()=>{
  const calls=[];
  const h=harness({notify:async value=>{calls.push(value);return {scheduled:true,id:'miloroute.trip-reminder'};},cancelReminder:async()=>({cleared:true,id:'miloroute.trip-reminder'})},{inspect:async()=>({authorizationStatus:2,pending:[],delivered:[]})});
  assert.deepEqual(calls,[]);assert.deepEqual(h.reports,[]);
  h.nodes['qa-schedule-pending'].onclick();await flush();assert.equal(calls[0].delaySeconds,60);assert.equal(h.nodes['qa-status'].textContent,'QA SCHEDULED pending');
  h.nodes['qa-clear'].onclick();await flush();assert.equal(h.nodes['qa-status'].textContent,'QA CLEARED');
  h.nodes['qa-schedule-delivery'].onclick();await flush();assert.equal(calls[1].delaySeconds,15);assert.ok(calls.every(value=>value.title.startsWith('TEST ONLY ')));
  h.nodes['qa-inspect'].onclick();await flush();assert.match(h.nodes['qa-status'].textContent,/^QA INSPECT /);assert.equal(h.reports.at(-1).runId,runId);
  h.nodes['qa-reload'].onclick();assert.equal(h.reloads(),1);
});
test('fixture disables overlapping actions and never invents successful OS observation',async()=>{
  let finish,calls=0;
  const h=harness({cancelReminder:()=>{calls++;return new Promise(resolve=>{finish=resolve;});}},undefined);
  h.nodes['qa-clear'].onclick();h.nodes['qa-clear'].onclick();assert.equal(calls,1);assert.equal(h.nodes['qa-inspect'].disabled,true);
  finish({cleared:true,id:'other'});await flush();assert.equal(h.nodes['qa-status'].textContent,'QA ERROR invalid clear result');
  h.nodes['qa-inspect'].onclick();await flush();assert.match(h.nodes['qa-status'].textContent,/^QA ERROR /);assert.ok(h.reports.at(-1).result.error);
  assert.throws(()=>reminderFixturePage('</script>'),TypeError);
});
