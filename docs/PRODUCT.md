# Miloroute — product and delivery specification

**Current status, 3 October 2026:** the user approved the whole-project review and resumed implementation. The [capability matrix](CAPABILITIES.md) owns present delivery/evidence boundaries; this specification describes the full target product. No production service has been deployed.

Implemented automatic retained-source choice: Find trip options explores hotel offer combinations and optional 0–2 liquid-fuel stops, both orders and every supported gap, up to 24 whole candidates. It shows up to three review cards after one private global assessment. Unknown costs remain explicit and Apply remains deliberate. This is a finite retained-source search, not proof of the lowest payable journey across all suppliers. [Contract](AUTOMATIC-TRIPS.md).

> Current navigation decision (1 October 2026): Miloroute plans trips, costs and stops, then delegates driving to Google Maps/Waze with Apple/Organic Maps alternatives. Basic Organic Maps support is per-leg installed-app links. Embedded navigation parity and an Organic Maps engine fork are outside the revised scope; optional road replay is visibly simulated. See [NAVIGATION-REUSE.md](NAVIGATION-REUSE.md).


**Version:** 0.1 · **Prepared:** 1 October 2026 · **Status:** product specification, with an initial implementation in this repository. See [CAPABILITIES.md](CAPABILITIES.md) for current delivery and [ARCHITECTURE.md](ARCHITECTURE.md) for implementation boundaries and [BLINDSPOTS.md](BLINDSPOTS.md) for release risks.

**Miloroute** is a provisional working name. **Milo**, a small travelling bird, is the provisional mascot. Neither name has undergone trademark, domain, or app-store clearance. **France-first** is a proposed launch boundary, based on useful public fuel data and a manageable geographic scope; it is not a confirmed user requirement.

## 1. The promise

> A journey that fits your pace, your budget, and the people travelling with you.

Miloroute plans the whole journey: roads, tolls, energy, motorway stops, meals, and overnight stays. It presents several feasible alternatives, recommends one, explains the tradeoffs, and keeps the traveller in control.

The [experience roadmap](EXPERIENCE-ROADMAP.md) covers a guided Easy journey and complete recommendations. Easy/Customize, explicit local profiles, timed food discovery across up to six dated road-meal windows and bounded hotel/fuel/one-or-two-session EV drafts are implemented with controlled source acceptance. Optional exact-identity Google details remains disabled pending account/rights/device acceptance. Automatic booking, authentic full-trip cash, verified restaurant hours/access/suitability and recommendation quality remain open. See [current scope and evidence](CAPABILITIES.md).

The defining experience is an itinerary built around the traveller's preferred pace. Driving guidance is delegated to the chosen map app. Miloroute preserves the ordered itinerary and provides its own planning, stop selection and explicit trip sharing. The platform has its own visual identity rather than copying Waze's artwork, sounds, map styling, or proprietary assets.

The product hypothesis is that higher energy costs make complete trip economics more valuable. This document does not assume current price increases or claim demonstrated market demand. Validate willingness to use, trust, and pay through real journeys.

## 2. Requirements adopted from the brief

| Requirement | Product commitment |
| --- | --- |
| Optimize trip cost against trip time | Present feasible cost/time alternatives and let the traveller set extra-time limits, deadlines, and budgets. |
| Fuel, tolls, EV charging | Use the traveller's vehicle, compatible energy, applicable tariffs, and observed data freshness. Include detours and energy purchases. |
| Long trips split into parts | Make overnight stops and balanced driving days central to planning. |
| Stay cost, quality, and detour | Compare complete itineraries, not nightly room rates in isolation. |
| More than one option | Aim for three genuinely different itinerary choices and multiple stop alternatives whenever feasible. Never invent inventory to meet a count. |
| Our recommendation | Recommend with a short evidence-based explanation and visible tradeoffs. |
| Phone reservation fallback | Display a sourced business phone when verified booking or amenity information is unavailable, if a reliable number exists. Do not invent a number. |
| Aires d'autoroute | Treat motorway service and rest areas as first-class stops with direction of access, amenities, food preferences, fuel, charging, and relevant ratings. |
| Web and mobile | Responsive web/PWA and native planning containers with explicit GPS, sharing and local alerts; sign and validate on supported physical phones. |
| Distinct identity | Miloroute/Milo, a warm visual system, consistent tone, and truthful personalized search progress. |
| Real driving experience | Hand the ordered journey to Google Maps/Waze; offer Apple Maps and basic installed Organic Maps per-leg actions. Validate actual receiving-app launch and return on physical phones. |

The [market positioning note](MARKET.md) records existing competitor overlap and the differentiation hypotheses to validate.

## 3. Who we serve first

The initial user is a private-car traveller making a long trip with zero, one, or two overnight stays. Include both combustion and battery-electric vehicles. Start with a small set of supported routes and publish the supported geography. Plug-in hybrids, motorcycles, campervans, towing, professional fleets, and commercial driver regulations need separate models and are later scope unless explicitly supported.

Representative journeys:

- A family wants two manageable driving days, clean toilets, a playground, a quiet hotel, and a predictable total budget.
- An EV traveller wants dependable compatible charging, a comfortable meal stop, and a stay with usable overnight charging.
- A price-sensitive driver accepts an extra twenty minutes when the combined fuel and toll saving is worthwhile.
- A traveller changes plans and wants several reachable stays tonight, with a phone number when online booking cannot be confirmed.
- A passenger plans and adjusts the journey on the web, then hands it to the driver's mobile app.

The planner should be useful without creating an account. An account later enables sync, saved vehicles, receipts, and sharing. Manual location entry must remain available.

## 4. The main journey

### 4.1 Plan

Ask for the minimum needed to form an itinerary:

1. Origin, destination, and departure date/time.
2. Travellers: adults, children's ages where required for room availability, room count, pets, and accessibility must-haves.
3. Vehicle and available fuel/battery. Offer a clearly labelled generic estimate when an exact vehicle is unavailable.
4. Preferred driving day, maximum continuous-driving window, overnight budget, and desired arrival deadline.
5. Pace: economical, balanced, or experience-oriented. Add preferences progressively.

Clarify whether a daily driving limit counts only driving, and separately show elapsed day length including breaks. A second driver does not silently extend the day. The traveller chooses their own comfort constraints; Miloroute does not diagnose fatigue or certify fitness to drive.

Optional controls include no night driving, toll preference, maximum detour, charging memberships, minimum arrival reserve, lunch window, cuisines, vegetarian/vegan choices, halal requirements, allergens to confirm, preferred hotel style, breakfast, quietness, and maximum walking distance between amenities.

### 4.2 Compare complete itineraries

Show three choices when the candidate set allows it:

| Choice | Purpose | What must remain visible |
| --- | --- | --- |
| Lowest estimated cost | Minimize money within all hard constraints | Extra time, total price interval, comfort compromises, incomplete costs. |
| Miloroute recommendation | A good fit for the chosen pace and needs | Why this option fits, alternatives, uncertainty, and changes from the baseline. |
| Experience | Better stop quality or activities within accepted limits | Price/time premium and evidence for the better experience. |

These are selection lenses, not promises that exactly three solutions always exist. The cheapest option can also be the best fit. Deduplicate effectively identical itineraries. If only one feasible itinerary exists, explain the constraint responsible. If none exists, present explicit possible relaxations; never quietly ignore a must-have.

Every card includes total distance, total driving time, elapsed arrival time, nights, estimated cost breakdown, estimated terminal fuel/battery, stop summaries, data confidence, and a plain recommendation reason. Savings use a named comparison route calculated with the same date, party, vehicle, reserves, and constraints.

### 4.3 Explore and choose stops

The itinerary is a timeline of driving legs, breaks, meals, energy stops, and stays. The implemented primary timetable includes declared energy service separately from rest; an optional or ambiguous purchase duration leaves subsequent clocks unknown. The joint assessment uses transaction durations once and independently checks rest, driving and entered windows. Selecting a stop opens a ranked list, a map, and a detail view. Selecting another stay recalculates both the preceding day and the next day.

Each lodging window should normally offer three to five feasible candidates, subject to actual supply and source quotas. Include filters, sorting, an explanation of the best fit, and an option to inspect alternatives in another stopping area. Avoid presenting five rooms from the same property as five different places.

### 4.4 Confirm

Before a booking handoff, refresh date/occupancy-specific availability, full payable cost, applicable cancellation terms, check-in window, and essential amenities. The reservation happens with the provider unless Miloroute has an approved booking integration.

An external click, a telephone call, or a displayed listing never proves a reservation. Offer “I have confirmed this reservation” with date, party/room details, reference if the traveller wants to store it, agreed price, check-in instructions, and cancellation deadline. Keep sensitive documents out of the first release.

### 4.5 Travel and adapt

The mobile planner supports the journey before departure and during pauses; the chosen map app owns driving guidance. The planner retains the route, next stop, estimated timing and any verified energy fallback. “Stop sooner” searches within the remaining comfortable driving window. It may suggest a different stay but must show the effect on an existing reservation.

Booked stays and explicit stops become locks. Rerouting preserves them, or presents the conflict and asks the traveller to resolve it while parked. Never automatically book, cancel, pay, or discard a confirmed reservation. An estimate becoming infeasible is a visible state, not a reason to quietly remove a commitment.

## 5. Overnight stays as the core experience

### 5.1 Candidate discovery

Find stopping areas reachable within the traveller's driving window along several road alternatives. Search properties for the real night, party, children's ages, room arrangement, and applicable accessibility/pet requirements. Route to the actual parking/access entrance and back to the corridor, not just the town centroid.

The halfway point is only a seed. A stronger candidate might produce balanced days, reliable evening food, useful overnight charging, a simpler check-in, and a smaller complete-trip cost.

### 5.2 Property card

Each stay card should include:

- Name, property type, photograph with rights/attribution, location, and route access.
- Price for the complete party and stay, currency, taxes/fees, parking, selected meals, pet charges, and unknown extras.
- Availability status, quote time, and date/occupancy scope.
- Arrival time, driving distribution by day, added detour time/distance/energy/tolls, and next-day departure assumptions.
- Check-in/out window and late-arrival process; opening hours alone do not prove check-in is possible.
- Rating source, scale, review count, recency, and useful aspects such as noise, cleanliness, parking, and family suitability.
- Confirmed/unknown status for each must-have; do not equate a marketing label with accessible-room availability.
- Food nearby and its own expected opening window.
- Booking handoff, verified official contact, and alternative options.

“Quiet” and “good quality” are evidence-based preferences, not guarantees. A small set of old reviews must not outrank strong fresh evidence without explaining why.

### 5.3 Phone fallback

Use the following information ladder:

1. Supported booking offer: real date/party availability and current offer, with handoff.
2. Reliable property listing but incomplete live offer: show “Call to check availability and price,” sourced business phone, official website, and unknown fields.
3. Property known but phone unverified/missing: show “Contact details unavailable,” provide an official site only if sourced, and keep alternative candidates available.

A phone must be supplied by the property's official site/operator, an authorized place-data source, or a verified business contribution. Store source and last checked time. “Sourced from the official site” is more precise than claiming Miloroute personally called it. Normalize international formatting, retain the display format, and enable `tel:` only when the record is valid. A demo must not expose an invented callable number.

Provide a call checklist personalized to the journey: the night, traveller/room count, total price including taxes and parking, late arrival, children/pets, accessibility, cancellation, and charging details. Do not automatically place the call. After a call, let the traveller record confirmed information with a timestamp and edit it later.

If price is unknown, exclude it from “cheapest confirmed price.” It may appear as a useful contact alternative with an incomplete total. A directory entry is not a confirmed room.

### 5.4 Hotel charging

Model overnight energy using usable charging hours, connector, vehicle AC capability, site power limits, booking/access rules, price, and whether parking/charger occupancy is reservable. Confirm overnight access separately from charger existence. Provide a morning fallback; do not assume every hotel charger delivers a full battery. Prevent double-counting charging electricity when included in the room or parking package.

## 6. Aires d'autoroute and roadside breaks

Distinguish a **service area**, a **rest area**, and an **off-motorway stop**. They do not have the same commercial services or access. A nearby point across the motorway may be unreachable from the current direction.

### 6.1 What to compare

| Dimension | Information and handling |
| --- | --- |
| Access | Road identifier, carriageway/direction, actual entrance, lawful exit/rejoin route, detour time/cost, vehicle restrictions. |
| Food | Cuisine, sit-down/quick takeaway, dietary options, menu/price evidence, individual outlet hours, and expected arrival window. |
| Dietary requirements | Separate “vegan item listed,” “vegetarian options,” and “halal confirmed by operator.” Show source/date. Allergens and cross-contact must be confirmed with the outlet; a generic tag is insufficient. |
| Fuel | Available grade, observed price, timestamp, stock/shortage if sourced, payment access, and station opening hours. |
| EV | Compatible connector, site and stall identifiers, operational status, observed availability, power, applicable tariff/payment method, accessibility, backup. |
| Comfort | Toilets, cleanliness evidence, baby changing, playground, picnic/shade, water, pet exercise, quiet rest space, accessibility features. |
| Parking | Vehicle suitability, accessible bays, capacity/availability when known, walking distance, charges and time restrictions. |
| Ratings | Source, scale, review count, date, aspect-specific feedback, and report confidence. No fabricated score or “safe” certification. |
| Contact | Sourced operator/outlet/charger support contact with a clear purpose. A general service-area phone may not reach a restaurant or charging operator. |

### 6.2 The stop recommendation

Show “Best next break” plus other feasible choices: one earlier, one around the preferred break window, and one later if still within the limit. Explain reasons such as compatible charging, a listed vegan menu, and toilets in the same site.

Combine activities realistically. Charging and lunch can overlap if parking and walking arrangements allow it; a sequential fuel queue and meal cannot automatically become one duration. Treat waiting time as uncertain unless there is reliable evidence.

Offer “I need a break now” even when the next cheap station is farther away. Price savings must not override the selected break limit, energy reserve, or an inaccessible route. Do not promise that an unlit/unmonitored rest area is safe for overnight accommodation or legal for camping.

The [ASFA directory](https://www.autoroutes.fr/fr/aires-de-service.htm) is an example of service-area information to investigate. A public-facing directory does not grant an API, redistribution rights, or real-time coverage; obtain a permitted source rather than scraping it by assumption. Checked 1 October 2026.

## 7. Vehicle, fuel, tolls, and charging

### 7.1 Shared inputs

Vehicle model or manually entered consumption, propulsion, capacity, starting energy, road/toll class, charging connector/power limits where applicable, and arrival reserve. Future support must separately validate height, weight, trailer, low-emission-zone eligibility, rental conditions, and special road restrictions.

Energy use depends on distance, road speeds, grade, load, weather, HVAC, and driving style. Use a calibrated simple estimate first and display assumptions. Allow the traveller to correct real-world consumption. Never request manufacturer account credentials directly to obtain state of charge.

### 7.2 Fuel

Recommend stations by net benefit after detour, toll changes, and consumption. Match fuel grade; do not assume a cheaper substitute is suitable. Support purchase quantities subject to tank capacity and reserve. Eventually compare buying a small amount now with buying more later. Include initial and terminal fuel so one option does not appear cheaper by emptying the tank.

The [implemented fuel proposal flow](FUEL-JOURNEYS.md) prepares up to three complete alternatives from deliberately selected reported stations, retaining existing stops, stays, purchases, timing and budget until Apply. A single new refill can receive the exact minimum quantity for a common terminal target under declared constant consumption and per-leg rounding; this mode requires equal terminal-inventory comparison and no existing purchase offers. Explicit quantities preserve finite alternatives. Multiple automatic refills, automatic fuel/overnight combination selection, complete corridor coverage and a payable whole-trip optimum remain subsequent work.

France's official [fuel open-data feed](https://www.prix-carburants.gouv.fr/rubrique/opendata/) is a candidate input. It offers an instantaneous feed described as under ten minutes old, including a separate feed with shortages. This describes feed refresh, not a promise that every individual station price was recently observed. Preserve both ingestion time and the station's price timestamp. Checked 1 October 2026.

### 7.3 Tolls

Compare selective motorway use as well as broad toll preferences. Price depends on route, vehicle, payment method, time, and sometimes existing passes. Deduplicate a single toll fare spanning several route sections. Include vignettes, ferries, bridges, parking, and free-flow tolls when relevant and supported; do not claim broad coverage without testing. A missing toll is unknown, not zero.

[HERE Routing's toll documentation](https://docs.here.com/routing/docs/routing-v8-tolls-for-route) describes toll fares and relevant factors, best-effort estimates, and a separate transaction for toll information. Provider choice and class accuracy remain validation tasks. Checked 1 October 2026.

### 7.4 EV

Calculate reachable chargers, consumption intervals, conservative reserve, charging curve, losses, compatible payment, session/energy/time/idle/parking fees, and usable operating hours. A 300 kW sign is not the vehicle's sustained charging speed. Account for power sharing and cold batteries in later model calibration.

Charging-card membership is a pricing input; do not store the card secret or authorize a session in the first release. Distinguish an already-paid subscription's marginal trip cost from the cost of buying a new subscription. Include direct/ad-hoc options when supported.

[TomTom's availability API](https://docs.tomtom.com/ev-charging-stations-availability-api/documentation/ev-charging-stations-availability-api/ev-charging-stations-availability) describes station availability updates typically within minutes. That is an observation now, not a guaranteed stall at future arrival. It is not a complete personal tariff service. France's [national IRVE dataset](https://transport.data.gouv.fr/datasets/beta-bases-nationales-des-points-de-recharge-pour-vehicules-electriques-en-france-irve) includes static and dynamic data resources; audit actual operator coverage before relying on it. Checked 1 October 2026.

## 8. Optimization and honest money

### 8.1 Hard constraints first

Reject or mark unverified candidates against dates, room occupancy, mandatory accessibility/pet needs, check-in windows, legal road access, continuous/daily driving limits, energy reserve, arrival deadlines, and an explicit hard budget. Unknown must-haves do not count as satisfied. Let the user explicitly accept an unverified candidate to contact it; that does not turn it into confirmed feasibility.

The [implemented hard cash budget](TRIP-BUDGET.md) now rejects evaluated candidates whose known costs exceed the user ceiling. Precise whole-trip candidates with incomplete billing stay budget unverified; matching the cap is not enough to satisfy this must-have. Bounded complete fuel proposals and sourced overnight proposals now advance candidate generation. Automatic joint station/overnight combination selection and the complete payable bill remain subsequent work.

### 8.2 Compare the feasible frontier

Compute nondominated options on cost, total elapsed time, driving distribution, experience fit, and reliability. A plan dominated by another on all relevant dimensions need not clutter the default comparison, but keep user-selected/locked stops visible.

Minimize cost within the traveller's allowed extra time; do not apply a hidden monetary value to their time. Offer an optional value-of-time control later. The recommended plan uses declared preferences, small-detour limits, useful stop combinations, balanced days, and data confidence. Record the reason for every ranking, including why an attractive candidate failed a must-have.

Use robust estimates: low/base/high energy, time, and unconfirmed-price scenarios. Incomplete priced plans should not become cheap just because a fee is missing. Experience scoring must explain its components and avoid a spurious precise universal quality score.

### 8.3 Two money views

- **Cash during the trip:** tolls, energy bought, lodging, selected meals, parking, and other immediate payments.
- **Estimated trip consumption cost:** energy consumed, including energy already in the vehicle, plus other trip costs. Use a disclosed valuation for initial energy and an explicit treatment of terminal energy.

Compare plans with the same reserve or an explicit terminal-energy adjustment. Keep the two views separate to avoid charging for both energy consumed and the same energy purchased. Optional meals belong in a separate subtotal unless consistently selected for every plan.

Store monetary values in currency-specific minor units and energy tariff precision separately. Fuel unit prices may require more precision than a payable euro cent. Apply supplier rounding rules at the correct charge/session boundary; round the display after calculating. Never add amounts from different currencies without a timestamped exchange rate. Unknown values use an explicit state, never a numeric zero.

The app can calculate a published tariff to the cent. It cannot promise future traffic, energy use, queues, room inventory, or missing fees to the cent. Show an estimated interval where warranted, source timestamps, and the coverage of the estimate. Refresh before actions.

## 9. Identity, personality, and interaction

Miloroute should feel like a thoughtful travelling companion: calm, warm, capable, and practical. Milo is an original small travelling bird with a moss-green backpack and two distinctive crest feathers. The first implementation includes a transparent generated PNG mascot and an original vector route mark. See [BRAND.md](BRAND.md) for the actual assets, generation prompt, palette, tone and clearance requirements.

Proposed visual system:

- Warm off-white background, deep ink text, evergreen navigation accents, and terracotta highlights for meaningful choices.
- Clear type hierarchy, spacious itinerary cards, legible map overlays, rounded controls, and restrained shadows.
- Time, money, and uncertainty readable at a glance; status must use text/icons as well as color.
- Responsive split view on desktop and focused timeline/card view on mobile.
- Milo appears at onboarding, search, helpful empty states, saved-trip acknowledgements, and offline recovery. It never distracts during driving or trivializes a serious issue.
- English and French are planned first languages. Store structured amounts/dates independently from translated copy and support long translated labels.

### Truthful personalized search

Use the actual request to personalize progress: “Finding a comfortable stop before your four-hour limit,” “Checking charging that fits your car,” or “Looking for places with the food choices you selected.” Keep the text neutral about missing results.

Each progress stage must reflect work being performed. No fabricated percentage, artificial delay, fake “live” status, invented result count, or claim that Milo checked an amenity when a provider has not supplied it. In the fixture demo, explicitly say it is comparing sample options. Provide cancellation and distinguish no results, partial results, provider timeout, and offline states. Honor reduced motion; announce concise status changes through an accessible live region without repeating every animation frame.

## 10. Navigation, social, and later capabilities

Web and native planning surfaces hand driving to established map applications. Their road previews support planning; simulated replay remains labelled. The [native map SDK roadmap](NATIVE-MAP-ROADMAP.md) evaluates Google Maps/Yandex on Android and MapKit on iOS for planning maps. Embedded turn-by-turn navigation would require a separate product decision, licensing and field acceptance; it is not a prerequisite for the selected external-navigation release.

Later social features include expiring ETA sharing, passenger co-planning, and structured incident/amenity reports. A recipient must not gain access to a traveller's full history. Give sharing a clear end and revoke control. Community reporting requires moderation, duplicate consolidation, expiry, appeals, and anti-abuse limits. Do not rely on a community cold start for essential navigation or charging reliability.

Nice-to-have later modules include return-trip planning, speed/cost previews within legal limits, commute refill timing, receipts and cost splitting, charging-subscription analysis, destination charging, fleet reimbursement, PHEV optimization, road-trip activities, and verified operator contributions. They must not delay the initial trustworthy planner.

## 11. Information integrity

Every consequential field needs a source, observed time when available, fetched time, scope, and a status: confirmed by source, confirmed by traveller, estimated, stale, unavailable, or unknown. “Live” is only appropriate for a working live connector; fixture data is always demo data.

Ratings retain source and scale. Do not average a 5-star scale with a 10-point scale without an explicitly described normalization, and do not treat provider hotel class as review sentiment. Community corrections may flag conflicts; they must not silently overwrite official tariffs or produce a new verified fact.

If source A reports an open site and source B reports a closed outlet, preserve the distinct scopes and surface the uncertainty. If two sources disagree about a phone, hide the ambiguous call action until reconciled or label the selected official source and conflict. Telephone contact does not replace legal routing, basic reserve feasibility, or confirmation of essential accessibility.

Booking.com documents [partner access prerequisites](https://developers.booking.com/demand/docs/getting-started/prerequisites), [redirect versus approved embedded booking](https://developers.booking.com/demand/docs/accommodations/accommodation-tutorial), and [price/extra-charge structures](https://developers.booking.com/demand/docs/accommodations/prices-accommodations). These are integration candidates, not existing contracts or guaranteed access for Miloroute. Checked 1 October 2026.

## 12. Privacy and safe use

Default to guest planning, minimal stored location, and local preferences in the first slice. Ask for device location only when useful; do not collect background history for planning. An OS permission is not a blanket permission for advertising or partner sharing. The [CNIL's guidance on mobile geolocation](https://www.cnil.fr/fr/geolocalisation-applications-mobiles-quelles-regles) supports purpose-specific handling, minimization, and limited retention. Obtain a product-specific privacy review before a public live-data launch. Checked 1 October 2026.

Use planning controls while parked. Car-screen interfaces must fit platform templates and driver-distraction requirements. Prompted break planning is a comfort feature, not emergency assistance. Make emergency contacts and legal/vehicle restrictions market-specific and verified before inclusion.

Business phone links are deliberate user actions. Booking handoffs show the destination partner and relevant disclosure. Do not place calls, send messages, start charging, or submit bookings autonomously.

## 13. Delivery scope

| Stage | Outcome | Explicit limits |
| --- | --- | --- |
| S0: initial repository implementation | Responsive planner, original identity/Milo, sample itinerary comparison, sample stays and aires, honest loading/data states, and a testable initial ranking model. | Fixture/scenario data, supported sample corridors, no real road router, no claimed live inventory, no embedded booking, no native guidance. Exact completed features belong in the repository README after verification. |
| S1: sourced planner pilot | One selected geographic corridor set, real route geometry/time, applicable fuel/toll data, verified contact directory, and data provenance. | Launch only published covered features; unknown provider coverage remains visible. |
| S2: stay and service-area pilot | Date/party-specific offers via an approved partner or verified call workflow; permitted aires data; confirmed amenity states; booked-stop locks. | Contact-only discovery must remain distinct from available/bookable inventory. |
| S3: EV reliability pilot | Tariff wallet, conservative energy/charging model, covered live station observations, and reachable backups. | Publish vehicle, operator, tariff, and geography support. No arrival-time guarantee. |
| S4: native planning release | Signed iOS/Android containers, device GPS/sharing/local alerts and ordered external navigation launch/return. Evaluate native planning-map SDKs through the separate roadmap. | Requires reachable trusted HTTPS, signing, device/platform/privacy acceptance and provider display rights. A map SDK alone does not implement navigation. |
| S5: broader platform | Community, sharing, return trips, advanced subscriptions, additional countries/vehicle types. | Each extension needs its own coverage, moderation, and economics assessment. |

S1–S3 may share engineering work but each has an independent trust gate. The first implementation is a coherent foundation, not a declaration that the full specification is implemented.

## 14. Acceptance criteria and key scenarios

| Scenario | Required behavior |
| --- | --- |
| Three feasible alternatives | Show distinct options, a recommendation, exact explanation inputs, and consistent totals. |
| Only one feasible option | Explain limited supply or constraints rather than inventing alternatives. |
| No feasible itinerary | Name binding constraints; propose explicit relaxations for the traveller to choose. |
| Incomplete stay price | Show unknown cost, a sourced call action if available, and exclude from confirmed cheapest ranking. |
| Missing/untrusted phone | Disable/hide the call action; retain verified website/other candidates. |
| Call made but no confirmation | Reservation remains unconfirmed until the traveller records confirmation. |
| Motorway opposite direction | Reject direct access unless a valid legal detour exists and is included. |
| Vegan/halal/allergy preference | Show field-specific evidence/unknown state; no unverified safety assurance. |
| Accessibility/pet must-have unknown | Do not claim the candidate satisfies it; offer contact verification separately. |
| Unknown toll/tariff | Show incomplete estimate; never convert to zero or silently win cheapest ranking. |
| Charging availability becomes stale | Label age, refresh where supported, and provide reserve-compatible fallback. |
| Lower initial battery or cold-weather estimate | Recompute feasibility and arrival reserve; do not keep an unreachable charger. |
| Booked stop conflicts with arrival | Preserve the lock and show actions/contact/cancellation consequences. |
| Overnight charging unavailable | Recompute next day's first energy stop and prevent an assumed full battery. |
| Meals and charging overlap | Count only realistic overlapping time and prevent duplicate charges. |
| Search cancelled or superseded | Stop/ignore stale results; retain last complete results with their timestamp. |
| Offline or partial provider failure | Preserve useful saved itinerary and show the missing capabilities. |
| Reduced motion / keyboard / screen reader | All planning and comparison controls remain usable, with announced status and logical focus. |
| Same plan with unknown instead of zero price | Incomplete cost does not become cheaper; a confirmed free offer can still show zero. |
| Sponsored candidate | Label sponsorship; the organic recommendation is unaffected by commission. |

## 15. Business model and success measures

Test three monetization paths: accommodation affiliate handoff where contracted, premium saved/advanced trip planning, and a later business/fleet offering. Avoid intrusive ads during driving. Sponsored suggestions must be clearly labelled and cannot override hard constraints or silently influence organic recommendation order. Display commission disclosures where required.

Long-trip planning has lower frequency than commuting. Measure use on the next eligible journey rather than judging the product only by daily activity. Do not assume seasonal acquisition will pay for year-round mapping and support costs.

Proposed pilot measures, to calibrate before setting launch thresholds:

- **Planning completion:** usable itinerary produced / valid planning requests; segment by unsupported corridor and failed constraint.
- **Decision value:** travellers who select a proposed stop or make a booking/contact handoff / completed plans.
- **Trust:** estimate deviation against volunteered receipts/sessions; missing-charge rate; stale critical-field rate; essential-amenity mismatch incidents.
- **Experience:** planning time, stop satisfaction, perceived driving-day balance, and recommendation explanation usefulness.
- **Repeat:** use on the next eligible long trip, with an explicit denominator from opt-in research.
- **Economics:** provider requests/cost per completed plan, affiliate conversion/credited revenue, support cost, and contribution margin.
- **Reliability:** route/energy infeasibility reports, charger fallback success, locked-stop conflicts, and time to correct wrong contacts.

Savings claims compare against a reproducible baseline at planning time. Receipts demonstrate actual spending, not the unobserved cost of an alternative journey. Report estimated and observed savings separately.

## 16. Choices still open

These do not block a fixture-based implementation, but they do block specific production promises:

1. Final brand/name clearance and domain.
2. Initial market, route corridors, traveller segment, and available operating budget.
3. Routing/maps/navigation provider with acceptable mixed-data, caching, attribution, offline, and pricing terms.
4. Accommodation partner approval versus a verified contact-first pilot.
5. Permitted service-area, menu, rating, and phone sources.
6. Supported EV models/operators/tariffs and minimum reserve methodology.
7. Native planning release after signing/device acceptance; separate planning-map SDK evaluation and platform entitlement eligibility.
8. Measured launch gates, support ownership, and business model validation.

The engineering plan in [ARCHITECTURE.md](ARCHITECTURE.md) turns these choices into provider trials and explicit release gates. The risks in [BLINDSPOTS.md](BLINDSPOTS.md) identify where a polished interface could otherwise make a promise the data cannot support.

## Declared trip expenses — implemented stage

[Trip expenses](TRIP-EXPENSES.md) supplies the missing additional-payment categories: whole-party/trip meals, parking and other payments, separate from energy, lodging, tolls and stop extras. Exact declarations participate before finite ranking; missing amounts retain uncertainty. A complete declared/source estimate can qualify against the cash budget, while a recommendation still needs the entered trip constraints and comparable energy inventory. Shared assumptions across prepared alternatives require review. Receipts, arrival prices, source fees/tariff timing, joint automatic station/night optimization and live/physical acceptance remain separate requirements.
