import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import * as air from './air.js';
import * as film from './film.js';

// Filmic shoulder on luminance-weighted channels: keeps mid-tone colour, rolls highlights off gently.
export function installToneMapping(renderer) {
  renderer.toneMapping = THREE.CustomToneMapping;
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  color*=toneMappingExposure; vec3 c=color*(1.+color*.12)/(1.+color*.86)*1.08; float l=max(max(color.r,color.g),color.b);
  float m=l*(1.+l*.12)/(1.+l*.86)*1.08; vec3 h=color/max(l,1e-4)*m; c=clamp(mix(c,h,.45),0.,1.); vec3 d=pow(c,vec3(.4545)); return pow(mix(d,d*d*(3.-2.*d),.35),vec3(2.2)); }`);
}
// The same curve in JS, and its inverse: the scene colour that comes out of tone mapping as `color`.
// Needed for things that were drawn without tone mapping (toneMapped: false, the background).
function curve(rgb) {
  const f = x => x * (1 + x * 0.12) / (1 + x * 0.86) * 1.08, l = Math.max(...rgb), m = f(l);
  return rgb.map(x => { const c = Math.min(1, Math.max(0, f(x) + (x / Math.max(l, 1e-4) * m - f(x)) * 0.45)), d = c ** 0.4545; return (d + (d * d * (3 - 2 * d) - d) * 0.35) ** 2.2; });
}
export function untone(color) {
  const want = color.toArray(); let x = want.slice();
  for (let i = 0; i < 60; i++) { const y = curve(x); x = x.map((v, k) => v * (want[k] + 1e-6) / (y[k] + 1e-6)); }
  return color.fromArray(x);
}

// The scene is drawn in linear HDR (half float, 4x MSAA), then tone mapped once on its way to the screen.
// Later levels add their passes between those two steps.
export function createPost(renderer) {
  const gl = renderer.getContext(), supported = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const size = new THREE.Vector2(); let target = null;
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    name: 'Output', defines: {}, uniforms: { tScene: { value: null }, uRaw: { value: 0 } }, depthTest: false, depthWrite: false, dithering: true,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */`uniform sampler2D tScene; uniform float uRaw; varying vec2 vUv;
      #include <common>
      #include <dithering_pars_fragment>
      #ifdef AIR
      ${air.PARS}
      #endif
      #ifdef FILM
      ${film.PARS}
      #endif
      void main(){ gl_FragColor=vec4(texture2D(tScene,vUv).rgb,1.); if(uRaw>.5) return;
        #ifdef AIR
        gl_FragColor.rgb=withAir(gl_FragColor.rgb,vUv);
        #endif
        #ifdef FILM
        gl_FragColor.rgb=filmTone(gl_FragColor.rgb); return;
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <dithering_fragment>
      }`,
  }));
  const flag = (name, on) => { const m = quad.material; if (on === name in m.defines) return; if (on) m.defines[name] = ''; else delete m.defines[name]; m.needsUpdate = true; };
  const overlay = new THREE.Scene(); // screen-space helpers such as the floor marker: never tone mapped
  return {
    supported, overlay, get target() { return target; },
    set raw(v) { quad.material.uniforms.uRaw.value = v ? 1 : 0; }, // show the picture as it is, for looking at one pass alone
    render(scene, camera, fx = {}) { // fx.air: LEVEL 6. fx.film: LEVEL 8
      renderer.getDrawingBufferSize(size);
      if (!target) target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) }); // 24-bit: the default 16 lets walls flicker through each other
      else target.setSize(size.x, size.y);
      renderer.setRenderTarget(target); renderer.render(scene, camera);
      const m = quad.material; if (fx.air) { fx.air.render(target.depthTexture, camera, fx.zone, fx.gains); Object.assign(m.uniforms, fx.air.uniforms); } flag('AIR', !!fx.air); flag('FILM', !!fx.film);
      renderer.setRenderTarget(fx.film ? fx.film.target(size.x, size.y) : null); m.uniforms.tScene.value = target.texture; quad.render(renderer); if (fx.film) fx.film.render(fx.still, fx.time);
      if (overlay.children.some(o => o.visible)) { renderer.autoClear = false; renderer.render(overlay, camera); renderer.autoClear = true; }
    },
    release() { if (target) { target.depthTexture.dispose(); target.dispose(); target = null; } },
  };
}
