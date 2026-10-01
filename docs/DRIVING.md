# Driving and road preview

The current product delegates driving to navigation apps. Miloroute provides trip/stop/cost planning and an optional animated road preview. This follows the user's 1 October decision to avoid competing with Google Maps/Waze traffic and guidance.

## Navigate

1. Confirm precise addresses or pins and add ordered stays/breaks.
2. Tap Navigate, then Google Maps or a leg's Waze/Apple Maps/Organic Maps action.
3. For Organic Maps, install the app and download the required maps before departure. Each leg receives its confirmed start and destination.
4. Check the receiving app's road route and restrictions; it calculates its own roads, traffic and time. Costs and reservation notes remain in Miloroute.
5. Return to Miloroute for the next planned leg. No completion callback, continuous in-app tracking or automatic booking is claimed.

[Navigation integration](NAVIGATION-REUSE.md) explains URL formats, app support and limitations.

## Road preview

The secondary **Road preview · simulated** disclosure launches an explicitly labelled 6× replay on fresh, validated provider maneuvers. It requests no device GPS. The blue road/car, turn instructions, reported lanes, heading-up view and optional raster perspective help review the route. Pause, End and planned-stop Continue controls retain user control. Local voice is optional. Perspective is a CSS tilt of a raster map rather than 3D buildings.

![Historical real public Paris route, with a simulated car](assets/driving-real-route.png)

This capture uses real provider roads and a simulated car. It is not physical GPS evidence. Sample prices stay labelled and real unknown costs stay unknown.

The backend reuses OSRM instruction geometry and the existing renderer; optional configured TomTom instructions remain supported. The public FOSSGIS router remains development-only, is disabled in production, and provides no guaranteed traffic service. [OSRM API](https://project-osrm.org/docs/v5.24.0/api/)

Historical saved/old routes need a fresh recheck for replay. The preview does not establish road entrances, legal access, future prices, charging feasibility, traffic or reservation availability. Remote map tiles and provider API responses are not cached as offline navigation data.

## Prototype evidence retained

Before the external-app decision, the foreground controller/native-watch prototype passed 240 Node tests, 97 browser groups and twelve isolated container checks. The running app completed a public Paris provider-route replay through Tour Eiffel → Arc de Triomphe → Place de la Concorde: 4,960 m, 734 seconds, two legs, fourteen instructions, an explicit stop and final arrival. A separate 333-sample replay reached the same final state. Browser GPS/reroute/voice responses in automated checks were TEST ONLY fixtures.

The prototype includes guarded recent-fix matching, waypoint continuation, foreground watch lifecycle, local voice and bounded/cancelled reroutes. The native shell compiled unsigned and exercised pending/denied/background consent. Physical driving and successful continuous native fix delivery were not established. These live-controller paths remain source code rather than exposed product navigation. Google/Waze/Apple/Organic handoff validation now defines driving acceptance.
