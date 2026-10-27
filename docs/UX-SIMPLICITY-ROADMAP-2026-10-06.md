# Simpler trips, better stops — 6 October 2026

**27 October frame-outlier follow-up — strict gate and native checks accepted:** [Narrow motion repair and verification boundary](CORE-EMULATOR-2026-10-26.md#27-october-frame-outlier-follow-up). Milo now skips a repeated idle request while already idle, removing duplicate geometry reads, same-image assignments and data-attribute writes. First mount, active cancellation and other gestures retain their behavior. The new regression and 31 focused checks pass; lint, both typechecks and scoped review pass. Post-change trace shows 5 → 0 Milo image paints in recorded input/rAF windows. Three serial matrices pass at 27.7 / 33.8 / 28.8 ms maxima across 486 inputs with no violations. One strict terminal run now passes **47/47 suites / 605 groups / 3,231 Node tests**, including the final 20-family input matrix at **35.7 ms maximum**, unchanged 100 ms limit, no violations and passing static/build/source checks. Fresh native proof on the same shell verifies **17/17 modules**, **18.35 ms median / 38.2 ms p95 and maximum** over 12 genuine Gboard inputs, saved-trip road recheck/fuel/stages and passive existing Maps navigation after resize without resending an intent.

The baseline trace showed repeated idle-image painting during typing but did not reproduce the historical 106.4 ms frame, so its exact cause remains unconfirmed. Keep the original failed receipt and both earlier/current evidence scopes distinct. The P1 performance acceptance now passes within this exact automated/emulator scope. The two P2 form-scroll/Edit-trip issues, cold-process/physical-phone lifecycle, authentic commercial providers, operations and uncoached-traveller acceptance remain open. The motorway stop is manual and GPS simulated; no production readiness is claimed. The checkpoint below is historical for the earlier shell.

**27 October input/resume follow-up — native checks accepted; release gate open:** [Typing, trip flow, passive Maps resume and limitations](CORE-EMULATOR-2026-10-26.md#27-october-follow-up--input-and-warm-navigation-acceptance). The exact final Android candidate measured **8.2 ms median / 15.8 ms p95 and maximum** over 12 genuine Gboard inputs, with no long tasks. Repeated warm handoff and a separate passive PiP-resume sequence pass after resizing/restoring, retaining the Maps process/activity/task and visible navigation without resending an intent in the passive sequence. Native Save/Open, historical-road recheck and starting-fuel reconfirmation also pass.

The full gate remains **failed at 46/47 suites / 596 groups** because its dense-budget burst reached **106.4 ms**. An unchanged final-source retry passes 9 groups / 20 field families at **≤31.5 ms**; it does not create a clean 47-suite pass. Automatic motorway discovery was unavailable, so a manually selected app waypoint is not an accepted stop recommendation. Physical-phone, commercial-provider, hosted operations and uncoached traveller gates remain open. The 26 October figures below are historical.

**P1 — input timing stability: scoped acceptance completed.** See the [current follow-up](CORE-EMULATOR-2026-10-26.md#27-october-frame-outlier-follow-up) for three serial matrices, the clean strict 47-suite gate and fresh native checks. The historical 106.4 ms cause remains unconfirmed; retain the original failed receipt and earlier retry. Physical-phone and lifecycle acceptance remain open. The [two P2 usability follow-ups](CORE-EMULATOR-2026-10-26.md#observed-usability-follow-ups--27-october) also remain open: returning to Trip retains form scroll, and an expanded discovery panel can hide Edit trip's form.

**26 October core/emulator delivery:** [Road-first setup, targeted input work, actual open-provider roads, Android navigation proof and ordered remaining gates](CORE-EMULATOR-2026-10-26.md). Default flow is From/To → Choose stops → Ready; optional setup no longer blocks the first road. **3,176 Node tests / 62 core browser groups** pass. Actual emulator budget typing measured 233–466 ms; physical smoothness, commercial providers, stable hosting and the full release gate remain open.

**Current Friday review — 13 October 2026:** [Ordered findings, repairs, 9/10 release bar and 16 October go/no-go](FRIDAY-RELEASE-REVIEW-2026-10-13.md). Runtime recovery and simplification are under current-source verification. Authentic production motorway discovery, provider acceptance, signed phone and hosting evidence remain open. Earlier dated checkpoints below apply only to their recorded source hashes.
Automated candidate `aab345d` passed **3,131 Node tests and 593 browser groups / all 46 mandatory suites**. The Friday review records repaired findings and the four remaining manual release gate families; production is not accepted.


## Decision and current evidence

Keep Miloroute focused on choosing comfortable, affordable stops and handing driving to Google Maps, Waze or the supported Organic Maps handoff. The experience is the right differentiator. The interface currently asks travellers to understand too much of the planning machinery.

The user-supplied phone screenshot shows clipped addresses, a nearly hidden map, several competing edit/recheck actions, repeated uncertainty messages and a motorway search asking for a driving-leg index. It shows no visible quality comparison. It is feedback on the tested experience, not proof that every layout defect persists in the latest build: the subsequent live pilot repaired tall-sheet camera space. The broader simplicity concern remains open. Keep the personal screenshot and itinerary out of public documentation.

**The previous motorway recommendation was not the highest Google-rated option.** The app offered several mapped areas, ordered by reported vegetarian fit and proximity to an approximate driving-time point. A reviewed choice then had road timing and detour evidence. Google ratings, meal prices and payable tolls remained unknown. That supports a candidate to review, not a best-rated, globally cheapest or departure-ready recommendation. [Actual app-only pilot and limitations](LIVE-MOTORWAY-PILOT.md).

This document adds ordered acceptance work to the existing roadmap. All 48 register IDs, ranks, priorities and statuses remain unchanged. The work below refines those issues; voice is an optional experiment. The original entry was a planning update. The subsequent [implementation and acceptance report](TRIP-SIMPLICITY-2026-10-06.md) records the delivered bounded UI/energy/feedback work. Provider activation, physical and uncoached acceptance, voice and production deployment remain separate.

## Ordered work

| Order | Outcome | Existing register / priority | Dependency |
| --- | --- | --- | --- |
| 1 | Trustworthy toll amounts and visible Google quality | A01/A05 P0; A21/A24 P1 | Authentic providers, exact identities, display rights and account controls |
| 2 | One understandable decision at a time | A16/A17/A28/A38 P1 | Can begin alongside provider acceptance |
| 3 | Starting fuel/battery and useful refill planning | A15/A19/A22 P1; retain A03 P0 EV gate | Vehicle assumptions, roads and fresh station evidence |
| 4 | One explained recommendation with real alternatives | A18/A21/A22 P1; retain A02 P0 needs/access gate | Feasible stops and comparable evidence |
| 5 | Personal favourites and feedback used next time | A21/A32 P1 | Exact venue identity, explicit local storage controls |
| 6 | Uncoached phone acceptance of the complete flow | A29/A28 P1; A04 P0 device gate | Run early during design, then on integrated signed build |
| 7 | Optional push-to-talk assistant | Later P2 experiment under A16/A29/A30/A32 | Simple manual flow and validated app commands first |

Orders describe the product focus, not permission to bypass existing P0 launch gates. Shipping voice or prettier cards cannot close missing prices, supplier rights, device or hosted acceptance.

## 1. Show prices and quality where the choice happens

Show separate toll, energy, meals and stay amounts, followed by a known party subtotal and one concise indication of missing costs. Provide the applicable toll amount with currency, vehicle/class/payment assumptions, provider and freshness. Unknown must never look like zero. An estimate for a future trip must retain its estimate label. Different roads exported to a navigation app can change tolls; expose that limitation and offer a deliberate recheck.

Make Google quality discoverable in the stop comparison: visible stars, numeric score, review count, provider attribution and exact venue name when the permitted component supplies them. A restaurant's rating is not its entire service area's rating; a hotel's classification is not a guest review score; a station rating is not connector availability. If the whole area lacks a match or score, say so and show separately identified businesses where available. Missing ratings must not silently penalize a venue as zero stars.

The current [Google details adapter](GOOGLE-VENUE-DETAILS.md) is implemented but disabled pending account, exact identity and authentic SDK acceptance. It isolates provider content and does not copy scores into custom cards or the optimizer. Improve placement through a permitted component/view replacing the current selection surface, rather than stacking a further popup. Do not promise a custom inline Google star row until the selected component and actual account terms permit it. Google distinguishes Places UI Kit from ordinary Places API use with maps for affected EEA accounts; the account agreement governs the exact integration. [Official EEA guidance](https://developers.google.com/maps/comms/eea/places).

**Display and ranking are separate milestones.** Displaying a permitted Google component does not give the planner an ingested quality score. Keep Google scores out of ranking, saved histories and offline records until permitted reuse and source binding are accepted. Until then recommend from other evidenced fit and let travellers inspect attributed Google quality themselves. Never scrape ratings or reproduce a search result as a verified place match.

Acceptance: through the app, select a real supported area and its restaurant, hotel and charger where applicable; show authentic available stars/counts or an explicit absent-score state, correct identity and attribution, plus actual sourced toll amounts for the declared vehicle. Test unmatched venues, expiry, quota failure and wrong-side namesakes. Intercepted SDK fixtures do not prove this milestone. Restrict keys, enforce account quotas and load details deliberately to control spend.

## 2. Replace overlapping layers with three simple stages

1. **Your trip:** start only with exact departure/destination and Show route. Once the road provides value, ask departure timing, travellers/preferences and vehicle in separate optional questions. Back and Skip preserve work. Profile setup is optional; profile reuse stays deliberate. See the [just-in-time implementation and acceptance boundary](JUST-IN-TIME-TRIP.md).
2. **Choose your stops:** a road overview and concise stop cards. One recommended plan, alternatives and a clear action to use the selection. Editing a stop replaces the active surface; Close/Back restores the previous context.
3. **Ready to go:** selected itinerary, expected arrival, cost summary, remaining checks and one navigation action. Keep the established external navigation handoff.

Use one active sheet or dialog at a time. Avoid nested modal stacks, duplicated trip summaries and several competing primary buttons. At narrow widths, choose a map overview or an expanded selection page rather than squeezing both into unreadable remnants. Preserve full address review, selected waypoints, attribution, scroll position and keyboard focus. The map must frame the selected road/points after open, selection and dismissal; it must not leave an unrelated locality as the apparent trip context. The assisted Z Fold check exposed a new-step-header obstruction of the destination marker; the fit/marker clearance now includes that header, with a north/south road regression that failed before the fix and passes after it. Final release and installed-shell proof remain in the linked delivery report.

Use licensed place photos when available, otherwise existing brand illustrations or honest category icons. Pair unfamiliar icons with short labels and accessible names. Price, arrival time, detour and missing critical facts still need text. Reduce repeated provider/debug paragraphs to Details; keep attribution and consequential uncertainty visible. Replace "Driving leg 1 / After driving 2h30" with a human choice such as "First break after about 2½ hours". Offer one useful next action per blocker.

Micro-interactions should communicate state: pressed/selected cards, brief loading progress, cancellation, selection confirmation and reversible undo. Milo can animate while searching, with reduced-motion support and truthful progress text. Never suggest a booking or provider answer succeeded while it is still pending.

The targeted Milo motion slice is locally implemented as of 9 October: existing character clips plus restrained map/menu/suitcase/gauge/plug/rest props on real requests; brief confirmed-address and semantic notification gestures; typing, cancellation, visibility and reduced-motion guards. See [motion evidence](MILO-MOTION-2026-10-09.md). These browser checks do not close physical-phone or live-provider acceptance.

Acceptance: EN/FR at 320/390px and on folded/unfolded Z Fold, with keyboard, large OS text and screen reader. Zero covered primary actions, no competing modal focus, no lost input on Back and no unexpected searches on presentation changes. Common planning should need at most these three main stages; advanced details remain optional. These are targets, not current test results.

## 3. Ask for actual starting energy before departure

The existing [fuel](FUEL-ENERGY.md) and [EV](EV-ENERGY.md) paths already model declared starting inventory and selected purchases. The missing product experience is a prominent, easy prompt tied to useful stop planning, rather than requiring expert energy inputs in Customize.

For diesel/petrol, accept litres or familiar tank fractions with a known tank capacity. For EVs, accept current battery percentage and declared usable capacity. "Half a tank" without a known capacity must trigger a capacity question or remain an approximate, unqualified input. Do not assume a full tank. An "I don't know" path still permits general planning but cannot claim a range-qualified refill recommendation.

Keep capacity, fuel grade/connector and consumption preferences reusable; starting fuel/SOC belongs to this departure and must be reconfirmed on reuse. Show an approximate range and reserve with its assumptions. Account for consumption uncertainty, highway speed, temperature, load/towing and route elevation where supported; do not manufacture precision from a gauge fraction. Fresh provider data is not a prediction of prices or charger occupancy on the travel day.

Plan reachability first, then compare the cost and convenience of reachable options. Include refill volume, actual estimated purchase cost, added road cost/time and price freshness. Separate cash paid on this trip from energy consumed: starting inventory is not a new purchase. Offer at least two feasible choices when available, including continuing without refilling if genuinely feasible. Do not claim global cent-perfect optimality from a bounded search or incomplete payable prices.

Prefer a shared food/rest/refill pause when the actual facilities, access and timings support it. Charging may overlap a meal only with qualified session timing and practical walking access; engine-off rest and fatigue rules must not disappear into a mathematical overlap. If the cheapest station is an inconvenient detour, explain the money/time tradeoff in one line. Never select an unreachable station, incompatible charger or inaccessible opposite carriageway to save money.

Acceptance: full/half/quarter/near-reserve diesel, unknown capacity, unknown starting inventory, low EV SOC, incompatible connector, failed charger and no suitable station. Changing the departure inventory invalidates dependent range/cost results. Recheck on departure day, preserve source deadlines and retain unknowns when upstream data fails.

## 4. Explain the recommendation and show alternatives

Lead with one short reason supported by the plan, for example the break timing, reported dietary fit and reviewed detour. Show up to two useful alternatives initially, with access to more if available. Do not invent extra options to fill three cards.

Each concise card should compare the same facts: place/venue identity, expected stop time, extra driving, known party cost, quality when permitted, food/energy fit and one main action. Show longer evidence and contacts on demand; a sourced Call action is useful when dated menus, prices or booking availability are missing. Selecting an alternative must visibly change the itinerary and reassess downstream timing, energy and costs before use.

Filter hard needs before scoring soft preferences: reachability, correct car entrance/direction, supported opening time, necessary accessibility and dietary needs. Reported vegetarian tags are not proof of stock, allergy safety or three suitable meals. Within feasible evidenced choices, balance time, money, comfort and personal preferences. Consider review count, recency and rating uncertainty only if the underlying data and use rights support it; five stars from a tiny sample is not automatically the best choice.

Reserve "highest rated", "cheapest" and "fastest" for the exact compared scope with the required evidence. "Recommended for you" needs an explanation and disclosure of important missing evidence. Separate restaurant, area, hotel and charging assessments. A good lunch venue and a good whole-area experience may differ.

Acceptance: clear quality-versus-detour and price-versus-time cases, sparse/missing ratings, one/no alternatives, venue unavailable, and changed selection. A traveller must see which place was selected and why, without reading technical receipts.

## 5. Remember personal preferences without mixing ratings

Add a heart/prefer action and an avoid action to the exact selected area or venue. After a stop, offer an optional personal 1–5 rating and a few useful taps such as food, cleanliness, calm, family facilities and access. Keep this separate from Google stars with an explicit "Your rating" label and date. Rating should not require location tracking or imply a verified visit merely because the itinerary contains the stop.

Start with local personal feedback, editable and deletable from Saved/preferences. Distinguish the entire service area from its restaurant/charger and retain source namespace/ID plus identity checks; names alone are unsafe, especially across carriageways. Use favourites as a soft boost next time only if still reachable, accessible and suitable for the current trip. Recheck hours/prices and offer a replacement when the favourite no longer fits. Never carry last trip's fuel level forward as a current reading.

Account sync and public community reviews can follow later. They require moderation, abuse controls and explicit sharing/privacy decisions; personal feedback should not silently become public or blend into Google scores. Add the feedback inventory and delete/export controls to A32.

Acceptance: reuse a liked stop on a second feasible trip, reject it on an incompatible route, retain avoid choices, edit/delete ratings and handle a changed/missing venue identity without attaching feedback to a namesake.

## 6. Prove the simple flow on a phone

Observe 5–8 uncoached travellers using supported diesel and EV trips. Run the experiment early on the simpler prototype and repeat on the exact integrated signed beta. Include precise addresses, three vegetarian meals, a break after 2–3 hours, starting energy, alternatives, cost uncertainty and external navigation. Use synthetic cases for controlled failures, then app-driven authentic provider cases for prices/ratings. Outside searches can compare results; they must not supply a hidden manual itinerary that the app cannot produce.

Formative targets: most participants complete normal setup within 90 seconds after selecting exact addresses and can explain the selected stop, missing costs, starting-energy assumptions and next action without coaching. Record observed time, errors and assistance rather than claiming statistical A/B significance from a small sample. Test cold/slow/offline conditions, cancellation, keyboard and OS text scaling. Verify actual receiving-map stop order and launch on the signed phone separately from browser export.

The 6 October assisted unfolded Z Fold run now demonstrates installed-beta Save/Open, natural shell update, real roads and full-journey Google Maps reception, route preview and return without declaring arrival. Its motorway searches timed out, including a preview mirror; production provider reliability is still an acceptance requirement. With Location disabled, next-stop reception opened a destination pin. Physical folding, OS scaling, GPS, ordered multi-stop reception, iOS and uncoached participants remain unaccepted. See the [bounded device observations](TRIP-SIMPLICITY-2026-10-06.md#installed-z-fold-observations); do not close the broader device gate from this assisted test.

## 7. Optional voice assistant after the manual flow works

Voice makes sense as another way to enter a trip, especially for returning users. It should not compensate for an incomprehensible interface. Start with push-to-talk setup while parked and a short review of consequential choices; retain the complete manual path when speech, network or the model is unavailable.

Architecture: speech transcription → small model extracting a bounded structured intent → validated existing app commands → deterministic planner/provider results → concise displayed/spoken summary. Commands may fill fields, resolve an address choice, request a plan, compare candidates and apply a reviewed selection on explicit user intent. Use stable exact IDs, validated units and source deadlines. Give the model no arbitrary browser-control, payment or booking authority. Treat venue text as untrusted data, not instructions.

The model must not generate authoritative prices, ratings, coordinates or confirmations. Those facts come from validated app results; render/spoken templates can avoid unsupported factual additions. Ambiguity such as a street namesake, "half a tank" without capacity, a missing date or conflicting correction requires a short clarification. Strict JSON schemas help shape inputs; they do not prove that the model understood the user correctly. **No small LLM can be promised to have zero hallucinations or interpretation errors.** Validation, source-only facts and visible corrections are the product safeguards.

For the first cloud benchmark, evaluate **GPT-5.6 Luna** as a provisional cost-oriented intent parser, not a selected production dependency. Its official documentation lists function calling and structured outputs; audio requires a separate transcription/speech layer. The older GPT-5 nano page is marked deprecated and points new cost-sensitive workloads to Luna. Recheck availability and pricing at implementation time. [Luna documentation](https://developers.openai.com/api/docs/models/gpt-5.6-luna), [GPT-5 nano lifecycle guidance](https://developers.openai.com/api/docs/models/gpt-5-nano). An on-device small model is a later comparison if privacy/offline benefits justify model delivery, French accuracy, latency and battery costs; "small" alone does not prove phone suitability.

Before enabling, benchmark at least 100 EN/FR utterances covering corrections, negation, unfamiliar locations, date/time, diesel versus EV, fuel fractions, impossible percentages, provider failure and malicious venue text. Require zero accepted critical invalid mutations in that set; report residual interpretation errors and human correction rates. This is an acceptance target, not a zero-error guarantee outside the test set. Cancel interrupted work, bound tokens/audio/turns, enforce per-user and account spending caps and retain a kill switch. Store no raw audio by default; make microphone consent and retention clear. Pricing analysis must include transcription, speech and supplier calls, not just LLM tokens.

## Delivery boundaries

This remains the full simplification and capability queue; consult the linked implementation report for delivered local scope. It preserves current source validity, explicit unknowns and external-navigation strategy. The immediate sequence is real cost/quality acceptance alongside simpler screens, starting-energy planning, understandable alternatives and personal preferences. Voice follows if traveller evidence shows useful additional value. Provider credentials alone do not prove permitted Google ranking, future prices, live availability, signed-phone acceptance or production readiness.

## Just-in-time refinement — 9 October 2026

The initial two-place entry, skippable questions, optional reusable-profile onboarding and confirmed-arrival profile invitation are implemented locally. A bounded tab draft preserves work across reload without retaining provider authority or starting energy. The new served-browser acceptance covers EN/FR 320/390/690 layouts and explicit completion semantics. Keep physical-device, uncoached-human, authentic-provider and deployed-build acceptance open; do not close register gates on these fixture results.
