import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {buildNetworkNamespaceCommand, parseTimeout, quoteForBash} from '../scripts/run-network-isolated-browser-check.mjs';
import {ownedDescendantSource} from './platform/network-isolated-fixtures.mjs';

function waitForExit(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('generated-source syntax check did not exit within 5000ms'));
    }, 5000);
    timeout.unref();
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      resolve({code, signal});
    });
    child.once('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

async function nodeCheckSource(source) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trip-runner-source-'));
  const file = path.join(dir, 'child.mjs');
  await writeFile(file, source);
  const child = spawn(process.execPath, ['--check', file], {stdio: ['ignore', 'pipe', 'pipe']});
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const exit = await waitForExit(child);
  await rm(dir, {recursive: true, force: true});
  return {...exit, stdout, stderr};
}

test('runner validates explicit timeout values', () => {
  assert.equal(parseTimeout(undefined), 240000);
  assert.equal(parseTimeout('300'), 300);
  assert.throws(() => parseTimeout('0'), /invalid NETWORK_ISOLATED_BROWSER_TIMEOUT_MS/);
  assert.throws(() => parseTimeout('NaN'), /invalid NETWORK_ISOLATED_BROWSER_TIMEOUT_MS/);
});

test('runner quotes namespace command arguments without shell injection', () => {
  const command = buildNetworkNamespaceCommand('/tmp/check file.mjs', ["alpha'beta", 'plain']);
  assert.match(command, /'node' '\/tmp\/check file\.mjs' 'alpha'\\''beta' 'plain'/);
  assert.equal(quoteForBash("a'b"), "'a'\\''b'");
});

test('owned descendant fixture source is valid JavaScript and preserves literal marker', async () => {
  const marker = 'trip-runner-owned-syntax';
  const source = ownedDescendantSource({marker, readyFile: '/tmp/trip-runner-owned-syntax.json', signals: ['SIGTERM', 'SIGINT']});
  assert.match(source, /process\.title="trip-runner-owned-syntax"/);
  assert.doesNotMatch(source, /process\.title=\$"/);
  assert.deepEqual(await nodeCheckSource(source), {code: 0, signal: null, stdout: '', stderr: ''});
});

test('old false-green owned descendant syntax fails the generated-source parser guard', async () => {
  const badSource = 'process.title=$"trip-runner-owned-syntax";setInterval(()=>{},1000);';
  assert.match(badSource, /process\.title=\$"/);
  const check = await nodeCheckSource(badSource);
  assert.equal(check.code, 1);
  assert.match(check.stderr, /SyntaxError: Unexpected string/);
});
