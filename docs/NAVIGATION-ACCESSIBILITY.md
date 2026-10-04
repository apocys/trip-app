# Full navigation actions on short phones

This R25 follow-up repairs the clipped next-stop button at **320×730**, including French. It preserves the existing map-led layout and deliberate handoff to established map apps.

## What changed

Navigate occupies a full row above Reached. The closed-options editor reserves more space for the scrollable results sheet in the existing 701–800px short-portrait rule. It remains independently editable; opening Trip options, map picking, explicit journey focus and the shorter keyboard layouts keep their existing behavior. No focus-dependent size change is introduced. Easy/Customize labels can wrap inside their own buttons.

The existing icons, green palette, reduced-motion rules and arrival confirmation are reused. No navigation authority, GPS collection, booking, provider activation, dependency or native-shell change is added. The service-worker shell advances to v129 through the existing deferred update policy.

## Evidence and scope

The original failure placed a French button at y570.69–672.69 while the unobstructed sheet was y580–665: the centre could receive a tap even though both edges were hidden. The new [served regression](../scripts/navigation-accessibility-browser-check.mjs) requires the **entire border rectangle** inside the viewport and every clipping ancestor, below the sticky handle and above bottom navigation. Five hit probes lie inside rounded corners and the centre. Labels must fit their control; all controls need at least 44×44px.

Seventeen focused groups use normal public-address selection and Plan, a synthetic local road, and blocked external requests. EN/FR Easy/Customize at 320/390×730 cover Navigate and inline Reached. At measured 200% browser text, each case also selects Google Maps, Waze, Apple Maps and Organic Maps, checks each label and launch target, and exercises arrival Cancel, Confirm, Undo and Escape focus recovery. Organic Maps retains its longer planned-start instructions. The text glyph height actually doubles from 18 to 36px; device pixel density is not used as a substitute for enlargement.

This is a **Chromium mobile browser text stress test** using CSS `text-size-adjust`, whose [specification remains an editor’s draft](https://drafts.csswg.org/css-size-adjust-1/). It does not establish native Android font-scale, iOS Dynamic Type, desktop browser zoom, screen-reader behavior or an entire product accessibility audit. Temporary toasts expire before unobstructed sheet geometry is measured; modal controls are checked while the dialog is open. Tests never launch a receiving navigation app or request real GPS/suppliers. The suite checks unchanged source hashes and runtime errors, and is mandatory in the [release manifest](../scripts/release-gate.json).

The [focused report](assets/navigation-accessibility-verification.json), [original RED geometry](assets/navigation-accessibility-red.json), [French ordinary view](assets/navigation-accessibility-stage-fr-320.png), [French enlarged confirmation](assets/navigation-accessibility-stage-fr-320-200-confirm.png) and [scoped visual verdict](assets/navigation-accessibility-visual-verdict.json) retain the evidence. The visual score is 93/pass for navigation views, with whole-product/native accessibility still open.

The final [v129 full release receipt](assets/navigation-accessibility-release-verification.json) passes **2,072 Node tests and 225 browser groups across 15 mandatory suites**, lint on 425 files, typecheck, 224 matching runtime files and 170 source/build/served shell URLs. Executable source stayed frozen. All 15 browser reports are retained unchanged with verified hashes; only their repository paths are rewritten in the aggregate receipt, which preserves the original receipt hash and dirty-run revision. Unconfigured production readiness remains HTTP503 and every manual release gate remains unaccepted. This is local automated acceptance, with no hosted service or signed-device release.

The enlarged full-page stress view also exposed crowded bottom-navigation labels and a long map-attribution line at 320px. Those lie outside this action/dialog repair and remain explicit R25 work. Check their full readable text, header actions, address alternatives and source details before claiming whole-product enlarged-text acceptance.

## Next native acceptance

**Follow-up delivered:** [Native text-size continuity](NATIVE-TEXT-ACCESSIBILITY.md) implements the intentional policies and records genuine Android/iOS local measurements. The source-absence observations below describe the earlier v129 stage. Signed physical and full-product acceptance remain separate.

Source inspection found no explicit shell text-size policy. Android handles rotation/screen/keyboard changes but omits `fontScale`; its WebView creation and configuration callbacks do not explicitly set text zoom. iOS `updateUIView` is empty and no Dynamic Type propagation is implemented. **Code absence alone does not establish what a platform-default WebView renders.**

R16/R25 must test system text-size changes with an unsaved trip open, in foreground/background, without losing inputs or advancing stops. Android documents that font-size configuration changes can recreate an Activity and clear transient state; either preserve state across recreation or deliberately handle the change and update the embedded WebView. [Android configuration lifecycle](https://developer.android.com/guide/topics/resources/runtime-changes), [WebSettings text zoom](https://developer.android.com/reference/android/webkit/WebSettings#setTextZoom(int)). Verify current platform defaults before setting zoom to avoid double scaling. A linear font-scale percentage is not evidence of [Android14’s nonlinear native text behavior](https://developer.android.com/about/versions/14/features#non-linear-font-scaling).

For iOS, evaluate an explicit Dynamic Type policy and verify whether text-only scaling or [WKWebView pageZoom](https://developer.apple.com/documentation/webkit/wkwebview/pagezoom) gives readable fields, actions and maps without a reload. Page zoom changes the whole page; it must not be presented as text-only behavior. Recheck keyboard dismissal, scroll/focus retention, system bars, folded/unfolded screens, enlarged labels, 701/800px boundaries, supported short/landscape screens and genuine receiving-map return on exact signed artifacts. No phone setting or production deployment was changed by this browser stage.
