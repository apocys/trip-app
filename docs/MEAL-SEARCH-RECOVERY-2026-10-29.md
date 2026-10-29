# Meal-search recovery — 29 October 2026

**Later source checkpoint:** [Restaurant source restoration](MEAL-SOURCE-RESTORATION-2026-10-29.md) records an actual restaurant returned through the ordinary Android app using an explicitly selected monthly France catalogue. The failures below remain historical; they are not the final source status. Complete itinerary qualification and production readiness remain open.

**Recovery controls and a Google area-pin fallback are delivered; authentic meal-provider recovery remains open.** Seven frozen-baseline supplier attempts failed; two further public-web searches and the later native initial/Retry searches were also unavailable. No authentic restaurant shortlist or added meal is accepted. The earlier diagnostic/browser checkpoint left the phone untouched; the ordinary-native follow-up below supersedes that device status.

## Reproduction and provider evidence

Baseline `9664af3` reproduced Find stops showing an unrelated hotel/declaration correction after a meal-source outage. Actual app controls used a public-place origin, a street destination, 30 October 09:00, three vegetarian travellers, diesel and an explicit 8-hour daily driving limit, requesting meals only. The baseline is a Git archive checked against its Git blobs.

| Actual supplier attempts | Observed result |
| --- | --- |
| Seven frozen-baseline attempts | Two fast HTTP 502 responses and five existing 7-second timeouts; zero successful supplier/meal results. |
| First 502 | Headers after 172.3 ms; handled local API response after 399 ms. Reported Content-Length 534 was not measured body bytes; the non-success body was cancelled before parsing. |
| Lower 32 MiB declaration experiment | Also HTTP 502 after 173.227 ms. It did not establish an admission/RAM fix and was not adopted. |
| Two subsequent public-web searches | Meal source still unavailable. No successful shortlist. |
| Later native initial search and explicit Retry | Both unavailable; busy Retry returned to failure with Retry/Close enabled. |

The 502 issuer and interpreter-specific cause remain unproven. DNS/TLS/homepage reachability does not prove meal-query execution. A local API 200 is a handled domain envelope, not supplier success. Mirror/method/address-family experiments did not establish a fix; no supplier configuration, deadline, quota, input threshold or dependency change was accepted.

## Recovery and external fallback

- Release the owning submission's busy controls before best-effort disposal. Held/rejected cleanup cannot leave Retry/Close latched; guards protect newer submissions.
- **Retry search** revalidates current fields and admission rules. Meal-source outage takes priority over unrelated declarations, with no false hotel correction or silent removal of required meals.
- The recovery action opens **Google Maps at a coordinate-only route-area pin**. The actual receiving browser and later native Google Maps app showed the intended French area. This is an area handoff only: it adds no stop and supplies no venue ranking, dietary/access confirmation or reachable recommendation.

An initial category-plus-coordinate Google URL opened the wrong country and was rejected. Google's separate Nearby vegetarian results mixed France/Germany; they are not accepted recommendations. The final recovery link is coordinate-only. Older categorical external links in `public/meal-agenda-ui.mjs` require a separate locality audit.

## Ordinary native follow-up — limited functional proof

The user's available phone was upgraded in place to **ordinary 0.3.0-beta.7, code 20261032**, same beta signer and APK `674bd10cab4e126bc3e4b199aaffd66c7ebf0d2994b80f69d5fb6732a74adbdd`. `adb install -r` replaced beta5, which had shown service inaccessible. There was no uninstall/data clear or QA build; this release is non-debuggable, without fixture CA or instrumentation. [Sanitized native verification](assets/meal-search-recovery-2026-10-29/native-verification.json) records the exact scope.

In **native `app.miloroute`**, actual IGN place/street selections produced two OSRM road alternatives, 552.1 km/6h02. Test inputs were 30 October 09:00, three vegetarian adults, diesel and an explicit 8-hour daily limit. An earlier energy-only preparation displayed four fuel options; it is excluded from the two meal requests and does not certify price or suitability.

The initial native meal search and explicit Retry both returned unavailable. Retry visibly entered “Finding meal stops”, then returned with Retry/Close usable. **Native `com.google.android.apps.maps`** opened the exact derived area pin; Android Back returned to Miloroute. Close→Ready retained 15:02 planned arrival and the route, with no added meal/booking. A **new** test trip was saved and visually confirmed; My trip→Ready left Navigate enabled. This does not demonstrate recovery of old-origin saved records.

Old-origin storage was not cleared, but migration/reuse remains unverified. Google Maps reported **Location off**; permissions/settings were unchanged. No native typing metrics, GPS/driving, fold-unfold or full 47-suite acceptance was acquired. UIAutomator reported `checked=false` for visibly checked controls; those raw selection assertions were rejected in favour of screenshots and actual submitted results. TalkBack/state confirmation remains QA work, not a proven product-checkbox defect.

## Verification and preserved evidence

The final controller has **251/251 passing tests** and both typechecks pass. Current-byte served-browser checks pass **18 recovery groups and 22 source-preparation groups**, with no source-hash mismatches. The final typing matrix passes **15 groups, 20 field families and 162 samples: p95 13.9 ms, maximum 27.6 ms**, unchanged 100 ms limit and zero violations. It measures browser event-to-next-rAF rendering opportunities, not paint, emulator or phone latency; whole-scenario Long Tasks remain recorded.

The actual public-app failure could be closed, then **Review my trip** reached **Ready** with 552.1 km/6h02, 09:00 departure and 15:02 planned arrival. No meal was imported and no booking made. Rendered recovery/layout review reports **pass, score 92**, not an overall app grade. The final core run passes **3,287 Node tests, lint and isolated build/served parity** (`work/release-gates/core-nRl27I/release-verification.json`). Typechecks and the focused browsers were run separately on the same runtime bytes. No new full 47-suite release or comprehensive physical-phone acceptance is claimed; native functional scope is recorded above. The earlier 3,252-test run is retained as historical evidence.

The public-served parity receipt matches the final preparation controller, translations, service worker and shell. Shell SHA-256 is `c42882673ab7a0e06eedd9f9d7780c61c024cb9d2d26aad0831aa0699ccbbfcf`. The existing temporary service/tunnel is retained; changing static UI files does not establish durable hosting or repair the supplier.

Preserved evidence under `work/meal-recovery-20261029/` includes:

- `red/recovery-mapping.log`, `red/retirement.log`, `red/priority.log`, `red/priority-blocker.log`.
- `diagnostic/all-seven-attempts-summary.json` (SHA prefix `04861c3e`) and frozen-baseline provenance. Both reported 534-byte lengths remain distinguished from actual bytes read.
- `browser-recovery/meal-recovery-failure.json`: stopped after 13 passing groups on an invalid DOM expectation after results replaced inputs; corrected exact-request binding checks are retained. A separate `browser-recovery-final/meal-recovery-failure.json` stopped after 3 groups on strict floating-point string equality. Both failed receipts are preserved; neither is substituted for the accepted current run.
- `browser-recovery-coordinate-pin/meal-failure-recovery-report.json` (18 groups), `source-preparation-coordinate-pin/trip-source-preparation-report.json` (22 groups) and `input-coordinate-pin/input-latency-report.json` (SHA prefix `d16e9bf2`) are the current scoped receipts.
- `public-served-parity-coordinate-pin.json` (SHA prefix `a0e54667`); private actual Google/app captures are retained without publishing the route labels, coordinates, service origin or screenshots.

## Remaining gates, ordered

1. **P1 — authentic meal source:** obtain real app-driven meal results with a dedicated provider/service contract and retain the unavailable/retry proof. Process health or external Google browsing cannot close this gate.
2. **P1 — stable hosting:** always-on hostname, automated TLS and real address/meal probes; replace the temporary Mac/tunnel dependency.
3. **P1 — external-link locality:** audit legacy categorical links in `meal-agenda-ui.mjs`; retain exact-area binding and label the result as a handoff, never an inserted or recommended meal.
4. **P2 — relevant dining questions:** show only fields required by current meal/stay obligations, with clear missing vegetarian/venue facts.
5. **P2 — driving-limit explanation:** explain that a 6-hour daily cap makes a 6h02 road require an overnight under current rules. A user's explicit 8-hour choice removes that particular need; an outage must not be presented as a hotel declaration error or silently relax the cap.
6. **P2 — checkbox accessibility/QA:** confirm checked-state announcements with TalkBack and native accessibility inspection. The visual/UIAutomator mismatch alone does not prove a product defect.

Authentic meal success, a new full 47-suite release, broader physical-phone acceptance, data migration and durable production deployment remain open.
