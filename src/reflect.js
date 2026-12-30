// LEVEL 5: reflections. The room is drawn a second time from below the floor, and the floor shader reads that picture, softer
// the further away the reflected thing is, like satin tile. The pool gets calmer, clearer water. Glass, island, TV and hob get
// their true shine. Each picture is redrawn only when the visitor moves, and never with another mirror in it.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import * as sun from './sun.js';

const SATIN = { strength: 2.2, spread: 0.45, streak: 2.2 }; // how strong, how blurred, how much longer than wide the blur is
const POLISH = { micro: 0.5, gloss: 0.7, screen: 0.8, speck: 0.75 }; // roughness of the island, hob, TV and counter against LEVEL 4
export const WATER_Y = -0.235, DEEP = [0.0012, 0.0118, 0.0123];

const shared = { uMir: { value: null }, uMirZ: { value: null }, uMirM: { value: new THREE.Matrix4() }, uMirI: { value: new THREE.Matrix4() }, uMirCam: { value: new THREE.Vector3(1e9, 0, 0) }, uMirS: { value: new THREE.Vector4(SATIN.strength, SATIN.spread, SATIN.streak, 1) } };
export const uniforms = () => ({ ...shared, uPaneA: { value: new THREE.Vector3() }, uPaneB: { value: new THREE.Vector3() }, uPaneG: { value: 1 } });
export const defines = mat => mat.userData.kind === 'gl' ? { L5: '', PANE: '' } : { L5: '', ...(mat.name === 'floor' && { MIRROR: '' }), ...(POLISH[mat.name] && { POLISH: POLISH[mat.name].toFixed(2) }) };

// ---------- shader ----------
export const PARS = /* glsl */`
#ifdef MIRROR
uniform sampler2D uMir, uMirZ; uniform mat4 uMirM, uMirI; uniform vec3 uMirCam; uniform vec4 uMirS;
vec4 floorMirror(vec3 P, vec3 n, float rough){
  if(distance(cameraPosition,uMirCam)>1e-3||abs(P.y)>.02) return vec4(0.);
  vec4 c=uMirM*vec4(P,1.); vec2 uv=c.xy/c.w+n.xz*.012, px=1./vec2(textureSize(uMir,0)); float far=distance(P,uMirCam), hit=0., sum=0.;
  // How far away is the thing reflected here? Close things win, so a chair leg stays sharp where it meets the floor.
  for(int i=0;i<5;i++){ vec2 q=uv+vec2(float(i==1)-float(i==2),float(i==3)-float(i==4))*vec2(.006,.012); vec4 h=uMirI*vec4(q,textureLod(uMirZ,q,0.).r,1.); float d=min(distance(h.xyz/h.w,P),8.), w=1./(d+.15); hit+=d*w; sum+=w; }
  hit/=sum;
  float r=max(hit/(far+hit)*uMirS.y*rough,px.y); vec2 e=vec2(r*px.x/px.y,r*uMirS.z); float lod=max(log2(r/px.y*.75),0.); vec3 s=vec3(0.); float k=0.;
  for(int i=0;i<12;i++){ float a=float(i)*2.39996, t=sqrt((float(i)+.5)/12.), w=1.-.6*t; s+=min(textureLod(uMir,uv+vec2(cos(a),sin(a))*t*e,lod).rgb,vec3(12.))*w; k+=w; }
  return vec4(s/k,1.);
}
#endif
#ifdef PANE
uniform vec3 uPaneA, uPaneB; uniform float uPaneG;
#endif
float gCaustic=1., gLine=0.;
`;
// The probe's guess is replaced by the real picture. The roughness map and the grout still decide how much of it shows.
export const LIGHT = /* glsl */`
#ifdef MIRROR
{ vec4 q=floorMirror(vWP,(vec4(geometryNormal,0.)*viewMatrix).xyz,material.roughness); if(q.a>0.) radiance=mix(radiance,q.rgb*uMirS.x*(1.-smoothstep(.45,.85,material.roughness)*.7),q.a); }
#endif
`;
export const GLOSS = /* glsl */`
#ifdef POLISH
roughnessFactor*=POLISH;
#endif
#ifdef L5
roughnessFactor=mix(roughnessFactor,.07,gLine);
#endif
`;
// Real panes reflect on both faces. Their cut edges are green, and so is a thick look through them.
export const SPECULAR = '\n#ifdef PANE\nmaterial.specularColor*=2.2; material.specularColorBlended*=2.2;\n#endif\n#ifdef MIRROR\nmaterial.specularColor*=2.1; material.specularColorBlended*=2.1;\n#endif\n#ifdef POLISH\nmaterial.specularColor*=1.9; material.specularColorBlended*=1.9;\n#endif\n';
export const EDGE = /* glsl */`
#ifdef PANE
{ vec3 d=uPaneB-abs(vWP-uPaneA); float e=min(d.x+d.z,d.y); outgoingLight+=uPaneG*(vec3(.05,.16,.11)*exp(-e/.012)+vec3(.0004,.0012,.0009)); }
#endif
`;
// Pool: light bent by the ripples draws a moving net on the mosaic, deep water turns teal, and the tiles stay wet just above the surface.
export const POOL = /* glsl */`
#ifdef L5
{ float h=vWP.y-(${WATER_Y}); vec2 p=vWP.xz*1.9+vWP.y*vec2(.9,1.3); float net=.75*caustic(p)+.6*caustic(p.yx*1.31+3.7), dp=max(-h,0.);
  gCaustic=1.+under*(3.2*net*smoothstep(0.,.12,dp)-.35); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.024,.150,.158),diffuseColor.rgb*vec3(.85,1.08,1.08),exp(-.42*dp))*exp(-vec3(.5,.06,.05)*dp)*(1.+1.1*net),under);
  float lap=.018+.007*sin(vWP.x*9.+vWP.z*7.+uTime*.8)+.005*sin(vWP.x*23.-vWP.z*19.-uTime*1.1); gLine=(1.-under)*(1.-smoothstep(lap,lap+.012,h)); diffuseColor.rgb*=1.-.5*gLine; }
#endif
`;

const WATER = /* glsl */`
uniform sampler2D tDiffuse; uniform float uTime, uSunG; uniform vec3 uDeep; varying vec4 vUv; varying vec3 vP;
#include <common>
${sun.PARS}
vec2 slope(vec2 p, float near){ vec2 s=vec2(0.); float a=.0038,f=1.9; vec2 d=vec2(.8,.6);
  for(int i=0;i<8;i++){ float ph=dot(p,d)*f+uTime*(.5+float(i)*.2)+sin(dot(p,d.yx)*f*.37+float(i)); s+=d*cos(ph)*a*(i>4?near:1.); d=mat2(.38,.925,-.925,.38)*d; f*=1.58; a*=.86; } return s; }
void main(){
  vec3 E=cameraPosition-vP, V=normalize(E); float far=length(E), near=(1.-smoothstep(1.5,6.,far)); vec2 s=slope(vP.xz,near); vec3 N=normalize(vec3(-s.x,1.,-s.y));
  float F=.02+.98*pow(1.-clamp(dot(V,N),0.,1.),5.);
  // Ripples move the picture sideways a little and up and down more, the way it stretches on real water.
  vec3 R=normalize(vec3(V.z,0.,-V.x)), W=normalize(vec3(V.x,0.,V.z)); vec2 uv=vUv.xy/vUv.w+vec2(dot(s,R.xz)*.6,dot(s,W.xz)*1.5)*mix(1.,.55,smoothstep(1.,5.,far))*vec2(1.,clamp(V.y*5.,.12,1.));
  vec3 c=min(texture2D(tDiffuse,uv).rgb,vec3(14.))*F+uDeep*uSunG*(1.-F)*(.35+.65*(1.-smoothstep(.25,.9,V.y))); // the water's own colour, stronger where the look through it is long
#ifdef L3
  vec2 g=slope(vP.xz*3.1+5.,near)*3.; vec3 M=normalize(vec3(-s.x-g.x,1.,-s.y-g.y)); float spark=pow(max(dot(reflect(-V,M),uSunDir),0.),1400.);
  if(spark>1e-3) c+=min(uSunC*uSunG*spark*sunAt(vP,vec3(0.,1.,0.))*2.,vec3(20.));
#endif
  gl_FragColor=vec4(c,F);
}`;

// ---------- drawing ----------
export function createReflections(renderer, world, phone) {
  const size = new THREE.Vector2(), sharp = [], floors = world.root.children.filter(o => o.isMesh && o.userData.mat === 'floor'), frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), box = new THREE.Box3();
  for (const o of floors) o.geometry.computeBoundingBox();
  const mirror = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: 64, textureHeight: 64, multisample: 0, clipBias: 0 }), rt = mirror.getRenderTarget(); let depth = null, last = '';
  rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; mirror.rotation.x = -Math.PI / 2; mirror.position.set(2, 0, -1.5); mirror.updateMatrixWorld();
  const water = world.water, plain = water.material.fragmentShader, draw = water.onBeforeRender; let on = false, wet = '';
  Object.assign(water.material.uniforms, sun.uniforms(), { uSunG: sun.uniforms('court').uSunG, uDeep: { value: new THREE.Vector3(...DEEP) } });
  // What the picture depends on. Nothing new to see: keep the old one.
  const key = cam => { const e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements; let s = (world.stamp || 0) + '|' + (world.door ? world.door.rotation.y.toFixed(3) : ''); for (let i = 0; i < 16; i++) s += ',' + e[i].toFixed(5); for (const i of [0, 5, 8, 9]) s += ',' + p[i].toFixed(4); return s; };
  water.onBeforeRender = function (r, scene, cam) { if (on) { const k = key(cam); if (k === wet) return; wet = k; } draw.call(this, r, scene, cam); };
  for (const m of world.mirrors) { const t = m.getRenderTarget(); sharp.push([t, t.width, t.height]); }
  function hide(list, fn) { const v = list.map(o => o.visible); list.forEach(o => { o.visible = false; }); fn(); list.forEach((o, i) => { o.visible = v[i]; }); }
  return {
    get floor() { return rt; }, uniforms: shared,
    set(want) {
      if (want === on) return; on = want; wet = last = ''; const m = water.material; m.fragmentShader = on ? WATER : plain; if (on) m.defines = { L3: '', ...(phone && { LITE: '' }) }; else m.defines = {}; m.needsUpdate = true;
      water.getRenderTarget().setSize(on && phone ? 640 : 1024, on && phone ? 640 : 1024); for (const [t, w, h] of sharp) t.setSize(on && !phone ? 1024 : w, on && !phone ? 1280 : h);
      water.reach = on && !phone; if (!on) { rt.dispose(); if (depth) { depth.dispose(); depth = null; } shared.uMirCam.value.set(1e9, 0, 0); }
    },
    // Draws the floor picture if any floor is in view. Runs before the main picture.
    render(camera, zone) {
      const cam = water.getReflectionCamera(camera); if (water.reach) cam.layers.enable(1); else cam.layers.disable(1);
      camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const seen = camera.position.y > 0.05 && !/^(front|ext|bA|bB)$/.test(zone) && floors.some(o => o.visible && frustum.intersectsBox(box.copy(o.geometry.boundingBox))); if (!seen) { shared.uMirCam.value.set(1e9, 0, 0); return; }
      renderer.getDrawingBufferSize(size); const k = Math.min(phone ? 0.34 : 0.5, (phone ? 420 : 1000) / size.x), W = Math.max(8, Math.round(size.x * k)), H = Math.max(8, Math.round(size.y * k)); const s = key(camera) + zone + W + 'x' + H; if (s === last) return; last = s;
      if (!depth || depth.image.width !== W || depth.image.height !== H) { rt.dispose(); if (depth) depth.dispose(); depth = rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); rt.setSize(W, H); }
      const c = mirror.getReflectionCamera(camera); c.layers.set(0); mirror.forceUpdate = false; shared.uMir.value = shared.uMirZ.value = null; // a picture cannot be read while it is being drawn
      hide([water, world.panes, ...world.mirrors], () => mirror.onBeforeRender(renderer, world.scene, camera));
      const bias = m4.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); shared.uMirM.value.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); shared.uMirI.value.copy(shared.uMirM.value).invert();
      shared.uMir.value = rt.texture; shared.uMirZ.value = depth; shared.uMirCam.value.setFromMatrixPosition(camera.matrixWorld);
    },
  };
}
