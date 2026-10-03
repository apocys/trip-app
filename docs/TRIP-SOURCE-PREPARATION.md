# Prepare fresh stay and energy options

**Find stops for this trip / Trouver les arrêts du trajet** opens a compact EN/FR search on a fresh precise road. This is the source-preparation stage of Easy planning. It offers hotel and fuel/charging options for review; it does not select stops, assess a complete trip, book or establish a payable total.

## Deliberate, bounded discovery

The dialog reuses the original road and its already retrieved overnight areas. A same-day road needs no hotel query or guest declaration. For one or two missing nights, the traveller supplies a two-letter guest nationality and every child's actual age; blank ages never become zero. Existing confirmed stays retain their exact reservation, dates, party, contacts and position. Fresh retained hotel records are reused, with coverage uncertainty explicit.

Search makes at most two sequential hotel-rate requests and one energy-corridor request. The corridor can perform up to three underlying sampled-area queries under the existing server allowance. All validated returned hotel choices are retained; preparation never silently takes only the cheapest three. Provider truncation, missing points, unavailable/disabled providers and partial coverage remain incomplete. No hotel detail, toll, routing refresh, EV tariff/session or assessment request is made by this action.

Fuel discovery uses the explicitly declared supported grade; unsupported grades disable energy discovery before any source query. Charging uses the existing reported connector and minimum-power filters. These filters do not establish actual vehicle compatibility, access, opening or charger availability. The complete finite reported pool remains available in its original collector. Fuel rows without a current private price ticket remain read-only discovery; they cannot authorize a priced plan. Charging discovery never fabricates a session, arrival SOC, model, duration or tariff.

Already chosen energy stops and their explicit compatibility, durations and extra fees are preserved. Expired/lost previous choices receive a review message and cannot be silently replaced by fresh discovery. The user reviews those original controls before a new search.

## Publication and cancellation

Both helpers return detached batches. The host preflights all source collectors without mutation, then checks the complete captured input, original road/source deadlines and raw collector revisions immediately before committing. A rejected preflight publishes neither partial stay records nor a replacement fuel pool. Successful partial-provider results may publish their honest, independently usable discovery rows, without inventing missing sources.

Changes to route, dates, party, preferences, source choices or raw collector declarations revoke the pending batch. Cancellation, offline, page exit or any original source expiry prevent late delivery; the earliest completed hotel deadline also applies while energy is still being fetched. Deadlines are checked directly on Review as well as with a timer. Reopening captures new defaults and cannot import controls from the previous modal. Closing restores an enabled entry or the route-search action when source expiry disabled the entry.

Review stay options and Review energy options open the existing source selectors. Check trip inputs opens the existing departure review. None selects a source or triggers assessment. Source responses, tickets, guest declarations entered only for this search and prepared results remain transient; the v92 service worker adds five public shell assets and does not cache API authority.

## Verification and remaining gates

Run `node --test tests/stay-source-preparation.test.mjs tests/energy-source-preparation.test.mjs tests/trip-source-preparation-ui.test.mjs tests/live-planner-freshness.test.mjs`, then `scripts/trip-source-preparation-browser-check.mjs` using the existing Playwright runtime. The served fixture uses synthetic suppliers and the actual private road/source registries. It verifies same-day and one/two-night flows, all returned choices, original selector handoffs, preserved reservations/chosen fuel, EV discovery without tariff calls, missing guests, partial/disabled sources, cancellation, input changes, offline and original expiry, plus EN/FR 320/390px touch layouts.

[Source-search acceptance](assets/trip-source-preparation-verification.json), [release checks](assets/trip-source-preparation-release-verification.json) and [visual verdict](assets/trip-source-preparation-visual-verdict.json) record exact evidence and limits: 1,478 Node tests, 90 served browser groups, typecheck, 328-file source hygiene, build, 58 source hashes and all136 v92 shell assets pass. The new source-search acceptance contains22 groups and56 phone target checks; visual review is94/pass. These tests do not verify live provider accounts, physical GPS, native map reception, booking or a deployed service.

Timed restaurant discovery already works separately; it is not orchestrated by this new search. Full Easy and saved-profile one-click generation still require bounded meal integration, vehicle/session assumptions, complete-plan alternatives and explicit exceptions. The existing retained-source candidate engine still has its 24-candidate/eight-stop/zero-to-two-night bounds; source preparation does not widen them or claim global optimality. Permitted Google venue details, whole-trip cash/availability coverage, signed phones, account/operations and hosting acceptance remain on the [experience roadmap](EXPERIENCE-ROADMAP.md).
