// Turns src/home/site.js into the HTML of the homepage and the head of the tour page. Runs while building (vite.config.js).
// This is a starting layout. Change the order, sizes and sections so that they suit the villa; keep the ids that home.js uses.
import { existsSync, readFileSync } from 'node:fs';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function render(site, model, root) {
  const s = site, t = s.theme, V = model.villa;
  const file = `${root}/public/photos/sizes.json`, sizes = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
  const img = (p, wide, first) => { const z = sizes[p.photo]; if (!z) console.warn(`  ! photo ${p.photo} is not in public/photos yet: node tools/photos.mjs`); return `<img ${first ? 'fetchpriority="high"' : 'loading="lazy"'} src="/photos/${p.photo}.webp"${z ? ` srcset="/photos/${p.photo}-s.webp ${z[2]}w, /photos/${p.photo}.webp ${z[0]}w" sizes="${wide}" width="${z[0]}" height="${z[1]}"` : ''} alt="${esc(p.alt)}">`; };
  const size = id => { const r = V.rooms.find(r => r.id === id); if (!r) return ''; const b = r.boxes.reduce((a, q) => [Math.min(a[0], q[0]), Math.max(a[1], q[1]), Math.min(a[2], q[2]), Math.max(a[3], q[3])], [1e9, -1e9, 1e9, -1e9]); return `${(b[1] - b[0]).toFixed(1)} × ${(b[3] - b[2]).toFixed(1)} m`; };
  const stop = r => V.spots.find(({ p }) => Math.abs(p[1] - r.y) < 1.2 && r.boxes.some(b => p[0] > b[0] && p[0] < b[1] && p[2] > b[2] && p[2] < b[3]));
  const links = [['villa', 'The villa'], ['rooms', 'Rooms'], ['tour', '3D tour'], ['plan', 'Floor plan'], s.near?.length && ['near', 'Nearby'], s.season && ['season', 'When to come']].filter(Boolean), nav = links.map(([a, n]) => `<a href="#${a}">${n}</a>`).join('');
  const icon = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='${t.accent}'/><text x='16' y='23' text-anchor='middle' font-family='sans-serif' font-weight='600' font-size='20' fill='#fff'>${esc(s.name[0])}</text></svg>`)}`;
  const head = (title, tour) => `<title>${esc(title)}</title>
<meta name="description" content="${esc(s.description)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(s.description)}"><meta property="og:type" content="website"><meta property="og:image" content="/photos/${tour ? s.tour.photo : s.hero.photo}.webp">
<meta name="theme-color" content="${tour ? t.night : t.page}">
<link rel="icon" href="${icon}">
<style>:root{--page:${t.page};--raised:${t.raised};--card:${t.card};--ink:${t.ink};--soft:${t.soft};--muted:${t.muted};--accent:${t.accent};--accent-deep:${t.accentDark};--night:${t.night};--line:${t.ink}24;--sans:${t.font};--r:${t.corner};--focus:${s.hero.focus};--focus-phone:${s.hero.focusPhone || s.hero.focus}}</style>`;
  const body = `<a class="skip" href="#villa">Skip to content</a>
<header class="nav" id="nav"><div class="wrap">
  <a class="brand" href="#top">${esc(s.name)}</a>
  <nav id="links" aria-label="Main">${nav}</nav>
  <a class="btn small" href="#stay">Ask about dates</a>
  <button class="menu" id="menu" aria-expanded="false" aria-controls="links">Menu</button>
</div></header>
<main id="top">
<section class="hero">${img(s.hero, '100vw', true)}
  <div class="wrap"><h1>${esc(s.hero.head)}</h1>
    <div class="heroSide"><p>${esc(s.hero.text)}</p><div class="actions"><a class="btn light" href="#stay">Ask about dates</a><a class="btn ghost" href="#tour">Walk through in 3D</a></div></div></div>
</section>
<section class="sec" id="villa"><div class="wrap">
  <div class="split"><h2 class="say">${esc(s.about.head)}</h2><dl class="spec">${s.about.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>
  <div class="pair">${s.about.photos.map((p, i) => `<figure class="w${i % 2 ? 5 : 7}">${img(p, '(max-width:760px) 100vw, 60vw')}<figcaption>${esc(p.caption)}</figcaption></figure>`).join('')}</div>
</div></section>
<section class="sec" id="rooms"><div class="wrap">
  <div class="head"><h2>The rooms</h2><p class="lead">${esc(s.roomsText)}</p></div>
  <div class="rooms">${s.rooms.map(r => `<a class="room w${r.width || 6}" href="./tour.html#${r.at}"><span class="ph">${img(r, '(max-width:760px) 100vw, 60vw')}</span>${size(r.room) ? `<span class="dim">${size(r.room)}</span>` : ''}<h3>${esc(r.name)}</h3><p>${esc(r.text)}</p><span class="go">See it in 3D</span></a>`).join('')}</div>
</div></section>
<section class="sec tour" id="tour">
  <div class="wrap head"><h2>Walk through it before you book</h2><p class="lead">Drag to look around, tap the floor to walk there, or pick a room.</p></div>
  <div class="tourBox" id="tourBox">${img(s.tour, '100vw')}<a class="btn light tourStart" id="tourStart" href="./tour.html">Start the 3D tour</a></div>
  <p class="wrap fine tourNote"><span>The tour is a 3D model made from the photos.${model.size ? ` It loads about ${model.size.big} MB the first time, or ${model.size.phone} MB on a phone.` : ''}</span><span class="tourLinks"><button type="button" id="tourClose" hidden>Close the tour</button><a href="./tour.html">Open it on a full page</a></span></p>
</section>
<section class="sec" id="plan"><div class="wrap">
  <div class="head"><h2>Floor plan</h2><p class="lead">Pick a room on the plan or in the list to stand in it in 3D.</p></div>
  <div class="planGrid"><div class="planBox"><div class="levels" id="levels" hidden></div><svg id="planSvg" class="plan"></svg></div>
  <ul class="planList">${V.rooms.map(r => { const at = stop(r); return at ? `<li><a href="./tour.html#${at.id}"><strong>${esc(r.name)}</strong><span class="num">${size(r.id)}</span></a></li>` : ''; }).join('')}</ul></div>
  <p class="fine">Measured from photos, so all sizes on this page are approximate.</p>
</div></section>
${s.near?.length ? `<section class="sec" id="near"><div class="wrap"><div class="head"><h2>Nearby</h2></div><dl class="near">${s.near.map(([n, d, x]) => `<div><dt>${esc(n)}</dt><dd class="num">${esc(d)}</dd><dd>${esc(x)}</dd></div>`).join('')}</dl></div></section>` : ''}
${s.season ? `<section class="sec" id="season"><div class="wrap"><div class="head"><h2>${esc(s.season.head)}</h2><p class="lead">${esc(s.season.text)}</p></div>
  <div class="seasonGrid"><div><div class="bars" id="bars" role="group" aria-label="Average rainfall by month"></div><p class="fine legend"><span><i class="k"></i>Drier months</span><span>${esc(s.season.source)}</span></p></div><div class="month" id="month" aria-live="polite"></div></div></div></section>` : ''}
<section class="sec" id="stay"><div class="wrap stay"><div class="stayMain">
    <h2>Ask about dates</h2><p class="lead">Tell us when you would like to come and how many you are. We will reply with availability and the price.</p>
    <form class="form" id="form">
      <label class="field wide"><span>Arrival</span><input type="date" name="date" id="date" required></label>
      ${[['nights', 'Nights', 3], ['guests', 'Guests', Math.min(2, s.maxGuests)]].map(([id, n, v]) => `<div class="field"><span id="${id}L">${n}</span><div class="step"><button type="button" data-step="${id}" data-d="-1" aria-label="Fewer ${id}">−</button><output id="${id}" aria-labelledby="${id}L">${v}</output><button type="button" data-step="${id}" data-d="1" aria-label="More ${id}">+</button></div></div>`).join('')}
      <label class="field wide"><span>Your name</span><input type="text" name="name" id="name" autocomplete="name" required></label>
      <button class="btn wide" type="submit">Send the question</button><p class="fine wide" id="formNote" role="status"></p>
    </form></div>${img(s.photo, '(max-width:760px) 100vw, 40vw')}</div></section>
</main>
<footer class="footer"><div class="wrap"><div class="footGrid"><div><a class="brand" href="#top">${esc(s.name)}</a><p>${esc(s.place)}</p></div><nav aria-label="Look around">${nav}</nav><nav aria-label="Contact" id="contact"></nav></div></div></footer>`;
  return { home: { head: head(s.title), body }, tour: { head: head(`${s.name}: 3D tour`, true) }, name: esc(s.name) };
}
