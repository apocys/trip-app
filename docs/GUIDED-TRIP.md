# Guided Easy planning — first approved stage

Delivered on 3 October 2026 after approval of the [whole-project review](PROJECT-REVIEW-2026-10-03.md). This advances R02–R03 and consolidates R01; it does not close their traveller or production acceptance.

## What changed

In Easy, **Plan my trip** searches the chosen exact addresses and continues into matching stop planning. Departure date, time and time zone are visible alongside the primary action. Customize retains the independent road search. No generated alternative is silently applied.

The continuation belongs to that deliberate request. Editing the context, switching modes, cancelling, going offline or leaving the page revokes it. It waits for the matching source preparation to finish; an old or expired source cannot open a late dialog. Missing departure time preserves the road and focuses the visible clock. Invalid saved expenses reveal the actual field; unreadable joint inputs open the existing input review instead of being presented as a supplier outage.

Generated trip cards lead with driving, elapsed-time and known-cash summaries, stop counts and material unknowns. Native disclosures hold itineraries and exact source details. Review acknowledgement and the existing feasibility/price gates still govern Apply. Sources and limits follow the choices and remain keyboard accessible. At 320px the cash metric gets its own row; source disclosure height is bounded so it cannot consume the whole phone screen.

## Verification

The [v118 release receipt](assets/guided-trip-release-verification.json) retains matching hashes, build/served parity, test results and the [visual verdict](assets/guided-trip-visual-verdict.json).

- **1,976 Node tests**, lint and typecheck passed.
- **101 served browser groups:** guided 11, Google details 17, EV 13, joint energy/meals 16, joint hotels 23, existing interface 8, mobile fields 3 and installed updates 10. Supplier/SDK responses were controlled fixtures; no booking, GPS or receiving navigation app was invoked.
- EN/FR at **320/390px**, retained disclosure state, 44px actions, cancellation/edit recovery, missing costs, exact reviewed Apply, save and ordered navigation links passed. The update suite exercised genuine installed workers, offline shell use and native back/forward restoration using the installed Chrome executable.
- A separate public-reference UI check selected **Paris Gare de Lyon → Lyon Part-Dieu**, with departure 10 October 2026 at 08:00 Europe/Paris. IGN addresses and road tiles rendered. The OSRM response at `2026-10-03T21:25:13.146Z` showed two roads: **466.5km / 4h57m** and **480.3km / 5h08m**. Plan my trip opened stop planning automatically with one meal window; closing it preserved the visible road. Entrance access, future traffic and trip prices were unconfirmed. [Screenshot](assets/guided-trip-public-road.jpg).
- The isolated preview matches **212 runtime files** in its build and **158 shell URLs** served on loopback. Health remains demo / `productionReady:false`; readiness remains not-ready / `fullProductReady:false`.

![Compact trip choices at 390px; controlled test-only suppliers](assets/guided-trip-summary-en-390.png)

## Acceptance still open

This is a simpler first stage, not the full one-click profile journey. Joint hotel/fuel/EV planning still needs fresh trip-specific declarations and supplier coverage. Missing departure time requires another deliberate Plan request after correction. The road/stay assessment cannot compute full elapsed stop time, so its compact metric remains Unknown. Authentic quoted alternatives, qualified recommended/cheaper labels, visual day-by-day editing, automatic preference-guided input recovery and uncoached traveller validation remain in R02–R04/R12/R14/R24.

Optional Google details, paid adapters and production deployment remain disabled pending their existing account, budget, rights and acceptance gates. No Android device was attached during this stage; earlier physical-phone receipts remain historical. Signed phones and actual receiving-app launch/return remain R16–R18.

## Implementation and repeatable checks

The continuation controller is [guided-trip-flow.mjs](../public/guided-trip-flow.mjs), its EN/FR copy is [guided-trip-i18n.mjs](../public/guided-trip-i18n.mjs), and [app.js](../public/app.js) connects it to existing road/source controllers. Compact cards remain in [trip-source-preparation-ui.mjs](../public/trip-source-preparation-ui.mjs). No dependency was added.

Run `npm test`, `npm run lint` and `npm run typecheck` with the existing TypeScript runtime. The focused served check is `node scripts/guided-trip-browser-check.mjs` with the installed Playwright module supplied through `PLAYWRIGHT_MODULE`; it starts and closes its own synthetic fixture server. Existing provider/energy/hotel/update browser checks remain independently executable under the same contract.
