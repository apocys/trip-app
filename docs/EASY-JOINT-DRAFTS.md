# Easy drafts with reviewed vehicle checks

[Sequential Easy EV drafts](SEQUENTIAL-EV-DRAFTS.md) add an explicit up-to-two charging-stop choice. Both whole sessions use exact final-road arrival battery and time, with the first selected private session replayed before the second. The default remains one session; global station/order/target search, complete payable costs, authentic suppliers, signed devices and hosting remain open.

[Fresh EV alternatives](EASY-EV-DRAFTS.md) now use one no-charge baseline plus up to two newly quoted first sessions, with exact final-road arrival inputs and bounded meal/duration stabilization. Existing chosen offers remain unchanged; opting into fresh EV requires a purchase-free starting trip. Multiple sessions and full payable costs remain open.

Delivered 3 October 2026 as a bounded extension of [basic Easy drafts](EASY-TRIP-DRAFTS.md). Once the traveller has reviewed the joint vehicle profile and selected any qualified energy offers, **Create trip drafts** can insert fresh timed meal alternatives and assess range, driving, rest, arrival windows and the declared budget in the same action. Up to three complete roads are compared together. Ordinary basic drafts remain available without advanced vehicle declarations.

## Inputs and scope

This stage supports same-day roads and up to two already chosen, explicitly scheduled stays. The fresh-hotel extension also prepares up to two new dated stays from source offers with explicitly entered departure, activity, rest and extra fees. Existing stop identity, order, reservations, party, dates, hotel selectors, energy quantities, fees, model, tariff, plug and source expiry remain authoritative. New hotel alternatives use the existing bounded hotel/meal composer and retain exact private quote selectors. No hotel is booked or added before review and Apply. A reported directory pool alone remains discovery. The [fresh liquid-fuel extension](EASY-FUEL-DRAFTS.md) separately binds a compatible source and privately computes the final quantity before joint assessment; charging discovery still needs session qualification.

The current joint model must be valid before route work. Every original stop's activity must match its exact known declared activity. Optional purchases, several offers, missing or null activity do not authorize zero duration: the timetable needs review first. Starting energy, reserve, terminal minimum and driving history remain actual trip declarations. Profile reuse does not silently fill them.

The meal composer runs on a detached basic copy solely to create source-bound geometry and dated pauses. Each final proposal restores the original joint declarations and is strictly recaptured before private assessment. New meal fees remain blank/null, not zero. A whole-party expense declaration stays separate and is not inferred from a venue, rating or stop duration.

## New hotel alternatives

For each missing night, the compact sheet asks for the next departure clock, activity minutes, rest minutes and optional extra fees. Activity and rest are separate; neither blank field means zero. Explicit zero is allowed but still checked against the traveller's minimum rest and actual overnight interval. Blank fees remain unknown. Dated departure clocks must resolve in the selected timezone, including daylight-saving transitions.

The internal `prepared.nightDeclarations` rows contain exactly `{anchorToken, activityMinutes, restMinutes, extraCost}` for the missing chronological anchors, at most two. Existing stays keep their original declarations. Integer minutes use the existing energy-model bound; fee text uses the existing exact decimal parser. Invalid or missing declarations stop generation before supplier requests. Ordinary basic hotel drafts retain their existing behavior and do not acquire advanced inputs.

Each detached hotel road receives the entered activity in its timetable before locating restaurants. Meals are discovered on that resulting dated road, then the final proposals restore the reviewed joint profile and qualified retained purchases for assessment. Search stays bounded to two hotel searches, three hotel combinations, six roads and six dated meal corridors; different hotel branches may legitimately need different meal locations. Shortlists are source coverage, not proof of a global optimum.

## Assessment and Apply

The final `/api/itinerary-comparison` request uses the existing advanced private service and unchanged three-candidate limit. Range, driving, required rest, meal clocks and arrival windows are assessed together. A location search is no guarantee that the final meal pause fits: each actual assessed timing must validate. Malformed or mixed unverified meal timings fail the complete batch; no result row is discarded to manufacture a winner.

Cards show human addresses, source/contact actions, verified range/driving status, elapsed time and the known subtotal. Unpriced meals, tolls, charging fees or other obligations keep full cash/budget unconfirmed. No cheapest or complete recommendation is fabricated. If an assessment has no feasible row, alternatives remain visible with **Checks incomplete** and disabled Apply. If several returned variants exist, a deliberate purchase-option selection is required, and changing it clears that candidate's review. Ambiguous original purchase activity currently blocks generation, so the picker does not establish automatic ambiguous-offer discovery.

The traveller reviews each proposed meal's location and hours before Apply. `applyAssessedPreparedPlan(plan, assessment, allPlans, {planId})` accepts original captures, validates every retained candidate and current global assumptions, then reconstructs only the selected assessed option through `itineraryPlanForApply`. Incoming `appliedJourney` proofs are rejected. This repairs the earlier seam where ordinary recapture discarded the transient timetable proof. The host preflights the exact reconstructed timetable before changing stops, map, declarations or hotel selectors. A failed preflight leaves retained state untouched. No supplier request is made by Apply.

The original trip and raw source collector guard remain bound across every await and at Apply. Close, cancel, edits, offline state or expiry revoke late responses. The earliest road, selected fuel/session, hotel quote/detail/point, meal listing, final road and assessment deadline limits the entire batch. Issuer lifetimes are verified before any conservative shortening; road issuance now caps both the registry and returned ticket at the earlier of issuance time plus 15 minutes and original observation plus 15 minutes; a fresh road cannot renew an earlier observation.

Saved trips keep ordered planned stops, meal purpose, estimated route, durations and declarations. Review acknowledgements, private source authority and transient assessed proof are not persisted. The actual ordered map and Google Maps/Waze/basic Organic Maps links use the selected itinerary. External app reception, physical GPS and driving remain separate acceptance.

## Reproduction and remaining work

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, then `scripts/easy-joint-drafts-browser-check.mjs` and `scripts/easy-joint-hotels-browser-check.mjs` using the existing Playwright runtime. [Served evidence](assets/easy-joint-verification.json), [release proof](assets/easy-joint-release-verification.json) and [visual verdict](assets/easy-joint-visual-verdict.json) record exact sources and boundaries. The harness uses synthetic suppliers through the actual HTTP service/private registries, not live booking, tariffs or traffic. It covers three fresh meal roads, retained reported fuel, a fixed modeled EV session, unknown cash, exact Apply/timetable/save/map/navigation links, infeasible reserve, held cancellation, vehicle edits and offline response rejection, in English/French at 320/390 pixels.

[Fresh-hotel served evidence](assets/easy-joint-hotels-verification.json) verifies 20 groups, including feasible one/two-night Apply, explicit rest/activity/fees, strict original source binding, incomplete/expired sources, phone typing and multipart map handoff. [Combined release proof](assets/easy-joint-hotels-release-verification.json) verifies 1,699 Node tests and 208 served groups; all suppliers remain synthetic.

[Fresh no-refill alternatives](EASY-FUEL-DRAFTS.md) now retain a genuine baseline plus up to two privately sized refill variants. Different route-dependent meal obligations use separate genuine comparisons and exact group-local Apply; they never manufacture a cross-group winner.

Remaining full-product work includes complete station/order/night and multiple-refill coverage and fresh arrival-specific EV session discovery inside joint generation, actual dated opening/access/dietary evidence, live availability and payable costs, permitted credentialed Google details, receiving apps and signed physical phones, trusted HTTPS hosting and operations. No paid account, booking or production deployment is activated. Readiness stays incomplete and the full production goal remains active.

## Multi-day road meals

Dated source coverage now supports up to six unmet road meal windows per composition. Shared budgets are eighteen meal corridors for hotel/fuel generation and forty-two for EV timing convergence; each corridor samples at most three reported areas. The existing eight-stop capacity, exact declared meal policy, provider quotas, cancellation and original source deadlines remain binding. See [multi-day meal acceptance](MULTI-DAY-MEALS.md).
