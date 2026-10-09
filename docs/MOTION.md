# Milo motion integration

The user supplied `Mascot-Motion-Package.zip` and `Mascot-Motion-Deck.pptx`. They are reference assets, rather than instructions to execute their preview script or alter product requirements. All 45 entries in the package's `SHA256SUMS` were verified before copying. No supplied artwork was edited or regenerated.

## Sources and deployed assets

`design/mascot/mascot-kit/` preserves the entire kit, including editable Blender source, animated GLB, both sizes of transparent WebP, opaque MP4 clips, posters, contact sheets, preview, manifest and the supplier's validation records. `design/mascot/Mascot-Motion-Deck.pptx` and the supplied PDF preserve the presentation. The archived `start-preview.py` is source material; it was not executed during integration. The archive is not copied into the deployable build.

`public/assets/mascot/` contains the six supplied transparent 256px animated WebP clips and seven original transparent PNG stills. The source posters are 768×768. Their bytes match the supplied checksums. The original `public/assets/milo.png` remains a fallback. Individual motion clips load only when requested; there is no all-clips preload or continuous hero animation. The runtime uses rendered WebP in ordinary image elements, rather than loading the approximately 64,000-triangle model into every page.

| State | Source timing at 24 fps | Application behavior |
| --- | --- | --- |
| `idle` | 3 seconds; supplier loop | Static idle poster in the app |
| `hello` | 2.5 seconds, once | Short welcome on initial entry, then still |
| `think` | 3 seconds, loop | Only while a real request is pending |
| `celebrate` | 2.5 seconds, once | Successful explicit result, then still |
| `hop` | 1.5 seconds, once | Acknowledgement of a real action |
| `fly` | 3 seconds, once | Optional completed navigation action |

## Integration API

`public/motion.mjs` exports:

- `hydrateMilo(root = document)`: mount `img[data-milo]` descendants as stills, reserve a 256×256 intrinsic box unless dimensions already exist, and prune detached mounts. Call after replacing rendered markup.
- `setMiloState(image, state)`: set an explicit image to one of the six states. Invalid states return `false`. Repeating this call represents a new event; avoid calling it merely because unrelated content rerendered.
- `resetMilo(image)`: restore the static idle poster. Invoke in request `finally` and cancellation handling so thinking never implies work that has ended.
- `playMiloWelcome(root = document)`: welcome each mounted image at most once. Call only on entry, rather than during every rerender.
- `releaseMilo(root = document)`: remove observers, callbacks and timers for descendant mounts before removing markup.
- `setMiloPaused(paused)`: explicit session-wide pause control. Resuming allows active thinking, while one-shot event clips do not replay.
- `MILO_CLIPS`: immutable clip timing metadata.

Example:

```js
hydrateMilo(document);
playMiloWelcome(document.querySelector('.hero'));
setMiloState(searchMascot, 'think');
try {
  await searchTrip();
} finally {
  resetMilo(searchMascot);
}
```

Use `src="/assets/mascot/idle.png"`, `data-milo`, explicit width and height, and `alt=""` for decorative images. Describe actual request status in nearby text with an appropriate live region; the mascot is not the only status signal.

## Motion and resource safeguards

Reduced-motion preference swaps clips for posters. A hidden document or an element outside the viewport also swaps to a poster, stopping animated WebP decoding. Event clips do not replay after a visibility or reduced-motion change; an active `think` state can resume when visible again. Event timers begin after the image loads. Token checks, cancellation and detached-node cleanup stop late image events or timers from overwriting a newer state. An image failure falls back first to its poster, then to the original artwork.

There is no fabricated loading percentage or artificial delay. The real asynchronous operation determines the thinking state. Source validation records describe the supplier's verification, and do not demonstrate this app's performance on physical phones. Node tests verify unchanged asset hashes and controller transitions, including reduced motion, visibility, stale events and cleanup. Browser integration is recorded in DELIVERY.md; physical iOS/Android performance must be assessed separately.


## Targeted contextual motion — 9 October 2026

The six supplied renders remain byte-for-byte unchanged. `milo-scenes.mjs` adds original, small SVG props beside them: a folded map, menu, suitcase, fuel gauge, EV plug and rest cup. These are UI compositions with the original character, not newly rigged Blender eating, pointing or head animations. The gauge has no value and the plug never signifies a charging session. Conventional labelled controls, unknown-price text and request status remain authoritative.

`miloScene(context, size)` returns decorative reserved markup. Contexts are `route`, `food`, `stay`, `fuel`, `charging`, `rest`; supported sizes are 40, 44, 48, 52, 56, 64 and 154 pixels. It uses `data-milo-size` and external CSS, with no inline styles or new dependencies, including under the phone lab's strict CSP. The shell caches both modules and CSS. Props animate only beside an image in `think` with `data-milo-playing="true"`; pause, reduced motion, offscreen and hidden state therefore stop prop motion with the clip.

Actual request hooks cover main road search, motorway areas, restaurant/menu search, fuel discovery/comparison/journeys, charging discovery/comparison, stay comparison/alternatives, and the existing staged source preparation dialog. That dialog maps the actual current source stage to its prop. It does not add another panel, percentage or delay. Pending markup is released on cancellation, replacement and completion; existing request identity guards continue to reject stale replies.

Additional controller states use the supplied idle PNG and brief whole-image gestures:

| State | Duration | Trigger |
| --- | --- | --- |
| `confirm` | 720 ms | An accepted address/pin or explicit swap; typing immediately resets it |
| `notice` | 850 ms | Informational notification; small peek |
| `warning` | 900 ms | Explicit caution; quiet tilt |
| `error` | 900 ms | Explicit failure; small downward tilt |

These are single gestures, not continuous typing animations. Restoring a saved road does not acknowledge each endpoint again. Reduced-motion users receive the same original still and readable nearby confirmation.

`createMiloToast` owns each notice's semantic state and expiry. Success uses the existing `celebrate` clip and check mark; info uses a bell; warning uses an information symbol; error uses a cross. Every call replaces the previous state, including success → info/error. Hiding cancels motion. Old expiry callbacks cannot hide a newer notice. No new English/French strings were needed: existing translated status and notification text stays visible. The toast remains non-interactive (`pointer-events:none`).

### Local acceptance

`tests/motion.test.mjs` verifies supplied hashes, visibility, reduced motion, manual pause, asset failure, brief confirmation and stale callbacks. `tests/motion-notifications.test.mjs` exercises succession/expiry and warning/error mapping. `scripts/milo-motion-browser-check.mjs` uses explicit TEST ONLY synthetic providers and real UI controls for address selection, swap, held road/source requests, cancellation, reduced motion, saving, and storage failure. A separate artboard samples the same deployed scenes at 40/48/154px; it is not a live provider result. The six-group browser suite is mandatory in `scripts/release-gate.json`; named checks and source hashes are validated by the release gate, and the suite rejects source changes during a run.

The bounded evidence report is [MILO-MOTION-2026-10-09.md](MILO-MOTION-2026-10-09.md). Browser layouts and sampled frames do not establish physical-phone smoothness, battery use or live supplier acceptance.
