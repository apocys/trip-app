# Safe app updates and visible search progress

An installed Miloroute app keeps its current trip open when a new version becomes available. A compact **Update ready / Mise à jour prête** action appears below the header. It explains how to finish the trip, close every Miloroute tab or app window, then reopen. It does not reload, save, replace stops or activate a waiting worker.

The service worker caches the next shell during installation and waits for the last client to close before activation. First installation is not presented as an update. A failed installation leaves the current worker serving the app. The client also avoids a forced reload if a controller changes unexpectedly.

The update action does not preserve a trip after the traveller deliberately closes it. Use **Save trip** for supported historical trip fields before closing; source quotes and private assessment authority remain transient and must be checked again. This change preserves the running page, rather than storing provider tickets or silently restoring trip-specific energy assumptions. Existing v104 pages benefit from the new worker waiting; their old client does not display the new update action until reopened.

Milo, a single progress status and **Cancel / Annuler** now remain above the source-preparation footer actions while longer declarations scroll. This covers both provider searches and draft generation. The row uses the supplied mascot, respects reduced motion and leaves declared fields editable under the existing cancellation rules.

## Verification

The installed-worker acceptance runs Chromium against the actual server and a temporary copy of the public shell. Only the test copy changes cache version names. It uses synthetic declarations, blocks external suppliers and never opens the traveller’s existing preview or changes device permissions.

[Release evidence](assets/app-updates-release-verification.json) records 1,742 Node tests and 251 served browser groups, including nine actual installed-worker cases. [Worker acceptance](assets/app-updates-verification.json), [old upgrade RED](assets/app-updates-red.json) and [loading unit RED](assets/app-updates-loading-unit-red.txt) record source hashes, v104-to-current migration, unsaved-input preservation, multiple tabs, failed installation, offline shell loading, EN/FR layouts and visible 44px controls. Loading acceptance holds actual source and road requests at 320/390 px without scrolling the body to reveal the feedback. Production-provider and signed physical-device acceptance remain separate gates.

## Follow-up

Verify the waiting/update experience in installed Android and iOS apps with real background/foreground transitions, browser restoration and device keyboard behavior. Add explicit checkpoint recovery only if it preserves traveller privacy, distinguishes historical assumptions from current source authority and covers all trip-specific declarations. No immediate activation or automatic reload should be added without that proof.

## Cached-page restoration and short-screen editing · 3 October 2026

The update observer now detaches worker listeners while a page is cached and reattaches on restoration/foreground visibility. Permanent closure performs full cleanup. Two genuine back/forward restorations in an isolated Chrome profile preserve the document, raw trip fields and focus; an update installed while cached becomes visible on return and remains waiting. Native hidden freeze/resume events are recorded. This does not establish standalone OS app suspension or signed-device behavior.

[Current mobile and restoration evidence](MOBILE-EDITING.md) adds actual Safari address/decimal keyboard acceptance, short landscape search controls and full trip regression coverage. The v106 shell includes the mobile focus helper; its 151 assets are verified against source, build and both isolated built servers. No forced activation, automatic reload or source-ticket persistence was added.
