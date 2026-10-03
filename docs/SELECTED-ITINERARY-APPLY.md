# Apply the selected itinerary and its assessed timetable

Delivered 3 October 2026. Detailed comparisons expose each returned timing/purchase option in a native selector. **Use this plan** restores precisely that assessed option. Automatic source-pool cards also offer **Use this trip** directly; **Keep option** remains available for later comparison. These are explicit review actions, not full Easy/profile trip generation.

## Selected actions

The client revalidates candidate/result identity, original road evidence, source lifetime, constraints, driving counters, energy arithmetic and complete timing before restoring a result. The detached draft keeps exactly the chosen original energy offer for each stop. No-purchase results clear unused offers. Quantity, duration, original source selector, compatibility confirmations and exact EV starting SOC remain unchanged. Estimated provider amounts are never copied into a manual price.

Activity is derived again from those original chosen declarations. Arrival waiting is never folded into activity, driving or meal rest. Exact confirmed stays, reservation order, dated departures, party, meal intent and entered expense declarations survive. Over-budget or incomplete constraint results cannot Apply; unknown cash can remain an explicitly incomplete, reviewable estimate and never becomes a full-trip recommendation.

## Transient timetable

A selected assessed timetable is private in-memory evidence with numeric epoch expiry. It replays actual source legs, canonical activity and full breaks, explicit arrival windows and fixed overnight departures. Arrival waiting is displayed separately in English and French. The meal agenda uses assessed activity start, so a wait before lunch does not silently disappear after Apply.

The proof binds exact source road, addresses, ordered stop IDs, schedule, date and meals. Energy edits, form/profile/constraint edits, changed road or stops, expiry and loss of connectivity revoke it. Saved history stores canonical declarations and meal intent without selected-result IDs, computed clocks or waiting rows. A new source-backed assessment is needed to recover waiting after reopening history.

Both Apply paths use the same application restore callback. Clicking Apply starts no road, hotel, pump, charger, restaurant or comparison request. A new road can trigger one local source-bound stop-area recalculation without an upstream provider call. A pure timetable preflight runs before restoring any current trip state. Existing reservation-change review still applies; declining it preserves the pending proposal.

## Remaining product work

Complete Easy/profile orchestration still needs coordinated meal/energy/stay discovery, complete vehicle profiles, partial-source handling and the same reviewable proposal. Dated venue hours, entrance/access, charging availability and trip cash completeness remain open. Google ratings require the roadmap's permitted attributed provider integration and credentialed staging; this change activates no account, paid request, booking, SDK or hosting.

## Reproduce

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, and the served scripts `scripts/meal-itinerary-browser-check.mjs`, `scripts/automatic-trip-e2e.mjs`, `scripts/automatic-ev-trip-e2e.mjs`. Their fixtures are explicitly TEST ONLY, with actual production controllers, HTTP and private solver registries. They do not establish live provider/device/navigation acceptance.

Verified with **1,390 Node tests** and **91 served browser groups**: 28 selected/meal cases, 11 automatic petrol, 8 automatic EV, 18 ordinary timetable, 15 advanced comparison and 11 overnight-controller regressions. Typecheck, 310-file source hygiene, build and diff checks pass. Shell v88 has 127 cached public assets with API/data excluded. [Release evidence](assets/selected-itinerary-release-verification.json), [selected option on a French phone](assets/selected-itinerary-choice-fr-320.png), [applied waiting](assets/selected-itinerary-applied-fr-390.png), [direct automatic action](assets/selected-itinerary-auto-fr-320.png), [visual verdict95/pass](assets/selected-itinerary-visual-verdict.json).
