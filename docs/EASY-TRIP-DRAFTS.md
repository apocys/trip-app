# Easy same-day trip drafts

**Create trip drafts / Créer des idées de trajet** is the first complete generation path for ordinary same-day planning. After precise start/destination and dated departure timing are set, one deliberate action gathers selected source pools and prepares up to three complete road alternatives with required lunch/dinner pauses. An advanced fuel or battery model is not required. Existing declared breaks, their order, reservations, timing, meal purposes and expenses remain intact.

This stage is restricted to basic planning, a known same-day timetable and zero overnight stays. The generator does not turn charging-directory or reported fuel options into assessed energy stops. Multi-day generation needs dated departures and new meal discovery after inserting stays; original same-day food windows cannot be renamed to fit a later day.

## Selection and assessment

The source action retains all reported choices for manual review. For draft generation, each supported unmet meal window contributes at most three distinct OpenStreetMap venue identities, ordered by reported distance from its timed search sample. That distance is a location shortlist criterion, not a road detour, opening-hours check, dietary guarantee or meal price. Stable source identity removes duplicates across samples. At most three unique combinations are routed; the session result records full reported counts, shortlisted counts and excluded combinations.

Each proposal preserves every mandatory original stop and inserts its meal point in the source area's original road leg. Additions in the same leg follow their source timing. The point label includes the reported venue name and address. The original dated meal intent and its minimum duration become an explicit planned pause, separate from existing energy activity. No food cost, compatibility, vehicle reserve or driving history is inferred.

One final provider road is requested per complete proposal, with starts spaced by at least one second. An unchanged trip with no applicable restaurant window reuses its original road. Every response must match the complete requested waypoint sequence, geometry, legs and source. The actual private **basic** `/api/itinerary-comparison` assesses all generated proposals together, with its unchanged three-candidate limit. The advanced exhaustive search contract remains separate.

The server checks meal fit on each final road. A source search position does not establish final arrival fit. Unknown, short or outside-window meal timing prevents Apply. The displayed **Shortest driving** badge compares driving seconds among these timing-qualified drafts only. The private assessment retains `recommendedPlanId: null`, unknown energy/tolls, incomplete constraints and unknown full cash cost; the badge is not a cheapest-trip or overall feasibility recommendation. A declared hard budget that is already exceeded also blocks Apply.

## Review and expiry

Drafts stay in session memory and do not change the active route before Apply. Each meal-containing candidate requires its own acknowledgement that the traveller checked the reported locations and opening hours. A check on one option does not unlock another option, even when their generated stop IDs match. Source/contact links support that review; the acknowledgement is a user declaration, not provider availability evidence.

Apply rechecks the exact current trip, raw source-collector state, online state, assessment and source deadlines synchronously. It restores the selected complete road, ordered stops, canonical meal sidecar and durations through the existing application transaction. Review acknowledgements, search-area tokens and private assessment authority are not persisted with historical drafts. Saved routes retain estimates and meal purposes, then lose live authority when reopened offline.

Every original component deadline, including unused prepared energy pools, binds the entire result. New roads and assessment cannot extend it. Basic assessment knows road and meal intent but not the public discovery-pool lifetime: the client conservatively narrows the assessment deadline before invoking the existing strict response validator. This can shorten server evidence, never renew it. Cancellation, close, input changes, source changes, offline or expiry discard unfinished drafts and prevent later route/assessment requests.

## Remaining stages and blindspots

- Generate dated multi-day stay/meal/energy drafts from fresh pools, with explicit overnight timing and confirmed-reservation preservation.
- Integrate source-qualified refills or compatible whole EV sessions into generated alternatives. Directory discovery alone cannot establish range, payment eligibility, availability or arrival-time price.
- Establish venue entrance, directed access, dated opening, dietary/accessibility suitability and whole-party meal costs. A point near the motorway can be on the other carriageway or require a large detour.
- Add permitted Google details after exact venue matching, account/display-rights review and bounded credentialed staging acceptance. External review search does not import a Google rating.
- Check driving/rest constraints and operational availability before claiming a feasible whole trip. Basic timing fit does not satisfy those obligations.
- Verify physical GPS, receiving Google Maps/Waze/Organic Maps apps, signing, production HTTPS and hosted operations separately.

No paid service, live booking, account change or production deployment is activated by this implementation. Browser evidence uses synthetic suppliers through the real HTTP controllers and private registries; it is not live price, traffic, venue or device proof.


## Recorded verification

The [release aggregate](assets/easy-trip-drafts-release-verification.json) records 1,544 Node tests, 141 served browser groups, typecheck, 336-file source hygiene, build and matching source/build/preview assets. The new [13-group Easy flow](assets/easy-trip-drafts-verification.json) uses the actual private routing and basic comparison with synthetic suppliers. It verifies three alternatives, final meal fit, independent review, Apply/save/navigation links, interrupted requests and required coverage. The [scroll regression](assets/easy-scroll-red.json) records the actual pre-fix failure; the [final visual verdict](assets/easy-trip-drafts-visual-verdict.json) passes 95/100 with 84 measured 44px EN/FR phone actions.
