# Native map SDK roadmap

Status: planned, added at the user's request on 2 October 2026. No SDK, dependency, account or paid service has been activated. Miloroute continues to plan trips and hand driving to Google Maps/Waze, with basic installed Organic Maps links per leg.

## Candidate platforms

| Platform | Candidate | Proposed evaluation |
| --- | --- | --- |
| Android | [Google Maps SDK for Android](https://developers.google.com/maps/documentation/android-sdk/overview) | First prototype for a native planning map: gestures, numbered stops, route overlays, selected-place cards and explicit foreground location. |
| Android | [Yandex MapKit SDK](https://yandex.com/maps-api/products/mapkit) | Alternative benchmark; measure target-country coverage, commercial terms, SDK size, privacy and cost before selecting. Yandex also supports iOS, but it is not the proposed iOS default. |
| iOS | [Apple MapKit / MKMapView](https://developer.apple.com/documentation/mapkit/mkmapview) | First prototype for native map presentation with annotations, route overlays, accessible selection and foreground location. |
| Web/PWA | Existing web map | Retain the web planner; native SDKs do not automatically supply a browser implementation. |

Recommendation: prototype Google on Android and MapKit on iOS; keep Yandex as a measured alternative. This is a proposed evaluation order, not a completed selection or a claim of lower cost or better coverage.

The linked official Google, Yandex and Apple candidate documentation was checked on 2 October 2026. Recheck terms and prices when starting the prototype; no pricing commitment is made by this roadmap.

## Implementation sequence

1. **Record terms and economics.** Check current prices, eligible billing region, display/attribution rules, route-overlay rights, caching and privacy for France/Europe first. Google requires a billing-enabled project and restricted API key; [its usage guide](https://developers.google.com/maps/documentation/android-sdk/usage-and-billing) distinguishes map use from separately priced services. Budget map loads, address/Places queries and routing independently. Use enforceable quotas where supported; a billing alert alone is not a spending cap. Hermes supplies chosen credentials and operator decisions later.
2. **Build a small native planning-map prototype.** Replace only the map surface in each existing native container. Reuse the planner's confirmed points, stable stop IDs and selected road. Support fit route, pan/zoom, start/destination and numbered stop pins, hotel/fuel/EV/aire markers, selected-place cards and one-shot location after a tap. Preserve Miloroute styling and Milo around provider attribution. Keep numeric coordinates internal.
3. **Keep one itinerary across surfaces.** Define the minimal map events for selecting a pin, confirming a point and opening an existing card. Test point order, repeated/coincident stops, stop edits and return from an external map app. Before drawing a third-party route on a basemap, confirm that both suppliers permit the overlay. Never substitute a different road while retaining the old cost/time estimate.
4. **Handle degraded service.** Show a concise unavailable state when tiles, permission, credentials or quotas fail; retain address cards and external navigation actions. Do not promise SDK offline maps or cache provider tiles without permission. Basic Organic Maps remains an independently installed alternative requiring regional maps.
5. **Compare and release deliberately.** Run the same public long-trip case on physical Android/iOS phones: map readability, precise anchors, all ordered stops, screen-reader access, reduced motion, rotation, memory/startup/battery behavior, denied GPS, network loss, navigation launch and return. Record the measured cost assumptions and commercial/privacy checks. Select the SDKs, then sign and stage the native release.

## Acceptance boundary

Embedded maps improve planning and place selection. A map SDK alone does not establish live traffic routing, voice guidance, background navigation, lane guidance or Waze parity. Traffic layers, search and routing have provider-specific availability and terms. The selected release continues external driving handoffs; adopting an embedded navigation SDK would require a separate product decision and acceptance plan.

Complete this evaluation before adopting a native map dependency. It is a roadmap enhancement rather than evidence that the current app contains these SDKs, or a prerequisite for shipping the existing handoff-based planner. Samples and unknown trip costs keep their existing labels.
