# Vehicle declarations without leaving Easy

The second approved R02 stage adds a compact **Vehicle / Véhicule** action beside the departure date once a road exists. Its accessible label describes vehicle and timing. The local review deliberately saves trip-specific energy and driving history, then continues into **fresh stop planning** in Easy. It does not require previously collected fuel, charging or hotel choices.

The ordinary retained-source review still uses its existing automatic workflow. A basic road/stay/meal plan can remain basic; opening the vehicle review does not enable energy planning. Only a validated explicit submission sets the existing joint mode. No starting energy, zero driving history, compatibility, price, fee or supplier eligibility is inferred.

## Save, validation and cancellation

The existing detached input projectors validate before either controller changes. Save synchronizes the comparison and source consumers even when timing did not change. This repairs the stale basic-mode context which otherwise rejected the newly reviewed joint Apply. Canonical Apply guards remain unchanged.

Fresh review requires matching input/source guards, online state, unexpired road and retained-energy tickets, reviewable declarations and non-busy fresh preparation. It closes once before opening source preparation. Source search, generation and Apply remain separate deliberate actions. A late readiness callback cannot regain authority after Cancel, reopen or expiry.

Vehicle entry is disabled while guided road/stop preparation is pending. Deliberately opening local review cancels its guided continuation; a delayed stop response cannot open another modal over it. If strict joint inputs are unreadable while stop preparation is busy, recovery waits for that preparation before presenting local fields. Existing basic missing-clock recovery still focuses the actual departure control.

## Evidence

**1,999 Node tests and 137 scoped served browser groups pass**, alongside lint/typecheck. The [release receipt](assets/guided-inputs-release-verification.json) retains matching source/build/served hashes and separately scoped browser reports. The new eight-group served check uses visible fields throughout: invalid driving history, guarded Save, actual private range/driving assessment, three alternatives, explicit reviewed Apply, Cancel, offline state and a held stop-preparation response. Opening and saving local review make no supplier request.

EN/FR entry and review captures at 320/390px keep edited fields, 44px actions and the primary Plan action fully visible. The input body scrolls independently of Continue. [Visual review](assets/guided-inputs-visual-verdict.json) is design inspection, not uncoached traveller acceptance.

![Visible vehicle review; synthetic test declarations](assets/guided-inputs-top-en-390.png)

A public IGN/OSRM address/road check is separate from the synthetic energy assessment. Public roads do not verify fuel consumption, fees, compatible services or future traffic. [Public preview](assets/guided-inputs-public-road.jpg).

## Remaining scope

The complete profile-guided one-click journey and authentic cost/availability recommendation remain open. Vehicle-model calibration, membership rules, fresh energy/history declarations, detailed stop timing/access, hotel party/fee coverage and the full cash ledger still need their existing evidence. Manual declared energy quantities remain assumptions. Saving a profile does not verify them.

R02–R03/R24 still require traveller validation; source accounts, rights/budgets, signed physical phones, receiving-app acceptance and production hosting remain open. No production service or account activation is delivered by this stage. Earlier device receipts remain historical.

Implementation reuses [input review](../public/trip-input-review-ui.mjs), [existing validators](../public/trip-input-review.mjs), [app callbacks](../public/app.js) and [guided controls](../public/trip-interface.css), without new dependencies. Run `scripts/guided-inputs-browser-check.mjs` with the existing Playwright module, alongside the retained review/interface/provider/update checks. The missing-entry RED is retained in [entry failure](assets/guided-inputs-entry-red.json); the [panel-visibility harness failure](assets/guided-inputs-harness-recovery.json) is excluded from acceptance and was repaired by using the visible collapse action before editing an applied trip.
