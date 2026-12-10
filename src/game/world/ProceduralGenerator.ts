import { CONFIG, difficultyAt } from '../core/GameConfig';
import { Random, hashSeed } from '../core/Random';
import { ZONES, zoneForDistance, type SegmentKind } from '../data/levels';
import { populateSegment } from '../obstacles/ObstaclePatterns';
import { TrackSegment, type BranchDir, type Pose, type SegmentSpec } from './TrackSegment';

const HALF_PI = Math.PI / 2;
const EPS = 1e-3;

/**
 * Chooses compatible segment specs. Invariants that keep every route playable:
 *  - world heading always stays inside [-90°, +90°] of the initial direction, so the
 *    route always progresses "forward" and can never cross itself;
 *  - junctions need a cooldown and always offer at least two exits;
 *  - elevation stays in a sane band and every zone has its own segment mix.
 */
export class ProceduralGenerator {
  readonly seed: number;
  private nextId = 1;

  constructor(seed: number) {
    this.seed = seed >>> 0;
  }

  create(spec: SegmentSpec, start: Pose, startDistance: number, parent: TrackSegment | null): TrackSegment {
    const id = this.nextId++;
    const seg = new TrackSegment(id, spec, start, startDistance, hashSeed(this.seed, id));
    if (parent) {
      seg.parent = parent;
      parent.children.push(seg);
      seg.forkDepth = parent.forkDepth + (parent.isJunction ? 1 : parent.forkDepth > 0 ? 1 : 0);
    }
    populateSegment(seg, parent ? parent.safeLaneEnd : 1, parent ? parent.tailGap : 40);
    return seg;
  }

  first(): TrackSegment {
    return this.create(
      { kind: 'straight', length: 90, curvature: 0, rise: 0, lanes: 3, zone: 'centro' },
      { x: 0, y: 0, z: 0, heading: 0 },
      0,
      null,
    );
  }

  /** Number of plain segments since the last junction along the parent chain. */
  private sinceJunction(seg: TrackSegment): number {
    let n = 0;
    let cur: TrackSegment | null = seg;
    while (cur && n < 8) {
      if (cur.isJunction) return n;
      n++;
      cur = cur.parent;
    }
    return n;
  }

  /** Builds the next segment after `prev` (prev must not be a junction). */
  next(prev: TrackSegment, allowJunction: boolean): TrackSegment {
    const start = prev.endPose();
    const dist = prev.startDistance + prev.length;
    const zoneId = zoneForDistance(dist, CONFIG.zoneLength);
    const zone = ZONES[zoneId];
    const rng = new Random(hashSeed(this.seed ^ 0xabc, Math.floor(dist * 10) + prev.id * 7919));
    const diff = difficultyAt(dist);
    const h = start.heading;

    const junctionChance = 0.2 + diff * 0.18;
    if (
      allowJunction &&
      dist > 220 &&
      prev.kind !== 'turn' &&
      this.sinceJunction(prev) >= 3 &&
      rng.chance(junctionChance)
    ) {
      return this.create(
        { kind: 'junction', length: CONFIG.junctionLength, curvature: 0, rise: 0, lanes: 3, zone: zoneId },
        start,
        dist,
        prev,
      );
    }

    const weights = Object.entries(zone.segments) as [SegmentKind, number][];
    // Avoid repeating the same special piece twice in a row
    const kind = rng.weighted(
      weights.map(([k, w]) => [k, k === prev.kind && k !== 'straight' && k !== 'curve' ? w * 0.3 : w] as const),
    );
    let spec: SegmentSpec = { kind, length: 70, curvature: 0, rise: 0, lanes: 3, zone: zoneId };

    const y = start.y;
    const riseToward = (target: number, max: number) => {
      const delta = target - y;
      return Math.max(-max, Math.min(max, delta)) * rng.range(0.6, 1);
    };

    switch (kind) {
      case 'curve': {
        const angle = rng.range(0.45, 1.2);
        const canLeft = h + angle <= HALF_PI + EPS;
        const canRight = h - angle >= -HALF_PI - EPS;
        let dir: number;
        if (canLeft && canRight) dir = rng.chance(0.5 + Math.sign(-h) * Math.min(0.35, Math.abs(h) / 2.5)) ? 1 : -1;
        else if (canLeft) dir = 1;
        else if (canRight) dir = -1;
        else dir = h > 0 ? -1 : 1;
        const finalAngle = Math.min(angle, dir > 0 ? HALF_PI - h : h + HALF_PI);
        const radius = rng.range(38, 75);
        spec.curvature = dir / radius;
        spec.length = Math.max(20, finalAngle * radius);
        if (finalAngle < 0.15) {
          spec.kind = 'straight';
          spec.curvature = 0;
          spec.length = 60;
        }
        break;
      }
      case 'hill': {
        spec.length = rng.range(60, 95);
        const uphillZone = zoneId === 'metrocable' || zoneId === 'comuna13' || zoneId === 'tranvia';
        const target = uphillZone ? 26 : 0;
        spec.rise = riseToward(target, 9) || rng.range(-3, 3);
        if (rng.chance(0.35) && Math.abs(h) < 1.0) {
          const dir = rng.chance(0.5) ? 1 : -1;
          const ang = Math.min(0.4, dir > 0 ? HALF_PI - h : h + HALF_PI);
          spec.curvature = (dir * ang) / spec.length;
        }
        break;
      }
      case 'stairs':
        spec.length = rng.range(42, 60);
        spec.rise = y > 34 ? -4 : rng.range(4, 7);
        break;
      case 'bridge':
        spec.length = rng.range(70, 95);
        spec.rise = riseToward(Math.max(y, 6), 2);
        break;
      case 'tunnel':
        spec.length = rng.range(70, 100);
        spec.rise = riseToward(0, 2);
        break;
      case 'metro':
        spec.length = rng.range(90, 130);
        spec.rise = riseToward(0, 3);
        break;
      case 'narrow':
        spec.length = rng.range(55, 75);
        spec.lanes = 1;
        break;
      default:
        spec = { ...spec, kind: 'straight', length: rng.range(60, 100), rise: riseToward(0, 2) };
    }
    return this.create(spec, start, dist, prev);
  }

  /** Creates the exits of a junction: tight 90° arcs (left/right) and/or a straight. */
  branches(junction: TrackSegment): TrackSegment[] {
    const rng = new Random(junction.seed ^ 0x77);
    const h = junction.endHeading;
    const canLeft = h + HALF_PI <= HALF_PI + EPS;
    const canRight = h - HALF_PI >= -HALF_PI - EPS;
    let dirs: BranchDir[];
    if (canLeft && canRight) {
      dirs = rng.weighted<BranchDir[]>([
        [['left', 'right'], 4],
        [['left', 'straight'], 2],
        [['straight', 'right'], 2],
        [['left', 'straight', 'right'], 2],
      ]);
    } else if (canLeft) dirs = ['left', 'straight'];
    else dirs = ['straight', 'right'];
    junction.blockedStraight = !dirs.includes('straight');

    const start = junction.endPose();
    const dist = junction.startDistance + junction.length;
    const R = CONFIG.turnRadius;
    const arcLen = (Math.PI / 2) * R;
    return dirs.map((dir) => {
      const spec: SegmentSpec = {
        kind: 'turn',
        length: arcLen,
        curvature: dir === 'left' ? 1 / R : dir === 'right' ? -1 / R : 0,
        rise: 0,
        lanes: 3,
        zone: junction.zone,
        branchDir: dir,
      };
      return this.create(spec, start, dist, junction);
    });
  }
}
