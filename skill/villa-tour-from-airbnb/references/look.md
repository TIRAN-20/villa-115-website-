# Light, bake and matching the photos

## The bake
| command | when | time on 4 cores |
|---|---|---|
| `villa/bake.py --draft` | checking shapes, colours, stops | 1 to 2 min |
| `villa/bake.py` | final, once the model is right | about 10 min for one bedroom, 20 to 30 for three |
| `villa/bake.py --only living,bed1` | one room changed after the final bake | its share |
| `villa/bake.py --data` | only stops, plants, mirrors, glass or colours without new shapes | half a minute |
| `villa/bake.py --best` | rarely: tiny blotches left on large plain walls | 3 to 4 times longer |

Rooms whose shapes did not change keep their light with `--only` and `--data`; a room that did change is baked again by itself.

Run the final bake in the background and write the homepage meanwhile. Read its `!` lines. "not connected on foot" means a doorway is blocked by furniture or too narrow: look at `work/walk.png` (one map per storey, ground floor on the left). "stop too close" means move that `spot`.

What the bake holds: light of the sky with all bounces, lamps, and only the bounced part of the sun. The sunbeam itself is drawn live, with sharp shadows. If direct sun is baked too, every sunny patch counts twice and burns out.

`sun=(x, y, z)` in `villa()` points towards the sun. Find it from a photo with a clear shadow: measure the top of the thing and the tip of its shadow. No clear shadow: take a high morning sun that shines into the main window, which is what most listing photos show.

## Matching the photos
`npm run shot -- --photos all` puts each measured photo beside the tour from the same place (`work/compare/`) and prints the average colours. Look at every pair yourself. Check in this order, because each step hides behind the one before:

1. Position: do the edges line up? If not, sizes or cameras are wrong. Go back to measuring; no colour change repairs this.
2. Things: count windows, chairs, lamps, steps, cushions, shelves.
3. Brightness: `LOOK.zones.living.e` in `src/look.js`. The automatic value is a start, right to about a third. Listing photos are often brightened by the phone: aim for the feeling of the photo, not its number.
4. White: do walls look white in the same way? `wb` for the room, then `tint` for one material.
5. Contrast: flat and grey: raise `contrast`, or the baked room has too little light because windows are too small or the outside is dark.
6. Surfaces: size of tiles, direction of the wood grain, shine of the floor.

`look.js` changes need only `npm run build`; `villa.py` colour changes need `--data` and `pack`; shape changes need a bake.

## What the tour does by itself
Plants with breeze, soft floor mirror, pool water with depth and reflections, small contact shadows, window light and haze, leaf shadows, ceiling fans, moving sheers, dust in the sun, film-like tone. Phones and reduced-motion visitors get lighter versions. Strengths sit at the top of each file: `ao.js`, `reflect.js`, `air.js`, `motion.js`, `film.js`, `sun.js`, `greenery.js`, `surfaces.js`. The defaults are tuned; touch them only when a comparison shows why.

Rules that keep it working:
- Visuals never use `Math.random` or the clock: `rng(seed)` and `time` only, so screenshots can be compared.
- The tour draws only when something moves (`wake()`); an effect that wakes it all the time empties phone batteries.
- `toneMapped: false` materials still pass the final tone step; use `untone()`.
- Reduced motion (`calm`) stops all movement.

## Sizes to aim for
Computer about 8 MB or less, phone about 4 MB, homepage about 1 MB before the tour starts. `npm run pack` prints them. Too big: fewer one-off `photo` textures, smaller `px` in recipes, fewer wicker and cane pieces built as real geometry.
