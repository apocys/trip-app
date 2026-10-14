# Optional Google venue details

Hotels, reported restaurants, mapped motorway areas and charging stations can open a separate **Google details / Infos Google** sheet. This adapter is implemented and disabled by default. No Google account, key, live place match or paid SDK call was used for acceptance. Account-ready does not mean live Google content works yet.

The existing source cards keep their own facts. Hotel property classification is not a Google review score. Restaurant ratings stay unknown until a permitted Google view supplies them; a station review does not establish an individual connector's occupancy, access, compatibility or tariff. Address-only directory entries keep external Google search and contact links; they do not gain guessed coordinates or a matched Google identity.

Generated Easy stay, meal and qualified EV-session rows now offer the same optional **Google details** action when their exact original source identity is available. Original names, addresses, IDs and points remain display metadata outside private assessment and Apply. Hotel identity comes from the selected current quote; restaurants retain their independently reported descriptor; charging requires the original station catalogue and qualified session. Missing, conflicting or expired source identity keeps external search/contact without a guessed match.

Closing nested details returns to the exact plan and stop, including after an EN/FR redraw. Expired or offline drafts return focus to Close; a closed parent returns to its entry action. Viewing details does not select an option, acknowledge its review, alter its private assessment or enable Apply.

## Motorway source identity

Fresh motorway search cards offer the same explicit Google view for an area (`motorway-osm`, detail kind `motorway`) or nearby food (`restaurant-osm`, detail kind `restaurant`) only when the original source supplies an address. Addresses use that element's `addr:full`, or its reported house number/street and postcode/city tags. No route label, nearby locality or area address is substituted for a missing food address. Missing addresses retain the independent external search link. Conflicting copies of the same source identity cannot open exact details.

The motorway search rechecks its current road, preferences, expiry and exact original descriptor before accepting an action. The private mapping must still independently approve the exact namespace, ID, name, address and coordinates. A mapped motorway area does not establish the identity of a restaurant within it. Area cards keep unknown Google ratings: any provider rating remains in the isolated Google component, outside optimizer ranking. Real restricted credentials and authentic staging acceptance are still required; this integration does not enable Google by default.

## Display and factual boundaries

A deliberate button press submits only the independently sourced namespace, source ID, exact canonical name/address and reported point. The server matches these against an operator-reviewed private registry. It never searches for a nearby business, guesses a match or calls Google. A match yields a random, single-use frame token lasting two minutes. The bounded4KiB request envelope admits maximum canonical multilingual names/addresses. Consumption rechecks configuration, file safety, current mapping and expiry. Unmatched, disabled, unsafe, revoked or expired identity produces no SDK request.

The transient frame uses Google's documented Places UI Kit place-details component, with rating, reviews, photos, address, contact, hours and attribution slots. Google decides which content is available. Its content remains inside an opaque sandbox, with no same-origin privilege or GPS/camera/microphone access. Miloroute never reads its Place object or copies provider ratings, reviews or media into trip cards, ranking, profiles, history, sharing or offline storage. The planner's CSP stays unchanged; the separate frame alone grants the SDK's scoped script/connect/image/font permissions. Both API and frame HTML are no-store; the service worker excludes the token page, APIs and cross-origin resources.

Closing, replacement, cancellation, offline state and the original expiry remove the frame. A cancelled late response cannot publish it. EN/FR planner redraw preserves an existing Google component rather than making another chargeable instance; its original SDK language stays in that frame until the traveller explicitly reopens it. Close and the independent external search stay visible while the body scrolls. Local controls meet 44px; the provider view retains at least250px of usable width at320px.

Google's [EEA Places guidance](https://developers.google.com/maps/comms/eea/places?hl=en) treats Places UI Kit separately from ordinary Places display with maps. This is why we use an isolated, attributed component alongside the existing IGN planner. Recheck the actual account's terms and approved use before activation. The [place-details documentation](https://developers.google.com/maps/documentation/javascript/places-ui-kit/place-details) defines the component and missing fields; [CSP guidance](https://developers.google.com/maps/documentation/javascript/content-security-policy) explains the SDK's policy requirements. Isolation and source binding do not grant a right to reuse Google content in the optimizer.

## Low-cost activation for Hermes

1. Keep `TRIP_GOOGLE_VENUES_ENABLED=false` until account, terms, privacy and credentialed staging acceptance are complete. External review searches remain usable without API credentials.
2. Use a dedicated restricted **public browser key**, permitted only for the required Maps JavaScript/Places UI Kit use and approved HTTPS referrers. It is intentionally present in a matched child document; never use a server secret here. Google quotas, key restrictions and account controls must be configured before paid activation. Budget alerts alone do not stop spend.
3. Copy the schema from [the deliberately unusable TEST ONLY example](../fixtures/private-google-venues.example.json) into a private file outside every static root. Replace every example field with an independently reviewed real source record and genuine Place ID. Confirm the exact property/restaurant/station rather than just a similar name or neighboring business. `verifiedAt` is a current canonical UTC timestamp; rows older than365days or future reviews fail closed. Any bad/duplicate/stale row rejects the complete registry.
4. Set `TRIP_GOOGLE_VENUE_MAPPINGS_FILE` to an absolute private path, `TRIP_GOOGLE_BROWSER_KEY` to the restricted key, and enable both `TRIP_GOOGLE_VENUES_APPROVED=true` and `TRIP_GOOGLE_VENUES_ENABLED=true` only after the operator review. No other provider gets enabled by this setting. `/api/providers` exposes sanitized configuration flags, never the key or file path.
5. The mapping file must be owner0600, regular, unlinked elsewhere, non-symlinked and at most256KiB; its immediate parent must be owner0700. Owner means the running Node UID. For the supplied container this is UID1000. The managed recipe mounts `deployment/state` at `/state`; the OSRM recipe mounts `deployment/provider-state` read-only there. Use a dedicated0700 child directory and0600 file owned by1000 within the appropriate mount. Never place it in `public`, `dist/public`, a custom served root or a public bind mount. No private file is copied into the build or repository.
6. Start with a small reviewed pilot registry. Each explicit matched view can instantiate one chargeable Google component. The four-frame allowance per controller session is a **soft UX guard**, reset by page reload, not a billing cap; SDK calls bypass Miloroute's server supplier ledger. Enforce provider account quotas separately. See [UI Kit billing](https://developers.google.com/maps/documentation/javascript/places-ui-kit/overview).

There is no automatic identity-enrichment job or copied Google score. A changed source name/address/point deliberately loses its match until reviewed again. This favors correctness and predictable spend over speculative coverage.

## Mandatory credentialed staging checks

Use the final served revision, trusted HTTPS and approved restricted key. Confirm authentic hotel/restaurant/station identity, live rating or absent-rating behavior, photos/reviews/contact/attribution, error/auth/quota failures, narrow screens, keyboard/touch, language and external fallback. Inspect actual SDK requests and allowed referrers/CORS: the intercepted fixture cannot prove Google accepts an opaque iframe or the deployment's restricted key. If that boundary is unsupported, keep this adapter disabled and review a permitted isolation design before widening the planner policy or adding same-origin privileges.

Repeat in the signed Android/iOS containers: WebView sandbox behavior, third-party SDK loading, Google links/popups, Close, offline/cancel/reopen and no GPS acquisition. Then verify actual billing and Google quota limits. Do not claim availability, live booking, optimizer quality ranking or production deployment from these checks alone.

## Verification and reproduction

Run the normal Node tests, typecheck, lint and build. With the existing Playwright runtime run `scripts/google-venues-browser-check.mjs`. It exercises actual served source cards/private matching/token pages with synthetic suppliers and an **intercepted SDK**; no authentic Google rating or availability is fabricated. Ten original groups cover restaurant, hotel and charger cards, opaque origin, attribution/rating slots, no source/declaration side effects, EN/FR320/390, focus/reopen, unmatched/disabled state, blocked SDK, the soft allowance and held-response cancellation.

[Release evidence](assets/google-venues-release-verification.json), [served acceptance](assets/google-venues-verification.json), [controller RED/GREEN](assets/google-venues-controller-red-green.json) and [visual verdict](assets/google-venues-visual-verdict.json) separate local proof from live supplier/device/hosting acceptance. Existing selection, dated meals, profile and Easy flows are retained and regression-tested. Complete assessed energy and whole-trip payable cost remain separate roadmap work.


## Generated Easy acceptance — 3 October 2026

Seven additional served groups exercise generated restaurant, hotel and qualified-EV actions through actual private routing/assessment and synthetic source records. The SDK alone is intercepted. They cover exact source matching, 44px EN/FR320/390 controls, language redraw/focus, review and variant preservation, each own assessed Apply, real earliest road expiry, offline invalidation, missing restaurant address and contradictory charging identity. No view causes routing, tariffs, GPS or history writes.

[Current served proof](assets/easy-google-venues-verification.json), [release evidence](assets/easy-google-venues-release-verification.json), [distribution](assets/easy-google-venues-distribution-verification.json) and [visual verdict](assets/easy-google-venues-visual-verdict.json) cover this integration. These are local tests; restricted credentials, authentic SDK/CORS/referrer acceptance, supplier rights, signed devices and hosting remain required. Google details remains disabled by default.

## Durable view admission limits

Google frames now require a separate private durable admission ledger before any one-use frame token or browser key is exposed. Each admitted attempt remains spent after cancellation, SDK failure, abandoned view or restart. Tokens bind the issuing server principal. The existing five-provider billing ledger is unchanged. These are **view admissions**, not Google SDK request counts or an invoice ceiling: configure account quotas, permitted APIs and origin/referrer restrictions separately. Production and rights acceptance remain open.

Stop every instance, then run as the app runtime UID in an existing owned private `0700` directory:

```sh
node scripts/init-google-venue-admissions.mjs /state/google-views.json --instances-stopped
```

The file is created with `0600` and exclusive creation; an existing sidecar is never reset. Set `TRIP_GOOGLE_VENUE_ADMISSION_FILE`, positive `TRIP_GOOGLE_VENUE_DAILY_LIMIT` and `TRIP_GOOGLE_VENUE_MONTHLY_LIMIT`, and optionally `TRIP_GOOGLE_VENUE_PRINCIPAL_DAILY_LIMIT` (default `4`). Use a path separate from provider billing and identity mappings. Managed Compose uses `/state/google-views.json`; private-OSRM Compose uses `/budget/google-views.json`. Missing, malformed, unsafe, locked or exhausted state fails closed. The single-host filesystem model does not provide distributed enforcement.

`node scripts/provider-preflight.mjs` reads a sanitized aggregate snapshot without reserving a view or probing Google. Enabled Google with missing/exhausted admissions fails preflight. A successful snapshot can exhaust immediately through concurrent use; it does not certify identity-file contents, account rights, upstream health or an individual principal's remaining allowance. Keep the latest counter file through restore/rollback; never use a lower-use backup to replenish admissions. If a crashed holder leaves a lock, stop every instance before inspecting and recovering that specific lock.
