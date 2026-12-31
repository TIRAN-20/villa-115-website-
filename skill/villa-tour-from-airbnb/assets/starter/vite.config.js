import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import SITE from './src/home/site.js';
import { render } from './src/home/page.js';

// One short code for everything in public/villa. It changes when a file there changes, so browsers can keep the files for good.
const dir = new URL('./public/villa/', import.meta.url), hash = createHash('sha1');
if (!existsSync(dir) || !existsSync(new URL('./src/model.json', import.meta.url))) { console.error('\n  No 3D model yet. Run villa/villa.py, then villa/bake.py --draft, then npm run pack.\n'); process.exit(1); }
for (const f of readdirSync(dir, { recursive: true }).map(String).sort()) if (/\.\w+$/.test(f)) hash.update(f.replace(/\\/g, '/')).update(readFileSync(new URL(f, dir)));
const version = hash.digest('hex').slice(0, 10);

// Link previews (WhatsApp, Facebook) need the full address of the picture. Vercel gives the site's address while building.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const previews = { name: 'link-previews', transformIndexHtml: { order: 'post', handler: html => site ? html.replace(/(<meta property="og:image" content=")[./]*/, `$1https://${site}/`) : html } };

// The words and colours in src/home/site.js become real HTML here, so search engines and slow phones get them at once.
const page = { name: 'page', transformIndexHtml: { order: 'pre', handler: (html, { filename }) => { const p = render(SITE, JSON.parse(readFileSync(new URL('./src/model.json', import.meta.url))), import.meta.dirname), of = filename.endsWith('tour.html') ? p.tour : p.home; return html.replace('<!--head-->', () => of.head).replace(/<!--body[^]*?-->/, () => of.body || '').replaceAll('__VILLA__', () => p.name); } } };

export default defineConfig({
  root: import.meta.dirname,
  base: './', // relative, so the build works from any folder
  define: { __FILES__: JSON.stringify(version) },
  plugins: [page, previews],
  build: { chunkSizeWarningLimit: 1200, rollupOptions: { input: { home: 'index.html', tour: 'tour.html' } } },
});
