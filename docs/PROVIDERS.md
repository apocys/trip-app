# Provider choices and cost boundaries

Checked against primary sources on **1 October 2026**. These are published prices and explicit planning assumptions, not quotations, purchased subscriptions or measured production capacity. No credentialed provider calls, purchases, signups or contract acceptances were made for this implementation. Paid adapters are tested with fixtures; their actual account entitlements and response compatibility still need staging verification.

## Recommended France MVP

Use the existing IGN address/map services, government reported fuel feed and PAN/ODRÉ charging discovery. Add TomTom managed routing to the Node application, behind Caddy on one small Hetzner EU server. This avoids operating a country-wide road graph at the first release. Enable commercial hotel, toll and EV-price services individually after their terms and costs are agreed. Credentials alone do not establish display, redistribution, caching or commercial-use rights.

| Component | Recommended choice | Boundary |
| --- | --- | --- |
| Addresses and map | IGN / Géoplateforme | France coverage, dataset attribution and reuse terms; nearest address is not a verified entrance. |
| Road and traffic estimate | TomTom Routing | Licensed road geometry/ETA; toll money is a separate provider. |
| Fuel | Government reported prices | Report timestamps and station coverage; not a guaranteed price on arrival. |
| Chargers | PAN/ODRÉ static and reported dynamic data | Partial reporting; connector compatibility, access and freshness remain explicit. |
| Accommodation | Nuitee Connect / LiteAPI read-only rates/details | Exact dates and room occupancy; supplier price is not a held reservation. |
| Toll cost | TollGuru complete-route polyline | Quote for the supported passenger-car/payment assumptions; custom endpoint pricing. |
| Charging cost | Licensed Chargeprice session quote | Verified station/CPO mapping, official vehicle catalog and eligible tariff; commercial agreement required. |
| Venue reviews | Optional Google Places UI Kit details | Preferred roadmap path for Google ratings with the IGN map; disabled until account, identity, attribution and cost controls are verified. See [the experience roadmap](EXPERIENCE-ROADMAP.md#google-ratings-preferred-display-path). |

The intended hosted release is a planner with external navigation and contact handoff; it has not been deployed. Hosted booking, payment, refunds, charger reservation, continuous native navigation and store release are separate stages. Sample routes, stays, tolls and charging estimates continue to be labelled sample data in sample mode.

## Published hosting and routing prices

Hetzner's June 2026 adjustment lists CX23 at **€5.49/month**, CX33 at **€8.49**, CX43 at **€15.99** and CX53 at **€29.49**, excluding VAT and IPv4 in Germany/Finland. Their specifications are respectively 4/8/16/32 GB RAM and 40/80/160/320 GB disk. These are shared CPU plans; check available stock and load before selecting a region. [Current prices](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/), [specifications](https://www.hetzner.com/cloud/cost-optimized/).

Cloud Primary IPv4 adds **€0.50/month**. Backups add **20% of the server price**. Usage alerts do not cap bills, and a stopped server remains billable until deleted. [IP prices](https://docs.hetzner.com/general/infrastructure-and-availability/ipv4-pricing/), [billing rules](https://docs.hetzner.com/cloud/billing/faq/).

TomTom currently includes **20,000 Routing requests/month free**, with commercial application use permitted during free evaluation subject to its terms. Long Distance EV Routing has a separate 2,500/month allowance; this repository's standard routing adapter does not implement that product. Native navigation SDK licensing is separate. Old daily-allowance figures must not be used for this budget. [Pricing](https://docs.tomtom.com/pricing), [commercial-use FAQ](https://docs.tomtom.com/platform/documentation/status-and-support/faqs), [terms](https://docs.tomtom.com/legal/terms-and-conditions).

GraphHopper is a paid alternative: Basic is **€69/month ex VAT, 5,000 credits/day**. Credits are not interchangeable with route requests. Its advertised free plan is noncommercial; commercial production and the planned server proxy/cache use need the applicable agreement. [Pricing](https://www.graphhopper.com/pricing/), [terms](https://www.graphhopper.com/terms/).

### Illustrative 1,000 trips/month

| Item | Unit assumption | Monthly amount |
| --- | --- | ---: |
| CX23 | One small application server | €5.49 |
| IPv4 | One Primary IPv4 | €0.50 |
| Backups | 20% × €5.49 = €1.098 | €1.10 |
| Standard routing | 1,000 × 3 calculations = 3,000 requests, within current free allowance | €0 |
| **Hosting + routing subtotal** | Rounded after calculation | **€7.09 ex VAT** |
| Hotel requests | Example: two searches + one detail per trip = 3,000 requests | Agreement needed |
| Toll quotations | Example: three candidate routes per trip = 3,000 calls | Custom polyline quote needed |
| Charging quotations | Example: three candidate stops per trip = 3,000 calls | Commercial quote needed |

CX33 gives a larger memory margin for **€10.69/month** with the same IPv4/backup assumptions. Both examples exclude domain registration, email, additional storage/traffic, paid provider fees, native/store fees, staff time and taxes. They assume aggregate account routing usage fits the free allowance. Detour comparisons, changed destinations, retries and concurrent users can multiply usage. Caching savings are not included in these calculations and require provider permission.

The local request ledger cannot enforce a euro invoice limit: an upstream request may consume multiple billable units, particularly TollGuru. Reconcile measured requests with provider dashboards and negotiated units before choosing nonzero caps.

## Accommodation terms and representation

LiteAPI's published pricing makes core rates/content usage conditional on reasonable look-to-book ratios. **This app searches and hands users to contacts; it creates no API bookings. Obtain written permission/pricing for that usage rather than assume hotel calls cost zero.** Its separately priced index ($0.05/request) and Places ($0.01/request) endpoints are not the rate/detail endpoints implemented here. [Official pricing and fair-use policy](https://docs.liteapi.travel/reference/api-pricing-usage-costs).

The sandbox is available without a credit card; production onboarding can require payment/payout setup. The operator must approve those steps. The adapter currently accepts `sand_` or `sandbox_` keys for sandbox and `prod_` keys for production; compare this guard with the key actually issued before activation. Keys stay server-side. [Onboarding](https://docs.liteapi.travel/docs/getting-a-sandbox-key), [authentication](https://docs.liteapi.travel/reference/authentication).

`TRIP_LITEAPI_READ_ONLY_APPROVED=true` is required for production read-only hotel use. It records the operator's supplier approval; sandbox access does not satisfy this requirement.

Public hotel prices must respect supplier suggested selling price/channel rules and show excluded taxes/fees and cancellation terms. Contact metadata is provider-reported; a correctly formatted phone number is not proof the hotel answered or will honor the quote. Inventory is a bounded set, not proof of the cheapest hotel worldwide. [Rates](https://docs.liteapi.travel/reference/post_hotels-rates), [pricing/channel rules](https://docs.liteapi.travel/docs/revenue-management-and-commission).

## Toll pricing and supported vehicle

The adapter sends the selected complete route to TollGuru, using `2AxlesAuto` and cash or tag payment. Confirm France coverage, vehicle classification, discounts and departure-sensitive pricing with the account provider. No unconfirmed tag membership price should be presented as a universally available saving. TollGuru states complete-polyline requests use **custom pricing**, so a published generic Starter plan is not an established price for this adapter. [API contract](https://tollguru.com/toll-api-docs), [transaction counting](https://tollguru.com/faq/toll-api-transaction-count).

## EV price source and identity

PAN's optional `tarification` field is free text. Keep it as dated reported information; do not convert it into verified cent-accurate pricing. TomTom charging availability returns occupancy counts, not money, and requires TomTom's own availability identifier. It does not replace a tariff source. [IRVE schema](https://schema.data.gouv.fr/etalab/schema-irve-statique/latest/documentation.html), [TomTom availability](https://docs.tomtom.com/ev-charging-stations-availability-api/documentation/ev-charging-stations-availability-api/ev-charging-stations-availability).

Chargeprice offers commercial access by quotation and OCPI-compatible data on request; its demo prohibits commercial use. Obtain France coverage, consumer tariff eligibility, refresh commitments and contractual access to station identities. [Access and OCPI option](https://chargeprice.github.io/chargeprice-api-docs/).

The session API is `POST /v1/charge_prices`, with `API-Key`. It needs provider CPO identity, country, station coordinates, connector/power and energy/duration assumptions. Its returned price is the **whole modeled session**, not €/kWh. Null prices remain unknown. Monthly fees, membership restrictions and blocking fees affect comparability; do not choose the nominally cheapest ineligible subscription. A PAN brand-name match is insufficient. [Quote contract](https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/).

Chargeprice's standard public terms prohibit server-side caching and station/price caching without an explicit exception. The agreed application and public data display also need authorization. The private licensed station map is persisted provider data: confirm its permission and retention, along with any quote cache and displayed logos. An approval environment flag is the operator's recorded attestation, not a license grant. [Terms](https://chargeprice.github.io/chargeprice-api-docs/terms.html).

The factory requires both `TRIP_CHARGEPRICE_COMMERCIAL_APPROVED=true` and `TRIP_CHARGEPRICE_MAPPING_APPROVED=true`. Quote caching defaults to zero; `TRIP_CHARGEPRICE_CACHE_APPROVED=true` is reserved for a written cache exception. Use the exact private map and explicit eligible tariff/vehicle IDs described in the Hermes handoff.

The normal vehicle picker uses an **operator-imported official catalog**, gated by `TRIP_CHARGEPRICE_VEHICLES_APPROVED=true` plus commercial approval. Obtain vehicle import, public-display and persistence rights. Set `TRIP_CHARGEPRICE_VEHICLE_CATALOG_FILE`; managed Compose uses `/state/chargeprice-vehicles.json`. Do not guess car IDs or ask drivers to enter raw vehicle UUIDs in the normal UI.

Catalog format: `{version: 1, verifiedAt: "YYYY-MM-DD", sourceUrl: <official HTTPS source>, vehicles: [{id: <official UUID>, label: <human make/model/battery variant>}]}`. It must be an app-owned regular file, mode `0600`, with no symbolic/hard links; records must be unique, within the 5,000-record/512-KiB bounds, and verified within **366 UTC days**, never in the future. The exact allowed source hosts and schema are in [HERMES-HANDOFF.md](HERMES-HANDOFF.md).

The first explicit EV-panel opening makes a local `GET /api/ev/vehicles`, without provider network traffic or a provider-budget charge. Unavailable or stale catalog choices disable normal quote submission. The server also rechecks authorized catalog membership before any session-price request, preventing guessed vehicle IDs from reaching the paid adapter. Configuration preflight reports local catalog status/count without testing upstream services. These local checks are not a fresh commercial vehicle feed or proof of a current charging bill; official import refresh and license obligations remain with the operator.

Generic OCPI remains an extension path, not a configured public tariff feed. Join connector tariff IDs with their provider party identity and evaluate applicable VAT, dimensions, time restrictions and rounding steps; unknown rules must prevent a complete-cost claim. [OCPI tariff specification](https://github.com/ocpi/ocpi/blob/2.2.1/mod_tariffs.asciidoc).

## Freshness, missing data and operational limits

Route estimates can be cached for five minutes; current traffic can change sooner. Toll estimates currently cache for ten minutes. Hotel rate cache defaults to 30 seconds and details to ten minutes from their original provider timestamp; an explicit refresh after expiry may consume a new budgeted request. Cached responses never renew observation age or hold inventory. These are implementation limits, not contractual caching permissions. Confirm rights before enabling each adapter.

PAN observations are evaluated against their source timestamp, not merely the download time. The app accepts a known connector state only within three minutes and marks missing, old, future or conflicting observations unknown. A fresh download is not proof of fresh occupancy. Static discovery may survive an outage with an explicit cached-data label. See [CHARGING.md](CHARGING.md).

Keep quote source, assumptions, observation/retrieval time, cache status, currency and exclusions visible. Unknown tolls, charging tariffs, hotel fees, detours or parking prevent a cheapest-total claim. The cost model can compare its disclosed supported components; it does not guarantee the actual trip bill to the cent.

## Self-hosted routing alternative

`deployment/compose.yaml` provides private OSRM; `deployment/compose.managed.yaml` is the small-budget managed option. Do not run both unintentionally. OSRM preprocessing needs more memory/disk than the downloaded map extract alone; runtime RAM follows generated graph size. The official published sizing example dates from 2021 and covers the planet, not current France. Benchmark the selected region, cross-border corridors, rebuild space, peak RAM and rollback graph before choosing hardware. [OSRM sizing](https://github.com/Project-OSRM/osrm-backend/wiki/Disk-and-Memory-Requirements).

A 16 GB CX43 with IPv4/backups is approximately €19.69/month; a 32 GB CX53 is €35.89. These are hardware budget examples, **not verified France graph fit**. Include temporary preprocessing compute and graph refresh operations. OSRM alone does not provide current traffic or monetary tolls.

The account/deployment procedure and exact credential switches are in [HERMES-HANDOFF.md](HERMES-HANDOFF.md).

## Restaurant discovery — bounded development source

[Restaurant discovery](RESTAURANT-DISCOVERY.md) defaults to OpenStreetMap/Overpass listings near a server-owned point on a fresh selected road. It has no paid account integration. The explicit ODS France preview below is a different development format, not automatic failover or a production-provider activation. Production defaults off; Hermes must select an owned/commercial HTTPS Overpass endpoint and explicitly set `TRIP_RESTAURANTS_ENABLED=true`, `TRIP_RESTAURANT_SOURCE_APPROVED=true`, `TRIP_RESTAURANT_ENDPOINT=https://…/interpreter`, positive `TRIP_RESTAURANTS_DAILY_LIMIT` / `TRIP_RESTAURANTS_MONTHLY_LIMIT` and an initialized private ledger. Shared public hosts are rejected in production. These switches are operator attestations, not proof of rights or live acceptance. [Persistent restaurant quotas](RESTAURANT-BUDGET.md) now bound attempts across restarts/local processes, with an effective daily ceiling of 38; pacing/cache remain process-local. Distributed limits, monitoring and privacy/source review remain open before hosting. Google venue ratings remain on the separate [experience roadmap](EXPERIENCE-ROADMAP.md#google-ratings-preferred-display-path).

### 29 October: ODS France preview — ordinary-emulator retrieval and recovery verified

`TRIP_RESTAURANT_FORMAT=ods-france` opts a **development** process into the fixed `public.opendatasoft.com` Explore API dataset `osm-france-food-service`. Leave `TRIP_RESTAURANT_ENDPOINT` unset for this format. The template/default stays `overpass`; ODS mode is disabled in production. No SLA, account activation or production coverage is implied. [Dated implementation and actual-source proof](MEAL-SOURCE-RESTORATION-2026-10-29.md) records ordinary beta7 in an owned Android emulator retrieving one real ODS listing: Chez Lucotte at Vandenesse-en-Auxois in the 12:00 search area, with zero at 12:45/13:30. Review/shortlisting worked; access attestation stayed unticked and no meal was inserted. This does not verify vegetarian menus, opening, rating or motorway-area suitability. The final native lookup/review/Ready flow passes, along with 3,342 core tests and 55 targeted browser groups. The physical Z Fold was disconnected; native IME and a new full-release performance run remain open. Earlier Overpass queue-full HTTP 502/private.coffee timeout evidence remains preserved.

One union GET covers at most 18 server-owned circles, 80 returned records globally and 12 exact-radius candidates per area, without pagination or a per-area request loop. An unrepresented empty area in a truncated union is unavailable/uncached, not `no-data`. Existing 7-second timeout, 128 KiB cap, 2-second spacing, 40 daily attempts/five-million-byte reservation and original 15-minute source expiry are unchanged. The production persistent-ledger rules above still apply to the approved Overpass path; this preview does not bypass them into production.

Actual captured metadata identifies **monthly** updates, processed **6 October 2026**; earlier cached weekly descriptions are stale. Retain OSM/ODbL and dataset attribution, monthly snapshot age and dataset-point provenance. No current openings, dietary menu assurance, meal prices, entrance or Google rating may be fabricated from a fresh download. The adapter does not consume an unrelated dataset-star field as Google reviews. Motorway discovery remains Overpass; this dataset does not supply rest areas. Rights, provider continuity, stable hosting, full-release performance and physical-phone acceptance remain open; the ordinary-emulator proof is limited to the recorded listing retrieval/review.
