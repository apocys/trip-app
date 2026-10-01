# Reported fuel prices in finite energy plans

A traveller can deliberately attach a fresh government-reported pump price to a listed purchase at the exact selected station stop. Quantity, purchase duration, consumption and vehicle compatibility remain entered assumptions. The server derives the pump subtotal from its private source evidence; it does not accept a copied price as authoritative. This works in the finite energy, joint journey and selected itinerary comparisons. Manual price entry remains available.

Search a grade around a selected point, choose the reported station, add its exact point as a planned break and recheck the road. In **Energy & range**, select reported pricing for that purchase, confirm compatibility and enter the quantity, duration and additional charges. Enter zero only when no additional charges apply; a blank charge means unknown. Compare explicitly. Adding a station or selecting its price does not buy fuel, reserve stock or start navigation.

## Strict source sidecar

The existing energy request may include an optional `fuelPrices` array of one to 32 distinct stop/offer selections. Each row has exactly:

```js
{
  stopId: 'fuel-stop-1',
  offerId: 'purchase-1',
  fuelToken: /* opaque current /api/fuel ticket */,
  stationId: /* ticket-owned station ID */,
  fuel: 'E10',
  compatible: true,
  extraCostCents: null // unknown; 0 explicitly means no additional charges
}
```

It selects an existing finite offer; it cannot introduce a route point or purchase. The offer still declares `purchaseMilliUnits`, `fromMilliUnits` and `durationSeconds`, but must send `costCents:null` and `unknownComponents:[]`. The server owns the reported-price calculation and any missing-fee obligation. No client pump price, timestamp, source URL or supplier payload belongs in the sidecar. The additional cost is a nonnegative integer cent amount or null.

`/api/energy-trip` accepts this field directly. `/api/journey-trip` accepts it inside `energy`; `/api/itinerary-comparison` accepts it inside each candidate's `journey.energy`. All use the same guarded source projection. Omitting the field retains the existing manual v1 contract.

The private fuel ticket binds the station ID, exact coordinates and exact grade. The stored road separately binds the human stop label and coordinates; a literal provider address spelling is not required to identify the same map point. Supported grades are `E10`, `SP95`, `SP98`, `E85` and `Gazole`; `Gazole` requires diesel and the others require petrol. GPLc and EV tariffs are outside this bridge. `compatible:true` records the traveller's explicit assertion; it does not verify a vehicle's manufacturer-approved grade or ethanol tolerance. A matching propulsion kind alone is insufficient evidence of compatibility. Additional charges and the derived purchase cost must each fit the supported 0–1,000,000,000 cent bound.

## Calculation and expiry

Liquid-fuel quantities are integer millilitres, and reported unit prices are integer milli-EUR per litre. The pump subtotal in cents is:

```text
roundHalfUp(purchaseMilliUnits × priceMilliEurosPerLitre / 10000)
```

The server uses integer `BigInt` arithmetic. For example, 50 L at 1.599 €/L gives 7,995 cents. It adds the entered additional charges once. A missing extra charge or invalid/expired source leaves the transaction incomplete, preserves unknown obligations and prevents a scoped cheapest winner. Purchases are cash outlays; starting inventory and consumed energy are not charged again. Receipt rounding, actual dispensed volume, discounts and payment conditions are not verified by this estimate.

Evidence expires at the earliest private ticket deadline, retrieval timestamp plus ten minutes, or station price observation plus 24 hours. Future/unknown observations, reported shortage and unavailable or unmatched evidence cannot establish a known price. Reusing cached data does not renew its original timestamps. The server rechecks evidence around awaited comparison work; a later expiry cannot leave an authoritative old cash amount in a completed result.

Energy/journey response metadata exposes sanitized `fuelPrices` rows with `status:'estimated'|'unknown'`, `pumpCostCents`, entered `extraCostCents`, `costCents`, `unknownComponents`, source and original timestamps. An estimated pump component with `unknownComponents:['extra-cost']` is still an incomplete transaction. `fuelPriceExpiresAt` and effective `quoteExpiresAt` bound reuse. Selected itinerary responses carry these rows per `candidateContexts` and the earliest fuel deadline at top level. `compatibility:'user-confirmed'`, `pricing:'reported-pump-estimate'` and `payableQuote:false` prevent these estimates being presented as receipts. Expiry after an awaited call is reprojected as unknown; expiry during final assessment rejects the stale result rather than exposing a winner.

Refresh is deliberate. A new search must not silently attach another station, grade or point to an existing purchase. Changing the point or stop kind invalidates the selected price. Reordering an unchanged stop retains its price identity but requires explicit road rechecking. Tickets, source selectors, prices and results remain session-only and are excluded from saved drafts and offline API caching. Saved historical drafts need fresh road and fuel lookups. Applying a fresh retained session plan restores its captured source selection until its original deadline, even after clearing current assumptions.

## Acceptance before public use

The government describes its fuel information as free open data under the Open Licence. Commercial reuse is permitted under the licence's conditions, including attribution and the reused information's update date, without implying official endorsement. Retain visible source and observation/retrieval dates and review the actual dataset/API conditions used by this deployment. No paid fuel credential is required for this bridge or its deterministic fixtures. [Government source](https://www.prix-carburants.gouv.fr/rubrique/opendata/), [Open Licence 2.0](https://www.data.gouv.fr/pages/legal/licences/etalab-2.0).

On the selected pilot corridor, verify source attribution, original observation history, grade/vehicle compatibility, shortages, entrance/access, opening hours and actual pump receipts. Test price changes before arrival, missing extra fees, expiry during a toll await, wrong station/grade/point, explicit refresh and saved-history reopening. The official feed publishes opening/service and shortage information, but this price bridge does not establish an open, legally reachable or stocked pump. A bounded near-point lookup is not complete corridor coverage. [Official data description](https://www.prix-carburants.gouv.fr/rubrique/opendata/).

This is a reported-price estimate for explicitly supplied purchases on selected roads. It does not automatically find fuel stops, predict arrival prices, prove physical range, supply EV session tariffs or establish a complete payable bill. Whole-trip totals remain null. Hotel/parking/meals/toll uncertainties retain their existing scopes. Google Maps/Waze and basic Organic Maps per-leg handoffs are unchanged; receiving apps calculate their own roads and times.
