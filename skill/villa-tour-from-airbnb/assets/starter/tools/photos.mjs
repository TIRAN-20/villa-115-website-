// Makes the website photos: a full and a small WebP of each, and sizes.json, which the page needs.
//   npm i --no-save sharp
//   node tools/photos.mjs villa/photos 07,12,15 --hero 07      photos 07, 12 and 15; 07 is also the first picture and the loading screen
//   node tools/photos.mjs --tour work/shots/living.png          the cover of the 3D tour, from a real screenshot
//   node tools/photos.mjs FOLDER                                every numbered photo in it, e.g. enhanced ones that came back
// Only the number at the start of a file name counts: 07-living-room.jpg becomes public/photos/07.webp and 07-s.webp.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? null : a.splice(i, 2)[1]; }, hero = opt('hero'), tour = opt('tour'), [from, only] = a, OUT = new URL('../public/photos/', import.meta.url).pathname, list = OUT + 'sizes.json';
mkdirSync(OUT, { recursive: true }); const sizes = existsSync(list) ? JSON.parse(readFileSync(list)) : {};
async function make(file, id) {
  const base = await sharp(file).rotate().toBuffer({ resolveWithObject: true }), tall = base.info.height > base.info.width, one = (w, name, q) => sharp(base.data).resize({ width: w, withoutEnlargement: true }).webp({ quality: q, effort: 5, smartSubsample: true }).toFile(`${OUT}${name}.webp`);
  const [big, small] = await Promise.all([one(tall ? 1440 : 2400, id, 80), one(tall ? 720 : 960, id + '-s', 78)]); sizes[id] = [big.width, big.height, small.width]; console.log(id, `${big.width} × ${big.height}`, Math.round(big.size / 1000), 'kB, small', Math.round(small.size / 1000), 'kB');
}
if (from) {
  const files = readdirSync(from).filter(f => /^\d\d\b.*\.(jpe?g|png|webp)$/i.test(f)), want = only && only.split(',');
  for (const n of want || []) if (!files.some(f => f.startsWith(n))) console.error('  ! no photo', n);
  const first = hero || (existsSync(OUT + 'hero.txt') ? readFileSync(OUT + 'hero.txt', 'utf8').trim() : ''); if (hero) writeFileSync(OUT + 'hero.txt', hero + '\n');
  for (const f of files) { const id = f.slice(0, 2); if (!want || want.includes(id)) await make(`${from}/${f}`, id); if (id === first) await make(`${from}/${f}`, 'hero'); }
}
if (tour) await make(tour, 'tour');
writeFileSync(list, JSON.stringify(sizes) + '\n');
