# Comparing stays on a precise road

Miloroute helps choose where to pause overnight, then hands driving to Google Maps/Waze or basic installed Organic Maps links. Stay road comparison is a planning step before adding a stay. It is not a hotel booking, quality score or complete-trip recommendation.

## Traveller flow

1. Confirm the origin, destination and any existing stop addresses; deliberately calculate a fresh road.
2. Open **Compare stays on this road**, or **Compare this stay** on a sourced contact card or a non-sandbox provider hotel card.
3. Confirm the exact reported point when supplied, or explicitly search its address and choose a candidate. Neither opening a card nor typing starts a lookup or route request. Shortlist up to three distinct points.
4. Choose where to insert the stay and the accepted added driving minutes. The visible 30-minute default is an editable comparison assumption.
5. Compare. Each shortlisted address requires one deliberate road request through the existing routing lane, subject to its account budgets and pacing. Existing points stay in order. There are no automatic retries or hotel requests.
6. Read signed added driving distance/time, driving from the origin to that stay and driving onwards to the destination. Add a chosen stay at the selected position, then explicitly recheck the actual itinerary.

A supplied phone/source is retained only for the same confirmed point or an unedited matching civic address. Editing the query clears pending venue metadata; another candidate cannot silently inherit that hotel's phone. The original contact card remains available. Adding a stay creates a local planned stop; it never reports a reservation. Existing reservation notes remain intact.

## Interpretation

**Least added driving here** means the smallest extra driving time among the complete selected road responses inside the entered limit, with distance and stable candidate ID breaking ties. If any selected address has unknown road evidence, there is no scoped winner. Choices over the time limit remain visible but cannot be added from that result. This does not establish the best stay, an exhaustive search or the lowest complete-trip cost.

The named selected road is the baseline. The provider chooses its fastest valid candidate road; therefore an alternative road can produce a negative difference. This is not evidence of a shorter local hotel access spur or unchanged tolls.

Driving before/after the stay includes all corresponding road legs from the original origin/to the final destination. It excludes existing stays, breaks, meals, purchases and waiting. It does not check individual driving days, elapsed arrival time, overnight rest, access or check-in windows. The separate timetable and optional joint assessment check their explicitly entered assumptions after the chosen stay is added and the road is rechecked.

Prices, toll changes, legal entrances, availability, quality and opening hours remain unconfirmed. `totalTripCostCents` stays null. Phone listings and supplier coordinates do not verify room availability or a usable property entrance. Personal vehicle/session evidence, priced hotel alternatives and complete sourced bills remain full-product gates.

## Source and lifecycle contract

`POST /api/stay-detours` accepts exactly:

```js
{
  quoteToken, // fresh server-owned road ticket
  routeId, // selected original road
  candidates: [{id, point: {label, coordinates}}], // 1–3 confirmed named points
  insertionAfterStop, // 0=after origin; up to existing waypoint count
  maxExtraMinutes // integer 0–180
}
```

Each candidate must be distinct from the existing road points and the other candidates. At most seven existing stops permits adding one within the eight-stop capacity. The service binds the baseline to the stored immutable source request and validates the same provider, complete ordered road geometry and all legs for each insertion. It makes at most three sequential routing attempts with the existing one-second pacing; a disconnected or cancelled request stops subsequent attempts. The ordinary JSON/body/origin/rate and no-store guards apply.

Ready rows return only candidate ID, signed added distance/driving seconds, road totals, driving before/after, time-limit status and compact source/fetch metadata. Unknown rows carry a safe reason. Geometry, coordinates, private tickets and hotel quotes are not echoed. The comparison has scope `selected-stays-driving-only` and an optional `leastAddedDrivingCandidateId`; the result is ready, partial or unknown.

The effective expiry is the earliest of the original ticket, original source freshness and each retained candidate road's freshness. All rows are re-audited when the complete response is issued; evidence at or after its deadline cannot retain a winner. The client requires exactly one raw row per shortlisted ID and rejects extras, duplicates, missing rows and malformed evidence. It independently enforces the earlier response deadline before displaying a winner or adding a stay.

Route, stop order/identity, preferences, dates or party changes cancel stale work and clear results. An ordered-stop change resets the insertion choice to the origin, visibly. The shortlist remains in memory; a successful addition removes the chosen address from it. Nothing is written to saved drafts until the existing explicit trip-save flow. Historical/offline/expired roads cannot be compared or added as current evidence. The three UI assets are cached with the shell; APIs, addresses, prices and comparison results remain outside the offline cache.

## Keeping the selected stay plan

A prepared supplier stay carries only validated planned check-in/check-out dates and counts for adults, children and rooms, alongside its confirmed point/contact. Dates are an all-or-nothing valid ordered pair; guest counts use the existing stop limits. Invalid planning values are discarded independently from a valid point/contact. Quote amounts, offer identities, private tickets and booking references are not copied. The comparison API still receives only candidate IDs and named points.

The shortlist and result show the retained plan before adding it. A changed departure date or guest count is visible alongside the original details; neither comparison nor a preference change silently rewrites the selected stay. Dates and guest counts describe the plan, not availability or a reservation.

After adding a contact-only stay, open its collapsed **Stay details** editor to enter or amend dates and guest counts explicitly. Both dates may remain blank; a partial, invalid or reversed pair cannot be saved. Metadata changes preserve the exact point, phone, source and fresh road ticket, recalculate local timetable checks and invalidate affected comparison results without a provider request. Unsaved edits remain local drafts through ordinary re-renders. Confirmed reservation notes remain locked until the existing explicit unconfirmation step; editing a planned record never books, changes or cancels anything at the venue.
