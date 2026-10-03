# Easy drafts with a fresh refill

Easy trip generation can now prepare one fresh liquid-fuel purchase alongside proposed hotels and dated meals. It is an explicit **Include refill alternatives** option for a reviewed petrol/diesel vehicle with no existing purchase offers. Ordinary source search and retained fuel/EV plans keep their existing behavior.

The traveller confirms the fuel grade's compatibility, refill service minutes and separate rest minutes. Blank extra fees remain unknown; explicit zero is valid. Departure energy, capacity, consumption, reserve, destination minimum and driving history remain current-trip declarations. Saved preferences do not establish these values.

## Calculation order

1. Validate the current road, vehicle, original stops, timetable and source deadlines.
2. Prepare bounded hotel choices and one reported-price fuel corridor; retain at most three distinct station sources.
3. For each detached candidate, insert the hotel and refill with declared service/rest before locating lunch and dinner on the dated road.
4. Route the complete candidate including meal detours, then ask the private purchase planner for the required quantity on those actual road legs.
5. Strictly recapture the final candidate and assess range, driving, rest, meals, arrival and declared budget together.
6. Show alternatives for review. Apply uses the exact assessed stops, quantities, timetable and source selectors; it makes no new supplier request.

A minimal internal quantity is used only to obtain detached geometry. It is replaced by the private final-route calculation before assessment, presentation or persistence. Existing fixed purchases are never resized. Quote issuance is validated against its original lifetime before applying an earlier hotel/source deadline; a reroute cannot renew source authority.

## Bounded comparison

Same-day candidates compare at most three reported stations. With new hotels, up to three hotel combinations are paired with stations in a stable, balanced shortlist. This is not the full hotel × station product. Metadata reports the number of distinct stations actually compared, the source pool size and limited coverage.

Shared ceilings are nine road requests and six dated meal-corridor searches, plus at most two hotel queries and one fuel corridor with at most three sampled areas. Road and restaurant calls retain the existing pacing, cancellation and expiry guards. The eight-stop limit is preflighted, including conservative space for up to two suggested meals.

Edited inputs, cancellation, offline state, expired/partial sources, failed routing, invalid quantity or failed private assessment revoke the batch. Late responses cannot add a stop or restore Apply. No source search establishes fuel stock, opening hours, correct motorway access or a guaranteed payable price.

## Current limits and next stages

- One generated refill only. A trip needing multiple refills returns incomplete; multi-refill planning remains on the roadmap.
- A trip needing no positive purchase currently returns incomplete in this opted-in flow. Add a qualified no-refill alternative before presenting a complete automatic fuel recommendation.
- EV arrival-specific session discovery remains a separate stage. Existing qualified selected sessions continue to work.
- Unknown meal, toll, parking or station fees keep complete cost and budget unconfirmed. The shortest driving alternative is not a cheapest-trip claim.
- Verify dated opening hours, entrances, motorway direction, compatibility and live availability before production recommendation acceptance.
- Google review search opens externally. Embedded ratings need approved credentials and reviewed exact venue identities; widget content does not enter the optimizer.

## Verification

`npm test`, typecheck, source hygiene and build cover the modules and host wiring. `scripts/easy-fuel-drafts-browser-check.mjs` exercises the served controller and actual private quantity/assessment services with synthetic supplier data. Browser results establish local integration, not live prices, booking, physical GPS or production deployment.

Local release acceptance: **1,730 Node tests and 240 served browser groups pass**, including 28 fresh-refill groups. The new harness verifies 19 screenshots, 280 measured 44px targets, 28 unchanged source hashes, 29 genuine private quantity calls (including three separately registered baselines), seven joint comparisons and zero page errors or automatic GPS calls. A 20 km meal detour adds at least 1.2 L to the final private quantity. Same-day and hotel/refill/two-date meal plans preserve exact Apply, saving, map pins and ordered navigation links.

The browser caught and repaired an unserved geometry import, canonical endpoint metadata mismatch and a duplicate quote descriptor from the two hotel collectors. The exact source identities, quote lifetimes and original stop declarations remain guarded. [Aggregate acceptance](assets/easy-fuel-release-verification.json), [served cases](assets/easy-fuel-verification.json), [distribution](assets/easy-fuel-distribution-verification.json), [production-mode boundaries](assets/easy-fuel-production-distribution-verification.json) and [phone visual review](assets/easy-fuel-visual-verdict.json) record the scope. Suppliers and Google SDK/review popups are synthetic/intercepted; this is local integration evidence.

The full production readiness gate remains open. See [the experience roadmap](EXPERIENCE-ROADMAP.md), [joint draft authority](EASY-JOINT-DRAFTS.md) and [Google venue details](GOOGLE-VENUE-DETAILS.md).
