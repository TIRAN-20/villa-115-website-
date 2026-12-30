"""Bakes the light of work/villa.blend and writes everything tools/pack.mjs needs into work/out/.

    python villa/bake.py            final light (about 10 minutes for a one-bedroom villa on 4 cores)
    python villa/bake.py --draft    small and quick, to check the model in the browser (a minute or two)
    python villa/bake.py --only living,bed1     bake just these rooms again and keep the rest
    python villa/bake.py --data     only new stops, plants, glass or materials; rooms whose shapes did not change keep their light (half a minute)

The sky is baked with all its bounces. From the sun only the light that bounced off something is baked: the sunbeam itself is added in the
browser with sharp shadows, so it must not be in here too.
"""
import bpy, json, os, hashlib, sys, time, math, numpy as np, cv2, oidn
from PIL import Image
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); WORK = os.path.join(ROOT, 'work'); OUT = os.path.join(WORK, 'out'); RAW = os.path.join(WORK, 'raw'); [os.makedirs(d, exist_ok=True) for d in (OUT, RAW)]
argv = sys.argv[1:]; DRAFT = '--draft' in argv; BEST = '--best' in argv; ONLY = argv[argv.index('--only') + 1].split(',') if '--only' in argv else [] if '--data' in argv else None
L = json.load(open(os.path.join(WORK, 'layout.json'))); bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, 'villa.blend')); sc = bpy.context.scene; objs = [o for o in sc.objects if o.type == 'MESH']; T0 = time.time(); say = lambda *a: print('%4d s' % (time.time() - T0), *a, flush=True)

# ---------- unwrap for the light pictures ----------
def select(o): bpy.ops.object.select_all(action='DESELECT'); o.hide_set(False); o.select_set(True); bpy.context.view_layer.objects.active = o
def unwrap(o):
    me = o.data; me.uv_layers.get('LM') or me.uv_layers.new(name='LM'); me.uv_layers.active = me.uv_layers['LM']; select(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=.003, area_weight=0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0025, margin_method='ADD', rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers['LM'].data.foreach_get('uv', uv); return uv
area = lambda o: sum(p.area for p in o.data.polygons)
lm = [o for o in objs if o.name.startswith('lm_')]; vc = [o for o in objs if not o.name.startswith('lm_')]; zone = lambda o: o.name.split('_', 1)[1]
for o in lm: unwrap(o)
say('unwrapped', len(lm), 'rooms')

# ---------- bake ----------
c = sc.cycles; c.max_bounces = 10; c.diffuse_bounces = 8; c.glossy_bounces = 2; c.transparent_max_bounces = 16; c.sample_clamp_indirect = 6; c.caustics_reflective = c.caustics_refractive = False; c.use_denoising = False; sc.render.threads_mode = 'AUTO'; sc.render.use_persistent_data = True
lamps = [o for o in sc.objects if o.type == 'LIGHT']; sun = next(o for o in lamps if o.data.type == 'SUN'); bg = sc.world.node_tree.nodes['Background']; SKY = bg.inputs[1].default_value
def light(which):
    bg.inputs[1].default_value = SKY if which == 'sky' else 0
    for o in lamps: o.hide_render = (o == sun) == (which == 'sky')
def bake(o, samples, res):  # returns light without the surface colour
    kw = dict(type='DIFFUSE', use_clear=True); total = None
    for which, filt, n in (('sky', {'DIRECT', 'INDIRECT'}, samples), ('sun', {'INDIRECT'}, max(8, samples // 2))):
        light(which); c.samples = n; select(o)
        if res:
            im = bpy.data.images.new('bake', res, res, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
            for m in o.data.materials: N = m.node_tree.nodes; t = N.get('BAKE') or N.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = im; N.active = t; t.select = True
            o.data.uv_layers.active = o.data.uv_layers['LM']; bpy.ops.object.bake(pass_filter=filt, margin=6, margin_type='EXTEND', target='IMAGE_TEXTURES', **kw); a = np.empty(res * res * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(res, res, 4)[::-1, :, :3].copy(); bpy.data.images.remove(im)
        else:
            me = o.data; col = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = col; bpy.ops.object.bake(pass_filter=filt, target='VERTEX_COLORS', **kw); a = np.empty(len(me.vertices) * 4, np.float32); col.data.foreach_get('color', a); a = a.reshape(-1, 4)[:, :3].copy()
        total = a if total is None else total + a
    return total
KIND = {k: v['kind'] for k, v in L['zones'].items()}
def quality(o):
    z = zone(o); k = KIND[z]; a = area(o); ppm = dict(room=95, bath=95, court=70, outside=38)[k]; res = 2 ** round(math.log2(max(256, min(2048, math.sqrt(a) * ppm * 1.15)))); s = dict(room=176, bath=176, court=48, outside=40)[k] if BEST else dict(room=56, bath=72, court=24, outside=20)[k]
    return (max(256, res // 4), 24 if k in ('room', 'bath') else 12) if DRAFT else (res, s)
for o in lm + vc:
    f = os.path.join(RAW, o.name + '.npy'); me = o.data; co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); shape = hashlib.sha1(np.round(co, 3).tobytes()).hexdigest() + str(len(me.loops)); note = f[:-4] + '.txt'; same = os.path.exists(f) and os.path.exists(note) and open(note).read() == shape
    if ONLY is not None and zone(o) not in ONLY and not same: say(o.name, 'changed shape, so its light is baked again')
    want = ONLY is None or zone(o) in ONLY or not same
    if o.name.startswith('lm_'): res, s = quality(o)
    else: res, s = 0, (48 if DRAFT else (256 if BEST else 128) if KIND[zone(o)] in ('room', 'bath') else 96 if BEST else 64)
    if want: a = bake(o, s, res); np.save(f, a); open(note, 'w').write(shape); say(o.name, f'{res} px' if res else f'{len(a)} points', s, 'samples, middle brightness %.4f' % np.median(a.mean(1 if a.ndim == 2 else 2)[a.mean(-1) > 1e-4] if (a > 1e-4).any() else 0))

# ---------- clean the light pictures ----------
lin2s = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
dev = oidn.NewDevice(); oidn.CommitDevice(dev)
def denoise(a):
    a = np.ascontiguousarray(a, np.float32); out = np.zeros_like(a); f = oidn.NewFilter(dev, 'RTLightmap'); oidn.SetSharedFilterImage(f, 'color', a, oidn.FORMAT_FLOAT3, a.shape[1], a.shape[0]); oidn.SetSharedFilterImage(f, 'output', out, oidn.FORMAT_FLOAT3, a.shape[1], a.shape[0]); oidn.CommitFilter(f); oidn.ExecuteFilter(f); oidn.ReleaseFilter(f); return out
def fill(a, mask):  # light for the empty parts between the pieces, so nothing dark bleeds in when the picture is shrunk
    lv = [(a * mask[..., None], mask.astype(np.float32))]
    while min(lv[-1][1].shape) > 2: x, w = lv[-1]; s = (max(1, x.shape[1] // 2), max(1, x.shape[0] // 2)); lv.append((cv2.resize(x, s, interpolation=cv2.INTER_AREA), cv2.resize(w, s, interpolation=cv2.INTER_AREA)))
    x, w = lv[-1]; cur = x / np.maximum(w[..., None], 1e-6)
    for x, w in lv[-2::-1]: up = cv2.resize(cur, (w.shape[1], w.shape[0]), interpolation=cv2.INTER_LINEAR); k = np.clip(w, 0, 1)[..., None]; cur = np.where(k > 1e-4, x / np.maximum(w[..., None], 1e-6), up) * k + up * (1 - k)
    return cur
def cover(o, res):  # which pixels belong to a surface, and which of those lie safely inside it
    me = o.data; uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['LM'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * res; uv[:, 1] = res - uv[:, 1]; m = np.zeros((res, res), np.uint8)
    for p in me.polygons: cv2.fillPoly(m, [np.round((uv[list(p.loop_indices)] - .5) * 256).astype(np.int32)], 1, shift=8)
    k = np.ones((3, 3), np.uint8); inner = cv2.erode(m, k); return m > 0, (inner > 0) | ((m > 0) & (cv2.dilate(inner, np.ones((5, 5), np.uint8)) == 0))  # very thin strips keep what they have
def grow(a, ok, mask, steps=10):  # after denoising, a surface repairs its edge from its own clean pixels only, then runs 3 pixels over it. Taking light from the pieces beside it would draw pale lines in the corners
    _, lab = cv2.connectedComponents(mask.astype(np.uint8), connectivity=4); a = (a * ok[..., None]).astype(np.float32); ok = ok.copy(); lab = np.where(mask, lab, 0)
    for n in range(steps + 3):
        J, I = np.nonzero(~ok & ((lab > 0) if n < steps else (lab == 0))); s = np.zeros((len(J), 3), np.float32); k = np.zeros(len(J), np.float32); who = lab[J, I].copy()
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            j, i = np.clip(J + dy, 0, len(a) - 1), np.clip(I + dx, 0, len(a) - 1); l = lab[j, i]; who = np.where((who == 0) & ok[j, i], l, who); w = ok[j, i] & (l == who) & (l > 0); s += a[j, i] * w[:, None]; k += w
        g = k > 0; a[J[g], I[g]] = s[g] / k[g, None]; ok[J[g], I[g]] = True; lab[J[g], I[g]] = who[g]
    return a, ok
lights, stats = {}, {}
for o in lm:
    a = np.load(os.path.join(RAW, o.name + '.npy')); mask, inner = cover(o, len(a)); l = a.mean(2); good = l[mask & (l > 1e-6)]; med = np.median(good) if good.size else 1
    # Pixels on the very edge and behind furniture see half a wall and come out as specks. They take the light of the clean pixels beside them.
    hidden = cv2.dilate(cv2.medianBlur((l < med * .02).astype(np.uint8), 5), np.ones((3, 3), np.uint8)) > 0  # most of the pixels around are black. A single black pixel is only noise
    ok = inner & ~hidden; ok = ok if ok.any() else mask; b = fill(a, ok); near = cv2.GaussianBlur(b, (0, 0), 2); b = np.minimum(b, near * 4 + med * .3); b = fill(*grow(denoise(b), ok, mask)); g = b[ok]; med = float(np.median(g.mean(1)))
    top = max(1e-4, min(float(np.percentile(g, 99.8)), med * (12 if KIND[zone(o)] in ('room', 'bath') else 6))); lights[o.name] = top; s = lin2s(np.clip(b / top, 0, 1)) * 255 + (np.random.default_rng(1).random(b.shape) - .5)  # brighter than that is plain white anyway
    Image.fromarray(np.clip(s + .5, 0, 255).astype(np.uint8)).save(os.path.join(OUT, o.name + '.webp'), quality=94, method=5, use_sharp_yuv=True); stats[zone(o)] = dict(med=med, rgb=[float(v) for v in g.mean(0) / g.mean()])
say('light pictures done')

# ---------- light on furniture ----------
vertex = {}
for o in vc:
    me = o.data; a = np.load(os.path.join(RAW, o.name + '.npy')); n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); l = a.mean(1); med = np.median(l[l > 1e-5]) if (l > 1e-5).any() else 1e-3
    def spread(v, w):  # average of the neighbours along the edges
        s = np.zeros_like(v); k = np.zeros(n, np.float32); np.add.at(s, e[:, 0], v[e[:, 1]] * w[e[:, 1], None]); np.add.at(s, e[:, 1], v[e[:, 0]] * w[e[:, 0], None]); np.add.at(k, e[:, 0], w[e[:, 1]]); np.add.at(k, e[:, 1], w[e[:, 0]]); return s, k
    bad = l < med * .05  # corners buried in a wall or in another piece come out black
    for _ in range(40):
        if not bad.any(): break
        s, k = spread(a, (~bad).astype(np.float32)); fix = bad & (k > 0)
        if not fix.any(): break
        a[fix] = s[fix] / k[fix, None]; bad = bad & ~fix
    a[bad] = med; key = np.round(np.concatenate([co * 5000, no * 4], 1)).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); cnt = np.bincount(inv); a = np.stack([np.bincount(inv, a[:, i]) / cnt for i in range(3)], 1)[inv].astype(np.float32)
    for _ in range(3): s, k = spread(a, np.ones(n, np.float32)); a = np.where(k[:, None] > 0, a * .5 + s / np.maximum(k, 1)[:, None] * .5, a)
    top = max(1e-4, float(np.percentile(a, 99.8))); vertex[o.name] = top; col = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); full = np.ones((n, 4), np.float32); full[:, :3] = np.clip(a / top, 0, 1); col.data.foreach_set('color', full.ravel()); me.color_attributes.active_color = col; me.color_attributes.render_color_index = list(me.color_attributes).index(col)

# ---------- where visitors can stand ----------
S = .1; x0, x1, z0, z1 = L['site']; NX, NZ = int(math.ceil((x1 - x0) / S)), int(math.ceil((z1 - z0) / S)); X = x0 + (np.arange(NX) + .5) * S; Zs = z0 + (np.arange(NZ) + .5) * S
levels = [0.] + sorted({round(r['y'], 2) for r in L['rooms'] if r['y'] > 2}); vs, fs, off = [], [], 0; ceil = {}
for o in objs:
    if o.name.startswith('door_'): continue
    vs += [o.matrix_world @ v.co for v in o.data.vertices]; me = o.data; skip = {i for i, m in enumerate(me.materials) if m.name in ('sheer',)}; fs += [[i + off for i in p.vertices] for p in me.polygons if p.material_index not in skip]; off += len(me.vertices)
tree = BVHTree.FromPolygons(vs, fs); ops = L['ops']
def solid_at(x, y, z):
    s = False; x += .0013; z += .0017  # never exactly on a wall face
    for add, a, b, c0, d, e0, f in ops:
        if a < x < b and c0 < y < d and e0 < z < f: s = bool(add)
    return s
H = np.full((len(levels), NZ, NX), np.nan, np.float32); wall = np.zeros((len(levels), NZ, NX), bool)
for k, y in enumerate(levels):
    for j, z in enumerate(Zs):
        for i, x in enumerate(X):
            if solid_at(x, y + 1.9, z): wall[k, j, i] = True; continue
            p, n, _, d = tree.ray_cast(Vector((x, -z, y + 2.0)), Vector((0, 0, -1)), 9)
            if p is not None: H[k, j, i] = p.z
for bx0, bx1, bz0, bz1, by0, by1 in L['block']: m = (Zs[:, None] > bz0) & (Zs[:, None] < bz1) & (X[None] > bx0) & (X[None] < bx1); [H[k].__setitem__(m & (H[k] > by0 - .5) & (H[k] < by1), np.nan) for k in range(len(levels))]
for ax, p, a0, a1, y0, y1, *_ in L['glass']:
    m = (np.abs(Zs[:, None] - p) < .06) & (X[None] > a0 - .05) & (X[None] < a1 + .05) if ax == 'x' else (np.abs(X[None] - p) < .06) & (Zs[:, None] > a0 - .05) & (Zs[:, None] < a1 + .05)
    for k, y in enumerate(levels):
        if y0 < y + 1.6 and y1 > y + .1: wall[k] |= m
H[wall] = np.nan
def cell(x, z): return int((z - z0) / S), int((x - x0) / S)
def flood(ok):
    seen = np.zeros_like(ok); st = []
    for s in L['spots']:
        j, i = cell(s['p'][0], s['p'][2]); best = None
        for k in range(len(levels)):
            for dj in range(-4, 5):
                for di in range(-4, 5):
                    J, I = j + dj, i + di
                    if 0 <= J < NZ and 0 <= I < NX and ok[k, J, I] and abs(H[k, J, I] - s['p'][1]) < .5: q = (dj * dj + di * di) + 40 * abs(H[k, J, I] - s['p'][1]); best = min(best, (q, k, J, I)) if best else (q, k, J, I)
        if best: st.append(best[1:]); s['ok'] = 1
        else: print('  !! nobody can stand at the stop', s['id'], '- it is inside a wall or on furniture, or its y is wrong')
    for q in st: seen[q] = True
    while st:
        k, j, i = st.pop()
        for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            J, I = j + dj, i + di
            if not (0 <= J < NZ and 0 <= I < NX): continue
            for K in range(len(levels)):
                if ok[K, J, I] and not seen[K, J, I] and abs(H[K, J, I] - H[k, j, i]) <= .24: seen[K, J, I] = True; st.append((K, J, I))
    return seen
ok = ~np.isnan(H); first = flood(ok); bad = np.ones_like(ok); body = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)); walk = np.zeros_like(ok)
for k in range(len(levels)):
    other = np.zeros((NZ, NX), bool)  # a stair that continues on the next level is no obstacle
    for K in range(len(levels)): other |= first[K] & (np.abs(H[K] - np.nan_to_num(H[k], nan=1e3)) < .5) if K != k else False
    stop = ~(first[k] | other); walk[k] = first[k] & ~cv2.dilate(stop.astype(np.uint8), body).astype(bool)
second = flood(walk); grid = np.where(second, np.round(H * 200), -32768).astype('<i2'); near = [s for s in L['spots'] if s.get('ok')]
for s in L['spots']:
    if s.get('ok'):
        j, i = cell(s['p'][0], s['p'][2]); hs = [H[k, j, i] for k in range(len(levels)) if 0 <= j < NZ and 0 <= i < NX and second[k, j, i] and abs(H[k, j, i] - s['p'][1]) < .5]
        if hs: s['p'][1] = round(float(hs[0]), 3)
        else: print('  !  the stop', s['id'], 'is too close to something: visitors start a little beside it')
# from any stop, can the first one be reached?
import collections
lab = np.zeros_like(second, np.int32); n = 0
for k, j, i in np.argwhere(second):
    if lab[k, j, i]: continue
    n += 1; q = collections.deque([(k, j, i)]); lab[k, j, i] = n
    while q:
        a, b, d = q.popleft()
        for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            J, I = b + dj, d + di
            if 0 <= J < NZ and 0 <= I < NX:
                for K in range(len(levels)):
                    if second[K, J, I] and not lab[K, J, I] and abs(H[K, J, I] - H[a, b, d]) <= .24: lab[K, J, I] = n; q.append((K, J, I))
def island(s):
    j, i = cell(s['p'][0], s['p'][2]); a = lab[:, max(0, j - 3):j + 4, max(0, i - 3):i + 4]; a = a[a > 0]; return int(np.bincount(a).argmax()) if a.size else 0
groups = {}; [groups.setdefault(island(s), []).append(s['id']) for s in L['spots']]
if len(groups) > 1: print('  !  not connected on foot (visitors jump between them):', ' | '.join(', '.join(g) for g in groups.values()))
import base64, gzip
nav = dict(s=S, x0=x0, z0=z0, nx=NX, nz=NZ, levels=len(levels), h=base64.b64encode(gzip.compress(grid.tobytes(), 9)).decode())
for z, v in L['zones'].items():  # a clear spot near the middle of each room, where its reflections are captured
    r = next((r for r in L['rooms'] if r['id'] == z), None); b = (r['boxes'][0] if r else v['area']); cx, cz = (b[0] + b[1]) / 2, (b[2] + b[3]) / 2; best = (1e9, cx, cz)
    for k in range(len(levels)):
        for j, i in np.argwhere(second[k]):
            if b[0] < X[i] < b[1] and b[2] < Zs[j] < b[3] and abs(H[k, j, i] - v['y']) < 1.5: best = min(best, ((X[i] - cx) ** 2 + (Zs[j] - cz) ** 2, float(X[i]), float(Zs[j])))
    v['probe'] = [round(best[1], 2), round(v['y'] + 1.4, 2), round(best[2], 2)]
imgs = []
for k in range(len(levels)): img = np.full((NZ, NX, 3), 245, np.uint8); img[wall[k]] = 60; img[(~np.isnan(H[k])) & ~second[k]] = (190, 200, 225); img[second[k]] = (150, 200, 130); imgs += [img, np.zeros((NZ, 2, 3), np.uint8)]  # one map per storey, ground floor on the left
cv2.imwrite(os.path.join(WORK, 'walk.png'), cv2.resize(np.concatenate(imgs[:-1], 1), None, fx=5, fy=5, interpolation=cv2.INTER_NEAREST)); say('walking map done: work/walk.png (green: visitors can stand there)')

# ---------- write ----------
for m in bpy.data.materials:
    if m.node_tree and m.node_tree.nodes.get('BAKE'): m.node_tree.nodes.remove(m.node_tree.nodes['BAKE'])
    if m.name == 'sheer': nt = m.node_tree; nt.links.new(nt.nodes['Principled BSDF'].outputs[0], next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
for o in lm: o.data.uv_layers.active = o.data.uv_layers['UVMap']
bpy.ops.object.select_all(action='SELECT'); [o.select_set(False) for o in sc.objects if o.type != 'MESH']
for o in objs: o.matrix_world = o.matrix_world if not o.name.startswith('door_') else o.matrix_world.Identity(4)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'villa.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=True, export_tangents=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_image_format='WEBP', export_image_quality=86, export_animations=False)
json.dump(dict({k: v for k, v in L.items() if k not in ('ops', 'block', 'lamps')}, lights=lights, vertex=vertex, stats=stats, nav=nav), open(os.path.join(OUT, 'meta.json'), 'w')); say('done: work/out, model %.1f MB' % (os.path.getsize(os.path.join(OUT, 'villa.glb')) / 1e6))
