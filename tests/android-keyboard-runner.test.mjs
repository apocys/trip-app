import test from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

function fixture(t, responses = {}) {
  const root = mkdtempSync(join(tmpdir(), 'miloroute-keyboard-guard-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const script = join(root, 'native/android/scripts/keyboard-runtime.mjs');
  mkdirSync(join(root, 'native/android/scripts'), {recursive: true});
  mkdirSync(join(root, 'server'), {recursive: true});
  copyFileSync(new URL('../native/android/scripts/keyboard-runtime.mjs', import.meta.url), script);
  writeFileSync(join(root, 'server/app.mjs'), 'export function createApp(){throw new Error("Test must stop before fixture startup");}\n');
  const calls = join(root, 'calls.jsonl'), adb = join(root, 'adb.mjs');
  writeFileSync(adb, `#!${process.execPath}\nimport{appendFileSync}from'node:fs';const a=process.argv.slice(2);appendFileSync(${JSON.stringify(calls)},JSON.stringify(a)+'\\n');const r=${JSON.stringify(responses)},k=a.slice(2).join(' ');if(!Object.hasOwn(r,k))process.exit(97);process.stdout.write(r[k]);\n`);
  chmodSync(adb, 0o755);
  return {
    run(args = ['--scenario', 'keyboard-rotation', '--phase', 'green'], overrides = {}) {
      return spawnSync(process.execPath, [script, ...args], {encoding: 'utf8', timeout: 10000,
        env: {...process.env, ANDROID_ADB: adb, ANDROID_SERIAL: '', MILOROUTE_PHYSICAL_KEYBOARD_TEST: '', ...overrides}});
    },
    calls() { return existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : []; },
  };
}

test('Physical keyboard runner rejects unsupported scenarios before contacting a device', t => {
  const f = fixture(t);
  for (const args of [[], ['--scenario', 'gps', '--phase', 'green'], ['--scenario', 'keyboard-rotation', '--phase', 'other']]) {
    const result = f.run(args);
    assert.notEqual(result.status, 0); assert.match(result.stderr, /Use only --scenario/);
    assert.deepEqual(f.calls(), []);
  }
});

test('Physical keyboard runner requires both explicit device selection and physical input opt-in', t => {
  const f = fixture(t);
  for (const env of [{ANDROID_SERIAL: 'test-phone'}, {MILOROUTE_PHYSICAL_KEYBOARD_TEST: '1'},
    {ANDROID_SERIAL: 'emulator-5554', MILOROUTE_PHYSICAL_KEYBOARD_TEST: '1'},
    {ANDROID_SERIAL: 'wrong serial', MILOROUTE_PHYSICAL_KEYBOARD_TEST: '1'}]) {
    const result = f.run(undefined, env);
    assert.notEqual(result.status, 0); assert.match(result.stderr, /explicit ANDROID_SERIAL/);
    assert.deepEqual(f.calls(), []);
  }
});

test('Physical keyboard runner refuses mismatching device identity before install or input', t => {
  const f = fixture(t, {'get-serialno': 'test-phone', 'shell getprop ro.product.model': 'other-model'});
  const result = f.run(undefined, {ANDROID_SERIAL: 'test-phone', MILOROUTE_PHYSICAL_KEYBOARD_TEST: '1'});
  assert.notEqual(result.status, 0); assert.match(result.stderr, /phone\/current user precondition/);
  assert.deepEqual(f.calls(), [['-s', 'test-phone', 'get-serialno'], ['-s', 'test-phone', 'shell', 'getprop', 'ro.product.model']]);
});
