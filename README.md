# Villa 115 website

The website for Villa 115 (Nugegoda, Sri Lanka): a homepage (`index.html`) and a walkable 3D tour (`tour.html`) that runs in the browser with [three.js](https://threejs.org).

## Edit the homepage

| To change | Edit |
| --- | --- |
| WhatsApp number, email, Airbnb link, maximum guests | `src/home/config.js` |
| Three-day plans, floor plan notes, weather | `src/home/data.js` |
| Headlines, room cards, other text | `index.html` |
| Colours, fonts, layout | `src/home/home.css` |

The enquiry form sends nothing until a WhatsApp number or email is set in `config.js`. Link straight to a room in the tour with `tour.html#pool` (room ids are in `SPOTS` in `src/villa.js`).

## Run it

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes a static site to `dist/`. Upload that folder to any web host.

## What the 3D tour does

- **Walk**: drag to look, click or tap the floor to walk there, or use W A S D. Scroll or pinch to zoom.
- **Dollhouse**: the whole villa with the roof off.
- **Guided tour**: walks through every room with captions.
- **Compare photos** (18 listing photos): puts the 3D camera where the photographer stood and lets you wipe between the listing photo and the model.
- **Plan**: a floor plan drawn from the same measurements. Select a room to go there.

## Visual levels

Every graphics upgrade sits behind one number, LEVEL. Press 0 to 8 while the tour is open, or add `?level=N` to the address. 8 is the full look and the default. 0 is the original look.

To save frozen screenshots into `shots/` (needs Playwright):

```bash
npm run shot -- --at pool --level 0,1 --sheet
```

`tools/shot.mjs` lists the other options.

## How accurate it is

There is no published floor plan, so the layout was measured from the listing photos:

1. Room corners, tile joints and furniture edges were matched across 20 photos, and the camera positions and room dimensions were solved together (`tools/ba.py`, `bed.py`, `ext.py`). In the living area the solved points land about 3–10 pixels from where they appear in the 1920-pixel photos.
2. Overall size comes from two known objects in the listing: the 72-inch beds and the 43-inch TV. Expect sizes to be within about 5% of the real ones.

Photos 32 and 33 are left out of **Compare photos** because their solved camera positions landed inside a curtain and a wall. Doors to the bedrooms and baths are modelled open so you can walk through, though some photos show them closed.

Parts the photos do not show are estimates: the exact position of bath 2, the laundry end of the hallway, wall thicknesses, most of the upper unit, and the road beyond the driveway. To correct a dimension, edit `tools/scene.py`, then re-bake and export.

## How the model is made

| Step | Script |
| --- | --- |
| Solve cameras and dimensions | `tools/ba.py`, `bed.py`, `ext.py`, `gar.py` |
| Cut flat textures from photos (art, stone, teak, mats) | `tools/rect.py`, `tex.py`, `tex2.py`, `tex3.py` |
| Build the villa in Blender | `tools/scene.py`, `uv.py`, `sub.py`, `miss.py`, `patch.py` |
| Path-trace the lighting | `tools/bake.py`, `bake2.py`, `bake4.py` |
| Write `public/assets` | `tools/export.py`, `assets.py` |

The Python scripts need Blender's `bpy` module, NumPy, OpenCV and Pillow, plus the listing photos. They hold absolute paths from the machine they ran on, so change those before re-running. The website itself does not need any of them.

## Photos

`public/photos` holds the Airbnb listing photos used by **Compare photos**, and some textures in the model are cut from them. Make sure you have the right to use them before publishing the site.
