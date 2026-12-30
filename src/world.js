import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ROOMS, H } from './villa.js';
import { untone } from './post.js';
import { createGreenery } from './greenery.js';
import { roundEdges, closeGaps } from './edges.js';
import * as surfaces from './surfaces.js';
import * as sun from './sun.js';
import * as ao from './ao.js';
import * as reflect from './reflect.js';
import * as motion from './motion.js';
import { tint } from './film.js';

const A = 'assets/';
export const WATER_Y = -0.235;
const box = id => { const r = ROOMS.find(r => r.id === id).box; return [r[0], 0, r[2], r[1], H, r[3]]; };

// One entry per lighting zone. e: exposure that makes the zone read like the photographs,
// probe: where its reflection cube is captured, box: room box used to parallax-correct reflections.
export const ZONES = {
  hall: { e: 9.2, wb: [1.04, 0.98, 1.03], probe: [3.0, 1.35, -1.0], box: box('hall') },
  corr: { e: 8, wb: [0.9, 0.98, 1.2], probe: [-1.1, 1.4, -0.9], box: box('corr') },
  bedA: { e: 16, wb: [0.88, 0.97, 1.16], probe: [-3.5, 1.4, -4.0], box: box('bedA') },
  bedB: { e: 16, wb: [0.88, 0.97, 1.16], probe: [-3.4, 1.4, 0.1], box: box('bedB') },
  bA: { e: 6, wb: [0.95, 0.99, 1.1], probe: [-1.5, 1.5, -4.1], box: box('bA') },
  bB: { e: 6, probe: [-1.6, 1.5, 1.2], box: box('bB') },
  court: { e: 3.3, wb: [1.05, 1, 0.94], probe: [3.4, 1.1, 1.0], box: [0, -0.185, 0, 6.02, 9, 4.28] },
  ext: { e: 1.4, wb: [1.04, 1, 0.95], probe: [-7.8, 1.4, 0], box: null },
  front: { e: 1.05, wb: [1.05, 1, 0.94], probe: [8.4, 1.4, -4.2], box: null },
};
const wingZone = (x, z) => (x > -2.6 && z > 0.28 ? 'bB' : z < -3.02 ? 'bA' : 'corr');

export const time = { value: 0 };
const gains = {}; for (const z in ZONES) gains[z] = ZONES[z].e;
const all = [];      // every zone material, for per-frame gain updates
const basics = [];   // unlit sky and trees

const POOL_GLSL = /* glsl */`
uniform float uTime;
float caustic(vec2 p){ float t=uTime*.45; vec2 i=p; float c=1.; const float k=.006;
  for(int n=0;n<4;n++){ float q=t*(1.-(3.5/float(n+1))); i=p+vec2(cos(q-i.x)+sin(q+i.y),sin(q-i.y)+cos(q+i.x)); c+=1./length(vec2(p.x/(sin(i.x+q)/k),p.y/(cos(i.y+q)/k))); }
  c/=4.; c=1.17-pow(max(c,0.),1.4); return min(pow(abs(c),8.),1.); }`;

function patch(mat, zone, kind, vcScale) {
  const z = ZONES[zone], pool = mat.name === 'pool' || mat.name === 'coping', sheer = mat.name === 'sheer';
  mat.userData = { zone, kind, u2: { ...surfaces.uniforms(zone), ...sun.uniforms(zone), ...ao.uniforms(zone), ...reflect.uniforms(), ...motion.uniforms() } };
  mat.userData.uTint = { value: new THREE.Vector3(1, 1, 1) }; mat.dithering = true;
  mat.onBeforeCompile = s => {
    const u = s.uniforms;
    u.uVc = mat.userData.uVc = mat.userData.uVc || { value: 1 };
    u.uWB = { value: new THREE.Vector3(...(z.wb || [1, 1, 1])) };
    u.uRef = { value: 1 }; mat.userData.uRef = u.uRef;
    u.uProbe = { value: new THREE.Vector3(...z.probe) };
    const b = z.box || [-1e4, -1e4, -1e4, 1e4, 1e4, 1e4];
    u.uB0 = { value: new THREE.Vector3(b[0], b[1], b[2]) }; u.uB1 = { value: new THREE.Vector3(b[3], b[4], b[5]) };
    u.uTime = time; Object.assign(u, mat.userData.u2); u.uTint = mat.userData.uTint;
    if (sheer) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + motion.SHEER);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + (sheer ? motion.VERTEX_PARS : ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform vec3 uProbe,uB0,uB1; uniform vec3 uWB,uTint; uniform float uVc,uRef;${pool ? POOL_GLSL : ''}`);
    f = f.replace('#include <alphamap_fragment>', 'diffuseColor.rgb *= uTint;\n#include <alphamap_fragment>');
    // Reflections: intersect the ray with the room box so they line up with the walls.
    let env = THREE.ShaderChunk.envmap_physical_pars_fragment;
    const key = 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );';
    if (!env.includes(key)) console.warn('three.js envmap chunk changed; box projection disabled');
    if (z.box) env = env.replace(key, key + `
      { vec3 inv=1./(reflectVec+vec3(1e-5)); vec3 m=max((uB1-vWP)*inv,(uB0-vWP)*inv); float d=max(min(min(m.x,m.y),m.z),0.);
        reflectVec=normalize(vWP+reflectVec*d-uProbe); }`);
    f = f.replace('#include <envmap_physical_pars_fragment>', env);
    // Diffuse comes only from the path-traced bake; probes add specular, dimmed where the bake is dark.
    let maps = THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', '')
      .replace('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )', 'irradiance *= uWB;\n' + surfaces.LIGHT + sun.LIGHT + motion.LIGHT + ao.LIGHT + '#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )')
      .replace('radiance += iblRadiance;', 'radiance += iblRadiance * mix( clamp( pow( dot( irradiance, vec3(.333) ) / uRef, .6 ), .06, 1. ), .8, metalnessFactor );');
    maps += reflect.LIGHT; if (kind === 'vc') { maps = maps.replace('#ifdef USE_LIGHTMAP', 'irradiance += vColor.rgb * uVc;\n#ifdef USE_LIGHTMAP'); f = f.replace('#include <color_fragment>', ''); }
    if (kind === 'gl') maps = maps.replace(/radiance \+= iblRadiance \*.*;/, 'radiance += iblRadiance;');
    f = f.replace('#include <lights_fragment_maps>', maps);
    if (pool) f = f.replace('#include <map_fragment>', `
      { float under=smoothstep(${WATER_Y.toFixed(2)}+.004,${WATER_Y.toFixed(2)}-.004,vWP.y); float dep=max(${WATER_Y.toFixed(2)}-vWP.y,0.);
        vec2 wob=vec2(sin(vWP.x*7.+vWP.y*5.+uTime*1.3)+sin(vWP.z*11.-uTime*.9),cos(vWP.z*8.+vWP.y*6.+uTime*1.1)+sin(vWP.x*9.+uTime*.7))*.006*under*min(dep*3.,1.);
        diffuseColor*=texture2D(map,vMapUv+wob);
        vec3 V=normalize(cameraPosition-vWP); float path=dep*(1.+1./max(V.y*.75+.25,.3));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.62,.62)*exp(-vec3(.70,.20,.17)*path)*(1.
#ifndef L5
          +.5*caustic(vWP.xz*2.6+vWP.y*1.7)
#endif
          ),under); ${reflect.POOL} }`);
    f = f.replace('#include <metalnessmap_fragment>', reflect.GLOSS + '#include <metalnessmap_fragment>');
    // Degenerate normals can yield NaN, which would spread through the reflection mips.
    f = f.replace('#include <opaque_fragment>', reflect.EDGE + 'outgoingLight = min( mix( vec3(0.), outgoingLight, vec3( greaterThanEqual( outgoingLight, vec3(0.) ) ) ), vec3(40.) );\nif ( !( dot( outgoingLight, vec3(1.) ) >= 0. ) ) outgoingLight = vec3(0.);\n#include <opaque_fragment>\n' + ao.VIEW);
    s.fragmentShader = surfaces.fragment(f).replace('void main() {', sun.FRAG_PARS + ao.FRAG_PARS + reflect.PARS + motion.PARS + 'void main() {').replace('s.color=uSunC*uSunG*v', 's.color=uSunC*uSunG*v*gCaustic').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + reflect.SPECULAR); s.vertexShader = surfaces.vertex(s.vertexShader);
  };
  mat.customProgramCacheKey = () => [kind, !!z.box, pool, sheer].join();
  mat.userData.vcScale = vcScale;
  all.push(mat);
  return mat;
}

// Exposure of a zone. From LEVEL 3 each zone has its own grade, and the eye settles in steps of light rather than evenly:
// quickly when it gets brighter, slowly when it gets darker.
let sunny = false; const E = z => ZONES[z].e * (sunny ? sun.LOOK[z].e : 1);
export function applyGains(cam, blend = 1) {
  const c = E(cam); let moving = false;
  for (const z in ZONES) {
    const from = !sunny ? 0.24 : E(z) > c ? sun.toDark : sun.toBright(cam, z), t = z === cam ? c : Math.pow(c, from) * Math.pow(E(z), 1 - from), g = sunny && blend < 1 ? gains[z] * Math.pow(t / gains[z], blend * (t > gains[z] ? 0.6 : 1.1)) : gains[z] + (t - gains[z]) * blend;
    if (Math.abs(g - gains[z]) > 1e-3) moving = true; gains[z] = g;
  }
  setGains(); return moving;
}
// Dollhouse: every room at its own exposure, daylight areas held back so walls do not clip.
export function dollGains() { for (const z in ZONES) gains[z] = E(z) * ({ court: 0.8, ext: 0.62, front: 0.72 }[z] || 0.85); setGains(); }
function setGains() {
  for (const z in ZONES) sun.setGain(z, gains[z], E(z));
  for (const m of all) {
    const g = gains[m.userData.zone], { kind, range, vcScale } = m.userData;
    if (kind === 'lm') m.lightMapIntensity = Math.PI * range * g;
    m.userData.uVc = m.userData.uVc || { value: 1 }; m.userData.uVc.value = Math.PI * (vcScale || 0) * g;
    m.userData.u2.uPaneG.value = g / E(m.userData.zone); if (m.userData.uRef) m.userData.uRef.value = Math.PI * 0.42;
    m.envMapIntensity = envOn * g / E(m.userData.zone);
  }
  for (const b of basics) b.mat.color.copy(b.base).multiplyScalar(gains[b.zone]);
  if (greenery) greenery.gains(gains);
}
let greenery = null, skins = null, envOn = 1; const PHONE = matchMedia('(pointer: coarse)').matches;
export const gainOf = z => gains[z];

const unlit = (mat, zone, k = 1) => { basics.push({ mat, zone, base: mat.color.clone().multiplyScalar(k) }); return mat; };

export async function loadWorld(renderer, onProgress) {
  const scene = new THREE.Scene(), groups = {}, tl = new THREE.TextureLoader();
  const meta = await (await fetch(A + 'meta.json')).json();
  const parts = {}; const report = () => { const v = Object.values(parts); onProgress(v.reduce((a, b) => a + b, 0) / (meta.lights ? Object.keys(meta.lights).length * 0.5 + 6 : 6)); };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const lm = {};
  const jobs = Object.keys(meta.lights).map(async n => { const t = await tl.loadAsync(A + n + '.webp'); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.channel = 1; t.anisotropy = 4; lm[n] = t; parts[n] = 0.5; report(); });
  const bd = tl.loadAsync(A + 'trees.webp');
  const loader = new GLTFLoader();
  // Decode textures through <img> rather than fetch(blob:), which strict content security policies block.
  loader.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img-textures' }; });
  const gltf = await loader.loadAsync(A + 'villa.glb', e => { parts.glb = 6 * Math.min(1, e.loaded / meta.glbBytes); report(); });
  await Promise.all(jobs);

  const cache = new Map(), root = new THREE.Group(); scene.add(root); let door = null; const caps = new THREE.Group(); scene.add(caps);
  const capMat = new THREE.MeshBasicMaterial({ color: 0x3a3f38, side: THREE.BackSide, toneMapped: false });
  gltf.scene.updateMatrixWorld(true);
  const meshes = []; gltf.scene.traverse(o => o.isMesh && meshes.push(o));
  for (const m of meshes) {
    let holder = m; while (holder && !/^(lm|vc|door)_/.test(holder.name)) holder = holder.parent;
    const [k, z0] = holder.name.split('_'), name = k + '_' + z0, kind = k === 'lm' ? 'lm' : 'vc';
    const pieces = z0 === 'wing' || z0 === 'patch' ? split(m.geometry, z0 === 'patch') : [[z0 === 'upper' ? 'front' : z0, m.geometry]];
    for (const [zone, geo] of pieces) {
      const key = [m.material.name, zone, name].join('|'); let mat = cache.get(key);
      if (!mat) {
        mat = m.material.clone(); mat.name = m.material.name;
        for (const t of ['map', 'normalMap']) if (mat[t]) mat[t].anisotropy = aniso;
        patch(mat, zone, kind, meta.vertex[name]); tune(mat); if (zone === 'front' && mat.name === 'speck') mat.color.multiplyScalar(0.5);
        if (kind === 'lm') { mat.lightMap = lm[name]; mat.userData.range = meta.lights[name]; mat.userData.lm = name; }
        cache.set(key, mat);
      }
      const o = new THREE.Mesh(geo, mat); o.name = name + ':' + mat.name; o.userData = { zone, src: z0, mat: mat.name, kind };
      if (k === 'door') { if (!door) { door = new THREE.Group(); door.position.set(6.03, 0, -0.21); door.rotation.y = Math.PI / 2; root.add(door); } door.add(o); }
      else { o.matrixAutoUpdate = false; root.add(o); }
      if (kind === 'lm' && /^(wall|stucco|grey|skirt|splash|tileA|tileB|plinth)$/.test(mat.name) && z0 !== 'upper' && z0 !== 'front') { const c = new THREE.Mesh(geo, capMat); caps.add(c); }
      (groups[z0] = groups[z0] || []).push(o);
    }
  }
  const solid = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.5, 1.9), new THREE.MeshBasicMaterial({ color: 0x3a3f38, toneMapped: false })); solid.position.set(-1.33, 1.05, 3.36); solid.visible = false; caps.add(solid); // never photographed
  const sky = makeSky(); scene.add(sky);
  const trees = makeTrees(await bd); scene.add(trees);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 48).rotateX(-Math.PI / 2), unlit(new THREE.MeshBasicMaterial({ color: 0x56633f }), 'front', 0.5)); ground.position.y = -3.34; scene.add(ground);
  // Inner faces of the walls: dark section fill in the dollhouse, wall-coloured backing for hairline joints otherwise.
  // These colours skip tone mapping, so in the HDR path they are stored pre-inverted.
  let cut = false, hdr = false; const flat = hex => { const c = new THREE.Color(hex); return hdr ? untone(c) : c; };
  caps.section = on => { cut = on; capMat.color.copy(flat(on ? 0x3a3f38 : 0x8d8983)); solid.material.color.copy(flat(0x3a3f38)); solid.visible = on; scene.background = on ? flat(0xc9d0cb) : null; }; caps.section(false); caps.mat = capMat;
  const world = { scene, root, door, sky, trees, ground, caps, groups, meta, panes: null, mirrors: [], water: null };
  world.capture = () => { envs[0] = capture(renderer, world); };
  const envs = []; world.order = (zone, near, on) => order(zone, near, on, world); world.refresh = (level, doll) => refresh(renderer, world, envs, level, doll);
  // HDR path on or off. Dithering belongs in the final 8-bit step, so the materials stop doing it.
  // Transparency blends in linear light there, so the sheers need less opacity to look as see-through.
  world.setHDR = on => { if (on === hdr) return; hdr = on; caps.section(cut); for (const m of all) { m.dithering = !on; if (m.name === 'sheer') m.opacity = on ? 0.35 : 0.72; m.needsUpdate = true; } };
  world.finish = () => { glass(world); mirrors(world); water(world); };
  return world;
}

// Albedo trims from side-by-side checks against the listing photos.
const TRIM = { walnut: 0.6, teak: 0.82, floor: 0.8, leaf: 0.92, rug: 0.5, pool: 0.9 };
function tune(m) {
  if (TRIM[m.name]) m.color.multiplyScalar(TRIM[m.name]);
  if (m.name === 'sheer') { m.transparent = true; m.opacity = 0.72; m.depthWrite = false; m.side = THREE.DoubleSide; m.userData.vcScale *= 2.4; }
  if (m.name === 'frost') { m.transparent = true; m.opacity = 0.55; m.depthWrite = false; }
  if (m.name === 'cane') { m.map = m.map.clone(); m.map.repeat.setScalar(0.6); }
  if (m.name === 'chairp') m.side = THREE.DoubleSide;
  if (m.normalMap) m.normalScale.setScalar(m.name === 'pool' || m.name === 'coping' ? 0.6 : 0.5);
}

function split(geo, patch) {
  const p = geo.attributes.position, n = geo.attributes.normal, ix = geo.index, out = {};
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
    const X = (p.getX(a) + p.getX(b) + p.getX(c)) / 3, Z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, z = patch ? zoneAt(X + n.getX(a) * 0.1, Z) : wingZone(X, Z); (out[z] = out[z] || []).push(a, b, c);
  }
  return Object.entries(out).map(([z, idx]) => { const g = new THREE.BufferGeometry(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(idx); g.boundingSphere = null; return [z, g]; });
}

function capture(renderer, w, size = () => 256, bounce = 0) {
  const pm = new THREE.PMREMGenerator(renderer), env = {}, was = { ...gains }, hide = [w.panes, w.water, ...w.mirrors].filter(o => o && o.visible);
  hide.forEach(o => { o.visible = false; }); envOn = bounce;
  for (const z in ZONES) gains[z] = E(z);
  for (const z in ZONES) { applyGains(z, 1); env[z] = pm.fromScene(w.scene, 0, 0.05, 120, { size: size(z), position: new THREE.Vector3(...ZONES[z].probe) }).texture; }
  envOn = 1; hide.forEach(o => { o.visible = true; }); Object.assign(gains, was); setEnv(w, env); setGains(); pm.dispose(); return env;
}
function setEnv(w, env) { for (const m of all) { if (!m.envMap) m.needsUpdate = true; m.envMap = env[m.userData.zone]; } w.env = env; }

// ---------- LEVEL 1: new greenery, rounded edges, no gaps between panels ----------
const OLD_PLANTS = /^vc_(court:(blade|fern|orange)|ext:(blade|fern|roof)|front:(blade|vine))$/;
const ROUND = { micro: 0.007, border: 0.006, conc: 0.008, teak: 0.003, oak: 0.003, speck: 0.007, plinth: 0.008 }, PANELS = /^(wall|ceil|tileA|tileB)$/;
// The lawn photo caught a strip of paving at its top and bottom, which repeats like stepping stones. Paint grass over it.
let lawn = null;
function mendLawn() {
  if (lawn) return; const mats = all.filter(m => m.name === 'grass' && m.map), src = mats[0].map, img = src.image, W = img.width, H = img.height;
  const c = document.createElement('canvas'), t = document.createElement('canvas'); c.width = t.width = W; c.height = t.height = H; const g = c.getContext('2d'), q = t.getContext('2d'); g.drawImage(img, 0, 0);
  const band = H * 0.13, fade = H * 0.05; q.drawImage(img, 0, H * 0.2, W, band + fade, 0, 0, W, band + fade); q.globalCompositeOperation = 'destination-in';
  const k = q.createLinearGradient(0, band, 0, band + fade); k.addColorStop(0, '#000'); k.addColorStop(1, '#0000'); q.fillStyle = k; q.fillRect(0, 0, W, H);
  g.drawImage(t, 0, 0); g.save(); g.translate(0, H); g.scale(1, -1); g.drawImage(t, 0, 0); g.restore();
  lawn = src.clone(); lawn.source = new THREE.TextureSource(c); lawn.needsUpdate = true; for (const m of mats) m.userData.maps = [m.map, lawn];
}
// Walls end exactly on the face of the next room's wall and speckle through it. From LEVEL 1, everything outside the room
// you are in is drawn a hair further back: first its neighbours, then the other rooms, last the backing inside the walls.
let ordered = '';
const OUTSIDE = ['court', 'ext', 'front'], MIDDLE = ['hall', 'corr'];
function order(zone, near, on, w) {
  const key = on ? zone + near : ''; if (key === ordered) return; ordered = key;
  const out = OUTSIDE.includes(zone), push = (m, k) => { m.polygonOffset = k > 0; m.polygonOffsetFactor = k * (!out && /^(wall|stucco|tileA|tileB)$/.test(m.name) ? 1 : 0); m.polygonOffsetUnits = k * 300 * near / 0.05; }; // depth steps shrink as the near plane moves out
  const rank = z => z === zone ? 0 : out ? (OUTSIDE.includes(z) ? 1 : MIDDLE.includes(z) ? 2 : 3) : MIDDLE.includes(z) ? 1 : 2;
  for (const m of all) if (m.userData.kind !== 'gl') push(m, on ? rank(m.userData.zone) + (m.userData.zone === 'hall' && m.name === 'floor' ? 2 : 0) : 0); // the hallway floor wins where both cover its threshold
  push(w.caps.mat, on ? 4 : 0); if (w.seal) push(w.seal.material, on ? 4 : 0);
}
function refresh(renderer, w, envs, level, doll) {
  const on = level >= 1; if (w.motion) w.motion.set(false); // the fans go back into the rooms before anything else changes
  for (const m of all) m.userData.uTint.value.set(1, 1, 1); // so the pictures for reflections never depend on which LEVEL came first
  if (on && !greenery) {
    greenery = w.greenery = createGreenery(gains, PHONE); w.scene.add(greenery.root); greenery.gains(gains);
    for (const o of w.root.children) if (o.isMesh && o.userData.kind === 'lm') { const n = o.userData.mat, g = ROUND[n] ? roundEdges(o.geometry, ROUND[n]) : PANELS.test(n) ? closeGaps(o.geometry, 0.0015) : null; if (g) o.userData.geo = [o.geometry, g]; }
  }
  if (on && !w.seal) { // the front door leaf leaves a hairline of daylight around it: a dark seal inside its thickness hides it
    w.seal = new THREE.Mesh(new THREE.PlaneGeometry(1.059, 2.367), new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide })); w.seal.position.set(0.5225, 1.1885, 0); w.door.add(w.seal);
  }
  if (w.seal) w.seal.visible = on;
  if (on) mendLawn();
  for (const o of w.root.children) { if (OLD_PLANTS.test(o.name)) o.visible = !on && !(doll && o.userData.mat === 'roof'); if (o.userData.geo) o.geometry = o.userData.geo[on ? 1 : 0]; }
  for (const m of all) if (m.userData.maps) m.map = m.userData.maps[on ? 1 : 0];
  const wasSunny = sunny; if (level < 3) shine(w, false);
  if (level >= 2 && !skins) skins = surfaces.createSurfaces(renderer, all, w.root, PHONE);
  w.loading = skins && skins.set(level >= 2);
  if (level >= 3 && !skyLight) { skyFiles = skyFiles || sun.loadSky(renderer).then(s => { skyLight = s; }, e => { skyFiles = null; throw e; }); w.loading = Promise.all([w.loading, skyFiles]); }
  if (level >= 3 && !w.loading) { if (!w.sun) w.sun = sun.createSun(renderer, w, greenery.leaf, PHONE); shine(w, true); }
  w.trees.visible = !doll && !on; if (greenery) greenery.root.visible = on;
  if (on && !doll && !envs[1] && level < 3) { greenery.all(); if (wasSunny && skins) skins.set(false); envs[1] = capture(renderer, w); if (wasSunny && skins) skins.set(level >= 2); } // reflections should show the new garden too
  // LEVEL 3: every room again in the new light, sharper, and with the old reflections in it so shiny things show in shiny things.
  if (sunny && !doll && !envs[2]) { greenery.all(); w.sun.update(new THREE.Vector3(...ZONES.hall.probe), true); envs[2] = capture(renderer, w, z => PHONE || /^(ext|front)$/.test(z) ? 256 : 512, 0.7); }
  // LEVEL 4: shadows in corners and under small things.
  const small = sunny && level >= 4; if (small && !w.ao) w.ao = ao.createAO(renderer, w, PHONE); if (small !== fine) { fine = small; mark(); greenery.ao(on && small && !PHONE); if (!small) w.ao.release(); } w.fine = fine;
  // LEVEL 5: mirrors.
  const clear = small && level >= 5; if (clear && !w.reflect) { Object.defineProperty(w, 'stamp', { get: () => Object.values(gains).map(g => g.toFixed(3)).join() + lively + w.tinted }); w.reflect = reflect.createReflections(renderer, w, PHONE); } if (w.reflect) w.reflect.set(clear); shiny = clear; w.shiny = clear;
  // LEVEL 7: movement.
  lively = clear && level >= 7; if (lively && !w.motion) w.motion = motion.createMotion(w, PHONE); if (w.motion) w.motion.set(lively); w.lively = lively; mark();
  // LEVEL 8: true colours.
  w.tinted = lively && level >= 8; if (w.tinted) for (const m of all) m.userData.uTint.value.fromArray(tint(m));
  const env = sunny && envs[2] || on && envs[1] || envs[0]; if (env !== w.env || sunny !== wasSunny) { setEnv(w, env); setGains(); }
}

// ---------- LEVEL 3: the sun ----------
let skyLight = null, skyFiles = null;
function shine(w, on) {
  if (on === sunny) { if (on) mark(); return; }
  sunny = on; w.sunny = on; w.sky.material.uniforms.uClear.value = on ? 1 : 0; mark(); greenery.sun(on);
  for (const m of all) {
    if (m.userData.lm && skyLight.maps[m.userData.lm]) { m.userData.lit = m.userData.lit || m.lightMap; m.lightMap = on ? skyLight.maps[m.userData.lm] : m.userData.lit; }
    if (m.name === 'sheer') m.opacity = on ? 0.13 : 0.35;
  }
  for (const m of all) if (m.userData.lit) (on ? m.userData.lit : skyLight.maps[m.userData.lm]).dispose(); // only the set in use stays on the graphics card
  for (const o of w.root.children) if (o.isMesh && o.userData.kind === 'vc') { const d = o.userData, g = o.geometry; if (!d.colors) { const c = skyLight.vertex(o.name, g.attributes.color); d.colors = c ? [g.attributes.color, c] : []; } if (d.colors.length) g.setAttribute('color', d.colors[on ? 1 : 0]); }
}
// The switch lives in the material's defines, on top of whatever LEVEL 2 put there.
let fine = false, shiny = false, lively = false; // LEVEL 4: small shadows. LEVEL 5: reflections. LEVEL 7: movement
const EXTRA = ['L3', 'LITE', 'L4', 'PLAIN', 'STANDS', 'POOL', 'L5', 'PANE', 'MIRROR', 'POLISH', 'LAP'];
function mark() {
  for (const m of all) {
    const d = m.defines || {}, gl = m.userData.kind === 'gl', want = { ...(sunny && !gl && { L3: '', ...(PHONE && { LITE: '' }) }), ...(fine && !gl && ao.defines(m)), ...(shiny && reflect.defines(m)), ...(lively && !PHONE && motion.defines(m)) };
    if (EXTRA.every(k => d[k] === want[k])) continue;
    m.defines = { ...d }; for (const k of EXTRA) delete m.defines[k]; Object.assign(m.defines, want); m.needsUpdate = true;
  }
}

function pane(ax, p, a0, a1, y0, y1, sign) {
  const g = new THREE.PlaneGeometry(a1 - a0, y1 - y0), m = new THREE.Mesh(g);
  if (ax === 'x') { m.position.set((a0 + a1) / 2, (y0 + y1) / 2, p + sign * 0.004); if (sign < 0) m.rotation.y = Math.PI; }
  else { m.position.set(p + sign * 0.004, (y0 + y1) / 2, (a0 + a1) / 2); m.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2; }
  return m;
}
function zoneAt(x, z) {
  for (const r of ROOMS) { const b = r.box; if (x > b[0] - .02 && x < b[1] + .02 && z > b[2] - .02 && z < b[3] + .02) return r.id; }
  return x < -6.2 ? 'ext' : x > 6 ? 'front' : z > 0 ? 'court' : 'ext';
}
export { zoneAt };

// Clear glass only adds its reflection, so each side can use the room it faces.
function glass(w) {
  const G = new THREE.Group(); w.scene.add(G); w.panes = G;
  for (const [ax, p, a0, a1, y0, y1, frosted] of w.meta.glass) for (const s of [1, -1]) {
    const m = pane(ax, p, a0, a1, y0, y1, s), q = m.position, zone = zoneAt(q.x + (ax === 'z' ? s * .35 : 0), q.z + (ax === 'x' ? s * .35 : 0));
    const mat = new THREE.MeshStandardMaterial({ name: 'glass', color: 0, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    patch(mat, zone, 'gl'); { const h = [(a1 - a0) / 2, (y1 - y0) / 2], u = mat.userData.u2; u.uPaneA.value.copy(q); u.uPaneB.value.set(ax === 'x' ? h[0] : 0, h[1], ax === 'x' ? 0 : h[0]); } mat.envMap = w.env[zone];
    if (frosted) { m.material = unlit(new THREE.MeshBasicMaterial({ color: 0xdfe8ea, transparent: true, opacity: 0.86, depthWrite: false }), zone, 0.13); } else m.material = mat;
    m.renderOrder = 5; G.add(m);
  }
}

function mirrors(w) {
  for (const [x0, x1, y0, y1, z, f] of w.meta.mirrors) {
    const r = new Reflector(new THREE.PlaneGeometry(x1 - x0, y1 - y0), { textureWidth: 640, textureHeight: 800, color: 0x7f7f7f });
    r.position.set((x0 + x1) / 2, (y0 + y1) / 2, z + (f === 'S' ? 0.003 : -0.003)); if (f === 'N') r.rotation.y = Math.PI;
    r.userData.zone = zoneAt(r.position.x, z + (f === 'S' ? 0.3 : -0.3)); w.scene.add(r); w.mirrors.push(r);
  }
}

function water(w) {
  const r = new Reflector(new THREE.PlaneGeometry(4.13, 1.84), {
    textureWidth: 1024, textureHeight: 1024, clipBias: 0.002,
    shader: {
      name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform float uTime; varying vec4 vUv; varying vec3 vP;
        vec2 slope(vec2 p){ vec2 s=vec2(0.); float a=.0105,f=2.6; vec2 d=vec2(.8,.6);
          for(int i=0;i<6;i++){ float ph=dot(p,d)*f+uTime*(.55+float(i)*.21); s+=d*cos(ph)*a; d=mat2(.38,.925,-.925,.38)*d; f*=1.62; a*=.78; } return s; }
        void main(){
          vec3 V=normalize(cameraPosition-vP); vec2 s=slope(vP.xz); vec3 N=normalize(vec3(-s.x,1.,-s.y));
          float F=.045+.955*pow(1.-max(dot(V,N),0.),4.2);
          vec2 uv=vUv.xy/vUv.w+vec2(s.x,s.y)*.55;
          gl_FragColor=vec4(texture2D(tDiffuse,uv).rgb,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          float a=F+.02; gl_FragColor=vec4(gl_FragColor.rgb*F,a);
        }`,
    },
  });
  const m = r.material; m.uniforms.uTime = time; m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
  r.rotation.x = -Math.PI / 2; r.position.set(3.615, WATER_Y, 2.13); r.renderOrder = 2; w.scene.add(r); w.water = r;
}

function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uG: { value: 1 }, uClear: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: /* glsl */`varying vec3 d; uniform float uG,uClear;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){ vec3 r=normalize(d); float y=max(r.y,0.); vec2 q=r.xz/(y+.22)*1.3; float c=smoothstep(.34,.72,fb(q)); 
        vec3 col=mix(mix(vec3(.86,.9,.93),vec3(.50,.66,.86),pow(y,.6)),vec3(.95,.96,.97),c*.85+.1); 
        if(uClear>0.){ float k=smoothstep(.46,.80,fb(q*.8+3.)); vec3 s=vec3(.276,.873,-.386); // LEVEL 3: a sunny sky, blue with a few light clouds, paler towards the sun
          col=mix(mix(vec3(.80,.90,.98),vec3(.20,.42,.80),pow(y,.55)),vec3(1.12,1.10,1.06),k*.8)+vec3(.5,.44,.34)*pow(max(dot(r,s),0.),6.); }
        gl_FragColor=vec4(col*uG,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat); s.frustumCulled = false; s.renderOrder = -10;
  basics.push({ mat: { color: { copy() { return this; }, multiplyScalar(g) { mat.uniforms.uG.value = g * 0.42; } } }, base: null, zone: 'court' });
  return s;
}

function makeTrees(tex) {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const G = new THREE.Group();
  const add = (x, z, ry, w, y, flip, zone = 'court') => {
    const g = new THREE.PlaneGeometry(w, w * 0.36), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, flip ? 1 - uv.getX(i) : uv.getX(i), 0.12 + 0.88 * uv.getY(i));
    const m = new THREE.Mesh(g, unlit(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide }), zone, 0.3)); m.position.set(x, y + w * 0.18, z); m.rotation.y = ry; G.add(m);
  };
  add(6.6, 7.6, Math.PI, 9, 1.3, true); add(1.8, 8.3, Math.PI, 10, 0.9, false); add(4.2, 9.6, Math.PI, 13, 1.1, true); add(-3, 9.5, Math.PI, 13, 0.6, false); add(12, 11, Math.PI, 14, 0.2, false);
  add(1, -9, 0, 12, 0.2, false); add(10, -11, 0, 15, -1, true); add(-9, -10, 0, 13, 0, true);
  add(-14, -3, Math.PI / 2, 13, 0.2, false, 'ext'); add(-15, 7, Math.PI / 2, 15, 0, true, 'ext');
  add(26, 0, -Math.PI / 2, 22, -3.6, false, 'front'); add(27, 14, -Math.PI / 2, 22, -3.6, true, 'front'); add(26, -14, -Math.PI / 2, 24, -3.6, true, 'front'); add(16, 17, Math.PI, 20, -3.5, false, 'front');
  return G;
}
