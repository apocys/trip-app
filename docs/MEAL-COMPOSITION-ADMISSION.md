# Meal discovery admission for complete proposed branches

5 October 2026 · bounded engineering scope. Provider records in local acceptance are synthetic. No production service has been deployed.

The planner prepares every initial hotel, fuel or EV route candidate before discovering meals. It then checks all actual dated meal obligations together. A later branch that exceeds the supported stop or search bounds prevents meal discovery on earlier branches. Changed EV charging duration triggers another check before the next round of discovery.

## What the traveller sees

Existing Milo route/meal progress, truthful capacity/allowance/deadline feedback and deliberate correction are retained. No hidden retry, extra stop, omitted meal or invented overlap is used to make a trip fit. The existing Apply review remains required. Preparing every candidate road can delay the first meal result; it also avoids spending meal searches on an already impossible composition.

## Retained-hotel Retry

A composition-capacity denial preserves published hotel observations. Deliberate Retry can now reuse a fresh limited shortlist whose only issue is retained coverage being unknown. Each original collector record must match the exact private trip/road binding; the composer independently prepares and checks the retained records again before routing or meals. Discovery stays incomplete, coverage stays unknown, and expired/changed/truncated/missing-point/unusable records remain rejected. No hidden hotel refresh or renewed source/family clock is introduced.

The hotel collector preserves a known supplier `truncated: true` flag monotonically through normalization and subsequent same-token details. A later missing or false flag cannot clear the known limitation; neither creates an exhaustive coverage promise. The actual raw-response → published-record → retained-preparation → rejected-retry regression protects this boundary.

## What admission proves

`POST /api/meal-corridor/admit` accepts one to three complete canonical branch requests inside the current owned planning operation. Each branch retains the existing 16KiB body bound; the new aggregate envelope is limited to three such bodies plus 64 bytes of framing. Request geometry, caller counts, ownership and quota claims are not accepted.

The server checks every nested road family, captured departure date/time/timezone, meal policy and normalized selected-meal sidecar before capacity inspection. It derives every required window and its geographic samples from the exact current routed road. The client independently checks the complete returned manifest; extra authority, a missing/reordered branch or window, changed context and renewed expiry fail closed.

The private registry uses the same exact allocation rules for inspection and publication. Inspection operates on one detached cumulative copy, so branches that fit separately can still be rejected together. Existing exact owner/root/road/context/radius records can be reused with their original tokens, clocks and listing proofs; changed supplier stamps cannot renew them. Placeholder token lengths preserve exact serialized base-record admission bytes. No live record is pruned or published by the inspection.

Provider cache/work hints and the current family allowance/lifetime inform prospective physical work and known pacing. Unknown or cache-less fallback adapters count every selector, including repeated inputs/windows/branches. Only an explicit positive cache-retention contract can project successful future reuse; valid warm observations retain their exact original expiry. Future reuse is clipped to original road and prospective cache clocks. The real adapter declares its existing 15-minute TTL; this does not reserve cache entries or prevent eviction. Logical windows are distinct from physical attempts. Admission creates no supplier request, budget reservation, usable venue proof, navigation permission or fresh deadline. The returned expiry is the minimum original road expiry; the original operation lifetime is checked separately and is never renewed.

All original limits remain: eight itinerary stops, six dated meal windows per road, three geographic samples per window, twelve family restaurant attempts, 90-second family lifetime, 100 meal entries/512KiB, 128KiB supplier bodies and 128 trusted selected points. Fuel sizing and EV forecasts/tariffs still use the complete meal road; they are not moved ahead of the evidence they need.

## Faithful test adapters

Fresh fuel/EV served checks explicitly opt into the actual restaurant adapter with synthetic count-framed upstream responses. Real coalescer, allowance admission, byte limits, cache, hints, two-second physical pacing and drain stay active. Logical obligations and physical starts are recorded separately. Independent browser scenarios retire their old page, release holds and await physical drain before an explicit provider reset; no reset occurs during Generate, Retry or cancellation. Evidence counters and family spending are conserved. Legacy query-only fixtures remain for their dedicated historical fallback/partial cases; they do not prove real provider accounting. A negative control discarding allowance forwarding fails four spending assertions.

## Snapshot limits and remaining work

Admission is a snapshot rather than a reservation or completion guarantee. Other searches, cache expiry/eviction and later revised EV seeds can change the available work. Actual issuance and discovery recheck their original limits; supplier response and listing replacement bytes and chosen venue identities retain atomic runtime checks. Unknown physical drain is busy, not an assumed future opening.

Three initial hotel/fuel branches can require 54 sampled meal areas. A no-charge branch plus two EV branches with three timing rounds can reach seven compositions/126 areas. A trip that converges on its first round must stay usable; speculative worst-case demand is not grounds to reject it. Every actual revised seed is admitted again within its original family.

This advances A23's actual-branch admission. Deterministic intake checks before other provider discovery, complete final energy/overlap feasibility, independently qualified alternatives (A14), broader energy/manual binding and fairness (A13), authentic payable costs/access, signed phones, hosted operations and uncoached traveller acceptance remain open in the [ordered roadmap](EXPERIENCE-ROADMAP.md).

## Verification and exact source

**2,781 Node tests and 448 browser groups across all 26 mandatory suites**; lint, both typechecks and isolated build pass. All **609 executable fingerprints** stayed frozen; **233 runtime files and 174 served shell URLs** matched. [Terminal receipt](assets/meal-composition-admission-release-verification.json), [exact lineage](assets/meal-composition-admission-lineage.json).

The final served meal batch passes seven groups: source publication → injected admission denial → visible Retry → six dated meals/eighteen samples → review → Apply/Save, preserving all eight stops. Original hotel tokens/observations/expiry and the original family deadline survive with no second hotel lookup. The mandatory fuel suite passes 43 groups and EV 13, including real adapter accounting, dated meals, complete final-road quantities, cancel/edit/expiry rejection, exact saved points, map pins and ordered handoff links.

Fallback projection: meaningful RED 26/33, final focused GREEN 34/34 and related 221/221. Retained-hotel source/provenance: related 137/137, with original failing retry and truncation negative controls retained. Real adapter fixture: five focused/51 related tests; three complete two-window private HTTP manifests preserve all eighteen samples, three physical attempts and original warm clocks. [Terminal receipt](assets/meal-composition-admission-release-verification.json), [exact lineage](assets/meal-composition-admission-lineage.json).

Matching actual local Caddy passes three checks on 236 unchanged hashes; application deadline precedes proxy timeout, late work publishes no authority, and owned containers/network are removed. This is synthetic local HTTP, not hosted/TLS acceptance. The earlier failed overnight-fuel full run remains [immutable evidence](assets/review-current-2026-10-05-failed-full-gate.json); the final run does not relabel it.

Executable source is integrated in [fa72474b](https://github.com/apocys/trip-app/commit/fa72474baa3be0dd3f9ef5541a0febbce431465f) on main. The raw full receipt retains dirty documentation base `b2baa674`; every executable hash matches the integrated commit. This proves byte parity, not a claimed clean-clone rerun. All manual release gates stay unaccepted.

Changed surfaces: source preparation and hotel/joint composers; retained-hotel collector; owned admission endpoint/private registry and physical forecasting; real restaurant cache contract; fuel/EV and meal-batch fixtures/checks; regression tests and coherent shell. Existing private allocation rules are reused; no dependencies, required meals/samples or caps were removed. Broader A13/A14/A23, Easy clarity, complete costs/coverage/backup, signed phones, provider rights and hosted/traveller acceptance remain open.
