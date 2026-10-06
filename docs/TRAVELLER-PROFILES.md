# Saved traveller and vehicle preferences

Implemented **2 October 2026**, with reusable meal, fuel/charging and rest defaults added **3 October 2026**. A single, named profile is saved on this browser/app origin and device. Open it from the people icon beside the map-pin actions or **Saved**, which remains reachable while editing the energy sheet. Reuse is explicit; reloading the app does not apply a profile automatically. This is the reusable-settings stage of [the experience roadmap](EXPERIENCE-ROADMAP.md), not Easy mode or one-click trip generation.

The [returning-profile stage](GUIDED-PROFILE.md) now returns explicit reuse from the Easy trip check to fresh departure declarations. It waits for profile-triggered stop-context refresh and revokes stale returns. The original storage/privacy contract below remains unchanged.

## What travellers can do

1. Set party, rooms, driving/rest interval, trip/stay budgets, food and stay needs in Trip options.
2. Open My profile and name **Save current trip settings**. Optional energy fields and expandable meal, fuel/charging and rest defaults can be edited here. Blank rest thresholds stay unknown; daily meal windows have no stored trip date. Save is separate from Use.
3. On a later trip, inspect the saved party, vehicle, budgets, daily meal windows, fuel/charging filters and expandable energy assumptions, then choose **Use for this trip**. Keep this trip's exact addresses, departure date, stop identities and reservations.
4. Recheck today's starting battery/fuel inventory, guests, date and reserved-room requirements. Starting energy is cleared on every reuse. A fuel ↔ EV change also resets incompatible energy transactions and advanced energy/timing assumptions, following the existing vehicle-switch policy; stop identities and reservations remain.
5. Update through an explicit save of the current settings, or delete just this profile. Cancelling an edit does not change storage. Deleting the profile does not change the current trip or saved routes.

Phone inputs use the established 16px text and 44px targets. The compact profile icon shares the pin row, keeping Find routes visible even at320×700. A language change also refreshes map status/controls before any road is selected. Cards use existing icons, colours and expandable details; motion respects reduced-motion settings. EN/FR labels and errors are provided together. No location permission, account or system notification is requested by profile management.

## Data and application boundaries

`miloroute.traveller-profile.v1` retains a strict versioned allowlist: name; adult/child/room counts; vehicle energy kind; user-declared usable capacity, reserve, consumption, destination inventory, value of time and extra-driving limit; party-wide budgets; driving interval; food/stay preferences; optional lunch/dinner mode and daily windows plus minimum meal duration; compatible fuel grade or EV connector/minimum-power discovery filters; minimum qualifying break and overnight rest durations. Exact decimal precision and range limits match the energy planner. Energy can be incomplete, but malformed values cannot be saved. Unknown budgets and energy never become zero.

The profile excludes addresses, GPS, departure dates/energy, driving history, routes, itinerary stops, paid-source content, tariffs, quote tokens, booking records, account secrets and membership claims. Storage failure reports failure without replacing the existing profile. Corrupt, oversized or future-version records are not applied. A valid profile can repair invalid current trip options without saving those invalid options. Invalid energy entries can be corrected in the profile editor before saving.

Existing v1 profiles remain usable without migration: omitted new fields leave current meal, charging and rest defaults untouched. Explicit unknown rest thresholds clear those rules to unknown, never zero. Current-trip driving counters and same-kind stop purchases remain attached to that trip; profile reuse does not save or replace them. Switching energy kind follows the existing reset policy.

Open/save/reuse does not initiate road, venue, fuel, charging or paid-provider discovery. Existing local source-bound stop assessment may rerender the current trip. Reuse invalidates active energy comparisons and clears retained source-offer compatibility/tariff confirmations for renewed review; chosen source purchases and amounts remain trip-specific. cancelled/late responses cannot reapply the earlier vehicle assumptions. Meal/default changes revoke transient assessed timetables. Fuel-grade reuse cancels the active lookup and removes its stale results. EV filter reuse clears discovery, station selection and its quote display; filters do not confirm vehicle compatibility. Existing stop/quote comparison controllers recheck the changed party/preferences. A preserved reservation does **not** establish that it accommodates the new party: its own booked guest/date requirements must still match before a complete trip can be claimed.

A profile changed in another tab while the dialog is open must be reviewed again before Use/Delete. Local persistence has no cross-device sync, encryption or account backup promise. Clearing browser/app data or changing hosting origin may remove or separate it.

## Remaining work

Full vehicle identity, actual AC/DC charging limits, source-specific memberships and per-day overrides remain roadmap work. The saved minimum power is an infrastructure search filter, not the car’s charging ceiling. A saved E85 preference does not establish engine suitability; actual vehicle and station compatibility still require confirmation. No stored baseline guarantees vehicle range, charger compatibility, restaurant suitability or complete cash cost. The underlying road preview still excludes live traffic. Easy mode and profile-driven meal/energy/stay orchestration remain separate implementations, with the original source, budget, cancellation and review gates.

Physical signed-device acceptance and production hosting are open. Responsive browser acceptance is not a physical iOS/Android acceptance claim.

## Verification

[Current served workflow evidence](assets/profile-defaults-verification.json) records source hashes and eight acceptance groups: EN/FR at320×700,390×844 and1440×1000; reload without auto-apply; explicit reuse; exact addresses/date/confirmed stay retention; starting-energy clearing; update/cancel/delete; saved-energy review; language changes with unsaved fields; another-tab changes; invalid current options; future schemas and denied storage. One 390px run holds an actual local source-bound energy response during reuse and verifies that the late old-profile response cannot render. The added petrol/legacy case checks actual E85 controller reuse, explicit unknown rest and unchanged defaults when older fields are absent.

The geography is synthetic **TEST ONLY** and external browser resources are blocked. Local stop/energy assessments use the served server/controllers; no upstream supplier, paid call, booking, GPS or physical phone is involved. Reproduce with an existing Playwright runtime:

```sh
PLAYWRIGHT_MODULE=/path/to/existing/playwright/index.mjs node scripts/traveller-profile-browser-check.mjs
```

Focused tests cover strict persistence/privacy, old profiles, actual energy-controller same-kind/cross-kind/rest reuse, detached meal controls, retained dated meal intents and refused late fuel replies. The extended served workflow verifies applied meal windows, connector/minimum-power filters and rest thresholds at each EN/FR viewport. The current release passes 1,406 Node tests, 64 served browser groups, typecheck, 312-file hygiene and build. [Release evidence](assets/profile-defaults-release-verification.json) verifies 37 recorded source hashes, 11 changed served/built assets and all 127 v89 shell assets; APIs/data remain uncached.

[Phone entry](assets/traveller-profile-entry-fr-320.png) · [French profile](assets/traveller-profile-reuse-fr-390.png) · [Saved energy review](assets/traveller-profile-energy-review-en-320.png).

[French default editor](assets/profile-defaults-edit-fr-390.png) · [French reviewed defaults](assets/profile-defaults-review-fr-320.png) · [Collapsed reuse card](assets/profile-defaults-reuse-en-390.png) · [Visual verdict 94/pass](assets/profile-defaults-visual-verdict.json). No live supplier or physical-device acceptance is implied.

## Trip-specific departure and local stop feedback — 6 October 2026

[The simpler flow](TRIP-SIMPLICITY-2026-10-06.md) adds a departure-energy prompt. It reuses declared vehicle assumptions but clears current fuel/SOC on profile reuse and saved-trip loading; a prior trip is not a current reading. Local favourites/personal ratings use a separate `miloroute.personal-stops.v1` inventory with per-entry edit/delete and Clear controls in Saved. They are private soft preferences, separate from Google ratings; they do not override fresh feasibility checks.
