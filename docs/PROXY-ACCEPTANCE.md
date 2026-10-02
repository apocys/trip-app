# Reverse-proxy request boundary acceptance

Automatic search now adds an exact 262144-byte envelope for `/api/itinerary-search`, with 24 privately registered candidates assessed together. The current 31-check Caddy run also rejects content-length/chunked overflow before the adapter and verifies seven raw search aliases keep the ordinary 16384-byte limit. Ordinary comparison stays 65536bytes; production HTTPS/provider acceptance remains separate.

Both deployment recipes use `deployment/Caddyfile`. The proxy must preserve the server's supported request limits: **65,536 bytes** for `/api/itinerary-comparison`, **16,384 bytes** for other paths. These are explicit byte counts. Decimal `16KB` is only 16,000 bytes, and applying it to every path prevents supported combined comparisons from reaching the app.

The fix uses mutually exclusive raw-URI expression matchers with the existing single reverse proxy. The larger envelope is case-sensitive and unnormalized: only the literal comparison path, optionally followed by a query, receives it. The app still rejects unsupported query fields. Encoded, mixed-case, repeated-slash, dot-segment, suffix and trailing-slash aliases receive the ordinary limit. Server validation, same-origin rules, rate limits, provider budgets and independent per-journey limits remain in force. Unsupported bodies and malformed requests cannot authorize a provider query. Host/IP forwarding, disabled access logs and the existing upstream timeout are preserved.

The [official request-body reference](https://caddyserver.com/docs/caddyfile/directives/request_body) documents byte limits and HTTP 413 on reads above the cap. The actual Caddy adaptation and local proxy run verify the deployed middleware, beyond a source-text assertion or direct Node-only test.

## Reproduction and boundaries

The reusable local acceptance script requires already installed Docker tooling and explicitly available local images. Supply cached image identifiers as `PROXY_BOUNDARY_APP_IMAGE` (Node 22) and `PROXY_BOUNDARY_CADDY_IMAGE` (Caddy 2), then run:

```sh
node scripts/proxy-boundary-check.mjs
```

The command does not pull images, activate provider accounts, publish a service, request device permissions or change existing containers. It mounts current application sources and the actual Caddyfile read-only in its own internal network, without host ports; fixture endpoints/source records remain TEST ONLY. Every test container/network has an exact run-owner label and is removed afterward. The script clears an old PASS before starting and verifies source/configuration hashes at the end. No production credentials or precise private trip inputs belong in its evidence.

The recorded RED phase used a read-only snapshot of the original Git Caddyfile. The same three-itinerary DTO first passed the direct current app, then failed through that proxy. This historical failure is retained separately from the current GREEN run. The ordinary and combined exact-limit checks use declared transport whitespace padding; the primary comparison does not. Alias limits are measured using clearly labelled fixture-only body readers, because a production 404 that never reads its body cannot prove a proxy byte limit.

App-originated JSON responses retain their security headers and `Cache-Control: no-store`. Generic Caddy-generated 413 responses contain no trip result and have no Cache-Control header in this measured runtime. Their acceptance checks prove the rejection status and zero comparison/service invocations; they do not claim those responses are app JSON or inherit its complete header policy.

[The verification record](assets/proxy-boundary-verification.json) records the actual image/version, source hashes, accepted/rejected byte envelopes and HTTP outcomes. Passing local proxy tests establishes request forwarding and HTTP boundary behavior; it does not establish hosted HTTPS, external inventory, native guidance, store signing or physical-phone acceptance. Read [production gates](PRODUCTION.md) and [Hermes handoff](HERMES-HANDOFF.md) before live activation.
