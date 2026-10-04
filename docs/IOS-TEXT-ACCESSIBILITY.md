# iOS text accessibility

The native shell follows the user's Dynamic Type category without replacing the current web document. A change preserves an unsaved departure, keyboard focus and the page session. No location, notification, navigation or provider privilege is added.

`TripWebView.Coordinator` observes `UIContentSizeCategory.didChangeNotification`, resolves the current semantic `.body` font relative to `.large`, and passes its numeric percentage and the configured origin as structured `callAsyncJavaScript` arguments. The same scale is applied after trusted navigation and foreground return. The native URL policy and a second exact-origin/main-frame JavaScript check guard the update.

The percentage replaces WebKit's automatic text inflation through `text-size-adjust` and `-webkit-text-size-adjust`. It is absolute: 100 → 312 → 100 does not multiply the existing font again. The adapter does not modify stylesheet font declarations, map zoom, fixed icon dimensions or `WKWebView.pageZoom`. The app uses one body-relative factor across its existing type hierarchy; it does not implement separate native text-style curves for every heading and caption.

## Verified scope

The ordinary unsigned iOS simulator app was built with a separately trusted loopback origin. A genuine XCTest UI test typed an unsaved departure in a small isolated local fixture page. `simctl ui <owned UUID> content_size` changed the real operating-system category from `.large` to `accessibility-extra-extra-extra-large` and back while the keyboard remained open.

The largest category produced **311.764706%**. Actual glyph bounds changed from **77.02 × 20** to **227.44 × 61** and returned exactly. Both English and French buttons reflowed from 44 to 122 points tall. A fixed 48 × 48 icon and viewport scale 1 stayed unchanged. Telemetry retained one page UUID, one load, the same unsaved input and the same focused field. The selected XCTest passed with no failures. Default ordinary simulator artifact inspection also confirms that QA bridge symbols and fixture configuration remain absent from the unconfigured app.

This proves native propagation and live-document continuity in genuine WKWebView. The fixture is a small DOM, **not the real planner**. Planner layout at this largest setting, physical devices, VoiceOver traversal, smaller categories, per-app text-size overrides and signed App Store builds require separate acceptance. First-use keyboard onboarding appears in the screenshots; the focused editing session is verified, while full keypad visibility is a separate layout acceptance. No production service or real sensor was used.

## Repeatable check

Use a new owned simulator named `Miloroute Text Accessibility QA`; never use the `booted` alias or modify another device. Supply a fresh output directory and a short-lived loopback certificate trusted only on that disposable simulator.

1. Build the ordinary `Miloroute` scheme for `iphonesimulator` with `MILOROUTE_APP_ORIGIN=https://127.0.0.1:4459`, `MILOROUTE_APP_HOST=127.0.0.1` and signing disabled. Install it on the owned UUID.
2. Run `native/ios/Tests/text-accessibility-fixture.mjs` with `MILOROUTE_TEXT_QA_OUTPUT`, `MILOROUTE_TEST_TLS_KEY` and `MILOROUTE_TEST_TLS_CERT`. This fixture disables external providers and does not request sensor access.
3. Build the existing `MilorouteReminderQA` UI-test scheme. Run only `MilorouteReminderUITests/TextAccessibilityUITests/testSystemTextChangePreservesUnsavedFocusedDocument` against the explicit owned UUID. The test launches the separately installed ordinary app; it does not use the QA bridge.
4. In parallel, run `native/ios/Tests/text-accessibility-category-feed.mjs <owned UUID> <output directory>`. It waits for genuine typed-input telemetry, changes the system category and restores it. It refuses an unowned name or unbooted UUID.
5. Export the xcresult summary into `<output directory>/xcresult-summary.json`, then run `native/ios/Tests/check-text-accessibility-runtime.mjs <output directory>`. Retain the telemetry, source hashes, build identity, xcresult and attachments. The verifier requires actual glyph growth, an unchanged fixed icon/viewport and the same focused unsaved document.
6. Stop only this fixture, shut down and delete only the owned simulator. Keep earlier user devices and simulators intact.

JavaScript regression checks are in `tests/ios-text-accessibility.test.mjs`. They execute the actual fixed Swift-injected function and cover absolute updates/restoration, foreign origins and ports, subframes, invalid numeric values and a missing document. Existing native bridge tests separately guard its unchanged capabilities and gesture policy.

## API basis

Apple documents [preferred semantic fonts](https://developer.apple.com/documentation/uikit/uifont/preferredfont(fortextstyle:compatiblewith:)), the [content-size change notification](https://developer.apple.com/documentation/uikit/uicontentsizecategory/didchangenotification), [structured asynchronous JavaScript arguments and the main-frame target](https://developer.apple.com/documentation/webkit/wkwebview/callasyncjavascript(_:arguments:in:in:completionhandler:)), and [pageZoom as a content scale](https://developer.apple.com/documentation/webkit/wkwebview/pagezoom). The [CSS size-adjust editor's draft](https://drafts.csswg.org/css-size-adjust-1/) describes explicit percentages replacing automatic adjustment; it remains a work in progress. Acceptance relies on measured WebKit behavior rather than assuming that every browser implements the draft identically.

## Actual planner follow-up — 4 October 2026

The [genuine Easy planner check](IOS-PLANNER-TEXT.md) now passes native exact-address selection, Plan, selected-road/input continuity and actual keyboard geometry through default/largest/restored categories. It separately exercises touch scroll, Fit and navigation-app selection/Close at largest text. The real native screenshot exposed a shifted SVG pin baseline, now repaired and checked against actually served v131 code. The isolated fixture above remains historical evidence; signed physical and broader accessibility acceptance remain open.
