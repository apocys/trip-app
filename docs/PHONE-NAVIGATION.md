# Physical Android map handoff

On 2 October 2026, a connected unlocked Android API36 phone ran the actual planner through the existing local debug native container and isolated fixture TLS. Normal address searches selected Tour Eiffel and Musée du Louvre; Add break selected Arc de Triomphe, followed by an explicit road recheck. Three ordered Miloroute pins and two per-leg alternatives were present.

An actual tap on Google Maps opened the installed receiving application. Its activity received all three public point parameters, and its own calculated road preview displayed the first-leg origin/stop names and an overview with the origin, intermediate and final markers. The final destination's textual label was not independently verified. Controlled Back events returned to the actual planner, retaining both endpoints, the Arc stop and all three pins. The native bridge was available again.

Organic Maps was not installed. An actual tap after return produced the inline install message and kept Miloroute foreground. This verifies a real native action after app return and the missing-app path; it does not prove installed Organic Maps guidance. Waze was installed but not launched. No Miloroute location permission was granted or requested, no coordinate was injected, and no personal location or phone identifier is published. No driving/navigation session was started.

The Miloroute road metrics in this test are **synthetic**, while the receiving Google Maps road was calculated by that application. This distinguishes native handoff proof from production routing, traffic, energy, hotel or price evidence. The tested container was local debug with a scoped fixture CA, not a signed production-origin release. Its APK/source hashes and scoped observations are in [sanitized device evidence](assets/android-google-phone-handoff.json). Private UI dumps/screenshots were deleted; the temporary app, own bridges and fixture server were removed. Other app storage/settings were not cleared; the receiving app may retain the public test directions.

## Reproduce deliberately

1. Use an authorized awake/unlocked test phone with no existing `app.miloroute` installation to overwrite. Preserve operator apps and state. Google Maps must already be installed and usable. Read [native Android configuration](NATIVE.md#android-container--1-october-2026) for a debug build using an exact local HTTPS origin and a fixture CA; never use this origin, CA or debug key for production.
2. Import `startNavigationPhoneFixture` from `scripts/fixtures/navigation-phone.mjs`. Supply the local fixture server key/certificate and explicit loopback port, then add the matching device reverse. The fixture uses the actual application and private road registry, accepts only three public landmark points and supplies explicitly synthetic road metrics. It cannot query a provider, reverse-enrich a personal point or fabricate a road for an unlisted point. No fixture is included in the ordinary distribution.
3. In the actual app, search/select Eiffel for start and Louvre for destination, find roads, expand Stops, search/select Arc de Triomphe, Add break, then recheck roads. Open Navigate. Inspect the three ordered pins and the exact source addresses before dispatch.
4. Tap Google Maps and inspect the receiving application itself. Verify all stops, final destination and route parts; generated URL parameters alone do not prove receiving-app retention. Return and confirm endpoints, stop, map pins and another real native action. If Organic Maps is absent, its action must show inline feedback and keep the planner.
5. Remove only the temporary app, test bridges and private captures, then stop the fixture. Never clear the user's navigation-app storage or change system location/account settings as cleanup.

`node scripts/navigation-phone-browser-check.mjs`, with an existing `PLAYWRIGHT_MODULE`, runs a separate TEST ONLY actual-app browser regression. It covers public address selection, stop insertion, ordered Google/Waze/Organic URLs and bilingual short-road states. It does not launch a receiving app or substitute for the physical evidence. [Browser report](assets/navigation-phone-browser-verification.json).

## Short-road finding

The physical test exposed an incorrect message: a road with no overnight area and only a break said its overnight stays were already in the trip. Zero anchors now have a separate concise **No extra overnight stop suggested** state, while a fully covered required night retains the existing-stay confirmation. The builder remains disabled; users can still add intentional stops. English and French are included and the v70 shell refreshes the copy. A failing context regression and [actual browser baseline](assets/navigation-short-road-baseline-red.json) preceded the repair. Existing overnight preparation, reservations, source expiry and cancellation behavior remain unchanged.

## Remaining acceptance

Repeat with a signed production-origin build and approved routing, both supported languages, receiving destination labels, every multipart Google plan, installed Waze/Organic Maps, real share receipt, other supported devices/OS versions and return behavior. Physical road/car-screen driving, GNSS accuracy and notification lock/power variants remain separate gates. No paid supplier, contract, booking, map download or production service was activated.

Google documents that `dir_action=navigate` can open a route preview for a distant explicit origin, and that waypoint support varies across its products. This explains why receiving-app acceptance must inspect actual retained stops rather than rely on a valid URL. [Official Maps URL guide](https://developers.google.com/maps/documentation/urls/get-started).
