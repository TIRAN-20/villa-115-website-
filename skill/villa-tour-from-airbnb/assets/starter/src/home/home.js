import { drawPlan } from '../plan.js';
import SITE from './site.js';

const CONTACT = SITE.contact, NAME = SITE.name;

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- nav ----------
const nav = $('#nav'), links = $('#links'), menu = $('#menu');
const setMenu = v => { links.classList.toggle('open', v); menu.setAttribute('aria-expanded', v); };
menu.onclick = () => setMenu(!links.classList.contains('open'));
links.onclick = () => setMenu(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); menu.focus(); } });
document.addEventListener('click', e => { if (!nav.contains(e.target)) setMenu(false); });

// ---------- floor plan, drawn from the same numbers as the 3D model ----------
const plan = drawPlan($('#planSvg'), id => { openTour(id); tourBox.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); });
if (plan.levels.length > 1) { const box = $('#levels'), show = l => { plan.level(l); [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', plan.levels[i] === l)); }; box.hidden = false; box.innerHTML = plan.levels.map((l, i) => `<button type="button">${i ? (plan.levels.length > 2 ? `Upper floor ${i}` : 'Upstairs') : 'Downstairs'}</button>`).join(''); [...box.children].forEach((b, i) => { b.onclick = () => show(plan.levels[i]); }); show(plan.levels[0]); }

// ---------- 3D tour, loaded into the page only when asked for ----------
const tourBox = $('#tourBox'), tourCover = [...tourBox.children], tourClose = $('#tourClose'); let tourFrame = null;
function openTour(room) {
  const url = new URL(`tour.html${room ? `#${room}` : ''}`, document.baseURI).href;
  if (!tourFrame) {
    tourFrame = document.createElement('iframe'); tourFrame.name = 'villa-embed'; tourFrame.title = `3D tour of ${NAME}`; tourFrame.src = url;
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
if (SITE.season) {
  const MONTHS = SITE.season.months.map(([hi, lo, mm, days], i) => ({ name: new Date(2024, i).toLocaleDateString('en', { month: 'long' }), hi, lo, mm, days })), bars = $('#bars'), top = Math.max(...MONTHS.map(m => m.mm)), dry = MONTHS.map(m => m.mm).sort((a, b) => a - b)[3];
  bars.innerHTML = MONTHS.map(m => `<button class="${m.mm <= dry ? 'best' : ''}" style="--v:${(m.mm / top).toFixed(3)}" aria-label="${m.name}, ${m.mm} millimetres of rain"><span class="col"><b>${m.mm}</b><i></i></span><span>${m.name.slice(0, 3)}</span></button>`).join('');
  const month = i => { const m = MONTHS[i]; [...bars.children].forEach((b, j) => b.setAttribute('aria-pressed', i === j)); $('#month').innerHTML = `<h3>${m.name}</h3><dl class="spec">${[['Day', `${m.hi} °C`], ['Night', `${m.lo} °C`], ['Rain', `${m.mm} mm`], ['Rainy days', m.days]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`; };
  [...bars.children].forEach((b, i) => { b.onclick = () => month(i); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') month(i); }); }); month(new Date().getMonth());
}

// ---------- enquiry ----------
const date = $('#date'), n = { nights: 3, guests: 2 }, lim = { nights: [1, 30], guests: [1, SITE.maxGuests] };
{ const d = new Date(); date.min = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
const step = (k, d) => { n[k] = clamp(n[k] + d, ...lim[k]); $(`#${k}`).textContent = n[k]; $$(`[data-step=${k}]`).forEach(b => b.disabled = n[k] === lim[k][b.dataset.d > 0 ? 1 : 0]); };
$$('[data-step]').forEach(b => b.onclick = () => step(b.dataset.step, +b.dataset.d)); step('nights', 0); step('guests', 0);
const note = $('#formNote');
note.textContent = CONTACT.whatsapp ? 'Opens WhatsApp with your message ready to send.' : CONTACT.email ? 'Opens your email app with the message ready to send.' : '';
$('#form').onsubmit = e => {
  e.preventDefault();
  const when = new Date(`${date.value}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), many = (v, w) => `${v} ${w}${v > 1 ? 's' : ''}`;
  const msg = `Hello, I would like to stay at ${NAME} from ${when} for ${many(n.nights, 'night')}, ${many(n.guests, 'guest')}. Is it available? ${$('#name').value.trim()}`;
  if (CONTACT.whatsapp) open(`https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  else if (CONTACT.email) location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent(`Stay at ${NAME}`)}&body=${encodeURIComponent(msg)}`;
  else note.textContent = 'Online enquiries are not open yet, so nothing has been sent. Please check back soon.';
};
const contact = [['WhatsApp', CONTACT.whatsapp && `https://wa.me/${CONTACT.whatsapp}`], ['Email', CONTACT.email && `mailto:${CONTACT.email}`], ['Airbnb', CONTACT.airbnb]].filter(c => c[1]);
if (contact.length) for (const [t, h] of contact) { const a = document.createElement('a'); a.href = h; a.textContent = t; $('#contact').append(a); } else $('#contact').remove();
