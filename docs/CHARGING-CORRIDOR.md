# Charging along a confirmed road

**Along this road** adds reported charging candidates to the precise trip planner. The traveller checks a road, selects this search mode and presses Find plugs. Opening the screen, selecting a route, changing filters or reconnecting makes no source request. Existing searches around departure, arrival and planned stops remain available.

Compact EN/FR cards and map pins show reported addresses, matching charging points, connector/power, original observations and approximate kilometres from departure. Compare detour opens a shortlist with an empty, focused itinerary-position selector. The traveller chooses a leg and explicitly compares roads before adding a stop. Adding invalidates the old road and requires rechecking. No insertion position, arrival reserve, motorway direction or legal entrance is inferred from map proximity.

## Source contract

`POST /api/charging-corridor` accepts exactly `{quoteToken,routeId}` as same-origin JSON. Client coordinates, geometry, source URLs and extra fields are rejected. The server checks the registered current provider road, its ordered waypoints and usable geometry before sampling. The shared spherical geometry is reused unchanged from fuel discovery, with existing geometry regressions retained.

Up to three 10 km source areas are sampled at one quarter, halfway and three quarters of geometric road length. Source starts are spaced at least one second apart across corridor operations, with at most two operations active. Calls are sequential and never retried. Cancellation/disconnection stops further probes, though an already shared provider query may finish inside its existing timeout. No additional road, hotel, toll or tariff request follows discovery automatically.

At most twelve stations within both the requested area and roughly 3 km of the road line are retained in approximate road order. Reported connector and power must match the same charging point. Repeated station/point identities are merged conservatively; conflicting static identities revoke the candidate. Dynamic observations stay independent of the static directory. Old, future, conflicting, unmatched or foreign-source occupancy stays unknown. Report freshness does not imply availability on arrival.

The response retains `searchMode: corridor`, `scope: sampled-road-areas`, `sortScope: route-progress`, `coverageComplete: false`, canonical source and route identities, `queryCount`, per-area progress/radius/status/fetch/count/truncation and original per-station/point source timestamps. `distanceAlongRouteMeters` and `distanceFromRouteMeters` are geometric estimates. They do not establish a drivable detour, usable entrance, range or charging duration.

Only fresh ready evidence can receive a private `stationToken` and public `stationExpiresAt`. Its lifetime is capped by the oldest source/station retrieval and the original road preview, including that road's source timestamp. Detour tickets bind the original road token and selected route. EV session estimates retain the existing account, vehicle, freshness and retention gates; no ticket is forwarded upstream. Partial or stale discovery is display-only. Existing nearby-station registration keeps its previous contract.

## Interface and release limits

Road/place/stop/vehicle edits, changed search location, pending filter changes, Cancel and offline transition abort owned work. Late responses cannot restore it. Real source/ticket expiry clears transient station cards, pins, comparison and tariff controls while leaving explicit retry available. Road expiry disables corridor search until rechecked. Reconnection restores eligible controls without querying. The v54 offline shell includes UI modules; source rows, occupancy, prices and tickets are excluded from saved/offline trips.

Three areas leave substantial gaps on long journeys. Feed truncation is separate from that sparse coverage. The list does not establish the cheapest whole trip or promise usable power, vehicle compatibility, opening/access, queues, range, arrival tariffs or a payable bill. Google Maps/Waze remain the driving handoff; Organic Maps provides the basic installed-app alternative through ordered per-leg links.

The feature reuses the existing [ODRÉ reported IRVE directory](https://odre.opendatasoft.com/explore/dataset/bornes-irve/) and [national access-point charging feed](https://transport.data.gouv.fr/datasets/beta-bases-nationales-des-points-de-recharge-pour-vehicules-electriques-en-france-irve), without a new dependency, paid account or SDK. Dataset/display/attribution/privacy acceptance, approved production routing, physical entrances and phone handoff remain release gates.

## Verification

Service/HTTP tests cover strict request and road scope before calls, sparse areas, source echo/provenance, proximity/order, same-point connectors/power, static and dynamic identity conflicts, pacing/concurrency/cancellation, original source/road expiry, private registration, actual detour math and EV-ticket refusal after expiry. Fuel geometry and ordinary nearby charging regressions remain protected.

The served Chromium scenario covers explicit search, local filters, selected insertion, real fixture routing, Add/recheck, ordered map pointers and Google/Organic Maps handoffs, safe save, true server-observed cancellation, partial/stale evidence, actual elapsed-time source/ticket/road expiry, EN/FR 320/390/1440 px touch layouts and Milo/reduced motion. External tiles/photos are deliberately blocked in these TEST ONLY fixtures; no GPS, paid account, installed map launch or physical phone is claimed.

Final counts, screenshots and the bounded public-source check are recorded in [DELIVERY.md](DELIVERY.md).
