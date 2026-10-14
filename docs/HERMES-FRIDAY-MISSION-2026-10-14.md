# Hermes execution handover — Friday 16 October 2026

Prepared Wednesday 14 October, Europe/Paris. This is the current execution entry point. The target is a usable, honest mobile beta by Friday, ahead of the owner's Saturday trip. Production is **not accepted or deployed**. Work through the remaining gates; do not treat this document as a completed release.

## Start here

- Repository: <https://github.com/apocys/trip-app>, branch `main`.
- Remote main verified at preparation: `db83f7ca582c31cefa2d2439a1e7cf41617bad22`.
- Latest runtime change: `2381876948d2e8a9fea9fe1e7e9717a07655b9cf`; the later commit adds evidence/docs.
- Working clone on this Mac: `/private/tmp/miloroute-friday-review-20261013`.
- Original checkout: `/Users/apocys/Documents/Codex/2026-10-01/i/work/trip-app`. Its Git metadata was iCloud-offloaded; use the working clone or a fresh complete clone. Do not repair it destructively.
- At handover, tracked files are clean; untracked `.omh/` exists. Do not delete another tool's state. Fetch and check remote main before edits, and preserve concurrent work.
- Read this file, [authentic-provider evidence](AUTHENTIC-PROVIDERS-2026-10-14.md), [Friday review](FRIDAY-RELEASE-REVIEW-2026-10-13.md), [Google details](GOOGLE-VENUE-DETAILS.md), [production](PRODUCTION.md), [release gate](RELEASE-GATE.md), and [roadmap](EXPERIENCE-ROADMAP.md). The older [handoff](HERMES-HANDOFF.md) contains reference recipes and explicitly historical packages/tunnels.

## Product contract

Miloroute helps choose a comfortable trip with sensible stops and understandable cost/time tradeoffs. Google Maps or Waze handles live driving. Keep the initial screen to From, To and one primary action. Guide optional decisions just in time: Trip → Choose stops → Ready. Preserve Skip, Back, useful partial results, draft recovery and optional reusable profiles.

The owner wants one explained recommendation and meaningful alternatives; vegetarian meal suggestions at actual meal times; motorway areas, hotels, food and refills with clear suitability; starting tank/battery and approximate range; favourites and personal ratings; visible authentic Google stars/count/attribution and toll estimates. Personal stars are distinct from Google reviews. Unknown prices remain unknown. A provider estimate is not a payable or travel-day guarantee.

Milo already has targeted interface motion, reduced-motion handling and frame-review evidence. Keep animations brief and helpful around loading/feedback. Friday effort should close real-provider, phone and clarity gaps rather than add an animation engine, voice assistant or embedded live navigation. Native SDK expansion, voice, hotel/EV coverage and richer social features remain later milestones.

## Delivered versus accepted

| Area | Delivered evidence | Remaining acceptance |
| --- | --- | --- |
| Progressive trip/profile UX | Route-first questions, skippable setup, recovery, local preferences, completion/profile invitation; review fixes integrated | Uncoached travellers and final signed-phone workflow |
| Road and precise addresses | Genuine app requests to IGN and OSRM; selected real addresses and two road alternatives | Production routing/source approval; destination entrance; no future traffic claim |
| Motorway/food discovery | Genuine Overpass result with seven options; reported nearby vegetarian fit; selection/comparison controls | Travel-direction entrance, detour, food hours/menu; current recommendation is not Google-ranked |
| France diesel | Genuine government-feed prices, timestamps and map markers through the app | Actual starting energy/consumption, reachable refill and final detours; future price unknown |
| Google details | Exact source-bound private mappings, isolated attributed UI Kit adapter, stale-view cancellation; disabled by default | Restricted account/key, genuine SDK loading, exact venue rating/count and phone acceptance |
| Tolls | Account-ready TollGuru adapter with unknown/disabled states | Authentic route/vehicle/payment-specific quote |
| Hotels and EV | Existing account-ready adapters and bounded planning mechanics | Authentic dated offers, complete tariffs/availability and wider live acceptance; defer from the diesel pilot |
| Navigation | External navigation/export and historical scoped device checks | Final signed package/origin, actual receiving Maps destination/order/start/return |
| Hosting/release | Managed Node/Caddy recipe, durable quota controls, automated gate | Owned HTTPS origin, live operations/rollback, current full gate, hosted CI and signed artifact |

Current runtime bounded verification: **3,141 Node tests**, lint575, both typechecks, build263 runtime files, six changed served assets, **19 Google browser groups**. Google browser data/SDK are explicitly synthetic. The genuine public-source pilot separately recorded five HTTP200 responses via app controls. See [current sanitized receipt](assets/authentic-provider-2026-10-14/verification.json).

Previous full gate: **3,131 Node tests / 593 browser groups / all46 suites**, clean `aab345dabfad5cbd3a636d4e5370b3597e2cc7c9`. [Receipt](assets/friday-review-2026-10-13/release-verification.json) and [lineage](assets/friday-review-2026-10-13/lineage.json). It predates the current runtime. Rerun on final bytes; do not reuse it as today's acceptance. A 9/10 target is a rubric, not an earned score or WCAG AAA certificate.

## Account handoff: what actually happened

The user authorized using their existing provider access and asking `@apocyshermesbot` for help. Account email and private evidence are in the local companion packet, not this public document.

| Provider | Observed account state | Next action |
| --- | --- | --- |
| Google | Signed-in Chrome account verified. New `Miloroute` / `miloroute` project form prepared, not submitted; it requires linking the existing Maps billing account. No key created. | Obtain the outstanding bounded billing approval or verify suitable existing project/access. Restrict APIs and browser referrers before activation. |
| TollGuru / MapUp | Google SSO returned `CANTSIGNUPWITHOAUTH`. Registration form requires a new password and terms acceptance. No account created. | Owner completes required registration/terms, or supplies existing authorized access; then obtain the actual API key/allowance. |
| TomTom | Existing email entered; sign-in awaits the owner's password. No login completed. | Owner completes sign-in or provides an existing suitable API key privately; verify restrictions/allowance. |
| Hermes | Default local profile was verified as `@apocyshermesbot`. Session `20261014_131740_291ad9` returned no usable credentials in bounded relevant stores. Google application-default authorization failed to refresh. | Dashboard access may still exist; absence from checked stores is not absence from the accounts. |
| Gmail connector | Not connected | It is not needed to finish the app; do not create a new integration merely for this handoff. |

No commercial call, new billing activation, subscription, password creation or production deployment occurred. A previous Google pilot question proposed a €5 spend **target**, low quotas and a restricted local key; it was not answered. This document is not that approval. Alerts and app view admissions do not guarantee an invoice ceiling. Reuse suitable existing access within its restrictions; resolve new financial/contract/password steps with the owner through the provider's supported interface.

## Ordered work and definition of done

### 1. Close provider access and select the pilot origin — P0, Wednesday

Use the existing managed stack first; choose an owned trusted HTTPS staging/beta origin and record who operates it. Do not reuse historical temporary tunnels/APKs as production. Keep all commercial flags off/caps zero until the actual access, source permissions and approved spend limits are established. Start with France diesel day trips; hotel and EV account activation are not needed for this acceptance.

Use TomTom routing or an owned licensed OSRM endpoint. Shared public reference routing is development proof, not production capacity. Restaurant/motorway discovery requires the adapter's **Overpass protocol** and approved aggregate capacity. A Google Places/Foursquare key is not a drop-in replacement for this endpoint. See [provider contracts](PROVIDERS.md) and [restaurant quota](RESTAURANT-BUDGET.md).

**Done:** private credentials/configuration, owned origin, documented restrictions and conservative limits; sanitized preflight; unsupported lanes remain visibly unavailable.

### 2. Prove Google stars and tolls through the real app — P0, Wednesday/Thursday

Google: create/reuse a dedicated restricted public browser key for the required Maps JavaScript/Places UI Kit use. Independently review each genuine Place ID against the exact source namespace, ID, canonical name/address and point. An area and its restaurant are separate identities. Use a handful of reviewed pilot venues first; missing source addresses cannot be replaced by guessed locality/nearby addresses. Registry schema: `fixtures/private-google-venues.example.json` is **TEST ONLY**, not a real mapping.

Prove the genuine SDK works with the current opaque iframe, CSP, allowed referrers/CORS and signed WebView. Show exact venue stars, review count and attribution in the provider component, including absent-rating/error states. If the boundary is unsupported, keep it disabled and implement/review a permitted design before expanding privilege. Current code does **not** copy Google scores into cards/ranking/history. Inline stars or a Google-ranked winner need explicit permitted access and a reviewed implementation; do not fabricate them from fixtures or scrape external search results.

TollGuru: request the actual selected route/vehicle/departure/payment scenario through app controls. Verify vehicle class separately from diesel type, route coverage, currency and fee scope. Preserve “unknown” on unsupported/error/expired cases. Google/route/toll credentials alone do not establish complete-trip costs.

**Done:** private real screenshots and provider receipts show actual stars/count/attribution and a correctly scoped authentic toll quote. Record missing fields and charges/counters; no mock transport in this live lane.

### 3. Make the owner's Saturday trip usable — P0/P1, Thursday

The precise itinerary and app-only reproduction are in the private companion. Load it through normal UI controls; select returned addresses, request the road and choose actual stops. Keep the first pause after2–3h separate from later lunch unless the actual timetable supports combining them.

Confirm exact travel-direction entrance/drivable access and detour before calling a motorway stop feasible. Verify vegetarian suitability, arrival-time opening and contact fallback. Explain why one suggestion fits, give meaningful alternatives, and state what quality evidence is missing. A nearby food tag is not proof it is reachable from that carriageway. Do not label the current recommendation “best Google-rated.”

Ask just in time for starting tank/capacity/consumption; retain useful partial planning if skipped. Compare reachable diesel options using reported price, reserve and route detour. Confirm party composition; three vegetarian diners does not prove total party size. Keep meal/toll/refill unknowns explicit until sourced or declared. Save, reopen, edit, and export the exact chosen stops to Google Maps.

**Done:** owner can complete the trip workflow through the app with authentic provider facts, clear uncertainty, selectable alternatives and correct Maps handoff. Private screenshots show From/To, road, alternatives/recommendation, selected stop details/Google view, toll/fuel timing and receiving navigation.

### 4. Fix remaining clarity/context defects — P1, Thursday

The current ordered provider review identifies these gaps:

1. Fuel opens a broad Explore surface with charging/directory cards. Scope it to the chosen task and distinguish source-returned route candidates from curated listings.
2. Returning from fuel to motorway search can retain the fuel-area map. Align visible markers/map with the active search without silently selecting a stop.
3. Check exact operator links; a generic brand link may lead to another motorway area.
4. Keep one active panel and one primary action; concise visual stop cards, understandable unknowns, and preserved draft/selection when cancelling or going Back.
5. Test authentic provider failure/expiry, unknown starting energy, no results and selection/recheck recovery; do not overload the route entry with provider/account controls.

Write a small cleanup plan before refactoring, protect changed behavior with meaningful regression tests, reuse existing helpers, preserve FR/EN and reduced motion, and add no dependency without the owner's request. Commit focused items using the workspace Lore intent/trailers.

**Done:** repaired issue receipts/screenshots on the final candidate, with no source authority or selection regression.

### 5. Freeze and run the full automated gate — P0, Thursday

Use full Git history; a legacy-worker regression needs `fc1d0d2:public/app.js`. The app has no Node dependency install step. Reviewed tools: Node22.23.1, TypeScript6.0.3, Node types26.4.1, Playwright1.62.1, full Chrome155.0.8059.40. Bundled Chromium in the previous receipt:151.0.7922.34.

**New drift observed14October:** local `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` reports155.0.8059.41. The current bundled Node types are25.9.5 and TypeScript is absent there. Locate the previously provisioned reviewed toolchain or deliberately verify/review any manifest update; do not suppress strict preflight or downgrade checks just to pass. `/Users/apocys/.SentinelOS/node/bin/node` still reports22.23.1. The current bundled Playwright reports1.62.1.

```sh
# In the chosen complete clone; paths must point to the reviewed existing tools.
export PATH="/Users/apocys/.SentinelOS/node/bin:$PATH"
export TYPECHECK_TSC=/absolute/path/to/typescript/lib/tsc.js
export TYPECHECK_TYPE_ROOTS=/absolute/path/to/node_modules/@types
export PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs
export QA_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/full/chrome
node scripts/release-gate.mjs full
```

The paths above are placeholders, not a runnable provisioned environment. Run the complete46-suite gate sequentially on frozen source, including real180000/300000ms reading checks. Keep Node concurrency1 and avoid parallel Docker/emulators/browser jobs on this Mac. Do not reduce test coverage/timeouts or run historical harnesses blindly. Keep failed receipts, fix a proven defect, freeze again and rerun affected/full gates as warranted. A core-only pass excludes browsers/typechecks and is not release acceptance.

GitHub dispatch previously returned422: “Actions has been disabled for this user.” Resolve that account restriction, then run Core contracts against the candidate SHA. A local pass is not a hosted CI pass.

**Done:** fresh complete receipt, unchanged source hashes, build/served parity, tool versions and exact candidate SHA; CI outcome reported separately.

### 6. Signed Z Fold, human usability and hosted operations — P0, Friday before release

Build/sign against the chosen trusted HTTPS origin using [native instructions](NATIVE.md); the ordinary Android build script's release output is unsigned until properly signed. Preserve existing beta/signing material privately, do not replace it silently. Exclude instrumentation, fixture certificates and QA code from the ordinary artifact. Record APK SHA256, version, signing identity, served source and origin.

On the owner's unlocked Z Fold: first consent/permission, fresh GPS with system Location on, denial/off/retry, keyboard/edit recovery, folded/unfolded/short screen, large text, background/process loss, notification schedule/cancel/tap, offline and live provider errors. Launch actual Google Maps with the exact destination/ordered stops and inspect roads/receiver labels/start/return. Do not infer this from an opened URL or browser fixture. Capture screenshots privately. Use [phone handoff](PHONE-NAVIGATION.md), [A/B protocol](PHONE-BETA-AB-TEST.md) and [Friday rubric](FRIDAY-RELEASE-REVIEW-2026-10-13.md).

Ask an uncoached traveller to plan, choose and change a stop, interpret missing costs, Save/Open and navigate. Record completion, errors and comprehension before claiming9/10. Android-first beta does not accept untested iOS behavior; explicitly defer iOS if that is the release scope.

On the actual host, verify HTTPS, liveness/readiness scope, source outages, spend denial, restart counter continuity, backup/restore and compatible rollback preserving the latest counters. Keep the app port private behind Caddy. Readiness200 means configured road-planner scope, not full product/upstream health. Record remaining failed/manual gates honestly.

**Done:** signed installable beta and HTTPS URL, physical provider/Maps/GPS evidence, human usability outcome and operation/rollback receipt. Publish production only when applicable launch gates are accepted; otherwise return the clearly scoped beta and concrete remaining blockers.

## Private configuration and state runbook

Copy `deployment/.env.example` into an ignored private config. The app does not automatically load `.env`: inject the selected configuration through deployment or explicit Node `--env-file` startup. Do not print config values or commit keys.

| Lane | Required configuration to review |
| --- | --- |
| Routing | `TRIP_ROUTING_PROVIDER=tomtom`, `TRIP_TOMTOM_KEY`, `TRIP_TOMTOM_ROUTING_ENABLED`, routing daily/monthly caps; or licensed `TRIP_OSRM_BASE_URL` |
| Tolls | `TRIP_TOLLGURU_KEY`, `TRIP_TOLLS_ENABLED`, toll daily/monthly caps |
| Restaurant/motorway | `TRIP_RESTAURANT_ENDPOINT`, source approval, restaurants enabled, motorway enabled, shared restaurant daily/monthly caps |
| Google | Browser key, venues enabled/approved, mapping file, separate admission file and daily/monthly/principal limits; account-level API/referrer restrictions and quotas |
| Production declarations | IGN usage, visual/source rights, privacy, owned domain and reviewed image digests; attest only after actual review |
| Persistent billing | `TRIP_PROVIDER_BUDGET_FILE`; preserve spend across restart/rollback |

Mapping parent0700/file0600 and state ownership must match the running Node UID; supplied container UID1000. All private files remain outside static/build roots. Google admissions and billing ledger are distinct. Restaurant/motorway share counters but have separate pacing lanes; the combined source capacity must be approved. Single-host filesystem budgets are not distributed enforcement.

Only for genuinely missing sidecars, stop every app instance, prepare owned private directories, and run as the app UID:

```sh
node scripts/init-provider-budget.mjs /absolute/private-state/budget.json
node scripts/init-google-venue-admissions.mjs /absolute/private-state/google-views.json --instances-stopped
```

Existing files are never replaced/reset to recover quota. Use documented migration only for the appropriate old version with all instances stopped. Restart/restore must preserve the latest spent counters. Then, with the real private environment supplied:

```sh
node --env-file=/absolute/private/provider.env scripts/provider-preflight.mjs
```

Preflight is a local configuration/state check, not a provider request or live identity/price certificate. Prove enabled lanes through app UI afterwards. Hard caps are provider attempts/admissions, not complete invoice ceilings.

## Private companion and evidence inventory

On this Mac, current ignored files live under `work/` in the working clone:

- `provider-accounts-20261014/`: owner0600 prepared `provider.env` with commercial flags off/no keys, account setup status, unsubmitted Google project screenshot, Hermes request/response and handoff receipt.
- `authentic-provider-20261014/private/`: actual app screenshots, provider response bodies and response/hash receipts for the personal pilot. No selected stops or departure-ready cost plan were saved.
- `hermes-friday-handover-20261014/`: private itinerary, copy/paste mission and handover archive prepared with this document. The owner must transfer this companion privately if Hermes runs on another host; GitHub does not contain it.
- Public sanitized evidence: `docs/assets/authentic-provider-2026-10-14/` and `docs/assets/friday-review-2026-10-13/`. Synthetic screenshots must remain labelled TEST ONLY.

Do not publish account screenshots, private trip details, raw provider payloads, credentials, signing keys or local logs. The private packet is not a credential handoff: no usable commercial key was found. Local browser sessions/paths may expire; reverify state before a write.

## Required final delivery from Hermes

Return the exact Git SHA(s), focused change list, supported beta scope, HTTPS URL, signed APK/version/hash and installation instructions. Attach current full-gate receipt, sanitized genuine provider proof, private phone screenshots for the owner, Maps receiving evidence, spending/counter continuity and rollback steps. List remaining gates by priority and owner. Update roadmap statuses only for outcomes actually accepted. Report whether anything was deployed and to which origin.

Do not finish with “everything is ready” if Google/tolls only have configured keys, the APK points to an old origin, sources remain reference-only or the phone workflow was not exercised. Deliver useful tested progress and the exact final account/device step needed from the owner.
