# Planned stops on the map

Tap a numbered hotel or break pin to open its matching stop card. The card shows the selected address and existing phone/source links, reservation note and stay editor. Its pin button returns to the same place on the map. No location permission or provider search is needed for selection.

## Identity and interaction

- Map controls bind to stable stop IDs, never array indexes. Reorder changes the displayed number and keyboard order; it does not change the selected place.
- Planned-stop buttons have 44px targets and native Enter/Space activation. Selected cards receive keyboard focus. Labels use addresses, with EN/FR copy.
- Close or coincident places keep their exact geographic anchors. Collision layout separates numbered labels and draws leaders; it does not move the recorded place. Obstructed/offscreen targets are suppressed, and a card's map action fits its selected point.
- Stop selection takes priority over a previously focused discovery. Selecting a fuel/charging discovery or fitting the whole route ends that map focus.
- Selecting a stop preserves reservations, dates, party, unsaved editor inputs, stop order, timetable, road quotes and external navigation exports. It never invokes `onChange`, booking, routing, a supplier or GPS.
- Saved historical stops remain locally selectable offline. Prices and availability are not restored by selecting a historical pin. Picking endpoints, sample mode and route replay disable planned-stop buttons.

## Release boundary

This is a planning-map interaction. Google Maps/Waze and basic installed Organic Maps per-leg handoff remain the driving scope. Embedded native SDKs are [roadmap work](NATIVE-MAP-ROADMAP.md); real provider responses, HTTPS operations, signing and physical-phone acceptance remain open.

The actual-app fixture acceptance uses unmodified production modules and explicitly TEST ONLY addresses/roads/hotels, with remote imagery blocked. It verifies interaction and data preservation, not real road coverage, property entrances, inventory or guidance on a phone.

## Reproduce acceptance

Run `node --test tests/map.test.mjs tests/map-stops-ui.test.mjs tests/locations.test.mjs tests/trip-stop-selection-ui.test.mjs` and `node scripts/planned-stop-map-e2e.mjs` with the existing Playwright module. Keep the discovery, discovery-cluster, driving, ordered-stop and overnight-journey browser suites for cross-feature acceptance.

## Recorded evidence

[Actual-app fixture](assets/planned-stop-map-verification.json), [866-unit/78-browser release checks](assets/planned-stop-map-release-check.json), [built-distribution smoke](assets/planned-stop-map-distribution-smoke.json), [public-address preview observation](assets/planned-stop-map-public-preview-smoke.json) and [visual verdict](assets/planned-stop-map-visual-verdict.json). Fixture screenshots remain labelled TEST ONLY: [French narrow contact card](assets/planned-stop-map-contact-fr-320.png) and [coincident numbered map targets](assets/planned-stop-map-coincident-selected-en-1440.png).
