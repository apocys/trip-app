# Compare selected trip plans

The precise planner can compare up to three explicitly retained itineraries. Each retains its own source road, ordered stays/breaks, timetable, arrival windows, entered energy choices and destination inventory policy. Google Maps/Waze handle driving; Organic Maps remains an installed-app handoff for each ordered leg.

Open **Energy & range**, enter the necessary assumptions and enable timing/driving limits. Configure the trip timetable, choose any applicable hotel quote in **Compare plans**, then **Keep this plan**. Change the selected road or stays/timing and retain another option. Ordinary edits preserve retained alternatives and invalidate the previous comparison. Removing/clearing options, reloading or source expiry prevents reuse of stale recommendations. Captures, up to 24 fresh source quote tickets across different stay dates, selectors and comparison results remain in session memory; saving a road continues to exclude supplier rates and private tickets.

Hotel selection requires an explicitly requested production supplier response for the exact property coordinates, dates, adult/child/room party, child ages and nationality. Address-only contacts retain unknown prices until a verified supplier point is available. An incomplete quote can be selected, but cannot become zero or establish a cheapest result. Calling a property or applying a plan does not reserve a room. Entered additional stop costs must exclude the separately selected hotel rate to avoid double counting.

**Compare** is deliberate. The optional **Request toll estimates** switch defaults off and may consume up to three paid provider units when enabled and configured. It sends each private selected road geometry and declared initial departure to the existing budget-gated toll adapter. Without a known departure no toll request occurs. Whole-polyline estimates at the initial departure do not verify later-day tariffs: itineraries with a stay retain an unknown toll-timing obligation, even when the initial estimate is known. Parking and meals remain outside the quoted scope.

The single bounded search evaluates all candidates together using their independent timing models. Endpoints, source, party, vehicle, initial energy, ranking, departure/time zone, driving limits/counters and terminal inventory policy must agree. Energy purchases are counted once, independently from rest. Initial inventory is not charged again; unequal final inventory prevents a cross-inventory winner unless the traveller explicitly supplies its value. Missing essential times/windows, unknown money, infeasibility and exhausted search budgets withhold a recommendation. A dominated candidate can be absent from the global frontier without being infeasible.

Each candidate may also retain an explicitly selected government-reported fuel price for a finite liquid-fuel purchase at its exact stop. Quantity, duration, compatible grade and additional fees remain entered assumptions; the server owns the source-bound pump calculation. Fuel evidence is checked again around awaited toll work, and its effective deadline participates in comparison expiry. Missing or expired prices/fees remain unknown. Captured fuel tickets and selectors stay in session memory and never enter saved drafts. [Fuel calculation, sidecar and acceptance](FUEL-ENERGY.md).

**Apply** restores the captured stop metadata, road, timetable and energy inputs, never response-supplied context. Moving/changing a confirmed stay requires an explicit confirmation. Only an exact fresh session snapshot can retain current road status; persisted or expired snapshots remain historical and need road rechecking. Receiving navigation apps calculate their own roads/times and do not receive price guarantees.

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

## Live acceptance still required

Validate commercial rate/display rights and production normalization with approved accounts. Government fuel reuse needs attribution/source-condition acceptance and actual pump-receipt validation, not a paid fuel credential. Check exact property/station entrances, fuel-grade compatibility, occupancy/mandatory fees, phone handoffs, reservation reconciliation, arrival windows and later-day toll semantics. Calibrate consumption and charging duration against actual trips/sessions, retain reachable backups, and test external navigation on real iOS/Android devices. Hosting, signing, privacy, load/rollback and provider budget gates remain in [Production](PRODUCTION.md) and [Hermes](HERMES-HANDOFF.md). Fixture evidence establishes the finite implementation contract, not these production claims.

Selected whole EV sessions may accompany each journey through the optional `energy.evSessions` sidecar. Exact private station/model/tariff/connector/SOC/quantity/duration identity and original expiry are preserved; all candidates use the same provider vehicle model. The service re-resolves evidence after awaited quote/toll work and retains unknown charging fees and arrival-tariff applicability. Client projection sends selectors rather than session prices, and retained plan lifetime includes `evExpiry`. See [EV purchase contract](EV-ENERGY.md).
