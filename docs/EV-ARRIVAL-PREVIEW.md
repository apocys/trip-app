# Charging estimates from the actual trip arrival

**Use trip arrival / Utiliser l’arrivée du trajet** fills the charging estimate's starting battery and local clock from the selected precise trip. It uses the exact discovered station already added as one planned break, a reviewed EV energy/driving profile and explicit departure/timetable. The target battery, vehicle model and memberships remain editable. **Check session estimates** remains a separate deliberate provider request.

This calculation now also powers [bounded fresh Easy charging alternatives](EASY-EV-DRAFTS.md). The explicit arrival action remains separate from automatic draft generation; neither implies a complete trip recommendation.

## Calculation and scope

`POST /api/ev/arrival-preview` accepts only `{journey,stopId}`. The server validates the complete source-bound journey and original private road, then uses the existing integer energy and driving/rest/timetable kernel on a detached prefix to the charging point. Client distances, geometry, arrival inventory and clocks are not accepted.

Each leg consumes the kernel's ceiling of declared consumption in whole Wh. Earlier meal detours, declared pauses, dated overnight departure, rest and driving limits are retained. Required arrival-window waiting and stop overhead precede charging. Target rest, subsequent stops, destination minimum and whole-trip budget do not become prefix promises. A forecast is neither a whole-trip assessment nor a payable quote.

The original road deadline is retained. Results contain human stop labels, exact Wh, capacity, SOC and dated zoned clocks, without private tokens, coordinates, geometry, prices or a recommendation. Recurring SOC that cannot preserve the exact declared inventory remains incomplete; it is not rounded into a different purchase. Subminute forecast seconds remain intact. Chargeprice's documented input is [time of day in minutes](https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/); the derived provider input explicitly uses minute precision. The selected trip clock zone must be checked against the station's actual zone. Matching the modeling minute does not verify a future dated tariff.

The current preflight supports one selected road, a first charging session, no existing or required energy purchases and no meal bound to the target charging break. Earlier meal/rest/stay constraints are supported. An optional private `priorPath` now replays explicitly selected earlier whole-session offers for [two-charge Easy drafts](SEQUENTIAL-EV-DRAFTS.md). The manual arrival action keeps its first-session scope; explicit charge/meal overlap remains later work.

## UI lifecycle

The action makes no pricing, routing, booking, GPS or history request. It derives only the two input values after exact station/stop matching and validated current response. It never guesses a nearby station. Model, membership and target values are preserved.

Changing the route, vehicle energy, timing or discovered station clears derived values and the displayed quote. Refreshing, offline state, source expiry, cancellation and a late response cannot restore stale derived inputs. Language redraw preserves a completed current forecast and its compact date/zone; pending work is cancelled. Derived values have both the original road and original station-discovery deadline. Normal manual session entry remains available.

## Bounded automatic integration

[Fresh Easy charging alternatives](EASY-EV-DRAFTS.md) now insert up to two first-session branches alongside a genuine no-charge baseline. Complete hotel/meal roads determine arrival quotes; a three-check limit stabilizes charging duration and later meals before private assessment and exact Apply. Multiple sessions, broader station/night optimization and full payable costs remain open.

Provider model/capacity and energy-loss semantics, compatibility/membership, fees, power/queue/occupancy, verified entrances, future tariffs and source rights remain unverified by this calculation. Account credentials, signed devices and trusted hosting remain production gates. No production provider was activated or service deployed.

## Verification

[Release evidence](assets/ev-arrival-release-verification.json) records the scoped local checks. [Served arrival flow](assets/ev-arrival-verification.json) uses the actual app, private route/session registries and integer range/timetable kernel with TEST ONLY suppliers. It covers exact station selection, separate pricing, EN/FR320/390 controls, energy edits, late cancellation, offline, expiry, whole-session assessment and ordered external navigation links. Native fractional battery above99% is accepted for a target of100%. Receiving navigation apps and physical GPS are not exercised.

[Service and HTTP GREEN](assets/ev-arrival-services-green.log), [controller/helper GREEN](assets/ev-arrival-ui-green.log) and the original [unregistered HTTP RED](assets/ev-arrival-http-red.log), [missing action RED](assets/ev-arrival-controller-red.log) and [fractional native-form RED](assets/ev-arrival-fraction-red.json) preserve direct regressions. [Distribution](assets/ev-arrival-distribution-verification.json) verifies all153 v110 public shell assets plus backend/shared bytes against the isolated ordinary build and fresh4295 preview; the earlier4293 v109 process and existing tabs remain unchanged. [Visual94/pass](assets/ev-arrival-visual-verdict.json), [French320](assets/ev-arrival-fr-320.png) and [English390](assets/ev-arrival-en-390.png) show the compact action and dated estimate.
