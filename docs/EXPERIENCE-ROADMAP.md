# Experience roadmap: meals, ratings and one-click trips

## Current ranked action queue — 4 October 2026 delivery review

The [current checkpoint review](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md) assesses committed `6c32fc4`, freshly matches all 587 executable fingerprints and captures four current synthetic phone-sized UI states. The [earlier full project audit](PROJECT-REVIEW-2026-10-04-AUDIT.md) retains its original evidence. Subsequent [continuity](TRIP-CONTINUITY.md), [travel-day context](TRAVEL-DAY-CONTEXT.md) and [installed repair](INSTALLED-APP-REPAIR.md) deliver bounded scopes. **47 findings: 33 open, A08 partial, 13 controlled delivered scopes (A07/A09/A10/A11/A35/A40/A41/A42/A43/A44/A45/A46/A47).** Six P0 capability/launch gates, 33 P1 items and eight P2 items; stable IDs and priorities are unchanged. Controlled local delivery does not certify authentic trips or release acceptance.

The exact [full receipt](assets/installed-repair-release-verification.json) passes **2,404 Node tests and 412 browser groups across 23 suites**, lint on 462 files, both typechecks, isolated build/served parity and **587 unchanged executable fingerprints**. It retains dirty starting revision `240c3e9`; integration of identical executable bytes is not a clean-revision rerun. Runtime files: 230; served shell assets: 173. All four manual gate families remain unaccepted.

A41 now offers a self-contained EN/FR repair screen and integrity-checked same-release downloads, with explicit Reopen and no trip deletion or forced tab reload. A different server release refuses mixing; compatible hosting/legacy/device gates remain open. A16 removes ordinary coordinate prompts in base guidance, while broader prerequisites/provider codes/focus remain open. A12 end-to-end deadlines and A13 fair plan allowances are the next engineering priorities. Configured OSRM still dispatches outside the paid-provider ledger; no blanket free-routing or fairness claim is made. No production service has been deployed.

Implementation is paused for this requested review. A29 uncoached-traveller checks should accompany the early clarity/comparison work. Every row gives stable priority, detailed issue/evidence and acceptance. Historical reviews and later delivery notes retain separate source boundaries.

| Rank | ID | Priority | Issue and detailed evidence | Acceptance / next action | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | A01 | P0 | [Prove a complete authentic itinerary and payable cost](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a01) | Prove authentic petrol/EV party cash and calibrated dated timing; qualify departure-now durations or bind actual leg departures. | Open · Live gate |
| 2 | A02 | P0 | [Enforce coverage, legal entrances, dated hours and hard needs](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a01) | Reject unsupported coverage; verify directed entrances, venue-local dated hours and essential needs, including routing time basis. | Open · Live gate |
| 3 | A03 | P0 | [Validate EV energy and a reachable charging backup](PROJECT-REVIEW-2026-10-04.md#a03) | Validate energy/charging assumptions and require a reserve-reachable backup. | Open · Live gate |
| 4 | A04 | P0 | [Accept the exact signed phone release and receiving navigation app](PROJECT-REVIEW-2026-10-04.md#a04) | Accept exact signed phones and actual receiving-app destinations/lifecycle. | Open · Device gate |
| 5 | A05 | P0 | [Accept supplier rights, exact Google identities and visual licenses](PROJECT-REVIEW-2026-10-04.md#a05) | Approve supplier/display rights, exact Google identities, keys and visual licenses. | Open · Provider gate |
| 6 | A06 | P0 | [Rehearse hosted failure, privacy, restore and compatible rollback](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a06) | Rehearse hosting/privacy/outages, owned shutdown/ledger drain, counter-preserving restore and compatible rollback. | Open · Operations gate |
| 7 | A08 | P1 | [Installed-release coherence still lacks initial-load and migration acceptance](PROJECT-REVIEW-2026-10-04.md#a08) | Retain verified installed bridge; accept initial load, legacy migration and backend rollout. | Partial · installed bridge |
| 8 | A12 | P1 | [Search work can outlive the reverse-proxy deadline](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a12) | Enforce one fixed Generate deadline across HTTP phases, authorized reroutes, admission/ledger waits; test typed outcomes and actual Caddy. | Open · Code-backed |
| 9 | A13 | P1 | [A single Easy plan can exceed the global restaurant allowance](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a13) | Enforce non-resettable per-plan cold-work allowances across phases/legacy endpoints; deduplicate and prove a bounded second-caller opportunity. | Open · Code-backed |
| 10 | A14 | P1 | [One candidate failure discards otherwise useful alternatives](PROJECT-REVIEW-2026-10-04.md#a14) | Retain valid candidate-local alternatives; reject shared-authority/integrity failures. | Open · Verified policy |
| 11 | A15 | P1 | [Selecting fuel discovery does not mean fuel is included in the trip](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a15) | Distinguish Find stations from Plan a refill/charge before search; show the resulting included-energy scope. | Open · Observed UI + code |
| 12 | A16 | P1 | [Easy intake exposes provider codes and unclear prerequisites](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a16) | Retain address/pin wording; show the exact reason Generate is disabled, reveal/focus missing fields and translate provider codes. | Open · Observed UI |
| 13 | A17 | P1 | [The interface blurs a road preview and a ready travel plan](PROJECT-REVIEW-2026-10-04.md#a17) | Separate road preview, reviewed partial draft and departure-ready trip. | Open · Observed UI |
| 14 | A18 | P1 | [Phone alternatives are difficult to compare at a glance](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a18) | Lead with incomplete cost when applicable; compare added time, changed stops, obligations and recommendation reasons without opening every card. | Open · Observed UI |
| 15 | A19 | P1 | [Fuel and EV shortlists omit useful branches](PROJECT-REVIEW-2026-10-04.md#a19) | Improve fuel/EV branch coverage within explicit bounds and disclose omitted branches. | Open · Code-backed |
| 16 | A20 | P1 | [Two-night hotel alternatives can all share the same first stay](PROJECT-REVIEW-2026-10-04.md#a20) | Vary both nights meaningfully instead of only later hotels. | Open · Code-backed |
| 17 | A21 | P1 | [Preference fit does not yet drive the experience recommendation](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a21) | Separate soft preferences/hard needs; rank using permitted evidenced fit with a reason and alternatives; unknown needs stay unresolved. | Open · Code-backed scope |
| 18 | A22 | P1 | [Lunch, rest and charging cannot yet share a qualified pause](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a22) | Qualify shared food/charge/rest access and temporal overlap; count evidenced overlap once and retain separate timing otherwise. | Open · Code-backed scope |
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
| 31 | A36 | P2 | [Reminder status does not show the current due time and trip association](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a36) | Read back due/trip/replacement/cancellation state; decide reboot behavior and test signed cold taps/denial/late delivery. | Open · Code-backed UX gap |
| 32 | A37 | P2 | [Share full itinerary currently exports directions rather than a passenger plan](PROJECT-REVIEW-2026-10-04.md#a37) | Offer a passenger itinerary with dated stops and uncertainty, beyond directions. | Open · Code-backed scope |
| 33 | A38 | P2 | [First-trip status uses stale workflow language and implicit defaults](PROJECT-REVIEW-2026-10-04.md#a38) | Remove stale first-trip language and make important defaults visible. | Open · Observed copy + code |
| 34 | A39 | P2 | [Clear the provisional identity and test all motion/state visuals](PROJECT-REVIEW-2026-10-04-CHECKPOINT.md#a39) | Approve identity/visual rights; show actual search stage and labelled candidate counts; verify reduced-motion/screen-reader/recovery states. | Open · Brand/accessibility gate |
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

Delivery sequence: A12/A13 bounded Generate deadlines/fair allowances → remaining A16/A18 clarity/comparisons and early uncoached traveller checks → one authentic supported itinerary → signed-device/hosted/economic acceptance. Installed repair is controlled delivered with one fresh frozen full gate; manual acceptance stays open.

## Whole-project review — 3 October 2026 · approved, implementation resumed

**The user approved the review and resumed implementation.** The [detailed whole-project assessment](PROJECT-REVIEW-2026-10-03.md) recommends keeping the experience-led stop planner and external driving apps, then proving a simpler complete journey with authentic sources. Initial address/map UX is promising; novice end-to-end simplicity, real provider completeness and signed release acceptance remain unproven. The review itself changed documentation only. R01 now provides the [current capability matrix](CAPABILITIES.md). The [first guided Easy stage](GUIDED-TRIP.md) advances R02–R03 with verified road-to-stop continuation and compact choices; their full journey and traveller acceptance remain open. The [second R02 stage](GUIDED-INPUTS.md) adds visible vehicle/departure declarations continuing into fresh planning. The [returning-profile stage](GUIDED-PROFILE.md) advances R02/R14 local confirmation. Other items stay open until their acceptance evidence is recorded.

This table is the approved next-work priority overlay. Earlier sections record historical delivery stages; the [capability matrix](CAPABILITIES.md) owns present evidence boundaries. P0 blocks the relevant live feature/launch, not labelled local demonstrations. The detailed report gives the finding, proposed change, acceptance, evidence and dependency sequence for **every** item.

| ID | Priority / gate | Roadmap addition | Status |
| --- | --- | --- | --- |
| R01 | P1 · next | [One current capability and evidence matrix](CAPABILITIES.md) | Documentation delivered · acceptance review |
| R02 | P1 · next | [Make Easy a guided traveller journey](PROJECT-REVIEW-2026-10-03.md) | [First](GUIDED-TRIP.md) and [vehicle/departure](GUIDED-INPUTS.md) and [profile return](GUIDED-PROFILE.md) stages delivered · full acceptance open |
| R03 | P1 · next | [One primary action and compact plan comparison](PROJECT-REVIEW-2026-10-03.md) | [First stage delivered](GUIDED-TRIP.md) · full acceptance open |
| R04 | P0 · recommendation | [Earn the recommended/faster/cheaper labels](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R05 | P0 · live pilot | [Prove one complete authentic itinerary](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R06 | P0 · launch | [Declare and enforce supported trip coverage](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R07 | P0 · relevant live feature | [Verify motorway access, entrances and hard needs](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R08 | P0 · relevant live feature | [Use venue-local dated hours and arrival rules](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R09 | P0 · cost recommendation | [Complete the cash ledger and calibrate estimates](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R10 | P0 · EV pilot | [Validate vehicle energy, charging and reachable backup](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R11 | P0 · provider activation | [Accept suppliers, Google identities and visual rights](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R12 | P1 · experience | [A visual day-by-day itinerary with obvious stop changes](PROJECT-REVIEW-2026-10-03.md) | [Visual itinerary](VISUAL-ITINERARY.md) and [Change/Undo](STOP-CHANGES.md) implemented · full acceptance open |
| R13 | P1 · experience | [Simplify ratings, charger cards and trust status](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R14 | P1 · continuity | [Profile freshness, saved trips and one refresh action](PROJECT-REVIEW-2026-10-03.md) | [Profile return](GUIDED-PROFILE.md) and [detached road Recheck](TRIP-RECHECK.md) and [storage guard](STORAGE-RESILIENCE.md) implemented · recovery/privacy acceptance open |
| R15 | P1 · experience | [A travel-day companion and explicit replanning](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R16 | P0 · mobile release | [Verify signed physical phones across lifecycle and fold states](PROJECT-REVIEW-2026-10-03.md) | [Adaptive shell](LARGE-TEXT-SHELL.md) and selected [Android](ANDROID-PLANNER-TEXT.md)/[iOS](IOS-PLANNER-TEXT.md) checks implemented · signed physical release open |
| R17 | P0 · handoff release | [Navigate to the next stop and preserve trip continuity](PROJECT-REVIEW-2026-10-03.md) | [Next-stop navigation and saved progress](NEXT-STOP-NAVIGATION.md) implemented · signed receiving-app/continuity acceptance open |
| R18 | P1 · departure readiness | [Distinguish an offline plan from offline navigation](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R19 | P0 · public hosting | [Rehearse operations, outage and recovery](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R20 | P1 · public pilot | [Measure and bound supplier economics](PROJECT-REVIEW-2026-10-03.md) | [Persistent restaurant quotas implemented](RESTAURANT-BUDGET.md) · distributed limits/pilot economics open |
| R21 | P1 · public pilot | [Benchmark latency, load and slower-phone responsiveness](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R22 | P1 · pilot | [Privacy, local persistence and deliberate sharing](PROJECT-REVIEW-2026-10-03.md) | [Storage guard stage delivered](STORAGE-RESILIENCE.md) · data inventory/privacy acceptance open |
| R23 | P1 · next | [One reproducible release gate and current evidence index](PROJECT-REVIEW-2026-10-03.md) | [Reproducible local full/core gate and CI](RELEASE-GATE.md) implemented · deployment binding/hosted/manual acceptance open |
| R24 | P1 · validation | [Observe uncoached travellers and real decision value](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R25 | P1 accessibility / P2 brand | [Clear brand identity and strengthen visuals/accessibility](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R26 | P2 · evidence-led expansion | [Expand long-trip optimizer coverage deliberately](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R27 | P1 · business validation | [Test acquisition, monetization and support economics](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R28 | P2 · separate roadmap | [Evaluate native map SDKs only against a concrete need](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R29 | P1 · trust | [Make contact, selection and reservation status unmistakable](PROJECT-REVIEW-2026-10-03.md) | Approved · open |
| R30 | P2 · future, not pilot prerequisite | [Clarify passenger collaboration, social sharing and account scope](PROJECT-REVIEW-2026-10-03.md) | Approved · open |

Proposed order: current capability/coverage + Easy flow + early sample-labelled usability/accessibility → qualified recommendation and authentic source-backed pilot → signed-device/navigation/operations acceptance → authentic traveller/economics validation → evidence-led expansion. Implementation has resumed in this order; approval is not acceptance of live providers, signed releases or production hosting.

## Historical delivery notes and original stage plan

The stage descriptions below preserve the sequence in which features were delivered. The [current matrix](CAPABILITIES.md) supersedes their earlier coverage limits and future-tense statements; original receipts are unchanged.

[Precise address choices](ADDRESS-CHOICES.md) now distinguish reported categories and localities without coordinate text. Exact points and qualified labels survive stop insertion, save and navigation. Missing/identical descriptions still require entrance review; broader address coverage, supplier accounts, signed devices and hosted acceptance remain open.

[Sequential Easy EV drafts](SEQUENTIAL-EV-DRAFTS.md) add an explicit up-to-two charging-stop choice. Both whole sessions use exact final-road arrival battery and time, with the first selected private session replayed before the second. The default remains one session; global station/order/target search, complete payable costs, authentic suppliers, signed devices and hosting remain open.

Decision recorded **2 October 2026** from traveller feedback. This is a delivery plan; planned features are not advertised as working. The current release still separates precise provider roads, reported infrastructure, source quotations, user assumptions and fictional sample itineraries. Driving stays with Google Maps/Waze, with Apple Maps and basic installed Organic Maps alternatives.

## Feedback follow-up — 3 October 2026

[Physical Android editing](ANDROID-KEYBOARD.md) now passes on the Z Fold5 outer display, including address/budget entry, genuine software keyboards and retained values across rotation. Next device acceptance covers inner-display folding/density, process death/background restoration, other IMEs and signed physical iOS/WKWebView; production origin/signing and supplier gates remain separate.

| Requested experience | Current implementation | Remaining acceptance |
| --- | --- | --- |
| Hotel, restaurant and charging ratings, with Google as the basis | Eligible discovery and generated Easy stay/meal/qualified-EV cards open **Google details** through the optional exact-identity adapter when original source evidence is available. External review search remains available. Property stars remain distinct from guest ratings. | Hermes must supply a restricted key and reviewed Place IDs, then verify real ratings, attribution and missing-rating behavior on hosted web and signed phones. Exact-source preservation and nested-dialog focus/return now pass local served acceptance; repeat on signed phones. Google widget scores do not yet rank trips. |
| Select a restaurant or charging spot | Food cards retain the chosen outlet through area/address review; charging cards reveal their insertion and detour comparison controls. Actual served EN/FR selection and assessed Add flows are covered. | Independently verified restaurant entrances, motorway direction, connector compatibility, live occupancy and arrival tariffs remain separate checks. |
| Suggest lunch and dinner along the trip | Editable dated meal windows drive bounded searches near the predicted road position. Easy drafts reroute and recheck meals after proposed stays; existing selected energy activity participates in the joint timetable. | Verify local venue hours/timezones, queues, walking access, dietary suitability and whole-party meal cost. Opted-in fresh liquid-fuel drafts recompute meal locations after refill service/rest and final quantities after meal detours. Fresh EV alternatives now recompute exact arrival inputs and stabilize modeled duration against final meal roads; coverage beyond two sessions remains open. |
| Easy mode without specialist settings | **Easy** is the default; **Customize** retains detailed tools. **Create trip drafts** produces alternatives and a separate reviewed Apply action. | A complete recommendation needs all required energy, tolls and other payable costs. Missing data must remain visible in the simple interface. |
| One-click trip from preferences and vehicle profile | Explicit local profile reuse restores food, meal windows, party, fuel/charging filters and vehicle/rest declarations. Reviewed joint drafts check range, driving and rest. | Starting fuel/SOC and driving history are trip-specific. One opted-in fresh petrol/diesel refill can now be privately sized inside bounded joint drafts. No-refill plus up to two single-refill choices now pass; bounded fresh one/two-session EV alternatives now pass final-road arrival checks; broader automatic refill/session coverage and complete payable-cost coverage remain open. Booking and permission grants remain separate. |

[Fresh Easy EV drafts](EASY-EV-DRAFTS.md) now keep a no-charge baseline and up to two first-session alternatives. Exact arrival SOC/time on final meal roads and at most three duration/meal checks precede private assessment and exact Apply. More than two sessions, full costs and credentialed device/provider acceptance remain open.

Prioritize the remaining work in this order: **fresh qualified energy before meal discovery → complete payable cost and feasibility → a supported recommendation with alternatives → live quality and access acceptance**. Combine a meal with charging only when exact access and overlapping activity are supported; otherwise count them sequentially. A station rating never proves a particular plug is available.

Use the current built preview rather than interpreting an older open tab as the release. The selection, timed-meal, profile, Easy and Google adapter checks use synthetic suppliers; they do not establish live availability or authentic Google scores. [Feedback acceptance](assets/feedback-follow-up-verification.json).

## The experience to build

Miloroute should answer **“Where should we pause, eat, recharge and sleep on this journey?”** A traveller sees a recommended complete plan and, whenever supply permits, two alternatives. Each explains added driving, expected arrival, total known cash, unresolved costs and why it fits the party and vehicle. A cheaper plan must not quietly remove a meal, required rest or destination energy reserve.

Three interfaces share one calculation and the same factual boundaries:

| Mode | Traveller input | Result |
| --- | --- | --- |
| Easy | Exact start/destination, departure, party and vehicle; reuse already confirmed preferences. Reveal further fields only when necessary. | One recommended draft and alternatives, with simple Change actions for a meal, energy stop or stay. Advanced comparisons stay collapsed. |
| My trip in one click | A locally saved, reviewed profile plus this trip's exact destination/date/departure. | Generate a complete draft in one deliberate action, using a bounded provider allowance. Present the plan and material exceptions for review. |
| Customize | The same inputs plus editable timetable, stop order, constraints and comparison assumptions. | The existing detailed planning tools, preserving stop identity and user reservations. |

“One click” means **generate the plan**, not book, pay, grant location permission or declare an unknown price to be zero. Departure, party, payment memberships and vehicle assumptions cannot silently come from stale defaults. If critical information is missing, ask the smallest necessary question and keep any useful provisional plan visibly incomplete. Both simple modes must remain usable without a Google account or Google rating coverage.

## Delivery order and acceptance

| Priority | Work | Acceptance before calling it delivered |
| --- | --- | --- |
| P0 · selection delivered | Restaurant and charging selection | Food category reaches food options. Listed outlets have an explicit selection action. The chosen outlet remains attached to area review and the eventual stop. Charging selection visibly reveals its insertion/comparison controls. Disabled actions explain their prerequisite. Keyboard and EN/FR phone flows work. |
| P1 · timing and timed discovery delivered | Meal windows on the actual timetable | Detect lunch/dinner opportunities per travel day and local venue time. Discover a bounded set of exact restaurant candidates around the predicted road position, compare legal detours, and retain opening/access uncertainty. Offer alternatives and a reasoned recommendation. |
| P1 · bounded discovery delivered | Meal corridor coverage | Search a bounded set of earlier/middle/later timed positions, preserve empty/partial coverage, then compare legal access and dated arrival. A sparse central motorway point must not produce invented food or unlimited retry requests. |
| P1 · reviewed timing delivered | Meal-aware complete-plan comparison | Preserve the same required meal windows across alternatives. Check the full pause after the chosen energy activity before ranking; unknown/outside/short meal timings cannot authorize Apply. [Contract and evidence](MEAL-ITINERARIES.md). |
| P1 · selected Apply delivered | Restore the assessed option | Select an exact returned purchase/timing variant or directly use an automatic source-pool option. Preserve canonical meal/rest, exact offers and transient arrival waiting; edits, expiry and offline revoke evidence. [Contract](SELECTED-ITINERARY-APPLY.md). |
| P1 · isolated adapter delivered, live acceptance pending | Optional Google venue details | Verified place identity, permitted display, attribution, missing-rating state, bounded costs and actual credentialed staging checks. Hotel, restaurant and charging-station identities remain distinct. |
| P1 · defaults delivered | Saved traveller and vehicle profiles | Versioned, editable local profile; explicit reuse; energy/reserve, meal windows, fuel grade, EV discovery filters and rest declarations delivered. Actual connector compatibility, model/charging limits and membership validation remain open; no credentials, provider content or booking tokens saved. |
| P2 · presentation and basic dated drafts delivered | Easy mode | Default Easy keeps the map, addresses, timing, stops and generation prominent; Customize preserves all inputs. Basic hotel/dated meal drafts work here. Reviewed joint vehicle/selected-energy meal drafts now assess range, driving and rest. New joint hotel alternatives now use entered rest/activity/departure declarations before dated meal discovery. One fresh liquid-fuel purchase can now participate before meal discovery. Fresh no-refill/single-refill alternatives and optional up-to-two-session EV branches now participate. Broader automatic refill/session coverage, complete cash and a qualified recommendation remain acceptance gates. |
| P2 · local review stage | Guided departure inputs | Compact departure energy/history/time review reuses current validators and saved declarations; missing vehicle fields expand, source/stop/stay prerequisites open the exact existing controls. Full Easy source discovery and complete recommendation remain separate gates. |
| P2 · source preparation stage | Fresh stop options | Prepare all returned stay choices for at most two missing nights, one reported fuel/EV corridor pool and two supported current-timetable meal windows; preserve existing choices, require actual guest details, and review in original selectors. No auto-selection or complete-plan claim. [Contract](TRIP-SOURCE-PREPARATION.md). |
| P2 · same-day generation delivered | Generate ordinary trip drafts | One action prepares up to three source-shortlist complete roads with original dated meal pauses, checks final timing, shows driving-only ordering and gates Apply per candidate. Existing stops remain intact; energy, full costs and driving constraints stay unassessed. [Contract](EASY-TRIP-DRAFTS.md). |
| P2 · selected energy and full checks delivered | Easy meal drafts with reviewed vehicle | Keep qualified chosen fuel/EV offers and existing dated stays, or prepare bounded new hotel choices with explicit activity/rest/departure/fees. Discover meals after hotel-road timing, assess the joint timetable/range/rest/budget, then Apply the exact reviewed result. Unknown purchase activity requires review. One fresh liquid-fuel purchase now follows the final meal road; fresh EV first sessions now follow final-road arrival forecasts and bounded meal/duration stabilization; more than two sessions and complete payable costs remain open. [Contract](EASY-JOINT-DRAFTS.md). |
| P2 · reviewed joint draft stage | My trip in one click | One orchestration action computes bounded road/meal/energy/stay alternatives, handles partial provider failures and produces a reviewable complete draft or an explicit incomplete result. Cancellation and changed input prevent late replies from applying. |
| P3 | Adaptive trip companion | On explicit refresh, reconsider remaining stops after delays or changed needs. Offer a backup when a meal closes or a charger is unavailable. Preserve reservations and require approval before changing the chosen plan. Continuous tracking needs a separate privacy/device decision. |

P0 is implemented and covered by [served EN/FR phone-size acceptance](assets/stop-selection-verification.json). Food selection remains a reviewed area meal intent. [Optional Google venue details](GOOGLE-VENUE-DETAILS.md) now has an exact-identity, attributed UI Kit adapter for hotels, restaurants and charging stations; it stays disabled until approved credentials, live SDK and signed-device acceptance. External search remains available. Google content does not enter ranking or saved trips. The [local reusable-settings base](TRAVELLER-PROFILES.md) now supports explicit save/reuse/edit/delete with starting energy cleared. Daily meal windows, fuel grade, EV connector/minimum-power discovery filters and rest defaults can now be saved/reused; actual vehicle model/charging limits, membership validation and per-day overrides remain open. The [meal timing base](MEAL-AGENDA.md) now detects dated lunch/dinner windows, ranks declared pauses and opens Google restaurant searches near selected points; Bounded nearby restaurant discovery now returns independently sourced OpenStreetMap choices and supports explicit road-detour review; local venue clocks, verified dated hours/access and meal-cost integration remain open. See [restaurant discovery](RESTAURANT-DISCOVERY.md). Other P1–P3 items depend on additional source coverage and implementation; credentials alone do not deliver them. Native map SDK evaluation remains in [its existing roadmap](NATIVE-MAP-ROADMAP.md).

## Smart lunch and dinner stops

1. Use the selected departure instant and timezone, dated road legs, confirmed stops, declared service durations and overnight departures. An unknown pause/charging duration makes subsequent arrival clocks uncertain; do not locate a meal from a fictional precise ETA.
2. Start with editable lunch **12:00–14:00** and dinner **19:00–21:00** local windows as product defaults, not assumed cultural or dietary requirements. Allow no meal, packed food, children’s earlier meals, a longer break and per-day overrides. A short trip outside these windows should produce no forced restaurant.
3. Project each relevant window onto the legal directed road. Query small candidate areas before/within the window, then compare actual road detours and arrival at the restaurant entrance. A nearby motorway outlet on the opposite carriageway may be unsuitable. A hotel restaurant needs its own access and opening evidence.
4. Filter with confirmed requirements: food preferences, budget for the entire party, accessibility, pets, children and maximum detour. A brand name or a user review does not verify a menu, allergens or accessibility. Offer an independent contact/source link and explain what still needs confirmation.
5. Recommend from feasible candidates using arrival fit, detour, whole-party cost, preference fit and a compatible quality source. Treat ratings as experience evidence, not a safety or freshness guarantee. Show two alternatives when available; explain scarcity rather than inventing more choices.
6. Combine charging and eating only when the exact charger, parking permission, compatible connector, walking path and restaurant opening support it. Count the overlapping duration once. Otherwise keep queue, charging, walking and meal sequential. Never infer that a meal satisfies the user’s required driving break.
7. After insertion, recheck the entire road/timetable and all subsequent meal, check-in, reserve and budget constraints. Changing a meal time should not trigger paid discovery until the traveller requests a new plan.

The delivered timing agenda evaluates at most 30 active travel dates, retains unknowns and excludes hotel-only gaps and energy activity from dining time. Daily meal preferences can now be explicitly saved/reused in a local traveller profile; per-day overrides and saved-route preference persistence remain open. Reusing preferences does not overwrite dated meal stops or reservations. It does not update meal costs or insert a restaurant. The current directory lists food outlets at service areas; it does not identify independently verified restaurant entrances or service hours. Its selection flow prepares an explicitly reviewed area break. Timed restaurant discovery must not relabel these directory cards as verified on-route recommendations.

[Timed meal-area discovery](TIMED-MEAL-DISCOVERY.md) now supports uninterrupted roads using validated provider step timing and a private source token. It returns selectable reported places, not a verified feasible meal recommendation. [Bounded corridor discovery](MEAL-CORRIDOR.md) now explores up to three timed areas in one deliberate agenda action, with selectable groups and explicit partial coverage. [Reviewed meal pauses](TRIP-MEALS.md) now carry the chosen dated window and reviewed duration through Add, save/reopen and comparison Apply. A fresh reroute checks the complete pause against that window; historical estimates stay unknown. Dated venue opening/access, meal cash integration and meal-aware complete-plan orchestration remain required.

## Google ratings: preferred display path

Use Google as the preferred **venue experience** source where identity and display rights permit. Missing ratings stay unknown. Show the original scale, review count, source link and retrieval context; distinguish a restaurant from its surrounding area and a charging station from a hotel with a charger. A station rating is not a per-connector reliability score.

For a new EEA-billed project, ordinary Places API content cannot be associated with our map except for latitude, longitude and Place ID. Google explicitly exempts **Places UI Kit** from these map/permitted-use restrictions. Recommend its lazily opened, attributed venue-details component instead of copying REST stars into our IGN cards. Keep widget content out of saved drafts and our optimizer unless separate rights permit that use. [Official EEA guidance](https://developers.google.com/maps/comms/eea/places).

Maintain an independently reviewed supplier-POI → Google Place ID mapping using name, address, coordinates and category. Ambiguous, moved or closed matches remain unresolved; the nearest business is not an automatic match. Place IDs can be stored and should be refreshed when older than twelve months. [Place ID guidance](https://developers.google.com/maps/documentation/places/web-service/place-id).

Enable the component only after account/terms review, exact identity checks, restricted browser key, approved script/CSP integration and staging acceptance. Keep Google's attribution and controls intact. Without the capability, an explicit Google Maps search link can help the traveller inspect reviews externally; that link does not establish a matched place or import a rating.

### Cost controls for Hermes

Published global USD prices checked 2 October 2026: UI Kit Query has **10,000 free monthly events**, then **$1/1,000** in the first paid tier; UI Kit Pro has **5,000 free**, then **$5/1,000**. Basic details and advanced/search components have different tiers. Events are component instantiations, not trips; avoid remounting on every render. Check the selected component's release status and actual account pricing before enabling it. [Capabilities/billing](https://developers.google.com/maps/documentation/javascript/places-ui-kit/overview), [pricing](https://developers.google.com/maps/billing-and-pricing/pricing).

Initially enable details only on deliberate venue selection, cap permitted openings per session, configure small account quotas and a feature kill switch, and monitor aggregate usage. No automatic rating refresh across every route variant. Billing alerts are not spending caps. Keep browser API restrictions separate from any server credential; no new npm dependency is needed for the documented JavaScript loader.

## Profile and orchestration contract

A profile contains party/room defaults, driving/rest preferences, meal windows/preferences, detour tolerance, currency/budget, vehicle type and confirmed energy assumptions. For EVs retain declared connector preferences, usable capacity/reserve and verified charging limits; for fuel retain grade, tank/reserve and consumption. Starting energy and actual driving history are checked for each trip and are excluded from the reusable profile. Membership eligibility, vehicle details and departure energy can change: show them in the review and allow a trip override.

The retained-source automatic engine now supports zero, one or two new overnight anchors. Zero-night routes compare the current road and selected energy choices without a hotel search, preserving breaks and meal constraints. [Guided input checks](TRIP-INPUT-CHECKS.md) now review departure time/energy/history and expose missing vehicle declarations or detailed stop/source/stay prerequisites before invoking that assessment. The next orchestration stages are: (1) prepare bounded fresh hotel/fuel/EV/meal source pools; (2) generate and apply a complete reviewed recommendation. Bounded stay/energy and current-timetable meal pools can now be prepared together in one deliberate source search. Ordinary same-day trips can generate up to three complete routed meal drafts in the same deliberate action, with a separate candidate review and Apply. Fresh one/two-night hotel and dated road-meal generation now uses entered checkout clocks and a bounded three-hotel shortlist. Reviewed joint meal generation now retains selected qualified energy offers and assesses driving, range and rest. New joint stays now use explicit activity/rest/fees and the resulting dated hotel roads before meal discovery. One fresh liquid-fuel purchase is now source-qualified against the final road in opted-in joint drafts. No-refill/single-refill alternatives and bounded one/two-session EV branches are now delivered with controlled-source acceptance. Broader refill/session coverage and complete-cost recommendations remain separate stages. Profile reuse and a same-day source shortlist do not establish the full one-click product.

The generation action snapshots the inputs, assigns a cancellation generation, builds a source-bound road and timetable, discovers bounded candidate stops, compares complete feasible variants, and returns a recommendation plus alternatives. Set an overall deadline and per-provider allowance before fan-out. Reuse only permitted fresh evidence; preserve quote expiry, currency, whole-party costs and terminal inventory comparability. Exhausted search bounds must not produce a global-optimum claim.

[Easy and Customize presentation](TRIP-INTERFACE.md) now separates everyday trip tools from specialist panels without changing calculations or source authority. Exact validation and edit handoffs reveal the needed control.

Apply one complete proposal atomically after review, preserving explicit reservations and stop identity. If a source fails, report which comparisons remain possible and which obligations remain unknown. Easy mode must not hide the eight-stop limit, route access review or incomplete cash calculation behind a confident recommendation.

## Blindspots and test cases

| Case | Required behavior |
| --- | --- |
| Lyon → Montélimar, 11:00 departure, EV, lunch preference | Locate lunch from the actual timetable; compare exact food and charger access separately; combine only with evidence; offer a backup. |
| Paris → Barcelona over two nights | Plan lunch/dinner for each dated travel day, with venue timezone and check-in constraints. A restaurant closed on that date is not feasible. |
| Departure delayed 90 minutes | Old meal timing becomes provisional; explicit refresh recomputes the remaining plan without changing reservations automatically. |
| Midnight/DST/zone change or unknown service duration | Preserve dated local windows and ambiguous/unknown clocks; never fabricate an exact arrival. |
| Vegan, allergies, wheelchair, infant or pet | Require suitable source evidence or show an unresolved requirement; a chain logo/rating does not establish suitability. |
| Hotel/area/charger share coordinates or have multiple Google IDs | Keep distinct supplier identities and unresolved matches; never transfer ratings between entities. |
| Only one/no usable restaurant | Explain the coverage gap; suggest an earlier stop/packed meal or source/contact action without inventing availability. |
| Saved profile changed, browser offline or provider reply arrives late | Reject stale application, preserve the user's input, and label historical data. |
| No prices, tariffs or Google credentials | Produce a clearly incomplete draft where useful; no complete-cost claim, invented stars or automatic paid requests. |

Automated contracts must cover these boundaries, and served EN/FR phone-size browser tests must cover selection, alternatives, focus/scroll, cancellation and return from navigation. Credentialed staging and physical phones remain separate acceptance stages. No booking, provider account or production service is activated by this roadmap.

### Scheduled Easy drafts

- Implemented: basic Easy generation around up to two already chosen, explicitly scheduled stays; at most two unmet road meal windows keep their real dates. Original hotel quote selection and reservation remain; final reroutes cannot silently introduce uncovered meals. Cards expose stay dates, next departure, dated meals and contact links.
- Implemented next stage: fresh hotel alternatives before discovering each resulting day’s meals, with entered checkout clocks, per-plan review and exact quote selection on Apply. Two hotel searches, three hotel combinations, six dated meal corridors and six roads bound this action.
- Implemented: new hotel alternatives also support reviewed joint vehicle, driving and rest assessment, with declared activity/rest/fees before dated meal discovery. [Joint contract](EASY-JOINT-DRAFTS.md).
- Next: compose fresh qualified refills or EV sessions and assess the complete bounded alternatives. Saved vehicle preferences do not supply starting energy, driving history, availability or payable booking authority.

## Remaining blindspots from this feedback

- Google coverage and venue identity: names, entrances and co-located outlets can differ. Keep unmatched scores unknown; use exact reviewed identities, independent contact links and explicit missing-rating states. No automated matching or cross-station score inference.
- Account cost and EEA display rights: UI Kit calls are separate from the server supplier ledger. Credentialed iframe/referrer acceptance and operator quota controls must precede activation; four client views is a soft guard.
- Easy completeness: current drafts offer hotel/dated-meal road alternatives. A one-click **complete recommendation** still needs qualified energy quantities/arrival tariffs, toll timing, meal/parking fees, vehicle compatibility and full budget coverage. Unknown cash cannot become zero or a cheapest-trip badge.
- Meal-time accuracy: queue, parking, walking, service, venue timezone, dated hours and motorway direction matter. Current declared timing and bounded discovery do not verify these live facts. Combining dining with charging requires evidence for both access and overlapping duration.
- Profile freshness: confirm starting energy, actual party, trip date and changed vehicle/payment membership. Reusing preferences must not silently alter reservations or authorize booking/payment/GPS.
- Quality ranking is separate future work: do not extract Google widget scores into the optimizer. Any compatible licensed quality source needs its own display/retention/ranking rights and coverage tests.

### Joint Easy timing blindspot

Optional or multiple original purchase offers have unknown activity. Do not replace that with zero to place a restaurant; the current joint bridge requires the known original activity before routing. A valid road/range result can still have no feasible terminal reserve or unknown full cash. Keep those alternatives visibly incomplete and Apply disabled where constraints fail. [Implementation and acceptance](EASY-JOINT-DRAFTS.md).

### Fresh refill timing and automatic-plan coverage

[Fresh refill drafts](EASY-FUEL-DRAFTS.md), verified by [240 local served acceptance groups](assets/easy-fuel-release-verification.json), now insert fuel service/rest before dated meal searches and privately size the purchase after final detours. Meal suggestions require explicit inclusion even when the original road misses lunch and the refill may move it into the window. Fixed original offers remain unchanged. Alternatives are limited; balanced hotel/station pairing does not compare every possible combination.

Next acceptance items:

- **Delivered:** a genuine no-refill baseline and up to two privately sized single-refill alternatives; route-dependent meal obligations retain separate private assessments and group-local Apply. Unknown cash and unequal arrival inventory still suppress complete recommendations. [Current scope](EASY-FUEL-DRAFTS.md).
- **P1:** multi-refill generation and complete station/order/night coverage before claiming complete automatic liquid-fuel planning.
- **P2:** introduce a source-verifiable shared meal-preferences contract before ranking across routes with different meal obligations. Today those routes are explicitly assessed separately.
- **Delivered first step:** [private EV arrival forecast](EV-ARRIVAL-PREVIEW.md) and explicit session-input action for one selected charger. It derives exact Wh/SOC and dated local clock without calling a tariff provider.
- **P1:** insert bounded fresh EV alternatives, request quotes from final-road arrival SOC/time, qualify whole sessions and stabilize charging duration with dated meal/stay roads. Verify connectors, vehicle limits, memberships and required charge before a complete assessment.
- **P1:** verify motorway direction and entrance access, dated hours, stock/connector availability and overlapping meal/charge activity.
- **P1:** complete whole-party cash coverage, including tolls, meal/parking and station fees; show unresolved obligations without a cheapest-trip claim.
- **P2:** replace conservative meal-slot reservation with exact branch needs while retaining the eight-stop and provider-query ceilings.
- **P2:** expand shortlist coverage only within an explicit provider-cost allowance; distinguish sources discovered, shortlisted and actually compared.

[Safe app updates and compact search feedback](APP-UPDATES.md) now keep installed updates waiting while any Miloroute tab is open, preserve unsaved inputs without reloading, and keep Milo/progress/Cancel visible during searches and draft generation on small phones. Signed Android/iOS background, restoration and keyboard acceptance remain required.

Mobile editing/restoration stage: [simulator Safari and Chrome cache acceptance](MOBILE-EDITING.md) now verifies address/decimal rotation and restored waiting updates. Keep physical Android/iOS keyboards, standalone OS background suspension, signed WKWebView and trusted-host GPS/navigation on the release roadmap.

## Sequential energy follow-up

The explicit two-charge Easy shortlist now supports genuine sequential private sessions. Extend beyond two sessions, evaluate alternative station orders and battery targets, and combine the finite energy search with broader overnight alternatives. Keep original source lifetimes and exact selected purchases. Multi-day meal discovery now covers up to six unmet windows per composition, as described below. Broader rest/stop capacity, authentic access/availability and full payable costs remain separate acceptance gates.

## Multi-day meal coverage

[Multi-day meals](MULTI-DAY-MEALS.md) removes the two-window restaurant limit. Search uses actual dated driving windows after hotels and charging, preserves original commitments and packed/skip preferences, and retains explicit source/stop/request limits. Validate this stage with real supplier access and signed devices before production acceptance. Full-price optimization, live availability, provider credentials, visual rights, hosted operations and signed native acceptance remain open.

## Charging estimate clock qualification

[Per-plan charging clocks](EV-SESSION-CLOCK.md) now qualify source session prices during finite search and reconcile selected cash ledgers. Repeat matching/mismatched timing, waits, setup, overnight departures and DST with approved provider data. Matching a time of day does not close future tariffs, fee completeness, receipts, availability, signed-device or hosting acceptance.
