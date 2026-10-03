# Fresh charging alternatives in Easy trips

[Sequential Easy EV drafts](SEQUENTIAL-EV-DRAFTS.md) add an explicit up-to-two charging-stop choice. Both whole sessions use exact final-road arrival battery and time, with the first selected private session replayed before the second. The default remains one session; global station/order/target search, complete payable costs, authentic suppliers, signed devices and hosting remain open.

**Include charging alternatives / Inclure des alternatives de recharge** adds a no-charge baseline and up to two new charging choices to a reviewed EV trip. The existing source sheet asks for a human vehicle model, target battery, connector, minimum power, charging setup time, separate rest and explicit payment/compatibility declarations. A price request starts only when the traveller generates drafts. Hotel and meal alternatives remain reviewable before a separate exact Apply action.

The default supports **one first charging session per alternative**; the explicit **Up to 2** choice produces a baseline, one single-station alternative and a two-station alternative. It does not guarantee a complete trip, available plug, future tariff, payable total or global cheapest route. Driving stays with external navigation apps.

## Generation and exact source authority

1. Preserve original precise stops, vehicle/timetable, meals, stays, expenses and source deadlines. Fresh charging requires joint EV checks with comparable inventory, no existing selected/required energy purchases and deliberate meal-search consent.
2. Retain at most two stable, compatible stations from the prepared corridor. A discovery record is not a priced session. Pair the bounded station shortlist with the existing hotel shortlist; this is not an exhaustive station × hotel search.
3. Insert an unpriced charging break into an actual provider road. Keep setup activity separate from rest and preserve original stops. Recompute dated meal locations on that candidate road.
4. Ask the private forecast for exact arrival Wh/SOC and dated local charging clock on the complete resulting road. The second session explicitly replays the first selected private session before forecasting its own arrival. Earlier meal detours, rest, stays, waiting and setup time participate. The selected charging purchase is removed from the detached forecast prefix; no earlier purchase is silently discarded.
5. Request qualified direct-payment whole-session estimates for that exact original station, vehicle, SOC, target, connector and modeled minute. Keep a private source ticket, exact Wh quantity and duration; preserve explicit zero versus unknown extra fees. No membership is purchased or assumed.
6. Charging duration can move later meals. Rebuild from the saved branch, rediscover only generated meals, reroute and requote until the road, meals, forecast inputs and modeled duration agree. The maximum is three checks per charging branch. Never publish an unresolved branch.
7. Assess retained alternatives privately. Different meal obligations have separate comparison groups with their own Apply authority. Keep the genuine no-charge alternative even if a new charging branch is infeasible or unstable. Original deadline minima also include discarded observations; retries cannot extend freshness.

Opaque pool/branch ownership binds the generated source to its original input. Final published plans use the existing canonical capture and exact controller recapture; internal convergence metadata cannot become Apply authority. Closing, changed input, offline state or expiry cancels work and rejects late replies.

## Bounded requests and presentation

At most **15 road requests, 14 meal corridor requests, six private arrival forecasts and six whole-session requests in the default mode, or nine of each with **Up to 2**** are allowed for a generation. Each existing meal corridor supports at most three nearby feeds. Road and meal pacing is shared with the hotel/meal composers. These are application ceilings, not a promise of free provider usage; operator quotas remain mandatory.

Cards show human addresses, reported source/contact/review actions and compact modeled kWh/minutes with direct-payment disclosure. Existing exact-identity Google details remain optional and account-disabled. No raw station/model IDs, coordinates or private tokens appear as traveller copy. The vehicle catalog remains usable while editing setup, rest, target or fees; host-trip changes, closing and expiry still invalidate it.

Apply restores only the exact assessed candidate, including charging activity, separate rest, ordered meals/stays and precise map pins. Save keeps ordinary addresses and declarations without private session tickets. Google Maps multipart links and Organic Maps ordered legs retain all reviewed stops. Browser acceptance checks URLs; it does not prove a receiving map app or physical driving.

## Limits before production

The station shortlist is bounded and direction/access/entrances remain unverified. One branch has one generated session; multiple sessions, variable station orders, global overnight combinations and full payable cash remain work. Unknown fees, unpriced meals/tolls or incomparable arrival energy cannot yield a complete-cost recommendation. A no-charge baseline may itself fail range or driving checks.

Exact unsupported SOC remains unknown rather than being rounded into a different purchase. Charge-model capacity/loss calibration, actual timezone, future tariff applicability, compatibility, queues, outages and live occupancy require authentic provider/device acceptance. Charging and meal activity remain sequential unless explicit supported overlap is added. Google scores are not imported into optimization or saved history.

Provider accounts, restricted credentials and quotas, signed phones, trusted hosting and operations remain production gates. Sample itineraries and supplier-shaped test fixtures stay clearly labelled. No booking, paid activation or production deployment occurs in this stage; readiness stays HTTP503 / fullProductReady false.

## Earlier first-session verification

[Release evidence](assets/easy-ev-release-verification.json) records **1,872 Node tests and 94 current served browser groups**: 11 fresh EV, 43 fuel, 21 fresh joint hotel, nine arrival and ten installed-worker checks. Typecheck, 388-file source hygiene, isolated ordinary build and whitespace checks pass. [Distribution](assets/easy-ev-distribution-verification.json) verifies all 155 v112 shell assets and backend/shared bytes against source, build and fresh4297; previous 4293/4295/4296 previews and existing tabs remain untouched.

[Fresh EV acceptance](assets/easy-ev-verification.json) uses actual app/private roads, arrival forecasts, whole-session registries and assessment with synthetic suppliers. It records 20 screenshots, 204 measured 44px targets, 20 unchanged source hashes and zero page errors/GPS calls. Setup 5min and separate rest, final 20km meal detour, exact Apply/save/pins/navigation, a feasible 5h/4daily packed-meal overnight, rejected 10h/lunch timing, no-charge Apply, unstable durations and held-tariff cancellation are covered. [French controls](assets/easy-ev-inputs-fr-390.png), [French card](assets/easy-ev-results-fr-320.png) and [visual94/pass](assets/easy-ev-visual-verdict.json) retain the mobile presentation.

Genuine [served Apply RED](assets/easy-ev-apply-red.json), [canonical recapture RED](assets/easy-ev-canonical-apply-red.log), [catalog RED](assets/easy-ev-catalog-red.log), [setup RED](assets/easy-ev-setup-red.log), [served spacing RED](assets/easy-ev-served-pacing-red.json) and [deterministic pacing RED](assets/easy-ev-pacing-red.log) precede repair. Road callbacks now pace from completion; guards, quotas, expiry and cancellation are unchanged. A [parallel checkbox timeout](assets/easy-ev-parallel-timeout.json) was rejected; the unchanged isolated final run supplies acceptance. Earlier locator/schema errors and malformed/changing test fixtures were harness corrections, not product RED; final private timing/range rejection was preserved.

Earlier [selected arrival proof](EV-ARRIVAL-PREVIEW.md) and [177-assertion physical Z Fold editing](ANDROID-KEYBOARD.md) are separate stages. ADB currently sees no connected device; no new phone acceptance is claimed. No authentic price/availability, basemap coverage, receiving map app, signed origin or production readiness is inferred from synthetic browser checks.
