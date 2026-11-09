# Owner panel verification — 9 November 2026

**The owner panel is live on staging, with authenticated hosted acceptance and a fresh passing automated release gate. Full-product production readiness remains false.** See the [owner guide](ADMIN-PANEL.md) for setup, provider fields and controls.

The separate `/admin` page identifies six provider key fields, key-free sources and setup links. It offers write-only key replacement, requested/current switches, prerequisites, Save/Apply and admission limits. KPIs describe configured switches and this app’s UTC admissions/API observations, rather than invoices, account-wide spending, users or completed trips. Unknown values stay unknown. Opening the panel does not probe supplier health.

## Accepted automated evidence

Frozen executable source: `37a5cf3f672f3eb60e86ef0b261e5fd6c34f7809`. Runtime: `5eff23aa417985f03f6d4229259f135dd766b482d10643154d2d22a937698c78`, schema2, 282 files. Documentation/evidence commits may follow without changing this accepted runtime.

| Check | Result | Scope |
| --- | --- | --- |
| Node tests | **3,409 passed; zero failed/skipped** | Includes 33 focused admin security/runtime/UI/release cases; do not add those twice. |
| Mandatory browser gate | **47/47 suites, 614 groups passed** | Controlled served-browser journeys with synthetic suppliers; no genuine provider or phone certification. |
| Lint, typecheck, build | **Passed** | Clean source and source/build/served parity. Recorded toolchain is retained in the summary. |
| Additional admin browser proof | **10 groups passed** | Ordinary local runtime and explicit DTO/XSS fixtures; zero page errors or external/provider requests. |
| Admin evidence continuity | **9/9 source fingerprints match** | Six screenshots visibly marked TEST ONLY with synthetic counters. |
| Scoped visual review | **93/100, pass** | French 320/390 px, English desktop and controlled large-layout checks; not an accessibility certification or overall product grade. |

[Release summary](assets/admin-2026-11-09/release-summary.json) · [Admin browser report](assets/admin-2026-11-09/admin-browser-report.json) · [French mobile overview](assets/admin-2026-11-09/admin-overview-fr-390.png) · [Provider controls](assets/admin-2026-11-09/admin-provider-fr390.png) · [English desktop](assets/admin-2026-11-09/admin-overview-en-1440.png).

The complete source-bound local receipt is `work/release-gates/full-ZB8qb6/release-verification.json`; its fingerprint is in the published summary. Earlier failed runs are preserved separately. The managed-source test fixture now uses one clock throughout. The GPS harness waits for a completed GPS fix before editing another field; the old race was reproduced with a delayed reverse lookup, and the corrected normal/delayed four-case runs passed without changing consumer code or coordinate assertions.

## Typing measurement

The unchanged **100 ms per-phase p95** threshold passes in the existing traveller-input regression across 162 browser samples (138 trusted keystrokes and 24 scripted native-control changes): **7.1 ms median, 14.0 ms p95, 30.2 ms maximum**. This measures input event to next animation frame, not physical paint or phone IME latency. Informational LongTask observations are retained separately in the summary; this is not a zero-LongTask certification. Native pickers, source-declaration latency and physical-phone acceptance retain their stated limits.

## Hosted acceptance

The existing [staging owner panel](https://miloroute.spawnkit.ai/admin) is live with the exact accepted artifact. A fresh stopped-state backup/CAS passed; provider values and both admission ledgers remained unchanged. The owner bootstrap is private and no plaintext password file was transferred. Admin assets return 200 with correct MIME/no-store; unauthenticated status returns 401 and private paths return 404. Liveness is 200; readiness deliberately remains 503 while production gates are open. The document also sets no-referrer metadata.

A real owner login through the hosted UI succeeded. The dashboard showed current KPIs, nine provider cards and six empty key fields. The exact TomTom key name, prerequisites, requested activation, usage limits and Save/Apply controls were inspected. No key/config form was submitted, and no supplier, provider-account, phone or proxy action was performed. Mutation/recovery proof remains the separately labelled local synthetic evidence.

[Sanitized deployment receipt](assets/admin-2026-11-09/staging-deployment.json) · [Hosted UI acceptance](assets/admin-2026-11-09/hosted-ui-verification.json). Actual account/admin screenshots remain private locally and may be shown directly to the owner; only TEST ONLY captures are published here.

## Implementation and simplification

- `public/admin.html`, `admin.mjs`, `admin.css`: one independent French-first owner page, concise KPI cards and collapsible provider settings. Traveller screens import none of it.
- `server/admin-control.mjs`, `server/app.mjs`, `server/index.mjs`, `server/google-venues.mjs`: private owner authentication/settings, safe real counters, guarded routes and explicit coherent provider restart.
- `scripts/admin-setup.mjs`, `scripts/shared-host-release.mjs`, deployment examples/recipes and [owner guide](ADMIN-PANEL.md): out-of-band bootstrap, persistent private state and reviewed legacy rollback.
- `tests/admin-control.test.mjs`, `admin-runtime.test.mjs`, `admin-ui.test.mjs`, release-helper regressions and `scripts/admin-browser-check.mjs`: authentication/CSRF/origin/throttling, revisions, key redaction, held/revoked intent, apply recovery, ledger preservation, keyboard/error states and consumer-worker isolation.

Save prepares settings; Apply activates a coherent app configuration and warns that searches stop. This replaces implicit partial activation. Older runtimes ignore owner overrides, so rollback requires explicit reconciliation. No panel action initializes, migrates or resets a billing ledger.

Supplier rights, paid-provider access, genuine food/aire coverage, permanent operations and physical-phone acceptance remain separate open production gates. TollGuru’s trial remains on hold. Saving a key grants no supplier permission and buys no plan.
