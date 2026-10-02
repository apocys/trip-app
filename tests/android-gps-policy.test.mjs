import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../native/android/app/src/main/assets/bridge.js', import.meta.url), 'utf8');
function bridge() {
  const listeners = new Map(), timers = new Map(), sent = []; let next = 0, now = 0;
  const window = { location: { origin: 'https://trips.example.test' }, confirm: () => true,
    addEventListener: (name, callback) => listeners.set(name, callback), dispatchEvent: () => {} };
  window.top = window;
  vm.runInNewContext(source, { window, navigator: { userActivation: { isActive: true } }, Event: class {},
    setTimeout: (callback, delay) => { timers.set(++next, { callback, at: now + delay }); return next; },
    clearTimeout: id => timers.delete(id) });
  const port = { start() {}, close() {}, postMessage: message => sent.push(JSON.parse(message)), onmessage: null };
  listeners.get('message')({ data: { type: 'miloroute-native-channel', origin: window.location.origin }, origin: '', ports: [port] });
  port.onmessage({ data: '{"ready":true}' });
  return { window, timers, sent, reply: (value) => port.onmessage({ data: JSON.stringify(value) }),
    advance: delay => { now += delay; for (const [id, timer] of timers) if (timer.at <= now) { timers.delete(id); timer.callback(); } } };
}

test('Android location survives consent and permission before a fresh acquisition result', async () => {
  const h = bridge(); const request = h.window.MilorouteNative.getLocation(); const id = h.sent.at(-1).id;
  h.advance(29000); h.window.__milorouteNativeSuspend(); h.advance(1000);
  assert.equal(h.timers.size, 1, 'location remains pending after the old bridge deadline');
  h.reply({ ready: true }); h.advance(29000);
  h.reply({ id, result: { latitude: 48.8584, longitude: 2.2945, accuracy: 5, timestamp: 123 } });
  assert.equal((await request).accuracy, 5); assert.equal(h.timers.size, 0);
});

test('Android location still has a bounded 65-second guard and ignores late replies', async () => {
  const h = bridge(); const request = h.window.MilorouteNative.getLocation(); const id = h.sent.at(-1).id;
  const rejected = assert.rejects(request, /timed out/);
  h.advance(64999); assert.equal(h.timers.size, 1);
  h.advance(1); await rejected; assert.equal(h.timers.size, 0);
  h.reply({ id, result: { latitude: 48, longitude: 2, accuracy: 5 } }); assert.equal(h.timers.size, 0);
});

test('Longer GPS acquisition does not extend sharing or notification deadlines', async () => {
  const h = bridge(); const share = h.window.MilorouteNative.share({ text: 'A trip' });
  const notification = h.window.MilorouteNative.notify({ delaySeconds: 60 });
  const rejected = [assert.rejects(share, /timed out/), assert.rejects(notification, /timed out/)];
  h.advance(29999); assert.equal(h.timers.size, 2); h.advance(1);
  await Promise.all(rejected); assert.equal(h.timers.size, 0);
});

test('Disabled location is actionable and revocation cancels the longer GPS wait', async () => {
  const h = bridge(); const disabled = h.window.MilorouteNative.getLocation();
  h.reply({ id: h.sent.at(-1).id, error: { code: 'disabled', message: 'Turn on Location in Android settings, then try again.' } });
  await assert.rejects(disabled, error => error.code === 'disabled' && /Android settings/.test(error.message));
  const pending = h.window.MilorouteNative.getLocation(); h.advance(31000); h.window.__milorouteNativeRevoke();
  await assert.rejects(pending, error => error.code === 'cancelled'); assert.equal(h.timers.size, 0);
});
