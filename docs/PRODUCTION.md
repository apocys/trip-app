# Production delivery gates

The [physical Android map handoff](PHONE-NAVIGATION.md) now has real debug-phone Google Maps launch/preview/return and absent Organic Maps evidence. This advances the native boundary; final receiving labels, multipart itineraries, Waze/installed Organic Maps, signed origin and the rest of the device matrix remain open. No production or physical-driving acceptance is implied.


The optional [hard trip cash budget](TRIP-BUDGET.md) is implemented across precise capture, energy/journey comparison and device-local history. Known-cost rejection, strict client response guards and no-limit legacy behavior are verified separately from supplier activation. Legacy partial whole-trip bills remain budget unverified. The optional expense ledger can qualify a complete declared/source cash estimate; production-readiness gates remain open.

This repository can run a hardened road planner behind HTTPS. It has not been deployed, and the full trip-cost/booking product is not production complete. Configuration approval is separate from runtime verification.

The [complete fuel proposal stage](FUEL-JOURNEYS.md) now prepares up to three registered whole-road alternatives using deliberately selected reported-price stations and preserved joint trip assumptions. Automatic minimum quantities cover a single new liquid-fuel refill with equal terminal inventory and no existing offers; other purchase choices remain finite declarations. The primary timetable includes declared energy service separately from rest, propagates unknown duration, and does not double-count activity in joint assessment. This advances candidate assembly, without closing `whole-trip-stop-energy-optimizer`, complete payable costs, supplier/rights, hosted operations or physical-device acceptance gates.

The [trip expense ledger](TRIP-EXPENSES.md) now includes additional declared whole-party/trip meals, parking and other payments before finite ranking. A complete estimated cash result requires every modeled obligation to be known; source EV fees/arrival tariffs, overnight toll timing and expired/missing quotes still block it. Complete entered constraints and comparable inventory are separately required for a recommendation. The estimate is not a payable quote, and neither this ledger nor fixture acceptance closes supplier, full joint optimizer, hosted or physical-device gates.

## Recommended low-cost account-ready path

Use `deployment/compose.managed.yaml` for the app and Caddy with optional managed TomTom routing, rather than preprocessing a national OSRM graph on a small host. Provider adapters and the UI are implemented; account setup and real staging acceptance remain open. Follow [Hermes setup](HERMES-HANDOFF.md) and [provider economics](PROVIDERS.md), including explicit commercial approvals, exact station/vehicle catalog imports and caps.

`GET /api/providers` reports sanitized provider configuration and budget usability without external or paid probes. Managed routing readiness also requires an enabled routing budget: missing state or exhausted caps stays 503. `node scripts/provider-preflight.mjs` performs a configuration-only check and exposes detailed local counters without credentials. Each provider defaults off; positive quotas require a writable private state directory and an explicitly initialized ledger. Never mount that state under `public/` or reset it to restore quota.

## Runtime and operator configuration

Before staging, run the [actual reverse-proxy boundary acceptance](PROXY-ACCEPTANCE.md) using explicitly cached local images. Both Compose recipes share the Caddyfile: the exact itinerary-comparison path accepts 65,536 bytes; ordinary requests retain 16,384 bytes. Local fixture acceptance does not establish public TLS, credentials or supplier availability.

Run Node 22 or newer. `HOST` defaults to `127.0.0.1`; `PORT` defaults to `4173`. Container defaults bind `0.0.0.0` only on a private network. The application uses no installed Node dependencies. SIGTERM drains idle connections and bounds shutdown to ten seconds.

| Setting | Effect |
| --- | --- |
| `NODE_ENV=production` | Public reference routing disabled; HSTS enabled. |
| `TRIP_OSRM_BASE_URL` | Operator-owned OSRM service base, e.g. `https://roads.example/engine`. Server appends `/route/v1/driving/`. No credentials, queries or fragments allowed. HTTPS required. Public OSRM demo hosts explicitly rejected. |
| `TRIP_OSRM_ALLOW_PRIVATE_HTTP=true` | Allows HTTP only for literal private IPv4 addresses, loopback or the exact Docker service `osrm`. Use on an isolated private network. |
| `TRIP_GEOGRAPHY_ENABLED=false` | Disables address, reverse address and road queries. |
| `TRIP_IGN_USAGE_APPROVED=true` | Enables IGN address/reverse queries in production after operator review. This is an attestation, not an IGN credential or granted permission. |
| `TRIP_REFERENCE_ROUTING_ENABLED=false` | Disables the development reference server; no effect on a separately configured OSRM backend. |
| `TRIP_VISUAL_RIGHTS_APPROVED=true` | Operator attests approved display rights for the current hotel photos/operator logos and map data. Review every source in `VISUAL-SOURCES.md`. |
| `TRIP_PRIVACY_APPROVED=true` | Operator attests completed deployment-specific privacy review. |
| `TRIP_TRUST_PROXY=true` | Trusts a valid `X-Miloroute-Client-IP` for rate limiting. Enable only behind the supplied private proxy, which overwrites the header; never expose the app port publicly. |

`GET /api/health` is process liveness, with provider capabilities. It performs no paid or external probes. `productionReady` remains false while the full product gates remain open; `deploymentConfigured` reflects operator configuration. `GET /api/readiness` returns 503 for missing configuration/rights/privacy gates, 200 when those declarations are supplied. `upstreamHealth: not-probed` makes clear that this endpoint does not prove routing coverage, freshness or third-party availability. Monitor upstream behavior with an explicit staging synthetic route, not high-rate liveness checks.

## Address and selected pin contract

- `GET /api/geocode?q=address` sends the explicit query to fixed IGN search, at most five candidates.
- `GET /api/reverse?lon=…&lat=…` accepts exactly one numeric longitude/latitude pair and queries fixed IGN reverse. It searches one address within a 200 m circle.
- Reverse response: `{status,candidates,source,coverage,disclosure,fetchedAt,fromCache}`. Each candidate contains `id,label,coordinates,precision,distanceMeters,source`. The returned address coordinates identify the nearest reported address. Preserve the user's original pin/GPS point for routing and display its nearest-address label; do not claim that this is a verified entrance.
- No match stays `no-results`; provider failures stay `unavailable`; no demo location fallback. GPS is requested by a deliberate user action and remains same-origin under Permissions-Policy.
- IGN search/reverse share a single per-process ten-per-second maximum lane, with coalescing and a bounded 100-entry five-minute memory cache. Road lookups are limited to one-per-second per process, seven-second timeout, 8 MiB maximum road response including instruction geometry. Both reject redirects. Routes keep geometry-derived IDs. The route response itself keeps money unknown; separately requested estimates carry their own provenance. OSRM requests full geometry and maneuver steps, with the same road-response cap and no downsampling fallback.

`POST /api/route` accepts `{origin,destination,waypoints?}` only. Each point is `{label,coordinates:[longitude,latitude]}`; waypoints are ordered, capped at eight, and omitted/empty remains a direct route. OSRM and TomTom use every point. A stop route requires exactly `waypoints.length + 1` valid provider legs `{distanceMeters,durationSeconds}`; failures return no synthetic metrics. Returned waypoints bind the response to the requested order. OSRM snapping covers all selected points; TomTom currently exposes no snapped-point list. Each route also carries `guidance:{status,steps}`: validated maneuver geometry supports the secondary labelled replay; unavailable instructions leave the road preview usable but disable replay. Live embedded driving is not exposed in the current product UI. See the [API contract](../shared/README.md#post-apiroute) and [driving acceptance](DRIVING.md).

The interface requires a fresh preview after changing stop locations/order and rejects stale responses. Charging discovery also covers ordered stays/breaks, with local same-point connector/power filters and explicit sourced Add charging break. New or reordered station points require road recheck; filtering does not establish energy feasibility or perform a paid quote. Manually selected stays/breaks and non-sandbox hotel Add stay are implemented, as are daily driving checks including the final leg. The continuous-driving preference checks source legs and supports explicit pause insertion; each planned stop is only a potential pause boundary. Preference changes recalculate locally without provider requests. An explicit timetable sidecar estimates arrival/elapsed time from user-entered pause lengths, declared energy activity and stay departures, with selected-zone DST/date conflicts and unknown propagation; it does not verify venue windows or automatically choose venue time zones. These checks do not establish rest duration, safe driving time, legal entrances, opening/check-in windows, arrival-time charging, booking or globally optimal stop choices. Local user-reported reservation notes are retained when trip preferences change, with date/party conflicts and explicit change guards. Saved snapshots exclude provider quotes/tickets and remain historical offline.

The [official IGN geocoding guide](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/) specifies 50 requests/second per IP (checked 1 October 2026). Keep aggregate traffic across replicas sharing an egress IP below that limit. [IGN CGU](https://cartes.gouv.fr/cgu/) require adherence to each dataset's license: accessing an endpoint does not grant blanket display/redistribution rights. Review PLAN IGN V2 metadata and its reuse attribution before launch. The map keeps IGN/Géoplateforme attribution and does not cache upstream tiles offline.

## Reported fuel around selected points

`GET /api/fuel` supports either a legacy city or strict longitude/latitude/optional radius, with an allowlisted grade. The UI sends a deliberate 10 km query around a selected start, destination or stay/break. Fixed upstreams, five-second total timeout, streamed 256 KiB body cap, three concurrent queries, bounded/coalesced five-minute memory caching and truthful completeness/freshness are implemented. The station Add break action records only a planned point/source, invalidates old road quotes and requires rechecking. The explicit fuel-detour comparison remains separate from finite purchase planning. Neither lookup nor insertion proves access, opening, stock or physical range.

The optional [reported fuel-price bridge](FUEL-ENERGY.md) binds a supplied energy offer to its exact station/grade/point and derives a pump subtotal using integer arithmetic. Quantity, duration, compatibility and additional fees remain explicit assumptions; missing fees or stale evidence stay unknown. Energy, joint journey and selected itinerary comparisons share the guarded projection and expiry rechecks. Tickets/selectors/results are session-only; price data is not saved offline. No paid fuel credential is required. Review commercial reuse/attribution conditions, source history and actual pilot receipts before public acceptance; the Open Licence permits commercial reuse with its conditions, rather than requiring a fuel account. [Government source](https://www.prix-carburants.gouv.fr/rubrique/opendata/), [licence](https://www.data.gouv.fr/pages/legal/licences/etalab-2.0).

## HTTPS + private self-hosted routing recipe

The supplied Compose stack contains the app, Caddy HTTPS ingress and private OSRM. This is a recipe, not a deployed service. No app or OSRM ports are publicly published. App/OSRM run read-only, without capabilities; their files run under unprivileged users. Images must be audited and pinned to digests in release configuration.

1. Copy `deployment/.env.example` to ignored `deployment/.env`. Set the domain, certificate email and audited Node/OSRM/Caddy image digests. Do not set rights/privacy approval flags until their reviews are recorded.
2. Prepare an appropriately licensed regional `.osm.pbf` under ignored `deployment/osrm-data/region.osm.pbf`. The extract must cover every supported trip, including cross-border corridors. Preserve dataset attribution, extraction date and replication timestamp. Do not silently use a France-only graph for Barcelona trips.
3. Follow the official [OSRM MLD preprocessing pipeline](https://github.com/Project-OSRM/osrm-backend#using-docker) using the same image digest for extraction and serving:

```sh
# Set these to your audited digest and absolute data directory first.
docker run --rm -v "$OSRM_DATA:/data" "$OSRM_IMAGE" osrm-extract -p /opt/car.lua /data/region.osm.pbf
docker run --rm -v "$OSRM_DATA:/data" "$OSRM_IMAGE" osrm-partition /data/region.osrm
docker run --rm -v "$OSRM_DATA:/data" "$OSRM_IMAGE" osrm-customize /data/region.osrm
```

Generated `region.osrm.*` files must be readable by UID 65532. Preprocessing time, disk and memory scale with coverage; size infrastructure from an actual chosen extract and measured load. Replace graphs atomically using a fully prepared versioned directory; retain the previous graph and image digest for rollback.

4. From repository root, validate `docker compose --env-file deployment/.env -f deployment/compose.yaml config --quiet`, then launch `docker compose --env-file deployment/.env -f deployment/compose.yaml up -d --build` on staging. Configure DNS/firewall ports 80/443. Caddy manages TLS; its data volume contains certificate material and needs protected backup.
5. Verify health, readiness, actual route coverage, fresh address/pin behavior, unknown cost labels, Google/Waze and alternative external map-app exports, service worker update/offline handling and real iOS/Android devices. Confirm no route-query logging. OSRM/Caddy operation must retain the same privacy discipline as the app; audit upstream logging before enabling production.
6. Add monitoring/alerts, tested rollback, image vulnerability scans, disk/graph refresh scheduling, safe log retention, status page and a real load/capacity test. These operational checks remain required before deployment.

The Node API allows 60 requests/minute per client in production, keeps at most 10,000 rate buckets and expires them after one minute. Unknown `X-Forwarded-For` is ignored. Cross-site API reads/submissions are rejected; Individual JSON bodies are capped at 16 KiB, with a 64 KiB combined itinerary-comparison cap; request/header timeouts and socket request caps are set. Addresses/provider credentials are never logged by this application. Caddy access logs are disabled. In a multi-replica deployment enforce a shared edge limit and provider egress budget; per-process controls alone are insufficient.

## Open full-product gates

[Sourced service-area planning](SERVICE-AREA-PLANNING.md) connects pilot directory cards to explicit address selection, traveller place/direction review, a three-location driving comparison and ordered planned breaks. It does not certify entrances, road coverage or services; live/physical acceptance remains open.

Daily stay-area tickets and contact details now inherit the original selected road/source deadline. The UI clears current hotel results at road/rate/detail expiry or offline transitions and rejects late replies and same-ticket context changes. Independent exact stay quotes retained while fresh still use their original rate deadline in a subsequently fresh itinerary. This closes a stale-search implementation gap, not live supplier, property-access, booking or physical-device acceptance. [Scoped verification](assets/hotel-freshness-verification.json).

| Gate | Current evidence / required result |
| --- | --- |
| Road service | Configurable OSRM and budget-gated TomTom adapters accept ordered stop routes. TomTom optionally returns provider traffic estimates; no entitled account/traffic accuracy validation has run. Audit chosen service/coverage and run staging routes, load/refresh/rollback checks. OSRM remains traffic-unknown. OSRM steps and recognized TomTom coded instructions feed a secondary route replay. Current product navigation delegates to Google/Waze and alternative external apps; instruction field-testing for the retained live-driving prototype is outside this release scope. |
| Maps/photos/logos | Attribution and source registry exist. Obtain/verify display rights per asset and dataset, including external hotlink reliability. |
| Hotel inventory/booking | Contact handoff, manual stay selection and user-reported reservation notes exist. LiteAPI read-only search/details and non-sandbox Add stay exist. Approved account credentials and real response validation remain unconfigured; booking/payment/reconciliation are not implemented. |
| Toll/energy trip costs | Finite declared energy/journey and selected-itinerary comparisons, exact reported-fuel purchase pricing, TollGuru route estimates and Chargeprice selected-session adapters exist. Unknown fees and later-day toll timing prevent complete winners. Automatic corridor/stop generation, calibrated range, verified EV energy-loss/capacity models, arrival tariffs and reliable full-bill reconciliation remain open. Provider commercial/account acceptance and government attribution/receipt validation remain separate. |
| EV reliability | Official reported connector data exists with freshness/uncertainty. Verify coverage and source service behavior; do not claim guaranteed availability or reservation. |
| Mobile release | Google/Waze handoff, Apple Maps and coordinate-only Organic Maps per-leg alternatives, and secondary labelled replay are implemented. Verify installed-app/browser behavior, every ordered part/leg, physical phones, one-shot permissions, secure-origin installation and signed native/store release. Live embedded GPS/watch code is retained prototype only; no embedded-driving parity, SDK or binary-map integration is required for the chosen external-navigation scope. |
| Operations | No production DNS, TLS, approved assets, selected graph or deployment has been supplied. Staging and operational acceptance remain open. |

## External-navigation staging acceptance

The [complete sourced overnight flow](OVERNIGHT-JOURNEYS.md) now assembles normal one/two-night proposals without manually added placeholder stays. It retains exact source offers for each required night, existing commitments and original deadlines, routes at most three complete selected combinations, then reuses Compare/Apply. This closes an account-free whole-journey assembly gap. Automatic corridor/energy stop generation, verified venue/vehicle evidence, complete payable costs and approved-account/physical/hosted acceptance remain separate; readiness is unchanged.

Test a confirmed multi-stop trip on supported phones. Google links preserve all places through overlapping parts; Waze starts from the device’s current location toward each selected stop. Apple Maps and Organic Maps use ordered two-point legs. Check the human labels and every exported part/leg, opening from the browser/native shell, absent-app behavior, return to Miloroute and explicit choice of the next leg. The receiving app calculates its own road and time; Miloroute prices and polyline are not transferred.

Organic Maps handoff uses installed-app browser links and native HTTPS universal-link handling, not an SDK or redistributed map binaries. Confirm the installed app and regional maps separately; no map-download, offline readiness or automatic full-trip navigation is guaranteed. Native SDK/data-package licensing is not a prerequisite for this simple link. Current readiness addresses planner configuration and external navigation, while booking/cost/provider/native-store gates remain separate.

Android now supports both official package names and has real API 36 emulator evidence for missing-app feedback and two ordered launches/returns with the pinned direct-download release. One first-use location prompt was denied; only startup was reached. This closes that emulator dispatch/return gap, while store-package, route/entrance acceptance, regional map preparation and physical guidance remain open. [Exact evidence](NATIVE.md#organic-maps-android-launch-and-return--2-october-2026). No production host, signer or account was activated.

Secondary replay is explicitly simulated at 6× and starts no device GPS. Retained live-GPS controller/watch tests are historical prototype evidence; they do not establish current embedded navigation or impose a physical embedded-driving acceptance gate on this scope.

## Historical map-led infrastructure verification

Reverse lookup returned a real nearest address from IGN (`ready`, nearest address 14 m away). Deterministic backend tests cover fixed upstreams, coordinate validation, route identity, forbidden configuration, failure/timeout/size limits, rate limits, origin restrictions, same-origin GPS permission, and honest readiness gates. Compose configuration validates. The first Docker Hub metadata lookup timed out. A bounded retry successfully built the Node 22 image; a read-only, unprivileged local container with all capabilities dropped passed its health check. `/api/health` returned 200, `/api/readiness` correctly returned 503 for unconfigured production gates, and same-origin GPS policy was verified. This is local container evidence, not a hosted deployment or OSRM-graph validation. No self-hosted national graph or production deployment is claimed.


Organic Maps absent-app guard (final integration): browser actions use the installed-app `om://route` format and keep the official Get-app link visible. The iOS bridge receives the fixed HTTPS universal link and uses `universalLinksOnly`, returning unavailable rather than opening an unrelated browser map; unavailable feedback appears inside the navigation dialog. A live desktop check of the provider's HTTPS `/route` fallback exposed an unrelated map, so that fallback is not used as a browser route preview. Installed-app handling and downloaded maps still require physical-device verification. No SDK or custom-scheme access was added to the native bridge.

Android source, debug/unsigned-release APKs and a [validated unsigned App Bundle](ANDROID-BUNDLE.md) are available, with compile/target API 36 and explicit release versions. Release output excludes fixture trust, instrumentation and debugging. Bundletool generated universal and static API 26/API 36 EN/FR split APKs with intact resources, code and bridge; these use a local debug certificate and were not installed. Prior emulator proofs cover TLS/bridge, permission/reminder/sharing flows and Organic Maps launch/return within their recorded boundaries. Physical sensors, first-use guidance and app switching, configured production HTTPS origin, production signing, developer account and store acceptance remain open. See [native verification](NATIVE.md#android-verification-boundaries).

## Finite energy assessment boundary

The Energy & range panel and `/api/energy-trip` model supplied purchases on a fresh source-bound road. Manual v1 prices remain assumptions; an optional exact fuel selector derives a reported pump subtotal from an existing government ticket without a new provider request. Capacity, starting energy, reserve, consumption, quantities/durations, grade compatibility, additional charges and final-inventory comparison remain explicit assumptions. Unknown fees/source evidence block scoped winners; search bounds prevent false optimality after truncation. Energy and entered stop costs are a separate comparison scope; tolls/parking/meals are excluded and whole-trip totals remain unknown. See [the strict contract](../shared/README.md#post-apienergy-trip) and [fuel-price acceptance](FUEL-ENERGY.md).

This implements finite range/purchase calculations and a guarded reported-fuel price bridge. It does not close the whole-trip optimizer gate: automatic corridor alternatives, actual vehicle/range evidence, station access/compatibility, EV sessions, arrival tariffs, robust backups and complete receipts remain necessary. Source-selected hotel/toll estimates have their own limits and do not establish a payable total. No production deployment is established by this stage.


## Finite entered journey constraints

The account-free optional journey comparison is source-bound and checks entered timetable, rest, prior-driving counters, stay date/party locks and optional arrival windows during energy expansion. Local windows use the selected pilot time zone and never infer a DST offset or waiting-as-rest. Missing required windows withhold winners. These are traveller-entered assumptions, not verified opening/check-in hours. It shares the existing request/rate/freshness bounds; limits and unknown constraints prevent winners. This closes a finite model gap, not the `whole-trip-stop-energy-optimizer` readiness gate. Live venue windows, hotel alternatives, EV conditions/tariffs, payable trip totals and credentialed/physical acceptance remain open. [Joint planning contract](JOURNEY-CONSTRAINTS.md).


## Stay road comparison boundary

The account-free stay shortlist and `/api/stay-detours` compare up to three confirmed points on fresh source-bound roads, using the existing routing connector and budget. They preserve existing stops and support explicit insertion before adding a planned stay. Source expiry/partial failures suppress the scoped least-added-driving badge; the UI independently checks exact result identities and effective expiry. This adds road comparison to the experience flow, not live hotel/toll prices, quality/availability verification, day/window feasibility or a full sourced bill. No deployment, booking or physical-phone launch is established by this stage. [Contract and acceptance](STAY-COMPARISON.md).


## Selected itinerary comparison acceptance

The [selected itinerary comparison](ITINERARY-COMPARISON.md) is implemented with independently timed source roads and private production hotel-rate selectors. This closes the shared-timetable/quote-evidence implementation gap for a finite user-selected shortlist. It does not close automatic alternatives, complete payable costs, later-day toll tariffs, verified vehicle/venue/charger evidence or booking. Rates are bounded memory-only and expire from original source time. Run the source/HTTP/unit and actual-served-app browser suite, then approved-account staging and physical-device checks before activation. No provider account or production deployment is supplied by this feature.

## Selected EV purchase acceptance

[The EV source bridge](EV-ENERGY.md) now binds whole modeled sessions to exact planned purchases across finite energy, joint timing and retained itineraries. It requires explicit licensed retention approval, matching station/vehicle/connector/SOC/quantity/duration and declared battery capacity. Charging fees and arrival tariff remain unknown even with declared zero extras. Test entitled provider responses, loss semantics, actual receipts and phones before public activation; this implementation does not close the full-cost or production gate.

## Selected charging road acceptance

[Charging comparison](CHARGING-COMPARISON.md) measures up to three source-selected station detours on the current ordered road. Original directory/road deadlines, connector/power identity, partial routing and entered limits gate the driving-only badge. Explicit Add inserts the exact point and requires recheck. Arrival range, charging time, access, tariffs, availability, automatic corridor optimization and physical/provider/operations acceptance remain open.

Android positive device acceptance (2 October 2026): the isolated disposable API 35 run passed 98 assertions through genuine location/notification permission sheets, a simulated one-shot Eiffel Tower fix and a matching actually posted local reminder. All test grants were revoked and verified denied; the delivered notification was canceled. This does not prove physical GPS, guaranteed inexact-alarm timing, locked/background phone behavior or installed-map launch. Ordinary builds exclude the fixture and instrumentation. See [native proof and reproduction](NATIVE.md#android-gps-and-local-reminder-acceptance--2-october-2026).

Native reminder control clears the fixed pending/delivered reminder with explicit action and platform guards. Android 16/API 36 passed 175 genuine permission/simulated-GPS/scheduling/delivery/clear assertions, alongside prior Android 15 evidence. A fresh iOS 26.5 XCTest flow now verifies first authorization, pending/delivered removal, reload/restart persistence and actual background delivery, fixing the permission-dismissal inactive-state race. Fourteen Swift checks protect the strict two-second resumption gate. These are scoped simulator/emulator results; device/OS diversity, denial, notification taps, physical GPS, locked/power-saving timing, installed-map launch, signing/store and production configuration acceptance remain open. [iOS proof](NATIVE.md#ios-reminder-authorization-and-os-removal--2-october-2026), [Android proof](NATIVE.md#clearing-local-reminders--2-october-2026).

The explicit [fuel road-area search](FUEL-CORRIDOR.md) now derives up to three bounded source queries from a registered current road. It returns source-backed station pins in approximate road order and integrates fresh eligible reports with deliberate detour/purchase comparisons. This advances bounded fuel candidate discovery alongside the charging stage below; sparse sampled coverage, range, access, toll differences, arrival prices, hotel alternatives and the reliable whole-trip bill remain separate. Partial/stale discovery never creates a cost-qualified winner. A public-landmark Paris–Lyon development check retrieved ten reported E10 stations through three government-feed areas; this is scoped source integration, not hosted or physical-road acceptance.

The explicit [charging road-area search](CHARGING-CORRIDOR.md) now supplies reported candidates through up to three paced areas on the registered road. Fresh station tickets are bound to original road/source expiry, filters match the same charging point, and occupancy stays independently freshness gated. This closes a bounded charging candidate-discovery gap alongside fuel; sparse coverage, source truncation, physical access, calibrated reserve/range, arrival occupancy/tariffs, hotel alternatives and the reliable whole-trip bill remain open. The public Paris–Lyon development check returned twelve stations and unknown occupancy for every reported point, including a truncated source area. It neither establishes production service nor a cheapest-trip recommendation.


[Overnight area planning](OVERNIGHT-AREAS.md) now uses complete source maneuver times and geometry to balance reported driving days; unusable timing retains distance-based areas with unknown daily times. A source-time area is approximate and does not establish actual next-day traffic, verified rest, hotel detours or arrival feasibility. This calculation adds no provider request or account cost. Existing source-lifetime guards and explicit hotel search remain required.

## Reminder and multi-day tariff boundaries

The implemented [break reminder picker](BREAK-REMINDERS.md) closes the fixed-one-minute UX gap through the existing native bridge, without background tracking or automatic permission requests. The local debug Android build and browser interval/clear tests pass; local debug phone delivery is verified; signed production-origin acceptance remains a release gate.

Multi-day toll work needs more than summing leg quotes. The current adapter exposes an aggregate amount without fare/payment-event coverage identities; a fare spanning segments cannot be reconciled from that normalized result. Preserve the existing toll-timing unknown until valid coverage and deduplication are supported. Ordered leg geometry must come from the selected source road, and departure time can depend on purchase/rest/wait choices. Quoting only an already pruned energy frontier cannot establish a joint toll optimum, because a different tariff may make an excluded action schedule competitive.

[GPS reliability](GPS.md) closes overlapping Android consent/acquisition deadlines and lost positions during optional reverse geocoding. Physical debug Android verified disabled-system-Location feedback, then two real foreground positions after the user enabled Location, with restored controls and listener cleanup. Measured accuracy, approximate-only/provider variants, signed-origin acceptance and native navigation handoffs remain gates. Earlier local debug reminder delivery has real OS evidence; it does not close these GPS or release gates.

## Two chosen fuel stops

The [two-stop split](FUEL-SPLIT.md) now prepares a complete chosen-pair proposal, optimizes quantities exactly for its private reported prices/road and permits single-plan assessment before Apply. [Acceptance](assets/fuel-split-verification.json) covers arithmetic, source binding, actual browser preparation/comparison, ordered map/export and offline history. This closes the two-refill quantity gap; more than two refills, automatic corridor/station/night choice, calibrated consumption, arrival prices and complete billing remain open. Production activation still requires the earlier supplier, privacy, hosting and signed-device gates.
