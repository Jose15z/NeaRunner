import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../core/Random';

/**
 * Trees made like in film sets: a branching trunk and hundreds of leaf sprays cut out of a
 * texture. Every spray is lit as if it lay on the surface of its crown (normals point away
 * from the centre), which gives the soft volume of a real tree instead of flickering cards.
 */
export type TreeKind = 'leafy' | 'blossom' | 'palm' | 'shrub';

export interface TreeModel {
  wood: THREE.BufferGeometry | null;
  leaves: THREE.BufferGeometry;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Tapered, slightly crooked limb from a to b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, rng: Random, sides = 7) {
  const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(rng.range(-1, 1), 0, rng.range(-1, 1)).multiplyScalar(a.distanceTo(b) * 0.08));
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const rings = 5;
  const g = new THREE.TubeGeometry(curve, rings, 1, sides, false);
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    curve.getPointAt(i / rings, c);
    const flare = i === 0 && a.y < 0.1 ? 1.45 : 1;
    const r = (r0 + (r1 - r0) * (i / rings)) * flare;
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

interface Cards {
  pos: number[];
  nor: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

/** One leaf spray: a slightly folded quad centred on `at`. `tile` picks the atlas half (0 leaves, 1 flowers). */
function spray(o: Cards, at: THREE.Vector3, normal: THREE.Vector3, size: number, spin: number, tile: number, light: number) {
  const x = new THREE.Vector3().crossVectors(Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP, normal).normalize();
  const y = new THREE.Vector3().crossVectors(normal, x);
  const c = Math.cos(spin) * size;
  const s = Math.sin(spin) * size;
  const n = o.pos.length / 3;
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const u = i * c - j * s;
    const v = i * s + j * c;
    o.pos.push(at.x + x.x * u + y.x * v, at.y + x.y * u + y.y * v, at.z + x.z * u + y.z * v);
    o.nor.push(normal.x, normal.y, normal.z);
    o.uv.push(((i + 1) / 2 + tile) / 2, (j + 1) / 2);
    o.col.push(light, light, light);
  }
  o.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
}

function toGeometry(o: Cards) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(o.col, 3));
  g.setIndex(o.idx);
  return g;
}

function buildTree(kind: TreeKind, seed: number, detail: number): TreeModel {
  const rng = new Random(seed);
  const wood: THREE.BufferGeometry[] = [];
  const cards: Cards = { pos: [], nor: [], uv: [], col: [], idx: [] };
  if (kind === 'palm') {
    // tall ringed trunk and arching fronds, two rows of leaflets each
    const top = new THREE.Vector3(rng.range(-0.3, 0.3), rng.range(5.2, 6.6), rng.range(-0.3, 0.3));
    wood.push(limb(new THREE.Vector3(), top, 0.17, 0.11, rng, 9));
    const fronds = Math.round(15 * Math.max(0.6, detail));
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * Math.PI * 2 + rng.range(-0.15, 0.15);
      const rise = rng.range(-0.15, 0.95);
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      const len = rng.range(2.1, 2.7);
      const steps = 6;
      const at = (t: number) => top.clone().addScaledVector(dir, len * t * (1 - 0.12 * t)).add(new THREE.Vector3(0, rise * t * 1.2 - 1.9 * t * t, 0));
      for (const sgn of [-1, 1]) {
        const base = cards.pos.length / 3;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const p = at(t);
          const w = 0.5 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.8));
          const q = p.clone().addScaledVector(side, sgn * w).add(new THREE.Vector3(0, -w * 0.45, 0));
          const n = UP.clone().addScaledVector(side, sgn * 0.45).addScaledVector(dir, 0.35 * t).normalize();
          for (const [v, k] of [[p, 0], [q, 1]] as const) {
            cards.pos.push(v.x, v.y, v.z);
            cards.nor.push(n.x, n.y, n.z);
            cards.uv.push(t, k);
            const l = 0.7 + 0.3 * t;
            cards.col.push(l, l, l);
          }
          if (i < steps) {
            const b = base + i * 2;
            cards.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
      }
    }
    return { wood: mergeGeometries(wood), leaves: toGeometry(cards) };
  }

  const shrub = kind === 'shrub';
  const fork = new THREE.Vector3(rng.range(-0.15, 0.15), shrub ? 0.05 : rng.range(1.9, 2.5), rng.range(-0.15, 0.15));
  if (!shrub) wood.push(limb(new THREE.Vector3(), fork, 0.17, 0.12, rng, 9));
  // crown: several overlapping, irregular clumps at the end of the branches
  const clumps: { c: THREE.Vector3; r: number }[] = [];
  const branches = shrub ? 3 : rng.int(5, 7);
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * Math.PI * 2 + rng.range(-0.35, 0.35);
    const out = shrub ? rng.range(0.15, 0.35) : rng.range(0.75, 1.35);
    const c = fork.clone().add(new THREE.Vector3(Math.cos(a) * out, shrub ? rng.range(0.25, 0.4) : rng.range(0.75, 1.7), Math.sin(a) * out));
    clumps.push({ c, r: shrub ? rng.range(0.3, 0.42) : rng.range(0.75, 1.05) });
    if (!shrub) wood.push(limb(fork, c, 0.085, 0.03, rng, 6));
  }
  if (!shrub) {
    const c = fork.clone().add(new THREE.Vector3(rng.range(-0.2, 0.2), rng.range(1.9, 2.4), rng.range(-0.2, 0.2)));
    clumps.push({ c, r: rng.range(0.85, 1.1) });
    wood.push(limb(fork, c, 0.1, 0.03, rng, 6));
  }
  const crown = clumps.reduce((m, k) => m.add(k.c), new THREE.Vector3()).multiplyScalar(1 / clumps.length);
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  const per = Math.round((shrub ? 16 : 34) * detail);
  for (const { c, r } of clumps) {
    for (let i = 0; i < per; i++) {
      // evenly spread over the clump, some of them inside to close the gaps
      const y = 1 - (2 * (i + 0.5)) / per;
      const a = i * 2.39996 + seed;
      const k = Math.sqrt(1 - y * y);
      n.set(Math.cos(a) * k, y, Math.sin(a) * k);
      const depth = rng.range(0.62, 1.08);
      p.copy(c).addScaledVector(n, r * depth);
      if (p.y < 0.05) continue;
      // light follows the whole crown, the card itself is tilted at random
      const light = n.clone().multiplyScalar(0.55).add(p.clone().sub(crown).normalize().multiplyScalar(0.75)).add(new THREE.Vector3(0, 0.25, 0)).normalize();
      const under = THREE.MathUtils.clamp(0.55 + (p.y - crown.y) / (shrub ? 0.8 : 3.2) * 0.45 + (depth - 0.85) * 0.5, 0.5, 1.12);
      const face = n.clone().add(new THREE.Vector3(rng.range(-0.6, 0.6), rng.range(-0.3, 0.6), rng.range(-0.6, 0.6))).normalize();
      const start = cards.nor.length;
      const flower = kind === 'blossom' && rng.chance(0.86) ? 1 : 0;
      spray(cards, p, face, r * rng.range(0.34, 0.5) / Math.sqrt(Math.min(1, detail)), rng.range(0, 6.28), flower, under);
      for (let q = start; q < cards.nor.length; q += 3) {
        cards.nor[q] = light.x;
        cards.nor[q + 1] = light.y;
        cards.nor[q + 2] = light.z;
      }
    }
  }
  return { wood: wood.length ? mergeGeometries(wood) : null, leaves: toGeometry(cards) };
}

const trees = new Map<string, TreeModel>();
export const TREE_VARIANTS = 4;

export function treeModel(kind: TreeKind, variant: number, quality: 'low' | 'medium' | 'high'): TreeModel {
  const key = `${kind}|${variant}|${quality}`;
  let t = trees.get(key);
  if (!t) trees.set(key, (t = buildTree(kind, 101 + variant * 37 + kind.length, quality === 'high' ? 1 : quality === 'medium' ? 0.7 : 0.45)));
  return t;
}

/** Atlas: left half leaf spray, right half flower spray. White-ish: the vertex colour dyes it. */
function sprayCanvas() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S * 2;
  c.height = S;
  const g = c.getContext('2d')!;
  const rng = new Random(9);
  // transparent texels keep the foliage colour so mipmaps do not bleed dark outlines
  g.fillStyle = 'rgba(190,190,190,0.004)';
  g.fillRect(0, 0, S * 2, S);
  const leaf = (x: number, y: number, a: number, l: number, w: number, tone: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const t = Math.round(tone);
    const grad = g.createLinearGradient(0, -w, 0, w);
    grad.addColorStop(0, `rgb(${t},${t},${t})`);
    grad.addColorStop(1, `rgb(${t - 45},${t - 45},${t - 45})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.45, -w * 1.5, l, 0);
    g.quadraticCurveTo(l * 0.45, w * 1.5, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(255,255,255,0.35)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l * 0.95, 0);
    g.stroke();
    g.restore();
  };
  for (let t = 0; t < 9; t++) {
    const a = (t / 9) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const len = rng.range(75, 112);
    g.strokeStyle = 'rgb(110,100,90)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(S / 2, S / 2);
    g.lineTo(S / 2 + Math.cos(a) * len, S / 2 + Math.sin(a) * len);
    g.stroke();
    for (let k = 1; k <= 7; k++) {
      const r = (k / 7) * len;
      for (const s of [-1, 1]) leaf(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a + s * rng.range(0.5, 1), rng.range(20, 32), rng.range(5, 8), rng.range(150, 250));
    }
  }
  for (let i = 0; i < 46; i++) {
    const r = Math.sqrt(rng.next()) * 104;
    const a = rng.range(0, 6.28);
    const x = S * 1.5 + Math.cos(a) * r;
    const y = S / 2 + Math.sin(a) * r;
    const R = rng.range(11, 18);
    const t = rng.range(185, 255);
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * Math.PI * 2 + a;
      g.fillStyle = `rgb(${t - k * 7},${t - k * 7},${t - k * 7})`;
      g.beginPath();
      g.ellipse(x + Math.cos(b) * R * 0.5, y + Math.sin(b) * R * 0.5, R * 0.55, R * 0.38, b, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgb(140,120,100)';
    g.beginPath();
    g.arc(x, y, R * 0.16, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

/** Palm frond half: leaflets hanging from the midrib (v = 0). */
function frondCanvas() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  const rng = new Random(5);
  g.fillStyle = 'rgba(170,170,170,0.004)';
  g.fillRect(0, 0, 512, 128);
  // canvas y grows down and textures flip: v = 0 is the bottom row
  g.fillStyle = 'rgb(200,195,170)';
  g.fillRect(0, 121, 512, 7);
  for (let x = 4; x < 500; x += 9) {
    const t = Math.round(rng.range(150, 245));
    g.fillStyle = `rgb(${t},${t},${t})`;
    g.beginPath();
    g.moveTo(x, 124);
    g.quadraticCurveTo(x + 14, 60, x + rng.range(18, 34), rng.range(2, 16));
    g.quadraticCurveTo(x + 22, 66, x + 9, 124);
    g.fill();
  }
  return c;
}

function leafMaterial(canvas: HTMLCanvasElement) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.72 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = windTime;
    // breeze: the crown sways and every spray trembles a little
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float gust = sin( uTime * 1.1 + position.x * 0.35 + position.z * 0.27 );
      transformed.x += ( gust * 0.05 + sin( uTime * 3.7 + position.y * 5.0 + position.z * 3.0 ) * 0.018 );
      transformed.z += cos( uTime * 3.1 + position.y * 4.0 + position.x * 3.0 ) * 0.018;`,
    );
    s.fragmentShader = s.fragmentShader
      // the crown normals already face outwards: do not flip them on the back of a card
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // light filtering through the leaves
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  };
  return m;
}

/** shared by every foliage material; World advances it */
export const windTime = { value: 0 };

let mats: { spray: THREE.MeshStandardMaterial; frond: THREE.MeshStandardMaterial } | null = null;
export function foliageMaterials() {
  mats ??= { spray: leafMaterial(sprayCanvas()), frond: leafMaterial(frondCanvas()) };
  return mats;
}

export interface TreePlacement {
  kind: TreeKind;
  variant: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  color: string;
}

/** Merges the crowns of a segment into one geometry per material. */
export function mergeFoliage(list: TreePlacement[], quality: 'low' | 'medium' | 'high') {
  const out = { spray: [] as THREE.BufferGeometry[], frond: [] as THREE.BufferGeometry[] };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  for (const t of list) {
    const g = treeModel(t.kind, t.variant, quality).leaves.clone();
    m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(UP, t.yaw), new THREE.Vector3().setScalar(t.scale));
    g.applyMatrix4(m);
    col.set(t.color);
    const shade = g.attributes.shade as THREE.BufferAttribute;
    for (let i = 0; i < shade.count; i++) {
      const k = shade.getX(i);
      shade.setXYZ(i, col.r * k, col.g * k, col.b * k);
    }
    g.setAttribute('color', shade);
    g.deleteAttribute('shade');
    out[t.kind === 'palm' ? 'frond' : 'spray'].push(g);
  }
  const merge = (l: THREE.BufferGeometry[]) => {
    if (!l.length) return null;
    const g = mergeGeometries(l);
    for (const x of l) x.dispose();
    g.computeBoundingSphere();
    return g;
  };
  return { spray: merge(out.spray), frond: merge(out.frond) };
}
