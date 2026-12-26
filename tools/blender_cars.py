# "Generic passenger car pack" by comrade1280 (CC-BY, see CREDITS.md) -> dist/models/cars.glb + cars_col/orm[_s].webp
#   <python with bpy, numpy, Pillow> tools/blender_cars.py pack.glb dist/models
# Per kind: <kind> (body, lamps, plates and wheels in one mesh), <kind>_glass (see-through, used close to the player) and
# <kind>_far (what can be seen from outside, windows closed, about a fifth of the triangles). Car space: front +z, y up,
# metres (stored in mm), tyres on y = 0. All textures go into one atlas, so every car shares one material:
#   col  = trim colours; painted areas hold only their shading, the game multiplies it by the car's own colour
#   orm  = R paint mask, G roughness, B metalness
#   _PA  = part (0 body, 1 front lamps, 2 rear lamps, 3 window, 4 wheel, 5 plate) and ambient occlusion
import bpy, sys, io, json, math, struct, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFont

src, out = sys.argv[1:3]
KINDS = {'sedan': 'Sedan Body', 'suv': 'SUV Body', 'hatch': 'Hatchback Body', 'van': 'minivan body', 'wagon': 'Wagon Body', 'pickup': 'Pickup Body'}
PLATE = {'sedan': (0.38, 0.62), 'suv': (0.55, 0.88), 'hatch': (0.36, 0.47), 'van': (0.42, 0.72), 'wagon': (0.38, 0.5), 'pickup': (0.5, 0.62)}  # plate height at the nose and the tail
SCALE = {'sedan': 1.09, 'suv': 1.03, 'hatch': 1.08, 'van': 1.07, 'wagon': 1.08, 'pickup': 1.05}  # the pack is a little under the size of the cars actually sold here
FAR = 950
AW, AH, C = 4096, 2048, 1024

b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); BIN = b[28 + n:]
def image(i):
    v = J['bufferViews'][J['images'][i]['bufferView']]; return Image.open(io.BytesIO(BIN[v.get('byteOffset', 0):][:v['byteLength']])).convert('RGB')
MAT = {}
for me in J['meshes']:
    m = J['materials'][me['primitives'][0]['material']]; p = m['pbrMetallicRoughness']; t = lambda k: J['textures'][p[k]['index']]['source'] if k in p else None
    MAT[me['name']] = (t('baseColorTexture'), t('metallicRoughnessTexture'))

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); sc = bpy.context.scene
objs = [o for o in sc.objects if o.type == 'MESH']
meshname = {}  # Blender object -> glTF mesh (materials are looked up by mesh)
for o in objs:
    base = o.name.split('.0')[0] if o.name not in MAT else o.name; meshname[o] = base
def centre(o): return sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8

col = np.zeros((AH, AW, 3), 'u1'); orm = np.zeros((AH, AW, 3), 'u1'); orm[..., 1] = 200
cells = {}
def place(key, im, om, x, y, size, paint=None):
    a = np.asarray(im.resize((size, size), Image.LANCZOS)).astype('f4') / 255; o = np.asarray(om.resize((size, size), Image.LANCZOS)).astype('f4') / 255 if om else np.stack([np.zeros((size, size)), np.full((size, size), .08), np.zeros((size, size))], -1)
    mask = np.zeros((size, size), 'f4')
    if paint == 'colour':
        hi, lo = a.max(-1), a.min(-1); mask = np.clip(((hi - lo) / np.maximum(hi, .02) - .3) / .3, 0, 1) * np.clip((hi - .03) / .05, 0, 1)
        k = hi
    elif paint == 'grey':
        hi = a.max(-1); mask = ((o[..., 1] < .2) & (o[..., 2] < .1) & (hi > .035) & (hi < .3)).astype('f4'); k = hi
    if paint:
        top = np.percentile(k[mask > .5], 92); g = np.clip(k / top, 0, 1); g = 1 - (1 - g) * .6; a = a * (1 - mask[..., None]) + g[..., None] * mask[..., None]
    col[y:y + size, x:x + size] = (a * 255 + .5).astype('u1'); orm[y:y + size, x:x + size, 0] = (mask * 255).astype('u1')
    orm[y:y + size, x:x + size, 1] = (np.clip(o[..., 1], .06, 1) * 255).astype('u1'); orm[y:y + size, x:x + size, 2] = (o[..., 2] * 255).astype('u1')
    cells[key] = (x / AW, y / AH, size / AW, size / AH)

parts = {}
for i, (k, name) in enumerate(KINDS.items()):
    body = next(o for o in objs if o.name.startswith(name + '_Body')); c = centre(body)
    g = {'body': [body], 'glass': [next(o for o in objs if o.name.startswith(name + '_Glass'))], 'lamp': [next(o for o in objs if o.name.startswith(name + '_Optics'))],
         'wheel': sorted((o for o in objs if o.name.startswith('Wheel') and (centre(o) - c).length < 2.6), key=lambda o: o.name)}
    parts[k] = g; ci, oi = MAT[meshname[body]]; place(ci, image(ci), image(oi), (i % 3) * C, (i // 3) * C, C, 'grey' if k == 'suv' else 'colour')
lampimg = next(MAT[meshname[g['lamp'][0]]][0] for g in parts.values()); im = image(lampimg)
d = ImageDraw.Draw(im); d.rectangle([8, 8, 335, 175], fill=(236, 238, 236)); d.rectangle([12, 12, 331, 171], outline=(40, 70, 150), width=3)
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; font = lambda s: ImageFont.truetype(F, s) if os.path.exists(F) else ImageFont.load_default(s)
d.text((171, 34), 'ONTARIO', font=font(24), fill=(30, 60, 150), anchor='mm'); d.text((171, 98), 'CDXT 418', font=font(62), fill=(30, 60, 150), anchor='mm'); d.text((171, 154), 'YOURS TO DISCOVER', font=font(15), fill=(30, 60, 150), anchor='mm')
place(lampimg, im, None, 3 * C, 0, C)
wi = []
for g in parts.values():
    for o in g['wheel']:
        t = MAT[meshname[o]]
        if t[0] not in cells and t not in wi: wi.append(t)
print('wheel textures', wi); assert len(wi) <= 4
for i, (ci, oi) in enumerate(wi): place(ci, image(ci), image(oi), 3 * C + (i % 2) * 512, C + (i // 2) * 512, 512)

def front(g):  # the lamps tell nose from tail: red glass sits at the back
    o = g['lamp'][0]; px = np.asarray(im).astype('f4'); uv = o.data.uv_layers[0].data; w = centre(g['body'][0]); red = Vector((0, 0)); white = Vector((0, 0)); nr = nw = 0
    for p in o.data.polygons:
        u = sum((uv[l].uv for l in p.loop_indices), Vector((0, 0))) / len(p.loop_indices); c = px[int((1 - u.y % 1) * 1023), int(u.x % 1 * 1023)]; q = (o.matrix_world @ p.center - w).to_2d()
        if c[0] > 70 and c[1] < c[0] * .35: red += q * p.area; nr += p.area
        elif c[2] > 90: white += q * p.area; nw += p.area
    f = (white / max(nw, 1e-6) - red / max(nr, 1e-6)); b0 = g['body'][0].matrix_world.to_3x3()
    ax = max(((b0 @ Vector(a)).to_2d().normalized() * s for a in ((1, 0, 0), (0, 1, 0), (0, 0, 1)) for s in (1, -1) if (b0 @ Vector(a)).to_2d().length > .5 * (b0 @ Vector(a)).length), key=lambda a: a.dot(f)); return Vector((ax.x, ax.y, 0))

rng = np.random.default_rng(3); H = rng.normal(size=(64, 3)); H /= np.linalg.norm(H, axis=1)[:, None]
def collect(k):
    g = parts[k]; f = front(g); up = Vector((0, 0, 1)); r = up.cross(f); lo = Vector((1e9,) * 3); hi = -lo; W = g['body'] + g['wheel']
    for o in W:
        for v in o.data.vertices:
            p = o.matrix_world @ v.co; q = (p.dot(r), p.z, p.dot(f))
            for a in range(3): lo[a] = min(lo[a], q[a]); hi[a] = max(hi[a], q[a])
    off = Vector(((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2)); sk = SCALE[k]
    P, N, U, T, F = [], [], [], [], []  # per corner position, normal, uv; per triangle part
    for key in ('body', 'lamp', 'wheel', 'glass'):
        for o in g[key]:
            m = o.matrix_world; m3 = m.to_3x3().inverted().transposed(); me = o.data; me.calc_loop_triangles(); uv = me.uv_layers[0].data if me.uv_layers else None; nr = me.corner_normals; cell = cells.get(MAT[meshname[o]][0])
            for t in me.loop_triangles:
                us = [uv[l].uv for l in t.loops] if uv and cell else None
                if us: s = (math.floor(sum(u.x for u in us) / 3), math.floor(sum(u.y for u in us) / 3))
                zc = 0
                for j, l in enumerate(t.loops):
                    p = m @ me.vertices[me.loops[l].vertex_index].co; q = (Vector((p.dot(r), p.z, p.dot(f))) - off) * sk; w = (m3 @ nr[l].vector).normalized(); P.append(q); N.append(Vector((w.dot(r), w.z, w.dot(f)))); zc += q.z
                    U.append((cell[0] + min(1, max(0, us[j].x - s[0])) * cell[2], cell[1] + min(1, max(0, 1 - us[j].y + s[1])) * cell[3]) if us else (0, 0))
                T.append({'body': 0, 'lamp': 1 if zc > 0 else 2, 'wheel': 4, 'glass': 3}[key])
    # licence plates, laid on the surface the ray meets
    bvh = BVHTree.FromPolygons(P, [(i, i + 1, i + 2) for i in range(0, len(P), 3)]); c = cells[lampimg]; u0, v0, u1, v1 = 8 / C, 8 / C, 336 / C, 176 / C
    for s, y in ((1, PLATE[k][0]), (-1, PLATE[k][1])):
        hit = [bvh.ray_cast(Vector((dx, y + dy, s * 4)), Vector((0, 0, -s)))[0] for dx in (-.1, .1) for dy in (-.05, .05)]; z = max(h.z * s for h in hit if h) * s + s * .012; a, bh = .1525, .076
        z0, z1 = [max((h.z * s for h in q if h), default=z * s) * s + s * .012 for q in ((hit[0], hit[2]), (hit[1], hit[3]))]
        q = [(Vector((-a * s, y - bh, z0)), (u0, v1)), (Vector((a * s, y - bh, z0)), (u1, v1)), (Vector((a * s, y + bh, z1)), (u1, v0)), (Vector((-a * s, y + bh, z1)), (u0, v0))]
        for tri in ((0, 1, 2), (0, 2, 3)):
            for j in tri: P.append(q[j][0]); N.append(Vector((0, 0, s))); U.append((c[0] + q[j][1][0] * c[2], c[1] + q[j][1][1] * c[3]))
            T.append(5)
    size = (hi - lo) * sk; print(k, 'L %.2f W %.2f H %.2f tris %d' % (size[2], size[0], size[1], len(T))); return P, N, U, T, size

def ao(P, N, bvh):  # open sky seen from each corner, ground included
    memo = {}; R = []
    for p, w in zip(P, N):
        key = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(w.x, 1), round(w.y, 1), round(w.z, 1))
        if key not in memo:
            s = t = 0; o = p + w * .012
            for h in H[:40]:
                v = Vector(h); dn = v.dot(w)
                if dn < 0: v = -v; dn = -dn
                t += dn
                if v.y < 0 and -o.y / v.y < 1.2: s += dn * .25; continue
                if bvh.ray_cast(o, v, 1.2)[0] is None: s += dn
            memo[key] = s / t
        R.append(memo[key])
    return R

meshes = []
def emit(name, P, N, U, T, A):
    v = {}; idx = []; pos, nor, uv, pa = [], [], [], []
    for i in range(len(P)):
        t = T[i // 3]; q = (round(P[i].x * 1000), round(P[i].y * 1000), round(P[i].z * 1000), round(N[i].x * 127), round(N[i].y * 127), round(N[i].z * 127), round(U[i][0] * 65535), round(U[i][1] * 65535), t)
        if q not in v: v[q] = len(pos); pos.append(q[:3]); nor.append(q[3:6] + (0,)); uv.append(q[6:8]); pa.append((t, round(A[i] * 255), 0, 0))
        idx.append(v[q])
    meshes.append((name, np.array(pos, 'i2'), np.array(nor, 'i1'), np.array(uv, 'u2'), np.array(pa, 'u1'), np.array(idx, 'u2'))); print('  ', name, 'tris', len(idx) // 3, 'verts', len(pos))

info = {}
for k in KINDS:
    P, N, U, T, size = collect(k); tris = [(i, i + 1, i + 2) for i in range(0, len(P), 3)]
    body = [i for i in range(len(T)) if T[i] != 3]; cor = lambda L, src_: [src_[i * 3 + j] for i in L for j in range(3)]
    shell = BVHTree.FromPolygons(P, [tris[i] for i in body]); closed = BVHTree.FromPolygons(P, tris)
    A = ao(P, N, shell); g = [i for i in range(len(T)) if T[i] == 3]
    emit(k, cor(body, P), cor(body, N), cor(body, U), [T[i] for i in body], cor(body, A)); emit(k + '_glass', cor(g, P), cor(g, N), cor(g, U), [3] * len(g), [1] * (3 * len(g)))
    # far version: only faces with a clear view to the outside, windows included, then collapsed
    keep = []
    for i, t in enumerate(tris):
        c = (P[t[0]] + P[t[1]] + P[t[2]]) / 3; w = (P[t[1]] - P[t[0]]).cross(P[t[2]] - P[t[0]])
        if w.length < 1e-9 or T[i] == 5: continue
        w.normalize(); see = 0
        for h in H:
            v = Vector(h)
            if v.y < -.1: v.y = -v.y
            if T[i] == 3 and v.dot(w) < 0: w = -w
            if v.dot(w) > .1 and closed.ray_cast(c + w * .004, v, 6)[0] is None: see += 1
            if see > 1: break
        if see > 1: keep.append(i)
    me = bpy.data.meshes.new(k); weld = {}; vs = []; fs = []; ft = []
    for i in keep:
        q = [weld.setdefault((round(P[j].x, 3), round(P[j].y, 3), round(P[j].z, 3)), len(weld)) for j in tris[i]]
        if len(set(q)) == 3: fs.append(q); ft.append(i)
    vs = [None] * len(weld)
    for p, i in weld.items(): vs[i] = p
    me.from_pydata(vs, [], fs); lay = me.uv_layers.new(name='uv')
    for m in range(6): me.materials.append(bpy.data.materials.new('p%d' % m))
    for p, i in zip(me.polygons, ft):
        p.material_index = T[i]
        for l, j in zip(p.loop_indices, tris[i]): lay.data[l].uv = U[j]
    o = bpy.data.objects.new(k, me); sc.collection.objects.link(o); md = o.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, FAR / len(fs)); md.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.set_sharp_from_angle(angle=math.radians(42)) if hasattr(ev, 'set_sharp_from_angle') else None; ev.calc_loop_triangles(); uv = ev.uv_layers[0].data; nr = ev.corner_normals
    fp, fn, fu, ftt = [], [], [], []
    for t in ev.loop_triangles:
        for l in t.loops: fp.append(ev.vertices[ev.loops[l].vertex_index].co.copy()); fn.append(nr[l].vector.copy()); fu.append(tuple(uv[l].uv))
        ftt.append(ev.polygons[t.polygon_index].material_index)
    emit(k + '_far', fp, fn, fu, ftt, ao(fp, fn, closed)); info[k] = [round(size[2], 2), round(size[0], 2), round(size[1], 2)]

buf = bytearray(); V, AC, ME = [], [], []
def put(a, ct, ty, norm=False, target=None):
    while len(buf) % 4: buf.append(0)
    V.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, **({'target': target} if target else {}), **({'byteStride': a.nbytes // len(a)} if target == 34962 else {})}); buf.extend(a.tobytes())
    r = {'bufferView': len(V) - 1, 'componentType': ct, 'count': len(a), 'type': ty}
    if norm: r['normalized'] = True
    if ty == 'VEC3' and ct == 5122: r['min'] = a.min(0).tolist(); r['max'] = a.max(0).tolist()
    AC.append(r); return len(AC) - 1
def pad(a): return np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1)
for name, p, w, u, pa, ix in meshes:
    pp = pad(p); ap = put(pp, 5122, 'VEC3', target=34962); AC[ap]['min'] = AC[ap]['min'][:3]; AC[ap]['max'] = AC[ap]['max'][:3]
    ME.append({'name': name, 'primitives': [{'attributes': {'POSITION': ap, 'NORMAL': put(w, 5120, 'VEC3', True, 34962), 'TEXCOORD_0': put(u, 5123, 'VEC2', True, 34962), '_PA': put(pa, 5121, 'VEC4', False, 34962)}, 'indices': put(ix, 5123, 'SCALAR', target=34963)}]})
G = {'asset': {'version': '2.0'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(ME)))}], 'nodes': [{'name': m['name'], 'mesh': i} for i, m in enumerate(ME)],
     'meshes': ME, 'accessors': AC, 'bufferViews': V, 'buffers': [{'byteLength': len(buf)}], 'extras': {'dims': info}}
js = json.dumps(G, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf.extend(b'\0' * (-len(buf) % 4))
open(os.path.join(out, 'cars.glb'), 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
for nm, a in (('col', col), ('orm', orm)):
    im = Image.fromarray(a); im.save(os.path.join(out, 'cars_%s.webp' % nm), quality=86, method=6); im.resize((AW // 2, AH // 2), Image.LANCZOS).save(os.path.join(out, 'cars_%s_s.webp' % nm), quality=86, method=6)
print('dims', info); print({f: os.path.getsize(os.path.join(out, f)) for f in sorted(os.listdir(out)) if f.startswith('cars')})
