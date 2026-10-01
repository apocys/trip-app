# Navigation foundation comparison

Checked 1 October 2026. Organic Maps is the leading candidate for **native mobile driving**. Keep Miloroute’s web planning experience and shared cost/stay/provider backend. OpenRoute is a UI reference rather than a navigation foundation. This is a source assessment; no upstream project was installed, built, copied or integrated in this stage.

## Organic Maps

Reviewed [master at 80e57b2](https://github.com/organicmaps/organicmaps/commit/80e57b2617bcf57f2546583f19fc617571452f30). Its [official features](https://organicmaps.app/) include offline maps/search, car turn-by-turn voice guidance, CarPlay and Android Auto. That existing native functionality is closer to the requested product than our current foreground web driving implementation.

The C++ [framework](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/libs/map/framework.hpp) exposes 3D/building controls. [Native lane widgets](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/android/sdk/widgets/lanes/src/main/java/app/organicmaps/sdk/widgets/lanes/LanesView.java) exist; completeness depends on map data. [iOS location code](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/iphone/Maps/Core/Location/MWMLocationManager.mm) and the [Android routing service](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/android/libs/routing/src/main/AndroidManifest.xml) contain background-driving implementations. These do not establish field reliability in a Miloroute build.

The current [Android SDK module](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/android/sdk/build.gradle) is a native library with publishing configuration. It is not accurate to say there is no SDK. A stable published artifact/build route still needs verification; an Android integration may require a pinned source build. iOS requires integrating its native C++/Objective-C++ engine and map surface. This is not a browser JavaScript replacement.

[Source code](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/LICENSE) is Apache 2.0, but [supplied map binaries](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/DATA_LICENSE.txt) have separate terms: visible attribution and written permission for white-label/rebranding use. Obtain permission before using their supplied binaries in Miloroute, or evaluate generating and hosting our own compliant map packages from appropriately licensed source data. Do not assume their download servers are free commercial infrastructure. Source/data/dependency notices remain necessary.

[Default configuration](https://github.com/organicmaps/organicmaps/blob/80e57b2617bcf57f2546583f19fc617571452f30/private.h) has an empty traffic-service URL. Organic Maps does not automatically supply Waze traffic, social incidents, live fuel/tolls/charging tariffs or hotel bookings. These remain separate Miloroute provider/product responsibilities.

## OpenRoute

Reviewed [main at 194971b](https://github.com/Prateet-Github/openroute/commit/194971b02562c7c07661dd9d468b096b78a798c6). Its [mobile source](https://github.com/Prateet-Github/openroute/blob/194971b02562c7c07661dd9d468b096b78a798c6/frontend/src/MobileApp.jsx) draws the first two-point OSRM polyline and displays distance/duration. It does not request maneuver steps or implement driving voice, waypoint progression, rerouting, native/offline navigation or 3D rendering. “Light traffic” is literal UI text, not a traffic feed. The desktop implementation follows the same route-preview approach.

The [backend](https://github.com/Prateet-Github/openroute/blob/194971b02562c7c07661dd9d468b096b78a798c6/backend/server.js) logs and broadcasts location messages to all other clients, without authenticated trip membership. That is unsuitable for Miloroute location sharing. Its README’s MIT statement conflicts with ISC manifests, and the reviewed tree has no LICENSE file. Clarify rights before copying code.

Its [search source](https://github.com/Prateet-Github/openroute/blob/194971b02562c7c07661dd9d468b096b78a798c6/frontend/src/LocationSearch.jsx) makes public Nominatim autocomplete requests, conflicting with the [public service policy](https://operations.osmfoundation.org/policies/nominatim/). Open source map data does not mean unlimited free hosted APIs. Replacing our current app with this wrapper would remove implemented driving features and introduce additional provider/privacy/licensing work.

## Recommended implementation path

1. Keep the web/PWA planner for trip design, alternatives and precise addresses. Retain the shared Miloroute backend, itinerary/quote contracts and original Milo identity.
2. Prototype a pinned Organic Maps native map/routing integration on iOS and Android. Separate the application’s planner UI from the driving surface; send all ordered trip stops into the engine. Build this before committing to a full fork or claiming drop-in SDK availability.
3. Validate public-landmark routes on both platforms: visible roads/car/waypoints, 3D coverage, lane/voice instructions, deliberate break/stay continuation, rerouting, offline packs, screen lock/background and eventual car displays. Test physical devices, not only replay/simulator.
4. Select a lawful map-package and update/distribution strategy. A France/pilot-region scope bounds storage/build/download costs; free source code does not remove native engineering or hosting costs. Obtain provider terms/prices before estimating production spend.
5. Connect toll/fuel/EV/traffic/stay services above the engine with freshness, unknown-price handling, request caps and explicit location-transfer disclosure. Offline driving must remain useful when cost/inventory providers cannot refresh.

This path is an engineering recommendation from inspected architecture and features. A Miloroute Organic Maps build, data permission, native binary, performance measurements and field acceptance have not been completed. The existing embedded foreground drive remains available while the native integration is evaluated.
