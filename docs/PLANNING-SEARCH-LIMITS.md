# Planning search controls and integration repairs

4 October 2026 · A12/A13/A08/A31/A39 scoped implementation. The ordered [47-item review](PROJECT-REVIEW-2026-10-04-PLANNING.md) remains the backlog. These repairs advance the local planner; authentic trips, signed phones, hosting and traveller acceptance remain open.

**Subsequent A23 delivery:** [cache-aware meal pacing](MEAL-SEARCH-PACING.md) preserves this stage's limits and source contracts. It removes warm-source padding; complete stop/query/time preflight remains open. The original integrated revision and receipt below are historical evidence.

## Behaviour

One deliberate Find options / Create trip drafts owns a transport-only operation through hotel, fuel/charging and meal discovery, generated roads, fuel sizing, EV arrival/session estimates and private comparison. The server retains the original road authority, declared inputs and one fixed **90-second** source-family lifetime. Each HTTP request, including its body, has **28 seconds**; a new stage or retry cannot renew the family clock. Original source expiry remains binding. Startup transport/body latency conservatively consumes returned remaining time; receiving the response cannot extend a resumed family deadline. Typed EN/FR outcomes distinguish time, allowance and invalid-operation failures, with existing itinerary/declarations preserved. A deadline ends logical delivery; a stubborn supplier can still physically drain.

Semantic equality accepts reordered equivalent object fields while retaining value/type/array-order validation. Fuel sizing binds its genuine direct `quoteToken`/single `routeIds` schema; wrapped, missing, multiple or foreign roads remain rejected. The ordinary downstream source/price validators stay authoritative.

Finished/cancelled operations retire through a same-origin bounded cleanup request. Capacity remains held until all owned coalesced supplier/reservation work physically drains. Successful persisted reservations remain spent after cancellation; no refund or reset occurs. Fresh deliberate client attempt nonces distinguish cleanup authority, while every attempt on the same caller/root keeps its original deadline, source family and counts. Late cleanup cannot revoke a newer attempt. Identical active startup replay remains idempotent. Tombstones are retained until original source expiry and drain; retention is bounded and refuses excess rather than evicting spend.

The first three authenticated cleanup attempts per token remain available after ordinary API rate exhaustion; malformed attempts consume this exception too. Later cleanup replays use ordinary pacing while the retirement action remains idempotent. It does not reset that rate counter. Origin, exact method/path/query, small JSON body and caller/token checks remain; unknown/foreign callers gain no exemption. An unreceived startup token cannot be retired by the browser and expires server-side.

Cold supplier dispatch selects an eligible active coalesced caller and reserves its captured operation permit. Paid providers persist caller/global reservations before fetch; cache hits and joined work avoid duplicate dispatch admissions. Independent subscribers retain cancellation and authority checks. A family road-capacity preflight precedes global ticket publication.

Short loading labels/icons now identify route, stays, energy, meals and assessment beside Milo. The held EN390 and FR320 hotel states restore missing labels without adding paragraphs. Cancel, declared fields and scrolling are retained. The new client module is included in the coherent service-worker shell; basic same-day Easy generation joins the mandatory release browser suites.

## Configured ceilings

| Cold work | Family allowance |
| --- | ---: |
| Restaurant discovery | 12 |
| Hotel queries | 6 |
| Toll queries | 24 |
| EV tariff/session queries | 9 |
| Routing | 15 |
| Fuel discovery | 3 |
| Charging discovery | 4 |
| Geocoding | 8 |
| Vehicle catalogue | 1 |

Geocoding and vehicle-catalogue ceilings are configured here; ordinary address/catalogue requests are outside this operation flow and are not claimed to share its family allowance.

Paid daily caller ceilings are restaurant 24, hotel 8, toll 32, EV 16 and routing 24. Configured global daily/monthly limits still apply; restaurant global daily attempts remain capped at 38. These are request reservations, not guaranteed supplier billing or equal per-person allocation. Shared NAT users can share a caller identity; changing networks/VPNs can change it. Trusted proxy identity must come only from the controlled proxy.

The private version2 ledger retains salted daily HMAC caller keys rather than raw IPs. This is pseudonymous accounting, not anonymous data. The **16 KiB** ceiling remains; supported new-caller admission is **121 per UTC day**, derived from complete five-provider rows and maximum accepted global counters. Existing valid compact v2 ledgers with more rows are read without dropping counters. Status distinguishes caller and byte capacity; known callers can still reserve within their own/global/byte limits. Rollover removes expired daily caller rows while preserving monthly global spend. Single-host private local storage remains the supported scope.

## Operator migration and rollback

Stop every application instance, preserve the current private ledger, then deliberately migrate an existing valid v1 ledger:

```sh
node scripts/init-provider-budget.mjs --migrate /absolute/private-state/budget.json --instances-stopped
```

For new private state, the ordinary initializer now creates v2. Directory/file ownership and 0700/0600 requirements remain. Requests never initialize, migrate, replace or reset state. Migration preserves global counters; historical v1 per-caller spend cannot be reconstructed. Existing v2 migration is refused rather than reset. Keep the latest counters through rollback and use a v2-compatible binary; older v1-only code fails closed on the ledger. Hosted shutdown/restore/rollback rehearsal remains A06/A34.

## Remaining boundaries

A12/A13 stay open. Operation binding still applies only when the operation header is supplied on the supported nine endpoints. Legacy/manual routes and direct discovery retain HTTP/API/global paid protections but do not yet share the whole-plan family allowance. Captured energy/rest/fees/targets/filter declarations are not all enforced against every later payload. Free-provider persistent caller accounting, distributed enforcement and measured supplier economics remain open.

The charging ceiling now covers three distinct cold corridor areas plus one shared national dynamic feed. A coupled synthetic test uses the real static/dynamic adapters and admission, including cache reuse and refusal of a fifth cold dispatch. It proves the configured admission boundary, not authentic directory coverage, fresh availability or a feasible charging stop.

A23 also needs supplier/time feasibility before discovery. Source-backed bounds allow six dated meal windows, each with up to three distinct search areas: **18 cold restaurant calls** for one fully expanded road, versus the **12-call** family allowance. Three generated hotel branches can declare up to 18 corridors / 54 cold calls; their required two-second spacing can alone exceed the 90-second family clock. These are worst-case bounds, not measured production demand or guaranteed dispatch counts; cache/coincident areas can reduce work. Current served fixtures inject suppliers, so their success does not prove the combined real-adapter admission/pacing path. Choose an explicit supported expansion, share compatible sources within rights, or refuse/qualify coverage before paid work. Do not merely increase caps or silently omit required meals.

After the original family deadline, a valid old road does not create a renewed search lifetime. The UI still needs an explicit truthful Recheck-road recovery instead of generic retry copy. Candidate-local qualified alternatives remain A14: shared expiry/integrity/cancellation must reject the batch; independently assessed survivors need stable identities and their own dependency deadlines. The held road-generation view already exposes Check trip inputs after source preparation, and Candidate checks counts reset within individual branches; A16/A39 must clarify the unfinished workflow and what progress measures. Setup clarity, complete party cash, real entrances/hours, reachable EV backup, licensed Google/visual identities, signed physical phones and production operations remain separate ranked items.

## Changed implementation surfaces

- `public/planning-operation-request.mjs`, `public/app.js` and source-preparation modules carry one bounded transport operation through discovery and comparison; the existing shell manifest/worker include its exact bytes.
- `server/planning-operations.mjs`, `server/request-lifetime.mjs`, `server/app.mjs` and `server/live-trip.mjs` own family authority, semantic/direct fuel binding, deadline/drain-aware cancellation, retirement and ticket preflight. Supplier/corridor/detour modules propagate that context through their existing paths.
- `server/provider-budget.mjs` and `scripts/init-provider-budget.mjs` retain private spend and explicit migration/capacity diagnostics. Existing provider tests use the same v2/private-principal contract.
- New planning regressions, real-adapter charging tests, held-stage checks and the actual local proxy fixture extend the existing release gate. GPS browser timing is stabilized; native GPS runtime is unchanged.

Existing source validators, icon translations and coalescer patterns are reused. Semantic comparison and the distinction between render identity and workflow stage remove two integration ambiguities. No dependencies were added.

## Integrated revision

Executable source is integrated in [9c208a9](https://github.com/apocys/trip-app/commit/9c208a9e1eb6e08795fc1c1c835fb68362392b50) on `main`. The original full receipt deliberately retains dirty documentation base `6dca19d`; all 599 captured executable hashes match the integrated source. This is byte-parity verification, not a newly claimed clean-clone run. The proxy receipt matches all 235 mounted runtime/configuration/probe sources.

## Verification

**2,540 Node tests and 425 browser groups across all 24 mandatory suites**, lint, both typechecks and isolated source/build/served parity passed. All 599 executable fingerprints remained frozen; 232 runtime files and 174 served shell URLs matched. [Original full receipt](assets/planning-limits-release-verification.json) and [exact byte lineage, all browser receipts/raw logs and failed attempts](assets/planning-limits-lineage.json). Controlled suppliers and browser sensors are synthetic. The actual Caddy probe uses the unchanged 35-second proxy timeout and current 28-second application deadline; it is local HTTP acceptance, not TLS or hosted production. Failed attempts are retained alongside the accepted final receipt.

The GPS harness failure was a running test-clock boundary race. Pausing before the real tap now proves exactly 69,999 ms pending and 70,000 ms cancelled on Android/iOS fixtures, with no late pin or reverse lookup. Runtime GPS policy was unchanged. [Clock proof](assets/planning-limits-gps-clock-proof.json).
