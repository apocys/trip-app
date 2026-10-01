# Embedded driving

Embedded driving is required by the product goal. Exporting a trip to another app remains a fallback, rather than satisfying that requirement. The current implementation provides foreground guidance on fresh, provider-instructed roads; it has not passed physical-driving or production acceptance.

## Try it

1. Select precise addresses or pins, add ordered stays/breaks, then Find routes.
2. Tap Navigate. Drive in Miloroute starts a foreground GPS watch only after a deliberate tap and device permission. Preview drive uses the same provider route with an explicitly labelled 6× simulated car; it requests no device GPS.
3. Follow the blue road and car. The green card shows the next provider maneuver, distance, road name and reported lanes where available. Optional Voice directions uses a local device voice in English/French. Missing local voices and speech failures remain visible.
4. At a planned stop, tracking/replay pauses. Continue after stop deliberately starts the next leg. Final arrival stops tracking. End navigation restores the planning road.
5. Pan the map to inspect it; Follow my car restores tracking. Driver perspective tilts the raster map. Pause, hiding/backgrounding the app, and ending release the watch/wake lock. Resume requires a tap.

![Actual public Paris route with a simulated car](assets/driving-real-route.png)

The photographed screen is a replay on real provider roads, not a physical GPS drive. Prices, traffic and arrival-time amenities are unconfirmed.

## Reuse and architecture

The existing dependency-free map renderer and [OSRM HTTP API](https://project-osrm.org/docs/v5.24.0/api/) are reused. OSRM is an open-source road-routing engine; the backend now requests `steps=true` and validates per-leg maneuver geometry. Hosting an audited OSRM service is an option for production. The free FOSSGIS reference server remains development-only and is disabled under production settings. It is not a commercial navigation backend or a traffic feed.

The optional configured TomTom adapter requests coded instructions, maps known maneuvers to the same contract and retains provider geometry/waypoints. Its account, guidance entitlement and real response acceptance are unverified. Unknown unsupported instruction structures disable embedded guidance while preserving a usable road preview.

| Component | Responsibility |
| --- | --- |
| `server/guidance.mjs` | Bounded provider instruction validation, continuity, leg summaries and lane indications. No invented turn geometry. |
| `public/driving-engine.mjs` | Geometry matching, monotonic progress, remaining driving estimates, waypoint gates, replay and reroute signal. |
| `public/driving-ui.mjs` | Deliberate GPS/voice/wake lifecycle, stable HUD controls, foreground restrictions, reroute cancellation/deadline. |
| `public/map.mjs` and driving styles | Actual road/car placement, heading-up camera, ordered pins, pan/recenter and optional CSS perspective. |
| iOS `TripWebView.swift` | Origin-bound foreground location stream, consent/cancellation, background teardown and idle-timer restoration. |

No new dependency was introduced. Miloroute retains its own visual identity; Google/Waze artwork and proprietary algorithms are not copied.

## Data quality and lifecycle

Fresh launch requires a road response at most fifteen minutes old and validated guidance. Historical saved routes exclude guidance and need a road recheck. No provider response, route history or remote map tile becomes an offline-navigation promise.

The matcher accepts recent fixes with reported accuracy at most 35 m. It rejects stale/future fixes, impossible jumps, wrong-direction matches and ambiguous parallel/loop segments. Unreliable fixes keep the last car location, suppress fresh ETA/voice and show the uncertainty. Matching is an estimate, not lane-level positioning or proof of legal access. Only reported maneuver-intersection lanes appear; unknown lane/speed-limit data is not fabricated.

After repeated reliable off-route fixes, an automatic road recheck sends the current position and remaining ordered stops through the existing server routing adapter. A 20-second client deadline exposes Retry; cancellation/background/end invalidates late replies. Automatic requests have a thirty-second cooldown and six-attempt session bound; explicit Retry also has a short cooldown. Configured paid-routing server quotas remain enforced and default to zero. A new valid route replaces the driving road without rewriting the saved trip origin. The user sees the GPS/provider transfer notice before launch.

Remaining time uses actual provider step durations and current progress. It excludes stops, charging, check-in and unsourced traffic changes. Voice is optional, local and disabled when location is unreliable. Replay samples are explicitly simulated, follow actual step geometry, and cannot be accepted as live device GPS.

## Evidence and acceptance

On 1 October 2026, the running app resolved and rechecked Tour Eiffel → Arc de Triomphe → Place de la Concorde, Paris. OSRM reported 4,960 m, 734 seconds, two legs and fourteen instruction steps. The browser launched the embedded replay, advanced road instructions, reached the Arc stop, continued only after a tap and reached the destination. A separate model replay processed 333 samples with one stop and final arrival. No personal GPS was transmitted; only public-landmark points were used.

240 Node tests and 97 Chromium groups passed, including sixteen driving groups. Tests cover malformed/missing instructions, lane bounds, metric consistency, wrong/stale/poor fixes, ambiguous/parallel roads, replay distinction, waypoint continuation, local voice failure, background teardown, late/cancelled/deadline reroutes, native stream identity, stale launch and offline isolation. These automated browser driving responses are TEST ONLY fixtures. Real provider evidence above is separately identified.

The unsigned iOS simulator build and location-policy checks passed. Simulator checks verified denied consent, pending-watch cancellation/retry, background interruption and retained share/one-shot behavior. Successful continuous native fix delivery, real-device accuracy, idle behavior after a valid fix and physical driving have not been established.

Before release, test real devices on lawful routes with a passenger operating the app: urban parallel streets, roundabouts, motorway junctions, missed turns, tunnels, weak GPS, stopping/restarting, reroute outages/caps, lifecycle/lock behavior and every ordered stop. Compare maneuver/entrance/restriction data to authoritative roads. Review privacy, tile/provider licensing and operational logs. Do not describe this stage as exact Google Maps/Waze parity.

True 3D buildings, native background/locked-screen guidance, robust offline map/routing packs, speed-limit/restriction coverage, verified traffic, incident reporting, CarPlay/Android Auto and signed mobile releases remain open. This stage does not complete booking or the whole-trip fuel/EV/stay optimizer.
