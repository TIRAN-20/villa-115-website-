// Quiet movement. Leaves and leaf shadows sway in a light breeze, the sheers breathe, the ceiling fans turn, sun off
// the pool dances on the white walls, and a few specks of dust drift through the sun. Everything follows `time`, so any
// moment can be drawn again exactly. With "reduced motion" `wind` is 0 and nothing moves.
import * as THREE from 'three';
import { rng } from './rng.js';
import * as sun from './sun.js';
import { WATER_Y } from './reflect.js';
import { V, MAIN, WINDOWS, OUT, look } from './villa.js';

export const MOVE = { leaf: 0.075, stem: 0.013, sheer: 0.024, shade: 0.035, fan: 2.1, lap: 0.42, dust: 6 }; // leaf: bend of the tips; stem, sheer and shade in metres; fan in radians a second
const N3 = (a, d = 3) => a.map(v => v.toFixed(d)).join(), W = V.water, POOL = W ? W.box : [0, 1, 0, 1], [SX0, SX1, SZ0, SZ1] = V.site, HUB = 0.112; // where the fan blades start
// Dust floats where sun comes in: up to two metres and a half behind the two largest windows of the main room.
const DUST = WINDOWS[MAIN].filter(w => !w.frosted).sort((p, q) => q.size - p.size).slice(0, 2).map((w, i) => { const s = Math.min(3, Math.sqrt(w.size)) / 2 + 0.2, y = V.zones[MAIN].y; return w.dir[0] ? [w.at[0], y + 0.2, w.at[2] - s, w.at[0] + w.dir[0] * 2.5, y + 2.1, w.at[2] + s, i ? 160 : 380] : [w.at[0] - s, y + 0.2, w.at[2], w.at[0] + s, y + 2.1, w.at[2] + w.dir[2] * 2.5, i ? 160 : 380]; });

const wind = { value: new THREE.Vector2(0, 0) }; // time, strength
export const uniforms = () => ({ uWind: wind });
export const defines = mat => W && mat.userData.zone === W.zone && look(mat.name).panel && !look(mat.name).water && mat.name !== V.zones[W.zone].floor ? { LAP: '' } : {};

// ---------- plants ----------
// aFlex: how freely a part bends, and how far a hanging vine drifts. Leaves turn about their own base, so none comes loose;
// stems lean a little more the higher they are, and carry their leaves with them.
export const SWAY = /* glsl */`uniform vec2 uWind; attribute vec2 aFlex;
vec3 sway(vec3 W, vec3 o){
  float t=uWind.x, p=o.x*7.1+o.z*9.7+o.y*5.3, r=length(W-o), h=W.x>${SX0.toFixed(1)}&&W.x<${SX1.toFixed(1)}&&W.z>${SZ0.toFixed(1)}&&W.z<${SZ1.toFixed(1)}?clamp(W.y-(${V.zones[OUT].y.toFixed(2)}),0.,1.5):0.;
  float gust=.62+.38*sin(t*.41+W.x*.23)*sin(t*.27+W.z*.29+1.);
  vec3 d=vec3(sin(t*.95+W.x*1.9+W.z*1.3),0.,cos(t*.77+W.z*2.1+W.x*.7))*h*h*${MOVE.stem.toFixed(4)};
  d+=vec3(sin(t*1.25+p),.7*sin(t*1.6+p*1.3),cos(t*1.05+p*.8))*aFlex.x*${MOVE.leaf.toFixed(4)}*r*r/(r+.35);
  d+=vec3(sin(t*.7+W.z*2.3+W.y*.9),0.,cos(t*.6+W.x*2.1+W.y*1.2))*aFlex.y;
  return d*gust*uWind.y; }
`;
const FLEX = { stem: [0, 0], core: [0, 0], pebble: [0, 0], vine: [1, 0.007], heart: [1, 0.007] };
export function flex(parts) { for (const k in parts) { const g = parts[k], n = g.attributes.position.count, [a, b] = FLEX[k] || [1, 0], f = new Float32Array(n * 2); for (let i = 0; i < n; i++) { f[i * 2] = a; f[i * 2 + 1] = b; } g.setAttribute('aFlex', new THREE.BufferAttribute(f, 2)); } return parts; }
// The same bend for the plain material src/ao.js measures depth with, or its shadows would stay behind.
export function swayPlain(mat) {
  mat.onBeforeCompile = s => { s.uniforms.uWind = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef USE_INSTANCING\n' + SWAY + '#endif')
    .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\n{ mat4 im=modelMatrix*instanceMatrix; vec4 wp=im*vec4(transformed,1.); wp.xyz+=sway(wp.xyz,im[3].xyz); mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition; }\n#endif'); };
  return mat;
}

// ---------- room materials ----------
export const VERTEX_PARS = 'uniform vec2 uWind;\n';
// Sheers hang from the rail: still at the top, freest at the hem, and they lean toward the glass, away from the drapes.
export const SHEER = /* glsl */`{ float t=uWind.x, w=pow(clamp((HANG-transformed.y)/2.6,0.,1.),1.3)*uWind.y*${MOVE.sheer.toFixed(4)}, z=transformed.z+transformed.x; vec2 n=normalize(normal.xz+vec2(1e-5)), a=vec2(-n.y,n.x);
  transformed.xz+=n*w*(1.+.6*sin(t*.55+z*1.7)+.4*sin(t*.83-z*3.1+1.))+a*w*.9*sin(t*.47+transformed.y*.8+z*.6); }
`;
// Sunlight that bounced off the ripples: follow it back down to the water, and it is there only if the sun reaches that spot.
export const PARS = /* glsl */`
#ifdef LAP
uniform vec2 uWind;
float rippleLight(vec2 p){ float t=uWind.x*.55; vec2 q=p*3.6; q+=.7*vec2(sin(q.y*1.1+t),cos(q.x*.9-t*.8)); q+=.45*vec2(sin(q.y*2.1-t*1.3),cos(q.x*1.9+t)); float n=abs(sin(q.x+sin(q.y*.8+t*.6))+sin(q.y*1.3+sin(q.x*.7-t*.5)))*.5; return pow(clamp(1.-n,0.,1.),4.5); }
#endif
`;
export const LIGHT = /* glsl */`
#ifdef LAP
if(uWind.y>0.&&vWP.y>${WATER_Y.toFixed(3)}){
  vec3 back=vec3(uSunDir.x,-uSunDir.y,uSunDir.z), n3=normalize((vec4(nonPerturbedNormal,0.)*viewMatrix).xyz); float up=(vWP.y-(${WATER_Y.toFixed(3)}))/uSunDir.y; vec2 q=vWP.xz+back.xz*up;
  vec2 e=vec2(${N3([(POOL[1] - POOL[0]) / 2, (POOL[3] - POOL[2]) / 2])})-abs(q-vec2(${N3([(POOL[1] + POOL[0]) / 2, (POOL[3] + POOL[2]) / 2])})); float in1=smoothstep(-1.9,.1,min(e.x,e.y)) /* ripples also throw it sideways */, face=max(dot(n3,back),.28*(1.-abs(n3.y))); // shaded water still throws a little sky light
  if(in1*face>0.){ float s=sunAt(vec3(clamp(q.x,${N3([POOL[0] + .05, POOL[1] - .05])}),${WATER_Y.toFixed(3)}+.03,clamp(q.y,${N3([POOL[2] + .05, POOL[3] - .05])})),vec3(0.,1.,0.)); irradiance+=uSunC*uSunG*max(s,.2)*in1*face*${MOVE.lap.toFixed(4)}*rippleLight(q*1.7+2.)*exp(-up*.35)*uWind.y; }
}
#endif
`;

// ---------- fans and dust ----------
export function createMotion(world, phone) {
  const fans = [], dust = new THREE.Group(); dust.name = 'dust';
  // Lifts the blades out of the room mesh they are baked into, so they can turn. Nothing is added and nothing else moves.
  function lift() {
    for (const { x, z, y: fy, r: fr, mat, zone } of V.fans) for (const o of world.root.children) {
      if (!o.isMesh || o.userData.kind !== 'vc' || o.userData.zone !== zone || o.userData.mat !== mat) continue;
      const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, keep = [], cut = [];
      let top = -1e9; const at = i => ix ? ix.getX(i) : i;
      for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), r = Math.hypot((p.getX(a) + p.getX(b) + p.getX(c)) / 3 - x, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 - z), y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3, blade = r > HUB && r < fr + 0.04 && Math.abs(y - fy) < 0.035; (blade ? cut : keep).push(a, b, c); if (blade) top = Math.max(top, y); }
      if (!cut.length) continue;
      const rest = new THREE.BufferGeometry(), blades = new THREE.BufferGeometry(); for (const k in g.attributes) { rest.setAttribute(k, g.attributes[k]); const s = g.attributes[k], d = new THREE.BufferAttribute(new Float32Array(cut.length * s.itemSize), s.itemSize); cut.forEach((v, i) => { for (let j = 0; j < s.itemSize; j++) d.setComponent(i, j, s.getComponent(v, j) - (k === 'position' ? [x, top, z][j] : 0)); }); blades.setAttribute(k, d); }
      rest.setIndex(keep);
      const m = new THREE.Mesh(blades, o.material); m.position.set(x, top, z); m.layers.mask = o.layers.mask; m.renderOrder = o.renderOrder; o.add(m);
      // Behind each blade: a short soft trail, the only blur in the picture.
      const angles = []; for (let i = 0; i < cut.length; i++) { const X = blades.attributes.position.getX(i), Z = blades.attributes.position.getZ(i); if (Math.hypot(X, Z) > fr * 0.85) angles.push(Math.atan2(Z, X)); } const first = angles[0];
      const trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float aFade; varying float f; void main(){ f=aFade; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float f; void main(){ float a=clamp(f,0.,1.); gl_FragColor=vec4(vec3(.012),a*sqrt(a)*.85); }' }));
      const pos = [], fade = [], N = 14, W = 0.34; for (let b = 0; b < 3; b++) for (let i = 0; i < N; i++) { const a0 = first + b * Math.PI * 2 / 3 - (i / N) * W, a1 = a0 - W / N, f0 = 1 - i / N, f1 = 1 - (i + 1) / N, P = (r, a) => pos.push(Math.cos(a) * r, -0.004, Math.sin(a) * r); P(0.13, a0); P(fr, a0); P(fr, a1); P(0.13, a0); P(fr, a1); P(0.13, a1); fade.push(f0, f0, f1, f0, f1, f1); }
      trail.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); trail.geometry.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1)); m.add(trail); fans.push({ m, trail });
      o.geometry = rest;
    }
  }
  // Specks show only where the sun really is: each one looks itself up in the shadow map.
  const r = rng(7117), pos = [], seed = []; for (const [x0, y0, z0, x1, y1, z1, n] of DUST) for (let i = 0; i < n * (phone ? 0.4 : 1); i++) { pos.push(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), z0 + r() * (z1 - z0)); seed.push(r(), r(), r()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3));
  const specks = new THREE.Points(g, new THREE.ShaderMaterial({ name: 'Dust', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, defines: { SUNNY: '', LITE: '' }, uniforms: { ...sun.uniforms(MAIN), uWind: wind, uH: { value: 1000 } }, vertexShader: /* glsl */`
    attribute vec3 aSeed; uniform vec2 uWind; uniform float uH,uSunG; varying float v; varying vec3 vP;
    void main(){ float t=uWind.x; vec3 s=aSeed*6.2832, P=position+vec3(sin(t*.11+s.x)+.3*sin(t*.31+s.y),.7*sin(t*.09+s.y)+.25*sin(t*.27+s.z),sin(t*.1+s.z)+.3*cos(t*.29+s.x))*.16;
      vP=P; vec4 m=viewMatrix*vec4(P,1.); float d=max(-m.z,0.);
      float px=(.0011+.0014*aSeed.x)*uH/max(d,.2); v=uWind.y*smoothstep(.35,.9,d)*(1.-smoothstep(3.,6.,d))*(.55+.45*sin(t*(.6+aSeed.y)+s.z))*min(px*px/1.7,1.)*uSunG; gl_PointSize=clamp(px,1.3,4.); gl_Position=projectionMatrix*m; }`,
    fragmentShader: `varying float v; varying vec3 vP;
    ${sun.PARS}
    void main(){ vec3 q=(uShadeM[0]*vec4(vP,1.)).xyz; vec2 a=abs(q.xy-.5); float lit=max(a.x,a.y)<.49?textureLod(uShade,vec3(q.xy*.5,q.z),0.):0.; if(lit*v<=0.) discard; float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uSunC*v*lit*${MOVE.dust.toFixed(4)}*.3183*(1.-smoothstep(.3,1.,d)),1.); }` }));
  specks.frustumCulled = false; specks.renderOrder = 6; specks.layers.set(1); dust.add(specks); world.scene.add(dust); lift();
  return {
    // t: seconds, power: 0 holds everything still.
    move(t, power, height) {
      wind.value.set(t, power); specks.material.uniforms.uH.value = height; dust.visible = power > 0;
      const k = sun.uniforms(), b = k.uBreeze.value, e = k.uLeafM.value.elements, m = MOVE.shade * power * Math.hypot(e[0], e[4], e[8]); b.set(Math.sin(t * 0.8) + 0.5 * Math.sin(t * 1.37 + 1), Math.cos(t * 0.66) + 0.5 * Math.sin(t * 1.13 + 2)).multiplyScalar(m);
      for (const f of fans) { f.m.rotation.y = -t * MOVE.fan * power; f.trail.visible = power > 0; }
    },
  };
}
