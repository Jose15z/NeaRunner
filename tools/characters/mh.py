"""Reads the CC0 MakeHuman data files (base mesh, shape targets, rig, clothes) with numpy.

Only the *data* is used, no MakeHuman/MPFB code. Units are decimetres, +Y up, the body faces +Z.
"""
import glob, gzip, json, os, re
from functools import lru_cache
import numpy as np

ROOT = os.environ.get('MH_DATA', 'mh')
DATA = f'{ROOT}/mpfb/src/mpfb/data'
ASSETS = f'{ROOT}/a'


def load_obj(path):
    """-> verts (N,3), uvs (M,2), faces [(vertex ids, uv ids, group)]"""
    v, vt, f, g = [], [], [], ''
    for line in open(path, errors='replace'):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt':
            vt.append([float(x) for x in p[1:3]])
        elif p[0] in 'go' and len(p) > 1:
            g = p[1]
        elif p[0] == 'f':
            idx = [q.split('/') for q in p[1:]]
            f.append(([int(q[0]) - 1 for q in idx], [int(q[1]) - 1 if len(q) > 1 and q[1] else 0 for q in idx], g))
    return np.array(v, float), np.array(vt or [[0, 0]], float), f


@lru_cache(None)
def base():
    v, vt, f = load_obj(f'{DATA}/3dobjs/base.obj')
    joints = {}
    for vi, _, g in f:
        if g.startswith('joint-'):
            joints.setdefault(g, set()).update(vi)
    body = [(a, b) for a, b, g in f if g == 'body']
    return v, vt, body, {k: sorted(s) for k, s in joints.items()}


@lru_cache(None)
def target(name):
    hits = glob.glob(f'{DATA}/targets/{name}.target.gz')
    if not hits:
        raise FileNotFoundError(name)
    d = np.zeros((len(base()[0]), 3))
    for line in gzip.open(hits[0], 'rt'):
        p = line.split()
        if len(p) == 4 and p[0].isdigit():
            d[int(p[0])] = [float(x) for x in p[1:]]
    return d


def _span(x, lo, mid, hi):
    """Weights of a 0..1 slider whose middle position is the average shape."""
    return {lo: max(0, 1 - 2 * x), mid: 1 - abs(2 * x - 1), hi: max(0, 2 * x - 1)}


def shape(gender=1.0, age=0.0, muscle=0.5, weight=0.5, height=0.5, proportions=0.6, race=(0.4, 0.3, 0.3), detail=None):
    """Body vertices. gender 0 woman..1 man, age 0 young adult..1 old, race = (african, asian, caucasian) mix."""
    v = base()[0].copy()
    G = {'female': 1 - gender, 'male': gender}
    A = {'young': 1 - age, 'old': age}
    M = _span(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle')
    W = _span(weight, 'minweight', 'averageweight', 'maxweight')
    H = _span(height, 'minheight', None, 'maxheight')
    P = _span(proportions, 'uncommonproportions', None, 'idealproportions')
    R = dict(zip(('african', 'asian', 'caucasian'), np.array(race) / sum(race)))
    for g, gw in G.items():
        for a, aw in A.items():
            for r, rw in R.items():
                if gw * aw * rw > 1e-4:
                    v += gw * aw * rw * target(f'macrodetails/{r}-{g}-{a}')
            for m, mw in M.items():
                for w, ww in W.items():
                    k = gw * aw * mw * ww
                    if k < 1e-4:
                        continue
                    v += k * target(f'macrodetails/universal-{g}-{a}-{m}-{w}')
                    for sub, S in (('height', H), ('proportions', P)):
                        for s, sw in S.items():
                            if s and sw > 1e-4:
                                v += k * sw * target(f'macrodetails/{sub}/{g}-{a}-{m}-{w}-{s}')
    for name, k in (detail or {}).items():
        # "both" expands to the left and the right version of a symmetric target
        for n in ([name.replace('*', s) for s in 'lr'] if '*' in name else [name]):
            v += k * target(n)
    return v


def expression(names, race):
    d = 0
    R = np.array(race) / sum(race)
    for n, k in names.items():
        for r, rw in zip(('african', 'asian', 'caucasian'), R):
            d = d + k * rw * target(f'expression/units/{r}/{n}')
    return d


@lru_cache(None)
def rig():
    bones = json.load(open(f'{DATA}/rigs/standard/rig.game_engine.json'))
    bones = bones.get('bones', bones)
    order = []
    while len(order) < len(bones):
        for n, b in bones.items():
            if n not in order and (not b['parent'] or b['parent'] in order):
                order.append(n)
    w = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']
    W = np.zeros((len(base()[0]), len(order)), np.float32)
    for n, l in w.items():
        for i, k in l:
            W[i, order.index(n)] = k
    s = W.sum(1, keepdims=True)
    return bones, order, np.divide(W, s, out=np.zeros_like(W), where=s > 0), s[:, 0] > 0


def joint_pos(v, spec):
    if spec['strategy'] == 'CUBE':
        return v[base()[3][spec['cube_name']]].mean(0)
    return v[spec['vertex_indices']].mean(0)


class Clothes:
    """A .mhclo garment: every vertex is tied to three body vertices plus an offset."""

    def __init__(self, path):
        hits = glob.glob(f'{ASSETS}/{path}/*.mhclo')
        self.dir = f'{ASSETS}/{path}'
        idx, wts, off, dele = [], [], [], []
        self.scale = {}
        mode, obj = None, None
        for line in open(hits[0], errors='replace'):
            p = line.split()
            if not p or p[0].startswith('#'):
                continue
            if p[0] == 'obj_file':
                obj = ' '.join(p[1:])
            elif p[0] in ('x_scale', 'y_scale', 'z_scale'):
                self.scale[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == 'verts':
                mode = 'v'
            elif p[0] == 'delete_verts':
                mode = 'd'
            elif mode == 'v' and re.match(r'^\d+$', p[0]):
                if len(p) == 1:
                    i = int(p[0]); idx.append([i, i, i]); wts.append([1, 0, 0]); off.append([0, 0, 0])
                elif len(p) >= 9:
                    idx.append([int(x) for x in p[:3]]); wts.append([float(x) for x in p[3:6]]); off.append([float(x) for x in p[6:9]])
                elif len(p) >= 6:
                    idx.append([int(x) for x in p[:3]]); wts.append([float(x) for x in p[3:6]]); off.append([0, 0, 0])
            elif mode == 'd' and re.match(r'^[\d\-]+$', p[0]):
                i = 0
                while i < len(p):
                    if i + 2 < len(p) and p[i + 1] == '-':
                        dele += range(int(p[i]), int(p[i + 2]) + 1); i += 3
                    else:
                        dele.append(int(p[i])); i += 1
        self.idx, self.wts, self.off = np.array(idx), np.array(wts, float), np.array(off, float)
        self.delete = np.array(sorted(set(dele)), int)
        self.verts, self.uvs, faces = load_obj(f'{self.dir}/{obj}')
        self.faces = [(a, b) for a, b, _ in faces]
        assert len(self.verts) == len(self.idx), (path, len(self.verts), len(self.idx))

    def fit(self, v):
        s = [abs(v[a][k] - v[b][k]) / d for k, (a, b, d) in enumerate(self.scale[c] for c in 'xyz')]
        return (v[self.idx] * self.wts[..., None]).sum(1) + self.off * s

    def weights(self, W):
        w = (W[self.idx] * np.clip(self.wts, 0, None)[..., None]).sum(1)
        return w / np.maximum(w.sum(1, keepdims=True), 1e-6)
