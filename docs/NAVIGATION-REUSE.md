# Navigation integration decision

Updated 2 October 2026 after the user's direction: **Miloroute plans the trip; Google Maps, Waze, Apple Maps or Organic Maps handle driving.** We do not need to compete with their traffic-aware navigation. The default product flow delegates driving and provides basic Organic Maps support through installed-app links.

## Delivered handoff

[Next-stop navigation](NEXT-STOP-NAVIGATION.md) is now primary: one human address, explicit preferred app, manual Reached/Undo and matching saved-trip continuity. Whole-itinerary export remains secondary. Google/Apple next-stop links delegate the start to the receiving app; Organic explicitly uses the previous planned point. No launch or return declares arrival.

For whole-itinerary export, Google Maps is the primary action. Ordered stops are retained, with multiple numbered parts when needed. Waze appears first in each leg's alternatives and navigates from the device's current position. Apple Maps remains available.

Organic Maps receives one installed-app route link for each ordered leg, using its app scheme in the browser and app-only HTTPS links in the native shells. The confirmed start/stop/destination pairs stay visible, so an overnight or charging stop is not silently omitted. Install the app and download the needed maps before departure. Get Organic Maps opens its official download page.

The receiving app recalculates its own roads and times. Miloroute's selected road geometry, cost estimate, charging availability and hotel/reservation notes are not transferred. A different road can change tolls, distance, energy and arrival time; check the external route before leaving. No automatic trip-completion or waypoint callback is claimed.

## Organic Maps contract

The basic [official API](https://omaps.app/api) route is:

```text
https://omaps.app/route?sll=LAT,LON&saddr=START_LABEL&dll=LAT,LON&daddr=END_LABEL&type=vehicle
```

The [current native parser](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/libs/map/mwm_url.cpp) expects those five parameters in that order. Both labels are encoded as text; coordinates use latitude,longitude. Only the fixed Organic Maps `om://route` app scheme and its fixed HTTPS universal-link equivalent are constructed; no custom callbacks, arbitrary scheme inputs or provider credentials are included. Missing coordinates or an oversized link disable only that Organic Maps leg, leaving the other providers available. The app retains human-readable labels rather than printing coordinates.

Its official examples advertise v2 multi-stop links, but the reviewed parser/iOS route adapter did not establish released v2 compatibility. The implementation uses the verified two-point format instead. [iOS route adapter](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/iphone/Maps/Core/DeepLink/Strategies/DeepLinkRouteStrategyAdapter.mm)

The HTTPS host is registered by [Android](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/android/app/src/main/AndroidManifest.xml) and [iOS](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/iphone/Maps/OMaps-Release.entitlements). Actual launch depends on installation, platform settings and app version. Desktop/non-installed cases require app installation; [Get Organic Maps](https://omaps.app/get?api) remains available. A link click alone is not proof of native navigation.

This integration installs no SDK, copies no map binaries, forks no upstream application and adds no dependency or paid account. The binary-map white-label licence reviewed earlier applies to a future embedding/rebranding strategy, not this outbound installed-app handoff.

## Why these projects were evaluated

[Organic Maps](https://github.com/organicmaps/organicmaps) has an established offline maps/routing/voice native application. Its current Android tree includes a genuine SDK; native 3D/buildings, lane and background implementations exist. That made it a stronger native-engine candidate than the foreground web prototype. Those features are now provided by the user's Organic Maps installation; embedding its engine is outside the revised scope. It does not automatically provide Waze traffic or Miloroute's live cost/stay/EV services.

[OpenRoute](https://github.com/Prateet-Github/openroute), reviewed at [194971b](https://github.com/Prateet-Github/openroute/commit/194971b02562c7c07661dd9d468b096b78a798c6), is a simple Leaflet/OSRM route preview. Its [mobile code](https://github.com/Prateet-Github/openroute/blob/194971b02562c7c07661dd9d468b096b78a798c6/frontend/src/MobileApp.jsx) does not implement live turn-by-turn driving, rerouting, voice, offline packs or native navigation; “Light traffic” is literal text. The [backend](https://github.com/Prateet-Github/openroute/blob/194971b02562c7c07661dd9d468b096b78a798c6/backend/server.js) logs/broadcasts unscoped location messages. Its README/manifests also disagree on licence and no licence file was present. It is not adopted.

## Miloroute preview and acceptance

A secondary Road preview disclosure retains a clearly simulated 6× car replay on provider geometry, with stop gates and optional local voice. It makes no GPS request and is a planning aid. The previous foreground driving controller/native-watch code remains a tested prototype; no live driving launch is exposed in the product interface. Its earlier evidence is historical, not the current navigation contract.

Verify actual receiving-app installation and route/stop transfer on physical iOS/Android devices, including returning to Miloroute for the next leg. Test unavailable apps, stale/offline saved plans, map download preparation, supported formats and long trips. No Organic Maps native build, app-store binary, physical-driving test or production deployment was performed during this integration.


Organic Maps absent-app guard (final integration): browser actions use the installed-app `om://route` format and keep the official Get-app link visible. The iOS bridge receives the fixed HTTPS universal link and uses `universalLinksOnly`, returning unavailable rather than opening an unrelated browser map; unavailable feedback appears inside the navigation dialog. A live desktop check of the provider's HTTPS `/route` fallback exposed an unrelated map, so that fallback is not used as a browser route preview. Installed-app handling and downloaded maps still require physical-device verification. No SDK or custom-scheme access was added to the native bridge.

The Android container tries canonical HTTPS Organic Maps `/route` intents only with `app.organicmaps`, then `app.organicmaps.web`. The latter is the package in the [official direct-download release tested on 2 October](https://github.com/organicmaps/organicmaps/releases/tag/2026.09.29-32-android). The first real installed-app test exposed the missing second package; the corrected handoff passed two ordered launches and genuine Back returns on an isolated API 36 emulator. Each return restored the native channel and a separate explicit action. A real first-use Organic Maps location prompt was denied. The screenshots show startup, not a calculated route; onboarding, map preparation and physical navigation remain unverified. [Exact acceptance and limits](NATIVE.md#organic-maps-android-launch-and-return--2-october-2026).

Absent handlers return unavailable and keep the current bridge usable. Alternate/encoded Organic Maps paths are refused rather than sent to a browser. No SDK, binary map redistribution, traffic feed or new package dependency is involved.
