# Planning API contract

The server runs on Node.js 22+ without dependencies. `shared/planner.mjs` is also
browser-compatible. All planning fixtures are fictional and always labeled demo.
Real contact-directory records and reported fuel prices are separate integrations.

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

## GET `/api/fuel?city=lyon&fuel=E10`

Cities: `paris`, `beaune`, `lyon`, `valence`, `montpellier`, `narbonne`. Fuels: `E10`,
`E85`, `SP95`, `SP98`, `Gazole`, `GPLc`. All upstream URLs are constructed from
these whitelists and a fixed government dataset origin. No arbitrary URL or
coordinate parameter is accepted. The endpoint has a 5-second timeout, 5-minute
in-memory cache, bounded result/body size, and coalesces identical requests.

Response `{status:'ready'|'no-data'|'unavailable'|'stale-cache',city,fuel,radiusKm:20,
sourceUrl,fetchedAt,fromCache,reportedPricesOnly:true,routeReachability:'unknown',
disclosure,stations,totalReportedMatches,truncated}`. Stations use their reported
address as name (no invented brand), `pricePerLitre` in EUR,
`priceMilliEurosPerLitre` preserving three-decimal pump prices, `observedAt`,
`freshness`, `stockStatus`, `openingStatus:'unknown'`, and source/dataset URLs.
Fresh retrieval does **not** make an old station price fresh. Shortage records
remain visible. Missing/invalid prices are null; stale cache is explicitly flagged.
The provider is separate from fictional itinerary costs.

## Errors and server

Errors use `{error:{code,message,fields?}}` and 400, 403, 404, 405, 413, 414, or 415
as appropriate. No raw provider errors or stack traces are exposed. `/api/health`
reports demo planning mode. Static files are served only within publicDir; path
traversal, dotfiles, and escaping symlinks are denied. Security headers are set.
No authentication, personal-data persistence, booking, or payment exists in v1.
The entry point binds to `127.0.0.1` and uses `PORT` (default 4173).

`createApp({publicDir, fuelProvider, placesProvider})` returns an unbound Node HTTP
server for integration tests. `createFuelProvider({fetchImpl,now,timeoutMs,cacheMs})`
supports deterministic provider testing. `planTrip`, `normalizeRequest`,
`filterServiceAreas`, and `reservationContact` are pure shared exports.
