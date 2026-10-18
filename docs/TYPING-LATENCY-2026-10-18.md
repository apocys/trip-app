# Input latency investigation — 18 October 2026

The reported slow character display has a confirmed client-side cause. Each address input event cleared an already-invalid route, refitted the map and invoked the host's full snapshot-change cascade. Twenty characters produced twenty invalidations in the isolated production-component regression. The cascade touches stop, timing, energy, discovery and readiness controllers; it is not an autocomplete request.

## Bounded repair

Address edits now track whether that endpoint is already being edited. The first edit still removes the confirmed point/road and notifies the host synchronously. Later characters preserve request-generation changes and lookup/road cancellation, but skip repeated no-op route/map/global redraws. Confirming a point, swapping and Reset clear the editing marker. Suggestions close and their expanded accessibility state resets on every edit. No authority invalidation is debounced.

The served component harness uses production `locations.mjs` with an explicitly synthetic map and supplier transport. It failed before the repair on repeated invalidations, then passed first-edit clearing, repeated typing, late lookup/road rejection and explicit search/reconfirmation. This is not a physical keyboard or live-provider test.

## Local measurement

One before/after browser run used the actual served app at 390×844 with sixfold CPU throttling and event-handler instrumentation. Typing 27 characters produced about 819 ms total address-handler work before and 34 ms after; overall run time including its fixed 400 ms settle changed from 1,810 ms to 654 ms. Observed worst input-to-animation-frame delay changed from about 194 ms to 46 ms. This is a local diagnostic comparison, not a Z Fold latency guarantee or controlled fleet benchmark. Browser warm-up, rendering and measurement overhead affect timings.

The phone was disconnected during this investigation. Raw measurements and local reports remain under ignored `work/typing-latency-20261018/` and `work/qa-location-typing/`.

## Verification

The final change passed 35 focused Node tests, six location-typing browser groups and all 11 just-in-time flow browser groups. Both TypeScript projects, source hygiene (577 files), build, shell binding verification and whitespace checks passed. The full release gate was not rerun. A [sanitized receipt](assets/typing-latency-2026-10-18/verification.json) records the source hashes, browser assertions and diagnostic timings.

## Other findings still open

1. Full-route settings edits can still clone and stringify geometry through energy-context refresh. Tab persistence is scheduled 200 ms after any input/change and can copy, validate and serialize the whole route. These paths need separate measured optimization without weakening source expiry, cancellation, profile review or saved-draft validation. The address repair does not close all-field latency.
2. The installed beta's temporary Cloudflare origin no longer resolves. Its connector reports `Unauthorized: Tunnel not found` and zero active connections while the local Node app is healthy. This is a distinct hosting failure affecting network operations; it does not explain synchronous character-display lag. Restoring a dependable public origin and updating the signed app's origin remain required. The retired URL cannot receive this repair.
3. Physical typing, composition, date-picker responsiveness and keyboard/fold tests remain open on the repaired code. No complete release, commercial-provider or production acceptance follows from this change.
