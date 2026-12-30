#!/usr/bin/env python3
"""Works out the size of the villa and where each photo was taken, from points marked in the photos.

    python measure.py solve PROJECT                       PROJECT/measure.json -> PROJECT/measured.json + PROJECT/work/measure/*.jpg (overlays to look at)
    python measure.py on PROJECT PHOTO u v y=0 [...]      where a pixel lies on a known plane: x=, y= or z= a number or a name from "sizes"
    python measure.py meet PROJECT PHOTO:u,v PHOTO:u,v    where one thing seen in two or more photos is in the room
    python measure.py flat PROJECT PHOTO out.jpg "x y z" "x y z" "x y z" [pixels per metre]   straightens a wall or table top: top left, top right, bottom left

measure.json:
  {"sizes":  {"W": 5.0, "D": 4.2, "H": 2.8, "sill": 0.9},          names you choose, each with a guess in metres
   "known":  {"bed1 - bed0": [1.83, 0.02], "H": [2.8, 0.15]},      things whose real size is known: [metres, how sure in metres]
   "photos": {"07-living-room": {"points": [["0 H -D", 812, 143], ["W 0 -D", 1604, 1210]]}}}
A point is "x y z" (sums of names and numbers, no spaces inside one of them) and its pixel in that photo. x east, y up, z south, in metres.
A photo needs 5 points or more that are not all on one wall. "at": [x, y, z, yaw] is an optional guess (yaw 0 looks to -z, 90 looks to -x).
"wide": true for an obvious ultra-wide photo. "stretch": true for a photo that was cropped off-centre or corrected (weaker, use only if needed).
"""
import ast, concurrent.futures as cf, json, os, sys
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
from scipy.optimize import least_squares

OPS = {ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b, ast.Mult: lambda a, b: a * b, ast.Div: lambda a, b: a / b}
def parse(s):
    try: return ast.parse(s.strip(), mode='eval').body
    except SyntaxError: raise SystemExit(f'Cannot read "{s}": use names, numbers and + - * /')
def value(n, p):
    if isinstance(n, ast.Constant): return float(n.value)
    if isinstance(n, ast.Name):
        if n.id not in p: raise SystemExit(f'"{n.id}" is not in sizes')
        return p[n.id]
    if isinstance(n, ast.BinOp): return OPS[type(n.op)](value(n.left, p), value(n.right, p))
    if isinstance(n, ast.UnaryOp): return -value(n.operand, p) if isinstance(n.op, ast.USub) else value(n.operand, p)
    raise SystemExit('Only names, numbers and + - * / are allowed')
def triple(s):
    t = s.split()
    if len(t) != 3: raise SystemExit(f'"{s}" must be three parts: x y z')
    return [parse(q) for q in t]

LENS = 0.693  # focal length over the long side of a common listing photo (24 mm lens). f = 1 means exactly that.
def turn(c):
    cy, sy, cp, sp, cr, sr = np.cos(c[3]), np.sin(c[3]), np.cos(c[4]), np.sin(c[4]), np.cos(c[5]), np.sin(c[5])
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
def project(X, c, W, H):
    q = (X - c[:3]) @ turn(c); w = -q[:, 2]; near = np.maximum(w, .05); F = c[6] * LENS * max(W, H); s = c[7] if len(c) > 7 else 0
    out = np.stack([W / 2 + F * q[:, 0] / near, H / 2 + s * H - F * q[:, 1] / near], 1); out[:, 1] += np.minimum(w - .05, 0) * -4 * F; return out  # behind the camera costs a lot, and more the further behind
def ray(c, W, H, u, v):
    F = c[6] * LENS * max(W, H); s = c[7] if len(c) > 7 else 0; d = turn(c) @ np.array([(u - W / 2) / F, -(v - H / 2 - s * H) / F, -1]); return np.array(c[:3]), d / np.linalg.norm(d)

class Job:
    def __init__(self, root):
        self.root = root; J = json.load(open(os.path.join(root, 'measure.json'))); self.names = list(J['sizes']); self.first = np.array([float(J['sizes'][n]) for n in self.names]); self.known = [(k, parse(k), *map(float, v)) for k, v in J.get('known', {}).items()]; self.ph = {}
        for name, o in J['photos'].items():
            f = find(root, name); W, H = size(f); pts = [p for p in o['points'] if p[1] is not None]
            self.ph[name] = dict(file=f, W=W, H=H, k=1920 / max(W, H), text=[p[0] for p in pts], at=[triple(p[0]) for p in pts], uv=np.array([[p[1], p[2]] for p in pts], float), guess=o.get('at'), wide=o.get('wide'), stretch=bool(o.get('stretch')))
            bad = [p for p in pts if not (-W < p[1] < 2 * W and -H < p[2] < 2 * H)]; bad and print(f'  ! {name}: outside the picture', bad)
            if len(pts) < 5: print(f'  ! {name}: only {len(pts)} points, 5 or more are needed for a safe answer')
    def world(self, name, x): p = dict(zip(self.names, x)); return np.array([[value(t, p) for t in q] for q in self.ph[name]['at']])
    def camera(self, name, x, c):  # pixel errors (as in a 1920 picture) and gentle rules: level, usual lens, eye height
        o = self.ph[name]; e = (project(self.world(name, x), c, o['W'], o['H']) - o['uv']) * o['k']; f0, sf = (.62, .12) if o['wide'] else (1.0, .22)
        return e, [np.log(max(c[6], .05) / f0) / sf, c[5] / .05, c[4] / .35, (c[1] - 1.45) / .5] + ([c[7] / .1] if o['stretch'] else [])
def find(root, name):
    d = os.path.join(root, 'photos'); hit = [f for f in sorted(os.listdir(d)) if os.path.splitext(f)[0] == name or f == name] or [f for f in sorted(os.listdir(d)) if f.startswith(name + '-') or f.startswith(name + '.')]
    if not hit: raise SystemExit(f'No photo called {name}')
    return os.path.join(d, hit[0])
def size(f):
    from PIL import Image
    return Image.open(f).size

def alone(a):
    """One camera from many starting places, with the sizes held still, so no guess is needed."""
    J, name, x, seed = a; X = J.world(name, x); mid = X.mean(0); r = max(2., np.ptp(X, 0).max() * .8); o = J.ph[name]; best = None
    starts = [seed] if seed is not None else [[*o['guess'][:3], np.radians(o['guess'][3])]] if o['guess'] else [[mid[0] + r * d * np.sin(t), 1.5, mid[2] + r * d * np.cos(t), t] for t in np.linspace(0, 2 * np.pi, 12, endpoint=False) for d in (.45, 1.1)]
    def f(c): e, soft = J.camera(name, x, c); return np.concatenate([(e / 8).ravel(), soft])
    for s in starts:
        c0 = np.array(s if seed is not None else [*s, -.05, 0, .62 if o['wide'] else 1.] + ([0.] if o['stretch'] else []), float)
        try: q = least_squares(f, c0, loss='soft_l1', x_scale='jac', max_nfev=80)
        except ValueError: continue
        if best is None or q.cost < best.cost: best = q
    return name, best.x, best.cost
def solve(root):
    J = Job(root); ns = list(J.ph); n = len(J.names); x = J.first.copy(); cams = {}
    with cf.ProcessPoolExecutor() as ex:
        for round_ in range(3):
            for name, c, _ in ex.map(alone, [(J, k, x, None if round_ < 2 else cams[k]) for k in ns]): cams[name] = c
            at, z = {}, [x]; i = n
            for k in ns: at[k] = slice(i, i + len(cams[k])); i += len(cams[k]); z.append(cams[k])
            z = np.concatenate(z); rows = []; m = 0  # which numbers each row depends on: makes it fast with many photos
            for k in ns: q = len(J.ph[k]['uv']) * 2 + (5 if J.ph[k]['stretch'] else 4); rows.append((m, m + q, at[k])); m += q
            total = m + len(J.known) + n; S = np.zeros((total, len(z)), int); S[:, :n] = 1
            for a, b, sl in rows: S[a:b, sl] = 1
            def f(z):
                r = []; p = dict(zip(J.names, z[:n]))
                for k in ns: e, soft = J.camera(k, z[:n], z[at[k]]); r += [(e / 8).ravel(), soft]
                r.append([(value(t, p) - v) / s for _, t, v, s in J.known]); r.append((z[:n] - J.first) / 1.5); return np.concatenate([np.asarray(q, float) for q in r])
            from scipy.sparse import csr_matrix
            s = least_squares(f, z, loss='soft_l1', x_scale='jac', max_nfev=150, jac_sparsity=csr_matrix(S)) if len(z) > 60 else least_squares(f, z, loss='soft_l1', x_scale='jac', max_nfev=200)
            x = s.x[:n]; cams = {k: s.x[at[k]] for k in ns}
    p = dict(zip(J.names, map(float, x))); seen = {k: 0 for k in J.names}
    for k in ns:
        for q in J.ph[k]['at']:
            for t in {m.id for a in q for m in ast.walk(a) if isinstance(m, ast.Name)}: seen[t] += 1
    print('sizes in metres (how many marked points use it):'); print('  ' + ', '.join(f'{k} {v:.3f} ({seen[k]})' for k, v in p.items()))
    loose = [k for k in J.names if seen[k] < 2 and not any(k in {m.id for m in ast.walk(t) if isinstance(m, ast.Name)} for _, t, *_ in J.known)]; loose and print('  ! seen fewer than two times, so mostly your guess:', ', '.join(loose))
    if not J.known: print('  ! nothing in "known": the shape is right but the scale is only a guess')
    for k, t, v, s in J.known:
        if abs(value(t, p) - v) > 2 * s: print(f'  ! {k} came out {value(t, p):.3f}, expected {v}')
    out = {}
    for k in ns:
        o, c = J.ph[k], cams[k]; e = np.linalg.norm(J.camera(k, x, c)[0], axis=1); worst = [(o['text'][i], round(float(e[i]))) for i in np.argsort(-e) if e[i] > max(14, 3 * np.median(e))][:4]
        inside = c[1] > .3; print(f"  {k}: error {np.median(e):.1f} px, worst {e.max():.0f}; at x {c[0]:.2f} y {c[1]:.2f} z {c[2]:.2f}, yaw {np.degrees(c[3]) % 360:.0f}, pitch {np.degrees(c[4]):.0f}, lens {c[6]:.2f}" + (f'   <- check {worst}' if worst else '') + ('' if inside else '   <- camera under the floor?'))
        out[k] = dict(x=float(c[0]), y=float(c[1]), z=float(c[2]), yaw=float(np.degrees(c[3]) % 360), pitch=float(np.degrees(c[4])), roll=float(np.degrees(c[5])), f=float(c[6]), shift=float(c[7]) if len(c) > 7 else 0., w=o['W'], h=o['H'], error=round(float(np.median(e)), 1)); draw(J, k, x, c)
    json.dump(dict(sizes={k: round(v, 3) for k, v in p.items()}, cameras=out), open(os.path.join(root, 'measured.json'), 'w'), indent=1); print('measured.json written; overlays in work/measure (green: your mark, red: where the solution puts it)')
def draw(J, k, x, c):
    from PIL import Image, ImageDraw, ImageFont
    o = J.ph[k]; im = Image.open(o['file']).convert('RGB'); d = ImageDraw.Draw(im); q = project(J.world(k, x), c, o['W'], o['H']); r = 7 / o['k']; font = ImageFont.load_default(18 / o['k'])
    for t, a, b in zip(o['text'], o['uv'], q):
        d.line([*a, *b], 'red', max(1, int(2 / o['k']))); d.ellipse([a[0] - r, a[1] - r, a[0] + r, a[1] + r], outline='lime', width=max(2, int(3 / o['k']))); d.ellipse([b[0] - r / 2, b[1] - r / 2, b[0] + r / 2, b[1] + r / 2], fill='red'); d.text((a[0] + r, a[1] + r), t, 'yellow', font, stroke_width=2, stroke_fill='black')
    os.makedirs(os.path.join(J.root, 'work/measure'), exist_ok=True); im.thumbnail((1600, 1600)); im.save(os.path.join(J.root, 'work/measure', k + '.jpg'), quality=85)
def load(root):
    M = json.load(open(os.path.join(root, 'measured.json')))
    def cam(name):
        k = name if name in M['cameras'] else next((q for q in M['cameras'] if q.startswith(name + '-')), None)
        if not k: raise SystemExit(f'{name} is not in measured.json')
        c = M['cameras'][k]; return k, [c['x'], c['y'], c['z'], *np.radians([c['yaw'], c['pitch'], c['roll']]), c['f'], c['shift']], c['w'], c['h']
    return M['sizes'], cam
if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) < 2: raise SystemExit(__doc__)
    if a[0] == 'solve': solve(a[1]); raise SystemExit
    sizes, cam = load(a[1])
    if a[0] == 'on':
        _, c, W, H = cam(a[2]); rest = a[3:]
        for u, v, pl in zip(rest[::3], rest[1::3], rest[2::3]): ax, val = pl.split('='); i = 'xyz'.index(ax); o, d = ray(c, W, H, float(u), float(v)); t = (value(parse(val), sizes) - o[i]) / d[i]; print(u, v, pl, '->', *np.round(o + d * t, 3), '' if t > 0 else ' ! behind the camera')
    elif a[0] == 'meet':
        A, B, L = np.zeros((3, 3)), np.zeros(3), []
        for s in a[2:]: k, uv = s.rsplit(':', 1); _, c, W, H = cam(k); o, d = ray(c, W, H, *map(float, uv.split(','))); P = np.eye(3) - np.outer(d, d); A += P; B += P @ o; L.append((k, P, o))
        X = np.linalg.solve(A, B); print('->', *np.round(X, 3), ' misses in cm:', {k: round(float(np.linalg.norm(P @ (X - o))) * 100, 1) for k, P, o in L})
    elif a[0] == 'flat':
        import cv2
        k, c, W, H = cam(a[2]); p0, p1, p2 = (np.array([value(t, sizes) for t in triple(s)]) for s in a[4:7]); ppm = float(a[7]) if len(a) > 7 else 300; w, h = (int(round(np.linalg.norm(p - p0) * ppm)) for p in (p1, p2)); u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
        q = project((p0 + u[..., None] * (p1 - p0) + v[..., None] * (p2 - p0)).reshape(-1, 3), np.array(c), W, H).reshape(h, w, 2).astype(np.float32); cv2.imwrite(a[3], cv2.remap(cv2.imread(find(a[1], k)), q[..., 0], q[..., 1], cv2.INTER_LANCZOS4, borderValue=(255, 0, 255))); print(a[3], w, 'x', h)
    else: raise SystemExit(__doc__)
