import test from 'node:test';
import assert from 'node:assert/strict';
import {shareFixturePage} from '../native/android/tests/share-fixture.mjs';

test('Android positive share fixture carries complete multipart navigation without a provider or passive action',()=>{
  const page=shareFixturePage('TEST-ONLY-session');
  const setup=JSON.parse(page.match(/const setup=(.+);/)[1]);
  assert.equal(setup.text.length,6000);
  assert.equal((setup.text.match(/https:\/\/www\.google\.com\/maps\/dir\//g)??[]).length,3);
  for(const place of ['Tour Eiffel','Château de Versailles','Palais des Papes','Promenade des Anglais'])assert.ok(setup.text.includes(place));
  const parts=setup.text.split('\n').filter(line=>line.startsWith('https://www.google.com/maps/dir/')).map(line=>new URL(line));
  const ordered=[];
  for(const part of parts){const points=[part.searchParams.get('origin'),...(part.searchParams.get('waypoints')??'').split('|').filter(Boolean),part.searchParams.get('destination')];ordered.push(...(ordered.length?points.slice(1):points));}
  assert.deepEqual(ordered,['48.8584,2.2945','48.8738,2.295','48.8606,2.3364','48.853,2.3499','48.8049,2.1204','47.0225,4.8386','45.7578,4.8322','43.6082,3.8793','43.9508,4.8075','43.6944,7.2619']);
  assert.equal(new URL(setup.url).origin,'https://www.google.com');
  assert.ok(page.indexOf('id="share"')<page.indexOf('id="status"'));
  assert.ok(page.indexOf('id="haptic"')<page.indexOf('id="status"'));
  assert.doesNotMatch(page,/getLocation\(|\.notify\(|\.openExternal\(|\/api\//);
});

test('Fixture setup escapes a script-closing session without changing the selected share text',()=>{
  const session='TEST ONLY </script><script>invalid</script>';
  const page=shareFixturePage(session),setup=JSON.parse(page.match(/const setup=(.+);/)[1]);
  assert.equal(setup.session,session);
  assert.equal((page.match(/<script>/g)??[]).length,1);
  assert.equal((page.match(/<\/script>/g)??[]).length,1);
});
