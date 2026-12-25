"""People of the street: posed, coloured per vertex and without skeleton (cheap to draw by the dozen).

MH_DATA=<folder> RAW_OUT=<folder> python crowd.py  ->  <RAW_OUT>/crowd.glb, one mesh per person and part.
"""
import copy, os, sys
import numpy as np
from PIL import Image
import build as B
import dog
from specs import CHARACTERS

TEX = os.path.join(os.path.dirname(__file__), '../../public/characters/tex')

STAND = {'shoulderL': (.05, 0, -.1), 'shoulderR': (.02, 0, .12), 'elbowL': (.25, 0, 0), 'elbowR': (.2, 0, 0), 'hipL': (.04, 0, -.05), 'hipR': (-.02, 0, .06), 'kneeL': (-.06, 0, 0)}
PHONE = {**STAND, 'shoulderR': (.55, 0, .05), 'elbowR': (1.75, 0, -.25), 'head': (-.35, -.08, 0), 'neck': (-.12, 0, 0), 'handR': (.2, 0, 0)}
CALL = {**STAND, 'shoulderR': (.75, 0, .5), 'elbowR': (2.35, 0, -.35), 'head': (0, .1, -.12)}
HIPS = {**STAND, 'shoulderL': (-.45, .4, -.75), 'elbowL': (1.7, 0, .3), 'shoulderR': (-.45, -.4, .75), 'elbowR': (1.7, 0, -.3)}
WALK = {'hipL': (.42, 0, 0), 'kneeL': (-.12, 0, 0), 'footL': (.12, 0, 0), 'hipR': (-.32, 0, 0), 'kneeR': (-.35, 0, 0), 'footR': (-.25, 0, 0), 'shoulderL': (-.35, 0, -.08), 'elbowL': (.25, 0, 0), 'shoulderR': (.4, 0, .08), 'elbowR': (.45, 0, 0), 'torso': (-.05, 0, 0)}
WAVE = {**STAND, 'shoulderR': (.4, 0, 1.9), 'elbowR': (.2, 0, .9), 'head': (.05, -.15, 0)}

# seated people keep their hips at the origin so any saddle can carry them
RIDE = {'_seat': 1, 'torso': (-.2, 0, 0), 'neck': (.1, 0, 0), 'hipL': (1.22, 0, -.24), 'hipR': (1.22, 0, .24), 'kneeL': (-1.3, 0, 0), 'kneeR': (-1.3, 0, 0), 'footL': (.1, 0, 0), 'footR': (.1, 0, 0), 'shoulderL': (.85, 0, -.28), 'shoulderR': (.85, 0, .28), 'elbowL': (.45, 0, 0), 'elbowR': (.45, 0, 0)}
CYCLE = {**RIDE, 'torso': (-.42, 0, 0), 'neck': (.3, 0, 0), 'hipL': (.62, 0, -.06), 'kneeL': (-.55, 0, 0), 'hipR': (1.35, 0, .06), 'kneeR': (-1.5, 0, 0), 'shoulderL': (1.12, 0, -.2), 'shoulderR': (1.12, 0, .2), 'elbowL': (.3, 0, 0), 'elbowR': (.3, 0, 0)}

# (body and clothes of, skin texture, pose, slots worn, colours)
SHIRT, BASE = 'shirt', ('face', 'body', 'eyes', 'brows', 'shirt', 'pants', 'shoes', 'hair', 'hairTop', 'skirt', 'mustache')
PEOPLE = [
    ('nea', 'skin-nea', PHONE, (), dict(shirt='#d8d3c8', pants='#2b3446', shoes='#e8e8e8', hair='#15100d')),
    ('cobradora', 'skin-silletera', WALK, (), dict(shirt='#2f7f8a', pants='#23262e', shoes='#6b3f2a', hair='#241510')),
    ('mototaxista', 'skin-mototaxista', HIPS, (), dict(shirt='#b5402f', pants='#2f3d57', shoes='#2a2320', hair='#1a1310')),
    ('empanadera', 'skin-empanadera', STAND, ('apron~gear',), dict(shirt='#e9e4da', skirt='#6d3b57', shoes='#2b2b2b', hair='#1d1512', apron='#efe9dc')),
    ('reguetonero', 'skin-hincha', CALL, (), dict(shirt='#30343c', pants='#8a8272', shoes='#f1f1f1', hair='#120d0b')),
    ('busetero', 'skin-busetero', WALK, ('hat',), dict(shirt='#e6dfcf', pants='#4b4436', shoes='#3a2a1e', hair='#777', hat='#d9cba6', mustache='#8b8680')),
    ('senora', 'skin-senora', WALK, ('glasses',), dict(shirt='#7a93b5', skirt='#3d4256', shoes='#2b2525', hair='#c9c4bd', glasses='#222')),
    ('runner', 'skin-runner', WALK, ('headphones~pads',), dict(shirt='#e07a5f', pants='#1f2a3a', shoes='#f4f4f4', hair='#4a2d1c')),
    ('arriero', 'skin-arriero', STAND, (), dict(shirt='#6f8f5a', pants='#54483a', shoes='#4a3524', hair='#2a211b', mustache='#2a211b')),
    ('cobradora', 'skin-cobradora', WAVE, ('glasses',), dict(shirt='#c9a13b', pants='#3b4c6b', shoes='#d9d2c4', hair='#5b3420', glasses='#5a2230')),
    ('mototaxista', 'skin-mototaxista', RIDE, ('helmet', 'visor', 'vest'), dict(shirt='#39424f', pants='#2f4a70', shoes='#1f1c1a', hair='#1a1310', helmet='#e9e9e6', visor='#0c0f12', vest='#c9ef12')),
    ('mototaxista', 'skin-mototaxista', RIDE, ('helmet', 'visor', 'vest'), dict(shirt='#6b2f2a', pants='#23262c', shoes='#e8e4dc', hair='#1a1310', helmet='#b3161d', visor='#0c0f12', vest='#c9ef12')),
    ('runner', 'skin-runner', CYCLE, (), dict(shirt='#39b3c9', pants='#1f2a3a', shoes='#f4f4f4', hair='#4a2d1c')),
    ('nea', 'skin-nea', CYCLE, (), dict(shirt='#f0a321', pants='#2b3446', shoes='#e8e8e8', hair='#15100d')),
]
SHADE = {'shirt': {'nea': 'suit06', 'mototaxista': 'suit06', 'reguetonero': 'suit06', 'cobradora': 'fsuit01', 'runner': 'fsuit01', 'empanadera': 'fsuit01', 'senora': 'elegant', 'arriero': 'suit03'},
         'pants': {'mototaxista': 'denim', 'busetero': 'denim', 'nea': 'cargo', 'reguetonero': 'cargo'}}
HAIR = {'nea': 'male02', 'cobradora': 'long01', 'mototaxista': 'short01', 'empanadera': 'bun', 'reguetonero': 'short02', 'senora': 'bun', 'arriero': 'short01', 'runner': 'ponytail'}


def rot(e):
    c, s = np.cos(e), np.sin(e)
    X = np.array([[1, 0, 0], [0, c[0], -s[0]], [0, s[0], c[0]]])
    Y = np.array([[c[1], 0, s[1]], [0, 1, 0], [-s[1], 0, c[1]]])
    Z = np.array([[c[2], -s[2], 0], [s[2], c[2], 0], [0, 0, 1]])
    return X @ Y @ Z


def skin_matrices(pose, bones, local, ibm, order):
    world, out = {}, []
    for i, n in enumerate(order):
        m = np.eye(4); m[:3, 3] = local[i]
        g = B.game_name(n)
        if g in pose:
            m[:3, :3] = rot(np.array(pose[g], float))
        elif g[:5] in ('index', 'middl', 'ring1', 'ring2', 'ring3', 'pinky'):
            m[:3, :3] = rot(np.array([0, 0, .35 if g.endswith('L') else -.35]))
        p = bones[n]['parent']
        world[n] = world[p] @ m if p else m
        out.append(world[n] @ ibm[i])
    return np.array(out)


linear = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
hexa = lambda h: linear(np.array([int(h[1:][i * len(h[1:]) // 3:(i + 1) * len(h[1:]) // 3] * (2 if len(h) == 4 else 1), 16) for i in range(3)]) / 255)
_img = {}


def sample(name, uv):
    if name not in _img:
        im = Image.open(f'{TEX}/{name}.webp').convert('RGBA')
        im.thumbnail((512, 512))
        _img[name] = np.asarray(im, float) / 255
    a = _img[name]
    h, w = a.shape[:2]
    x, y = (np.mod(uv[:, 0], 1) * (w - 1)).astype(int), (np.mod(uv[:, 1], 1) * (h - 1)).astype(int)
    return linear(a[y, x, :3])


def scalp(parts):
    """Under the hair the head takes the hair's colour and sinks a little, so no bald patch shows through."""
    hair = [x for x in parts if x[0] in ('hair', 'hairTop')]
    face = next((x for x in parts if x[0] == 'face'), None)
    brows = next((x for x in parts if x[0] == 'brows'), None)
    if not hair or face is None or brows is None:
        return
    h = np.concatenate([x[1] for x in hair])
    tone = np.median(np.concatenate([x[3] for x in hair]), 0) * .8
    _, p, n, c, _ = face
    near = np.concatenate([np.sqrt(((q[:, None] - h[None]) ** 2).sum(-1)).min(1) for q in np.array_split(p, len(p) // 400 + 1)])
    top = brows[1][:, 1].max()
    zone = (p[:, 1] > top + .035) | ((n[:, 2] > .1) & (p[:, 1] > top - .11))
    k = np.clip((.026 - near) / .012, 0, 1) * zone
    c += (tone - c) * k[:, None]
    p -= n * (.006 * k)[:, None]


def main():
    b, nodes, gm = B.Glb(), [], []
    for k, (who, skin, pose, extra, col) in enumerate(PEOPLE):
        spec = copy.deepcopy({**CHARACTERS[who], 'gear': {t: f for t, f in CHARACTERS[who]['gear'].items() if any(e.startswith(t + '~') for e in extra)}})
        meshes, (v, body, bones, local, ibm, order) = B.assemble(spec)
        M = skin_matrices(pose, bones, local, ibm, order)
        parts, low = [], 9
        W = {B.game_name(n): (M[i] @ np.linalg.inv(ibm[i]))[:3, 3] for i, n in enumerate(order)}
        seat = (W['hipL'] + W['hipR']) / 2
        for slot, at, tri, _ in meshes:
            under = slot.startswith('under') and not any(s in BASE for s in slot.split('~')[1:])
            if slot not in BASE and slot not in extra and not under:
                continue
            if 'helmet' in extra and slot.startswith('hair'):
                continue
            m = (M[at['JOINTS_0']] * at['WEIGHTS_0'][..., None, None]).sum(1)
            p = np.einsum('nij,nj->ni', m[:, :3, :3], at['POSITION']) + m[:, :3, 3]
            n = np.einsum('nij,nj->ni', m[:, :3, :3], at['NORMAL'])
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
            uv = at['TEXCOORD_0']
            if slot in ('face', 'body') or under:
                c = sample(skin, uv)
            elif slot == 'eyes':
                c = sample('eyes-brown', uv)
            elif slot == 'brows':
                c = np.repeat(hexa(col['hair'])[None] * .6, len(p), 0)
            else:
                tag = 'hair' if slot == 'hairTop' else slot.split('~')[0]
                c = np.repeat(hexa(col.get(tag, '#222222'))[None], len(p), 0)
                tex = f'hair-{HAIR[who]}' if tag == 'hair' and who in HAIR else SHADE.get(slot, {}).get(who)
                if tex:
                    s = sample(tex, uv).mean(1, keepdims=True)
                    c = c * np.clip(s / max(np.median(s), .05), .45, 1.5)
            low = min(low, p[:, 1].min())
            parts.append((slot, p, n, c, tri))
        scalp(parts)
        for slot, p, n, c, tri in parts:
            p = p - (seat if '_seat' in pose else [0, low, 0])
            A = {'POSITION': b.add(p.astype(np.float32), 5126, 'VEC3', 34962), 'NORMAL': b.add(n.astype(np.float32), 5126, 'VEC3', 34962), 'COLOR_0': b.add(np.clip(c, 0, 1).astype(np.float32), 5126, 'VEC3', 34962)}
            gm.append({'name': f'{k}~{slot}', 'primitives': [{'attributes': A, 'indices': b.add(tri.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963)}]})
            nodes.append({'name': f'{k}~{slot}', 'mesh': len(gm) - 1})
        if '_seat' in pose:
            print('   hands', (W['handL'] - seat).round(2), 'feet', (W['footL'] - seat).round(2), (W['footR'] - seat).round(2))
        print(k, who, [s for s, *_ in parts], flush=True)
    for k, (p, n, c, tri) in enumerate(dog.dogs(hexa)):
        A = {name: b.add(a.astype(np.float32), 5126, 'VEC3', 34962) for name, a in (('POSITION', p), ('NORMAL', n), ('COLOR_0', c))}
        gm.append({'name': f'dog{k}~dog', 'primitives': [{'attributes': A, 'indices': b.add(tri.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963)}]})
        nodes.append({'name': f'dog{k}~dog', 'mesh': len(gm) - 1})
        print('dog', k, len(tri))
    os.makedirs(B.OUT, exist_ok=True)
    b.write(f'{B.OUT}/crowd.glb', {'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': gm})


if __name__ == '__main__':
    main()
