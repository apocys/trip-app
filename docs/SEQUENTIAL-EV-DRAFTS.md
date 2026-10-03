# Sequential charging in Easy trips

The optional **Charging stops: Up to 2 / Arrêts recharge : Jusqu’à 2** keeps at most three reviewable drafts: the original no-charge trip, one single-station alternative and one alternative with both shortlisted stations. One remains the default. Choosing two deliberately enables up to nine private arrival forecasts and nine modeled-session requests; the road ceiling remains 15; current multi-day meal coverage permits 42 corridor queries (six unmet windows across the bounded compositions). No provider account is enabled by this option.

## Exact sequential planning

Both charging points enter the complete road before prices are requested. They follow their position on the original road guidance, including stable ties. This fixed, limited order is not a global station/order search. At most eight total stops remain supported.

Each complete-road pass clears only the branch’s generated purchases. The first charge uses the existing exact private arrival forecast. The second forecast carries an explicit ordered `priorPath`: every earlier stop either identifies the selected whole session and its exact start instant, or explicitly skips purchasing. It retains the first qualified private ticket; no cheaper earlier offer can replace it during the forecast.

The server validates the untouched complete journey and private road before replaying the detached prefix. It verifies exact Wh, vehicle, plug, power, quantity, duration, selected start instant and modeled tariff minute. Private source evidence is resolved again after replay; disappearance, revocation, expiry or altered evidence cannot yield a ready forecast. Every original road/source deadline can only become earlier.

Both charging durations participate in meal and hotel timing. Up to three complete passes rediscover only generated meal choices, reroute, forecast and requote both sessions in road order. Original confirmed stops, meal intent, rest, dated hotel departures and expenses stay bound. Unstable or infeasible alternatives never authorize Apply. Internal convergence metadata stays outside the canonical final plan.

Private final assessment and exact controller recapture still govern Apply. Saved drafts retain ordinary addresses and declarations without private tickets. Ordered Google Maps and Organic Maps exports preserve both charging stops; receiving-app driving acceptance is separate.

## Cost and experience boundaries

Whole-session amounts are provider estimates, not guaranteed future tariffs or payable totals. Charging fees, availability, access, meals, tolls and other unknown costs remain explicit. The target battery is a declared common target, not an optimized continuous battery target. The pair covers two distinct shortlisted stations in one declared order; alternate order, repeated-station visits, three or more sessions and all hotel/station combinations remain open.

New meal discovery now supports up to six unmet dated windows per composition. See [the delivered multi-day meal contract](MULTI-DAY-MEALS.md); venue hours/access and complete cost remain separate gates. No overlap between charging activity and rest is assumed. Legacy one-session generation and first-session forecast requests remain supported.

## Acceptance

[Release proof](assets/easy-ev-sequential-release-verification.json) records **1,903 Node tests and 96 served browser groups**:13 fresh EV, 43 fuel, 21 joint hotels, 9 manual arrival and 10 installed-worker groups. Typecheck, 390-file hygiene, whitespace and an isolated ordinary build pass. [Distribution](assets/easy-ev-sequential-distribution-verification.json) verifies 155 v113 assets and private/shared implementation bytes against source, build and fresh 4298; 4293/4295/4296/4297 previews and existing tabs remain untouched.

[Fresh acceptance](assets/easy-ev-sequential-verification.json) retains 30 screenshots, 312 measured 44px targets, 20 unchanged source hashes and zero page errors/GPS. A 750 km synthetic trip needs both charging sessions: exact arrivals 10/15 kWh, purchases 35/30 kWh, arrival inventory 10 kWh. Actual Apply restores both whole purchases and setup durations; Save strips private tickets, pins preserve both stops, and multipart Google/ordered Organic links retain every waypoint. Existing meal detour, hotel/overnight, no-charge, unstable-duration and cancellation cases also pass. [French selector](assets/sequential-easy-ev-two-session-inputs-fr-390.png), [second charge](assets/sequential-easy-ev-two-session-results-fr-320.png), [applied pins](assets/sequential-easy-ev-two-session-applied-map.png) and [visual94/pass](assets/easy-ev-sequential-visual-verdict.json) identify the mobile stage.

Independent review found and repaired absent-sidecar skip-only expiry and French comma/whitespace fee parsing. Genuine [server RED](assets/ev-arrival-sequential-empty-red.log), [helper RED](assets/easy-ev-pair-helper-red.log), [UI RED](assets/easy-ev-pair-ui-red.log), [integration RED](assets/easy-ev-two-session-joint-red.log) and [served RED](assets/easy-ev-sequential-served-red.json) precede accepted final runs. An intermediate candidate changed source hashes and is excluded. The bundled worker browser disabled native BFCache; that [attempt is excluded](assets/easy-ev-sequential-worker-rejected.json), and the unchanged [installed-Chrome rerun](assets/easy-ev-sequential-worker-verification.json) proves real persisted pageshow/freeze/resume.

ADB currently detects no phone. Earlier 177-assertion [Z Fold keyboard acceptance](ANDROID-KEYBOARD.md) is separate historical evidence; no new physical test is claimed. Synthetic fixtures do not prove authentic tariffs, live plug availability, physical GPS, receiving navigation apps, signed devices or production hosting. Readiness remains HTTP503 / `fullProductReady:false`; no booking, paid activation or production deployment is performed.
