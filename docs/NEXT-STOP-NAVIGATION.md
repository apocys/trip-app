# Navigate one stop at a time

This R17 stage makes the **next stop** the primary navigation action. Miloroute keeps the itinerary and delegates driving to the chosen map app. Live traffic, receiving-app acceptance and signed physical releases remain separate gates.

## Traveller flow

The chosen road shows a compact address card, a reached-place count and **Navigate to next stop**. The next place is the first unmarked chosen stop, then the final destination. Addresses and map pins remain human-readable; coordinates only occur in outbound links and device-local trip data.

Choose Google Maps, Waze, Apple Maps or Organic Maps. This explicit app preference is retained on the current device/origin. Opening navigation requests no Miloroute GPS fix, supplier, booking or reservation action. A receiving app still needs its own permissions, installation and supported route.

Google and Apple receive the exact destination with the starting point omitted. Their documented links allow the receiving app to choose the start/current location; an unavailable position can require the traveller to enter it. Waze retains its existing destination-only link. [Google URL contract](https://developers.google.com/maps/documentation/urls/get-started), [Apple Map Links](https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/MapLinks/MapLinks.html).

Organic Maps' reviewed two-point format requires an explicit starting point. Its card therefore shows **the previous planned place**, and the exact planned pair is sent. Install the app and download maps before departure; check that start in Organic Maps. Native unavailable feedback offers installation or another app without changing the trip. Late failures after changing apps, closing the dialog or advancing the trip are ignored. [Existing Organic contract and receiving-app limits](NAVIGATION-REUSE.md).

Returning to Miloroute never marks arrival. **Reached this stop** asks for a second explicit confirmation naming the place. Cancel and Escape leave progress unchanged. **Undo last reached stop** recovers the previous target, including after the final destination. A trip declared complete has no next-stop launch. These are traveller declarations, not GPS observations, completed reservations or verified driving/rest history.

On short portrait phones, a closed-options search editor scrolls independently and leaves a usable results sheet. The cap applies to the 701–800px portrait gap; shorter keyboard layouts and open Trip options retain their existing editor. It has no focus-dependent size change that could move Plan during a tap. The sheet reserves scroll clearance below its sticky handle; normal Easy and Customize taps are checked separately.

Whole-itinerary export, sharing and the labelled simulated road replay remain secondary. Every ordered Google segment and existing per-leg alternative remains available; sharing never silently drops later stops. Receiving maps recalculate their roads and times; Miloroute prices and reservation notes do not transfer.

## Continuity and isolation

The progress model is bound to departure date, exact endpoint labels/points and ordered canonical stop IDs/kinds/points. A changed date, endpoint, replaced stop or order resets progress. Renewed road IDs, quotes, timing estimates and reservation-note changes alone do not advance/reset it. The date field updates the visible target immediately, including before blur. Progress never supplies starting energy, continuous-driving history or current source authority.

**Save trip** retains a sanitized progress declaration with the device-local road history. Opening that saved trip restores its matching progress, then performs the existing road-only refresh when online. Subsequent explicit Reached and Undo update that opened saved record only if the date and exact itinerary still match. New unsaved trips need Save to retain progress. Another trip, deleted record, malformed progress or denied/full storage cannot overwrite valid history; failures keep the current tab usable and show feedback. Legacy saved roads start at zero.

Saving includes only schema version, bounded reached count and itinerary identity. Provider tickets, launch success, GPS observations and arbitrary extra fields are omitted. The preferred app is a separate fixed enum; it contains no journey or coordinates. No account synchronization, background tracking, automatic arrival callback or automatic native launch is added.

Offline retains chosen addresses and manual progress; a retained-plan warning calls for recheck. Outbound links do not establish downloaded maps, offline routing, supplier freshness or current availability. [Offline scope](MOBILE.md), [saved road/recheck boundaries](TRIP-RECHECK.md).

## Acceptance

The new pure regressions cover ordered progression through the destination, bounded Undo, current-location versus planned-pair URLs, changed trip/date/order, rejected malformed progress, safe preference storage and isolated saved-record updates. The served scenario uses normal address selection, a chosen break, navigation actions, Save, reload and Open, including default Easy/Customize short-phone taps, failed/late synthetic native replies, no arrival on launch/return, immediate date reset and EN/FR phone/foldable layouts. Synthetic road/native fixtures are **TEST ONLY**; external receiving requests are blocked and no actual GPS fix is collected.

The [v128 full receipt](assets/navigation-next-release-verification.json) records **2,072 Node tests, 208 groups in 14 served browser suites, lint (424 files), typecheck, 224 matching runtime files and 170 source/build/served shell URLs**. All executable source hashes remained unchanged during the final run. Its dirty checkout/revision and original receipt hash are preserved; only repository report paths are rewritten. The additional source-bound mobile/stop/replay reports below add 39 groups. [EN390 chooser](assets/navigation-next-stage-navigation-next-en-390.png), [FR320 chooser](assets/navigation-next-stage-navigation-next-fr-320.png), [short Easy320](assets/navigation-next-stage-navigation-next-easy-320-short.png) and [visual verdict](assets/navigation-next-visual-verdict.json) retain the scoped visual evidence. Signed Android/iOS exact destination/entrance, actual app launch/return, download preparation, weak signal and physical lifecycle acceptance remain open. No production service, paid supplier or booking is activated by this stage.

A [separate public reference observation](assets/navigation-next-public-reference.json) selected actual IGN Paris/Lyon station candidates and received two OSRM road alternatives. The real Google Maps browser opened the outbound destination point and used its own starting position. It labelled the station pin as nearby **Maison Pradier**; exact venue/entrance identity is therefore **not accepted**. This reinforces R07/R17: a transferred point is not proof of a correct entrance or business label. Returning left progress at zero. No receiving screenshot containing account/location UI is retained.

Additional source-bound regressions cover [mobile GPS/alerts with synthetic devices](assets/navigation-next-mobile-verification.json) (12 groups), [ordered stops and editable stay details](assets/navigation-next-stops-verification.json) (15 groups), and [secondary simulated replay](assets/navigation-next-replay-verification.json) (12 groups). The old served-stop dates and discovery path were repaired; the replay clock advances past the real toast lifetime before inspecting tap geometry. Each final report checks unchanged source. These are browser fixtures, not new physical-device evidence. Enlarged French text and whole-control visibility remain R25 acceptance.
