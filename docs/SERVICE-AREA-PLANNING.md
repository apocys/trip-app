# Planning a motorway break

Miloroute's sourced pilot directory now connects to the precise itinerary. It remains a four-area directory, not an exhaustive list or an automatic match to the selected road. Google Maps/Waze handle driving; installed Organic Maps supports ordered legs.

The **Food** map category now opens the visible food directory. **Plan a meal here** selects a listed outlet as meal intent, carries its area/direction through exact-place review and retains it in the planned break label after comparison and explicit Add. It does not identify a separately verified restaurant entrance, menu, opening time or restaurant phone; the area's commercial contact is not attached as an outlet phone. Lunch/dinner arrival matching is planned in the [experience roadmap](EXPERIENCE-ROADMAP.md). Hotel, outlet and charging cards offer an explicitly external Google Maps review search; ratings remain unavailable until a permitted, identity-matched integration is enabled.

## Traveller flow

1. Open Explore and choose **Compare this break** on a sourced service-area card. Its actual address, or a search query formed from the name and motorway, is prepared. This sends no address, routing or supplier request.
2. Deliberately find and choose a precise address. No candidate is selected automatically. A geographic match does not prove a service-area identity or the correct carriageway entrance. Check the source and the receiving map; the original card still has its contact and listed direction.
3. Shortlist up to three distinct locations. For each, explicitly acknowledge that you checked the place and travel direction. This records a traveller action, not an app certification of access. A changed point is a new candidate requiring review.
4. Choose the insertion position and maximum added driving. The visible 30-minute default is an editable planning assumption. Compare sends at most three paced road requests through the existing routing lane and budget.
5. Read signed added distance/time and driving before/after each selected point. **Least added driving here** is scoped to complete, fresh selected road responses within the entered limit. An incomplete comparison has no recommendation. Prices, ratings, dietary suitability, stock, plugs, arrival opening and legal access remain unknown unless separately sourced.
6. Add the chosen planned break. Existing stops keep their order; the road must be rechecked. The exact point appears as an ordered map waypoint and is included in external navigation exports after rechecking.

There are no invented coordinates from motorway kilometre numbers. Editing the lookup clears pending directory metadata. A sourced phone/reference follows only an exact supplied point or a selected address matching the actual unedited published address. A name-only query or a different candidate cannot inherit that contact; use the original directory card. A break has no hotel dates, guests or reservation claim. Phone numbers belong to the listed commercial operator and may not reach a restaurant or charger support.

## API and lifecycle

`POST /api/break-detours` accepts exactly the same bounded, confirmed-point request as the stay road comparison:

```js
{quoteToken, routeId, candidates: [{id, point: {label, coordinates}}],
 insertionAfterStop, maxExtraMinutes}
```

Candidates: one to three unique named points, each distinct from existing itinerary points. Insertion is 0 through the existing stop count; at most seven existing stops allows adding one within the eight-stop limit. The server validates the immutable registered baseline and every returned provider road, ordered waypoint and leg. It reuses the stay road-comparison implementation, including pacing, cancellation, provider/source guards and final freshness audit. It authenticates road evidence, not a candidate's claimed venue identity.

Ready rows expose `candidateId`, signed added distance/driving, road totals, `drivingBeforeStopSeconds`, `drivingAfterStopSeconds`, `withinTimeLimit`, source and observation. Unknown rows expose a safe reason. The scope is `selected-breaks-driving-only`; the optional `leastAddedDrivingCandidateId` requires complete selected evidence. `totalTripCostCents` remains null. No hotel dates, rates, geometry, credentials or private route ticket are echoed.

Effective expiry inherits the earliest baseline ticket/source and candidate road observations. The client validates the break-specific scope and exact requested row identities. Route, source/geometry, stop order, preferences, date/party changes, offline transition, expiry and cancellation clear transient comparisons and suppress late replies. Add checks freshness again. Ordered-stop edits reset insertion visibly. The shortlist remains session-only; user acknowledgements and comparison results are not saved as verified access. Explicit trip saving keeps ordinary planned break points and safely bound contact metadata, never road/price tickets. The shell caches the two UI modules, not API responses.

## Remaining production acceptance

This closes the directory-to-planned-break implementation gap. It does not provide national service-area coverage, automatic road matching, permitted live menus/ratings, verified entrances, dietary guarantees, fuel/EV availability, complete trip cost, booking or device guidance. Provider accounts, image/data rights, hosting, signed releases and physical-device acceptance remain separate gates. The recorded served-browser tests use TEST ONLY geography fixtures and source directory cards; they do not certify actual motorway access or source imagery.

## Reproduce the local checks

Use the existing Node and TypeScript toolchain; the project adds no package dependencies. `node --test tests/break-detours.test.mjs tests/break-detours-http.test.mjs tests/area-comparison-ui.test.mjs tests/stay-comparison-ui.test.mjs` exercises source/schema, lifecycle and retained stay behavior. Set `PLAYWRIGHT_MODULE` to an already installed Playwright `index.mjs`, then run `node scripts/area-comparison-browser-check.mjs`. The script serves the actual app and API through `createApp` with deterministic, clearly labelled geography fixtures, blocks external requests and closes its own server/browser. It writes scoped observations, source hashes and EN/FR captures under ignored `work/area-comparison-browser/`. Its routing/address calls are synthetic acceptance inputs, not motorway access evidence or commercial account tests.

[Recorded served-app verification](assets/service-area-browser-verification.json) and [public source observations](assets/service-area-public-check.json) preserve the exact scope. The public named Montélimar result differs from the full published address; the original card remains the contact fallback. A paced development reference comparison returned +496 m / +242 seconds for Lyon–Marseille. This is road-estimate evidence, not a verified motorway entrance or arrival guarantee.
