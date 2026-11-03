# Production evidence checkpoint — 3 November 2026

The complete frozen automated release **passes on clean `fd5fe8156c6c3c1a98740377a275f53830542591`**: **3,386 Node tests, all 47 browser suites / 614 groups, lint, both typechecks and build/served parity**. All 51 commands exited successfully. This accepts the recorded local automated scope; **production, authentic itinerary, physical phones and traveller acceptance remain open**.

The [original full receipt](assets/production-2026-11-03/release/release-verification.json) is retained unchanged, SHA-256 `9c544d4a1f9536250ce344999b485e30ce71ffe83f668567cb148ad76b7e57f9`. The [packaging and comparison index](assets/production-2026-11-03/release/packaging-verification.json) records every retained file's original path, byte count and SHA-256. It includes all **47 original browser reports, 51 command logs, the original remote runtime manifest and three selected synthetic screenshots**. No successful reports were substituted from other runs. Earlier failed attempts remain historical evidence in their original run directories.

| Check | Recorded result and scope |
| --- | --- |
| Source freeze | `dirty:false`; all **758** executable/test/tool/configuration fingerprints still match current files. Documentation and retained evidence are outside this fingerprint set. |
| Commands | **51/51** exit 0; no signal, timeout or command error. Every original log and browser-report hash matches the terminal receipt. |
| Core | **3,386/3,386** Node tests; zero failed, cancelled, skipped or todo. Lint, ordinary TypeScript and browser TypeScript pass. |
| Browser | **47/47 suites, 614 groups**. Suppliers, GPS and navigation receivers are controlled **TEST ONLY** fixtures. |
| Isolated build | **270** runtime files and **204** served shell URLs; source/build/served parity passes. Health 200/readiness 503 are the deliberately unconfigured local build checks, not an upstream probe. |
| Reading regressions | Genuine **180,014 ms** and **300,015 ms** reading waits retained, with their zero-provider-work assertions. No shortened dwell or loosened typing threshold. |
| Recorded hosted inventory | All **277** files in the [original remote manifest](assets/production-2026-11-03/release/remote-runtime-manifest.json) match the full receipt and current source: the complete 270-file build subset plus seven reviewed deployment/operator files. **Zero mismatches.** This is file-inventory parity, not a new HTTP request to every hosted file. |

The recorded toolchain is Node 22.23.1, TypeScript 6.0.3, Node types 25.9.5, Playwright 1.62.1, bundled Chromium 151.0.7922.34 and full Chrome 156.0.8078.80 on macOS arm64. Exact tool identifiers and the compiler fingerprint remain in the original receipt.

## Typing measurements

The [original final input report](assets/production-2026-11-03/release/browser-input-latency/input-latency-report.json) covers **20 field families and 162 input/change samples** across a 20,000-point synthetic road and a two-point ordinary fixture. It tests first, burst and resumed input. Aggregate nearest-rank p95 is recomputed from the retained samples using the runner's percentile method.

| Measurement | Final recorded result |
| --- | --- |
| Median | **7.3 ms** |
| Aggregate p95 | **13.7 ms** |
| Maximum sample | **35.3 ms** |
| Existing per-phase budget | **100 ms, unchanged**; zero violations and runtime errors |
| Interaction types | **138 trusted browser keyboard events**, plus **24 scripted date/time/select changes**; every sampled field kept its original node and focus |
| Whole-scenario Long Tasks | **7 observed**, maximum **422 ms**: five in dense and two in ordinary scenarios. None overlaps a measured listener-to-rAF window. |

Timing begins **inside the input/change listener** and ends at the next `requestAnimationFrame` callback. It excludes event-queue waiting and does not measure actual paint, touch-to-pixel, physical keyboard/IME latency or an OS date picker. Scripted changes are not presented as real phone keystrokes. The passing matrix does **not** claim zero Long Tasks throughout setup, route rendering, Apply or idle periods, and it does not replace physical-phone measurements.

![TEST ONLY departure-fuel setup](assets/production-2026-11-03/release/browser-trip-simplicity/setup-en-390.png)

![TEST ONLY Ready state with synthetic destination and timing](assets/production-2026-11-03/release/browser-trip-simplicity/ready-en-390.png)

[Dense input screenshot](assets/production-2026-11-03/release/browser-input-latency/dense-edited.png) is also retained. These selected frames were inspected for readability and private data; the map tiles are blocked in these fixtures. They prove the displayed synthetic UI state, not real supplier data or receiving-map navigation. The full screenshot/build tree, private route endpoints, account screenshots, secret archives and private environment/state hashes are excluded.

## Separate production lanes

| Original requested lane | Separate evidence and remaining boundary |
| --- | --- |
| Permanent hosting | [Staging receipt](assets/production-2026-11-03/staging-verification.json) records HTTPS/served-file, body-limit, private-path and state-continuity checks. A prior route definition's timer repair took 23.459 s; this is eventual staging recovery, **not root-proxy persistence**. Manual off-host copy/isolated restore is **not scheduled backup**. Isolated Caddy error-log controls are **not an audit of the unreadable shared error sink**. |
| Genuine provider accounts | Genuine IGN lookup and a later **one-location ordinary web Google UI Kit success** are separate from this fixture gate. EEA/key/quota setup is now observed. Restaurant/hotel/aire coverage, Android WebView and other suppliers remain open; no calculated road, price, tariff or best-stop qualification follows. |
| Production meals and motorway areas | [Managed source contract](OVERPASS-CH-MEAL-SOURCE.md) preserves source provenance, budget and expiry. Adapter fixtures do not activate a commercial account, authorize a paid subscription or prove live food/access/ratings. The monthly development ODS preview is not a production fallback. |
| Fresh release and ordinary Z Fold | The [initial native receipt](assets/production-2026-11-03/native-recovery-verification.json) retains emulator/prepared-artifact history. The [current receipt](assets/production-2026-11-03/current-acceptance-verification.json) adds actual in-place beta8/readback and recovery-procedure proof: one category, zero conflicts. Individual saved records, Samsung IME timings, full trip, permissions, Maps return and human hinge checks remain open. |

All four manual gate families in the original receipt remain **`not-accepted`**. Its `productionDeployed:false` is the isolated runner's declaration, not a denial of the separate recoverable staging deployment. Current operational/account actions and outstanding decisions belong in [production completion](PRODUCTION-COMPLETION-2026-11-03.md); the [release procedure](RELEASE-GATE.md) remains the reproducible entry point. This evidence packaging performed no provider call, service change, APK installation or phone action.

## Later same-source live and phone checkpoint

The [sanitized current receipt](assets/production-2026-11-03/current-acceptance-verification.json) records later progress without altering the original frozen release evidence. A genuine ordinary app IRVE search returned seven reported stations. One exact charging identity was independently matched, and the normal app button rendered Google's title/address, attribution, stars, review-count link, external link and photos through the unchanged sandbox and restricted key. No ratings/reviews were copied into ranking. This accepts **one charging listing on hosted web**, not restaurant/hotel/aire coverage, Android WebView, tariffs, current availability, reachable charging or a best-stop recommendation. The small review sample and associated hospitality photos limit quality confidence; private provider captures are excluded.

Google EEA terms are accepted. The browser key is restricted to the exact staging website and **two API permissions**; the setup wizard enabled **32 project services**, so “only two services enabled” would be inaccurate. Effective ordinary quotas are 10/day and 10/min, with advanced/session 0/day. The €5 project alert is not a cap. Separate app admissions are 10/day, 100/month, 4/principal/day; the observed ledger rose 0→1 daily/monthly for one principal, preserving salt/period and the separate provider-budget bytes. This is admitted-frame accounting, not a Google charge count. Post-check health/providers were 200 and readiness 503; production remains false.

The ordinary beta8 was installed in place with the existing signer, and APK readback matched the prepared artifact. The native UI reported one recovered category, zero conflicts, then opened the app; individual trip contents were not inspected. A Samsung IME attempt stopped at the foreground guard before search and measured no latency; the exact phone subsequently disconnected. This does not close full trip, GPS/permissions, Maps return or physical fold/unfold. No private phone captures or endpoint names are published.

TollGuru's current form has only a phone prefix and disabled Start Trial, with no trial/key. Future trial activation needs a tested fail-closed verified-expiry cutoff; current positive request budgets do not provide it. Nuitée's fresh Google consent returned to unauthenticated login with a visible error, and registration remains unverified after the Mac locked; no credentials were typed/reset. TomTom's uncached/nonshared request, derived-result persistence, Copyright API notice and external-guidance restrictions require a bounded repair plan before activation; Overpass is integration-only with no paid subscription. The [roadmap](EXPERIENCE-ROADMAP.md) retains newly observed task-context, wrong-venue brand-link, failed-tile, disabled-route copy, IRVE migration and rating-confidence work. No source/APK changes were made for this documentation update.

## Changed implementation and simplifications

| Area | Main changed files and resulting behavior |
| --- | --- |
| Managed meal/aire source | [Private fixed-host authentication](../server/overpass-ch.mjs), [restaurants](../server/restaurants.mjs), [motorway areas](../server/motorway-areas.mjs): reuse existing combined queries, pacing, deadlines and durable budgets. No new dependency or automatic source failover. |
| Hosting | [Service and deployment recipe](../deployment/shared-host/README.md), [immutable releases](../scripts/shared-host-release.mjs), [owned proxy route](../scripts/shared-host-proxy.mjs): reuse the provisioned Node/Caddy host with an isolated app service and persistent private state. |
| Privacy/error boundary | [Owned Caddy route](../deployment/shared-host/caddy-route.json) and [regressions](../tests/shared-host-proxy.test.mjs): bounded static errors and suppression of request details inside this route's error handler. Other shared routes remain outside this ownership. |
| Native continuity | [Android activity](../native/android/app/src/main/java/app/miloroute/MainActivity.java), [recovery engine](../native/android/app/src/main/java/app/miloroute/OriginMigration.java), [origin policy](../native/android/app/src/main/java/app/miloroute/OriginMigrationPolicy.java), [web recovery](../public/origin-migration.mjs): back up before importing supported historical data, preserve originals and refuse destination overwrites. |
| Simple source disclosure | [Entry screen](../public/index.html), [Trip styles](../public/trip-flow.css), [translations](../public/shell-i18n.mjs): expose source/metadata/privacy links through the existing collapsed Trip disclosure and keep one primary action. |
| Verification | [Mandatory gate manifest](../scripts/release-gate.json), [served just-in-time checks](../scripts/just-in-time-browser-check.mjs), the focused source/native/deployment regressions and this report: record actual tool versions, unchanged thresholds and scoped evidence. |

The remaining risks are the concrete account, operations, phone and UI/network gates in [the current checkpoint](PRODUCTION-COMPLETION-2026-11-03.md). This source-bound pass does not assign an overall product quality grade.
