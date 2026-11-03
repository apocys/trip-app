# Managed restaurant and motorway-area source

The restaurant and motorway-area adapters can use the managed Overpass.ch service with the existing Overpass QL queries. This adds private header authentication; it does not enable a supplier, buy a plan, establish availability, or change the app's source claims.

## Account and deployment handoff

Overpass.ch's current Small plan lists commercial use, 100,000 monthly requests and two parallel requests for **€19/month plus VAT** in EUR, or US$25/month before tax in USD. Its Free plan excludes commercial use. Confirm the account's currency, checkout total and terms before activating a paid subscription. Standard plans have no SLA. Prices checked on 3 November 2026: [official EUR pricing](https://overpass.ch/pricing?currency=eur&interval=month).

The account owner must confirm the email address, obtain a key and approve the source. Keep the key in the server's private secret configuration; never put it in an Android asset, browser bundle, URL, diagnostic, repository or chat. The documented endpoint accepts the private `X-API-Key` header: [official authentication and API documentation](https://overpass.ch/docs).

Initial configuration must keep the approval flags off and spending limits at zero. Provision the fixed endpoint and a valid key together; a configured Overpass.ch endpoint without a valid key fails configuration even while disabled:

```dotenv
TRIP_RESTAURANT_FORMAT=overpass
# Set this to https://api.overpass.ch/v1/interpreter only when provisioning the key.
TRIP_RESTAURANT_ENDPOINT=
TRIP_OVERPASS_CH_KEY=
TRIP_RESTAURANTS_ENABLED=false
TRIP_RESTAURANT_SOURCE_APPROVED=false
TRIP_MOTORWAY_AREAS_ENABLED=false
TRIP_RESTAURANTS_DAILY_LIMIT=0
TRIP_RESTAURANTS_MONTHLY_LIMIT=0
```

Before enabling the source, initialize the existing private provider-budget file, pass its path through `TRIP_PROVIDER_BUDGET_FILE`, and set approved positive restaurant daily/monthly limits. The same durable `restaurants` ledger covers meal and motorway-area attempts. The implementation clamps the daily restaurant ceiling to 38 attempts. These are single-host durable limits; additional replicas require shared admission rather than independent budget files. See [the production checklist](PRODUCTION.md) and [the restaurant budget documentation](RESTAURANT-BUDGET.md) for the existing admission and file-permission requirements.

Setting a key alone grants no permission to dispatch. Production still requires the configured endpoint, restaurant enablement, source approval and a usable durable budget. Motorway-area discovery additionally requires its own enablement flag. The monthly France ODS preview remains disabled in production.

## Transport and data boundaries

- The key is accepted only for the exact HTTPS `api.overpass.ch/v1/interpreter` endpoint. URL credentials, query parameters, alternate paths and other hosts are rejected. Redirects fail closed. Both adapters send the same private header.
- Each cold meal batch of up to 18 exact circles uses one physical POST and one attempt reservation. Aire discovery uses its existing separate query and spends the same ledger. No automatic retries or supplier fallback were added.
- Existing ceilings remain: seven-second source lifetime, five-second QL timeout, 128 KiB response limit, two-second process pacing and 15-minute source-cache retention. Failed and cancelled dispatched attempts remain spent. Overpass.ch's billing rules may count fewer requests; app admission remains conservative.
- Cache and in-flight identifiers use a private SHA-256 credential partition, so rotating credentials cannot reuse another account's result or join its work. The raw key is absent from identifiers, public capabilities and returned results.
- OpenStreetMap identities, source links and attribution are preserved. Nodes and geometry centres retain their existing labels. Nearby food is proximity evidence; it does not prove a safe entrance, motorway direction, opening, vegetarian suitability or current menu. Prices and ratings remain unknown unless another qualified source supplies them. This integration does not supply Google stars or traffic data.

## Acceptance before production claims

Fixture regressions verify authentication scope, unchanged request admission, source framing, cancellation and failures. They are **not** proof of a working account or a live restaurant result.

After the owner completes the account and spending approval, verify through the app using the real Annecy–Chessy trip: a meal batch and motorway-area search must return authentic OSM venues within the requested circles, with source attribution and honest unknown fields. Record supplier status, duration, attempt spending and source freshness without logging the key or request coordinates. Exercise a warm-cache repeat, cancellation, a rejected/expired request and a quota failure. Confirm Google review integration and toll estimates separately; this source does not unlock either feature.

Retain an explicit open gate if the actual account, endpoint or query is unavailable. Do not replace a failed response with invented places, ratings, menus, access guarantees or a public reference endpoint.
