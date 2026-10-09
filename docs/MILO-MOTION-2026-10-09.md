# Targeted Milo motion — bounded local evidence

**Current correction:** the three named external skills were read and applied in the source-pinned review below. The original delivery and integration sections are historical evidence for `5277f85`; their 3,099 full tests and 11 trip-simplicity groups were not rerun for this correction. Current results are 73 scoped tests and six browser groups plus deterministic temporal review.

Date: 9 October 2026. Baseline: `a9634bd`. Scope: original Milo artwork with contextual UI props, brief confirmed-input gestures, and semantic notification lifecycle. No dependency was added; no supplier, booking, price, rating or routing behavior was broadened.

## Delivered behavior

- Actual pending road, food, stay, fuel, EV and rest searches display distinct original vector props beside the existing rendered character. Source preparation follows its existing real stage. Props stop with the controller's playback state.
- Accepting an address/pin or swapping endpoints produces one acknowledgement (originally 720 ms; corrected to 250 ms below). Typing resets it immediately. Saved-route restoration does not trigger endpoint acknowledgements.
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


## Source-pinned skill correction (current)

The earlier delivery did not establish that these exact skills had been applied. This pass read the actual skill files and the references below, then changed timing/choreography and the review harness. It did not run downloaded installers or add dependencies.

| Source | Exact files read and rules applied |
| --- | --- |
| [LottieFiles motion-design-skill @ f9a8a041](https://github.com/LottieFiles/motion-design-skill/tree/f9a8a041b85185ee4881b3471d3415e939aac772) | `skills/motion-design/SKILL.md`; `reference/timing-easing-tables.md`; `director/choreography.md`; `patterns/state-feedback.md`; `reference/quality-checklist.md`. Icon transitions 150–250 ms, short warning/error feedback, ease-in-out for on-screen moves, sine ambient easing, supporting motion below the hero, 50–150 ms follow-through, transform/opacity and accessible stills. |
| [whaleyxbt/claude-motion @ b2a30afc](https://github.com/whaleyxbt/claude-motion/tree/b2a30afc54830a3b85405232473e0dad447f40e5) | `.claude/skills/motion-design/SKILL.md`; `.claude/skills/review-loop/SKILL.md`; `scripts/sheet.mjs`. Adopted its `(0.65,0,0.35,1)` on-screen state curve, stationary readable text, and actual labelled 4×2 temporal contact sheets. Inspected every tile, rejected a clipped first sheet and pale notice labels, corrected the test layout, captured and inspected again. |
| [remotion-dev/skills @ 32b241b9](https://github.com/remotion-dev/skills/tree/32b241b97f4e0e4ab61fe9a41b05e6e64503f8c5) | `skills/remotion-best-practices/SKILL.md`; `skills/remotion-markup/SKILL.md`; bundled `remotion-best-practices/remotion-markup/REFERENCE.md` and `timing.md`. Transferred its explicit frame-domain and synchronized animated-image review principle: sample `frame * 1000 / 60`, pause and seek actual CSS animations, decode the supplied WebP to the exact containing source frame. |

### Concrete resulting changes

- Confirmation: **720 → 250 ms**. Notice: **850 → 250 ms**. Warning: **900 → 300 ms**. Error: **900 → 350 ms**. Controller deadlines and CSS durations agree; four new boundary tests prove active at deadline minus 1 ms and still at the deadline.
- Confirmation now has a single nod and notice a single small lean, avoiding a hurried multi-wobble after shortening. Warning/error remain calm concern gestures with no bounce or aggressive shake. Semantic text and icons carry their meaning.
- Context props follow the existing 3,000 ms character loop, with 120 ms delayed secondary motion and a sine-like curve. Fuel and charging no longer rotate their whole prop while an internal detail also moves. The supplied character and clip bytes are preserved.
- New `scripts/milo-motion-contact-sheet.mjs` is called by the existing mandatory motion browser suite. Gesture sheets use `createMiloToast` for real semantic icon selection, then an isolated, explicitly synthetic clock for pose review. Context sheets decode WebP frames through `ImageDecoder` and close every decoded frame and decoder. Captures and sheet assembly run sequentially in the existing single Chromium instance.
- Actual app browser checks remain separate from the deterministic artboard. The artboard does not prove real-world frame pacing, browser decoder synchronization, supplier latency or device performance.

### Exact temporal evidence

Current local, ignored directory: `work/milo-motion-skills/`.

- `gestures-contact-sheet.png`: frames **0, 3, 6, 10, 15, 18, 21, 39** at 60 fps, covering start, action, all four deadline boundaries and a 650 ms settled hold. Four panels per tile show accepted-address acknowledgement and info/warning/error semantics with stationary text.
- `contexts-contact-sheet.png`: frames **0, 12, 30, 60, 90, 120, 150, 179** at 60 fps, with six contexts at 154/48/40 px. The source WebP is 24 fps: requested 200 ms selects source frame 4 at 167 ms; requested 2983.33 ms selects source frame 71 at 2958 ms. Labels distinguish review time from decoded source timestamp.
- `temporal-samples.json`: every requested frame/time, selected WebP source index/timestamp/duration, paused CSS animation time, individual screenshot and sheet SHA-256.
- `frozen-manifest.json`: exact source asset hashes (`think-256.webp`, `idle.png`), source/test hashes, rendered image hashes and temporal metadata. This binds the decoded source and captured outputs; labels alone are not treated as provenance.
- `report.json`, `browser-check.log`, `unit-check.log`, `typecheck.log`, `lint.log`, `build.log`, `shell-verify.log`, `release-suite-verification.json`: current receipts.

The first source review was **84/revise** for insufficient temporal evidence and overlong icon feedback. The first rendered contact sheets were **72/revise** for review-only clipping and unreadable notice text. Final implementer visual verdict: **92/pass**; parent independently opened both final sheets and judged **92/pass**. All inspected poses remain within visible bounds, props leave the face clear, text stays stationary, semantic symbols remain legible, and final gesture poses settle. At 40 px, detailed props remain supporting cues that require adjacent text. These scores are scoped design judgements, not an overall product quality certification. Verdict state is persisted in ignored `.omx/state/milo-skills/ralph-progress.json`.

### Applicability boundaries

LottieFiles' always-three-motion-layers advice and claude-motion's continuously moving video texture were deliberately not copied into every form/toast: task-relevant feedback and accessible quiet UI take priority over decorative ambient motion. The source warning/error recipes were adapted to calm concern, without their large error shake. Existing 3.8 s notification reading holds remain intact. No source-artwork rerigging or new anatomical gesture is claimed.

The claude-motion draft/MP4/audio commands, soundtrack LUFS and video typography defaults do not apply to this silent production UI. Its render–sheet–inspect–fix–repeat workflow was applied through browser snapshots of the actual components. Remotion's React, Studio, `useCurrentFrame`, `AnimatedImage`, export and package APIs were **not executed or installed**. Their deterministic frame/synchronized image principle was transferred into a dependency-free Chromium review harness; the production UI continues using CSS and supplied WebP. This is an explicitly scoped application of the three skills, not a claim that Miloroute runs on Remotion or Lottie.

### Current verification

**73/73 scoped Node tests**, zero failed/skipped/cancelled (includes 12 release-gate tests); **six browser acceptance groups**, zero page errors, 24 source hashes stable across the run; both exact-time sheets captured and visually inspected; release receipt accepted by `verifySuite`; lint **570 files**; both typecheck projects; dependency-free build; shell refresh and verification; `git diff --check`. Physical phone, frame rate, battery, live supplier and full 45-suite release acceptance remain unverified for this correction.
