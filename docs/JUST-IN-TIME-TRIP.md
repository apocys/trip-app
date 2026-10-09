# From two places to a reusable trip profile

The Easy entry now asks for origin and destination, with **Show route** as the primary action. Date, time zone, party, room, budget and default vehicle chips no longer appear before a road. The optional profile link opens two short questions; it never opens automatically or requires an account.

After exact address confirmation and a successful route request, the app shows a road preview before asking three optional questions: suggested departure date/time, travellers/food, and vehicle. Time zone sits inside a disclosure. Back preserves answers; Skip preserves existing choices; Keep my trip exits the questions with the road available. Review my answers revisits them. The Choose stage offers one primary optional stop-search action, a separate Explore places action, and a secondary trip review action. Existing detailed energy/provider review remains available through an explicit vehicle-details link or Customize.

Vehicle begins as **Choose later**. Skipping does not claim petrol, full fuel, battery range, complete costs or feasible refills. A profile can be closed without saving; saving requires an explicitly chosen vehicle and the existing validated, named profile review. Reuse remains deliberate. Current addresses, trip date, stops, supplier quotes and starting fuel/battery never become reusable profile defaults. Partial profile editor values survive closing and reopening in the same unchanged trip context; changing trip declarations or deleting the profile discards that editor candidate.

The invitation after a trip uses the existing **Reached → confirm destination** action. Computing a route, reviewing a plan and opening a navigation app do not mark the trip complete. The invitation offers profile review or Not now; it never applies or overwrites a saved profile automatically. When the completed navigation dialog closes, the inline invitation is brought into view without opening another dialog or moving keyboard focus. Dismissal is retained for that declared trip within the current tab.

## Draft lifetime and source boundary

The unfinished trip is kept in bounded, versioned session storage for the current tab, with a twelve-hour expiry. This is separate from explicitly saved trips in Saved and the reusable local profile. A closed tab or expired session may lose this temporary draft; use Save trip for durable history.

Reload restores allowed form values, accessibility/amenity checkboxes, vehicle selection, reusable energy assumptions and the sanitized route snapshot with its supported stop/timing/meal/expense sidecars. Provider tokens, price authority and starting fuel/battery are discarded. A restored road is historical and must be rechecked. Reload does not route, discover suppliers or apply a reusable profile. Typed address labels without a retained road still need exact confirmation. Storage failure leaves the current trip usable and shows an inline notice that reload cannot preserve it.

## Evidence and remaining acceptance

The focused Node tests cover guided cancellation, profile save/reuse and editor retention, unknown-vehicle saving, draft bounds/expiry/storage denial and road sanitization. `scripts/just-in-time-browser-check.mjs` exercises the actual served interface with synthetic suppliers and captures EN/FR at 320, 390 and 690 CSS pixels. It is registered in the release manifest; its report includes source hashes and separate physical-device/human acceptance flags. Current run receipts are under `work/qa-just-in-time/`.

This change does not establish authentic supplier prices/ratings, physical keyboard or foldable behavior, signed-app deployment, receiving navigation-app behavior, or uncoached human acceptance. The full release gate still needs its complete current-source run, including the remaining legacy harness migrations to deliberate progressive setup. No provider access or deployment is enabled by this work.

## Review receipt — 9 October 2026

The [verification receipt](assets/just-in-time-verification.json) records nine passing JIT browser groups and 36 EN/FR screenshots across 320, 390 and 690 CSS pixels on final shell `35049473e54aeba7aeaf9b22440edb0f284105056f63993aed16e30184c9ae61`. It includes the tested source hashes. The guided-profile suite passed 20 groups immediately before the isolated final invitation visibility correction; the final JIT run covers that correction, including an in-viewport invitation assertion. Focused draft/profile tests passed 25 tests, including cross-kind energy-unit separation. The parent’s independent screenshot review scored 91/100 (pass) with physical-device and uncoached human acceptance still open.

The parent is running the final complete Node suite and the final 19 legacy profile/simplicity browser groups. Those integration results are pending in this receipt; they must not be inferred from the scoped passing checks above.

These review images use **synthetic TEST ONLY suppliers and blocked browser map tiles**. They demonstrate layout and interaction state, not live geographic map rendering or real supplier availability.

| Two-field entry — English, 390px | Optional stops after questions — English, 390px | Actual completed-trip invitation — French, 690px |
| --- | --- | --- |
| ![Two-field route entry](assets/just-in-time-entry-en-390.png) | ![Route review with optional stop search](assets/just-in-time-road-en-390.png) | ![Visible profile invitation after confirmed final arrival](assets/just-in-time-completed-fr-690.png) |

## Final integration evidence

The final runtime passed **3,109/3,109 Node tests**, zero failures/skips/cancellations, and **28 current browser groups**: nine just-in-time, eleven trip-simplicity and eight traveller-profile groups. Their source hashes match the checked files. Syntax/source checks (574 files), both typecheck projects, build, shell verification and diff checks passed sequentially. The separate twenty-group guided-profile receipt predates only the final completed-invitation scroll correction; the final nine-group suite verifies that correction. The complete browser release gate was not run.

An actual unfolded Z Fold5 displayed the new entry in Chrome with live map tiles. A private device screenshot was retained locally; it contains browser chrome and was not published. The device disconnected before keyboard interaction. This observation does not establish keyboard, folded-screen, GPS, navigation receiver or installed-native-build acceptance.
