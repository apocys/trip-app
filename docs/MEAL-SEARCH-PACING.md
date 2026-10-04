# Cache-aware meal search pacing

4 October 2026 · bounded A23 improvement. The [47-item review](PROJECT-REVIEW-2026-10-04-PLANNING.md) and [roadmap](EXPERIENCE-ROADMAP.md) remain the complete ordered backlog. A23 remains open for composition feasibility; this stage does not change meal coverage or qualify otherwise invalid alternatives.

## Behaviour and preserved authority

The actual restaurant adapter exposes an internal read-only work observation for the exact validated endpoint/radius/coordinates key: cached, joinable, cold, disabled or busy. Looking does not dispatch a request, prune the cache, reserve spend, mint a ticket or extend freshness. A physically draining cancelled request stays busy; it cannot be presented as joinable work.

The private meal-area service validates the stored area and current road before observing work. Cached directory expiry is bounded by its original road expiry. Meal corridors skip supplier padding for valid cached rows and existing shared work. New supplier starts still use the existing provider admission/spacing; time already spent waiting for a slow response counts toward start spacing. Hints can race with other callers or cache expiry and confer no admission or source authority. Unrelated active/draining work returns busy rather than promising a queue or retries; only a known start-spacing cooldown is waited out. Reuse is for the exact query key, with no new sampling or footprint sharing.

Existing cache, coalescer, source validation and admission guards remain authoritative. The three road areas, exact original positions, context, result schema and client validation stay intact. Family allowances, persistent caller/global counters, 90-second planning lifetime, 28-second HTTP lifetime, 25-second corridor cap and 15-minute source cache are unchanged. Original authority can only narrow. Hints are observations, not reservations or guaranteed credits. Injected providers without the optional hint retain the previous conservative end-of-response spacing.

## Remaining A23 work

Six required meal windows with three distinct cold areas still require up to 18 calls, above the 12-call family allowance. Multiple hotel/energy branches multiply that demand. Known stop capacity and complete composition work/time need preflight before discovery, with truthful supported coverage and useful qualified alternatives. Required meals must not silently disappear to obtain a result.

Client window/branch pacing is retained. This change alone does not establish a six-window/three-branch HTTP journey within the original family allowance or deadline. The existing browser supplier wrappers generally lack these hints; their successful journeys are regression evidence, not proof of combined real-adapter long-trip feasibility. Candidate-local survivors remain A14; shared expiry and integrity rejection must remain conservative.

## Verification and source lineage

**2,551 Node tests and 425 browser groups across all 24 mandatory suites**, lint, both typechecks and isolated source/build/served parity passed. All 600 executable fingerprints remained frozen; 232 runtime files and 174 served shell URLs matched. [Original terminal receipt](assets/meal-pacing-release-verification.json), [byte-exact logs, browser receipts, targeted RED/GREEN and local proxy lineage](assets/meal-pacing-lineage.json).

Eleven focused cases pass. The original ten-case source against HEAD `d080e11` was RED: two pass/eight fail; its GREEN was ten/ten and related integration was 88/88. An added advancing-clock case then reproduced cache-insertion time exceeding the original fetched timestamp: RED zero/one, corrected GREEN eleven/eleven. The hint now reports the earlier original observation deadline without changing cache eligibility; actual source validation remains authoritative even when storage still retains an expired row. Cases also cover pure hints, exact radius keys, private authority, physical drain/cancellation, mixed cold/cache areas, legacy fallback, slow-response spacing and unchanged cap, and one cold admission/reservation followed by zero additional spend for repeated hints and warm queries. A genuine wall-clock case keeps cold starts at least two seconds apart and completes a repeated cached corridor below its 1.5-second test bound. The pre-correction full attempt was deliberately interrupted and retained; only the subsequent terminal frozen run is accepted.

The matching actual local Caddy check ends a connected stalled request at 28 seconds before its unchanged 35-second timeout; a late supplier reply publishes no authority. Both owned containers and the internal network were removed. This is local HTTP with synthetic suppliers, not TLS or hosted acceptance.

Executable source is integrated in [85c7894](https://github.com/apocys/trip-app/commit/85c78948666208664e760807aff9da5f405adb55) on `main`. The raw receipt retains dirty base `d080e11`; all 600 executable hashes match this integrated source. This is parity verification, not a claimed clean-clone rerun. Authentic suppliers, licensed ratings/visuals, signed phones, traveller studies and production deployment remain unaccepted.

Changed surfaces: `server/restaurants.mjs`, `server/meal-road-search.mjs`, `server/meal-corridor.mjs` and `tests/meal-work-hints.test.mjs`. Shared cache-key/stored-area validation replaces duplicate paths; existing coalescer and budget code are reused. No dependencies, public assets or navigation/GPS policy changed.
