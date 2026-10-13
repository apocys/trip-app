# Friday release review — 13 October 2026

Review started 13 October; final verification continued 14 October.

**Target: Friday 16 October. Production decision: not accepted yet.** The product direction is sound: enter two places, get a useful road, then make optional decisions about stops. Keep Google Maps/Waze as the driving experience. The release must prove that a real traveller can recover from failure and use genuine, correctly identified provider information; a polished happy path alone is insufficient.

This is the current review entry point. Earlier dated receipts remain evidence only for their recorded source hashes. The established [48-item register](PROJECT-REVIEW.md) remains the long-term backlog; the ordered list below is the Friday delta and release queue.

## Review scope

Reviewed the 12 commits from `60e63db` through `c60561a`, covering 137 changed paths (5,291 added / 309 removed lines): release preparation, network-runner portability, phone pilot, motorway discovery, trip simplification, private evidence boundaries, both Milo motion updates and progressive onboarding. Independent reviews covered client state/profile recovery and provider/release boundaries. Browser journeys test the combined result, rather than treating individual historical passes as current acceptance.

| Commits | Scope examined |
| --- | --- |
| `60e63db`, `10c4f1e`, `f48cc7d`, `f4734f4`, `aacf5f7` | Release claims, test isolation, phone pilot and native delivery boundaries |
| `8ab60c0`, `87c99c8`, `0ce276e`, `a9634bd` | Motorway selection, exact venue/price provenance, three-stage UI, private evidence |
| `5277f85`, `44715c8` | Motion lifecycle, reduced motion, deterministic frame review and scope of supplied assets |
| `c60561a` | Route-first questions, optional profile, draft recovery, profile invitation and browser integration |

The original checkout has iCloud-offloaded Git metadata. Work was performed in a separate clone without overwriting its working files or private operator state.

## Ordered findings and actions

| Priority | Finding | Resolution / acceptance needed |
| --- | --- | --- |
| P0 · implementation repaired; live acceptance open | **Motorway discovery lacked persistent production admission.** The previous production guard disabled the feature because its counter was process-local. | Reused the restaurant ledger: opt-in production requests reserve a durable shared attempt before fetching, preserve spend on failure, coalesce duplicate work and drain cancelled physical work. Both deployment recipes default the feature off. Independent review and 47 focused tests passed, including restart, quota, timeout, cancellation and preflight. Approved source capacity/rights and authentic hosted results still need acceptance; two separately paced source lanes can run concurrently. |
| P0 · open | **Authentic prices and visible exact-venue Google ratings are not accepted.** Google details need reviewed identity mappings and restricted-key HTTPS/WebView acceptance. Motorway ranking currently uses reported fit/context, not Google rating. Highest-Google-rated recommendations require a separate permitted ranking design; credentials and mappings alone do not deliver that feature. Tolls support the adapter's two-axle automobile/EUR scope; EV estimates do not assert complete fees. | Hermes/operator supplies approved accounts, mappings, quotas and supported vehicle scope. Exercise the actual app on the requested itinerary and capture exact venue, count/stars/attribution, source time, payable scope and missing-data behavior. Credentials alone do not close this gate. |
| P0 · open | **No current signed phone/owned HTTPS/rollback receipt.** Historical APKs and temporary tunnels do not bind the new web runtime to a Friday release. No phone was connected during this review. | Record final Git SHA, HTTPS origin, signed artifact hash and source/served parity; physically test GPS, keyboard, folded/unfolded views, process loss, notification and receiving Maps order/return. Verify restart/restore/rollback preserves admission counters. |
| P1 · account gate open | **Hosted CI cannot run for the repository owner.** After pushing the accepted candidate, the workflow was active but no runs appeared; an explicit dispatch returned HTTP422: “Actions has been disabled for this user.” | Account owner/Hermes resolves the GitHub account restriction, then runs Core contracts on the exact proposed main SHA. Local full-gate evidence is accepted; hosted CI is not. Do not change workflow checks to bypass the restriction. |
| P1 · repaired | **Easy entry hid route and address errors.** Feedback lived inside the hidden results sheet, leaving “Show route” failures unexplained. | Added the same escaped text to the active entry surface; only the active surface is visible. Browser regression requires visible correction and checks unavailable-provider recovery. |
| P1 · repaired | **Reload during route invalidation discarded user work.** Stops, timing, meals and expenses were only retained inside a successful route snapshot. | Persist sanitized declarations independently of the historical road. Restore confirmed locations and selected stops without automatically calling providers. Starting fuel/battery and supplier authority remain excluded. Unit coverage plus an actual add-stop → reload → reroute browser case. |
| P1 · repaired | **Later-leg motorway choices could be inserted on the wrong leg.** Selection dropped its insertion position and reused the comparison panel's previous/default position. | Carry ephemeral route identity and insertion position to comparison; validate freshness, selected road and bounds before preparation. Regressions cover later legs, previous position, changed road, expiry and offline state. |
| P1 · repaired | **A cleared optional date could block the road through an invisible required field.** Native form validation still considered hidden stay/date controls. | Precise road submission checks its endpoints without hidden optional-field validation. Stop planning returns to visible questions for missing date/time. Sample submission retains native validation. Browser regression clears the date and still obtains the road. |
| P1 · repaired | **The mobile primary action shrank below the 44px target in Customize.** A mobile stylesheet overrode the shared control size; an Easy-only workaround concealed the inconsistency. | Fix the shared mobile rule and remove the duplicate workaround. EN/FR checks cover 320/390px, short screens and 200% text. |
| P1 · repaired | **A saved-trip meal correction could focus a button below the phone navigation.** The new stage transition cleared the existing focused-review layout. | Restore that layout after switching stages, preserving the fully visible notice/button regression at 320/390px in Easy and Customize. The 24-group suite passed, including all eight language/mode/width combinations. |
| P1 · repaired | **The mascot wrapper crowded the loading form in short landscape.** The new scene span did not inherit the old image grid span and compact dimensions. | Apply the existing 48px/40px loading layout to the scene wrapper; preserve the minimum form space, visible status/cancel controls and reduced-motion checks. The complete 43-group fuel suite passed. |
| P1 · repaired and verified | **The full browser release gate predates the progressive UI.** Several harnesses clicked now-hidden fields or expected automatic stop planning. Targeted JIT passes did not establish the whole product. | Migrate through visible From/To, questions, Customize and Explore controls; preserve cancellation, expiry, request counts, reviewed Apply and exact output assertions. All 46 mandatory suites now pass together on clean frozen commit `aab345d`, including the real three-/five-minute reading variants. Older partial passes remain historical. |
| P2 · repaired | **Reopening a profile could reuse the previous vehicle-review flag with a new candidate.** An explicitly saved EV profile could later be overwritten with an unconfirmed petrol default. | Reset review state whenever replacing the candidate. Regression requires renewed vehicle choice before the second save. |
| P2 · repaired | **Restored stops did not update the comparison fingerprint.** A later metadata-only edit could unnecessarily invalidate the road. | The restored stop set updates the same fingerprint used by subsequent edits. Integration typecheck and reload checks cover the shared state boundary. |
| P2 · simplified | **Question copy and duration formatting added effort.** A five-hour trip appeared as “300 min”; repeated hints and a dead validation branch made the small controller noisier. | Shorter bilingual hints, hours/minutes, removed unreachable branch and empty error row. Preserve skip/back, a useful road and explicit unknown range/costs. |
| P2 · repaired | **Completion feedback mixed languages and crowded its actions.** A previously displayed English toast survived a switch to French; profile actions touched. | Dismiss transient toast text on an explicit language switch and use wrapping actions with an 8px gap. Persistent trip/progress and notification history remain intact. A reproduced browser failure now passes. |
| P2 · repaired | **Advice did not match the current screen or trip state.** Easy entry suggested hidden pin controls; a completed trip still used pre-departure wording. | Entry correction now describes search and result selection. The last stage becomes Completed/Terminé after declared arrival, retains the estimate disclosure and returns to review wording after Undo. Independent screenshot review found both issues; unit and served browser regressions cover the fixes. |
| P2 · open | **A future departure does not imply future traffic.** The TomTom adapter currently requests `departAt: now`; coordinate-only cache identity follows that contract. | Keep the existing road-estimate disclosure prominent. A departure-aware forecast needs validated datetime, cache identity and invalidation across all consumers before making a Saturday traffic claim. |
| P2 · open | **Skippable setup still needs uncoached acceptance.** Automated clicks cannot prove travellers understand Skip, Choose stops, missing costs or a historical draft. Tab drafts expire after twelve hours and are not durable saved trips. | Test first-time and returning travellers, 320px/large text, keyboard and fold changes, unknown energy, no suppliers, offline/refresh and Maps handoff. Confirm people can save intentionally and understand the draft lifetime. |
| P2 · simplified | **Release documentation had multiple “current” checkpoints and a stale tunnel handoff.** A reader could mistake old local proof for today's release. | This dated entry point and a new Hermes handoff lead the roadmap. Preserve older receipts as historical, without promoting their source hashes or APKs. |
| P3 · open | **Some older, non-release browser harnesses still assume the pre-guided entry screen.** The 46 mandatory release suites are the current integrated gate; separate historical scripts such as `guided-inputs`, `mobile-field-layout`, `trip-input-review` and `easy-joint-hotels` also need visible-flow migration before reuse. | Migrate each when its specialized scope is next exercised; keep old receipts dated. A full release-gate pass must not be described as every browser script in the repository passing. |

## Changed areas

- Trip flow and recovery: [app integration](../public/app.js), [tab draft](../public/trip-session.mjs), [optional questions](../public/trip-questions.mjs), [stage presentation](../public/trip-flow.mjs) and [profile review](../public/traveller-profile-ui.mjs).
- Stop correctness and spend: [motorway UI](../public/motorway-areas-ui.mjs), [stay insertion](../public/stay-comparison-ui.mjs), [motorway provider](../server/motorway-areas.mjs), existing server wiring and deployment opt-in settings.
- Mobile presentation: shared shell targets, entry feedback, wrapping profile actions and [compact source loading](../public/trip-source-preparation.css). No new dependency, screen or animation engine.
- Verification: [shared visible browser navigation](../scripts/browser-navigation.mjs), progressive-flow migrations in the mandatory harnesses, targeted regression tests and [release manifest](../scripts/release-gate.json). The manifest keeps all 46 suites and real reading delays.

## What “9/10” means for this release

It is a release bar, not an invented certification or WCAG AAA claim. Score the same supported trip using this rubric; do not award points for untested behavior.

| Dimension | Weight | Required evidence |
| --- | ---: | --- |
| Simple task flow and recovery | 25 | From/To first; one primary action per step; skip/back; visible correction; useful partial result |
| Correctness and retained work | 25 | Cancellation/stale-response rejection; edited draft reload; reviewed Apply; no fabricated costs/range |
| Provider trust and usefulness | 20 | Genuine exact venue, source/count/time, supported toll/fuel scope, meaningful alternatives and missing-price states |
| Accessibility and phone usability | 20 | EN/FR, large text, keyboard/focus, folded/unfolded, reduced motion, receiving navigation and uncoached tasks |
| Operational readiness | 10 | Frozen release receipts, bounded spend, owned HTTPS, signed package, restore and rollback |

**Pass: at least 90/100, no unresolved P0/P1 correctness issue, and all applicable live/device/operations gates accepted.** A scoped visual review can pass while overall production remains unaccepted. This review does not assign a 9/10 production score in the absence of those gates.

## Friday sequence

1. **Wednesday 14 October — code and regression freeze.** Accept the persistent motorway implementation and explicitly retain the source-approval gate. Finish the corrected browser journeys, full Node suite, lint, typecheck, shell/build parity and reviewed screenshots. Freeze exact bytes; record any failed attempt rather than replacing it with an old success.
2. **Thursday 15 October — operator and real-trip acceptance.** Hermes connects the chosen owned host/accounts and prepares exact venue mappings. Verify the already frozen production motorway source or keep public launch blocked; any implementation change restarts the relevant frozen checks. Run the privately supplied real trip through the app, with its actual departure, vehicle and dietary needs, and verify the rest interval separately from the lunch window. Do not equate “closest” with highest-rated or assume every traveller has the same diet. Capture private itinerary evidence and public redacted receipts separately.
3. **Thursday — signed phone and traveller session.** Verify the final origin/package on the Z Fold, including actual keyboard and Maps destination/waypoint order. Complete uncoached tasks and the rubric above. Supported iOS release needs its own signed-device evidence; an Android pass does not certify it.
4. **Friday 16 October — go/no-go on the frozen candidate.** Repeat hosted smoke checks and inspect readiness/provider responses, then release only the accepted scope. If a P0 remains open, retain a labelled private beta; do not relabel a development demo as production.

Voice assistance, new mascot scenes, native map SDK expansion and broader vehicle/country coverage remain later work. They must not consume the final acceptance window.

## Current evidence

[Scoped visual review: 90/100](assets/friday-review-2026-10-13/visual-verdict.json), after inspecting EN/FR phone captures and correcting feedback, target sizing and completion spacing. This is not the overall production score. Screenshots use synthetic data with map tiles blocked: [From/To entry](assets/friday-review-2026-10-13/entry-en-390.png), [visible correction](assets/friday-review-2026-10-13/entry-error-en-390.png), [optional timing](assets/friday-review-2026-10-13/timing-en-390.png), [completed trip/profile invitation](assets/friday-review-2026-10-13/completed-fr-390.png).

**Automated gate accepted — 14 October, 00:55 Europe/Paris.** Clean tested commit: [`aab345dabfad5cbd3a636d4e5370b3597e2cc7c9`](https://github.com/apocys/trip-app/commit/aab345dabfad5cbd3a636d4e5370b3597e2cc7c9).

- **3,131 Node tests passed**, zero failures, skips or cancellations.
- **593 browser groups passed across all 46 mandatory suites**, including real 180,000/300,000ms reading windows.
- Lint checked **575 files**; both typechecks passed. **714 executable/configuration fingerprints** stayed unchanged across the run.
- **264 runtime files** matched the isolated build; **201 shell assets** matched served bytes. Unconfigured production correctly retained readiness HTTP503.
- [Full receipt](assets/friday-review-2026-10-13/release-verification.json), [logs and all browser JSON reports](assets/friday-review-2026-10-13/controlled-evidence.zip), [checksums and scope](assets/friday-review-2026-10-13/lineage.json). The archive includes six selected captures; remaining generated screenshots stay local.
- Additional final captures: [saved-meal correction](assets/friday-review-2026-10-13/saved-meal-recovery-en-320.png), [compact fuel loading](assets/friday-review-2026-10-13/fuel-loading-en-700x320.png).

The final evidence/documentation commit does not change the tested runtime. **All four manual gate families remain unaccepted:** authentic trip/providers, signed physical phones, hosted operations and uncoached travellers. No production deployment occurred. Hosted CI is also unverified: GitHub rejected dispatch because Actions is disabled for the user, despite the repository workflow being active.

 Suppliers used in repository browser tests are **TEST ONLY**. Browser map tiles are deliberately blocked in these captures. They establish layout, interaction and data boundaries, not authentic provider availability, physical device acceptance or deployment.
