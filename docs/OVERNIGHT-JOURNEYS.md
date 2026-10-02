# Build sourced overnight trips

The normal precise planner can build complete one- or two-night proposals before any hotel is added to the trip. This closes the placeholder-stay requirement; replacing an existing planned night remains a separate [alternative-stay flow](OVERNIGHT-ALTERNATIVES.md).

## Traveller flow

1. Choose precise addresses or pins, departure date, party and preferred driving day. Check the road.
2. In Stay options, explicitly search each suggested overnight area for its exact night and guests. Enter children's ages and nationality where required. These searches may consume configured provider units.
3. In Build overnight trips, choose one to three versions and one property/room for every new night. With existing stops, choose each night's insertion position. Existing matching stays remain unchanged.
4. Build trips checks each complete ordered road. Basic mode needs no placeholder stay or vehicle profile. Advanced mode retains the declared joint profile and requires explicit activity, rest, next departure and additional fees for each new night. It can also [include selected refills](JOINT-TRIPS.md). Preparation leaves the current itinerary unchanged.
5. Compare the retained proposals, then separately Apply one. Exact fresh stay selectors, addresses, contacts and original deadlines follow the chosen version.

The interface uses short EN/FR labels, existing bed/map/phone icons, Milo's real request state and the familiar map/bottom sheet. Guest edits clear the old quoted combinations before another search; repeating an unchanged field value does not discard another night's rates.

## Source and preparation contract

`createLivePlanner` publishes existing server-issued overnight areas through `onStayAreas`; destination areas are excluded. Areas retain the exact source-road identity and original expiry. Hotel queries remain explicit, using the existing search form and endpoint. A bounded session-only collector keeps at most 24 fresh tickets across nights, with exact anchor, dates, party, ages and nationality. Details may fill a previously missing property point but cannot move a known point, rewrite a rate or extend observation age.

`prepareOvernightJourneys` accepts basic `roads-stays` and the validated advanced joint profile. It reuses the existing road validator, hotel selector projection, stop/schedule normalizers and retained-plan capture. Each proposal supplies exactly one selector per required source night. An existing matching stay uses null selectors and is retained exactly; ambiguous, overlapping or outside-night stays are refused. Zero required nights or all nights already present use the existing Keep flow without further routing.

New stays share stable IDs across proposals. Existing stop records and their relative order, confirmed reservations, timetable rows and blank/partial vehicle drafts are preserved. Basic new timetable and energy rows remain unknown. Advanced declarations cover exactly the new nights, never existing stays: activity/rest are separate integer minutes, next departure uses the checkout date and selected trip time zone, and blank extra fees remain unknown. Hotel quote prices are not copied into extra fees. Total stops remain capped at eight; duplicate points, duplicate proposals and incompatible sources/guests/dates are rejected before requests.

Build makes at most three sequential complete-road requests, with at least one second between starts. Every road includes all selected stays and existing stops. Cancellation, offline/pagehide, context/source edits, expiry or any failed later road discard the entire pending batch. Final publication rechecks the complete source context and effective deadlines. Preparation performs no hotel/detail/toll/EV/booking/GPS request.

Applying an insertion before a confirmed stay may change its numeric index while retaining its exact record and relative reservation order. The Apply guard compares exact reservation records and the order of their existing predecessors. Changing, removing or reordering a reservation, or removing/reordering its existing preceding stops, still requires explicit confirmation.

## Economics and release boundary

Basic Compare shows independently routed driving metrics and exact quoted stay subtotals. Energy, tolls, meals, parking, range/rest/arrival feasibility and incomplete fees remain unknown. Advanced Compare checks the declared energy/timing/rest assumptions while retaining unknown cost components. No complete-trip winner, global cheapest claim, booking or availability guarantee is inferred. The generated combinations are explicitly selected, bounded alternatives, not an exhaustive corridor/energy optimizer.

Native map SDKs remain [roadmap work](NATIVE-MAP-ROADMAP.md). Driving continues in Google Maps/Waze with basic installed Organic Maps per-leg support. Approved supplier responses and display rights, verified entrances/amenities/range, full payable costs, HTTPS operations, valid native signing and physical-phone acceptance remain separate production gates.

## Reproduce acceptance

Run `node --test tests/overnight-journeys.test.mjs tests/overnight-journeys-ui.test.mjs` and the retained overnight/comparison tests. Use `scripts/overnight-journeys-trip-e2e.mjs` with the existing Playwright runtime for the actual unmodified app, real server registries and TEST ONLY suppliers. The captured baseline had two source nights and two searches but no Build control. Synthetic prices, blocked external assets and browser link inspection do not establish live provider or physical navigation acceptance.
