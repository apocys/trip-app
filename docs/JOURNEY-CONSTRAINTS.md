# Finite journey comparison

Miloroute remains a trip companion. Driving opens Google Maps or Waze; Organic Maps is a basic installed-app alternative for each ordered leg. This stage improves planning assumptions rather than embedding a traffic or navigation engine.

## What the optional joint comparison checks

In Energy & range, **Use timing & driving limits** combines finite purchase choices with Trip timing and the traveller's driving preferences. The ordinary energy-only comparison remains available and says that timing is not checked. Editing a timetable, date, party, stay record or driving preference invalidates previous comparisons in either mode. No comparison or provider request runs automatically.

The joint request uses fresh server-owned source road legs. It does not accept replacement geometry or silently add a stop. The search tracks exact UTC clock, remaining energy, continuous driving, driving since the last qualifying overnight and scoped unknown obligations while expanding choices. It does not filter an already-pruned energy frontier: an otherwise expensive or slower purchase can be the only option that fits a later constraint.

- Every drive consumes ceiling-rounded declared energy and must leave the declared reserve. Driving counters are checked before the next stop.
- A break inherits its declared rest minutes from Trip timing. Separate purchase time is added. A shorter break does not reset continuous driving.
- A stay has separately declared activity and rest durations, plus a fixed next departure from Trip timing. Activity, purchase and rest must all fit before that departure. Remaining waiting time is not credited as rest.
- Stays must meet the explicitly selected minimum overnight rest, match local check-in/check-out dates, and retain applicable user-reported party locks. A qualifying overnight resets both counters.
- “Daily” means driving since the last qualifying overnight. Midnight alone does not reset it. This is a personal planning rule, not a legal hours-of-service or fatigue assessment.
- The initial continuous/daily counters are explicit assumptions. Zero is entered intentionally; earlier driving is not silently forgotten.
- Optional arrival windows constrain each stop and the destination in the selected timetable zone. Early waiting is allowed only when explicitly selected; waiting and purchase time never become rest. These are user-entered boundaries, for example after calling a property, not provider-verified opening hours.

The visible minimum-break and overnight-rest defaults are editable planning assumptions (15 and 480 minutes). They do not establish medical safety. Charging or fuel-service time never automatically counts as rest. All clocks use the selected timetable zone; unsupported, invalid and ambiguous local times are not guessed.

## What a result means

The comparison covers only the supplied roads, finite user-entered purchase transactions and declared stop costs. Cash paid and explicitly valued final inventory remain separate. Unknown fees, unequal unvalued inventories, essential missing timing or search/output limits prevent a scoped winner. A missing essential clock does not restart from a later known departure.

Opening/check-in hours, access, fuel stock, EV compatibility and charging conditions remain **unverified**. An unchecked arrival window imposes no timing boundary. Marking a window required with missing, invalid, ambiguous or reversed local endpoints makes the timing assessment incomplete before search: no plan, downstream clock or scoped winner is invented. Assuming zero waiting could otherwise falsely reject a later known window. A known entered window can exclude a purchase that would delay a later arrival; it does not establish that the venue is open or accepts the traveller. No real reservation or station availability is asserted.

Tolls, parking and meals are excluded. Whole-trip cost stays null. Hotel alternatives, live tariffs, time/SOC-dependent charging transactions, verified bookings and a globally cheapest whole journey remain open. Purchase offers are finite complete transactions, not tariffs to interpolate.

## API and lifecycle

`POST /api/journey-trip` accepts an exact object `{energy, context}`. `energy` is the existing six-field `/api/energy-trip` request. `context` contains:

```js
{
  departureDate, // null or YYYY-MM-DD
  schedule, // strict Trip timing v1, including pilot time zone
  party, // null or adults/children/rooms
  stops, // complete strict local stay/break records, same ordered IDs/points
  rules: {
    maxContinuousDrivingSeconds, maxDailyDrivingSeconds,
    minimumBreakSeconds, minimumOvernightRestSeconds
  },
  initialContinuousDrivingSeconds, initialDailyDrivingSeconds, // null or integers
  restSeconds: [{stopId, seconds}], // every stop in order; seconds may be null
  arrivalWindows: { // optional; absent retains the original unchecked behavior
    version: 1,
    stops: [{stopId, required, earliestLocal, latestLocal, allowWait}],
    destination: {required, earliestLocal, latestLocal, allowWait}
  }
}
```

Break rest must exactly equal the timetable pause, including null when missing. Stay rest is independent and explicit. Schedule stop rows may also carry optional `activitySeconds` (a bounded integer or null) for the primary preview; omitted legacy rows retain their previous behavior. This is elapsed activity, never qualifying rest. The joint kernel obtains activity and purchase duration from the energy transactions, so the preview sidecar is not charged as time again. The service resolves local clocks once, retains date/party locks, and uses the same source validation and freshness checks as the energy service. It makes no provider call. Requests share the 16 KiB body bound, same-origin policy, API rate limit and no-store response policy.

Arrival-window rows must contain every stop in its exact order. Both flags are booleans; local boundaries are null or minute-precision `YYYY-MM-DDTHH:mm` in the selected timetable zone, within the modern pilot date range. An unchecked row must carry null boundaries and `allowWait:false`. Structural invalidity rejects the request; format-valid nonexistent calendar/DST times, repeated DST times and reversed boundaries become unknown constraints with labelled context issues. Requiring an incomplete window never silently disables it. The existing resolver handles dates, zones and daylight saving without guessing an offset.

Responses report `arrivalWindows`, `destinationWindow`, `arrivalWindowVerification:'not-provider-verified'` and compact `windowStatuses` by stop/destination. They do not echo raw input windows or mark hours verified. Result timing rows separate physical road arrival, activity start and waiting. Destination waiting contributes to elapsed time and the checked destination instant. The primary Trip timing preview now includes declared energy service as activity, separately from planned rest. For a joint draft, one required transaction with a known duration supplies that service time; optional, multiple, missing or malformed purchase durations leave activity and subsequent clocks unknown. Stay activity is added once alongside purchase time. The preview still does not apply arrival-window waiting or certify driving/rest feasibility; the joint result checks those constraints and uses its transaction durations, without adding the preview activity a second time.

The kernel is `shared/journey-itinerary.mjs`, version 1. The existing energy model remains version 1 with its original meaning. Joint search defaults are bounded; the service reduces them to 10,000 generated labels, 100,000 attempted transitions and 128 terminal witnesses. A full UTF-8 response is capped at 256 KiB. Any exhaustion revokes winners and reports a partial search. Dominance only merges future-equivalent states (exact clock, energy, counters and obligations); earlier arrival alone does not dominate a later arrival.

Provider credentials and internal route tickets do not enter result cards, saved drafts or API response metadata. Draft purchases, arrival windows, prior-driving assumptions and generated joint results remain in memory; the whitelisted explicit timetable sidecar, including declared activity seconds or an explicit unknown, may be saved with a trip. Purchase quantities, price evidence and tickets are not saved. Relocating a stop or destination clears its window; changing a stop kind clears its window as well. Language changes preserve typed assumptions.

## Complete reported-fuel proposals

[Fuel trip options](FUEL-JOURNEYS.md) assembles up to three complete source-bound alternatives from deliberately selected stations, preserving existing stops, stay locks, timing, offers and budget until explicit Apply. Its automatic single-refill minimum uses per-leg ceiling consumption and equal final inventory under declared assumptions; other quantities remain finite choices. Preparation does not imply complete source coverage, globally optimal station/overnight selection or a complete payable trip bill.
