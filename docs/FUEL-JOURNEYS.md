# Complete fuel trip alternatives

The precise planner can prepare up to three complete liquid-fuel trip alternatives from stations in a deliberate reported-price search. Explore → Fuel trip options routes the selected station stops, carries purchase assumptions into the existing journey comparison and keeps the current itinerary unchanged until Apply. This replaces manual station insertion, amount entry and road recheck for this preparation flow. It does not establish complete corridor coverage or a globally cheapest payable trip.

## User flow

1. Confirm exact start/destination and find roads. Keep existing breaks, stays and commitments.
2. Set a joint energy profile: capacity, initial amount, reserve, consumption, final inventory policy and explicit driving/rest assumptions. Search reported fuel prices. Nothing starts a new supplier search automatically.
3. In one-stop mode, select one to three eligible station alternatives. In split mode, select two to eight ordered stations for one proposal, within the eight-total-stop limit. Choose the insertion point, refuelling time, separate rest time and grade compatibility. Additional stop costs are optional: blank means unknown; zero is an explicit declaration of none.
4. In one-stop mode, leave purchase blank for a minimum single-refill quantity where supported, or enter an exact finite quantity. In **Split refills** (**Répartir les pleins**), numbered badges show the two to eight stations in click order and the local reverse action reverses that order. The app calculates every mandatory purchase quantity for one complete road; the complete sequence uses one of the three retained proposal slots. Prepare trip options retains proposals without changing the trip. Assess a single plan or Compare several, then explicitly Apply.

Each proposal preserves existing stop IDs/order, reservations, dates, party, hotel selectors, windows, timetable, budget, vehicle settings and existing finite purchase offers. The new fuel stop is numbered with the existing map pins and exported in order to external navigation. Saved history retains its address and user notes, not source tickets or prices.

## Quantity and time boundaries

Automatic minimum purchase is supported for petrol/diesel, equal terminal-inventory comparison and no existing purchase offers. It sums the kernel's per-leg ceiling consumption in integer millilitres and targets the greater of final minimum and reserve. The station must be reachable with reserve, the purchase must be positive and fit the available tank headroom, and later legs must retain reserve. Different station routes receive their own quantities for the same target inventory. The endpoint derives pump cost from its private source selector and rounds each transaction to cents; the browser's visible unit price is not authoritative billing evidence.

An explicit quantity keeps the existing finite offers and declared inventory valuation. This permits comparison of supplied choices without claiming all possible quantities were optimized. Minimum-plus-full-tank guesses do not replace exact terminal comparison. [Split refills](FUEL-SPLIT.md) optimizes quantities exactly for two to eight chosen ordered stations and one road. The analytic two-stop solver is retained; three to eight stations use an exact cumulative-purchase dynamic program capped at 1,000,000 states. Oversized inputs fail with `search-limit`, without a partial optimum. Automatic station/order/overnight combination generation and the complete payable bill remain open.

Refuelling and queue time is purchase activity. Rest is declared separately and qualifies only under the existing driving/rest model; a fuel purchase is not automatically a break. All additional charges at the inserted stop are represented once by the fee declaration, without a second duplicate generic stop charge. Other costs and constraints retain their existing evidence and unknown state.

The primary timetable includes the declared activity duration separately from planned rest. Editing a required single purchase updates downstream times locally, and saving/reopening retains the duration without retaining private source quotes. Missing or ambiguous activity makes later times unknown. The joint comparison already counts transaction activity, so this timetable metadata adds no duplicate duration or rest credit there. Arrival-window waiting and driving/rest feasibility remain part of the joint comparison.

## Source lifetime and operation

Preparation uses the normalized immutable fuel record from the existing explicit search. All selected stations must have fresh eligible private tickets, exact human-labelled points and explicit compatible grades. Original road, fuel, selected hotel and already retained-plan deadlines bound the batch; a newly routed road cannot extend earlier evidence. Sources remain current reports, not guaranteed future pump prices, stock, opening or legal access.

One-stop alternatives make at most three registered whole-road requests, paced one second apart. A selected two-to-eight-station split makes one whole-road request and one local private-price quantity assessment, using the existing route connector and provider budgets. No rate or fuel discovery request is performed by preparation. Inputs and callbacks are detached; context edits, cancellation, offline/page lifecycle and expiry reject late batches. Later failures retain no partial proposals. Different budgets/profile policies cannot be mixed in the shared comparison.

The whole-trip cap remains conservative: a known lower bound may prove an evaluated alternative over budget, but missing/excluded costs cannot establish affordability or a payable whole-trip winner. See [hard trip budget](TRIP-BUDGET.md), [reported fuel price bridge](FUEL-ENERGY.md) and [joint constraints](JOURNEY-CONSTRAINTS.md).

## Acceptance boundary

Fixture-backed arithmetic, source/HTTP and actual served-app browser acceptance are recorded in DELIVERY.md. Production acceptance still needs approved routing operation, supplier rights/accounts, full cost and venue/vehicle evidence, hosted HTTPS operations and signed physical-phone navigation/return checks. The current release uses Google Maps/Waze driving handoff, with basic installed Organic Maps; [native map SDK evaluation](NATIVE-MAP-ROADMAP.md) remains planned. No SDK, paid account or production service is activated by this feature.
