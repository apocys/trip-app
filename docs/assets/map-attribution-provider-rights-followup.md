# Provider credit follow-up — primary-source check

Observed 5 October 2026. No provider account/API call or activation.

- [FOSSGIS reference server policy](https://routing.openstreetmap.de/about.html) asks for attribution plus a fix-the-map link, identifying User-Agent/referrer, at most one request per second, and no heavy use. `server/geography.mjs` already carries `fixMapUrl` and prohibits public reference hosts as configured production backends; the current map credit does not itself prove every policy obligation.
- [TomTom copyrights](https://www.tomtom.com/legal/copyrights/) ties use/attribution to the relevant agreement. [Map Display copyright captions](https://docs.tomtom.com/map-display-api/documentation/tomtom-maps/v2/copyrights/copyrights) concern that service, not approval of our Routing-on-IGN integration.
- The browsing tool could not open the existing copyright URL. A separate unauthenticated curl GET confirmed `https://www.tomtom.com/copyright` redirects to `https://www.tomtom.com/en_gb/copyright` and returns HTTP404. The canonical legal copyright page is checked separately. This is a concrete broken external reference; an isolated follow-up corrects fresh metadata/legacy display compatibility without rewriting saved source evidence.

Inference: the local captured-credit repair is distinct from approved production licensing. Confirm the applicable product/account policy, original source URL, supplemental links/attributions and tile rights before activation. Do not replace exact known source metadata or relax source validation solely from search snippets.
