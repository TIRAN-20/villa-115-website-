// Builds the villa: shapes, materials, light, glass, mirrors, water and sky.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import MODEL from './model.json';
import { V, ROOMS, MAIN, IDS, OUT, SEES, zoneAt, kind, open, bounds, look } from './villa.js';
import { LOOK } from './look.js';
import { shapes, pictures, PHONE } from './files.js';
import { createGreenery } from './greenery.js';
import * as surfaces from './surfaces.js';
import * as sun from './sun.js';
import * as ao from './ao.js';
import * as reflect from './reflect.js';
import * as motion from './motion.js';
import { tint } from './film.js';


const { WATER_Y } = reflect;

// One entry per lighting zone. e: exposure that makes the zone read like the photographs, worked out from how bright the bake came
// out. probe: where its reflections are captured. box: room box that lines the reflections up with the walls.
const auto = (med, k) => (k === 'court' || k === 'outside' ? 1.05 : 0.95) * 0.7 * Math.pow(Math.max(med, 5e-3), -0.93);
const white = rgb => { const w = rgb.map(v => Math.pow(v, -0.7)), l = w[0] * .3 + w[1] * .59 + w[2] * .11; return w.map(v => v / l); };
export const ZONES = Object.fromEntries(IDS.map(z => {
  const r = ROOMS.find(r => r.id === z), s = V.stats[z] || { med: 0.3, rgb: [1, 1, 1] }, mine = LOOK.zones?.[z] || {}, b = r && bounds(r);
  return [z, { e: auto(s.med, kind(z)), wb: mine.wb || white(s.rgb), probe: V.zones[z].probe, box: b ? [b[0], r.y, b[2], b[1], r.y + r.h, b[3]] : null }];
}));
const SHARP = PHONE ? new Set() : new Set([MAIN, V.water && V.water.zone]); // rooms whose reflections are captured at double size
const SKY = 3.4; // the eye for the sky itself

export const time = { value: 0 };
const all = [], basics = []; // every zone material, and unlit things such as the sky: their brightness follows the eye
let greenery = null, envOn = 0;

const POOL_GLSL = /* glsl */`
uniform float uTime;
float caustic(vec2 p){ float t=uTime*.45; vec2 i=p; float c=1.; const float k=.006;
  for(int n=0;n<4;n++){ float q=t*(1.-(3.5/float(n+1))); i=p+vec2(cos(q-i.x)+sin(q+i.y),sin(q-i.y)+cos(q+i.x)); c+=1./length(vec2(p.x/(sin(i.x+q)/k),p.y/(cos(i.y+q)/k))); }
  c/=4.; c=1.17-pow(max(c,0.),1.4); return min(pow(abs(c),8.),1.); }`;

// ---------- materials ----------
// kind: lm has a lightmap, vc has its light in the vertices, gl is glass.
function material(name, zone, kind, more = {}) {
  const z = ZONES[zone], pool = !!look(name).water, sheer = name === 'sheer', { top, ...rest } = more, mat = new THREE.MeshStandardMaterial({ name, vertexColors: kind === 'vc', ...rest });
  const own = { ...surfaces.uniforms(zone), ...sun.uniforms(zone), ...ao.uniforms(zone), ...reflect.uniforms(), ...motion.uniforms() }, uVc = { value: 1 }, uTint = { value: new THREE.Vector3(1, 1, 1) }, b = z.box || [-1e4, -1e4, -1e4, 1e4, 1e4, 1e4];
  mat.userData = { zone, kind, u2: own, uVc, uTint }; mat.defines = { ...mat.defines };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { uVc, uTint, uTime: time, uWB: { value: new THREE.Vector3(...(z.wb || [1, 1, 1])) }, uRef: { value: Math.PI * 0.42 }, uProbe: { value: new THREE.Vector3(...z.probe) }, uB0: { value: new THREE.Vector3(b[0], b[1], b[2]) }, uB1: { value: new THREE.Vector3(b[3], b[4], b[5]) } });
    if (sheer) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + motion.SHEER);
    s.vertexShader = surfaces.vertex(s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + (sheer ? motion.VERTEX_PARS : ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;'));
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
        diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.62,.62)*exp(-vec3(.70,.20,.17)*path),under); ${reflect.POOL} }`);
    f = f.replace('#include <metalnessmap_fragment>', reflect.GLOSS + '#include <metalnessmap_fragment>');
    // Degenerate normals can yield NaN, which would spread through the reflection mips.
    f = f.replace('#include <opaque_fragment>', reflect.EDGE + 'outgoingLight = min( mix( vec3(0.), outgoingLight, vec3( greaterThanEqual( outgoingLight, vec3(0.) ) ) ), vec3(40.) );\nif ( !( dot( outgoingLight, vec3(1.) ) >= 0. ) ) outgoingLight = vec3(0.);\n#include <opaque_fragment>\n');
    s.fragmentShader = surfaces.fragment(f).replace('void main() {', sun.FRAG_PARS + ao.FRAG_PARS + reflect.PARS + motion.PARS + 'void main() {').replace('s.color=uSunC*uSunG*v', 's.color=uSunC*uSunG*v*gCaustic').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + reflect.SPECULAR);
  };
  mat.customProgramCacheKey = () => [kind, !!z.box, pool, sheer].join();
  if (sheer) mat.defines.HANG = (top || 2.6).toFixed(3);
  Object.assign(mat.defines, reflect.defines(mat), kind !== 'gl' && { SUNNY: '', ...(PHONE && { LITE: '' }), ...ao.defines(mat) }, !PHONE && motion.defines(mat));
  all.push(mat); return mat;
}
const unlit = (mat, zone, k = 1) => { basics.push({ mat, zone, base: mat.color.clone().multiplyScalar(k) }); return mat; };

// ---------- the eye ----------
// Each zone has its own exposure, and the eye settles in steps of light rather than evenly: quickly when it gets brighter,
// slowly when it gets darker.
const E = z => z === 'sky' ? SKY : ZONES[z].e * sun.LOOK[z].e, ALL = [...IDS, 'sky'], gains = {}; for (const z of ALL) gains[z] = E(z);
export const gainOf = z => gains[z];
export function applyGains(cam, blend = 1) {
  const c = E(cam); let moving = false;
  for (const z of ALL) {
    const from = E(z) > c ? (z === 'sky' ? 0.15 : sun.toDark) : sun.toBright(cam, z), t = z === cam ? c : Math.pow(c, from) * Math.pow(E(z), 1 - from), g = blend < 1 ? gains[z] * Math.pow(t / gains[z], blend * (t > gains[z] ? 0.6 : 1.1)) : t;
    if (Math.abs(g - gains[z]) > 1e-3) moving = true; gains[z] = g;
  }
  setGains(); return moving;
}
function setGains() {
  for (const z in ZONES) sun.setGain(z, gains[z], E(z));
  for (const m of all) {
    const { zone, kind, range, uVc, u2 } = m.userData, g = gains[zone], k = g / E(zone);
    if (kind === 'lm') m.lightMapIntensity = Math.PI * range * g;
    uVc.value = Math.PI * (kind === 'vc' ? range : 0) * g; u2.uPaneG.value = k; m.envMapIntensity = envOn * k;
  }
  for (const b of basics) b.mat.color.copy(b.base).multiplyScalar(gains[b.zone]);
  greenery.gains(gains);
}

// ---------- building ----------
const FLOORS = new Set(IDS.map(z => V.zones[z].floor)), WALLS = new Set(Object.keys(MODEL.materials).filter(n => look(n).panel && !look(n).flat && !look(n).water && !FLOORS.has(n)));
export async function loadWorld(renderer, camera, post) {
  const scene = new THREE.Scene(), root = new THREE.Group(), caps = new THREE.Group(), pics = pictures(renderer), cache = new Map(); scene.add(root, caps); let door = null;
  // Behind the walls: a backing in their own colour, so a hairline joint never shows daylight.
  const back = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.289, 0.272, 0.249), side: THREE.BackSide });
  const parts = await shapes(); // greenery is grown after the shapes have arrived, so it does not hold up the downloads
  for (const [{ name, zone, src, mat: n, kind, door: leaf }, geo] of parts) {
    const key = [n, zone, name].join('|'); let mat = cache.get(key);
    if (!mat) {
      if (n === 'sheer') geo.computeBoundingBox();
      mat = material(n, zone, kind, n === 'sheer' ? { top: geo.boundingBox.max.y } : {}); surfaces.dress(mat, MODEL.materials[n], pics.get); mat.userData.range = kind === 'lm' ? MODEL.lights[name.split(':')[0]] : MODEL.vertex[name.split(':')[0]] * (n === 'sheer' ? 2.4 : 1);
      if (kind === 'lm') mat.lightMap = pics.get(name.split(':')[0]); cache.set(key, mat);
    }
    const o = new THREE.Mesh(geo, mat); o.name = name; o.userData = { zone, src, mat: n, kind };
    if (leaf) { if (!door) { door = new THREE.Group(); door.position.set(...V.door.p); door.rotation.y = V.door.closed * Math.PI / 180; root.add(door); } door.add(o); } else { o.matrixAutoUpdate = false; root.add(o); }
    if (kind === 'lm' && (WALLS.has(n) || n === 'skirting')) { const c = new THREE.Mesh(geo, back); c.matrixAutoUpdate = false; c.userData = o.userData; caps.add(c); }
  }
  // The front door leaf leaves a hairline of daylight around it: a dark seal inside its thickness hides it.
  let seal = null; if (door) { const { w, h } = V.door; seal = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.014, h - 0.004), new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide })); seal.position.set(w / 2, h / 2 + 0.002, 0); door.add(seal); }
  // The land beyond the plot, with a hole where the model has its own ground.
  const [gx0, gx1, gz0, gz1] = V.site, land = new THREE.Shape().absarc(0, 0, 90, 0, Math.PI * 2); land.holes.push(new THREE.Path([[gx0, -gz1], [gx1, -gz1], [gx1, -gz0], [gx0, -gz0]].map(p => new THREE.Vector2(...p))));
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(land, 48).rotateX(-Math.PI / 2), unlit(new THREE.MeshBasicMaterial({ color: 0x56633f }), OUT, 1.1)); ground.position.y = (V.around?.y ?? V.zones[OUT].y) - 0.03; scene.add(makeSky(), ground);
  greenery = createGreenery(gains, PHONE); scene.add(greenery.root);

  const w = { scene, root, caps, door, greenery, back, seal, panes: glass(scene), mirrors: mirrors(scene), water: water(scene), env: {} };
  w.stamp = () => Object.values(gains).map(g => g.toFixed(3)).join(); // reflections are drawn again when this changes
  w.sun = sun.createSun(renderer, w, greenery.leaf, PHONE); w.ao = ao.createAO(renderer, w, PHONE); w.reflect = reflect.createReflections(renderer, w, PHONE); w.motion = motion.createMotion(w, PHONE); greenery.lit(); setGains();
  for (const r of [w.water, ...w.mirrors]) r.getReflectionCamera(camera).layers.set(0);

  // Make every shader ready while the pictures are still arriving. They must see a reflection picture of the right size, so
  // they start with an empty one.
  const pm = new THREE.PMREMGenerator(renderer), size = z => SHARP.has(z) ? 512 : 256, blank = {}, empty = new THREE.Scene(); for (const s of new Set(Object.keys(ZONES).map(size))) blank[s] = pm.fromScene(empty, 0, 0.05, 120, { size: s });
  const setEnv = f => { for (const m of all) m.envMap = f(m.userData.zone).texture; }; setEnv(z => blank[size(z)]); greenery.all();
  const was = renderer.getRenderTarget(); renderer.setRenderTarget(post.buffer()); const compiled = renderer.compileAsync(scene, camera); renderer.setRenderTarget(was);
  await Promise.all([compiled, pics.ready]);
  // What each room reflects. Twice, so that shiny things also show in shiny things.
  w.sun.update(new THREE.Vector3(...ZONES[MAIN].probe), true); let env = blank;
  for (const bounce of [0, 0.7]) {
    const hide = [w.panes, w.water, ...w.mirrors].filter(o => o.visible), next = {}; hide.forEach(o => { o.visible = false; }); envOn = bounce;
    for (const z in ZONES) { applyGains(z, 1); next[z] = pm.fromScene(scene, 0, 0.05, 120, { size: size(z), position: new THREE.Vector3(...ZONES[z].probe) }); await new Promise(r => setTimeout(r)); }
    hide.forEach(o => { o.visible = true; }); for (const k in env) env[k].dispose(); env = next; setEnv(z => env[z]);
  }
  envOn = 1; pm.dispose(); for (const m of all) m.userData.uTint.value.fromArray(tint(m));
  return w;
}

// Walls end exactly on the face of the next room's wall and speckle through it. Everything outside the room you are in is
// drawn a hair further back: first its neighbours, then the other rooms, last the backing inside the walls.
let ordered = '';
export function order(zone, w) {
  if (zone === ordered) return; ordered = zone;
  const out = open(zone), near = SEES[zone], push = (m, k) => { m.polygonOffset = k > 0; m.polygonOffsetFactor = k * (!out && WALLS.has(m.name) ? 1 : 0); m.polygonOffsetUnits = k * 300; };
  const rank = z => z === zone ? 0 : out ? (open(z) ? 1 : near.has(z) ? 2 : 3) : near.has(z) && !open(z) ? 1 : 2;
  for (const m of all) if (m.userData.kind !== 'gl') push(m, rank(m.userData.zone));
  push(w.back, 4); if (w.seal) push(w.seal.material, 4);
}

// ---------- glass, mirrors, water, sky ----------
function pane(ax, p, a0, a1, y0, y1, sign) {
  const g = new THREE.PlaneGeometry(a1 - a0, y1 - y0), m = new THREE.Mesh(g);
  if (ax === 'x') { m.position.set((a0 + a1) / 2, (y0 + y1) / 2, p + sign * 0.004); if (sign < 0) m.rotation.y = Math.PI; }
  else { m.position.set(p + sign * 0.004, (y0 + y1) / 2, (a0 + a1) / 2); m.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2; }
  return m;
}
// Clear glass only adds its reflection, so each side can use the room it faces.
function glass(scene) {
  const G = new THREE.Group(); scene.add(G);
  for (const [ax, p, a0, a1, y0, y1, frosted] of V.glass) for (const s of [1, -1]) {
    const m = pane(ax, p, a0, a1, y0, y1, s), q = m.position, zone = zoneAt(q.x + (ax === 'z' ? s * .35 : 0), q.z + (ax === 'x' ? s * .35 : 0), q.y, .15);
    if (frosted) m.material = unlit(new THREE.MeshBasicMaterial({ color: 0xdfe8ea, transparent: true, opacity: 0.86, depthWrite: false }), zone, 0.13);
    else {
      m.material = material('glass', zone, 'gl', { color: 0, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); surfaces.dress(m.material);
      const h = [(a1 - a0) / 2, (y1 - y0) / 2], u = m.material.userData.u2; u.uPaneA.value.copy(q); u.uPaneB.value.set(ax === 'x' ? h[0] : 0, h[1], ax === 'x' ? 0 : h[0]);
    }
    m.renderOrder = 5; G.add(m);
  }
  return G;
}
function mirrors(scene) {
  return V.mirrors.map(([ax, p, a0, a1, y0, y1, s]) => {
    const r = new Reflector(new THREE.PlaneGeometry(a1 - a0, y1 - y0), { textureWidth: 640, textureHeight: 800, color: 0x7f7f7f }), a = (a0 + a1) / 2, y = (y0 + y1) / 2;
    if (ax === 'x') { r.position.set(a, y, p + s * 0.003); r.rotation.y = s > 0 ? 0 : Math.PI; } else { r.position.set(p + s * 0.003, y, a); r.rotation.y = s * Math.PI / 2; }
    r.userData.zone = ax === 'x' ? zoneAt(a, p + s * 0.3, y) : zoneAt(p + s * 0.3, a, y); scene.add(r); return r;
  });
}
function water(scene) { // its shader is in src/reflect.js. A villa without a pool gets one that is never shown
  const [x0, x1, z0, z1] = V.water ? V.water.box : [0, 1, 0, 1];
  const r = new Reflector(new THREE.PlaneGeometry(x1 - x0, z1 - z0), {
    textureWidth: 1024, textureHeight: 1024, clipBias: 0.002,
    shader: { name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, fragmentShader: '',
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }' },
  });
  const m = r.material; m.uniforms.uTime = time; m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
  r.rotation.x = -Math.PI / 2; r.position.set((x0 + x1) / 2, WATER_Y, (z0 + z1) / 2); r.visible = !!V.water; r.renderOrder = 2; scene.add(r); return r;
}
function makeSky() { // blue with a few light clouds, paler towards the sun
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uG: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: /* glsl */`varying vec3 d; uniform float uG;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){ vec3 r=normalize(d); float y=max(r.y,0.); vec2 q=r.xz/(y+.22)*1.3; float k=smoothstep(.46,.80,fb(q*.8+3.)); vec3 s=vec3(${sun.SUN.toArray().map(v => v.toFixed(4)).join()});
        vec3 col=mix(mix(vec3(.80,.90,.98),vec3(.20,.42,.80),pow(y,.55)),vec3(1.12,1.10,1.06),k*.8)+vec3(.5,.44,.34)*pow(max(dot(r,s),0.),6.);
        gl_FragColor=vec4(col*uG,1.); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat); s.frustumCulled = false; s.renderOrder = -10;
  basics.push({ mat: { color: { copy() { return this; }, multiplyScalar(g) { mat.uniforms.uG.value = g * 0.42; } } }, base: null, zone: 'sky' });
  return s;
}
