# Read-only parent review refresh

Parent HEAD: `037621696c11aa8a520fbe7679b9fc8b2ef8691b`. Accepted executable cited by the parent: `064a66f`. This review made no parent/candidate runtime or documentation edits and ran no full suite, supplier requests or device actions.

## Parent versus isolated EV comparison defect

The confirmed EV unknown-obligation comparison defect does **not** exist in the accepted parent in either cash schema. Parent `public/trip-source-preparation-ui.mjs:184–204` renders individual alternatives, row subtotals (`:196–198`), generic unknown-cost warnings (`:200`) and variant selection (`:201`). It contains no `tripDecisionFacts`, `tripDecisionDeltas`, `cashCoverage` or `data-easy-cash-delta`. A read-only module import confirmed its sole export is `createTripSourcePreparation`.

The defect belonged to original isolated decision-card UI SHA `951983866d6219dfaccdbb770987f5c0cb24ae29c9cf5fb14bc4dcb0bfcb33cf`: scoped unknown EV tariff/fee obligations collapsed in both breakdown and legacy schemas, admitting a ten-cent known-parts delta between different tariffs. Corrected isolated UI SHA `385404ff7e0f6a5be67382d9de7fa5227e2ec359edb9ae59a3092f155125a9aa` passes the unchanged four-case actual-service reproduction. Same exact source/tariff retains +10 cents in both schemas; different tariffs suppress cash while preserving qualified time. See `ev-tariff-obligation-repro.mjs`, `ev-tariff-obligation-red.json` and `ev-tariff-obligation-green.json` in this evidence directory. Those receipts contain start/end source hashes. Isolated correction is not parent acceptance.

## Existing high-impact scope and one refinement

- **A13 / P1 remains open for derived-prefix authority.** `server/live-trip.mjs:225–240` binds the current corridor road and immutable vehicle/target SOC/tariff set/monthly-fee/language declaration. Its explicit comment at `:231–232` states this guard does not qualify derived arrival SOC/start time. Require owned road/prefix qualification and rejection before supplier dispatch/spend; do not repeat the repaired immutable-declaration gap as current.
- **A34 / P2 remains open for restart/replica recovery.** Source tickets are process-local at `server/live-trip.mjs:43`; operation/family registries at `server/planning-operations.mjs:42–45`; Google frame authority at `server/google-venues.mjs:56`. Define supported deployment/recovery and refresh source authority deliberately while preserving durable spend.
- **A26 / P1 remains open for unsaved native process loss.** Android `native/android/app/src/main/java/app/miloroute/MainActivity.java:90–111` constructs and loads a WebView, while `:114–118` retains the existing page only for supported configuration changes. iOS `native/ios/Miloroute/TripWebView.swift:22–26,34–54` reloads the origin/new view. This review did not perform physical process-loss acceptance.
- **Refine A13 fairness acceptance with shared NAT and mobile/IPv6 address changes.** `server/app.mjs:72` chooses a trusted forwarded IP or socket address as principal. `server/provider-budget.mjs:222–224` hashes that principal into daily supplier quotas; `server/planning-operations.mjs:81,88` binds family/entry ownership to it. Distinct travellers sharing an address share principal capacity; an address change changes operation ownership and the per-principal quota bucket. Accept deliberate recovery and fairness under these conditions, retain global spend limits, and describe the contract as per-IP rather than per-person. This is a code-backed refinement, not a reproduced abuse or outage.

No genuinely missing P0/P1 technical issue ID was found in this bounded refresh. Existing A05/A06/A13/A26/A31/A34 cover the broader supplier, operation, native and deployment boundaries; use stable IDs rather than duplicate rows.

## Source hashes at evidence packaging

| Parent source | SHA-256 |
| --- | --- |
| `public/trip-source-preparation-ui.mjs` | `774a485cac2383a0ec06e58b4e0b4ba2c128fff0bbb34ee07ccb29d0e4cae9e3` |
| `server/live-trip.mjs` | `2134dc24370e13926d1f754eb089fea1d5c6a037e59ea21fce2b791c806ffe62` |
| `server/planning-operations.mjs` | `4a3772c5a5b194b23548a29cb04c521f6c0a1fbae677a36c4220bdc2efbf3a25` |
| `server/google-venues.mjs` | `4531a72d80ce241729801858324abd5a0823c667923cb42b99057363c66f6db3` |
| `server/app.mjs` | `45795e9d63bfbabf3c28d16a5e92dab3bdcf9451362171d4313a6c890243a508` |
| `server/provider-budget.mjs` | `fd49193551d5f4ded39c311933a9dad08259b6dadc7588825e81e0afee2ae2af` |
| `native/android/app/src/main/java/app/miloroute/MainActivity.java` | `20f0b6fe2d124f4cf8b6c303e57da7f2e0247c9f8d1510f3bfaeac9bd14d8bbb` |
| `native/ios/Miloroute/TripWebView.swift` | `a52045331413710739afedfbdd87f72a2e4137935ace189f11b2c1930c28b204` |

## Limits

Static read-only source review plus the already captured isolated actual-service synthetic reproduction. No authentic price/inventory, paid provider, hosted outage/load/restore, signed receiving-app/native lifecycle, screen-reader/foldable or uncoached-traveller acceptance was performed. No contention, corruption, security exploit or fairness outage is asserted. No claim that configuration attestations prove provider rights or availability. Parent full gate receipts remain owned by root; isolated candidate source is not substituted for accepted parent source.
