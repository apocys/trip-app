# Signed Z Fold live check — 18 October 2026

The owner's connected Z Fold received an in-place signed update to `0.3.0-beta.4`, versionCode `20261018`, using the existing beta signer. Android accepted the update without clearing package data; GPS and notification permissions remained granted. The APK uses a new temporary HTTPS tunnel to this Mac. It is a development-reference beta, not a production deployment. Cross-origin transfer of saved web data is not verified.

## Actual phone evidence

- The ordinary app loaded its map and route-entry screen on the unlocked physical phone.
- An explicit native consent action acquired the real position and populated the start marker. No simulated location or fixture was used.
- The owner-confirmed destination was searched and selected from genuine IGN results in the app. A real road appeared, about553km and6h02 from the acquired position, with costs/range still unconfirmed.
- Ready → Navigate to next stop → Open Google Maps launched the installed Maps app. The receiver reached active turn-by-turn navigation with roads, route line, car marker, maneuver instruction and ETA visible. Google recomputed its own route/time. This is launch/display evidence, not proof of driving, arrival, every stop ordering case or background guidance.
- The phone was left in Google Maps navigation. The temporary charging/screen-awake setting used for testing was restored.

All screenshots, exact location/itinerary, receiver details, APK/hash and installation receipt remain private under the owner's `outputs/miloroute-phone-20261018/`. No personal phone images or raw trip responses are published here.

## Interaction defect and bounded repair

The optional departure-date controls stopped responding to test input; relaunch recovered. The native window/input dispatcher was responsive. Code review found a related, independently reproducible defect: passive source refresh replaced question controls and a pressed Back button. Identical input/change events also dispatched duplicate answers. These findings do not prove the cause of the persistent phone symptom.

Same-step/language/purpose refresh now updates values, road summary, zone and busy state in place. It preserves the active control, disclosure and button identities; a real step/language/purpose/road-header structure change still rerenders. Per-control answer deduplication retains the first deliberate vehicle declaration even when it matches a default. Four regression tests fail on the original controller and pass with the repair. Physical date-picker retesting remains open; no claim that the observed phone symptom is resolved.

Validation also exposed an empty lane object in the synthetic Google motorway browser fixture. It now supplies a fresh complete lane state so the existing TypeScript contract is satisfied without weakening production types or test isolation. See the sanitized [verification receipt](assets/phone-live-2026-10-18/verification.json) for the final bounded check totals and source hashes. This is not a rerun of the full46-suite release gate.

## Bounded verification

3,145 Node tests pass, including the four new interaction regressions; both typecheck projects, lint576, build/shell verification,263 matching build files and three changed served assets pass. Progressive UX:11 browser groups. Google details:19 synthetic browser groups, no authentic Google SDK. The full46-suite release gate and physical date retest remain open. The receipt binds exact modified source hashes from the working candidate, not a clean-commit full-gate rerun.

## Remaining gates

1. Commercial Google/TollGuru/hotel/EV tariff credentials are absent; all remain disabled. Public route/fuel phone checks are not commercial-provider acceptance.
2. Reproduce and retest physical date/time editing, Back/Skip and recovery on the repaired bytes before closing that finding. Suggested next-week dates must be explicitly corrected for same-day stop timing; the successful road/Maps handoff did not establish a dated meal plan.
3. The Mac/network and temporary tunnel must remain available. Owned hosting, approved production sources, operations, full current release gate and uncoached travellers remain unaccepted.
4. Fold/unfold, large text, full notification lifecycle, actual driving/arrival, iOS and broader receiving-map scenarios were not repeated in this check.
