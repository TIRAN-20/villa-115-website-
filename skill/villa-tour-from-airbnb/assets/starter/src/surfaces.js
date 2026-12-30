// Real materials. Every surface gets relief, roughness and occlusion maps, true base colours, and a little shader work so
// the baked light reacts to them.
import * as THREE from 'three';
import { V, IDS, WINDOWS, open } from './villa.js';

// How a material is treated comes with it from villa/textures.py and villa/kit.py. set: relief files to use. rep: repeats per unit of
// the surface's own uv. bump: strength of the relief. relief: how much it shades the baked light. vary: large soft tone changes, hides
// repetition. tiles: tiles per picture, each gets its own faint shade. weather: rain marks and moss outdoors. seam: stitched cushion covers.
const mid = z => { const r = V.rooms.find(r => r.id === z), b = r ? r.boxes[0] : [0, 0, 0, 0]; return [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2]; };
// Where the light in each zone comes from, so raised detail catches it on the correct side: its windows, or the sun outdoors.
const KEY = Object.fromEntries(IDS.map(z => { if (open(z)) return [z, V.sun]; const m = mid(z), s = WINDOWS[z].reduce((a, w) => [a[0] + (w.at[0] - m[0]) * w.size, a[1] + (w.at[2] - m[1]) * w.size], [0, 0]), l = Math.hypot(...s) || 1; return [z, [s[0] / l * 0.85, 0.6, s[1] / l * 0.85]]; }));
const GROUND = Object.fromEntries(IDS.filter(open).map(z => [z, V.zones[z].y])), CAP = 0.85;

// ---------- shader ----------
export const uniforms = (zone, u = {}) => Object.assign(u, { uS1: { value: new THREE.Vector4() }, uS2: { value: new THREE.Vector4(1, 1, 0, 0) }, uKey: { value: new THREE.Vector3(...KEY[zone]).normalize() } });
const swap = (s, a, b) => { if (!s.includes(a)) console.warn('three.js shader changed, detail missing at ' + a); return s.replace(a, b); };
export function vertex(s) {
  s = swap(s, '#include <common>', '#include <common>\n#ifdef SEAM\nattribute vec3 aCushion, aHalf; varying vec3 vCushion, vHalf;\n#endif');
  return swap(s, '#include <begin_vertex>', '#include <begin_vertex>\n#ifdef SEAM\nvCushion=aCushion; vHalf=aHalf;\n#endif');
}
export function fragment(f) {
  f = swap(f, '#include <common>', /* glsl */`#include <common>
uniform vec4 uS1, uS2; uniform vec3 uKey; float gN, gT, gWet;
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
// flat spot to look up soft noise: the floor plan for level faces, height for walls
vec2 spot(vec3 n,vec3 w){ return ( abs(dot(normalize(n),viewMatrix[1].xyz))>.6 ? w.xz : vec2(w.x+w.z,w.y) )+40.; }
#ifdef SEAM
varying vec3 vCushion, vHalf;
#endif
`);
  f = swap(f, '#include <alphatest_fragment>', /* glsl */`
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
  float side=1.-smoothstep(.3,.7,abs(dot(normalize(vNormal),viewMatrix[1].xyz))), h=max(vWP.y-uS2.w,0.);
  gWet=(side*(1.-smoothstep(0.,.6,h-.5*gN))*.9+(1.-side)*smoothstep(.55,.8,vn(p*.8+3.))*.45)*uS2.z;
  float moss=(1.-ao)*smoothstep(.42,.78,vn(p*1.2+9.)+gWet*.35)*uS2.z+gWet*side*(1.-smoothstep(0.,.22,h-.25*gN))*.25;
  diffuseColor.rgb*=1.-.32*gWet; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.115,.035),clamp(moss*1.1,0.,.75));
#endif
}
#include <alphatest_fragment>`);
  f = swap(f, '#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
#ifdef GLASS
{ vec2 p=spot(vNormal,vWP); roughnessFactor+=.13*smoothstep(.5,.85,vn(p*2.1)*.55+vn(p*8.7)*.3+vn(p*27.)*.15); }
#else
roughnessFactor=clamp(roughnessFactor*(1.+gN*.25+gT*.35)*(1.-.4*gWet),.03,1.);
#endif
`);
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
export const LIGHT = /* glsl */`
{ vec3 k=normalize((viewMatrix*vec4(uKey,0.)).xyz); irradiance*=clamp(1.+uS1.x*dot(geometryNormal-nonPerturbedNormal,k)/max(.6+.4*dot(nonPerturbedNormal,k),.3),.3,1.9);
  irradiance*=1.+uS1.w*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),3.); }
`;

// ---------- putting it on ----------
// info: the material from src/model.json. pictures(name, colour, repeat) gives a texture.
export function dress(m, info, pictures) {
  const s = (info && info.look) || {}, u = m.userData.u2, out = GROUND[m.userData.zone] !== undefined, d = m.defines;
  if (info) { m.color.setRGB(...info.color); m.roughness = info.rough; m.metalness = info.metal > 0.5 ? 1 : 0; if (info.both) m.side = THREE.DoubleSide; if (info.map) m.map = pictures(info.map, true); }
  m.color.multiplyScalar(s.tint || 1);
  if (s.set) { const r = s.rep || 1; m.normalMap = pictures(s.set + '_n', false, r); m.roughnessMap = m.aoMap = pictures(s.set + '_o', false, r); m.aoMapIntensity = s.ao ?? 1; m.roughness = 1; m.normalScale.setScalar(s.bump || 1); }
  const top = Math.max(m.color.r, m.color.g, m.color.b), cap = s.cap || CAP; if (!m.map && top > cap) m.color.multiplyScalar(cap / top); // no paint is whiter than this
  if (m.name === 'sheer') { m.transparent = true; m.opacity = 0.13; m.depthWrite = false; m.side = THREE.DoubleSide; }
  if (m.name === 'frost') { m.transparent = true; m.opacity = 0.55; m.depthWrite = false; }
  if (m.userData.kind === 'gl') d.GLASS = ''; if (s.tiles && m.map) d.TILE = ''; if (s.fabric) d.FABRIC = ''; if (s.seam) d.SEAM = ''; if (s.weather && out) d.WEATHER = '';
  u.uS1.value.set(s.set ? s.relief ?? 1 : 0, s.vary || 0, 0, s.sheen || 0); u.uS2.value.set(...(s.tiles || [1, 1]), s.weather || 0, GROUND[m.userData.zone] ?? 0);
}
