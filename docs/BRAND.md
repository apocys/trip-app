# Miloroute — identity and interface guide

**Prepared:** 1 October 2026 · **Status:** working identity for the initial implementation. Miloroute and Milo require name, trademark, domain, and app-store screening before a commercial launch. A preliminary web search is not clearance. No domain purchase or registration is implied.

## 1. The character of the product

> A journey that fits your pace, your budget, and the people travelling with you.

Miloroute should feel like an experienced travelling companion: thoughtful, calm, warm, and direct. It helps adults make practical decisions about money, time, and comfortable stops. The personality comes from useful explanations, a welcoming mascot, and considered visual details.

Use friendly sentences without baby talk, excessive enthusiasm, pressure, or jokes about fatigue, inaccessible amenities, money problems, or being stranded. Explain what the app knows and what still needs checking. The word “recommended” always needs an understandable reason.

The visual system, bird, wordmark, landscape illustrations, and sounds must belong to this product. The desired familiarity is easy-to-understand navigation and trip planning. Do not reproduce Waze's mascot, assets, sounds, styling, or proprietary interaction artwork.

## 2. Names and marks

- **Miloroute:** provisional product name, written with an initial capital. Use the same spelling in English and French.
- **Milo:** a small travelling bird, written with an initial capital. Milo is a companion and visual guide; it does not pretend to have personally phoned a hotel or verified an unavailable fact.
- **Wordmark:** simple, legible text paired with the route mark. Keep a comfortable gap between mark and wordmark and sufficient contrast when they form a navigation link.
- **Route mark:** the original code-drawn [mark.svg](../public/assets/mark.svg), showing an off-white curved route and saffron/terracotta endpoints on a deep green rounded square.

Use the route mark for app icons, favicons, small headers, and locations where Milo's full illustration would become too detailed. Do not put a detailed mascot into a tiny badge and expect its expression to remain legible.

## 3. Palette

| Role | Color | Usage |
| --- | --- | --- |
| Cream / paper | `#f7f6f0` | Main canvas; warm, spacious planning surfaces. |
| Surface | `#fffefa` | Cards, inputs, and dialogs. |
| Evergreen | `#25483c` | Primary actions, selected states, route mark, and strong navigation accents. |
| Ink | `#22392f` | Body text, important values, and headings. |
| Muted ink | `#667269` | Secondary text on tested light surfaces. |
| Soft green | `#edf0e5` | Calm section backgrounds and selected-card support. |
| Moss | `#6f9476` | Landscape illustration and supporting fills; pair with readable text. |
| Terracotta | `#bd754f` | Decorative accents, route endpoints, illustrations, and selected emphasis with readable labels. |
| Saffron | `#efbf62` | Milo-inspired warmth, illustration, small highlights, and backgrounds with dark text. |
| Hairline | `#e2e4d9` | Nonessential separators and subtle card outlines. |
| Deep warning | `#934337` | Warning/error text paired with a written status and appropriate surface. |

Do not assign green to every success, yellow to every unknown, or terracotta to every warning without a written status. Unknown information is a data state, not decoration.

### Contrast rules

Calculated sRGB contrast ratios for solid colors on cream:

| Foreground | Approximate ratio | Practical rule |
| --- | ---: | --- |
| Evergreen | 9.37:1 | Suitable for normal text on cream. |
| Ink | 11.45:1 | Preferred normal-text color. |
| Muted ink | 4.64:1 | Use only on tested surfaces at full opacity; avoid making it lighter. |
| Moss | 3.14:1 | Use as illustration/fill; use dark ink for normal labels. |
| Terracotta | 3.33:1 | Use as accent/fill; use dark ink for normal labels. |
| Saffron | 1.58:1 | Decorative/light background; use dark ink for labels. |

Ink on saffron is approximately **7.26:1**. Do not use cream text on saffron buttons. Avoid normal-size terracotta/moss text on cream. These measurements describe the listed color pairs, not a completed accessibility audit of every component. Opacity, gradients, photos, hover/focus states, and different backgrounds require fresh checks.

Target at least 4.5:1 for normal text and 3:1 for qualifying large text, as explained in the [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Check focus indicators and meaningful controls separately. Checked 1 October 2026.

## 4. Typography and composition

- Use **Georgia** for large editorial headings and selected prominent trip values. Its familiar serif gives the travel planner some warmth.
- Use a **system sans-serif stack** for controls, body copy, navigation, data tables, timestamps, and guidance. The implementation can use `"Avenir Next", Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`; named local fonts must have a working fallback. No external font download is necessary for this slice.
- Prefer readable body text around 16px on phones. Avoid treating source age, unknown fees, and contact evidence as tiny footnotes: they affect the decision.
- Use restrained line lengths and a clear hierarchy. A card should reveal fit, time, money, and confidence before fine detail.
- Use `Intl`-formatted numbers, currencies, and dates. Do not put a monetary symbol in a graphic or concatenate a translated number label.
- Allow French labels to wrap. Use flexible card heights and text controls; never clip a requirement or price uncertainty to protect a symmetrical layout.

Use generous cream space, rounded panels, a clear primary action, and restrained shadows. Desktop can combine planning and comparison columns; mobile should reveal one task at a time while keeping alternatives easy to reach. Show selected cards with a written label and structural emphasis, not color alone.

## 5. Milo asset

The current mascot asset is [milo.png](../public/assets/milo.png): an image generated with the built-in ImageGen tool, then saved as a transparent PNG. The file is **1214 × 1295**, with an alpha channel, verified from the saved file. It depicts a saffron-yellow bird with expressive eyes, two curved head feathers, dark wing tips, a small moss-green backpack, visible feet, and a welcoming wave. The illustration has a tactile 3D appearance.

![Milo, the travelling bird](../public/assets/milo.png)

Keep the full silhouette and clear margin. Use `object-fit: contain`; avoid cropping the feathers, waving wing, backpack, or feet. The transparent cutout works against cream and soft-green surfaces. Inspect any darker treatment before adopting it: edge appearance and contrast change with the background.

Milo should appear at welcome, search, useful empty states, saved-trip confirmation, and gentle recovery. In active driving, reduce it to a static unobtrusive element or omit it. The mascot must not compete with a turn, hazard, route restriction, or charging warning.

When nearby text conveys the same message, use an empty alternative text for a decorative mascot. When introducing the character, use “Milo, your travelling companion” / “Milo, votre compagnon de route.” Do not repeat the alternative text on every decorative instance.

### Recorded generation prompt

This is the creation prompt supplied for the mascot. It records design intent; image generation is not deterministic, so a repeat run may differ. New variants need visual review before replacing the established asset.

```text
Use case: logo-brand / stylized-concept. Asset type: original travel-planning app mascot, transparent PNG cutout. Create ONE original friendly small travelling bird named Milo for a new calm road-trip companion brand. Rounded compact body, cheerful expressive eyes, warm saffron yellow chest and cheeks, subtle muted moss-green small backpack, dark warm charcoal wing tips and tiny beak. Two curved feathers on its head give it a distinctive readable silhouette. Full body, three-quarter view, one wing gently waving in welcome, feet visible, centered with generous clear margin. Beautiful polished tactile clay-like 3D illustration, simple shapes with soft material and studio lighting, charming but sophisticated enough for adults. Must read clearly at a small UI size. No text, lettering, logo, border, props surrounding it, background, road, other characters or watermark. Actual transparent alpha background. An entirely original character; no resemblance to existing navigation app mascots.
```

The prompt asks for an original character. This is not a legal finding that all resemblance or intellectual-property risk has been eliminated. Retain the creation record and review commercial asset rights and brand clearance before launch.

### Asset inventory

| File | Purpose | Origin / verified state |
| --- | --- | --- |
| [milo.png](../public/assets/milo.png) | Mascot in welcome and search | Built-in ImageGen output; 1214 × 1295 PNG with alpha. |
| [mark.svg](../public/assets/mark.svg) | Small route identity | Original SVG drawn in code; 64 × 64 viewBox. |
| [icon-192.png](../public/assets/icon-192.png) | PWA icon | Derived from the route mark; saved file is 192 × 192. |
| [icon-512.png](../public/assets/icon-512.png) | PWA icon | Derived from the route mark; saved file is 512 × 512. |

Do not copy third-party navigation graphics, embed their screenshots as app artwork, or erase provider attribution. Any future map style must preserve the selected provider's required credits.

## 6. Voice in English and French

Use plain, helpful language. French interface copy uses **vous**, avoiding an unexpectedly intimate or childish tone. Localize meaning rather than translating word for word.

| Situation | English | French |
| --- | --- | --- |
| Main promise | A journey at your pace. | Un voyage à votre rythme. |
| Start planning | Where are we heading? | Quelle est votre destination ? |
| Recommendation, example only | A good balance: €9 less for 12 extra minutes. | Un bon équilibre : 9 € de moins pour 12 minutes de plus. |
| Reason | Two balanced driving days, with dinner nearby. | Deux journées de conduite équilibrées, avec un restaurant à proximité. |
| Alternative list | Other places worth considering | D'autres étapes à envisager |
| Missing room quote | Price and availability need checking. Call the property. | Le tarif et les disponibilités restent à vérifier. Appelez l'établissement. |
| Missing phone | Contact number unavailable. | Numéro de téléphone indisponible. |
| Reservation state | Calling does not confirm a reservation. | Un appel ne confirme pas une réservation. |
| User confirmation action | I have confirmed this reservation | J'ai confirmé cette réservation |
| Break action | Find a stop sooner | Trouver une étape plus proche |
| Charger status | Observed available 6 minutes ago. Availability may change. | Disponibilité observée il y a 6 minutes. Elle peut évoluer. |
| No feasible plan | No option fits all these limits. You can adjust them. | Aucune option ne respecte toutes ces limites. Vous pouvez les ajuster. |
| Sample-data banner | Sample trip estimates. Live prices and bookings are not connected. | Estimations d'exemple. Les tarifs et réservations en direct ne sont pas connectés. |
| Offline | Your saved itinerary is available. Current prices need a connection. | Votre itinéraire enregistré reste accessible. Une connexion est nécessaire pour actualiser les tarifs. |

Amounts, durations, timestamps, and reasons in these examples must come from actual calculation/evidence. Never hardcode an example saving into an unrelated route. Show “unknown” or “not connected” as a clear state rather than a reassuring substitute.

## 7. Personalized search, without theatrical claims

Search can have character while staying honest. Milo welcomes the traveller; the system explains the actual work. The first slice compares sample choices and should say so.

| Actual work | English example | French example |
| --- | --- | --- |
| Comparing sample itineraries | Comparing sample options for your trip. | Comparaison des options d'exemple pour votre trajet. |
| Applying driving-day limits | Looking for a stop within your daily driving limit. | Recherche d'une étape dans votre limite de conduite quotidienne. |
| Applying food preferences | Filtering stops for the food choices you selected. | Filtrage des étapes selon vos préférences alimentaires. |
| Evaluating EV compatibility | Checking charging that fits your vehicle. | Vérification des bornes compatibles avec votre véhicule. |
| Partial provider failure | Some charging information is unavailable. Other results are ready. | Certaines informations de recharge sont indisponibles. Les autres résultats sont prêts. |

Rules:

1. Show a **true indeterminate indicator** when the remaining work cannot be measured. Do not display a fake percentage or advance progress on a timer.
2. Do not add artificial delays to force a loading animation to be seen. Fast results should arrive immediately. Avoid a flashing dialog for work completed before the loading threshold.
3. Personalize using necessary request preferences, not inferred sensitive traits or a person's name without a reason. No claim that Milo checked something the system has not queried.
4. Associate status text with the active request. Cancel or supersede it when the request changes; stale results must not overwrite the new trip.
5. Make cancel available. Preserve completed results with their timestamp when that is useful; distinguish cancellation from provider failure.
6. Use a restrained optional breathing/orbit animation. Honor `prefers-reduced-motion` by removing nonessential movement. Do not require motion or sound to understand progress.
7. Use an accessible status/live region for meaningful status changes. Avoid repeated announcements for animation frames or each cosmetic dot. Keep keyboard focus and restore it appropriately when a dialog closes.
8. State partial results, no feasible results, offline, and errors plainly. Do not show a smiling success state over an unresolved essential constraint.

The [W3C status-message guidance](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) and [animation guidance](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) support accessible announcements and reduced nonessential motion. Checked 1 October 2026.

## 8. Sound and driving personality, later

Keep search silent by default. Future navigation should use concise, timely spoken instructions with user volume/mute control and correct audio focus. A subtle original confirmation sound may support a deliberate completed action, but it must not resemble an urgent road warning or another application's recognizable sound.

Milo's editorial personality should recede during driving. No animated celebrations, gamified savings prompts, distracting jokes, or booking upsells while following a route. Use simple route/next-stop information, a clearly explained reroute, and safe platform-specific interaction patterns.

## 9. Identity verification checklist

- The mascot, mark, wordmark, and UI use the same palette and tone.
- Small icons use the route mark; Milo remains recognizable at its actual rendered sizes.
- Cards visibly distinguish recommended, selected, demo, unknown, stale, and confirmed states.
- Normal text does not rely on terracotta, moss, or saffron on cream.
- English and French copy fit without clipping meaningful information.
- Search progress describes real work, has no artificial wait/fake percent, and respects reduced motion.
- Keyboard and screen-reader users can plan, compare, inspect contacts, and cancel search.
- No invented price, rating, telephone number, booking confirmation, or provider freshness appears as a verified fact.
- Trademark/domain/app-store clearance and commercial asset review are completed before commercial branding claims.

This guide sets the target identity. It does not replace an audit of the saved assets, rendered screens, responsive states, or future native guidance.
