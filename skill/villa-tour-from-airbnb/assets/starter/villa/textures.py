"""Surface recipes. Each one draws a seamless picture at true size, plus relief and roughness maps, and registers the material with kit.py.

Colours are (r, g, b) 0..255 as picked in a photo on an evenly lit patch. Sizes are metres. Everything is seeded by the name, so it never changes
between runs. Extra keywords go to the tour (see references/build.md): round, vary, relief, bump, tint, polish, mirror, weather, seam.
"""
import os, json, zlib, functools, numpy as np, cv2
import kit
from kit import WORK, srgb, material

TEX, PBR = os.path.join(WORK, 'tex'), os.path.join(WORK, 'pbr'); os.makedirs(TEX, exist_ok=True); os.makedirs(PBR, exist_ok=True)
FABRIC = dict(fabric=1, relief=1.1, sheen=.35, ao=.6, vary=.02)

# ---------- tools ----------
def rng(n): return np.random.default_rng(zlib.crc32(n.encode()))
def G(a, s):  # blur that wraps round the edges
    s = s if isinstance(s, tuple) else (s, s); p = int(max(s) * 3) + 1; p = min(p, min(a.shape[:2])); b = cv2.copyMakeBorder(a.astype(np.float32), p, p, p, p, cv2.BORDER_WRAP); return cv2.GaussianBlur(b, (0, 0), max(s[1], .01), sigmaY=max(s[0], .01))[p:-p, p:-p]
def noise(r, h, w, beta=1.6, lo=0, hi=1e9, ax=1., ay=1.):
    """Seamless noise, unit strength. beta: 2 soft clouds, .4 fine grit. lo, hi: smallest and largest number of waves per tile. ax, ay stretch it."""
    fy = np.fft.fftfreq(h)[:, None] * h * ay; fx = np.fft.rfftfreq(w)[None] * w * ax; f = np.hypot(fx, fy); f[0, 0] = 1; A = f ** -beta * (f >= lo) * (f <= hi); A[0, 0] = 0; a = np.fft.irfft2(np.fft.rfft2(r.normal(size=(h, w))) * A, (h, w)); return (a / (a.std() + 1e-9)).astype(np.float32)
def n01(a, lo=2, hi=98): p, q = np.percentile(a, [lo, hi]); return np.clip((a - p) / (q - p + 1e-9), 0, 1).astype(np.float32)
def rgb(c): return np.array(c, np.float32) / 255
def lum(c): return c @ np.array([.3, .59, .11], np.float32)
def pixels(size, px): k = px / max(size); return max(64, int(round(size[0] * k))), max(64, int(round(size[1] * k)))
def write(name, size, color=None, height=None, rough=.6, ao=None, slope=None, q=84):
    """color: rows from top to bottom, 0..1. height: millimetres. rough, ao: 0..1."""
    if color is not None: cv2.imwrite(f'{TEX}/{name}.png', np.clip(color[:, :, ::-1] * 255 + .5, 0, 255).astype(np.uint8))
    H, W = height.shape; mx, my = size[0] * 1000 / W, size[1] * 1000 / H; gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * mx); gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * my)
    if slope is not None: gx, gy = gx + slope[0], gy + slope[1]
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); one = np.ones_like(height); o = np.stack([one if ao is None else ao, np.clip(rough * one, .03, 1), one * 0], -1).astype(np.float32)
    if W * H > 3e5: o = cv2.resize(o, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    for f, a, k in (('_n', n * .5 + .5, q), ('_o', o, 80)): cv2.imwrite(f'{PBR}/{name}{f}.webp', np.clip(a[:, :, ::-1] * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, k])
CACHE = f'{TEX}/drawn.json'; DRAWN = json.load(open(CACHE)) if os.path.exists(CACHE) else {}; CODE = zlib.crc32(open(__file__, 'rb').read())
def done(name, size, rough, look, tex=True, color=None, set=None):
    d = dict(name=name, color=color, rough=float(rough), tex=name if tex else None, size=list(size), **{'set': set or name, **look}); material(**d); return d
def recipe(fn):  # a picture is only drawn again when its recipe changes
    @functools.wraps(fn)
    def run(name, *a, **k):
        key = f'{fn.__name__}{a}{sorted(k.items())}{CODE}'
        if DRAWN.get(name, [0])[0] == key: return material(**DRAWN[name][1])
        DRAWN[name] = [key, fn(name, *a, **k)]; json.dump(DRAWN, open(CACHE, 'w'))
    return run

# ---------- hard floors and walls ----------
def cells(h, w, nx, ny, bond, line):
    """nx by ny tiles: soft distance to the joint, and the tile numbers. bond: part of a tile each next row is shifted."""
    y = np.arange(h)[:, None] / h * ny; j = np.floor(y).astype(int); x = np.arange(w)[None] / w * nx + (j * bond) % 1; i = np.floor(x).astype(int) % nx; fx, fy = x % 1, y % 1; d = np.minimum(np.minimum(fx, 1 - fx) * w / nx, np.minimum(fy, 1 - fy) * h / ny); return np.clip((d - line * .5) / max(line * .6, 1), 0, 1).astype(np.float32), i, np.broadcast_to(j, (h, w))
@recipe
def tiles(name, colors, tile=(.6, .6), n=(4, 4), grout=(120, 115, 108), joint=2.5, bond=0, rough=.36, tone=.018, cloud=.035, depth=1.2, uneven=.0022, px=1024, **look):
    """Any laid tile: porcelain floor, bathroom wall, subway (bond=.5), pool mosaic (several colours, tile=(.05, .05), n=(20, 20), uneven=.016), paving slabs (rough=.8).
    colors: one colour or a list. n: tiles before the picture repeats. joint: width in mm."""
    size = (tile[0] * n[0], tile[1] * n[1]); W, H = pixels(size, px); r = rng(name); cs = [rgb(c) for c in (colors if isinstance(colors[0], (list, tuple)) else [colors])]; k, i, j = cells(H, W, *n, bond, max(1.2, joint / 1000 * W / size[0]))
    pick = r.integers(0, len(cs), (n[1], n[0])); c = np.array(cs)[pick][j, i] * (1 + r.normal(0, tone, (n[1], n[0]))[j, i])[..., None]; cl = noise(r, H, W, 1.3, 4, 240) * cloud + noise(r, H, W, 1.7, 3, 40, ax=.5) * cloud * .6; c = c * (1 + cl)[..., None]; c = c * k[..., None] + rgb(grout) * (1 - k[..., None])
    t = r.normal(0, uneven, (2, n[1], n[0])); write(name, size, c.astype(np.float32), k * depth + noise(r, H, W, 1.9, 4) * .06 + noise(r, H, W, .6, 60) * (.012 if rough < .6 else .10), np.where(k > .5, rough + cl * 1.2, .85), .84 + .16 * k, (t[0][j, i] * k, t[1][j, i] * k)); return done(name, size, rough, dict(tiles=list(n), relief=1.4, vary=.05, **look))
@recipe
def wood(name, color, size=(1.6, .8), grain='u', planks=0, contrast=1., rough=.42, gap=2, px=1024, dark=None, **look):
    """Wood with its grain along u (sideways) or v (upwards). planks: boards across the picture, 0 for one piece. contrast: .6 for pale oak, 1.4 for walnut or teak."""
    s = size if grain == 'u' else size[::-1]; W, H = pixels(s, px); r = rng(name); n = max(1, planks); base = np.zeros((H, W), np.float32); tone = np.zeros((H, W), np.float32); edge = np.ones((H, W), np.float32)
    for b in range(n):
        y0, y1 = b * H // n, (b + 1) * H // n; h = y1 - y0; y = (np.arange(h)[:, None] / h - .5); x = np.arange(W)[None] / W; warp = noise(r, h, W, 2.2, 1, 7, ax=1, ay=.7) * .10; c0 = r.uniform(-.3, .3); rings = np.sin((np.abs(y - c0 + warp) ** .8) * (16 if n > 1 else 46) * (h / H * n) ** .5 * 2 + r.uniform(0, 6)); fine = noise(r, h, W, .75, 6, ax=9, ay=.35)
        base[y0:y1] = rings * .42 + fine * .5 + noise(r, h, W, 1.5, 1, 12, ax=2, ay=1) * .5; tone[y0:y1] = r.normal(0, .07) if n > 1 else 0
        if n > 1: q = np.minimum(np.arange(h), h - 1 - np.arange(h)); edge[y0:y1] = np.clip((q / (gap / 1000 / 2 * H / s[1]) - .5), 0, 1)[:, None]
    g = n01(base, 1, 99); hi = rgb(color); lo = rgb(dark) if dark else hi * np.array([.55, .48, .42], np.float32); t = np.clip((1 - g) * .55 * contrast, 0, 1)[..., None]; c = (hi * 1.12 * (1 - t) + lo * t) * (1 + tone)[..., None]; c = c * (hi.mean() / c.mean()); c = c * (.35 + .65 * edge)[..., None]; h = g * .16 * contrast - (1 - edge) * 1.1; ro = rough + (1 - g) * .16 - .05; ao = .5 + .5 * edge
    if grain == 'v': c, h, ro, ao = (np.rot90(a).copy() for a in (c, h, ro, ao))
    write(name, size, c.astype(np.float32), h.astype(np.float32), ro, ao); return done(name, size, rough, dict(bump=1.4, vary=.06, **look))
@recipe
def slats(name, color, pitch=.03, size=(.6, .6), upright=True, gap=.25, depth=6, px=512, **look):
    """Narrow battens or fluted panels, pitch metres apart."""
    n = max(1, round(size[0] / pitch)); W, H = pixels(size, px); r = rng(name); x = (np.arange(W) / W * n) % 1; p = np.where(x < gap, 0, np.sqrt(np.clip(1 - ((x - (1 + gap) / 2) / ((1 - gap) / 2)) ** 2, 0, 1)))[None].repeat(H, 0).astype(np.float32); f = noise(r, H, W, .9, 4, ax=1.5, ay=.1); c = rgb(color) * ((.4 + .6 * p ** .5) * (1 + f * .05))[..., None]
    a = (c, p * depth * .5 + f * .05, .5 + f * .03, .4 + .6 * p); a = a if upright else tuple(np.rot90(q).copy() for q in a); write(name, size, a[0].astype(np.float32), a[1], a[2], a[3]); return done(name, size, .5, dict(relief=.9, vary=.04, **look))
def trowel(r, h, w, n, metre):
    a = np.zeros((h, w), np.float32); y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    for _ in range(n): cx, cy, t, q, wd = r.random() * w, r.random() * h, r.random() * 6.28, r.uniform(.25, .6) * metre, r.uniform(.05, .11) * metre; dx = (x - cx + w / 2) % w - w / 2; dy = (y - cy + h / 2) % h - h / 2; ox, oy = dx + np.cos(t) * q, dy + np.sin(t) * q; d = (np.hypot(ox, oy) - q) / wd; e = np.abs((np.arctan2(oy, ox) - t + 3.1416) % 6.2832 - 3.1416); a += np.where(np.abs(d) < 1, d, 0) * np.clip(1.3 - e * 2.2, 0, 1) * r.uniform(.4, 1)
    return a
@recipe
def cement(name, color, size=(2.4, 2.4), cloud=.07, rough=.42, chips=None, px=1024, **look):
    """Polished cement, microcement, terrazzo (chips: a list of colours) or a plain stone worktop (cloud=.02, rough=.25)."""
    W, H = pixels(size, px); r = rng(name); t = trowel(r, H, W, 70, W / size[0]); a = noise(r, H, W, 1.55, 2); cloud = cloud * (.3 if chips else 1); c = rgb(color) * (1 + a * cloud + G(t, 1.2) * cloud * .6 + noise(r, H, W, 1, 14) * cloud * .2)[..., None]
    if chips:
        for q in range(int(size[0] * size[1] * 900)): cv2.ellipse(c, (int(r.integers(6, W - 6)), int(r.integers(6, H - 6))), (int(r.uniform(.002, .009) * W / size[0]) + 1, int(r.uniform(.002, .006) * W / size[0]) + 1), float(r.uniform(0, 180)), 0, 360, tuple(float(v) for v in rgb(chips[int(r.integers(len(chips)))]) * r.uniform(.85, 1.1)), -1, cv2.LINE_AA)
    write(name, size, c.astype(np.float32), G(t, 1.5) * .2 + noise(r, H, W, 1.7, 3) * .2, rough + (1 - n01(a)) * .18 - .06); return done(name, size, rough, dict(relief=2 if not chips else 1, bump=1.2, vary=.05, **look))
@recipe
def paint(name, color, finish='smooth', rough=.85, **look):
    """Flat painted walls and ceilings. finish: smooth, stucco (rough outside render) or cement (bare grey kerbs, pots)."""
    s = {'smooth': 'paint', 'stucco': 'stucco', 'cement': 'plaster'}[finish]; return done(name, (1, 1), rough, {**dict(rep=.5 if finish == 'cement' else 1, relief=1.5 if finish == 'smooth' else 1.2, vary=dict(smooth=.02, stucco=.04, cement=.08)[finish]), **({} if finish == 'smooth' else dict(weather=1)), **look}, tex=False, color=srgb(*color), set=s)
@recipe
def stone(name, colors, block=(.45, .25), n=(7, 7), rubble=.5, grout=(110, 104, 95), joint=14, rough=.78, depth=9, px=1536, **look):
    """Natural stone: garden walls (block about .4 x .25), crazy paving (block .5 x .5, depth=3), slate. rubble: 0 square blocks, 1 wild shapes."""
    size = (block[0] * n[0], block[1] * n[1]); W, H = pixels(size, px); r = rng(name); cs = [rgb(c) for c in (colors if isinstance(colors[0], (list, tuple)) else [colors])]; P = []
    for j in range(n[1]):
        for i in range(n[0]): P.append(((i + (j % 2) * .5 + r.uniform(-.38, .38) * rubble) % n[0], (j + r.uniform(-.32, .32) * rubble) % n[1]))
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); x = x / W * n[0] + noise(r, H, W, 1.6, 4) * .03; y = y / H * n[1] + noise(r, H, W, 1.6, 4) * .03; d1 = np.full((H, W), 9., np.float32); d2 = d1.copy(); who = np.zeros((H, W), int); e = 1.4 + 2.2 * (1 - rubble)
    for k, (px_, py_) in enumerate(P): dx = np.abs((x - px_ + n[0] / 2) % n[0] - n[0] / 2); dy = np.abs((y - py_ + n[1] / 2) % n[1] - n[1] / 2); d = (dx ** (e + .6) + dy ** (e + .6)) ** (1 / (e + .6)); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); who = np.where(m, k, who); d1 = np.where(m, d, d1)
    k = np.clip(((d2 - d1) * block[1] * 1000 - joint * .5) / (joint * .8), 0, 1); q = len(P); base = np.array(cs)[r.integers(0, len(cs), q)] * r.uniform(.78, 1.18, q)[:, None]; g = noise(r, H, W, 1.2, 8); c = base[who] * (1 + g * .10 + noise(r, H, W, .5, 80) * .05)[..., None]; c = c * k[..., None] + rgb(grout) * (1 - k[..., None]) * (1 + noise(r, H, W, .8, 40) * .08)[..., None]; h = np.sqrt(np.clip(1 - (1 - k) ** 2, 0, 1)) * depth + g * depth * .16 * k; t = r.normal(0, .05 if depth > 5 else .012, (2, q))
    write(name, size, c.astype(np.float32), h.astype(np.float32), rough + noise(r, H, W, 1, 20) * .03, np.clip(.45 + .55 * k, 0, 1), (t[0][who] * k, t[1][who] * k), q=74); return done(name, size, rough, dict(relief=1.2, vary=.08, weather=.6, **look))
@recipe
def ground(name, color, kind='grass', size=(1.2, 1.2), px=768, **look):
    """Under real grass blades (kind grass), soil, gravel or sand."""
    W, H = pixels(size, px); r = rng(name); g = noise(r, H, W, dict(grass=.6, soil=1.1, gravel=.9, sand=1.6)[kind], 6); f = noise(r, H, W, .3, 60); c = rgb(color) * (1 + g * dict(grass=.16, soil=.2, gravel=.22, sand=.05)[kind] + f * .10)[..., None]; write(name, size, np.clip(c, 0, 1).astype(np.float32), g * dict(grass=2, soil=5, gravel=6, sand=1)[kind], .93 + f * .02, np.clip(.86 + g * .16, .35, 1), q=72); return done(name, size, .95, dict(relief=.8, vary=.10, flat=1, **look))

# ---------- cloth and woven things ----------
def weave(r, H, W, tx, ty):
    x = np.arange(W)[None] / W * tx + noise(r, H, W, 1.4, 3, 40) * .10; y = np.arange(H)[:, None] / H * ty + noise(r, H, W, 1.4, 3, 40) * .10; ix, iy = np.floor(x).astype(int), np.floor(y).astype(int); a, b = np.sin((x % 1) * np.pi), np.sin((y % 1) * np.pi); over = (ix + iy) % 2; warp, weft = a * (.45 + .55 * b), b * (.45 + .55 * a); tw, th = r.normal(0, 1, tx), r.normal(0, 1, ty)
    return np.where(over == 0, np.maximum(warp, weft * .35), np.maximum(weft, warp * .35)).astype(np.float32), (np.where(over == 0, tw[ix % tx], th[iy % ty]) * .15 + noise(r, H, W, .9, 3) * .1).astype(np.float32)
def creases(r, H, W, n, size=(.16, .5), wd=(.006, .02)):
    h = noise(r, H, W, 2.2, 1, 9) * .35; y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    for _ in range(n): a = r.normal(.3, .8); L, w = r.uniform(*size) * H, r.uniform(*wd) * H; dx = (x - r.random() * W + W / 2) % W - W / 2; dy = (y - r.random() * H + H / 2) % H - H / 2; u = dx * np.cos(a) + dy * np.sin(a); v = -dx * np.sin(a) + dy * np.cos(a); v = v - r.uniform(-.5, .5) * u * u / L; k = np.exp(-(u / (L * .5)) ** 2 * 2); s = w * (1 + 1.2 * np.abs(u) / L); h += k * r.uniform(.3, 1) * (np.exp(-np.abs(v / s) ** 1.6) - .45 * np.exp(-((v - 2.4 * s) / (1.8 * s)) ** 2))
    return h.astype(np.float32)
@recipe
def fabric(name, color, kind='linen', stripe=None, size=None, px=None, **look):
    """kind: linen (sofas, cushions), bedding (smooth cotton with soft folds), curtain, rug (ribbed), velvet. stripe: (colour, width in metres)."""
    size = size or dict(linen=(.6, .6), bedding=(1.2, 1.2), curtain=(.6, .6), rug=(.3, .3), velvet=(.6, .6))[kind]; W, H = pixels(size, px or dict(bedding=1024, rug=512).get(kind, 768)); r = rng(name); c = np.ones((H, W, 3), np.float32) * rgb(color)
    if stripe: q = max(1, round(size[0] / stripe[1] / 2)); c = np.where((((np.arange(W) / W * q * 2) % 2) < 1)[None, :, None], c, rgb(stripe[0])).astype(np.float32)
    if kind == 'bedding': f = creases(r, H, W, 46); write(name, size, c, f * 3.8 + noise(r, H, W, .4, 200, 420) * .03, .8, np.clip(.94 + G(f, 2) * .05, .8, 1)); more = dict(FABRIC, relief=1.7)
    elif kind == 'rug': rib = np.broadcast_to(.5 + .5 * np.sin(np.arange(H)[:, None] * 2 * np.pi / 12), (H, W)).astype(np.float32); g = noise(r, H, W, .5, 40); write(name, size, c * (.72 + .3 * rib + g * .06)[..., None], rib * 2.4 + g * .5, .93, .5 + .5 * rib); more = dict(FABRIC, relief=.8, lie=1)
    elif kind == 'velvet': g = noise(r, H, W, 1.8, 2, 30); write(name, size, c * (1 + g * .05)[..., None], creases(r, H, W, 16) * 2, .75); more = dict(FABRIC, sheen=.8)
    else: h, t = weave(r, H, W, 128 if kind == 'linen' else 110, 128 if kind == 'linen' else 110); a = (.90 + .10 * h + t * .22); write(name, size, c * (a / a.mean())[..., None], h * .6 + t * .5 + creases(r, H, W, 8) * .8, .85 - h * .08, .66 + .34 * h, q=74); more = FABRIC
    return done(name, size, .95, {**more, 'nocast': 0, **look})
@recipe
def cane(name, color=(200, 165, 115), **look):
    n = 512; k = n // 8; y, x = np.mgrid[0:n, 0:n]; hole = np.hypot(x % k - k / 2 + .5, y % k - k / 2 + .5) - k * .27; m = np.clip(hole / 3, 0, 1).astype(np.float32); s = np.maximum(np.cos((x + y) * 2 * np.pi / k), np.cos((x - y) * 2 * np.pi / k)); r = rng(name); f = noise(r, n, n, .6, 30); c = (rgb(color) * m[..., None] + rgb((58, 40, 26)) * (1 - m[..., None])) * (1 + f * .04)[..., None]; write(name, (.12, .12), c.astype(np.float32), G((m * (1.1 + .35 * np.abs(s))).astype(np.float32), 1.3), .46 + (1 - m) * .4, np.clip(.35 + .65 * np.clip(hole / 9, 0, 1), 0, 1).astype(np.float32)); return done(name, (.12, .12), .6, dict(relief=1, **look))
@recipe
def wicker(name, color=(170, 110, 55), **look):
    """Rattan and seagrass: lamps, baskets, outdoor chairs."""
    n = 512; r = rng(name); h, t = weave(r, n, n, 12, 12); write(name, (.12, .12), (rgb(color) * (.6 + .5 * h + t)[..., None]).astype(np.float32), h * 1.6, .62 - h * .16, .35 + .65 * h); return done(name, (.12, .12), .6, dict(relief=1.1, noao=1, **look))

# ---------- straight from a photo ----------
@recipe
def photo(name, file, corners, size, repeat=False, rough=.8, shine=None, **look):
    """Cuts a flat thing out of a listing photo and straightens it. corners: its four corners in pixels, from top left clockwise. size: metres.
    repeat=False for one-off things (paintings, rugs, printed tiles). repeat=True flattens the light and mirrors the cut so that it tiles: fine for small areas,
    but on a big wall the mirror pattern shows, so prefer a recipe with the right colour there."""
    I = cv2.imread(file if os.path.isabs(file) else os.path.join(kit.ROOT, file)); assert I is not None, file; W, H = pixels(size, 768); c = cv2.warpPerspective(I, cv2.getPerspectiveTransform(np.float32(corners), np.float32([[0, 0], [W, 0], [W, H], [0, H]])), (W, H), flags=cv2.INTER_LANCZOS4)[:, :, ::-1].astype(np.float32) / 255
    if repeat: b = cv2.GaussianBlur(c, (0, 0), W / 6, borderType=cv2.BORDER_REFLECT); c = c / (b + .02) * c.mean((0, 1)); c = np.concatenate([c, c[:, ::-1]], 1); c = np.concatenate([c, c[::-1]], 0); size = (size[0] * 2, size[1] * 2)
    l = lum(c); d = l - G(l, 6); write(name, size, c, G(d, .8) * (4 if repeat else .5), rough, None if not repeat else np.clip(1 + np.minimum(d, 0) * 2, .5, 1)); return done(name, size, rough, dict(vary=.03 if repeat else 0, **look))
def pick(file, x, y, r=12):
    """The average colour round a point in a photo: tiles('floor', pick('villa/photos/07-living-room.jpg', 812, 1190)). Choose a spot in even light, not in sun or shadow."""
    I = cv2.imread(os.path.join(kit.ROOT, file)); a = np.median(I[y - r:y + r, x - r:x + r].reshape(-1, 3), 0)[::-1]; return tuple(int(v) for v in a)

# ---------- maps the plain-coloured materials share ----------
def stock():
    if os.path.exists(f'{PBR}/steel_o.webp'): return
    N = 1024; r = rng('paint'); write('paint', (1, 1), None, noise(r, N, N, .6, 90, 330) * .055 + noise(r, N, N, 2.2, 2, 12) * .10, .8 + noise(r, N, N, 1.2, 4) * .035)
    r = rng('stucco'); g = noise(r, N, N, .7, 40, 300); write('stucco', (1, 1), None, np.maximum(g, -.6) * .22 + noise(r, N, N, 2., 2, 14) * .22, .86 + g * .02, np.clip(1 + np.minimum(g, 0) * .1, .6, 1), q=72)
    r = rng('plaster'); g = noise(r, N, N, .8, 30); p = np.clip(noise(r, N, N, .2, 60, 240) - 2.2, 0, 1); write('plaster', (2, 2), None, g * .22 + noise(r, N, N, 1.9, 2, 20) * .8 - p * 2, .74 + g * .05, 1 - p * .6, q=72)
    N = 512; r = rng('canvas'); h, t = weave(r, N, N, 96, 96); write('canvas', (.25, .25), None, h * .35, .8 - h * .06, .8 + .2 * h)
    r = rng('powder'); g = noise(r, N, N, .3, 60, 200); write('powder', (.25, .25), None, g * .008, .42 + g * .02); r = rng('steel'); b = noise(r, N, N, .15, 8, ax=1., ay=.012); write('steel', (1, 1), None, b * .010, .26 + b * .022 + noise(r, N, N, 1.8, 2) * .035)
stock()
