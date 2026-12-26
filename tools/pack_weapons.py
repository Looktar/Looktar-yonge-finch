# Free first-person weapons (CC-BY, by "bumstrum" on Sketchfab, see CREDITS.md) -> dist/models/w_*.glb + webp textures.
#   python3 -I tools/pack_weapons.py <dir with rifle.glb shotgun.glb pistol.glb> dist/models      (needs numpy, Pillow)
# Drops what the game never reads (tangents, spare UV sets, the stray Icosphere), stores the textures as webp next to the
# model (the arms are the same three images in every file, so they are written once) and keeps rig + animation as they are.
import io, json, struct, sys, os
import numpy as np
from PIL import Image

CT = {5120: ('i1', 1), 5121: ('u1', 1), 5122: ('i2', 2), 5123: ('u2', 2), 5125: ('u4', 4), 5126: ('f4', 4)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]

def pack(src, name, out):
    j, B = read(src)
    def view(i):
        v = j['bufferViews'][i]; return B[v.get('byteOffset', 0):][:v['byteLength']]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t, s = CT[a['componentType']]; c = NC[a['type']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0)
        if st and st != s * c:
            return np.stack([np.frombuffer(B, t, c, o + k * st) for k in range(a['count'])])
        return np.frombuffer(B, t, a['count'] * c, o).reshape(-1, c)
    # materials: which image is the arms' and what each one is for
    roles = {}
    for m in j['materials']:
        arms = m['name'] in ('arms', 'material'); p = m['pbrMetallicRoughness']; base = 'w_arms' if arms else 'w_' + name + ('_lens' if m['name'] == 'lens' else '')
        m['name'] = 'arms' if arms else 'lens' if m['name'] == 'lens' else 'gun'
        for k, t in (('col', p.get('baseColorTexture')), ('orm', p.get('metallicRoughnessTexture')), ('nor', m.get('normalTexture'))):
            if t and not (m['name'] == 'lens' and k == 'nor'): roles[j['textures'][t['index']]['source']] = (base, k)
        if m['name'] == 'lens': m.pop('normalTexture', None)
    imgs = []; remap = {}
    for i, (base, k) in sorted(roles.items()):
        f = '%s_%s.webp' % (base, k); im = Image.open(io.BytesIO(view(j['images'][i]['bufferView'])))
        if im.mode == 'P': im = im.convert('RGBA')
        im.save(os.path.join(out, f), 'WEBP', quality={'col': 88, 'orm': 84, 'nor': 92}[k], method=6)
        remap[i] = len(imgs); imgs.append({'uri': f, 'mimeType': 'image/webp'})
    tmap = {}; tex = []
    for i, t in enumerate(j['textures']):
        if t['source'] in remap: tmap[i] = len(tex); tex.append({'source': remap[t['source']], 'sampler': 0})
    for m in j['materials']:
        p = m['pbrMetallicRoughness']
        for o, k in ((p, 'baseColorTexture'), (p, 'metallicRoughnessTexture'), (m, 'normalTexture'), (m, 'occlusionTexture')):
            if k in o: o[k] = {'index': tmap[o[k]['index']]}
    # geometry and animation buffers, re-packed
    buf = bytearray(); views = []; accs = []; done = {}
    def put(i, small=False):
        if (i, small) in done: return done[(i, small)]
        a = j['accessors'][i]; d = acc(i); ct = a['componentType']
        if small and ct == 5125 and d.max() < 65535: d = d.astype('u2'); ct = 5123
        while len(buf) % 4: buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': d.nbytes}); buf.extend(d.tobytes())
        r = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(d), 'type': a['type']}
        if a.get('normalized'): r['normalized'] = True
        if a['type'] in ('SCALAR', 'VEC3') and ct == 5126: r['min'] = [float(x) for x in d.min(0)]; r['max'] = [float(x) for x in d.max(0)]
        accs.append(r); done[(i, small)] = len(accs) - 1; return len(accs) - 1
    meshes = []; mm = {}
    for i, m in enumerate(j['meshes']):
        if 'cosphere' in m.get('name', ''): continue
        pr = []
        for p in m['primitives']:
            at = {k: put(v) for k, v in p['attributes'].items() if k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')}
            pr.append({'attributes': at, 'indices': put(p['indices'], True), 'material': p['material']})
        mm[i] = len(meshes); meshes.append({'name': m['name'], 'primitives': pr})
    for n in j['nodes']:
        if 'mesh' in n:
            if n['mesh'] in mm: n['mesh'] = mm[n['mesh']]
            else: del n['mesh']
        n.pop('camera', None); n.pop('extensions', None)
    skins = [dict(s, inverseBindMatrices=put(s['inverseBindMatrices'])) for s in j.get('skins', [])]
    an = j['animations'][0]
    an = {'name': 'all', 'channels': an['channels'], 'samplers': [{'input': put(s['input']), 'output': put(s['output']), 'interpolation': 'LINEAR'} for s in an['samplers']]}
    J = {'asset': {'version': '2.0'}, 'scene': j.get('scene', 0), 'scenes': j['scenes'], 'nodes': j['nodes'], 'meshes': meshes, 'materials': j['materials'], 'skins': skins,
         'animations': [an], 'images': imgs, 'textures': tex, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf.extend(b'\0' * (-len(buf) % 4))
    f = os.path.join(out, 'w_%s.glb' % name)
    open(f, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
    print(name, os.path.getsize(f), [i['uri'] for i in imgs])

if __name__ == '__main__':
    for n in ('rifle', 'shotgun', 'pistol'): pack(os.path.join(sys.argv[1], n + '.glb'), n, sys.argv[2])
