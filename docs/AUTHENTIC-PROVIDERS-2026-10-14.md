# Authentic provider pilot — 14 October 2026

## Result and scope

A real local app session exercised public providers through normal UI controls. No supplier fixture, copied search result, synthetic price, browser state injection or direct API bypass supplied the live results. The observation wrapper delegated each outbound request unchanged and recorded response hashes privately. This is development acceptance for public sources, **not production or complete-trip acceptance**. Commercial credentials were absent from the inspected app configuration; no paid supplier was activated.

| Capability | Actual observed result | Remaining limit |
| --- | --- | --- |
| IGN address lookup | Two HTTP 200 responses; user selected exact returned pool and destination street | Destination has no confirmed house number/entrance |
| OSRM road routing | HTTP 200; app displayed two road alternatives | Shared reference service, estimated driving only; no traffic or production SLA |
| OSM/Overpass motorway search | HTTP 200; seven area options around the requested break point | Limited geographic sample; legal carriageway access and actual detour unverified |
| Vegetarian fit | Source-reported nearby food tags explain the first suggestion | Nearby is not accessible; menu, opening at arrival and stock unconfirmed; not Google-ranked |
| Government diesel feed | HTTP 200; app displayed dated prices, map markers and older/inconsistent timestamp warnings | Reported pump prices, not guaranteed travel-day prices; no demonstrated cheapest reachable complete trip |
| TollGuru tolls | App displayed “Provider not connected” and “Price unknown” | No authentic quote or complete cost comparison |
| Google venue view | Actual motorway food button opened its exact name/address and the unconnected state | No authentic Google stars, review count, SDK request, credential acceptance or rating-ranked winner |
| Save | App saved the road as a deliberately partial plan | No selected rest/lunch/refill stops; not departure-ready |

The real itinerary, full addresses, response bodies, timestamps, screenshot files and hashes remain in ignored private `work/authentic-provider-20261014/private/`. They are not published to GitHub. The test used a provisional party of three adults with vegetarian preference; only three vegetarian diners, not the complete party composition, were confirmed. Starting tank level and vehicle consumption remain unconfirmed. The early break and the later lunch window must be resolved separately.

## Implemented provider connection

Motorway results now reuse the existing explicit Google details adapter. An area's original OSM identity uses `motorway-osm`; food uses its own `restaurant-osm` identity. The source must supply the address. Missing addresses retain external search; coordinates, locality or a neighboring area's address cannot invent an exact match. Duplicate conflicting identities fail closed.

The current source record, route, preferences and expiry are checked before opening and after an awaited response. Clearing the motorway search closes or cancels its Google view. The server still independently requires a privately reviewed exact mapping, restricted browser key, explicit approvals and durable view-admission budget. No provider is enabled by this change.

Google content remains in the attributed provider component, separate from optimization, local favourites and stored trips. **This does not implement inline Google stars or “best Google-rated” recommendations.** See [identity and activation details](GOOGLE-VENUE-DETAILS.md).

## Small pilot activation for Hermes

Start with the France diesel day-trip scope. Use existing integrations; defer hotel and EV tariff accounts until those journeys are tested. No new subscription or price estimate is implied below.

1. Choose the owned HTTPS staging origin and approved app origin. Use the existing managed recipe. Keep all commercial features off and limits at zero until the relevant account and rights review are complete. The app does not automatically load `.env`; inject private variables through the existing deployment or an explicit Node environment-file launch.
2. For production routing, configure the existing **TomTom** adapter (`TRIP_ROUTING_PROVIDER=tomtom`, `TRIP_TOMTOM_KEY`, `TRIP_TOMTOM_ROUTING_ENABLED`) or an owned licensed OSRM endpoint. The public reference router used in this pilot is not a production substitute.
3. For tolls, provide **TollGuru** (`TRIP_TOLLGURU_KEY`, `TRIP_TOLLS_ENABLED`) and positive daily/monthly attempt limits. Verify supported vehicle class, departure, route, currency and payment method against the actual returned quote. Diesel alone does not determine the toll class. See [provider contracts](PROVIDERS.md).
4. For Google, supply the restricted public browser key, exact independently reviewed venue mappings and separate durable admissions described in [Google venue details](GOOGLE-VENUE-DETAILS.md). Start with a handful of verified pilot venues. Missing OSM addresses require better independent source evidence, not looser matching. Set account-level quotas and approved referrers/APIs; app admissions and billing alerts do not cap every SDK charge.
5. For production motorway/food discovery, `TRIP_RESTAURANT_ENDPOINT` must support the adapter's **Overpass protocol**, with approved capacity/reuse and persistent restaurant limits. An arbitrary Google Places/Foursquare credential does not implement this protocol. Set `TRIP_RESTAURANT_SOURCE_APPROVED`, `TRIP_RESTAURANTS_ENABLED` and `TRIP_MOTORWAY_AREAS_ENABLED` deliberately. Do not point production at the shared public pilot service or invent an authentication header the adapter cannot send.
6. Use [deployment/.env.example](../deployment/.env.example) for exact variables and [production guidance](PRODUCTION.md) for private ledger initialization. Run as the app UID, preserve existing counters, never reset spent admissions on restart/rollback. Keep mapping/ledger files outside all static roots with the documented permissions. Set conservative positive pilot limits only after owner-approved spend bounds are known.
7. Run `node scripts/provider-preflight.mjs` with the actual private configuration. Its success is **configuration-only**: it does not certify mapping contents, real identity, SDK/referrer/CORS support, upstream health or a payable quote. Then use the actual app to request one route, one toll quote and each reviewed venue. Capture identity, source time, provider response, missing/error states and counter changes; repeat offline, quota denial and expiry.
8. Run the full release gate on the final configured candidate, then signed Z Fold acceptance against that HTTPS origin. Genuine Google SDK use inside the opaque component must be proven before enabling it for beta users. Keep the adapter disabled if the approved key/SDK cannot operate within that boundary.

No key values belong in chat, source, screenshots, browser logs or public receipts. Hermes needs the private config location and account owner, not a pasted secret in this document.

## Ordered remaining issues

1. **P0 — Authentic commercial acceptance:** actual TollGuru quote and Google venue rating/review-count/attribution from restricted accounts are still missing. This blocks the requested complete real-provider experience.
2. **P0 — Production source readiness:** approved route and Overpass-compatible discovery, owned HTTPS, durable spend controls and current signed-device proof remain required. Development HTTP 200 responses do not close these gates.
3. **P1 — Recommendation evidence:** obtain permitted quality evidence before ranking by rating. Current recommendation uses reported dietary fit/preferences and proximity. Do not call it “best rated.”
4. **P1 — Carriageway and timing:** verify a drivable entrance in the travel direction before suggesting a stop as feasible. Keep the 2–3-hour pause separate from a lunch window unless actual timing supports combining them. The app correctly withheld comparison until an explicit entrance/direction check; this pilot did not falsely acknowledge it.
5. **P1 — Discovery screen clarity:** Fuel opens a broad Explore surface containing charging and manually curated directory cards too. Scope visible content to the chosen task; keep live route candidates distinct from unrelated pilot listings. Recheck operator links per exact venue; generic brand links can lead to a different motorway area.
6. **P1 — Map context:** after fuel exploration, returning to motorway candidates can retain the fuel-area map. Coordinate the search context and displayed markers without silently selecting a stop.
7. **P1 — Starting energy and budget:** obtain actual tank/capacity/consumption, qualify reachable refills and final detours, and retain unknown toll/meal amounts. A dated cheap station is not a complete budget recommendation.
8. **P1 — Signed phone and travellers:** repeat actual provider errors, Google details, keyboard, fold, GPS and Maps handoff, then uncoached next-action comprehension. Screenshots and automated tests cannot award a 9/10 usability score.

## Verification

Runtime `2381876948d2e8a9fea9fe1e7e9717a07655b9cf`: 3,141 Node tests pass; both JavaScript/worker typechecks pass; syntax/JSON/source-hygiene checks pass for 575 files. Independent code review found no concrete defect in the identity/lifecycle change. Actual app clicks also exercised the new motorway food Google action with the genuine disabled provider state.

The added served-browser lane uses TEST ONLY OSM transport plus an intercepted Google SDK to verify exact source identity, actual document click wiring, private mappings and stale mounted/pending cancellation. It is deliberately separate from the genuine public-source pilot. All 19 Google venue browser groups pass, including the two new motorway groups; zero browser errors, stable source hashes and 22 synthetic screenshots. Build matches all 263 runtime files; six changed browser assets match the actual live server. [Sanitized verification](assets/authentic-provider-2026-10-14/verification.json) and [TEST ONLY browser report](assets/authentic-provider-2026-10-14/google-venues-regression.json) record the boundaries. The previous 46-suite receipt belongs to the previous runtime and does not certify this candidate. No production deployment, genuine Google SDK acceptance or current signed-phone pass is claimed.
