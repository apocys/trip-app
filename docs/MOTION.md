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
