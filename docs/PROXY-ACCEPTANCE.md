# Reverse-proxy request boundary acceptance

The proxy supports **65,536 bytes** for the exact `/api/itinerary-comparison`, `/api/planning-reviews/register` and `/api/planning-reviews/prepare` paths; **262,144 bytes** for `/api/itinerary-search`; and **16,384 bytes** everywhere else, including the other planning-review endpoints. Both deployment recipes use `deployment/Caddyfile`. These are explicit byte counts: decimal `16KB` is only 16,000 bytes.

The current local Caddy run passes 67 checks. A genuinely source-issued, privately compared three-road review is 36,944 bytes without transport padding: the previous Caddy configuration returned 413 while the current Node app accepted it, and the corrected proxy accepts it. Exact 65,536-byte registrations also succeed with content-length and chunked requests. Prepare boundary packets reach typed private validation; they do not qualify a hotel replacement or mint a preview. Overflow, fourteen additional raw review aliases, the unchanged comparison/search boundaries and client-IP forwarding are checked with the actual cached Node 22/Caddy 2 runtime. Production HTTPS/provider acceptance remains separate.

The fix uses mutually exclusive raw-URI expression matchers with the existing single reverse proxy. The larger envelope is case-sensitive and unnormalized: only the literal comparison, review-register and review-prepare paths, optionally followed by a query, receive the 65,536-byte envelope; the literal search path receives 262,144 bytes. The app still rejects unsupported query fields. Encoded, mixed-case, repeated-slash, dot-segment, suffix and trailing-slash aliases receive the ordinary limit. Server validation, same-origin rules, rate limits, provider budgets and independent per-journey limits remain in force. Unsupported bodies and malformed requests cannot authorize a provider query. Host/IP forwarding, disabled access logs and the existing upstream timeout are preserved.

The [official request-body reference](https://caddyserver.com/docs/caddyfile/directives/request_body) documents byte limits and HTTP 413 on reads above the cap. The actual Caddy adaptation and local proxy run verify the deployed middleware, beyond a source-text assertion or direct Node-only test.

## Reproduction and boundaries

Set `PROXY_BOUNDARY_OUTPUT_DIR` to a fresh evidence directory to preserve an independent run without replacing the default report files. Review checks use a separate client container so they retain independent real rate-limit identity, and retire completed generation operations rather than expanding planning allowances. All test resources are owner-labelled and removed.

The reusable local acceptance script requires already installed Docker tooling and explicitly available local images. Supply cached image identifiers as `PROXY_BOUNDARY_APP_IMAGE` (Node 22) and `PROXY_BOUNDARY_CADDY_IMAGE` (Caddy 2), then run:

```sh
node scripts/proxy-boundary-check.mjs
```

The command does not pull images, activate provider accounts, publish a service, request device permissions or change existing containers. It mounts current application sources and the actual Caddyfile read-only in its own internal network, without host ports; fixture endpoints/source records remain TEST ONLY. Every test container/network has an exact run-owner label and is removed afterward. The script clears an old PASS before starting and verifies source/configuration hashes at the end. No production credentials or precise private trip inputs belong in its evidence.

The review RED phase uses a read-only snapshot of the original Git Caddyfile. The same genuinely assessed review packet first passes the direct current app, then fails through that proxy. The GREEN run preserves the application and test source hashes. The earlier comparison/search reproduction remains historical evidence. The ordinary, comparison, search and review exact-limit checks use declared transport whitespace padding; the primary comparison does not. Alias limits are measured using clearly labelled fixture-only body readers, because a production 404 that never reads its body cannot prove a proxy byte limit.

App-originated JSON responses retain their security headers and `Cache-Control: no-store`. Generic Caddy-generated 413 responses contain no trip result and have no Cache-Control header in this measured runtime. Their acceptance checks prove the rejection status and zero comparison/service invocations; they do not claim those responses are app JSON or inherit its complete header policy.

[The historical comparison/search verification record](assets/proxy-boundary-verification.json) records the actual image/version, source hashes, accepted/rejected byte envelopes and HTTP outcomes. Passing local proxy tests establishes request forwarding and HTTP boundary behavior; it does not establish hosted HTTPS, external inventory, native guidance, store signing or physical-phone acceptance. Read [production gates](PRODUCTION.md) and [Hermes handoff](HERMES-HANDOFF.md) before live activation.
