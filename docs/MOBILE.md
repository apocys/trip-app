# Mobile delivery

The main product is a responsive, installable web trip planner. The current navigation choice is an explicit handoff to Google Maps or Waze, with Apple Maps and basic installed-app Organic Maps links as alternatives. Those apps supply driving roads, car position, turns, voice and rerouting according to their own capabilities. Miloroute sends selected places; it does not export its road geometry or trip costs, and the receiving app recalculates. Confirmed addresses and map pins remain the visible location interface; longitude/latitude stay internal.

## Secondary road replay

A collapsed secondary control can replay a fresh precise provider route with validated instructions. It is visibly labelled “Route replay · 6×”: the car moves through provider road geometry using simulated fixes, with planned-stop Continue and final arrival. It starts no GPS and performs no reroutes. CSS perspective transforms a 2D IGN raster and overlay; it does not supply true 3D buildings. This optional preview is separate from navigation in the selected external app.

The live foreground GPS/controller and native-watch implementation remain prototype source and tests, with no live embedded-driving launch in the product UI. They are not current release prerequisites for external navigation. See [replay/prototype limits](DRIVING.md).

## Navigation handoff

`buildNavigationHandoffs({origin,destination,stops=[]})` in `public/navigation.mjs` returns:

- `google`: ordered chunks with `{url,origin,destination,stops}`.
- `legs`: ordered `{origin,destination,googleUrl,appleUrl,wazeUrl,organicUrl,organicAppUrl}`.
- `recalculated: true`: receiving apps calculate their own routes, traffic, toll preferences and arrival estimates.

Points have `{label,coordinates?:[longitude,latitude]}`. Prefer exact confirmed coordinates internally; address-only stops are supported where no verified point exists. Do not supply route polyline vertices as stops. The precise planner passes up to eight user-selected stay/break points. Manual addresses require explicit candidate selection; non-sandbox hotel Add stay uses its reported point or requires address matching. This selects a route point, not a verified entrance or reservation. Nearby marker labels may offset with a thin pointer and dot at the unchanged exact anchor; exported/routed coordinates do not move. Short-phone result sheets scroll independently while retaining map room. Unknown addresses, sandbox inventory and unconfirmed charging connectors must not become automatic stops.

Google receives at most three intermediate stops per link, matching the conservative mobile browser limit. Longer trips are split into overlapping parts so no stop is silently discarded. All URLs are bounded at 2,048 characters; overly long address-only itineraries fail explicitly. Apple uses one compatible driving link per leg. Organic Maps also uses one link per leg, only when both endpoints have confirmed coordinates. Its HTTPS v1 route URL preserves parameter order `sll`, `saddr`, `dll`, `daddr`, `type=vehicle`, with latitude/longitude inside coordinate values. The current native parser/iOS adapter does not establish support for the documented v2 multi-point form, so this implementation deliberately exports two-point legs. Missing coordinates or an oversized Organic Maps URL produces an unavailable option for that leg. It does not silently drop a stop. Waze receives each destination and navigates from the device's current location; it does not receive a prescribed origin or a multistop tour. Google/Apple/Waze use fixed HTTPS provider hosts; Organic Maps browser actions use only its fixed om://route app scheme. Encoded parameters cannot select arbitrary schemes or callbacks. The caller shows the stop label, never the raw link as UI text. The planner presents every numbered Google part. `navigationShareText()` formats all part URLs with human endpoint labels; Copy and Share preserve the entire sequence. Content over 12,000 characters fails explicitly rather than truncating a trip.

Official references checked 2026-10-01: [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started), [Apple Map Links](https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/MapLinks/MapLinks.html), [Waze Deep Links](https://developers.google.com/waze/deeplinks/). Google app launch/navigation is platform dependent; a browser may open instead. The app makes no launch-success or geometry-retention claim. Organic Maps is a basic handoff to an independently installed app, not a Miloroute SDK or binary integration. The app and required regional offline maps must already be available on the receiving device. Browser buttons use the fixed app scheme; the native iOS bridge opens its HTTPS equivalent only in an installed app. The [official Organic Maps API](https://omaps.app/api) documents route links; the [current native parser](https://github.com/organicmaps/organicmaps/blob/master/libs/map/mwm_url.cpp) and iOS adapter support the basic two-point form used here. The source review and compatibility limits are recorded in [NAVIGATION-REUSE.md](NAVIGATION-REUSE.md).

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

If the trusted iOS shell exposes `window.MilorouteNative`, the mobile controller prefers its advertised `location`, `share`, `notifications` and `haptics` capabilities. The retained prototype driving controller can use `locationWatch` for continuous foreground fixes; it has no live-driving launch in the current UI. [The native contract](NATIVE.md#browser-bridge) defines the prototype start, stop and event behavior. The shell calls OS permissions and enforces a direct user gesture. `getLocation()` returns `{latitude,longitude,accuracy,timestamp}`; those coordinates remain internal. Alerts are local notifications, not push. Native notify schedules one requested reminder and requires a delay from 5 seconds to 24 hours. The permission-only action never creates a dummy reminder; it asks the user to choose a reminder instead. Scheduling replaces the prior native reminder. Invoke it from an explicit button; no unattended trip monitoring occurs. Native external link handling belongs to the shell. The web controller does not assume a bridge exists in ordinary browsers.

## Release gates

- GPS, sharing, clipboard and device notifications need HTTPS (localhost is a development exception), correct browser/OS support and user permission. Browser feature detection is the fallback, not an assurance that every phone implements every capability.
- [WebKit documents](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) notification permission for Home Screen web apps on iOS/iPadOS 16.4+. An ordinary browser tab is not equivalent. [MDN geolocation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition), [sharing](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), and [notification permission](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requestPermission) define the browser security/activation requirements.
- The in-app tray is device-local. Device notifications originate from a running app action. A native reminder can be scheduled explicitly, but no remote push subscription/server, scheduled web alerts, background GPS, traffic monitoring, price-change watcher, unattended trip-progress tracker, CarPlay or Android Auto is implemented. The secondary replay uses simulated progress and no device GPS.
- A native simulator build does not prove physical GPS accuracy, app-switch navigation, OS permission behavior, sharing destinations, background delivery or store acceptance. Verify these on supported physical iOS/Android devices before asserting release readiness.
- Native store delivery still requires signing, app identifiers, privacy disclosures, permission purpose strings, deep-link policy, a configured production HTTPS origin, and platform acceptance. A PWA does not make those requirements disappear.
- External-map acceptance checks actual installed apps, ordered parts/legs, confirmed destinations and browser/native opening behavior. Each app calculates its own roads, times and toll preferences. Basic Organic Maps handoff does not install the app or its regional maps, reuse its binaries, or require a native SDK/data-license stage. No Waze/Google feature-parity work is required for this chosen product scope.

Pure tests cover ordered chunking, complete multipart text/copy/native share, coordinate order, address parameter isolation, invalid points and URL/text bounds; mobile capability tests cover cancellation, approximate fixes, denied location, share cancellation, persistent bounded alerts, permission gating and native bridge selection. Physical-device evidence is separate from these tests.

### Point fuel discovery

The Explore fuel section offers start/destination/ordered stop selection and six grades, with 44 px controls and compact EN/FR price cards. Explicit Cancel and context changes abort pending requests. A reported station can become a planned break, after which the road must be rechecked; numeric coordinates remain internal. Saved/offline trips retain selected points, never fuel price snapshots. Physical-phone accessibility, secure-origin networking and actual map-app acceptance remain release checks.

### Point charging discovery

Charging has the same explicit start/destination/ordered-stop selection, with connector and reported-power filters, Cancel, source links and 44 px actions in EN/FR. Only a valid sourced station point can become a planned charging break. Adding it invalidates the road preview; a recheck precedes saving/navigation. Sample trips do not borrow precise-point searches. Filters evaluate actual reported charging points without automatic paid requests, and never certify vehicle compatibility or arrival availability. Offline history retains selected places, not charging observations, tariffs or quote tickets.


Organic Maps absent-app guard (final integration): browser actions use the installed-app `om://route` format and keep the official Get-app link visible. The iOS bridge receives the fixed HTTPS universal link and uses `universalLinksOnly`, returning unavailable rather than opening an unrelated browser map; unavailable feedback appears inside the navigation dialog. A live desktop check of the provider's HTTPS `/route` fallback exposed an unrelated map, so that fallback is not used as a browser route preview. Installed-app handling and downloaded maps still require physical-device verification. No SDK or custom-scheme access was added to the native bridge.

### Reported station map interactions

An explicit fuel or charging search adds bounded, source-backed geographic markers with fuel/bolt icons. Show on map collapses the sheet and focuses the selected marker; tapping or pressing Enter opens the matching card and focuses its heading. Touch targets are at least 44 px; EN/FR labels use addresses. Markers keep their exact geographic anchors and hide when behind map controls or outside the visible window. Overlapping stations remain accessible through the list and Show on map. Ordinary map renders keep marker nodes stable for keyboard focus.

Local charging filters update the same actual connector/power points in cards and markers without another request. A pending point-only response is filtered with the current controls; point/order/mode changes and cancellation discard obsolete responses. Fresh reported fuel price badges age without fetching; old/future/shortage/cached prices omit the badge. Neither marker styling nor a power badge confirms stock, arrival availability, usable vehicle power or a legal entrance. Sample fuel results, picking mode and simulated replay do not plot precise discovery markers. Losing connectivity clears discovery reports and markers; going online never triggers a search. Saved planned stop points remain. The offline shell stores UI, never station reports/prices.


Fuel detour comparisons are transient planning estimates. An explicit Compare evaluates up to three source-backed stations; its recommended card receives keyboard focus and scrolls into the result pane. The station chooser is bounded, inputs use decimal keyboards, and actions target 44px. Add preserves the evaluated insertion position and requires a new route preview. Offline, context changes and expiry clear comparisons rather than treating old fuel/toll data as current. No comparison launches GPS or background navigation; the existing Google/Waze/Organic Maps handoff remains the driving flow.
