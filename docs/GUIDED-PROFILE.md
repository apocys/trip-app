# Reuse a profile and return to this departure

**Delivered 4 October 2026.** In Easy, open **Vehicle → Saved preferences → Use for this trip**. Successful explicit reuse closes the profile before returning to the fresh trip check. Reusable capacity, consumption, budgets, meals and rest settings appear there; starting energy stays blank. Continue still validates today's declarations before opening stop planning. Profile Save alone does not apply settings or continue planning.

Same-kind reuse preserves this trip's committed driving history and chosen stops, while clearing both committed and unsaved starting energy. Switching petrol/EV uses the existing reset policy for incompatible history and energy purchases. Unsaved trip-review fields are not restored after profile handoff. No source, tariff, membership, compatibility, booking or departure-energy claim is inferred from the profile.

## A return belongs to one deliberate reuse

The existing local review passes its fresh/retained purpose into that profile opening. The profile controller consumes a once-only callback after successful Apply, closure, render and feedback. Failed Apply, profile changes awaiting another Use, Save, Delete, Close, Escape, options, destruction and unrelated reopening cannot invoke an old callback. Generation checks cover synchronous re-entry and delayed native close events.

Vehicle, party or driving-limit changes may refresh the existing private road/stop context. The return waits for that preparation instead of disappearing. Existing progress and Cancel controls expose the wait. The captured post-Apply trip includes presentation, exact road/address inputs, date/schedule, current preferences, energy, meals and expenses. Input, view/interface changes, another profile opening, offline/pagehide, competing dialogs and road expiry revoke it. Both preparation and stay-area notifications recheck it, including abort/expiry paths that do not emit ordinary request completion. No timer polling or automatic supplier discovery is added.

A compact Easy form keeps Plan visible on short phones while departure fields scroll within the existing search panel. Expanded options and Customize retain their ordinary editing layout. At 320×700, the served check clicks the time and zone controls, edits the time and replans through the visible primary action.

## Evidence and limits

**2,015 Node tests and 165 scoped served browser groups pass**, alongside lint/typecheck. The [release receipt](assets/guided-profile-release-verification.json) retains source/build/served parity, scoped reports and log hashes. The new 20-group served returning-traveller scenarios use local **TEST ONLY** profiles and synthetic supply, with actual private range/driving assessment, three alternatives, reviewed Apply, EN/FR320/390, committed-history retention, petrol→EV reset, changed stored profiles and held refresh return/cancel/input/offline/reopening/view/expiry cases. The older profile suite also verifies explicit save/reload/reuse/delete, local storage failure, confirmed-stop retention and late response rejection. Its road helpers now explicitly close the current guided stop dialog rather than attempting to operate covered controls.

![Returned trip check; test profile and synthetic road](assets/guided-profile-return-fr-320.png)

[Short French phone](assets/guided-profile-start-fr-320.png) · [Visual verdict](assets/guided-profile-visual-verdict.json). Design inspection and controlled tests do not establish uncoached traveller simplicity.

The separate public IGN/OSRM Paris–Lyon check displays two qualified station addresses and roads. A clearly named local test profile with unknown energy assumptions is saved and explicitly reused; the fresh review returns with 08:00 preserved and starting energy/history blank. Cancel leaves the road visible. [Returned public review](assets/guided-profile-public-return.jpg) · [Public road](assets/guided-profile-public-road.jpg). No authentic supplier-price check, GPS collection, booking or receiving-app launch occurs.

This advances R02 and the local per-trip confirmation part of R14. One-click profile-guided complete journeys, one Recheck trip action, preserved committed reservations through authentic replanning, calibrated vehicle identity, source coverage/rights/budgets, signed physical phones and production hosting remain open. No device was attached for this stage; historical debug receipts remain historical. The production goal remains active.

Implementation reuses [profile controller](../public/traveller-profile-ui.mjs), [input review](../public/trip-input-review-ui.mjs), [app callbacks](../public/app.js) and [existing energy reuse](../public/energy-plan-ui.mjs), without dependencies. The [initial missing-return RED](assets/guided-profile-entry-red.json) is separate from final acceptance. Reproduce the new served cases with `scripts/guided-profile-browser-check.mjs` and the existing Playwright runtime.
