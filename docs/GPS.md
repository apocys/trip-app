# Foreground GPS reliability

Tapping **My location** or the map location control requests a single foreground position. It never starts background tracking. Addresses and selectable map pins remain the fallback; numeric coordinates stay internal.

The connected Android phone had its system Location setting switched off. The revised actual app now says **Turn on Location in phone settings, then retry**; permission refusal, disabled system Location and acquisition timeout remain distinct outcomes. The app does not change the setting or grant itself permission.

## Repair

- Android previously spent its entire 20-second deadline on native consent, OS permission, acquisition and optional address lookup. Native consent plus permission now have a bounded 30 seconds; fresh acquisition gets a separate 30 seconds after permission completes. The location bridge guard is 65 seconds and the Android web-controller guard is 70 seconds. Other native actions keep their existing deadlines.
- Android tries enabled platform fused (API31+), GPS and network providers. This uses [framework LocationManager](https://developer.android.com/reference/android/location/LocationManager), without a new SDK, paid service or Play Services dependency. API26–30 retain GPS/network. System Location off and all registered providers becoming disabled produce actionable errors.
- A valid fix gets an independent maximum three-second address enrichment window. Failed or hanging reverse lookup cannot erase the fix: the app keeps a selectable **My location** pin, precise internal coordinates and reported accuracy. Approximate fixes avoid fabricated street-level labels.
- Edit, retry, page departure and native background/revocation retain cancellation. Old native listeners cannot complete a newer request; native providers and address requests are cleaned up. Fresh timestamp, coordinate and accuracy validation remain intact. No cached pre-request estimate is presented as a new fix.

## Evidence and remaining acceptance

The three initial focused regressions failed before repair. **1,025 Node tests**, including 36 focused GPS/controller tests, typecheck, 239-file source hygiene, build and nine source/build/served hashes pass. Five actual-app GPS browser groups cover delayed native consent, a real hanging local reverse endpoint, English/French disabled messages, user edits/late replies and the 70-second guard. Twelve retained mobile groups cover map pins, address labels, route preservation and navigation URLs. Their device positions and clocks are explicitly TEST ONLY fixtures.

On physical Android API36, a local debug APK with isolated fixture TLS ran the real consent/permission flow and displayed the revised disabled-setting message. Buttons recovered and no active app location registration remained. **No real position fix was acquired**, because system Location remained off; the user was asked to enable it for the next retest. No coordinates were injected or published and no system Location setting was changed. New positive Android instrumentation assertions compiled but were not executed on the device. The signed production-origin build, outdoor/indoor accuracy, approximate-only permission, acquisition/provider timing, background cancellation and physical map-app handoffs still need acceptance.

[Sanitized verification](assets/gps-verification.json) separates browser fixtures, physical disabled-setting handling and the earlier actual Android reminder delivery. No production service was deployed. Loopback readiness remains 503 with fullProductReady false.
