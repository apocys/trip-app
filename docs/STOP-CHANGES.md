# Change a chosen stop

This second stage of **R12** adds exact-address replacement and guarded Undo to the [chosen visual itinerary](VISUAL-ITINERARY.md). It changes a place on the road; it does not certify a replacement hotel, restaurant or usable charger. Supplier-backed alternatives, fresh payable costs and full traveller acceptance remain open.

## Traveller flow

1. Choose **Change** on the exact stop. Its map pin and itinerary card stay synchronized.
2. Search an address and choose from attributed provider results. The selected place gets a detached fresh road preview.
3. Review the driving/distance difference and estimated arrival where the timetable permits it. Prices always need recheck; affected meal, energy and arrival requirements remain visible.
4. Check **I have reviewed this change**, then **Apply change**. Cancel or closing the dialog leaves the chosen trip untouched.
5. **Undo last change** restores the preceding places and declarations as historical data. Replan before treating its road or estimates as current.

EN/FR phone layouts use 44px controls, a 16px search input, restrained motion and reduced-motion support. The dialog scrolls when needed; its top Close action remains accessible. Apply restores focus to the exact changed itinerary row.

## What survives a change

- The same canonical stop ID, road order, kind, overnight nights and party; untouched stops and their reported reservations remain intact.
- A dated meal intention is rebound to the selected place. Its duration/window policy remains a traveller declaration, not proof of suitable food or opening hours.
- Neutral declared pause/activity survives. A required energy obligation stays required, while old supplier offers and activity duration authority are withdrawn. Unchanged EV quotes are also withdrawn because road, arrival and state of charge changed.
- A required arrival-window obligation remains required with blank replacement hours. Old venue hours never transfer to a new address. The preview withholds destination timing until required arrival information can be reviewed.
- Old contact, source links, located costs and supplier offers do not transfer to the replacement address. An address alone establishes no opening, entrance, access, availability or suitability.

A reported confirmed target cannot be replaced. The traveller must first use the existing reservation review/unconfirm controls. Confirmation added after Apply invalidates Undo rather than restoring over that declaration. Selection and Apply never make or cancel a booking.

## Transaction and source boundaries

The [replacement kernel](../public/trip-stop-change.mjs) binds the preview to the exact preceding trip/settings/sidecars, validates fresh ordered road geometry and legs using the existing overnight road validator, rejects duplicate points, and freezes detached before/after state. Only public point labels and coordinates reach the route request; reservation, party, timing and energy declarations stay private.

The [dialog controller](../public/trip-stop-change-ui.mjs) invalidates pending replies on input, close, offline, expiry or a changed trip. It strips candidate metadata to the exact address/point before normalization. Attributed result lists remain visible. Apply and Undo reject reentrancy; callback failure does not promise that a partially executed action left the trip unchanged.

Apply uses the centralized chosen-itinerary path. Single-step Undo is bound to the actual post-Apply state; unrelated edits, another trip or reservations invalidate it. Undo strips routing tickets, computed costs and source-backed energy authority. It never revives a fresh quote, private proof or supplier deadline. It is local and not persisted as a transaction history.

## Verification

The [v122 release receipt](assets/stop-change-release-verification.json) records **2,043 passing Node tests, 48 scoped served browser groups, lint/typecheck, 219 matching runtime files and 165 matching source/build/served shell URLs**. The new [10-group browser scenario](../scripts/trip-stop-change-browser-check.mjs) uses TEST ONLY synthetic suppliers through actual private assessment, review and chosen Apply before exercising address replacement. It covers detached Cancel, meal and hotel preservation, exact pin/focus, historical Undo, confirmed reservation guards, EN/FR phone layouts, a late closed response and retained required EV obligations. Timeline, guided journey, interface and installed-Chrome worker/cache scenarios add 38 groups. Every retained report's source hashes match this checkpoint. No GPS request or unexpected supplier action occurred in the replacement scenario.

The separate [public observation](assets/stop-change-public-reference.json) uses actual IGN address results and OSRM road estimates for a Paris–Lyon trip. Changing the Dijon station break to Mâcon produced **21.8 fewer driving minutes and 37.7 fewer kilometres** in that response; Apply retained the declared 20-minute break and selected the exact new pin. This dated estimate has no live traffic or price guarantee.

![Public road after applying the Mâcon station address](assets/stop-change-public-applied.png)

![French phone review with TEST ONLY supplier data](assets/stop-change-fr-390.png)

Full R12 acceptance remains open: source-backed hotel/meal/energy replacements with downstream cash comparison, broader Remove/Undo, an in-trip companion and uncoached traveller usability. Authentic prices/availability, signed physical-phone acceptance and production operations remain separate gates. No production service, booking or receiving navigation app was launched by this stage.
