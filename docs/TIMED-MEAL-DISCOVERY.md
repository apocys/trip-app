# Food along a dated meal window

The precise planner can search for food along an uninterrupted road, including a trip with no existing stops. Set the trip date, departure clock and timezone, open Meals, and choose **Find food along this leg** for a lunch or dinner window. The app locates an approximate search area from the selected provider road's ordered step times, then lists several reported restaurants, cafés or fast-food places when the source has them. Map pins and human place labels replace numeric coordinate labels.

The source clock is a baseline estimate, not traffic-aware arrival. A slow road step and a stationary provider delay retain their own reported duration. Missing or inconsistent timing produces **No timed position available** and makes no restaurant request; a road-distance fraction is never substituted. Only the known timetable prefix is usable. Hotel-only gaps, invalid local clocks and skipped/packed meals do not produce invented searches. The area leaves the chosen minimum meal duration inside its dated window; actual detour, walking, queue and service time still require review. Windows use the explicitly selected trip timezone, which is not a verified venue timezone.

Each food listing retains its independent OpenStreetMap identity and original source date. Address, cuisine, raw opening-hours text, phone and website appear only when reported. Google review links open an external search; no matched Google rating is imported. Opening at arrival, dietary suitability, whole-party cost and legal entrance remain unknown. A mapped point or geometry centre is not a verified entrance on the correct motorway carriageway.

**Review & compare detour** prepares the existing break shortlist. Review access/direction and insertion position, acknowledge the access uncertainty, compare actual roads, then separately Add. Generation never inserts a stop or books. Adding invalidates the previous road and requires a fresh road/timetable check; it does not automatically record the meal duration, price, qualified rest or meal fulfilment. A detour can move the meal outside its original window. The eight-stop limit applies.

## Bound source requests

`POST /api/meal-areas` accepts exactly `{quoteToken,routeId,windowId,context}`. Context contains only `{departureDate,schedule,stops,mealPreferences}`. The server resolves its private current road, checks that declared stops match its ordered waypoint labels/coordinates, recomputes the dated meal agenda and derives the selected leg position. It returns either an approximate area with a private token or an explicit unavailable/unknown result. No upstream request occurs here.

`POST /api/meal-restaurants/search` accepts exactly `{mealAreaToken,radiusMeters}` with radius 500, 1000 or 2000 metres. Arbitrary coordinates, query text, URL or meal position cannot authorize source discovery. Tokens retain a private cloned context, are bounded to the original road deadline and use a maximum hundred-entry ephemeral registry. Source expiry is the earliest of the original listing date plus fifteen minutes and the original road deadline. Expiry during a held upstream request discards all listings.

Both endpoints enforce JSON, same-origin, body-size and shared API limits. Searches use the same process-wide restaurant source/cache/budget lane as [nearby food discovery](RESTAURANT-DISCOVERY.md); generating another timed area does not bypass its concurrency or daily limits. Production defaults disabled pending an approved hosted source and durable quotas. Source data/API responses are excluded from the offline shell cache. Only the pure timed-road browser modules are exposed; server planner/demo modules remain unavailable as static files.

Changing roads, stops, departure, timezone, meal preferences, food profile or radius invalidates prior results and pins. Cancellation and page/offline events suppress late publication. The area is checked against the current derived position before the second request and again before any choice/contact/map action. Original expiry removes cards without refreshing their source clock. Separate `meal-food` pins avoid collisions with the finder near existing stops.

## Remaining experience work

- Bounded earlier/middle/later positions across a meal window, with explicit source coverage and a fixed request allowance. A single motorway point can have no mapped food within the chosen radius.
- Dated venue opening, independently verified entrance, food suitability and whole-party prices; a recommendation based on feasible meal evidence.
- Recompute timing and meal obligations after detour insertion; preserve meal intent/duration and explicit missing costs in the complete plan.
- Venue timezone, day-specific overrides and persisted profile/draft meal preferences.
- Complete bounded Easy/profile-driven generation across day trips and overnight trips, with energy, stays, meals, rest and budget obligations; alternatives and atomic reviewed Apply.
- Exact matched Google details under the approved display path, approved source operations, signed phone acceptance and production hosting.

This is timed-area discovery, not completed Easy mode, one-click planning, a reliable live venue service or production deployment. Fixtures validate interactions and contracts; they cannot prove actual venue access, opening, rating, availability or booking.

## Verification — 3 October 2026

**1,288 Node tests** pass, including seventeen meal-area/service/client/HTTP groups and source road timing regressions. Typecheck, syntax/JSON/source hygiene for 299 files, dependency-free build and diff checks pass. **18 new served browser groups**, **18 nearby-food regression groups**, **16 meal-agenda**, **18 timetable** and **seven food/charging selection** groups pass. The new report freezes 22 source hashes, uses real elapsed expiry and verifies initial-area expiry as well as immediate revocation after an energy duration edit. Tiny Node/Chromium trigonometric differences are tolerated only within five millimetres; timing, source fields and captured restaurant-area/token equality remain exact.

[Served evidence](assets/meal-road-verification.json) · [French phone](assets/meal-road-phone-fr.png) · [desktop dated area](assets/meal-road-desktop-en.png) · [visual verdict 94/pass](assets/meal-road-visual-verdict.json).

The [single actual public-landmark probe](assets/meal-road-public-probe.json) used two IGN address lookups, one OSRM reference road and one food request, with no paid account calls or retries. Tour Eiffel → Place Bellecour returned 463.927 km, 17,895 reported driving seconds and 8,606 geometry points. An 11:00 Paris-clock departure derived the 12:45 lunch area from timed guidance. The food source returned **no-data** within 1 km; no restaurant recommendation was invented. This confirms the request/model path at that moment, not reliable source coverage, live traffic, venue access/opening or a physical-device trip.

Reproduce served fixture acceptance with an existing Playwright runtime:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/meal-road-search-browser-check.mjs
```

The shell cache v83 includes the new UI and pure shared modules; APIs and source results remain excluded. No production service or booking was deployed.

The [local served smoke check](assets/meal-road-local-smoke.json) verifies nine served files match source, all 126 shell assets resolve, both invalid endpoint bodies fail closed, private shared planner modules remain inaccessible and browser source reports still match. Configuration-only production preflight keeps the food source disabled and makes no upstream probe.

The next [bounded meal-corridor stage](MEAL-CORRIDOR.md) now searches up to three timed areas in one deliberate action. The single-area contract and explicit detour review remain available.

The [reviewed meal-pause stage](TRIP-MEALS.md) now preserves dated meal intent and the traveller’s reviewed duration through insertion and saved/retained plans, then checks timing from a freshly recalculated road. Venue hours/access/cost and complete orchestration remain open.
