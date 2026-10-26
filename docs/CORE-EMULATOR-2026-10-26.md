# Core trip flow and Android emulator verification — 26 October 2026

The default journey is now **From / To → Choose stops → Ready**. A useful road appears before optional setup. This delivery completes the scoped core-flow and input-performance work in a dedicated Android emulator; it does not accept production services or the installed physical-phone beta.

## Question, delete, simplify, accelerate, then verify

1. **Question the requirement:** a traveller needs a road and an obvious next action before supplying preferences. Exact confirmed locations, optional stops, editable preferences, saved value and external navigation remain useful requirements.
2. **Delete:** the first road no longer automatically opens the questionnaire. Removed duplicate input/change cascades and a duplicate daily-driving listener. Removed itinerary capture/freezing used only to decide a presentation button's state. Closed reviews, empty collectors and non-EV backup tools skip irrelevant validation.
3. **Simplify:** Choose stops follows the first road directly. Find stops requests timing only when needed; Trip details remains an optional text action. Ready begins with the next destination and navigation button. Stage changes reset the sheet scroll so the primary action remains visible after exploring other cards.
4. **Accelerate:** defer session serialization until a typing pause/idle opportunity, cancel obsolete pending saves, and preserve explicit lifecycle saves. Budget edits revoke only dependent work, synchronously. They clear an energy assessment without replacing its input fields. Screen refreshes share a frozen, detached road projection instead of repeatedly copying geometry.
5. **Verify:** exercise the production controllers, browser flows and actual Android WebView. Measure with a real provider road rather than substituting a manually researched itinerary.

## Technical boundaries

- `public/app.js` owns the simpler flow, field-specific refresh and deferred saves. `public/index.html` and `public/trip-flow.css` establish the Ready hierarchy.
- `public/locations.mjs` retains one frozen detached projection, keyed by its private result object and generation, selected route, historical state, points and normalized stops. Normal callers still receive mutable detached copies. Invalidation clears the memo. Private result data currently has no in-place writers; future changes must replace its object or advance the key. **Expiry, connectivity, source binding and geometry validation remain live; the memo caches data, never acceptance.**
- `public/itinerary-comparison-ui.mjs` uses a private validated projection for immediate presentation. Explicit capture/Keep/Compare/Apply retain detached immutable snapshots and full validation.
- Energy, fuel, charging, overnight, input-review and source-preparation controllers retain their active-request, selected-source, expiry and cancellation checks. Presentation-only early returns do not create provider authority.
- The raw budget input participates in local context identity. Malformed text such as `.` cannot alias an unlimited budget and leave an old energy request alive. The extra identity field is excluded from provider request schemas.
- No dependencies were added. French/English, optional onboarding/profile reuse and existing cost-uncertainty states remain supported.

## Exact candidate verification

The [sanitized receipt](assets/core-emulator-2026-10-26/verification.json) records source hashes and limitations. Runtime shell digest: `dbdea4d196118bd72670900bada917ad9dd4783e067f71557dad27887b4a551b`.

- **3,176 Node tests pass**, zero failures. This includes long-geometry copy counts, mutation isolation, same-ticket replacement, clock expiry/offline checks, late-request rejection, malformed budgets and unchanged energy input nodes.
- **62 browser groups pass**, zero browser exceptions or recorded source drift: JIT 12, guided trip 11, trip simplicity 11, guided profile 20, traveller profile 8. These suites use explicitly synthetic suppliers.
- Both TypeScript projects, source hygiene for 582 files, build, shell binding and whitespace checks pass. Native URL policy 67 checks, Android build rejection 17 checks and manifest 9 checks pass.
- An independent read-only review found no actionable defects in the final changed boundaries. This is a scoped engineering review, not an independent AAA/9-out-of-10 product certification.
- The 46-suite full release gate was not rerun. Existing production and uncoached-traveller acceptance gates remain open.

## Native resize repair

A broader emulator window exposed a native lifecycle gap: `smallestScreenSize` was not handled, so Android recreated the Activity/WebView and lost its unsaved page. The saved trip remained available. MainActivity now handles that configuration alongside orientation, screen size/layout, keyboard and font changes. Its existing configuration callback reapplies text size and insets. A new manifest regression failed before the repair and passes afterward.

The final core.3 APK retained the same JavaScript page witness, route, Ready stage, **unsaved €351.25 budget** and 0/1 progress at 1.3 system font scale and a 1200×1800-pixel window (686×923 CSS). Navigation stayed visible with a ≥44px target, and neither view overflowed horizontally. Original size and font settings were restored. This proves these emulator configurations only: physical hinge/fold behavior, density transitions and process death remain open.

## Actual app and emulator evidence

The disposable `miloroute_core_api35` AVD runs Android 15/API 35 ARM64. Its debug wrapper is `0.3.0-core.3`, version code `20261028` (a monotonic counter), with a locally trusted HTTPS origin reachable only from the emulator. It is not a production-signed or phone-ready APK. Parsed WebView module hashes match the current checkout and verified shell. No commercial accounts or paid provider requests were used.

The real app controls selected two precise public locations through IGN, then requested roads from the OSRM/FOSSGIS reference service. The selected road was **552.136 km / 21,716 seconds**, with **11,062** geometry points; the alternative was **590.386 km / 22,917 seconds**, with **8,444** points. The final core.3 response was fetched at `2026-10-26T20:38:46.982Z`. These are provider road estimates without traffic. Personal itinerary screenshots and raw responses stay in ignored local evidence rather than public documentation.

After a normal app restart, the saved trip opened, displayed its historical warning and rechecked its road. Optional timing appeared only after Find stops; closing it retained the road. Ready displayed navigation without scrolling. The assisted actual Google Maps handoff opened the installed receiving app and active navigation from a **simulated emulator position**. Google Maps calculated its own route and traffic estimate. Its differing distance/time is not substituted into Miloroute's source record. Returning to Miloroute retained the trip and **0/1 reached**; opening another map never declares arrival. After the additional emulator resize, the receiving Google Maps process needed a restart before its final cold launch showed active navigation (562 km / 5h52). Warm receiving-app resumption after that resize remains unaccepted; no workaround that restarts another app was added to Miloroute.

![Receiving Google Maps with simulated emulator GPS](assets/core-emulator-2026-10-26/google-maps-simulated.png)

*Actual receiving Google Maps navigation with simulated GPS at a public origin. This is not Miloroute navigation or physical driving.*

### Input measurement

A final six-character `350.50` budget edit used the actual WebView with both real road geometries loaded. Input-to-next-animation-frame delays were **305.1, 466.3, 379.9, 316.3, 250.2 and 232.7 ms**; median **310.7 ms**. The field retained focus and the exact value. No browser suites or full Node tests were running during this final measurement.

The original defect was reproduced as multi-second budget-input stalls. Intermediate profiles identified full road copies, unused closed-review validation and presentation-only itinerary freezing. The final software-GPU emulator is not a controlled comparison with the earlier hardware-GPU run, and these six observations are not a physical-phone latency guarantee. Further smoothness testing is needed; this report does not claim sub-100-ms input or universal responsiveness.

Local evidence is under ignored `work/core-finish-20261026/` and `work/qa-core-20261026/final-release-*`: source parity, provider/session receipt, typing samples, CPU profiles, keyboard/Ready/receiving-map screenshots, saved-trip and return checks. Credentials, private keys and personal route traces are not committed.

## Remaining work, ordered

1. **P0 — dependable beta/production delivery:** stable HTTPS hosting and a signed app bound to that service. The temporary phone origin identified in the October 18 report is not repaired by this local-emulator build.
2. **P0 — commercial provider acceptance:** authorized exact-venue Google stars/review counts/attribution, payable toll estimates, stay prices and live EV availability/tariffs. Keep missing values explicit. Public geocoding/roads and an external Maps launch do not close these gates.
3. **P1 — physical phone smoothness and usability:** verify the exact signed candidate on the Z Fold, software keyboard/composition, date controls, large OS text and both folded sizes. Run uncoached trips; measure cold and warm input percentiles, not a subjective quality score. Emulator budget latency still merits improvement before broad release.
4. **P1 — authentic multi-stop trips:** check 2–3-hour breaks, meal timing/diet suitability, starting energy, meaningful alternatives and multi-day stays with current providers. Recheck access, source deadlines, downstream timing and receiving-map stop order after changes.
5. **P1 — resumable value and semantics:** test long background periods/process death, saved-trip reopening and all supported preference fields. Retain the useful road when setup is skipped; do not carry a past fuel level forward as a current reading. Initial unconfirmed address typing can still show an overly alarming changed-location message; refine it separately.
6. **P2 — broader platform evidence:** iOS/MapKit/native map roadmap, Waze/Organic Maps receiving-device checks, warm Google Maps resumption after resizing, stronger low-memory and accessibility testing. Keep optional voice assistance after the manual flow meets usability targets.

These items refine the existing roadmap; historical issue IDs and prior release acceptance are unchanged.
