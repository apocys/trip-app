# Trip continuity: safe history, local meal policy and honest retries

**Later controlled delivery:** [Travel-day context and current source-bound acceptance](TRAVEL-DAY-CONTEXT.md) add planned arrival, stay/contact context, safe keyboard progress and disclosed saved routing. The [current roadmap](EXPERIENCE-ROADMAP.md) owns current status; original receipts below keep their scopes. Signed receiving-app and production acceptance remain open.

This stage keeps a traveller's current trip and declarations usable when storage or searches fail. It adds no booking authority, traffic feed, live availability or production deployment.

## Visible behavior

- Saved road/sample histories show a short unavailable notice and Retry when reading fails. Retry reads without writing. Deliberate Clear remains separate. Save/Delete and road progress fail closed on any invalid original record or excess history; normal full histories retain their established newest-ten roads/newest-twenty samples Save policy.
- Saved roads carry their own validated meal preferences. Legacy/malformed preferences require an explicit review. Easy and Customize reveal the whole confirmation above mobile navigation, with source-entry explanation and no overlapping route-ready toast. Dated meal notes and fixed stays remain.
- Full ticket registries preserve valid existing tickets and return a capacity response rather than evicting authority. Public route/charging/fuel and corridor preflight avoid dispatch when already full; exact post-await admission handles concurrent publication.
- Capacity, ordinary rate limits, expiry and supplier unavailability remain distinct in the affected planner actions. Road/source throttles respect the server Retry-After cooldown, retain declarations and enable only a deliberate retry; elapsed timers do not restart provider work.

## Contract boundaries

Road/schema and hotel/EV field-value validation precede capacity admission and supplier dispatch, after source/expiry/cancellation checks. EV field validation reuses the provider's pure validator; a syntactically valid model still requires the fresh model catalog. Capacity preflight is not a reservation and does not guarantee later publication.

The bounded ticket stores admit serialized evidence plus record overhead, with a nominal combined envelope of 52.75 MiB per service instance. This is not measured process heap or a latency/fairness guarantee. Shared deadlines, fair per-plan budgets and restart/replica authority remain A12/A13/A31/A34.

Saved snapshots contain user declarations and historical roads, not revived supplier/session quotes. Meal-policy restoration must not start hotel/meal/energy discovery or session quoting. Online Open performs a separate automatic road recheck; routing disclosure and budget acceptance remain required. Stored road root failures and mixed records have different regression coverage. Do not call deliberate Clear a recovery of damaged data.

## Current acceptance and remaining issues

The [unchanged full receipt](assets/continuity-release-verification.json) passes **2,348 Node tests and 366 browser groups across all 21 mandatory suites**, lint on 455 files, both typecheck projects, isolated build/served parity, 229 runtime files and 172 served shell assets. All **580 executable fingerprints** match the source after the run. The receipt retains its original dirty base `dd42945bf8d08af53f8d359d8d9e8d9fcbe29dc3`; integrating those same bytes is not a clean-revision rerun. Shell content is bound to `a67b4b46963337a40d94dffc11efc7db6484577d40ee30fbaceed68002b9796b`.

| Finding | Controlled result | Boundary still open |
| --- | --- | --- |
| A11 | Bounded ticket admission, validation before capacity, preserved authority, distinct errors and deliberate cooldown retry | Measured heap/load, end-to-end deadlines, per-plan fairness and replica/restart acceptance are separate A12/A13/A31/A34 items |
| A40 | Whole sample-history protection, short Retry/Clear and failed-mutation input retention | Broader local inventory and privacy acceptance remain A32/R22 |
| A47 | Whole road-history protection before Save/Delete/progress, explicit unavailable/Retry and byte-preserving failed mutations | Retry does not repair a damaged record; deliberate Clear deletes it. Optional legacy meal metadata remains governed by A46 |
| A46 | Trip-local meal preferences and visible EN/FR Easy/Customize legacy confirmation, with no meal/energy discovery from restoration | **Partial:** automatic online saved Open road recheck still needs explicit routing disclosure and budget acceptance; signed-device acceptance remains open |

Four new mandatory served suites cover [sample history: 21 groups](assets/continuity-current-sample-history-browser.json), [saved meal policy: 22](assets/continuity-current-saved-meal-policy-browser.json), [road history: 19](assets/continuity-current-road-history-integrity-browser.json) and [capacity/rate limits: 34](assets/continuity-current-planner-capacity-browser.json). Controlled browser checks use real local orchestration and synthetic suppliers. Rate-limit cases verify Retry-After, preserved declarations, no request during cooldown and no automatic dispatch after it. Meal-policy cases measure whole visible mobile confirmation targets. Road/sample cases include mixed records, root/record limits, denied reads/writes, EN/FR keyboard Retry and recovery focus.

[Byte lineage](assets/continuity-lineage.json) retains original RED/GREEN logs, historical candidate receipts and all 21 current full-gate reports. An earlier concurrent-development diagnostic has three failures; it is not a release acceptance. The subsequent frozen complete gate passes all 2,348 tests. Its budget test also passed in isolation; the earlier failure's cause is unproven.

The [47-item ranked roadmap](EXPERIENCE-ROADMAP.md) now records **35 open, three partial and nine controlled delivered scopes**. Authentic complete itineraries and cash/access/EV backup, supplier and visual rights, exact signed physical phones and receiving navigation apps, hosted recovery/privacy/economics, and uncoached travellers remain unaccepted. No production service has been deployed.
