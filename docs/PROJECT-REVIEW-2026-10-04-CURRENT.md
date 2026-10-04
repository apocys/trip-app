# Miloroute delivery review — 4 October 2026, current checkpoint

**Superseded checkpoint:** the [refreshed 47-finding audit](PROJECT-REVIEW-2026-10-04-AUDIT.md) owns current observations. This document retains its original candidate/evidence scope.

**Keep the direction: experience-led stop planning with external navigation. The current product is a substantial controlled prototype, but it is not yet a simple, production-accepted road-trip companion.** Focus on trustworthy continuity and an understandable supported journey before adding more SDKs, animations or discovery branches.

This is the current review of integrated [`c216ab1`](https://github.com/apocys/trip-app/commit/c216ab148030e61f085993b2c7d2b22b493e8d0f) and the unfinished 22-path continuity candidate. The [candidate source snapshot](assets/project-review-current-source.json), [replayable patch](assets/project-review-current-candidate.patch) and [evidence lineage](assets/project-review-checkpoint-lineage.json) bind current observations. The review commit changes documentation and retained evidence only; candidate product changes remain uncommitted. Existing implementation lanes finished bounded verification during assessment. No provider activation, user-device operation or production deployment occurred.

**46 stable findings: 38 open (including three unfinished candidates), two partial, six controlled delivered scopes.** Six P0 launch/capability gates, 32 P1 items, eight P2 items. These are the known findings from the inspected seams, not a guarantee of complete defect coverage. P0 here means acceptance needed for launch or the relevant capability; no new critical security vulnerability was established. The [roadmap](EXPERIENCE-ROADMAP.md) owns ongoing order/status. Earlier reviews preserve historical observations and line references.

## What was delivered, and what it proves

| Area | Concrete delivery | Boundary |
| --- | --- | --- |
| Map and location | Address choices, deliberate foreground location, exact pins, attributed road alternatives and ordered stops | A precise coordinate is not a verified driveway, motorway direction or usable entrance. Current signed GPS/receiving-app acceptance is open. |
| Journey experience | Easy/Customize, local profiles, dated stays/meals, bounded fuel/EV choices, explicit comparison/Apply, itinerary Change/Undo | Still a bounded best-found search. Full payable cash, authentic inventory, preference-fit ranking and combined useful pauses remain unaccepted. |
| Travel day | Next-stop handoff, ordered export to existing maps, local manual progress | Handoff URLs do not establish the actual receiving destination or entrance. No embedded traffic/navigation-parity claim. |
| Reliability | Road-history guards; original-source expiry; subscriber-aware cancellation; retained spent attempts; bounded physical request drains; detached cache results | A07/A09/A10/A43/A45 are controlled delivered. Hosted deadlines, fair allowances, restart/replica authority and operational memory/latency remain separate. |
| Stay editing | Explicit Save and confirm / Keep editing / Discard and confirm; chosen phone/source links render independently | A44 delivered; A35 partial. Traveller confirmation does not book a stay. Prominent next-stop arrival/reservation/contact context is still missing. |
| Installed updates | Coherent installed-shell bridge | A08 partial. Initial loading, legacy/backend rollout and same-release missing-cache repair remain unaccepted. |
| Current continuity candidate | Ticket admission, sample-history guards, trip-local meal-policy persistence | Targeted tests improve confidence, but HTTP/feedback, recovery and mobile reveal remain unfinished. Current lint fails shell integration; no current full release gate. |

The integrated executable stage's [complete frozen receipt](assets/project-reassessment-release-verification.json) passes **2,225 Node tests and 270 browser groups across all 17 mandatory suites**, lint/typecheck/build/parity, with 567 unchanged source fingerprints checked before integration. Its recorded dirty base is historical `3195fb7`; it does not certify the current continuity candidate or imply a clean-revision rerun. All four manual release families remain unaccepted.

## UI/UX assessment

The map-first direction, restrained visual identity, deliberate source labels and explicit Apply are good foundations. The whole experience is **not yet proven intuitive without coaching**. The most important improvements are decisions and recovery, rather than decoration:

- **Easy asks users to understand too many internal states.** Provider codes, vehicle/energy prerequisites and scattered review panels make one-click planning feel conditional. Reveal the exact missing declaration with one clear next action (A15–A17).
- **Alternatives are hard to scan on a phone.** The [retained 390px comparison](assets/project-review-latest-summary-en-390.png) shows a long first option, `€0.00 + ?`, and unknown total duration. The disclosure is truthful, but the price anchor can look cheap and differences are not immediately comparable (A18). This older screen remains representative for that unchanged comparison component; it is not a fresh current walkthrough.
- **The day-of-travel view lacks practical context.** Travellers need the next stop's address/entrance, arrival window, reservation marker, contact and a reachable fallback together. Chosen-card phone/source rendering is only part of this job (A35/A27).
- **Saving and recovery need one understandable model.** Missing, unreadable and empty histories are different states; fresh energy and supplier quotes must not silently persist. Offer relevant correction/retry and truthful partial deletion (A32/A40/A46).
- **Logical focus is not sufficient mobile visibility.** Fresh [390px](assets/project-review-current-meal-en-390.png) and [320px French](assets/project-review-current-meal-fr-320.png) candidate screenshots show legacy meal review under a route-ready toast and its confirmation partly/below the fixed bottom navigation. Scroll the actual control into the usable viewport and manage feedback overlap (A46/A28). This is a controlled synthetic screen, not a signed-device observation.
- **Real usability and accessibility remain unaccepted.** Phone-sized fixture checks help, but do not prove novice comprehension, signed screen readers, large text/fold/IME states or receiving-app return. A29 should run alongside early UX simplification, not wait until every feature is built.

The target journey is **Where/when/who → confirm today's vehicle and energy → compare a few meaningful plans → retain commitments → one obvious next stop**. Each view should show a small amount of essential information, with uncertainty stated where it affects the decision. Cost coverage, added time and why a stop suits the traveller belong together. Loading feedback should describe actual work without implying guaranteed availability or progress.

## Newly verified extensions of existing findings

### A11 · P1 · Admission is safer, but HTTP dispatch and feedback are unfinished

The candidate rejects capacity overflow instead of evicting live tickets, with atomic batch checks and bounded serialized evidence envelopes. However, [server/app.mjs](../server/app.mjs) at the inspected route/charging/fuel handlers (250–273) still calls providers before admission. New service preflight methods exist but are not wired there.

A fresh [owned HTTP probe](assets/project-review-current-observations.json), with 100 live route tickets and an unchanged clock, gets **429 / PLANNER_CAPACITY after one extra synthetic upstream call**. The oldest ticket still works. This proves wasted dispatch under already-known full capacity; it does not establish an actual paid charge. Charging/fuel have the same inspected order, without separate HTTP reproductions here.

[app.js](../public/app.js) preparation callback (691) turns every non-OK response into `source`; [trip-source-preparation-ui.mjs](../public/trip-source-preparation-ui.mjs) (201) translates that into **expired**. Generation callbacks, road planning and live-planner posting also discard structured capacity classification. This is a code-backed error path, not a separately served capacity-screen matrix.

**Required acceptance:** validate first, preflight before supplier dispatch, retain post-await publication checks; inject capacity through route/charging/fuel, hotel/meal/energy preparation and generation; show short EN/FR busy/retry feedback, keep the current itinerary/editable inputs and prove zero upstream calls when already full. Concurrent preflights do not reserve slots; losing concurrent publication must remain safe and explicitly tested. Serialized envelopes are not measured V8 heap; fair quotas and production latency are A12/A13/A31, not closed by this helper.

### A40 · P1 · Root read failures are guarded; damaged-record recovery remains incomplete

The candidate helper now stops Save/Delete after denied getters/reads, corrupt JSON, non-array roots, oversized input and denied writes. Explicit Clear stays separate. **17 actual served EN/FR groups pass**, including valid Save/Delete/Clear and startup denial; exact bytes, typed name and selected current plan are preserved on failure. [Receipt](assets/project-review-current-sample-browser.json).

The existing legacy predicate still filters invalid records inside an otherwise readable array. The [fresh synthetic probe](assets/project-review-current-observations.json) demonstrates that Save succeeds and drops an older damaged entry. This preserves the previous compatibility rule, so it is not a newly introduced regression, but it is an uncovered recovery/data-loss boundary. Decide a bounded preserve/quarantine or fail-closed policy before migration. Saved's unavailable notice also reuses text about failing to **save**, even when a **read** failed; distinguish read/recovery actions (A32).

**Required acceptance:** keep the existing root-failure regressions; add mixed valid/damaged-array Save/Delete migration cases with no silent loss; truthful read/Retry/Clear states; integrate coherent shell assets and mandatory browser checks, then run the frozen complete gate. Signed native/installed recovery is separate.

### A46 · P1 · Trip-local policy works in fixtures; legacy correction needs mobile polish

Validated policy is saved/restored as a detached trip-local sidecar. Legacy/malformed policies become explicit review-required defaults; source/guided/Save entry guards prevent silent reuse. A real notification-identity omission found during verification is fixed in the candidate so confirming unchanged defaults refreshes preparation. **17 served groups pass**, including A→B→reopen A, fresh session, Recheck/private generation, suggest/packed/skip, malformed/legacy policy, and storage failure. Nonempty dated meal notes and confirmed stays retain focused regression protection. [Receipt](assets/project-review-current-meal-browser.json).

The focused confirmation is obscured on phone-sized screens, and hiding source preparation until review leaves no explanation at the former entry point. Preserve the policy guard, but provide a short reason/action and reveal the notice and complete confirmation above navigation/feedback. No additional established review bypass was found in the inspected paths. Online saved Open already triggers a road recheck; that separate routing request must be disclosed and budgeted. The restoration guard concerns meal/hotel/energy discovery and session quoting, not a promise of zero supplier calls.

**Required acceptance:** EN/FR 320/390px redirected review shows a fully visible 44px confirmation without manual scrolling; confirm clears review and restores available preparation; Save/Open/Recheck/generation preserve the trip's own policy and commitments; no meal/hotel/energy discovery or session quoting merely on restoration; disclose and budget the separate automatic road recheck. Register the browser suite and run the full frozen release gate. Signed-device coverage remains A04/A28.

### Candidate integration boundary · A08/A31/A40/A46

Fresh current `npm run lint` **fails**: `/app.js -> ./sample-drafts.mjs` is not in the coherent shell manifest. The old manifest still has the integrated app fingerprint; neither new continuity browser suite is mandatory in [release-gate.json](../scripts/release-gate.json). This is unfinished candidate integration, not evidence that the committed installed bridge regressed. Refresh shell assets, make both suites mandatory and collect a complete frozen receipt before any delivered/accepted status change.

## Full ordered list

Ranks reflect launch severity first, then engineering dependency and traveller impact. IDs are stable; delivered scopes remain at the end for traceability. Every row links its detailed evidence, impact, ownership and acceptance; candidate extensions above supersede the older observation for current status.

| Rank | ID | Priority | Issue and detailed evidence | Acceptance / next action | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | A01 | P0 | [Prove a complete authentic itinerary and payable cost](PROJECT-REVIEW-2026-10-04.md#a01) | Prove one authentic petrol and EV itinerary with complete party cash and calibrated time. | Open · Live gate |
| 2 | A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](PROJECT-REVIEW-2026-10-04.md#a02) | Reject unsupported coverage early; verify directed entrances, dated hours and essential needs. | Open · Live gate |
| 3 | A03 | P0 | [Validate EV energy and a reachable charging backup](PROJECT-REVIEW-2026-10-04.md#a03) | Validate energy/charging assumptions and require a reserve-reachable backup. | Open · Live gate |
| 4 | A04 | P0 | [Accept the exact signed phone release and receiving navigation app](PROJECT-REVIEW-2026-10-04.md#a04) | Accept exact signed phones and actual receiving-app destinations/lifecycle. | Open · Device gate |
| 5 | A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](PROJECT-REVIEW-2026-10-04.md#a05) | Approve supplier/display rights, exact Google identities, keys and visual licenses. | Open · Provider gate |
| 6 | A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](PROJECT-REVIEW-2026-10-04.md#a06) | Rehearse credentialed hosting, privacy, outages, restore and compatible rollback. | Open · Operations gate |
| 7 | A11 | P1 | [Unrelated traffic invalidates valid trip tickets](PROJECT-REVIEW-2026-10-04.md#a11) | Keep valid tickets; preflight HTTP before suppliers; show busy distinctly; verify concurrent publication. | Open · candidate incomplete: HTTP/UX integration |
| 8 | A40 | P1 | [Sample-trip mutations can erase unreadable history](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a40) | Retain targeted read/write guards; preserve/quarantine damaged array entries; integrate shell and full gate. | Open · 17 served groups pass; recovery/integration pending |
| 9 | A46 | P1 | [Saved trips inherit another trip’s meal policy](PROJECT-REVIEW-2026-10-04-REASSESSMENT.md#a46) | Retain trip-local policy; expose legacy review and its whole confirmation above phone navigation; full gate. | Open · 17 served groups pass; mobile reveal/integration pending |
| 10 | A08 | P1 | [Installed-release coherence still lacks initial-load and migration acceptance](PROJECT-REVIEW-2026-10-04.md#a08) | Retain verified installed bridge; accept initial load, legacy migration and backend rollout. | Partial · installed bridge |
| 11 | A41 | P1 | [Missing installed assets have no working same-release recovery](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a41) | Provide a localized integrity-checked repair path without mixing releases or deleting trips. | Open · Reproduced in installed browser |
| 12 | A35 | P1 | [Next-stop contact, arrival and reservation context is incomplete](PROJECT-REVIEW-2026-10-04-LATEST.md#a35-extension) | Render available phone/source links independently and show next-stop reservation context. | Partial · chosen links delivered; travel-day context open |
| 13 | A12 | P1 | [Search work can outlive the reverse-proxy deadline](PROJECT-REVIEW-2026-10-04.md#a12) | Apply one end-to-end deadline and benchmark the real proxy with slow suppliers. | Open · Code-backed |
| 14 | A13 | P1 | [A single Easy plan can exceed the global restaurant allowance](PROJECT-REVIEW-2026-10-04.md#a13) | Set per-plan supplier allowances, deduplicate and preserve fair service for the next user. | Open · Code-backed |
| 15 | A14 | P1 | [One candidate failure discards otherwise useful alternatives](PROJECT-REVIEW-2026-10-04.md#a14) | Retain valid candidate-local alternatives; reject shared-authority/integrity failures. | Open · Verified policy |
| 16 | A15 | P1 | [Selecting fuel discovery does not mean fuel is included in the trip](PROJECT-REVIEW-2026-10-04.md#a15) | Make energy discovery versus an included purchase explicit before searching. | Open · Observed UI + code |
| 17 | A16 | P1 | [Easy intake exposes provider codes and unclear prerequisites](PROJECT-REVIEW-2026-10-04.md#a16) | Guide missing declarations, translate provider codes and focus precise invalid profile fields. | Open · Observed UI |
| 18 | A17 | P1 | [The interface blurs a road preview and a ready travel plan](PROJECT-REVIEW-2026-10-04.md#a17) | Separate road preview, reviewed partial draft and departure-ready trip. | Open · Observed UI |
| 19 | A18 | P1 | [Phone alternatives are difficult to compare at a glance](PROJECT-REVIEW-2026-10-04.md#a18) | Put alternative differences side by side; avoid €0 anchoring when cash is unknown. | Open · Observed UI |
| 20 | A19 | P1 | [Fuel and EV shortlists omit useful branches](PROJECT-REVIEW-2026-10-04.md#a19) | Improve fuel/EV branch coverage within explicit bounds and disclose omitted branches. | Open · Code-backed |
| 21 | A20 | P1 | [Two-night hotel alternatives can all share the same first stay](PROJECT-REVIEW-2026-10-04.md#a20) | Vary both nights meaningfully instead of only later hotels. | Open · Code-backed |
| 22 | A21 | P1 | [Preference fit does not yet drive the experience recommendation](PROJECT-REVIEW-2026-10-04.md#a21) | Use verified preference fit in recommendations, with permitted quality evidence. | Open · Code-backed scope |
| 23 | A22 | P1 | [Lunch, rest and charging cannot yet share a qualified pause](PROJECT-REVIEW-2026-10-04.md#a22) | Combine meal/rest/charging only with qualified access and overlapping timing. | Open · Code-backed scope |
| 24 | A23 | P1 | [Long-trip stop capacity is checked too late](PROJECT-REVIEW-2026-10-04.md#a23) | Reject infeasible stop capacity before expensive discovery. | Open · Code-backed |
| 25 | A24 | P1 | [Toll assumptions do not cover vehicle class or payment profile](PROJECT-REVIEW-2026-10-04.md#a24) | Represent vehicle class, toll eligibility and actual payment assumptions. | Open · Code-backed scope |
| 26 | A25 | P1 | [Saving a GPS origin loses its uncertainty](PROJECT-REVIEW-2026-10-04.md#a25) | Retain historical GPS accuracy/provenance and an explicit correction flow. | Open · Reproduced |
| 27 | A26 | P1 | [Native process loss can discard the active unsaved trip](PROJECT-REVIEW-2026-10-04.md#a26) | Restore active unsaved native trips after process loss without restoring fresh quotes. | Open · Code-backed recovery gap |
| 28 | A27 | P1 | [Offline saved planning is not offline departure readiness](PROJECT-REVIEW-2026-10-04.md#a27) | Provide a departure checklist for offline maps, saved contacts and handoff readiness. | Open · Code-backed readiness gap |
| 29 | A28 | P1 | [Native error screens need large-text and short-screen acceptance](PROJECT-REVIEW-2026-10-04.md#a28) | Test error screens, screen readers and text/fold/keyboard states on signed devices. | Open · Layout risk; device test pending |
| 30 | A29 | P1 | [Prove simplicity with uncoached travellers](PROJECT-REVIEW-2026-10-04.md#a29) | Observe uncoached travellers completing and explaining one supported trip. | Open · Evidence gap |
| 31 | A30 | P1 | [Validate economic value and support cost before expansion](PROJECT-REVIEW-2026-10-04.md#a30) | Measure actual savings, conversion, query/support cost and price accuracy. | Open · Evidence gap |
| 32 | A31 | P1 | [Deployment configuration is outside the release fingerprint](PROJECT-REVIEW-2026-10-04.md#a31) | Bind deployment/static/API configuration and toolchain to release acceptance. | Open · Code-backed assurance gap |
| 33 | A32 | P1 | [Local data controls need one understandable inventory](PROJECT-REVIEW-2026-10-04.md#a32) | Explain saved/failed/unavailable local data and all deliberate deletion controls. | Open · Code-backed UX gap |
| 34 | A33 | P2 | [Public liveness repeatedly touches the quota ledger](PROJECT-REVIEW-2026-10-04.md#a33) | Separate cheap liveness from quota-ledger readiness; measure contention. | Open · Reproduced bypass; impact unmeasured |
| 35 | A34 | P2 | [Restart and replica routing lose in-memory source authority](PROJECT-REVIEW-2026-10-04.md#a34) | Define restart/replica authority and bounded recovery before scaling. | Open · Code-backed scaling gap |
| 36 | A36 | P2 | [Reminder status does not show the current due time and trip association](PROJECT-REVIEW-2026-10-04.md#a36) | Show reminder due time, associated trip and cancellation state. | Open · Code-backed UX gap |
| 37 | A42 | P2 | [Next-stop Undo loses keyboard focus](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a42) | Restore focus to the surviving next-stop control and announce changed progress. | Open · Observed in served browser |
| 38 | A37 | P2 | [Share full itinerary currently exports directions rather than a passenger plan](PROJECT-REVIEW-2026-10-04.md#a37) | Offer a passenger itinerary with dated stops and uncertainty, beyond directions. | Open · Code-backed scope |
| 39 | A38 | P2 | [First-trip status uses stale workflow language and implicit defaults](PROJECT-REVIEW-2026-10-04.md#a38) | Remove stale first-trip language and make important defaults visible. | Open · Observed copy + code |
| 40 | A39 | P2 | [Clear the provisional identity and test all motion/state visuals](PROJECT-REVIEW-2026-10-04.md#a39) | Approve identity/visual rights and finish motion and EN/FR accessibility-state coverage. | Open · Brand/accessibility gate |
| 41 | A09 | P1 | [Trip estimates can publish ready after the road ticket expires](PROJECT-REVIEW-2026-10-04.md#a09) | Check original road expiry around every await and before publication. | Controlled delivery · full gate verified |
| 42 | A10 | P1 | [Disconnected requests continue dispatching provider work](PROJECT-REVIEW-2026-10-04.md#a10) | Carry subscriber-aware cancellation through providers; preserve spent attempts. | Controlled delivery · full gate verified |
| 43 | A43 | P1 | [Expiry can leave the location/routing lane permanently busy](PROJECT-REVIEW-2026-10-04-LATEST.md#a43) | Release lane ownership when the pre-dispatch authority check fails. | Controlled delivery · full gate verified |
| 44 | A44 | P1 | [Confirming a stay discards unsaved dates and guest edits](PROJECT-REVIEW-2026-10-04-LATEST.md#a44) | Review/save or explicitly discard edited stay details before changing reservation state. | Controlled delivery · full gate verified |
| 45 | A45 | P2 | [Fuel/charging cache hits expose nested mutable records](PROJECT-REVIEW-2026-10-04-LATEST.md#a45) | Detach public supplier result records consistently; retain internal national-feed sharing. | Controlled delivery · full gate verified |
| 46 | A07 | P1 | [Denied storage can interrupt planner startup](PROJECT-REVIEW-2026-10-04.md#a07) | Delivered for road-history startup/mutations; retain regression coverage. Sample mutations are A40. | Controlled road-history delivery |

## Verification performed for this review

- Fresh independent candidate Node run: **42/42 pass** (ticket capacity, sample history, saved meal policy). [Raw log](assets/project-review-current-node.log). Other scoped runs overlap these tests and are not added to the count.
- Two actual served candidate suites: **17 sample-history + 17 meal-policy groups pass**. Both receipts' recorded source hashes still match the frozen reviewed files. Synthetic supplier/storage failures, owned headless browsers; workers are blocked. Logical assertions do not certify unobscured mobile controls, as the meal screenshots demonstrate.
- Fresh typecheck: both projects pass. [Raw output](assets/project-review-current-typecheck.log) is empty on success; exit 0 is retained in [lineage](assets/project-review-checkpoint-lineage.json). Fresh lint fails the missing shell dependency; [raw failure](assets/project-review-current-lint.log) retained.
- Fresh actual HTTP and storage observations reproduce the A11 dispatch and A40 damaged-entry boundaries. [Exact probe](assets/project-review-current-probe.txt), [raw log](assets/project-review-current-probe.log). Source-backed capacity-to-expired feedback was independently reviewed, without a served UI reproduction.
- Candidate source snapshot/patch retained; old complete release gate read, **not rerun or upgraded**. No live commercial provider, production proxy, current signed phone, uncoached traveller, credentials or hosting accepted. This was not a penetration test or an exhaustive code audit.

## Recommended next work, in order

1. **Finish continuity:** A11 HTTP/feedback integration, A40 guarded damaged-history recovery, A46 visible legacy correction; coherent shell and mandatory tests; full frozen gate. Then A41 same-release repair and A35 travel-day context.
2. **Bound useful work:** A12/A13/A14/A23 — one end-to-end deadline, fair per-plan provider allowance, useful candidate-local failures and early stop feasibility. Measure load and spending rather than relying only on count caps.
3. **Simplify the main journey:** A15–A18/A32/A42 — obvious next action, missing declarations, compact meaningful differences, understandable readiness/cost coverage, recovery and focus. Run early uncoached-user checks alongside this work.
4. **Prove the value claim:** A01–A03/A19–A24 — one authentic supported petrol and EV itinerary, whole-party payable costs, legal entrances/dated hours, qualified preference fit and reserve-reachable charging backup. Do not advertise global cent-optimal savings from bounded modeled alternatives.
5. **Accept the release:** A04–A06/A25–A31 — exact signed devices/receiving apps, continuity and offline readiness, compatible hosted outage/restore/rollback, privacy/rights, genuine traveller value and supplier/support economics. Native map SDK evaluation stays on its existing separate roadmap and follows a concrete need.

The [roadmap](EXPERIENCE-ROADMAP.md) now includes this full ordered list and the additional acceptance boundaries. The review does not close production or manual gates. Product implementation is left intact for the next authorized engineering step.
