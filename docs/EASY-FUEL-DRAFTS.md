# Easy drafts with no refill or a fresh refill

Easy trip generation now includes a genuine no-refill route plus up to two fresh liquid-fuel purchase alternatives alongside proposed hotels and dated meals. It is an explicit **Include refill alternatives** option for a reviewed petrol/diesel vehicle with no existing purchase offers. Ordinary source search and retained fuel/EV plans keep their existing behavior.

The traveller confirms the fuel grade's compatibility, refill service minutes and separate rest minutes. Blank extra fees remain unknown; explicit zero is valid. Departure energy, capacity, consumption, reserve, destination minimum and driving history remain current-trip declarations. Saved preferences do not establish these values.

## Calculation order

1. Validate the current road, vehicle, original stops, timetable and source deadlines.
2. Prepare bounded hotel choices and one reported-price fuel corridor; retain at most three distinct station sources.
3. Preserve one detached no-refill candidate. For the others, insert the hotel and refill with declared service/rest before locating lunch and dinner on each dated road.
4. Route the complete candidate including meal detours, then ask the private purchase planner for the required quantity on those actual road legs.
5. Strictly recapture each final candidate and assess range, driving, rest, meals, arrival and declared budget. Different meal obligations use separate genuine private comparison requests.
6. Show alternatives for review. Apply uses the exact assessed stops, quantities, timetable and source selectors; it makes no new supplier request.

A minimal internal quantity is used only to obtain detached geometry. It is replaced by the private final-route calculation before assessment, presentation or persistence. Existing fixed purchases are never resized. Quote issuance is validated against its original lifetime before applying an earlier hotel/source deadline; a reroute cannot renew source authority.

## Bounded comparison

At most three candidates are generated: one no-refill route and up to two stable reported-station alternatives. With new hotels, bounded unique hotel roads are reused when necessary to preserve these variants; up to three hotel combinations are balanced across them. This is not the full hotel × station product. Metadata distinguishes source pool size, shortlisted stations, stations actually compared, the no-refill baseline and excluded infeasible purchases.

A private `no-feasible-split` excludes a refill only when independent final-road arithmetic agrees that no positive purchase is needed, the pump cannot be reached, or capacity headroom cannot cover the trip. Malformed replies, search limits, transport failures and false negatives still invalidate the batch. No zero-quantity pump offer, service fee or station stop is added to the no-refill route. Its final meal detours still undergo range and driving assessment; an infeasible baseline remains visible with Apply disabled.

A refill can extend a trip into lunch while the no-refill road ends earlier. These candidates retain their own exact meal sidecars and are assessed in compatible groups, with one to three private comparison calls. Cards disclose different meal timing. Apply uses only its group’s original assessment and candidate list. No results are merged and no cross-group winner is invented. Every group is narrowed to the earliest genuine source expiry; any failed group revokes the batch.

Equal-inventory ranking still requires equal arrival inventory across alternatives. Extra fuel remaining on a no-refill route is not free cash or an invented credit; unequal inventory suppresses a complete recommendation. Unknown fees, meals and tolls remain unknown.

Shared ceilings are nine road requests and eighteen dated meal-corridor searches, plus at most two hotel queries and one fuel corridor with at most three sampled areas. Road and restaurant calls retain the existing pacing, cancellation and expiry guards. The eight-stop limit is preflighted, against every actual dated meal window on each resulting road.

Edited inputs, cancellation, offline state, expired/partial sources, failed routing, invalid quantity or failed private assessment revoke the batch. Late responses cannot add a stop or restore Apply. No source search establishes fuel stock, opening hours, correct motorway access or a guaranteed payable price.

## Current limits and next stages

- One generated refill only. A trip needing multiple refills returns incomplete; multi-refill planning remains on the roadmap.
- The no-refill baseline and at most two single-refill alternatives cover only the observed shortlist. They do not establish complete automatic station/order/night search.
- EV arrival-specific session discovery remains a separate stage. Existing qualified selected sessions continue to work.
- Unknown meal, toll, parking or station fees keep complete cost and budget unconfirmed. The shortest driving alternative is not a cheapest-trip claim.
- Verify dated opening hours, entrances, motorway direction, compatibility and live availability before production recommendation acceptance.
- Google review search opens externally. Embedded ratings need approved credentials and reviewed exact venue identities; widget content does not enter the optimizer.

## Verification

`npm test`, typecheck, source hygiene and build cover the modules and host wiring. `scripts/easy-fuel-drafts-browser-check.mjs` exercises the served controller and actual private quantity/assessment services with synthetic supplier data. Browser results establish local integration, not live prices, booking, physical GPS or production deployment.

Prior-stage release acceptance: **1,730 Node tests and 240 served browser groups passed**, including 28 fresh-refill groups. The new harness verifies 19 screenshots, 280 measured 44px targets, 28 unchanged source hashes, 29 genuine private quantity calls (including three separately registered baselines), seven joint comparisons and zero page errors or automatic GPS calls. A 20 km meal detour adds at least 1.2 L to the final private quantity. Same-day and hotel/refill/two-date meal plans preserve exact Apply, saving, map pins and ordered navigation links.

The browser caught and repaired an unserved geometry import, canonical endpoint metadata mismatch and a duplicate quote descriptor from the two hotel collectors. The exact source identities, quote lifetimes and original stop declarations remain guarded. [Aggregate acceptance](assets/easy-fuel-release-verification.json), [served cases](assets/easy-fuel-verification.json), [distribution](assets/easy-fuel-distribution-verification.json), [production-mode boundaries](assets/easy-fuel-production-distribution-verification.json) and [phone visual review](assets/easy-fuel-visual-verdict.json) record the scope. Suppliers and Google SDK/review popups are synthetic/intercepted; this is local integration evidence.

The full production readiness gate remains open. See [the experience roadmap](EXPERIENCE-ROADMAP.md), [joint draft authority](EASY-JOINT-DRAFTS.md) and [Google venue details](GOOGLE-VENUE-DETAILS.md).

Current acceptance passes **1,774 Node tests and 122 served groups**, including 43 fresh-fuel/no-refill cases. No-refill and meal-group evidence is recorded separately in [release proof](assets/easy-no-refill-release-verification.json) and [served cases](assets/easy-no-refill-verification.json). All supplier data in these tests is synthetic. Native keyboard evidence remains the separately scoped [physical Android stage](ANDROID-KEYBOARD.md); this change does not establish new physical GPS or receiving-app behavior.
