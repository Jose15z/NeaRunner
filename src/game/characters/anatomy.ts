import * as THREE from 'three';
import { smoothNormals } from '../world/assets';

/**
 * Organic body shapes for the procedural characters. Instead of plain spheres and
 * capsules, every shape is a dense mesh whose vertices are pushed around with smooth
 * falloffs (gaussian bumps, smoothsteps) to suggest anatomy: a jaw and chin, cheekbones,
 * eye sockets and a nose on the head; deltoids, biceps and calves on the limbs; pecs and
 * shoulder blades on the torso. Normals are recomputed across the UV seams so nothing
 * shows a faceted line.
 */

const gauss = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));
const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Unit head (radius ~1, face towards -z) with the nose sculpted into the mesh. */
export function sculptedHead() {
  const g = new THREE.SphereGeometry(1, 64, 48);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const front = Math.max(0, -z);
    // fuller cranium at the back, slightly flatter face plane
    if (z > 0) z *= 1.05;
    else z *= 0.95;
    // jaw narrows towards the chin; behind the jaw it tucks in towards the neck
    const low = smooth(0.05, -0.9, y);
    x *= 1 - 0.27 * low;
    z *= 1 - low * (z > 0 ? 0.16 : 0.05);
    // temples pinch a little
    x *= 1 - 0.05 * gauss(y - 0.35, 0.2) * front;
    // face features (pushed along -z, weighted to the front of the head)
    let d = 0;
    d += 0.06 * gauss(x, 0.2) * gauss(y + 0.8, 0.11); // chin
    d -= 0.018 * gauss(x, 0.16) * gauss(y + 0.62, 0.04); // crease between lower lip and chin
    d -= 0.012 * gauss(x, 0.04) * gauss(y + 0.29, 0.05); // philtrum groove
    for (const sx of [-1, 1]) {
      d += 0.045 * gauss(x - sx * 0.52, 0.14) * gauss(y + 0.08, 0.12); // cheekbones
      d -= 0.06 * gauss(x - sx * 0.35, 0.13) * gauss(y - 0.17, 0.1); // eye sockets
      d += 0.035 * gauss(x - sx * 0.1, 0.05) * gauss(y + 0.14, 0.04); // nostril wings
      d -= 0.022 * gauss(x - sx * 0.5, 0.12) * gauss(y + 0.36, 0.13); // soft hollow under the cheekbone
      d += 0.012 * gauss(x - sx * 0.2, 0.06) * gauss(y + 0.3, 0.12); // nasolabial fold
    }
    d += 0.035 * gauss(y - 0.33, 0.06) * smooth(0.7, 0.2, Math.abs(x)); // brow ridge
    // nose: a ridge from between the eyes that widens into a rounded tip
    const ridge = y > -0.1 ? smooth(0.3, -0.06, y) : gauss(y + 0.08, 0.045);
    const width = 0.055 + 0.05 * smooth(0.25, -0.08, y);
    d += 0.2 * ridge * gauss(x, width) * (y < 0.32 ? 1 : 0);
    // lips: a soft forward roll above and below the mouth line
    d += 0.025 * gauss(x, 0.18) * (gauss(y + 0.38, 0.04) + gauss(y + 0.48, 0.045));
    z -= d * Math.min(1, front * 1.6);
    pos.setXYZ(i, x, y, z);
  }
  return smoothNormals(g, 85);
}

const TORSO_PROFILE: [number, number][] = [
  [0.0, 0],
  [0.86, 0.0],
  [0.9, 0.08],
  [0.84, 0.22],
  [0.82, 0.32],
  [0.86, 0.45],
  [0.92, 0.58],
  [1.0, 0.75],
  [0.99, 0.84],
  [0.92, 0.9],
  [0.76, 0.96],
  [0.45, 1.0],
  [0.0, 1.0],
];

/** Torso radius at height y (0..1), linearly interpolated from the profile (open ends excluded). */
function torsoRadius(y: number) {
  const p = TORSO_PROFILE.slice(1, -1);
  if (y <= p[0][1]) return p[0][0];
  for (let i = 1; i < p.length; i++) if (y <= p[i][1]) return p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * (y - p[i - 1][1])) / (p[i][1] - p[i - 1][1]);
  return p[p.length - 1][0];
}

/**
 * Torso lathe (unit height, radius ~1) with pecs, shoulder blades and a flatter back.
 * With `band`, only a strip of the surface is built (angle range around y, height range),
 * pushed out by `lift` so clothing panels and trims hug the sculpted body.
 * Angles: 0 = back (+z), PI/2 = left side (+x), PI = front (-z).
 */
export function sculptedTorso(band?: { phi: number; width: number; y0?: number; y1?: number; lift?: number }) {
  const pts = band
    ? Array.from({ length: 14 }, (_, i) => {
        const y = (band.y0 ?? 0.02) + ((band.y1 ?? 0.97) - (band.y0 ?? 0.02)) * (i / 13);
        return [torsoRadius(y), y] as [number, number];
      })
    : TORSO_PROFILE;
  const lathe = new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r * (1 + (band?.lift ?? 0)), y)),
    band ? Math.max(4, Math.ceil(band.width * 16)) : 48,
    band ? band.phi - band.width / 2 : 0,
    band ? band.width : Math.PI * 2,
  );
  const pos = lathe.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    if (z < 0) {
      // chest: two soft pec masses, a shallow sternum line between them
      let d = 0;
      for (const sx of [-1, 1]) d += 0.07 * gauss(x - sx * 0.42, 0.24) * gauss(y - 0.72, 0.1);
      d -= 0.02 * gauss(x, 0.06) * gauss(y - 0.7, 0.14);
      d += 0.03 * gauss(y - 0.25, 0.12) * gauss(x, 0.5); // belly
      z -= d;
    } else {
      // back: flatter, with shoulder blades and the spine groove
      z *= 0.92;
      let d = 0;
      for (const sx of [-1, 1]) d += 0.045 * gauss(x - sx * 0.42, 0.18) * gauss(y - 0.74, 0.1);
      d -= 0.025 * gauss(x, 0.05) * smooth(0.1, 0.4, y);
      z += d;
    }
    pos.setZ(i, z);
  }
  return smoothNormals(lathe, 80);
}

export type LimbKind = 'upperArm' | 'foreArm' | 'thigh' | 'shin' | 'neck' | 'plain';

/** Radius multiplier along the limb, t = 0 at the top joint and 1 at the bottom one. */
const PROFILES: Record<LimbKind, [number, number][]> = {
  upperArm: [[0, 1.0], [0.18, 1.06], [0.42, 1.1], [0.75, 0.9], [1, 0.8]],
  foreArm: [[0, 0.96], [0.22, 1.08], [0.5, 0.94], [0.85, 0.72], [1, 0.68]],
  thigh: [[0, 1.06], [0.3, 1.02], [0.7, 0.88], [1, 0.8]],
  shin: [[0, 0.86], [0.25, 1.04], [0.45, 1.0], [0.8, 0.7], [1, 0.64]],
  neck: [[0, 0.92], [0.5, 0.96], [1, 1.12]],
  plain: [[0, 1], [1, 0.8]],
};

function profileAt(kind: LimbKind, t: number) {
  const p = PROFILES[kind];
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i][0]) {
      const k = smooth(p[i - 1][0], p[i][0], t);
      return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k;
    }
  }
  return p[p.length - 1][1];
}

const limbCache = new Map<string, THREE.BufferGeometry>();
/**
 * Limb of radius `r` and straight length `len` (plus round ends), centred like a capsule.
 * `muscle` blends the anatomical profile in (0 = a plain taper, 1 = bare skin); clothing
 * uses less of it and adds `folds`: soft bunched rings towards the bottom joint.
 */
export function organicLimb(r: number, len: number, kind: LimbKind, muscle = 1, folds = 0, flatten = 0.9) {
  const key = `${r}|${len}|${kind}|${muscle}|${folds}|${flatten}`;
  let g = limbCache.get(key);
  if (g) return g;
  const radius = (t: number) => {
    const base = 1 - 0.2 * t;
    return r * (base + (profileAt(kind, t) - base) * muscle);
  };
  const pts: THREE.Vector2[] = [];
  const half = len / 2;
  const rb = radius(1);
  const rt = radius(0);
  const CAP = 7;
  for (let i = 0; i <= CAP; i++) {
    const a = -Math.PI / 2 + (i / CAP) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * rb, -half + Math.sin(a) * rb));
  }
  const N = 28;
  for (let i = 1; i < N; i++) {
    const t = 1 - i / N;
    pts.push(new THREE.Vector2(radius(t), -half + (i / N) * len));
  }
  for (let i = 0; i <= CAP; i++) {
    const a = (i / CAP) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * rt, half + Math.sin(a) * rt));
  }
  const lathe = new THREE.LatheGeometry(pts, 24);
  const pos = lathe.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    if (folds) {
      // cloth wrinkles: irregular soft ridges that wander around the limb and gather
      // towards the bottom joint (elbow, knee, ankle), never perfect rings
      const t = THREE.MathUtils.clamp((half - pos.getY(i)) / len, 0, 1);
      const phi = Math.atan2(x, z);
      const w = Math.sin(t * 19 + Math.sin(phi * 2) * 1.6) * 0.6 + Math.sin(t * 33 - phi * 3 + 1.3) * 0.4;
      const k = 1 + folds * w * (0.35 + 0.65 * t * t) * (0.6 + 0.4 * Math.sin(phi * 3 + t * 7));
      x *= k;
      z *= k;
    }
    pos.setXYZ(i, x, pos.getY(i), z * flatten);
  }
  g = smoothNormals(lathe, 80);
  limbCache.set(key, g);
  return g;
}

/** Arched eyebrow spanning x ±0.5, thickest towards the nose, tapering outwards. */
export function browShape(side: -1 | 1) {
  const g = new THREE.CapsuleGeometry(0.5, 1, 6, 14);
  g.rotateZ(Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 0.5; // -0.75..0.75 → roughly ±0.5 after the caps
    const inner = smooth(0.5, -0.5, x * side); // 1 near the nose
    const k = 0.55 + 0.45 * inner;
    const y = pos.getY(i) * k + 0.5 * (0.25 - x * x);
    pos.setXYZ(i, x, y, pos.getZ(i) * k);
  }
  return smoothNormals(g, 80);
}

/** Human ear: a flattened shell with a rolled rim and a lobe. Lies in the y-z plane. */
export function earShape() {
  const g = new THREE.SphereGeometry(1, 20, 16);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    // narrower towards the lobe, a hollow bowl on the outer side
    const w = 0.8 + 0.2 * smooth(-0.8, 0.4, y);
    const bowl = x > 0 ? 1 - 0.55 * gauss(Math.hypot(y * 0.9, z), 0.45) : 1;
    if (y < -0.6) y = -0.6 + (y + 0.6) * 1.3; // lobe
    pos.setXYZ(i, x * bowl, y, z * w);
  }
  return smoothNormals(g, 80);
}
