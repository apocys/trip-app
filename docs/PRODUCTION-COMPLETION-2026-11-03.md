# Production completion — 3 November 2026

The requested scope remains all four items: permanent hosting, real provider accounts, production meals and motorway areas, and a fresh release plus ordinary Z Fold acceptance. Engineering and account activation are separate. This document does not accept production readiness.

## Current starting point

The ordinary beta7 on the connected Z Fold opens its reconnect screen. Its compiled temporary `trycloudflare.com` hostname no longer resolves. An installed or cached page cannot establish that address search or meals are available. No reset or uninstall was performed.

The local development server still has the explicitly selected monthly ODS France food preview. The production restaurant source, TomTom, TollGuru, Google venue ratings, LiteAPI hotel inventory and Chargeprice tariff access are not activated. `/api/readiness` returns 503 and the public provider report keeps those facts visible. No credentials or operator attestations have been fabricated.

## 1. Hosting and data continuity

`miloroute.spawnkit.ai` already resolves to the existing shared server. Reusing its Node 22 runtime avoids buying a new host. The app is isolated under its own private release/state directories and a user service, with a loopback-only port, memory/process limits and restart policy. See [the deployment recipe](../deployment/shared-host/README.md).

The shared proxy starts from a root-owned Caddyfile. The deployment account cannot persist changes there. A scoped Caddy API route plus an explicit, private enable switch and user timer can restore the staging route after a proxy reload. The reconciler compares the entire owned route, uses the actual Caddy ETag and changes only the exact hostname route. This is **staging with eventual restoration**, not proof that the root proxy configuration persists, a zero-downtime guarantee or a production operations acceptance. A host administrator must install the reviewed persistent route and arrange any proxy restart/host reboot test; other applications must not be disrupted to manufacture proof.

Provider ledgers and reviewed venue/vehicle mappings belong outside immutable releases. Release activation and rollback must retain spent counters. Monitoring separates process liveness from readiness and does not record address queries. A 200 health response does not certify upstream providers.

Changing the Android origin also changes its browser storage namespace. The native recovery path must back up source and destination locally before writes, use only released origins, preserve originals and refuse to replace existing destination values. Imported roads are historical and require fresh provider checks. Demo-trip history is retained in the private backup rather than promoted to current provider evidence. Emulator proof and the exact signed phone update remain separate gates.

## 2. Genuine provider activation and costs

Prices below were checked on official supplier pages on 3 November; they are not purchases or hard invoice caps.

| Need | Proposed service | Current account gate | Cost/control |
| --- | --- | --- | --- |
| Addresses | IGN Géoplateforme | Confirm usage/attribution for the hosted application | Keep existing bounded search and provider attribution. |
| Roads | TomTom Routing | Existing-account password sign-in; genuine restricted server key | [Current pricing](https://docs.tomtom.com/pricing) lists 20,000 routing requests/month free. Confirm account eligibility and configure account and app quotas before use. |
| Google stars and review counts | Places UI Kit | Isolated Miloroute project, billing/key approval, exact reviewed venue identities | [Current pricing](https://developers.google.com/maps/billing-and-pricing/pricing) lists separate UI Kit SKUs/free caps. Usage is aggregated across projects sharing the billing account. A €5 alert is not a hard cap; constrain APIs/referrers/provider quotas and the separate durable view-admission ledger. |
| Tolls | TollGuru | Explicit MapUp terms consent, trial key and entitlement | [Published plans](https://tollguru.com/toll-api-pricing-plans): 14-day trial; individual trial up to15 transactions/day; Starter $80/month before tax and possible overage. No paid plan is authorized by a free-trial setup. Confirm transaction accounting and exact polyline/vehicle support. |
| Hotel rates | Nuitée Connect / LiteAPI | Sign-in, genuine production key and permitted read-only display/contact use | Sandbox data cannot establish live rates. Verify search-to-booking/telephone rights and rate expiry; do not fund a wallet or reserve a room as an acceptance test. |
| EV session costs | Chargeprice | Commercial agreement, approved exact station map and official vehicle catalogue | [Supplier documentation](https://chargeprice.github.io/chargeprice-api-docs/) requires commercial access; its limited demo prohibits commercial use. Price is quote-based. A key alone does not approve mapping, vehicle display/persistence or caching. |

All activation flags stay off until their facts are true. Keep keys in private configuration, not Git, URLs or APK assets. Reject redirects that could carry credentials elsewhere. Test through ordinary app actions and record exact venue, currency, timestamps, expiry and missing-price states. Never treat configuration presence as supplier acceptance.

Google reviews remain in the approved UI Kit surface with attribution, after an exact venue identity review. An OSM or hotel star category is not a Google customer rating. Missing Google data must not become a zero score, a fabricated star row or a “best rated” recommendation.

## 3. Production meal and motorway-area source

[Overpass.ch Small](https://overpass.ch/pricing?currency=eur&interval=month) is the lowest-change managed option found for the existing combined OSM restaurant/aire query contracts. Its published price is €19/month plus VAT, billed monthly, with commercial use,100,000 monthly requests and no overage fees. The standard plan has no contractual SLA. Its free plan excludes commercial use. Subscription/terms and a genuine server key remain required.

The adapter uses the [documented private header](https://overpass.ch/docs#authentication) at the fixed HTTPS `api.overpass.ch/v1/interpreter` endpoint. It must preserve one physical attempt for the up-to18-circle meal batch,7 seconds/128 KiB, existing pacing, durable combined restaurant/aire allowance and expiry. Key rotation partitions private caches/coalesced work. The monthly ODS development preview is not silently enabled in production or used as automatic failover.

Public OSM facts can support discovery and contact fallback; they do not establish current vegetarian menus, current opening, entrance/carriageway access, live seats, meal prices or Google ratings. Preserve exact source/age and ask only for the still-required facts. Do not insert a qualified meal or claim a complete budget from an unavailable source.

## 4. Release and phone acceptance

Required order:

1. Review the native storage recovery and hosting/authentication boundaries; prove recovery against synthetic data on a disposable emulator before touching phone storage.
2. Freeze source bytes. Run the existing complete release command with the original47 browser suites and unchanged typing limits; retain failures and inspect final receipts. Controlled supplier fixtures are regression evidence, not live supplier proof.
3. Validate the permanent HTTPS origin, served hashes, private-state continuity, restart behavior and the real providers through the app. Keep any unavailable lanes visible.
4. Build/sign the ordinary production-origin APK with the existing signing identity. Install with `adb install -r`; never uninstall/reset the Z Fold. Let the native recovery flow preserve and recheck saved data.
5. Capture actual keyboard timings, location/permission behavior, trip creation, meal/stop selection, saved Ready state and Google Maps destination/order/return. Physically fold and unfold using the user's hand; an ADB resize is not a hinge test. Record exact APK/source/origin and screenshots. No fake meal qualification or real booking/payment is permitted for test completion.

No current production, commercial-provider or physical-device acceptance is implied by earlier October receipts. The final evidence table will name completed checks and external gates explicitly.
