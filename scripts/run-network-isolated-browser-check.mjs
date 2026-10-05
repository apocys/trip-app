#!/usr/bin/env node
/** TEST ONLY: run a browser check in a fresh no-egress network namespace. */
import {spawn} from 'node:child_process';
import {access} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const CLEANUP_GRACE_MS = 5000;
const GROUP_POLL_MS = 25;

export const quoteForBash = value => `'${String(value).replaceAll("'", "'\\''")}'`;

export function parseTimeout(value) {
  const timeoutMs = Number.parseInt(value ?? '240000', 10);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error(`invalid NETWORK_ISOLATED_BROWSER_TIMEOUT_MS: ${value}`);
  }
  return timeoutMs;
}

export function buildNetworkNamespaceCommand(target, args = []) {
  return [
    'set -euo pipefail',
    'ip link set lo up',
    'ip link add dummy0 type dummy',
    'ip addr add 198.18.0.1/32 dev dummy0',
    'ip link set dummy0 up',
    'printf "network namespace interfaces:\\n"',
    'ip -br addr',
    'printf "network namespace routes:\\n"',
    'ip route',
    ['node', target, ...args].map(quoteForBash).join(' '),
  ].join('; ');
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function signalProcessGroup(pid, signal) {
  if (!pid) return false;
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    if (error?.code === 'ESRCH') return false;
    throw error;
  }
}

function processGroupExists(pid) {
  return signalProcessGroup(pid, 0);
}

async function waitForProcessGroupExit(pid, timeoutMs = CLEANUP_GRACE_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!processGroupExists(pid)) return true;
    await delay(GROUP_POLL_MS);
  }
  return !processGroupExists(pid);
}

async function terminateProcessGroup(pid, firstSignal = 'SIGTERM') {
  if (!pid) return true;
  signalProcessGroup(pid, firstSignal);
  if (await waitForProcessGroupExit(pid, CLEANUP_GRACE_MS)) return true;
  signalProcessGroup(pid, 'SIGKILL');
  return waitForProcessGroupExit(pid, CLEANUP_GRACE_MS);
}

async function main() {
  const [, , script, ...args] = process.argv;
  if (!script) {
    console.error('usage: node scripts/run-network-isolated-browser-check.mjs <script> [args...]');
    process.exit(2);
  }

  let timeoutMs;
  try {
    timeoutMs = parseTimeout(process.env.NETWORK_ISOLATED_BROWSER_TIMEOUT_MS);
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }

  const target = path.resolve(script);
  try {
    await access(target);
  } catch {
    console.error(`network-isolated browser check target not found: ${target}`);
    process.exit(2);
  }

  const command = buildNetworkNamespaceCommand(target, args);
  const child = spawn('unshare', ['-n', 'bash', '-lc', command], {
    cwd: process.cwd(),
    env: process.env,
    detached: true,
    stdio: 'inherit',
  });

  let settled = false;
  let timedOut = false;
  let interruptedSignal = null;
  let cleanupPromise = null;

  const cleanupChildGroup = async signal => {
    if (!child.pid) return true;
    cleanupPromise ??= (async () => {
      try {
        return await terminateProcessGroup(child.pid, signal);
      } catch (error) {
        console.error(`failed to clean network-isolated child process group: ${error.message}`);
        return false;
      }
    })();
    return cleanupPromise;
  };

  const timeout = setTimeout(() => {
    if (settled) return;
    timedOut = true;
    console.error(`network-isolated browser check timed out after ${timeoutMs}ms; terminating child process group`);
    void cleanupChildGroup('SIGTERM');
  }, timeoutMs);
  timeout.unref();

  const forward = signal => {
    if (settled) return;
    interruptedSignal = signal;
    console.error(`network-isolated browser check forwarding ${signal} to child process group`);
    void cleanupChildGroup(signal);
  };
  const forwardSigint = () => forward('SIGINT');
  const forwardSigterm = () => forward('SIGTERM');
  process.once('SIGINT', forwardSigint);
  process.once('SIGTERM', forwardSigterm);

  child.on('error', error => {
    settled = true;
    clearTimeout(timeout);
    process.removeListener('SIGINT', forwardSigint);
    process.removeListener('SIGTERM', forwardSigterm);
    console.error(`failed to start network-isolated browser check: ${error.message}`);
    process.exit(1);
  });

  child.on('exit', async (code, signal) => {
    settled = true;
    clearTimeout(timeout);
    process.removeListener('SIGINT', forwardSigint);
    process.removeListener('SIGTERM', forwardSigterm);

    let cleanupOk = true;
    if (timedOut || interruptedSignal || signal) {
      cleanupOk = await cleanupChildGroup(timedOut ? 'SIGTERM' : (interruptedSignal ?? signal));
      if (!cleanupOk) {
        console.error('network-isolated browser check failed to clean child process group');
        process.exit(1);
      }
    }

    if (timedOut) {
      console.error('network-isolated browser check failed after timeout');
      process.exit(124);
    }
    if (signal) {
      console.error(`network-isolated browser check terminated by ${signal}`);
      process.exit(1);
    }
    if (interruptedSignal) {
      console.error(`network-isolated browser check interrupted by ${interruptedSignal}`);
      process.exit(interruptedSignal === 'SIGINT' ? 130 : 143);
    }
    process.exit(code ?? 1);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
