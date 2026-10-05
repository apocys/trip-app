# Miloroute — blindspots and release risk register

**Current local delivery — 5 October 2026:** [Actual-branch meal admission and retained-hotel retry](MEAL-COMPOSITION-ADMISSION.md) are locally accepted on executable `fa72474b…`. **2,781 Node tests and 448 browser groups across all 26 mandatory suites**; lint, both typechecks and isolated build pass. All **609 executable fingerprints** stayed frozen; **233 runtime files and 174 served shell URLs** matched. [Terminal receipt](assets/meal-composition-admission-release-verification.json), [exact lineage](assets/meal-composition-admission-lineage.json). Fresh fuel/EV tests now use the real bounded restaurant adapter and count physical starts separately from meal samples. Unknown cache-less fallback work no longer receives invented reuse; original caps/source clocks/spending remain unchanged. [Current review](PROJECT-REVIEW.md) and [ordered roadmap](EXPERIENCE-ROADMAP.md) retain 48 items (34 open, A08 partial, 13 controlled scopes). Easy clarity and uncoached traveller checks are next. Authentic suppliers, signed phones and hosted/manual acceptance remain unaccepted. No production service has been deployed.

**Previous accepted delivery and review (historical 47-item register):** [Current UI/UX and technical assessment](PROJECT-REVIEW.md) and [ordered roadmap](EXPERIENCE-ROADMAP.md) now contain 48 items; at this earlier release the register had 47 issues: 33 open, A08 partial, 13 controlled scopes. [Bounded meal discovery/correction](MEAL-TIMETABLE-RECOVERY.md) has exact local acceptance: 2,722 Node tests / 445 browser groups / all 26 suites, 16 served recovery/correction groups, original clocks/spend, compatible raw-input continuity and selected-model confirmation invalidation. [Receipt](assets/meal-timetable-correction-release-verification.json), [lineage](assets/meal-timetable-correction-lineage.json). Complete composition admission, Easy clarity and early traveller research remain priorities; authentic providers, signed phones and hosted acceptance remain unaccepted. No production service has been deployed.

**Earlier accepted review and delivery:** [47-item audit](PROJECT-REVIEW-2026-10-04-AUDIT.md) and [ranked roadmap](EXPERIENCE-ROADMAP.md) track **33 open, A08 partial and 13 controlled scopes**. [Installed app repair](INSTALLED-APP-REPAIR.md) adds compact EN/FR recovery without app scripts, verified same-release downloads and explicit Reopen. Default location wording uses addresses and pins; broader A16 stays open. [Current full gate](assets/installed-repair-release-verification.json): **2,404 tests, 412 browser groups/23 suites**, lint/typecheck/build/parity and 587 unchanged fingerprints. [Travel-day context](TRAVEL-DAY-CONTEXT.md) and [continuity](TRIP-CONTINUITY.md) retain earlier scopes. Deadlines/fair allowances, remaining Easy clarity and authentic/signed/hosted/traveller acceptance remain open. Earlier counts below are historical; no production deployment.

**Earlier ranked assessment:** [46-finding reassessment](PROJECT-REVIEW-2026-10-04-REASSESSMENT.md) and [roadmap](EXPERIENCE-ROADMAP.md) retain their original order/status. Saved-trip meal policy (A46), sample-history overwrite (A40), installed-cache repair (A41) and valid-ticket admission (A11) remain continuity priorities. Expiry/cancellation, geography admission, cache isolation and stay-confirmation are controlled delivered with the unchanged full-gate source. A35 remains partial for travel-day context; the roadmap tracks 38 open, two partial and six delivered scopes. The original register below records broader product risks; P0 release gates remain unaccepted.

**Installed-shell bridge:** [one coherent installed release](SHELL-COHERENCE.md) verifies candidate hashes and pins controlled documents/modules to one active cache. Initial network loading, legacy migration, signed phones and hosted acceptance remain open.

**A07 controlled fix delivered:** [storage resilience](STORAGE-RESILIENCE.md) handles denied startup storage and protects unreadable history. Its fresh full release receipt is source-bound; signed-device, update-coherence and other audited acceptance remains open.

**Initial audit, 4 October 2026:** [the full ranked review](PROJECT-REVIEW-2026-10-04.md) records 39 UI/UX, technical and release findings on `ae2dc42`. The [current roadmap queue](EXPERIENCE-ROADMAP.md) maps them to R01–R30 without duplicating parent items. Reproductions, source-backed limitations and manual gates have distinct evidence labels; no fixes are implied.

**Whole-project review approved, 3 October 2026:** [30 findings](PROJECT-REVIEW-2026-10-03.md) extend this register with simplicity, authentic pilot evidence, operations and economics. Implementation resumed; the [roadmap](EXPERIENCE-ROADMAP.md) tracks open acceptance. The [capability matrix](CAPABILITIES.md) separates current delivery from historical receipts. Existing entries below retain their historical scope and relevant-feature release gates.

Automatic retained-source search now exhaustively enumerates a supported closed inventory, with a hard 24-candidate limit and no heuristic truncation. A complete universe still excludes uncollected suppliers, alternate night counts/corridors, arbitrary terminal surplus purchases, rest-only station visits without refilling, quantity-dependent dwell and EV/night combinations. All positive refill allocations use an exact declared final target; a zero-refill candidate keeps its real inventory. Unknown totals and unequal inventories must never acquire a whole-trip recommendation. [Current contract](AUTOMATIC-TRIPS.md).

**Prepared:** 1 October 2026 · **Status:** proposed risk controls, not a claim that they are all implemented. See [PRODUCT.md](PRODUCT.md) for requirements and [ARCHITECTURE.md](ARCHITECTURE.md) for source links and gates.

The most serious failure would be a persuasive recommendation that relies on a missing price, an unreachable stop, or an unconfirmed essential service. Design the trust model before increasing the number of features.

## 1. Priority definitions

- **P0:** Block the relevant live feature or public launch until controlled; potential stranded traveller, unsafe reliance, unauthorized reservation/payment, or severe privacy exposure.
- **P1:** Required for the relevant closed pilot; material trust, feasibility, licensing, or unit-economics issue.
- **P2:** Address as usage expands; meaningful product/operations quality issue.

A fixture demo can proceed with clear labels and bounded scenarios while live-release risks remain open. Priority is tied to the capability being released, not a reason to block all development.

## 2. Prioritized matrix

| Priority | Blindspot | Consequence | Required mitigation / evidence | Stage owner |
| --- | --- | --- | --- | --- |
| P0 | Charger observation now is mistaken for availability at arrival | Traveller reaches an occupied or broken site without enough energy | Conservative reserve, timestamped status, refresh near arrival, reachable compatible backup, real trip tests. No stall guarantee without actual reservation. | EV pilot |
| P0 | Energy consumption ignores weather, load, HVAC, usable battery, or charging curve | Range/charging schedule becomes infeasible | Model assumptions and intervals; vehicle validation; conservative scenarios; manual correction; physical session/route evidence. | EV model |
| P0 | A stop across the motorway is treated as directly accessible | Illegal turn or large hidden detour | Directed road graph, actual entrance, lawful exit/rejoin, carriageway and vehicle restrictions. Verify named opposite-direction examples. | Routing |
| P0 | Must-have accessibility, pet acceptance, room capacity, halal requirement, or late check-in is inferred | The traveller cannot use the suggested stop | Field-level confirmed/unknown state; exclude unknown hard requirements from confirmed feasibility; contact checklist; room-specific accessible inventory. | Stop data |
| P0 | “Allergen-friendly” or dietary marketing becomes a food safety claim | A vulnerable traveller relies on unsupported assurance | Operator confirmation for allergens/cross-contact; source/time; no generic guarantee. Vegan/halal tags remain evidence-specific. | Food data |
| P0 | No feasible plan is hidden by silently relaxing a constraint | Driving limit, budget, reserve, or arrival deadline is breached | Named binding constraints; explicit traveller-selected relaxations; no false feasible result. | Planner |
| P0 | Rerouting automatically removes or cancels a booked stay | Financial loss and loss of accommodation | Booking locks, trip revisions, visible conflict, deliberate user/provider cancellation confirmation. | Trip state |
| P0 | A click or call is treated as a completed booking | Traveller arrives without a reservation | Distinct handoff/call/confirmed states; user confirmation or approved provider receipt; explicit dates/party/reference. | Booking |
| P0 | Personal trip identifiers or share links reveal exact travel history | Location privacy harm | Authorization tests, opaque scoped tokens, expiry/revoke, separate ownership/share access, minimal retention, redacted logs. | Platform/privacy |
| P0 | A web/PWA is advertised as dependable continuous navigation | Guidance stops with background/lock/offline use | Delegate current driving to the chosen external app; clearly label internal replay. Retained live-GPS prototype is not exposed as dependable navigation. | Mobile |
| P1 | Missing toll, parking, hotel tax, or charging fee becomes zero | “Cheapest” result is artificially low | Explicit unknown components/incomplete totals; no cheapest-confirmed ranking for incomplete prices; tariff and invoice reconciliation. | Cost engine |
| P1 | Cash spent and consumed energy are mixed | Double-counting or apparent savings from an empty tank | Separate views; equal terminal reserve or visible adjustment; disclosed initial-energy valuation. | Cost engine |
| P1 | Fixed cent precision implies future certainty | Trust loss when traffic/prices change | Integer/decimal tariff arithmetic; estimates and intervals; round at proper boundaries; avoid “guaranteed savings.” | Product/cost |
| P1 | Hotel nightly teaser price excludes the party/rooms/date | Recommendation understates real lodging cost | Date/occupancy-specific quote, children's ages, room arrangement, mandatory/conditional fees, refresh at handoff. | Lodging |
| P1 | Telephone fallback uses stale, wrong, or invented numbers | Misdirected calls, wasted time, possible fraud | Official/authorized source, correct business/outlet scope, checked time, correction channel, no unsourced callable demo values. | Contacts |
| P1 | A phone fallback disguises unavailable inventory | Call-only property wins over actually available stays | Distinct contact-only state, price unknown, shortlist alternatives, confirmation workflow. | Lodging/product |
| P1 | Hotel charging is assumed to mean available/full overnight charge | Next morning's itinerary fails | Confirm access/hours/price/reservation and vehicle AC limit; model usable energy; morning backup. | Lodging/EV |
| P1 | Search uses only the fastest road and nearby cheapest station | Misses better whole-trip itineraries | Several corridors, stay-aware regeneration, disclosed heuristic bounds, exhaustive small-case optimizer oracle. | Planner |
| P1 | Pareto pruning discards state needed later | Apparently optimal plan is infeasible after check-in/energy | Compare future-compatible states; include day/time/energy/break/locks/tariff state; boundary tests. | Planner |
| P1 | Breaks, meals, charging, and check-in time are all added or all overlapped | Wrong arrival and driving-day balance | Activity overlap rules, parking/walking/setup time, opening windows, separate driving and elapsed time. | Planner |
| P1 | Toll class ignores height/trailer/payment/vignette/free-flow conditions | Wrong charge or missed payment | Supported vehicle profiles, provider/operator checks, no unsupported-class promises; payment obligation details from authoritative sources. | Tolls |
| P1 | Fuel feed freshness is mistaken for each station's freshness | Driver detours for an old or out-of-stock price | Separate observation/fetch times; shortages; matching grade; staleness label; route net-benefit calculation. | Fuel |
| P1 | EV “real time” combines incompatible station IDs and tariff identities | Wrong status, power, or price applied to a charger | Identity reconciliation at station/EVSE/connector level; payment/tariff scope; source contract tests. | EV data |
| P1 | Charging price ignores time/idle/parking/billing increments or existing subscription | Bad cheapest recommendation and hidden fees | Complete session evaluator, tariff versions, incremental versus new-subscription cost, real invoices. | Tariffs |
| P1 | Partner APIs assumed available before agreement | Core booking feature cannot ship | Apply for approved access early; contact-first permitted pilot; documented alternate providers; no scraping workaround. | Partnerships |
| P1 | Data/map licenses are mixed incompatibly | Product must be withdrawn/reworked | Use-rights matrix for display, derived ranking, caching, attribution, offline, export, photos/reviews; contract review before live integration. | Partnerships/platform |
| P1 | Public OSM tiles used for bulk/offline production maps | Policy breach and unreliable capacity | Contracted provider or own appropriately operated infrastructure; no bulk cache of standard public OSM tiles. | Maps |
| P1 | Single scalar hotel score hides weak reviews or bias | “Recommended” quality feels arbitrary | Preserve scale/count/recency; aspect evidence; confidence; explain actual fit; no fake review scores. | Ranking |
| P1 | Affiliate commission affects organic recommendations | Best-fit promise becomes a sales funnel | Commission-independent rank, labelled sponsorship, reproducible explanation and audit. | Business/product |
| P1 | Planning fan-out multiplies API bills | Revenue cannot cover provider use | Bounded candidates, [persistent single-host restaurant attempts](RESTAURANT-BUDGET.md), request budgets, permitted caches, progressive fetch, per-plan cost instrumentation and measured margin. Distributed enforcement and actual economics remain open. | Platform/business |
| P1 | Home location and travel plans are sent to unnecessary SDKs | Excessive personal-data exposure | Purpose-specific provider requests, minimal/coarse analytics, no advertising reuse by default, privacy review and retention policy. | Privacy |
| P1 | Time zone, daylight saving, midnight, and check-in local date are mishandled | Wrong hotel night or missed deadline | UTC event instants + explicit local date/time zone; date-specific occupancy; transition boundary tests. | Planner |
| P1 | No data/partial data is replaced by silent fixtures | Traveller confuses a polished demo with sourced advice | Global and card-level demo labels; typed provider failures; never change a fixture to live state. | All teams |
| P1 | Booked cancellation terms or deadline ignored when changing route | Avoidable fee or duplicate reservation | Locked agreed terms, deadline zone, explicit change preview, confirmed cancellation state. | Booking |
| P2 | Long-trip product measured by daily retention | Useful seasonal product appears unsuccessful or economics are misunderstood | Next-eligible-trip cohort, seasonal acquisition analysis, booking attribution and contribution margin. | Business |
| P2 | Social reports expected to be reliable at launch | Empty network or malicious/stale incidents | Provider baseline, narrow structured reports, corroboration, expiry, moderation, appeals and abuse limits. | Community |
| P2 | Route optimization shifts excessive traffic onto unsuitable local roads | Community harm, bad driving experience | Avoidance/restriction support, detour caps, road suitability checks, feedback review; no saving at any cost. | Routing/product |
| P2 | Scenic/experience options ignore seasonal hours or parking | Expensive detour to a closed venue | Arrival-window hours, permitted seasonal sources, local parking/access cost, alternate choice. | Experience |
| P2 | Cross-border tariffs, vignettes, low-emission zones, currency, language, roaming ignored | Wrong route/cost/access | Country-specific launch gates and authoritative restrictions; timestamped FX; explicit supported geography. | Expansion |
| P2 | Campervans/towing/rentals/PHEVs treated as a generic car | Unusable access or energy/cost estimate | Separate profiles and scope; no unsupported vehicle claims; rental restrictions and multi-energy models. | Expansion |
| P2 | Small mobile text, animation, or chat-like loading blocks accessibility | Excludes users and distracts drivers | Keyboard/screen-reader/focus tests, reduced motion, contrast, status text, native driving-template design. | Design |
| P2 | Brand mascot/name violates existing rights or feels childish | Rebranding cost or trust issue | Name/domain/trademark/app-store check, original artwork rights, adult-friendly tone, restrained driving use. | Brand |
| P2 | Discounts, passes, loyalty, or booking attribution are overpromised | Inaccurate cost/savings/revenue | Eligibility-specific offers; record redemption rules; disclose baseline assumptions; reconcile credited conversions. | Business/cost |

## 3. Specific edge cases to keep in the backlog

### A real stay is more complex than a map pin

Multi-room family availability may be different from a single room for the same total party. Children's ages, pet limits, deposits, parking height, and guaranteed accessible rooms matter. An advertised reception window may differ from the room's late-check-in process. Cancellation fees are not necessarily the entire room charge. A reservation lock must store the agreed scope and not overwrite it with a newly fetched public rate.

### An aire is a collection of services

The fuel station can be open while the restaurant is closed. The charger support phone may belong to another operator. A pedestrian bridge between carriageways does not imply the car can cross. An operator menu is not proof every outlet has every item or can prevent cross-contact. A “24h” site label does not prove toilets, café, accessible entrances, and all payment methods operate around the clock.

### Fuel and charging need the correct economic baseline

An existing subscription may make a marginal session cheap, while purchasing the subscription for this journey does not. A fuel refill is cash but not all of it is consumed on the trip. An EV hotel package may include electricity and parking; adding all three prices can double-count. A nominally free charger may require a paid parking ticket, room, app, or time limit. Toll passes and vignettes may cover more than one leg and must not be charged per leg accidentally.

### Planning assumptions must not become safety assurances

The explicit timetable now handles UTC arithmetic, selected pilot-zone DST gaps/overlaps, midnight, missing stop durations and user stay-date conflicts. It stores only entered assumptions. This reduces clock errors but does not validate venue time zones, real rest, traffic, opening/check-in windows or activity overlap; these remain live-release and optimizer gates.

Comfort preferences are chosen by the traveller. Miloroute cannot tell whether a driver is alert, guarantee that a car park is safe, or replace road signs and official restrictions. “Need a break now” should favor reachable lawful stops and clearly state information quality. Avoid pressure such as “save €4 by driving another hour” when it conflicts with a chosen break limit.

### “Optimized” has a computational scope

An inexpensive first search can compare finite candidate itineraries. It cannot establish the cheapest possible trip across every road/property/tariff without a defined exhaustive search. Tell the traveller the supported alternatives and uncertainty. Keep a testable deterministic cost/constraint engine; a generative model may explain or interpret preferences later but must not invent contacts, tariffs, inventory, or route feasibility.

## 4. Go/no-go checks by capability

### Sample planner

Go when the sample-only boundaries are obvious, the supported inputs produce internally consistent results, unknown costs stay unknown, the interface works on phone/desktop, and no fake callable contacts/bookings are exposed. Document unsupported paths.

### Source-backed trip planning

Go only for tested geography/vehicle types, with approved provider rights, real route feasibility, complete or explicitly incomplete prices, source health/freshness, input limits, and an operational correction path. Do not expand simply because a provider returns records outside the tested market.

### Booking/contact recommendations

Go when dates/party scope, total-price handling, official contacts, essential unknowns, booking states, check-in, locks, refresh, and cancellation consequences are verified. Contact-only cards must remain distinct from priced available offers.

### EV recommendations

Go for the stated supported vehicle/operator/payment coverage after real energy/session validation, stable identifiers, conservative reserve, useful fallback, and outage/stale simulations. Do not promise arrival availability from a now observation.

### Active navigation

Current navigation opens Google Maps/Waze, with Apple Maps and basic installed Organic Maps links as alternatives. Go after verifying actual browser/native app opening, confirmed destinations, every ordered part/leg and clear recalculation disclosure on supported physical phones. A link cannot guarantee that an app or regional offline maps are installed. Organic Maps uses two-coordinate legs; documented v2 multi-point support is not established by the reviewed native parser/iOS adapter. No SDK or map binaries are reused, so their distribution/data-package licensing is not a prerequisite for this handoff. The secondary 6× replay is simulated, and retained live-GPS/watch code is prototype history outside the current external-navigation release.

## 5. Questions for provider trials, not blockers for the first build

1. Which accommodation providers will approve a new planner, with what geographic coverage and non-map/contact/photo display rights?
2. Can the selected route/toll source correctly model French car classes, trailers, free-flow tolls, pass reuse, and imported itinerary routes?
3. Can EV availability and personal tariffs be joined reliably at the same physical connector, and what percentage of pilot stops have current data?
4. Which licensed source supports motorway direction, food/outlet hours, phones, and reviews without incompatible map restrictions?
5. What is the total API/SDK cost of a completed plan and a full driving journey at pilot and target scale?
6. Which native SDK supports the desired custom identity and car-screen workflows without excessive integration burden?
7. Who corrects a wrong phone, late-check-in rule, or charger price before another traveller relies on it?
8. What evidence threshold turns “call to verify” into a confirmed traveller-specific stop, and how long does that confirmation remain useful?

## 6. Regulatory/source notes

Integration decisions should check current official guidance. The architecture's source matrix links the relevant primary documentation. For EV pricing/data rules, the [European Commission's AFIR overview](https://transport.ec.europa.eu/transport-themes/clean-transport/alternative-fuels-sustainable-mobility-europe/alternative-fuels-infrastructure_en) and [operating-infrastructure questions and answers](https://transport.ec.europa.eu/transport-themes/clean-transport/alternative-fuels-sustainable-mobility-europe/alternative-fuels-infrastructure/questions-and-answers-regulation-deployment-alternative-fuels-infrastructure-eu-20231804_en) are starting points. Rules do not guarantee a complete, accurate, usable feed for this app. Assess the actual jurisdiction, implementation date, access agreement, and operator data before claiming coverage. Checked 1 October 2026.

Country-specific legal restrictions, mobile privacy, consumer booking/payment terms, community-reporting features, and accessibility need a product-specific review before their live release. The initial implementation does not make those operational claims.


## 7. Findings from the precise-location and motion expansion

- Address candidates contain provider metadata; route requests must project only validated labels and coordinates. Addresses are searched only after an explicit user action. Global coordinate entry must not be confused with international address coverage.
- A snapped road endpoint may differ from the chosen entrance. Neither a map pin nor a nearby charger proves lawful access from the intended side of a motorway. Preview distances do not establish detours or arrival-time reachability.
- Alternative ordering is unstable. Saved route identity is derived from geometry; a missing saved road must trigger a visible fallback warning, rather than silently reusing an option index.
- Unknown tolls, tariffs and inventory cannot be filled with fixture prices. The daily pace division does not prove feasible stops, rest timing, charging range, check-in or overnight availability.
- A newly downloaded national occupancy file can contain old observations. Exact EVSE identity, operation/occupancy enums and observation age govern each point; station availability stays unknown. On-screen point status also expires while the traveller leaves the page open.
- Straight-line near-point discovery is a bounded subset. Do not market it as every charger, nearest by road, compatible with the vehicle, or a working route-energy plan.
- Official photos and marks still require a production display-rights assessment. Image failures keep contacts usable; a property photograph is not an offer for a particular room. No logo implies a commercial partnership.
- Shell updates must cache every imported module together. Maps, remote photographs, APIs and charging/fuel observations stay outside offline caches; saved previews remain historical evidence requiring a recheck.
- The supplied animation scripts and supplier validation reports are reference material. Rendered motion needs its own cancellation, viewport, hidden-tab, reduced-motion and explicit-pause checks. The archived model is not a mobile GPU performance benchmark.

## Mobile integration findings

These are concrete regression boundaries from the current build:

- Keep sample and precise map context separate. Switching to a fictional corridor must suppress old precise geometry, endpoint labels and GPS actions while retaining the saved precise state.
- Serialize GET coordinates to the API’s supported precision while preserving the original numeric pin/fix for routing. A nearby reverse address is a label, not an entrance or substitute coordinate.
- Observe actual panel transitions when fitting the map. Address controls, bottom sheets, category chips and attribution must not mask either endpoint.
- Cancel pending native GPS synchronously before retries; revoke pending consent and reject late callbacks. Browser adapter tests do not substitute for the remaining native runtime acceptance check.
- Require native JavaScript confirmation handling for saved-trip deletion, and align the minimum OS version with transient-user-activation support (iOS 16.4+ here).
- “Device alerts enabled” must correspond to an implemented granted-only notification path. A failed share needs a separate Copy action with a fresh tap.
- A valid local container or simulator build cannot establish real toll/hotel prices, a live routing graph, provider usage rights, signing or physical-device behavior.

## Credential-ready integration findings

- The low-cost hosting baseline excludes toll and EV commercial contracts. TollGuru complete-polyline pricing is custom; LiteAPI's free core access is conditional on booking use, so a search-only phone handoff needs written approval. See [PROVIDERS.md](PROVIDERS.md).
- Persistent request limits reserve before outbound attempts and fail closed on unsafe state. They limit request counts, not invoices: account transaction definitions, taxes, subscriptions, other clients and provider overages still need billing controls. The ledger supports one host with a local filesystem, not distributed replicas or shared network filesystems.
- A returned hotel offer may cover fewer rooms or different guests than requested. Whole-stay price and recommendation require matching rooms, adults and child ages plus confirmed public selling price and applicable fees. Provider telephone details remain reported contacts, not verified reservations or owner authentication.
- Overnight areas are approximate distance anchors along a preview. They do not establish a reachable hotel entrance, driving-time boundary, meal/rest schedule, check-in deadline or hotel detour. Selected stays/breaks now trigger ordered route regeneration with provider legs. Candidate detour comparisons, legal entrances and the full stop/energy optimizer remain unverified.
- Current driving comparisons cover reported roads and constant-consumption energy estimates. Hotels, meals, parking, actual refuelling/charging decisions and equal terminal energy are excluded. Unknown prices suppress cheapest-total claims; arithmetic to cents does not guarantee future prices.
- A PAN station name does not identify a Chargeprice network or connector. Session quotes require an approved exact station mapping and a vehicle from the current licensed catalog; neither generic operator-name matching nor guessed car IDs can enable a billed quote. Membership eligibility, idle/parking fees and actual invoices remain unconfirmed.
- Official catalog imports and station mappings need contractual persistence/display permission and refresh ownership. Quote caching stays disabled absent a written exception. Provider photos require exact approved image hosts; logos and imagery do not imply a partnership.
- Configuration readiness makes no paid health probes. Zero or exhausted routing caps block managed readiness; successful readiness still does not establish account access, actual provider coverage, native navigation or the complete product's production readiness.

## Ordered-stop integration findings

- A selected map/address point and a user-reported reservation are separate facts. The route can include a hotel without proving availability, entrance access or a completed booking. Sandbox hotel results cannot be added as real stops.
- Stop order/location edits invalidate the previous road and quote context; late responses must not restore old geometry or costs. Route legs must match every selected segment, including the final destination leg.
- Splitting provider driving time at stays improves daily-limit visibility but excludes rest/charging/check-in time and opening windows. Missing dates and conflicts stay visible; extra days must not be silently invented to make a long driving day pass.
- Confirmed notes retain their dates and party when trip preferences change. Removal, unconfirmation, affected reorder and reset require a deliberate choice; the app does not cancel a supplier reservation. Notes retain party counts, not children's ages, cancellation terms or a provider receipt.
- Local drafts retain sensitive trip points and reservation notes. They exclude quote tickets/inventory/prices and remain historical offline; device deletion/clear remains necessary. No account synchronization or end-to-end encrypted backup is implemented.
- Longer Google itineraries require multiple links. Every part must survive Copy, browser/native Share and capacity checks; an oversized export must fail explicitly. Receiving map apps may choose different roads, times and toll options.

### Selected-point fuel boundary

The fixed-Lyon precise-search gap is corrected. Twenty reported stations around a selected point are a bounded discovery list, not whole-route recommendations. Straight-line search radius cannot verify the correct carriageway or road detour. An inexpensive record may be old, in shortage or behind an inaccessible entrance. Selected station points require ordered route recheck; prices do not become persisted trip costs. Net detour benefit, refill quantity and reachable fuel reserve remain optimizer work.

### Charging-break boundary

The endpoint-only search gap is corrected, but filtering a reported CCS/Type 2 point by nominal power cannot prove the car accepts that power, that the plug works, or that a bay is free on arrival. Connector and power must match on the same point, never different plugs at the station. Unknown power stays visible only without a minimum threshold. Filters apply to the returned bounded subset, not all nearby stations. A selected station is a planned address, not an executable charge schedule: battery reserve, usable energy, charger reachability, dwell time, setup/waiting, backups and tariff eligibility remain separate optimizer gates. Changing filters clears old session quotes; drafts never preserve occupancy or ephemeral tariffs as current facts.


## External-navigation and retained-prototype findings

- Exported places do not prescribe a road polyline, toll avoidance, time or cost. The selected external app recalculates; compare its route before departure. Google multipart exports must keep every stop. Waze starts from current device location. Apple/Organic Maps require explicit per-leg progression.
- Organic Maps route URLs require both confirmed coordinate endpoints and preserve `sll`, `saddr`, `dll`, `daddr`, `type=vehicle` order. Current native compatibility supports the basic two-point form; do not infer v2 multi-point behavior from documentation alone. Missing points or an oversized URL leaves that option unavailable.
- HTTPS opening may reach a website instead of an installed app. Organic Maps regional offline maps must be available separately. This stage neither installs an app nor integrates an SDK/engine, redistributes map binaries, downloads maps or guarantees background/offline/car-screen behavior.
- The secondary road replay depends on validated provider maneuver geometry and remains clearly labelled simulated 6×. Invalid/missing steps must not be guessed. CSS perspective is a transformed 2D IGN raster, not true 3D buildings; replay starts no GPS and performs no reroutes.
- Continuous native GPS, matching, local voice, waypoint gates and bounded rerouting remain retained prototype source/tests, without a live-driving launch in the product UI. Historic replay/fixture/consent checks do not prove physical driving or valid native stream delivery; these gaps are separate from accepting external navigation.


## Joint timetable, rest and energy scope

The optional finite journey comparison enforces entered clocks, explicit rest and driving counters during search. It must never post-filter the old energy frontier: a later constrained arrival can require a previously more expensive offer. Midnight and charging time do not reset driving counters. Overnight spare waiting does not become declared rest. Missing essential time/counters and uncertain stay date/party locks prevent a complete scoped winner.

Optional arrival windows now constrain the public joint search, but their source is the traveller's entry. Opening/check-in hours and access remain unverified. Required blank, reversed or ambiguous windows withhold a winner; waiting and charging never count as declared rest. Window assumptions stay in memory and reset when their place changes, so they cannot silently follow another entrance or destination. A passing declared timetable is not proof of an open fuel site, compatible EV session, available room, safe stop or legally compliant driving. Costs cover energy and declared stop assumptions only; tolls, parking, meals and the full-trip bill remain open. Source-bound road evidence remains distinct from hypothetical purchases. See [journey contract](JOURNEY-CONSTRAINTS.md).


### Stay road comparison findings

- A short added-driving estimate does not identify the best stay or establish quality, check-in, dates/party availability, access, toll changes or a complete payable bill. Negative deltas can result from another faster road rather than a negative local detour.
- Before/after totals include all corresponding driving legs, not elapsed time or an individual day between other stays. Adding a stay still needs a deliberate road/timetable/energy recheck.
- A cached candidate road can expire before the original road ticket. Effective expiry must include every retained candidate source; duplicate/missing/extra response rows must not produce a complete comparison or winner.
- An address lookup is not proof of hotel identity or entrance. Phone/source metadata must follow the same confirmed point or an unedited matching civic address, never another edited query. Contact-only and non-sandbox supplier cards remain distinct from verified reservations.

External maps can reverse-geocode the exact exported point into a different nearby street or place name. The public Le Clos handoff retained the coordinates but Google displayed Rue Pisserotte rather than the source Rue des Gravières label. Verify the actual property entrance before departure; a coordinate-preserving redirect is not venue-access acceptance.


Stay comparison must preserve the user's selected dates and guests: keeping only a venue point loses the intent of the preceding search. These are planned details, not a reusable rate or proof of inventory. Contact-only insertion also needs an explicit later editor; otherwise unknown dates cannot be resolved without removing the stop. Changing metadata should invalidate time/party-dependent results while retaining unchanged road geometry, and confirmed reservation notes must stay locked.


## Selected alternatives boundary — 2 October 2026

Independent stay/timetable alternatives and trusted exact-source rate selection now share one bounded search. Freshness is rechecked after supplier waits and before UI actions; confirmed-stay application includes its ordered position. Unknown prices remain obligations, including later-day toll timing even with an initial-departure estimate. Automatic discovery, quality evidence, legal entrances, arrival-time energy/EV supply, parking/meals and booking are still open. A globally dominated retained option may be absent from the frontier; absence is never presented as proof of infeasibility. No complete payable trip bill or global optimum is claimed.

## Reported fuel estimate boundary

An exact source-selected fuel purchase is estimated at the reported station/grade price, not a future pump guarantee. Petrol versus diesel does not verify ethanol/grade compatibility; the traveller's assertion needs vehicle/pilot acceptance. Blank additional fees remain unknown, and integer cent rounding does not reconcile actual dispensed volume, discounts or receipts. Source refresh must never retarget an existing purchase, while expired/saved evidence requires explicit reselection. Government reuse/attribution and original observation history need acceptance without creating an unnecessary paid credential gate. [Calculation and acceptance](FUEL-ENERGY.md).

Selected EV price evidence now reaches finite purchases, but the vehicle catalog has no certified capacity and provider grid energy may differ from stored battery energy. Exact whole-session matching deliberately rejects incompatible loss/quantity models. Local quote start time does not establish trip arrival or future tariff applicability; charging-fees and arrival-tariff stay unknown. Membership confirmation, legal entrance, actual power, occupancy/queues, backups and receipt reconciliation still require live acceptance. See [EV source boundaries](EV-ENERGY.md).

Charging shortlist ranks added driving among selected reported points. It does not search every corridor station or establish vehicle power, legal motorway-side access, arrival reserve, queue/charging time or a full trip price. A faster road can produce a negative driving delta without a money-saving claim.

## Sampled charging discovery

The selected-road charging search samples only three areas and returns at most twelve stations. A fully ready response can still miss most of a long route; an area may independently be truncated. Geometric proximity may place a station on the wrong carriageway or behind restricted access. Static connector/power data and independently aged occupancy do not establish vehicle suitability, arrival reserve, queues, usable charging time or tariff. The live development check returned twelve stations with no fresh usable occupancy reports. Explicit detour comparison and manual insertion reduce accidental planning assumptions; pilot acceptance still needs actual entrances, receipt/session evidence, approved source rights and physical map-app handoff. A source ticket must expire with the original road observation, rather than a later registration time.

## Selected fuel stops: exact quantity scope

[Split refills](FUEL-SPLIT.md) minimizes positive integer-mL purchases at two to eight retained stations under their private reported prices, one fixed road, declared constant consumption and equal final inventory. It does not choose globally best stations/order, move stays, verify access or predict arrival prices. Every selected stop is mandatory and incurs its declared fees, fixed activity and separate rest. Unknown fees remain unknown. A cent-rounded estimate at millilitre granularity does not guarantee that the pump dispenses that increment or charges that future amount.

Three-to-eight-station search supports at most 1,000,000 cumulative-purchase states. Larger inputs fail closed with `search-limit`; they must not receive a partial or coarsened optimum claim. The two-stop analytic path remains separate and supports large tanks. Calibration for speed/weather/vehicle/load, quantity-dependent dispensing/queue time, arrival availability, joint station/night choices and full trip billing remain gates. Rechecking sources may change the result; no newer road may renew older fuel/hotel evidence.

## Physical receiving-map boundary

[Debug Android acceptance](PHONE-NAVIGATION.md) now proves Google Maps launch/preview and return, preserved planner points and missing-Organic-Maps feedback. All public point parameters reaching Google plus visible overview markers do not independently verify the final textual destination or every multipart itinerary. Keep those receiving checks, Waze/installed Organic Maps and signed-origin/device variants open. A short road with no suggested overnight areas must not claim that stays already exist; the separate zero-anchor message now preserves that distinction without creating or deleting a stay.

## Combined hotel and fuel proposals

[Combined preparation](JOINT-TRIPS.md) now joins selected overnight rates with refills explicitly placed before/between/after nights. A single atomic batch can still be a poor combination: selected source coverage is sparse, pump order is supplied by the traveller, required overnight count comes from the original planning areas, and entered rest/departure are assumptions. Comparing three hand-selected versions does not exhaust the source graph or establish a global cost/time optimum. Every build can use up to six whole-road requests; rate-limit/budget pacing must span both stages, rather than restart for each helper.

Room prices stay in opaque hotel selectors; additional stay fees must never duplicate them. Re-routing must not renew fuel/hotel deadlines, silently move confirmed stays or publish intermediate night-only versions after a later failure. Combined petrol/diesel planning requires equal final inventory and no existing purchase offers; EV/night energy, existing-offer interaction, quantity-dependent service/queues, entrance/opening/stock verification and full billing remain open. All browser fixture prices and road metrics remain TEST ONLY.

Whole EV sessions now participate in bounded automatic hotel/station/order/gap search. Grid energy versus stored battery energy has no verified loss conversion: a modeled session that fails exact declared-capacity/SOC projection is rejected. Exact arrival SOC, fixed quoted clock versus arrival tariff, membership/blocking/parking fees, charging/rest overlap, wider corridor discovery and variable overnight counts remain unresolved for a complete payable optimum.

## Fresh hotel and meal drafts

A stable supplier-ID shortlist is not a quality, cheapest-price or complete-trip recommendation. It can omit a better hotel or restaurant, and co-located hotel identities cannot be treated as distinct road alternatives. Driving-only ordering does not qualify energy, driving limits, opening/access, dietary suitability or full payable cost. Different hotel clocks can create incompatible meal obligations; reject the batch rather than silently comparing trips with different required meals.

Meals are discovered only after each new hotel road and explicit checkout-day departure exist. Do not rename old windows, infer overnight clocks, renew old tickets with a new road or copy private quote authority into historical saves. A disabled future-meal control must not stop manual hotel/fuel discovery when departure timing is still missing. Packed food does not establish a safe/legal pause or vehicle reserve. Permitted Google details, exact venue matching and source/live/device acceptance remain independent gates.
