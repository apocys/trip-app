# Overnight areas from reported driving time

Precise Stay options now splits long roads by reported driving time when complete source maneuver geometry and durations are usable. A slow first portion and fast later portion no longer produce the same overnight area as an equal-distance split. Google Maps/Waze still handle driving; installed Organic Maps remains a basic per-leg handoff.

## Behavior

`POST /api/trip-stops` keeps the existing source-bound road ticket and selected route. The requested daily driving preference (2–10 hours) determines `ceil(reported route duration / daily limit)` driving days, capped at fourteen. Each day gets a suggested search area and one proposed night; the final area is the destination. Dates start on the entered departure date. These are editable search dates, not confirmed check-in times or a reservation.

| `planningBasis` | Area placement | `estimatedDrivingSeconds` |
| --- | --- | --- |
| `provider-step-time` | Equal cumulative source driving-time targets; geodesic interpolation within the selected maneuver polyline | Rounded balanced intervals, preserving the reported route total |
| `distance-only` | Equal cumulative distance along the selected road when usable step timing is absent or incoherent | `null` for every day, including the destination |
| `route-total` | Destination only when one driving day suffices | Reported whole-route duration |

All anchors remain `approximate:true` and `detourStatus:unverified`. The dropdown shows concise approximate hours only for the two time-backed bases. Its bilingual helper distinguishes reported driving from distance-based areas. Legacy responses without a basis cannot display a daily time. Selecting another area updates dates and the helper without a provider call or form rerender.

## Source checks

The existing normalized guidance must be complete, ordered by leg/step, begin/end with depart/arrive boundaries, stay continuous within five metres and match the selected road's interior in travel order. A bounded linear merge accepts source vertices and inserted maneuver points on the same geodesic arcs; matching endpoints alone cannot admit a detached dogleg. Finite time/distance sums must agree with route and available leg totals within five units or one percent. Maximums remain 2,000 steps, 100,000 step coordinates, 20,000 unique coordinates and 20,000 preview coordinates. Stationary positive-time delays remain time bearing. A moving segment with zero reported duration cannot establish usable timing. Invalid timing falls back to labelled distance areas while retaining a valid preview.

No extra source request is needed to calculate areas. Hotel search remains an explicit button action using the server-issued area token; its coordinate is server owned. Anchor, rate and detail actions retain the original road/source expiry. Date or daily-limit changes recalculate areas and clear prior current hotel results without automatically querying paid inventory. The shell caches UI modules, never API responses or private tickets.

## Limits and acceptance

Within-step time is apportioned by geometry length, so a target is approximate even with complete guidance. Reported route and step times can differ within normalization tolerance. Traffic, next-day conditions, hotel access/detours, verified rest, legal driving constraints, charging queues, opening hours and actual arrival/check-in feasibility are separate. A daily preference is not a guaranteed or safety-qualified daily limit. Compare actual candidate hotel detours and the entered timetable before choosing a stay.

[The public-source development check](assets/overnight-area-public-check.json) used Lyon Place Bellecour to Marseille Place Castellane. OSRM supplied 314,266 metres, 12,371 reported seconds, 4,143 road vertices and 24 normalized steps. A two-hour preference produced two approximate time-based areas with 6,186/6,185-second intervals. The intermediate point differed from a distance midpoint. This is a real reference-source integration check, not live traffic, hotel availability, native guidance, phone acceptance or production deployment.

[Browser fixture evidence](assets/overnight-area-browser-verification.json) separately exercises the actual server/widget with deliberately asymmetric TEST ONLY source data; its screenshots and prices do not represent public inventory. Production credentials/rights, HTTPS hosting, signed releases and physical-phone navigation handoff remain operator acceptance gates.
