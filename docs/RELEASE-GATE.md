# Reproducible automated checks

**Current checkpoint — 3 November 2026:** clean `fd5fe81` passes **3,386 Node tests, all 47 mandatory browser suites / 614 groups**, lint, both typechecks and exact build/served parity. All **758** executable fingerprints remain unchanged; **270** built runtime files and **204** served shell URLs match. The separately recorded **277-file hosted inventory** matches the gate's source hashes and complete build subset. [Current evidence, original reports/logs and scoped typing measurements](PRODUCTION-EVIDENCE-2026-11-03.md). This local automated pass does not accept authentic providers, root-proxy persistence, physical signed phones or production readiness.

**Historical Friday review — 13 October 2026:** [Ordered findings, repairs, 9/10 release bar and 16 October go/no-go](FRIDAY-RELEASE-REVIEW-2026-10-13.md). Clean runtime `aab345d` passed 3,131 Node tests, 593 browser groups / all 46 mandatory suites, lint, both typechecks and build/served parity. Authentic production motorway discovery, provider acceptance, signed phone and hosting evidence remain open. Earlier dated checkpoints below apply only to their recorded source hashes.

**Historical evidence — 5 October 2026:** locally accepted captured road-credit executable `75a58d92` passes [2,812 tests / 464 browser groups / all 27 suites](assets/map-attribution-release-verification.json), lint, both typechecks and build on 610 exact source hashes. [Exact lineage](assets/map-attribution-lineage.json) preserves the raw dirty receipt base and integrated commit parity. The [earlier clarity receipt](assets/easy-clarity-release-verification.json) remains historical on its original bytes. Isolated country/hotel work, authentic trips, signed phones, travellers and hosted production remain unaccepted.

**Historical installed-repair stage evidence:** The exact [full receipt](assets/installed-repair-release-verification.json) passes **2,404 Node tests and 412 browser groups across 23 suites**, lint on 462 files, both typechecks, isolated build/served parity and **587 unchanged executable fingerprints**. It retains dirty starting revision `240c3e9`; integration of identical executable bytes is not a clean-revision rerun. Runtime files: 230; served shell assets: 173. All four manual gate families remain unaccepted. [Scope](INSTALLED-APP-REPAIR.md), [raw lineage](assets/installed-repair-lineage.json). Earlier receipts retain dated scope.


This R23 stage gives repository verification one entry point and fresh, source-bound receipts. **A passing automated gate is not production acceptance.** Authentic suppliers, supported coverage, signed physical phones, traveller testing and hosted operations remain open in the [approved roadmap](PROJECT-REVIEW-2026-10-03.md) and [capability matrix](CAPABILITIES.md).

## Commands and toolchain

The dependency-free application still has no package install step. [The manifest](../scripts/release-gate.json) records the reviewed external tool versions and mandatory browser suites. Use Node **22.23.1** for these release commands. Ordinary application startup retains its Node 22-or-newer requirement.

```sh
npm run release:core
```

Core runs every root Node test, syntax/JSON/source-hygiene lint, an isolated build, exact runtime file/byte parity and every served service-worker shell URL. It asserts liveness HTTP200 and unconfigured production readiness HTTP503 without requesting upstream services. It leaves typecheck and browser acceptance explicitly **not run**; `automatedGatePassed` stays false.

```sh
# Set these to already provisioned tools; the runner never installs packages.
export TYPECHECK_TSC=/absolute/path/to/typescript/lib/tsc.js
export TYPECHECK_TYPE_ROOTS=/absolute/path/to/node_modules/@types
export PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs
export QA_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/full/chrome
npm run release:check
```

Full mode requires the recorded TypeScript, Node types, Playwright and full Chrome versions. It verifies that both the bundled Chromium and full Chrome launch before starting the checks. The existing suites use bundled Chromium; the installed-worker/BFCache scenario additionally uses full Chrome. Record the actual versions in each receipt. Missing tools or mismatched reviewed versions fail preflight; no typecheck/browser stage is silently skipped. Full Git history must contain `fc1d0d2:public/app.js`, used by the legacy-worker upgrade regression.

Full mode adds typecheck and these served scenarios, sequentially: guided planning, returning profile, stop source preparation, joint trip drafts, fresh fuel, sequential EV, Google detail isolation, chosen stop Change/Undo, road Recheck, timeline, interface, ordered navigation links, full navigation targets with measured browser text enlargement, deliberate GPS bridge behavior and installed-worker updates, storage access, coherent shell, sample history, saved meal policy, road-history integrity, planner capacity/rate recovery, next-stop arrival/contact/reservation context and installed same-release repair. Suppliers and sensors in these scenarios are **TEST ONLY**; receiving navigation apps and physical permissions are separate acceptance.

## Evidence and failures

Each invocation creates a new `work/release-gates/core-*` or `full-*` directory. `release-verification.json` retains source revision/dirty state, relevant application/native/test/tool/workflow/configuration hashes, actual tools, child exit/signal/timeout, log hashes, browser receipt hashes, current runtime/served hashes and outstanding manual gates. Documentation and retained historical receipts are outside the executable source fingerprint. The copy/build workspace stays inside that owned directory, so the developer's `dist/` and running preview remain untouched.

A failed or timed-out child fails the gate before its receipt is read. An old successful report cannot rescue it. Missing/malformed/empty reports, insufficient declared check counts, failed individual checks, runtime errors and stale/unknown source hashes fail. All supplied hash-map variants are checked. Repository source is recaptured at the end; concurrent edits invalidate the run. The worker suite temporarily changes its owned worker fixture and restores the exact bytes before the final comparison.

Commands default to a five-minute timeout; the manifest gives the hotel replacement/reading suites ten minutes to preserve their real three- and five-minute reading windows. Timeout or Ctrl-C/SIGTERM terminates its owned POSIX process group, then force-kills it even if the parent exits before an ignoring descendant. Logs remain available on failure. Built-server requests, listen and close are bounded separately. Operator/provider credentials are excluded from subprocess environments. Built-server probes stay on loopback and do not establish traffic, prices, booking, GPS or upstream health.

## GitHub and release decision

[Core contracts](../.github/workflows/core-contracts.yml) runs the same core command on pushes to main, pull requests and manual dispatch, using an exact Node version and commit-pinned official actions. It has read-only repository permission, no deployment step and no package installation. Fresh logs/receipts are retained for 14 days even when a check fails. These settings follow [GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) and [Node setup](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs).

The hosted job is named **Core contracts (not release acceptance)**. Complete hosted typecheck/browser execution requires a separately provisioned reviewed toolchain; no additional packages or self-hosted-runner access were authorized by this stage. The full local command is mandatory before release, alongside these independent gates:

| Gate | Required current evidence |
| --- | --- |
| Authentic itinerary and coverage | Licensed dates/party-specific meals, stays, energy/tolls, legal access, payable scope, contact fallback and missing/expired source behavior. |
| Signed phones and handoff | Exact signed artifact/source/HTTPS origin; physical Android/iOS GPS, consent, notifications, fold/IME/process lifecycle; exact receiving destination/order and return. |
| Operations | Approved hosting/TLS/privacy, measured capacity and budgets, supplier outage, backup/restore and rollback. |
| Traveller and visuals | Uncoached supported tasks, correct understanding of uncertainty, accessibility and licensed identity/provider assets. |

Manual gates are always retained as `not-accepted`; this runner has no flag that self-approves them. `/api/readiness` and current product readiness semantics remain unchanged. See [production](PRODUCTION.md) and [Hermes handoff](HERMES-HANDOFF.md) for operator/account decisions.

## Recorded local acceptance — 4 October 2026

The [local receipt](assets/release-gate-local-verification.json) records **2,064 passing Node tests, 201 groups across all 14 declared browser suites, lint on 420 files, typecheck, 221 matching runtime files and 167 matching served shell URLs**. Sources were frozen before/after the run. Child-command time totals about 710 seconds on the recorded local machine; this is test execution time, not a production latency benchmark.

The runner's failure regressions include real failing/signalled/missing subprocesses, timeout descendants, interrupted commands/final scan, invalid receipts, changed sources and missing/extra/changed build assets. An actual missing-tool invocation emitted a failed receipt before any checks. The first broader run also exposed stale fuel/navigation harness expectations; the tests now open current Details and Customize controls, preserve exact reviewed Apply/popup/request-count checks, and assert the actual day-trip state. No product UI behavior was changed by those repairs.

The receipt was captured from a dirty implementation checkout and binds its exact file hashes. A [fresh clone core receipt](assets/release-gate-clean-core-verification.json) separately records clean commit `6003dde8a5d199d1fc7c654b98da6f47ec526912`: all 2,064 Node tests, lint, 221 runtime files and 167 served shell URLs pass on macOS arm64. Typecheck and browsers are explicitly not run in this core receipt.

[Remote CI status](assets/release-gate-ci-status.json): GitHub registered the workflow as active and repository Actions permissions are enabled, but manual dispatch returned HTTP422: **“Actions has been disabled for this user.”** No workflow run was created. The fresh-clone local result does not establish a Linux/GitHub pass. The account operator must resolve this account restriction, then run [Core contracts](https://github.com/apocys/trip-app/actions/workflows/core-contracts.yml) against the current commit. Complete hosted browser/typecheck provisioning, authentic suppliers and manual release acceptance remain open.

## Native text checkpoint — 4 October 2026

The [v130 source-bound full receipt](assets/native-text-release-verification.json) passes **2,076 Node tests, 243 groups across 15 mandatory browser suites, lint on 427 files, typecheck, 224 matching runtime files and 170 matching served shell URLs**. All executable source hashes remained unchanged. Fifteen original browser reports and selected screenshots are retained unchanged; the aggregate records its original receipt hash, dirty checkout and starting revision `98ba853`. [Native runtime and extra-browser evidence](NATIVE-TEXT-ACCESSIBILITY.md) have separate scopes. Manual gates remain `not-accepted`; this local result does not establish remote CI, a signed store release or live-provider/production acceptance.


## Selected native planner checkpoint — 4 October 2026

The [v131 complete receipt](assets/native-planner-release-verification.json) passes **2,078 Node tests, 243 groups across 15 browser suites, lint on 428 files, typecheck, 224 runtime files and 170 shell URLs**. All 553 executable files remain frozen, with exact source/build/served parity, unconfigured readiness HTTP503 and all manual gates `not-accepted`. The [original raw receipt](assets/native-planner-release-raw-verification.json), all 15 unchanged browser reports and two representative screenshots have [byte lineage](assets/native-planner-release-lineage.json). Starting revision `6501115` and dirty state are preserved; this is a source-bound local result, not hosted CI or production acceptance.

[Android Customize selected-road acceptance](ANDROID-PLANNER-TEXT.md) passes 83 native assertions and 25 initial regressions; [iOS Easy](IOS-PLANNER-TEXT.md) passes one genuine planner UI test with actual keyboard/default-largest-restored categories. The selected address/document/road remain intact, and a fixed SVG baseline repairs native pin-label clipping. Ordinary packaged artifacts exclude QA code/trust.

The [first complete attempt](assets/native-planner-first-full-failure-lineage.json) failed its touch reachability gate and is not rescued by earlier standalone evidence. A paced, center-directed gesture plus actual field-bounds assertion replaces the unpaced fling/counter candidate. The fresh complete run independently repeats every mandatory suite on the final source. Signed physical devices, real suppliers, receiving destinations and operations remain separate gates.

## Persistent restaurant quota checkpoint — 4 October 2026

The [unchanged full receipt](assets/restaurant-budget-release-verification.json) passes **2,089 Node tests, 243 groups across all 15 browser suites, lint on 429 files, typecheck, 224 runtime files and 170 shell URLs**. All 554 executable fingerprints remain stable during the run, with exact source/build/served parity; cache stays v131 because UI bytes are unchanged. The [stage receipt and byte lineage](assets/restaurant-budget-verification.json) retain all 15 original reports plus targeted RED/GREEN and local old-module downgrade evidence. The earlier full run was intentionally interrupted before the pacing repair and remains a failed, separately retained attempt.

Starting revision `90b1dd6` and dirty state are preserved. Both Compose recipes are additionally parsed using fixture configuration, without launching containers; their hashes are in the stage receipt because deployment files are outside the automated runner's executable fingerprint set. These checks do not close provider health/spending, distributed enforcement, hosted rollback or signed-phone gates. [Contract and operator setup](RESTAURANT-BUDGET.md).

## Storage-denial acceptance — 4 October 2026

The mandatory manifest now includes the 13-group storage-access suite. It covers actual EN/FR phone planner startup, address/map planning, failed and ordinary Save, reload/Open and both partial Clear cases. Workers are blocked in this suite; installed-worker acceptance remains its separate required suite. **2,095 Node tests, 256 browser groups across all 16 mandatory suites**, lint/typecheck and isolated build parity (224 runtime files, 170 served shell URLs). All 555 executable fingerprints remained frozen. The [original receipt](assets/storage-resilience-release-verification.json) and [byte lineage](assets/storage-resilience-lineage.json) retain all 16 browser reports and command logs unchanged. All manual gates remain not-accepted. This does not repair mixed-release A08 or certify authentic suppliers, signed physical phones, hosted CI or deployment.

## Coherent installed-shell checkpoint — 4 October 2026

**2,110 Node tests and 268 browser groups across all 17 mandatory suites pass**, plus lint/typecheck, 225 matching runtime files and 170 served shell URLs. All 560 executable fingerprints remain frozen. The manifest adds the 12-group installed shell-coherence suite alongside the existing update lifecycle suite. [Original receipt](assets/shell-coherence-release-verification.json), [all unchanged reports/logs](assets/shell-coherence-lineage.json), [maintenance and scope](SHELL-COHERENCE.md). Build and lint now verify exact shell manifest/cache bindings; public asset changes require `npm run shell:refresh`. Manual gates stay not-accepted.

## Planning-controls frozen local acceptance — 4 October 2026

**2,540 Node tests and 425 browser groups across all 24 mandatory suites**, lint, both typechecks and isolated source/build/served parity passed. All 599 executable fingerprints remained frozen; 232 runtime files and 174 served shell URLs matched. The manifest now includes basic Easy generation alongside all existing suites. [Receipt](assets/planning-limits-release-verification.json), [byte lineage/failed attempts](assets/planning-limits-lineage.json) and [scope/migration](PLANNING-SEARCH-LIMITS.md). Matching current runtime passed actual local Caddy 28-second application / unchanged 35-second proxy timing and late-authority rejection. A test-clock GPS assertion is repaired without changing native policy. Manual gates remain not-accepted; no signed, authentic, hosted CI or production approval.

## Cache-aware meal pacing acceptance — 4 October 2026

**2,551 Node tests and 425 browser groups across all 24 mandatory suites**, lint, both typechecks and isolated source/build/served parity passed. All 600 executable fingerprints remained frozen; 232 runtime files and 174 served shell URLs matched. [Scope](MEAL-SEARCH-PACING.md), [terminal receipt](assets/meal-pacing-release-verification.json), [exact retained lineage](assets/meal-pacing-lineage.json). Matching local Caddy passes. The eleven new focused cases preserve original authority/spend and supplier spacing. Long-trip composition, authentic suppliers, signed devices, hosted release and traveller acceptance remain open.

## Actual-branch meal admission/retry acceptance — 5 October 2026

**2,781 Node tests and 448 browser groups across all 26 mandatory suites**; lint, both typechecks and isolated build pass. All **609 executable fingerprints** stayed frozen; **233 runtime files and 174 served shell URLs** matched. [Terminal receipt](assets/meal-composition-admission-release-verification.json), [exact lineage](assets/meal-composition-admission-lineage.json). [Scope](MEAL-COMPOSITION-ADMISSION.md). Matching local Caddy passes; all manual gates remain unaccepted. Failed source snapshots stay immutable; no authentic/signed/hosted or production readiness is implied.

## Clearer choice, dated duration and provider timing basis — 5 October 2026

**2,804 Node tests / 456 browser groups / all 26 mandatory suites**, with lint, both typechecks, build and 609 unchanged executable fingerprints. [Receipt](assets/easy-clarity-release-verification.json), [lineage](assets/easy-clarity-lineage.json), [scope](EASY-CLARITY.md). Current local UI/contract acceptance only; all manual gates remain unaccepted.

## Captured road-credit mandatory scope

The full gate now includes 27 suites. `map-attribution` adds eight actual-adapter served groups for phone placement, provider switching, focused-link continuity, saved/replay source scope, reroute and Reset. Its suppliers/sensor are synthetic and tiles blocked; supplier rights and physical navigation remain manual gates. [Exact delivery](MAP-ATTRIBUTION.md).

## Local resource isolation

Let unrelated Docker builds and browser diagnostic jobs finish before starting the canonical full gate. Timing/budget tests deliberately retain tight TEST ONLY deadlines and real filesystem contention; independent heavyweight jobs on the same Mac can exhaust those deadlines conservatively. Keep the complete test set and strict totals unchanged. Run actual container/proxy acceptance against the same frozen bytes before or after the Node phase, and compare their fingerprints with the final receipt. This scheduling requirement does not establish hosted load or shutdown acceptance.
