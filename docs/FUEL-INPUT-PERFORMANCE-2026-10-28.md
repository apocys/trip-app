# Fuel-input performance — 28 October 2026

The unapplied-fuel autosave fix passes the strict **47/47-suite automated gate** and all **five native emulator fuel windows**. The native run records **18 genuine Gboard input events: 10.65 ms median, 38.5 ms p95/maximum**, with zero reported Long Tasks in the measured windows. **The physical phone was left untouched; its beta6 update and retest remain pending.**

## What changed

Unapplied departure-fuel edits no longer serialize the complete trip through the generic autosave listener. The guard uses `Event.composedPath()` because changing the mode can detach the original event target. Explicit Apply, direct persisted controls, already-pending saves and pagehide retain their behavior. No dependency was added.

Fix `6f4b80e` is tested on clean `2318022` (Chrome metadata update). App `a542b3a1`, motion `8b9a8a00` and shell `1138348f` bind to the complete hashes in [verification.json](assets/fuel-input-performance-2026-10-28/verification.json). All **17 parsed, loaded emulator modules** directly match the completed gate's source hashes.

## Native result and method

This is an **Android API35 emulator QA build with a TEST ONLY 20,000-point provider fixture**, at 720×1600, density 280, and a 412×550 CSS viewport with Gboard visible. The metric starts at the input event's timestamp and ends at the next `requestAnimationFrame`, including dispatch delay. It measures a rendering opportunity, **not screen paint or touch-to-photon**. The unchanged limit is 100 ms.

| Window | Inputs | Median | p95 / maximum | Reported Long Tasks |
| --- | ---: | ---: | ---: | ---: |
| Starting fuel, first | 4 | 9.20 ms | 12.5 ms | 0 |
| Starting fuel, repeated | 4 | 13.85 ms | 38.5 ms | 0 |
| Consumption | 3 | 10.70 ms | 17.6 ms | 0 |
| Reserve | 3 | 11.30 ms | 15.2 ms | 0 |
| Capacity control | 4 | 10.90 ms | 12.9 ms | 0 |

Each window replaces selected text using actual Gboard taps, then covers burst entry and resumed entry after an observed pause above 750 ms. Receipts confirm one trusted input per tap, no dropped/extra events, the exact value at the next frame, and retained node/focus. Long Task observer support was checked; zero applies only to these declared 1.65–1.99-second windows. The following-frame maximum is 67.4 ms. A harness SyntaxError occurred before measurement; its receipt is preserved. After correcting setup, there was **one successful measured run, with no timing retries**.

Explicit Apply retained **20 L fuel, 55 L capacity, 6 L/100 km and 5 L reserve**, displayed confirmation and an approximate **250 km** range. This calculation does not confirm a reachable station or current price.

| Repeated entry, Gboard visible | After explicit Apply |
| --- | --- |
| <img src="assets/fuel-input-performance-2026-10-28/emulator-level-2-after.png" alt="Emulator starting fuel field showing 20.0 with Gboard visible" width="240"> | <img src="assets/fuel-input-performance-2026-10-28/emulator-fuel-applied.png" alt="Applied fuel assumptions showing approximate 250 km range and confirmation" width="240"> |

## Automated gate and retained diagnostic finding

The terminal gate passes **609 browser groups, 3,231 Node tests (zero failures/skips), 51 commands, lint, both TypeScript checks, build and served/source parity**. Its input matrix has 13 groups, 20 field families and 162 observations; maximum 37.8 ms, zero errors/violations. Genuine 180,013/300,015 ms reading waits remain intact. The final gate receipt SHA-256 begins `135e2e6f`; native summary begins `b26074d5`. Full hashes and per-window receipt hashes are in the JSON.

The regression history remains visible: original code made **two extra session writes**; the intermediate detached-target guard still made **one extra write**. In a separate desktop **6× CPU stress diagnostic**, seven full-session saves (reported serialized length 767,387 each) became zero saves. The intermediate run retained 50 ms; the final source still retained **one 51 ms task**, about 1,138 ms after the last key. That stress run is **not all-green**.

Existing sampled profiles strongly attribute the remaining task to deferred fuel presentation cascading into energy/fuel and overnight rendering. Clock alignment is inferred, with no shared-clock anchor; sampled boundaries and profiler inflation remain uncertain. The next scoped improvement is to suppress unchanged presentation publication while preserving source withdrawal, expiry/context/cancellation invalidation and explicit-action checks. This follow-up is not implemented. The diagnostic does not establish the cause of all four prior phone Long Tasks.

## Open acceptance

Signed non-debuggable **beta6, code 20261030**, and private QA code 20261029 are built with the existing beta signer and phone service configuration. The busy phone was not queried or updated in this run. The [27 October physical-phone findings](ZFOLD-ACCEPTANCE-2026-10-27.md), including four strict-window failures, remain unchanged. New emulator evidence does not replace them or repeat the earlier Maps/fold acceptance on beta6.

The emulator uses a separate temporary fixture (45-day CA, 30-day leaf); it does not repair the original phone gateway's TLS lifecycle. Physical beta6, authentic commercial providers, production operations, iOS and uncoached-traveller acceptance remain open. No production deployment was performed in this run. Public evidence excludes private hosts, device/process identifiers, GPS, key material and raw profiles.
