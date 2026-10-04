# Readable planner shell at native text sizes

The app keeps enlarged action labels, addresses and trip information readable. On mobile, the existing map observer measures the natural header, bottom navigation and trip-handle heights. Their measured dimensions replace fixed 58/65px reservations. The footer measurement includes its safe area once.

## Adaptive layout

At ordinary text sizes, the familiar map/search/results overlays remain. Search controls, the road and the results sheet retain separate space; the ordinary route-ready map clearance remains at least 196px. An open options panel, the explicit itinerary/map switch and existing short/landscape layouts keep their established behavior.

When the trip title's actual rendered glyph height reaches 22px, mobile switches to one vertical scroll surface: map, address editor, results. Detection uses rendered text rather than computed CSS font size because native WebKit text adjustment can enlarge glyphs while reporting the original font-size. A collapsed sheet still exposes its title, so detection continues to work. Returning to ordinary text restores the overlays and clears the previous flow scroll offset. If an editor control is focused during that layout transition, the app reveals that same field after reflow; it does not refocus it or replace its value. This occurs on a text-layout transition, not every map fit or pan.

Action labels are never reduced to fit. Bottom labels wrap, and the navigation chooser becomes a single column. Navigate/Reached and dialog choices, confirmation, Cancel and Undo can grow vertically. The enlarged sheet heading stays in the document flow instead of covering later actions. A short touch viewport hides the header/footer while an address/text/number field is focused, leaving the editor's scroll surface available.

The existing brand glyph becomes the compact home button in enlarged text. Its accessible home name remains. Icon-only controls and map zoom graphics keep their proportions; the user-action labels continue to scale. The unfocused skip link moves off screen by its own height rather than a fixed pixel offset. Progress toasts sit above the measured footer. In enlarged text, the unchanged scalable unread count sits beside the bell in a natural flex target of at least 44px. Its line box grows with the glyph; it does not cover the icon. Ordinary notification layout remains unchanged.

## Map and touch behavior

The enlarged map reserves measured warning/source text and credit heights plus 244px. With the normal 14px status top, 8px attribution bottom and existing 12px camera insets, this gives about 198px of usable camera/road space between the text blocks. Actual route lines and endpoint pins remain in the map; Fit uses the existing safe-map-insets calculation to reserve these text blocks. The existing furniture/collision placement keeps endpoint labels clear.

A large map can exceed the space left between enlarged chrome. Its viewport therefore uses `touch-action: pan-y`: a vertical swipe scrolls the planner naturally, while horizontal map dragging remains available. Fit remains available for geographic inspection. This behavior applies only to enlarged mobile text; ordinary map gestures remain unchanged.

## Verification boundary

`scripts/navigation-accessibility-browser-check.mjs` exercises the served app through its normal address lookup, selection and route controls. It supplies TEST ONLY public landmarks and synthetic road geometry through the actual server geography-provider interface. It blocks all external requests. It does not inject trip state or force clicks.

The gate covers English/French, Easy/Customize, 320/390px phone widths at 730px height, and measured 175%, 200% and 311.764706% CSS browser text growth. It checks full target rectangles, labels, five hit points, measured header/footer sizing, source/credit separation, a 196px road band and endpoint pin clearance after a normal Fit tap. Navigation dialog choices, Cancel, confirmed arrival, Undo and Escape are included. Additional checks exercise real touch swipes from the map to the editor on a short phone, focused address access, passive focused-field geometry after planned-route text reflow, collapsed-sheet detection, and restoration of ordinary map clearance.

The 175% and 311.764706% stress inputs correspond to the current native Android body reference and largest iOS body reference used by native checks. The served browser gate remains Chromium layout evidence, separately from actual Android WebView/iOS WKWebView runtime evidence. It does not certify every operating-system text size or every device.

Remaining acceptance includes the full real planner under enlarged text on a physical Android/iOS device, actual keyboard/IME transitions, all supplier/detail/profile screens, landscape/very short navigation actions at the largest sizes, signed distribution and live data/receiving-map use. Editable search values can scroll internally; full control rectangles and preserved values are required, rather than fitting a long address into one text line. A focused-field probe or passing shell checks do not close those broader requirements. No production service or provider account is activated by this stage.

## Current bounded evidence

The final local served run (`work/large-text-shell-badge-final/navigation-accessibility-report.json`) passed 35 groups in 117.5 seconds with identical before/after source hashes. Largest navigation glyphs grew from 18px to 56px. Measured map-text separation was 222px; real touch swipes moved the planner from 0 to 885px (French) and 845px (English) to reach the editor. A passive planned-route reflow check kept the same focused departure field fully inside the short viewport: 327–418px within 430px, with its selected address unchanged. Before the repair, that field moved to 952–1043px below the visible viewport.

These are measured Chromium results on TEST ONLY synthetic roads, not native planned-trip acceptance. The genuine Plan-generated unread count is checked after actual Confirm/Undo, without injecting notification state. At 311.764706%, its 42px glyph fits inside a 56.1×54.75px action with 4px separation between bell and badge. The full bell, badge and glyph bounds pass at both phone widths, languages and modes. Full notification-panel behavior and physical native visual acceptance remain separate.

[Original 35-group shell receipt](assets/native-text-shell-stage-verification.json), [scoped visual verdict](assets/native-text-shell-visual-verdict.json), [largest-text map](assets/native-text-shell-largest-fr.png), [confirmation](assets/native-text-shell-confirm-fr.png) and [focused-field transition](assets/native-text-shell-focused-transition.png) are retained unchanged. The full release gate records final-source acceptance separately.

The subsequent [frozen v130 full gate](assets/native-text-release-verification.json) independently reran all 35 groups successfully in 117.6 seconds, alongside the other 14 mandatory browser suites. Its raw report is [retained unchanged](assets/native-text-navigation-accessibility-gate-verification.json). This is the final-source browser checkpoint.
