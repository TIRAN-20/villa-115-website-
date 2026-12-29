import { ROOMS } from './villa.js';
const NS = 'http://www.w3.org/2000/svg';
// Floor plan drawn from the same numbers as the 3D model: rooms are cut out of a dark wall mass.
export function drawPlan(svg, onPick) {
  svg.setAttribute('viewBox', '-9 -5.7 17.6 10.4'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Floor plan. Select a room to go there.');
  const el = (n, a, p = svg) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
  const R = (x0, x1, z0, z1, c, p) => el('rect', { x: x0, y: z0, width: x1 - x0, height: z1 - z0, class: c }, p);
  const go = { hall: 'living', corr: 'hallway', bedA: 'bed1', bedB: 'bed2', bA: 'bath1', bB: 'bath2', court: 'pool', ext: 'garden', front: 'entry' }, rects = {};
  const room = (id, x0, x1, z0, z1, name) => { const r = R(x0, x1, z0, z1, 'rm'); r.setAttribute('role', 'button'); r.setAttribute('tabindex', '0'); r.setAttribute('aria-label', name); r.onclick = () => onPick(go[id]); r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(go[id]); } }; rects[id] = r; };
  room('ext', -10.2, -7.0, -5.4, 4.3, 'Garden'); room('front', 6.25, 11, -6.3, 3.4, 'Entrance');
  R(-6.95, 0, -5.4, 3.42, 'w'); R(-0.2, 6.2, -4.5, 4.43, 'w');
  for (const r of ROOMS) room(r.id, ...r.box, r.name);
  for (const d of [[-.25, .05, -1.31, 0], [-2.7, -2.5, -.86, .17], [-2.7, -2.5, .37, 1.2], [-2.7, -2.5, -2.23, -1.37], [-2.7, -2.5, -4.58, -3.76], [5.95, 6.25, -1.31, -.16], [.28, 5.57, -.02, .22], [-7.0, -6.7, -3.75, -2.05], [-7.0, -6.2, -.55, 1.85]]) R(...d, 'dr').setAttribute('fill', '#b9b3a3');
  R(3.256, 6.02, -4.32, -1.29, 'pit'); R(1.585, 2.44, -4.32, -1.48, 'fx'); R(1.55, 5.68, 1.21, 3.05, 'water'); R(-5.62, -3.8, 1.15, 3.25, 'fx'); R(-6.22, -4.4, -3.23, -1.13, 'fx');
  svg.querySelectorAll('.pit,.fx,.water,.dr').forEach(e => { e.style.pointerEvents = 'none'; if (e.classList.contains('fx')) e.setAttribute('fill', '#cfc8b8'); });
  const T = (x, y, t, c = '') => { el('text', { x, y, class: c }).textContent = t; };
  const lab = { hall: [2.1, -.72], corr: [-1.27, -1.5], bedA: [-4.7, -4.3], bedB: [-4.5, -.1], bA: [-1.42, -4.3], bB: [-1.33, 1.2], court: [3.6, 3.6] };
  for (const r of ROOMS) { const [x, z] = lab[r.id], b = r.box; T(x + (r.id === 'hall' ? .9 : 0), z, r.name); T(x + (r.id === 'hall' ? .9 : 0), z + .47, `${(b[1] - b[0]).toFixed(1)} × ${(b[3] - b[2]).toFixed(1)} m`, 'd'); }
  T(4.65, -2.8, 'Sunken lounge', 'd'); T(3.6, 2.2, 'Pool', 'd'); T(-7.98, -.6, 'Garden'); T(7.42, .5, 'Entry');
  const g = el('g', {}); g.style.pointerEvents = 'none'; const cone = el('path', { class: 'cone' }, g); el('circle', { r: .2, class: 'me' }, g);
  return { el: svg, room(id) { for (const k in rects) rects[k].classList.toggle('on', k === id); }, me(x, z, yaw, fov) { const a = Math.min(100, fov) / 2 * Math.PI / 180, L = 1.9; g.setAttribute('transform', `translate(${x.toFixed(2)} ${z.toFixed(2)}) rotate(${(-yaw * 180 / Math.PI).toFixed(1)})`); cone.setAttribute('d', `M0 0L${-Math.sin(a) * L} ${-Math.cos(a) * L}A${L} ${L} 0 0 1 ${Math.sin(a) * L} ${-Math.cos(a) * L}Z`); } };
}
