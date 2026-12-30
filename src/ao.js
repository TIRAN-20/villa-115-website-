// LEVEL 4: small things stand on the ground. The bake holds the large soft shadows; this adds only the fine ones it is too
// coarse for. Two parts: GTAO, worked out each frame from depth and normals, for corners and gaps, and contact shadows, drawn
// once from below, for things that touch a floor, table or shelf. Both dim sky and bounced light only, inside the materials,
// so sun, lamps, glass, the TV, mirrors and water are never darkened. Nothing here runs below LEVEL 4.
import * as THREE from 'three';
import * as motion from './motion.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const BOTH = 4; const FRONT = 3, STAND = 5; // render layers: one-sided things, two-sided things, things that stand on a surface
// far: the space under and behind furniture. near: seams, gaps, frames. reach in metres; the strengths are used in LIGHT below.
const FAR = { reach: 0.30, strength: 3.4 }, NEAR = { reach: 0.05, strength: 2.6 }, HALF = 0.5; // HALF: share of `far` where a lightmap already has it
const CONTACT = 1, RISE = 0.28; // strength, and how high above the surface something still leaves a shadow
const NONE = /^(sheer|frost|glass|screen|lampsh|rattan)$/; // never darkened

// Surfaces that things stand on: height, x0, x1, z0, z1, pixels per metre, materials that belong to the surface itself.
const TOPS = {
  floor: [0, -6.85, 6.1, -5.3, 3.35, 157, /^(border|conc|woodfl)$/], pit: [-0.83, 3.42, 5.84, -4.25, -1.45, 230, /^(conc|woodfl)$/],
  court: [-0.185, 0, 6.05, 0.2, 4.3, 150, /^(coping|pool)$/], porch: [-0.02, 6.25, 7.6, 0.6, 1.6, 200, /^$/], beds: [-0.12, 0.2, 6.4, -5.5, -4.85, 100, /^$/],
  counter: [0.955, 0, 0.6, -4.32, -2.25, 260, /^(speck|splash|gloss|black|grille)$/], shelf1: [1.545, 0, 0.34, -4.32, -2.25, 260, /^(oak|splash)$/], shelf2: [1.965, 0, 0.34, -4.32, -2.25, 260, /^(oak|splash)$/], shelf3: [2.36, 0, 0.34, -4.32, -2.25, 260, /^(oak|splash)$/],
  coffee: [-0.404, 4.58, 5.36, -3.25, -2.46, 260, /^walnut$/], nightA: [0.56, -4.32, -3.8, -1.54, -1.13, 260, /^walnut$/], nightB: [0.56, -6.24, -5.72, 2.84, 3.25, 260, /^walnut$/],
  deskA: [0.765, -6.29, -5.47, -5.23, -4.78, 260, /^(border|walnut)$/], deskB: [0.765, -5.79, -4.97, -0.98, -0.53, 260, /^(border|walnut)$/], sinkA: [0.8, -2.39, -1.41, -3.62, -3.1, 260, /^(speck|white)$/], sinkB: [0.8, -2.39, -1.41, 1.74, 2.25, 260, /^(speck|white)$/],
};
const USES = { hall: ['floor', 'pit', 'counter', 'shelf1', 'shelf2', 'shelf3', 'coffee'], corr: ['floor'], bedA: ['floor', 'nightA', 'deskA'], bedB: ['floor', 'nightB', 'deskB'], bA: ['floor', 'sinkA'], bB: ['floor', 'sinkB'], court: ['court'], ext: ['beds', 'porch'], front: ['porch'] }, MOST = 7;
const SURFACE = /^(wall|floor|ceil|skirt|tile[AB]|splash|stucco|plinth|grey|grass|soil|rug|dkrug|paving|gpaver|sheer|frost|blade|fern|vine|orange|roof|mat[TK]|art[AB])$/;

const shared = { uAo: { value: null }, uAoCam: { value: new THREE.Vector3(1e9, 0, 0) }, uAoView: { value: 0 }, uTouch: { value: null }, uAoOn: { value: new THREE.Vector4(FAR.strength, NEAR.strength, CONTACT, 0) } };
const zones = {}; for (const z in USES) zones[z] = { uTopY: { value: Array(MOST).fill(1e6) }, uTopM: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uTopB: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) } };
export const uniforms = zone => ({ ...shared, ...(zone ? zones[zone] : {}) });
const TOP = /^(floor|woodfl|paving|plinth|speck|oak|walnut|border|white|conc|tile[AB]|soil)$/; // what a contact shadow can fall on
export const defines = mat => ({ L4: '', ...(NONE.test(mat.name) && { PLAIN: '' }), ...(TOP.test(mat.name) && { STANDS: '' }), ...(/^(pool|coping)$/.test(mat.name) && { POOL: '' }) });

// ---------- shader ----------
export const PARS = /* glsl */`
#ifdef L4
uniform sampler2D uAo; uniform vec3 uAoCam; uniform float uAoView; uniform vec4 uAoOn;
// What the pass found at this pixel. It is matched by depth, so nothing leaks from a chair to the wall behind it.
// Reflections and other cameras see 1: the pass was made for this view only.
vec2 aoScreen(float z){
  if(distance(cameraPosition,uAoCam)>1e-3) return vec2(1.);
  vec2 n=vec2(textureSize(uAo,0)), p=gl_FragCoord.xy*uAoOn.w-.5; ivec2 i=ivec2(floor(p)); vec2 f=fract(p), s=vec2(0.); float w=0.;
  for(int k=0;k<4;k++){ ivec2 o=ivec2(k&1,k>>1); vec4 t=texelFetch(uAo,clamp(i+o,ivec2(0),ivec2(n)-1),0); vec2 b=mix(1.-f,f,vec2(o)); float q=(b.x*b.y+1e-3)*exp(-abs(t.z-z)/z*60.)+1e-6; s+=t.xy*q; w+=q; }
  return s/w;
}
// Light bounces between bright surfaces, so a white corner never goes as dark as a black one.
vec3 aoTint(float v, vec3 c){ vec3 a=2.0404*c-.3324, b=-4.7951*c+.6417, d=2.7552*c+.6903; return max(vec3(v),((v*a+b)*v+d)*v); }
#endif
`;
export const FRAG_PARS = PARS + /* glsl */`
#ifdef L4
uniform sampler2D uTouch; uniform float uTopY[${MOST}]; uniform vec4 uTopM[${MOST}], uTopB[${MOST}]; float gAo=1.;
float touchAt(vec3 P){ for(int i=0;i<${MOST};i++) if(abs(P.y-uTopY[i])<.013){ vec2 q=P.xz*uTopM[i].xy+uTopM[i].zw; if(all(greaterThan(q,uTopB[i].xy))&&all(lessThan(q,uTopB[i].zw))) return textureLod(uTouch,q,0.).r; } return 0.; }
#endif
`;
export const LIGHT = /* glsl */`#ifdef L4
{ vec2 a=aoScreen(vViewPosition.z); vec3 up=normalize((vec4(nonPerturbedNormal,0.)*viewMatrix).xyz);
#ifdef USE_LIGHTMAP
  a.x=mix(1.,a.x,${HALF.toFixed(2)});
#endif
  float t=pow(a.y,uAoOn.y);
#ifdef STANDS
  if(up.y>.9) t=min(t,1.-uAoOn.z*touchAt(vWP));
#endif
  float v=pow(a.x,uAoOn.x)*t; v=v+.2*(1.-v)*(1.-v); // even the deepest gap keeps some light: shadows, not ink
#ifdef PLAIN
  v=1.;
#endif
#ifdef POOL
  v=mix(v,1.,smoothstep(.02,-.02,vWP.y+.235));
#endif
  gAo=v; irradiance*=aoTint(v,diffuseColor.rgb*.6); }
#endif
`;
export const VIEW = '#ifdef L4\nif(uAoView>.5) gl_FragColor=vec4(vec3(gAo),1.);\n#endif\n';

// ---------- contact shadows ----------
// Look straight up from each surface at what stands on it, note how close it is, and soften that. Drawn once: furniture never moves.
function touch(renderer, w, phone) {
  const S = phone ? 1024 : 2048, T = S * 1.25, k = S / 2048, tiles = {}; let x = 0, y = 0, row = 0;
  for (const [n, t] of Object.entries(TOPS).sort((p, q) => (q[1][4] - q[1][3]) * q[1][5] - (p[1][4] - p[1][3]) * p[1][5])) { const W = Math.ceil((t[2] - t[1]) * t[5] * k) + 8, H = Math.ceil((t[4] - t[3]) * t[5] * k) + 8; if (x + W > S) { x = 0; y += row; row = 0; } if (y + H > T) throw new Error('contact shadows do not fit'); tiles[n] = [x, y, W, H]; x += W; row = Math.max(row, H); }
  const make = () => new THREE.WebGLRenderTarget(S, T, { format: THREE.RGFormat, type: THREE.HalfFloatType, depthBuffer: true }), a = make(), b = make(); a.scissorTest = b.scissorTest = true;
  const near = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: '#include <common>\nvarying float h; void main(){ vec4 p=vec4(position,1.); \n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\n p=modelViewMatrix*p; h=-p.z-.01; gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying float h; void main(){ float t=max(h,0.); gl_FragColor=vec4(1.-smoothstep(.004,.03,t),pow(max(1.-t/${RISE.toFixed(2)},0.),1.5),0.,1.); }` });
  const soft = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, s: { value: new THREE.Vector2() }, box: { value: new THREE.Vector4() } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: 'uniform sampler2D t; uniform vec2 d,s; uniform vec4 box; void main(){ vec2 c=vec2(0.),w=vec2(0.); for(int i=-24;i<=24;i++){ vec2 g=exp(-float(i*i)/(2.*s*s)); c+=texelFetch(t,ivec2(clamp(gl_FragCoord.xy+d*float(i),box.xy,box.zw)),0).rg*g; w+=g; } gl_FragColor=vec4(c/w,0.,1.); }' }));
  const things = w.root.children.filter(o => o.isMesh && !SURFACE.test(o.userData.mat)), sc = w.scene, was = { rt: renderer.getRenderTarget(), planes: renderer.clippingPlanes, bg: sc.background, auto: renderer.autoClear, shown: things.map(o => o.visible) }, color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.clippingPlanes = []; sc.background = null; renderer.setClearColor(0, 1); renderer.autoClear = false; things.forEach(o => { o.visible = true; });
  for (const [n, t] of Object.entries(TOPS)) {
    const [X, Y, W, H] = tiles[n], cam = new THREE.OrthographicCamera(t[1], t[2], t[4], t[3], 0, RISE + 0.01), u = soft.material.uniforms, ppm = t[5] * k; cam.matrixAutoUpdate = false;
    // The camera looks up (+y) with world x to the right and world z up in the picture.
    cam.left = 0; cam.right = t[2] - t[1]; cam.bottom = 0; cam.top = t[4] - t[3]; cam.updateProjectionMatrix(); cam.matrix.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)).setPosition(t[1], t[0] - 0.01, t[3]); cam.updateMatrixWorld(true); cam.layers.set(STAND);
    for (const o of things) if (t[6].test(o.userData.mat)) o.layers.disable(STAND); else o.layers.enable(STAND);
    for (const r of [a, b]) { r.viewport.set(X + 4, Y + 4, W - 8, H - 8); r.scissor.set(X, Y, W, H); renderer.setRenderTarget(r); renderer.clear(); }
    renderer.setRenderTarget(a); sc.overrideMaterial = near; renderer.render(sc, cam); near.wireframe = true; renderer.render(sc, cam); near.wireframe = false; sc.overrideMaterial = null; // legs are hollow tubes: their outline fills them in
    u.s.value.set(Math.max(0.011 * ppm, 0.8), Math.min(0.06 * ppm, 10)); u.box.value.set(X + .5, Y + .5, X + W - .5, Y + H - .5);
    a.viewport.set(0, 0, S, T); b.viewport.set(0, 0, S, T); u.t.value = a.texture; u.d.value.set(1, 0); renderer.setRenderTarget(b); soft.render(renderer); u.t.value = b.texture; u.d.value.set(0, 1); renderer.setRenderTarget(a); soft.render(renderer);
    for (const z in USES) { const i = USES[z].indexOf(n); if (i < 0) continue; const sx = (W - 8) / (t[2] - t[1]) / S, sz = (H - 8) / (t[4] - t[3]) / T; zones[z].uTopY.value[i] = t[0]; zones[z].uTopM.value[i].set(sx, sz, (X + 4) / S - t[1] * sx, (Y + 4) / T - t[3] * sz); zones[z].uTopB.value[i].set((X + 4) / S, (Y + 4) / T, (X + W - 4) / S, (Y + H - 4) / T); }
  }
  // Keep one number: dark right where things touch, fading out softly around it.
  const out = new THREE.WebGLRenderTarget(S, T, { format: THREE.RedFormat, depthBuffer: false }), join = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: a.texture } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; void main(){ vec2 c=texelFetch(t,ivec2(gl_FragCoord.xy),0).rg; gl_FragColor=vec4(1.-(1.-smoothstep(0.,.75,c.r))*(1.-.9*smoothstep(0.,.7,c.g)),0.,0.,1.); }' }));
  renderer.setRenderTarget(out); join.render(renderer); shared.uTouch.value = out.texture;
  renderer.setRenderTarget(was.rt); renderer.clippingPlanes = was.planes; sc.background = was.bg; renderer.autoClear = was.auto; renderer.setClearColor(color, alpha); things.forEach((o, i) => { o.visible = was.shown[i]; });
  for (const q of [soft, join]) { q.material.dispose(); q.dispose(); } near.dispose(); a.dispose(); b.dispose(); return out;
}

// ---------- GTAO ----------
const VERT = 'void main(){ gl_Position=vec4(position.xy,0.,1.); }';
const VIEWPOS = /* glsl */`uniform sampler2D tDepth, tNormal; uniform mat4 uInv; uniform vec2 uSize;
  float zAt(ivec2 p){ return texelFetch(tDepth,p,0).r; }
  vec3 posAt(ivec2 p){ vec4 q=uInv*vec4((vec2(p)+.5)/uSize*2.-1.,zAt(p)*2.-1.,1.); return q.xyz/q.w; }
  vec3 normalAt(ivec2 p){ return normalize(texelFetch(tNormal,p,0).xyz*2.-1.); }`;
export function createAO(renderer, world, phone) {
  const out = touch(renderer, world, phone), size = new THREE.Vector2(), LIMIT = phone ? 3.2e5 : 1e6; let W = 0, H = 0, depth, normals, one, two;
  const gtao = new FullScreenQuad(new THREE.ShaderMaterial({
    name: 'GTAO', depthTest: false, depthWrite: false, defines: { SLICES: 2, FARS: phone ? 3 : 5, NEARS: phone ? 3 : 4 },
    uniforms: { tDepth: { value: null }, tNormal: { value: null }, uInv: { value: new THREE.Matrix4() }, uSize: { value: size }, uPix: { value: 1 }, uFlat: { value: 0 } }, vertexShader: VERT,
    fragmentShader: /* glsl */`${VIEWPOS} uniform float uPix;
      #define PI 3.14159265
      // Ground truth ambient occlusion (Jimenez 2016): in a few planes through the view ray, find how far the horizon rises on
      // each side and integrate the open sky between, weighted by the surface normal.
      float acosf(float x){ float a=abs(x), r=(-.156583*a+1.570796)*sqrt(max(1.-a,0.)); return x>=0.?r:PI-r; }
      void side(ivec2 at, vec2 d, vec3 P, vec3 V, float reach, inout float c0, float low){
        ivec2 q=ivec2(floor(vec2(at)+.5+d)); if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,ivec2(uSize)))) return;
        vec3 e=posAt(q)-P; float l=length(e); if(l<1e-5) return; float w=clamp((1.-l/reach)*2.5,0.,1.); c0=max(c0,mix(low,dot(e/l,V),w)); }
      float open(ivec2 at, vec3 P, vec3 N, vec3 V, float reach, float n1, float n2, int steps){
        float px=min(reach*uPix/-P.z,uSize.y*.16), sum=0.; if(px<1.5) return 1.; reach=min(reach,px*-P.z/uPix);
        for(int i=0;i<SLICES;i++){
          float phi=(float(i)+n1)*PI/float(SLICES); vec3 D=vec3(cos(phi),sin(phi),0.), O=D-V*dot(D,V), A=normalize(cross(O,V)), Q=N-A*dot(N,A);
          float len=length(Q), cn=clamp(dot(Q,V)/max(len,1e-4),0.,1.), n=sign(dot(O,Q))*acosf(cn), l0=cos(n+PI*.5), l1=cos(n-PI*.5), c0=l0, c1=l1;
          for(int s=0;s<steps;s++){ float t=(float(s)+n2)/float(steps); vec2 d=D.xy*max(t*t*px,float(s)+1.2); side(at,d,P,V,reach,c0,l0); side(at,-d,P,V,reach,c1,l1); }
          float h0=-acosf(clamp(c1,-1.,1.)), h1=acosf(clamp(c0,-1.,1.));
          sum+=len*((cn+2.*h0*sin(n)-cos(2.*h0-n))+(cn+2.*h1*sin(n)-cos(2.*h1-n)))*.25;
        }
        float v=clamp(sum/float(SLICES),0.,1.); return px<4.?mix(1.,v,(px-1.5)/2.5):v; }
      void main(){ ivec2 at=ivec2(gl_FragCoord.xy); if(zAt(at)>=1.){ gl_FragColor=vec4(1.,1.,1e4,1.); return; }
        vec3 P=posAt(at), N=normalAt(at), V=normalize(-P); P+=N*(.0006*-P.z); 
        float n1=float((((at.x+at.y)&3)<<2)+(at.x&3))/16.+.03125, n2=float((at.y-at.x)&3)*.25+.125;
        // A flat wall must come out exactly clean: the last few percent are rounding, not shadow.
        vec2 v=vec2(open(at,P,N,V,${FAR.reach.toFixed(2)},n1,n2,FARS),open(at,P,N,V,${NEAR.reach.toFixed(2)},n1,n2,NEARS)); gl_FragColor=vec4(min(v/.965,1.),-P.z,1.); }`,
  }));
  const blur = new FullScreenQuad(new THREE.ShaderMaterial({ // the noise repeats every 4 pixels; this averages exactly 4, only along the same surface
    name: 'GTAO blur', depthTest: false, depthWrite: false, uniforms: { tAo: { value: null }, uDir: { value: new THREE.Vector2() }, tDepth: gtao.material.uniforms.tDepth, tNormal: gtao.material.uniforms.tNormal, uInv: gtao.material.uniforms.uInv, uSize: gtao.material.uniforms.uSize }, vertexShader: VERT,
    fragmentShader: /* glsl */`${VIEWPOS} uniform sampler2D tAo; uniform vec2 uDir;
      void main(){ ivec2 at=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(tAo,at,0); if(c.z>1e3){ gl_FragColor=c; return; } vec3 P=posAt(at), N=normalAt(at); vec2 s=c.xy; float w=1.;
        // Last step (uDir 0): a crack or edge thinner than a pixel would flicker as dark dots, so it is evened out with what is around it.
        if(uDir==vec2(0.)){ float held=0.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) if(i!=0||j!=0){ ivec2 q=clamp(at+ivec2(i,j),ivec2(0),ivec2(uSize)-1); vec3 e=posAt(q)-P; s+=texelFetch(tAo,q,0).xy; w+=1.; held+=exp(-abs(dot(e,N))/(.0025*c.z+.001))*pow(max(dot(N,normalAt(q)),0.),8.); }
          gl_FragColor=vec4(mix(s/w,c.xy,smoothstep(2.2,4.,held)),c.z,1.); return; }
        for(int i=-2;i<=2;i++) if(i!=0){ ivec2 q=clamp(at+ivec2(uDir)*i,ivec2(0),ivec2(uSize)-1); vec3 e=posAt(q)-P; float k=(abs(i)==2?.5:1.)*exp(-abs(dot(e,N))/(.0025*c.z+.001))*pow(max(dot(N,normalAt(q)),0.),8.); s+=texelFetch(tAo,q,0).xy*k; w+=k; }
        gl_FragColor=vec4(s/w,c.z,1.); }`,
  }));
  const face = new THREE.MeshNormalMaterial(), both = motion.swayPlain(new THREE.MeshNormalMaterial({ side: THREE.DoubleSide })), eye = new THREE.PerspectiveCamera(); eye.matrixAutoUpdate = false;
  for (const o of world.root.children) o.traverse(c => { if (c.isMesh && !/^(sheer|frost|blade|vine|orange|roof)$/.test(c.userData.mat)) c.layers.enable(c.material.side === THREE.DoubleSide ? BOTH : FRONT); });
  // Ferns stay out: their leaflets are finer than a pixel and shaded with a softer normal, so they would only turn black.
  if (!phone) world.greenery.root.traverse(o => { if (o.isInstancedMesh && !o.layers.isEnabled(1) && !/tuft|fern|pebble|vine|Far|horizon|core|spray|clump|palm/.test(o.name) && !/Far|Near|west|east/.test(o.name)) o.layers.enable(BOTH); });
  function resize() {
    renderer.getDrawingBufferSize(size); const k = Math.min(1, Math.sqrt(LIMIT / (size.x * size.y))), full = size.x; size.set(Math.max(2, Math.round(size.x * k)), Math.max(2, Math.round(size.y * k))); shared.uAoOn.value.w = size.x / full;
    if (W === size.x && H === size.y) return; W = size.x; H = size.y; free();
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    depth = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); normals = new THREE.WebGLRenderTarget(W, H, { ...opt, depthBuffer: true, depthTexture: depth }); one = new THREE.WebGLRenderTarget(W, H, opt); two = new THREE.WebGLRenderTarget(W, H, opt);
  }
  function free() { if (!normals) return; depth.dispose(); normals.dispose(); one.dispose(); two.dispose(); normals = null; }
  return {
    out, set view(v) { shared.uAoView.value = v ? 1 : 0; }, get target() { return two; }, get normals() { return normals; }, strength: shared.uAoOn.value,
    render(camera) {
      resize(); const sc = world.scene, was = { rt: renderer.getRenderTarget(), bg: sc.background, auto: renderer.autoClear }, u = gtao.material.uniforms;
      camera.updateMatrixWorld(); eye.matrix.copy(camera.matrixWorld); eye.matrixWorld.copy(camera.matrixWorld); eye.matrixWorldInverse.copy(camera.matrixWorldInverse); eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye.matrixWorldAutoUpdate = false;
      sc.background = null; renderer.autoClear = false; renderer.setRenderTarget(normals); renderer.clear(); sc.overrideMaterial = face; eye.layers.set(FRONT); renderer.render(sc, eye); sc.overrideMaterial = both; eye.layers.set(BOTH); renderer.render(sc, eye); sc.overrideMaterial = null;
      u.tDepth.value = depth; u.tNormal.value = normals.texture; u.uInv.value.copy(camera.projectionMatrixInverse); u.uPix.value = camera.projectionMatrix.elements[5] * H * 0.5;
      renderer.setRenderTarget(one); gtao.render(renderer); const b = blur.material.uniforms;
      for (const d of phone ? [1] : [1, 2]) { b.tAo.value = one.texture; b.uDir.value.set(d, 0); renderer.setRenderTarget(two); blur.render(renderer); b.tAo.value = two.texture; b.uDir.value.set(0, d); renderer.setRenderTarget(one); blur.render(renderer); }
      b.tAo.value = one.texture; b.uDir.value.set(0, 0); renderer.setRenderTarget(two); blur.render(renderer);
      renderer.setRenderTarget(was.rt); sc.background = was.bg; renderer.autoClear = was.auto; shared.uAo.value = two.texture; shared.uAoCam.value.setFromMatrixPosition(camera.matrixWorld);
    },
    release() { free(); W = H = 0; },
  };
}
