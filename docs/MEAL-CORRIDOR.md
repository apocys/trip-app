# Food across a meal window

Delivered 3 October 2026 as bounded development-source discovery. From the meal agenda, **Explore meal window** checks earlier, middle and later approximate positions on the selected source road in one deliberate action. The existing single-area finder remains available. Travellers can switch between timed areas and review several reported venues; the first group containing choices opens initially. This is a display default, not a quality or cost recommendation.

## Source and timing contract

`deriveMealRoadAreas` uses validated provider step timing and the explicit dated timetable. It samples only known driving intervals inside the meal window, leaving the requested minimum meal duration before the window ends. It excludes stop dwell and overnight gaps, merges points within five metres and returns at most three areas. Unknown subsequent timing limits the usable prefix; invalid guidance produces no positions. These are baseline road positions, not restaurant arrival times after detouring.

The private server issues source-bound area tokens and `/api/meal-corridor/search` searches them sequentially. A single action permits at most three adapter calls, with at least two seconds between starts or a larger configured minimum. The action has one original hard deadline of at most 25 seconds. The earliest road or successful listing expiry also stops subsequent queries and withholds all expired results. No timer, completion time or cache hit renews original evidence.

The existing restaurant provider keeps its shared cache, concurrency and process-local request/byte budgets. Corridor orchestration adds a shared process-local lane: concurrent jobs receive Busy without queuing. Disabled or exhausted sources stop remaining calls; unavailable areas can leave partial coverage. There are no automatic retries. Cancellation stops the response and later queries; an already-started shared provider request may complete within its own bounded timeout.

## Selection on phones and desktop

Timing buttons appear chronologically with a visible active state and reported counts. Empty and unchecked areas remain distinguishable. Only the active group's maximum twelve cards and pins are shown, preserving the existing map marker bound. EN/FR captions, exact provider identities, reported addresses, source attribution, available phone contacts and external Google review searches remain intact.

All tabs, cards, contacts and map actions are guarded against the captured road, dated window, meal preferences, radius and original source clocks. Edits, offline/hidden lifecycle, cancellation or expiry revoke authority. Choosing a venue opens the existing place/access review; acknowledgement, explicit driving detour comparison and Add remain separate actions. No restaurant is inserted, booked or paid for by discovery. Opening hours, dietary suitability, rating and meal price remain unknown unless supported by the source. A successful router does not verify the actual restaurant entrance or carriageway access.

## Verification and practical limit

The final build passes **1,315 Node tests**, typecheck and 303-file syntax/source-hygiene checks. Served fixture acceptance covers **18 corridor groups**, retained **18 single-area**, **18 nearby-food**, **16 meal-agenda**, **18 timetable** and **seven food/charging selection** groups. The corridor suite checks actual paced HTTP execution, direct agenda entry without prerequisite single-area queries, responsive choice/pin actions, partial coverage, cancellation, source expiry and Review → Compare → Add → road recheck. All 24 captured corridor source hashes match. See [release and preview checks](assets/meal-corridor-release-verification.json), [served report](assets/meal-corridor-verification.json), [French phone](assets/meal-corridor-phone-fr.png), [desktop](assets/meal-corridor-desktop-en.png) and [visual verdict](assets/meal-corridor-visual-verdict.json). Fixture checks establish interactions, not live venue suitability.

A [single actual Paris → Lyon development probe](assets/meal-corridor-public-probe.json) used two IGN public-landmark searches, one OSRM reference road and three food queries. It returned **partial**: the middle area was unavailable and the earlier/later areas had no data. No retry or paid request occurred. This does not establish reliable public-source coverage, current opening, meal costs, traffic or physical navigation acceptance.

## Remaining stages

Production restaurant discovery still defaults off and needs approved endpoint operations, rights/privacy review and durable distributed limits; see [Hermes](HERMES-HANDOFF.md). Broader permitted supply is needed for sparse motorway areas. Dated venue evidence, actual arrival fit, meal intent/duration/cash propagation, saved meal/vehicle profiles, full Easy/one-click discovery and assessment, and atomic reviewed Apply remain open. Google ratings follow the separate permitted-display path in [the experience roadmap](EXPERIENCE-ROADMAP.md). Signed phones and production hosting remain separate gates. No production service or paid account was activated.

The [reviewed meal-pause stage](TRIP-MEALS.md) now preserves dated meal intent and the traveller’s reviewed duration through insertion and saved/retained plans, then checks timing from a freshly recalculated road. Venue hours/access/cost and complete orchestration remain open.
