# Charging estimates at the planned time

A noon charging estimate no longer contributes its modeled price to a plan that starts charging at another local minute. Joint assessment and itinerary comparison qualify each selected private session against that option’s actual purchase start, including road legs, arrival waiting, setup, earlier purchases and overnight departures.

- **Matched:** retain the original whole-session estimate and declared extras.
- **Mismatched:** withdraw the modeled amount; retain declared extras and an unknown charging-price obligation.
- **Unchecked:** evidence or its modeled minute is unavailable; retain only declared extras and unknown costs.

Qualification happens inside finite search before merging states or comparing terminal costs. A wrongly timed cheap estimate cannot suppress a matching alternative; an expensive mismatched estimate cannot prove that the trip exceeds its cash budget. Cash ledgers reconcile against the selected action’s qualified amount. Manual transactions, reported fuel and energy-only assessment retain their existing scope; energy-only has no dated itinerary to qualify.

Each selected action exposes `evSessionClock:{status,modeledStartTimeMinutes,plannedStartTimeMinutes,localDate,timeZone,precision:"minute"}`. Candidate-level `evSessions` retains the immutable original observation and modeled amount. The browser independently replays ordered road/timing activity and checks action clocks, prices and uncertainty before accepting comparison results or Apply. Compact EN/FR clock rows show the planned time; a mismatched source amount is not displayed as that option’s price.

The callback is an internal synchronous server argument, outside client JSON and lower-only search limits. Malformed results fail assessment; they cannot silently issue a partial winner. The original private session registry, station/model/SOC/whole quantity identity and source expiry guards remain authoritative. No provider requests or ticket renewal occur during qualification. Potential clock-dependent unknown costs reserve space within the existing uncertainty bound before optional hotel/toll requests; no alternatives are truncated to fit.

## Limits and acceptance

[Chargeprice’s request](https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/) models a local time of day, without a trip date or time zone. The clock uses the declared trip time zone; station-local zone applicability is not provider-verified, particularly on cross-border trips. Matching the minute, including across midnight or DST, does **not** establish future tariff validity, fees, availability, payable billing or a reservation. `arrivalTariffVerified:false`, `feesComplete:false` and `payableQuote:false` remain mandatory. Complete prices and broader stop/energy optimization remain production gates.

The final v116 release passes **1,939 Node tests and 39 served browser groups**, typecheck and 396-file source hygiene. [Release evidence](assets/ev-clock-release-verification.json), [matched mobile results](assets/ev-clock-matched-en-320.png) and [mismatched retained alternatives](assets/ev-clock-retained-mismatched-fr-390.png) record the acceptance. Tests use clearly labelled synthetic suppliers through actual private registries and served application services. Live provider accounts/rights, pilot receipts, signed Android/iOS acceptance and trusted hosting remain open. No production service was deployed.
