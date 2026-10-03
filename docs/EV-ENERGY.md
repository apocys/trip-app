# Selected EV sessions in finite energy plans

A deliberately selected charging-session estimate can now be attached to a purchase at the exact planned station. The price remains a whole modeled session, never a universal €/kWh rate. Battery capacity, starting inventory, consumption, connector compatibility and tariff eligibility remain explicit traveler assumptions. Unknown charging fees and arrival-time tariff applicability always prevent a complete source-session winner with the current adapter. [Modeled-clock qualification](EV-SESSION-CLOCK.md) also withdraws a session’s amount from joint plans whose actual charging start does not match the requested local minute.

Discover charging around a selected place, add the reported station as a planned break and explicitly recheck the road. Open session pricing, choose the connected vehicle model, target battery and local charging start time, then explicitly request estimates. With a reviewed first-session EV trip, **Use trip arrival** can derive the exact starting battery and dated clock from the original private road before that separate price request. [Forecast scope and lifecycle](EV-ARRIVAL-PREVIEW.md). In **Energy & range**, choose that session for a purchase, enter matching whole-session quantity, starting energy and duration, declare battery capacity, confirm compatibility/eligibility and enter additional charges. Zero means explicitly no additional declared charge; it cannot remove the adapter's incomplete fees. This neither reserves a charger nor starts charging or navigation.

## Retention and source identity

Session display without retained planning remains available under the existing commercial/mapping/catalog/budget gates. Private planning tickets require both `TRIP_CHARGEPRICE_CACHE_APPROVED=true` and the configured provider's cache approval. This is the operator's attestation of a contractual storage exception, not permission granted by the app. Default terms prohibit server-side and price caching without authorization. [Provider terms](https://chargeprice.github.io/chargeprice-api-docs/terms.html).

A ready response may add `sessionToken`, `sessionExpiresAt`, `sessionPoint:{label,coordinates}` and `sessionVehicleLabel`. These fields identify only the original selected evidence; they do not verify the station entrance or battery capacity. The server retains at most 100 immutable session tickets in memory and the browser collects at most 24 tickets with 40 variants each. Original observation plus ten minutes, discovery freshness/deadline and registration deadline bound reuse. A cached response never receives a new observation lifetime. Saved/offline route drafts exclude prices, source selections and tickets.

Before a paid session request, the server requires a fresh discovered point and an approved vehicle catalog choice. Trusted discovery coordinates must exactly match the provider's licensed station mapping before budget reservation or network access. Discovery/catalog are rechecked after awaited work. Unknown or changed points cannot be priced by guessing a network/operator name. No paid call runs on station insertion, source selection, local edits or itinerary assessment.

## Strict source sidecar

The existing energy request can include one to 32 exact distinct selectors:

```js
{
  evSessions: [{
    stopId: 'charging-break',
    offerId: 'purchase-1',
    sessionToken: /* original opaque session ticket */,
    tariffId: /* provider tariff UUID */,
    plug: 'ccs',
    powerKw: 150,
    vehicleId: /* approved provider vehicle UUID */,
    compatible: true,
    eligible: true,
    extraCostCents: null // unknown; 0 declares no additional charge
  }]
}
```

Each selector binds an existing EV offer at the stored road's exact station point. That offer must send `costCents:null` and `unknownComponents:[]`; source price, observation, capacity certification and supplier payload fields are forbidden. All selected sessions use one vehicle model, including across retained itinerary candidates. Compatibility/eligibility booleans record assertions, not manufacturer or membership verification.

The offer must preserve the provider's complete modeled purchase and duration. Exact kWh→Wh and minute→second conversion accepts representable integers, with no interpolation, scaling or rounding. The browser currently accepts whole-minute durations. Declared capacity × starting SOC must exactly equal `fromMilliUnits`; capacity × SOC change must exactly equal the whole modeled purchase. Models whose grid energy differs from stored battery energy cannot be projected by inventing a loss factor. Capacity remains user-declared because the current imported catalog contains only model ID/label. [Whole-session API and model inputs](https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/).

The optional field works directly on `/api/energy-trip`, inside `energy` on `/api/journey-trip`, and inside each candidate's `journey.energy` on `/api/itinerary-comparison`. The existing manual and reported-fuel contracts remain compatible.

## Estimates and uncertainty

The server resolves the original ticket, exact vehicle/tariff/connector/power and station point; clients cannot set the source price. Session cents plus declared extra cents are counted once. Initial inventory and consumed energy are not charged again. `charging-fees` and `arrival-tariff` remain unknown obligations even when extras are zero; blank extras add another unknown. Monthly fees/minimum spend and blocking-fee metadata remain visible source context rather than silently allocated invoice amounts. A quoted local start minute is a modeling input, not evidence that this trip will arrive then or that the tariff still applies.

Responses expose sanitized `evSessions` rows with modeled subtotal, exact units, source/model/SOC/clock and original deadline, plus `evSessionExpiresAt` and an effective minimum `quoteExpiresAt`. `feesComplete:false`, `arrivalTariffVerified:false`, `availability:'unconfirmed'` and `payableQuote:false` preserve the boundaries. Private tokens and coordinates do not appear in assessment responses. Expired/unmatched evidence becomes unknown; expiry crossing the final search rejects stale output. Joint/retained comparisons re-resolve after awaited hotel/toll work. Unknown obligations and existing finite-search bounds continue to withhold recommendations.

Selecting a new source clears both confirmations and extra charges. Refresh cannot silently retarget an earlier selection. Point/kind/units, capacity, quantity, starting energy and duration changes invalidate mismatched assumptions. Clear cancels dependent results; applying a fresh retained session restores its captured source until the original deadline. A saved historical route requires fresh discovery, road and session queries.

## Remaining acceptance

This implementation is verified with explicitly labeled local provider-shaped fixtures; it has no entitled live account evidence. Hermes must confirm commercial application/display and retention rights, licensed station/vehicle mappings, real quotes against a pilot corridor, energy-loss/capacity semantics, eligible memberships, final fees/receipts and arrival-time tariff changes. Verify physical access, power limits, queue/occupancy, backup reachability, actual charge duration and return from receiving navigation apps on supported phones. No room/charger is booked and no production service has been deployed.
