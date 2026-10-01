# Explorer bird motion kit

Six genuine 3D animations based on the supplied yellow bird mascot, with a visual showcase deck and a responsive browser preview.

The character is a stylized 3D adaptation. It preserves the yellow bird, orange cheeks, cream belly, cocoa wing tips, twin crest and olive backpack. Its smooth geometry and simplified proportions differ from the dense fur in the supplied illustration. Blender renders add a procedural surface microtexture, while the GLB uses portable solid PBR materials.

## Preview

Run `python3 start-preview.py` from this directory. A local browser preview opens automatically. It uses the included model and scripts, with no CDN or package installation. Drag to rotate the bird, choose any of the six animations, and use Play/Pause to control motion.

For a quick visual check, open `video/motion-reel.mp4` or `motion-preview.gif`.

## Motion vocabulary

| Clip | Duration | Playback | Suggested use |
| --- | --- | --- | --- |
| Idle | 3 seconds | Seamless loop | Waiting beside content |
| Hello | 2.5 seconds | One event | Welcome and onboarding |
| Celebrate | 2.5 seconds | One event | Successful completion |
| Think | 3 seconds | Seamless loop | Curious head tilt while preparing a result |
| Hop | 1.5 seconds | One event | Small positive acknowledgement |
| Fly | 3 seconds | One event | Takeoff, a short flight, and a landing |

All animations sample at 24 fps. Every GLB clip begins at time zero. Loop endpoints match. The GLB contains six named animation clips and a hierarchy of rigid animated control nodes rather than a skinned skeleton.

## Included formats

- `model/mascot.glb`: actual 3D geometry, portable PBR materials, and all six animations. Import it into your engine or renderer. The model faces +Z with Y up.
- `model/mascot.blend`: editable Blender 5.1 source with studio camera, lights, procedural materials and named NLA animation tracks. To preview a track in Blender, mute the other tracks and clear the active Idle action if necessary.
- `video/*.mp4`: 512 × 512 H.264 clips on a warm ivory background. `motion-reel.mp4` presents all six in order. MP4 does not include transparency.
- `transparent/*-512.webp`: animated 512 × 512 assets with an alpha channel. Idle and Think repeat. Hello, Celebrate, Hop and Fly play once.
- `transparent/*-256.webp`: smaller transparent versions for compact mobile placements.
- `posters/*.png`: transparent 768 × 768 stills, including front and back views. `reference.png` preserves the original supplied artwork.
- `web/`: responsive WebGL2 preview, local model loader, motion controls, and static fallback.
- `manifest.json`: exact names, durations, loop behavior, measured asset sizes and file paths.
- `model/validation.json`: structural GLB and animation validation results.

## Web and mobile usage

For rendered UI motion, choose a transparent WebP at the size needed and reserve the layout space so the page does not shift. Use the MP4 versions when an opaque background is suitable. For interactive 3D, load the GLB and select clips by their exact names. Play Hello, Celebrate, Hop and Fly once, then return to a neutral pose or Idle. The standalone preview provides a timeline and an explicit Repeat preview option for inspection.

Use `posters/idle.png` or the original reference as a static alternative when the user requests reduced motion, the element is out of view, or an animated renderer is unavailable. An animated WebP does not provide a pause API through an ordinary image element, so swap it for a still when motion should stop. Keep event animations tied to an actual product result rather than an elapsed timer.

The browser preview supports reduced motion, manual playback, a timeline, smooth transitions between clips, orbit controls and visibility pausing. Responsive browser checks verify layout and clip playback. Physical iOS/Android device performance and integration into an existing application still require testing on the target devices. The GLB contains about 64,000 triangles; measure frame time, memory and power use at your intended placement size before enabling continuous 3D on every screen.

## Source and implementation references

The mascot artwork came from the user. All 3D meshes, animation poses and rendered clips were created for this package.

The animation export follows Blender's [glTF documentation](https://docs.blender.org/manual/en/5.0/addons/import_export/scene_gltf2.html). The preview implements the [glTF 2.0 node and animation specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) directly with WebGL2.
