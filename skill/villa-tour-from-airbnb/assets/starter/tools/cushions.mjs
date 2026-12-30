import * as THREE from 'three';
// Each cushion is a separate rounded box inside one mesh. Find them, undo their small lean, store each point's place in its box.
export function cushions(geo) {
  if (geo.attributes.aCushion) return;
  const p = geo.attributes.position, n = p.count, up = Int32Array.from({ length: n }, (_, i) => i), at = new Map(), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2e4)).join(); if (at.has(k)) up[find(i)] = find(at.get(k)); else at.set(k, i); }
  const ix = geo.index; for (let i = 0; i < ix.count; i += 3) { const a = find(ix.getX(i)); up[find(ix.getX(i + 1))] = a; up[find(ix.getX(i + 2))] = find(a); }
  const sets = new Map(); for (let i = 0; i < n; i++) { const r = find(i); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(i); }
  const C = new Float32Array(n * 3), H = new Float32Array(n * 3), v = new THREE.Vector3(), q = new THREE.Matrix4(), fit = (ids, m) => { const b = new THREE.Box3(); for (const i of ids) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m)); return b; };
  for (const ids of sets.values()) {
    let best = null; for (let a = -14; a <= 14; a++) for (const axis of ['makeRotationX', 'makeRotationZ']) { const m = q[axis](a * 0.0125).clone(), b = fit(ids, m), s = b.getSize(v), vol = s.x * s.y * s.z * (1 + Math.abs(a) * 1e-3); if (!best || vol < best.vol) best = { vol, m, b }; }
    const c = best.b.getCenter(new THREE.Vector3()), h = best.b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    for (const i of ids) { v.fromBufferAttribute(p, i).applyMatrix4(best.m).sub(c).toArray(C, i * 3); h.toArray(H, i * 3); }
  }
  geo.setAttribute('aCushion', new THREE.BufferAttribute(C, 3)); geo.setAttribute('aHalf', new THREE.BufferAttribute(H, 3));
}
