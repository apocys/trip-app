# Meals along a multi-day trip

Miloroute now searches up to **six unmet dated road-meal windows**, replacing the previous two-window limit. Lunch and dinner are placed from the actual road geometry and dated driving schedule after selected hotels and charging stops. Overnight hotel dwell does not create road restaurant obligations. Packed or skipped meals issue no searches, and an existing meal fulfills only its exact declared date, clock zone and preference window.

The six-window collector is used by manual source preparation, retained-stay Easy drafts, new hotel alternatives, fuel planning and charging timing retries. All reported source choices remain available for manual review. Easy uses its existing declared shortlist, prepares detached final roads, verifies every required meal against the final timetable, and requires location/opening review before Apply. Phone numbers and source/review links remain available when reported; a missing number, rating, menu, entrance, opening hour or food price is not invented.

## Bounds and cost controls

| Path | Dated windows per composition | Total meal corridors | Maximum sampled-area calls | Existing road cap |
| --- | ---: | ---: | ---: | ---: |
| Source preparation | 6 | 6 | 18 | No new road |
| Basic new hotels | 6 | 18 | 54 | 6 |
| Fresh fuel | 6 | 18 | 54 | 9 |
| Fresh EV, including two sessions | 6 | 42 | 126 | 15 |

These are **application ceilings**, not guaranteed provider allowance, availability or free usage. EV's maximum covers a baseline and two charging branches, each with up to three timing checks. Charging forecast/session caps remain six in single-session mode and nine in two-session mode. Short trips still search only their actual uncovered windows.

The existing restaurant provider remains capped at 40 requests and 5,000,000 reserved response bytes per process/day; reserving 131,072 bytes before dispatch can make the byte allowance bind first. The lane is shared across users and stages. Exact unexpired area cache reuse preserves the original observation clock; a changed area cannot borrow it. Larger searches may exhaust this allowance and fail honestly. Production needs an approved configured source and persistent deployment-wide quotas; the process-local guard does not certify hosted cost control. No quota was raised or paid provider activated for this extension.

All generation paths retain the eight-stop capacity. Two stays plus six restaurant pauses use all eight slots; adding energy stops requires fewer new meals, fulfilled existing meals, or packed/skip preferences. Long driving days may need additional qualified rest pauses beyond meals; a full eight-stop basic plan does not prove range or driving-rule feasibility. A seventh uncovered window, unknown timetable, unsupported source or capacity violation cannot be hidden by truncating the trip. Hotel and fresh-energy composers check complete coverage and capacity before restaurant requests on each prepared road; retained/basic generation also rejects a draft that exceeds capacity. Manual source discovery may return its first six observations with excess windows explicitly unsearched and the batch marked incomplete.

## Authority and mobile behavior

Shared constants keep collector, composers, result metadata and EN/FR allowance labels consistent. Restaurant corridors remain sequential with two seconds after completion; route requests retain their existing shared pacing. Every encountered road/source deadline still binds the whole detached batch, including discarded charging attempts. Cancellation, offline, raw input changes, exhausted quotas and original source expiry revoke pending authority.

The private assessment and ordinary controller remain responsible for Apply. Dated restaurant purposes, complete stop order, hotel selectors, original reservations and energy declarations survive atomic Apply. Saved historical drafts retain addresses and points without private quote/session tickets. Navigation exports preserve every stop in road order; launching receiving apps and physical GPS remain separate device acceptance.

## Verification

The final v115 build passes **1,920 Node tests and 119 served browser groups**, typecheck and source hygiene. Browser checks measured 1,960 touch targets against the 44-pixel minimum, including EN/FR narrow screens, three-day joint drafts and four dated meals around a confirmed hotel. Apply, saving, map rendering and ordered navigation exports preserve those stops. The basic six-meal/two-stay case fills eight slots; the separately qualified joint case includes three meals and two stays. Current verification is recorded in [the release evidence](assets/multi-day-meals-release-verification.json), with [three-day navigation](assets/multi-day-meals-three-days-navigation.png) and [four-date narrow-screen results](assets/multi-day-meals-four-dates-en-320.png). Tests use synthetic supplier responses through the actual private registries and served application; they do not establish genuine hotel inventory, charging availability or bookable prices. Genuine RED cases demonstrate the previous two-window or six-corridor restriction, followed by full dated coverage. Actual restaurant request/byte quota tests confirm no upstream dispatch beyond the guard and no applicable complete draft from an incomplete batch.

The prior [two-session EV evidence](SEQUENTIAL-EV-DRAFTS.md) remains separate. Full trip price optimization, arrival tariff and fee completeness, approved live providers/visual rights, hosted operations, signed Android/iOS acceptance, inner-screen fold behavior and receiving-app waypoint validation remain open. No production service was deployed.
