// Floor plan drawn from the same numbers as the 3D model: rooms are cut out of a dark wall mass. One drawing per storey.
import { V, ROOMS, SPOTS, IDS, kind, zoneAt } from './villa.js';
const NS = 'http://www.w3.org/2000/svg', WALL = 0.2, LOOKS = { dr: 'dr', win: 'win', fx: 'fx', bed: 'fx', sofa: 'fx', seat: 'fx', rug: 'rug', water: 'water', pit: 'pit', steps: 'steps', plant: 'plant', lawn: 'lawn' };
export function drawPlan(svg, onPick) {
  const el = (n, a, p = svg) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
  const stories = [...new Set(ROOMS.map(r => Math.round(r.y / 2)))].sort((a, b) => a - b), of = y => stories.reduce((a, b) => Math.abs(b * 2 - y) < Math.abs(a * 2 - y) ? b : a, stories[0]);
  const b = ROOMS.reduce((a, r) => r.boxes.reduce((a, q) => [Math.min(a[0], q[0]), Math.max(a[1], q[1]), Math.min(a[2], q[2]), Math.max(a[3], q[3])], a), [1e9, -1e9, 1e9, -1e9]), M = 1.5; // a strip of garden all round
  const W = b[1] - b[0] + 2 * M, D = b[3] - b[2] + 2 * M; svg.setAttribute('viewBox', `${b[0] - M} ${b[2] - M} ${W} ${D}`); svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', 'Floor plan. Select a room to go there.'); svg.style.setProperty('--u', Math.max(W, D * 1.4) / 17.6);
  const U = Math.max(W, D * 1.4) / 17.6, layers = {}, rects = {}, stop = z => (SPOTS.find(s => zoneAt(s.p[0], s.p[2], s.p[1]) === z) || {}).id;
  for (const s of stories) layers[s] = el('g', {});
  const R = (x0, x1, z0, z1, c, p) => el('rect', { x: x0, y: z0, width: Math.max(0, x1 - x0), height: Math.max(0, z1 - z0), class: c }, p);
  const room = (id, q, name, p) => { const r = R(...q, 'rm', p), go = stop(id); (rects[id] = rects[id] || []).push(r); if (!go) return; if (rects[id].length === 1) { r.setAttribute('role', 'button'); r.setAttribute('tabindex', '0'); r.setAttribute('aria-label', name); } else r.setAttribute('aria-hidden', 'true'); r.onclick = () => onPick(go); r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(go); } }; };
  const low = layers[stories[0]]; for (const id of IDS.filter(z => kind(z) === 'outside')) { const a = V.zones[id].area; room(id, [Math.max(a[0], b[0] - M), Math.min(a[1], b[1] + M), Math.max(a[2], b[2] - M), Math.min(a[3], b[3] + M)], V.zones[id].name, low); }
  for (const r of ROOMS) for (const q of r.boxes) R(q[0] - WALL, q[1] + WALL, q[2] - WALL, q[3] + WALL, 'w', layers[of(r.y)]);
  for (const r of ROOMS) for (const q of r.boxes) room(r.id, q, r.name, layers[of(r.y)]);
  const back = { lawn: 0, plant: 1, rug: 2, pit: 2, water: 3, steps: 3, fx: 4, sofa: 4, bed: 4, seat: 5, win: 6, dr: 7 };
  // An opening is drawn as deep as the wall, whatever its frame needs.
  const deep = ([k, ...b]) => { if (k === 'win' || k === 'dr') for (const r of ROOMS) for (const q of r.boxes) for (const i of [0, 2]) { if (b[i + 1] - b[i] < WALL + .1) continue; if (Math.abs(b[i] - q[i + 1]) < .06) b[i + 1] = b[i] + WALL; else if (Math.abs(b[i + 1] - q[i]) < .06) b[i] = b[i + 1] - WALL; } return [k, ...b]; };
  for (const [k, x0, x1, z0, z1, y = 0] of [...V.plan].map(deep).sort((p, q) => back[p[0]] - back[q[0]])) if (k !== 'lawn') { const e = R(Math.max(x0, b[0] - M), Math.min(x1, b[1] + M), Math.max(z0, b[2] - M), Math.min(z1, b[3] + M), LOOKS[k], layers[of(y)]); e.style.pointerEvents = 'none'; }
  // Each name goes where the room is emptiest.
  const wide = { fx: 1, bed: 1, sofa: 1, water: .6, steps: 1, seat: .8, plant: .5, pit: .1, rug: .05 };
  for (const r of ROOMS) {
    const q = r.boxes.reduce((a, c) => (c[1] - c[0]) * (c[3] - c[2]) > (a[1] - a[0]) * (a[3] - a[2]) ? c : a), w = q[1] - q[0], d = q[3] - q[2], size = `${w.toFixed(1)} × ${d.toFixed(1)} m`, full = Math.max(r.name.length * .245, size.length * .2) * U, k = Math.min(1, (w - .1) / full), tw = full * k, th = 1.05 * U * k, two = d > th + .1; let best = [1e9];
    for (let z = q[2] + th / 2 + .05; z <= q[3] - th / 2 + .05; z += .1) for (let x = q[0] + tw / 2; x <= q[1] - tw / 2 + .06; x += .15) { let c = Math.hypot(x - (q[0] + q[1]) / 2, z - (q[2] + q[3]) / 2) * .05; for (const [n, x0, x1, z0, z1, y = 0] of V.plan) if (wide[n] && of(y) === of(r.y)) c += wide[n] * Math.max(0, Math.min(x1, x + tw / 2) - Math.max(x0, x - tw / 2)) * Math.max(0, Math.min(z1, z + th / 2) - Math.max(z0, z - th / 2)); if (c < best[0]) best = [c, x, z]; }
    const [, x = (q[0] + q[1]) / 2, z = (q[2] + q[3]) / 2] = best, T = (dy, t, c, s) => { const e = el('text', { x, y: z + dy * U * k, class: c }, layers[of(r.y)]); e.style.fontSize = s * U * k + 'px'; e.textContent = t; }; T(two ? -.06 : .14, r.name, '', .44); if (two) T(.41, size, 'd', .38);
  }
  const g = el('g', {}); g.style.pointerEvents = 'none'; g.style.display = 'none'; const cone = el('path', { class: 'cone' }, g); el('circle', { r: .2 * U, class: 'me' }, g);
  return {
    levels: stories, level(s) { for (const k of stories) layers[k].style.display = k === s ? '' : 'none'; }, el: svg, room(id) { for (const k in rects) for (const r of rects[k]) r.classList.toggle('on', k === id); },
    me(x, z, yaw, fov, y = 0) { g.style.display = ''; const s = of(y); this.level(s); const a = Math.min(100, fov) / 2 * Math.PI / 180, L = 1.9 * U; g.setAttribute('transform', `translate(${x.toFixed(2)} ${z.toFixed(2)}) rotate(${(-yaw * 180 / Math.PI).toFixed(1)})`); cone.setAttribute('d', `M0 0L${-Math.sin(a) * L} ${-Math.cos(a) * L}A${L} ${L} 0 0 1 ${Math.sin(a) * L} ${-Math.cos(a) * L}Z`); },
  };
}
