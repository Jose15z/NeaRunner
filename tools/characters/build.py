"""Builds public/characters/<id>.glb from specs.py.   MH_DATA=<folder> python build.py [id ...]

The exported skeleton is made for the game's animator: in the rest pose every bone has an
identity rotation, arms and legs hang straight down and the character faces -Z. The inverse
bind matrices take care of the difference with the A-pose the body was modelled in, so the
skin is only bent once.
"""
import json, struct, sys, os
import numpy as np
import mh, gear
from specs import CHARACTERS

OUT = os.environ.get('RAW_OUT', 'raw')
FLIP = np.array([-0.1, 0.1, -0.1])  # decimetres facing +Z -> metres facing -Z
# game joint names for the bones the animator drives; fingers keep their own
NAMES = {
    'Root': 'root', 'pelvis': 'hips', 'spine_01': 'torso', 'spine_02': 'spine', 'spine_03': 'chest', 'neck_01': 'neck', 'head': 'head',
    'clavicle': 'clavicle', 'upperarm': 'shoulder', 'lowerarm': 'elbow', 'hand': 'hand', 'thigh': 'hip', 'calf': 'knee', 'foot': 'foot', 'ball': 'toe', 'carry': 'carry',
}
MORPHS = {
    'mouthOpen': {'mouth-open': 1.0},
    'smile': {'mouth-corner-puller': 0.9},
    'blink': {'eye-left-closure': 1.0, 'eye-right-closure': 1.0},
    'browUp': {'eyebrows-left-up': 1.0, 'eyebrows-right-up': 1.0},
    'browDown': {'eyebrows-left-down': 1.0, 'eyebrows-right-down': 1.0},
}


def game_name(b):
    s = ''
    if b[-2:] in ('_l', '_r'):
        b, s = b[:-2], b[-1].upper()
    return NAMES.get(b, b.replace('_0', '')) + s


def rot_between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def skeleton(v):
    """Rest offsets and inverse bind matrices (bind = the modelled A-pose, rest = limbs straight down)."""
    bones, order, _, _ = mh.rig()
    head = {n: mh.joint_pos(v, bones[n]['head']) * FLIP for n in order}
    tail = {n: mh.joint_pos(v, bones[n]['tail']) * FLIP for n in order}
    R, down = {}, np.array([0, -1.0, 0])
    for n in order:
        k = n[:-2]
        if k in ('upperarm', 'lowerarm', 'thigh', 'calf'):
            R[n] = rot_between(tail[n] - head[n], down)
        elif k == 'hand':
            R[n] = rot_between(R[bones[n]['parent']] @ (head['middle_01' + n[-2:]] - head[n]), down) @ R[bones[n]['parent']]
        elif k[:-3] in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            R[n] = R[bones[n]['parent']]
        else:
            R[n] = np.eye(3)
    local, world, ibm = [], {}, []
    for n in order:
        p = bones[n]['parent']
        off = R[p] @ (head[n] - head[p]) if p else head[n]
        world[n] = (world[p] if p else 0) + off
        local.append(off)
        m = np.eye(4)
        m[:3, :3] = R[n]
        m[:3, 3] = -R[n] @ head[n]
        ibm.append(m)
    return order, bones, local, ibm, world, R, head


def normals(p, faces):
    n = np.zeros_like(p)
    for f in faces:
        for i in range(1, len(f) - 1):
            c = np.cross(p[f[i]] - p[f[0]], p[f[i + 1]] - p[f[0]])
            for k in (f[0], f[i], f[i + 1]):
                n[k] += c
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def fabric_uv(p, W, order, info):
    """Second UV set in real units, wrapped around the torso and each limb.

    x: 0..1 once around the body (0.25 = front centre, 0.75 = back centre); y: metres.
    The torso uses y 0..1, sleeves and trouser legs live at y 1..2, so shirt prints never
    repeat on the sleeves.
    """
    head = info[6]
    arm = W[:, [i for i, n in enumerate(order) if n.startswith(('upperarm', 'lowerarm', 'hand'))]].sum(1)
    hips = head['pelvis']
    a = np.arctan2(p[:, 0], -(p[:, 2] - hips[2] * 0.6)) / (2 * np.pi)
    uv = np.stack([0.25 - a, p[:, 1] - hips[1] + 0.12], 1)
    sleeve, on_sleeve = uv.copy(), arm > 0.5
    for s in 'lr':
        h, t = head['upperarm_' + s], head['hand_' + s]
        d = (t - h) / np.linalg.norm(t - h)
        q = p - h
        along = q @ d
        r = q - along[:, None] * d
        side = np.cross(d, [0, 0, 1.0]); side /= np.linalg.norm(side)
        fwd = np.cross(side, d)
        m = np.sign(p[:, 0]) == np.sign(h[0])
        sleeve[m] = np.stack([np.arctan2(r @ side, r @ fwd) / (2 * np.pi) * 0.4 + 0.5, 1.6 - along], 1)[m]
    return uv, sleeve, on_sleeve


def components(faces):
    """Loose parts of a mesh, largest first."""
    par = {}

    def f(x):
        par.setdefault(x, x)
        while par[x] != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for a, _ in faces:
        for b in a[1:]:
            par[f(a[0])] = f(b)
    g = {}
    for q in faces:
        g.setdefault(f(q[0][0]), []).append(q)
    return sorted(g.values(), key=lambda l: -len(l))


def pack_mesh(p, n, uvs, faces, W, uv1=None, morph=None):
    """Splits vertices on UV seams and triangulates."""
    key, vi, ti, tri = {}, [], [], []
    shift, on = [], []
    sleeves = None
    if isinstance(uv1, tuple):
        uv1, sleeves = uv1[0], uv1[1:]
    for fv, ft in faces:
        # a face belongs to the torso or to a sleeve as a whole, so prints do not smear across the armhole
        side = 0
        if uv1 is not None and sleeves is not None:
            side = int(sleeves[1][fv].mean() > 0.5)
        us = None if uv1 is None else (sleeves[0] if side else uv1)[fv, 0]
        turn = 0.4 if side else 1
        ids = []
        for j, (a, b) in enumerate(zip(fv, ft)):
            # keep a face that crosses the seam of the cylindrical UV in one piece
            s = 1 if us is not None and us.max() - us.min() > turn / 2 and us[j] < us.max() - turn / 2 else 0
            k = (a, b, s * turn, side)
            if k not in key:
                key[k] = len(vi); vi.append(a); ti.append(b); shift.append(s * turn); on.append(side)
            ids.append(key[k])
        for i in range(1, len(ids) - 1):
            tri.append((ids[0], ids[i], ids[i + 1]))
    vi, ti = np.array(vi), np.array(ti)
    out = {'POSITION': p[vi], 'NORMAL': n[vi], 'TEXCOORD_0': np.stack([uvs[ti, 0], 1 - uvs[ti, 1]], 1)}
    if uv1 is not None:
        base = uv1[vi] if sleeves is None else np.where(np.array(on)[:, None] > 0, sleeves[0][vi], uv1[vi])
        out['TEXCOORD_1'] = base + np.stack([np.array(shift), np.zeros(len(vi))], 1)
    w = W[vi]
    j = np.argsort(-w, 1)[:, :4]
    k = np.take_along_axis(w, j, 1)
    k = np.where(k < 0.01, 0, k)
    k /= np.maximum(k.sum(1, keepdims=True), 1e-6)
    out['JOINTS_0'], out['WEIGHTS_0'] = np.where(k > 0, j, 0), k
    return out, np.array(tri), {m: d[vi] for m, d in (morph or {}).items()}


class Glb:
    def __init__(self):
        self.bin, self.views, self.acc = bytearray(), [], []

    def add(self, a, ctype, kind, target=None, norm=False):
        a = np.ascontiguousarray(a)
        raw = a.tobytes()
        while len(self.bin) % 4:
            self.bin += b'\0'
        self.views.append({'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(raw), **({'target': target} if target else {})})
        self.bin += raw
        acc = {'bufferView': len(self.views) - 1, 'componentType': ctype, 'count': len(a), 'type': kind}
        if kind == 'VEC3' and ctype == 5126:
            acc['min'], acc['max'] = a.min(0).tolist(), a.max(0).tolist()
        self.acc.append(acc)
        return len(self.acc) - 1

    def write(self, path, g):
        g.update(asset={'version': '2.0', 'generator': 'nea-runner tools/characters'}, buffers=[{'byteLength': len(self.bin)}], bufferViews=self.views, accessors=self.acc)
        j = json.dumps(g, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)


def cut_height(v, bones, k):
    kn, hp = (mh.joint_pos(v, bones[b]['head'])[1] for b in ('calf_l', 'thigh_l'))
    return kn + (hp - kn) * k


def sampled(p, w, faces):
    """Points spread over the faces, so a strap is laid on the cloth and not on its few vertices."""
    K = [(i / 4, j / 4) for i in range(5) for j in range(5)]
    q = np.array([(f if len(f) == 4 else [*f[:3], f[2]]) for f, _ in faces])
    P = [(a[q[:, 0]] * (1 - u) + a[q[:, 1]] * u) * (1 - t) + (a[q[:, 3]] * (1 - u) + a[q[:, 2]] * u) * t for a in (p, w) for u, t in K]
    n = len(K)
    return np.concatenate(P[:n]), np.concatenate(P[n:])


def v_ankle(v, bones):
    return mh.joint_pos(v, bones['foot_l']['head'])[1]


def drape(p, v, bones, order):
    """Weights of a long skirt: they only depend on the position, so pleats never tear apart."""
    smooth = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    hip, knee = (mh.joint_pos(v, bones[b]['head']) for b in ('thigh_l', 'calf_l'))
    w = np.zeros((len(p), len(order)))
    thigh = smooth((hip[1] + 0.3 - p[:, 1]) / 1.6)
    calf = smooth((knee[1] + 0.8 - p[:, 1]) / 2.4) * 0.85
    left = smooth(p[:, 0] * np.sign(hip[0]) / 1.7 / 2 + 0.5)
    for s, k in (('l', left), ('r', 1 - left)):
        w[:, order.index('thigh_' + s)] = thigh * k * (1 - calf)
        w[:, order.index('calf_' + s)] = thigh * k * calf
    w[:, order.index('pelvis')] = 1 - thigh
    return w


def assemble(spec):
    """All the parts of a dressed person: ([(slot, attributes, triangles, morphs)], skeleton info)."""
    race = spec['body'].get('race', (0.4, 0.3, 0.3))
    v = mh.shape(**spec['body'])
    ground = mh.joint_pos(v, mh.rig()[0]['Root']['head'])[1]
    v[:, 1] -= ground
    info = skeleton(v)
    order, bones, local, ibm, world, _, head = info
    # one extra bone in the left palm: things that hang from it stay upright while the arm swings
    order, bones = [*order, 'carry_l'], {**bones, 'carry_l': {'parent': 'hand_l'}}
    palm = info[5]['hand_l'] @ (head['middle_01_l'] - head['hand_l'])
    local.append(palm)
    head['carry_l'] = head['middle_01_l']
    m = np.eye(4); m[:3, 3] = -head['carry_l']
    ibm.append(m)
    info = (order, *info[1:])
    W = np.pad(mh.rig()[2], ((0, 0), (0, 1)))
    morphs = {k: mh.expression(t, race) for k, t in MORPHS.items()}
    base_uv, body = mh.base()[1], mh.base()[2]
    meshes = []  # (name, attributes, triangles, morphs)

    pieces, surface, haired, coat = [], [], [], []
    hidden, layered = np.zeros(len(v), bool), {}
    for slot, part in spec['parts'].items():
        c = mh.Clothes(part['from'])
        pieces.append((slot, part, c))
        d = np.zeros(len(v), bool)
        if len(c.delete):
            d[c.delete] = True
        if 'comp' in part:  # one piece of an outfit only hides the skin at its own height
            y = c.fit(v)[[i for k in part['comp'] for f, _ in components(c.faces)[k] for i in f], 1]
            d &= (v[:, 1] > y.min() + 0.15) & (v[:, 1] < y.max())
        if 'above' in part:  # shorts leave the rest of the leg bare
            d &= v[:, 1] > cut_height(v, bones, part['above']) + 0.15
        if part.get('hides_legs'):
            legs = W[:, [i for i, n in enumerate(order) if n.startswith(('thigh', 'calf'))]].sum(1)
            d |= (legs > 0.7) & (v[:, 1] > c.fit(v)[:, 1].min() + 0.5)
        if part.get('optional'):
            layered[slot] = d
        else:
            hidden |= d

    # ---- skin: face (with expressions), body, and the patches optional clothes cover
    bn = normals(v * FLIP, [f for f, _ in body])
    hw = W[:, order.index('head')] + W[:, order.index('neck_01')]
    groups = {}
    for fv, ft in body:
        if hidden[fv].all():
            continue
        name = 'face' if hw[fv].min() > 0.5 else 'body'
        covers = [slot for slot, d in layered.items() if d[fv].all()]
        if covers:
            name = '~'.join(['under', *covers])
        groups.setdefault(name, []).append((fv, ft))
    for name, f in groups.items():
        m = {k: d * FLIP for k, d in morphs.items()} if name == 'face' else None
        meshes.append((name, *pack_mesh(v * FLIP, bn, base_uv, f, W, None, m)))

    for slot, part, c in pieces:
        p = c.fit(v)
        cw = c.weights(W)
        faces = c.faces
        if 'comp' in part:
            faces = [f for k in part['comp'] for f in components(c.faces)[k]]
        if 'above' in part:  # cut the garment, height given between knee (0) and hip (1)
            cut = cut_height(v, bones, part['above'])
            faces = [f for f in faces if p[f[0], 1].mean() > cut]
            low = np.array(sorted({i for f, _ in faces for i in f}))
            low = low[p[low, 1] < cut + 0.35]
            p[low, 1] = np.where(p[low, 1] < cut + 0.2, cut, p[low, 1])
        if part.get('sleeveless'):
            arm = cw[:, [i for i, n in enumerate(order) if n.startswith(('upperarm', 'lowerarm', 'hand'))]].sum(1)
            faces = [f for f in faces if arm[f[0]].max() < 0.55]
        if 'back_only' in part:
            faces = [f for f in faces if p[f[0], 2].mean() > part['back_only']]
        if part.get('drape'):
            cw = drape(p, v, bones, order)
        n = normals(p * FLIP, [f for f, _ in faces])
        if part.get('cuff'):  # leggings and socks: the last stretch sits outside the shoe
            low = np.clip((v_ankle(v, bones) + 1.4 - p[:, 1]) / 0.8, 0, 1)[:, None]
            p = p + n * np.sign(FLIP) * low * part['cuff'] * 10
        if part.get('offset'):
            p = p + n * np.sign(FLIP) * part['offset'] * 10
        if part.get('spin'):  # cap worn backwards
            m = p.mean(0); m[2] = v[mh.base()[3]['joint-head-2']].mean(0)[2]
            p = (p - m) * [-1, 1, -1] + m
        if part.get('grow'):
            m = p.mean(0); p = (p - m) * part['grow'] + m
        if part.get('move'):
            p = p + np.array(part['move']) * 10
        if part.get('rigid'):
            cw = np.zeros_like(cw); cw[:, order.index(part['rigid'])] = 1
        m = None
        if part.get('face'):
            m = {k: (c.fit(v + d) - c.fit(v)) * FLIP for k, d in morphs.items()}
        uv1 = fabric_uv(p * FLIP, cw, order, info) if part.get('fabric', True) else None
        if slot == 'hair' and 'under_hat' in part:
            # hair that a hat would flatten: a separate mesh, not drawn while a hat is worn
            ht = mh.joint_pos(v, bones['head']['head'])[1]
            top = p[:, 1].max()
            brim = ht + (top - ht) * part['under_hat']
            tall = [f for f in faces if p[f[0], 1].mean() > brim]
            ids = {id(f) for f in tall}
            meshes.append(('hairTop', *pack_mesh(p * FLIP, n, c.uvs, tall, cw, uv1, m)))
            faces = [f for f in faces if id(f) not in ids]
        meshes.append((slot, *pack_mesh(p * FLIP, n, c.uvs, faces, cw, uv1, m)))
        if slot == 'jacket':
            coat.append(sampled(p * FLIP, cw, faces))
        if not part.get('optional') and not part.get('face') and slot not in ('shoes', 'hat'):
            (haired if slot == 'hair' else surface).append(sampled(p * FLIP, cw, faces))

    # ---- accessories, fitted over the dressed body
    seen = np.array(sorted({i for f, _ in body for i in f}))
    surface.append(((v * FLIP)[seen], W[seen]))
    ctx, over_hair, over_coat = (gear.Ctx(np.concatenate([a for a, _ in l]), np.concatenate([b for _, b in l]), order, head) for l in (surface, surface + haired, surface + coat))
    ctx.skin = over_hair.skin = over_coat.skin = (v * FLIP)[seen]
    on = {'headband': over_hair, 'headphones': over_hair, 'fannyPack': over_coat, 'backpack': over_coat}
    for tag, make in spec.get('gear', {}).items():
        for slot, (p, u, f, w) in make(on.get(tag, ctx)).items():
            f = [(q, q) for q in f]
            n = normals(p, [q for q, _ in f])
            meshes.append((f'{tag}~{slot}', *pack_mesh(p, n, u, f, w, u)))

    return meshes, (v, body, bones, local, ibm, order)


def build(cid, spec):
    meshes, (v, body, bones, local, ibm, order) = assemble(spec)
    b = Glb()
    nodes = [{'name': game_name(n), 'translation': [round(float(x), 5) for x in local[i]]} for i, n in enumerate(order)]
    for i, n in enumerate(order):
        if bones[n]['parent']:
            nodes[order.index(bones[n]['parent'])].setdefault('children', []).append(i)
    skin = {'joints': list(range(len(order))), 'skeleton': 0, 'inverseBindMatrices': b.add(np.array([m.T for m in ibm], np.float32).reshape(-1, 16), 5126, 'MAT4')}
    gm, roots = [], [0]
    for name, at, tri, mo in meshes:
        A = {
            'POSITION': b.add(at['POSITION'].astype(np.float32), 5126, 'VEC3', 34962),
            'NORMAL': b.add(at['NORMAL'].astype(np.float32), 5126, 'VEC3', 34962),
            'TEXCOORD_0': b.add(at['TEXCOORD_0'].astype(np.float32), 5126, 'VEC2', 34962),
            'JOINTS_0': b.add(at['JOINTS_0'].astype(np.uint8), 5121, 'VEC4', 34962),
            'WEIGHTS_0': b.add(at['WEIGHTS_0'].astype(np.float32), 5126, 'VEC4', 34962),
        }
        if 'TEXCOORD_1' in at:
            A['TEXCOORD_1'] = b.add(at['TEXCOORD_1'].astype(np.float32), 5126, 'VEC2', 34962)
        prim = {'attributes': A, 'indices': b.add(tri.astype(np.uint16).reshape(-1), 5123, 'SCALAR', 34963)}
        mesh = {'name': name, 'primitives': [prim]}
        if mo:
            prim['targets'] = [{'POSITION': b.add(d.astype(np.float32), 5126, 'VEC3', 34962)} for d in mo.values()]
            mesh['extras'] = {'targetNames': list(mo)}
        gm.append(mesh)
        nodes.append({'name': name, 'mesh': len(gm) - 1, 'skin': 0})
        roots.append(len(nodes) - 1)
    os.makedirs(OUT, exist_ok=True)
    b.write(f'{OUT}/{cid}.glb', {'scene': 0, 'scenes': [{'nodes': roots}], 'nodes': nodes, 'meshes': gm, 'skins': [skin]})
    top = (v * FLIP)[[i for f, _ in body for i in f]][:, 1].max()
    print(cid, f'{top:.2f} m', {m[0]: len(m[2]) for m in meshes}, 'tris', sum(len(m[2]) for m in meshes), f'{len(b.bin) / 1e6:.2f} MB')


if __name__ == '__main__':
    for cid in sys.argv[1:] or CHARACTERS:
        build(cid, CHARACTERS[cid])
