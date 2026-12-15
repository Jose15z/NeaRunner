import * as THREE from 'three';
import { roundPolygon, smoothNormals } from './assets';

export interface LoftOpts {
  /** Section roundness: 2 = ellipse, 4 = soft rounded rectangle, higher = boxier. */
  squircle?: number;
  /** How much the section narrows towards its top (car greenhouse, moto tank). */
  tumble?: number;
  /** How much the bottom narrows (a tank's belly tucking between the knees). */
  tuck?: number;
  /** Fraction of the length at each end that rounds off into a closed nose. */
  endRound?: number;
  /** Plan-view taper: the sides curve in towards the ends by this fraction. */
  planTaper?: number;
  /** Decal scale: UVs in metres × this (matches the old extrusions). */
  uvScale?: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Bottom and top of the polygon on the vertical line at `z` (null if it misses). */
function span(poly: [number, number][], z: number): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [z0, y0] = poly[i];
    const [z1, y1] = poly[(i + 1) % poly.length];
    if ((z0 <= z && z1 >= z) || (z1 <= z && z0 >= z)) {
      const y = z1 === z0 ? Math.max(y0, y1) : y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
      const y2 = z1 === z0 ? Math.min(y0, y1) : y;
      lo = Math.min(lo, y, y2);
      hi = Math.max(hi, y, y2);
    }
  }
  return lo <= hi ? [lo, hi] : null;
}

/**
 * Smooth body from a side profile: the polygon (z along the length, y up) is sampled in
 * cross-sections, each a rounded "squircle" of the given width that can narrow towards the
 * top and bottom; the ends close in rounded noses. Unlike an extrusion there are no flat
 * slab sides, so paint highlights roll across the body like on a real car or tank.
 * The result is centred on x = 0.
 */
export function loftProfile(raw: [number, number][], width: number, o: LoftOpts = {}) {
  const poly = roundPolygon(raw, 2, 0.2);
  const n = o.squircle ?? 4;
  const tumble = o.tumble ?? 0.2;
  const tuck = o.tuck ?? 0.05;
  const endRound = o.endRound ?? 0.12;
  const planTaper = o.planTaper ?? 0.1;
  const uvScale = o.uvScale ?? 1.6;
  let zmin = Infinity;
  let zmax = -Infinity;
  for (const [z] of poly) {
    zmin = Math.min(zmin, z);
    zmax = Math.max(zmax, z);
  }
  const NZ = 40;
  const NR = 36;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const e = 1e-4 * (zmax - zmin);
  let last: [number, number] = [0, 0];
  for (let i = 0; i <= NZ; i++) {
    // cosine spacing puts more rings near the rounded ends
    const t = (1 - Math.cos((Math.PI * i) / NZ)) / 2;
    const z = THREE.MathUtils.clamp(zmin + (zmax - zmin) * t, zmin + e, zmax - e);
    const s = span(poly, z) ?? last;
    last = s;
    const [yb, yt] = s;
    const yc = (yb + yt) / 2;
    const hh = Math.max((yt - yb) / 2, 1e-4);
    const endT = Math.abs(2 * t - 1);
    const r = Math.max(0, (endT - (1 - endRound)) / endRound);
    const close = i === 0 || i === NZ ? 0 : Math.sqrt(Math.max(0, 1 - r * r));
    const hw = (width / 2) * (1 - planTaper * endT * endT * endT);
    for (let j = 0; j <= NR; j++) {
      const a = (j / NR) * Math.PI * 2;
      const c = Math.cos(a);
      const si = Math.sin(a);
      const sx = Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const sy = Math.sign(si) * Math.pow(Math.abs(si), 2 / n);
      const f = (sy + 1) / 2; // 0 bottom → 1 top
      const k = (1 - tumble * smooth(0.55, 1, f)) * (1 - tuck * smooth(0.45, 0, f));
      // the closing nose keeps the full height a little longer than the width
      const cw = close;
      const ch = Math.sqrt(close);
      pos.push(hw * sx * k * cw, yc + hh * sy * ch, z);
      uv.push((j / NR) * (width + 2 * hh) * 2 * uvScale * 0.5, (z - zmin) * uvScale);
    }
  }
  for (let i = 0; i < NZ; i++) {
    for (let j = 0; j < NR; j++) {
      const a = i * (NR + 1) + j;
      const b = a + NR + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return smoothNormals(g, 70);
}
