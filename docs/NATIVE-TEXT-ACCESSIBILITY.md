# Native text size and trip continuity

Miloroute now applies the phone's text preference to its embedded page while retaining the current document. Android handles `fontScale` configuration changes in the existing Activity. iOS propagates Dynamic Type into its trusted WKWebView. Neither path reloads a trip, advances a stop, requests GPS or changes navigation permissions.

## Android

The previous shell already enlarged text when Android recreated its WebView. The missing behavior was continuity: an actual system-font change recreated the Activity and discarded the unsaved departure. The [original emulator failure](assets/native-text-android-red.json) records a different Activity, WebView and page instance, with the typed address cleared. This is measured behavior, not an inference from a missing source call.

`MainActivity.applyTextSize()` resolves a native **16sp body reference** with `TypedValue.applyDimension()`, divides it by the unscaled 16dp size and applies one absolute `WebSettings.setTextZoom()` percentage. Creation, configuration changes and foreground return use the same method. The manifest adds `fontScale` to the configuration changes already handled by the Activity.

On the owned API36 emulator, a system setting of 2.0 resolves to **175%** text zoom because Android uses a nonlinear font curve. The real planner's measured button glyph grows from approximately **14.10 to 24.38px**, then returns to its original size. A single CSS zoom based on the body reference is an explicit approximation; it does not reproduce a separate native sp curve for every heading and caption. Display density, map zoom and fixed icons are not deliberately enlarged by this adapter.

The [25-check native receipt](assets/native-text-android-verification.json) uses a visible tap and typed `TEST ONLY unsaved trip` in the actual served **initial planner**, with providers disabled and no generated road. It verifies the same Activity, WebView, page and exact input through the enlarged setting, retains foreground input focus and an actually visible software keyboard, and measures the full field rectangle above native IME insets and DOM overlays. It changes the real font setting while backgrounded, then returns to the same document and visible field at the original glyph size. Android may defer the stopped Activity's resource update until foreground return; the test observes the system setting first and the Activity configuration after return. This does not test a selected road's transition into the enlarged scrolling layout.

Use `ANDROID_SERIAL=emulator-5560 node native/android/scripts/text-runtime.mjs green` only with the explicitly owned disposable API36 AVD `miloroute_text_20261004`, default font settings, no installed Miloroute and no existing reverse on port4446. The runner refuses other serials/AVDs, installs a debug-only instrumented HTTPS loopback build, restores the original font setting, removes its app/reverse and deletes private fixture TLS material. Its before/after source hashes bind the served planner and native sources. This is a bounded local QA procedure, not a physical-phone runner. The ordinary build remains separate.

## iOS

The [iOS policy and repeatable procedure](IOS-TEXT-ACCESSIBILITY.md) use the selected semantic `.body` size relative to `.large`. A system notification, trusted page completion and foreground return apply an absolute text percentage through structured `callAsyncJavaScript` arguments. Both native URL trust and a main-frame/exact-origin script check guard the update. No new bridge action is exposed.

The [genuine WKWebView receipt](assets/native-text-ios-verification.json) records **311.764706%** at the largest accessibility category, actual glyph height **20 → 61 → 20px**, a fixed 48px icon and unchanged viewport scale 1. A real XCTest types an unsaved departure; page UUID, one load, exact input and focus remain unchanged. This uses a **small isolated fixture DOM**, not the real planner. [Default](assets/native-text-ios-default.png), [largest](assets/native-text-ios-largest.png) and [restored](assets/native-text-ios-restored.png) screenshots retain the first-use keyboard onboarding overlay; focus continuity does not establish complete keypad visibility.

The [enlarged planner shell](LARGE-TEXT-SHELL.md) adds separately measured browser layout, map spacing and touch-scroll acceptance at the observed native body scales. [Retained stage evidence](assets/native-text-stage-evidence.json) preserves original receipt bytes and their scope.

## Evidence boundaries

Ordinary Android debug/unsigned-release APKs and ordinary iOS Debug/Release simulator apps build successfully. [Android packaged artifacts](assets/native-text-android-ordinary-artifacts-final.json) contain no QA instrumentation, fixture resources or QA class/loopback markers in any DEX. The iOS receipt includes all Mach-O images, including debug dylibs, and the unconfigured artifact checks. Neither unsigned build is a store release.

The Android RED concerns real page loss. An intermediate Android GREEN candidate failed because the harness waited for background Activity resources before bringing the app forward; that observation order was corrected. An iOS repeat was rejected because a still-open earlier fixture posted to a reused loopback port; per-run token isolation fixed the harness. These rejected candidates are not accepted product evidence.

A later [Android selected-road check](ANDROID-PLANNER-TEXT.md) passes 83 native assertions plus 25 initial regression assertions, and the [real iOS Easy planner](IOS-PLANNER-TEXT.md) passes one native UI test through actual default/largest/restored settings, with unchanged selected road and focused input above the real IME. Native map Fit now verifies centered A/B labels after repairing their SVG baseline. These bounded flows extend the historical initial/fixture evidence above.

Remaining R16/R25 acceptance includes broader selected-stop/supplier/profile flows, signed physical Android/iOS artifacts and trusted service origin, rapid/smaller/per-app text categories, screen-reader order, broader keyboard/system-bar visibility, fold/density changes and process-death restoration. The current Android check covers initial live editing and a background return, not restoration after process termination. Provider accounts, booking, authentic price/availability acceptance and hosting remain separate production gates.

## Platform basis

Android documents [configuration-change lifecycle](https://developer.android.com/guide/topics/resources/runtime-changes), [absolute WebView text zoom](https://developer.android.com/reference/android/webkit/WebSettings#setTextZoom(int)) and [nonlinear font scaling with `TypedValue.applyDimension()`](https://developer.android.com/about/versions/14/features#non-linear-font-scaling). Apple sources are linked in the iOS policy. Acceptance uses observed glyphs and document identity rather than scale metadata alone.
