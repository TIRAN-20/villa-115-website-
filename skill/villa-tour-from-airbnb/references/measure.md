# Measuring the villa from its photos

Goal: every room size and every photo's camera, good to about 5%. This decides whether the tour feels like the real place, so it is worth the most care of all steps. The solver does the mathematics; your job is to mark points well.

## 1. Draw the plan in words first
Look at all overview sheets. Write down for yourself: which rooms exist, which walls they share, which door leads where, which windows look at what. Clues that connect rooms: the same door seen from both sides, a view through an open door, the pool behind the glass, the same tree in two windows, a mirror (remember it is reversed). If two layouts are possible, choose the one that no photo contradicts and note it as an assumption.

## 2. Choose the axes and names
x east, y up, z south, metres. Put the origin in the corner of the main room that most photos show, walls along the axes. Give a name to each length: `W`, `D`, `H`, `sill`, `door0`, `door1`. A villa needs 20 to 60 names. One name for one real length, shared between rooms wherever they share a wall: that is what ties the rooms together.

Not every room needs to be in the first solve. Solve the main room with its outdoor space first, then add the bedrooms by adding names and photos. If a bedroom never appears in the same photo as another room, solve it in a file of its own with its own origin and place it by the shared wall.

## 3. Mark points
The full format of `measure.json` (`sizes`, `known`, `photos`) is at the top of `scripts/measure.py`.

For each room pick 2 to 4 photos from different corners. In each photo mark 8 to 20 points: `["0 H -D", 812, 143]` means the corner x=0, y=H, z=-D is at pixel (812, 143) of the full-size file.

Good points: where wall, wall and ceiling meet; door and window corners; edges of built-in furniture; corners of the pool; tile joints counted from a corner. Bad points: anything soft, cushions, curtains, the rim of a round table, things that may have been moved between photos.

Read the pixels from crops at full size, never from the small sheet, which is far too coarse. Crop 300 to 500 px round the corner, enlarge it, read the position, add the crop's offset. Several crops can go into one image to save looks.

Points must not all lie on one wall, and should cover the picture. Points of one real thing in several photos (same name) do more for the result than many points in a single photo.

## 4. Give the scale
Photos have no scale, so `known` needs at least two real sizes. Typical ones (check against the photo and the listing text first):

| thing | size | trust |
|---|---|---|
| king bed / queen / double / single mattress width | 1.83 (US, LK, IN) or 1.80 / 1.52 / 1.37 / 0.91 | ±0.03 |
| TV, 16:9: width × height | 32" 0.72 × 0.43, 43" 0.96 × 0.56, 50" 1.11 × 0.65, 55" 1.23 × 0.71 | ±0.01 when the listing names the size |
| inner door leaf | 2.04 to 2.10 high, 0.72 to 0.90 wide | ±0.04 |
| kitchen worktop height, depth | 0.90, 0.60 | ±0.03 |
| dishwasher, oven, hob width | 0.60 | ±0.01 |
| dining table, chair seat, sofa seat height | 0.75, 0.45, 0.42 | ±0.03 |
| standard tile | 0.60 or 0.30 | ±0.005 once you know which |
| light switch plate | 0.086 | ±0.003 |
| ceiling | 2.6 to 3.0 | ±0.2, weak |
| stair riser | 0.15 to 0.18 | ±0.015 |

A pool size in the listing text is good too. If the listing gives the floor area, use it as a last check.

## 5. Solve, look, repair
`python scripts/measure.py solve $R/villa` takes up to a minute and needs no guess of where the cameras stood. Then:

- Median error 3 to 8 px is good. Above 12 px something is wrong in that photo.
- A few points with 40 px or more: nearly always a wrong name or a misread pixel, not a bad solver. Look at `work/measure/PHOTO.jpg`: green is your mark, red is where the solution puts it.
- A lens far from the others (below 0.75 or above 1.3) without `"wide": true` means wrong marks, or a photo cropped off-centre (`"stretch": true`).
- A camera under the floor, in a wall or outside the room: leave that photo out of the measuring. Fine to use it for colours.
- Doors 2.3 m high or a worktop at 0.75 m: the scale is off, look at `known` again.

Two or three rounds are normal. Stop when the errors are good; more points hardly move the result after that.

## 6. Read off everything else
With `measured.json` ready, one click in one photo gives a position, as long as the surface it lies on is known:

    python scripts/measure.py on $R/villa 07 1290 1102 y=0  960 640 z=-D  1500 700 x=W
    python scripts/measure.py meet $R/villa 07:812,143 12:1604,220

`on` is for things standing on the floor or hanging on a wall; `meet` for free-standing things seen twice (lamps, fans). Read all furniture positions this way in one go. `flat` straightens a wall, picture or table top so you can measure on it or cut a texture from it.

## When there is too little
- A room with one photo: 8 points with two known sizes are enough for a usable single-photo solve.
- A room without any photo (often a second bathroom): leave its door closed in the tour. Never invent the room.
- Outside, beyond what photos show: only `around()` greenery and the sky.
