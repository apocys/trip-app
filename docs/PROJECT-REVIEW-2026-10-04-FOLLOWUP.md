# Miloroute delivery review — current follow-up, 4 October 2026

**Later delivery — 4 October 2026:** [Installed app repair](INSTALLED-APP-REPAIR.md) advances A41 to controlled same-release recovery; A16 ordinary guidance uses addresses/pins. The [current roadmap](EXPERIENCE-ROADMAP.md) tracks 33 open, A08 partial and 13 controlled scopes. This document retains its historical observations and receipt scope; signed/hosted/authentic/traveller acceptance remains open.

**Direction: keep the experience-led stop planner and delegate driving to established map apps. The foundation is useful; Easy is still too demanding, and the live product is not ready for release.** Prioritize reliable planning, clear scope and genuinely different alternatives over more SDKs, settings or cosmetic features.

Reviewed application: [`6532435`](https://github.com/apocys/trip-app/tree/65324357c95c1e9271023474460a130fc10a34cc). This follow-up reviews the two delivered storage/update fixes after the [original 39-finding audit](PROJECT-REVIEW-2026-10-04.md). It retains those IDs, adds **A40–A42**, and updates the [roadmap](EXPERIENCE-ROADMAP.md). It changes documentation/evidence only: no product fix, provider activation, booking, device operation or deployment.

## Delivery assessment

| Delivered capability | Assessment | Boundary |
| --- | --- | --- |
| Exact address choices, map pins, visual day/stop itinerary | Useful and aligned with the core product; precise coordinates stay out of ordinary entry | Exact pins still do not verify entrances or motorway direction |
| Guided Easy entry, vehicle review and local profile reuse | Better than an exposed technical planner | Too many phases and prerequisites; energy discovery differs from inclusion; full one-click recommendation remains unaccepted |
| Reviewed meal/hotel/fuel/EV draft alternatives and Apply | Conservative source/timing guards are a strength | Bounded candidates, incomplete cash and preference/access evidence prevent a complete cheapest/recommended promise |
| Exact stop Change/Undo, detached road Recheck and manual next-stop progress | Good foundations for long-trip continuity | Supplier replacement, complete reassessment, unsaved process restoration and keyboard focus still have gaps |
| Google/Waze/Apple/Organic handoffs | Correct scope for a team without traffic/navigation infrastructure | Links are tested; signed receiving-app destinations and real departure journeys remain unaccepted |
| Denied-storage guard and truthful partial Clear | A07 is delivered for road-history startup and guarded mutations | Sample-trip mutations remain unsafe (A40); Saved cannot distinguish unavailable history from empty history (A32) |
| SHA-bound coherent installed shell | A08 advances materially: installed documents/modules now stay together | Missing-cache recovery is broken (A41); legacy migration, initial network delivery, API compatibility and hosted acceptance remain open |
| Large-text controls, icons, mascot and bilingual UI | Recognizable visual direction and useful phone-sized controls | French accessible names, validation focus, real screen readers and signed devices need further work |
| Persistent supplier attempt quotas and reproducible release gate | Strong controlled engineering foundation | Cancellation/deadlines, per-plan fairness, authentic unit economics and operational acceptance remain open |

## Fresh evidence and its limits

- All **560 executable fingerprints** in the retained [last full release receipt](assets/shell-coherence-release-verification.json) match the current reviewed source. That prior full run passed **2,110 Node tests and 268 groups across 17 mandatory browser suites**. This review did **not** rerun the full release gate.
- Fresh checks pass: **46 targeted Node tests**, lint/source hygiene across **435 files**, both TypeScript projects, and **11 served guided-journey groups** at EN/FR 320/390px. [Node output](assets/project-review-current-targeted-tests.log), [guided browser receipt](assets/project-review-current-guided-browser.json). Existing tests passing does not close the fresh defects.
- Fresh owned-loopback/source probes reproduce **A09** stale ready publication, **A10** two subsequent supplier dispatches after observed disconnect, **A11** valid-ticket eviction at unchanged time, and **A33** public health calls invoking the ledger outside ordinary rate limits. [Current-source receipt](assets/project-review-current-platform.json). These are synthetic providers, not billed upstream traffic.
- A genuine installed-worker probe reproduces **A41** after deleting one cached module; explicit update and online close/reopen do not repair it. Exact-function storage probes reproduce **A40** for read denial, corrupt JSON and non-array roots. [Technical evidence](assets/project-review-current-technical.json).
- The fresh guided screenshots still show one large draft at a time, **“€0.00 + ?”**, unknown time with stops and a review checkbox even though cash/energy/access remain incomplete. This extends **A15–A18**; it is not evidence of novice comprehension. [English summary](assets/project-review-current-summary-en-390.png), [French details](assets/project-review-current-details-fr-320.png).
- A separate [served-browser probe](assets/project-review-current-ux.json) covers French accessible names, invalid-profile recovery and next-stop Undo focus. The observed gaps extend A16/A28/A39 and add A42; physical screen-reader acceptance remains separate.

No authentic supplier, physical GPS, receiving map app, signed phone, hosted deployment or uncoached-traveller test was performed. Basemaps/external browser requests are blocked in the controlled journeys. Replay the retained probe text at its original work path on application `6532435`; the technical and UX probes use the recorded local Playwright path. Supply an existing runtime there or adapt a separate replay copy and record the change. The guided journey uses `PLAYWRIGHT_MODULE` with `scripts/guided-trip-browser-check.mjs`; preserve new outputs separately. Fresh probe files and receipts are retained byte for byte with [lineage](assets/project-review-current-lineage.json); earlier acceptance artifacts are unchanged.

## Full ordered issue list

**42 tracked findings: 40 open, one partial (A08), one controlled delivery (A07).** Six P0 rows are release/feature gates, not six newly reproduced critical bugs. Priorities: P0 relevant live capability/release; P1 dependable pilot/usefulness; P2 follow-up quality/scaling. Rank reflects consequence and dependencies; implement reliability work while preparing the evidence needed to close P0 gates. Stable A IDs are identifiers, not ranks.

Every retained finding links to its full evidence, impact, required change, acceptance and owner in the original report. New findings are detailed below. Concrete follow-up evidence extends existing items without inventing duplicate backlog tickets.

| Rank | ID | Priority | Issue and detailed acceptance | Next action | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | A01 | P0 | [Prove a complete authentic itinerary and payable cost](PROJECT-REVIEW-2026-10-04.md#a01) | Prove one authentic petrol and EV itinerary with complete party cash and calibrated time. | Open · Live gate |
| 2 | A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](PROJECT-REVIEW-2026-10-04.md#a02) | Reject unsupported coverage early; verify directed entrances, dated hours and essential needs. | Open · Live gate |
| 3 | A03 | P0 | [Validate EV energy and a reachable charging backup](PROJECT-REVIEW-2026-10-04.md#a03) | Validate energy/charging assumptions and require a reserve-reachable backup. | Open · Live gate |
| 4 | A04 | P0 | [Accept the exact signed phone release and receiving navigation app](PROJECT-REVIEW-2026-10-04.md#a04) | Accept exact signed phones and actual receiving-app destinations/lifecycle. | Open · Device gate |
| 5 | A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](PROJECT-REVIEW-2026-10-04.md#a05) | Approve supplier/display rights, exact Google identities, keys and visual licenses. | Open · Provider gate |
| 6 | A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](PROJECT-REVIEW-2026-10-04.md#a06) | Rehearse credentialed hosting, privacy, outages, restore and compatible rollback. | Open · Operations gate |
| 7 | A08 | P1 | [A waiting app update can mix HTML and executable releases](PROJECT-REVIEW-2026-10-04.md#a08) | Retain verified installed bridge; accept initial load, legacy migration and backend rollout. | Partial · installed bridge |
| 8 | A09 | P1 | [Trip estimates can publish ready after the road ticket expires](PROJECT-REVIEW-2026-10-04.md#a09) | Check original road expiry around every await and before publication. | Open · Reproduced |
| 9 | A10 | P1 | [Disconnected requests continue dispatching provider work](PROJECT-REVIEW-2026-10-04.md#a10) | Carry subscriber-aware cancellation through providers; preserve spent attempts. | Open · Reproduced |
| 10 | A11 | P1 | [Unrelated traffic invalidates valid trip tickets](PROJECT-REVIEW-2026-10-04.md#a11) | Isolate plan authority and define capacity admission without misleading expiry. | Open · Reproduced |
| 11 | A40 | P1 | [Sample-trip mutations can erase unreadable history](#a40) | Fail closed on sample-history reads before Save/Delete; only deliberate Clear erases. | Open · Reproduced |
| 12 | A41 | P1 | [Missing installed assets have no working same-release recovery](#a41) | Provide a localized integrity-checked repair path without mixing releases or deleting trips. | Open · Reproduced in installed browser |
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
| 36 | A35 | P2 | [Contacts and reservation context are not prominent at the next stop](PROJECT-REVIEW-2026-10-04.md#a35) | Put contact, reservation status and arrival instructions at the next stop. | Open · Code-backed UX gap |
| 37 | A36 | P2 | [Reminder status does not show the current due time and trip association](PROJECT-REVIEW-2026-10-04.md#a36) | Show reminder due time, associated trip and cancellation state. | Open · Code-backed UX gap |
| 38 | A42 | P2 | [Next-stop Undo loses keyboard focus](#a42) | Restore focus to the surviving next-stop control and announce changed progress. | Open · Observed in served browser |
| 39 | A37 | P2 | [Share full itinerary currently exports directions rather than a passenger plan](PROJECT-REVIEW-2026-10-04.md#a37) | Offer a passenger itinerary with dated stops and uncertainty, beyond directions. | Open · Code-backed scope |
| 40 | A38 | P2 | [First-trip status uses stale workflow language and implicit defaults](PROJECT-REVIEW-2026-10-04.md#a38) | Remove stale first-trip language and make important defaults visible. | Open · Observed copy + code |
| 41 | A39 | P2 | [Clear the provisional identity and test all motion/state visuals](PROJECT-REVIEW-2026-10-04.md#a39) | Approve identity/visual rights and finish motion and EN/FR accessibility-state coverage. | Open · Brand/accessibility gate |
| 42 | A07 | P1 | [Denied storage can interrupt planner startup](PROJECT-REVIEW-2026-10-04.md#a07) | Delivered for road-history startup/mutations; retain regression coverage. Sample mutations are A40. | Controlled road-history delivery |

## New findings and acceptance

<a id="a40"></a>
### A40 · P1 · Sample-trip mutations can erase unreadable history

**Evidence — reproduced exact-source behavior:** [app.js](../public/app.js), lines 322–327, returns `[]` after denied reads, invalid JSON or a non-array root. Save at 831–833 and Delete at 838 persist a list derived from that fallback. The [probe](assets/project-review-current-technical-probe.txt) extracts and executes the exact current `savedTrips`/`storeTrips` functions with synthetic storage. All three cases replace the original bytes when writes are allowed. Source wiring confirms both mutations use this path; a served Save/Delete failure matrix remains needed.

**Impact:** The road-history fix does not cover the other Saved list. A sample trip can contain a traveller's preferences and choices; an unreadable list must not be interpreted as authorization to overwrite it.

**Change:** Reuse guarded mutation semantics: reads may report unavailable to UI, but Save/Delete must fail before writing if history cannot be decoded/read. Keep deliberate Clear separate. Preserve name/current plan, distinguish invalid history from storage denial, and offer recovery without silent deletion.

**Acceptance:** Served EN/FR Save and Delete tests cover denied `getItem` with allowed `setItem`, corrupt JSON, non-array roots and valid history. Failed mutation retains original bytes and current input; normal Save/Delete and intentional Clear still work. **Owner:** Web persistence + UX QA. **Parent roadmap:** R14 R22. A07 remains scoped as delivered; this is its alternate-history blindspot.

<a id="a41"></a>
### A41 · P1 · Missing installed assets have no working same-release recovery

**Evidence — actual installed browser:** [sw.js](../public/sw.js), lines 31–33, returns 503 advising users to close all tabs and reconnect. The probe installs the current worker with `app.js` 200, removes only that active cached module, gets 503, calls `registration.update()`, closes every owned page and reopens online. `app.js` still returns 503; no waiting/installing worker is created because its script is unchanged. Candidate installation verifies bytes correctly; the missing piece is recovery. This models targeted cache-entry loss, not its frequency on real devices.

**Impact:** Integrity protection correctly avoids mixing bytes, but the displayed remedy does not work. The user can be locked out of planning despite having a connection; ordinary product initialization cannot run if its startup module is missing.

**Change:** Provide a short localized recovery surface and deliberate repair using the exact active release manifest/asset hashes. Preserve trip history and live inputs where possible. If exact old bytes are unavailable, explain a safe upgrade/recovery outcome rather than substituting new modules into the old document. Record the deployment's supported release-retention policy.

**Acceptance:** Actual installed-worker tests remove a module, document and whole owned cache separately. Same-release online repair produces matching document/module bytes, offline failure stays explicit, failed repair preserves unrelated caches/history, and a different server release never supplies mismatched executable bytes. Keep first-load/migration/API rollout gates under A08/A06. **Owner:** Web platform + release QA. **Parent roadmap:** R14 R16 R18 R23.

<a id="a42"></a>
### A42 · P2 · Next-stop Undo loses keyboard focus

**Evidence — served-browser observation:** [navigation-journey-ui.mjs](../public/navigation-journey-ui.mjs), lines 19–22, remembers only a focused element's `id`. The inline Undo control has `data-next-undo` but no ID; its click replaces the container. After declaring the destination reached, closing the modal and activating inline Undo with Enter, progress correctly changes from 1/1 to 0/1 but `document.activeElement` becomes BODY. This is a keyboard focus defect; no failed physical screen-reader result is inferred.

**Impact:** The traveller loses their place immediately after correcting arrival. The model is correct, but the next action requires rediscovering the control.

**Change:** Preserve semantic focus across redraws; when Undo disappears or completion changes, move to the surviving next-stop/navigation control. Announce the updated progress without reopening a modal or launching Maps.

**Acceptance:** Served keyboard tests cover inline and modal Reached/Undo, intermediate and final stops, rapid redraw and EN/FR. Focus remains on a relevant visible control, progress is correct, no supplier/GPS/navigation request occurs, and manual screen-reader checks remain under A04/A28. **Owner:** Navigation UX + accessibility QA. **Parent roadmap:** R15 R17 R25.

## More specific acceptance for existing UI issues

- **A16:** Invalid reusable-profile capacity `-1` shows a generic settings error, no `aria-invalid` field and BODY focus while the dialog stays open. [traveller-profile-ui.mjs](../public/traveller-profile-ui.mjs), lines 57–70, redraws after normalization fails without identifying/focusing the invalid field. Preserve typed values, expose the exact reason and focus the field; distinguish validation from failed device storage. This extends the existing unclear-prerequisites work.
- **A28 / A39:** French visible text coexists with English accessible names for main navigation, Places and search progress. [index.html](../public/index.html), lines 39–40/87/97; [app.js](../public/app.js), lines 410–415, updates selected controls but not these names. Include landmarks, groups, progress, errors, skip links and decorative image alternatives in the EN/FR accessibility inventory. Verify actual accessibility names in served tests, then screen readers on signed phones.
- **A18:** A large individual draft card is readable, but the phone shows only the start of the next option. Show a compact common comparison first: added time, payable-cost coverage, nights/stops and the meaningful trade-off. A zero known subtotal with unknown essentials should not anchor perceived total price at zero. Keep source details and review controls available without requiring reading every long card.
- **A17 / A29:** Applying a partial draft is allowed after a location/opening review declaration. Define what this acknowledgment means; do not let the traveller mistake it for verified availability or departure readiness. Observe this comprehension with uncoached travellers, including a failed supplier, a denied permission and a changed departure time.

## Recommended next delivery order

1. **Reliability:** A09–A11 and A40–A41; extend A10 across hotels, routing, EV catalog/tariffs and detours. Check cancellation before and after ledger waits, count spent attempts, and preserve shared work for remaining subscribers.
2. **Bounded service:** A12–A14/A23; agree deadlines and per-trip/provider allowances before fan-out, then preserve useful qualified partial alternatives.
3. **Easy comprehension:** A15–A18 plus profile errors and A42; one primary action per phase, clear partial scope, understandable missing requirements and quick visual comparisons.
4. **Recommendation quality:** A19–A24 plus A01–A03; meaningful hotel/energy/meal alternatives, confirmed coverage/access and complete comparable party cost. Keep quality-source rights separate from arithmetic.
5. **Release and recovery:** A04–A06/A25–A28/A31–A34; signed phone/receiving-app and hosted failure acceptance on the exact release.
6. **Traveller/business proof:** A29–A30 and passenger/contact/reminder/brand follow-ups. Measure successful unassisted completion and actual decision value before broader expansion.

No further feature implementation is part of this review request. The roadmap is ready for review; production readiness remains open.
