"""Street dogs ("gozques") sculpted with a smooth distance field and meshed with surface nets."""
import numpy as np

# round cones: (from, radius, to, radius); sides are mirrored in x
BODY = [((0, .43, -.15), .112, (0, .455, .12), .088), ((0, .455, .12), .088, (0, .455, .24), .086), ((0, .47, -.17), .088, (0, .62, -.31), .058),
        ((0, .655, -.35), .066, (0, .65, -.40), .058), ((0, .637, -.43), .042, (0, .622, -.535), .027),
        ((0, .49, .29), .028, (0, .60, .40), .021), ((0, .60, .40), .021, (0, .72, .39), .017), ((0, .72, .39), .017, (0, .76, .31), .009)]
LEGS = [((.062, .42, -.16), .058, (.068, .24, -.145), .031), ((.068, .24, -.145), .031, (.068, .05, -.165), .021), ((.068, .024, -.17), .024, (.068, .02, -.205), .021),
        ((.058, .43, .22), .078, (.075, .28, .15), .042), ((.075, .28, .15), .042, (.075, .17, .285), .021), ((.075, .17, .285), .021, (.075, .04, .265), .02), ((.075, .024, .255), .023, (.075, .02, .215), .021)]
PRICK = [((.045, .70, -.345), .026, (.066, .785, -.335), .007)]
FLOP = [((.052, .70, -.345), .022, (.082, .70, -.355), .017), ((.082, .70, -.355), .019, (.092, .635, -.375), .009)]


def round_cone(p, a, ra, b, rb):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def field(p, ears):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    d = round_cone(p, *BODY[0])
    for c in BODY[1:]:
        d = smin(d, round_cone(p, *c), .045 if c[1] > .03 else .018)
    legs = None
    for c in LEGS:
        e = round_cone(q, *c)
        legs = e if legs is None else smin(legs, e, .014)
    d = smin(d, legs, .035)
    for c in ears:
        d = smin(d, round_cone(q, *c), .012)
    return d


def surface_nets(ears, h=.0085):
    lo, hi = np.array([-.17, -.01, -.60]), np.array([.17, .83, .46])
    ax = [np.arange(lo[i], hi[i], h) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    D = field(P, ears)
    n = np.array(D.shape) - 1
    acc, cnt = np.zeros((*n, 3)), np.zeros(tuple(n))
    corner = lambda o: D[o[0]:o[0] + n[0], o[1]:o[1] + n[1], o[2]:o[2] + n[2]]
    for axis in range(3):
        for u in (0, 1):
            for w in (0, 1):
                o = [0, 0, 0]; o[(axis + 1) % 3], o[(axis + 2) % 3] = u, w
                e = list(o); e[axis] = 1
                a, b = corner(o), corner(e)
                cross = (a < 0) != (b < 0)
                t = np.where(cross, a / np.where(cross, a - b, 1), 0)
                pt = np.broadcast_to(np.array(o, float), (*n, 3)).copy(); pt[..., axis] = t
                acc += pt * cross[..., None]; cnt += cross
    active = cnt > 0
    ids = np.full(tuple(n), -1); ids[active] = np.arange(active.sum())
    cell = np.argwhere(active)
    v = lo + (cell + acc[active] / cnt[active][:, None]) * h
    tris = []
    for axis in range(3):
        a1, a2 = (axis + 1) % 3, (axis + 2) % 3
        s = [slice(1, None)] * 3; s[axis] = slice(0, None)
        idx = np.argwhere((D[:-1, :-1, :-1] < 0) != (np.roll(D, -1, axis)[:-1, :-1, :-1] < 0))
        idx = idx[(idx[:, a1] > 0) & (idx[:, a2] > 0)]
        inside = D[tuple(idx.T)] < 0
        q = []
        for d1, d2 in ((0, 0), (1, 0), (1, 1), (0, 1)):
            j = idx.copy(); j[:, a1] -= d1; j[:, a2] -= d2
            q.append(ids[tuple(j.T)])
        q = np.stack(q, 1)
        q[~inside] = q[~inside][:, ::-1]
        tris += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    e = 1e-3
    g = np.stack([field(v + np.eye(3)[i] * e, ears) - field(v - np.eye(3)[i] * e, ears) for i in range(3)], 1)
    return v, g / np.linalg.norm(g, axis=1, keepdims=True), np.concatenate(tris)


COATS = [('#a8713c', '#e8d2ac', FLOP, 0), ('#2a2320', '#a87442', PRICK, 0), ('#e4d3b2', '#f5ead6', PRICK, 0), ('#efe8dc', '#efe8dc', FLOP, 1)]


def dogs(hexa):
    for fur, light, ears, spots in COATS:
        v, n, t = surface_nets(ears)
        x, y, z = v.T
        fur, light = hexa(fur), hexa(light)
        s = lambda a, b, k: np.clip((k - a) / (b - a), 0, 1)
        belly = np.clip(s(.1, -.6, n[:, 1]) * s(.5, .38, y) + s(.16, .08, y) + s(-.44, -.48, z) * .9 + s(-.2, -.27, z) * s(.55, .5, y), 0, 1)
        c = fur + (light - fur) * belly[:, None]
        if spots:
            blot = np.sin(x * 14 + 1) + np.sin(z * 13 + y * 9) + np.sin(y * 17 - z * 7)
            c = np.where((blot > .75)[:, None], hexa('#6b4226'), c)
        # hair direction noise and darker back
        c = c * (1 - .22 * s(.45, .56, y) * (z > -.2))[:, None] * (1 + .13 * np.sin(z * 260 + np.sin(y * 90) * 2 + x * 70))[:, None]
        dark = lambda m, k: np.where(m[:, None], hexa(k), c)
        c = dark((z < -.546) & (y > .612), '#0d0b0b')
        c = dark(np.linalg.norm(np.stack([np.abs(x) - .04, y - .672, z + .418], 1), axis=1) < .0145, '#080606')
        yield v, n, np.clip(c, 0, 1), t
