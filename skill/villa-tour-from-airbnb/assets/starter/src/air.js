// Light you can see in the air, very gently. Where the sun really comes through a window, its path shows as a soft
// ray. Daylight glows a little around the big windows and the sheer curtains, and a thin haze sets the far trees back.
// Drawn at half size after the room, then smoothed. Off on phones that get slow.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { rng } from './rng.js';
import * as sun from './sun.js';
import { ROOMS, MAIN, WINDOWS, bounds, kind } from './villa.js';
import { LOOK } from './look.js';

export const AIR = { ray: 0.075, glow: 0.012, haze: 0.0075, hazeFrom: 7, hazeMost: 0.34, ...LOOK.air }; // strength of sun rays, of the glow round windows, of the haze outside
// The rooms light is seen in: [x0, y0, z0, x1, y1, z1] and their three largest windows: middle, direction into the room, square metres.
const ROOM = {};
for (const r of ROOMS) if (kind(r.id) === 'room' && WINDOWS[r.id].length) {
  const w = {}; for (const p of WINDOWS[r.id]) if (!p.frosted) { const k = p.dir.join() + (p.dir[0] ? p.at[0].toFixed(1) : p.at[2].toFixed(1)) + Math.round((p.dir[0] ? p.at[2] : p.at[0]) / 2.5), q = w[k] = w[k] || { at: [0, 0, 0], dir: p.dir, size: 0 }; q.at = q.at.map((v, i) => (v * q.size + p.at[i] * p.size) / (q.size + p.size)); q.size += p.size; }
  const b = bounds(r), win = Object.values(w).sort((p, q) => q.size - p.size).slice(0, 3).map(q => [...q.at, ...q.dir, q.size]); if (win.length) ROOM[r.id] = { box: [b[0], r.y - 1, b[2], b[1], r.y + r.h, b[3]], win };
}
const FIRST = ROOM[MAIN] ? MAIN : Object.keys(ROOM)[0];

// Noise without clumps (void and cluster), so steps along a ray turn into fine even grain that the smoothing removes completely.
function blueNoise(n) {
  const N = n * n, r = rng(6116), e = new Float32Array(N), out = new Uint8Array(N), used = new Uint8Array(N), K = []; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) K.push([x, y, Math.exp(-(x * x + y * y) / 4.5)]);
  for (let i = 0; i < N; i++) e[i] = r() * 1e-3;
  for (let k = 0; k < N; k++) { let b = 0, m = 1e9; for (let i = 0; i < N; i++) if (!used[i] && e[i] < m) { m = e[i]; b = i; } used[b] = 1; out[b] = k * 256 / N; const x = b % n, y = b / n | 0; for (const [dx, dy, w] of K) e[(y + dy + n) % n * n + (x + dx + n) % n] += w; }
  const t = new THREE.DataTexture(out, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (name, uniforms, defines, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ name, uniforms, defines, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false }));

export function createAir(renderer, phone) {
  const inv = { value: new THREE.Matrix4() }, eye = { value: new THREE.Vector3() }, size = new THREE.Vector2(), v3 = () => new THREE.Vector3(), rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const a = rt(), b = rt(), lit = sun.uniforms(MAIN), planes = { value: new THREE.Vector2() };
  const march = quad('Air', { tDepth: { value: null }, tNoise: { value: blueNoise(phone ? 32 : 64) }, uInv: inv, uEye: eye, uB0: { value: v3() }, uB1: { value: v3() }, uWinP: { value: [v3(), v3(), v3()] }, uWinN: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uRay: { value: v3() }, uSky: { value: v3() }, uLook: { value: v3() }, ...lit }, { SUNNY: '', LITE: '', STEPS: phone ? 16 : 28 }, /* glsl */`
    uniform sampler2D tDepth,tNoise; uniform mat4 uInv; uniform vec3 uEye,uB0,uB1,uWinP[3],uRay,uSky,uLook; uniform vec4 uWinN[3]; varying vec2 vUv;
    ${sun.PARS}
    float ray(vec3 P){ // does the sun reach this bit of air? one look at the finest shadow map that covers it
      for(int i=0;i<3;i++){ vec3 q=(uShadeM[i]*vec4(P,1.)).xyz; vec2 a=abs(q.xy-.5); if(max(a.x,a.y)<.49||i==2){ float s=texture(uShade,vec3((q.xy+vec2(float(i==1),float(i==2)))*.5,q.z)); return s<=0.?0.:s*(1.-.85*textureLod(uLeaf,(uLeafM*vec4(P,1.)).xy,1.5).r); } } return 0.; }
    void main(){
      vec4 h=uInv*vec4(vUv*2.-1.,textureLod(tDepth,vUv,0.).r*2.-1.,1.); vec3 W=h.xyz/h.w-uEye; float far=length(W); vec3 d=W/far, i=1./(d+vec3(equal(d,vec3(0.)))*1e-6);
      vec3 t0=(uB0-uEye)*i, t1=(uB1-uEye)*i, lo=min(t0,t1), hi=max(t0,t1); float s=max(max(lo.x,lo.y),max(lo.z,0.)), e=min(min(hi.x,hi.y),min(hi.z,far)); vec3 c=vec3(0.);
      if(e>s){ float w=(e-s)/float(STEPS), off=texelFetch(tNoise,ivec2(gl_FragCoord.xy)%textureSize(tNoise,0),0).r, sum=0., sky=0.;
        for(int k=0;k<STEPS;k++){ float D=s+w*(float(k)+off), open=smoothstep(.2,2.6,D); vec3 P=uEye+d*D; sum+=ray(P)*open; // clear air close to the eye, or the whole picture goes pale
          for(int n=0;n<3;n++){ vec3 q=P-uWinP[n]; float r2=dot(q,q); float near=uWinN[n].w/(uWinN[n].w+5.*r2+1e-4); sky+=near*near*near*max(dot(q,uWinN[n].xyz)/sqrt(r2+.01)*.8+.2,0.)*open; } }
        float mu=dot(d,uSunDir), phase=.6+.9*pow(max(mu*.5+.5,0.),3.); c=uRay*sum*w*phase+uSky*sky*w; }
      gl_FragColor=vec4(c,dot(W,uLook)); }`);
  const blur = quad('Air smooth', { tex: { value: null }, uDir: { value: new THREE.Vector2() } }, {}, /* glsl */`uniform sampler2D tex; uniform vec2 uDir; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tex,vUv); vec3 s=c.rgb; float k=1.; for(int i=1;i<=5;i++) for(int j=-1;j<=1;j+=2){ vec4 q=texture2D(tex,vUv+uDir*float(i*j)); float w=exp(-float(i*i)*.09)*exp(-abs(q.a-c.a)/(.03*c.a+.02)); s+=q.rgb*w; k+=w; } gl_FragColor=vec4(s/k,c.a); }`);
  let room = '';
  return {
    slow: false,
    // For the last pass: the air at half size with the distance it was measured at.
    uniforms: { tAir: { value: a.texture }, tDepth: { value: null }, uNear: planes, uHazeC: { value: v3() }, uHaze: { value: new THREE.Vector3(AIR.haze, AIR.hazeFrom, AIR.hazeMost) }, uAirInv: inv, uAirEye: eye },
    render(depth, camera, zone, gains) {
      const name = ROOM[zone] ? zone : FIRST, m = march.material.uniforms, R = ROOM[name] || { box: [0, -99, 0, 1, -98, 1], win: [] }; renderer.getDrawingBufferSize(size); const k = phone ? 3 : 2, w = Math.ceil(size.x / k), h = Math.ceil(size.y / k); if (a.width !== w || a.height !== h) { a.setSize(w, h); b.setSize(w, h); }
      if (room !== name) { room = name; m.uB0.value.fromArray(R.box); m.uB1.value.fromArray(R.box, 3); for (let i = 0; i < 3; i++) { const q = R.win[i] || [0, 0, 0, 0, 0, 0, 0]; m.uWinP.value[i].fromArray(q); m.uWinN.value[i].fromArray(q, 3); } }
      inv.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert(); eye.value.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(m.uLook.value); planes.value.set(camera.near, camera.far);
      const sky = gains('sky') * 0.42; m.uRay.value.copy(lit.uSunC.value).multiplyScalar(gains(name || MAIN) * AIR.ray / Math.PI); m.uSky.value.set(0.93, 0.98, 1.05).multiplyScalar(gains(name || MAIN) * AIR.glow); this.uniforms.uHazeC.value.set(0.80, 0.88, 0.97).multiplyScalar(sky); this.uniforms.tDepth.value = m.tDepth.value = depth;
      renderer.setRenderTarget(a); march.render(renderer);
      for (let i = 0; i < 2; i++) { const u = blur.material.uniforms, s = i ? 2 : 1; u.tex.value = a.texture; u.uDir.value.set(s / w, 0); renderer.setRenderTarget(b); blur.render(renderer); u.tex.value = b.texture; u.uDir.value.set(0, s / h); renderer.setRenderTarget(a); blur.render(renderer); }
    },
  };
}
// The last pass reads the half-size air from the neighbours that lie at the same distance, so it never leaks over an edge.
export const PARS = /* glsl */`uniform sampler2D tAir,tDepth; uniform vec2 uNear; uniform vec3 uHazeC,uHaze,uAirEye; uniform mat4 uAirInv;
vec3 withAir(vec3 c, vec2 uv){
  float z=textureLod(tDepth,uv,0.).r, lin=2.*uNear.x*uNear.y/(uNear.y+uNear.x-(z*2.-1.)*(uNear.y-uNear.x)); vec2 n=vec2(textureSize(tAir,0)), p=uv*n-.5, f=fract(p); ivec2 b=ivec2(floor(p)), top=ivec2(n)-1; vec3 s=vec3(0.); float k=0.;
  for(int i=0;i<4;i++){ ivec2 o=ivec2(i&1,i>>1); vec4 q=texelFetch(tAir,clamp(b+o,ivec2(0),top),0); vec2 g=mix(1.-f,f,vec2(o)); float w=(g.x*g.y+.002)*exp(-abs(q.a-lin)/(.04*lin+.02)); s+=q.rgb*w; k+=w; }
  if(z<1.){ vec4 h=uAirInv*vec4(uv*2.-1.,z*2.-1.,1.); vec3 W=h.xyz/h.w; float d=distance(W,uAirEye); c=mix(c,uHazeC,min(1.-exp(-max(d-uHaze.y,0.)*uHaze.x*(1.+1.2*exp(-max(W.y+1.,0.)*.5))),uHaze.z)); }
  return c+(k>1e-6?s/k:vec3(0.)); }
`;
