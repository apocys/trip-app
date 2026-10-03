# Keep meals inside complete-trip comparisons

Delivered 3 October 2026. A reviewed restaurant's dated lunch/dinner purpose now reaches the actual itinerary comparison request. A kept plan shows the chosen window, its assessed interval and a compact timing state. **Use this plan** requires a fitting assessed meal; missing clocks, insufficient pauses, outside-window results and cleared/expired assessments disable that action. Other plans without a required meal retain their existing behavior.

## Authoritative timing

The advanced joint optimizer checks meals during each energy-offer expansion, before state merging or frontier/ranking selection. The meal starts after actual route driving, explicit arrival-window waiting, declared stop activity and the **selected** energy purchase. Its end includes the **full canonical break**, not just the minimum meal duration. Opening and closing equality are allowed; no meal-specific waiting or overlapping charging/eating is invented.

This placement matters: a cheap fast purchase can finish before lunch opens while a slower expensive purchase fits. Filtering an already selected energy frontier would lose the fitting option. Upstream purchases affect downstream meals; fixed overnight departures absorb delays only when the preceding activity/rest still fits that departure. Presentation-only schedule activity is not added to the optimizer's purchase time.

Ordinary roads/stays comparisons assess the exact selected source route against the declared schedule. They expose `mealTiming` and `mealsEligible`, while retaining incomplete energy, costs and general feasibility. A fitting lunch is not proof of range, traffic, safe rest, food, opening hours, dietary suitability, access or availability.

## Contracts and invalidation

Optional `journey.context.meals` uses the strict version-1 trip-meal schema. Every entry must match an existing break ID and exact reviewed address/point. Server validation rejects detached notes, duplicate IDs, unsupported keys and notes attached to a stay before invoking source or paid resolvers. Resolution uses each intent's own timezone. Missing or ambiguous local clocks remain unknown; unknown essential timing prevents an advanced winner.

All compared alternatives must preserve the same multiset of meal requirements: meal, local date, timezone, opening, closing and minimum duration. Different venues and stop IDs are allowed. Removing a meal or weakening its requirement cannot make an alternative cheaper. The existing three-card and 24-candidate automatic limits remain unchanged; automatic assessment uses the same projection and common-policy check.

The client verifies the returned sidecar and meal window states. For advanced returned plans it replays exact source legs, declared arrival windows, selected offer duration, canonical breaks and overnight departures; fabricated clocks or an unmatched purchase cannot grant Apply. Basic results must equal an independent local assessment. Cancellation, active edits, lost source authority and expiry clear the result. Saved history retains user intent and duration, never computed meal clocks, a comparison winner, source tokens or provider prices.

The [selected Apply continuation](SELECTED-ITINERARY-APPLY.md) now preserves the actual chosen purchase and its transient arrival waiting through both detailed and direct automatic Apply. Computed clocks remain outside history.

## Costs and remaining work

Meal timing does not change the whole-party additional meal expense. Explicit zero and unknown remain distinct. Per-venue menu costs and overlap with the existing trip declaration still need an explicit accounting contract. Complete Easy/profile generation, coordinated discovery, venue hours/entrances, permitted Google details, physical phones and production source/hosting acceptance remain open.

No new dependency, paid request, account activation or deployment is introduced. Shell v88 caches public assets; API responses remain excluded.

## Reproduce

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/meal-itinerary-browser-check.mjs` with the existing Playwright runtime. The served script uses TEST ONLY source fixtures and actual HTTP/controllers. See [acceptance evidence](assets/meal-itinerary-verification.json), [release evidence](assets/meal-itinerary-release-verification.json), [French phone](assets/meal-itinerary-phone-fr.png), [desktop](assets/meal-itinerary-desktop-en.png) and [visual verdict](assets/meal-itinerary-visual-verdict.json).
