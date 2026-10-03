# Miloroute — architecture and build plan

**Current status, 3 October 2026:** implementation resumed after user approval. The [capability matrix](CAPABILITIES.md) owns current delivery states and release gates; this document retains design rationale and explicitly future contracts. Older stage notes are historical.

[First guided Easy stage](GUIDED-TRIP.md) now connects the primary plan action to matching stop preparation and compact reviewed choices. Repeat the guided served check with authentic sources and signed phones; full profile/traveller acceptance remains open.

The [automatic finite trip search](AUTOMATIC-TRIPS.md) reuses overnight/fuel construction and private source registries. A separate internal 24-candidate kernel/service evaluates one closed universe together, leaving ordinary 3-candidate comparison unchanged. Source identity, deadlines, whole-party expenses, timing, reserve/capacity and global ranking survive candidate generation. No provider SDK/dependency or credential was added.

> Current navigation boundary: the web/PWA and native containers plan the trip; navigation apps calculate driving roads, times and turns. Google Maps is the primary handoff, with Waze, Apple Maps and basic Organic Maps per-leg alternatives. Organic Maps uses browser app links and native app-only HTTPS links, without an SDK, map binary pipeline or native-engine replacement. The tested live-controller prototype remains unexposed source history; labelled simulated replay remains optional. [Decision and contract](NAVIGATION-REUSE.md) supersede earlier embedded-navigation plans.


**Prepared:** 1 October 2026 · **Status:** staged design with a sample planner and bounded development provider integrations. This document distinguishes the implemented previews from production capabilities. The [capability matrix](CAPABILITIES.md) indexes current scope and exact evidence; the [delivery record](DELIVERY.md) preserves historical verification chronology.

## 1. Start with a useful planner

Build a responsive web application that works on desktop and mobile. The first slice uses Node's built-in server/test facilities and browser JavaScript without new runtime dependencies. It proves trip comparison, overnight alternatives, service-area selection, transparent money, and the Miloroute/Milo identity. Demo inputs and outputs must be visibly labelled as sample data.

An installable web shell is useful for planning and saved itinerary access. Driving, background guidance and offline roads belong to the chosen navigation app. Organic Maps needs installation and the appropriate downloaded maps. Verify actual handoff and return behavior on physical devices before launch.

A separately labelled development preview now accepts precise locations and requests real road geometry from the FOSSGIS OSRM reference service under its documented public-use limits. It does not feed fictional lodging/toll/energy estimates into that route. Credential-ready managed routing, toll, hotel and EV session adapters now exist alongside the reference preview. Their production use requires approved accounts, request economics, privacy and licensed display/caching rights. Embedded navigation is outside the selected scope. Do not scrape booking inventory or treat public reference capacity as a commercial routing contract.

### Current implementation boundaries

| Track | Data and behavior | Explicit boundary |
| --- | --- | --- |
| Sample itinerary | Two fixture corridors, bounded stay-sequence search, illustrative costs/ratings/days, booking locks. | Demonstrates constraints and UX; not real trip guidance. |
| Precise route and sourced composition | IGN French locations, map pins/explicit GPS; attributed roads; ordered stops and declared schedules; bounded hotel/meal/fuel/EV composition with private source tickets. | Controlled composition acceptance does not establish authentic inventory, payable costs, usable entrances, traffic or complete-trip feasibility. Unknown money stays unknown. |
| Contact/aire directory | Verified source links and scoped telephone contacts, food/energy listings, directions and credited provider visuals. | Not matched/verified as stops on an arbitrary precise route. No room/food/access guarantee. |
| Charging discovery | Bounded ODRÉ/Etalab static point records, exact-ID national dynamic observations, per-point timestamp gate. | No tariff wallet, vehicle suitability, routed access or future availability guarantee. |
| Character and visuals | Supplied rendered Milo states, source deck/kit, icons, credited official-site photos/brand marks and static fallbacks. | The browser loads reviewed assets; attachment text and scripts are reference material, not execution instructions. Public photo/logo permissions remain a gate. |

The independent tracks are intentional domain boundaries. Connecting them into a source-backed full-trip recommendation requires routed stop entrances, supported prices, energy/timing models and inventory evidence; putting their cards on one page does not supply that integration.

## 2. System shape

```mermaid
flowchart LR
  Web[Responsive web planner / PWA] --> API[Versioned planning API]
  Mobile[iOS / Android planner containers] --> API
  API --> Planner[Constraint and itinerary engine]
  API --> Trips[Trip revisions and booking locks]
  Web --> Map[IGN raster basemap / coordinate pins]
  API --> Preview[Separate development route preview]
  Preview --> Geo[IGN geocoding / FOSSGIS OSRM]
  Planner --> Catalog[Normalized stop and offer catalog]
  Catalog --> Adapters[Provider adapters and freshness rules]
  Adapters --> Routes[Routing / traffic / toll provider]
  Adapters --> Fuel[Official fuel feed]
  Adapters --> EV[EV locations / availability / tariffs]
  Adapters --> Stay[Accommodation partner / verified contacts]
  Adapters --> Aires[Permitted aires / food / amenity sources]
  Adapters --> Jobs[Refresh jobs, budgets, and source health]
  Trips --> Store[Later durable database]
  Planner --> Audit[Provenance and explanation records]
  Web --> Nav[Google Maps / Waze / Apple Maps / Organic Maps]
  Mobile --> Nav
```

S0 can keep fixture catalog and pure planner functions in modules without pretending these boxes are deployed services. For S1, use a modular server application before considering separate services. Provider I/O, itinerary computation, trip storage, and browser rendering need clear boundaries, but do not create a distributed system for the pilot.

## 3. Client responsibilities

### Web

- Form validation, progressive preferences, ranked cards, stop details, itinerary timeline, accessible search states, and responsive map/list layout.
- Local draft preferences with a versioned schema and “clear saved data.” Do not store API credentials or full location history in browser storage.
- Request identifiers and cancellation; ignore an older response after preferences change.
- Real refresh/provenance states; no fake percentages or time delays.
- Cache only the shell and explicitly permitted saved itinerary fields. Dynamic provider prices, booking pages, and sensitive API responses must not be cached blindly by a service worker.
- Manual origin/destination input even when device location is unavailable.

Geolocation requires a secure context and user permission in supported browsers. Service-worker background features are browser-controlled and unsuitable as a promise of continuous driving guidance. [MDN geolocation documentation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API), [PWA background operation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation). Checked 1 October 2026.

### Native planner containers

The SwiftUI/WKWebView iOS container and dependency-free Android WebView container reuse the web planner and API contracts. Their responsibilities are trusted-origin loading, explicit foreground location, sharing, haptics, local reminders and external-app handoff. Signed releases and physical-device acceptance remain release gates.

Keep planned stops in Miloroute. Export every ordered point through Google Maps parts or individual Waze/Apple/Organic legs, and let the traveller return to choose the next leg. The receiving app recalculates roads and times; it receives neither Miloroute's polyline nor its prices or reservation notes. Do not infer completed stops, downloaded maps or successful driving from a link click.

Map matching, voice, traffic, background guidance, offline routing and car-screen driving belong to the receiving app. An embedded SDK or Miloroute CarPlay/Android Auto application would require a separate future scope decision; neither is a prerequisite for this planner release.

## 4. Domain model

Use discriminated/explicit status fields rather than truthy/falsy defaults. A proposed production model:

| Entity | Essential fields |
| --- | --- |
| TripRequest | Origin/destination coordinates and resolved labels; departure instant and time zone; party/rooms; vehicle profile; budgets; driving and break limits; must-haves; soft preferences; arrival deadline. |
| VehicleProfile | Propulsion; fuel grade or compatible connectors; usable capacity; initial energy; consumption model/version; charge curve; reserve; toll class/dimensions when supported. |
| RouteLeg | Routed geometry/id; start/end/access nodes; distance; departure/arrival; duration interval; energy interval; restrictions; toll charge ids; provider/version. |
| Stop | Stable internal id plus source ids; type; actual entrance/parking coordinates; carriageway/access graph; individual amenities; operating windows; contacts; provenance. |
| LodgingOffer | Property/room ids; real night(s); party and children's ages; inventory scope; check-in/out; cancellation/payment terms; complete price components; offer expiry; booking handoff. |
| EnergyOffer | Fuel grade or connector; tariff/payment identity; compatible vehicle; unit fees; billing increments; availability observation; usable hours; quantity/power limits. |
| RatingEvidence | Source/scale/value; review count; observation date; permitted review-derived aspects; attribution; confidence. |
| ContactEvidence | Number/display format; official source/source id; checked time; business/outlet purpose; verification status. |
| BookingLock | Stop/date/party; confirmation method; agreed price if entered; check-in window; reference optional; cancellation deadline; traveller confirmation time; status. |
| Itinerary | Legs/stops; daily partitions; cost components; cash and consumption views; terminal energy; time/cost intervals; unknown fields; recommendation reasons; source coverage. |
| TripRevision | Request hash/version; selected itinerary; locked stops; generation time; assumptions; provider versions; change log. |
| ProviderResult | Data or typed failure; observed/fetched/expiry time; source scope; permission/attribution metadata; confidence; warnings. |

Field-level evidence is necessary. A property may have a trustworthy address, an old phone, unknown room availability, and an estimated parking charge at the same time.

Money values use currency + integer payable minor units. Store high-precision unit prices as scaled integers or decimal strings with documented scale. Billing increments and charge rounding belong to tariffs. Distances, times, and energy have named units; do not mix percentage state of charge with kWh. Dates use explicit local-zone semantics for stays and UTC instants for events. Never use midnight UTC as an implicit local hotel night.

## 5. Initial API contract

The runnable endpoints are documented in [shared/README.md](../shared/README.md).
The existing `POST /api/plan` remains a fixture-only operation. `GET /api/geocode`
and `POST /api/route` are separate provider-preview operations. Charging discovery
is `GET /api/charging?lon=2.35&lat=48.86&radiusKm=10`: numeric WGS84 longitude and
latitude, with optional radius defaulting to 10 km, permitted from 1 to 25 km;
duplicate or unsupported parameters are rejected. These adapters use strict query/
coordinate schemas, fixed upstream paths, no arbitrary service URLs or redirects,
bounded streamed bodies and timeouts, short memory caches and pending-request
coalescence. Excess requests return a typed `busy` result rather than an unbounded
queue. The route lane spaces upstream starts globally within the process at least
one second apart. Provider failures return no synthetic route or sample cost.

The UI presents addresses and map pins; provider coordinates remain in API/GeoJSON longitude/latitude order. It requires explicit candidate selection; edits invalidate the previous route. IGN search is France-only; map pins are available for international journeys. Foreground GPS is an explicit action, and reverse labels describe a nearby address while preserving the original point. A map point is a selected coordinate, not
evidence of a safe/legal entrance. OSRM snaps within a 1,000-metre radius, with
returned snapped-point evidence distinct from the original selections.

Public reference routing is disabled by `NODE_ENV=production`. Production supports managed TomTom behind credential/enablement/budget gates, or a fixed operator-owned `TRIP_OSRM_BASE_URL`; IGN search/reverse require the operator’s usage approval. `TRIP_GEOGRAPHY_ENABLED=false` disables geography, while `TRIP_REFERENCE_ROUTING_ENABLED=false` disables only development reference routing. Provider contracts, shared request budgets and operational acceptance still gate a public service; see [production configuration](PRODUCTION.md). Exact addresses are
not application log fields. IGN receives search text; FOSSGIS receives route
coordinates and states that its server logs requests. The route screen must link
attribution, provider policy and OpenStreetMap's correction page.

The current precise-route stop layer supports up to eight ordered stays/breaks. `public/trip-stops.mjs` validates only human labels/points, stay dates, party counts, E164 contact/public source and a user-reported planned/confirmed state. Manual IGN matches require selection; non-sandbox hotel Add stay never persists an offer or performs a booking. Only projected points reach `POST /api/route`; reservation metadata stays local. Stop geometry/order changes abort stale previews and invalidate their quote context. OSRM and TomTom route through all points and must return one valid distance/time leg per segment.

`assessTripDrivingDays` partitions those provider legs at overnight stays, retains breaks within a day and includes the final destination leg. It flags daily driving limits, date conflicts, missing schedule metadata and changed party counts without rewriting reservation notes. Break duration, opening/check-in windows, queues, range and legal entrances are not inferred. Removing/unconfirming a reported reservation, reordering an affected stop or resetting the trip requires explicit confirmation.

Precise drafts persist a whitelisted historical road/leg/stop snapshot, excluding provider tickets, inventory and quoted prices. Google exports split ordered points into conservative mobile-size chunks; share/copy preserve all chunks, while Apple/Waze offer every leg. This is route-aware manual planning, not the complete stop/energy candidate optimizer described below.

The implemented `trip-schedule.mjs` kernel adds an independent version-1 timing sidecar: explicit clock zone/start time plus stop-ID pause minutes or next-departure local timestamps. `trip-schedule-ui.mjs` binds assessment to the exact source waypoint order and existing departure date. Arithmetic uses UTC instants; every clock is displayed in the chosen pilot zone. Strict local-time round trips reject DST gaps/overlaps. Missing or conflicting timings block all subsequent clocks, including known later stay departures. The kernel bounds elapsed time to 366 days and modern pilot dates to 2020–2100. Storage preserves only explicit normalized assumptions; removing a stop prunes its row and new IDs start unset. Stop/provider schemas and routing fingerprints do not include timetable inputs. This does not model verified rest, venue time zones, opening/check-in windows, queues or activity overlap; those remain optimizer requirements below.

The following are **future production contracts**, not existing API aliases:

| Endpoint | Purpose | Important behavior |
| --- | --- | --- |
| `POST /api/plans` | Validate a trip request and generate a plan result | Versioned schema; bounded requests; typed no-feasible/partial/provider-unavailable responses. |
| `GET /api/plans/:id` | Retrieve completed/partial computation | Guest ownership token or authenticated authorization; no enumerable public private trips. |
| `GET /api/stops/:id` | Read permitted source-backed stop details | Never accepts arbitrary fetch URLs; field provenance and unknown states. |
| `POST /api/plans/:id/refresh` | Refresh volatile offers and recompute | New revision; preserve locks and highlight changes. |
| `POST /api/trips/:id/locks` | Record traveller-confirmed commitment | Explicit traveller action; no automatic booking/cancellation side effect. |
| `GET /api/source-health` | Return public capability/coverage health | No credentials or raw provider debug data. |

The current slice uses synchronous bounded endpoints and pure shared fixture calculations. Keep domain calculations separate so tests exercise them without a browser/server. Do not build a job queue until provider latency or optimizer runtime requires it.

For a later asynchronous planner, return request status and partial capability results, allow cancellation, cap compute time, and provide the best valid results found with a disclosed search limitation. A progress stage is an actual job phase, never an invented completion percentage.


## Credential-ready integration stage

The implemented modular server includes TomTom road/traffic estimates, LiteAPI hotel rates/details, TollGuru complete-polyline toll estimates and Chargeprice session estimates. They have no new package dependencies. Credentials alone do not enable spending: explicit provider flags, positive daily/monthly caps and a preinitialized private durable ledger are required. Hotel search-only commercial approval and Chargeprice mapping/display/cache permissions are separate account gates. [Provider choices](PROVIDERS.md) and the [Hermes handoff](HERMES-HANDOFF.md) contain current configuration.

The precise planner obtains opaque short-lived server tickets for roads, overnight search anchors, returned hotel IDs and discovered charging stations. Clients cannot substitute arbitrary polyline geometry or hotel IDs in billable endpoints. Hotel totals require matching requested room/adult/child occupancy; incomplete fees or public selling prices remain unknown. Driving-cost arithmetic uses rational integer cents, user energy assumptions and comparable toll estimates. Unknown components prevent a cheapest-total claim. This comparison excludes stays, food, parking and charging-route feasibility. Overnight areas are approximate distance-spaced anchors rather than verified accessible stays or time-feasible daily itineraries.

Provider quotes are not placed in saved trip drafts or the service-worker cache. Chargeprice result caching defaults off; a licensed exception is required. Future departure controls affect toll pricing; road comparison durations come from the existing route preview. Production managed readiness checks the routing budget without paid upstream probes. Configuration readiness remains distinct from upstream verification and full-product readiness.

## 6. Provider selection and integration

### 6.1 Trial matrix

| Capability | Candidate and verified fact | Trial and production gate |
| --- | --- | --- |
| Route geometry/time/traffic/tolls | HERE toll API is one candidate. Its documentation identifies fare factors and best-effort costs; toll details add transactions. [Official guide](https://docs.here.com/routing/docs/routing-v8-tolls-for-route). | Compare named French routes and vehicle classes against operator tariffs. Measure alternative diversity, traffic accuracy, route import, restrictions, billing, caching, mixed-map use, and SDK compatibility. |
| Fuel | France's official open-data feed is free/open under its stated Open Licence; feed refresh is distinct from station observation time. [Official page](https://www.prix-carburants.gouv.fr/rubrique/opendata/). | Parse documented payloads, validate coordinate units/grades, ingest shortages, deduplicate, preserve timestamps, and test actual corridor completeness. |
| EV locations | National IRVE resources contain static/dynamic data. [National access point](https://transport.data.gouv.fr/datasets/beta-bases-nationales-des-points-de-recharge-pour-vehicules-electriques-en-france-irve). | Audit operator coverage, station/stall ids, licenses, validity and age. Static charger existence cannot be reused as a live status. |
| EV availability | TomTom updates observations typically within minutes. [Availability documentation](https://docs.tomtom.com/ev-charging-stations-availability-api/documentation/ev-charging-stations-availability-api/ev-charging-stations-availability). | Verify covered operators/identifiers; do not infer future availability or tariffs. Set stale rules and reachable backups. |
| EV tariffs | Operators/eMSPs or authorized tariff aggregator; OCPI is a candidate interchange format. [OCPI specification repository](https://github.com/ocpi/ocpi), [tariff module](https://github.com/ocpi/ocpi/blob/2.3.0/release/core/mod_tariffs.asciidoc). | Negotiate actual data access and pin each negotiated version. A published protocol is not free access to operator data; versions and supported modules differ. Reconcile session invoices. |
| Lodging | Booking.com requires managed affiliate access; redirect is documented and embedded orders require approval. [Prerequisites](https://developers.booking.com/demand/docs/getting-started/prerequisites), [integration tutorial](https://developers.booking.com/demand/docs/accommodations/accommodation-tutorial). | Secure partner permission/credentials before coding against production; sandbox approval path; dates/occupancy quotes; terms and cancellation. Contact-first stays remain unconfirmed inventory. |
| Lodging full price | Booking.com models price and additional charges; conditional/incalculable charges require honest handling. [Pricing guide](https://developers.booking.com/demand/docs/accommodations/prices-accommodations). | Display complete eligible price, fees and unknowns; verify price at handoff. Do not treat a room teaser price as the party's payable total. |
| Phones, ratings, place details | Prefer optional attributed Google Places UI Kit venue details for the current map; a new EEA-billed ordinary Places API integration has map/permitted-use restrictions. [EEA guidance](https://developers.google.com/maps/comms/eea/places), [experience roadmap](EXPERIENCE-ROADMAP.md). | Validate exact venue identity and account/display rights before enabling. Keep provider content outside saved drafts and derived ranking unless separately permitted. A returned phone is not verified reachable. |
| Aires and food | Authorized operator feed, licensed POI source, or a maintained permitted pilot directory. [ASFA directory](https://www.autoroutes.fr/fr/aires-de-service.htm) provides an example of consumer information. | Obtain redistribution rights; map direction/access; verify outlet-level hours, dietary evidence, contacts, and update ownership. Do not assume the directory is an API. |
| Basemap and offline | Paid/contracted tile provider or appropriately operated own infrastructure. OSM's public tile policy forbids bulk/offline download of its standard tiles. [Tile policy](https://operations.osmfoundation.org/policies/tiles/). | License/attribution/caching and offline rights separately from the open road dataset; capacity/load test. Do not put public OSM tiles into a bulk service-worker cache. |

All references in this matrix were checked on **1 October 2026**. The matrix lists candidates; no credential, contract, completeness percentage, rate, or production coverage is represented as established. Recheck terms and API versions during integration and record the decision in an architecture decision record.

### 6.2 Adapter boundary

Each adapter accepts validated domain inputs and returns normalized typed results. It owns provider field mapping, units, identities, deduplication, observation times, attribution, and typed failure translation. The planner does not inspect arbitrary raw supplier JSON. Do not normalize away meaningful uncertainty.

Keep server-side secret keys out of the browser and git. Public map tokens need provider-supported restrictions and minimal scopes. Use outbound provider allowlists, timeouts, response size limits, schema validation, and request budgets. Never accept an arbitrary URL from a place record as a server fetch target.

Before adding a provider, record permitted uses: map display, non-map display, ratings/photos, contact retention, caching TTL, offline, sharing/export, derived rankings, AI summarization, user deletion requirements, region terms, and attribution. Provider-specific restrictions can make a seemingly convenient hybrid stack unsuitable.

### 6.3 Implemented development providers and visual assets

The official [IGN geocoding guide](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/) documents `data.geopf.fr/geocodage/search` and a 50-requests/second/IP ceiling. This app uses explicit five-candidate search, conservatively spaced to 100 ms per process. [FOSSGIS usage and privacy](https://routing.openstreetmap.de/about.html) specify attribution, a valid user agent, at most one request/second and no heavy usage. These references were checked on 1 October 2026. The implementation supports bounded local inspection, not a service uptime or commercial-capacity claim.

The dependency-free map renderer projects WGS84 into Web Mercator and fetches only visible Plan IGN WMTS tiles, capped at 25 per viewport. It draws provider geometry rather than a guessed connection between points. Panning, zoom controls and keyboard/pointer pin selection change coordinates without automatically requesting routing. Attribution is visible. Cross-origin map tiles and property imagery are not added to the offline shell or bulk-downloaded.

Static charging discovery queries the ODRÉ consolidated IRVE directory around a point with a 1–25 km radius, bounds upstream rows to 100 and display stations to 12, preserves source IDs and reported update fields, and reports truncation. Station distance is straight-line. French bounding-box coverage and provider outages have explicit states. Published opening/tariff/access descriptions are observations, not guarantees or machine-valid payable prices.

The national dynamic feed is fetched separately and joined on exact charging-point IDs. It preserves observation timestamps; invalid IDs/timestamps/statuses are rejected. An observation is displayed as available/occupied only when no older than **three minutes**, non-future and non-conflicting, with the reported operating/occupation status. Everything else is unknown, including an ID absent from a successfully retrieved feed. Static-cache freshness does not determine dynamic status. `TRIP_DYNAMIC_CHARGING_ENABLED=false` disables these reports. No station-wide availability is inferred from one point, and connector-level observations do not prove vehicle/payment compatibility.

The supplied deck and motion kit live under `design/mascot`; reviewed renders are optimized for browser playback under `public/assets/mascot`. The web client does not execute package scripts or require a WebGL character viewer. Motion state follows actual UI events: welcome, request processing, saved confirmation and recovery. Reduced-motion, manual pause, visibility/offscreen suspension, non-looping event clips and static fallback govern playback.

The provider-visual registry stores official image/mark URLs, source pages, credits, checked dates, associations and permission status. HTTPS hosts are allowlisted in the rendering helper and CSP. Real logos are shown only for supported directory associations; missing or failed assets retain readable names/icons. Hotel photos describe the property, not a specific booked room. Remote reference availability and credits do not establish public reproduction rights or sponsorship; obtain the required rights before a public pilot.

## 7. Itinerary engine

### 7.1 State

A search label contains:

```text
(node/access point, current instant, local trip day,
 energy remaining, driving since last qualifying break,
 daily driving, elapsed day length, accumulated cost,
 fulfilled/unknown requirements, selected stops, booking locks,
 tariff/session state, confidence/scenario bounds)
```

The graph includes legal directed road legs and candidate activities: drive, wait, refuel, charge, break, meal, stay, or combined compatible activities. Include the destination reserve and arrival window in the terminal state.

A lodging action is feasible only for the correct local night, room/party capacity, check-in arrival window, check-out/departure assumptions, and required amenity evidence. Overnight time must advance to the actual next departure and reset only the daily/continuous counters defined by the user's rest model. A ten-minute meal is not automatically a qualifying reset for any arbitrary break constraint.

### 7.2 Candidate generation

1. Resolve origin/destination and produce several distinct corridor routes under broad toll preferences.
2. Find break/overnight windows using routed travel time, not kilometres alone.
3. Discover candidate stops near reachable access nodes; prioritize legal direction, useful combined services, and data confidence.
4. Request route legs and volatile availability only for bounded promising candidates to control latency and bills.
5. Revisit corridor choices when a valuable stay/energy stop changes the whole-trip tradeoff.

A route-first shortlist is acceptable in S0/S1 if described as a heuristic. It is not proof of a global optimum: the best itinerary may use an initially excluded road. For a supported production corridor, widen alternatives or explicitly report search bounds when a feasible candidate cannot be found.

### 7.3 Search and ranking

The implemented [overnight journey assembler](OVERNIGHT-JOURNEYS.md) covers explicitly selected one/two-night combinations on existing source stopping areas without placeholder stays. A session-only collector binds each exact night's prior hotel search to its original road/area/guest context; preparation routes up to three complete proposals, preserves existing stops/locks and publishes atomically after freshness checks. It reuses finite basic comparison and leaves unknown energy/tolls/feasibility visible. This advances candidate construction but does not implement automatic alternative-corridor/energy graph search described below.

Use label-setting dynamic programming with conservative bucketing of time/energy or a bounded beam over a candidate graph. Enforce hard constraints during expansion. Prune dominated labels only when their future-relevant state is compatible: node, day/window, energy, break counters, locks, tariff/session effects, and evidence obligations. A cheaper label with less energy or a later closed check-in cannot automatically dominate another.

Maintain a Pareto set on complete-trip money, elapsed time, day balance, preference fit, and reliability. Do not collapse the frontier to one hidden weight. Then select distinct views for cheapest, recommended, and experience. The chosen recommendation must generate structured reasons from actual differences, not generic AI text.

Charge/refill quantity is a decision variable. Use selected charge targets/energy buckets initially; constrain by capacity, consumption interval, connector, charge curve, power availability, fee structure, and reserve. Step rounding on a tariff is distinct from energy discretization. Validate approximations against exhaustive small graphs before expanding support.

### 7.4 Robustness

Evaluate a disclosed base scenario and conservative stress scenarios for consumption, time, queues, and unconfirmed charges. Label uncertain amenity inventory separately rather than assigning it a fake probability. Keep reachable fallback energy nodes under the conservative reserve model.

The first implementation can rank a finite fixture set with explicit constraints and interval arithmetic. Later production code may approximate a larger graph; its result must say “best found among supported alternatives,” unless there is an actual optimization guarantee.

## 8. Cost and time accounting

Cash cost:

```text
cash = energy purchases + tolls + stays + selected meals
     + parking + mandatory known fees + selected optional costs
```

Consumption view:

```text
consumption cost = value of energy consumed over the trip
                 + non-energy trip costs
```

Do not add both full energy purchases and consumed-energy value to one total. For cash comparisons, enforce equivalent terminal reserve or show a terminal-inventory adjustment separately. Keep initial inventory valuation and any existing subscription assumptions visible.

Unknown mandatory charges produce `incomplete: true` and a list of unknown components. A lower bound is not a complete total. Intervals preserve low/base/high assumptions, with supplier-confirmed charges exact at their observed time. Normalize currency only with a source/date and preserve the original payable amount.

Time accounting includes driving, routed detours, queues, parking/walking, check-in, breaks, charge/refill, wait for opening, and overnight duration. Combine only overlapping tasks supported by the site's layout/process. Display driving time, elapsed travel duration, and daily schedules separately. Crossing time zones or daylight-saving transitions requires instant arithmetic with local display.

## 9. Freshness, failure, and offline

Set provider-specific policies based on actual data/contract behavior; do not invent one universal “real time” TTL.

| Data | Refresh behavior |
| --- | --- |
| Route/traffic | At planning and meaningful route/departure changes; reevaluate during native driving subject to budget/lifecycle. |
| Fuel | Scheduled feed ingestion with original station timestamps; preserve feed failure state and outage time. |
| EV availability | At plan selection and near arrival when supported; otherwise display observation age and unknown status. |
| EV tariff | Versioned schedule/fees/payment identity; refresh before charging recommendation/handoff. |
| Stay offer | Request for real night/party; respect offer expiry; refresh before handoff and after material itinerary changes. |
| Contacts/amenities | Source-specific scheduled checks; urgent correction path; label stale/missing essential fields. |
| Rating | Source update rules and attribution; do not pretend review-derived qualities are live observations. |

Timeouts should yield partial results when useful. Each plan response reports capability coverage, failed providers, remaining unknowns, and whether ranking is complete. Circuit breakers/backoff prevent repeated failures from causing costly cascades; respect supplier rate limits. Do not silently replace live data with fixture records.

Offline saved itineraries include timestamps, commitments, permitted contact data, and explicit unavailable live functions. Offline navigation depends on the receiving app and its downloaded maps; Miloroute does not supply offline roads. No connection must not convert unknown charger status to available.

## 10. Bookings and change control

Implement a state machine:

```text
discovered -> priced or contact-only -> selected -> handoff/call started
           -> user/provider confirmed -> locked -> completed
                                          -> cancellation requested
                                          -> cancelled only after confirmation
```

Do not infer a completed booking from redirect telemetry. Refresh uses a new trip revision and preserves locks. Highlight changes in room price, tolls, arrival, and next-day reserve. Cancellation must display terms, deadline/time zone, and confirmation method. Provider-native cancellation is later scope only with approved integration and explicit user action.

## 11. Security and privacy before public use

- Validate request sizes, numbers, enums, coordinate ranges, dates, currency, room/party limits, and planning complexity. Prevent prototype pollution/injection where user/provider strings enter UI; use safe text rendering.
- Limit server static files to the public directory; reject traversal and symlink escapes. Do not expose `.git`, docs with secrets, credentials, or source dumps through arbitrary paths.
- Authenticate and authorize saved trip/lock operations; use opaque identifiers and guest capability tokens when accounts are absent. Separate share links from ownership credentials.
- Use TLS, security headers appropriate to the eventual map/provider stack, secure cookies if introduced, and server log redaction.
- Collect only data needed for requested use. Store live location only for the active navigation purpose; use coarse aggregate analytics where possible.
- Explicitly separate device permissions, trip sharing, analytics, and advertising choices. Avoid advertising location resale as the business model.
- Define retention/deletion/export and third-party processor records before accounts and location sharing. Assess whether a DPIA is required for the actual tracking design; a product privacy review decides this, not the demo.

[CNIL mobile geolocation guidance](https://www.cnil.fr/fr/geolocalisation-applications-mobiles-quelles-regles) explains why an OS location permission alone is not blanket authorization for unrelated uses. Checked 1 October 2026.

## 12. Verification plan

### S0

Use built-in Node tests for the meaningful pure calculation/constraint boundaries. Verify server request validation and public-file restrictions. Perform browser checks at desktop and phone widths for the actual planning flow, option switching, empty states, cancelled/superseded search, data labels, keyboard access, reduced motion, and long labels.

Required invariants include:

1. Unknown money is never equal to free money; complete cheapest ranking excludes incomplete totals.
2. Total known components reconcile to the displayed known subtotal in the correct currency.
3. Selected stays obey day limits or show explicit infeasibility; edits do not leave stale totals.
4. A must-have with unknown evidence is not classified as satisfied.
5. Fixture data never acquires a live/verified-provider label.
6. A fake phone cannot become a call action; a sourced phone remains tied to the correct business.
7. A high-scoring inaccessible/opposite-carriageway stop cannot win a feasible ranking.

If a feature is not in S0, test it at its milestone rather than writing tests that merely assert nonexistent UI copy.

### Live-provider stages

Use adapter contract tests with scrubbed permitted fixtures, unit tests for units/timestamps/field status, source-outage simulation, and end-to-end tests of quote refresh and locks. Check actual trips on named corridors against operator/pump/session/hotel evidence. Live API success does not prove route correctness or full coverage.

For the optimizer, use exhaustive small-graph oracles, property/invariant tests, boundary cases near closing/check-in times, tank capacity/reserve, multi-room occupancy, overnight charging failures, daylight saving/time zones, and non-additive tariffs. Benchmark plan latency and provider cost at realistic candidate counts.

### Native stage

Test physical iOS and Android devices with permission denial/revocation, background/locked-screen use, calls/audio interruption, tunnels/poor GPS, data loss/recovery, battery constraints, route changes, and active booking locks. Verify actual receiving-app destinations, ordered legs, guidance and return behavior. Embedded Miloroute voice/lane navigation is outside the selected scope. Car-screen integration remains a separate future feature; simulator success alone cannot establish supported real-car behavior.

No production claim can be made solely from a static screenshot, a web manifest, or unit tests of sample arithmetic.

## 13. Milestones and gates

| Milestone | Deliverable | Exit evidence |
| --- | --- | --- |
| M0: foundation | Docs, provisional identity, responsive sample planner, pure ranking/cost logic, accessible truthful search states. | Automated boundary tests + browser walk-through; README states sample-data limitations and exact supported inputs. |
| M1: provider trials | Candidate API contracts, license/attribution matrix, request-cost model, route/fuel/toll/contact samples. | Verified named corridors; approved access; secrets excluded; unsupported fields explicit. |
| M2: closed planner pilot | Source-backed routes and aires; stay alternatives with partner offers or verified contact workflow; booking locks. | Real traveller journeys, quote refresh, negative/unknown tests, correction support, privacy review. |
| M3: EV pilot | Supported vehicle/operator/tariff set, charge targets, freshness and reserve-compatible alternatives. | Invoice reconciliation and real charging trips under base/stress assumptions; no unsupported model claims. |
| M4: native planner beta | Signed iOS/Android containers, explicit device capabilities and ordered external-navigation handoff. | Physical-device trips; absent-app, permission, lifecycle, return and Organic Maps preparation checks; platform gates. |
| M5: public planner launch | Coverage page, business disclosures, incident/support process and measured provider economics. | Store/hosting acceptance, planner UX verification, source rights and sustainable per-trip costs. Receiving apps own car-screen driving. |

Durations require staffing, partner access, and provider trials; this document does not invent a delivery date. Track functional progress against gates and unresolved evidence rather than percentage-complete claims.

## 14. Operations and decision records

Before a live pilot, assign ownership for provider credentials/licensing, wrong phone/amenity corrections, booking handoff support, energy-model calibration, source outages, and content moderation. Publish capability coverage and support contact.

Measure plan completion, partial results, source age, unknown essential fields, recommendation reasons, quote discrepancies, failed confirmations, CPU/provider requests, and cost per plan. Logs should identify calculation/source versions without storing exact raw travel history by default.

Record provider and native strategy decisions in short ADRs with constraints, rejected options, tested evidence, and untested gaps. Pin versions/contracts only after evaluating current official documentation. Future commits should follow the repository's Lore commit protocol.

## Implemented mobile delivery decision

The present browser shell remains dependency-free and map-led. Established map apps own driving guidance through explicit handoff. The iOS 16.4+ SwiftUI/WKWebView and Android containers add foreground location, sharing, haptics and explicit local reminders without installing a third-party bridge dependency. Production origins are pinned and unset by default; signed releases and physical-device acceptance remain open. Preserve address/pin semantics, provider uncertainty and the domain planner when changing either container. See [mobile](MOBILE.md), [native](NATIVE.md) and [production configuration](PRODUCTION.md).
