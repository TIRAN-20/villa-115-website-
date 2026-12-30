# Building the villa with the kit

Contents: 1 Rules of the kit · 2 The house · 3 Surfaces · 4 Furniture · 5 Outdoors · 6 Stops · 7 Own pieces · 8 Look keys · 9 Order of work

`villa/villa.py` in the starter is a complete invented example that uses nearly everything. Read it first, then replace all of it. Each function has a docstring; `grep -n "^def" villa/kit.py villa/textures.py` lists every argument.

## 1. Rules of the kit
- Metres. x east, y up, z south. Ground floor is y = 0. Angles in degrees, `ry` turns anticlockwise seen from above.
- Furniture origin: on the floor, middle of its back, facing +z. So `ry=0` is for the north wall (z small), 90 for the west wall (faces +x), 180 for the south wall, -90 for the east wall. Tables, chairs, islands and loungers are centred.
- Walls are named by the way they run: `'x'` runs along x and stands at `z = p`; `'z'` runs along z and stands at `x = p`. For an opening `p` is the middle of the wall's thickness.
- `with into('living'):` puts everything inside it into that room's light. Every piece belongs to exactly one room; a piece in the wrong room gets the wrong light.
- Everything moves by itself: walking map, floor plan, mirrors, glass, AO, dust, light rays and the room bar come from these calls. Nothing is listed twice.

## 2. The house
1. `solid(x0,x1,y0,y1,z0,z1,material)` adds a block: first the ground, then one block for each part of the building including walls, floor and roof slab. The material is what its outside shows.
2. `room(id, name, x0,x1,z0,z1, h=, main=True)` hollows a room out by its inside faces. `also=[(x0,x1,z0,z1)]` for L-shapes. `kind='bath'` for bathrooms. `y=` for upper floors. Ids: letters and digits only.
3. `court(...)` a walled or open place that belongs to the plan (pool court, terrace, balcony). `outside(...)` gardens and streets; the largest one takes everything left over.
4. Openings: `window`, `sliders` (say where each leaf stands in the photos), `doorway`, `front_door` (opens when a visitor comes near), `cutout` for a plain hole or an arch-free passage. `pit(...)` with `steps(...)` for a sunken area, `pool(...)`.
5. `shell((x0,x1,z0,z1))` turns it into walls. The box is the whole plot that gets modelled. Then `skirting(room)`, `mirror`, `downlight`, `socket`, `aircon`.

Wall thickness between two rooms is simply the gap you leave (0.10 to 0.15 inside, 0.20 to 0.25 outside).

Two storeys: `solid` up to the roof, rooms with `y=2.95`, a `cutout`/`carve` for the stairwell and `steps` in it. The walking map and the floor plan handle several levels. Steps higher than 0.24 m cannot be walked.

## 3. Surfaces (textures.py)
Colours come from `pick('villa/photos/07-living-room.jpg', x, y)` on an evenly lit spot, sizes from measuring. A sunlit white wall in a photo is not the wall's colour: pick in even shade, and if the photo is yellow or blue compare with something known to be white and correct for it.

`tiles` (size, tiles per picture, joint, bond for brick pattern, several colours for mosaics) · `wood` · `slats` · `cement` · `paint(finish='smooth'|'stucco'|'cement')` · `stone` · `ground('grass'|'soil'|'gravel'|'sand')` · `fabric('linen'|'bedding'|'curtain'|'rug'|'velvet')` · `cane` · `wicker` · `photo(name, file, corners, size)` for paintings, patterned rugs, printed tiles.

Prefer a recipe with the right colour and size over a cut from a photo for anything large: photo cuts carry light, stains and a visible mirror pattern. Use `photo` for flat one-off things. For a painting, cut it straight from the sharpest photo.

A metal or plain colour that has no recipe: `material('brass', (190,150,90), rough=.3, metal=1)`. `white`, `black`, `steel`, `chrome`, `ceramic` and similar exist already.

Names that the kit expects unless you say otherwise: `wall, ceil, floor, stucco, paving, skirting, door, wood, linen, bedding, pool, coping, pot, curtain, rug`. Draw those first.

## 4. Furniture
`bed nightstand table_lamp wardrobe cabinet table chair sofa tv vase spike pot kitchen island fridge toilet vanity shower glass_screen bathtub towel fan pendant picture rug curtain`

Give each its measured size. The small things that make a room recognisable are worth more than exact mouldings: number of chairs, colours of cushions, the painting, the lamps, the plant in the corner.

## 5. Outdoors
`bed_of(kind, zone, x0,x1,z0,z1, y, per_m2, h)` with heliconia, broad, ginger, fern, grasses, hedge, croton, bougainvillea · `lawn` · `creeper` on a wall top · `tree`, `palm` (`seen='far'` for distant ones) · `lounger`, `parasol`, `railing`, `steps` · `around('trees'|'few'|'none', gap)` for the world behind the plot · `leafshade` for soft leaf shadows on a wall.

The view is a feature guests book for: sea, rice field or city must not become forest. `around('none')` with a `solid` strip of the right ground colour is honest; a photo cut on a far `box` works for a sea horizon.

## 6. Stops
`spot(id, name, x, z, yaw, pitch, y)` for each room in the bar. Stand where the listing's best photo of the room was taken (from `measured.json`), at least 0.3 m from furniture. Yaw 0 looks to -z, 90 to -x. Start the list with the best view of the villa's best room; the first stop is where the tour opens.

## 7. Own pieces
When something important has no function, build it from `box rbox cyl lathe tube pillow prism grid` inside `with at(x, y, z, ry):`. Afterwards call `mark('fx', x0,x1,z0,z1)` (walking and plan) and `top(name, x0,x1,y,z0,z1, *materials)` when things stand on it. Keep it under about 3000 points; roundness is only needed where the eye is close.

## 8. Look keys
Extra keywords on any surface: `rep` repeats, `relief` how much its relief shades the light, `bump` depth in the sun, `vary` soft tone changes, `tint` brightness, `polish` 0 to 1 shine, `mirror=1` a soft floor mirror (one floor material; looks best on tiles and polished cement), `weather` rain marks and moss outdoors, `seam=1` cushion seams, `round=.006` rounds the edge of concrete or stone blocks, `noao` no small shadows, `nocast` no sun shadow.

## 9. Order of work
1. Plan, openings, shell, plain colours. `python villa/villa.py && python villa/bake.py --draft`, then `npm run pack && npm run build && npm run shot -- --photos all`. Fix sizes now, while everything is quick.
2. Surfaces and furniture for all rooms in one go. Draft again, compare again.
3. Plants, small things, stops.
4. Final bake once, at the end. A final bake before the model is right is wasted time.

`villa.py` takes seconds and pictures are cached, so run it often. Look at `work/walk.png` after every bake: green is where visitors can stand.
