# Hermes account and deployment handoff

**Current execution packet — 14 October:** [Hermes Friday mission: account state, ordered work, commands, acceptance and private companion](HERMES-FRIDAY-MISSION-2026-10-14.md). Use this entry point to finish the Friday 16 October beta; the account blockers and toolchain drift are current, while the older package/tunnel records below remain historical.

**14 October authentic-provider update:** [Live public-source proof, motorway Google identity integration, ordered gaps and minimal Hermes activation](AUTHENTIC-PROVIDERS-2026-10-14.md). Actual app controls reached IGN, OSRM, Overpass and the French government fuel feed. Commercial toll/Google credentials and production acceptance remain missing. This runtime update supersedes the prior runtime for these changes; the earlier full-gate receipt remains historical.

**Current handoff — Friday 16 October candidate.** Start from the [13 October review](FRIDAY-RELEASE-REVIEW-2026-10-13.md), not the older APK/tunnel records below. The full automated gate passed on clean runtime `aab345dabfad5cbd3a636d4e5370b3597e2cc7c9`: 3,131 Node tests and 593 browser groups across all 46 suites. [Receipt and checksums](assets/friday-review-2026-10-13/lineage.json). No current owned production origin or signed package is accepted by this review.

1. Fetch `apocys/trip-app` main, including the 14 October authentic-provider update, and pin the proposed commit. The previous full-gate runtime `aab345dabfad5cbd3a636d4e5370b3597e2cc7c9` is historical; the new Google/motorway runtime has its own bounded acceptance. Repeat `scripts/release-gate.mjs full` using the recorded toolchain before release; do not substitute old receipts. The runner now serializes Node files to bound local RAM, and browser suites remain sequential.
2. Use the existing managed deployment recipe only after supplying the owned HTTPS domain, restricted approved provider credentials, exact Google venue mappings and hard spend caps privately. Do not put secrets in commits or browser bundles.
3. Motorway production discovery now reuses the durable restaurant attempt ledger and remains off by default. After source rights/capacity and the persistent quota are accepted, explicitly set `TRIP_MOTORWAY_AREAS_ENABLED=true` and check its `/api/providers` capability plus private `provider-preflight.mjs` output. Restaurant and motorway calls share the ledger but have separate process pacing lanes: source approval must allow their combined concurrency. Restart/rollback must preserve counters. Verify authentic results, complete supported toll/energy scope and missing-data behavior; configuration is not live acceptance.
4. Keep persistent billing/admission state across restart and rollback. Follow the initialization permissions and preflight below only for genuinely missing sidecars; never reset spent counters to recover service.
5. Build/sign for the actual HTTPS origin; record SHA and artifact hash. Accept the final physical Z Fold GPS/keyboard/fold/process-loss/notification/Maps workflow and uncoached usability. Capture the privately supplied real itinerary through the app with real providers; keep personal itinerary evidence separate from public receipts.
6. Resolve the GitHub account Actions restriction before relying on hosted CI. The workflow is active, but dispatch returned HTTP422, “Actions has been disabled for this user.” Then run Core contracts on the proposed main SHA; the local full-gate receipt remains the current automated proof.
7. Publish exact source/served/artifact/host identities, pass/fail receipts and remaining gates. Friday is go only after applicable P0 gates close, no unresolved P1 correctness defects remain, and all applicable live/device/operations gates are accepted. No automatic booking/payment is authorized by this handoff.

## Historical handoffs — do not deploy these old tunnel/package references

**Historical verified handoff — 5 October 2026:** [Highest-priority repairs](HIGH-PRIORITY-FIXES-2026-10-05.md), [remaining ordered roadmap](EXPERIENCE-ROADMAP.md), [source lineage](assets/high-priority-2026-10-05-accepted-lineage.json). **3,012 Node tests / 564 browser groups / all 43 suites**, lint across 537 files, both typechecks, 670 exact Git-archive fingerprints; actual Docker 3 checks / Caddy 67 checks. Four manual gate families and all six broad P0 gates remain open. No production service is deployed.

Copy-paste follow-up for Hermes:

```text
Repository: https://github.com/apocys/trip-app
Worktree: /Users/apocys/Documents/Codex/2026-10-01/i/work/trip-app
Branch: main
Accepted executable: 955f20cf7c797c7be55af2aa8acd4fca44bb2ba2
Release: v0.3.0-beta.2 (web/runtime qualification)
Receipt: docs/assets/high-priority-2026-10-05-accepted-release-verification.json
Receipt SHA256: e65e3f8d3125af0c9c8be1fcd5d6f2d6007fccafcb78cd0a8631145176916fd4
Evidence ZIP: Miloroute-beta2-controlled-evidence.zip
ZIP SHA256: 0d07a317f3a84d946a777abe506f8056cbbfbb620c153cc2e11b824508486895
Android asset: Miloroute-0.3.0-beta.1.apk, unchanged wrapper20261005
APK SHA256: 001c193ff02c58c7689fb9a278a20f47338e47f8d6d93e189215ea87def98470
Temporary beta origin: https://cite-scene-until-cattle.trycloudflare.com
This Mac/tunnel must stay running. No owned production origin is configured.
Native/package bytes are unchanged from064a66f7. Signed GPS/reminder/tap proof
covers that prior web runtime; current-web/iOS/receiving-map matrix remains open.

Read HIGH-PRIORITY-FIXES-2026-10-05.md, CAPABILITIES.md, PRODUCTION.md,
GOOGLE-VENUE-DETAILS.md, RELEASE-GATE.md and BETA-2026-10-05.md.
Use the managed EU-host recipe first; add OSRM only after measured need/coverage.
Local tested base images (review/update digests for the chosen staging host):
node@sha256:6c74791e557ce11fc957704f6d4fe134a7bc8d6f5ca4403205b2966bd488f6b3
caddy@sha256:6aeddd44c3078b0f9a35206472a11420648a79c184603ef95957d0a20044cb2b
Supply an owned trusted HTTPS origin and restricted approved provider accounts
privately. Start with providers disabled and zero caps; no automatic subscription,
booking/payment or paid probes. Record supplier/display/identity/privacy rights.
Stop ALL app instances before deliberate initial migration. Preserve spent
provider counters. Separate private Google mappings and view-admission sidecar
from billing state; app runtime UID1000 owns directory0700/files0600. Initialize
only a genuinely missing sidecar, as runtime UID, with:
node scripts/init-google-venue-admissions.mjs /state/google-views.json --instances-stopped
Do not replace/reset existing state. Google console billing quotas and browser
key/referrer restrictions are required; iframe admissions do not measure every
billable SDK event. Run provider-preflight.mjs with private configuration: missing
or exhausted sidecars must fail closed without spending.

Use /api/health for cheap liveness200; readiness503 is expected for unmet gates.
/api/providers and /api/readiness share bounded physical ledger reads; honor
busy503/Retry-After and physical drains. Do not extend source clocks, reset spent
attempts, invent taxes/fees, omit meals or count dining as overnight rest.
For any functional source/configuration change, repeat the full43-suite gate on
exact proposed bytes, including REAL180000/300000ms reading. Keep failed receipts.
Retain source/build/served parity, typed numeric corrections, stable stop identities,
separate walking handoffs and failed-charger qualification through main-app Apply.
One optional whitespace diagnostic at joint-hotel helper50 is recorded in lineage;
remove during the next qualified source edit without altering assertions.

Separately accept authentic complete party cash/timing, legal entrances/hours/hard
needs, genuine availability/tariffs/reachable EV backup and licensed Google details;
exact signed Android/iOS origins, GPS/alerts/fold/IME/process loss/cold taps and all
receiving-map parts/order/return; hosted TLS/hung work/load/privacy/restore/compatible
rollback preserving counters; uncoached supported and unsupported-shape travellers.
True two-night during-stay dining and fresh changed-host/restaurant cases stay open.
Rebuild/sign Android for the owned origin before broader distribution; protect
upload/beta keys privately. Provider credentials alone do not accept launch gates.
Report exact Git/artifact/host/signing/receiving-app identities, commands, PASS/FAIL,
spend/counter continuity, remaining blockers and whether anything was deployed.
```

**Previous local handoff — historical setup scope:** [readable setup and honest partial plans](EASY-READINESS.md), [ranked roadmap](EXPERIENCE-ROADMAP.md). **2,868 Node tests / 487 browser groups / all 30 mandatory suites**, lint across 497 files, both typechecks and matching build/served bytes. Accepted Git source parity is 623; the raw receipt was captured on dirty base ecac02b, not a clean-clone rerun.

```text
Worktree: /Users/apocys/Documents/Codex/2026-10-01/i/work/trip-app
Branch: main
Accepted executable: 064a66f79c856595979d27e3e6d2afd7392f86ae
Receipt: docs/assets/easy-readiness-2026-10-05-release-verification.json
SHA256: 90ac5754f96e5b24f076298b6e63e5ab9cac063bc884dc28f5a1eef3a65819d1
Read docs/EASY-READINESS.md, docs/CAPABILITIES.md, docs/PRODUCTION.md and roadmap.
Retain visible defaults, assigned country correction and actionable incomplete
trip states. Do not persist private review authority or renew source deadlines.
Use /api/health for cheap liveness; deploymentConfigured is null there.
Use /api/readiness and /api/providers for fresh configuration/capabilities;
shared physical ledger work returns 503 + Retry-After while occupied, including
after disconnect/deadline. Preserve original clocks, spent counters and drains.
Supply approved account configuration privately. Repeat the full 30-suite release gate gate on
exact proposed release bytes. Separately accept authentic complete cash/access/
hours/EV backup, supplier rights and quotas, signed phone GPS/alerts/fold/IME/
lifecycle and receiving-map order/return, traveller accessibility, hosted
migration/drain/privacy/restore/rollback. Stop all instances before deliberate
ledger migration and preserve spent counters. Credentials do not accept gates.
Report exact commit/artifact hashes, PASS/FAIL evidence, spend, blockers,
origin/signing/receiving app and deployment state. No production is deployed.
```

**Previous local handoff (historical clarity scope):** [scope](EASY-CLARITY.md), [ordered roadmap](EXPERIENCE-ROADMAP.md), [receipt](assets/easy-clarity-release-verification.json). **2,804 Node tests / 456 browser groups / all 26 mandatory suites**, with lint, both typechecks, build and 609 unchanged executable fingerprints.

Copy-paste follow-up for Hermes:

```text
Work in /Users/apocys/Documents/Codex/2026-10-01/i/work/trip-app, branch main.
Integrated executable commit: 79a0d71bd3974de6b4f8a5f3bbc4aec5f59f1aa3.
Receipt: docs/assets/easy-clarity-release-verification.json
SHA256 d92592e8cb002650c965e0353849c25d0472aa6e25a61c8d4feb683e63a65a59
Read docs/EASY-CLARITY.md, docs/CAPABILITIES.md, docs/PLANNING-SEARCH-LIMITS.md
and the current 48-item docs/EXPERIENCE-ROADMAP.md.
Retain primary correction, explicit energy inclusion, qualified dated duration,
provider timing basis, source clocks, spending and all required alternatives/meals.
Supply approved restricted provider credentials in private configuration.
Repeat the full gate on exact proposed staging/release bytes; then separately
accept authentic party costs, entrances/hours/EV backup, signed receiving-map
navigation/lifecycle, initial migration and hosted drain/privacy/restore/rollback.
Stop all instances before deliberate budget migration; preserve spent counters.
Run uncoached traveller acceptance; complete comparison and sourced one-stop
replacement remain implementation gates. Credentials alone are not acceptance.
Report exact commit/artifacts, commands, PASS/FAIL evidence, spend, blockers
and whether anything was actually deployed.
```

Before staging acceptance, run [the full automated release gate](RELEASE-GATE.md) with its recorded external toolchain. It installs no packages and strips provider credentials from fixture subprocesses. Keep authentic account/price, signed physical phone and operational evidence separate; core CI alone cannot approve release.

[Native text-size continuity](NATIVE-TEXT-ACCESSIBILITY.md) now handles Android font changes without recreating the open page and propagates iOS Dynamic Type through absolute text adjustment. The actual Android planner retains unsaved input through a system-font change/background return; genuine iOS WKWebView fixture checks retain input/focus at the largest category. Repeat on the real planner, exact signed artifacts and physical phones. One body-relative scale is not every native text-style curve; browser stress and simulator checks do not approve store readiness. [Earlier short-phone navigation coverage](NAVIGATION-ACCESSIBILITY.md) remains scoped to its recorded revision.

**Historical handoff, 3 October 2026:** consult the [capability matrix](CAPABILITIES.md) before configuration or release decisions. User approval resumed implementation of the review backlog; authentic source, signed-device and production acceptance remain open. The earlier stage notes below preserve historical scopes/counts and do not supersede that matrix. No account activation or deployment is established by this update.

[First guided Easy stage](GUIDED-TRIP.md) now connects the primary plan action to matching stop preparation and compact reviewed choices. Repeat the guided served check with authentic sources and signed phones; full profile/traveller acceptance remains open.

Repeat `scripts/address-locality-browser-check.mjs` and the [precise address checks](ADDRESS-CHOICES.md) on approved staging and signed phones. Confirm same-name railway/metro/parking choices, postcode/town, exact entrance points, keyboard selection, saved qualified labels and receiving navigation. Never reattach a phone, offer or direction by name alone after a label changes.

[Sequential Easy EV drafts](SEQUENTIAL-EV-DRAFTS.md) add an explicit up-to-two charging-stop choice. Both whole sessions use exact final-road arrival battery and time, with the first selected private session replayed before the second. The default remains one session; global station/order/target search, complete payable costs, authentic suppliers, signed devices and hosting remain open.

Read [EV arrival forecast](EV-ARRIVAL-PREVIEW.md). Repeat `scripts/ev-arrival-browser-check.mjs` on approved staging and signed phones: exact planned station, private-road SOC/date/clock, separate price request, fractional arrival above99%, vehicle/timing edits, held cancellation, offline and original expiry. Confirm the trip clock zone matches the actual station, provider vehicle/capacity/loss semantics and supported tariff minute. Arrival tariff applicability and availability remain unknown. Fresh automatic insertion and bounded final-road/session/meal stabilization now have synthetic acceptance, including the optional two-session branch. Repeat with authentic approved providers and signed phones; credentials alone do not establish acceptance.

[Generated Easy Google details](GOOGLE-VENUE-DETAILS.md) now retain exact original hotel, restaurant and qualified charging identities, with safe return to the exact card after language redraw. Repeat nested Close, offline/real source expiry, unchanged review/variant/Apply and missing/conflicting identity cases using `scripts/google-venues-browser-check.mjs` on approved HTTPS staging and signed phones. Google remains disabled by default; genuine SDK, restricted-key/CORS/referrer, rights/quota, account and device acceptance are open. No Google rating enters the optimizer or saved trip, and no production service was deployed.

Read [Easy no-refill and refill scope](EASY-FUEL-DRAFTS.md). Repeat enough-fuel, final meal-detour range failure, single-hotel variants and the refill-shifted lunch boundary on approved staging. The lunch boundary uses separate genuine comparison groups; every Apply must carry only its own group. Verify early source expiry between requests, unknown fees and unequal arrival inventory. The current public comparison protocol and three-candidate limit are unchanged; no private responses are merged. Multi-refill/global coverage, live provider prices and receiving-app acceptance remain open.

Read [safe app updates](APP-UPDATES.md). Run `scripts/app-updates-browser-check.mjs` with the existing Playwright runtime and retained full browser regressions. Updates must wait until every app client closes; do not add forced activation/reload or persist provider authority. Verify the EN/FR44px action, unsaved trip/keyboard focus, multiple tabs, offline shell, failed installation and visible Milo/Cancel on signed Android/iOS devices. The existing v104 client gains deferred worker activation before it gains the new action on reopening.

[Joint Easy drafts](EASY-JOINT-DRAFTS.md) now combine fresh timed meal alternatives with already reviewed vehicle/range/driving/rest declarations and retained qualified fuel or EV offers. New joint hotel alternatives use explicit departure/activity/rest/fees before dated meal discovery. Repeat `scripts/easy-joint-drafts-browser-check.mjs` and `scripts/easy-joint-hotels-browser-check.mjs` on approved supplier staging and signed phones. Verify unknown original purchase activity blocks generation, exact source quantities/expiry survive, no feasible reserve disables Apply, full cash stays unconfirmed where prices are missing, and the selected assessed timetable reaches the map and ordered external navigation. Broader energy coverage, live receipt coverage and deployment remain open. The v101 shell caches only public assets.

[Optional Google venue details](GOOGLE-VENUE-DETAILS.md) now has a disabled-by-default account-ready adapter. Exact reviewed identities open an attributed, isolated UI Kit view; no Google content is copied into ranking or history. Configure the private registry, restricted browser key and Google quotas, then verify genuine SDK/referrer/CORS and signed-phone behavior before activation. Current acceptance uses synthetic suppliers and an intercepted SDK; no live rating, paid activation or deployment is proven.

[Easy / Customize](TRIP-INTERFACE.md) now starts ordinary precise planning with addresses, map, timetable, source generation and stops. Run the served interface/profile acceptance on signed phones: switching preserves declarations, Check timing focuses the actual clock, and explicit detailed handoffs reveal their tools. Basic hotel/dated-meal alternatives are available; source-qualified energy/full cash, permitted Google venue details and production account/device gates still need acceptance.

Read [fresh stop preparation](TRIP-SOURCE-PREPARATION.md). Verify zero/one/two-night source discovery, all original hotel offers, actual guest nationality/child ages, preserved reservations and chosen energy, unsupported grades, partial/disabled providers and earliest-source expiry. One deliberate search is bounded to two missing-night hotel requests, one energy corridor and two current-timetable meal corridors (each up to three sampled feed calls). Verify packed/skip/outside-window cases, exact selected-meal preservation, actual clock recovery, all choices across dated window/area tabs and the shared provider pacing gap. New proposed nights/energy stops must not imply a revised meal timetable. Charging directory discovery makes no tariff request. Repeat the checked-in served acceptance on approved accounts and signed phones. This stage delivers discovery for review; integrated energy/full-cost Easy generation, permitted Google details and production activation remain separate gates. The v93 shell caches only public assets.

Read the [iOS GPS repair](NATIVE.md#ios-one-shot-gps-timing-repair--2-october-2026). Repeat delayed first consent/permission, fresh acquisition, approximate fixes, denial, global Location-off, cancellation/background and immediate retry on a signed physical iPhone. Current policy/served/simulator proofs do not establish real GPS. The plugged iPhone needs usable signing and a reachable trusted HTTPS origin before installation.

The [actual iOS GPS permission/callback acceptance](NATIVE.md#ios-gps-consent-fresh-callbacks-and-cancellation--2-october-2026) now passes in an owned disposable iOS 26.5 simulator: delayed consent, first OS authorization, fresh Core Location callbacks, cancellation/background, immediate retries and actual OS denial. Its sensor positions are explicitly simulated. Use the checked-in fixture/XCTest and scoped sensor helper for reproduction; repeat the same flow on the signed phone before claiming physical GPS works.

Read [automatic trip options](AUTOMATIC-TRIPS.md) first. Configure the advanced liquid-fuel or EV profile before collecting offers, select hotel offer pools and at most two stations, declare service/rest/fees, then use Find trip options. Verify the complete bounded universe, private source deadlines, neutral unknown-cost cards, Keep/Apply and ordered navigation. The new `/api/itinerary-search` envelope is 262144 bytes in Node and Caddy; ordinary comparison stays 65536. The v74 shell caches no source authority. Repeat `scripts/automatic-trip-e2e.mjs` and `scripts/automatic-ev-trip-e2e.mjs` on approved staging and signed phones; broader discovery, variable nights, charging/rest overlap and receipt coverage remains open.

Read [combined nights and refills](JOINT-TRIPS.md) for the new Build overnight trips option. Configure the advanced profile before collecting offers, deliberately choose split fuel sources, declare each new night's activity/rest/departure/extra fees, then enable Include selected refills and place each pump. Build routes at most six times across both phases, globally paced; only complete final versions are retained. Run `scripts/joint-trip-e2e.mjs` with the existing Playwright runtime, then verify approved supplier quotes, true entrances/opening, full costs and receiving navigation on signed production-origin phones. The automatic flow now separately evaluates retained whole EV sessions and new hotel choices; broader global corridor coverage remains open. The v72 shell adds combined preparation without storing API responses or source authority.

Read [physical Android map handoff](PHONE-NAVIGATION.md) before signed-device acceptance. Debug phone Google Maps launch/road preview/return and absent Organic Maps feedback pass. Final receiving labels, multipart routes, Waze/installed Organic Maps and signed production origin still need verification. The public-point fixture and browser regression are reusable without provider accounts; never substitute their synthetic road for live supplier evidence.

[Split refills](FUEL-SPLIT.md) prepares one complete proposal from two to eight explicitly selected source stations and computes every mandatory quantity against private reported prices on one road. Existing and new stops together remain capped at eight; the whole sequence occupies one retained proposal slot. **Assess plan** precedes explicit Apply. Fees, activity and rest are declared per station. Two-stop arithmetic keeps its analytic reduction; longer sequences use exact integer-mL cumulative states with a 1,000,000-state cap. `search-limit` must show an unavailable result, without retaining partial proposals or claiming an optimum. Whole-trip costs, automatic station/order/night search and future payable prices remain unconfirmed.

Run `scripts/fuel-split-trip-e2e.mjs` with existing Playwright for the actual served app, ordered map/export and offline history. Repeat source expiry, context cancellation, unknown fees, preserved confirmed stays and the eight-total-stop boundary on approved routing and signed phones. The quantity endpoint makes no provider request, reprices final quantities privately and cannot extend original source deadlines. Two-stop response scope remains `selected-two-stop-reported-pump-estimate`; longer sequences use `selected-stops-reported-pump-estimate`. The v71 shell caches only planner arithmetic/assets; source authority and prices stay ephemeral.


The [hard trip budget](TRIP-BUDGET.md) now spans ordinary/advanced capture, source-bound assessment and saved preferences. Validate exact decimal/zero/blank input, local edits without automatic queries, matching retained caps, explicit Apply and legacy history. Legacy partial billing may reject known over-budget plans but cannot confirm whole-trip fit. The opt-in expense ledger adds a separately scoped complete declared/source estimate where every modeled payment is known; it cannot override source uncertainty or establish a payable receipt. Supplier activation remains separate.

Prepared **1 October 2026** for Miloroute. The provider foundation was published at `a39e7bd`; this handoff now includes the subsequent ordered-stop, selected-point fuel, charging-break, external navigation and secondary road-replay delivery. Take the final repository revision and record its SHA with `git rev-parse HEAD` when taking over.

This handoff describes configuration-ready adapters and a staging recipe. New paid-provider behavior was verified with fixtures, without credentialed account calls. No production service, API account, purchased subscription or booking was created. Sample data remains labelled. Account setup and any paid activation belong to the operator; **do not automatically accept contracts, add a payment card, purchase credits or subscribe**.

## Map interaction acceptance

Use [mobile behavior](MOBILE.md) and `scripts/discovery-focus-e2e.mjs` in both reduced and ordinary motion, alongside `scripts/planned-stop-map-e2e.mjs`. Check station/card focus, removal/offline fallback, short landscape, expanded address/card scrolling and initial Start pin enter/cancel without unintended searches. The route-ready Start/End pin checks cover pointer/keyboard cancellation with unsaved stays and pending stops preserved, then exact map selection and explicit road recheck. Open stay editors, short portrait and compact expanded landscape hide map actions until native sheet collapse; verify both presentations, actual stay Save and Navigate at 390×600, and map controls after collapse. Browser acceptance uses TEST ONLY suppliers and blocked imagery; physical-device behavior remains separate. Repeat with approved source records and real devices before release. Native Google Maps/Yandex Android and iOS MapKit remain the separate [planned SDK milestone](NATIVE-MAP-ROADMAP.md); this patch adds no SDK or subscription.

## Trip expense acceptance

Run `scripts/trip-expenses-e2e.mjs` and read [TRIP-EXPENSES.md](TRIP-EXPENSES.md). Verify expense-driven ranking before frontier selection, exact cash-cap equality, unknown declarations/source obligations withdrawing the estimate and recommendation, local edits cancelling late comparison/preparation, separate Apply and real offline history. Repeat with approved account evidence and physical phones. The declarations are shared whole-party/trip additions across prepared alternatives: review meal/parking/other changes after adding nights or changing travellers, and exclude source lodging, energy, tolls and existing stop charges. No provider price or booking authority is stored.

## Complete fuel proposal acceptance

Read [FUEL-JOURNEYS.md](FUEL-JOURNEYS.md) and run `scripts/fuel-journeys-trip-e2e.mjs` with the existing Playwright runtime. The actual served-app scenario exercises two reported station alternatives around a confirmed stay, exact minimum quantities, unknown fees, retained budget/windows, atomic preparation, separate Compare/Apply, expiry/cancellation and ordered navigation exports. Repeat on approved routing and actual phones; fixture evidence does not approve accounts, station access or production deployment.

Verify the primary Trip timing departure includes declared fuel/charging service separately from rest, including ten-minute service with zero rest. Optional, multiple, null or malformed purchase durations must withhold downstream clocks. Check saved/offline activity assumptions, legacy rows, stay departures and local edits without supplier requests. Joint results count the transaction duration once and still apply their independent rest/driving/window rules. A new road ticket cannot extend original fuel, hotel or retained-plan evidence. Preparation supports bounded selected station choices, including two to eight mandatory refills, without establishing complete corridor coverage, globally optimal station/order/overnight combinations or the complete cash bill.

## Android build handoff

The dependency-free Android container is implemented alongside iOS. Read [NATIVE.md](NATIVE.md#android-container--1-october-2026). Use the existing SDK 36/JDK 17 tools; the default debug APK has no configured service and the release APK is unsigned. Compile an approved exact HTTPS origin/host after staging is hosted. Debug-only fixture CA/instrumentation are excluded from release. [Unsigned App Bundle packaging](ANDROID-BUNDLE.md) now passes actual validation and universal/static API 26/API 36 EN/FR APK generation; five generated APKs passed local-debug signatures, alignment, resource/code checks. Choose an unused release version, protect the operator upload key, sign the rebuilt AAB and complete Play/physical-phone acceptance separately. Emulator evidence covers startup/HTTPS/bridge, actual OS permission input, a simulated one-shot GPS callback, delivered local notification, sharing chooser/return and basic Organic Maps launch/return. Physical GPS accuracy, real share receipt, phone notification behavior and actual installed-map guidance still require acceptance. Do not reuse a fixture origin, CA or debug key as production configuration.

Android positive sharing acceptance now also proves chooser presentation, dismissal without transmission and a working native action after app return on the API 35 emulator. The opt-in scenario requires exact local HTTPS/debug fixture trust and an awake/unlocked verified emulator; ordinary runtime checks stay passive. The same scenario also verifies an actual HTTP 404 remains blocked and that a genuine native Retry tap recovers the page. Use [the fixture and reproduction recipe](NATIVE.md#positive-android-sharing-acceptance--2-october-2026), then verify the real production trip and completed share targets on supported physical phones. The fixture's public-landmark trip and screenshots do not prove physical GPS, notifications or installed-map launch.

Android GPS/reminder acceptance adds **98 assertions** on a newly created disposable API 35 emulator. Genuine native consent and Android permission sheets led to a simulated Eiffel Tower LocationManager callback and a matching actually posted local notification. The test used the existing inexact alarm, canceled its delivered notification and verified all test permissions denied afterward. It did not prove physical GPS, exact notification timing, background/locked-phone behavior or map-app launch. The fixture never enters ordinary builds. [Reproduction, screenshots and limits](NATIVE.md#android-gps-and-local-reminder-acceptance--2-october-2026).

The native Alerts tray now includes **Clear reminder**, available after reload and distinct from clearing the in-app alert list. Android 16/API 36 passed 175 genuine permission/simulated-location/reminder assertions. A fresh iOS 26.5 XCTest flow now proves actual first authorization, pending removal, reload/restart persistence, background delivery and delivered removal through production native handlers. It exposed and fixed an inactive-state race after permission approval; the final strict two-second foreground gate has fourteen Swift checks. Ordinary Debug/Release code images exclude QA instrumentation and loopback configuration. Verify both platforms on physical phones, including denial, notification taps, lock/power-saving conditions and installed-map handoff. GPS/map-app/signing/hosting gates remain open. [iOS proof and reproduction](NATIVE.md#ios-reminder-authorization-and-os-removal--2-october-2026).

## Recommended order

Run the [reverse-proxy boundary check](PROXY-ACCEPTANCE.md) before hosted acceptance. It exercises the actual Caddyfile and current server with a valid three-itinerary request, exact body limits, malformed requests and rate/origin guards using TEST ONLY records and no provider calls. Keep staging HTTPS and credentialed supplier checks separate.

Stay-search freshness acceptance now binds approximate daily areas, current hotel cards and details to the original road/source deadline. Expiry, offline state, same-ticket source edits and late supplier replies clear current results; cached hotel rates/details cannot gain a new lifetime. Exact fresh hotel quotes already retained for a selected itinerary keep their own original quote expiry. Run `scripts/hotel-freshness-browser-check.mjs` with the existing Playwright runtime plus the retained live/stay/itinerary suites before approving real supplier credentials. [Fixture evidence and boundaries](assets/hotel-freshness-verification.json); no upstream provider or physical-device acceptance is implied.

1. Receive the final repository revision and recorded test/build results. Read [PROVIDERS.md](PROVIDERS.md), [PRODUCTION.md](PRODUCTION.md), [VISUAL-SOURCES.md](VISUAL-SOURCES.md) and [NATIVE.md](NATIVE.md).
2. Agree the monthly spend envelope and provider display/cache rights. Start with IGN/PAN/government fuel plus TomTom routing. Keep hotels/tolls/EV prices disabled until their commercial use is agreed.
3. Prepare one EU server and a staging hostname, HTTPS, protected state directory and rollback. Use the managed stack without an OSRM graph.
4. Install credentials privately, leave all request caps at zero initially, and inspect local health/provider capability reports.
5. After explicit account/rights approval, assign small positive staging caps and enable one service at a time. Each deliberate smoke request may consume provider units. Reconcile the private ledger and provider dashboard.
6. Complete actual mobile/device, privacy, provider coverage, failure and rollback checks before production DNS/public traffic. Configuration readiness does not certify the full product.

## Ordered-stop acceptance before live activation

Numbered planned-stop pins and card pin actions now select the same stable ID locally, preserving reservations and pending input. Run `scripts/planned-stop-map-e2e.mjs` with the retained map/stop/driving suites, then repeat coincident places, reorder/removal, keyboard focus, 44px phone/source controls and map-app handoff on physical phones. [Contract and final fixture evidence](PLANNED-STOP-MAP.md); the public-address preview is development reference routing and does not establish production supplier or phone acceptance.

Run `scripts/trip-schedule-browser-check.mjs` for the new timetable. Use an explicit departure and pause lengths, then verify an overnight next departure, midnight, local DST gap/overlap conflicts, stay-date changes, local edits without requests, reordered/removed/new stop IDs and saved/offline/legacy drafts. Every event uses the selected Paris/Madrid/London/UTC zone; confirm the venue's own zone and check-in/opening rules separately. No verified rest, queue or charging overlap is inferred. Declared energy activity is included separately from rest; missing or ambiguous durations withhold later clocks. Timings persist only as whitelisted user inputs, including optional activity seconds, with calculated clocks regenerated from the currently selected road. The final v32 evidence is in [DELIVERY.md](DELIVERY.md#explicit-trip-timetable--1-october-2026). Test actual phone date/time keyboards before release.

The continuous-driving preference now checks every precise source leg, including the last leg. Add a pause inserts an explicitly confirmed address before that stretch's endpoint and invalidates the road. Run `scripts/driving-stretches-browser-check.mjs` alongside the retained suites. Check 90/120/150-minute preferences, a duration just above the limit, changed stop order, the eight-stop cap, daily-hours input without new requests, and offline historical labels. Planned stops do not establish rest duration or arrival/check-in time; confirm entrances, opening hours and actual breaks separately on the pilot corridor. Source/fixture evidence is recorded in [DELIVERY.md](DELIVERY.md#driving-stretches-and-planned-pauses--1-october-2026).

The delivered planner supports eight manually selected stay/break addresses, non-sandbox hotel Add stay, ordered OSRM/TomTom waypoints and per-leg driving-day checks. Rechecking a changed stop/order is deliberate; existing quotes are invalidated. Reservation notes are user-reported and local, with explicit guards for removal, unconfirmation, affected reorder and reset. Dates/party conflicts remain visible rather than changing a recorded reservation. Saved road/stop snapshots omit provider quote tickets and prices.

Run `scripts/stops-browser-check.mjs` with the existing Playwright setup alongside the four previous browser suites. Before the pilot, verify a real multi-stop corridor with approved routing, a non-sandbox hotel point/address, changed party/date warnings, offline historical reopening and all multipart Google links on actual phones. Check the native share sheet includes every part. This source stage has fixture evidence; it establishes neither booked inventory, physical-device acceptance nor a complete cent-level trip optimizer.

Each deliberate route recheck may consume one provider request; changing party/reservation notes alone does not need a new road calculation. Keep automatic paid searches off and measure actual per-trip calls before raising caps. The low-cost managed hosting recommendation and separate hotel/toll/EV commercial gates below still apply.

## Stay road comparison acceptance

Read [STAY-COMPARISON.md](STAY-COMPARISON.md). Confirm up to three sourced addresses/points, compare them on the same selected road and add a chosen stay at the explicit index. Validate the legal property entrance and actual phone handoff, then recheck roads/timetable/joint assumptions. Non-sandbox supplier points can be confirmed directly; address-only contacts require an explicit geocode choice. One deliberate comparison may consume up to three routing units; no hotel search is triggered by this action. Cached source expiry, partial failures, date/party changes, eight-stop capacity and external-map exports need staging/phone acceptance. The badge covers least added driving, not hotel price, quality, availability or whole-trip cost.

## Selected-point fuel acceptance

The government adapter needs no paid account. The UI now selects start/destination/ordered stop points and a grade, performs a deliberate bounded 10 km lookup, and optionally adds a reported station as a planned break. Legacy city searches use 20 km. Prices remain separate from whole-trip estimates; no purchase, guaranteed stock or verified entrance is implied. The separate explicit fuel-detour assessment estimates savings against user assumptions with toll differences unknown. Read the [API contract](../shared/README.md#get-apifuel), run `scripts/fuel-browser-check.mjs` and inspect fresh/old/shortage/no-data/stale/error results on the pilot corridor. Recheck the road after adding a station and verify map-app export on actual phones. Do not claim nationwide completeness from a twenty-record query.

## Charging-break acceptance

Charging searches now use an explicitly selected start, destination or ordered stop. Connector/minimum-power filters operate locally on actual points within the returned subset; changing filters sends no provider request and clears the old session selection/quote. Missing power never satisfies a positive power threshold. A sourced station with valid reported coordinates can become a planned break, requiring an explicit road recheck. Its bolt icon and exact point survive map export and saved-trip reopening; occupancy, tariffs and session tickets are not saved.

Run `scripts/charging-stop-browser-check.mjs` alongside the six retained browser suites. Before live acceptance, verify a pilot corridor's connector identity, actual usable power, vehicle AC/DC limits, entrance/access/hours and map-app destination on phones. Exact-ID current occupancy is an observation, not an arrival guarantee. This delivery does not calculate required charge, energy reserve, dwell time or reachable backup stations. Chargeprice remains optional and budget gated; adding/filtering a break makes no paid request.

## Accounts and commercial decisions

| Service | Operator action | Required evidence before enabling |
| --- | --- | --- |
| Hetzner | Select EU project/region and available CX23/CX33; approve billing, IPv4 and backups | Owner access, budget, recovery contact, protected backups and restore test. |
| Domain/DNS | Select controlled staging hostname and certificate contact | Correct A/AAAA records, firewall and domain control. No registrar purchase is assumed. |
| IGN/PAN/fuel | Review current source/dataset terms | Attribution, intended reuse and aggregate rate limits; no blanket rights from endpoint accessibility. |
| TomTom | Obtain application-owned API key | Commercial API terms, IGN-map route display/caching permission, applicable account allowance and approved limit. Freemium/PAYG accounts are single-user; do not assume team invitations. |
| LiteAPI / Nuitee Connect | Obtain sandbox first; request terms for read-only searches with phone handoff | Approval for the app's look-to-book pattern, public price/channel rules, photo/contact display rights and production key behavior. |
| TollGuru | Request France complete-polyline entitlement and quote | Custom transaction price, two-axle passenger-car coverage and payment/discount semantics. |
| Chargeprice | Request Miloroute commercial license, licensed station/CPO mapping and official vehicle catalog | Consumer tariff coverage, exact identity joins, vehicle import/display/persistence rights and explicit storage/cache exception where needed. Demo access cannot power a commercial release. |
| Google venue details (planned) | Evaluate Places UI Kit with a restricted application browser key and small quotas | Account/EEA terms, verified venue Place ID mappings, intact attribution, component billing and staging acceptance. Do not put ordinary Places REST ratings beside the IGN map or persist widget content in trip drafts. [Roadmap and cost controls](EXPERIENCE-ROADMAP.md). |

Primary references: [TomTom account/commercial FAQ](https://docs.tomtom.com/platform/documentation/status-and-support/faqs), [LiteAPI onboarding](https://docs.liteapi.travel/docs/getting-a-sandbox-key), [LiteAPI fair use](https://docs.liteapi.travel/reference/api-pricing-usage-costs), [TollGuru polyline pricing](https://tollguru.com/faq/toll-api-transaction-count), [Chargeprice access](https://chargeprice.github.io/chargeprice-api-docs/), [Chargeprice cache/display terms](https://chargeprice.github.io/chargeprice-api-docs/terms.html).

Store contracts and approval evidence in the operator's private system. Approval flags attest that review; credentials do not replace it. Never paste keys, licensed mappings, full environment files or personal route traces into issues, commits, chat reports or screenshots.

## Configuration inventory

Copy `deployment/.env.example` to private, ignored `deployment/.env`; restrict it to the owner. Values below describe settings, not actual keys.

| Environment setting | Meaning |
| --- | --- |
| `NODE_IMAGE`, `CADDY_IMAGE` | Audited images pinned by digest. `OSRM_IMAGE` is needed only for the separate self-hosted stack. |
| `APP_DOMAIN`, `ACME_EMAIL` | Controlled deployment hostname and certificate administration email. |
| `NODE_ENV=production` | Disables development reference routing and enables production protections. Managed Compose supplies it. |
| `TRIP_IGN_USAGE_APPROVED=true` | Attests completed IGN usage review; required for production address/road lane. |
| `TRIP_VISUAL_RIGHTS_APPROVED=true` | Attests rights for the displayed datasets/photos/logos. |
| `TRIP_PRIVACY_APPROVED=true` | Attests deployment-specific privacy review. |
| `TRIP_TRUST_PROXY=true` | Use only behind the supplied private Caddy proxy. Never expose the application port. |
| `TRIP_PROVIDER_BUDGET_FILE=/state/budget.json` | Existing private persistent local request ledger. |
| `TRIP_ROUTING_PROVIDER=tomtom` | Select managed routing; `osrm` selects the alternative. |
| `TRIP_TOMTOM_KEY` | Server-only application routing key. |
| `TRIP_TOMTOM_ROUTING_ENABLED=true` | Explicit TomTom activation, still subject to the ledger/caps. |
| `TRIP_LITEAPI_KEY` | Server-only hotel key. |
| `TRIP_LITEAPI_ENV=sandbox` or `production` | Explicit matching hotel environment. Current guard: `sand_`/`sandbox_` versus `prod_`; verify issued prefix rather than weakening the environment separation. |
| `TRIP_LITEAPI_READ_ONLY_APPROVED=true` | Required for production hotel searches after the provider approves this app's read-only/contact-handoff use. Sandbox does not establish production permission. |
| `TRIP_HOTELS_ENABLED=true` | Enables read-only rates/details, never booking/payment. |
| `TRIP_HOTEL_IMAGE_HOSTS` | Comma-separated operator-approved HTTPS photo hostnames. Set only hosts with verified supplier display rights; unknown hosts remain without a photo. |
| `TRIP_TOLLGURU_KEY` | Server-only complete-polyline toll API key. |
| `TRIP_TOLLS_ENABLED=true` | Enables supported route toll quotations. |
| `TRIP_CHARGEPRICE_KEY` | Server-only licensed EV tariff key. |
| `TRIP_EV_PRICES_ENABLED=true` | Enables charging session quotes subject to commercial/mapping/cap checks. |
| `TRIP_CHARGEPRICE_COMMERCIAL_APPROVED=true` | Attests agreed commercial use, display and needed data storage/cache rights. |
| `TRIP_CHARGEPRICE_MAPPING_APPROVED=true` | Attests explicit permission for the persisted licensed station mapping. |
| `TRIP_CHARGEPRICE_CACHE_APPROVED=true` | Optional attestation of an explicit server-cache exception. Default quote cache is zero; leave false without written permission. |
| `TRIP_CHARGEPRICE_STATION_MAP_FILE` | Absolute private path to exact licensed station/CPO mapping; use a file in the protected state directory. |
| `TRIP_CHARGEPRICE_VEHICLES_APPROVED=true` | Attests contractual permission to import, persist and display official Chargeprice vehicle records for Miloroute. Required with commercial approval for the local vehicle list. |
| `TRIP_CHARGEPRICE_VEHICLE_CATALOG_FILE` | Absolute private path to the approved vehicle catalog. Managed Compose fixes this to `/state/chargeprice-vehicles.json`. |

Paid request settings are **zero by default**:

```dotenv
TRIP_ROUTING_DAILY_LIMIT=0
TRIP_ROUTING_MONTHLY_LIMIT=0
TRIP_HOTELS_DAILY_LIMIT=0
TRIP_HOTELS_MONTHLY_LIMIT=0
TRIP_TOLLS_DAILY_LIMIT=0
TRIP_TOLLS_MONTHLY_LIMIT=0
TRIP_EV_DAILY_LIMIT=0
TRIP_EV_MONTHLY_LIMIT=0
```

Each activated paid service needs valid credentials, its explicit enable flag, both positive caps and a readable/writable valid ledger. Production hotels additionally require read-only-use approval; EV quotes require commercial approval, mapping approval and exact mapping. EV quote submission also requires an available approved vehicle catalog: the server rejects any vehicle ID absent from its current authorized list before invoking the price adapter or reserving a paid EV request. The local vehicle-list request itself makes no paid provider call and consumes no provider request budget. Setting only a key does not authorize requests. Leave unused flags false and caps zero. Avoid arbitrary client-supplied upstream URLs; use the implemented provider factories.

Optional kill switches: `TRIP_GEOGRAPHY_ENABLED=false` disables address/reverse/road lookups; `TRIP_DYNAMIC_CHARGING_ENABLED=false` disables the national dynamic feed. `TRIP_REFERENCE_ROUTING_ENABLED=false` blocks development reference routing. The default government fuel lookup is reported data, not a paid station-price license.

## Private state and spend guard

The ledger reserves one attempt **before** an upstream call. Failures, timeouts and invalid upstream responses still consume a reservation. Periods use UTC, so daily/monthly resets follow UTC dates. A missing, invalid, inaccessible or locked ledger fails closed. Cached/coalesced requests may avoid new calls only where the adapter supports them and the license permits caching.

This is a request-count guard on **one host with a private local filesystem**, not a distributed/NFS database or a guaranteed invoice cap. Providers may bill several units per call, alter allowances, or charge add-ons. Never zero or replace the ledger to bypass spent usage. Retain it across deployment/restart and reconcile it with the provider's account dashboard.

Managed Compose binds `deployment/state` to `/state`, fixing the ledger to `/state/budget.json`, station mapping to `/state/chargeprice-stations.json` and vehicle catalog to `/state/chargeprice-vehicles.json`. Standalone Node uses the operator's absolute paths instead. On Linux, the application runs as UID/GID 1000; state must be owned by that user. Directory mode must be `0700`; ledger, licensed mapping and vehicle catalog must be `0600`. Keep the directory, imported catalogs, mapping and secrets out of Git and public backups.

Initialize **once with every app instance stopped**, from repository root on the Linux host:

```sh
sudo install -d -m 0700 -o 1000 -g 1000 deployment/state
sudo -u '#1000' node scripts/init-provider-budget.mjs "$PWD/deployment/state/budget.json"
```

The CLI requires an absolute path and refuses to overwrite an existing file. If UID 1000 has no suitable local account, run initialization under the equivalent application identity; do not initialize as root and leave a root-owned ledger. Docker's mounted path remains `/state/budget.json`, distinct from the host path above.

For the private-OSRM recipe, licensed files retain the read-only `deployment/provider-state` mount; the restaurant ledger uses a separate writable `deployment/budget-state` directory mounted at `/budget`. Initialize that directory once instead, under the same stopped-process and ownership requirements:

```sh
sudo install -d -m 0700 -o 1000 -g 1000 deployment/budget-state
sudo -u '#1000' node scripts/init-provider-budget.mjs "$PWD/deployment/budget-state/budget.json"
```

Restaurant production now additionally requires positive `TRIP_RESTAURANTS_DAILY_LIMIT` and `TRIP_RESTAURANTS_MONTHLY_LIMIT`, sharing this ledger. The effective daily cap never exceeds 38 attempts; fresh cache hits/coalesced queries do not reserve again. Missing/exhausted state fails preflight without upstream probing. [Contract and verification](RESTAURANT-BUDGET.md).

After a restaurant row is written, **pre-change binaries reject the whole ledger**, disabling all its paid lanes. Choose a compatible rollback artifact and preserve the latest counters; deleting the new row or restoring a lower-usage file is not an acceptable downgrade workaround. Live rollback rehearsal remains open.

A crash can leave `budget.json.lock`. Stop all application processes before inspecting a stale lock; preserve counters, verify no holder remains, then remove only the stale lock directory as the ledger owner. Do not delete the ledger. Restore/rollback must not restore lower spent counters; keep the latest ledger rather than roll it back with the application image.

### Licensed EV mapping and quote inputs

The private map has `version: 1` and a `stations` object keyed by the exact station ID used by the app. Each station contains:

```text
network: Chargeprice CPO UUID
coordinates: [longitude, latitude]
country: "FR"
chargePoints: [{plug: "ccs", powerKw: 150}]
sourceUrl: verified HTTPS identity/provenance record
verifiedAt: "YYYY-MM-DD"
```

Use actual contract-approved identifiers and supported connector values, not these examples as deployment data. Validate that the app station ID, coordinates and CPO identify the same physical station. Retain the contract's refresh/retention requirements; do not treat a dated map entry as proof of present price or charger availability.

The app's EV quote input is `stationId`, provider `vehicleId`, `socStart`, `socEnd`, `startTimeMinutes`, and optional explicit `tariffIds`, `maxMonthlyFees` and `language` (`en`/`fr`). Vehicle and tariff IDs must come from entitled provider catalog data. Only select membership tariffs the user can actually use; no automatic cheapest-membership substitution. The modeled state-of-charge change and provider vehicle assumptions are not a guaranteed charging duration or final invoice.

### Official vehicle catalog and normal selection

Import the catalog provided under the Chargeprice agreement; no guessed endpoint, invented vehicle UUID or make/model-to-ID inference is used. Obtain explicit rights to import, persist and display the records before setting both `TRIP_CHARGEPRICE_COMMERCIAL_APPROVED=true` and `TRIP_CHARGEPRICE_VEHICLES_APPROVED=true`. This vehicle permission is separate from station mapping and quote-cache approval.

The exact JSON schema is illustrated below. **Placeholders are not deployment data**: replace them with the imported official records and genuine verification date/source.

```json
{
  "version": 1,
  "verifiedAt": "YYYY-MM-DD",
  "sourceUrl": "https://api.chargeprice.app/provider-approved-catalog-source",
  "vehicles": [
    {"id": "<official Chargeprice vehicle UUID>", "label": "<make, model and battery variant>"}
  ]
}
```

Only the four shown catalog fields and each vehicle's `id`/`label` are accepted. Import unique official UUIDs with meaningful human labels, ideally including make, model and battery variant; labels are limited to 120 characters. The catalog is limited to 5,000 records and 512 KiB. `sourceUrl` must be HTTPS on an allowed official Chargeprice host (`chargeprice.github.io`, `chargeprice.app`, `www.chargeprice.app`, `api.chargeprice.app`, `chargeprice.net` or `www.chargeprice.net`) with no credentials, explicit port, query or fragment. Use the source genuinely associated with the licensed import, not the illustration above.

The catalog file must be a regular file owned by the application user with **exact mode `0600` and one hard link**; symbolic links are rejected. Publish refreshed validated files atomically as that owner. `verifiedAt` must be a real calendar date, not in the future, and no more than **366 days old by UTC date**. Refresh sooner if the contract or corrected vehicle data requires it. Missing, unapproved, malformed, unsafe or stale catalogs return no usable choices. Record the import/approval evidence privately; a freshness check does not establish the commercial license.

On the first explicit opening of the EV quote panel, the browser requests `GET /api/ev/vehicles` without parameters. This serves the approved local file, without a provider API call, key, GPS request, provider-budget reservation or server memory cache. The normal UI presents human vehicle names in a select control, so drivers do not enter raw vehicle UUIDs. Until a usable list loads, quote submission stays disabled; direct API requests must also use a vehicle in the server's current authorized catalog. After installing/correcting a catalog, reload the page to make a new initial catalog request. Optional tariff IDs remain advanced inputs requiring verified membership; they are not guessed from vehicle names.

## Managed staging deployment

Use `deployment/compose.managed.yaml` for app+Caddy. The separate `deployment/compose.yaml` adds private OSRM and is a later benchmarked alternative; its graph/image settings do not belong to this managed deployment.

Keep the proxy's 35-second response-header timeout aligned with the bounded comparison of up to three sequential eight-second toll requests plus budget-lock waits. A shorter proxy deadline can hide the response while provider attempts have already been reserved. Cancelling a browser request does not refund attempted provider calls.

1. Install Docker/Compose and Node 22 for host initialization, or use an equivalent controlled Node runtime. Check current supported versions and audit image digests. Copy reviewed configuration privately without activating paid services.
2. Set DNS and permit only SSH administration plus HTTPS/HTTP ingress. Keep application/state/provider keys inaccessible from the public network. Restrict SSH and protect certificate backups.
3. Prepare state as above. Install only the licensed mapping and official vehicle catalog formats the EV adapters validate; do not derive identities by fuzzy brand matching, invent vehicle UUIDs or publish the private files. Verify catalog owner/mode/link count, provenance, current date and human battery-variant labels. Preserve import/license evidence privately.
4. Validate configuration without printing resolved secrets:

```sh
docker compose --env-file deployment/.env -f deployment/compose.managed.yaml config --quiet
docker compose --env-file deployment/.env -f deployment/compose.managed.yaml up -d --build
```

5. Inspect `GET /api/health`, `/api/readiness` and `/api/providers`. Health is cheap liveness with deploymentConfigured:null; readiness/providers expose fresh configuration/capability state through one shared physical ledger-read slot. Busy returns 503 + Retry-After and remains occupied after caller cancellation until actual settlement. They do not make paid external probes or prove upstream health. Readiness may pass for the road-planner-with-external-navigation scope while `fullProductReady`/`productionReady` remain false. Run the configuration-only preflight within the configured container:

```sh
docker compose --env-file deployment/.env -f deployment/compose.managed.yaml exec app node scripts/provider-preflight.mjs
```

Preflight reads local budget state and the authorized catalog, reports catalog status/count and budget details without credentials, and fails enabled EV configuration with an unavailable catalog. Check for a nonempty model list. With the initial zero caps or missing credentials, managed routing preflight/readiness is expected to remain not ready; do not turn on paid calls just to make that check pass. Preflight does not query commercial upstreams, verify entitlement, download/refresh the catalog, prove station mapping correctness or certify supplier health. Keep detailed local counters private; the public capability endpoint reports sanitized budget usability instead.

6. Check the vehicle panel first: its explicit open must serve the approved local list without consuming a provider request; an absent, stale or unsafe catalog must disable normal quote submission. After approved caps and entitlement, make a few deliberate staging requests through the application. Verify exact pins/addresses, route geometry/traffic metadata, toll currency/class, hotel dates/occupancies/fees, selected official EV model/battery variant, station identity and eligible session assumptions. Use a known toll-free and a known tolled road; check unknown and disabled results as well as successful ones. Account calls were not run by this implementation task.
7. Test denied permissions and external map-app exports, updates/offline UI, provider 429/outages, exhausted cap and restart counter persistence. Verify no precise locations or keys in Caddy/application logs; review provider data transfers in the privacy notice.
8. Run actual iOS/Android device and load checks, controlled image rollback, backup restore without resetting usage, TLS renewal and alerting. Record accepted provider/account costs and deployment revision before public release.

The service worker must not turn cached supplier inventory or tariffs into an apparent current offer. Phone handoff is available when a dated provider-reported/verified-source number exists; absent contact details remain unavailable. A telephone call is an external user action and does not create an in-app reservation.

## Navigation acceptance to finish

The chosen product scope hands driving to Google Maps or Waze; Apple Maps and basic installed Organic Maps links are alternatives. Test real confirmed multi-stop itineraries on supported phones: each Google part, every selected Waze destination and Apple/Organic Maps leg, browser/native opening, missing-app fallback, return and next-leg choice. The receiving app recalculates roads, times and toll preferences; Miloroute's polyline and trip prices are not transferred.

Organic Maps uses HTTPS v1 two-coordinate links in the documented parameter order. Both endpoints need confirmed coordinates, and the independently installed app needs appropriate regional maps. Reviewed native parsing does not establish v2 multi-point compatibility, so the app exports ordered legs. This is a simple external link, with no SDK, engine, binary-map reuse or installation; SDK/map redistribution licensing is not a launch prerequisite. See [API/compatibility decision](NAVIGATION-REUSE.md) and [mobile behavior](MOBILE.md).

A collapsed secondary control exposes labelled 6× replay of fresh provider roads/instructions, without GPS or rerouting. Continuous-GPS controller/native-watch code remains a retained prototype with no live-driving launch in the product UI; its physical/valid-native-fix gaps are historical prototype limits, not an external-navigation acceptance blocker. Routing remains needed for planning: account/coverage/rights checks still apply to managed TomTom or an operator-owned OSRM service, while public FOSSGIS routing remains development-only. No paid credentialed provider or production deployment has been verified.

## Budget to approve

At 1,000 trips/month, three TomTom route calculations per trip give 3,000 calls, within today's 20,000/month free allowance. CX23 + IPv4 + backups is approximately **€7.09/month ex VAT**; CX33 is **€10.69**. These are capacity assumptions, not load-test evidence. The three-call assumption concerns Miloroute planning/rechecks; route recalculation inside the chosen external app is separate and does not call our provider adapters. [Hetzner current prices](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/), [IP price](https://docs.hetzner.com/general/infrastructure-and-availability/ipv4-pricing/), [backup price](https://docs.hetzner.com/cloud/billing/faq/), [TomTom allowance](https://docs.tomtom.com/pricing).

Budget separately for an illustrative 3,000 hotel calls, 3,000 route-polyline toll calls and 3,000 charging-session quotes monthly. Their applicable readonly/custom/commercial prices require agreement; **the €7.09 subtotal excludes them**. Keep caps zero until those amounts are approved. IGN/PAN/fuel should retain their documented source limits and freshness rules rather than be replaced with paid duplicate feeds.

## Closure evidence Hermes must return

Return the delivered SHA, deployment hostname/revision, provider enablement and approval references, accepted billing units/caps, dashboard usage reconciliation, fixture suite/build result, deliberate staging smoke results, real-device/restore evidence and unresolved gaps. Redact credentials, full mapping data and personal locations. Mark absent evidence unverified.

Do not mark full production complete merely because credentials are installed. External map-app/ordered-leg acceptance, planner routing/display rights, booking/payment/reconciliation, cancellations/refunds, charger reservation, app-store release, identity/account sync and the complete trip-cost optimizer remain separate acceptance gates.

## Open-source navigation choice

The current decision is basic handoff to an installed Organic Maps app as an alternative to Google Maps/Waze, recorded in [NAVIGATION-REUSE.md](NAVIGATION-REUSE.md). No native SDK integration, fork, source copy or binary-map reuse is required for that link. The earlier native-engine assessment remains reference material; it does not impose a new licensing or embedded-navigation milestone on the approved scope. No upstream account, dependency, engine or app was installed by this stage.


Organic Maps absent-app guard (final integration): browser actions use the installed-app `om://route` format and keep the official Get-app link visible. The iOS bridge receives the fixed HTTPS universal link and uses `universalLinksOnly`, returning unavailable rather than opening an unrelated browser map; unavailable feedback appears inside the navigation dialog. A live desktop check of the provider's HTTPS `/route` fallback exposed an unrelated map, so that fallback is not used as a browser route preview. Installed-app handling and downloaded maps still require physical-device verification. No SDK or custom-scheme access was added to the native bridge.

Reported station map acceptance: run `scripts/discovery-browser-check.mjs` and `scripts/discovery-cluster-browser-check.mjs` with the existing Playwright setup. Check dense and coincident fuel/charging points, group counts against the returned subset, every individual address/badge, local Zoom, exact-point Show on map, open-list refresh/scroll, native dismissal/focus and landscape. Counts do not establish coverage or available inventory. Test a real selected point, fuel and charging searches, Show on map → marker → matching address card, both languages and supported phones. Confirm fresh/old price presentation, actual connector/power filters, cancelled/changed-point requests, partial upstream map tiles and return from map-app navigation. Discovery markers are reported locations, not verified entrances or trip-wide recommendations; no new provider account is needed for this feature.


Fuel detour acceptance: run `scripts/fuel-detour-browser-check.mjs` and inspect a real precise road plus a fresh government price search. Choose at most three stations, the insertion leg, litres, usual price, consumption and service/time assumptions, then explicitly Compare. Check positive and negative benefits, stay-on-route recommendation, unknown toll delta, unavailable/expired routing, cancellation and adding at the evaluated position. Existing confirmed stays must retain their relative order and metadata. These explicit routing calls consume the configured routing budget; no paid toll or hotel lookup is introduced. Account signing, source rights and full trip optimization remain separate gates. See [endpoint and calculation contract](../shared/README.md#post-apifuel-detours).

## Finite energy planning acceptance

`POST /api/energy-trip` and the Energy & range panel compare explicit finite purchases on fresh source-bound ordered roads, with capacity, arrival reserve, exact EV starting energy, additional pause time and fair final-inventory comparison. Manual prices remain assumptions. An optional reported fuel selector derives a subtotal from the exact station/grade ticket and preserves unknown extra charges. This account-free projection is shared by joint journey and selected itinerary comparisons; it makes no new paid request. Recommendations cover their stated finite scope, and whole-trip totals remain unknown. [Detailed units and API](../shared/README.md#post-apienergy-trip).

Before integrating live offers, bind every station/session to the routed entrance, exact compatible vehicle, arriving battery state and tariff window. Do not convert an exact-session quote into a universal per-kWh rate or assume charging overlaps a hotel stay. Retain all fees and missing components. Replace manual assumptions only with licensed, identity-bound evidence. Extend the state for actual calendars, venue windows, reservations, weather/range uncertainty and reachable backup choices before claiming a complete trip optimizer. Verify physical range separately; the current constant-consumption model is an estimate.

Run `node --test tests/energy-*.test.mjs` and `scripts/energy-plan-browser-test.mjs` with the existing Playwright runtime alongside retained regressions. The finite kernel has an independent exhaustive small-grid oracle; that proves the supplied finite model, not global route optimality. Search exhaustion must preserve `search-limit` and no winner. Installed navigation/device/production-host acceptance gates remain open.

## Reported fuel purchase acceptance

Read [FUEL-ENERGY.md](FUEL-ENERGY.md). Keep manual-price v1 unchanged, then explicitly select a government-reported grade/station for an exact routed stop and confirm vehicle compatibility. Quantity and purchase time stay manual. Check a known pump subtotal plus explicit additional fees, blank fees, mismatched labels/coordinates/grade, reported shortage, source expiry during a toll await, and deliberate refresh without station retargeting. A missing fee must remain unknown, never zero. Restored saved trips must contain no fuel tickets, selected source prices or purchase results.

No paid fuel account is needed for the existing source or fixtures. Record commercial reuse/attribution acceptance with source and observation/retrieval dates; confirm the deployed dataset/API conditions and do not imply government endorsement. Validate pilot receipts and actual grade compatibility, entrances, stock and opening hours. Integer cent rounding estimates the supplied quantity at a reported unit price; it does not establish dispensed volume, arrival price, discounts or a payable receipt. Automatic corridor search, identity-bound EV purchase planning and the reliable full-trip bill remain open. Google/Waze and basic Organic Maps handoffs are unchanged.


## Joint comparison acceptance

Use the optional Energy & range timing/driving mode with a fresh multi-stop road. Enter prior driving, departure clock, each break and each stay's next departure plus explicit rest. Verify short breaks, long source legs, short overnight rest, incompatible dates/party and missing clocks prevent a timing-qualified winner. Test timetable/preference/party edits during a pending request, and confirm cards clear without an automatic provider call. Receiving map apps still recalculate independently. This finite declared-constraint stage is separate from live price/availability, hotel-alternative optimization and physical navigation/deployment acceptance. [Detailed scope](JOURNEY-CONSTRAINTS.md).

Optional arrival windows use traveller-entered local dates/times, for example after a direct phone call. Verify purchase time can make a later destination window fail; an early stop permits waiting only when selected. Waiting must not become rest. A required blank, reversed, nonexistent or repeated DST window must withhold a scoped winner. Changing the stop kind/point or destination clears its window; language changes preserve entries. These inputs and generated comparisons are memory-only, and opening hours remain unverified. The basic Trip timing preview excludes window waiting and purchases; joint arrival clocks include them.

For external maps acceptance, check coordinate order and the actual venue entrance independently. Public browser QA opened Google directions, but its reverse-geocoded names differed from source addresses. Neither that browser redirect nor a valid Organic Maps URI proves physical turn-by-turn launch.


Planned-stay date/guest acceptance: compare a non-sandbox supplier stay for declared dates and room/party counts, confirm its exact location and add it. The original planned details must remain visible and preserved, while quote/offer/ticket fields remain excluded. Contact-only stays can be completed via Stay details after insertion. Test incomplete/reversed dates, room/guest bounds, retained edit drafts, global preference mismatch, confirmed-record locks, saved-history restoration and pending comparison invalidation. A metadata-only save must make no new road/hotel/toll/EV request and must not imply room availability or verified reservation.


## Selected itinerary comparison acceptance

Read [ITINERARY-COMPARISON.md](ITINERARY-COMPARISON.md). Run `scripts/itinerary-comparison-browser-test.mjs` with the documented Playwright runtime and retained suites. Keep two independently timed roads/stays, bind exact production-shaped source quotes, compare with optional toll requests explicitly enabled, and apply a captured plan including contacts/party/dates/energy/windows. Confirm changed/moved reservations require confirmation. Missing, expired, sandbox or mismatched rates remain unknown; overnight initial-departure toll estimates cannot establish a later-day winner. Quote tickets/results must not appear in saved storage or cached APIs. Test the same contract with approved provider accounts and real property entrances before asserting live usefulness. No paid account call, booking or production launch was made during fixture verification.

## Selected EV purchase acceptance

Run `scripts/ev-energy-browser-test.mjs` and `tests/ev-sessions.test.mjs` alongside retained suites. Read [EV energy contract](EV-ENERGY.md) before setting retention approval: a cache/storage exception is required for private planning tickets, while ordinary quote display keeps its existing default. With an entitled account, verify exact discovery-to-mapping coordinates before paid requests, official vehicle/SOC identity, whole-session Wh/time, capacity/loss semantics, tariff eligibility, observation expiry and invoices. Selected sessions retain unknown charging fees and arrival tariffs; no payable total or winner is implied. Changed sources reset compatibility/eligibility and extra charges. Clear/restore and saved/offline trips must not silently recover expired prices. Physical app switching, credentials/signing and hosted acceptance remain open.

Charging road acceptance: run `scripts/charging-comparison-browser-test.mjs` with retained suites. Check three exact stations, insertion before/between/after stops, signed/negative/over-limit/unknown results, source/filter/order changes, cancellation/expiry/offline and EN/FR phone layouts. Reroutes reuse existing budgets; shortlist/tickets/results never persist. Verify entrances, arrival reserve, queues and next-leg maps on phones. [Contract](CHARGING-COMPARISON.md).

## Fuel along the selected road

Read [FUEL-CORRIDOR.md](FUEL-CORRIDOR.md). The precise planner now offers Along this road and a deliberate Check prices action. Up to three sequential government-feed areas on the registered road return at most twenty sourced stations, with approximate progress, map pins and explicit sparse coverage. Compare detour selects a station and requires an insertion position before another explicit road comparison. Verify real access/direction/entrance, grade, pump receipt, stock and range before pilot acceptance; geometric proximity never supplies those guarantees. Partial/stale responses remain display-only, and source/road expiry or edits clear comparison eligibility without renewing providers. Run `scripts/fuel-corridor-browser-check.mjs` alongside the retained fuel/detour/energy/map suites. No additional paid account is required for this search; configured production routing and the existing source/attribution/privacy gates still apply. The single live development check is recorded in DELIVERY.

## Charging along the selected road

Read [CHARGING-CORRIDOR.md](CHARGING-CORRIDOR.md) and run `scripts/charging-corridor-browser-check.mjs` with retained nearby-charging/comparison/EV-energy/fuel/map suites. Along this road returns at most twelve reported stations through three paced directory areas; same-point connector/power filters remain local. Compare selects a station and requires an explicit insertion position before routing and Add. Test real access/entrances, connector compatibility, arrival reserve, opening, queues, tariffs and next-leg handoffs with approved providers and phones. Partial/stale discovery cannot receive a comparison/tariff ticket; source/ticket/road expiry and edits clear controls. Sparse coverage and truncation remain separate. The bounded Paris–Lyon check found twelve stations, but all twenty-nine point occupancy reports stayed unknown due to stale or unmatched evidence; it is development source integration, not availability or production acceptance. No new paid account or package is needed for directory discovery.

## Organic Maps phone acceptance

Android now tries the standard installed package, then the official direct-download `app.organicmaps.web` package. The pinned official web release passed real emulator launch/return for both ordered public-landmark legs, plus missing-app feedback; [evidence and reproduction](NATIVE.md#organic-maps-android-launch-and-return--2-october-2026). This needs no provider account or embedded navigation SDK. The real test denied one first-use location prompt and stopped at startup. On operator-controlled phones, complete Organic Maps setup with the user's choices, prepare regional maps, verify both actual route endpoints/entrances, start guidance and return for the next leg. Check the store package, iOS universal links, missing apps, long trips and offline behavior separately. An intent or splash screen does not establish route acceptance; Google Maps/Waze remain the main driving options. No paid account, signing identity or production host was supplied by this test.

## Service-area planning acceptance

Follow [the source and routing contract](SERVICE-AREA-PLANNING.md). Test a sourced card → explicit address choice → place/direction review → comparison → ordered break insertion → road recheck → every external navigation part/leg. Verify the actual motorway entrance and carriageway on supported phones. A selected geocoder point or a successful router does not certify service-area identity or access. Compare uses the configured routing quota; contact/source metadata follows only a bound original point or actual published address. No new service-area account or dependency is required for the pilot directory flow.


## Overnight area timing acceptance

Read [OVERNIGHT-AREAS.md](OVERNIGHT-AREAS.md) and run `scripts/overnight-area-browser-check.mjs` alongside retained live, hotel freshness and stay comparison checks. Inspect unequal-speed source roads: the hotel query must use the issued reported-time area, not a distance midpoint. Missing/incoherent guidance must show distance-based areas without daily hours. Check EN/FR, alternate days, departure-date/daily-limit changes and original source expiry; no paid inventory request should happen before Find stays. Verify actual property access, hotel detours, rest, later-day traffic and the entered timetable separately. No new provider subscription is required to calculate areas; the current public check used the development OSRM reference source and proves neither production nor phone acceptance.

### Overnight alternative acceptance

The [sourced overnight preparation](OVERNIGHT-ALTERNATIVES.md) is implemented behind already-fetched fresh production inventory. Validate exact hotel/room/dates/party, original rate and detail-point deadlines, complete taxes/parking/cancellation, and permitted route overlays before a live pilot. One explicit batch consumes at most three paced road requests; hotel/details are not automatically refetched. Confirm actual supplier prices and full app Apply/navigation on physical phones; local acceptance uses TEST ONLY suppliers. Native SDK evaluation remains [planned](NATIVE-MAP-ROADMAP.md).

### Full overnight flow and physical signing checkpoint

Run `scripts/overnight-trip-e2e.mjs` with existing Playwright for the complete actual app flow; its [source-hashed TEST ONLY evidence](assets/overnight-trip-e2e-verification.json) includes Apply, saved historical reopening, exact ordered links and real-elapsed hotel contact/point expiry. The actual hotel detail adapter now caches for ten minutes with original fetchedAt; expiry never queries, and explicit refresh can reserve a new request. Confirm exact supplier points/contacts and billing before enabling real inventory.

The physical iPhone was reachable during the initial preflight; its tunnel was disconnected at the later audit. Both the Manual attempt and one bounded Automatic-signing recovery failed with existing material. Automatic selection removed the profile-mode conflict, but Xcode still rejected the unexpired development certificate; the cause remains unverified. Supply usable approved development signing material, restore device connectivity and configure an exact reachable HTTPS origin. Do not treat profile metadata or a certificate listing as successful signing. [Manual failure](assets/ios-physical-development-signing.json), [Automatic recovery failure](assets/ios-physical-auto-development-signing.json) and [native checkpoint](NATIVE.md#physical-device-and-development-signing-preflight--2-october-2026) preserve the distinction; no provisioning update, phone install or launch was requested. Xcode background network activity was not measured.

The later [read-only diagnosis](assets/ios-development-revocation-audit.json) proves offline/local revocation rejection of that exact cached development certificate (`CSSMERR_TP_CERT_REVOKED`), despite unexpired dates and a listed private-key pair. A live Apple revocation check and private-key signing operation were not performed. Replace/select usable approved signing material through the owner's Apple/Xcode workflow; do not override trust or revocation. No account, keychain, provisioning or device state changed during diagnosis.


### Ordinary road-and-stay acceptance

Use [Compare selected trip plans](ITINERARY-COMPARISON.md#ordinary-road-and-stay-comparison) and `scripts/roads-stays-trip-e2e.mjs` to verify the ordinary precise-address flow without vehicle-energy inputs. Default comparison returns driving metrics and exact fresh stay subtotals only. Partial vehicle drafts are restored unchanged on Apply; explicitly enabling advanced timing/energy retains strict validation and prevents mixing modes. Verify the same exact property point, room, party and rate with permitted suppliers; a basic subtotal cannot establish whole-trip affordability, range/rest/arrival feasibility, booking or a later-day toll total. External map launches still need physical-phone acceptance.

### Complete sourced overnight proposals

Read [Build sourced overnight trips](OVERNIGHT-JOURNEYS.md) and run `scripts/overnight-journeys-trip-e2e.mjs`. Start with no existing hotel and a one/two-night source road; explicitly search every night, Build complete alternatives, Compare, Apply and inspect every ordered map-app export. Check a new stay inserted before an untouched confirmed reservation, existing break/timetable/draft preservation, changed guest ages/nationality, cancellation and original rate/point/road expiry. Build adds only paced routing requests; inventory is never searched automatically. Validate the same exact properties, rooms, dates, complete party and entrances with approved accounts. Selected quoted stays remain a subtotal, not a complete payable trip or global optimization guarantee.

## Break reminder acceptance

[Break reminders](BREAK-REMINDERS.md) now replaces the fixed one-minute native action with explicit presets/custom minutes. On the signed production-origin phone build, verify 1/30/90/1440-minute requests, permission denial/retry, replacement and Clear, app/background/reload behavior and actual OS pending/delivered state. Android may delay inexact alarms; a schedule acknowledgement is not delivery evidence. The existing native bridge is reused. Run `scripts/break-reminder-e2e.mjs` and `scripts/reminder-browser-check.mjs` with the existing Playwright runtime for TEST ONLY browser contract acceptance. Local fixture-CA APKs stay under ignored work and cannot establish production-origin/signing acceptance.

[GPS reliability](GPS.md): initial local debug acceptance verified the disabled-Location message. After the user enabled Location, actual My location and map recentering acquired two real foreground positions, displayed a My location pin, preserved the starting point and removed all listeners. The temporary app and bridge were removed. Validate measured accuracy, approximate-only/provider variants, background cancellation and the signed production origin. Consent and acquisition windows are separated; optional reverse lookup cannot discard a valid fix. No new dependencies or system setting changes. This is separate from the already observed debug one-minute OS reminder delivery; production signing/origin and external-app acceptance remain open.

## Saved profile stage — 2 October 2026

The [device-local reusable-settings base](TRAVELLER-PROFILES.md) is implemented without accounts or provider spend. It preserves trip addresses/dates/stops and clears departure energy on explicit reuse. This base-stage checkpoint predates fuel/charging-filter and meal-window defaults, Easy/Customize and bounded draft generation, which are now implemented; see [current capabilities](CAPABILITIES.md). Vehicle-model calibration, membership eligibility and the complete one-click recommendation remain open. Validate signed phones and hosting-origin persistence separately. Do not treat a saved manual energy baseline or preserved reservation as verified compatibility, current inventory or guest coverage.


## Meal timing stage — 3 October 2026

The [meal agenda](MEAL-AGENDA.md) is implemented: dated lunch/dinner windows, alternatives at existing declared pauses, exact-stop map actions and deliberate Google restaurant searches. Preferences are session-local; the UI does not verify food or change meal costs. Complete restaurant discovery still needs exact identity, opening/access/detour and whole-party cash evidence. Keep Google ratings within permitted source display; external searches do not establish matched ratings. Easy/one-click complete-plan orchestration, meal/profile persistence, signed phone and hosting-origin acceptance remain open. No account activation or paid request was made.

## Restaurant discovery — bounded development source

[Restaurant discovery](RESTAURANT-DISCOVERY.md) uses OpenStreetMap/Overpass listings near a server-owned point on a fresh selected road. It has no paid account integration. Production defaults off; Hermes must select an owned/commercial HTTPS Overpass endpoint and explicitly set `TRIP_RESTAURANTS_ENABLED=true`, `TRIP_RESTAURANT_SOURCE_APPROVED=true`, `TRIP_RESTAURANT_ENDPOINT=https://…/interpreter`, positive `TRIP_RESTAURANTS_DAILY_LIMIT` / `TRIP_RESTAURANTS_MONTHLY_LIMIT` and an initialized private ledger. Shared public hosts are rejected in production. These switches are operator attestations, not proof of rights or live acceptance. [Persistent restaurant quotas](RESTAURANT-BUDGET.md) now bound attempts across restart/local processes; distributed enforcement, monitoring and privacy/source review remain open. Google venue ratings remain on the separate [experience roadmap](EXPERIENCE-ROADMAP.md#google-ratings-preferred-display-path).


### Timed meal areas — 3 October 2026

[Timed discovery](TIMED-MEAL-DISCOVERY.md) is implemented for uninterrupted provider roads, with a private area token, original source clocks, multiple reported choices, separate pins and explicit review/Compare/Add. The restaurant endpoint/source configuration and shared budget lane are unchanged. No accounts are activated. The actual Paris → Lyon probe derived a lunch area but returned no food within 1 km: bounded meal-corridor coverage is still needed. Meal intent/duration/cash propagation, dated venue evidence, complete Easy/one-click orchestration, atomic Apply, signed phones and production hosting remain open.


### Bounded meal corridor — 3 October 2026

[Corridor discovery](MEAL-CORRIDOR.md) now provides direct agenda exploration of up to three source-timed areas, without a prerequisite single-area request. Run `scripts/meal-corridor-browser-check.mjs` with retained timed/nearby food, agenda, timetable and stop-selection suites. Check original listing expiry stops later starts, cancellation cannot restore choices, and each actual venue reaches explicit access review/Compare/Add. Production searches now also share the [persistent restaurant attempt guard](RESTAURANT-BUDGET.md); development reference pacing/cache remain process-local.

The actual three-area Paris → Lyon source check returned one unavailable and two empty groups. Select improved permitted source coverage and durable operations before pilot claims; credentials alone do not deliver venue hours/access/arrival/cash or full Easy/one-click orchestration. Google details, profile completion, atomic Apply, signed devices and hosting remain separate open stages. No account was activated.


### Reviewed meal pauses — 3 October 2026

[Meal intent and duration](TRIP-MEALS.md) now follow the exact reviewed restaurant into Add, save/reopen and retained plan Apply. Run `scripts/trip-meals-browser-check.mjs` plus timed/corridor/nearby food, agenda, timetable, selection and ordinary road/stay suites. Verify actual dated arrival after rerouting, sequential activity, changed windows/minimums, unknown clocks, exact point/ID preservation and user cash zero versus unknown. Meal metadata stays outside provider requests and quote storage. No extra source account or dependency is needed.

Restaurant Add leaves the whole-trip meal expense unchanged. Approved dated venue hours/entrances and meal cash integration, meal-aware Easy/one-click orchestration, atomic whole-plan Apply, production source operations, Google details, signed devices and hosting remain open. No account or service was activated.

### Reviewed meals in complete comparisons — 3 October 2026

[Meal-aware comparison](MEAL-ITINERARIES.md) now carries the strict point/ID-bound note into both ordinary and advanced requests. Joint expansion enforces the full meal interval after the selected energy purchase before ranking. All compared candidates preserve the same dated meal requirements; different venues are allowed. Ordinary comparisons assess meal clocks without asserting energy or complete-trip feasibility. Required meals need an assessed fit to enable Use this plan.

Run `scripts/meal-itinerary-browser-check.mjs` and retained meal, ordinary/advanced itinerary and timetable suites. For timetable cache acceptance set `SCHEDULE_CACHE_VERSION=87`. Check exact UTC boundaries, full duration, upstream purchases, DST uncertainty, source leg rounding tolerance, missing driving counters, cancellation and forged meal/purchase clocks. The 19-group fixture includes actual basic and advanced HTTP/controllers; it does not prove real venue availability or phone behavior.

No new account, dependency, source configuration or provider request is required for timing enforcement. Per-venue cash treatment, complete Easy/profile orchestration, atomic whole-plan action selection, dated food/access evidence, permitted Google details, durable source operations, signed phones and production hosting remain open. Google EEA guidance was rechecked on 3 October: the roadmap's attributed Places UI Kit approach remains the documented route for venue details alongside a map; do not copy ordinary REST ratings into the existing map cards without applicable rights. [Official guidance](https://developers.google.com/maps/comms/eea/places).

### Exact selected Apply — 3 October 2026

[Selected itinerary Apply](SELECTED-ITINERARY-APPLY.md) materializes the assessed offer and restores its private source-bound timetable. Automatic cards have a direct Use this trip action; Keep remains deliberate. Run the meal itinerary and automatic petrol/EV served suites, including chosen purchase, arrival waiting, meal clocks, saved-history exclusion, profile edit/offline/expiry revocation and no additional HTTP on Apply. Timetable cache acceptance now uses `SCHEDULE_CACHE_VERSION=88`.

Full Easy/profile orchestration, dated source completeness, permitted Google details, signed phones and production operations remain required. Configure accounts only after source rights, quotas and hard-budget settings are settled. No service or account was activated by this stage.

## Reusable meal and vehicle defaults · 3 October 2026

[Traveller profiles](TRAVELLER-PROFILES.md) now save supported daily meal windows, fuel grade, EV discovery filters and rest thresholds. No new account or dependency is needed. Old v1 profiles remain valid and omitted defaults leave the current trip choices intact. Reuse does not request suppliers, persist station/quote identities, confirm engine/connector compatibility or overwrite dated meal commitments. Starting energy still needs a fresh check; current-trip driving history remains trip-specific.

The complete Easy/profile journey still needs bounded fresh source preparation, vehicle model/charging curves and compatibility, hotel guest requirements, dated venue evidence and a recommendation with alternatives. The automatic engine now supports zero, one or two new nights with reviewed source pools. Retain those limitations in staging; no production readiness or deployment is claimed by saved defaults.

## Routes without a stay · 3 October 2026

The [automatic trip flow](AUTOMATIC-TRIPS.md) now accepts an explicit zero-night batch. Run `scripts/same-day-trip-e2e.mjs` with the existing Playwright runtime, then retain the overnight petrol/EV regressions. Check empty and selected energy pools, exact inventory/session requirements, meal constraints, budget/profile edits, expiry and offline cancellation, direct Apply and the receiving app's ordered stops. The action must make no hotel discovery and must not turn missing costs into a complete recommendation. A fresh validated road/area pair is required; an existing stay cannot be bypassed by using a zero-night batch. Full Easy/source preparation, actual supplier/device acceptance and production operations remain open.


## Guided departure review · 3 October 2026

[Trip input checks](TRIP-INPUT-CHECKS.md) provide the compact Easy input-review stage with existing saved declarations. Review fresh starting energy, driving history and local departure time. Missing stop timing, required windows, budget and source/night choices open their exact existing controls. No account or new dependency is needed; no source is fetched while editing. Complete fresh hotel/fuel/charging/meal preparation and a complete one-click recommendation remain the next orchestration gates.

Run `scripts/trip-input-review-browser-check.mjs` and retained zero-night/overnight petrol/EV suites. Check blank versus explicit zero, DST overlap/gap, exact field focus, preservation of reservations/meals/source offers, raw source-choice edits with incomplete vehicle profiles, offline/expiry and explicit assessment/Apply. The v91 shell includes only public modules/assets, with no supplier authority cached. Physical GPS, receiving navigation apps, supplier coverage/prices and signed hosting retain their independent acceptance gates.


## Easy same-day generation acceptance — 3 October 2026

[Easy trip drafts](EASY-TRIP-DRAFTS.md) are available in basic same-day, zero-night planning. With a fresh precise road and departure clock, **Create trip drafts** prepares bounded pools, routes up to three nearest-reported-venue combinations and performs one basic private comparison. Run `scripts/easy-trip-drafts-browser-check.mjs` with the existing Playwright runtime, then retain source preparation, guided departure and ordinary/advanced day-trip suites.

Verify per-candidate location/hours acknowledgement, final-road meal timing, cancellation during routing, raw input/source changes, offline and earliest component deadlines. A new route cannot renew an older pool. The driving badge is scoped to these drafts; the server still returns unknown energy, tolls and full cost and no cost-qualified recommendation. Reviewed Apply uses the existing complete-road transaction and ordered external navigation links. Directory fuel/charging choices are visible but do not become range-qualified energy stops.

Keep missing inputs, partial required meal pools, stays/multi-day clocks, incompatible tariffs and unverified budgets explicit. No new supplier credentials or paid activation is needed for this local implementation. Production supplier, Google UI Kit rights/accounts, signed physical phones and hosted operations remain separate gates.

## Scheduled Easy trip acceptance

At this historical scheduled-draft checkpoint, Easy supported up to two already chosen stays and two unmet dated road-meal windows. [Current multi-day coverage](MULTI-DAY-MEALS.md) extends unmet windows to six, including fresh hotel/fuel/EV composition. Explicit departure timing remains required. Run `scripts/scheduled-easy-trip-browser-check.mjs` with the existing Playwright runtime. Check retained hotel tickets, confirmed reservation preservation, lunch before and after the stay, per-option review, saved historical drafts and ordered map handoff. No fresh hotel search or default overnight time is introduced by generation. New hotel selection, integrated source-qualified energy, permitted Google details, device signing and hosting remain separate delivery gates.

## Fresh hotel Easy acceptance — 3 October 2026

Run `scripts/fresh-hotel-easy-browser-check.mjs` with the existing Playwright runtime, alongside retained scheduled stays, ordinary/advanced day trips and petrol/EV overnight regressions. Check explicit checkout-day clocks and guests, two alternative hotel prices, lunches on both actual travel dates, two new nights with packed-meal preferences, independent review, quote selector installation, historical save and ordered map handoff. Missing hotel/meal sources or a night-clock edit during an in-flight source request must produce no applied partial trip. Private quote/source authority must remain out of saved drafts.

Keep the hotel-ID shortlist, driving-only badge and unknown full costs visible in staging. Exact hotel entrance/check-in/hour and meal dietary/access evidence, integrated source-qualified energy and full constraint/cost recommendation remain open. Google venue details still require permitted account/display integration; physical phones, signing and hosted operations remain separate gates. This stage adds no provider account, paid activation or production deployment.

For [mobile editing/restoration](MOBILE-EDITING.md), retain the final source-stamped release JSON, actual Safari six-field/accessory frames and Chrome persisted-page/freeze/resume event traces. Repeat on signed physical Android/iOS and native WKWebView with trusted hosting. Never replace an accessory-aware keyboard guard with keypad-only geometry or force a waiting worker to activate.

The [Z Fold5 keyboard checkpoint](ANDROID-KEYBOARD.md) now passes 177 genuine native assertions on the outer display with exact address/decimal text retained through both rotations. It fixes native Activity recreation and fixed-navigation overlap. Use the explicit serial/physical-input opt-in runner only on an already unlocked phone with no installed Miloroute; it never replaces a package or changes global settings. Repeat inner-display folding/density, process-death/background restoration, broader keyboards and production-signed HTTPS separately. Keep actual IME and full-height DOM visibility guards; own-window screenshots omit keyboard pixels. Ordinary APK/bundle outputs exclude QA instrumentation and fixture trust.

## Multi-day meal coverage

[Multi-day meals](MULTI-DAY-MEALS.md) removes the two-window restaurant limit. Search uses actual dated driving windows after hotels and charging, preserves original commitments and packed/skip preferences, and retains explicit source/stop/request limits. Validate this stage with real supplier access and signed devices before production acceptance. Full-price optimization, live availability, provider credentials, visual rights, hosted operations and signed native acceptance remain open.

## Charging estimate clock qualification

[Per-plan charging clocks](EV-SESSION-CLOCK.md) now qualify source session prices during finite search and reconcile selected cash ledgers. Repeat matching/mismatched timing, waits, setup, overnight departures and DST with approved provider data. Matching a time of day does not close future tariffs, fee completeness, receipts, availability, signed-device or hosting acceptance.


## Next-stop navigation — 4 October 2026

Read [next-stop navigation](NEXT-STOP-NAVIGATION.md) before signed-phone acceptance. Repeat the current `scripts/navigation-phone-browser-check.mjs` and physical Google/Waze/Apple/Organic exact destination, return and absent-app checks on the approved HTTPS origin. Verify manual confirmation/Undo, saved Open and date/order changes. Google/Apple next-stop links let the receiving app choose the start; Organic displays its required previous planned place. Opening or returning never confirms arrival, rest, charging or booking. The current served fixtures block receiving requests and collect no GPS fix; they do not close R16–18. No Android phone was connected during this stage.

The public station handoff opened Google Maps but the point was labelled Maison Pradier near Lyon Part-Dieu. Verify the intended station entrance and receiving business identity before native acceptance; the retained point alone does not prove them. Repeat enlarged French text in the narrow Customize sheet: ordinary taps are tested, but full labels/control rectangles at every font setting remain R25 acceptance.

## Native text and enlarged planner checkpoint — 4 October 2026

[Native policy](NATIVE-TEXT-ACCESSIBILITY.md) and [adaptive shell](LARGE-TEXT-SHELL.md) reuse existing views, map measurement, icons and camera insets; no new dependencies or paid account were added. Android system-font changes preserve the actual initial planner and keyboard field (25 native checks). iOS Dynamic Type preserves an isolated WKWebView fixture (one genuine UI test). Thirty-five Chromium groups separately cover selected-road layout at the observed native body scales; 42 additional browser groups cover mobile/fields/stops/replay. [Unchanged raw receipts](assets/native-text-stage-evidence.json) distinguish these scopes.

Selected native follow-up now passes: [Android Customize planner](ANDROID-PLANNER-TEXT.md) has 83 selected-road assertions and 25 initial regression assertions; [iOS Easy planner](IOS-PLANNER-TEXT.md) passes native address/Plan/keyboard/default-largest-restored checks plus largest-text touch/Fit/chooser selection. Fixed SVG baselines repair pin-label clipping. The final iOS run verifies actually served Map bytes and the current worker cache, because a filesystem snapshot alone cannot establish cached executed source.

Next mobile gate: broader selected-stop/supplier/profile editing, signed physical fold/iPhone, per-app text sizes, VoiceOver/TalkBack and process restoration. Local simulator/debug evidence does not accept those release gates. Provider credentials, authentic prices/availability/contacts, receiving-app destination identity and hosting remain separate operator work.

Final local verification is [v131/2,078 Node tests/243 groups](assets/native-planner-release-verification.json), with 15 mandatory browser suites, typecheck, 428-file source hygiene and matching runtime/served bytes. Every raw report has [retained-byte lineage](assets/native-planner-release-lineage.json). No hosted CI, paid provider, signed store release or deployment is implied; the four manual release gates remain unaccepted.

## Highest-priority Google admission setup

Before enabling Google details, initialize the separate owned private admission sidecar with all app instances stopped. The packaged runtime now includes `scripts/init-google-venue-admissions.mjs`. Follow [durable view limits](GOOGLE-VENUE-DETAILS.md#durable-view-admission-limits) for exact paths, four environment fields, counter-preserving recovery and limits. Provider billing state is not migrated or reset. Both Compose recipes keep Google disabled and global view caps at zero by default.

Run configuration-only `scripts/provider-preflight.mjs`; enabled Google must have configured identity/key settings and a usable admission sidecar. Accept real account billing quotas, API/referrer restrictions, licensing and SDK behaviour separately. The local quota measures admitted frames, not all Google billable events. Existing localhost/browser proofs do not accept HTTPS staging or signed devices.
