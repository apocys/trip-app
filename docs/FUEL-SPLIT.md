# Two-stop fuel split

Choose two reported-price stations on a precise trip and let Miloroute calculate how much to buy at each. The result is an exact quantity optimum under a bounded model, while the whole-trip price remains unconfirmed. Driving stays delegated to Google Maps/Waze, with basic installed Organic Maps support.

## Prepare, assess and apply

1. Confirm start, destination, existing breaks/stays and a fresh provider road. Enter the joint petrol/diesel profile: tank capacity, initial amount, reserve and constant consumption. Use equal terminal inventory and no existing purchase offers.
2. Explicitly search reported fuel prices. Open Fuel trip options and choose **Two-stop split**. Select exactly two eligible source stations. Badges show 1/2 in selection order; Swap changes their order without a provider request.
3. Choose the insertion point. Both new stops are inserted consecutively there, preserving existing stop order, confirmed stays, dates, party, timetable, arrival windows and cash cap. Enter extra fees, refuelling/queue activity and separate rest **per station**, then confirm grade compatibility. Blank fees remain unknown; zero explicitly declares none. There is no manual quantity field in this mode.
4. Prepare one complete road and one local source-bound quantity assessment. Milo indicates pending work and Cancel stays available. No new price discovery occurs. The current itinerary stays unchanged; the pair occupies one of the three retained comparison slots. Up to six existing stops fit alongside the two new stops.
5. **Assess plan** checks a single proposal; **Compare** checks several. Explicit Apply inserts both station addresses, their quantities and their separate activity/rest declarations. Map pins and external navigation preserve the ordered stops. Offline history retains addresses and declared activity but removes prices/tickets; the saved road is labelled historical.

Context edits, cancellation, page departure, offline state or expired sources discard pending preparation atomically. No partial pair is retained. Original road, price, hotel and retained-plan deadlines still bound the result.

## Exact arithmetic and bounded search

The shared solver accepts one fixed ordered road, exactly two required positive purchases, two private reported unit prices, a bounded liquid-fuel profile and equal final inventory. All quantities are integer millilitres; each leg rounds declared consumption upward independently. The target final inventory is the greater of reserve and the declared final minimum. Total purchase is fixed by that target, initial inventory and total consumption.

For first quantity x, the second is Q − x. Reachability with reserve and tank headroom define a contiguous feasible interval. Both quantities must be positive. The solver replays every leg and purchase, including reserve and capacity checks, before returning a result. It never silently skips a chosen stop.

Each transaction is rounded independently: with q millilitres and p milli-euros/litre, cents = floor((q × p + 5000) / 10000). BigInt multiplication avoids floating-point rounding. The sum satisfies f(x + 10000) = f(x) + p1 − p2. Consequently an optimum lies in the final 10000 feasible quantities when the first pump is cheaper, or the first 10000 otherwise. Every feasible residue is covered; this is an exact reduction, not a truncated heuristic. Equal-cost ties choose the smallest first quantity. Search metadata reports evaluated and feasible split counts.

This establishes the minimum **reported pump estimate for the chosen pair and road**, under constant consumption and millilitre granularity. It does not establish an attainable pump dispensing increment, future receipt, best station order, best stations across a corridor or a globally cheapest trip. Fixed per-stop fees do not change which split minimizes pump cost, but remain part of later assessment; blank fees prevent a complete total.

## Private source binding

`POST /api/fuel-purchase-plan` reuses the existing private route/fuel registries. One-mL offer seeds identify the two mandatory source purchases; browser-visible prices and client cost fields are not authoritative. The server derives road legs and unit prices privately, computes quantities, then prepares the final quantities again so metadata uses the chosen amounts. Changed road/price evidence, unavailable sources, cost overflow or infeasibility fail closed. No source ticket is minted or renewed and no provider request is sent by this endpoint.

The browser checks exact response shape, retained source selectors, vehicle/terminal policy, route identity, deadlines, canonical provenance, quantities and cents. It reruns the same solver against the returned source-derived prices. Existing shared journey comparison resolves private evidence again and evaluates timing, rest, windows and known/unknown costs. The quantity response has `payableQuote: false` and `fullProductReady: false`.

Only the shared arithmetic module is served at `/shared/fuel-split.mjs`; other server/shared files are not exposed through this exception. The v69 service worker caches the public solver for the planner shell, without caching API responses or source authority.

## Verification and remaining gates

The arithmetic suite compares independent exhaustive oracles, including multi-period rounding/ties and large bounded cases. Source/HTTP tests cover changed private evidence, final quantity repricing, original deadlines, unknown fees, malformed requests and origin/static boundaries. Client tests cover paired capture, private metadata validation, preserved constraints and cancellation. The actual served-app suite in `scripts/fuel-split-trip-e2e.mjs` exercises preparation, single-plan assessment, Apply, five ordered pins, map links, offline history and interrupted quantity requests in EN/FR narrow and wide layouts.

The long-trip fixture declares a 25 L tank, 12 L start, 5 L reserve and 350 km road. Neither chosen station alone can cover it; the two-stop result agrees with an independent exhaustive replay of every positive integer-mL split. Roads, suppliers and prices in this suite are explicitly TEST ONLY. External imagery is blocked; navigation URLs are inspected without launching receiving apps. [Sanitized acceptance](assets/fuel-split-verification.json) records 1,056 Node tests, 81 browser groups and build/served hashes. The separate [GPS evidence](GPS.md) records real physical debug phone positions and is not fuel-price or driving evidence.

Approved source rights/accounts, verified station entrances/opening/stock, calibrated consumption, arrival prices, full costs, more than two automatic refills, joint station/night search, signed phone release, physical navigation handoff and hosted operations remain open. No production service, paid account, supplier contract or booking was activated. See [fuel trip options](FUEL-JOURNEYS.md), [source-backed energy](FUEL-ENERGY.md), [hard trip budget](TRIP-BUDGET.md) and [production gates](PRODUCTION.md).
