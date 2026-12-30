// LEVEL 1: the garden. A few detailed plant parts, each drawn as one InstancedMesh per area,
// placed by seeded rules that follow the listing photos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './level.js';
import * as motion from './motion.js';
import * as sun from './sun.js';
import * as ao from './ao.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const SMALL = 1; // render layer for fine detail that reflections skip

// ---------- plant parts ----------
// A leaf grows along +Y from the origin, 1 m long and 1 m wide, and arches towards +Z.
function leafGeo({ nu, nv, width, arch, fold = 0, wave = 0, pleat = 0 }) {
  const pos = [], uv = [], ix = [], P = []; let y = 0, z = 0;
  for (let j = 0; j <= nv; j++) { P.push([y, z]); const a = arch * Math.pow((j + .5) / nv, 1.3); y += Math.cos(a) / nv; z += Math.sin(a) / nv; }
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, u = i / nu, k = u * 2 - 1, w = width(v) * .5, a = arch * Math.pow(v, 1.3), lift = Math.abs(k) * w * fold + Math.sin(v * 19 + k * 2) * wave * Math.abs(k) + (pleat && i % 2 ? pleat * w : 0);
    pos.push(k * w, P[j][0] + Math.sin(a) * lift, P[j][1] - Math.cos(a) * lift); uv.push(u, v);
    if (i < nu && j < nv) { const q = j * (nu + 1) + i; ix.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const lance = (peak, stalk) => v => v < stalk ? .045 : Math.max(.004, Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow((v - stalk) / (1 - stalk), peak))), .8));

// A feather of leaflets either side of an arching rib: fern fronds and coconut palm fronds.
function featherGeo({ pairs, arch, len, wide, droop, start = 0, twist = 0 }) {
  const pos = [], uv = [], nor = [], n = pairs + 2, P = []; let y = 0, z = 0;
  for (let j = 0; j <= n; j++) { const a = arch * Math.pow(j / n, 1.15); P.push([y, z, a]); y += Math.cos(a) / n; z += Math.sin(a) / n; }
  const tri = (a, b, c, N, u) => { pos.push(...a, ...b, ...c); nor.push(...N, ...N, ...N); uv.push(...u); };
  for (let j = 0; j < n; j++) { // rib
    const [y0, z0, a] = P[j], [y1, z1] = P[j + 1], w = .008 * (1 - j / n) + .002, N = [0, Math.sin(a), -Math.cos(a)];
    tri([-w, y0, z0], [w, y0, z0], [0, y1, z1], N, [.5, .5, .5, .5, .5, .5]);
  }
  for (let j = Math.ceil(start * n); j < n; j++) for (const s of [-1, 1]) {
    const t = (j + (s > 0 ? .5 : 0)) / n, [y0, z0, a] = P[j], L = len(t), c = Math.cos(a), q = Math.sin(a), f = .35 + t * .6, d = droop * L; // f: leaflets sweep towards the tip
    const N0 = [s * twist, q, -c], b0 = [0, y0, z0], b1 = [0, y0 + c * wide * L, z0 + q * wide * L];
    const tip = [s * L * Math.cos(f), y0 + c * L * Math.sin(f) - q * d, z0 + q * L * Math.sin(f) + c * d];
    const m = [s * L * .55 * Math.cos(f), y0 + c * (L * .55 * Math.sin(f) + wide * L * .75) - q * d * .25, z0 + q * (L * .55 * Math.sin(f) + wide * L * .75) + c * d * .25];
    const m0 = [s * L * .5 * Math.cos(f), y0 + c * L * .5 * Math.sin(f) - q * d * .2, z0 + q * L * .5 * Math.sin(f) + c * d * .2];
    const o = s > 0 ? (A, B, C, u) => tri(A, B, C, N0, u) : (A, B, C, u) => tri(A, C, B, N0, u);
    o(b0, m0, b1, [.5, 0, 0, .5, 1, 0]); o(b1, m0, m, [1, 0, 0, .5, 1, .5]); o(m, m0, tip, [1, .5, 0, .5, .5, 1]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
function soup(items) { const g = mergeGeometries(items.map(i => i.index ? i.toNonIndexed() : i)); return g; }
const diamond = (l, w) => leafGeo({ nu: 2, nv: 2, width: v => v === .5 ? w / l : .01, arch: .7, fold: .35 }).scale(l, l, l);

function leaflet(l, w) { // two triangles folded along the middle
  const h = w / 2, g = new THREE.BufferGeometry(), f = h * .5; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, h, l * .45, f, 0, l, 0, 0, 0, 0, 0, l, 0, -h, l * .45, f], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([.5, 0, 1, .45, .5, .9, .5, 0, .5, .9, 0, .45], 2)); g.computeVertexNormals(); return g;
}
function parts() {
  const r = rng(11), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const spray = (n, l, w, wide, tall) => soup(Array.from({ length: n }, (_, i) => { // a twig end: leaves pointing out and drooping, spread over a shallow dome
    const a = i * 2.4 + r() * .8, o = Math.sqrt((i + .5) / n) * wide; E.set(.7 + r() * 1.3, a + (r() - .5) * 1.4, 0, 'YXZ');
    return leaflet(l * (.7 + r() * .6), w).applyMatrix4(M.compose(V(Math.sin(a) * o, tall * (1 - o / wide * .8) * r(), Math.cos(a) * o), Q.setFromEuler(E), V(1, 1, 1)));
  }));
  const tuft = soup(Array.from({ length: 5 }, () => {
    const g = new THREE.BufferGeometry(), h = .6 + r() * .4, w = .075, b = .25 + r() * .5, a = r() * TAU, c = Math.cos(a), s = Math.sin(a), ox = (r() - .5) * .9, oz = (r() - .5) * .9;
    const p = (x, y, z) => [ox + x * c + z * s, y, oz - x * s + z * c];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...p(-w, 0, 0), ...p(w, 0, 0), ...p(w * .7, h * .6, b * .35), ...p(-w, 0, 0), ...p(w * .7, h * .6, b * .35), ...p(-w * .7, h * .6, b * .35), ...p(-w * .7, h * .6, b * .35), ...p(w * .7, h * .6, b * .35), ...p(0, h, b)], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(9).fill([s * .5, .8, c * .5]).flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, .6, 0, 0, 1, .6, 0, .6, 0, .6, 1, .6, .5, 1], 2)); return g;
  }));
  const stone = new THREE.IcosahedronGeometry(1, 0), sp = stone.attributes.position, seen = {};
  for (let i = 0; i < sp.count; i++) { const k = [sp.getX(i), sp.getY(i), sp.getZ(i)].map(v => v.toFixed(3)).join(); const s = seen[k] = seen[k] || .7 + r() * .5; sp.setXYZ(i, sp.getX(i) * s, sp.getY(i) * s * .7, sp.getZ(i) * s); } stone.computeVertexNormals();
  const core = new THREE.IcosahedronGeometry(1, 2), cp = core.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), s = 1 + .13 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4.3 - y * 2) + .06 * Math.sin(x * 11 + z * 9 + y * 7); cp.setXYZ(i, x * s, y * s, z * s); } core.computeVertexNormals();
  const stem = new THREE.CylinderGeometry(.75, 1, 1, 6, 1, true); stem.translate(0, .5, 0);
  const small = g => { g.userData.small = true; return g; };
  return {
    helic: leafGeo({ nu: 4, nv: 10, width: lance(.82, .1), arch: 1.25, fold: .32, wave: .035 }),
    broad: leafGeo({ nu: 4, nv: 9, width: lance(.66, .04), arch: 1.5, fold: .2, wave: .04 }),
    pleat: leafGeo({ nu: 8, nv: 10, width: lance(.95, .2), arch: 1.45, fold: .25, pleat: .1 }),
    slim: leafGeo({ nu: 2, nv: 6, width: lance(.8, .03), arch: 1.1, fold: .3 }),
    fern: featherGeo({ pairs: 20, arch: 1.7, len: t => .2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .88 + .1)), .8), wide: .24, droop: .15, start: .1 }),
    palm: featherGeo({ pairs: 42, arch: 1.9, len: t => .34 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .8 + .17)), .7), wide: .05, droop: .8, start: .16, twist: .6 }),
    vine: small(diamond(1, .36)), heart: diamond(1, .8), tuft: small(tuft), pebble: small(stone),
    spray: spray(26, .25, .10, .42, .35), clump: spray(18, .24, .12, .42, .4), core, stem, bract: leafGeo({ nu: 2, nv: 4, width: v => .26 * (1 - v * .96), arch: .5, fold: .9 }),
  };
}
const STYLE = { helic: 'leaf', broad: 'leaf', pleat: 'leaf', slim: 'leaf', stem: 'solid', bract: 'petal', pebble: 'solid', core: 'core', spray: 'tree', clump: 'tree' }, VEINS = { helic: 46, broad: 26, slim: 0, pleat: 0 };

// ---------- shading ----------
// The bake cannot light new objects, so leaves use the same sun and sky as tools/scene.py,
// scaled by how much of each reaches the area, plus light glowing through the blade.
const SUN = V(.30, .95, -.42).normalize();
function material(style, veins, gain, sky, haze, light, far) {
  return new THREE.ShaderMaterial({
    name: 'green:' + style, side: style === 'solid' || style === 'core' ? THREE.FrontSide : THREE.DoubleSide, clipping: true,
    defines: { ...(style === 'leaf' && { LEAF: 1, VEINS: veins.toFixed(1) }), ...((style === 'solid' || style === 'core') && { SOLID: 1 }), ...(style === 'core' && { CORE: 1 }), ...(style === 'tree' && { TREE: 1 }), ...(far && { FAR: 1 }) },
    uniforms: { uGain: gain, uSky: sky, uHaze: { value: haze }, uLight: { value: new THREE.Vector2(...light) }, uSun: { value: SUN }, ...sun.uniforms(), ...ao.uniforms(), ...motion.uniforms() },
    vertexShader: /* glsl */`
      varying vec3 vN,vC,vW,vO; varying vec2 vUv;
      #ifndef FAR
      ${motion.SWAY}
      #endif
      #include <clipping_planes_pars_vertex>
      void main(){
        mat4 m=modelMatrix; vC=vec3(1.);
        #ifdef USE_INSTANCING
          m=modelMatrix*instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC=instanceColor;
        #endif
        mat3 q=mat3(m); vec3 s=vec3(dot(q[0],q[0]),dot(q[1],q[1]),dot(q[2],q[2])); vN=normalize(q*(normal/s)); vUv=uv; vO=normalize(m[1].xyz);
        vec4 w=m*vec4(position,1.);
        #ifndef FAR
          w.xyz+=sway(w.xyz,m[3].xyz);
        #endif
        vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uGain,uSky,uHaze; uniform vec2 uLight; uniform vec3 uSun; varying vec3 vN,vC,vW,vO; varying vec2 vUv;
      #include <common>
      #include <clipping_planes_pars_fragment>
      ${sun.PARS}${ao.PARS}
      void main(){
        #include <clipping_planes_fragment>
        vec3 N=normalize(vN), E=cameraPosition-vW, V=normalize(E), a=vC; float thin=1.;
        #ifndef SOLID
          if(dot(N,V)<0.) N=-N;
        #endif
        #ifdef TREE
          N=normalize(mix(N,vO,.55)); // light the crown as one rounded mass
        #endif
        #ifdef CORE
          vec3 g=vW*6.; float s1=sin(g.x*1.7+sin(g.y*2.3+g.z))*sin(g.y*1.9+sin(g.z*2.1+g.x))*sin(g.z*1.8+sin(g.x*2.2)); a*=.75+1.1*smoothstep(.0,.35,s1);
        #endif
        #ifdef LEAF
          float x=min(abs(vUv.x-.5)*2.,1.), rib=1.-smoothstep(.03,.03+.05+fwidth(x),x); a*=mix(1.,.86,x*x);
          float p=vUv.y*VEINS-x*3.2, aa=fwidth(p); if(VEINS>0.) a*=1.+.16*sin(p*6.2832)*(1.-smoothstep(.15,.5,aa));
          a=mix(a,a*1.5+vec3(.05,.07,.015),rib*.8); thin=1.-.6*rib;
          a=mix(a,vec3(.20,.12,.035),smoothstep(.955,1.,vUv.y)*.7);
        #endif
        float nl=dot(N,uSun), up=N.y*.5+.5;
        vec3 sky=mix(vec3(.24,.26,.17),vec3(.86,.95,1.08),smoothstep(0.,1.,up))*uLight.x, sun=vec3(.86,.81,.74)*uLight.y;
        #ifdef L3
          sky*=vec3(.90,1.,1.10); sun=uSunC*.3183;
          #ifdef FAR
            sun*=.62;
          #else
            sun*=sunAt(vW,N);
          #endif
        #endif
        #ifdef L4
          { vec2 o=aoScreen(-(viewMatrix*vec4(vW,1.)).z); sky*=.4+.6*o.x*o.y; } // deeper between the leaves and at the soil
        #endif
        vec3 c=a*(sky+sun*max(nl,0.));
        #ifndef SOLID
          vec3 through=a*vec3(1.35,1.25,.45)*thin; c+=through*(sun*(max(-nl,0.)*.75+.12)+uLight.x*vec3(.3,.33,.3)*(1.-up));
          float f=.03+.35*pow(1.-max(dot(N,V),0.),5.), h=pow(max(dot(N,normalize(uSun+V)),0.),36.);
          c+=(f*sky*smoothstep(-.2,.6,reflect(-V,N).y)*.55+sun*h*.10)*uHazeOff;
        #endif
        c*=uGain; float d=length(E), k=1.-exp(-max(d-3.,0.)*uHaze); c=mix(c,vec3(.80,.86,.90)*uSky,k);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`.replace('uHazeOff', '1.'),
  });
}

// ---------- planting plan ----------
export function createGreenery(gains, lite) {
  const P = motion.flex(parts()), root = new THREE.Group(), buckets = new Map(), areas = {}, sky = { value: 1 }, G = {}; root.name = 'greenery';
  // light: how much sky and sun reach the area. zone: whose exposure it follows. haze: per metre.
  const AREA = {
    court: { zone: 'court', light: [.50, .10], haze: .001 }, north: { zone: 'ext', light: [.62, .30], haze: .001 },
    garden: { zone: 'ext', light: [.85, .75], haze: .001 }, front: { zone: 'front', light: [.80, .70], haze: .001 },
    southNear: { zone: 'court', light: [.42, .38], haze: .004 }, southFar: { zone: 'court', light: [.42, .34], haze: .011 },
    northNear: { zone: 'court', light: [.42, .30], haze: .004 }, northFar: { zone: 'court', light: [.42, .28], haze: .011 },
    west: { zone: 'ext', light: [.8, .7], haze: .007 }, east: { zone: 'front', light: [.8, .7], haze: .007 },
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), UP = V(0, 1, 0), col = new THREE.Color();
  const put = (part, area, m, c) => { const k = part + '|' + area; let b = buckets.get(k); if (!b) buckets.set(k, b = { m: [], c: [] }); b.m.push(...m.elements); b.c.push(c[0], c[1], c[2]); };
  const at = (part, area, p, yaw, tilt, roll, s, c) => { e.set(tilt, yaw, roll, 'YXZ'); put(part, area, m4.compose(p, q.setFromEuler(e), Array.isArray(s) ? V(...s) : V(s, s, s)), c); };
  const stem = (area, a, b, r, c) => { const d = b.clone().sub(a), l = d.length(); put('stem', area, m4.compose(a, q.setFromUnitVectors(UP, d.divideScalar(l)), V(r, l * 1.02, r)), c); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dim = (c, k) => c.map(v => v * k);
  // Linear albedos picked from the listing photos.
  const DEEP = [.022, .060, .014], LEAF = [.058, .125, .020], LIME = [.165, .240, .032], STEM = [.085, .150, .035], BARK = [.075, .060, .045];
  const green = (r, lo = 0, hi = 1) => { const t = lo + (hi - lo) * r(); return dim(t < .5 ? mix(DEEP, LEAF, t * 2) : mix(LEAF, LIME, t * 2 - 1), .85 + r() * .3); };

  { // Heliconias in the planters along the pool wall: mostly knee high, a few tall ones with one big leaf.
    const r = rng(101);
    for (let i = 0; i < 24; i++) {
      const x = 1.72 + i * .178 + (r() - .5) * .08, tall = r() < .26, n = 3 + (r() * 2 | 0);
      for (let s = 0; s < n; s++) {
        const a = r() * TAU, h = (tall && s === 0 ? .6 + r() * .55 : .14 + r() * r() * .5), lean = .05 + r() * .12, b = V(x + (r() - .5) * .14, -.04, 3.54 + (r() - .5) * .1);
        const mid = V(b.x + Math.cos(a) * lean * .4, b.y + h * .6, b.z + Math.sin(a) * lean * .25), top = V(b.x + Math.cos(a) * lean, b.y + h, b.z + Math.sin(a) * lean * .5), sc = dim(STEM, .8 + r() * .4);
        stem('court', b, mid, .009, sc); stem('court', mid, top, .007, sc);
        const k = tall && s === 0 ? 3 : 2 + (r() * 2 | 0);
        for (let l = 0; l < k; l++) { const f = .45 + .55 * (l + 1) / k, p = f > .6 ? mid.clone().lerp(top, (f - .6) / .4) : b.clone().lerp(mid, f / .6), yaw = a + l * Math.PI + (r() - .5) * .9, L = .3 + r() * .2 + (l === k - 1 ? .06 : 0);
          at('helic', 'court', p, yaw, .1 + r() * .75, (r() - .5) * .8, [L * (.22 + r() * .07), L, L * (.35 + r() * .9)], green(r, .3, r() < .22 ? 1 : .72)); }
        if (tall && s === 1 || i % 6 === 3 && s === 0) { // orange claw flowers
          const t = V(top.x, Math.max(top.y, .5) + .1, top.z); stem('court', top, t, .005, STEM);
          for (let l = 0; l < 5; l++) at('bract', 'court', V(t.x, t.y - .02 + l * .022, t.z), a + l * Math.PI, .95 - l * .15, 0, [.075, .13 - l * .012, .1], mix([.80, .20, .010], [.90, .42, .015], r()));
        }
      }
    }
  }
  { // Broad-leaved plants in the planters outside the kitchen and lounge windows.
    const r = rng(202);
    for (const [x, n, h] of [[.85, 6, .8], [1.3, 6, 1.05], [2.5, 5, .65], [4.0, 7, .95], [4.45, 7, 1.15], [4.9, 6, .8], [5.4, 7, 1.0], [5.75, 5, .75]]) for (let i = 0; i < n; i++) {
      const a = i * 2.4 + r() * .8, t = h * (.55 + r() * .6), o = .06 + t * .2, b = V(x + (r() - .5) * .16, .12, -5.16 + (r() - .5) * .1), p = [0, .45, .8, 1].map(v => V(b.x + Math.sin(a) * o * v * v * 1.3, b.y + t * (v - .12 * v * v), b.z + Math.cos(a) * o * v * v * .8)), sc = dim(STEM, .9 + r() * .3);
      for (let j = 0; j < 3; j++) stem('north', p[j], p[j + 1], .0085 - j * .0015, sc);
      const L = .34 + r() * .18; at('broad', 'north', p[3], a, .55 + r() * .75, (r() - .5) * .6, [L * (.55 + r() * .12), L, L * (.6 + r() * .7)], green(r, .3, .78));
      if (r() < .4) at('broad', 'north', p[1], a + 2, .3 + r() * .5, 0, [L * .3, L * .65, L * .5], green(r, .6, 1));
    }
  }
  { // Bedroom garden: ginger against the wall, ferns edging the bed.
    const r = rng(303);
    for (let i = 0; i < 24; i++) for (let s = 0, n = 3 + (r() * 3 | 0); s < n; s++) {
      const a = r() * TAU, h = .5 + r() * .7, b = V(-9.25 + (r() - .5) * .5, -.06, -5.45 + i * .41 + (r() - .5) * .3), top = V(b.x + Math.sin(a) * h * .22, b.y + h, b.z + Math.cos(a) * h * .22), sc = dim(STEM, .8);
      stem('garden', b, top, .009, sc);
      for (let l = 0, k = 6 + (r() * 4 | 0); l < k; l++) { const f = .25 + .75 * l / (k - 1), L = .2 + r() * .13; at('slim', 'garden', b.clone().lerp(top, f), a + (l % 2 ? 1.57 : -1.57) + (r() - .5) * .8, .5 + r() * .6 - f * .25, 0, [L * .24, L, L], green(r, .15 + f * .2, .5 + f * .3)); }
    }
    for (let i = 0; i < 25; i++) {
      const x = -8.6 + (r() - .5) * .22, z = -5.45 + i * .39 + (r() - .5) * .14, n = 13 + (r() * 5 | 0), S = .42 + r() * .24, y = -.07;
      for (let k = 0; k < n; k++) { const inner = k > n * .65, L = S * (inner ? .6 : 1) * (.8 + r() * .35); at('fern', 'garden', V(x, y, z), k * 2.4 + r() * .4, inner ? .1 + r() * .25 : .35 + r() * .4, (r() - .5) * .3, L, green(r, inner ? .55 : .25, inner ? .85 : .62)); }
    }
  }
  const lawn = (area, r, x0, x1, z0, z1, y, density, h, skip) => { // jittered grid keeps the cover even
    const s = 1 / Math.sqrt(density * (lite ? .3 : .6)); for (let x = x0; x < x1; x += s) for (let z = z0; z < z1; z += s) { const X = x + r() * s, Z = z + r() * s; if (skip && skip(X, Z)) continue; const k = h * (.7 + r() * .6), w = lite ? .066 : .053; at('tuft', area, V(X, y, Z), r() * TAU, 0, 0, [w, k, w], dim(mix([.052, .095, .022], [.125, .155, .040], r() * r()), .8 + r() * .35)); }
  };
  lawn('garden', rng(404), -8.62, -7.66, -5.72, -1.13, -.125, 1000, .042); lawn('garden', rng(405), -8.62, -7.16, -1.13, 4.26, -.125, 1000, .042);
  lawn('front', rng(406), 10.98, 14.5, .8, 11.9, -3.175, 420, .05);
  { // Bank above the stone wall: palm grass, a mat of creeper, and strands hanging down the stones.
    const r = rng(505), n = lite ? .55 : 1;
    for (let i = 0; i < 36; i++) { const x = 10.36 + (r() - .5) * .4, z = -4.55 + i * .37 + (r() - .5) * .15, big = r() < .25 ? 1.25 : 1; for (let k = 0, c = 7 + (r() * 4 | 0); k < c; k++) { const L = (.52 + r() * .32) * big, up = r(); at('pleat', 'front', V(x + (r() - .5) * .1, -.64, z + (r() - .5) * .1), k * 2.4 + r() * .6, .06 + up * .5, (r() - .5) * .35, [L * (.2 + r() * .06), L, L * (.25 + up * .75)], green(r, .4, .95)); } }
    for (let i = 0; i < 5200 * n; i++) { const x = 10.45 + r() * .6, s = .035 + r() * .03; at('vine', 'front', V(x, -.61 + r() * .13 - Math.max(0, x - 10.98) * .8, -4.8 + r() * 13.9), r() * TAU, .5 + r() * 1.1, r() - .5, s, green(r, .3, .85)); }
    for (let i = 0; i < 150 * n; i++) {
      const z = -4.78 + 13.8 * (i + r()) / (150 * n), thick = .5 + .5 * Math.sin(z * 2.9) * Math.sin(z * 1.27 + 1), len = Math.min(2.5, .35 + r() * (.7 + thick * 1.6)); let x = 10.965, zz = z; const drift = (r() - .5) * .12, c0 = r();
      for (let y = 0; y < len; y += .034) { zz = z + drift * y + Math.sin(y * 5 + i) * .012; x = 10.95 + .035 * Math.sin(y * 3 + i) + .03; const s = .034 + r() * .026; at('vine', 'front', V(x, -.55 - y, zz), (r() - .5) * 2.6 + 1.57, 1.9 + r() * .9, (r() - .5) * .8, s, green(r, .25 + c0 * .2, .65 + c0 * .3)); }
      stem('front', V(x, -.55 - len, zz), V(10.98, -.5, z), .0016, [.10, .13, .04]);
    }
    for (let i = 0; i < 60; i++) { // creeper coming over the tall wall beside the steps, in a few thick bunches
      const c = i % 5, x = [10.6, 11.7, 12.5, 14.1, 15.0][c] + (r() - .5) * .75, len = [.7, 1.5, .9, 1.7, .8][c] * (.25 + r() * .85);
      for (let y = -.16; y < len; y += .04) { const s = .05 + r() * .05; at('heart', 'front', V(x + Math.sin(y * 4 + i) * .05 + (r() - .5) * .07, 2.3 - y, -6.37 + r() * .05), (r() - .5) * 2, 1.8 + r() * .8, (r() - .5) * 1.2, s, green(r, .25, .8)); }
      stem('front', V(x, 2.3 - len, -6.385), V(x, 2.32, -6.385), .002, dim(STEM, .6));
    }
    for (let i = 0; i < 1500 * n; i++) { const s = .008 + r() * r() * .02, g = .16 + r() * .2; at('pebble', 'front', V(12.43 + r() * r() * .5, -3.197 + s * .3, -6.15 + r() * 3.35), r() * TAU, r(), r(), s, [g * 1.05, g, g * .9]); }
  }
  // Trees outside the walls. Leaf sprays cover a dark core, so crowns look full without thousands of hidden leaves.
  const tree = (area, seed, x, z, base, cy, rx, ry, n, part, size, tone) => {
    const r = rng(seed), c = V(x, cy, z), near = part === 'spray'; stem(area, V(x, base, z), V(x, cy, z), .10 + rx * .03, BARK);
    for (let b = 0, k = near ? 7 : 5; b < k; b++) { // a crown is several overlapping lumps
      const a = b * 2.4 + r(), o = b ? .55 : 0, C = V(c.x + Math.cos(a) * rx * o, c.y + (b ? (r() - .4) * ry * .8 : ry * .2), c.z + Math.sin(a) * rx * o), R = b ? .42 + r() * .16 : .66, m = Math.round(n * (lite ? .4 : 1) * (b ? .13 : .25));
      at('core', area, C, r() * 6, 0, 0, [rx * R * .8, ry * R * .8, rx * R * .8], dim(DEEP, .8 * tone));
      for (let i = 0; i < m; i++) { const u = 1 - 2 * (i + r()) / m * .95, f = i * 2.39996 + r() * .7, s = Math.sqrt(Math.max(0, 1 - u * u)), d = V(Math.cos(f) * s, u, Math.sin(f) * s), k2 = .78 + r() * .24, light = (u * .5 + .5) * .7 + r() * .3;
        at(part, area, V(C.x + d.x * rx * R * k2, C.y + d.y * ry * R * k2, C.z + d.z * rx * R * k2), Math.atan2(d.x, d.z), Math.acos(Math.max(-1, Math.min(1, d.y * .8 + .1))), 0, size * (lite ? 1.2 : 1) * (.8 + r() * .45), dim(green(r, .1, .7), tone * (.35 + .85 * light))); }
    }
  };
  const palm = (area, seed, x, z, base, top, L, n = 15) => { const r = rng(seed), o = V(x, top, z); stem(area, V(x + .2, base, z + .1), o, .11, BARK);
    for (let i = 0; i < n; i++) { const t = i / n; at('palm', area, o, i * 2.4 + r() * .3, .12 + t * 1.15, (r() - .5) * .5, [L * 1.1, L * (.8 + r() * .35), L * (.7 + r() * .5)], mix(green(r, .3, .75), [.24, .19, .05], r() < .2 ? .7 : t * .35 * r())); } };
  // South, seen from the living room: the mango tree, the coconut palm over the wall, and more trees behind.
  tree('southNear', 1, 6.3, 6.9, -1, 3.2, 1.9, 1.7, 700, 'spray', .85, 1); tree('southNear', 2, -.9, 8.3, -1, 3.4, 2.1, 1.7, 560, 'spray', 1, .85); tree('southNear', 3, -5.6, 7.6, -1, 4, 2.2, 1.9, 480, 'spray', 1.05, 1);
  palm('southNear', 21, 2.75, 5.75, -1, 2.15, 1.9, 19); palm('southNear', 22, 9.6, 8.6, -2, 3.9, 2.4);
  // North, seen from the kitchen and lounge windows.
  tree('northNear', 4, .9, -9.2, -1.5, 3.3, 2.1, 1.9, 620, 'spray', .95, 1); tree('northNear', 5, 5.3, -9.2, -1.5, 3.4, 2, 1.8, 620, 'spray', .95, .9); tree('northNear', 6, -4.5, -9.6, -1.5, 4, 2.4, 2, 460, 'spray', 1.1, 1); palm('northNear', 23, 3, -8, -1.5, 3.2, 2.1);
  tree('east', 7, 11.8, -9.8, -3, 4.1, 2.3, 1.9, 460, 'spray', 1.1, 1); tree('east', 8, 17.2, -9.2, -3, 3.9, 2.3, 2, 460, 'spray', 1.1, .95);
  tree('west', 9, -13.6, -3.6, -.5, 4.4, 2.3, 1.9, 480, 'spray', 1.1, 1); tree('west', 10, -13.8, 3.6, -.5, 4.6, 2.4, 2, 480, 'spray', 1.1, .95); palm('west', 24, -12.9, .3, -.5, 4.6, 2.4); tree('west', 11, -8.6, -9.6, -1, 3.9, 2.1, 1.8, 420, 'spray', 1.1, .9);
  tree('southNear', 12, 4.7, 8, -1.5, -.2, 1.8, 1.3, 260, 'spray', 1, .75); tree('southNear', 13, 7.6, 8.6, -1.5, -.3, 1.9, 1.3, 260, 'spray', 1, .8); // shrubs seen under the stairs
  // Middle distance: the same trees with fewer, larger sprays.
  [[1.5, 14, 4.4, 3.2], [7.5, 14.5, 4.8, 3.4], [12.8, 12, 4.2, 3], [-4.5, 14, 4.8, 3.2], [-10, 12.5, 4.8, 3.2]].forEach(([x, z, y, R], i) => tree('southFar', 40 + i, x, z, -2, y, R, R * .8, 330, 'clump', 1.9, .95));
  [[2.5, -15, 4.6, 3.2], [-3.5, -15.5, 5, 3.4], [8.5, -18.5, 5.4, 3.6], [15, -18.5, 5.4, 3.6], [21.5, -13, 4.6, 3.4], [-11, -14.5, 5, 3.4]].forEach(([x, z, y, R], i) => tree('northFar', 50 + i, x, z, -2, y, R, R * .8, 330, 'clump', 1.9, .95));
  [[-18.5, -7, 5.4, 3.4], [-19, 0, 5.6, 3.6], [-18.5, 7.5, 5.4, 3.4]].forEach(([x, z, y, R], i) => tree('west', 60 + i, x, z, -1, y, R, R * .8, 330, 'clump', 1.9, .95));
  [[27, -9, .9, 3.6], [26, -2.5, .4, 3.2], [27.5, 4, 1, 3.7], [26, 10.5, .6, 3.3], [22, 17, .8, 3.6], [15, 18.5, .6, 3.5]].forEach(([x, z, y, R], i) => tree('east', 70 + i, x, z, -3.3, y, R, R * .85, 380, 'clump', 1.9, .95));

  // ---------- build the instanced meshes ----------
  const stats = { copies: 0, triangles: 0, draws: 0 };
  for (const [k, b] of buckets) {
    const [part, area] = k.split('|'), A = AREA[area], geo = P[part], n = b.c.length / 3, gain = G[A.zone] = G[A.zone] || { value: 1 };
    const mesh = new THREE.InstancedMesh(geo, material(STYLE[part] || 'petal', VEINS[part] || 0, gain, sky, A.haze, A.light, /Far|west|east/.test(area)), n);
    mesh.instanceMatrix.array.set(b.m); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.c), 3); mesh.name = k; mesh.matrixAutoUpdate = false; mesh.computeBoundingSphere(); if (geo.userData.small || /Far|northNear|east|west/.test(area)) mesh.layers.set(SMALL);
    const g = areas[area] = areas[area] || new THREE.Group(); if (!g.parent) root.add(g); g.add(mesh);
    stats.copies += n; stats.draws++; stats.triangles += n * (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  }
  { // Horizon: two hazy silhouettes.
    const r = rng(909), hz = [], ph = Array.from({ length: 7 }, () => r() * TAU);
    [[36, 2.4, .012], [45, 3.6, .015]].forEach(([R, H, haze], b) => { const pos = [], nor = [], ix = [], N = 1400; for (let i = 0; i <= N; i++) { const a = i / N * TAU, h = H + .5 * Math.sin(a * 7 + ph[b]) + .8 * Math.abs(Math.sin(a * 19 + ph[b + 2])) + .7 * Math.abs(Math.sin(a * 43 + ph[b + 4])) + .35 * Math.abs(Math.sin(a * 101)) + r() * .35; for (const y of [-4, h]) { pos.push(Math.cos(a) * R, y, Math.sin(a) * R); nor.push(0, .5, 0); } if (i < N) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix);
      const mat = material('solid', 0, G.court, sky, haze, [.55, .2]); mat.side = THREE.DoubleSide; mat.fragmentShader = mat.fragmentShader.replace('a=vC;', 'a=vec3(.05,.10,.035);'); const m = new THREE.Mesh(g, mat); m.name = 'horizon'; hz.push(m); stats.draws++; stats.triangles += ix.length / 3; });
    areas.horizon = new THREE.Group(); areas.horizon.add(...hz); root.add(areas.horizon);
  }
  const OUT = ['southNear', 'southFar', 'northNear', 'northFar', 'horizon', 'west', 'east'];
  return {
    root, stats, areas, leaf: [P.spray, P.palm],
    sun(on) { root.traverse(o => { const m = o.material; if (m && ('L3' in m.defines) !== on) { if (on) Object.assign(m.defines, { L3: 1, ...(lite && { LITE: 1 }) }); else delete m.defines.L3; m.needsUpdate = true; } }); },
    ao(on) { root.traverse(o => { const m = o.material; if (m && o.layers.isEnabled(ao.BOTH) && ('L4' in m.defines) !== on) { if (on) m.defines.L4 = 1; else delete m.defines.L4; m.needsUpdate = true; } }); },
    gains(g) { for (const z in G) G[z].value = g[z]; sky.value = g.court * .42; },
    // Only draw what the current room can see; walls hide the rest.
    cull(zone, x, doll) {
      const front = zone === 'front', west = zone === 'ext' || zone === 'bedA' || zone === 'bedB' || zone === 'corr';
      areas.front.visible = doll || front || (zone === 'hall' && x > 3.2); areas.garden.visible = doll || west; areas.court.visible = doll || !(zone === 'ext' || zone === 'bedA' || front);
      for (const a of OUT) areas[a].visible = !doll; if (!doll) { areas.west.visible = west; areas.east.visible = front || zone === 'court' || (zone === 'hall' && x > 3.2); }
    },
    all() { for (const a in areas) areas[a].visible = true; },
  };
}
