// LEVEL 8: the finish of an architecture film. One tone curve and one gentle daylight grade, clean thin lines, and a hint of
// vignette and grain. No colour fringes, no flare, no blur and no bent walls. Compare photos leaves out vignette and grain.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

export const FILM = { exposure: 0.91, warm: [0.991, 1, 0.97], contrast: 1.23, white: 1.09, colour: 1.0, calm: 0.06, fresh: 0.42, vignette: 0.07, grain: 0.011 }; // calm: how much the blue-greens are held back, so tiles and cushions keep their real shade; fresh: how much plants are lifted

// ---------- tone and colour ----------
// AgX, fitted to the listing photos with the same cameras. It came closest in colour; the contrast brings back ACES-like blacks.
const n3 = a => `vec3(${a.map(v => v.toFixed(4)).join()})`;
export const PARS = /* glsl */`
vec3 filmTone(vec3 c){
  c=max(mat3(0.54481,0.14042,0.08882,0.37380,0.75411,0.17886,0.08138,0.10540,0.73232)*(c*${n3(FILM.warm)}*${FILM.exposure.toFixed(4)}),vec3(1e-10)); c=clamp((log2(c)+12.47393)/16.5,0.,1.);
  vec3 a=c*c, b=a*a; c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
  c=pow(max(c,0.),vec3(${FILM.contrast.toFixed(4)}))*${FILM.white.toFixed(4)}; c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,${FILM.colour.toFixed(4)});
  c=pow(max(mat3(1.12710,-0.14133,-0.14133,-0.11061,1.15782,-0.11061,-0.01649,-0.01649,1.25194)*c,0.),vec3(2.2)); c=clamp(mat3(1.66050,-0.12460,-0.01820,-0.58760,1.13290,-0.10060,-0.07280,-0.00830,1.11870)*c,0.,1.); c=mix(c*12.92,1.055*pow(max(c,1e-6),vec3(1./2.4))-.055,step(.0031308,c));
  float t=clamp((min(c.g,c.b)-c.r)*3.,0.,1.), g=clamp((c.g-max(c.r,c.b))*18.,0.,1.); return clamp(mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.-t*${FILM.calm.toFixed(4)}+g*${FILM.fresh.toFixed(4)}),0.,1.); }
`;
// True colours, measured in the listing photos and multiplied onto the materials of each room. Same things, same places.
const TRUE = {
  hall: { wall: [.80, .80, .72], border: [.70, .56, .45], woodfl: [2.0, 2.3, 2.7], pilT: [.46, .60, .66], rattan: [1.35, 1.3, 1.1], tambour: [.86, .82, .77] }, corr: { wall: [.80, .80, .72] },
  bedA: { curtain: [2.0, 2.0, 2.0], sheer: [1.7, 1.7, 1.7], cane: [2.5, 2.2, 1.9], pilT: [.70, .72, .75], walnut: [.66, .62, .62] }, court: { pool: [.66, .68, .74], stucco: [1.14, 1.12, 1.08], paving: [1.12, 1.1, 1.1] },
}; TRUE.bedB = TRUE.bedA;
export const tint = m => (TRUE[m.userData.zone] || {})[m.name] || [1, 1, 1];

// ---------- the last passes ----------
// Edges are cleaned after the tone curve: a bright window beside a thin black frame is only smooth in the colours the eye gets.
export function createFilm(renderer, phone) {
  const flat = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), smaa = phone ? null : new SMAAPass(), clean = phone ? null : flat.clone();
  const last = new FullScreenQuad(new THREE.ShaderMaterial({
    name: 'Film', depthTest: false, depthWrite: false, uniforms: { tex: { value: null }, uLens: { value: new THREE.Vector4() }, uSize: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */`uniform sampler2D tex; uniform vec4 uLens; uniform vec2 uSize; varying vec2 vUv;
      float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 c=texture2D(tex,vUv).rgb; vec2 d=(vUv-.5)*vec2(min(uSize.x/uSize.y,1.6),1.); float l=dot(c,vec3(.3,.59,.11));
        c*=1.-uLens.x*smoothstep(.25,1.05,length(d));
        vec2 g=floor(gl_FragCoord.xy); float n=hash(g+uLens.z*vec2(37.,17.))+hash(g+uLens.z*vec2(59.,83.)+71.)-1.; // fine, even, strongest in the mid tones
        c+=n*uLens.y*(.35+.65*sin(3.1416*clamp(l,0.,1.))); gl_FragColor=vec4(c+(hash(g+5.)-.5)/255.,1.); }`,
  }));
  return {
    target(w, h) { if (flat.width !== w || flat.height !== h) { flat.setSize(w, h); if (smaa) { smaa.setSize(w, h); clean.setSize(w, h); } } return flat; },
    // still: Compare photos, which gets the grade and the smooth edges but no lens and no grain.
    render(still, t) {
      const u = last.material.uniforms; if (smaa) smaa.render(renderer, clean, flat);
      u.tex.value = (smaa ? clean : flat).texture; u.uSize.value.set(flat.width, flat.height); u.uLens.value.set(still ? 0 : FILM.vignette, still ? 0 : FILM.grain, Math.floor(t * 12) % 64, 0);
      renderer.setRenderTarget(null); last.render(renderer);
    },
    release() { flat.dispose(); if (smaa) { smaa.dispose(); clean.dispose(); } },
  };
}
