// What the tour knows about the villa. It all comes from villa/villa.py by way of src/model.json: nothing is typed in here.
import MODEL from './model.json';

export const V = MODEL.villa, ROOMS = V.rooms, SPOTS = V.spots, MAIN = V.main, LOOKS = MODEL.materials;
export const kind = z => (V.zones[z] || { kind: 'outside' }).kind, open = z => kind(z) === 'court' || kind(z) === 'outside';
export const IDS = Object.keys(V.zones), look = n => (LOOKS[n] || {}).look || {};
const AREAS = IDS.filter(z => kind(z) === 'outside').map(z => [z, V.zones[z].area]).sort((a, b) => (a[1][1] - a[1][0]) * (a[1][3] - a[1][2]) - (b[1][1] - b[1][0]) * (b[1][3] - b[1][2])), WIDE = AREAS.at(-1)[0];
export const OUT = WIDE; // the largest outdoor area

// Which room or outdoor area a point belongs to. slack: a doorway between two rooms still counts as the nearer room.
export function zoneAt(x, z, y = 0, slack = 0.02) {
  let best = null, d = slack;
  for (const r of ROOMS) if (y > r.y - 1.6 && y < r.y + r.h + 0.3) for (const b of r.boxes) { const q = Math.max(b[0] - x, x - b[1], b[2] - z, z - b[3]); if (q < d) { d = q; best = r.id; } }
  if (best) return best;
  for (const [id, a] of AREAS) if (x >= a[0] && x <= a[1] && z >= a[2] && z <= a[3]) return id;
  return WIDE;
}
// Windows, as seen from each room: { to: the place outside, at: middle, dir: into the room, size: square metres }.
export const WINDOWS = {}, SEES = {}; for (const z of IDS) { WINDOWS[z] = []; SEES[z] = new Set([z]); }
const side = (ax, p, a, y, s) => ax === 'x' ? zoneAt(a, p + s * 0.35, y, 0.15) : zoneAt(p + s * 0.35, a, y, 0.15);
for (const [ax, p, a0, a1, y0, y1, frosted] of V.glass) {
  const a = (a0 + a1) / 2, y = (y0 + y1) / 2, at = ax === 'x' ? [a, y, p] : [p, y, a];
  for (const s of [1, -1]) { const from = side(ax, p, a, y, s), to = side(ax, p, a, y, -s); if (from === to) continue; if (!frosted) SEES[from].add(to); if (open(to) && !open(from)) WINDOWS[from].push({ to, at, dir: ax === 'x' ? [0, 0, s] : [s, 0, 0], size: (a1 - a0) * (y1 - y0), frosted }); }
}
for (const [k, x0, x1, z0, z1, y = 0] of V.plan) if (k === 'dr') { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, u = (x1 - x0) / 2 + 0.2, w = (z1 - z0) / 2 + 0.2, n = x1 - x0 > z1 - z0 ? [zoneAt(x, z - w, y), zoneAt(x, z + w, y)] : [zoneAt(x - u, z, y), zoneAt(x + u, z, y)]; SEES[n[0]].add(n[1]); SEES[n[1]].add(n[0]); }
for (const z of IDS) if (open(z)) for (const o of IDS) if (open(o)) SEES[z].add(o);
for (const z of IDS) for (const o of [...SEES[z]]) if (o !== z && !open(z) && !open(o)) for (const p of SEES[o]) if (open(p)) SEES[z].add(p); // through a door into the next room and out of its window
export const bounds = r => r.boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])]);
