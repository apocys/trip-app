# Mobile delivery

The main product is a responsive, installable web app with embedded foreground driving guidance and external map-app exports. A fresh provider route with validated instructions can launch a driving map with a car, ordered waypoints, turn distances and remaining driving estimates. Confirmed addresses and map pins are the visible location interface. Longitude/latitude remain internal provider inputs. The labelled route replay is simulated movement along provider roads, not evidence of a physical drive or production navigation readiness. See [driving behavior and limits](DRIVING.md).

## Embedded driving

Start driving is an explicit action on a fresh precise route; sample corridors and missing/invalid guidance cannot start a session. OSRM supplies real maneuver steps, and the optional TomTom adapter normalizes recognized coded instructions. The browser uses high-accuracy `watchPosition`, or the trusted iOS foreground watch when advertised. Stale, inaccurate, discontinuous or ambiguous fixes suppress confident guidance; route progress does not jump forward through later stops. Each planned waypoint pauses the watch and requires Continue before the next leg.

The map follows a matched car with heading-up roads, ordered pins, recenter and a perspective toggle. Perspective transforms the 2D IGN raster and route overlay; it does not supply true 3D buildings. Lane arrows appear only when the provider reports validated lanes. Speed is measured from a reliable live fix; road speed limits are not supplied. Voice is optional after a tap and uses an available local English/French speech voice. Missing/failed local voice stays explicit.

Off-route rerouting uses the current reliable fix and all remaining ordered stops through the existing route endpoint. It has a 20-second client deadline, a 30-second automatic cooldown and at most six automatic attempts per session; explicit retries are spaced at least five seconds apart. Server provider budgets/rate limits still apply. Pause, End, hidden-page transitions and stale callbacks cancel pending work. Background/lock-screen guidance is not implemented; Resume is explicit. Replay is visibly marked “Route replay · 6×”, never starts GPS, and does not reroute.

Live guidance requires a secure origin, permissions, tested road coverage and a production-approved routing service. Successful simulated replay is separate from successful browser/native GPS delivery. Field acceptance must cover tunnels, parallel roads, junctions, planned-stop continuation, signal loss, audio interruption, permission revocation and lifecycle changes on supported physical phones.

## Navigation handoff

`buildNavigationHandoffs({origin,destination,stops=[]})` in `public/navigation.mjs` returns:

- `google`: ordered chunks with `{url,origin,destination,stops}`.
- `legs`: ordered `{origin,destination,googleUrl,appleUrl,wazeUrl}`.
- `recalculated: true`: receiving apps calculate their own routes, traffic, toll preferences and arrival estimates.

Points have `{label,coordinates?:[longitude,latitude]}`. Prefer exact confirmed coordinates internally; address-only stops are supported where no verified point exists. Do not supply route polyline vertices as stops. The precise planner passes up to eight user-selected stay/break points. Manual addresses require explicit candidate selection; non-sandbox hotel Add stay uses its reported point or requires address matching. This selects a route point, not a verified entrance or reservation. Nearby marker labels may offset with a thin pointer and dot at the unchanged exact anchor; exported/routed coordinates do not move. Short-phone result sheets scroll independently while retaining map room. Unknown addresses, sandbox inventory and unconfirmed charging connectors must not become automatic stops.

Google receives at most three intermediate stops per link, matching the conservative mobile browser limit. Longer trips are split into overlapping parts so no stop is silently discarded. All URLs are bounded at 2,048 characters; overly long address-only itineraries fail explicitly. Apple uses one compatible driving link per leg. Waze receives each destination and navigates from the device's current location; it does not receive a prescribed origin or a multistop tour. Links use fixed HTTPS provider hosts and encoded parameters, not arbitrary URL schemes. The caller shows the stop label, never the raw link as UI text. The planner presents every numbered Google part. `navigationShareText()` formats all part URLs with human endpoint labels; Copy and Share preserve the entire sequence. Content over 12,000 characters fails explicitly rather than truncating a trip.

Official references checked 2026-10-01: [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started), [Apple Map Links](https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/MapLinks/MapLinks.html), [Waze Deep Links](https://developers.google.com/waze/deeplinks/). Google app launch/navigation is platform dependent; a browser may open instead. The app makes no launch-success or geometry-retention claim.

## Capabilities and user actions

`createMobileController(options)` in `public/mobile.mjs` needs no DOM IDs. Options: `t(key)`, `reverseGeocode(coordinates,{signal})`, `onLocation(target,point)`, `onFeedback(text)`, `onBusy(boolean)`, `onNotifications(alerts)`. Construction reads the local alert tray only. It never queries or requests permissions. The caller renders `listNotifications()` initially and then responds to `onNotifications`.

| Action | API | Behavior |
|---|---|---|
| My location | `locate('origin' or 'destination')` | One fresh, high-accuracy request after a tap. Device fix timeout 12 seconds; total request/address deadline 20 seconds. Returns ready, denied, timeout, unavailable, unsupported or cancelled. |
| Cancel | `cancelLocation()` | Invalidates outstanding device fixes and aborts address lookup. Late callbacks cannot alter the chosen point. |
| Share | `share({title,text,url,copyText?})` | Native sheet when available; HTTPS URL only, bounded multiline text up to 12,000 characters. Browser fallback copies `copyText` when supplied (all map parts), otherwise the link. Cancellation is quiet. If sharing fails, a separate Copy action keeps a fresh user gesture. |
| Copy | `copy(text)` | Secure-context clipboard with graceful unsupported/denied feedback. No deprecated clipboard workaround. |
| Feedback | `vibrate()` | Optional 15 ms vibration, or native haptic. Unsupported devices return false. |
| Local tray | `notify({title,body,kind})`, `markRead(id?)`, `clearNotifications()` | At most 24 local alerts, bounded plain-text fields, read state and timestamps. Storage denial falls back to memory. |
| Device alerts | `requestSystemNotifications()` | Explicit tap only. Browser permission request; denied permission is never repeatedly prompted. Native returns requires-schedule without probing permission. |
| Display alert | `showSystemNotification({title,body})` | Requires previously granted browser permission and an existing service worker; no permission request here. Native uses the separate explicit reminder action. |
| Local native reminder | `scheduleLocalNotification({title,body,delaySeconds})` | Direct user tap; native OS permission and one local reminder, 5 seconds to 24 hours. No browser schedule fallback. |
| Dispose | `destroy()` | Cancels pending location callbacks. |

GPS keeps the original fix and its accuracy. Accuracy over 100 metres remains an approximate pin and is not reverse-geocoded into a falsely precise street address. Failed reverse lookup uses the translated “My location” label. The UI must let the user inspect/move the pin. No device location is stored by this controller, logged or tracked continuously; saving a trip is a separate explicit app action. Reverse lookup transmits the selected point to the configured address provider, so the location control must disclose that data flow.

`mobileMessages` in `public/mobile-i18n.mjs` supplies compact English/French labels. Callbacks receive translated text. Alert titles/bodies remain the language in which they were created, which avoids unexpectedly rewriting historical notifications.

## Native iOS bridge

If the trusted iOS shell exposes `window.MilorouteNative`, the mobile controller prefers its advertised `location`, `share`, `notifications` and `haptics` capabilities. The separate driving controller prefers `locationWatch` for continuous foreground fixes; [the native contract](NATIVE.md#browser-bridge) defines start, stop and event behavior. The shell calls OS permissions and enforces a direct user gesture. `getLocation()` returns `{latitude,longitude,accuracy,timestamp}`; those coordinates remain internal. Alerts are local notifications, not push. Native notify schedules one requested reminder and requires a delay from 5 seconds to 24 hours. The permission-only action never creates a dummy reminder; it asks the user to choose a reminder instead. Scheduling replaces the prior native reminder. Invoke it from an explicit button; no unattended trip monitoring occurs. Native external link handling belongs to the shell. The web controller does not assume a bridge exists in ordinary browsers.

## Release gates

- GPS, sharing, clipboard and device notifications need HTTPS (localhost is a development exception), correct browser/OS support and user permission. Browser feature detection is the fallback, not an assurance that every phone implements every capability.
- [WebKit documents](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) notification permission for Home Screen web apps on iOS/iPadOS 16.4+. An ordinary browser tab is not equivalent. [MDN geolocation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition), [sharing](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), and [notification permission](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requestPermission) define the browser security/activation requirements.
- The in-app tray is device-local. Device notifications originate from a running app action. A native reminder can be scheduled explicitly, but no remote push subscription/server, scheduled web alerts, background GPS, traffic monitoring, price-change watcher, unattended trip-progress tracker, CarPlay or Android Auto is implemented. Foreground driving progress is local to an explicit active session.
- A native simulator build does not prove physical GPS accuracy, app-switch navigation, OS permission behavior, sharing destinations, background delivery or store acceptance. Verify these on supported physical iOS/Android devices before asserting release readiness.
- Native store delivery still requires signing, app identifiers, privacy disclosures, permission purpose strings, deep-link policy, a configured production HTTPS origin, and platform acceptance. A PWA does not make those requirements disappear.
- Embedded guidance uses reported maneuver data and foreground device fixes. True 3D maps, background/lock-screen guidance, speed limits, dependable traffic, offline road data and Waze/Google feature parity remain separate work. External map apps still calculate their own route and control their own presentation.

Pure tests cover ordered chunking, complete multipart text/copy/native share, coordinate order, address parameter isolation, invalid points and URL/text bounds; mobile capability tests cover cancellation, approximate fixes, denied location, share cancellation, persistent bounded alerts, permission gating and native bridge selection. Physical-device evidence is separate from these tests.

### Point fuel discovery

The Explore fuel section offers start/destination/ordered stop selection and six grades, with 44 px controls and compact EN/FR price cards. Explicit Cancel and context changes abort pending requests. A reported station can become a planned break, after which the road must be rechecked; numeric coordinates remain internal. Saved/offline trips retain selected points, never fuel price snapshots. Physical-phone accessibility, secure-origin networking and actual map-app acceptance remain release checks.

### Point charging discovery

Charging has the same explicit start/destination/ordered-stop selection, with connector and reported-power filters, Cancel, source links and 44 px actions in EN/FR. Only a valid sourced station point can become a planned charging break. Adding it invalidates the road preview; a recheck precedes saving/navigation. Sample trips do not borrow precise-point searches. Filters evaluate actual reported charging points without automatic paid requests, and never certify vehicle compatibility or arrival availability. Offline history retains selected places, not charging observations, tariffs or quote tickets.
