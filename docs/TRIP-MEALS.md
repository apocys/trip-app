# Reviewed meal pauses

Delivered 3 October 2026. A restaurant chosen from a timed road search carries its dated lunch/dinner window into access and detour review. The traveller reviews an editable **15–180 whole-minute pause**, seeded from their meal preference. Add publishes the exact new break with that duration in the timetable and a separate device-local meal-purpose note. Nearby untimed searches and ordinary fuel/charging/stay insertion retain their existing behavior.

## The traveller experience

After an explicit road recheck, the selected meal card shows its actual estimated meal interval and one of four timing states: **Fits your meal window**, **Outside your meal window**, **Pause too short**, or **Set the missing timings**. Edit pause duration opens and focuses that exact stop's timetable field. A satisfied unchanged window displays one selected card, with a deliberate Find alternatives action. Changed requirements and unsuitable timings keep the ordinary window search visible.

The meal starts after any separately declared energy activity and occupies the full declared break. Charging and eating are never silently overlapped. Dated windows use their captured explicit timezone; delayed departures, prior pauses and overnight departure assumptions affect the recomputed clocks. Unknown activity/duration, incoherent source legs, invalid or ambiguous local clocks remain unknown. A baseline search time or cumulative detour scalar is not treated as the restaurant's arrival time.

**Timing fit does not verify food, opening hours, dietary suitability, legal entrance, availability or cost.** Discovery retains its original source clocks and guards, and access acknowledgement/Compare/Add remains explicit. Duration changes need no source request and cannot turn a driving comparison into an opening-hours or whole-trip recommendation.

## State and preservation

`public/trip-meals.mjs` provides a strict version-1 optional `snapshot.meals` sidecar, capped at eight entries. Each entry binds one existing break ID and exact point to user purpose: meal, local date, timezone, same-day start/end and minimum duration. The editable duration remains canonical in `schedule.stops[].breakMinutes`. It does not store source tokens, venue inventories, ratings, computed ETA or supplier suitability. The strict nine-field routing stop schema remains unchanged. The subsequent [complete-plan timing stage](MEAL-ITINERARIES.md) forwards a validated optional note in `journey.context.meals`.

The stop controller creates the new ID, validates insertion/capacity and invokes the host's preparation hook before publication. The timetable controller validates both prospective sidecars before assigning either, without rendering or requests; publication then refreshes the UI and invalidates the old road. A host notification failure after publication returns committed success, avoiding a false rejection and duplicate retry. A preparation failure changes no stop.

Save/reopen and retained comparison Apply preserve the user meal note and schedule duration. Capture normalizes notes against the proposed stop list and includes them in duplicate-plan identity. Removing a stop, changing its kind or reusing its ID at another point prunes the note; moving the same stop preserves it. Invalid optional saved notes are omitted independently while a valid road, schedule and expenses survive. Historical/offline roads never establish a current fit.

The existing whole-party, whole-trip additional meal expense remains separate. Restaurant Add does not change it, infer a venue price or aggregate per-venue amounts into a possibly overlapping total. Explicit zero and unknown remain distinct through save/reopen.

## Evidence and open stages

See [served acceptance](assets/trip-meals-verification.json), [release checks](assets/trip-meals-release-verification.json), [French selected meal](assets/trip-meals-phone-fr.png), [duration review](assets/trip-meals-duration-fr.png) and [visual verdict](assets/trip-meals-visual-verdict.json). These checks use isolated source fixtures, actual controllers and real elapsed browser actions. They establish application behavior, not actual public venue availability, physical-phone navigation or production acceptance.

The subsequent [complete-plan stage](MEAL-ITINERARIES.md) enforces reviewed meal timing inside joint energy/rest expansion and assesses ordinary roads/stays without inventing energy feasibility. Full Easy/profile-driven generation still needs bounded coordinated discovery, permitted richer venue evidence, meal cash treatment and atomic reviewed whole-plan Apply. Source operations, Google details, signed devices and production hosting remain open. No account, paid service or deployment is activated by this stage.
