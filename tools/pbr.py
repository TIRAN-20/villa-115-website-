# Surface maps for LEVEL 2. Run: python3 tools/pbr.py [name ...]   (needs numpy, scipy, opencv-python-headless)
# Reads the colour textures out of public/assets/villa.glb and writes public/assets/pbr/:
#   NAME_n.webp  normal map (x along u, y along v)      NAME_o.webp  R occlusion, G roughness
#   NAME.webp    a new colour map, only where the original was mirrored or had no visible weave
import json, struct, sys, os, zlib, numpy as np, cv2
from scipy.ndimage import gaussian_filter as G0, map_coordinates
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = ROOT + '/public/assets/pbr/'; os.makedirs(OUT, exist_ok=True)
glb = open(ROOT + '/public/assets/villa.glb', 'rb').read(); jl = struct.unpack('<I', glb[12:16])[0]; J = json.loads(glb[20:20 + jl]); BIN = glb[28 + jl:]
def tex(name):  # sRGB 0..1, RGB
    im = next(i for i in J['images'] if i['name'] == name); v = J['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0)
    return cv2.imdecode(np.frombuffer(BIN[o:o + v['byteLength']], np.uint8), 1)[:, :, ::-1].astype(np.float32) / 255
def rs(a, w, h): return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC)
def R(name): return np.random.default_rng(zlib.crc32(name.encode()))
def G(a, s): return G0(a, (s, s) + (0,) * (a.ndim - 2), mode='wrap')
def lum(c): return c @ np.array([.3, .59, .11], np.float32)
def n01(a, lo=2, hi=98): p, q = np.percentile(a, [lo, hi]); return np.clip((a - p) / (q - p + 1e-9), 0, 1)
def noise(r, h, w, beta=1.6, lo=0, hi=1e9, ax=1., ay=1.):
    """Seamless 1/f noise, unit deviation. lo/hi: cycles per tile. ax, ay stretch it along x or y."""
    fy = np.fft.fftfreq(h)[:, None] * h * ay; fx = np.fft.rfftfreq(w)[None] * w * ax; f = np.hypot(fx, fy); f[0, 0] = 1
    A = f ** -beta * (f >= lo) * (f <= hi); A[0, 0] = 0; a = np.fft.irfft2(np.fft.rfft2(r.normal(size=(h, w))) * A, (h, w)); return (a / a.std()).astype(np.float32)
def save(name, h, size, rough, ao=None, color=None, q=84, full=False):
    """h: height in millimetres, size: (width, height) in metres covered by the tile."""
    H, W = h.shape; mx, my = size[0] * 1000 / W, size[1] * 1000 / H
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * mx); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * my)
    if isinstance(rough, tuple): gx, gy, rough = gx + rough[0], gy + rough[1], rough[2]
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True)
    if ao is None: ao = np.ones_like(h)
    wr = lambda f, a, q: cv2.imwrite(OUT + f, np.clip(a[:, :, ::-1] * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
    wr(name + '_n.webp', n * .5 + .5, q); o = np.stack([ao, np.clip(rough, .03, 1), np.zeros_like(ao)], -1).astype(np.float32); wr(name + '_o.webp', rs(o, W // 2, H // 2) if W * H > 4e5 and not full else o, 80)
    if color is not None: wr(name + '.webp', np.clip(color, 0, 1), 86)
    print(name, W, H, 'tilt p95 %.1f deg' % np.degrees(np.arctan(np.percentile(np.hypot(gx, gy), 95))), 'rough %.2f..%.2f' % tuple(np.percentile(rough, [2, 98])), sum(os.path.getsize(OUT + name + s) for s in ('_n.webp', '_o.webp', '.webp') if os.path.exists(OUT + name + s)) // 1024, 'KB')
def grid(h, w, nx, ny, px):  # distance to grout lines at the tile edges (pixels, anti-aliased 0 = in the joint) and tile ids
    x = np.arange(w) % (w / nx); y = np.arange(h) % (h / ny); x = np.minimum(x, w / nx - x); y = np.minimum(y, h / ny - y)
    d = np.minimum(x[None], y[:, None]); return np.clip((d - px * .5) / px, 0, 1), (np.arange(w) * nx // w)[None].repeat(h, 0), (np.arange(h) * ny // h)[:, None].repeat(w, 1)
def tilts(r, i, j, nx, ny, s): a = r.normal(0, s, (2, ny, nx)); return a[0][j, i], a[1][j, i]
def quilt(r, src, h, w, B, ov, tries=160):
    """Image quilting: rebuilds a photo at any size without mirroring. Wraps at both edges."""
    sh, sw = src.shape[:2]; st = B - ov; ny, nx = round(h / st), round(w / st); sy, sx = h / ny, w / nx; out = np.zeros((h, w, 3), np.float32); done = np.zeros((h, w), bool); used = np.zeros((sh, sw), np.float32)
    for j in range(ny):
        for i in range(nx):
            Y = (int(j * sy) + np.arange(B)) % h; X = (int(i * sx) + np.arange(B)) % w; cur = out[np.ix_(Y, X)]; m = done[np.ix_(Y, X)]; best = None
            for _ in range(tries):
                y, x = r.integers(0, sh - B + 1), r.integers(0, sw - B + 1); p = src[y:y + B, x:x + B]; p = p[:, ::-1] if r.random() < .5 else p; e = (((p - cur) ** 2).sum(2) * m).sum() / max(1, m.sum()) + .02 * used[y:y + B, x:x + B].mean()  # avoid parts already used often
                if best is None or e < best[0]: best = (e, p, y, x)
            p = best[1]; used[best[2]:best[2] + B, best[3]:best[3] + B] += 1
            if not m.any(): a = np.ones((B, B), np.float32)
            else:  # least visible cut: grow the new patch from its free pixels, cheapest pixels first
                e = G0(((p - cur) ** 2).sum(2), 1); lab = np.zeros((B, B), np.int32); inner = np.zeros((B, B), bool); inner[ov:-ov, ov:-ov] = True; lab[inner | ~m] = 1; edge = np.zeros((B, B), bool); edge[[0, -1]] = True; edge[:, [0, -1]] = True; lab[edge & m] = 2
                g = np.clip(255 - e / (np.percentile(e[m], 90) + 1e-9) * 255, 0, 255).astype(np.uint8); a = (cv2.watershed(cv2.merge([255 - g] * 3), lab.copy()) == 1).astype(np.float32); a[~m] = 1; a = G0(a, 1.0); a[~m] = 1
            out[np.ix_(Y, X)] = cur * (1 - a[..., None]) + p * a[..., None]; done[np.ix_(Y, X)] = True
    return out
def match(c, ref): return np.clip((c - c.mean((0, 1))) / (c.std((0, 1)) + 1e-6) * ref.std((0, 1)) + ref.mean((0, 1)), 0, 1)  # same average colour and contrast
def flatten(c, s): b = cv2.GaussianBlur(c, (0, 0), s, borderType=cv2.BORDER_REFLECT); return np.clip(c / (b + 1e-3) * c.mean((0, 1)), 0, 1)
S = {}
def surf(f): S[f.__name__] = f; return f

# ---------- floors and tiles ----------
def tiles(name, src, size, nx, ny, N, tilt, base, var, joint, W=None, pits=.02, wave=.05, cloud=0):
    W = W or N; r = R(name); k, i, j = grid(N, W, nx, ny, 1.1 * W / 1024); o = rs(tex(src), W, N); c = lum(o); tx, ty = tilts(r, i, j, nx, ny, tilt)
    h = k * joint + noise(r, N, W, 1.9, 4) * wave + noise(r, N, W, .5, W / 8) * pits; cl = n01(G(c, 6) + noise(r, N, W, 1.7, 3) * .02)
    save(name, h, size, (tx * k, ty * k, np.where(k > .5, base + (cl - .5) * var + noise(r, N, W, .8, 40) * .015, .85)), ao=.86 + .14 * k, full=True, color=match(o * (1 + (noise(r, N, W, 1.25, 8, 220) * cloud + noise(r, N, W, 1.6, 6, 60, ax=.35) * cloud * .5) * k)[..., None], o) if cloud else None)
@surf
def floor(): tiles('floor', 'floor', (3.78, 3.78), 6, 3, 1536, .0022, .36, .20, 1.2, pits=.012, wave=.10, cloud=.038)
@surf
def tileA(): tiles('tileA', 'tileA', (2.4, 2.4), 4, 4, 1024, .0025, .30, .14, 1.4, pits=.008, wave=.05, cloud=.018)
@surf
def tileB(): tiles('tileB', 'tileB', (2.4, 2.4), 4, 4, 1024, .0025, .30, .14, 1.4, pits=.008, wave=.05, cloud=.018)
@surf
def splash(): tiles('splash', 'splash', (1.8, .9), 3, 3, 512, .003, .26, .12, 1.6, W=1024, pits=.006, wave=.04)
@surf
def pool(): tiles('pool', 'pool', (1, 1), 10, 10, 1024, .016, .20, .26, 1.1, pits=.035, wave=.09)

# ---------- wood: the grain in the photo is the relief ----------
def wood(name, src, size, W, H, depth, base, var, s=3, gaps=None):
    c = rs(tex(src), W, H); r = R(name); l = lum(c); d = np.clip((l - G(l, s * 3)) / (G(l, s * 3) + .05), -.5, .3); g = n01(d, 1, 99)
    h = G(d, .6) * depth + noise(r, H, W, 1.8, 2, 12) * .06; ao = np.clip(1 + np.minimum(d, 0) * .9, .6, 1); ro = base + (1 - g) * var + noise(r, H, W, 1.5, 2) * .02
    if gaps is not None: h = h - gaps * .9; ao = ao * (1 - .55 * gaps); ro = np.where(gaps > .4, .8, ro)
    save(name, h, size, ro, ao)
@surf
def teak(): wood('teak', 'teak', (.86, 2.4), 384, 1024, 1.1, .33, .22)
@surf
def walnut(): wood('walnut', 'walnut', (1.6, .7), 1024, 448, .9, .36, .22)
@surf
def border(): wood('border', 'border', (2.2, .22), 2048, 208, .7, .30, .22)
@surf
def oak(): wood('oak', 'oak', (1., .5), 512, 512, 1.2, .50, .16)
@surf
def woodfl():
    W, H = 936, 1100; x = np.arange(W) % 78; g = np.clip(1.6 - np.minimum(x, 78 - x), 0, 1)[None].repeat(H, 0).astype(np.float32); wood('woodfl', 'woodfl', (1.9, 2.2), W, H, 1.4, .40, .24, gaps=g)
@surf
def tambour():
    N = 512; r = R('tambour'); x = np.arange(N) % 16; p = np.where(x < 4, 0, np.sqrt(np.clip(1 - ((x - 9.5) / 6.2) ** 2, 0, 1)))[None].repeat(N, 0).astype(np.float32); p = G0(p, (0, .7), mode='wrap')
    save('tambour', p * 3.2 + noise(r, N, N, 1., 4, ax=2, ay=.08) * .05, (.5, .5), .50 + noise(r, N, N, 1., 4, ax=2, ay=.08) * .03, ao=.42 + .58 * p)

# ---------- cement, paint, plaster ----------
def trowel(r, N, W, n, size):  # broad overlapping arcs left by a steel float
    h = np.zeros((N, W), np.float32); y, x = np.mgrid[0:N, 0:W].astype(np.float32); px = W / size[0]
    for _ in range(n):
        cx, cy, a, rad, wd = r.random() * W, r.random() * N, r.random() * 6.28, r.uniform(.25, .6) * px, r.uniform(.05, .11) * px
        dx = (x - cx + W / 2) % W - W / 2; dy = (y - cy + N / 2) % N - N / 2; ox, oy = dx + np.cos(a) * rad, dy + np.sin(a) * rad; d = (np.hypot(ox, oy) - rad) / wd; t = np.abs((np.arctan2(oy, ox) - a + 3.1416) % 6.2832 - 3.1416)
        h += np.where(np.abs(d) < 1, d, 0) * np.clip(1.3 - t * 2.2, 0, 1) * r.uniform(.4, 1)
    return h
@surf
def conc():
    W, H, z = 1280, 600, (2.6, 1.2); r = R('conc'); o = tex('conc'); a = noise(r, H, W, 1.55, 2); b = noise(r, H, W, 1.9, 2, 20); c = np.repeat(a[..., None], 3, 2); c = match(c, o) * (1 + b[..., None] * np.array([.010, 0, -.014], np.float32))
    t = trowel(r, H, W, 90, z); c = c * (1 + (G(t, 1.2) * .06 + noise(r, H, W, 1.0, 12, ax=.7) * .02)[..., None]); l = n01(G(lum(c), 2)); pit = np.clip(noise(r, H, W, .3, 60, 240) - 2.7, 0, 1)
    save('conc', G(t, 1.5) * .22 + noise(r, H, W, 1.7, 3) * .22 - pit * .8, z, .34 + (1 - l) * .24 + np.abs(t).clip(0, 1) * .05, ao=1 - pit * .5, color=c)
@surf
def micro():
    N, z = 1024, (1.8, 1.8); r = R('micro'); o = rs(tex('micro'), N, N); t = trowel(r, N, N, 90, z); l = noise(r, N, N, 1.5, 4)
    save('micro', G(t, 1.6) * .16 + noise(r, N, N, 1.8, 3) * .16, z, .25 + n01(l + t * .4) * .22, color=match(o * (1 + (G(t, 1.5) * .018 + l * .007)[..., None]), o) * .97)
@surf
def paint():  # roller stipple on hand-finished plaster, 1 m
    N = 1024; r = R('paint'); save('paint', noise(r, N, N, .6, 90, 330) * .055 + noise(r, N, N, 2.2, 2, 12) * .10, (1, 1), .80 + noise(r, N, N, 1.2, 4) * .035)
@surf
def stucco():  # sand-finished render, 1 m
    N = 1024; r = R('stucco'); g = noise(r, N, N, .7, 40, 300); h = np.maximum(g, -.6) * .22 + noise(r, N, N, 2.0, 2, 14) * .22; save('stucco', h, (1, 1), .86 + g * .02, ao=np.clip(1 + np.minimum(g, 0) * .10, .6, 1))
@surf
def plaster():  # bare cement kerbs and pots, 2 m
    N = 1024; r = R('plaster'); g = noise(r, N, N, .8, 30); pit = np.clip(noise(r, N, N, .2, 60, 240) - 2.2, 0, 1); save('plaster', g * .22 + noise(r, N, N, 1.9, 2, 20) * .8 - pit * 2, (2, 2), .74 + g * .05, ao=1 - pit * .6)

# ---------- stone and paving ----------
def crevice(l, s): b = G(l, s); d = (l - b) / (b + .04); return np.clip(d, -.7, .5)
@surf
def stone():
    o = tex('stone'); r = R('stone'); c = match(quilt(r, flatten(o[:512, :1024], 130), 1024, 2048, 300, 90, 500), o); l = lum(c); d = crevice(G(l, 1.2), 26); deep = np.clip(-G(d, 1.5) * 2.4, 0, 1)
    save('stone', (G(d, 5) * 26 + G(d, 1.6) * 7 + (l - G(l, 1.5)) * 8) * .8, (3.4, 1.7), .72 + deep * .2 + noise(r, 1024, 2048, 1, 20) * .03, ao=np.clip(1 - deep * .75, .2, 1), color=c)
@surf
def stonewall():
    c = tex('stonewall'); W, H = c.shape[1], c.shape[0]; l = lum(c); green = np.clip((c[..., 1] - np.maximum(c[..., 0], c[..., 2])) * 9, 0, 1); d = crevice(G(l, .8), 14); deep = np.clip(-G(d, 1) * 2.2, 0, 1)
    save('stonewall', (G(d, 3) * 26 + G(d, 1) * 8) * (1 - .5 * green) * .8, (6.45, 2.6), .85 - green * .25, ao=np.clip(1 - deep * .6, .3, 1))
def relay(name, src, W, H, size, rects, gap, jc, rad, tilt, rough, tone=.07, deep=5, dark=0, rag=.35):
    """Lays the photographed stones again in a new order, one crop per stone, so nothing mirrors."""
    r = R(name); sh, sw = src.shape[:2]; c = np.zeros((H, W, 3), np.float32) + np.array(jc, np.float32) * (1 + noise(r, H, W, .6, 30) * .16)[..., None]; h = np.zeros((H, W), np.float32) - deep + noise(r, H, W, .6, 40) * .5; k = np.zeros((H, W), np.float32); sl = lum(src)
    gx, gy = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32); edge = cv2.magnitude(cv2.Sobel(cv2.GaussianBlur(sl, (0, 0), 2), cv2.CV_32F, 1, 0), cv2.Sobel(cv2.GaussianBlur(sl, (0, 0), 2), cv2.CV_32F, 0, 1)); wob = noise(r, H, W, 1.3, 6) * gap * rag
    for (x, y, w, hh) in rects:
        w, hh = int(w), int(hh); best = None
        for _ in range(60):  # the calmest crop: inside one stone, no joints
            s = r.uniform(.45, .8); a, b = max(12, min(sh - 1, int(hh * s))), max(12, min(sw - 1, int(w * s))); v, u = r.integers(0, sh - a), r.integers(0, sw - b); e = np.percentile(edge[v:v + a, u:u + b], 96)
            if best is None or e < best[0]: best = (e, v, u, a, b)
        _, v, u, a, b = best; p = cv2.resize(src[v:v + a, u:u + b], (w, hh), interpolation=cv2.INTER_CUBIC); p = p * (1 + r.normal(0, tone)) * (r.uniform(.5, .75) if r.random() < dark else 1); Y = (int(y) + np.arange(hh)) % H; X = (int(x) + np.arange(w)) % W; ix = np.ix_(Y, X)
        yy, xx = np.mgrid[0:hh, 0:w].astype(np.float32); qx = np.maximum(np.abs(xx - w / 2 + .5) - (w / 2 - gap / 2 - rad), 0); qy = np.maximum(np.abs(yy - hh / 2 + .5) - (hh / 2 - gap / 2 - rad), 0); d = rad - np.hypot(qx, qy) + wob[ix]; m = np.clip(d, 0, 1)
        c[ix] = c[ix] * (1 - m[..., None]) + p * m[..., None]; top = np.clip(d / (rad * .9), 0, 1); h[ix] = np.maximum(h[ix], -deep * (1 - np.sqrt(np.clip(1 - (1 - top) ** 2, 0, 1)))) ; k[ix] = np.maximum(k[ix], m); gx[ix] += r.normal(0, tilt) * m; gy[ix] += r.normal(0, tilt) * m
    l = lum(c); h = h + k * ((l - G(l, 6)) * 9 + noise(r, H, W, .8, 40) * .22); return c, h, (gx, gy, np.where(k > .5, rough, .93) + noise(r, H, W, 1, 10) * .03), 1 - .11 * deep * (1 - k)
@surf
def paving():  # big slabs of mixed sizes in pale mortar, as in photos 12 and 40
    o = tex('paving'); W, H = 1760, 496; r = R('pave'); src = flatten(o[25:161, 60:520], 60); rects = []; x = 0; ws = []
    while sum(ws) < W: ws.append(r.uniform(120, 136) if len(ws) % 2 else r.uniform(270, 340))
    e = np.round(np.concatenate([[0], np.cumsum(ws)]) * W / sum(ws)).astype(int)
    for i, (a, b) in enumerate(zip(e[:-1], e[1:])):
        y0 = int(r.integers(0, H))
        if i % 2: rects += [(a, y0, b - a, 262), (a, y0 + 262, b - a, H - 262)]; continue
        c = np.round(np.array([0, r.uniform(.28, .36), r.uniform(.62, .70), 1]) * H).astype(int)
        for u, v in zip(c[:-1], c[1:]): m = int((b - a) * r.choice([r.uniform(.36, .45), r.uniform(.55, .64)])); rects += [(a, y0 + u, m, v - u), (a + m, y0 + u, b - a - m, v - u)]
    c, h, ro, ao = relay('paving', cv2.resize(src, None, fx=1.54, fy=1.54, interpolation=cv2.INTER_CUBIC), W, H, None, rects, 9, (.74, .71, .66), 4, .010, .72, .07, deep=2, rag=.14); c = c * (o[:, 60:-60].mean((0, 1)) / c.mean((0, 1))) * np.where(ao < .9, 1.06, 1)[..., None]; save('paving', h, (4.4, 1.24), ro, ao, c)
@surf
def gpaver():  # a plain grid of small blocks, some of them dark
    o = tex('gpaver'); W, H = 774, 1368; src = rs(flatten(o[:900, 60:512], 170), 400, 796); rects = [(i * 86, j * 57, 86, 57) for j in range(24) for i in range(9)]
    c, h, ro, ao = relay('gpaver', src, W, H, None, rects, 3, (.36, .34, .28), 5, .014, .78, .08, deep=4, dark=.09); save('gpaver', h, (.9, 1.6), ro, ao, match(c, o[:, 90:-90]))
@surf
def drive():  # herringbone blocks, 20 x 10 cm. The original picture left holes in the pattern.
    n = 1024; r = R('drive'); k = np.zeros((n, n), np.float32); tx, ty = np.zeros((n, n)), np.zeros((n, n)); c = np.zeros((n, n, 3), np.float32) + .40
    for j in range(16):
        for i in range(16):
            m = (i - j) % 4
            if m not in (0, 3): continue
            w, hh = (128, 64) if m == 0 else (64, 128); y, x = np.mgrid[0:hh, 0:w]; d = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, hh - 1 - y)); ix = np.ix_((j * 64 + np.arange(hh)) % n, (i * 64 + np.arange(w)) % n); k[ix] = np.clip((d - 1.5) / 6, 0, 1); tx[ix] = r.normal(0, .012); ty[ix] = r.normal(0, .012)
            c[ix] = np.where(np.clip(d - 1.5, 0, 1)[..., None] > 0, .675 + r.normal(0, .035), c[ix])
    top = np.sqrt(np.clip(1 - (1 - k) ** 2, 0, 1)); g = noise(r, n, n, .6, 60); c = c * (1 + noise(r, n, n, 1.5, 3) * .05 + g * .03)[..., None]
    save('drive', top * 4 + g * .22 * (k > 0), (1.6, 1.6), (tx * (k > 0), ty * (k > 0), .80 + g * .03), ao=.55 + .45 * np.clip(k * 1.6, 0, 1), color=c)
@surf
def speck(): N = 512; r = R('speck'); g = noise(r, N, N, .3, 60); save('speck', noise(r, N, N, 1.9, 2, 10) * .25 + g * .02, (1, 1), .30 + noise(r, N, N, 1.4, 3) * .05 + g * .02)
@surf
def soil(): N = 512; r = R('soil'); g = noise(r, N, N, 1.1, 6); save('soil', g * 6, (1, 1), .95 + g * .02, ao=np.clip(.85 + g * .18, .35, 1))

# ---------- fabric ----------
def weave(r, H, W, tx, ty, slub=.25):
    """Plain weave: tx, ty threads across the tile. Returns height 0..1 and a per-thread tone."""
    wx = noise(r, H, W, 1.4, 3, 40) * .10; x = np.arange(W)[None] / W * tx + wx; y = np.arange(H)[:, None] / H * ty + noise(r, H, W, 1.4, 3, 40) * .10
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int); a = np.sin((x % 1) * np.pi); b = np.sin((y % 1) * np.pi); over = (ix + iy) % 2; tw = r.normal(0, 1, tx + 4); th = r.normal(0, 1, ty + 4); slx = noise(r, H, W, .9, 3, ax=.6, ay=.1); sly = noise(r, H, W, .9, 3, ax=.1, ay=.6)
    warp = a * (.45 + .55 * np.sin((y % 1) * np.pi)); weft = b * (.45 + .55 * np.sin((x % 1) * np.pi)); h = np.where(over == 0, np.maximum(warp, weft * .35), np.maximum(weft, warp * .35)); tone = np.where(over == 0, tw[ix % tx] * .6 + slx, th[iy % ty] * .6 + sly) * slub
    return h.astype(np.float32), tone.astype(np.float32)
def creases(r, H, W, n=34, ang=0., spread=.7, size=(.16, .5), wd=(.006, .02)):
    """Cloth folds: long soft ridges that fade out at both ends, about 1 high. Sizes are fractions of the tile height."""
    h = noise(r, H, W, 2.2, 1, 9) * .35; y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    for _ in range(n):
        a = ang + r.normal(0, spread); L, w = r.uniform(*size) * H, r.uniform(*wd) * H; dx = (x - r.random() * W + W / 2) % W - W / 2; dy = (y - r.random() * H + H / 2) % H - H / 2
        u = dx * np.cos(a) + dy * np.sin(a); v = -dx * np.sin(a) + dy * np.cos(a); v = v - r.uniform(-.5, .5) * u * u / L; k = np.exp(-(u / (L * .5)) ** 2 * 2); s = w * (1 + 1.2 * np.abs(u) / L)
        h += k * r.uniform(.3, 1) * (np.exp(-np.abs(v / s) ** 1.6) - .45 * np.exp(-((v - 2.4 * s) / (1.8 * s)) ** 2))
    return h.astype(np.float32)
@surf
def linen():
    N = 1024; r = R('linen'); o = rs(tex('linen'), N, N); base = o.mean((0, 1)) + (G(o, 30) - o.mean((0, 1))) * .3; h, t = weave(r, N, N, 176, 176); c = base * (.86 + .20 * h + t * .13)[..., None]
    save('linen', h * 1.0 + t * .2, (.6, .6), .86 - h * .08, ao=.62 + .38 * h, color=c * (o.mean((0, 1)) / c.mean((0, 1))))
@surf
def bedding():
    N = 1024; r = R('bedding'); f = creases(r, N, N, 46, .3, .8); save('bedding', f * 3.8 + noise(r, N, N, .4, 200, 420) * .03, (1.2, 1.2), .80 + noise(r, N, N, 1.4, 4) * .02, ao=np.clip(.94 + G(f, 2) * .05, .8, 1))
@surf
def runner():
    W, H = 1536, 410; o = tex('leaf'); r = R('runner'); c = match(quilt(r, o[:205, :768], H, W, 110, 36, 700), o); f = creases(r, H, W, 40, 0, .5, (.4, 1.4), (.012, .04)); g = noise(r, H, W, .3, 200); c = c * (1 + g * .02)[..., None]
    save('runner', f * 3.5 + g * .05, (2.7, .72), .82 + g * .01, ao=np.clip(.94 + f * .04, .8, 1), color=c)
@surf
def green():
    o = tex('green'); N = 720; r = R('green'); l = lum(o); d = crevice(l, 9); save('green', G(d, 1.0) * 5 + creases(r, N, N, 16, .8, 1, (.2, .5), (.02, .05)) * 2, (.42, .42), .84 - n01(d) * .08, ao=np.clip(.92 + G(d, 1) * .8, .5, 1))
def cushion(name, src, W, H, size, qw, qh, B):
    o = tex(src); r = R(name); q = o[:o.shape[0] // 2, :o.shape[1] // 2]; c = match(quilt(r, cv2.resize(q, (qw, qh), interpolation=cv2.INTER_CUBIC), H, W, B, B // 3, 300), o); h, t = weave(r, H, W, W // 6, H // 6); f = creases(r, H, W, 18, .8, 1, (.2, .5), (.02, .05))
    save(name, h * .55 + f * 3, size, .74 - h * .10, ao=.72 + .28 * h, color=c * (.93 + .12 * h + t * .05)[..., None])
@surf
def pilT(): cushion('pilT', 'pilT', 600, 540, (.5, .45), 330, 300, 170)
@surf
def pilP(): cushion('pilP', 'pilP', 480, 800, (.42, .7), 240, 400, 170)
@surf
def curtain():
    N = 768; r = R('curtain'); h, t = weave(r, N, N, 128, 128); o = rs(tex('curtain'), N, N); save('curtain', h * .8 + t * .2, (.6, .6), .85 - h * .07, ao=.72 + .28 * h, color=o * (.92 + .13 * h + t * .06)[..., None])
@surf
def canvas(): N = 512; r = R('canvas'); h, t = weave(r, N, N, 96, 96); save('canvas', h * .35, (.25, .25), .80 - h * .06, ao=.8 + .2 * h)
@surf
def rug():
    N = 512; r = R('rug'); y = np.arange(N)[:, None]; rib = (.5 + .5 * np.sin(y * 2 * np.pi / 12)).repeat(N, 1).astype(np.float32); g = noise(r, N, N, .5, 40); save('rug', rib * 2.4 + g * .5, (.3, .3), .93 + g * .01, ao=.5 + .5 * rib)
@surf
def cane():
    n = 512; k = n // 8; y, x = np.mgrid[0:n, 0:n]; hole = np.hypot(x % k - k / 2 + .5, y % k - k / 2 + .5) - k * .27; m = np.clip(hole / 3, 0, 1); s = np.maximum(np.cos((x + y) * 2 * np.pi / k), np.cos((x - y) * 2 * np.pi / k)); r = R('cane'); f = noise(r, n, n, .6, 30)
    h = (m * (1.1 + .35 * np.abs(s)) + f * .02).astype(np.float32); save('cane', G(h, 1.3), (.12, .12), .46 + f * .02 + (1 - m) * .4, ao=np.clip(.35 + .65 * np.clip(hole / 9, 0, 1), 0, 1))

@surf
def wicker():  # rattan lamps, 12 cm
    N = 512; r = R('wicker'); h, t = weave(r, N, N, 12, 12); save('wicker', h * 1.6 + noise(r, N, N, .8, 30, ax=1, ay=1) * .03, (.12, .12), .62 - h * .16, ao=.35 + .65 * h)

# ---------- metal ----------
@surf
def steel(): N = 512; r = R('steel'); b = noise(r, N, N, .15, 8, ax=1., ay=.012); save('steel', b * .010, (1, 1), .26 + b * .022 + noise(r, N, N, 1.8, 2) * .035)
@surf
def powder(): N = 512; r = R('powder'); g = noise(r, N, N, .3, 60, 200); save('powder', g * .008, (.25, .25), .42 + g * .02)

if __name__ == '__main__':
    for n in sys.argv[1:] or S: S[n]()
    print('total', sum(os.path.getsize(OUT + f) for f in os.listdir(OUT)) // 1024, 'KB')
