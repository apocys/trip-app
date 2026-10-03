# Physical Android keyboard and rotation

The Z Fold5 outer display passes **177 native assertions** with genuine Samsung software keyboards: exact address text and `125.50` remain in the same live page through portrait→landscape→portrait. Focused fields retain 16px text, at least 44px height, clearance above the actual IME and full-height DOM hit visibility. Native Back dismisses the keyboard; the header returns with viewport scale 1. [Sanitized physical proof](assets/android-keyboard-verification.json).

The first [physical RED](assets/android-keyboard-lifecycle-red.json) showed rotation recreating the Activity and clearing the address. MainActivity now handles orientation, screen size/layout and keyboard visibility configuration changes, calls the superclass and requests updated insets. Its existing WebView and responsive layout remain live. This follows [Android's configuration-change guidance](https://developer.android.com/guide/topics/resources/runtime-changes); other configuration changes and process death still need state handling and acceptance.

A stricter [second RED](assets/android-keyboard-layout-red.json) found fixed bottom navigation obscuring the field at 802×118 CSS pixels despite native keyboard clearance. Focused wide/coarse/short editing now hides that navigation and uses the sidebar height; blur restores it. English/French browser guards check the full top/centre/bottom field and navigation restoration at this size, alongside retained phone/landscape/desktop layouts. [Responsive proof](assets/android-keyboard-layout-verification.json), [visual review](assets/android-keyboard-visual-verdict.json), [native address capture](assets/android-keyboard-landscape-address.png) and [native decimal capture](assets/android-keyboard-landscape-decimal.png).

## Repeat on an explicitly selected phone

Use the existing Android SDK 36/build-tools 36.0.0, JDK17, Node and OpenSSL. The test is restricted to model SM-F946B, current user0, an already awake/unlocked physical phone and an absent `app.miloroute` package. It refuses emulator selection, package replacement and an existing tcp4444 reverse. Supply the authorized phone serial locally:

```sh
ANDROID_SERIAL='<explicitly selected phone>' MILOROUTE_PHYSICAL_KEYBOARD_TEST=1 \
  node native/android/scripts/keyboard-runtime.mjs \
  --scenario keyboard-rotation --phase green
```

The wrapper mirrors current public/shared files, disables supplier discovery and builds only a debug keyboard-instrumentation APK for app-scoped loopback TLS. Input is guarded by own foreground/accessibility window and overlay hit checks; telemetry reads ordinary DOM without modifying production focus/layout/value logic. Unique ignored run directories retain raw logs, hashes and cleanup. PixelCopy captures only the own WebView window surface, excluding other apps, status and keyboard pixels; actual IME evidence comes from native WindowInsets. Ordinary basemap tiles may load; no route, booking, fuel/charging supplier search, location permission or GPS request is made.

Cleanup verifies temporary app and owned reverse removal, unchanged Location and deleted TLS key/certificate. No global keyboard, rotation, trust or permission setting is changed. The inspected full-screen captures from an early trial were discarded because an unrelated overlay could appear; only own-window captures are published. The first address-only candidate result was superseded by the full-height guard, not counted as complete acceptance. One page-readiness attempt and an initial budget touch intercepted by bottom navigation failed before the final run; those attempts were not passes.

Ordinary debug/release APKs exclude both runtime instrumentation classes and fixture trust. Bundle DEX/provenance validators also reject keyboard instrumentation explicitly. [Release/build proof](assets/android-keyboard-release-verification.json) records the policy checks, actual APK inspection, current Node/typecheck/hygiene and worker restoration checks. The v107 worker retains the existing deferred activation behavior and 151 shell assets.

## Scope still open

This is local debug acceptance on the outer display, not a production-signed release. Inner-display folding/density changes, process death, background lifecycle, other Android/IME versions, production HTTPS, signed iOS/WKWebView and store acceptance remain open. Previous GPS and navigation evidence remain separate. No supplier account, booking, paid activation or production deployment occurred.
