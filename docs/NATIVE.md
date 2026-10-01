# Native mobile container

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

GPS adds a first-session consent screen followed by the iOS When In Use permission prompt. The one-shot path performs one request at approximately 100 m accuracy, stops after a result and times out after 20 seconds. The separate driving watch asks for explicit foreground-driving consent. Cancellation clears the active reply and timer synchronously, stops the manager, dismisses pending native consent, and invalidates the consent generation so a late acceptance cannot start GPS. Cancellation may run without transient activation or foreground state because it only revokes an operation; exact origin/main-frame validation remains in force. No Always permission, background location capability, telemetry or native location storage exists. Permission denial and timeout reject with a readable error message.

The share sheet preserves user control over recipients. It accepts up to 12,000 text characters, preserving newlines and all navigation parts; oversized content is rejected rather than truncated. Reminder scheduling shows its content for consent, requests iOS alert/sound permission and replaces the single `miloroute.trip-reminder` request. Delay is bounded to 5 seconds–24 hours; foreground delivery may show an iOS banner. This is local scheduling, not APNs push or guaranteed background work. Haptics are limited to one pulse per 100 ms. Browser-controlled notification text is length-bounded.

## Evidence and release gates

- Verified on 2026-10-01: Xcode 26.6 simulator build succeeded for arm64/x86_64; URL-policy checks passed; installed and launched on the iOS 26.5 iPhone 17 Pro simulator; unconfigured service screen visually inspected. An isolated HTTPS fixture verified native adapter injection, one-shot simulated GPS/accuracy/timestamp, location consent and OS permission prompts, share-sheet dismissal returning false, reminder consent/permission/scheduling and foreground banner delivery, haptic success, native JavaScript confirmation returning true/false, iframe confirmation returning false without a prompt, and opening Apple Maps with an OS return link. GPS was simulator-generated, not a real-device measurement. The final cancellation/consent-race fix passed a subsequent isolated native runtime check: timed revocation dismissed pending consent and returned a cancelled location request, an immediate explicit retry reopened consent, and cancelling the retry returned a readable cancellation. No new OS permission was granted. A 6,643-character fixture containing all three navigation parts opened the native share sheet; dismissal returned `{shared:false}` without sending anything. This verifies simulator presentation/cancellation, not receipt by a sharing target or physical GPS.
- Historical prototype evidence: the embedded-driving bridge passed a subsequent unsigned simulator build and URL-policy/plist checks. Isolated checks confirmed `locationWatch` advertisement, pending driving-consent cancellation followed by an immediate retry, denied permission feedback and background pause followed by a fresh foreground retry; existing one-shot cancellation and share dismissal remained usable. These checks did not grant new OS location permission, deliver a valid continuous fix or measure physical driving. The idle timer after a valid watch fix remains unverified.
- Compiler produced no source warnings; Xcode emitted its standard App Intents metadata notice because this app has no App Intents integration.
- The current release needs a real HTTPS deployment, physical-device one-shot GPS/permission checks, completed share targets, physical notification delivery, WebKit offline behavior and external map-app opening/ordered-leg acceptance. Simulator compilation does not prove those behaviors. Continuous fix delivery, embedded turn/waypoint/reroute and audio/idle checks remain prototype gaps, separate from current external-navigation acceptance.
- Release signing, team/bundle ownership, production support/privacy URLs, full accessibility review, store screenshots and App Store review are not completed. No signed archive was produced or uploaded.
- Apple requires useful functionality beyond a repackaged website; native capabilities alone do not guarantee acceptance. See [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality).
- Android SDK/Gradle were absent in this environment. Android currently uses the web/PWA path; there is no claimed Android native binary.

Implementation references: [WebKit app-bound domains](https://webkit.org/blog/10882/app-bound-domains/), [reply-capable bridge](https://developer.apple.com/documentation/webkit/wkscriptmessagehandlerwithreply), [When In Use location](https://developer.apple.com/documentation/corelocation/cllocationmanager/requestwheninuseauthorization()), [foreground notification delivery](https://developer.apple.com/documentation/usernotifications/unusernotificationcenterdelegate/usernotificationcenter(_:willpresent:withcompletionhandler:)).

## Repeat the isolated bridge check

`native/ios/Tests/fixture-server.mjs` binds **127.0.0.1:4443 only**. Supply a short-lived development TLS certificate with IP SAN `127.0.0.1`, trusted only by the disposable test simulator, using `MILOROUTE_TEST_TLS_KEY` and `MILOROUTE_TEST_TLS_CERT` environment paths. Run it with Node. Build a separate simulator fixture with `MILOROUTE_APP_ORIGIN=https://127.0.0.1:4443 MILOROUTE_APP_HOST=127.0.0.1`; those command overrides never change the committed empty production configuration. The fixture buttons exercise the bridge and display promise results. Open Maps uses the public Paris destination. Share verification can dismiss the sheet without sending anything. Notification verification uses a five-second local reminder. Confirm action verifies both Continue/Cancel results; Foreign-frame confirm must return false without presenting any dialog. Cancel pending consent posts revocation after 500 ms without transient activation and must dismiss the consent dialog with a cancelled location result; a new explicit Get location tap must work immediately. The driving buttons additionally expose Start/Stop watch and pending-consent revocation. Check watch IDs, readable denied/paused states, background shutdown and a fresh explicit retry. A successful start reply alone does not establish fix delivery; inspect `miloroute-location` events separately. A haptic success response cannot establish a physical vibration on a simulator.
