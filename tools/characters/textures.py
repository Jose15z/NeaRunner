"""Prepares the CC0 pack textures for the web -> public/characters/tex/*.webp

 skin/eyes : colour kept, resized.
 detail    : garments and hair are reduced to a neutral light/shadow map (folds, seams,
             strands) so the game can dye them any colour.
 normal    : garment relief, resized.
"""
import glob, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from specs import TEXTURES
import mh

OUT = os.path.join(os.path.dirname(__file__), '../../public/characters/tex')


def find(p):
    if os.path.isdir(f'{mh.ASSETS}/{p}'):
        hits = [x for x in glob.glob(f'{mh.ASSETS}/{p}/*.webp') if not any(k in os.path.basename(x).lower() for k in ('norm', '_ao'))]
    else:
        hits = glob.glob(f'{mh.ASSETS}/{p}.webp')
    if not hits:
        raise FileNotFoundError(p)
    return sorted(hits)[0]


def position_map(S):
    """Where on the average body each texel of the skin lies (NaN where there is no skin)."""
    v, uvs = mh.shape(), mh.base()[1]
    pos = np.full((S, S, 3), np.nan)
    eye = v[mh.base()[3]['joint-l-eye']].mean(0)
    for fv, ft in mh.base()[2]:
        q = v[fv]
        if q[:, 1].max() < eye[1] - 1.6 or q[:, 2].max() < eye[2] - 1.2:
            continue
        t = uvs[ft] * [S, -S] + [0, S]
        for tri in ((0, 1, 2), (0, 2, 3))[:len(fv) - 2]:
            A, B, C = t[list(tri)]
            x0, y0 = np.floor(np.minimum(np.minimum(A, B), C)).astype(int)
            x1, y1 = np.ceil(np.maximum(np.maximum(A, B), C)).astype(int) + 1
            X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
            den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
            if abs(den) < 1e-9:
                continue
            a = ((B[1] - C[1]) * (X - C[0]) + (C[0] - B[0]) * (Y - C[1])) / den
            b = ((C[1] - A[1]) * (X - C[0]) + (A[0] - C[0]) * (Y - C[1])) / den
            m = (a > -0.02) & (b > -0.02) & (a + b < 1.02) & (X >= 0) & (Y >= 0) & (X < S) & (Y < S)
            P = q[list(tri)]
            pos[Y[m], X[m]] = a[m][:, None] * P[0] + b[m][:, None] * P[1] + (1 - a - b)[m][:, None] * P[2]
    return pos, eye


def face_mask():
    """R = lips, G = two stripes on each cheek, in the skin UV layout shared by everybody."""
    S = 1024
    im = Image.open(find('skins/young_caucasian_female')).convert('RGB').resize((S, S), Image.LANCZOS)
    a = np.asarray(im, float) / 255
    red = gaussian_filter((a[..., 0] - a[..., 1]) / (a.sum(2) + 0.05), 1.2)
    pos, eye = position_map(S)
    x, y, z = np.abs(pos[..., 0]), pos[..., 1] - eye[1], pos[..., 2] - eye[2]
    near = (x < 0.34) & (y < -0.5) & (y > -0.95) & (z > 0.05)
    lo, hi = np.percentile(red[near], 55), np.percentile(red[near], 96)
    lips = np.clip((red - lo) / (hi - lo) * 1.8 - 0.5, 0, 1) * near
    slope = (x - 0.4) * 0.35  # war-paint stripes rising towards the ear
    front = z > -0.6
    paint = sum((np.abs(y + d - slope) < 0.04) for d in (0.3, 0.42)) * (x > 0.24) * (x < 0.58) * front
    out = np.dstack([gaussian_filter(np.nan_to_num(k.astype(float)), 1.0) for k in (lips, paint)] + [np.zeros((S, S))])
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/face-mask.webp', quality=85)


def job(item):
    name, t = item
    if name == 'face-mask':
        face_mask()
        return name, os.path.getsize(f'{OUT}/{name}.webp') // 1024
    im = Image.open(find(t['from']))
    size = t.get('size', 512)
    mode = t.get('mode', 'detail')
    if t.get('mix'):
        other, tone = t['mix']
        b = Image.open(find(other)).convert('RGB').resize(im.size)
        # geometric mix: pigment multiplies light, so tones stay warm instead of going grey
        x, y = (np.asarray(i.convert('RGB'), float) / 255 + 0.004 for i in (im, b))
        want = np.array([int(tone[i:i + 2], 16) for i in (1, 3, 5)]) / 255
        h, w = x.shape[:2]
        chest = np.s_[int(h * 0.33):int(h * 0.42), int(w * 0.3):int(w * 0.46)]
        cx, cy = x[chest].mean((0, 1)), y[chest].mean((0, 1))
        k = np.clip(np.log(want.mean() / cx.mean()) / np.log(cy.mean() / cx.mean()), 0, 1)
        out = x ** (1 - k) * y ** k
        out *= (want / out[chest].mean((0, 1))) ** 0.6
        im = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
    if mode == 'ao':
        d = np.asarray(im.convert('L'), float) / 255
        im = Image.fromarray((np.dstack([np.clip(d * 0.85, 0, 1)] * 3) * 255).astype(np.uint8))
    elif mode == 'detail' or mode == 'hair':
        a = np.asarray(im.convert('RGBA'), float) / 255
        rgb, al = a[..., :3], a[..., 3]
        lum = rgb @ [0.3, 0.6, 0.1]
        m = al * (lum > 0.03) + 1e-3  # packs leave black around the pattern pieces
        if mode == 'hair':
            mean = (lum * m).sum() / m.sum()
            d = np.clip(0.62 * (lum / mean) ** t.get('gamma', 0.8), 0, 1)
        else:
            r = t.get('blur', 24) * im.width / 1024
            low = gaussian_filter(lum * m, r) / gaussian_filter(m, r)
            d = np.clip(0.8 * ((lum + 0.02) / (low + 0.02)) ** t.get('gamma', 0.9), 0.25, 1)
            d = np.where(m > 0.5, d, 0.8)
        out = np.dstack([d, d, d] + ([al] if mode == 'hair' else []))
        im = Image.fromarray((out * 255).astype(np.uint8))
    if mode == 'color' and not t.get('alpha'):
        im = im.convert('RGB')
    im = im.resize((size, size * im.height // im.width), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', quality=t.get('q', 82), method=6)
    return name, os.path.getsize(f'{OUT}/{name}.webp') // 1024


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    todo = {k: v for k, v in TEXTURES.items() if not sys.argv[1:] or k in sys.argv[1:]}
    with ThreadPoolExecutor(6) as ex:
        r = list(ex.map(job, todo.items()))
    print(r, sum(x[1] for x in r), 'KB')
