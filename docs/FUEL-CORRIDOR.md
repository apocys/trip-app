# Fuel along a confirmed road

Miloroute now offers **Along this road** in the fuel search selector. It uses reported French pump prices around a few areas on the selected provider road. The existing address/pin searches remain available. Opening the screen, selecting a road, changing a grade or reconnecting does not start a lookup.

The traveller checks the road, selects Along this road and a fuel grade, then presses Check prices. Compact EN/FR cards show the reported price, observation time and approximate kilometres from departure; the map shows sourced station pins. Old reports and shortages remain visible. A current eligible station offers Compare detour, which opens the existing comparison and requires an explicit itinerary insertion position. Only a separate Compare action requests roads; adding the evaluated stop invalidates the old road and requires rechecking. No insertion position, motorway direction or legal entrance is inferred from geometric proximity.

## Request and evidence contract

`POST /api/fuel-corridor` accepts exactly `{quoteToken,routeId,fuel}` as same-origin JSON. Coordinates, geometry, source URLs and extra fields are refused. The server retrieves the registered road, confirms source/request/ordered waypoints/geometry and freshness, and repeats freshness checks after each upstream response.

The server samples at one quarter, halfway and three quarters of geometric road length, deduplicating coincident areas. It makes at most three sequential calls to the existing government feed, each within 10 km; there are no retries or extra road/toll/hotel/EV calls. At most two corridor operations run concurrently. Disconnect/cancellation prevents subsequent probes; a previously shared upstream lookup may finish within its existing timeout.

Only named, same-grade, source-backed station points within both their requested area and roughly 3 km of the road line are retained. Spherical geometry handles bends and longitude wrapping; ambiguous/degenerate roads are refused. Duplicate station IDs are coalesced conservatively; conflicting identities/prices are removed. At most twenty cards are sorted by approximate progress along the road, with the earliest matching occurrence used for a repeated road segment. This ordering does not calculate time, reachable range, correct carriageway or a road detour.

The response has `searchMode: corridor`, `scope: sampled-road-areas`, `sortScope: route-progress`, `coverageComplete: false`, `routeId`, `fuel`, `reportedPricesOnly: true`, canonical `sourceUrl`, `queryCount`, `sampledAreas`, `stations`, conservative `fetchedAt` and tri-state `truncated`. Each area retains its progress, radius, status, retrieval time, total matches and truncation. Each station retains its original retrieval/observation timestamps, plus approximate `distanceAlongRouteMeters` and `distanceFromRouteMeters`.

A fresh ready result can issue a private `fuelToken` and `eligibleStationIds` for existing detour and exact purchase-price flows. Corridor detour tickets bind the road token and selected route; the existing single-coordinate registrar keeps its exact-point contract. Ticket lifetime cannot exceed the road or original fuel evidence. Partial/stale results are display-only. GPLc discovery is available; the petrol/diesel purchase registry does not establish GPL vehicle compatibility.

The interface cancels and clears results on road/point/stop/grade/vehicle/context changes, explicit Cancel or connectivity loss. Fuel ticket/retrieval/observation expiry clears comparison actions with a short refresh message while preserving the road. A road expiry prevents a new corridor search until rechecked. Late responses cannot restore a changed route's results. The v53 offline shell caches UI code; provider rows, price tickets and API responses are excluded from saved/offline trips.

## Coverage and release limits

Three 10 km areas leave gaps, especially on long trips. A complete response from all three areas is still incomplete road coverage. Feed truncation and unavailable areas are separate from those gaps. The list does not recommend the cheapest whole trip or promise stock, opening, entrance access, fuel compatibility, arrival price or range. Existing explicit detour comparisons assess selected reported station vicinities, with toll changes and whole-trip costs still unknown.

This feature uses the existing [government reported-price source](https://www.prix-carburants.gouv.fr/rubrique/opendata/), without a new paid account, dependency or SDK. Operator attribution/reuse/privacy review and actual pump/entrance receipt acceptance remain release gates. Production routing still requires the configured approved service; public reference routing remains development-only. Driving continues through Google Maps/Waze or the basic installed Organic Maps alternative.

## Verification

Service/HTTP tests exercise source-ticket validation before calls, unequal/bent/dense geometry, wrapping and loops, sample echo/radius, three-call and concurrency limits, cancellation, road/source expiry, sparse coverage/truncation, off-road rejection, conflicting identities, route-bound ticket and successful detour integration. The served Chromium scenario exercises explicit search, map/card matching, selected insertion, actual fixture routing, stop addition/recheck, ordered navigation export, saved-data exclusion, partial/stale display, late cancellation and real timed source expiry.

Fixtures use conspicuous TEST ONLY station labels, no paid calls or device GPS, and intentionally block external map tiles/photos to isolate the product UI. Native phone/map-app launch and production hosting are separate acceptance steps. Final counts, screenshots and any live source check are recorded in [DELIVERY.md](DELIVERY.md).
