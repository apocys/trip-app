# Planning API contract

The server runs on Node.js 22+ without dependencies. `shared/planner.mjs` is also
browser-compatible. All planning fixtures are fictional and always labeled demo.
Real contact-directory records and reported fuel prices are separate integrations.

## Precise locations and provider route previews

These endpoints are separate from the fictional `/api/plan` cost model. A real
route preview never inherits the sample corridor's toll, stay, fuel, or charging
prices. The client must explicitly request a preview and display the attribution.

### GET `/api/geocode?q=73%20avenue%20de%20Paris%20Saint-Mand%C3%A9`

Searches the official IGN Géoplateforme address/place indexes, **France coverage**.
The current documented endpoint is `https://data.geopf.fr/geocodage/search`, not
an arbitrary client-supplied service URL. Query: one `q`, 3–200 characters; control
characters and URL queries are rejected. This implementation uses explicit
search (`autocomplete=0`), five candidates maximum. For international addresses,
place a map pin until a contracted international search provider exists.

```js
{
  status: 'ready' | 'no-results' | 'busy' | 'unavailable' | 'disabled',
  candidates: [{ id, label, coordinates: [longitude, latitude],
                precision: 'address' | 'place', score: number | null, source }],
  coverage: 'France', source: { name, url, attribution },
  fetchedAt: string | null, fromCache: boolean, disclosure,
  // For busy responses only: retryAfterMs. Failures may include a safe message.
}
```

The user selects a candidate and checks its address and map pin. A geocoded point is not
a guarantee of an accessible entrance, exact building, car park, or safe stopping
place. Never silently choose the first match. Queries are sent to IGN; do not put
addresses into application logs or analytics events.

### POST `/api/route`

Content type `application/json`, maximum body 16 KiB. Required fields are `origin` and `destination`; optional `waypoints` is an ordered array of at most eight points. No other top-level fields are accepted:

```json
{
  "origin": { "label": "Departure", "coordinates": [2.3522, 48.8566] },
  "destination": { "label": "Arrival", "coordinates": [7.2619, 43.7102] },
  "waypoints": [
    { "label": "Selected overnight address", "coordinates": [4.8357, 45.7640] }
  ]
}
```

Coordinates must be two finite JSON numbers, longitude −180…180 and latitude
−90…90; strings and extra values are rejected. Labels are 1–240 characters.
Origin, each waypoint and destination accept only `label` and `coordinates`;
reservation notes, party/dates, supplier IDs or prices must not be sent here.
An absent or empty waypoint array remains a direct road preview. Coordinates/order
form the route cache identity; changing stops requires a new preview.
The fixed FOSSGIS OSRM car-profile endpoint can return up to three alternatives;
alternatives are not guaranteed. Snapping is limited to 1,000 m per selected point;
display any returned `snappedPoints` to show the difference from selected points.

```js
{
  status: 'ready' | 'no-route' | 'busy' | 'unavailable' | 'disabled',
  dataMode: 'provider-reference', origin, destination, waypoints,
  routes: [{ id, distanceMeters, durationSeconds,
             legs: [{ distanceMeters, durationSeconds }],
             geometry: { type: 'LineString', coordinates: [[lon, lat], ...] },
             guidance: { status: 'ready' | 'unavailable', steps: [/* below */] },
             tolls: { status: 'unknown', costCents: null },
             fuelCostCents: null, chargingCostCents: null }],
  snappedPoints: [{ coordinates: [lon, lat], distanceMeters: number | null }],
  traffic: 'unknown' | 'provider-estimate', source: { name, url, attribution, fixMapUrl },
  fetchedAt: string | null, fromCache: boolean, disclosure
}
```

For a nonempty waypoint request, both OSRM and TomTom must return exactly
`waypoints.length + 1` valid distance/time legs in travel order; malformed or
missing legs fail the preview rather than inventing metrics. Direct previews may
return an empty leg list when the provider lacks it. OSRM snapped points follow
origin, each waypoint and destination; malformed or missing stop-route snaps fail
the preview. TomTom currently returns an empty snapped-point list.

Distance and duration are rounded provider estimates, not a guaranteed live ETA.
Fresh routes with validated guidance can launch secondary labelled road replay;
missing/invalid guidance disables replay without discarding valid preview geometry.
Current navigation delegates to external apps; live embedded driving is not exposed.
Unknown prices remain `null`; no fictional cost fallback or synthetic direct-line
route is returned on failure. Development reference coordinates are sent to
FOSSGIS; its public server logs route requests. Link both the source policy and
“fix the map” from the rendered route.

### Provider guidance, replay and retained foreground prototype

OSRM is requested with `steps=true`; the optional TomTom route request uses
`instructionsType=coded`. `server/guidance.mjs` normalizes provider instructions:

```js
{
  legIndex, stepIndex, name, ref, destinations,
  distanceMeters, durationSeconds,
  geometry: { type: 'LineString', coordinates: [[lon, lat], ...] },
  maneuver: { type, modifier, location: [lon, lat], bearingBefore, bearingAfter, exit },
  lanes: [{ indications: ['straight', 'right'], valid: true }]
}
```

Leg/step indices are ordered; each leg has departure/arrival and metric totals
consistent with the route. Step geometry, maneuver locations and adjacent endpoints
are validated. Road text is bounded to 240 characters and rejects control/bidi
characters. At most 2,000 steps, 20,000 unique step points, 100,000 total step
coordinates and 20,000 overview points are accepted. OSRM lanes come only from
the first intersection at the maneuver, at most 16 lanes with allowlisted
indications; later intersection lanes are not attached to the current turn.
TomTom normalizes recognized codes and step slices from its indexed polyline;
unknown instructions fail guidance closed. Empty lane lists and null bearings/exits
remain unknown, not invented. No speed limits are supplied.

`createDrivingSession(route,{simulated,waypointLabels})` in
`public/driving-engine.mjs` validates the normalized route before accepting fixes.
`update({coordinates,accuracyMeters,timestamp,headingDegrees?,speedMetersPerSecond?,simulated?},{now})`
returns estimated progress, matched/raw car position, current/next instruction,
remaining driving distance/time, fix status and waypoint/arrival state. A live
fix must be no older than 15 seconds, no more than two seconds in the future and
accurate within 35 m. Forward-window, jump, heading and ambiguity checks prevent
unreliable fixes from advancing route progress. Three eligible off-route fixes
spanning at least three seconds can request rerouting; ambiguous fixes do not.
`continueWaypoint()` is explicit and cannot skip future legs; `stop()` terminates
the session.

The product exposes only secondary labelled replay through `public/driving-ui.mjs`,
on a fresh (at most fifteen-minute-old) precise route after a tap. The following
continuous-GPS behavior remains retained prototype code/tests, with no live launch
in the product UI: browser `watchPosition` or trusted native `locationWatch`
supplies continuous foreground fixes; voice is optional and local-only. Pause,
End and hidden-page transitions cancel watches/replay/reroutes and require explicit
Resume. Reroutes use `POST /api/route` with current reliable origin and all remaining
stops, a 20-second client deadline, 30-second automatic cooldown and at most six
automatic attempts; manual retries have a five-second cooldown. Server paid budgets
remain authoritative. Labelled 6× replay uses explicitly simulated fixes, starts
no GPS and performs no reroutes. Driving guidance is ephemeral and excluded from
saved historical road snapshots. See [replay/prototype limits](../docs/DRIVING.md).

### External-navigation export

`buildNavigationHandoffs()` in `public/navigation.mjs` preserves confirmed places
in Google overlapping parts and ordered per-leg links. Google Maps and Waze are
the primary navigation choices, with Apple Maps and basic Organic Maps alternatives.
Organic Maps links use `https://omaps.app/route` with ordered `sll`, `saddr`, `dll`,
`daddr`, `type=vehicle` parameters; both endpoints require confirmed coordinates,
serialized latitude first. A missing point or overlong URL returns `organicUrl:null`
for that leg. The current native parser/iOS adapter supports the basic two-point
form used here; documented v2 multi-point support is not assumed. No SDK or map
binaries are installed/reused. The external app recalculates its own roads/times;
Miloroute geometry and prices are not transferred. Installed app/regional map
availability and opening behavior need physical-device acceptance. See
[mobile export bounds](../docs/MOBILE.md#navigation-handoff).

### Development boundary and request safeguards

Both new providers default enabled on this server's **loopback-only development**
listener. `TRIP_GEOGRAPHY_ENABLED=false` disables both;
`TRIP_REFERENCE_ROUTING_ENABLED=false` disables OSRM only. `NODE_ENV=production`
disables both default providers regardless of those environment flags. Replace
them through `createApp({geographyProvider})` with an approved production adapter,
contract, attribution/privacy review, distributed rate limits and access controls
before exposing a production service. A public reference server is not a scalable
commercial navigation backend or a service availability guarantee.

All upstream origins/paths are fixed in code. Redirects are rejected; timeouts are
seven seconds including the streamed body; limits are 256 KiB geocoding and 8 MiB
routing including maneuver geometry. Geometries are validated and capped at 20,000 points per alternative.
In-memory caches expire after five minutes with at most 100 entries; identical
pending requests coalesce. A process-global lane rejects excess requests with
`busy` rather than queues: starts are spaced at least one second for OSRM (the
public policy maximum), and 100 ms for IGN (below its 50 requests/sec/IP ceiling).
Busy HTTP responses carry `Retry-After: 1`; structured result statuses otherwise
use HTTP 200. Input errors use the standard HTTP 400 error envelope. Concurrent
processes require a shared limiter before any wider deployment. No search or
route results are persisted, and expired cache data is not served after failure.

Official documentation verified 2026-10-01:

- [Organic Maps API](https://omaps.app/api) and [current route parser](https://github.com/organicmaps/organicmaps/blob/master/libs/map/mwm_url.cpp): basic installed-app two-point route handoff; v2 multi-point support is not assumed.

- [IGN geocoding API and current endpoint](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/), [OpenAPI schema](https://data.geopf.fr/geocodage/openapi.yaml), [IGN terms](https://cartes.gouv.fr/cgu/).
- [FOSSGIS reference server usage and privacy](https://routing.openstreetmap.de/about.html): attribution, valid user agent, one request/second, no scraping/heavy usage.
- [OSRM route API](https://project-osrm.org/docs/v5.24.0/api/): alternatives, GeoJSON geometry, steps/maneuvers/lanes, snapping radius, `NoRoute`/`NoSegment` statuses.
- [TomTom coded guidance](https://docs.tomtom.com/routing-api/documentation/tomtom-maps/v1/guidance-instructions): provider instruction fields and codes; account/display entitlements remain unverified.

Deterministic coverage is in `tests/geography.test.mjs`: strict fields/coordinates,
fixed upstream origins, schema/geometry checks, cache/coalescing/spacing, disabled
providers, failure/no-route, streamed size/time limits, cross-origin rejection and
HTTP injection attempts. One live public-landmark lookup and one Paris–Lyon route
preview returned real geometry on 2026-10-01; that is a point-in-time check.

## Local precise-trip stop records

These are browser draft records, **not a booking or server reservation API**. `public/trip-stops.mjs` accepts up to eight unique strict records:

```js
{
  id, point: { label, coordinates: [longitude, latitude] },
  kind: 'stay' | 'break', reservation: 'planned' | 'confirmed',
  checkin: 'YYYY-MM-DD' | null, checkout: 'YYYY-MM-DD' | null,
  phone: '+33123456789' | null, sourceUrl: 'https://public-property.example/' | null,
  party: { adults, children, rooms } | null
}
```

Only these fields are accepted. Dates must both be absent or form a valid increasing calendar interval. Party limits are adults 1–6, children 0–4 and rooms 1–3; counts do not retain child ages. Phone values must be E164. Sources must be public HTTPS without credentials or token/offer/reservation/price parameters. Stops cannot contain supplier inventory, quote tickets or prices. `confirmed` records only the traveller's explicit report, not provider confirmation.

`tripWaypointPoints()` projects only label/coordinates for routing. Geometry/order changes invalidate pending roads and quote context, while reservation/contact metadata alone does not change the road identity. `assessTripDrivingDays()` needs one valid provider leg per segment; it aggregates breaks, splits at stays and includes the final destination segment. Unknown metrics remain unknown. Daily driving/date/party warnings do not infer opening windows, arrival time, rest duration, energy feasibility or booking acceptance.

`roadSnapshotForStorage()` whitelists road geometry/legs and local stops, removes maneuver guidance and expiring provider tickets/quoted costs/inventory, and keeps saved snapshots historical. Reopening retains notes; a fresh explicit road recheck supplies a new quote context. The service worker caches the shell, never these API results.

## POST `/api/plan`

Content type: `application/json`. Maximum body: 16 KiB.

```json
{
  "routeId": "paris-barcelona",
  "departureDate": "2026-10-04",
  "departureTime": "08:00",
  "party": { "adults": 2, "children": 0, "rooms": 1 },
  "vehicle": {
    "kind": "petrol",
    "consumptionPer100": 6.5,
    "fuelPriceCentsPerUnit": 190,
    "startingEnergyPercent": 80,
    "capacity": 55,
    "arrivalReservePercent": 10,
    "connector": "ccs2"
  },
  "preferences": {
    "maxDailyDrivingHours": 6,
    "maxContinuousDrivingMinutes": 120,
    "overnightBudgetCents": 18000,
    "totalBudgetCents": null,
    "maxOvernightStops": 3,
    "foodPreferences": ["vegetarian"],
    "requiredAmenities": ["parking"],
    "serviceAreaAmenities": ["toilets"],
    "fuelType": "petrol",
    "requireEvCharging": false,
    "avoidNightDriving": false
  },
  "selectedStays": [],
  "dataMode": "demo"
}
```

Supported corridors: `paris-barcelona`, `paris-nice`. `origin: "Paris"` and
`destination: "Barcelona" | "Nice"` can be used instead of routeId. Dates are ISO
calendar dates. Departure and overnight departure times are local illustrative
times; cross-timezone, DST, and real traffic are not modeled. Later days start at
08:00. `maxDailyDrivingHours` includes driving detours but excludes breaks.
`maxContinuousDrivingMinutes` triggers illustrative rest/energy stops.
`avoidNightDriving` strictly keeps demo driving inside 06:00–20:00; it does not
model seasonal sunrise/sunset or suggest that every hour in that window is daylight.

`overnightBudgetCents` is the **total for all requested rooms per night**, including
the fixture's tourist taxes and overnight parking. `null` means no nightly ceiling.
Unknown stay prices are never used to prove a budget fit or win a cheapest ranking.
`totalBudgetCents` is optional and strictly rejects incomplete totals (including EV
session/idle charges). `capacity` is litres for petrol/diesel and kWh for EV;
`consumptionPer100` uses the corresponding units. `fuelPriceCentsPerUnit: null`
preserves an unknown energy cost.

Supported food filters: `vegetarian`, `vegan`, `halal`, `glutenFree`, `coffee`, `sandwiches`, `localFood`.
Supported stay amenities: `parking`, `lateCheckIn`, `petFriendly`, `evCharging`,
`stepFreeAccess`, `vegetarianBreakfast`. Supported service-area amenities:
`toilets`, `parking`, `stepFreeAccess`, `playground`, `picnic`. No allergen or halal
claims are inferred. Food filters strictly apply to the **services directory**;
the itinerary's rest/energy breaks may have no matching meal. This is stated in
response warnings. A food filter does not guarantee a meal plan.
`halal` and `glutenFree` currently return no confirmed food match in the sample
dataset. Planned rest/energy stops expose `purpose`, `foodMatch`, and `foodNotice`.

To replace a stay, send the full request with
`selectedStays: [{"day":1,"stayId":"bcn-lyon-garden","booked":false}]`. Every downstream
leg is recalculated. `booked:true` fixes that same venue as a hard constraint.
Supply `bookingDate`, `bookingRooms`, and `bookingGuests` when fixing an actual
reservation, e.g. `{"day":1,"stayId":"bcn-lyon-garden","booked":true,"bookingDate":"2026-10-04","bookingRooms":1,"bookingGuests":2}`.
Those fields are checked against the computed overnight date and party; changing
dates/rooms/guests yields infeasible rather than silently moving the booking. A
booked stay without metadata gets an explicit warning; only the venue and supplied
booking fields are locked. An infeasible result never replaces it. This does not perform or
verify an actual booking. The UI should persist selectedStays and the whole request
when saving a draft. Changes to dates, party, or room count require a new POST.

## Response

```js
{
  schemaVersion: 1,
  status: 'ready' | 'infeasible',
  dataMode: 'demo',
  disclosure: '...',
  request,                       // normalized input
  route: { id, origin, destination, distanceKm, drivingMinutes,
           geometry, geometryStatus: 'illustrative', source },
  recommendedPlanId: string | null,
  candidateCount: number,
  plans: [{ id, label, recommended, days, overnightCount,
            totalCost, costBreakdown, distanceKm, drivingMinutes,
            elapsedMinutes, totalJourneyMinutes, additionalMinutes,
            qualityScore, qualityConfidence, explanation, costBasis }],
  stayOptions: [{ id, name, region, drivingMinute, detourMinutes,
                 nightlyCents, totalCost, quality, amenities, rooms,
                 eligible, ineligibleReasons, confirmationNeeded,
                 contact: null, source }],
  serviceAreas: [/* all filter matches */],
  excludedServiceAreas: [{ /* area fields */, matchReasons, safelyReachable }],
  serviceAreaStatus: 'ready' | 'no-match',
  warnings: string[],
  infeasibleReasons: string[],
  model: { kind: 'bounded-preset-enumeration', optimality, ... }
}
```

Each day has `day`, `date`, `arrivalDate`, `from`, `to`, `departureTime`,
`arrivalTime`, `drivingMinutes`, `elapsedMinutes`, `breakMinutes`, `distanceKm`,
`routeStartMinute`, `routeEndMinute`, `arrivalEnergyPercent`, `stops`, and
`overnight: null | {...stay, date, rooms, totalCost, booked, checkInWaitMinutes}`.
`elapsedMinutes` is the sum of active driving + breaks; `totalJourneyMinutes`
includes the overnight calendar interval. Neither is a real ETA.

`totalCost` is `{knownCents, estimatedCents, unknownComponents, complete,
priceStatus:'illustrative-estimate'}`. When incomplete, `estimatedCents` is **null**;
show the known subtotal with “+ unknown charges.” A missing charge is never zero.
`costBreakdown` is `[{key,label,amountCents:number|null,status}]`. All cents are EUR.
`qualityScore` is an illustrative 0–5 rating, not a sourced user review. The
current candidate search compares hotel sequences along one preset route; it
does not optimize multiple road routes, toll sections, actual refill purchases,
charging tariffs, or live availability. Costs use energy consumed rather than
cash paid during the trip. Sample charging curves are intentionally simplified.

Return three distinct options where feasible, with one recommendation. Fewer
options are returned when constraints leave fewer actual alternatives. Every
response states that data is fictional. Infeasible responses keep the original
constraints and return no plans; the UI should offer deliberate adjustments.

## GET `/api/places?routeId=paris-barcelona`

Reads the confirmed `public/data/places.json` directory with a plain array
or `{overnightProperties:[...],motorwayAreas:[...]}`. A record may include `routeIds`, `id`, `name`, `type`,
`region`, `phone`, `phoneSource: {url,verifiedAt}`, and descriptive provenance.
`verifiedAt` must be a valid YYYY-MM-DD and source a valid HTTPS URL; phone must
be an E.164 string. Records with no verified phone get `contact:null`.
Each contact includes `purpose` from `phonePurpose`, with an explicit unknown-
purpose fallback; a restaurant's commercial contact is not charger support.
Response `{status,routeId,disclosure,places}` always sets quoted `nightlyCents:null`,
`priceStatus:'unknown'`, `availability:'unknown'`, `routeReachability:'unknown'`.
These places are **not mixed with fictional hotel prices**.

## GET `/api/fuel`

Use exactly one search context:

- `?lon=2.2945&lat=48.8584&radiusKm=10&fuel=E10` for a selected point. Longitude/latitude are strict decimal strings in WGS84 bounds; optional radius defaults to 20 km and accepts 1–25 km.
- `?city=lyon&fuel=E10` for the legacy named area. Cities: `paris`, `beaune`, `lyon`, `valence`, `montpellier`, `narbonne`; omitted city defaults to Lyon. Named areas use 20 km.

Fuel grades: `E10`, `E85`, `SP95`, `SP98`, `Gazole`, `GPLc`; omitted grade defaults to E10. Mixed city/coordinate contexts, partial points, duplicates, unknown parameters, exponent/blank coordinates and arbitrary supplier URLs return 400 before upstream execution. Coordinates are internal API data; the interface displays addresses and map labels.

`createFuelProvider.query(search,fuel)` accepts a city key or `{coordinates:[longitude,latitude],radiusKm}`. Every upstream request uses the fixed government dataset origin, longitude-first WKT and an allowlisted grade. It requests at most 20 price-ordered records. There is a five-second total timeout including body consumption, a streamed 256 KiB cap, redirect rejection, maximum three distinct concurrent requests, coalescence and a 100-entry five-minute LRU memory cache. Cache identity binds mode/point/radius/grade; stale fallback never changes the search area.

Response includes `{status:'ready'|'no-data'|'unavailable'|'stale-cache',city,searchMode,coordinates,fuel,radiusKm,sourceUrl,fetchedAt,fromCache,reportedPricesOnly:true,routeReachability:'unknown',scope:'selected-radius',sortScope:'returned-stations-only',maxStations:20,disclosure,stations,totalReportedMatches,truncated}`. Point mode has `city:null`; city mode retains the public city name. `truncated:null` means completeness is unknown, not a complete result; true means omitted matches are known. Stations retain reported address, grade, three-decimal `pricePerLitre` EUR, integer `priceMilliEurosPerLitre`, observation/retrieval times, shortage/freshness flags, valid coordinates or null, unknown opening/road access and source URLs. Cache reads re-evaluate observation age. Fresh retrieval does not refresh an old station price, confirm stock or determine a legal entrance.

The interface searches only on a tap, offers start/destination/ordered stop points and six grades, cancels superseded contexts and rejects late responses. A source-backed station with a valid point can become a user-selected **planned break**, requiring a deliberate route recheck. Station prices are not automatically adopted by the driving-cost profile or saved route history. The separate deliberate fuel-detour assessment uses its private source ticket. Sample mode uses an explicitly labelled Lyon search area and cannot add stations to a precise trip. The separate explicit fuel-detour comparison below uses user quantity assumptions. No whole-route coverage or global cheapest-trip claim is made.

## Errors and server

Errors use `{error:{code,message,fields?}}` and 400, 403, 404, 405, 413, 414, or 415
as appropriate. No raw provider errors or stack traces are exposed. `/api/health`
reports demo planning mode. Static files are served only within publicDir; path
traversal, dotfiles, and escaping symlinks are denied. Security headers are set.
No authentication, personal-data persistence, booking, or payment exists in v1.
The entry point binds to `127.0.0.1` and uses `PORT` (default 4173).

`createApp({publicDir, fuelProvider, placesProvider})` returns an unbound Node HTTP
server for integration tests. `createFuelProvider({fetchImpl,now,timeoutMs,cacheMs,cacheLimit})`
supports deterministic provider testing. `planTrip`, `normalizeRequest`,
`filterServiceAreas`, and `reservationContact` are pure shared exports.

## Reverse address and deployment readiness

`GET /api/reverse?lon=…&lat=…` accepts one bounded numeric pair, returns `{status,candidates,source,coverage,disclosure,fetchedAt,fromCache}`, and resolves a nearby address within 200 metres. Preserve the user’s original pin/GPS coordinates for routing: a returned address is not a verified entrance. The visible application uses addresses and pins rather than numeric coordinate entry.

`GET /api/readiness` checks road-planner-with-external-navigation configuration: routing and operator declarations for address usage, visual rights and privacy review. Its navigation capability is external-app-handoff-and-labelled-road-replay; retained live-GPS prototype code does not make it embedded-navigation readiness. Missing gates return 503. A 200 reports configuration only: `upstreamHealth: not-probed` and `fullProductReady: false` retain the live-cost, hotel and native-release gaps. See [production configuration and verification](../docs/PRODUCTION.md).

## Credential-ready provider endpoints

All provider endpoints are same-origin, bounded and uncached by HTTP or service worker. No booking or payment endpoint exists. Every paid lane requires credentials, explicit enablement, positive daily/monthly caps and a preinitialized private durable budget ledger. Production LiteAPI read-only use and Chargeprice commercial/mapping/display rights need account approval; these flags attest operator configuration rather than grant rights. See [provider setup](../docs/HERMES-HANDOFF.md).

| Endpoint | Input and result |
| --- | --- |
| `GET /api/providers` | Provider configuration, sanitized budget usability and `productionReady:false`; never credentials or paid probes. |
| `POST /api/route` | Origin/destination plus optional up to eight ordered `waypoints` as documented above. Ready responses add opaque `quoteToken` and `quoteExpiresAt`, bound to server-owned full geometry for fifteen minutes. Optional TomTom uses current traffic estimates; OSRM remains traffic-unknown. |
| `POST /api/trip-stops` | `{quoteToken,routeId,maxDailyDrivingHours,departureDate}`. Returns approximate road anchors `{day,kind,coordinates,checkin,checkout,planningBasis,estimatedDrivingSeconds,approximate:true,anchorToken,anchorExpiresAt,detourStatus:'unverified'}`. Complete coherent step timing balances reported driving (`provider-step-time`); otherwise multi-day areas are `distance-only` with null daily times. A single destination uses `route-total`. Within-step time is interpolated and no traffic/arrival/rest/hotel detour is verified. [Detailed basis and limits](../docs/OVERNIGHT-AREAS.md). Areas bind to their original selected road and cannot outlive its ticket or original source observation plus fifteen minutes. This operation has no upstream cost. |
| `POST /api/trip-estimates` | `{quoteToken,profile,paymentMethod?,departureAt?,valueOfTimeCentsPerHour?,maxExtraMinutes?}`. Returns per-road driving costs, source toll response and comparable cost/time ranking. Profile: `{kind,consumptionPer100,priceMilliEurosPerUnit,sessionCount?,fixedSessionCents?}`. Missing inputs stay null; EUR milliunits preserve three-decimal pump/unit prices. Hotels, meals, parking and energy-route feasibility are excluded. Toll departure time does not reroute the traffic preview. |
| `POST /api/hotels/search` | `{anchorToken,checkin,checkout,adults,children:[ages],rooms,guestNationality,radiusKm?}`. Server supplies the trusted anchor coordinates. Ready response contains up to twelve hotels/three offers each, room occupancy, public whole-stay price status, fees, cancellation data, sandbox label, `detailToken`, `detailExpiresAt` and `roadExpiresAt`. Parent road/area is checked before and after the supplier call; an expired or evicted parent returns HTTP400 without publishing new tickets. No reservation is held. |
| `POST /api/hotels/detail` | `{detailToken,hotelId}` restricted to a hotel returned by the current search. Detail access ends at the earliest original road/area deadline, ten minutes from the search or ten minutes from the original supplier observation; cached reads do not renew it. Pre/post-call checks reject expired parent context. Provider details use a ten-minute memory cache with original `fetchedAt`; an explicit Details action after expiry can reserve a new bounded request, while expiry alone never fetches. Display, Compare, Add stay and navigation share canonical supplier/mode/identity checks. The first detail-filled point and its original deadline cannot be replaced or renewed by later contact-only/same-point replies. Metadata-dependent quote options inherit the shorter detail-point deadline. Provider-reported E164 phone is separate from booked availability; no supplied phone remains unknown. |
| `GET /api/charging` | Existing near-point discovery. Ready responses add `stationToken`, binding pricing to discovered station IDs for ten minutes. Availability reports retain independent timestamps and uncertainty. |
| `GET /api/ev/vehicles` | Locally reads an approved, private licensed catalog import. Returns display labels and official IDs, or an explicit disabled/unavailable/stale state. No paid API request. |
| `POST /api/ev/session-estimates` | `{stationToken,stationId,vehicleId,socStart,socEnd,startTimeMinutes,tariffIds?,maxMonthlyFees?,language?}`. Uses only exact server-owned licensed station mappings. Session cents, charging assumptions, monthly fees, minimum spend, eligibility and unconfirmed extra fees remain separate. No automatic cheapest tariff or complete trip price. |

Tickets are memory-only and expire on restart. Recheck the road/station/search rather than restoring old tickets. Provider quotations are not included in saved drafts. Photos returned by hotels have `displayApproved:true` only after visual rights approval and an exact operator-configured image-host allowlist; the server never downloads arbitrary imagery. Caches are bounded, and Chargeprice result caching defaults off unless its contract grants an exception. Request attempts, including failures, consume durable reservations before leaving the server; caps do not establish the monetary price of custom vendor transactions.

The hotel UI removes current results at source, rate or detail expiry and on offline/pagehide transitions. Same-ticket changes to the source, selected geometry or trip context invalidate pending results. All hotel actions recheck freshness, including clicks before the expiry timer fires. A fresh hotel quote already retained for an exact property/date/party keeps its independent original rate deadline for a later fresh itinerary; clearing the current road UI does not extend or revoke that separate evidence. Planned stay addresses and user-reported reservation notes are unchanged.

### Charging planning UI contract

`chargingSearchPoints({origin,destination,stops})` projects explicitly selected human labels and exact internal points. `/api/charging` is unchanged: the UI sends the selected longitude/latitude and `radiusKm=10` only after a tap. Connector and power filters are local and must both match the same valid reported point; unknown power satisfies no positive threshold. They neither refresh observations nor query paid tariffs. Changing point/mode/stops cancels or invalidates pending results. Changing filters clears session selections and quotations. `chargingStationPoint` / `chargingStationSource` restrict additions to valid reported coordinates and canonical public provenance; `canAddChargingStop` enforces the eight-stop limit and exact duplicate checks. Station metadata, prices, occupancy and quote tokens are not copied into saved stops. A route recheck is required after insertion.


Organic Maps absent-app guard (final integration): browser actions use the installed-app `om://route` format and keep the official Get-app link visible. The iOS bridge receives the fixed HTTPS universal link and uses `universalLinksOnly`, returning unavailable rather than opening an unrelated browser map; unavailable feedback appears inside the navigation dialog. A live desktop check of the provider's HTTPS `/route` fallback exposed an unrelated map, so that fallback is not used as a browser route preview. Installed-app handling and downloaded maps still require physical-device verification. No SDK or custom-scheme access was added to the native bridge.


## POST `/api/fuel-detours`

A ready precise-coordinate government fuel result may include `fuelToken`, `fuelExpiresAt` and `eligibleStationIds`. The private ticket binds up to twenty meaningful source addresses, reported coordinates, grade and milli-EUR price for ten minutes. Only fresh retrievals and observations within 24 hours qualify; stale-cache, shortages, unsupported grade, missing address and unknown/future prices do not qualify. Stock and legal access remain unverified.

Send exactly `{quoteToken,routeId,fuelToken,stationIds,insertionAfterStop,kind,litres,baselinePriceMilliEurosPerLitre,consumptionPer100,valueOfTimeCentsPerHour,maxExtraMinutes,serviceMinutes}`. All fields are required. Select one to three unique ticket-owned stations. `insertionAfterStop` is the zero-based insertion position: zero after origin, existing stop count after the last stop. The precise preview must have at most seven existing stops. `kind` is petrol/diesel and must match the search grade; GPLc is unsupported. Litres 0.1–150 and consumption 0.001–50 L/100km allow three decimals; reference price is 1–9999 integer milli-EUR/L. Time value is 0–100000 cents/hour, additional-time limit 0–180 whole minutes and service 0–60 whole minutes.

For each explicit station, the server requests one road through the trusted reported point, preserving every original point in order. Candidate calls are sequential, spaced one second, never automatically retried, and stop after cancellation. Paid routing remains governed by existing credentials and durable budgets. In-flight geography requests cannot currently be aborted; disconnect prevents subsequent calls. No toll API is queried. Source, freshness, ordered returned points, geometry proximity and leg sums must validate; unavailable or expired candidates remain unknown.

Results include signed `extraDistanceMeters`, `extraDrivingSeconds`, `extraSeconds` (including service time), `purchaseSavingsCents`, `extraEnergyCents`, `fuelSavingsCents`, `timePenaltyCents` and `benefitCents`. Quantity, consumption, reference price and time preferences are explicit assumptions. Calculation uses integer rational arithmetic and rounds half cents away from zero. The fixed purchase quantity does not increase to replace additional consumed fuel. Reported pump price applies to extra consumed energy. It is a fuel-cost comparison against buying that quantity at the user reference price, not a guaranteed bill, range assessment or actual alternative fuel-stop route. No station at the reference price is routed and its service time is not modelled; the candidate’s full service time counts against the current road preview. Toll differences, traffic, compatible fuel beyond kind, opening/stock and tank space remain unverified.

`comparison.recommendedStationId` only names an eligible station with positive fuel-and-time benefit; otherwise the zero-benefit stay-on-route option wins. Unknown candidates cannot win. `scope:'selected-stations-fuel-and-time-only'`, `totalTripCostCents:null` and unknown toll delta remain explicit. No whole-trip optimum or route-wide cheapest claim. Adding a result creates a planned break at the evaluated insertion position, retains existing reservation metadata and invalidates the old preview. Tickets, results and assumptions are not persisted or cached by the service worker.

## POST `/api/energy-trip`

This finite energy assessment uses the fresh server-owned road ticket from `/api/route`. It compares **energy purchases and explicitly entered stop costs**, not a complete trip bill. It makes no provider request and does not reuse, interpolate or extrapolate an EV session quote.

Strict request fields are `{quoteToken,routeIds,vehicle,stops,terminal,ranking}`, optionally plus `fuelPrices`. Select one to three distinct returned route IDs. `stops` must match the original ordered waypoint labels and coordinates exactly, with unique local stop IDs. No client road geometry, tariff, credential, calendar or unsupported constraint is accepted. Tickets and provider roads expire after fifteen minutes; stale, reordered or inconsistent source legs require a road recheck.

- `vehicle`: `{kind,capacityMilliUnits,initialMilliUnits,reserveMilliUnits,consumptionMilliUnitsPer100Km}`. Kinds are `petrol`, `diesel` and `ev`. Integer milliunits mean mL for fuel and Wh for EV; constant consumption is a user assumption. Each leg consumes `ceil(distanceMeters * consumptionMilliUnitsPer100Km / 100000)` milliunits. Every arrival must retain reserve; purchases cannot exceed capacity. The starting tank/battery is not charged again.
- Each stop: `{id,point,elapsedSeconds,costs,energyRequired,energyOffers}`. `point` is the exact routed `{label,coordinates}`. Base pause seconds and purchase duration are added; the model never assumes charging overlaps a meal or stay. Each cost is `{id,cents}`, with `null` preserving an unknown charge. Zero must be entered explicitly when applicable.
- Each finite offer: `{id,purchaseMilliUnits,fromMilliUnits,durationSeconds,costCents,unknownComponents}`. Quantity must be positive. `costCents` is the full transaction price including fees, or `null`. Numeric partial charges plus unknown component keys remain an incomplete cash cost. `fromMilliUnits` may be `null` for liquid fuel; EV requires the exact starting battery inventory. The model selects at most one listed transaction at each stop. An implicit skip is allowed only when `energyRequired` is false.
- `terminal`: `{minimumMilliUnits,comparisonMode,inventoryPriceMilliEurosPerUnit}`. `equal-inventory` compares plans only with the same final inventory. `explicit-inventory-value` requires a supplied milli-EUR/unit value for cross-inventory ranking. The separately displayed inventory credit is rounded to cents; it is not cash received. Surplus is never discarded silently.
- `ranking`: `{valueOfTimeCentsPerHour,maxExtraSeconds}`. The extra-time bound is relative to the fastest feasible supplied plan; `null` means no bound. Cash plus the exact declared time value ranks comparable eligible plans. Unknown feasible costs block a winner.

Optional `fuelPrices` contains one to 32 distinct stop/offer rows with exactly `{stopId,offerId,fuelToken,stationId,fuel,compatible:true,extraCostCents}`. They select existing finite offers at the ticket-owned station's exact coordinates and grade. The stored road binds the routed human label/coordinates; equivalent provider address spelling is not a separate fuel identity. Supported liquid grades are `E10`, `SP95`, `SP98`, `E85` for petrol and `Gazole` for diesel; GPLc/EV are unsupported. Compatibility is an explicit user assertion. The selected offer retains its manually entered quantity/duration but must send `costCents:null` and `unknownComponents:[]`; the server owns price and missing-fee projection. `extraCostCents` is null or an integer amount of 0–1,000,000,000 cents; null preserves an unknown charge, while zero is explicit. The final derived purchase cost shares that bound.

The pump subtotal is `roundHalfUp(purchaseMilliUnits * priceMilliEurosPerLitre / 10000)` cents using `BigInt`; entered additional charges are added once. Freshness ends at the earliest private fuel ticket, fetched-at plus ten minutes or observed-at plus 24 hours. Wrong point/station/grade, stale/future/shortage or unavailable evidence cannot produce an authoritative known amount. Evidence is checked before and after awaited comparison work; cached timestamps are not renewed. No fuel token or raw source point enters the response or saved storage. Omitting this sidecar preserves manual v1 behavior. The same guarded projection works in `journey.energy` for selected itinerary comparison and `energy` for joint journey comparison. [Full source-price contract and acceptance](../docs/FUEL-ENERGY.md).

Source-priced responses add sanitized `fuelPrices` metadata, `fuelPriceExpiresAt`, effective `quoteExpiresAt` and `energyDataMode:'reported-fuel-prices-and-user-assumptions'`. Each row reports `status:'estimated'|'unknown'`, pump/extra/combined cent amounts, unknown components and source timestamps; `compatibility:'user-confirmed'`, `pricing:'reported-pump-estimate'` and `payableQuote:false` qualify the result. A known pump subtotal with unknown extra charges is not a known transaction total. Itinerary responses expose these rows within each `candidateContexts`. Expired evidence after a supplier wait becomes unknown; evidence expiring during final calculation rejects the stale result.

The response retains finite `plans`, inventory-grouped `frontiers`, `recommendedPlanId`, `cheapestPlanId`, `completeComparable`, `recommendationBasis` and search counters. Each plan has road legs with consumption/remaining inventory, human-labelled purchase actions, elapsed seconds, final inventory, `cashCostCents` / `energyAndDeclaredStopCostCents`, `knownSubtotalCents`, unknown components, and a separate terminal inventory adjustment when explicitly valued. Any recommendation is scoped by `recommendationScope: energy-and-declared-stop-assumptions-only`. `excludedCostComponents` lists tolls, parking and meals. Both plan and response `totalTripCostCents` remain `null`, with `fullProductReady:false`. The response omits tickets, raw coordinates and geometry; road provenance and freshness stay visible.

The source-independent kernel in `shared/energy-itinerary.mjs` accepts up to three finite roads, eight stops and 32 offers per stop. Dominance uses identical inventory and unknown obligations. Default bounds are 50,000 generated labels, one million transitions and 2,000 terminal plans; the HTTP service lowers these to 10,000 / 100,000 / 128, rejects more than 64 aggregate unknown obligations, and caps the complete UTF-8 response at 256 KiB. Output truncation sets `search.truncationReason: output-byte-limit`, prunes witness/frontier IDs consistently and removes all winners. Exhaustion returns `search-limit`, a bounded partial witness set and **no winner**. These limits are engineering bounds, not evidence of global road/venue optimality. `no-feasible` means none of the supplied choices satisfies the entered energy model, not that no real-world itinerary exists.

The compact Energy & range UI accepts explicit local assumptions and optional exact reported-fuel selections, with a deliberate compare action. It does not save profiles, prices, offers, quotes or computed results. Road/order or assumption edits invalidate results and cancel pending requests. Reordering an unchanged stop ID/point preserves its source selection but requires a road recheck; changing its point or kind invalidates that selection. Refresh never silently retargets a source-priced purchase. Saved historical roads need fresh road/fuel lookup, while applying a fresh retained session capture preserves its original source selections until their earliest expiry. It remains separate from the timetable: additional pause and purchase durations are not verified driving/rest/calendar windows. Weather, battery temperature/degradation, usable capacity, station compatibility/access/opening/occupancy, backups, arrival tariffs and booking are unresolved feasibility inputs for the full optimizer.


## Optional joint finite journey comparison

`POST /api/journey-trip` combines a strict existing energy request with local timetable, rest, prior-driving and stay-lock context. An optional ordered `context.arrivalWindows` sidecar adds user-entered stop/destination boundaries in the selected clock zone. Missing or ambiguous required windows stay unknown. It uses fresh stored road legs, does not contact a provider, and searches clocks/counters/energy together rather than post-filtering the energy frontier. Results retain scoped energy cash/inventory fields plus per-plan `destinationInstant`, `timingRows` and declared constraint issues; `incomplete` carries no timing-qualified winner. Entered hours are not provider-verified, venue availability remains unchecked, and whole-trip cost stays null. See [exact request, transition and search-limit contract](../docs/JOURNEY-CONSTRAINTS.md).


## POST /api/stay-detours

A deliberate source-bound comparison inserts one of up to three confirmed named stay points into the exact current road at the selected position. Compact results compare driving time/distance only, with separate driving before/after the candidate. Any unknown selected evidence withholds the least-added-driving badge. The earliest baseline/ticket/candidate-source deadline governs all visible results and adding a stay. No hotel prices, geometry, coordinates or private tickets are echoed, and whole-trip totals remain null. See [stay comparison contract](../docs/STAY-COMPARISON.md).


## Selected full-itinerary comparison

`POST /api/itinerary-comparison` accepts the default explicit `roads-stays` variant for independently sourced driving metrics and opaque stay quotes without an energy profile. It returns no full-cost or feasibility winner and makes no paid toll request. Its existing advanced variant combines one to three source-bound journey requests with independent timing and opaque hotel quote selectors. The body cap is 64 KiB, JSON/same-origin/rate controls apply, and response expiry is the minimum surviving source deadline. No private geometry/tickets or client-entered hotel rate is exposed as authoritative. Read the [full contract](../docs/ITINERARY-COMPARISON.md). Existing individual API body limits remain 16 KiB; whole-trip payable money and booking remain unknown.

### Optional selected EV sessions

Energy, joint journey and retained itinerary requests accept the exact `evSessions` sidecar documented in [EV energy](../docs/EV-ENERGY.md). Private licensed tickets bind station/model/tariff/connector/power/SOC and whole modeled quantity/duration; declared capacity remains an assumption. Client source offers have null cost and empty obligations; server derives subtotal and always adds unknown charging-fees/arrival-tariff obligations. Session expiry bounds response reuse, and no assessment makes a provider request automatically. Manual v1 and reported fuel selection remain compatible.

## POST /api/charging-detours

Source-bound comparison for one to three reported charging stations: [strict request/response and acceptance](../docs/CHARGING-COMPARISON.md). No client coordinates/prices or returned private tickets. Existing detour HTTP/body/origin/rate/cancellation guards apply.

## POST `/api/fuel-corridor`

Same-origin JSON: `{quoteToken,routeId,fuel}` only. The token identifies an unexpired server-registered provider road; caller geometry/coordinates are rejected. An explicit lookup samples at most three 10 km government-feed areas at 25/50/75% of geometric road length, keeps reported stations within roughly 3 km of its line and returns at most 20 in road order. No road/toll/provider cost request follows discovery automatically.

Responses retain `searchMode: corridor`, `scope: sampled-road-areas`, `sortScope: route-progress`, `coverageComplete: false`, source/fuel/route identities, `queryCount`, each `sampledAreas` status/truncation/retrieval date and original station observation/retrieval dates. Station progress/distance are geometric estimates, not routed detours or legal-access proof. Fresh ready results may include a private eligible fuel-price ticket bound to that road; partial/stale rows are display-only. Cancellation stops remaining source probes; expiry invalidates quotes. [Detailed contract and limits](../docs/FUEL-CORRIDOR.md).

## POST `/api/charging-corridor`

Same-origin JSON: `{quoteToken,routeId}` only. A current registered source-backed road authorizes up to three sequential, paced 10 km charging-directory areas at 25/50/75% of geometric length. Up to twelve reported stations within roughly 3 km of the line are returned in road order, with same-point connector/power and independent occupancy observations. No implicit routing/tariff call or itinerary insertion occurs.

Responses retain `searchMode: corridor`, `scope: sampled-road-areas`, `sortScope: route-progress`, `coverageComplete: false`, route/source identities, per-area status/count/truncation/retrieval and original station/point observations. Only fresh ready responses receive a private station ticket and public expiry capped by original road/source evidence. Partial/stale rows remain discovery-only. Detour tickets bind the original road; EV quotes retain existing account/vehicle gates. [Detailed contract and limits](../docs/CHARGING-CORRIDOR.md).

## POST /api/break-detours

Confirmed service-area/break addresses reuse the guarded stay-road input and routing algorithm. Scope is `selected-breaks-driving-only`; ready rows use `drivingBeforeStopSeconds` and `drivingAfterStopSeconds`. One to three distinct candidates, an explicit insertion index, original road/source freshness and complete ordered provider legs are required. The server authenticates roads, not venue identity or motorway access. `totalTripCostCents` remains null; unknown selected road evidence withholds the scoped least-added-driving recommendation. Read [the full lifecycle and traveller contract](../docs/SERVICE-AREA-PLANNING.md).

## Optional itinerary trip expenses

`POST /api/itinerary-comparison` accepts optional candidate `expenses: {version:1,currency:"EUR",scope:"additional-trip-payments",mealsCents,parkingCents,otherCents}`. The exact record uses null or safe integer cents from 0 to 1,000,000,000. Mixed ledger presence or unsupported fields reject before source/paid work. Additional whole-party/trip expenses are injected as reserved route-cost obligations before finite optimization, preserving all existing source obligations. They must exclude selected energy, lodging, tolls and existing stop costs.

The ledger response adds exact per-context declarations, `cashAccountingScope:"declared-trip-expenses-and-source-estimates"`, `payableQuote:false`, and per-plan `cashBreakdown` plus nullable `estimatedTripCashCents`. The breakdown reconciles selected actions and static costs with kernel sums and unknown IDs. Complete estimated cash can qualify against the cap; time/inventory credit cannot fund cash over the cap. Unknown fees, quotes and toll timing remain unknown. Complete entered constraints, exhaustive search and terminal comparability separately govern recommendations. `totalTripCostCents:null` and `fullProductReady:false` remain; omitted ledger requests retain legacy semantics. Basic roads/stays includes declared expense lower bounds but keeps energy/feasibility and total/winners unknown. See [trip expense contract](../docs/TRIP-EXPENSES.md).

### Selected fuel purchase quantities

`POST /api/fuel-purchase-plan` accepts one existing private road ticket and one to eight ordered, distinct reported-price liquid-fuel stations. Each station has one required one-mL seed offer. The service derives prices and road legs privately and reprepares the optimized quantities; it sends no provider query or source-ticket renewal. See [the complete contract](../docs/FUEL-SPLIT.md).

`optimizeFuelPurchases()` in `fuel-purchases.mjs` minimizes independently rounded pump cents at integer-mL precision for fixed stations, constant consumption and equal final inventory. Two stations retain the existing analytic solver. Three to eight stations use exact cumulative-purchase states and fail with `search-limit` before searching more than 1,000,000 states. They never return a partial optimum. Every chosen station remains a positive purchase; capacity, reserve and final inventory are replayed. Equal-cost ties choose the lexicographically smallest whole quantity vector. Station choice/order, overnight choice, arrival price, complete billing and quantity-dependent queue/service duration are outside this model.

The ready DTO retains `selected-two-stop-reported-pump-estimate` for two purchases; longer sequences use `selected-stops-reported-pump-estimate`. `payableQuote` and `fullProductReady` remain false. The browser rechecks exact private-price quantities and clamps the proposal to original road, station and stay lifetimes.

## POST `/api/itinerary-search`

Automatic retained-source searches use the existing advanced comparison candidate envelope, with a hard 24-candidate and 262144-byte body cap, one private whole-universe assessment, and 512 total unknown obligations. Basic `roads-stays` and client-supplied limit overrides are unsupported. Ordinary comparison remains three candidates and 64 unknown obligations. The browser coordinator proves its closed source enumeration; the endpoint independently binds each submitted candidate to private road/price evidence. Results retain the same finite-scope disclosures, computation limits and expiry guards. Positive source refills use an exact final inventory target; zero-refill roads keep actual inventory. [Complete search and release contract](../docs/AUTOMATIC-TRIPS.md).
