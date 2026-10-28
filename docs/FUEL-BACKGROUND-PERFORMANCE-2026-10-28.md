# Fuel background performance — 28 October 2026

The presentation follow-up passes the strict **47/47-suite gate** and the repeated **four-window 6× CPU stress diagnostic**. Its final native run passes **five fuel windows and 18 genuine Gboard events: 15.6 ms median, 76.1 ms p95/maximum**, below the unchanged 100 ms limit, with zero reported Long Tasks in those windows and their 1,200 ms tails. **The Z Fold was not queried or changed; this candidate's ordinary-phone update and retest remain open.**

## What was simplified

Runtime commit `aed7796` makes three bounded reductions:

- Publish the first absent fuel result and a real source withdrawal, then suppress duplicate null publications. Update the dedup state before callbacks to preserve reentrant acceptance and later withdrawal. Non-null results retain normal publication.
- When navigation snapshots hold the same canonical JSON result reference, skip serializing that result twice. Distinct objects retain the deep-comparison fallback; no object-freezing mechanism was added.
- Skip restaurant validity-context construction when no result/captured context exists. Actual sources and explicit actions retain context/expiry validation.

Source withdrawal, expiry/cancellation, current-context checks and explicit Apply remain protected. No dependency or broad rendering rewrite was added. The changed modules are fuel UI `867db0ad`, navigation context `e4d34a32` and restaurant search `80a17f67`; shell `7550b096` binds them. App `a542b3a1` and motion `8b9a8a00` are unchanged. [Verification JSON](assets/fuel-background-performance-2026-10-28/verification.json) records full hashes and receipts.

## Changed files

- Runtime: `public/fuel-ui.mjs`, `public/navigation-stop-context.mjs`, `public/restaurant-search-ui.mjs`.
- Regression coverage: `tests/profile-controller-defaults.test.mjs`, `tests/navigation-stop-context.test.mjs`.
- Browser checks and setup: `scripts/input-latency-browser-check.mjs`, `scripts/browser-navigation.mjs`.
- Cache/evidence: `public/sw.js`, `public/shell-manifest.json`, `docs/EXPERIENCE-ROADMAP.md`, this report and its JSON/two screenshots under `docs/assets/fuel-background-performance-2026-10-28/`.

## Final native result

The **API 35 emulator QA beta7, code 20261031** uses a **TEST ONLY 20,000-point provider fixture**, 720×1600/density 280, with Gboard visible at 412×550 CSS. Actual native taps replace selected text, then cover burst and resumed entry after pauses above 750 ms. Receipts verify one trusted input per tap, exact next-frame values, original node/focus and observer support.

| Window | Inputs | Median | p95 / maximum | Reported Long Tasks |
| --- | ---: | ---: | ---: | ---: |
| Starting fuel, first | 4 | 29.05 ms | 76.1 ms | 0 |
| Starting fuel, repeated | 4 | 17.15 ms | 23.1 ms | 0 |
| Consumption | 3 | 19.70 ms | 30.0 ms | 0 |
| Reserve | 3 | 11.30 ms | 17.3 ms | 0 |
| Capacity control | 4 | 12.70 ms | 21.8 ms | 0 |

The metric runs from input-event timestamp to next `requestAnimationFrame`, including dispatch delay; it measures a rendering opportunity, not paint or touch-to-photon. Following-frame maximum is 83.2 ms. Observation windows last 2.54–3.26 seconds, including 1,200 ms post-sequence tails. Zero applies to those windows only. These numbers are not a controlled code-only comparison with older runs.

A setup tap missed the fuel field; its 20-second wait failed **before any measured window**. Setup was corrected without runtime or threshold changes. One measured run then passed; no native timing reruns were made. The retained post-run receipt binds **20 parsed loaded modules** directly to the final gate. App/motion/shell hashes remain equal before/after all five windows; a separate full pre-run module object was not retained.

Explicit Apply confirms 20 L fuel, 55 L capacity, 6 L/100 km, 5 L reserve and an approximate **250 km** range. It does not confirm a reachable station or live price.

| Repeated entry, actual Gboard | After explicit Apply |
| --- | --- |
| <img src="assets/fuel-background-performance-2026-10-28/emulator-level-2-after.png" alt="Actual emulator fuel entry showing 20.0 with Gboard visible" width="240"> | <img src="assets/fuel-background-performance-2026-10-28/emulator-fuel-applied.png" alt="Applied assumptions and approximate 250 km range" width="240"> |

## Full gate and preserved failures

Clean gate revision `c22d162` passes **611 browser groups, 3,242 Node tests (zero failures/skips/cancellations), 51 commands**, lint, both typechecks, build and source/served parity. Final input matrix: 15 groups, 20 field families, 162 samples, median 8.2 ms, p95 13.4 ms, maximum 42.1 ms; zero errors/violations. Genuine reading waits remain 180,017/300,022 ms.

**Whole browser scenarios still record eight Long Tasks:** dense 6/max 438 ms, ordinary 2/max 58 ms, across setup/route/Apply work. Both 2,500 ms mounted-form idle-tail checks pass. This is not all-idle or whole-flow zero-task acceptance.

The [earlier 51 ms stress finding](FUEL-INPUT-PERFORMANCE-2026-10-28.md) stays unchanged. The first new candidate retained **two 50 ms tasks**; sampled profiles associated them with navigation serialization and redundant restaurant context, with inferred-clock/sampling uncertainty. After the extra reductions, the original 6× CPU/20,000-point diagnostic passes 4 windows/14 inputs, max 17.7 ms, zero writes/tasks, with 1,200 ms tails. Red behavior regressions remain preserved; 88 focused tests pass.

The first full gate stopped after 10/47 suites on IGN-busy timeline setup. A no-network synthetic-upstream check of the actual adapter confirmed its pacing boundary; helper `c22d162` adds 125 ms between address selections without changing retries, timeouts, assertions or performance limits. Exact failed-request intervals were not recorded. The replacement 47/47 result is a complete run, not a stitched green.

## Remaining boundaries

Only the isolated emulator QA artifact was built. Physical-device actions are **zero**; ordinary-phone packaging/install/retest, prior phone strict-window findings and beta7 Maps/fold proof remain open. Authentic providers, hosting/TLS lifecycle, iOS, production operations and uncoached-traveller acceptance are unaccepted. No production deployment occurred. Owned emulator, fixture and forward were stopped/removed; unrelated processes were untouched. Public files exclude private hosts, identifiers, GPS, key material and raw profiles.
