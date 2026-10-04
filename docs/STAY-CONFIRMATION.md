# Stay confirmation and contact fallback

This A44 stage protects typed stay details when marking an existing reservation. It also delivers the chosen-stop contact rendering part of A35. **Controlled delivery passes the frozen full gate: 2,225 Node tests and 270 groups across 17 browser suites, including 12 stop-change groups.** [Full receipt](assets/project-reassessment-release-verification.json), [clean baseline RED lineage](assets/stay-confirmation-lineage.json). Reservation markers are the traveller's own record; no booking or payment is made.

## Traveller experience

When a planned stay has edited dates or guests, checking “I have a reservation” opens three short icon actions in the same editor:

- **Save and confirm:** validate and retain the explicitly reviewed dates/guests, then mark the stop confirmed.
- **Keep editing:** preserve the draft and return focus to the changed field. Escape does the same.
- **Discard and confirm:** deliberately keep the previous saved values and mark that record confirmed.

Invalid details remain visible and editable with a focused, marked field. Ordinary confirmation and unconfirmation return focus to the surviving reservation control. Confirmed stays remain locked until the traveller deliberately clears their marker; their actual supplier reservation remains unchanged. Unsaved details on other stay editors are captured before redraw. That preservation was inspected in code; a separate served two-stay draft matrix remains to be added.

A phone and a source link render independently. A phone-only stop exposes Call; a source-only stop exposes its source. The app does not invent missing contact information or transfer another venue's contact.

## Verification scope

The mandatory stop-change browser suite now includes actual full-planner EN/FR journeys at 320/390px for dirty/invalid/cancelled stay details, exact reviewed party/dates, deliberate discard, saved-road restoration, independent contacts, focus and 44px controls. It retains existing exact address, Change/Undo, selected energy and reservation-lock checks. The minimum release count rises from 10 to 12 groups so removing the new journeys cannot silently satisfy the gate.

The supplied phones and receiving map apps are not operated by this controlled browser test. Native process restoration, signed screen readers and larger native text categories remain A04/A26/A28 acceptance. A35's broader next-stop prominence and reservation/arrival context remain open; this stage fixes available chosen-stop links only. No unsupported booking authority, verified opening hours or live inventory is implied.
