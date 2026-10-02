# Foreground GPS reliability

Tapping **My location** or the map location control requests a single foreground position. It never starts background tracking. Addresses and selectable map pins remain the fallback; numeric coordinates stay internal.

The first test found Android Location switched off; after the user enabled it, both foreground location actions acquired a real position. When Location is disabled, the revised app says **Turn on Location in phone settings, then retry**; permission refusal, disabled system Location and acquisition timeout remain distinct outcomes. The app does not change the setting or grant itself permission.

## Repair

- Android previously spent its entire 20-second deadline on native consent, OS permission, acquisition and optional address lookup. Native consent plus permission now have a bounded 30 seconds; fresh acquisition gets a separate 30 seconds after permission completes. The location bridge guard is 65 seconds and the Android web-controller guard is 70 seconds. Other native actions keep their existing deadlines.
- Android tries enabled platform fused (API31+), GPS and network providers. This uses [framework LocationManager](https://developer.android.com/reference/android/location/LocationManager), without a new SDK, paid service or Play Services dependency. API26–30 retain GPS/network. System Location off and all registered providers becoming disabled produce actionable errors.
- A valid fix gets an independent maximum three-second address enrichment window. Failed or hanging reverse lookup cannot erase the fix: the app keeps a selectable **My location** pin, precise internal coordinates and reported accuracy. Approximate fixes avoid fabricated street-level labels.
- Edit, retry, page departure and native background/revocation retain cancellation. Old native listeners cannot complete a newer request; native providers and address requests are cleaned up. Fresh timestamp, coordinate and accuracy validation remain intact. No cached pre-request estimate is presented as a new fix.

## Evidence and remaining acceptance

The three initial focused regressions failed before repair. **1,025 Node tests**, including 36 focused GPS/controller tests, typecheck, 239-file source hygiene, build and nine source/build/served hashes pass. Five actual-app GPS browser groups cover delayed native consent, a real hanging local reverse endpoint, English/French disabled messages, user edits/late replies and the 70-second guard. Twelve retained mobile groups cover map pins, address labels, route preservation and navigation URLs. Their device positions and clocks are explicitly TEST ONLY fixtures.

On physical Android API36, the initial local debug test with isolated fixture TLS verified the disabled-setting message. After the user enabled Location, **My location and map recentering both acquired a real foreground position** through the native bridge. The actual app displayed a selectable My location pin, restored controls, and preserved the starting point on recentering. OS provider logs showed real position delivery and matching removal of all six registered provider entries across the two requests. The optional reverse endpoint deliberately returned unavailable; this verified the valid-pin fallback without sending coordinates to a remote supplier. No coordinates were injected or published, and the agent changed no system Location setting. The temporary app, bridge connections and private UI dumps were removed, and the fixture server stopped.

This proves foreground position collection in a local debug build; it does not measure satellite-only GNSS accuracy, approximate-only permission or outdoor/indoor performance. New positive Android instrumentation assertions compiled but were not executed on this phone. The signed production-origin build, measured accuracy, permission/provider variants, background cancellation and physical map-app handoffs still need acceptance.

[Sanitized verification](assets/gps-verification.json) separates browser fixtures, physical disabled-setting handling, the successful real foreground retest and earlier actual Android reminder delivery. No production service was deployed. Loopback readiness remains 503 with fullProductReady false.
