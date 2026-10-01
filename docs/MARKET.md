# Positioning and what to validate

Prepared 1 October 2026. This is a bounded official-source review, not an exhaustive competitor audit or proof of market demand.

## Existing overlap

| Product | Evidence of overlap | Implication |
| --- | --- | --- |
| Waze | [Toll estimates](https://support.google.com/waze/answer/9370512?hl=en), [user-updated fuel prices](https://support.google.com/waze/answer/13739802?hl=en), [EV station discovery](https://support.google.com/waze/answer/13259753?hl=en-GB). | Fuel/tolls/EV discovery alone is insufficient differentiation. Price estimates and community updates still need freshness and scope disclosures. |
| ViaMichelin | [Route comparison and personalized vehicle/fuel/toll costs](https://www.viamichelin.com/routes). | Economic route comparison is an established category. Validate whole-itinerary value rather than claiming to invent cost-aware routing. |
| A Better Routeplanner | [Advertised premium EV planning/navigation features](https://web.abetterrouteplanner.com/premium), including live vehicle data, traffic/weather and charging availability. | EV reliability requires serious consumption, tariff and availability work. A new visual layer is not enough. |
| Chargeprice | [June 2026 route-planner announcement](https://www.chargeprice.net/2026/06/04/holiday-highlight-the-chargeprice-routeplanner%F0%9F%97%BA%EF%B8%8F/) accounts for personal charging tariffs, detours, power/capacity and reserve. | Personalized charging economics already exist. June's stated future roadmap is not evidence of missing features today. |

Official pages checked during this research on 1 October 2026. These advertised capabilities have not been independently field-tested here. No claim is made that these products lack overnight planning, stop discovery or other features outside this bounded review.

## Proposed position

**A trip that fits the people in the car.** The proposed organizing principle is the whole journey, including where to spend the night, where to pause, and how much extra time a saving really costs.

Test whether users value:

- Overnight stops chosen jointly with daily driving limits, full stay cost, lawful detours and the next day's route.
- Useful aires selected for food, toilets, family/accessibility needs and compatible energy, with separate operator contacts.
- Several meaningful choices and a recommendation they can understand: save a stated amount for a stated extra time, or spend more for a better-paced journey.
- One planning workflow for combustion and electric cars, preserving vehicle-specific economics and limitations.
- Visible unknowns and a verified human contact when data cannot support a booking claim.
- Planned versus actual expense reconciliation that teaches the consumption model and quantifies realized value.

These are hypotheses, not exclusive-feature claims. Higher fuel prices may make the pain more salient, but this research does not establish a current nationwide increase or quantify a business opportunity. The proposition must remain useful when prices fall: less planning effort, better stops and comfortable driving days.

## Early validation

Run a small research pilot with travellers already preparing real long journeys. Include families, budget-conscious combustion-car drivers, EV drivers and travellers with essential accessibility or dietary needs. Use permitted source-backed planning before anyone relies on live guidance.

Compare their existing tool combination with the proposed itinerary. Measure planning time, confidence, understandable tradeoffs, false recommendations, successful contact/booking handoffs, full payable costs and next-eligible-trip intent. Ask participants to choose between complete comparable itineraries; preference for a beautiful screenshot alone does not prove willingness to use or pay.

For economics, model API/SDK calls per completed plan and driving trip, permitted cache hit rates, support cost, affiliate conversion/attribution and seasonal acquisition. Commission must not determine the recommendation. Avoid inventing market size, revenue or launch dates before these inputs are measured.

The [product specification](PRODUCT.md) defines the proposed experience and business measures; the [architecture](ARCHITECTURE.md) defines provider trials and staged launch gates.
