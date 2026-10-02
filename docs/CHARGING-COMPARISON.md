# Charging stops on the selected road

From Explore, search charging around an address or planned stop, set the reported connector/power filters, and use **Compare detour** on up to three stations. Choose where the new stop belongs and the maximum added driving, then explicitly compare. Full addresses and signed distance/time changes remain visible. The least-added-driving badge is scoped to complete selected evidence inside that limit; it does not recommend a charger by price, reliability or arrival range.

Explicit station selection now expands the trip sheet and visibly focuses its insertion/comparison control, rather than leaving focus below a long list. Successful comparison reveals the eligible result and Add action. Missing road/location, expired or partial discovery, duplicate stops and capacity explain disabled choices beside the card. Refreshing data alone does not steal focus. The external Google Maps review search is a venue search, not an imported station rating or connector-reliability measure; see the [experience roadmap](EXPERIENCE-ROADMAP.md).

**Add this charging stop** inserts the exact source point at the evaluated position, preserves existing ordered stops and requires a road recheck. It neither requests a tariff nor books a charger. Google Maps/Waze drive; Organic Maps receives each ordered leg through its installed-app link. Receiving apps calculate their own roads and times.

## Source and request contract

`POST /api/charging-detours` requires exactly:

```js
{
  quoteToken: /* current private road ticket */,
  routeId: /* selected road ID */,
  stationToken: /* current private charging discovery ticket */,
  stationIds: [/* one to three distinct reported station IDs */],
  insertionAfterStop: 0, // before the first stop
  maxExtraMinutes: 30, // integer 0..180, explicitly editable
  connector: 'ccs', // any, ccs, type2, chademo, domestic or other
  minPowerKw: 50 // 0, 22, 50, 150 or 350
}
```

The server derives every candidate point from the immutable private directory entry. Client points, supplier prices and extra fields are refused. Directory and station observations must be ready, not future, and younger than ten minutes; original ticket deadlines remain binding. Station IDs, human civic addresses, approved provenance and matching connector/power records must be present. Repeated IDs/points and existing route points are refused. Up to seven existing stops permit one insertion; eight disable it.

The service reuses the existing stay-detour comparison and its ordered geometry/leg/source checks, cancellation and one-second pacing. Each candidate receives one explicit reroute attempt, with no automatic retry. The fastest valid returned road is compared with the selected baseline. Existing road-provider budgets apply. Source identity is checked before/after each awaited route and at final assessment; changed or expired discovery cannot authorize later probes or keep an earlier winner.

Responses contain one row per selected station: `stationId,status`, signed `extraDistanceMeters,extraDrivingSeconds`, complete `distanceMeters,durationSeconds`, `drivingBeforeStopSeconds,drivingAfterStopSeconds`, `withinTimeLimit`, public road source and fetch time. Unknown rows retain their identity/reason. Raw tickets, coordinates and geometry stay out of results. Effective expiry is the earliest original directory/station/road/comparison deadline. Partial or unknown results have no badge. Whole-trip price remains null.

Providers can round whole-route duration and individual leg seconds independently. The browser preserves those estimates and accepts the same discrepancy already allowed by the server: at most the evaluated route's point count, never more than ten seconds. It does not redistribute seconds between legs. Both stay and charging comparisons share this acceptance rule.

## Browser behavior and acceptance

The UI validates the complete response identity, timing/source/limits/expiry and derives its own driving-only badge. Source refresh or filter edits clear the old shortlist; road edits clear the old assessment. Stop reordering resets insertion to departure. Local edits, cancellation, offline state, history, expiry and full stop capacity revoke dependent actions. No selection is silently retargeted and no replacement comparison runs automatically. Private tickets and comparison results are excluded from saved/offline trips; only an explicitly added planned stop is retained.

EN/FR phone and desktop controls reuse existing cards, icons and motion, with a focused Explore sheet, 44px controls and reduced-motion support. Loading uses Milo and has an explicit Cancel action. Comparison requests no device GPS.

Reported power is not usable vehicle power. Distance/time exclude queueing, charging and rest; before/after driving includes existing road legs. Entrances, access direction, opening, arrival range, backups, availability, tariffs, membership, toll changes and full trip bills remain unverified. Test actual corridor stations/receipts and physical phones before public acceptance. Automatic corridor alternatives, vehicle calibration, account-backed complete prices, booking and production operations remain separate open gates. No production service is deployed by this feature.
