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

The visible minimum-break and overnight-rest defaults are editable planning assumptions (15 and 480 minutes). They do not establish medical safety. Charging or fuel-service time never automatically counts as rest. All clocks use the selected timetable zone; unsupported, invalid and ambiguous local times are not guessed.

## What a result means

The comparison covers only the supplied roads, finite user-entered purchase transactions and declared stop costs. Cash paid and explicitly valued final inventory remain separate. Unknown fees, unequal unvalued inventories, essential missing timing or search/output limits prevent a scoped winner. A missing essential clock does not restart from a later known departure.

Opening/check-in windows, access, fuel stock, EV compatibility and charging conditions remain **unchecked** in the current public flow. No real reservation or station availability is asserted. The pure kernel supports explicit required arrival windows, but this service deliberately accepts no venue-window field until a source-backed UI can provide it. Its results are qualified only by the entered timing/rest/driving constraints.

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
  restSeconds: [{stopId, seconds}] // every stop in order; seconds may be null
}
```

Break rest must exactly equal the timetable pause, including null when missing. Stay rest is independent and explicit. The service resolves local clocks once, retains date/party locks, and uses the same source validation and freshness checks as the energy service. It makes no provider call. Requests share the 16 KiB body bound, same-origin policy, API rate limit and no-store response policy.

The kernel is `shared/journey-itinerary.mjs`, version 1. The existing energy model remains version 1 with its original meaning. Joint search defaults are bounded; the service reduces them to 10,000 generated labels, 100,000 attempted transitions and 128 terminal witnesses. A full UTF-8 response is capped at 256 KiB. Any exhaustion revokes winners and reports a partial search. Dominance only merges future-equivalent states (exact clock, energy, counters and obligations); earlier arrival alone does not dominate a later arrival.

Provider credentials and internal route tickets do not enter result cards, saved drafts or API response metadata. Draft purchases, prior-driving assumptions and generated joint results remain in memory; only the existing explicit timetable sidecar is saved with a trip.
