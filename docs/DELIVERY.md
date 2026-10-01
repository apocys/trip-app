# Delivery and verification

Prepared 1 October 2026. This records the foundation and the precise-location/visual expansion, separately from the future [product specification](PRODUCT.md). The repository contains source code and documentation; no production service, app-store build or provider booking account has been deployed.

## Delivered capability

| Area | Implemented now | Material limitation |
| --- | --- | --- |
| Identity and motion | Miloroute mark/palette, supplied Milo rendered motion, icons, welcome/search/confirmation states, reduced-motion and manual pause. Deck and source kit retained as reference. | Names/rights require prelaunch clearance; no client execution of supplied source scripts. |
| Web/mobile | Map-led responsive browser/PWA, compact address controls, touch-friendly panels, manifest/icons and service-worker shell. | Unsigned iOS simulator-tested container; no signed/store release or native Android binary. No background guidance. |
| Precise locations | Explicit IGN French address/place selection, nearest-address map pins, one-shot GPS, swap and address-only accessible labels. | International geocoding is not connected; selected/geocoded points do not prove a legally reachable entrance. |
| Reference routes and map | Provider road alternatives, geometry, estimated distance/driving time, IGN tiles, panning/zooming/pins and attribution. | FOSSGIS/OSRM development reference; optional budget-gated TomTom traffic-aware routing or operator-owned OSRM. No verified real stop itinerary or embedded turn-by-turn guidance. Alternatives are not guaranteed. |
| Provider visuals | Sourced remote hotel photographs and appropriate real logos, reusable SVG icons, credited registry and image-failure fallbacks. | Public display/reuse permissions unconfirmed; marks imply no partnership; photos are not reserved-room inventory. |
| Itinerary comparison | Up to three distinct sample itineraries with a recommendation, integer-cent arithmetic, breakdown and daily timeline. | Two fictional preset corridors; bounded candidate enumeration, not real routing or a global optimum. |
| Overnight choices | Multiple eligible sample stays, replacement/recalculation, fixed venue/night/party and infeasible-lock recovery. | Fictional offers/ratings; no actual booking or inventory. |
| Human fallback | Four real hotels with seven sourced phone numbers across hotels/aires and official websites. | Calling does not reserve anything; prices, availability and detours remain unknown. No phone invented for the eighth listing. |
| Aires | Four real source-backed motorway listings; direction, food outlets, fuel/charging operators, commercial contact scope. Sample filterable aires also demonstrate the future interface. | Legal access, live hours, compatible grades/connectors, food suitability, prices and ratings unverified. |
| Fuel | Server adapter to the official French reported-price feed; grade, observation/fetch timestamps, three-decimal prices, shortage/old-price flags and bounded cache. | UI currently searches near Lyon; not guaranteed real-time stock or route accessibility; not fed into fictional itinerary costs. |
| Charging discovery | Static ODRÉ/Etalab IRVE locations/connectors/power with bounded near-point searches. Exact-ID national dynamic point reports are gated to three-minute observation age. | Static coverage/results are bounded; stale/future/conflicting/missing dynamic reports are unknown. Straight-line distance is not road reachability. No tariff wallet or arrival guarantee. |
| Sample EV planning | Sample energy/charge schedule, reserve constraints and unknown session/idle fees. | Real charging discovery does not validate the fixture energy model or become a route charging recommendation. |
| Saved trips | Versioned device-local sample drafts and precise route snapshots; selection, recheck and offline-history labels; delete/clear. | No accounts/sync; explicit sharing exports map links; browser clearing removes drafts; remote map tiles, imagery and provider APIs are not offline navigation data. |
| Languages | English/French interface, local money/date formatting and translated hotel guidance. | Published place names and some source/directory reason text retain their original wording. |

The sample money view uses consumed energy. Meals, destination parking, actual pump purchases and live lodging/charging tariffs are outside that comparison. Unconfigured precise routes keep provider prices unknown. Optional scoped driving estimates and hotel/session quotes are described below; sample hotels/aires are never inserted as verified precise-route stops. A duration-based suggestion for the number of driving days is arithmetic guidance, not a feasible daily itinerary. Food preferences filter the sample break directory; the sample itinerary warns when planned stops have no confirmed matching meal.

## Credential-ready provider delivery

Implemented optional TomTom traffic-aware routing, LiteAPI hotel search and selected-hotel contact details, TollGuru full-route toll estimates, and Chargeprice charging-session quotations. Exact room/party matching, public selling-price requirements, unknown fees, EUR units, provider identity and tariff eligibility remain explicit. No production credentials, payments, bookings or live paid quotations were used.

The compact EN/FR interface offers editable driving-cost assumptions, extra-time and time-value controls, multiple stay offers with sourced phone fallback, and session prices separate from complete trip costs. Approximate overnight areas advance stay dates and preserve route geometry; detours, opening/check-in windows and charger reachability remain unverified. Hotel imagery displays only after operator rights and an exact approved-host allowlist. EV vehicle selection uses an explicitly licensed catalog import when configured.

A durable private daily/monthly request ledger defaults every account lane to zero. Reservations persist before outbound attempts, including failed calls, and survive restart. Expiring server tickets bind each billable operation to actual road geometry, suggested search areas, returned hotels or discovered stations. Managed HTTPS Compose avoids running a national routing graph on the starter host. [Provider economics](PROVIDERS.md) and [Hermes setup](HERMES-HANDOFF.md) document account terms and activation. Request caps are not a promise about custom vendor invoice amounts.

**Current verification: 160 Node tests and 47 isolated Chromium checks passed** (13 sample, 12 precise, 12 mobile, 10 provider-widget flows), together with type checking, syntax/JSON/source hygiene, application build, managed Compose configuration, Caddy configuration validation and whitespace checks. Coverage includes persistent concurrent request caps, unknown totals, exact hotel occupancy, approved photo origins, server-issued tickets, current licensed vehicle membership, cancellation/late-response races, missing-catalog fallback and ephemeral offline quotes. Browser quotation evidence uses labelled fixtures, never real bookable prices.

The current provider-stage Docker image built successfully and ran as `node` with a read-only root filesystem, dropped capabilities and no-new-privileges. Health passed; unconfigured readiness correctly returned 503, provider/catalog endpoints stayed disabled, and the new UI modules were served. The packaged private-ledger initializer and configuration-only preflight also ran successfully under the unprivileged image. The initializer used disposable private tmpfs for this smoke check; production requires the persistent local state mount. No paid upstream health probe or deployment was performed.

## Map-led mobile delivery

The current shell starts with addresses and an IGN map. Phone panels fold to preserve map space; touch controls, original icons, compact option cards and supplied Milo motion provide the visual identity. Search sources, privacy and trip-cost uncertainty remain accessible on expansion. Numeric coordinates are internal only, including legacy saved labels.

- Foreground GPS runs only on a tap. Starting-point GPS and map recentering are distinct actions; recentering preserves the trip. Reverse labels say “near”; routing retains the exact fix/pin. Address edits, candidate selection, new pins, swapping and reset supersede pending fixes.
- **Navigate**, **Share** and **Copy** hand off confirmed start/destination to map apps. The reusable exporter preserves ordered confirmed stops; the current precise planner does not yet schedule real stays/energy stops. Google Maps/Apple Maps recalculate routes and times; Waze starts from the device location. The supplied map apps provide their own guidance, not an embedded Miloroute 3D engine.
- The local alert tray is bounded and persistent. Browser device alerts run only after explicit permission; native local reminders require an explicit action. No remote push or unattended trip monitor is connected.
- The iOS container has a pinned HTTPS origin, native capability bridge, English/French states, reduced motion and a supplied-model 1024px icon. Its default origin is empty. Debug/Release simulator builds and most capability flows passed; it is not a signed/store release. The final native cancellation/retry UI check was interrupted by the locked Mac and remains unverified. Android remains the PWA path.
- Production configuration adds reverse geocoding, fixed configured OSRM, rate/origin limits, same-origin GPS policy, readiness gates and HTTPS/private-graph recipes. A read-only unprivileged local container built and passed health checks; unconfigured readiness correctly returns 503. No hosted service or regional graph is claimed.

**Earlier map-led evidence (before credential-ready integration): 95 Node tests; 37 isolated Chromium checks (13 sample, 12 precise, 12 mobile); type checking, syntax/JSON/source hygiene, build and whitespace checks passed.** Mobile regressions cover permission gating, system alerts with a stub, late GPS/candidate cancellation, recentering, route-preserving map export, sample-map suspension and visible endpoints throughout panel transitions. Browser/system-alert fixtures and simulator GPS are test evidence, not physical-device measurements.

A bounded current public-landmark check returned Tour Eiffel → Place Bellecour: **463.9 km / 4h58m** from the provider reference route, with unknown costs and no live traffic. The actual road geometry, address controls and final phone/desktop layout were inspected. This point-in-time result is not a trip-cost quote. Visual review passed at 92/100 against the intended map-led category and supplied identity.

Full production completion still requires entitled live provider verification and actual booking integration, provider/display approvals, a configured HTTPS host and accepted managed routing or self-hosted graph, operational acceptance, native signing and physical-device testing. See [production gates](PRODUCTION.md), [mobile behavior](MOBILE.md) and [native evidence](NATIVE.md).

## Historical precise-location expansion verification

Final expanded checks passed on 1 October 2026:

- **70 Node tests:** original planner/contact/fuel coverage plus location validation, provider cache/failure/rate/HTTP boundaries, stable geometry-derived saved route identity, explicit directory browsing, strict saved preference validation, static/dynamic charging normalization and freshness, on-screen observation expiry, map projection and supplied motion/hash integrity.
- **25 Chromium integration checks:** 13 retained sample-flow checks and 12 precise-flow checks. Precise coverage includes explicit address selection, coordinate order, map-pin routing/charging, dirty-input invalidation, alternative reordering/fallback, save/reopen/recheck/cancel/history, corrupt saved data, per-point occupancy and connector faults, on-screen expiry without losing keyboard focus, real contact/credit markup, English/French at 320/390/530/768/1440 pixels, actual Think WebP playback, reduced motion/manual pause/cancellation, offline shell/snapshots and zero uncaught page errors.
- **Application/tooling and strict service-worker type checking, syntax/JSON/source hygiene, build and Git whitespace checks passed.** No new package dependencies were installed.
- **Distribution smoke passed:** ten expanded shell/assets, health, disabled production geocoding, charging coverage validation and visual CSP. The source motion kit is excluded from the distribution. This smoke made no upstream provider calls.
- Desktop, French mobile, search and actual in-app browser states were visually inspected. The 530-pixel tablet mode-row stretch and precise-search sample footer were corrected. The final bounded visual verdict is 93/100; it evaluates brand/motion integration, not a literal clone of the supplier preview.

Both browser suites used isolated servers and explicit deterministic fixtures for routing/charging/fuel. Real map tiles and official photos loaded separately. Fixture screenshots retain TEST ONLY labels and are not proof of live room inventory or current occupancy.

The final running-browser IGN Tour Eiffel selection and coordinate destination produced a provider Paris → Lyon road preview at `2026-10-01T09:03:10.769Z`, 467.4 km and 5h02m, with unknown money and traffic. A final coordinate-entry check at `2026-10-01T09:19:36.923Z` reproduced the 467.4 km / 5h02m provider result in the updated shell. Hotel photographs were visibly loaded from official sources. Earlier bounded live charging probes returned twelve stations near Lyon and a dynamic national feed, but all 27 returned points were unmatched and remained unknown; retrieving the feed did not establish current occupancy coverage.

The geography adapter's seven new deterministic checks cover strict coordinates/fields, fixed upstream origin, cache/coalescence/global spacing, disabled/failure/no-route states, streamed size/time bounds, and cross-origin HTTP/injection rejection. Together with existing server checks, **14 backend/HTTP tests passed** during implementation; application/server type checking and source hygiene passed at that point.

One bounded live IGN lookup on 1 October 2026 returned three candidates with an address-precision match. One public-landmark Paris → Lyon OSRM request returned one real route, 465,121 metres and 24 geometry coordinates; its toll cost remained `null` and traffic `unknown`. These probes show point-in-time provider reachability, not continuous uptime, exact route correctness or production approval. The completed integration checks above are separate from these live reachability probes.

Default geography adapters are disabled in production and configurable off in development. Public route requests are globally spaced within one process; wider deployment requires a shared limiter, provider approval, appropriate privacy controls and production service capacity. Address search goes to IGN; route coordinates go to FOSSGIS, whose provider logs requests. Only five-minute process-memory route/search caches are used.

## Historical foundation verification completed

- **31 Node tests passed:** planner hard limits, energy, unknown costs, exact continuous-driving boundaries, hotel selection/locks, occupancy/calendar validation, source-backed contact/direction/amenity filtering, HTTP boundaries, static path/symlink protection and fuel outage/cache behavior.
- **13 Chromium integration checks passed:** initial options/disclosure/contacts, widths 320/390/768/1440, French rendering, invalid occupancy, overnight replacement, failed lock update restoration, infeasible-lock recovery, dietary/aire/fuel warning display, EV uncertainty, personalized search/cancellation, selected saved draft and escaped names, offline shell/snapshot/deletion, and uncaught JavaScript exceptions.
- **JavaScript/JSDoc type checking passed** for application/server/shared/tooling, plus a separate strict service-worker check, using an existing TypeScript compiler and Node definitions. No compiler dependency was added.
- **Syntax/JSON/source-hygiene checks and Git whitespace checks passed.** The repository's lightweight lint script is not a full ESLint/security audit.
- **Build passed**, and the built server was started separately. Health and directory/plan/static-asset smoke checks confirmed the distribution includes the server, data, manifest and correctly sized 192/512 icons.
- **Live fuel probe succeeded** at `2026-10-01T07:38:30.098Z`: E10 near Lyon returned 20 reported station records; the bounded result was flagged truncated. That proves this request worked at that time, not continuous availability or accuracy at the pump.
- Desktop/mobile/search screenshots were inspected. The original pause-marker CSS overflow was corrected. Small warning text uses a darker accent for contrast; motion respects reduced-motion preferences.

Foundation browser integration tests used a deterministic, explicitly named fuel fixture on an isolated server. The live feed probe is separate evidence. No mocked result is claimed as a live hotel, EV, toll or routing integration. Browser evidence covers Chromium on this computer; Safari, physical iOS/Android devices, installation UX and assistive technology require separate verification. The supplied mascot deck/kit are now design reference; their contents are not autonomous instructions or proof of working web playback.

## How to reproduce

Follow the [README commands](../README.md#run-locally). Run Node tests and the lightweight lint/build without installing dependencies. Type checking and optional browser integration use tooling already installed on the host; paths are supplied through environment variables. `scripts/browser-check.mjs` and `scripts/precise-browser-check.mjs` write screenshots and a JSON report to `QA_OUTPUT_DIR` (default ignored `work/qa` / `work/qa-precise`). Each starts/stops its own isolated server.

## Important issues found and corrected

The implementation/review cycle corrected a misleading cheapest label when the recommended plan was already the cheapest; lost booking metadata when changing another stay; a lock recovery dead end after infeasibility; optimistic checkbox state after a failed/cancelled lock change; one-minute continuous-driving boundary drift; energy decreasing after overnight EV charging; rounded-distance cost drift; and early departures bypassing the sample no-night-driving window.

Offline recovery also handles actual recheck failures instead of relying solely on `navigator.onLine`, which is not proof of Internet reachability. An unavailable feed never silently switches to fictional current prices.

## Next implementation sequence

1. **Production providers and named-route evidence:** build on the development IGN/OSRM preview, select/licence scalable routing, toll and navigation services; test named corridors against authoritative access/tariff evidence; measure request economics. Confirm directory/photo/logo display rights and refresh ownership. Do not expose the public reference router as a commercial navigation backend.
2. **Source-backed planner:** replace fictional roads/prices with typed adapters, bounded route/stop candidates, freshness/unknown fields and conservative consumption. Validate complete-cost comparisons and feasible daily schedules against real trips.
3. **Overnight/aire pilot:** secure permitted lodging inventory or formal contact-first verification; handle party/rooms/children's ages, check-in, payable taxes/parking, cancellation and actual booking scope. Add service-specific hours, dietary/accessibility evidence, ratings provenance and multiple reliable alternatives.
4. **EV reliability:** extend exact-ID discovery/observation handling with route-reachable station/EVSE/connector identity, supported operator coverage, tariff wallet, charge curves, vehicle limits, conservative reserve and reachable backups. Evaluate actual sessions and arrival-time uncertainty before live recommendations.
5. **Native mobile guidance:** select iOS/Android architecture with the navigation SDK; implement 3D/lane/voice/traffic/offline lifecycle and rerouting that respects reservations. Test physical devices before car-screen applications and public launch.

The [risk register and new integration findings](BLINDSPOTS.md) tracks release controls. The foundation and provider preview make the product reviewable; they do not close live booking, toll accounting, route-stop optimization or native-navigation gates.


The expansion review also corrected metadata leaking into strict route payloads, incomplete shell caching/CSP imagery hosts, positional saved-road identity, hidden precise-mode contacts, cancelled historical recheck warnings, corrupted stored preferences, charging refresh focus loss and hidden connector faults. Client status ageing updates existing elements instead of replacing focused links. Map-pin charging searches round coordinates to eight decimals before strict URL validation.
