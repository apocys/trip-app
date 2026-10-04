# Request lifetime and supplier isolation

This stage addresses A09/A10/A43/A45 in the [ranked roadmap](EXPERIENCE-ROADMAP.md). Estimate work retains its original road/source expiry, and every supplier subscription has its own cancellation/authority checks. **Controlled delivery passes the full frozen gate: 2,225 Node tests, 270 groups across 17 mandatory browser suites, lint/typecheck/build and source/build/served parity.** [Full receipt](assets/project-reassessment-release-verification.json); all 567 executable fingerprints were checked unchanged before integration. Authentic suppliers, deployment deadlines, signed phones and production operations remain separate acceptance.

## Behavior

- The HTTP request captures cancellation before parsing its body. Observed response close/request abort propagates through estimates, hotels, EV catalog/tariffs, restaurant discovery, road/meal/fuel/charging corridors, detours and itinerary comparison/search.
- The original road and caller assumptions are captured before asynchronous work. Expiry is checked around supplier awaits, after budget reservation and before publishing fresh estimates, source tokens, detail tickets or sessions. Expiry errors retain their original meaning.
- Shared requests keep independent subscriptions. A cancelled/expired caller receives no fresh result. A still-valid caller can finish the same paid request; one cancelled subscriber does not abort everyone else.
- When the last subscriber leaves, upstream work is aborted. Ignored-abort fetches, reads and asynchronous reader cancellation retain capacity until their physical promises drain. Bounded busy feedback prevents an immediate replacement flood, and abandoned results do not populate caches.
- Attempt reservations already spent remain counted, even if the caller leaves while the durable reservation completes. A checkpoint prevents a later supplier dispatch after cancellation/expiry. No cancellation refund is inferred.
- Geography lane ownership follows successful synchronous coalescer admission. A throwing final guard owns no lane; pacing remains synchronous, and draining work keeps its lane.
- Returned fuel/charging records are detached on fresh, coalesced, cached and stale-cache paths. The internal national dynamic feed retains shared read-only indexing to avoid per-consumer copies of the large feed.
- The local Google identity bridge checks before and after its bounded mapping read. A pre-aborted consume does not spend its token; an already-started consume remains one-use after abandonment. This adapter makes no Google request or budget reservation.

The public provider query API accepts optional `{signal, check}`. EV price queries retain their separate expected-coordinate argument. Explicit controller/generation guards in the UI remain necessary to prevent an old result replacing newer input.

## Evidence and remaining work

Meaningful regressions first reproduced the old expiry/disconnect behavior in an isolated clean base, the geography admission latch and nested cache leakage. Tests exercise real loopback HTTP close, shared HTTP survivors, spent ledger waits, every supplier path, bounded body reads and held physical cancellation. Google tests preserve concurrent one-use rules and prevent late frame publication after observed close. The [stage evidence index](assets/request-lifetime-stage-lineage.json) retains the exact RED/GREEN and links the frozen full-release receipt.

This does not set an end-to-end proxy deadline (A12), provide per-plan query fairness (A13), isolate in-memory plan admission/eviction (A11), recover source authority after restart/replica routing (A34), or prove upstream prices/rights/availability. An upstream that never settles can hold its bounded slot until operational recovery; no unbounded retry loop is introduced. Those limits remain in the roadmap.
