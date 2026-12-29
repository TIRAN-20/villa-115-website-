// LEVEL 1 geometry clean-up on the baked boxes: rounded edges near the camera, and no gaps between wall panels.
// Both only move vertices a few millimetres. Texture and lightmap UVs stay as they are.
import * as THREE from 'three';

function quads(geo) { // the bake exports every flat face as two triangles sharing an edge
  const p = geo.attributes.position, ix = geo.index.array, out = [], rest = [], v = i => new THREE.Vector3().fromBufferAttribute(p, i);
  for (let i = 0; i < ix.length; i += 3) {
    const a = [ix[i], ix[i + 1], ix[i + 2]], b = i + 5 < ix.length ? [ix[i + 3], ix[i + 4], ix[i + 5]] : [], extra = b.filter(k => !a.includes(k));
    if (extra.length === 1) {
      const lone = a.findIndex(k => !b.includes(k)), q = [a[lone], a[(lone + 1) % 3], extra[0], a[(lone + 2) % 3]], P = q.map(v), n = new THREE.Vector3().crossVectors(P[1].clone().sub(P[0]), P[3].clone().sub(P[0])).normalize();
      if (P[0].clone().add(P[2]).distanceTo(P[1].clone().add(P[3])) < 1e-3 && Math.abs(P[1].clone().sub(P[0]).normalize().dot(P[3].clone().sub(P[0]).normalize())) < .02) { out.push({ q, P, n }); i += 3; continue; }
    }
    rest.push(...a);
  }
  return { out, rest };
}
function rebuild(geo, Q, rest, emit) {
  const names = Object.keys(geo.attributes), src = names.map(n => geo.attributes[n]), arr = names.map(() => []), idx = [];
  const old = new Map(), keep = i => { if (!old.has(i)) { old.set(i, arr[names.indexOf('position')].length / 3); src.forEach((s, k) => { for (let c = 0; c < s.itemSize; c++) arr[k].push(s.array[i * s.itemSize + c]); }); } return old.get(i); };
  for (const i of rest) idx.push(keep(i));
  const add = (q, s, t, pos, nor) => { // bilinear blend of the quad's four corners
    const w = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t];
    names.forEach((n, k) => { if (n === 'position') arr[k].push(pos.x, pos.y, pos.z); else if (n === 'normal') arr[k].push(nor.x, nor.y, nor.z); else for (let c = 0; c < src[k].itemSize; c++) arr[k].push(q.reduce((a, i, j) => a + src[k].array[i * src[k].itemSize + c] * w[j], 0)); });
    return arr[names.indexOf('position')].length / 3 - 1;
  };
  for (const f of Q) emit(f, add, idx);
  const g = new THREE.BufferGeometry(); names.forEach((n, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(arr[k], src[k].itemSize))); g.setIndex(idx); return g;
}
const key = v => `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`;

export function roundEdges(geo, r) {
  const { out: Q, rest } = quads(geo), edges = new Map(), corner = new Map();
  Q.forEach((f, i) => { f.c = f.P[0].clone().add(f.P[2]).multiplyScalar(.5); f.k = f.P.map(key); f.sharp = [null, null, null, null]; for (let e = 0; e < 4; e++) { const id = [f.k[e], f.k[(e + 1) % 4]].sort().join('|'); if (!edges.has(id)) edges.set(id, []); edges.get(id).push([i, e]); } });
  for (const l of edges.values()) {
    if (l.length !== 2) continue; const [[i, a], [j, b]] = l, A = Q[i], B = Q[j];
    if (Math.abs(A.n.dot(B.n)) > .2 || B.c.clone().sub(A.P[a]).dot(A.n) > -1e-4 || A.c.clone().sub(A.P[a]).dot(B.n) > -1e-4) continue; // only outside corners
    A.sharp[a] = B.n; B.sharp[b] = A.n;
    for (const k of [A.k[a], A.k[(a + 1) % 4]]) { if (!corner.has(k)) corner.set(k, []); const s = corner.get(k); for (const n of [A.n, B.n]) if (!s.some(m => m.dot(n) > .9)) s.push(n); }
  }
  const pull = ns => { const s = new THREE.Vector3(); ns.forEach(n => s.add(n)); return s.multiplyScalar(-r * (1 - 1 / Math.sqrt(ns.length))); }, N = ns => ns.reduce((a, n) => a.add(n), new THREE.Vector3()).normalize();
  return rebuild(geo, Q, rest, (f, add, idx) => {
    const lu = f.P[0].distanceTo(f.P[1]), lv = f.P[0].distanceTo(f.P[3]), du = Math.min(r / lu, .33), dv = Math.min(r / lv, .33), S = [0, du, 1 - du, 1], T = [0, dv, 1 - dv, 1], id = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const p = f.P[0].clone().lerp(f.P[1], S[i]).lerp(f.P[3].clone().lerp(f.P[2], S[i]), T[j]), ci = i === 0 ? (j === 0 ? 0 : j === 3 ? 3 : -1) : i === 3 ? (j === 0 ? 1 : j === 3 ? 2 : -1) : -1; let n = f.n;
      if (ci >= 0) { const s = corner.get(f.k[ci]); if (s) { p.add(pull(s)); const own = [f.n, f.sharp[ci], f.sharp[(ci + 3) % 4]].filter(Boolean); n = N(own); } }
      else { const e = j === 0 ? 0 : i === 3 ? 1 : j === 3 ? 2 : i === 0 ? 3 : -1; if (e >= 0 && f.sharp[e]) { const s = [f.n, f.sharp[e]]; p.add(pull(s)); n = N(s); } }
      id.push(add(f.q, S[i], T[j], p, n));
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i; idx.push(id[a], id[a + 1], id[a + 5], id[a], id[a + 5], id[a + 4]); }
  });
}
// Grow every panel by `d` in its own plane, so neighbours overlap instead of leaving hairline gaps.
export function closeGaps(geo, d) {
  const { out: Q, rest } = quads(geo);
  return rebuild(geo, Q, rest, (f, add, idx) => {
    const u = f.P[1].clone().sub(f.P[0]).normalize().multiplyScalar(d), v = f.P[3].clone().sub(f.P[0]).normalize().multiplyScalar(d), id = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t], i) => add(f.q, s, t, f.P[i].clone().addScaledVector(u, s * 2 - 1).addScaledVector(v, t * 2 - 1), f.n));
    idx.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  });
}
