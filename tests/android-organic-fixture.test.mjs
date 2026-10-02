import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {setImmediate as settle} from 'node:timers/promises';
import {organicFixturePage} from '../native/android/tests/organic-fixture.mjs';

const setupFrom=page=>JSON.parse(page.match(/const setup=(.+);/)[1]);

test('Organic Maps fixture preserves ordered real public-landmark links without coordinates in visible text',()=>{
  const page=organicFixturePage('test-session','organic-return'),setup=setupFrom(page);
  assert.equal(setup.scenario,'organic-return');assert.equal(setup.legs.length,2);
  assert.deepEqual(setup.legs.map(leg=>[leg.origin.label,leg.destination.label]),[
    ['Tour Eiffel, Paris','Arc de Triomphe, Paris'],['Arc de Triomphe, Paris','Musée du Louvre, Paris']]);
  const points=setup.legs.map(leg=>{const url=new URL(leg.url);assert.equal(url.origin,'https://omaps.app');assert.equal(url.pathname,'/route');
    assert.deepEqual([...url.searchParams.keys()],['sll','saddr','dll','daddr','type']);assert.equal(url.searchParams.get('type'),'vehicle');
    assert.equal(url.searchParams.get('saddr'),leg.origin.label);assert.equal(url.searchParams.get('daddr'),leg.destination.label);
    return[url.searchParams.get('sll'),url.searchParams.get('dll')];});
  assert.deepEqual(points,[['48.8584,2.2945','48.8738,2.295'],['48.8738,2.295','48.8606,2.3364']]);
  const visible=page.split('<script>')[0];assert.match(visible,/TEST ONLY/);assert.doesNotMatch(visible,/48\.8584|2\.2945|https:\/\//);
  assert.match(visible,/id="organic-first" type="button"/);assert.match(visible,/id="organic-second" type="button"/);
  assert.doesNotMatch(page,/getLocation|\.notify\(|\.share\(|\/api\/|download|watchPosition/);
});

test('Organic Maps fixture performs real bridge actions only on explicit buttons and reports readiness across returns',async()=>{
  const page=organicFixturePage('test-session','organic-return'),script=page.match(/<script>([\s\S]+)<\/script>/)[1];
  const nodes=Object.fromEntries(['organic-first','organic-second','organic-haptic','result','status'].map(id=>[id,{textContent:''}]));
  const listeners={},requests=[],calls=[];
  const context={document:{getElementById:id=>nodes[id]},window:{addEventListener:(name,callback)=>{listeners[name]=callback;},MilorouteNative:{
    openExternal:payload=>{calls.push({name:'external',payload});return Promise.resolve({opened:true});},
    haptic:()=>{calls.push({name:'haptic'});return Promise.resolve({performed:false});}}},
    fetch:(_url,options)=>{requests.push(JSON.parse(options.body));return Promise.resolve({});}};
  vm.runInNewContext(script,context);
  assert.equal(calls.length,0);assert.equal(requests.at(-1).positive.readyCount,0);
  listeners['miloroute-native-ready']();assert.equal(calls.length,0);
  nodes['organic-first'].onclick();await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{name:'external',payload:{url:setupFrom(page).legs[0].url}});
  assert.equal(requests.at(-1).positive.first.calls,1);assert.equal(requests.at(-1).positive.first.result.opened,true);
  listeners['miloroute-native-ready']();nodes['organic-haptic'].onclick();await settle();
  assert.equal(requests.at(-1).positive.readyCount,2);assert.equal(requests.at(-1).positive.haptic.result.performed,false);
  nodes['organic-second'].onclick();await settle();listeners['miloroute-native-ready']();
  nodes['organic-haptic'].onclick();await settle();
  const report=requests.at(-1);assert.equal(report.fixture,'android-organic-v1');assert.equal(report.positive.second.calls,1);
  assert.equal(report.positive.readyCount,3);assert.equal(report.positive.haptic.calls,2);assert.equal(report.positive.haptic.error,null);
  assert.equal(calls.filter(item=>item.name==='external').length,2);assert.equal(report.session,'test-session');
  assert.equal(nodes.result.textContent,'Both map legs opened · Native return checked');
});

test('Absent Organic Maps fixture preserves the actual negative bridge reply rather than claiming launch',async()=>{
  const page=organicFixturePage('absent','organic-absent'),script=page.match(/<script>([\s\S]+)<\/script>/)[1];
  const nodes=Object.fromEntries(['organic-first','organic-second','organic-haptic','result','status'].map(id=>[id,{textContent:''}]));
  let result;
  vm.runInNewContext(script,{document:{getElementById:id=>nodes[id]},window:{addEventListener:()=>{},MilorouteNative:{openExternal:()=>Promise.resolve({opened:false})}},
    fetch:(_url,options)=>{result=JSON.parse(options.body);return Promise.resolve({});}});
  nodes['organic-first'].onclick();await settle();
  assert.equal(result.positive.first.result.opened,false);assert.equal(result.positive.second.calls,0);assert.equal(result.positive.first.error,null);
  assert.equal(nodes.result.textContent,'Map app missing');
});

test('Organic Maps fixture rejects unknown scenarios and escapes script-closing session data',()=>{
  assert.throws(()=>organicFixturePage('test','production'),/Unknown TEST ONLY/);
  const session='TEST ONLY </script><script>invalid</script>',page=organicFixturePage(session,'organic-absent');
  assert.equal(setupFrom(page).session,session);assert.equal((page.match(/<script>/g)??[]).length,1);assert.equal((page.match(/<\/script>/g)??[]).length,1);
});
