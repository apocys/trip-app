# Miloroute reassessment — UI, UX and technical delivery, 4 October 2026

**Superseded current checkpoint:** [4 October delivery review](PROJECT-REVIEW-2026-10-04-CURRENT.md) covers integrated `c216ab1` and unfinished continuity work. The assessment below retains its original source/evidence scope.

**Delivery follow-up:** The unchanged tested candidate is now integrated; A09/A10/A43/A44/A45 are controlled delivered, A35 remains partial. [Current roadmap](EXPERIENCE-ROADMAP.md), [request lifetime](REQUEST-LIFETIME.md), [stay confirmation](STAY-CONFIRMATION.md). Counts and uncommitted-candidate statements below preserve the original assessment at `aa53624`; they are historical, not the current delivery status.

**Keep the product direction. Miloroute should help travellers choose where to pause, eat, refuel, charge and sleep, then hand driving to established navigation apps. The foundation is substantial, but a complete, intuitive, live road-trip recommendation is still unaccepted.** The next work should protect saved plans and make one supported journey clear and dependable.

This assessment supersedes the **current status and order** in the [preceding 45-finding review](PROJECT-REVIEW-2026-10-04-LATEST.md). Its original reproductions remain historical evidence. It covers committed base `3195fb7` plus the existing uncommitted candidate, retained as a [replayable source patch](assets/project-reassessment-candidate-source.patch). **This review changes documentation and evidence only.** It does not integrate the candidate, activate providers, deploy a service or operate the user's phone/browser.

## What was achieved

| Area | Implemented foundation | Remaining boundary |
| --- | --- | --- |
| Location and map | Precise address choices and map pins, attributed roads, numbered ordered stops, road alternatives | A pin is not a verified entrance. France-first discovery and supported routing/access coverage need explicit acceptance. |
| Trip experience | Dated hotel/meal/fuel and bounded one/two-session EV drafts, explicit candidate review and Apply, stop Change/Undo | Bounded alternatives, incomplete payable cash, dated hours/access and preference-quality ranking remain open. |
| Personalization | Easy/Customize, reusable local profiles, explicit departure/vehicle checks and meal policy | Easy still exposes technical prerequisites. Saved routes omit daily meal policy (A46); current starting energy must remain a fresh declaration. |
| Navigation and mobile | Next-stop and ordered itinerary handoffs, manual saved progress, foreground GPS/native sharing/reminders | Exact current signed devices, receiving destinations, native process loss and offline departure remain acceptance gates. External driving remains the appropriate scope. |
| Reliability delivered | Controlled road-history storage protection (A07), coherent installed-shell bridge (partial A08) | Alternate sample-history mutations (A40), missing-cache repair (A41), valid-ticket eviction (A11) remain unresolved. |
| Reliability candidate | Original-source expiry, independent shared-request cancellation, spent-attempt retention, physical drain bounds, geography admission and detached cache results | A09/A10/A43/A45 now have passing targeted regressions. They are local uncommitted changes, not a released stage; hosted deadlines/fairness/restarts remain separate. |
| Reservation candidate | Explicit Save and confirm / Keep editing / Discard and confirm, focused invalid inputs, independently rendered phone/source links | A44's local behavior is tested. A35's prominent next-stop contact/arrival/reservation context remains open. Selection or a traveller marker never books a room. |
| Identity and verification | Icons, Milo feedback, reduced motion, EN/FR, phone layouts and source-bound controlled checks | Rights clearance, complete accessible names/signed screen readers, uncoached traveller comprehension and authentic supplier economics remain open. |

## Is it simple and intuitive enough?

**Readable and usable with guidance; unassisted end-to-end simplicity is not yet proven.** The [390px plan comparison](assets/project-review-latest-summary-en-390.png) remains representative because its UI source is unchanged. It shows `€0.00 + ?`, unknown duration with stops and a large first candidate. The disclosure is honest, but the price anchor and long comparison make the decision harder. A review checkbox cannot establish verified hours or availability.

The [current French 320px stay confirmation](assets/project-reassessment-stay-confirm-fr-320.png) is clearer: three short icon actions preserve an explicit choice about typed dates/guests, and the source link is visible. That is a local improvement, not proof that the entire Easy journey is intuitive. No new animation or map SDK is needed to resolve the current decision problems.

The desired flow is **Where/when/who → review vehicle and today's energy → compare a few meaningful plans → save commitments → one obvious next stop**. Reveal necessary declarations at the point they are needed; put known cost coverage, added time and experience differences together before source detail. Preserve real uncertainty in plain traveller language. Test comprehension with uncoached users, including a failed supplier, changed departure and missing price.

## Verification and scope

**The frozen full automated gate passes: 2,225 Node tests, 270 browser groups in all 17 mandatory suites, lint (442 files), both typecheck projects, build and source/build/served parity.** All 567 executable fingerprints match the retained replay and remained stable. The [full receipt](assets/project-reassessment-release-verification.json) records dirty base `3195fb7`; it certifies this local candidate, not a committed release. All four manual gate families remain explicitly not accepted.

- Fresh read-only technical probes reproduce **A40**: denied/corrupt/non-array sample-history reads are converted to an empty list and a subsequent mutation overwrites the original bytes. This executes the exact current functions, not a full served Save/Delete acceptance matrix.
- A fresh owned installed-worker probe reproduces **A41**: deleting the active `app.js` entry yields 503, and the recommended update/close/reopen remedy still yields 503. It does not measure cache-loss frequency on real phones. [Result](assets/project-reassessment-recovery.json), [probe](assets/project-reassessment-recovery-probe.txt).
- **A46** is demonstrated with actual storage/schedule/meal-assessment modules and the exact Save/Open sidecar projections, with five unchanged source hashes. It does not claim a full served planner/device reproduction. [Result](assets/project-reassessment-meal-policy.json), [probe](assets/project-reassessment-meal-policy-probe.txt).
- Independent read-only reviews verify current expiry/lane/cache/Google-token behavior and EV/session-clock/navigation contracts. Counts overlap the main gate and are not added to it. The earlier fractional arrival SOC issue no longer reproduces: the current control accepts `99.996%` with `max=100` and `step=any`; no additional issue ID is warranted. These targeted reviewer observations were not retained as separate raw captures; the main release gate retains the full Node log and executable fingerprints. The native input probe is not a full served EV-quote/device journey.
- [Evidence lineage](assets/project-reassessment-lineage.json) retains exact captures, source bindings and replay instructions. Raw logs/patches are preserved, including their original runtime paths. Source references in older reports are historical; use their captured revision when replaying.

The tests use synthetic suppliers and owned loopback/headless browsers. No live payable prices, credentials, Google ratings, booking, production proxy, physical GPS, receiving navigation app, current signed release, uncoached traveller or deployment has been accepted. Passing automation does not close those gates. No additional security defect was established in the inspected seams; this is not a penetration test or a claim that all code paths were inspected.

## Full ordered list

**46 tracked findings: 38 open, two partial (A08/A35), five locally tested uncommitted candidates (A09/A10/A43/A44/A45), and one controlled delivered scope (A07).** There are six P0 capability/release gates, 32 P1 items and eight P2 items. P0 is a launch/capability dependency, not a claim of six critical security vulnerabilities. Candidate rows are retained after the remaining queue so tested fixes are not mistaken for the next unsolved defect.

Each link retains detailed evidence, impact, owner and acceptance. A46 adds demonstrated consequences to a previously acknowledged persistence gap; it does not duplicate A21's preference ranking or A32's data-control inventory. Numeric rank below owns the current order; A and R IDs stay stable.

| Rank | ID | Priority | Issue and detailed evidence | Acceptance / next action | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | A01 | P0 | [Prove a complete authentic itinerary and payable cost](PROJECT-REVIEW-2026-10-04.md#a01) | Prove one authentic petrol and EV itinerary with complete party cash and calibrated time. | Open · Live gate |
| 2 | A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](PROJECT-REVIEW-2026-10-04.md#a02) | Reject unsupported coverage early; verify directed entrances, dated hours and essential needs. | Open · Live gate |
| 3 | A03 | P0 | [Validate EV energy and a reachable charging backup](PROJECT-REVIEW-2026-10-04.md#a03) | Validate energy/charging assumptions and require a reserve-reachable backup. | Open · Live gate |
| 4 | A04 | P0 | [Accept the exact signed phone release and receiving navigation app](PROJECT-REVIEW-2026-10-04.md#a04) | Accept exact signed phones and actual receiving-app destinations/lifecycle. | Open · Device gate |
| 5 | A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](PROJECT-REVIEW-2026-10-04.md#a05) | Approve supplier/display rights, exact Google identities, keys and visual licenses. | Open · Provider gate |
| 6 | A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](PROJECT-REVIEW-2026-10-04.md#a06) | Rehearse credentialed hosting, privacy, outages, restore and compatible rollback. | Open · Operations gate |
| 7 | A11 | P1 | [Unrelated traffic invalidates valid trip tickets](PROJECT-REVIEW-2026-10-04.md#a11) | Isolate plan authority and define capacity admission without misleading expiry. | Open · Reproduced |
| 8 | A40 | P1 | [Sample-trip mutations can erase unreadable history](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a40) | Fail closed on sample-history reads before Save/Delete; only deliberate Clear erases. | Open · Reproduced |
| 9 | A46 | P1 | [Saved trips inherit another trip’s meal policy](#a46) | Restore validated trip-local meal preferences; make legacy defaults explicit. | Open · Actual-module reproduction |
| 10 | A08 | P1 | [A waiting app update can mix HTML and executable releases](PROJECT-REVIEW-2026-10-04.md#a08) | Retain verified installed bridge; accept initial load, legacy migration and backend rollout. | Partial · installed bridge |
| 11 | A41 | P1 | [Missing installed assets have no working same-release recovery](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a41) | Provide a localized integrity-checked repair path without mixing releases or deleting trips. | Open · Reproduced in installed browser |
| 12 | A35 | P1 | [Available phone/source contacts can disappear from the chosen stop](PROJECT-REVIEW-2026-10-04-LATEST.md#a35-extension) | Render available phone/source links independently and show next-stop reservation context. | Partial candidate · chosen links tested; travel-day context open |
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
| 41 | A09 | P1 | [Trip estimates can publish ready after the road ticket expires](PROJECT-REVIEW-2026-10-04.md#a09) | Check original road expiry around every await and before publication. | Full automated gate passed · uncommitted candidate |
| 42 | A10 | P1 | [Disconnected requests continue dispatching provider work](PROJECT-REVIEW-2026-10-04.md#a10) | Carry subscriber-aware cancellation through providers; preserve spent attempts. | Full automated gate passed · uncommitted candidate |
| 43 | A43 | P1 | [Expiry can leave the location/routing lane permanently busy](PROJECT-REVIEW-2026-10-04-LATEST.md#a43) | Release lane ownership when the pre-dispatch authority check fails. | Full automated gate passed · uncommitted candidate |
| 44 | A44 | P1 | [Confirming a stay discards unsaved dates and guest edits](PROJECT-REVIEW-2026-10-04-LATEST.md#a44) | Review/save or explicitly discard edited stay details before changing reservation state. | Full automated gate passed · uncommitted candidate |
| 45 | A45 | P2 | [Fuel/charging cache hits expose nested mutable records](PROJECT-REVIEW-2026-10-04-LATEST.md#a45) | Detach public supplier result records consistently; retain internal national-feed sharing. | Full automated gate passed · uncommitted candidate |
| 46 | A07 | P1 | [Denied storage can interrupt planner startup](PROJECT-REVIEW-2026-10-04.md#a07) | Delivered for road-history startup/mutations; retain regression coverage. Sample mutations are A40. | Controlled road-history delivery |

<a id="a46"></a>
## A46 · P1 · Saved trips inherit another trip's meal policy

**Evidence:** [app.js](../public/app.js) lines 829/751 saves and restores schedule, selected meal notes and expenses, but does not save or restore `mealPreferences`. [route-drafts.mjs](../public/route-drafts.mjs), line 47, excludes that sidecar. [meal-agenda-ui.mjs](../public/meal-agenda-ui.mjs), lines 13/93, retains the current session/profile draft.

The actual-module witness saves trip A with lunch **12:30–14:30, minimum 45 minutes** and dinner skipped. After another trip/profile B skips both meals, reopening A produces **zero fresh meal windows** instead of its required lunch. In a new controller/session, A instead receives the default **12:00–14:00, minimum 30 minutes**. Selected dated meal notes are preserved; the defect concerns future daily policy and fresh planning. The roadmap had acknowledged missing saved-route policy persistence, but not this wrong-trip consequence or its priority.

**Impact:** Rechecking or generating a saved trip can silently remove a needed meal or change its time/duration. The user can reasonably expect their saved trip to retain the decisions they made. This is separate from fresh provider authority, which should still be revoked on restoration.

**Required change:** Save a bounded, validated, detached trip-local meal-policy sidecar and restore it explicitly. A legacy saved trip must show a clear default/review state rather than inherit an unrelated active profile. Preserve selected meal notes and reservations; do not retain quotes, fresh eligibility or starting energy.

**Acceptance:** Served EN/FR journeys exercise A → B → reopen A and fresh-session reopen, with custom windows/minimum duration and suggest/packed/skip modes. A's policy survives Save/Open/Recheck/new generation, B remains unchanged, malformed/legacy policy has a clear correction path and no supplier work occurs merely on policy restoration. Include storage failure and confirmed stops. **Owner:** Web persistence + meal planner + UX QA. **Parent IDs:** R14 R02 R12.

## Candidate improvements and residual blindspots

- **A09/A10/A43/A45:** Targeted tests now exercise original-road expiry before publication, cancelled durable reservations, observed HTTP disconnects, a surviving coalesced caller, Google one-use tokens, synchronous geography admission and nested/empty/cache result isolation. Do not conflate cancellation with an overall proxy deadline (A12), fair per-plan supplier quotas (A13), registry admission (A11) or restart authority (A34). A permanently ignored abort can still occupy its bounded slot until operational recovery.
- **A44:** Current EN/FR served tests cover save/confirm, invalid inputs, Keep editing/Escape, deliberate discard, focus and exact restored dates/party. Preservation of another simultaneously edited stay was inspected in code; it has not been separately established by the served two-stay matrix.
- **A35:** The candidate fixes source-only/phone-only chosen-stop contacts. It does not yet bring the next stop's reservation, arrival and contact context into one prominent travel-day view. Keep the broader issue partial.
- **A08/A41:** Coherent installed updates are valuable. Initial load, legacy migration, backend rollout and exact-release repair remain open; an intact-cache regression cannot certify cache-loss recovery.
- **A03/A04/A19/A22/A27:** EV costs remain modeled, road/navigation apps can recalculate different routes, and eating/charging cannot be assumed concurrent. Accept authentic station access/availability, reserve-reachable backup, receiving-app destinations and downloaded maps independently.
- **A16/A28/A39/A42:** Stay-confirmation focus improved; generic profile error focus, inline navigation Undo and French accessible names remain separate unresolved paths. Signed screen-reader/text/fold/keyboard acceptance is still required.

## Recommended delivery sequence

1. **Protect continuity:** review/integrate the tested candidate separately, then A11 ticket admission, A40 sample history, A46 trip-local meal policy and A41 installed repair. Finish A35 next-stop contacts/context. These fixes have concrete reproducible boundaries.
2. **Bound planning work:** A12/A13/A14/A23 — one deadline, fair per-trip/provider allowance, early stop capacity and candidate-local partial results while retaining shared-authority rejection.
3. **Simplify Easy decisions:** A15–A18/A42 — consistent primary actions, focused missing fields, clearly partial versus departure-ready states, compact differences and unknown totals that do not appear free.
4. **Earn one complete supported recommendation:** A01–A03/A19–A24 — authentic whole-party cash, supported coverage/legal access, dated hours, verified vehicle assumptions, useful alternatives and reachable charging backup. Hermes/provider evidence can proceed alongside the reversible engineering work.
5. **Accept the release and value:** A04–A06/A25–A31 — exact signed devices and actual navigation return, native continuity/offline readiness, hosted outage/restore/rollback, uncoached comprehension and measured savings/query/support economics. Expand brands, SDKs, sessions and social features only after the evidence supports them.

The roadmap now carries this complete ordered list. Implementation remains on hold for this review; the existing candidate is left intact and production readiness remains open.
