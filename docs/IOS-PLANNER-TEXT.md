# iOS planner text and keyboard acceptance

The ordinary iOS app now has a genuine served-planner test. Native taps and typing select two exact public address alternatives, plan their synthetic road, then focus the unchanged exact departure. The selected road, document and address must remain intact through default → largest accessibility text → default while the real software keyboard stays open.

A changed raw departure deliberately invalidates its old road. This test preserves the confirmed address while testing native size changes; it does not claim a stale route survives a different unconfirmed departure.

## What the check covers

- Ordinary `com.apocys.miloroute` app and its real WKWebView; the separately built XCTest runner operates it through native input.
- Actual `createApp` address and route APIs, public Eiffel/Louvre alternatives and normal Easy-mode “Plan my trip.” Providers return explicitly synthetic road data; other suppliers are unavailable.
- Real operating-system categories `.large` and `accessibility-extra-extra-extra-large`, applied only to a disposable owned simulator named `Miloroute Planner Text QA`.
- Passive document UUID/time origin, exact address, selected road ID, nonempty selected SVG path, A/B pin identities and measured text glyphs. Metadata alone is insufficient proof of text growth.
- Native input rectangle above the real keypad, prediction/accessory toolbar and within the WebView; separate DOM scroll clipping and five input hit points. WebKit's `visualViewport.offsetTop` remains in the receipt. Native XCUI geometry is authoritative for the keyboard relationship.
- A second largest-category phase after native Done dismisses the keyboard: genuine vertical drags reach the map, Fit is tapped, then the navigation chooser is opened, Apple Maps is selected and Close is tapped. No receiving map application is launched.
- Fixed pin circles and centered, contained A/B labels at default, largest and restored settings. Actual map-fit screenshots supplement SVG metrics; the whole map's DOM height is distinct from its simultaneously visible road band.

No trip state, input value, focus, scrolling, GPS fix or privileged native bridge is injected. A fixture-only external observer module reads geometry and renders a small TEST ONLY badge. XCTest sends asynchronous checkpoint receipts to that local fixture; the separate category feed waits for completed native checks before changing the OS setting. The badge updates only when its phase changes, so repeated DOM writes cannot interfere with XCTest's idle checks.

## Visual defect found and repaired

The original real largest-category screenshot exposed A/B letters shifted toward the bottom of their fixed circles. The SVG used an `em` baseline offset which moved under native text adjustment. The renderer now uses a fixed SVG user-unit baseline. The original [RED screenshot](assets/ios-planner-text-pin-baseline-red.png), [hash/lineage record](assets/ios-planner-text-pin-red.json) and [pre-repair field/route acceptance](assets/ios-planner-text-before-pin-repair-verification.json) remain separate from repaired-source evidence. A subsequent run reusing old app website storage displayed Update ready and was rejected for uncertain executed-source identity; its [record](assets/ios-planner-text-fixed-dy-red.json) preserves the measurements without calling them proof that the repair failed.

## Retained result

The final fresh-storage XCTest passed with zero failures. Actual planner glyph height changed **18 → 56 → 18**, and the native focused input grew **44 → 91 → 44 points** while remaining above the actual accessory/keypad boundary at 508 points. The same document, exact confirmed address and selected road persisted. At largest text, A/B centers remain within **0.133 points** of their circles’ centers, with the labels wholly contained. The final [native receipt](assets/ios-planner-text-verification.json), [XCTest summary](assets/ios-planner-text-xctest.json), [artifact hashes](assets/ios-planner-text-artifacts.json), [largest map screenshot](assets/ios-planner-text-largest-map-fit.png), [scoped visual94/pass](assets/ios-planner-text-visual-verdict.json) and [cleanup receipt](assets/ios-planner-text-cleanup.json) preserve the precise scope.

The telemetry retained for acceptance is an immutable snapshot, and contains every sample used by the verifier. The fixture appended one final passive record before cleanup. The [lineage audit](assets/ios-planner-text-lineage-audit.json) verifies all 23 accepted originals/retained hashes and records the accepted snapshot as an exact prefix of the separately retained [terminal stream](assets/ios-planner-text-terminal-telemetry.json); the original verification and accepted bytes remain unchanged.

Owned simulator, fixture and private TLS material were removed; other simulators and their states were preserved. The installed ordinary app matched its built bundle, and its binary scan contained no planner QA fixture/bridge markers. This is local simulator evidence, not a signed release or production deployment.

## Repeat the check

Use a new owned simulator and explicit UUID throughout; never use the `booted` alias, modify the user's simulator or supply real credentials.

1. Create and boot `Miloroute Planner Text QA`, and trust a short-lived loopback certificate on that device only.
2. Build/install the ordinary Miloroute simulator scheme with `MILOROUTE_APP_ORIGIN=https://127.0.0.1:4460`, `MILOROUTE_APP_HOST=127.0.0.1` and signing disabled. Keep ordinary app and test-runner identities/hashes. Each repeated source-change run must uninstall/reinstall only this owned simulator’s ordinary app to clear its old website/service-worker cache. Existing user app data is never touched.
3. Serve `native/ios/Tests/planner-text-fixture.mjs` with `MILOROUTE_PLANNER_TEXT_OUTPUT`, `MILOROUTE_TEST_TLS_KEY` and `MILOROUTE_TEST_TLS_CERT`. Its exact public index loads normal production scripts/APIs plus passive observation; a constrained CSP blocks external map tiles/images.
4. Build the existing MilorouteReminderQA UI-test scheme. Run only `MilorouteReminderUITests/PlannerTextAccessibilityUITests/testSelectedPlannerSystemTextAndKeyboard` from its generated xctestrun, targeted at the owned UUID. It launches the separately installed ordinary app.
5. Run `native/ios/Tests/planner-text-category-feed.mjs <owned UUID> <output>` concurrently. Keep the fixture and all executable sources frozen for the whole test.
6. Require observed SVG dy 4.2, a matching actually-served Map source hash, one current worker cache, no waiting worker and no Update ready banner; filesystem snapshots alone do not prove the executed cached module. Export xcresult summary and attachments into `<output>/xcresult-summary.json` and `<output>/attachments`. Capture source hashes before and after, then run `native/ios/Tests/check-planner-text-runtime.mjs <output> <source-before.json> <source-after.json>`.
7. Retain raw receipts/screenshots and their hashes. Stop only the owned fixture, restore the category, shut down/delete only the owned simulator, and remove its private TLS material. Record preservation of other simulators.

`tests/ios-planner-text.test.mjs` rejects a non-owned UUID before simulator commands and proves the verifier rejects keyboard overlap, obscured hit points, source drift, shifted pin labels, stale observed dy, waiting workers and absent served-asset identity.

## Limits

This is simulator acceptance of the English Easy-mode planner, synthetic road and native keyboard/text layout. It does not prove authentic supplier data, live traffic, booking, sensor behavior, receiving-app dispatch, physical iPhone/iPad use, landscape/fold states, VoiceOver, per-app font overrides, rapid category transitions, signed App Store builds or production hosting. No production service has been deployed.

The [final complete v131 gate](assets/native-planner-release-verification.json) separately freezes all executable source, including these native QA files, and passes every mandatory browser suite. Its source hashes agree with the native receipt on every shared file.

Raw XCTest accessibility trees retain their exact text-value whitespace. The narrow `.gitattributes` rule exempts only this captured tree family from end-of-line whitespace checks; source checks remain strict and all raw hashes stay unchanged.
