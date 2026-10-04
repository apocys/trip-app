# Miloroute review — current implementation and experience, 4 October 2026

**Historical 45-finding snapshot.** The [current 46-finding reassessment](PROJECT-REVIEW-2026-10-04-REASSESSMENT.md) supersedes status/order below. A09/A10/A43/A44/A45 have advanced in a tested local candidate, A35 has a chosen-contact improvement, and A46 records saved-trip meal-policy inheritance. Original source captures and the conclusions at the time of this review remain unchanged.

**Keep the direction: an experience-led road-trip planner that hands driving to Google Maps/Waze, with Apple Maps and basic Organic Maps alternatives. It has a substantial controlled foundation, but Easy is not yet simple enough and complete live recommendations are not ready.** The next investment should make one supported journey dependable and understandable, rather than expanding SDKs or the feature surface.

This review covers base commit `98804be3ce23fd16417703da112ffefaac58f0ce` **plus 27 unfinished server/test files**, retained in a [source patch](assets/project-review-latest-source.patch) and [564-file fingerprint/evidence receipt](assets/project-review-latest-verification.json). The preceding [42-finding review](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md) remains the evidence for unchanged findings, not a fresh proof of this working tree. Stable A01–A42 IDs are preserved; A43–A45 are added. The [roadmap](EXPERIENCE-ROADMAP.md) contains the same ordered queue.

The verdict for the unfinished request-lifetime change is **request changes before acceptance**: a new lane-release defect blocks it, and Google venue token cancellation is still omitted. This review makes documentation/evidence changes only and leaves the unfinished implementation intact.

## What was delivered and what it means

| Area | Delivered or in progress | Assessment and remaining boundary |
| --- | --- | --- |
| Exact locations and map | Address alternatives, exact coordinates behind readable labels, map pins, attributed road preview and ordered stops | Useful spatial foundation. Entrance, carriageway direction and supported coverage must be verified; a precise pin does not establish legal access. |
| Long-trip experience | Visual dated itinerary; hotel, meal, fuel and up-to-two-session EV drafts; review and Apply; chosen-stop Change/Undo | Aligned with the core product. Alternatives remain bounded, often incomplete and insufficiently differentiated; preference fit and combined eating/charging are unfinished. |
| Personalization | Easy/Customize, vehicle and departure declarations, explicit local profile reuse | Real progress, but settings and source prerequisites still leak into Easy. Saved preferences cannot replace today's energy, party or commitments. |
| Navigation and continuity | Next-stop/whole-itinerary handoff links, saved manual progress, detached road Recheck | Correct scope without owning traffic/navigation infrastructure. Actual receiving destinations, current signed devices, native process loss and offline departure readiness remain gates. |
| Reliability already delivered | Guarded road-history storage and SHA-bound installed-shell coherence | Valuable controlled fixes. Sample-history writes, unavailable-versus-empty data and broken missing-cache repair remain open. A07 is scoped to road history; A08 remains partial. |
| Reliability in the working tree | A09 estimate expiry checks and A10 subscriber-aware provider cancellation/coalescing, immutable assessment inputs, guarded reservation waits and physical drain tracking | 97 new targeted tests pass. These changes are not a released/fully accepted stage: A43 can strand the shared location lane, Google local token endpoints omit lifetime handling, and the full release gate is pending. |
| Visual identity/accessibility | Shared icons, mascot/search feedback, large-text shell, EN/FR and phone-sized controls | Recognizable and readable. Brand/assets rights, French accessible names, dirty-edit focus and real signed-phone screen readers remain unfinished. |
| Verification/operations | Persistent attempt budgets, source-bound automated release runner, extensive controlled contracts | Strong engineering base. Passing fixtures do not prove payable costs, upstream rights/availability, real latency/economics, hosted CI, rollback or production acceptance. |

## Is it simple and intuitive enough?

**For a technically guided traveller, the planner is usable; unassisted novice completion is unproven.** The current phone journey still asks the traveller to understand the distinction between source discovery, an included purchase, a road preview, a partial draft and a complete trip. Easy should express those distinctions in traveller language while preserving honest uncertainty.

The fresh [390px summary](assets/project-review-latest-summary-en-390.png) shows one large draft card, `€0.00 + ?`, unknown duration with stops and a location/opening acknowledgement. The [French 320px view](assets/project-review-latest-details-fr-320.png) remains readable, but understanding what is missing and comparing alternatives require substantial scrolling. The design is attractive enough to continue; clarity of decisions should precede more animation or logos.

The intended ordinary journey should be:

1. **Where, when and who:** precise origin/destination, departure and a clearly reviewed vehicle/profile. Reveal extra declarations only when they are needed (A15–A16/A38).
2. **Compare a few meaningful choices:** one recommendation when evidence earns it, plus alternatives with their actual time/cash/experience differences and missing obligations. Put comparable facts before source detail (A01/A17–A21).
3. **Review and keep commitments:** changing a stop or marking a reservation must preserve unsaved edits and show what is being confirmed. Selection is not booking (A44/A35).
4. **Travel day:** one obvious next stop, contact/reservation context, departure checks and a deliberate navigation handoff. Replanning preserves explicit commitments (A04/A25–A27/A35–A37).

Validate this with uncoached travellers (A29), including a missing price, a provider failure and a changed departure. More automated happy paths cannot establish comprehension.

## Verification performed for this review

- **2,207 Node tests pass**, including **97 request-lifetime tests**; [full log](assets/project-review-latest-node.log), [targeted log](assets/project-review-latest-lifetime-tests.log).
- Syntax/JSON/source-hygiene lint passes for **440 files**, and both TypeScript projects pass. [Lint](assets/project-review-latest-lint.log), [typecheck output](assets/project-review-latest-typecheck.log). The typecheck output is intentionally empty on success; the observed command exited zero.
- **11 guided served-browser groups pass**, covering EN/FR 320/390px, review/Apply/save/navigation-link generation, input correction, cancellation and late responses. These are scripted controlled journeys, not a usability study. [Report](assets/project-review-latest-guided.json), [log](assets/project-review-latest-guided.log).
- Independent exact-source probes reproduce A43, A45 and the remaining Google-token portion of A10. A separate actual-module browser probe reproduces A44. Each finding below separates demonstrated behavior from its acceptance gap.
- The prior full release passed 2,110 Node tests and 268 groups in 17 browser suites on application `6532435`. **It does not certify the 27 unfinished files.** The full build/parity/17-suite gate was not rerun for this review. The new source fingerprint was captured after the review checks; the guided receipt also checks its selected UI source hashes before/after.

No live supplier credentials, paid upstream requests, physical device, GPS, receiving map app, hosting or deployment were exercised. To replay the audited source, extract base `98804be` into an owned scratch checkout and apply the retained patch. The probes retain their original absolute runtime/repository paths; adapt a separate copy and record changes when replaying elsewhere.

The owned fixtures/headless browsers are closed; the user's phone and visible browser remain untouched. This is an evidence-backed review, not production acceptance.

## Full ordered issue list

**45 findings: 43 open, A08 partial, A07 delivered for controlled road-history behavior.** A09/A10 have locally tested work in progress and remain open. There are **six P0 live/release gates, 31 P1 items and eight P2 items**. P0 gates block the corresponding live capability or release; they are not six newly discovered critical vulnerabilities. Rank reflects consequence and dependencies; the executable next task is A43 and the remaining A09/A10 acceptance, while preparing authentic evidence for the P0 gates.

Each retained finding links to its original evidence, impact, change, acceptance and owner. New findings are fully detailed below. This keeps a single ranked queue instead of duplicating the historical R01–R30 plan.

| Rank | ID | Priority | Issue / detailed acceptance | Required next action | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | A01 | P0 | [Prove a complete authentic itinerary and payable cost](PROJECT-REVIEW-2026-10-04.md#a01) | Prove one authentic petrol and EV itinerary with complete party cash and calibrated time. | Open · Live gate |
| 2 | A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](PROJECT-REVIEW-2026-10-04.md#a02) | Reject unsupported coverage early; verify directed entrances, dated hours and essential needs. | Open · Live gate |
| 3 | A03 | P0 | [Validate EV energy and a reachable charging backup](PROJECT-REVIEW-2026-10-04.md#a03) | Validate energy/charging assumptions and require a reserve-reachable backup. | Open · Live gate |
| 4 | A04 | P0 | [Accept the exact signed phone release and receiving navigation app](PROJECT-REVIEW-2026-10-04.md#a04) | Accept exact signed phones and actual receiving-app destinations/lifecycle. | Open · Device gate |
| 5 | A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](PROJECT-REVIEW-2026-10-04.md#a05) | Approve supplier/display rights, exact Google identities, keys and visual licenses. | Open · Provider gate |
| 6 | A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](PROJECT-REVIEW-2026-10-04.md#a06) | Rehearse credentialed hosting, privacy, outages, restore and compatible rollback. | Open · Operations gate |
| 7 | A43 | P1 | [Expiry can leave the location/routing lane permanently busy](#a43) | Release lane ownership when the pre-dispatch authority check fails. | Open · Reproduced in uncommitted code |
| 8 | A09 | P1 | [Trip estimates can publish ready after the road ticket expires](PROJECT-REVIEW-2026-10-04.md#a09) | Check original road expiry around every await and before publication. | Open · local implementation; full gate pending |
| 9 | A10 | P1 | [Disconnected requests continue dispatching provider work](PROJECT-REVIEW-2026-10-04.md#a10) | Carry subscriber-aware cancellation through providers; preserve spent attempts. | Open · local implementation; gaps reproduced |
| 10 | A08 | P1 | [A waiting app update can mix HTML and executable releases](PROJECT-REVIEW-2026-10-04.md#a08) | Retain verified installed bridge; accept initial load, legacy migration and backend rollout. | Partial · installed bridge |
| 11 | A11 | P1 | [Unrelated traffic invalidates valid trip tickets](PROJECT-REVIEW-2026-10-04.md#a11) | Isolate plan authority and define capacity admission without misleading expiry. | Open · Reproduced |
| 12 | A40 | P1 | [Sample-trip mutations can erase unreadable history](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a40) | Fail closed on sample-history reads before Save/Delete; only deliberate Clear erases. | Open · Reproduced |
| 13 | A44 | P1 | [Confirming a stay discards unsaved dates and guest edits](#a44) | Review/save or explicitly discard edited stay details before changing reservation state. | Open · Actual-module browser reproduction |
| 14 | A35 | P1 | [Available phone/source contacts can disappear from the chosen stop](#a35-extension) | Render available phone/source links independently and show next-stop reservation context. | Open · Actual-module contact suppression reproduced |
| 15 | A41 | P1 | [Missing installed assets have no working same-release recovery](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a41) | Provide a localized integrity-checked repair path without mixing releases or deleting trips. | Open · Reproduced in installed browser |
| 16 | A12 | P1 | [Search work can outlive the reverse-proxy deadline](PROJECT-REVIEW-2026-10-04.md#a12) | Apply one end-to-end deadline and benchmark the real proxy with slow suppliers. | Open · Code-backed |
| 17 | A13 | P1 | [A single Easy plan can exceed the global restaurant allowance](PROJECT-REVIEW-2026-10-04.md#a13) | Set per-plan supplier allowances, deduplicate and preserve fair service for the next user. | Open · Code-backed |
| 18 | A14 | P1 | [One candidate failure discards otherwise useful alternatives](PROJECT-REVIEW-2026-10-04.md#a14) | Retain valid candidate-local alternatives; reject shared-authority/integrity failures. | Open · Verified policy |
| 19 | A15 | P1 | [Selecting fuel discovery does not mean fuel is included in the trip](PROJECT-REVIEW-2026-10-04.md#a15) | Make energy discovery versus an included purchase explicit before searching. | Open · Observed UI + code |
| 20 | A16 | P1 | [Easy intake exposes provider codes and unclear prerequisites](PROJECT-REVIEW-2026-10-04.md#a16) | Guide missing declarations, translate provider codes and focus precise invalid profile fields. | Open · Observed UI |
| 21 | A17 | P1 | [The interface blurs a road preview and a ready travel plan](PROJECT-REVIEW-2026-10-04.md#a17) | Separate road preview, reviewed partial draft and departure-ready trip. | Open · Observed UI |
| 22 | A18 | P1 | [Phone alternatives are difficult to compare at a glance](PROJECT-REVIEW-2026-10-04.md#a18) | Put alternative differences side by side; avoid €0 anchoring when cash is unknown. | Open · Observed UI |
| 23 | A19 | P1 | [Fuel and EV shortlists omit useful branches](PROJECT-REVIEW-2026-10-04.md#a19) | Improve fuel/EV branch coverage within explicit bounds and disclose omitted branches. | Open · Code-backed |
| 24 | A20 | P1 | [Two-night hotel alternatives can all share the same first stay](PROJECT-REVIEW-2026-10-04.md#a20) | Vary both nights meaningfully instead of only later hotels. | Open · Code-backed |
| 25 | A21 | P1 | [Preference fit does not yet drive the experience recommendation](PROJECT-REVIEW-2026-10-04.md#a21) | Use verified preference fit in recommendations, with permitted quality evidence. | Open · Code-backed scope |
| 26 | A22 | P1 | [Lunch, rest and charging cannot yet share a qualified pause](PROJECT-REVIEW-2026-10-04.md#a22) | Combine meal/rest/charging only with qualified access and overlapping timing. | Open · Code-backed scope |
| 27 | A23 | P1 | [Long-trip stop capacity is checked too late](PROJECT-REVIEW-2026-10-04.md#a23) | Reject infeasible stop capacity before expensive discovery. | Open · Code-backed |
| 28 | A24 | P1 | [Toll assumptions do not cover vehicle class or payment profile](PROJECT-REVIEW-2026-10-04.md#a24) | Represent vehicle class, toll eligibility and actual payment assumptions. | Open · Code-backed scope |
| 29 | A25 | P1 | [Saving a GPS origin loses its uncertainty](PROJECT-REVIEW-2026-10-04.md#a25) | Retain historical GPS accuracy/provenance and an explicit correction flow. | Open · Reproduced |
| 30 | A26 | P1 | [Native process loss can discard the active unsaved trip](PROJECT-REVIEW-2026-10-04.md#a26) | Restore active unsaved native trips after process loss without restoring fresh quotes. | Open · Code-backed recovery gap |
| 31 | A27 | P1 | [Offline saved planning is not offline departure readiness](PROJECT-REVIEW-2026-10-04.md#a27) | Provide a departure checklist for offline maps, saved contacts and handoff readiness. | Open · Code-backed readiness gap |
| 32 | A28 | P1 | [Native error screens need large-text and short-screen acceptance](PROJECT-REVIEW-2026-10-04.md#a28) | Test error screens, screen readers and text/fold/keyboard states on signed devices. | Open · Layout risk; device test pending |
| 33 | A29 | P1 | [Prove simplicity with uncoached travellers](PROJECT-REVIEW-2026-10-04.md#a29) | Observe uncoached travellers completing and explaining one supported trip. | Open · Evidence gap |
| 34 | A30 | P1 | [Validate economic value and support cost before expansion](PROJECT-REVIEW-2026-10-04.md#a30) | Measure actual savings, conversion, query/support cost and price accuracy. | Open · Evidence gap |
| 35 | A31 | P1 | [Deployment configuration is outside the release fingerprint](PROJECT-REVIEW-2026-10-04.md#a31) | Bind deployment/static/API configuration and toolchain to release acceptance. | Open · Code-backed assurance gap |
| 36 | A32 | P1 | [Local data controls need one understandable inventory](PROJECT-REVIEW-2026-10-04.md#a32) | Explain saved/failed/unavailable local data and all deliberate deletion controls. | Open · Code-backed UX gap |
| 37 | A33 | P2 | [Public liveness repeatedly touches the quota ledger](PROJECT-REVIEW-2026-10-04.md#a33) | Separate cheap liveness from quota-ledger readiness; measure contention. | Open · Reproduced bypass; impact unmeasured |
| 38 | A34 | P2 | [Restart and replica routing lose in-memory source authority](PROJECT-REVIEW-2026-10-04.md#a34) | Define restart/replica authority and bounded recovery before scaling. | Open · Code-backed scaling gap |
| 39 | A45 | P2 | [Fuel/charging cache hits expose nested mutable records](#a45) | Detach public supplier result records consistently; retain internal national-feed sharing. | Open · Reproduced; current HTTP callers protected |
| 40 | A36 | P2 | [Reminder status does not show the current due time and trip association](PROJECT-REVIEW-2026-10-04.md#a36) | Show reminder due time, associated trip and cancellation state. | Open · Code-backed UX gap |
| 41 | A42 | P2 | [Next-stop Undo loses keyboard focus](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a42) | Restore focus to the surviving next-stop control and announce changed progress. | Open · Observed in served browser |
| 42 | A37 | P2 | [Share full itinerary currently exports directions rather than a passenger plan](PROJECT-REVIEW-2026-10-04.md#a37) | Offer a passenger itinerary with dated stops and uncertainty, beyond directions. | Open · Code-backed scope |
| 43 | A38 | P2 | [First-trip status uses stale workflow language and implicit defaults](PROJECT-REVIEW-2026-10-04.md#a38) | Remove stale first-trip language and make important defaults visible. | Open · Observed copy + code |
| 44 | A39 | P2 | [Clear the provisional identity and test all motion/state visuals](PROJECT-REVIEW-2026-10-04.md#a39) | Approve identity/visual rights and finish motion and EN/FR accessibility-state coverage. | Open · Brand/accessibility gate |
| 45 | A07 | P1 | [Denied storage can interrupt planner startup](PROJECT-REVIEW-2026-10-04.md#a07) | Delivered for road-history startup/mutations; retain regression coverage. Sample mutations are A40. | Controlled road-history delivery |

## New findings and acceptance

<a id="a43"></a>
### A43 · P1 · Expiry can strand the location/routing lane

**Evidence:** Uncommitted [geography.mjs](../server/geography.mjs), lines 121–122, sets `lane.active` before `requests.run` performs its synchronous authority check. If that check throws, no coalescer entry/drain callback exists to release the lane. The [exact-source probe](assets/project-review-latest-lane-probe.txt) rejects the third guard check: zero supplier calls, the lane stays active, and an unrelated fresh lookup remains busy after advancing the clock. [Observed result](assets/project-review-latest-lane.json).

**Impact:** A valid later location request can remain unusable until process restart. The same lookup path handles the routing lane. The witness directly exercises geocoding with injected lanes; full HTTP/shared-instance routing verification remains acceptance work. This is a new regression in the unfinished implementation, not a defect attributed to the earlier published release.

**Change:** Acquire/release lane ownership atomically with coalescer admission, or roll back acquisition if the final pre-dispatch check fails. Preserve synchronous pacing and capacity accounting; do not release capacity while ignored-abort physical work still drains.

**Acceptance:** Throw/expire at each pre-dispatch boundary for geocode, reverse and route. Assert no invalid supplier dispatch, then prove a fresh unrelated lookup works after normal spacing. Repeat shared-provider, paid-ledger wait, cancelled-last-subscriber and surviving-subscriber cases. Run the complete frozen release gate after integration. **Owner:** Provider/platform reliability. **Parents:** R19 R21 R23.

<a id="a44"></a>
### A44 · P1 · Reservation confirmation discards unsaved stay edits

**Evidence:** The actual `createTripStops` module has an independent browser reproduction: edit a planned stay from 6–7 October/two adults to 8–9 October/three adults, then mark “I have a reservation” before Save details. The stored stop becomes confirmed with the old dates/party and the editor disappears. Unconfirming reveals the old values; the entered draft is gone. [trip-stops-ui.mjs](../public/trip-stops-ui.mjs), line 117, changes reservation state without committing/reviewing draft fields; lines 25–26 prune the draft after identity changes, and line 31 hides the editor for confirmed stays. [Retained probe](assets/project-review-latest-reservation-probe.txt), [observed result](assets/project-review-latest-reservation.json) and [before](assets/project-review-latest-reservation-before.png)/[confirmed](assets/project-review-latest-reservation-confirmed.png)/[reopened](assets/project-review-latest-reservation-reopened.png) screenshots record the case. The separately retained [full-planner attempt](assets/project-review-latest-reservation-full-attempt.json) timed out during setup because the stop field was hidden before a road was selected; it establishes no full-planner result and is not a product failure.

**Impact:** The traveller can believe the displayed reservation reflects the dates and guests just entered. Subsequent timing and saved-trip data instead use the previous values. This is user-reported confirmation, not a supplier booking/payment action. The reproduction is scoped to the actual served UI module; complete planner/native acceptance remains required.

**Change:** Detect dirty stay fields before confirmation and offer a clear save/review or deliberate discard path. Preserve typed edits on cancellation and validation failure, show exactly which dates/party are being confirmed, and retain focus on a visible control. Do not silently alter an existing real reservation.

**Acceptance:** Full served EN/FR planner tests cover dirty dates, party, missing/invalid fields, confirm/cancel/unconfirm, unrelated redraw and save/reopen. Accepted confirmation uses the explicitly reviewed valid values; cancelled/rejected confirmation preserves the draft. Test 320/390px, keyboard focus and signed-device lifecycle separately. **Owner:** Stop/reservation UX. **Parents:** R12 R14 R25 R29.

<a id="a45"></a>
### A45 · P2 · Cached supplier records are not consistently detached

**Evidence:** [fuel.mjs](../server/fuel.mjs), line 40, copies cached station rows shallowly; the cached charging branch and final projection in [charging.mjs](../server/charging.mjs), lines 121/188, retain nested coordinates/connectors. The [probe](assets/project-review-latest-cache-probe.txt) mutates returned cached coordinates/services/connectors and observes those values in the next result with only one supplier call. [Observed result](assets/project-review-latest-cache.json).

**Impact and limit:** The provider contract permits accidental in-process cache corruption. Current HTTP JSON serialization and fuel/charging registry cloning protect browser callers; the review found no current production consumer that performs the demonstrated mutation. This is bounded technical hardening, not demonstrated remote data corruption or a new security vulnerability.

**Change:** Detach externally returned supplier records consistently on cache-hit and stale-cache paths. Keep the national dynamic charging feed's internal shared Map/index where it is intentionally used read-only; copying a large internal feed per consumer would create a separate memory cost.

**Acceptance:** Mutate nested fields in fresh, coalesced, cached and stale-cache query results; subsequent callers and retained source authority stay unchanged without extra supplier calls. Retain national-feed memory/cancellation and bounded-capacity checks. **Owner:** Supplier adapters. **Parents:** R19 R21 R23.

<a id="a35-extension"></a>
## A35 extension · P1 · Phone/source fallback is suppressed when only one exists

The same actual-module probe reports zero Call links for a stop containing only a valid phone, and zero source links for a stop containing only a source URL. [trip-stops-ui.mjs](../public/trip-stops-ui.mjs), line 64, gates the complete contact row on `stop.phone && stop.sourceUrl`. This conflicts with the requested phone fallback precisely when other information is incomplete. It is a chosen-stop rendering defect, not evidence that every other discovery card hides its contacts.

**Priority change:** A35 moves from P2 prominence work to P1 functional contact recovery. Render each available contact independently, keep the selected venue identity and reservation status visible, and communicate unavailable contact data without fabricated numbers. **Acceptance:** Served EN/FR full-planner and next-stop cases cover phone-only, source-only, both and neither, save/reopen and changed stops. Valid phone-only data exposes a correct `tel:` action; valid source-only data exposes its source. Source/phone validation and safe external-link behavior remain intact. **Owner:** Stop/travel-day UX. **Parents:** R07 R13 R15 R17 R29.

## Extensions of existing findings

- **A09/A10 — work in progress, not closed:** The new tests establish original-road expiry guards, stopped dispatch after reservation waits, cancellation propagation, coalesced survivor isolation and retained physical drain capacity. The lane defect A43 and remaining integration/full-release acceptance prevent completion claims.
- **A10 — Google token lifecycle omitted:** [app.mjs](../server/app.mjs), lines 116/123, calls the local Google identity bridge without request options; [google-venues.mjs](../server/google-venues.mjs), lines 64–89, does not check cancellation before/after file reads. The [probe](assets/project-review-latest-google-lifetime-probe.txt) shows both pre-aborted and post-read-aborted prepare/consume returning a token/binding. [Result](assets/project-review-latest-google-lifetime.json). This performs no Google fetch or billed event and is not credential exfiltration. Add bounded cancellation checks before token publication; a pre-aborted consume must not spend a valid token, while one-use semantics must survive concurrent reads. Verify actual HTTP disconnect behavior as well as service guards.
- **A16/A18/A17 — Easy clarity:** The fresh guided journey confirms useful precise entry and safe explicit Apply. It also retains provider prerequisites, an unknown total duration, zero-known-subtotal price anchoring and a review checkbox for externally unverified locations/hours. These remain the existing intake, comparison and readiness findings.
- **A42/A28 — focus and accessibility:** The stay-state redraw also loses its initiating control. Broaden redraw focus acceptance beyond next-stop Undo, and retain French accessible-name/field-specific error and signed-phone screen-reader work.
- **A01–A06/A29–A31 — evidence gaps stay open:** Authentic payable costs, access, reachable EV backup, provider/visual rights, signed receiving-app journeys, hosting/restore and traveller/economic value have not been newly accepted. Credentials alone will not close these gates.

## Recommended implementation order

1. **Make the unfinished reliability work acceptable:** fix A43, finish A09/A10 including Google local tokens, then run the complete frozen gate. Preserve per-subscriber cancellation, spent attempts and bounded physical drain behavior.
2. **Protect continuity:** A11/A40/A44/A35/A41 — valid plan authority, both history stores, unsaved stay edits, usable contact fallbacks and working installed-shell repair.
3. **Bound the service:** A12–A14/A23 — end-to-end deadline, per-trip/provider allowance, early capacity checks and useful qualified partial alternatives.
4. **Simplify Easy:** A15–A18/A42 — traveller language, focused correction, unmistakable partial scope and compact meaningful comparisons.
5. **Prove one complete supported experience:** A01–A03/A19–A24 — authentic costs/access/vehicle evidence, better alternatives and a reachable charging backup. Expand coverage only after this works.
6. **Accept the release and business:** signed phones, actual navigation destinations, hosted operations/rollback, uncoached travellers and measured supplier/support economics. Contacts, reminders, passenger sharing and visual polish follow the same ranked queue.

The detailed roadmap is updated. No product fixes are made as part of this review; unfinished source remains local, and production readiness stays open.
