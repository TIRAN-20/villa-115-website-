import { ROOMS } from '../villa.js';
import { LINE, VILLA, NUM } from './title.js';
import { DAYS, PINS, MONTHS } from './data.js';
import { CONTACT, MAX_GUESTS } from './config.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- hero: the photo shows through the title, then the title opens around it ----------
const hero = $('#hero'), photo = $('#heroPhoto'), cut = $('#cut'), ctx = cut.getContext('2d'), intro = $('#intro'), reveal = $('#reveal');
// The zoom aims at the stem of the "I": x centre, y centre and width in font units.
const STEM = { x: 770.5, y: -330, w: 151 };
const wide = new Path2D(LINE), stacked = new Path2D(VILLA);
stacked.addPath(new Path2D(NUM), new DOMMatrix([2.2, 0, 0, 2.2, -25, 1500]));
let W = 0, H = 0, dpr = 1, last = '';
function size() {
  W = cut.clientWidth; H = cut.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  cut.width = Math.round(W * dpr); cut.height = Math.round(H * dpr); last = ''; draw();
}
function draw() {
  const p = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - H)), key = `${p.toFixed(4)}`;
  if (key === last) return; last = key;
  const portrait = W / H < 0.9;
  const box = portrait ? { x: -4, y: -662, w: 2606, h: 2195 } : { x: -4, y: -662, w: 3990, h: 677 };
  const k0 = Math.min(W * (portrait ? 0.88 : 0.86) / box.w, H * 0.5 / box.h), k1 = Math.max(W * 1.12 / STEM.w, H * 1.1 / 500);
  const t = calm.matches ? 0 : ramp(p, 0.06, 0.62), k = k0 * (k1 / k0) ** t;
  const fx = W / 2 + (STEM.x - box.x - box.w / 2) * k0, fy = H * 0.49 + (STEM.y - box.y - box.h / 2) * k0;
  const ox = lerp(fx, W / 2, ramp(t, 0, 0.8)) - STEM.x * k, oy = lerp(fy, H / 2, ramp(t, 0, 0.8)) - STEM.y * k;
  const open = calm.matches ? ramp(p, 0.3, 0.6) : t > 0.995 ? 1 : 0;
  cut.style.opacity = 1 - open; cut.style.visibility = open === 1 ? 'hidden' : 'visible';
  if (open < 1) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#efe9d7'; ctx.fillRect(0, 0, cut.width, cut.height);
    ctx.globalCompositeOperation = 'destination-out'; ctx.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr); ctx.fill(portrait ? stacked : wide);
  }
  // Behind the letters the photo starts closer in, on the pool and flower, then settles to the full frame.
  const near = calm.matches ? 1 - open : 1 - ramp(t, 0, 0.42), s = 1 + near * (portrait ? 0.25 : 0.3), up = near * (portrait ? 0.45 : 0.55);
  photo.style.transform = `translate(${(1 - s) * W * 0.1}px,${-up * H}px) scale(${s},${s})`;
  photo.style.filter = t < 0.99 ? `saturate(${lerp(1.25, 1, t)}) brightness(${lerp(0.86, 1, t)})` : '';
  const a = 1 - ramp(p, 0.02, 0.16), b = ramp(p, 0.68, 0.8);
  intro.style.opacity = a; intro.style.visibility = a ? 'visible' : 'hidden';
  reveal.style.opacity = b; reveal.style.visibility = b ? 'visible' : 'hidden'; reveal.style.transform = `translateY(${(1 - b) * 40}px)`;
}

// ---------- nav ----------
const nav = $('#nav'), links = $('#links'), menu = $('#menu');
const setMenu = v => { links.classList.toggle('open', v); menu.setAttribute('aria-expanded', v); };
menu.onclick = () => setMenu(!links.classList.contains('open'));
links.onclick = () => setMenu(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); menu.focus(); } });
document.addEventListener('click', e => { if (!nav.contains(e.target)) setMenu(false); });

// ---------- headings rise word by word ----------
for (const h of $$('[data-rise]')) {
  let i = 0;
  const split = n => { for (const c of [...n.childNodes]) {
    if (c.nodeType !== 3) { split(c); continue; }
    c.replaceWith(...c.textContent.split(/(\s+)/).filter(Boolean).map(w => {
      if (!w.trim()) return ' ';
      const o = document.createElement('span'), s = document.createElement('span'); o.className = 'w'; o.style.setProperty('--i', i++); s.textContent = w; o.append(s); return o;
    }));
  } };
  split(h);
}
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { threshold: 0.25 });

// ---------- tabs ----------
function tabs(list, pick) {
  const b = [...list.querySelectorAll('[role=tab]')];
  const set = (i, focus) => { b.forEach((x, j) => { x.setAttribute('aria-selected', i === j); x.tabIndex = i === j ? 0 : -1; }); if (focus) b[i].focus(); pick(i); };
  b.forEach((x, i) => { x.onclick = () => set(i); x.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); set((i + d + b.length) % b.length, true); } }; });
}

// ---------- days ----------
$('#dayTabs').innerHTML = DAYS.map((d, i) => `<button role="tab" id="d${i}" aria-controls="dayPanel" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${d.tab}</button>`).join('');
let line = null;
function day(i) {
  const d = DAYS[i], panel = $('#dayPanel'); panel.setAttribute('aria-labelledby', `d${i}`);
  panel.innerHTML = `<article class="dayCard"><img src="photos/${d.photo}.jpg" width="1440" height="1080" alt="${d.alt}"><div><p class="mono">Day ${i + 1} of 3</p><h3>${d.title}</h3><p>${d.text}</p><dl>${d.stats.map(([k, v]) => `<div><dt class="mono">${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div></article>
  <ol class="line">${d.stops.map(([t, n, x, g]) => `<li><time>${t}</time><h3>${n}</h3><p>${x}</p><p class="mono tags">${g.join(' · ')}</p></li>`).join('')}</ol>`;
  line = panel.querySelector('.line'); progress();
}
function progress() {
  if (!line) return; const r = line.getBoundingClientRect(), y = clamp((innerHeight * 0.62 - r.top) / r.height);
  line.style.setProperty('--p', y); for (const li of line.children) li.classList.toggle('hit', li.offsetTop <= y * r.height);
}
tabs($('#dayTabs'), day); day(0);
const panels = [$('#live'), $('#sleep')]; tabs($('#roomTabs'), i => panels.forEach((p, j) => p.hidden = i !== j));

// ---------- floor plan, drawn from the same numbers as the 3D model ----------
const V = { x: -10.2, y: -6.3, w: 21, h: 11.6 };
{
  const r = (x0, x1, z0, z1, f, q = 0, more = '') => `<rect x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" rx="${q}" fill="${f}" ${more}/>`;
  const floor = { court: '#d9cfb6', bA: '#dfe5da', bB: '#dfe5da' };
  const tree = (x, z, s) => `<g fill="#6f8f6a"><circle cx="${x}" cy="${z}" r="${s}" opacity=".35"/><circle cx="${x}" cy="${z}" r="${s * .66}" opacity=".5"/><circle cx="${x}" cy="${z}" r="${s * .3}"/></g>`;
  const bed = (x0, x1, z0, z1, py) => r(x0, x1, z0, z1, '#fff', .12, 'stroke="#b88b5e" stroke-width=".1"') + r(x0 + .15, x0 + .55, z0 + .2, z0 + .95, '#7fb0ab', .1) + r(x0 + .15, x0 + .55, z0 + 1.05, z1 - .2, '#7fb0ab', .1);
  const text = (x, y, t) => `<text x="${x}" y="${y}">${t}</text>`;
  $('#planSvg').setAttribute('viewBox', `${V.x} ${V.y} ${V.w} ${V.h}`);
  $('#planSvg').innerHTML = r(V.x, 11, -6.3, 5.4, '#e9e4d0') + r(V.x, -6.95, -6.3, 5.4, '#cbd6b8') + r(6.25, 7.7, -6.1, 3.4, '#d3ccb9')
    + Array.from({ length: 7 }, (_, i) => r(7.8 + i * .42, 8.1 + i * .42, -6.1, -4.95, '#c3baa3', .04)).join('')
    + r(-6.95, 0, -5.4, 3.42, '#172a2a', .08) + r(-.2, 6.2, -4.5, 4.43, '#172a2a', .08)
    + ROOMS.map(o => r(...o.box, floor[o.id] || '#f6f3e8')).join('')
    + [[-.25, .05, -1.31, 0], [-2.7, -2.5, -.86, .17], [-2.7, -2.5, .37, 1.2], [-2.7, -2.5, -2.23, -1.37], [-2.7, -2.5, -4.58, -3.76], [5.95, 6.25, -1.31, -.16], [.28, 5.57, -.02, .22], [-7, -6.7, -3.75, -2.05], [-7, -6.2, -.55, 1.85]].map(d => r(...d, '#d9cfb6')).join('')
    + r(3.256, 6.02, -4.32, -1.29, '#b8794f') + r(3.45, 5.85, -4.15, -1.5, '#cfcabb') + r(3.45, 4.1, -4.15, -1.5, '#ebe7da', .1) + r(3.45, 5.85, -4.15, -3.5, '#ebe7da', .1)
    + r(0, .62, -4.32, -1.5, '#d9b9a2') + r(1.585, 2.44, -4.32, -1.48, '#fff', .05, 'stroke="#c9c1ac" stroke-width=".05"') + [-3.95, -3.25, -2.55, -1.85].map(z => r(2.55, 2.95, z - .22, z + .22, '#b8794f', .1)).join('')
    + r(1.35, 5.88, 1.01, 3.25, '#eef0e4', .06) + r(1.55, 5.68, 1.21, 3.05, '#8bbdb0', .04)
    + Array.from({ length: 60 }, (_, i) => { const u = i % 12, v = Math.floor(i / 12), c = (i * 7 + v * 5) % 11; return r(1.57 + u * .3425, 1.8825 + u * .3425, 1.23 + v * .364, 1.564 + v * .364, c < 2 ? '#0d5c5a' : c < 5 ? '#2f9189' : '#17807a', .02); }).join('')
    + [1.9, 2.6, 3.3, 4.0, 4.7, 5.4].map((x, i) => tree(x, 3.8, i % 2 ? .3 : .24)).join('')
    + bed(-5.62, -3.8, 1.15, 3.25) + bed(-6.22, -4.4, -3.23, -1.13)
    + [[-9.5, -5.3, .7], [-7.8, -4.6, .5], [-9.3, -2.9, .5], [-9.6, 1.4, .6], [-7.8, 2.6, .5], [-9.2, 4.2, .75], [9.9, -2.6, .8], [8.8, 1.4, .6], [10, 3.4, .75], [9.2, -.6, .4]].map(q => tree(...q)).join('')
    + text(-8.55, 1, 'Garden') + text(3.05, -.55, 'Living and dining') + text(-1.28, -1.3, 'Hallway') + text(3.5, .82, 'Pool court') + text(9.3, -4.45, 'Steps');
}
const pct = p => [(p.x - V.x) / V.w * 100, (p.z - V.y) / V.h * 100], tip = $('#tip');
$('#pins').innerHTML = PINS.map((p, i) => { const [l, t] = pct(p); return `<button class="pin" style="left:${l}%;top:${t}%" aria-label="${p.name}"><span>${i + 1}</span></button>`; }).join('');
$('#planList').innerHTML = PINS.map((p, i) => `<li><a href="./tour.html#${p.at}"><span class="n" aria-hidden="true">${i + 1}</span><span><strong>${p.name}</strong><small>${p.text}</small></span><span class="mono">${p.tag}</span></a></li>`).join('');
const pins = $$('.pin'), rows = $$('#planList a'), planBox = $('.planBox');
function show(i) {
  pins.forEach((e, j) => e.classList.toggle('on', i === j)); rows.forEach((e, j) => e.classList.toggle('on', i === j)); tip.classList.toggle('on', i >= 0); if (i < 0) return;
  const p = PINS[i], [l, t] = pct(p), bw = planBox.clientWidth, bh = planBox.clientHeight;
  tip.innerHTML = `<span class="mono">${p.tag}</span><strong>${p.name}</strong><span class="more">${p.text}</span>`;
  const x = clamp(bw * l / 100 - 114, 10, bw - 238), y = bh * t / 100, h = tip.offsetHeight;
  tip.style.left = `${x}px`; tip.style.top = `${clamp(y - h - 24 > 6 ? y - h - 24 : y + 24, 6, bh - h - 6)}px`;
}
[pins, rows].forEach(set => set.forEach((e, i) => { e.addEventListener('pointerenter', q => { if (q.pointerType === 'mouse') show(i); }); e.addEventListener('focus', () => show(i)); }));
pins.forEach((e, i) => e.onclick = () => show(i)); $('.planGrid').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(-1); });

// ---------- 3D tour, loaded into the page only when asked for ----------
const tourBox = $('#tourBox'), tourCover = [...tourBox.children], tourClose = $('#tourClose'); let tourFrame = null;
function openTour(room) {
  const url = new URL(`tour.html${room ? `#${room}` : ''}`, document.baseURI).href;
  if (!tourFrame) {
    tourFrame = document.createElement('iframe'); tourFrame.name = 'villa-embed'; tourFrame.title = '3D tour of Villa 115'; tourFrame.src = url;
    tourBox.replaceChildren(tourFrame); tourClose.hidden = false;
  } else if (room) tourFrame.contentWindow.location.replace(url);
  tourFrame.focus({ preventScroll: true });
}
tourClose.addEventListener('click', () => { tourFrame = null; tourBox.replaceChildren(...tourCover); tourClose.hidden = true; $('#tourStart').focus({ preventScroll: true }); });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href*="tour.html"]'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.closest('.tourNote')) return;
  e.preventDefault(); openTour(a.hash.slice(1)); tourBox.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
});

// ---------- season ----------
const bars = $('#bars'), top = Math.max(...MONTHS.map(m => m.mm));
bars.innerHTML = MONTHS.map((m, i) => `<button class="${m.best ? 'best' : ''}" style="--v:${m.mm / top};--i:${i}" aria-label="${m.name}, ${m.mm} millimetres of rain"><b>${m.mm}</b><i></i><span class="mono">${m.name.slice(0, 3)}</span></button>`).join('');
function month(i) {
  const m = MONTHS[i]; [...bars.children].forEach((b, j) => b.setAttribute('aria-pressed', i === j));
  $('#month').innerHTML = `<p class="mono">Month at a glance</p><h3>${m.name}<span class="mono">${m.tag}</span></h3><dl>${[['Day', `${m.hi}°`], ['Night', `${m.lo}°`], ['Rain', `${m.mm}<small>mm</small>`], ['Rainy days', m.days]].map(([k, v]) => `<div><dd>${v}</dd><dt class="mono">${k}</dt></div>`).join('')}</dl><p>${m.text}</p>`;
}
[...bars.children].forEach((b, i) => { b.onclick = () => month(i); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') month(i); }); }); month(new Date().getMonth());

// ---------- enquiry ----------
const date = $('#date'), n = { nights: 3, guests: 2 }, lim = { nights: [1, 30], guests: [1, MAX_GUESTS] };
{ const d = new Date(); date.min = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
const step = (k, d) => { n[k] = clamp(n[k] + d, ...lim[k]); $(`#${k}`).textContent = n[k]; $$(`[data-step=${k}]`).forEach(b => b.disabled = n[k] === lim[k][b.dataset.d > 0 ? 1 : 0]); };
$$('[data-step]').forEach(b => b.onclick = () => step(b.dataset.step, +b.dataset.d)); step('nights', 0); step('guests', 0);
const note = $('#formNote');
note.textContent = CONTACT.whatsapp ? 'Opens WhatsApp with your message ready to send.' : CONTACT.email ? 'Opens your email app with the message ready to send.' : '';
$('#form').onsubmit = e => {
  e.preventDefault();
  const when = new Date(`${date.value}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), many = (v, w) => `${v} ${w}${v > 1 ? 's' : ''}`;
  const msg = `Hello, I would like to stay at Villa 115 from ${when} for ${many(n.nights, 'night')}, ${many(n.guests, 'guest')}. Is it available? ${$('#name').value.trim()}`;
  if (CONTACT.whatsapp) open(`https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  else if (CONTACT.email) location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent('Stay at Villa 115')}&body=${encodeURIComponent(msg)}`;
  else note.textContent = 'Online enquiries are not open yet, so nothing has been sent. Please check back soon.';
};
const contact = [['WhatsApp', CONTACT.whatsapp && `https://wa.me/${CONTACT.whatsapp}`], ['Email', CONTACT.email && `mailto:${CONTACT.email}`], ['Airbnb', CONTACT.airbnb]].filter(c => c[1]);
if (contact.length) for (const [t, h] of contact) { const a = document.createElement('a'); a.href = h; a.textContent = t; $('#contact').append(a); } else $('#contact').remove();

// ---------- run ----------
let queued = false;
const tick = () => { queued = false; nav.classList.toggle('on', scrollY > 24); draw(); progress(); };
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(tick); } }, { passive: true });
addEventListener('resize', size); calm.addEventListener('change', size); size(); tick();
$$('[data-rise]').forEach(h => seen.observe(h)); seen.observe(bars);
