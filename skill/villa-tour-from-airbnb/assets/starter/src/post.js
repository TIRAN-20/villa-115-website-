import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import * as air from './air.js';
import * as film from './film.js';

// The scene is drawn in linear HDR (half float, 4x MSAA). Then the air is added, the tone curve and the grade are applied
// once, and src/film.js cleans the edges on the way to the screen. New full-screen passes go in here.
export function createPost(renderer) {
  const gl = renderer.getContext(), supported = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const size = new THREE.Vector2(); let target = null;
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    name: 'Output', defines: {}, uniforms: { tScene: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */`uniform sampler2D tScene; varying vec2 vUv;
      #ifdef AIR
      ${air.PARS}
      #endif
      ${film.PARS}
      void main(){ gl_FragColor=vec4(texture2D(tScene,vUv).rgb,1.);
        #ifdef AIR
        gl_FragColor.rgb=withAir(gl_FragColor.rgb,vUv);
        #endif
        gl_FragColor.rgb=filmTone(gl_FragColor.rgb);
      }`,
  }));
  function buffer() {
    renderer.getDrawingBufferSize(size);
    if (!target) target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) }); // 24-bit: the default 16 lets walls flicker through each other
    else target.setSize(size.x, size.y);
    return target;
  }
  const overlay = new THREE.Scene(); // screen-space helpers such as the floor marker: never tone mapped
  return {
    supported, overlay, buffer,
    render(scene, camera, fx) { // fx.air is left out on phones that get slow
      buffer(); renderer.setRenderTarget(target); renderer.render(scene, camera);
      const m = quad.material, on = !!fx.air; if (on) { fx.air.render(target.depthTexture, camera, fx.zone, fx.gains); Object.assign(m.uniforms, fx.air.uniforms); }
      if (on !== 'AIR' in m.defines) { if (on) m.defines.AIR = ''; else delete m.defines.AIR; m.needsUpdate = true; }
      renderer.setRenderTarget(fx.film.target(size.x, size.y)); m.uniforms.tScene.value = target.texture; quad.render(renderer); fx.film.render(fx.time);
      if (overlay.children.some(o => o.visible)) { renderer.autoClear = false; renderer.render(overlay, camera); renderer.autoClear = true; }
    },
  };
}
