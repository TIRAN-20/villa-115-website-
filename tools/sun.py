# Takes the sun out of the baked light, so LEVEL 3 can add it back as a crisp real-time light without counting it twice.
# Run: python3 tools/sun.py   (needs numpy, scipy, opencv-python-headless, embreex)
# The bake (tools/scene.py) used one sun: 2.6 W/m2, colour (1, .95, .87), 0.12 rad wide. Here the same sun is traced again
# through the finished model for every lightmap pixel and every vertex, and its share is subtracted from the baked light.
# Writes public/assets/sky/: lm_*.webp (sky and bounced light only) and vc.bin (the same for vertex-lit parts).
import json, struct, sys, os, numpy as np, cv2
from scipy.ndimage import distance_transform_edt
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); A = ROOT + '/public/assets/'; OUT = A + 'sky/'; os.makedirs(OUT, exist_ok=True)
glb = open(A + 'villa.glb', 'rb').read(); jl = struct.unpack('<I', glb[12:16])[0]; J = json.loads(glb[20:20 + jl]); BIN = glb[28 + jl:]; META = json.load(open(A + 'meta.json'))
SUN = np.array([.30, .95, -.42]); SUN /= np.linalg.norm(SUN); POWER = 2.6 / np.pi * np.array([1, .95, .87]); HALF = .06
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', 0) or np.dtype(dt).itemsize * n; c = a['count']; b = np.frombuffer(BIN, np.uint8, count=s * (c - 1) + np.dtype(dt).itemsize * n, offset=o)
    d = np.lib.stride_tricks.as_strided(b, (c, np.dtype(dt).itemsize * n), (s, 1)).copy().view(dt).reshape(c, n); return d.astype(np.float32) / np.iinfo(dt).max if a.get('normalized') else d
def rot(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
PARTS = []  # node name, material, primitive, world position, world normal, triangles
for nd in J['nodes']:
    if 'mesh' not in nd: continue
    R = rot(nd.get('rotation', [0, 0, 0, 1])); T = np.array(nd.get('translation', [0, 0, 0]))
    for p in J['meshes'][nd['mesh']]['primitives']: PARTS.append((nd['name'], J['materials'][p['material']]['name'], p, acc(p['attributes']['POSITION']) @ R.T + T, acc(p['attributes']['NORMAL']) @ R.T, acc(p['indices']).reshape(-1, 3).astype(np.int64)))
scene = rtcs.EmbreeScene(); verts = []; faces = []; n = 0
for name, mat, p, P, N, I in PARTS:
    if mat == 'sheer': continue  # see-through curtains
    verts.append(P); faces.append(I + n); n += len(P)
TriangleMesh(scene, np.concatenate(verts).astype(np.float32), np.concatenate(faces).astype(np.int32))
k = np.arange(48) + .5; r, a = np.sqrt(k / 48) * np.tan(HALF), k * 2.39996; U = np.cross(SUN, [0, 1, 0]); U /= np.linalg.norm(U); V = np.cross(SUN, U); DIRS = SUN + (np.cos(a) * r)[:, None] * U + (np.sin(a) * r)[:, None] * V; DIRS /= np.linalg.norm(DIRS, axis=1, keepdims=True)
def seen(P, N, eps=.004):  # share of the sun's disc visible from each point
    out = np.zeros(len(P), np.float32); go = np.where(N @ SUN > 0)[0]; O = (P[go] + N[go] * eps).astype(np.float32); s = np.zeros(len(go), np.float32)
    for d in DIRS: s += scene.run(O, np.tile(d.astype(np.float32), (len(O), 1)), query='OCCLUDED') < 0
    out[go] = s / len(DIRS); return out
lin = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4); enc = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 0, None) ** (1 / 2.4) - .055)
def bake_points(name, W):  # world position and flat normal of every lightmap pixel
    pos, nor, cov = np.zeros((W, W, 3), np.float32), np.zeros((W, W, 3), np.float32), np.zeros((W, W), bool)
    for nm, mat, p, P, N, I in PARTS:
        if nm != name: continue
        uv = acc(p['attributes']['TEXCOORD_1']) * W - .5
        for t in I:
            q = uv[t]; x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, W); M = np.array([[q[0, 0], q[1, 0], q[2, 0]], [q[0, 1], q[1, 1], q[2, 1]], [1, 1, 1]])
            if x1 <= x0 or y1 <= y0 or abs(np.linalg.det(M)) < 1e-9: continue
            X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); b = np.linalg.inv(M) @ np.stack([X.ravel(), Y.ravel(), np.ones(X.size)]); pad = .75 / max(1e-6, np.sqrt(abs(np.linalg.det(M))))
            ok = (b > -pad).all(0); bb = np.clip(b[:, ok], 0, 1); bb /= bb.sum(0); X, Y = X.ravel()[ok], Y.ravel()[ok]; inside = (b[:, ok] > -1e-4).all(0); w = inside | ~cov[Y, X]; X, Y, bb, inside = X[w], Y[w], bb[:, w], inside[w]
            pos[Y, X] = bb.T @ P[t]; nor[Y, X] = bb.T @ N[t]; cov[Y, X] |= True
    nor /= np.linalg.norm(nor, axis=2, keepdims=True) + 1e-9; return pos, nor, cov
def smooth(P, N, I, c):  # the same welding and smoothing tools/export.py gave the baked vertex light
    key = np.concatenate([np.round(P / .002), np.round(N * 3)], 1).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); k = inv.max() + 1; w0 = np.bincount(inv, minlength=k)
    weld = lambda c: (np.bincount(inv, c, k) / w0)[inv]; e = np.unique(np.sort(np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), 1), axis=0); wt = np.clip((N[e[:, 0]] * N[e[:, 1]]).sum(1), 0, 1) ** 6; c = weld(c)
    for _ in range(5):
        n = len(c); t = c + np.bincount(e[:, 0], c[e[:, 1]] * wt, n) + np.bincount(e[:, 1], c[e[:, 0]] * wt, n); w = 1 + np.bincount(e[:, 0], wt, n) + np.bincount(e[:, 1], wt, n); c = weld(t / w)
    return c
def lightmap(name):
    L = lin(cv2.imread(A + name + '.webp')[:, :, ::-1] / 255.) * META['lights'][name]; W = L.shape[0]; pos, nor, cov = bake_points(name, W); v = np.zeros((W, W), np.float32); v[cov] = seen(pos[cov], nor[cov]); s = v * np.clip(nor @ SUN, 0, 1)
    if (s > .02).sum() < 1500: return print(name, 'no sun')
    R = np.maximum(L - s[..., None] * POWER, L * .12)
    # Old shadow edges leave a faint line. Along them, average with neighbours on the same flat surface.
    edge = cv2.dilate(((v > .01) & (v < .99) & (s > 0)).astype(np.uint8), np.ones((7, 7))) > 0; edge |= cv2.dilate(cv2.morphologyEx((s > .02).astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3))), np.ones((5, 5))) > 0; edge &= cov
    r = 9; num, den = np.zeros_like(R), np.zeros((W, W)); good = cov & ~edge
    for dy in range(-r, r + 1, 3):
        for dx in range(-r, r + 1, 3):
            sh = lambda a: np.roll(a, (dy, dx), (0, 1)); near = (np.linalg.norm(sh(pos) - pos, axis=2) < .25) & ((sh(nor) * nor).sum(2) > .97) & sh(cov); w = near * np.where(sh(good), 1, .08); num += sh(R) * w[..., None]; den += w
    R[edge] = (num / np.maximum(den, 1e-6)[..., None])[edge]
    d, near = distance_transform_edt(~cov, return_indices=True); gap = (~cov) & (d < 12); R[gap] = R[near[0][gap], near[1][gap]]  # padding round each patch still had the sun in it
    out = np.clip(enc(R / META['lights'][name]), 0, 1); cv2.imwrite(OUT + name + '.webp', (out[:, :, ::-1] * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92]); print(name, 'sun on %.1f%%' % (100 * (s > .02).sum() / cov.sum()), os.path.getsize(OUT + name + '.webp') // 1024, 'KB', flush=True); return name
def vertices():
    idx, blob = {}, b''
    for nm, mat, p, P, N, I in PARTS:
        if nm.startswith('lm_') or mat in ('sheer', 'blade', 'fern', 'vine', 'orange'): continue  # LEVEL 1 replaced the old plants
        s = smooth(P, N, I, seen(P, N) * np.clip(N @ SUN, 0, 1))
        if (s > .02).sum() < 20: continue
        c = acc(p['attributes']['COLOR_0'])[:, :3]; r = np.maximum(c - s[:, None] * POWER / META['vertex'][nm], c * .15); idx[nm + ':' + mat] = [len(blob), len(P)]; blob += (np.sqrt(np.clip(r, 0, 1)) * 255 + .5).astype(np.uint8).tobytes()
    open(OUT + 'vc.bin', 'wb').write(blob); return idx
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    maps = [n for n in ProcessPoolExecutor(4).map(lightmap, META['lights']) if isinstance(n, str)]; json.dump(dict(maps=maps, vertex=vertices()), open(OUT + 'sky.json', 'w')); print(maps, os.path.getsize(OUT + 'vc.bin') // 1024, 'KB')
