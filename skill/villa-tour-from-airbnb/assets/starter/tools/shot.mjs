// Pictures of the tour, frozen at one exact moment. Run `npm run build` first.
// npm run shot -- [--at living,pool] [--out work/shots] [--size 1600x900] [--phone] [--jobs 3]      every stop when --at is left out
// npm run shot -- --photos all|07,12     next to the real photos, from the same place (needs villa/measured.json) -> work/compare
// Needs: npm i --no-save playwright sharp
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { preview } from 'vite';
import { createRequire } from 'node:module';
const need = (...from) => { for (const p of from) try { return createRequire(import.meta.url)(p); } catch {} throw new Error('npm i --no-save ' + from[0]); };
const { chromium } = need('playwright', '/opt/node-tools/node_modules/playwright');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, phone = process.argv.includes('--phone'), photos = arg('photos'), root = new URL('../', import.meta.url).pathname;
const { villa } = JSON.parse(readFileSync(root + 'src/model.json')), out = arg('out', photos ? 'work/compare' : 'work/shots'), size = arg('size', phone ? '390x700' : '1280x720').split('x').map(Number); mkdirSync(out, { recursive: true });
let jobs;
if (photos) { // the real photo on the left, the tour on the right
  const cams = JSON.parse(readFileSync(root + 'villa/measured.json')).cameras, files = readdirSync(root + 'villa/photos');
  jobs = Object.entries(cams).filter(([k]) => photos === 'all' || photos.split(',').some(p => k === p || k.startsWith(p + '-'))).map(([name, c]) => { const k = 800 / Math.max(c.w, c.h); return { name, o: { cam: c }, size: [Math.round(c.w * k), Math.round(c.h * k)], photo: root + 'villa/photos/' + files.find(f => f.replace(/\.\w+$/, '') === name) }; });
} else jobs = arg('at', villa.spots.map(s => s.id).join()).split(',').map(at => ({ name: at + (phone ? '-phone' : ''), o: { at }, size }));
const sharp = photos && need('sharp'), server = await preview({ root, preview: { port: 0 }, logLevel: 'error' }), url = `http://localhost:${server.httpServer.address().port}/tour.html?hq`, lanes = Math.min(+arg('jobs', 3), jobs.length), todo = [...jobs];
const lane = async () => { // each lane is its own browser: without a graphics card the pictures are drawn by the processor
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: phone, hasTouch: phone })).newPage(); page.setDefaultTimeout(400000); page.on('pageerror', e => { console.error('  ! ' + e.message); }); page.on('console', m => { if (m.type() === 'error') console.error('  ! ' + m.text().slice(0, 1500)); });
    await page.goto(url); await page.waitForSelector('html[data-ready="1"]', { state: 'attached' }); await page.addStyleTag({ content: 'body>*:not(#view){display:none!important}' });
    for (let j; j = todo.shift();) {
      if (!phone) await page.setViewportSize({ width: j.size[0], height: j.size[1] }); await page.evaluate(o => __villa.still(o), j.o); const png = await page.screenshot({ path: photos ? undefined : `${out}/${j.name}.png` });
      if (photos) { const [w, h] = j.size, real = await sharp(j.photo).resize(w, h, { fit: 'fill' }).toBuffer(), mean = async b => (await sharp(b).stats()).channels.slice(0, 3).map(c => c.mean), a = await mean(real), b = await mean(png); await sharp({ create: { width: w * 2 + 8, height: h, channels: 3, background: '#fff' } }).composite([{ input: real, left: 0, top: 0 }, { input: png, left: w + 8, top: 0 }]).jpeg({ quality: 88 }).toFile(`${out}/${j.name}.jpg`); console.log(j.name, 'average colour, photo', a.map(Math.round).join(), 'tour', b.map(Math.round).join()); } else console.log(j.name);
    }
  } finally { await browser.close(); }
};
try { await Promise.all(Array.from({ length: lanes }, lane)); } finally { await server.close(); }
