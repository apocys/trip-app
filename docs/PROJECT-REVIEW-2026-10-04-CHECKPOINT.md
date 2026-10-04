# Miloroute delivery review — current checkpoint, 4 October 2026

**The direction is right: make the journey easier by choosing useful pauses, stays, meals and energy stops, then hand driving to an established navigation app. The delivered product has stronger continuity and recovery; its complete, intuitive Easy journey and authentic cost optimization remain unproven.** The next investment should be a bounded, understandable trip decision, followed by one authentic supported pilot journey.

Reviewed application: [`6c32fc4`](https://github.com/apocys/trip-app/tree/6c32fc4008949fc35b0ef200fd217d0869690376). This checkpoint changes documentation and retains review evidence. Implementation is paused for the review; no issue below is closed by documenting it. No production service has been deployed.

**47 stable findings: 33 open, A08 partial, 13 controlled delivered scopes.** Six P0 gates, 33 P1 items and eight P2 items. P0 denotes an unaccepted capability or release gate, rather than six newly discovered critical vulnerabilities. The full ordered register below is the known backlog from the reviewed seams, not a guarantee that every defect has been found. New observations extend existing IDs instead of duplicating them.

## What was delivered

| Area | Delivered value | Remaining practical limit |
| --- | --- | --- |
| Exact locations and map | Address candidates, chosen pins, explicit foreground location, attributed roads and ordered waypoints; ordinary wording now asks for addresses and places | An exact pin does not prove a legal entrance, motorway carriageway or open service; current signed-device GPS acceptance remains open |
| Experience planning | Easy/Customize, local profile reuse, dated meals and stays, bounded fuel/EV source branches, review/Apply and visual itinerary | Complete party cash, meaningful preference ranking, combined pauses and one-click comprehension are not accepted |
| Editing and continuity | Guarded Change/Undo, detached Recheck, trip-local meal policy, preserved commitments and historical saved progress | Unsaved native process-loss recovery, supplier replacement and all local-data deletion need acceptance |
| Travel day | Next-stop planned arrival/timezone, declared reservation/stay dates, independent Call/Source links, Details fallback and manual progress | These are planning/declaration states; actual arrival, live reservation and receiving-map entrance/lifecycle require separate proof |
| Search reliability | Original source expiry, independent shared subscribers, retained spent attempts, ticket admission, truthful busy/rate-limit retry and cancellation/drain safeguards | Whole-Generate deadlines, fair supplier allowances, measured hosting latency and shutdown/restart are incomplete |
| Saved history | Fail-closed sample/road Save/Delete on unreadable or mixed damaged history, explicit Retry/Clear and input preservation | Broader local inventory, native reminders, storage-denied restoration and migration remain bounded gaps |
| Installed app repair | Script-free EN/FR recovery, same-release integrity checks, explicit Reopen, saved-trip and healthy-tab preservation | Initial loads, legacy workers, compatible old-release hosting and signed physical release acceptance remain open |

The visual identity, mascot, icons and map-led layout are coherent foundations. The main value gap is decision quality and effort: a traveller should understand what is included, why a stop suits them, which obligations are unknown and what to do next.

## Evidence and limits of this review

The retained [full release receipt](assets/installed-repair-release-verification.json) passes **2,404 Node tests and 412 groups across 23 mandatory browser suites**, lint on 462 files, both typechecks and isolated build/served parity. It was captured on dirty base `240c3e9`; this review freshly compared all **587 recorded executable fingerprints** with the committed checkpoint and found zero mismatches. This is matching-byte evidence, **not a new full-suite or clean-revision run**. All four manual families—authentic trip, signed phones, operations and traveller—remain unaccepted.

Fresh review observations use an owned loopback fixture, synthetic roads/hotels/fuel/charging, real current application code and headless phone-sized browsers. Four states were captured: initial Easy at EN390, long-trip intake at EN390 and FR320, and source options at FR320. There were zero JavaScript page errors and zero horizontal document overflows in those states. External requests, including map tiles, were blocked deliberately; a blank map in these captures is not evidence of a map-provider regression. This review did not exercise a complete generated itinerary, every scroll/keyboard state, physical GPS, signed devices, authentic prices, booking or receiving navigation apps.

[Fresh observations](assets/checkpoint-review-ui-observations.json), [probe source](assets/checkpoint-review-ui-probe.txt) and [hash/source binding](assets/checkpoint-review-evidence.json) are retained. To replay, restore the probe as `work/checkpoint-review/ui-probe.mjs` in this checkpoint and run with Node; its Playwright import uses the already installed local runtime. The probe creates and closes its own fixture/browser. Replays produce new observations; preserve original evidence.

Fresh source-hygiene/shell checks passed on 462 executable files, both TypeScript projects passed, and 139 targeted meal-budget/source-UI/schedule regressions passed (zero failures, cancellations or skips). Documentation links, anchors and all 47 unique ranked rows were checked. Passing regressions protect current conservative behavior; they do not close the identified product gaps. Detailed source findings below are code-backed unless explicitly marked observed; none claims measured production latency, a paid incident, physical clipping or lost counters.

## Fresh and strengthened blindspots

<a id="a12"></a>
### A12 — One deadline must govern the complete Generate operation

**P1 · Platform + performance QA.** [HTTP lifetime](../server/app.mjs) at lines 95–98 observes disconnect, while the catch around line 305 suppresses responses on an aborted signal. [Comparison](../server/itinerary-comparison.mjs) permits 24 candidates and quotes tolls sequentially (184, 237–243). With [eight-second toll timeouts](../server/tolls.mjs) after ledger reservation, the theoretical supplier waiting bound is **192 seconds**, before other work; [Caddy](../deployment/Caddyfile) waits 35 seconds for headers. This arithmetic is not an observed latency measurement. One meal corridor's 25-second timer does not bound Generate across several HTTP phases.

**Impact:** a supported search can appear stalled or fail at the edge, with confusing retry and retained spending. **Acceptance:** one fixed server-owned lifetime across preparation, authorized reroutes and comparison, including body reception/admission/ledger waits. Return a distinct deadline outcome while the transport is still connected. Preserve shared surviving subscribers and occupied physical slots until drain; prevent new dispatch and expired publication, rather than claiming stubborn I/O instantly stops. Test real HTTP and the actual Caddy configuration. Do not close A12 with independent timers per HTTP phase.

<a id="a13"></a>
### A13 — Bound actual supplier work per plan and preserve an opportunity for the next caller

**P1 · Provider platform + planner.** [Meal preparation](../public/meal-source-preparation.mjs) allows 18 ordinary or 42 EV corridors, each sampling at most three areas: theoretical maxima **54/126**. [The durable restaurant cap](../server/provider-budget.mjs) is **38 daily attempts**. Caches/shared work reduce actual attempts. Global durable spend and IP HTTP throttling currently provide no non-resettable allowance spanning one Generate.

**Impact:** one cold long trip can consume the shared restaurant service and still return no usable complete draft. **Acceptance:** bounded opaque operation identity shared across every phase/candidate; admission that cannot reset through renamed candidates, arbitrary IDs, retries or legacy endpoint bypass. Count physical cold dispatch once, disclose cache/join accounting, retain failed spent attempts and bound context issuance. Demonstrate the exact second-caller opportunity under a fresh configured cap; explain shared-NAT/anonymous limits rather than promising unlimited-user fairness. Include unpaid OSRM/IGN work in elapsed/workload bounds. Implement alongside A14 so a cap does not silently remove required meals or invent a complete price.

<a id="a16"></a>
### A16 — A disabled primary action does not explain how to become ready

**P1 · Product UX + client engineering.** Fresh [EN390 intake](assets/checkpoint-review-long-trip-intake-en-390.png) and [FR320 intake](assets/checkpoint-review-long-trip-intake-fr-320.png) show disabled Create trip drafts with missing timing, nationality and next-stay departure. [The render/validation seam](../public/trip-source-preparation-ui.mjs) (62, 157, 166–172) guards the button, while detailed submit feedback cannot be invoked through a disabled button. At FR320, required fields are inside a scrollable body beneath the first choices; this is discoverability evidence, not a clipping claim.

**Acceptance:** show one short current blocking reason beside the primary action and an enabled correction action that reveals/focuses the exact field. Keep typed values; use human nationality/fuel choices instead of requiring provider codes. Verify missing time, next-day departure, rest, compatibility and EV model in EN/FR at 320/390px and with keyboard/large text. Retain the delivered address/pin wording.

<a id="a15"></a>
### A15 — Finding stations and including a purchase are different choices

**P1 · Product UX + energy planning.** Source intake defaults energy discovery checked, but `fuelPlan`/`evPlan` false ([source UI](../public/trip-source-preparation-ui.mjs), 32–35, 128, 163). The fresh capture shows checked Fuel/E10. Finding station options does not establish an included refill in the eventual draft.

**Acceptance:** express Find stations versus Plan a refill/charge before searching, with a short resulting-scope label. A supported complete profile should enter the included-energy path through one understandable action. Unsupported paths should explain what is missing. Never convert an unknown energy cost into zero to simplify the card.

<a id="a18"></a>
### A18 — Compare decisions, rather than several long cards

**P1 · Product UX + planner.** [Draft cards](../public/trip-source-preparation-ui.mjs), 123–130, emphasize known subtotal even when full cost is unknown; stop differences sit in separate itinerary disclosures. [Manual comparison](../public/itinerary-comparison-ui.mjs), around 529–530, also emphasizes a subtotal. A prominent €0 + ? can anchor a cheap impression. This is a source-backed risk; the fresh review did not render a complete draft comparison or observe a traveller being misled.

**Acceptance:** lead with Cost incomplete when required payments remain unknown, with a secondary known subtotal. Compare added time, changed stay/meal/charger, known obligations, unresolved payments and the short recommendation reason against the same reference. Keep “shortest driving” distinct from shortest elapsed trip. Ask uncoached travellers to explain differences without opening every disclosure (A29).

<a id="a21"></a>
### A21 / A02 — Personal preferences are not yet evidence of suitability

**P1 recommendation; P0 essential-needs gate · Domain engineering + product.** Food preferences invalidate stale identities, but the automatic restaurant shortlist relies on reported distance; dietary suitability and entrances remain unknown ([restaurant search](../public/restaurant-search.mjs), 21–22; [provider mapping](../server/restaurants.mjs), 91–99; [Easy selection](../public/easy-trip-drafts.mjs), 139–150). [Hotel branches](../public/easy-hotel-drafts.mjs), 90–95, initially order by provider identity.

**Acceptance:** distinguish soft tastes from essential needs. Rank by permitted evidenced preference fit; show a short reason and alternatives. Unverified allergy, accessibility or access requirements must remain unresolved and must not become qualified recommendations. A Google rating helps quality comparison only after exact identity/display rights are accepted (A05); it does not prove plug availability, opening hours or dietary safety.

<a id="a22"></a>
### A22 — The core experience needs genuinely useful combined pauses

**P1 · Planner + domain QA.** Meal selection excludes coordinates already occupied by fixed stops ([Easy drafts](../public/easy-trip-drafts.mjs), 141); [the schedule](../public/trip-schedule.mjs), 130–138/204–208, accounts for energy service and rest sequentially. Meal, charging and hotel timing remain separate. Current conservative accounting is honest, but does not yet deliver the convenient charge/eat/rest pause central to the concept.

**Acceptance:** combine only with verified vehicle/connector, parking/walking/entrance access, restaurant hours and overlapping service/rest windows. Count evidenced overlap once. Show combined-purpose icons and explain the benefit; retain separate timing when access/overlap is unknown. Never infer that a meal or charge automatically satisfies all required rest.

<a id="a01"></a>
### A01 / A02 — Future schedules can reuse a departure-now traffic basis

**P0 authentic timing gate with a concrete P1 implementation gap · Routing + domain QA.** [Route input](../server/geography.mjs), 83–98, accepts points without departure time. TomTom always requests `departAt: now` and caches by coordinates (214–217). Its disclosure correctly says departure now. [Trip scheduling](../public/trip-schedule.mjs), 122–126, adds road durations to the traveller's chosen date/time, including different overnight departures.

**Acceptance:** surface the timing basis at itinerary level. Either keep current-condition durations explicitly provisional and withhold dated feasibility claims, or bind accepted departure instants to routed legs/cache/source authority. Test future departure, changed departure and overnight legs; calibrate authentic forecasts separately. More decimal precision is not more confidence: cent arithmetic cannot establish an accurate payable total.

<a id="a06"></a>
### A06 / A34 — Socket closure is not proof that supplier and ledger work drained

**P0 hosted/restart gate with a concrete P1 implementation gap · Platform + operator.** [Shutdown](../server/index.mjs), 12–14, exits when server sockets close or after ten seconds. [Request coalescing](../server/request-lifetime.mjs) intentionally retains physically draining work; [ledger persistence](../server/provider-budget.mjs), 94–126, completes asynchronously and crashed locks deliberately fail closed (79). There is no fresh reproduced lost-counter or shutdown incident in this review.

**Acceptance:** stop admission, track acknowledged owned drains and ledger writes, and define bounded graceful/forced-stop outcomes. Rehearse SIGTERM during reservation, write/sync/rename and cancelled supplier drain; preserve spend, diagnose abandoned locks and recover only after all app instances stop. Include counter-preserving restore/rollback and release-compatible cache/backend hosting. Matching executable fingerprints do not close deployment configuration coverage (A31).

<a id="a36"></a>
### A36 — Reminders need visible due time, trip association and lifecycle truth

**P2 · Mobile + product.** [The mobile bridge](../public/mobile.mjs), 119, reports an ID rather than durable due/trip readback. Android uses an inexact alarm, no boot receiver, and taps open the root activity ([activity](../native/android/app/src/main/java/app/miloroute/MainActivity.java), 535–539; [receiver](../native/android/app/src/main/java/app/miloroute/ReminderReceiver.java), 65–68; [manifest](../native/android/app/src/main/AndroidManifest.xml)). iOS uses one replaceable notification identifier ([bridge](../native/ios/Miloroute/TripWebView.swift), 395–399).

**Acceptance:** native readback of pending/due/trip/replacement/cancellation; decide and disclose reboot behavior. Signed-device tests cover reboot, cold tap, changed/deleted trip, denied notifications and late delivery. Describe a reminder, without implying continuous fatigue monitoring.

<a id="a39"></a>
### A39 / A12 — Loading should explain actual work and retain a truthful way out

**P2 presentation; P1 deadline dependency · UX + client/platform.** Mascot and Cancel exist. Preparation runs stay → energy → meals under generic loading; later completed/total counts concern candidate checks ([source UI](../public/trip-source-preparation-ui.mjs), 157, 182–197). The existing cancellation safeguards remain delivered; the issue is understandable stage and bounded waiting.

**Acceptance:** a short icon-led current stage, labelled candidate counts, accessible Cancel and timeout/allowance recovery preserving inputs. Avoid fabricated overall percentages. Test slow sources, reduced motion and screen-reader announcements. Complete identity/assets licensing before publication.

## Full ordered issue register

Order retains launch consequence first, then engineering dependencies and traveller impact. Delivered scopes remain at the end for traceability. Every row includes a concrete action and links the original detailed finding or current delivery contract. The strengthened findings above govern their current acceptance. **Run A29 uncoached-traveller checks alongside early A15–A18 design work; its rank is not a reason to defer them.**

| Rank | ID | Priority | Issue and detailed evidence | Acceptance / next action | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | A01 | P0 | [Prove a complete authentic itinerary and payable cost](#a01) | Prove authentic petrol/EV party cash and calibrated dated timing; qualify departure-now durations or bind actual leg departures. | Open · Live gate |
| 2 | A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](#a01) | Reject unsupported coverage; verify directed entrances, venue-local dated hours and essential needs, including routing time basis. | Open · Live gate |
| 3 | A03 | P0 | [Validate EV energy and a reachable charging backup](PROJECT-REVIEW-2026-10-04.md#a03) | Validate energy/charging assumptions and require a reserve-reachable backup. | Open · Live gate |
| 4 | A04 | P0 | [Accept the exact signed phone release and receiving navigation app](PROJECT-REVIEW-2026-10-04.md#a04) | Accept exact signed phones and actual receiving-app destinations/lifecycle. | Open · Device gate |
| 5 | A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](PROJECT-REVIEW-2026-10-04.md#a05) | Approve supplier/display rights, exact Google identities, keys and visual licenses. | Open · Provider gate |
| 6 | A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](#a06) | Rehearse hosting/privacy/outages, owned shutdown/ledger drain, counter-preserving restore and compatible rollback. | Open · Operations gate |
| 7 | A08 | P1 | [Installed-release coherence still lacks initial-load and migration acceptance](PROJECT-REVIEW-2026-10-04.md#a08) | Retain verified installed bridge; accept initial load, legacy migration and backend rollout. | Partial · installed bridge |
| 8 | A12 | P1 | [Search work can outlive the reverse-proxy deadline](#a12) | Enforce one fixed Generate deadline across HTTP phases, authorized reroutes, admission/ledger waits; test typed outcomes and actual Caddy. | Open · Code-backed |
| 9 | A13 | P1 | [A single Easy plan can exceed the global restaurant allowance](#a13) | Enforce non-resettable per-plan cold-work allowances across phases/legacy endpoints; deduplicate and prove a bounded second-caller opportunity. | Open · Code-backed |
| 10 | A14 | P1 | [One candidate failure discards otherwise useful alternatives](PROJECT-REVIEW-2026-10-04.md#a14) | Retain valid candidate-local alternatives; reject shared-authority/integrity failures. | Open · Verified policy |
| 11 | A15 | P1 | [Selecting fuel discovery does not mean fuel is included in the trip](#a15) | Distinguish Find stations from Plan a refill/charge before search; show the resulting included-energy scope. | Open · Observed UI + code |
| 12 | A16 | P1 | [Easy intake exposes provider codes and unclear prerequisites](#a16) | Retain address/pin wording; show the exact reason Generate is disabled, reveal/focus missing fields and translate provider codes. | Open · Observed UI |
| 13 | A17 | P1 | [The interface blurs a road preview and a ready travel plan](PROJECT-REVIEW-2026-10-04.md#a17) | Separate road preview, reviewed partial draft and departure-ready trip. | Open · Observed UI |
| 14 | A18 | P1 | [Phone alternatives are difficult to compare at a glance](#a18) | Lead with incomplete cost when applicable; compare added time, changed stops, obligations and recommendation reasons without opening every card. | Open · Observed UI |
| 15 | A19 | P1 | [Fuel and EV shortlists omit useful branches](PROJECT-REVIEW-2026-10-04.md#a19) | Improve fuel/EV branch coverage within explicit bounds and disclose omitted branches. | Open · Code-backed |
| 16 | A20 | P1 | [Two-night hotel alternatives can all share the same first stay](PROJECT-REVIEW-2026-10-04.md#a20) | Vary both nights meaningfully instead of only later hotels. | Open · Code-backed |
| 17 | A21 | P1 | [Preference fit does not yet drive the experience recommendation](#a21) | Separate soft preferences/hard needs; rank using permitted evidenced fit with a reason and alternatives; unknown needs stay unresolved. | Open · Code-backed scope |
| 18 | A22 | P1 | [Lunch, rest and charging cannot yet share a qualified pause](#a22) | Qualify shared food/charge/rest access and temporal overlap; count evidenced overlap once and retain separate timing otherwise. | Open · Code-backed scope |
| 19 | A23 | P1 | [Long-trip stop capacity is checked too late](PROJECT-REVIEW-2026-10-04.md#a23) | Reject infeasible stop capacity before expensive discovery. | Open · Code-backed |
| 20 | A24 | P1 | [Toll assumptions do not cover vehicle class or payment profile](PROJECT-REVIEW-2026-10-04.md#a24) | Represent vehicle class, toll eligibility and actual payment assumptions. | Open · Code-backed scope |
| 21 | A25 | P1 | [Saving a GPS origin loses its uncertainty](PROJECT-REVIEW-2026-10-04.md#a25) | Retain historical GPS accuracy/provenance and an explicit correction flow. | Open · Reproduced |
| 22 | A26 | P1 | [Native process loss can discard the active unsaved trip](PROJECT-REVIEW-2026-10-04.md#a26) | Restore active unsaved native trips after process loss without restoring fresh quotes. | Open · Code-backed recovery gap |
| 23 | A27 | P1 | [Offline saved planning is not offline departure readiness](PROJECT-REVIEW-2026-10-04.md#a27) | Provide a departure checklist for offline maps, saved contacts and handoff readiness. | Open · Code-backed readiness gap |
| 24 | A28 | P1 | [Native error screens need large-text and short-screen acceptance](PROJECT-REVIEW-2026-10-04.md#a28) | Test error screens, screen readers and text/fold/keyboard states on signed devices. | Open · Layout risk; device test pending |
| 25 | A29 | P1 | [Prove simplicity with uncoached travellers](PROJECT-REVIEW-2026-10-04.md#a29) | Observe uncoached travellers completing and explaining one supported trip. | Open · Evidence gap |
| 26 | A30 | P1 | [Validate economic value and support cost before expansion](PROJECT-REVIEW-2026-10-04.md#a30) | Measure actual savings, conversion, query/support cost and price accuracy. | Open · Evidence gap |
| 27 | A31 | P1 | [Deployment configuration is outside the release fingerprint](PROJECT-REVIEW-2026-10-04.md#a31) | Bind deployment/static/API configuration and toolchain to release acceptance. | Open · Code-backed assurance gap |
| 28 | A32 | P1 | [Local data controls need one understandable inventory](PROJECT-REVIEW-2026-10-04.md#a32) | Explain saved/failed/unavailable local data, owned orphan repair caches after cleanup denial, and deliberate deletion controls. | Open · Code-backed UX gap |
| 29 | A33 | P2 | [Public liveness repeatedly touches the quota ledger](PROJECT-REVIEW-2026-10-04.md#a33) | Separate cheap liveness from quota-ledger readiness; measure contention. | Open · Reproduced bypass; impact unmeasured |
| 30 | A34 | P2 | [Restart and replica routing lose in-memory source authority](PROJECT-REVIEW-2026-10-04.md#a34) | Define restart/replica authority and bounded recovery before scaling. | Open · Code-backed scaling gap |
| 31 | A36 | P2 | [Reminder status does not show the current due time and trip association](#a36) | Read back due/trip/replacement/cancellation state; decide reboot behavior and test signed cold taps/denial/late delivery. | Open · Code-backed UX gap |
| 32 | A37 | P2 | [Share full itinerary currently exports directions rather than a passenger plan](PROJECT-REVIEW-2026-10-04.md#a37) | Offer a passenger itinerary with dated stops and uncertainty, beyond directions. | Open · Code-backed scope |
| 33 | A38 | P2 | [First-trip status uses stale workflow language and implicit defaults](PROJECT-REVIEW-2026-10-04.md#a38) | Remove stale first-trip language and make important defaults visible. | Open · Observed copy + code |
| 34 | A39 | P2 | [Clear the provisional identity and test all motion/state visuals](#a39) | Approve identity/visual rights; show actual search stage and labelled candidate counts; verify reduced-motion/screen-reader/recovery states. | Open · Brand/accessibility gate |
| 35 | A41 | P1 | [Missing installed assets now have explicit same-release recovery](INSTALLED-APP-REPAIR.md) | Retain embedded EN/FR repair, exact manifest/assets, bounded waits, saved-trip/healthy-tab preservation and explicit Reopen. Hosted release retention, legacy workers and signed devices remain separate. | Controlled delivery · 22 actual installed groups + full frozen gate |
| 36 | A35 | P1 | [Next-stop contact, arrival and reservation context is incomplete](PROJECT-REVIEW-2026-10-04-LATEST.md#a35-extension) | Show exact next-stop planned arrival/timezone, declared stay dates/reservation, independent Call/Source and Details fallback; expiry-safe. | Controlled delivery · 21 served groups + full frozen gate |
| 37 | A46 | P1 | [Trip-local meal policy and visible legacy correction](PROJECT-REVIEW-2026-10-04-AUDIT.md#a46) | Retain trip-local policy/visible correction; disclose automatic online Open routing; prove exact one-call/no discovery and paid routing cap boundaries. | Controlled delivery · 24 served groups + real HTTP/ledger boundaries |
| 38 | A42 | P2 | [Next-stop Undo loses keyboard focus](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a42) | Keep main-card Undo focus and fall back to Navigate when the action disappears; retain dialog progress focus. | Controlled delivery · actual main-card keyboard transition + regression |
| 39 | A11 | P1 | [Ticket admission and truthful busy/rate-limit recovery](PROJECT-REVIEW-2026-10-04-AUDIT.md#a11) | Validate before capacity; retain tickets; preserve declarations; distinguish rate/capacity/expiry; deliberate Retry-After retry. | Controlled delivery · 34 served groups + full frozen gate |
| 40 | A40 | P1 | [Sample-history protection and recovery](PROJECT-REVIEW-2026-10-04-AUDIT.md#a40) | Retain whole-array fail-closed Save/Delete, explicit Retry/Clear, input preservation and newest-20 Save policy. | Controlled delivery · 21 served groups + full frozen gate |
| 41 | A47 | P1 | [Road-history writes silently discard damaged records](PROJECT-REVIEW-2026-10-04-AUDIT.md#a47) | Fail closed on mixed/oversize/unreadable original history before Save/Delete/progress; explicit read-only Retry/Clear. | Controlled delivery · 19 served groups + full frozen gate |
| 42 | A09 | P1 | [Trip estimates can publish ready after the road ticket expires](PROJECT-REVIEW-2026-10-04.md#a09) | Check original road expiry around every await and before publication. | Controlled delivery · full gate verified |
| 43 | A10 | P1 | [Disconnected requests continue dispatching provider work](PROJECT-REVIEW-2026-10-04.md#a10) | Carry subscriber-aware cancellation through providers; preserve spent attempts. | Controlled delivery · full gate verified |
| 44 | A43 | P1 | [Expiry can leave the location/routing lane permanently busy](PROJECT-REVIEW-2026-10-04-LATEST.md#a43) | Release lane ownership when the pre-dispatch authority check fails. | Controlled delivery · full gate verified |
| 45 | A44 | P1 | [Confirming a stay discards unsaved dates and guest edits](PROJECT-REVIEW-2026-10-04-LATEST.md#a44) | Review/save or explicitly discard edited stay details before changing reservation state. | Controlled delivery · full gate verified |
| 46 | A45 | P2 | [Fuel/charging cache hits expose nested mutable records](PROJECT-REVIEW-2026-10-04-LATEST.md#a45) | Detach public supplier result records consistently; retain internal national-feed sharing. | Controlled delivery · full gate verified |
| 47 | A07 | P1 | [Denied storage can interrupt planner startup](PROJECT-REVIEW-2026-10-04.md#a07) | Delivered for road-history startup/mutations; retain regression coverage. Sample mutations are A40. | Controlled road-history delivery |

## Recommended next work

1. Complete A12/A13 with A14's explicit qualified-partial boundary: one operation, fixed deadline, bounded actual supplier work, useful recovery and preserved current itinerary.
2. Simplify A15–A18 into one obvious correction/action and a compact decision comparison. Run A29 with uncoached travellers immediately alongside that work; measure task completion, repeated corrections and understanding of costs/bookings/offline scope.
3. Accept one supported authentic petrol itinerary and one EV itinerary (A01–A03/A05), including full party payments, usable entrances, dated hours, contact alternatives and a reserve-reachable charging backup.
4. Accept the exact signed phone/reception/lifecycle matrix and hosted shutdown/outage/restore/privacy release (A04/A06/A08/A26–A28/A31).
5. Measure savings, supplier attempts, wait times and support cost (A30); then expand coverage and experience ranking. Keep native map SDKs on their existing roadmap stage while established apps handle driving.

Provider credentials alone will not close these gates. Contracts/display rights, coverage, temporal validity, exact receiving destinations and operator evidence are also required. The reviewed implementation remains intact while the user considers this ordered backlog.
