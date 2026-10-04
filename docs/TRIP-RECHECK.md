# Recheck a chosen trip

This **R14** stage gives the chosen itinerary one explicit **Recheck trip** action. It prepares a fresh road while keeping the exact chosen stops. It distinguishes refreshed road estimates from prices, energy, opening/access and reservations still needing review. Full supplier refresh and continuity acceptance remain open.

## Traveller flow

- Open Recheck trip. Opening makes no request. The dialog shows human start/destination addresses, departure date, party and expandable chosen stops.
- Choose **Refresh road**. Milo accompanies one deliberate road request; Cancel or Escape leaves the chosen trip untouched.
- Review driving/distance differences and estimated arrival when declared timing permits it. Historical differences are explicitly compared with the previous saved estimate. A renewed opaque route ID alone is not a changed-path warning.
- Review the icon-led remaining checks. Prices are always unconfirmed by this action; energy/start/hours/meal issues and reported reservations appear when relevant.
- Check **Keep these stops and review remaining checks**, then **Use refreshed road**. Exact stops, IDs, order, hotel dates/party, contacts, meal intent, declared timetable and expenses survive. Focus returns to Recheck and an already selected stop/pin stays selected.

The compact EN/FR dialog reuses existing icons, phone layout and mascot motion, with 44px buttons, scrollable content and reduced-motion support. Escape also restores focus after a language redraw.

## Authority and recovery

The [kernel](../public/trip-recheck.mjs) accepts historical or expired preceding roads as history, never current authority. It captures the full chosen state and requests only ordered public routing labels/points. The current-response [road validator](../public/overnight-alternatives.mjs) checks supported fresh provider evidence, source credit, exact points/order, geometry, legs and totals. Existing hotel replacement retains its additional same-provider constraint. Recheck can accept the currently configured provider independently of a historical provider record.

Freshness, online state, cancellation and exact snapshot/settings/schedule/meal/energy/expense identity guard the preview and Apply. An intervening reservation edit also invalidates it. The prior selected route ID is retained when present among valid returned routes; otherwise the validated fastest road is selected. Visible effects refer to that exact reviewed choice.

Starting energy, prior continuous driving and prior daily driving are blanked **only on reviewed Apply**, requiring renewed declarations. Vehicle defaults survive. A row containing source-backed energy loses its entire offer/session composition, including mixed source/manual components whose remaining subtotal or duration would be incomplete; its required obligation stays true and activity becomes unknown. Manual-only rows remain user declarations requiring review. Required arrival windows remain exact declarations at unchanged places; the preview withholds destination timing while their review is outstanding. No quote or assessed private journey proof is renewed by road refresh.

Apply reuses the central itinerary/reservation guard. It can refresh unpriced road-stop anchors through the existing live planner; it does not invoke hotel, fuel, EV or toll pricing automatically. There is no background retry loop. Supplier preparation remains a separate deliberate action and currently skips already chosen hotel nights, so it cannot be described as a complete trip reprice.

Saved-road Open also clears the preceding trip's energy/history/session draft before installing stored history. Local road storage retains addresses, ordered stops/reservation notes, schedule, meals and expenses; it does not store the full energy draft or supplier quotes. Reopening still uses the existing online road-only refresh. Explicit Recheck adds reviewed recovery after historical Undo or expired evidence. Full local continuity, weak-signal/process-death recovery and supplier recheck remain open.

## Evidence

The [release receipt](assets/trip-recheck-release-verification.json) records **2,054 Node tests, 71 scoped served browser groups, lint/typecheck and source/build/served parity**. The new [served scenario](../scripts/trip-recheck-browser-check.mjs) starts with actual private assessment/review/Apply using **TEST ONLY** synthetic sources, then tests detached Cancel, EN/FR phone layouts, reservation/selection/focus preservation, held replies, Escape after redraw, offline revocation, starting-state confirmation, historical Undo recovery, saved-road isolation and takeover of pending guided stop-context replies. Existing timeline, Change, guided, hotel replacement, interface and installed-Chrome update/cache scenarios are rerun separately. Older receipts remain historical.

The separate [public observation](assets/trip-recheck-public-reference.json) uses actual IGN station addresses and OSRM Paris–Lyon road estimates, then reviewed local Apply. The returned road retains two alternatives, costs unconfirmed and estimated timing without traffic. A click observation timeout was resolved by reading the authoritative visible end state; no duplicate Apply was issued. This does not prove an authentic full priced itinerary, supplier availability, GPS, receiving navigation app or signed phone release.

![French phone road review; TEST ONLY suppliers](assets/trip-recheck-fr-390.png)

![Public Paris–Lyon road after reviewed refresh](assets/trip-recheck-public-applied.png)

No account, paid activation, booking or production deployment occurred. R14 and the full production goal remain open until supplier, traveller, native and operational acceptance are established.
