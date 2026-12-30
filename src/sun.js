// LEVEL 3: one sun. The bake already holds sky and bounced light; its own soft sun was taken out by tools/sun.py, and the
// same sun is added back here in real time with crisp shadows. Nothing here runs or downloads below LEVEL 3.
import * as THREE from 'three';
import { rng } from './level.js';

const DIR = 'assets/sky/', CASTER = 2; // render layer for things that block the sun
export const SUN = new THREE.Vector3(0.30, 0.95, -0.42).normalize(); // towards the sun, as in tools/scene.py
const U = new THREE.Vector3().crossVectors(SUN, new THREE.Vector3(0, 1, 0)).normalize(), V = new THREE.Vector3().crossVectors(SUN, U).normalize();
// Bake units: 2.6 was the lamp's strength. A clear late morning has more sun against sky than the bake did, so it is raised here.
const STRENGTH = 2.6 * 2.5, WARM = [1.06, 0.94, 0.79];

// How each zone is graded. e: exposure against LEVEL 2. contrast: bright parts brighter, dark parts darker, around `mid`.
// sky: tint of the sky and bounced light. 
export const LOOK = {
  hall: { e: 1.12, contrast: 0.95, mid: 1, sky: [0.985, 1, 1.03] }, corr: { e: 1.3, contrast: 0.8, mid: 0.8, sky: [0.99, 1, 1.01] },
  bedA: { e: 1.02, contrast: 0.8, mid: 1, sky: [0.99, 1, 1.02] }, bedB: { e: 1.02, contrast: 0.8, mid: 1, sky: [0.99, 1, 1.02] },
  bA: { e: 1.05, contrast: 0.9, mid: 1.1, sky: [1, 1, 1] }, bB: { e: 1.05, contrast: 0.9, mid: 1.1, sky: [1, 1, 1] },
  court: { e: 1.04, contrast: 0.75, mid: 1.25, sky: [0.95, 1, 1.06] }, ext: { e: 0.82, contrast: 0.12, mid: 1, sky: [0.95, 1, 1.07] }, front: { e: 0.92, contrast: 0.12, mid: 1, sky: [0.95, 1, 1.07] },
};
// Looking from one zone into another, the eye settles partly on what it sees. At LEVEL 2 this was 0.24 both ways: the garden
// burned out to white from a bedroom, and rooms glowed when seen from outside.
export const toDark = 0.36, toBright = (from, to) => from !== 'hall' ? -0.1 : to === 'ext' ? 0.55 : to === 'court' ? 0.15 : 0; // from the living room, the side garden is in shade and needs the eye to open up

// Shared by every material. Cascades: 0 and 1 follow the visitor, 2 covers the whole site and never moves.
const shared = {
  uShade: { value: null }, uShadeM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uShadeR: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] },
  uLeaf: { value: null }, uLeafM: { value: new THREE.Matrix4() }, uBreeze: { value: new THREE.Vector2() }, uSunDir: { value: SUN }, uSunC: { value: new THREE.Vector3(...WARM).multiplyScalar(STRENGTH) },
};
const zones = {}; for (const z in LOOK) zones[z] = { uSunG: { value: 1 }, uMid: { value: 1 }, uCon: { value: LOOK[z].contrast }, uSkyC: { value: new THREE.Vector3(...LOOK[z].sky) } };
export const uniforms = zone => ({ ...shared, ...(zone ? zones[zone] : {}) });
export const setGain = (zone, g, e) => { zones[zone].uSunG.value = g; zones[zone].uMid.value = Math.PI * 0.42 * LOOK[zone].mid * g / e; };

// ---------- shader ----------
export const PARS = /* glsl */`
#ifdef L3
uniform sampler2DShadow uShade; uniform mat4 uShadeM[3]; uniform vec2 uShadeR[3]; uniform sampler2D uLeaf; uniform mat4 uLeafM; uniform vec2 uBreeze; uniform vec3 uSunDir, uSunC;
float shadeAt(mat4 m, vec2 r, vec2 tile, vec3 P, vec3 N, out float edge){ // r: normal offset in metres, blur radius in map units
  vec3 q=(m*vec4(P+N*r.x,1.)).xyz; vec2 a=abs(q.xy-.5)*2.; edge=max(a.x,a.y); if(edge>=1.) return 1.;
  vec2 c=(clamp(q.xy,.004,.996)+tile)*.5; float s=0.;
#ifdef LITE
  for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1))-.5; s+=texture(uShade,vec3(c+o*r.y*1.3,q.z)); } return s*.25;
#else
  for(int i=0;i<9;i++){ vec2 o=vec2(float(i%3),float(i/3))-1.; s+=texture(uShade,vec3(c+o*r.y,q.z))*(2.-abs(o.x))*(2.-abs(o.y)); } return s/16.;
#endif
}
float leafAt(vec3 P){ vec2 q=(uLeafM*vec4(P,1.)).xy; q+=uBreeze*(.65+.35*sin(q.yx*95.)); // LEVEL 7 lets them sway
  vec2 d=vec2(.0005,0.); return (textureLod(uLeaf,q+d.xy,.8).r+textureLod(uLeaf,q-d.xy,.8).r+textureLod(uLeaf,q+d.yx,.8).r+textureLod(uLeaf,q-d.yx,.8).r)*.25; }
// How much sun reaches a point: the sharpest cascade that covers it, blended into the next one so no line shows.
float sunAt(vec3 P, vec3 N){
  float e, s=shadeAt(uShadeM[0],uShadeR[0],vec2(0.),P,N,e), k=smoothstep(.8,.97,e);
  if(k>0.){ float e1, s1=shadeAt(uShadeM[1],uShadeR[1],vec2(1.,0.),P,N,e1), k1=smoothstep(.8,.97,e1);
    if(k1>0.){ float e2, s2=shadeAt(uShadeM[2],uShadeR[2],vec2(0.,1.),P,N,e2); s1=mix(s1,s2,k1); }
    s=mix(s,s1,k); }
  return s*(1.-.85*leafAt(P));
}
#endif
`;
export const FRAG_PARS = PARS + '#ifdef L3\nuniform float uSunG,uMid,uCon; uniform vec3 uSkyC;\n#endif\n';
// Runs once the baked light of a pixel is known.
export const LIGHT = /* glsl */`#ifdef L3
{ float l=max(dot(irradiance,vec3(.333)),1e-4); irradiance*=uSkyC*clamp(pow(l/uMid,uCon),.4,1.8);
  vec3 n3=normalize((vec4(nonPerturbedNormal,0.)*viewMatrix).xyz); float nl=dot(n3,uSunDir);
#ifdef WEATHER
  // Trees and buildings hide part of the sky from a wall: slow, soft changes along it. Leaf shapes belong only where the sun lands.
  irradiance*=1.-(1.-smoothstep(.3,.7,abs(n3.y)))*.30*(vn(vec2(vWP.x+vWP.z,vWP.y*.7)*.42+7.)-.35);
#endif
  if(nl>0.){ float v=sunAt(vWP,n3)*smoothstep(0.,.12,nl);
    if(v>.001){ IncidentLight s; s.color=uSunC*uSunG*v; s.direction=normalize((viewMatrix*vec4(uSunDir,0.)).xyz); s.visible=true;
      RE_Direct( s, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }
}
#endif
`;

// ---------- light files ----------
export async function loadSky(renderer) {
  const info = await (await fetch(DIR + 'sky.json')).json(), tl = new THREE.TextureLoader(), maps = {};
  const [bytes] = await Promise.all([fetch(DIR + 'vc.bin').then(r => r.arrayBuffer()), ...info.maps.map(async n => { const t = await tl.loadAsync(DIR + n + '.webp'); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.channel = 1; t.anisotropy = 4; renderer.initTexture(t); maps[n] = t; })]);
  return { maps, vertex(key, color) { // the same colours without the sun
    const at = info.vertex[key]; if (!at) return null; if (at[1] !== color.count) throw new Error('sky light does not fit ' + key + ': run tools/sun.py');
    const c = color.clone(), b = new Uint8Array(bytes, at[0], at[1] * 3); for (let i = 0; i < at[1]; i++) c.setXYZ(i, (b[i * 3] / 255) ** 2, (b[i * 3 + 1] / 255) ** 2, (b[i * 3 + 2] / 255) ** 2); return c;
  } };
}

// ---------- leaf shade ----------
// Taller trees than the camera ever sees throw soft leaf shadows on the big walls. Only their shade is drawn, once, looking
// down the sun: [where the shade falls], [direction the branch runs], length in metres, how full.
// The last number is the plant: 0 a leafy twig, 1 a palm frond.
const BRANCH = [
  [[-9.5, 3.3, 3.0], [0, -0.45, -1], 2.6, 0.8, 0], [[-9.5, 2.6, -0.6], [0, 0.1, -1], 2.2, 1, 1], [[-9.5, 3.3, -3.4], [0, -0.6, 1], 1.8, 0.8, 0],
  [[6.2, 2.7, -1.7], [0, -0.35, -1], 2.4, 1, 1], [[6.2, 0.4, -3.9], [0, 0.6, 1], 1.4, 0.6, 0],
  [[15.4, -3.2, -5.4], [-1, 0, 0.75], 2.8, 0.9, 0], [[17.6, -3.2, 0.5], [-1, 0, -0.35], 3.4, 1, 1], [[10.98, -0.7, 5.6], [0, -0.45, -1], 3, 0.8, 0],
  [[10.2, 6.3, -4.6], [0, -0.4, 1], 2.6, 0.8, 0],
];
function leafShade(renderer, geos, size) {
  const scene = new THREE.Scene(), mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false }), r = rng(3303), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), list = [[], []], X = new THREE.Vector3(), Y = new THREE.Vector3();
  for (const [p, d, len, full, kind] of BRANCH) {
    const a = new THREE.Vector3(...p), dir = new THREE.Vector3(...d).normalize(), across = new THREE.Vector3().crossVectors(dir, SUN).normalize(), n = Math.round((kind ? 5 : 17) * full);
    for (let i = 0; i < n; i++) {
      if (kind) { // fronds fanning out from one crown, seen flat on
        const f = (i / (n - 1 || 1) - 0.5) * 1.9 + (r() - 0.5) * 0.25; Y.copy(dir).multiplyScalar(Math.cos(f)).addScaledVector(across, Math.sin(f)); X.crossVectors(Y, SUN).normalize(); const L = len * (0.8 + r() * 0.3);
        list[1].push(M.makeBasis(X.multiplyScalar(L * 1.1), Y.multiplyScalar(L), S.copy(SUN).multiplyScalar(L * 0.25)).setPosition(a.x, a.y, a.z).clone()); continue;
      } // a branch: thicker at its root, thinning to single twigs
      const t = Math.pow((i + r()) / n, 0.85), w = 0.75 * (1 - t * 0.5), s = 0.55 + r() * 0.5; P.copy(a).addScaledVector(dir, t * len).addScaledVector(across, (r() - 0.5) * w).addScaledVector(U, (r() - 0.5) * 0.2);
      E.set(r() * 1.5, r() * 6.283, r() * 1.2); list[0].push(M.compose(P, Q.setFromEuler(E), S.setScalar(s)).clone());
    }
  }
  const meshes = geos.map((g, k) => { const m = new THREE.InstancedMesh(g, mat, list[k].length); list[k].forEach((t, i) => m.setMatrixAt(i, t)); m.frustumCulled = false; m.layers.enable(CASTER); scene.add(m); return m; });
  const rt = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), cam = camera(5, 4, 17);
  const was = renderer.getRenderTarget(), planes = renderer.clippingPlanes; renderer.clippingPlanes = []; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(was); renderer.clippingPlanes = planes;
  meshes.forEach(m => m.dispose()); mat.dispose(); shared.uLeaf.value = rt.texture; shared.uLeafM.value.copy(toMap(cam)); return rt;
}
function camera(u, v, r) { // looks down the sun at (u, v) on the plane across it. Depth never changes with u and v, so nothing shifts
  const c = new THREE.OrthographicCamera(-r, r, r, -r, 0, 70); c.position.copy(SUN).multiplyScalar(36).addScaledVector(U, u).addScaledVector(V, v); c.matrixAutoUpdate = false;
  c.matrix.makeBasis(U, V, SUN).setPosition(c.position); c.updateMatrixWorld(true); c.layers.set(CASTER); return c;
}
const toMap = c => new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);

// ---------- cascaded shadow maps ----------
// The villa stands still, so a cascade is redrawn only after the visitor has walked a little way out of its middle.
// Its centre moves in whole texels: edges stay exactly where they were and nothing flickers.
export function createSun(renderer, world, leafGeo, phone) {
  const T = phone ? 1024 : 2048, R = [4.5, 12, 24], target = new THREE.WebGLRenderTarget(T * 2, T * 2, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const depth = target.depthTexture = new THREE.DepthTexture(T * 2, T * 2, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
  target.scissorTest = true; shared.uShade.value = depth;
  const block = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
  const at = [null, null, null], p = new THREE.Vector3(), casters = [];
  R.forEach((r, i) => { const texel = 2 * r / T; shared.uShadeR.value[i].set(texel * 1.6 + 0.002, Math.max(texel * 1.1, i ? 0.014 : 0.008) / (4 * r)); });
  const leaves = leafShade(renderer, leafGeo, phone ? 1024 : 2048);
  function collect() {
    casters.length = 0;
    for (const o of world.root.children) if (o.isMesh && !/^(sheer|blade|fern|vine|orange|roof|frost)$/.test(o.userData.mat) || o === world.door) casters.push(o);
    world.greenery.root.traverse(o => { if (o.isInstancedMesh && !/tuft|pebble|Far|horizon/.test(o.name)) casters.push(o); });
    for (const o of casters) o.traverse(c => c.layers.enable(CASTER));
  }
  collect();
  function draw(i, cu, cv) {
    const cam = camera(cu, cv, R[i]), sc = world.scene, was = { rt: renderer.getRenderTarget(), planes: renderer.clippingPlanes, bg: sc.background, auto: renderer.autoClear }, x = (i & 1) * T, y = (i >> 1) * T;
    const shown = casters.map(o => o.visible), areas = Object.values(world.greenery.areas), lit = areas.map(a => a.visible), root = world.greenery.root.visible;
    casters.forEach(o => { o.visible = true; }); areas.forEach(a => { a.visible = true; }); world.greenery.root.visible = true;
    renderer.clippingPlanes = []; sc.background = null; sc.overrideMaterial = block; renderer.autoClear = false; target.viewport.set(x, y, T, T); target.scissor.set(x, y, T, T);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(sc, cam);
    renderer.setRenderTarget(was.rt); renderer.clippingPlanes = was.planes; sc.background = was.bg; sc.overrideMaterial = null; renderer.autoClear = was.auto;
    casters.forEach((o, k) => { o.visible = shown[k]; }); areas.forEach((a, k) => { a.visible = lit[k]; }); world.greenery.root.visible = root;
    shared.uShadeM.value[i].copy(toMap(cam)); at[i] = [cu, cv];
  }
  return {
    // Brings the cascades up to date around `pos`, one per frame while walking. Returns true if another is still waiting.
    update(pos, all) {
      if (!at[2]) draw(2, 5, 4);
      let left = all ? 9 : 1;
      for (const i of [0, 1]) {
        const u = pos.dot(U), v = pos.dot(V), step = R[i] * 0.22; if (at[i] && Math.abs(at[i][0] - u) < step && Math.abs(at[i][1] - v) < step) continue;
        if (at[i] && left-- <= 0) return true; const t = 2 * R[i] / T; draw(i, Math.round(u / t) * t, Math.round(v / t) * t);
      }
      return false;
    },
    redraw() { at[0] = at[1] = at[2] = null; }, target, leaves, casters,
  };
}
