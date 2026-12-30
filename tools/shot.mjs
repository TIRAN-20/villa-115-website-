// Screenshots of the tour, frozen at an exact moment, at any LEVEL.
//   npm run shot -- --at pool --level 0,1          one stop, two levels
//   npm run shot -- --at all --level 1 --sheet     every stop, plus one contact sheet
//   npm run shot -- --photo 6 --level 0,8          a Compare photos camera, cropped to the photo
//   npm run shot -- --doll --time 4                dollhouse; --time is seconds of pool-water animation
//   npm run shot -- --at bed1 --level 4 --ao       only the small shadows, black on white
// Also: --look x,z,yaw,pitch  --size 1280x720  --scale 2  --out folder
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const CHECK = ['living', 'kitchen', 'pool', 'bed1', 'bath1', 'garden', 'arrive'];
const opt = {}; const argv = process.argv.slice(2);
argv.forEach((a, i) => { if (a.startsWith('--')) { const v = argv[i + 1]; opt[a.slice(2)] = v === undefined || v.startsWith('--') ? true : v; } });
const list = v => v === undefined || v === true ? [] : String(v).split(',');
const [w, h] = (opt.size || '1280x720').split('x').map(Number), out = opt.out || 'shots', time = +(opt.time || 0);
const levels = opt.level === undefined ? [0] : list(opt.level).map(Number);

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.error('This script needs Playwright. Run: npm i --no-save playwright && npx playwright install chromium'); process.exit(1); }

const server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +(opt.scale || 1) });
  page.setDefaultTimeout(180000); page.on('pageerror', e => { failed = true; console.error('Page error:', e.message); });
  page.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver Message|favicon|404/.test(m.text())) console.warn('Page:', m.text()); });
  await page.goto(`http://localhost:${server.httpServer.address().port}/tour.html?skip&hq&level=${levels[0]}`);
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached' });
  await page.addStyleTag({ content: 'body>*:not(#view){display:none!important}' });

  const views = [];
  for (const a of list(opt.at)) for (const id of a === 'all' ? await page.evaluate(() => __villa.SPOTS.map(s => s.id)) : a === 'check' ? CHECK : [a]) views.push([id, { at: id }]);
  for (const p of list(opt.photo)) for (const id of p === 'all' ? await page.evaluate(() => __villa.SHOTS.map(s => s.id)) : [p]) views.push(['photo' + id, { photo: +id }]);
  if (opt.look) { const [x, z, yaw = 0, pitch = 0] = list(opt.look).map(Number); views.push(['look', { x, z, yaw, pitch }]); }
  if (opt.doll) views.push(['doll', { doll: true }]);
  if (!views.length) for (const id of CHECK) views.push([id, { at: id }]);

  mkdirSync(out, { recursive: true }); const made = [];
  for (const [name, view] of views) for (const level of levels) {
    const r = await page.evaluate(o => __villa.still(o), { ...view, level, time, ao: !!opt.ao }), file = `${out}/${name}_L${level}${opt.ao ? '_ao' : ''}.png`;
    await page.screenshot({ path: file, ...(r && { clip: { x: Math.round(r.x), y: Math.round(r.y), width: Math.floor(r.w), height: Math.floor(r.h) } }) });
    made.push([`${name}, level ${level}`, file]); console.log(file);
  }
  if (opt.sheet) {
    const cols = levels.length > 1 ? levels.length : Math.min(3, made.length), p2 = await browser.newPage({ viewport: { width: cols * 640 + 8, height: 400 }, deviceScaleFactor: 1 });
    await p2.setContent(`<style>body{margin:4px;background:#1c201a;color:#fff;font:15px sans-serif;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px}figure{margin:0}img{width:100%;display:block}figcaption{padding:4px 0 6px}</style>` +
      made.map(([t, f]) => `<figure><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><figcaption>${t}</figcaption></figure>`).join(''), { waitUntil: 'load' });
    writeFileSync(`${out}/sheet.png`, await p2.screenshot({ fullPage: true })); console.log(`${out}/sheet.png`);
  }
} finally { await browser.close(); await server.close(); }
process.exit(failed ? 1 : 0);
