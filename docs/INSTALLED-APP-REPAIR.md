# Installed app repair and human location inputs

This stage advances A41 and the ordinary wording slice of A16. It does not establish production deployment, signed-device acceptance or authentic provider availability.

## Traveller experience

An installed app whose required cached files are missing shows a compact English/French repair card with its own icon. It works even when the app module, document or entire active cache is absent. Repair is deliberate and online; successful repair offers a separate **Reopen** action. The success heading says **App repaired**, not that the trip is ready. Existing open tabs are not reloaded.

Default location guidance consistently asks for addresses, places and map pins. English/French foreground-GPS fixtures select **My location / Ma position** and a pin, with no implicit GPS request. Most effective shell wording was already human-friendly; this change also aligns the base fallback catalog. Internal location data, deliberately entered legacy coordinate parsing and truthful provider privacy disclosure remain intact. A16 stays open for prerequisite guidance, provider codes, precise invalid-field focus and full traveller simplicity.

## Integrity, limits and preservation

The worker serves self-contained HTML/CSS/SVG, without scripts or dependent shell assets. A reserved same-origin navigation POST accepts only one bounded EN/FR language field and requires matching Origin and a known same-origin client. Its `same-origin` referrer policy preserves the real browser POST Origin; the initial `no-referrer` policy caused an actual keyboard form to be refused and was fixed without weakening the Origin/client guards.

A deliberate repair bypasses HTTP caches, requires the exact installed manifest SHA-256 and validates each fixed asset's HTTP200, MIME, absence of redirects and hash. Verified files enter a separate owned staging cache before the active cache. Concurrent deliberate forms share one repair. Ordinary viewing never downloads a repair or launches supplier searches/GPS.

Limits are 128 KiB for the manifest, 2 MiB per asset, 16 MiB aggregate and eight concurrent asset fetches. Form admission has a three-second guard; repair has a 45-second deadline and cleanup a separate one-second wait. Streamed bytes are bounded even without Content-Length. Rebuilt responses omit transport Content-Encoding/Length for already-decoded bytes.

**Cache API writes are neither transactional nor abortable.** A failed merge may add only verified same-release entries; existing entries are not deleted and incomplete repair never announces success. A pending write may finish after the response deadline. Late staging opens are fenced for owned cleanup; failed cleanup may leave an owned staging cache. Retry is deliberate and safe; no promise of atomic writes or physical cancellation is made. [Cache API documentation](https://developer.mozilla.org/en-US/docs/Web/API/Cache).

Offline, missing/mutated files, bad types, redirects and write failures remain readable and retryable. A different server manifest refuses release mixing and says the installed files are unavailable; it does not promise that closing tabs will repair an unchanged worker. Compatible old-release hosting and actual new-release upgrade acceptance remain A06/A08.

Repair does not claim clients, skip waiting, automatically reload tabs, delete unrelated caches or write trip history. Real sample Save bytes and prior local data are retained; a healthy tab's unsaved address and document identity remain unchanged. The healthy app legitimately appends its existing offline/online notifications during connectivity tests; those alerts are preserved, not suppressed. Repair does not renew historical road quotes, prices, reservation declarations or navigation progress authority.

## Verification

The exact [full receipt](assets/installed-repair-release-verification.json) passes **2,404 Node tests and 412 browser groups across 23 suites**, lint on 462 files, both typechecks, isolated build/served parity and **587 unchanged executable fingerprints**. It retains dirty starting revision `240c3e9`; integration of identical executable bytes is not a clean-revision rerun. Runtime files: 230; served shell assets: 173. All four manual gate families remain unaccepted.

- Actual installed-worker baseline reproduces missing app.js after an unchanged registration.update; no replacement worker or repair controls appear.
- Worker VM regressions retain baseline RED and GREEN, including malformed forms, origin/client rejection, coalescing, streamed/header/aggregate limits, stalled fetch/body/cache operations and unavailable-version copy.
- The new mandatory installed-repair suite has 22 groups: real installation; missing module/document/full cache; EN390 and FR320 keyboard repair/reopen with 200% root text; eight manifest/asset status/MIME/redirect/hash failures; offline, differing server release and real Cache.put rejection with deliberate Retry. Every restored asset's pathname/SHA is checked against the original matching manifest, not only its presence/count.
- The mandatory GPS suite has eight groups, including actual EN/FR320 inputs and foreground fixture pins. Sensor responses are synthetic and map tiles are deliberately blocked in this scenario; it proves displayed labels/pins, not physical GPS or live map availability.
- Computed custom focus contrast is at least 3:1 in actual EN/FR recovery views. A 2.596:1 candidate failed the new browser check and interrupted the first full run; the darker ring passed before the fresh full run. [W3C non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
- Final repair visual verdict: 97/pass; ordinary location-input verdict: 95/pass. The existing green rounded design, scalable text, visible keyboard focus and large controls remain intact. Short enlarged screens use vertical scrolling.

Original raw failures and successes, selected screenshots, the exact complete receipt and all current browser reports are retained in [evidence lineage](assets/installed-repair-lineage.json). Baseline missing-recovery and POST-Origin failures are product regressions; hidden-input, same-URL navigation, legitimate alert append and server-interception assumptions are separately labelled harness diagnostics. Targeted receipts retain their pre-manifest-refresh source scopes; the fresh full run supplies the final executable evidence.

## Remaining acceptance

A41 is controlled delivered for the tested installed same-release repair scope. A08 remains partial for uncontrolled initial loads, legacy workers, backend compatibility and rollout. A16 remains open beyond ordinary input wording. Authentic supplier/coverage/cost/EV backup, exact signed physical phones and receiving map apps, hosted recovery/privacy and uncoached travellers remain open. No provider account was activated, no phone was operated and no production service was deployed.

Next engineering work is A12/A13: a deadline and provider allowance spanning the complete Generate operation, while retaining independent shared subscribers, committed spend, bounded physical drain and honestly qualified alternatives. Their tests must include real HTTP and the actual configured proxy before timing acceptance.
