import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeFrame, type TrackSegment } from './TrackSegment';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const frame = makeFrame();

/**
 * Collects many small primitives (each with its own colour and transform) and merges them
 * into a single vertex-coloured geometry: one draw call for all static props of a segment.
 */
export class MeshBuilder {
  private parts: THREE.BufferGeometry[] = [];

  /** Add `geo` placed in world space. `uvScale` lets facades tile the window texture. */
  add(
    geo: THREE.BufferGeometry,
    pos: [number, number, number],
    rotY: number,
    scale: [number, number, number],
    color: string | THREE.Color,
    opts: { rotX?: number; rotZ?: number; uvScale?: [number, number]; emissive?: boolean; atlas?: [number, number] } = {},
  ) {
    const g = geo.index ? geo.clone() : geo.clone();
    _e.set(opts.rotX ?? 0, rotY, opts.rotZ ?? 0, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    _c.set(color as THREE.ColorRepresentation);
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // atlas quadrant offset (only facades use it; every part gets it so merging works)
    const at = new Float32Array(n * 2);
    if (opts.atlas) {
      for (let i = 0; i < n; i++) {
        at[i * 2] = opts.atlas[0];
        at[i * 2 + 1] = opts.atlas[1];
      }
    }
    g.setAttribute('atlas', new THREE.BufferAttribute(at, 2));
    if (opts.uvScale && g.attributes.uv) {
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * opts.uvScale[0], uv.getY(i) * opts.uvScale[1]);
    }
    if (!g.index) {
      // keep everything indexed so mergeGeometries accepts the mix
      const idx = new Array(n).fill(0).map((_, i) => i);
      g.setIndex(idx);
    }
    this.parts.push(g);
  }

  /** Same as add() but positioned in a segment's local frame (s along, x lateral, y up). */
  addLocal(
    seg: TrackSegment,
    geo: THREE.BufferGeometry,
    s: number,
    x: number,
    y: number,
    scale: [number, number, number],
    color: string | THREE.Color,
    opts: { rotX?: number; rotZ?: number; yaw?: number; uvScale?: [number, number]; absoluteY?: number; atlas?: [number, number] } = {},
  ) {
    seg.sample(s, frame);
    const px = frame.x + frame.rx * x;
    const pz = frame.z + frame.rz * x;
    const py = opts.absoluteY !== undefined ? opts.absoluteY + y : frame.y + y;
    this.add(geo, [px, py, pz], frame.heading + (opts.yaw ?? 0), scale, color, opts);
  }

  get empty() {
    return this.parts.length === 0;
  }

  build(): THREE.BufferGeometry | null {
    if (!this.parts.length) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    merged?.computeBoundingSphere();
    return merged;
  }
}

/**
 * Builds a strip that follows the segment curve between lateral offsets x0..x1 at a
 * height `y` (relative to the track surface). UV.x spans 0..1 across, UV.y = metres / vScale.
 */
export function buildStrip(seg: TrackSegment, x0: number, x1: number, y: number, vScale: number, yAbs?: number): THREE.BufferGeometry {
  const n = sampleCount(seg);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = (seg.length * i) / n;
    seg.sample(s, frame);
    const yy = yAbs !== undefined ? yAbs : frame.y + y;
    pos.push(frame.x + frame.rx * x0, yy, frame.z + frame.rz * x0);
    pos.push(frame.x + frame.rx * x1, yy, frame.z + frame.rz * x1);
    nor.push(0, 1, 0, 0, 1, 0);
    const v = (seg.startDistance + s) / vScale;
    uv.push(0, v, 1, v);
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Vertical wall following the curve at lateral offset x, from yBottom to yTop (relative). */
export function buildWall(seg: TrackSegment, x: number, yTop: number, yBottom: number, outward: 1 | -1, vScale = 4, absBottom?: number): THREE.BufferGeometry {
  const n = sampleCount(seg);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = (seg.length * i) / n;
    seg.sample(s, frame);
    const px = frame.x + frame.rx * x;
    const pz = frame.z + frame.rz * x;
    const bottom = absBottom !== undefined ? absBottom : frame.y + yBottom;
    pos.push(px, frame.y + yTop, pz, px, bottom, pz);
    const nx = frame.rx * outward;
    const nz = frame.rz * outward;
    nor.push(nx, 0, nz, nx, 0, nz);
    const u = (seg.startDistance + s) / vScale;
    uv.push(u, (frame.y + yTop) / vScale, u, bottom / vScale);
    if (i < n) {
      const a = i * 2;
      if (outward > 0) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function sampleCount(seg: TrackSegment) {
  const curvy = Math.abs(seg.curvature) * seg.length; // total angle
  const n = Math.ceil(Math.max(seg.length / 6, curvy / 0.06, Math.abs(seg.rise) > 0.1 ? seg.length / 3 : 1));
  return Math.max(2, Math.min(120, n));
}
