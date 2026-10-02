import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../Miloroute/TripWebView.swift', import.meta.url), 'utf8');
const bridge = source.match(/private static let bridge = """\n([\s\S]*?)\n    """/)?.[1];
assert.ok(bridge, 'Use the actual injected iOS bridge');

function harness({ active = false, mainFrame = true } = {}) {
  const calls = [];
  const window = {
    webkit: { messageHandlers: { miloroute: { postMessage: message => {
      calls.push(message);
      return Promise.resolve({ cleared: true, id: 'miloroute.trip-reminder' });
    } } } },
  };
  window.top = mainFrame ? window : {};
  const navigator = { userActivation: { isActive: active } };
  vm.runInNewContext(bridge, { window, navigator });
  return { window, navigator, calls };
}

test('iOS reminder cancellation requires a fresh gesture and posts only its action', async () => {
  const h = harness();
  await assert.rejects(h.window.MilorouteNative.cancelReminder(), /button/);
  assert.equal(h.calls.length, 0);
  h.navigator.userActivation.isActive = true;
  const result = await h.window.MilorouteNative.cancelReminder();
  assert.equal(result.cleared, true);
  assert.equal(result.id, 'miloroute.trip-reminder');
  assert.equal(JSON.stringify(h.calls), '[{"action":"cancelReminder"}]');
  h.navigator.userActivation.isActive = false;
  await assert.rejects(h.window.MilorouteNative.cancelReminder(), /button/);
  assert.equal(h.calls.length, 1);
});

test('iOS adapter stays frozen, exposes existing capabilities and never enters subframes', () => {
  const h = harness();
  assert.equal(Object.isFrozen(h.window.MilorouteNative), true);
  assert.equal(Object.isFrozen(h.window.MilorouteNative.supports), true);
  assert.equal(JSON.stringify(h.window.MilorouteNative.supports), '["location","locationWatch","share","notifications","haptics","external"]');
  assert.equal(Object.getOwnPropertyDescriptor(h.window, 'MilorouteNative').writable, false);
  assert.equal(Object.getOwnPropertyDescriptor(h.window, 'MilorouteNative').configurable, false);
  assert.equal(harness({ active: true, mainFrame: false }).window.MilorouteNative, undefined);
});

test('iOS location shutdown retains its existing gesture-free revocation path', async () => {
  const h = harness();
  await h.window.MilorouteNative.cancelLocation();
  await h.window.MilorouteNative.stopLocationWatch({ watchId: 'owned-watch' });
  assert.equal(JSON.stringify(h.calls), '[{"action":"cancelLocation"},{"action":"stopLocationWatch","watchId":"owned-watch"}]');
  await assert.rejects(h.window.MilorouteNative.notify({ title: 'TEST ONLY' }), /button/);
  assert.equal(h.calls.length, 2);
});
