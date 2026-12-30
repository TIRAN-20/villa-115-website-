// Downloads for the tour. Every file has the build's version in its address, so browsers can keep it for good (see vercel.json).
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import MODEL from './model.json';
import { fill } from './nav.js';

export const PHONE = matchMedia('(pointer: coarse)').matches; // touch screens get half-size pictures and lighter effects
const SHAPES = 'DecompressionStream' in self ? 'villa.gz.bin' : 'villa.bin'; // older browsers get the bigger file
const path = f => `villa/${f}?v=${__FILES__}`, names = Object.keys(MODEL.files).filter(f => f.endsWith('.bin') ? f === SHAPES : f.startsWith('phone/') === PHONE);
const total = names.reduce((s, f) => s + MODEL.files[f], 0), got = {}; let tell = () => {};
export const onProgress = fn => { tell = fn; };
const mark = (f, n) => { got[f] = Math.min(n, MODEL.files[f]); tell(Object.values(got).reduce((a, b) => a + b, 0) / total); };

// ---------- shapes ----------
export async function shapes() {
  const load = async () => {
    const r = await fetch(path(SHAPES)); if (!r.ok) throw new Error(`${SHAPES}: ${r.status}`); let at = 0;
    const count = new TransformStream({ transform(part, to) { at += part.length; mark(SHAPES, at); to.enqueue(part); } }), flow = r.body.pipeThrough(count);
    return new Uint8Array(await new Response(SHAPES === 'villa.bin' ? flow : flow.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  };
  const bytes = await load().catch(() => new Promise(r => setTimeout(r, 1500)).then(load)); if (bytes.length !== MODEL.files['villa.bin']) throw new Error('The shapes are incomplete'); await MeshoptDecoder.ready;
  const open = (T, n, w, [from, len], mode = 'ATTRIBUTES') => { const out = new T(n * w); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(out.buffer), n, w * T.BYTES_PER_ELEMENT, bytes.subarray(from, from + len), mode); return out; };
  const real = (T, n, w, part, k, keep = w) => { const a = open(T, n, w, part), out = new Float32Array(n * keep); for (let i = 0; i < n; i++) for (let c = 0; c < keep; c++) out[i * keep + c] = a[i * w + c] / k; return new THREE.BufferAttribute(out, keep); };
  const [at, len] = MODEL.villa.nav.at; fill(new Int16Array(bytes.buffer, bytes.byteOffset + at, len / 2));
  return MODEL.meshes.map(o => {
    const g = new THREE.BufferGeometry(), n = o.v; g.setAttribute('position', real(Int32Array, n, 3, o.position, 20000)); g.setAttribute('normal', new THREE.BufferAttribute(open(Int16Array, n, 4, o.normal), 4, true));
    if (o.uv) g.setAttribute('uv', real(Int32Array, n, 2, o.uv, 16384)); if (o.uv1) g.setAttribute('uv1', new THREE.BufferAttribute(open(Uint16Array, n, 2, o.uv1), 2, true)); if (o.color) g.setAttribute('color', new THREE.BufferAttribute(open(Uint16Array, n, 4, o.color), 4, true));
    for (const k of ['aCushion', 'aHalf']) if (o[k]) g.setAttribute(k, real(Int16Array, n, 4, o[k], 10000, 3));
    g.setIndex(new THREE.BufferAttribute(open(n < 65536 ? Uint16Array : Uint32Array, o.i, 1, o.index, 'TRIANGLES'), 1)); return [o, g];
  });
}

// ---------- pictures ----------
// All downloads start at once. Materials can use a picture before it has arrived, so the shaders are made ready meanwhile.
export function pictures(renderer) {
  const all = {}, most = renderer.capabilities.getMaxAnisotropy();
  const waiting = names.filter(f => f !== SHAPES).map(async f => {
    const name = f.replace(/^phone\/|\.webp$/g, ''), light = name.startsWith('lm_'), t = all[name] = new THREE.Texture(); t.flipY = false; t.anisotropy = light || PHONE ? 4 : most; t.userData.copies = new Map();
    if (light) { t.channel = 1; t.colorSpace = THREE.SRGBColorSpace; } else { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (!/_[no]$/.test(name)) t.colorSpace = THREE.SRGBColorSpace; }
    const load = async () => { const i = new Image(); i.decoding = 'async'; i.src = path(f); await i.decode(); return i; };
    let img = await load().catch(() => new Promise(r => setTimeout(r, 1500)).then(load)).catch(() => null);
    if (!img) { console.warn('Picture did not load: ' + f); img = document.createElement('canvas'); img.width = img.height = 4; const c = img.getContext('2d'); c.fillStyle = /_n$/.test(name) ? '#8080ff' : /_o$/.test(name) ? '#ffb000' : '#999'; c.fillRect(0, 0, 4, 4); } // one lost picture must not stop the tour
    t.image = img; t.needsUpdate = true; for (const c of t.userData.copies.values()) c.needsUpdate = true; renderer.initTexture(t); mark(f, MODEL.files[f]);
  });
  // The same picture at another tile size shares its memory.
  const get = (name, colour, repeat = 1) => { const t = all[name]; if (!t) throw new Error('No picture ' + name); if (repeat === 1) return t; const c = t.userData.copies; if (!c.has(repeat)) { const q = t.clone(); q.repeat.setScalar(repeat); c.set(repeat, q); } return c.get(repeat); };
  return { get, ready: Promise.all(waiting) };
}
