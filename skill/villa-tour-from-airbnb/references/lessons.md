# Lessons from the first villa

What cost time or went wrong, and what to do instead. The starter already contains the fixes marked ✔; the rest is about how to work.

## Ways of working that saved the most time
- **Do it in one go.** The owner of the first villa found approval after every step tiring. Ask everything once at the start, then work through to a preview link, with a one-line update now and then.
- **Shape first, beauty last.** Sizes → openings → colours → furniture → plants → final bake. Every time the order was broken, work was done twice.
- **Draft bakes until the end.** A final bake of an unfinished model is the biggest waste of time there is.
- **Run long things in the background and side by side:** final bake while writing the homepage, one browser per screenshot. But not a bake and screenshots together on 4 cores: both crawl.
- **Batch your looking.** One overview sheet instead of ten single pictures.
- **Trust the data path.** Every piece is placed once in `villa.py`. When the plan, mirrors or lights need the same number again, read it, never type it a second time.

## Measuring
- Pixels read from small pictures are not exact enough. Crop at full size first.
- One wrong name on a point bends the entire villa. Look at the worst points before adding more.
- Two photos gave cameras inside a wall (edited or cropped pictures). Leaving them out was right; forcing them in was not.
- Photos alone give no scale. The 72-inch bed and the 43-inch TV set it for the first villa.
- Every camera position had to be guessed by hand first. ✔ `measure.py` finds them itself; on the first villa's points it gave the same rooms within about 2%.

## Model and light
- Doorways kept a paper-thin skin of wall, so visitors could not walk through. ✔ Openings snap to the wall faces; `bake.py` warns about rooms that cannot be reached.
- Walls made of many patches showed patches in the light. ✔ Each wall is baked as one piece.
- The sun counted twice (baked and live). ✔ Only its bounce is baked.
- Furniture corners inside other things baked black. ✔ Repaired from their neighbours.
- Thin lines of daylight at wall joints and round the front door. ✔ Caps and a dark seal.
- Walls lying in the same place flickered. ✔ Draw order; still, never put two surfaces exactly on each other: lift one by 2 mm.
- Pale or dark lines in corners, specks along skirting, lumpy cupboard doors. ✔ Pixels at the border of a surface and behind furniture are thrown away and repaired from the same surface. Never fill them from the neighbouring piece in the light picture.
- An open door leaf or a lounger in front of a stop ruins that view. Look at every stop, not only the living room.
- Full samples everywhere took far too long. ✔ The normal bake uses about a third of them and denoises; `--best` is still there.

## Look
- Cutting large textures from photos looked real up close and wrong from afar (repeating stains, mirrored grain). Recipes with photo-picked colours were better.
- White walls were too yellow until each room got its own white balance from its photos.
- A change that nobody sees in half a second is too weak; one that is noticed as an effect is too strong. Film grain, bloom and rays belong to the second kind quickly.
- Every effect must stop in reduced motion and be lighter on phones.

## Features the owner removed again
Dollhouse view, guided tour, photo comparison button, before/after switch, evening mode, rain. They made the page heavy and the bar confusing. Do not add them unless asked. What stayed: walk, room buttons, floor plan.

## Website
- Slow start: big model loaded with the page. ✔ The tour loads on click, phones get half-size pictures, files are compressed and cached for good.
- Link previews had no picture because the address was relative. ✔ Filled in at build time on Vercel.
- Screenshots of an old build after a failed build: always read the end of the build output before looking at pictures.
- Sideways scrolling at 320 and 768 wide. ✔ `npm run check` tests six widths.

## Tools and network
- A host that is not allowed shows up as a refused connection, not as a broken site. Ask for all hosts at once at the start: `www.airbnb.com`, `a0.muscache.com`, later the site's `*.vercel.app` address.
- Airbnb photos come up to 2560 px wide with `?im_w=2560`. The normal page shows much smaller ones.
- Blender comes from PyPI as `bpy` and needs exactly the Python version it was built for. ✔ `setup.sh` handles it. No display needed.
- Without a graphics card a screenshot takes half a minute to two minutes. That says nothing about speed for visitors. Say honestly that it was not tested on a real phone unless it was.
- Everything not pushed is lost when the cloud machine is recycled. Commit after every milestone.

## Honesty
It is a real rental and people pay money because of what they see. No furniture, rooms, views or features that do not exist; no enlarged pool; no hidden neighbours who are visible in the photos. What the photos do not show stays closed or plain, and the owner is told about it.
