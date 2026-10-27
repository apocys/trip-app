# Z Fold acceptance — 27 October 2026

**Status: scoped physical checks completed; overall phone acceptance remains open.** Ordinary signed beta5 is installed and left on Ready. Saved-trip refresh, a budget value/focus/IME-Back check and physical fold/unfold Maps continuity are observed. The four strict performance failures and broader keyboard/setup coverage remain open. The [sanitized receipt](assets/zfold-acceptance-2026-10-27/verification.json) records completed and open checks separately for the private profiling variant and ordinary signed beta5.

Acquisition began with a connected, unlocked Samsung Z Fold5 (SM-F946B), Android API 36, running beta4. Its compatible beta signing identity was retained for the updates. The updates use an in-place path without uninstall or data clear. The private QA timings do not directly measure the ordinary artifact. The ordinary update, retained saved-trip UI and scoped final checks are observed; broader keyboard/setup and clean-window acceptance remain open. No device serial, signing-key path, password, development hostname, precise GPS or private venue capture belongs in public evidence.

## Candidate and evidence boundaries

The intended runtime is revision `afaf824`: app `90d8832c`, motion `8b9a8a00`, shell `41dedbc3`. Both variants must use the same verified temporary HTTPS development service and provider configuration. This is development hosting, not production acceptance. The private beta5 QA update (version code `20261027`) was installed for profiling, then replaced by ordinary beta5; it is not currently installed. Its update used no uninstall or data clear. The ordinary signed **0.3.0-beta.5**, version code **20261028**, is now installed in place and verified **non-debuggable**. Its APK SHA-256 is `97e2d920c80ec1dbbed64943eee76a781353ea15496228a47eda8ddae2f8132b`. Installation succeeded without uninstall/data clear, and existing location/notification grants were retained. Broader keyboard/setup and clean-window acceptance remain open. The initial opened phone geometry is 1812×2176 pixels at density 420 and font scale 1.0; each genuinely observed posture needs its own geometry record.

- **Private profiling variant:** temporary debugging verified **17/17 loaded modules** and enabled input-event-to-frame measurement before this variant was replaced. Its quantitative results belong to this variant.
- **Ordinary signed beta5:** the final higher-code update must be non-debuggable. Its installation, retained value, UI, keyboard, navigation handoff and real fold behavior require a separate retest. Profiling observations do not become direct measurements of its non-debuggable WebView. Direct ordinary-build CDP inspection is unavailable; its signed artifact and service binding are separate evidence.

## Ordinary signed beta5 — installation observed

The retained saved-trip list, restored trip summary (**590 km / 6h22**) and Ready screen are captured locally on the ordinary build. Ready shows the existing manually selected motorway stop, a **31 October 10:40 planned arrival** and **0/2 reached**. This is observed saved-value/UI retention, not a newly verified live ETA or a completed trip. Private venue screenshots remain off Git.

The physical fold/unfold cycle and same-session Maps continuity are now observed within their scoped check; the budget/return check is complete below, while broader keyboard/setup coverage remains open. A new ordinary-build run now has system Location enabled and active receiving-app navigation observed, as recorded below. The ordinary build's scoped budget, return and hardware Maps-continuity checks are complete; the numeric profiling results below belong to the private QA variant and do not accept broader ordinary keyboard/setup coverage.

### Earlier Google Maps attempt — Location off, pin only

The ordinary build sent an external driving/navigation request for the selected next stop, and the installed Google Maps receiving activity received it. The destination binding was checked privately. The observed receiving screen contains a **pin only**, not a route or active navigation, so this establishes handoff receipt only.

At that earlier attempt, Android system Location was reported **off**. The combined provider prompt to activate Location and Google accuracy was declined; permission grants retained by the app are not evidence that the system location service is enabled. No phone GPS navigation, hardware fold or passive resume was accepted from that attempt. At that checkpoint, Location enablement and a genuine human fold were pending. The new controlled run below supersedes the current Location/navigation state, while preserving this earlier failed attempt. The raw handoff URI, host and coordinates stay private.

### New controlled Maps run — active navigation and scoped fold continuity

System Location is now **on**, enabled through the device Location setting only. Google accuracy was not activated and GPS mocking was not used. The earlier Maps activity was gone and is excluded from this run's identity/continuity evidence. One new actual app handoff was received for the selected next stop, and the ordinary build's captured receiving Maps screen showed **active navigation**, including the navigation time/close controls, turn instruction, car/roads and ETA.

That record establishes an active-navigation baseline; the folded observations below extend it, without proving physical driving or a complete round trip. The genuine human close, folded passive return and subsequent human unfold are now recorded below. Private coordinates, handoff URI/host and the receiving screenshots remain off Git. The earlier Location-off pin-only attempt and all four strict performance failures remain retained.

### Human OPENED → CLOSED → OPENED — scoped continuity observed

A genuine human close is now recorded: native base and committed posture are **CLOSED**, with the physical **904×2316** outer display at density **420** and no size/density override. Existing Maps guidance and ETA remain visible, and the same receiving session survives the transition.

The ordinary app was then brought forward on the folded phone. Its manual next stop, **31 October 10:40 planned arrival** and **0/2 Ready progress** remained visible with Maps PiP. A subsequent passive PiP expansion returned to the same existing navigation without another navigation intent. A manual Maps **Recentrer** action was used; automatic camera restoration is not established. Earlier automation gestures that stayed in Maps or tried PiP expansion before readiness are preserved but excluded from the successful return and are not diagnosed as app bugs.

The folded app capture also shows Android Maps PiP covering the bottom-right **Saved navigation/lower trip content**. The primary Navigate action remains visible. This is an observed usability follow-up, not proof that the product controls OS window placement or a full UX/AAA acceptance. No map-SDK recommendation follows from this observation alone.

The genuine human **unfold** is now recorded with native base and committed posture **OPENED**, physical **1812×2176** inner display and no override. The same existing Maps receiver survives the full **OPENED → CLOSED → OPENED** sequence without another navigation intent or restart. Active guidance, ETA and navigation-close controls remain present; independent review confirmed the unfolded image's car/route and hashes. This passes **scoped physical Maps continuity**, not overall phone acceptance. The final ordinary budget/return check is complete below; broader all-field/setup coverage remains open, and all four strict performance failures, manual recentering and PiP occlusion remain recorded.

### Ordinary budget, road refresh and final Ready — scoped checks complete

After the accepted unfold captures, the stationary Maps test was ended normally through **Fermer la navigation**. Return to ordinary Miloroute Ready retained the manual next stop and **0/2 reached**. The first return displayed **Unknown** arrival after the old `20:18:52` provider response had aged beyond its 15-minute lifetime; native controls retained the 31 October date and `450.50` budget.

The final ordinary-build budget check used an actual Gboard **5** tap to produce `450.505`, a visible Backspace correction to `450.50` with focus retained, then Android Back to dismiss the keyboard while retaining the value. This is a **budget value/focus/IME-Back pass only**: there is no direct ordinary-build latency measurement, all-field first/burst/resumed test or independently established questionnaire Back/Skip coverage. An earlier Ctrl+A/keyboard attempt and USB interruption remain preserved separately and are not diagnosed as an app bug.

An app-only **Trip → Show route → Choose stops → Review my trip → Ready** refresh then showed a new provider-response time, `2026-10-27T21:08:53.453Z`, with **590.4 km / 6h22**, start **08:30**, planned timing without traffic and Europe/Paris time zone. The planned **31 October 10:40** arrival returned and **0/2** progress persisted. Unknown cleared on this refresh without a departure-setting change, consistent with the expired road quote; the planned arrival is not a future live ETA or proof of uncached upstream retrieval.

Final binding at `2026-10-27T21:10:26.372Z` verified ordinary **0.3.0-beta.5 / 20261028**, the installed APK hash, non-debuggable status, matching frozen app/motion/shell identities and foreground Ready. The phone was genuinely **OPENED at 1812×2176**, without overrides, with Location on and the IME hidden. Its final Ready capture remains private. No stationary Maps navigation was left running.

The acquisition owner reports fresh hygiene checks across 587 files and both TypeScript 6 checks passing, with no product diff since `afaf824`. The earlier matching-source 47-suite automated gate is retained; it was not rerun for these documentation-only observations. Neither that gate nor the final Ready state erases the four private-QA strict failures below.

## Private QA observations collected — final acceptance pending

The opened phone has recorded these genuine Gboard observations on the private profiling variant:

| Field | Input events | Median | p95 | Maximum |
| --- | --- | --- | --- | --- |
| Departure | 26 | 8.6 ms | 16.8 ms | 27.5 ms |
| Destination | 25 | 9.1 ms | 19.0 ms | 23.1 ms |

All 51 events were recorded with zero observed Long Tasks, dropped events or extras. Departure includes a backspace correction; both runs include first, burst and resumed input. The **primary metric starts at the input-event timestamp**, including dispatch delay before the listener. Listener-to-frame observations remain separately labelled and must not be silently compared with this metric. These first captures do not record the field value at the animation frame; they establish a rendering opportunity, not measured text paint. Later acquisition may add that diagnostic check without changing the product.

The acquisition owner also reports actual app IGN selection and an HTTP 200 road response: **552.136 km / 21,716 seconds / 11,062 points**, with a **590.386 km / 22,917-second / 8,444-point** alternative. Native calendar and time-picker taps selected the 31 October QA date and 08:30. A later final aggregate check is recorded, but does not independently prove each Back/Skip path. At that private-QA checkpoint, complete-flow review, Back/Skip, clean fuel windows, hardware fold and Maps resume were pending. The later ordinary-build physical Maps cycle above is now observed; broader keyboard/setup and clean-window acceptance remain open. The final ordinary artifact's scoped budget/UI/refresh/Maps checks above are complete, while broader keyboard and setup coverage remain open. These private-QA statistics are not direct measurements of the ordinary non-debuggable build; its separate scoped checks above stand on their own receipts.

### Fuel observations — strict failures retained

Further opened-phone QA attempts have input-to-frame results below 100 ms, but several **fail the strict acquisition check because a main-thread Long Task occurred within the observation window, between sampled input frames**. They are not clean passes and are retained alongside the successful capacity attempt.

| Attempt | Inputs | Median / maximum | Observed Long Task | Raw result |
| --- | --- | --- | --- | --- |
| Starting level | 4 | 10.0 / 15.7 ms | 73 ms | **Fail** |
| Starting level, retry | 4 | 10.8 / 18.6 ms | 66 ms | **Fail** |
| Capacity, retry | 4 | 12.7 / 14.0 ms | None | Pass, preliminary QA only |
| Consumption, retry | 3 | 11.3 / 12.3 ms | 68 ms | **Fail** |
| Reserve, retry | 3 | 10.8 / 12.0 ms | 55 ms | **Fail** |

The initial level attempt's 73 ms main-thread task occurred during the pause and ended about 98.9 ms before the third input. The recorded Long Tasks do not overlap the sampled input-to-frame windows; their source remains unconfirmed. This timing context does not identify its cause or excuse the strict failure. A sub-100-ms input frame does not erase another recorded main-thread stall, prove paint or establish overall phone responsiveness. Across all current QA fields, **75 genuine inputs** remain below the 100 ms frame limit (27.5 ms maximum), including a six-input budget observation. The four strict failures above remain failures. The scoped ordinary-build checks above do not close these strict failures or establish broader all-field responsiveness.

## Required physical checks

| Check | Required evidence | Status |
| --- | --- | --- |
| Signed update and data retention | Ordinary beta5 installed in place, verified non-debuggable; grants and saved-trip UI retained | Scoped pass |
| Runtime parity | Private QA loaded bytes match 17/17 modules; ordinary direct CDP is unavailable and artifact/service binding is separate | Observed for private QA only |
| Current physical-phone IME input | Genuine observed taps on the phone's existing **Gboard** (`com.google.android.inputmethod.latin`), exact text/focus retention, first/burst/resumed input, unchanged **100 ms** limit; no emulator or programmatic-text substitution | Pending |
| Date/time, Back and Skip | Native date/time and final aggregate observed; individual Back/Skip coverage not independently established | Partial |
| Human fold/unfold | Genuine OPENED → CLOSED → OPENED observed without overrides; Maps-continuity scope only, not complete app keyboard/layout acceptance | Scoped pass |
| Existing Maps navigation resume | Same existing navigation retained through physical close/unfold, with folded passive return and no new navigation intent/restart | Scoped pass |
| Final ordinary beta5 retest | Exact final artifact bound to Ready; budget value/focus/IME-Back, retained-trip refresh and physical Maps cycle checked; broader all-field/setup coverage remains open | Scoped checks complete |

Keep the phone's existing Gboard IME unchanged. Record actual keyboard geometry in each posture rather than reusing emulator or previous-posture coordinates. ADB posture or window-size overrides do not prove a human hinge transition. Input-event-to-animation-frame describes a rendering opportunity, not physical screen paint or touch-to-photon latency. Raw acquisition remains in ignored local evidence; public screenshots must omit precise locations and private venues.

## Highest-priority phone investigation

Investigate whether an **unapplied fuel prompt schedules avoidable full-road autosaves**. This is a hypothesis candidate for unnecessary work, not a demonstrated cause of the 55–73 ms Long Tasks. Capture the scheduling/call-stack relationship before attributing or changing it. Preserve the failed windows and legitimate persistence/cancellation behavior; sub-100-ms frames alone do not close clean responsiveness acceptance.

## Remaining release gates

Overall phone acceptance remains pending despite the observed ordinary installation and retained UI. Authentic commercial tolls, attributed venue ratings, hotel prices and live EV data, production hosting/operations, iOS, broader lifecycle recovery and uncoached traveller acceptance remain open. The recorded local signed Android checks close only the specific device/build behaviors actually demonstrated.
