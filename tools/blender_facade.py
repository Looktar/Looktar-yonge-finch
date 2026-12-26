#!/usr/bin/env python3
"""Facade kit, modelled in Blender (bpy) and baked into src/data_kit.js.

    pip install bpy && python3 tools/blender_facade.py

Every module is one bay of one storey, seen from outside: x right, y up, z out of the wall. z = 0 is the glass plane
(drawn by the building shader, with a room behind each bay); everything here is the real relief in front of it: precast
panels with punched openings, slab edges, mullions, sills, balconies. Nominal bay 3.0 x 2.9 m; the game scales each
instance to the bay it fills. `hi` has bevels and small parts, `lo` only the big planes (far LOD).
Part ids pick the colour per instance: 0 wall, 1 frame / metal, 2 accent (spandrel panel), 3 slab / trim.
Ambient occlusion is ray cast per face corner against the module, its eight neighbours and the glass plane.
"""
import base64, json, math, os, random, struct
import bpy  # first: it provides bmesh and mathutils
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data_kit.js')
W, H = 3.0, 2.9
WALL, FRAME, ACC, SLAB = 0, 1, 2, 3


class Mod:
    def __init__(s, w=W, h=H, tile=True):
        s.bm = bmesh.new(); s.lay = s.bm.faces.layers.int.new('part'); s.w, s.h, s.tile = w, h, tile

    def box(s, x0, x1, y0, y1, z0, z1, part=WALL, bev=0, skip='b'):
        """axis-aligned box; skip: faces nobody sees (b back, l r sides, t top, d underside); bev: front-edge bevel"""
        v = [s.bm.verts.new(p) for p in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
        F = {'b': (3, 2, 1, 0), 'f': (4, 5, 6, 7), 'l': (0, 4, 7, 3), 'r': (5, 1, 2, 6), 't': (7, 6, 2, 3), 'd': (0, 1, 5, 4)}
        fs = {}
        for k, q in F.items():
            f = s.bm.faces.new([v[i] for i in q]); f[s.lay] = part; fs[k] = f
        if bev:
            es = [e for e in fs['f'].edges if not any(k in skip and e in fs[k].edges for k in 'lrtd')]
            r = bmesh.ops.bevel(s.bm, geom=es, offset=bev, segments=1, affect='EDGES', profile=.5)
            for f in r['faces']: f[s.lay] = part
        dead = [fs[k] for k in skip if fs[k].is_valid]
        bmesh.ops.delete(s.bm, geom=dead, context='FACES_ONLY')
        return s

    def prism(s, prof, x0, x1, part=WALL, caps=True):
        """profile [(z, y)...] (counter-clockwise seen from +x) swept along x"""
        a = [s.bm.verts.new((x0, y, z)) for z, y in prof]; b = [s.bm.verts.new((x1, y, z)) for z, y in prof]; n = len(prof)
        fs = [s.bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for i in range(n)]
        if caps: fs += [s.bm.faces.new(list(reversed(a))), s.bm.faces.new(b)]
        for f in fs: f[s.lay] = part
        return s

    def cyl(s, x, z, y0, y1, r, part=FRAME, n=8):
        a = [(x + r * math.cos(t * 2 * math.pi / n), z + r * math.sin(t * 2 * math.pi / n)) for t in range(n)]
        lo = [s.bm.verts.new((p, y0, q)) for p, q in a]; hi = [s.bm.verts.new((p, y1, q)) for p, q in a]
        for i in range(n):
            f = s.bm.faces.new((lo[i], hi[i], hi[(i + 1) % n], lo[(i + 1) % n])); f[s.lay] = part
        f = s.bm.faces.new(hi[::-1]); f[s.lay] = part
        return s


def windows(m, x0, x1, y0, y1, nx=2, tr=None, d=.09, t=.055, hi=True):
    """aluminium window frame set just proud of the glass"""
    m.box(x0, x1, y0, y0 + t, 0, d, FRAME, 0, 'blrd'); m.box(x0, x1, y1 - t, y1, 0, d, FRAME, 0, 'blrt')
    for i in range(nx + 1):
        x = x0 + (x1 - x0 - t) * i / nx
        m.box(x, x + t, y0 + t, y1 - t, 0, d, FRAME, 0, 'btd')
    if tr is not None: m.box(x0 + t, x1 - t, tr, tr + t * .8, 0, d * .85, FRAME, 0, 'blr')


def opening(m, ox0, ox1, oy0, oy1, z, part=WALL, bev=0, w=W, h=H, g=.012):
    """wall panel of one bay with a rectangular hole, plus a floor joint at the bottom"""
    b = -w / 2; e = w / 2
    m.box(b, ox0, g, h, 0, z, part, 0, 'bltd'); m.box(ox1, e, g, h, 0, z, part, 0, 'brtd')
    m.box(ox0, ox1, g, oy0, 0, z, part, 0, 'blrd'); m.box(ox0, ox1, oy1, h, 0, z, part, 0, 'blrt')


def modules():
    M = {}

    def both(name, fhi, flo, **k):
        a, b = Mod(**k), Mod(**k); fhi(a); flo(b); M[name] = (a, b)

    # precast wall with a punched window, projecting sill and lintel drip
    def f(m):
        opening(m, -.95, .95, .72, 2.42, .24); m.box(-1.03, 1.03, .64, .72, 0, .32, SLAB, .015, 'b')
        m.box(-1.0, 1.0, 2.42, 2.5, .2, .275, SLAB, 0, 'b'); windows(m, -.95, .95, .72, 2.42, 2, 1.12)
    both('punch', f, lambda m: opening(m, -.95, .95, .72, 2.42, .24))

    # masonry pier: raised face with shadow joints either side
    def f(m):
        m.box(-1.5, -1.12, .012, H, 0, .24, WALL, 0, 'bltd'); m.box(1.12, 1.5, .012, H, 0, .24, WALL, 0, 'brtd')
        m.box(-1.12, 1.12, .02, H, 0, .4, WALL, .03, 'btd')
    both('pier', f, lambda m: m.box(-1.3, 1.3, 0, H, 0, .4, WALL, 0, 'btd'))

    # window wall: slab cover, opaque spandrel-glass panel, vision glass between mullions
    def f(m):
        m.box(-1.5, 1.5, 0, .2, 0, .17, SLAB, .02, 'blr'); m.box(-1.5, 1.5, .2, .82, 0, .035, ACC, 0, 'blrd')
        for x in (-1.5, -.53, .47): m.box(x, x + .06, .2, H, 0, .12, FRAME, 0, 'btd')
        m.box(-1.5, 1.5, .8, .86, 0, .09, FRAME, 0, 'blr'); m.box(-1.5, 1.5, 2.3, 2.35, 0, .08, FRAME, 0, 'blr')
    def g(m):
        m.box(-1.5, 1.5, 0, .2, 0, .17, SLAB, 0, 'blr'); m.box(-1.5, 1.5, .2, .84, 0, .035, ACC, 0, 'blrd')
        m.box(-1.5, -1.44, .2, H, 0, .12, FRAME, 0, 'btdr'); m.box(0, .06, .84, H, 0, .12, FRAME, 0, 'btd')
    both('glass', f, g)

    # recessed balcony bay: door wall behind, concrete slab, glass guard on posts (the pane itself is a separate mesh)
    def f(m):
        m.prism([(0, -.02), (0, -.24), (1.5, -.21), (1.56, -.17), (1.56, -.02)], -1.5, 1.5, SLAB)
        for x in (-1.44, 0, 1.44): m.box(x - .025, x + .025, -.02, 1.06, 1.45, 1.5, FRAME, 0, 'td')
        m.box(-1.5, 1.5, 1.05, 1.1, 1.43, 1.52, FRAME, 0, ''); m.box(-1.5, 1.5, .06, .1, 1.455, 1.495, FRAME, 0, 'lr')
        for x in (-1.5, -.6, .5, 1.44): m.box(x, x + .06, 0, H - .24, 0, .1, FRAME, 0, 'btd')
        m.box(-1.5, 1.5, 2.12, 2.18, 0, .08, FRAME, 0, 'blr'); m.box(-1.5, 1.5, H - .34, H - .22, 0, .1, SLAB, 0, 'blrt')
    def g(m):
        m.box(-1.5, 1.5, -.24, -.02, 0, 1.56, SLAB, 0, 'b'); m.box(-1.5, 1.5, 1.04, 1.1, 1.43, 1.52, FRAME, 0, 'lr')
        m.box(-.05, .05, 0, H - .24, 0, .1, FRAME, 0, 'btd')
    both('balc', f, g)

    # balcony with a solid concrete upstand and splayed corners (3 Pemberton Ave)
    def f(m):
        m.box(-1.5, 1.5, -.2, 0, 0, 1.3, SLAB, 0, 'b')
        P = [(-1.5, 0), (-1.5, 1.15), (-1.15, 1.5), (1.15, 1.5), (1.5, 1.15), (1.5, 0)]
        for (xa, za), (xb, zb) in zip(P, P[1:]):
            L = math.hypot(xb - xa, zb - za); nx, nz = (za - zb) / L * -.12, (xb - xa) / L * -.12
            q = [(xa, za), (xb, zb), (xb + nx, zb + nz), (xa + nx, za + nz)]
            lo = [m.bm.verts.new((p, -.24, r)) for p, r in q]; hi = [m.bm.verts.new((p, .72, r)) for p, r in q]
            for i in range(4): fc = m.bm.faces.new((lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i])); fc[m.lay] = SLAB
            fc = m.bm.faces.new(hi); fc[m.lay] = SLAB; fc = m.bm.faces.new(lo[::-1]); fc[m.lay] = SLAB
        m.box(-1.1, 1.1, 1.0, 1.05, 1.4, 1.45, FRAME, 0, '')
        for x in (-1.1, 0, 1.06): m.box(x, x + .04, .72, 1.0, 1.405, 1.445, FRAME, 0, 'td')
        for x in (-1.5, -.6, .5, 1.44): m.box(x, x + .06, 0, H - .2, 0, .1, FRAME, 0, 'btd')
    both('balcS', f, lambda m: (m.box(-1.45, 1.45, -.24, .72, 0, 1.45, SLAB, 0, 'b'), m.box(-.05, .05, .72, H - .2, 0, .1, FRAME, 0, 'btd')))

    # office ribbon: polished granite band with panel joints, mirrored glass strip with slim mullions (North American Centre)
    def f(m):
        for x0, x1 in ((-1.5, -.006), (.006, 1.5)): m.box(x0, x1, .0, 1.02, 0, .22, WALL, .012, 'blr'); m.box(x0, x1, 1.035, 1.42, 0, .22, WALL, .012, 'blr')
        m.box(-1.5, 1.5, 1.42, 1.47, 0, .13, FRAME, 0, 'blr'); m.box(-1.5, 1.5, H - .05, H, 0, .13, FRAME, 0, 'blrt')
        for x in (-1.5, 0): m.box(x, x + .045, 1.47, H - .05, 0, .1, FRAME, 0, 'btd')
    both('ribbon', f, lambda m: (m.box(-1.5, 1.5, 0, 1.42, 0, .22, WALL, 0, 'blr'), m.box(-1.5, -1.45, 1.42, H, 0, .1, FRAME, 0, 'btd')))

    # glass curtain wall with vertical fins
    def f(m):
        m.box(-1.5, 1.5, 0, .1, 0, .1, SLAB, 0, 'blr'); m.box(-1.5, 1.5, .1, .72, 0, .03, ACC, 0, 'blrd'); m.box(-1.5, 1.5, .7, .75, 0, .07, FRAME, 0, 'blr')
        for x in (-1.5, 0): m.box(x, x + .05, 0, H, 0, .2, FRAME, 0, 'btd')
        for x in (-.75, .75): m.box(x, x + .04, .1, H, 0, .08, FRAME, 0, 'btd')
    both('curtain', f, lambda m: (m.box(-1.5, 1.5, .0, .72, 0, .05, ACC, 0, 'blr'), m.box(-1.5, -1.44, 0, H, 0, .2, FRAME, 0, 'btd')))

    # white horizontal band wrapping a dark glass tower (15 Holmes Ave, Olive Residences): deep slab edge = shallow balcony
    def f(m):
        m.prism([(0, .42), (0, -.3), (1.15, -.26), (1.35, -.16), (1.35, .34), (1.27, .42)], -1.5, 1.5, SLAB)
        m.box(-1.5, 1.5, .98, 1.03, 1.24, 1.3, FRAME, 0, 'lr'); m.box(-1.5, -1.46, .42, 1.0, 1.25, 1.29, FRAME, 0, 'td'); m.box(-.02, .02, .42, 1.0, 1.25, 1.29, FRAME, 0, 'td')
        for x in (-1.5, -.5, .5): m.box(x, x + .05, .4, H - .3, 0, .1, FRAME, 0, 'btd')
    both('band', f, lambda m: m.box(-1.5, 1.5, -.3, .42, 0, 1.35, SLAB, 0, 'blr'))

    # square-tiled white frame over shops and offices (5490-5518 Yonge St)
    def f(m):
        for a, b in ((-1.5, -1.05), (1.05, 1.5)):
            for k in range(3): m.box(a, b, k * .967 + .008, (k + 1) * .967, 0, .5, WALL, .012, 'btdl' if a < 0 else 'btdr')
        for k in range(3): m.box(-1.05 + k * .7 + .004, -1.05 + (k + 1) * .7, .008, .6, 0, .5, WALL, 0, 'blrd'); m.box(-1.05 + k * .7 + .004, -1.05 + (k + 1) * .7, 2.3, H, 0, .5, WALL, 0, 'blrt')
        windows(m, -1.05, 1.05, .6, 2.3, 3)
    both('grid', f, lambda m: opening(m, -1.05, 1.05, .6, 2.3, .5))

    # brick townhouse podium: brick piers, tall windows over a precast base course
    def f(m):
        opening(m, -.8, .8, .5, 2.55, .22); m.box(-1.5, 1.5, .0, .16, 0, .27, SLAB, .02, 'blr'); m.box(-.88, .88, 2.55, 2.72, 0, .27, SLAB, .012, 'b')
        m.box(-.88, .88, .43, .5, 0, .29, SLAB, 0, 'b'); windows(m, -.8, .8, .5, 2.55, 2, 1.0)
    both('brick', f, lambda m: opening(m, -.8, .8, .5, 2.55, .22))

    # moulded cornice / coping, one bay long
    prof = [(-.35, 0), (.24, 0), (.24, .3), (.34, .36), (.34, .5), (.5, .62), (.5, .82), (.44, .88), (-.35, .88)]
    both('cornice', lambda m: m.prism(prof, -1.5, 1.5, SLAB), lambda m: m.box(-1.5, 1.5, 0, .88, -.35, .45, SLAB, 0, 'dlr'), h=.88)

    # rooftop: packaged HVAC unit, cooling tower
    def f(m):
        m.box(-1.5, 1.5, .25, 1.75, -.9, .9, FRAME, .04, ''); m.box(-1.3, 1.3, 0, .25, -.7, .7, WALL, 0, 'td')
        for k in range(7): m.box(-1.2, -.1, .5 + k * .15, .56 + k * .15, .9, .95, WALL, 0, 'b')
        m.box(.2, 1.3, .45, 1.55, .9, .93, WALL, .02, 'b')
        for x in (-.75, .75): m.cyl(x, 0, 1.75, 2.0, .5, FRAME, 14); m.cyl(x, 0, 2.0, 2.03, .16, WALL, 8)
        m.box(1.5, 2.6, .8, 1.3, -.3, .3, FRAME, 0, 'l')
    both('hvac', f, lambda m: m.box(-1.5, 1.5, 0, 1.9, -.9, .9, FRAME, 0, 'd'), tile=False)
    return M


def ao(bm, tile, w, h, rays=96, dist=1.8):
    """occluders: the module, its neighbours in the wall and the glass plane"""
    vs, fs = [], []
    def add(dx, dy):
        o = len(vs); idx = {}
        for v in bm.verts: idx[v] = o + len(idx); vs.append(v.co + Vector((dx, dy, 0)))
        for f in bm.faces: fs.append([idx[v] for v in f.verts])
    bm.verts.ensure_lookup_table()
    for dx in ((-w, 0, w) if tile else (0,)):
        for dy in ((-h, 0, h) if tile else (0,)): add(dx, dy)
    o = len(vs)
    vs.extend([Vector((-9, -9, 0)), Vector((9, -9, 0)), Vector((9, 9, 0)), Vector((-9, 9, 0))] if tile else [Vector((-9, 0, -9)), Vector((-9, 0, 9)), Vector((9, 0, 9)), Vector((9, 0, -9))]); fs.append([o, o + 1, o + 2, o + 3])
    tree = BVHTree.FromPolygons(vs, fs, epsilon=0)
    rnd = random.Random(4); dirs = []
    while len(dirs) < rays:  # cosine-weighted hemisphere
        a, r2 = rnd.random() * math.tau, rnd.random(); r = math.sqrt(r2); dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r2))))
    def at(p, n, c):
        R = n.to_track_quat('Z', 'Y').to_matrix(); q = p + (c - p) * .03 + n * .004; occ = 0
        for d in dirs:
            hit = tree.ray_cast(q, R @ d, dist)
            if hit[0] is not None: occ += 1 - hit[3] / dist
        return 1 - occ / rays
    return at


def bake(m, smooth_ao):
    bm = m.bm; bm.normal_update(); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.normal_update()
    # Blender mesh datablock round trip: validates the module and lets it be saved as a .blend for inspection
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); assert not me.validate()
    fn = ao(bm, m.tile, m.w, m.h, 96 if smooth_ao else 40)
    P, I, key = [], [], {}
    for f in bm.faces:
        n = f.normal; c = f.calc_center_median(); vs = []
        for v in f.verts:
            k = tuple(round(q * 1000) for q in v.co) + tuple(round(q * 127) for q in n) + (f[m.lay], round(fn(v.co, n, c) * 255))
            if k not in key: key[k] = len(P); P.append(k)
            vs.append(key[k])
        for i in range(1, len(vs) - 1): I += [vs[0], vs[i], vs[i + 1]]
    raw = b''.join(struct.pack('<hhhbbbBBx', *k) for k in P)
    return {'n': len(P), 'v': base64.b64encode(raw).decode(), 'i': base64.b64encode(struct.pack('<%dH' % len(I), *I)).decode()}, len(I) // 3


def main():
    out, rep = {}, []
    for name, (a, b) in modules().items():
        A, na = bake(a, True); B, nb = bake(b, False); out[name] = {'w': a.w, 'h': a.h, 'hi': A, 'lo': B}; rep.append('%s %d/%d' % (name, na, nb))
    open(OUT, 'w').write('// Generated by tools/blender_facade.py (Blender %s): facade modules, 12 bytes per vertex:\n// position mm int16 x3, normal int8 x3, part uint8, ambient occlusion uint8, pad uint8.\nexport const KIT = %s;\n' % (bpy.app.version_string, json.dumps(out, separators=(',', ':'))))
    print('triangles hi/lo:', ', '.join(rep)); print(os.path.getsize(OUT), 'bytes')


main()
