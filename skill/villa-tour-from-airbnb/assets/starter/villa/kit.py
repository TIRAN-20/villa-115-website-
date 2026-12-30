"""Building kit: turns a short description of a villa into a Blender scene plus everything the web tour needs to know.

Coordinates are metres: x to the east, y up, z towards the south (on the plan: right and down). Ground floor finished level is y = 0.
Furniture functions put the origin on the floor, at the middle of the back; the piece faces +z. `ry` turns it, in degrees, anticlockwise
seen from above (90 faces +x, 180 faces -z, -90 faces -x). See references/build.md for the whole list.
"""
import bpy, bmesh, math, random, json, os
import numpy as np
from mathutils import Matrix, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
WORK = os.path.join(ROOT, 'work'); os.makedirs(WORK, exist_ok=True)
R = random.Random(7); pi = math.pi; rad = math.radians
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

L = dict(name='Villa', sun=[.30, .95, -.42], rooms=[], zones={}, spots=[], glass=[], mirrors=[], fans=[], tops=[], plan=[], water=None, door=None, start=None, main=None, lamps=[])
M = {}      # materials: name -> dict(tex, size, color, rough, metal, look)
OPS = []    # solids and carves, applied in order
BLOCK = []  # floor areas nobody can walk on

def villa(name, sun=None):
    L['name'] = name
    if sun: L['sun'] = list(sun)

# ---------- materials ----------
def material(name, color=None, rough=.6, metal=0, tex=None, size=(1, 1), both=False, **look):
    """color: linear RGB 0..1. tex: name of a picture in work/tex. size: metres covered by one repeat (width, height).
    look: how the tour treats it, see references/build.md (set, relief, bump, vary, tiles, round, fabric, sheen, weather, mirror, polish...)."""
    M[name] = dict(color=color, rough=rough, metal=metal, tex=tex, size=size, both=both, look=look)
def srgb(r, g, b):
    """Colour picked in a photo (0..255) to the linear value materials need."""
    f = lambda v: v / 255 / 12.92 if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4
    return (round(f(r), 4), round(f(g), 4), round(f(b), 4))
for n, c, r, m, k in (
    ('black', (.012, .012, .013), .38, .3, dict(set='powder', rep=4)), ('white', (.80, .80, .79), .6, 0, dict(set='powder', rep=4, cap=.8)), ('chrome', (.8, .8, .82), .08, 1, {}), ('steel', (.55, .55, .56), .28, 1, dict(set='steel', vary=.02)),
    ('ceramic', (.86, .86, .85), .08, 0, {}), ('plastic', (.82, .82, .81), .35, 0, dict(set='powder', rep=4, cap=.8)), ('screen', (.004, .004, .005), .08, 0, dict(noao=1, polish=.8)), ('grille', (.25, .25, .25), .5, 0, dict(set='powder', rep=4)),
    ('gold', (.75, .48, .14), .22, 1, {}), ('lampshade', (.62, .60, .55), .9, 0, dict(set='canvas', rep=4, noao=1, fabric=1, ao=.6)), ('lampbase', (.10, .12, .13), .7, 0, {}), ('fern', (.10, .22, .035), .6, 0, dict(nocast=1, flat=1)), ('darkleaf', (.045, .13, .03), .5, 0, dict(flat=1)),
    ('sheer', (.88, .88, .86), .95, 0, dict(set='canvas', rep=4, fabric=1, relief=1.1, sheen=.35, ao=.6, vary=.02, noao=1, flat=1, nocast=1)), ('frost', (.85, .9, .95), .6, 0, dict(noao=1, flat=1, nocast=1))):
    material(n, c, r, m, both=n in ('black', 'fern', 'darkleaf', 'sheer', 'frost', 'lampshade'), **k)
IM, MAT = {}, {}
def bmat(n):  # the Blender version of a material, used for the light bake
    if n in MAT: return MAT[n]
    d = M[n]; m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree; b = N.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = d['rough']; b.inputs['Metallic'].default_value = d['metal']
    if d['color']: b.inputs['Base Color'].default_value = (*d['color'], 1)
    if d['tex']:
        p = os.path.join(WORK, 'tex', d['tex'] + '.png')
        if d['tex'] not in IM: IM[d['tex']] = bpy.data.images.load(p)
        uv = N.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; x = N.nodes.new('ShaderNodeTexImage'); x.image = IM[d['tex']]; N.links.new(uv.outputs[0], x.inputs[0]); N.links.new(x.outputs[0], b.inputs['Base Color'])
    m.use_backface_culling = not d['both']; MAT[n] = m; return m

# ---------- drawing ----------
C = {}  # (kind, zone) -> bmesh. kind: lm has a lightmap (big flat things), vc has its light in the corners (furniture)
class Z: cur = ('vc', 'x'); mtx = Matrix(); local = False
def V(x, y, z): return Vector((x, -z, y))
def P(p): return V(*(Z.mtx @ Vector(p)))
def bm(m=None):
    if Z.cur not in C: b = bmesh.new(); b.loops.layers.uv.new('UVMap'); C[Z.cur] = (b, [])
    b, ms = C[Z.cur]
    if m is None: return b, ms, 0
    if m not in M: raise KeyError(f'No material called {m!r}. Add it with material() or a recipe from textures.py')
    if m not in ms: ms.append(m)
    return b, ms, ms.index(m)
class into:
    """with into('bed1'): furniture for that room.  with into('living', 'lm'): big flat pieces (island, built-in units)."""
    def __init__(s, zone, kind='vc'): s.n = (kind, zone)
    def __enter__(s): s.o = Z.cur; Z.cur = s.n
    def __exit__(s, *a): Z.cur = s.o
def flat(): return into(Z.cur[1], 'lm' if Z.cur[0] != 'door' else 'door')
class at:
    """with at(x, y, z, ry): draw as if (x, y, z) was the origin. Angles in degrees."""
    def __init__(s, x=0, y=0, z=0, ry=0, rx=0, rz=0): s.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rad(ry), 4, 'Y') @ Matrix.Rotation(rad(rx), 4, 'X') @ Matrix.Rotation(rad(rz), 4, 'Z')
    def __enter__(s): s.o = (Z.mtx, Z.local); Z.mtx = Z.mtx @ s.m; Z.local = True
    def __exit__(s, *a): Z.mtx, Z.local = s.o
def flatuv(p, ax, s): u = (p[2], p[1]) if ax == 0 else (p[0], p[2]) if ax == 1 else (p[0], p[1]); return u[0] / s[0], u[1] / s[1]
def face(pts, m, uvs=None, smooth=False):
    """One flat face. Corners anticlockwise seen from the front."""
    b, ms, i = bm(m); vs = [b.verts.new(P(p)) for p in pts]; f = b.faces.new(vs); f.material_index = i; f.smooth = smooth; s = M[m]['size']
    if uvs is None: n = (Vector(pts[1]) - Vector(pts[0])).cross(Vector(pts[2]) - Vector(pts[0])); ax = max(range(3), key=lambda k: abs(n[k])); uvs = [flatuv(p, ax, s) for p in pts]
    ly = b.loops.layers.uv.active
    for l, u in zip(f.loops, uvs): l[ly].uv = u
    return f
def grid(fn, nu, nv, m, uv=None, cu=False, smooth=True):
    """A curved sheet: fn(u, v) gives a point for u, v in 0..1. cu closes it into a tube."""
    b, ms, mi = bm(m); ly = b.loops.layers.uv.active; vv = [[b.verts.new(P(fn(i / nu, j / nv))) for i in range(nu + (not cu))] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            k = (i + 1) % len(vv[j]); q = [vv[j][i], vv[j][k], vv[j + 1][k], vv[j + 1][i]]; f = b.faces.new(q); f.material_index = mi; f.smooth = smooth
            for l, (a, c) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[ly].uv = uv(a / nu, c / nv) if uv else (a / nu, c / nv)
FC = dict(E=lambda a: [(a[1], a[2], a[5]), (a[1], a[2], a[4]), (a[1], a[3], a[4]), (a[1], a[3], a[5])], W=lambda a: [(a[0], a[2], a[4]), (a[0], a[2], a[5]), (a[0], a[3], a[5]), (a[0], a[3], a[4])],
          U=lambda a: [(a[0], a[3], a[5]), (a[1], a[3], a[5]), (a[1], a[3], a[4]), (a[0], a[3], a[4])], D=lambda a: [(a[0], a[2], a[4]), (a[1], a[2], a[4]), (a[1], a[2], a[5]), (a[0], a[2], a[5])],
          S=lambda a: [(a[0], a[2], a[5]), (a[1], a[2], a[5]), (a[1], a[3], a[5]), (a[0], a[3], a[5])], N=lambda a: [(a[1], a[2], a[4]), (a[0], a[2], a[4]), (a[0], a[3], a[4]), (a[1], a[3], a[4])])
def order(x0, x1, y0, y1, z0, z1): return min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1)
def box(x0, x1, y0, y1, z0, z1, m, skip='', only='', faces=None):
    """Sharp box. skip='DW' leaves out faces nobody sees (E W U D S N): fewer faces, sharper light."""
    a = order(x0, x1, y0, y1, z0, z1)
    for k, f in FC.items():
        if k in skip or (only and k not in only): continue
        face(f(a), (faces or {}).get(k, m))
def rbox(x0, x1, y0, y1, z0, z1, m, r=.01, seg=2):
    """Box with soft rounded edges: cushions, mattresses, appliances."""
    a = order(x0, x1, y0, y1, z0, z1); c = [(a[i] + a[i + 1]) / 2 for i in (0, 2, 4)]; h = [(a[i + 1] - a[i]) / 2 for i in (0, 2, 4)]; r = min(r, *[q * .98 for q in h]); s = M[m]['size']; b, ms, mi = bm(m); ly = b.loops.layers.uv.active
    cl = lambda q: [-q + r * k / seg for k in range(seg + 1)] + [q - r * k / seg for k in range(seg, -1, -1)]
    for ax in range(3):
        o = [i for i in range(3) if i != ax]; A, B = cl(h[o[0]]), cl(h[o[1]])
        for sg in (-1, 1):
            g = []
            for q in B:
                row = []
                for p in A:
                    v = [0, 0, 0]; v[ax] = sg * h[ax]; v[o[0]] = p; v[o[1]] = q; k = [max(-h[i] + r, min(h[i] - r, v[i])) for i in range(3)]; d = Vector([v[i] - k[i] for i in range(3)])
                    if d.length > 1e-9: d = d.normalized() * r
                    w = tuple(k[i] + d[i] + c[i] for i in range(3)); row.append((b.verts.new(P(w)), w))
                g.append(row)
            for j in range(len(B) - 1):
                for i in range(len(A) - 1):
                    q = [g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]]
                    if (sg > 0) == (ax == 1): q = q[::-1]
                    f = b.faces.new([t[0] for t in q]); f.smooth = True; f.material_index = mi
                    for l, t in zip(f.loops, q): l[ly].uv = flatuv(t[1], ax, s)
def lathe(x, y, z, prof, m, n=24):
    """Turned shape: prof is [(radius, height), ...] from bottom to top along the outside."""
    k = len(prof) - 1; pr = lambda v: prof[min(k, int(round(v * k)))]
    grid(lambda u, v: (x + pr(v)[0] * math.cos(-2 * pi * u), y + pr(v)[1], z + pr(v)[0] * math.sin(-2 * pi * u)), n, k, m, cu=True)
def cyl(x, y0, y1, z, r, m, n=16, r1=None): r1 = r if r1 is None else r1; lathe(x, 0, z, [(1e-4, y0), (r, y0), (r, y0 + 1e-4), (r1, y1 - 1e-4), (r1, y1), (1e-4, y1)], m, n)
def tube(pts, r, m, n=8, flat=1., r2=None):
    """Round bar through points: legs, handles, rails, taps."""
    pts = [Vector(p) for p in pts]; N = len(pts)
    def fr(j):
        t = (pts[min(j + 1, N - 1)] - pts[max(j - 1, 0)]).normalized(); up = Vector((0, 1, 0)) if abs(t.y) < .95 else Vector((1, 0, 0)); a = t.cross(up).normalized(); return a, a.cross(t).normalized()
    F = [fr(j) for j in range(N)]
    def fn(u, v): j = int(round(v * (N - 1))); a, b = F[j]; q = -2 * pi * u; k = r if r2 is None else r + (r2 - r) * v; return tuple(pts[j] + a * math.cos(q) * k + b * math.sin(q) * k * flat)
    grid(fn, n, N - 1, m, cu=True, uv=lambda u, v: (v * 2, u * .3))
def pillow(w, h, t, m, n=14):
    """Stuffed cushion standing in the x-y plane, centre at the origin."""
    def f(sg):
        def g(u, v): a, b = u * 2 - 1, v * 2 - 1; e = (max(0, 1 - abs(a) ** 2.4) * max(0, 1 - abs(b) ** 2.4)) ** .5; return a * w / 2 * (1 - .09 * (1 - b * b)), b * h / 2 * (1 - .09 * (1 - a * a)), sg * (t / 2 * e ** .85 + .006 * noise.noise(Vector((a * 3, b * 3, sg))) * e)
        return g
    s = M[m]['size']; uv = lambda u, v: (u * w / s[0], v * h / s[1]); grid(f(1), n, n, m, uv=uv); grid(lambda u, v: f(-1)(1 - u, v), n, n, m, uv=uv)
def prism(pts, x0, x1, m):
    """A shape cut along x: pts is [(z, y), ...]. Sloping roofs, stair sides, ramps."""
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) > 0: pts = pts[::-1]
    face([(x1, y, z) for z, y in pts], m); face([(x0, y, z) for z, y in pts[::-1]], m)
    for (z0, y0), (z1, y1) in zip(pts, pts[1:] + pts[:1]): face([(x0, y0, z0), (x0, y1, z1), (x1, y1, z1), (x1, y0, z0)], m)

# ---------- what the tour wants to know ----------
def world(p): q = Z.mtx @ Vector(p); return [round(q.x, 4), round(q.y, 4), round(q.z, 4)]
def rect(x0, x1, z0, z1, y=0): a = [world((x, y, z)) for x in (x0, x1) for z in (z0, z1)]; return [min(p[0] for p in a), max(p[0] for p in a), min(p[2] for p in a), max(p[2] for p in a)]
def mark(kind, x0, x1, z0, z1):
    """Shows this piece on the floor plans. kind: fx (furniture), bed, sofa, water, pit, plant, steps, seat."""
    L['plan'].append([kind, *rect(x0, x1, z0, z1), world((0, 0, 0))[1]])
def top(name, x0, x1, y, z0, z1, *own):
    """A surface things stand on, for small contact shadows. own: materials that belong to the surface itself."""
    L['tops'].append(dict(name=f'{name}{len(L["tops"])}', zone=Z.cur[1], y=world((0, y, 0))[1], box=rect(x0, x1, z0, z1), own=list(own)))
def lamp(x, y, z, watts=6, size=.25, color=(1, .88, .72)):
    """A real light that is on in the photos. Only for rooms without enough daylight, such as inner bathrooms."""
    L['lamps'].append([*world((x, y, z)), watts, size, *color])
def spot(id, name, x, z, yaw, pitch=-8, y=0, fov=None):
    """A stop in the room bar. yaw in degrees: 0 looks to -z (north on the plan), 90 to -x, 180 to +z, -90 to +x."""
    L['spots'].append(dict(id=id, name=name, p=[x, y, z], yaw=yaw, pitch=pitch, **({'fov': fov} if fov else {})))

# ---------- the house: solids, then rooms carved out ----------
def solid(x0, x1, y0, y1, z0, z1, m): OPS.append(dict(add=1, box=order(x0, x1, y0, y1, z0, z1), mat=m))
def carve(x0, x1, y0, y1, z0, z1, zone=None, wall=None, floor=None, ceil=None): OPS.append(dict(add=0, box=order(x0, x1, y0, y1, z0, z1), zone=zone, wall=wall, floor=floor, ceil=ceil))
def room(id, name, x0, x1, z0, z1, h=2.8, y=0, wall='wall', floor='floor', ceil='ceil', kind='room', also=(), main=False):
    """An indoor room, by its inside faces. also: more (x0, x1, z0, z1) boxes for L-shaped rooms. kind='bath' for bathrooms."""
    assert id.isalnum(), f'Room id {id!r}: letters and digits only'
    bs = [order(x0, x1, 0, 0, z0, z1)] + [order(a, b, 0, 0, c, d) for a, b, c, d in also]; bs = [[b[0], b[1], b[4], b[5]] for b in bs]
    for b in bs: carve(b[0], b[1], y, y + h, b[2], b[3], id, wall, floor, ceil)
    L['rooms'].append(dict(id=id, name=name, box=bs[0], boxes=bs, y=y, h=h)); L['zones'][id] = dict(name=name, kind=kind, y=y, h=h, floor=floor, wall=wall, ceil=ceil)
    if main or L['main'] is None: L['main'] = id
def court(id, name, x0, x1, z0, z1, y=0, wall='stucco', floor='paving', h=9):
    """A walled or roofless place that belongs to the plan: pool court, terrace, balcony."""
    carve(x0, x1, y, 60, z0, z1, id, wall, floor, wall); L['rooms'].append(dict(id=id, name=name, box=[x0, x1, z0, z1], boxes=[[x0, x1, z0, z1]], y=y, h=h, open=1)); L['zones'][id] = dict(name=name, kind='court', y=y, h=h, floor=floor, wall=wall)
def outside(id, name, x0, x1, z0, z1, y=0):
    """An outdoor area. The largest one also takes everything that fits nowhere else."""
    L['zones'][id] = dict(name=name, kind='outside', y=y, h=9, area=[x0, x1, z0, z1])
def pit(zone, x0, x1, z0, z1, depth, wall, floor): carve(x0, x1, -depth, .01, z0, z1, zone, wall, floor, None); mark('pit', x0, x1, z0, z1)
def pool(zone, x0, x1, z0, z1, water, depth=1.3, tile='pool', coping='coping', edge=.3):
    """Pool with a tiled rim. water: height of the water; the floor around it must be a little higher."""
    y = L['zones'][zone]['y']; OPS.append(dict(add=1, box=(x0 - edge, x1 + edge, y - depth - .3, y + .02, z0 - edge, z1 + edge), mat=coping, own=1)); OPS.append(dict(add=0, box=(x0, x1, water - depth, y + 5, z0, z1), zone=zone, wall=tile, floor=tile, ceil=None, force=1))
    for m in {tile, coping}: M[m]['look']['water'] = 1
    L['water'] = dict(zone=zone, box=[x0, x1, z0, z1], y=water); L['plan'].append(['water', x0, x1, z0, z1]); BLOCK.append([x0, x1, z0, z1, water - depth - .1, y + .5])
def zone_of(x, z, y=0, inside_only=False):
    for r in L['rooms']:
        if r['y'] - 1.6 < y < r['y'] + r['h'] + .3:
            for b in r['boxes']:
                if b[0] - .02 < x < b[1] + .02 and b[2] - .02 < z < b[3] + .02: return r['id']
    if inside_only: return None
    o = sorted(((k, v['area']) for k, v in L['zones'].items() if v['kind'] == 'outside'), key=lambda q: (q[1][1] - q[1][0]) * (q[1][3] - q[1][2]))
    for k, a in o:
        if a[0] <= x <= a[1] and a[2] <= z <= a[3]: return k
    return o[-1][0] if o else L['main']
def shell(site):
    """Builds walls, floors and ceilings from the solids and rooms. site: (x0, x1, z0, z1) that can ever be seen or walked."""
    L['site'] = list(site); cut = [sorted({round(v, 4) for o in OPS for v in o['box'][k:k + 2]} | ({0., 60.} if k == 2 else set())) for k in (0, 2, 4)]; n = [len(c) - 1 for c in cut]
    own = np.full(n, -1, np.int32); sol = np.zeros(n, bool); ix = [{v: i for i, v in enumerate(c)} for c in cut]
    for i, o in enumerate(OPS): b = o['box']; s = tuple(slice(ix[k][round(b[2 * k], 4)], ix[k][round(b[2 * k + 1], 4)]) for k in range(3)); own[s] = i; sol[s] = bool(o['add'])
    pad = lambda a, v: np.pad(a, 1, constant_values=v); S, O = pad(sol, False), pad(own, -1); count = 0
    for k, (ax, sg) in dict(E=(0, 1), W=(0, -1), U=(1, 1), D=(1, -1), S=(2, 1), N=(2, -1)).items():
        So, Oo = np.roll(S, -sg, ax), np.roll(O, -sg, ax); wall = (S & ~So)[1:-1, 1:-1, 1:-1]; oth = [i for i in range(3) if i != ax]; face_ = {}
        for c in np.argwhere(wall):
            a, b = OPS[own[tuple(c)]], Oo[tuple(c + 1)]; b = OPS[b] if b >= 0 else None; mid = [(cut[i][c[i]] + cut[i][c[i] + 1]) / 2 for i in range(3)]; p = cut[ax][c[ax] + (sg > 0)]; mid[ax] = p + sg * .02
            if k == 'D' and b is None and c[1] == 0: continue
            z = (b or {}).get('zone') or zone_of(mid[0], mid[2], mid[1]); want = b and b.get({'U': 'floor', 'D': 'ceil'}.get(k, 'wall')); m = want if want and (not a.get('own') or b.get('force')) else a['mat']
            face_.setdefault((c[ax], z, m), set()).add((c[oth[0]], c[oth[1]]))
        for (i, z, m), cells in face_.items():
            # One wall is one grid whose pieces share their corners, so its light is one piece too and no joint shows. Lines that change nothing are left out.
            lines = []
            for q in (0, 1):
                lo, hi = min(c[q] for c in cells), max(c[q] for c in cells); row = lambda w: {c[1 - q] for c in cells if c[q] == w}; prev, l = None, []
                for w in range(lo, hi + 2):
                    r_ = row(w)
                    if r_ != prev: l.append(w)
                    prev = r_
                lines.append(l)
            for u, u1 in zip(lines[0], lines[0][1:]):
                for v, v1 in zip(lines[1], lines[1][1:]):
                    if (u, v) not in cells: continue
                    a = [0] * 6; a[2 * ax] = a[2 * ax + 1] = cut[ax][i + (sg > 0)]; a[2 * oth[0]], a[2 * oth[0] + 1] = cut[oth[0]][u], cut[oth[0]][u1]; a[2 * oth[1]], a[2 * oth[1] + 1] = cut[oth[1]][v], cut[oth[1]][v1]
                    with into(z, 'lm'): face(FC[k](a), m); count += 1
            M[m]['look'].setdefault('panel', 1)
    for r in L['rooms']:
        for b in r['boxes']:
            L['tops'].append(dict(name='floor' + r['id'] + str(r['boxes'].index(b)), zone=r['id'], y=r['y'], box=list(b), own=[L['zones'][r['id']]['floor'], 'coping', 'pool'], floor=1))
    print('shell', count, 'faces')

# ---------- openings: call these before shell(), the walls are cut for you ----------
def cutout(ax, p, a0, a1, y0, y1, zone=None, t=.6, floor=None):
    """Hole through whatever wall crosses the line. ax 'x': the wall runs along x at z = p. ax 'z': along z at x = p."""
    lo = hi = p; probe = lambda q: zone_of((a0 + a1) / 2, q, y0 + .5, True) if ax == 'x' else zone_of(q, (a0 + a1) / 2, y0 + .5, True)
    while hi - p < t and not probe(hi): hi += .01
    while p - lo < t and not probe(lo): lo -= .01
    a, b = probe(lo), probe(hi); ok = [q for q in (a, b) if q and L['zones'][q]['kind'] != 'court']; zone = zone or (ok or [a or b])[0]; z = L['zones'][zone]; k = 2 if ax == 'x' else 0; faces_ = [v for r in L['rooms'] for q in r['boxes'] for v in q[k:k + 2]]; snap = lambda v: min([f for f in faces_ if abs(f - v) < .035] or [v], key=lambda f: abs(f - v))  # exactly onto the room's wall, or a thin skin stays in the opening
    def outer(d):  # the outside face of the wall, so that frames do not stick out of it
        q = p; c = lambda q: ((a0 + a1) / 2, (y0 + y1) / 2, q) if ax == 'x' else (q, (y0 + y1) / 2, (a0 + a1) / 2)
        def full(v):
            s = False
            for o in OPS:
                b = o['box']
                if b[0] < v[0] < b[1] and b[2] < v[1] < b[3] and b[4] < v[2] < b[5]: s = bool(o['add'])
            return s
        while abs(q - p) < t and full(c(q)): q += d * .005
        e = [v for o in OPS for v in o['box'][4 if ax == 'x' else 0:][:2] if abs(v - q) < .02]; return min(e, key=lambda v: abs(v - q)) if e else p + d * t
    lo = round(snap(lo) if a else outer(-1), 4); hi = round(snap(hi) if b else outer(1), 4)
    b = (a0, a1, y0, y1, lo, hi) if ax == 'x' else (lo, hi, y0, y1, a0, a1)
    carve(*b, zone, z['wall'], floor or z['floor'], z['wall']); L['plan'].append(['dr' if y0 < .3 else 'win', *((a0, a1, lo, hi) if ax == 'x' else (lo, hi, a0, a1)), y0 if y0 < .3 or y0 > 2.4 else 0]); return zone
def frame(ax, p, a0, a1, y0, y1, t=.05, d=.06, m='black', mull=(), rails=()):
    B = lambda q0, q1, w0, w1: box(*((q0, q1, w0, w1, p - d / 2, p + d / 2) if ax == 'x' else (p - d / 2, p + d / 2, w0, w1, q0, q1)), m)
    B(a0, a0 + t, y0, y1); B(a1 - t, a1, y0, y1); B(a0 + t, a1 - t, y0, y0 + t); B(a0 + t, a1 - t, y1 - t, y1)
    for q in mull: B(q - t / 2, q + t / 2, y0 + t, y1 - t)
    for r in rails: B(a0 + t, a1 - t, r - t / 2, r + t / 2)
def window(ax, p, a0, a1, y0, y1, frost=False, m='black', mull=(), rails=(), t=.05, d=.06, zone=None):
    """Fixed or closed window: cuts the wall, adds the frame and one sheet of glass. mull, rails: extra bars."""
    z = cutout(ax, p, a0, a1, y0, y1, zone)
    with into(z, 'lm'): frame(ax, p, a0, a1, y0, y1, t, d, m, mull, rails)
    L['glass'].append([ax, p, a0 + t * .8, a1 - t * .8, y0 + t * .8, y1 - t * .8, bool(frost)])
def sliders(ax, p, a0, a1, y1, panels, y0=0, m='black', t=.06, zone=None):
    """Sliding glass doors. panels: [(from, to, track)] with track -1, 0 or 1: where each leaf stands in the photos. Gaps stay open to walk through."""
    z = cutout(ax, p, a0, a1, y0, y1, zone)
    with into(z, 'lm'):
        frame(ax, p, a0, a1, y0 - t + .004, y1, t, .16, m)
        for b0, b1, k in panels: q = p + k * .045; frame(ax, q, b0, b1, y0 + .015, y1 - t + .01, .055, .035, m); L['glass'].append([ax, q, b0 + .05, b1 - .05, y0 + .065, y1 - .1, False])
def doorway(ax, p, a0, a1, h=2.1, y=0, frame_mat='door', leaf=None, hinge=0, swing=90, zone=None, m2='white'):
    """Inner door. leaf: material, or None for an open passage. hinge: 0 at a0, 1 at a1. swing: degrees it stands open, + towards +z / +x."""
    z = cutout(ax, p, a0, a1, y, y + h, zone, .4); c = OPS[-1]['box']; w0, w1 = (c[4], c[5]) if ax == 'x' else (c[0], c[1]); e = .045
    with into(z, 'lm'):
        if frame_mat:
            for q0, q1, b0, b1 in ((a0, a0 + e, y, y + h), (a1 - e, a1, y, y + h), (a0 + e, a1 - e, y + h - e, y + h)): box(*((q0, q1, b0, b1, w0 - .006, w1 + .006) if ax == 'x' else (w0 - .006, w1 + .006, b0, b1, q0, q1)), frame_mat)
    if leaf:
        w = a1 - a0 - 2 * e; s = 1 if swing > 0 else -1; edge = w1 if s > 0 else w0; hp = a1 - e if hinge else a0 + e
        if ax == 'x': m = (hp, y, edge); r = (180 + swing if hinge else -swing)
        else: m = (edge, y, hp); r = (90 + -swing if hinge else -90 + swing)
        with into(z), at(*m, r): door_leaf(w, h - e, leaf)
def door_leaf(w, h, m, t=.042, handle='black'):
    box(0, w, .01, h, -t / 2, t / 2, m)
    for s in ((1, -1) if handle else ()):
        with at(w - .065, 1.02, s * t / 2, 0, s * 90): cyl(0, 0, .012, 0, .026, handle, 14)
        tube([(w - .065, 1.02, s * (t / 2 + .01)), (w - .065, 1.02, s * (t / 2 + .05)), (w - .19, 1.02, s * (t / 2 + .055))], .009, handle, 8)
def front_door(ax, p, a0, a1, h=2.3, y=0, m='door', out=1, handle='black', zone=None):
    """The door that opens as visitors come near. It hangs at a0 and opens into the house. out: +1 if outdoors is towards +x / +z, else -1."""
    z = cutout(ax, p, a0, a1, y, y + h, zone); e = .05; c = OPS[-1]['box']; w0, w1 = (c[4], c[5]) if ax == 'x' else (c[0], c[1])
    with into(z, 'lm'):
        for q0, q1, b0, b1 in ((a0, a0 + e, y, y + h), (a1 - e, a1, y, y + h), (a0 + e, a1 - e, y + h - e, y + h)): box(*((q0, q1, b0, b1, w0 - .004, w1 + .004) if ax == 'x' else (w0 - .004, w1 + .004, b0, b1, q0, q1)), m)
    w = a1 - a0 - 2 * e; H = h - e; C_ = [a0 + e, p] if ax == 'x' else [p, a0 + e]; closed = 0 if ax == 'x' else -90
    with into(z, 'door'):
        old, Z.mtx = Z.mtx, Matrix(); box(0, w, .01, H, -.025, .025, m)
        for s in ((1, -1) if handle else ()): box(w - .10, w - .07, .85, 1.5, s * .055, s * .075, handle); [box(w - .093, w - .077, q - .01, q + .01, s * .02, s * .06, handle) for q in (.95, 1.4)]
        Z.mtx = old
    L['door'] = dict(p=[C_[0], y, C_[1]], w=w, h=H, closed=closed, open=closed + (86 * out if ax == 'x' else -86 * out), zone=z)

# ---------- details of a room ----------
def skirting(zone, h=.08, t=.012, m='skirting'):
    """Along every wall of the room, leaving doors and glass free."""
    r = next(r for r in L['rooms'] if r['id'] == zone); y = r['y']; holes = [o['box'] for o in OPS if not o['add'] and o['box'][2] < y + h and o['box'][3] > y + .5]
    with into(zone, 'lm'):
        for b in r['boxes']:
            for ax, p, s, a0, a1 in (('x', b[2], 1, b[0], b[1]), ('x', b[3], -1, b[0], b[1]), ('z', b[0], 1, b[2], b[3]), ('z', b[1], -1, b[2], b[3])):
                free = [(a0, a1)]
                for o in holes:
                    lo, hi, c0, c1 = (o[4], o[5], o[0], o[1]) if ax == 'x' else (o[0], o[1], o[4], o[5])
                    if lo < p - s * .03 < hi: free = [q for f in free for q in ((f[0], min(f[1], c0)), (max(f[0], c1), f[1])) if q[1] - q[0] > .02]
                for c0, c1 in free: box(*((c0, c1, y, y + h, p, p + s * t) if ax == 'x' else (p, p + s * t, y, y + h, c0, c1)), m, skip='D')
def curtain(ax, p, a0, a1, y1, m='curtain', y0=.02, wave=.045, folds=9):
    """Hanging cloth from a0 to a1. m='sheer' for the thin see-through ones, which also move in the breeze."""
    n = max(8, int(abs(a1 - a0) * folds * 8)); s = M[m]['size']
    def fn(u, v): a = a0 + (a1 - a0) * u; q = p + wave * (.55 + .45 * (1 - v)) * math.sin(a * folds * 6.283 + 1.1 * math.sin(u * 9)); return (a, y0 + (y1 - y0) * v, q) if ax == 'x' else (q, y0 + (y1 - y0) * v, a)
    grid(fn, n, 8, m, uv=lambda u, v: (u * abs(a1 - a0) * 1.4 / s[0], v * (y1 - y0) / s[1]))
def rug(x0, x1, z0, z1, m='rug', y=0, h=.014):
    with flat(): box(x0, x1, y, y + h, z0, z1, m, skip='D')
    mark('rug', x0, x1, z0, z1)
def picture(x, y, z, ry, w, h, m, rim='black'):
    """Framed picture on a wall, centre at (x, y, z). m: a material with the picture as its texture."""
    with at(x, y, z, ry):
        face([(-w / 2, -h / 2, .02), (w / 2, -h / 2, .02), (w / 2, h / 2, .02), (-w / 2, h / 2, .02)], m, [(0, 0), (1, 0), (1, 1), (0, 1)]); t = .014
        for a in ((-w / 2 - t, -w / 2, -h / 2 - t, h / 2 + t), (w / 2, w / 2 + t, -h / 2 - t, h / 2 + t), (-w / 2, w / 2, -h / 2 - t, -h / 2), (-w / 2, w / 2, h / 2, h / 2 + t)): box(*a, 0, .032, rim)
def mirror(ax, p, a0, a1, y0, y1, side):
    """A real mirror. side: +1 or -1, the way it looks along the other axis. Keep to two or three: each costs a drawing of the room."""
    L['mirrors'].append([ax, p, a0, a1, y0, y1, side])
def downlight(x, z, y): cyl(x, y - .012, y, z, .05, 'white', 20); cyl(x, y - .013, y - .011, z, .036, 'lampshade', 16)
def socket(x, y, z, ry, n=1):
    with at(x, y, z, ry): [rbox(i * .09 - .043, i * .09 + .043, -.043, .043, 0, .01, 'plastic', .004) for i in range(n)]
def aircon(x, y, z, ry, w=.9, h=.29, d=.21):
    """Split unit, y: its lower edge."""
    with at(x, y, z, ry): rbox(-w / 2, w / 2, .03, h, 0, d, 'plastic', .03, 3); box(-w / 2 + .03, w / 2 - .03, .012, .04, .03, d - .045, 'grille', skip='U')
def fan(x, z, ceil, drop=.35, m='black', a0=25, r=.68):
    """Ceiling fan with three blades. The tour lifts the blades out and turns them."""
    y = ceil - drop; tube([(x, y + .07, z), (x, ceil - .02, z)], .011, m, 10); lathe(x, 0, z, [(1e-4, ceil - .12), (.02, ceil - .11), (.06, ceil - .03), (.065, ceil)], m, 20); lathe(x, y, z, [(1e-4, -.055), (.07, -.05), (.105, -.02), (.11, 0), (.09, .03), (.045, .05), (.02, .09), (1e-4, .09)], m, 28)
    for k in range(3):
        with at(x, y, z, a0 + k * 120):
            for f in (0, 1): grid(lambda u, v, f=f: (.12 + (1 - u if f else u) * (r - .12), .004 * (1 - f) + (v - .5) * .02, (v - .5) * (.085 + .035 * (1 - u if f else u))), 6, 2, m)
    p = world((x, y, z)); L['fans'].append(dict(x=p[0], z=p[2], y=p[1], r=r, mat=m, zone=Z.cur[1]))
def pendant(x, z, ceil, y, h=.5, r=.25, m='rattan', style='woven'):
    """Hanging lamp, y: its lower edge. style: woven, dome or globe."""
    if style == 'globe': lathe(x, y, z, [(r * math.sin(pi * i / 12) + 1e-4, r - r * math.cos(pi * i / 12)) for i in range(13)], m, 24); h = 2 * r
    elif style == 'dome':
        lathe(x, y, z, [(r, 0), (r * .97, h * .3), (r * .75, h * .68), (r * .35, h * .93), (.03, h)], m, 32); lathe(x, y, z, [(.028, h - .01), (r * .33, h * .9), (r * .72, h * .66), (r * .94, h * .3), (r * .97, 0)], m, 32)
    else:
        pr = [(.28, 1), (.30, .95), (.38, .87), (.51, .78), (.68, .68), (.86, .57), (.97, .46), (1, .36), (.96, .25), (.89, .13), (.81, .03), (.79, 0)]
        def pf(v): t = v * 11; i = min(int(t), 10); f = t - i; return r * (pr[i][0] * (1 - f) + pr[i + 1][0] * f), y + h * (pr[i][1] * (1 - f) + pr[i + 1][1] * f)
        for s in (1, -1):
            for k in range(36):
                q = []
                for j in range(13): v = j / 12; a = 2 * pi * k / 36 + s * v * 1.25; d, w = pf(v); q.append((x + (d + .0015 * s) * math.cos(a), w, z + (d + .0015 * s) * math.sin(a)))
                tube(q, .0024, m, 4)
        for v in (0, .03, .3, .42, .55, .68, .8, .92, 1): d, w = pf(v); tube([(x + d * math.cos(2 * pi * i / 28), w, z + d * math.sin(2 * pi * i / 28)) for i in range(29)], .004 if v in (0, 1) else .0027, m, 5)
        lathe(x, y + h - .23, z, [(1e-4, 0), (.02, .006), (.031, .03), (.028, .06), (.016, .1), (.013, .115)], 'plastic', 14)
    tube([(x, y + h, z), (x, ceil, z)], .0025, 'black', 5); cyl(x, ceil - .03, ceil, z, .045, 'white', 18)

# ---------- furniture ----------
def bed(x, z, ry, w=1.83, l=2.03, h=.58, frame_mat='wood', linen='bedding', runner=None, cushions=None, headboard=1.1, panel=None):
    """Bed with its head against the wall at the origin. runner, cushions: materials, or None. panel: headboard filling such as cane or cloth."""
    W = w + .08; D = l + .1; F = frame_mat
    with at(x, 0, z, ry):
        for s in (-1, 1): rbox(s * W / 2 - .02 * s, s * W / 2 + .03 * s, .16, .33, .06, D - .04, F, .012); rbox(s * (W / 2 - .02) - .035, s * (W / 2 - .02) + .035, 0, .30, D - .07, D, F, .02)
        rbox(-W / 2, W / 2, .16, .33, D - .06, D - .02, F, .012)
        if headboard: rbox(-W / 2 - .02, W / 2 + .02, .1, headboard, .005, .06, F, .015); panel and rbox(-W / 2 + .05, W / 2 - .05, h - .1, headboard - .05, .05, .075, panel, .01)
        rbox(-w / 2, w / 2, .30, h, .08, D - .05, linen, .06, 4); s = M[linen]['size']
        def cover(z0, z1, dy, m, fall, sd):
            sz = M[m]['size']; q = w / 2 + dy
            def fn(u, v):
                zz = z0 + (z1 - z0) * v; d = (u * 2 - 1) * (q + h - fall); r = .05
                if abs(d) < q - r: xx, yy = d, h + dy
                else: e = abs(d) - (q - r); a = min(e / r, pi / 2); xx = (q - r + r * math.sin(a) + .012 * max(0, min(1, (e - r) / .15)) * math.sin(zz * 17 + sd)) * (1 if d > 0 else -1); yy = h + dy - r * (1 - math.cos(a)) - max(0, e - r * pi / 2)
                return xx, yy + .009 * noise.noise(Vector((xx * 4, zz * 5, sd))) + .003 * noise.noise(Vector((xx * 11, zz * 9, sd + 5))), zz
            grid(lambda u, v: fn(1 - u, v), 48, max(4, int(abs(z1 - z0) / .06)), m, uv=lambda u, v: (u * 2.6 / sz[0], (z0 + (z1 - z0) * v) / sz[1]))
        cover(.5, D - .06, .006, linen, .34, 1); cover(.95, 1.16, .014, linen, .36, 3)
        if runner: cover(D - .62, D - .055, .016, runner, .3, 2)
        n = 2 if w > 1.2 else 1
        for i in range(n):
            xx = (i - (n - 1) / 2) * w * .5
            for zz, rx, yy in ((.17, -14, .235), (.33, -26, .215)):
                with at(xx, h + yy, zz, 0, rx, (i * 2 - 1) * 1.5): pillow(.70, .45, .17, linen, 18)
            if cushions:
                with at(xx * .5, h + .2, .52, 0, -30, (i * 2 - 1) * -3): pillow(.42, .42, .13, cushions, 16)
        mark('bed', -W / 2, W / 2, 0, D)
def nightstand(x, z, ry, w=.48, d=.4, h=.55, m='wood', light=True):
    with at(x, 0, z, ry):
        rbox(-w / 2, w / 2, h - .03, h, .02, d, m, .008); box(-w / 2, w / 2, h - .2, h - .03, .02, d - .01, m, skip='U'); box(-w / 2 + .02, w / 2 - .02, h - .185, h - .045, d - .01, d - .004, m); [box(s * (w / 2 - .012) - .012, s * (w / 2 - .012) + .012, 0, h - .2, .02, d - .01, m) for s in (-1, 1)]; box(-w / 2, w / 2, .05, .08, .02, d - .01, m)
        if light: table_lamp(0, h, .19)
        top('night', -w / 2, w / 2, h, .02, d, m); mark('fx', -w / 2, w / 2, 0, d)
def table_lamp(x, y, z): lathe(x, y, z, [(1e-4, 0), (.062, 0), (.062, .012), (.055, .015), (.035, .24), (.012, .25), (.012, .28)], 'lampbase', 22); lathe(x, y, z, [(.09, .265), (.075, .44), (.073, .44), (.088, .265)], 'lampshade', 28)
def wardrobe(x, z, ry, w=1.2, d=.58, h=2.1, m='wood', panel=None, doors=2):
    """panel: filling of the doors (cane, mirror cloth, another wood)."""
    with at(x, 0, z, ry):
        box(-w / 2, w / 2, .1, h - .03, 0, d, m, skip='N'); rbox(-w / 2 - .012, w / 2 + .012, h - .035, h, 0, d + .02, m, .008); [tube([(s * (w / 2 - .06), .1, q), (s * (w / 2 - .06), 0, q)], .022, m, 10, r2=.014) for s in (-1, 1) for q in (.06, d - .06)]; e = w / doors
        for i in range(doors):
            a, b = -w / 2 + i * e + .003, -w / 2 + (i + 1) * e - .003; t = .07
            for q in ((a, a + t, .13, h - .05), (b - t, b, .13, h - .05), (a + t, b - t, .13, .13 + t), (a + t, b - t, h - .05 - t, h - .05)): box(*q, d, d + .022, m, skip='N')
            box(a + t, b - t, .13 + t, h - .05 - t, d, d + .01, panel or m, only='S'); s = 1 if i % 2 == 0 else -1; q = b - .035 if s > 0 else a + .035; tube([(q, 1.0, d + .02), (q, 1.0, d + .045), (q, 1.16, d + .045), (q, 1.16, d + .02)], .006, 'black', 6)
        mark('fx', -w / 2, w / 2, 0, d)
def cabinet(x, z, ry, w=1.6, d=.42, h=.5, m='wood', doors=3, legs=.12):
    """Low unit: TV bench, sideboard, dresser."""
    with at(x, 0, z, ry):
        with flat(): box(-w / 2, w / 2, legs, h, 0, d, m, skip='N')
        for i in range(doors): a = -w / 2 + w * i / doors; box(a + .003, a + w / doors - .003, legs + .02, h - .03, d, d + .016, m, skip='N')
        if legs: [tube([(s * (w / 2 - .07), legs, q), (s * (w / 2 - .05), 0, q)], .018, m, 8, r2=.012) for s in (-1, 1) for q in (.06, d - .06)]
        top('cabinet', -w / 2, w / 2, h, 0, d, m); mark('fx', -w / 2, w / 2, 0, d)
def table(x, z, ry=0, w=1.6, d=.85, h=.75, m='wood', leg=None, round_=False, t=.035):
    """Dining, coffee or side table, centred on the origin."""
    leg = leg or m
    with at(x, 0, z, ry):
        if round_: r = w / 2; lathe(0, h, 0, [(1e-4, -t), (r * .92, -t), (r * .98, -t * .5), (r, -.004), (r - .006, 0), (1e-4, 0)], m, 40); [tube([(r * .55 * math.cos(a), h - t, r * .55 * math.sin(a)), (r * .78 * math.cos(a), 0, r * .78 * math.sin(a))], .022, leg, 10, r2=.012) for a in (pi / 4 + k * pi / 2 for k in range(4))]
        else: rbox(-w / 2, w / 2, h - t, h, -d / 2, d / 2, m, .008); [rbox(s * (w / 2 - .06) - .03, s * (w / 2 - .06) + .03, 0, h - t, q * (d / 2 - .06) - .03, q * (d / 2 - .06) + .03, leg, .008) for s in (-1, 1) for q in (-1, 1)]
        e = w / 2 if round_ else d / 2; top('table', -w / 2, w / 2, h, -e, e, m); mark('fx', -w / 2, w / 2, -e, e)
def chair(x, z, ry, m='wood', seat='linen', h=.46, back=.80, arms=False, w=.46):
    """Dining chair, centred, faces +z. For stools: back=0 and h=.65."""
    with at(x, 0, z, ry):
        a = w / 2 - .02
        for s in (-1, 1):
            tube([(s * a, 0, .2), (s * (a - .01), h - .05, .19)], .014, m, 9, r2=.017); tube([(s * a, 0, -.22), (s * (a - .01), h - .05, -.2)] + ([(s * (a - .015), back, -.26)] if back else []), .016, m, 9)
            if arms: tube([(s * (a + .01), h - .05, .17), (s * (a + .03), h + .2, .15), (s * (a + .02), h + .21, -.22)], .014, m, 8)
        for q in (.19, -.2): tube([(-a, h - .07, q), (a, h - .07, q)], .013, m, 8, flat=1.7)
        rbox(-w / 2, w / 2, h - .05, h + .01, -.21, .22, seat, .024, 3)
        if back: grid(lambda u, v: ((u - .5) * (w - .03), back - .19 + v * .2, -.235 - .03 * v - .035 * math.cos((u - .5) * 3) + .035), 10, 3, m); grid(lambda u, v: ((.5 - u) * (w - .03), back - .19 + v * .2, -.257 - .03 * v - .035 * math.cos((u - .5) * 3) + .035), 10, 3, m)
        mark('seat', -w / 2, w / 2, -.23, .22)
def sofa(x, z, ry, w=2.1, d=.9, h=.78, seat=.43, m='linen', cushions=(), seats=None, arm=.16, corner=0, base=None):
    """cushions: materials of loose cushions. corner: length of an L-return at the left (-) or right (+) end, measured from the back."""
    n = seats or max(1, round((w - 2 * arm) / .75))
    with at(x, 0, z, ry):
        rbox(-w / 2, w / 2, .06, seat - .14, .02, d, base or m, .03); rbox(-w / 2 + .01, w / 2 - .01, .1, h - .06, .0, .2, m, .05, 3); i0, i1 = -w / 2 + arm, w / 2 - arm; e = (i1 - i0) / n
        for s in (-1, 1): rbox(s * w / 2, s * (w / 2 - arm), .06, seat + .17, 0, d, m, .045, 3) if not corner or (corner > 0) != (s > 0) else None
        for i in range(n):
            a = i0 + i * e; rbox(a + .004, a + e - .004, seat - .15, seat, .2, d + .02, m, .04, 3)
            with at(a + e / 2, seat + .2, .25, 0, -10): rbox(-e / 2 + .006, e / 2 - .006, -.2, .22, -.07, .07, m, .045, 3)
        if corner:
            s = 1 if corner > 0 else -1; q = abs(corner); rbox(s * w / 2, s * (w / 2 - .85), .06, seat - .14, d - .02, q, base or m, .03); rbox(s * (w / 2 - .02), s * (w / 2 - .84), seat - .15, seat, d + .02, q + .02, m, .04, 3); rbox(s * w / 2, s * (w / 2 - .2), .1, h - .06, .1, q, m, .05, 3); mark('sofa', s * w / 2, s * (w / 2 - .85), d, q)
        for i, c in enumerate(cushions):
            with at(i0 + (i + .5) * (i1 - i0) / len(cushions) + R.uniform(-.06, .06), seat + .21, .40, R.uniform(-9, 9), -20, R.uniform(-5, 5)): pillow(.44, .44, .15, c)
        mark('sofa', -w / 2, w / 2, 0, d)
def tv(x, y, z, ry, inch=43, stand=False):
    """y: lower edge. inch: 43 -> 0.96 x 0.56 m."""
    w, h = inch * .02213, inch * .01245
    with at(x, y, z, ry), flat(): box(-w / 2, w / 2, 0, h, .02, .06, 'black'); face([(-w / 2 + .008, .012, .0605), (w / 2 - .008, .012, .0605), (w / 2 - .008, h - .008, .0605), (-w / 2 + .008, h - .008, .0605)], 'screen')
    if stand:
        with at(x, y, z, ry): [tube([(s * w * .35, .01, .04), (s * w * .38, -.07, .14)], .007, 'black', 6) for s in (-1, 1)]
def vase(x, y, z, h=.25, r=.07, m='ceramic', leaves=None):
    lathe(x, y, z, [(1e-4, 0), (r * .6, 0), (r, h * .35), (r * .85, h * .7), (r * .45, h * .92), (r * .5, h), (r * .42, h), (1e-4, h * .5)], m, 24)
    if leaves: spike(x, y + h * .9, z, 16, h * 1.6, .03, leaves, .8)
def spike(x, y, z, n, l, w, m='darkleaf', sp=.7):
    """A tuft of narrow leaves: small pot plants."""
    for i in range(n):
        a = i * 2.4; t = sp * (.25 + .75 * i / n); d = Vector((math.cos(a), 0, math.sin(a))); s = Vector((-d.z, 0, d.x))
        grid(lambda u, v: tuple(Vector((x, y, z)) + d * l * math.sin(t * v * 1.3) * v * .9 + Vector((0, l * v * math.cos(t * v), 0)) + s * (u - .5) * w * (1 - v) ** .6), 2, 4, m)
def pot(x, z, r=.18, h=.36, m='pot', leaves='darkleaf', tall=.6, y=0):
    lathe(x, y, z, [(1e-4, 0), (r * .7, 0), (r, h), (r * .9, h), (r * .8, h * .82), (1e-4, h * .82)], m, 24); leaves and spike(x, y + h * .8, z, 14, tall, .07, leaves, .5); mark('plant', x - r, x + r, z - r, z + r)

# ---------- kitchen ----------
def kitchen(x, z, ry, w, d=.6, h=.9, front='white', counter='counter', splash=None, uppers=None, sink=None, hob=None, doors=None, hood=False, shelf=None):
    """A straight run of units against the wall. sink, hob: position along the run (0 = left end, seen from the room), in metres.
    uppers: material of wall units. shelf: material of open shelves instead. splash: tiles behind the worktop."""
    n = doors or max(1, round(w / .6)); q = lambda a: a - w / 2
    with at(x, 0, z, ry):
        with flat():
            box(q(0), q(w), 0, .09, 0, d - .06, 'black', skip='DNU'); box(q(0), q(w), .09, h - .04, 0, d - .02, front, skip='NU'); box(q(0) - .005, q(w) + .005, h - .04, h, 0, d + .015, counter, skip='N')
            for i in range(n): box(q(i * w / n + .002), q((i + 1) * w / n - .002), .10, h - .055, d - .02, d, front, skip='N')
            if splash: box(q(0), q(w), h, h + .58, 0, .012, splash, skip='ND')
            if uppers:
                for i in range(n): box(q(i * w / n + .002), q((i + 1) * w / n - .002), h + .58, h + 1.3, .01, .35, uppers, skip='N')
            if shelf: [box(q(0), q(w), s, s + .035, .01, .3, shelf, skip='N') for s in (h + .55, h + .95)]
        if sink is not None: basin_steel(q(sink), h, d / 2)
        if hob is not None:
            box(q(hob - .29), q(hob + .29), h, h + .007, d / 2 - .24, d / 2 + .24, 'screen', skip='D')
            if hood: box(q(hob - .3), q(hob + .3), h + .62, h + .7, .01, .5, 'steel'); box(q(hob - .13), q(hob + .13), h + .7, h + 1.5, .01, .28, 'steel')
        top('worktop', q(0), q(w), h, 0, d, counter, splash or '', front, 'screen'); mark('fx', q(0), q(w), 0, d)
def basin_steel(x, y, z):
    box(x - .27, x + .27, y + .0005, y + .004, z - .21, z + .19, 'steel', skip='D'); box(x - .24, x + .24, y + .004, y + .0045, z - .18, z + .16, 'grille', only='U'); tube([(x, y, z - .19), (x, y + .24, z - .19)] + [(x, y + .24 + .07 * math.sin(t), z - .19 + .07 * (1 - math.cos(t))) for t in (.5, 1, 1.57, 2.1, 2.7, 3.1)] + [(x, y + .19, z - .05)], .011, 'chrome', 10)
def island(x, z, ry, w, d, h=.9, m='counter', side=None, overhang=.3):
    """Freestanding block with an overhang on its +z side for stools. Centred."""
    with at(x, 0, z, ry), flat(): box(-w / 2, w / 2, h - .06, h, -d / 2, d / 2, m); box(-w / 2 + .02, w / 2 - .02, 0, h - .06, -d / 2 + .02, d / 2 - overhang, side or m, skip='UD')
    with at(x, 0, z, ry): top('island', -w / 2, w / 2, h, -d / 2, d / 2, m); mark('fx', -w / 2, w / 2, -d / 2, d / 2)
def fridge(x, z, ry, w=.6, d=.65, h=1.75, m='steel'):
    with at(x, 0, z, ry): rbox(-w / 2, w / 2, .03, h, .02, d, m, .02, 3); box(-w / 2 + .004, w / 2 - .004, h * .66, h * .665, d - .002, d + .001, 'black'); [tube([(w / 2 - .05, a, d), (w / 2 - .05, a, d + .04), (w / 2 - .05, b, d + .04), (w / 2 - .05, b, d)], .009, 'chrome', 8) for a, b in ((h * .4, h * .62), (h * .7, h * .85))]; mark('fx', -w / 2, w / 2, 0, d)

# ---------- bathroom ----------
def toilet(x, z, ry):
    with at(x, 0, z, ry):
        def fn(u, v): a = -2 * pi * u; w = .13 + .05 * v; l = .24 + .085 * v; c, s = math.cos(a), math.sin(a); return w * abs(c) ** .35 * (1 if c > 0 else -1), .40 * v, l * abs(s) ** .35 * (1 if s > 0 else -1) + l + .02
        grid(fn, 40, 3, 'ceramic', cu=True); rbox(-.185, .185, .40, .435, .19, .68, 'ceramic', .016, 3); rbox(-.19, .19, .41, .775, .01, .195, 'ceramic', .02, 3); rbox(-.197, .197, .775, .81, 0, .2, 'ceramic', .012, 3); cyl(0, .81, .816, .1, .022, 'chrome', 16); mark('fx', -.19, .19, 0, .68)
def vanity(x, z, ry, w=.9, d=.48, h=.8, m='counter', body='wood', bowl=True):
    with at(x, 0, z, ry):
        with flat(): box(-w / 2, w / 2, h - .03, h, 0, d, m, skip='N'); box(-w / 2 + .012, w / 2 - .012, h - .36, h - .03, 0, d - .012, body, skip='NU')
        if bowl: lathe(0, h, d / 2, [(1e-4, 0), (.13, 0), (.175, .06), (.195, .125), (.19, .13), (.165, .07), (.12, .02), (1e-4, .018)], 'ceramic', 40)
        tube([(0, h, .06), (0, h + .24, .06), (0, h + .26, .08), (0, h + .26, .2)], .013, 'chrome', 10); top('vanity', -w / 2, w / 2, h, 0, d, m); mark('fx', -w / 2, w / 2, 0, d)
def shower(x, z, ry, rain=True):
    with at(x, 0, z, ry):
        cylz(0, 1.05, .012, .075); rbox(-.02, .02, 1.03, 1.07, .01, .06, 'chrome', .006); tube([(-.14, 1.1, .04), (-.14, 1.65, .04)], .009, 'chrome', 8); tube([(-.14, 1.55, .05), (-.14, 1.68, .1)], .013, 'chrome', 8); tube([(0, .98, .03), (-.03, .6, .05), (-.1, .7, .05), (-.14, 1.5, .06)], .006, 'chrome', 6)
        if rain: tube([(0, 2.1, 0), (0, 2.1, .32)], .012, 'chrome', 8); box(-.11, .11, 2.07, 2.085, .22, .44, 'chrome')
def cylz(x, y, t, r, m='chrome'):
    with at(x, y, 0, 0, 90): cyl(0, 0, t, 0, r, m, 28)
def glass_screen(ax, p, a0, a1, y1=2.0, y0=.02):
    """Bare shower glass."""
    L['glass'].append([ax, p, a0, a1, y0, y1, False])
def bathtub(x, z, ry, w=1.7, d=.75, h=.56):
    with at(x, 0, z, ry): rbox(-w / 2, w / 2, 0, h - .02, 0, d, 'ceramic', .05, 3); face([(-w / 2 + .07, h - .018, d - .07), (w / 2 - .07, h - .018, d - .07), (w / 2 - .07, h - .018, .07), (-w / 2 + .07, h - .018, .07)], 'ceramic'); [rbox(*a, 'ceramic', .012) for a in ((-w / 2, w / 2, h - .03, h, 0, .07), (-w / 2, w / 2, h - .03, h, d - .07, d), (-w / 2, -w / 2 + .07, h - .03, h, .06, d - .06), (w / 2 - .07, w / 2, h - .03, h, .06, d - .06))]; mark('fx', -w / 2, w / 2, 0, d)
def towel(x, y, z, ry, w=.45, h=.6, m='bedding'):
    with at(x, y, z, ry): tube([(-w / 2 - .06, 0, .07), (w / 2 + .06, 0, .07)], .008, 'chrome', 8); rbox(-w / 2, w / 2, -h, .012, .06, .085, m, .01, 2)

# ---------- outdoors ----------
def steps(x0, x1, z0, dz, y0, dy, n, m, base=-1.5, along='z'):
    """n steps from (z0, y0): each goes dz further and dy higher (or lower). along='x' runs them along x instead: then x0, x1 are the z limits and z0 is x."""
    for i in range(n):
        a, b, y = z0 + dz * i, z0 + dz * (i + 1), y0 + dy * (i + 1); solid(*((x0, x1, base, y, a, b) if along == 'z' else (a, b, base, y, x0, x1)), m); L['plan'].append(['steps', *order(x0, x1, 0, 0, a, b)[:2], *order(x0, x1, 0, 0, a, b)[4:]] if along == 'z' else ['steps', *order(a, b, 0, 0, x0, x1)[:2], *order(a, b, 0, 0, x0, x1)[4:]])
def railing(p0, p1, h=.95, m='black', gap=.12):
    a, b = Vector(p0), Vector(p1); up = Vector((0, h, 0)); tube([tuple(a + up), tuple(b + up)], .022, m, 6); k = max(1, int((b - a).length / gap))
    for i in range(k + 1): q = a + (b - a) * i / k; tube([tuple(q), tuple(q + up)], .018 if i % 8 == 0 else .007, m, 4)
def lounger(x, z, ry, m='wood', pad='linen'):
    with at(x, 0, z, ry):
        [rbox(s * .32 - .03, s * .32 + .03, .24, .30, 0, 1.95, m, .01) for s in (-1, 1)]; [rbox(s * .32 - .025, s * .32 + .025, 0, .25, q, q + .05, m, .008) for s in (-1, 1) for q in (.15, 1.75)]; rbox(-.31, .31, .30, .38, .68, 1.93, pad, .035, 3)
        with at(0, .34, .7, 0, 32): rbox(-.31, .31, -.04, .04, -.72, .0, pad, .035, 3)
        mark('seat', -.33, .33, 0, 1.95)
def parasol(x, z, r=1.3, h=2.3, m='linen', pole='wood'):
    tube([(x, 0, z), (x, h + .35, z)], .022, pole, 10); cyl(x, 0, .07, z, .25, 'black', 24)
    for s in (0, 1): grid(lambda u, v, s=s: (x + r * v * math.cos(2 * pi * (u if s else -u)), h + .4 * (1 - v) ** 1.0 - .012 * s, z + r * v * math.sin(2 * pi * (u if s else -u))), 8, 5, m, smooth=False)

# ---------- finish ----------
def finish():
    """Writes work/villa.blend and work/layout.json."""
    for k in L['zones']:
        if k == L['main']: L['zones'][k]['main'] = 1
    if not L['spots']: raise SystemExit('Add at least one spot()')
    if not any(v['kind'] == 'outside' for v in L['zones'].values()): raise SystemExit('Add an outside() area: it lights the windows and catches everything beyond the walls')
    L['start'] = L['start'] or L['spots'][0]['id']; L['ground'] = min([o['box'][2] for o in OPS if o['add']] + [0]) if not L.get('ground') else L['ground']
    for (k, z), (b, ms) in list(C.items()):
        bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_area() < 1e-9], context='FACES_ONLY'); me = bpy.data.meshes.new(f'{k}_{z}'); b.to_mesh(me); b.free(); [me.materials.append(bmat(m)) for m in ms]; o = bpy.data.objects.new(me.name, me); sc.collection.objects.link(o); print(' ', me.name, len(me.polygons), 'faces')
    if L['door']: d = bpy.data.objects['door_' + L['door']['zone']]; d.location = V(*L['door']['p']); d.rotation_euler = (0, 0, rad(L['door']['closed']))
    W = bpy.data.worlds.new('W'); sc.world = W; W.use_nodes = True; bg = W.node_tree.nodes['Background']; bg.inputs[0].default_value = (.80, .88, 1, 1); bg.inputs[1].default_value = 1.15
    q = bpy.data.lights.new('sun', 'SUN'); q.energy = 2.6; q.angle = .12; q.color = (1, .95, .87); s = bpy.data.objects.new('sun', q); s.rotation_euler = (-V(*L['sun'])).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(s)
    for x, y, z, e, r, *c in L['lamps']: q = bpy.data.lights.new('lamp', 'AREA'); q.energy = e; q.size = r; q.color = c; o = bpy.data.objects.new('lamp', q); o.location = V(x, y, z); sc.collection.objects.link(o)
    if 'sheer' in MAT:  # thin cloth lets most light through while baking
        nt = MAT['sheer'].node_tree; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); mx = nt.nodes.new('ShaderNodeMixShader'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx.inputs[0].default_value = .38; nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(nt.nodes['Principled BSDF'].outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    L['materials'] = {n: dict(color=list(d['color']) if d['color'] else [1, 1, 1], rough=d['rough'], metal=d['metal'], both=int(bool(d['both'])), map=d['tex'], look=d['look']) for n, d in M.items() if n in MAT}
    json.dump(dict(L, block=BLOCK, ops=[[o['add'], *o['box']] for o in OPS]), open(os.path.join(WORK, 'layout.json'), 'w'), indent=1); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'villa.blend')); print('saved work/villa.blend')

# ---------- plants: grown in the browser by src/greenery.js, so they stay sharp and move ----------
def plant(kind, zone, **k): L.setdefault('plants', []).append(dict(kind=kind, zone=zone, **k))
def bed_of(kind, zone, x0, x1, z0, z1, y, per_m2=5, h=.8):
    """A planted strip. kind: heliconia, broad (philodendron, monstera-like), ginger, fern, grasses, hedge, croton, bougainvillea."""
    plant(kind, zone, box=[x0, x1, z0, z1], y=y, n=max(1, round((x1 - x0) * (z1 - z0) * per_m2)), h=h); L['plan'].append(['plant', x0, x1, z0, z1])
def lawn(zone, x0, x1, z0, z1, y, h=.045): plant('lawn', zone, box=[x0, x1, z0, z1], y=y, h=h); L['plan'].append(['lawn', x0, x1, z0, z1])
def creeper(zone, ax, p, a0, a1, top, length=1.2, side=1, per_m=10): plant('creeper', zone, ax=ax, p=p, a0=a0, a1=a1, top=top, length=length, side=side, n=round((a1 - a0) * per_m))
def tree(zone, x, z, y, h=5, r=2, seen='near'): plant('tree', zone, x=x, z=z, y=y, h=h, r=r, far=int(seen == 'far'))
def palm(zone, x, z, y, h=5, r=2.2, seen='near'): plant('palm', zone, x=x, z=z, y=y, h=h, r=r, far=int(seen == 'far'))
def around(kind='trees', gap=6, y=0):
    """What stands beyond the plot: trees (green all round), few (scattered), none. Look at the backgrounds of the photos and match them."""
    L['around'] = dict(kind=kind, gap=gap, y=y)
def leafshade(at_, direction, length=2.4, full=.8, palm=0):
    """Soft leaf shadow on a sunny wall or floor, from a tree outside the picture. at_: where it falls. direction: the way the branch runs."""
    L.setdefault('shade', []).append([list(at_), list(direction), length, full, palm])
