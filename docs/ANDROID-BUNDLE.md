# Android release packaging — 2 October 2026

Miloroute now builds a validated **unsigned Android App Bundle**, using its existing Java/platform tools and explicitly selected installed bundletool/AAPT2. There are no new dependencies, tool downloads, signing credentials or provider requests. Google Maps/Waze still handle driving; Organic Maps remains an installed-app handoff per leg.

## Build

Use Node 22+, JDK 17, the existing API 36 SDK/build-tools and trusted installed tool paths. `ANDROID_SDK_ROOT` and `JAVA_HOME` select the SDK/JDK. Set `BUNDLETOOL_JAR` to an absolute installed bundletool JAR and `BUNDLE_AAPT2` to an absolute installed **Google Maven AAPT2** executable. Both selections are required; the builder does not locate, download or install them. Google's [custom bundle instructions](https://developer.android.com/build/building-cmdline#generate-the-manifest-and-resources-in-proto-format) recommend Maven AAPT2 and explicitly caution against using the SDK copy for bundle conversion.

```sh
node native/android/scripts/bundle.mjs \
  --bundletool "$BUNDLETOOL_JAR" --aapt2 "$BUNDLE_AAPT2" \
  --version-code 2 --version-name 0.2.0

# Only after a real exact HTTPS service is available:
node native/android/scripts/bundle.mjs \
  --bundletool "$BUNDLETOOL_JAR" --aapt2 "$BUNDLE_AAPT2" \
  --origin https://trips.example.com --host trips.example.com \
  --version-code 2 --version-name 0.2.0
```

The second command shows a placeholder hostname, not a deployed service. Credentials stay on the backend. Without origin/host, the native app shows the existing Milo configuration screen and makes no service request.

Output is fixed to ignored `work/android-build/bundle/miloroute-release-unsigned.aab`, with `bundle-summary.json`, actual dumped manifest and bundletool validation. A fresh ordinary unsigned APK is built first in `work/android-build/release/`. The builder verifies the package, min/target SDK 26/36, version, exact four permissions, expected components, nondebuggable/cleartext/backup policy and exclusion of fixture trust/instrumentation/test-only content. DEX and bridge bytes must survive conversion unchanged. Bounded ZIP checks reject unsafe paths, duplicate entries, symlinks and altered payloads before extraction. The summary records SHA256 values for tools, APK, AAB, DEX and all eleven native source inputs.

Stop on a nonzero exit. Invalid arguments or missing tools leave prior artifacts untouched; their presence does not indicate a successful new build. Once preflight succeeds, a failed build removes the new bundle/PASS summary. Symlinked output ancestors are rejected. Compare recorded hashes to the actual files before using any artifact.

Both APK and AAB commands accept `--version-code` and `--version-name`. Defaults remain `1` and `0.1.0`; code is a decimal integer from 1 to 2,100,000,000, and name is a short plain release label starting with a digit. The version 2 artifact is a local packaging example, not a published version. Choose the next code against Play Console history before upload; [Play updates require a larger version code](https://developer.android.com/studio/publish/versioning).

## Actual packaging evidence

[Verification record](assets/android-bundle-verification.json) retains source/tool/artifact identities and boundaries. The final unconfigured version `2 / 0.2.0` AAB is 937,899 bytes, SHA256 `61efdbe5a2a5a67f4730b8684b33922142544c0ab2a181910cbd659e98066aa1`. It passed actual bundletool validation and independent archive/manifest/hash review. No signature entries were present.

Tools were already installed: bundletool **1.17.2** from the Unity Android toolchain and cached Google Maven AAPT2 **8.13.0-13719691**, executable version **2.20-13719691**. The Maven JAR's SHA1 matched Google's published checksum and its extracted executable matched the cached JAR entry. SDK AAPT2 remains the existing ordinary APK compiler; bundle conversion uses the explicitly selected Maven executable.

The actual bundle produced a universal APK and two split sets for static ARM64, EN/FR, density 420 specifications at API 26 and API 36. All **five generated APKs** passed signature and ZIP alignment checks, using only the existing local debug certificate. All three base APKs retained exact DEX, bridge, notification XML, Milo poster and icon bytes, 37 app resource IDs and English strings; universal and French language splits retained all 33 French strings. Bundletool's added split metadata was inspected separately. Language splits inherit version name and SDK policy from their base; their manifest declares no additional permissions. Standalone `aapt2 badging` infers old-platform permissions for an SDK-less language split, so its inferred list is not the merged app's manifest policy.

**697 Node tests**, including 17 bundle guard/provenance tests, **90 native host checks**, typecheck, 177-file hygiene, JavaScript syntax, web build and whitespace checks passed. A default ordinary debug APK was rebuilt with version `1 / 0.1.0`; the preserved unsigned release/AAB have the explicitly selected `2 / 0.2.0`. Ordinary products exclude fixture trust and instrumentation. The web build remains separate from native packaging.

These are real tool/packaging checks against static specifications, not Android device acceptance. A fresh native UI check was unavailable because the Mac was locked. The newly created disposable emulator was shut down/deleted; the pre-existing emulator was preserved. No device was unlocked, no generated APK was installed and no physical-phone or Play acceptance is claimed. Prior Organic Maps launch/return evidence remains [separately scoped](NATIVE.md#organic-maps-android-launch-and-return--2-october-2026).

## Reproduce generated APK checks

Use [bundletool's documented APK generation](https://developer.android.com/tools/bundletool) with the hash-matched AAB and selected Maven AAPT2. For local QA only, the existing ignored debug key can sign generated APKs:

```sh
java -jar "$BUNDLETOOL_JAR" build-apks \
  --bundle=work/android-build/bundle/miloroute-release-unsigned.aab \
  --output=work/android-bundle-qa/universal.apks --mode=universal \
  --aapt2="$BUNDLE_AAPT2" \
  --ks=work/android-build/signing/debug.keystore \
  --ks-key-alias=androiddebugkey --ks-pass=pass:android --key-pass=pass:android
```

For targeted sets replace `--mode=universal` with `--device-spec=/absolute/path/spec.json` and choose a fresh output filename. The recorded specifications use `supportedAbis: ["arm64-v8a"]`, `supportedLocales: ["en", "fr"]`, `screenDensity: 420`, and `sdkVersion: 26` or `36`. Keep generated outputs under ignored `work/`. Verify all generated signatures with `apksigner verify --verbose --print-certs`, alignment with `zipalign -c -P 16 4`, actual manifests/resources with `aapt2 dump`, and DEX/assets against the recorded input APK. Fresh device installs and supported-phone EN/FR runtime tests are subsequent gates.

## Hermes release gates

The AAB remains **unsigned and unconfigured**. Supply an owned staging/production HTTPS origin, Play developer account and protected production upload key; rebuild with an appropriate unused version code. Sign the reviewed AAB with `jarsigner` and verify that signature. [Android's signing instructions](https://developer.android.com/build/building-cmdline#build-an-app-bundle) use jarsigner for AABs; apksigner is for APKs. The builder deliberately accepts no signing/password flags, and never creates a production identity. Do not publish locally debug-signed generated APKs.

Complete physical GPS/permissions, reminders, keyboard/accessibility, first-use/absent map apps, ordered trip app switching and return, supported WebView/OS checks, privacy/support/store assets and Play internal-track acceptance. Native package validation does not establish WebView app review eligibility or production readiness. No account, hosting, paid provider or store submission has been activated.
