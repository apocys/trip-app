# Native mobile container

## Physical Android Google Maps handoff — 2 October 2026

[Actual phone acceptance](PHONE-NAVIGATION.md) now verifies public-landmark address selection, a chosen break, Google Maps native launch/calculated road preview, return with all planner points preserved and real missing-Organic-Maps feedback after return. This is local debug evidence on one API36 phone; final receiving destination text, multipart plans, Waze/installed Organic Maps and signed production-origin acceptance remain open. No physical driving or GPS request occurred in this test.


`native/ios/Miloroute.xcodeproj` is a dependency-free SwiftUI/WKWebView iPhone/iPad app (iOS 16.4+). It adds one-shot GPS, native sharing, haptics, local reminders and external map-app handoff. A continuous foreground GPS bridge remains retained prototype code, without a live-driving launch in the product UI. Native loading/connection text and location purpose strings include English/French; reduced-motion disables transitions. The supplied Milo poster is copied unchanged into the loading and connection states. The opaque 1024 px app icon is rendered directly from the supplied 3D model, with the original camera/materials and a green background; no asset-provided script is executed.

The web app supplies trip planning and a secondary labelled road replay. Navigation opens Google Maps or Waze; Apple Maps and basic Organic Maps links are alternatives. The chosen app recalculates roads, traffic and turns from exported places; no Miloroute cost or route polyline is transferred. Organic Maps uses HTTPS two-coordinate links for each ordered leg and requires an independently installed app and appropriate maps. No Organic Maps SDK, source engine or map binaries were integrated. See [handoff behavior](MOBILE.md#navigation-handoff).

The retained continuous-watch/controller prototype has no live navigation launch in the current UI. It has no background/lock-screen tracking, and its valid-fix/physical-driving behavior remains unverified. This prototype does not block acceptance of the current external-navigation scope; see [prototype history](DRIVING.md).

## Configure the service

Set both target build settings to the same deployed service:

```text
MILOROUTE_APP_ORIGIN = https://your-trip-service.example
MILOROUTE_APP_HOST = your-trip-service.example
```

The example is a placeholder, not a deployment. Defaults are empty; the app shows a configuration screen and makes no service request. The origin must use HTTPS, have no credentials, query, fragment or path, and match its app-bound host. There is no arbitrary-origin setting in the app. TLS remains enforced by iOS; there is no insecure-transport exception.

WebKit uses a persistent website store with app-bound navigation. Only the configured origin can occupy the main web view. Explicit external links open through iOS; HTTPS and bounded telephone links are permitted, while JavaScript, file, data and custom schemes are rejected. Provider images may remain subresources of the trusted page.

## Build and run

From the repository root, with Xcode installed:

```sh
xcodebuild -project native/ios/Miloroute.xcodeproj \
  -scheme Miloroute -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath work/native-ios CODE_SIGNING_ALLOWED=NO build
```

Pass `MILOROUTE_APP_ORIGIN=https://... MILOROUTE_APP_HOST=...` to that command, or configure the target in Xcode, to connect a real HTTPS service. Open the shared `Miloroute` scheme to run on a simulator. On a physical device, set the development team and an owned bundle identifier; simulator builds do not establish signing or distribution readiness.

Native URL-policy checks need only the installed Swift compiler:

```sh
swiftc native/ios/Miloroute/OriginPolicy.swift native/ios/Tests/main.swift \
  -o work/native-policy-checks
work/native-policy-checks
```

The native app icon can be reproduced with installed Blender 5.1 (no runtime dependency):

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --disable-autoexec --python native/ios/scripts/render-icon.py
```

The output was visually inspected and verified as 1024×1024 RGB without an alpha channel.

## Browser bridge

The current planning UI uses one-shot location and external links. `locationWatch` methods/events below document retained prototype code; they are not a user-facing embedded-navigation release.

`window.MilorouteNative` is injected into the main frame and exposes:

| Method | Result |
|---|---|
| `cancelLocation()` | `{cancelled:true}`; active location promise rejects as cancelled |
| `getLocation()` | `{latitude, longitude, accuracy, timestamp}`; timestamp is epoch milliseconds |
| `startLocationWatch()` | `{watchId}` after explicit driving consent and permission; starts one foreground stream |
| `stopLocationWatch({watchId})` | Revokes the matching active watch; `{}` cancels pending start/consent only |
| `share({title,text,url})` | `{shared:true}` or `{shared:false}` when dismissed |
| `notify({title,body,delaySeconds})` | `{scheduled:true,id}` after consent |
| `haptic()` | `{performed:true}` or a throttled `false` |
| `openExternal({url})` | `{opened:true}` or `false` |

Methods return promises. `platform` is `ios`; `supports` lists `location`, `locationWatch`, `share`, `notifications`, `haptics`, `external`. Invoke directly from a user action, before awaiting other work: the injected adapter checks transient user activation. The native handler independently checks the exact origin, active app and main frame. Embedded third-party frames receive no adapter. Cancellation/revocation can run without activation because it only stops work; exact origin/main-frame checks still apply.

`window` receives the JSON-safe `miloroute-location` CustomEvent with `{watchId,position:{latitude,longitude,accuracy,heading,speed,timestamp}}` or `{watchId,error:{code,message}}`. Heading/speed may be null; timestamp is epoch milliseconds. The browser accepts events only for the active watch/session. One-shot and continuous location cannot overlap. Continuous GPS uses best-for-navigation accuracy with automotive activity; a 20-second first/update timeout reports an unavailable stream. A valid foreground update temporarily prevents idle sleep; stop, background, navigation, teardown and errors restore the prior idle-timer setting. Successful delivery and this idle behavior still need physical-device verification.

JavaScript confirmation dialogs use native English/French Cancel/Continue controls, restricted to the active trusted main frame, and complete exactly once even when the web view is torn down. iOS 16.4 is the minimum because the adapter requires WebKit transient user activation.

GPS adds a first-session consent screen followed by the iOS When In Use permission prompt. The one-shot path uses bounded foreground updates at approximately 100 m requested accuracy and stops after the first valid fresh fix. Consent and OS permission wait up to 45 seconds from the tap; authorized foreground acquisition then gets a separate 20 seconds. The web bridge allows 70 seconds overall. The separate driving watch asks for explicit foreground-driving consent. Cancellation clears the active reply and timer synchronously, stops the manager, dismisses pending native consent, and invalidates the consent generation so a late acceptance cannot start GPS. Cancellation may run without transient activation or foreground state because it only revokes an operation; exact origin/main-frame validation remains in force. No Always permission, background location capability, telemetry or native location storage exists. Permission denial and timeout reject with a readable error message.

The share sheet preserves user control over recipients. It accepts up to 12,000 text characters, preserving newlines and all navigation parts; oversized content is rejected rather than truncated. Reminder scheduling shows its content for consent, requests iOS alert/sound permission and replaces the single `miloroute.trip-reminder` request. Delay is bounded to 5 seconds–24 hours; foreground delivery may show an iOS banner. This is local scheduling, not APNs push or guaranteed background work. Haptics are limited to one pulse per 100 ms. Browser-controlled notification text is length-bounded.

## Evidence and release gates

- Verified on 2026-10-01: Xcode 26.6 simulator build succeeded for arm64/x86_64; URL-policy checks passed; installed and launched on the iOS 26.5 iPhone 17 Pro simulator; unconfigured service screen visually inspected. An isolated HTTPS fixture verified native adapter injection, one-shot simulated GPS/accuracy/timestamp, location consent and OS permission prompts, share-sheet dismissal returning false, reminder consent/permission/scheduling and foreground banner delivery, haptic success, native JavaScript confirmation returning true/false, iframe confirmation returning false without a prompt, and opening Apple Maps with an OS return link. GPS was simulator-generated, not a real-device measurement. The final cancellation/consent-race fix passed a subsequent isolated native runtime check: timed revocation dismissed pending consent and returned a cancelled location request, an immediate explicit retry reopened consent, and cancelling the retry returned a readable cancellation. No new OS permission was granted. A 6,643-character fixture containing all three navigation parts opened the native share sheet; dismissal returned `{shared:false}` without sending anything. This verifies simulator presentation/cancellation, not receipt by a sharing target or physical GPS.
- Historical prototype evidence: the embedded-driving bridge passed a subsequent unsigned simulator build and URL-policy/plist checks. Isolated checks confirmed `locationWatch` advertisement, pending driving-consent cancellation followed by an immediate retry, denied permission feedback and background pause followed by a fresh foreground retry; existing one-shot cancellation and share dismissal remained usable. These checks did not grant new OS location permission, deliver a valid continuous fix or measure physical driving. The idle timer after a valid watch fix remains unverified.
- Compiler produced no source warnings; Xcode emitted its standard App Intents metadata notice because this app has no App Intents integration.
- The current release needs a real HTTPS deployment, physical-device one-shot GPS/permission checks, completed share targets, physical notification delivery, WebKit offline behavior and external map-app opening/ordered-leg acceptance. Simulator compilation does not prove those behaviors. Continuous fix delivery, embedded turn/waypoint/reroute and audio/idle checks remain prototype gaps, separate from current external-navigation acceptance.
- Release signing, team/bundle ownership, production support/privacy URLs, full accessibility review, store screenshots and App Store review are not completed. No signed archive was produced or uploaded.
- Apple requires useful functionality beyond a repackaged website; native capabilities alone do not guarantee acceptance. See [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality).
- At the initial iOS stage, Android tooling was absent. The Android container and APK evidence delivered subsequently are recorded below.

Implementation references: [WebKit app-bound domains](https://webkit.org/blog/10882/app-bound-domains/), [reply-capable bridge](https://developer.apple.com/documentation/webkit/wkscriptmessagehandlerwithreply), [When In Use location](https://developer.apple.com/documentation/corelocation/cllocationmanager/requestwheninuseauthorization()), [foreground notification delivery](https://developer.apple.com/documentation/usernotifications/unusernotificationcenterdelegate/usernotificationcenter(_:willpresent:withcompletionhandler:)).

## Repeat the isolated bridge check

`native/ios/Tests/fixture-server.mjs` binds **127.0.0.1:4443 only**. Supply a short-lived development TLS certificate with IP SAN `127.0.0.1`, trusted only by the disposable test simulator, using `MILOROUTE_TEST_TLS_KEY` and `MILOROUTE_TEST_TLS_CERT` environment paths. Run it with Node. Build a separate simulator fixture with `MILOROUTE_APP_ORIGIN=https://127.0.0.1:4443 MILOROUTE_APP_HOST=127.0.0.1`; those command overrides never change the committed empty production configuration. The fixture buttons exercise the bridge and display promise results. Open Maps uses the public Paris destination. Share verification can dismiss the sheet without sending anything. Notification verification uses a five-second local reminder. Confirm action verifies both Continue/Cancel results; Foreign-frame confirm must return false without presenting any dialog. Cancel pending consent posts revocation after 500 ms without transient activation and must dismiss the consent dialog with a cancelled location result; a new explicit Get location tap must work immediately. The driving buttons additionally expose Start/Stop watch and pending-consent revocation. Check watch IDs, readable denied/paused states, background shutdown and a fresh explicit retry. A successful start reply alone does not establish fix delivery; inspect `miloroute-location` events separately. A haptic success response cannot establish a physical vibration on a simulator.

## Android container — 1 October 2026

The [3 October physical keyboard checkpoint](ANDROID-KEYBOARD.md) repairs Activity recreation on rotation and a separate fixed-navigation field overlap. Z Fold5 outer-display address and decimal entry pass 177 native assertions with genuine IME visibility and retained live-page values. Inner-display folding, process death and production-signed hosting remain open.

`native/android/app` now supplies a dependency-free Java/platform-WebView container, package `app.miloroute`, minimum Android 8/API 26 and compile/target API 36. It uses the supplied Milo poster and app icon unchanged, cream/green loading, connection and retry states, English/French text, reduced animation when the system animation scale is zero, and system/keyboard insets. Google Maps/Waze remain the main driving handoffs. Organic Maps is a basic, independently installed per-leg alternative; canonical HTTPS `/route` intents try only `app.organicmaps`, then the official direct-download package `app.organicmaps.web`, with no browser fallback. The app does not embed Organic Maps, download regional maps or provide traffic.

The [current Play target policy](https://support.google.com/googleplay/android-developer/answer/11926878), checked 1 October 2026, requires API 36 for new mobile apps and updates. Target compliance alone does not establish store acceptance. The source builds ordinary APKs and now a [validated unsigned App Bundle](ANDROID-BUNDLE.md) using installed tools. A production signing identity, account, configured HTTPS service and physical-phone/store acceptance remain open. No new dependencies or SDK downloads were introduced.

Build with an existing Android SDK 36/build-tools 36.0.0, Node 22+ and JDK 17:

```sh
node native/android/scripts/test.mjs
node native/android/scripts/build.mjs
node native/android/scripts/build.mjs --release

# After an operator has provided a real HTTPS service:
node native/android/scripts/build.mjs --release \
  --origin https://trips.example.com --host trips.example.com
```

`ANDROID_SDK_ROOT` and `JAVA_HOME` override the documented local tool paths. Default output is `work/android-build/debug/miloroute-debug.apk`, signed with a locally generated debug key. `--release` writes `work/android-build/release/miloroute-release-unsigned.apk`, without a signature or debugging. Both default to an empty service origin: the native Milo configuration screen makes no service request. Origin/host configuration is compiled into `BuildConfig`, never supplied by launch intents. Credentials stay on the backend. Build outputs and debug keys remain ignored.

Release version flags are now explicit: `--version-code 2 --version-name 0.2.0`; defaults remain `1 / 0.1.0`. The separate `bundle.mjs` command requires explicitly selected installed bundletool and Maven AAPT2, rebuilds an ordinary unsigned release, validates the AAB and records source/tool/byte provenance. Actual universal and API 26/API 36 EN/FR split APK generation passed signature, alignment and resource/code checks; those APKs use only the local debug key. This packaging stage passed 697 Node tests and 90 host checks. Fresh device acceptance was unavailable on the locked Mac. [Commands, exact artifacts and release gates](ANDROID-BUNDLE.md).

The main-frame bridge uses platform `WebMessagePort`, delivered only to the exact configured HTTPS origin after the page commits. There is no `addJavascriptInterface`, cleartext/mixed-content allowance, file/content access or SSL-error bypass. Native and JavaScript checks require an active trusted page and an explicit fresh user gesture; cancellation only revokes work and does not need a gesture. The web adapter resolves a late bridge on each explicit action. Same-origin service scripts/frames are trusted app content; foreign frames do not receive the bridge. JavaScript confirmation additionally validates source URL and a fresh native gesture; Android's platform dialog callback does not provide a frame identity.

Android advertises `location`, `share`, `notifications`, `haptics`, `external`, with `platform:'android'`. It does not advertise `locationWatch`. One-shot GPS uses explicit native consent, foreground fine/coarse permission, a twenty-second deadline and post-request elapsed-time validation; it stops after a valid result, cancellation or backgrounding. The system permission sheet suspends the bridge until the activity resumes; stopping the activity revokes pending actions. No background permission, tracking or device-location storage is included. Runtime permission-controller behavior and actual sensor accuracy still need phone acceptance.

Sharing opens the native chooser and returns `{presented:true,shared:false}`: chooser presentation does not prove transmission. Web feedback is “Sharing options opened” / “Options de partage ouvertes”. Reminders need explicit native content consent and notification permission. They replace one local inexact alarm, with delays from five seconds to twenty-four hours; Android can delay delivery for battery management. There is no exact-alarm permission, boot rescheduling, remote push or unattended trip tracking. See [Android alarm behavior](https://developer.android.com/develop/background-work/services/alarms). Haptics are optional and throttled. Safe external HTTPS links and telephone dialing are user actions; no direct-call permission is requested.

### Organic Maps Android launch and return — 2 October 2026

The genuine [official 2026.09.29-32 direct-download APK](https://github.com/organicmaps/organicmaps/releases/tag/2026.09.29-32-android) has package `app.organicmaps.web`. Its signature was checked with `apksigner`; the runner independently matched the installed 63,888,223-byte APK and SHA256 before touching the fixture. The first real installed test failed at assertion 47 because Miloroute targeted only the standard package. The production repair tries exactly the standard package followed by this official web package, with the original URI and trusted-page checks intact.

An exclusively owned Android 16/API 36 emulator then passed **66 missing-app assertions** and **110 installed-app assertions**. Genuine fixture touches exported Tour Eiffel → Arc de Triomphe → Musée du Louvre as two ordered legs through the real navigation-link builder and native bridge. Both actual Organic Maps launches were observed in OS task/window state; Back returned to the visible Miloroute page, a fresh native channel and a separate explicit haptic action. The missing-app case returned `opened:false`, tried both official packages without a browser fallback and kept the existing page/channel usable.

One actual first-use Organic Maps location prompt was denied through its verified visible Android button. No permission was granted, terms accepted, onboarding completed or map download requested. The receiving app's **startup/splash** was captured; this proves launch and return, not route parsing/calculation, downloaded maps or driving. The canonical store package was absent in this controlled fallback test. Physical phones, store-package handling, iOS links and actual guidance still need acceptance.

The opt-in runner refuses any other device serial/AVD, locked state, foreground app, APK hash, fixture origin or package. It records real unblocked intents and exact package order, fails on unknown dialogs, removes stale PASS artifacts and bounds logs/screenshots. Test fixtures/classes/trust are absent from the web distribution and rebuilt ordinary debug/unsigned release APKs. **680 Node tests**, **90 native host checks**, typecheck, 176-file hygiene and builds passed; the native-only change did not rerun the retained 143 browser groups. The owned emulator, port reverse, fixture server and eight temporary TLS files were removed; the pre-existing emulator was preserved. No service was deployed.

Reproduce only with a fresh dedicated SDK API 36 emulator named `miloroute_maps_qa_20261002` on serial `emulator-5556`, already awake/unlocked, with the standard Organic Maps package absent. Use the short-lived loopback certificates from the sharing reproduction below. All APKs, certificates and logs stay under ignored `work/`. Start the first fixture, then build and run from another terminal:

```sh
node native/android/tests/share-fixture.mjs --scenario organic-absent \
  --key "$PWD/work/android-share-fixture/key.pem" --cert "$PWD/work/android-share-fixture/cert.pem"

node native/android/scripts/build.mjs --instrumentation \
  --origin https://127.0.0.1:4444 --host 127.0.0.1 \
  --fixture-ca "$PWD/work/android-share-fixture/ca.pem"
adb -s emulator-5556 reverse tcp:4444 tcp:4444
ANDROID_SERIAL=emulator-5556 node native/android/scripts/organic-runtime.mjs --scenario organic-absent
```

Stop only that fixture and restart it with `--scenario organic-return`. Install the exact pinned official APK only on that owned emulator, then run the runner with `--scenario organic-return`; a different release safely fails the pin. Keep the standard package absent to test the documented fallback. Do not pre-accept Organic Maps onboarding or permissions. Preserve evidence before rebuilding ordinary APKs; remove only the owned test device and fixture files afterward. The runner never downloads or installs Organic Maps automatically.

[Verification record](assets/android-organic-verification.json), [actual startup](assets/android-organic-startup.png), [real location prompt](assets/android-organic-location-prompt.png), [returned Miloroute page](assets/android-organic-return.png) and [missing-app result](assets/android-organic-absent.png) retain the scoped evidence.

### Android verification boundaries

The final source passed **90 native host checks**, **315 Node tests**, **168 retained Chromium groups**, typecheck, 112-file hygiene, build and whitespace checks. Debug APK signatures and 16 KB ZIP alignment were verified; the unsigned release excludes fixture trust and instrumentation. Emulator API 35/Android 15 ran **25 unconfigured assertions** and **30 configured HTTPS-fixture assertions**, including the actual committed page/bridge, absence of passive permissions/requests, native gesture rejection and real Android `Location` validation. The isolated WebView fixture separately rejected all five privileged methods without activation, allowed cancellation, ignored a foreign handshake and confirmed a frozen five-capability adapter. These checks do not establish successful GPS permission, reminder delivery, share destination or installed-map navigation.

Reproduce the unconfigured runtime checks with a dedicated test emulator:

```sh
node native/android/scripts/build.mjs --instrumentation
ANDROID_SERIAL=emulator-5554 node native/android/scripts/runtime.mjs
```

A configured test can pass `--fixture-ca /absolute/test-ca.pem --origin https://127.0.0.1:4444 --host 127.0.0.1 --instrumentation`, with a controlled HTTPS fixture and an ADB reverse for port 4444. Fixture trust is limited to that exact host and generated debug resources. Both fixture trust and instrumentation are rejected for release builds; neither changes OS trust. The disposable fixture and keys stay in ignored `work/android-runtime`. No production origin, provider account or paid request was configured. Runtime evidence and screenshots are in `work/android-build/runtime`; [the compact delivery record](assets/android-verification.json) preserves its limits.

![Actual Android emulator, unconfigured native screen](assets/android-unconfigured.png)

Physical Android 8–16/WebView versions, notification timing, first permission prompts, keyboard/screen-reader interaction, app switching/return, absent map apps, regional offline maps, API 36 runtime behavior, signing and store review remain required before release. The full production goal remains active.

### Positive Android sharing acceptance — 2 October 2026

An opt-in debug scenario now exercises actual controlled touchscreen input in an awake, unlocked Android 15/API 35 emulator. The HTTPS fixture supplies a 6,000-character synthetic trip containing all three Google Maps parts and ten public-landmark points. The genuine native chooser opened; Back dismissed it without choosing a recipient. The bridge returned `{presented:true,shared:false}`, emitted a second ready event after the app resumed, and accepted a separate explicit haptic action. The haptic reply was `performed:true`; an emulator reply does not prove physical vibration.

**76 positive runtime assertions passed**, including the retained passive/source boundaries, exact fixture/OS checks, actual chooser state and matching rendered results. A separate final configured passive run passed 30 assertions; a final unconfigured passive run passed 25 assertions. The first positive attempt stopped before input because the accessibility connection had not produced an active window. Bounded polling for the same exact app predicate fixed test startup. A fresh-certificate reproduction then exposed a real shell lifecycle race: page-finished may precede the first visible page commit. A regression requiring the native loader to be absent failed before repair. The trusted visible-commit callback now removes the loading screen; status screens consume background touches. Actual callback tracing also showed HTTP-error arriving before page-start, which had replaced the retry screen with a loader. Page-start now preserves an existing terminal screen; explicit Retry starts a fresh load. Native visibility checks, a visual-state callback and two rendered frames gate the final screenshot. A separate same-origin HTTP 404 check follows the returned-page screenshot and verifies that the retry overlay remains blocking with the bridge revoked. A genuine tap on the exact native Retry button then recovers the visible root page and a fresh bridge. No native permissions or dependencies changed.

The runner requires an explicit emulator serial, verifies the actual emulator, matches an instrumented debuggable APK by hash, requires the exact loopback origin and debug-only CA, and verifies the visible TEST ONLY page/report before any input. The instrumentation independently checks an awake, unlocked SDK emulator. It never wakes/unlocks a device, writes gesture fields directly, invokes private sharing methods, grants permissions or selects a recipient. Default runtime checks remain passive. The fixture and instrumentation are excluded from web builds and release APKs.

Reproduce with a dedicated awake, unlocked test emulator and short-lived local fixture certificates. Keep all keys and generated APKs under ignored `work/`; use no production account, origin, certificate or personal trip. Generate a local root and leaf, for example:

```sh
umask 077
mkdir -p work/android-share-fixture
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=Miloroute TEST ONLY CA' -keyout work/android-share-fixture/ca-key.pem -out work/android-share-fixture/ca.pem
openssl req -new -newkey rsa:2048 -nodes -subj '/CN=127.0.0.1' -keyout work/android-share-fixture/key.pem -out work/android-share-fixture/server.csr
cat > work/android-share-fixture/server.ext <<'EOF'
subjectAltName=IP:127.0.0.1
basicConstraints=CA:FALSE
keyUsage=digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
EOF
openssl x509 -req -in work/android-share-fixture/server.csr -CA work/android-share-fixture/ca.pem -CAkey work/android-share-fixture/ca-key.pem -CAcreateserial -days 1 -extfile work/android-share-fixture/server.ext -out work/android-share-fixture/cert.pem
node native/android/tests/share-fixture.mjs --key "$PWD/work/android-share-fixture/key.pem" --cert "$PWD/work/android-share-fixture/cert.pem"
```

Leave the fixture running. In another terminal, with the installed SDK/JDK and the actual dedicated emulator serial:

```sh
node native/android/scripts/build.mjs --fixture-ca "$PWD/work/android-share-fixture/ca.pem" --origin https://127.0.0.1:4444 --host 127.0.0.1 --instrumentation
adb -s emulator-5554 reverse tcp:4444 tcp:4444
ANDROID_SERIAL=emulator-5554 node native/android/scripts/runtime.mjs --scenario share-return
```

Results and screenshots use separate `work/android-build/runtime/share-return-*` names. A test fixture build is not a deployable release; preserve it separately and rebuild normal debug/unsigned release outputs afterward. The newer GPS/reminder acceptance below closes those emulator-only permission/delivery checks; physical-device gates remain open. [Actual chooser](assets/android-share-chooser.png), [returned fixture](assets/android-share-return.png), [blocking error screen](assets/android-share-error.png) and [scoped verification record](assets/android-share-verification.json) capture the current evidence. Actual share receipt, first-permission GPS, reminder delivery, installed-map opening, physical phones, API 36 runtime, signed releases and production service acceptance remain open.

### Android GPS and local reminder acceptance — 2 October 2026

The isolated `location-reminder` scenario passed **98 assertions** through genuine native consent and Android permission sheets on a new API 35 emulator, with a target-36 debug APK. It selected precise **Only this time**, observed the active native LocationManager listener, and then used the [official emulator GPS command](https://developer.android.com/studio/run/emulator-console) to inject the public Eiffel Tower point. A current native callback returned the simulated point with 5 m reported accuracy and cleared the listener, manager and pending reply. Visible results contain a labelled simulated address, not coordinates. This proves the permission/bridge/callback lifecycle on that emulator, not physical location accuracy.

The second genuine action accepted the content consent and [Android notification permission](https://developer.android.com/develop/ui/compose/notifications/notification-permission). The bridge reported `scheduled:true,inexact:true`, and the host captured the actual AlarmManager registration. The normal receiver subsequently posted a notification matching the app, ID, channel, exact content, current post time and app-owned content intent, inspected via [NotificationManager.getActiveNotifications](https://developer.android.com/reference/android/app/NotificationManager#getActiveNotifications()). Its delivered notification was canceled. There was no exact-alarm substitution or forced receiver invocation; the test does not claim a visible notification drawer/banner. [Inexact Android alarms](https://developer.android.com/develop/background-work/services/alarms) have platform-controlled timing, including power-saving delays. A five-second requested delay is not a delivery guarantee.

Before input, the runner verifies the exact disposable AVD `miloroute_device_qa_20261002` on `emulator-5556`, fresh denied fine/coarse/notification permissions, no actual pending test alarm, verified emulator identity, configured debug fixture CA and hash-matched instrumentation APK. Instrumentation verifies the awake/unlocked device, exact app/consent controls and permission-controller package plus measured visible button bounds. The runner never wakes/unlocks devices or pregrants permissions. The default scenario remains passive. Active-alarm checks exclude historical statistics.

After observed delivery, all three test grants were revoked and verified denied; retained Android ONE_TIME flags are not factory-fresh state. Failed action runs force-stop only this test app and revoke its grants. If the bounded 80-second observation expires, the result is **SCHEDULED_ONLY**, never PASS; the record explicitly retains ownership of this disposable AVD and its pending reminder/grants for observation and eventual cleanup. The owner must finish that cleanup, then remove only this AVD. Our successful run required no further notification observation. No physical device or other running emulator was altered.

Reproduce using already installed Android SDK/JDK tools and a fresh, dedicated AVD; use no account or personal trip. This exact test name/port is intentionally restricted. Refuse an existing AVD or occupied device serial rather than reusing another session's device. For example, with an installed API 35 ARM64 image and a free port 5556:

```sh
export JAVA_HOME=/absolute/installed/jdk17
export ANDROID_SDK_ROOT=/absolute/installed/android-sdk
mkdir -p work/android-device-avd
printf 'no\n' | "$ANDROID_SDK_ROOT/cmdline-tools/latest/bin/avdmanager" create avd --name miloroute_device_qa_20261002 --package 'system-images;android-35;google_apis_playstore;arm64-v8a' --device pixel_8 --path "$PWD/work/android-device-avd/avd"
"$ANDROID_SDK_ROOT/emulator/emulator" -avd miloroute_device_qa_20261002 -port 5556 -no-snapshot -no-audio -no-boot-anim -no-window -gpu swiftshader_indirect -memory 2048
```

In another terminal, generate the short-lived loopback fixture certificates using the recipe above, then start the isolated page:

```sh
node native/android/tests/share-fixture.mjs --key "$PWD/work/android-share-fixture/key.pem" --cert "$PWD/work/android-share-fixture/cert.pem" --scenario location-reminder
```

Leave it running, wait for the owned emulator to boot, and run:

```sh
node native/android/scripts/build.mjs --fixture-ca "$PWD/work/android-share-fixture/ca.pem" --origin https://127.0.0.1:4444 --host 127.0.0.1 --instrumentation
adb -s emulator-5556 reverse tcp:4444 tcp:4444
ANDROID_SERIAL=emulator-5556 node native/android/scripts/runtime.mjs --scenario location-reminder
```

Results use `work/android-build/runtime/location-reminder-*`; the four consent/permission screenshots use `android-location-*` / `android-reminder-*`. Confirm `deliveryObserved`, denied permissions and no active test reminder, preserve evidence outside generated build slots, remove this device's reverse, shut down only its verified AVD and delete only that newly created AVD. Rebuild ordinary debug and unsigned release outputs afterward. Test CA, instrumentation, fixture HTML and keys must remain excluded from deployable artifacts.

[Location consent](assets/android-gps-consent.png), [actual Android location prompt](assets/android-gps-permission.png), [reminder content consent](assets/android-reminder-consent.png), [actual Android notification prompt](assets/android-reminder-permission.png), [simulated result page](assets/android-device-actions.png) and [scoped verification](assets/android-device-verification.json) retain the proof. Physical GPS, Android 8–16/WebView diversity, API 36 runtime, background/locked/Doze notification behavior, actual share receipt, installed-map acceptance, signed releases and production hosting/provider rights remain separate release gates.

### Clearing local reminders — 2 October 2026

Both injected bridges now expose `cancelReminder()` under the existing `notifications` capability. Invoke it directly from a user tap. Successful fixed-ID removal returns `{cleared:true,id:'miloroute.trip-reminder'}`; an unavailable or busy operation rejects. Exact trusted main-frame/current-origin and foreground checks remain enforced. Clearing requests no permission, supplies no user-selected identifier and does not schedule a replacement. The web controller serializes Schedule/Clear, validates the scoped reply and keeps Clear available after reload. Browser and older-shell fallback hides unsupported cancellation. The tray's separate Clear action remains in-app alert history only.

Android commits removal of a private generation UUID before canceling only the app's fixed explicit reminder PendingIntent, AlarmManager entry and notification ID. The receiver validates that generation before posting; a replacement rotates it. The guard stores no title/body, coordinates or trip details. The native confirmation and notification permission remain necessary for scheduling; Clear requires only the explicit app action. iOS removes only the fixed pending/delivered identifier, holds the reminder operation busy and reads both OS lists. Three bounded readbacks and a two-second deadline withhold success if absence cannot be confirmed. Lifecycle generations prevent stale authorization from scheduling on a revoked page and invalidate late feedback. No continuous/background trip tracking, push, exact alarm or boot rescheduling was added.

The opt-in `reminder-cancel` fixture uses the same exact disposable AVD/serial/debug-TLS/hash guards as the earlier positive scenario, now requiring actual API 36. On an already installed `system-images;android-36;google_apis_ps16k;arm64-v8a` image, create a fresh owned AVD using the prior recipe's exact name/port and this package. Original `location-reminder` and `share-return` scenarios remain separate. Start the TLS fixture and runner with `--scenario reminder-cancel`:

```sh
node native/android/tests/share-fixture.mjs --key "$PWD/work/android-share-fixture/key.pem" --cert "$PWD/work/android-share-fixture/cert.pem" --scenario reminder-cancel
```

In another terminal:

```sh
node native/android/scripts/build.mjs --fixture-ca "$PWD/work/android-share-fixture/ca.pem" --origin https://127.0.0.1:4444 --host 127.0.0.1 --instrumentation
adb -s emulator-5556 reverse tcp:4444 tcp:4444
ANDROID_SERIAL=emulator-5556 node native/android/scripts/runtime.mjs --scenario reminder-cancel
```

**175 assertions passed on actual Android 16/API 36**, with genuine touch/consent/OS permissions, an explicitly simulated current GPS fix and listener cleanup. The test registered a 60-second reminder, saved its report, reloaded the page and genuinely cleared it twice before due time. Native checks verified the durable token, fixed PendingIntent and delivered notification absent; host alarm readback independently confirmed no active registration. A five-second replacement was genuinely scheduled and actually posted through the normal receiver. Only after matching its app, ID, unique content, channel, post time and app-owned content intent did the test genuinely clear it twice and verify removal. No receiver was forced, exact alarm substituted or permission pregranted. A bounded no-delivery observation remains SCHEDULED_ONLY with retained disposable-device ownership; it does not claim after-delivery cancellation. An initial first-install preflight refused before any UI input; immediate read-only inspection showed fresh denied permissions and an identical guarded retry passed. The first refusal’s exact record was not retained, so its cause is unproven; the diagnostic now names the permission and record without weakening the predicate. Successful delivery/clearing was followed by permission revocation and verified denial.

Results use `work/android-build/runtime/reminder-cancel-*`; preserve them and fixture APK metadata before restoring ordinary artifacts. Confirm no pending own alarm/notification and denied test grants, remove only this serial's reverse, shut down/delete only the newly created owned AVD, stop the fixture and rebuild ordinary debug/unsigned release outputs. No other emulator/physical device is changed. [Actual Android cleared result](assets/android-reminder-cleared.png), [Android 16 location prompt](assets/android36-gps-permission.png), [notification prompt](assets/android36-reminder-permission.png) and [scoped record](assets/reminder-control-verification.json) preserve this acceptance.

The iOS arm64/x86_64 simulator build, host URL-policy check and three injected-bridge tests passed at this earlier stage. The subsequent iOS acceptance below exercises actual OS removal and first authorization on a simulator. Physical sensor accuracy, notification tapping, locked/background/Doze timing guarantees, OS/WebView/device diversity, share receipt, installed-map launch, signed stores and provider/hosting gates remain open.

## iOS reminder authorization and OS removal — 2 October 2026

Actual first authorization exposed a production race: `requestAuthorization` returned while UIKit still reported inactive. `ReminderAuthorizationGate` now permits a current, trusted request to settle into active state within a strict two-second `ContinuousClock` deadline, with at most forty 50 ms waits. Real background, changed generation/origin, cancellation, sleep failure and expiry reject. Scheduling retains its busy state and repeats strict active/generation/origin validation before adding the OS request. Fourteen host Swift checks cover these cases, including active wakeups at 1999, 2000 and 2001 ms.

The dedicated **MilorouteReminderQA** simulator Debug target compiles the same production handlers and origin policy. Only this target enables a read-only, gesture-gated observer of the QA app's actual notification settings, pending requests and delivered notifications. Ordinary Miloroute has no QA dependency/observer/loopback configuration; the QA scheme excludes archiving. Use `Miloroute` for real app builds. No dependency, ATS exception, production permission bypass or fake OS response was added.

The final fresh iOS 26.5/iPhone 17 Pro simulator flow passed in **140.593 seconds** with genuine XCTest input: native content consent, actual French Autoriser permission, pending registration and removal, repeated clear, reload/restart persistence and removal, Home/background delivery of the unique 15-second reminder, actual delivered-list registration and removal, then empty final lists. Authorization initially was notDetermined; no pregrant was used. The actual first permission callback reported inactive, settling active about 471 ms later. Thirteen retained native JSON observations and twenty-two fixture events separate scheduling acknowledgements from OS readbacks. The public Alerts tray has separate prior browser-stub evidence; this native run uses an isolated TEST ONLY page.

### Reproduce the isolated native test

Create a fresh, exclusively owned simulator from an installed runtime and record its returned UDID. Do not use or reset a user's existing simulator or pregrant notification permission. Supply a short-lived certificate with IP SAN `127.0.0.1`, trusted only by this disposable simulator; never bypass certificate validation. Start the loopback fixture:

```sh
MILOROUTE_TEST_TLS_KEY=/absolute/test/key.pem MILOROUTE_TEST_TLS_CERT=/absolute/test/cert.pem node native/ios/Tests/reminder-fixture.mjs
```

Build and test only that recorded device; parallel cloning is disabled:

```sh
xcodebuild build-for-testing -project native/ios/Miloroute.xcodeproj -scheme MilorouteReminderQA -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath work/ios-reminder-runtime-build CODE_SIGNING_ALLOWED=NO
xcodebuild test-without-building -project native/ios/Miloroute.xcodeproj -scheme MilorouteReminderQA -destination "platform=iOS Simulator,id=$MILOROUTE_QA_UDID" -derivedDataPath work/ios-reminder-runtime-build -parallel-testing-enabled NO -resultBundlePath work/ios-reminder-result.xcresult CODE_SIGNING_ALLOWED=NO
```

The test accepts only observed English/French permission labels for the named QA app, requires a fresh authorization state and fails on unknown labels or missing/old native readbacks. It uses XCTest Home/activate and real elapsed time for background delivery; it never forces a notification. Export attachments with `xcrun xcresulttool export attachments`. After preserving results and confirming empty pending/delivered lists, delete only the recorded owned simulator, stop the fixture and remove its private key/certificate. All four devices used during this implementation, their temporary trust stores and keys were removed; the pre-existing simulator stayed booted.

Run `node --test native/ios/Tests/*.test.mjs` for the five fixture/bridge checks. Compile and run `ReminderAuthorizationGate.swift` with `Tests/ReminderAuthorizationChecks.swift` using `swiftc -parse-as-library` for the fourteen host checks. Ordinary Debug and Release simulator builds and native static analysis passed. Check default ordinary products using `node native/ios/Tests/check-ordinary-artifacts.mjs /absolute/Debug/Miloroute.app /absolute/Release/Miloroute.app`; it scans **all Mach-O images**, including `.debug.dylib`, because the main Debug executable may be a loader stub.

[Actual permission prompt](assets/ios-reminder-os-permission.png), [cleared OS lists](assets/ios-reminder-cleared.png) and [verification record](assets/ios-reminder-verification.json) retain the scoped proof and code-image hashes. The OS observer uses Apple's [pending request](https://developer.apple.com/documentation/usernotifications/unusernotificationcenter/getpendingnotificationrequests(completionhandler:)) and [delivered notification](https://developer.apple.com/documentation/usernotifications/unusernotificationcenter/getdeliverednotifications(completionhandler:)) APIs in the app context, not the XCTest runner's notification center. Physical phones, denied authorization, notification taps, locked/power-saving timing, older OS versions, unrelated-notification preservation and signed store releases remain separate gates. No GPS, paid provider request, booking, external map-app launch or deployment was performed by this test.

## Physical device and development signing preflight — 2 October 2026

A paired physical iPhone was reachable over the local network with Developer Mode and device development services available. No physical Android was attached; the existing emulator was preserved. Cached wildcard provisioning metadata appeared to match the ordinary app and phone, but the actual bounded generic-iOS Debug build rejected that Xcode-managed profile under Manual signing and rejected its matching development certificate for code signing. Profile/certificate dates were unexpired. Metadata eligibility therefore did not establish usable signing; no signed artifact was produced.

No account/provisioning update, installation, launch, trust change or production-origin setting occurred. Private diagnostics remain in ignored `work/ios-physical-development`. [Sanitized failure record](assets/ios-physical-development-signing.json) excludes personal device and signing identifiers. Hermes must supply a usable approved development certificate/profile combination and an exact phone-reachable HTTPS origin with valid device-trusted TLS before physical capability acceptance. Production distribution signing and store acceptance remain separate.

A single bounded recovery attempt used Automatic signing with the same ordinary app, existing cached material and no provisioning-update flag. It removed the Manual/profile conflict but still failed because Xcode rejected the development certificate for code signing. Its dates remain unexpired; the cause is unverified. No signed artifact, installation or launch resulted. [Automatic-signing evidence](assets/ios-physical-auto-development-signing.json) records sixteen native input hashes matching the audited HEAD; they were captured after the build. Private logs remain in ignored `work/ios-physical-auto-development`. Xcode background network activity was not measured. A later device audit found the paired iPhone's tunnel disconnected and no physical Android attached, so the earlier connection state is historical.

Subsequent read-only diagnosis established a local cause: offline code-signing trust rejects the exact cached certificate Xcode rejected with `CSSMERR_TP_CERT_REVOKED`. The certificate/profile binding and certificate/private-key pairing were observed; dates are unexpired. Even its presence in `find-identity -v` did not establish usable signing. [Sanitized diagnosis](assets/ios-development-revocation-audit.json) distinguishes cached local rejection from a live Apple revocation query, which was not made. Select or obtain a valid approved Apple Development identity and compatible phone profile through the owner's Apple/Xcode workflow. Preserve other signing material and do not bypass trust/revocation. This diagnosis changed no keychain, account, provisioning or device state and performed no build retry.

## iOS one-shot GPS timing repair — 2 October 2026

The web layer previously cancelled iOS after twenty seconds, even while the app consent dialog was still open. A delayed explicit consent regression failed before the repair and passes with the same bounded native allowance used by Android. Ordinary browser acquisition keeps its twenty-second guard.

The native request now owns its own location manager and generation. Initialization authorization callbacks cannot start collection before app consent; permission completion resumes acquisition only in the foreground. A pure `LocationRequestGate` bounds consent/permission to 45 seconds, then gives collection a fresh 20 seconds. Cached pre-request, future, invalid-coordinate and nonfinite-accuracy fixes cannot complete a new request; temporary missing fixes keep the existing deadline. Cancel, retry, page loss and background cleanup revoke that request's manager and late replies. Globally disabled Location produces existing bilingual settings guidance separately from application permission denial. Approximate fixes remain visibly approximate map pins, with no falsely precise reverse address.

[Verification](assets/ios-gps-verification.json) records 25 Swift policy checks, 44 focused JS/bridge checks, seven genuine served-app groups with explicit native/clock fixtures, and a successful ordinary unsigned simulator build. All three ordinary Mach-O images lack QA markers and keep the production origin unconfigured. [Served evidence](assets/ios-gps-browser-verification.json) has eight unchanged input hashes and no provider requests or browser errors. Reproduce policy checks with `swiftc native/ios/Miloroute/LocationRequestGate.swift native/ios/Tests/LocationRequestChecks.swift -o work/location-request-checks` then execute that binary; use `scripts/gps-browser-check.mjs` with the existing Playwright runtime for served checks.

The [read-only plugged-phone checkpoint](assets/phone-connection-checkpoint.json) found a paired wired iPhone, no Android ADB device and no ordinary Miloroute installation. The previously established revoked development certificate and missing compatible replacement profile still prevent installation. No physical fix, OS permission flow, native GPS accuracy, signing recovery or phone launch is claimed. Supply usable development signing and a phone-reachable trusted HTTPS origin before real-device acceptance.

## iOS GPS consent, fresh callbacks and cancellation — 2 October 2026

The repaired production `TripWebView` handler now passes genuine iOS 26.5 XCTest acceptance in a separately created disposable simulator. Custom consent is rejected and cancelled through the real bridge before any OS authorization. A subsequent consent screen remains open for **25 seconds**, then the test selects the actual **Allow While Using App** permission. Core Location supplies a fresh fix, an immediate retry after acquisition cancellation supplies another, and Home/background cancellation followed by retry supplies a third. All returned timestamps follow their respective request/permission actions; cancelled requests never become successful positions. A separately reset, app-scoped permission run chooses the actual **Don't Allow** button and verifies a readable denial on immediate retry without another OS sheet.

The coordinates come from **TEST ONLY simulator sensor input**, supplied externally using `simctl location`, rather than injected JavaScript values or a mocked CLLocation delegate. Returned accuracy is the simulator's declared value; it does not measure physical GPS accuracy. The fixture passes native timestamps through unchanged. Six fixture contract tests prove that loading the page, cancellation acknowledgements and visibility events cannot manufacture a native result. Existing native bridge tests bring that separate contract suite to eleven checks. This is native-handler acceptance; the production page's outer waiting clock and map-pin projection are covered separately by the earlier served-app tests.

[Sanitized runtime evidence](assets/ios-gps-runtime-verification.json), [actual OS permission](assets/ios-gps-os-permission.png), [delayed custom consent](assets/ios-gps-delayed-consent.png), [fresh simulator callback](assets/ios-gps-fresh-callback.png) and [actual denial](assets/ios-gps-denied.png) preserve the scope. Ordinary Debug/Release builds, all compiled code-image QA exclusion checks, native static analysis, 25 Swift policy checks, 1,203 product tests, typecheck and source hygiene pass. No production source, dependency, signing account or phone settings changed in this acceptance stage.

Reproduce only on a new owned simulator named `Miloroute GPS disposable QA`. Preserve any existing booted simulators. Generate a one-day loopback TLS certificate with IP SAN `127.0.0.1`, and trust it **only** in this disposable simulator. Do not pregrant permissions or bypass TLS. The following setup uses the installed iOS 26.5 runtime and keeps certificate/key material in ignored `work/`:

```sh
mkdir -p work/ios-location-qa
export MILOROUTE_QA_UDID="$(xcrun simctl create 'Miloroute GPS disposable QA' com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-26-5)"
xcrun simctl boot "$MILOROUTE_QA_UDID"
xcrun simctl bootstatus "$MILOROUTE_QA_UDID" -b
export MILOROUTE_TEST_TLS_KEY="$PWD/work/ios-location-qa/key.pem"
export MILOROUTE_TEST_TLS_CERT="$PWD/work/ios-location-qa/cert.pem"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=Miloroute disposable GPS QA' -addext 'subjectAltName=IP:127.0.0.1' -keyout "$MILOROUTE_TEST_TLS_KEY" -out "$MILOROUTE_TEST_TLS_CERT"
chmod 600 "$MILOROUTE_TEST_TLS_KEY"
xcrun simctl keychain "$MILOROUTE_QA_UDID" add-root-cert "$MILOROUTE_TEST_TLS_CERT"
export MILOROUTE_SENSOR_REPORT="$PWD/work/ios-location-qa/sensor-report.json"
```

Start the fixture in a separate process and build the simulator-only QA scheme:

```sh
node native/ios/Tests/location-fixture.mjs
xcodebuild build-for-testing -project native/ios/Miloroute.xcodeproj -scheme MilorouteReminderQA -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath work/ios-location-runtime-build CODE_SIGNING_ALLOWED=NO
```

In a separate process, set `MILOROUTE_QA_UDID`, `MILOROUTE_TEST_TLS_CERT` and `MILOROUTE_SENSOR_REPORT` to an ignored-work JSON path, then run `node native/ios/Tests/location-sensor-feed.mjs`. It validates the exact owned simulator name, supplies positions only for pending get/retry requests, and clears sensor input for cancellation/background requests. Keep this process alive through the test, stop it with SIGTERM and wait for its final report before closing its parent shell.

```sh
xcodebuild test-without-building -project native/ios/Miloroute.xcodeproj -scheme MilorouteReminderQA -destination "platform=iOS Simulator,id=$MILOROUTE_QA_UDID" -derivedDataPath work/ios-location-runtime-build -parallel-testing-enabled NO -resultBundlePath work/ios-location-accepted.xcresult -only-testing:MilorouteReminderUITests/LocationUITests/testActualGPSConsentFreshFixAndCancellation CODE_SIGNING_ALLOWED=NO
```

Stop the sensor feed and terminate only the QA app. Reset only its Location permission on this owned simulator with `xcrun simctl privacy "$MILOROUTE_QA_UDID" reset location com.apocys.miloroute.qa`; run the same test command with a distinct result bundle and `-only-testing:MilorouteReminderUITests/LocationUITests/testActualOSLocationDenialAndRetry`. Export XCTest attachments before cleanup. Clear sensor input, remove the QA app and delete **only** the owned disposable simulator; stop the fixture and remove its temporary TLS material. The ordinary application scheme remains separate, with no configured production origin or QA hooks.

Physical phone GPS, approximate-fix behavior, global Location-off guidance, timeout recovery, receiving-map handoff and locked/power-saving conditions still require signed-phone acceptance. The plugged iPhone is reachable, but the existing development-signing and trusted hosted HTTPS gates remain open. No app was installed or launched on that phone, and no production service was deployed.

## iOS GPS in the actual planner — 2 October 2026

`PlannerLocationUITests/testNativeGPSInActualPlannerAndNavigationChooser` passed **69.336 seconds, one test, zero failures** on the owned iOS 26.5 simulator. The HTTPS fixture serves the ordinary `index.html`, `app.js` and `mobile.mjs` unchanged through `createApp`; it supplies only clearly labelled TEST ONLY address and road responses. The test taps the actual **My location** control, holds native custom consent for 25 seconds, selects the real iOS **Allow While Using App** button and waits for Core Location to reach the production bridge and planner. Sensor coordinates are supplied externally to the simulator, without JavaScript location injection, mocked native callbacks or permission pregrant.

The planner accepts the fix, resolves its busy state, shows **Location found**, projects a starting map pin and enriches the starting-point label with the nearby test address. Its accessible map and field values contain no raw coordinates. The reverse result deliberately uses a different nearby address point; the recorded road request retains the original simulator GPS point `[2.3522, 48.8566]`, followed by the explicitly selected Lyon destination `[4.8357, 45.764]`. Exactly **one reverse lookup, one geocode and one road request** were recorded, with **zero fuel or charging queries**. Paid providers remain disabled. The displayed straight-line TEST ONLY road proves planner integration and endpoint identity, without verifying real road routing, traffic, tolls or energy estimates.

The actual **Navigate** chooser exposes Google Maps, Waze, Organic Maps and Apple Maps. Tapping Apple Maps brings the actual receiving app to the foreground; reactivating Miloroute returns to the existing chooser. This establishes dispatch and return. The XCTest receiver capture was a black first frame and is excluded from the published screenshots. A separately captured later inspection, after reopening the same public Paris–Lyon directions link, shows Apple Maps' own location permission prompt over its notification onboarding. It is separate from the passed test and does not establish a rendered route, route calculation or driving guidance.

[Verification and original tested source hashes](assets/ios-planner-gps-verification.json), [native fix in the actual planner](assets/ios-planner-native-gps.png), [TEST ONLY route preview](assets/ios-planner-road-preview.png), [navigation chooser](assets/ios-planner-navigation.png), [returned chooser](assets/ios-planner-return.png) and [separate Apple Maps first-use inspection](assets/ios-planner-apple-maps-first-use.png) preserve the evidence. This run tested base commit `5f9d3d1` plus the captured QA changes; its historical hashes do not certify subsequent product edits. Native production code was unchanged during this integration stage. `PlannerLocationUITests` remains confined to the simulator QA test target, and the ordinary-artifact check rejects its class, error-domain and launch-argument markers.

Reproduce the integration only on a new owned simulator named `Miloroute app GPS disposable QA`, using the preceding scoped loopback TLS setup and the separate `MilorouteReminderQA` scheme. Run `node native/ios/Tests/app-location-fixture.mjs` instead of the bridge-only fixture. Run `native/ios/Tests/app-location-sensor-feed.mjs` with `MILOROUTE_QA_UDID`, `MILOROUTE_TEST_TLS_CERT` and `MILOROUTE_SENSOR_REPORT` set for that owned simulator and ignored-work output. Use a fresh permission state; do not pregrant authorization. Then select this method with a separate result bundle:

```sh
xcodebuild test-without-building -project native/ios/Miloroute.xcodeproj -scheme MilorouteReminderQA -destination "platform=iOS Simulator,id=$MILOROUTE_QA_UDID" -derivedDataPath work/ios-location-runtime-build -parallel-testing-enabled NO -resultBundlePath work/ios-planner-gps/planner.xcresult -only-testing:MilorouteReminderUITests/PlannerLocationUITests/testNativeGPSInActualPlannerAndNavigationChooser CODE_SIGNING_ALLOWED=NO
```

The fixture's `/__qa/state` endpoint records server-side provider inputs only. Export XCTest attachments and save that state before stopping the sensor process, clearing its location feed, stopping the HTTPS fixture, deleting its temporary TLS material and deleting only the owned simulator. Cleanup was confirmed: the owned simulator was deleted, sensor input cleared, fixture stopped, port 4445 closed and temporary TLS files removed; the preexisting booted simulator and physical device were preserved. Physical phone GPS, actual receiving-app roads and guidance, signed distribution and a deployed service remain unverified.
