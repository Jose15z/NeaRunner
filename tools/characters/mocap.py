"""Turns CMU motion capture (free for any use, mocap.cs.cmu.edu) into the game's run cycle.

A clip's rotations are measured against its own T-pose, moved to the game's rest pose
(arms down, facing -Z), cut to one gait cycle, averaged over the left and right steps so it
loops perfectly, and stored as quaternions.   python mocap.py <bvh folder>
"""
import json, os, sys
import numpy as np
from scipy.spatial.transform import Rotation as R, Slerp
from scipy.ndimage import gaussian_filter1d

OUT = os.path.join(os.path.dirname(__file__), '../../src/game/characters/gait.json')
MAP = {
    'hips': 'Hips', 'torso': 'LowerBack', 'spine': 'Spine', 'chest': 'Spine1', 'neck': 'Neck1', 'head': 'Head',
    'clavicleL': 'LeftShoulder', 'shoulderL': 'LeftArm', 'elbowL': 'LeftForeArm', 'handL': 'LeftHand',
    'clavicleR': 'RightShoulder', 'shoulderR': 'RightArm', 'elbowR': 'RightForeArm', 'handR': 'RightHand',
    'hipL': 'LeftUpLeg', 'kneeL': 'LeftLeg', 'footL': 'LeftFoot', 'toeL': 'LeftToeBase',
    'hipR': 'RightUpLeg', 'kneeR': 'RightLeg', 'footR': 'RightFoot', 'toeR': 'RightToeBase',
}
PARENT = {'hips': None, 'torso': 'hips', 'spine': 'torso', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
for s in 'LR':
    PARENT.update({'clavicle' + s: 'chest', 'shoulder' + s: 'clavicle' + s, 'elbow' + s: 'shoulder' + s, 'hand' + s: 'elbow' + s, 'hip' + s: 'hips', 'knee' + s: 'hip' + s, 'foot' + s: 'knee' + s, 'toe' + s: 'foot' + s})
N = 32


def read(path):
    names, parent, off, chans, stack, data = [], {}, {}, [], [], None
    lines = open(path).read().split('\n')
    for i, l in enumerate(lines):
        p = l.split()
        if not p:
            continue
        if p[0] in ('ROOT', 'JOINT'):
            names.append(p[1]); parent[p[1]] = next((s for s in reversed(stack) if s), None); cur = p[1]
        elif p[0] == 'End':
            cur = None
        elif p[0] == '{':
            stack.append(cur)
        elif p[0] == '}':
            stack.pop()
        elif p[0] == 'OFFSET' and cur:
            off[cur] = np.array([float(x) for x in p[1:]])
        elif p[0] == 'CHANNELS':
            chans += [(cur, c) for c in p[2:]]
        elif p[0] == 'Frame':
            data = np.array([[float(x) for x in q.split()] for q in lines[i + 1:] if q.strip()])
            break
    G, P = {}, {}
    for n in names:
        ix = [i for i, (a, c) in enumerate(chans) if a == n and c.endswith('rotation')]
        seq = ''.join(chans[i][1][0] for i in ix)
        loc = R.from_euler(seq, data[:, ix], degrees=True)
        q = parent[n]
        G[n] = G[q] * loc if q else loc
        P[n] = P[q] + G[q].apply(off[n]) if q else data[:, :3]
    return G, P


def cycle(path):
    G, P = read(path)
    f = len(P['Hips'])
    D = {n: G[n] * G[n][0].inv() for n in G}  # frame 0 is the T-pose
    # face the running direction: remove the heading
    v = P['Hips'][-8] - P['Hips'][12]
    yaw = R.from_euler('y', -np.arctan2(v[0], v[2]))
    flip = R.from_euler('y', np.pi)
    W = {}
    for j, b in MAP.items():
        w = yaw * D[b]
        w = flip * w * flip.inv()
        if j[:-1] in ('shoulder', 'elbow', 'hand'):  # T-pose arm -> hanging arm
            s = -1 if j.endswith('L') else 1
            w = w * R.from_euler('z', s * np.pi / 2)
        W[j] = w
    leg = sum(np.linalg.norm(P[a][0] - P[b][0]) for a, b in (('LeftUpLeg', 'LeftLeg'), ('LeftLeg', 'LeftFoot')))
    swing = gaussian_filter1d(np.array([W['hipL'][i].apply([0, -1, 0])[2] - W['hipR'][i].apply([0, -1, 0])[2] for i in range(f)]), 3)
    sign = np.sign(swing)
    cross = [i for i in range(6, f - 2) if sign[i] != sign[i + 1]]
    # a gait cycle is two steps; short clips only hold one, the mirror image supplies the other
    pairs = [(x, y, 1) for x, y in zip(cross, cross[2:]) if 50 < y - x < 130] or [(x, y, 2) for x, y in zip(cross, cross[1:]) if 25 < y - x < 65]
    pairs = [q for q in pairs if swing[q[0]] <= 0 < swing[q[0] + 1]] or pairs
    miss = lambda q: sum((W[j][q[0]].inv() * W[j][q[1]]).magnitude() for j in MAP) if q[2] == 1 else abs(q[0] + q[1] - f)
    a, b, half = min(pairs, key=miss)
    err = miss((a, b, half))
    fr = np.arange(f)
    n = N // half
    t = a + np.arange(n) / n * (b - a)
    Q = {j: Slerp(fr, W[j])(t) for j in MAP}
    y = np.interp(t, fr, P['Hips'][:, 1]) / leg
    speed = np.linalg.norm((P['Hips'][b] - P['Hips'][a])[[0, 2]]) / leg / ((b - a) / 120)
    if swing[a] > 0:
        raise ValueError('starts on the wrong foot')
    M0 = np.array([1, -1, -1])
    other = lambda j: j[:-1] + ('R' if j[-1] == 'L' else 'L') if j[-1] in 'LR' else j
    if half == 2:
        Q = {j: R.concatenate([Q[j], R.from_rotvec(Q[other(j)].as_rotvec() * M0)]) for j in MAP}
        y = np.concatenate([y, y])
        b = a + 2 * (b - a)
    # average with the mirrored half step: symmetric, and the loop closes by itself
    out = {}
    M = np.array([1, -1, -1])  # reflecting x: rotation vectors flip y and z
    for j in MAP:
        k = j[:-1] + ('R' if j[-1] == 'L' else 'L') if j[-1] in 'LR' else j
        m = R.from_rotvec(np.roll(Q[k].as_rotvec(), -N // 2, 0) * M)
        out[j] = Q[j] * R.from_rotvec((Q[j].inv() * m).as_rotvec() / 2)
    y = (y + np.roll(y, -N // 2)) / 2
    # soften what is left of the seam
    for j in MAP:
        o = out[j]
        for _ in range(2):
            a1 = (o.inv() * o[np.roll(np.arange(N), -1)]).as_rotvec(); a0 = (o.inv() * o[np.roll(np.arange(N), 1)]).as_rotvec()
            o = o * R.from_rotvec((a0 + a1) * 0.2)
        out[j] = o
    local = {j: (out[PARENT[j]].inv() * out[j] if PARENT[j] else out[j]) for j in MAP}
    print(os.path.basename(path), 'cycle', b - a, 'frames, mismatch', round(float(err), 2), 'speed (legs/s)', round(speed, 2), 'bob', round(float(np.ptp(y)), 3))
    q = {}
    for j in MAP:
        v = local[j].as_quat()
        for i in range(1, N):
            if v[i] @ v[i - 1] < 0:
                v[i] = -v[i]
        q[j] = [int(round(x * 9999)) for x in v.reshape(-1)]
    return {'frames': N, 'cycle': round((b - a) / 120, 3), 'speed': round(float(speed), 3), 'bob': [round(float(x), 4) for x in y - y.mean()], 'joints': q}


if __name__ == '__main__':
    d = sys.argv[1]
    res = {}
    for x in sorted(f[:-4] for f in os.listdir(d)):
        try:
            res[x] = cycle(f'{d}/{x}.bvh')
        except Exception as e:
            print(x, repr(e))
    json.dump({'jog': res[sys.argv[2]], 'sprint': res[sys.argv[3]]}, open(OUT, 'w'), separators=(',', ':'))
    print(os.path.getsize(OUT) // 1024, 'KB')
