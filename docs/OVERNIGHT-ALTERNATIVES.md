# Preparing sourced overnight alternatives

Miloroute can prepare up to three complete trip versions from one fresh hotel search. The traveller chooses one planned stay and several distinct properties for the same dates and party, then presses **Prepare options**. The existing itinerary panel compares the versions; **Apply** is a separate action. Preparation never changes the active trip or books a room.

## Traveller flow

1. Confirm precise addresses and a road with a planned overnight stay, dates and guests.
2. Explicitly search hotel inventory for that night. Fresh non-sandbox supplier offers with an exact supplier point appear in the compact EN/FR alternative panel.
3. Choose the stay to replace and up to the remaining three-option capacity. Each card shows its address, room and whole-stay supplier price when complete. Missing prices remain unknown.
4. Prepare separate versions. Each replaces only the chosen stay at its existing position and rechecks the complete ordered road. Other stops, reservations, departure/rest settings and vehicle/energy assumptions remain attached.
5. Compare the retained trips without filling vehicle capacity or consumption, then explicitly Apply a version. Confirmed reservations keep the existing protection. Exact selected hotel quotes are restored with the applied trip.

## Boundaries and request economics

Only already-fetched inventory is consumed. No new hotel, detail, booking or tariff request is triggered by preparing options. One explicit `/api/route` request is made per selected property, at least one second apart, with at most three options. The default road-and-stay comparison uses private records only. Optional advanced energy/timing comparison retains its separate explicit provider choices and budgets.

A replacement is refused if the target carries a venue cost, purchase, energy offer, mandatory charging/refuelling or required venue arrival window. Those assumptions cannot safely follow a different hotel. Dates and guests must agree with the trip; an overnight stay cannot precede departure. The same property or point cannot occupy duplicate options. Roads must match all ordered stops and provide coherent geometry and complete leg totals.

Hotel prices stay bound to their original supplier ticket, property, room offer, dates and party. Fresh matching hotel details may supply a missing exact point or contact; they cannot retarget a known point or prolong validity. Each property point can expire independently. An expired unselected property does not invalidate other fresh properties. Preparation is bounded by the earliest relevant road, rate, detail-point and retained-plan deadline.

Cancellation, context changes, offline/pagehide, source expiry or a later route failure discard the entire in-progress batch. Nothing is retained partially. Supplier quote tickets and prepared comparisons remain in memory; saved drafts do not become reusable room-price authority.

The default comparison shows driving metrics and a quoted-stay subtotal, with energy, tolls and feasibility explicitly unconfirmed. The optional advanced comparison shows its scoped known subtotal plus unknown costs. Complete payable taxes, parking, access, cancellation conditions, availability and arrival feasibility require entitled live supplier acceptance. Unknown tolls or another unpriced stay cannot produce a full-trip cost winner. A sourced phone is kept with its exact venue when available; it does not constitute a reservation.

## Implementation and acceptance

The feature reuses the current road API, itinerary quote collector, finite comparison service, icons and Milo motion; no dependency, account or endpoint was added. The web shell caches the four new public assets. Native maps remain a separate [planned SDK evaluation](NATIVE-MAP-ROADMAP.md); driving still uses the selected external map app.

Optional local browser acceptance uses existing Playwright/Chromium:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
QA_OUTPUT_DIR=work/overnight-alternatives-browser \
node scripts/overnight-alternatives-browser-check.mjs
```

The acceptance fixture serves the actual application/controllers and actual HTTP quote registries with explicitly synthetic suppliers. It makes no external provider, booking or GPS request. Its screenshots and rates are TEST ONLY, not live inventory or physical-phone evidence. See [delivery evidence](DELIVERY.md) for the verified source hashes, regressions and remaining release gates.

Full actual-app acceptance now covers address entry, planned/confirmed stop editing, declared timetable/energy, Prepare → Compare → Apply → Keep → Save/offline reopen and exact ordered navigation links without app-state injection. [Source-hashed record](assets/overnight-trip-e2e-verification.json) uses TEST ONLY suppliers and does not launch external apps. Live cards and all place actions share original detail-point/contact validation; stale or retargeted details do not decorate a fresh rate.

Ordinary-flow acceptance also runs without a vehicle profile, with a later partial draft preserved on Apply. It exercises the same real app forms and source registries with TEST ONLY suppliers:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
QA_OUTPUT_DIR=work/roads-stays-trip-e2e \
node scripts/roads-stays-trip-e2e.mjs
```

The [basic API and mode boundary](ITINERARY-COMPARISON.md#ordinary-road-and-stay-comparison) preserves the full advanced optimizer; it introduces no default vehicle capacity, fictitious purchase or full-trip recommendation.
