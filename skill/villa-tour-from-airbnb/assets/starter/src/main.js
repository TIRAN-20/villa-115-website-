// The tour: camera, controls, the frame loop, and still(), which freezes one exact moment for tools/shot.mjs.
import * as THREE from 'three';
import { loadWorld, applyGains, gainOf, order, time } from './world.js';
import { heightAt, nearest, path, clear } from './nav.js';
import { V, SPOTS, MAIN, SEES, kind, zoneAt } from './villa.js';
import { drawPlan } from './plan.js';
import { onProgress, PHONE } from './files.js';
import { createPost } from './post.js';
import { createAir } from './air.js';
import { createFilm } from './film.js';

const $ = s => document.querySelector(s), canvas = $('#view'), EYE = 1.55, rad = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, params = new URLSearchParams(location.search);
// Inside the homepage the wheel scrolls the page, and nothing is drawn while the tour is off screen.
const embed = window.name === 'villa-embed'; document.body.classList.toggle('embed', embed);
let onScreen = true; if (embed) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(canvas);
const sorry = (text, e) => { $('#bar').hidden = true; $('#state').textContent = text; throw e || new Error(text); };

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { sorry('This browser cannot show the 3D tour. Please try a newer one.', e); }
const post = createPost(renderer); if (!post.supported) sorry('This device cannot show the 3D tour. Please try another one.');
renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = true;
canvas.addEventListener('webglcontextrestored', () => location.reload()); // a phone took the graphics memory back while the page was away
let dpr = Math.min(devicePixelRatio || 1, 2); renderer.setPixelRatio(dpr);

const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 140); camera.rotation.order = 'YXZ'; camera.layers.enable(1); // layer 1: fine detail that reflections skip
const me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 62 };
let world, zone = MAIN, dirty = 3, walkTo = null, planUi, keys = {}, yawV = 0, pitchV = 0, frozen = false;
const wake = (n = 3) => { dirty = Math.max(dirty, n); };

function resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); wake(); }
const viewFov = () => { const a = camera.aspect; return a < 1 ? Math.min(82, me.fov * (1 + (1 - a) * 0.45)) : me.fov; };
let exact = null; // the camera of a real photo, for `npm run shot -- --photos`
const look = () => { if (exact) { const c = exact; camera.position.set(c.x, c.y, c.z); camera.rotation.set(c.pitch * rad, c.yaw * rad, c.roll * rad, 'YXZ'); camera.fov = 2 * Math.atan(c.h / 2 / (c.f * 0.693 * Math.max(c.w, c.h))) / rad; camera.updateProjectionMatrix(); camera.projectionMatrix.elements[9] += 2 * (c.shift || 0); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); return; }
  camera.position.set(me.x, me.y + EYE, me.z); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ'); const f = viewFov(); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } };
const zoom = f => { me.fov = Math.max(32, Math.min(78, f)); wake(); };

function place(s) { me.x = s.p[0]; me.z = s.p[2]; const y = heightAt(me.x, me.z, s.p[1]); me.y = isNaN(y) ? s.p[1] : y; me.yaw = s.yaw * rad; me.pitch = s.pitch * rad; me.fov = s.fov || 62; walkTo = null; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- walking ----------
// The camera has weight: it turns, starts and stops softly.
const pace = { x: 0, z: 0 }, owe = { yaw: 0, pitch: 0 }; let spin = 0; const halt = () => { yawV = pitchV = spin = owe.yaw = owe.pitch = pace.x = pace.z = 0; };

function go(x, z, y, opt = {}) {
  const t = nearest(x, z, opt.reach || 1.4, y); if (!t) return false;
  const pts = path(nearest(me.x, me.z, 2, me.y) || me, t); if (!pts) return false;
  walkTo = { pts, i: 1, v: opt.speed || 2.1, face: opt.face }; wake(); return true;
}
function fade(fn) { const f = $('#fade'); f.classList.add('on'); setTimeout(() => { fn(); wake(6); requestAnimationFrame(() => f.classList.remove('on')); }, calm ? 0 : 260); }
function mark(id) { // the room you picked, kept in view in the bar
  const bar = $('#rooms'); for (const b of bar.children) if (b.dataset.id === id) { b.setAttribute('aria-current', 'true'); bar.scrollTo({ left: b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' }); } else b.removeAttribute('aria-current');
}
function visit(s) { // walk to a room that is near, jump to one that is far
  mark(s.id);
  if (!calm && Math.hypot(s.p[0] - me.x, s.p[2] - me.z) < 9 && go(s.p[0], s.p[2], s.p[1], { speed: 3.2, face: { yaw: s.yaw * rad, pitch: s.pitch * rad, fov: s.fov || 62 } })) return;
  fade(() => { halt(); place(s); });
}
function stepWalk(dt) {
  let moved = false;
  if (walkTo) {
    const w = walkTo; let left = w.v * dt;
    if (!calm && w.i < w.pts.length) { let rest = 0, a = me; for (let i = w.i; i < w.pts.length; i++) { rest += Math.hypot(w.pts[i].x - a.x, w.pts[i].z - a.z); a = w.pts[i]; } w.age = (w.age || 0) + dt; const ease = x => { x = Math.min(1, x); return x * x * (3 - 2 * x); }; left *= Math.min(.12 + .88 * ease(w.age / .7), .14 + .86 * ease(rest / .9)); }
    while (left > 0 && w.i < w.pts.length) { const p = w.pts[w.i], dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz); if (d <= left) { me.x = p.x; me.z = p.z; left -= d; w.i++; } else { me.x += dx / d * left; me.z += dz / d * left; left = 0; } }
    if (w.face) { const k = 1 - Math.exp(-dt * 3.2); me.fov += (w.face.fov - me.fov) * k; me.yaw += wrap(w.face.yaw - me.yaw) * k; me.pitch += (w.face.pitch - me.pitch) * k; }
    if (w.i >= w.pts.length && (!w.face || Math.abs(wrap(w.face.yaw - me.yaw)) + Math.abs(w.face.pitch - me.pitch) < 0.02)) walkTo = null;
    moved = true;
  }
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), r = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), t = (keys.arrowleft || keys.q ? 1 : 0) - (keys.arrowright || keys.e ? 1 : 0);
  if (!calm) {
    spin += (t * 1.6 - spin) * (1 - Math.exp(-dt * 8)); if (Math.abs(spin) > 2e-3) { me.yaw += spin * dt; moved = true; }
    const k = 1 - Math.exp(-dt * 20), y = owe.yaw * k, p = owe.pitch * k; if (Math.abs(owe.yaw) + Math.abs(owe.pitch) > 1e-5) { me.yaw += y; me.pitch += p; owe.yaw -= y; owe.pitch -= p; moved = true; } else owe.yaw = owe.pitch = 0;
  } else if (t) { me.yaw += t * dt * 1.6; moved = true; }
  if (f || r) walkTo = null;
  { const n = Math.hypot(f, r), v = n && (keys.shift ? 3.4 : 1.9) / n, s = Math.sin(me.yaw), c = Math.cos(me.yaw), wx = (-s * f + c * r) * v, wz = (-c * f - s * r) * v, k = !calm && !walkTo ? 1 - Math.exp(-dt * (n ? 7 : 9)) : 1; pace.x += (wx - pace.x) * k; pace.z += (wz - pace.z) * k; if (!n && Math.hypot(pace.x, pace.z) < .02) pace.x = pace.z = 0; }
  if (pace.x || pace.z) {
    const dx = pace.x * dt, dz = pace.z * dt;
    const tryTo = (x, z) => { if (clear(me.x, me.z, x, z, me.y)) { me.x = x; me.z = z; return true; } };
    if (isNaN(heightAt(me.x, me.z, me.y))) { const n = nearest(me.x, me.z, 2, me.y); if (n) { me.x = n.x; me.z = n.z; } }
    tryTo(me.x + dx, me.z + dz) || tryTo(me.x + dx, me.z) || tryTo(me.x, me.z + dz); moved = true;
  }
  const y = heightAt(me.x, me.z, me.y); if (!isNaN(y) && Math.abs(y - me.y) > 1e-4) { me.y += (y - me.y) * (1 - Math.exp(-dt * 9)); moved = true; }
  if (Math.abs(yawV) + Math.abs(pitchV) > 1e-4 && !drag) { me.yaw += yawV * dt; me.pitch += pitchV * dt; const k = Math.exp(-dt * 6); yawV *= k; pitchV *= k; moved = true; }
  me.pitch = Math.max(-1.35, Math.min(1.35, me.pitch));
  return moved;
}

// ---------- pointer and keys ----------
let drag = null, pinch = 0, hover = null; const ptrs = new Map();
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const ring = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false })); ring.visible = false; ring.renderOrder = 20; post.overlay.add(ring);
const quiet = () => { $('#hint').style.opacity = 0; };
function pick(e) { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, camera); ray.far = 25; return ray.intersectObjects(world.solid, false)[0]; }
canvas.addEventListener('pointerdown', e => {
  if (!world) return; canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); canvas.focus({ preventScroll: true }); quiet();
  if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp }; yawV = pitchV = 0; } else { drag = null; pinch = 0; }
});
canvas.addEventListener('pointermove', e => {
  if (!world) return;
  if (ptrs.size === 2 && ptrs.has(e.pointerId)) { ptrs.set(e.pointerId, e); const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) zoom(me.fov * pinch / d); pinch = d; return; }
  if (drag) {
    const k = camera.fov * rad / innerHeight, dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(8, e.timeStamp - drag.t) / 1000;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) { drag.moved = true; canvas.classList.add('drag'); if (walkTo) walkTo.face = null; ring.visible = false; }
    if (drag.moved) { if (!calm) { owe.yaw += dx * k; owe.pitch += dy * k; } else { me.yaw += dx * k; me.pitch += dy * k; } yawV = dx * k / dt * .6; pitchV = dy * k / dt * .6; wake(); }
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
  } else if (e.pointerType === 'mouse') hover = e;
});
const up = e => {
  ptrs.delete(e.pointerId); if (drag && !drag.moved && e.type === 'pointerup') { const h = pick(e); if (h) go(h.point.x, h.point.z, h.point.y, { reach: 2.2 }); }
  if (drag && e.timeStamp - drag.t > 60) yawV = pitchV = 0; drag = null; canvas.classList.remove('drag');
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { hover = null; ring.visible = false; wake(); });
canvas.addEventListener('wheel', e => { if (embed && !e.ctrlKey) return; e.preventDefault(); zoom(me.fov * Math.exp(e.deltaY * 0.0008)); }, { passive: false });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !world) return; const k = e.key.toLowerCase();
  if (/^(w|a|s|d|q|e|shift|arrow.*)$/.test(k)) { keys[k] = true; if (k.startsWith('arrow')) e.preventDefault(); if (k !== 'shift') quiet(); wake(); }
});
addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { keys = {}; });

// ---------- frame ----------
const zoneHere = () => zoneAt(me.x, me.z, me.y, 0.3), D = V.door, DOOR = D && { x: D.p[0] + Math.cos(D.closed * rad) * D.w / 2, y: D.p[1], z: D.p[2] - Math.sin(D.closed * rad) * D.w / 2 }, wet = z => !!V.water && SEES[z].has(V.water.zone);
const air = createAir(renderer, PHONE), film = createFilm(renderer, PHONE);
const CEILS = new Set(Object.values(V.zones).map(z => z.ceil)); let last = 0, slow = 0, doorA = D ? D.closed : 0, frames = 0;
function draw() {
  if (world.sun.update(camera.position, frozen)) wake(2);
  world.reflect.render(camera, zone); world.ao.render(camera);
  post.render(world.scene, camera, { air: air.slow ? null : air, film, time: calm ? 0 : time.value, zone, gains: gainOf });
}
function frame(t) {
  const dt = frozen ? 0 : Math.min(0.05, (t - last) / 1000 || 0.016), raw = t - last; last = t; if (document.hidden || !onScreen) return;
  if (stepWalk(dt)) wake(); look();
  const z = zoneHere(); if (z !== zone) { zone = z; planUi.room(z); } if ($('#where').textContent !== V.zones[zone].name) $('#where').textContent = V.zones[zone].name;
  if (applyGains(zone, frozen ? 1 : 1 - Math.exp(-dt * 2.6))) wake();
  planUi.me(me.x, me.z, me.yaw, camera.fov * camera.aspect, me.y);
  if (hover && !drag && !walkTo) { const h = pick(hover); hover = null; const n = h && h.face.normal.y > 0.6 && nearest(h.point.x, h.point.z, 0.25, h.point.y); ring.visible = !!n && Math.abs(n.y - h.point.y) < 0.12; if (ring.visible) ring.position.set(n.x, h.point.y + 0.012, n.z); wake(); }
  if (walkTo) ring.visible = false;
  const p = camera.position;
  if (D) { const ta = Math.hypot(p.x - DOOR.x, p.z - DOOR.z) < 2.1 && Math.abs(me.y - DOOR.y) < 1.5 ? D.open : D.closed; // the front door opens as you come near
  if (Math.abs(doorA - ta) > 0.1) { doorA = frozen ? ta : doorA + (ta - doorA) * (1 - Math.exp(-dt * 4)); world.door.rotation.y = doorA * rad; wake(); } }
  // Something moves in every room but the bathrooms. There, and with reduced motion, nothing is drawn until the visitor moves.
  world.water.visible = wet(zone); if (!calm && !frozen && kind(zone) !== 'bath') { time.value += dt; wake(); }
  world.motion.move(time.value, calm ? 0 : 1, renderer.domElement.height / (2 * Math.tan(camera.fov * rad / 2)));
  world.greenery.cull(zone); order(zone, world); for (const m of world.mirrors) m.visible = m.userData.zone === zone;
  if (dirty > 0) {
    dirty--; draw(); frames++;
    // A slow device first loses the light in the air (phones), then some sharpness.
    if (!frozen && raw < 400 && frames > 60) { slow = Math.max(0, slow + (raw > 28 ? 1 : -0.5)); if (slow > 40 && PHONE && !air.slow) { air.slow = true; slow = 0; } else if (slow > 40 && dpr > 0.8 && !params.has('hq')) { dpr = Math.max(0.8, dpr * 0.8); renderer.setPixelRatio(dpr); slow = 0; resize(); } }
  }
}
// Draws the tour frozen at one exact moment: { at: 'living' }, { x, z, yaw, pitch, fov } or { cam } of a measured photo, plus time in seconds.
async function still(o) {
  const s = o.cam ? {} : o.at ? SPOTS.find(s => s.id === o.at) : { p: [o.x, o.y || 0, o.z], yaw: o.yaw || 0, pitch: o.pitch || 0, fov: o.fov }; if (!s) throw new Error('No stop ' + o.at);
  frozen = true; exact = o.cam || null; if (exact) { place({ p: [exact.x, exact.y - EYE, exact.z], yaw: exact.yaw, pitch: exact.pitch }); me.x = exact.x; me.z = exact.z; me.y = exact.y - EYE; } else place(s); halt(); keys = {}; hover = null; ring.visible = false; time.value = o.time || 0; wake(6);
  await new Promise(done => { const f = () => dirty > 0 ? requestAnimationFrame(f) : done(); requestAnimationFrame(f); });
}

// ---------- start ----------
(async () => {
  resize(); addEventListener('resize', resize); if (PHONE) $('#hint').textContent = 'Drag to look around. Tap the floor to walk there.';
  onProgress(v => { $('#bar').value = v * 0.95; }); world = await loadWorld(renderer, camera, post);
  world.solid = world.root.children.filter(o => o.isMesh && o.userData.kind === 'lm' && !CEILS.has(o.userData.mat));
  planUi = drawPlan($('#planSvg'), id => visit(SPOTS.find(s => s.id === id)));
  const asked = () => SPOTS.find(s => s.id === location.hash.slice(1)); place(asked() || SPOTS.find(s => s.id === V.start)); zone = zoneHere(); applyGains(zone, 1); planUi.room(zone);
  for (const s of SPOTS) { const b = document.createElement('button'); b.textContent = s.name; b.dataset.id = s.id; b.onclick = () => visit(s); $('#rooms').append(b); }
  mark((asked() || { id: V.start }).id);
  const planBtn = $('#planBtn'), setPlan = v => { $('#plan').hidden = !v; planBtn.setAttribute('aria-expanded', v); }; planBtn.onclick = () => setPlan($('#plan').hidden); setPlan(innerWidth >= 1000 && !embed);
  addEventListener('hashchange', () => { const s = asked(); if (s) visit(s); });
  look(); world.greenery.cull(zone); order(zone, world); for (const m of world.mirrors) m.visible = m.userData.zone === zone; draw();
  $('#bar').value = 1; renderer.setAnimationLoop(frame); $('#load').classList.add('gone'); setTimeout(() => { $('#load').hidden = true; }, 900); if (!embed) canvas.focus({ preventScroll: true }); setTimeout(quiet, 9000);
  window.__villa = { V, still, resume() { frozen = false; exact = null; wake(); }, me, camera, world, renderer, place, go, visit, SPOTS, wake, get zone() { return zone; }, get walking() { return !!walkTo; } }; // for tools/shot.mjs
  document.documentElement.dataset.ready = '1';
})().catch(e => sorry('The tour could not load. Please check your connection and reload the page.', e));
