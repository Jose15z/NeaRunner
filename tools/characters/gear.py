"""Accessories modelled on the finished, dressed body, so straps, chains and scarves lie on it.

Every maker returns (points, uvs, faces, weights): metres, facing -Z, in the bind pose.
`ctx` gives the clothed surface: ctx.p points, ctx.w bone weights, ctx.bone(name), ctx.head[name].
"""
import numpy as np
from scipy.spatial import ConvexHull, cKDTree

UP = np.array([0, 1.0, 0])


def unit(v):
    return v / np.linalg.norm(v)


def merge(*parts):
    P, U, F, W, n = [], [], [], [], 0
    for p, u, f, w in parts:
        P.append(p); U.append(u); W.append(w)
        F += [[i + n for i in q] for q in f]
        n += len(p)
    return np.concatenate(P), np.concatenate(U), F, np.concatenate(W)


class Ctx:
    def __init__(self, p, w, order, head):
        self.p, self.w, self.order, self.head = p, w, order, head
        self.tree = cKDTree(p)
        arm = [i for i, n in enumerate(order) if n.startswith(('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]
        self.arm = w[:, arm].sum(1)
        self.torso = self.arm < 0.35
        # the shoulders too, up to the joint: what straps and chains rest on
        self.trunk = np.abs(p[:, 0]) < abs(head['upperarm_l'][0]) * 0.98

    def bone(self, name):
        w = np.zeros(len(self.order)); w[self.order.index(name)] = 1
        return w

    def near(self, q, k=8):
        """Smooth weights from the closest points of the dressed body."""
        d, i = self.tree.query(q, k=k)
        g = 1 / (d + 0.004)
        w = (self.w[i] * g[..., None]).sum(1)
        return w / w.sum(1, keepdims=True)

    def rigid(self, q, name):
        return np.repeat(self.bone(name)[None], len(q), 0)


def loop(ctx, origin, normal, mask=None, n=56, gap=0.004, thick=0.012):
    """Closed curve hugging the body where a plane cuts it (convex, like anything under tension)."""
    normal = unit(np.array(normal, float))
    x = unit(np.cross(normal, [0, 0, 1.0]) if abs(normal[2]) < 0.9 else np.array([1.0, 0, 0]))
    y = np.cross(normal, x)
    p = ctx.p if mask is None else ctx.p[mask]
    q = p[np.abs((p - origin) @ normal) < thick] - origin
    q2 = np.stack([q @ x, q @ y], 1)
    h = q2[ConvexHull(q2).vertices]
    seg = np.linalg.norm(np.roll(h, -1, 0) - h, axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    h = np.concatenate([h, h[:1]])
    t = np.linspace(0, s[-1], n, endpoint=False)
    c = np.stack([np.interp(t, s, h[:, k]) for k in (0, 1)], 1)
    for _ in range(3):
        c = c * 0.5 + (np.roll(c, 1, 0) + np.roll(c, -1, 0)) * 0.25
    out = np.roll(c, -1, 0) - np.roll(c, 1, 0)
    out = np.stack([out[:, 1], -out[:, 0]], 1)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    if ((c - c.mean(0)) * out).sum() < 0:
        out = -out
    c = c + out * gap
    return origin + c[:, :1] * x + c[:, 1:] * y, out[:, :1] * x + out[:, 1:] * y, np.repeat(normal[None], n, 0), s[-1]


def sweep(c, out, up, section, closed=True, length=1.0, scale=None):
    """Sweeps a cross-section [(along up, outwards)] along a curve."""
    n, m = len(c), len(section)
    S = np.array(section)
    k = np.ones(n) if scale is None else np.asarray(scale)
    P = (c[:, None] + (S[:, :1][None] * up[:, None] + S[:, 1:][None] * out[:, None]) * k[:, None, None]).reshape(-1, 3)
    U = np.stack([np.repeat(np.arange(n) / n * length * 6, m), np.tile(np.arange(m) / m * 0.3, n)], 1)
    F = []
    for i in range(n if closed else n - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            d, e = ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m
            F.append([a, b, e, d])
    if not closed:
        F += [list(range(m))[::-1], [(n - 1) * m + j for j in range(m)]]
    # outward-facing winding
    a, b, d = P[F[0][0]], P[F[0][1]], P[F[0][3]]
    mid = P[:m].mean(0)
    if np.cross(b - a, d - a) @ ((a + b) / 2 - mid) < 0:
        F = [f[::-1] for f in F]
    return P, U, F


def flat(w, t):
    """Rounded strap section, w wide and t thick."""
    b = min(t, w) * 0.45
    return [(-w / 2, b * 0.6), (-w / 2 + b, t), (0, t * 1.08), (w / 2 - b, t), (w / 2, b * 0.6), (w / 2, 0), (0, -t * 0.1), (-w / 2, 0)]


def ring(r, n=10, squash=1.0):
    a = np.arange(n) / n * 2 * np.pi
    return list(zip(np.cos(a) * r, np.sin(a) * r * squash))


def blob(center, size, power=4.0, n=16, rot=None):
    """Soft-edged box (superellipsoid)."""
    m = n // 2 + 1
    P, U, F = [], [], []
    f = lambda v: np.sign(v) * np.abs(v) ** (2 / power)
    for i in range(m):
        a = -np.pi / 2 + np.pi * i / (m - 1)
        for j in range(n + 1):
            b = 2 * np.pi * j / n
            P.append([f(np.cos(a)) * f(np.cos(b)), f(np.sin(a)), f(np.cos(a)) * f(np.sin(b))])
            U.append([j / n * 2, i / (m - 1)])
    for i in range(m - 1):
        for j in range(n):
            a, b = i * (n + 1) + j, (i + 1) * (n + 1) + j
            F.append([a, b, b + 1, a + 1])
    P = np.array(P) * np.array(size) / 2
    if rot is not None:
        P = P @ np.array(rot).T
    return P + center, np.array(U), F


def basis(fwd, up=UP):
    """Rotation whose -Z looks along fwd."""
    z = -unit(np.array(fwd, float)); x = unit(np.cross(up, z))
    return np.stack([x, np.cross(z, x), z], 1)


# ── things around the body ───────────────────────────────────────────────────


def strap(ctx, o, n, width, thick, w=None, mask=None, gap=0.002):
    c, out, up, L = loop(ctx, o, n, ctx.trunk if mask is None else mask, gap=gap)
    p, u, f = sweep(c, out, up, flat(width, thick), length=L)
    return (p, u, f, ctx.near(p) if w is None else ctx.rigid(p, w)), (c, out)


def cross_body(ctx, side=1, width=0.03, drop=0.0):
    """Strap from one shoulder to the opposite hip. side=1: hangs at the wearer's right (+X)."""
    sp, hp = ctx.head['spine_03'], ctx.head['pelvis']
    a = np.array([-side * 0.085, sp[1] + 0.14, 0]); b = np.array([side * 0.16, hp[1] + 0.02 - drop, 0])
    d = unit(b - a)
    n = np.cross(d, [0, 0, 1.0])
    s, (c, out) = strap(ctx, (a + b) / 2, n, width, 0.004, gap=0.009)
    return s, c, out


def fanny_pack(ctx):
    s, c, out = cross_body(ctx, 1, 0.032)
    front = np.where(c[:, 2] < c[:, 2].mean())[0]
    i = front[np.argmin(np.abs(c[front, 1] - (ctx.head['spine_03'][1] - 0.02)))]
    f = unit(out[i] * [1, 0, 1])
    tilt = basis(f, unit(np.cross(out[i], c[(i + 1) % len(c)] - c[i])) * np.sign(np.cross(out[i], c[(i + 1) % len(c)] - c[i])[1] or 1))
    q = c[i] + out[i] * 0.035
    body = blob(q, (0.2, 0.115, 0.065), 3.4, 24, tilt)
    pocket = blob(q + out[i] * 0.026 - UP * 0.012, (0.15, 0.07, 0.035), 3.4, 20, tilt)
    zipper = blob(q + out[i] * 0.034 + UP * 0.03, (0.14, 0.006, 0.006), 3, 8, tilt)
    return {'gear': merge(s, *[(*b, ctx.rigid(b[0], 'spine_03')) for b in (body, pocket)]), 'metal': (*zipper, ctx.rigid(zipper[0], 'spine_03'))}


def shoulder_bag(ctx, size=(0.27, 0.2, 0.09), side=1, flap=True, width=0.018):
    s, c, out = cross_body(ctx, side, width, 0.06)
    i = np.argmin(c[:, 1])
    o = unit(np.array([side, 0, -0.25]))
    q = c[i] + o * (size[2] / 2 + 0.012) - UP * size[1] * 0.35
    R = basis(o)
    parts = [blob(q, size, 5, 24, R)]
    if flap:
        parts.append(blob(q + o * size[2] * 0.36 + UP * size[1] * 0.17, (size[0] * 1.02, size[1] * 0.68, size[2] * 0.42), 4, 24, R))
    clasp = blob(q + o * size[2] * 0.6 - UP * size[1] * 0.1, (0.03, 0.03, 0.012), 3, 12, R)
    return {'gear': merge(s, *[(*b, ctx.rigid(b[0], 'pelvis')) for b in parts]), 'metal': (*clasp, ctx.rigid(clasp[0], 'pelvis'))}


def necklace(ctx, drop, wide=0.082, n=46, gap=0.004):
    """Closed curve that hangs from the neck: behind it, over the shoulders and down the chest."""
    nk = ctx.head['neck_01']
    p = ctx.p[ctx.trunk & (ctx.p[:, 1] < nk[1] + 0.06)]
    y0 = nk[1] + 0.03

    def surface(q, axis, sign, keep):
        m = np.linalg.norm(np.delete(p - q, axis, 1), axis=1) < 0.016
        m &= keep(p)
        r = q.copy()
        if m.any():
            r[axis] = (p[m, axis] * sign).max() * sign
        return r
    top = lambda x, z: surface(np.array([x, y0, z]), 1, 1, lambda k: k[:, 1] > nk[1] - 0.14)
    shoulder = [top(wide, z) for z in np.linspace(0.05, -0.05, 7)]
    y1 = shoulder[-1][1]
    front = [surface(np.array([wide * np.cos(t) ** 0.8, y1 - (y1 - nk[1] + drop) * np.sin(t) ** 1.15, -0.08]), 2, -1, lambda k: k[:, 2] < 0.02) for t in np.linspace(0.12, np.pi / 2 - 0.05, 14)]
    half = np.array(shoulder + front)
    mirror = half[::-1] * [-1, 1, 1]
    nape = np.array([[x, half[0, 1] + 0.012 * np.cos(x / wide * 1.5), half[0, 2] + 0.012 * np.cos(x / wide * 1.5)] for x in np.linspace(-wide, wide, 7)[1:-1]])
    c = np.concatenate([half, mirror, nape])
    for k in range(3):
        c = c * 0.5 + (np.roll(c, 1, 0) + np.roll(c, -1, 0)) * 0.25
    q = np.concatenate([c, c[:1]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    t = np.linspace(0, s[-1], n, endpoint=False)
    c = np.stack([np.interp(t, s, q[:, k]) for k in range(3)], 1)
    out = c - [0, nk[1] - 0.1, 0.0]
    out[:, 0] *= 0.4
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    tan = np.roll(c, -1, 0) - np.roll(c, 1, 0)
    up = np.cross(tan, out); up /= np.linalg.norm(up, axis=1, keepdims=True)
    return c + out * gap, out, up, s[-1]


def chain(ctx, pendant=False, thick=0.0048, drop=0.15):
    c, out, up, L = necklace(ctx, drop)
    parts = []
    a = np.linspace(0, 2 * np.pi, 9)[:-1]
    b = np.linspace(0, 2 * np.pi, 6)[:-1]
    for i in range(len(c)):
        t = unit(c[(i + 1) % len(c)] - c[i - 1])
        u = unit(up[i] * np.cos(0.7 * (-1) ** i) + out[i] * np.sin(0.7 * (-1) ** i))
        u = unit(u - t * (u @ t)); v = np.cross(t, u)
        R = L / len(c) * 0.68
        P = np.array([c[i] + (t * np.cos(A) * R + u * np.sin(A) * R * 0.62) + (unit(t * np.cos(A) + u * np.sin(A)) * np.cos(B) + v * np.sin(B)) * thick * 0.5 for A in a for B in b])
        F = [[A * 5 + B, ((A + 1) % 8) * 5 + B, ((A + 1) % 8) * 5 + (B + 1) % 5, A * 5 + (B + 1) % 5] for A in range(8) for B in range(5)]
        parts.append((P, P[:, :2] * 8, F, ctx.near(P)))
    if pendant:
        i = np.argmin(c[:, 1])
        q = c[i] + out[i] * 0.008 - UP * 0.03
        m = blob(q, (0.055, 0.055, 0.012), 2.2, 24, basis([0, -0.15, -1]))
        parts.append((*m, ctx.rigid(m[0], 'spine_03')))
    return {'gold': merge(*parts)}


def scarf(ctx):
    nk = ctx.head['neck_01']
    neck = ctx.torso & (ctx.p[:, 1] > nk[1] - 0.02)
    parts = []
    for y, tilt, g, r in ((0.028, 0.28, 0.018, 0.026), (0.058, 0.1, 0.014, 0.022)):
        c, out, up, L = loop(ctx, nk + [0, y, -0.005], [0, 1, -tilt], neck, n=48, gap=g)
        a = np.arange(48) / 48 * 2 * np.pi
        p, u, f = sweep(c, out, up, ring(r, 12, 0.72), length=L, scale=1 + 0.09 * np.sin(a * 7) + 0.06 * np.sin(a * 4 + 1))
        parts.append((p, u, f, ctx.near(p)))
    for x, l, w in ((-0.045, 0.3, 0.085), (0.04, 0.24, 0.085)):
        parts.append(front_panel(ctx, lambda y: (x - w / 2, x + w / 2), nk[1] + 0.015, nk[1] - l, 0.012, 6, 12, 0.012))
    return {'scarf': merge(*parts)}


def headband(ctx, width=0.045):
    h = ctx.head['head']
    m = ctx.w[:, ctx.order.index('head')] > 0.6
    top = ctx.p[m][:, 1].max()
    o = np.array([0, h[1] + (top - h[1]) * 0.63, h[2] - 0.01])
    m &= ctx.p[:, 1] > h[1] + 0.03
    c, out, up, L = loop(ctx, o, [0, 1, 0.24], m, gap=0.001)
    p, u, f = sweep(c, out, up, flat(width, 0.004), length=L)
    return {'headband': (p, u, f, ctx.rigid(p, 'head'))}


def headphones(ctx):
    h = ctx.head['head']
    m = ctx.w[:, ctx.order.index('head')] > 0.6
    q = ctx.p[m]
    top = q[:, 1].max()
    ear_y = h[1] + (top - h[1]) * 0.36
    s = q[np.abs(q[:, 1] - ear_y) < 0.02]
    ez = s[np.argmax(s[:, 0]), 2]
    hx = np.abs(s[np.abs(s[:, 2] - ez) < 0.02, 0]).max()
    c, out, up, L = loop(ctx, np.array([0, ear_y, ez + 0.005]), [0, 0, 1], m & (ctx.p[:, 1] > h[1]), n=72, gap=0.012)
    k = np.where(c[:, 1] > ear_y)[0]
    # start the open arc at the first point after the gap
    j = k[np.where(np.diff(np.concatenate([[k[-1] - len(c)], k])) > 1)[0]]
    k = np.arange(j[0], j[0] + len(k)) % len(c) if len(j) else k
    band = sweep(c[k], out[k], up[k], flat(0.03, 0.012), closed=False, length=L)
    parts = [(*band, ctx.rigid(band[0], 'head'))]
    pads = []
    for sx in (-1, 1):
        R = basis([sx, 0, 0])
        e = np.array([sx * hx, ear_y, ez])
        b = blob(e + [sx * 0.03, 0, 0], (0.068, 0.082, 0.032), 2.6, 24, R)
        d = blob(e + [sx * 0.008, 0, 0], (0.072, 0.088, 0.026), 2.3, 24, R)
        parts.append((*b, ctx.rigid(b[0], 'head'))); pads.append((*d, ctx.rigid(d[0], 'head')))
    return {'headphones': merge(*parts), 'pads': merge(*pads)}


def watch(ctx):
    a, b = ctx.head['lowerarm_l'], ctx.head['hand_l']
    d = unit(b - a); o = a + (b - a) * 0.93
    m = (ctx.p[:, 0] * np.sign(a[0]) > 0) & (ctx.arm > 0.6) & (np.linalg.norm(ctx.p - o, axis=1) < 0.09)
    c, out, up, L = loop(ctx, o, d, m, n=28, gap=0.002)
    p, u, f = sweep(c, out, up, flat(0.02, 0.004), length=L)
    i = np.argmax(out @ unit(np.array([np.sign(a[0]), 0.6, 0])))
    face = blob(c[i] + out[i] * 0.006, (0.036, 0.036, 0.011), 3, 18, basis(out[i], d))
    return {'watch': (p, u, f, ctx.rigid(p, 'lowerarm_l')), 'metal': (*face, ctx.rigid(face[0], 'lowerarm_l'))}


def earrings(ctx, r=0.017):
    h = ctx.head['head']
    m = ctx.w[:, ctx.order.index('head')] > 0.6
    q = ctx.skin[(np.abs(ctx.skin[:, 1] - (h[1] + 0.035)) < 0.02) & (np.abs(ctx.skin[:, 0]) < 0.12)]
    parts = []
    for sx in (-1, 1):
        s = q[q[:, 0] * sx > 0]
        # ear lobe: the outermost point low on the side of the head
        e = s[np.argmax(s[:, 0] * sx)]
        a = np.arange(20) / 20 * 2 * np.pi
        c = e + np.stack([np.zeros(20), np.sin(a) * r - r, np.cos(a) * r], 1)
        out = np.stack([np.zeros(20), np.sin(a), np.cos(a)], 1)
        p, u, f = sweep(c, out, np.repeat([[1.0, 0, 0]], 20, 0), ring(0.0022, 7))
        parts.append((p, u, f, ctx.rigid(p, 'head')))
    return {'gold': merge(*parts)}


# ── draped cloth ─────────────────────────────────────────────────────────────


def envelope(ctx, x, y0, y1, sign, span=0.05):
    """Furthest surface in front (-1) or behind (+1) near a given x, from y1 down to y0."""
    p = ctx.p[ctx.torso]
    m = (np.abs(p[:, 0] - x) < span) & (p[:, 1] < y1) & (p[:, 1] > y0)
    return (p[m, 2] * sign).max() * sign if m.any() else 0.0


def front_panel(ctx, xs, top, bottom, gap, nx=14, ny=22, thick=0.004, folds=0.0):
    """Cloth lying on the front of the body and hanging straight below its furthest point."""
    ys = np.linspace(top, bottom, ny)
    Z = np.zeros((ny, nx)); X = np.zeros((ny, nx))
    p = ctx.p[ctx.torso]
    for i, y in enumerate(ys):
        a, b = xs(y)
        X[i] = np.linspace(a, b, nx)
        for j, x in enumerate(X[i]):
            m = (np.abs(p[:, 0] - x) < 0.03) & (np.abs(p[:, 1] - y) < 0.035)
            Z[i, j] = p[m, 2].min() if m.any() else (Z[i - 1, j] if i else 0)
    for i in range(1, ny):  # gravity: cloth never swings back under a bulge by more than a little
        Z[i] = np.minimum(Z[i], Z[i - 1] + 0.004)
    for _ in range(4):
        Q = np.pad(Z, 1, mode='edge')
        Z = np.minimum(Z, (Q[:-2, 1:-1] + Q[2:, 1:-1] + Q[1:-1, :-2] + Q[1:-1, 2:]) / 4)
    t = np.linspace(0, 1, ny)[:, None]
    Z = Z - gap + folds * t * np.sin(np.linspace(0, 4 * np.pi, nx))[None]
    return sheet(ctx, X, np.repeat(ys[:, None], nx, 1), Z, thick, np.array([0, 0, -1.0]))


def sheet(ctx, X, Y, Z, thick, out, weights=None):
    """Grid of points -> a cloth with two sides and hems."""
    ny, nx = X.shape
    A = np.stack([X, Y, Z], -1)
    du = np.gradient(A, axis=1); dv = np.gradient(A, axis=0)
    n = np.cross(du, dv); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    s = np.sign((n.reshape(-1, 3) @ out).sum()) if out is not None else 1
    n *= s
    P = np.concatenate([(A + n * thick / 2).reshape(-1, 3), (A - n * thick / 2).reshape(-1, 3)])
    g = np.stack([X - X.min(), Y], -1).reshape(-1, 2) * 3
    F, N = [], nx * ny
    for i in range(ny - 1):
        for j in range(nx - 1):
            q = [i * nx + j, i * nx + j + 1, (i + 1) * nx + j + 1, (i + 1) * nx + j]
            if s < 0:
                q = q[::-1]
            F += [q, [k + N for k in q[::-1]]]
    rim = [(0, j) for j in range(nx)] + [(i, nx - 1) for i in range(1, ny)] + [(ny - 1, j) for j in range(nx - 2, -1, -1)] + [(i, 0) for i in range(ny - 2, 0, -1)]
    r = [i * nx + j for i, j in rim]
    for a, b in zip(r, r[1:] + r[:1]):
        q = [b, a, a + N, b + N]
        F.append(q if s > 0 else q[::-1])
    w = ctx.near(P) if weights is None else np.concatenate([weights.reshape(N, -1)] * 2)
    return P, np.concatenate([g, g]), F, w


def apron(ctx, knee=0.75):
    sp, hp, kn = ctx.head['spine_03'], ctx.head['pelvis'], ctx.head['calf_l']
    top, waist, bottom = sp[1] + 0.03, hp[1] + 0.06, kn[1] + (hp[1] - kn[1]) * 0.12
    width = lambda y: (lambda k: (-k, k))(0.105 + (0.075 * min(1, (top - y) / (top - waist)) ** 1.6 if y > waist else 0.075 + 0.02 * (waist - y) / (waist - bottom)))
    panel = front_panel(ctx, width, top, bottom, 0.009, 18, 34, 0.004, 0.004)
    tie, _ = strap(ctx, np.array([0, waist, 0]), [0, 1, 0.05], 0.03, 0.004)
    pocket = front_panel(ctx, lambda y: (-0.085, 0.085), waist - 0.07, waist - 0.2, 0.014, 8, 6, 0.004)
    parts = [panel, tie, pocket]
    for sx in (-1, 1):  # neck straps
        c = np.array([[sx * 0.095, top - 0.01, envelope(ctx, sx * 0.095, top - 0.05, top + 0.02, -1) - 0.01]])
        nk = ctx.head['neck_01']
        k = np.linspace(0, 1, 9)[:, None]
        e = np.array([sx * 0.062, nk[1] + 0.045, nk[2] + 0.02])
        line = c * (1 - k) + e * k
        _, i = ctx.tree.query(line)
        line[:, 2] = np.minimum(line[:, 2], ctx.p[i, 2] - 0.008)
        line[:, 1] = np.maximum(line[:, 1], ctx.p[i, 1] - 0.01)
        p, u, f = sweep(line, np.repeat([[0, 0.4, -0.9]], 9, 0), np.repeat([[1.0, 0, 0]], 9, 0), flat(0.022, 0.004), closed=False)
        parts.append((p, u, f, ctx.near(p)))
    return {'apron': merge(*parts)}


def poncho(ctx, x0, x1, length, hole=0.0, nx=37, ny=61, gap=0.016, thick=0.007, folds=0.008, slot='ruana', length_back=None):
    """Rectangle of cloth laid over the shoulders (and arms), falling in front and behind."""
    nk = ctx.head['neck_01']
    xs = np.linspace(x0, x1, nx)
    A = np.zeros((ny, nx, 3)); W = np.zeros((ny, nx, len(ctx.order)))
    p = ctx.p
    bones = {b: ctx.order.index(b) for b in ('spine_03', 'spine_02', 'spine_01', 'upperarm_l', 'upperarm_r', 'pelvis')}
    top, zf, zb, zc = [np.zeros(nx) for _ in range(4)]
    for j, x in enumerate(xs):
        # over the head's place use the neck base
        m = (np.abs(p[:, 0] - x) < 0.03) & (p[:, 1] < nk[1] + 0.035)
        top[j] = p[m, 1].max() if m.any() else top[j - 1]
        q = p[m & (p[:, 1] > top[j] - 0.05)]
        zc[j] = q[:, 2].mean()
        q = p[m & (p[:, 1] > top[j] - length)]
        zf[j], zb[j] = q[:, 2].min(), q[:, 2].max()
    sm = lambda v, k=4: (lambda a: [a := np.convolve(np.pad(a, 1, mode='edge'), [0.25, 0.5, 0.25], 'valid') for _ in range(k)][-1])(v)
    top = np.maximum(sm(top), top) + gap; zf, zb, zc = np.minimum(sm(zf), zf) - gap, np.maximum(sm(zb), zb) + gap, sm(zc)
    for j, x in enumerate(xs):
        for i, t in enumerate(np.linspace(-1, 1, ny)):
            L = length if t < 0 else (length_back or length)
            s = abs(t) * L
            side = -1 if t < 0 else 1
            reach = abs((zf if t < 0 else zb)[j] - zc[j])
            r = reach * 0.75
            # flat top, a rounded edge, then a vertical fall with folds that open downwards
            flat_l = reach - r
            arc = r * np.pi / 2
            if s < flat_l:
                dz, dy = s, -s * 0.12
            elif s < flat_l + arc:
                a = (s - flat_l) / r
                dz, dy = flat_l + r * np.sin(a), -flat_l * 0.12 - r * (1 - np.cos(a))
            else:
                dz, dy = reach, -flat_l * 0.12 - r - (s - flat_l - arc)
            fall = max(0, -dy) / length
            wave = folds * fall * (np.sin(x * 46 + side) + 0.6 * np.sin(x * 83 + 2 * side))
            A[i, j] = [x * (1 + 0.05 * fall), top[j] + dy, zc[j] + side * (dz + wave + 0.02 * fall)]
            arm = np.clip((abs(x) - 0.14) / 0.2, 0, 1); arm = arm * arm * (3 - 2 * arm) * 0.62
            y = A[i, j, 1]
            low = np.clip((ctx.head['spine_02'][1] - y) / 0.25 + 0.4, 0, 1)
            W[i, j, bones['upperarm_l' if x * ctx.head['upperarm_l'][0] > 0 else 'upperarm_r']] = arm
            W[i, j, bones['spine_03']] = (1 - arm) * (1 - low)
            W[i, j, bones['spine_02']] = (1 - arm) * low
    P, U, F, Wt = sheet(ctx, A[..., 0], A[..., 1], A[..., 2], thick, None, W)
    if (np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ [0, 0, -1]) < 0:
        F = [f[::-1] for f in F]
    # cloth length as V so stripes and weave follow the drape
    U = np.stack([np.tile(np.repeat(np.linspace(0, 1, ny), nx), 2), np.tile(np.tile((xs - x0), ny), 2)], 1)
    if hole:
        c = np.array([0, nk[2] - 0.012])
        out = lambda q: ((q[0] - c[0]) / hole) ** 2 + ((q[2] - c[1]) / (hole * 1.15)) ** 2 > 1 or q[1] < nk[1] - 0.1
        F = [f for f in F if all(out(P[k]) for k in f)]
    return {slot: (P, U, F, Wt)}


def ruana(ctx):
    return poncho(ctx, -0.33, 0.33, 0.6, hole=0.082, gap=0.012, folds=0.012)


def towel(ctx):
    return poncho(ctx, 0.075, 0.185, 0.36, nx=9, ny=45, gap=0.008, thick=0.008, folds=0.003, slot='towel', length_back=0.3)


# ── things carried ───────────────────────────────────────────────────────────


def backpack(ctx):
    sp = ctx.head['spine_03']
    zb = envelope(ctx, 0, sp[1] - 0.25, sp[1] + 0.08, 1, 0.12)
    q = np.array([0, sp[1] - 0.08, zb + 0.075])
    R = basis([0, 0, 1])
    parts = [blob(q, (0.3, 0.42, 0.15), 4, 28, R), blob(q + [0, -0.07, 0.075], (0.24, 0.2, 0.06), 4, 24, R)]
    out = [(*b, ctx.rigid(b[0], 'spine_03')) for b in parts]
    for sx in (-1, 1):
        m = ctx.torso & (ctx.p[:, 1] > sp[1] - 0.2)
        s, _ = strap(ctx, np.array([sx * 0.105, sp[1], 0]), [1, 0, 0], 0.04, 0.008, mask=m)
        out.append(s)
    z = blob(q + [0, 0.05, 0.078], (0.22, 0.006, 0.006), 3, 8, R)
    return {'gear': merge(*out), 'metal': (*z, ctx.rigid(z[0], 'spine_03'))}


def flower(c, n, r, rng, petals=7):
    n = unit(n); x = unit(np.cross(n, rng.normal(size=3))); y = np.cross(n, x)
    P, F = [], []
    for k in range(petals):
        a = 2 * np.pi * k / petals + rng.uniform(0, 0.2)
        d, s = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        b = len(P)
        P += [c, c + d * r * 0.55 + s * r * 0.3 + n * r * 0.22, c + d * r + n * r * 0.1, c + d * r * 0.55 - s * r * 0.3 + n * r * 0.22]
        F += [[b, b + 1, b + 2, b + 3], [b + 3, b + 2, b + 1, b]]
    return np.array(P), np.tile([[0.5, 0], [0, 0.5], [0.5, 1], [1, 0.5]], (petals, 1)), F


def silleta(ctx):
    """Wooden back frame packed with flowers, as carried in the Feria de las Flores."""
    rng = np.random.default_rng(7)
    sp = ctx.head['spine_03']
    zb = envelope(ctx, 0, sp[1] - 0.25, sp[1] + 0.08, 1, 0.12)
    o = np.array([0, sp[1] + 0.02, zb + 0.05])
    wood = [blob(o + [sx * 0.15, -0.05, 0], (0.028, 0.72, 0.03), 6, 12) for sx in (-1, 1)] + [blob(o + [0, y, 0.004], (0.33, 0.035, 0.02), 6, 12) for y in (-0.34, -0.12, 0.1, 0.28)] + [blob(o + [0, -0.38, 0.09], (0.33, 0.025, 0.2), 6, 12)]
    slots = {'wood': merge(*[(*b, ctx.rigid(b[0], 'spine_03')) for b in wood])}
    kinds = {'flowersA': [], 'flowersB': [], 'flowersC': [], 'leaves': [], 'hearts': []}
    n = 170
    for k in range(n):
        # sunflower-seed spacing over a dome-shaped bouquet
        rr = np.sqrt((k + 0.5) / n); a = k * 2.39996
        dx, dy = rr * np.cos(a), rr * np.sin(a)
        dome = np.sqrt(max(0, 1 - rr * rr))
        c = o + np.array([dx * 0.36, dy * 0.43 + 0.07, 0.07 + dome * 0.13])
        nrm = unit(np.array([dx * 0.9, dy * 0.9 + 0.1, dome + 0.35]))
        band = int(rr * 3.4 + 0.3 * np.sin(a * 5)) % 3
        r = rng.uniform(0.05, 0.068)
        f = flower(c, nrm, r, rng)
        kinds[('flowersA', 'flowersB', 'flowersC')[band]].append((*f, ctx.rigid(f[0], 'spine_03')))
        h = blob(c + nrm * r * 0.12, (r * 0.36,) * 3, 2, 6)
        kinds['hearts'].append((*h, ctx.rigid(h[0], 'spine_03')))
        l = flower(c - nrm * 0.035, nrm, r * 1.15, rng, 4)
        kinds['leaves'].append((*l, ctx.rigid(l[0], 'spine_03')))
    slots.update({k: merge(*v) for k, v in kinds.items()})
    st = []
    for sx in (-1, 1):
        m = ctx.torso & (ctx.p[:, 1] > sp[1] - 0.2)
        st.append(strap(ctx, np.array([sx * 0.1, sp[1], 0]), [1, 0, 0], 0.035, 0.006, mask=m)[0])
    slots['gear'] = merge(*st)
    return slots


def basket(ctx):
    """Wicker basket of empanadas hanging from the left hand."""
    o = ctx.head['carry_l'] - [0, 0.012, 0]
    parts, fill = [], []
    a = np.arange(32) / 32 * 2 * np.pi
    rows = []
    for i, t in enumerate(np.linspace(0, 1, 9)):
        r = 0.11 + 0.035 * t
        rows.append(np.stack([np.cos(a) * r * 1.2, np.full(32, -0.27 + 0.1 * t), np.sin(a) * r], 1) * (1 + 0.012 * np.cos(a * 16 + i * np.pi))[:, None] ** [1, 0, 1])
    P = np.concatenate(rows + [np.array([[0, -0.27, 0]])])
    F = [[i * 32 + j, (i + 1) * 32 + j, (i + 1) * 32 + (j + 1) % 32, i * 32 + (j + 1) % 32] for i in range(8) for j in range(32)]
    F += [f[::-1] for f in F] + [[8 * 32 + 32, j, (j + 1) % 32] for j in range(32)]
    U = np.concatenate([np.stack([a * 1.5, np.full(32, i * 0.4)], 1) for i in range(9)] + [[[0, 0]]])
    parts.append((P, U, F))
    k = np.linspace(0, np.pi, 24)
    c = np.stack([np.cos(k) * 0.17, np.sin(k) * 0.17 - 0.17, np.zeros(24)], 1)
    parts.append(sweep(c, np.stack([np.cos(k), np.sin(k), 0 * k], 1), np.repeat([[0, 0, 1.0]], 24, 0), ring(0.007, 8), closed=False))
    parts.append(sweep(np.stack([np.cos(a) * 0.176, np.full(32, -0.168), np.sin(a) * 0.147], 1), np.stack([np.cos(a), 0 * a, np.sin(a)], 1), np.repeat([[0, 1.0, 0]], 32, 0), ring(0.009, 8)))
    rng = np.random.default_rng(3)
    for i in range(11):
        r, t = 0.085 * np.sqrt(rng.uniform()), rng.uniform(0, 6.28)
        fill.append(blob(np.array([np.cos(t) * r * 1.2, -0.185 + rng.uniform(0, 0.03), np.sin(t) * r]), (0.1, 0.034, 0.06), 2.3, 14, basis([np.cos(t * 3), rng.uniform(-0.3, 0.3), np.sin(t * 3)])))
    to = lambda q: (q[0] + o, q[1], q[2], ctx.rigid(q[0], 'carry_l'))
    return {'wicker': merge(*map(to, parts)), 'empanadas': merge(*map(to, fill))}


def umbrella(ctx):
    """Closed umbrella tucked behind the shoulder strap, across the back."""
    sp = ctx.head['spine_03']
    zb = envelope(ctx, 0, sp[1] - 0.3, sp[1] + 0.05, 1, 0.12) + 0.035
    a, b = np.array([-0.2, sp[1] - 0.42, zb]), np.array([0.13, sp[1] + 0.2, zb + 0.01])
    t = np.linspace(0, 1, 16)[:, None]
    c = a * (1 - t) + b * t
    d = unit(b - a); out = np.cross(d, [0, 0, 1.0])
    prof = np.interp(t[:, 0], [0, 0.04, 0.5, 0.8, 0.86, 1], [0.15, 0.5, 1, 0.75, 0.3, 0.3])
    p, u, f = sweep(c, np.repeat(out[None], 16, 0), np.repeat([[0, 0, 1.0]], 16, 0), [(np.sin(q) * 0.028 * (1 + 0.18 * np.cos(q * 8)), np.cos(q) * 0.028 * (1 + 0.18 * np.cos(q * 8))) for q in np.arange(24) / 24 * 2 * np.pi], closed=False, scale=prof)
    k = np.linspace(0, np.pi * 1.1, 14)
    hk = b + d * 0.02 + d * np.sin(k)[:, None] * 0.035 + out * (1 - np.cos(k))[:, None] * 0.03
    dd = np.gradient(hk, axis=0); o2 = np.cross(dd, [0, 0, 1.0]); o2 /= np.linalg.norm(o2, axis=1, keepdims=True)
    h = sweep(hk, o2, np.repeat([[0, 0, 1.0]], 14, 0), ring(0.008, 8), closed=False)
    return {'umbrella': (p, u, f, ctx.rigid(p, 'spine_03')), 'wood': (*h, ctx.rigid(h[0], 'spine_03'))}
