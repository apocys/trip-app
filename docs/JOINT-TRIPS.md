# Nights and refills in one proposal

The precise planner can prepare complete versions containing selected overnight hotels and two to eight selected fuel stops. Compare the versions, inspect their costs and timing, then explicitly Apply one. The current trip stays unchanged while preparation runs. Driving continues in Google Maps/Waze, with basic installed Organic Maps support.

## Traveller flow

1. Check a precise road, departure date and guests. Before searching offers, enable the joint timing/energy profile and declare tank capacity, starting fuel, reserve, constant consumption and equal final inventory. Combined fuel planning currently supports petrol/diesel without existing purchase offers.
2. In Stay options, deliberately search each required night. Rates retain exact dates, guests, room and source deadlines. In Explore → Fuel trip options, choose Split refills and select the pumps in driving order. Confirm grade compatibility and enter activity, rest and extra fees per pump. Selecting sources makes no additional supplier request.
3. In Build overnight trips, enter activity, rest, next-morning departure and extra fees for each new night. Existing matching nights keep their exact reservation, timetable and arrival-window declarations. Room prices come from the retained quote; extra fees are separate. Blank fees mean unknown, and zero declares none.
4. Enable Include selected refills. Place each selected pump after departure, before a specified night or after the last stop. Every placement is explicit and must keep the selected pump order. Choose one to three hotel versions. Existing and new stops together cannot exceed eight; the comparison panel holds three versions in total.
5. Build trips routes the selected nights, then routes each complete hotel/refill version and assesses its fuel quantities against private source evidence. Milo and Cancel show genuine pending work. The entire final batch is retained only after every version succeeds; intermediate hotel-only versions never enter comparison or the current trip.
6. Compare or Assess plan checks declared timing, rest, driving limits, windows and known/unknown costs. Apply changes the current trip to the selected version, preserving ordered address pins and external navigation waypoints. A sourced hotel phone link remains available for direct contact; it does not confirm a reservation.

Editing the vehicle/profile, original trip, source selection, night declarations or refill placement cancels pending work. Offline state, page departure, cancellation, a failed later road/assessment, or any effective expired source discards the whole pending batch. Existing retained versions are not replaced by a partial result. Reconnection does not silently restart requests.

## Implementation and bounded work

`prepareJointTripJourneys` composes the existing advanced overnight builder, interleaved fuel builder and comparison capture/validation in detached memory. Opaque hotel selectors are reconstructed from the original retained hotel records at each version's actual stops. Road and price deadlines can only shorten. Exact existing stop records, schedule rows, reservation locks, windows, guest declarations and cash cap are preserved.

One to three versions require at most two to six whole-road requests, with every start separated by at least one second across both phases, followed by one to three private fuel assessments. This Build action makes no hotel, fuel-discovery, EV, toll, booking or GPS request. Road requests use the configured routing service and its existing budget. The private quantity endpoint performs local arithmetic using existing source registries, rather than calling a fuel supplier.

Quantity allocation retains the [split-refill scope](FUEL-SPLIT.md): exact integer millilitres and individually rounded reported pump cents for the selected ordered pumps on each fixed road, under constant consumption and equal final inventory. A larger-than-supported search domain fails closed without a partial optimum. Unknown extra fees, tolls, meals and other missing components remain unknown; a reported subtotal is not a complete payable trip price.

These versions are traveller-selected combinations. This does not search every station, station order, hotel, overnight count or alternate corridor, and does not establish a global trip optimum. It does not infer access, opening, safe rest, queues, room availability at arrival or future fuel receipts. EV charging combined with newly selected overnight versions, quantity-dependent service time and automatic joint source selection remain future work.

## Verification and handoff

Run `node --test tests/joint-trip-journeys.test.mjs` for source-bound model checks. With an existing Playwright runtime, run `PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/joint-trip-e2e.mjs` for the served product flow. The current [sanitized acceptance](assets/joint-trip-verification.json) records 1,125 Node tests, ten new combined browser groups plus 26 retained browser groups, eleven built/served hashes and a 94/pass visual verdict. Browser suppliers and road metrics are explicitly TEST ONLY; navigation URL inspection is separate from launching receiving apps. [Delivery evidence](DELIVERY.md) records the checks actually executed.

The v72 worker caches the planner module/assets, never API responses or transient source authority. Offline saved history retains addresses and declared activity, with old road geometry labelled historical; rates and private selectors are removed.

Approved supplier accounts/rights, full cost coverage, signed production-origin phones, remaining receiving-app acceptance and hosted operations remain production gates. No paid service, supplier account, booking or production deployment was activated by this work. See [overnight contracts](OVERNIGHT-JOURNEYS.md), [production gates](PRODUCTION.md), [blind spots](BLINDSPOTS.md) and [Hermes handoff](HERMES-HANDOFF.md).
