# Bounded meal discovery and trip correction

5 October 2026 · scoped engineering and UI delivery. Sources in these acceptance journeys are synthetic. No production service has been deployed.

A supported trip can discover all six dated meal windows, sampling three road positions per window, without making eighteen separate physical restaurant requests. When a prerequisite or source fails, the traveller gets a deliberate correction appropriate to that cause. Correcting the same trip can retain compatible entered declarations; previous results and Apply authority are retired.

## Traveller behaviour

- A disabled **Create trip drafts** action exposes the first missing prerequisite. **Fix** focuses the relevant declaration or **Review** opens the corresponding trip/timing panel. Typing updates readiness without replacing the active input.
- A busy meal search offers an explicit retry. Disabled, unavailable or exhausted sources point to meal settings; trip allowance, expiry and timing failures point to the relevant review. Feedback never performs a hidden retry or reroute.
- Returning from correction recaptures current trip inputs. Compatible source choices, raw guest details, dated stay declarations and fuel/EV declarations survive in one bounded in-memory continuation. Changed party, vehicle profile or selected EV model, connector, dates, stay identity or history invalidates the affected values.
- Country-name selection, discovery-versus-included-energy clarity, a simpler complete Easy journey and first-time traveller acceptance remain open. This delivery does not claim all A12/A16 requirements complete.

## Authority and limits

`/api/meal-corridor/batch` requires an active owned planning operation bound to the captured trip meal sidecar and exact root. The server derives geographic sampling positions. The actual restaurant adapter groups up to eighteen exact directory queries into one bounded physical request, retains original cache clocks and counts physical supplier spend. Client validation requires the complete matching manifest; a source failure cannot become a valid selectable result merely because its message is readable.

Fresh selected-point proofs bind exact source identity and coordinates to the owning road/context. Private directory listings stay separate from the bounded selected-point registry. Repeated identical owned area issuance reuses its original tokens and expiry. Different ownership, road, context or radius does not inherit those proofs.

The existing limits remain unchanged: eight stops, six dated meal windows, three areas per window, twelve family restaurant attempts, 90-second family lifetime, 100 meal registry entries/512KiB, 128KiB supplier response and 128 trusted selected points. The complete hotel/energy expansion still needs whole-composition admission before paid discovery (A23). Efficient batching is not an exhaustive optimizer or a proof that every composition fits. Three hotel/fuel branches can require 54 distinct meal areas; EV branches with revised charging timing can require up to seven compositions/126 areas. These are demand bounds, not a reason to reject an EV trip that converges on its first round. Admit actual branch seeds and each revised round using server-owned remaining capacity; future supplier-body/listing bytes and charging convergence remain bounded runtime checks.

Query-only provider fallbacks share the existing lane and actual completion spacing. Logical cancellation does not imply physical drain. Published listings are admitted atomically: capacity rejection cannot evict valid prior proofs or erase completed supplier spend.

## Upstream protocol check

Checked 5 October 2026: named-set outputs and `out count` are documented by the [Overpass QL reference](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL#out). The upstream [count implementation](https://github.com/drolbr/Overpass-API/blob/master/src/overpass_api/statements/print.cc) emits a count object with ID zero and string node/way/relation/total counts, with an optional area count; its [JSON formatter](https://github.com/drolbr/Overpass-API/blob/master/src/overpass_api/output_formats/output_json.cc) writes successive elements into the response array. The parser matches that framing, permitting an optional zero area count for these node/way/relation queries. This is a documentation/source compatibility check, not a live service, venue-coverage or provider-contract acceptance.

## Correction continuity

Retention stores entered values only, with at most one detached continuation: 128 characters per raw field, 4,096 characters of raw JSON, 8,192 characters of scope keys, four child ages and two nights. Oversized values refuse retention rather than being truncated into validity. Night declarations map only through unique matching dated semantic identities, including timezone and anchor location.

Every reopen recaptures the guard and input snapshot, then validates again. Results, source catalogues, quote acknowledgements, Apply authority and private operation tokens are never restored. Explicit Cancel, Escape or Apply clears the continuation. A deliberate retry creates a new operation token inside the existing family; it does not renew the family's original deadline, source expiry or spent allowance.

## Verification boundaries

Focused acceptance covers actual same-origin server/client behaviour in EN390 and FR320: five genuine meal failure causes, ready publication, exact timing correction and return/Cancel, and explicit busy retry. It asserts unchanged saved itinerary/ordered stops, exact first/next operation bindings, conserved source/family expiry, zero automatic work, zero browser errors and zero GPS calls. Served loading-focus evidence covers the meal stage; broader served route/comparison and signed-device accessibility remain open.

The rich-data capacity test uses real adapter output, not fabricated private records. Two 144-venue manifests publish; a third full listing rejects at 54 issued areas, before the 100-entry ceiling. All physical response bodies are below 128KiB. Genuine adapter cache eviction exercises post-fetch rejection: completed spend remains counted, all prior owner proofs survive, and a smaller publication still succeeds. This proves admission and atomic preservation, not whole-composition feasibility or a measured JavaScript heap bound.

Google missing-generated-descriptor and capacity fixtures now exercise the actual batch transport. The capacity fixture proves exactly one interception, zero single-window fallback/supplier calls and unchanged strict localized busy feedback. The Google negative fixture now intercepts the actual batch path, proves that it removed the original source addresses and changed nothing else, and keeps the zero guessed-identity, no automatic Google preparation and external-review fallback assertions. Earlier failed receipts remain immutable.

Integrated acceptance: **2,722 Node tests and 445 browser groups across all 26 mandatory suites**; lint, both typechecks and isolated build pass. All **607 executable fingerprints** stay frozen; **233 runtime files and 174 served shell URLs** match. [Terminal receipt](assets/meal-timetable-correction-release-verification.json), [exact lineage](assets/meal-timetable-correction-lineage.json). Executable commit: `48497692b4e32c0541ed3c39be4fc55d508f32dc`. [Byte receipt](assets/meal-timetable-correction-byte-capacity-receipt.json), [served recovery](assets/meal-timetable-correction-browser-meal-recovery.json), [Caddy](assets/meal-timetable-correction-proxy-verification.json). Authentic provider contracts/rights, complete payable costs, exact signed phones/navigation receivers, initial installed migration and hosted failure/restore remain unaccepted.

## Next work

Keep the [47-item ordered roadmap](EXPERIENCE-ROADMAP.md) authoritative. Prioritize A23 complete composition admission, A13 complete input binding, A14 independently qualified survivors and A15–A18 understandable energy/cost/stop choice. Run A29 uncoached traveller research alongside those improvements, before widening shortlist branches.
