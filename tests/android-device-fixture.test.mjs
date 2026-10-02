import test from 'node:test';
import assert from 'node:assert/strict';
import {deviceFixturePage} from '../native/android/tests/device-fixture.mjs';
import {createShareFixture} from '../native/android/tests/share-fixture.mjs';

test('Disposable Android page labels simulated location and only acts on explicit buttons',()=>{
  const page=deviceFixturePage('test-session'),setup=JSON.parse(page.match(/const setup=(.+);/)[1]);
  assert.equal(setup.payload.delaySeconds,5);
  assert.match(setup.payload.title,/^TEST ONLY local reminder/);
  assert.match(setup.payload.body,/No booking or provider/);
  assert.ok(page.indexOf('id="location"')<page.indexOf('id="status"'));
  assert.ok(page.indexOf('id="reminder"')<page.indexOf('id="status"'));
  assert.match(page,/SIMULATED · Tour Eiffel, Paris/);
  assert.match(page,/Scheduled · Android chooses delivery time/);
  assert.doesNotMatch(page.split('<script>')[0],/48\.8584|2\.2945/);
  assert.match(page,/id="status" hidden/);
  assert.doesNotMatch(page,/watchPosition|\.share\(|\/api\/|https:\/\//);
});

test('Device fixture script setup escapes closing tags',()=>{
  const session='TEST ONLY </script><script>invalid</script>',page=deviceFixturePage(session);
  assert.equal(JSON.parse(page.match(/const setup=(.+);/)[1]).session,session);
  assert.equal((page.match(/<script>/g)??[]).length,1);
  assert.equal((page.match(/<\/script>/g)??[]).length,1);
});

test('Native fixture server refuses unknown scenarios before creating HTTPS resources',async()=>{
  await assert.rejects(createShareFixture({key:null,cert:null,scenario:'production'}),/Unknown TEST ONLY/);
});

test('Reminder cancellation fixture separates pending cancellation, delivery and repeatable clear taps',()=>{
 const page=deviceFixturePage('test-cancel','reminder-cancel'),setup=JSON.parse(page.match(/const setup=(.+);/)[1]);
 assert.equal(setup.payload.delaySeconds,60);assert.equal(setup.deliveredPayload.delaySeconds,5);
 assert.match(page,/scenario:'reminder-cancel'/);assert.match(page,/id="cancel-before" type="button">/);
 assert.match(page,/id="cancel-after" type="button" hidden/);assert.match(page,/window\.MilorouteNative\.cancelReminder\(\)/);
 assert.doesNotMatch(page.split('<script>')[0],/48\.8584|2\.2945/);
 assert.throws(()=>deviceFixturePage('test','unexpected'),/Unknown TEST ONLY/);
});
