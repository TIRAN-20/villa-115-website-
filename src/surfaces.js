// LEVEL 2: real materials. Every surface gets relief, roughness and occlusion maps (made by tools/pbr.py), true base
// colours, and a little shader work so the baked light reacts to them. Nothing here runs or downloads below LEVEL 2.
import * as THREE from 'three';

const DIR = 'assets/pbr/';
// set: files to use. rep: repeats per unit of the surface's own uv (flat-coloured parts have uv in metres).
// bump: strength of the relief. relief: how much it shades the baked light. vary: large soft tone changes, hides repetition.
// tiles: tiles per uv unit, each gets its own faint shade. rough: scales the roughness map, or the value itself without a set.
const FABRIC = { fabric: 1, relief: 1.1, sheen: 0.35, ao: 0.6, vary: 0.02 };
const M = {
  floor: { set: 'floor', color: 1, tiles: [6, 3], relief: 1.5, vary: 0.06 },
  tileA: { set: 'tileA', color: 1, tiles: [4, 4], relief: 1.5, vary: 0.05 }, tileB: { set: 'tileB', color: 1, tiles: [4, 4], relief: 1.5, vary: 0.05 },
  splash: { set: 'splash', tiles: [3, 3], relief: 1.4 },
  pool: { set: 'pool', tiles: [10, 10], relief: 1.0, vary: 0.05, sharp: 1 }, coping: { set: 'pool', tiles: [10, 10], relief: 1.0, vary: 0.05, sharp: 1 },
  teak: { set: 'teak', bump: 1.1, vary: 0.05 }, walnut: { set: 'walnut', bump: 1.6, vary: 0.08 }, border: { set: 'border', bump: 1.6, vary: 0.06 }, oak: { set: 'oak', bump: 1.5, vary: 0.04 },
  woodfl: { set: 'woodfl', relief: 1.3, vary: 0.07, sharp: 1 }, tambour: { set: 'tambour', relief: 0.9 }, lam: { set: 'powder', rep: 4 },
  conc: { set: 'conc', color: 1, relief: 2.2, bump: 1.5, vary: 0.06 }, micro: { set: 'micro', color: 1, relief: 2, bump: 1, vary: 0.02 },
  wall: { set: 'paint', relief: 1.5, vary: 0.02 }, ceil: { set: 'paint', relief: 1.2, vary: 0.015 }, skirt: { set: 'powder', rep: 4 },
  stucco: { set: 'stucco', relief: 1.2, vary: 0.04, weather: 1 }, grey: { set: 'stucco', relief: 1.2, vary: 0.05, weather: 1 }, plinth: { set: 'plaster', relief: 1.2, vary: 0.08, weather: 1 }, pot: { set: 'plaster', relief: 1.2, vary: 0.08 },
  stone: { set: 'stone', color: 1, relief: 1.3, vary: 0.12, weather: 0.6, ao: 0.6, tint: 1.15 }, stonewall: { set: 'stonewall', relief: 1.2, vary: 0.06, weather: 0.6 },
  paving: { set: 'paving', color: 1, relief: 1.2, vary: 0.07, weather: 0.35 }, gpaver: { set: 'gpaver', color: 1, relief: 1.2, vary: 0.07, weather: 0.8 }, drive: { set: 'drive', color: 1, relief: 1.1, vary: 0.07, weather: 0.6 },
  speck: { set: 'speck', bump: 1.4 }, soil: { set: 'soil', rep: 2, bump: 0.6 },
  linen: { set: 'linen', color: 1, ...FABRIC, seam: 1 }, bedding: { set: 'bedding', ...FABRIC, relief: 1.7, tint: 0.93 }, leaf: { set: 'runner', color: 1, ...FABRIC, relief: 1.6 }, green: { set: 'green', ...FABRIC },
  pilT: { set: 'pilT', color: 1, ...FABRIC, sheen: 0.5 }, pilP: { set: 'pilP', color: 1, ...FABRIC }, curtain: { set: 'curtain', color: 1, ...FABRIC }, sheer: { set: 'canvas', rep: 4, ...FABRIC }, lampsh: { set: 'canvas', rep: 4, ...FABRIC },
  rug: { set: 'rug', ...FABRIC, relief: 0.8 }, dkrug: { set: 'rug', rep: 3.33, ...FABRIC, relief: 0.8 }, cream: { set: 'canvas', rep: 4, ...FABRIC },
  cane: { set: 'cane', relief: 1 }, rattan: { set: 'wicker', rep: 8.33, relief: 1.1, ao: 0.8 },
  steel: { set: 'steel', vary: 0.02 }, black: { set: 'powder', rep: 4 }, white: { set: 'powder', rep: 4 }, ac: { set: 'powder', rep: 4 }, plastic: { set: 'powder', rep: 4 }, grille: { set: 'powder', rep: 4 },
};
// Where the light in each zone comes from, so raised detail catches it on the correct side.
const KEY = { hall: [0.15, 0.6, 0.8], corr: [0.75, 0.6, 0.3], bedA: [-0.85, 0.5, 0.1], bedB: [-0.85, 0.5, 0.1], bA: [0.35, 0.85, 0.4], bB: [0.35, 0.85, 0.4], court: [0.3, 0.85, -0.42], ext: [0.3, 0.85, -0.42], front: [0.3, 0.85, -0.42] };
const GROUND = { court: -0.15, ext: -0.125, front: -3.2 }, CAP = 0.85;

// ---------- shader ----------
export const uniforms = (zone, u = {}) => Object.assign(u, { uS1: { value: new THREE.Vector4() }, uS2: { value: new THREE.Vector4(1, 1, 0, 0) }, uKey: { value: new THREE.Vector3(...KEY[zone]).normalize() } });
const swap = (s, a, b) => { if (!s.includes(a)) console.warn('three.js shader changed, LEVEL 2 detail missing at ' + a); return s.replace(a, b); };
export function vertex(s) {
  s = swap(s, '#include <common>', '#include <common>\n#ifdef SEAM\nattribute vec3 aCushion, aHalf; varying vec3 vCushion, vHalf;\n#endif');
  return swap(s, '#include <begin_vertex>', '#include <begin_vertex>\n#ifdef SEAM\nvCushion=aCushion; vHalf=aHalf;\n#endif');
}
export function fragment(f) {
  f = swap(f, '#include <common>', /* glsl */`#include <common>
#ifdef L2
uniform vec4 uS1, uS2; uniform vec3 uKey; float gN, gT, gWet;
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
// flat spot to look up soft noise: the floor plan for level faces, height for walls
vec2 spot(vec3 n,vec3 w){ return ( abs(dot(normalize(n),viewMatrix[1].xyz))>.6 ? w.xz : vec2(w.x+w.z,w.y) )+40.; }
#ifdef SEAM
varying vec3 vCushion, vHalf;
#endif
#endif`);
  f = swap(f, '#include <alphatest_fragment>', /* glsl */`#ifdef L2
{ vec2 p=spot(vNormal,vWP); gN=vn(p*1.7)*.6+vn(p*6.3)*.4-.5; gT=0.; gWet=0.;
  diffuseColor.rgb*=1.+uS1.y*gN*2.;
#ifdef TILE
  gT=h2(floor(vMapUv*uS2.xy+1e-3)+200.)-.5; diffuseColor.rgb*=1.+gT*.12;
#endif
#ifdef WEATHER
  float ao=1.;
#ifdef USE_AOMAP
  ao=texture2D(aoMap,vAoMapUv).r;
#endif
  float side=1.-smoothstep(.3,.7,abs(dot(normalize(vNormal),viewMatrix[1].xyz))), h=max(vWP.y-(vWP.x>6.3?-3.2:uS2.w),0.); // the drive lies 3 m below the house
  gWet=(side*(1.-smoothstep(0.,.6,h-.5*gN))*.9+(1.-side)*smoothstep(.55,.8,vn(p*.8+3.))*.45)*uS2.z;
  float moss=(1.-ao)*smoothstep(.42,.78,vn(p*1.2+9.)+gWet*.35)*uS2.z+gWet*side*(1.-smoothstep(0.,.22,h-.25*gN))*.25;
  diffuseColor.rgb*=1.-.32*gWet; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.115,.035),clamp(moss*1.1,0.,.75));
#endif
}
#endif
#include <alphatest_fragment>`);
  f = swap(f, '#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
#ifdef L2
#ifdef GLASS
{ vec2 p=spot(vNormal,vWP); roughnessFactor+=.13*smoothstep(.5,.85,vn(p*2.1)*.55+vn(p*8.7)*.3+vn(p*27.)*.15); }
#else
roughnessFactor=clamp(roughnessFactor*(1.+gN*.25+gT*.35)*(1.-.4*gWet),.03,1.);
#endif
#endif`);
  // Cushion covers: a stitched line runs round every edge, 2 cm in, slightly puckered.
  f = swap(f, '#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
#ifdef SEAM
{ vec3 d=vHalf-abs(vCushion); bvec3 lo=bvec3(d.x<=min(d.y,d.z),d.y<d.x&&d.y<=d.z,d.z<d.x&&d.z<d.y); vec3 e=d+vec3(lo)*9.; float s=min(e.x,min(e.y,e.z)); vec3 ax=vec3(equal(e,vec3(s)))*sign(vCushion);
  float w=fwidth(s), fade=clamp(.006/max(w,1e-5)-.4,0.,1.), along=dot(vCushion,vec3(1.)-abs(ax)-vec3(lo)), x=(s-.024)/.0045, g=exp(-x*x), pk=1.+.35*sin(along*210.)+.3*sin(along*61.+2.);
  float puff=exp(-max(s-.024,0.)/.05)*step(.024,s);
  normal=normalize(normal+(viewMatrix*vec4(ax*(-x*g*1.3*pk*fade+puff*.22*(1.+.8*sin(along*43.)*sin(along*17.+1.))),0.)).xyz); diffuseColor.rgb*=1.-.26*g*fade; }
#endif`);
  return swap(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef FABRIC\nmaterial.specularColor*=.3; material.specularColorBlended*=.3; material.specularF90=.2;\n#endif');
}
// Goes where the baked light is known: relief shades it, cloth gets a soft sheen at grazing angles.
export const LIGHT = /* glsl */`#ifdef L2
{ vec3 k=normalize((viewMatrix*vec4(uKey,0.)).xyz); irradiance*=clamp(1.+uS1.x*dot(geometryNormal-nonPerturbedNormal,k)/max(.6+.4*dot(nonPerturbedNormal,k),.3),.3,1.9);
  irradiance*=1.+uS1.w*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),3.); }
#endif
`;

// ---------- cushion seams ----------
// Each cushion is a separate rounded box inside one mesh. Find them, undo their small lean, store each point's place in its box.
function cushions(geo) {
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

// ---------- switching ----------
const KEYS = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'roughness', 'metalness', 'aoMapIntensity'];
export function createSurfaces(renderer, mats, root, phone) {
  let on = false, tex = null, loading = null;
  async function load() {
    const files = new Set(), out = {}, loader = new THREE.TextureLoader(), aniso = renderer.capabilities.getMaxAnisotropy();
    for (const m of mats) { const s = M[m.name]; if (s && s.set) { files.add(s.set + '_n'); files.add(s.set + '_o'); if (s.color) files.add(s.set); } }
    await Promise.all([...files].map(async f => {
      const t = await loader.loadAsync(DIR + f + '.webp');
      if (phone) { const c = document.createElement('canvas'); c.width = t.image.width >> 1; c.height = t.image.height >> 1; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.source = new THREE.TextureSource(c); }
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = phone ? 4 : aniso; if (!/_[no]$/.test(f)) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true; renderer.initTexture(t); out[f] = t; // upload one by one as they arrive, not all in one frame
    }));
    tex = out; prepare(aniso);
  }
  const cache = new Map(), scaled = (t, r) => { if (r.x === 1 && r.y === 1) return t; const k = t.uuid + r.x + ',' + r.y; if (!cache.has(k)) { const c = t.clone(); c.repeat.copy(r); cache.set(k, c); } return cache.get(k); };
  function prepare(aniso) {
    for (const m of mats) {
      const s = M[m.name] || {}, glass = m.userData.kind === 'gl', out = GROUND[m.userData.zone] !== undefined, u = m.userData.u2, r = new THREE.Vector2(s.rep || 1, s.rep || 1); if (m.map) r.multiply(m.map.repeat);
      const old = { color: m.color.clone(), scale: m.normalScale.clone(), defines: m.defines }; for (const k of KEYS) old[k] = m[k];
      const now = { ...old, color: m.color.clone(), scale: m.normalScale.clone(), defines: { ...m.defines, L2: '' }, metalness: m.metalness > 0.5 ? 1 : 0 };
      if (s.set) {
        now.normalMap = scaled(tex[s.set + '_n'], r); now.roughnessMap = now.aoMap = scaled(tex[s.set + '_o'], r); now.aoMapIntensity = s.ao ?? 1; now.roughness = 1; now.scale.setScalar(s.bump || 1);
        if (s.color) now.map = scaled(tex[s.set], m.map.repeat); else if (s.sharp && m.map && !phone) { const k = m.map.uuid; if (!cache.has(k)) { const c = m.map.clone(); c.anisotropy = aniso; c.needsUpdate = true; cache.set(k, c); } now.map = cache.get(k); }
      }
      if (s.tint) now.color.multiplyScalar(s.tint);
      const top = Math.max(now.color.r, now.color.g, now.color.b), cap = /^(white|ceil|ac|plastic)$/.test(m.name) ? 0.8 : CAP; if (!m.map && top > cap) now.color.multiplyScalar(cap / top); // no paint is whiter than this
      if (glass) now.defines.GLASS = ''; if (s.tiles) now.defines.TILE = ''; if (s.fabric) now.defines.FABRIC = ''; if (s.seam) now.defines.SEAM = ''; if (s.weather && out) now.defines.WEATHER = '';
      u.uS1.value.set(s.set ? s.relief ?? 1 : 0, s.vary || 0, 0, s.sheen || 0); u.uS2.value.set(...(s.tiles || [1, 1]), s.weather || 0, GROUND[m.userData.zone] ?? 0);
      m.userData.looks = [old, now];
    }
    for (const o of root.children) if (o.isMesh && M[o.userData.mat]?.seam) cushions(o.geometry);
  }
  function apply(want) {
    if (want === on || (want && !tex)) return; on = want;
    for (const m of mats) { const l = m.userData.looks[on ? 1 : 0]; for (const k of KEYS) if (!(k === 'map' && m.userData.maps)) m[k] = l[k]; m.color.copy(l.color); m.normalScale.copy(l.scale); m.defines = l.defines; m.needsUpdate = true; }
  }
  // Returns a promise while the maps are still downloading, otherwise null.
  return { set(want) { apply(want); if (want && !tex) return loading = loading || load().catch(e => { loading = null; throw e; }); return null; } };
}
