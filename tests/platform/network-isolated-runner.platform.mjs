import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {access, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {ownedDescendantSource} from './network-isolated-fixtures.mjs';

const runner = path.resolve('scripts/run-network-isolated-browser-check.mjs');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const WAIT_TIMEOUT_MS = 15000;
const FIXTURE_READY_TIMEOUT_MS = 5000;
const CLEANUP_GRACE_MS = 250;

function killPid(pid, signal = 'SIGTERM') {
  if (!pid) return false;
  try {
    process.kill(pid, signal);
    return true;
  } catch (error) {
    if (error?.code === 'ESRCH') return false;
    throw error;
  }
}

async function terminatePid(pid) {
  if (!pid) return;
  killPid(pid, 'SIGTERM');
  await delay(CLEANUP_GRACE_MS);
  killPid(pid, 'SIGKILL');
}

function waitForExit(child, {timeoutMs = WAIT_TIMEOUT_MS, label = 'child process', cleanup} = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
      fn(value);
    };
    const onExit = (code, signal) => finish(resolve, {code, signal});
    const onError = error => finish(reject, new Error(`${label} failed to start: ${error.message}`));
    const timer = setTimeout(() => {
      void cleanup?.();
      finish(reject, new Error(`${label} did not exit within ${timeoutMs}ms`));
    }, timeoutMs);
    timer.unref();
    child.once('exit', onExit);
    child.once('error', onError);
  });
}

async function requireExecutable(file) {
  try {
    await access(file);
  } catch {
    throw new Error(`explicit Linux network namespace gate requires ${file}`);
  }
}

async function requirePlatformGate() {
  assert.equal(process.platform, 'linux', 'explicit network namespace platform gate requires Linux');
  assert.equal(process.getuid?.(), 0, 'explicit network namespace platform gate requires root');
  await requireExecutable('/usr/bin/unshare');
  await requireExecutable('/usr/bin/ip');
}

async function waitForJsonFile(file, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { return JSON.parse(await readFile(file, 'utf8')); } catch { await delay(25); }
  }
  throw new Error(`json readiness file was not written: ${file}`);
}

function cleanupOwnedProcesses(...getPids) {
  return async () => {
    const pids = getPids.flatMap(getPid => {
      const value = typeof getPid === 'function' ? getPid() : getPid;
      return Array.isArray(value) ? value : [value];
    }).filter(pid => Number.isInteger(pid) && pid > 0);
    for (const pid of pids) await terminatePid(pid);
  };
}

async function assertPidLive(pid, label) {
  assert.equal(Number.isInteger(pid) && pid > 0, true, `${label} pid must be a positive integer`);
  try {
    process.kill(pid, 0);
  } catch (error) {
    throw new Error(`${label} pid ${pid} is not live before runner action: ${error.message}`);
  }
}

function runFixture(fixture, args = [], env = {}) {
  const child = spawn(process.execPath, [runner, fixture, ...args], {
    cwd: path.resolve('.'),
    env: {...process.env, ...env},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  return {child, output: () => ({stdout, stderr})};
}

async function markerSurvivors(marker) {
  const ps = spawn('ps', ['-eo', 'pid,args'], {stdio: ['ignore', 'pipe', 'pipe']});
  let stdout = '';
  let stderr = '';
  ps.stdout.on('data', chunk => { stdout += chunk; });
  ps.stderr.on('data', chunk => { stderr += chunk; });
  const exit = await waitForExit(ps, {label: 'process survivor probe', cleanup: () => terminatePid(ps.pid)});
  assert.deepEqual(exit, {code: 0, signal: null}, `process survivor probe failed closed: ${stderr}`);
  return stdout.split('\n').filter(line => line.includes(marker) && !line.includes('ps -eo pid,args'));
}

test('explicit Linux network namespace platform gate is available', async () => {
  await requirePlatformGate();
});

test('network-isolated runner preserves success and ordinary child failures', async t => {
  await requirePlatformGate();
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trip-runner-basic-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const fixture = path.join(dir, 'basic.mjs');
  await writeFile(fixture, "const code = Number.parseInt(process.argv[2] ?? '0', 10); process.exit(code);\n");

  const success = runFixture(fixture, ['0']);
  t.after(cleanupOwnedProcesses(() => success.child.pid));
  assert.deepEqual(await waitForExit(success.child, {label: 'success runner', cleanup: () => terminatePid(success.child.pid)}), {code: 0, signal: null});
  const failure = runFixture(fixture, ['7']);
  t.after(cleanupOwnedProcesses(() => failure.child.pid));
  assert.deepEqual(await waitForExit(failure.child, {label: 'failure runner', cleanup: () => terminatePid(failure.child.pid)}), {code: 7, signal: null});
});

test('network-isolated runner preserves timeout exit 124 and cleans ignoring descendants', async t => {
  await requirePlatformGate();
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trip-runner-timeout-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const marker = `trip-runner-timeout-${process.pid}`;
  const fixture = path.join(dir, 'timeout.mjs');
  const readyFile = path.join(dir, 'timeout-child-ready.json');
  const pidfile = path.join(dir, 'timeout.json');
  const childSource = ownedDescendantSource({marker, readyFile, signals: ['SIGTERM']});
  await writeFile(fixture, `
import {spawn} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
const child = spawn(process.execPath, ['-e', ${JSON.stringify(childSource)}], {stdio: 'ignore'});
process.title = ${JSON.stringify(marker)};
process.on('SIGTERM', () => {});
let childReady;
const deadline = Date.now() + ${FIXTURE_READY_TIMEOUT_MS};
while (!childReady) {
  try { childReady = JSON.parse(readFileSync(${JSON.stringify(readyFile)}, 'utf8')); } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
  if (!childReady && Date.now() >= deadline) throw new Error('owned child readiness timed out');
}
writeFileSync(${JSON.stringify(pidfile)}, JSON.stringify({leader: process.pid, child: child.pid, childReady, handlersInstalled: true}));
setInterval(() => {}, 1000);
`);

  const run = runFixture(fixture, [], {NETWORK_ISOLATED_BROWSER_TIMEOUT_MS: '300'});
  let readiness;
  t.after(cleanupOwnedProcesses(() => [run.child.pid, readiness?.leader, readiness?.child]));
  readiness = await waitForJsonFile(pidfile);
  assert.equal(readiness.handlersInstalled, true);
  assert.equal(readiness.childReady.pid, readiness.child);
  assert.equal(readiness.childReady.marker, marker);
  await assertPidLive(readiness.child, 'owned descendant');
  assert.deepEqual(await waitForExit(run.child, {label: 'timeout runner', cleanup: () => terminatePid(run.child.pid)}), {code: 124, signal: null});
  await delay(100);
  assert.deepEqual(await markerSurvivors(marker), []);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  test(`network-isolated runner returns nonzero on external ${signal} and cleans descendants`, async t => {
    await requirePlatformGate();
    const dir = await mkdtemp(path.join(os.tmpdir(), `trip-runner-${signal.toLowerCase()}-`));
    t.after(() => rm(dir, {recursive: true, force: true}));
    const marker = `trip-runner-${signal.toLowerCase()}-${process.pid}`;
    const fixture = path.join(dir, 'termtrap.mjs');
    const readyFile = path.join(dir, 'termtrap-child-ready.json');
    const pidfile = path.join(dir, 'termtrap.json');
    const childSource = ownedDescendantSource({marker, readyFile, signals: ['SIGTERM', 'SIGINT']});
    await writeFile(fixture, `
import {spawn} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
const child = spawn(process.execPath, ['-e', ${JSON.stringify(childSource)}], {stdio: 'ignore'});
process.title = ${JSON.stringify(marker)};
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
let childReady;
const deadline = Date.now() + ${FIXTURE_READY_TIMEOUT_MS};
while (!childReady) {
  try { childReady = JSON.parse(readFileSync(${JSON.stringify(readyFile)}, 'utf8')); } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
  if (!childReady && Date.now() >= deadline) throw new Error('owned child readiness timed out');
}
writeFileSync(${JSON.stringify(pidfile)}, JSON.stringify({leader: process.pid, child: child.pid, childReady, handlersInstalled: true}));
setInterval(() => {}, 1000);
`);

    const run = runFixture(fixture, [], {NETWORK_ISOLATED_BROWSER_TIMEOUT_MS: '20000'});
    let readiness;
    t.after(cleanupOwnedProcesses(() => [run.child.pid, readiness?.leader, readiness?.child]));
    readiness = await waitForJsonFile(pidfile);
    assert.equal(readiness.handlersInstalled, true);
    assert.equal(readiness.childReady.pid, readiness.child);
    assert.equal(readiness.childReady.marker, marker);
    await assertPidLive(readiness.child, 'owned descendant');
    process.kill(run.child.pid, signal);
    const exit = await waitForExit(run.child, {label: `${signal} runner`, cleanup: () => terminatePid(run.child.pid)});
    assert.equal(exit.signal, null);
    assert.equal(exit.code, signal === 'SIGINT' ? 130 : 143);
    await delay(100);
    assert.deepEqual(await markerSurvivors(marker), []);
  });
}
