# One installed app release at a time

**Later delivery — 4 October 2026:** [Installed app repair](INSTALLED-APP-REPAIR.md) advances A41 to controlled same-release recovery; A16 ordinary guidance uses addresses/pins. The [current roadmap](EXPERIENCE-ROADMAP.md) tracks 33 open, A08 partial and 13 controlled scopes. This document retains its historical observations and receipt scope; signed/hosted/authentic/traveller acceptance remains open.

**Follow-up recovery gap:** [A41](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a41) reproduces a missing active module remaining 503 after explicit update and online close/reopen. Integrity isolation remains valid; same-release repair needs its own implementation/acceptance.

Controlled installed-shell bridge delivered · A08 / R14 / R16 / R23 · v133. Broader migration, first-load and production acceptance remain open.

## Behavior

A controlled app navigation uses the active cache’s document and modules together, including URLs with a revision query. A waiting release cannot lend files to the active release. A missing active asset returns503 rather than substituting new executable bytes. Other pages, APIs, data and Google detail frames remain outside the shell.

Candidate installation binds the worker to the exact public manifest SHA256, then verifies each listed document/module/style/image against its expected bytes and MIME before caching. HTTP cache is bypassed; redirects, missing files, changed manifests and changed assets reject installation. Cache identity includes the complete release digest so a waiting candidate cannot overwrite the active release’s cache. Failed new candidates are removed; failed same-release attempts never delete existing active storage.

Natural activation keeps updates waiting while controlled app tabs remain open. Product code does not skip waiting, claim already loaded documents or reload them. Activation removes only obsolete Miloroute shell caches. Other applications’ origin caches survive. [Lifecycle specification](https://www.w3.org/TR/service-workers/).

## Maintenance

After any listed public/shared asset changes, run `npm run shell:refresh`. Commit the updated public manifest and worker binding alongside the change. `npm run shell:verify`, lint and build reject stale hashes or cache identity. The isolated full release build carries the verifier too. Refresh is local file generation, with no deployment, secrets, providers or new dependencies.

The verifier checks common literal module import forms and document script/style/manifest links against the shell list. This is a bounded dependency check, not a complete parser or proof about computed resource URLs. Review any new computed dependency and add required offline executable assets explicitly.

## Controlled acceptance

The handler reproduction starts with five failing regressions. Fifteen final shell tests plus twelve existing update-observer tests pass. They cover active-cache navigation/query isolation, missing entries, owned-cache cleanup, installation byte/MIME/redirect/network/status failures, manifest changes, cache identity and stale-generation maintenance checks.

A twelve-group actual installed-worker journey uses two deliberately incompatible mirror releases: a required startup DOM ID and its module references change together. A mismatched pair genuinely fails startup. Waiting reloads and second tabs render A/A; closing all controlled tabs allows B/B, including offline restarts. Changed manifest/asset bytes and an authentic bound missing-file404 reject candidates; unrelated caches survive and a missing active module responds503. These mirrors use test-only data, blocked external browser requests and no physical GPS or booking.

The existing installed-worker suite separately checks the real older fc1d0d2 client, unsaved addresses/vehicle declarations/focus, failed installation, externally forced controllerchange and genuine BFCache restoration. Prior candidates and failures must remain distinguished from final full-gate acceptance.

**2,110 Node tests and 268 browser groups across all 17 mandatory suites pass**, plus lint/typecheck, 225 matching runtime files and 170 served shell URLs. All 560 executable fingerprints remain frozen. [Original release receipt](assets/shell-coherence-release-verification.json), [all byte-exact originals and excluded intermediate attempts](assets/shell-coherence-lineage.json), [new installed coherence report](assets/shell-coherence-shell-coherence-browser.json), [existing update report](assets/shell-coherence-updates-browser.json), [initial five failures](assets/shell-coherence-red.log), [27 focused passes](assets/shell-coherence-final-green.log).

The raw RED TAP log retains its original indentation-only lines byte for byte; code/document whitespace checking excludes that witness-data file only.

The early externally forced activation test had an incorrect no-controllerchange expectation; actual browser evidence corrected it. The first mismatch-witness assertion also expected a browser-native error rather than the application’s explicit missing-element guard. Both were failed harness attempts. The first full gate also caught a storage assertion racing the queued dialog close event: it checked metadata after the ancestor dialog hid but before its handler reset the warning. The test now waits for the actual warning-hidden and field-description reset effects, with no product behavior change. [First failed full receipt](assets/shell-coherence-first-full-failure.json), [original command failure](assets/shell-coherence-first-storage-failure.log), [original browser failure](assets/shell-coherence-first-storage-failure.json). No earlier pass rescues final acceptance. The full gate independently repeats all suites on frozen final source.

## Remaining release boundaries

- A previously installed legacy worker keeps its original network-first handler while the bridge waits. This patch preserves the current document/module DOM contracts. Deploy this compatible bridge before any incompatible HTML change; a new worker cannot retroactively repair the older handler.
- The initial uncontrolled document still loads from the network. Installation does not claim it; its next explicit navigation adopts the verified cached release. Atomic origin deployment, first-load delivery and current signed WebView behavior still need operations/device acceptance.
- External DevTools/browser `skipWaiting` can replace a controlled document’s worker even without `clients.claim`. The retained-input/no-automatic-reload test covers that event; incompatible HTML/module coherence under externally forced takeover is not certified. Product code exposes no such command.
- Retain API compatibility for open older clients: shell coherence does not version or validate backend protocol changes. Accept origin/static/API rollout and rollback together under the operations gate.
- Manual release gates, authentic supplier data, hosted rollback, exact signed phones and physical accessibility remain unaccepted. Stored plans and quotes retain their existing historical/expiry semantics; this shell stage grants no new trip authority.
