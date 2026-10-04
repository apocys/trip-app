# Whole-project review — 3 October 2026

**Historical assessment:** subsequent guided, itinerary, Recheck, next-stop, native text and persistent-quota stages are audited in the [4 October review](PROJECT-REVIEW-2026-10-04.md). Its ranked queue is current. Original evidence counts and absence-of-implementation findings below describe the earlier checkpoint; notably the reproducible gate and CI workflow now exist.

**Approved decision, 3 October 2026:** keep the product direction; shift delivery focus to a simple complete traveller journey, authentic data and a bounded real-world pilot. The user approved this review and resumed implementation. The [capability matrix](CAPABILITIES.md) now records current scope and evidence. Approval does not establish live-provider, signed-release or production acceptance.

Assessed source checkpoint: `8f7deb3be27afdb8e6a3a6aee3827e715e3712e6` on `main`. This is a product/UX/delivery assessment based on current source, retained verification receipts, a fresh current-preview desktop inspection and read-only checks. No new novice-user study, authentic paid-provider trial, physical-device journey, load test or deployment was performed. Priority and expected usability effects are judgments, not measured user outcomes.

## 1. Are we going in the right direction?

**Yes.** The strongest proposition is: **“Plan a comfortable road trip: where to pause, eat, refuel/recharge and sleep, with understandable money/time tradeoffs.”** Overnight stays and motorway service areas should be central. Choosing stops with meaningful alternatives, a qualified recommendation and sourced contact fallback matches the original request better than another road-navigation app. Keep Google Maps/Waze responsible for driving, with Apple Maps and basic Organic Maps alternatives. Preserve the existing native map-SDK evaluation as a separate roadmap decision. [Original requirements](PRODUCT.md), [accepted navigation boundary](NAVIGATION-REUSE.md), [SDK roadmap](NATIVE-MAP-ROADMAP.md).

**The risk is product complexity, not a lack of features.** Many careful calculation, source and lifecycle stages now exist. The first screen is coherent, but the everyday traveller can still encounter specialist declarations and several prepare/review/apply phases. Further isolated features could deepen this gap. Ratings, imagery and micro-interactions improve appeal; they cannot replace an understandable completed plan. [Easy implementation](TRIP-INTERFACE.md), public/trip-source-preparation-ui.mjs:94–134.

**The business opportunity is still a hypothesis.** We have not established demand, willingness to pay, acquisition cost, repeat use or savings against travellers' existing habits. The assessment makes no new claim about current fuel prices or competitor pricing. Those questions belong in the proposed pilot. [Market hypotheses](MARKET.md).

## 2. What has actually been delivered?

| Area | Delivered implementation | Evidence and remaining boundary |
| --- | --- | --- |
| Identity and web experience | Original Miloroute/Milo identity, responsive web/PWA, EN/FR, icons, map-led entry, search progress/Cancel and deferred safe updates | Name/rights clearance and consumer validation remain open. [Brand](BRAND.md), [updates](APP-UPDATES.md). |
| Exact locations and roads | Provider-qualified address choices, map pins, explicit one-shot location path, retained exact points, routed road previews and ordered stops | Separate live public Paris–Lyon reference-road evidence; it does not prove traffic, entrances, current GPS or receiving-map acceptance. [Addresses](ADDRESS-CHOICES.md), [public reference check](assets/address-locality-public-route.json). |
| Stops and long-trip experience | Hotel/aire discovery and contact paths, food/charging selection, dated meal discovery, one/two-night composition and detour review | Reported POIs/controlled offers are distinct from authentic opening, bookability, service access and full-party prices. [Stays](OVERNIGHT-JOURNEYS.md), [aires](SERVICE-AREA-PLANNING.md), [meals](MULTI-DAY-MEALS.md). |
| Cost/time and energy engine | Integer cash, unknown-cost handling, finite alternatives, range/rest/timing checks, reserve and terminal-inventory comparability, exact reviewed Apply | Bounded supported inputs, not global cheapest-trip search or a guaranteed bill. Live tolls/complete cash/model calibration remain open. [Comparison](ITINERARY-COMPARISON.md), [budget](TRIP-BUDGET.md). |
| Easy and reusable preferences | Easy default, Customize, explicit local profile reuse, guided input review and bounded joint drafts | Easy still exposes specialist source inputs. Fresh fuel supports no-refill plus up to two single-refill choices; fresh EV supports bounded one/two-session branches. Current composition supports up to six unmet meal windows, up to two nights and eight total stops; these limits interact. [Easy](TRIP-INTERFACE.md), [fuel](EASY-FUEL-DRAFTS.md), [EV](SEQUENTIAL-EV-DRAFTS.md). |
| Ratings/provider integration | Exact-identity optional Google detail adapter and credential-ready hotel/toll/energy integrations | Google display is gated; authentic scores are not currently imported into ranking. Credentials do not close terms, coverage, identity, freshness or mobile acceptance. [Google](GOOGLE-VENUE-DETAILS.md), [providers](PROVIDERS.md). |
| Navigation and mobile | Google/Waze/Apple/Organic handoff links, distinct simulated replay; Android/iOS shells, foreground GPS path, local alerts/share/haptics | Earlier physical Android debug launch/return and emulator/simulator checks are scoped evidence. Signed-device ordered destinations, background lifecycle and physical iOS remain open. [Navigation](NAVIGATION-REUSE.md), [mobile](MOBILE.md), [native](NATIVE.md). |
| Verification and deployment scaffolding | Large regression corpus, browser acceptance, build/source parity, readiness and operator-budget/deployment scaffolding | Latest receipt: **1,945 Node tests and 21 served browser groups**, typecheck/lint and source/build/served parity. Suppliers are test-only in that acceptance; `productionDeployed:false`, `fullProductReady:false`. [Receipt](assets/address-locality-release-verification.json). |

Physical Z Fold5 evidence contains **177 genuine outer-screen keyboard/rotation assertions** at its recorded debug checkpoint. It does not prove the current signed release, inner-screen folding, physical iOS or live supplier flow. [Physical receipt](assets/android-keyboard-verification.json), [remaining matrix](ANDROID-KEYBOARD.md).

The current preview's read-only runtime checks report `planningMode:demo`, reference OSRM routing, traffic unavailable, toll prices and hotel inventory unconfigured; readiness reports `fullProductReady:false`, deployment gates open and upstream health not probed. The app is a substantial guarded prototype with production scaffolding. **No production service has been deployed.** Sample offers/estimates remain labelled; genuine public-reference responses are attributed separately. [Readiness implementation](../server/app.mjs), [production gates](PRODUCTION.md).

## 3. Is it simple and intuitive enough?

**For initial address/map interaction: promising. For a complete novice road-trip journey: not yet established, and the visible complexity suggests more simplification is needed.** The fresh desktop preview has a coherent map-first entry, familiar address fields, Easy default and restrained identity. Current source and retained phone-size result captures show declaration-heavy stop generation and long repeated draft cards. This is an expert assessment, not a failed user study. [Interface](TRIP-INTERFACE.md), [EV inputs/results](SEQUENTIAL-EV-DRAFTS.md), public/trip-source-preparation-ui.mjs:127–134.

The target experience should be:

1. Select exact start/destination; optionally choose **My location** deliberately.
2. Confirm departure, travellers and vehicle. Reuse preferences; ask only essential trip-specific questions.
3. Tap **Plan my trip**. Milo explains meaningful search stages, with Cancel.
4. Compare a recommended plan and distinct alternatives when genuinely supported: time, daily driving, cash/unknowns and one reason.
5. See a day-by-day map/timeline. **Change** lunch, hotel or energy stop using real options, ratings/photos where entitled, detour and contact details.
6. **Use this plan**, save and **Navigate to next stop** in the chosen external app. Reservation and permission actions remain separate.
7. Return to the same trip and explicitly refresh remaining stops after a delay or changed need.

Keep factual safeguards. Improve the way they are presented: one material-exception summary beside the decision, concise status chips and full source/ledger detail on demand. An honest partial plan is useful; a persuasive incomplete “best trip” is not.

## 4. Detailed findings and acceptance backlog

**P0** blocks the relevant live feature, recommendation or public release; it does not block clearly labelled local demonstrations. **P1** is the next review/pilot priority. **P2** is evidence-led expansion or commercial polish. The priorities below are **approved for implementation / acceptance open**. Existing capability evidence remains valid within its stated boundary; these items do not relabel implemented work as absent.

Owner roles are proposed: product/UX for R02–03/R12–15/R24–25; domain/provider engineering for R04–11/R26; mobile for R16–18/R28; platform/operations for R19–23; product/commercial for R27/R29–30. R01 is shared delivery ownership. Actual people/account budgets remain to be assigned; role accountability is indexed in [current capabilities](CAPABILITIES.md).

### R01 — One current capability and evidence matrix

- **Priority:** P1 · next. **Status:** documentation delivered; acceptance review. [Current matrix](CAPABILITIES.md) links source checkpoints, exact evidence levels, owner roles and remaining gates.
- **Finding:** The documentation combines historical implementation notes with current claims. Some early paragraphs still describe meals or EV stages as future work, while later appendices record delivery. This makes handoff and release decisions harder than necessary.
- **Proposed work:** Publish one dated matrix separating implemented, fixture-tested, public-reference-tested, physical debug-tested, signed-release-tested and production-accepted. Give every remaining gate an accountable owner role. Link historical receipts rather than making the reader reconstruct chronology.
- **Acceptance:** README, product, roadmap, readiness and Hermes handoff agree on every launch capability; old stage descriptions are clearly historical. The matrix links the exact source revision and evidence.
- **Evidence:** [Product](PRODUCT.md), [roadmap](EXPERIENCE-ROADMAP.md), [production](PRODUCTION.md), [delivery chronology](DELIVERY.md).

### R02 — Make Easy a guided traveller journey

- **Priority:** P1 · next. **Status:** [first guided](GUIDED-TRIP.md) and [visible vehicle/departure](GUIDED-INPUTS.md) and [profile return](GUIDED-PROFILE.md) stages delivered; full journey and traveller acceptance open.
- **Finding:** Easy currently hides specialist panels, but the underlying source and validation journey can still require several dialogs and advanced declarations. A simpler first screen does not establish a simple completed trip.
- **Proposed work:** Use one guided flow: exact locations → departure/party/vehicle → plan → change a stop → save/navigate. Ask only necessary missing questions inline. Reuse confirmed preferences and derive source-backed values; expose editable assumptions and exceptions without pretending they are facts.
- **Acceptance:** Fresh and returning users can generate an appropriately qualified plan without hunting through Customize. Errors focus the exact field and preserve the trip. Departure energy and actual driving history remain trip-specific.
- **Current follow-up:** The next-stop stage repairs the short-phone results obstruction in Easy and Customize. Keep font enlargement, active keyboard, inner-fold and uncoached whole-trip completion in R16/R24/R25 acceptance; passing ordinary taps alone does not close simplicity.
- **Evidence:** [Easy contract](TRIP-INTERFACE.md); public/trip-interface-ui.mjs:4–36; public/trip-input-review-ui.mjs:27–54; public/trip-source-preparation-ui.mjs:127–130.

### R03 — One primary action and compact plan comparison

- **Priority:** P1 · next. **Status:** [first guided stage delivered](GUIDED-TRIP.md); full journey and traveller acceptance open.
- **Finding:** Find routes, Find stops, Find options, Create trip drafts, Check inputs, Review and Apply expose internal phases. Current generated cards repeat long stop lists and evidence prose.
- **Proposed work:** Proposed consumer actions: Plan my trip, Use this plan, Change, Start navigation. Present compact alternatives with arrival, elapsed time, daily driving, known cash/missing costs, nights and one reason. Expand the selected plan as a timeline. Keep full ledgers and source details accessible.
- **Acceptance:** One obvious next action per stage; no silent application. A traveller can explain the difference between alternatives and the material uncertainty without opening every stop. A single supplied option stays one option.
- **Evidence:** [Interface](TRIP-INTERFACE.md); public/trip-source-preparation-ui.mjs:94–114,134; [mobile result captures](SEQUENTIAL-EV-DRAFTS.md).

### R04 — Earn the recommended/faster/cheaper labels

- **Priority:** P0 · recommendation. **Status:** approved; acceptance open.
- **Finding:** A driving-only ordering or an incomplete cost ledger cannot establish the best whole trip. Finite exhaustive search also does not establish a global optimum over undiscovered suppliers and roads.
- **Proposed work:** Define eligibility for each label: essential needs, comparable meal obligations and terminal energy, legal access, price scope and supported timing. Show money/time/day-balance deltas against an explicit baseline. If qualification is incomplete, show partial choices and their scope.
- **Acceptance:** Reproducible examples establish every label and delta. Unknown mandatory charges never become zero, a verified budget or a cheapest-trip badge. No hidden conversion of time into money.
- **Evidence:** [Comparison contract](ITINERARY-COMPARISON.md); [budget](TRIP-BUDGET.md); server/itinerary-comparison.mjs:195–280; [scope register](BLINDSPOTS.md).

### R05 — Prove one complete authentic itinerary

- **Priority:** P0 · live pilot. **Status:** approved; acceptance open.
- **Finding:** The project has extensive controlled regressions. Most supplier acceptance remains synthetic, and a public road response is not an authentic hotel, tariff or booking result.
- **Proposed work:** Build a declared source-backed pilot journey with meal, energy stop, overnight, contact fallback, exact Apply, save/reopen and actual receiving-map launch/return. Use approved accounts, actual dates/party and exact identities. Retain unknowns and test missing rates, expired quotes and cancellation.
- **Acceptance:** Retain dated, privacy-redacted evidence identifying authentic versus fixture sources, source rights, price completeness and device/signing scope. No remaining stage is declared delivered because credentials were merely supplied.
- **Evidence:** [Current release receipt](assets/address-locality-release-verification.json); [provider acceptance](PRODUCTION.md); [precise-address limits](ADDRESS-CHOICES.md).

### R06 — Declare and enforce supported trip coverage

- **Priority:** P0 · launch. **Status:** approved; acceptance open.
- **Finding:** France-first is a proposed initial focus, not a confirmed market decision. Limits on geography, vehicle classes, nights, meals, charging and total stops can make a plausible long trip unsupported.
- **Proposed work:** Publish a launch coverage matrix and check it before expensive discovery. Show which day or essential service remains uncovered. Keep the original full vision as later scope rather than declaring a narrow pilot the completed product.
- **Acceptance:** Unsupported country/vehicle/timezone and over-capacity journeys produce useful explicit results. A supported corridor, vehicle subset and pilot audience are chosen during review; cross-border coverage is not implied.
- **Evidence:** [Product audience](PRODUCT.md); shared/journey-itinerary.mjs:5,57,63,81–85; shared/energy-itinerary.mjs:51; [production coverage](PRODUCTION.md).

### R07 — Verify motorway access, entrances and hard needs

- **Priority:** P0 · relevant live feature. **Status:** approved; acceptance open.
- **Finding:** A precise pin is not necessarily a legal entrance or reachable carriageway. A business name, logo or rating cannot establish wheelchair access, pet acceptance, allergen safety or a suitable family room.
- **Proposed work:** Represent verified, needs confirmation and unavailable states per requirement. Validate exit/rejoin direction, parking/walking, actual outlet entrance, accommodation party capacity and critical needs. Keep sourced phone/official-site fallback and several genuine alternatives.
- **Acceptance:** Pilot examples cover an opposite-carriageway aire, ambiguous entrance, wheelchair room, pet/child restriction and unsuitable outlet. Unresolved hard needs cannot appear as confirmed fit.
- **Observed follow-up:** A public Paris–Lyon station handoff retained its point in Google Maps but was labelled as nearby Maison Pradier. Include station access/entrance and receiving-app business identity in pilot cases; never treat a matching point as venue acceptance. [Observation](assets/navigation-next-public-reference.json).
- **Evidence:** [Service-area planning](SERVICE-AREA-PLANNING.md); [address limits](ADDRESS-CHOICES.md); [risk matrix](BLINDSPOTS.md); [hotel/aire requirements](PRODUCT.md).

### R08 — Use venue-local dated hours and arrival rules

- **Priority:** P0 · relevant live feature. **Status:** approved; acceptance open.
- **Finding:** Minute-of-day qualification in a declared trip zone cannot establish the station’s own tariff zone, date or future validity. Meal opening and hotel check-in have similar dated constraints.
- **Proposed work:** Resolve venue-local clocks, DST, weekday/holiday hours, latest arrival and next departure separately. Preserve uncertain service/queue duration and explain its effect on later stops.
- **Acceptance:** Wrong-zone/day tariff matches are rejected; midnight, DST, holiday closure, delayed check-in and unknown activity cases retain honest uncertainty. A matching clock never proves future price or availability.
- **Evidence:** [EV clock boundary](EV-SESSION-CLOCK.md); [meal agenda](MEAL-AGENDA.md); shared/journey-itinerary.mjs:5,55–77; [production constraints](PRODUCTION.md).

### R09 — Complete the cash ledger and calibrate estimates

- **Priority:** P0 · cost recommendation. **Status:** approved; acceptance open.
- **Finding:** Integer-cent accounting is valuable, but it is not a promise of the final bill to the cent. Tolls, meals, hotel extras, parking, charging session/idle fees and membership eligibility can change the payable amount.
- **Proposed work:** Separate known cash, modelled estimates, missing categories and consumption value. Include date/route/party/payment scope and mandatory extras. Compare supported pilot estimates to permitted quotes and actual receipts; choose tolerances before acceptance.
- **Acceptance:** No double-counted overnight charging or ignored conditional fees. Equal comparison obligations/inventory are explicit. Unknown costs prevent verified hard-budget and complete-cost claims; zero remains distinguishable from unknown.
- **Evidence:** [Cost comparison](ITINERARY-COMPARISON.md); [fuel accounting](FUEL-ENERGY.md); [hard budget](TRIP-BUDGET.md); server/ev-sessions.mjs:70–71.

### R10 — Validate vehicle energy, charging and reachable backup

- **Priority:** P0 · EV pilot. **Status:** approved; acceptance open.
- **Finding:** Declared consumption and infrastructure power do not fully describe real usable range or charging speed. Weather, payload, HVAC, losses, battery curve and the vehicle’s AC/DC limit matter.
- **Proposed work:** Use qualified model/session data where available, otherwise labelled conservative assumptions. Stress-test energy/timing and require a reachable compatible backup for critical stops. Keep observed occupancy distinct from predicted arrival availability.
- **Acceptance:** Cold/high-load trips, slower charging and unavailable primary stops remain feasible within the declared model or clearly unsupported. Connector and payment eligibility are verified; no station rating becomes plug reliability.
- **Evidence:** [Vehicle profile limits](TRAVELLER-PROFILES.md); [EV drafts](SEQUENTIAL-EV-DRAFTS.md); server/ev-sessions.mjs:38–44; [EV risks](BLINDSPOTS.md).

### R11 — Accept suppliers, Google identities and visual rights

- **Priority:** P0 · provider activation. **Status:** approved; acceptance open.
- **Finding:** Adapters, allowlists and configuration attestations are scaffolding. They do not grant hotel search/booking rights, tariff retention rights, Google ranking rights or image/logo reproduction rights.
- **Proposed work:** Record approved usage, coverage, restrictions, retention, quotas and real response acceptance for each provider. Review exact Google Place IDs, permitted attributed display and browser restrictions. Keep widget ratings out of our optimizer unless separate rights permit it.
- **Acceptance:** Unmatched venues show no imported score. Hotel stars, guest ratings and station availability remain distinct. Every displayed photo/logo has a documented entitled source and fallback. The restricted public browser key works only for approved APIs/referrers, with effective account quotas; server credentials remain private. Signed WebView referrer behavior remains an acceptance gate.
- **Evidence:** [Providers](PROVIDERS.md); [Google details](GOOGLE-VENUE-DETAILS.md); [visual rights](BRAND.md); [Hermes handoff](HERMES-HANDOFF.md).

### R12 — A visual day-by-day itinerary with obvious stop changes

- **Priority:** P1 · experience. **Status:** visual itinerary and exact-address Change/Undo implemented; full acceptance open.
- **Finding:** The experience differentiator can disappear behind independent meal, stay and energy tools. Long result cards make daily comfort and selected versus previewed stops difficult to scan.
- **Proposed work:** Group the chosen journey by day with driving legs, arrival, pause, detour, energy and overnight departure. Synchronize selected card/pin. Give each stop one Change action and clear preview/in-trip states, with Remove/Undo where appropriate.
- **Acceptance:** A user can change lunch, charger or hotel and see downstream timing/cost effects without losing reservations. The map stays discoverable on small screens; selected pin and exact stop agree.
- **Delivered first stage:** [Chosen visual itinerary](VISUAL-ITINERARY.md): ordered days/legs/stops, exact pin selection, declared/admitted timing, historical/offline withdrawal and explicit phone Full journey/Edit trip. Details and timing reuse existing guarded controls. The [second stage](STOP-CHANGES.md) adds detached exact-address Change, driving effects, reviewed Apply and historical Undo, preserving meal/energy/arrival obligations and reservation guards. Source-backed replacement with price effects, broader Remove/Undo and traveller acceptance remain open.
- **Evidence:** [Current selection model](SERVICE-AREA-PLANNING.md); [multi-day meals](MULTI-DAY-MEALS.md); public/trip-source-preparation-ui.mjs:94–114; public/index.html:69.

### R13 — Simplify ratings, charger cards and trust status

- **Priority:** P1 · experience. **Status:** approved; acceptance open.
- **Finding:** Google details, original Source and external Google review search can compete on each stop. Connector metadata and repeated uncertainty prose crowd the main choice.
- **Proposed work:** Provide one Details entry containing contact, attribution and reviews. Use consistent compact states for quoted/modelled/missing price, reported/unknown availability, unchecked access and historical data. Summarize compatible reported power; expand raw metadata.
- **Acceptance:** External review search is never styled as an exact matched rating. The plan action retains material exceptions and blockers. Ratings have their source/scale/count where permitted; missing ratings do not look like zero stars.
- **Evidence:** [Venue detail contract](GOOGLE-VENUE-DETAILS.md); public/app.js:449; public/trip-source-preparation-ui.mjs:107–114.

### R14 — Profile freshness, saved trips and one refresh action

- **Priority:** P1 · continuity. **Status:** [local profile confirmation](GUIDED-PROFILE.md) and [explicit road recheck](TRIP-RECHECK.md) delivered; complete supplier refresh and continuity acceptance open.
- **Finding:** Reusable preferences help, but current energy, date, party and driving history can change. Quotes expire; private state can disappear on server restart. Saved historical plans are not current bookings.
- **Proposed work:** Use a compact per-trip confirmation and editable saved-profile chips. Offer one explicit Recheck trip action that preserves user edits/reservations and explains material changes. Design recovery for weak signal, restart, app switching and unavailable storage.
- **Acceptance:** Old SOC/history never silently become current. Changed vehicle clears incompatible assumptions. Expired evidence cannot Apply; refresh does not loop paid calls or replace locked reservations. Local deletion and unsaved-work recovery are understandable.
- **Delivered road stage:** One detached Recheck preview and reviewed Apply preserves exact chosen stops/reservations and withdraws stale energy authority. Starting energy/driving history requires fresh confirmation; saved-road Open clears the preceding trip’s energy/session draft. Road, price, energy, arrival and reservation review remain distinct. Authentic full reprice, complete local continuity and traveller/native acceptance stay open.
- **Evidence:** [Profiles](TRAVELLER-PROFILES.md); [safe updates](APP-UPDATES.md); [editing/restoration](MOBILE-EDITING.md); [provider state lifetime](PROVIDERS.md).

### R15 — A travel-day companion and explicit replanning

- **Priority:** P1 · experience. **Status:** approved; acceptance open.
- **Finding:** A planned itinerary is not the whole travel experience. Delays, queues, closure, children needing an earlier pause and a failed charger require understandable recovery.
- **Proposed work:** Show the next stop, useful contact/reservation status and an explicit Change remaining plan action. Recompute remaining meals, energy, check-in and budget without silently moving commitments. Design Need a break sooner with legal access and energy limits.
- **Acceptance:** Delay/closure scenarios offer reachable alternatives or a clear limitation. Reserved stops remain locked unless deliberately changed. Relevant opted-in alerts replace repeated generic status messages; continuous tracking remains a separate design decision.
- **Evidence:** [Adaptive roadmap](EXPERIENCE-ROADMAP.md); [locks and source expiry](ITINERARY-COMPARISON.md); [mobile alerts](MOBILE.md).

### R16 — Verify signed physical phones across lifecycle and fold states

- **Priority:** P0 · mobile release. **Status:** [native text-size continuity implemented](NATIVE-TEXT-ACCESSIBILITY.md); signed physical acceptance open.
- **Finding:** Outer-screen Z Fold debug keyboard evidence and simulator acceptance are useful but do not establish the signed release, inner display, physical iOS or real background behavior.
- **Proposed work:** Define an Android/iOS device matrix: fold/unfold, rotation, IME/decimal, font scaling, denied/approximate GPS, process death/resume, notifications/Doze, share receipt, update and offline lifecycle on configured HTTPS.
- **Acceptance:** Record exact signed artifact/source/origin and physical results. Validate GPS collection and permission recovery separately from map rendering. No emulator/browser pass is relabelled as physical store readiness.
- **Evidence:** [Physical Android checkpoint](ANDROID-KEYBOARD.md); [native gates](NATIVE.md); [mobile scope](MOBILE.md); [editing matrix](MOBILE-EDITING.md).
- **Text-size follow-up, 4 October:** A genuine Android system-font change reproduced Activity/WebView recreation and lost unsaved input. Explicit configuration handling and a platform-resolved body reference now preserve the live document through enlargement and background return. Genuine iOS Dynamic Type propagation preserves a focused unsaved document in an isolated WKWebView fixture. Ordinary artifacts exclude QA code/trust. These historical local checks did not exercise the actual iOS planner. The selected-planner follow-up below extends their scope; signed physical, fold/density, per-app categories, broader keyboard and process-death acceptance remain open.

- **Selected native planner follow-up, 4 October:** [Android Customize](ANDROID-PLANNER-TEXT.md) now passes 83 native assertions plus 25 initial regression assertions; [iOS Easy](IOS-PLANNER-TEXT.md) passes one genuine planner UI test. Unchanged confirmed input, selected road and document persist through system text changes with the field fully above the actual IME. Largest-text native Fit keeps A/B labels centered after a fixed-baseline repair. This closes these bounded simulator/emulator slices, not signed physical, all stop/profile/supplier screens or process-death acceptance.

### R17 — Navigate to the next stop and preserve trip continuity

- **Priority:** P0 · handoff release. **Status:** [next-stop/app preference/manual saved progress implemented](NEXT-STOP-NAVIGATION.md); signed receiving-app and physical continuity acceptance open.
- **Finding:** External navigation is the right scope, but receiving apps recalculate the road and may require multipart/per-leg handoffs. Our prices and road geometry do not transfer as a guarantee.
- **Proposed work:** Remember an explicitly chosen app. Make Navigate to next stop primary and full-itinerary export secondary. Explain recalculation once, retain leg/day progress and handle installed/absent Organic Maps and other app fallbacks.
- **Acceptance:** Signed physical tests verify exact destination, entrances, ordered multipart segments, return to the same trip and next stop. A successful link creation is not successful receiving-app acceptance.
- **Evidence:** [Navigation integration](NAVIGATION-REUSE.md); [handoff](MOBILE.md); public/navigation.mjs:49–69; public/app.js:813–837.

### R18 — Distinguish an offline plan from offline navigation

- **Priority:** P1 · departure readiness. **Status:** approved; acceptance open.
- **Finding:** The cached shell and saved points do not provide live quotes or downloaded road tiles. Installed Organic Maps also needs the appropriate downloaded maps.
- **Proposed work:** Before departure, summarize retained addresses/contacts, data needing refresh and external offline-map preparation. Preserve only legally retainable information; avoid bulk map caching without entitlement.
- **Acceptance:** Airplane-mode tests show a useful saved itinerary and explicit stale states. Available shell never implies offline routing, live charger status or retained booking authority.
- **Evidence:** [Service worker policy](../public/sw.js); [offline scope](MOBILE.md); [production](PRODUCTION.md).

### R19 — Rehearse operations, outage and recovery

- **Priority:** P0 · public hosting. **Status:** approved; acceptance open.
- **Finding:** No production service is deployed. Readiness flags cannot replace real upstream health, capacity, TLS, monitored quotas and a practiced rollback.
- **Proposed work:** Create configured staging, cheap purposeful provider probes, outage alerts, backup/recovery, certificate/disk/budget monitoring and rollback. Assign correction/support ownership and add a simple Report wrong information path.
- **Acceptance:** Provider outage never silently substitutes fictional data. Restore/rollback and exhausted-budget scenarios pass; support can identify wrong contacts/closures and correct them. Readiness, liveness and source health are distinct.
- **Evidence:** [Runtime readiness implementation](../server/app.mjs); [production operations](PRODUCTION.md); [deployment recipe](../deployment/compose.managed.yaml).

### R20 — Measure and bound supplier economics

- **Priority:** P1 · public pilot. **Status:** [persistent restaurant attempt guard](RESTAURANT-BUDGET.md) implemented; full economics acceptance open.
- **Finding:** Bounded search helps, but per-plan reroutes, retries, failures and cancellations still consume provider resources. At the original review, restaurant quotas reset with process restart. Restaurant and paid-provider attempt quotas now persist on one host; distributed enforcement and actual billing/support measurements remain open.
- **Proposed work:** Measure billable units and support effort per successful and failed plan. Persist relevant limits for hosting, define per-plan/anonymous-user allowances and operator alarms; design shared enforcement before multiple replicas.
- **Acceptance:** Restart, exhausted quota, crashed lock and concurrent anonymous users are tested. Actual pilot spending is reported; free-tier assumptions do not become a business forecast. No paid activation is performed by this review.
- **Evidence:** server/provider-budget.mjs:77–108,144–188; server/restaurants.mjs:7–8,101–115,129–133; [cost controls](PROVIDERS.md).
- **Delivered stage:** Production discovery requires the existing private ledger and positive caps; up to 38 daily conservative response reservations, operator monthly caps and failed-attempt counts survive restart/local processes. Tests cover crashed locks, concurrency, cache/coalescing, clock reversal and delayed reservation pacing. [Verification and rollout limits](RESTAURANT-BUDGET.md). No actual spending or distributed/hosted acceptance is claimed.

### R21 — Benchmark latency, load and slower-phone responsiveness

- **Priority:** P1 · public pilot. **Status:** approved; acceptance open.
- **Finding:** Finite searches run in request processing with substantial upper bounds. This is a credible risk, not a measured performance defect in this assessment.
- **Proposed work:** Measure pathological supported trips, concurrent searches, cancellation, slow mobile rendering and peak memory. Set latency/resource targets from the pilot; choose isolation or adjusted bounds only after measurement.
- **Acceptance:** Publish measured p50/p95, failure and memory outcomes for a declared load. Cancellation remains responsive and stale replies cannot apply. Truncation never masquerades as an exhaustive optimal result.
- **Evidence:** shared/energy-itinerary.mjs:5; server/itinerary-comparison.mjs:259–264; shared/journey-itinerary.mjs:220,303–334.

### R22 — Privacy, local persistence and deliberate sharing

- **Priority:** P1 · pilot. **Status:** approved; acceptance open.
- **Finding:** Exact journeys, provider requests, review widgets and third-party visuals disclose information even without an account. Local profiles are not encrypted cloud backups or cross-device sync.
- **Proposed work:** Explain origin/device-local storage and deletion, external app/provider disclosure and minimal analytics. Review logging/retention and shared-phone/denied-storage cases. Keep accounts, cloud sync and share links optional future features with authorization/expiry/revoke designed first.
- **Acceptance:** No secrets or private supplier authority enter saved trips. GPS is action-based and purpose clear. Logs and support evidence minimize exact travel data. No present promise of synchronization or background tracking.
- **Evidence:** [Profiles](TRAVELLER-PROFILES.md); [GPS/privacy](MOBILE.md); [risk register](BLINDSPOTS.md); server/app.mjs:54–58.

### R23 — One reproducible release gate and current evidence index

- **Priority:** P1 · next. **Status:** [single automated command and core CI](RELEASE-GATE.md) implemented and clean local clone passed; remote run blocked by account Actions restriction, full hosted toolchain and manual release acceptance open.
- **Finding:** The strong test corpus has many stage receipts, but the repository has no checked-in GitHub CI workflow at this checkpoint. Typecheck relies on an available external compiler, and the delivery chronology exceeds a thousand lines.
- **Proposed work:** Document a clean-environment gate for core contracts, critical served-browser journeys, build parity and required native checks, pin/record tool versions and add CI within the existing dependency policy. Retain historical evidence in an index.
- **Acceptance:** A fresh checkout runs the stated automated gate reproducibly; critical browser failures block release. Required physical/live gates remain explicitly manual and do not disappear behind a green unit-test badge.
- **Delivered stage:** Unique core/full runs bind current source, subprocess results, browser reports and isolated build/served bytes. Full mode fails on missing external tools; core CI cannot certify the full gate. Clean macOS clone acceptance is [recorded](assets/release-gate-clean-core-verification.json). GitHub accepted the workflow but rejected dispatch with HTTP422 “Actions has been disabled for this user.” [Remote execution](assets/release-gate-ci-status.json), full hosted execution and manual acceptance remain open before this item closes.
- **Evidence:** [Scripts](../package.json); [typecheck runner](../scripts/typecheck.mjs); [release receipt](assets/address-locality-release-verification.json); [delivery history](DELIVERY.md).

### R24 — Observe uncoached travellers and real decision value

- **Priority:** P1 · validation. **Status:** approved; acceptance open.
- **Finding:** Automated focus/touch tests prove controls under scripted conditions. They do not prove intuition, useful recommendations, trust or willingness to switch/pay.
- **Proposed work:** Run an early formative design round alongside R02–03 with explicitly sample-labelled plans/prototypes, before investing in the full guided implementation. Recruit a proposed first round of 5–8 target travellers across family overnight, budget combustion and EV journeys. Observe understanding, first plan and changing a stop. Then run authentic trip/save/reopen/navigation tasks after the relevant live and signed-device gates. Compare to current planning habits; record support needs and next-trip intent.
- **Acceptance:** Set thresholds before testing. Suggested initial target: at least 80% independently complete the supported core tasks, with no material misunderstanding of booking, price or availability; treat this small sample as formative, not statistical market validation.
- **Evidence:** [Research hypotheses](MARKET.md); [product validation](PRODUCT.md); [scripted release scope](assets/address-locality-release-verification.json).

### R25 — Clear brand identity and strengthen visuals/accessibility

- **Priority:** P1 · essential accessibility; P2 · brand/polish. **Status:** approved; acceptance open.
- **Finding:** Milo, forest green and warm cards give the platform a recognizable identity. The name is provisional; venue imagery, licensed logos, coherent status icons and inclusive rendering still need acceptance.
- **Proposed work:** Clear name/domain/store identity and visual rights. Use consistent provider imagery with useful fallbacks, icon meanings and restrained selection/insertion/saved-state motion. Essential contrast, screen-reader, font enlargement and reduced-motion checks are P1 acceptance alongside R02–03/R16; brand expansion and optional dark-mode exploration remain P2.
- **Acceptance:** Rights inventory covers every asset. Actual rendered accessibility checks include folded/unfolded phones and slower devices. Motion clarifies state without delaying results or distracting during driving. Search text describes traveller tasks; internal quota counters move to Details.
- **Evidence:** [Brand and rights](BRAND.md); [search motion/update behavior](APP-UPDATES.md); public/trip-source-preparation-ui.mjs:134; [mobile editing](MOBILE-EDITING.md).

- **Navigation follow-up implemented, 4 October:** [Full navigation actions](NAVIGATION-ACCESSIBILITY.md) repairs the short-phone clipping with a full-width primary row, reserved sheet space and wrapped mode labels. Seventeen served checks measure entire rectangles, five hit points and actual 18→36px browser glyph enlargement in EN/FR Easy/Customize at 320/390×730. All four selected map-app layouts, inline Reached, Cancel/Confirm/Undo and Escape are covered. This closes that browser navigation slice only; enlarged **system** text, desktop browser zoom, screen readers, whole-product rendering, 701/800px boundaries and physical fold/keyboard acceptance remain open.
- **Native text-size continuity implemented, 4 October:** [Measured native policies](NATIVE-TEXT-ACCESSIBILITY.md) now preserve the live document and unsaved input. Android already enlarged platform-default WebViews but recreated them; its fixed policy uses a native 16sp body reference, producing 175% at the tested nonlinear 2.0 setting. iOS propagates Dynamic Type through absolute text-only adjustment, with genuine 311.764706% fixture glyphs and focus continuity. Neither one body-relative factor establishes every native text-style curve. Signed real-planner control visibility, keyboard/map clearance, smaller/per-app settings and screen readers remain acceptance work.
- **Remaining enlarged-page findings:** The 320px browser stress view exposes crowded bottom-navigation labels and a long map-attribution line. Verify readable wrapping and full touch access alongside header actions, address alternatives and source details; navigation-dialog acceptance must not hide these whole-page gaps.

- **Enlarged-shell follow-up, 4 October:** [Adaptive shell](LARGE-TEXT-SHELL.md) retains scalable labels, measured map/chrome spacing, a single touch-scroll flow and the same focused address through planned-route reflow. Thirty-five browser groups cover EN/FR Easy/Customize and 175/200/311.764706% glyph enlargement, all navigation choices, confirmation/Undo and notification badge bounds. This closes the bounded shell regressions; supplier/profile screens, broader native stop editing, screen readers, fold states and uncoached traveller acceptance remain open.

- **Native map-pin follow-up, 4 October:** Real largest-category iOS screenshots exposed an SVG `em` baseline shift. Fixed user-unit placement now keeps both pin labels contained and centered at default/largest/restored sizes; Android confirms the same graphic. Current-source/cache identity is checked explicitly. See [iOS proof](IOS-PLANNER-TEXT.md) and [Android proof](ANDROID-PLANNER-TEXT.md); broad visual rights and uncoached whole-product usability remain open.

### R26 — Expand long-trip optimizer coverage deliberately

- **Priority:** P2 · evidence-led expansion. **Status:** approved; acceptance open.
- **Finding:** Up to two nights, bounded two-charge drafts, six unmet meal windows and eight stops are current composition limits; retained-source fuel search and fresh Easy fuel generation have different bounds. These are not universal trip coverage.
- **Proposed work:** Prioritize actual failed pilot cases: multiple fresh refills/charges, different night counts, broader corridors, battery targets and legitimate meal/charge/rest overlap. Preserve source rights, full obligations and request allowances.
- **Acceptance:** Each expansion has a small exact oracle, retained locks and whole-plan feasibility checks. Consumers see specific uncovered days/services. No heuristic truncation or undiscovered supplier claim is presented as a global cheapest plan.
- **Evidence:** [Finite automatic search](AUTOMATIC-TRIPS.md); [fresh fuel scope](EASY-FUEL-DRAFTS.md); [two-charge scope](SEQUENTIAL-EV-DRAFTS.md); [multi-day meals](MULTI-DAY-MEALS.md).

### R27 — Test acquisition, monetization and support economics

- **Priority:** P1 · business validation. **Status:** approved; acceptance open.
- **Finding:** Long road trips can be seasonal. Provider usage and assistance may cost more than affiliate income. Rising prices are the user’s opportunity hypothesis, not verified demand or a guarantee of adoption.
- **Proposed work:** Test one focused audience/channel and compare planning usefulness with existing habits. Measure requests, handoff conversion where permitted, support effort and repeat-trip intent. Evaluate contact-first versus licensed offers; keep recommendation independent of commission.
- **Acceptance:** A pilot report separates observed behavior and costs from forecasts. No unverified revenue/retention claim. Sponsorship/affiliate disclosure and correction responsibility are clear before commercial launch.
- **Evidence:** [Market hypotheses](MARKET.md); [business model and metrics](PRODUCT.md); [provider costs](PROVIDERS.md).

### R28 — Evaluate native map SDKs only against a concrete need

- **Priority:** P2 · separate roadmap. **Status:** approved; acceptance open.
- **Finding:** The requested Google/Yandex Android and MapKit iOS evaluation belongs on the roadmap. It must not quietly restart a Waze competitor or add spend without improving planning.
- **Proposed work:** Compare planning-map UX, accessibility, geographic coverage, native integration, licensing and total cost using bounded prototypes. Keep established apps responsible for traffic and driving; basic Organic Maps handoff stays supported.
- **Acceptance:** Record a decision and measured benefit before adopting an SDK. No embedded turn-by-turn parity, traffic promise or Organic Maps fork is required for the current pilot.
- **Evidence:** [Existing native SDK roadmap](NATIVE-MAP-ROADMAP.md); [navigation reuse decision](NAVIGATION-REUSE.md); [architecture](ARCHITECTURE.md).

### R29 — Make contact, selection and reservation status unmistakable

- **Priority:** P1 · trust. **Status:** approved; acceptance open.
- **Finding:** Selecting a hotel, calling its number or following a booking link does not reserve it. Missing online inventory should still leave useful genuine options and contact paths.
- **Proposed work:** Show selected, contact-only, user-confirmed and provider-confirmed states with their evidence. Provide sourced phone/official site and a concise call checklist: dates, full party, full price, late arrival and essential needs. Keep reservation locks and cancellation status.
- **Acceptance:** A user cannot mistake Apply or a redirect for a booking. Phone sources/identity are checked. Absent price/availability remains explicit; several real options plus our qualified reason are offered when supply permits.
- **Evidence:** [Hotel requirements and fallback](PRODUCT.md); [reservation/source preservation](OVERNIGHT-JOURNEYS.md); [booking states](ARCHITECTURE.md).

### R30 — Clarify passenger collaboration, social sharing and account scope

- **Priority:** P2 · future, not pilot prerequisite. **Status:** approved; acceptance open.
- **Finding:** The original vision includes social sharing. Current native/browser sharing and local saved plans do not establish collaborative itinerary editing, cloud sync or a live social community.
- **Proposed work:** Stage passenger-readable itinerary sharing first; distinguish export from synchronized collaboration. If demand supports accounts/live links, define consent, permissions, version conflicts, expiry/revoke and retention before implementation. Community hazard reporting is a separate moderated service.
- **Acceptance:** Current sharing is accurately described and tested for receipt. Future shared plans retain exact stops and booking privacy; collaboration and community traffic are never implied by a share button.
- **Evidence:** [Sharing scope](MOBILE.md); [social/account vision](PRODUCT.md); [privacy risks](BLINDSPOTS.md).

## 5. Approved implementation sequence

1. **Align the current story:** R01 capability matrix and R06 pilot coverage, then agree and observe the target guided flow/cards in R02–03/R24 using explicitly sample-labelled prototypes. Include R25 essential accessibility from the beginning. Preserve scope and historical evidence. The review itself did not implement a redesign.
2. **Prove decision quality:** R04–11 and R29 establish authentic source/access/price/energy/contact boundaries for the declared pilot. Put the results into the visual itinerary and trust hierarchy in R12–13. Keep a useful partial experience when supply is incomplete.
3. **Validate actual travel:** R14–18 close save/refresh, next-stop navigation, signed physical devices and offline preparation. R19–23 provide measured, reproducible and supportable staging operations. Avoid enabling public paid fan-out before spending controls.
4. **Run the authentic uncoached pilot:** following R24’s early design round, R24 and R27 measure live-trip ease, usefulness and economics. Revise based on observed friction rather than more speculative fields. The small formative round informs design; it does not establish market size.
5. **Expand deliberately:** R25 brand/polish and R26/R28/R30 improve visuals, broader trip coverage, SDK choices and sharing only against demonstrated needs and budgets. No navigation-parity project is needed for this sequence.

Dependencies can progress independently after review, but a green automated suite cannot replace authentic provider, user or signed-device acceptance. Do not announce a public complete-cost recommendation before its specific P0 gates close. Do not announce the full original product complete after a narrow pilot.

## 6. Original assessment verification — historical

Only this review, the roadmap queue and links in README/risk register changed; application code is untouched. All local document links resolve, all 30 unique IDs appear in roadmap order, and diff hygiene passes. Rerun checks: **1,945 tests pass**, syntax/JSON/source hygiene passes for **397 files**, and typecheck passes using an existing external TypeScript compiler and type roots. The default typecheck initially lacked a compiler on PATH, reinforcing R23's reproducibility finding; no dependency was installed. Existing 21-group browser and physical-device receipts were reviewed, not rerun for this documentation-only change.

## 7. Approved direction and still-open choices

The recommendation is to keep the experience-led stop planner and external navigation, prioritize the guided Easy journey/compact comparison, and choose a declared authentic pilot corridor/audience/vehicle subset before extending coverage. The implementation order is approved; the exact pilot focus and acceptance thresholds still need concrete evidence. France-first remains a proposal. Keep ratings, photos, animations, SDK evaluation and social sharing in the roadmap with their rights/scope boundaries.

**Implementation resumed on user approval.** The assessment itself activated no suppliers and deployed no service. R01 now consolidates the documentation; the remaining approved findings require their own scoped implementation and acceptance evidence. Keep the full original objective intact and do not treat a narrow pilot as completion.
