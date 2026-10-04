# Food near a selected trip point

The planner offers a deliberate restaurant search near the start, destination or an existing ordered stop. A qualifying lunch/dinner pause can open the same search. This is nearby place discovery, not verification that a restaurant is on the correct motorway carriageway, open at arrival or suitable for a dietary requirement.

The response includes up to twelve named restaurant, fast-food and café listings with their independent OpenStreetMap identity, mapped location, reported address, cuisine, raw hours and contact links when supplied. Several choices remain selectable; Google review links open an external name/location search. No Google rating or Place ID is inferred. A mapped node or geometry centre is clearly distinguished from a verified entrance. Missing contact information remains missing.

Choose **Review & compare detour** to prepare the existing break shortlist, review the exact point and legal access/direction, compare fresh roads at an explicit insertion position, then separately Add. The comparison recommends least added driving within that bounded shortlist. Food availability, cost and whole-party dietary suitability remain unknown; no complete-trip recommendation is inferred. The existing eight-stop limit applies. Adding invalidates the previous route and requires a new road check.

## Source boundary

`POST /api/restaurants/search` accepts exactly `{quoteToken,routeId,at,index,radiusMeters}`. `at` is origin/destination/waypoint; index is zero for endpoints and an existing waypoint index otherwise; radius is 500, 1000 or 2000 metres. Coordinates and arbitrary query text are never accepted from this endpoint. The server resolves a private stored road request, rechecks ordered route geometry/legs and source freshness before and after the source request, and binds the reply to that same selected point and road. JSON, same-origin and global API limits are enforced.

A fixed Overpass query retrieves at most eighty elements and returns at most twelve in-radius named listings sorted by straight-line distance. There is no claim of complete coverage or global best food option. `out body center` preserves node coordinates; way/relation centres remain explicitly unverified. [Overpass QL documentation](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL).

Only deliberate searches contact the source. One process-wide lane allows one upstream request at a time with a minimum two-second interval measured from actual dispatch. Same searches deduplicate; other simultaneous searches return busy rather than queue. The original timestamps survive the bounded fifty-entry, fifteen-minute ephemeral cache. No retries, failover or stale fallback. Timeout is seven seconds; each accepted response is capped at 128 KiB. Daily UTC process-local limits remain forty attempts and five million conservatively reserved response bytes. Production additionally requires [persistent single-host restaurant quotas](RESTAURANT-BUDGET.md), with a daily ceiling of thirty-eight attempts and an operator monthly cap across restart/local processes. Distributed enforcement and monitoring remain open. Client cancellation suppresses late publication; an already shared upstream request may finish within its timeout and stays counted.

Development defaults to the public `overpass-api.de` instance. It is a limited prototype source, not a production SLA. [Operator resource guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html). Production defaults disabled and rejects known shared public endpoints. Configure an approved owned/commercial HTTPS endpoint with `TRIP_RESTAURANTS_ENABLED=true`, `TRIP_RESTAURANT_SOURCE_APPROVED=true` and `TRIP_RESTAURANT_ENDPOINT`, plus positive `TRIP_RESTAURANTS_DAILY_LIMIT` / `TRIP_RESTAURANTS_MONTHLY_LIMIT` and the initialized private ledger. Endpoints with credentials, query/fragment, HTTP or private/IP-looking hosts are rejected. No paid accounts, source rights or hosting have been activated.

Every listing carries its original OpenStreetMap link and visible attribution. Review ODbL/privacy and commercial endpoint obligations for the hosted product. [OpenStreetMap copyright](https://www.openstreetmap.org/copyright). APIs/results are never added to the service worker offline shell cache. Search point, radius, food preferences, route order or freshness changes clear old results and map pins. Offline/page departure cancels client work. Historical/sample roads cannot authorize this search.

For trips without existing stops, [timed meal discovery](TIMED-MEAL-DISCOVERY.md) now derives a private source search area from validated provider step timing. It shares the same source lane and still requires access/detour review.

## Next stages

- Exact matched Google venue details through the reviewed permitted display path; separate hotel, restaurant and charger identities, no guessed stars. [Google policies](https://developers.google.com/maps/documentation/places/web-service/policies).
- Dated venue-zone opening, dietary/accessibility and whole-party meal-price evidence; compare timing again after an actual detour.
- Joint feasible meal/energy/rest proposals only with evidence that activities can overlap and legal access is valid.
- Easy and profile-driven Generate: one complete reviewable proposal plus alternatives, bounded spend/deadline, atomic Apply and explicit unknown obligations. Existing finite automatic comparisons are prerequisites, not a completed one-click experience.
- Approved hosted source, distributed quota enforcement/monitoring and signed physical-phone acceptance; single-host persistent quotas are implemented separately.

## Verification

Run `node --test tests/restaurants.test.mjs tests/restaurant-search.test.mjs` for source limits, exact scope, original clocks, unavailable/expired outcomes and unknown-claim guards. Run `scripts/restaurant-search-browser-check.mjs` using the existing Playwright runtime for served TEST ONLY source/road fixtures, actual selection, map/card actions and responsive EN/FR controls. Fixtures do not prove public source uptime, real opening/access, imported ratings, booking, GPS or production readiness.

Current evidence: [18 served restaurant groups plus regression reports](assets/restaurant-search-verification.json), [phone choices](assets/restaurants-phone-fr.png), [desktop finder](assets/restaurants-desktop-en.png), [visual verdict](assets/restaurant-search-visual-verdict.json). The single [actual public-source probe](assets/restaurant-public-source-probe.json) returned unavailable; reliable live source coverage is not established.
