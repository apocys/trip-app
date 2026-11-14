# Live provider check — 14 November 2026

**Result: partial live integrations verified; the full trip failed at routing. Production remains blocked.** This is a fresh ordinary-app/browser check, not a replay of the earlier synthetic release gate. No supplier search was performed outside the app to substitute for missing app results.

## Configuration performed through the owner panel

The existing TomTom credential was entered, saved and applied. The existing LiteAPI sandbox credential was entered, explicitly marked **Test · sandbox**, saved and applied. Both fields cleared after saving; both cards show a saved credential. Both services remain disabled. No production hotel credential was found in the project’s saved provider files.

Google already had a configured restricted key and stayed enabled. IGN, public fuel and IRVE discovery required no new key. No paid account, subscription, card, booking, operator approval, endpoint, quota reset or TollGuru trial activation occurred. Apply completed and the dashboard reported the saved configuration active. This resolves the missing-key configuration for the two available local credentials; it does not resolve their activation prerequisites.

## Actual app observations

| Action | Observed result | Acceptance boundary |
| --- | --- | --- |
| Search departure near Seynod/Annecy | IGN returned the intended swimming-pool POI; selected in app | Genuine geocoding |
| Search destination in Chessy | IGN returned the intended street; selected in app | Genuine geocoding; no house number supplied |
| Show route | **Failed:** “This development provider is disabled on this server.” | No road geometry, driving time, timed meal corridor, detour optimization or full Ready/handoff accepted |
| Check diesel prices near departure | 20 station cards, from **€2.068/L**, with dated reports and stale-price warnings | Reported prices, not guaranteed pump prices or reachable/optimal trip stops |
| Find charging near departure | Seven stations / eight matching points | Genuine infrastructure discovery; availability/tariffs unconfirmed and old observations explicitly labelled |
| Open Google reviews for e‑Totem LBG Seynod | Google widget visibly displayed **5.0 stars, one review**, with Google attribution | One exact venue only; does not establish motorway-area or restaurant coverage or “best” selection |

Private screenshots capture configured providers, the blocked route, diesel results, charging results and the actual Google widget. They are retained under the ignored `work/live-provider-20261114/`; actual account/trip captures and credentials are not published in Git. No fresh emulator, phone or complete production release run is claimed. Executable code was unchanged in this check.

## Remaining blockers, ordered

1. **P0 — Working production routing.** The live error matches the source default: the unconfigured public OSRM development service is disabled in production. The admin key field does not select a routing endpoint/provider. Either supply a permitted configured/self-hosted OSRM service or finish the existing TomTom repair/activation lane. Do not relabel a public development router as production.
2. **P0 — TomTom technical/rights prerequisites.** The recorded integration review requires a nonshared/noncached route path, prevention of provider-derived saved-road/session persistence, required Copyright API notices and external navigation handoff. Confirm current account entitlement, then configure the provider, positive admission caps and reviewed enablement. The key alone cannot fix these. These repairs remain unresolved.
3. **P0 — Production meal/aire discovery.** No managed source/account was available to activate. Overpass.ch remains integration-only with no purchased plan; an alternative permitted operator source may also work. Without routing and this feed, the app cannot choose a reachable 2–3-hour vegetarian lunch stop or rank it as best.
4. **P0 — Production hotel inventory.** The only saved LiteAPI credential is sandbox. The prior production account flow stopped at payment-method/email-verification and search-only usage permission. Those account requirements were not completed or bypassed in this check; sandbox results must remain test data.
5. **P0 — Toll prices.** No TollGuru key is available and the owner’s trial hold remains in force. No priced full-trip cost can be accepted.
6. **P0 — EV tariff and arrival availability.** No Chargeprice credential/rights were available. Infrastructure results and stale occupancy observations cannot establish payable charging cost or arrival availability.
7. **P1 — Pilot directory suitability and identity.** With no valid route, Food still exposes pilot areas on A7/A9 and an opposite-direction A6 entry. They must not become route recommendations. Beaune-Tailly brand links also point to a Montélimar page. Correct venue links and separate/hide irrelevant pilot content before traveller acceptance.
8. **P1 — Missing-route UX and admin visibility.** Four enabled configuration switches do not imply a routable trip. Surface routing provider/endpoint readiness in the admin panel and give the traveller a helpful routing-unavailable state with a location-preserving external Maps handoff. The current development-provider error is technically accurate but unhelpful.
9. **P1 — Ratings coverage and remaining operations/device gates.** Validate exact identities for restaurants, motorway areas and hotels; one review is not sufficient evidence for a best-stop recommendation. Intermittently missing map tiles were observed. Permanent proxy/restart continuity, off-host backups/alerts and an actual full phone trip still require acceptance.

The complete live itinerary, timing, vegetarian suitability, toll-inclusive price optimization and ordered Google Maps handoff **did not pass**. The next implementation priority is routing, followed by a permitted meal source; further synthetic passes cannot close these live gates.
