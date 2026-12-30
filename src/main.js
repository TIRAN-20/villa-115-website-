import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadWorld, applyGains, dollGains, gainOf, time, zoneAt, ZONES } from './world.js';
import { heightAt, nearest, path, clear } from './nav.js';
import { SPOTS, SHOTS } from './villa.js';
import { drawPlan } from './plan.js';
import { getLevel, setLevel, onLevel } from './level.js';
import { installToneMapping, createPost } from './post.js';
import { createAir } from './air.js';
import { createFilm } from './film.js';

const $ = s => document.querySelector(s), canvas = $('#view'), EYE = 1.55, rad = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, params = new URLSearchParams(location.search);
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch { $('#enter').textContent = 'WebGL is not available'; throw new Error('WebGL unavailable'); }
installToneMapping(renderer); const post = createPost(renderer);
let dpr = Math.min(devicePixelRatio || 1, 2); renderer.setPixelRatio(dpr);

const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 140); camera.rotation.order = 'YXZ'; camera.layers.enable(1); // layer 1: fine detail that reflections skip
const me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 62 };
let world, mode = 'walk', zone = 'hall', dirty = 3, orbit, shot = null, walkTo = null, tour = null, planUi, keys = {}, yawV = 0, pitchV = 0;
const wake = (n = 3) => { dirty = Math.max(dirty, n); };

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (shot) layoutShot(); wake();
}
const viewFov = () => { const a = camera.aspect; return a < 1 ? Math.min(82, me.fov * (1 + (1 - a) * 0.45)) : me.fov; };

function place(s) { me.x = s.p[0]; me.z = s.p[2]; const y = heightAt(me.x, me.z); me.y = isNaN(y) ? s.p[1] : y; me.yaw = s.yaw * rad; me.pitch = s.pitch * rad; me.fov = s.fov || 62; walkTo = null; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- walking ----------
const pace = { x: 0, z: 0 }, owe = { yaw: 0, pitch: 0 }; let spin = 0; const halt = () => { yawV = pitchV = spin = owe.yaw = owe.pitch = pace.x = pace.z = 0; }; const weight = () => world.lively && !calm; // LEVEL 7

function go(x, z, opt = {}) {
  const t = nearest(x, z, opt.reach || 1.4); if (!t) return false;
  const pts = path(nearest(me.x, me.z, 2) || me, t); if (!pts) return false;
  walkTo = { pts, i: 1, v: opt.speed || 2.1, face: opt.face, done: opt.done, look: opt.look }; wake(); return true;
}
function fade(fn) { const f = $('#fade'); f.classList.add('on'); setTimeout(() => { fn(); wake(6); requestAnimationFrame(() => f.classList.remove('on')); }, calm ? 0 : 260); }
function visit(s, done) {
  const len = Math.hypot(s.p[0] - me.x, s.p[2] - me.z);
  const face = { yaw: s.yaw * rad, pitch: s.pitch * rad, fov: s.fov || 62 };
  if (!calm && len < 9 && go(s.p[0], s.p[2], { speed: 3.2, face, done })) return;
  fade(() => { place(s); done && done(); });
}
function stepWalk(dt) {
  let moved = false;
  if (walkTo) {
    const w = walkTo; let left = w.v * dt; if (weight() && w.i < w.pts.length) { let rest = 0, a = me; for (let i = w.i; i < w.pts.length; i++) { rest += Math.hypot(w.pts[i].x - a.x, w.pts[i].z - a.z); a = w.pts[i]; } w.age = (w.age || 0) + dt; const ease = x => { x = Math.min(1, x); return x * x * (3 - 2 * x); }; left *= Math.min(.12 + .88 * ease(w.age / .7), .14 + .86 * ease(rest / .9)); }
    while (left > 0 && w.i < w.pts.length) { const p = w.pts[w.i], dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz); if (d <= left) { me.x = p.x; me.z = p.z; left -= d; w.i++; } else { me.x += dx / d * left; me.z += dz / d * left; left = 0; } }
    const k = 1 - Math.exp(-dt * 3.2);
    if (w.i < w.pts.length && w.look) { // face where the path leads
      let rem = 0.9, i = w.i, ax = me.x, az = me.z; while (i < w.pts.length) { const p = w.pts[i], d = Math.hypot(p.x - ax, p.z - az); if (d >= rem) { ax += (p.x - ax) * rem / d; az += (p.z - az) * rem / d; break; } rem -= d; ax = p.x; az = p.z; i++; }
      if (Math.hypot(ax - me.x, az - me.z) > 0.25) { me.yaw += wrap(Math.atan2(me.x - ax, me.z - az) - me.yaw) * k * .8; me.pitch += (-0.06 - me.pitch) * k * .6; }
    } else if (w.face) { me.fov += (w.face.fov - me.fov) * k; me.yaw += wrap(w.face.yaw - me.yaw) * k; me.pitch += (w.face.pitch - me.pitch) * k; }
    if (w.i >= w.pts.length && (!w.face || Math.abs(wrap(w.face.yaw - me.yaw)) + Math.abs(w.face.pitch - me.pitch) < 0.02)) { const d = w.done; walkTo = null; d && d(); }
    moved = true;
  }
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), r = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), t = (keys.arrowleft || keys.q ? 1 : 0) - (keys.arrowright || keys.e ? 1 : 0);
  if (weight()) { // LEVEL 7: the camera has weight, so it turns, starts and stops softly
    spin += (t * 1.6 - spin) * (1 - Math.exp(-dt * 8)); if (Math.abs(spin) > 2e-3) { me.yaw += spin * dt; moved = true; }
    const k = 1 - Math.exp(-dt * 20), y = owe.yaw * k, p = owe.pitch * k; if (Math.abs(owe.yaw) + Math.abs(owe.pitch) > 1e-5) { me.yaw += y; me.pitch += p; owe.yaw -= y; owe.pitch -= p; moved = true; } else owe.yaw = owe.pitch = 0;
  } else if (t) { me.yaw += t * dt * 1.6; moved = true; }
  if (f || r) walkTo = null;
  { const n = Math.hypot(f, r), v = n && (keys.shift ? 3.4 : 1.9) / n, s = Math.sin(me.yaw), c = Math.cos(me.yaw), wx = (-s * f + c * r) * v, wz = (-c * f - s * r) * v, k = weight() && !walkTo ? 1 - Math.exp(-dt * (n ? 7 : 9)) : 1; pace.x += (wx - pace.x) * k; pace.z += (wz - pace.z) * k; if (!n && Math.hypot(pace.x, pace.z) < .02) pace.x = pace.z = 0; }
  if (pace.x || pace.z) {
    const dx = pace.x * dt, dz = pace.z * dt;
    const tryTo = (x, z) => { if (clear(me.x, me.z, x, z)) { me.x = x; me.z = z; return true; } };
    if (isNaN(heightAt(me.x, me.z))) { const n = nearest(me.x, me.z, 2); if (n) Object.assign(me, n); }
    tryTo(me.x + dx, me.z + dz) || tryTo(me.x + dx, me.z) || tryTo(me.x, me.z + dz); moved = true;
  }
  const y = heightAt(me.x, me.z); if (!isNaN(y) && Math.abs(y - me.y) > 1e-4) { me.y += (y - me.y) * (1 - Math.exp(-dt * 9)); moved = true; }
  if (Math.abs(yawV) + Math.abs(pitchV) > 1e-4 && !drag) { me.yaw += yawV * dt; me.pitch += pitchV * dt; const k = Math.exp(-dt * 6); yawV *= k; pitchV *= k; moved = true; }
  me.pitch = Math.max(-1.35, Math.min(1.35, me.pitch));
  return moved;
}

// ---------- pointer ----------
let drag = null; const ptrs = new Map(); let pinch = 0;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const ring = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, toneMapped: false })); ring.visible = false; ring.renderOrder = 20;
function pick(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, camera); ray.far = 25;
  return ray.intersectObjects(world.solid, false)[0];
}
canvas.addEventListener('pointerdown', e => {
  if (!world || mode === 'doll' || mode === 'photo') return; canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); canvas.focus({ preventScroll: true });
  if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp }; yawV = pitchV = 0; } else { drag = null; pinch = 0; }
  if (mode === 'tour') setMode('walk'); $('#hint').style.opacity = 0;
});
canvas.addEventListener('pointermove', e => {
  if (!world || mode !== 'walk') return;
  if (ptrs.size === 2 && ptrs.has(e.pointerId)) { ptrs.set(e.pointerId, e); const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) me.fov = Math.max(32, Math.min(78, me.fov * pinch / d)); pinch = d; wake(); return; }
  if (drag) {
    const k = camera.fov * rad / innerHeight, dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(8, e.timeStamp - drag.t) / 1000;
    const soft = weight();
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) { drag.moved = true; canvas.classList.add('drag'); if (walkTo) walkTo.face = null; ring.visible = false; }
    if (drag.moved) { if (soft) { owe.yaw += dx * k; owe.pitch += dy * k; } else { me.yaw += dx * k; me.pitch += dy * k; } yawV = dx * k / dt * .6; pitchV = dy * k / dt * .6; wake(); }
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
  } else if (e.pointerType === 'mouse') hover = e;
});
let hover = null;
const up = e => {
  ptrs.delete(e.pointerId); if (drag && !drag.moved && e.type === 'pointerup' && mode === 'walk') { const h = pick(e); if (h) go(h.point.x, h.point.z, { reach: 2.2 }); }
  if (drag && e.timeStamp - drag.t > 60) yawV = pitchV = 0; drag = null; canvas.classList.remove('drag');
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { hover = null; ring.visible = false; wake(); });
canvas.addEventListener('wheel', e => { if (mode !== 'walk') return; e.preventDefault(); me.fov = Math.max(32, Math.min(78, me.fov * Math.exp(e.deltaY * 0.0008))); wake(); }, { passive: false });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !world) return; const k = e.key.toLowerCase();
  if (k === 'escape' && mode !== 'walk') return setMode('walk');
  if (/^[0-9]$/.test(k)) { setLevel(+k); return toast(`Level ${getLevel()}`); }
  if (e.target.matches && e.target.matches('[role=slider]')) return;
  if (/^(w|a|s|d|q|e|shift|arrow.*)$/.test(k)) { if (mode === 'tour' && k !== 'shift') setMode('walk'); if (mode !== 'walk') return; keys[k] = true; if (k.startsWith('arrow')) e.preventDefault(); wake(); }
});
addEventListener('keyup', e => { delete keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { keys = {}; });

// ---------- modes ----------
function setMode(m) {
  if (m === mode) return; const was = mode; mode = m; shot = null; walkTo = null; tour = null; halt(); keys = {};
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  $('#compare').hidden = $('#shots').hidden = m !== 'photo'; $('#rooms').hidden = m === 'photo' || m === 'doll'; $('#caption').hidden = m !== 'tour' && m !== 'photo'; $('#hint').style.opacity = 0; ring.visible = false;
  document.body.dataset.mode = m;
  if (was === 'doll') doll(false);
  if (was === 'photo') { camera.clearViewOffset(); camera.near = 0.05; const n = nearest(camera.position.x, camera.position.z, 3); if (n) { me.x = n.x; me.z = n.z; me.y = heightAt(n.x, n.z); } camera.rotation.z = 0; }
  if (m === 'doll') doll(true);
  if (m === 'photo') openShot(SHOTS[0]);
  if (m === 'tour') startTour();
  if (m === 'walk') { applyGains(zone = zoneAt(me.x, me.z), 1); }
  wake(8);
}
function doll(on) {
  const w = world; w.sky.visible = w.trees.visible = w.ground.visible = !on; w.caps.section(on); w.panes.visible = !on; w.mirrors.forEach(m => m.visible = false);
  for (const o of w.root.children) if (o.userData.src) o.visible = !(on && (o.userData.src === 'upper' || o.userData.mat === 'ceil' || o.userData.mat === 'roof'));
  renderer.clippingPlanes = on ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), 2.35)] : [];
  planUi.el.closest('#plan').style.visibility = on ? 'hidden' : '';
  if (on) {
    camera.near = 0.5; dollGains();
    orbit = new OrbitControls(camera, canvas); orbit.target.set(0.2, -0.2, -0.6); if (camera.aspect < 1) camera.position.set(17, 25, 0.5); else camera.position.set(6.5, 14.5, 11.5); camera.fov = 40; camera.updateProjectionMatrix(); orbit.maxPolarAngle = 1.35; orbit.minDistance = 5; orbit.maxDistance = 40; orbit.enableDamping = true; orbit.autoRotate = !calm; orbit.autoRotateSpeed = 0.5; orbit.addEventListener('start', () => { orbit.autoRotate = false; }); orbit.addEventListener('change', () => wake());
  } else { orbit.dispose(); orbit = null; camera.near = 0.05; }
  w.refresh(hdr() ? getLevel() : 0, on);
}

function startTour() { tour = { i: -1, t: 0, wait: 0 }; nextStop(); }
function nextStop() {
  if (!tour) return; tour.i++; if (tour.i >= SPOTS.length) return setMode('walk'); const s = SPOTS[tour.i], T = tour; T.wait = 0; T.dwell = false;
  const say = () => { if (tour !== T) return; $('#caption').textContent = s.t; $('#caption').hidden = false; T.dwell = true; T.yaw = me.yaw; };
  $('#caption').hidden = true;
  if (T.i === 0 || calm || !go(s.p[0], s.p[2], { speed: 1.55, look: true, face: { yaw: s.yaw * rad, pitch: s.pitch * rad, fov: s.fov || 62 }, done: say })) fade(() => { place(s); say(); });
}
function stepTour(dt) { if (!tour || !tour.dwell) return; tour.wait += dt; if (!calm) me.yaw = tour.yaw + Math.sin(tour.wait * 0.42) * 0.2; if (tour.wait > 6.6) nextStop(); wake(); }

// ---------- photo comparison ----------
let split = 50;
function openShot(s) {
  shot = s; const img = $('#cmpImg'); img.src = `photos/${String(s.id).padStart(2, '0')}.jpg`; $('#caption').textContent = s.t;
  document.querySelectorAll('#shots button').forEach(b => b.setAttribute('aria-current', +b.dataset.id === s.id));
  layoutShot(); applyGains(zone = s.zone, 1); wake(8);
}
function layoutShot() {
  const c = shot.cam, land = shot.w > shot.h, W = innerWidth, Hh = innerHeight, top = W < 760 ? 122 : 64, bot = 158, k = Math.min(W / shot.w, (Hh - top - bot) / shot.h), w = shot.w * k, h = shot.h * k, x = (W - w) / 2, y = top + (Hh - top - bot - h) / 2;
  const fpx = c[6] * 1331 * (land ? 1 : 4 / 3) * k; camera.fov = 2 * Math.atan(Hh / 2 / fpx) / rad; camera.aspect = W / Hh;
  camera.setViewOffset(W, Hh, 0, Hh / 2 - (y + h / 2), W, Hh); camera.near = shot.zone === 'court' && shot.id !== 39 ? 1 : 0.05; camera.position.set(c[0], c[1], c[2]); camera.rotation.set(c[4], c[3], c[5], 'YXZ'); camera.updateProjectionMatrix();
  Object.assign($('#cmpImg').style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); shot.rect = { x, y, w, h };
  document.querySelector('.tag.left').style.cssText = `left:${x + 10}px;top:${y + 10}px`; document.querySelector('.tag.right').style.cssText = `right:${W - x - w + 10}px;top:${y + 10}px`; setSplit(split);
}
function setSplit(p) { split = Math.max(0, Math.min(100, p)); const r = shot.rect, b = $('#cmpBar'); Object.assign(b.style, { left: r.x + r.w * split / 100 + 'px', top: r.y + 'px', height: r.h + 'px' }); b.setAttribute('aria-valuenow', Math.round(split)); $('#cmpImg').style.clipPath = `inset(0 ${100 - split}% 0 0)`; }
{
  const b = $('#cmpBar'); let on = false; b.addEventListener('pointerdown', e => { on = true; b.setPointerCapture(e.pointerId); }); b.addEventListener('pointermove', e => { if (on) setSplit((e.clientX - shot.rect.x) / shot.rect.w * 100); }); b.addEventListener('pointerup', () => on = false); b.addEventListener('pointercancel', () => on = false);
  b.addEventListener('keydown', e => { const d = { ArrowLeft: -4, ArrowRight: 4, Home: -100, End: 100 }[e.key]; if (d) { setSplit(split + d); e.preventDefault(); } });
}

// ---------- frame ----------
const NAMES = { hall: 'Living & dining', corr: 'Hallway', bedA: 'Bedroom 1', bedB: 'Bedroom 2', bA: 'Bath 1', bB: 'Bath 2', court: 'Pool court', ext: 'Garden', front: 'Entrance' };
let last = 0, slow = 0, doorA = 90, frames = 0, frozen = false;
const hdr = () => getLevel() > 0 && post.supported;
function draw() {
  if (world.sunny && world.sun.update(mode === 'doll' ? orbit.target : camera.position, frozen || mode === 'doll')) wake(2);
  if (world.shiny && mode !== 'doll') world.reflect.render(camera, zone);
  if (world.fine) world.ao.render(camera);
  if (hdr()) post.render(world.scene, camera, effects()); else renderer.render(world.scene, camera);
}
// LEVEL 6: the air. Not in the dollhouse, and Compare photos stays clean.
// LEVEL 8: the film finish. Compare photos gets the colours and smooth edges, but no vignette or grain.
let air = null, film = null; const phone = matchMedia('(pointer: coarse)').matches;
function effects() {
  const clean = mode === 'photo' || mode === 'doll', on = world.sunny && getLevel() >= 6 && !clean && !alone; if (on && !air) air = createAir(renderer, phone); if (!on && air && getLevel() < 6) air.release();
  const shot8 = world.sunny && getLevel() >= 8 && !alone; if (shot8 && !film) film = createFilm(renderer, phone); if (!shot8 && film && getLevel() < 8) film.release();
  return { air: on && !air.slow ? air : null, film: shot8 ? film : null, still: mode === 'photo', time: calm ? 0 : time.value, zone, gains: gainOf };
}
let toastT; function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1200); }
// Shows the small shadows of LEVEL 4 alone, in black and white. For checking, not for visitors.
let alone = null;
function aoAlone(on) {
  if (alone) { alone.forEach(o => { o.visible = true; }); alone = null; world.scene.background = null; } post.raw = on; world.ao.view = on; if (!on) return;
  alone = [world.sky, world.ground, world.panes, world.greenery.root, ...world.root.children.filter(o => o.userData.mat === 'sheer' || o.userData.mat === 'frost')].filter(o => o.visible); alone.forEach(o => { o.visible = false; }); world.scene.background = new THREE.Color(1, 1, 1);
}
// Freeze the tour at one exact moment and draw it: { at: 'pool' } | { photo: 6 } | { doll: true } | { x, z, yaw, pitch, fov }, plus level and time.
async function still(o = {}) {
  frozen = true; if (alone) aoAlone(false); if (o.level !== undefined) setLevel(o.level);
  if (world.loading) await world.loading.then(() => world.refresh(getLevel(), mode === 'doll'));
  if (o.photo !== undefined) { const s = SHOTS.find(s => s.id === +o.photo); if (!s) throw new Error('No photo ' + o.photo); setMode('photo'); openShot(s); }
  else if (o.doll) { setMode('walk'); setMode('doll'); orbit.autoRotate = false; }
  else { const s = o.at ? SPOTS.find(s => s.id === o.at) : { p: [o.x, 0, o.z], yaw: o.yaw || 0, pitch: o.pitch || 0, fov: o.fov }; if (!s) throw new Error('No stop ' + o.at); setMode('walk'); place(s); }
  if (o.ao && world.fine) aoAlone(true);
  halt(); keys = {}; hover = null; ring.visible = false; time.value = o.time || 0; wake(6);
  await new Promise(done => { const f = () => dirty > 0 ? requestAnimationFrame(f) : done(); requestAnimationFrame(f); });
  return shot ? shot.rect : null;
}
function frame(t) {
  const dt = frozen ? 0 : Math.min(0.05, (t - last) / 1000 || 0.016), raw = t - last; last = t; if (document.hidden) return;
  if (mode === 'walk' || mode === 'tour') {
    stepTour(dt); if (stepWalk(dt)) wake();
    camera.position.set(me.x, me.y + EYE, me.z); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ'); const f = viewFov(); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    const z = zoneAt(me.x, me.z); if (z !== zone) { zone = z; planUi.room(z); } $('#where').textContent !== NAMES[zone] && ($('#where').textContent = NAMES[zone]);
    if (applyGains(zone, frozen ? 1 : 1 - Math.exp(-dt * 2.6))) wake();
    planUi.me(me.x, me.z, me.yaw, camera.fov * camera.aspect);
    if (hover && !drag && !walkTo) { const h = pick(hover); hover = null; const n = h && h.face.normal.y > 0.6 && nearest(h.point.x, h.point.z, 0.25); ring.visible = !!n && Math.abs(heightAt(n.x, n.z) - h.point.y) < 0.12; if (ring.visible) ring.position.set(n.x, h.point.y + 0.012, n.z); wake(); }
    if (walkTo) ring.visible = false;
  } else if (orbit) orbit.update();
  const p = camera.position, near = mode !== 'doll' && mode !== 'photo' && Math.hypot(p.x - 6.1, p.z + 0.7) < 2.1, ta = near ? 176 : 90;
  if (world.door && Math.abs(doorA - ta) > 0.1) { doorA = frozen ? ta : doorA + (ta - doorA) * (1 - Math.exp(-dt * 4)); world.door.rotation.y = doorA * rad; wake(); }
  // LEVEL 7 moves things you can see from every room but the bathrooms. In Compare photos it holds still.
  const wet = zone === 'court' || zone === 'hall' || mode === 'doll', lively = world.lively && !calm && mode !== 'photo'; world.water.visible = mode !== 'doll' && wet; if ((world.lively ? lively && !/^b[AB]$/.test(zone) || mode === 'doll' && !calm : wet && !calm) && !frozen) { time.value += dt; wake(); }
  if (world.lively) world.motion.move(time.value, lively ? 1 : 0, renderer.domElement.height / (2 * Math.tan(camera.fov * rad / 2)));
  if (world.greenery) { world.greenery.cull(zone, p.x, mode === 'doll'); world.order(zone, camera.near, world.greenery.root.visible && mode !== 'doll'); }
  for (const m of world.mirrors) m.visible = mode !== 'doll' && m.userData.zone === zone;
  if (dirty > 0) { dirty--; draw(); frames++;
    if (!frozen && raw < 400 && frames > 60) { slow += raw > 28 ? 1 : -0.5; if (slow < 0) slow = 0; if (slow > 40 && phone && air && !air.slow && getLevel() >= 6) { air.slow = true; slow = 0; } else if (slow > 40 && dpr > 0.8 && !params.has('hq')) { dpr = Math.max(0.8, dpr * 0.8); renderer.setPixelRatio(dpr); slow = 0; resize(); } } }
}

// ---------- start ----------
(async () => {
  resize(); addEventListener('resize', resize); if (matchMedia('(pointer: coarse)').matches) $('#hint').textContent = 'Drag to look around. Tap the floor to walk there.';
  world = await loadWorld(renderer, v => { $('#bar').value = v * 0.96; });
  world.solid = world.root.children.filter(o => o.isMesh && o.userData.kind === 'lm' && !/ceil/.test(o.userData.mat)); 
  renderer.toneMappingExposure = 1; world.capture(); world.finish(); for (const r of [world.water, ...world.mirrors]) r.getReflectionCamera(camera).layers.set(0);
  const refresh = () => world.refresh(hdr() ? getLevel() : 0, mode === 'doll');
  onLevel(() => { const on = hdr(); world.setHDR(on); refresh(); if (world.loading) world.loading.then(() => { refresh(); wake(4); }, e => console.warn('Files for this LEVEL did not load:', e)); (on ? post.overlay : world.scene).add(ring); if (!on) post.release(); wake(4); });
  planUi = drawPlan($('#planSvg'), id => { if (mode === 'photo' || mode === 'doll') setMode('walk'); else if (mode === 'tour') setMode('walk'); visit(SPOTS.find(s => s.id === id)); });
  const start = SPOTS.find(s => s.id === (params.get('at') || location.hash.slice(1) || 'living')) || SPOTS[2]; place(start); zone = zoneAt(me.x, me.z); applyGains(zone, 1); planUi.room(zone);
  for (const s of SPOTS) { const b = document.createElement('button'); b.textContent = s.name; b.onclick = () => { if (mode === 'tour') setMode('walk'); document.querySelectorAll('#rooms button').forEach(q => q.removeAttribute('aria-current')); b.setAttribute('aria-current', 'true'); visit(s); }; $('#rooms').append(b); }
  for (const s of SHOTS) { const b = document.createElement('button'); b.dataset.id = s.id; b.innerHTML = `<img loading="lazy" src="photos/${String(s.id).padStart(2, '0')}s.jpg" alt="${s.t}">`; b.onclick = () => openShot(s); $('#shots').append(b); }
  document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  const planBtn = $('#planBtn'), setPlan = v => { $('#plan').hidden = !v; planBtn.setAttribute('aria-expanded', v); }; planBtn.onclick = () => setPlan($('#plan').hidden); if (innerWidth < 760) setPlan(false);
  // Wait for the files of this LEVEL, so the look never jumps after the visitor walks in. On a very slow line, open after 20 seconds and let them follow.
  if (world.loading) await Promise.race([world.loading.catch(() => {}), new Promise(done => setTimeout(done, 20000))]);
  camera.position.set(me.x, me.y + EYE, me.z); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ'); draw();
  $('#bar').value = 1; const go1 = $('#enter'); go1.disabled = false; go1.textContent = 'Enter the villa'; renderer.setAnimationLoop(frame);
  go1.onclick = () => { $('#load').classList.add('gone'); setTimeout(() => $('#load').hidden = true, 900); canvas.focus(); setTimeout(() => $('#hint').style.opacity = 0, 9000); };
  if (params.has('skip')) { $('#load').hidden = true; }
  window.__villa = { still, post, resume() { frozen = false; wake(); }, setLevel, get level() { return getLevel(); }, me, camera, world, renderer, setMode, openShot, SHOTS, SPOTS, place, go, visit, ZONES, setSplit, heightAt, wake, get zone() { return zone; }, get mode() { return mode; }, get walking() { return !!walkTo; }, get tour() { return tour; } };
  document.documentElement.dataset.ready = '1';
})().catch(e => { console.error(e); $('#enter').textContent = 'The tour could not load. Reload to try again.'; });
