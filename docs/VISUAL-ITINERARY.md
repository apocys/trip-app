# Chosen visual itinerary

This is the first implementation stage of approved **R12**. It presents the chosen trip, never a comparison preview. Its evidence below is the historical v121 checkpoint. The subsequent [stop-change stage](STOP-CHANGES.md) adds exact-address Change, road effects and historical Undo. Source-backed replacement and downstream price comparison, broader Remove/Undo, in-trip companion behaviour and traveller acceptance remain open.

## Delivered behaviour

- Road-ordered start, driving legs, exact meal/energy/overnight stops and destination, grouped by the declared local calendar date.
- Arrival, departure, declared pause/activity, admitted arrival waiting and next-morning restart. Missing earlier timing blocks all later clocks; it never restarts from a known hotel departure.
- Meal and required energy purpose bind the exact stop ID, point and kind. Combined hotel/charging and meal/energy stops retain both purposes. Energy labels describe a declaration; they establish no tariff or availability.
- **Full journey** creates a readable phone view while keeping the map visible. **Edit trip** returns to the exact addresses; **Edit timing** uses the existing timetable. EN/FR covers 320×700, 320×844 and 390×844, 44px controls and reduced motion.
- **Show on map**, map pin and **Stop details** agree on the canonical stop. Details uses the existing guarded stop controller, including reported reservations, contact, move and removal. Opening or selecting never requests a supplier, books, replaces or duplicates a stop.
- Freshness/expiry/connectivity changes reproject the view. Historical, expired, offline or changed roads retain human addresses but withdraw current clocks and driving metrics. Reopening a saved trip does not revive a timing proof.

The local calendar is the declared schedule zone, displayed beside the timing status. It is not automatic per-stop zone detection. Driving is the provider road estimate with no live traffic. A reported confirmed reservation remains the traveller's declaration, not authenticated booking.

## Implementation boundaries

[Projector](../public/trip-timeline.mjs) reuses canonical stops, exact meal sidecars, driving admission and timetable assessment. The [schedule controller](../public/trip-schedule-ui.mjs) owns the in-memory bound timing proof and exposes a detached read. Retained admission is revalidated; its accepted integer rounding preserves exact legs without relaxing ordinary road admission. No tokens, coordinates, prices or booking authority are exported to the presentation model.

[View](../public/trip-timeline-ui.mjs), [phone styling](../public/trip-timeline.css) and [app selection callbacks](../public/app.js) reuse existing map, sheet, stop and timing controls. Toolbar focus and source disclosure survive redraw. The explicit phone view applies below 600px; existing landscape handling remains separate. No dependency or provider account was added.

## Evidence and reproduction

The [release receipt](assets/visual-itinerary-release-verification.json) records **2,028 Node tests, 58 scoped served browser groups, lint/typecheck, 216 matching runtime files and 162 matching shell URLs**. All browser report hashes match the final source. The new [served scenario](../scripts/trip-timeline-browser-check.mjs) uses **TEST ONLY** synthetic supply and the actual private assessment/review/Apply path: a seven-hour road becomes lunch, an overnight stay and a next-morning restart. It verifies exact map selection, declined reserved-stop removal, presentation/timing edits, phone controls, offline and saved-history boundaries. Unit tests cover missing timing, DST, changed identity/order, expiry, admitted waiting, direct roads, accepted rounding, combined hotel charging and toolbar focus. Existing guided, profile, interface and installed-worker scenarios are rerun separately.

The first browser attempts are not acceptance: one correctly chose a same-day lunch; others exposed test control/confirmation/frame timing assumptions. Visual review then exposed the measured phone sheet reducing the list to 55px. The explicit journey view addresses that limitation, including the older short-height CSS override. The bundled browser's native cache restoration failure is separate from the final installed-Chrome run. None of these failed attempts is counted as a pass.

The separate [public station-road observation](assets/visual-itinerary-public-reference.json) shows exact Paris–Lyon station names, two OSRM road alternatives and estimated timing beside attributed IGN map tiles. It establishes no supplier availability, booking, GPS or receiving-app navigation acceptance.

![Chosen overnight stop; synthetic suppliers](assets/visual-itinerary-night-en-390.png)

This remains web/PWA verification. Physical signed Android/iOS release, uncoached traveller usability, authentic hotel/fuel/EV availability and prices, live traffic, complete stop replacement and production operations remain open. No production service, reservation or receiving navigation app was launched by this stage.
