import type { SegmentKind, ZoneId } from '../data/levels';
import type { Obstacle } from '../obstacles/ObstacleFactory';
import type { Coin, PowerUpPickup } from '../collectibles/CollectibleManager';

/**
 * A pose on the track: position in world space plus a stable orthonormal frame.
 * Heading convention: heading 0 faces -Z, positive heading turns LEFT.
 * forward = (-sin h, 0, -cos h), right = (cos h, 0, -sin h), up = +Y.
 * The frame never rolls or pitches, which keeps camera and lanes stable on curves.
 */
export interface Frame {
  x: number;
  y: number;
  z: number;
  heading: number;
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  slope: number; // dy/ds, used for character lean only
}

export function makeFrame(): Frame {
  return { x: 0, y: 0, z: 0, heading: 0, fx: 0, fz: -1, rx: 1, rz: 0, slope: 0 };
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export type BranchDir = 'left' | 'straight' | 'right';

export interface SegmentSpec {
  kind: SegmentKind;
  length: number;
  /** signed curvature 1/R (positive = left). 0 for straight. */
  curvature: number;
  /** elevation change over the segment (smoothstep profile) */
  rise: number;
  /** usable lanes: 3 normal, 1 = narrow path (outer lanes walled) */
  lanes: 1 | 3;
  zone: ZoneId;
  branchDir?: BranchDir;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const smoothD = (t: number) => 6 * t * (1 - t);

/**
 * One modular piece of road: an arc of constant curvature (or a straight line) with an
 * elevation profile. Arcs give exact, analytic positions and tangents so all three lanes
 * stay parallel through curves (lane offset is applied along the right vector).
 */
export class TrackSegment {
  readonly id: number;
  readonly kind: SegmentKind;
  readonly zone: ZoneId;
  readonly length: number;
  readonly curvature: number;
  readonly rise: number;
  readonly lanes: 1 | 3;
  readonly start: Pose;
  readonly seed: number;
  /** Global distance (along the committed route) where this segment starts. */
  readonly startDistance: number;
  readonly branchDir: BranchDir | undefined;
  /** depth inside an uncommitted fork (0 = on the main route) */
  forkDepth = 0;

  parent: TrackSegment | null = null;
  children: TrackSegment[] = [];

  obstacles: Obstacle[] = [];
  coins: Coin[] = [];
  pickups: PowerUpPickup[] = [];
  /** bumped when coins are added after creation (metrocable sky trail) */
  coinsVersion = 0;
  /** Lane the fairness walker ended on, passed to the next segment. */
  safeLaneEnd = 1;
  /** Free distance at the end of the segment since the last obstacle row. */
  tailGap = 30;
  /** For junctions: a wall closes the straight path (T-junction). */
  blockedStraight = false;
  removed = false;

  constructor(id: number, spec: SegmentSpec, start: Pose, startDistance: number, seed: number) {
    this.id = id;
    this.kind = spec.kind;
    this.zone = spec.zone;
    this.length = spec.length;
    this.curvature = Math.abs(spec.curvature) < 1e-6 ? 0 : spec.curvature;
    this.rise = spec.rise;
    this.lanes = spec.lanes;
    this.start = { ...start };
    this.startDistance = startDistance;
    this.seed = seed;
    this.branchDir = spec.branchDir;
  }

  get isJunction() {
    return this.kind === 'junction';
  }

  /** Sample the centerline at arc length s (clamped) into `out`. */
  sample(s: number, out: Frame): Frame {
    const L = this.length;
    const t = Math.max(0, Math.min(L, s));
    const { x: x0, z: z0, heading: h0, y: y0 } = this.start;
    const k = this.curvature;
    let x: number;
    let z: number;
    let h: number;
    if (k === 0) {
      h = h0;
      x = x0 - Math.sin(h0) * t;
      z = z0 - Math.cos(h0) * t;
    } else {
      h = h0 + k * t;
      x = x0 + (Math.cos(h) - Math.cos(h0)) / k;
      z = z0 - (Math.sin(h) - Math.sin(h0)) / k;
    }
    const u = L > 0 ? t / L : 0;
    out.x = x;
    out.z = z;
    out.y = y0 + this.rise * smooth(u);
    out.heading = h;
    out.fx = -Math.sin(h);
    out.fz = -Math.cos(h);
    out.rx = Math.cos(h);
    out.rz = -Math.sin(h);
    out.slope = L > 0 ? (this.rise * smoothD(u)) / L : 0;
    return out;
  }

  /** World position of a point at arc length s, lateral offset `lateral` (right +) and height `up`. */
  pointAt(s: number, lateral: number, up: number, tmp: Frame): { x: number; y: number; z: number } {
    this.sample(s, tmp);
    return { x: tmp.x + tmp.rx * lateral, y: tmp.y + up, z: tmp.z + tmp.rz * lateral };
  }

  endPose(): Pose {
    const f = this.sample(this.length, makeFrame());
    return { x: f.x, y: f.y, z: f.z, heading: f.heading };
  }

  get endHeading(): number {
    return this.start.heading + this.curvature * this.length;
  }
}
