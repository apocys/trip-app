# Production delivery gates

This repository can run a hardened road planner behind HTTPS. It has not been deployed, and the full trip-cost/booking product is not production complete. Configuration approval is separate from runtime verification.

## Recommended low-cost account-ready path

Use `deployment/compose.managed.yaml` for the app and Caddy with optional managed TomTom routing, rather than preprocessing a national OSRM graph on a small host. Provider adapters and the UI are implemented; account setup and real staging acceptance remain open. Follow [Hermes setup](HERMES-HANDOFF.md) and [provider economics](PROVIDERS.md), including explicit commercial approvals, exact station/vehicle catalog imports and caps.

`GET /api/providers` reports sanitized provider configuration and budget usability without external or paid probes. Managed routing readiness also requires an enabled routing budget: missing state or exhausted caps stays 503. `node scripts/provider-preflight.mjs` performs a configuration-only check and exposes detailed local counters without credentials. Each provider defaults off; positive quotas require a writable private state directory and an explicitly initialized ledger. Never mount that state under `public/` or reset it to restore quota.

## Runtime and operator configuration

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

`POST /api/route` accepts `{origin,destination,waypoints?}` only. Each point is `{label,coordinates:[longitude,latitude]}`; waypoints are ordered, capped at eight, and omitted/empty remains a direct route. OSRM and TomTom use every point. A stop route requires exactly `waypoints.length + 1` valid provider legs `{distanceMeters,durationSeconds}`; failures return no synthetic metrics. Returned waypoints bind the response to the requested order. OSRM snapping covers all selected points; TomTom currently exposes no snapped-point list. Each route also carries `guidance:{status,steps}`: validated maneuver geometry enables embedded foreground driving; unavailable instructions leave the road preview usable but disable driving launch. See the [API contract](../shared/README.md#post-apiroute) and [driving acceptance](DRIVING.md).

The interface requires a fresh preview after changing stop locations/order and rejects stale responses. Charging discovery also covers ordered stays/breaks, with local same-point connector/power filters and explicit sourced Add charging break. New or reordered station points require road recheck; filtering does not establish energy feasibility or perform a paid quote. Manually selected stays/breaks and non-sandbox hotel Add stay are implemented, as are daily driving checks including the final leg. They do not establish legal entrances, opening/check-in windows, arrival-time charging, booking or globally optimal stop choices. Local user-reported reservation notes are retained when trip preferences change, with date/party conflicts and explicit change guards. Saved snapshots exclude provider quotes/tickets and remain historical offline.

The [official IGN geocoding guide](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/) specifies 50 requests/second per IP (checked 1 October 2026). Keep aggregate traffic across replicas sharing an egress IP below that limit. [IGN CGU](https://cartes.gouv.fr/cgu/) require adherence to each dataset's license: accessing an endpoint does not grant blanket display/redistribution rights. Review PLAN IGN V2 metadata and its reuse attribution before launch. The map keeps IGN/Géoplateforme attribution and does not cache upstream tiles offline.

## Reported fuel around selected points

`GET /api/fuel` supports either a legacy city or strict longitude/latitude/optional radius, with an allowlisted grade. The UI sends a deliberate 10 km query around a selected start, destination or stay/break. Fixed upstreams, five-second total timeout, streamed 256 KiB body cap, three concurrent queries, bounded/coalesced five-minute memory caching and truthful completeness/freshness are implemented. The station Add break action records only a planned point/source, invalidates old road quotes and requires rechecking. No pump purchase, access/opening guarantee, energy feasibility or net-detour optimization is established. The official source remains separate from sample itinerary money and no price data is stored offline.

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
5. Verify health, readiness, actual route coverage, fresh address/pin behavior, unknown cost labels, embedded driving and external map-app exports, service worker update/offline handling and real iOS/Android devices. Confirm no route-query logging. OSRM/Caddy operation must retain the same privacy discipline as the app; audit upstream logging before enabling production.
6. Add monitoring/alerts, tested rollback, image vulnerability scans, disk/graph refresh scheduling, safe log retention, status page and a real load/capacity test. These operational checks remain required before deployment.

The Node API allows 60 requests/minute per client in production, keeps at most 10,000 rate buckets and expires them after one minute. Unknown `X-Forwarded-For` is ignored. Cross-site API reads/submissions are rejected; JSON bodies are capped at 16 KiB; request/header timeouts and socket request caps are set. Addresses/provider credentials are never logged by this application. Caddy access logs are disabled. In a multi-replica deployment enforce a shared edge limit and provider egress budget; per-process controls alone are insufficient.

## Open full-product gates

| Gate | Current evidence / required result |
| --- | --- |
| Road service | Configurable OSRM and budget-gated TomTom adapters accept ordered stop routes. TomTom optionally returns provider traffic estimates; no entitled account/traffic accuracy validation has run. Audit chosen service/coverage and run staging routes, load/refresh/rollback checks. OSRM remains traffic-unknown. OSRM steps and recognized TomTom coded instructions now feed embedded guidance; validate the selected backend’s instruction coverage/rights and field behavior before production driving claims. |
| Maps/photos/logos | Attribution and source registry exist. Obtain/verify display rights per asset and dataset, including external hotlink reliability. |
| Hotel inventory/booking | Contact handoff, manual stay selection and user-reported reservation notes exist. LiteAPI read-only search/details and non-sandbox Add stay exist. Approved account credentials and real response validation remain unconfigured; booking/payment/reconciliation are not implemented. |
| Toll/energy trip costs | TollGuru full-route and Chargeprice selected-session adapters plus integer-cent driving comparison exist. Ordered stay/break legs now expose daily driving limits; these checks are not a whole-trip optimizer. Custom pricing, license/mapping validation and real account acceptance remain open; complete energy-stop/purchase optimization is not implemented. |
| EV reliability | Official reported connector data exists with freshness/uncertainty. Verify coverage and source service behavior; do not claim guaranteed availability or reservation. |
| Mobile release | Foreground browser/native guidance, optional local voice, explicit waypoint continuation and labelled replay are implemented. Physical driving, valid native watch fixes, permissions/audio/idle behavior, tunnels/parallel roads, secure-origin installation and field rerouting remain unverified. Background/lock-screen guidance, true 3D buildings, CarPlay/Android Auto and signed native/store release are not delivered. |
| Operations | No production DNS, TLS, approved assets, selected graph or deployment has been supplied. Staging and operational acceptance remain open. |

## Embedded-driving staging acceptance

Use fresh provider roads/instructions and a supported physical phone. Confirm a moving car follows the actual road, maneuvers/lane arrows agree with signage, every planned stop requires Continue and the final destination terminates the watch. Exercise stale/poor fixes, parallel carriageways, jumps, tunnels, signal recovery, off-route travel and route-service failure. Rejected/ambiguous fixes must not advance the car or trigger confident spoken directions.

Verify explicit GPS/voice permission, local voice availability/error, wake/idle restoration, Pause/End/background cancellation, fresh Resume and late callback isolation. Reroutes preserve all remaining stops and retain honest unknown costs; a 20-second client deadline, cooldowns and six automatic attempts do not replace server billing controls or a distributed limiter. The current view uses 2D raster perspective and no speed-limit data. Replay is explicitly simulated at 6×; it cannot close real-device, offline, background or production service gates. Neither a ready API nor an unsigned simulator build establishes safe Waze/Google equivalence.

## Historical map-led infrastructure verification

Reverse lookup returned a real nearest address from IGN (`ready`, nearest address 14 m away). Deterministic backend tests cover fixed upstreams, coordinate validation, route identity, forbidden configuration, failure/timeout/size limits, rate limits, origin restrictions, same-origin GPS permission, and honest readiness gates. Compose configuration validates. The first Docker Hub metadata lookup timed out. A bounded retry successfully built the Node 22 image; a read-only, unprivileged local container with all capabilities dropped passed its health check. `/api/health` returned 200, `/api/readiness` correctly returned 503 for unconfigured production gates, and same-origin GPS policy was verified. This is local container evidence, not a hosted deployment or OSRM-graph validation. No self-hosted national graph or production deployment is claimed.
