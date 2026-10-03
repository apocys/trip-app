# Mobile editing and page restoration

Touch-device address and preference fields keep 16px text across the desktop-width breakpoint. Address fields and adjacent search/location actions keep 44px touch targets. Addresses disable autocorrection, automatic capitalisation and spell checking so a street name is not silently rewritten.

The focused text or decimal field moves within its nearest overflowing panel on focus, viewport resize and rotation. The helper changes only that panel’s scroll position; it does not focus another field, edit text, pan the document, open disclosures, save private source authority or request GPS. Submitting the focused field’s own form dismisses its keyboard before planning. Cached-page restoration resumes this behavior; permanent page closure cleans up listeners.

On a wide touch screen above 800px and at most 430px high, the planner gives focused search/text/number editing the header and bottom-navigation space. Both return when editing ends. The sidebar uses the available height so a full 44px field remains visible even when the real Android keyboard leaves only 118px. Portrait and fine-pointer desktop presentation keep their existing header.

Source searches and draft generation also retain Milo, one progress status and Cancel on short screens. Search actions share a row; declarations scroll inside the dialog. No source requirement, cancellation or consent field is hidden to make room.

## Evidence and reproduction

[Release verification](assets/mobile-restoration-release-verification.json) records the current source hashes and broader trip regressions. [Responsive fields](assets/mobile-field-layout-verification.json) covers EN/FR 320×700,390×844,844×390,932×430 and700×320 touch layouts, plus a fine-pointer desktop. These resized Chromium views do not represent OS keyboards.

[Native Safari acceptance](assets/mobile-keyboard-ios-verification.json) exercises a genuine iOS 26.5 simulator keyboard with an address and decimal budget, portrait→landscape→portrait, retained values and one page instance. The strict guard checks the full 44pt field against the highest overlapping keypad, prediction assistant and native Previous/Next/Done toolbar. An earlier keypad-only pass missed the toolbar and is retained as rejected evidence. Final screenshots and accessibility frames prove the stricter result. The fixture uses a new loopback origin and passive telemetry, disabled suppliers and no permission request. Only its own disposable simulator is removed afterward.

Run `scripts/mobile-field-layout-browser-check.mjs` with the existing Playwright runtime. The native `scripts/mobile-keyboard-ios-check.mjs` prepares the passive fixture; build the existing unsigned simulator test target, open the returned URL in a newly owned simulator’s Safari, and select only `MobileKeyboardSafariUITests/testVisibleAddressAndDecimalKeyboardRotation`. Never use the `booted` device alias or run GPS/notification test classes for this acceptance. Retain the source manifest, xcresult, accessibility frames and request/telemetry summary. Use a fresh origin and blank trip fields for every run. The two keyboard methods are separate scenarios; class-wide runs against one retained page are not supported.

[Installed-worker restoration](assets/mobile-restoration-pwa-verification.json) separately proves two real Chrome back/forward-cache restorations with native hidden freeze/resume events. A worker installed while the app is cached remains waiting; restored listeners show the update without losing raw fields or focus, extra navigation, automatic activation or reload. The bundled headless shell is not cache-eligible for this case, so the test uses an isolated temporary profile in installed Chrome.

## Remaining acceptance

The [physical Android checkpoint](ANDROID-KEYBOARD.md) passes 177 assertions on a Z Fold5 outer display, with address and decimal input through both rotations and actual Samsung software IME telemetry. It repairs native page recreation and a separate landscape fixed-navigation overlap. Physical inner-display folding, process death, broader Android versions, physical iOS and signed native WKWebView remain separate checks. These keyboard fixtures do not prove GPS, map-app launch, live traffic, booking, charger occupancy or provider pricing. Production accounts, trusted hosting and signed-phone acceptance remain on the roadmap. All source prices and availability retain their existing sample/reference/current-source labels.
