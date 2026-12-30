// Where visitors can walk: a height every 10 cm, measured from the finished model by villa/bake.py. Upper floors are extra layers.
import { V } from './villa.js';

const { s: S, x0: X0, z0: Z0, nx: NX, nz: NZ, levels: NL } = V.nav, N = NX * NZ, h = new Float32Array(N * NL).fill(NaN), STEP = 0.24;
export const fill = grid => { for (let i = 0; i < h.length; i++) h[i] = grid[i] === -32768 ? NaN : grid[i] / 200; };
const cell = (x, z) => { const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
// The layer whose floor is closest to y here.
const at = (c, y) => { let b = -1, d = 1e9; if (c >= 0) for (let l = 0; l < NL; l++) { const q = Math.abs(h[l * N + c] - y); if (q < d) { d = q; b = l * N + c; } } return b; };
export const heightAt = (x, z, y = 0) => { const k = at(cell(x, z), y); return k < 0 ? NaN : h[k]; };
const wx = k => X0 + (k % NX + .5) * S, wz = k => Z0 + (Math.floor(k % N / NX) + .5) * S;
export function nearest(x, z, r = 1.2, y = 0) {
  const c = at(cell(x, z), y); if (c >= 0 && Math.abs(h[c] - y) < 0.6) return { x, z, y: h[c] };
  let best = null, bd = r * r; const R = Math.ceil(r / S), ci = Math.floor((x - X0) / S), cj = Math.floor((z - Z0) / S);
  for (let j = Math.max(0, cj - R); j <= Math.min(NZ - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(NX - 1, ci + R); i++) {
    const k = at(j * NX + i, y); if (k < 0) continue; const X = X0 + (i + .5) * S, Z = Z0 + (j + .5) * S, d = (X - x) ** 2 + (Z - z) ** 2 + (h[k] - y) ** 2 * 4; if (d < bd) { bd = d; best = { x: X, z: Z, y: h[k] }; }
  }
  return best;
}
export function clear(ax, az, bx, bz, y = 0) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .05) || 1; let p = heightAt(ax, az, y);
  for (let i = 1; i <= n; i++) { const q = heightAt(ax + (bx - ax) * i / n, az + (bz - az) * i / n, p); if (isNaN(q) || Math.abs(q - p) > STEP) return false; p = q; }
  return true;
}
export function path(a, b) {
  const s = at(cell(a.x, a.z), a.y || 0), t = at(cell(b.x, b.z), b.y || 0); if (s < 0 || t < 0) return null;
  const g = new Float32Array(h.length).fill(Infinity), from = new Int32Array(h.length).fill(-1), done = new Uint8Array(h.length), heap = [];
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  const H = k => Math.hypot(wx(k) - wx(t), wz(k) - wz(t)), next = (c, y) => { const k = at(c, y); return k >= 0 && Math.abs(h[k] - y) <= STEP ? k : -1; };
  g[s] = 0; push(s, H(s));
  while (heap.length) {
    const [, k] = pop(); if (done[k]) continue; done[k] = 1; if (k === t) break; const c = k % N, i = c % NX, j = (c - i) / NX, y = h[k];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj || i + di < 0 || i + di >= NX || j + dj < 0 || j + dj >= NZ) continue; const q = next(c + dj * NX + di, y); if (q < 0) continue;
      if (di && dj && (next(c + di, y) < 0 || next(c + dj * NX, y) < 0)) continue;
      const w = g[k] + Math.hypot(di, dj) * S; if (w < g[q]) { g[q] = w; from[q] = k; push(q, w + H(q)); }
    }
  }
  if (!done[t]) return null;
  const pts = []; for (let k = t; k !== -1; k = from[k]) pts.push({ x: wx(k), z: wz(k), y: h[k] }); pts.reverse(); Object.assign(pts[0], { x: a.x, z: a.z }); Object.assign(pts[pts.length - 1], { x: b.x, z: b.z });
  const out = [pts[0]]; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i].x, pts[i].z, pts[j].x, pts[j].z, pts[i].y)) j--; out.push(pts[j]); i = j; }
  return out;
}
