# Villa 115 tour

Walkable three.js tour of a real rental villa. `npm run dev` to run, `npm run build` to build.

## Where things are

- `src/main.js`: camera, controls, modes, the frame loop (`frame` and `draw`), and `still()`, which freezes one exact moment
- `src/world.js`: loads the model and lightmaps, patches the materials, makes glass, mirrors, water and sky
- `src/post.js`: the tone curve and the HDR path. New full-screen passes go between its two steps
- `src/greenery.js`: LEVEL 1 plants, trees and grass, all instanced and seeded. `AREA` sets light and haze; `cull` picks what each room can see
- `src/edges.js`: rounds hard edges and closes gaps between wall panels, keeping lightmap UVs. `order` in `src/world.js` stops walls speckling through each other
- `src/surfaces.js`: LEVEL 2 materials. The table at the top picks maps and strengths for each material; the shader parts sit behind `#ifdef L2`. Nothing downloads below LEVEL 2
- `tools/pbr.py`: makes the maps in `public/assets/pbr/` (relief, roughness, occlusion, and a new colour picture where the old one was mirrored or too flat). Check patterns and sizes against `public/photos/`
- `src/sun.js`: LEVEL 3 light. `LOOK` sets exposure, contrast and sky tint for each zone; `STRENGTH` and `WARM` set the sun; `BRANCH` places the leaf shadows. Shadow maps are only redrawn as the visitor walks. The sun's direction comes from `tools/scene.py`
- `tools/sun.py`: takes the baked sun out of the lightmaps and writes `public/assets/sky/`, so the real-time sun is not counted twice. Run it again after any new bake
- `src/ao.js`: LEVEL 4 small shadows. `FAR`, `NEAR` and `CONTACT` set size and strength; `TOPS` lists the surfaces things stand on; `NONE` is never darkened. It only dims sky and bounced light, never the sun. `npm run shot -- --level 4 --ao` shows it alone in black and white
- `src/reflect.js`: LEVEL 5 reflections. `SATIN` sets how strong and how soft the floor mirror is, `POLISH` the shine of island, hob and TV, `DEEP` the water's own colour. A mirror is never drawn inside a mirror, and only when the visitor moves
- `src/air.js`: LEVEL 6 light in the air. `AIR` sets the sun rays, the glow round windows and the haze outside; `ROOM` lists the rooms and their windows. Off in the dollhouse, in Compare photos and on slow phones
- `src/motion.js`: LEVEL 7 movement: breeze in plants, sheers and leaf shadows, ceiling fans, pool light on the white walls, dust in the sun. `MOVE` sets every strength. It all follows `time`, and `wind` 0 holds everything still (reduced motion, Compare photos). The softer camera is `weight()` in `src/main.js`
- `src/film.js`: LEVEL 8 finish. `FILM` sets exposure, contrast, vignette and grain; `TRUE` holds the real colours of walls, wood, fabric and tiles, measured in `public/photos/`; the last passes smooth thin edges. Compare photos leaves out vignette and grain
- `src/level.js`: LEVEL, `DEFAULT` (what visitors get), `onLevel(fn)` and the seeded `rng(seed)`
- `tools/shot.mjs`: screenshots at any stop, photo camera or LEVEL

## Graphics upgrade rules

- Every visual upgrade sits behind LEVEL (0 to 8). LEVEL n shows upgrades 1 to n. LEVEL 0 must stay pixel-identical to the original look.
- LEVEL 0 draws straight to the screen. From LEVEL 1 the scene is drawn in linear HDR (half float, 4x MSAA) and tone mapped once, at the end.
- In the HDR path, anything marked `toneMapped: false` still goes through the final tone mapping. Use `untone()` for its colour, or put it in `post.overlay`.
- Never use `Math.random` or the clock directly for visuals. Use `rng(seed)` and `time`.
- The tour only redraws when `wake()` is called. Wake it only for effects that are really moving.
- Don't change controls, camera positions, room sizes, the floor plan or where things stand.
- Walk, Dollhouse, Guided tour and Compare photos must all keep working.
- Compare photos always shows clean daylight: no mist, movement or film effects.
- The tour is always daytime. The owner does not want an evening mode or rain.
- This is a real rental. Never add furniture, rooms, views or features it doesn't have.
- Aim for 60 fps on a laptop and 30 on a phone. Use a lighter version on phones.
- Respect the visitor's "reduced motion" setting (`calm` in `src/main.js`).

## After each LEVEL

1. Run `npm run shot -- --at check --level OLD,NEW --sheet`. `check` is living, kitchen, pool, bed1, bath1, garden, arrive.
2. Look at both pictures yourself. If a stranger couldn't see the difference in half a second, make it stronger.
3. If anything else changed, fix it. Check that LEVEL 0 did not change.
4. Show both to the user.
