# Core trip flow and Android emulator verification — 26 October 2026

The default journey is now **From / To → Choose stops → Ready**. A useful road appears before optional setup. This delivery completes the scoped core-flow and input-performance work in a dedicated Android emulator; it does not accept production services or the installed physical-phone beta.

## 27 October frame-outlier follow-up

**The strict automated gate and the fresh scoped native checks pass on the same frozen candidate. Manual release gates remain open.**

The current candidate adds one narrow motion guard: when Milo is already idle, another idle request returns without rewriting the same image source or character data attributes. First mounting, cancellation of active animation and transitions into other gestures keep their existing behavior. No dependency was added. The app hash remains `90d8832c`; motion is `8b9a8a00` and the new shell is `41dedbc3`.

A regression first failed on repeated idle work, then passed after the guard: it identified 12 duplicate bounding-box reads, repeated same-image assignments and 24 redundant data-attribute writes. The focused 31 checks, lint across 587 files and both typechecks pass; a scoped independent code review found no actionable issue.

The baseline CDP trace showed repeated idle-image painting during typing. It did **not** reproduce the earlier 106.4 ms event (its maximum was 32.4 ms), so it does not prove that idle image work caused that outlier. The original failure and unchanged-source retry remain preserved in the [earlier receipt](assets/input-resume-2026-10-27/verification.json). This repair removes evidenced unnecessary work; the cause of that individual historical frame remains unconfirmed.

Post-change trace comparison now records Milo image paints decreasing **5 → 0** in the observed input/rAF windows, and the seven reset-listener calls total **0.435 → 0.041 ms**. Neither trace reproduced 106.4 ms; these measurements confirm the removed work rather than its responsibility for that historical delay. Three separate normal serial matrices pass: **27.7 / 33.8 / 28.8 ms** maxima across **486 inputs**, zero violations and stable source hashes. They are not a compound full-release receipt.

The single strict terminal run now **passes all 47/47 suites and 605 browser groups**, with **3,231/3,231 Node tests** and zero failures, skips or cancellations. Lint, both typechecks, build, source/served parity and source freeze pass. Its final input matrix passes all 9 groups / 20 field families / 162 observations: **35.7 ms maximum**, dense-budget maximum **10.2 ms**, ordinary-budget maximum **14.2 ms**, with no errors or violations. The 100 ms limit and 180/300-second reading waits were unchanged. This is one complete clean gate, rather than a composite of failed and passing runs. Fresh native acceptance now passes on the new shell, with **17/17 loaded module hashes matching**. The final run used 12 genuine Gboard key taps with the normal map and keyboard visible: **18.35 ms median / 38.2 ms p95 and maximum**, zero observed Long Tasks, exact `450.50` value and retained focus. These are input-event-to-animation-frame observations, not physical paint or touch-to-photon measurements. The faster first attempt is preserved separately and excluded from these final numbers.

The actual app recovered the saved public trip, submitted a road recheck with an **HTTP 200** response and recorded source time `2026-10-27T18:01:14.363Z`: **590.413 km / 22,947 seconds / 8,477 points**. This proves an app API response and provider-reference source; its timestamp alone does not prove an uncached upstream request. Diesel setup uses 20 L starting fuel, 55 L tank, 6 L/100 km and 5 L reserve, displaying an approximate **250 km** range. Trip, Choose stops and Ready are captured, with the manually selected motorway waypoint next and **0/2 reached**. The QA departure is 31 October. This is saved-trip recovery and recheck, not fresh native autocomplete from an empty trip or acceptance of cold-process unsaved-draft restoration.

Google Maps then retained the same process/activity/task through **720×1600/font 1.0 → 1200×1800/font 1.3 → 720×1600/font 1.0**. Only the initial handoff sent a navigation intent; both later returns passively expanded existing Android PiP on their first attempt, with no resent intent or receiver restart. The app's native activity, once-created page witness, unsaved budget and 0/2 progress persisted. All three receiving-map screenshots visibly show roads, blue navigation arrow, cyan route, turn and ETA. The handoff matches the selected next stop. GPS is simulated/inherited, and Google supplies its own current road/ETA; this is not physical driving or proof of identical Google/OSRM roads.

An independent reviewer checked the final acquisition, seven receipt digests, all eight required raw screenshots and both supplementary app/PiP captures, including native foreground/task evidence. The new [frame-outlier receipt](assets/frame-outlier-2026-10-27/verification.json) records the clean full gate and these exact-source native outcomes. Earlier native figures below belong to shell `67f4e3dd` and remain historical. Personal captures and coordinates stay local.

Physical-phone/lifecycle, authentic commercial-provider, hosted operations and uncoached-traveller gates remain open. The manually selected stop does not establish automatic ranking, Google stars, dietary suitability, tolls, stay prices or live EV availability. This remains a local debug emulator candidate. The two P2 form-scroll/Edit-trip issues remain unchanged.

## 27 October follow-up — input and warm navigation acceptance

**Earlier 27 October candidate record:** the following section preserves shell `67f4e3dd` evidence. It does not establish acceptance of the new motion guard or shell above.

The 233–466 ms budget figures below remain the historical 26 October result. They did **not** meet the requested instant-typing target. The follow-up separates immediate authority revocation and request cancellation from queued presentation, cancels obsolete display work, and initializes empty advanced tools on demand. Cached projected map geometry and coalesced fitting avoid repeated large-road work. Verification also repaired route-summary units, Search-button pointer/blur handling and stale source checks. The exact final-source typing, repeated warm Maps handoff and passive PiP-resume checks below now pass in the emulator. The broader automated release gate remains open after one desktop timing outlier.

### Measured typing

The **unchanged final-source desktop retry** passes **9/9 groups across 20 field families and 162 observations**, with a **31.5 ms maximum**, no browser errors or latency violations. It exercises a 20,000-point road and an ordinary road, first characters, bursts and resumed typing, address edits, timing, vehicle, starting inventory, budget, profile and stop timing. Suppliers are synthetic; native date/time fills measure controller work rather than OS picker keystrokes. App `90d8832c` and shell `67f4e3dd` match the measured native candidate.

The preceding full-gate run on the **same source** recorded a **106.4 ms dense-budget burst observation**, exceeding its 100 ms limit. The cause is unconfirmed. No overlapping ≥50 ms Long Task was identified; that does not rule out shorter tasks, scheduling or graphics delays. The bounded retry does not erase this result or turn the full gate into a pass. Both report hashes are retained in the sanitized receipt.

The exclusive Android API 35 app run at `2026-10-27T15:59:28.666Z` used **12 genuine Gboard key taps**, a visible map, keyboard and 8,477-point live-provider road, after browser suites closed. The exact candidate is app `90d8832c`, shell `67f4e3dd`; all 16 checked loaded modules match the source. Its observations were:

| Input-to-next-frame metric | Result |
| --- | --- |
| Median | **8.2 ms** |
| p95 / maximum | **15.8 ms** |
| Maximum following-frame observation | **31.9 ms** |
| Samples | 5.3, 4.8, 2.9, 15.2, 12.3, 10.6, 3.4, 11.9, 1.9, 11.6, 5.7, 15.8 ms |
| Long tasks during the run | **0** |

First, burst and resumed typing included 900/750/950 ms pauses. Trusted input, focus and the exact final `450.50` value were retained. This is event-to-animation-frame timing, not measured physical paint or a physical-phone guarantee. This passes the requested sub-100-ms event-to-frame target for the measured emulator run. An independent file-based review recomputed the statistics, checked source parity and screenshot hashes, and accepted the evidence within this scope; it did not independently operate the emulator. Native timing covers this budget field, while the separate desktop matrix covers the wider field set.

### Actual trip and warm Google Maps

Native Save → Saved → Open also passed on this exact candidate. The reopened trip retained addresses, budget, party, diet, vehicle and the waypoint, and clearly marked its road as historical until a real-provider recheck succeeded. Starting fuel was deliberately cleared and reconfirmed through the app's questions; a previous departure's inventory is not silently reused. The final range inputs were 20 L fuel, 55 L tank, 6 L/100 km consumption and 5 L reserve.

The app selected real IGN locations and obtained an OSRM road. Optional setup retained three vegetarian travellers, diesel and declared departure fuel/capacity/consumption/reserve; the displayed approximate range was 250 km. Actual motorway discovery returned an explicit unavailable response twice, with no candidates. A public service-area waypoint was therefore selected manually through the app's IGN search, followed by a fresh two-leg OSRM road: **590.413 km / 22,947 seconds / 8,477 points**. The break's planned arrival was after about 2h10. This demonstrates manual trip construction and a truthful upstream failure; it does **not** prove the best-rated or vegetarian-suitable stop, live meal availability or commercial prices.

The final recorded native Maps candidate (`90d8832c`, shell `67f4e3dd`) has matching hashes for all 16 checked loaded modules. Independent review accepted repeated **warm handoff to the same Google Maps process, activity and task** after resize and restoration, without force-stopping the receiver. Each of these launches tapped Miloroute's navigation action again, sending a fresh navigation intent; this sequence does not establish passive Recents/PiP resumption. A continuous sequence included baseline 720×1600/font 1.0, 1200×1800/font 1.3, restoration, and a settled repeat of both sizes. Miloroute retained its page witness, unsaved `450.50` budget, Ready stage and **0/2 reached** throughout.

Accepted baseline and settled resized/restored captures all show 3D roads, the purple route, blue current position, maneuver and ETA. The blue navigation triangle is claimed only for the baseline frame, where it is visible. Eight simulated GPS fixes followed about **149 metres of the app's real OSRM geometry**. This is QA simulation, not physical driving or proof that Google's road/ETA equals OSRM's. Google recalculated its own road during simulation. Settled captures followed confirmation and a 20-second wait; an earlier transient blank maneuver banner during rerouting remains preserved and is excluded from acceptance. This accepts repeated warm handoff within the recorded emulator scope. The stricter passive check below is separate; instant Google rendering and general phone acceptance are not established.

**Passive resume after resizing also passes.** A separate independently reviewed sequence launched navigation **once**, then resumed the existing Google Maps navigation by expanding Android PiP after 720×1600/font 1.0 → 1200×1800/font 1.3 → 720×1600/font 1.0. It sent no further Maps navigation intent, restarted no receiver and removed no task. Google Maps retained PID `7757`, activity `814157c` and task `40`; Miloroute retained its native activity, once-created page witness, unsaved budget and 0/2 progress. All three accepted screenshots show 3D roads, purple route, the blue navigation triangle, maneuver and Google's distance/ETA. This is passive PiP expansion, not acceptance of every Recents or lifecycle permutation.

This later sequence inherited static simulated GPS and used settling waits. Expired trip timing displayed **Unknown** rather than preserving a stale planned arrival. An initial automation PiP double-tap enlarged the small window instead of expanding it; fresh control coordinates and the correct menu interval repaired the test driver while retaining the same receiving process. That failure is preserved. After proof, navigation was exited normally and the app rechecked its road with the real provider; the final 590.413 km / 22,947-second road and approximate 250 km range remain available. This cleanup does not replace the measured typing or navigation receipts.

### Acceptance still open

The exclusive Android IME, repeated warm handoff and passive PiP-resume runs above are accepted for their exact recorded source bytes. Full-trip proof covers app setup, a real road, manual waypoint, Ready, Save/Open/recheck and external navigation; automatic motorway discovery and commercial suitability remain unaccepted.

**The full automated release gate did not pass:** it completed **46/47 mandatory suites and 596 browser groups**, with **3,230/3,230 Node tests**, lint, both typechecks, build and served-source parity passing. Its final input matrix failed on the 106.4 ms observation. The unchanged 9-group retry then passed at ≤31.5 ms; these separate runs are **not** a composite clean 47-suite result. Investigating this outlier and proving stable repeatability remain P1 work. The sanitized [follow-up receipt](assets/input-resume-2026-10-27/verification.json) records the failed full gate, passing bounded retry, final source hashes and native acceptance separately. Personal itinerary screenshots stay in ignored local evidence.

The new Android run uses host graphics; the historical run used software graphics. These are not a controlled code-only before/after comparison. A bare-input diagnostic isolated a software-backend frame-delay component; a bare-input result is not app acceptance. No active host RAM pressure was established. Stable hosting, a production-signed physical-phone build, commercial providers and uncoached travellers remain separate gates.

The following sections preserve the **26 October historical delivery record**. The 27 October follow-up above supersedes its emulator typing and warm/passive-resume status; physical-phone, commercial-provider and hosting gates remain open.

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

## Remaining work, ordered — historical 26 October assessment

The list below is preserved as the 26 October assessment. The 27 October emulator typing, repeated warm-handoff and passive PiP-resume checks above now pass within their recorded scope; broader phone and service acceptance remains open.

1. **P0 — dependable beta/production delivery:** stable HTTPS hosting and a signed app bound to that service. The temporary phone origin identified in the October 18 report is not repaired by this local-emulator build.
2. **P0 — commercial provider acceptance:** authorized exact-venue Google stars/review counts/attribution, payable toll estimates, stay prices and live EV availability/tariffs. Keep missing values explicit. Public geocoding/roads and an external Maps launch do not close these gates.
3. **P1 — physical phone smoothness and usability:** verify the exact signed candidate on the Z Fold, software keyboard/composition, date controls, large OS text and both folded sizes. Run uncoached trips; measure cold and warm input percentiles, not a subjective quality score. Emulator budget latency still merits improvement before broad release.
4. **P1 — authentic multi-stop trips:** check 2–3-hour breaks, meal timing/diet suitability, starting energy, meaningful alternatives and multi-day stays with current providers. Recheck access, source deadlines, downstream timing and receiving-map stop order after changes.
5. **P1 — resumable value and semantics:** test long background periods/process death, saved-trip reopening and all supported preference fields. Retain the useful road when setup is skipped; do not carry a past fuel level forward as a current reading. Initial unconfirmed address typing can still show an overly alarming changed-location message; refine it separately.
6. **P2 — broader platform evidence:** iOS/MapKit/native map roadmap, Waze/Organic Maps receiving-device checks, warm Google Maps resumption after resizing, stronger low-memory and accessibility testing. Keep optional voice assistance after the manual flow meets usability targets.

## Observed usability follow-ups — 27 October

- **P1 — input timing stability: scoped acceptance completed.** See the [current frame-outlier follow-up](#27-october-frame-outlier-follow-up) for the three serial runs, clean strict 47-suite gate and fresh native checks. The historical 106.4 ms cause remains unconfirmed; the original failed receipt and unchanged-source retry remain preserved. This closes the recorded performance acceptance scope, not physical-phone or general lifecycle acceptance.
- **P2 — returning to Trip should expose From/To:** after Customize preference editing, the journey form can retain a scroll position around 665px, leaving the address fields above the viewport. Resetting only the trip-sheet scroll does not reset that form. Acceptance: return to Easy → Trip from every optional panel at narrow width and with the keyboard, with From/To and the next action visible without manual scrolling.
- **P2 — Edit trip while discovery is open:** an expanded motorway/restaurant discovery panel can keep the search form hidden. Closing its disclosure restores the form. Acceptance: Edit trip consistently reveals one active address surface and restores useful focus, without requiring the traveller to discover an unrelated close action.

These are observed open follow-ups, not AAA or uncoached-usability acceptance. They do not change the stable ranked-register IDs.

These items refine the existing roadmap; historical issue IDs and prior release acceptance are unchanged.
