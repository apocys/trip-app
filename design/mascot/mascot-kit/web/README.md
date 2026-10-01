# Explorer bird — interactive web preview

A responsive, dependency-free showcase of the supplied bird's **stylized 3D adaptation**. The canvas loads genuine mesh geometry and the six animation clips from `../model/mascot.glb`; it does not animate a flat picture.

## Open locally

Serve the whole `mascot-kit` directory, keeping the sibling `model/` and `posters/` folders in place:

```sh
python3 -m http.server 8771 --directory /absolute/path/to/mascot-kit
```

Then open `http://localhost:8771/web/index.html`. Opening `index.html` directly with `file://` prevents the browser from fetching the GLB. Stop the server with Ctrl+C when finished.

## Controls and behavior

- Six selectable clips: Hello, Idle, Celebrate, Think, Hop, and Fly, with a short pose blend when switching.
- Play/Pause/Replay, an exact timeline scrubber, a Repeat preview checkbox, pointer orbit, and Reset view.
- Keyboard focus on the 3D canvas: arrow keys rotate; Home resets; Space toggles playback.
- Idle and Think repeat by default. Hello, Celebrate, Hop, and Fly play once and hold their exact final pose; Replay starts them again. The repeat checkbox can opt any clip into looping.
- Scrubbing pauses playback and renders the selected time precisely.
- Reduced-motion preference starts the character still. Selecting a clip preserves that preference; pressing Play explicitly opts in.
- Animation stops while the page is hidden and resumes without jumping when it becomes visible.
- No WebGL 2 or model-load failure: show a static poster with selectable poses and an accessible status message.
- One fixed camera envelope includes all six motions, so hops and wing beats retain headroom. Canvas pixel density is capped at 2×. Interactive controls have at least 44px target heights.
- Model fetches bypass browser cache; page script/style URLs are versioned. No package installation, build step, external fonts, CDNs, or third-party network requests.

## Use in a product

The page can be hosted as static files. Preserve its relative asset paths, or update the model and poster URLs to match your asset location. The HTML, CSS, and renderer are editable source files.

This compact renderer supports the features used by this model: indexed/non-indexed triangles, position/normal accessors, material base color/roughness/metalness, node transforms, and LINEAR/STEP translation/rotation/scale animation. It uses simple studio lighting and filmic tone mapping. It is not a general glTF engine: skins, morph targets, textures, compressed geometry, and cubic-spline animation are outside its scope.

For production, profile your intended mobile devices, choose an appropriate pixel density and frame rate, and keep the static fallback. Do not autoplay expressive loops indefinitely in task-focused UI. Use a one-shot celebratory motion after a meaningful event and respect reduced motion.

## Verification scope

Verified with Chromium software WebGL at desktop and mobile CSS viewports: all six clips visibly change real geometry; exact one-shot endpoints and replay; paused timeline scrubbing; repeat opt-in and defaults; pause/play; keyboard/pointer orbit; view reset; reduced-motion opt-in; no-WebGL and failed-model fallbacks; responsive widths 320–1440px; and no external requests. Closed-eyelid peaks were also inspected at the default view and 45-degree orbit. Visibility event handling is tested by simulating document visibility changes. Physical mobile GPU performance, Safari, and native mobile application integration are not benchmarked.
