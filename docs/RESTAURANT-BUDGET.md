# Persistent restaurant request limits

**4 October 2026 · R20 partial delivery.** Production restaurant discovery now uses the existing private provider ledger. Restarting the app or starting another process on the same host cannot restore spent restaurant attempts. No provider account, paid service or production deployment has been activated.

## Configuration and scope

Production requires the approved owned/commercial HTTPS source, its explicit enable/approval flags, an initialized private ledger and positive `TRIP_RESTAURANTS_DAILY_LIMIT` / `TRIP_RESTAURANTS_MONTHLY_LIMIT`. Missing or malformed caps default to no permitted calls. An unavailable, corrupt, inaccessible or locked ledger stops dispatch; it never initializes or replaces itself from a request.

The effective daily cap is the smaller of the operator setting and **38 attempts**. Each attempt reserves a full 131,072-byte accepted response against the existing 5,000,000-byte daily allowance: 38 reservations total 4,980,736 bytes. This is a conservative response reservation, **not a transport-byte firewall**; oversized chunks can arrive before the response is rejected. Monthly limits remain operator-set attempt counts. UTC dates govern rollover; a backward clock cannot restore quota.

Reservations are synced before upstream dispatch. Failures, timeouts, oversized responses and a cancelled client's already-started work remain counted. No automatic retry, queue or stale-source fallback is added. Source caching remains ephemeral and subject to source permission; a fresh cache hit or coalesced identical request avoids another attempt. Distinct requests remain excluded while the shared lane reserves or fetches. The two-second process-local interval starts at actual upstream dispatch, including when ledger reservation was delayed.

The persistent ledger supports **one host and a private local filesystem**. Separate local processes share attempt caps; their pacing and caches remain process-local. Different hosts, NFS, shared edge rate limits, per-traveller/per-plan allowances, billing-unit accounting, source health alerts and actual supplier spending remain open. Request counts cannot guarantee the final provider invoice. Google UI Kit quotas are separate.

## Operator handoff and rollback

Follow [Hermes's private-state setup](HERMES-HANDOFF.md#private-state-and-spend-guard). Managed Compose retains `/state/budget.json`; private-OSRM Compose now mounts a separate writable `/budget/budget.json`, keeping its licensed provider state read-only. Both recipes expose zero restaurant caps by default. Pre-create the host budget directory as UID/GID 1000 with mode 0700 and initialize the 0600 ledger once while every application instance is stopped. Docker's automatic root-owned directory creation is insufficient. Preserve the file across restarts and image changes.

`node scripts/provider-preflight.mjs` rejects explicitly enabled production restaurants when the quota is missing or exhausted. It makes no upstream health probe. Public `/api/providers` shows restaurant budget usability without exposing paths, detailed counters or credentials; local preflight provides operator counters. Exhaustion returns an empty `budget-exhausted` result, never fictional listings.

The existing v1 ledger accepts an optional `restaurants` row and preserves other provider rows. **Downgrading to a binary from before this change after restaurant usage has been written rejects the whole ledger**, disabling all its paid lanes. An [actual old-module compatibility probe](assets/restaurant-budget-downgrade-verification.json), using source from `90b1dd6`, verifies the refusal leaves the ledger byte-identical and the current module can resume without erasing restaurant counts. Its [captured source](assets/restaurant-budget-downgrade-probe.txt) remains separate from container or hosted rollback acceptance. Use a rollback build that understands the row; preserve the latest counters. Do not remove the row, reset the file or restore a lower-usage backup to make an old image run. A crashed lock still requires all app processes stopped and operator inspection before removing only the stale lock.

## Verification

Run `node --test tests/restaurant-budget.test.mjs tests/provider-budget.test.mjs tests/restaurants.test.mjs`. The retained [stage evidence](assets/restaurant-budget-verification.json) covers synced-before-fetch counts, failed/oversized/timed-out calls, restart and period rollover, backward clock, the 38-attempt ceiling, zero caps and missing/corrupt/crashed-lock state, cache/coalescing, delayed reservation pacing, independent local lanes and separate Node processes, default live-service wiring, public diagnostics and no-probe preflight. All upstream responses are TEST ONLY stubs; the tests do not establish source rights, live uptime or actual spending.

Both Compose recipes are parsed with `docker compose ... config --quiet`; no containers are launched. The stage also retains the full automated release receipt. Actual staging outage/rollback drills, durable distributed enforcement, monitoring and pilot economics remain required before R19/R20 acceptance closes.
