# Miloroute project audit — 4 October 2026, refreshed checkpoint

**Later delivery — 4 October 2026:** [Installed app repair](INSTALLED-APP-REPAIR.md) advances A41 to controlled same-release recovery; A16 ordinary guidance uses addresses/pins. The [current roadmap](EXPERIENCE-ROADMAP.md) tracks 33 open, A08 partial and 13 controlled scopes. This document retains its historical observations and receipt scope; signed/hosted/authentic/traveller acceptance remains open.

**Subsequent controlled delivery:** [Continuity](TRIP-CONTINUITY.md) and [travel-day context](TRAVEL-DAY-CONTEXT.md) supersede the unresolved A11/A35/A40/A42/A46/A47 implementation observations below. The [current roadmap](EXPERIENCE-ROADMAP.md) tracks 34 open, A08 partial and 12 controlled scopes. [The current frozen gate](assets/travel-day-release-verification.json) passes 2,367 tests and 389 groups/22 suites. This review and raw snapshot remain historical; all manual release gates remain open.

**The direction is right: help travellers choose useful pauses, meals, energy stops and stays, then hand driving to established navigation apps. The product is not yet proven simple enough or ready for a public trip recommendation.** The strongest next investment is reliable continuity and a clear complete journey, followed by authentic supply. More map SDKs, badges or animations will not close those gaps.

This is the user-requested review of what was done. Implementation was paused for this review; subsequent delivery is linked above. Executable delivery remains [`c216ab1`](https://github.com/apocys/trip-app/commit/c216ab148030e61f085993b2c7d2b22b493e8d0f), with documentation HEAD `2fdbe1d` and an unfinished 42-path candidate. The [source snapshot](assets/project-review-audit-source.json), [replay patch](assets/project-review-audit-candidate.patch) and [byte lineage](assets/project-review-audit-lineage.json) bind this assessment. Older documents remain dated evidence, including the [preceding checkpoint](PROJECT-REVIEW-2026-10-04-CURRENT.md).

**47 findings: 39 open, two partial, six controlled delivered scopes.** Six P0 capability/launch gates, 33 P1 items, eight P2 items. A47 is a new reproduced persistence defect; A11/A40/A46 have updated observations. Existing IDs are retained rather than creating duplicates. This is the complete known issue register from the reviewed seams, not a guarantee that every defect has been discovered.

## What was actually delivered

| Area | Value already present | What remains unaccepted |
| --- | --- | --- |
| Exact-location planning | Address choices, map pins, deliberate foreground location, attributed road alternatives and ordered stops | Legal entrance/carriageway, saved GPS accuracy and current signed-phone GPS acceptance |
| Experience-led trip planning | Easy/Customize, reusable local profiles, dated meals/stays, bounded fuel/EV alternatives, explicit comparison/Apply, visual itinerary and guarded Change/Undo | Complete payable cost, authentic supply, quality/preference ranking, useful combined pauses and an understandable one-click journey |
| Travel day | Next-stop navigation choice, ordered export, manual arrival/progress and saved progress | Real receiving-app destinations/lifecycle; prominent arrival/reservation/contact and offline readiness |
| Reliability | Controlled A07/A09/A10/A43/A45: guarded road root failures, original expiry, subscriber cancellation, retained spent attempts, lane recovery and detached cached results | Damaged road-record handling, deadlines, fair allowances, restarts/replicas and measured production load |
| Stay editing | A44: explicit save/keep/discard before confirmation. A35: available chosen phone/source links render independently | Next-stop context is partial; confirmation is a traveller declaration, not a booking |
| Installed release | A08 coherent installed-shell bridge | Initial load, legacy/backend migration, missing-cache repair and signed/hosted release acceptance |
| Candidate improvements | Whole sample-history protection/Retry; trip-local meal policy with visible correction; ticket admission and capacity retry retaining private declarations | Uncommitted; rate-limit and validation bugs remain; coherent shell and full release gate are incomplete |

The prior complete [integrated receipt](assets/project-reassessment-release-verification.json) passed **2,225 Node tests and 270 browser groups across 17 suites**, lint/typecheck/build/parity, and retained 567 unchanged fingerprints. Its recorded dirty base is historical `3195fb7`; it certifies that integrated source stage, not today's candidate or a clean-revision rerun. All four manual release families remain unaccepted.

## Is it simple and intuitive enough?

**Not yet demonstrated.** The map, restrained visual identity, icons, deliberate Apply and source labels are useful foundations. The current journey still asks a traveller to understand road authority, source pools, estimates, private declarations, partial drafts and review states. Correct internal distinctions need much simpler outward decisions.

1. **One clear next action.** Easy should ask where/when/who, confirm this trip's vehicle/energy, show a few meaningful plans, then show the next stop. Reveal missing fields precisely; avoid exposing provider codes or requiring a tour of specialist panels (A15–A17/A29).
2. **Comparable plans.** Lead with total known party cash, unresolved cost coverage, extra time, stop differences and why a plan fits. An incomplete `€0.00 + ?` must not anchor a “cheap” choice. Long cards conceal the actual tradeoff (A18/A01/A21).
3. **Recovery that explains the problem.** “Busy,” “too many requests,” “expired” and “supplier unavailable” require different actions. Retain current itinerary and declarations. A generic incomplete result followed by “Check trip inputs” blames the user for a service throttle (A11).
4. **Useful stop context.** At departure and after returning from navigation, show the next stop's name, usable address/entrance, arrival window, reservation declaration, contact and fallback together (A35/A27).
5. **One understandable saved-data inventory.** Empty, unreadable and partly damaged history are different. Show deliberate Retry/Clear, explain which local data remains, and never silently discard recoverable records during another action (A32/A40/A47).
6. **Validate the actual phone view.** The candidate now reveals legacy meal confirmation above navigation and suppresses overlapping route-ready toast. [Retained 320px screen](assets/project-review-audit-meal-en-320.png) is a genuine served synthetic view. Visibility of the whole native time value, including AM/PM where applicable, still deserves explicit narrow-screen/locale acceptance; a visible input rectangle alone does not prove a readable time (A16/A28). Fold, keyboard, large text and screen-reader acceptance are separate.
7. **Prove comprehension early.** Observe uncoached travellers completing a supported trip, changing a stop, saving/reopening and navigating. Ask them to explain what the price includes, whether a stay is booked and what is offline. Fixture assertions cannot establish intuitive use (A29).

Loading/mascot feedback should reflect actual work, with uncertainty and cancellation clear. Icons should retain accessible labels. Google ratings/logos should improve a decision only with exact identity, permitted display and authentic coverage; rating a station does not establish a working compatible plug (A05/A21/A39).

## Current concrete technical findings and candidate changes

<a id="a11"></a>
### A11 · P1 · Admission, validation and truthful retry remain unfinished

The candidate no longer evicts unexpired tickets merely to make room. Route/charging/fuel public handlers now preflight before supplier dispatch; corrected fuel/charging corridors validate input and road authority before capacity. Atomic publication checks remain necessary because preflights do not reserve slots. This closes the preceding checkpoint's dispatch-order observation in the candidate, not in an accepted release.

Two remaining defects prevent closure:

- **Reproduced ordinary throttling is hidden.** `server/app.mjs:112` returns `429/RATE_LIMITED` with `Retry-After: 60`; `public/planner-response.mjs:5–6` retains only `PLANNER_CAPACITY`. Hotel preparation catches the ordinary throttle and shows **“Some options still need a check”**, then “Check trip inputs.” [Raw RED](assets/project-review-audit-rate-red.log), [stable-source failure receipt](assets/project-review-audit-rate-red.json), [served screenshot](assets/project-review-audit-rate-red.png). Road ordinary-429 handling is generic by inspection; no new green rate matrix was run. Handle exact structured codes, respect cooldown, retain road/private inputs and allow deliberate retry without automatic fanout.
- **Hotel field-value validation still follows capacity.** `server/live-trip.mjs:105–110` checks field names/current anchor, then store admission, then provider query validation. The same malformed check-in returns `INVALID_HOTEL_QUERY` when empty and `PLANNER_CAPACITY` when full, with no extra provider query. [Exact probe](assets/project-review-audit-hotel-validation.txt), [receipt](assets/project-review-audit-hotel-validation.json) and [raw output](assets/project-review-audit-hotel-validation.log) retain source hashes. Capacity must not mask input correction. EV capacity also precedes provider request-value validation by inspection; reproduce and cover its exact input order before closure.

**Acceptance:** invalid inputs and expired sources keep their own outcomes even under saturation; full valid requests dispatch zero extra supplier calls; concurrent losing publications remain safe; EN/FR rate/capacity/expiry/provider feedback keeps declarations and respects lifetime/offline state. The expanded 34-group capacity/rate harness has a rate RED and no final GREEN; candidate gate minimum is still 30. Serialized evidence envelopes are not measured process heap, fairness or latency. Owners: server/provider + web UI + release QA.

<a id="a40"></a>
### A40 · P1 · Sample-history candidate is substantially improved, integration remains

Whole-array validation now rejects denied reads/getters, corrupt roots, oversized history, any invalid record and more than 20 records. Save/Delete fail closed rather than filtering damage. Explicit Clear remains deliberate; a valid full 20-record history retains the established newest-20 Save policy. Retry has truthful EN/FR wording and restores focus. **23 focused unit tests and 21 served groups** support this candidate; [receipt](assets/project-review-audit-sample-browser.json).

**Acceptance remaining:** coherent-shell integration, frozen complete gate and retained signed/installed boundaries. This policy applies to the sample helper; it does not repair the separate road history in A47. Keep the original legacy predicate unless migration is explicitly designed. Owners: web persistence + release QA.

<a id="a46"></a>
### A46 · P1 · Trip-local meal policy and mobile correction have improved

Validated detached policy now follows the saved trip. Missing/malformed legacy policy requires explicit review; source/guided/Save guards retain commitments. The visible blocked entry provides a reason/action. The candidate reveals the entire confirmation above bottom navigation in EN/FR Easy/Customize at 320/390px and clears overlapping toast. Ordinary invalid meal settings focus the actual field rather than a hidden legacy confirmation. **22 served groups/eight visibility cases** support these paths; [receipt](assets/project-review-audit-meal-browser.json).

**Acceptance remaining:** frozen complete gate, coherent shell and signed-device matrix. Restoring a trip must not trigger meal/hotel/energy discovery or session quotes; online Open already triggers a separate road recheck, which must be disclosed and budgeted. Do not claim zero routing calls on restore. Owners: trip state + web UX + mobile QA.

<a id="a47"></a>
### A47 · P1 · Road Save/Delete can silently erase damaged history

`public/route-drafts.mjs:72` still filters malformed records and truncates to ten before mutations. Unlike the improved sample helper, it does not preserve the whole original road-history array. A fresh synthetic two-record history contains a valid road and a damaged legacy record with a recoverable note. **Delete the valid road → success, one write, `[]`; Delete an absent ID → success, one write, damaged record gone; Save a new road → success, damaged record gone.** The exact original and resulting bytes are retained in the [probe receipt](assets/project-review-audit-road-history.json), with the [replayable probe](assets/project-review-audit-road-history.txt) and [raw output](assets/project-review-audit-road-history.log).

**Impact:** another ordinary action destroys potentially recoverable local trip data. A07's guarded root-denial scope remains valid; it never proved mixed-record preservation. Unavailable road reads returning `[]` also mask unreadable inventory as empty (A32).

**Required change:** fail closed or preserve/quarantine malformed original records before Save/Delete/progress updates; distinguish unreadable from empty; make intentional retention/truncation policy explicit. **Acceptance:** mixed/over-limit history, absent-ID deletion, progress update, denied storage and normal valid history; failed mutations retain exact bytes, typed name/current plan, and usable recovery. Owners: web persistence + UX; maps to R14/R22.

### Release integration · A08/A31/A40/A46

Fresh lint **fails** on `/meal-road-search-ui.mjs -> ./planner-response.mjs` absent from the coherent shell manifest. The new helper imports and new sample module have not received a refreshed accepted shell. Three new browser suites are now listed in the uncommitted config; that corrects the old checkpoint observation that none were mandatory, but no complete current run exists and the capacity minimum is stale relative to the expanded harness. **Do not mark any candidate delivered** based on targeted receipts or old integrated counts.

## Full ordered issue list

Rank combines capability/launch consequence, dependencies and traveller impact. P0 rows are acceptance gates, not six newly found critical vulnerabilities. All detailed links provide rationale/evidence and acceptance; historical source lines remain scoped to their original review. Owners: A01–A03/A19–A24 domain+routing/providers; A04/A28 mobile QA; A05/A39 rights+brand; A06/A08/A11–A14/A31/A33–A34/A41 platform+release; A15–A18/A21/A27/A29–A30/A35–A38 product+UX; A25–A26/A32/A40/A42/A46–A47 trip state+web/mobile. Controlled rows retain their verified scope only.

| Rank | ID | Priority | Issue and detailed evidence | Acceptance / next action | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | A01 | P0 | [Prove a complete authentic itinerary and payable cost](PROJECT-REVIEW-2026-10-04.md#a01) | Prove one authentic petrol and EV itinerary with complete party cash and calibrated time. | Open · Live gate |
| 2 | A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](PROJECT-REVIEW-2026-10-04.md#a02) | Reject unsupported coverage early; verify directed entrances, dated hours and essential needs. | Open · Live gate |
| 3 | A03 | P0 | [Validate EV energy and a reachable charging backup](PROJECT-REVIEW-2026-10-04.md#a03) | Validate energy/charging assumptions and require a reserve-reachable backup. | Open · Live gate |
| 4 | A04 | P0 | [Accept the exact signed phone release and receiving navigation app](PROJECT-REVIEW-2026-10-04.md#a04) | Accept exact signed phones and actual receiving-app destinations/lifecycle. | Open · Device gate |
| 5 | A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](PROJECT-REVIEW-2026-10-04.md#a05) | Approve supplier/display rights, exact Google identities, keys and visual licenses. | Open · Provider gate |
| 6 | A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](PROJECT-REVIEW-2026-10-04.md#a06) | Rehearse credentialed hosting, privacy, outages, restore and compatible rollback. | Open · Operations gate |
| 7 | A11 | P1 | [Ticket admission and truthful busy/rate-limit recovery](PROJECT-REVIEW-2026-10-04-AUDIT.md#a11) | Validate all endpoint inputs before admission; retain live tickets; distinguish rate/capacity/expiry, preserve declarations, respect cooldown; full gate. | Open · HTTP/capacity candidate improves; rate RED and hotel validation ordering unresolved |
| 8 | A40 | P1 | [Sample-history protection and recovery](PROJECT-REVIEW-2026-10-04-AUDIT.md#a40) | Retain whole-array fail-closed Save/Delete, explicit Retry/Clear and newest-20 policy; coherent shell and complete release acceptance. | Open · 23 focused tests / 21 served groups; integration pending |
| 9 | A47 | P1 | [Road-history writes silently discard damaged records](PROJECT-REVIEW-2026-10-04-AUDIT.md#a47) | Fail closed or preserve/quarantine mixed history before Save/Delete/progress; no silent loss; meaningful recovery. | Open · fresh Save/Delete/absent-ID reproductions |
| 10 | A46 | P1 | [Trip-local meal policy and visible legacy correction](PROJECT-REVIEW-2026-10-04-AUDIT.md#a46) | Retain trip-local policy and commitments; visible EN/FR correction/recovery; no restoration discovery fanout; full frozen gate and device acceptance. | Open · 22 served groups / eight visible mobile cases; integration pending |
| 11 | A08 | P1 | [Installed-release coherence still lacks initial-load and migration acceptance](PROJECT-REVIEW-2026-10-04.md#a08) | Retain verified installed bridge; accept initial load, legacy migration and backend rollout. | Partial · installed bridge |
| 12 | A41 | P1 | [Missing installed assets have no working same-release recovery](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a41) | Provide a localized integrity-checked repair path without mixing releases or deleting trips. | Open · Reproduced in installed browser |
| 13 | A35 | P1 | [Next-stop contact, arrival and reservation context is incomplete](PROJECT-REVIEW-2026-10-04-LATEST.md#a35-extension) | Render available phone/source links independently and show next-stop reservation context. | Partial · chosen links delivered; travel-day context open |
| 14 | A12 | P1 | [Search work can outlive the reverse-proxy deadline](PROJECT-REVIEW-2026-10-04.md#a12) | Apply one end-to-end deadline and benchmark the real proxy with slow suppliers. | Open · Code-backed |
| 15 | A13 | P1 | [A single Easy plan can exceed the global restaurant allowance](PROJECT-REVIEW-2026-10-04.md#a13) | Set per-plan supplier allowances, deduplicate and preserve fair service for the next user. | Open · Code-backed |
| 16 | A14 | P1 | [One candidate failure discards otherwise useful alternatives](PROJECT-REVIEW-2026-10-04.md#a14) | Retain valid candidate-local alternatives; reject shared-authority/integrity failures. | Open · Verified policy |
| 17 | A15 | P1 | [Selecting fuel discovery does not mean fuel is included in the trip](PROJECT-REVIEW-2026-10-04.md#a15) | Make energy discovery versus an included purchase explicit before searching. | Open · Observed UI + code |
| 18 | A16 | P1 | [Easy intake exposes provider codes and unclear prerequisites](PROJECT-REVIEW-2026-10-04.md#a16) | Guide missing declarations, translate provider codes and focus precise invalid profile fields. | Open · Observed UI |
| 19 | A17 | P1 | [The interface blurs a road preview and a ready travel plan](PROJECT-REVIEW-2026-10-04.md#a17) | Separate road preview, reviewed partial draft and departure-ready trip. | Open · Observed UI |
| 20 | A18 | P1 | [Phone alternatives are difficult to compare at a glance](PROJECT-REVIEW-2026-10-04.md#a18) | Put alternative differences side by side; avoid €0 anchoring when cash is unknown. | Open · Observed UI |
| 21 | A19 | P1 | [Fuel and EV shortlists omit useful branches](PROJECT-REVIEW-2026-10-04.md#a19) | Improve fuel/EV branch coverage within explicit bounds and disclose omitted branches. | Open · Code-backed |
| 22 | A20 | P1 | [Two-night hotel alternatives can all share the same first stay](PROJECT-REVIEW-2026-10-04.md#a20) | Vary both nights meaningfully instead of only later hotels. | Open · Code-backed |
| 23 | A21 | P1 | [Preference fit does not yet drive the experience recommendation](PROJECT-REVIEW-2026-10-04.md#a21) | Use verified preference fit in recommendations, with permitted quality evidence. | Open · Code-backed scope |
| 24 | A22 | P1 | [Lunch, rest and charging cannot yet share a qualified pause](PROJECT-REVIEW-2026-10-04.md#a22) | Combine meal/rest/charging only with qualified access and overlapping timing. | Open · Code-backed scope |
| 25 | A23 | P1 | [Long-trip stop capacity is checked too late](PROJECT-REVIEW-2026-10-04.md#a23) | Reject infeasible stop capacity before expensive discovery. | Open · Code-backed |
| 26 | A24 | P1 | [Toll assumptions do not cover vehicle class or payment profile](PROJECT-REVIEW-2026-10-04.md#a24) | Represent vehicle class, toll eligibility and actual payment assumptions. | Open · Code-backed scope |
| 27 | A25 | P1 | [Saving a GPS origin loses its uncertainty](PROJECT-REVIEW-2026-10-04.md#a25) | Retain historical GPS accuracy/provenance and an explicit correction flow. | Open · Reproduced |
| 28 | A26 | P1 | [Native process loss can discard the active unsaved trip](PROJECT-REVIEW-2026-10-04.md#a26) | Restore active unsaved native trips after process loss without restoring fresh quotes. | Open · Code-backed recovery gap |
| 29 | A27 | P1 | [Offline saved planning is not offline departure readiness](PROJECT-REVIEW-2026-10-04.md#a27) | Provide a departure checklist for offline maps, saved contacts and handoff readiness. | Open · Code-backed readiness gap |
| 30 | A28 | P1 | [Native error screens need large-text and short-screen acceptance](PROJECT-REVIEW-2026-10-04.md#a28) | Test error screens, screen readers and text/fold/keyboard states on signed devices. | Open · Layout risk; device test pending |
| 31 | A29 | P1 | [Prove simplicity with uncoached travellers](PROJECT-REVIEW-2026-10-04.md#a29) | Observe uncoached travellers completing and explaining one supported trip. | Open · Evidence gap |
| 32 | A30 | P1 | [Validate economic value and support cost before expansion](PROJECT-REVIEW-2026-10-04.md#a30) | Measure actual savings, conversion, query/support cost and price accuracy. | Open · Evidence gap |
| 33 | A31 | P1 | [Deployment configuration is outside the release fingerprint](PROJECT-REVIEW-2026-10-04.md#a31) | Bind deployment/static/API configuration and toolchain to release acceptance. | Open · Code-backed assurance gap |
| 34 | A32 | P1 | [Local data controls need one understandable inventory](PROJECT-REVIEW-2026-10-04.md#a32) | Explain saved/failed/unavailable local data and all deliberate deletion controls. | Open · Code-backed UX gap |
| 35 | A33 | P2 | [Public liveness repeatedly touches the quota ledger](PROJECT-REVIEW-2026-10-04.md#a33) | Separate cheap liveness from quota-ledger readiness; measure contention. | Open · Reproduced bypass; impact unmeasured |
| 36 | A34 | P2 | [Restart and replica routing lose in-memory source authority](PROJECT-REVIEW-2026-10-04.md#a34) | Define restart/replica authority and bounded recovery before scaling. | Open · Code-backed scaling gap |
| 37 | A36 | P2 | [Reminder status does not show the current due time and trip association](PROJECT-REVIEW-2026-10-04.md#a36) | Show reminder due time, associated trip and cancellation state. | Open · Code-backed UX gap |
| 38 | A42 | P2 | [Next-stop Undo loses keyboard focus](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a42) | Restore focus to the surviving next-stop control and announce changed progress. | Open · Observed in served browser |
| 39 | A37 | P2 | [Share full itinerary currently exports directions rather than a passenger plan](PROJECT-REVIEW-2026-10-04.md#a37) | Offer a passenger itinerary with dated stops and uncertainty, beyond directions. | Open · Code-backed scope |
| 40 | A38 | P2 | [First-trip status uses stale workflow language and implicit defaults](PROJECT-REVIEW-2026-10-04.md#a38) | Remove stale first-trip language and make important defaults visible. | Open · Observed copy + code |
| 41 | A39 | P2 | [Clear the provisional identity and test all motion/state visuals](PROJECT-REVIEW-2026-10-04.md#a39) | Approve identity/visual rights and finish motion and EN/FR accessibility-state coverage. | Open · Brand/accessibility gate |
| 42 | A09 | P1 | [Trip estimates can publish ready after the road ticket expires](PROJECT-REVIEW-2026-10-04.md#a09) | Check original road expiry around every await and before publication. | Controlled delivery · full gate verified |
| 43 | A10 | P1 | [Disconnected requests continue dispatching provider work](PROJECT-REVIEW-2026-10-04.md#a10) | Carry subscriber-aware cancellation through providers; preserve spent attempts. | Controlled delivery · full gate verified |
| 44 | A43 | P1 | [Expiry can leave the location/routing lane permanently busy](PROJECT-REVIEW-2026-10-04-LATEST.md#a43) | Release lane ownership when the pre-dispatch authority check fails. | Controlled delivery · full gate verified |
| 45 | A44 | P1 | [Confirming a stay discards unsaved dates and guest edits](PROJECT-REVIEW-2026-10-04-LATEST.md#a44) | Review/save or explicitly discard edited stay details before changing reservation state. | Controlled delivery · full gate verified |
| 46 | A45 | P2 | [Fuel/charging cache hits expose nested mutable records](PROJECT-REVIEW-2026-10-04-LATEST.md#a45) | Detach public supplier result records consistently; retain internal national-feed sharing. | Controlled delivery · full gate verified |
| 47 | A07 | P1 | [Denied storage can interrupt planner startup](PROJECT-REVIEW-2026-10-04.md#a07) | Delivered for road-history startup/mutations; retain regression coverage. Sample mutations are A40. | Controlled road-history delivery |

## Recommended next work

1. Repair road-history silent loss (A47), rate-limit/error recovery and remaining validation/admission precedence (A11). Finish coherent shell and collect one unchanged-source complete release gate for A40/A46.
2. Add same-release repair (A41) and make the travel-day next stop genuinely useful (A35/A27). Add a shared end-to-end deadline and fair per-plan provider allowances (A12/A13).
3. Simplify Easy intake and alternatives (A15–A18), run early uncoached and accessibility checks (A29/A28), then prove one authentic petrol and EV trip with all party cash and feasible access/backup (A01–A03).
4. Accept exact signed receiving-app/device behavior, provider rights and hosted operations before public pilot (A04–A06). Measure query/support economics and real value (A30); expand coverage only after that proof.

## Verification limits

Fresh review-only checks: **218/218 targeted Node tests, both typecheck projects pass; lint fails**. [Raw test output](assets/project-review-audit-node.log), [typecheck output](assets/project-review-audit-typecheck.log), [lint failure](assets/project-review-audit-lint.log). There was no complete frozen gate, authentic supplier run, physical phone operation, booking, credential activation or deployment during this review. The 21/22/30 browser receipts were retained from their source-bound candidate runs; lineage records exact current matches/mismatches. They are not a combined current end-to-end certification. Synthetic map imagery is a test fixture, not evidence about actual road rendering or live navigation.

The review and roadmap are complete; implementation remains preserved for the next approved work stage.
