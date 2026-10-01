# Miloroute

**A good journey, at your pace.**

A road-trip companion built around better driving days, worthwhile breaks and a clear view of the whole trip cost. Overnight stays and motorway service areas are central to the experience. Travellers get several options, a recommendation, and a sourced phone number when online availability cannot be confirmed.

**Current release: a working responsive web/PWA foundation, with explicitly fictional itinerary estimates.** Real property contacts, motorway listings and officially reported fuel prices are kept separate. It is not ready to guide a real journey. Miloroute and Milo are provisional names pending clearance.

![Miloroute browser preview — illustrative journey estimates](docs/assets/preview.png)

## The full document

Start with the [product specification](docs/PRODUCT.md), then the [architecture and implementation plan](docs/ARCHITECTURE.md).

| Document | Contents |
| --- | --- |
| [Product specification](docs/PRODUCT.md) | Complete feature list, long-trip experience, overnight and aire selection, phone fallback, cost/time optimization, EV, navigation, social features, business model and acceptance criteria. |
| [Architecture](docs/ARCHITECTURE.md) | Web/native strategy, domain model, provider candidates, optimization algorithm, accounting, API boundaries, staged delivery and release gates. |
| [Market positioning](docs/MARKET.md) | Existing competitors, differentiation hypotheses and research pilot. |
| [44 blindspots](docs/BLINDSPOTS.md) | Prioritized risks, concrete mitigations and capability-specific launch checks. |
| [Brand and mascot](docs/BRAND.md) | Miloroute/Milo, palette, personality, bilingual tone, assets and generation prompt. |
| [Delivery and verification](docs/DELIVERY.md) | What works today, evidence, limitations and next implementation milestones. |
| [API contract](shared/README.md) | Actual endpoints, supported inputs, response fields, booking locks and provider behavior. |

## Run locally

Requires **Node.js 22 or later**. There are no package dependencies and no install step.

```sh
npm start
```

Open **http://127.0.0.1:4173** on the same computer. The server binds to loopback. `PORT` changes the port; `.env` files are not loaded automatically. A public or phone-accessible deployment needs an appropriately configured HTTPS host/reverse proxy. No hosting has been deployed by this repository build.

```sh
npm test
npm run lint
npm run build
# Stop the development server before starting the built copy on the same port.
node dist/server/index.mjs
```

The build copies the dependency-free application into `dist/`. It includes the server, browser shell, shared engine, directory and identity assets.

## Try the implemented experience

1. Compare the Paris → Barcelona or Paris → Nice **sample** corridor. Set dates, adults/children/rooms, driving limits, nightly budget and petrol/diesel/EV.
2. Compare up to three distinct feasible journeys. Inspect the cost breakdown and each driving day. The recommendation explains its sample cost, quality and daily driving tradeoff.
3. Open overnight alternatives and select another stay. Mark a stay fixed to preserve its venue, night and party. This is a planning lock, not a reservation; an incompatible request becomes visibly infeasible and the lock remains removable.
4. Browse real property contacts below the sample itinerary. Four hotels have sourced call buttons and official websites. Availability, room price, ratings and detours remain unconfirmed.
5. Open **Along the way** for four real motorway listings, operator sources, listed food/energy services, directions and three commercial phone numbers. Ratings, current food suitability, charger tariffs/availability and legal route access are unconfirmed. Missing contacts use the official website.
6. Check **officially reported fuel prices near Lyon**. The server queries the French government feed; it displays the fuel grade, three-decimal €/L price, station observation time, fetch time, old-price and reported-shortage warnings. These prices do not update the fictional itinerary cost model.
7. Save a named journey on this device. Reopening tries to recheck it; a saved sample snapshot is available if the network fails, with a warning. Delete or clear local drafts through **Your trips**.
8. Switch the interface between English and French. Install/add the shell to your home screen when your browser supports it. Milo's actual search state uses the destination and party size, with cancellation and reduced-motion support.

## What is deliberately still sample data

Route distance/time, road geometry, hotel offers, sample ratings, tolls, consumption assumptions, charging curves and candidate stop schedules are fictional fixtures. The engine compares bounded hotel sequences along a single preset corridor. It does not find a global real-world optimum, optimize real refill purchases or guarantee prices to the cent.

The preview uses consumed-energy costs, not cash paid at the pump. Meals and destination parking are excluded. EV session/idle fees stay unknown. Food preferences filter the break directory; route breaks can still lack a matching meal, which is disclosed beside the itinerary. Children's ages, real room inventory and child tariffs are not modeled.

No live hotel booking, live toll routing, EV tariff/availability feed, turn-by-turn guidance, 3D maps, voice, traffic, social sharing, accounts, payments, iOS/Android binary or car-screen integration is implemented. Their design and delivery gates are documented. The current PWA is for planning and saved sample drafts; it is not background navigation.

## Development and verification tooling

`npm test` uses Node's built-in test runner. `npm run lint` checks JavaScript syntax, JSON validity and a small source-hygiene rule set; it is not a full ESLint configuration. `npm run typecheck` checks JavaScript/JSDoc and the service worker using an **existing** TypeScript compiler and Node type definitions. It installs nothing:

```sh
# If tsc and Node types are already available to the project:
npm run typecheck

# Otherwise point to tooling already installed on your machine:
TYPECHECK_TSC=/absolute/path/to/typescript/lib/tsc.js \
TYPECHECK_TYPE_ROOTS=/absolute/path/to/node_modules/@types \
npm run typecheck
```

Optional browser integration checks use an existing Playwright installation and Chromium:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
QA_OUTPUT_DIR=work/qa \
node scripts/browser-check.mjs
```

That browser check starts an isolated server and uses a clearly named fuel **test fixture** for deterministic outage/freshness UI checks. Normal `npm start` uses the real government provider. No packages or browser binaries are installed by the script.

## Repository layout

```text
public/       Responsive application, EN/FR text, PWA shell, assets, sourced directory
shared/       Pure fixture planner, sample data, API contract
server/       Bounded HTTP API, static serving, official fuel-feed adapter
scripts/      Syntax/hygiene, type checking, build, optional browser integration
tests/       Planner, directory and server regression tests
docs/        Product, architecture, blindspots, identity and delivery evidence
```

Provider credentials belong on a future server integration, never in public files. No credentials are required for this sample planner. Source URLs and checked dates are stored with the directory; they establish published facts, not arrival-time guarantees. Before a public live pilot, secure provider/display rights, verify supported routes and essential amenities, add public-host abuse controls, and complete the applicable release gates.
