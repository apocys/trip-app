# Hard trip cash budget

Implemented 2 October 2026. Trip options provides one optional EUR cash ceiling for sample and precise planning. Blank means unlimited; zero means a zero-euro ceiling. Dot and comma decimals are parsed exactly to cents, with at most two decimal places and a UI maximum of €100,000. Invalid text prevents search, capture and saving. A cap edit clears current comparison results locally without starting a supplier query.

## Scope and evidence

The cap measures cash spent. A residual fuel/battery inventory credit and a value assigned to time cannot make an over-budget cash purchase affordable. The finite energy/journey kernel rejects known subtotals above the cap, including when other prices are unknown. Equal-to-cap remains allowed within the declared cost scope. It retains exceeded witnesses for explanation and chooses its fastest reference only among cash-feasible candidates. Unknown affordable costs still prevent a winner.

Precise whole-trip responses never claim a budget fit while modeled costs are incomplete. Without the optional expense ledger, whole-trip billing remains outside the quoted scope. Selected whole-stay quotes, source-bound toll costs where applicable, declared stop costs and known additional energy fees contribute to the lower bound. Unavailable fuel/session prices remain explicit unknown obligations. Meals, parking, missing toll/energy/stay prices and other excluded costs are not assumed free. `totalTripCostCents` remains null. Without the ledger, both recommended/cheapest IDs remain null for an active whole-trip cap.

An exhaustive nonempty set whose every known subtotal exceeds the cap is **Over budget**. Without the ledger, other results remain **Budget unverified**, including no-feasible, search-limited and output-truncated cases. These statements apply to the evaluated candidates, not every possible real trip. Cost certainty, range, timetable and driving/rest feasibility remain separate concerns.

## Declared expense coverage

[Trip expenses](TRIP-EXPENSES.md) adds an optional exact per-candidate EUR record for meals, parking and other additional payments. Each covers the whole party/trip and excludes separately charged energy, lodging, toll and stop costs. Blank is unknown; zero explicitly declares none. Amounts enter the finite model before ranking and cash-cap checks.

For this validated scope, `estimatedTripCashCents` can equal the exact cash sum only when every modeled payment is known. A complete estimate at or below the ceiling is **Within estimated budget** (`within-estimated-costs`); known lower bounds above it remain exceeded. Unknown energy fees, quotes, later-day toll timing or declarations still prevent budget fit. Search-limited/truncated or empty results cannot qualify the aggregate budget. A recommendation also needs complete entered constraints and comparable terminal inventory; cost coverage alone does not prove feasibility. `payableQuote:false`, `totalTripCostCents:null` and `fullProductReady:false` distinguish an estimate from a receipt, booking or production acceptance.

## Contract and retained plans

- The shared kernel and advanced endpoint accept optional `ranking.maxCashCostCents`, a safe integer from 0 to 1,000,000,000 cents. Omitted/null preserves unlimited legacy behavior.
- Basic roads/stays uses optional `context.totalBudgetCents` with the same endpoint bounds. All retained candidates must use the same normalized cap before paid work can start.
- Active precise responses include `budget: {maxCashCostCents, status, scope: "whole-trip-cash"}`. Plans have deterministic `budgetStatus` and `eligible: false` while the whole bill is unverified. Basic candidate contexts expose a known selected-stay subtotal, separately from a nullable whole-trip total.
- The client checks the returned cap, cash lower bounds, scope, recommendation basis and absence of an unsupported winner before rendering a budget result.
- Captured alternatives retain their own `settings.preferences.totalBudgetCents`; changing the main field does not silently rewrite them. Explicit Apply restores their exact cap. Comparison requires matching policy.
- Local road history stores the preference, ordered roads and user notes, never supplier quotes or tickets. Legacy histories with no cap reopen with an empty field. The UI/storage maximum matches the existing sample planner limit.

## Remaining production work

The cap does not assemble every station, energy transaction and overnight combination automatically or establish a globally optimal payable trip. Verified complete payable evidence, automatic joint candidate generation, approved supplier accounts/rights, HTTPS operation and physical-device/map-app acceptance remain open. Provider activation and production deployment have not occurred. Google Maps/Waze driving handoff and basic Organic Maps remain the release scope; [native Google/Yandex Android and MapKit iOS evaluation](NATIVE-MAP-ROADMAP.md) remains planned.
