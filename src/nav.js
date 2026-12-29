import { WALK, BLOCK } from './villa.js';
const S = 0.1, X0 = -10, Z0 = -7, NX = 300, NZ = 170;
const h = new Float32Array(NX * NZ).fill(NaN);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const x = X0 + (i + .5) * S, z = Z0 + (j + .5) * S; let y = NaN, pit = false;
  WALK.forEach(([a, b, c, d, v], k) => { if (x >= a && x <= b && z >= c && z <= d) { y = typeof v === 'function' ? v(x, z) : v; pit = v === -0.83 || k === 25; } });
  for (const [a, b, c, d] of BLOCK) if (x > a && x < b && z > c && z < d) y = NaN;
  h[j * NX + i] = y;
}
const id = (x, z) => { const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
export const heightAt = (x, z) => { const k = id(x, z); return k < 0 ? NaN : h[k]; };
const wx = k => X0 + (k % NX + .5) * S, wz = k => Z0 + (Math.floor(k / NX) + .5) * S;
export function nearest(x, z, r = 1.2) {
  const c = id(x, z); if (c >= 0 && !isNaN(h[c])) return { x, z };
  let best = null, bd = r * r;
  const R = Math.ceil(r / S), ci = Math.floor((x - X0) / S), cj = Math.floor((z - Z0) / S);
  for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
    if (i < 0 || j < 0 || i >= NX || j >= NZ || isNaN(h[j * NX + i])) continue;
    const X = X0 + (i + .5) * S, Z = Z0 + (j + .5) * S, d = (X - x) ** 2 + (Z - z) ** 2; if (d < bd) { bd = d; best = { x: X, z: Z }; }
  }
  return best;
}
const STEP = 0.24;
export function clear(ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .05) || 1; let p = heightAt(ax, az);
  for (let i = 1; i <= n; i++) { const y = heightAt(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (isNaN(y) || Math.abs(y - p) > STEP) return false; p = y; }
  return true;
}
export function path(a, b) {
  const s = id(a.x, a.z), t = id(b.x, b.z); if (s < 0 || t < 0 || isNaN(h[s]) || isNaN(h[t])) return null;
  const g = new Float32Array(NX * NZ).fill(Infinity), from = new Int32Array(NX * NZ).fill(-1), done = new Uint8Array(NX * NZ), heap = [];
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  const H = k => Math.hypot(wx(k) - wx(t), wz(k) - wz(t));
  g[s] = 0; push(s, H(s));
  while (heap.length) {
    const [, k] = pop(); if (done[k]) continue; done[k] = 1; if (k === t) break;
    const i = k % NX;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj || i + di < 0 || i + di >= NX) continue; const q = k + dj * NX + di; if (q < 0 || q >= h.length || isNaN(h[q]) || Math.abs(h[q] - h[k]) > STEP) continue;
      if (di && dj && (isNaN(h[k + di]) || isNaN(h[k + dj * NX]))) continue;
      const c = g[k] + Math.hypot(di, dj) * S; if (c < g[q]) { g[q] = c; from[q] = k; push(q, c + H(q)); }
    }
  }
  if (!done[t]) return null;
  let pts = []; for (let k = t; k !== -1; k = from[k]) pts.push({ x: wx(k), z: wz(k) }); pts.reverse(); pts[0] = { x: a.x, z: a.z }; pts[pts.length - 1] = { x: b.x, z: b.z };
  const out = [pts[0]]; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--; out.push(pts[j]); i = j; }
  return out;
}
