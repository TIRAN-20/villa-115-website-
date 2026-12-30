// Turns the baked model in work/out into the small files the website loads: public/villa/ and src/model.json.
//   npm i --no-save meshoptimizer sharp
//   node tools/pack.mjs
import { mkdirSync, readFileSync, writeFileSync, rmSync, statSync, existsSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { roundEdges, closeGaps } from './edges.mjs';
import { cushions } from './cushions.mjs';

const at = p => new URL('../' + p, import.meta.url).pathname, FROM = at('work/out'), TEX = at('work/tex/'), PBR = at('work/pbr/'), OUT = at('public/villa/'); if (!existsSync(FROM + '/meta.json')) throw new Error('Run villa/villa.py and villa/bake.py first');
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT + 'phone', { recursive: true }); await MeshoptEncoder.ready;

// ---------- read the model ----------
const glb = readFileSync(FROM + '/villa.glb'), jn = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + jn)), bin = glb.subarray(28 + jn), { lights, vertex, materials, ...villa } = JSON.parse(readFileSync(FROM + '/meta.json'));
const KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i, plain) {
  const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], T = KIND[a.componentType], n = SIZE[a.type], at = (v.byteOffset || 0) + (a.byteOffset || 0), step = v.byteStride || n * T.BYTES_PER_ELEMENT, view = new DataView(bin.buffer, bin.byteOffset);
  const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], top = a.normalized ? { 5121: 255, 5123: 65535 }[a.componentType] : 1, out = plain ? new Uint32Array(a.count * n) : new Float32Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = view[get](at + k * step + c * T.BYTES_PER_ELEMENT, true) / top; return plain ? out : new THREE.BufferAttribute(out, n);
}

// ---------- shapes ----------
const KEEP = /^(sheer|frost)$/, FLOORS = new Set(Object.values(villa.zones).map(z => z.floor));
const chunks = [], meshes = []; let size = 0, before = 0; const pushed = b => { const at = size; chunks.push(b); size += b.length; const pad = -size & 3; if (pad) { chunks.push(Buffer.alloc(pad)); size += pad; } return [at, b.length]; };
function store(name, geo, o) {
  const old = geo.index.array, used = new Map(), index = new Uint32Array(old.length); for (let i = 0; i < old.length; i++) { if (!used.has(old[i])) used.set(old[i], used.size); index[i] = used.get(old[i]); }
  let order = [...used.keys()]; if (!KEEP.test(o.mat)) { const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true), next = new Array(unique); order.forEach((v, i) => { next[remap[i]] = v; }); order = next; }
  const n = order.length, A = geo.attributes, enc = (arr, stride) => pushed(Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(arr.buffer), n, stride)));
  const fill = (T, w, attr, f) => { const out = new T(n * w); order.forEach((v, i) => { for (let c = 0; c < attr.itemSize && c < w; c++) out[i * w + c] = f(attr.getComponent(v, c)); }); return out; };
  // One grid for the whole villa, so points that met before still meet exactly.
  o.v = n; o.position = enc(fill(Int32Array, 3, A.position, x => Math.round(x * 20000)), 12); o.normal = enc(fill(Int16Array, 4, A.normal, x => Math.round(x * 2047) * 16), 8);
  if (A.uv) o.uv = enc(fill(Int32Array, 2, A.uv, x => Math.round(x * 16384)), 8);
  if (o.kind === 'lm') o.uv1 = enc(fill(Uint16Array, 2, A.uv1, x => Math.round(Math.min(1, Math.max(0, x)) * 65535)), 4);
  else { let most = 0; const c = fill(Uint16Array, 4, A.color, x => { most = Math.max(most, x); return Math.round(Math.min(1, x) * 65535); }); if (most > 1.001) throw new Error('light above 1 in ' + name); o.color = enc(c, 8); }
  for (const k of ['aCushion', 'aHalf']) if (A[k]) o[k] = enc(fill(Int16Array, 4, A[k], x => Math.round(x * 10000)), 8);
  o.i = index.length; o.index = pushed(Buffer.from(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4))); meshes.push(o); before += n;
}
for (const node of gltf.nodes) if (node.mesh !== undefined) for (const p of gltf.meshes[node.mesh].primitives) {
  const [k, zone] = node.name.split('_'), kind = k === 'lm' ? 'lm' : 'vc', mat = gltf.materials[p.material].name, name = node.name + ':' + mat, look = materials[mat].look;
  const g = new THREE.BufferGeometry(), a = p.attributes; g.setAttribute('position', read(a.POSITION)); g.setAttribute('normal', read(a.NORMAL)); if (a.TEXCOORD_0 !== undefined) g.setAttribute('uv', read(a.TEXCOORD_0)); if (kind === 'lm') g.setAttribute('uv1', read(a.TEXCOORD_1)); g.setIndex(new THREE.BufferAttribute(read(p.indices, true), 1));
  if (kind === 'vc') { const c = read(a.COLOR_0); for (let i = 0; i < c.count; i++) if (c.itemSize === 4) c.setW(i, 1); g.setAttribute('color', c); }
  const geo = kind !== 'lm' ? g : look.panel ? (FLOORS.has(mat) ? g : closeGaps(g, 0.0015)) : look.round ? roundEdges(g, look.round) : g; if (look.seam) cushions(geo);
  store(name, geo, { name, zone, mat, kind, ...(k === 'door' && { door: 1 }) });
}
villa.nav = { ...villa.nav, at: pushed(gunzipSync(Buffer.from(villa.nav.h, 'base64'))) }; delete villa.nav.h;
const whole = Buffer.concat(chunks), packed = gzipSync(whole, { level: 9 }); writeFileSync(OUT + 'villa.bin', whole); writeFileSync(OUT + 'villa.gz.bin', packed); // the second is what nearly every browser gets

// ---------- pictures ----------
const images = {}, files = { 'villa.bin': size, 'villa.gz.bin': packed.length }; const save = async (name, input, opt = {}) => { // full size for computers, half size for phones
  const m = await sharp(input).metadata(), full = opt.scale || 1, webp = { quality: opt.q || 82, smartSubsample: true, effort: 6 }, to = async (path, k) => { const buf = k === 1 && !opt.q && input.endsWith('.webp') ? readFileSync(input) : await sharp(input).resize(Math.round(m.width * k), Math.round(m.height * k), { kernel: 'lanczos3' }).webp(webp).toBuffer(); writeFileSync(OUT + path, buf); files[path] = buf.length; };
  await to(name + '.webp', full); await to(`phone/${name}.webp`, Math.min(1, Math.max(0.5, 256 / Math.min(m.width, m.height)))); };
const used = {}, sets = new Set(), maps = new Set(); for (const n in materials) if (meshes.some(o => o.mat === n)) { const { map, color, ...m } = materials[n]; used[n] = { ...m, color: map ? [1, 1, 1] : color, ...(map && { map }) }; if (map) maps.add(map); if (m.look.set) sets.add(m.look.set); }
sets.add('powder'); await Promise.all([ // one job per picture, all cores
  ...[...sets].flatMap(s => [s + '_n', s + '_o']).map(async f => { const p = PBR + f + '.webp', m = await sharp(p).metadata(), big = Math.max(m.width, m.height) >= 1024, faint = statSync(p).size < 36000; await save(f, p, big && (f.endsWith('_o') || faint) ? { scale: 0.5, q: 88 } : statSync(p).size > 260000 ? { q: 70 } : {}); }),
  ...[...maps].map(n => save(n, TEX + n + '.png', { q: 80 })), ...Object.keys(lights).map(n => save(n, `${FROM}/${n}.webp`)),
]);
const r = o => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(5) : v));
const sum = p => Object.entries(files).filter(([f]) => f !== 'villa.bin' && (f === 'villa.gz.bin' || f.startsWith('phone/') === p)).reduce((a, [, b]) => a + b, 0) / 1e6;
writeFileSync(at('src/model.json'), JSON.stringify({ size: { big: Math.ceil(sum(false)), phone: Math.ceil(sum(true)) }, villa: r(villa), lights: r(lights), vertex: r(vertex), materials: r(used), meshes, files: Object.fromEntries(Object.entries(files).sort()) }));
console.log(meshes.length, 'meshes,', before, 'points; villa.bin', (size / 1e6).toFixed(2), 'MB; computer', sum(false).toFixed(2), 'MB; phone', sum(true).toFixed(2), 'MB');
