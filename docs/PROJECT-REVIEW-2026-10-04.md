# Miloroute whole-project review — 4 October 2026

**Current follow-up:** [assessment at 6532435 and complete 42-issue ranking](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md) verifies the two deliveries, reproduces remaining backend defects and adds A40–A42. This original 39-finding audit keeps its original source/evidence scope.

**Additional controlled delivery:** [coherent installed-shell bridge](SHELL-COHERENCE.md) advances A08 with genuine incompatible-release and installation-integrity acceptance. The original audit remains ae2dc42-scoped; initial network loading, legacy migration and signed/hosted release gates remain open.

**Subsequent delivery:** [storage resilience](STORAGE-RESILIENCE.md) now resolves A07 at controlled web acceptance, including fail-closed history writes and truthful partial Clear. Original findings/probes below retain application ae2dc42 scope; other findings and signed/live release gates remain open.

**Verdict: keep the experience-led trip planner and external driving apps. The product direction is right; the complete Easy promise and live release are not yet accepted.** Prioritize dependable state, genuinely useful alternatives and one supported complete journey before more features or native map SDK work.

Reviewed application: [`ae2dc42`](https://github.com/apocys/trip-app/tree/ae2dc42c5f815a730ca684a43d495ae4e8a6d4a9). This review adds documentation and retained evidence only. It does not fix the issues below, activate accounts, deploy a service or supersede honest sample/reference labels. The [3 October approved review](PROJECT-REVIEW-2026-10-03.md) remains historical; its R01–R30 IDs are preserved. The [roadmap](EXPERIENCE-ROADMAP.md) now contains this ranked action queue. New findings are review backlog, not a claim of further user approval or acceptance.

## What was delivered, and whether it helps

| Delivered since the previous review | Assessment | Remaining boundary |
| --- | --- | --- |
| Guided Easy road → stop continuation, visible vehicle review and explicit saved-profile return | Removes several hidden controls and keeps the traveller in the planner | Source-vs-plan scope, guest details and missing prerequisites still require interpretation; full one-click journey unaccepted |
| Day-by-day visual itinerary, selected pins, exact-address Change and guarded historical Undo | A useful foundation for the core experience and editing | Supplier replacement, complete cash reassessment and broader changes remain open |
| Detached road Recheck with explicit starting-state confirmation | Correctly separates retained plans from fresh authority | Recovery through denied storage, updates and native process loss still has gaps |
| Next-stop app choice, manual arrival/Undo and saved progress | Fits the choice to let Google/Waze/Apple/Organic own driving | Current signed receiving-app/entrance and lifecycle acceptance remain open |
| Enlarged EN/FR web controls and selected native keyboard/text checks | Meaningful accessibility work rather than decorative polish | Error states, physical signed releases, inner fold, screen readers and broad font/device matrix need proof |
| Persistent single-host restaurant attempt quotas and fail-closed guards | Protects spending across restarts and local processes | Per-plan fairness, cancellation, workload limits and measured economics are incomplete |

The mascot, map-led layout, icons and existing exact-point workflow give the platform an identity. The largest product gap is now decision quality: users need a sensible plan with understandable alternatives, not simply more settings, more animations or more nominal choices. The current strict treatment of unknown data is a strength and must survive simplification.

## Evidence and priority rules

- **P0:** gates the relevant authentic capability or public release, not labelled local demonstrations. These are explicit acceptance gaps, not six newly reproduced critical bugs.
- **P1:** material reliability, usefulness or pilot-readiness work. Reproduced defects come before breadth expansion; dependencies can be fixed before the higher-ranked gates are accepted.
- **P2:** meaningful quality/scaling work after the pilot foundations, or earlier when cheap and on the same path.
- **Reproduced:** an actual deterministic source/owned-loopback probe. **Observed UI:** actual in-app-browser interaction with a synthetic local fixture. **Code-backed:** traceable implementation/configuration evidence, without measured live/device consequences. **Gate/risk:** missing acceptance, not assumed failure.

The preceding full release receipt records **2,089 Node tests and 243 groups across 15 mandatory browser suites**, plus lint/typecheck/build parity. Its recorded revision is `90b1dd6` with a dirty working tree; this review verifies all **554 recorded executable fingerprints match the committed reviewed application**. Those counts are retained earlier acceptance, **not a full-suite rerun for this review** and not production certification. Fresh documentation checks passed local links/JSON/ordered anchors, source hygiene on 429 files and both TypeScript projects using the existing 6.0.3 compiler and Node types 26.4.1; no dependencies were installed.

This review retains four platform cases (three defects and one unbounded-health diagnostic behavior), three mobile/storage/update source reproductions and three passing targeted existing domain regressions. Passing domain tests confirm current conservative rejection policy, not that it is the preferred UX. The update probe confirms release mixing; a rendered incompatibility between real releases remains a requested test. Health contention, proxy latency and physical error-screen clipping were not measured.

The visible walkthrough used an owned loopback test fixture with public Lyon/Montélimar landmark input and synthetic roads/hotels/energy/meals: no authentic travel recommendation, booking, GPS collection or account activation. Desktop and settled 390×844 phone-sized results are retained; this is not a Z Fold or iPhone test. The owned tab/server were closed and the viewport restored. [Byte lineage and source binding](assets/project-review-2026-10-04-lineage.json), [platform receipt](assets/project-review-2026-10-04-platform.json), [mobile receipt](assets/project-review-2026-10-04-mobile.json), [domain evidence](assets/project-review-2026-10-04-domain.json), [UI walkthrough](assets/project-review-2026-10-04-ui.json). The platform/mobile probe sources are retained verbatim as [text](assets/project-review-2026-10-04-platform-probe.txt) and [text](assets/project-review-2026-10-04-mobile-probe.txt); original receipts retain their original work paths. For replay, use a fresh checkout of ae2dc42, restore the verbatim platform/mobile text to the exact original paths work/review-oct4-platform/probe.mjs and work/review-oct4-mobile/probe.mjs, then run each with Node from that checkout’s repository root. The platform probe fingerprints its own exact path; the mobile probe locates the repository through its invocation directory and refuses to overwrite a sibling receipt. Outputs are newly dated receipts: preserve them separately rather than replacing retained evidence.

## Full ordered issue list

All **39** findings below map to the existing roadmap. Their order combines release consequence, dependency and user value; P0 gates may need supplier/operator/device work in parallel with the immediately actionable P1 fixes.

| Order | Priority | Issue | Evidence | Existing roadmap |
| --- | --- | --- | --- | --- |
| A01 | P0 | [Prove a complete authentic itinerary and payable cost](#a01) | Live gate | R04 R05 R09 |
| A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](#a02) | Live gate | R06 R07 R08 |
| A03 | P0 | [Validate EV energy and a reachable charging backup](#a03) | Live gate | R10 |
| A04 | P0 | [Accept the exact signed phone release and receiving navigation app](#a04) | Device gate | R16 R17 |
| A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](#a05) | Provider gate | R11 R13 R25 |
| A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](#a06) | Operations gate | R19 R20 R22 |
| A07 | P1 | [Denied storage can interrupt planner startup](#a07) | Reproduced | R14 R22 |
| A08 | P1 | [A waiting app update can mix HTML and executable releases](#a08) | Reproduced | R14 R16 R23 |
| A09 | P1 | [Trip estimates can publish ready after the road ticket expires](#a09) | Reproduced | R08 R19 |
| A10 | P1 | [Disconnected requests continue dispatching provider work](#a10) | Reproduced | R20 R21 |
| A11 | P1 | [Unrelated traffic invalidates valid trip tickets](#a11) | Reproduced | R14 R19 R21 |
| A12 | P1 | [Search work can outlive the reverse-proxy deadline](#a12) | Code-backed | R19 R21 |
| A13 | P1 | [A single Easy plan can exceed the global restaurant allowance](#a13) | Code-backed | R15 R20 R21 |
| A14 | P1 | [One candidate failure discards otherwise useful alternatives](#a14) | Verified policy | R02 R04 R12 R26 |
| A15 | P1 | [Selecting fuel discovery does not mean fuel is included in the trip](#a15) | Observed UI + code | R02 R06 R10 |
| A16 | P1 | [Easy intake exposes provider codes and unclear prerequisites](#a16) | Observed UI | R02 R03 |
| A17 | P1 | [The interface blurs a road preview and a ready travel plan](#a17) | Observed UI | R02 R03 R15 R17 |
| A18 | P1 | [Phone alternatives are difficult to compare at a glance](#a18) | Observed UI | R03 R12 R13 |
| A19 | P1 | [Fuel and EV shortlists omit useful branches](#a19) | Code-backed | R04 R10 R26 |
| A20 | P1 | [Two-night hotel alternatives can all share the same first stay](#a20) | Code-backed | R04 R12 R26 |
| A21 | P1 | [Preference fit does not yet drive the experience recommendation](#a21) | Code-backed scope | R04 R07 R11 R13 R24 |
| A22 | P1 | [Lunch, rest and charging cannot yet share a qualified pause](#a22) | Code-backed scope | R08 R10 R12 R26 |
| A23 | P1 | [Long-trip stop capacity is checked too late](#a23) | Code-backed | R06 R20 R21 R26 |
| A24 | P1 | [Toll assumptions do not cover vehicle class or payment profile](#a24) | Code-backed scope | R06 R09 R11 |
| A25 | P1 | [Saving a GPS origin loses its uncertainty](#a25) | Reproduced | R07 R14 R16 |
| A26 | P1 | [Native process loss can discard the active unsaved trip](#a26) | Code-backed recovery gap | R14 R16 R17 |
| A27 | P1 | [Offline saved planning is not offline departure readiness](#a27) | Code-backed readiness gap | R14 R18 |
| A28 | P1 | [Native error screens need large-text and short-screen acceptance](#a28) | Layout risk; device test pending | R16 R25 |
| A29 | P1 | [Prove simplicity with uncoached travellers](#a29) | Evidence gap | R02 R03 R24 |
| A30 | P1 | [Validate economic value and support cost before expansion](#a30) | Evidence gap | R20 R27 |
| A31 | P1 | [Deployment configuration is outside the release fingerprint](#a31) | Code-backed assurance gap | R19 R23 |
| A32 | P1 | [Local data controls need one understandable inventory](#a32) | Code-backed UX gap | R14 R22 |
| A33 | P2 | [Public liveness repeatedly touches the quota ledger](#a33) | Reproduced bypass; impact unmeasured | R19 R20 R21 |
| A34 | P2 | [Restart and replica routing lose in-memory source authority](#a34) | Code-backed scaling gap | R14 R19 R20 |
| A35 | P2 | [Contacts and reservation context are not prominent at the next stop](#a35) | Code-backed UX gap | R07 R13 R15 R17 R29 |
| A36 | P2 | [Reminder status does not show the current due time and trip association](#a36) | Code-backed UX gap | R15 R16 R18 |
| A37 | P2 | [Share full itinerary currently exports directions rather than a passenger plan](#a37) | Code-backed scope | R22 R30 |
| A38 | P2 | [First-trip status uses stale workflow language and implicit defaults](#a38) | Observed copy + code | R02 R03 R06 |
| A39 | P2 | [Clear the provisional identity and test all motion/state visuals](#a39) | Brand/accessibility gate | R25 R28 |

<a id="a01"></a>
### A01 · P0 · Prove a complete authentic itinerary and payable cost

**Evidence — Live gate:** [Current capability matrix](CAPABILITIES.md); [Easy joint contract](EASY-JOINT-DRAFTS.md). Road previews, independently reported places, supplier quotes and user declarations have different authority. Full cost remains unconfirmed, including meals, tolls and fees.

**Why it matters:** The central promise—better experience at a credible whole-trip cost—has not yet been demonstrated with authentic supply. Integer arithmetic does not make an incomplete price complete.

**Required change:** Accept one supported petrol trip and one EV trip with alternative stops, dated source receipts, all required payable items, party totals and explicit uncertainty. Calibrate modelled cost/time against the actual trip. Withhold cheapest/recommended badges where evidence is incomplete.

**Acceptance:** An independently reviewed full itinerary retains required meals/rest/reserve across alternatives. Quote changes, extra fees and unavailable inventory produce honest incomplete/conflict states; actual paid totals and trip times have recorded discrepancies.

**Owner:** Domain + provider engineering + product. **Roadmap:** R04 R05 R09.

<a id="a02"></a>
### A02 · P0 · Enforce coverage, legal entrances, dated hours and hard needs

**Evidence — Live gate:** [Capability matrix](CAPABILITIES.md); [restaurant normalizer](../server/restaurants.mjs) reports opening/diet/access uncertainty; [charging corridor](../server/charging-corridor.mjs) does not certify access. [Journey model](../shared/journey-itinerary.mjs) supports four declared timezones rather than arbitrary venue-local coverage.

**Why it matters:** An exact map pin or rating cannot prove the correct carriageway, usable entrance, late check-in, accessible room or dietary requirement.

**Required change:** Publish and enforce supported countries, zones, vehicles, dates, currencies and trip lengths before supplier discovery. Bind legal directed entrances and future local service hours to the specific stop; distinguish verified hard needs from soft preferences and user declarations.

**Acceptance:** Test opposite-carriageway service areas, closed restaurants, DST/border trips, late arrival, children/room occupancy and accessibility. Unsupported scope is rejected early; an unknown essential requirement never becomes confirmed feasibility.

**Owner:** Routing + stop data + product. **Roadmap:** R06 R07 R08.

<a id="a03"></a>
### A03 · P0 · Validate EV energy and a reachable charging backup

**Evidence — Live gate:** [Sequential EV contract](SEQUENTIAL-EV-DRAFTS.md) and [capability matrix](CAPABILITIES.md) explicitly retain modelled sessions, unconfirmed arrival availability and limited session coverage.

**Why it matters:** An attractive schedule can strand the driver if the model, payment eligibility or arrival-time charger state is wrong.

**Required change:** Validate usable capacity, charging curve, reserve, load/weather assumptions, arrival tariff and connector/payment eligibility on supported vehicles. Require a compatible backup reachable with the remaining reserve; refresh near arrival without implying a reservation.

**Acceptance:** Authentic route/session tests include cold conditions, occupancy, outage, queue, changed tariff and fallback. Modelled results remain labelled, and unavailable primary chargers cannot leave a falsely feasible plan.

**Owner:** EV engineering + operations. **Roadmap:** R10.

<a id="a04"></a>
### A04 · P0 · Accept the exact signed phone release and receiving navigation app

**Evidence — Device gate:** [Android planner text](ANDROID-PLANNER-TEXT.md), [iOS planner text](IOS-PLANNER-TEXT.md), [next-stop navigation](NEXT-STOP-NAVIGATION.md). Earlier debug physical Android and genuine iOS simulator checks are scoped; current signed production-origin physical acceptance is absent.

**Why it matters:** Successful URLs and simulator tests do not prove the intended entrance appears in Google/Waze/Apple/Organic, or that GPS and trip state survive return on real phones.

**Required change:** Run a signed Android/iOS matrix with actual receiving-app destination labels, multipart stops, precise/approximate/denied GPS, notification consent, keyboard, fold/rotation, screen reader, background/kill and cold return.

**Acceptance:** Retain exact binary/origin/device versions and receiving-app observations for every supported handoff. Restore the correct next stop after return; unsupported apps and permissions have usable fallback paths.

**Owner:** Mobile + release QA. **Roadmap:** R16 R17.

<a id="a05"></a>
### A05 · P0 · Accept supplier rights, exact Google identities and visual licenses

**Evidence — Provider gate:** [Google details contract](GOOGLE-VENUE-DETAILS.md), [brand/visual rights](BRAND.md), [capability matrix](CAPABILITIES.md): Google details are disabled until approved accounts, matching and real SDK acceptance; scores do not rank trips.

**Why it matters:** Adding keys alone does not establish permitted map association, ranking/storage use, correct venue identity or image/logo rights.

**Required change:** Complete account/terms and licensed-display review, source-to-Place-ID matching, restricted keys/referrers/CSP, absent-rating fallback and actual hosted/device SDK acceptance. Record each provider image/logo source and display permission.

**Acceptance:** Hotel, restaurant and charger identities are independently checked, ambiguous matches stay unresolved, attribution remains visible and unauthorized content never enters saved plans or ranking. Genuine account billing units are recorded.

**Owner:** Provider engineering + rights owner. **Roadmap:** R11 R13 R25.

<a id="a06"></a>
### A06 · P0 · Rehearse hosted failure, privacy, restore and compatible rollback

**Evidence — Operations gate:** [Production recipe](PRODUCTION.md), [persistent restaurant quota contract](RESTAURANT-BUDGET.md), [release gate](RELEASE-GATE.md). No production service is deployed. A pre-restaurant-row binary rejects the new ledger rather than preserving service through downgrade.

**Why it matters:** Hosting configuration is not an operationally accepted service. Failed suppliers, budget corruption, an incompatible downgrade or leaked exact locations would undermine trust.

**Required change:** Rehearse TLS/origin/signing, private routing graph ownership, outage/kill switch, support recovery, secret handling, location/log retention, backup/restore and rollback that preserves attempt counters. Keep actual supplier and hosting acceptance separate from fixtures.

**Acceptance:** Use credentialed staging with measured failure recovery and a compatible rollback binary. Restore preserves quotas and user-data boundaries; no test activates a production booking or silently resets spending.

**Owner:** Platform + operator + privacy owner. **Roadmap:** R19 R20 R22.

<a id="a07"></a>
### A07 · P1 · Denied storage can interrupt planner startup

**Evidence — Reproduced:** [Mobile probe](assets/project-review-2026-10-04-mobile.json): all five default-storage road-draft APIs throw SecurityError. [route-drafts.mjs](../public/route-drafts.mjs), lines 65–78, evaluates localStorage in default arguments before guards; [app.js](../public/app.js), lines 340/856, invokes reads during startup.

**Why it matters:** The core planner can become unavailable in a browser/WebView with denied storage, although planning without saving should remain possible.

**Required change:** Resolve the storage object inside a guarded path, reuse the existing guarded profile pattern, and expose a truthful unsaved state.

**Acceptance:** A served browser with a denied getter and separately throwing get/set/remove methods starts successfully, supports addresses and planning, and reports failed persistence without losing current input.

**Owner:** Web platform. **Roadmap:** R14 R22.

<a id="a08"></a>
### A08 · P1 · A waiting app update can mix HTML and executable releases

**Evidence — Reproduced:** [Mobile probe](assets/project-review-2026-10-04-mobile.json) dispatches the actual [sw.js](../public/sw.js), lines 11–15: new network HTML plus old cached app.js. [Existing update harness](../scripts/app-updates-browser-check.mjs) changes worker/JS without demonstrating incompatible new HTML. This is a source-handler reproduction, not a rendered two-release failure.

**Why it matters:** A routine reload while an update waits can pair incompatible DOM and code and break startup or input continuity.

**Required change:** Serve one coherent shell release until deliberate activation; bind document and module versions and preserve recoverable traveller input through migration.

**Acceptance:** Test two genuinely incompatible HTML/module releases in an installed worker, multiple tabs, waiting activation, failed installation and offline restart. Every document loads matching assets; historical state is never promoted to current quote authority.

**Owner:** Web platform + release QA. **Roadmap:** R14 R16 R23.

<a id="a09"></a>
### A09 · P1 · Trip estimates can publish ready after the road ticket expires

**Evidence — Reproduced:** [Platform probe](assets/project-review-2026-10-04-platform.json) advances time past expiry during the first toll await: ready with three routes at expiry + 1 ms. [live-trip.mjs](../server/live-trip.mjs), lines 154–162, validates before sequential awaits only.

**Why it matters:** The API presents stale estimates as current. This does not prove the private client Apply guards accept them; the server response itself is incorrect.

**Required change:** Revalidate the captured immutable road authority before subsequent dispatches and before publication. Return an explicit expired result; do not manufacture renewed authority from elapsed work.

**Acceptance:** Deterministic expiry during each provider/ledger wait prevents ready publication and unnecessary later dispatch. A valid request still succeeds with the exact original road identity.

**Owner:** Server + domain engineering. **Roadmap:** R08 R19.

<a id="a10"></a>
### A10 · P1 · Disconnected requests continue dispatching provider work

**Evidence — Reproduced:** [Platform probe](assets/project-review-2026-10-04-platform.json): after the owned HTTP connection and server response close during toll call 1, two further calls start. [app.mjs](../server/app.mjs), lines 198–205; [live-trip.mjs](../server/live-trip.mjs), lines 154–159. Route/hotel cancellation propagation also warrants coverage; their additional dispatch was not reproduced here.

**Why it matters:** Cancel or navigation away can still consume provider quota and compute, multiplying cost and latency under retries.

**Required change:** Carry request lifetime cancellation through sequential orchestration and provider fetches. Preserve already spent attempts; avoid cancelling shared work still needed by another active subscriber.

**Acceptance:** An observed disconnect stops all subsequent supplier dispatch. In-flight attempts remain counted, shared subscribers still complete, and cancelled replies cannot mutate the current plan.

**Owner:** Platform + provider engineering. **Roadmap:** R20 R21.

<a id="a11"></a>
### A11 · P1 · Unrelated traffic invalidates valid trip tickets

**Evidence — Reproduced:** [Platform probe](assets/project-review-2026-10-04-platform.json): 100 unrelated road registrations at unchanged time evict a ticket whose expiry is still 15 minutes away. [live-trip.mjs](../server/live-trip.mjs), lines 45–57, uses a global FIFO limit. Other in-memory source stores also need capacity review.

**Why it matters:** One traveller can lose a plan while another uses the service, with a misleading expired message despite no elapsed time.

**Required change:** Define session/plan isolation, capacity admission and bounded byte budgets. Distinguish capacity eviction from expiry and provide deliberate recovery without a silent expensive retry.

**Acceptance:** Under concurrent supported load, a ticket remains usable for its declared lifetime or receives an explicit capacity contract. Unrelated users cannot silently consume its promised authority.

**Owner:** Platform. **Roadmap:** R14 R19 R21.

<a id="a12"></a>
### A12 · P1 · Search work can outlive the reverse-proxy deadline

**Evidence — Code-backed:** [Caddyfile](../deployment/Caddyfile), lines 23–24, allows 35 seconds. [itinerary-comparison.mjs](../server/itinerary-comparison.mjs), lines 176–185/237–243, can sequentially assess 24 candidates with [tolls.mjs](../server/tolls.mjs) 8-second timeouts plus locking/computation. The >3-minute bound is configuration arithmetic, not measured live latency.

**Why it matters:** A legitimate bounded search can fail at the edge while its current in-flight supplier request continues. Itinerary search already checks response-close cancellation between calls; later dispatch after a noticed disconnect is reproduced only for trip estimates in A10. Proxy-close timing and real deployment latency remain unmeasured.

**Required change:** Establish one end-to-end deadline and a bounded workload/continuation design. Couple proxy expiry to cancellation; do not merely increase the timeout without a load/cost plan.

**Acceptance:** Exercise the actual proxy with a slow 24-candidate fixture, deadline, cancellation and retry. The user receives a timely honest outcome and no work continues after the agreed deadline.

**Owner:** Platform + performance QA. **Roadmap:** R19 R21.

<a id="a13"></a>
### A13 · P1 · A single Easy plan can exceed the global restaurant allowance

**Evidence — Code-backed:** [Meal preparation](../public/meal-source-preparation.mjs), lines 9–11, permits 18 ordinary or 42 EV corridor requests; [meal corridor](../server/meal-corridor.mjs), lines 15/37–50, can dispatch three area queries each. [Provider budget](../server/provider-budget.mjs), lines 7–8, permits at most 38 restaurant attempts/day. Theoretical maxima are 54/126; cache reuse and overlap reduce actual calls.

**Why it matters:** The new quota correctly protects spending, but the planner lacks a per-plan allowance/fairness policy. One anonymous trip can exhaust the shared service and then discard useful partial results.

**Required change:** Estimate and reserve a bounded per-plan allowance, deduplicate areas across candidates, budget fair anonymous usage and publish qualified partial alternatives. Instrument actual billable dispatch rather than counting UI corridors.

**Acceptance:** A cold-cache long EV trip obeys its allowance and reports coverage. A second user retains a fair chance to plan; duplicate/cache/shared work is counted once and failed attempts remain spent.

**Owner:** Provider platform + planner. **Roadmap:** R15 R20 R21.

<a id="a14"></a>
### A14 · P1 · One candidate failure discards otherwise useful alternatives

**Evidence — Verified policy:** [Domain evidence](assets/project-review-2026-10-04-domain.json) and [three passing targeted regressions](assets/project-review-2026-10-04-domain-regressions.log) confirm whole-batch rejection when a later reroute acquires an uncovered meal. [easy-trip-drafts.mjs](../public/easy-trip-drafts.mjs), lines 155–178; hotel/joint composition also propagates candidate failure. This is current conservative policy, not a failed arithmetic test.

**Why it matters:** The traveller may see no options although an earlier source-bound candidate remains useful.

**Required change:** Keep whole-batch invalidation for shared authority/integrity/changed-input failures. Isolate genuine candidate-local unavailability or coverage failure, retain valid alternatives and explain exclusions without claiming exhaustive optimization.

**Acceptance:** First and third candidates remain usable when only the second is legitimately unavailable. Forged sources, changed shared inputs, expiry and invalid authority still invalidate the batch.

**Owner:** Planner + domain QA. **Roadmap:** R02 R04 R12 R26.

<a id="a15"></a>
### A15 · P1 · Selecting fuel discovery does not mean fuel is included in the trip

**Evidence — Observed UI + code:** [Browser walkthrough](assets/project-review-2026-10-04-ui.json) keeps Fuel selected, then sees Fuel and charging not planned. [app.js](../public/app.js), lines 603–607/704–710, uses roads-stays composition when the joint vehicle review is absent; [source UI](../public/trip-source-preparation-ui.mjs), lines 28–33/182–186, separates discovery from fuelPlan. The result honestly discloses its limited scope.

**Why it matters:** Easy gives users two different meanings of include energy, and a source search can feel like an energy plan even though range and purchases are unassessed.

**Required change:** Before searching, explain whether energy will be discovered or included. Route the traveller directly through the minimum vehicle/starting-energy review when inclusion is requested; present partial scope as a deliberate choice.

**Acceptance:** A novice selecting fuel/charging gets either a qualified included purchase or a clear pre-search choice to continue without an energy plan. No checkbox implies a confirmed refill, charge, compatibility or full cost.

**Owner:** Product + guided planner. **Roadmap:** R02 R06 R10.

<a id="a16"></a>
### A16 · P1 · Easy intake exposes provider codes and unclear prerequisites

**Evidence — Observed UI:** [Desktop capture](assets/project-review-2026-10-04-easy-inputs.png): Guest nationality · 2 letters, next-day time below the fold, disabled Create trip drafts beside enabled Find options. [Source UI](../public/trip-source-preparation-ui.mjs), lines 58–61/161/174, validates raw country codes. Walkthrough action names change from Plan to Find stops to Create drafts to Apply.

**Why it matters:** Users have to infer what input is missing and understand an implementation distinction before getting a complete result.

**Required change:** Use a human-readable nationality selector mapped to supplier codes, a concise ordered missing-input summary and one consistent primary action per phase. Collect only necessary declarations; preserve explicit confirmation and source guards.

**Acceptance:** EN/FR keyboard and phone users can identify and correct every prerequisite without opening Customize or guessing a country code. Disabled actions explain the next step; ambiguous nationality is never silently guessed.

**Owner:** Product + web UX. **Roadmap:** R02 R03.

<a id="a17"></a>
### A17 · P1 · The interface blurs a road preview and a ready travel plan

**Evidence — Observed UI:** [Walkthrough](assets/project-review-2026-10-04-ui.json): a synthetic 10-hour road shows two required driving days, zero planned stops and unconfirmed costs while Navigate to next stop already targets the final destination. [Navigation UI](../public/navigation-journey-ui.mjs), lines 18–21, derives visibility from a snapshot rather than complete-plan readiness.

**Why it matters:** A prominent driving action can be interpreted as endorsement that essential overnight/rest/energy needs are already planned.

**Required change:** Give road-only, incomplete draft and reviewed journey clear visual states and a short list of missing essentials. Make direct destination navigation a deliberate understandable option without pretending Miloroute can prohibit independent map use.

**Acceptance:** An uncoached user can explain whether the displayed trip includes required stops and what navigation will open. A missing stay or energy plan is visible beside the action; valid reviewed trips retain a simple handoff.

**Owner:** Product + navigation UX. **Roadmap:** R02 R03 R15 R17.

<a id="a18"></a>
### A18 · P1 · Phone alternatives are difficult to compare at a glance

**Evidence — Observed UI:** [Settled 390×844 choice capture](assets/project-review-2026-10-04-phone-choices.png) shows one long draft with repeated unknown-cost/timing text; the second requires scrolling. [Source cards](../public/trip-source-preparation-ui.mjs), lines 111–130, retain detailed guard disclosures.

**Why it matters:** The user cannot quickly see why to choose one plan, even when both alternatives exist. Scrolling works; this is a comparison/discoverability issue, not a reproduced clipping defect.

**Required change:** Summarize the material differences, days/stops, known subtotal and unresolved items in compact choice headers. Keep details and review acknowledgements available; award recommendation badges only after qualification.

**Acceptance:** At 320/390px and enlarged text, users discover all options and explain their differences. Unknown total/time stays explicit, and controls remain keyboard/screen-reader accessible.

**Owner:** Product + web UX. **Roadmap:** R03 R12 R13.

<a id="a19"></a>
### A19 · P1 · Fuel and EV shortlists omit useful branches

**Evidence — Code-backed:** [Domain evidence](assets/project-review-2026-10-04-domain.json); [easy-fuel-drafts.mjs](../public/easy-fuel-drafts.mjs), lines 67–69, orders by station ID. [easy-joint-drafts.mjs](../public/easy-joint-drafts.mjs), lines 94–96/122, uses three branches including no-refill, leaving only two station branches. Two-session EV mode considers none, first alone and ordered pair, omitting the second station alone.

**Why it matters:** A disclosed shortlist may miss the only feasible or better standalone purchase even when that station is already in retained sources.

**Required change:** Keep bounded execution but allocate branches by feasibility and useful diversity, not lexical IDs. Include meaningful independent-station choices; disclose candidates assessed/excluded and avoid global-optimum claims.

**Acceptance:** A fixture where only the previously omitted station alone is feasible returns that option within the same explicit request budget. No-refill baseline, exact final-road energy checks and cancellation remain protected.

**Owner:** Planner + energy engineering. **Roadmap:** R04 R10 R26.

<a id="a20"></a>
### A20 · P1 · Two-night hotel alternatives can all share the same first stay

**Evidence — Code-backed:** [Domain evidence](assets/project-review-2026-10-04-domain.json); [easy-hotel-drafts.mjs](../public/easy-hotel-drafts.mjs), lines 90–96, takes the first three lexically ordered Cartesian choices. With three second-night options, all three can use the first lexical first-night hotel.

**Why it matters:** The interface offers three nominal alternatives without genuine choice for the first overnight—the core experience feature.

**Required change:** Build a bounded diverse shortlist across nights using permitted price/detour/quality/needs evidence. Show which nights differ and the assessed scope.

**Acceptance:** A 3×3 hotel fixture includes first-night variation and materially different tradeoffs while retaining dates, room/party identity, quotations and budget caps. Shared invalid authority still rejects.

**Owner:** Planner + stay UX. **Roadmap:** R04 R12 R26.

<a id="a21"></a>
### A21 · P1 · Preference fit does not yet drive the experience recommendation

**Evidence — Code-backed scope:** [easy-trip-drafts.mjs](../public/easy-trip-drafts.mjs), lines 136–150, takes nearest meal points; hotel shortlists use IDs. [journey-itinerary.mjs](../shared/journey-itinerary.mjs), lines 311–333, ranks money/time/inventory. Restaurant hours/diet remain unknown; isolated Google content is not ranking input.

**Why it matters:** The platform promises worthwhile stops but currently has stronger calculation guards than experience selection. Closest is not necessarily best for a family or declared food needs.

**Required change:** Define a transparent preference-fit policy, separate verified hard needs from soft preferences and unknowns, and explain why each stop is proposed. Use only licensed ranking evidence; do not scrape widget ratings into the model.

**Acceptance:** A slightly farther confirmed suitable venue can outrank a closer unsuitable one. Unknown essentials demand explicit review; users can understand and change the tradeoff without specialist settings.

**Owner:** Product + domain + provider rights. **Roadmap:** R04 R07 R11 R13 R24.

<a id="a22"></a>
### A22 · P1 · Lunch, rest and charging cannot yet share a qualified pause

**Evidence — Code-backed scope:** [Domain evidence](assets/project-review-2026-10-04-domain.json); [journey-itinerary.mjs](../shared/journey-itinerary.mjs), lines 270–278, schedules purchase and rest separately; [easy-trip-drafts.mjs](../public/easy-trip-drafts.mjs), lines 129–141, excludes coordinates already used by existing stops, including energy stops, from meal candidates.

**Why it matters:** The conservative model can propose extra stops and exaggerated elapsed time when one verified site could satisfy several needs. This is a missing qualified overlap capability, not double-counting proved for an already supported overlap.

**Required change:** Support co-located activity only with legal walking/parking, opening, connector and attended-setup evidence. Count compatible overlapping time once and retain separate qualifying driving rest.

**Acceptance:** A verified 40-minute charge with a compatible 30-minute lunch has the correct combined dwell plus setup/walking. Unknown access, attended activity or inadequate rest remains sequential or ineligible.

**Owner:** Domain + routing + EV. **Roadmap:** R08 R10 R12 R26.

<a id="a23"></a>
### A23 · P1 · Long-trip stop capacity is checked too late

**Evidence — Code-backed:** [energy-itinerary.mjs](../shared/energy-itinerary.mjs), line 69, and [journey-itinerary.mjs](../shared/journey-itinerary.mjs), line 63, cap eight stops. [easy-joint-drafts.mjs](../public/easy-joint-drafts.mjs), lines 80–88/126, prechecks nights/energy before later meal additions. Two stays + six meals + two charges require ten stops.

**Why it matters:** A foreseeable unsupported agenda can consume source work before failing, precisely on long trips central to the product.

**Required change:** Preflight the entire required agenda and give a truthful partial/simplify choice before paid discovery. Expand caps only after evidence for solver, payload, supplier and handoff load.

**Acceptance:** A ten-stop agenda explains the supported limit before any paid dispatch and names uncovered needs. A supported eight-stop trip still passes exact constraints; nothing is silently omitted.

**Owner:** Planner + platform. **Roadmap:** R06 R20 R21 R26.

<a id="a24"></a>
### A24 · P1 · Toll assumptions do not cover vehicle class or payment profile

**Evidence — Code-backed scope:** [tolls.mjs](../server/tolls.mjs), lines 5–7, fixes 2AxlesAuto; [itinerary-comparison.mjs](../server/itinerary-comparison.mjs), lines 240–241, requests cash pricing. The broader profile does not establish height, weight, trailer or tag eligibility.

**Why it matters:** A van, trailer or tag user may see a route estimate that does not apply to their actual trip.

**Required change:** Either enforce a clearly supported passenger-car/cash scope or obtain and validate the correct vehicle/payment class. Bind overnight toll timing and unknown fees to the selected itinerary.

**Acceptance:** Tall van, trailer, tag and cross-border fixtures cannot acquire an applicable complete toll claim under passenger-car cash assumptions. Supported cars retain source/time and honest fee coverage.

**Owner:** Provider + vehicle/domain. **Roadmap:** R06 R09 R11.

<a id="a25"></a>
### A25 · P1 · Saving a GPS origin loses its uncertainty

**Evidence — Reproduced:** [Mobile probe](assets/project-review-2026-10-04-mobile.json) saves an origin with approximate=true and accuracyMeters=1500; the saved object keeps only label/coordinates. [mobile.mjs](../public/mobile.mjs), lines 47–61; [route-drafts.mjs](../public/route-drafts.mjs), line 41. [locations.mjs](../public/locations.mjs), lines 64–67, uses the same confirmed glyph.

**Why it matters:** Reopening can make a broad location fix look like an intentionally exact departure pin, potentially selecting the wrong road or access point.

**Required change:** Retain historical accuracy/provenance, show a persistent approximate-pin state and offer correction. Saved sensor metadata must not become fresh GPS or routing authority.

**Acceptance:** Save/reopen, migration and denied-storage cases retain uncertainty and a usable correction action. A 1,500m fix is visibly approximate until intentionally reviewed, with no passive collection.

**Owner:** Mobile + storage + address UX. **Roadmap:** R07 R14 R16.

<a id="a26"></a>
### A26 · P1 · Native process loss can discard the active unsaved trip

**Evidence — Code-backed recovery gap:** [Android MainActivity](../native/android/app/src/main/java/app/miloroute/MainActivity.java), lines 90–114/191–194/213–217, destroys a terminated renderer and exposes explicit Retry, which recreates the WebView and loads the origin; [iOS TripWebView](../native/ios/Miloroute/TripWebView.swift), lines 167–172, exposes reload recovery. [app.js](../public/app.js), line 825, saves manually; line 751 manually reopens. No physical process-kill reproduction is claimed.

**Why it matters:** After switching to a driving app, a memory-pressure kill may return the traveller to a blank planner or require finding the saved trip again.

**Required change:** Checkpoint retainable input and the active saved-trip identity, recover the next-stop context and explicitly recheck transient prices/tickets. Respect local storage refusal and disclose recovery scope.

**Acceptance:** Signed phones killed after a map handoff restore the correct historical trip and progress on cold return. Unsaved public test inputs recover where storage permits; no expired quotation becomes current.

**Owner:** Mobile + state engineering. **Roadmap:** R14 R16 R17.

<a id="a27"></a>
### A27 · P1 · Offline saved planning is not offline departure readiness

**Evidence — Code-backed readiness gap:** [sw.js](../public/sw.js), line 10, excludes API/data from shell caching. [Navigation UI](../public/navigation-journey-ui.mjs), line 29, advises Organic map installation/download, but does not prove map coverage or preserve every critical trip detail.

**Why it matters:** A traveller can save a trip and assume they have maps, contact information and current services available without connectivity.

**Required change:** Provide a departure checklist for retained itinerary/addresses/contacts, missing or expired provider data, chosen-app installation and offline map preparation. Explain what is available in Miloroute versus the receiving app.

**Acceptance:** A cold airplane-mode saved-trip test can read all permitted retained essentials and launch an installed offline-ready app. Missing tiles/app/services are stated explicitly; cached facts do not become live availability.

**Owner:** Product + mobile. **Roadmap:** R14 R18.

<a id="a28"></a>
### A28 · P1 · Native error screens need large-text and short-screen acceptance

**Evidence — Layout risk; device test pending:** [Android MainActivity](../native/android/app/src/main/java/app/miloroute/MainActivity.java), lines 225–244, builds a centered fixed error stack; [iOS app](../native/ios/Miloroute/App.swift), lines 17–31, uses a padded VStack. Planner text tests do not establish error-state reachability; clipping was not reproduced on a physical device.

**Why it matters:** An enlarged-text or landscape user could lose the only retry/recovery action when the web view fails.

**Required change:** Make all native loading/error/offline/retry states adapt and scroll, and include them in accessibility acceptance rather than testing only a loaded planner.

**Acceptance:** At maximum supported text sizes, short landscape and folded displays, Retry and diagnostic copy are visible or reachable, focusable and announced. Confirm on signed physical Android/iOS.

**Owner:** Mobile accessibility. **Roadmap:** R16 R25.

<a id="a29"></a>
### A29 · P1 · Prove simplicity with uncoached travellers

**Evidence — Evidence gap:** The current browser walkthrough required interpreting country codes, scope changes and source-versus-plan actions. [Guided contracts](GUIDED-TRIP.md) and [capability matrix](CAPABILITIES.md) explicitly leave traveller acceptance open. This is an expert review, not a usability study.

**Why it matters:** Passing many controlled tests cannot show that a new traveller understands costs, alternative stops or navigation readiness.

**Required change:** Observe a small target-user set completing a family petrol trip and an EV trip without coaching, including unknown data, changing a stay, saving/reopening and map handoff. Use the failures to simplify the same flow.

**Acceptance:** Record task completion, time, hesitation, assistance, scope/cost comprehension and recoverability against targets agreed before testing. Participants can explain the proposed plan and its unresolved essentials.

**Owner:** Product research. **Roadmap:** R02 R03 R24.

<a id="a30"></a>
### A30 · P1 · Validate economic value and support cost before expansion

**Evidence — Evidence gap:** [Capability matrix](CAPABILITIES.md) leaves actual supplier/support economics and traveller value unaccepted. Persistent per-host quota guards protect attempts, not measured cost per successful useful trip or willingness to pay.

**Why it matters:** The app can be technically impressive but too expensive to operate or insufficiently useful compared with manual planning.

**Required change:** Measure actual provider spend, cache hit rate, incomplete-plan rate, support effort, user time saved and credible savings/experience value on the supported pilot. Test an explicit monetization proposition without compromising recommendation independence.

**Acceptance:** A dated pilot report shows cost per useful itinerary, budget/outage loss rates and user value. Any sponsored choice is disclosed; no unverified cent-precision savings claim is used for acquisition.

**Owner:** Product + operator. **Roadmap:** R20 R27.

<a id="a31"></a>
### A31 · P1 · Deployment configuration is outside the release fingerprint

**Evidence — Code-backed assurance gap:** [release-gate.mjs](../scripts/release-gate.mjs), lines 20–22, fingerprints public/server/shared/scripts/tests/native/.github and selected root files, excluding deployment. [check.mjs](../scripts/check.mjs), line 4, excludes deployment validation. [Release docs](RELEASE-GATE.md) already disclose manual Compose parsing; this is a gap in binding, not a claim no checks exist. The [fresh read-only GitHub run listing](assets/project-review-2026-10-04-ci-status.json) returns total_count=0. The older dispatch receipt reported an account-level HTTP422 restriction; that cause was not retested. Local checks do not establish a hosted CI pass.

**Why it matters:** The app can retain a green receipt while the actual proxy, volume permissions or deployment recipe changes independently.

**Required change:** Bind deployment/configuration hashes to the release receipt and run dependency-free static contracts plus real Compose/Caddy validation when those tools are available. Keep missing tools and hosted/manual gates visibly unaccepted.

**Acceptance:** A proxy timeout or budget-volume permission change invalidates the prior receipt. Available configuration validators run with retained results; a hosted core/full run must identify the current commit and its actual toolchain. Source/build tests never certify absent hosting/device checks.

**Owner:** Release engineering. **Roadmap:** R19 R23.

<a id="a32"></a>
### A32 · P1 · Local data controls need one understandable inventory

**Evidence — Code-backed UX gap:** [app.js](../public/app.js), lines 840/961/964, separately manages trips, alert history and reminders; profile deletion is another action. Local preferences, navigation progress and native notification state have different lifetimes.

**Why it matters:** Users may delete a trip yet assume all precise locations, preferences and reminders are gone, or not know what survives a browser/app change.

**Required change:** Distinguish unavailable saved history from genuinely empty history when storage reads fail. Show what stays in this tab, browser origin and native app; provide deliberate scoped deletion and truthful failure/readback. Define data minimization, retention and export consent before hosting.

**Acceptance:** A user can inspect and delete each retained data category, including pending native reminders, with result confirmation. Storage failures never claim successful deletion; unrelated origin data is untouched.

**Owner:** Privacy + mobile/web UX. **Roadmap:** R14 R22.

<a id="a33"></a>
### A33 · P2 · Public liveness repeatedly touches the quota ledger

**Evidence — Reproduced bypass; impact unmeasured:** [Platform probe](assets/project-review-2026-10-04-platform.json): with ordinary API limit=1, five health requests all succeed and invoke five budget status reads; a second ordinary request returns 429. [app.mjs](../server/app.mjs), lines 78–83/103/126–128; [provider-budget.mjs](../server/provider-budget.mjs), line 178, acquires the ledger lock. Contention damage is not measured.

**Why it matters:** Monitoring or anonymous polling can contend with paid-attempt reservation; liveness should not depend on private-ledger acquisition for every hit.

**Required change:** Separate cheap process liveness from bounded, cached readiness/budget diagnostics; apply suitable edge controls without breaking legitimate monitoring.

**Acceptance:** Repeated liveness calls avoid ledger locks. A load probe shows bounded readiness work and no material reservation starvation; exhausted or corrupt budgets still fail provider dispatch closed.

**Owner:** Platform. **Roadmap:** R19 R20 R21.

<a id="a34"></a>
### A34 · P2 · Restart and replica routing lose in-memory source authority

**Evidence — Code-backed scaling gap:** [live-trip.mjs](../server/live-trip.mjs), lines 39–40, and [google-venues.mjs](../server/google-venues.mjs), lines 55/76–82, retain authority in process memory; road, anchor, hotel and station stores are not the persistent quota ledger.

**Why it matters:** A restart or request routed to another replica can break a valid plan despite persistent spending counters.

**Required change:** Explicitly scope the first pilot to one instance with deliberate expiry/recovery, or provide reviewed short-lived shared authority and session routing. Define rolling-restart behavior before claiming horizontal scaling.

**Acceptance:** Restart and two-instance fixtures produce a controlled recheck or consistent authority, never unexplained expired results or fresh tokens inferred from retained data. Budget preservation is verified independently.

**Owner:** Platform architecture. **Roadmap:** R14 R19 R20.

<a id="a35"></a>
### A35 · P2 · Contacts and reservation context are not prominent at the next stop

**Evidence — Code-backed UX gap:** [restaurants.mjs](../server/restaurants.mjs), lines 87–94, permits missing phone/website; generated EV candidates can have phone=null. [navigation-journey-ui.mjs](../public/navigation-journey-ui.mjs), lines 20–29, omits retained phone, reservation/check-in and party fields already supported in [trip-stops.mjs](../public/trip-stops.mjs).

**Why it matters:** The user’s requested call fallback may be unavailable exactly when online booking or late arrival needs attention. A generic source link is not a reservation contact.

**Required change:** Prefer independently sourced contacts where available; otherwise clearly state missing contact and offer a contactable alternative/operator help. Put permitted retained phone, check-in and user-declared reservation state on the compact next-stop card.

**Acceptance:** A stay with no live availability offers a sourced call action when known, or an honest missing-contact state with alternatives. Call/handoff never becomes booked; late-arrival details remain readable offline where retention is permitted.

**Owner:** Stop data + travel-day UX. **Roadmap:** R07 R13 R15 R17 R29.

<a id="a36"></a>
### A36 · P2 · Reminder status does not show the current due time and trip association

**Evidence — Code-backed UX gap:** [mobile.mjs](../public/mobile.mjs), lines 117–119, reads back ID only; [reminder UI](../public/break-reminder-ui.mjs), lines 17/85–92, displays a duration draft. [Android receiver](../native/android/app/src/main/java/app/miloroute/ReminderReceiver.java) launches the root activity; iOS keeps one reminder identity. Platform reboot behavior differs.

**Why it matters:** A traveller can be unsure whether a reminder is scheduled for this trip, replaced, lost after reboot or still pending after changes.

**Required change:** Show actual current due time, permission/scheduled state, platform limitations and trip context, or explicitly state that the timer is independent. Offer reliable cancel/replace and cold-tap recovery.

**Acceptance:** Test replace, cancel, clock changes, reboot, permission revocation, late delivery and cold notification tap on signed phones. Readback matches native scheduling; no alert implies continuous fatigue monitoring.

**Owner:** Mobile + companion UX. **Roadmap:** R15 R16 R18.

<a id="a37"></a>
### A37 · P2 · Share full itinerary currently exports directions rather than a passenger plan

**Evidence — Code-backed scope:** [navigation-journey-ui.mjs](../public/navigation-journey-ui.mjs), lines 55–56, exports [navigationShareText](../public/navigation.mjs) with directions parts. It does not assemble day-by-day venue names, times, contacts and reservation notes. The interface already states that prices/reservations do not transfer.

**Why it matters:** The label promises more practical trip information than the recipient receives; shared exact-location disclosure also needs review.

**Required change:** Offer a readable day/stop passenger summary with a preview of disclosed fields and a deliberately limited directions-only option. Keep collaboration/account features outside the pilot unless validated.

**Acceptance:** The recipient can understand ordered stops and historical timing with explicit unknowns. Contacts/reservation details are included only by consent and permitted retention; no private fields are silently shared.

**Owner:** Product + privacy. **Roadmap:** R22 R30.

<a id="a38"></a>
### A38 · P2 · First-trip status uses stale workflow language and implicit defaults

**Evidence — Observed copy + code:** The browser walkthrough reports Location changed. Compare again to refresh the route after the first address choice, before any previous comparison. The primary action is Plan my trip. The initial date is seven days ahead while departure time is blank; these are defaults, not a confirmed departure.

**Why it matters:** The traveller has to translate outdated action names and may overlook an unintended date or timezone.

**Required change:** Use context-sensitive first-plan/replan copy, make default trip date/zone visibly reviewable and use one traveller-facing vocabulary. Avoid repeating engine terms in primary flows.

**Acceptance:** A fresh EN/FR session never references a nonexistent previous comparison. A wrong default date/zone is easy to recognize and correct before dated suppliers are queried; returning profiles do not overwrite this trip’s explicit timing.

**Owner:** Product + copy. **Roadmap:** R02 R03 R06.

<a id="a39"></a>
### A39 · P2 · Clear the provisional identity and test all motion/state visuals

**Evidence — Brand/accessibility gate:** [Brand contract](BRAND.md) and README state Miloroute/Milo are provisional pending clearance. Current mascot, map pins and icons are distinctive, but this review did not establish trademark clearance, broad screen-reader/contrast acceptance or every native loading/error motion state.

**Why it matters:** Polish alone does not establish ownership or accessibility. More logos or an embedded map SDK will not resolve the core planning decisions.

**Required change:** Complete name/asset clearance, meaningful icon labels, reduced-motion, loading/error/sparse-data fallbacks and contrast/screen-reader acceptance. Keep native SDK evaluation tied to a concrete unmet need in its existing roadmap.

**Acceptance:** Independent asset/rights review and supported accessibility checks cover all planner and recovery states. Mascot loading never implies guaranteed progress/availability; SDK selection records value, cost and maintenance impact.

**Owner:** Brand + accessibility + product. **Roadmap:** R25 R28.

## Suggested delivery sequence

1. Fix storage/update/expiry/cancellation/ticket lifetime and deadline defects with meaningful regressions. Bind deployment configuration to evidence. These protect every later stage.
2. Simplify the existing Easy intake and plan-readiness states; retain useful valid alternatives, diversify shortlists and preflight plan quotas/capacity. Keep explicit unknowns and reviewed Apply.
3. Deliver one small supported authentic petrol/EV journey with complete cost, correct entrances/hours, fit-based choices and practical contacts. Validate co-located breaks only with evidence; expand optimizer coverage after measured need.
4. Accept signed physical handoff/recovery/offline/accessibility and hosted outage/restore/privacy operations on that same scope.
5. Observe uncoached travellers and measure actual value/cost. Broaden suppliers, trip lengths, brand assets, collaboration or embedded maps only after those results justify it.

At the audited ae2dc42 snapshot, no fix from this ranked queue had yet been delivered. The linked subsequent A07 storage stage is recorded separately above. R12, R14, R16, R17 and R23 have implemented stages now reflected in the parent roadmap; their full acceptance remains open. Preserve the current safety boundaries: unknown prices are not zero, called is not booked, precise is not a verified entrance, GPS is foreground/consented, ratings do not prove charger availability, and opening a map never marks arrival.
