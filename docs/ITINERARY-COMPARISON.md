# Compare selected trip plans

The precise planner can compare up to three explicitly retained itineraries. Each retains its own source road, ordered stays/breaks, timetable, arrival windows, entered energy choices and destination inventory policy. Google Maps/Waze handle driving; Organic Maps remains an installed-app handoff for each ordered leg.

[Build overnight trips](OVERNIGHT-JOURNEYS.md) prepares complete one/two-night proposals from fresh explicitly searched offers without placeholder stays. It feeds the same retained-plan comparison and separate Apply path; new stop timings and absent energy/costs remain unknown.

For the optional advanced comparison, open **Energy & range**, enter the necessary assumptions and enable timing/driving limits. Configure the trip timetable, choose any applicable hotel quote in **Compare plans**, then **Keep this plan**. Change the selected road or stays/timing and retain another option. Ordinary edits preserve retained alternatives and invalidate the previous comparison. Removing/clearing options, reloading or source expiry prevents reuse of stale recommendations. Captures, up to 24 fresh source quote tickets across different stay dates, selectors and comparison results remain in session memory; saving a road continues to exclude supplier rates and private tickets.

Hotel selection requires an explicitly requested production supplier response for the exact property coordinates, dates, adult/child/room party, child ages and nationality. Address-only contacts retain unknown prices until a verified supplier point is available. An incomplete quote can be selected, but cannot become zero or establish a cheapest result. Calling a property or applying a plan does not reserve a room. Entered additional stop costs must exclude the separately selected hotel rate to avoid double counting.

**Compare** is deliberate. The optional **Request toll estimates** switch defaults off and may consume up to three paid provider units when enabled and configured. It sends each private selected road geometry and declared initial departure to the existing budget-gated toll adapter. Without a known departure no toll request occurs. Whole-polyline estimates at the initial departure do not verify later-day tariffs: itineraries with a stay retain an unknown toll-timing obligation, even when the initial estimate is known. Without the optional expense ledger, parking and meals remain outside the quoted scope.

The single bounded search evaluates all candidates together using their independent timing models. Endpoints, source, party, vehicle, initial energy, ranking, departure/time zone, driving limits/counters and terminal inventory policy must agree. Energy purchases are counted once, independently from rest. Initial inventory is not charged again; unequal final inventory prevents a cross-inventory winner unless the traveller explicitly supplies its value. Missing essential times/windows, unknown money, infeasibility and exhausted search budgets withhold a recommendation. A dominated candidate can be absent from the global frontier without being infeasible.

Each candidate may also retain an explicitly selected government-reported fuel price for a finite liquid-fuel purchase at its exact stop. Quantity, duration, compatible grade and additional fees remain entered assumptions; the server owns the source-bound pump calculation. Fuel evidence is checked again around awaited toll work, and its effective deadline participates in comparison expiry. Missing or expired prices/fees remain unknown. Captured fuel tickets and selectors stay in session memory and never enter saved drafts. [Fuel calculation, sidecar and acceptance](FUEL-ENERGY.md).

**Apply** restores the captured stop metadata, road, timetable and energy inputs, never response-supplied context. Moving/changing a confirmed stay requires an explicit confirmation. Only an exact fresh session snapshot can retain current road status; persisted or expired snapshots remain historical and need road rechecking. Receiving navigation apps calculate their own roads/times and do not receive price guarantees.

## Ordinary road and stay comparison

The normal **Compare roads & stays** flow needs confirmed addresses and a fresh ordered road, not vehicle capacity or consumption. Keep up to three trip versions or use **Try other stays** to prepare alternatives for one planned night. Each version preserves its timetable, party, other stops, confirmed reservation notes and untouched energy draft. Apply is explicit; it restores the captured inputs and exact hotel selector without requesting a new supplier price.

Driving time/distance and selected whole-stay EUR quotes are separate facts. **Quoted stays** is only the sum of matching fresh supplier rates. A missing second stay remains unknown; fuel, charging, tolls, range, driving/rest and arrival feasibility remain unassessed. The optional expense ledger may contribute additional declared lower bounds for meals, parking and other payments. This mode has no full-cost winner, elapsed-time guarantee or booking authority. Missing timetable values remain missing.

Enabling the existing **Use timing & driving limits** switch selects the advanced comparison. Incomplete advanced inputs block that assessment rather than falling back silently. Basic and advanced captures cannot be retained or compared together; remove the retained versions before changing comparison modes. Deliberately applying an older version restores that version's captured mode and inputs.

The same endpoint accepts this exact alternative envelope:

```js
{
  mode: 'roads-stays',
  candidates: [{
    id: 'selected-plan-1',
    journey: {
      road: { quoteToken: 'opaque-road-ticket', routeId: 'selected-road-id' },
      context: { departureDate, schedule, party, stops }
    },
    stays: [{ stopId: 'stay-1', quote: null /* or the same opaque selector */ }],
    tolls: 'unknown'
  }]
}
```

No energy model, client room amount or paid toll request is accepted in this variant. Every ordered point, selected road ID, coherent leg/geometry and original source deadline is validated by the same private road binding used by energy assessment. Each candidate's schedule must match its own ordered stop IDs; common endpoints, routing source, party, departure date/time and clock zone must agree. Room prices are re-resolved from the existing private registry for exact hotel/offer/point/dates/party/ages/nationality and audited again after awaited work. Preparation retains the existing paced, atomic route batch and venue-bound obligation guards.

The basic response has one row per candidate and `mode:'roads-stays'`, `status:'incomplete'`, `energyStatus:'unknown'`, `recommendationScope:'selected-roads-and-stay-quotes-only'`. `cashCostCents`, `totalTripCostCents`, `elapsedSeconds` and winner IDs are null; `constraintsComplete`, `completeComparable` and `fullProductReady` are false. The client checks the exact road labels/metrics, schedule/party, selected hotel IDs, quote provenance and original lifetimes before displaying amounts. Responses omit precise points, geometry and private tickets. Basic comparisons invoke no toll, energy, hotel-search or booking adapter.

## HTTP contract

`POST /api/itinerary-comparison` accepts JSON only, no URL parameters, same-origin checks and API rate limits. Its combined body is capped at **64 KiB**; existing individual APIs retain **16 KiB**. Each of one to three candidates has exactly:

```js
{
  id: 'selected-plan-1',
  journey: { energy: /* existing energy request, exactly one route ID */,
             context: /* existing journey timing/stop context */ },
  stays: [{ stopId: 'stay-1', quote: null /* or opaque selector below */ }],
  tolls: 'unknown' // or 'request', deliberately chosen
}
```

Each stay has one selector in the same order as the journey stay stops. A known selector contains only `{quoteToken, hotelId, offerId, childAges, guestNationality}`. Hotel amounts, coordinates and booking authority cannot be supplied here: point/dates/party come from the bound stop, and prices come from the private source registry. Additional optional request `ranking` must match every candidate's declared ranking.

An optional `journey.energy.fuelPrices` sidecar contains `{stopId,offerId,fuelToken,stationId,fuel,compatible:true,extraCostCents}` rows. It binds existing purchase offers to their exact routed station and reported grade; each source-priced offer sends `costCents:null` and `unknownComponents:[]`. No authoritative client pump amount is accepted. The shared projection derives the subtotal once and carries unknown additional fees without relaxing the manual v1 contract.

Production hotel search returns an opaque `quoteToken` and `quoteExpiresAt` where normalized source evidence is valid. Rates live in a bounded 200-entry memory registry for at most ten minutes from their original provider timestamp. Cached responses never refresh that timestamp. Fresh details may establish previously missing coordinates but cannot change an existing property point or extend its rate lifetime. Process restart loses tokens. Invalid schemas reject; missing, unmatched, incomplete or expired evidence stays unknown.

The comparison response includes global frontier plans, per-candidate `candidateContexts` with stay/toll evidence and window statuses, `assessedAt` and the earliest effective `quoteExpiresAt`. Private tickets, coordinates and geometries are omitted. Source roads and selected rates are checked again after asynchronous supplier work. Cancellation stops subsequent requests; an in-flight supplier call may already have consumed a unit. Response output and search share the existing energy limits across all candidates.

`recommendationScope` is `selected-finite-itineraries-and-entered-constraints-only`; `pricingScope` is `selected-stay-quotes-energy-assumptions-and-declared-costs-with-toll-estimates`. `totalTripCostCents` remains null, `fullProductReady` false, `bookingVerification` `not-booked` and `arrivalWindowVerification` `not-provider-verified`. A complete comparable result may select a winner within these entered/quoted assumptions. It is not a complete payable trip bill, automatic corridor/stay discovery or guaranteed access/range/traffic/booking result.

## Additional trip expenses

Each candidate may also carry `expenses: {version:1,currency:"EUR",scope:"additional-trip-payments",mealsCents,parkingCents,otherCents}`. Values are null or exact nonnegative integer cents up to one billion. All candidates use the same ledger policy/presence, while amounts may differ. The editor is opt-in: blank leaves an obligation unknown and zero explicitly declares none. Declarations cover the whole party/trip in addition to selected energy, lodging, toll and existing stop costs; prepared alternatives carry them as shared assumptions requiring review.

Reserved expense obligations enter route costs before finite optimization. The ledger response uses `cashAccountingScope:"declared-trip-expenses-and-source-estimates"`, `payableQuote:false`, matching `candidateContexts[].expenses`, and per-plan `cashBreakdown` rows `{id,kind,stopId,offerId,cents,unknownComponents}`. Only selected purchase actions appear; the known sum and unknown IDs reconcile with the kernel. `estimatedTripCashCents` is the complete declared/source cash estimate when no modeled money remains unknown, otherwise null. Initial fuel/battery inventory and consumed energy are not charged again; terminal inventory value and time penalty are ranking inputs rather than cash receipts.

An exhaustive estimate can qualify as `within-estimated-costs` against an exact cash ceiling. Winners additionally require complete entered constraints and terminal comparability. This branch cannot erase unknown fuel fees, EV charging fees/arrival tariff, failed/expired stay prices or overnight toll timing. `totalTripCostCents` remains null. Legacy candidates without the sidecar keep the earlier partial-price contract; basic mode may show a known subtotal including expenses but never gains an energy total or feasibility winner. The client binds returned expense declarations and every breakdown obligation to the captured plan/source evidence before displaying a whole estimate or winner.

Captured identity includes amounts; compatibility compares the ledger policy rather than requiring equal expenses. Editing the main declarations invalidates results/pending work locally and leaves retained versions unchanged. Apply restores the captured declaration. Saved/offline history keeps only whitelisted user amounts, never source prices, tickets, totals or coverage authority. See [full flow and boundaries](TRIP-EXPENSES.md).

## Live acceptance still required

Validate commercial rate/display rights and production normalization with approved accounts. Government fuel reuse needs attribution/source-condition acceptance and actual pump-receipt validation, not a paid fuel credential. Check exact property/station entrances, fuel-grade compatibility, occupancy/mandatory fees, phone handoffs, reservation reconciliation, arrival windows and later-day toll semantics. Calibrate consumption and charging duration against actual trips/sessions, retain reachable backups, and test external navigation on real iOS/Android devices. Hosting, signing, privacy, load/rollback and provider budget gates remain in [Production](PRODUCTION.md) and [Hermes](HERMES-HANDOFF.md). Fixture evidence establishes the finite implementation contract, not these production claims.

Selected whole EV sessions may accompany each journey through the optional `energy.evSessions` sidecar. Exact private station/model/tariff/connector/SOC/quantity/duration identity and original expiry are preserved; all candidates use the same provider vehicle model. The service re-resolves evidence after awaited quote/toll work and retains unknown charging fees and arrival-tariff applicability. Client projection sends selectors rather than session prices, and retained plan lifetime includes `evExpiry`. See [EV purchase contract](EV-ENERGY.md).
