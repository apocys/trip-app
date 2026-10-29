# Restaurant source restoration — 29 October 2026

The development beta now retrieves real restaurant listings through the installed Android app. This closes the observed source failure for the tested area; it does not qualify an entire dining itinerary or establish production availability.

## What failed and what changed

An actual Overpass request returned HTTP 502 with a queue-full/all-workers-busy error. The previous recovery repair restored Retry/Close but could not make an overloaded supplier return places. That [earlier checkpoint](MEAL-SEARCH-RECOVERY-2026-10-29.md) remains historical evidence.

The development service now explicitly selects `TRIP_RESTAURANT_FORMAT=ods-france`: the fixed [France OSM food-service catalogue](https://public.opendatasoft.com/explore/dataset/osm-france-food-service/). This is a configured alternative, not automatic fallback or mirror hopping. The default remains Overpass, and ODS mode is disabled in production. No paid account, SLA or production deployment was activated.

Actual API metadata describes **monthly** updates, processed **6 October 2026**. A real request today retrieves a monthly catalogue, not live availability. Cards expose that provenance and the original OSM identity. A dataset point is explicitly not a verified entrance. No Google stars, dietary suitability, live opening or meal prices are inferred.

The existing request boundaries remain: one union request for up to 18 server-owned circles, at most 80 records globally and 12 exact-radius candidates per area, seven seconds, 128 KiB, two-second spacing, 40 daily attempts/five-million-byte reservation and the original 15-minute expiry. A globally truncated union cannot establish absence in an unrepresented area: those areas are unavailable and uncached. Motorway-area discovery retains its separate Overpass adapter.

## Actual Android app result

Testing used ordinary, non-debuggable **0.3.0-beta.7 / code 20261032** in the owned Android API 35 emulator, with real service calls and no fixture CA or synthetic supplier. The physical Z Fold was disconnected. This is native-app verification in an emulator, not physical-phone acceptance.

Through app controls, IGN selected Piscine l’Île Bleue in Annecy and Chemin du Bicheret in Chessy. OSRM returned **552.1 km / 6h02**, with another road alternative. The test used **30 October, 09:00**, three adults, vegetarian preferences and an explicit eight-hour daily driving limit. A diesel vehicle was supplied in the initial run. A saved-trip reopen retained the trip/timing but did not restore the optional vehicle declaration; the repeated meal-only search did not rely on it.

The app's meal search returned **Chez Lucotte, Vandenesse-en-Auxois**, in the 12:00 search area. The 12:45 and 13:30 areas returned no listings. This is sparse bounded coverage, not an exhaustive corridor search or a best-rated motorway-area recommendation.

The real listing opened the detour-review flow and could enter its shortlist. The access/direction attestation was deliberately left unticked: the test did not verify its entrance, carriageway access or vegetarian menu. Compare driving stayed disabled until that attestation. No meal stop was inserted and no reservation made. Closing the search returned to the usable base trip.

The final ordinary-app rerun also retrieved that listing, displayed the monthly source attribution, opened review/shortlisting, retained the unticked access guard, then returned to **Ready** with **15:02** planned arrival and **Navigate to next stop** enabled. Navigation itself was not launched in this meal check. The ordinary service used real providers; no fixture data was loaded. [Native receipt](assets/meal-source-restoration-2026-10-29/native-verification.json).

- [Meal result ready to review](assets/meal-source-restoration-2026-10-29/native-final-result.png).
- [Actual venue card](assets/meal-source-restoration-2026-10-29/native-final-venue-card.png).
- [Visible monthly source and unknown facts](assets/meal-source-restoration-2026-10-29/native-final-monthly-source.png).
- [Final venue shortlisting, keyboard visible](assets/meal-source-restoration-2026-10-29/native-final-shortlist-keyboard.png). The accessibility dump verifies the access guard/disabled comparison; those controls are below this frame. [Earlier native frame with the unticked guard visible](assets/meal-source-restoration-2026-10-29/native-meal-review-access-guard.png).
- [Base trip retained at Ready](assets/meal-source-restoration-2026-10-29/native-final-ready-confirmed.png).

## Native processing delay

The first traced request reached the supplier in 369 ms and completed the local meal batch in 620 ms, yet client-side request/publication intervals were much longer. Those intervals include transport and processing; they are not a CPU profile.

Two narrow changes reuse existing immutable road data: one synchronous presentation derives its meal context once instead of seven times, and each fresh source-input read uses the existing snapshot batch for its internal road reads. Every action still reads current form data, guard and expiry. No batch remains open over an `await`; source/pin/stop/generation changes invalidate the road projection. A held-result regression rejects changed party data rather than publishing an old result.

In the final native rerun the ready result was observed within **13.862 seconds** after the native tap. This is an upper bound including the automation schedule, accessibility dump and screenshot, not an exact render or supplier duration. Earlier emulator sessions lost all guest-shell connectivity and were restarted using the same saved data and a software renderer. That environment change prevents a controlled before/after speed claim. The final flow completed and the owned emulator was stopped to free memory. Native IME and physical-phone latency remain unmeasured in this run.

## Verification and remaining limits

The final runtime passes **3,342/3,342 Node tests**, lint, both TypeScript projects and isolated build/served parity. Three targeted synthetic browser suites pass **22 preparation + 18 recovery + 15 input groups**, with stable source hashes and no uncaught errors. The input matrix records **162 samples / 20 field families**, median **7.9 ms**, p95 **13.7 ms**, maximum **40.7 ms**, with the original **100 ms** limit and no violations. These are browser event-to-next-rAF measurements, not paint or native IME timings. Whole scenarios still record setup/route/Apply Long Tasks; no blanket zero-Long-Task or new 47-suite pass is claimed. [Sanitized verification receipt](assets/meal-source-restoration-2026-10-29/verification.json).

The first final preparation run stopped after eight logged passes when its failure screenshot also timed out; that catch masked the original error. A private diagnostic copy passed all 22 unchanged checks, then the original unchanged script passed a separate clean run. The interruption and its unknown cause remain recorded; no product or host cause was established.

Eight files fetched from the actual beta origin match local bytes. Final shell SHA-256: `300d564119ae490b239d562a7b8042e5bdbefdf4ffe0db6c2b8e4a48f0fcfe8e`; source-preparation UI: `ae16791fe4edb9df997688425cdd563479a38e1f91b6292c17853c78b3b76b5a`. The temporary diagnostic server wrapper was removed; the ordinary service retains the same tunnel and explicit ODS development configuration.

1. **Authentic itinerary qualification remains open:** current menu/dietary facts, entrance/direction, opening at arrival, venue identity/Google ratings, meaningful alternatives and exact detour comparison.
2. **Coverage remains limited:** three timed areas can miss useful services. The France catalogue is not an Aire d’autoroute dataset and provides no SLA.
3. **Hosted operations remain open:** the beta still depends on a temporary local service/tunnel. Production requires an approved durable provider and hosting, rights review, quotas and monitoring.
4. **Physical-phone and broader release acceptance remain open:** no current Z Fold, GPS/driving, hinge, native keyboard or full 47-suite release acceptance is inferred from these checks.
5. **P2 — meal-review focus:** preparing/shortlisting a venue leaves the keyboard visible and can push the access/comparison controls below the visible area. Hiding the keyboard and returning through My trip works in this run. Avoid unnecessary focus/scroll changes and accept the repair separately on the phone.

Changed runtime surfaces: restaurant adapter/parser, exact source validation, source labels/cards, source-preparation snapshot reuse, the separate motorway adapter's format boundary, and the coherent offline shell. Regression tests cover those contracts. No dependency or threshold was added or relaxed.
