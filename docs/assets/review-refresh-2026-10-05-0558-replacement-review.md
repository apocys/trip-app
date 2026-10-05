# Isolated A18 review checkpoint — not accepted

Implementation paused for the requested project review. No parent code, roadmap, deployment or commits were changed. Frozen source is a reviewable WIP, not an integration recommendation. Older checkpoints and failures remain untouched.

## Ranked unresolved issues

1. **P1 — EV plus generated meals fails genuine private review registration.** The final plan contains two exact generated meal intentions, but the private arrival request omits the meal sidecar when the original root had no meals property. Exact prefix validation correctly rejects this mismatch. The actual served case returns 410 and the new regression is 19 PASS / 1 RED. Required fix: carry the normalized generated snapshot meal sidecar through `easy-joint-drafts` projection and `easy-ev-drafts` projection before issuing the actual arrival/session proof; retain context/snapshot equality, fixed stops, original deadlines and immutable tariff/target declarations. Do not weaken server validation.
2. **P1 — Final current-byte acceptance remains incomplete.** Latest typecheck fails twice in the new browser harness (possibly undefined captured Promise resolvers, lines 54 and 58). The new meal-prefix unit regression remains RED. No final lint/build/shell refresh or full related suite after these edits; no passing final served petrol AND EV changed-distance sizing run.
3. **P1 — Default noon lunch around the generated overnight stay is unsupported.** A default 08:00 departure / four-hour daily driving / five-hour road fixture can place lunch in hotel waiting/rest, with no routed meal intention produced. It now fails deliberately with 410 rather than a TypeError/500, but the UI still gives generic search-ended/expired feedback. It needs an actionable meal/rest policy and venue/time/access proof. The successful 09:00–11:00 fixture does not certify normal noon road trips.
4. **P1 — Long-trip and current lifecycle evidence is missing.** Real three- and five-minute zero-idle-work reading and confirmed-reservation preservation passed only earlier bytes. They must be repeated with final joint source; current one-night synthetic success does not prove general two-night trips.
5. **P1 — Eight-stop capacity constrains normal two-night meals plus energy.** Two hotels plus six required meals consume the existing cap. Joint energy needs a supported composition decision; silently omitting obligations or raising the cap is not acceptable. A22/A23 and broader trip readiness remain open.
6. **P2 — Supported replacement scope remains limited.** Legacy preselected energy without original private generation evidence remains gated; positive additional hotel fees remain gated. Explicit zero fees are now supported only in the retained joint capability path.
7. **P2 — Final cleanup/merge contract remains.** Remove the isolated console trace switch before acceptance. Preserve parent A13 normalized immutable EV declaration guard when later integrating; the isolated current-action arrival/session assertion adds derived proof rather than replacing that guard. No production deployment, live booking, live availability or cent-accurate complete cost has been established.

## Verified bounded improvements in this resume

- Actual EV session/arrival proof expiry now uses the minimum horizon. Three meaningful RED cases became GREEN.
- Review registration cannot omit an observed baseline comparison group. Exact baseline omission RED became GREEN; grouped/lifecycle suite 21 PASS.
- Scoped declared-zero-fee hotel replacement uses an explicit opt-in; legacy, positive-fee and confirmed/energy-owning targets remain locked (22 PASS).
- The controller restores only the already-retained original energy horizon for normalized helper inputs and reuses strict `itineraryPlanForApply` for advanced meal responses.
- Missing meal sidecar produces deliberate obligation rejection instead of a generic 500 (10 PASS).
- Actual served petrol with two explicitly dated early-lunch intentions passed all three draft preservation, fresh private fuel ownership, held-prepare Cancel, late cleanup, lost Use response/offline/Cancel reconciliation, Apply/Save and ordered external navigation (8 checks). This receipt predates the latest detour/harness/regression edits.
- Actual served EV with packed meals passed the vertical flow (5 checks), also earlier bytes.
- EN390/FR320 room/date layout was visually inspected and corrected; the scoped verdict was 93 PASS. Final current-byte visual repeats remain pending.

## Exact evidence

Current failures: `joint-generated-meal-prefix-red.log`, `joint-meal-eligibility-typecheck.log`, `browser-joint-ev-meals-detour/joint-failure.json`.
Earlier scoped passes: `browser-joint-petrol-meals-third/joint-replacement-report.json`, `browser-joint-ev-third/joint-replacement-report.json`. Both record their own exact source hashes and synthetic scope; neither certifies this final snapshot.
RED/GREEN: `joint-expiry-{red,green}.log`, `joint-missing-baseline-register-{red,green}.log`, `joint-missing-meal-sidecar-{red,green}.log`; supporting `joint-zero-fee-green.log`.
All raw prior failures and screenshots are retained. Companion receipt hashes the frozen source, patch and evidence.
