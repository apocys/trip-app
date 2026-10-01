# Official visual sources and public data follow-up

Checked **1 October 2026**. This register complements the factual directory; a photo or a brand mark is not evidence of room availability, a matching room category, a dietary guarantee, charger availability, a charging tariff, or the motorway access direction.

## Visual registry

[`public/data/visuals.json`](../public/data/visuals.json) contains the exact HTTPS image URL, original source page, credit, English/French alternative text, browser-measured intrinsic dimensions, and check date. The UI can display these remote references; the repository does not contain downloaded copies of provider photographs or marks. All ten curated URLs successfully loaded in Chromium during this research. Remote providers can subsequently remove or block them, so text/icon fallbacks must remain functional.

| Asset | Official source | Intended association |
| --- | --- | --- |
| Hôtel Le Clos garden photograph | [Property homepage](https://www.hotelleclos.com/) | `hotel-le-clos-beaune`, 416 × 251 |
| Les Négociants hotel/restaurant photograph | [Property homepage](https://www.hotel-les-negociants.com/en-fr/) | `hotel-les-negociants-valence`, 720 × 404 |
| Eurociel room photograph | [Property homepage](https://www.hotel-montpellier-eurociel.fr/) | `hotel-eurociel-montpellier`, 800 × 600; illustrative room, not a booking |
| Eurociel logo | [Property homepage](https://www.hotel-montpellier-eurociel.fr/) | Eurociel property only |
| IONITY gradient wordmark | [IONITY homepage](https://www.ionity.eu/) | Charging operator listed at Montélimar Ouest and Mornas Village |
| TotalEnergies corporate mark | [TotalEnergies homepage](https://totalenergies.com/) | Corporate identification; no automatic mapping to a legacy Total station |
| Autogrill mark | [Official Montélimar Ouest directory](https://www.autogrill.fr/aire-autoroute/aire/autogrill-aire-de-montelimar-ouest-a7) | Commercial operator at Montélimar Ouest and Beaune-Tailly |
| Starbucks outlet mark | [Official Montélimar Ouest directory](https://www.autogrill.fr/aire-autoroute/aire/autogrill-aire-de-montelimar-ouest-a7) | Food outlet independently listed in the factual directory |
| Bistrot outlet mark | [Official Montélimar Ouest directory](https://www.autogrill.fr/aire-autoroute/aire/autogrill-aire-de-montelimar-ouest-a7) | Food outlet independently listed in the factual directory |
| Shell Pecten SVG favicon | [Shell homepage](https://www.shell.com/) | Small Shell fuel identity icon at Montélimar Ouest; actual SVG, not a recreated logo |

Some operator-directory images use public image transformation URLs with a `url` parameter pointing to that directory's supplier CDN. These are exact URLs present in the official HTML, without access keys. Do not turn their implementation into a general-purpose image proxy or accept arbitrary URLs from visitors.

The restricted CSP host list for these images is `static.wixstatic.com`, `www.hotel-les-negociants.com`, `www.hotel-montpellier-eurociel.fr`, `cdn.prod.website-files.com`, `totalenergies.com`, `www.autogrill.fr`, and `www.shell.com`. Tile imagery additionally needs `data.geopf.fr`. Use `referrerpolicy="no-referrer"`, lazy loading for secondary photos, preserved aspect ratios, and a source link alongside provider content. Visitors should understand that displaying external imagery requests it from that provider; the service worker should not retain it offline by default.

### Missing sources

Hôtel La Résidence Narbonne returned HTTP 403; no image URL was guessed. Esso's official site also returned 403. Fastned's header logo is an inline SVG and its publicly referenced footer mark is an animated GIF, so a calm static logo was not copied from an unrelated source. Use the readable provider name and a clearly generic icon until an approved static asset is available. A favicon is suitable for a small identity icon, not a hero graphic.

### Rights and production use

Source verification and attribution are **not** a redistribution licence. `rightsStatus` records that these are official-site references and that permission for production app display has not been established. Their public accessibility does not prove that commercial hotlinking is permitted. This initial register is for review and integration preparation; before production publication, obtain supplier API/media agreements or property permission, record allowed display/cache rules, or replace an unlicensed image with a generic icon and source link. Do not modify a logo, imply endorsement, place it among alleged partners, or use it as Miloroute's own identity.

[IONITY's newsroom](https://www.ionity.eu/ionity/newsroom/) offers official logo downloads, and [Fastned's media library](https://www.fastnedcharging.com/hq/en/media-library) offers a logos category. Those press resources still need a check that their permitted purpose covers a commercial travel product. [Shell Brand Central](https://brandcentral.shell.com/en_us.html) explicitly offers an approvals process for third-party brand uses; its public image library is not a substitute for that process. Third-party logo aggregators and image search thumbnails were excluded.

## IGN map background

The [official WMTS guide](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/diffusion/wmts/), modified 31 August 2026, documents credential-free public `GetCapabilities` and `GetTile` methods at `https://data.geopf.fr/wmts`. The capabilities response was read on 1 October 2026 and identifies:

- Layer: `GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2` (Plan IGN).
- Style: `normal`; format: `image/png`.
- Advertised tile matrix set: **`PM_0_19`**, zoom matrices 0 through 19. Older examples still name `PM`; prefer current advertised capabilities.
- Tile template: `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM_0_19&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`.

The layer's [CSW metadata](https://data.geopf.fr/csw?REQUEST=GetRecordById&SERVICE=CSW&VERSION=2.0.2&OUTPUTSCHEMA=http://standards.iso.org/iso/19115/-3/mdb/2.0&elementSetName=full&ID=IGNF_PLAN-IGN) points to the [Etalab Open Licence](https://www.etalab.gouv.fr/wp-content/uploads/2018/11/open-licence.pdf). Preserve visible linked attribution such as **“Plan IGN · © IGN”**, along with source/check-date information. The check date is not the edition date of the cartography. [Layer metadata page](https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_PLAN-IGN). The official IGN mark is at `https://data.geopf.fr/annexes/ressources/logos/ign.gif` if required by the selected presentation.

[Official usage limits](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/limites-d-usage/), modified 7 August 2026, exempt WMTS and vector TMS from the listed per-IP limits. That does not justify bulk prefetching: request visible tiles, retain normal browser caching, cancel obsolete view work, and show a clear unavailable state. Address autocomplete has a separate 10 requests/second/IP limit; geocoding 50, route calculation 10. A basemap provides geography, not turn-by-turn guidance, traffic, international coverage guarantees, or toll pricing.

## EV availability: concrete public source now available

The newer [PAN beta national IRVE dataset](https://transport.data.gouv.fr/datasets/beta-bases-nationales-des-points-de-recharge-pour-vehicules-electriques-en-france-irve) provides both static and dynamic consolidated CSV resources under **Open Licence 2.0**. Its publication explains that static records update nightly and dynamic records refresh in real time subject to producer refresh delays and a brief cache. However, the dynamic consolidation is **not yet validated or deduplicated**, and the page reported a validation error on the check date. Full coverage and correctness must not be assumed.

Stable public resource redirects shown by the PAN:

- Static: `https://www.data.gouv.fr/api/1/datasets/r/4ca78c71-4ea4-475d-bd3a-d4aef88f7bf8`.
- Dynamic: `https://www.data.gouv.fr/api/1/datasets/r/89185b1f-f958-4c5b-9282-399a66ecee97`.

Both stable redirects returned HTTP 200 without credentials during verification. Their destinations were `https://proxy.transport.data.gouv.fr/resource/consolidation-transport-irve-statique` (about 121.6 MB) and `https://proxy.transport.data.gouv.fr/resource/consolidation-nationale-irve-dynamique` (about 9.0 MB). Only the first 1,000 bytes were sampled, not imported. The dynamic sample contained timestamps ranging from July to October 2026 even though the resource itself was freshly fetched; per-record freshness is essential. These public downloads require no account in the source documentation. They are resource-file ingestion inputs, not a low-latency query API to download in every visitor's browser. A server-side scheduled import should parse bounded CSV, validate coordinates and point identifiers, index locations, join dynamic records by exact IRVE point ID, preserve every producer timestamp, detect duplicate/conflicting states, and quarantine invalid rows. Only records with a recent valid timestamp may say “reported available”; older, missing, ambiguous, or mismatched records remain unknown. A status report does not reserve the charger or predict a queue on arrival. Never convert a website brand logo into evidence of live status.

Tariffs per payment method, subscription, roaming fees, charger reservation/payment, reliable support contact, cross-border data, and contractual service quality still need specific operator/roaming agreements. [Static schema](https://schema.data.gouv.fr/etalab/schema-irve-statique/), [dynamic schema](https://schema.data.gouv.fr/etalab/schema-irve-dynamique/).

Live hotel booking still needs a supplier agreement and occupancy/date-specific complete price and availability responses. Native car navigation still needs a chosen supported SDK plus platform-specific CarPlay/Android Auto, foreground/background permission, voice, and device verification. The available public French APIs can improve the working planner now, but they do not establish all those integrations.

## Factual directory follow-up

The current Hôtel Le Clos homepage now explicitly lists **pets not admitted** and **PMR access/adapted establishment**. The prior directory records these as unknown. This finding was sent to the implementation owner; change the underlying fact only with source/date evidence, and keep room-specific access suitability confirmation separate from a generic property access claim. The same page publishes breakfast and local-tax amounts, but neither constitutes a date-specific all-in room quotation.
