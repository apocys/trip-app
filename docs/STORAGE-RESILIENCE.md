# Storage resilience: keep the current trip usable

**Follow-up scope:** [A40](PROJECT-REVIEW-2026-10-04-FOLLOWUP.md#a40) separately reproduces unreadable sample-history overwrite. The guarded road-history delivery here remains valid; it is not an all-history repair.

**Delivered controlled stage, 4 October 2026 · A07 / R14 / R22 · shell v132.** Denied device storage no longer prevents planner initialization. Exact address selection, map pins, road planning and current input remain usable without saving. Persistent history still requires permitted storage; this is not a signed physical-phone or production acceptance claim.

## Behavior

- Road-history read, save, individual delete, clear and manual progress APIs resolve the default storage getter inside their guards. Explicit injected storage never touches a denied global getter.
- Failed reads return no available history to the UI. Save/Delete/progress fail before writing when reading throws, JSON cannot decode, the root is not an array or storage exceeds the existing bound. The original bytes remain intact until deliberate Clear.
- Existing valid records still use the same bounded validation/public-source projection. No prices, quote tickets or calculated arrivals gain persistence or fresh authority.
- A failed Save keeps the dialog, typed name and current plan. A short EN/FR warning and information icon appear inside the dialog above its backdrop, with an alert and a field description. Closing the dialog clears this state.
- Clear attempts the independently stored sample and road histories. It clears the active saved-road binding only when road removal succeeds, rerenders the actual remaining records, and reports partial failure with a short EN/FR message. No success is claimed when either operation fails.
- Normal Save → reload → Open still restores historical roads and explicitly manual progress. The other reviewed update/GPS/recovery issues remain separate.

## Verification

**2,095 Node tests, 256 browser groups across all 16 mandatory suites**, lint/typecheck and isolated build parity (224 runtime files, 170 served shell URLs). All 555 executable fingerprints remained frozen. [Original release receipt](assets/storage-resilience-release-verification.json), [all report/log byte lineage](assets/storage-resilience-lineage.json), [aggregate](assets/storage-resilience-verification.json).

The 13 new mandatory served groups exercise EN/FR at 390/320px: denied getter, denied getItem, blocked setItem, blocked removeItem, normal save/reload/reopen and both partial-Clear directions. Actual public-landmark address choices and synthetic roads produce map pins; failed persistence preserves the selected road/name/input. No runtime errors, automatic GPS or external supplier/navigation request is permitted. Workers are blocked in this dedicated suite; the existing installed-worker suite runs separately in the full gate. [Current served receipt](assets/storage-resilience-storage-access-browser.json).

The initial unit run had three failures (startup getter, mutation after failed read, invalid JSON); the follow-up exposed non-array history overwrite. Both RED logs retain their original names/counts. The final focused run passes 46 tests and the full gate binds the final source. The older served road module also reproduced startup failure under a denied getter; the fixture served a byte-exact module from bd63862 without changing production sources. Intermediate 11-group acceptance is excluded. The first full automated pass also missed a blurred warning behind the dialog backdrop; screenshot inspection rejected it. A new failed assertion precedes the inline repair, and the final full gate repeats all suites on the repaired source. [Initial RED](assets/storage-resilience-initial-red.log), [shape RED](assets/storage-resilience-shape-red.log), [focused GREEN](assets/storage-resilience-selected-green.log), [browser RED](assets/storage-resilience-browser-red.json).

[Inline-feedback RED](assets/storage-resilience-inline-red.json), [visual verdict](assets/storage-resilience-visual-verdict.json), [EN phone screenshot](assets/storage-resilience-storage-getter-en.png), [FR phone screenshot](assets/storage-resilience-storage-getter-fr.png). The earlier [automated pass](assets/storage-resilience-intermediate-release.json) and [blurred screenshot](assets/storage-resilience-intermediate-blurred-save.png) are retained as excluded intermediate evidence. The original RED TAP logs preserve indentation-only lines byte for byte; code/document whitespace checks exclude only these two witness-data files.

## Remaining scope

A07 is delivered at controlled web acceptance. Current signed origins/physical phones remain under A04/R16. A08 mixed-release updates, A25 GPS provenance, A26 native process restoration, A32 data inventory and the other production/manual gates remain open. Failed history reads still use an empty-list fallback; a distinct unavailable-history state in Saved remains part of A32. The cache version changes to ship this fix; **v132 does not fix A08**. No dependency, paid account, passive sensor collection, booking or deployment is added.
