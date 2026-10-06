# Phone beta and Easy / Customize pilot

For the 6 October run, the Z Fold already has **0.3.0-beta.3 / 20261006** installed. Use [the phone A/B lab](https://portraits-wto-moved-worthy.trycloudflare.com/) in the phone browser for the comparison below. Its launcher and both arms returned HTTP 200 with TEST ONLY labels at delivery. The lab serves the current Easy/Customize product with controlled supplier responses; it is separate from the installed app and has no service worker. This is a usability comparison of two existing modes, not a live price, booking, traffic or navigation validation.

The installed beta origin is currently [the personal preview](https://casey-flexibility-conditions-hung.trycloudflare.com/#workspace). It uses actual public road/address sources; Google/toll supplier accounts remain unconfigured and motorway searches timed out in the assisted phone run. Its Sample trips experience hides Easy / Customize controls, so use the isolated lab for a fair two-mode comparison. Both HTTPS addresses are temporary and depend on the development Mac remaining online. No production service or store release is deployed. See [current implementation and device evidence](TRIP-SIMPLICITY-2026-10-06.md), rather than treating earlier beta release evidence as acceptance of this runtime.

## Before testing

Save any personal trip first. For the Android update, close all Miloroute app and browser windows, then reopen; this lets the existing service worker update naturally. Do not delete app data or private saved trips. Install the APK only from the release if the app is not already installed. No provider account or paid subscription is needed for the synthetic pilot.

Use the isolated browser lab for both arms. Keep the same phone, orientation, folded/unfolded state, browser, language, network and text size for a pair. Record these in the scorecard. Android checks and browser lab checks are separate: the lab does not test the native bridge. A USB connection is needed for an assisted device check, not ordinary browser testing. The assisted unfolded installed-beta run is recorded separately; no uncoached A/B participant results or physical folded passes have been recorded.

Close other lab tabs, return to the lab home, choose the same language and tap **Start A** or **Start B** for each arm. Start removes only Miloroute-prefixed local storage on this separate lab origin, then opens the selected mode. It preserves unrelated local keys and never touches the public beta or native app's stored trips. Record your score before starting the next arm. Both arms start with the same default petrol/party inputs, no reused saved profile, date/time preset and synthetic supplier responses. The generated first stop identities are checked equal across both arms and languages. Do not carry a trip, prior selection, learned profile or failed search from the first arm into the second. If equal starting conditions cannot be established, mark the pair invalid and report why.

## Comparison and fixed trip

| Arm | English label | French label | What is compared |
| --- | --- | --- | --- |
| A | Easy | Simple | Existing guided planning with its normal defaults and input review |
| B | Customize | Personnaliser | Existing detailed controls and manual planning |

The launcher selects the assigned mode and presets the raw addresses, departure date and time. It does not search or select the places for the participant. Start the clock after the preset is ready, then include address confirmation and every planning interaction. Record the actual mode used if the participant switches away from the assigned arm. Do not change product defaults solely to make one arm succeed. Do not coach the tester through a mode or suppress its warnings.

Use this same scenario for both arms:

| Input | Value |
| --- | --- |
| Origin | TEST ONLY — Place Bellecour, Lyon; select the matching location result |
| Destination | TEST ONLY — Allées provençales, Montélimar; select the matching location result |
| Departure | 7 October 2026 at 10:30, Europe/Paris |
| Party | 2 adults, 0 children, 1 room |
| Vehicle | Petrol; identical default inputs, without an applied saved profile in either arm |
| Driving limit | 6 hours per day |
| Extra requirements | None beyond the same defaults; leave energy assessment off in both arms |

The launcher's displayed date is authoritative: this fixture freezes the UTC calendar date plus two days when its server starts (currently 7 October). Write that actual date in every row; restart the lab before a later testing day if the preset is stale. Do not silently alter the date in one arm. Do not compare two different dates within one pair. The lab's route duration, geometry and venues are synthetic. A synthetic duration between these named endpoints does not describe the real Lyon–Montélimar drive. Restaurant phone numbers, links and places are fixtures: **do not call, book, pay or navigate to them**.

## Uncoached task card

Read only this task to the participant:

> Prepare the stated trip for two adults with a lunch stop, without energy assessment, using the assigned mode. Review the proposed trip and any stops. Decide whether you would keep it, save it if the app lets you, and find the saved trip again. Tell us which costs and stop details are still uncertain, and what you would check before actually travelling. If you cannot complete an action, tell us what you expected to happen.

The observer starts timing when the participant begins entering or reviewing trip inputs. Capture time to first usable proposal and total time to the end of the task. Stop after 15 minutes or if the participant chooses to stop; record a timeout or abandonment rather than silently extending the task. Application warnings, an honestly incomplete trip and a safe refusal can be correct behavior. Record whether the task itself was completed separately from whether the trip was fully priced or fit to travel.

After the primary task, ask the participant to find an alternative restaurant and, if the scenario offers one, a fuel stop, explain which option they would choose and why, and identify how to return to the trip. Record each as completed, blocked, unavailable in this scenario, or not attempted. An absent hotel or charging stop in the petrol case is not a completed hotel or EV test. Hotel, multi-night and EV journeys need their own later scenario.

Do not touch Call, booking, payment or external navigation actions for fixture venues. A participant may explain where they expect those actions, but discovering a button does not verify the external action.

## Order and observation

Use A → B for odd-numbered participants and B → A for even-numbered participants. Reset the lab between arms and take a short break. Ask for ratings after each arm before discussing the other one. Keep assistance to neutral prompts such as “What would you do next?”; record every prompt. If an observer demonstrates an action, record the affected task as assisted, not an independent success.

For one tester on one phone, alternate order over separate sessions; the second attempt still benefits from learning. This is a directional pilot, not a statistically powered A/B experiment. Do not select a winner solely from one faster second attempt. For several testers, compare completion without help, mistakes and cost comprehension first, then timing and preference; report sample size, order and invalid pairs.

Use the [blank scorecard](assets/phone-beta-ab-scorecard.csv), one row per task and arm. Record outcomes only after observing them; blank rows are not passes.

| Measure | How to record |
| --- | --- |
| Completion | Independent, assisted, blocked, unavailable, abandoned or not attempted |
| Timing | Seconds to first proposal and task completion; mark network delays separately |
| Errors | Count mis-selections, invalid entries, lost place/state and failed actions; describe observable behavior |
| Assistance | Number and content of neutral prompts; any demonstrated action |
| Clarity | 1–5: 1 very unclear, 5 very clear |
| Confidence | 1–5: confidence in what the app is showing, not confidence that sample prices are real |
| Incomplete-cost comprehension | Whether the participant identifies the known subtotal, missing/unconfirmed costs and need to recheck; retain their short explanation |
| Preference | After both arms, preferred mode and one concrete reason; separate from functional correctness |

Do not record names, contact details, raw GPS coordinates, private trips or full notification screens. Use anonymous participant IDs. Crop screenshots to Miloroute and redact personal details. Costs comprehension is a required observation: a fast completion with an incorrect belief that all costs are final is not a good outcome.

## Separate Android and map smoke checks

These checks use the installed APK and public beta, not the controlled lab. Do them while stationary. They do not require driving, booking or calling a venue. Record each check separately from the A/B score.

1. Open Miloroute, save a sample trip, leave the app and reopen. Confirm the expected trip remains visible. Record displayed app/runtime version where available; do not infer an update solely from a refreshed screen.
2. With system Location on, deliberately choose My location and grant permission if prompted. Check that the UI reports a location or an honest failure and allows correction. Do not publish coordinates. A successful foreground reading does not prove background tracking or exact accuracy.
3. Schedule a short break reminder, wait for its own Miloroute notification and tap it. Record scheduled time, actual delivery and whether Miloroute opens. Test denial and cancellation separately when practical; do not label cold-process delivery accepted unless that exact case was observed.
4. External handoff needs an actual qualified road. With providers disabled, the beta may be unable to create one: record this as unavailable, and do not fabricate a route or use lab venue navigation. When a qualified real route is available, choose a real public landmark separately from fixture venues, for example Place Bellecour to Allées provençales. Open the chosen installed map app, remain in preview and verify the destination and any requested stop order. Cancel before starting guidance. Record Google Maps, Waze or Organic Maps individually; a URL opening is not proof that every waypoint was retained.
5. Check portrait typing, keyboard dismissal, folded and unfolded layouts, back navigation and return from the receiving map app. Record clipped buttons, obscured fields, accidental taps or lost trip state with exact steps.

The previous signed Z Fold GPS/reminder observation covered an older web runtime. Current beta2 physical GPS, keyboard, receiving-map waypoint fidelity, cold-process reminder behavior and iOS are **not tested in this pilot until observed and recorded**. Organic Maps support is basic handoff; live traffic and native turn-by-turn navigation belong to receiving apps.

## Evidence and decisions

New lab acceptance: six served browser groups cover A/B EN390/FR320, identical stop identities, explicit address confirmation, three alternatives, reviewed Apply/Save, lab-only reset preserving unrelated storage, no service worker/GPS, product module parity and blocked fixture Call/navigation links. This is automated browser evidence, not a physical or traveller pass. [Lab receipt](assets/phone-beta-ab-lab-verification.json), [public HTTPS flow](assets/phone-beta-ab-public-verification.json), [scope and frozen files](assets/phone-beta-ab-readiness.json). The public flow confirms actual same-origin address search, three alternatives, reviewed Apply/Save and fresh B reset on the published tunnel.

Existing controlled qualification remains separate: 3,012 Node tests and 564 browser groups across 43 mandatory suites passed for the accepted source. Those checks do not establish traveller usability, physical phone behavior or real supplier coverage. Preserve failures and distinguish an observed pass, an inference and a test that was not run.

Prioritize findings in this order: misunderstood incomplete costs or unsafe departure assumptions; inability to plan/save/recover; incorrect place or stop selection; hidden primary actions or keyboard obstruction; unnecessary steps and confusing labels; polish. Attach the failing task, arm, device state, expected/actual behavior and minimal reproduction. Add confirmed issues to the ranked roadmap without turning untested scenarios into defects.

For beta continuation, accept only the tested scope: both arms complete the shared task under equal conditions, remaining uncertainty is understood, and no observed critical blocker remains. Live payable prices, real booking, traffic, EV availability, owned hosting and the full signed-device matrix stay separate open gates. Keep a clearly labelled blocker if any of these steps cannot be verified.

## Reopening the local lab

From the repository, run `PHONE_LAB_PORT=4292 node scripts/phone-beta-lab.mjs` with the existing Node 22 runtime, then `cloudflared tunnel --protocol http2 --url http://127.0.0.1:4292 --no-autoupdate`. Publish the newly issued URL in this protocol when restarting. Keep the canonical beta tunnel and port 4291 untouched: its APK is compiled for that separate origin. The lab listens only on loopback, denies outbound server fetches, forwards only to its own synthetic fixture, and blocks install/offline-shell endpoints. It is a temporary browser test tool, not a deployment target.

This preparation also reran all 3,012 Node tests successfully with `--test-concurrency=1`, both typecheck projects and source hygiene across 540 files. The unchanged default-scheduling run first failed the known conservative restaurant-budget timing case (21 admitted versus38 expected); its failure log is preserved in the test pack. No deadline, cap, test or assertion was changed. The original43-suite full release qualification remains the prior accepted product receipt, not a new full-suite claim for this separate test tool.

GitHub main advanced during publication with Hermes commit `10c4f1e` (network-isolation QA runner). It was merged without replacing either frozen beta runtime. Its four portable tests pass; merged source hygiene covers 544 files and both typechecks pass. Package changes add only two QA commands, with no dependency or runtime change. Its Linux namespace platform suite is not run on this macOS host. The 670-path product qualification describes the frozen accepted product; current main also contains these independently checked QA additions.
