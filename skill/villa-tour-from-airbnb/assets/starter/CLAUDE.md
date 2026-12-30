# Villa website with a walkable 3D tour

Homepage (`index.html`) and tour (`tour.html`). `npm run dev` to run, `npm run build` to build, `npm run check` to test. Made with the skill `villa-tour-from-airbnb`.

- `villa/villa.py`: the villa. Every room, thing, colour, plant and stop is written here once. Everything else is made from it
- `villa/kit.py`, `villa/textures.py`: the building parts and the surfaces it uses. `villa/bake.py`: bakes the light (`--draft`, `--only room`, `--data`)
- `npm run pack`: turns the bake in `work/` into `public/villa/` and `src/model.json`. Do not edit those by hand
- `src/look.js`: brightness and tint per room, only where the automatic values do not match the photos
- `src/home/site.js`: all words, colours and photos of the website. `src/home/page.js`: the layout
- `src/main.js` camera, controls and the frame loop · `world.js` loading, exposure, glass, mirrors, sky · `surfaces.js` materials · `sun.js` sunlight and shadows · `ao.js` small shadows · `reflect.js` floor mirror and water · `air.js` haze and rays · `motion.js` breeze, fans, dust · `film.js` last tone and colours · `greenery.js` plants · `nav.js` walking · `plan.js` floor plan
- `npm run shot`: a picture of every stop. `npm run shot -- --photos all`: beside the real photos

Rules: it is a real rental, so never add rooms, furniture, views or features it does not have. Always daytime. Never `Math.random` or the clock for visuals, only `rng(seed)` and `time`. Redraw only when something moves (`wake()`). Respect reduced motion (`calm`). Lighter on phones (`PHONE`).
