# Automatic trip options

**Find trip options / Trouver des trajets** compares retained hotel offers and optional petrol/diesel refills or whole EV charging sessions before changing the current trip. Routes without an overnight stop use the same assessment without a hotel search. Travellers still deliberately collect supplier results and declare their vehicle, driving/rest limits, service time and extra charges; trips with new stays also need overnight departures. Driving remains a Google Maps/Waze handoff, with basic Organic Maps support.

Ordinary basic planning now also offers [Easy drafts with scheduled stays](EASY-TRIP-DRAFTS.md): up to three source-shortlist routed meal proposals without advanced fuel/battery declarations. That path uses the existing basic comparison, reports incomplete costs and requires per-candidate location review; the retained-source exhaustive advanced contract below is unchanged.

## Routes without a stay

A fresh source road and validated zero-night area result expose **Day trip options / Trajets sans nuit**. The basic planner first offers **Check vehicle & timing**; advanced declarations and a ready fuel/charging pool enable the search. A deliberately empty pool assesses the current road once without requesting a replacement route. One selected station adds one station route; two stations and no mandatory stops produce five complete candidates: the base, each single station, and both two-station orders.

Existing breaks, meals, driving history, arrival windows, party and hard budgets remain in every candidate. Stations are considered in every insertion gap around those mandatory stops, subject to the same 24-candidate and eight-stop bounds. Starting energy is checked for this trip. No hotel discovery or placeholder stay is created. The compact cards show addresses and ordered stops, then offer separate Keep and Use this trip actions. Unknown costs cannot become a cheapest-trip recommendation.

The exact batch uses `overnight: null`, the existing fuel or charging DTO and `existingPlans`. A current planned/confirmed stay, captured stay or retained stay selection rejects that zero-night batch; it cannot erase a commitment. The fresh road supplies the deadline, bounded by any earlier captured source deadline. The controller additionally requires the matching, unexpired area result. Zero nights means no modeled overnight stay; it does not promise arrival on the same calendar date.

## Complete finite search

Hotel selections across the proposal rows supply a distinct offer pool for each required night. The search forms their Cartesian combinations, preserving confirmed stays and the declared placement of each night among existing stops. It considers no refill, each single selected station, and both orders of a two-station pool, in every insertion gap among the mandatory stops.

One new night, two hotel offers and two stations produce **22 complete candidates**: two hotel-only roads, eight one-refill roads and twelve two-refill roads. Each whole candidate is routed through the source registry. A private reported-price assessment allocates positive refill quantities to the exact final inventory target using integer millilitres and transaction cent rounding. No-refill candidates retain their actual remaining fuel; surplus is never discarded. Incompatible final inventories withhold a cost-qualified winner.

All supported paths are counted before requests. More than **24 complete candidates**, more than two optional stations or more than eight total stops fails transparently; the search never silently truncates hotel choices, subsets, order or placement. Routing starts are globally spaced by at least one second. The action makes no hotel/fuel discovery request. It reuses current source tickets rather than renewing quotes.

`public/automatic-trip-journeys.mjs` prepares detached plans. Only the exact private `no-feasible-split` response can classify a required positive refill allocation as infeasible; changed/missing source evidence, failed roads, exhausted computation, cancellation, input changes, offline state or expiry abort the whole action. Original deadlines—including an excluded candidate's road—bound the complete search proof.

## Whole EV sessions and new nights

For an advanced EV profile, deliberately request licensed session estimates, then select zero, one or two whole sessions in **Charging for trip options**. Each new station must be a distinct point and all existing/new source offers must use the same provider vehicle. Confirm connector/vehicle compatibility and tariff eligibility, declare rest and additional charges, and select the overnight offers. The automatic button considers the same subsets, both orders and all insertion gaps. Existing EV offers, confirmed stays, windows and original deadlines survive preparation.

Declared capacity must reproduce both quoted SOC endpoints and purchased integer Wh exactly. Session quantity, starting energy, duration and opaque source selector stay fixed. The private kernel requires arrival energy to equal the quoted starting energy exactly; preparation does not alter an estimate or discard that road based on guessed reachability. Public displayed cents never become price authority. The action makes no extra charging-price, vehicle-catalog, hotel-discovery or liquid-fuel quantity request.

Charging activity and declared rest are sequential. Whole sessions with unknown fees and arrival-time tariff applicability can yield reviewable source subtotals, but cannot establish a complete cash price or cheapest-trip recommendation. A quote's requested clock is displayed and retained; route-arrival tariff applicability remains unverified. An incompatible battery/model, expired selected source or pending quote blocks the automatic action; lost selections require explicit reselection or **Use no charging stops**, never silent zero-source fallback.

## One global assessment, then review

`POST /api/itinerary-search` accepts up to 24 advanced candidates, within an exact 262,144-byte JSON envelope. The dedicated factory resolves private road, lodging and fuel/EV evidence and evaluates the entire universe together. Fastest-trip allowances, cash caps, unknown prices, timetable rules and final inventory comparisons remain global. Merging three-candidate chunk winners would be invalid. Ordinary `/api/itinerary-comparison` remains capped at three candidates and 65,536 bytes.

The compact result area shows at most three review cards, using the actual assessment rather than reranking known subtotals as full costs. Unknown costs remain labelled; a recommendation requires a complete, eligible assessment. **Keep option** retains one plan for review in the existing comparison panel; **Use this trip** applies the separately reviewed assessment. Unfinished searches publish no partial cards. The service worker caches arithmetic and shell assets only, never supplier responses, source tickets or location requests.

The server's hard input/source bounds and ordinary rate guards remain in effect. A complete candidate search does not imply that prices or operational feasibility are complete. Default unrequested toll prices remain unknown, and overnight toll timing has its own missing-cost obligation.

## Verification and release limits

The 22-path fixture independently enumerates the expected waypoint sequences and checks actual source roads, private quantities, the single whole-universe assessment, explicit Keep/Apply and ordered map-app payloads. Separate kernel tests cover 24 candidates, global fastest-time limits, unknown last candidates, unequal inventory, unknown-accounting bounds and source expiry. HTTP and actual Caddy checks enforce the new body boundary without enlarging ordinary or malformed-path envelopes. These are TEST ONLY supplier fixtures; see the [delivery evidence](DELIVERY.md).

This is exhaustive over **retained offer/station choices and declared stop placements**, with exact-target positive refills. It does not search the whole corridor, discover omitted suppliers, choose how many nights to take, optimize arbitrary surplus purchases or rest-only station visits without refuelling, vary stop durations/departure times, infer fuel access/opening, model quantity-dependent service time, resize or interpolate charging sessions, or infer simultaneous rest/overnight charging. Approximate area coverage, possible route-provider alternatives, availability at arrival, cancellation policies, payable receipts, robust backups and actual vehicle consumption remain material blindspots. Complete cost coverage and provider rights/accounts must be accepted on staging.

No production service, booking, paid provider account or native SDK was activated. Native Google/Yandex Android map SDKs and iOS MapKit remain a separate roadmap milestone. Signed production-origin phones, physical navigation acceptance, usable iOS signing and hosted operations remain release gates.
