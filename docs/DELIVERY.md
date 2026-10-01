# Initial delivery and verification

Prepared 1 October 2026. This records the implemented foundation, separately from the future [product specification](PRODUCT.md). The repository contains source code and documentation; no production service, app-store build or provider booking account has been deployed.

## Delivered capability

| Area | Implemented now | Material limitation |
| --- | --- | --- |
| Identity | Miloroute, original route mark, generated transparent Milo bird, warm visual system and personalized search dialog. | Names/rights require prelaunch clearance. |
| Web/mobile | Responsive browser interface, manifest/icons and service-worker shell. | PWA planning shell; no native binary or background guidance. |
| Itinerary comparison | Up to three distinct sample itineraries with a recommendation, integer-cent arithmetic, breakdown and daily timeline. | Two fictional preset corridors; bounded candidate enumeration, not real routing or a global optimum. |
| Overnight choices | Multiple eligible sample stays, replacement/recalculation, fixed venue/night/party and infeasible-lock recovery. | Fictional offers/ratings; no actual booking or inventory. |
| Human fallback | Four real hotels with seven sourced phone numbers across hotels/aires and official websites. | Calling does not reserve anything; prices, availability and detours remain unknown. No phone invented for the eighth listing. |
| Aires | Four real source-backed motorway listings; direction, food outlets, fuel/charging operators, commercial contact scope. Sample filterable aires also demonstrate the future interface. | Legal access, live hours, compatible grades/connectors, food suitability, prices and ratings unverified. |
| Fuel | Server adapter to the official French reported-price feed; grade, observation/fetch timestamps, three-decimal prices, shortage/old-price flags and bounded cache. | UI currently searches near Lyon; not guaranteed real-time stock or route accessibility; not fed into fictional itinerary costs. |
| EV | Sample energy/charge schedule with compatible fixture stops, reserve constraints and unknown session/idle fees. | No real consumption validation, tariff wallet, live charger status or arrival guarantee. |
| Saved trips | Versioned device-local records; saved selected plan; recheck on reopen; snapshot fallback with warning; delete/clear. | No accounts/sync/sharing; browser data clearing removes drafts; source directory is not cached offline. |
| Languages | English/French interface, local money/date formatting and translated hotel guidance. | Published place names and some source/directory reason text retain their original wording. |

The money view uses consumed energy. Meals, destination parking, actual pump purchases and live lodging/charging tariffs are outside the current comparison. Food preferences filter the break directory; the itinerary visibly warns when planned rest/energy stops have no confirmed matching meal. A room-count error has actionable client feedback.

## Verification completed

- **31 Node tests passed:** planner hard limits, energy, unknown costs, exact continuous-driving boundaries, hotel selection/locks, occupancy/calendar validation, source-backed contact/direction/amenity filtering, HTTP boundaries, static path/symlink protection and fuel outage/cache behavior.
- **13 Chromium integration checks passed:** initial options/disclosure/contacts, widths 320/390/768/1440, French rendering, invalid occupancy, overnight replacement, failed lock update restoration, infeasible-lock recovery, dietary/aire/fuel warning display, EV uncertainty, personalized search/cancellation, selected saved draft and escaped names, offline shell/snapshot/deletion, and uncaught JavaScript exceptions.
- **JavaScript/JSDoc type checking passed** for application/server/shared/tooling, plus a separate strict service-worker check, using an existing TypeScript compiler and Node definitions. No compiler dependency was added.
- **Syntax/JSON/source-hygiene checks and Git whitespace checks passed.** The repository's lightweight lint script is not a full ESLint/security audit.
- **Build passed**, and the built server was started separately. Health and directory/plan/static-asset smoke checks confirmed the distribution includes the server, data, manifest and correctly sized 192/512 icons.
- **Live fuel probe succeeded** at `2026-10-01T07:38:30.098Z`: E10 near Lyon returned 20 reported station records; the bounded result was flagged truncated. That proves this request worked at that time, not continuous availability or accuracy at the pump.
- Desktop/mobile/search screenshots were inspected. The original pause-marker CSS overflow was corrected. Small warning text uses a darker accent for contrast; motion respects reduced-motion preferences.

Browser integration tests use a deterministic, explicitly named fuel fixture on an isolated server. The live feed probe is separate evidence. No mocked result is claimed as a live hotel, EV, toll or routing integration. Browser evidence covers Chromium on this computer; Safari, physical iOS/Android devices, installation UX and assistive technology require separate verification. No reference design was supplied, so visual checks assess layout/readability/identity rather than reference-image fidelity.

## How to reproduce

Follow the [README commands](../README.md#run-locally). Run Node tests and the lightweight lint/build without installing dependencies. Type checking and optional browser integration use tooling already installed on the host; paths are supplied through environment variables. `scripts/browser-check.mjs` writes screenshots and a JSON report to `QA_OUTPUT_DIR` (default ignored `work/qa`). It starts/stops its own isolated server.

## Important issues found and corrected

The implementation/review cycle corrected a misleading cheapest label when the recommended plan was already the cheapest; lost booking metadata when changing another stay; a lock recovery dead end after infeasibility; optimistic checkbox state after a failed/cancelled lock change; one-minute continuous-driving boundary drift; energy decreasing after overnight EV charging; rounded-distance cost drift; and early departures bypassing the sample no-night-driving window.

Offline recovery also handles actual recheck failures instead of relying solely on `navigator.onLine`, which is not proof of Internet reachability. An unavailable feed never silently switches to fictional current prices.

## Next implementation sequence

1. **Provider trial and named-route evidence:** select/licence routing, toll and navigation candidates; test several corridors against authoritative travel/access/tariff evidence; measure request economics. Keep secrets server-side. Confirm directory display/reuse rights and refresh ownership.
2. **Source-backed planner:** replace fictional roads/prices with typed adapters, bounded route/stop candidates, freshness/unknown fields and conservative consumption. Validate complete-cost comparisons and feasible daily schedules against real trips.
3. **Overnight/aire pilot:** secure permitted lodging inventory or formal contact-first verification; handle party/rooms/children's ages, check-in, payable taxes/parking, cancellation and actual booking scope. Add service-specific hours, dietary/accessibility evidence, ratings provenance and multiple reliable alternatives.
4. **EV reliability:** station/EVSE/connector identity, tariff wallet, charge curves, vehicle limits, conservative reserve and reachable backups. Evaluate actual sessions and arrival-time uncertainty before live recommendations.
5. **Native mobile guidance:** select iOS/Android architecture with the navigation SDK; implement 3D/lane/voice/traffic/offline lifecycle and rerouting that respects reservations. Test physical devices before car-screen applications and public launch.

The [44-item risk register](BLINDSPOTS.md) tracks release controls. The initial foundation is useful for reviewing the product and proving constrained sample behavior; it does not close the live-release gates.
