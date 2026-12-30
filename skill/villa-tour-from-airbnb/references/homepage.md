# The homepage

Working base: `src/home/site.js` (all words, colours, photos) → `src/home/page.js` (layout) → `src/home/home.css`. The build fills `index.html` and `tour.html` from them. Rooms, sizes and the floor plan come from the 3D model.

The base is quiet on purpose. Filling in `site.js` gives a correct page; it becomes good when it could only belong to this villa. If an `unslop` skill is available, run it on the page in "just do it" mode after step 4. The design rules below are adapted from "unslop" by Damir Sokolovsky (@heydamir), CC BY 4.0; keep this credit.

The owner of the first villa rejected a design with a cream background, a serif headline, terracotta accents, coloured words in headlines, small numbered capital labels, pill buttons and a hero that hijacked scrolling: "looks like AI". Start from the photos instead.

## 1. Decide five things first
- **What it is:** one plain sentence with a fact in it.
- **Character:** two or three concrete words from the photos ("dark concrete, wet leaves, brass"). Not "luxury, modern, serene": those fit every villa.
- **Accent:** one colour taken from a real thing in the villa (pool tile, front door, shutters). `pick()` it, darken it until white text on it reaches 4.5:1.
- **Greys:** tinted slightly towards the same world. Nearly neutral. No cream by habit.
- **Signature:** one small detail only this villa has a reason for, used in one or two places. (The first villa: measuring lines under the photos, because everything was measured.) The base keeps those lines as an example; replace them when something fits this villa better.

Choose one typeface from `@fontsource-variable/*` that suits the character, weights 400 to 600, and change both `@import` lines. Do not reuse the first villa's Instrument Sans plus green for every villa.

## 2. Photos do the work
- Hero: the one photo that makes somebody want to be there, filling the first screen, with a calm part where the text sits. Set `focus` and `focusPhone` so that the subject survives the crop on phones.
- Choose 8 to 14 photos, each showing something new. Not three of the same corner.
- `node tools/photos.mjs villa/photos 07,12,15 --hero 07` makes the web sizes. The number is the photo's number in `villa/photos`. The hero is also the loading screen of the tour.
- Cover of the tour: a real picture of the tour. `npm run shot -- --at STOP --size 1920x1080`, then `node tools/photos.mjs --tour work/shots/STOP.png`. Never a photo there: people should see what they get.

## 3. Words
- Facts only from the listing, the photos or the owner. No invented distances, awards, reviews or "loved by guests". Guest reviews and the host's name are not ours to copy without asking.
- Write new text; do not paste the listing's description. Short, concrete, what one sees and does there. No "nestled", "oasis", "escape", "unwind", "elevate", "seamless". No exclamation marks. Headlines without a full stop.
- Sizes are measured from photos: the page says "approximate". The tour is called a 3D model, not a video or a scan.
- Nearby places and climate only from the listing or a checked source, else leave the section out (`near: []`, `season: null`).
- Prices, availability and a booking button only when the owner gives the way to book. Until then the form says it is not open yet; nothing pretends to send.

## 4. Layout
- Spacing on a 4 px grid, equal things equal size, less space inside a group than between groups.
- One filled button style, one accent, thin lines instead of boxes and shadows. No gradients, glows, glass, badges, emoji or icons as decoration, no capital-letter labels.
- Vary the rhythm: a wide photo beside a narrow one, not three equal cards. Change the order of the sections in `page.js` when the villa asks for it: a sea-view villa shows the view before the rooms.
- Movement: colour changes on hover, nothing that floats, loops or takes over the scroll.
- The tour loads only after a click, inside the page. On its own page it opens straight away.

## 5. Check like a guest
Look at 1440 and 390 wide pictures from `npm run check` yourself. Would the page still make sense with another villa's name on it? Then the first screen and the headline are not specific enough yet. Can somebody say after five seconds where it is, how many people fit and how to ask for dates?
