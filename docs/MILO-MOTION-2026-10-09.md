# Targeted Milo motion — bounded local evidence

Date: 9 October 2026. Baseline: `a9634bd`. Scope: original Milo artwork with contextual UI props, brief confirmed-input gestures, and semantic notification lifecycle. No dependency was added; no supplier, booking, price, rating or routing behavior was broadened.

## Delivered behavior

- Actual pending road, food, stay, fuel, EV and rest searches display distinct original vector props beside the existing rendered character. Source preparation follows its existing real stage. Props stop with the controller's playback state.
- Accepting an address/pin or swapping endpoints produces one 720 ms acknowledgement. Typing resets it immediately. Saved-route restoration does not trigger endpoint acknowledgements.
- Every toast sets info, success, warning or error semantics, including the icon and mascot state. Hiding cancels its gesture. A later notice owns its expiry, so an older timer cannot hide it.
- Existing visibility/reduced-motion/manual-pause/token guards apply to the new gestures. Fixed intrinsic sizes, external CSS and `data-milo-size` preserve layout and strict CSP compatibility. All three runtime additions are included in the offline shell manifest.
- The supplied PNG/WebP files are unchanged. New gestures are brief whole-image transforms; the props are vector overlays. This is not a claim of newly rigged 3D eating, pointing, head or wing actions.

## Verification completed

| Gate | Evidence |
| --- | --- |
| Original bug reproduced | Executed the exact `toast` implementation from `a9634bd` against a small DOM/timer harness: success → neutral retained `celebrate`, failing the new expected `notice` state. Local receipt: `work/milo-motion/baseline-toast-red.log`. |
| Scoped regressions | 57/57 tests pass across motion, notifications, motorway UI, stay comparison, restaurant search and location boundaries, sequential test execution. |
| Browser interaction | Six acceptance groups pass in one Chromium instance using TEST ONLY synthetic providers and actual controls. Address confirmation/typing/swap; held road request/cancel/late response; source loading/reduced still/cancel/unavailable; save success → neutral; storage failure → error; sampled frames/manual pause/no one-shot replay. |
| Responsive composition | Actual form captures at 320/390/690px; EN and FR unfolded capture; loading at 320/390/690px. No document overflow; cancel remains visible. |
| Scene sizing/pause | Deployed artboard resolves 154/48/40px widths correctly. Manual pause leaves zero running CSS animations and zero playing Milo images; resuming does not replay one-shots. |
| Mandatory release integration | `milo-motion` is registered in `scripts/release-gate.json` with six required groups. Its receipt contains named pass objects and 23 source hashes checked at start/end; the actual receipt passes `verifySuite`. The standard `QA_CHROMIUM_EXECUTABLE_PATH` path was exercised. Release-gate unit tests: 12/12 pass. |
| Independent integration checks | Integrating reviewer reports the full sequential Node suite 3099/3099, affected suite 360/360, and existing trip-simplicity browser regression 11/11 with zero errors and stable source hashes. These remain local/synthetic checks. |
| Static checks | Syntax/JSON/source hygiene: 569 files. TypeScript checks pass. `git diff --check` passes. Shell manifest verified/refreshed. |
| Asset integrity | Existing tests verify supplied poster/mobile checksums and source clip timings unchanged. |

Commands use the existing Node runtime (`/Users/apocys/.SentinelOS/node/bin/node`), the existing TypeScript compiler and the existing Playwright installation. No renderer batch, full release suite or concurrent browser fleet was launched. The broader release decision belongs to the integrating reviewer.

## Review artifacts

Local, ignored, synthetic evidence lives under `work/milo-motion/`:

- `route-loading-{320,390,690}.png`: real held road request with reserved map composition and active cancel control.
- `confirmed-address-{320,390,690}.png`, `confirmed-address-fr-690.png`: actual accepted addresses and layout.
- `rest-source-loading-390.png`, `rest-reduced-motion-390.png`, `rest-source-error-390.png`: real source state transitions with readable status/cancel.
- `saved-toast-390.png`, `neutral-after-success-390.png`, `storage-error-toast-390.png`: actual notification semantics through UI actions.
- `frame-{000,350,850,1550}.png`, `paused-artboard.png`: six contextual studies at large and small sizes and isolated gesture studies. The gesture row deliberately isolates the character transform; real notification icons are shown in the actual toast captures.
- `report.json`, `unit-check.log`, `browser-check.log`, `release-suite-verification.json`, `release-gate-tests.log`: machine/browser receipts. `frozen-manifest.json` binds source files and screenshot bytes for review.

These filenames are local evidence references, not publicly hosted assets or live supplier responses.

## Visual assessment and limits

The first 68/100 review found a real inherited loading-container size conflict; it was fixed. A later 87/100 review found a clipped review artboard; it was fixed. Final scoped visual verdict: **92/100**. Criteria: original character identity 10/10; contextual readability 9/10; composition and spacing 9.2/10; restrained timing 9/10; semantic clarity 9/10; cancellation/reduced-motion behavior 9.5/10. These are the implementer's bounded review scores against supplied artwork and actual app screenshots, not a general AAA or usability certification. Independent integration review is recorded below.

Physical-phone frame rate, battery behavior, keyboard/folding behavior, live-provider latency and uncoached traveller usability are unverified by this slice. No new production or native-device acceptance is claimed.

## Independent integration review

The integrating reviewer inspected the actual loading, settled source search, input, error-notice and sampled context images, and reviewed the state/cancellation code separately from the Astra implementation. Scoped visual verdict: **91/100**. Original character consistency: 10/10; context clarity: 8.5/10; composition: 9/10; restrained timing: 9/10; interaction and fallback correctness: 9/10. All scoped criteria exceed the requested 8/10 minimum. These are evidence-based design judgements, not a general AAA certification or uncoached usability result.

Integration verification passed with sequential execution: **3,099/3,099 full Node tests**, zero failed/skipped/cancelled; 360 affected tests (a subset of the full suite); the existing **11-group trip-simplicity browser regression**, zero page errors and stable source hashes; the **six-group motion suite**, accepted by the release verifier with 23 bound sources; 12 release-gate tests; lint and both typecheck projects. The dependency-free build passed, and all three new runtime files matched source, built and served bytes. The motion suite is now mandatory in the full release manifest (45 suites total). The complete 45-suite browser release gate was not rerun for this bounded motion change; historical October 6 receipts do not certify this new runtime.

The connected Z Fold still reported its lock screen during the integration run. No physical-phone pass, native update, frame-rate/battery measurement or live supplier acceptance is claimed. Browser captures cover 320/390/690 widths, EN/FR, reduced motion and keyboard-height simulation. Physical folding, OS text scaling, GPS and uncoached traveller acceptance remain open. Local work used one browser/test process at a time, with no asset-render batch or added runtime dependency.

[Sanitized integration receipt](assets/milo-motion-verification.json). Earlier source manifests remain historical evidence of the handoff; the integration receipt binds the published runtime and test files.
