// Checks the finished website in a real browser. Run `npm run build` first.
// npm run check              homepage at six widths, the tour inside it, loading, walking, floor plan, reduced motion, sizes, missing files
// npm run check -- --url https://...      the same for a published address
// Pictures go to work/check. Needs: npm i --no-save playwright
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';
const { chromium } = (() => { for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) try { return createRequire(import.meta.url)(p); } catch {} throw new Error('npm i --no-save playwright'); })();
const root = new URL('../', import.meta.url).pathname, i = process.argv.indexOf('--url'), out = root + 'work/check'; mkdirSync(out, { recursive: true });
const server = i < 0 && await preview({ root, preview: { port: 0 }, logLevel: 'error' }), url = i < 0 ? `http://localhost:${server.httpServer.address().port}/` : process.argv[i + 1].replace(/\/?$/, '/'); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(ok ? '  ok ' : '  !! ', t); }, gl = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const watch = (page, name) => { page.setDefaultTimeout(400000); page.on('pageerror', e => say(false, `${name}: ${e.message}`)); page.on('response', r => r.status() >= 400 && say(false, `${name}: ${r.status()} ${r.url()}`)); };
const home = async () => {
  const b = await chromium.launch(); try {
    await Promise.all([320, 390, 768, 1024, 1440, 1920].map(async w => {
      const p = await b.newPage({ viewport: { width: w, height: w < 700 ? 800 : 900 } }); watch(p, 'homepage ' + w); await p.goto(url); await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } scrollTo(0, 0); }); await p.waitForLoadState('networkidle');
      const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, lost: [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.src), alt: [...document.images].filter(i => !i.alt).length, h1: document.querySelectorAll('h1').length, small: [...document.querySelectorAll('a,button,input')].filter(e => { const q = e.getBoundingClientRect(); return q.width && innerWidth < 700 && q.height < 24; }).length, text: document.body.innerText }));
      say(r.over <= 0, `homepage ${w}: nothing sticks out sideways`); say(!r.lost.length, `homepage ${w}: all pictures load ${r.lost.join(' ')}`); if (w === 1440) { say(!r.alt && r.h1 === 1, 'every picture is described, one main heading'); say(!/lorem|example villa|undefined|NaN|\[object|What a guest sees|One line about|only be about this villa/i.test(r.text), 'no example text is left'); }
      await p.screenshot({ path: `${out}/home-${w}.png`, fullPage: true }); await p.close();
    }));
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); watch(p, 'form'); await p.goto(url); say(await p.locator('#planSvg .rm').count() > 1, 'floor plan is drawn'); await p.locator('[data-step=guests][data-d="-1"]').click(); await p.close();
  } finally { await b.close(); }
};
const tour = async phone => {
  const name = phone ? 'tour on a phone' : 'tour', b = await chromium.launch({ args: gl }); try {
    const c = await b.newContext(phone ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 640 }, reducedMotion: 'reduce' }), p = await c.newPage(); watch(p, name); let bytes = 0; const cdp = await c.newCDPSession(p); await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
    await p.goto(url + 'tour.html'); await p.waitForSelector('html[data-ready="1"]', { state: 'attached' }); say(bytes < (phone ? 6e6 : 11e6), `${name}: ready after loading ${(bytes / 1e6).toFixed(1)} MB`);
    const r = await p.evaluate(async phone => { const v = window.__villa, at = [], wait = ms => new Promise(r => setTimeout(r, ms)); if (phone) return { ok: 1 };
      for (const s of v.SPOTS) { v.visit(s); await wait(1200); for (let i = 0; i < 40 && v.walking; i++) await wait(250); at.push([s.id, Math.hypot(v.me.x - s.p[0], v.me.z - s.p[2])]); } return { at }; }, phone);
    if (r.at) for (const [id, d] of r.at) say(d < 0.6, `${name}: room button "${id}" goes there (${d.toFixed(2)} m away)`);
    say(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing sticks out sideways`); await p.screenshot({ path: `${out}/${phone ? 'tour-phone' : 'tour'}.png` });
  } finally { await b.close(); }
};
const inside = async () => { // the button on the homepage opens the tour in the page itself
  const b = await chromium.launch({ args: gl }); try {
    const p = await b.newPage({ viewport: { width: 1000, height: 640 }, reducedMotion: 'reduce' }); watch(p, 'tour in the homepage'); await p.goto(url); await p.locator('#tourStart').click();
    const f = await (await p.waitForSelector('#tourBox iframe')).contentFrame(); await f.waitForSelector('html[data-ready="1"]', { state: 'attached' }); say(true, 'homepage: the button starts the tour inside the page');
    await p.screenshot({ path: out + '/tour-inside.png' }); await p.locator('#tourClose').click(); say(await p.locator('#tourStart').isVisible() && !await p.locator('#tourBox iframe').count(), 'homepage: closing the tour brings the picture back');
  } finally { await b.close(); }
};
if (i < 0) { const all = readdirSync(root + 'dist', { recursive: true }).map(f => root + 'dist/' + f).filter(f => statSync(f).isFile()), mb = all.reduce((n, f) => n + statSync(f).size, 0) / 1e6; say(mb < 40, `whole website ${mb.toFixed(1)} MB in ${all.length} files`); say(existsSync(root + 'public/photos/tour.webp'), 'cover picture of the tour is there'); }
await Promise.all([home(), tour(false), tour(true), inside()]); if (server) await server.close(); console.log(bad ? `${bad} problem${bad > 1 ? 's' : ''}` : 'All good'); process.exit(bad ? 1 : 0);
