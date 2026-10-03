# Meals along the way — 3 October 2026

Delivered: an EN/FR meal agenda in the precise trip panel. It uses the chosen date, departure clock, road legs, explicit pauses and overnight departures. Each relevant travel day shows lunch/dinner windows. When declared pauses fit, it recommends the longest usable overlap and lists the other suitable pauses. Pin actions select the existing stop on the map; restaurant actions open an external Google Maps search near that selected point. Choose a food stop opens the existing selectable motorway-food directory.

Lunch 12:00–14:00, dinner 19:00–21:00 and a 30-minute meal are editable product defaults. Each meal can instead use packed food or be skipped. The meal length accepts 15–180 whole minutes; windows stay within one calendar day. Daily meal defaults can be explicitly saved and reused in a [traveller profile](TRAVELLER-PROFILES.md). Current trip edits remain in the page session unless saved to that profile; per-day overrides and persistence in saved road drafts remain open. Clearing the whole trip resets them. Editing them does not start provider requests, insert stops or change reservations.

## What the recommendation establishes

Only **timing fit** at an already selected address. A break must have enough declared pause time inside the meal window. Separate energy activity occurs before that pause and contributes no dining time. This does not establish concurrent eating/charging, qualified driving rest, parking permission, walking access, menus, allergy safety, restaurant availability or cost. A timing-fit recommendation can still be unsuitable for food.

Missing timing exposes only the known prefix; nothing restarts after an unknown pause or energy duration. Conflicting schedules suppress opportunities. DST gaps/duplicated local clocks need correction. All windows use the explicitly selected trip timezone, not a verified restaurant timezone. Hotel-only days are excluded. An overnight meal at a hotel still needs a separate restaurant source and is not inferred here.

A [timed food search](TIMED-MEAL-DISCOVERY.md) is now available for suggested windows with known road legs, including direct trips without stops. It uses source step times, returns an approximate search area and then reported places. Missing guidance remains unknown; no distance-only meal position is used.

A short drive outside the configured windows has no forced meal. A drive inside a window without a suitable known pause shows that a stop remains to be chosen. It does not invent a roadside position from average speed or draw a restaurant marker on the road. At most the first 30 active travel dates are evaluated, with an explicit truncation notice. The interface initially reveals six windows and expands further batches with keyboard focus on the new content.

Actionable choices require the exact current ordered provider road, source identity and a road observation/ticket within its deadline. Saved historical roads and expired/mismatched responses offer recheck, with no meal actions. Expiry removes choices automatically; each search/map/directory action checks freshness again.

## Google and food selection

The Google action is a deliberate external categorical search. It uses the selected point and the traveller's dietary preference as a search term where present. It does not claim a matched Google Place ID, import ratings, verify dietary suitability, request Places APIs or cache provider content. Google returns its own listings; verify the exact venue and dated hours there. [Google's Maps URL contract](https://developers.google.com/maps/documentation/urls/get-started) supports categorical searches without an API key.

The food-directory action reuses the existing reviewed service-area meal selection: choose a listed outlet, confirm its exact area/address and direction, compare the actual detour, then Add. Directory outlets are not independently verified restaurant entrances. The selected meal intent remains attached to the area stop. No restaurant phone number, rating, opening time or booking is invented from the enclosing motorway area's information.

## Verification

**1,242 product tests pass**, including 14 meal-model groups. Typecheck, syntax/JSON/source hygiene and dependency-free build pass. **16 served meal browser groups** cover dated lunch/dinner, recommendations/alternatives, map selection, external URL identity, packed/skipped meals, minimum duration, invalid windows, incomplete-prefix repair, expiry action guards, focus-preserving edits, short trips, DST repair, pagination and EN/FR 320/390/1440 layouts. **18 timetable regression groups** and **seven food/charging selection regression groups** also pass.

The [meal browser report](assets/meal-agenda-verification.json) records frozen source hashes and scope. All acceptance roads/addresses are labelled TEST ONLY fixtures; external browser resources are blocked. The map shows fixture geometry, not real driving. No actual Google listing/rating, restaurant hours, dietary suitability, booking, GPS device or production service was validated. The ten-day continuous-leg fixture exercises pagination only and does not validate safe multi-day driving.

A separate [public-landmark probe](assets/meal-agenda-public-landmark-probe.json) used actual IGN/OSRM reference responses for Tour Eiffel → Place Bellecour: 463.927km, 17,895 seconds of reported driving and 8,606 road geometry points. A 10:00 Paris-clock departure on 3 October yields a lunch window, with no restaurant recommendation invented. This is a point-in-time API/model check, not a real venue, browser guidance or production acceptance check.

Reproduce using an existing Playwright module:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/meal-agenda-browser-check.mjs
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs SCHEDULE_CACHE_VERSION=81 node scripts/trip-schedule-browser-check.mjs
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/stop-selection-browser-check.mjs
```

The timetable regression now chooses a future fixture year, avoiding the main form's past-date validation without weakening it. Scripts close their own browsers and servers. Shell v81 includes all four meal assets; API/data responses remain excluded from offline storage.

## Next release gates

Verified independent restaurant identity and permitted ratings display; actual entrance/direction/detour/hour checks; contact fallback; hotel-arrival meals; per-day/venue-zone overrides; per-day overrides and meal-preference persistence in saved road drafts; bounded complete-plan orchestration and explicit whole-party meal-cost obligations. The agenda does not alter the complete-trip cash calculation or make Easy/one-click production ready. Provider accounts alone do not close these gaps. Signed phone acceptance and production hosting remain separate gates.
