# Clearer choices and qualified planned duration

Locally accepted A15/A16/A18/A38 delivery scope. Synthetic supplier acceptance; authentic provider, signed-device, traveller and hosted gates remain open.

## Traveller-visible changes

- Busy, source, allowance and declaration failures have one primary Fix/Review/Retry. Valid field correction restores Generate without searching. Manual discovery stays secondary. Retry-After remains explicit and conserves its cooldown; original family/source clocks and spent work are preserved.
- Find stations is separate from Include a refill/charge. Compatibility, starting energy, activity/rest and payment declarations remain deliberate. Discovery alone does not purchase or insert energy.
- A basic dated draft now shows planned duration only when its exact private road and canonical stop schedule qualify it. The two-night/six-meal served case shows **58h30 overall / 27h driving**, while €220 plus missing costs and unplanned energy remain explicit. Missing/conflicting/DST-ambiguous clocks stay unknown; the client rejects forged or detached duration, including null on a complete schedule.
- Timeline and draft details distinguish OSRM without traffic, TomTom traffic for departure now, and unknown metadata. Timeline details include the road observation date/time. Future traffic is not inferred; expired/offline/saved sources lose fresh observation context. No live ETA, dated venue hours, booking or complete-trip feasibility claim is added.

## Verification and exact source

**2,804 Node tests / 456 browser groups / all 26 mandatory suites**, with lint, both typechecks, build and 609 unchanged executable fingerprints. All 233 built runtime files and 174 served shell URLs match. [Terminal receipt](assets/easy-clarity-release-verification.json), [exact lineage](assets/easy-clarity-lineage.json). Actual local Caddy passes 3/3 checks with matching runtime hashes and removes all owned containers/network; [proxy receipt](assets/easy-clarity-proxy-verification.json). This is local HTTP evidence, not hosted TLS acceptance.

Final-gate served scenarios retain original hotels, source clocks, planning-family deadlines, six meal windows/eighteen samples, all eight stops, explicit Apply/Save, declarations and keyboard recovery. Provider timing checks use actual OSRM/TomTom adapters with synthetic upstreams and a reservation-recording test double, including TomTom `departAt=now` / `traffic=true`; no DOM source rewriting. That reservation double does not prove persistent quotas or billing; separate conserved-ledger regressions retain their own scope. EN/FR future-date, expiry and saved-offline states remain mandatory.

[FR320 result](assets/easy-clarity-meal-batch-six-window-fr-320.png), [FR320 Retry](assets/easy-clarity-meal-composition-busy-fr-320.png), [EN390 timing Review](assets/easy-clarity-source-fix-timing-en-390.png), [FR390 TomTom basis](assets/easy-clarity-trip-timeline-basis-tomtom-fr-390.png), [EN390 OSRM basis](assets/easy-clarity-trip-timeline-basis-osrm-en-390.png), [visual verdict](assets/easy-clarity-visual-final.json).

**Preserved RED and component boundaries:** original action tests fail 20/178 before their repair; the isolated elapsed candidate has seven duration/binding failures plus a separate canonical replay failure before GREEN. Its 2,794-test receipt is component evidence, not the final integrated count. Provider timing assertions fail 7/7 before the copy/model repair. The final related scope passes 329/329. Earlier focus/browser evidence predates later integration; final acceptance comes from the frozen full gate. Earlier failed full and timing fixture attempts are retained unchanged, including the full run stopped by an obsolete timing-label assertion; helper fixes restore actual declarations/visible details without weakening substantive checks.

Executable: [79a0d71b](https://github.com/apocys/trip-app/commit/79a0d71bd3974de6b4f8a5f3bbc4aec5f59f1aa3). The raw receipt records documentation base `20025ddd` with a dirty working tree. Every captured executable hash matches the integrated commit; byte parity does not imply a clean-clone rerun.

## Scope still open

Progressive country/party/night/vehicle setup, known/missing full-party cash, venue differences, arrival-date comprehension, preference-based reasons and sourced one-stop replacement remain A16/A18/A21. Traffic copy is corrected locally; authentic future-day timing remains A01/A02 and broader bilingual accessibility remains A38/A39. Complete capacity/binding/survivors, travel-day disruption, GPS uncertainty/process restoration, authentic prices/rights/EV backup, signed-device navigation and hosted migration/rollback remain open. All four manual release gates remain unaccepted; productionReady and productionDeployed are false.

**Attribution follow-up (A05):** actual synthetic TomTom screens still show the existing generic OSM route credit. The map markup at `public/map.mjs:273` uses a static route attribution while the planner passes routes without provider metadata. Correct route geometry credit to the selected provider separately from IGN/OSM base-map credit before enabling that supplier; authentic rights/display acceptance remains open. This is an observed attribution gap, not an authentic licence approval.

Changed runtime: source controller/messages/CSS; basic server comparison and client canonical replay; existing schedule module's small display-only basis helper; timeline model/UI/messages; coherent shell. Browser/test helpers retain the original obligations and now exercise visible correction and actual provider contracts. Existing scheduling and button patterns are reused, duplicate actions removed, and no dependency, provider cap, expiry, purchase or navigation authority is relaxed.
